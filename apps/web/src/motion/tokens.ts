export type MotionTier = 'ULTRA' | 'HIGH' | 'BALANCED' | 'LOW' | 'STILL';

export const TIER_ORDER: readonly MotionTier[] = ['ULTRA', 'HIGH', 'BALANCED', 'LOW', 'STILL'];

export const MOTION_DURATIONS = {
  instant: 90,
  quick: 160,
  base: 240,
  slow: 420,
  scene: 700,
} as const;

export const MOTION_EASINGS = {
  standard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  enter: 'cubic-bezier(0.16, 1, 0.3, 1)',
  exit: 'cubic-bezier(0.4, 0, 1, 1)',
  linear: 'linear',
} as const;

export interface SpringSpec {
  stiffness: number;
  damping: number;
  mass: number;
  restDelta: number;
  restVelocity: number;
}

export const MOTION_SPRINGS: Record<'press' | 'settle' | 'glide' | 'lean' | 'release', SpringSpec> = {
  press: { stiffness: 520, damping: 34, mass: 0.8, restDelta: 0.0005, restVelocity: 0.0005 },
  settle: { stiffness: 280, damping: 28, mass: 1.0, restDelta: 0.0005, restVelocity: 0.0005 },
  glide: { stiffness: 180, damping: 24, mass: 1.1, restDelta: 0.0005, restVelocity: 0.0005 },
  lean: { stiffness: 240, damping: 22, mass: 1.0, restDelta: 0.0005, restVelocity: 0.0005 },
  release: { stiffness: 320, damping: 26, mass: 0.9, restDelta: 0.0005, restVelocity: 0.0005 },
};

export const DEPTH_SCALE = {
  z0: { px: 0, label: 'Ambient world' },
  z1: { px: 4, label: 'Base ledger surface' },
  z2: { px: 12, label: 'Interactive cards' },
  z3: { px: 24, label: 'Floating controls' },
  z4: { px: 40, label: 'Drawers & modals' },
  z5: { px: 64, label: 'Confirmations & lock' },
} as const;

export const PERSPECTIVE_PX = 1100;
export const MAX_POINTER_TILT_DEG = 12;
export const MAX_SENSOR_TILT_DEG = 6;
export const MAX_ACTIVE_SPRINGS = 40;
export const FIXED_SPRING_STEP_SEC = 1 / 240;

export interface TierConfig {
  tier: MotionTier;
  dprScale: number;
  webglEnabled: boolean;
  springsEnabled: boolean;
  tiltEnabled: boolean;
  maxTiltScale: number;
  label: string;
}

export const TIER_CONFIGS: Record<MotionTier, TierConfig> = {
  ULTRA: {
    tier: 'ULTRA',
    dprScale: 1.0,
    webglEnabled: true,
    springsEnabled: true,
    tiltEnabled: true,
    maxTiltScale: 1.0,
    label: 'Ultra — Full WebGL2 light, springs & touch-lean',
  },
  HIGH: {
    tier: 'HIGH',
    dprScale: 0.9,
    webglEnabled: true,
    springsEnabled: true,
    tiltEnabled: true,
    maxTiltScale: 0.85,
    label: 'High — Balanced WebGL2 & responsive springs',
  },
  BALANCED: {
    tier: 'BALANCED',
    dprScale: 0.75,
    webglEnabled: true,
    springsEnabled: true,
    tiltEnabled: true,
    maxTiltScale: 0.6,
    label: 'Balanced — Scaled canvas & subtle tilt',
  },
  LOW: {
    tier: 'LOW',
    dprScale: 0.6,
    webglEnabled: false,
    springsEnabled: true,
    tiltEnabled: false,
    maxTiltScale: 0,
    label: 'Low — CSS composition & essential springs',
  },
  STILL: {
    tier: 'STILL',
    dprScale: 1.0,
    webglEnabled: false,
    springsEnabled: false,
    tiltEnabled: false,
    maxTiltScale: 0,
    label: 'Still / Calm — Static lit surface, zero motion',
  },
};
