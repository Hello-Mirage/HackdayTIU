import * as Clipboard from 'expo-clipboard';
import { Linking, NativeModules, Platform } from 'react-native';
import { AGENT_MAP, TERMUX_FDROID_URL, TERMUX_ONE_LINER } from '../data/catalog';
import { AgentId, TermuxBridgeStatus } from '../types';

interface NativeTermuxBridge {
  getStatus: () => Promise<{
    installed: boolean;
    hasPermission: boolean;
    nativeBridge: boolean;
  }>;
  isTermuxInstalled: () => Promise<boolean>;
  openTermux: () => Promise<boolean>;
  runCommand: (command: string, background: boolean) => Promise<{ ok: boolean; message: string }>;
}

const nativeBridge = (NativeModules.TermuxBridge ?? null) as NativeTermuxBridge | null;

const SESSION_NAME = 'codeserver';

function shQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export interface TermuxDispatchResult {
  dispatched: boolean;
  copied: boolean;
  command: string;
  mode: 'native-service' | 'clipboard-fallback';
  message: string;
}

/**
 * Inspects whether our Kotlin TermuxBridge native module is linked,
 * whether Termux (com.termux) is installed on the phone, and whether
 * RUN_COMMAND permission is granted.
 */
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

/**
 * Connects Termux to the selected GitHub Codespace over SSH inside a persistent
 * tmux session named `codeserver`, so future agent prompts can be relayed straight
 * into the already-open shell.
 */
export function buildConnectTermuxCommand(codespaceName: string): string {
  const cs = shQuote(codespaceName);
  return [
    // Ensure core tools exist if missing
    '(command -v gh >/dev/null && command -v tmux >/dev/null) || (pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts)',
    // Ensure external app bridge enabled
    'mkdir -p ~/.termux && (grep -q "^allow-external-apps" ~/.termux/termux.properties 2>/dev/null || (echo "allow-external-apps = true" >> ~/.termux/termux.properties && (command -v termux-reload-settings >/dev/null && termux-reload-settings || true)))',
    // Login only if not authenticated
    'gh auth status >/dev/null 2>&1 || gh auth login --web --scopes codespace,read:org,repo',
    // Remember active codespace
    `printf "%s" ${cs} > ~/.codeserver_active_cs`,
    // Start or reuse persistent tmux session connected over SSH
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then tmux send-keys -t ${SESSION_NAME} "gh codespace ssh -c ${codespaceName}" Enter && tmux attach-session -t ${SESSION_NAME}; else tmux new-session -s ${SESSION_NAME} "gh codespace ssh -c ${codespaceName}; exec bash"; fi`,
  ].join(' && ');
}

/**
 * Installs the selected AI CLI (Antigravity, Claude Code, or Codex) inside the
 * connected GitHub Codespace over SSH, then opens its interactive shell inside
 * the persistent Termux tmux session.
 */
export function buildInstallAndOpenAgentCommand(
  agentId: AgentId,
  codespaceName: string
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const remoteInstall = `${agent.installCommand} && echo "✅ ${agent.name} ready" && exec ${agent.launchCommand}`;
  const sshCmd = `gh codespace ssh -c ${cs} -- ${shQuote(remoteInstall)}`;
  return [
    `printf "%s" ${cs} > ~/.codeserver_active_cs`,
    `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then tmux send-keys -t ${SESSION_NAME} ${shQuote(sshCmd)} Enter && tmux attach-session -t ${SESSION_NAME}; else tmux new-session -s ${SESSION_NAME} ${shQuote(`${sshCmd}; exec bash`)}; fi`,
  ].join(' && ');
}

/**
 * Sends the user's prompt from CodeServer -> Termux -> open agent shell
 * (via tmux send-keys when the SSH session is already open), with a direct
 * `gh codespace ssh -c <cs> -- <agent> <prompt>` fallback if the session isn't up yet.
 */
export function buildRelayPromptCommand(
  agentId: AgentId,
  prompt: string,
  codespaceName: string
): string {
  const agent = AGENT_MAP[agentId];
  const cs = shQuote(codespaceName);
  const cleanPrompt = prompt.trim();
  const tmuxSend = `tmux send-keys -t ${SESSION_NAME} -l -- ${shQuote(cleanPrompt)} && tmux send-keys -t ${SESSION_NAME} Enter`;
  const fallbackRun = `gh codespace ssh -c ${cs} -- ${shQuote(`${agent.launchCommand} ${shQuote(cleanPrompt)}`)}`;
  return `if tmux has-session -t ${SESSION_NAME} 2>/dev/null; then ${tmuxSend} && tmux attach-session -t ${SESSION_NAME}; else ${fallbackRun}; fi`;
}

export function buildInstallAllAgentsCommand(codespaceName: string): string {
  const cs = shQuote(codespaceName);
  const remote = [
    'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    'curl -fsSL https://claude.ai/install.sh | bash',
    'npm install -g @openai/codex',
    'echo "✅ agy, claude & codex installed!"',
  ].join(' && ');
  return `gh codespace ssh -c ${cs} -- ${shQuote(remote)}`;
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
 * Always copies the payload to clipboard, then invokes the real Kotlin
 * `TermuxBridge.runCommand()` service launcher when running inside the
 * native Android APK with Termux permission granted.
 */
export async function dispatchCommandToTermux(
  command: string,
  background = false
): Promise<TermuxDispatchResult> {
  let copied = false;
  try {
    await Clipboard.setStringAsync(command);
    copied = true;
  } catch {
    copied = false;
  }

  if (Platform.OS === 'android' && nativeBridge) {
    try {
      const res = await nativeBridge.runCommand(command, background);
      return {
        dispatched: res.ok,
        copied,
        command,
        mode: 'native-service',
        message: 'Sent straight to Termux RunCommandService.',
      };
    } catch (err) {
      return {
        dispatched: false,
        copied,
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
    command,
    mode: 'clipboard-fallback',
    message:
      Platform.OS === 'android'
        ? 'Command copied! Open Termux to paste & run (native auto-send works in the APK build).'
        : 'Command copied to clipboard for Termux.',
  };
}
