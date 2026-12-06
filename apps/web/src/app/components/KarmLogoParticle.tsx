import React, { useEffect, useRef } from 'react';

interface KarmLogoParticleProps {
  className?: string;
  size?: number;
  onInteraction?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  color: string;
}

export const KarmLogoParticle: React.FC<KarmLogoParticleProps> = ({
  className,
  size = 120,
  onInteraction = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number | undefined>(undefined);
  const particlesRef = useRef<Particle[]>([]);
  const isActiveRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || size;
    const height = rect.height || size;
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const centerX = width / 2;
    const centerY = height / 2;
    const particleCount = 64;
    const initial: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const angle = (i / particleCount) * Math.PI * 2;
      const radius = (0.45 + ((i * 37) % 50) / 100) * Math.min(width, height) * 0.35;
      initial.push({
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius,
        vx: (Math.cos(angle + 1.5) * 0.15),
        vy: (Math.sin(angle + 1.5) * 0.15),
        radius: ((i % 3) * 0.45) + 0.65,
        opacity: 0.28 + ((i % 5) * 0.09),
        color: i % 2 === 0 ? '#22d3ee' : '#818cf8',
      });
    }
    particlesRef.current = initial;

    const reducedMotion =
      !onInteraction || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);

    let lastTime = performance.now();
    const drawFrame = (time: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (time - lastTime) / 1000));
      lastTime = time;
      const active = isActiveRef.current;
      const particles = particlesRef.current;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          if (active) {
            const dx = centerX - p.x;
            const dy = centerY - p.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 1) {
              p.vx += (dx / dist) * 0.7 * dt * 60;
              p.vy += (dy / dist) * 0.7 * dt * 60;
            }
          } else {
            p.vx += Math.cos(time * 0.002 + i) * 0.015;
            p.vy += Math.sin(time * 0.002 + i) * 0.015;
          }
          p.vx *= 0.96;
          p.vy *= 0.96;
          if (p.x < 2 || p.x > width - 2) p.vx *= -0.7;
          if (p.y < 2 || p.y > height - 2) p.vy *= -0.7;
          p.x = Math.max(2, Math.min(width - 2, p.x + p.vx));
          p.y = Math.max(2, Math.min(height - 2, p.y + p.vy));
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.opacity;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion) {
        animationRef.current = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame(lastTime);
    if (!reducedMotion) {
      animationRef.current = requestAnimationFrame(drawFrame);
    }

    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [size, onInteraction]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className}
      style={{
        width: size,
        height: size,
        touchAction: 'none',
      }}
      onMouseEnter={() => {
        if (onInteraction) isActiveRef.current = true;
      }}
      onMouseLeave={() => {
        isActiveRef.current = false;
      }}
      onTouchStart={() => {
        if (onInteraction) isActiveRef.current = true;
      }}
      onTouchEnd={() => {
        isActiveRef.current = false;
      }}
      aria-hidden="true"
    />
  );
};

export default KarmLogoParticle;