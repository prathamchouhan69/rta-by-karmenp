import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { useWorkspace } from '../workspace';
import { useRouter } from '../router';
import { cx, dayGreeting } from '../format';
import {
  Button,
  Chip,
  KpiCard,
  PageHeader,
  Panel,
  SectionHead,
  toneVar,
} from '../ui';
import { CashFlowArea } from '../charts';
import { ExecutiveBiSuite } from '../components/bi/ExecutiveBiSuite';
import { FinancialSummaryRow } from '../components/dashboard/FinancialSummaryRow';
import { HomeHeaderTabs, homeTabToRoute, type HomeViewTab } from '../components/dashboard/HomeHeaderTabs';
import { RearrangeableCardGrid } from '../components/RearrangeableCardGrid';
import {
  buildCapitalAllocation,
  buildLiveActionInsights,
  buildWorkflowMatrix,
  collectWorkflowStatuses,
  filterCashflowByRange,
  filterWorkflowMatrix,
  type WorkflowCategory,
} from '../components/dashboard/homeTelemetry';
import type { RevenueRange } from '../components/dashboard/financialSummary';
import type { Kpi, Tone } from '../types';

function beaconClassForTone(tone: Tone): string {
  if (tone === 'rose') return 'k-node-beacon-critical';
  if (tone === 'amber') return 'k-node-beacon-warning';
  if (tone === 'violet' || tone === 'cyan' || tone === 'sage') return 'k-node-beacon-live';
  return '';
}

const MATRIX_FILTERS: Array<{ id: 'all' | WorkflowCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'ledger', label: 'Receivables' },
  { id: 'dispatch', label: 'Dispatch' },
  { id: 'sites', label: 'Sites' },
];

export const DashboardScreen: React.FC = () => {
  const { snapshot, source, refresh, loading, askFlux, notify } = useWorkspace();
  const { route, navigate } = useRouter();
  const activeHomeTab: HomeViewTab = route.sub === 'bi' ? 'bi' : 'overview';

  const [range, setRange] = useState<RevenueRange>('3M');
  const [steppedLine, setSteppedLine] = useState(false);
  const [fluxPrompt, setFluxPrompt] = useState('');
  const [matrixFilter, setMatrixFilter] = useState<'all' | WorkflowCategory>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);
  const [page, setPage] = useState(0);

  const cashKpi = snapshot.kpis.find((k) => k.id === 'cash');
  const receivablesKpi = snapshot.kpis.find((k) => k.id === 'receivables');
  const revenueKpi = snapshot.kpis.find((k) => k.id === 'revenue');
  const gstKpi = snapshot.kpis.find((k) => k.id === 'gst');

  const visibleCashflow = useMemo(
    () => filterCashflowByRange(snapshot.cashflow, range),
    [snapshot.cashflow, range],
  );
  const allocation = useMemo(() => buildCapitalAllocation(snapshot), [snapshot]);
  const allMatrixRows = useMemo(() => buildWorkflowMatrix(snapshot), [snapshot]);
  const statusOptions = useMemo(() => collectWorkflowStatuses(allMatrixRows), [allMatrixRows]);
  const filteredMatrixRows = useMemo(
    () => filterWorkflowMatrix(allMatrixRows, { category: matrixFilter, status: statusFilter, query: searchQuery }),
    [allMatrixRows, matrixFilter, statusFilter, searchQuery],
  );
  const hasActiveWorkflowFilters = matrixFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim().length > 0;
  const resetWorkflowFilters = () => {
    setMatrixFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    setPage(0);
  };
  const liveInsights = useMemo(() => buildLiveActionInsights(snapshot), [snapshot]);

  const urgentCount = allMatrixRows.filter((r) => r.tone === 'rose').length;
  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(filteredMatrixRows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = showAllRows
    ? filteredMatrixRows
    : filteredMatrixRows.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const sourceChipLabel =
    source === 'live' ? 'Zoho live ledger' : source === 'practice' ? 'Practice ledger' : 'Demo workspace';

  const handleSelectHomeTab = (tab: HomeViewTab) => {
    const dest = homeTabToRoute(tab);
    navigate(dest.key, dest.sub ? { sub: dest.sub } : undefined);
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow={`${snapshot.syncedAt} · Bhopal · IST`}
        title={
          <>
            {dayGreeting()}, <em style={{ color: 'var(--k-cyan)' }}>{snapshot.operator}</em>.
            <br className="hidden sm:block" />{' '}
            {activeHomeTab === 'bi' ? 'Executive BI & forecast.' : 'Here is the live operating picture.'}
          </>
        }
        description="Ledger, receivables, statutory gates, fleet dispatch, and site delivery — unified from one record set with zero placeholder telemetry."
        meta={
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-[11.5px] font-medium text-[var(--k-t2)]">
              <span
                className={cx(
                  'k-node-beacon',
                  loading
                    ? 'k-node-beacon-sync'
                    : source === 'live'
                      ? 'k-node-beacon-live'
                      : source === 'practice'
                        ? 'k-node-beacon-warning'
                        : 'k-node-beacon-live',
                )}
                style={{
                  color: source === 'live' ? 'var(--k-cyan)' : source === 'practice' ? 'var(--k-violet)' : 'var(--k-t3)',
                }}
                aria-hidden="true"
              />
              <span>{loading ? 'Syncing ledger…' : sourceChipLabel}</span>
            </span>
            <span className="k-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--k-t3)] transition-opacity duration-300">
              · {snapshot.syncedAt}
            </span>
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => void refresh()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Sync
            </Button>
            <Button variant="primary" onClick={() => navigate('flux', { sub: 'copilot' })}>
              <Sparkles size={14} /> Daily Copilot
            </Button>
          </div>
        }
      />

      <HomeHeaderTabs active={activeHomeTab} onSelect={handleSelectHomeTab} actionCount={urgentCount} />

      {/* Shared Revenue Tracking KPI Row synced with Cashflow range */}
      <FinancialSummaryRow
        snapshot={snapshot}
        source={source}
        range={range}
        onRangeChange={setRange}
        onNavigate={(screen) => navigate(screen)}
      />

      {activeHomeTab === 'bi' ? (
        <ExecutiveBiSuite
          workspaceSnapshot={snapshot}
          onNavigate={(target) => {
            if (target === 'money') navigate('money');
            else navigate('flux', { sub: 'copilot' });
          }}
          notify={notify}
        />
      ) : (
        <>
          {/* Operating KPI Cards — draggable & keyboard rearrangeable */}
          <RearrangeableCardGrid
            storageKey="rta_dashboard_kpi_order_v1"
            heading="Operating metrics"
            timeContext={`${snapshot.syncedAt} · Bhopal · INR`}
            gridClassName="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
            items={[cashKpi, receivablesKpi, revenueKpi, gstKpi].filter((k): k is Kpi => Boolean(k))}
            renderCard={(kpi, index) => (
              <KpiCard
                kpi={kpi}
                index={index}
                onClick={() => navigate(kpi.id === 'gst' ? 'gates' : kpi.id === 'revenue' ? 'projects' : 'money')}
              />
            )}
          />

          {/* Real Cashflow Velocity + Capital Allocation */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Panel className="lg:col-span-8">
              <SectionHead
                eyebrow="Liquidity flow"
                title="Operating cashflow velocity"
                subtitle={
                  visibleCashflow.length > 0
                    ? `Synced to ${range} window · values in ₹ Lakhs from ${sourceChipLabel.toLowerCase()}.`
                    : 'No posted cashflow entries found in the current ledger window.'
                }
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-0.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5">
                      <button
                        type="button"
                        aria-pressed={steppedLine}
                        onClick={() => setSteppedLine(true)}
                        className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                          steppedLine ? 'bg-[var(--k-panel-solid)] text-[var(--k-cyan)]' : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                        }`}
                      >
                        Stepped
                      </button>
                      <button
                        type="button"
                        aria-pressed={!steppedLine}
                        onClick={() => setSteppedLine(false)}
                        className={`rounded-md px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                          !steppedLine ? 'bg-[var(--k-panel-solid)] text-[var(--k-cyan)]' : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                        }`}
                      >
                        Smooth
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('money', { sub: 'reports' })}
                      className="flex items-center gap-1 text-[12px] font-semibold text-[var(--k-cyan)] hover:underline"
                    >
                      Reports <ArrowUpRight size={12} />
                    </button>
                  </div>
                }
              />
              <div className="mt-2 h-64 w-full">
                {visibleCashflow.length > 0 ? (
                  <CashFlowArea
                    data={visibleCashflow}
                    height={236}
                    stepped={steppedLine}
                  />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[var(--k-line)] px-6 text-center">
                    <p className="text-[13px] font-semibold text-[var(--k-t2)]">No cashflow data posted yet</p>
                    <p className="mt-1 max-w-sm text-[12px] text-[var(--k-t3)]">
                      Connect Zoho Books or record customer/vendor payments to populate live inflow and outflow trends.
                    </p>
                    <Button size="sm" className="mt-3" onClick={() => navigate('settings')}>
                      Check ledger connection
                    </Button>
                  </div>
                )}
              </div>
            </Panel>

            <Panel className="lg:col-span-4 flex flex-col justify-between">
              <div>
                <SectionHead
                  eyebrow="Working capital"
                  title="Ledger allocation"
                  subtitle="Real share across collected, open AR & vendor bills"
                />
                {allocation.length > 0 ? (
                  <div className="mt-4 space-y-4">
                    {allocation.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.route, item.sub ? { sub: item.sub } : undefined)}
                        className="group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--k-cyan)] rounded-lg"
                      >
                        <div className="flex items-center justify-between text-[12px] font-semibold k-mono">
                          <span className="flex items-center gap-2 text-[var(--k-t2)] group-hover:text-[var(--k-t1)] transition-colors">
                            <span
                              className={cx(
                                'k-node-beacon',
                                item.id === 'receivables' ? 'k-node-beacon-warning' : 'k-node-beacon-live',
                              )}
                              style={{ color: item.color }}
                              aria-hidden="true"
                            />
                            {item.label}
                          </span>
                          <span className="tabular-nums text-[var(--k-t1)] transition-opacity duration-300">
                            {item.formattedValue} · {item.sharePct}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--k-inset)]">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{ width: `${Math.min(100, item.sharePct)}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-dashed border-[var(--k-line)] px-4 py-8 text-center">
                    <p className="text-[12.5px] font-medium text-[var(--k-t2)]">No billed ledger items loaded</p>
                    <p className="mt-1 text-[11.5px] text-[var(--k-t3)]">
                      Active invoices and vendor bills will appear here automatically.
                    </p>
                  </div>
                )}
              </div>

              <div className="mt-6 flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-4 py-3">
                <span className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--k-t3)]">
                  Source of truth
                </span>
                <span
                  className="inline-flex items-center gap-2 k-mono text-[11px] font-semibold tracking-[0.08em]"
                  style={{
                    color: source === 'live' ? 'var(--k-cyan)' : source === 'practice' ? 'var(--k-violet)' : 'var(--k-t2)',
                  }}
                >
                  <span
                    className={cx('k-node-beacon', loading ? 'k-node-beacon-sync' : 'k-node-beacon-live')}
                    aria-hidden="true"
                  />
                  {source === 'live' ? 'ZOHO LIVE' : source === 'practice' ? 'PRACTICE' : 'DEMO DATA'}
                </span>
              </div>
            </Panel>
          </div>

          {/* Flux Live Action Prompts + Live Operational Matrix */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Panel className="lg:col-span-4 flex flex-col justify-between">
              <div>
                <SectionHead
                  eyebrow="Flux copilot"
                  title="Priority prompts"
                  subtitle="Derived directly from open gates, overdue AR & site risk"
                  action={
                    <Chip tone={urgentCount > 0 ? 'amber' : 'cyan'} dot>
                      {urgentCount > 0 ? `${urgentCount} URGENT` : 'CLEAR'}
                    </Chip>
                  }
                />
                <div className="mt-4 space-y-2.5">
                  {liveInsights.length > 0 ? (
                    liveInsights.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigate(item.route, item.sub ? { sub: item.sub } : undefined)}
                        style={{ animationDelay: `${idx * 45}ms`, ['--k-row-accent' as string]: toneVar(item.tone) }}
                        className="k-telemetry-row group flex w-full items-start justify-between gap-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 text-left hover:border-[var(--k-line-strong)]"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={cx('k-node-beacon mt-1.5', beaconClassForTone(item.tone))}
                            style={{ color: toneVar(item.tone) }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-[var(--k-t1)]">{item.title}</p>
                            <p className="mt-0.5 text-[12px] text-[var(--k-t3)]">{item.detail}</p>
                          </div>
                        </div>
                        <ArrowRight size={14} className="mt-1 shrink-0 text-[var(--k-t4)] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[var(--k-cyan)]" />
                      </button>
                    ))
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--k-line)] px-4 py-6 text-center text-[12px] text-[var(--k-t3)]">
                      No urgent compliance gates, overdue invoices, or delayed sites in the current dataset.
                    </div>
                  )}
                </div>
              </div>

              <form
                className="relative mt-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  const prompt = fluxPrompt.trim();
                  if (!prompt) return;
                  setFluxPrompt('');
                  void askFlux(prompt);
                  navigate('flux', { sub: 'chat' });
                }}
              >
                <input
                  type="text"
                  value={fluxPrompt}
                  onChange={(e) => setFluxPrompt(e.target.value)}
                  placeholder="Ask Flux about cash, GST or sites…"
                  className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] py-3 pl-4 pr-12 text-[13px] text-[var(--k-t1)] outline-none focus:ring-1 focus:ring-[var(--k-cyan)]"
                  aria-label="Prompt Flux AI"
                />
                <button
                  type="submit"
                  disabled={!fluxPrompt.trim()}
                  aria-label="Send command to Flux"
                  className="k-btn-primary absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-[transform,opacity,background-color,border-color,color,box-shadow] disabled:opacity-40"
                >
                  <ArrowUpRight size={14} />
                </button>
              </form>
            </Panel>

            <Panel className="lg:col-span-8">
              <SectionHead
                eyebrow="Live operations"
                title="Active workflow queue"
                subtitle="Real compliance gates, open receivables, dispatches & sites — click any row to act"
                action={
                  <button
                    type="button"
                    onClick={() => setShowAllRows((prev) => !prev)}
                    className="flex items-center gap-1 text-[12px] font-semibold text-[var(--k-cyan)] hover:underline"
                  >
                    {showAllRows ? 'Paginate' : `Show all (${filteredMatrixRows.length})`}
                    <ArrowRight size={12} />
                  </button>
                }
              />

              {/* Search + status filter bar */}
              <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1">
                  <Search
                    size={14}
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--k-t4)]"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(0);
                    }}
                    placeholder="Search ref, name, site or status…"
                    aria-label="Search live workflow nodes"
                    data-testid="workflow-search-input"
                    className="w-full rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] py-2 pl-9 pr-9 text-[12.5px] text-[var(--k-t1)] placeholder:text-[var(--k-t4)] outline-none transition-colors focus:border-[var(--k-cyan)]/50 focus:ring-1 focus:ring-[var(--k-cyan)]"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setPage(0);
                      }}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[var(--k-t3)] transition-colors hover:bg-[var(--k-raised)] hover:text-[var(--k-t1)]"
                    >
                      <X size={13} />
                    </button>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setPage(0);
                    }}
                    aria-label="Filter workflow by status"
                    data-testid="workflow-status-select"
                    className="min-h-[38px] rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[12px] font-medium text-[var(--k-t2)] outline-none transition-colors focus:border-[var(--k-cyan)]/50 focus:ring-1 focus:ring-[var(--k-cyan)]"
                  >
                    <option value="all">All statuses ({allMatrixRows.length})</option>
                    {statusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.value} ({opt.count})
                      </option>
                    ))}
                  </select>

                  {hasActiveWorkflowFilters ? (
                    <button
                      type="button"
                      onClick={resetWorkflowFilters}
                      data-testid="workflow-reset-filters"
                      className="min-h-[38px] whitespace-nowrap rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 text-[12px] font-medium text-[var(--k-t2)] transition-colors hover:border-[var(--k-line-strong)] hover:text-[var(--k-t1)]"
                    >
                      Reset
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Filter workflow queue">
                {MATRIX_FILTERS.map((f) => {
                  const active = matrixFilter === f.id;
                  const count = f.id === 'all' ? allMatrixRows.length : allMatrixRows.filter((r) => r.category === f.id).length;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setMatrixFilter(f.id);
                        setPage(0);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        active
                          ? 'border-[var(--k-cyan)]/40 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                          : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                      }`}
                    >
                      {f.label} <span className="k-mono opacity-75">{count}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="k-mono border-b border-[var(--k-line)] text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--k-t3)]">
                      <th className="px-3 py-2.5">Ref</th>
                      <th className="px-3 py-2.5">Item</th>
                      <th className="px-3 py-2.5">Track</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Value / Due</th>
                    </tr>
                  </thead>
                  <tbody
                    key={`${matrixFilter}-${statusFilter}-${searchQuery}-${safePage}-${showAllRows}`}
                    className="divide-y divide-[var(--k-line)] text-[12.5px]"
                  >
                    {visibleRows.map((row, idx) => {
                      const accent = toneVar(row.tone);
                      return (
                        <tr
                          key={row.id}
                          tabIndex={0}
                          role="button"
                          aria-label={`${row.code} ${row.title} — ${row.status}, ${row.metric}`}
                          onClick={() => {
                            const opts: { sub?: string; id?: string } = {};
                            if (row.sub) opts.sub = row.sub;
                            if (row.itemId) opts.id = row.itemId;
                            navigate(row.route, Object.keys(opts).length > 0 ? opts : undefined);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              const opts: { sub?: string; id?: string } = {};
                              if (row.sub) opts.sub = row.sub;
                              if (row.itemId) opts.id = row.itemId;
                              navigate(row.route, Object.keys(opts).length > 0 ? opts : undefined);
                            }
                          }}
                          style={{
                            animationDelay: `${Math.min(idx, 8) * 35}ms`,
                            ['--k-row-accent' as string]: accent,
                          }}
                          className="k-telemetry-row group cursor-pointer"
                        >
                          <td className="k-mono whitespace-nowrap px-3 py-3 font-semibold text-[var(--k-t1)]">
                            <span className="inline-flex items-center gap-2.5">
                              <span
                                className={cx('k-node-beacon', beaconClassForTone(row.tone))}
                                style={{ color: accent }}
                                title={`Live status: ${row.status}`}
                                aria-hidden="true"
                              />
                              <span>{row.code}</span>
                            </span>
                          </td>
                          <td className="px-3 py-3 text-[var(--k-t2)] transition-colors group-hover:text-[var(--k-t1)]">
                            {row.title}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-[11.5px] text-[var(--k-t3)]">
                            {row.categoryLabel}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3">
                            <span
                              className="k-mono inline-flex items-center gap-1.5 text-[10.5px] font-semibold tracking-[0.08em] transition-opacity duration-200"
                              style={{ color: accent }}
                            >
                              {row.status}
                            </span>
                          </td>
                          <td className="k-mono whitespace-nowrap px-3 py-3 text-right font-medium text-[var(--k-t1)]">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{row.metric}</span>
                              <ArrowUpRight
                                size={12}
                                aria-hidden="true"
                                className="text-[var(--k-t4)] opacity-0 transition-[transform,opacity,background-color,border-color,color,box-shadow] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--k-cyan)] group-hover:opacity-100"
                              />
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[12.5px] text-[var(--k-t3)]">
                          <span>No active workflow items match this filter in the current ledger state.</span>
                          {hasActiveWorkflowFilters ? (
                            <button
                              type="button"
                              onClick={resetWorkflowFilters}
                              className="ml-2 font-semibold text-[var(--k-cyan)] hover:underline"
                            >
                              Clear filters
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              {filteredMatrixRows.length > pageSize && !showAllRows ? (
                <div className="mt-4 flex items-center justify-between border-t border-[var(--k-line)] pt-3 text-[11px] text-[var(--k-t3)] k-mono">
                  <span>
                    Showing {safePage * pageSize + 1}–{Math.min(filteredMatrixRows.length, (safePage + 1) * pageSize)} of {filteredMatrixRows.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={safePage === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="rounded-lg bg-[var(--k-inset)] px-3 py-1.5 text-[var(--k-t2)] transition-colors hover:bg-[var(--k-raised)] disabled:opacity-40"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages - 1}
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      className="rounded-lg bg-[var(--k-inset)] px-3 py-1.5 text-[var(--k-t2)] transition-colors hover:bg-[var(--k-raised)] disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};

export default DashboardScreen;