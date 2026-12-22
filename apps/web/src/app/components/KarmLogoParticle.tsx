import React, { useCallback, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';

export interface KarmLogoParticleProps {
  className?: string;
  size?: number;
  onInteraction?: boolean;
  tilt?: { rotateX: number; rotateY: number };
}

interface Particle {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  color: string;
}

const KARM_PALETTE = ['--k-cyan', '--k-info', '--k-violet', '--k-brass'] as const;

function buildFallbackKarmParticles(width: number, height: number): Particle[] {
  const scale = Math.min(width, height) / 100;
  const ox = (width - 100 * scale) / 2;
  const oy = (height - 100 * scale) / 2;

  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; steps: number; color: string }> = [
    { x1: 28, y1: 24, x2: 28, y2: 76, steps: 20, color: '--k-cyan' },
    { x1: 28, y1: 50, x2: 72, y2: 26, steps: 18, color: '--k-info' },
    { x1: 45, y1: 44, x2: 72, y2: 74, steps: 16, color: '--k-violet' },
  ];

  const particles: Particle[] = [];
  const baseRadius = Math.max(0.85, Math.min(2.1, scale * 1.45));

  segments.forEach((seg, segIdx) => {
    for (let i = 0; i <= seg.steps; i += 1) {
      const t = i / seg.steps;
      const cx = seg.x1 + (seg.x2 - seg.x1) * t;
      const cy = seg.y1 + (seg.y2 - seg.y1) * t;
      const dx = seg.x2 - seg.x1;
      const dy = seg.y2 - seg.y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const offsets = width >= 72 ? [-1.6, 0, 1.6] : [-0.9, 0.9];

      offsets.forEach((off, oIdx) => {
        const px = ox + (cx + nx * off) * scale;
        const py = oy + (cy + ny * off) * scale;
        const colorIdx = (segIdx + i + oIdx) % KARM_PALETTE.length;
        particles.push({
          x: px,
          y: py,
          homeX: px,
          homeY: py,
          vx: 0,
          vy: 0,
          radius: baseRadius * (oIdx === 1 ? 1.05 : 0.85),
          opacity: oIdx === 1 ? 0.92 : 0.72,
          color: KARM_PALETTE[colorIdx] ?? seg.color,
        });
      });
    }
  });

  // Terminal nodes matching KARM icon endpoints
  [
    { x: 72, y: 26, color: '--k-cyan' },
    { x: 72, y: 74, color: '--k-brass' },
  ].forEach((node) => {
    const px = ox + node.x * scale;
    const py = oy + node.y * scale;
    particles.push({
      x: px,
      y: py,
      homeX: px,
      homeY: py,
      vx: 0,
      vy: 0,
      radius: baseRadius * 1.35,
      opacity: 0.95,
      color: node.color,
    });
  });

  return particles;
}

function sampleImageParticles(img: HTMLImageElement, width: number, height: number): Particle[] {
  const sampleSize = 64;
  const offscreen = document.createElement('canvas');
  offscreen.width = sampleSize;
  offscreen.height = sampleSize;
  const octx = offscreen.getContext('2d');
  if (!octx) return [];

  octx.clearRect(0, 0, sampleSize, sampleSize);
  octx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const { data } = octx.getImageData(0, 0, sampleSize, sampleSize);

  const stride = width >= 88 ? 2 : 3;
  const pad = Math.min(width, height) * 0.14;
  const drawW = Math.max(1, width - pad * 2);
  const drawH = Math.max(1, height - pad * 2);
  const baseRadius = width >= 88 ? 1.35 : 0.95;

  const sampled: Particle[] = [];
  for (let py = 1; py < sampleSize - 1; py += stride) {
    for (let px = 1; px < sampleSize - 1; px += stride) {
      const idx = (py * sampleSize + px) * 4;
      const r = data[idx] ?? 0;
      const g = data[idx + 1] ?? 0;
      const b = data[idx + 2] ?? 0;
      const a = data[idx + 3] ?? 0;
      const lum = (r + g + b) / 3;
      if (a > 90 && lum > 110) {
        const homeX = pad + (px / (sampleSize - 1)) * drawW;
        const homeY = pad + (py / (sampleSize - 1)) * drawH;
        const norm = (px + py) / (sampleSize * 2);
        const colorIdx = Math.min(
          KARM_PALETTE.length - 1,
          Math.floor(norm * KARM_PALETTE.length),
        );
        sampled.push({
          x: homeX,
          y: homeY,
          homeX,
          homeY,
          vx: 0,
          vy: 0,
          radius: baseRadius * (0.82 + ((px + py) % 3) * 0.14),
          opacity: 0.72 + Math.min(0.25, (a / 255) * 0.25),
          color: KARM_PALETTE[colorIdx] ?? '--k-cyan',
        });
      }
    }
  }

  return sampled.length >= 24 ? sampled : [];
}

export const KarmLogoParticle: React.FC<KarmLogoParticleProps> = ({
  className,
  size = 120,
  onInteraction = true,
  tilt,
}) => {
  const { reducedMotion: appReducedMotion, themeMode, isForeground } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number | undefined>(undefined);
  const particlesRef = useRef<Particle[]>([]);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const lastImpulse = useRef(0);
  const coloursRef = useRef<Record<string, string>>({});
  const tiltRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dimsRef = useRef<{ width: number; height: number }>({ width: size, height: size });

  const isMotionDisabled = useCallback((): boolean => {
    if (!onInteraction || appReducedMotion || !isForeground) return true;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return false;
  }, [appReducedMotion, isForeground, onInteraction]);

  const drawStaticFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { width, height } = dimsRef.current;
    ctx.clearRect(0, 0, width, height);
    const particles = particlesRef.current;

    // 1. Silky fluid fiber filaments connecting organic KARM ribbon neighbors
    const maxLinkDist = Math.max(8, Math.min(width, height) * 0.14);
    ctx.lineCap = 'round';
    for (let i = 0; i < particles.length; i += 2) {
      const a = particles[i];
      const b = particles[i + 2];
      const c = particles[i + 5];
      if (a && b) {
        const d1 = Math.hypot(b.x - a.x, b.y - a.y);
        if (d1 < maxLinkDist) {
          ctx.beginPath();
          const mx = (a.x + b.x) * 0.5 + (b.y - a.y) * 0.14;
          const my = (a.y + b.y) * 0.5 - (b.x - a.x) * 0.14;
          ctx.moveTo(a.x, a.y);
          ctx.quadraticCurveTo(mx, my, b.x, b.y);
          ctx.strokeStyle = coloursRef.current[a.color] || '#a9b8ff';
          ctx.lineWidth = Math.max(0.45, a.radius * 0.55);
          ctx.globalAlpha = 0.24;
          ctx.stroke();
        }
      }
      if (a && c) {
        const d2 = Math.hypot(c.x - a.x, c.y - a.y);
        if (d2 < maxLinkDist * 1.15) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(c.x, c.y);
          ctx.strokeStyle = coloursRef.current[c.color] || '#a9b8ff';
          ctx.lineWidth = Math.max(0.35, a.radius * 0.4);
          ctx.globalAlpha = 0.14;
          ctx.stroke();
        }
      }
    }

    // 2. Sculpted micro-dust + luminous edge orbs along KARM silhouette
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p) continue;
      if (i % 9 === 0) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = coloursRef.current[p.color] || '#a9b8ff';
        ctx.globalAlpha = p.opacity * 0.14;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = coloursRef.current[p.color] || '#a9b8ff';
      ctx.globalAlpha = p.opacity;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }, []);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== undefined) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = undefined;
    }
  }, []);

  const stepAnimation = useCallback(() => {
    if (isMotionDisabled()) {
      stopRaf();
      particlesRef.current.forEach((p) => {
        p.x = p.homeX;
        p.y = p.homeY;
        p.vx = 0;
        p.vy = 0;
      });
      drawStaticFrame();
      return;
    }

    const particles = particlesRef.current;
    const pointer = pointerRef.current;
    if (performance.now() - lastImpulse.current > 110) pointer.active = false;
    const tiltState = tiltRef.current;
    const { width, height } = dimsRef.current;
    const influenceRadius = Math.max(26, Math.min(width, height) * 0.46);
    const tiltActive = Math.abs(tiltState.x) > 0.05 || Math.abs(tiltState.y) > 0.05;

    let maxMotion = 0;

    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (!p) continue;

      const targetX = p.homeX + tiltState.y * (width * 0.015);
      const targetY = p.homeY + tiltState.x * (height * 0.015);

      if (pointer.active) {
        const dx = p.x - pointer.x;
        const dy = p.y - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.5 && dist < influenceRadius) {
          const force = (1 - dist / influenceRadius) * 1.48;
          p.vx += (dx / dist) * force - (dy / dist) * force * 0.34;
          p.vy += (dy / dist) * force + (dx / dist) * force * 0.34;
        }
      }

      // Spring back toward logo silhouette home position
      p.vx += (targetX - p.x) * 0.14;
      p.vy += (targetY - p.y) * 0.14;
      p.vx *= 0.8;
      p.vy *= 0.8;
      p.x += p.vx;
      p.y += p.vy;

      const disp = Math.hypot(targetX - p.x, targetY - p.y);
      const speed = Math.hypot(p.vx, p.vy);
      if (disp + speed > maxMotion) {
        maxMotion = disp + speed;
      }
    }

    drawStaticFrame();

    if (!pointer.active && !tiltActive && maxMotion < 0.05) {
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        if (!p) continue;
        p.x = p.homeX;
        p.y = p.homeY;
        p.vx = 0;
        p.vy = 0;
      }
      drawStaticFrame();
      stopRaf();
      return;
    }

    rafRef.current = requestAnimationFrame(stepAnimation);
  }, [drawStaticFrame, isMotionDisabled, stopRaf]);

  const wakeAnimation = useCallback(() => {
    if (isMotionDisabled()) return;
    if (rafRef.current === undefined) {
      rafRef.current = requestAnimationFrame(stepAnimation);
    }
  }, [isMotionDisabled, stepAnimation]);

  useEffect(() => {
    const style = getComputedStyle(document.documentElement);
    coloursRef.current = Object.fromEntries(KARM_PALETTE.map((key) => [key, style.getPropertyValue(key).trim()]));
    drawStaticFrame();
  }, [themeMode, drawStaticFrame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || size;
    const height = rect.height || size;
    dimsRef.current = { width, height };
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    particlesRef.current = buildFallbackKarmParticles(width, height);
    drawStaticFrame();

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const sampled = sampleImageParticles(img, width, height);
      if (sampled.length >= 24) {
        particlesRef.current = sampled;
        drawStaticFrame();
      }
    };
    img.src = '/karm-symbol-white.png';

    return () => {
      cancelled = true;
      stopRaf();
    };
  }, [size, drawStaticFrame, stopRaf, isMotionDisabled]);

  useEffect(() => {
    if (!tilt) {
      tiltRef.current = { x: 0, y: 0 };
      return;
    }
    tiltRef.current = { x: tilt.rotateX, y: tilt.rotateY };
    if (Math.abs(tilt.rotateX) > 0.05 || Math.abs(tilt.rotateY) > 0.05 || rafRef.current !== undefined) {
      wakeAnimation();
    }
  }, [tilt, wakeAnimation]);

  const updatePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    lastImpulse.current = performance.now();
    pointerRef.current = {
      x: clientX - rect.left,
      y: clientY - rect.top,
      active: true,
    };
    wakeAnimation();
  };

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        touchAction: 'pan-y',
      }}
      onPointerEnter={(e) => {
        if (!isMotionDisabled()) updatePointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!isMotionDisabled()) updatePointer(e.clientX, e.clientY);
      }}
      onPointerDown={(e) => {
        if (!isMotionDisabled()) updatePointer(e.clientX, e.clientY);
      }}
      onPointerUp={() => {
        pointerRef.current.active = false;
      }}
      onPointerLeave={() => {
        pointerRef.current.active = false;
        wakeAnimation();
      }}
      onPointerCancel={() => {
        pointerRef.current.active = false;
      }}
      aria-label="Interactive KARM emblem particle canvas"
      role="img"
    />
  );
};

export default KarmLogoParticle;
