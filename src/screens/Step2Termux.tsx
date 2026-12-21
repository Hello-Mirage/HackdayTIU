import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TERMUX_ONE_LINER } from '../data/catalog';
import {
  type EmbeddedBootstrapProgress,
  type EmbeddedTermuxStatus,
} from '../services/embeddedTermux';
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
  githubUser: string | null;
  demoMode: boolean;
  ghStatus: GhEmbeddedStatus;
  embeddedStatus: EmbeddedTermuxStatus;
  bootstrapProgress: EmbeddedBootstrapProgress | null;
  bridgeStatus: TermuxBridgeStatus;
  paired: boolean;
  connecting: boolean;
  liveOutput: string;
  onConnectGitHub: () => void;
  onRequestPermission: () => void;
  onConnectTermux: () => void;
  onBootstrapEmbedded: () => void;
  onOpenBuiltInTerminal: (mode: 'termux' | 'web' | 'ssh') => void;
  onStartEmbeddedTunnel: () => void;
  onCopyToast: (msg: string) => void;
}

function SimpleRow({
  ok,
  title,
  sub,
  actionLabel,
  onAction,
}: {
  ok: boolean;
  title: string;
  sub: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.row}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'ellipse-outline'}
        size={20}
        color={ok ? COLORS.ok : COLORS.accent}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowSub} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [styles.miniBtn, pressed && { opacity: 0.78 }]}
        >
          <Text style={styles.miniBtnText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Step2Termux({
  codespace,
  githubUser,
  demoMode,
  ghStatus,
  embeddedStatus,
  bootstrapProgress,
  bridgeStatus,
  paired,
  connecting,
  liveOutput,
  onConnectGitHub,
  onRequestPermission,
  onConnectTermux,
  onBootstrapEmbedded,
  onOpenBuiltInTerminal,
  onStartEmbeddedTunnel,
  onCopyToast,
}: Step2TermuxProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [openKey, setOpenKey] = useState<'pkg' | 'ssh' | 'builtin' | null>(null);
  const csName = codespace?.displayName || 'Codespace';
  const sshCmd = `gh cs ssh -c ${codespace?.name || csName} -- -o ServerAliveInterval=30`;

  const ghReady = !demoMode && Boolean(githubUser);
  const embeddedAvailable = embeddedStatus.available;
  const embeddedReady = embeddedAvailable && embeddedStatus.bootstrapped;
  const termuxInstalled = bridgeStatus.installed;
  const permGranted = bridgeStatus.hasPermission;
  const terminalReady = embeddedAvailable ? embeddedReady : termuxInstalled && permGranted;
  const allReady = ghReady && terminalReady;

  const isBootstrapping = Boolean(
    bootstrapProgress && !bootstrapProgress.done && bootstrapProgress.percent > 0
  );

  const handleCopy = async (cmd: string, label = 'Copied') => {
    await copyCommand(cmd);
    onCopyToast(label);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.count}>Step 2 of 4</Text>
      <Text style={styles.h1}>Connect Terminal</Text>
      <Text style={styles.lead}>
        One tap opens your built-in terminal and connects to{' '}
        <Text style={styles.bold}>{csName}</Text>.
      </Text>

      <View style={styles.card}>
        <SimpleRow
          ok={ghReady}
          title="GitHub"
          sub={ghReady ? `Signed in as ${githubUser}` : 'Demo mode'}
          actionLabel={ghReady ? undefined : 'Sign in'}
          onAction={ghReady ? undefined : onConnectGitHub}
        />

        <View style={styles.divider} />

        <SimpleRow
          ok={terminalReady || paired}
          title="Built-in Terminal"
          sub={
            embeddedAvailable
              ? embeddedReady
                ? 'Ready to use'
                : embeddedStatus.bootstrapping
                ? 'Setting up…'
                : embeddedStatus.error
                ? 'Setup needed — tap Start'
                : 'One-time setup (takes ~10s)'
              : bridgeStatus.nativeBridge
              ? terminalReady
                ? 'External Termux ready'
                : 'Install Termux APK to run built-in'
              : 'Preview mode'
          }
          actionLabel={
            embeddedAvailable
              ? embeddedReady
                ? 'Open'
                : embeddedStatus.bootstrapping
                ? '…'
                : 'Start'
              : undefined
          }
          onAction={
            embeddedAvailable
              ? embeddedReady
                ? () => onOpenBuiltInTerminal('termux')
                : onBootstrapEmbedded
              : undefined
          }
        />

        {isBootstrapping && bootstrapProgress ? (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${bootstrapProgress.percent}%` }]} />
            </View>
            <Text style={styles.progressText}>
              {bootstrapProgress.stage} {bootstrapProgress.percent}%
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => {
            if (!embeddedAvailable && bridgeStatus.installed && !permGranted) {
              onRequestPermission();
            } else {
              onConnectTermux();
            }
          }}
          style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
        >
          <Ionicons
            name={allReady ? 'terminal-outline' : 'flash-outline'}
            size={18}
            color={COLORS.accentInk}
          />
          <Text style={styles.priBtnText} numberOfLines={1}>
            {connecting
              ? 'Opening…'
              : embeddedAvailable
              ? embeddedReady
                ? `Connect to ${csName}`
                : 'Set up & Connect'
              : bridgeStatus.installed && !permGranted
              ? 'Allow Termux'
              : 'Connect Terminal'}
          </Text>
        </Pressable>

        <View style={styles.linksRow}>
          <Pressable
            onPress={() => onOpenBuiltInTerminal('web')}
            style={({ pressed }) => [styles.linkBtn, pressed && { opacity: 0.72 }]}
          >
            <Ionicons name="globe-outline" size={14} color={COLORS.muted} />
            <Text style={styles.linkText}>Open Web IDE instead</Text>
          </Pressable>
        </View>

        {liveOutput ? (
          <View style={styles.outputBox}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Text style={styles.outputText} selectable>
                {liveOutput}
              </Text>
            </ScrollView>
          </View>
        ) : null}
      </View>

      <Pressable
        onPress={() => setShowAdvanced((v) => !v)}
        style={styles.advToggle}
      >
        <Text style={styles.advToggleText}>
          {showAdvanced ? 'Hide advanced options' : 'Advanced options'}
        </Text>
        <Ionicons
          name={showAdvanced ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={COLORS.idle}
        />
      </Pressable>

      {showAdvanced ? (
        <View style={styles.advWrap}>
          {!embeddedAvailable && bridgeStatus.installed && !permGranted ? (
            <Pressable onPress={() => openAppSettings()} style={styles.acc}>
              <View style={styles.accHead}>
                <Ionicons name="settings-outline" size={18} color={COLORS.text} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.accTitle}>Open App settings</Text>
                  <Text style={styles.accSub}>Grant external Termux permission manually</Text>
                </View>
                <Ionicons name="open-outline" size={16} color={COLORS.idle} />
              </View>
            </Pressable>
          ) : null}

          <View style={styles.acc}>
            <Pressable
              onPress={() => setOpenKey((prev) => (prev === 'ssh' ? null : 'ssh'))}
              style={styles.accHead}
            >
              <Ionicons name="code-slash-outline" size={18} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Manual SSH command</Text>
                <Text style={styles.accSub}>Copy to run yourself</Text>
              </View>
              <Ionicons
                name={openKey === 'ssh' ? 'chevron-down' : 'chevron-forward'}
                size={17}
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
                  <Text style={styles.copyText}>Copy</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.acc}>
            <Pressable
              onPress={() => setOpenKey((prev) => (prev === 'pkg' ? null : 'pkg'))}
              style={styles.accHead}
            >
              <Ionicons name="construct-outline" size={18} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Install packages</Text>
                <Text style={styles.accSub}>openssh, gh, git, tmux, nodejs-lts</Text>
              </View>
              <Ionicons
                name={openKey === 'pkg' ? 'chevron-down' : 'chevron-forward'}
                size={17}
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
                <View style={styles.advBtnRow}>
                  <Pressable
                    onPress={() => handleCopy(TERMUX_ONE_LINER, 'Copied')}
                    style={styles.copyBtn}
                  >
                    <Text style={styles.copyText}>Copy</Text>
                  </Pressable>
                  <Pressable onPress={() => openTermuxOrInstall()} style={styles.copyBtn}>
                    <Text style={styles.copyText}>Open Termux</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}
          </View>

          <View style={styles.acc}>
            <Pressable
              onPress={() => setOpenKey((prev) => (prev === 'builtin' ? null : 'builtin'))}
              style={styles.accHead}
            >
              <Ionicons name="key-outline" size={18} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Custom SSH host</Text>
                <Text style={styles.accSub}>Connect to a VPS or remote server</Text>
              </View>
              <Ionicons
                name={openKey === 'builtin' ? 'chevron-down' : 'chevron-forward'}
                size={17}
                color={COLORS.idle}
              />
            </Pressable>
            {openKey === 'builtin' ? (
              <View style={styles.accBody}>
                <View style={styles.advBtnRow}>
                  <Pressable
                    onPress={() => onOpenBuiltInTerminal('ssh')}
                    style={styles.copyBtn}
                  >
                    <Text style={styles.copyText}>Open SSH form</Text>
                  </Pressable>
                  {ghStatus.bundled ? (
                    <Pressable onPress={onStartEmbeddedTunnel} style={styles.copyBtn}>
                      <Text style={styles.copyText}>Port-forward</Text>
                    </Pressable>
                  ) : null}
                </View>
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
    marginBottom: 10,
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
  card: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chain,
    padding: 18,
    gap: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowTitle: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 15.5,
  },
  rowSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
    marginTop: 1,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.line,
  },
  miniBtn: {
    backgroundColor: COLORS.raise,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.copy,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  miniBtnText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
  },
  progressWrap: {
    gap: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: COLORS.bg,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  progressText: {
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
  },
  priBtn: {
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 14,
    marginTop: 2,
  },
  priBtnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 15.5,
  },
  linksRow: {
    alignItems: 'center',
  },
  linkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 2,
  },
  linkText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  outputBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.cmd,
    borderWidth: 1,
    borderColor: COLORS.line,
    padding: 11,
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
    paddingVertical: 14,
    marginTop: 4,
  },
  advToggleText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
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
    gap: 13,
    padding: 14,
  },
  accTitle: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 15.5,
  },
  accSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
    marginTop: 1,
  },
  accBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 10,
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
  advBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  copyBtn: {
    backgroundColor: COLORS.raise,
    borderRadius: RADIUS.copy,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  copyText: {
    color: COLORS.text,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
});
