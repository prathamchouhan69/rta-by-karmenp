import React, { useState } from 'react';
import { useWorkspace } from '../workspace';
import { useRouter } from '../router';
import { dayGreeting } from '../format';
import {
  IconArrowUpward, IconMoreVert, IconArrowForward, IconLightbulb, IconAutoAwesome,
} from '../../components/common/Icons';
import {
  PageHeader, Panel, Chip, KpiCard, SectionHead,
} from '../ui';
import { CashFlowArea } from '../charts';
import { ExecutiveBiSuite } from '../components/bi/ExecutiveBiSuite';
import { FinancialSummaryRow } from '../components/dashboard/FinancialSummaryRow';
import { RearrangeableCardGrid } from '../components/RearrangeableCardGrid';
import type { Kpi, Tone } from '../types';

const THROUGHPUT_SERIES: Record<'1H' | '24H' | '7D', Array<{ month: string; inflow: number; outflow: number; net: number }>> = {
  '1H': [
    { month: '00m', inflow: 112, outflow: 94, net: 18 },
    { month: '10m', inflow: 118, outflow: 98, net: 20 },
    { month: '20m', inflow: 115, outflow: 96, net: 19 },
    { month: '30m', inflow: 124, outflow: 101, net: 23 },
    { month: '40m', inflow: 122, outflow: 99, net: 23 },
    { month: '50m', inflow: 129, outflow: 104, net: 25 },
    { month: 'NOW', inflow: 134, outflow: 108, net: 26 },
  ],
  '24H': [
    { month: '00:00', inflow: 82, outflow: 64, net: 18 },
    { month: '04:00', inflow: 86, outflow: 71, net: 15 },
    { month: '08:00', inflow: 96, outflow: 82, net: 14 },
    { month: '12:00', inflow: 108, outflow: 91, net: 17 },
    { month: '16:00', inflow: 118, outflow: 102, net: 16 },
    { month: '20:00', inflow: 124, outflow: 109, net: 15 },
    { month: 'NOW', inflow: 128, outflow: 112, net: 16 },
  ],
  '7D': [
    { month: 'MON', inflow: 82, outflow: 64, net: 18 },
    { month: 'TUE', inflow: 88, outflow: 70, net: 18 },
    { month: 'WED', inflow: 94, outflow: 79, net: 15 },
    { month: 'THU', inflow: 102, outflow: 85, net: 17 },
    { month: 'FRI', inflow: 114, outflow: 94, net: 20 },
    { month: 'SAT', inflow: 120, outflow: 99, net: 21 },
    { month: 'SUN', inflow: 128, outflow: 106, net: 22 },
  ],
};

const WORKLOAD_DATA = [
  { label: 'Cyan Core Matrix', value: 54.2, color: 'var(--k-cyan)' },
  { label: 'Violet Vector Array', value: 28.6, color: 'var(--k-violet)' },
  { label: 'Brass Neural Edge', value: 17.2, color: 'var(--k-amber)' },
];

const NODE_DATA = [
  { id: '#NX-9042', cluster: 'US-EAST-ALPHA', status: 'OPTIMAL', telemetry: '0.9ms / 99.4%', tone: 'cyan' },
  { id: '#NX-9043', cluster: 'EU-CENTRAL-1', status: 'REBALANCING', telemetry: '2.4ms / 98.1%', tone: 'violet' },
  { id: '#NX-9044', cluster: 'AP-NORTHEAST', status: 'OPTIMAL', telemetry: '1.1ms / 99.9%', tone: 'cyan' },
  { id: '#NX-9045', cluster: 'SA-EAST-1', status: 'HIGH-LOAD', telemetry: '4.8ms / 95.2%', tone: 'amber' },
  { id: '#NX-9046', cluster: 'AP-SOUTH-1', status: 'OPTIMAL', telemetry: '1.3ms / 99.7%', tone: 'cyan' },
  { id: '#NX-9047', cluster: 'EU-WEST-2', status: 'OPTIMAL', telemetry: '1.6ms / 99.3%', tone: 'cyan' },
  { id: '#NX-9048', cluster: 'US-WEST-2', status: 'REBALANCING', telemetry: '2.1ms / 98.5%', tone: 'violet' },
  { id: '#NX-9049', cluster: 'ME-CENTRAL-1', status: 'OPTIMAL', telemetry: '1.8ms / 99.1%', tone: 'cyan' },
];

const STATUS_CHIPS: Record<string, { tone: Tone; label: string }> = {
  OPTIMAL: { tone: 'cyan', label: 'OPTIMAL' },
  REBALANCING: { tone: 'violet', label: 'REBALANCING' },
  'HIGH-LOAD': { tone: 'amber', label: 'HIGH-LOAD' },
};

export const DashboardScreen: React.FC = () => {
  const { snapshot, source, refresh, loading, askFlux, notify } = useWorkspace();
  const { navigate } = useRouter();
  const [period, setPeriod] = useState<'1H' | '24H' | '7D'>('24H');
  const [steppedLine, setSteppedLine] = useState(true);
  const [fluxPrompt, setFluxPrompt] = useState('');
  const [showAllMatrices, setShowAllMatrices] = useState(false);
  const [page, setPage] = useState(0);

  const cashKpi = snapshot.kpis.find(k => k.id === 'cash');
  const receivablesKpi = snapshot.kpis.find(k => k.id === 'receivables');
  const revenueKpi = snapshot.kpis.find(k => k.id === 'revenue');
  const gstKpi = snapshot.kpis.find(k => k.id === 'gst');

  const pageSize = 4;
  const totalPages = Math.max(1, Math.ceil(NODE_DATA.length / pageSize));
  const visibleNodes = showAllMatrices
    ? NODE_DATA
    : NODE_DATA.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow={`${snapshot.syncedAt} · Bhopal`}
        title={
          <>
            {dayGreeting()}, <em style={{ color: 'var(--k-cyan)' }}>{snapshot.operator}</em>.
            <br className="hidden sm:block" /> Here is the live operating picture.
          </>
        }
        description="Every figure below is one operating picture: ledger, delivery, compliance and the next decision — in the order it matters."
        meta={
          <div className="flex items-center gap-2">
            <Chip tone={source === 'live' ? 'cyan' : source === 'practice' ? 'violet' : 'neutral'} dot>
              {source === 'live' ? 'Zoho live' : source === 'practice' ? 'Practice ledger' : 'Demo workspace'}
            </Chip>
            <span className="k-mono text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--k-t3)]">{snapshot.syncedAt}</span>
          </div>
        }
        actions={
          <button
            onClick={() => void refresh()}
            disabled={loading}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-1.5 text-[var(--k-t3)] transition-colors hover:border-[var(--k-line-strong)] hover:text-[var(--k-t2)]"
            aria-label="Refresh workspace"
          >
            <IconArrowUpward size={13} />
            <span className="hidden md:inline">Sync</span>
          </button>
        }
      />

      {/* Financial Summary KPI Widget Row */}
      <FinancialSummaryRow
        snapshot={snapshot}
        source={source}
        onNavigate={(screen) => navigate(screen)}
      />

      {/* Operating KPI Cards — draggable & keyboard rearrangeable */}
      <RearrangeableCardGrid
        storageKey="rta_dashboard_kpi_order_v1"
        heading="Operating metrics"
        timeContext={`${snapshot.syncedAt} · Bhopal · INR`}
        gridClassName="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        items={[cashKpi, receivablesKpi, revenueKpi, gstKpi].filter((k): k is Kpi => Boolean(k))}
        renderCard={(kpi, index) => <KpiCard kpi={kpi} index={index} />}
      />

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Panel className="lg:col-span-8">
          <SectionHead
            title="Throughput velocity & telemetry"
            subtitle="Real-time vector data streaming across global subnets"
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-0.5 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-0.5">
                  <button
                    type="button"
                    aria-pressed={steppedLine}
                    onClick={() => setSteppedLine(true)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      steppedLine ? 'bg-[var(--k-panel-solid)] text-[var(--k-t1)]' : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                    }`}
                  >
                    Stepped
                  </button>
                  <button
                    type="button"
                    aria-pressed={!steppedLine}
                    onClick={() => setSteppedLine(false)}
                    className={`rounded-md px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                      !steppedLine ? 'bg-[var(--k-panel-solid)] text-[var(--k-t1)]' : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                    }`}
                  >
                    Smooth
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  {(['1H', '24H', '7D'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={period === item}
                      onClick={() => setPeriod(item)}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold transition-colors ${
                        period === item
                          ? 'border border-[var(--k-cyan)]/30 bg-[var(--k-cyan-soft)] text-[var(--k-cyan)]'
                          : 'text-[var(--k-t3)] hover:text-[var(--k-t1)]'
                      }`}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            }
          />
          <div className="h-64 w-full">
            <CashFlowArea
              data={THROUGHPUT_SERIES[period]}
              height={230}
              stepped={steppedLine}
            />
          </div>
        </Panel>

        <Panel className="lg:col-span-4">
          <SectionHead
            title="Workload allocation"
            subtitle="Distribution across processing clusters"
          />
          <div className="space-y-5">
            {WORKLOAD_DATA.map((item, index) => (
              <div key={index}>
                <div className="flex justify-between text-[12px] font-semibold k-mono">
                  <span className="flex items-center gap-2 text-[var(--k-t2)]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.label}
                  </span>
                  <span className="text-[var(--k-t1)]">{item.value}%</span>
                </div>
                <div className="w-full h-2 rounded-full overflow-hidden bg-[var(--k-inset)]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${item.value}%`, backgroundColor: item.color }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 flex items-center justify-between px-4 py-3 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)]">
            <span className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--k-t3)]">Optimisation state</span>
            <Chip tone="cyan" dot>AUTONOMOUS</Chip>
          </div>
        </Panel>
      </div>

      {/* Flux AI + Live Data Matrices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Panel className="lg:col-span-4">
          <SectionHead
            title="Flux AI Assistant"
            subtitle="Autonomous workflow engine monitoring cluster stability"
            action={
              <Chip tone="cyan" dot>ACTIVE</Chip>
            }
          />
          <div className="space-y-4 mb-6">
            <div className="p-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] flex items-start gap-3">
              <IconLightbulb size={16} style={{ color: 'var(--k-amber)' }} className="mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[var(--k-t1)]">Rebalance sub-routing for node cluster AP-09</p>
                <p className="mt-0.5 text-[12px] text-[var(--k-t3)]">Reduce jitter by 4.2% across 124 worker instances.</p>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] flex items-start gap-3">
              <IconAutoAwesome size={16} style={{ color: 'var(--k-cyan)' }} className="mt-0.5" />
              <div>
                <p className="text-[13px] font-semibold text-[var(--k-t1)]">Workflow automated</p>
                <p className="mt-0.5 text-[12px] text-[var(--k-t3)]">Auto-scaled memory allocation across all zones.</p>
              </div>
            </div>
          </div>
          <form
            className="relative"
            onSubmit={(e) => {
              e.preventDefault();
              const prompt = fluxPrompt.trim();
              if (!prompt) return;
              setFluxPrompt('');
              void askFlux(prompt);
              navigate('flux');
            }}
          >
            <input
              type="text"
              value={fluxPrompt}
              onChange={(e) => setFluxPrompt(e.target.value)}
              placeholder="Prompt Flux AI command…"
              className="w-full bg-[var(--k-inset)] text-[var(--k-t1)] pl-4 pr-12 py-3 rounded-xl text-[13.5px] outline-none focus:ring-1 focus:ring-[var(--k-cyan)] border border-[var(--k-line)]"
              aria-label="Prompt Flux AI command"
            />
            <button
              type="submit"
              disabled={!fluxPrompt.trim()}
              aria-label="Send command to Flux"
              className="k-btn-primary absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg transition-all disabled:opacity-40"
            >
              <IconArrowUpward size={14} />
            </button>
          </form>
        </Panel>

        <Panel className="lg:col-span-8">
          <SectionHead
            title="Live data matrices"
            subtitle="Recent cluster deployments & active telemetry states"
            action={
              <button
                type="button"
                onClick={() => setShowAllMatrices((prev) => !prev)}
                className="text-[var(--k-cyan)] text-[12px] font-semibold tracking-[-0.008em] hover:underline flex items-center gap-1"
              >
                {showAllMatrices ? 'Collapse matrices' : 'View all matrices'}
                <IconArrowForward size={12} />
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="k-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--k-t3)] border-b border-[var(--k-line)]">
                  <th className="py-3 px-5">NODE ID</th>
                  <th className="py-3 px-5">CLUSTER</th>
                  <th className="py-3 px-5">STATUS</th>
                  <th className="py-3 px-5 text-right">TELEMETRY</th>
                  <th className="py-3 px-5 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--k-line)] text-[12.5px] k-mono">
                {visibleNodes.map((node) => {
                  const statusConfig = STATUS_CHIPS[node.status];
                  return (
                    <tr key={node.id} className="hover:bg-[var(--k-raised)] transition-colors">
                      <td className="py-4 px-5 font-semibold text-[var(--k-t1)]">{node.id}</td>
                      <td className="py-4 px-5 text-[var(--k-t2)]">{node.cluster}</td>
                      <td className="py-4 px-5">
                        <Chip tone={statusConfig.tone} dot>{statusConfig.label}</Chip>
                      </td>
                      <td className="py-4 px-5 text-right text-[var(--k-t2)]">{node.telemetry}</td>
                      <td className="py-4 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => notify(`${node.id} (${node.cluster}) · ${node.status} · ${node.telemetry}`, 'info')}
                          className="p-1.5 rounded hover:bg-[var(--k-raised)] text-[var(--k-t3)] hover:text-[var(--k-t1)]"
                          aria-label={`Inspect ${node.cluster}`}
                        >
                          <IconMoreVert size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between mt-6 pt-4 border-t border-[var(--k-line)] text-[11px] text-[var(--k-t3)] k-mono">
            <span>Showing {visibleNodes.length} of {NODE_DATA.length} active clusters</span>
            {!showAllMatrices ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-3 py-1.5 bg-[var(--k-inset)] text-[var(--k-t2)] rounded-lg hover:bg-[var(--k-raised)] transition-colors disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-3 py-1.5 bg-[var(--k-inset)] text-[var(--k-t2)] rounded-lg hover:bg-[var(--k-raised)] transition-colors disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            ) : null}
          </div>
        </Panel>
      </div>

      {/* Additive Executive BI, Multi-Scenario Forecasting & AI Intelligence Suite */}
      <ExecutiveBiSuite
        workspaceSnapshot={snapshot}
        onNavigate={(target) => {
          if (target === 'money') navigate('money');
          else navigate('flux');
        }}
        notify={notify}
      />
    </div>
  );
};

export default DashboardScreen;