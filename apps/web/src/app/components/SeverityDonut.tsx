import React, { useId, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cx } from '../format';
import { Panel, toneVar } from '../ui';
import type { Tone } from '../types';

export interface SeveritySegment {
  id: string;
  label: string;
  value: number;
  tone: Tone;
  pattern?: 'hatch' | 'cross' | 'dots' | 'solid';
  description?: string;
}

export interface SeverityDonutProps {
  segments: SeveritySegment[];
  selectedId?: string | null;
  onSelectChange?: (id: string | null) => void;
  title?: string;
  subtitle?: string;
  emptyLabel?: string;
  compact?: boolean;
  className?: string;
}

function polarToCartesian(cxPos: number, cyPos: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cxPos + r * Math.cos(rad),
    y: cyPos + r * Math.sin(rad),
  };
}

function describeDonutArc(
  cxPos: number,
  cyPos: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  endDeg: number,
): string {
  const span = Math.max(0.5, Math.min(359.4, endDeg - startDeg));
  const clampedEnd = startDeg + span;
  const p1 = polarToCartesian(cxPos, cyPos, outerR, startDeg);
  const p2 = polarToCartesian(cxPos, cyPos, outerR, clampedEnd);
  const p3 = polarToCartesian(cxPos, cyPos, innerR, clampedEnd);
  const p4 = polarToCartesian(cxPos, cyPos, innerR, startDeg);
  const largeArc = span > 180 ? 1 : 0;
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const DEFAULT_PATTERN_BY_INDEX: Array<'hatch' | 'dots' | 'cross' | 'solid'> = [
  'hatch',
  'dots',
  'cross',
  'solid',
];

export const SeverityDonut: React.FC<SeverityDonutProps> = ({
  segments,
  selectedId: controlledSelected,
  onSelectChange,
  title = 'Severity breakdown',
  subtitle,
  emptyLabel = 'No severity records available',
  compact = false,
  className,
}) => {
  const { reducedMotion } = useApp();
  const uid = useId().replace(/:/g, '');
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const selectedId = controlledSelected !== undefined ? controlledSelected : internalSelected;

  const setSelected = (next: string | null) => {
    if (controlledSelected === undefined) {
      setInternalSelected(next);
    }
    onSelectChange?.(next);
  };

  const toggleSegment = (id: string) => {
    setSelected(selectedId === id ? null : id);
  };

  const nonZeroCount = segments.filter((s) => s.value > 0).length;
  const total = useMemo(
    () => segments.reduce((sum, s) => sum + Math.max(0, s.value), 0),
    [segments],
  );

  const computedSegments = useMemo(() => {
    if (total <= 0) return [];
    const gapDeg = nonZeroCount > 1 ? 4.5 : 0;
    let cursor = 0;
    return segments
      .map((seg, idx) => {
        const val = Math.max(0, seg.value);
        const sweep = (val / total) * 360;
        const start = cursor + (sweep > gapDeg * 1.5 ? gapDeg / 2 : 0);
        const end = cursor + sweep - (sweep > gapDeg * 1.5 ? gapDeg / 2 : 0);
        cursor += sweep;
        const pattern = seg.pattern ?? DEFAULT_PATTERN_BY_INDEX[idx % DEFAULT_PATTERN_BY_INDEX.length] ?? 'solid';
        const color = toneVar(seg.tone);
        return {
          seg,
          val,
          pct: Math.round((val / total) * 100),
          start,
          end,
          pattern,
          color,
          patternId: `sev-pat-${uid}-${seg.id}`,
        };
      })
      .filter((entry) => entry.val > 0);
  }, [nonZeroCount, segments, total, uid]);

  const activeEntry = computedSegments.find((c) => c.seg.id === selectedId) ?? null;
  const svgSize = compact ? 152 : 188;
  const center = svgSize / 2;
  const outerR = compact ? 66 : 82;
  const innerR = compact ? 44 : 55;

  return (
    <Panel className={cx(compact ? 'p-4' : 'p-5', className)}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="k-title text-[15px]">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[11px] k-faint">{subtitle}</p> : null}
        </div>
        {selectedId ? (
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="rounded-lg border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-2.5 py-1 k-mono text-[10.5px] font-semibold text-[var(--k-cyan)] hover:brightness-110"
          >
            Clear filter
          </button>
        ) : null}
      </div>

      {total <= 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-[var(--k-line)] px-4 py-6 text-center text-[11.5px] k-faint">
          {emptyLabel}
        </div>
      ) : (
        <div className={cx('mt-4 flex flex-col items-center gap-4', compact ? 'sm:flex-row' : 'md:flex-row md:justify-between')}>
          <div className="relative shrink-0" style={{ width: svgSize, height: svgSize }}>
            <svg
              width={svgSize}
              height={svgSize}
              viewBox={`0 0 ${svgSize} ${svgSize}`}
              role="img"
              aria-label={`${title}: ${segments.map((s) => `${s.label} ${s.value}`).join(', ')}`}
            >
              <defs>
                {computedSegments.map(({ patternId, pattern, color }) => {
                  if (pattern === 'solid') return null;
                  if (pattern === 'hatch') {
                    return (
                      <pattern key={patternId} id={patternId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(40)">
                        <rect width="7" height="7" fill={color} fillOpacity="0.28" />
                        <line x1="0" y1="0" x2="0" y2="7" stroke={color} strokeWidth="3" />
                      </pattern>
                    );
                  }
                  if (pattern === 'cross') {
                    return (
                      <pattern key={patternId} id={patternId} width="8" height="8" patternUnits="userSpaceOnUse">
                        <rect width="8" height="8" fill={color} fillOpacity="0.25" />
                        <path d="M 0 0 L 8 8 M 8 0 L 0 8" stroke={color} strokeWidth="1.8" />
                      </pattern>
                    );
                  }
                  return (
                    <pattern key={patternId} id={patternId} width="7" height="7" patternUnits="userSpaceOnUse">
                      <rect width="7" height="7" fill={color} fillOpacity="0.22" />
                      <circle cx="3.5" cy="3.5" r="1.65" fill={color} />
                    </pattern>
                  );
                })}
              </defs>

              <circle
                cx={center}
                cy={center}
                r={(outerR + innerR) / 2}
                fill="none"
                stroke="var(--k-line)"
                strokeWidth={outerR - innerR}
                opacity={0.35}
              />

              {computedSegments.map(({ seg, start, end, pattern, color, patternId }) => {
                const isSelected = selectedId === seg.id;
                const dimmed = Boolean(selectedId && !isSelected);
                const d = describeDonutArc(
                  center,
                  center,
                  isSelected ? outerR + 3 : outerR,
                  innerR,
                  start,
                  end,
                );
                return (
                  <path
                    key={seg.id}
                    d={d}
                    fill={pattern === 'solid' ? color : `url(#${patternId})`}
                    stroke={isSelected ? 'var(--k-t1)' : color}
                    strokeWidth={isSelected ? 1.8 : 1}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`Filter by ${seg.label}: ${seg.value}`}
                    onClick={() => toggleSegment(seg.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleSegment(seg.id);
                      }
                    }}
                    className="cursor-pointer outline-none"
                    style={{
                      opacity: dimmed ? 0.28 : 1,
                      transition: reducedMotion ? 'none' : 'opacity 180ms ease',
                    }}
                  />
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
              <div className="k-eyebrow">{activeEntry ? activeEntry.seg.label : 'total'}</div>
              <div className="k-number-hero mt-0.5 text-[22px] text-[var(--k-t1)]">
                {activeEntry ? activeEntry.val : total}
              </div>
              <div className="mt-0.5 k-mono text-[10px] text-[var(--k-t3)]">
                {activeEntry ? `${activeEntry.pct}% share` : `${nonZeroCount} levels`}
              </div>
            </div>
          </div>

          <div className="w-full flex-1 space-y-1.5" role="list" aria-label="Severity filter controls">
            {segments.map((seg, idx) => {
              const isSelected = selectedId === seg.id;
              const pct = total > 0 ? Math.round((Math.max(0, seg.value) / total) * 100) : 0;
              const color = toneVar(seg.tone);
              const pattern = seg.pattern ?? DEFAULT_PATTERN_BY_INDEX[idx % DEFAULT_PATTERN_BY_INDEX.length] ?? 'solid';
              return (
                <button
                  key={seg.id}
                  type="button"
                  role="listitem"
                  aria-pressed={isSelected}
                  disabled={seg.value <= 0}
                  onClick={() => toggleSegment(seg.id)}
                  className={cx(
                    'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] disabled:cursor-not-allowed disabled:opacity-45',
                    isSelected
                      ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                      : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:border-[var(--k-line-strong)] hover:text-[var(--k-t1)]',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <svg width="12" height="12" viewBox="0 0 12 12" className="shrink-0 rounded-sm" aria-hidden="true">
                      <rect width="12" height="12" rx="3" fill={color} fillOpacity={pattern === 'solid' ? 0.9 : 0.25} stroke={color} strokeWidth="1.2" />
                      {pattern === 'hatch' ? <line x1="2" y1="10" x2="10" y2="2" stroke={color} strokeWidth="1.6" /> : null}
                      {pattern === 'cross' ? <path d="M2 2 L10 10 M10 2 L2 10" stroke={color} strokeWidth="1.4" /> : null}
                      {pattern === 'dots' ? <circle cx="6" cy="6" r="2.2" fill={color} /> : null}
                    </svg>
                    <span className="truncate text-[12px] font-semibold">{seg.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 k-mono text-[11px]">
                    <span className="text-[var(--k-t3)]">{pct}%</span>
                    <span className="font-bold text-[var(--k-t1)]">{seg.value}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Panel>
  );
};

export default SeverityDonut;