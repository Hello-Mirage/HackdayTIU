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
import { Alert, Animated, AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AgentSignInModal } from './src/components/AgentSignInModal';
import { BuiltInTerminalModal } from './src/components/BuiltInTerminalModal';
import { ConnectGitHubModal, CreateRepoModal } from './src/components/GitHubSheets';
import { PayloadDrawer } from './src/components/PayloadDrawer';
import { SplashScreen } from './src/components/SplashScreen';
import { StepHeader } from './src/components/StepHeader';
import { Toast } from './src/components/Toast';
import { VoiceSettingsModal } from './src/components/VoiceSettingsModal';
import { AGENT_MAP, DEMO_CODESPACES, DEMO_REPOS } from './src/data/catalog';
import { Step1Codespace } from './src/screens/Step1Codespace';
import { Step2Termux } from './src/screens/Step2Termux';
import { Step3Agent } from './src/screens/Step3Agent';
import { Step4Prompt } from './src/screens/Step4Prompt';
import {
  createGitHubCodespace,
  createGitHubRepo,
  fetchGitHubCodespaces,
  fetchGitHubRepos,
  startGitHubCodespace,
  stopGitHubCodespace,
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
  bootstrapEmbeddedTermux,
  DEFAULT_EMBEDDED_STATUS,
  type EmbeddedBootstrapProgress,
  type EmbeddedTermuxStatus,
  getEmbeddedTermuxStatus,
  runEmbeddedHeadless,
  subscribeEmbeddedTermux,
} from './src/services/embeddedTermux';
import {
  getGhEmbeddedStatus,
  startEmbeddedGhTunnel,
  subscribeGhTunnel,
  type GhEmbeddedStatus,
} from './src/services/ghEmbedded';
import {
  buildAgentLoginCommand,
  buildAttachSessionCommand,
  buildCapturePaneCommand,
  buildConnectTermuxCommand,
  buildInstallAllAgentsCommand,
  buildInstallAndOpenAgentCommand,
  buildRelayPromptCommand,
  dispatchCommandToTermux,
  getTermuxBridgeStatus,
  requestTermuxPermission,
  subscribeTermuxResults,
  TermuxDispatchResult,
} from './src/services/termux';
import { COLORS, FONTS, RADIUS } from './src/theme/tokens';
import {
  AgentId,
  AppSettings,
  Codespace,
  FlowStep,
  GitHubRepo,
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
  const [codespaces, setCodespaces] = useState<Codespace[]>([]);
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [history, setHistory] = useState<PromptHistoryItem[]>([]);
  const [bridgeStatus, setBridgeStatus] = useState<TermuxBridgeStatus>({
    nativeBridge: false,
    installed: false,
    hasPermission: false,
    platform: 'android',
  });
  const [ghStatus, setGhStatus] = useState<GhEmbeddedStatus>({
    bundled: false,
    path: '',
    tunnelRunning: false,
  });
  const [embeddedStatus, setEmbeddedStatus] = useState<EmbeddedTermuxStatus>(
    DEFAULT_EMBEDDED_STATUS
  );
  const [bootstrapProgress, setBootstrapProgress] = useState<EmbeddedBootstrapProgress | null>(
    null
  );

  const [loading, setLoading] = useState(false);
  const [launchingRepoId, setLaunchingRepoId] = useState<string | null>(null);
  const [stoppingCsName, setStoppingCsName] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [paired, setPaired] = useState(false);
  const [liveOutput, setLiveOutput] = useState('');
  const [shellRunning, setShellRunning] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [githubUser, setGithubUser] = useState<string | null>(null);

  const [ghModalVisible, setGhModalVisible] = useState(false);
  const [createRepoVisible, setCreateRepoVisible] = useState(false);
  const [voiceModalVisible, setVoiceModalVisible] = useState(false);
  const [termModalVisible, setTermModalVisible] = useState(false);
  const [termMode, setTermMode] = useState<'termux' | 'web' | 'ssh'>('termux');
  const [termPendingCmd, setTermPendingCmd] = useState<string | null>(null);
  const [termuxLive, setTermuxLive] = useState(false);
  const [signInAgent, setSignInAgent] = useState<AgentId | null>(null);
  const [splashDone, setSplashDone] = useState(false);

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
    toastTimer.current = setTimeout(() => setToastMsg(null), 2000);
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
      const [loadedSettings, loadedHistory, status, bundledGh, embedded] =
        await Promise.all([
          loadSettings(),
          loadPromptHistory(),
          getTermuxBridgeStatus(),
          getGhEmbeddedStatus(),
          getEmbeddedTermuxStatus(),
        ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setMaxReachedStep(loadedSettings.currentStep);
      setPaired(loadedSettings.termuxConnected || embedded.bootstrapped);
      setHistory(loadedHistory);
      setBridgeStatus(status);
      setGhStatus(bundledGh);
      setEmbeddedStatus(embedded);

      if (loadedSettings.githubToken) {
        try {
          setLoading(true);
          const [user, list, repoList] = await Promise.all([
            validateGitHubToken(loadedSettings.githubToken),
            fetchGitHubCodespaces(loadedSettings.githubToken),
            fetchGitHubRepos(loadedSettings.githubToken),
          ]);
          if (!mounted) return;
          setGithubUser(user);
          setCodespaces(list);
          setRepos(repoList);
          if (list.length > 0 && !list.some((c) => c.name === loadedSettings.selectedCodespaceName)) {
            const updated = { ...loadedSettings, demoMode: false, selectedCodespaceName: list[0].name };
            setSettings(updated);
            saveSettings(updated);
          }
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

  // Re-check Termux install & RUN_COMMAND permission whenever returning to the app
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        getTermuxBridgeStatus().then(setBridgeStatus).catch(() => {});
        getGhEmbeddedStatus().then(setGhStatus).catch(() => {});
        getEmbeddedTermuxStatus().then(setEmbeddedStatus).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  // Listen for stdout / stderr / exitCode broadcast back from Termux
  useEffect(() => {
    const unsubscribe = subscribeTermuxResults((evt) => {
      setShellRunning(false);
      const chunks: string[] = [];
      if (evt.stdout.trim()) chunks.push(evt.stdout.trim());
      if (evt.stderr.trim()) chunks.push(`[stderr]\n${evt.stderr.trim()}`);
      if (evt.errmsg.trim()) chunks.push(`[error] ${evt.errmsg.trim()}`);
      if (chunks.length === 0) {
        chunks.push(`(exit ${evt.exitCode})`);
      }
      setLiveOutput(chunks.join('\n\n'));
      const authUrlMatch =
        evt.stdout.match(/CODESERVER_AUTH_URL=(https:\/\/\S+)/) ||
        evt.stdout.match(/(https:\/\/accounts\.google\.com[^\s"')>]+)/);
      if (authUrlMatch?.[1]) {
        const authUrl = authUrlMatch[1];
        showToast('Opening sign-in in Chrome…');
        Linking.openURL(authUrl).catch(() => {});
      }
      const lowerErr = `${evt.errmsg} ${evt.stderr}`.toLowerCase();
      if (
        lowerErr.includes('allow-external-apps') ||
        lowerErr.includes('run_command') ||
        lowerErr.includes('permission')
      ) {
        showToast('Termux blocked command — see 1-time fix');
        setDrawerTitle('Termux needs 1-time setup');
        setDrawerResult({
          dispatched: false,
          copied: false,
          execId: evt.execId,
          command:
            'pkg install -y openssh gh tmux nodejs && echo "allow-external-apps = true" >> ~/.termux/termux.properties && termux-reload-settings',
          mode: 'clipboard-fallback',
          message:
            evt.errmsg.trim() ||
            'Termux rejected the external command. Run the 1-time fix below inside F-Droid Termux.',
        });
        setDrawerVisible(true);
      } else if (evt.exitCode === 0) {
        showToast('Done in Termux');
      } else if (evt.err !== 0 || evt.exitCode > 0) {
        showToast(`Termux exited (${evt.exitCode})`);
      }
    });
    const unsubGh = subscribeGhTunnel({
      onOutput: (line) => {
        setLiveOutput((prev) => (prev ? `${prev}\n${line}` : line).slice(-1600));
      },
      onClosed: (line) => {
        setGhStatus((prev) => ({ ...prev, tunnelRunning: false }));
        setLiveOutput((prev) => (prev ? `${prev}\n[gh] ${line}` : `[gh] ${line}`).slice(-1600));
      },
    });
    const unsubEmbedded = subscribeEmbeddedTermux({
      onBootstrap: (progress) => {
        setBootstrapProgress(progress);
        if (progress.done) {
          getEmbeddedTermuxStatus().then(setEmbeddedStatus).catch(() => {});
        }
      },
    });
    return () => {
      unsubscribe();
      unsubGh();
      unsubEmbedded();
    };
  }, [showToast]);

  const handleStartEmbeddedTunnel = async () => {
    if (!selectedCodespace) {
      showToast('Pick a Codespace first');
      return;
    }
    setConnecting(true);
    setLiveOutput('[gh] Starting bundled libgh.so tunnel…');
    try {
      await startEmbeddedGhTunnel({
        codespaceName: selectedCodespace.name,
        remotePort: 2222,
        localPort: 2222,
        ghToken: settings.githubToken || undefined,
      });
      setGhStatus((prev) => ({ ...prev, tunnelRunning: true }));
      setPaired(true);
      showToast('Built-in gh tunnel started');
      setTermMode('ssh');
      setTermModalVisible(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start gh tunnel.';
      setLiveOutput(`[gh error] ${msg}`);
      showToast(msg);
      setTermMode('web');
      setTermModalVisible(true);
    } finally {
      setConnecting(false);
    }
  };

  const handleStopCodespace = useCallback(
    (cs: Codespace | null) => {
      if (!cs) return;
      Alert.alert(
        `Shut down ${cs.displayName}?`,
        'Stops this Codespace immediately so it stops using your free GitHub hours.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Shut down',
            style: 'destructive',
            onPress: async () => {
              if (!settings.githubToken || cs.isDemo) {
                showToast('No live Codespace token');
                return;
              }
              setStoppingCsName(cs.name);
              try {
                await stopGitHubCodespace(settings.githubToken, cs.name);
                setCodespaces((prev) =>
                  prev.map((item) =>
                    item.name === cs.name ? { ...item, state: 'Shutdown' } : item
                  )
                );
                showToast(`Stopped ${cs.displayName}`);
              } catch (err) {
                showToast(
                  err instanceof Error ? err.message : 'Could not stop Codespace.'
                );
              } finally {
                setStoppingCsName(null);
              }
            },
          },
        ]
      );
    },
    [settings.githubToken, showToast]
  );

  const handleRequestTermuxPermission = async () => {
    const granted = await requestTermuxPermission();
    const updated = await getTermuxBridgeStatus();
    setBridgeStatus(updated);
    showToast(granted ? 'Termux permission granted' : 'Enable permission in App settings');
  };

  const getTermuxKeys = useCallback(
    (override?: { agentId: AgentId; value: string }) => ({
      ghToken: settings.demoMode ? undefined : settings.githubToken,
      anthropicApiKey:
        override?.agentId === 'claude' ? override.value : settings.agentAuth.anthropicApiKey,
      openaiApiKey:
        override?.agentId === 'codex' ? override.value : settings.agentAuth.openaiApiKey,
      geminiApiKey:
        override?.agentId === 'antigravity' ? override.value : settings.voice.geminiApiKey,
    }),
    [
      settings.agentAuth.anthropicApiKey,
      settings.agentAuth.openaiApiKey,
      settings.demoMode,
      settings.githubToken,
      settings.voice.geminiApiKey,
    ]
  );

  const handleBootstrapEmbedded = async () => {
    setConnecting(true);
    setLiveOutput('[Termux] Bootstrapping embedded rootfs…');
    try {
      await bootstrapEmbeddedTermux();
      const updated = await getEmbeddedTermuxStatus();
      setEmbeddedStatus(updated);
      setPaired(true);
      updateSettings({ ...settings, termuxConnected: true });
      setLiveOutput('[Termux] Embedded Termux is ready inside CodeServer.');
      showToast('Embedded Termux ready');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bootstrap failed.';
      setLiveOutput(`[Termux error] ${msg}`);
      showToast(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectTermux = async () => {
    const csName = selectedCodespace?.name || '';
    const isDemo = settings.demoMode || Boolean(selectedCodespace?.isDemo);
    const cmd = buildConnectTermuxCommand(csName, getTermuxKeys(), isDemo);

    // Prefer real embedded Termux running directly inside this app
    if (embeddedStatus.available) {
      setConnecting(true);
      try {
        await bootstrapEmbeddedTermux();
        const updated = await getEmbeddedTermuxStatus();
        setEmbeddedStatus(updated);
        setPaired(true);
        updateSettings({ ...settings, termuxConnected: true });
        setTermPendingCmd(cmd);
        setTermMode('termux');
        setTermModalVisible(true);
        showToast('Opened embedded Termux');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not start embedded Termux.';
        setLiveOutput(`[Termux error] ${msg}`);
        showToast(msg);
      } finally {
        setConnecting(false);
      }
      return;
    }

    setConnecting(true);
    try {
      const result = await dispatchCommandToTermux(cmd, false);
      if (result.dispatched) {
        setPaired(true);
        updateSettings({ ...settings, termuxConnected: true });
        showToast('Sent setup & SSH straight to Termux');
      } else {
        openDrawer('Set up & connect Termux', result);
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleRefreshShellOutput = async () => {
    setShellRunning(true);
    if (embeddedStatus.available && embeddedStatus.bootstrapped) {
      try {
        const res = await runEmbeddedHeadless(buildCapturePaneCommand(), { timeoutMs: 15000 });
        setLiveOutput((res.stdout || res.stderr || `(exit ${res.exitCode})`).trim());
      } catch (err) {
        setLiveOutput(err instanceof Error ? err.message : 'Failed to capture tmux output.');
      } finally {
        setShellRunning(false);
      }
      return;
    }
    const result = await dispatchCommandToTermux(buildCapturePaneCommand(), true);
    if (!result.dispatched) {
      setShellRunning(false);
      showToast('Copied refresh command');
    }
  };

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
        setRepos(DEMO_REPOS);
        showToast('Up to date');
        return;
      }
      if (!activeToken) {
        setError('Connect GitHub to load your repos and Codespaces.');
        return;
      }
      setLoading(true);
      try {
        const [user, list, repoList] = await Promise.all([
          validateGitHubToken(activeToken),
          fetchGitHubCodespaces(activeToken),
          fetchGitHubRepos(activeToken),
        ]);
        setGithubUser(user);
        setCodespaces(list);
        setRepos(repoList);
        showToast(`Synced ${repoList.length} repos`);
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

  const handlePickRepo = async (repo: GitHubRepo) => {
    const existing = codespaces.find(
      (cs) => cs.repository.toLowerCase() === repo.fullName.toLowerCase()
    );
    if (existing) {
      updateSettings({ ...settings, selectedCodespaceName: existing.name });
      showToast(`Selected ${existing.displayName}`);
      goToStep(2);
      return;
    }

    if (settings.demoMode || repo.isDemo) {
      const slug = `${repo.name.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`;
      const demo: Codespace = {
        id: `demo-${Date.now()}`,
        name: slug,
        displayName: repo.name,
        repository: repo.fullName,
        branch: repo.defaultBranch,
        state: 'Available',
        machineName: '4 cores • 16 GB RAM',
        lastUsedAt: 'Just now',
        webUrl: 'https://github.com/codespaces',
        isDemo: true,
      };
      setCodespaces((prev) => [demo, ...prev]);
      setMaxReachedStep((prev) => (prev < 2 ? 2 : prev));
      updateSettings({ ...settings, selectedCodespaceName: demo.name, currentStep: 2 });
      animateStep();
      showToast(`Launched ${repo.name}`);
      return;
    }

    setLaunchingRepoId(repo.id);
    setError(null);
    try {
      const created = await createGitHubCodespace(
        settings.githubToken,
        repo.fullName,
        repo.defaultBranch
      );
      setCodespaces((prev) => [created, ...prev]);
      setMaxReachedStep((prev) => (prev < 2 ? 2 : prev));
      updateSettings({ ...settings, selectedCodespaceName: created.name, currentStep: 2 });
      animateStep();
      showToast(`Created Codespace for ${repo.name}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not launch Codespace.');
    } finally {
      setLaunchingRepoId(null);
    }
  };

  const handleCreateRepo = async (params: {
    name: string;
    description: string;
    isPrivate: boolean;
    startCodespace: boolean;
  }) => {
    if (settings.demoMode) {
      const owner = githubUser || 'you';
      const newRepo: GitHubRepo = {
        id: `demo-repo-${Date.now()}`,
        name: params.name,
        fullName: `${owner}/${params.name}`,
        defaultBranch: 'main',
        description: params.description || null,
        isPrivate: params.isPrivate,
        updatedAt: 'Just now',
        isDemo: true,
      };
      setRepos((prev) => [newRepo, ...prev]);
      if (params.startCodespace) {
        await handlePickRepo(newRepo);
      } else {
        showToast(`Created ${params.name}`);
      }
      return;
    }

    const createdRepo = await createGitHubRepo(settings.githubToken, params.name, {
      description: params.description,
      isPrivate: params.isPrivate,
    });
    setRepos((prev) => [createdRepo, ...prev]);
    if (params.startCodespace) {
      let createdCs: Codespace | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          createdCs = await createGitHubCodespace(
            settings.githubToken,
            createdRepo.fullName,
            createdRepo.defaultBranch
          );
          break;
        } catch (err) {
          lastErr = err;
          if (attempt < 2) {
            await new Promise((resolve) => setTimeout(resolve, 2000));
          }
        }
      }
      if (!createdCs) {
        throw lastErr instanceof Error
          ? lastErr
          : new Error('Repo created, but Codespace failed to start.');
      }
      setCodespaces((prev) => [createdCs!, ...prev]);
      setMaxReachedStep((prev) => (prev < 2 ? 2 : prev));
      updateSettings({ ...settings, selectedCodespaceName: createdCs.name, currentStep: 2 });
      animateStep();
      showToast(`Created ${createdRepo.name} & Codespace`);
    } else {
      showToast(`Created ${createdRepo.name}`);
    }
  };

  const handlePrimaryAction = async () => {
    try {
      await Haptics.selectionAsync();
    } catch {
      // ignore
    }

    const step = settings.currentStep;

    if (step === 1) {
      if (!githubUser) {
        setGhModalVisible(true);
        return;
      }
      if (!selectedCodespace) {
        setCreateRepoVisible(true);
        return;
      }
      if (
        selectedCodespace.state !== 'Available' &&
        !settings.demoMode &&
        !selectedCodespace.isDemo
      ) {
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
      goToStep(3);
      return;
    }

    if (step === 3) {
      const csName = selectedCodespace?.name || '';
      const isDemo = settings.demoMode || Boolean(selectedCodespace?.isDemo);
      const envKeys = getTermuxKeys();
      const cmd = settings.installAllAgents
        ? buildInstallAllAgentsCommand(csName, envKeys, isDemo)
        : buildInstallAndOpenAgentCommand(settings.selectedAgent, csName, envKeys, isDemo);

      if (embeddedStatus.available) {
        setTermPendingCmd(cmd);
        setTermMode('termux');
        setTermModalVisible(true);
        updateSettings({
          ...settings,
          currentStep: 4,
          installedAgents: settings.installAllAgents
            ? { antigravity: true, claude: true, codex: true }
            : { ...settings.installedAgents, [settings.selectedAgent]: true },
        });
        setMaxReachedStep(4);
        animateStep();
        showToast('Running install inside embedded Termux');
        return;
      }

      // Use interactive foreground Termux so users can complete agent sign-in & watch install
      const result = await dispatchCommandToTermux(cmd, false);
      if (!result.dispatched) {
        openDrawer(
          settings.installAllAgents
            ? 'Install all three agents'
            : `Install and open ${AGENT_MAP[settings.selectedAgent].name}`,
          result
        );
        return;
      }
      updateSettings({
        ...settings,
        currentStep: 4,
        installedAgents: settings.installAllAgents
          ? { antigravity: true, claude: true, codex: true }
          : { ...settings.installedAgents, [settings.selectedAgent]: true },
      });
      setMaxReachedStep(4);
      animateStep();
      showToast('Sent install & launch straight to Termux');
      return;
    }

    const clean = prompt.trim();
    if (!clean) {
      showToast('Write a prompt first');
      return;
    }
    const csName = selectedCodespace?.name || '';
    const isDemo = settings.demoMode || Boolean(selectedCodespace?.isDemo);
    const agentId: AgentId = settings.selectedAgent;
    const envKeys = getTermuxKeys();
    const cmd = buildRelayPromptCommand(agentId, clean, csName, envKeys, isDemo);

    if (embeddedStatus.available) {
      setTermPendingCmd(cmd);
      setTermMode('termux');
      setTermModalVisible(true);
      const entry: PromptHistoryItem = {
        id: `${Date.now()}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        agentId,
        prompt: clean,
        command: cmd,
        dispatched: true,
        statusLabel: 'Embedded',
      };
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 30);
        savePromptHistory(next);
        return next;
      });
      setPrompt('');
      showToast('Sent to embedded Termux shell');
      return;
    }

    // Attach Termux so user sees live agent output & can approve edits directly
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
      showToast('Sent to live Termux shell');
    } else {
      showToast('Copied. Paste it into Termux');
      openDrawer(`Send to ${AGENT_MAP[agentId].name}`, result);
    }
  };

  if (!fontsLoaded) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar style="light" />
        <SplashScreen ready={false} onFinish={() => {}} />
      </SafeAreaView>
    );
  }

  const csLabel = selectedCodespace?.displayName || 'Create a repo';
  const ctaLabel =
    settings.currentStep === 1
      ? !githubUser
        ? 'Connect to GitHub'
        : selectedCodespace
        ? `Use ${csLabel}`
        : 'Create a new repo'
      : settings.currentStep === 2
      ? embeddedStatus.available && !embeddedStatus.bootstrapped
        ? 'Start Termux'
        : 'Continue to agents'
      : settings.currentStep === 3
      ? settings.installAllAgents
        ? 'Install all three'
        : `Install & sign in to ${AGENT_MAP[settings.selectedAgent].name}`
      : 'Send to agent';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" />

      <StepHeader
        currentStep={settings.currentStep}
        maxReachedStep={maxReachedStep}
        onSelectStep={goToStep}
        demoMode={settings.demoMode}
        onOpenVoiceSettings={() => setVoiceModalVisible(true)}
        onOpenTerminal={() => {
          setTermMode(embeddedStatus.available ? 'termux' : 'web');
          setTermModalVisible(true);
        }}
      />

      {termuxLive || embeddedStatus.sessionCount > 0 ? (
        <View style={styles.liveBar}>
          <Pressable
            onPress={() => {
              setTermMode('termux');
              setTermModalVisible(true);
            }}
            style={({ pressed }) => [styles.liveBarMain, pressed && { opacity: 0.85 }]}
          >
            <View style={styles.liveDot} />
            <Text style={styles.liveText} numberOfLines={1}>
              Live session{selectedCodespace ? ` · ${selectedCodespace.displayName}` : ''}
            </Text>
            <Text style={styles.liveOpen}>Open →</Text>
          </Pressable>
          {selectedCodespace && selectedCodespace.state === 'Available' ? (
            <Pressable
              onPress={() => handleStopCodespace(selectedCodespace)}
              hitSlop={8}
              accessibilityLabel="Shut down Codespace"
              style={({ pressed }) => [styles.liveStopBtn, pressed && { opacity: 0.78 }]}
            >
              <Ionicons name="power" size={15} color={COLORS.error} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <Animated.View
        style={[
          styles.main,
          { opacity: fadeAnim, transform: [{ translateX: slideAnim }] },
        ]}
      >
        {settings.currentStep === 1 ? (
          <Step1Codespace
            codespaces={codespaces}
            repos={repos}
            selectedName={selectedCodespace?.name || null}
            githubUser={githubUser}
            loading={loading}
            error={error}
            launchingRepoId={launchingRepoId}
            stoppingCsName={stoppingCsName}
            onSelect={(name) => updateSettings({ ...settings, selectedCodespaceName: name })}
            onStopCodespace={handleStopCodespace}
            onOpenConnectGitHub={() => setGhModalVisible(true)}
            onOpenCreateRepo={() => setCreateRepoVisible(true)}
            onPickRepo={handlePickRepo}
            onRefresh={() => handleRefresh()}
          />
        ) : null}

        {settings.currentStep === 2 ? (
          <Step2Termux
            codespace={selectedCodespace}
            githubUser={githubUser}
            demoMode={settings.demoMode}
            ghStatus={ghStatus}
            embeddedStatus={embeddedStatus}
            bootstrapProgress={bootstrapProgress}
            bridgeStatus={bridgeStatus}
            paired={paired}
            connecting={connecting}
            liveOutput={liveOutput}
            onConnectGitHub={() => setGhModalVisible(true)}
            onRequestPermission={handleRequestTermuxPermission}
            onConnectTermux={handleConnectTermux}
            onBootstrapEmbedded={handleBootstrapEmbedded}
            onAutoAdvance={() => goToStep(3)}
            onStartEmbeddedTunnel={handleStartEmbeddedTunnel}
            onOpenBuiltInTerminal={(m) => {
              setTermMode(m);
              setTermModalVisible(true);
            }}
            onCopyToast={showToast}
          />
        ) : null}

        {settings.currentStep === 3 ? (
          <Step3Agent
            codespace={selectedCodespace}
            selectedAgent={settings.selectedAgent}
            installAll={settings.installAllAgents}
            signedIn={settings.agentAuth.signedIn}
            onSelectAgent={(id) =>
              updateSettings({ ...settings, selectedAgent: id, installAllAgents: false })
            }
            onOpenSignIn={(id) => setSignInAgent(id)}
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
            voice={settings.voice}
            liveOutput={liveOutput}
            running={shellRunning}
            onChangePrompt={setPrompt}
            onOpenVoiceSettings={() => setVoiceModalVisible(true)}
            onRefreshOutput={handleRefreshShellOutput}
            onOpenTermux={async () => {
              const csName = selectedCodespace?.name || '';
              const isDemo = settings.demoMode || Boolean(selectedCodespace?.isDemo);
              const cmd = buildAttachSessionCommand(csName, getTermuxKeys(), isDemo);
              if (embeddedStatus.available) {
                setTermPendingCmd(cmd);
                setTermMode('termux');
                setTermModalVisible(true);
                showToast('Opening embedded Termux');
                return;
              }
              const result = await dispatchCommandToTermux(cmd, false);
              if (result.dispatched) {
                showToast('Opening Termux session');
              } else {
                openDrawer('Open Termux session', result);
              }
            }}
            onToast={showToast}
            onInspectHistory={(item) =>
              openDrawer(`${AGENT_MAP[item.agentId].name} prompt`, {
                dispatched: item.dispatched,
                copied: true,
                execId: item.id,
                command: item.command,
                mode: item.dispatched ? 'headless-service' : 'clipboard-fallback',
                message: item.prompt,
              })
            }
          />
        ) : null}
      </Animated.View>

      <Toast message={toastMsg} />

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

      <Pressable
        onPress={() =>
          Linking.openURL('https://github.com/Hello-Mirage/HackdayTIU/issues/new').catch(() => {})
        }
        style={({ pressed }) => [styles.feedbackRow, pressed && { opacity: 0.7 }]}
        accessibilityRole="link"
        accessibilityLabel="Report bug or feedback on GitHub Issues"
      >
        <Ionicons name="bug-outline" size={14} color={COLORS.idle} />
        <Text style={styles.feedbackText}>Report bug or feedback</Text>
      </Pressable>

      <ConnectGitHubModal
        visible={ghModalVisible}
        demoMode={settings.demoMode}
        githubUser={githubUser}
        token={settings.githubToken}
        onClose={() => setGhModalVisible(false)}
        onSaveToken={(token) => {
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
          setRepos(DEMO_REPOS);
          setError(null);
          showToast('Switched to Demo mode');
        }}
        onToast={showToast}
      />

      <CreateRepoModal
        visible={createRepoVisible}
        demoMode={settings.demoMode}
        onClose={() => setCreateRepoVisible(false)}
        onCreateRepo={handleCreateRepo}
      />

      <AgentSignInModal
        visible={Boolean(signInAgent)}
        agentId={signInAgent || settings.selectedAgent}
        auth={settings.agentAuth}
        geminiApiKey={settings.voice.geminiApiKey}
        githubReady={!settings.demoMode && Boolean(githubUser)}
        bridgeStatus={bridgeStatus}
        onRequestPermission={handleRequestTermuxPermission}
        onOpenConnectGitHub={() => setGhModalVisible(true)}
        onClose={() => setSignInAgent(null)}
        onSaveAuth={(agentAuth, geminiKey) => {
          updateSettings({
            ...settings,
            agentAuth,
            voice:
              geminiKey !== undefined
                ? { ...settings.voice, geminiApiKey: geminiKey }
                : settings.voice,
          });
          showToast('Saved sign-in settings');
        }}
        onStartLoginInShell={async (id, apiKeyOverride) => {
          const csName = selectedCodespace?.name || '';
          const isDemo = settings.demoMode || Boolean(selectedCodespace?.isDemo);
          const keys = getTermuxKeys(
            apiKeyOverride !== undefined ? { agentId: id, value: apiKeyOverride } : undefined
          );
          const cmd = buildAgentLoginCommand(id, csName, keys, isDemo);
          if (embeddedStatus.available) {
            setTermPendingCmd(cmd);
            setTermMode('termux');
            setTermModalVisible(true);
            showToast(`Running ${AGENT_MAP[id].binary} sign-in in embedded Termux`);
            return;
          }
          const result = await dispatchCommandToTermux(cmd, false);
          if (result.dispatched) {
            showToast(`Sent ${AGENT_MAP[id].binary} sign-in to Termux`);
          } else {
            openDrawer(`Sign in to ${AGENT_MAP[id].name}`, result);
          }
        }}
      />

      <BuiltInTerminalModal
        visible={termModalVisible}
        initialMode={termMode}
        codespace={selectedCodespace}
        embeddedStatus={embeddedStatus}
        ghToken={settings.demoMode ? undefined : settings.githubToken}
        pendingCommand={termPendingCmd}
        onClearPendingCommand={() => setTermPendingCmd(null)}
        onSessionStateChange={setTermuxLive}
        onClose={() => setTermModalVisible(false)}
        onToast={showToast}
      />

      <VoiceSettingsModal
        visible={voiceModalVisible}
        voice={settings.voice}
        onChange={(voice) => updateSettings({ ...settings, voice })}
        onClose={() => setVoiceModalVisible(false)}
        onToast={showToast}
      />

      <PayloadDrawer
        visible={drawerVisible}
        title={drawerTitle}
        result={drawerResult}
        onClose={() => setDrawerVisible(false)}
        onCopied={(msg) => showToast(msg || 'Copied. Paste it into Termux')}
      />

      {!splashDone ? (
        <SplashScreen ready onFinish={() => setSplashDone(true)} />
      ) : null}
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
    paddingBottom: 6,
  },
  liveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 22,
    marginTop: 12,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 7,
    borderRadius: RADIUS.chip,
    backgroundColor: 'rgba(134, 217, 164, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(134, 217, 164, 0.35)',
  },
  liveBarMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 3,
  },
  liveStopBtn: {
    width: 30,
    height: 30,
    borderRadius: 99,
    backgroundColor: 'rgba(248, 113, 113, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: COLORS.ok,
  },
  liveText: {
    flex: 1,
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 13.5,
  },
  liveOpen: {
    color: COLORS.ok,
    fontFamily: FONTS.bodySemi,
    fontSize: 13,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
    paddingBottom: 14,
  },
  feedbackText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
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
