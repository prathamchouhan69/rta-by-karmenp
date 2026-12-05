import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import { Button, EmptyState, PageHeader, Panel, SearchField, SectionHead, Tabs, toneVar } from '../ui';
import { cx, shortDate, timeStamp } from '../format';
import type { Tone } from '../types';
import { toCsv, triggerBrowserDownload } from '../../lib/export-helpers';
import {
  WEB_VITAL_TARGETS,
  clearWebVitalsLog,
  computeBudgetMarkerPercent,
  computeHardeningReadiness,
  filterVitalLog,
  formatRatingLabel,
  formatWebVitalValue,
  getWebVitalsSnapshot,
  refreshNavigationSnapshot,
  subscribeWebVitals,
  summarizeVitalSamples,
  type WebVitalMetricName,
  type WebVitalRating,
  type WebVitalsState,
} from '../../lib/web-vitals';

const METRIC_ORDER: WebVitalMetricName[] = ['LCP', 'FID', 'CLS'];

function ratingTone(rating: WebVitalRating | 'pending'): Tone {
  switch (rating) {
    case 'good':
      return 'cyan';
    case 'needs-improvement':
      return 'amber';
    case 'poor':
      return 'rose';
    case 'pending':
      return 'neutral';
  }
}

const RatingIcon: React.FC<{ rating: WebVitalRating | 'pending' }> = ({ rating }) => {
  switch (rating) {
    case 'good':
      return <CheckCircle2 size={13} aria-hidden="true" />;
    case 'needs-improvement':
      return <AlertTriangle size={13} aria-hidden="true" />;
    case 'poor':
      return <XCircle size={13} aria-hidden="true" />;
    case 'pending':
      return <Clock size={13} aria-hidden="true" />;
  }
};

function formatIstTimestamp(ms: number): string {
  const dt = new Date(ms);
  return `${shortDate(dt.toISOString())} · ${timeStamp(dt)} IST`;
}

export const WebVitalsScreen: React.FC = () => {
  const { navigate } = useRouter();
  const { notify } = useWorkspace();
  const [vitals, setVitals] = useState<WebVitalsState>(() => getWebVitalsSnapshot());
  const [metricFilter, setMetricFilter] = useState<'ALL' | WebVitalMetricName>('ALL');
  const [ratingFilter, setRatingFilter] = useState<'all' | WebVitalRating>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeWebVitals(setVitals);
    refreshNavigationSnapshot();
    return unsubscribe;
  }, []);

  const summaries = useMemo(
    () => ({
      LCP: summarizeVitalSamples('LCP', vitals.entries),
      FID: summarizeVitalSamples('FID', vitals.entries),
      CLS: summarizeVitalSamples('CLS', vitals.entries),
    }),
    [vitals.entries],
  );

  const readiness = useMemo(() => computeHardeningReadiness(summaries), [summaries]);

  const filteredEntries = useMemo(
    () => filterVitalLog(vitals.entries, metricFilter, ratingFilter, query),
    [vitals.entries, metricFilter, ratingFilter, query],
  );

  const readinessLabel =
    readiness.overallStatus === 'passing'
      ? 'All Web Vitals on target'
      : readiness.overallStatus === 'failing'
        ? 'Budget exceeded'
        : readiness.overallStatus === 'partial'
          ? 'Tracking toward target'
          : 'Collecting telemetry';

  const readinessTone: Tone =
    readiness.overallStatus === 'passing'
      ? 'cyan'
      : readiness.overallStatus === 'failing'
        ? 'rose'
        : readiness.overallStatus === 'partial'
          ? 'amber'
          : 'neutral';

  const handleExportCsv = () => {
    const rows = vitals.entries.map((entry) => [
      new Date(entry.recordedAtMs).toISOString(),
      entry.metric,
      entry.value,
      WEB_VITAL_TARGETS[entry.metric].targetLabel,
      formatRatingLabel(entry.rating),
      entry.route,
      entry.detail,
      entry.sessionId,
    ]);
    const csv = toCsv(
      ['Timestamp (ISO)', 'Metric', 'Value', 'Target', 'Status', 'Route', 'Detail', 'Session'],
      rows,
    );
    triggerBrowserDownload('karm-web-vitals-log.csv', csv);
    notify(`Exported ${vitals.entries.length} Web Vitals readings as CSV.`, 'success');
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      targets: WEB_VITAL_TARGETS,
      readiness,
      navigation: vitals.navigation,
      summaries,
      entries: vitals.entries,
    };
    triggerBrowserDownload(
      'karm-web-vitals-report.json',
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    notify('Web Vitals JSON snapshot downloaded.', 'success');
  };

  const handleClearLog = () => {
    clearWebVitalsLog();
    notify('Cleared Web Vitals telemetry history.', 'info');
  };

  return (
    <div className="space-y-5 xl:space-y-6" data-testid="web-vitals-dashboard">
      <PageHeader
        eyebrow="Hidden diagnostics · Web Vitals"
        title={
          <>
            Production hardening <em>telemetry.</em>
          </>
        }
        description="Tracks live Largest Contentful Paint, First Input Delay, and Cumulative Layout Shift across sessions against Apple App Store and Web Vitals budgets."
        meta={
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--k-t2)]">
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: toneVar(readinessTone) }}>
              <Activity size={13} aria-hidden="true" />
              {readinessLabel}
            </span>
            <span aria-hidden="true" className="text-[var(--k-t4)]">·</span>
            <span className="k-mono text-[10.5px]">Session {vitals.sessionId}</span>
            <span aria-hidden="true" className="text-[var(--k-t4)]">·</span>
            <span className="text-[11px] k-faint">Shortcut: Ctrl+Shift+V or #/vitals</span>
          </div>
        }
        actions={
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <Button onClick={() => navigate('today')}>
              <ArrowLeft size={14} /> Command deck
            </Button>
            <Button variant="primary" onClick={handleExportJson}>
              <Download size={14} /> Export report
            </Button>
          </div>
        }
      />

      {/* Hardening Summary Strip */}
      <Panel className="p-4 md:p-5">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="border-b border-[var(--k-line)] pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
            <div className="k-eyebrow !text-[9px]">Targets met</div>
            <div className="mt-1.5 k-num tabular-nums text-[22px] font-bold text-[var(--k-t1)]">
              {readiness.passedCount} / 3
            </div>
            <div className="mt-0.5 text-[11px] k-faint">
              {readiness.measuredCount} of 3 metrics observed
            </div>
          </div>

          <div className="border-b border-[var(--k-line)] pb-3 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4">
            <div className="k-eyebrow !text-[9px]">Server TTFB</div>
            <div className="mt-1.5 k-num tabular-nums text-[22px] font-bold text-[var(--k-t1)]">
              {vitals.navigation.ttfbMs !== null ? `${vitals.navigation.ttfbMs} ms` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] k-faint">Target &lt; 600 ms</div>
          </div>

          <div className="sm:border-r sm:border-[var(--k-line)] sm:pr-4">
            <div className="k-eyebrow !text-[9px]">DOM interactive</div>
            <div className="mt-1.5 k-num tabular-nums text-[22px] font-bold text-[var(--k-t1)]">
              {vitals.navigation.domInteractiveMs !== null ? `${vitals.navigation.domInteractiveMs} ms` : '—'}
            </div>
            <div className="mt-0.5 text-[11px] k-faint">Initial shell hydration</div>
          </div>

          <div>
            <div className="k-eyebrow !text-[9px]">Logged samples</div>
            <div className="mt-1.5 k-num tabular-nums text-[22px] font-bold text-[var(--k-t1)]">
              {vitals.entries.length}
            </div>
            <div className="mt-0.5 text-[11px] k-faint">Stored locally (max 120)</div>
          </div>
        </div>
      </Panel>

      {/* Primary Core Web Vitals Scorecards */}
      <div className="grid gap-3 md:grid-cols-3">
        {METRIC_ORDER.map((metric) => {
          const spec = WEB_VITAL_TARGETS[metric];
          const summary = summaries[metric];
          const tone = ratingTone(summary.rating);
          const color = toneVar(tone);
          const markerPct = computeBudgetMarkerPercent(metric, summary.latest?.value ?? null);
          const displayVal = formatWebVitalValue(metric, summary.latest?.value ?? null);

          return (
            <Panel key={metric} className="flex flex-col justify-between p-5" data-testid={`vital-card-${metric}`}>
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="k-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--k-t3)]">
                      {spec.name}
                    </div>
                    <h2 className="mt-0.5 text-[15px] font-bold text-[var(--k-t1)]">{spec.fullName}</h2>
                  </div>
                  <span
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold whitespace-nowrap"
                    style={{ color }}
                  >
                    <RatingIcon rating={summary.rating} />
                    {formatRatingLabel(summary.rating)}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline justify-between gap-3">
                  <span className="k-number-hero k-num tabular-nums text-[30px] text-[var(--k-t1)]">
                    {displayVal}
                  </span>
                  <span className="k-mono tabular-nums text-[11px] text-[var(--k-t2)]">
                    Target {spec.targetLabel}
                  </span>
                </div>

                <p className="mt-2 text-[11.5px] leading-relaxed k-muted">{spec.description}</p>

                {/* Target budget scale bar (50% = good threshold, 80% = poor threshold) */}
                <div className="mt-4">
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--k-inset)] border border-[var(--k-line)]">
                    {summary.latest ? (
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{
                          width: `${markerPct}%`,
                          background: color,
                        }}
                      />
                    ) : null}
                    <span
                      className="absolute inset-y-0 left-[50%] w-px bg-[var(--k-t2)] opacity-45"
                      title={`Good threshold (${spec.targetLabel})`}
                    />
                    <span
                      className="absolute inset-y-0 left-[80%] w-px bg-[var(--k-rose)] opacity-45"
                      title="Poor threshold"
                    />
                  </div>
                  <div className="relative mt-1.5 flex items-center justify-between k-mono text-[9.5px] tabular-nums text-[var(--k-t3)]">
                    <span>0</span>
                    <span>
                      Target {spec.targetLabel} · Poor &gt;{' '}
                      {metric === 'CLS' ? spec.poorThreshold.toFixed(2) : `${spec.poorThreshold}ms`}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--k-line)] pt-3">
                <div>
                  <div className="text-[10px] k-faint">p75</div>
                  <div className="mt-0.5 k-num tabular-nums text-[12px] font-semibold text-[var(--k-t1)]">
                    {formatWebVitalValue(metric, summary.p75)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] k-faint">Worst</div>
                  <div className="mt-0.5 k-num tabular-nums text-[12px] font-semibold text-[var(--k-t1)]">
                    {formatWebVitalValue(metric, summary.worst)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] k-faint">Samples</div>
                  <div className="mt-0.5 k-num tabular-nums text-[12px] font-semibold text-[var(--k-t1)]">
                    {summary.count}
                  </div>
                </div>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* Telemetry Log */}
      <Panel className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-[var(--k-line)] p-4 md:flex-row md:items-center md:justify-between">
          <SectionHead
            eyebrow="Telemetry stream"
            title="Logged Web Vitals readings."
            subtitle="Captured automatically via browser PerformanceObserver across page loads and interactions."
          />
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={() => {
                refreshNavigationSnapshot();
                notify('Navigation timing snapshot refreshed.', 'info');
              }}
            >
              <RefreshCw size={13} /> Refresh
            </Button>
            <Button
              size="sm"
              onClick={handleExportCsv}
              disabled={vitals.entries.length === 0}
            >
              <Download size={13} /> CSV
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={handleClearLog}
              disabled={vitals.entries.length === 0}
              aria-label="Clear telemetry log"
            >
              <Trash2 size={13} /> Clear log
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-[var(--k-line)] px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Tabs
              active={metricFilter}
              onChange={(id) => setMetricFilter(id as 'ALL' | WebVitalMetricName)}
              items={[
                { id: 'ALL', label: 'All metrics', count: vitals.entries.length },
                { id: 'LCP', label: 'LCP', count: summaries.LCP.count },
                { id: 'FID', label: 'FID', count: summaries.FID.count },
                { id: 'CLS', label: 'CLS', count: summaries.CLS.count },
              ]}
            />
            <div className="flex max-w-full flex-wrap items-center gap-1 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-1">
              {(
                [
                  ['all', 'All ratings'],
                  ['good', 'On target'],
                  ['needs-improvement', 'Needs work'],
                  ['poor', 'Over budget'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRatingFilter(id)}
                  className={cx(
                    'rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors',
                    ratingFilter === id
                      ? 'bg-[var(--k-panel-solid)] text-[var(--k-t1)] shadow-sm'
                      : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Filter by route, metric, or detail…"
            className="w-full lg:w-[280px]"
          />
        </div>

        {filteredEntries.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Activity size={24} />}
              title={vitals.entries.length === 0 ? 'No Web Vitals logged yet' : 'No matching readings'}
              detail={
                vitals.entries.length === 0
                  ? 'Navigate, click a control, or reload to capture LCP, FID, and CLS measurements.'
                  : 'Adjust the metric filter, rating filter, or search query to view captured readings.'
              }
              action={
                vitals.entries.length > 0 ? (
                  <Button
                    size="sm"
                    onClick={() => {
                      setMetricFilter('ALL');
                      setRatingFilter('all');
                      setQuery('');
                    }}
                  >
                    Reset filters
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => refreshNavigationSnapshot()}>
                    <RefreshCw size={13} /> Refresh snapshot
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <div className="k-scroll-x">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Recorded (IST)</th>
                  <th>Metric</th>
                  <th>Route</th>
                  <th className="text-right">Measured</th>
                  <th className="text-right">Target</th>
                  <th>Status</th>
                  <th>Source / Element</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => {
                  const spec = WEB_VITAL_TARGETS[entry.metric];
                  const color = toneVar(ratingTone(entry.rating));
                  return (
                    <tr key={`${entry.id}-${entry.recordedAtMs}`}>
                      <td className="k-mono whitespace-nowrap text-[10.5px] tabular-nums text-[var(--k-t2)]">
                        {formatIstTimestamp(entry.recordedAtMs)}
                      </td>
                      <td>
                        <span className="k-mono text-[11px] font-semibold text-[var(--k-t1)]">
                          {entry.metric}
                        </span>
                      </td>
                      <td className="k-mono text-[10.5px] text-[var(--k-t2)]">{entry.route}</td>
                      <td className="text-right k-num tabular-nums text-[11.5px] font-semibold text-[var(--k-t1)]">
                        {formatWebVitalValue(entry.metric, entry.value)}
                      </td>
                      <td className="text-right k-mono tabular-nums text-[10.5px] text-[var(--k-t3)]">
                        {spec.targetLabel}
                      </td>
                      <td>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap" style={{ color }}>
                          <RatingIcon rating={entry.rating} />
                          {formatRatingLabel(entry.rating)}
                        </span>
                      </td>
                      <td className="max-w-[260px] truncate text-[11px] k-muted" title={entry.detail}>
                        {entry.detail || 'Browser observer'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
};

export default WebVitalsScreen;
