import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  CircleAlert,
  Clock3,
  FileText,
  HardHat,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import {
  Amount,
  Button,
  Chip,
  PageHeader,
  Panel,
  Progress,
  SectionHead,
  Select,
  StatusChip,
  StatusDot,
  toneVar,
} from '../ui';
import { CashFlowArea, DottedArcDonut } from '../charts';
import { RearrangeableCardGrid } from '../components/RearrangeableCardGrid';
import { HomeHeaderTabs, homeTabToRoute, type HomeViewTab } from '../components/dashboard/HomeHeaderTabs';
import {
  buildReceivablesAgingBuckets,
  buildSequencedMoves,
  buildWorkflowMatrix,
  filterCashflowByRange,
  filterReceivablesInvoices,
  type ReceivablesWindow,
} from '../components/dashboard/homeTelemetry';
import type { RevenueRange } from '../components/dashboard/financialSummary';
import { dayGreeting, dueLabel, inrCompact, longDate } from '../format';
import type { Tone } from '../types';

const TONE_ICON: Record<Tone, LucideIcon> = {
  cyan: ShieldCheck,
  violet: Sparkles,
  amber: CircleAlert,
  rose: CircleAlert,
  sage: HardHat,
  neutral: FileText,
};

export const CommandDeckScreen: React.FC = () => {
  const { snapshot, source, refresh, loading } = useWorkspace();
  const { navigate } = useRouter();
  const [cashflowRange, setCashflowRange] = useState<RevenueRange>('YTD');
  const [steppedLine, setSteppedLine] = useState(false);
  const [receivablesRange, setReceivablesRange] = useState<ReceivablesWindow>('all');
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);

  const overdue = useMemo(
    () => snapshot.invoices.filter((invoice) => invoice.status === 'overdue'),
    [snapshot.invoices],
  );
  const ageingDay = new Date().toISOString().slice(0, 10);
  const ageingReference = Date.parse(ageingDay);
  const visibleCashflow = useMemo(
    () => filterCashflowByRange(snapshot.cashflow, cashflowRange),
    [cashflowRange, snapshot.cashflow],
  );
  const agingSummary = useMemo(
    () => buildReceivablesAgingBuckets({ invoices: snapshot.invoices, receivables: [] }, receivablesRange, ageingReference),
    [snapshot.invoices, receivablesRange, ageingReference],
  );
  const receivablesData = agingSummary.buckets;
  const bucketFilteredInvoices = useMemo(
    () => filterReceivablesInvoices(snapshot.invoices, receivablesRange, ageingReference, selectedBucket),
    [snapshot.invoices, receivablesRange, ageingReference, selectedBucket],
  );
  const insight = snapshot.insights[0];
  const overdueValue = overdue.reduce((sum, invoice) => sum + Number.parseFloat(invoice.balance || '0'), 0);
  const latestCashflow = visibleCashflow[visibleCashflow.length - 1];
  const cashKpi = snapshot.kpis.find((kpi) => kpi.id === 'cash');
  const receivablesKpi = snapshot.kpis.find((kpi) => kpi.id === 'receivables');
  const activeDispatches = snapshot.dispatches.filter((dispatch) => dispatch.status !== 'delivered');
  const criticalGates = snapshot.gates.filter((gate) => gate.severity === 'critical' && gate.status !== 'cleared');
  const sequencedMoves = useMemo(() => buildSequencedMoves(snapshot), [snapshot]);
  const urgentCount = useMemo(
    () => buildWorkflowMatrix(snapshot).filter((row) => row.tone === 'rose').length,
    [snapshot],
  );
  const handleSelectHomeTab = (tab: HomeViewTab) => {
    const dest = homeTabToRoute(tab);
    navigate(dest.key, dest.sub ? { sub: dest.sub } : undefined);
  };

  const attention = useMemo(() => {
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      tone: Tone;
      onOpen: () => void;
    }> = [];
    for (const gate of criticalGates.slice(0, 2)) {
      items.push({
        id: gate.id,
        title: gate.title,
        detail: `${gate.due} · ${gate.owner}`,
        tone: gate.severity === 'critical' ? 'rose' : 'amber',
        onOpen: () => navigate('gates'),
      });
    }
    for (const invoice of overdue.slice(0, 2)) {
      items.push({
        id: invoice.id,
        title: `${invoice.customer} · ${inrCompact(invoice.balance)}`,
        detail: `${dueLabel(invoice.dueDate)} · ${invoice.number}`,
        tone: 'amber',
        onOpen: () => navigate('money', { sub: 'invoice', id: invoice.id }),
      });
    }
    return items;
  }, [criticalGates, navigate, overdue]);

  const liveFleet = snapshot.fleet.filter((unit) => unit.status !== 'maintenance').length;

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow={`${longDate(new Date().toISOString().slice(0, 10))} · Bhopal · IST`}
        title={
          <>
            {dayGreeting()}, <em style={{ color: 'var(--k-cyan)' }}>{snapshot.operator}</em>.
            <br className="hidden sm:block" /> Here is the shape of today.
          </>
        }
        description="Every figure below is one operating picture: ledger, delivery, compliance and the next decision — in the order it matters."
        meta={
          <>
            <Chip tone={source === 'live' ? 'cyan' : source === 'practice' ? 'violet' : 'neutral'} dot>
              {source === 'live' ? 'Zoho live ledger' : source === 'practice' ? 'Practice ledger' : 'Demo workspace'}
            </Chip>
            <Chip tone="neutral">
              <Clock3 size={10} /> Synced {snapshot.syncedAt}
            </Chip>
            <Chip tone="violet">
              <Sparkles size={10} /> Flux ready
            </Chip>
          </>
        }
        actions={
          <>
            <Button onClick={() => void refresh()} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'k-spin' : ''} /> Sync workspace
            </Button>
            <Button variant="primary" onClick={() => navigate('flux', { sub: 'copilot' })}>
              <Sparkles size={14} /> Daily Copilot
            </Button>
          </>
        }
      />

      <HomeHeaderTabs active="today" onSelect={handleSelectHomeTab} actionCount={urgentCount} />

      <RearrangeableCardGrid
        storageKey="karm.command-deck.metric-order"
        heading="Workspace metrics"
        timeContext="Current snapshot"
        items={[
          { id: 'cash', label: 'Cash & bank', value: cashKpi?.value ?? '—', tone: 'cyan' as const },
          { id: 'receivables', label: 'Open receivables', value: receivablesKpi?.value ?? '—', tone: 'violet' as const },
          { id: 'dispatch', label: 'Open dispatches', value: String(activeDispatches.length), tone: 'neutral' as const },
          { id: 'gates', label: 'Open critical gates', value: String(criticalGates.length), tone: 'amber' as const },
        ]}
        renderCard={(item) => (
          <Panel className="h-full min-w-0 p-4 pb-2">
            <h2 className="text-sm font-semibold text-[var(--k-t2)]">{item.label}</h2>
            <div className="mt-1 break-words k-num text-xl font-bold" style={{ color: toneVar(item.tone) }}>{item.value}</div>
          </Panel>
        )}
      />

      {/* Signal + attention */}
      <div className="grid gap-3 xl:grid-cols-[1.62fr_1fr]">
        <Panel className="k-reveal k-reveal-1 overflow-hidden !p-0">
          <div className="grid h-full lg:grid-cols-[1.5fr_1fr]">
            <div className="relative min-w-0 p-5 md:p-6">
              <div
                className="pointer-events-none absolute inset-0 opacity-60"
                style={{
                  background:
                    'radial-gradient(ellipse 70% 90% at 0% 0%, var(--k-cyan-soft), transparent 68%), radial-gradient(ellipse 60% 60% at 100% 100%, var(--k-violet-soft), transparent 70%)',
                }}
              />
              <div className="relative">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="k-eyebrow flex items-center gap-1.5 !text-[var(--k-cyan)]">
                    <span className="k-dot k-dot-pulse" /> Flux · the morning signal
                  </span>
                  <Chip tone={insight?.confidence === 'high' ? 'cyan' : 'amber'}>
                    {insight?.confidence ?? 'medium'} confidence
                  </Chip>
                  <span className="k-mono text-[10.5px] font-medium uppercase tracking-[0.1em] k-faint">
                    source-grounded
                  </span>
                </div>
                <h2 className="k-editorial-quote mt-4 max-w-[560px] text-[23px] leading-[1.26] text-[var(--k-t1)] md:text-[28px]">
                  “{insight?.question ?? 'What requires attention from the loaded records?'}”
                </h2>
                <p className="mt-3 max-w-[580px] text-[13.5px] leading-[1.72] k-muted">
                  {insight?.answer ??
                    (criticalGates.length > 0 || overdue.length > 0
                      ? `${criticalGates.length} critical statutory gate${criticalGates.length === 1 ? '' : 's'} and ${overdue.length} overdue invoice${overdue.length === 1 ? '' : 's'} are currently open.`
                      : 'No urgent exceptions were flagged in the currently synced workspace records.')}
                </p>

                {(insight?.evidence?.length ?? 0) > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {insight!.evidence.map((item) => (
                      <span
                        key={item}
                        className="rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] font-medium k-faint"
                      >
                        {item}
                      </span>
                    ))}
                  </div>
                ) : null}

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Button variant="primary" size="sm" onClick={() => navigate('gates')}>
                    <ShieldCheck size={13} /> Open the gates queue
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => navigate('flux')}>
                    Ask a follow-up <ArrowRight size={13} />
                  </Button>
                </div>
              </div>
            </div>

            <div className="relative border-t border-[var(--k-line)] p-4 lg:border-l lg:border-t-0">
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="k-eyebrow">Attention · {attention.length}</span>
                <span className="k-mono text-xs font-semibold uppercase tracking-[0.1em] text-[var(--k-t2)]">{source}</span>
              </div>
              <div className="space-y-1.5">
                {attention.map((item) => {
                  const Icon = TONE_ICON[item.tone];
                  return (
                    <button
                      key={item.id}
                      onClick={item.onOpen}
                      className="group flex w-full items-start gap-2.5 rounded-xl border border-transparent p-2.5 text-left transition-colors hover:border-[var(--k-line)] hover:bg-[var(--k-inset)]"
                    >
                      <span
                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: `color-mix(in srgb, ${toneVar(item.tone)} 12%, transparent)`, color: toneVar(item.tone) }}
                      >
                        <Icon size={13} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold tracking-[-0.008em] text-[var(--k-t1)]">{item.title}</span>
                        <span className="mt-0.5 block truncate k-caption">{item.detail}</span>
                      </span>
                      <ChevronRight size={13} className="mt-1 shrink-0 text-[var(--k-t4)] transition-transform group-hover:translate-x-0.5" />
                    </button>
                  );
                })}
              </div>
              {criticalGates[0] ? <div className="mt-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3">
                <div className="flex items-center justify-between">
                  <span className="k-eyebrow">Critical gate</span>
                  <span className="k-mono text-sm font-semibold text-[var(--k-amber)]">{criticalGates[0].due}</span>
                </div>
                <p className="mt-1.5 text-sm k-muted">{criticalGates[0].title}</p>
              </div> : null}
            </div>
          </div>
        </Panel>

        <Panel className="k-reveal k-reveal-2 flex flex-col p-5">
          <SectionHead
            eyebrow="Today’s order"
            title="Three moves, in sequence."
            action={
              <span className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] k-faint">01 — 03</span>
            }
          />
          <div className="mt-4 flex-1 space-y-2">
            {sequencedMoves.length > 0 ? (
              sequencedMoves.map((item) => {
                const Icon = item.route === 'gates' ? ShieldCheck : item.route === 'money' ? Wallet : HardHat;
                return (
                  <button
                    key={item.step}
                    onClick={() => {
                      const opts: { sub?: string; id?: string } = {};
                      if (item.sub) opts.sub = item.sub;
                      if (item.id) opts.id = item.id;
                      navigate(item.route, Object.keys(opts).length > 0 ? opts : undefined);
                    }}
                    className="group flex w-full items-start gap-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] hover:border-[var(--k-line-strong)] hover:bg-[var(--k-raised)]"
                  >
                    <span className="k-mono mt-0.5 text-[11px] font-semibold" style={{ color: toneVar(item.tone) }}>
                      {item.step}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold leading-snug tracking-[-0.008em] text-[var(--k-t1)]">{item.title}</span>
                      <span className="mt-1 block k-caption">{item.detail}</span>
                    </span>
                    <Icon size={14} className="mt-1 shrink-0" style={{ color: toneVar(item.tone) }} />
                  </button>
                );
              })
            ) : (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--k-line)] px-4 py-8 text-center text-[12.5px] k-faint">
                All statutory gates, invoices, and sites are clear in the loaded dataset.
              </div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[var(--k-line)] pt-3">
            <div className="flex items-center gap-2">
              <span className="flex -space-x-2">
                {snapshot.team.slice(1, 4).map((member) => (
                  <span
                    key={member.id}
                    className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--k-panel-solid)] bg-[var(--k-raised)] text-[11px] font-bold text-[var(--k-t2)]"
                    title={member.name}
                  >
                    {member.initials}
                  </span>
                ))}
              </span>
              <span className="k-caption">{liveFleet} units moving</span>
            </div>
            <button
              onClick={() => navigate('people')}
              className="flex items-center gap-1 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-cyan)] hover:underline"
            >
              Team <ArrowUpRight size={11} />
            </button>
          </div>
        </Panel>
      </div>

      {/* Cash + receivables */}
      <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
        <Panel className="k-reveal k-reveal-2 p-5">
          <SectionHead
            eyebrow="Liquidity"
            title="Cash in, cash out, net position."
            subtitle={`${visibleCashflow.length} months of ${source === 'live' ? 'Zoho operating flow' : source === 'practice' ? 'practice cash flow' : 'demo cash flow'}. Values in lakhs.`}
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Cashflow line style"
                  className="inline-flex items-center gap-0.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={steppedLine}
                    onClick={() => setSteppedLine(true)}
                    className={
                      steppedLine
                        ? 'rounded-md bg-[var(--k-panel-solid)] px-2 py-1 text-[10.5px] font-semibold text-[var(--k-cyan)] transition-colors'
                        : 'rounded-md px-2 py-1 text-[10.5px] font-semibold text-[var(--k-t3)] transition-colors hover:text-[var(--k-t1)]'
                    }
                  >
                    Stepped
                  </button>
                  <button
                    type="button"
                    aria-pressed={!steppedLine}
                    onClick={() => setSteppedLine(false)}
                    className={
                      !steppedLine
                        ? 'rounded-md bg-[var(--k-panel-solid)] px-2 py-1 text-[10.5px] font-semibold text-[var(--k-cyan)] transition-colors'
                        : 'rounded-md px-2 py-1 text-[10.5px] font-semibold text-[var(--k-t3)] transition-colors hover:text-[var(--k-t1)]'
                    }
                  >
                    Smooth
                  </button>
                </div>
                <Select
                  size="sm"
                  aria-label="Liquidity timeframe"
                  value={cashflowRange}
                  onChange={(e) => setCashflowRange(e.target.value as RevenueRange)}
                  options={[
                    { label: 'YTD (All)', value: 'YTD' },
                    { label: 'Last 3 months (3M)', value: '3M' },
                    { label: 'Latest month (1M)', value: '1M' },
                  ]}
                />
                <button
                  type="button"
                  onClick={() => navigate('money', { sub: 'reports' })}
                  className="flex items-center gap-1 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-cyan)] hover:underline"
                >
                  Full ledger <ArrowUpRight size={11} />
                </button>
              </div>
            }
          />
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium k-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--k-cyan)]" /> Inflow
            </span>
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium k-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--k-violet)]" /> Outflow
            </span>
            <span className="flex items-center gap-1.5 text-[11.5px] font-medium k-muted">
              <span className="h-px w-4 border-t border-dashed border-[var(--k-amber)]" /> Net
            </span>
          </div>
          <div className="mt-2">
            {visibleCashflow.length ? (
              <CashFlowArea data={visibleCashflow} height={238} stepped={steppedLine} />
            ) : (
              <div className="flex h-[238px] items-center justify-center rounded-xl border border-dashed border-[var(--k-line)] px-6 text-center text-[11px] k-faint">
                No customer or vendor payments were posted in Zoho for the current period.
              </div>
            )}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--k-line)] pt-3.5">
            <div>
              <div className="k-eyebrow">{latestCashflow?.month ?? 'Latest'} net</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-cyan)]">
                {latestCashflow ? `₹${latestCashflow.net.toFixed(2)} L` : '—'}
              </div>
            </div>
            <div>
              <div className="k-eyebrow">Cash &amp; bank</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-t1)]">{cashKpi?.value ?? '—'}</div>
            </div>
            <div>
              <div className="k-eyebrow">Open AR</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-t1)]">{receivablesKpi?.value ?? '—'}</div>
            </div>
          </div>
        </Panel>

        <Panel className="k-reveal k-reveal-3 p-5">
          <SectionHead
            eyebrow="Receivables"
            title="Where the money is ageing."
            subtitle={`${source === 'live' ? 'Balances from loaded invoices' : source === 'practice' ? 'Balances from practice invoices' : 'Demo invoice balances'}. The workspace total is shown separately.`}
            action={
              <Chip tone="amber" dot>
                {overdue.length} past due
              </Chip>
            }
          />
          <div className="mt-4">
            <DottedArcDonut
              data={receivablesData}
              total={inrCompact(agingSummary.totalInr)}
              caption={
                receivablesRange === 'all'
                  ? `${agingSummary.invoiceCount} open invoice${agingSummary.invoiceCount === 1 ? '' : 's'}`
                  : `Due ≤ ${receivablesRange} · ${agingSummary.invoiceCount} inv`
              }
              selectedSegment={selectedBucket}
              onSelectSegment={setSelectedBucket}
              valueFormatter={(v) => inrCompact(v)}
              timeRanges={[
                { id: 'all', label: 'All' },
                { id: '90d', label: '90d' },
                { id: '30d', label: '30d' },
              ]}
              activeRange={receivablesRange}
              onRangeChange={(id) => {
                setReceivablesRange(id as ReceivablesWindow);
                setSelectedBucket(null);
              }}
            />
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5">
            <div>
              <div className="k-eyebrow">overdue exposure</div>
              <div className="mt-1 k-num text-[16px] font-bold text-[var(--k-amber)]">{inrCompact(overdueValue)}</div>
            </div>
            <Button size="sm" onClick={() => navigate('money', { sub: 'invoices' })}>
              Chase <ArrowRight size={12} />
            </Button>
          </div>
        </Panel>
      </div>

      {/* Overdue + dispatch */}
      <div className="grid gap-3 xl:grid-cols-[1.2fr_1fr]">
        <Panel className="k-reveal k-reveal-2 overflow-hidden p-0">
          <div className="p-5 pb-3.5">
            <SectionHead
              eyebrow="Collections"
              title={selectedBucket ? `Ageing bucket · ${selectedBucket}` : 'Open receivables'}
              subtitle={`${bucketFilteredInvoices.length} loaded ${bucketFilteredInvoices.length === 1 ? 'invoice' : 'invoices'} · ${receivablesRange === 'all' ? 'all ages' : `up to ${receivablesRange} past due`}`}
              action={
                <div className="flex items-center gap-2.5">
                  {selectedBucket ? (
                    <button
                      type="button"
                      onClick={() => setSelectedBucket(null)}
                      className="k-mono text-[11px] font-semibold text-[var(--k-cyan)] hover:underline"
                    >
                      Clear filter
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => navigate('money', { sub: 'invoices' })}
                    className="flex items-center gap-1 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-cyan)] hover:underline"
                  >
                    All invoices <ArrowUpRight size={11} />
                  </button>
                </div>
              }
            />
          </div>
          <div className="k-scroll-x">
            <table className="k-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Due</th>
                  <th className="text-right">Balance</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {bucketFilteredInvoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="k-row-clickable"
                    onClick={() => navigate('money', { sub: 'invoice', id: invoice.id })}
                  >
                    <td>
                      <div className="k-mono text-[11px] font-medium text-[var(--k-t3)]">{invoice.number}</div>
                      <div className="mt-0.5 text-[11.5px] k-faint">{invoice.project}</div>
                    </td>
                    <td>
                      <div className="text-[13px] font-semibold tracking-[-0.008em] text-[var(--k-t1)]">{invoice.customer}</div>
                      <div className="mt-0.5"><StatusChip status={invoice.status} /></div>
                    </td>
                    <td>
                      <div className="text-[12px] text-[var(--k-t2)]">{dueLabel(invoice.dueDate)}</div>
                      <div className="k-mono mt-0.5 text-[10.5px] font-semibold text-[var(--k-rose)]">risk {invoice.risk}</div>
                    </td>
                    <td className="text-right">
                      <Amount value={invoice.balance} className="text-[13px] font-bold text-[var(--k-t1)]" />
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        aria-label={`Open invoice ${invoice.number}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          navigate('money', { sub: 'invoice', id: invoice.id });
                        }}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--k-t2)] focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)]"
                      >
                        <ChevronRight size={15} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
                {bucketFilteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[12.5px] k-faint">
                      {selectedBucket
                        ? `No loaded open invoices fall in ${selectedBucket}.`
                        : 'No loaded open invoices match this time range.'}
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--k-line)] px-5 py-3">
            <span className="text-[11.5px] k-faint">
              {overdue.length} past due across all ages · {inrCompact(overdueValue)}
            </span>
            <button
              onClick={() => navigate('flux', { sub: 'copilot' })}
              className="flex items-center gap-1 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-amber)] hover:underline"
            >
              Open Flux Copilot <Sparkles size={11} />
            </button>
          </div>
        </Panel>

        <Panel className="k-reveal k-reveal-3 p-5">
          <SectionHead
            eyebrow="Dispatch"
            title="What is moving right now."
            action={
              <Chip tone="cyan" dot>
                {activeDispatches.length} active
              </Chip>
            }
          />
          <div className="mt-4 space-y-1.5">
            {activeDispatches.slice(0, 3).map((dispatch) => (
              <button
                key={dispatch.id}
                onClick={() => navigate('fleet')}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-[var(--k-cyan)] motion-safe:transition-colors hover:bg-[var(--k-inset)]"
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                  style={{
                    background: 'var(--k-cyan-soft)',
                    color: dispatch.status === 'hold' ? 'var(--k-rose)' : 'var(--k-cyan)',
                  }}
                >
                  <Truck size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="break-words text-sm font-semibold text-[var(--k-t1)]">{dispatch.vehicle}</span>
                    <StatusChip status={dispatch.status} />
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 truncate k-caption">
                    <MapPin size={9} /> {dispatch.from} → {dispatch.to}
                  </span>
                </span>
                <span className="k-mono shrink-0 text-[10.5px] font-medium text-[var(--k-t3)]">{dispatch.eta}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate('fleet')}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--k-line)] py-2 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-t2)] transition-colors hover:bg-[var(--k-inset)] hover:text-[var(--k-t1)]"
          >
            Open dispatch board <ArrowRight size={11} />
          </button>
        </Panel>
      </div>

      {/* Projects + activity */}
      <div className="grid gap-3 xl:grid-cols-[1.45fr_1fr]">
        <Panel className="k-reveal k-reveal-3 p-5">
          <SectionHead
            eyebrow="Delivery"
            title="The four sites, honestly read."
            subtitle="Physical progress against the revised programme — not the billing position."
            action={
              <button
                onClick={() => navigate('projects')}
                className="flex items-center gap-1 text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-cyan)] hover:underline"
              >
                All projects <ArrowUpRight size={11} />
              </button>
            }
          />
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {snapshot.projects.map((project) => {
              const next = project.milestones.find((milestone) => !milestone.done);
              return (
                <button
                  key={project.id}
                  onClick={() => navigate('projects', { id: project.id })}
                  className="group rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] p-3.5 text-left transition-[transform,opacity,background-color,border-color,color,box-shadow] hover:border-[var(--k-line-strong)] hover:bg-[var(--k-raised)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] k-faint">{project.code}</div>
                      <div className="mt-1 truncate text-[13px] font-semibold tracking-[-0.01em] text-[var(--k-t1)]">{project.name}</div>
                    </div>
                    <StatusChip status={project.status} />
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <span className="k-num text-[21px] font-bold leading-none text-[var(--k-t1)]">
                      {project.progress}%
                    </span>
                    <span className="k-mono text-[10.5px] k-faint">{project.headcount} people</span>
                  </div>
                  <Progress
                    value={project.progress}
                    tone={project.status === 'delayed' ? 'rose' : project.status === 'at_risk' ? 'amber' : 'cyan'}
                    className="mt-2"
                  />
                  <div className="mt-2.5 flex items-center gap-1.5 text-[11.5px] k-faint">
                    <CalendarDays size={10} />
                    <span className="truncate">{next ? next.title : 'Final handover'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        <Panel className="k-reveal k-reveal-4 p-5">
          <SectionHead eyebrow="Activity" title="The day, as it happened." />
          <div className="mt-4 space-y-0">
            {snapshot.activity.slice(0, 7).map((event, index) => (
              <div key={event.id} className="relative flex gap-3 pb-3.5 last:pb-0">
                {index < 6 ? (
                  <span className="absolute left-[3.5px] top-3 h-full w-px bg-[var(--k-line)]" aria-hidden="true" />
                ) : null}
                <StatusDot
                  tone={event.tone}
                  label={`${event.actor} · ${event.tone}`}
                  className="relative mt-1.5 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[var(--k-t1)]">{event.actor}</span>
                    <span className="k-mono shrink-0 text-[10.5px] text-[var(--k-t3)]">{event.time}</span>
                  </div>
                  <p className="mt-0.5 text-[12px] leading-snug k-muted">{event.action}</p>
                  <span className="k-mono mt-0.5 block text-[10.5px] text-[var(--k-t3)]">{event.target}</span>
                </div>
              </div>
            ))}
          </div>
          <button
            onClick={() => navigate('flux')}
            className="mt-3 flex w-full items-center justify-between rounded-xl border border-[var(--k-violet)]/20 bg-[var(--k-violet-soft)] px-3 py-2.5 text-left"
          >
            <span>
              <span className="block text-[12px] font-semibold tracking-[-0.008em] text-[var(--k-violet)]">Ask Flux what changed</span>
              <span className="mt-0.5 block text-[11px] k-faint">The day, summarised from records</span>
            </span>
            <Sparkles size={14} className="text-[var(--k-violet)]" />
          </button>
        </Panel>
      </div>
    </div>
  );
};

export default CommandDeckScreen;
