import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PayloadDrawer } from './src/components/PayloadDrawer';
import { StepHeader } from './src/components/StepHeader';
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
  buildBootstrapCommand,
  buildConnectTermuxCommand,
  buildInstallAllAgentsCommand,
  buildInstallAndOpenAgentCommand,
  buildRelayPromptCommand,
  dispatchCommandToTermux,
  getTermuxBridgeStatus,
  TermuxDispatchResult,
} from './src/services/termux';
import { COLORS } from './src/theme/tokens';
import {
  AgentId,
  AppSettings,
  Codespace,
  FlowStep,
  PromptHistoryItem,
  TermuxBridgeStatus,
} from './src/types';

function CodeServerFlow() {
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
  const [busyId, setBusyId] = useState<string | null>(null);
  const [connectingTermux, setConnectingTermux] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [githubUser, setGithubUser] = useState<string | null>(null);

  const [drawerVisible, setDrawerVisible] = useState(false);
  const [drawerTitle, setDrawerTitle] = useState('');
  const [drawerResult, setDrawerResult] = useState<TermuxDispatchResult | null>(null);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const refreshBridge = useCallback(async () => {
    const status = await getTermuxBridgeStatus();
    setBridgeStatus(status);
  }, []);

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
    },
    [settings, updateSettings]
  );

  const openDrawer = (title: string, result: TermuxDispatchResult) => {
    setDrawerTitle(title);
    setDrawerResult(result);
    setDrawerVisible(true);
  };

  const handleRefreshCodespaces = useCallback(
    async (tokenOverride?: string, forceLive?: boolean) => {
      const useLive = forceLive ?? !settings.demoMode;
      const activeToken = (tokenOverride ?? settings.githubToken).trim();
      setError(null);
      if (!useLive) {
        setGithubUser(null);
        setCodespaces(DEMO_CODESPACES);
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
    [settings, updateSettings]
  );

  const handleStartAndContinue = async (cs: Codespace) => {
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }
    setError(null);
    if (cs.state !== 'Available') {
      if (settings.demoMode || cs.isDemo) {
        setCodespaces((prev) =>
          prev.map((item) => (item.id === cs.id ? { ...item, state: 'Available' } : item))
        );
      } else {
        setBusyId(cs.id);
        try {
          await startGitHubCodespace(settings.githubToken, cs.name);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not start Codespace.');
          setBusyId(null);
          return;
        } finally {
          setBusyId(null);
        }
      }
    }
    setMaxReachedStep((prev) => (prev < 2 ? 2 : prev));
    updateSettings({
      ...settings,
      selectedCodespaceName: cs.name,
      currentStep: 2,
    });
  };

  const handleCreateCodespace = async (repo: string) => {
    if (settings.demoMode) {
      const slug = `${repo.replace('/', '-').toLowerCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)}`;
      const demo: Codespace = {
        id: `demo-${Date.now()}`,
        name: slug,
        displayName: repo.split('/')[1] || repo,
        repository: repo,
        branch: 'main',
        state: 'Available',
        machineName: '4 cores • 16 GB RAM',
        lastUsedAt: 'Just now',
        webUrl: 'https://github.com/codespaces',
        isDemo: true,
      };
      setCodespaces((prev) => [demo, ...prev]);
      updateSettings({ ...settings, selectedCodespaceName: demo.name });
      return;
    }
    const created = await createGitHubCodespace(settings.githubToken, repo, 'main');
    setCodespaces((prev) => [created, ...prev]);
    updateSettings({ ...settings, selectedCodespaceName: created.name });
  };

  const handleConnectBridge = async () => {
    if (!selectedCodespace) return;
    setConnectingTermux(true);
    try {
      const cmd = buildConnectTermuxCommand(selectedCodespace.name);
      const result = await dispatchCommandToTermux(cmd, false);
      setMaxReachedStep((prev) => (prev < 3 ? 3 : prev));
      updateSettings({
        ...settings,
        termuxConnected: true,
        currentStep: 3,
      });
      if (!result.dispatched) {
        openDrawer('Connect Termux & SSH', result);
      }
    } finally {
      setConnectingTermux(false);
    }
  };

  const handleBootstrapBridge = async () => {
    const cmd = buildBootstrapCommand();
    const result = await dispatchCommandToTermux(cmd, false);
    openDrawer('Auto-Install Termux Bridge', result);
  };

  const handleInstallAndLaunchAgent = async (agentId: AgentId) => {
    const csName = selectedCodespace?.name || 'your-codespace';
    const agent = AGENT_MAP[agentId];
    const cmd = buildInstallAndOpenAgentCommand(agentId, csName);
    const result = await dispatchCommandToTermux(cmd, false);
    setMaxReachedStep(4);
    updateSettings({
      ...settings,
      selectedAgent: agentId,
      installedAgents: {
        ...settings.installedAgents,
        [agentId]: true,
      },
      currentStep: 4,
    });
    if (!result.dispatched) {
      openDrawer(`Install & Open ${agent.name}`, result);
    }
  };

  const handleInstallAllAgents = async () => {
    const csName = selectedCodespace?.name || 'your-codespace';
    const cmd = buildInstallAllAgentsCommand(csName);
    const result = await dispatchCommandToTermux(cmd, false);
    updateSettings({
      ...settings,
      installedAgents: { antigravity: true, claude: true, codex: true },
    });
    openDrawer('Install All 3 Agents', result);
  };

  const handleSendPrompt = async (prompt: string) => {
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      // ignore
    }
    const csName = selectedCodespace?.name || 'your-codespace';
    const agentId = settings.selectedAgent;
    const agent = AGENT_MAP[agentId];
    const cmd = buildRelayPromptCommand(agentId, prompt, csName);
    const result = await dispatchCommandToTermux(cmd, false);

    const entry: PromptHistoryItem = {
      id: `${Date.now()}`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      agentId,
      prompt,
      command: cmd,
      dispatched: result.dispatched,
      statusLabel: result.dispatched ? 'Sent' : 'Copied',
    };

    setHistory((prev) => {
      const next = [entry, ...prev].slice(0, 30);
      savePromptHistory(next);
      return next;
    });

    if (!result.dispatched) {
      openDrawer(`Send to ${agent.shortName} Shell`, result);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <StepHeader
        currentStep={settings.currentStep}
        maxReachedStep={maxReachedStep}
        onSelectStep={goToStep}
        demoMode={settings.demoMode}
      />

      <View style={styles.body}>
        {settings.currentStep === 1 ? (
          <Step1Codespace
            codespaces={codespaces}
            selectedName={selectedCodespace?.name || null}
            demoMode={settings.demoMode}
            token={settings.githubToken}
            githubUser={githubUser}
            loading={loading}
            error={error}
            busyId={busyId}
            onSelect={(name) => updateSettings({ ...settings, selectedCodespaceName: name })}
            onStartAndContinue={handleStartAndContinue}
            onConnectGitHub={(token) => {
              const next = { ...settings, githubToken: token, demoMode: false };
              updateSettings(next);
              handleRefreshCodespaces(token, true);
            }}
            onUseDemo={() => {
              const next = {
                ...settings,
                demoMode: true,
                selectedCodespaceName: DEMO_CODESPACES[0].name,
              };
              updateSettings(next);
              setGithubUser(null);
              setCodespaces(DEMO_CODESPACES);
              setError(null);
            }}
            onCreateCodespace={handleCreateCodespace}
            onRefresh={() => handleRefreshCodespaces()}
          />
        ) : null}

        {settings.currentStep === 2 ? (
          <Step2Termux
            codespace={selectedCodespace}
            bridgeStatus={bridgeStatus}
            connecting={connectingTermux}
            onRefreshStatus={refreshBridge}
            onConnectBridge={handleConnectBridge}
            onBootstrapBridge={handleBootstrapBridge}
            onViewCommand={() => {
              const cmd = buildConnectTermuxCommand(selectedCodespace?.name || 'your-codespace');
              openDrawer('Termux SSH Bridge Command', {
                dispatched: false,
                copied: false,
                command: cmd,
                mode: 'clipboard-fallback',
                message: 'Run this in Termux to connect SSH inside a persistent tmux session.',
              });
            }}
          />
        ) : null}

        {settings.currentStep === 3 ? (
          <Step3Agent
            codespace={selectedCodespace}
            selectedAgent={settings.selectedAgent}
            installedAgents={settings.installedAgents}
            onSelectAgent={(id) => updateSettings({ ...settings, selectedAgent: id })}
            onInstallAndLaunch={handleInstallAndLaunchAgent}
            onInstallAll={handleInstallAllAgents}
          />
        ) : null}

        {settings.currentStep === 4 ? (
          <Step4Prompt
            codespace={selectedCodespace}
            selectedAgent={settings.selectedAgent}
            history={history}
            onChangeAgent={(id) => updateSettings({ ...settings, selectedAgent: id })}
            onSendPrompt={handleSendPrompt}
            onJumpStep={goToStep}
            onInspectHistory={(item) =>
              openDrawer(`${AGENT_MAP[item.agentId].shortName} Prompt Payload`, {
                dispatched: item.dispatched,
                copied: true,
                command: item.command,
                mode: item.dispatched ? 'native-service' : 'clipboard-fallback',
                message: item.prompt,
              })
            }
          />
        ) : null}
      </View>

      <PayloadDrawer
        visible={drawerVisible}
        title={drawerTitle}
        result={drawerResult}
        onClose={() => setDrawerVisible(false)}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <CodeServerFlow />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  body: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
});
