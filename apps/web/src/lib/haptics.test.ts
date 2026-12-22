import test from 'node:test';
import assert from 'node:assert/strict';
import { getVibrationPattern, shouldTriggerHaptic } from './haptics.ts';

test('getVibrationPattern returns tactile durations for semantic cues', () => {
  assert.equal(getVibrationPattern('tap'), 8);
  assert.equal(getVibrationPattern('select'), 12);
  assert.deepEqual(getVibrationPattern('success'), [10, 35, 16]);
  assert.deepEqual(getVibrationPattern('error'), [28, 35, 28, 35, 22]);
});

test('shouldTriggerHaptic respects enabled, reduced motion, and browser capability', () => {
  assert.equal(shouldTriggerHaptic({ enabled: true, reducedMotion: false, hasVibrate: true }), true);
  assert.equal(shouldTriggerHaptic({ enabled: false, reducedMotion: false, hasVibrate: true }), false);
  assert.equal(shouldTriggerHaptic({ enabled: true, reducedMotion: true, hasVibrate: true }), false);
  assert.equal(shouldTriggerHaptic({ enabled: true, reducedMotion: false, hasVibrate: false }), false);
});
