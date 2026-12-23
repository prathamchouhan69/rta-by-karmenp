import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HAPTIC_PREFERENCES,
  normalizeHapticPreferences,
  resolveImpactLevel,
  shouldFireHaptic,
} from './hapticPrefs.ts';

test('normalizeHapticPreferences returns safe defaults for invalid or partial payloads', () => {
  assert.deepEqual(normalizeHapticPreferences(null), DEFAULT_HAPTIC_PREFERENCES);
  assert.deepEqual(normalizeHapticPreferences('bad'), DEFAULT_HAPTIC_PREFERENCES);
  assert.deepEqual(
    normalizeHapticPreferences({ enabled: false, intensity: 'extreme', toggles: { keypad: false } }),
    {
      enabled: false,
      intensity: 'medium',
      toggles: {
        selection: true,
        actions: true,
        notifications: true,
        keypad: false,
      },
    },
  );
});

test('shouldFireHaptic enforces master toggle and per-channel feedback toggles', () => {
  const allOn = normalizeHapticPreferences(DEFAULT_HAPTIC_PREFERENCES);
  assert.equal(shouldFireHaptic(allOn, 'selection'), true);
  assert.equal(shouldFireHaptic(allOn, 'actions'), true);
  assert.equal(shouldFireHaptic(allOn, 'notifications'), true);
  assert.equal(shouldFireHaptic(allOn, 'keypad'), true);

  const masterOff = normalizeHapticPreferences({ enabled: false });
  assert.equal(shouldFireHaptic(masterOff, 'selection'), false);
  assert.equal(shouldFireHaptic(masterOff, 'actions'), false);
  assert.equal(shouldFireHaptic(masterOff, 'notifications'), false);
  assert.equal(shouldFireHaptic(masterOff, 'keypad'), false);

  const selective = normalizeHapticPreferences({
    enabled: true,
    toggles: { selection: false, actions: true, notifications: false, keypad: true },
  });
  assert.equal(shouldFireHaptic(selective, 'selection'), false);
  assert.equal(shouldFireHaptic(selective, 'actions'), true);
  assert.equal(shouldFireHaptic(selective, 'notifications'), false);
  assert.equal(shouldFireHaptic(selective, 'keypad'), true);
});

test('resolveImpactLevel maps intensity preferences monotonically across roles', () => {
  assert.equal(resolveImpactLevel('light', 'soft'), 'light');
  assert.equal(resolveImpactLevel('light', 'standard'), 'light');
  assert.equal(resolveImpactLevel('light', 'strong'), 'medium');

  assert.equal(resolveImpactLevel('medium', 'soft'), 'light');
  assert.equal(resolveImpactLevel('medium', 'standard'), 'medium');
  assert.equal(resolveImpactLevel('medium', 'strong'), 'heavy');

  assert.equal(resolveImpactLevel('heavy', 'soft'), 'medium');
  assert.equal(resolveImpactLevel('heavy', 'standard'), 'heavy');
  assert.equal(resolveImpactLevel('heavy', 'strong'), 'heavy');
});
