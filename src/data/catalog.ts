import { COLORS } from '../theme/tokens';
import { AgentDefinition, Codespace } from '../types';

export const AGENTS: AgentDefinition[] = [
  {
    id: 'antigravity',
    name: 'Antigravity',
    shortName: 'Antigravity',
    vendor: 'Google',
    binary: 'agy',
    tagline: 'Builds autonomously from the terminal. This app was coded with it, on a phone.',
    installCommand: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    verifyCommand: 'agy --version',
    launchCommand: 'agy',
    monogram: 'A',
    badgeBg: COLORS.agyBg,
    badgeFg: COLORS.agyFg,
  },
  {
    id: 'claude',
    name: 'Claude Code',
    shortName: 'Claude Code',
    vendor: 'Anthropic',
    binary: 'claude',
    tagline: 'Reasons across a whole repo for refactors and multi-file edits.',
    installCommand: 'curl -fsSL https://claude.ai/install.sh | bash',
    verifyCommand: 'claude --version',
    launchCommand: 'claude',
    monogram: 'C',
    badgeBg: COLORS.claudeBg,
    badgeFg: COLORS.claudeFg,
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    shortName: 'Codex CLI',
    vendor: 'OpenAI',
    binary: 'codex',
    tagline: 'Quick code generation with automated patch loops.',
    installCommand: 'npm install -g @openai/codex',
    verifyCommand: 'codex --version',
    launchCommand: 'codex',
    monogram: 'X',
    badgeBg: COLORS.codexBg,
    badgeFg: COLORS.codexFg,
  },
];

export const AGENT_MAP = Object.fromEntries(
  AGENTS.map((a) => [a.id, a])
) as Record<AgentDefinition['id'], AgentDefinition>;

export const DEMO_CODESPACES: Codespace[] = [
  {
    id: 'demo-1',
    name: 'urban-space-hackday-9x7q',
    displayName: 'HackdayTIU',
    repository: 'you/HackdayTIU',
    branch: 'main',
    state: 'Available',
    machineName: '4 cores • 16 GB RAM',
    lastUsedAt: '2m ago',
    webUrl: 'https://github.com/codespaces',
    isDemo: true,
  },
  {
    id: 'demo-2',
    name: 'silver-potato-api-4k2m',
    displayName: 'edge-api',
    repository: 'you/edge-api',
    branch: 'feat/auth',
    state: 'Shutdown',
    machineName: '2 cores • 8 GB RAM',
    lastUsedAt: '1d ago',
    webUrl: 'https://github.com/codespaces',
    isDemo: true,
  },
];

export const QUICK_PROMPTS = [
  'Add login to the API',
  'Write tests for utils',
  'Explain this repo',
  'Fix the failing build',
];

export const TERMUX_FDROID_URL = 'https://f-droid.org/packages/com.termux/';
export const GITHUB_TOKEN_URL =
  'https://github.com/settings/tokens/new?description=CodeServer%20Mobile&scopes=codespace,repo,read:org';

export const TERMUX_ONE_LINER =
  'pkg install -y openssh gh tmux nodejs && echo "allow-external-apps=true" >> ~/.termux/termux.properties';
