import { Platform, TextStyle } from 'react-native';

export const colors = {
  bg: '#0B0D10',
  surface1: '#15181E',
  surface2: '#1C212A',
  surface3: '#232936',
  border: '#262B35',
  borderStrong: '#333B4A',
  accent: '#A3E635',
  accentPressed: '#8FCC29',
  accentMuted: 'rgba(163, 230, 53, 0.14)',
  accentBorder: 'rgba(163, 230, 53, 0.38)',
  onAccent: '#0B0D10',
  secondary: '#38BDF8',
  secondaryMuted: 'rgba(56, 189, 248, 0.14)',
  secondaryBorder: 'rgba(56, 189, 248, 0.38)',
  onSecondary: '#0B0D10',
  warning: '#F59E0B',
  warningMuted: 'rgba(245, 158, 11, 0.14)',
  danger: '#F87171',
  dangerMuted: 'rgba(248, 113, 113, 0.14)',
  success: '#34D399',
  successMuted: 'rgba(52, 211, 153, 0.14)',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  overlay: 'rgba(11, 13, 16, 0.82)',
  imageOutline: 'rgba(255, 255, 255, 0.1)',
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

// Concentric radius rule: outerRadius = innerRadius + padding
export const radii = {
  xs: 6,
  sm: 8,
  control: 12,
  inner: 12,
  card: 20,
  sheet: 24,
  pill: 999,
} as const;

export const touchTarget = {
  min: 48,
  compact: 44,
} as const;

export const motion = {
  fast: 150,
  normal: 220,
  slow: 300,
  pressScale: 0.96,
} as const;

export const monoFontFamily = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const typography = {
  display: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700',
    letterSpacing: -0.6,
    color: colors.textPrimary,
  } as TextStyle,
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.textPrimary,
  } as TextStyle,
  section: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.2,
    color: colors.textPrimary,
  } as TextStyle,
  body: {
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '400',
    color: colors.textPrimary,
  } as TextStyle,
  bodyMedium: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  } as TextStyle,
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: colors.textSecondary,
  } as TextStyle,
  monoLabel: {
    fontFamily: monoFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: colors.textSecondary,
  } as TextStyle,
  metricValue: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  } as TextStyle,
  tabular: {
    fontVariant: ['tabular-nums'],
  } as TextStyle,
} as const;
