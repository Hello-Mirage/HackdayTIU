export const COLORS = {
  // Deep OLED canvas with subtle cool indigo undertones
  bg: '#06080F',
  bgElevated: '#0C101B',
  surface: '#111726',
  surfaceHover: '#172035',
  surfaceSoft: '#0E1320',
  terminalBg: '#04060B',

  // Hairline borders
  border: 'rgba(148, 163, 184, 0.12)',
  borderStrong: 'rgba(148, 163, 184, 0.22)',
  borderGlow: 'rgba(56, 189, 248, 0.35)',

  // Typography
  text: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',

  // Brand & semantic accents
  cyan: '#38BDF8',
  cyanSoft: 'rgba(56, 189, 248, 0.14)',
  emerald: '#34D399',
  emeraldSoft: 'rgba(52, 211, 153, 0.14)',
  violet: '#A78BFA',
  violetSoft: 'rgba(167, 139, 250, 0.15)',
  amber: '#FBBF24',
  amberSoft: 'rgba(251, 191, 36, 0.14)',
  rose: '#FB7185',
  roseSoft: 'rgba(251, 113, 133, 0.14)',
  orange: '#FB923C',
  orangeSoft: 'rgba(251, 146, 60, 0.14)',
  blue: '#60A5FA',
  blueSoft: 'rgba(96, 165, 250, 0.15)',
} as const;

export const GRADIENTS = {
  hero: ['#101C36', '#0A1020', '#06080F'] as const,
  primaryBtn: ['#0EA5E9', '#6366F1'] as const,
  emeraldBtn: ['#10B981', '#059669'] as const,
  claudeCard: ['rgba(251, 146, 60, 0.16)', 'rgba(17, 23, 38, 0.96)'] as const,
  antigravityCard: ['rgba(56, 189, 248, 0.18)', 'rgba(17, 23, 38, 0.96)'] as const,
  codexCard: ['rgba(52, 211, 153, 0.16)', 'rgba(17, 23, 38, 0.96)'] as const,
  panel: ['#131B2E', '#0D1322'] as const,
} as const;

export const SPACING = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  xxl: 32,
} as const;

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const MONO = 'monospace';
