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
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { AgentAuthSettings, AgentId } from '../types';

interface AgentSignInModalProps {
  visible: boolean;
  agentId: AgentId;
  auth: AgentAuthSettings;
  geminiApiKey: string;
  onSaveAuth: (next: AgentAuthSettings, geminiKey?: string) => void;
  onStartLoginInShell: (agentId: AgentId) => void;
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
    subtitle: 'Sign in with your Google account in the browser, or save a Gemini API key.',
    keyLabel: 'GEMINI_API_KEY (optional)',
    keyPlaceholder: 'AIza...',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyUrlLabel: 'Get Google AI key ↗',
    loginNote: 'Launching agy opens the interactive Google sign-in link/code inside the terminal.',
  },
  claude: {
    subtitle: 'Sign in with your Claude account (Pro/Max/Team/Console) or use an API key.',
    keyLabel: 'ANTHROPIC_API_KEY (optional)',
    keyPlaceholder: 'sk-ant-...',
    keyUrl: 'https://console.anthropic.com/settings/keys',
    keyUrlLabel: 'Get Anthropic key ↗',
    loginNote: 'Launching claude lets you sign in via browser or automatically uses your saved API key.',
  },
  codex: {
    subtitle: 'Sign in with your ChatGPT account or use an OpenAI API key.',
    keyLabel: 'OPENAI_API_KEY (optional)',
    keyPlaceholder: 'sk-...',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyUrlLabel: 'Get OpenAI key ↗',
    loginNote: 'Launching codex lets you sign in with ChatGPT or automatically uses your saved API key.',
  },
};

export function AgentSignInModal({
  visible,
  agentId,
  auth,
  geminiApiKey,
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

  const handleSave = () => {
    const clean = keyDraft.trim();
    const nextAuth: AgentAuthSettings = {
      ...auth,
      anthropicApiKey: agentId === 'claude' ? clean : auth.anthropicApiKey,
      openaiApiKey: agentId === 'codex' ? clean : auth.openaiApiKey,
      signedIn: {
        ...auth.signedIn,
        [agentId]: Boolean(clean) || auth.signedIn[agentId],
      },
    };
    onSaveAuth(nextAuth, agentId === 'antigravity' ? clean : undefined);
    onClose();
  };

  const handleBrowserLogin = () => {
    onSaveAuth({
      ...auth,
      signedIn: { ...auth.signedIn, [agentId]: true },
    });
    onClose();
    onStartLoginInShell(agentId);
  };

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

          <Pressable
            onPress={handleBrowserLogin}
            style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="log-in-outline" size={18} color={COLORS.accentInk} />
            <Text style={styles.priText}>Sign in via terminal ({agent.binary})</Text>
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
            Stored locally on your phone only. Exported into the Codespace shell automatically on
            launch.
          </Text>

          <Pressable
            onPress={handleSave}
            style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.secText}>
              {keyDraft.trim() ? 'Save key & mark signed in' : 'Done'}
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
    paddingBottom: 28,
    gap: 12,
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
    fontSize: 15.5,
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
    marginVertical: 2,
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
    marginTop: 2,
  },
  secText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14.5,
  },
});
