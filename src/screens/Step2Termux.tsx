import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TERMUX_ONE_LINER } from '../data/catalog';
import {
  copyCommand,
  openAppSettings,
  openTermuxOrInstall,
} from '../services/termux';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { Codespace, TermuxBridgeStatus } from '../types';

interface Step2TermuxProps {
  codespace: Codespace | null;
  bridgeStatus: TermuxBridgeStatus;
  paired: boolean;
  connecting: boolean;
  liveOutput: string;
  onRequestPermission: () => void;
  onOpenBuiltInTerminal: (mode: 'web' | 'ssh') => void;
  onCopyToast: (msg: string) => void;
}

export function Step2Termux({
  codespace,
  bridgeStatus,
  paired,
  connecting,
  liveOutput,
  onRequestPermission,
  onOpenBuiltInTerminal,
  onCopyToast,
}: Step2TermuxProps) {
  const [openKey, setOpenKey] = useState<'install' | 'pkg' | 'ssh' | null>(null);
  const csName = codespace?.displayName || 'HackdayTIU';
  const sshCmd = `gh cs ssh -c ${codespace?.name || csName} -- -o ServerAliveInterval=30`;

  const readyNative =
    bridgeStatus.nativeBridge && bridgeStatus.installed && bridgeStatus.hasPermission;
  const needsPermission =
    bridgeStatus.nativeBridge && bridgeStatus.installed && !bridgeStatus.hasPermission;
  const needsTermux = bridgeStatus.nativeBridge && !bridgeStatus.installed;
  const termuxLive = paired || connecting || readyNative;
  const cloudLive = paired;

  const statusTitle = paired
    ? 'Headless tunnel active'
    : connecting
    ? 'Connecting in background…'
    : readyNative
    ? 'Headless Termux ready'
    : needsPermission
    ? 'Permission needed'
    : needsTermux
    ? 'Termux not installed'
    : 'Clipboard bridge ready';

  const statusDesc = paired
    ? 'Commands run silently in Termux and stream output right back here.'
    : connecting
    ? `Starting detached tmux SSH tunnel to ${csName}.`
    : readyNative
    ? 'Native RUN_COMMAND service runs headlessly without leaving CodeServer.'
    : needsPermission
    ? 'Grant "Run commands in Termux environment" so CodeServer can execute directly.'
    : needsTermux
    ? 'Install the F-Droid build of Termux once to power the headless Linux engine.'
    : 'Preview mode: each command is copied for you, so Termux runs it in one paste.';

  const toggle = (key: 'install' | 'pkg' | 'ssh') => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const handleCopy = async (cmd: string) => {
    await copyCommand(cmd);
    onCopyToast('Copied. Paste it into Termux');
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.count}>Step 2 of 4</Text>
      <Text style={styles.h1}>Connect the Termux bridge</Text>
      <Text style={styles.lead}>
        Runs Termux headlessly in the background with a lasting SSH tunnel to{' '}
        <Text style={styles.bold}>{csName}</Text>.
      </Text>

      {/* Built-in In-App Terminal — ZERO external Termux needed */}
      <View style={styles.directCard}>
        <View style={styles.directHead}>
          <View style={styles.directIcon}>
            <Ionicons name="terminal" size={19} color={COLORS.accentInk} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.directTitle}>Built-in Terminal (inside app)</Text>
            <Text style={styles.directSub}>
              No separate Termux install required. Opens your Codespace or SSH shell right here.
            </Text>
          </View>
        </View>
        <View style={styles.directBtns}>
          <Pressable
            onPress={() => onOpenBuiltInTerminal('web')}
            style={({ pressed }) => [styles.permBtn, pressed && { opacity: 0.85 }]}
          >
            <Text style={styles.permBtnText}>Codespace IDE</Text>
          </Pressable>
          <Pressable
            onPress={() => onOpenBuiltInTerminal('ssh')}
            style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.8 }]}
          >
            <Text style={styles.settingsBtnText}>Direct SSH</Text>
          </Pressable>
        </View>
      </View>

      {/* Chain card */}
      <View style={styles.chain}>
        <View style={styles.nodes}>
          <View style={styles.node}>
            <Ionicons name="phone-portrait-outline" size={20} color={COLORS.accent} />
            <Text style={styles.nodeText} numberOfLines={1}>
              CodeServer
            </Text>
          </View>

          <View style={[styles.wire, styles.wireLive]} />

          <View style={styles.node}>
            <Ionicons
              name="terminal-outline"
              size={20}
              color={termuxLive ? COLORS.accent : COLORS.muted}
            />
            <Text style={styles.nodeText} numberOfLines={1}>
              Termux
            </Text>
          </View>

          <View style={[styles.wire, (connecting || cloudLive) && styles.wireLive]} />

          <View style={styles.node}>
            <Ionicons
              name="cloud-outline"
              size={20}
              color={cloudLive ? COLORS.accent : COLORS.muted}
            />
            <Text style={styles.nodeText} numberOfLines={1}>
              {csName}
            </Text>
          </View>
        </View>

        <View style={styles.status}>
          <View style={[styles.statusDot, (paired || readyNative) && styles.statusDotOk]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>{statusTitle}</Text>
            <Text style={styles.statusDesc}>{statusDesc}</Text>
          </View>
        </View>

        {needsPermission ? (
          <View style={styles.permRow}>
            <Pressable
              onPress={onRequestPermission}
              style={({ pressed }) => [styles.permBtn, pressed && { opacity: 0.85 }]}
            >
              <Text style={styles.permBtnText}>Grant permission</Text>
            </Pressable>
            <Pressable
              onPress={() => openAppSettings()}
              style={({ pressed }) => [styles.settingsBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.settingsBtnText}>App settings</Text>
            </Pressable>
          </View>
        ) : null}

        {liveOutput ? (
          <View style={styles.outputBox}>
            <Text style={styles.outputLabel}>LIVE TERMUX OUTPUT</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Text style={styles.outputText} selectable>
                {liveOutput}
              </Text>
            </ScrollView>
          </View>
        ) : null}
      </View>

      {/* Accordion 1: Install Termux */}
      <View style={styles.acc}>
        <Pressable onPress={() => toggle('install')} style={styles.accHead}>
          <Ionicons name="download-outline" size={20} color={COLORS.text} />
          <View style={{ flex: 1 }}>
            <Text style={styles.accTitle}>Install Termux</Text>
            <Text style={styles.accSub}>Use the F-Droid build, it supports external apps</Text>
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
              The Play Store version is outdated. Install Termux from F-Droid, then open it once
              before continuing.
            </Text>
            <Pressable
              onPress={() => openTermuxOrInstall()}
              style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.copyText}>
                {bridgeStatus.installed ? 'Open Termux' : 'Open F-Droid'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Accordion 2: Install packages */}
      <View style={styles.acc}>
        <Pressable onPress={() => toggle('pkg')} style={styles.accHead}>
          <Ionicons name="construct-outline" size={20} color={COLORS.text} />
          <View style={{ flex: 1 }}>
            <Text style={styles.accTitle}>Install packages</Text>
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
            <Pressable
              onPress={() => handleCopy(TERMUX_ONE_LINER)}
              style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.copyText}>Copy command</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Accordion 3: SSH bridge command */}
      <View style={styles.acc}>
        <Pressable onPress={() => toggle('ssh')} style={styles.accHead}>
          <Ionicons name="code-slash-outline" size={20} color={COLORS.text} />
          <View style={{ flex: 1 }}>
            <Text style={styles.accTitle}>SSH bridge command</Text>
            <Text style={styles.accSub}>Run it yourself if you prefer</Text>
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
            <Pressable
              onPress={() => handleCopy(sshCmd)}
              style={({ pressed }) => [styles.copyBtn, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.copyText}>Copy command</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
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
  directCard: {
    backgroundColor: COLORS.raise,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    borderRadius: RADIUS.chain,
    padding: 16,
    gap: 13,
    marginBottom: 14,
  },
  directHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  directIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  directTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 16.5,
  },
  directSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 1,
  },
  directBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  chain: {
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.chain,
    padding: 18,
    marginBottom: 14,
    gap: 14,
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
  permRow: {
    flexDirection: 'row',
    gap: 8,
  },
  permBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permBtnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 14,
  },
  settingsBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsBtnText: {
    color: COLORS.text,
    fontFamily: FONTS.bodyMedium,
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
  acc: {
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.card,
    marginBottom: 10,
    overflow: 'hidden',
  },
  accHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
  },
  accTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
  accSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    marginTop: 1,
  },
  accBody: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 10,
  },
  accLead: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14.5,
    lineHeight: 21,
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
