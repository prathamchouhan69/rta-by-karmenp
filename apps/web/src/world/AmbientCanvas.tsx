import React, { useEffect, useRef, useState } from 'react';
import { globalGovernor, type GovernorSnapshot } from '../motion/governor';
import { useApp } from '../context/AppContext';

export interface AmbientCanvasStatus {
  renderer: 'webgl2' | 'css-fallback';
  contextLost: boolean;
  drawCallsPerFrame: number;
  dprEffective: number;
}

const VERT_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform float uTime;
uniform vec2 uRes;
uniform float uLight;
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / max(1.0, uRes.y);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = uTime * 0.08;
  float n1 = noise(p * 2.2 + vec2(t, -t * 0.6));
  float n2 = noise(p * 3.8 - vec2(t * 0.7, t * 0.9));
  float field = mix(n1, n2, 0.45);

  vec3 darkBase = vec3(0.02, 0.02, 0.032);
  vec3 cyanGlow = vec3(0.0, 0.36, 0.44);
  vec3 violetGlow = vec3(0.24, 0.14, 0.42);

  vec3 lightBase = vec3(0.933, 0.910, 0.961);
  vec3 lightViolet = vec3(0.86, 0.80, 0.96);
  vec3 lightCyan = vec3(0.84, 0.93, 0.96);

  float d1 = exp(-length(p - vec2(-0.35 + sin(t) * 0.08, 0.22)) * 2.1);
  float d2 = exp(-length(p - vec2(0.38 + cos(t * 0.8) * 0.08, -0.18)) * 2.0);

  vec3 darkCol = darkBase + cyanGlow * d1 * (0.28 + 0.16 * field) + violetGlow * d2 * (0.26 + 0.16 * field);
  vec3 lightCol = mix(lightBase, lightViolet, d2 * 0.25) + (lightCyan - lightBase) * d1 * 0.22;

  fragColor = vec4(mix(darkCol, lightCol, uLight), 1.0);
}`;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * ṚTA by KARM — Ambient atmospheric light-field backdrop.
 * Uses a single-draw-call WebGL2 shader governed by the frame-time quality governor,
 * falling back cleanly to a zero-draw-call CSS radial aura in LOW/STILL/Calm/reduced-motion modes.
 */
export const AmbientCanvas: React.FC<{
  onStatusChange?: (status: AmbientCanvasStatus) => void;
  className?: string;
}> = ({ onStatusChange, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snap, setSnap] = useState<GovernorSnapshot>(() => globalGovernor.getSnapshot());
  const [contextLost, setContextLost] = useState(false);
  const [useCssFallback, setUseCssFallback] = useState(false);
  const { reducedMotion, themeMode } = useApp();
  const isLightTheme = themeMode === 'studio' || themeMode === 'day';

  useEffect(() => globalGovernor.subscribe(setSnap), []);

  const shouldUseWebgl =
    !reducedMotion &&
    !contextLost &&
    !useCssFallback &&
    snap.config.webglEnabled &&
    snap.tier !== 'STILL' &&
    snap.tier !== 'LOW' &&
    !snap.signals.prefersReducedMotion &&
    !snap.signals.calmMode;

  useEffect(() => {
    const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const effective = Number((dpr * snap.config.dprScale).toFixed(2));
    if (!shouldUseWebgl) {
      onStatusChange?.({
        renderer: 'css-fallback',
        contextLost,
        drawCallsPerFrame: 0,
        dprEffective: effective,
      });
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    let gl: WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'low-power',
      });
    } catch {
      gl = null;
    }

    if (!gl) {
      setUseCssFallback(true);
      onStatusChange?.({
        renderer: 'css-fallback',
        contextLost: false,
        drawCallsPerFrame: 0,
        dprEffective: effective,
      });
      return;
    }

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vert || !frag) {
      setUseCssFallback(true);
      return;
    }
    const program = gl.createProgram();
    if (!program) {
      setUseCssFallback(true);
      return;
    }
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      setUseCssFallback(true);
      return;
    }

    const uTime = gl.getUniformLocation(program, 'uTime');
    const uRes = gl.getUniformLocation(program, 'uRes');
    const uLight = gl.getUniformLocation(program, 'uLight');

    const resize = () => {
      if (!canvas || !gl) return;
      const scale = Math.max(0.5, Math.min(1.5, (window.devicePixelRatio || 1) * snap.config.dprScale));
      const w = Math.max(1, Math.floor(window.innerWidth * scale));
      const h = Math.max(1, Math.floor(window.innerHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    const onLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    window.addEventListener('resize', resize);
    resize();

    onStatusChange?.({
      renderer: 'webgl2',
      contextLost: false,
      drawCallsPerFrame: 1,
      dprEffective: effective,
    });

    let rafId = 0;
    const start = performance.now();
    let lastNow = 0;
    const render = (now: number) => {
      if (!gl || document.hidden) {
        lastNow = 0;
        rafId = 0;
        return;
      }
      if (lastNow > 0) {
        const dtMs = now - lastNow;
        if (dtMs > 0 && dtMs < 250) {
          globalGovernor.recordFrame(dtMs, now);
        }
      }
      lastNow = now;
      gl.useProgram(program);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uLight, isLightTheme ? 1.0 : 0.0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      rafId = requestAnimationFrame(render);
    };
    const onVisibility = () => {
      if (!document.hidden && rafId === 0) {
        lastNow = 0;
        rafId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl?.deleteProgram(program);
      gl?.deleteShader(vert);
      gl?.deleteShader(frag);
    };
  }, [shouldUseWebgl, isLightTheme, snap.config.dprScale, contextLost, onStatusChange]);

  if (!shouldUseWebgl) {
    return (
      <div
        aria-hidden="true"
        data-ambient-renderer="css-fallback"
        className={`pointer-events-none fixed inset-0 z-0 overflow-hidden ${className}`}
        style={{
          background: isLightTheme
            ? 'radial-gradient(ellipse 70% 50% at 22% 18%, rgba(93, 58, 255, 0.075), transparent 62%), radial-gradient(ellipse 65% 48% at 78% 78%, rgba(14, 116, 144, 0.065), transparent 62%)'
            : 'radial-gradient(ellipse 75% 55% at 22% 14%, rgba(56, 204, 220, 0.11), transparent 62%), radial-gradient(ellipse 65% 50% at 80% 82%, rgba(167, 139, 250, 0.12), transparent 64%)',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-ambient-renderer="webgl2"
      className={`pointer-events-none fixed inset-0 z-0 h-full w-full ${className}`}
    />
  );
};
