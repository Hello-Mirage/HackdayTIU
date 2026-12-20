import { COLORS } from '../theme/tokens';
import { AgentDefinition, Codespace } from '../types';

export const AGENTS: AgentDefinition[] = [
  {
    id: 'antigravity',
    name: 'Antigravity CLI',
    shortName: 'Antigravity',
    vendor: 'Google',
    binary: 'agy',
    tagline: 'Autonomous terminal builder — coded this app on a phone',
    installCommand: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    verifyCommand: 'agy --version',
    launchCommand: 'agy',
    accent: COLORS.cyan,
    accentSoft: COLORS.cyanSoft,
    icon: 'planet',
  },
  {
    id: 'claude',
    name: 'Claude Code',
    shortName: 'Claude Code',
    vendor: 'Anthropic',
    binary: 'claude',
    tagline: 'Deep repo reasoning, refactoring & multi-file edits',
    installCommand: 'curl -fsSL https://claude.ai/install.sh | bash',
    verifyCommand: 'claude --version',
    launchCommand: 'claude',
    accent: COLORS.orange,
    accentSoft: COLORS.orangeSoft,
    icon: 'sparkles',
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    shortName: 'Codex',
    vendor: 'OpenAI',
    binary: 'codex',
    tagline: 'Fast terminal code generation & automated patch loops',
    installCommand: 'npm install -g @openai/codex',
    verifyCommand: 'codex --version',
    launchCommand: 'codex',
    accent: COLORS.emerald,
    accentSoft: COLORS.emeraldSoft,
    icon: 'terminal',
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
  'Inspect this repo and explain how it works',
  'Build a sleek login screen with validation',
  'Fix all TypeScript or build errors',
  'Write a clear hackathon README',
];

export const TERMUX_FDROID_URL = 'https://f-droid.org/packages/com.termux/';
export const GITHUB_TOKEN_URL =
  'https://github.com/settings/tokens/new?description=CodeServer%20Mobile&scopes=codespace,repo,read:org';

export const TERMUX_ONE_LINER =
  'pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts && mkdir -p ~/.termux && (grep -q "^allow-external-apps" ~/.termux/termux.properties 2>/dev/null && sed -i "s/^allow-external-apps.*/allow-external-apps = true/" ~/.termux/termux.properties || echo "allow-external-apps = true" >> ~/.termux/termux.properties) && (command -v termux-reload-settings >/dev/null && termux-reload-settings || true) && echo "✅ Termux bridge ready"';
