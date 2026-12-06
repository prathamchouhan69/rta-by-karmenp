import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Plus,
  Sliders,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type { DealStage, FluxCommandState, SalesDeal } from '../../../lib/flux-command-types';
import {
  computePipelineGapAndRecovery,
  formatInrCompact,
  runSalesScenario,
  type SalesScenarioInput,
} from '../../../lib/flux-command-engine';

export interface SalesPlannerPanelProps {
  state: FluxCommandState;
  onUpdateDealStage: (dealId: string, stage: DealStage, lossReason?: string) => void;
  onAddDeal: (input: {
    accountId: string;
    companyName: string;
    title: string;
    segment: string;
    valueInr: number;
    stage: DealStage;
    nextStep: string;
  }) => void;
  onApplyRecoveryPlan: () => void;
}

const STAGE_ORDER: DealStage[] = ['discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];

export const SalesPlannerPanel: React.FC<SalesPlannerPanelProps> = ({
  state,
  onUpdateDealStage,
  onAddDeal,
  onApplyRecoveryPlan,
}) => {
  const [scenario, setScenario] = useState<SalesScenarioInput>({
    outreachDeltaPct: 0,
    highIntentFocus: false,
    missedMonthShortfallPct: 0,
    avgDealSizeDeltaPct: 0,
  });

  const [showAddDeal, setShowAddDeal] = useState(false);
  const [dealAccountId, setDealAccountId] = useState(state.accounts[0]?.id ?? '');
  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('3200000');
  const [dealNextStep, setDealNextStep] = useState('');

  const [losingDealId, setLosingDealId] = useState<string | null>(null);
  const [lossReasonText, setLossReasonText] = useState('');

  const gap = useMemo(
    () => computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals),
    [state.monthlyPlan, state.weeklyPlan, state.deals],
  );

  const simResult = useMemo(
    () => runSalesScenario(state.monthlyPlan, state.weeklyPlan, state.deals, scenario),
    [state.monthlyPlan, state.weeklyPlan, state.deals, scenario],
  );

  const stageSummary = useMemo(() => {
    return STAGE_ORDER.map((stage) => {
      const items = state.deals.filter((d) => d.stage === stage);
      return {
        stage,
        count: items.length,
        totalInr: items.reduce((s, d) => s + d.valueInr, 0),
      };
    });
  }, [state.deals]);

  const handleAddDeal = (e: React.FormEvent) => {
    e.preventDefault();
    const acct = state.accounts.find((a) => a.id === dealAccountId) ?? state.accounts[0];
    if (!acct || !dealTitle.trim()) return;
    onAddDeal({
      accountId: acct.id,
      companyName: acct.companyName,
      title: dealTitle.trim(),
      segment: acct.segment,
      valueInr: Math.max(100000, Number(dealValue) || 1500000),
      stage: 'qualified',
      nextStep: dealNextStep.trim() || 'Schedule commercial discovery & share landed-cost sheet',
    });
    setDealTitle('');
    setDealNextStep('');
    setShowAddDeal(false);
  };

  const confirmLoss = (deal: SalesDeal) => {
    onUpdateDealStage(
      deal.id,
      'lost',
      lossReasonText.trim() || 'Commercial variance / incumbent preference',
    );
    setLosingDealId(null);
    setLossReasonText('');
  };

  return (
    <div className="space-y-4">
      {/* Dynamic Missed-Target & Pipeline Gap Recovery Strip */}
      <Panel className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider font-medium">
              <AlertTriangle
                className="w-3.5 h-3.5"
                style={{ color: gap.status === 'on_track' ? 'var(--k-cyan)' : 'var(--k-amber)' }}
              />
              <span style={{ color: gap.status === 'on_track' ? 'var(--k-cyan)' : 'var(--k-amber)' }}>
                Dynamic Target Recalculation · {gap.status.replace('_', ' ')}
              </span>
            </div>
            <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
              Monthly gap {formatInrCompact(gap.monthlyRevenueGapInr)} · Revised weekly pace{' '}
              {formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}/week ({gap.remainingWeeks} wk remaining)
            </div>
            <ul className="text-[12px] text-[var(--k-t2)] space-y-0.5 pt-0.5">
              {gap.recoveryActions.map((act, idx) => (
                <li key={idx}>· {act}</li>
              ))}
            </ul>
          </div>
          <Button
            variant="primary"
            size="sm"
            className="whitespace-nowrap shrink-0 self-start lg:self-center"
            onClick={onApplyRecoveryPlan}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Apply Recovery Plan
          </Button>
        </div>

        {/* Stage Summary Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-2 border-t border-[var(--k-line)]">
          {stageSummary.map((st) => (
            <div
              key={st.stage}
              className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2"
            >
              <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">
                {st.stage}
              </div>
              <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                {formatInrCompact(st.totalInr)}
              </div>
              <div className="text-[11px] text-[var(--k-t3)] k-num tabular-nums">
                {st.count} deal{st.count === 1 ? '' : 's'}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {/* Main 2-Column Sales Layout: Deal Pipeline + Scenario Simulator */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Interactive Deal Pipeline */}
        <Panel className="xl:col-span-7 p-4 space-y-3">
          <SectionHead
            title="Deal Stage Pipeline & Conversion Control"
            subtitle="Advance deals, record wins, or log structured loss reasons for adaptive learning"
            action={
              <Button
                variant="default"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => setShowAddDeal((p) => !p)}
              >
                <Plus className="w-3.5 h-3.5" />
                Add Deal
              </Button>
            }
          />

          {showAddDeal && (
            <form
              onSubmit={handleAddDeal}
              className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={dealAccountId}
                  onChange={(e) => setDealAccountId(e.target.value)}
                  className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
                >
                  {state.accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.companyName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={dealTitle}
                  onChange={(e) => setDealTitle(e.target.value)}
                  placeholder="Opportunity title"
                  required
                  className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)]"
                />
                <input
                  type="number"
                  min={100000}
                  step={100000}
                  value={dealValue}
                  onChange={(e) => setDealValue(e.target.value)}
                  placeholder="Value (INR)"
                  className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={dealNextStep}
                  onChange={(e) => setDealNextStep(e.target.value)}
                  placeholder="Concrete next step"
                  className="flex-1 rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)]"
                />
                <div className="flex gap-2 justify-end">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddDeal(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Create Deal
                  </Button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-2.5">
            {state.deals.map((deal) => {
              const nextStageMap: Partial<Record<DealStage, DealStage>> = {
                discovery: 'qualified',
                qualified: 'proposal',
                proposal: 'negotiation',
                negotiation: 'won',
              };
              const nextStage = nextStageMap[deal.stage];

              return (
                <div
                  key={deal.id}
                  className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[var(--k-t1)]">
                        {deal.companyName} <span className="font-normal text-[var(--k-t3)]">· {deal.title}</span>
                      </div>
                      <div className="text-[11.5px] text-[var(--k-t3)] k-num tabular-nums">
                        Stage: <span className="capitalize text-[var(--k-t1)]">{deal.stage}</span> · {deal.probability}% prob · Close {deal.expectedCloseDate} · {deal.momentum.replace('_', ' ')}
                      </div>
                    </div>
                    <div className="text-[15px] font-semibold text-[var(--k-t1)] k-num tabular-nums whitespace-nowrap shrink-0">
                      {formatInrCompact(deal.valueInr)}
                    </div>
                  </div>

                  <div className="text-[12px] text-[var(--k-t2)]">
                    Next step: <span className="text-[var(--k-t1)]">{deal.nextStep}</span>
                    {deal.riskFlag && (
                      <span className="text-[var(--k-amber)]"> · Risk: {deal.riskFlag}</span>
                    )}
                    {deal.lossReason && (
                      <span className="text-[var(--k-rose)]"> · Loss reason: {deal.lossReason}</span>
                    )}
                  </div>

                  {deal.stage !== 'won' && deal.stage !== 'lost' && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {nextStage && (
                        <Button
                          variant="default"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          onClick={() => onUpdateDealStage(deal.id, nextStage)}
                        >
                          {nextStage === 'won' ? (
                            <>
                              <Trophy className="w-3.5 h-3.5 text-[var(--k-cyan)]" />
                              Mark Won
                            </>
                          ) : (
                            <>
                              Advance to {nextStage}
                              <ArrowRight className="w-3.5 h-3.5" />
                            </>
                          )}
                        </Button>
                      )}
                      {losingDealId === deal.id ? (
                        <div className="flex flex-wrap items-center gap-1.5 flex-1">
                          <input
                            type="text"
                            value={lossReasonText}
                            onChange={(e) => setLossReasonText(e.target.value)}
                            placeholder="Loss reason (price, credit terms, timing...)"
                            className="flex-1 min-w-[160px] rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2 py-1 text-[12px] text-[var(--k-t1)]"
                          />
                          <Button variant="default" className="!border-[var(--k-rose)]/50 !text-[var(--k-rose)]" size="sm" onClick={() => confirmLoss(deal)}>
                            Confirm Lost
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setLosingDealId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="whitespace-nowrap shrink-0"
                          onClick={() => setLosingDealId(deal.id)}
                        >
                          Mark Lost
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Panel>

        {/* Right Column: Interactive Scenario Simulator + Channel/Segment Performance */}
        <div className="xl:col-span-5 space-y-4">
          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Sales Scenario & What-If Simulator"
              subtitle="Model outreach increases, high-intent focus, or missed-month recovery"
            />

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setScenario({
                    outreachDeltaPct: 20,
                    highIntentFocus: false,
                    missedMonthShortfallPct: 0,
                    avgDealSizeDeltaPct: 0,
                  })
                }
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[var(--k-inset)] border border-[var(--k-line)] text-[var(--k-t1)] hover:border-[var(--k-cyan)]/50 whitespace-nowrap shrink-0"
              >
                +20% Outreach
              </button>
              <button
                type="button"
                onClick={() =>
                  setScenario({
                    outreachDeltaPct: 0,
                    highIntentFocus: true,
                    missedMonthShortfallPct: 0,
                    avgDealSizeDeltaPct: 10,
                  })
                }
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[var(--k-inset)] border border-[var(--k-line)] text-[var(--k-t1)] hover:border-[var(--k-cyan)]/50 whitespace-nowrap shrink-0"
              >
                High-Intent Focus Only
              </button>
              <button
                type="button"
                onClick={() =>
                  setScenario({
                    outreachDeltaPct: 25,
                    highIntentFocus: true,
                    missedMonthShortfallPct: 25,
                    avgDealSizeDeltaPct: 0,
                  })
                }
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[var(--k-inset)] border border-[var(--k-line)] text-[var(--k-t1)] hover:border-[var(--k-amber)]/50 whitespace-nowrap shrink-0"
              >
                Missed Target -25% Recovery
              </button>
            </div>

            <div className="space-y-3 pt-1 text-[12px]">
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--k-t2)] flex items-center gap-1">
                    <Sliders className="w-3.5 h-3.5 text-[var(--k-cyan)]" />
                    Outreach Volume Change
                  </span>
                  <span className="font-semibold text-[var(--k-t1)] k-num tabular-nums">
                    {scenario.outreachDeltaPct >= 0 ? `+${scenario.outreachDeltaPct}%` : `${scenario.outreachDeltaPct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-30}
                  max={60}
                  step={5}
                  value={scenario.outreachDeltaPct}
                  onChange={(e) => setScenario((s) => ({ ...s, outreachDeltaPct: Number(e.target.value) }))}
                  className="w-full accent-[var(--k-cyan)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--k-t2)]">Avg Deal Size Adjustment</span>
                  <span className="font-semibold text-[var(--k-t1)] k-num tabular-nums">
                    {scenario.avgDealSizeDeltaPct >= 0
                      ? `+${scenario.avgDealSizeDeltaPct}%`
                      : `${scenario.avgDealSizeDeltaPct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={30}
                  step={5}
                  value={scenario.avgDealSizeDeltaPct}
                  onChange={(e) => setScenario((s) => ({ ...s, avgDealSizeDeltaPct: Number(e.target.value) }))}
                  className="w-full accent-[var(--k-cyan)]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-[var(--k-t2)]">Stress Test: Monthly Shortfall Shock</span>
                  <span className="font-semibold text-[var(--k-t1)] k-num tabular-nums">
                    -{scenario.missedMonthShortfallPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={5}
                  value={scenario.missedMonthShortfallPct}
                  onChange={(e) => setScenario((s) => ({ ...s, missedMonthShortfallPct: Number(e.target.value) }))}
                  className="w-full accent-[var(--k-amber)]"
                />
              </label>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={scenario.highIntentFocus}
                  onChange={(e) => setScenario((s) => ({ ...s, highIntentFocus: e.target.checked }))}
                  className="rounded accent-[var(--k-cyan)]"
                />
                <span className="text-[var(--k-t1)]">
                  Focus strictly on high-intent accounts (+8% reply, +6% close conversion)
                </span>
              </label>
            </div>

            {/* Simulation Results */}
            <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Proj. Revenue</div>
                  <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
                    {formatInrCompact(simResult.projectedRevenueInr)}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Meetings / Mo</div>
                  <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
                    {simResult.projectedMeetingsPerMonth}
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Daily Touches</div>
                  <div className="text-[14px] font-semibold text-[var(--k-cyan)] k-num tabular-nums">
                    {simResult.requiredDailyTouchesToCloseGap > 0
                      ? `+${simResult.requiredDailyTouchesToCloseGap}/day`
                      : 'On pace'}
                  </div>
                </div>
              </div>
              <p className="text-[12px] text-[var(--k-t2)] leading-snug pt-1 border-t border-[var(--k-line)]">
                {simResult.fastestRecoverySummary}
              </p>
            </div>
          </Panel>

          {/* Channel & Segment Analytics */}
          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Channel & Segment Conversion"
              subtitle="Real response and meeting rates driving adaptive prioritization"
            />
            <div className="space-y-2">
              {state.funnel.channelPerformance.map((ch) => {
                const replyRate = ch.sent > 0 ? Math.round((ch.replies / ch.sent) * 100) : 0;
                return (
                  <div key={ch.channel} className="space-y-1 text-[12px]">
                    <div className="flex items-center justify-between">
                      <span className="text-[var(--k-t1)] font-medium">{ch.channel}</span>
                      <span className="text-[var(--k-t2)] k-num tabular-nums">
                        {ch.replies}/{ch.sent} replies ({replyRate}%) · {ch.meetings} mtgs
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--k-inset)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--k-cyan)]"
                        style={{ width: `${Math.min(100, replyRate * 1.4)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[var(--k-line)] space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Segment Performance</span>
              </div>
              {state.funnel.segmentPerformance.map((seg) => (
                <div key={seg.segment} className="flex items-center justify-between text-[12px] gap-2">
                  <span className="text-[var(--k-t1)] truncate">{seg.segment}</span>
                  <span className="text-[var(--k-t2)] k-num tabular-nums whitespace-nowrap shrink-0">
                    {formatInrCompact(seg.pipelineInr)} · {seg.replyRatePct}% reply · {seg.winRatePct}% win
                  </span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};
