import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';

interface SplashScreenProps {
  ready: boolean;
  onFinish: () => void;
}

export function SplashScreen({ ready, onFinish }: SplashScreenProps) {
  const screenOpacity = useRef(new Animated.Value(1)).current;
  const screenScale = useRef(new Animated.Value(1)).current;
  const auraScale = useRef(new Animated.Value(0.6)).current;
  const auraOpacity = useRef(new Animated.Value(0)).current;
  const ringCW = useRef(new Animated.Value(0)).current;
  const ringCCW = useRef(new Animated.Value(0)).current;
  const markScale = useRef(new Animated.Value(0.7)).current;
  const markOpacity = useRef(new Animated.Value(0)).current;
  const cursorOpacity = useRef(new Animated.Value(1)).current;
  const wordY = useRef(new Animated.Value(18)).current;
  const wordOpacity = useRef(new Animated.Value(0)).current;
  const pillOpacity = useRef(new Animated.Value(0)).current;
  const barProgress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Choreographed launch animation (pure native driver except width)
    Animated.parallel([
      Animated.timing(auraOpacity, {
        toValue: 1,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(auraScale, {
        toValue: 1,
        tension: 26,
        friction: 8,
        useNativeDriver: true,
      }),
      Animated.timing(markOpacity, {
        toValue: 1,
        duration: 380,
        delay: 100,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(markScale, {
        toValue: 1,
        tension: 58,
        friction: 7,
        useNativeDriver: true,
      }),
      Animated.timing(wordOpacity, {
        toValue: 1,
        duration: 460,
        delay: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(wordY, {
        toValue: 0,
        duration: 480,
        delay: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(pillOpacity, {
        toValue: 1,
        duration: 420,
        delay: 540,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(barProgress, {
        toValue: 1,
        duration: 1550,
        delay: 150,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]).start();

    const cwLoop = Animated.loop(
      Animated.timing(ringCW, {
        toValue: 1,
        duration: 9000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const ccwLoop = Animated.loop(
      Animated.timing(ringCCW, {
        toValue: 1,
        duration: 6500,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const blinkLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(cursorOpacity, {
          toValue: 0.15,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.timing(cursorOpacity, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }),
      ])
    );

    cwLoop.start();
    ccwLoop.start();
    blinkLoop.start();

    return () => {
      cwLoop.stop();
      ccwLoop.stop();
      blinkLoop.stop();
    };
  }, [
    auraOpacity,
    auraScale,
    barProgress,
    cursorOpacity,
    markOpacity,
    markScale,
    pillOpacity,
    ringCCW,
    ringCW,
    wordOpacity,
    wordY,
  ]);

  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(() => {
      Animated.parallel([
        Animated.timing(screenOpacity, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(screenScale, {
          toValue: 1.05,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) onFinish();
      });
    }, 1700);
    return () => clearTimeout(t);
  }, [onFinish, ready, screenOpacity, screenScale]);

  const rotCW = ringCW.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  const rotCCW = ringCCW.interpolate({
    inputRange: [0, 1],
    outputRange: ['360deg', '0deg'],
  });
  const barWidth = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View
      style={[
        styles.root,
        { opacity: screenOpacity, transform: [{ scale: screenScale }] },
      ]}
    >
      {/* Ambient saffron & mint glows */}
      <Animated.View
        style={[
          styles.auraOuter,
          { opacity: auraOpacity, transform: [{ scale: auraScale }] },
        ]}
      />
      <Animated.View
        style={[
          styles.auraMint,
          { opacity: auraOpacity, transform: [{ scale: auraScale }] },
        ]}
      />

      <View style={styles.center}>
        {/* Orbital logo assembly */}
        <View style={styles.logoStage}>
          <Animated.View
            style={[styles.ringOuter, { transform: [{ rotate: rotCW }] }]}
          >
            <View style={styles.dotSaffron} />
          </Animated.View>
          <Animated.View
            style={[styles.ringInner, { transform: [{ rotate: rotCCW }] }]}
          >
            <View style={styles.dotMint} />
          </Animated.View>
          <Animated.View
            style={[
              styles.mark,
              { opacity: markOpacity, transform: [{ scale: markScale }] },
            ]}
          >
            <View style={styles.glyphRow}>
              <Text style={styles.glyph}>{'>'}</Text>
              <Animated.Text style={[styles.glyphCursor, { opacity: cursorOpacity }]}>
                _
              </Animated.Text>
            </View>
          </Animated.View>
        </View>

        <Animated.Text
          style={[
            styles.wordmark,
            { opacity: wordOpacity, transform: [{ translateY: wordY }] },
          ]}
        >
          SuperMux <Text style={styles.wordAccent}>Code</Text>
        </Animated.Text>

        <Animated.View style={[styles.tagRow, { opacity: pillOpacity }]}>
          <Text style={styles.tagText}>Pocket Linux</Text>
          <Text style={styles.tagDot}>·</Text>
          <Text style={styles.tagText}>Cloud Code</Text>
        </Animated.View>

        <View style={styles.track}>
          <Animated.View style={[styles.fill, { width: barWidth }]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 100,
    backgroundColor: COLORS.outerBg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  auraOuter: {
    position: 'absolute',
    width: 380,
    height: 380,
    borderRadius: 999,
    backgroundColor: 'rgba(243, 185, 77, 0.08)',
  },
  auraMint: {
    position: 'absolute',
    width: 240,
    height: 240,
    borderRadius: 999,
    backgroundColor: 'rgba(134, 217, 164, 0.09)',
  },
  center: {
    alignItems: 'center',
  },
  logoStage: {
    width: 176,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  ringOuter: {
    position: 'absolute',
    width: 164,
    height: 164,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(243, 185, 77, 0.24)',
  },
  dotSaffron: {
    position: 'absolute',
    top: -4,
    left: '50%',
    marginLeft: -4,
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  ringInner: {
    position: 'absolute',
    width: 128,
    height: 128,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(134, 217, 164, 0.26)',
  },
  dotMint: {
    position: 'absolute',
    bottom: -3.5,
    left: '50%',
    marginLeft: -3.5,
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.ok,
  },
  mark: {
    width: 86,
    height: 86,
    borderRadius: 26,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyphRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  glyph: {
    color: COLORS.accent,
    fontFamily: FONTS.mono,
    fontSize: 32,
  },
  glyphCursor: {
    color: COLORS.ok,
    fontFamily: FONTS.mono,
    fontSize: 32,
    marginLeft: 1,
  },
  wordmark: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 32,
    letterSpacing: -0.9,
    marginBottom: 10,
  },
  wordAccent: {
    color: COLORS.accent,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 28,
  },
  tagText: {
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  tagDot: {
    color: COLORS.idle,
    fontSize: 14,
  },
  track: {
    width: 112,
    height: 3,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    overflow: 'hidden',
  },
  fill: {
    height: 3,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
});
