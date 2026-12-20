import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TERMUX_ONE_LINER } from '../data/catalog';
import { GhEmbeddedStatus } from '../services/ghEmbedded';
import {
  copyCommand,
  openAppSettings,
  openTermuxOrInstall,
} from '../services/termux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace, TermuxBridgeStatus } from '../types';

interface Step2TermuxProps {
  codespace: Codespace | null;
  ghStatus: GhEmbeddedStatus;
  bridgeStatus: TermuxBridgeStatus;
  paired: boolean;
  connecting: boolean;
  liveOutput: string;
  onRequestPermission: () => void;
  onOpenBuiltInTerminal: (mode: 'web' | 'ssh') => void;
  onStartEmbeddedTunnel: () => void;
  onCopyToast: (msg: string) => void;
}

export function Step2Termux({
  codespace,
  ghStatus,
  bridgeStatus,
  paired,
  connecting,
  liveOutput,
  onRequestPermission,
  onOpenBuiltInTerminal,
  onStartEmbeddedTunnel,
  onCopyToast,
}: Step2TermuxProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [openKey, setOpenKey] = useState<'install' | 'pkg' | 'ssh' | null>(null);
  const csName = codespace?.displayName || 'HackdayTIU';
  const sshCmd = `gh cs ssh -c ${codespace?.name || csName} -- -o ServerAliveInterval=30`;

  const readyNative =
    bridgeStatus.nativeBridge && bridgeStatus.installed && bridgeStatus.hasPermission;
  const needsPermission =
    bridgeStatus.nativeBridge && bridgeStatus.installed && !bridgeStatus.hasPermission;

  const toggle = (key: 'install' | 'pkg' | 'ssh') => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const handleCopy = async (cmd: string) => {
    await copyCommand(cmd);
    onCopyToast('Copied');
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.count}>Step 2 of 4</Text>
      <Text style={styles.h1}>Open your workspace</Text>
      <Text style={styles.lead}>
        No Termux app needed. Launch <Text style={styles.bold}>{csName}</Text> right inside
        CodeServer — or pick your agent next.
      </Text>

      {/* Simple beginner-friendly primary card */}
      <View style={styles.chain}>
        <View style={styles.nodes}>
          <View style={styles.node}>
            <Ionicons name="phone-portrait-outline" size={20} color={COLORS.accent} />
            <Text style={styles.nodeText}>App</Text>
          </View>
          <View style={[styles.wire, styles.wireLive]} />
          <View style={styles.node}>
            <Ionicons
              name="terminal-outline"
              size={20}
              color={ghStatus.bundled || paired ? COLORS.accent : COLORS.muted}
            />
            <Text style={styles.nodeText}>
              {ghStatus.bundled ? 'gh CLI' : 'Built-in'}
            </Text>
          </View>
          <View style={[styles.wire, (ghStatus.tunnelRunning || paired) && styles.wireLive]} />
          <View style={styles.node}>
            <Ionicons
              name="cloud-outline"
              size={20}
              color={ghStatus.tunnelRunning || paired ? COLORS.accent : COLORS.muted}
            />
            <Text style={styles.nodeText} numberOfLines={1}>
              {csName}
            </Text>
          </View>
        </View>

        <View style={styles.status}>
          <View
            style={[
              styles.statusDot,
              (ghStatus.bundled || ghStatus.tunnelRunning || paired) && styles.statusDotOk,
            ]}
          />
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>
              {ghStatus.tunnelRunning
                ? 'Tunnel running'
                : ghStatus.bundled
                ? 'Built-in gh CLI ready'
                : 'Ready inside the app'}
            </Text>
            <Text style={styles.statusDesc}>
              {ghStatus.bundled
                ? 'GitHub CLI (libgh.so) is bundled inside this APK — zero external apps.'
                : 'Open the full Codespace terminal directly in-app with no setup.'}
            </Text>
          </View>
        </View>

        <View style={styles.directBtns}>
          <Pressable
            onPress={() => onOpenBuiltInTerminal('web')}
            style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="code-slash" size={16} color={COLORS.accentInk} />
            <Text style={styles.priBtnText}>Open Codespace</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              if (ghStatus.bundled) {
                onStartEmbeddedTunnel();
              } else {
                onOpenBuiltInTerminal('ssh');
              }
            }}
            style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.82 }]}
          >
            <Ionicons name="terminal-outline" size={16} color={COLORS.text} />
            <Text style={styles.secBtnText}>
              {ghStatus.bundled ? 'Start SSH' : 'SSH shell'}
            </Text>
          </Pressable>
        </View>

        {liveOutput ? (
          <View style={styles.outputBox}>
            <Text style={styles.outputLabel}>OUTPUT</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Text style={styles.outputText} selectable>
                {liveOutput}
              </Text>
            </ScrollView>
          </View>
        ) : null}
      </View>

      {/* Tucked-away Advanced section so beginners stay calm */}
      <Pressable
        onPress={() => setShowAdvanced((v) => !v)}
        style={styles.advToggle}
      >
        <Text style={styles.advToggleText}>
          {showAdvanced ? 'Hide advanced Termux options' : 'Advanced: External Termux bridge'}
        </Text>
        <Ionicons
          name={showAdvanced ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={COLORS.idle}
        />
      </Pressable>

      {showAdvanced ? (
        <View style={styles.advWrap}>
          {needsPermission ? (
            <View style={styles.directBtns}>
              <Pressable onPress={onRequestPermission} style={styles.priBtn}>
                <Text style={styles.priBtnText}>Grant permission</Text>
              </Pressable>
              <Pressable onPress={() => openAppSettings()} style={styles.secBtn}>
                <Text style={styles.secBtnText}>App settings</Text>
              </Pressable>
            </View>
          ) : null}

          <View style={styles.acc}>
            <Pressable onPress={() => toggle('install')} style={styles.accHead}>
              <Ionicons name="download-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Install Termux</Text>
                <Text style={styles.accSub}>
                  {readyNative ? 'Connected & ready' : 'Optional F-Droid build'}
                </Text>
              </View>
              <Ionicons
                name={openKey === 'install' ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={COLORS.idle}
              />
            </Pressable>
            {openKey === 'install' ? (
              <View style={styles.accBody}>
                <Text style={styles.accLead}>
                  Only needed if you prefer Termux over the built-in terminal above.
                </Text>
                <Pressable onPress={() => openTermuxOrInstall()} style={styles.copyBtn}>
                  <Text style={styles.copyText}>
                    {bridgeStatus.installed ? 'Open Termux' : 'Open F-Droid'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.acc}>
            <Pressable onPress={() => toggle('pkg')} style={styles.accHead}>
              <Ionicons name="construct-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Install Termux packages</Text>
                <Text style={styles.accSub}>openssh, gh, tmux, nodejs</Text>
              </View>
              <Ionicons
                name={openKey === 'pkg' ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={COLORS.idle}
              />
            </Pressable>
            {openKey === 'pkg' ? (
              <View style={styles.accBody}>
                <View style={styles.cmdBox}>
                  <Text style={styles.cmdText} selectable>
                    {TERMUX_ONE_LINER}
                  </Text>
                </View>
                <Pressable onPress={() => handleCopy(TERMUX_ONE_LINER)} style={styles.copyBtn}>
                  <Text style={styles.copyText}>Copy command</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.acc}>
            <Pressable onPress={() => toggle('ssh')} style={styles.accHead}>
              <Ionicons name="code-slash-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Manual SSH command</Text>
                <Text style={styles.accSub}>{connecting ? 'Connecting…' : 'For Termux users'}</Text>
              </View>
              <Ionicons
                name={openKey === 'ssh' ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={COLORS.idle}
              />
            </Pressable>
            {openKey === 'ssh' ? (
              <View style={styles.accBody}>
                <View style={styles.cmdBox}>
                  <Text style={styles.cmdText} selectable>
                    {sshCmd}
                  </Text>
                </View>
                <Pressable onPress={() => handleCopy(sshCmd)} style={styles.copyBtn}>
                  <Text style={styles.copyText}>Copy command</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
  },
  count: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    marginBottom: 8,
  },
  h1: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 34,
    lineHeight: 37,
    letterSpacing: -0.7,
    marginBottom: 12,
  },
  lead: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 22,
  },
  bold: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
  },
  chain: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chain,
    padding: 18,
    gap: 15,
  },
  nodes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  node: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.node,
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
  },
  nodeText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 12.5,
  },
  wire: {
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.line,
  },
  wireLive: {
    backgroundColor: COLORS.accent,
  },
  status: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
    marginTop: 6,
  },
  statusDotOk: {
    backgroundColor: COLORS.ok,
  },
  statusTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
  statusDesc: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
  },
  directBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  priBtn: {
    flex: 1.2,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.accent,
  },
  priBtnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 14.5,
  },
  secBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.raise,
  },
  secBtnText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14,
  },
  outputBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.cmd,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 12,
    gap: 6,
  },
  outputLabel: {
    color: COLORS.ok,
    fontFamily: FONTS.mono,
    fontSize: 10,
    letterSpacing: 0.8,
  },
  outputText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    lineHeight: 17,
  },
  advToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 16,
    marginTop: 6,
  },
  advToggleText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  advWrap: {
    gap: 10,
  },
  acc: {
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.card,
    overflow: 'hidden',
  },
  accHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
  },
  accTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 16,
  },
  accSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13.5,
    marginTop: 1,
  },
  accBody: {
    paddingHorizontal: 15,
    paddingBottom: 15,
    gap: 10,
  },
  accLead: {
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
    fontSize: 12,
    lineHeight: 18,
  },
  copyBtn: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.raise,
    borderRadius: RADIUS.copy,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  copyText: {
    color: COLORS.text,
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
});
