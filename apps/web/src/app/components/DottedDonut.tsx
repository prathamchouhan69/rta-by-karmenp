import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { cx } from '../format';
import { Panel, Select } from '../ui';

export interface DottedSegment {
  label: string;
  value: number;
  color: string;
  tone: 'cyan' | 'violet' | 'amber' | 'rose' | 'sage' | 'neutral';
  formattedValue?: string;
}

interface DottedDonutProps {
  title?: string;
  data: DottedSegment[];
  timeFilters?: { label: string; value: string }[];
  initialTimeFilter?: string;
  selectedLabel?: string | null;
  onSegmentClick?: (segment: DottedSegment | null, filteredData: DottedSegment[]) => void;
  onTimeFilterChange?: (filter: string) => void;
  fallbackText?: string;
  centerLabel?: string;
  className?: string;
}

const RING_RADII = [61, 69, 77, 85] as const;

export const DottedDonut: React.FC<DottedDonutProps> = ({
  title = 'Breakdown',
  data,
  timeFilters,
  initialTimeFilter,
  selectedLabel: controlledSelected,
  onSegmentClick,
  onTimeFilterChange,
  fallbackText = 'No breakdown data available',
  centerLabel,
  className,
}) => {
  const { reducedMotion } = useApp();
  const [uncontrolledSelected, setUncontrolledSelected] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] = useState(initialTimeFilter ?? timeFilters?.[0]?.value ?? '');

  const selectedSegment = controlledSelected !== undefined ? controlledSelected : uncontrolledSelected;
  const total = useMemo(() => data.reduce((sum, d) => sum + Math.max(0, d.value), 0), [data]);

  const activeObj = useMemo(
    () => (selectedSegment ? data.find((d) => d.label === selectedSegment) ?? null : null),
    [data, selectedSegment],
  );

  const segmentDots = useMemo(() => {
    const center = 100;
    const sum = total > 0 ? total : 1;
    let startDeg = -90;
    const gapDeg = data.filter((d) => d.value > 0).length > 1 ? 5 : 0;

    return data.map((segment) => {
      const value = Math.max(0, segment.value);
      const rawSweep = (value / sum) * 360;
      const sweep = Math.max(0, rawSweep - (rawSweep > gapDeg * 1.4 ? gapDeg : 0));
      const dots: Array<{ x: number; y: number; r: number }> = [];

      if (value > 0 && sweep > 0) {
        RING_RADII.forEach((radius, ringIdx) => {
          const arcLen = (sweep * Math.PI * radius) / 180;
          const count = Math.max(1, Math.floor(arcLen / 6.8));
          const stepDeg = count > 1 ? sweep / count : 0;
          const angularOffset = ringIdx % 2 === 1 ? stepDeg * 0.5 : 0;
          for (let i = 0; i < count; i += 1) {
            const deg = startDeg + gapDeg / 2 + i * stepDeg + angularOffset;
            const rad = (deg * Math.PI) / 180;
            dots.push({
              x: center + Math.cos(rad) * radius,
              y: center + Math.sin(rad) * radius,
              r: ringIdx === 1 || ringIdx === 2 ? 2.15 : 1.75,
            });
          }
        });
      }

      startDeg += rawSweep;
      return { segment, dots };
    });
  }, [data, total]);

  const selectSegment = (segment: DottedSegment | null) => {
    if (!segment || selectedSegment === segment.label) {
      if (controlledSelected === undefined) setUncontrolledSelected(null);
      onSegmentClick?.(null, data);
      return;
    }
    if (controlledSelected === undefined) setUncontrolledSelected(segment.label);
    onSegmentClick?.(segment, [segment]);
  };

  const handleKeyDown = (e: React.KeyboardEvent, segment: DottedSegment) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectSegment(segment);
    }
  };

  const centerValue = activeObj
    ? activeObj.formattedValue ?? String(activeObj.value)
    : centerLabel ?? (total > 0 ? String(total) : '—');

  return (
    <Panel className={cx('relative', className)}>
      {data.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="text-[var(--k-t3)] k-mono text-[11px]">{fallbackText}</div>
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="k-title text-[16px]">{title}</h3>
            {timeFilters && timeFilters.length > 1 ? (
              <Select
                size="sm"
                className="!w-auto min-w-[116px] k-mono text-[11px]"
                value={timeFilter}
                onChange={(e) => {
                  setTimeFilter(e.target.value);
                  onTimeFilterChange?.(e.target.value);
                }}
                options={timeFilters}
                aria-label="Time range filter"
              />
            ) : null}
          </div>

          <div className="mx-auto relative flex items-center justify-center" style={{ width: 200, height: 200 }}>
            <svg
              viewBox="0 0 200 200"
              className="h-full w-full"
              role="img"
              aria-label={`${title}: ${data.map((d) => `${d.label} ${d.formattedValue ?? d.value}`).join(', ')}`}
            >
              <circle
                cx="100"
                cy="100"
                r="73"
                fill="none"
                stroke="var(--k-line)"
                strokeWidth="1"
                strokeDasharray="1.5 5"
                opacity="0.55"
              />
              {segmentDots.map(({ segment, dots }) => {
                const isSelected = selectedSegment === segment.label;
                const dimmed = Boolean(selectedSegment && !isSelected);
                return (
                  <g
                    key={segment.label}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${segment.label}: ${segment.formattedValue ?? segment.value}`}
                    onClick={() => selectSegment(segment)}
                    onKeyDown={(e) => handleKeyDown(e, segment)}
                    className="cursor-pointer outline-none focus-visible:opacity-100"
                    style={{
                      opacity: dimmed ? 0.28 : 1,
                      transition: reducedMotion ? 'none' : 'opacity 180ms ease',
                    }}
                  >
                    {dots.map((dot, idx) => (
                      <circle
                        key={idx}
                        cx={dot.x}
                        cy={dot.y}
                        r={isSelected ? dot.r + 0.35 : dot.r}
                        fill={segment.color}
                      />
                    ))}
                  </g>
                );
              })}
            </svg>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="text-center px-3">
                <div className="k-number-hero text-[22px] text-[var(--k-t1)] k-mono">{centerValue}</div>
                <div className="k-label mt-1 text-[11px] text-[var(--k-t3)]">
                  {activeObj ? activeObj.label : 'Total'}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-2" role="list" aria-label="Breakdown segments">
            {data.map((segment) => {
              const isSelected = selectedSegment === segment.label;
              const pct = total > 0 ? Math.round((segment.value / total) * 100) : 0;
              return (
                <button
                  key={segment.label}
                  type="button"
                  onClick={() => selectSegment(segment)}
                  onKeyDown={(e) => handleKeyDown(e, segment)}
                  className={cx(
                    'flex items-center gap-1.5 rounded-xl px-3 py-1.5 k-mono text-[10.5px] font-semibold border transition-colors focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] focus-visible:outline-offset-1',
                    isSelected
                      ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                      : 'bg-[var(--k-inset)] text-[var(--k-t2)] border-[var(--k-line)] hover:border-[var(--k-line-strong)] hover:text-[var(--k-t1)]',
                  )}
                  role="listitem"
                  aria-pressed={isSelected}
                  aria-label={`${segment.label}: ${segment.formattedValue ?? segment.value} (${pct}%)`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                  <span>{segment.label}</span>
                  <span className="opacity-70">{pct}%</span>
                </button>
              );
            })}
          </div>

          {selectedSegment ? (
            <div className="mt-3 flex items-center justify-center">
              <button
                type="button"
                onClick={() => selectSegment(null)}
                className="k-btn !min-h-[30px] !rounded-lg !px-3 !text-[11.5px] text-[var(--k-cyan)] border-[var(--k-cyan)]/35 hover:border-[var(--k-cyan)]"
              >
                Clear filter
              </button>
            </div>
          ) : null}
        </>
      )}
    </Panel>
  );
};

export default DottedDonut;