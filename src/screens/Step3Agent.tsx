import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AGENTS } from '../data/catalog';
import { COLORS, FONTS, RADIUS } from '../theme/tokens';
import { AgentId, Codespace } from '../types';

interface Step3AgentProps {
  codespace: Codespace | null;
  selectedAgent: AgentId;
  installAll: boolean;
  signedIn: Record<AgentId, boolean>;
  onSelectAgent: (id: AgentId) => void;
  onOpenSignIn: (id: AgentId) => void;
  onToggleInstallAll: () => void;
}

export function Step3Agent({
  codespace,
  selectedAgent,
  installAll,
  signedIn,
  onSelectAgent,
  onOpenSignIn,
  onToggleInstallAll,
}: Step3AgentProps) {
  const csName = codespace?.displayName || 'HackdayTIU';

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <Text style={styles.count}>Step 3 of 4</Text>
      <Text style={styles.h1}>Pick your coding agent</Text>
      <Text style={styles.lead}>
        Opens Termux straight into <Text style={styles.bold}>{csName}</Text> over SSH, installs your
        agent, and drops you into its live interactive shell for sign-in and coding.
      </Text>

      <View style={styles.list}>
        {AGENTS.map((agent) => {
          const checked = installAll || agent.id === selectedAgent;
          return (
            <Pressable
              key={agent.id}
              onPress={() => onSelectAgent(agent.id)}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              style={({ pressed }) => [
                styles.opt,
                checked && styles.optSelected,
                pressed && { opacity: 0.9 },
              ]}
            >
              <View style={[styles.ico, { backgroundColor: agent.badgeBg }]}>
                <Text style={[styles.icoText, { color: agent.badgeFg }]}>{agent.monogram}</Text>
              </View>

              <View style={styles.body}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{agent.name}</Text>
                  <Pressable
                    onPress={() => onOpenSignIn(agent.id)}
                    style={({ pressed }) => [
                      styles.authPill,
                      signedIn[agent.id] && styles.authPillOk,
                      pressed && { opacity: 0.78 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.authText,
                        signedIn[agent.id] && styles.authTextOk,
                      ]}
                    >
                      {signedIn[agent.id] ? 'Signed in' : 'Sign in'}
                    </Text>
                  </Pressable>
                </View>
                <Text style={styles.desc}>{agent.tagline}</Text>
                <Text style={styles.code} numberOfLines={1}>
                  {agent.installCommand}
                </Text>
              </View>

              <View style={[styles.radio, checked && styles.radioOn]}>
                {checked ? <View style={styles.radioDot} /> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={onToggleInstallAll}
        accessibilityRole="button"
        accessibilityState={{ selected: installAll }}
        style={({ pressed }) => [styles.allBtn, pressed && { opacity: 0.8 }]}
      >
        <Ionicons
          name="layers-outline"
          size={20}
          color={installAll ? COLORS.accent : COLORS.muted}
        />
        <Text style={[styles.allText, installAll && styles.allTextOn]}>Install all three</Text>
      </Pressable>
    </ScrollView>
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
  list: {
    gap: 10,
  },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.panel,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: RADIUS.card,
    padding: 16,
  },
  optSelected: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.raise,
  },
  ico: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.node,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icoText: {
    fontFamily: FONTS.headBold,
    fontSize: 22,
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 1,
  },
  name: {
    color: COLORS.text,
    fontFamily: FONTS.headBold,
    fontSize: 18,
  },
  authPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.tagBorder,
    backgroundColor: 'rgba(243, 185, 77, 0.08)',
  },
  authPillOk: {
    borderColor: 'rgba(134, 217, 164, 0.45)',
    backgroundColor: 'rgba(134, 217, 164, 0.12)',
  },
  authText: {
    color: COLORS.accent,
    fontFamily: FONTS.bodyMedium,
    fontSize: 11.5,
  },
  authTextOk: {
    color: COLORS.ok,
  },
  desc: {
    color: COLORS.muted,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 19,
    marginTop: 1,
  },
  code: {
    color: COLORS.muted,
    fontFamily: FONTS.mono,
    fontSize: 12,
    marginTop: 6,
  },
  radio: {
    width: 22,
    height: 22,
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
    width: 10,
    height: 10,
    borderRadius: 99,
    backgroundColor: COLORS.accent,
  },
  allBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    marginTop: 4,
  },
  allText: {
    color: COLORS.muted,
    fontFamily: FONTS.bodyMedium,
    fontSize: 15,
  },
  allTextOn: {
    color: COLORS.accent,
  },
});
