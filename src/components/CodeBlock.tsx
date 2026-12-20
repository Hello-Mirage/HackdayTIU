import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { copyCommand } from '../services/termux';
import { COLORS, MONO, RADIUS } from '../theme/tokens';

interface CodeBlockProps {
  command: string;
  label?: string;
  promptSymbol?: string;
  compact?: boolean;
}

export function CodeBlock({
  command,
  label = 'SHELL',
  promptSymbol = '$',
  compact = false,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore on web
    }
    await copyCommand(command);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <View style={[styles.container, compact && styles.compact]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.dots}>
            <View style={[styles.dot, { backgroundColor: '#FB7185' }]} />
            <View style={[styles.dot, { backgroundColor: '#FBBF24' }]} />
            <View style={[styles.dot, { backgroundColor: '#34D399' }]} />
          </View>
          <Text style={styles.label}>{label}</Text>
        </View>
        <Pressable
          onPress={handleCopy}
          style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.7 }]}
        >
          <Ionicons
            name={copied ? 'checkmark' : 'copy-outline'}
            size={13}
            color={copied ? COLORS.emerald : COLORS.textSecondary}
          />
          <Text style={[styles.copyText, copied && { color: COLORS.emerald }]}>
            {copied ? 'Copied' : 'Copy'}
          </Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.body}>
        <Text style={styles.code} selectable>
          <Text style={styles.prompt}>{promptSymbol} </Text>
          {command}
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.terminalBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  compact: {
    borderRadius: RADIUS.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dots: {
    flexDirection: 'row',
    gap: 5,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    opacity: 0.85,
  },
  label: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  copyText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  body: {
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  code: {
    color: '#E2E8F0',
    fontFamily: MONO,
    fontSize: 12,
    lineHeight: 18,
  },
  prompt: {
    color: COLORS.cyan,
    fontWeight: '700',
  },
});
