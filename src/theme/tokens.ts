/**
 * CodeServer Design Language — Deep Pine & Saffron
 * Faithfully matched to CodeServer.html
 */
export const COLORS = {
  outerBg: '#081819',
  bg: '#0e2425',
  panel: '#153234',
  raise: '#1c4144',
  line: '#2a5558',

  text: '#eaf1ea',
  muted: '#92b0aa',
  idle: '#5f7f7b',

  accent: '#f3b94d',
  accentInk: '#2a1d00',
  tagBorder: '#6b5420',

  ok: '#86d9a4',
  error: '#f28b82',

  // Agent icon badge palettes (exact from CodeServer.html)
  agyBg: '#1d4a63',
  agyFg: '#8fd3f4',
  claudeBg: '#5a3a22',
  claudeFg: '#f3b94d',
  codexBg: '#1f4d3a',
  codexFg: '#86d9a4',
} as const;

export const FONTS = {
  headMedium: 'BricolageGrotesque_500Medium',
  headBold: 'BricolageGrotesque_700Bold',
  body: 'InstrumentSans_400Regular',
  bodyMedium: 'InstrumentSans_500Medium',
  bodySemi: 'InstrumentSans_600SemiBold',
  mono: 'JetBrainsMono_400Regular',
} as const;

export const RADIUS = {
  tag: 6,
  copy: 8,
  cmd: 10,
  chip: 12,
  node: 14,
  card: 16,
  chain: 20,
  pill: 999,
} as const;
