import React, { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type { FluxCommandState, PlanningHorizon } from '../../../lib/flux-command-types';
import { cascadeBusinessPlans, formatInrCompact } from '../../../lib/flux-command-engine';

export interface PlanningCascadePanelProps {
  state: FluxCommandState;
  onApplyCascadeTargets: (input: {
    annualRevenueInr: number;
    monthlyRevenueInr: number;
    pipelineCoverageMultiple: number;
    avgDealSizeInr: number;
  }) => void;
  onToggleWeeklyChecklist: (checkId: string) => void;
  onToggleDailyAction: (actionId: string) => void;
  onUpdateReflection: (promptId: string, answer: string) => void;
  onToggleMonthlyMilestone: (week: number) => void;
}

const HORIZONS: Array<{ id: PlanningHorizon; label: string }> = [
  { id: 'annual', label: 'Annual' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'daily', label: 'Daily' },
];

export const PlanningCascadePanel: React.FC<PlanningCascadePanelProps> = ({
  state,
  onApplyCascadeTargets,
  onToggleWeeklyChecklist,
  onToggleDailyAction,
  onUpdateReflection,
  onToggleMonthlyMilestone,
}) => {
  const [horizon, setHorizon] = useState<PlanningHorizon>('monthly');
  const [annualDraft, setAnnualDraft] = useState<number>(state.annualPlan.revenueTargetInr);
  const [monthlyDraft, setMonthlyDraft] = useState<number>(state.monthlyPlan.revenueTargetInr);
  const [coverageDraft, setCoverageDraft] = useState<number>(state.monthlyPlan.pipelineCoverageMultiple);
  const [dealSizeDraft, setDealSizeDraft] = useState<number>(state.monthlyPlan.avgDealSizeInr);

  const preview = useMemo(
    () =>
      cascadeBusinessPlans({
        annualRevenueInr: annualDraft,
        monthlyRevenueInr: monthlyDraft,
        pipelineCoverageMultiple: coverageDraft,
        avgDealSizeInr: dealSizeDraft,
        outreachToReplyRate: state.monthlyPlan.outreachToReplyRate,
        replyToMeetingRate: state.monthlyPlan.replyToMeetingRate,
        meetingToProposalRate: state.monthlyPlan.meetingToProposalRate,
        proposalToWinRate: state.monthlyPlan.proposalToWinRate,
      }),
    [
      annualDraft,
      monthlyDraft,
      coverageDraft,
      dealSizeDraft,
      state.monthlyPlan.outreachToReplyRate,
      state.monthlyPlan.replyToMeetingRate,
      state.monthlyPlan.meetingToProposalRate,
      state.monthlyPlan.proposalToWinRate,
    ],
  );

  const handleCascadeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApplyCascadeTargets({
      annualRevenueInr: annualDraft,
      monthlyRevenueInr: monthlyDraft,
      pipelineCoverageMultiple: coverageDraft,
      avgDealSizeInr: dealSizeDraft,
    });
  };

  return (
    <div className="space-y-4">
      {/* Horizon Switcher + Live Cascade Strip */}
      <Panel className="p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--k-cyan)] font-medium">
              <Layers className="w-3.5 h-3.5" />
              <span>Connected 5-Level Planning Engine</span>
            </div>
            <p className="text-[12.5px] text-[var(--k-t2)] mt-0.5">
              Changes at annual or monthly level automatically cascade into weekly sales targets and daily outreach quotas.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HORIZONS.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => setHorizon(h.id)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  horizon === h.id
                    ? 'bg-[var(--k-cyan)]/15 border-[var(--k-cyan)]/50 text-[var(--k-t1)]'
                    : 'bg-[var(--k-inset)] border-[var(--k-line)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
                }`}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Target Cascade Calculator */}
        <form
          onSubmit={handleCascadeSubmit}
          className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--k-t3)]">Annual Revenue Target (INR)</span>
              <input
                type="number"
                step={500000}
                min={1000000}
                value={annualDraft}
                onChange={(e) => {
                  const next = Number(e.target.value) || 0;
                  setAnnualDraft(next);
                  setMonthlyDraft(Math.round(next / 12));
                }}
                className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums focus:outline-none focus:border-[var(--k-cyan)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--k-t3)]">Monthly Revenue Target (INR)</span>
              <input
                type="number"
                step={100000}
                min={100000}
                value={monthlyDraft}
                onChange={(e) => setMonthlyDraft(Number(e.target.value) || 0)}
                className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums focus:outline-none focus:border-[var(--k-cyan)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--k-t3)]">Average Deal Size (INR)</span>
              <input
                type="number"
                step={100000}
                min={100000}
                value={dealSizeDraft}
                onChange={(e) => setDealSizeDraft(Number(e.target.value) || 0)}
                className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums focus:outline-none focus:border-[var(--k-cyan)]"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-[var(--k-t3)]">Pipeline Coverage Multiple</span>
              <input
                type="number"
                step={0.5}
                min={1.5}
                max={6}
                value={coverageDraft}
                onChange={(e) => setCoverageDraft(Number(e.target.value) || 3)}
                className="w-full rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] k-num tabular-nums focus:outline-none focus:border-[var(--k-cyan)]"
              />
            </label>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-[var(--k-line)]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[var(--k-t2)] k-num tabular-nums">
              <span className="flex items-center gap-1 text-[var(--k-t1)] font-medium">
                <ArrowDownRight className="w-3.5 h-3.5 text-[var(--k-cyan)]" />
                Cascaded output:
              </span>
              <span>Quarterly {formatInrCompact(preview.quarterlyRevenueInr)}</span>
              <span>· Weekly target {formatInrCompact(preview.weeklySalesTargetInr)}</span>
              <span>· {preview.weeklyMeetingsNeeded} meetings/wk</span>
              <span>· {preview.weeklyOutreachNeeded} touches/wk ({preview.dailyOutreachQuota}/day)</span>
            </div>
            <Button type="submit" variant="primary" size="sm" className="whitespace-nowrap shrink-0">
              <RefreshCw className="w-3.5 h-3.5" />
              Cascade Targets Downward
            </Button>
          </div>
        </form>
      </Panel>

      {/* Level A: Annual Plan */}
      {horizon === 'annual' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Panel className="lg:col-span-7 p-4 space-y-3">
            <SectionHead
              title={`${state.annualPlan.year} Annual Business Plan`}
              subtitle={`Target ${formatInrCompact(state.annualPlan.revenueTargetInr)}`}
            />
            <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Vision</div>
                <p className="text-[13px] text-[var(--k-t1)] mt-0.5">{state.annualPlan.vision}</p>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Market Positioning</div>
                <p className="text-[12.5px] text-[var(--k-t2)] mt-0.5">{state.annualPlan.positioning}</p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Annual Key Results</div>
              {state.annualPlan.keyResults.map((kr) => (
                <div key={kr.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[12.5px]">
                    <span className="text-[var(--k-t1)]">{kr.label}</span>
                    <span className="text-[var(--k-t2)] k-num tabular-nums">
                      {kr.target} · {kr.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--k-inset)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--k-cyan)]"
                      style={{ width: `${Math.min(100, kr.progress)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="lg:col-span-5 p-4 space-y-3">
            <SectionHead title="Markets, Core Offers & Growth Bets" />
            <div className="space-y-2.5 text-[12.5px]">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Key Markets</div>
                <ul className="space-y-1 text-[var(--k-t1)]">
                  {state.annualPlan.keyMarkets.map((m, i) => (
                    <li key={i}>· {m}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Core Offers</div>
                <ul className="space-y-1 text-[var(--k-t2)]">
                  {state.annualPlan.coreOffers.map((o, i) => (
                    <li key={i}>· {o}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Major Growth Bets</div>
                <ul className="space-y-1 text-[var(--k-t2)]">
                  {state.annualPlan.growthBets.map((g, i) => (
                    <li key={i}>· {g}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-amber)] mb-1">
                  Risks & Dependencies
                </div>
                <ul className="space-y-1 text-[var(--k-t2)]">
                  {state.annualPlan.risksAndDependencies.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* Level B: Quarterly Plan */}
      {horizon === 'quarterly' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Panel className="lg:col-span-7 p-4 space-y-3">
            <SectionHead
              title={`${state.quarterlyPlan.quarterLabel} Business Plan`}
              subtitle={`Revenue ${formatInrCompact(state.quarterlyPlan.revenueTargetInr)} · Pipeline ${formatInrCompact(state.quarterlyPlan.pipelineTargetInr)}`}
            />
            <p className="text-[13px] text-[var(--k-t1)] rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3">
              {state.quarterlyPlan.objective}
            </p>
            <div className="space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Key Initiatives</div>
              {state.quarterlyPlan.keyInitiatives.map((init) => (
                <div
                  key={init.id}
                  className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-[12.5px]">
                    <span className="font-medium text-[var(--k-t1)]">{init.title}</span>
                    <span className="text-[11.5px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                      {init.owner} · {init.status.replace('_', ' ')} · {init.progress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--k-panel-solid)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, init.progress)}%`,
                        backgroundColor: init.status === 'at_risk' ? 'var(--k-amber)' : 'var(--k-cyan)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="lg:col-span-5 p-4 space-y-3">
            <SectionHead title="Priority Segments, Capacity & Review Cycle" />
            <div className="space-y-3 text-[12.5px]">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Priority Segments</div>
                <ul className="space-y-1 text-[var(--k-t1)]">
                  {state.quarterlyPlan.prioritySegments.map((s, i) => (
                    <li key={i}>· {s}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">
                  Resource & Capacity Needs
                </div>
                <ul className="space-y-1 text-[var(--k-t2)]">
                  {state.quarterlyPlan.resourceNeeds.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="text-[11px] uppercase tracking-wider text-[var(--k-amber)] mb-1">
                  Risks & Assumptions
                </div>
                <ul className="space-y-1 text-[var(--k-t2)]">
                  {state.quarterlyPlan.risksAndAssumptions.map((r, i) => (
                    <li key={i}>· {r}</li>
                  ))}
                </ul>
              </div>
              <div className="pt-2 border-t border-[var(--k-line)] text-[12px] text-[var(--k-t2)]">
                <span className="text-[var(--k-t3)] uppercase text-[10.5px] tracking-wider block">
                  Review & Adjustment Cadence
                </span>
                {state.quarterlyPlan.reviewCadence}
              </div>
            </div>
          </Panel>
        </div>
      )}

      {/* Level C: Monthly Objectives & Targets */}
      {horizon === 'monthly' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Panel className="lg:col-span-7 p-4 space-y-3">
            <SectionHead
              title={`${state.monthlyPlan.monthLabel} Objectives & Milestones`}
              subtitle={state.monthlyPlan.objective}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] text-[var(--k-t3)] uppercase">Revenue</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {formatInrCompact(state.monthlyPlan.revenueActualInr)}
                </div>
                <div className="text-[11px] text-[var(--k-t3)] k-num tabular-nums">
                  Target {formatInrCompact(state.monthlyPlan.revenueTargetInr)}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] text-[var(--k-t3)] uppercase">Qualified Leads</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.monthlyPlan.leadsActual} / {state.monthlyPlan.leadsTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">New opportunities</div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] text-[var(--k-t3)] uppercase">Meetings</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.monthlyPlan.meetingsActual} / {state.monthlyPlan.meetingsTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">
                  Proposals {state.monthlyPlan.proposalsActual}/{state.monthlyPlan.proposalsTarget}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] text-[var(--k-t3)] uppercase">Deals Won</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.monthlyPlan.dealsWonActual} / {state.monthlyPlan.dealsWonTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)] k-num tabular-nums">
                  Avg {formatInrCompact(state.monthlyPlan.avgDealSizeInr)}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Required Weekly Milestones</div>
              {state.monthlyPlan.weeklyMilestones.map((m) => (
                <button
                  key={m.week}
                  type="button"
                  onClick={() => onToggleMonthlyMilestone(m.week)}
                  className="w-full text-left rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2 flex items-center justify-between gap-3 hover:border-[var(--k-cyan)]/40 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--k-cyan)] shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[var(--k-t3)] shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-medium text-[var(--k-t1)] truncate">
                        Week {m.week}: {m.title}
                      </div>
                    </div>
                  </div>
                  <div className="text-[12px] text-[var(--k-t2)] k-num tabular-nums whitespace-nowrap shrink-0">
                    {formatInrCompact(m.actualInr)} / {formatInrCompact(m.targetInr)}
                  </div>
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="lg:col-span-5 p-4 space-y-3 text-[12.5px]">
            <SectionHead title="Indicators, Campaigns & Contingencies" />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Key Accounts & Campaigns</div>
              <div className="text-[var(--k-t1)]">{state.monthlyPlan.keyAccounts.join(' · ')}</div>
              <ul className="mt-1.5 space-y-1 text-[var(--k-t2)]">
                {state.monthlyPlan.campaigns.map((c, i) => (
                  <li key={i}>· {c}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Leading Indicators</div>
              <ul className="space-y-1 text-[var(--k-t2)]">
                {state.monthlyPlan.leadingIndicators.map((l, i) => (
                  <li key={i}>· {l}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Lagging Indicators</div>
              <ul className="space-y-1 text-[var(--k-t2)]">
                {state.monthlyPlan.laggingIndicators.map((l, i) => (
                  <li key={i}>· {l}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-amber)] mb-1">
                Risks & Contingency Plans
              </div>
              <ul className="space-y-1 text-[var(--k-t2)]">
                {state.monthlyPlan.risksAndContingencies.map((r, i) => (
                  <li key={i}>· {r}</li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
      )}

      {/* Level D: Weekly Execution Plan */}
      {horizon === 'weekly' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Panel className="lg:col-span-7 p-4 space-y-3">
            <SectionHead
              title={`${state.weeklyPlan.weekLabel} Execution Plan`}
              subtitle={state.weeklyPlan.objective}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Weekly Sales</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {formatInrCompact(state.weeklyPlan.salesActualInr)}
                </div>
                <div className="text-[11px] text-[var(--k-t3)] k-num tabular-nums">
                  Target {formatInrCompact(state.weeklyPlan.salesTargetInr)}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Outreach Volume</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.weeklyPlan.outreachActual} / {state.weeklyPlan.outreachTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">Personalized touches</div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Follow-Ups</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.weeklyPlan.followUpsCompleted} / {state.weeklyPlan.followUpsTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">Scheduled threads</div>
              </div>
              <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5">
                <div className="text-[10.5px] uppercase text-[var(--k-t3)]">Meetings</div>
                <div className="text-[14px] font-semibold text-[var(--k-t1)] k-num tabular-nums mt-0.5">
                  {state.weeklyPlan.meetingsCompleted} / {state.weeklyPlan.meetingsTarget}
                </div>
                <div className="text-[11px] text-[var(--k-t3)]">Booked / conducted</div>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)]">Weekly Review Checklist</div>
              {state.weeklyPlan.reviewChecklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleWeeklyChecklist(item.id)}
                  className="w-full text-left flex items-center gap-2.5 rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2 text-[12.5px] hover:border-[var(--k-cyan)]/40 transition-colors"
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--k-cyan)] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[var(--k-t3)] shrink-0" />
                  )}
                  <span className={item.done ? 'line-through text-[var(--k-t3)]' : 'text-[var(--k-t1)]'}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel className="lg:col-span-5 p-4 space-y-3 text-[12.5px]">
            <SectionHead title="Collateral, Decisions & Success Criteria" />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Priority Accounts</div>
              <div className="text-[var(--k-t1)]">{state.weeklyPlan.priorityAccounts.join(' · ')}</div>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">
                Proposals & Collateral Needed
              </div>
              <ul className="space-y-1 text-[var(--k-t2)]">
                {state.weeklyPlan.collateralNeeded.map((c, i) => (
                  <li key={i}>· {c}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-1">Key Decisions This Week</div>
              <ul className="space-y-1 text-[var(--k-t2)]">
                {state.weeklyPlan.keyDecisions.map((d, i) => (
                  <li key={i}>· {d}</li>
                ))}
              </ul>
            </div>
            <div className="pt-2 border-t border-[var(--k-line)]">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-cyan)] mb-1">Success Criteria</div>
              <ul className="space-y-1 text-[var(--k-t1)]">
                {state.weeklyPlan.successCriteria.map((s, i) => (
                  <li key={i}>· {s}</li>
                ))}
              </ul>
            </div>
          </Panel>
        </div>
      )}

      {/* Level E: Daily Operating Plan */}
      {horizon === 'daily' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Panel className="lg:col-span-7 p-4 space-y-3">
            <SectionHead
              title={`Daily Operating Plan · ${state.dailyPlan.dateLabel}`}
              subtitle="Time-blocked actions linked directly to weekly sales targets"
            />
            <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3">
              <div className="text-[11px] uppercase tracking-wider text-[var(--k-cyan)] mb-1.5">
                Top 3 Non-Negotiable Priorities
              </div>
              <ol className="space-y-1 text-[12.5px] text-[var(--k-t1)]">
                {state.dailyPlan.topThreePriorities.map((p, i) => (
                  <li key={i} className="k-num tabular-nums">
                    {i + 1}. {p}
                  </li>
                ))}
              </ol>
            </div>

            <div className="divide-y divide-[var(--k-line)]">
              {state.dailyPlan.actions.map((act) => (
                <div key={act.id} className="py-2.5 flex items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleDailyAction(act.id)}
                    className="mt-0.5 text-[var(--k-t3)] hover:text-[var(--k-cyan)] shrink-0"
                  >
                    {act.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--k-cyan)]" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[13px] font-medium ${
                          act.completed ? 'line-through text-[var(--k-t3)]' : 'text-[var(--k-t1)]'
                        }`}
                      >
                        {act.title}
                      </span>
                      <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                        {act.timeBlock}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--k-t2)] mt-0.5">{act.expectedOutcome}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <div className="lg:col-span-5 space-y-4">
            <Panel className="p-4 space-y-3">
              <SectionHead
                title="Meeting Prep Briefs"
                subtitle={`${state.dailyPlan.meetingsToPrepare.length} meeting(s) prepared`}
              />
              {state.dailyPlan.meetingsToPrepare.map((brief) => (
                <div
                  key={brief.id}
                  className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2 text-[12px]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--k-t1)]">
                      {brief.companyName} · {brief.contactName}
                    </span>
                    <span className="text-[11px] text-[var(--k-cyan)] flex items-center gap-1 whitespace-nowrap shrink-0">
                      <CalendarDays className="w-3 h-3" />
                      {brief.timeLabel}
                    </span>
                  </div>
                  <p className="text-[var(--k-t2)]">{brief.objective}</p>
                  <div>
                    <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Key Questions</div>
                    <ul className="mt-0.5 space-y-0.5 text-[var(--k-t1)]">
                      {brief.keyQuestions.map((q, idx) => (
                        <li key={idx}>· {q}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)]">Proof Points Ready</div>
                    <ul className="mt-0.5 space-y-0.5 text-[var(--k-t2)]">
                      {brief.proofPoints.map((pt, idx) => (
                        <li key={idx}>· {pt}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ))}
            </Panel>

            <Panel className="p-4 space-y-3">
              <SectionHead title="End-of-Day Reflection" subtitle="Feeds directly into tomorrow’s adjusted priorities" />
              <div className="space-y-2.5">
                {state.dailyPlan.reflectionPrompts.map((ref) => (
                  <label key={ref.id} className="block space-y-1">
                    <span className="text-[12px] font-medium text-[var(--k-t1)]">{ref.prompt}</span>
                    <textarea
                      rows={2}
                      value={ref.answer}
                      onChange={(e) => onUpdateReflection(ref.id, e.target.value)}
                      placeholder="Record concise takeaway..."
                      className="w-full rounded-md bg-[var(--k-inset)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                    />
                  </label>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
};
