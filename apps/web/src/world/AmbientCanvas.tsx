import React, { useEffect, useRef, useState } from 'react';
import { globalGovernor, type GovernorSnapshot } from '../motion/governor';

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform float u_time;
uniform vec2 u_res;
out vec4 outColor;

void main() {
  vec2 uv = v_uv;
  float aspect = u_res.x / max(u_res.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  // Subtle architectural light drifts (calm obsidian + muted cyan/amber veil)
  float wave1 = sin(p.x * 2.2 + u_time * 0.18) * cos(p.y * 1.9 - u_time * 0.14);
  float glowA = exp(-dot(p - vec2(-0.35, 0.25), p - vec2(-0.35, 0.25)) * 2.4);
  float glowB = exp(-dot(p - vec2(0.42, -0.22), p - vec2(0.42, -0.22)) * 2.8);

  vec3 base = vec3(0.032, 0.038, 0.052);
  vec3 cyan = vec3(0.055, 0.145, 0.175) * (0.55 + 0.15 * wave1);
  vec3 amber = vec3(0.145, 0.105, 0.055) * (0.45 - 0.12 * wave1);

  vec3 col = base + cyan * glowA * 0.35 + amber * glowB * 0.22;
  outColor = vec4(col, 0.42);
}
`;

export interface AmbientCanvasStatus {
  renderer: 'webgl2' | 'css-fallback';
  contextLost: boolean;
  drawCallsPerFrame: number;
  dprEffective: number;
}

export const AmbientCanvas: React.FC<{
  onStatusChange?: (status: AmbientCanvasStatus) => void;
  className?: string;
}> = ({ onStatusChange, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snap, setSnap] = useState<GovernorSnapshot>(() => globalGovernor.getSnapshot());
  const [contextLost, setContextLost] = useState(false);
  const [webglAvailable, setWebglAvailable] = useState(true);

  useEffect(() => globalGovernor.subscribe(setSnap), []);

  const shouldUseWebGL = snap.config.webglEnabled && webglAvailable && !contextLost;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !shouldUseWebGL) {
      onStatusChange?.({
        renderer: 'css-fallback',
        contextLost,
        drawCallsPerFrame: 0,
        dprEffective: 1,
      });
      return;
    }

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      setWebglAvailable(false);
      onStatusChange?.({
        renderer: 'css-fallback',
        contextLost: false,
        drawCallsPerFrame: 0,
        dprEffective: 1,
      });
      return;
    }

    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) {
      setWebglAvailable(false);
      return;
    }
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglAvailable(false);
      return;
    }

    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    const timeLoc = gl.getUniformLocation(program, 'u_time');
    const resLoc = gl.getUniformLocation(program, 'u_res');

    const resize = () => {
      const baseDpr = Math.min(2, window.devicePixelRatio || 1);
      const effectiveDpr = Math.max(0.6, baseDpr * snap.config.dprScale);
      const w = Math.max(1, Math.floor(window.innerWidth * effectiveDpr));
      const h = Math.max(1, Math.floor(window.innerHeight * effectiveDpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      onStatusChange?.({
        renderer: 'webgl2',
        contextLost: false,
        drawCallsPerFrame: 1,
        dprEffective: Number(effectiveDpr.toFixed(2)),
      });
    };

    resize();
    window.addEventListener('resize', resize);

    const handleLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const handleRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', handleLost);
    canvas.addEventListener('webglcontextrestored', handleRestored);

    let rafId = 0;
    let lastTs = performance.now();
    const startTs = lastTs;

    const render = (now: number) => {
      if (document.hidden) {
        lastTs = now;
        rafId = window.requestAnimationFrame(render);
        return;
      }
      const frameMs = now - lastTs;
      lastTs = now;
      if (frameMs > 0 && frameMs < 200) {
        globalGovernor.recordFrame(frameMs, now);
      }
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(timeLoc, (now - startTs) / 1000);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
      gl.deleteBuffer(quad);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [shouldUseWebGL, snap.config.dprScale, contextLost, onStatusChange]);

  // First-class static CSS/SVG lit composition in STILL / Calm / no-WebGL2 mode
  if (!shouldUseWebGL) {
    return (
      <div
        aria-hidden="true"
        data-ambient-renderer="css-fallback"
        className={`pointer-events-none fixed inset-0 -z-10 overflow-hidden ${className}`}
      >
        <svg
          className="h-full w-full opacity-40"
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <radialGradient id="rtaAmbientCyan" cx="24%" cy="22%" r="48%">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#090b10" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="rtaAmbientAmber" cx="78%" cy="76%" r="44%">
              <stop offset="0%" stopColor="#d97706" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#090b10" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#rtaAmbientCyan)" />
          <rect width="1440" height="900" fill="url(#rtaAmbientAmber)" />
        </svg>
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-ambient-renderer="webgl2"
      className={`pointer-events-none fixed inset-0 -z-10 h-full w-full ${className}`}
    />
  );
};
