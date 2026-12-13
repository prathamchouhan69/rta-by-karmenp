import React, { useEffect, useMemo, useState } from 'react';
import { Activity, Compass, Cpu, Layers, Sliders, Sparkles, VolumeX } from 'lucide-react';
import { Button, Chip, PageHeader, Panel, SectionHead } from '../ui';
import {
  DEPTH_SCALE,
  MAX_POINTER_TILT_DEG,
  MAX_SENSOR_TILT_DEG,
  MOTION_DURATIONS,
  MOTION_EASINGS,
  MOTION_SPRINGS,
  PERSPECTIVE_PX,
  TIER_ORDER,
  type MotionTier,
} from '../../motion/tokens';
import {
  globalGovernor,
  writeStoredCalmMode,
  type GovernorSnapshot,
} from '../../motion/governor';
import { simulateSpring, springLoop } from '../../motion/spring';
import { computePointerTilt, lowPassSensorTilt, requestGyroPermission, type TiltAngles } from '../../motion/tilt';
import { KarmLogoParticle } from '../components/KarmLogoParticle';
import { QueueSendLoader, RetryStateBanner, WaitingLoader, ZohoSyncLoader } from '../../motion/Loaders';

function detectEmulatedRuntime(): boolean {
  if (typeof navigator === 'undefined') return true;
  return Boolean(navigator.webdriver) || /HeadlessChrome/i.test(navigator.userAgent);
}

export const MotionLabScreen: React.FC = () => {
  const [snap, setSnap] = useState<GovernorSnapshot>(() => globalGovernor.getSnapshot());
  const [activeSpring, setActiveSpring] = useState<keyof typeof MOTION_SPRINGS>('settle');
  const [springProgress, setSpringProgress] = useState(0);
  const [tilt, setTilt] = useState<TiltAngles>({ rotateX: 0, rotateY: 0 });
  const [gyroState, setGyroState] = useState<'off' | 'granted' | 'denied' | 'unsupported'>('off');
  const [heapMb, setHeapMb] = useState<string>('Unavailable');
  const isEmulated = useMemo(() => detectEmulatedRuntime(), []);

  useEffect(() => {
    const unsub = globalGovernor.subscribe(setSnap);
    const id = window.setInterval(() => {
      const perf = performance as Performance & { memory?: { usedJSHeapSize?: number } };
      if (perf.memory?.usedJSHeapSize) {
        setHeapMb(`${(perf.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1)} MB`);
      }
      setSnap(globalGovernor.getSnapshot());
    }, 1000);
    return () => {
      unsub();
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (gyroState !== 'granted' || !snap.config.tiltEnabled) return;
    const onOrientation = (ev: DeviceOrientationEvent) => {
      if (typeof ev.beta === 'number' && typeof ev.gamma === 'number') {
        setTilt((prev) => lowPassSensorTilt(prev, ev.beta ?? 45, ev.gamma ?? 0));
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [gyroState, snap.config.tiltEnabled]);

  const springCurve = useMemo(() => {
    const sim = simulateSpring(0, 1, MOTION_SPRINGS[activeSpring], 1.1, 60);
    const pts = sim.samples.map((v, i) => {
      const x = (i / Math.max(1, sim.samples.length - 1)) * 280;
      const y = 78 - v * 58;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { polyline: pts.join(' '), settledAt: sim.settledAtSec };
  }, [activeSpring]);

  const fireSpring = (name: keyof typeof MOTION_SPRINGS) => {
    setActiveSpring(name);
    const isStill = snap.tier === 'STILL';
    const nextTarget = springProgress > 0.5 ? 0 : 1;
    springLoop.animate(springProgress, nextTarget, name, (v) => setSpringProgress(v), isStill);
  };

  const selectTier = (tier: MotionTier | null) => {
    if (tier !== 'STILL' && snap.signals.calmMode) {
      writeStoredCalmMode(false);
      globalGovernor.updateSignals({ calmMode: false, forcedTier: tier });
      return;
    }
    globalGovernor.updateSignals({ forcedTier: tier });
  };

  const toggleCalm = () => {
    const next = !snap.signals.calmMode;
    writeStoredCalmMode(next);
    globalGovernor.updateSignals({ calmMode: next, forcedTier: null });
  };

  const enableGyro = async () => {
    const res = await requestGyroPermission();
    setGyroState(res);
  };

  const handleCardPointerMove: React.PointerEventHandler<HTMLDivElement> = (ev) => {
    if (!snap.config.tiltEnabled) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const nx = ((ev.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((ev.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    setTilt(computePointerTilt(nx, ny, MAX_POINTER_TILT_DEG * snap.config.maxTiltScale));
  };

  const handleCardPointerLeave = () => {
    setTilt({ rotateX: 0, rotateY: 0 });
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Motion Lab · Physics, depth & quality governor"
        title={
          <>
            Calm physics, <em>strictly bounded</em>.
          </>
        }
        description="Fixed-step 1/240s semi-implicit Euler springs, a 90-frame EMA quality governor (ULTRA to STILL), bounded touch-lean, and a single-draw-call WebGL2 ambient light pass that degrades gracefully to CSS."
        meta={
          <>
            <Chip tone={snap.tier === 'STILL' ? 'amber' : 'cyan'} dot>
              Active tier: {snap.tier}
            </Chip>
            <Chip tone="neutral">
              {snap.config.webglEnabled ? 'WebGL2 ambient active' : 'CSS ambient fallback'}
            </Chip>
            <Chip tone="violet">
              {isEmulated ? 'Headless telemetry (emulated, not representative)' : 'Live browser telemetry'}
            </Chip>
          </>
        }
        actions={
          <Button variant={snap.signals.calmMode ? 'primary' : 'default'} onClick={toggleCalm}>
            <VolumeX size={14} /> {snap.signals.calmMode ? 'Calm mode ON' : 'Enable Calm mode'}
          </Button>
        }
      />

      {/* Governor Tier Switcher & Live Telemetry */}
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-5">
          <SectionHead
            eyebrow="Quality governor"
            title="Switch tier or let the 90-frame EMA adapt."
            action={
              <Button size="sm" variant="ghost" onClick={() => selectTier(null)}>
                Auto
              </Button>
            }
          />
          <div className="mt-4 flex flex-wrap gap-2">
            {TIER_ORDER.map((tier) => {
              const active = snap.tier === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  onClick={() => selectTier(tier)}
                  className={`rounded-xl border px-3.5 py-2 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                  }`}
                >
                  {tier}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[12px] text-[var(--k-t3)]">{snap.config.label}</p>
        </Panel>

        <Panel className="p-5">
          <SectionHead eyebrow="Telemetry" title={isEmulated ? 'Emulated frame stats' : 'Live frame stats'} />
          <div className="mt-3 grid grid-cols-2 gap-3 text-[12px]">
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--k-t3)]">Est. FPS</div>
              <div className="mt-1 k-mono text-[18px] font-semibold text-[var(--k-t1)]">{snap.estimatedFps}</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--k-t3)]">EMA Frame</div>
              <div className="mt-1 k-mono text-[18px] font-semibold text-[var(--k-t1)]">{snap.emaFrameMs} ms</div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--k-t3)]">Draw Calls</div>
              <div className="mt-1 k-mono text-[16px] font-semibold text-[var(--k-t1)]">
                {snap.config.webglEnabled ? '1 / frame' : '0 (CSS)'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--k-t3)]">JS Heap</div>
              <div className="mt-1 k-mono text-[16px] font-semibold text-[var(--k-t1)]">{heapMb}</div>
            </div>
          </div>
          {isEmulated ? (
            <p className="mt-2.5 text-[11px] text-[var(--k-amber)]">
              Measured in headless Chromium — emulated, not representative of real iPhone 16 Pro hardware.
            </p>
          ) : null}
        </Panel>
      </div>

      {/* Fixed-Step Springs & Touch-Lean */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead
            eyebrow="1/240s Fixed-Step Springs"
            title="Test every named spring curve."
            action={<Chip tone="cyan"><Activity size={11} /> {activeSpring}</Chip>}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {(Object.keys(MOTION_SPRINGS) as Array<keyof typeof MOTION_SPRINGS>).map((name) => (
              <Button
                key={name}
                size="sm"
                variant={activeSpring === name ? 'primary' : 'default'}
                onClick={() => fireSpring(name)}
              >
                {name}
              </Button>
            ))}
          </div>

          <div className="mt-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4">
            <div className="relative h-10 overflow-hidden rounded-lg bg-[var(--k-bg)]">
              <div
                className="absolute top-1.5 h-7 w-12 rounded-md bg-[var(--k-cyan)]"
                style={{ left: `calc(${Math.round(springProgress * 82)}% + 4px)` }}
              />
            </div>
            <svg viewBox="0 0 280 90" className="mt-3 h-24 w-full" aria-label={`Spring curve for ${activeSpring}`}>
              <line x1="0" y1="20" x2="280" y2="20" stroke="var(--k-line)" strokeDasharray="3 3" />
              <polyline fill="none" stroke="var(--k-cyan)" strokeWidth="2" points={springCurve.polyline} />
            </svg>
            <div className="flex items-center justify-between text-[11px] text-[var(--k-t3)]">
              <span>
                k={MOTION_SPRINGS[activeSpring].stiffness}, c={MOTION_SPRINGS[activeSpring].damping}, m={MOTION_SPRINGS[activeSpring].mass}
              </span>
              <span>
                Settled at {springCurve.settledAt !== null ? `${springCurve.settledAt.toFixed(2)}s` : '> 1.1s'}
              </span>
            </div>
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead
            eyebrow="Touch-Lean & Opt-in Gyro"
            title="Perspective depth bounded to safe angles."
            action={
              <Button size="sm" onClick={() => void enableGyro()}>
                <Compass size={12} /> Gyro: {gyroState}
              </Button>
            }
          />
          <div
            className="mt-4 flex items-center justify-center py-4"
            style={{ perspective: `${PERSPECTIVE_PX}px` }}
          >
            <div
              onPointerMove={handleCardPointerMove}
              onPointerLeave={handleCardPointerLeave}
              className="w-full max-w-sm cursor-pointer rounded-2xl border border-[var(--k-cyan)]/30 bg-gradient-to-br from-[var(--k-panel)] to-[var(--k-inset)] p-5 shadow-xl transition-transform duration-100"
              style={{
                transform: snap.config.tiltEnabled
                  ? `rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg)`
                  : 'none',
              }}
            >
              <div className="flex items-center justify-between text-[11px] text-[var(--k-cyan)]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sparkles size={13} /> Touch-lean &amp; KARM particle emblem
                </span>
                <span className="k-mono">
                  {tilt.rotateX.toFixed(1)}° / {tilt.rotateY.toFixed(1)}°
                </span>
              </div>
              <div className="mt-3 flex items-center gap-4">
                <div className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-bg)]/80">
                  <KarmLogoParticle
                    size={76}
                    onInteraction={snap.config.tiltEnabled && !snap.signals.calmMode}
                    tilt={tilt}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[var(--k-t1)]">
                    Touch emblem or tilt device
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--k-t3)]">
                    Still at rest; wakes gently on pointer, touch, or opt-in gyro (≤ {MAX_SENSOR_TILT_DEG}°). Disabled cleanly in STILL / Calm mode.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      </div>

      {/* Tokens & Depth Scale */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-5">
          <SectionHead eyebrow="Tokens" title="Durations & easings" action={<Sliders size={14} className="text-[var(--k-t3)]" />} />
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {Object.entries(MOTION_DURATIONS).map(([name, ms]) => (
              <div key={name} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[12px]">
                <span className="font-medium text-[var(--k-t1)]">{name}</span>
                <span className="k-mono text-[var(--k-cyan)]">{ms} ms</span>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-1.5">
            {Object.entries(MOTION_EASINGS).map(([name, curve]) => (
              <div key={name} className="flex items-center justify-between text-[11px] text-[var(--k-t3)]">
                <span className="font-semibold text-[var(--k-t2)]">{name}</span>
                <span className="k-mono">{curve}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="p-5">
          <SectionHead eyebrow="Depth scale" title="z0 to z5 architectural planes" action={<Layers size={14} className="text-[var(--k-t3)]" />} />
          <div className="mt-3 space-y-2">
            {Object.entries(DEPTH_SCALE).map(([level, spec]) => (
              <div key={level} className="flex items-center justify-between rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[12px]">
                <span className="k-mono font-semibold text-[var(--k-violet)]">{level}</span>
                <span className="text-[var(--k-t2)]">{spec.label}</span>
                <span className="k-mono text-[var(--k-t3)]">{spec.px}px</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Accessible Loader Family */}
      <Panel className="p-5">
        <SectionHead
          eyebrow="Accessible Loaders"
          title="Every loader carries role='status', plain text, and a Calm static state."
          action={<Cpu size={14} className="text-[var(--k-t3)]" />}
        />
        <div className="mt-4 flex flex-wrap gap-3">
          <WaitingLoader />
          <ZohoSyncLoader />
          <QueueSendLoader count={2} />
        </div>
        <div className="mt-3">
          <RetryStateBanner
            message="Zoho Books rate limit reached (429)"
            hint="Your draft is safely queued in IndexedDB and will retry automatically."
            onRetry={() => fireSpring('press')}
          />
        </div>
      </Panel>
    </div>
  );
};
