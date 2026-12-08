import { Platform } from 'react-native';

export type ThemePreference = 'system' | 'dark' | 'light';

export interface AppPalette {
  mode: 'dark' | 'light';
  bg: string;
  surface: string;
  inset: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  cyan: string;
  cyanSoft: string;
  violet: string;
  violetSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  emerald: string;
  tabBarBg: string;
}

export const DARK_PALETTE: AppPalette = {
  mode: 'dark',
  bg: '#070A10',
  surface: '#0E131D',
  inset: '#141B29',
  border: 'rgba(148, 163, 184, 0.16)',
  borderStrong: 'rgba(148, 163, 184, 0.28)',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  cyan: '#22D3EE',
  cyanSoft: 'rgba(34, 211, 238, 0.14)',
  violet: '#A78BFA',
  violetSoft: 'rgba(167, 139, 250, 0.16)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.15)',
  rose: '#FB7185',
  roseSoft: 'rgba(251, 113, 133, 0.15)',
  emerald: '#22C55E',
  tabBarBg: 'rgba(10, 14, 22, 0.94)',
};

export const LIGHT_PALETTE: AppPalette = {
  mode: 'light',
  bg: '#F7F8FA',
  surface: '#FFFFFF',
  inset: '#F1F5F9',
  border: 'rgba(15, 23, 42, 0.09)',
  borderStrong: 'rgba(15, 23, 42, 0.18)',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  cyan: '#0E7490',
  cyanSoft: 'rgba(14, 116, 144, 0.10)',
  violet: '#6D28D9',
  violetSoft: 'rgba(109, 40, 217, 0.10)',
  amber: '#B45309',
  amberSoft: 'rgba(180, 83, 9, 0.10)',
  rose: '#BE123C',
  roseSoft: 'rgba(190, 18, 60, 0.10)',
  emerald: '#15803D',
  tabBarBg: 'rgba(255, 255, 255, 0.94)',
};

export const MONO_FONT = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const EDITORIAL_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'serif',
});

export const DISPLAY_FONT = Platform.select({
  ios: 'AvenirNext-Bold',
  android: 'sans-serif-medium',
  default: 'System',
});

export const MOBILE_TYPOGRAPHY = {
  eyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '700' as const,
    letterSpacing: 1.35,
    textTransform: 'uppercase' as const,
  },
  pageTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 27,
    fontWeight: '800' as const,
    lineHeight: 31,
    letterSpacing: -0.75,
  },
  editorialAccent: {
    fontFamily: EDITORIAL_FONT,
    fontStyle: 'italic' as const,
    fontWeight: '500' as const,
    letterSpacing: -0.35,
  },
  sectionTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 17,
    fontWeight: '700' as const,
    lineHeight: 22,
    letterSpacing: -0.4,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700' as const,
    lineHeight: 21,
    letterSpacing: -0.25,
  },
  body: {
    fontSize: 14.5,
    fontWeight: '400' as const,
    lineHeight: 22,
    letterSpacing: 0.05,
  },
  supporting: {
    fontSize: 12.5,
    fontWeight: '500' as const,
    lineHeight: 18,
  },
  cta: {
    fontSize: 14,
    fontWeight: '700' as const,
    letterSpacing: -0.15,
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '600' as const,
    letterSpacing: -0.1,
  },
  metricHero: {
    fontFamily: MONO_FONT,
    fontSize: 23,
    fontWeight: '800' as const,
    letterSpacing: -0.8,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricInline: {
    fontFamily: MONO_FONT,
    fontSize: 16.5,
    fontWeight: '800' as const,
    letterSpacing: -0.45,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metadata: {
    fontFamily: MONO_FONT,
    fontSize: 10.5,
    fontWeight: '600' as const,
    letterSpacing: 0.65,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  stateTitle: {
    fontFamily: EDITORIAL_FONT,
    fontStyle: 'italic' as const,
    fontSize: 16,
    fontWeight: '500' as const,
    lineHeight: 22,
  },
  stateError: {
    fontSize: 12.5,
    fontWeight: '600' as const,
    lineHeight: 18,
  },
};

export function formatInrCompactMobile(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  if (Math.abs(value) >= 10_000_000) return `₹${(value / 10_000_000).toFixed(2)}Cr`;
  if (Math.abs(value) >= 100_000) return `₹${(value / 100_000).toFixed(1)}L`;
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}
