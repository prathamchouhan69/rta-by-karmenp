import React, { useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { globalGovernor, type GovernorSnapshot } from './governor';

export interface KarmParticleLoaderProps {
  /** Animates only while active work is running; settles static on false. */
  active?: boolean;
  size?: number;
  tone?: 'cyan' | 'violet' | 'amber';
  className?: string;
  label?: string;
}

interface OrbitalParticle {
  t: number;
  ribbon: number;
  speed: number;
  spread: number;
  radius: number;
  color: string;
  baseAlpha: number;
}

const TONE_PALETTE: Record<'cyan' | 'violet' | 'amber', readonly [string, string, string, string]> = {
  cyan: ['#22d3ee', '#fbbf68', '#818cf8', '#a78bfa'],
  violet: ['#a78bfa', '#22d3ee', '#fbbf68', '#c4b5fd'],
  amber: ['#fbbf68', '#f59e0b', '#22d3ee', '#a78bfa'],
};

function karmKnotPoint(ribbon: number, angle: number, r: number, tNorm: number): { x: number; y: number; z: number } {
  // 3 braided cosmic orbital ribbons coalescing around KARM's K-diagonal and spine
  if (ribbon === 0) {
    // Vertical spine wave
    const u = Math.sin(angle);
    return {
      x: -r * 0.36 + Math.sin(angle * 2) * r * 0.14,
      y: u * r * 0.82,
      z: Math.cos(angle) * r * 0.45,
    };
  }
  if (ribbon === 1) {
    // Swept ribbon infinity orbit matching cosmic amber/cyan loading swirl
    const x = Math.cos(angle) * r * 0.88;
    const y = Math.sin(angle * 2) * r * 0.48 - Math.cos(angle) * r * 0.14;
    const z = Math.sin(angle) * r * 0.72;
    return { x, y, z };
  }
  // Third tilted K-diagonal ribbon
  const c = Math.cos(angle + tNorm);
  const s = Math.sin(angle + tNorm);
  return {
    x: c * r * 0.76 + s * r * 0.18,
    y: -c * r * 0.42 + s * r * 0.64,
    z: Math.cos(angle * 2) * r * 0.52,
  };
}

function buildParticles(size: number, tone: 'cyan' | 'violet' | 'amber'): OrbitalParticle[] {
  const palette = TONE_PALETTE[tone];
  const count = size >= 44 ? 64 : size >= 28 ? 42 : 28;
  const particles: OrbitalParticle[] = [];
  for (let i = 0; i < count; i += 1) {
    const ribbon = i % 3;
    particles.push({
      t: (i / count) * Math.PI * 2,
      ribbon,
      speed: (0.022 + (i % 5) * 0.005) * (ribbon === 2 ? -1 : 1),
      spread: ((i * 7) % 11) / 11 - 0.5,
      radius: Math.max(0.8, size * (i % 4 === 0 ? 0.048 : 0.032)),
      color: palette[i % palette.length] ?? '#fbbf68',
      baseAlpha: 0.45 + ((i * 3) % 7) * 0.08,
    });
  }
  return particles;
}

export const KarmParticleLoader: React.FC<KarmParticleLoaderProps> = ({
  active = true,
  size = 24,
  tone = 'amber',
  className = '',
  label,
}) => {
  const { reducedMotion } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [still, setStill] = React.useState(() => globalGovernor.getSnapshot().tier === 'STILL');

  useEffect(() => {
    const sync = (snap: GovernorSnapshot) => setStill(snap.tier === 'STILL');
    return globalGovernor.subscribe(sync);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    canvas.width = Math.max(1, Math.round(size * dpr));
    canvas.height = Math.max(1, Math.round(size * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const orbitR = size * 0.42;
    const particles = buildParticles(size, tone);
    const shouldAnimate =
      active &&
      !reducedMotion &&
      !still &&
      !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const drawFrame = (timeMs: number, animate: boolean) => {
      ctx.clearRect(0, 0, size, size);
      const t = timeMs * 0.0018;

      // Subtle core luminescence (amber / cyan / violet blend matching Video 13)
      const coreGlow = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, size * 0.48);
      if (tone === 'amber') {
        coreGlow.addColorStop(0, 'rgba(251, 191, 104, 0.28)');
        coreGlow.addColorStop(0.55, 'rgba(34, 211, 238, 0.08)');
      } else if (tone === 'violet') {
        coreGlow.addColorStop(0, 'rgba(167, 139, 250, 0.28)');
        coreGlow.addColorStop(0.55, 'rgba(251, 191, 104, 0.08)');
      } else {
        coreGlow.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
        coreGlow.addColorStop(0.55, 'rgba(251, 191, 104, 0.08)');
      }
      coreGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Depth-sorted swirling ribbon particles
      const projected = particles.map((p, idx) => {
        const angle = p.t + (animate ? t * (1 + p.ribbon * 0.25) * (p.ribbon === 2 ? -1 : 1) : 0);
        const pos = karmKnotPoint(p.ribbon, angle, orbitR, animate ? t * 0.35 : 0);
        const depth = (pos.z + orbitR) / (orbitR * 2);
        const px = cx + pos.x + p.spread * size * 0.06;
        const py = cy + pos.y + Math.cos(angle * 3 + idx) * size * 0.025;
        return {
          px,
          py,
          z: pos.z,
          r: p.radius * (0.65 + depth * 0.65),
          alpha: Math.min(1, p.baseAlpha * (0.45 + depth * 0.68)),
          color: p.color,
        };
      });

      projected.sort((a, b) => a.z - b.z);

      for (const pt of projected) {
        ctx.globalAlpha = pt.alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.px, pt.py, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (!shouldAnimate) {
      drawFrame(0, false);
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      drawFrame(now, true);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [active, reducedMotion, size, still, tone]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      style={{ width: size, height: size, display: 'block', flexShrink: 0 }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
};

export default KarmParticleLoader;
