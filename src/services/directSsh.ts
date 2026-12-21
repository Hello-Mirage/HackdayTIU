import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface DirectSshConfig {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKey?: string;
  acceptChangedHostKey?: boolean;
}

interface NativeDirectSsh {
  connect: (config: DirectSshConfig) => Promise<{ ok: boolean; host: string }>;
  send: (data: string) => Promise<boolean>;
  resize: (cols: number, rows: number) => void;
  disconnect: () => Promise<boolean>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
}

const nativeSsh = (NativeModules.DirectSsh ?? null) as NativeDirectSsh | null;
const emitter =
  Platform.OS === 'android' && nativeSsh ? new NativeEventEmitter(nativeSsh) : null;

export function isDirectSshAvailable(): boolean {
  return Platform.OS === 'android' && Boolean(nativeSsh);
}

export async function connectDirectSsh(config: DirectSshConfig): Promise<void> {
  if (!nativeSsh) {
    throw new Error('Built-in SSH requires the installed Android APK (not Expo Go).');
  }
  await nativeSsh.connect(config);
}

export async function sendDirectSsh(data: string): Promise<void> {
  if (!nativeSsh) return;
  await nativeSsh.send(data);
}

export function resizeDirectSsh(cols: number, rows: number): void {
  try {
    nativeSsh?.resize(cols, rows);
  } catch {
    // ignore
  }
}

export async function disconnectDirectSsh(): Promise<void> {
  try {
    await nativeSsh?.disconnect();
  } catch {
    // ignore
  }
}

export function subscribeDirectSsh(handlers: {
  onData?: (chunk: string) => void;
  onConnected?: () => void;
  onHostKeySaved?: (host: string, fingerprint: string) => void;
  onError?: (msg: string) => void;
  onClosed?: () => void;
}): () => void {
  if (!emitter) return () => {};
  const subs = [
    emitter.addListener('DirectSshData', (evt) => {
      const payload = evt as { data?: string };
      if (payload?.data) handlers.onData?.(payload.data);
    }),
    emitter.addListener('DirectSshConnected', () => handlers.onConnected?.()),
    emitter.addListener('DirectSshHostKeySaved', (evt) => {
      const payload = evt as { host?: string; fingerprint?: string };
      if (payload?.host && payload?.fingerprint) {
        handlers.onHostKeySaved?.(payload.host, payload.fingerprint);
      }
    }),
    emitter.addListener('DirectSshError', (evt) => {
      const payload = evt as { message?: string };
      handlers.onError?.(payload?.message || 'SSH error');
    }),
    emitter.addListener('DirectSshClosed', () => handlers.onClosed?.()),
  ];
  return () => subs.forEach((s) => s.remove());
}
