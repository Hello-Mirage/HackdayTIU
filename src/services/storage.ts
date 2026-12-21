import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { AppSettings, PromptHistoryItem } from '../types';

const SETTINGS_KEY = '@codeserver/wizard_settings_v2';
const HISTORY_KEY = '@codeserver/prompt_history_v2';

// Hardware-backed Keystore / Keychain keys (never stored in plain AsyncStorage)
const SECURE_KEYS = {
  githubToken: 'codeserver.github_token',
  geminiApiKey: 'codeserver.gemini_api_key',
  anthropicApiKey: 'codeserver.anthropic_api_key',
  openaiApiKey: 'codeserver.openai_api_key',
} as const;

const canUseSecureStore = Platform.OS === 'android' || Platform.OS === 'ios';

async function readSecret(key: string): Promise<string> {
  if (!canUseSecureStore) return '';
  try {
    return (await SecureStore.getItemAsync(key)) || '';
  } catch {
    return '';
  }
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (!canUseSecureStore) return;
  try {
    const clean = value.trim();
    if (clean) {
      await SecureStore.setItemAsync(key, clean, {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
    } else {
      await SecureStore.deleteItemAsync(key);
    }
  } catch {
    // ignore restricted environments
  }
}

export const DEFAULT_SETTINGS: AppSettings = {
  githubToken: '',
  demoMode: false,
  selectedCodespaceName: '',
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

function stripSecrets(settings: AppSettings): AppSettings {
  return {
    ...settings,
    githubToken: '',
    voice: {
      ...settings.voice,
      geminiApiKey: '',
    },
    agentAuth: {
      ...settings.agentAuth,
      anthropicApiKey: '',
      openaiApiKey: '',
    },
  };
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const [raw, ghToken, geminiKey, anthropicKey, openaiKey] = await Promise.all([
      AsyncStorage.getItem(SETTINGS_KEY),
      readSecret(SECURE_KEYS.githubToken),
      readSecret(SECURE_KEYS.geminiApiKey),
      readSecret(SECURE_KEYS.anthropicApiKey),
      readSecret(SECURE_KEYS.openaiApiKey),
    ]);

    const parsed = raw ? (JSON.parse(raw) as Partial<AppSettings>) : {};

    // One-time migration: move any legacy plaintext secrets out of AsyncStorage into SecureStore
    const legacyGh = parsed.githubToken?.trim() || '';
    const legacyGemini = parsed.voice?.geminiApiKey?.trim() || '';
    const legacyAnthropic = parsed.agentAuth?.anthropicApiKey?.trim() || '';
    const legacyOpenai = parsed.agentAuth?.openaiApiKey?.trim() || '';
    const hadLegacyPlaintext = Boolean(
      legacyGh || legacyGemini || legacyAnthropic || legacyOpenai
    );

    const finalGh = ghToken || legacyGh;
    const finalGemini = geminiKey || legacyGemini;
    const finalAnthropic = anthropicKey || legacyAnthropic;
    const finalOpenai = openaiKey || legacyOpenai;

    if (hadLegacyPlaintext && canUseSecureStore) {
      await Promise.all([
        !ghToken && legacyGh ? writeSecret(SECURE_KEYS.githubToken, legacyGh) : Promise.resolve(),
        !geminiKey && legacyGemini
          ? writeSecret(SECURE_KEYS.geminiApiKey, legacyGemini)
          : Promise.resolve(),
        !anthropicKey && legacyAnthropic
          ? writeSecret(SECURE_KEYS.anthropicApiKey, legacyAnthropic)
          : Promise.resolve(),
        !openaiKey && legacyOpenai
          ? writeSecret(SECURE_KEYS.openaiApiKey, legacyOpenai)
          : Promise.resolve(),
      ]);
    }

    const merged: AppSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed,
      githubToken: finalGh,
      installedAgents: {
        ...DEFAULT_SETTINGS.installedAgents,
        ...(parsed.installedAgents || {}),
      },
      voice: {
        ...DEFAULT_SETTINGS.voice,
        ...(parsed.voice || {}),
        geminiApiKey: finalGemini,
      },
      agentAuth: {
        ...DEFAULT_SETTINGS.agentAuth,
        ...(parsed.agentAuth || {}),
        anthropicApiKey: finalAnthropic,
        openaiApiKey: finalOpenai,
        signedIn: {
          ...DEFAULT_SETTINGS.agentAuth.signedIn,
          ...(parsed.agentAuth?.signedIn || {}),
        },
      },
    };

    if (hadLegacyPlaintext) {
      // Scrub plaintext secrets from AsyncStorage immediately
      await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(stripSecrets(merged)));
    }

    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await Promise.all([
      AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(stripSecrets(settings))),
      writeSecret(SECURE_KEYS.githubToken, settings.githubToken),
      writeSecret(SECURE_KEYS.geminiApiKey, settings.voice.geminiApiKey),
      writeSecret(SECURE_KEYS.anthropicApiKey, settings.agentAuth.anthropicApiKey),
      writeSecret(SECURE_KEYS.openaiApiKey, settings.agentAuth.openaiApiKey),
    ]);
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
