import { Dimensions, type TextStyle } from 'react-native';

/**
 * ṚTA by KARM — React Native typography system (UK English).
 * Three primary typefaces, all self-hosted under OFL 1.1:
 *   SpaceGrotesk       display, headings, capsule titles, navigation
 *   Inter              body, forms, buttons, labels, Flux responses
 *   JetBrainsMono      IDs, timestamps, logs, technical output, tabular figures
 * NotoSansDevanagari is the Devanagari/Hindi script companion, never a fourth brand voice.
 */
export const FONT = {
  display: 'SpaceGrotesk',
  body: 'Inter',
  mono: 'JetBrainsMono',
  devanagari: 'NotoSansDevanagari',
} as const;

export type Breakpoint = 'compact' | 'medium' | 'expanded';

export function breakpointForWidth(width: number): Breakpoint {
  if (width >= 1024) return 'expanded';
  if (width >= 768) return 'medium';
  return 'compact';
}

export function currentBreakpoint(): Breakpoint {
  return breakpointForWidth(Dimensions.get('window').width);
}

/** 15-level responsive scale: compact (phone) / medium (tablet) / expanded (desktop/iPad). */
export const TYPE_SCALE = {
  displayXl: { compact: 34, medium: 44, expanded: 52 },
  displayL: { compact: 28, medium: 36, expanded: 42 },
  displayM: { compact: 23, medium: 29, expanded: 34 },
  headingL: { compact: 20, medium: 23, expanded: 26 },
  headingM: { compact: 17, medium: 19, expanded: 20 },
  headingS: { compact: 15, medium: 16, expanded: 16 },
  bodyL: { compact: 16, medium: 17, expanded: 18 },
  bodyM: { compact: 14, medium: 15, expanded: 15 },
  bodyS: { compact: 13, medium: 13, expanded: 13 },
  labelL: { compact: 14, medium: 14, expanded: 14 },
  labelM: { compact: 12, medium: 12, expanded: 12 },
  labelS: { compact: 11, medium: 11, expanded: 11 },
  dataL: { compact: 28, medium: 34, expanded: 38 },
  dataM: { compact: 17, medium: 18, expanded: 19 },
  dataS: { compact: 13, medium: 13, expanded: 13 },
} as const;

export type TypeLevel = keyof typeof TYPE_SCALE;

const LINE_HEIGHT: Record<TypeLevel, number> = {
  displayXl: 1.08,
  displayL: 1.12,
  displayM: 1.18,
  headingL: 1.24,
  headingM: 1.3,
  headingS: 1.36,
  bodyL: 1.6,
  bodyM: 1.55,
  bodyS: 1.5,
  labelL: 1.3,
  labelM: 1.3,
  labelS: 1.3,
  dataL: 1.1,
  dataM: 1.35,
  dataS: 1.45,
};

const TRACKING: Record<TypeLevel, number> = {
  displayXl: -1.1,
  displayL: -0.9,
  displayM: -0.7,
  headingL: -0.5,
  headingM: -0.35,
  headingS: -0.2,
  bodyL: 0,
  bodyM: 0,
  bodyS: 0.1,
  labelL: 0.1,
  labelM: 0.35,
  labelS: 0.65,
  dataL: -0.6,
  dataM: -0.3,
  dataS: -0.1,
};

const FAMILY: Record<TypeLevel, string> = {
  displayXl: FONT.display,
  displayL: FONT.display,
  displayM: FONT.display,
  headingL: FONT.display,
  headingM: FONT.display,
  headingS: FONT.display,
  bodyL: FONT.body,
  bodyM: FONT.body,
  bodyS: FONT.body,
  labelL: FONT.body,
  labelM: FONT.body,
  labelS: FONT.body,
  dataL: FONT.body,
  dataM: FONT.body,
  dataS: FONT.mono,
};

const WEIGHT: Record<TypeLevel, TextStyle['fontWeight']> = {
  displayXl: '700',
  displayL: '700',
  displayM: '600',
  headingL: '600',
  headingM: '600',
  headingS: '600',
  bodyL: '400',
  bodyM: '400',
  bodyS: '400',
  labelL: '600',
  labelM: '600',
  labelS: '700',
  dataL: '700',
  dataM: '600',
  dataS: '400',
};

/** KARM text style: no colour token, exact tabular figure tuple for cross-navigator compatibility. */
export type KarmTextStyle = Omit<TextStyle, 'color' | 'fontVariant'> & {
  fontVariant?: readonly ['tabular-nums'];
};

/** Returns the exact style for a type level at the given breakpoint. */
export function typeStyle(level: TypeLevel, bp: Breakpoint = currentBreakpoint()): KarmTextStyle {
  const fontSize = TYPE_SCALE[level][bp];
  return {
    fontFamily: FAMILY[level],
    fontSize,
    lineHeight: Math.round(fontSize * LINE_HEIGHT[level]),
    letterSpacing: TRACKING[level],
    fontWeight: WEIGHT[level],
    ...(level === 'labelS' ? { textTransform: 'uppercase' as const } : {}),
    ...(level.startsWith('data') ? { fontVariant: ['tabular-nums'] as const } : {}),
  };
}

/** Hindi/Devanagari shares the rhythm of its Latin partner with looser leading and zero tight tracking. */
export function devanagariStyle(level: TypeLevel, bp: Breakpoint = currentBreakpoint()): KarmTextStyle {
  const base = typeStyle(level, bp);
  return {
    ...base,
    fontFamily: FONT.devanagari,
    lineHeight: Math.round(base.fontSize! * 1.7),
    letterSpacing: 0,
  };
}

const DEVANAGARI = /[\u0900-\u097F]/;

/** Apply the Devanagari companion only when the string actually contains Hindi script. */
export function textStyleFor(text: string, level: TypeLevel, bp: Breakpoint = currentBreakpoint()): KarmTextStyle {
  return DEVANAGARI.test(text) ? devanagariStyle(level, bp) : typeStyle(level, bp);
}

/** Financial values preserve ₹, lakh and crore verbatim with tabular figures. */
export function financialStyle(level: 'dataL' | 'dataM' | 'bodyM' = 'dataM', bp: Breakpoint = currentBreakpoint()): KarmTextStyle {
  return {
    ...typeStyle(level, bp),
    fontFamily: FONT.body,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  };
}

/** Technical strings: IDs, timestamps, IST logs, GSTINs and Flux diagnostic output. */
export function technicalStyle(level: 'dataS' | 'bodyS' = 'dataS', bp: Breakpoint = currentBreakpoint()): KarmTextStyle {
  return {
    ...typeStyle(level, bp),
    fontFamily: FONT.mono,
    fontVariant: ['tabular-nums'],
  };
}

/** Flux inherits the KARM system completely — no separate typeface or visual identity. */
export const FLUX_TYPOGRAPHY = {
  response: (bp?: Breakpoint): TextStyle => ({ ...typeStyle('bodyL', bp), lineHeight: Math.round(typeStyle('bodyL', bp).fontSize! * 1.65) }),
  guidance: (bp?: Breakpoint): TextStyle => ({ ...typeStyle('bodyM', bp), lineHeight: Math.round(typeStyle('bodyM', bp).fontSize! * 1.6) }),
  question: (bp?: Breakpoint): TextStyle => typeStyle('headingM', bp),
  actionButton: (bp?: Breakpoint): TextStyle => typeStyle('labelL', bp),
  warning: (bp?: Breakpoint): TextStyle => typeStyle('bodyM', bp),
  criticalAlert: (bp?: Breakpoint): TextStyle => ({ ...typeStyle('bodyM', bp), fontWeight: '700' }),
  id: (bp?: Breakpoint): TextStyle => technicalStyle('dataS', bp),
  timestamp: (bp?: Breakpoint): TextStyle => technicalStyle('dataS', bp),
  log: (bp?: Breakpoint): TextStyle => technicalStyle('bodyS', bp),
  technical: (bp?: Breakpoint): TextStyle => technicalStyle('dataS', bp),
} as const;
