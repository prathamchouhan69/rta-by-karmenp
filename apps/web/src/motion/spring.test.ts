import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { advanceSpring, simulateSpring, stepSpringFixed } from './spring';
import { QualityGovernor } from './governor';
import { computePointerTilt, lowPassSensorTilt } from './tilt';
import { MAX_POINTER_TILT_DEG, MAX_SENSOR_TILT_DEG, MOTION_SPRINGS } from './tokens';

describe('motion physics springs', () => {
  it('converges every named spring smoothly to target without divergence', () => {
    for (const [name, spec] of Object.entries(MOTION_SPRINGS)) {
      const result = simulateSpring(0, 1, spec, 2.0, 60);
      assert.equal(result.finalState.settled, true, `Spring "${name}" did not settle within 2.0s`);
      assert.equal(result.finalState.value, 1, `Spring "${name}" final value mismatch`);
      assert.equal(result.finalState.velocity, 0, `Spring "${name}" final velocity not zero`);
      assert.ok(result.samples.every((v) => Number.isFinite(v) && Math.abs(v) < 2), `Spring "${name}" overshot excessively`);
    }
  });

  it('maintains monotonic energy decay across fixed 1/240s steps', () => {
    const spec = MOTION_SPRINGS.settle;
    let state = { value: 0, velocity: 0, target: 1, settled: false };
    const energyOf = (s: typeof state) =>
      0.5 * spec.stiffness * (s.value - s.target) ** 2 + 0.5 * spec.mass * s.velocity ** 2;

    let prevEnergy = energyOf(state);
    for (let i = 0; i < 120; i += 1) {
      state = stepSpringFixed(state, spec);
      const nextEnergy = energyOf(state);
      assert.ok(nextEnergy <= prevEnergy + 1e-6, `Energy grew at step ${i}: ${prevEnergy} -> ${nextEnergy}`);
      prevEnergy = nextEnergy;
    }
  });

  it('clamps huge frame deltas safely (background tab resume)', () => {
    const state = advanceSpring(
      { value: 0, velocity: 0, target: 1, settled: false },
      MOTION_SPRINGS.press,
      10.0,
    );
    assert.ok(Number.isFinite(state.value) && Math.abs(state.value) < 2);
  });
});

describe('quality governor hysteresis & calm fallback', () => {
  it('drops immediately to STILL on prefers-reduced-motion, Calm mode, low battery, or hidden tab', () => {
    const gov = new QualityGovernor('ULTRA');
    assert.equal(gov.getSnapshot().tier, 'ULTRA');

    assert.equal(gov.updateSignals({ prefersReducedMotion: true }, 1000).tier, 'STILL');
    assert.equal(gov.updateSignals({ prefersReducedMotion: false }, 2000).tier, 'ULTRA');

    assert.equal(gov.updateSignals({ calmMode: true }, 3000).tier, 'STILL');
    assert.equal(gov.updateSignals({ calmMode: false }, 4000).tier, 'ULTRA');

    assert.equal(gov.updateSignals({ lowBatteryUnplugged: true }, 5000).tier, 'STILL');
    assert.equal(gov.updateSignals({ lowBatteryUnplugged: false, hidden: true }, 6000).tier, 'STILL');
    assert.equal(gov.updateSignals({ hidden: false }, 7000).tier, 'ULTRA');
  });

  it('steps down on sustained slow frames and avoids flip-flopping before 20s hold + 12s good window', () => {
    const gov = new QualityGovernor('HIGH');
    let t = 0;
    // Feed 50 slow frames (~28ms each) -> should step down to LOW
    for (let i = 0; i < 50; i += 1) {
      t += 28;
      gov.recordFrame(28, t);
    }
    assert.equal(gov.getSnapshot().tier, 'LOW');

    // Feed 6 seconds of fast 14ms frames -> must NOT step up yet (hysteresis)
    for (let i = 0; i < 420; i += 1) {
      t += 14;
      gov.recordFrame(14, t);
    }
    assert.equal(gov.getSnapshot().tier, 'LOW');

    // Continue fast 14ms frames past 20s hold + 12s good -> steps up one tier to BALANCED
    for (let i = 0; i < 1600; i += 1) {
      t += 14;
      gov.recordFrame(14, t);
    }
    assert.equal(gov.getSnapshot().tier, 'BALANCED');
  });
});

describe('tilt bounds & low-pass sensor filter', () => {
  it('clamps pointer tilt strictly to <= 12 degrees', () => {
    const extreme = computePointerTilt(5, -5, 25);
    assert.ok(Math.abs(extreme.rotateX) <= MAX_POINTER_TILT_DEG);
    assert.ok(Math.abs(extreme.rotateY) <= MAX_POINTER_TILT_DEG);
  });

  it('smooths and clamps sensor gyro tilt strictly to <= 6 degrees', () => {
    const initial = { rotateX: 0, rotateY: 0 };
    const filtered = lowPassSensorTilt(initial, 180, -180, 0.14);
    assert.ok(Math.abs(filtered.rotateX) <= MAX_SENSOR_TILT_DEG);
    assert.ok(Math.abs(filtered.rotateY) <= MAX_SENSOR_TILT_DEG);
    // Low-pass step should move only a small fraction of the full range in one sample
    assert.ok(Math.abs(filtered.rotateX) < 1.5);
  });
});
