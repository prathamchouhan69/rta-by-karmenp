import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampAppBadgeCount,
  computeInstallButtonMode,
  formatOfflineDuration,
  isIosSafariUserAgent,
  isStandaloneDisplayMode,
  shouldShowHeaderOfflineStatus,
} from './pwa-helpers.ts';

test('isStandaloneDisplayMode respects display-mode media query and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplayMode(true, false), true);
  assert.equal(isStandaloneDisplayMode(false, true), true);
  assert.equal(isStandaloneDisplayMode(false, false), false);
});

test('isIosSafariUserAgent detects iPhone, iPad, and touch Mac Safari', () => {
  assert.equal(isIosSafariUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)'), true);
  assert.equal(isIosSafariUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5), true);
  assert.equal(isIosSafariUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0), false);
  assert.equal(isIosSafariUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36'), false);
});

test('computeInstallButtonMode hides when standalone and distinguishes prompt vs guides', () => {
  assert.equal(
    computeInstallButtonMode({ isStandalone: true, hasDeferredPrompt: true, isIos: false }),
    'hidden',
  );
  assert.equal(
    computeInstallButtonMode({ isStandalone: false, hasDeferredPrompt: true, isIos: false }),
    'prompt',
  );
  assert.equal(
    computeInstallButtonMode({ isStandalone: false, hasDeferredPrompt: false, isIos: true }),
    'ios-guide',
  );
  assert.equal(
    computeInstallButtonMode({ isStandalone: false, hasDeferredPrompt: false, isIos: false }),
    'manual-guide',
  );
});

test('clampAppBadgeCount normalizes negative, NaN, and large counts safely', () => {
  assert.equal(clampAppBadgeCount(-2), 0);
  assert.equal(clampAppBadgeCount(Number.NaN), 0);
  assert.equal(clampAppBadgeCount(3.8), 3);
  assert.equal(clampAppBadgeCount(1200), 999);
});

test('formatOfflineDuration formats seconds, minutes, and hours clearly', () => {
  assert.equal(formatOfflineDuration(null, 5000), 'just now');
  assert.equal(formatOfflineDuration(1000, 19_000), '18s');
  assert.equal(formatOfflineDuration(0, 185_000), '3m');
  assert.equal(formatOfflineDuration(0, 3_720_000), '1h 2m');
});

test('shouldShowHeaderOfflineStatus only shows when navigator.onLine is explicitly false', () => {
  assert.equal(shouldShowHeaderOfflineStatus(false), true);
  assert.equal(shouldShowHeaderOfflineStatus(true), false);
  assert.equal(shouldShowHeaderOfflineStatus(undefined), false);
});

