import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface GhEmbeddedStatus {
  bundled: boolean;
  path: string;
  tunnelRunning: boolean;
}

interface NativeGhTunnel {
  getStatus: () => Promise<GhEmbeddedStatus>;
  runGh: (args: string[], ghToken?: string) => Promise<{ exitCode: number; output: string }>;
  startPortForward: (
    codespaceName: string,
    remotePort: number,
    localPort: number,
    ghToken?: string
  ) => Promise<{ ok: boolean; localPort: number }>;
  stopTunnel: () => Promise<boolean>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
}

const nativeGh = (NativeModules.GhTunnel ?? null) as NativeGhTunnel | null;
const emitter =
  Platform.OS === 'android' && nativeGh ? new NativeEventEmitter(nativeGh) : null;

export async function getGhEmbeddedStatus(): Promise<GhEmbeddedStatus> {
  if (Platform.OS === 'android' && nativeGh) {
    try {
      return await nativeGh.getStatus();
    } catch {
      return { bundled: false, path: '', tunnelRunning: false };
    }
  }
  return { bundled: false, path: '', tunnelRunning: false };
}

export async function runEmbeddedGh(
  args: string[],
  ghToken?: string
): Promise<{ exitCode: number; output: string }> {
  if (!nativeGh) {
    throw new Error('Bundled gh CLI runs inside CodeServer.apk.');
  }
  return await nativeGh.runGh(args, ghToken);
}

export async function startEmbeddedGhTunnel(params: {
  codespaceName: string;
  remotePort?: number;
  localPort?: number;
  ghToken?: string;
}): Promise<{ ok: boolean; localPort: number }> {
  if (!nativeGh) {
    throw new Error('Bundled gh CLI runs inside CodeServer.apk.');
  }
  return await nativeGh.startPortForward(
    params.codespaceName,
    params.remotePort ?? 2222,
    params.localPort ?? 2222,
    params.ghToken
  );
}

export async function stopEmbeddedGhTunnel(): Promise<void> {
  try {
    await nativeGh?.stopTunnel();
  } catch {
    // ignore
  }
}

export function subscribeGhTunnel(handlers: {
  onOutput?: (line: string) => void;
  onClosed?: (line: string) => void;
}): () => void {
  if (!emitter) return () => {};
  const subs = [
    emitter.addListener('GhTunnelOutput', (evt) => {
      const p = evt as { line?: string };
      if (p?.line) handlers.onOutput?.(p.line);
    }),
    emitter.addListener('GhTunnelClosed', (evt) => {
      const p = evt as { line?: string };
      handlers.onClosed?.(p?.line || 'closed');
    }),
  ];
  return () => subs.forEach((s) => s.remove());
}
