import React, { useState } from 'react';
import { Download, Table as TableIcon } from 'lucide-react';
import { sanitizeDownloadName, toCsv, triggerBrowserDownload } from '../../lib/export-helpers';

export interface ChartDatumRow {
  id: string;
  label: string;
  /** Verbatim text straight from Zoho Books (or operational count text) */
  displayText: string;
  /** Optional raw string for CSV export (defaults to displayText) */
  rawText?: string;
  category?: string;
  note?: string;
  color: string;
}

export interface ChartFrameProps {
  title: string;
  description: string;
  sourceLabel?: string;
  tierLabel?: 'Tier A' | 'Tier B';
  rows: ChartDatumRow[];
  activeIndex: number | null;
  onActiveChange: (index: number | null) => void;
  valueColumnLabel?: string;
  children: React.ReactNode;
  headerRight?: React.ReactNode;
  className?: string;
}

export const ChartFrame: React.FC<ChartFrameProps> = ({
  title,
  description,
  sourceLabel = 'Zoho Books (verbatim)',
  tierLabel,
  rows,
  activeIndex,
  onActiveChange,
  valueColumnLabel = 'Value (Zoho text)',
  children,
  headerRight,
  className = '',
}) => {
  const [showTable, setShowTable] = useState(false);

  const exportCsv = () => {
    const headers = ['Label', valueColumnLabel, 'Category', 'Source Note'];
    const csvRows = rows.map((row) => [
      row.label,
      row.rawText ?? row.displayText,
      row.category ?? '',
      row.note ?? sourceLabel,
    ]);
    triggerBrowserDownload(sanitizeDownloadName(`rta-chart-${title}`, 'csv'), toCsv(headers, csvRows));
  };

  const activeRow = activeIndex !== null && activeIndex >= 0 && activeIndex < rows.length ? rows[activeIndex] : null;

  return (
    <figure
      className={`rounded-2xl border border-[var(--k-line)] bg-[var(--k-panel)] p-4 shadow-sm ${className}`}
      aria-label={title}
    >
      <figcaption className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold tracking-tight text-[var(--k-t1)]">{title}</h3>
            {tierLabel ? (
              <span className="rounded border border-[var(--k-line)] bg-[var(--k-inset)] px-1.5 py-0.5 k-mono text-[10px] text-[var(--k-t3)]">
                {tierLabel}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[11.5px] text-[var(--k-t3)]">{description}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {headerRight}
          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--k-t2)] hover:text-[var(--k-t1)]"
            aria-expanded={showTable}
          >
            <TableIcon size={12} /> {showTable ? 'Hide table' : 'Table'}
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--k-cyan)] hover:bg-[var(--k-cyan-soft)]"
          >
            <Download size={12} /> Export CSV
          </button>
        </div>
      </figcaption>

      {/* Active linked tooltip bar (verbatim Zoho text only) */}
      <div className="mt-2.5 flex min-h-[26px] items-center justify-between rounded-lg border border-[var(--k-line)]/70 bg-[var(--k-inset)]/70 px-3 py-1 text-[11px]">
        {activeRow ? (
          <>
            <span className="flex items-center gap-2 font-medium text-[var(--k-t1)]">
              <span className="h-2 w-2 rounded-full" style={{ background: activeRow.color }} />
              {activeRow.label}
              {activeRow.note ? <span className="text-[var(--k-t3)]">· {activeRow.note}</span> : null}
            </span>
            <span data-money={activeRow.rawText ?? activeRow.displayText} className="k-mono font-semibold text-[var(--k-cyan)] select-text">
              {activeRow.displayText}
            </span>
          </>
        ) : (
          <span className="text-[var(--k-t3)]">Hover, focus, or tap any mark or legend item to inspect verbatim {sourceLabel} values.</span>
        )}
      </div>

      {/* Visual chart slot */}
      <div className="mt-3">{children}</div>

      {/* Linked interactive legend */}
      {rows.length > 0 && rows.length <= 16 ? (
        <div className="mt-3 flex flex-wrap gap-1.5" role="list" aria-label={`${title} legend`}>
          {rows.map((row, idx) => {
            const selected = activeIndex === idx;
            return (
              <button
                key={row.id}
                type="button"
                role="listitem"
                onMouseEnter={() => onActiveChange(idx)}
                onMouseLeave={() => onActiveChange(null)}
                onFocus={() => onActiveChange(idx)}
                onBlur={() => onActiveChange(null)}
                onClick={() => onActiveChange(selected ? null : idx)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] transition-colors ${
                  selected
                    ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-t1)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                }`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: row.color }} />
                <span className="max-w-[140px] truncate">{row.label}</span>
                <span data-money={row.rawText ?? row.displayText} className="k-mono text-[10.5px] text-[var(--k-t3)]">
                  {row.displayText}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Real accessible data table (always in DOM for screen readers; expanded visually when toggled) */}
      <div className={showTable ? 'mt-3 overflow-x-auto rounded-xl border border-[var(--k-line)]' : 'sr-only'}>
        <table className="w-full text-left text-[11.5px]">
          <caption className="sr-only">{title} — verbatim {sourceLabel} data</caption>
          <thead>
            <tr className="border-b border-[var(--k-line)] bg-[var(--k-inset)] text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">
              <th scope="col" className="px-3 py-2">Label</th>
              <th scope="col" className="px-3 py-2 text-right">{valueColumnLabel}</th>
              <th scope="col" className="px-3 py-2">Note</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-[var(--k-line)]/50">
                <td className="px-3 py-1.5 font-medium text-[var(--k-t1)]">{row.label}</td>
                <td data-money={row.rawText ?? row.displayText} className="px-3 py-1.5 text-right k-mono text-[var(--k-t1)]">
                  {row.displayText}
                </td>
                <td className="px-3 py-1.5 text-[var(--k-t3)]">{row.note ?? sourceLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[10px] text-[var(--k-t4)]">
        <span>Source: {sourceLabel}</span>
        <span>{rows.length} point{rows.length === 1 ? '' : 's'} · zero local calculation</span>
      </div>
    </figure>
  );
};
