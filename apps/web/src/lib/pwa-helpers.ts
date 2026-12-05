export type InstallButtonMode = 'hidden' | 'prompt' | 'ios-guide' | 'manual-guide';

export function isStandaloneDisplayMode(
  matchMediaStandalone: boolean,
  navigatorStandalone?: boolean,
): boolean {
  return Boolean(matchMediaStandalone || navigatorStandalone);
}

export function isIosSafariUserAgent(userAgent: string, maxTouchPoints = 0): boolean {
  const ua = userAgent || '';
  const isClassicIos = /iPhone|iPad|iPod/i.test(ua);
  const isIpadOsDesktopUa = /Macintosh/i.test(ua) && maxTouchPoints > 1;
  return isClassicIos || isIpadOsDesktopUa;
}

export function computeInstallButtonMode(params: {
  isStandalone: boolean;
  hasDeferredPrompt: boolean;
  isIos: boolean;
}): InstallButtonMode {
  if (params.isStandalone) return 'hidden';
  if (params.hasDeferredPrompt) return 'prompt';
  if (params.isIos) return 'ios-guide';
  return 'manual-guide';
}

export function clampAppBadgeCount(alertsCount: number): number {
  if (!Number.isFinite(alertsCount) || alertsCount <= 0) return 0;
  return Math.min(999, Math.floor(alertsCount));
}

export function formatOfflineDuration(offlineSinceMs: number | null, nowMs: number): string {
  if (offlineSinceMs === null || !Number.isFinite(offlineSinceMs)) return 'just now';
  const elapsedSec = Math.max(0, Math.floor((nowMs - offlineSinceMs) / 1000));
  if (elapsedSec < 60) return `${elapsedSec}s`;
  const mins = Math.floor(elapsedSec / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

export function shouldShowHeaderOfflineStatus(navigatorOnLine: boolean | undefined): boolean {
  return navigatorOnLine === false;
}

