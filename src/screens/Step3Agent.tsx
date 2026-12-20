import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AGENTS, AGENT_MAP } from '../data/catalog';
import { COLORS, GRADIENTS, MONO, RADIUS } from '../theme/tokens';
import { AgentId, Codespace } from '../types';

interface Step3AgentProps {
  codespace: Codespace | null;
  selectedAgent: AgentId;
  installedAgents: Record<AgentId, boolean>;
  onSelectAgent: (id: AgentId) => void;
  onInstallAndLaunch: (id: AgentId) => void;
  onInstallAll: () => void;
}

export function Step3Agent({
  codespace,
  selectedAgent,
  installedAgents,
  onSelectAgent,
  onInstallAndLaunch,
  onInstallAll,
}: Step3AgentProps) {
  const activeAgent = AGENT_MAP[selectedAgent];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.stepTag}>STEP 3 OF 4</Text>
          <Text style={styles.title}>Pick your{'\n'}coding agent</Text>
          <Text style={styles.subtitle}>
            We’ll install it inside{' '}
            <Text style={styles.highlight}>{codespace?.displayName || 'your Codespace'}</Text> via
            Termux SSH and open its live shell.
          </Text>
        </View>

        <View style={styles.list}>
          {AGENTS.map((agent) => {
            const active = agent.id === selectedAgent;
            const installed = installedAgents[agent.id];
            return (
              <Pressable
                key={agent.id}
                onPress={() => onSelectAgent(agent.id)}
                style={({ pressed }) => [
                  styles.card,
                  active && {
                    borderColor: agent.accent,
                    backgroundColor: '#0F182B',
                  },
                  pressed && { opacity: 0.9 },
                ]}
              >
                <View style={[styles.iconBox, { backgroundColor: agent.accentSoft }]}>
                  <Ionicons
                    name={agent.icon as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={agent.accent}
                  />
                </View>

                <View style={{ flex: 1, gap: 4 }}>
                  <View style={styles.nameRow}>
                    <Text style={styles.name}>{agent.name}</Text>
                    {installed ? (
                      <View style={styles.readyBadge}>
                        <Ionicons name="checkmark" size={10} color={COLORS.emerald} />
                        <Text style={styles.readyText}>Ready</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={styles.tagline}>{agent.tagline}</Text>
                  <Text style={styles.cmd} numberOfLines={1}>
                    {agent.installCommand}
                  </Text>
                </View>

                <View style={[styles.radio, active && { borderColor: agent.accent }]}>
                  {active ? (
                    <View style={[styles.radioInner, { backgroundColor: agent.accent }]} />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={onInstallAll}
          style={({ pressed }) => [styles.installAllLink, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="layers-outline" size={15} color={COLORS.textSecondary} />
          <Text style={styles.installAllText}>Install all 3 (agy • claude • codex)</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={() => onInstallAndLaunch(selectedAgent)}
          style={({ pressed }) => [styles.ctaWrap, pressed && { opacity: 0.88 }]}
        >
          <LinearGradient
            colors={GRADIENTS.primaryBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.cta}
          >
            <Ionicons name="download-outline" size={18} color="#FFF" />
            <Text style={styles.ctaText}>Install & Open {activeAgent.shortName}</Text>
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scroll: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    gap: 20,
  },
  hero: {
    gap: 8,
  },
  stepTag: {
    color: COLORS.cyan,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },
  title: {
    color: COLORS.text,
    fontSize: 32,
    lineHeight: 37,
    fontWeight: '900',
    letterSpacing: -0.9,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 14,
    lineHeight: 20,
  },
  highlight: {
    color: COLORS.text,
    fontWeight: '700',
  },
  list: {
    gap: 12,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: '800',
  },
  readyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.emeraldSoft,
  },
  readyText: {
    color: COLORS.emerald,
    fontSize: 10,
    fontWeight: '700',
  },
  tagline: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 16,
  },
  cmd: {
    color: COLORS.textMuted,
    fontFamily: MONO,
    fontSize: 10,
    marginTop: 2,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 99,
    borderWidth: 2,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 99,
  },
  installAllLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 10,
  },
  installAllText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 18,
  },
  ctaWrap: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  ctaText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },
});
