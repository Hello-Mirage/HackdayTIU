import { Ionicons } from '@expo/vector-icons';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AGENT_MAP, QUICK_PROMPTS } from '../data/catalog';
import {
  getWhisperModelStatus,
  speakWithGeminiTts,
  transcribeWithGemini,
} from '../services/voice';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { AgentId, Codespace, PromptHistoryItem, VoiceSettings } from '../types';

interface Step4PromptProps {
  codespace: Codespace | null;
  selectedAgent: AgentId;
  installAll: boolean;
  prompt: string;
  history: PromptHistoryItem[];
  voice: VoiceSettings;
  liveOutput: string;
  running: boolean;
  onChangePrompt: (text: string) => void;
  onInspectHistory: (item: PromptHistoryItem) => void;
  onOpenVoiceSettings: () => void;
  onRefreshOutput: () => void;
  onOpenTermux: () => void;
  onToast: (msg: string) => void;
}

export function Step4Prompt({
  codespace,
  selectedAgent,
  installAll,
  prompt,
  history,
  voice,
  liveOutput,
  running,
  onChangePrompt,
  onInspectHistory,
  onOpenVoiceSettings,
  onRefreshOutput,
  onOpenTermux,
  onToast,
}: Step4PromptProps) {
  const [focused, setFocused] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const csName = codespace?.displayName || 'HackdayTIU';
  const agentName = installAll ? 'your agents' : AGENT_MAP[selectedAgent].name;

  const handleMicPress = async () => {
    if (recording) {
      setRecording(false);
      setTranscribing(true);
      try {
        await recorder.stop();
        const uri = recorder.uri;
        if (!uri) {
          onToast('No recording captured');
          return;
        }
        if (voice.engine === 'whisper') {
          const model = getWhisperModelStatus(voice.whisperVariant);
          if (!model.exists) {
            onToast('Download Whisper Small in Voice settings');
            onOpenVoiceSettings();
            return;
          }
          onToast('Whisper Small saved on device (run via Termux whisper.cpp)');
          return;
        }
        const text = await transcribeWithGemini(voice.geminiApiKey, uri);
        onChangePrompt(prompt.trim() ? `${prompt.trim()} ${text}` : text);
        onToast('Transcribed with Gemini');
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Voice transcription failed');
      } finally {
        setTranscribing(false);
      }
      return;
    }

    if (voice.engine === 'gemini' && !voice.geminiApiKey.trim()) {
      onToast('Add your Gemini API key first');
      onOpenVoiceSettings();
      return;
    }
    if (voice.engine === 'whisper' && !getWhisperModelStatus(voice.whisperVariant).exists) {
      onToast('Download Whisper Small first');
      onOpenVoiceSettings();
      return;
    }

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        onToast('Microphone permission denied');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not start recording');
    }
  };

  const handleSpeak = async () => {
    const text = prompt.trim();
    if (!text) {
      onToast('Write a prompt first');
      return;
    }
    if (!voice.geminiApiKey.trim()) {
      onToast('Add your Gemini API key for TTS');
      onOpenVoiceSettings();
      return;
    }
    setSpeaking(true);
    try {
      await speakWithGeminiTts({
        apiKey: voice.geminiApiKey,
        model: voice.geminiTtsModel,
        voice: voice.geminiTtsVoice,
        text,
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gemini TTS failed');
    } finally {
      setSpeaking(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.count}>Step 4 of 4</Text>
        <Text style={styles.h1}>Tell it what to build</Text>
        <Text style={styles.lead}>
          Your first prompt goes straight to <Text style={styles.bold}>{agentName}</Text> in{' '}
          <Text style={styles.bold}>{csName}</Text>.
        </Text>

        <View style={[styles.box, focused && styles.boxFocused]}>
          <TextInput
            value={prompt}
            onChangeText={onChangePrompt}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Describe the task, speak it, or pick an idea below"
            placeholderTextColor={COLORS.idle}
            multiline
            textAlignVertical="top"
            style={styles.textarea}
          />

          <View style={styles.toolbar}>
            <Pressable
              onPress={onOpenVoiceSettings}
              style={({ pressed }) => [styles.enginePill, pressed && { opacity: 0.78 }]}
            >
              <Text style={styles.engineText}>
                {voice.engine === 'whisper' ? 'Whisper Small' : `Gemini · ${voice.geminiTtsVoice}`}
              </Text>
            </Pressable>

            <View style={styles.toolBtns}>
              {voice.geminiTtsEnabled ? (
                <Pressable
                  onPress={handleSpeak}
                  disabled={speaking}
                  accessibilityLabel="Read prompt with Gemini TTS"
                  style={({ pressed }) => [styles.toolBtn, pressed && { opacity: 0.8 }]}
                >
                  {speaking ? (
                    <ActivityIndicator size="small" color={COLORS.accent} />
                  ) : (
                    <Ionicons name="volume-high-outline" size={18} color={COLORS.muted} />
                  )}
                </Pressable>
              ) : null}

              <Pressable
                onPress={handleMicPress}
                disabled={transcribing}
                accessibilityLabel={recording ? 'Stop recording' : 'Voice input'}
                style={({ pressed }) => [
                  styles.micBtn,
                  recording && styles.micBtnRecording,
                  pressed && { opacity: 0.85 },
                ]}
              >
                {transcribing ? (
                  <ActivityIndicator size="small" color={COLORS.accentInk} />
                ) : (
                  <Ionicons
                    name={recording ? 'stop' : 'mic'}
                    size={17}
                    color={recording ? COLORS.text : COLORS.accentInk}
                  />
                )}
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.sug}>
          {QUICK_PROMPTS.map((idea) => (
            <Pressable
              key={idea}
              onPress={() => onChangePrompt(idea)}
              style={({ pressed }) => [styles.sugBtn, pressed && { opacity: 0.78 }]}
            >
              <Text style={styles.sugText}>{idea}</Text>
            </Pressable>
          ))}
        </View>

        {liveOutput || running ? (
          <View style={styles.liveCard}>
            <View style={styles.liveHead}>
              <View style={styles.liveTitleRow}>
                <View style={[styles.liveDot, running && { backgroundColor: COLORS.accent }]} />
                <Text style={styles.liveTitle}>
                  {running ? 'Running in Termux…' : 'Live shell output'}
                </Text>
              </View>
              <View style={styles.liveActions}>
                <Pressable onPress={onRefreshOutput} style={styles.liveMiniBtn}>
                  <Ionicons name="refresh" size={14} color={COLORS.muted} />
                </Pressable>
                <Pressable onPress={onOpenTermux} style={styles.liveMiniBtn}>
                  <Ionicons name="open-outline" size={14} color={COLORS.muted} />
                </Pressable>
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <Text style={styles.liveText} selectable>
                {liveOutput || 'Waiting for stdout from Termux…'}
              </Text>
            </ScrollView>
          </View>
        ) : null}

        {history.length > 0 ? (
          <View style={styles.historyWrap}>
            {history.slice(0, 3).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => onInspectHistory(item)}
                style={({ pressed }) => [styles.historyRow, pressed && { opacity: 0.8 }]}
              >
                <View style={styles.historyDot} />
                <Text style={styles.historyPrompt} numberOfLines={1}>
                  {item.prompt}
                </Text>
                <Text style={styles.historyTime}>{item.timestamp}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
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
  box: {
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    padding: 14,
    gap: 10,
    marginBottom: 12,
  },
  boxFocused: {
    borderColor: COLORS.accent,
  },
  textarea: {
    minHeight: 124,
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  enginePill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  engineText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  toolBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toolBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnRecording: {
    backgroundColor: '#c94a42',
  },
  sug: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sugBtn: {
    backgroundColor: COLORS.panel,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sugText: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
  },
  liveCard: {
    marginTop: 18,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    padding: 13,
    gap: 8,
  },
  liveHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  liveTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.ok,
  },
  liveTitle: {
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
  },
  liveActions: {
    flexDirection: 'row',
    gap: 6,
  },
  liveMiniBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveText: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    lineHeight: 17,
  },
  historyWrap: {
    marginTop: 22,
    gap: 8,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.panel,
    borderRadius: RADIUS.chip,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  historyDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.ok,
  },
  historyPrompt: {
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 14,
    flex: 1,
  },
  historyTime: {
    color: COLORS.idle,
    fontFamily: FONTS.mono,
    fontSize: 11.5,
  },
});
