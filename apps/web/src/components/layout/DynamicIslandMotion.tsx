import React, { useEffect, useRef } from 'react';
import { globalGovernor } from '../../motion/governor';

interface MotionProps {
  active?: boolean;
  intense?: boolean;
  offline?: boolean;
  reducedMotion?: boolean;
  lightTheme?: boolean;
  size?: number;
}

/**
 * 2D + 3D Motion Graphic for FLUX (Left of Dynamic Island).
 * Uses deltaTime-normalized rotation (consistent speed on 60Hz and 120Hz displays)
 * and clamps DPR to 2x for crisp rendering without excess GPU load.
 */
export const FluxMotionOrb: React.FC<MotionProps> = ({
  active = true,
  intense = false,
  offline = false,
  reducedMotion = false,
  lightTheme = false,
  size = 28,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const cyanColor = lightTheme ? '#0d7c8f' : '#38ccdc';
    const violetColor = lightTheme ? '#5a42c4' : '#9d86f5';
    const amberColor = lightTheme ? '#9e5d10' : '#dda256';
    const coreColor = offline ? amberColor : lightTheme ? '#0f172a' : '#eef3fc';

    const particles = Array.from({ length: 14 }, (_, idx) => ({
      angle: (idx / 14) * Math.PI * 2,
      radius: 3 + (idx % 4) * 2.3,
      // Radians per second (matches prior 60fps angular velocity consistently across refresh rates)
      speedRadPerSec: (0.025 + (idx % 3) * 0.012) * 60 * (idx % 2 === 0 ? 1 : -1),
      dotSize: idx % 3 === 0 ? 1.8 : 1.15,
      color: offline ? amberColor : idx % 2 === 0 ? cyanColor : violetColor,
    }));

    const drawFrame = (tMs: number, dtSec: number) => {
      ctx.clearRect(0, 0, size, size);
      const boost = intense ? 2.4 : 1;

      // Glowing core
      const coreRadius = 3.2 + (reducedMotion || !active ? 0 : Math.sin(tMs * 0.005 * boost) * 0.8);
      const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, size * 0.46);
      grad.addColorStop(
        0,
        offline
          ? 'rgba(221, 162, 86, 0.9)'
          : lightTheme
            ? 'rgba(13, 124, 143, 0.72)'
            : 'rgba(56,204,220,0.95)',
      );
      grad.addColorStop(
        0.45,
        offline
          ? 'rgba(221, 162, 86, 0.28)'
          : lightTheme
            ? 'rgba(90, 66, 196, 0.30)'
            : 'rgba(157, 134, 245, 0.42)',
      );
      grad.addColorStop(1, 'rgba(110, 76, 224, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = coreColor;
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2D orbital particles
      for (const p of particles) {
        if (!reducedMotion && active) {
          p.angle += p.speedRadPerSec * boost * dtSec;
        }
        const rx = cx + Math.cos(p.angle) * p.radius;
        const ry = cy + Math.sin(p.angle) * (p.radius * 0.82);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        ctx.arc(rx, ry, p.dotSize, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (reducedMotion || !active) {
      drawFrame(0, 0);
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    const loop = (now: number) => {
      if (document.hidden) {
        lastNow = now;
        rafId = 0;
        return;
      }
      const dtMs = Math.max(0, Math.min(100, now - lastNow));
      lastNow = now;
      if (dtMs > 0) {
        globalGovernor.recordFrame(dtMs, now);
      }
      drawFrame(now, dtMs / 1000);
      rafId = requestAnimationFrame(loop);
    };

    const onVisibility = () => {
      if (!document.hidden && rafId === 0) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [active, intense, offline, reducedMotion, lightTheme, size]);

  const ringColor = offline
    ? lightTheme
      ? 'rgba(158, 93, 16, 0.65)'
      : 'rgba(221, 162, 86, 0.72)'
    : lightTheme
      ? 'rgba(13, 124, 143, 0.68)'
      : 'rgba(56,204,220,0.78)';
  const ringViolet = offline
    ? lightTheme
      ? 'rgba(158, 93, 16, 0.45)'
      : 'rgba(221, 162, 86, 0.52)'
    : lightTheme
      ? 'rgba(90, 66, 196, 0.58)'
      : 'rgba(157, 134, 245, 0.74)';

  return (
    <div
      className="relative shrink-0"
      style={{
        width: size,
        height: size,
        perspective: '180px',
        transformStyle: 'preserve-3d',
      }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block' }} />
      {/* 3D Gyroscope Orbital Rings */}
      <div
        className={reducedMotion || !active ? '' : 'k-orbit-x'}
        style={{
          position: 'absolute',
          inset: '2px',
          borderRadius: '999px',
          border: `1.3px solid ${ringColor}`,
          transformStyle: 'preserve-3d',
          animationDuration: intense ? '1.8s' : '4.2s',
          pointerEvents: 'none',
        }}
      />
      <div
        className={reducedMotion || !active ? '' : 'k-orbit-y'}
        style={{
          position: 'absolute',
          inset: '3px',
          borderRadius: '999px',
          border: `1.2px solid ${ringViolet}`,
          transformStyle: 'preserve-3d',
          animationDuration: intense ? '2.4s' : '5.4s',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
};

