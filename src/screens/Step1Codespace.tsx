import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GITHUB_TOKEN_URL } from '../data/catalog';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { Codespace } from '../types';

interface Step1CodespaceProps {
  codespaces: Codespace[];
  selectedName: string | null;
  demoMode: boolean;
  token: string;
  githubUser: string | null;
  loading: boolean;
  error: string | null;
  busyId: string | null;
  onSelect: (name: string) => void;
  onStartAndContinue: (cs: Codespace) => void;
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
  busyId,
  onSelect,
  onStartAndContinue,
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

  const selected = codespaces.find((c) => c.name === selectedName) || codespaces[0] || null;

  const handleCreate = async () => {
    if (!repoInput.trim()) return;
    setCreating(true);
    try {
      await onCreateCodespace(repoInput.trim());
      setRepoInput('');
      setShowCreate(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <Text style={styles.stepTag}>STEP 1 OF 4</Text>
          <Text style={styles.title}>Start a GitHub{'\n'}Codespace</Text>
          <Text style={styles.subtitle}>
            Your free cloud machine. Pick one below or create a new workspace in seconds.
          </Text>
        </View>

        {/* Minimal account switcher */}
        <View style={styles.accountRow}>
          <Pressable
            onPress={() => setShowToken((v) => !v)}
            style={({ pressed }) => [styles.accountPill, pressed && { opacity: 0.78 }]}
          >
            <Ionicons
              name={githubUser ? 'checkmark-circle' : 'logo-github'}
              size={14}
              color={githubUser ? COLORS.emerald : COLORS.textSecondary}
            />
            <Text style={styles.accountPillText}>
              {githubUser ? `@${githubUser}` : 'Connect GitHub'}
            </Text>
            <Ionicons
              name={showToken ? 'chevron-up' : 'chevron-down'}
              size={13}
              color={COLORS.textMuted}
            />
          </Pressable>

          <View style={styles.accountActions}>
            <Pressable
              onPress={() => setShowCreate((v) => !v)}
              style={({ pressed }) => [styles.miniIconBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name="add" size={18} color={COLORS.cyan} />
            </Pressable>
            <Pressable
              onPress={onRefresh}
              style={({ pressed }) => [styles.miniIconBtn, pressed && { opacity: 0.7 }]}
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.cyan} />
              ) : (
                <Ionicons name="refresh" size={15} color={COLORS.textSecondary} />
              )}
            </Pressable>
          </View>
        </View>

        {showToken ? (
          <View style={styles.drawerCard}>
            <View style={styles.drawerHead}>
              <Text style={styles.drawerLabel}>GitHub Token (codespace, repo)</Text>
              <Pressable onPress={() => Linking.openURL(GITHUB_TOKEN_URL)}>
                <Text style={styles.link}>Create ↗</Text>
              </Pressable>
            </View>
            <View style={styles.inputRow}>
              <TextInput
                value={tokenDraft}
                onChangeText={setTokenDraft}
                placeholder="ghp_xxxxxxxxxxxx"
                placeholderTextColor={COLORS.textMuted}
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
                <Text style={styles.switchDemo}>Switch back to Demo Mode</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {showCreate ? (
          <View style={styles.drawerCard}>
            <Text style={styles.drawerLabel}>New Codespace from repo</Text>
            <View style={styles.inputRow}>
              <TextInput
                value={repoInput}
                onChangeText={setRepoInput}
                placeholder="owner/repo"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Pressable
                onPress={handleCreate}
                disabled={creating || !repoInput.trim()}
                style={[styles.inlineBtn, (!repoInput.trim() || creating) && { opacity: 0.5 }]}
              >
                {creating ? (
                  <ActivityIndicator size="small" color="#06080F" />
                ) : (
                  <Text style={styles.inlineBtnText}>Create</Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={15} color={COLORS.rose} />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* Clean Codespace list */}
        <View style={styles.list}>
          {codespaces.map((cs) => {
            const isSelected = selected?.name === cs.name;
            const running = cs.state === 'Available';
            return (
              <Pressable
                key={cs.id}
                onPress={() => onSelect(cs.name)}
                style={({ pressed }) => [
                  styles.item,
                  isSelected && styles.itemSelected,
                  pressed && { opacity: 0.88 },
                ]}
              >
                <View style={styles.itemLeft}>
                  <View
                    style={[
                      styles.stateDot,
                      { backgroundColor: running ? COLORS.emerald : COLORS.textMuted },
                    ]}
                  />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.itemName} numberOfLines={1}>
                      {cs.displayName}
                    </Text>
                    <Text style={styles.itemMeta} numberOfLines={1}>
                      {cs.repository} • {cs.branch}
                    </Text>
                  </View>
                </View>

                <View style={styles.itemRight}>
                  <Text style={[styles.itemState, running && { color: COLORS.emerald }]}>
                    {running ? 'Running' : 'Stopped'}
                  </Text>
                  <View style={[styles.radio, isSelected && styles.radioSelected]}>
                    {isSelected ? <View style={styles.radioInner} /> : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Single Crisp Primary Action */}
      <View style={styles.footer}>
        <Pressable
          disabled={!selected || busyId === selected?.id}
          onPress={() => selected && onStartAndContinue(selected)}
          style={({ pressed }) => [
            styles.ctaWrap,
            (!selected || pressed) && { opacity: 0.85 },
          ]}
        >
          <LinearGradient
            colors={GRADIENTS.primaryBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cta}
          >
            {busyId === selected?.id ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <>
                <Text style={styles.ctaText}>
                  {selected?.state === 'Available'
                    ? `Use ${selected.displayName}`
                    : selected
                    ? `Start ${selected.displayName}`
                    : 'Select a Codespace'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFF" />
              </>
            )}
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 18,
  },
  hero: {
    gap: 8,
  },
  stepTag: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  accountPillText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '700',
  },
  accountActions: {
    flexDirection: 'row',
    gap: 8,
  },
  miniIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 14,
    gap: 10,
  },
  drawerHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  drawerLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  link: {
    color: COLORS.cyan,
    fontSize: 12,
    fontWeight: '700',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: COLORS.terminalBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  inlineBtn: {
    backgroundColor: COLORS.cyan,
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineBtnText: {
    color: '#06080F',
    fontSize: 13,
    fontWeight: '800',
  },
  switchDemo: {
    color: COLORS.amber,
    fontSize: 12,
    fontWeight: '600',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.roseSoft,
    borderRadius: RADIUS.md,
    padding: 11,
  },
  errorText: {
    color: COLORS.rose,
    fontSize: 12,
    flex: 1,
  },
  list: {
    gap: 10,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  itemSelected: {
    backgroundColor: '#101B30',
    borderColor: COLORS.cyan,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  stateDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
  },
  itemName: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
  },
  itemMeta: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  itemRight: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 10,
  },
  itemState: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: COLORS.cyan,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 99,
    backgroundColor: COLORS.cyan,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
  },
  ctaWrap: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
