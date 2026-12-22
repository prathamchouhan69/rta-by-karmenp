export type HapticPattern = 'tap' | 'select' | 'success' | 'warning' | 'error' | 'heavy';

const HAPTICS_STORAGE_KEY = 'rta_haptics_enabled_v1';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 8,
  select: 12,
  success: [10, 35, 16],
  warning: [18, 40, 18],
  error: [28, 35, 28, 35, 22],
  heavy: 24,
};

export function getVibrationPattern(pattern: HapticPattern): number | number[] {
  return PATTERNS[pattern];
}

export function isHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(HAPTICS_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HAPTICS_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    /* ignore storage errors */
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export function shouldTriggerHaptic(opts: {
  enabled: boolean;
  reducedMotion: boolean;
  hasVibrate: boolean;
}): boolean {
  return opts.enabled && !opts.reducedMotion && opts.hasVibrate;
}

export function triggerHaptic(pattern: HapticPattern = 'tap'): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  const canVibrate = shouldTriggerHaptic({
    enabled: isHapticsEnabled(),
    reducedMotion: prefersReducedMotion(),
    hasVibrate: typeof nav.vibrate === 'function',
  });
  if (!canVibrate) return false;
  try {
    return Boolean(nav.vibrate?.(getVibrationPattern(pattern)));
  } catch {
    return false;
  }
}
