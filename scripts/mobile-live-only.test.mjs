import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../apps/mobile/App.tsx', import.meta.url), 'utf8');
const store = readFileSync(new URL('../apps/mobile/src/data/mobileStore.ts', import.meta.url), 'utf8');
const settings = readFileSync(new URL('../apps/mobile/src/screens/MoreSettingsScreen.tsx', import.meta.url), 'utf8');

test('mobile startup never hydrates cached or demo figures before live load', () => {
  assert.match(app, /useState<MobileAppData>\(DEFAULT_MOBILE_DATA\)/);
  assert.match(app, /const result = await loadLiveMobileWorkspace\(apiBaseUrl\)/);
  assert.equal(/loadCachedMobileData\(\)/.test(app), false, 'startup must not hydrate cached figures');
  assert.match(app, /Loading live Karm Enterprises workspace/);
  assert.match(app, /Live workspace unavailable/);
  assert.match(app, /Karm Enterprises workspace is empty/);
  assert.match(app, /no demo figures are shown/);
});

test('empty default workspace does not invent a cash balance', () => {
  assert.match(store, /cashBalanceInr:\s*null/);
  assert.match(store, /receivablesInr:\s*0/);
  assert.match(store, /export const PRESET_API_URLS/);
  assert.match(store, /https:\/\/karm-os\.onrender\.com/);
});

test('changing backend host clears cached data and queued writes', () => {
  assert.match(store, /AsyncStorage\.multiRemove\(\[DATA_CACHE_KEY, QUEUE_KEY\]\)/);
  assert.match(store, /function saveApiBaseUrl/);
  assert.match(store, /function loadApiBaseUrl/);
  assert.match(app, /await clearCachedMobileData\(\)/);
  assert.match(settings, /Clear Local Data/i);
});
