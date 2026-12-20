import { Codespace, CodespaceState } from '../types';

const GITHUB_API = 'https://api.github.com';

interface GitHubCodespaceResponse {
  id: number;
  name: string;
  display_name?: string;
  state: string;
  last_used_at?: string;
  web_url: string;
  git_status?: {
    ref?: string;
  };
  repository: {
    full_name: string;
  };
  machine?: {
    display_name?: string;
  };
}

function normalizeState(raw: string): CodespaceState {
  switch (raw) {
    case 'Available':
    case 'Shutdown':
    case 'Starting':
    case 'Stopping':
    case 'Rebuilding':
      return raw;
    default:
      return 'Unknown';
  }
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Recently';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.max(0, Math.round(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

function mapCodespace(cs: GitHubCodespaceResponse): Codespace {
  return {
    id: String(cs.id),
    name: cs.name,
    displayName: cs.display_name || cs.repository.full_name.split('/')[1] || cs.name,
    repository: cs.repository.full_name,
    branch: cs.git_status?.ref || 'main',
    state: normalizeState(cs.state),
    machineName: cs.machine?.display_name || 'Standard Cloud Machine',
    lastUsedAt: formatRelativeTime(cs.last_used_at),
    webUrl: cs.web_url,
    isDemo: false,
  };
}

function buildHeaders(token: string) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

export async function fetchGitHubCodespaces(token: string): Promise<Codespace[]> {
  const res = await fetch(`${GITHUB_API}/user/codespaces?per_page=30`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status}: ${body.slice(0, 120)}`);
  }
  const data = (await res.json()) as { codespaces: GitHubCodespaceResponse[] };
  return (data.codespaces || []).map(mapCodespace);
}

export async function startGitHubCodespace(token: string, name: string): Promise<void> {
  const res = await fetch(`${GITHUB_API}/user/codespaces/${encodeURIComponent(name)}/start`, {
    method: 'POST',
    headers: buildHeaders(token),
  });
  if (!res.ok && res.status !== 202) {
    throw new Error(`Failed to start Codespace (${res.status})`);
  }
}

export async function stopGitHubCodespace(token: string, name: string): Promise<void> {
  const res = await fetch(`${GITHUB_API}/user/codespaces/${encodeURIComponent(name)}/stop`, {
    method: 'POST',
    headers: buildHeaders(token),
  });
  if (!res.ok && res.status !== 202) {
    throw new Error(`Failed to stop Codespace (${res.status})`);
  }
}

export async function createGitHubCodespace(
  token: string,
  repoFullName: string,
  branch = 'main'
): Promise<Codespace> {
  const res = await fetch(
    `${GITHUB_API}/repos/${repoFullName.trim()}/codespaces`,
    {
      method: 'POST',
      headers: {
        ...buildHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: branch }),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not create Codespace (${res.status}): ${body.slice(0, 120)}`);
  }
  const created = (await res.json()) as GitHubCodespaceResponse;
  return mapCodespace(created);
}

export async function validateGitHubToken(token: string): Promise<string> {
  const res = await fetch(`${GITHUB_API}/user`, {
    headers: buildHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`Invalid GitHub token (${res.status})`);
  }
  const user = (await res.json()) as { login: string };
  return user.login;
}
