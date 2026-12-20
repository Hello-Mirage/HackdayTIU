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

export interface AppSettings {
  githubToken: string;
  demoMode: boolean;
  selectedCodespaceName: string | null;
  termuxConnected: boolean;
  selectedAgent: AgentId;
  installAllAgents: boolean;
  installedAgents: Record<AgentId, boolean>;
  currentStep: FlowStep;
}
