import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { copyCommand, openTermuxOrInstall, TermuxDispatchResult } from '../services/termux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';

interface PayloadDrawerProps {
  visible: boolean;
  title: string;
  result: TermuxDispatchResult | null;
  onClose: () => void;
  onCopied?: () => void;
}

export function PayloadDrawer({
  visible,
  title,
  result,
  onClose,
  onCopied,
}: PayloadDrawerProps) {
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
                {result.dispatched ? 'Sent to Termux' : 'Copied for Termux'}
              </Text>
              <Text style={styles.title}>{title}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <Text style={styles.msg}>{result.message}</Text>

          <View style={styles.cmdBox}>
            <Text style={styles.cmdText} selectable>
              {result.command}
            </Text>
          </View>

          <View style={styles.row}>
            <Pressable
              onPress={async () => {
                await copyCommand(result.command);
                onCopied?.();
              }}
              style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.secText}>Copy command</Text>
            </Pressable>
            <Pressable
              onPress={async () => {
                await openTermuxOrInstall();
                onClose();
              }}
              style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.9 }]}
            >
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
    backgroundColor: 'rgba(8, 24, 25, 0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.panel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: COLORS.line,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  kicker: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 21,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  msg: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
  },
  cmdBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.cmd,
    padding: 12,
  },
  cmdText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    lineHeight: 19,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  secBtn: {
    flex: 1,
    height: 50,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  priBtn: {
    flex: 1.2,
    height: 50,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 16,
  },
});
