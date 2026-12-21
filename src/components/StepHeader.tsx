import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { FlowStep } from '../types';

interface StepHeaderProps {
  currentStep: FlowStep;
  maxReachedStep: FlowStep;
  onSelectStep: (step: FlowStep) => void;
  demoMode: boolean;
  onOpenVoiceSettings: () => void;
  onOpenTerminal: () => void;
}

const STEPS: Array<{ step: FlowStep; label: string }> = [
  { step: 1, label: 'Space' },
  { step: 2, label: 'Termux' },
  { step: 3, label: 'Agent' },
  { step: 4, label: 'Prompt' },
];

export function StepHeader({
  currentStep,
  maxReachedStep,
  onSelectStep,
  demoMode,
  onOpenVoiceSettings,
  onOpenTerminal,
}: StepHeaderProps) {
  const handleTap = async (step: FlowStep) => {
    if (step > maxReachedStep) return;
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }
    onSelectStep(step);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <View style={styles.brand}>
          <View style={styles.brandDot} />
          <Text style={styles.brandText}>SuperMux Code</Text>
        </View>
        <View style={styles.headerRight}>
          <Pressable
            onPress={onOpenTerminal}
            accessibilityLabel="Open built-in terminal"
            style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.75 }]}
          >
            <Ionicons name="terminal-outline" size={15} color={COLORS.accent} />
          </Pressable>
          <Pressable
            onPress={onOpenVoiceSettings}
            accessibilityLabel="Voice settings"
            style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.75 }]}
          >
            <Ionicons name="mic-outline" size={16} color={COLORS.muted} />
          </Pressable>
          <View style={[styles.tag, !demoMode && styles.tagLive]}>
            <Text style={[styles.tagText, !demoMode && styles.tagTextLive]}>
              {demoMode ? 'Demo' : 'Live'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.nav}>
        {STEPS.map((item) => {
          const isOn = item.step === currentStep;
          const isDone = item.step < currentStep;
          const canTap = item.step <= maxReachedStep;
          return (
            <Pressable
              key={item.step}
              onPress={() => handleTap(item.step)}
              disabled={!canTap}
              style={styles.navBtn}
            >
              <View
                style={[
                  styles.bar,
                  isDone && styles.barDone,
                  isOn && styles.barOn,
                ]}
              />
              <Text
                style={[
                  styles.label,
                  isDone && styles.labelDone,
                  isOn && styles.labelOn,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 22,
    paddingTop: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  brandText: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 20,
    letterSpacing: -0.3,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  settingsBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.copy,
    borderWidth: 1,
    borderColor: COLORS.line,
    backgroundColor: COLORS.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    borderRadius: RADIUS.tag,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  tagLive: {
    borderColor: 'rgba(134, 217, 164, 0.45)',
  },
  tagText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  tagTextLive: {
    color: COLORS.ok,
  },
  nav: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 18,
  },
  navBtn: {
    flex: 1,
  },
  bar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.raise,
    marginBottom: 8,
  },
  barDone: {
    backgroundColor: COLORS.ok,
  },
  barOn: {
    backgroundColor: COLORS.accent,
  },
  label: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    textAlign: 'left',
  },
  labelDone: {
    color: COLORS.muted,
  },
  labelOn: {
    color: COLORS.text,
  },
});
