import { Codespace, CodespaceState, GitHubRepo } from '../types';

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

interface GitHubRepoResponse {
  id: number;
  name: string;
  full_name: string;
  default_branch?: string;
  description?: string | null;
  private: boolean;
  updated_at?: string;
}

export interface GitHubDeviceCodeResponse {
  device_code: string;
  user_code: string;
  verification_uri: string;
  expires_in: number;
  interval: number;
}

function normalizeState(raw: string): CodespaceState {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'available' || s === 'running' || s === 'started') return 'Available';
  if (s === 'shutdown' || s === 'stopped') return 'Shutdown';
  if (s === 'starting' || s === 'provisioning' || s === 'queued' || s === 'awaiting' || s === 'updating') {
    return 'Starting';
  }
  if (s === 'stopping' || s === 'shuttingdown' || s === 'exporting') return 'Stopping';
  if (s === 'rebuilding') return 'Rebuilding';
  return 'Unknown';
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

function mapRepo(repo: GitHubRepoResponse): GitHubRepo {
  return {
    id: String(repo.id),
    name: repo.name,
    fullName: repo.full_name,
    defaultBranch: repo.default_branch || 'main',
    description: repo.description || null,
    isPrivate: Boolean(repo.private),
    updatedAt: formatRelativeTime(repo.updated_at),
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

export async function fetchGitHubCodespaces(token: string): Promise<Codespace[]> {
  const res = await fetch(`${GITHUB_API}/user/codespaces?per_page=30&_t=${Date.now()}`, {
    headers: {
      ...buildHeaders(token),
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub API ${res.status}: ${body.slice(0, 120)}`);
  }
  const data = (await res.json()) as { codespaces: GitHubCodespaceResponse[] };
  return (data.codespaces || []).map(mapCodespace);
}

export async function fetchGitHubRepos(token: string): Promise<GitHubRepo[]> {
  const res = await fetch(
    `${GITHUB_API}/user/repos?sort=updated&per_page=40&affiliation=owner,collaborator,organization_member`,
    {
      headers: buildHeaders(token),
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not load repos (${res.status}): ${body.slice(0, 120)}`);
  }
  const repos = (await res.json()) as GitHubRepoResponse[];
  return (repos || []).map(mapRepo);
}

export async function createGitHubRepo(
  token: string,
  name: string,
  options: { description?: string; isPrivate?: boolean } = {}
): Promise<GitHubRepo> {
  const res = await fetch(`${GITHUB_API}/user/repos`, {
    method: 'POST',
    headers: {
      ...buildHeaders(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: name.trim(),
      description: options.description?.trim() || undefined,
      private: Boolean(options.isPrivate),
      auto_init: true, // initializes main branch so Codespace can start immediately
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Could not create repo (${res.status}): ${body.slice(0, 140)}`);
  }
  const created = (await res.json()) as GitHubRepoResponse;
  return mapRepo(created);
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

/**
 * Optional GitHub OAuth Device Flow (requires a GitHub OAuth App Client ID
 * with Device Flow enabled). Allows sign-in via an 8-digit code in the browser.
 */
export async function requestGitHubDeviceCode(
  clientId: string
): Promise<GitHubDeviceCodeResponse> {
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `client_id=${encodeURIComponent(clientId.trim())}&scope=${encodeURIComponent(
      'codespace repo read:org'
    )}`,
  });
  if (!res.ok) {
    throw new Error(`Device Flow error (${res.status})`);
  }
  return (await res.json()) as GitHubDeviceCodeResponse;
}

export async function pollGitHubDeviceToken(
  clientId: string,
  deviceCode: string
): Promise<{ accessToken?: string; pending?: boolean; error?: string }> {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: `client_id=${encodeURIComponent(clientId.trim())}&device_code=${encodeURIComponent(
      deviceCode
    )}&grant_type=urn:ietf:params:oauth:grant-type:device_code`,
  });
  const data = (await res.json()) as { access_token?: string; error?: string };
  if (data.access_token) {
    return { accessToken: data.access_token };
  }
  if (data.error === 'authorization_pending' || data.error === 'slow_down') {
    return { pending: true };
  }
  return { error: data.error || 'Authorization failed' };
}
