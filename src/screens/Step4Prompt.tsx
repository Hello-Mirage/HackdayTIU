import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AGENTS, AGENT_MAP, QUICK_PROMPTS } from '../data/catalog';
import { COLORS, GRADIENTS, MONO, RADIUS } from '../theme/tokens';
import { AgentId, Codespace, FlowStep, PromptHistoryItem } from '../types';

interface Step4PromptProps {
  codespace: Codespace | null;
  selectedAgent: AgentId;
  history: PromptHistoryItem[];
  onChangeAgent: (id: AgentId) => void;
  onSendPrompt: (prompt: string) => void;
  onJumpStep: (step: FlowStep) => void;
  onInspectHistory: (item: PromptHistoryItem) => void;
}

export function Step4Prompt({
  codespace,
  selectedAgent,
  history,
  onChangeAgent,
  onSendPrompt,
  onJumpStep,
  onInspectHistory,
}: Step4PromptProps) {
  const [prompt, setPrompt] = useState('');
  const activeAgent = AGENT_MAP[selectedAgent];

  const handleSend = () => {
    const clean = prompt.trim();
    if (!clean) return;
    onSendPrompt(clean);
    setPrompt('');
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Minimal live pipeline pill */}
        <Pressable onPress={() => onJumpStep(2)} style={styles.pipelinePill}>
          <View style={styles.liveDot} />
          <Text style={styles.pipelineText} numberOfLines={1}>
            {codespace?.displayName || 'Codespace'}
          </Text>
          <Ionicons name="arrow-forward" size={11} color={COLORS.textMuted} />
          <Text style={styles.pipelineText}>Termux</Text>
          <Ionicons name="arrow-forward" size={11} color={COLORS.textMuted} />
          <Text style={[styles.pipelineText, { color: activeAgent.accent }]}>
            {activeAgent.binary}
          </Text>
        </Pressable>

        {/* Centered calm workspace */}
        <View style={styles.centerZone}>
          <Text style={styles.headline}>What should {activeAgent.shortName}{'\n'}build?</Text>
          <Text style={styles.subline}>
            Your prompt relays through Termux into the open{' '}
            <Text style={styles.mono}>{activeAgent.binary}</Text> shell over SSH.
          </Text>

          {/* The Hero Prompt Box right in the middle */}
          <View style={[styles.promptBox, { borderColor: `${activeAgent.accent}55` }]}>
            <TextInput
              value={prompt}
              onChangeText={setPrompt}
              placeholder={`Ask ${activeAgent.shortName} to edit code, fix bugs, or ship a feature...`}
              placeholderTextColor={COLORS.textMuted}
              multiline
              style={styles.promptInput}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />

            <View style={styles.boxFooter}>
              <View style={styles.agentSwitch}>
                {AGENTS.map((agent) => {
                  const active = agent.id === selectedAgent;
                  return (
                    <Pressable
                      key={agent.id}
                      onPress={() => onChangeAgent(agent.id)}
                      style={[
                        styles.agentPill,
                        active && {
                          backgroundColor: agent.accentSoft,
                          borderColor: `${agent.accent}66`,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.agentPillText,
                          active && { color: agent.accent },
                        ]}
                      >
                        {agent.binary}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Pressable
                disabled={!prompt.trim()}
                onPress={handleSend}
                style={({ pressed }) => [
                  styles.sendBtnWrap,
                  (!prompt.trim() || pressed) && { opacity: prompt.trim() ? 0.8 : 0.4 },
                ]}
              >
                <LinearGradient
                  colors={GRADIENTS.primaryBtn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.sendBtn}
                >
                  <Ionicons name="arrow-up" size={18} color="#FFF" />
                </LinearGradient>
              </Pressable>
            </View>
          </View>

          {/* Subtle quick prompt chips */}
          <View style={styles.chipsWrap}>
            {QUICK_PROMPTS.map((q) => (
              <Pressable
                key={q}
                onPress={() => setPrompt(q)}
                style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.chipText}>{q}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Minimal recent prompt trail */}
        {history.length > 0 ? (
          <View style={styles.historyWrap}>
            <Text style={styles.historyLabel}>RECENT SENT</Text>
            {history.slice(0, 4).map((item) => {
              const agent = AGENT_MAP[item.agentId];
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onInspectHistory(item)}
                  style={({ pressed }) => [styles.historyItem, pressed && { opacity: 0.78 }]}
                >
                  <View style={[styles.historyDot, { backgroundColor: agent.accent }]} />
                  <Text style={styles.historyPrompt} numberOfLines={1}>
                    {item.prompt}
                  </Text>
                  <Text style={styles.historyTime}>{item.timestamp}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    justifyContent: 'space-between',
    gap: 24,
  },
  pipelinePill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
    backgroundColor: COLORS.emerald,
  },
  pipelineText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  centerZone: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    paddingVertical: 12,
  },
  headline: {
    color: COLORS.text,
    fontSize: 30,
    lineHeight: 35,
    fontWeight: '900',
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  subline: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  mono: {
    color: COLORS.text,
    fontFamily: MONO,
    fontWeight: '700',
  },
  promptBox: {
    backgroundColor: '#0C1220',
    borderRadius: 24,
    borderWidth: 1,
    padding: 16,
    gap: 14,
    shadowColor: COLORS.cyan,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 26,
    elevation: 10,
  },
  promptInput: {
    color: COLORS.text,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 104,
    textAlignVertical: 'top',
  },
  boxFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  agentSwitch: {
    flexDirection: 'row',
    gap: 6,
  },
  agentPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  agentPillText: {
    color: COLORS.textMuted,
    fontFamily: MONO,
    fontSize: 11,
    fontWeight: '700',
  },
  sendBtnWrap: {
    borderRadius: 99,
    overflow: 'hidden',
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 99,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceSoft,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  historyWrap: {
    gap: 8,
  },
  historyLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    marginLeft: 2,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.surfaceSoft,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  historyDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  historyPrompt: {
    color: COLORS.textSecondary,
    fontSize: 12,
    flex: 1,
  },
  historyTime: {
    color: COLORS.textMuted,
    fontFamily: MONO,
    fontSize: 10,
  },
});
