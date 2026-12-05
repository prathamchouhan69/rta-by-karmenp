import React, { useEffect, useRef } from 'react';

interface MotionProps {
  active?: boolean;
  intense?: boolean;
  offline?: boolean;
  reducedMotion?: boolean;
  size?: number;
}

/**
 * 2D + 3D Motion Graphic for FLUX (Left of Dynamic Island).
 * Combines 3D CSS perspective orbital rings with a 2D HTML5 canvas swirl particle field.
 */
export const FluxMotionOrb: React.FC<MotionProps> = ({
  active = true,
  intense = false,
  offline = false,
  reducedMotion = false,
  size = 28,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const particles = Array.from({ length: 14 }, (_, idx) => ({
      angle: (idx / 14) * Math.PI * 2,
      radius: 3 + (idx % 4) * 2.3,
      speed: (0.025 + (idx % 3) * 0.012) * (idx % 2 === 0 ? 1 : -1),
      dotSize: idx % 3 === 0 ? 1.8 : 1.15,
      color: offline ? '#f59e0b' : idx % 2 === 0 ? '#22d3ee' : '#a78bfa',
    }));

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, size, size);
      const boost = intense ? 2.4 : 1;

      // Glowing core
      const coreRadius = 3.2 + (reducedMotion ? 0 : Math.sin(t * 0.005 * boost) * 0.8);
      const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, size * 0.46);
      grad.addColorStop(0, offline ? 'rgba(251, 191, 36, 0.95)' : 'rgba(34, 211, 238, 0.95)');
      grad.addColorStop(0.45, offline ? 'rgba(245, 158, 11, 0.35)' : 'rgba(167, 139, 250, 0.35)');
      grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.46, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = offline ? '#fbbf24' : '#e0faff';
      ctx.beginPath();
      ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2D orbital particles
      for (const p of particles) {
        if (!reducedMotion && active) {
          p.angle += p.speed * boost;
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
      drawFrame(0);
      return;
    }

    let rafId = 0;
    const loop = (now: number) => {
      drawFrame(now);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [active, intense, offline, reducedMotion, size]);

  const ringColor = offline ? 'rgba(251, 191, 36, 0.72)' : 'rgba(34, 211, 238, 0.78)';
  const ringViolet = offline ? 'rgba(245, 158, 11, 0.55)' : 'rgba(167, 139, 250, 0.72)';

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
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size, display: 'block' }}
      />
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

/**
 * 2D + 3D Motion Graphic for LIFE SCANNING (Right of Dynamic Island).
 * Combines a 2D HTML5 canvas volumetric radar sweep + ECG pulse rings with a 3D spinning prism core.
 */
export const LifeScanMotionRadar: React.FC<MotionProps> = ({
  active = true,
  intense = false,
  offline = false,
  reducedMotion = false,
  size = 28,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = size / 2;
    const cy = size / 2;
    const maxR = size * 0.44;
    let sweep = 0;

    const drawFrame = (t: number) => {
      ctx.clearRect(0, 0, size, size);
      const speed = intense ? 0.085 : 0.036;
      if (!reducedMotion && active) {
        sweep = (sweep + speed) % (Math.PI * 2);
      }

      const primary = offline ? '251, 191, 36' : intense ? '167, 139, 250' : '20, 184, 166';
      const bright = offline ? '#fbbf24' : intense ? '#c4b5fd' : '#2dd4bf';

      // Outer static telemetry ring
      ctx.strokeStyle = `rgba(${primary}, 0.45)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.stroke();

      // Expanding life-pulse ring
      const pulseProgress = reducedMotion ? 0.5 : (t * (intense ? 0.0022 : 0.0011)) % 1;
      ctx.strokeStyle = `rgba(${primary}, ${(1 - pulseProgress) * 0.8})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5 + pulseProgress * (maxR - 2.5), 0, Math.PI * 2);
      ctx.stroke();

      // 2D Radar Sweep Cone
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(sweep);
      const cone = ctx.createRadialGradient(0, 0, 1, 0, 0, maxR);
      cone.addColorStop(0, `rgba(${primary}, 0.72)`);
      cone.addColorStop(1, `rgba(${primary}, 0.06)`);
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxR, -0.55, 0.15);
      ctx.closePath();
      ctx.fill();

      // Leading radar needle
      ctx.strokeStyle = bright;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(0.15) * maxR, Math.sin(0.15) * maxR);
      ctx.stroke();
      ctx.restore();

      // Blip dot caught on radar
      const blipAngle = sweep - 0.35;
      const bx = cx + Math.cos(blipAngle) * (maxR * 0.62);
      const by = cy + Math.sin(blipAngle) * (maxR * 0.62);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bx, by, 1.35, 0, Math.PI * 2);
      ctx.fill();
    };

    if (reducedMotion || !active) {
      drawFrame(0);
      return;
    }

    let rafId = 0;
    const loop = (now: number) => {
      drawFrame(now);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [active, intense, offline, reducedMotion, size]);

  return (
    <div
      className="relative shrink-0 flex items-center justify-center"
      style={{
        width: size,
        height: size,
        perspective: '180px',
        transformStyle: 'preserve-3d',
      }}
      aria-hidden="true"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size, height: size, display: 'block' }}
      />
      {/* 3D Spinning Telemetry Prism inside radar core */}
      <div
        className={reducedMotion || !active ? '' : 'k-prism-3d'}
        style={{
          position: 'absolute',
          width: Math.max(8, Math.round(size * 0.32)),
          height: Math.max(8, Math.round(size * 0.32)),
          border: `1.2px solid ${offline ? '#fbbf24' : '#5eead4'}`,
          backgroundColor: offline ? 'rgba(251, 191, 36, 0.18)' : 'rgba(45, 212, 191, 0.2)',
          borderRadius: '2px',
          transformStyle: 'preserve-3d',
          animationDuration: intense ? '2.2s' : '6s',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
};
