import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Sparkline, toneVar } from '../../ui';
import { cx } from '../../format';
import type { SourceMode, WorkspaceSnapshot } from '../../types';
import {
  buildFinancialSummary,
  type RevenueRange,
} from './financialSummary';

interface FinancialSummaryRowProps {
  snapshot: Pick<WorkspaceSnapshot, 'revenue' | 'cashflow' | 'invoices'>;
  source: SourceMode;
  onNavigate: (screen: 'money' | 'charts') => void;
  defaultRange?: RevenueRange;
  range?: RevenueRange;
  onRangeChange?: (next: RevenueRange) => void;
}

const RANGE_OPTIONS: Array<{ id: RevenueRange; label: string; title: string }> = [
  { id: '1M', label: '1M', title: 'Latest month' },
  { id: '3M', label: '3M', title: 'Last 3 months' },
  { id: 'YTD', label: 'YTD', title: 'Year to date' },
];

const SOURCE_CAPTION: Record<SourceMode, string> = {
  live: 'Zoho live ledger',
  practice: 'Practice ledger',
  demo: 'Demo ledger',
};

export const FinancialSummaryRow: React.FC<FinancialSummaryRowProps> = ({
  snapshot,
  source,
  onNavigate,
  defaultRange = '1M',
  range: controlledRange,
  onRangeChange,
}) => {
  const [internalRange, setInternalRange] = useState<RevenueRange>(defaultRange);
  const range = controlledRange ?? internalRange;
  const setRange = (next: RevenueRange) => {
    if (onRangeChange) onRangeChange(next);
    if (controlledRange === undefined) setInternalRange(next);
  };

  const summary = useMemo(
    () => buildFinancialSummary(snapshot, range),
    [snapshot, range],
  );

  const revenueColor = toneVar(summary.revenue.tone);
  const collectedColor = toneVar(summary.collected.tone);
  const pipelineColor = toneVar(summary.pipeline.tone);

  const attainmentBarWidth = Math.min(100, Math.max(0, summary.revenue.attainmentPct));
  const collectionBarWidth = Math.min(100, Math.max(0, summary.collected.collectionRatePct));
  const overdueBarWidth = Math.min(100, Math.max(0, summary.pipeline.overdueSharePct));

  return (
    <section
      aria-label="Financial summary"
      data-testid="financial-summary-row"
      className="space-y-3"
    >
      {/* Header bar — clean inline metadata, zero static pills */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="k-eyebrow">Financial summary</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <h2 className="k-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--k-t1)]">
              Revenue tracking
            </h2>
            <span className="text-[12px] text-[var(--k-t3)]">
              {summary.periodLabel} · {SOURCE_CAPTION[source]}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Revenue tracking window"
            className="inline-flex items-center rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5"
          >
            {RANGE_OPTIONS.map((option) => {
              const active = range === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  title={option.title}
                  aria-pressed={active}
                  onClick={() => setRange(option.id)}
                  className={cx(
                    'k-mono min-h-[36px] min-w-[44px] rounded-md px-3 text-[11px] font-semibold tracking-[0.06em] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] sm:min-h-[32px]',
                    active
                      ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                      : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('money')}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[12px] font-medium text-[var(--k-t2)] transition-colors hover:border-[var(--k-line-strong)] hover:text-[var(--k-t1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] sm:min-h-[34px]"
          >
            Open ledger
            <ArrowUpRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 4-column financial summary KPI widget row */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* 1. Recognized revenue & target pace */}
        <button
          type="button"
          onClick={() => onNavigate('money')}
          data-testid="kpi-recognized-revenue"
          aria-label={`Recognized revenue ${summary.revenue.formattedValue}, ${summary.revenue.caption}`}
          className="k-panel group flex min-w-0 flex-col justify-between p-4 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 hover:-translate-y-[1px] hover:border-[var(--k-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] md:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="k-mono truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">
              Recognized revenue
            </span>
            <ArrowUpRight
              size={14}
              aria-hidden="true"
              className="shrink-0 text-[var(--k-t4)] transition-colors group-hover:text-[var(--k-cyan)]"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="k-mono tabular-nums text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--k-t1)]">
              {summary.revenue.formattedValue}
            </span>
            <span
              className="k-mono text-[11.5px] font-medium"
              style={{
                color:
                  summary.revenue.deltaPositive === true
                    ? 'var(--k-positive)'
                    : summary.revenue.deltaPositive === false
                      ? 'var(--k-rose)'
                      : 'var(--k-t3)',
              }}
            >
              {summary.revenue.deltaLabel}
            </span>
          </div>

          <div className="mt-3.5 space-y-2">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--k-inset)]"
              role="progressbar"
              aria-valuenow={Math.round(summary.revenue.attainmentPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Revenue target attainment"
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${attainmentBarWidth}%`,
                  background: revenueColor,
                }}
              />
            </div>
            <p className="truncate text-[11.5px] text-[var(--k-t3)]">
              {summary.revenue.caption}
            </p>
          </div>
        </button>

        {/* 2. Collected revenue & realization rate */}
        <button
          type="button"
          onClick={() => onNavigate('money')}
          data-testid="kpi-collected-revenue"
          aria-label={`Collected revenue ${summary.collected.formattedValue}, ${summary.collected.collectionRatePct}% realization`}
          className="k-panel group flex min-w-0 flex-col justify-between p-4 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 hover:-translate-y-[1px] hover:border-[var(--k-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] md:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="k-mono truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">
              Collected revenue
            </span>
            <ArrowUpRight
              size={14}
              aria-hidden="true"
              className="shrink-0 text-[var(--k-t4)] transition-colors group-hover:text-[var(--k-cyan)]"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="k-mono tabular-nums text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--k-t1)]">
              {summary.collected.formattedValue}
            </span>
            <span
              className="k-mono text-[11.5px] font-medium"
              style={{ color: collectedColor }}
            >
              {summary.collected.collectionRatePct.toFixed(1)}% realized
            </span>
          </div>

          <div className="mt-3.5 space-y-2">
            <div
              className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--k-inset)]"
              role="progressbar"
              aria-valuenow={Math.round(summary.collected.collectionRatePct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Invoice collection rate"
            >
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${collectionBarWidth}%`,
                  background: collectedColor,
                }}
              />
            </div>
            <p className="truncate text-[11.5px] text-[var(--k-t3)]">
              {summary.collected.caption}
            </p>
          </div>
        </button>

        {/* 3. Open & overdue receivables */}
        <button
          type="button"
          onClick={() => onNavigate('money')}
          data-testid="kpi-open-receivables"
          aria-label={`Open receivables ${summary.pipeline.formattedOpen}, ${summary.pipeline.caption}`}
          className="k-panel group flex min-w-0 flex-col justify-between p-4 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 hover:-translate-y-[1px] hover:border-[var(--k-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] md:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="k-mono truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">
              Open receivables
            </span>
            <ArrowUpRight
              size={14}
              aria-hidden="true"
              className="shrink-0 text-[var(--k-t4)] transition-colors group-hover:text-[var(--k-cyan)]"
            />
          </div>

          <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
            <span className="k-mono tabular-nums text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--k-t1)]">
              {summary.pipeline.formattedOpen}
            </span>
            <span
              className="k-mono text-[11.5px] font-medium"
              style={{
                color: summary.pipeline.overdueCount > 0 ? 'var(--k-rose)' : 'var(--k-cyan)',
              }}
            >
              {summary.pipeline.overdueCount > 0
                ? `${summary.pipeline.overdueSharePct.toFixed(1)}% overdue`
                : 'All current'}
            </span>
          </div>

          <div className="mt-3.5 space-y-2">
            <div
              className="flex h-1.5 w-full overflow-hidden rounded-full bg-[var(--k-inset)]"
              role="progressbar"
              aria-valuenow={Math.round(summary.pipeline.overdueSharePct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Overdue share of open receivables"
            >
              {summary.pipeline.openInr > 0 && (
                <>
                  <div
                    className="h-full transition-[width] duration-500"
                    style={{
                      width: `${Math.max(0, 100 - overdueBarWidth)}%`,
                      background: 'var(--k-amber)',
                    }}
                  />
                  {overdueBarWidth > 0 && (
                    <div
                      className="h-full transition-[width] duration-500"
                      style={{
                        width: `${overdueBarWidth}%`,
                        background: pipelineColor,
                      }}
                    />
                  )}
                </>
              )}
            </div>
            <p className="truncate text-[11.5px] text-[var(--k-t3)]">
              {summary.pipeline.caption}
            </p>
          </div>
        </button>

        {/* 4. Net operating cashflow */}
        <button
          type="button"
          onClick={() => onNavigate('charts')}
          data-testid="kpi-net-cashflow"
          aria-label={`Net operating cashflow ${summary.netCash.formattedNet}, ${summary.netCash.caption}`}
          className="k-panel group flex min-w-0 flex-col justify-between p-4 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 hover:-translate-y-[1px] hover:border-[var(--k-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] md:p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="k-mono truncate text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">
              Net cashflow
            </span>
            <ArrowUpRight
              size={14}
              aria-hidden="true"
              className="shrink-0 text-[var(--k-t4)] transition-colors group-hover:text-[var(--k-cyan)]"
            />
          </div>

          <div className="mt-3 flex items-end justify-between gap-2">
            <div className="min-w-0">
              <div className="k-mono tabular-nums text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--k-t1)]">
                {summary.netCash.formattedNet}
              </div>
              <div
                className="k-mono mt-1.5 text-[11.5px] font-medium"
                style={{
                  color:
                    summary.netCash.deltaPositive === true
                      ? 'var(--k-positive)'
                      : summary.netCash.deltaPositive === false
                        ? 'var(--k-rose)'
                        : 'var(--k-t3)',
                }}
              >
                {summary.netCash.deltaLabel}
              </div>
            </div>
            {summary.netCash.spark.length > 1 && (
              <div className="w-[76px] shrink-0">
                <Sparkline
                  values={summary.netCash.spark}
                  tone={summary.netCash.tone}
                  height={28}
                />
              </div>
            )}
          </div>

          <p className="mt-3 truncate border-t border-[var(--k-line)] pt-2.5 text-[11.5px] text-[var(--k-t3)]">
            {summary.netCash.caption}
          </p>
        </button>
      </div>
    </section>
  );
};
