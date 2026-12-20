import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TERMUX_ONE_LINER } from '../data/catalog';
import { copyCommand, openTermuxOrInstall, TermuxDispatchResult } from '../services/termux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';

interface PayloadDrawerProps {
  visible: boolean;
  title: string;
  result: TermuxDispatchResult | null;
  onClose: () => void;
  onCopied?: (msg?: string) => void;
}

const ONE_TIME_FIX = `${TERMUX_ONE_LINER} && termux-reload-settings`;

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
              <Text style={[styles.kicker, !result.dispatched && { color: COLORS.error }]}>
                {result.dispatched ? 'Sent to Termux' : 'Auto-send blocked — copied instead'}
              </Text>
              <Text style={styles.title}>{title}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <Text style={styles.msg}>{result.message}</Text>

          {!result.dispatched ? (
            <View style={styles.fixBox}>
              <Text style={styles.fixTitle}>Enable 1-time auto-injection in Termux</Text>
              <Text style={styles.fixSub}>
                Run this once inside F-Droid Termux so CodeServer can put commands in automatically:
              </Text>
              <Pressable
                onPress={async () => {
                  await copyCommand(ONE_TIME_FIX);
                  onCopied?.('Copied 1-time Termux fix');
                }}
                style={({ pressed }) => [styles.fixBtn, pressed && { opacity: 0.85 }]}
              >
                <Ionicons name="copy-outline" size={15} color={COLORS.accent} />
                <Text style={styles.fixBtnText}>Copy 1-time fix</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.cmdBox}>
            <ScrollView style={{ maxHeight: 110 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.cmdText} selectable>
                {result.command}
              </Text>
            </ScrollView>
          </View>

          <View style={styles.row}>
            <Pressable
              onPress={async () => {
                await copyCommand(result.command);
                onCopied?.('Command copied');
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
    gap: 13,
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
  fixBox: {
    backgroundColor: 'rgba(243, 185, 77, 0.1)',
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    borderRadius: RADIUS.cmd,
    padding: 12,
    gap: 8,
  },
  fixTitle: {
    color: COLORS.accent,
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
  },
  fixSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 17,
  },
  fixBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.raise,
    borderRadius: RADIUS.copy,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  fixBtnText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodySemi,
    fontSize: 12.5,
  },
  cmdBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.cmd,
    padding: 12,
  },
  cmdText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12,
    lineHeight: 18,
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
