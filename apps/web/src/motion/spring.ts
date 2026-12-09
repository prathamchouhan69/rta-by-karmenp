import {
  FIXED_SPRING_STEP_SEC,
  MAX_ACTIVE_SPRINGS,
  MOTION_SPRINGS,
  type SpringSpec,
} from './tokens';

export interface SpringState {
  value: number;
  velocity: number;
  target: number;
  settled: boolean;
}

/**
 * Pure single fixed-step semi-implicit Euler integration (dt = 1/240 s).
 * Guarantees unconditional stability and monotonic energy decay for positive k, c, m.
 */
export function stepSpringFixed(state: SpringState, spec: SpringSpec, dt = FIXED_SPRING_STEP_SEC): SpringState {
  const displacement = state.value - state.target;
  const springForce = -spec.stiffness * displacement;
  const dampingForce = -spec.damping * state.velocity;
  const acceleration = (springForce + dampingForce) / spec.mass;

  // Semi-implicit Euler: update velocity first, then position with new velocity.
  const nextVelocity = state.velocity + acceleration * dt;
  const nextValue = state.value + nextVelocity * dt;

  const energy =
    0.5 * spec.stiffness * (nextValue - state.target) ** 2 +
    0.5 * spec.mass * nextVelocity ** 2;

  const isSettled =
    Math.abs(nextValue - state.target) <= spec.restDelta &&
    Math.abs(nextVelocity) <= spec.restVelocity &&
    energy <= 1e-4;

  if (isSettled) {
    return {
      value: state.target,
      velocity: 0,
      target: state.target,
      settled: true,
    };
  }

  return {
    value: nextValue,
    velocity: nextVelocity,
    target: state.target,
    settled: false,
  };
}

/**
 * Advances a spring over a variable frame delta by subdividing into fixed 1/240 s substeps.
 * Clamps incoming frame delta to 100ms to prevent explosions after tab backgrounding.
 */
export function advanceSpring(state: SpringState, spec: SpringSpec, frameDeltaSec: number): SpringState {
  const clamped = Math.min(0.1, Math.max(0, frameDeltaSec));
  if (clamped === 0 || state.settled) return state;

  let current = state;
  let remaining = clamped;
  while (remaining > 1e-9 && !current.settled) {
    const step = Math.min(FIXED_SPRING_STEP_SEC, remaining);
    current = stepSpringFixed(current, spec, step);
    remaining -= step;
  }
  return current;
}

/**
 * Deterministic multi-step simulation helper (used by tests & Motion Lab curve visualizers).
 */
export function simulateSpring(
  from: number,
  to: number,
  spec: SpringSpec,
  durationSec = 1.2,
  sampleFps = 60,
): { samples: number[]; settledAtSec: number | null; finalState: SpringState } {
  let state: SpringState = { value: from, velocity: 0, target: to, settled: from === to };
  const samples: number[] = [from];
  const stepSec = 1 / sampleFps;
  const totalSteps = Math.max(1, Math.ceil(durationSec * sampleFps));
  let settledAtSec: number | null = state.settled ? 0 : null;

  for (let i = 1; i <= totalSteps; i += 1) {
    state = advanceSpring(state, spec, stepSec);
    samples.push(state.value);
    if (state.settled && settledAtSec === null) {
      settledAtSec = i * stepSec;
    }
  }
  return { samples, settledAtSec, finalState: state };
}

interface ActiveSpringHandle {
  id: number;
  state: SpringState;
  spec: SpringSpec;
  onUpdate: (value: number, settled: boolean) => void;
}

/**
 * Single global rAF spring coordinator capped at MAX_ACTIVE_SPRINGS (40).
 */
class GlobalSpringLoop {
  private active = new Map<number, ActiveSpringHandle>();
  private nextId = 1;
  private rafId: number | null = null;
  private lastTs = 0;

  get activeCount(): number {
    return this.active.size;
  }

  animate(
    from: number,
    to: number,
    preset: keyof typeof MOTION_SPRINGS | SpringSpec,
    onUpdate: (value: number, settled: boolean) => void,
    instant = false,
  ): () => void {
    if (instant || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      onUpdate(to, true);
      return () => {};
    }

    // Enforce hard active element cap by settling oldest spring if cap exceeded.
    if (this.active.size >= MAX_ACTIVE_SPRINGS) {
      const oldestKey = this.active.keys().next().value;
      if (oldestKey !== undefined) {
        const oldest = this.active.get(oldestKey);
        this.active.delete(oldestKey);
        if (oldest) oldest.onUpdate(oldest.state.target, true);
      }
    }

    const spec = typeof preset === 'string' ? MOTION_SPRINGS[preset] : preset;
    const id = this.nextId++;
    this.active.set(id, {
      id,
      state: { value: from, velocity: 0, target: to, settled: false },
      spec,
      onUpdate,
    });
    this.ensureLoop();

    return () => {
      this.active.delete(id);
      if (this.active.size === 0 && this.rafId !== null) {
        window.cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    };
  }

  private ensureLoop() {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const dtSec = Math.min(0.1, Math.max(0.001, (now - this.lastTs) / 1000));
      this.lastTs = now;

      for (const [id, handle] of this.active.entries()) {
        handle.state = advanceSpring(handle.state, handle.spec, dtSec);
        handle.onUpdate(handle.state.value, handle.state.settled);
        if (handle.state.settled) {
          this.active.delete(id);
        }
      }

      if (this.active.size > 0) {
        this.rafId = window.requestAnimationFrame(tick);
      } else {
        this.rafId = null;
      }
    };
    this.rafId = window.requestAnimationFrame(tick);
  }
}

export const springLoop = new GlobalSpringLoop();
