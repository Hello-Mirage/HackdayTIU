import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GITHUB_TOKEN_URL } from '../data/catalog';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace } from '../types';

interface Step1CodespaceProps {
  codespaces: Codespace[];
  selectedName: string | null;
  demoMode: boolean;
  token: string;
  githubUser: string | null;
  loading: boolean;
  error: string | null;
  onSelect: (name: string) => void;
  onConnectGitHub: (token: string) => void;
  onUseDemo: () => void;
  onCreateCodespace: (repo: string) => Promise<void>;
  onRefresh: () => void;
}

export function Step1Codespace({
  codespaces,
  selectedName,
  demoMode,
  token,
  githubUser,
  loading,
  error,
  onSelect,
  onConnectGitHub,
  onUseDemo,
  onCreateCodespace,
  onRefresh,
}: Step1CodespaceProps) {
  const [showToken, setShowToken] = useState(false);
  const [tokenDraft, setTokenDraft] = useState(token);
  const [showCreate, setShowCreate] = useState(false);
  const [repoInput, setRepoInput] = useState('');
  const [creating, setCreating] = useState(false);
  const spinAnim = useRef(new Animated.Value(0)).current;

  const selected = codespaces.find((c) => c.name === selectedName) || codespaces[0] || null;

  const triggerRefresh = () => {
    spinAnim.setValue(0);
    Animated.timing(spinAnim, {
      toValue: 1,
      duration: 650,
      useNativeDriver: true,
    }).start();
    onRefresh();
  };

  const rotate = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const handleCreate = async () => {
    const repo = repoInput.trim() || `you/new-space-${codespaces.length}`;
    setCreating(true);
    try {
      await onCreateCodespace(repo);
      setRepoInput('');
      setShowCreate(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.count}>Step 1 of 4</Text>
      <Text style={styles.h1}>Start a GitHub Codespace</Text>
      <Text style={styles.lead}>
        Your free cloud machine. Pick a workspace or create a new one in seconds.
      </Text>

      <View style={styles.row}>
        <Pressable
          onPress={() => setShowToken((v) => !v)}
          style={({ pressed }) => [styles.chip, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="logo-github" size={20} color={COLORS.text} />
          <Text style={styles.chipText} numberOfLines={1}>
            {githubUser ? `${githubUser} (GitHub)` : 'Connect GitHub'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setShowCreate((v) => !v)}
          accessibilityLabel="New codespace"
          style={({ pressed }) => [styles.sq, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="add" size={22} color={COLORS.text} />
        </Pressable>

        <Pressable
          onPress={triggerRefresh}
          accessibilityLabel="Refresh"
          style={({ pressed }) => [styles.sq, pressed && { opacity: 0.85 }]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.accent} />
          ) : (
            <Animated.View style={{ transform: [{ rotate }] }}>
              <Ionicons name="refresh" size={20} color={COLORS.text} />
            </Animated.View>
          )}
        </Pressable>
      </View>

      {showToken ? (
        <View style={styles.inlineCard}>
          <View style={styles.inlineHead}>
            <Text style={styles.inlineLabel}>GitHub token (codespace, repo)</Text>
            <Pressable onPress={() => Linking.openURL(GITHUB_TOKEN_URL)}>
              <Text style={styles.inlineLink}>Create token</Text>
            </Pressable>
          </View>
          <View style={styles.inputRow}>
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
            <Pressable
              onPress={() => {
                onConnectGitHub(tokenDraft.trim());
                setShowToken(false);
              }}
              style={styles.inlineBtn}
            >
              <Text style={styles.inlineBtnText}>Sync</Text>
            </Pressable>
          </View>
          {!demoMode ? (
            <Pressable
              onPress={() => {
                onUseDemo();
                setShowToken(false);
              }}
            >
              <Text style={styles.demoLink}>Switch back to Demo</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {showCreate ? (
        <View style={styles.inlineCard}>
          <Text style={styles.inlineLabel}>New codespace repo</Text>
          <View style={styles.inputRow}>
            <TextInput
              value={repoInput}
              onChangeText={setRepoInput}
              placeholder={demoMode ? 'owner/repo (optional in demo)' : 'owner/repo'}
              placeholderTextColor={COLORS.idle}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <Pressable
              onPress={handleCreate}
              disabled={creating || (!demoMode && !repoInput.trim())}
              style={[
                styles.inlineBtn,
                (creating || (!demoMode && !repoInput.trim())) && { opacity: 0.5 },
              ]}
            >
              {creating ? (
                <ActivityIndicator size="small" color={COLORS.accentInk} />
              ) : (
                <Text style={styles.inlineBtnText}>Create</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <View style={styles.list}>
        {codespaces.map((cs) => {
          const isSelected = selected?.name === cs.name;
          const running = cs.state === 'Available';
          return (
            <Pressable
              key={cs.id}
              onPress={() => onSelect(cs.name)}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              style={({ pressed }) => [
                styles.opt,
                isSelected && styles.optSelected,
                pressed && { opacity: 0.9 },
              ]}
            >
              <View style={[styles.dot, running && styles.dotOk]} />
              <View style={styles.optBody}>
                <Text style={styles.optTitle} numberOfLines={1}>
                  {cs.displayName}
                </Text>
                <Text style={styles.optMeta} numberOfLines={1}>
                  {cs.repository} · {cs.branch}
                </Text>
              </View>
              <Text style={[styles.state, running && styles.stateOk]}>
                {running ? 'Running' : 'Stopped'}
              </Text>
              <View style={[styles.radio, isSelected && styles.radioOn]}>
                {isSelected ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  count: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    marginBottom: 8,
  },
  h1: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: -0.7,
    marginBottom: 12,
  },
  lead: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 22,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    paddingHorizontal: 14,
  },
  chipText: {
    color: COLORS.text,
    fontFamily: FONTS.bodyMedium,
    fontSize: 15,
    flex: 1,
  },
  sq: {
    width: 46,
    height: 46,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineCard: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    padding: 14,
    gap: 10,
    marginBottom: 14,
  },
  inlineHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inlineLabel: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  inlineLink: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    height: 44,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.cmd,
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 14,
    paddingHorizontal: 12,
  },
  inlineBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: RADIUS.cmd,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineBtnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 14,
  },
  demoLink: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: 'rgba(242, 139, 130, 0.14)',
    borderRadius: RADIUS.chip,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.error,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
  list: {
    gap: 10,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: RADIUS.card,
    padding: 16,
  },
  optSelected: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.raise,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.idle,
  },
  dotOk: {
    backgroundColor: COLORS.ok,
  },
  optBody: {
    flex: 1,
    minWidth: 0,
  },
  optTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 18,
  },
  optMeta: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    marginTop: 1,
  },
  state: {
    color: COLORS.idle,
    fontFamily: FONTS.body,
    fontSize: 14,
  },
  stateOk: {
    color: COLORS.ok,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: COLORS.accent,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
});
