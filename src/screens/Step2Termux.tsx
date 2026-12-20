import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { openTermuxOrInstall } from '../services/termux';
import { COLORS, GRADIENTS, RADIUS } from '../theme/tokens';
import { Codespace, TermuxBridgeStatus } from '../types';

interface Step2TermuxProps {
  codespace: Codespace | null;
  bridgeStatus: TermuxBridgeStatus;
  connecting: boolean;
  onRefreshStatus: () => void;
  onConnectBridge: () => void;
  onBootstrapBridge: () => void;
  onViewCommand: () => void;
}

export function Step2Termux({
  codespace,
  bridgeStatus,
  connecting,
  onRefreshStatus,
  onConnectBridge,
  onBootstrapBridge,
  onViewCommand,
}: Step2TermuxProps) {
  const readyNative =
    bridgeStatus.nativeBridge && bridgeStatus.installed && bridgeStatus.hasPermission;

  const statusHeadline = readyNative
    ? 'Termux Bridge Ready'
    : bridgeStatus.nativeBridge && !bridgeStatus.installed
    ? 'Termux Not Installed'
    : bridgeStatus.nativeBridge && !bridgeStatus.hasPermission
    ? 'Permission Needed'
    : 'Clipboard Bridge Active';

  const statusColor = readyNative ? COLORS.emerald : COLORS.cyan;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.stepTag}>STEP 2 OF 4</Text>
          <Text style={styles.title}>Connect Termux{'\n'}Bridge</Text>
          <Text style={styles.subtitle}>
            We pair with the Termux app on your phone and open a persistent SSH tunnel to{' '}
            <Text style={styles.highlight}>{codespace?.displayName || 'your Codespace'}</Text>.
          </Text>
        </View>

        {/* Minimal visual bridge diagram */}
        <View style={styles.bridgeCard}>
          <View style={styles.nodeRow}>
            <View style={styles.node}>
              <Ionicons name="phone-portrait-outline" size={20} color={COLORS.cyan} />
              <Text style={styles.nodeLabel}>CodeServer</Text>
            </View>
            <View style={[styles.connector, { backgroundColor: statusColor }]} />
            <View style={[styles.node, readyNative && styles.nodeReady]}>
              <Ionicons name="terminal" size={20} color={statusColor} />
              <Text style={styles.nodeLabel}>Termux</Text>
            </View>
            <View style={styles.connector} />
            <View style={styles.node}>
              <Ionicons name="cloud-outline" size={20} color={COLORS.violet} />
              <Text style={styles.nodeLabel} numberOfLines={1}>
                {codespace?.displayName || 'Codespace'}
              </Text>
            </View>
          </View>

          <View style={styles.statusDivider} />

          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.statusTitle}>{statusHeadline}</Text>
              <Text style={styles.statusSub}>
                {readyNative
                  ? 'Direct RUN_COMMAND service execution enabled.'
                  : bridgeStatus.nativeBridge
                  ? 'Install Termux (F-Droid) and allow RUN_COMMAND permission.'
                  : 'Running in preview mode — commands auto-copy so Termux runs them in one paste.'}
              </Text>
            </View>
            <Pressable onPress={onRefreshStatus} style={styles.recheckBtn}>
              <Ionicons name="refresh" size={16} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* Helpful secondary action rows */}
        <View style={styles.actionsList}>
          <Pressable
            onPress={() => openTermuxOrInstall()}
            style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="download-outline" size={18} color={COLORS.cyan} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>
                {bridgeStatus.installed ? 'Open Termux App' : 'Install Termux (F-Droid)'}
              </Text>
              <Text style={styles.actionSub}>Recommended build with external app support</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </Pressable>

          <Pressable
            onPress={onBootstrapBridge}
            style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="construct-outline" size={18} color={COLORS.emerald} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>Auto-Install Termux Packages</Text>
              <Text style={styles.actionSub}>openssh • gh • tmux • nodejs • allow-external-apps</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </Pressable>

          <Pressable
            onPress={onViewCommand}
            style={({ pressed }) => [styles.actionRow, pressed && { opacity: 0.8 }]}
          >
            <Ionicons name="code-slash-outline" size={18} color={COLORS.textSecondary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.actionTitle}>View SSH Bridge Command</Text>
              <Text style={styles.actionSub}>Inspect or copy the exact tmux + gh ssh script</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.textMuted} />
          </Pressable>
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          disabled={connecting}
          onPress={onConnectBridge}
          style={({ pressed }) => [styles.ctaWrap, pressed && { opacity: 0.88 }]}
        >
          <LinearGradient
            colors={GRADIENTS.primaryBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cta}
          >
            <Ionicons name="link" size={18} color="#FFF" />
            <Text style={styles.ctaText}>
              {connecting ? 'Connecting...' : 'Connect Termux & SSH'}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 20,
  },
  hero: {
    gap: 8,
  },
  stepTag: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  highlight: {
    color: COLORS.text,
    fontWeight: '700',
  },
  bridgeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    padding: 18,
    gap: 16,
  },
  nodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  node: {
    alignItems: 'center',
    gap: 6,
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    backgroundColor: COLORS.terminalBg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  nodeReady: {
    borderColor: 'rgba(52, 211, 153, 0.4)',
  },
  nodeLabel: {
    color: COLORS.text,
    fontSize: 11,
    fontWeight: '700',
  },
  connector: {
    width: 18,
    height: 2,
    borderRadius: 99,
    backgroundColor: 'rgba(148,163,184,0.35)',
  },
  statusDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
  },
  statusTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '800',
  },
  statusSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  recheckBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.terminalBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsList: {
    gap: 10,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  actionTitle: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '700',
  },
  actionSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
  },
  ctaWrap: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
