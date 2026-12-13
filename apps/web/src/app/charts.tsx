import React, { useId, useMemo } from 'react';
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
import type { Tone } from './types';
import { cx, inrCompact } from './format';
import { toneVar } from './ui';

export const CashFlowArea: React.FC<{
  data: { month: string; inflow: number; outflow: number; net: number }[];
  height?: number;
}> = ({ data, height = 230 }) => {
  const id = useId().replace(/:/g, '');
  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 6, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={`in-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-cyan)" stopOpacity={0.34} />
              <stop offset="100%" stopColor="var(--k-cyan)" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id={`out-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-violet)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--k-violet)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} dy={6} />
          <YAxis axisLine={false} tickLine={false} width={54} tickFormatter={(value: number) => `₹${value}L`} />
          <Area
            type="monotone"
            dataKey="inflow"
            stroke="var(--k-cyan)"
            strokeWidth={2.2}
            fill={`url(#in-${id})`}
            dot={{ r: 2.5, fill: 'var(--k-cyan)', strokeWidth: 0 }}
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="outflow"
            stroke="var(--k-violet)"
            strokeWidth={1.7}
            fill={`url(#out-${id})`}
            isAnimationActive={false}
          />
          <Line
            type="monotone"
            dataKey="net"
            stroke="var(--k-amber)"
            strokeWidth={1.5}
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
        <BarChart data={data} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} barGap={5}>
          <defs>
            <linearGradient id={`rev-violet-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-violet)" stopOpacity={0.95} />
              <stop offset="100%" stopColor="var(--k-violet)" stopOpacity={0.35} />
            </linearGradient>
            <linearGradient id={`rev-cyan-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--k-cyan)" stopOpacity={0.98} />
              <stop offset="100%" stopColor="var(--k-cyan)" stopOpacity={0.38} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="2 4" vertical={false} />
          <XAxis dataKey="month" axisLine={false} tickLine={false} dy={6} />
          <YAxis axisLine={false} tickLine={false} width={44} tickFormatter={(value: number) => `${value}L`} />
          <Bar
            dataKey="target"
            fill="var(--k-inset)"
            stroke="var(--k-line-strong)"
            strokeWidth={1}
            radius={[6, 6, 0, 0]}
            maxBarSize={18}
            isAnimationActive={false}
          />
          <Bar dataKey="revenue" radius={[6, 6, 0, 0]} maxBarSize={18} isAnimationActive={false}>
            {data.map((entry, index) => (
              <Cell
                key={entry.month}
                fill={index === data.length - 1 ? `url(#rev-cyan-${id})` : `url(#rev-violet-${id})`}
              />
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

const DONUT_RING_RADII = [61, 69, 77, 85] as const;

export const DottedArcDonut: React.FC<{
  data: { name: string; value: number; color: string }[];
  total: string;
  caption: string;
  height?: number;
  tone?: Tone;
  selectedSegment?: string | null;
  onSelectSegment?: (name: string | null) => void;
}> = ({ data, total, caption, selectedSegment = null, onSelectSegment }) => {
  const { reducedMotion } = useApp();
  const size = 200;
  const center = size / 2;
  const sum = useMemo(() => data.reduce((acc, item) => acc + Math.max(0, item.value), 0) || 1, [data]);

  const segmentsWithDots = useMemo(() => {
    const activeCount = data.filter((d) => d.value > 0).length;
    const gapDeg = activeCount > 1 ? 5 : 0;
    let angle = -90;
    return data.map((segment) => {
      const val = Math.max(0, segment.value);
      const rawSweep = (val / sum) * 360;
      const sweep = Math.max(0, rawSweep - (rawSweep > gapDeg * 1.4 ? gapDeg : 0));
      const dots: Array<{ x: number; y: number; r: number }> = [];

      if (val > 0 && sweep > 0) {
        DONUT_RING_RADII.forEach((radius, ringIdx) => {
          const arcLen = (sweep * Math.PI * radius) / 180;
          const steps = Math.max(1, Math.floor(arcLen / 6.8));
          const stepDeg = steps > 1 ? sweep / steps : 0;
          const offsetDeg = ringIdx % 2 === 1 ? stepDeg * 0.5 : 0;
          for (let index = 0; index < steps; index += 1) {
            const degrees = angle + gapDeg / 2 + index * stepDeg + offsetDeg;
            const radians = (degrees * Math.PI) / 180;
            dots.push({
              x: center + Math.cos(radians) * radius,
              y: center + Math.sin(radians) * radius,
              r: ringIdx === 1 || ringIdx === 2 ? 2.15 : 1.75,
            });
          }
        });
      }

      angle += rawSweep;
      return { segment, dots };
    });
  }, [center, data, sum]);

  const selectedItem = selectedSegment ? data.find((d) => d.name === selectedSegment) ?? null : null;
  const centerAmount = selectedItem ? inrCompact(selectedItem.value) : total;
  const centerCaption = selectedItem ? selectedItem.name : caption;

  const toggleSegment = (name: string) => {
    if (!onSelectSegment) return;
    onSelectSegment(selectedSegment === name ? null : name);
  };

  return (
    <div className="flex flex-col items-center gap-4 md:flex-row md:items-center md:justify-between">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label={`Receivables ageing: ${data.map((item) => `${item.name} ${inrCompact(item.value)}`).join(', ')}`}
        >
          <circle
            cx={center}
            cy={center}
            r={73}
            fill="none"
            stroke="var(--k-line)"
            strokeWidth={1}
            strokeDasharray="1.5 5"
            opacity={0.55}
          />
          {segmentsWithDots.map(({ segment, dots }) => {
            const isSelected = selectedSegment === segment.name;
            const dimmed = Boolean(selectedSegment && !isSelected);
            const interactive = Boolean(onSelectSegment);
            return (
              <g
                key={segment.name}
                role={interactive ? 'button' : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-pressed={interactive ? isSelected : undefined}
                aria-label={interactive ? `Filter by ${segment.name}: ${inrCompact(segment.value)}` : undefined}
                onClick={interactive ? () => toggleSegment(segment.name) : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleSegment(segment.name);
                        }
                      }
                    : undefined
                }
                className={cx(interactive && 'cursor-pointer outline-none')}
                style={{
                  opacity: dimmed ? 0.26 : 1,
                  transition: reducedMotion ? 'none' : 'opacity 180ms ease',
                }}
              >
                {dots.map((dot, index) => (
                  <circle
                    key={index}
                    cx={dot.x}
                    cy={dot.y}
                    r={isSelected ? dot.r + 0.35 : dot.r}
                    fill={segment.color}
                    opacity={0.94}
                  />
                ))}
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <div className="k-eyebrow">{selectedItem ? 'bucket' : 'open AR'}</div>
          <div className="k-number-hero mt-1 text-[23px] text-[var(--k-t1)]">{centerAmount}</div>
          <div className="mt-1 text-[11px] text-[var(--k-t3)]">{centerCaption}</div>
        </div>
      </div>

      <div className="w-full space-y-2">
        {data.map((item) => {
          const isSelected = selectedSegment === item.name;
          const pct = Math.round((Math.max(0, item.value) / sum) * 100);
          if (!onSelectSegment) {
            return (
              <div key={item.name} className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-[11px] text-[var(--k-t2)]">
                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                  {item.name}
                </span>
                <span className="k-num text-[11px] font-semibold text-[var(--k-t1)]">{inrCompact(item.value)}</span>
              </div>
            );
          }
          return (
            <button
              key={item.name}
              type="button"
              onClick={() => toggleSegment(item.name)}
              aria-pressed={isSelected}
              className={cx(
                'flex w-full items-center justify-between gap-3 rounded-xl border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] focus-visible:outline-offset-1',
                isSelected
                  ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                  : 'border-transparent hover:border-[var(--k-line)] hover:bg-[var(--k-inset)]',
              )}
            >
              <span className="flex items-center gap-2 text-[11.5px] font-medium text-[var(--k-t2)]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: item.color }} />
                <span>{item.name}</span>
                <span className="k-mono text-[10px] text-[var(--k-t3)]">{pct}%</span>
              </span>
              <span className="k-num text-[11.5px] font-semibold text-[var(--k-t1)]">{inrCompact(item.value)}</span>
            </button>
          );
        })}
        {onSelectSegment && selectedSegment ? (
          <div className="pt-1 flex justify-end">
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
}> = ({
  className,
  height = 268,
  routes = DEFAULT_ROUTE_TILES,
  selectedRouteId,
  onSelectRoute,
  onNavigateRoute,
}) => {
  const activeRoute =
    routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? DEFAULT_ROUTE_TILES[0];

  const stepSelection = (delta: number) => {
    if (!onSelectRoute || routes.length === 0 || !activeRoute) return;
    const idx = routes.findIndex((r) => r.id === activeRoute.id);
    const nextIdx = (idx + delta + routes.length) % routes.length;
    const target = routes[nextIdx];
    if (target) onSelectRoute(target.id);
  };

  return (
    <div
      className={cx(
        'relative overflow-hidden rounded-2xl border border-[var(--k-line)] bg-[#05070b]',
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
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>
          <pattern id="map-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="520" height="260" fill="#05070b" />
        <rect width="520" height="260" fill="url(#map-grid)" />
        <path d="M-20 186 C 80 170, 120 128, 210 142 S 350 200, 540 118" fill="none" stroke="rgba(34,211,238,0.10)" strokeWidth="34" strokeLinecap="round" />
        <path d="M-20 186 C 80 170, 120 128, 210 142 S 350 200, 540 118" fill="none" stroke="rgba(34,211,238,0.35)" strokeWidth="1" strokeDasharray="5 6" />
        <path d="M 58 218 C 120 208, 160 178, 238 180 S 380 212, 480 168" fill="none" stroke="rgba(167,139,250,0.22)" strokeWidth="1.5" strokeDasharray="4 5" />

        {activeRoute ? (
          <circle cx={activeRoute.cx} cy={activeRoute.cy} r="52" fill="url(#map-glow)" />
        ) : null}

        <g className="animate-karm-route">
          <path d="M 92 162 C 140 150, 210 136, 278 148" fill="none" stroke="#22d3ee" strokeWidth="1.8" strokeDasharray="6 6" strokeOpacity="0.88" />
        </g>
        <g className="animate-karm-route" style={{ animationDelay: '-1.2s' }}>
          <path d="M 292 150 C 340 148, 380 160, 428 168" fill="none" stroke="#a78bfa" strokeWidth="1.8" strokeDasharray="6 6" strokeOpacity="0.82" />
        </g>

        {routes.map((route) => {
          const isSelected = activeRoute?.id === route.id;
          const color = route.tone === 'violet' ? '#a78bfa' : route.tone === 'amber' ? '#fbbf68' : '#22d3ee';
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
              <circle cx={route.cx} cy={route.cy} r={22} fill="transparent" />
              {isSelected ? (
                <>
                  <circle cx={route.cx} cy={route.cy} r="20" fill="none" stroke={color} strokeOpacity="0.28" strokeWidth="1.5" />
                  <circle cx={route.cx} cy={route.cy} r="13" fill="none" stroke={color} strokeOpacity="0.72" strokeWidth="1.5" />
                </>
              ) : (
                <circle cx={route.cx} cy={route.cy} r="11" fill="none" stroke={color} strokeOpacity="0.32" />
              )}
              <circle cx={route.cx} cy={route.cy} r={isSelected ? 6.5 : 5} fill={color} />
              <text
                x={route.cx}
                y={route.cy < 155 ? route.cy - 22 : route.cy + 32}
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

        <text x="16" y="24" fill="#64748b" fontSize="7.5" fontFamily="JetBrains Mono">
          {activeRoute ? `${activeRoute.corridor.toUpperCase()} · ${activeRoute.coords}` : 'BHOPAL OPERATING CORRIDOR'}
        </text>
      </svg>

      <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 backdrop-blur">
        <span className="h-1.5 w-1.5 rounded-full bg-[#22d3ee] shadow-[0_0_8px_#22d3ee]" />
        <span className="k-mono text-[10px] uppercase tracking-[0.12em] text-[#cbd5e1]">
          {activeRoute?.statusLabel ?? 'Live corridor'}
        </span>
      </div>

      {activeRoute ? (
        <div className="absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/15 bg-[#070b14]/90 px-3 py-2 backdrop-blur-md">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="k-mono truncate text-[11px] font-semibold text-white">{activeRoute.corridor}</span>
              <span className="rounded-md border border-cyan-400/30 bg-cyan-500/15 px-1.5 py-0.5 k-mono text-[10px] text-cyan-200">
                {activeRoute.statusLabel}
              </span>
            </div>
            <div className="k-mono mt-0.5 text-[10px] text-slate-400">
              {activeRoute.distance} · {activeRoute.units} unit{activeRoute.units === 1 ? '' : 's'} · {activeRoute.challans} challan{activeRoute.challans === 1 ? '' : 's'}
            </div>
          </div>
          {onNavigateRoute ? (
            <button
              type="button"
              onClick={() => onNavigateRoute(activeRoute)}
              className="shrink-0 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 k-mono text-[10.5px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 focus-visible:outline-2 focus-visible:outline-cyan-400"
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
