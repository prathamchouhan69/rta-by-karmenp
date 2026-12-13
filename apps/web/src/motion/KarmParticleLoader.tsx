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

interface LoaderDot {
  hx: number;
  hy: number;
  phase: number;
  amp: number;
  r: number;
  color: string;
}

const TONE_PALETTE: Record<'cyan' | 'violet' | 'amber', readonly [string, string, string]> = {
  cyan: ['#22d3ee', '#818cf8', '#a78bfa'],
  violet: ['#a78bfa', '#22d3ee', '#fbbf68'],
  amber: ['#fbbf68', '#22d3ee', '#a78bfa'],
};

function buildKarmLoaderDots(size: number, tone: 'cyan' | 'violet' | 'amber'): LoaderDot[] {
  const palette = TONE_PALETTE[tone];
  const scale = size / 100;
  const strokes: Array<{ x1: number; y1: number; x2: number; y2: number; count: number }> = [
    { x1: 27, y1: 20, x2: 27, y2: 80, count: 10 },
    { x1: 27, y1: 50, x2: 73, y2: 22, count: 9 },
    { x1: 44, y1: 43, x2: 73, y2: 78, count: 8 },
  ];

  const dots: LoaderDot[] = [];
  let idx = 0;

  for (const stroke of strokes) {
    for (let step = 0; step <= stroke.count; step += 1) {
      const t = step / stroke.count;
      const hx = (stroke.x1 + (stroke.x2 - stroke.x1) * t) * scale;
      const hy = (stroke.y1 + (stroke.y2 - stroke.y1) * t) * scale;
      const color = palette[idx % palette.length] ?? '#22d3ee';
      dots.push({
        hx,
        hy,
        phase: idx * 0.42,
        amp: Math.max(0.9, size * 0.048),
        r: Math.max(1.05, size * 0.044) * (step === 0 || step === stroke.count ? 1.15 : 0.92),
        color,
      });
      idx += 1;
    }
  }

  return dots;
}

export const KarmParticleLoader: React.FC<KarmParticleLoaderProps> = ({
  active = true,
  size = 22,
  tone = 'cyan',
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

    const dots = buildKarmLoaderDots(size, tone);
    const shouldAnimate =
      active &&
      !reducedMotion &&
      !still &&
      !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const draw = (timeMs: number, animateFrame: boolean) => {
      ctx.clearRect(0, 0, size, size);
      const t = timeMs * 0.0055;
      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        if (!d) continue;
        const offsetX = animateFrame ? Math.cos(t + d.phase) * d.amp : 0;
        const offsetY = animateFrame ? Math.sin(t * 1.18 + d.phase) * d.amp : 0;
        const alpha = animateFrame ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.35 + d.phase)) : 0.92;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.hx + offsetX, d.hy + offsetY, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (!shouldAnimate) {
      draw(0, false);
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      draw(now, true);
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
