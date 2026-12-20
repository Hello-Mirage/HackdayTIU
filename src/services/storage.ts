import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppSettings, PromptHistoryItem } from '../types';

const SETTINGS_KEY = '@codeserver/wizard_settings_v2';
const HISTORY_KEY = '@codeserver/prompt_history_v2';

export const DEFAULT_SETTINGS: AppSettings = {
  githubToken: '',
  demoMode: true,
  selectedCodespaceName: 'urban-space-hackday-9x7q',
  termuxConnected: false,
  selectedAgent: 'antigravity',
  installAllAgents: false,
  installedAgents: {
    antigravity: false,
    claude: false,
    codex: false,
  },
  currentStep: 1,
  voice: {
    engine: 'gemini',
    whisperVariant: 'multilingual',
    geminiApiKey: '',
    geminiTtsEnabled: false,
    geminiTtsModel: 'gemini-3.8-flash-tts',
    geminiTtsVoice: 'Kore',
  },
  agentAuth: {
    anthropicApiKey: '',
    openaiApiKey: '',
    signedIn: {
      antigravity: false,
      claude: false,
      codex: false,
    },
  },
};

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      installedAgents: {
        ...DEFAULT_SETTINGS.installedAgents,
        ...(parsed.installedAgents || {}),
      },
      voice: {
        ...DEFAULT_SETTINGS.voice,
        ...(parsed.voice || {}),
      },
      agentAuth: {
        ...DEFAULT_SETTINGS.agentAuth,
        ...(parsed.agentAuth || {}),
        signedIn: {
          ...DEFAULT_SETTINGS.agentAuth.signedIn,
          ...(parsed.agentAuth?.signedIn || {}),
        },
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore restricted environments
  }
}

export async function loadPromptHistory(): Promise<PromptHistoryItem[]> {
  try {
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as PromptHistoryItem[];
  } catch {
    return [];
  }
}

export async function savePromptHistory(items: PromptHistoryItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignore
  }
}
