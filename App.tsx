import {
  BricolageGrotesque_500Medium,
  BricolageGrotesque_700Bold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans';
import { JetBrainsMono_400Regular } from '@expo-google-fonts/jetbrains-mono';
import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PayloadDrawer } from './src/components/PayloadDrawer';
import { StepHeader } from './src/components/StepHeader';
import { Toast } from './src/components/Toast';
import { AGENT_MAP, DEMO_CODESPACES } from './src/data/catalog';
import { Step1Codespace } from './src/screens/Step1Codespace';
import { Step2Termux } from './src/screens/Step2Termux';
import { Step3Agent } from './src/screens/Step3Agent';
import { Step4Prompt } from './src/screens/Step4Prompt';
import {
  createGitHubCodespace,
  fetchGitHubCodespaces,
  startGitHubCodespace,
  validateGitHubToken,
} from './src/services/github';
import {
  DEFAULT_SETTINGS,
  loadPromptHistory,
  loadSettings,
  savePromptHistory,
  saveSettings,
} from './src/services/storage';
import {
  buildConnectTermuxCommand,
  buildInstallAllAgentsCommand,
  buildInstallAndOpenAgentCommand,
  buildRelayPromptCommand,
  dispatchCommandToTermux,
  getTermuxBridgeStatus,
  TermuxDispatchResult,
} from './src/services/termux';
import { COLORS, FONTS, RADIUS } from './src/theme/tokens';
import {
  AgentId,
  AppSettings,
  Codespace,
  FlowStep,
  PromptHistoryItem,
  TermuxBridgeStatus,
} from './src/types';

function CodeServerApp() {
  const [fontsLoaded] = useFonts({
    BricolageGrotesque_500Medium,
    BricolageGrotesque_700Bold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    JetBrainsMono_400Regular,
  });

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [maxReachedStep, setMaxReachedStep] = useState<FlowStep>(1);
  const [codespaces, setCodespaces] = useState<Codespace[]>(DEMO_CODESPACES);
  const [history, setHistory] = useState<PromptHistoryItem[]>([]);
  const [bridgeStatus, setBridgeStatus] = useState<TermuxBridgeStatus>({
    nativeBridge: false,
    installed: false,
    hasPermission: false,
    platform: 'android',
  });

  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [paired, setPaired] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [githubUser, setGithubUser] = useState<string | null>(null);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [drawerTitle, setDrawerTitle] = useState('');
  const [drawerResult, setDrawerResult] = useState<TermuxDispatchResult | null>(null);

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(0)).current;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(null), 1900);
  }, []);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const animateStep = useCallback(() => {
    fadeAnim.setValue(0);
    slideAnim.setValue(10);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 240, useNativeDriver: true }),
    ]).start();
  }, [fadeAnim, slideAnim]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedSettings, loadedHistory, status] = await Promise.all([
        loadSettings(),
        loadPromptHistory(),
        getTermuxBridgeStatus(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setMaxReachedStep(loadedSettings.currentStep);
      setPaired(loadedSettings.termuxConnected);
      setHistory(loadedHistory);
      setBridgeStatus(status);

      if (!loadedSettings.demoMode && loadedSettings.githubToken) {
        try {
          setLoading(true);
          const [user, list] = await Promise.all([
            validateGitHubToken(loadedSettings.githubToken),
            fetchGitHubCodespaces(loadedSettings.githubToken),
          ]);
          if (!mounted) return;
          setGithubUser(user);
          setCodespaces(list);
        } catch (err) {
          if (!mounted) return;
          setError(err instanceof Error ? err.message : 'GitHub sync failed.');
        } finally {
          if (mounted) setLoading(false);
        }
      }
    })();
    return () => {
      mounted = false;
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const selectedCodespace = useMemo(
    () =>
      codespaces.find((c) => c.name === settings.selectedCodespaceName) || codespaces[0] || null,
    [codespaces, settings.selectedCodespaceName]
  );

  const goToStep = useCallback(
    (step: FlowStep) => {
      setMaxReachedStep((prev) => (step > prev ? step : prev));
      updateSettings({ ...settings, currentStep: step });
      animateStep();
    },
    [animateStep, settings, updateSettings]
  );

  const openDrawer = (title: string, result: TermuxDispatchResult) => {
    setDrawerTitle(title);
    setDrawerResult(result);
    setDrawerVisible(true);
  };

  const handleRefresh = useCallback(
    async (tokenOverride?: string, forceLive?: boolean) => {
      const useLive = forceLive ?? !settings.demoMode;
      const activeToken = (tokenOverride ?? settings.githubToken).trim();
      setError(null);
      if (!useLive) {
        setGithubUser(null);
        setCodespaces(DEMO_CODESPACES);
        showToast('Codespaces up to date');
        return;
      }
      if (!activeToken) {
        setError('Paste a GitHub token with codespace and repo scopes.');
        return;
      }
      setLoading(true);
      try {
        const [user, list] = await Promise.all([
          validateGitHubToken(activeToken),
          fetchGitHubCodespaces(activeToken),
        ]);
        setGithubUser(user);
        setCodespaces(list);
        showToast('Codespaces up to date');
        if (list.length > 0 && !list.some((c) => c.name === settings.selectedCodespaceName)) {
          updateSettings({
            ...settings,
            githubToken: activeToken,
            demoMode: false,
            selectedCodespaceName: list[0].name,
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'GitHub sync failed.');
      } finally {
        setLoading(false);
      }
    },
    [settings, showToast, updateSettings]
  );

  const handleCreateCodespace = async (repo: string) => {
    if (settings.demoMode) {
      const slug = `${repo.replace('/', '-').toLowerCase()}-${codespaces.length}`;
      const display = repo.includes('/') ? repo.split('/')[1] : repo;
      const demo: Codespace = {
        id: `demo-${Date.now()}`,
        name: slug,
        displayName: display,
        repository: repo,
        branch: 'main',
        state: 'Shutdown',
        machineName: '4 cores • 16 GB RAM',
        lastUsedAt: 'Just now',
        webUrl: 'https://github.com/codespaces',
        isDemo: true,
      };
      setCodespaces((prev) => [...prev, demo]);
      showToast('Codespace created');
      return;
    }
    const created = await createGitHubCodespace(settings.githubToken, repo, 'main');
    setCodespaces((prev) => [created, ...prev]);
    updateSettings({ ...settings, selectedCodespaceName: created.name });
    showToast('Codespace created');
  };

  const handlePrimaryAction = async () => {
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }

    const step = settings.currentStep;

    if (step === 1) {
      if (!selectedCodespace) return;
      if (selectedCodespace.state !== 'Available' && !settings.demoMode && !selectedCodespace.isDemo) {
        try {
          await startGitHubCodespace(settings.githubToken, selectedCodespace.name);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not start Codespace.');
          return;
        }
      }
      goToStep(2);
      return;
    }

    if (step === 2) {
      if (!paired) {
        setConnecting(true);
        const cmd = buildConnectTermuxCommand(selectedCodespace?.name || 'HackdayTIU');
        const result = await dispatchCommandToTermux(cmd, false);
        setTimeout(() => {
          setConnecting(false);
          setPaired(true);
          updateSettings({ ...settings, termuxConnected: true });
          if (result.dispatched) {
            showToast('Tunnel open');
          } else {
            openDrawer('Connect Termux & SSH', result);
          }
        }, 700);
        return;
      }
      goToStep(3);
      return;
    }

    if (step === 3) {
      const csName = selectedCodespace?.name || 'HackdayTIU';
      const cmd = settings.installAllAgents
        ? buildInstallAllAgentsCommand(csName)
        : buildInstallAndOpenAgentCommand(settings.selectedAgent, csName);
      const result = await dispatchCommandToTermux(cmd, false);
      updateSettings({
        ...settings,
        currentStep: 4,
        installedAgents: settings.installAllAgents
          ? { antigravity: true, claude: true, codex: true }
          : { ...settings.installedAgents, [settings.selectedAgent]: true },
      });
      setMaxReachedStep(4);
      animateStep();
      if (!result.dispatched) {
        openDrawer(
          settings.installAllAgents
            ? 'Install all three agents'
            : `Install and open ${AGENT_MAP[settings.selectedAgent].name}`,
          result
        );
      } else {
        showToast('Installing in Termux');
      }
      return;
    }

    // Step 4: Send prompt to open agent shell via Termux SSH
    const clean = prompt.trim();
    if (!clean) {
      showToast('Write a prompt first');
      return;
    }
    const csName = selectedCodespace?.name || 'HackdayTIU';
    const agentId: AgentId = settings.selectedAgent;
    const cmd = buildRelayPromptCommand(agentId, clean, csName);
    const result = await dispatchCommandToTermux(cmd, false);

    const entry: PromptHistoryItem = {
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      agentId,
      prompt: clean,
      command: cmd,
      dispatched: result.dispatched,
      statusLabel: result.dispatched ? 'Sent' : 'Copied',
    };
    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      savePromptHistory(next);
      return next;
    });
    setPrompt('');

    if (result.dispatched) {
      showToast('Sent. Opening the live shell');
    } else {
      showToast('Copied. Paste it into Termux');
      openDrawer(`Send to ${AGENT_MAP[agentId].name}`, result);
    }
  };

  if (!fontsLoaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
      </SafeAreaView>
    );
  }

  const csLabel = selectedCodespace?.displayName || 'HackdayTIU';
  const ctaLabel =
    settings.currentStep === 1
      ? `Use ${csLabel}`
      : settings.currentStep === 2
      ? connecting
        ? 'Connecting…'
        : paired
        ? 'Continue'
        : 'Connect Termux and SSH'
      : settings.currentStep === 3
      ? settings.installAllAgents
        ? 'Install all three'
        : `Install and open ${AGENT_MAP[settings.selectedAgent].name}`
      : 'Send to agent';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <StepHeader
        currentStep={settings.currentStep}
        maxReachedStep={maxReachedStep}
        onSelectStep={goToStep}
        demoMode={settings.demoMode}
      />

      <Animated.View
        style={[
          styles.main,
          { opacity: fadeAnim, transform: [{ translateX: slideAnim }] },
        ]}
      >
        {settings.currentStep === 1 ? (
          <Step1Codespace
            codespaces={codespaces}
            selectedName={selectedCodespace?.name || null}
            demoMode={settings.demoMode}
            token={settings.githubToken}
            githubUser={githubUser}
            loading={loading}
            error={error}
            onSelect={(name) => updateSettings({ ...settings, selectedCodespaceName: name })}
            onConnectGitHub={(token) => {
              const next = { ...settings, githubToken: token, demoMode: false };
              updateSettings(next);
              handleRefresh(token, true);
            }}
            onUseDemo={() => {
              updateSettings({
                ...settings,
                demoMode: true,
                selectedCodespaceName: DEMO_CODESPACES[0].name,
              });
              setGithubUser(null);
              setCodespaces(DEMO_CODESPACES);
              setError(null);
            }}
            onCreateCodespace={handleCreateCodespace}
            onRefresh={() => handleRefresh()}
          />
        ) : null}

        {settings.currentStep === 2 ? (
          <Step2Termux
            codespace={selectedCodespace}
            bridgeStatus={bridgeStatus}
            paired={paired}
            connecting={connecting}
            onCopyToast={showToast}
          />
        ) : null}

        {settings.currentStep === 3 ? (
          <Step3Agent
            codespace={selectedCodespace}
            selectedAgent={settings.selectedAgent}
            installAll={settings.installAllAgents}
            onSelectAgent={(id) =>
              updateSettings({ ...settings, selectedAgent: id, installAllAgents: false })
            }
            onToggleInstallAll={() =>
              updateSettings({ ...settings, installAllAgents: !settings.installAllAgents })
            }
          />
        ) : null}

        {settings.currentStep === 4 ? (
          <Step4Prompt
            codespace={selectedCodespace}
            selectedAgent={settings.selectedAgent}
            installAll={settings.installAllAgents}
            prompt={prompt}
            history={history}
            onChangePrompt={setPrompt}
            onInspectHistory={(item) =>
              openDrawer(`${AGENT_MAP[item.agentId].name} prompt`, {
                dispatched: item.dispatched,
                copied: true,
                command: item.command,
                mode: item.dispatched ? 'native-service' : 'clipboard-fallback',
                message: item.prompt,
              })
            }
          />
        ) : null}
      </Animated.View>

      <Toast message={toastMsg} />

      {/* Exact Footer from CodeServer.html */}
      <View style={styles.footer}>
        {settings.currentStep > 1 ? (
          <Pressable
            onPress={() => goToStep((settings.currentStep - 1) as FlowStep)}
            accessibilityLabel="Back"
            style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.78 }]}
          >
            <Ionicons name="chevron-back" size={22} color={COLORS.text} />
          </Pressable>
        ) : null}

        <Pressable
          onPress={handlePrimaryAction}
          style={({ pressed }) => [
            styles.goBtn,
            pressed && { transform: [{ scale: 0.985 }] },
          ]}
        >
          <Text style={styles.goText} numberOfLines={1}>
            {ctaLabel}
          </Text>
        </Pressable>
      </View>

      <PayloadDrawer
        visible={drawerVisible}
        title={drawerTitle}
        result={drawerResult}
        onClose={() => setDrawerVisible(false)}
        onCopied={() => showToast('Copied. Paste it into Termux')}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <CodeServerApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  main: {
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 18,
  },
  backBtn: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goBtn: {
    flex: 1,
    height: 56,
    borderRadius: RADIUS.card,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  goText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 17,
  },
});
