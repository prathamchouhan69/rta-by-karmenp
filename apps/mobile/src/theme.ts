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
  tagline: 'Midnight console · Cyan & violet',
  mode: 'dark',
  bg: '#050508',
  bg2: '#090910',
  surface: '#0E0F18',
  raised: '#141522',
  raised2: '#1B1C2D',
  inset: '#080910',
  border: 'rgba(255, 255, 255, 0.085)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  textPrimary: '#F2F2F7',
  textSecondary: '#B4B2C4',
  textMuted: '#7C7A8F',
  textSubtle: '#525064',
  cyan: '#38E8FF',
  cyanDeep: '#00B8D4',
  cyanSoft: 'rgba(56, 232, 255, 0.11)',
  onAccent: '#050508',
  violet: '#A78BFA',
  violetSoft: 'rgba(167, 139, 250, 0.12)',
  amber: '#FBBF68',
  amberSoft: 'rgba(251, 191, 104, 0.11)',
  rose: '#FB7185',
  roseSoft: 'rgba(251, 113, 133, 0.11)',
  emerald: '#34D399',
  emeraldSoft: 'rgba(52, 211, 153, 0.11)',
  cream: '#F3EAD9',
  tabBarBg: 'rgba(8, 8, 14, 0.94)',
  statusBarStyle: 'light',
};

/**
 * Studio (Light Lavender) — synced 1:1 with apps/web/src/styles/index.css [data-theme='studio']
 */
export const STUDIO_PALETTE: AppPalette = {
  id: 'studio',
  label: 'Studio',
  tagline: 'Daylight lavender · Teal & indigo',
  mode: 'light',
  bg: '#EEE8F5',
  bg2: '#F4EEF9',
  surface: '#FBF8FE',
  raised: '#F2EAFA',
  raised2: '#EADEF8',
  inset: 'rgba(80, 52, 120, 0.065)',
  border: 'rgba(51, 30, 82, 0.12)',
  borderStrong: 'rgba(51, 30, 82, 0.24)',
  textPrimary: '#1A1424',
  textSecondary: '#4A4158',
  textMuted: '#6A6078',
  textSubtle: '#8A8098',
  cyan: '#0E7490',
  cyanDeep: '#155E75',
  cyanSoft: 'rgba(14, 116, 144, 0.10)',
  onAccent: '#FBF8FE',
  violet: '#5D3AFF',
  violetSoft: 'rgba(93, 58, 255, 0.10)',
  amber: '#A44309',
  amberSoft: 'rgba(180, 83, 9, 0.10)',
  rose: '#AE123C',
  roseSoft: 'rgba(190, 18, 60, 0.09)',
  emerald: '#0369A1',
  emeraldSoft: 'rgba(3, 105, 161, 0.09)',
  cream: '#FFF6E7',
  tabBarBg: 'rgba(248, 243, 253, 0.94)',
  statusBarStyle: 'dark',
};

/**
 * Classic (Obsidian & Gold) — synced 1:1 with apps/web/src/styles/index.css [data-theme='classic']
 */
export const CLASSIC_PALETTE: AppPalette = {
  id: 'classic',
  label: 'Classic',
  tagline: 'Obsidian ledger · Sovereign gold',
  mode: 'dark',
  bg: '#0A0906',
  bg2: '#100E09',
  surface: '#17130D',
  raised: '#1E1911',
  raised2: '#272116',
  inset: '#0F0C08',
  border: 'rgba(212, 168, 67, 0.14)',
  borderStrong: 'rgba(212, 168, 67, 0.28)',
  textPrimary: '#F7F1E3',
  textSecondary: '#D4C7AE',
  textMuted: '#A89A78',
  textSubtle: '#7A6E53',
  cyan: '#E0B45C',
  cyanDeep: '#B88E38',
  cyanSoft: 'rgba(224, 180, 92, 0.14)',
  onAccent: '#0A0906',
  violet: '#C7A6FF',
  violetSoft: 'rgba(199, 166, 255, 0.13)',
  amber: '#FBBF68',
  amberSoft: 'rgba(251, 191, 104, 0.12)',
  rose: '#FB7185',
  roseSoft: 'rgba(251, 113, 133, 0.12)',
  emerald: '#34D399',
  emeraldSoft: 'rgba(52, 211, 153, 0.12)',
  cream: '#F7ECD6',
  tabBarBg: 'rgba(12, 10, 7, 0.94)',
  statusBarStyle: 'light',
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
    previewBg: '#0E0F18',
    previewSurface: '#EEE8F5',
    previewAccent: '#38E8FF',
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
    fontSize: 10.5,
    fontWeight: '700' as const,
    letterSpacing: 1.25,
    textTransform: 'uppercase' as const,
  },
  pageTitle: {
    fontFamily: DISPLAY_FONT,
    fontSize: 27,
    fontWeight: '800' as const,
    lineHeight: 32,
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
    fontSize: 12.5,
    fontWeight: '500' as const,
    lineHeight: 18,
  },
  cta: {
    fontFamily: DISPLAY_FONT,
    fontSize: 13.5,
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
    fontSize: 10.5,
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
    fontSize: 12.5,
    fontWeight: '600' as const,
    lineHeight: 18,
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
