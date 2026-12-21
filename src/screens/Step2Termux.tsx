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

function CheckRow({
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
    <View style={styles.checkRow}>
      <Ionicons
        name={ok ? 'checkmark-circle' : 'alert-circle-outline'}
        size={20}
        color={ok ? COLORS.ok : COLORS.accent}
      />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.checkTitle}>{title}</Text>
        <Text style={styles.checkSub} numberOfLines={2}>
          {sub}
        </Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          style={({ pressed }) => [styles.miniBtn, pressed && { opacity: 0.8 }]}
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
  const allReady = embeddedAvailable ? ghReady && embeddedReady : ghReady && termuxInstalled && permGranted;

  const toggle = (key: 'pkg' | 'ssh' | 'builtin') => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const handleCopy = async (cmd: string, label = 'Copied') => {
    await copyCommand(cmd);
    onCopyToast(label);
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.count}>Step 2 of 4</Text>
      <Text style={styles.h1}>Built-in Termux</Text>
      <Text style={styles.lead}>
        {embeddedAvailable ? (
          <>
            Real Termux runs <Text style={styles.bold}>inside this app</Text> — zero external
            Termux install needed to connect to <Text style={styles.bold}>{csName}</Text>.
          </>
        ) : (
          <>
            CodeServer wraps a real embedded Termux runtime for{' '}
            <Text style={styles.bold}>{csName}</Text> — or open the Codespace web IDE directly.
          </>
        )}
      </Text>

      <View style={styles.card}>
        <View style={styles.statusHead}>
          <View style={[styles.statusDot, (allReady || paired) && styles.statusDotOk]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.statusTitle}>
              {embeddedAvailable
                ? embeddedReady
                  ? 'Embedded Termux ready'
                  : embeddedStatus.bootstrapping
                  ? 'Setting up embedded Termux…'
                  : 'Embedded Termux bundled'
                : bridgeStatus.nativeBridge
                ? 'External Termux fallback'
                : 'Preview mode (no native PTY)'}
            </Text>
            <Text style={styles.statusDesc}>
              {embeddedAvailable
                ? embeddedReady
                  ? `Running natively inside ${embeddedStatus.packageName} (${embeddedStatus.arch || 'arm64'}).`
                  : 'Tap below to extract the bundled Termux rootfs once inside the app.'
                : 'Install the compiled Android APK to run Termux directly inside CodeServer.'}
            </Text>
          </View>
        </View>

        {bootstrapProgress && !bootstrapProgress.done && bootstrapProgress.percent > 0 ? (
          <View style={styles.progressWrap}>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${bootstrapProgress.percent}%` }]} />
            </View>
            <Text style={styles.progressText}>
              {bootstrapProgress.stage} ({bootstrapProgress.percent}%)
            </Text>
          </View>
        ) : null}

        <View style={styles.checks}>
          <CheckRow
            ok={ghReady}
            title="GitHub account"
            sub={ghReady ? `Signed in as ${githubUser}` : 'Using demo workspace right now'}
            actionLabel={ghReady ? undefined : 'Connect'}
            onAction={ghReady ? undefined : onConnectGitHub}
          />
          {embeddedAvailable ? (
            <CheckRow
              ok={embeddedReady}
              title="Embedded Termux runtime"
              sub={
                embeddedReady
                  ? `Bootstrapped (API target ${embeddedStatus.targetSdk || 28}, ${embeddedStatus.arch || 'arm64'})`
                  : embeddedStatus.error
                  ? embeddedStatus.error
                  : 'Bundled libtermux.so + bootstrap-aarch64.zip'
              }
              actionLabel={embeddedReady ? 'Shell' : embeddedStatus.bootstrapping ? '…' : 'Set up'}
              onAction={
                embeddedReady
                  ? () => onOpenBuiltInTerminal('termux')
                  : onBootstrapEmbedded
              }
            />
          ) : (
            <>
              <CheckRow
                ok={termuxInstalled}
                title="External Termux (fallback)"
                sub={
                  termuxInstalled
                    ? bridgeStatus.versionName
                      ? `Installed (v${bridgeStatus.versionName})`
                      : 'Installed'
                    : 'Not needed in the embedded Termux APK build'
                }
                actionLabel={termuxInstalled ? 'Open' : 'Install'}
                onAction={() => openTermuxOrInstall()}
              />
              <CheckRow
                ok={permGranted}
                title="Run commands permission"
                sub={
                  permGranted
                    ? 'External Termux bridge permitted'
                    : bridgeStatus.installed
                    ? 'Allow CodeServer to send commands to external Termux'
                    : 'Optional fallback only'
                }
                actionLabel={permGranted || !bridgeStatus.installed ? undefined : 'Allow'}
                onAction={permGranted || !bridgeStatus.installed ? undefined : onRequestPermission}
              />
            </>
          )}
        </View>

        <View style={styles.directBtns}>
          <Pressable
            onPress={() => {
              if (embeddedAvailable) {
                onConnectTermux();
              } else if (bridgeStatus.installed && !permGranted) {
                onRequestPermission();
              } else {
                onConnectTermux();
              }
            }}
            style={({ pressed }) => [styles.priBtn, pressed && { opacity: 0.88 }]}
          >
            <Ionicons name="terminal-outline" size={17} color={COLORS.accentInk} />
            <Text style={styles.priBtnText} numberOfLines={1}>
              {connecting
                ? 'Starting…'
                : embeddedAvailable
                ? embeddedReady
                  ? 'Open Termux & connect'
                  : 'Bootstrap & connect'
                : bridgeStatus.installed && !permGranted
                ? 'Allow Termux'
                : 'Set up & connect Termux'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onOpenBuiltInTerminal('web')}
            style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.82 }]}
          >
            <Ionicons name="code-slash" size={16} color={COLORS.text} />
            <Text style={styles.secBtnText}>Web IDE</Text>
          </Pressable>
        </View>

        {!embeddedAvailable && !permGranted && bridgeStatus.installed ? (
          <Pressable onPress={() => openAppSettings()} style={styles.inlineLink}>
            <Text style={styles.inlineLinkText}>
              Permission popup didn&apos;t show? Open App settings ↗
            </Text>
          </Pressable>
        ) : null}

        {liveOutput ? (
          <View style={styles.outputBox}>
            <Text style={styles.outputLabel}>TERMUX OUTPUT</Text>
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
          {showAdvanced ? 'Hide manual & built-in options' : 'Manual setup & built-in SSH'}
        </Text>
        <Ionicons
          name={showAdvanced ? 'chevron-up' : 'chevron-down'}
          size={16}
          color={COLORS.idle}
        />
      </Pressable>

      {showAdvanced ? (
        <View style={styles.advWrap}>
          <View style={styles.acc}>
            <Pressable onPress={() => toggle('pkg')} style={styles.accHead}>
              <Ionicons name="construct-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>First-time Termux fix</Text>
                <Text style={styles.accSub}>Run once if Termux blocks external apps</Text>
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
                    {`${TERMUX_ONE_LINER} && termux-reload-settings`}
                  </Text>
                </View>
                <Pressable
                  onPress={() =>
                    handleCopy(`${TERMUX_ONE_LINER} && termux-reload-settings`, 'Copied 1-time fix')
                  }
                  style={styles.copyBtn}
                >
                  <Text style={styles.copyText}>Copy 1-time fix</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.acc}>
            <Pressable onPress={() => toggle('ssh')} style={styles.accHead}>
              <Ionicons name="code-slash-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Manual SSH command</Text>
                <Text style={styles.accSub}>Copy to paste into Termux manually</Text>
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

          <View style={styles.acc}>
            <Pressable onPress={() => toggle('builtin')} style={styles.accHead}>
              <Ionicons name="terminal-outline" size={19} color={COLORS.text} />
              <View style={{ flex: 1 }}>
                <Text style={styles.accTitle}>Built-in SSH client (JSch)</Text>
                <Text style={styles.accSub}>
                  {ghStatus.bundled
                    ? 'Bundled libgh.so port-forward or custom sshd'
                    : 'Connect to any custom SSH host / Termux sshd'}
                </Text>
              </View>
              <Ionicons
                name={openKey === 'builtin' ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={COLORS.idle}
              />
            </Pressable>
            {openKey === 'builtin' ? (
              <View style={styles.accBody}>
                <View style={styles.directBtns}>
                  <Pressable
                    onPress={() => onOpenBuiltInTerminal('ssh')}
                    style={styles.copyBtn}
                  >
                    <Text style={styles.copyText}>Open SSH form</Text>
                  </Pressable>
                  {ghStatus.bundled ? (
                    <Pressable onPress={onStartEmbeddedTunnel} style={styles.copyBtn}>
                      <Text style={styles.copyText}>Try libgh.so tunnel</Text>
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
    marginBottom: 12,
  },
  lead: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 20,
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
    gap: 15,
  },
  statusHead: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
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
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 2,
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
  checks: {
    borderTopWidth: 1,
    borderTopColor: COLORS.line,
    paddingTop: 12,
    gap: 12,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  checkTitle: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14.5,
  },
  checkSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 1,
  },
  miniBtn: {
    backgroundColor: COLORS.raise,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.copy,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  miniBtnText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodySemi,
    fontSize: 12.5,
  },
  directBtns: {
    flexDirection: 'row',
    gap: 8,
  },
  priBtn: {
    flex: 1.5,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.accent,
    paddingHorizontal: 10,
  },
  priBtnText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 14.5,
  },
  secBtn: {
    flex: 0.9,
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.raise,
  },
  secBtnText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14,
  },
  inlineLink: {
    alignSelf: 'center',
    paddingVertical: 2,
  },
  inlineLinkText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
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
    paddingVertical: 14,
    marginTop: 4,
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
