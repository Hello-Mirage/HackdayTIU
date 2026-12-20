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

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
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

export async function getTermuxBridgeStatus(): Promise<TermuxBridgeStatus> {
  if (Platform.OS === 'android' && nativeBridge) {
    try {
      const status = await nativeBridge.getStatus();
      return {
        nativeBridge: true,
        installed: status.installed,
        hasPermission: status.hasPermission,
        platform: 'android',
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
 * headless Termux executions via TermuxResultReceiver.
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
 * Headless Termux setup & persistent detached tmux SSH tunnel to the
 * selected GitHub Codespace. Prints clear status lines back to CodeServer.
 */
export function buildConnectTermuxCommand(codespaceName: string): string {
  const cs = shQuote(codespaceName);
  return [
    'export PATH="$HOME/.local/bin:/data/data/com.termux/files/usr/bin:$PATH"',
    'if ! command -v gh >/dev/null 2>&1 || ! command -v tmux >/dev/null 2>&1; then echo "[setup] Installing openssh, gh, tmux, nodejs..."; pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts; fi',
    'mkdir -p ~/.termux && (grep -q "^allow-external-apps" ~/.termux/termux.properties 2>/dev/null || (echo "allow-external-apps = true" >> ~/.termux/termux.properties && (command -v termux-reload-settings >/dev/null && termux-reload-settings || true)))',
    `printf "%s" ${cs} > ~/.codeserver_active_cs`,
    'if ! gh auth status >/dev/null 2>&1; then echo "[auth] GitHub CLI is not logged in yet. Tap Open Termux and run: gh auth login --web --scopes codespace,repo,read:org"; exit 2; fi',
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then echo "[tmux] Session already running for $(cat ~/.codeserver_active_cs 2>/dev/null || echo 'codespace')"; else tmux new-session -d -s ${SESSION_NAME} "gh codespace ssh -c ${codespaceName}; exec bash"; echo "[tmux] Started detached SSH tunnel to ${codespaceName}"; fi`,
    `sleep 1 && tmux capture-pane -pt ${SESSION_NAME} -S -15 2>/dev/null || true`,
  ].join(' && ');
}

export interface AgentEnvKeys {
  anthropicApiKey?: string;
  openaiApiKey?: string;
  geminiApiKey?: string;
}

function buildEnvPrefix(agentId: AgentId, keys?: AgentEnvKeys): string {
  if (!keys) return '';
  if (agentId === 'claude' && keys.anthropicApiKey?.trim()) {
    return `export ANTHROPIC_API_KEY=${shQuote(keys.anthropicApiKey.trim())}; `;
  }
  if (agentId === 'codex' && keys.openaiApiKey?.trim()) {
    return `export OPENAI_API_KEY=${shQuote(keys.openaiApiKey.trim())}; `;
  }
  if (agentId === 'antigravity' && keys.geminiApiKey?.trim()) {
    return `export GEMINI_API_KEY=${shQuote(keys.geminiApiKey.trim())}; `;
  }
  return '';
}

function termuxSelfBootstrapSnippet(): string {
  return '(command -v gh >/dev/null 2>&1 && command -v tmux >/dev/null 2>&1 && command -v ssh >/dev/null 2>&1) || (pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts)';
}

/**
 * Builds the interactive login command for launching an agent's sign-in flow
 * directly inside Termux connected to the selected Codespace over SSH.
 */
export function buildAgentLoginCommand(
  agentId: AgentId,
  codespaceName: string,
  keys?: AgentEnvKeys
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const envPrefix = buildEnvPrefix(agentId, keys);
  const inner = `${envPrefix}${agent.launchCommand}`;
  return [
    termuxSelfBootstrapSnippet(),
    'gh auth status >/dev/null 2>&1 || gh auth login --web --scopes codespace,repo,read:org',
    `gh codespace ssh -c ${cs} -- -t ${shQuote(inner)}`,
  ].join(' && ');
}

/**
 * Self-contained Termux command: ensures gh/ssh/tmux exist, logs into GitHub if
 * needed, installs the chosen AI CLI inside the Codespace over SSH, and opens
 * its interactive TTY shell inside the persistent `codeserver` tmux session.
 */
export function buildInstallAndOpenAgentCommand(
  agentId: AgentId,
  codespaceName: string,
  keys?: AgentEnvKeys
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const envPrefix = buildEnvPrefix(agentId, keys);
  const remoteScript = `${agent.installCommand} && echo "✅ ${agent.name} ready" && ${envPrefix}${agent.launchCommand}`;
  const sshInteractive = `gh codespace ssh -c ${cs} -- -t ${shQuote(remoteScript)}`;
  return [
    termuxSelfBootstrapSnippet(),
    'gh auth status >/dev/null 2>&1 || gh auth login --web --scopes codespace,repo,read:org',
    `printf "%s" ${cs} > ~/.codeserver_active_cs`,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then tmux send-keys -t ${SESSION_NAME} ${shQuote(sshInteractive)} Enter && tmux attach-session -t ${SESSION_NAME}; else tmux new-session -s ${SESSION_NAME} ${shQuote(`${sshInteractive}; exec bash`)}; fi`,
  ].join(' && ');
}

/**
 * Sends a prompt straight into the open agent shell inside Termux tmux session
 * (attaching so you can watch the agent work & approve steps), or opens SSH directly.
 */
export function buildRelayPromptCommand(
  agentId: AgentId,
  prompt: string,
  codespaceName: string,
  keys?: AgentEnvKeys
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const envPrefix = buildEnvPrefix(agentId, keys);
  const cleanPrompt = prompt.trim();
  const tmuxSend = `tmux send-keys -t ${SESSION_NAME} -l -- ${shQuote(cleanPrompt)} && tmux send-keys -t ${SESSION_NAME} Enter`;
  const fallbackRun = `gh codespace ssh -c ${cs} -- -t ${shQuote(`${envPrefix}${agent.launchCommand} ${shQuote(cleanPrompt)}`)}`;
  return `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then ${tmuxSend} && tmux attach-session -t ${SESSION_NAME}; else ${fallbackRun}; fi`;
}

export function buildCapturePaneCommand(): string {
  return `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then tmux capture-pane -pt ${SESSION_NAME} -S -50; else echo "[tmux] No active session yet."; fi`;
}

export function buildInstallAllAgentsCommand(codespaceName: string): string {
  const cs = shQuote(codespaceName);
  const remote = [
    'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    'curl -fsSL https://claude.ai/install.sh | bash',
    'npm install -g @openai/codex',
    'echo "✅ agy, claude & codex installed!"',
  ].join(' && ');
  return [
    termuxSelfBootstrapSnippet(),
    'gh auth status >/dev/null 2>&1 || gh auth login --web --scopes codespace,repo,read:org',
    `gh codespace ssh -c ${cs} -- -t ${shQuote(remote)}`,
  ].join(' && ');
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
 * Defaults to HEADLESS execution (background = true) so Termux runs silently
 * and posts stdout/stderr/exitCode back to CodeServer via PendingIntent.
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
          : 'Opened inside Termux.',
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
            ? `${err.message} Command copied to clipboard.`
            : 'Copied to clipboard — open Termux to paste & run.',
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
        ? 'Command copied! Native headless execution runs in the installed APK build.'
        : 'Command copied to clipboard for Termux.',
  };
}
