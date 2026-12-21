import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export interface EmbeddedTermuxStatus {
  available: boolean;
  ptyLoaded: boolean;
  hasBootstrapAsset: boolean;
  bootstrapped: boolean;
  bootstrapping: boolean;
  packageName: string;
  prefix: string;
  home: string;
  arch: string;
  sessionCount: number;
  targetSdk: number;
  error?: string;
}

export interface EmbeddedBootstrapProgress {
  stage: string;
  percent: number;
  done: boolean;
  error?: string;
}

export interface EmbeddedHeadlessResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  timedOut: boolean;
}

interface NativeEmbeddedTermux {
  getStatus: () => Promise<EmbeddedTermuxStatus>;
  bootstrap: () => Promise<{ ok: boolean; prefix: string; home: string }>;
  startSession: (
    command: string | null,
    cols: number,
    rows: number,
    extraEnv: Record<string, string> | null
  ) => Promise<{ ok: boolean; sessionId: string; pid: number }>;
  writeSession: (sessionId: string, data: string) => Promise<boolean>;
  resizeSession: (sessionId: string, cols: number, rows: number) => void;
  killSession: (sessionId: string) => Promise<boolean>;
  runHeadless: (
    command: string,
    timeoutMs: number,
    extraEnv: Record<string, string> | null
  ) => Promise<EmbeddedHeadlessResult>;
  addListener: (eventName: string) => void;
  removeListeners: (count: number) => void;
}

const nativeEmbedded = (NativeModules.EmbeddedTermux ?? null) as NativeEmbeddedTermux | null;
const emitter =
  Platform.OS === 'android' && nativeEmbedded ? new NativeEventEmitter(nativeEmbedded) : null;

export const DEFAULT_EMBEDDED_STATUS: EmbeddedTermuxStatus = {
  available: false,
  ptyLoaded: false,
  hasBootstrapAsset: false,
  bootstrapped: false,
  bootstrapping: false,
  packageName: '',
  prefix: '',
  home: '',
  arch: '',
  sessionCount: 0,
  targetSdk: 0,
  error: '',
};

export function isEmbeddedTermuxNative(): boolean {
  return Platform.OS === 'android' && nativeEmbedded !== null;
}

export async function getEmbeddedTermuxStatus(): Promise<EmbeddedTermuxStatus> {
  if (!isEmbeddedTermuxNative() || !nativeEmbedded) {
    return DEFAULT_EMBEDDED_STATUS;
  }
  try {
    return await nativeEmbedded.getStatus();
  } catch {
    return DEFAULT_EMBEDDED_STATUS;
  }
}

export async function bootstrapEmbeddedTermux(): Promise<{
  ok: boolean;
  prefix: string;
  home: string;
}> {
  if (!nativeEmbedded) {
    throw new Error('Embedded Termux runs inside the compiled Android APK.');
  }
  return await nativeEmbedded.bootstrap();
}

export async function startEmbeddedSession(params?: {
  command?: string | null;
  cols?: number;
  rows?: number;
  env?: Record<string, string> | null;
}): Promise<{ ok: boolean; sessionId: string; pid: number }> {
  if (!nativeEmbedded) {
    throw new Error('Embedded Termux runs inside the compiled Android APK.');
  }
  return await nativeEmbedded.startSession(
    params?.command ?? null,
    params?.cols ?? 80,
    params?.rows ?? 24,
    params?.env ?? null
  );
}

export async function writeEmbeddedSession(sessionId: string, data: string): Promise<void> {
  if (!nativeEmbedded) return;
  await nativeEmbedded.writeSession(sessionId, data);
}

export function resizeEmbeddedSession(sessionId: string, cols: number, rows: number): void {
  if (!nativeEmbedded) return;
  nativeEmbedded.resizeSession(sessionId, cols, rows);
}

export async function killEmbeddedSession(sessionId: string): Promise<void> {
  if (!nativeEmbedded) return;
  try {
    await nativeEmbedded.killSession(sessionId);
  } catch {
    // ignore
  }
}

export async function runEmbeddedHeadless(
  command: string,
  options?: { timeoutMs?: number; env?: Record<string, string> | null }
): Promise<EmbeddedHeadlessResult> {
  if (!nativeEmbedded) {
    throw new Error('Embedded Termux runs inside the compiled Android APK.');
  }
  return await nativeEmbedded.runHeadless(
    command,
    options?.timeoutMs ?? 120_000,
    options?.env ?? null
  );
}

export function subscribeEmbeddedTermux(handlers: {
  onData?: (sessionId: string, data: string) => void;
  onExit?: (sessionId: string, exitCode: number) => void;
  onBootstrap?: (progress: EmbeddedBootstrapProgress) => void;
}): () => void {
  if (!emitter) return () => {};
  const subs = [
    emitter.addListener('EmbeddedTermuxData', (evt) => {
      const p = evt as { sessionId?: string; data?: string };
      if (p?.sessionId && typeof p.data === 'string') {
        handlers.onData?.(p.sessionId, p.data);
      }
    }),
    emitter.addListener('EmbeddedTermuxExit', (evt) => {
      const p = evt as { sessionId?: string; exitCode?: number };
      if (p?.sessionId) {
        handlers.onExit?.(p.sessionId, p.exitCode ?? -1);
      }
    }),
    emitter.addListener('EmbeddedTermuxBootstrap', (evt) => {
      const p = evt as EmbeddedBootstrapProgress;
      if (p && typeof p.stage === 'string') {
        handlers.onBootstrap?.(p);
      }
    }),
  ];
  return () => subs.forEach((s) => s.remove());
}
