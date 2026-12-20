import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { FlowStep } from '../types';

interface StepHeaderProps {
  currentStep: FlowStep;
  maxReachedStep: FlowStep;
  onSelectStep: (step: FlowStep) => void;
  demoMode: boolean;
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
}: StepHeaderProps) {
  const handleTap = async (step: FlowStep) => {
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }
    onSelectStep(step);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.topRow}>
        <View style={styles.brand}>
          <View style={styles.dot} />
          <Text style={styles.brandText}>CodeServer</Text>
        </View>
        <View style={[styles.modePill, !demoMode && styles.modePillLive]}>
          <Text style={[styles.modeText, !demoMode && styles.modeTextLive]}>
            {demoMode ? 'DEMO' : 'LIVE'}
          </Text>
        </View>
      </View>

      <View style={styles.stepper}>
        {STEPS.map((item) => {
          const active = item.step === currentStep;
          const completed = item.step < currentStep || item.step <= maxReachedStep;
          return (
            <Pressable
              key={item.step}
              onPress={() => handleTap(item.step)}
              style={styles.stepTouch}
            >
              <View
                style={[
                  styles.bar,
                  completed && styles.barDone,
                  active && styles.barActive,
                ]}
              />
              <View style={styles.stepLabelRow}>
                {item.step < currentStep ? (
                  <Ionicons name="checkmark" size={11} color={COLORS.emerald} />
                ) : null}
                <Text
                  style={[
                    styles.stepLabel,
                    completed && styles.stepLabelDone,
                    active && styles.stepLabelActive,
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 14,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.cyan,
    shadowColor: COLORS.cyan,
    shadowOpacity: 0.9,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  brandText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  modePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
  },
  modePillLive: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  modeText: {
    color: COLORS.amber,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  modeTextLive: {
    color: COLORS.emerald,
  },
  stepper: {
    flexDirection: 'row',
    gap: 8,
  },
  stepTouch: {
    flex: 1,
    gap: 6,
  },
  bar: {
    height: 3,
    borderRadius: 99,
    backgroundColor: 'rgba(148, 163, 184, 0.16)',
  },
  barDone: {
    backgroundColor: 'rgba(52, 211, 153, 0.5)',
  },
  barActive: {
    backgroundColor: COLORS.cyan,
  },
  stepLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  stepLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  stepLabelDone: {
    color: COLORS.textSecondary,
  },
  stepLabelActive: {
    color: COLORS.text,
    fontWeight: '800',
  },
});
