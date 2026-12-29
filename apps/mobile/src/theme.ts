import { Platform } from 'react-native';

export type ThemePreference = 'system' | 'signal' | 'studio' | 'classic';

export interface AppPalette {
  id: 'signal' | 'studio' | 'classic';
  label: string;
  tagline: string;
  mode: 'dark' | 'light';
  bg: string;
  bg2: string;
  surface: string;
  raised: string;
  raised2: string;
  inset: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textSubtle: string;
  cyan: string;
  cyanDeep: string;
  cyanSoft: string;
  onAccent: string;
  violet: string;
  violetSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  roseSoft: string;
  emerald: string;
  emeraldSoft: string;
  cream: string;
  tabBarBg: string;
  statusBarStyle: 'light' | 'dark';
}

/**
 * Signal (Dark) — synced 1:1 with apps/web/src/styles/index.css [data-theme='signal']
 */
export const SIGNAL_PALETTE: AppPalette = {
  id: 'signal',
  label: 'Signal',
  tagline: 'Midnight console · Indigo & violet',
  mode: 'dark',
  bg: '#11132a',
  bg2: '#0e1023',
  surface: '#191a37',
  raised: '#222345',
  raised2: '#2b2b50',
  inset: '#12152c',
  border: 'rgba(255, 255, 255, 0.085)',
  borderStrong: 'rgba(173, 175, 245, 0.42)',
  textPrimary: '#f3f0ff',
  textSecondary: '#d1cce9',
  textMuted: '#b1afd3',
  textSubtle: '#aaa8ce',
  cyan: '#a9b8ff',
  cyanDeep: '#879dff',
  cyanSoft: 'rgba(169, 184, 255, 0.14)',
  onAccent: '#161332',
  violet: '#c4a7ff',
  violetSoft: 'rgba(196, 167, 255, 0.15)',
  amber: '#f4bd76',
  amberSoft: 'rgba(251, 191, 104, 0.11)',
  rose: '#ff9eb8',
  roseSoft: 'rgba(251, 113, 133, 0.11)',
  emerald: '#8fd8ff',
  emeraldSoft: 'rgba(143, 216, 255, 0.12)',
  cream: '#F3EAD9',
  tabBarBg: '#101228',
  statusBarStyle: 'light',
};

/**
 * Studio (Light Lavender) — synced 1:1 with apps/web/src/styles/index.css [data-theme='studio']
 */
export const STUDIO_PALETTE: AppPalette = {
  id: 'studio',
  label: 'Studio',
  tagline: 'Lavender paper · Ink & indigo',
  mode: 'light',
  bg: '#f5f1fb',
  bg2: '#eeeafa',
  surface: '#ffffff',
  raised: '#eee9fb',
  raised2: '#e4def5',
  inset: 'rgba(80, 52, 120, 0.065)',
  border: 'rgba(51, 30, 82, 0.12)',
  borderStrong: 'rgba(51, 30, 82, 0.24)',
  textPrimary: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#514963',
  textSubtle: '#59506e',
  cyan: '#4146a5',
  cyanDeep: '#30347f',
  cyanSoft: 'rgba(65, 70, 165, 0.10)',
  onAccent: '#ffffff',
  violet: '#5a42c4',
  violetSoft: 'rgba(93, 58, 255, 0.10)',
  amber: '#A44309',
  amberSoft: 'rgba(180, 83, 9, 0.10)',
  rose: '#AE123C',
  roseSoft: 'rgba(190, 18, 60, 0.09)',
  emerald: '#1d6fa5',
  emeraldSoft: 'rgba(29, 111, 165, 0.10)',
  cream: '#FFF6E7',
  tabBarBg: '#eeeafa',
  statusBarStyle: 'dark',
};

/**
 * Classic (Obsidian & Gold) — synced 1:1 with apps/web/src/styles/index.css [data-theme='classic']
 */
export const CLASSIC_PALETTE: AppPalette = {
  ...SIGNAL_PALETTE,
  id: 'classic',
  label: 'Classic',
  tagline: 'Plum ledger · Lavender ink',
  bg: '#171125',
  bg2: '#130e21',
  surface: '#241a38',
  raised: '#302348',
  raised2: '#3b2d55',
  inset: '#1a132b',
  border: 'rgba(198, 171, 248, 0.16)',
  borderStrong: 'rgba(198, 171, 248, 0.42)',
  textPrimary: '#f8efff',
  textSecondary: '#ddd0ec',
  textMuted: '#c3b1d8',
  textSubtle: '#b8a6ce',
  cyan: '#cdb5ff',
  cyanDeep: '#b49aee',
  cyanSoft: 'rgba(205, 181, 255, 0.14)',
  violet: '#C7A6FF',
  violetSoft: 'rgba(199, 166, 255, 0.13)',
  tabBarBg: '#171126',
};

// Backwards-compatible aliases
export const DARK_PALETTE = SIGNAL_PALETTE;
export const LIGHT_PALETTE = STUDIO_PALETTE;

export const THEME_OPTIONS: Array<{
  pref: ThemePreference;
  label: string;
  previewBg: string;
  previewAccent: string;
  previewSurface: string;
}> = [
  {
    pref: 'system',
    label: 'System',
    previewBg: SIGNAL_PALETTE.surface,
    previewSurface: STUDIO_PALETTE.bg,
    previewAccent: SIGNAL_PALETTE.cyan,
  },
  {
    pref: 'signal',
    label: 'Signal',
    previewBg: SIGNAL_PALETTE.bg,
    previewSurface: SIGNAL_PALETTE.surface,
    previewAccent: SIGNAL_PALETTE.cyan,
  },
  {
    pref: 'studio',
    label: 'Studio',
    previewBg: STUDIO_PALETTE.bg,
    previewSurface: STUDIO_PALETTE.surface,
    previewAccent: STUDIO_PALETTE.violet,
  },
  {
    pref: 'classic',
    label: 'Classic',
    previewBg: CLASSIC_PALETTE.bg,
    previewSurface: CLASSIC_PALETTE.surface,
    previewAccent: CLASSIC_PALETTE.cyan,
  },
];

export function resolvePalette(
  pref: ThemePreference,
  systemScheme: 'light' | 'dark' | null | undefined,
): AppPalette {
  if (pref === 'signal') return SIGNAL_PALETTE;
  if (pref === 'studio') return STUDIO_PALETTE;
  if (pref === 'classic') return CLASSIC_PALETTE;
  return systemScheme === 'light' ? STUDIO_PALETTE : SIGNAL_PALETTE;
}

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

export const BODY_FONT = Platform.select({
  ios: 'AvenirNext-Regular',
  android: 'sans-serif',
  default: 'System',
});

export const MOBILE_TYPOGRAPHY = {
  eyebrow: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '700' as const,
    letterSpacing: 1.25,
    textTransform: 'uppercase' as const,
  },
  pageTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 29,
    fontWeight: '800' as const,
    lineHeight: 35,
    letterSpacing: -0.7,
  },
  editorialAccent: {
    fontFamily: EDITORIAL_FONT,
    fontStyle: 'italic' as const,
    fontWeight: '500' as const,
    letterSpacing: -0.3,
  },
  sectionTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 17,
    fontWeight: '700' as const,
    lineHeight: 22,
    letterSpacing: -0.35,
  },
  cardTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 15,
    fontWeight: '700' as const,
    lineHeight: 20,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: BODY_FONT,
    fontSize: 14.5,
    fontWeight: '400' as const,
    lineHeight: 21,
  },
  supporting: {
    fontFamily: BODY_FONT,
    fontSize: 14,
    fontWeight: '500' as const,
    lineHeight: 21,
  },
  cta: {
    fontFamily: DISPLAY_FONT,
    fontSize: 14,
    fontWeight: '700' as const,
    letterSpacing: -0.1,
  },
  navLabel: {
    fontFamily: BODY_FONT,
    fontSize: 10.5,
    fontWeight: '600' as const,
    letterSpacing: 0.05,
  },
  metricHero: {
    fontFamily: MONO_FONT,
    fontSize: 22,
    fontWeight: '800' as const,
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metricInline: {
    fontFamily: MONO_FONT,
    fontSize: 15.5,
    fontWeight: '800' as const,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  metadata: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: '600' as const,
    letterSpacing: 0.5,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  stateTitle: {
    fontFamily: EDITORIAL_FONT,
    fontStyle: 'italic' as const,
    fontSize: 15.5,
    fontWeight: '500' as const,
    lineHeight: 22,
  },
  stateError: {
    fontFamily: BODY_FONT,
    fontSize: 14,
    fontWeight: '600' as const,
    lineHeight: 21,
  },
};

export function formatInrCompactMobile(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(1)}L`;
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}
