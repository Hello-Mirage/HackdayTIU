import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  type EmbeddedBootstrapProgress,
  type EmbeddedTermuxStatus,
} from '../services/embeddedTermux';
import { GhEmbeddedStatus } from '../services/ghEmbedded';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace, TermuxBridgeStatus } from '../types';

interface Step2TermuxProps {
  codespace: Codespace | null;
  githubUser: string | null;
  demoMode: boolean;
  ghStatus: GhEmbeddedStatus;
  embeddedStatus: EmbeddedTermuxStatus;
  bootstrapProgress: EmbeddedBootstrapProgress | null;
  bridgeStatus: TermuxBridgeStatus;
  paired: boolean;
  connecting: boolean;
  liveOutput: string;
  onConnectGitHub: () => void;
  onRequestPermission: () => void;
  onConnectTermux: () => void;
  onBootstrapEmbedded: () => void;
  onAutoAdvance: () => void;
  onOpenBuiltInTerminal: (mode: 'termux' | 'web' | 'ssh') => void;
  onStartEmbeddedTunnel: () => void;
  onCopyToast: (msg: string) => void;
}

export function Step2Termux({
  codespace,
  embeddedStatus,
  bootstrapProgress,
  connecting,
  onBootstrapEmbedded,
  onAutoAdvance,
  onOpenBuiltInTerminal,
}: Step2TermuxProps) {
  const pulse = useRef(new Animated.Value(0)).current;
  const startedRef = useRef(false);
  const advancedRef = useRef(false);

  const csName = codespace?.displayName || 'Codespace';
  const embeddedAvailable = embeddedStatus.available;
  const isReady = embeddedAvailable && embeddedStatus.bootstrapped;
  const isWorking =
    connecting ||
    embeddedStatus.bootstrapping ||
    Boolean(bootstrapProgress && !bootstrapProgress.done && !bootstrapProgress.error);
  const pct = isReady ? 100 : bootstrapProgress?.percent ?? (isWorking ? 12 : 0);
  const stageText = isReady
    ? 'Termux is ready'
    : bootstrapProgress?.error || embeddedStatus.error
    ? bootstrapProgress?.error || embeddedStatus.error || 'Setup failed'
    : bootstrapProgress?.stage || (isWorking ? 'Setting up Termux…' : 'Preparing Termux…');

  // Auto-trigger one-time embedded Termux setup on entering Step 2
  useEffect(() => {
    if (embeddedAvailable && !embeddedStatus.bootstrapped && !startedRef.current) {
      startedRef.current = true;
      onBootstrapEmbedded();
    }
  }, [embeddedAvailable, embeddedStatus.bootstrapped, onBootstrapEmbedded]);

  // Smooth pulsing ring animation while setting up
  useEffect(() => {
    if (isReady) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.in(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isReady, pulse]);

  // Auto-advance cleanly to Step 3 once one-time setup completes
  useEffect(() => {
    if (isReady && !advancedRef.current) {
      advancedRef.current = true;
      const t = setTimeout(() => {
        onAutoAdvance();
      }, 900);
      return () => clearTimeout(t);
    }
  }, [isReady, onAutoAdvance]);

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.32],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.45, 0],
  });

  const hasError = Boolean(bootstrapProgress?.error || embeddedStatus.error) && !isWorking;

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { flexGrow: 1, justifyContent: 'center' }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.center}>
        <Text style={styles.count}>Step 2 of 4</Text>

        <View style={styles.animWrap}>
          {!isReady && !hasError ? (
            <Animated.View
              style={[
                styles.pulseRing,
                { transform: [{ scale: ringScale }], opacity: ringOpacity },
              ]}
            />
          ) : null}
          <View style={[styles.iconCircle, isReady && styles.iconCircleOk]}>
            <Ionicons
              name={isReady ? 'checkmark' : hasError ? 'alert-outline' : 'terminal-outline'}
              size={38}
              color={isReady ? COLORS.ok : hasError ? COLORS.error : COLORS.accent}
            />
          </View>
        </View>

        <Text style={styles.h1}>
          {isReady
            ? 'Termux is ready'
            : hasError
            ? 'Setup paused'
            : 'Setting up Termux'}
        </Text>

        <Text style={styles.lead}>
          {isReady
            ? `Taking you to pick an agent for ${csName}…`
            : embeddedAvailable
            ? 'Running one-time setup inside the app. This only happens once.'
            : 'Native Termux runs inside the compiled Android APK.'}
        </Text>

        {embeddedAvailable ? (
          <View style={styles.progressCard}>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  isReady && { backgroundColor: COLORS.ok },
                  { width: `${Math.max(4, pct)}%` },
                ]}
              />
            </View>
            <View style={styles.progressMeta}>
              <Text style={styles.stageText} numberOfLines={1}>
                {stageText}
              </Text>
              <Text style={styles.pctText}>{pct}%</Text>
            </View>
          </View>
        ) : null}

        {hasError ? (
          <Pressable
            onPress={() => {
              startedRef.current = true;
              onBootstrapEmbedded();
            }}
            style={({ pressed }) => [styles.retryBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.retryText}>Retry setup</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => onOpenBuiltInTerminal('web')}
          style={({ pressed }) => [styles.subtleLink, pressed && { opacity: 0.72 }]}
        >
          <Ionicons name="globe-outline" size={14} color={COLORS.muted} />
          <Text style={styles.subtleLinkText}>Open Web IDE instead</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 24,
    paddingVertical: 18,
  },
  center: {
    alignItems: 'center',
  },
  count: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    marginBottom: 24,
  },
  animWrap: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  pulseRing: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.accent,
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 99,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleOk: {
    borderColor: 'rgba(134, 217, 164, 0.5)',
    backgroundColor: 'rgba(134, 217, 164, 0.1)',
  },
  h1: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 30,
    lineHeight: 34,
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 10,
  },
  lead: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 15.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: 26,
  },
  progressCard: {
    alignSelf: 'stretch',
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    padding: 16,
    gap: 10,
  },
  progressTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  progressMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stageText: {
    flex: 1,
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  pctText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
  },
  retryBtn: {
    marginTop: 16,
    backgroundColor: COLORS.accent,
    borderRadius: RADIUS.chip,
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  retryText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 14.5,
  },
  subtleLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 22,
    paddingVertical: 4,
  },
  subtleLinkText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
});
