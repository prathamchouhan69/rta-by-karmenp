import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { globalGovernor, type GovernorSnapshot } from '../motion/governor';
import type { Tone } from './types';
import { cx, inrCompact } from './format';
import { toneVar } from './ui';

interface GradientCapBarProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  stroke?: string;
  capColor?: string;
}

const GradientCapBar: React.FC<GradientCapBarProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill = 'var(--k-cyan)',
  stroke,
  capColor = 'var(--k-cyan)',
}) => {
  if (width <= 0 || height <= 0) return null;
  const radius = Math.min(5, width / 2, height / 2);
  return (
    <g>
      <path
        d={`
          M ${x},${y + height}
          L ${x},${y + radius}
          Q ${x},${y} ${x + radius},${y}
          L ${x + width - radius},${y}
          Q ${x + width},${y} ${x + width},${y + radius}
          L ${x + width},${y + height}
          Z
        `}
        fill={fill}
        stroke={stroke}
        strokeWidth={stroke ? 1 : 0}
      />
      <line
        x1={x + 1}
        y1={y + 0.75}
        x2={Math.max(x + 1, x + width - 1)}
        y2={y + 0.75}
        stroke={capColor}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </g>
  );
};

export const CashFlowArea: React.FC<{
  data: { month: string; inflow: number; outflow: number; net: number }[];
  height?: number;
  stepped?: boolean;
}> = ({ data, height = 230, stepped = false }) => {
  const id = useId().replace(/:/g, '');
  const curveType = stepped ? 'stepAfter' : 'monotone';
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 10, right: 8, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={`in-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-cyan)" stopOpacity={0.34} />
              <stop offset="100%" stopColor="var(--k-cyan)" stopOpacity={0.01} />
            </linearGradient>
            <linearGradient id={`out-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-violet)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--k-violet)" stopOpacity={0.01} />
            </linearGradient>
            <filter id={`glow-${id}`} x="-10%" y="-20%" width="120%" height="140%">
              <feGaussianBlur stdDeviation="2.4" result="coloredBlur" />
              <feMerge>
                <feMergeNode in="coloredBlur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <CartesianGrid strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} dy={6} />
          <YAxis axisLine={false} tickLine={false} width={54} tickFormatter={(value: number) => `₹${value}L`} />
          <Area
            type={curveType}
            dataKey="inflow"
            stroke="var(--k-cyan)"
            strokeWidth={2.2}
            fill={`url(#in-${id})`}
            dot={stepped ? false : { r: 2.5, fill: 'var(--k-cyan)', strokeWidth: 0 }}
            filter={`url(#glow-${id})`}
            isAnimationActive={false}
          />
          <Area
            type={curveType}
            dataKey="outflow"
            stroke="var(--k-violet)"
            strokeWidth={1.8}
            fill={`url(#out-${id})`}
            isAnimationActive={false}
          />
          <Line
            type={curveType}
            dataKey="net"
            stroke="var(--k-amber)"
            strokeWidth={1.6}
            dot={false}
            strokeDasharray="3 3"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const RevenueBars: React.FC<{
  data: { month: string; revenue: number; target: number }[];
  height?: number;
}> = ({ data, height = 190 }) => {
  const id = useId().replace(/:/g, '');
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 6, left: 0, bottom: 0 }} barGap={6}>
          <defs>
            <linearGradient id={`rev-violet-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-violet)" stopOpacity={0.62} />
              <stop offset="100%" stopColor="var(--k-violet)" stopOpacity={0.08} />
            </linearGradient>
            <linearGradient id={`rev-cyan-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-cyan)" stopOpacity={0.72} />
              <stop offset="100%" stopColor="var(--k-cyan)" stopOpacity={0.09} />
            </linearGradient>
            <linearGradient id={`rev-target-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-t3)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--k-t3)" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} dy={6} />
          <YAxis axisLine={false} tickLine={false} width={44} tickFormatter={(value: number) => `${value}L`} />
          <Bar
            dataKey="target"
            maxBarSize={20}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const p = props as GradientCapBarProps;
              return (
                <GradientCapBar
                  {...p}
                  fill={`url(#rev-target-${id})`}
                  capColor="var(--k-t3)"
                />
              );
            }}
          />
          <Bar
            dataKey="revenue"
            maxBarSize={20}
            isAnimationActive={false}
            shape={(props: unknown) => {
              const p = props as GradientCapBarProps & { index?: number };
              const isLatest = p.index === data.length - 1;
              return (
                <GradientCapBar
                  {...p}
                  fill={isLatest ? `url(#rev-cyan-${id})` : `url(#rev-violet-${id})`}
                  capColor={isLatest ? 'var(--k-cyan)' : 'var(--k-violet)'}
                />
              );
            }}
          >
            {data.map((entry) => (
              <Cell key={entry.month} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const SCurve: React.FC<{
  data: { month: string; planned: number; earned: number }[];
  height?: number;
}> = ({ data, height = 200 }) => (
  <div style={{ width: '100%', height }}>
    <ResponsiveContainer>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="2 4" vertical={false} />
        <XAxis dataKey="month" axisLine={false} tickLine={false} dy={6} />
        <YAxis axisLine={false} tickLine={false} width={40} tickFormatter={(value: number) => `${value}%`} domain={[0, 100]} />
        <Line type="monotone" dataKey="planned" stroke="var(--k-t3)" strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
        <Line
          type="monotone"
          dataKey="earned"
          stroke="var(--k-cyan)"
          strokeWidth={2.3}
          dot={{ r: 2.8, fill: 'var(--k-cyan)', strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

interface DitherDot {
  x: number;
  y: number;
  baseR: number;
  alpha: number;
  segIdx: number;
}

export interface DonutTimeRange {
  id: string;
  label: string;
}

export const DottedArcDonut: React.FC<{
  data: { name: string; value: number; color: string }[];
  total: string;
  caption: string;
  height?: number;
  tone?: Tone;
  selectedSegment?: string | null;
  onSelectSegment?: (name: string | null) => void;
  valueFormatter?: (value: number) => string;
  timeRanges?: DonutTimeRange[];
  activeRange?: string;
  onRangeChange?: (rangeId: string) => void;
}> = ({
  data,
  total,
  caption,
  selectedSegment = null,
  onSelectSegment,
  valueFormatter = (v) => inrCompact(v),
  timeRanges,
  activeRange,
  onRangeChange,
}) => {
  const { reducedMotion } = useApp();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [still, setStill] = useState(() => globalGovernor.getSnapshot().tier === 'STILL');

  useEffect(() => {
    return globalGovernor.subscribe((snap: GovernorSnapshot) => setStill(snap.tier === 'STILL'));
  }, []);

  const size = 176;
  const center = size / 2;
  const outerR = 76;
  const innerR = 46;
  const sum = useMemo(() => data.reduce((acc, item) => acc + Math.max(0, item.value), 0) || 1, [data]);

  const segmentsMeta = useMemo(() => {
    const activeCount = data.filter((d) => d.value > 0).length;
    const gapRad = activeCount > 1 ? 0.085 : 0;
    let cursorRad = -Math.PI / 2;
    return data.map((seg, idx) => {
      const val = Math.max(0, seg.value);
      const rawSweep = (val / sum) * Math.PI * 2;
      const start = cursorRad + (rawSweep > gapRad * 1.5 ? gapRad / 2 : 0);
      const end = cursorRad + rawSweep - (rawSweep > gapRad * 1.5 ? gapRad / 2 : 0);
      cursorRad += rawSweep;
      return {
        seg,
        idx,
        val,
        start,
        end,
        pct: Math.round((val / sum) * 100),
      };
    });
  }, [data, sum]);

  // Dense polar-dithered dot lattice matching Video 02 (halftone radial density + edge falloff)
  const ditherDots = useMemo<DitherDot[]>(() => {
    const dots: DitherDot[] = [];
    const ringStep = 4.2;
    const dotSpacing = 4.4;
    for (let r = innerR + 2.5; r <= outerR - 2.5; r += ringStep) {
      const radialNorm = (r - innerR) / (outerR - innerR);
      const radialFalloff = 0.72 + Math.sin(radialNorm * Math.PI) * 0.42;
      const circumference = 2 * Math.PI * r;
      const angularCount = Math.max(18, Math.floor(circumference / dotSpacing));
      for (let i = 0; i < angularCount; i += 1) {
        const theta = -Math.PI / 2 + (i / angularCount) * Math.PI * 2;
        const meta = segmentsMeta.find((m) => m.val > 0 && theta >= m.start && theta <= m.end);
        if (!meta) continue;

        const span = Math.max(0.01, meta.end - meta.start);
        const edgeDist = Math.min(theta - meta.start, meta.end - theta) / span;
        const ditherFactor = Math.min(1, edgeDist * 10 + 0.35);
        // Subtle deterministic halftone matrix pattern
        const checker = (Math.round(r / ringStep) + i) % 3 === 0 ? 0.84 : 1;

        dots.push({
          x: center + Math.cos(theta) * r,
          y: center + Math.sin(theta) * r,
          baseR: 1.58 * radialFalloff * (0.7 + ditherFactor * 0.3),
          alpha: Math.min(0.96, 0.48 + ditherFactor * 0.46 * checker),
          segIdx: meta.idx,
        });
      }
    }
    return dots;
  }, [center, segmentsMeta]);

  const springValuesRef = useRef<number[]>(data.map(() => 1));
  const springVelRef = useRef<number[]>(data.map(() => 0));

  useEffect(() => {
    if (springValuesRef.current.length !== data.length) {
      springValuesRef.current = data.map(() => 0.55);
      springVelRef.current = data.map(() => 0);
    } else {
      // Gentle spring pulse when timeframe / data updates
      springVelRef.current = springVelRef.current.map((v) => v + 0.14);
    }
  }, [data, activeRange]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const noMotion =
      reducedMotion ||
      still ||
      (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const targetFor = (idx: number): number => {
      const segName = data[idx]?.name;
      if (!segName) return 1;
      const focusName = hoveredSegment ?? selectedSegment;
      if (!focusName) return 1;
      return focusName === segName ? 1.28 : 0.46;
    };

    const draw = () => {
      ctx.clearRect(0, 0, size, size);
      // Subtle reference guide ring inside canvas
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.arc(center, center, (innerR + outerR) / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const dot of ditherDots) {
        const seg = data[dot.segIdx];
        if (!seg) continue;
        const scale = springValuesRef.current[dot.segIdx] ?? 1;
        const radius = Math.max(0.55, dot.baseR * (0.72 + scale * 0.28));
        const alpha = Math.min(1, Math.max(0.14, dot.alpha * (0.35 + scale * 0.65)));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = seg.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (noMotion) {
      springValuesRef.current = data.map((_, idx) => targetFor(idx));
      springVelRef.current = data.map(() => 0);
      draw();
      return;
    }

    let rafId = 0;
    const step = () => {
      let settled = true;
      for (let i = 0; i < data.length; i += 1) {
        const target = targetFor(i);
        const cur = springValuesRef.current[i] ?? 1;
        let vel = springVelRef.current[i] ?? 0;
        vel = (vel + (target - cur) * 0.18) * 0.72;
        const next = cur + vel;
        springValuesRef.current[i] = next;
        springVelRef.current[i] = vel;
        if (Math.abs(target - next) > 0.0025 || Math.abs(vel) > 0.0025) {
          settled = false;
        } else {
          springValuesRef.current[i] = target;
          springVelRef.current[i] = 0;
        }
      }
      draw();
      if (!settled) {
        rafId = requestAnimationFrame(step);
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [center, data, ditherDots, hoveredSegment, reducedMotion, selectedSegment, still]);

  const activeName = hoveredSegment ?? selectedSegment;
  const activeItem = activeName ? data.find((d) => d.name === activeName) ?? null : null;
  const centerAmount = activeItem ? valueFormatter(activeItem.value) : total;
  const centerCaption = activeItem ? activeItem.name : caption;

  const toggleSegment = (name: string) => {
    if (!onSelectSegment) return;
    onSelectSegment(selectedSegment === name ? null : name);
  };

  return (
    <div className="space-y-4">
      {timeRanges && timeRanges.length > 0 && onRangeChange ? (
        <div className="flex justify-end">
          <div
            role="group"
            aria-label="Timeframe filter"
            className="inline-flex items-center gap-0.5 rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] p-1"
          >
            {timeRanges.map((tr) => {
              const isSelected = activeRange === tr.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onRangeChange(tr.id)}
                  className={cx(
                    'min-h-11 min-w-11 rounded-full px-3 text-sm font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] motion-safe:transition-colors',
                    isSelected
                      ? 'bg-[var(--k-cyan)] text-[#05141a] shadow-sm'
                      : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                  )}
                >
                  {tr.label}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <canvas
            ref={canvasRef}
            width={size}
            height={size}
            className="block"
            style={{ width: size, height: size }}
            aria-hidden="true"
          />
          {/* Accessible keyboard + pointer arc hit targets */}
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            className="absolute inset-0"
            role="group"
            aria-label={`Dithered distribution: ${data.map((item) => `${item.name} ${valueFormatter(item.value)}`).join(', ')}`}
          >
            {segmentsMeta.map(({ seg, val, start, end }) => {
              if (val <= 0) return null;
              const midR = (innerR + outerR) / 2;
              const x1 = center + Math.cos(start) * midR;
              const y1 = center + Math.sin(start) * midR;
              const x2 = center + Math.cos(end) * midR;
              const y2 = center + Math.sin(end) * midR;
              const largeArc = end - start > Math.PI ? 1 : 0;
              const d = end - start >= 2 * Math.PI - 0.0001
                ? `M ${center} ${center - midR} A ${midR} ${midR} 0 1 1 ${center} ${center + midR} A ${midR} ${midR} 0 1 1 ${center} ${center - midR}`
                : `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${midR} ${midR} 0 ${largeArc} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
              const isSelected = selectedSegment === seg.name;
              const interactive = Boolean(onSelectSegment);
              return (
                <path
                  key={seg.name}
                  d={d}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={outerR - innerR + 6}
                  role={interactive ? 'button' : undefined}
                  tabIndex={interactive ? 0 : undefined}
                  aria-pressed={interactive ? isSelected : undefined}
                  aria-label={interactive ? `Filter by ${seg.name}: ${valueFormatter(seg.value)}` : undefined}
                  onMouseEnter={() => setHoveredSegment(seg.name)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  onFocus={() => setHoveredSegment(seg.name)}
                  onBlur={() => setHoveredSegment(null)}
                  onClick={interactive ? () => toggleSegment(seg.name) : undefined}
                  onKeyDown={
                    interactive
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleSegment(seg.name);
                          }
                        }
                      : undefined
                  }
                  className={interactive ? 'cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]' : 'cursor-default'}
                />
              );
            })}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center" aria-live="polite">
            <div className="k-eyebrow text-[9.5px]">{activeItem ? 'selected' : 'total'}</div>
            <div className="k-number-hero mt-0.5 text-[19px] text-[var(--k-t1)]">{centerAmount}</div>
            <div className="mt-0.5 max-w-[84px] truncate text-[10px] text-[var(--k-t3)]">{centerCaption}</div>
          </div>
        </div>

        <div className="w-full min-w-0 flex-1 space-y-1">
          {segmentsMeta.map(({ seg: item, pct }) => {
            const isSelected = selectedSegment === item.name;
            const isHovered = hoveredSegment === item.name;
            if (!onSelectSegment) {
              return (
                <div
                  key={item.name}
                  onMouseEnter={() => setHoveredSegment(item.name)}
                  onMouseLeave={() => setHoveredSegment(null)}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1"
                >
                  <span className="flex items-center gap-2 whitespace-nowrap text-[11.5px] text-[var(--k-t2)]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
                    {item.name}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="k-num text-[11.5px] font-semibold text-[var(--k-t1)]">{valueFormatter(item.value)}</span>
                    <span className="k-mono w-7 text-right text-[10.5px] text-[var(--k-t3)]">{pct}%</span>
                  </span>
                </div>
              );
            }
            return (
              <button
                key={item.name}
                type="button"
                onMouseEnter={() => setHoveredSegment(item.name)}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => toggleSegment(item.name)}
                aria-pressed={isSelected}
                className={cx(
                  'flex w-full items-center justify-between gap-2 rounded-xl border px-2 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] focus-visible:outline-offset-1',
                  isSelected || isHovered
                    ? 'border-[var(--k-cyan)]/60 bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                    : 'border-transparent hover:border-[var(--k-line)] hover:bg-[var(--k-inset)]',
                )}
              >
                <span className="flex min-w-0 items-center gap-2 text-[11.5px] font-medium text-[var(--k-t2)]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: item.color }} />
                  <span className="whitespace-nowrap">{item.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="k-num text-[11.5px] font-semibold text-[var(--k-t1)]">{valueFormatter(item.value)}</span>
                  <span className="k-mono w-7 text-right text-[10.5px] text-[var(--k-t3)]">{pct}%</span>
                </span>
              </button>
            );
          })}
          {onSelectSegment && selectedSegment ? (
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => onSelectSegment(null)}
                className="k-mono text-[11px] font-semibold text-[var(--k-cyan)] hover:underline"
              >
                Clear filter
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export interface DispatchRouteTile {
  id: string;
  label: string;
  corridor: string;
  coords: string;
  distance: string;
  units: number;
  challans: number;
  statusLabel: string;
  tone: Tone;
  cx: number;
  cy: number;
  projectId?: string;
}

const DEFAULT_ROUTE_TILES: DispatchRouteTile[] = [
  {
    id: 'kolar',
    label: 'KOLAR QUARRY',
    corridor: 'Kolar Pit B → Crusher Gate',
    coords: '23.1640° N, 77.4190° E',
    distance: 'Plant origin · 0 km',
    units: 3,
    challans: 2,
    statusLabel: 'Loading active',
    tone: 'cyan',
    cx: 86,
    cy: 164,
    projectId: 'kolar',
  },
  {
    id: 'nh46',
    label: 'NH-46 · PIER 11',
    corridor: 'Kolar → NH-46 Flyover',
    coords: '23.2599° N, 77.4126° E',
    distance: '28 km corridor',
    units: 2,
    challans: 2,
    statusLabel: 'In transit',
    tone: 'violet',
    cx: 284,
    cy: 150,
    projectId: 'nh46',
  },
  {
    id: 'metro',
    label: 'METRO V4',
    corridor: 'NH-46 → Bhopal Metro V4',
    coords: '23.2312° N, 77.4344° E',
    distance: '41 km corridor',
    units: 2,
    challans: 1,
    statusLabel: 'Gate check',
    tone: 'amber',
    cx: 434,
    cy: 170,
    projectId: 'metro',
  },
];

export const DispatchMap: React.FC<{
  className?: string;
  height?: number;
  routes?: DispatchRouteTile[];
  selectedRouteId?: string | null;
  onSelectRoute?: (id: string) => void;
  onNavigateRoute?: (route: DispatchRouteTile) => void;
  defaultExpanded?: boolean;
}> = ({
  className,
  height = 284,
  routes = DEFAULT_ROUTE_TILES,
  selectedRouteId,
  onSelectRoute,
  onNavigateRoute,
  defaultExpanded = true,
}) => {
  const { reducedMotion } = useApp();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [still, setStill] = useState(() => globalGovernor.getSnapshot().tier === 'STILL');

  useEffect(() => {
    return globalGovernor.subscribe((snap: GovernorSnapshot) => setStill(snap.tier === 'STILL'));
  }, []);

  const staticMotion = reducedMotion || still;

  const activeRoute =
    routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? DEFAULT_ROUTE_TILES[0];

  const stepSelection = (delta: number) => {
    if (!onSelectRoute || routes.length === 0 || !activeRoute) return;
    const idx = routes.findIndex((r) => r.id === activeRoute.id);
    const nextIdx = (idx + delta + routes.length) % routes.length;
    const target = routes[nextIdx];
    if (target) onSelectRoute(target.id);
  };

  if (!expanded && activeRoute) {
    return (
      <div
        className={cx(
          'relative flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[#090a0f] p-5',
          className,
        )}
        style={{ minHeight: height }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(56, 204, 220, 0.14), transparent 58%)',
          }}
          aria-hidden="true"
        />
        <span className="k-mono relative mb-2.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--k-t3)]">
          Current corridor
        </span>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          aria-label={`Expand live route map for ${activeRoute.corridor}`}
          className="group relative w-full max-w-[300px] rounded-2xl border border-[var(--k-line-strong)] bg-[var(--k-panel-solid)] p-4 text-left shadow-[var(--k-shadow-soft)] transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-0.5 hover:border-[var(--k-cyan)]/45 focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--k-cyan)]/25 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
                <line x1="9" y1="3" x2="9" y2="18" />
                <line x1="15" y1="6" x2="15" y2="21" />
              </svg>
            </span>
            <span className="inline-flex items-center gap-1.5 k-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--k-violet)]">
              <span
                className={cx(
                  'h-1.5 w-1.5 rounded-full bg-[#38ccdc] shadow-[0_0_8px_#38ccdc]',
                  !staticMotion && 'k-dot-pulse',
                )}
              />
              LIVE
            </span>
          </div>
          <div className="mt-4">
            <div className="text-[14px] font-semibold tracking-tight text-[#eef3fc]">{activeRoute.label}</div>
            <div className="mt-0.5 truncate k-mono text-[11px] text-[#b5c2d9]">{activeRoute.corridor}</div>
            <div className="mt-2 h-px w-full bg-gradient-to-r from-[#38ccdc]/55 via-[#38ccdc]/15 to-transparent" />
          </div>
          <div className="mt-2.5 flex items-center justify-between k-mono text-[10px] text-[#7e8ca6]">
            <span>{activeRoute.units} units · {activeRoute.challans} challans</span>
            <span className="text-[#38ccdc] group-hover:underline">Expand →</span>
          </div>
        </button>
        <span className="relative mt-2.5 k-mono text-[10px] text-[#7e8ca6]">Click to expand</span>
      </div>
    );
  }

  return (
    <div
      className={cx(
        'relative overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[#0c1018]',
        className,
      )}
      style={{ height }}
    >
      <svg
        viewBox="0 0 520 260"
        className="h-full w-full"
        role="img"
        aria-label={`Interactive route map of Bhopal dispatch corridors. Active route: ${activeRoute?.corridor ?? 'Kolar corridor'}`}
      >
        <defs>
          <radialGradient id="map-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#6e4ce0" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#38ccdc" stopOpacity="0" />
          </radialGradient>
          <pattern id="map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(157, 134, 245,0.08)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="520" height="260" fill="#0c1018" />
        <rect width="520" height="260" fill="url(#map-grid)" />

        {/* Architectural topographic site & yard block overlays matching Video 06 */}
        <g fill="rgba(255,255,255,0.035)" stroke="rgba(255,255,255,0.06)" strokeWidth="1">
          <rect x="44" y="42" width="66" height="44" rx="8" />
          <rect x="148" y="34" width="52" height="58" rx="8" />
          <rect x="296" y="48" width="60" height="40" rx="8" />
          <rect x="394" y="36" width="84" height="52" rx="8" />
          <rect x="38" y="138" width="56" height="62" rx="8" />
          <rect x="192" y="118" width="44" height="44" rx="8" />
          <rect x="332" y="128" width="76" height="42" rx="8" />
        </g>

        <path d="M-20 186 C 80 170, 120 128, 210 142 S 350 200, 540 118" fill="none" stroke="rgba(56, 204, 220,0.14)" strokeWidth="34" strokeLinecap="round" />
        <path d="M-20 186 C 80 170, 120 128, 210 142 S 350 200, 540 118" fill="none" stroke="rgba(56, 204, 220,0.42)" strokeWidth="1" strokeDasharray="5 6" />
        <path d="M 58 218 C 120 208, 160 178, 238 180 S 380 212, 480 168" fill="none" stroke="rgba(157, 134, 245,0.32)" strokeWidth="1.5" strokeDasharray="4 5" />

        {activeRoute ? (
          <circle cx={activeRoute.cx} cy={activeRoute.cy} r="58" fill="url(#map-glow)" />
        ) : null}

        <g className={staticMotion ? undefined : 'animate-karm-route'}>
          <path d="M 92 162 C 140 150, 210 136, 278 148" fill="none" stroke="#38ccdc" strokeWidth="1.8" strokeDasharray="6 6" strokeOpacity="0.92" />
        </g>
        <g className={staticMotion ? undefined : 'animate-karm-route'} style={staticMotion ? undefined : { animationDelay: '-1.2s' }}>
          <path d="M 292 150 C 340 148, 380 160, 428 168" fill="none" stroke="#9d86f5" strokeWidth="1.8" strokeDasharray="6 6" strokeOpacity="0.9" />
        </g>

        {routes.map((route) => {
          const isSelected = activeRoute?.id === route.id;
          const color = route.tone === 'violet' ? '#9d86f5' : route.tone === 'amber' ? '#dda256' : '#38ccdc';
          return (
            <g
              key={route.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${route.corridor} · ${route.statusLabel} · ${route.units} units`}
              onClick={() => onSelectRoute?.(route.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectRoute?.(route.id);
                } else if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  stepSelection(1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  stepSelection(-1);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <circle cx={route.cx} cy={route.cy} r={24} fill="transparent" />
              {isSelected ? (
                <>
                  <circle cx={route.cx} cy={route.cy} r="22" fill="none" stroke={color} strokeOpacity="0.25" strokeWidth="1.4" />
                  <circle cx={route.cx} cy={route.cy} r="14" fill="none" stroke={color} strokeOpacity="0.68" strokeWidth="1.4" />
                  {/* Glowing teardrop map pin */}
                  <g transform={`translate(${route.cx}, ${route.cy - 2})`}>
                    <path
                      d="M 0,-18 C -7,-18 -12,-12 -12,-5 C -12,4 0,14 0,14 C 0,14 12,4 12,-5 C 12,-12 7,-18 0,-18 Z"
                      fill={color}
                      fillOpacity="0.92"
                    />
                    <circle cx="0" cy="-6" r="4" fill="#090a0f" />
                  </g>
                </>
              ) : (
                <>
                  <circle cx={route.cx} cy={route.cy} r="10" fill="none" stroke={color} strokeOpacity="0.32" />
                  <circle cx={route.cx} cy={route.cy} r="5" fill={color} />
                </>
              )}
              <text
                x={route.cx}
                y={isSelected ? route.cy + 28 : route.cy < 155 ? route.cy - 18 : route.cy + 26}
                textAnchor="middle"
                fill={isSelected ? '#f8fafc' : '#94a3b8'}
                fontSize="8.5"
                fontWeight={isSelected ? '700' : '500'}
                fontFamily="JetBrains Mono"
              >
                {route.label}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/12 bg-[#090a0f]/82 px-2.5 py-1 backdrop-blur">
        <span
          className={cx(
            'h-1.5 w-1.5 rounded-full bg-[#38ccdc] shadow-[0_0_8px_#38ccdc]',
            !staticMotion && 'k-dot-pulse',
          )}
        />
        <span className="k-mono text-[10px] uppercase tracking-[0.12em] text-[#eef3fc]">
          {activeRoute?.statusLabel ?? 'No route'} · Schematic
        </span>
      </div>

      <button
        type="button"
        onClick={() => setExpanded(false)}
        aria-expanded={true}
        aria-label="Collapse map to corridor summary tile"
        className="absolute right-3 top-3 rounded-lg border border-white/12 bg-[#090a0f]/84 px-2.5 py-1 k-mono text-[10px] font-semibold text-[#b5c2d9] backdrop-blur transition-colors hover:border-[#38ccdc]/45 hover:text-[#eef3fc] focus-visible:outline-2 focus-visible:outline-[#38ccdc]"
      >
        Collapse
      </button>

      {activeRoute ? (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/12 bg-[#090a0f]/88 px-3 py-2 backdrop-blur-md">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-[12.5px] font-semibold text-[#eef3fc]">{activeRoute.corridor}</span>
              <span className="rounded-md border border-[#38ccdc]/30 bg-[#38ccdc]/12 px-1.5 py-0.5 k-mono text-[9.5px] text-[#38ccdc]">
                {activeRoute.distance}
              </span>
            </div>
            <div className="k-mono mt-0.5 text-[10px] text-[#7e8ca6]">
              {activeRoute.coords} · {activeRoute.units} unit{activeRoute.units === 1 ? '' : 's'} · {activeRoute.challans} challan{activeRoute.challans === 1 ? '' : 's'}
            </div>
          </div>
          {onNavigateRoute && activeRoute.projectId ? (
            <button
              type="button"
              onClick={() => onNavigateRoute(activeRoute)}
              className="shrink-0 rounded-lg border border-[#38ccdc]/40 bg-[#38ccdc]/14 px-2.5 py-1 k-mono text-[10.5px] font-semibold text-[#38ccdc] transition-colors hover:bg-[#38ccdc]/24 focus-visible:outline-2 focus-visible:outline-[#38ccdc]"
            >
              Open site →
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export const SparkBars: React.FC<{ data: number[]; tone?: Tone; height?: number }> = ({ data, tone = 'cyan', height = 32 }) => {
  const max = Math.max(...data, 1);
  return (
    <div className="flex items-end gap-[2px]" style={{ height }} aria-hidden="true">
      {data.map((value, index) => (
        <span
          key={index}
          className="flex-1 rounded-sm"
          style={{
            height: `${Math.max(10, (value / max) * 100)}%`,
            background: index === data.length - 1 ? toneVar(tone) : `color-mix(in srgb, ${toneVar(tone)} 38%, transparent)`,
          }}
        />
      ))}
    </div>
  );
};
