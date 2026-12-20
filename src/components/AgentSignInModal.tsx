import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AGENT_MAP } from '../data/catalog';
import { openTermuxOrInstall } from '../services/termux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { AgentAuthSettings, AgentId, TermuxBridgeStatus } from '../types';

interface AgentSignInModalProps {
  visible: boolean;
  agentId: AgentId;
  auth: AgentAuthSettings;
  geminiApiKey: string;
  githubReady: boolean;
  bridgeStatus: TermuxBridgeStatus;
  onRequestPermission: () => void;
  onOpenConnectGitHub: () => void;
  onSaveAuth: (next: AgentAuthSettings, geminiKey?: string) => void;
  onStartLoginInShell: (agentId: AgentId, apiKeyOverride?: string) => void;
  onClose: () => void;
}

const META: Record<
  AgentId,
  {
    subtitle: string;
    keyLabel: string;
    keyPlaceholder: string;
    keyUrl: string;
    keyUrlLabel: string;
    loginNote: string;
  }
> = {
  antigravity: {
    subtitle: 'CodeServer injects your setup & launches Google sign-in right inside Termux.',
    keyLabel: 'GEMINI_API_KEY (optional)',
    keyPlaceholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyUrlLabel: 'Get Google AI key ↗',
    loginNote: 'Auto-installs agy if missing, passes your GitHub token, and starts sign-in.',
  },
  claude: {
    subtitle: 'CodeServer injects your setup & launches Claude sign-in right inside Termux.',
    keyLabel: 'ANTHROPIC_API_KEY (optional)',
    keyPlaceholder: 'sk-ant-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyUrlLabel: 'Get Anthropic key ↗',
    loginNote: 'Auto-installs claude if missing, saves any API key, and opens sign-in.',
  },
  codex: {
    subtitle: 'CodeServer injects your setup & launches ChatGPT/Codex sign-in right inside Termux.',
    keyLabel: 'OPENAI_API_KEY (optional)',
    keyPlaceholder: 'sk-...',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyUrlLabel: 'Get OpenAI key ↗',
    loginNote: 'Auto-installs codex if missing, saves any API key, and opens sign-in.',
  },
};

export function AgentSignInModal({
  visible,
  agentId,
  auth,
  geminiApiKey,
  githubReady,
  bridgeStatus,
  onRequestPermission,
  onOpenConnectGitHub,
  onSaveAuth,
  onStartLoginInShell,
  onClose,
}: AgentSignInModalProps) {
  const agent = AGENT_MAP[agentId];
  const info = META[agentId];
  const [keyDraft, setKeyDraft] = useState('');

  useEffect(() => {
    if (!visible) return;
    if (agentId === 'claude') setKeyDraft(auth.anthropicApiKey);
    else if (agentId === 'codex') setKeyDraft(auth.openaiApiKey);
    else setKeyDraft(geminiApiKey);
  }, [agentId, auth.anthropicApiKey, auth.openaiApiKey, geminiApiKey, visible]);

  const termuxReady = bridgeStatus.installed && bridgeStatus.hasPermission;
  const isSignedIn = Boolean(auth.signedIn[agentId]);

  const buildNextAuth = (markSignedIn?: boolean, keyVal?: string): AgentAuthSettings => {
    const clean = (keyVal ?? keyDraft).trim();
    return {
      ...auth,
      anthropicApiKey: agentId === 'claude' ? clean : auth.anthropicApiKey,
      openaiApiKey: agentId === 'codex' ? clean : auth.openaiApiKey,
      signedIn: {
        ...auth.signedIn,
        [agentId]: markSignedIn ?? auth.signedIn[agentId],
      },
    };
  };

  const handleSaveAndPush = () => {
    const clean = keyDraft.trim();
    const nextAuth = buildNextAuth(Boolean(clean) || isSignedIn, clean);
    onSaveAuth(nextAuth, agentId === 'antigravity' ? clean : undefined);
    if (clean) {
      onClose();
      onStartLoginInShell(agentId, clean);
    } else {
      onClose();
    }
  };

  const handleAutoLogin = () => {
    if (!githubReady) {
      onClose();
      onOpenConnectGitHub();
      return;
    }
    if (!bridgeStatus.installed) {
      openTermuxOrInstall();
      return;
    }
    if (!bridgeStatus.hasPermission) {
      onRequestPermission();
      return;
    }
    const clean = keyDraft.trim();
    if (clean) {
      onSaveAuth(
        buildNextAuth(true, clean),
        agentId === 'antigravity' ? clean : undefined
      );
    }
    // Do NOT falsely mark signedIn=true before the user actually completes browser sign-in
    onClose();
    onStartLoginInShell(agentId, clean || undefined);
  };

  const handleToggleSignedIn = () => {
    onSaveAuth(buildNextAuth(!isSignedIn));
  };

  const primaryLabel = !githubReady
    ? 'Connect GitHub first'
    : !bridgeStatus.installed
    ? 'Install F-Droid Termux'
    : !bridgeStatus.hasPermission
    ? 'Allow CodeServer in Termux'
    : `Auto-sign in via Termux (${agent.binary})`;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={[styles.ico, { backgroundColor: agent.badgeBg }]}>
              <Text style={[styles.icoText, { color: agent.badgeFg }]}>{agent.monogram}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.kicker}>Agent sign in</Text>
              <Text style={styles.title}>{agent.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <Text style={styles.sub}>{info.subtitle}</Text>

          <View style={styles.readinessRow}>
            <View style={[styles.chip, githubReady && styles.chipOk]}>
              <Ionicons
                name={githubReady ? 'checkmark-circle' : 'alert-circle-outline'}
                size={14}
                color={githubReady ? COLORS.ok : COLORS.accent}
              />
              <Text style={[styles.chipText, githubReady && styles.chipTextOk]}>
                {githubReady ? 'GitHub linked' : 'Demo mode'}
              </Text>
            </View>
            <View style={[styles.chip, termuxReady && styles.chipOk]}>
              <Ionicons
                name={termuxReady ? 'checkmark-circle' : 'alert-circle-outline'}
                size={14}
                color={termuxReady ? COLORS.ok : COLORS.accent}
              />
              <Text style={[styles.chipText, termuxReady && styles.chipTextOk]}>
                {termuxReady
                  ? 'Termux auto-ready'
                  : bridgeStatus.installed
                  ? 'Permission needed'
                  : 'Termux missing'}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleAutoLogin}
            style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="flash-outline" size={18} color={COLORS.accentInk} />
            <Text style={styles.priText}>{primaryLabel}</Text>
          </Pressable>

          <Text style={styles.note}>{info.loginNote}</Text>

          <View style={styles.divider} />

          <View style={styles.labelRow}>
            <Text style={styles.label}>{info.keyLabel}</Text>
            <Pressable onPress={() => Linking.openURL(info.keyUrl)}>
              <Text style={styles.link}>{info.keyUrlLabel}</Text>
            </Pressable>
          </View>

          <TextInput
            value={keyDraft}
            onChangeText={setKeyDraft}
            placeholder={info.keyPlaceholder}
            placeholderTextColor={COLORS.idle}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <Text style={styles.hint}>
            Saved locally and pushed to ~/.codeserver_env in your Codespace automatically.
          </Text>

          <Pressable
            onPress={handleSaveAndPush}
            style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.secText}>
              {keyDraft.trim() ? 'Save key & push to Termux' : 'Done'}
            </Text>
          </Pressable>

          <Pressable onPress={handleToggleSignedIn} style={styles.markLink}>
            <Text style={styles.markLinkText}>
              {isSignedIn ? 'Mark as signed out' : 'Already signed in inside Termux? Mark signed in'}
            </Text>
          </Pressable>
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
    paddingBottom: 24,
    gap: 11,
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
    alignItems: 'center',
    gap: 12,
  },
  ico: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icoText: {
    fontFamily: FONTS.headBold,
    fontSize: 20,
  },
  kicker: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 21,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
  },
  readinessRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    backgroundColor: 'rgba(243, 185, 77, 0.08)',
  },
  chipOk: {
    borderColor: 'rgba(134, 217, 164, 0.4)',
    backgroundColor: 'rgba(134, 217, 164, 0.1)',
  },
  chipText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  chipTextOk: {
    color: COLORS.ok,
  },
  priBtn: {
    height: 50,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  priText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 15,
  },
  note: {
    color: COLORS.idle,
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
    marginVertical: 1,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
  },
  link: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
  },
  input: {
    height: 46,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 14,
    paddingHorizontal: 13,
  },
  hint: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 17,
  },
  secBtn: {
    height: 46,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14.5,
  },
  markLink: {
    alignSelf: 'center',
    paddingVertical: 4,
  },
  markLinkText: {
    color: COLORS.idle,
    fontFamily: FONTS.body,
    fontSize: 12.5,
  },
});
