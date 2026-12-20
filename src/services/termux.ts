import * as Clipboard from 'expo-clipboard';
import { Linking, NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { AGENT_MAP, TERMUX_FDROID_URL, TERMUX_ONE_LINER } from '../data/catalog';
import { AgentId, TermuxBridgeStatus } from '../types';

export interface TermuxCommandResultEvent {
  execId: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  err: number;
  errmsg: string;
}

interface NativeTermuxBridge {
  getStatus: () => Promise<{
    installed: boolean;
    hasPermission: boolean;
    nativeBridge: boolean;
    versionName?: string;
  }>;
  isTermuxInstalled: () => Promise<boolean>;
  requestPermission: () => Promise<boolean>;
  openAppSettings: () => Promise<boolean>;
  openTermux: () => Promise<boolean>;
  runCommand: (
    command: string,
    background: boolean,
    execId: string
  ) => Promise<{ ok: boolean; execId: string; message: string }>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
}

const nativeBridge = (NativeModules.TermuxBridge ?? null) as NativeTermuxBridge | null;
const emitter =
  Platform.OS === 'android' && nativeBridge
    ? new NativeEventEmitter(nativeBridge)
    : null;

const SESSION_NAME = 'codeserver';
const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Pure-JS UTF-8 → Base64 encoder (works in Hermes, JSC, and web with zero deps).
 * Wrapping Termux scripts in base64 eliminates every nested shell-quoting bug
 * when passing tokens, API keys, or multi-line prompts into Termux bash.
 */
function utf8ToBase64(input: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (code <= 0x7f) {
      bytes.push(code);
    } else if (code <= 0x7ff) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code <= 0xffff) {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    } else {
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    }
  }

  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const hasB2 = i + 1 < bytes.length;
    const hasB3 = i + 2 < bytes.length;
    const b2 = hasB2 ? bytes[i + 1] : 0;
    const b3 = hasB3 ? bytes[i + 2] : 0;
    const triple = (b1 << 16) | (b2 << 8) | b3;
    out += BASE64_CHARS[(triple >> 18) & 0x3f];
    out += BASE64_CHARS[(triple >> 12) & 0x3f];
    out += hasB2 ? BASE64_CHARS[(triple >> 6) & 0x3f] : '=';
    out += hasB3 ? BASE64_CHARS[triple & 0x3f] : '=';
  }
  return out;
}

function wrapAsTermuxScript(script: string): string {
  const b64 = utf8ToBase64(`${script.trim()}\n`);
  return `printf '%s' '${b64}' | base64 -d > ~/.codeserver_run.sh && chmod +x ~/.codeserver_run.sh && bash ~/.codeserver_run.sh`;
}

function makeExecId(): string {
  return `cs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface TermuxDispatchResult {
  dispatched: boolean;
  copied: boolean;
  execId: string;
  command: string;
  mode: 'headless-service' | 'foreground-service' | 'clipboard-fallback';
  message: string;
}

export interface AgentEnvKeys {
  ghToken?: string;
  anthropicApiKey?: string;
  openaiApiKey?: string;
  geminiApiKey?: string;
}

function agentEnvPair(agentId: AgentId, keys?: AgentEnvKeys): { name: string; value: string } | null {
  if (!keys) return null;
  if (agentId === 'claude' && keys.anthropicApiKey?.trim()) {
    return { name: 'ANTHROPIC_API_KEY', value: keys.anthropicApiKey.trim() };
  }
  if (agentId === 'codex' && keys.openaiApiKey?.trim()) {
    return { name: 'OPENAI_API_KEY', value: keys.openaiApiKey.trim() };
  }
  if (agentId === 'antigravity' && keys.geminiApiKey?.trim()) {
    return { name: 'GEMINI_API_KEY', value: keys.geminiApiKey.trim() };
  }
  return null;
}

function termuxBootstrapBlock(title: string, ghToken?: string): string {
  const cleanToken = ghToken?.trim() || '';
  return [
    'export PATH="$HOME/.local/bin:/data/data/com.termux/files/usr/bin:$PATH"',
    `echo ""`,
    `echo "=== CodeServer • ${title} ==="`,
    'echo "[1/3] Checking Termux bridge & packages..."',
    'mkdir -p ~/.termux',
    'if ! grep -q "^allow-external-apps *= *true" ~/.termux/termux.properties 2>/dev/null; then',
    '  echo "allow-external-apps = true" >> ~/.termux/termux.properties',
    '  command -v termux-reload-settings >/dev/null 2>&1 && termux-reload-settings || true',
    'fi',
    'if ! command -v gh >/dev/null 2>&1 || ! command -v tmux >/dev/null 2>&1 || ! command -v ssh >/dev/null 2>&1; then',
    '  echo "  Installing openssh, gh, git, curl, jq, tmux, nodejs-lts..."',
    '  pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts',
    'fi',
    'echo "[2/3] Checking GitHub auth..."',
    ...(cleanToken
      ? [
          `export GH_TOKEN=${shQuote(cleanToken)}`,
          'if ! gh auth status >/dev/null 2>&1; then',
          '  printf "%s" "$GH_TOKEN" | gh auth login --with-token 2>/dev/null || true',
          'fi',
          'echo "  Using GitHub token from CodeServer."',
        ]
      : [
          'if ! gh auth status >/dev/null 2>&1; then',
          '  gh auth login --web --scopes codespace,repo,read:org',
          'fi',
        ]),
  ].join('\n');
}

function buildRemoteAgentPrepScript(
  agentId: AgentId,
  keys: AgentEnvKeys | undefined,
  options: { alwaysInstall: boolean; launch: boolean; label: string }
): string {
  const agent = AGENT_MAP[agentId];
  const envPair = agentEnvPair(agentId, keys);
  const lines: string[] = [
    'export PATH="$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"',
    `echo "[CodeServer] ${options.label}"`,
  ];
  if (envPair) {
    lines.push(
      `export ${envPair.name}=${shQuote(envPair.value)}`,
      'touch ~/.codeserver_env',
      `grep -v '^export ${envPair.name}=' ~/.codeserver_env > ~/.codeserver_env.tmp 2>/dev/null || true`,
      `printf 'export %s=%q\\n' ${shQuote(envPair.name)} ${shQuote(envPair.value)} >> ~/.codeserver_env.tmp`,
      'mv ~/.codeserver_env.tmp ~/.codeserver_env',
      'chmod 600 ~/.codeserver_env',
      'grep -q "codeserver_env" ~/.bashrc 2>/dev/null || echo "[ -f ~/.codeserver_env ] && source ~/.codeserver_env" >> ~/.bashrc',
      `echo "Saved ${envPair.name} in Codespace (~/.codeserver_env)."`
    );
  }
  if (options.alwaysInstall) {
    lines.push(
      `echo "Installing ${agent.name} (${agent.binary})..."`,
      agent.installCommand,
      `echo "✅ ${agent.name} installed"`
    );
  } else {
    lines.push(
      `if ! command -v ${agent.binary} >/dev/null 2>&1; then`,
      `  echo "${agent.binary} not installed yet — installing ${agent.name}..."`,
      `  ${agent.installCommand}`,
      'fi'
    );
  }
  if (options.launch) {
    lines.push(
      `echo "Starting ${agent.name} (${agent.binary})..."`,
      `if command -v ${agent.binary} >/dev/null 2>&1; then`,
      `  ${agent.launchCommand}`,
      'else',
      `  echo "Could not find ${agent.binary} on PATH. Check install output above."`,
      'fi'
    );
  }
  lines.push('exec bash');
  return lines.join('\n');
}

function codespaceCheckBlock(codespaceName: string, isDemo?: boolean): string {
  const cs = shQuote(codespaceName);
  if (isDemo || !codespaceName.trim()) {
    return [
      'echo ""',
      'echo "[CodeServer] Demo Codespace selected — connect GitHub in Step 1 first"',
      'echo "so I can SSH into a real Codespace automatically."',
      'exec bash',
    ].join('\n');
  }
  return `printf "%s" ${cs} > ~/.codeserver_active_cs`;
}

export async function getTermuxBridgeStatus(): Promise<TermuxBridgeStatus> {
  if (Platform.OS === 'android' && nativeBridge) {
    try {
      const status = await nativeBridge.getStatus();
      return {
        nativeBridge: true,
        installed: status.installed,
        hasPermission: status.hasPermission,
        platform: 'android',
        versionName: status.versionName || undefined,
      };
    } catch {
      return {
        nativeBridge: true,
        installed: false,
        hasPermission: false,
        platform: 'android',
      };
    }
  }

  return {
    nativeBridge: false,
    installed: false,
    hasPermission: false,
    platform: Platform.OS,
  };
}

export async function requestTermuxPermission(): Promise<boolean> {
  if (Platform.OS === 'android' && nativeBridge) {
    try {
      return await nativeBridge.requestPermission();
    } catch {
      return false;
    }
  }
  return false;
}

export async function openAppSettings(): Promise<boolean> {
  if (Platform.OS === 'android' && nativeBridge) {
    try {
      return await nativeBridge.openAppSettings();
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Subscribe to stdout / stderr / exitCode results broadcast back from
 * Termux executions via TermuxResultReceiver.
 */
export function subscribeTermuxResults(
  listener: (event: TermuxCommandResultEvent) => void
): () => void {
  if (!emitter) return () => {};
  const sub = emitter.addListener('TermuxCommandResult', (event) => {
    listener(event as TermuxCommandResultEvent);
  });
  return () => sub.remove();
}

/**
 * One-tap Termux setup command: installs packages, enables allow-external-apps,
 * imports your Step 1 GitHub token, and connects SSH inside tmux `codeserver`.
 */
export function buildConnectTermuxCommand(
  codespaceName: string,
  keys?: AgentEnvKeys,
  isDemo?: boolean
): string {
  const cs = shQuote(codespaceName);
  const script = [
    termuxBootstrapBlock('Setup & Connect', keys?.ghToken),
    codespaceCheckBlock(codespaceName, isDemo),
    `echo "[3/3] Opening SSH tunnel to ${codespaceName}..."`,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then`,
    `  echo "Session '${SESSION_NAME}' is already running — attaching..."`,
    `  tmux attach-session -t ${SESSION_NAME}`,
    'else',
    `  tmux new-session -s ${SESSION_NAME} "gh codespace ssh -c ${codespaceName}; echo ''; echo '[CodeServer] SSH closed.'; exec bash"`,
    'fi',
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

/**
 * One-tap interactive sign-in injected straight into Termux:
 * sets up packages, reuses Step 1 GH_TOKEN, auto-installs the agent CLI if missing,
 * persists any saved API key into ~/.codeserver_env, and launches the agent sign-in
 * inside the persistent `codeserver` tmux session.
 */
export function buildAgentLoginCommand(
  agentId: AgentId,
  codespaceName: string,
  keys?: AgentEnvKeys,
  isDemo?: boolean
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const remoteB64 = utf8ToBase64(
    `${buildRemoteAgentPrepScript(agentId, keys, {
      alwaysInstall: false,
      launch: true,
      label: `Sign in to ${agent.name}`,
    })}\n`
  );
  const sshCmd = `gh codespace ssh -c ${cs} -- -t "printf '%s' '${remoteB64}' | base64 -d > ~/.codeserver_agent.sh && bash ~/.codeserver_agent.sh"`;

  const authUrlWatcher =
    agentId === 'antigravity'
      ? [
          '(for i in $(seq 1 30); do',
          '  sleep 1',
          `  AUTH_URL=$(tmux capture-pane -pt ${SESSION_NAME} -S -120 2>/dev/null | grep -oE 'https://accounts\\.google\\.com[^[:space:]"'\''>)]+' | tail -n 1)`,
          '  if [ -z "$AUTH_URL" ]; then',
          `    AUTH_URL=$(tmux capture-pane -pt ${SESSION_NAME} -S -120 2>/dev/null | grep -oE 'https://[^[:space:]"'\''>)]*(oauth|signin|login|auth)[^[:space:]"'\''>)]*' | tail -n 1)`,
          '  fi',
          '  if [ -n "$AUTH_URL" ]; then',
          '    echo "CODESERVER_AUTH_URL=$AUTH_URL"',
          '    command -v termux-open-url >/dev/null 2>&1 && termux-open-url "$AUTH_URL" || true',
          '    break',
          '  fi',
          'done) &',
        ]
      : [];

  const script = [
    termuxBootstrapBlock(`Sign in to ${agent.name}`, keys?.ghToken),
    codespaceCheckBlock(codespaceName, isDemo),
    `echo "[3/3] Launching ${agent.name} sign-in inside ${codespaceName}..."`,
    ...authUrlWatcher,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then`,
    `  tmux send-keys -t ${SESSION_NAME} ${shQuote(sshCmd)} Enter`,
    `  tmux attach-session -t ${SESSION_NAME}`,
    'else',
    `  tmux new-session -s ${SESSION_NAME} ${shQuote(`${sshCmd}; exec bash`)}`,
    'fi',
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

/**
 * Self-contained Termux command: ensures packages + GH_TOKEN are ready,
 * installs the chosen AI CLI inside the Codespace over SSH, saves optional API key,
 * and opens its interactive TTY shell inside the persistent `codeserver` tmux session.
 */
export function buildInstallAndOpenAgentCommand(
  agentId: AgentId,
  codespaceName: string,
  keys?: AgentEnvKeys,
  isDemo?: boolean
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const remoteB64 = utf8ToBase64(
    `${buildRemoteAgentPrepScript(agentId, keys, {
      alwaysInstall: true,
      launch: true,
      label: `Installing & opening ${agent.name}`,
    })}\n`
  );
  const sshCmd = `gh codespace ssh -c ${cs} -- -t "printf '%s' '${remoteB64}' | base64 -d > ~/.codeserver_agent.sh && bash ~/.codeserver_agent.sh"`;

  const script = [
    termuxBootstrapBlock(`Install ${agent.name}`, keys?.ghToken),
    codespaceCheckBlock(codespaceName, isDemo),
    `echo "[3/3] Installing & opening ${agent.name} in ${codespaceName}..."`,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then`,
    `  tmux send-keys -t ${SESSION_NAME} ${shQuote(sshCmd)} Enter`,
    `  tmux attach-session -t ${SESSION_NAME}`,
    'else',
    `  tmux new-session -s ${SESSION_NAME} ${shQuote(`${sshCmd}; exec bash`)}`,
    'fi',
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

/**
 * Ensures Termux connects over SSH to the selected Codespace in the `codeserver`
 * tmux session, starts the chosen AI agent (e.g. `agy`), and then sends the prompt.
 */
export function buildRelayPromptCommand(
  agentId: AgentId,
  prompt: string,
  codespaceName: string,
  keys?: AgentEnvKeys,
  isDemo?: boolean
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const cleanPrompt = prompt.trim();
  const envPair = agentEnvPair(agentId, keys);
  const envLine = envPair ? `export ${envPair.name}=${shQuote(envPair.value)}` : '';
  const remoteScript = utf8ToBase64(
    [
      'export PATH="$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"',
      '[ -f ~/.codeserver_env ] && source ~/.codeserver_env',
      envLine,
      `if ! command -v ${agent.binary} >/dev/null 2>&1; then`,
      `  echo "[CodeServer] ${agent.binary} not installed yet — installing ${agent.name}..."`,
      `  ${agent.installCommand}`,
      'fi',
      `echo "[CodeServer] Starting ${agent.name} (${agent.binary}) with your prompt..."`,
      `${agent.launchCommand} ${shQuote(cleanPrompt)}`,
      'exec bash',
    ]
      .filter(Boolean)
      .join('\n') + '\n'
  );
  const sshCmd = `gh codespace ssh -c ${cs} -- -t "printf '%s' '${remoteScript}' | base64 -d > ~/.codeserver_prompt.sh && bash ~/.codeserver_prompt.sh"`;

  const script = [
    'export PATH="$HOME/.local/bin:/data/data/com.termux/files/usr/bin:$PATH"',
    ...(keys?.ghToken?.trim() ? [`export GH_TOKEN=${shQuote(keys.ghToken.trim())}`] : []),
    codespaceCheckBlock(codespaceName, isDemo),
    `echo "[CodeServer] Connecting SSH to ${codespaceName} and starting ${agent.name} (${agent.binary})..."`,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then`,
    `  tmux send-keys -t ${SESSION_NAME} ${shQuote(sshCmd)} Enter`,
    `  tmux attach-session -t ${SESSION_NAME}`,
    'else',
    `  tmux new-session -s ${SESSION_NAME} ${shQuote(`${sshCmd}; exec bash`)}`,
    'fi',
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

/**
 * Re-attaches Termux directly to the active `codeserver` tmux session.
 */
export function buildAttachSessionCommand(codespaceName: string, keys?: AgentEnvKeys, isDemo?: boolean): string {
  const script = [
    termuxBootstrapBlock('Open Session', keys?.ghToken),
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then`,
    `  tmux attach-session -t ${SESSION_NAME}`,
    'else',
    codespaceCheckBlock(codespaceName, isDemo),
    `  tmux new-session -s ${SESSION_NAME} "gh codespace ssh -c ${codespaceName}; exec bash"`,
    'fi',
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

export function buildCapturePaneCommand(): string {
  return `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then tmux capture-pane -pt ${SESSION_NAME} -S -50; else echo "[tmux] No active session yet."; fi`;
}

export function buildInstallAllAgentsCommand(
  codespaceName: string,
  keys?: AgentEnvKeys,
  isDemo?: boolean
): string {
  const cs = shQuote(codespaceName);
  const remoteLines = [
    'export PATH="$HOME/.local/bin:$HOME/.npm-global/bin:$PATH"',
    'echo "[CodeServer] Installing Antigravity, Claude Code & Codex..."',
    'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    'curl -fsSL https://claude.ai/install.sh | bash',
    'npm install -g @openai/codex',
    'echo "✅ agy, claude & codex installed!"',
    'exec bash',
  ];
  const remoteB64 = utf8ToBase64(`${remoteLines.join('\n')}\n`);
  const sshCmd = `gh codespace ssh -c ${cs} -- -t "printf '%s' '${remoteB64}' | base64 -d > ~/.codeserver_agent.sh && bash ~/.codeserver_agent.sh"`;

  const script = [
    termuxBootstrapBlock('Install All Agents', keys?.ghToken),
    codespaceCheckBlock(codespaceName, isDemo),
    `echo "[3/3] Installing all three agents in ${codespaceName}..."`,
    `tmux new-session -A -s ${SESSION_NAME} ${shQuote(`${sshCmd}; exec bash`)}`,
    'exec bash',
  ].join('\n');
  return wrapAsTermuxScript(script);
}

export function buildBootstrapCommand(): string {
  return TERMUX_ONE_LINER;
}

export async function copyCommand(command: string): Promise<void> {
  try {
    await Clipboard.setStringAsync(command);
  } catch {
    // ignore
  }
}

export async function openTermuxOrInstall(): Promise<boolean> {
  if (Platform.OS === 'android' && nativeBridge) {
    try {
      const opened = await nativeBridge.openTermux();
      if (opened) return true;
    } catch {
      // fall through to F-Droid
    }
  }
  try {
    await Linking.openURL(TERMUX_FDROID_URL);
  } catch {
    // ignore
  }
  return false;
}

/**
 * Dispatches a shell command directly into Termux's RunCommandService.
 * Use background = false for interactive flows so Termux runs and shows output.
 */
export async function dispatchCommandToTermux(
  command: string,
  background = true
): Promise<TermuxDispatchResult> {
  const execId = makeExecId();
  let copied = false;
  try {
    await Clipboard.setStringAsync(command);
    copied = true;
  } catch {
    copied = false;
  }

  if (Platform.OS === 'android' && nativeBridge) {
    try {
      const res = await nativeBridge.runCommand(command, background, execId);
      return {
        dispatched: res.ok,
        copied,
        execId: res.execId || execId,
        command,
        mode: background ? 'headless-service' : 'foreground-service',
        message: background
          ? 'Running headlessly inside Termux — output streams right back here.'
          : 'Sent directly into Termux — watch it run there.',
      };
    } catch (err) {
      return {
        dispatched: false,
        copied,
        execId,
        command,
        mode: 'clipboard-fallback',
        message:
          err instanceof Error
            ? err.message
            : 'Could not auto-send to Termux — copied to clipboard instead.',
      };
    }
  }

  return {
    dispatched: false,
    copied,
    execId,
    command,
    mode: 'clipboard-fallback',
    message:
      Platform.OS === 'android'
        ? 'Command copied! Automatic Termux injection works inside the installed CodeServer APK.'
        : 'Command copied to clipboard for Termux.',
  };
}
