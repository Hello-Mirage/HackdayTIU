import { Ionicons } from '@expo/vector-icons';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace, GitHubRepo } from '../types';

interface Step1CodespaceProps {
  codespaces: Codespace[];
  repos: GitHubRepo[];
  selectedName: string | null;
  githubUser: string | null;
  loading: boolean;
  error: string | null;
  launchingRepoId: string | null;
  stoppingCsName?: string | null;
  onSelect: (name: string) => void;
  onStopCodespace?: (cs: Codespace) => void;
  onOpenConnectGitHub: () => void;
  onOpenCreateRepo: () => void;
  onPickRepo: (repo: GitHubRepo) => void;
  onRefresh: () => void;
}

export function Step1Codespace({
  codespaces,
  repos,
  selectedName,
  githubUser,
  loading,
  error,
  launchingRepoId,
  stoppingCsName,
  onSelect,
  onStopCodespace,
  onOpenConnectGitHub,
  onOpenCreateRepo,
  onPickRepo,
  onRefresh,
}: Step1CodespaceProps) {
  const [view, setView] = useState<'spaces' | 'repos'>('spaces');
  const [repoSearch, setRepoSearch] = useState('');
  const spinAnim = useRef(new Animated.Value(0)).current;

  const selected = codespaces.find((c) => c.name === selectedName) || codespaces[0] || null;

  const filteredRepos = useMemo(() => {
    const q = repoSearch.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter(
      (r) =>
        r.fullName.toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q)
    );
  }, [repoSearch, repos]);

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

  if (!githubUser && !loading) {
    return (
      <ScrollView
        contentContainerStyle={[styles.scroll, { flexGrow: 1, justifyContent: 'center' }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.emptyHero}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="logo-github" size={44} color={COLORS.text} />
          </View>
          <Text style={styles.count}>Step 1 of 3</Text>
          <Text style={[styles.h1, { textAlign: 'center' }]}>Connect GitHub</Text>
          <Text style={[styles.lead, { textAlign: 'center', maxWidth: 260 }]}>
            Sign in to start coding.
          </Text>

          {error ? (
            <View style={[styles.errorBox, { alignSelf: 'stretch' }]}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={onOpenConnectGitHub}
            style={({ pressed }) => [styles.connectHeroBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="logo-github" size={20} color={COLORS.accentInk} />
            <Text style={styles.connectHeroText}>Connect to GitHub</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.scroll}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.count}>Step 1 of 3</Text>
      <Text style={styles.h1}>Pick a Codespace</Text>
      <Text style={styles.lead}>
        Choose a workspace, open any repo, or create a new one.
      </Text>

      <View style={styles.row}>
        <Pressable
          onPress={onOpenConnectGitHub}
          style={({ pressed }) => [styles.chip, pressed && { opacity: 0.85 }]}
        >
          <Ionicons
            name="logo-github"
            size={20}
            color={githubUser ? COLORS.ok : COLORS.text}
          />
          <Text style={styles.chipText} numberOfLines={1}>
            {githubUser ? `${githubUser}` : 'Connect GitHub'}
          </Text>
        </Pressable>

        <Pressable
          onPress={onOpenCreateRepo}
          accessibilityLabel="Create new repository"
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

      {/* Subtle Spaces | Repos switcher */}
      <View style={styles.seg}>
        <Pressable
          onPress={() => setView('spaces')}
          style={[styles.segBtn, view === 'spaces' && styles.segOn]}
        >
          <Text style={[styles.segText, view === 'spaces' && styles.segTextOn]}>
            Codespaces ({codespaces.length})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setView('repos')}
          style={[styles.segBtn, view === 'repos' && styles.segOn]}
        >
          <Text style={[styles.segText, view === 'repos' && styles.segTextOn]}>
            Repos ({repos.length})
          </Text>
        </Pressable>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {view === 'spaces' ? (
        <View style={styles.list}>
          {codespaces.map((cs) => {
            const isSelected = selected?.name === cs.name;
            const running = cs.state === 'Available';
            const transitioning =
              cs.state === 'Starting' || cs.state === 'Rebuilding' || cs.state === 'Stopping';
            const canStop = running || cs.state === 'Starting' || cs.state === 'Rebuilding';
            const stateLabel =
              cs.state === 'Starting'
                ? 'Starting…'
                : cs.state === 'Rebuilding'
                ? 'Rebuilding…'
                : cs.state === 'Stopping'
                ? 'Stopping…'
                : cs.state === 'Shutdown'
                ? 'Stopped'
                : running
                ? 'Running'
                : 'Unknown';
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
                <View
                  style={[
                    styles.dot,
                    running && styles.dotOk,
                    transitioning && { backgroundColor: COLORS.accent },
                  ]}
                />
                <View style={styles.optBody}>
                  <Text style={styles.optTitle} numberOfLines={1}>
                    {cs.displayName}
                  </Text>
                  <Text style={styles.optMeta} numberOfLines={1}>
                    {cs.repository} · {cs.branch}
                  </Text>
                </View>
                {canStop && onStopCodespace ? (
                  <Pressable
                    onPress={() => onStopCodespace(cs)}
                    disabled={stoppingCsName === cs.name}
                    hitSlop={6}
                    style={({ pressed }) => [styles.stopBtn, pressed && { opacity: 0.78 }]}
                  >
                    {stoppingCsName === cs.name ? (
                      <ActivityIndicator size="small" color={COLORS.error} />
                    ) : (
                      <>
                        <Ionicons name="power" size={12} color={COLORS.error} />
                        <Text style={styles.stopText}>Stop</Text>
                      </>
                    )}
                  </Pressable>
                ) : (
                  <Text
                    style={[
                      styles.state,
                      running && styles.stateOk,
                      transitioning && { color: COLORS.accent },
                    ]}
                  >
                    {stateLabel}
                  </Text>
                )}
                <View style={[styles.radio, isSelected && styles.radioOn]}>
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}

          {codespaces.length === 0 ? (
            <Pressable onPress={() => setView('repos')} style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>No Codespaces yet</Text>
              <Text style={styles.emptySub}>
                Tap Repos to pick any repository or press + to create a new one.
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={styles.list}>
          <TextInput
            value={repoSearch}
            onChangeText={setRepoSearch}
            placeholder="Search repositories"
            placeholderTextColor={COLORS.idle}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.search}
          />

          <Pressable
            onPress={onOpenCreateRepo}
            style={({ pressed }) => [styles.newRepoCard, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.newRepoIcon}>
              <Ionicons name="add" size={20} color={COLORS.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.newRepoTitle}>Create a new repo</Text>
              <Text style={styles.optMeta}>Start fresh and open a Codespace on it</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={COLORS.accent} />
          </Pressable>

          {filteredRepos.map((repo) => {
            const busy = launchingRepoId === repo.id;
            return (
              <Pressable
                key={repo.id}
                onPress={() => onPickRepo(repo)}
                disabled={busy}
                style={({ pressed }) => [styles.opt, pressed && { opacity: 0.9 }]}
              >
                <View style={styles.repoIcon}>
                  <Ionicons
                    name={repo.isPrivate ? 'lock-closed-outline' : 'git-branch-outline'}
                    size={17}
                    color={repo.isPrivate ? COLORS.accent : COLORS.muted}
                  />
                </View>
                <View style={styles.optBody}>
                  <Text style={styles.optTitle} numberOfLines={1}>
                    {repo.name}
                  </Text>
                  <Text style={styles.optMeta} numberOfLines={1}>
                    {repo.fullName} · {repo.defaultBranch} · {repo.updatedAt}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator size="small" color={COLORS.accent} />
                ) : (
                  <Text style={styles.openRepo}>Open</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  emptyHero: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  emptyIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 99,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  connectHeroBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: COLORS.accent,
    height: 54,
    paddingHorizontal: 28,
    borderRadius: RADIUS.card,
    marginTop: 10,
    alignSelf: 'stretch',
  },
  connectHeroText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 16.5,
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
    marginBottom: 20,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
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
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.chip,
    padding: 4,
    gap: 4,
    marginBottom: 14,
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
  search: {
    height: 44,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 14.5,
    paddingHorizontal: 14,
  },
  demoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(243, 185, 77, 0.12)',
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    borderRadius: RADIUS.chip,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 12,
  },
  demoBannerText: {
    flex: 1,
    color: COLORS.accent,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 18,
  },
  errorBox: {
    backgroundColor: 'rgba(242, 139, 130, 0.14)',
    borderRadius: RADIUS.chip,
    padding: 12,
    marginBottom: 12,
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
    fontSize: 13.5,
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
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: 'rgba(248, 113, 113, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
  },
  stopText: {
    color: COLORS.error,
    fontFamily: FONTS.bodySemi,
    fontSize: 12,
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
  newRepoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.tagBorder,
    borderRadius: RADIUS.card,
    padding: 14,
  },
  newRepoIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newRepoTitle: {
    color: COLORS.accent,
    fontFamily: FONTS.headBold,
    fontSize: 16,
  },
  repoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openRepo: {
    color: COLORS.accent,
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
  },
  emptyCard: {
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.card,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
  emptySub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    textAlign: 'center',
  },
});
