import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { XTERM_HTML } from './xtermBundle';
import {
  connectDirectSsh,
  disconnectDirectSsh,
  isDirectSshAvailable,
  resizeDirectSsh,
  sendDirectSsh,
  subscribeDirectSsh,
} from '../services/directSsh';
import {
  bootstrapEmbeddedTermux,
  type EmbeddedBootstrapProgress,
  type EmbeddedTermuxStatus,
  killEmbeddedSession,
  resizeEmbeddedSession,
  startEmbeddedSession,
  subscribeEmbeddedTermux,
  writeEmbeddedSession,
} from '../services/embeddedTermux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace } from '../types';

export type TerminalModalMode = 'termux' | 'web' | 'ssh';

function stripAnsi(input: string): string {
  return input
    .replace(/\x1b\][^\x07]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\r/g, '');
}

function extractBestUrl(text: string): string | null {
  const clean = stripAnsi(text);
  const lines = clean.split('\n');
  const candidates: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const startMatch = line.match(/https?:\/\/[^\s"'<>)\]]+/);
    if (!startMatch) continue;
    let url = startMatch[0];

    // If a CLI hard-wrapped a long OAuth URL across lines (no space, looks like URL tail), stitch it
    const lineTailMatchesEnd = line.trimEnd().endsWith(url);
    if (lineTailMatchesEnd) {
      let j = i + 1;
      while (j < lines.length && j <= i + 12) {
        const nextTrim = lines[j].trim();
        if (!nextTrim) break;
        // Stop on normal English prose lines (contains spaces) or new prompts
        if (/\s/.test(nextTrim) || nextTrim.startsWith('$') || nextTrim.startsWith('>')) break;
        // Must contain only valid URL characters
        if (!/^[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+$/.test(nextTrim)) break;
        // Don't swallow a completely new URL
        if (/^https?:\/\//i.test(nextTrim)) break;
        url += nextTrim;
        j++;
      }
    }

    url = url.replace(/[.,;:!?]+$/, '');
    if (url.length >= 12) candidates.push(url);
  }

  if (candidates.length === 0) return null;

  // Prefer a COMPLETE Google OAuth URL containing response_type=
  const completeAuth = [...candidates]
    .reverse()
    .find((u) => /accounts\.google\.com\/o\/oauth2/i.test(u) && /response_type=/i.test(u));
  if (completeAuth) return completeAuth;

  // Otherwise prefer any other auth URL (GitHub device flow, etc.) — skip truncated Google OAuth URLs
  const otherAuth = [...candidates]
    .reverse()
    .find(
      (u) =>
        !/accounts\.google\.com\/o\/oauth2/i.test(u) &&
        /oauth|signin|login|auth|device/i.test(u)
    );
  if (otherAuth) return otherAuth;

  const fallback = candidates[candidates.length - 1];
  if (/accounts\.google\.com\/o\/oauth2/i.test(fallback) && !/response_type=/i.test(fallback)) {
    return null;
  }
  return fallback;
}

interface BuiltInTerminalModalProps {
  visible: boolean;
  initialMode?: TerminalModalMode;
  codespace: Codespace | null;
  embeddedStatus?: EmbeddedTermuxStatus;
  ghToken?: string;
  pendingCommand?: string | null;
  onClearPendingCommand?: () => void;
  onSessionStateChange?: (live: boolean) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function BuiltInTerminalModal({
  visible,
  initialMode = 'termux',
  codespace,
  embeddedStatus,
  ghToken,
  pendingCommand,
  onClearPendingCommand,
  onSessionStateChange,
  onClose,
  onToast,
}: BuiltInTerminalModalProps) {
  const [mode, setMode] = useState<TerminalModalMode>(initialMode);
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('8022');
  const [username, setUsername] = useState('u0_a');
  const [password, setPassword] = useState('');
  const [privateKey, setPrivateKey] = useState('');
  const [showKey, setShowKey] = useState(false);

  const [connecting, setConnecting] = useState(false);
  const [connected, setConnected] = useState(false);
  const [sshError, setSshError] = useState<string | null>(null);
  const [ctrlOn, setCtrlOn] = useState(false);
  const [webUrl, setWebUrl] = useState(codespace?.webUrl || 'https://github.com/codespaces');

  const [termuxSessionId, setTermuxSessionId] = useState<string | null>(null);
  const [termuxStarting, setTermuxStarting] = useState(false);
  const [termuxError, setTermuxError] = useState<string | null>(null);
  const [termuxProgress, setTermuxProgress] = useState<EmbeddedBootstrapProgress | null>(null);
  const [termuxCols, setTermuxCols] = useState(80);
  const [termuxRows, setTermuxRows] = useState(24);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [detectedUrl, setDetectedUrl] = useState<string | null>(null);
  const [copySheetText, setCopySheetText] = useState<string | null>(null);
  const termuxBufferRef = useRef<string>('');
  const termuxPlainRef = useRef<string>('');
  const termuxWebReadyRef = useRef(false);
  const urlScanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const webRef = useRef<WebView<{}> | null>(null);
  const termuxWebRef = useRef<WebView<{}> | null>(null);

  const embeddedReady = Boolean(embeddedStatus?.available);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, visible]);

  useEffect(() => {
    onSessionStateChange?.(Boolean(termuxSessionId) || connected);
  }, [termuxSessionId, connected, onSessionStateChange]);

  // Track soft keyboard height so the extra-keys bar always floats directly above the keyboard
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s1 = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
      setTimeout(() => {
        termuxWebRef.current?.injectJavaScript(`window.dispatchEvent(new Event('resize')); true;`);
        webRef.current?.injectJavaScript(`window.dispatchEvent(new Event('resize')); true;`);
      }, 60);
    });
    const s2 = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
      setTimeout(() => {
        termuxWebRef.current?.injectJavaScript(`window.dispatchEvent(new Event('resize')); true;`);
        webRef.current?.injectJavaScript(`window.dispatchEvent(new Event('resize')); true;`);
      }, 60);
    });
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  useEffect(() => {
    if (codespace?.webUrl) {
      setWebUrl(codespace.webUrl);
    }
  }, [codespace?.webUrl]);

  // Subscribe to Embedded Termux PTY output, exit, and bootstrap progress
  useEffect(() => {
    if (!visible) return;
    const unsub = subscribeEmbeddedTermux({
      onBootstrap: (progress) => {
        setTermuxProgress(progress);
      },
      onData: (sid, chunk) => {
        if (termuxSessionId && sid !== termuxSessionId) return;
        termuxPlainRef.current = `${termuxPlainRef.current}${stripAnsi(chunk)}`.slice(-8000);
        if (termuxWebReadyRef.current && termuxWebRef.current) {
          termuxWebRef.current.injectJavaScript(
            `window.__write && window.__write(${JSON.stringify(chunk)}); true;`
          );
          // Only detect URLs from xterm's unwrapped buffer so partial chunks never truncate OAuth URLs
          if (urlScanTimerRef.current) clearTimeout(urlScanTimerRef.current);
          urlScanTimerRef.current = setTimeout(() => {
            termuxWebRef.current?.injectJavaScript(
              `window.__sendCopy && window.__sendCopy('url'); true;`
            );
          }, 500);
        } else {
          termuxBufferRef.current = `${termuxBufferRef.current}${chunk}`.slice(-32000);
        }
      },
      onExit: (sid, exitCode) => {
        if (termuxSessionId && sid !== termuxSessionId) return;
        setTermuxSessionId(null);
        termuxWebRef.current?.injectJavaScript(
          `window.__write && window.__write("\\r\\n\\x1b[33m[Termux exited: ${exitCode}]\\x1b[0m\\r\\n"); true;`
        );
      },
    });
    return unsub;
  }, [visible, termuxSessionId]);

  const handleStartEmbeddedTermux = async (cmdOverride?: string | null) => {
    if (!embeddedReady) {
      setTermuxError(
        'Embedded Termux runs inside the compiled Android APK (package com.termux with bootstrap-aarch64.zip).'
      );
      return;
    }
    setTermuxError(null);
    setTermuxStarting(true);
    try {
      await bootstrapEmbeddedTermux();
      if (termuxSessionId) {
        await killEmbeddedSession(termuxSessionId);
        setTermuxSessionId(null);
      }
      termuxBufferRef.current = '';
      const env: Record<string, string> = {};
      if (ghToken?.trim()) {
        env.GH_TOKEN = ghToken.trim();
      }
      const res = await startEmbeddedSession({
        command: cmdOverride ?? null,
        cols: termuxCols,
        rows: termuxRows,
        env,
      });
      setTermuxSessionId(res.sessionId);
    } catch (err) {
      setTermuxError(err instanceof Error ? err.message : 'Failed to start embedded Termux.');
    } finally {
      setTermuxStarting(false);
    }
  };

  // Auto-start embedded Termux when modal opens on the Termux tab
  useEffect(() => {
    if (!visible || mode !== 'termux' || !embeddedReady) return;
    if (termuxSessionId || termuxStarting) return;
    handleStartEmbeddedTermux(pendingCommand || null);
    if (pendingCommand) {
      onClearPendingCommand?.();
    }
  }, [visible, mode, embeddedReady]);

  // If a pendingCommand arrives while Termux session is already alive, run it right inside
  useEffect(() => {
    if (visible && mode === 'termux' && termuxSessionId && pendingCommand) {
      writeEmbeddedSession(termuxSessionId, `${pendingCommand}\r`).catch(() => {});
      onClearPendingCommand?.();
    }
  }, [visible, mode, termuxSessionId, pendingCommand, onClearPendingCommand]);

  useEffect(() => {
    if (!visible) return;
    const unsub = subscribeDirectSsh({
      onConnected: () => {
        setConnected(true);
        setConnecting(false);
        setSshError(null);
      },
      onHostKeySaved: (savedHost, fp) => {
        onToast(`Saved host key for ${savedHost} (${fp.slice(0, 18)}…)`);
      },
      onData: (chunk) => {
        webRef.current?.injectJavaScript(
          `window.__write && window.__write(${JSON.stringify(chunk)}); true;`
        );
      },
      onError: (msg) => {
        setSshError(msg);
        setConnecting(false);
      },
      onClosed: () => {
        setConnected(false);
        setConnecting(false);
        webRef.current?.injectJavaScript(
          `window.__write && window.__write("\\r\\n\\x1b[33m[session closed]\\x1b[0m\\r\\n"); true;`
        );
      },
    });
    return unsub;
  }, [visible]);

  // Refit xterm.js cleanly when switching back to the Termux tab
  useEffect(() => {
    if (visible && mode === 'termux' && termuxWebReadyRef.current) {
      const t = setTimeout(() => {
        termuxWebRef.current?.injectJavaScript(
          `window.dispatchEvent(new Event('resize')); true;`
        );
      }, 60);
      return () => clearTimeout(t);
    }
  }, [visible, mode]);

  useEffect(() => {
    if (connected && pendingCommand && mode === 'ssh') {
      sendDirectSsh(`${pendingCommand}\n`).catch(() => {});
      onClearPendingCommand?.();
    }
  }, [connected, mode, onClearPendingCommand, pendingCommand]);

  const handleConnectSsh = async (acceptChangedHostKey = false) => {
    setSshError(null);
    setConnecting(true);
    try {
      await connectDirectSsh({
        host: host.trim(),
        port: Number(port) || 22,
        username: username.trim(),
        password: password || undefined,
        privateKey: privateKey.trim() || undefined,
        acceptChangedHostKey,
      });
    } catch (err) {
      setConnecting(false);
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : 'SSH connection failed.';
      if (code === 'HOST_KEY_CHANGED' || msg.includes('has CHANGED')) {
        Alert.alert('SSH Host Key Changed', msg, [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Trust New Key',
            style: 'destructive',
            onPress: () => handleConnectSsh(true),
          },
        ]);
      }
      setSshError(msg);
    }
  };

  const handleSendKey = (seq: string) => {
    if (mode === 'termux' && termuxSessionId) {
      writeEmbeddedSession(termuxSessionId, seq).catch(() => {});
      return;
    }
    if (!connected) return;
    sendDirectSsh(seq).catch(() => {});
  };

  const handlePaste = async () => {
    const txt = await Clipboard.getStringAsync();
    if (!txt) return;
    if (mode === 'termux' && termuxSessionId) {
      writeEmbeddedSession(termuxSessionId, txt).catch(() => {});
      onToast('Pasted into Termux');
      return;
    }
    if (connected) {
      sendDirectSsh(txt).catch(() => {});
      onToast('Pasted into shell');
    } else {
      onToast('Clipboard ready');
    }
  };

  const handleCopyFromTermux = (openSheet = false) => {
    const modeName = openSheet ? 'sheet' : 'clipboard';
    const ref = mode === 'ssh' ? webRef.current : termuxWebRef.current;
    ref?.injectJavaScript(
      `window.__sendCopy && window.__sendCopy(${JSON.stringify(modeName)}); true;`
    );
  };

  const handleOpenDetectedUrl = async () => {
    if (!detectedUrl) return;
    try {
      await Linking.openURL(detectedUrl);
    } catch {
      await Clipboard.setStringAsync(detectedUrl);
      onToast('URL copied to clipboard');
    }
  };

  const handleCopyDetectedUrl = async () => {
    if (!detectedUrl) return;
    await Clipboard.setStringAsync(detectedUrl);
    onToast('Sign-in URL copied');
  };

  const handleTermuxWebMsg = (raw: string) => {
    try {
      const msg = JSON.parse(raw) as {
        type: string;
        data?: string;
        text?: string;
        mode?: string;
        cols?: number;
        rows?: number;
      };
      if (msg.type === 'copy') {
        const text = (msg.text || '').trim();
        if (msg.mode === 'url') {
          const found = extractBestUrl(text);
          if (found) {
            setDetectedUrl((prev) => (prev === found ? prev : found));
          }
          return;
        }
        if (!text) {
          onToast('Nothing to copy yet');
          return;
        }
        if (msg.mode === 'sheet') {
          setCopySheetText(text);
        } else {
          Clipboard.setStringAsync(text).then(() => onToast('Copied terminal text'));
        }
        return;
      }
      if (msg.type === 'ready') {
        termuxWebReadyRef.current = true;
        if (msg.cols && msg.rows) {
          setTermuxCols(msg.cols);
          setTermuxRows(msg.rows);
          if (termuxSessionId) {
            resizeEmbeddedSession(termuxSessionId, msg.cols, msg.rows);
          }
        }
        if (termuxBufferRef.current) {
          const pending = termuxBufferRef.current;
          termuxBufferRef.current = '';
          termuxWebRef.current?.injectJavaScript(
            `window.__write && window.__write(${JSON.stringify(pending)}); true;`
          );
        }
      } else if (msg.type === 'input' && msg.data && termuxSessionId) {
        let payload = msg.data;
        if (ctrlOn && payload.length === 1) {
          const code = payload.toUpperCase().charCodeAt(0);
          if (code >= 64 && code <= 95) {
            payload = String.fromCharCode(code - 64);
          }
          setCtrlOn(false);
        }
        writeEmbeddedSession(termuxSessionId, payload).catch(() => {});
      } else if (msg.type === 'resize' && msg.cols && msg.rows) {
        setTermuxCols(msg.cols);
        setTermuxRows(msg.rows);
        if (termuxSessionId) {
          resizeEmbeddedSession(termuxSessionId, msg.cols, msg.rows);
        }
      }
    } catch {
      // ignore
    }
  };

  const handleWebMsg = (raw: string) => {
    try {
      const msg = JSON.parse(raw) as {
        type: string;
        data?: string;
        text?: string;
        mode?: string;
        cols?: number;
        rows?: number;
      };
      if (msg.type === 'copy') {
        const text = (msg.text || '').trim();
        if (!text) {
          onToast('Nothing to copy yet');
          return;
        }
        if (msg.mode === 'sheet') {
          setCopySheetText(text);
        } else {
          Clipboard.setStringAsync(text).then(() => onToast('Copied terminal text'));
        }
        return;
      }
      if (msg.type === 'input' && msg.data && connected) {
        let payload = msg.data;
        if (ctrlOn && payload.length === 1) {
          const code = payload.toUpperCase().charCodeAt(0);
          if (code >= 64 && code <= 95) {
            payload = String.fromCharCode(code - 64);
          }
          setCtrlOn(false);
        }
        sendDirectSsh(payload).catch(() => {});
      } else if ((msg.type === 'resize' || msg.type === 'ready') && msg.cols && msg.rows) {
        resizeDirectSsh(msg.cols, msg.rows);
      }
    } catch {
      // ignore
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={[
          styles.safe,
          keyboardHeight > 0 && { paddingBottom: keyboardHeight },
        ]}
        edges={['top', 'bottom']}
      >
        {/* Top bar */}
        <View style={styles.top}>
          <View style={styles.topLeft}>
            <View
              style={[
                styles.dot,
                ((mode === 'termux' && Boolean(termuxSessionId)) ||
                  (mode === 'ssh' && connected)) && { backgroundColor: COLORS.ok },
              ]}
            />
            <Text style={styles.title} numberOfLines={1}>
              {codespace?.displayName || 'Built-in Terminal'}
            </Text>
          </View>
          <View style={styles.topActions}>
            {mode === 'termux' && termuxSessionId ? (
              <Pressable
                onPress={() => {
                  killEmbeddedSession(termuxSessionId).then(() => {
                    setTermuxSessionId(null);
                    handleStartEmbeddedTermux(null);
                  });
                }}
                style={styles.iconBtn}
                accessibilityLabel="Restart Termux session"
              >
                <Ionicons name="refresh" size={17} color={COLORS.text} />
              </Pressable>
            ) : null}
            {connected && mode === 'ssh' ? (
              <Pressable
                onPress={() => disconnectDirectSsh()}
                style={styles.iconBtn}
                accessibilityLabel="Disconnect SSH"
              >
                <Ionicons name="power" size={17} color={COLORS.error} />
              </Pressable>
            ) : null}
            <Pressable onPress={onClose} style={styles.iconBtn} accessibilityLabel="Close">
              <Ionicons name="close" size={19} color={COLORS.text} />
            </Pressable>
          </View>
        </View>

        {/* Mode toggle */}
        <View style={styles.segWrap}>
          <View style={styles.seg}>
            <Pressable
              onPress={() => setMode('termux')}
              style={[styles.segBtn, mode === 'termux' && styles.segOn]}
            >
              <Text style={[styles.segText, mode === 'termux' && styles.segTextOn]}>
                Termux
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('web')}
              style={[styles.segBtn, mode === 'web' && styles.segOn]}
            >
              <Text style={[styles.segText, mode === 'web' && styles.segTextOn]}>
                Web IDE
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMode('ssh')}
              style={[styles.segBtn, mode === 'ssh' && styles.segOn]}
            >
              <Text style={[styles.segText, mode === 'ssh' && styles.segTextOn]}>
                SSH
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Keep Termux WebView mounted (hidden when switching tabs) so switching to Web IDE or SSH never wipes the screen */}
        <View style={{ flex: mode === 'termux' ? 1 : 0, display: mode === 'termux' ? 'flex' : 'none' }}>
          {embeddedReady ? (
            <View style={{ flex: 1 }}>
              {termuxStarting && !termuxSessionId ? (
                <View style={styles.loading}>
                  <ActivityIndicator size="large" color={COLORS.accent} />
                  <Text style={styles.loadingText}>
                    {termuxProgress?.stage || 'Starting embedded Termux…'}
                  </Text>
                  {termuxProgress && termuxProgress.percent > 0 ? (
                    <Text style={[styles.loadingText, { color: COLORS.accent, fontSize: 12 }]}>
                      {termuxProgress.percent}%
                    </Text>
                  ) : null}
                </View>
              ) : termuxError && !termuxSessionId ? (
                <View style={styles.sshForm}>
                  <Text style={styles.formTitle}>Embedded Termux</Text>
                  <Text style={styles.errText}>{termuxError}</Text>
                  <Pressable
                    onPress={() => handleStartEmbeddedTermux(null)}
                    style={({ pressed }) => [styles.connectBtn, pressed && { opacity: 0.88 }]}
                  >
                    <Text style={styles.connectText}>Retry</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View style={{ flex: 1, position: 'relative' }}>
                    <WebView
                      ref={termuxWebRef}
                      source={{ html: XTERM_HTML }}
                      style={styles.webview}
                      javaScriptEnabled
                      onMessage={(e: { nativeEvent: { data: string } }) =>
                        handleTermuxWebMsg(e.nativeEvent.data)
                      }
                    />
                    {detectedUrl ? (
                      <View style={styles.urlDetectFloating}>
                        <Ionicons name="link-outline" size={14} color={COLORS.accent} />
                        <Pressable
                          onPress={handleCopyDetectedUrl}
                          style={({ pressed }) => [styles.urlActionBtn, pressed && { opacity: 0.78 }]}
                        >
                          <Text style={styles.urlActionText}>Copy URL</Text>
                        </Pressable>
                        <Pressable
                          onPress={handleOpenDetectedUrl}
                          style={({ pressed }) => [
                            styles.urlActionBtn,
                            styles.urlActionPrimary,
                            pressed && { opacity: 0.82 },
                          ]}
                        >
                          <Text style={styles.urlActionPrimaryText}>Open</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => setDetectedUrl(null)}
                          accessibilityLabel="Dismiss URL"
                          style={{ paddingHorizontal: 2, paddingVertical: 2 }}
                        >
                          <Ionicons name="close" size={15} color={COLORS.idle} />
                        </Pressable>
                      </View>
                    ) : null}
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.keysBar}
                    style={styles.keysWrap}
                  >
                    <Pressable onPress={() => handleCopyFromTermux(false)} style={styles.keyBtn}>
                      <Text style={[styles.keyText, { color: COLORS.accent }]}>COPY</Text>
                    </Pressable>
                    <Pressable onPress={() => handleCopyFromTermux(true)} style={styles.keyBtn}>
                      <Text style={styles.keyText}>SELECT</Text>
                    </Pressable>
                    <Pressable onPress={handlePaste} style={styles.keyBtn}>
                      <Text style={styles.keyText}>PASTE</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\x1b')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>ESC</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setCtrlOn((v) => !v)}
                      style={[styles.keyBtn, ctrlOn && styles.keyBtnOn]}
                    >
                      <Text style={[styles.keyText, ctrlOn && styles.keyTextOn]}>CTRL</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\t')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>TAB</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\x1b[A')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>↑</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\x1b[B')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>↓</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\x1b[D')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>←</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('\x1b[C')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>→</Text>
                    </Pressable>
                    <Pressable onPress={() => handleSendKey('|')} style={styles.keyBtn}>
                      <Text style={styles.keyText}>|</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        handleSendKey('pkg update -y && pkg install -y openssh gh git curl jq tmux nodejs-lts\n')
                      }
                      style={styles.keyBtn}
                    >
                      <Text style={[styles.keyText, { color: COLORS.ok }]}>+ pkgs</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        handleSendKey(
                          'export PATH="$HOME/.local/bin:$PATH" && curl -fsSL https://antigravity.google/cli/install.sh | bash && hash -r && ~/.local/bin/agy\n'
                        )
                      }
                      style={styles.keyBtn}
                    >
                      <Text style={[styles.keyText, { color: COLORS.accent }]}>+ agy</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        handleSendKey('curl -fsSL https://claude.ai/install.sh | bash\n')
                      }
                      style={styles.keyBtn}
                    >
                      <Text style={[styles.keyText, { color: COLORS.accent }]}>+ claude</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleSendKey('npm install -g @openai/codex\n')}
                      style={styles.keyBtn}
                    >
                      <Text style={[styles.keyText, { color: COLORS.ok }]}>+ codex</Text>
                    </Pressable>
                  </ScrollView>
                </>
              )}
            </View>
          ) : (
            <ScrollView contentContainerStyle={styles.sshForm}>
              <Text style={styles.formTitle}>Embedded Termux</Text>
              <Text style={styles.formSub}>
                This build includes the embedded Termux PTY engine (`libtermux.so`) and Termux
                bootstrap (`bootstrap-aarch64.zip`). Install the compiled Android release APK to
                run a real local Termux shell right inside CodeServer.
              </Text>
              <View style={styles.warnBox}>
                <Text style={styles.warnText}>
                  Running in preview mode right now — switch to the Web IDE tab above to open your
                  Codespace immediately.
                </Text>
              </View>
              <Pressable
                onPress={() => setMode('web')}
                style={({ pressed }) => [styles.connectBtn, pressed && { opacity: 0.88 }]}
              >
                <Text style={styles.connectText}>Open Web IDE</Text>
              </Pressable>
            </ScrollView>
          )}
        </View>

        {/* Keep Web IDE WebView mounted once visited so it doesn't reload on tab switch */}
        <View style={{ flex: mode === 'web' ? 1 : 0, display: mode === 'web' ? 'flex' : 'none' }}>
          <View style={styles.urlBar}>
            <Ionicons name="lock-closed" size={13} color={COLORS.ok} />
            <TextInput
              value={webUrl}
              onChangeText={setWebUrl}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="https://github.com/codespaces or ttyd URL"
              placeholderTextColor={COLORS.idle}
              style={styles.urlInput}
            />
          </View>
          <WebView
            source={{ uri: webUrl }}
            style={styles.webview}
            javaScriptEnabled
            domStorageEnabled
            startInLoadingState
            renderLoading={() => (
              <View style={styles.loading}>
                <ActivityIndicator size="large" color={COLORS.accent} />
                <Text style={styles.loadingText}>Opening Codespace terminal…</Text>
              </View>
            )}
          />
        </View>

        {mode === 'ssh' ? (connected ? (
          <View style={{ flex: 1 }}>
            <WebView
              ref={webRef}
              source={{ html: XTERM_HTML }}
              style={styles.webview}
              javaScriptEnabled
              onMessage={(e: { nativeEvent: { data: string } }) => handleWebMsg(e.nativeEvent.data)}
            />
            {/* Extra keys bar for phone coding */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.keysBar}
              style={styles.keysWrap}
            >
              <Pressable onPress={() => handleCopyFromTermux(false)} style={styles.keyBtn}>
                <Text style={[styles.keyText, { color: COLORS.accent }]}>COPY</Text>
              </Pressable>
              <Pressable onPress={() => handleCopyFromTermux(true)} style={styles.keyBtn}>
                <Text style={styles.keyText}>SELECT</Text>
              </Pressable>
              <Pressable onPress={handlePaste} style={styles.keyBtn}>
                <Text style={styles.keyText}>PASTE</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\x1b')} style={styles.keyBtn}>
                <Text style={styles.keyText}>ESC</Text>
              </Pressable>
              <Pressable
                onPress={() => setCtrlOn((v) => !v)}
                style={[styles.keyBtn, ctrlOn && styles.keyBtnOn]}
              >
                <Text style={[styles.keyText, ctrlOn && styles.keyTextOn]}>CTRL</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\t')} style={styles.keyBtn}>
                <Text style={styles.keyText}>TAB</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\x1b[A')} style={styles.keyBtn}>
                <Text style={styles.keyText}>↑</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\x1b[B')} style={styles.keyBtn}>
                <Text style={styles.keyText}>↓</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\x1b[D')} style={styles.keyBtn}>
                <Text style={styles.keyText}>←</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('\x1b[C')} style={styles.keyBtn}>
                <Text style={styles.keyText}>→</Text>
              </Pressable>
              <Pressable onPress={() => handleSendKey('|')} style={styles.keyBtn}>
                <Text style={styles.keyText}>|</Text>
              </Pressable>
              <Pressable
                onPress={() => handleSendKey('curl -fsSL https://antigravity.google/cli/install.sh | bash\n')}
                style={styles.keyBtn}
              >
                <Text style={[styles.keyText, { color: COLORS.accent }]}>+ agy</Text>
              </Pressable>
              <Pressable
                onPress={() => handleSendKey('curl -fsSL https://claude.ai/install.sh | bash\n')}
                style={styles.keyBtn}
              >
                <Text style={[styles.keyText, { color: COLORS.accent }]}>+ claude</Text>
              </Pressable>
              <Pressable
                onPress={() => handleSendKey('npm install -g @openai/codex\n')}
                style={styles.keyBtn}
              >
                <Text style={[styles.keyText, { color: COLORS.ok }]}>+ codex</Text>
              </Pressable>
            </ScrollView>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.sshForm}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.formTitle}>Connect via built-in SSH</Text>
            <Text style={styles.formSub}>
              Uses native JSch PTY + xterm.js right inside CodeServer — works with any SSH server,
              VPS, tunnel, or local Termux sshd (127.0.0.1:8022).
            </Text>

            {!isDirectSshAvailable() ? (
              <View style={styles.warnBox}>
                <Text style={styles.warnText}>
                  Built-in SSH native module runs inside CodeServer.apk (use Codespace IDE tab
                  above in Expo Go!).
                </Text>
              </View>
            ) : null}

            <View style={styles.row2}>
              <View style={{ flex: 2, gap: 6 }}>
                <Text style={styles.label}>Host</Text>
                <TextInput
                  value={host}
                  onChangeText={setHost}
                  placeholder="127.0.0.1 or server IP"
                  placeholderTextColor={COLORS.idle}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={styles.label}>Port</Text>
                <TextInput
                  value={port}
                  onChangeText={setPort}
                  keyboardType="number-pad"
                  placeholder="22"
                  placeholderTextColor={COLORS.idle}
                  style={styles.input}
                />
              </View>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Username</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="root / ubuntu / u0_a..."
                placeholderTextColor={COLORS.idle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>

            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Password (optional if using SSH key)</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={COLORS.idle}
                style={styles.input}
              />
            </View>

            <Pressable onPress={() => setShowKey((v) => !v)}>
              <Text style={styles.keyToggle}>
                {showKey ? 'Hide private key' : '+ Paste Ed25519 / RSA private key'}
              </Text>
            </Pressable>

            {showKey ? (
              <TextInput
                value={privateKey}
                onChangeText={setPrivateKey}
                multiline
                placeholder="-----BEGIN OPENSSH PRIVATE KEY-----"
                placeholderTextColor={COLORS.idle}
                style={[styles.input, { height: 110, paddingTop: 12, textAlignVertical: 'top' }]}
              />
            ) : null}

            {sshError ? <Text style={styles.errText}>{sshError}</Text> : null}

            <Pressable
              onPress={() => handleConnectSsh(false)}
              disabled={connecting}
              style={({ pressed }) => [styles.connectBtn, pressed && { opacity: 0.88 }]}
            >
              {connecting ? (
                <ActivityIndicator size="small" color={COLORS.accentInk} />
              ) : (
                <Text style={styles.connectText}>Open live shell</Text>
              )}
            </Pressable>
          </ScrollView>
        )) : null}
      </SafeAreaView>

      {/* Native selectable text sheet so Android long-press copy always works */}
      <Modal
        visible={copySheetText !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setCopySheetText(null)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.copySheet}>
            <View style={styles.copySheetHead}>
              <Text style={styles.copySheetTitle}>Copy terminal output</Text>
              <Pressable onPress={() => setCopySheetText(null)} style={styles.iconBtn}>
                <Ionicons name="close" size={18} color={COLORS.text} />
              </Pressable>
            </View>
            <ScrollView style={styles.copySheetScroll}>
              <Text style={styles.copySheetText} selectable>
                {copySheetText || ''}
              </Text>
            </ScrollView>
            <Pressable
              onPress={async () => {
                if (copySheetText) {
                  await Clipboard.setStringAsync(copySheetText);
                  onToast('Copied all output');
                }
                setCopySheetText(null);
              }}
              style={({ pressed }) => [styles.connectBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.connectText}>Copy all</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 17,
    flex: 1,
  },
  topActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segWrap: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.chip,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.copy,
    alignItems: 'center',
  },
  segOn: {
    backgroundColor: COLORS.raise,
  },
  segText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  segTextOn: {
    color: COLORS.text,
  },
  urlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: COLORS.panel,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.line,
  },
  urlInput: {
    flex: 1,
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  webview: {
    flex: 1,
    backgroundColor: COLORS.outerBg,
  },
  loading: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
  },
  keysWrap: {
    maxHeight: 50,
    backgroundColor: COLORS.panel,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  urlDetectFloating: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(21, 50, 52, 0.94)',
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 6,
  },
  urlActionBtn: {
    backgroundColor: COLORS.panel,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  urlActionText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
  },
  urlActionPrimary: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  urlActionPrimaryText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 12,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8,24,25,0.78)',
    justifyContent: 'flex-end',
  },
  copySheet: {
    backgroundColor: COLORS.panel,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: COLORS.line,
    padding: 18,
    maxHeight: '72%',
    gap: 12,
  },
  copySheetHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  copySheetTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
  copySheetScroll: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.cmd,
    padding: 12,
    maxHeight: 320,
  },
  copySheetText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 18,
  },
  keysBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  keyBtn: {
    backgroundColor: COLORS.raise,
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  keyBtnOn: {
    backgroundColor: COLORS.accent,
  },
  keyText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  keyTextOn: {
    color: COLORS.accentInk,
  },
  sshForm: {
    padding: 20,
    gap: 14,
  },
  formTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 24,
  },
  formSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
  },
  warnBox: {
    backgroundColor: 'rgba(243, 185, 77, 0.14)',
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    borderRadius: RADIUS.chip,
    padding: 12,
  },
  warnText: {
    color: COLORS.accent,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 18,
  },
  row2: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  input: {
    height: 48,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 14,
    paddingHorizontal: 13,
  },
  keyToggle: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  errText: {
    color: COLORS.error,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
  connectBtn: {
    height: 54,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  connectText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 16.5,
  },
});
