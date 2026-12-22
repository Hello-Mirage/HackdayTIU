import { Ionicons } from '@expo/vector-icons';
import React, { useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';

interface OnboardingScreenProps {
  onDone: () => void;
}

const SLIDES: Array<{
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  sub: string;
}> = [
  {
    icon: 'terminal-outline',
    title: 'Pocket Linux',
    sub: 'Native Termux built in.',
  },
  {
    icon: 'cloud-outline',
    title: 'Cloud Coding',
    sub: 'Connect GitHub Codespaces.',
  },
  {
    icon: 'sparkles-outline',
    title: 'AI Ready',
    sub: 'Run agy, claude, or codex.',
  },
];

export function OnboardingScreen({ onDone }: OnboardingScreenProps) {
  const [index, setIndex] = useState(0);
  const fade = useRef(new Animated.Value(1)).current;
  const shift = useRef(new Animated.Value(0)).current;

  const isLast = index === SLIDES.length - 1;
  const slide = SLIDES[index];

  const animateTo = (nextIndex: number) => {
    Animated.parallel([
      Animated.timing(fade, {
        toValue: 0,
        duration: 140,
        easing: Easing.ease,
        useNativeDriver: true,
      }),
      Animated.timing(shift, {
        toValue: -12,
        duration: 140,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setIndex(nextIndex);
      shift.setValue(16);
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(shift, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  const handleNext = () => {
    if (isLast) {
      onDone();
    } else {
      animateTo(index + 1);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <Text style={styles.brand}>SuperMux Code</Text>
        {!isLast ? (
          <Pressable onPress={onDone} hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
            <Text style={styles.skip}>Skip</Text>
          </Pressable>
        ) : null}
      </View>

      <Animated.View
        style={[
          styles.stage,
          { opacity: fade, transform: [{ translateX: shift }] },
        ]}
      >
        <View style={styles.ring}>
          <Ionicons name={slide.icon} size={46} color={COLORS.accent} />
        </View>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.sub}>{slide.sub}</Text>
      </Animated.View>

      <View style={styles.bottom}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <Pressable
              key={s.title}
              onPress={() => i !== index && animateTo(i)}
              hitSlop={8}
              style={[styles.dot, i === index && styles.dotOn]}
            />
          ))}
        </View>

        <Pressable
          onPress={handleNext}
          style={({ pressed }) => [styles.btn, pressed && { transform: [{ scale: 0.985 }] }]}
        >
          <Text style={styles.btnText}>{isLast ? 'Get started' : 'Next'}</Text>
          <Ionicons
            name={isLast ? 'arrow-forward' : 'chevron-forward'}
            size={18}
            color={COLORS.accentInk}
          />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 26,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
  },
  brand: {
    color: COLORS.muted,
    fontFamily: FONTS.headBold,
    fontSize: 16,
    letterSpacing: -0.2,
  },
  skip: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 24,
  },
  ring: {
    width: 112,
    height: 112,
    borderRadius: 34,
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 32,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 34,
    letterSpacing: -0.8,
    marginBottom: 10,
    textAlign: 'center',
  },
  sub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 17,
    textAlign: 'center',
  },
  bottom: {
    paddingBottom: 24,
    gap: 24,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
  },
  dotOn: {
    width: 22,
    backgroundColor: COLORS.accent,
  },
  btn: {
    height: 56,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
});
