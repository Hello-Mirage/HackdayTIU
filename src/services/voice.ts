import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, DownloadTask, EncodingType, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { GeminiTtsModel, GeminiTtsVoice, WhisperVariant } from '../types';

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
export const GEMINI_KEY_URL = 'https://aistudio.google.com/apikey';

export const GEMINI_TTS_MODELS: Array<{
  id: GeminiTtsModel;
  label: string;
  hint: string;
}> = [
  {
    id: 'gemini-3.8-flash-tts',
    label: 'gemini-3.8-flash-tts',
    hint: 'Latest flagship • richest expression',
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    label: 'gemini-3.8-flash-lite-tts',
    hint: 'Lower latency • lighter footprint',
  },
];

export const GEMINI_TTS_VOICES: GeminiTtsVoice[] = [
  'Kore',
  'Puck',
  'Zephyr',
  'Charon',
  'Aoede',
  'Fenrir',
];

export const WHISPER_MODELS: Record<
  WhisperVariant,
  { filename: string; label: string; sizeLabel: string; url: string }
> = {
  multilingual: {
    filename: 'ggml-small.bin',
    label: 'Whisper Small (Multilingual)',
    sizeLabel: '~466 MB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
  },
  english: {
    filename: 'ggml-small.en.bin',
    label: 'Whisper Small (English)',
    sizeLabel: '~466 MB',
    url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin',
  },
};

export interface WhisperModelStatus {
  exists: boolean;
  sizeBytes: number;
  uri: string;
}

function getWhisperDir(): Directory {
  return new Directory(Paths.document, 'models');
}

export function getWhisperFile(variant: WhisperVariant): File {
  return new File(getWhisperDir(), WHISPER_MODELS[variant].filename);
}

export function getWhisperModelStatus(variant: WhisperVariant): WhisperModelStatus {
  if (Platform.OS === 'web') {
    return { exists: false, sizeBytes: 0, uri: '' };
  }
  try {
    const file = getWhisperFile(variant);
    const info = file.info();
    return {
      exists: Boolean(file.exists && (info.size ?? 0) > 1_000_000),
      sizeBytes: info.size ?? 0,
      uri: file.uri,
    };
  } catch {
    return { exists: false, sizeBytes: 0, uri: '' };
  }
}

let activeDownloadTask: DownloadTask | null = null;

export function cancelWhisperDownload(): void {
  try {
    activeDownloadTask?.cancel();
  } catch {
    // ignore
  }
  activeDownloadTask = null;
}

export async function downloadWhisperModel(
  variant: WhisperVariant,
  onProgress: (ratio: number, writtenBytes: number, totalBytes: number) => void
): Promise<File> {
  if (Platform.OS === 'web') {
    throw new Error('Model downloads work on Android/iOS devices, not Web preview.');
  }
  const dir = getWhisperDir();
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  const dest = getWhisperFile(variant);
  if (dest.exists) {
    dest.delete();
  }
  const spec = WHISPER_MODELS[variant];

  const task = new DownloadTask(spec.url, dest, {
    onProgress: ({ bytesWritten, totalBytes }) => {
      const ratio = totalBytes > 0 ? Math.min(1, bytesWritten / totalBytes) : 0;
      onProgress(ratio, bytesWritten, totalBytes);
    },
  });
  activeDownloadTask = task;

  try {
    const downloaded = await task.downloadAsync();
    if (!downloaded) {
      throw new Error('Download paused or cancelled.');
    }
    return downloaded;
  } finally {
    if (activeDownloadTask === task) {
      activeDownloadTask = null;
    }
  }
}

export function deleteWhisperModel(variant: WhisperVariant): void {
  if (Platform.OS === 'web') return;
  try {
    const file = getWhisperFile(variant);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // ignore
  }
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1000) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

/**
 * Transcribes a recorded audio clip using the Gemini API multimodal endpoint.
 */
export async function transcribeWithGemini(
  apiKey: string,
  audioUri: string
): Promise<string> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Add your Gemini API key in Voice settings first.');
  }

  const audioFile = new File(audioUri);
  const base64Audio = await audioFile.base64();
  const mimeType = audioUri.toLowerCase().endsWith('.wav') ? 'audio/wav' : 'audio/mp4';

  const res = await fetch(`${GEMINI_API_BASE}/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            {
              text: 'Transcribe the spoken audio faithfully as plain text. Return only the transcript with no quotes or commentary.',
            },
            {
              inlineData: {
                mimeType,
                data: base64Audio,
              },
            },
          ],
        },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini STT ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const transcript = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!transcript) {
    throw new Error('No speech detected in the recording.');
  }
  return transcript;
}

let activePlayer: AudioPlayer | null = null;

/**
 * Synthesizes speech using the latest Gemini TTS model (`gemini-3.8-flash-tts`
 * or `gemini-3.8-flash-lite-tts`), writes the returned WAV container to cache,
 * and plays it immediately via `expo-audio`.
 */
export async function speakWithGeminiTts(options: {
  apiKey: string;
  text: string;
  model: GeminiTtsModel;
  voice: GeminiTtsVoice;
}): Promise<void> {
  const key = options.apiKey.trim();
  if (!key) {
    throw new Error('Add your Gemini API key in Voice settings first.');
  }
  const transcript = options.text.trim();
  if (!transcript) {
    throw new Error('Nothing to speak yet.');
  }

  // Note: Gemini 3.8 TTS parses text literally as the spoken transcript.
  const res = await fetch(
    `${GEMINI_API_BASE}/${options.model}:generateContent?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: transcript }],
          },
        ],
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: options.voice,
              },
            },
          },
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini TTS ${res.status}: ${errText.slice(0, 140)}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };
  const base64Wav = data.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Wav) {
    throw new Error('Gemini TTS returned no audio payload.');
  }

  await setAudioModeAsync({
    allowsRecording: false,
    playsInSilentMode: true,
  });

  if (activePlayer) {
    try {
      activePlayer.remove();
    } catch {
      // ignore
    }
    activePlayer = null;
  }

  if (Platform.OS === 'web') {
    const player = createAudioPlayer(`data:audio/wav;base64,${base64Wav}`);
    activePlayer = player;
    player.play();
    return;
  }

  const outFile = new File(Paths.cache, `codeserver-tts-${Date.now()}.wav`);
  outFile.create({ overwrite: true });
  outFile.write(base64Wav, { encoding: EncodingType.Base64 });

  const player = createAudioPlayer(outFile.uri);
  activePlayer = player;
  player.play();
}
