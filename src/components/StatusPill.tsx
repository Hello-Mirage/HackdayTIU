import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS } from '../theme/tokens';

interface StatusPillProps {
  label: string;
  color?: string;
  backgroundColor?: string;
  dot?: boolean;
  compact?: boolean;
}

export function StatusPill({
  label,
  color = COLORS.emerald,
  backgroundColor = COLORS.emeraldSoft,
  dot = false,
  compact = false,
}: StatusPillProps) {
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor, borderColor: `${color}38` },
        compact && styles.compact,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <Text style={[styles.text, { color }, compact && styles.compactText]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  compact: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  compactText: {
    fontSize: 10,
  },
});
