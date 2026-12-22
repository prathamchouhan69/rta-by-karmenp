import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateGoogleSyncState,
  evaluateZohoSyncState,
  formatRelativeSyncAge,
} from './sync-state.ts';

test('evaluateZohoSyncState reports honest live, degraded, offline, and disconnected states', () => {
  assert.equal(
    evaluateZohoSyncState({ isOnline: false, source: 'live', ledgerConnected: true }).level,
    'offline',
  );
  assert.equal(
    evaluateZohoSyncState({ isOnline: true, source: 'live', ledgerConnected: true, zohoError4xx: 2 }).level,
    'degraded',
  );
  const live = evaluateZohoSyncState({
    isOnline: true,
    source: 'live',
    ledgerConnected: true,
    dc: 'in',
    writeEnabled: false,
  });
  assert.equal(live.level, 'live');
  assert.equal(live.tone, 'cyan');
  assert.match(live.detail, /DC IN/);
  assert.match(live.detail, /Read-only/);

  assert.equal(
    evaluateZohoSyncState({ isOnline: true, source: 'practice', ledgerConnected: false }).level,
    'practice',
  );
  assert.equal(
    evaluateZohoSyncState({ isOnline: true, source: 'demo', ledgerConnected: false }).level,
    'disconnected',
  );
});

test('evaluateGoogleSyncState reflects token freshness and offline status', () => {
  const now = 1_700_000_000_000;
  assert.equal(evaluateGoogleSyncState({ isOnline: false, hasToken: true }).level, 'offline');
  assert.equal(evaluateGoogleSyncState({ isOnline: true, hasToken: false }).level, 'not_connected');
  assert.equal(
    evaluateGoogleSyncState({ isOnline: true, hasToken: false, userEmail: 'ops@karm.in' }).level,
    'expired',
  );
  assert.equal(
    evaluateGoogleSyncState({
      isOnline: true,
      hasToken: true,
      userEmail: 'ops@karm.in',
      expiresAtMs: now + 120_000,
      nowMs: now,
    }).level,
    'expiring',
  );
  const connected = evaluateGoogleSyncState({
    isOnline: true,
    hasToken: true,
    userEmail: 'ops@karm.in',
    lastSyncedAt: new Date(now - 90_000).toISOString(),
    nowMs: now,
  });
  assert.equal(connected.level, 'connected');
  assert.match(connected.detail, /1m ago/);
});

test('formatRelativeSyncAge formats elapsed sync times cleanly', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeSyncAge(null, now), 'Not synced yet');
  assert.equal(formatRelativeSyncAge(new Date(now - 5_000).toISOString(), now), 'just now');
  assert.equal(formatRelativeSyncAge(new Date(now - 45_000).toISOString(), now), '45s ago');
  assert.equal(formatRelativeSyncAge(new Date(now - 5 * 60_000).toISOString(), now), '5m ago');
  assert.equal(formatRelativeSyncAge(new Date(now - 75 * 60_000).toISOString(), now), '1h 15m ago');
});
