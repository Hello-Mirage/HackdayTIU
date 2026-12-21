import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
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

interface BuiltInTerminalModalProps {
  visible: boolean;
  initialMode?: TerminalModalMode;
  codespace: Codespace | null;
  embeddedStatus?: EmbeddedTermuxStatus;
  ghToken?: string;
  pendingCommand?: string | null;
  onClearPendingCommand?: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const XTERM_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/css/xterm.css" />
<style>
  html, body, #term { margin:0; padding:0; width:100%; height:100%; background:#081819; overflow:hidden; }
  .xterm { padding:8px; height:100%; }
</style>
</head>
<body>
<div id="term"></div>
<script src="https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0.10.0/lib/addon-fit.js"></script>
<script>
  const term = new Terminal({
    cursorBlink: true,
    fontSize: 13,
    fontFamily: 'JetBrains Mono, ui-monospace, monospace',
    theme: {
      background: '#081819',
      foreground: '#eaf1ea',
      cursor: '#f3b94d',
      selectionBackground: 'rgba(243,185,77,0.28)',
      green: '#86d9a4',
      yellow: '#f3b94d',
      cyan: '#8fd3f4',
    }
  });
  const fit = new FitAddon.FitAddon();
  term.loadAddon(fit);
  term.open(document.getElementById('term'));
  fit.fit();
  function send(type, data) {
    window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type, ...data }));
  }
  term.onData(d => send('input', { data: d }));
  term.onResize(sz => send('resize', { cols: sz.cols, rows: sz.rows }));
  window.addEventListener('resize', () => { try { fit.fit(); } catch(e){} });
  window.__write = (txt) => { term.write(txt); };
  window.__clear = () => { term.clear(); };
  send('ready', { cols: term.cols, rows: term.rows });
</script>
</body>
</html>`;

export function BuiltInTerminalModal({
  visible,
  initialMode = 'termux',
  codespace,
  embeddedStatus,
  ghToken,
  pendingCommand,
  onClearPendingCommand,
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
  const termuxBufferRef = useRef<string>('');
  const termuxWebReadyRef = useRef(false);

  const webRef = useRef<WebView<{}> | null>(null);
  const termuxWebRef = useRef<WebView<{}> | null>(null);

  const embeddedReady = Boolean(embeddedStatus?.available);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, visible]);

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
        if (termuxWebReadyRef.current && termuxWebRef.current) {
          termuxWebRef.current.injectJavaScript(
            `window.__write && window.__write(${JSON.stringify(chunk)}); true;`
          );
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

  useEffect(() => {
    if (connected && pendingCommand && mode === 'ssh') {
      sendDirectSsh(`${pendingCommand}\n`).catch(() => {});
      onClearPendingCommand?.();
    }
  }, [connected, mode, onClearPendingCommand, pendingCommand]);

  const handleConnectSsh = async () => {
    setSshError(null);
    setConnecting(true);
    try {
      await connectDirectSsh({
        host: host.trim(),
        port: Number(port) || 22,
        username: username.trim(),
        password: password || undefined,
        privateKey: privateKey.trim() || undefined,
      });
    } catch (err) {
      setConnecting(false);
      setSshError(err instanceof Error ? err.message : 'SSH connection failed.');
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

  const handleTermuxWebMsg = (raw: string) => {
    try {
      const msg = JSON.parse(raw) as { type: string; data?: string; cols?: number; rows?: number };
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
      const msg = JSON.parse(raw) as { type: string; data?: string; cols?: number; rows?: number };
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
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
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

        {mode === 'termux' ? (
          embeddedReady ? (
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
                  <WebView
                    ref={termuxWebRef}
                    source={{ html: XTERM_HTML }}
                    style={styles.webview}
                    javaScriptEnabled
                    onMessage={(e: { nativeEvent: { data: string } }) =>
                      handleTermuxWebMsg(e.nativeEvent.data)
                    }
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.keysBar}
                    style={styles.keysWrap}
                  >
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
                    <Pressable onPress={handlePaste} style={styles.keyBtn}>
                      <Text style={styles.keyText}>PASTE</Text>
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
                        handleSendKey('curl -fsSL https://antigravity.google/cli/install.sh | bash\n')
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
          )
        ) : mode === 'web' ? (
          <View style={{ flex: 1 }}>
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
        ) : connected ? (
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
              <Pressable onPress={handlePaste} style={styles.keyBtn}>
                <Text style={styles.keyText}>PASTE</Text>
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
              onPress={handleConnectSsh}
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
        )}
      </SafeAreaView>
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
