import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Cloud,
  CloudOff,
  Flame,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { Button, Chip, Panel, Ring, SectionHead } from '../../ui';
import { SeverityDonut } from '../SeverityDonut';
import { formatInrCompact, loadLocalFluxCommandState } from '../../../lib/flux-command-engine';
import type { FluxCommandState } from '../../../lib/flux-command-types';
import type { WorkspaceSnapshot } from '../../types';
import {
  askExecutiveBusinessQa,
  computeLocalBiSummary,
  fetchBiForecastWithAi,
  flushOfflineSyncQueue,
  getLastSyncTimestamp,
  loadOfflineQueue,
  syncBusinessOsSnapshot,
  type BiSummaryData,
  type BiTimeframe,
  type ExecutiveQaResponse,
  type ForecastCommentary,
  type ForecastScenario,
} from '../../../lib/business-os-client';

export interface ExecutiveBiSuiteProps {
  commandState?: FluxCommandState;
  workspaceSnapshot?: WorkspaceSnapshot;
  onNavigate?: (target: 'sales' | 'money' | 'plans' | 'outreach') => void;
  notify?: (message: string, tone?: 'info' | 'success' | 'warning') => void;
  compactHeader?: boolean;
}

const QUICK_QA_PROMPTS = [
  'What is our 90-day revenue forecast?',
  'Which deals or invoices pose the biggest risk right now?',
  'How are we pacing against our monthly revenue target?',
];

const FUNNEL_COLORS = ['#64748b', '#226ca8', '#38ccdc', '#9d86f5', '#6ea8e5'];

const HEATMAP_STYLES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--k-inset)] border-[var(--k-line)]',
  1: 'bg-[var(--k-violet-soft)] border-[var(--k-violet)]/25',
  2: 'bg-[var(--k-cyan-soft)] border-[var(--k-cyan)]/35',
  3: 'bg-[var(--k-cyan)]/55 border-[var(--k-cyan)]/60',
  4: 'bg-[var(--k-cyan)] border-[var(--k-cyan)]',
};

function groupIndianDigitsOnly(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length <= 3) return digits || '0';
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const pairs: string[] = [];
  for (let i = rest.length; i > 0; i -= 2) {
    pairs.unshift(rest.slice(Math.max(0, i - 2), i));
  }
  return `${pairs.join(',')},${lastThree}`;
}

function formatLakhs(value: number): string {
  if (!Number.isFinite(value)) return '₹0';
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(1)}L`;
  return `${sign}₹${groupIndianDigitsOnly(String(Math.round(abs)))}`;
}

export const ExecutiveBiSuite: React.FC<ExecutiveBiSuiteProps> = ({
  commandState,
  workspaceSnapshot,
  onNavigate,
  notify,
  compactHeader = false,
}) => {
  const [localCmd] = useState<FluxCommandState>(() => commandState ?? loadLocalFluxCommandState());
  const activeCmd = commandState ?? localCmd;

  const [timeframe, setTimeframe] = useState<BiTimeframe>('90D');
  const [scenario, setScenario] = useState<ForecastScenario>('base');
  const [selectedStage, setSelectedStage] = useState<string | null>(null);
  const [selectedAnomalySeverity, setSelectedAnomalySeverity] = useState<string | null>(null);

  const [summary, setSummary] = useState<BiSummaryData>(() =>
    computeLocalBiSummary('90D', activeCmd, workspaceSnapshot),
  );
  const [commentary, setCommentary] = useState<ForecastCommentary | null>(null);
  const [loadingBi, setLoadingBi] = useState(false);

  const [qaInput, setQaInput] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaResult, setQaResult] = useState<ExecutiveQaResponse | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [queuedCount, setQueuedCount] = useState<number>(() => loadOfflineQueue().length);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(() => getLastSyncTimestamp());

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushOfflineSyncQueue().then((res) => {
        setQueuedCount(res.remaining);
        if (res.flushed > 0) {
          setLastSync(getLastSyncTimestamp());
          notify?.(`Replayed ${res.flushed} offline sync update(s).`, 'success');
        }
      });
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify]);

  useEffect(() => {
    let cancelled = false;
    const localNext = computeLocalBiSummary(timeframe, activeCmd, workspaceSnapshot);
    setSummary(localNext);

    if (!isOnline) return;
    setLoadingBi(true);
    fetchBiForecastWithAi(timeframe, activeCmd, workspaceSnapshot)
      .then((res) => {
        if (cancelled) return;
        setSummary(res.summary);
        setCommentary(res.commentary);
      })
      .catch(() => {
        /* local deterministic BI remains visible */
      })
      .finally(() => {
        if (!cancelled) setLoadingBi(false);
      });

    return () => {
      cancelled = true;
    };
  }, [timeframe, activeCmd, workspaceSnapshot, isOnline]);

  const stageDeals = useMemo(() => {
    if (!selectedStage) return [];
    return activeCmd.deals.filter((d) => d.stage === selectedStage);
  }, [activeCmd.deals, selectedStage]);

  const handleRunQa = async (questionText?: string) => {
    const q = (questionText ?? qaInput).trim();
    if (q.length < 3) {
      setQaError('Please enter at least 3 characters for Flux Executive Q&A.');
      return;
    }
    setQaError(null);
    setQaLoading(true);
    try {
      const result = await askExecutiveBusinessQa(q, activeCmd, workspaceSnapshot);
      setQaResult(result);
      if (!questionText) setQaInput('');
    } catch {
      const localFallback: ExecutiveQaResponse = {
        answer: `Offline analytics snapshot: Weighted pipeline is ${formatInrCompact(summary.weightedPipelineInr)}, 90-day Base forecast is ${formatInrCompact(summary.forecast90dInr.base)}, and ${summary.anomalies.length} risk signal(s) are active.`,
        confidence: 'medium',
        confidenceScore: 76,
        citations: [
          `Weighted Pipeline: ${formatInrCompact(summary.weightedPipelineInr)}`,
          `90D Base Forecast: ${formatInrCompact(summary.forecast90dInr.base)}`,
        ],
        unknowns: ['Live server-side Gemini reasoning unavailable while offline.'],
        recommendedActions: [summary.anomalies[0]?.recommendedAction || 'Sync workspace once online.'],
        sourceMode: 'grounded_analytics',
      };
      setQaResult(localFallback);
    } finally {
      setQaLoading(false);
    }
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      await flushOfflineSyncQueue();
      const res = await syncBusinessOsSnapshot(activeCmd, summary);
      setQueuedCount(loadOfflineQueue().length);
      if (res.queued) {
        notify?.('Saved to offline queue — will sync automatically when online.', 'info');
      } else {
        setLastSync(res.syncedAt);
        notify?.(
          res.persisted
            ? 'Synced BI & Business OS snapshot to PostgreSQL.'
            : 'Snapshot verified locally (PostgreSQL ready when connected).',
          'success',
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  const activeScenarioValue = summary.forecast90dInr[scenario];

  return (
    <section
      aria-label="Executive Business Intelligence and AI Suite"
      data-testid="executive-bi-suite"
      className="space-y-4 xl:space-y-5"
    >
      {/* Header Control Bar */}
      <Panel className="!p-4 md:!p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="k-eyebrow !text-[var(--k-cyan)]">
                {compactHeader ? 'Flux BI & Forecast Studio' : 'New Feature · Executive BI & AI Intelligence'}
              </span>
              <Chip tone={isOnline ? 'cyan' : 'amber'} dot>
                {isOnline ? 'Live analytics' : 'Offline cached'}
              </Chip>
              {queuedCount > 0 ? (
                <Chip tone="amber">{queuedCount} queued sync</Chip>
              ) : null}
            </div>
            <h2 className="k-title mt-1 text-[18px] md:text-[21px]">
              Business Intelligence, Multi-Scenario Forecast &amp; Executive AI
            </h2>
            <p className="mt-0.5 text-[11.5px] k-muted">
              Grounded in live pipeline, monthly objectives, outreach conversions, and receivables — zero fabricated telemetry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-1" role="group" aria-label="BI timeframe selector">
              {(['30D', '90D', 'YTD'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  aria-pressed={timeframe === tf}
                  onClick={() => setTimeframe(tf)}
                  className={`min-h-[34px] rounded-lg px-3 text-[11px] font-bold transition-colors ${
                    timeframe === tf
                      ? 'bg-[var(--k-cyan-soft)] text-[var(--k-cyan)] border border-[var(--k-cyan)]/35'
                      : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <Button size="sm" onClick={() => void handleManualSync()} disabled={syncing}>
              {isOnline ? <Cloud size={13} /> : <CloudOff size={13} />}
              <RefreshCw size={12} className={syncing ? 'k-spin' : ''} />
              <span>{syncing ? 'Syncing…' : 'Sync BI'}</span>
            </Button>
          </div>
        </div>

        {/* KPI Ribbon */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">Weighted Pipeline</div>
            <div className="k-mono mt-1.5 text-[20px] font-bold tabular-nums text-[var(--k-t1)]">
              {formatLakhs(summary.weightedPipelineInr)}
            </div>
            <div className="mt-1 text-[10px] text-[var(--k-t3)]">
              Of {formatLakhs(summary.totalOpenPipelineInr)} open
            </div>
          </div>

          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">
              90D Forecast ({scenario})
            </div>
            <div className="k-mono mt-1.5 truncate text-[19px] sm:text-[20px] font-bold tabular-nums text-[var(--k-cyan)]">
              {formatLakhs(activeScenarioValue)}
            </div>
            <div className="mt-1 truncate text-[10px] text-[var(--k-t3)]">
              {formatLakhs(summary.forecast90dInr.conservative)}–{formatLakhs(summary.forecast90dInr.upside)}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">Closed Won Value</div>
            <div className="k-mono mt-1.5 text-[20px] font-bold tabular-nums text-[var(--k-t1)]">
              {formatLakhs(summary.wonValueInr)}
            </div>
            <div className="mt-1 text-[10px] text-[var(--k-t3)]">
              {activeCmd.deals.filter((d) => d.stage === 'won').length} won deal(s)
            </div>
          </div>

          <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5">
            <div className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">Active Risk Signals</div>
            <div className="k-mono mt-1.5 text-[20px] font-bold tabular-nums text-[var(--k-amber)]">
              {summary.anomalies.length}
            </div>
            <div className="mt-1 truncate text-[10px] text-[var(--k-t3)]">
              {lastSync ? `Synced ${new Date(lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Local cache active'}
            </div>
          </div>
        </div>
      </Panel>

      {/* Ask Flux Executive Natural-Language Q&A */}
      <Panel className="!p-4 md:!p-5">
        <SectionHead
          title="Ask Flux — Executive Business Q&A"
          subtitle="Natural-language analysis grounded in live workspace records with source citations"
          action={
            <Chip tone="violet" dot>
              {qaResult?.sourceMode === 'gemini' ? 'Gemini AI' : 'Source-grounded'}
            </Chip>
          }
        />

        <form
          className="mt-3 flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void handleRunQa();
          }}
        >
          <input
            type="text"
            value={qaInput}
            onChange={(e) => {
              setQaInput(e.target.value);
              if (qaError) setQaError(null);
            }}
            placeholder="Ask about 90-day revenue forecast, deal bottlenecks, or monthly target gaps…"
            aria-label="Ask Flux executive business question"
            className="k-input flex-1 !h-[44px]"
          />
          <Button type="submit" variant="primary" disabled={qaLoading} className="!h-[44px] shrink-0">
            <Sparkles size={14} />
            <span>{qaLoading ? 'Analyzing…' : 'Ask Flux AI'}</span>
            <Send size={13} />
          </Button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {QUICK_QA_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void handleRunQa(q)}
              disabled={qaLoading}
              className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1.5 text-[11px] text-[var(--k-t2)] transition-colors hover:border-[var(--k-cyan)]/40 hover:text-[var(--k-t1)]"
            >
              {q}
            </button>
          ))}
        </div>

        {qaError ? (
          <div role="alert" className="mt-3 rounded-xl border border-[var(--k-rose)]/30 bg-[var(--k-rose-soft)] px-3 py-2 text-[11.5px] text-[var(--k-rose)]">
            {qaError}
          </div>
        ) : null}

        {qaResult ? (
          <div
            data-testid="executive-qa-answer"
            className="mt-3 rounded-2xl border border-[var(--k-cyan)]/25 bg-[var(--k-inset)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--k-cyan)]">
                <Sparkles size={13} /> Grounded Executive Answer
              </span>
              <div className="flex items-center gap-1.5">
                <Chip tone={qaResult.confidence === 'high' ? 'cyan' : 'amber'}>
                  {qaResult.confidenceScore}% confidence
                </Chip>
                <Chip tone="neutral">{qaResult.sourceMode === 'gemini' ? 'Gemini 4' : 'Deterministic'}</Chip>
              </div>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--k-t1)]">{qaResult.answer}</p>

            {qaResult.citations.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {qaResult.citations.map((cite) => (
                  <span
                    key={cite}
                    className="rounded-md border border-[var(--k-line)] bg-[var(--k-panel)] px-2 py-0.5 k-mono text-[10px] text-[var(--k-t2)]"
                  >
                    {cite}
                  </span>
                ))}
              </div>
            ) : null}

            {qaResult.recommendedActions.length > 0 ? (
              <div className="border-t border-[var(--k-line)] pt-2.5">
                <div className="k-mono text-[11px] uppercase tracking-[0.12em] text-[var(--k-t3)]">Recommended Next Steps</div>
                <ul className="mt-1 space-y-1 text-[11.5px] text-[var(--k-t2)]">
                  {qaResult.recommendedActions.map((act) => (
                    <li key={act} className="flex items-start gap-1.5">
                      <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                      <span>{act}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {qaResult.unknowns.length > 0 ? (
              <div className="text-[10.5px] text-[var(--k-t3)]">
                <span className="font-semibold">Transparency note:</span> {qaResult.unknowns.join(' ')}
              </div>
            ) : null}
          </div>
        ) : null}
      </Panel>

      {/* Row 1: Revenue Trend Area + Multi-Scenario Forecast */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-6">
          <SectionHead
            title={`Cashflow & Revenue Trend (${timeframe})`}
            subtitle="Inflow, outflow, and net margin trajectory in INR"
            action={<Chip tone="cyan">Tabular INR</Chip>}
          />
          <div className="mt-3 h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={summary.revenueTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="biInflowGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38ccdc" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38ccdc" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="biNetGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#a78bfa" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatLakhs(Number(v))}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Area type="monotone" dataKey="inflowInr" name="Inflow" stroke="#38ccdc" strokeWidth={2} fill="url(#biInflowGrad)" isAnimationActive={false} />
                <Area type="monotone" dataKey="outflowInr" name="Outflow" stroke="#dda256" strokeWidth={1.5} fill="transparent" isAnimationActive={false} />
                <Area type="monotone" dataKey="netInr" name="Net Margin" stroke="#a78bfa" strokeWidth={2} fill="url(#biNetGrad)" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="lg:col-span-6">
          <SectionHead
            title="90-Day Multi-Scenario Forecast"
            subtitle="Actual run-rate projected into Conservative, Base, and Upside bands"
            action={
              <div className="inline-flex rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5" role="group" aria-label="Forecast scenario selector">
                {(['conservative', 'base', 'upside'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    aria-pressed={scenario === sc}
                    onClick={() => setScenario(sc)}
                    className={`rounded-md px-2 py-1 text-[10px] font-bold capitalize transition-colors ${
                      scenario === sc
                        ? 'bg-[var(--k-violet-soft)] text-[var(--k-violet)]'
                        : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            }
          />
          <div className="mt-3 h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={summary.forecastSeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.16)" />
                <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatLakhs(Number(v))}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                  width={62}
                />
                <Line type="monotone" dataKey="conservativeInr" name="Conservative" stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.6} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="baseInr" name="Base" stroke="#38ccdc" strokeWidth={scenario === 'base' ? 3 : 1.8} dot={{ r: 3 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="upsideInr" name="Upside" stroke="#9d86f5" strokeWidth={scenario === 'upside' ? 3 : 1.8} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-[11px] leading-relaxed text-[var(--k-t2)]">
            <span className="mr-1.5 inline-flex items-center gap-1 font-bold text-[var(--k-violet)]">
              <TrendingUp size={12} /> {loadingBi ? 'Updating commentary…' : 'AI Forecast Readout:'}
            </span>
            {commentary?.narrative ??
              `Base 90-day trajectory projects ${formatLakhs(summary.forecast90dInr.base)} with upside potential to ${formatLakhs(summary.forecast90dInr.upside)}.`}
          </div>
        </Panel>
      </div>

      {/* Row 2: Pipeline Funnel + Goal Rings + Channel Conversion */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-5">
          <SectionHead
            title="Interactive Pipeline Funnel"
            subtitle="Click any stage bar to inspect weighted deals"
            action={<BarChart3 size={15} className="text-[var(--k-cyan)]" />}
          />
          <div className="mt-3 h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.funnel} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatLakhs(Number(v))}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: '#cbd5e1' }}
                  axisLine={false}
                  tickLine={false}
                  width={82}
                />
                <Bar
                  dataKey="totalInr"
                  name="Stage Value"
                  radius={[0, 8, 8, 0]}
                  isAnimationActive={false}
                  onClick={(entry) => {
                    const key = (entry as unknown as { stageKey?: string })?.stageKey;
                    if (key) setSelectedStage((prev) => (prev === key ? null : key));
                  }}
                  cursor="pointer"
                >
                  {summary.funnel.map((entry, idx) => (
                    <Cell
                      key={entry.stageKey}
                      fill={FUNNEL_COLORS[idx % FUNNEL_COLORS.length]}
                      fillOpacity={selectedStage && selectedStage !== entry.stageKey ? 0.35 : 0.9}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {summary.funnel.map((s) => (
              <button
                key={s.stageKey}
                type="button"
                onClick={() => setSelectedStage((prev) => (prev === s.stageKey ? null : s.stageKey))}
                className={`rounded-lg border px-2 py-1 k-mono text-[10px] transition-colors ${
                  selectedStage === s.stageKey
                    ? 'border-[var(--k-cyan)] bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                    : 'border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)]'
                }`}
              >
                {s.stage}: {s.count} ({formatLakhs(s.weightedInr)} wtd)
              </button>
            ))}
          </div>
          {selectedStage ? (
            <div className="mt-2.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-[11px]">
              <div className="flex items-center justify-between font-semibold text-[var(--k-t1)]">
                <span className="capitalize">{selectedStage} deals ({stageDeals.length})</span>
                <button
                  type="button"
                  onClick={() => setSelectedStage(null)}
                  className="text-[10px] text-[var(--k-cyan)] hover:underline"
                >
                  Clear filter
                </button>
              </div>
              {stageDeals.length === 0 ? (
                <p className="mt-1 text-[var(--k-t3)]">No deals currently in this stage.</p>
              ) : (
                <ul className="mt-1.5 space-y-1">
                  {stageDeals.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 text-[var(--k-t2)]">
                      <span className="truncate">{d.companyName} · {d.title}</span>
                      <span className="k-mono shrink-0 font-semibold tabular-nums text-[var(--k-t1)]">
                        {formatLakhs(d.valueInr)} ({d.probability}%)
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </Panel>

        <Panel className="lg:col-span-3">
          <SectionHead title="Goal vs. Actual Pace" subtitle="Strategic target attainment rings" />
          <div className="mt-3 space-y-3">
            {summary.goalProgress.map((goal) => (
              <div
                key={goal.id}
                className="flex items-center gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5"
              >
                <Ring
                  value={goal.pct}
                  size={44}
                  stroke={4}
                  tone={goal.pace === 'ahead' ? 'cyan' : goal.pace === 'on_track' ? 'violet' : 'amber'}
                  label={`${goal.pct}%`}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-[var(--k-t1)]">{goal.label}</div>
                  <div className="k-mono mt-0.5 text-[10px] tabular-nums text-[var(--k-t3)]">
                    {goal.target >= 100_000
                      ? `${formatLakhs(goal.actual)} / ${formatLakhs(goal.target)}`
                      : `${goal.actual} / ${goal.target}`}
                  </div>
                </div>
                <Chip tone={goal.pace === 'ahead' ? 'cyan' : goal.pace === 'on_track' ? 'violet' : 'amber'}>
                  {goal.pace.replace('_', ' ')}
                </Chip>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="lg:col-span-4">
          <SectionHead
            title="Outreach Channel Conversion"
            subtitle="Reply % vs meeting booked % by channel"
          />
          <div className="mt-3 h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.channelComparison} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="biOutReplyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#38ccdc" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#0891b2" stopOpacity={0.4} />
                  </linearGradient>
                  <linearGradient id="biOutMeetingGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a78bfa" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#7c3aed" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.14)" vertical={false} />
                <XAxis dataKey="channel" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <YAxis unit="%" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
                <Bar dataKey="replyRatePct" name="Reply Rate" fill="url(#biOutReplyGrad)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
                <Bar dataKey="meetingRatePct" name="Meeting Rate" fill="url(#biOutMeetingGrad)" radius={[6, 6, 0, 0]} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Row 3: Proactive Anomaly Radar + 12-Week Execution Heatmap */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Panel className="lg:col-span-7">
          <SectionHead
            title="Proactive Anomaly & Bottleneck Radar"
            subtitle="Automatically flagged pipeline, cashflow, and execution risks with evidence"
            action={
              <Chip tone={summary.anomalies.length > 0 ? 'amber' : 'cyan'} dot>
                {summary.anomalies.length} active
              </Chip>
            }
          />
          <div className="mt-3 space-y-3">
            {summary.anomalies.length === 0 ? (
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-4 text-center text-[12px] text-[var(--k-t3)]">
                No anomalies detected — pipeline momentum, receivables, and pacing are nominal.
              </div>
            ) : (
              <>
                <SeverityDonut
                  compact
                  title="Risk severity distribution"
                  subtitle="Click a segment to filter active anomalies"
                  selectedId={selectedAnomalySeverity}
                  onSelectChange={setSelectedAnomalySeverity}
                  segments={[
                    {
                      id: 'critical',
                      label: 'Critical',
                      value: summary.anomalies.filter((a) => a.severity === 'critical').length,
                      tone: 'rose',
                      pattern: 'hatch',
                    },
                    {
                      id: 'warning',
                      label: 'Warning',
                      value: summary.anomalies.filter((a) => a.severity === 'warning').length,
                      tone: 'amber',
                      pattern: 'cross',
                    },
                    {
                      id: 'info',
                      label: 'Info',
                      value: summary.anomalies.filter((a) => a.severity === 'info').length,
                      tone: 'cyan',
                      pattern: 'dots',
                    },
                  ]}
                />
                {summary.anomalies
                  .filter((anom) => !selectedAnomalySeverity || anom.severity === selectedAnomalySeverity)
                  .map((anom) => (
                    <div
                      key={anom.id}
                      className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <AlertTriangle
                            size={15}
                            className={
                              anom.severity === 'critical'
                                ? 'mt-0.5 shrink-0 text-[var(--k-rose)]'
                                : 'mt-0.5 shrink-0 text-[var(--k-amber)]'
                            }
                          />
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-bold text-[var(--k-t1)]">{anom.title}</div>
                            <p className="mt-0.5 text-[11.5px] text-[var(--k-t2)]">{anom.detail}</p>
                          </div>
                        </div>
                        <Chip tone={anom.severity === 'critical' ? 'rose' : anom.severity === 'warning' ? 'amber' : 'neutral'}>
                          {anom.severity}
                        </Chip>
                      </div>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] pt-2">
                        <span className="text-[11px] text-[var(--k-t3)]">
                          Action: <strong className="text-[var(--k-t2)]">{anom.recommendedAction}</strong>
                        </span>
                        {onNavigate ? (
                          <button
                            type="button"
                            onClick={() => onNavigate(anom.routeTarget)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[var(--k-cyan)] hover:bg-[var(--k-raised)]"
                          >
                            Inspect <ArrowRight size={12} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
              </>
            )}
          </div>
        </Panel>

        <Panel className="lg:col-span-5">
          <SectionHead
            title="12-Week Execution Cadence Heatmap"
            subtitle="Daily action completions, follow-ups, and outreach consistency"
            action={<Flame size={15} className="text-[var(--k-cyan)]" />}
          />
          <div className="mt-3 overflow-x-auto pb-1">
            <div className="grid grid-cols-12 gap-1.5 min-w-[260px]" role="grid" aria-label="12-week execution activity heatmap">
              {Array.from({ length: 12 }).map((_, weekIdx) => (
                <div key={weekIdx} className="flex flex-col gap-1.5">
                  {summary.heatmap
                    .filter((c) => c.weekIndex === weekIdx)
                    .map((cell) => (
                      <div
                        key={`${cell.weekIndex}-${cell.dayIndex}`}
                        title={cell.label}
                        className={`h-4 w-full rounded-[4px] border transition-transform hover:scale-110 ${HEATMAP_STYLES[cell.intensity]}`}
                      />
                    ))}
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-[10px] k-mono text-[var(--k-t3)]">
            <span>12 weeks ago</span>
            <div className="flex items-center gap-1">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span key={lvl} className={`inline-block h-2.5 w-2.5 rounded-[3px] border ${HEATMAP_STYLES[lvl]}`} />
              ))}
              <span>More</span>
            </div>
            <span>This week</span>
          </div>
        </Panel>
      </div>
    </section>
  );
};
