import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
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
  const [started, setStarted] = useState(false);

  const pulse = useRef(new Animated.Value(0)).current;
  const spinSlow = useRef(new Animated.Value(0)).current;
  const spinRev = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0.35)).current;
  const coreScale = useRef(new Animated.Value(1)).current;

  const csName = codespace?.displayName || 'your Codespace';
  const embeddedAvailable = embeddedStatus.available;
  const isReady = embeddedAvailable && embeddedStatus.bootstrapped;
  const isWorking =
    started ||
    connecting ||
    embeddedStatus.bootstrapping ||
    Boolean(bootstrapProgress && !bootstrapProgress.done && !bootstrapProgress.error);
  const pct = isReady ? 100 : bootstrapProgress?.percent ?? (isWorking ? 10 : 0);
  const hasError = Boolean(bootstrapProgress?.error || embeddedStatus.error) && !isWorking;

  const stageText = isReady
    ? 'Ready'
    : hasError
    ? bootstrapProgress?.error || embeddedStatus.error || 'Setup failed'
    : bootstrapProgress?.stage || (isWorking ? 'Starting Termux…' : 'One-time setup');

  // Orbital rings & breathing glow animation while working (pure native-driver 60fps)
  useEffect(() => {
    if (isReady) {
      Animated.spring(coreScale, {
        toValue: 1.06,
        tension: 65,
        friction: 7,
        useNativeDriver: true,
      }).start();
      return;
    }

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ])
    );

    const spinLoop = Animated.loop(
      Animated.timing(spinSlow, {
        toValue: 1,
        duration: isWorking ? 2600 : 8000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const revLoop = Animated.loop(
      Animated.timing(spinRev, {
        toValue: 1,
        duration: isWorking ? 1900 : 6000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: isWorking ? 0.9 : 0.45,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0.2,
          duration: 1100,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );

    pulseLoop.start();
    spinLoop.start();
    revLoop.start();
    glowLoop.start();

    return () => {
      pulseLoop.stop();
      spinLoop.stop();
      revLoop.stop();
      glowLoop.stop();
    };
  }, [coreScale, glow, isReady, isWorking, pulse, spinRev, spinSlow]);

  const handleStartTermux = () => {
    setStarted(true);
    if (embeddedAvailable && !embeddedStatus.bootstrapped) {
      onBootstrapEmbedded();
    } else {
      onOpenBuiltInTerminal('termux');
    }
  };

  const ringScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.38],
  });
  const ringOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0],
  });
  const rotateCW = spinSlow.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const rotateCCW = spinRev.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { flexGrow: 1, justifyContent: 'center' }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.center}>
        <Text style={styles.count}>Step 2 of 3</Text>

        {/* Orbital Rive-style vector animation */}
        <View style={styles.stage}>
          <Animated.View
            style={[
              styles.halo,
              isReady && styles.haloOk,
              { opacity: isReady ? 0.5 : glow },
            ]}
          />
          {!isReady && !hasError ? (
            <>
              <Animated.View
                style={[
                  styles.pulseRing,
                  { transform: [{ scale: ringScale }], opacity: ringOpacity },
                ]}
              />
              <Animated.View
                style={[styles.orbitOuter, { transform: [{ rotate: rotateCW }] }]}
              >
                <View style={styles.orbitDotAccent} />
              </Animated.View>
              <Animated.View
                style={[styles.orbitInner, { transform: [{ rotate: rotateCCW }] }]}
              >
                <View style={styles.orbitDotOk} />
              </Animated.View>
            </>
          ) : null}

          <Animated.View
            style={[
              styles.core,
              isReady && styles.coreOk,
              { transform: [{ scale: coreScale }] },
            ]}
          >
            {isReady ? (
              <Ionicons name="checkmark" size={44} color={COLORS.ok} />
            ) : hasError ? (
              <Ionicons name="alert-outline" size={40} color={COLORS.error} />
            ) : (
              <Text style={styles.glyph}>{'>_'}</Text>
            )}
          </Animated.View>
        </View>

        <Text style={styles.h1}>
          {isReady
            ? 'Termux ready'
            : hasError
            ? 'Setup paused'
            : isWorking
            ? 'Starting Termux'
            : 'Start Termux'}
        </Text>

        <Text style={styles.sub}>
          {isReady
            ? `Pick an agent for ${csName}, or open the shell directly.`
            : isWorking
            ? stageText
            : 'Native Linux shell built inside the app.'}
        </Text>

        {/* Live progress bar while starting/bootstrapping */}
        {(isWorking || isReady) && embeddedAvailable && !hasError ? (
          <View style={styles.progWrap}>
            <View style={styles.progTrack}>
              <View
                style={[
                  styles.progFill,
                  isReady && { backgroundColor: COLORS.ok },
                  { width: `${Math.max(6, pct)}%` },
                ]}
              />
            </View>
            <Text style={styles.pct}>{pct}%</Text>
          </View>
        ) : null}

        {/* Action buttons */}
        {isReady ? (
          <View style={styles.actions}>
            <Pressable
              onPress={onAutoAdvance}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={styles.primaryText}>Pick your agent</Text>
              <Ionicons name="arrow-forward" size={18} color={COLORS.accentInk} />
            </Pressable>
            <Pressable
              onPress={() => onOpenBuiltInTerminal('termux')}
              style={({ pressed }) => [styles.secondaryBtn, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="terminal-outline" size={17} color={COLORS.text} />
              <Text style={styles.secondaryText}>Use Termux directly</Text>
            </Pressable>
          </View>
        ) : hasError ? (
          <Pressable
            onPress={handleStartTermux}
            style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
          >
            <Text style={styles.primaryText}>Retry Start Termux</Text>
          </Pressable>
        ) : !isWorking ? (
          <View style={styles.actions}>
            <Pressable
              onPress={handleStartTermux}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.88 }]}
            >
              <Ionicons name="play" size={17} color={COLORS.accentInk} />
              <Text style={styles.primaryText}>Start Termux</Text>
            </Pressable>
            <Pressable
              onPress={() => onOpenBuiltInTerminal('termux')}
              style={({ pressed }) => [styles.subtleLink, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.subtleText}>Open shell directly</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 26,
    paddingVertical: 18,
  },
  center: {
    alignItems: 'center',
  },
  count: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    marginBottom: 18,
  },
  stage: {
    width: 196,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  halo: {
    position: 'absolute',
    width: 164,
    height: 164,
    borderRadius: 99,
    backgroundColor: 'rgba(243, 185, 77, 0.16)',
  },
  haloOk: {
    backgroundColor: 'rgba(134, 217, 164, 0.18)',
  },
  pulseRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.accent,
  },
  orbitOuter: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(243, 185, 77, 0.25)',
  },
  orbitDotAccent: {
    position: 'absolute',
    top: -5,
    left: '50%',
    marginLeft: -5,
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  orbitInner: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: 'rgba(134, 217, 164, 0.28)',
  },
  orbitDotOk: {
    position: 'absolute',
    bottom: -4,
    left: '50%',
    marginLeft: -4,
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.ok,
  },
  core: {
    width: 98,
    height: 98,
    borderRadius: 30,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coreOk: {
    borderColor: 'rgba(134, 217, 164, 0.6)',
    backgroundColor: 'rgba(134, 217, 164, 0.12)',
  },
  glyph: {
    color: COLORS.accent,
    fontFamily: FONTS.mono,
    fontSize: 34,
    letterSpacing: -1.5,
  },
  h1: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 32,
    letterSpacing: -0.7,
    textAlign: 'center',
    marginBottom: 8,
  },
  sub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 15.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 280,
    marginBottom: 24,
  },
  progWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    alignSelf: 'stretch',
    marginBottom: 24,
  },
  progTrack: {
    flex: 1,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.panel,
    overflow: 'hidden',
  },
  progFill: {
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  pct: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    minWidth: 38,
    textAlign: 'right',
  },
  actions: {
    alignSelf: 'stretch',
    gap: 10,
  },
  primaryBtn: {
    height: 54,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 22,
  },
  primaryText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 16.5,
  },
  secondaryBtn: {
    height: 50,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  secondaryText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  subtleLink: {
    alignSelf: 'center',
    paddingVertical: 6,
  },
  subtleText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
});
