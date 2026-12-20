import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  GEMINI_KEY_URL,
  GEMINI_TTS_MODELS,
  GEMINI_TTS_VOICES,
  WHISPER_MODELS,
  cancelWhisperDownload,
  deleteWhisperModel,
  downloadWhisperModel,
  formatBytes,
  getWhisperModelStatus,
  speakWithGeminiTts,
  type WhisperModelStatus,
} from '../services/voice';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { VoiceSettings, WhisperVariant } from '../types';

interface VoiceSettingsModalProps {
  visible: boolean;
  voice: VoiceSettings;
  onChange: (next: VoiceSettings) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function VoiceSettingsModal({
  visible,
  voice,
  onChange,
  onClose,
  onToast,
}: VoiceSettingsModalProps) {
  const [whisperStatus, setWhisperStatus] = useState<WhisperModelStatus>({
    exists: false,
    sizeBytes: 0,
    uri: '',
  });
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [writtenBytes, setWrittenBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [testingTts, setTestingTts] = useState(false);

  const refreshModelStatus = (variant: WhisperVariant = voice.whisperVariant) => {
    setWhisperStatus(getWhisperModelStatus(variant));
  };

  useEffect(() => {
    if (visible) {
      setError(null);
      refreshModelStatus(voice.whisperVariant);
    }
  }, [visible, voice.whisperVariant]);

  const handleDownload = async () => {
    setError(null);
    setDownloading(true);
    setProgress(0);
    setWrittenBytes(0);
    setTotalBytes(0);
    try {
      await downloadWhisperModel(voice.whisperVariant, (ratio, written, total) => {
        setProgress(ratio);
        setWrittenBytes(written);
        setTotalBytes(total);
      });
      refreshModelStatus(voice.whisperVariant);
      onToast(`${WHISPER_MODELS[voice.whisperVariant].filename} ready`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCancel = () => {
    cancelWhisperDownload();
    setDownloading(false);
    onToast('Download cancelled');
  };

  const handleDelete = () => {
    deleteWhisperModel(voice.whisperVariant);
    refreshModelStatus(voice.whisperVariant);
    onToast('Model removed');
  };

  const handleTestTts = async () => {
    setError(null);
    setTestingTts(true);
    try {
      await speakWithGeminiTts({
        apiKey: voice.geminiApiKey,
        model: voice.geminiTtsModel,
        voice: voice.geminiTtsVoice,
        text: 'CodeServer voice is ready. Tell me what you want to build.',
      });
      onToast(`Playing ${voice.geminiTtsVoice}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini TTS failed.');
    } finally {
      setTestingTts(false);
    }
  };

  const modelSpec = WHISPER_MODELS[voice.whisperVariant];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.head}>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={styles.kicker}>Voice & speech</Text>
              <Text style={styles.title}>Voice input settings</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={COLORS.muted} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.body}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Engine Switcher */}
            <View style={styles.seg}>
              <Pressable
                onPress={() => onChange({ ...voice, engine: 'whisper' })}
                style={[styles.segBtn, voice.engine === 'whisper' && styles.segOn]}
              >
                <Text style={[styles.segText, voice.engine === 'whisper' && styles.segTextOn]}>
                  Whisper Small
                </Text>
              </Pressable>
              <Pressable
                onPress={() => onChange({ ...voice, engine: 'gemini' })}
                style={[styles.segBtn, voice.engine === 'gemini' && styles.segOn]}
              >
                <Text style={[styles.segText, voice.engine === 'gemini' && styles.segTextOn]}>
                  Gemini API
                </Text>
              </Pressable>
            </View>

            {voice.engine === 'whisper' ? (
              <View style={styles.section}>
                <Text style={styles.desc}>
                  Download the official <Text style={styles.bold}>whisper.cpp</Text> Small model
                  for offline on-device transcription. No API key needed.
                </Text>

                <View style={styles.variantRow}>
                  {(['multilingual', 'english'] as WhisperVariant[]).map((v) => {
                    const active = voice.whisperVariant === v;
                    return (
                      <Pressable
                        key={v}
                        disabled={downloading}
                        onPress={() => onChange({ ...voice, whisperVariant: v })}
                        style={[styles.variantCard, active && styles.variantOn]}
                      >
                        <Text style={[styles.variantTitle, active && styles.variantTitleOn]}>
                          {v === 'multilingual' ? 'Multilingual' : 'English only'}
                        </Text>
                        <Text style={styles.variantSub}>
                          {WHISPER_MODELS[v].filename} · {WHISPER_MODELS[v].sizeLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.modelCard}>
                  <View style={styles.modelHead}>
                    <View
                      style={[
                        styles.statusDot,
                        whisperStatus.exists && { backgroundColor: COLORS.ok },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modelName}>{modelSpec.label}</Text>
                      <Text style={styles.modelMeta}>
                        {whisperStatus.exists
                          ? `Downloaded · ${formatBytes(whisperStatus.sizeBytes)}`
                          : downloading
                          ? `Downloading ${Math.round(progress * 100)}% (${formatBytes(
                              writtenBytes
                            )}${totalBytes > 0 ? ` / ${formatBytes(totalBytes)}` : ''})`
                          : `Not downloaded · ${modelSpec.sizeLabel}`}
                      </Text>
                    </View>
                  </View>

                  {downloading ? (
                    <View style={styles.progressTrack}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.max(3, Math.round(progress * 100))}%` },
                        ]}
                      />
                    </View>
                  ) : null}

                  <View style={styles.modelActions}>
                    {downloading ? (
                      <Pressable onPress={handleCancel} style={styles.secBtn}>
                        <Text style={styles.secText}>Cancel</Text>
                      </Pressable>
                    ) : whisperStatus.exists ? (
                      <Pressable onPress={handleDelete} style={styles.secBtn}>
                        <Text style={[styles.secText, { color: COLORS.error }]}>Delete model</Text>
                      </Pressable>
                    ) : (
                      <Pressable onPress={handleDownload} style={styles.priBtn}>
                        <Ionicons name="download-outline" size={18} color={COLORS.accentInk} />
                        <Text style={styles.priText}>Download ({modelSpec.sizeLabel})</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              </View>
            ) : null}

            {/* Gemini API & Latest TTS Section */}
            <View style={styles.section}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Gemini API key</Text>
                <Pressable onPress={() => Linking.openURL(GEMINI_KEY_URL)}>
                  <Text style={styles.link}>Get key ↗</Text>
                </Pressable>
              </View>
              <TextInput
                value={voice.geminiApiKey}
                onChangeText={(geminiApiKey) => onChange({ ...voice, geminiApiKey })}
                placeholder="AIza..."
                placeholderTextColor={COLORS.idle}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.hint}>
                Stored locally on your phone. Used for Gemini voice transcription and the latest
                Gemini 3.8 TTS.
              </Text>

              <View style={styles.toggleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.toggleTitle}>Gemini TTS read-back</Text>
                  <Text style={styles.toggleSub}>Speak prompts & status with Gemini 3.8 TTS</Text>
                </View>
                <Switch
                  value={voice.geminiTtsEnabled}
                  onValueChange={(geminiTtsEnabled) => onChange({ ...voice, geminiTtsEnabled })}
                  trackColor={{ false: COLORS.raise, true: COLORS.tagBorder }}
                  thumbColor={voice.geminiTtsEnabled ? COLORS.accent : COLORS.muted}
                />
              </View>

              <Text style={styles.label}>TTS model</Text>
              <View style={styles.modelList}>
                {GEMINI_TTS_MODELS.map((m) => {
                  const active = voice.geminiTtsModel === m.id;
                  return (
                    <Pressable
                      key={m.id}
                      onPress={() => onChange({ ...voice, geminiTtsModel: m.id })}
                      style={[styles.ttsOpt, active && styles.ttsOptOn]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.ttsName}>{m.label}</Text>
                        <Text style={styles.ttsHint}>{m.hint}</Text>
                      </View>
                      <View style={[styles.radio, active && styles.radioOn]}>
                        {active ? <View style={styles.radioDot} /> : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Voice</Text>
              <View style={styles.voicePills}>
                {GEMINI_TTS_VOICES.map((v) => {
                  const active = voice.geminiTtsVoice === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => onChange({ ...voice, geminiTtsVoice: v })}
                      style={[styles.voicePill, active && styles.voicePillOn]}
                    >
                      <Text style={[styles.voiceText, active && styles.voiceTextOn]}>{v}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                onPress={handleTestTts}
                disabled={testingTts}
                style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.85 }]}
              >
                {testingTts ? (
                  <ActivityIndicator size="small" color={COLORS.accent} />
                ) : (
                  <>
                    <Ionicons name="volume-high-outline" size={17} color={COLORS.text} />
                    <Text style={styles.secText}>Test Gemini TTS</Text>
                  </>
                )}
              </Pressable>
            </View>

            {error ? <Text style={styles.errText}>{error}</Text> : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 24, 25, 0.8)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    backgroundColor: COLORS.panel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderColor: COLORS.line,
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 99,
    backgroundColor: COLORS.line,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  kicker: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  title: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 22,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: 16,
    paddingBottom: 12,
  },
  seg: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.chip,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.copy,
    alignItems: 'center',
  },
  segOn: {
    backgroundColor: COLORS.raise,
  },
  segText: {
    color: COLORS.idle,
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
  segTextOn: {
    color: COLORS.text,
  },
  section: {
    gap: 10,
  },
  desc: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 20,
  },
  bold: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
  },
  variantRow: {
    flexDirection: 'row',
    gap: 8,
  },
  variantCard: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: RADIUS.chip,
    padding: 12,
    gap: 3,
  },
  variantOn: {
    borderColor: COLORS.accent,
  },
  variantTitle: {
    color: COLORS.muted,
    fontFamily: FONTS.bodySemi,
    fontSize: 14,
  },
  variantTitleOn: {
    color: COLORS.text,
  },
  variantSub: {
    color: COLORS.idle,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
  },
  modelCard: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.card,
    padding: 14,
    gap: 12,
  },
  modelHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
    backgroundColor: COLORS.idle,
  },
  modelName: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 15,
  },
  modelMeta: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12.5,
  },
  progressTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: COLORS.raise,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  modelActions: {
    flexDirection: 'row',
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    marginTop: 2,
  },
  link: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  input: {
    height: 46,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
    borderRadius: RADIUS.chip,
    color: COLORS.text,
    fontFamily: FONTS.body,
    fontSize: 14.5,
    paddingHorizontal: 14,
  },
  hint: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12.5,
    lineHeight: 18,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  toggleTitle: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 15,
  },
  toggleSub: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
  modelList: {
    gap: 8,
  },
  ttsOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.bg,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: RADIUS.chip,
    padding: 12,
  },
  ttsOptOn: {
    borderColor: COLORS.accent,
  },
  ttsName: {
    color: COLORS.text,
    fontFamily: FONTS.mono,
    fontSize: 12.5,
  },
  ttsHint: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 12,
    marginTop: 2,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: {
    borderColor: COLORS.accent,
  },
  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  voicePills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  voicePill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.line,
  },
  voicePillOn: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.raise,
  },
  voiceText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  voiceTextOn: {
    color: COLORS.accent,
  },
  priBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.accent,
  },
  priText: {
    color: COLORS.accentInk,
    fontFamily: FONTS.headBold,
    fontSize: 15,
  },
  secBtn: {
    flex: 1,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADIUS.chip,
    backgroundColor: COLORS.raise,
  },
  secText: {
    color: COLORS.text,
    fontFamily: FONTS.bodySemi,
    fontSize: 14.5,
  },
  errText: {
    color: COLORS.error,
    fontFamily: FONTS.body,
    fontSize: 13,
  },
});
