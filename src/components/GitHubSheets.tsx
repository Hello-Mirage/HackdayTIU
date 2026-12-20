import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GITHUB_TOKEN_URL } from '../data/catalog';
import {
  GitHubDeviceCodeResponse,
  pollGitHubDeviceToken,
  requestGitHubDeviceCode,
} from '../services/github';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';

interface ConnectGitHubModalProps {
  visible: boolean;
  demoMode: boolean;
  githubUser: string | null;
  token: string;
  onClose: () => void;
  onSaveToken: (token: string) => void;
  onUseDemo: () => void;
  onToast: (msg: string) => void;
}

export function ConnectGitHubModal({
  visible,
  demoMode,
  githubUser,
  token,
  onClose,
  onSaveToken,
  onUseDemo,
  onToast,
}: ConnectGitHubModalProps) {
  const [tab, setTab] = useState<'token' | 'device'>('token');
  const [tokenDraft, setTokenDraft] = useState(token);
  const [clientId, setClientId] = useState('');
  const [deviceData, setDeviceData] = useState<GitHubDeviceCodeResponse | null>(null);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [deviceErr, setDeviceErr] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setTokenDraft(token);
  }, [token, visible]);

  useEffect(() => {
    if (!visible && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
      setDeviceData(null);
      setDeviceBusy(false);
      setDeviceErr(null);
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [visible]);

  const startDeviceFlow = async () => {
    if (!clientId.trim()) {
      setDeviceErr('Enter a GitHub OAuth App Client ID first.');
      return;
    }
    setDeviceErr(null);
    setDeviceBusy(true);
    try {
      const code = await requestGitHubDeviceCode(clientId.trim());
      setDeviceData(code);
      await Clipboard.setStringAsync(code.user_code);
      onToast(`Code ${code.user_code} copied`);
      Linking.openURL(code.verification_uri).catch(() => {});

      const intervalMs = Math.max(5, code.interval || 5) * 1000;
      if (pollRef.current) clearInterval(pollRef.current);
      pollRef.current = setInterval(async () => {
        try {
          const polled = await pollGitHubDeviceToken(clientId.trim(), code.device_code);
          if (polled.accessToken) {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            setDeviceBusy(false);
            setDeviceData(null);
            onSaveToken(polled.accessToken);
            onClose();
          } else if (polled.error) {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            setDeviceBusy(false);
            setDeviceErr(polled.error);
          }
        } catch {
          // keep polling
        }
      }, intervalMs);
    } catch (err) {
      setDeviceBusy(false);
      setDeviceErr(err instanceof Error ? err.message : 'Device Flow failed.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.kicker}>GitHub account</Text>
              <Text style={styles.title}>
                {githubUser ? `Connected as ${githubUser}` : 'Connect GitHub'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <View style={styles.seg}>
            <Pressable
              onPress={() => setTab('token')}
              style={[styles.segBtn, tab === 'token' && styles.segOn]}
            >
              <Text style={[styles.segText, tab === 'token' && styles.segTextOn]}>Token</Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('device')}
              style={[styles.segBtn, tab === 'device' && styles.segOn]}
            >
              <Text style={[styles.segText, tab === 'device' && styles.segTextOn]}>
                Device code
              </Text>
            </Pressable>
          </View>

          {tab === 'token' ? (
            <View style={styles.form}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Personal access token</Text>
                <Pressable onPress={() => Linking.openURL(GITHUB_TOKEN_URL)}>
                  <Text style={styles.link}>Generate on GitHub ↗</Text>
                </Pressable>
              </View>
              <TextInput
                value={tokenDraft}
                onChangeText={setTokenDraft}
                placeholder="ghp_xxxxxxxxxxxx"
                placeholderTextColor={COLORS.idle}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.hint}>
                Stored only on your phone. Scopes: codespace, repo, read:org.
              </Text>
              <Pressable
                onPress={() => {
                  if (!tokenDraft.trim()) return;
                  onSaveToken(tokenDraft.trim());
                  onClose();
                }}
                disabled={!tokenDraft.trim()}
                style={({ pressed }) => [
                  styles.priBtn,
                  (!tokenDraft.trim() || pressed) && { opacity: tokenDraft.trim() ? 0.88 : 0.45 },
                ]}
              >
                <Text style={styles.priText}>Sync repos & Codespaces</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.form}>
              <Text style={styles.hint}>
                Sign in with an 8-character browser code using your GitHub OAuth App Client ID
                (Device Flow enabled).
              </Text>
              <TextInput
                value={clientId}
                onChangeText={setClientId}
                placeholder="Ov23liXXXXXXXXXXXXXX"
                placeholderTextColor={COLORS.idle}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              {deviceData ? (
                <View style={styles.codeCard}>
                  <Text style={styles.codeLabel}>Enter this code on GitHub</Text>
                  <Text style={styles.userCode}>{deviceData.user_code}</Text>
                  <Pressable onPress={() => Linking.openURL(deviceData.verification_uri)}>
                    <Text style={styles.link}>Open github.com/login/device ↗</Text>
                  </Pressable>
                </View>
              ) : null}
              {deviceErr ? <Text style={styles.errText}>{deviceErr}</Text> : null}
              <Pressable
                onPress={startDeviceFlow}
                disabled={deviceBusy}
                style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
              >
                {deviceBusy ? (
                  <ActivityIndicator size="small" color={COLORS.accentInk} />
                ) : (
                  <Text style={styles.priText}>Get login code</Text>
                )}
              </Pressable>
            </View>
          )}

          {!demoMode ? (
            <Pressable
              onPress={() => {
                onUseDemo();
                onClose();
              }}
              style={styles.demoBtn}
            >
              <Text style={styles.demoText}>Disconnect & use Demo mode</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

interface CreateRepoModalProps {
  visible: boolean;
  demoMode: boolean;
  onClose: () => void;
  onCreateRepo: (params: {
    name: string;
    description: string;
    isPrivate: boolean;
    startCodespace: boolean;
  }) => Promise<void>;
}

export function CreateRepoModal({
  visible,
  demoMode,
  onClose,
  onCreateRepo,
}: CreateRepoModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [startCodespace, setStartCodespace] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async () => {
    const clean = name.trim().replace(/\s+/g, '-');
    if (!clean) {
      setErr('Give your repository a name.');
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      await onCreateRepo({
        name: clean,
        description: description.trim(),
        isPrivate,
        startCodespace,
      });
      setName('');
      setDescription('');
      setIsPrivate(false);
      setStartCodespace(true);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not create repository.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.kicker}>
                {demoMode ? 'Demo repo' : 'New GitHub repository'}
              </Text>
              <Text style={styles.title}>Create a new repo</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <View style={styles.form}>
            <Text style={styles.label}>Repository name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="my-hackathon-app"
              placeholderTextColor={COLORS.idle}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />

            <Text style={styles.label}>Description (optional)</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Built on a phone with CodeServer"
              placeholderTextColor={COLORS.idle}
              style={styles.input}
            />

            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Private repository</Text>
                <Text style={styles.toggleSub}>Only you can see this repo</Text>
              </View>
              <Switch
                value={isPrivate}
                onValueChange={setIsPrivate}
                trackColor={{ false: COLORS.raise, true: COLORS.tagBorder }}
                thumbColor={isPrivate ? COLORS.accent : COLORS.muted}
              />
            </View>

            <View style={styles.toggleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.toggleTitle}>Launch Codespace right away</Text>
                <Text style={styles.toggleSub}>Initializes main branch automatically</Text>
              </View>
              <Switch
                value={startCodespace}
                onValueChange={setStartCodespace}
                trackColor={{ false: COLORS.raise, true: 'rgba(134, 217, 164, 0.35)' }}
                thumbColor={startCodespace ? COLORS.ok : COLORS.muted}
              />
            </View>

            {err ? <Text style={styles.errText}>{err}</Text> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={busy}
              style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={COLORS.accentInk} />
              ) : (
                <Text style={styles.priText}>
                  {startCodespace ? 'Create repo & start Codespace' : 'Create repo'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 24, 25, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.panel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: COLORS.line,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  kicker: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 22,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.chip,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.copy,
    alignItems: 'center',
  },
  segOn: {
    backgroundColor: COLORS.raise,
  },
  segText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
  segTextOn: {
    color: COLORS.text,
  },
  form: {
    gap: 10,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  link: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  input: {
    height: 48,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 15,
    paddingHorizontal: 14,
  },
  hint: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 18,
  },
  codeCard: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.accent,
    borderRadius: RADIUS.card,
    padding: 16,
    alignItems: 'center',
    gap: 6,
  },
  codeLabel: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12.5,
  },
  userCode: {
    color: COLORS.accent,
    fontFamily: FONTS.mono,
    fontSize: 26,
    letterSpacing: 3,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  toggleTitle: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  toggleSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
  errText: {
    color: COLORS.error,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
  priBtn: {
    height: 52,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  priText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 16,
  },
  demoBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  demoText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
});
