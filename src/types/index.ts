export type FlowStep = 1 | 2 | 3 | 4;

export type CodespaceState =
  | 'Available'
  | 'Shutdown'
  | 'Starting'
  | 'Stopping'
  | 'Rebuilding'
  | 'Unknown';

export interface Codespace {
  id: string;
  name: string;
  displayName: string;
  repository: string;
  branch: string;
  state: CodespaceState;
  machineName: string;
  lastUsedAt: string;
  webUrl: string;
  isDemo?: boolean;
}

export interface GitHubRepo {
  id: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  description: string | null;
  isPrivate: boolean;
  updatedAt: string;
  isDemo?: boolean;
}

export type AgentId = 'antigravity' | 'claude' | 'codex';

export interface AgentDefinition {
  id: AgentId;
  name: string;
  shortName: string;
  vendor: string;
  binary: string;
  tagline: string;
  installCommand: string;
  verifyCommand: string;
  launchCommand: string;
  monogram: string;
  badgeBg: string;
  badgeFg: string;
}

export interface TermuxBridgeStatus {
  nativeBridge: boolean;
  installed: boolean;
  hasPermission: boolean;
  platform: string;
  versionName?: string;
}

export interface PromptHistoryItem {
  id: string;
  timestamp: string;
  agentId: AgentId;
  prompt: string;
  command: string;
  dispatched: boolean;
  statusLabel: string;
}

export type VoiceEngine = 'whisper' | 'gemini';
export type WhisperVariant = 'multilingual' | 'english';
export type GeminiTtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
export type GeminiTtsVoice = 'Kore' | 'Puck' | 'Zephyr' | 'Charon' | 'Aoede' | 'Fenrir';

export interface VoiceSettings {
  engine: VoiceEngine;
  whisperVariant: WhisperVariant;
  geminiApiKey: string;
  geminiTtsEnabled: boolean;
  geminiTtsModel: GeminiTtsModel;
  geminiTtsVoice: GeminiTtsVoice;
}

export interface AgentAuthSettings {
  anthropicApiKey: string;
  openaiApiKey: string;
  signedIn: Record<AgentId, boolean>;
}

export interface AppSettings {
  githubToken: string;
  demoMode: boolean;
  selectedCodespaceName: string | null;
  termuxConnected: boolean;
  selectedAgent: AgentId;
  installAllAgents: boolean;
  installedAgents: Record<AgentId, boolean>;
  currentStep: FlowStep;
  voice: VoiceSettings;
  agentAuth: AgentAuthSettings;
}
