import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Compass,
  Plus,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Button, Panel, SectionHead } from '../../ui';
import type { DailyActionItem, FluxCommandState } from '../../../lib/flux-command-types';
import {
  computeCommandScores,
  computePipelineGapAndRecovery,
  formatInrCompact,
  summarizeResearchEpistemics,
} from '../../../lib/flux-command-engine';

export interface CommandOverviewPanelProps {
  state: FluxCommandState;
  onToggleDailyAction: (actionId: string) => void;
  onAddDailyAction: (input: {
    title: string;
    whyItMatters: string;
    expectedOutcome: string;
    timeBlock: string;
    category: DailyActionItem['category'];
  }) => void;
  onNavigateTab: (tab: 'plans' | 'sales' | 'research' | 'outreach' | 'reviews', contextAccountId?: string) => void;
  onAcceptRecommendation: (recId: string) => void;
  onActionSignal: (signalId: string, mode: 'outreach' | 'boost' | 'task') => void;
}

export const CommandOverviewPanel: React.FC<CommandOverviewPanelProps> = ({
  state,
  onToggleDailyAction,
  onAddDailyAction,
  onNavigateTab,
  onAcceptRecommendation,
  onActionSignal,
}) => {
  const [showAddAction, setShowAddAction] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newWhy, setNewWhy] = useState('');
  const [newOutcome, setNewOutcome] = useState('');
  const [newBlock, setNewBlock] = useState('16:00–16:45');
  const [newCategory, setNewCategory] = useState<DailyActionItem['category']>('outreach');

  const scores = useMemo(() => computeCommandScores(state), [state]);
  const gap = useMemo(
    () => computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals),
    [state.monthlyPlan, state.weeklyPlan, state.deals],
  );

  const nextAction = useMemo(
    () => state.dailyPlan.actions.find((a) => !a.completed) ?? state.dailyPlan.actions[0] ?? null,
    [state.dailyPlan.actions],
  );

  const completedToday = state.dailyPlan.actions.filter((a) => a.completed).length;
  const totalToday = state.dailyPlan.actions.length;

  const monthlyPct = Math.min(
    100,
    Math.round((state.monthlyPlan.revenueActualInr / Math.max(1, state.monthlyPlan.revenueTargetInr)) * 100),
  );
  const weeklyPct = Math.min(
    100,
    Math.round((state.weeklyPlan.salesActualInr / Math.max(1, state.weeklyPlan.salesTargetInr)) * 100),
  );

  const activeDeals = useMemo(
    () =>
      state.deals
        .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
        .sort((a, b) => b.valueInr - a.valueInr),
    [state.deals],
  );

  const priorityAccounts = useMemo(
    () => [...state.accounts].sort((a, b) => b.accountScore - a.accountScore).slice(0, 5),
    [state.accounts],
  );

  const pendingRecs = useMemo(
    () => state.recommendations.filter((r) => r.status === 'pending').slice(0, 3),
    [state.recommendations],
  );

  const liveSignals = useMemo(
    () => state.signals.filter((s) => s.status === 'new').slice(0, 3),
    [state.signals],
  );

  const upcomingFollowUps = useMemo(
    () =>
      state.sequences
        .filter((s) => s.status !== 'paused' && s.status !== 'replied')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
        .slice(0, 4),
    [state.sequences],
  );

  const handleCreateAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onAddDailyAction({
      title: newTitle.trim(),
      whyItMatters: newWhy.trim() || 'Advances current weekly sales and execution objective.',
      expectedOutcome: newOutcome.trim() || 'Clear next commitment logged in pipeline.',
      timeBlock: newBlock.trim() || 'Today',
      category: newCategory,
    });
    setNewTitle('');
    setNewWhy('');
    setNewOutcome('');
    setShowAddAction(false);
  };

  return (
    <div className="space-y-4">
      {/* Next Best Move — Executive Action Strip */}
      <Panel className="p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium uppercase tracking-wider text-[var(--k-cyan)]">
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>Next Best Move</span>
              <span className="text-[var(--k-t3)]">·</span>
              <span className="text-[var(--k-t2)] normal-case tracking-normal">
                {state.dailyPlan.dateLabel} · {state.weeklyPlan.weekLabel}
              </span>
            </div>
            {nextAction ? (
              <>
                <h2 className="text-[17px] sm:text-[18px] font-semibold text-[var(--k-t1)] leading-snug">
                  {nextAction.title}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-[12.5px]">
                  <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2">
                    <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)] font-medium">
                      Why it matters
                    </div>
                    <p className="text-[var(--k-t1)] mt-0.5 leading-relaxed">{nextAction.whyItMatters}</p>
                  </div>
                  <div className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] px-3 py-2">
                    <div className="text-[10.5px] uppercase tracking-wider text-[var(--k-t3)] font-medium">
                      Expected outcome
                    </div>
                    <p className="text-[var(--k-t1)] mt-0.5 leading-relaxed">{nextAction.expectedOutcome}</p>
                  </div>
                </div>
              </>
            ) : (
              <p className="text-[13px] text-[var(--k-t2)]">
                All planned actions for today are complete. Review weekly targets or prepare tomorrow’s top 3 priorities.
              </p>
            )}
          </div>

          <div className="flex flex-wrap lg:flex-col gap-2 shrink-0">
            {nextAction && !nextAction.completed && (
              <Button
                variant="primary"
                size="sm"
                className="whitespace-nowrap shrink-0"
                onClick={() => onToggleDailyAction(nextAction.id)}
              >
                <Check className="w-3.5 h-3.5" />
                Mark Complete
              </Button>
            )}
            <Button
              variant="default"
              size="sm"
              className="whitespace-nowrap shrink-0"
              onClick={() => onNavigateTab('outreach', nextAction?.accountId)}
            >
              Open Outreach Studio
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </Panel>

      {/* Executive Scorecard Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <Panel className="p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
            <span>Monthly Objective Pace</span>
            <span className="k-num tabular-nums text-[var(--k-cyan)] font-semibold">{monthlyPct}%</span>
          </div>
          <div className="mt-1.5 text-[22px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
            {formatInrCompact(state.monthlyPlan.revenueActualInr)}
            <span className="text-[13px] font-normal text-[var(--k-t3)]">
              {' '}/ {formatInrCompact(state.monthlyPlan.revenueTargetInr)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--k-inset)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--k-cyan)] transition-[width]"
              style={{ width: `${monthlyPct}%` }}
            />
          </div>
          <div className="mt-2 text-[11.5px] text-[var(--k-t2)] k-num tabular-nums">
            Deals won {state.monthlyPlan.dealsWonActual}/{state.monthlyPlan.dealsWonTarget} · Meetings{' '}
            {state.monthlyPlan.meetingsActual}/{state.monthlyPlan.meetingsTarget}
          </div>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
            <span>Weekly Sales Target</span>
            <span className="k-num tabular-nums text-[var(--k-t2)] font-semibold">{weeklyPct}%</span>
          </div>
          <div className="mt-1.5 text-[22px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
            {formatInrCompact(state.weeklyPlan.salesActualInr)}
            <span className="text-[13px] font-normal text-[var(--k-t3)]">
              {' '}/ {formatInrCompact(state.weeklyPlan.salesTargetInr)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--k-inset)] overflow-hidden">
            <div
              className="h-full rounded-full transition-[width]"
              style={{
                width: `${weeklyPct}%`,
                backgroundColor: gap.weeklyVarianceInr < 0 ? 'var(--k-amber)' : 'var(--k-cyan)',
              }}
            />
          </div>
          <div className="mt-2 text-[11.5px] text-[var(--k-t2)] k-num tabular-nums">
            Outreach {state.weeklyPlan.outreachActual}/{state.weeklyPlan.outreachTarget} · Follow-ups{' '}
            {state.weeklyPlan.followUpsCompleted}/{state.weeklyPlan.followUpsTarget}
          </div>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
            <span>Active Sales Pipeline</span>
            <span className="k-num tabular-nums text-[var(--k-t2)]">{activeDeals.length} open</span>
          </div>
          <div className="mt-1.5 text-[22px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
            {formatInrCompact(gap.activePipelineInr)}
          </div>
          <div className="mt-1.5 text-[12px] text-[var(--k-t2)] k-num tabular-nums">
            Weighted {formatInrCompact(gap.weightedPipelineInr)} · Required{' '}
            {formatInrCompact(gap.requiredPipelineInr)}
          </div>
          <div className="mt-1.5 text-[11.5px] text-[var(--k-t3)]">
            {gap.pipelineGapInr > 0
              ? `Coverage gap: ${formatInrCompact(gap.pipelineGapInr)}`
              : '3.0x pipeline coverage met'}
          </div>
        </Panel>

        <Panel className="p-4">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
            <span>Operating Scores</span>
            <span className="text-[var(--k-t2)] k-num tabular-nums">
              {completedToday}/{totalToday} today
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-3">
            <div>
              <div className="text-[22px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
                {scores.weeklyExecutionScore}
                <span className="text-[12px] text-[var(--k-t3)] font-normal">/100</span>
              </div>
              <div className="text-[11px] text-[var(--k-t3)]">Weekly Execution</div>
            </div>
            <div>
              <div className="text-[22px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
                {scores.monthlyHealthScore}
                <span className="text-[12px] text-[var(--k-t3)] font-normal">/100</span>
              </div>
              <div className="text-[11px] text-[var(--k-t3)]">Monthly Health</div>
            </div>
          </div>
          <div className="mt-1.5 text-[11.5px] text-[var(--k-t2)] k-num tabular-nums">
            Reply {scores.replyRatePct}% · Meet conv {scores.meetingConversionPct}% · Win {scores.winRatePct}%
          </div>
        </Panel>
      </div>

      {/* Main 2-Column Command Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left Column: Today's Execution Queue & Active Pipeline */}
        <div className="xl:col-span-7 space-y-4">
          <Panel className="p-4">
            <SectionHead
              title="Today’s Highest-Impact Actions"
              subtitle={`${completedToday} of ${totalToday} completed · Top 3 strategic focus locked`}
              action={
                <Button
                  variant="default"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => setShowAddAction((prev) => !prev)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Action
                </Button>
              }
            />

            {showAddAction && (
              <form
                onSubmit={handleCreateAction}
                className="mb-3 rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Action title (e.g., Send BIS QA pack to Dilip Buildcon)"
                    className="sm:col-span-2 rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                    required
                  />
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as DailyActionItem['category'])}
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12.5px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                  >
                    <option value="outreach">Outreach</option>
                    <option value="followup">Follow-up</option>
                    <option value="meeting">Meeting</option>
                    <option value="proposal">Proposal</option>
                    <option value="decision">Decision</option>
                    <option value="risk">Risk Mitigation</option>
                    <option value="strategy">Strategy</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newWhy}
                    onChange={(e) => setNewWhy(e.target.value)}
                    placeholder="Why it matters"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                  />
                  <input
                    type="text"
                    value={newOutcome}
                    onChange={(e) => setNewOutcome(e.target.value)}
                    placeholder="Expected outcome"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                  />
                  <input
                    type="text"
                    value={newBlock}
                    onChange={(e) => setNewBlock(e.target.value)}
                    placeholder="Time block (e.g., 16:00–16:45)"
                    className="rounded-md bg-[var(--k-panel-solid)] border border-[var(--k-line)] px-2.5 py-1.5 text-[12px] text-[var(--k-t1)] focus:outline-none focus:border-[var(--k-cyan)]"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" onClick={() => setShowAddAction(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Save Action
                  </Button>
                </div>
              </form>
            )}

            <div className="divide-y divide-[var(--k-line)]">
              {state.dailyPlan.actions.map((action) => (
                <div
                  key={action.id}
                  className="py-2.5 flex items-start gap-3 group"
                >
                  <button
                    type="button"
                    onClick={() => onToggleDailyAction(action.id)}
                    aria-label={action.completed ? `Mark ${action.title} incomplete` : `Complete ${action.title}`}
                    className="mt-0.5 text-[var(--k-t3)] hover:text-[var(--k-cyan)] transition-colors shrink-0"
                  >
                    {action.completed ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--k-cyan)]" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-[13px] font-medium ${
                          action.completed ? 'line-through text-[var(--k-t3)]' : 'text-[var(--k-t1)]'
                        }`}
                      >
                        {action.title}
                      </span>
                      <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                        {action.timeBlock} · P{action.priority} · {action.category}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--k-t2)] mt-0.5 leading-snug">
                      {action.whyItMatters} — <span className="text-[var(--k-t1)]">{action.expectedOutcome}</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Active Deals & Pipeline Status */}
          <Panel className="p-4">
            <SectionHead
              title="Active Pipeline & Deal Status"
              subtitle={`${activeDeals.length} open opportunities · ${formatInrCompact(gap.activePipelineInr)} total`}
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => onNavigateTab('sales')}
                >
                  Open Sales Planner
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[12.5px]">
                <thead>
                  <tr className="border-b border-[var(--k-line)] text-[11px] uppercase tracking-wider text-[var(--k-t3)]">
                    <th className="py-2 pr-3 font-medium">Account & Deal</th>
                    <th className="py-2 pr-3 font-medium">Stage</th>
                    <th className="py-2 pr-3 font-medium text-right">Value</th>
                    <th className="py-2 font-medium">Next Step</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--k-line)]">
                  {activeDeals.slice(0, 5).map((deal) => (
                    <tr key={deal.id} className="hover:bg-[var(--k-inset)]/60 transition-colors">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-[var(--k-t1)]">{deal.companyName}</div>
                        <div className="text-[11.5px] text-[var(--k-t3)]">{deal.title}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className="capitalize text-[var(--k-t1)]">{deal.stage}</span>
                        <span className="text-[var(--k-t3)] k-num tabular-nums"> · {deal.probability}%</span>
                        {(deal.momentum === 'stalling' || deal.momentum === 'at_risk') && (
                          <div className="text-[11px] text-[var(--k-amber)]">
                            {deal.momentum === 'at_risk' ? 'At risk' : 'Stalling'}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-medium text-[var(--k-t1)] k-num tabular-nums whitespace-nowrap">
                        {formatInrCompact(deal.valueInr)}
                      </td>
                      <td className="py-2.5 text-[12px] text-[var(--k-t2)] max-w-[240px]">
                        {deal.nextStep}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Right Column: Priority Accounts, Adaptive Recommendations, Live Signals & Follow-ups */}
        <div className="xl:col-span-5 space-y-4">
          {/* Adaptive Recommendations */}
          <Panel className="p-4">
            <SectionHead
              title="Adaptive Next Moves"
              subtitle="Evidence-backed adjustments based on live execution"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => onNavigateTab('reviews')}
                >
                  All Reviews
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              }
            />
            {pendingRecs.length === 0 ? (
              <p className="text-[12.5px] text-[var(--k-t2)]">
                All adaptive recommendations have been reviewed and applied to your plan.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingRecs.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-[13px] font-medium text-[var(--k-t1)] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--k-cyan)] shrink-0" />
                        <span>{rec.title}</span>
                      </div>
                      <span className="text-[11px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                        {rec.confidenceScore}% conf
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--k-t2)] leading-snug">{rec.recommendation}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11.5px] text-[var(--k-t3)] truncate">{rec.expectedImpact}</span>
                      <Button
                        variant="default"
                        size="sm"
                        className="whitespace-nowrap shrink-0"
                        onClick={() => onAcceptRecommendation(rec.id)}
                      >
                        Apply Move
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          {/* Priority Target Accounts */}
          <Panel className="p-4">
            <SectionHead
              title="Priority Accounts & Intelligence"
              subtitle="Ranked by offer fit, intent, and buying-committee coverage"
              action={
                <Button
                  variant="ghost"
                  size="sm"
                  className="whitespace-nowrap shrink-0"
                  onClick={() => onNavigateTab('research')}
                >
                  Research Engine
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              }
            />
            <div className="divide-y divide-[var(--k-line)]">
              {priorityAccounts.map((acct) => {
                const ep = summarizeResearchEpistemics(acct.research);
                return (
                  <div key={acct.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[var(--k-t1)] truncate">
                        {acct.companyName}
                      </div>
                      <div className="text-[11.5px] text-[var(--k-t3)] truncate">
                        {acct.location} · {acct.segment} · {ep.verified} verified · {ep.inferred} inferred ·{' '}
                        {ep.unknown} unknown
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[12px] font-semibold text-[var(--k-t1)] k-num tabular-nums">
                        {acct.accountScore}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="whitespace-nowrap shrink-0"
                        onClick={() => onNavigateTab('research', acct.id)}
                      >
                        Brief
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* Signals, Risks & Follow-Ups */}
          <Panel className="p-4 space-y-3">
            <SectionHead
              title="Live Signals & Upcoming Follow-Ups"
              subtitle={`${liveSignals.length} unactioned triggers · ${upcomingFollowUps.length} scheduled touches`}
            />

            {liveSignals.length > 0 && (
              <div className="space-y-2">
                {liveSignals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-lg bg-[var(--k-inset)] border border-[var(--k-line)] p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[var(--k-t1)] flex items-center gap-1.5">
                        {sig.urgency === 'high' ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--k-amber)] shrink-0" />
                        ) : (
                          <TrendingUp className="w-3.5 h-3.5 text-[var(--k-cyan)] shrink-0" />
                        )}
                        {sig.companyName}
                      </span>
                      <span className="text-[11px] text-[var(--k-t3)] whitespace-nowrap shrink-0">
                        {sig.epistemicStatus} · {sig.urgency}
                      </span>
                    </div>
                    <div className="text-[12px] text-[var(--k-t2)]">{sig.title}</div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button
                        variant="default"
                        size="sm"
                        className="whitespace-nowrap shrink-0"
                        onClick={() => onActionSignal(sig.id, 'outreach')}
                      >
                        Draft Response
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="whitespace-nowrap shrink-0"
                        onClick={() => onActionSignal(sig.id, 'task')}
                      >
                        Add to Today
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-1 border-t border-[var(--k-line)]">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--k-t3)] mb-2">
                <CalendarClock className="w-3.5 h-3.5" />
                <span>Next Scheduled Touches</span>
              </div>
              <div className="space-y-1.5">
                {upcomingFollowUps.map((step) => (
                  <div key={step.id} className="flex items-center justify-between gap-2 text-[12px]">
                    <div className="min-w-0 truncate text-[var(--k-t1)]">
                      {step.contactName} <span className="text-[var(--k-t3)]">· {step.companyName}</span>
                    </div>
                    <div className="text-[11.5px] text-[var(--k-t3)] k-num tabular-nums whitespace-nowrap shrink-0">
                      {step.scheduledDate} · {step.channel}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {state.dailyPlan.risksToResolve.length > 0 && (
              <div className="pt-2 border-t border-[var(--k-line)]">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[var(--k-amber)] mb-1.5">
                  <Target className="w-3.5 h-3.5" />
                  <span>Active Risks & Blockers</span>
                </div>
                <ul className="space-y-1 text-[12px] text-[var(--k-t2)]">
                  {state.dailyPlan.risksToResolve.map((risk, idx) => (
                    <li key={idx} className="leading-snug">
                      · {risk}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
};
