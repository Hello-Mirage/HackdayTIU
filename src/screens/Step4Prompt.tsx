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
import { AGENT_MAP, QUICK_PROMPTS } from '../data/catalog';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { AgentId, Codespace, PromptHistoryItem } from '../types';

interface Step4PromptProps {
  codespace: Codespace | null;
  selectedAgent: AgentId;
  installAll: boolean;
  prompt: string;
  history: PromptHistoryItem[];
  onChangePrompt: (text: string) => void;
  onInspectHistory: (item: PromptHistoryItem) => void;
}

export function Step4Prompt({
  codespace,
  selectedAgent,
  installAll,
  prompt,
  history,
  onChangePrompt,
  onInspectHistory,
}: Step4PromptProps) {
  const [focused, setFocused] = useState(false);
  const csName = codespace?.displayName || 'HackdayTIU';
  const agentName = installAll ? 'your agents' : AGENT_MAP[selectedAgent].name;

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

        <TextInput
          value={prompt}
          onChangeText={onChangePrompt}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Describe the task, or start from an idea below"
          placeholderTextColor={COLORS.idle}
          multiline
          textAlignVertical="top"
          style={[styles.textarea, focused && styles.textareaFocused]}
        />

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
  textarea: {
    minHeight: 150,
    backgroundColor: COLORS.panel,
    color: COLORS.text,
    borderWidth: 1.5,
    borderColor: COLORS.line,
    borderRadius: RADIUS.card,
    padding: 14,
    fontFamily: FONTS.body,
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 12,
  },
  textareaFocused: {
    borderColor: COLORS.accent,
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
