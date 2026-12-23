import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';
import { FlowStep } from '../types';

interface StepHeaderProps {
  currentStep: FlowStep;
  maxReachedStep: FlowStep;
  onSelectStep: (step: FlowStep) => void;
  demoMode: boolean;
  hideTermuxStep?: boolean;
  onOpenVoiceSettings: () => void;
  onOpenTerminal: () => void;
}

const STEPS: Array<{ step: FlowStep; label: string }> = [
  { step: 1, label: 'Space' },
  { step: 2, label: 'Termux' },
  { step: 3, label: 'Agent' },
];

export function StepHeader({
  currentStep,
  maxReachedStep,
  onSelectStep,
  hideTermuxStep,
}: StepHeaderProps) {
  const visibleSteps = hideTermuxStep ? STEPS.filter((s) => s.step !== 2) : STEPS;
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
        <Text style={styles.brandText}>SuperMux Code</Text>
        <Text style={styles.betaText}>Beta</Text>
      </View>

      <View style={styles.nav}>
        {visibleSteps.map((item) => {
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
  brandText: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 20,
    letterSpacing: -0.3,
  },
  betaText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    letterSpacing: 0.2,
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
