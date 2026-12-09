import { TIER_CONFIGS, TIER_ORDER, type MotionTier, type TierConfig } from './tokens';

const TIER_STORAGE_KEY = 'rta_motion_tier_v1';
const CALM_STORAGE_KEY = 'rta_calm_mode_v1';

export interface GovernorSignals {
  prefersReducedMotion: boolean;
  calmMode: boolean;
  hidden: boolean;
  lowBatteryUnplugged: boolean;
  forcedTier: MotionTier | null;
}

export interface GovernorSnapshot {
  tier: MotionTier;
  config: TierConfig;
  emaFrameMs: number;
  estimatedFps: number;
  signals: GovernorSignals;
  lastTransitionAtMs: number;
  goodWindowStartMs: number | null;
  frameSamples: number;
}

export class QualityGovernor {
  private tier: MotionTier;
  private emaFrameMs = 16.67;
  private lastTransitionAtMs = 0;
  private goodWindowStartMs: number | null = null;
  private frameSamples = 0;
  private signals: GovernorSignals;
  private listeners = new Set<(snap: GovernorSnapshot) => void>();

  // 90-frame EMA smoothing factor: alpha = 2 / (N + 1)
  private readonly emaAlpha = 2 / 91;
  private readonly stepUpGoodMs = 12_000;
  private readonly stepUpHoldMs = 20_000;

  constructor(initialTier: MotionTier = 'HIGH', signals?: Partial<GovernorSignals>) {
    this.tier = initialTier;
    this.signals = {
      prefersReducedMotion: false,
      calmMode: false,
      hidden: false,
      lowBatteryUnplugged: false,
      forcedTier: null,
      ...signals,
    };
    this.applyImmediateConstraints(0);
  }

  private effectiveTier(): MotionTier {
    if (
      this.signals.prefersReducedMotion ||
      this.signals.calmMode ||
      this.signals.hidden ||
      this.signals.lowBatteryUnplugged
    ) {
      return 'STILL';
    }
    if (this.signals.forcedTier) return this.signals.forcedTier;
    return this.tier;
  }

  private applyImmediateConstraints(nowMs: number) {
    if (
      this.signals.prefersReducedMotion ||
      this.signals.calmMode ||
      this.signals.hidden ||
      this.signals.lowBatteryUnplugged
    ) {
      this.goodWindowStartMs = null;
      this.lastTransitionAtMs = nowMs;
    }
  }

  updateSignals(patch: Partial<GovernorSignals>, nowMs = Date.now()): GovernorSnapshot {
    this.signals = { ...this.signals, ...patch };
    this.applyImmediateConstraints(nowMs);
    this.emit();
    return this.getSnapshot();
  }

  /**
   * Feeds a measured frame duration (ms) into the 90-frame EMA and updates the tier
   * with asymmetric step-down (fast protection) and step-up hysteresis (12s good + 20s hold).
   */
  recordFrame(frameDurationMs: number, nowMs: number): GovernorSnapshot {
    const clamped = Math.min(120, Math.max(4, frameDurationMs));
    this.frameSamples += 1;
    this.emaFrameMs =
      this.frameSamples === 1
        ? clamped
        : this.emaFrameMs + this.emaAlpha * (clamped - this.emaFrameMs);

    if (
      this.signals.prefersReducedMotion ||
      this.signals.calmMode ||
      this.signals.hidden ||
      this.signals.lowBatteryUnplugged ||
      this.signals.forcedTier
    ) {
      return this.getSnapshot();
    }

    const currentIdx = TIER_ORDER.indexOf(this.tier);

    // Sustained ~30fps (Low Power Mode) or severe frame drops -> step down quickly
    if (this.frameSamples >= 30 && this.emaFrameMs >= 31) {
      if (this.tier !== 'STILL') {
        this.tier = 'STILL';
        this.lastTransitionAtMs = nowMs;
        this.goodWindowStartMs = null;
        this.emit();
      }
      return this.getSnapshot();
    }

    if (this.frameSamples >= 25 && this.emaFrameMs > 25 && currentIdx < TIER_ORDER.indexOf('LOW')) {
      this.tier = 'LOW';
      this.lastTransitionAtMs = nowMs;
      this.goodWindowStartMs = null;
      this.emit();
      return this.getSnapshot();
    }

    if (this.frameSamples >= 25 && this.emaFrameMs > 19.5 && currentIdx < TIER_ORDER.indexOf('BALANCED')) {
      this.tier = 'BALANCED';
      this.lastTransitionAtMs = nowMs;
      this.goodWindowStartMs = null;
      this.emit();
      return this.getSnapshot();
    }

    // Step up only after 12s of sustained good frames AND >=20s since last transition
    const isGoodFrame = this.emaFrameMs <= 16.2;
    if (isGoodFrame && currentIdx > 0) {
      if (this.goodWindowStartMs === null) {
        this.goodWindowStartMs = nowMs;
      } else if (
        nowMs - this.goodWindowStartMs >= this.stepUpGoodMs &&
        nowMs - this.lastTransitionAtMs >= this.stepUpHoldMs
      ) {
        this.tier = TIER_ORDER[currentIdx - 1];
        this.lastTransitionAtMs = nowMs;
        this.goodWindowStartMs = null;
        this.persistBestTier(this.tier);
        this.emit();
      }
    } else if (!isGoodFrame) {
      this.goodWindowStartMs = null;
    }

    return this.getSnapshot();
  }

  getSnapshot(): GovernorSnapshot {
    const activeTier = this.effectiveTier();
    return {
      tier: activeTier,
      config: TIER_CONFIGS[activeTier],
      emaFrameMs: Number(this.emaFrameMs.toFixed(2)),
      estimatedFps: Math.max(1, Math.min(120, Math.round(1000 / Math.max(1, this.emaFrameMs)))),
      signals: { ...this.signals },
      lastTransitionAtMs: this.lastTransitionAtMs,
      goodWindowStartMs: this.goodWindowStartMs,
      frameSamples: this.frameSamples,
    };
  }

  subscribe(fn: (snap: GovernorSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }

  private persistBestTier(tier: MotionTier) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(TIER_STORAGE_KEY, tier);
    } catch {
      // Storage unavailable
    }
  }
}

export function readStoredCalmMode(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(CALM_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeStoredCalmMode(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALM_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

function readStoredBestTier(): MotionTier {
  if (typeof window === 'undefined') return 'HIGH';
  try {
    const raw = window.localStorage.getItem(TIER_STORAGE_KEY);
    if (raw && (TIER_ORDER as readonly string[]).includes(raw)) {
      return raw as MotionTier;
    }
  } catch {
    // ignore
  }
  return 'HIGH';
}

export const globalGovernor = new QualityGovernor(readStoredBestTier(), {
  calmMode: readStoredCalmMode(),
  prefersReducedMotion:
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  hidden: typeof document !== 'undefined' ? document.hidden : false,
});

// Wire live browser environment listeners once in browser environments
if (typeof window !== 'undefined') {
  const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  mql?.addEventListener?.('change', (ev) => {
    globalGovernor.updateSignals({ prefersReducedMotion: ev.matches });
  });
  document.addEventListener('visibilitychange', () => {
    globalGovernor.updateSignals({ hidden: document.hidden });
  });
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{
      level: number;
      charging: boolean;
      addEventListener?: (name: string, fn: () => void) => void;
    }>;
  };
  if (typeof nav.getBattery === 'function') {
    nav.getBattery().then((battery) => {
      const syncBattery = () => {
        globalGovernor.updateSignals({
          lowBatteryUnplugged: !battery.charging && battery.level < 0.15,
        });
      };
      syncBattery();
      battery.addEventListener?.('levelchange', syncBattery);
      battery.addEventListener?.('chargingchange', syncBattery);
    }).catch(() => {});
  }
}
