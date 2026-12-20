import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { copyCommand, openTermuxOrInstall, TermuxDispatchResult } from '../services/termux';
import { COLORS, RADIUS } from '../theme/tokens';
import { CodeBlock } from './CodeBlock';

interface PayloadDrawerProps {
  visible: boolean;
  title: string;
  result: TermuxDispatchResult | null;
  onClose: () => void;
}

export function PayloadDrawer({ visible, title, result, onClose }: PayloadDrawerProps) {
  if (!result) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.kicker}>
                {result.dispatched ? 'SENT TO TERMUX SERVICE' : 'COPIED FOR TERMUX'}
              </Text>
              <Text style={styles.title}>{title}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <Text style={styles.msg}>{result.message}</Text>

          <CodeBlock command={result.command} label="SHELL PAYLOAD" compact />

          <View style={styles.row}>
            <Pressable
              onPress={() => copyCommand(result.command)}
              style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.78 }]}
            >
              <Ionicons name="copy-outline" size={16} color={COLORS.text} />
              <Text style={styles.secText}>Copy</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                await openTermuxOrInstall();
                onClose();
              }}
              style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="terminal" size={16} color="#06080F" />
              <Text style={styles.priText}>Open Termux</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 4, 10, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#0B101D',
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    borderTopWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: 'rgba(148,163,184,0.32)',
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  kicker: {
    color: COLORS.cyan,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  title: {
    color: COLORS.text,
    fontSize: 19,
    fontWeight: '800',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 99,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msg: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  secBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  secText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  priBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.cyan,
  },
  priText: {
    color: '#06080F',
    fontSize: 14,
    fontWeight: '800',
  },
});
