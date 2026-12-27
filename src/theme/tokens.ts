import { Platform, TextStyle } from 'react-native';

export const colors = {
  bg: '#0C0E12',
  surface1: '#14171D',
  surface2: '#1B1F27',
  surface3: '#232833',
  border: '#20252E',
  borderStrong: '#2D3440',
  accent: '#A3E635',
  accentPressed: '#8FCC29',
  accentMuted: 'rgba(163, 230, 53, 0.12)',
  accentBorder: 'rgba(163, 230, 53, 0.30)',
  onAccent: '#0B0D10',
  secondary: '#38BDF8',
  secondaryMuted: 'rgba(56, 189, 248, 0.12)',
  secondaryBorder: 'rgba(56, 189, 248, 0.30)',
  onSecondary: '#0B0D10',
  warning: '#F59E0B',
  warningMuted: 'rgba(245, 158, 11, 0.14)',
  danger: '#F87171',
  dangerMuted: 'rgba(248, 113, 113, 0.12)',
  success: '#34D399',
  successMuted: 'rgba(52, 211, 153, 0.12)',
  textPrimary: '#F3F6FA',
  textSecondary: '#9BA4B5',
  textMuted: '#687386',
  overlay: 'rgba(12, 14, 18, 0.84)',
  imageOutline: 'rgba(255, 255, 255, 0.08)',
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

export const radii = {
  xs: 6,
  sm: 8,
  control: 12,
  inner: 12,
  card: 18,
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
  pressScale: 0.97,
} as const;

export const monoFontFamily = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const typography = {
  display: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: colors.textPrimary,
  } as TextStyle,
  title: {
    fontSize: 21,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.35,
    color: colors.textPrimary,
  } as TextStyle,
  section: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.15,
    color: colors.textPrimary,
  } as TextStyle,
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
    color: colors.textPrimary,
  } as TextStyle,
  bodyMedium: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: colors.textPrimary,
  } as TextStyle,
  caption: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '400',
    color: colors.textSecondary,
  } as TextStyle,
  monoLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.35,
    textTransform: 'uppercase',
    color: colors.textMuted,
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
