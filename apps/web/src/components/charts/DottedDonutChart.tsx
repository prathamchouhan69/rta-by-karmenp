import React, { useMemo, useState } from 'react';
import { cx } from '../../app/format';

interface DottedDonutChartProps {
  data: { name: string; value: number; color: string }[];
  title: string;
  subtitle?: string;
  timeRange?: string;
  onTimeRangeChange?: (range: string) => void;
  timeRanges?: string[];
  height?: number;
}

const RING_RADII = [61, 69, 77, 85] as const;

export const DottedDonutChart: React.FC<DottedDonutChartProps> = ({
  data,
  title,
  subtitle,
  timeRange,
  onTimeRangeChange,
  timeRanges,
  height = 220,
}) => {
  const [activeSegment, setActiveSegment] = useState<string | null>(null);
  const total = useMemo(() => data.reduce((sum, d) => sum + Math.max(0, d.value), 0), [data]);

  const segments = useMemo(() => {
    const sum = total > 0 ? total : 1;
    const activeCount = data.filter((d) => d.value > 0).length;
    const gapDeg = activeCount > 1 ? 5 : 0;
    let angle = -90;

    return data.map((entry) => {
      const val = Math.max(0, entry.value);
      const rawSweep = (val / sum) * 360;
      const sweep = Math.max(0, rawSweep - (rawSweep > gapDeg * 1.4 ? gapDeg : 0));
      const dots: Array<{ x: number; y: number; r: number }> = [];

      if (val > 0 && sweep > 0) {
        RING_RADII.forEach((radius, ringIdx) => {
          const arcLen = (sweep * Math.PI * radius) / 180;
          const steps = Math.max(1, Math.floor(arcLen / 6.8));
          const stepDeg = steps > 1 ? sweep / steps : 0;
          const offsetDeg = ringIdx % 2 === 1 ? stepDeg * 0.5 : 0;
          for (let i = 0; i < steps; i += 1) {
            const deg = angle + gapDeg / 2 + i * stepDeg + offsetDeg;
            const rad = (deg * Math.PI) / 180;
            dots.push({
              x: 100 + Math.cos(rad) * radius,
              y: 100 + Math.sin(rad) * radius,
              r: ringIdx === 1 || ringIdx === 2 ? 2.15 : 1.75,
            });
          }
        });
      }

      angle += rawSweep;
      return { entry, dots };
    });
  }, [data, total]);

  const handleSegmentClick = (name: string) => {
    setActiveSegment((prev) => (prev === name ? null : name));
  };

  const formatValue = (val: number) => {
    if (val >= 10000000) return `₹${(val / 10000000).toFixed(2)} Cr`;
    if (val >= 100000) return `₹${(val / 100000).toFixed(2)} L`;
    return `₹${val.toLocaleString('en-IN')}`;
  };

  const selectedEntry = activeSegment ? data.find((d) => d.name === activeSegment) ?? null : null;

  return (
    <div className="w-full rounded-2xl border border-[var(--k-line)] bg-[var(--k-panel)] p-4 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--k-t1)]">{title}</h4>
          {subtitle ? <p className="mt-0.5 text-[11px] text-[var(--k-t3)]">{subtitle}</p> : null}
        </div>

        {timeRanges && timeRanges.length > 1 && onTimeRangeChange ? (
          <select
            value={timeRange ?? timeRanges[0]}
            onChange={(e) => onTimeRangeChange(e.target.value)}
            className="k-select !w-auto !min-h-[32px] !py-1 !pl-3 !pr-8 k-mono text-[11px]"
            aria-label="Time range filter"
          >
            {timeRanges.map((range) => (
              <option key={range} value={range}>
                {range}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <div className="mx-auto relative flex items-center justify-center" style={{ width: height, height }}>
        <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={title}>
          {segments.map(({ entry, dots }) => {
            const isSelected = activeSegment === entry.name;
            const dimmed = Boolean(activeSegment && !isSelected);
            return (
              <g
                key={entry.name}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                aria-label={`${entry.name}: ${formatValue(entry.value)}`}
                onClick={() => handleSegmentClick(entry.name)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSegmentClick(entry.name);
                  }
                }}
                className="cursor-pointer outline-none"
                style={{ opacity: dimmed ? 0.28 : 1 }}
              >
                {dots.map((dot, idx) => (
                  <circle key={idx} cx={dot.x} cy={dot.y} r={isSelected ? dot.r + 0.35 : dot.r} fill={entry.color} />
                ))}
              </g>
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <div className="k-num text-[20px] font-bold text-[var(--k-t1)]">
            {formatValue(selectedEntry ? selectedEntry.value : total)}
          </div>
          <div className="text-[11px] text-[var(--k-t3)]">{selectedEntry ? selectedEntry.name : 'Total'}</div>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-2" role="list" aria-label="Legend">
        {data.map((entry) => {
          const isSelected = activeSegment === entry.name;
          const pct = total > 0 ? ((entry.value / total) * 100).toFixed(1) : '0.0';
          return (
            <button
              key={entry.name}
              type="button"
              onClick={() => handleSegmentClick(entry.name)}
              className={cx(
                'flex items-center gap-1.5 rounded-xl border px-3 py-1.5 k-mono text-[11px] transition-colors',
                isSelected
                  ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                  : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]',
              )}
              aria-pressed={isSelected}
              aria-label={`${entry.name}: ${formatValue(entry.value)}`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="font-medium">{entry.name}</span>
              <span className="opacity-70">{pct}%</span>
            </button>
          );
        })}
      </div>

      {activeSegment ? (
        <div className="flex items-center justify-center gap-2 text-xs text-[var(--k-t2)]" role="status" aria-live="polite">
          <span>
            Filtering by <strong className="text-[var(--k-t1)]">{activeSegment}</strong>
          </span>
          <button
            type="button"
            onClick={() => setActiveSegment(null)}
            className="k-mono font-semibold text-[var(--k-cyan)] hover:underline"
            aria-label="Clear filter"
          >
            Clear filter
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default DottedDonutChart;