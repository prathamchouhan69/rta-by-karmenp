import { createInitialFluxCommandState } from './flux-command-seed';
import type {
  AdaptiveRecommendation,
  BuyingCommitteeContact,
  BuyingRole,
  CompanyResearchBrief,
  EpistemicStatus,
  FluxCommandState,
  GeneratedOutreachPackage,
  MonthlyPlan,
  OutreachChannel,
  OutreachSequenceStep,
  OutreachTone,
  SalesDeal,
  TargetAccount,
  WeeklyPlan,
} from './flux-command-types';

export const FLUX_COMMAND_STORAGE_KEY = 'karm_flux_command_center_v1';

export const BUYING_ROLE_LABELS: Record<BuyingRole, string> = {
  economic_buyer: 'Economic Buyer',
  technical_evaluator: 'Technical Evaluator',
  operational_owner: 'Operational Owner',
  champion: 'Champion',
  influencer: 'Influencer',
  gatekeeper: 'Gatekeeper',
  end_user: 'End User',
  potential_blocker: 'Potential Blocker',
};

export const TONE_LABELS: Record<OutreachTone, { label: string; hint: string }> = {
  direct: { label: 'Direct & concise', hint: 'Short, outcome-led, zero fluff' },
  consultative: { label: 'Consultative', hint: 'Insight-driven, peer problem solving' },
  premium: { label: 'Premium & polished', hint: 'Executive poise, high-trust framing' },
  friendly: { label: 'Friendly & conversational', hint: 'Warm, approachable, natural' },
  bold: { label: 'Bold & high-conviction', hint: 'Sharp point of view, strong proof' },
  formal: { label: 'Formal & professional', hint: 'Structured, institutional tone' },
};

export function formatInrCompact(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);
  if (abs >= 1_00_00_000) {
    return `${sign}₹${(abs / 1_00_00_000).toFixed(2)} Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${(abs / 1_00_000).toFixed(2)} L`;
  }
  return `${sign}₹${Math.round(abs).toLocaleString('en-IN')}`;
}

export function sanitizeCommandUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface CascadedTargets {
  annualRevenueInr: number;
  quarterlyRevenueInr: number;
  quarterlyPipelineInr: number;
  monthlyRevenueInr: number;
  monthlyRequiredPipelineInr: number;
  monthlyDealsNeeded: number;
  monthlyProposalsNeeded: number;
  monthlyMeetingsNeeded: number;
  monthlyRepliesNeeded: number;
  monthlyOutreachNeeded: number;
  weeklySalesTargetInr: number;
  weeklyMeetingsNeeded: number;
  weeklyOutreachNeeded: number;
  dailyOutreachQuota: number;
}

export function cascadeBusinessPlans(input: {
  annualRevenueInr: number;
  monthlyRevenueInr?: number;
  pipelineCoverageMultiple: number;
  avgDealSizeInr: number;
  outreachToReplyRate: number;
  replyToMeetingRate: number;
  meetingToProposalRate: number;
  proposalToWinRate: number;
}): CascadedTargets {
  const annualRevenueInr = Math.max(1_00_000, Math.round(input.annualRevenueInr || 0));
  const quarterlyRevenueInr = Math.round(annualRevenueInr / 4);
  const monthlyRevenueInr = Math.max(
    1_00_000,
    Math.round(input.monthlyRevenueInr ?? annualRevenueInr / 12),
  );
  const coverage = Math.max(1.5, Math.min(8, input.pipelineCoverageMultiple || 3));
  const avgDeal = Math.max(1_00_000, input.avgDealSizeInr || 25_00_000);

  const rWin = Math.max(0.05, Math.min(0.95, input.proposalToWinRate || 0.35));
  const rProp = Math.max(0.05, Math.min(0.95, input.meetingToProposalRate || 0.55));
  const rMeet = Math.max(0.05, Math.min(0.95, input.replyToMeetingRate || 0.45));
  const rReply = Math.max(0.02, Math.min(0.9, input.outreachToReplyRate || 0.2));

  const monthlyDealsNeeded = Math.max(1, Math.ceil(monthlyRevenueInr / avgDeal));
  const monthlyProposalsNeeded = Math.max(monthlyDealsNeeded, Math.ceil(monthlyDealsNeeded / rWin));
  const monthlyMeetingsNeeded = Math.max(monthlyProposalsNeeded, Math.ceil(monthlyProposalsNeeded / rProp));
  const monthlyRepliesNeeded = Math.max(monthlyMeetingsNeeded, Math.ceil(monthlyMeetingsNeeded / rMeet));
  const monthlyOutreachNeeded = Math.max(monthlyRepliesNeeded, Math.ceil(monthlyRepliesNeeded / rReply));

  const weeklySalesTargetInr = Math.round(monthlyRevenueInr / 4);
  const weeklyMeetingsNeeded = Math.max(1, Math.ceil(monthlyMeetingsNeeded / 4));
  const weeklyOutreachNeeded = Math.max(4, Math.ceil(monthlyOutreachNeeded / 4));
  const dailyOutreachQuota = Math.max(1, Math.ceil(weeklyOutreachNeeded / 5));

  return {
    annualRevenueInr,
    quarterlyRevenueInr,
    quarterlyPipelineInr: Math.round(quarterlyRevenueInr * coverage),
    monthlyRevenueInr,
    monthlyRequiredPipelineInr: Math.round(monthlyRevenueInr * coverage),
    monthlyDealsNeeded,
    monthlyProposalsNeeded,
    monthlyMeetingsNeeded,
    monthlyRepliesNeeded,
    monthlyOutreachNeeded,
    weeklySalesTargetInr,
    weeklyMeetingsNeeded,
    weeklyOutreachNeeded,
    dailyOutreachQuota,
  };
}

export interface PipelineGapAndRecovery {
  activePipelineInr: number;
  weightedPipelineInr: number;
  requiredPipelineInr: number;
  pipelineGapInr: number;
  monthlyRevenueGapInr: number;
  weeklyVarianceInr: number;
  remainingWeeks: number;
  revisedWeeklyRevenueTargetInr: number;
  extraMeetingsPerWeek: number;
  extraOutreachPerWeek: number;
  status: 'on_track' | 'recovering' | 'at_risk';
  recoveryActions: string[];
}

export function computePipelineGapAndRecovery(
  monthly: MonthlyPlan,
  weekly: WeeklyPlan,
  deals: SalesDeal[],
): PipelineGapAndRecovery {
  const openDeals = deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const activePipelineInr = openDeals.reduce((sum, d) => sum + Math.max(0, d.valueInr), 0);
  const weightedPipelineInr = Math.round(
    openDeals.reduce((sum, d) => sum + Math.max(0, d.valueInr) * (Math.min(100, Math.max(0, d.probability)) / 100), 0),
  );
  const requiredPipelineInr = Math.round(monthly.revenueTargetInr * Math.max(1.5, monthly.pipelineCoverageMultiple));
  const pipelineGapInr = Math.max(0, requiredPipelineInr - activePipelineInr);
  const monthlyRevenueGapInr = Math.max(0, monthly.revenueTargetInr - monthly.revenueActualInr);
  const weeklyVarianceInr = weekly.salesActualInr - weekly.salesTargetInr;
  const remainingWeeks = Math.max(1, 5 - Math.min(4, Math.max(1, weekly.weekIndexInMonth)));
  const revisedWeeklyRevenueTargetInr = Math.round(monthlyRevenueGapInr / remainingWeeks);

  const avgDeal = Math.max(1_00_000, monthly.avgDealSizeInr || 35_00_000);
  const winRate = Math.max(0.08, monthly.proposalToWinRate || 0.35);
  const meetToProp = Math.max(0.1, monthly.meetingToProposalRate || 0.55);
  const replyToMeet = Math.max(0.1, monthly.replyToMeetingRate || 0.45);
  const outToReply = Math.max(0.05, monthly.outreachToReplyRate || 0.2);

  const extraDeals = weeklyVarianceInr < 0 ? Math.ceil(Math.abs(weeklyVarianceInr) / avgDeal) : 0;
  const extraMeetingsTotal = extraDeals > 0 ? Math.ceil(extraDeals / (winRate * meetToProp)) : 0;
  const extraMeetingsPerWeek = Math.ceil(extraMeetingsTotal / remainingWeeks);
  const extraOutreachPerWeek = extraMeetingsPerWeek > 0
    ? Math.ceil(extraMeetingsPerWeek / (replyToMeet * outToReply))
    : 0;

  let status: 'on_track' | 'recovering' | 'at_risk' = 'on_track';
  if (weeklyVarianceInr < 0 || pipelineGapInr > monthly.revenueTargetInr * 0.5) {
    status = weeklyVarianceInr <= -weekly.salesTargetInr * 0.25 ? 'at_risk' : 'recovering';
  }

  const recoveryActions: string[] = [];
  if (weeklyVarianceInr < 0) {
    recoveryActions.push(
      `Re-baseline remaining ${remainingWeeks} week(s) to ${formatInrCompact(revisedWeeklyRevenueTargetInr)}/week to close the ${formatInrCompact(Math.abs(weeklyVarianceInr))} shortfall.`,
    );
  }
  if (weightedPipelineInr < monthlyRevenueGapInr) {
    recoveryActions.push(
      `Weighted pipeline (${formatInrCompact(weightedPipelineInr)}) is below remaining revenue gap (${formatInrCompact(monthlyRevenueGapInr)}): add ${Math.max(1, extraMeetingsPerWeek)} extra qualified meeting(s)/week.`,
    );
  }
  const stalling = openDeals.filter((d) => d.momentum === 'stalling' || d.momentum === 'at_risk');
  if (stalling.length > 0) {
    recoveryActions.push(
      `Unblock ${stalling.length} stalling deal(s) (${stalling.map((d) => d.companyName).slice(0, 2).join(', ')}) before opening cold top-of-funnel volume.`,
    );
  }
  if (recoveryActions.length === 0) {
    recoveryActions.push('Monthly pace and pipeline coverage are healthy; sustain weekly executive outreach cadence.');
  }

  return {
    activePipelineInr,
    weightedPipelineInr,
    requiredPipelineInr,
    pipelineGapInr,
    monthlyRevenueGapInr,
    weeklyVarianceInr,
    remainingWeeks,
    revisedWeeklyRevenueTargetInr,
    extraMeetingsPerWeek,
    extraOutreachPerWeek,
    status,
    recoveryActions,
  };
}

export interface SalesScenarioInput {
  outreachDeltaPct: number; // -30..+60
  highIntentFocus: boolean; // +8% reply & +6% proposal win boost
  missedMonthShortfallPct: number; // 0..40
  avgDealSizeDeltaPct: number; // -20..+30
}

export interface SalesScenarioResult {
  projectedOutreachPerMonth: number;
  projectedMeetingsPerMonth: number;
  projectedDealsWon: number;
  projectedRevenueInr: number;
  varianceVsTargetInr: number;
  fastestRecoverySummary: string;
  requiredDailyTouchesToCloseGap: number;
}

export function runSalesScenario(
  monthly: MonthlyPlan,
  weekly: WeeklyPlan,
  deals: SalesDeal[],
  scenario: SalesScenarioInput,
): SalesScenarioResult {
  const baseOutreach = Math.max(20, weekly.outreachTarget * 4);
  const projectedOutreachPerMonth = Math.max(
    8,
    Math.round(baseOutreach * (1 + scenario.outreachDeltaPct / 100)),
  );
  const effectiveReplyRate = Math.min(
    0.75,
    monthly.outreachToReplyRate + (scenario.highIntentFocus ? 0.08 : 0),
  );
  const effectiveWinRate = Math.min(
    0.85,
    monthly.proposalToWinRate + (scenario.highIntentFocus ? 0.06 : 0),
  );
  const effectiveDealSize = Math.round(
    monthly.avgDealSizeInr * (1 + scenario.avgDealSizeDeltaPct / 100),
  );

  const replies = projectedOutreachPerMonth * effectiveReplyRate;
  const projectedMeetingsPerMonth = Math.max(1, Math.round(replies * monthly.replyToMeetingRate));
  const proposals = projectedMeetingsPerMonth * monthly.meetingToProposalRate;
  const projectedDealsWon = Math.max(0, Math.round(proposals * effectiveWinRate * 10) / 10);

  const openWeighted = deals
    .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
    .reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0);

  const baseProjected = monthly.revenueActualInr + Math.max(openWeighted * (scenario.highIntentFocus ? 1.12 : 1), projectedDealsWon * effectiveDealSize * 0.45);
  const shortfallMultiplier = 1 - Math.max(0, Math.min(0.6, scenario.missedMonthShortfallPct / 100));
  const projectedRevenueInr = Math.round(baseProjected * shortfallMultiplier);
  const varianceVsTargetInr = projectedRevenueInr - monthly.revenueTargetInr;

  const remainingGap = Math.max(0, monthly.revenueTargetInr - projectedRevenueInr);
  const dealsToRecover = remainingGap > 0 ? Math.ceil(remainingGap / Math.max(1_00_000, effectiveDealSize)) : 0;
  const requiredOutreachToRecover = dealsToRecover > 0
    ? Math.ceil(dealsToRecover / Math.max(0.005, effectiveReplyRate * monthly.replyToMeetingRate * monthly.meetingToProposalRate * effectiveWinRate))
    : 0;
  const requiredDailyTouchesToCloseGap = Math.ceil(requiredOutreachToRecover / 15);

  const fastestRecoverySummary = varianceVsTargetInr >= 0
    ? `Projected to exceed monthly target by ${formatInrCompact(varianceVsTargetInr)} with ${projectedMeetingsPerMonth} meetings/month.`
    : `Projected shortfall of ${formatInrCompact(Math.abs(varianceVsTargetInr))}. Fastest recovery: close ${dealsToRecover} high-intent late-stage deal(s) and add ${requiredDailyTouchesToCloseGap} targeted touches/day via Referral/LinkedIn.`;

  return {
    projectedOutreachPerMonth,
    projectedMeetingsPerMonth,
    projectedDealsWon,
    projectedRevenueInr,
    varianceVsTargetInr,
    fastestRecoverySummary,
    requiredDailyTouchesToCloseGap,
  };
}

export function scoreTargetAccount(
  account: TargetAccount,
  contacts: BuyingCommitteeContact[],
  deals: SalesDeal[],
  signalsCount: number,
): number {
  const acctContacts = contacts.filter((c) => c.accountId === account.id);
  const acctDeals = deals.filter((d) => d.accountId === account.id && d.stage !== 'lost');
  const hasEconomicBuyer = acctContacts.some((c) => c.buyingRole === 'economic_buyer');
  const hasChampionOrTech = acctContacts.some((c) => c.buyingRole === 'champion' || c.buyingRole === 'technical_evaluator');
  const activeDealValue = acctDeals.reduce((sum, d) => sum + d.valueInr, 0);

  let score = account.offerFitScore * 0.38 + account.intentScore * 0.34;
  if (hasEconomicBuyer) score += 10;
  if (hasChampionOrTech) score += 6;
  if (activeDealValue >= 30_00_000) score += 8;
  else if (activeDealValue > 0) score += 4;
  score += Math.min(8, signalsCount * 4);

  return Math.max(15, Math.min(99, Math.round(score)));
}

export interface SameDayConflictCheck {
  hasConflict: boolean;
  conflictingSteps: OutreachSequenceStep[];
  warningMessage: string | null;
}

export function checkSameDayAccountConflict(
  existingSteps: OutreachSequenceStep[],
  candidate: { accountId: string; contactId: string; scheduledDate: string },
): SameDayConflictCheck {
  const conflicts = existingSteps.filter(
    (step) =>
      step.accountId === candidate.accountId &&
      step.scheduledDate === candidate.scheduledDate &&
      step.contactId !== candidate.contactId &&
      step.status !== 'paused',
  );
  if (conflicts.length === 0) {
    return { hasConflict: false, conflictingSteps: [], warningMessage: null };
  }
  const names = conflicts.map((c) => `${c.contactName} (${c.channel})`).join(', ');
  return {
    hasConflict: true,
    conflictingSteps: conflicts,
    warningMessage: `Coordinated sequence guard: ${names} is already scheduled on ${candidate.scheduledDate} for this account. Stagger by 24–48h or explicitly confirm multi-stakeholder override.`,
  };
}

export function summarizeResearchEpistemics(brief: CompanyResearchBrief): {
  verified: number;
  inferred: number;
  unknown: number;
  sourceCount: number;
} {
  let verified = 0;
  let inferred = 0;
  let unknown = 0;
  let sourceCount = 0;
  for (const item of brief.items) {
    if (item.status === 'verified') verified += 1;
    else if (item.status === 'inferred') inferred += 1;
    else unknown += 1;
    if (item.sourceTitle || item.sourceUrl) sourceCount += 1;
  }
  return { verified, inferred, unknown, sourceCount };
}

export function buildOutreachPackage(params: {
  account: TargetAccount;
  contact: BuyingCommitteeContact;
  tone: OutreachTone;
  channel: OutreachChannel;
  objective: string;
  operatorName: string;
  businessName: string;
  offerSummary: string;
}): GeneratedOutreachPackage {
  const { account, contact, tone, channel, objective, operatorName, businessName, offerSummary } = params;
  const firstName = contact.fullName.split(' ')[0] || contact.fullName;
  const trigger = account.research.recentTriggers[0] || account.research.buyingSignals[0] || `${account.companyName}'s upcoming ${account.segment} schedule`;
  const pain = contact.likelyPriorities[0] || account.research.painPoints[0] || 'avoiding material delivery slippage and compliance delays';
  const objection = contact.likelyObjections[0] || account.research.likelyObjections[0] || 'comparing against incumbent vendor rates';
  const proof = '96.4% on-time corridor dispatch across 48 recent MP industrial & highway deliveries with zero GST/BIS audit rejections';

  const openerByTone: Record<OutreachTone, string> = {
    direct: `Hi ${firstName}, regarding ${trigger} — I'm writing with a concise way to protect ${pain.toLowerCase()}.`,
    consultative: `Hi ${firstName}, noticed ${trigger}. Across ${account.segment} teams we support, the biggest hidden cost right now is ${pain.toLowerCase()}.`,
    premium: `Dear ${firstName}, following ${trigger}, I wanted to share a brief executive benchmark prepared specifically for ${account.companyName}.`,
    friendly: `Hi ${firstName} — hope your week is going well. Saw ${trigger} and thought a quick note on ${pain.toLowerCase()} might be timely.`,
    bold: `${firstName}, one 48-hour supply delay on ${account.companyName}'s active stretch costs more than any minor per-MT discount.`,
    formal: `Dear ${contact.fullName}, in reference to ${trigger}, ${businessName} would like to present a structured supply & QA benchmark for your review.`,
  };

  const ctaByTone: Record<OutreachTone, string> = {
    direct: 'Open to a 15-minute review this Tuesday or Wednesday morning?',
    consultative: 'Would it be helpful if I shared our 1-page landed-cost & BIS QA benchmark ahead of a brief 15-minute exchange?',
    premium: 'May I propose a brief 15-minute briefing with your desk this week to confirm alignment?',
    friendly: 'Happy to send over the 1-page breakdown or hop on a quick 15-min call — whichever is easier for you.',
    bold: 'Give me 15 minutes this week to put our landed-cost SLA side by side against your current fallback plan.',
    formal: 'Kindly advise a convenient 15-minute slot this week for a formal commercial & compliance walkthrough.',
  };

  const openingAngle = openerByTone[tone];
  const callToAction = ctaByTone[tone];

  const primaryMessage = [
    openingAngle,
    '',
    `At ${businessName}, we support ${account.segment} teams with ${offerSummary}. Recently we delivered ${proof}.`,
    '',
    `Given your focus as ${contact.roleTitle} (${BUYING_ROLE_LABELS[contact.buyingRole]}), our angle is straightforward: ${contact.firstMessageAngle}`,
    '',
    callToAction,
    '',
    `Best regards,\n${operatorName}\n${businessName}`,
  ].join('\n');

  const followUpMessage = [
    `Hi ${firstName}, circling back briefly on my note regarding ${account.companyName}.`,
    `If helpful, I can share our 1-page landed-cost breakdown and traceable BIS batch documentation before we speak — no lengthy deck.`,
    `Should I send that across today, or check back next week?`,
  ].join('\n\n');

  const variations = [
    {
      label: 'Ultra-short (60 words · LinkedIn / Mobile)',
      body: `Hi ${firstName} — saw ${trigger}. We help ${account.segment} leaders protect ${pain.toLowerCase()} (${proof}). Happy to send a 1-page landed-cost & QA summary tailored to ${account.companyName} — open to a quick look?`,
    },
    {
      label: 'Executive Benchmark (Value-First)',
      body: `Hi ${firstName},\n\nAs ${account.companyName} advances ${account.segment} execution, we compiled a quick landed-cost + dispatch reliability comparison addressing ${pain.toLowerCase()}.\n\nNo pitch — happy to share the benchmark sheet and walk through it in 10 minutes if relevant to your Q3/Q4 schedule.\n\n— ${operatorName}`,
    },
  ];

  const objectionResponses = [
    {
      objection,
      response: `Completely fair to benchmark closely. Where teams usually lose margin isn't the headline rate — it's hidden downtime or PMC paperwork rework. Let's run a single-lot landed-cost comparison including freight, BIS traceability, and schedule SLA so you have an apples-to-apples view.`,
    },
    {
      objection: 'We already have an incumbent supplier for this corridor.',
      response: `We don't ask to displace a working incumbent overnight. Most EPC directors onboard us as a pre-verified backup slot on one critical package first so peak-month dispatches never bottleneck.`,
    },
  ];

  const meetingRequestMessage = `Hi ${firstName}, would 11:00 AM IST on Tuesday or Thursday work for a focused 20-minute review covering (1) ${account.companyName}'s December–Q1 material schedule, (2) traceable BIS & GST compliance pack, and (3) landed-cost SLA options?`;

  const postMeetingFollowUp = `Hi ${firstName}, thank you for the focused discussion today. Key takeaways captured: (1) Priority on ${pain.toLowerCase()}, (2) Next milestone: ${contact.nextBestAction}, (3) Commercial & QA packet attached for internal circulation. Please let me know if anything needs adjustment ahead of our next checkpoint.`;

  const proposalOutline = [
    `1. Executive Context: ${account.companyName} (${account.location}) — ${trigger}`,
    `2. Commercial Scope & Landed-Cost Breakdown (Material, Freight, GST & Early-Settlement Option)`,
    `3. Compliance & Traceability Pack (BIS IS:1786 Mill Certificates, Weighbridge & GST E-Way SLA)`,
    `4. Guaranteed Dispatch Schedule & Escalation Contacts (${operatorName})`,
    `5. Low-Risk Trial Lot & Rollout Milestones`,
  ];

  return {
    accountId: account.id,
    contactId: contact.id,
    tone,
    channel,
    objective: objective || contact.nextBestAction,
    contextSummary: `${contact.fullName} · ${contact.roleTitle} (${BUYING_ROLE_LABELS[contact.buyingRole]}) at ${account.companyName} (${account.location})`,
    openingAngle,
    painPoint: pain,
    valueProposition: offerSummary,
    proofPoint: proof,
    callToAction,
    primaryMessage,
    followUpMessage,
    variations,
    objectionResponses,
    meetingRequestMessage,
    postMeetingFollowUp,
    proposalOutline,
    generatedAt: new Date().toISOString(),
    sourceMode: 'grounded_template',
  };
}

export function generateAdaptiveRecommendations(state: FluxCommandState): AdaptiveRecommendation[] {
  const generated: AdaptiveRecommendation[] = [];
  const gap = computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals);

  if (gap.weeklyVarianceInr < 0) {
    generated.push({
      id: `rec-auto-gap-${state.weeklyPlan.weekIndexInMonth}`,
      title: `Recover ${formatInrCompact(Math.abs(gap.weeklyVarianceInr))} weekly shortfall via late-stage closes`,
      category: 'recovery',
      recommendation: `Re-baseline remaining ${gap.remainingWeeks} week(s) to ${formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}/week and focus immediate execution on late-stage proposals.`,
      reason: `Weekly actuals (${formatInrCompact(state.weeklyPlan.salesActualInr)}) are behind target (${formatInrCompact(state.weeklyPlan.salesTargetInr)}).`,
      supportingEvidence: [
        `Monthly remaining gap: ${formatInrCompact(gap.monthlyRevenueGapInr)}`,
        `Weighted active pipeline: ${formatInrCompact(gap.weightedPipelineInr)}`,
        `Extra qualified meetings needed/week: +${gap.extraMeetingsPerWeek}`,
      ],
      expectedImpact: `Protects ${formatInrCompact(state.monthlyPlan.revenueTargetInr)} monthly revenue target.`,
      confidence: 'high',
      confidenceScore: 88,
      actionRequired: 'Accept to adjust weekly outreach quota and add recovery task to Today’s Plan.',
      status: 'pending',
      suggestedPatch: {
        weeklyOutreachDelta: Math.min(12, Math.max(2, gap.extraOutreachPerWeek)),
        addDailyActionTitle: `Execute recovery sprint on late-stage deals (${formatInrCompact(Math.abs(gap.weeklyVarianceInr))} gap)`,
      },
    });
  }

  const stalledDeal = state.deals.find((d) => d.stage !== 'won' && d.stage !== 'lost' && (d.momentum === 'stalling' || d.momentum === 'at_risk'));
  if (stalledDeal) {
    generated.push({
      id: `rec-auto-stall-${stalledDeal.id}`,
      title: `Escalate or multi-thread stalled deal at ${stalledDeal.companyName}`,
      category: 'bottleneck',
      recommendation: `Engage the technical evaluator or champion at ${stalledDeal.companyName} before repeating commercial follow-ups on the ${formatInrCompact(stalledDeal.valueInr)} opportunity.`,
      reason: stalledDeal.riskFlag || `${stalledDeal.title} is losing momentum in ${stalledDeal.stage} stage.`,
      supportingEvidence: [
        `Deal value: ${formatInrCompact(stalledDeal.valueInr)} (${stalledDeal.probability}% probability)`,
        `Last activity: ${stalledDeal.lastActivityDate}`,
      ],
      expectedImpact: `De-risks ${formatInrCompact(stalledDeal.valueInr)} pipeline before month-end close.`,
      confidence: 'medium',
      confidenceScore: 81,
      actionRequired: 'Elevate account priority and schedule multi-threaded touch.',
      status: 'pending',
      accountId: stalledDeal.accountId,
      suggestedPatch: {
        boostAccountId: stalledDeal.accountId,
        addDailyActionTitle: `Unblock ${stalledDeal.companyName} (${stalledDeal.nextStep})`,
      },
    });
  }

  const bestChannel = [...state.funnel.channelPerformance]
    .filter((c) => c.sent >= 5)
    .sort((a, b) => (b.replies / Math.max(1, b.sent)) - (a.replies / Math.max(1, a.sent)))[0];
  const worstChannel = [...state.funnel.channelPerformance]
    .filter((c) => c.sent >= 10)
    .sort((a, b) => (a.replies / Math.max(1, a.sent)) - (b.replies / Math.max(1, b.sent)))[0];

  if (bestChannel && worstChannel && bestChannel.channel !== worstChannel.channel) {
    const bestRate = Math.round((bestChannel.replies / bestChannel.sent) * 100);
    const worstRate = Math.round((worstChannel.replies / worstChannel.sent) * 100);
    if (bestRate >= worstRate + 10) {
      generated.push({
        id: `rec-auto-channel-${bestChannel.channel.toLowerCase()}`,
        title: `Shift outreach volume toward ${bestChannel.channel} (${bestRate}% reply rate)`,
        category: 'channel_shift',
        recommendation: `Reallocate 25% of cold ${worstChannel.channel} touches (${worstRate}% reply) to ${bestChannel.channel} (${bestRate}% reply) for Tier-1 accounts.`,
        reason: `${bestChannel.channel} is converting replies at ${(bestRate / Math.max(1, worstRate)).toFixed(1)}x the rate of ${worstChannel.channel}.`,
        supportingEvidence: [
          `${bestChannel.channel}: ${bestChannel.replies}/${bestChannel.sent} replies (${bestRate}%), ${bestChannel.meetings} meetings`,
          `${worstChannel.channel}: ${worstChannel.replies}/${worstChannel.sent} replies (${worstRate}%), ${worstChannel.meetings} meetings`,
        ],
        expectedImpact: '+2 to 3 additional meetings per month with equal effort.',
        confidence: 'high',
        confidenceScore: 84,
        actionRequired: 'Approve channel reallocation in weekly outreach sequence.',
        status: 'pending',
      });
    }
  }

  return generated;
}

export interface CommandScores {
  weeklyExecutionScore: number; // 0-100
  monthlyHealthScore: number; // 0-100
  replyRatePct: number;
  meetingConversionPct: number;
  winRatePct: number;
}

export function computeCommandScores(state: FluxCommandState): CommandScores {
  const { dailyPlan, weeklyPlan, monthlyPlan, funnel, deals } = state;

  const dailyDone = dailyPlan.actions.filter((a) => a.completed).length;
  const dailyRatio = dailyPlan.actions.length ? dailyDone / dailyPlan.actions.length : 1;
  const outreachRatio = Math.min(1, weeklyPlan.outreachActual / Math.max(1, weeklyPlan.outreachTarget));
  const followupRatio = Math.min(1, weeklyPlan.followUpsCompleted / Math.max(1, weeklyPlan.followUpsTarget));
  const meetingRatio = Math.min(1, weeklyPlan.meetingsCompleted / Math.max(1, weeklyPlan.meetingsTarget));

  const weeklyExecutionScore = Math.round(
    (dailyRatio * 0.30 + outreachRatio * 0.25 + followupRatio * 0.25 + meetingRatio * 0.20) * 100,
  );

  const revenuePace = Math.min(1, monthlyPlan.revenueActualInr / Math.max(1, monthlyPlan.revenueTargetInr));
  const openPipeline = deals
    .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
    .reduce((sum, d) => sum + d.valueInr, 0);
  const pipelineCoverage = Math.min(1, openPipeline / Math.max(1, monthlyPlan.revenueTargetInr * monthlyPlan.pipelineCoverageMultiple));
  const leadsPace = Math.min(1, monthlyPlan.leadsActual / Math.max(1, monthlyPlan.leadsTarget));
  const meetingsPace = Math.min(1, monthlyPlan.meetingsActual / Math.max(1, monthlyPlan.meetingsTarget));

  const monthlyHealthScore = Math.round(
    (revenuePace * 0.32 + pipelineCoverage * 0.28 + meetingsPace * 0.22 + leadsPace * 0.18) * 100,
  );

  const replyRatePct = funnel.outreachSent > 0
    ? Math.round((funnel.repliesReceived / funnel.outreachSent) * 1000) / 10
    : 0;
  const meetingConversionPct = funnel.repliesReceived > 0
    ? Math.round((funnel.meetingsBooked / funnel.repliesReceived) * 1000) / 10
    : 0;
  const closedCount = funnel.dealsWon + funnel.dealsLost;
  const winRatePct = closedCount > 0
    ? Math.round((funnel.dealsWon / closedCount) * 1000) / 10
    : 0;

  return {
    weeklyExecutionScore: Math.max(0, Math.min(100, weeklyExecutionScore)),
    monthlyHealthScore: Math.max(0, Math.min(100, monthlyHealthScore)),
    replyRatePct,
    meetingConversionPct,
    winRatePct,
  };
}

export function extractPostMeetingActions(noteText: string): string[] {
  const lines = noteText
    .split(/[\n.;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 10);

  const actionVerbs = /\b(send|share|schedule|confirm|prepare|follow up|follow-up|approve|review|deliver|call|draft|include|verify|escalate|book|update|action:)\b/i;
  const matched = lines
    .filter((line) => actionVerbs.test(line))
    .map((line) => line.replace(/^action\s*:\s*/i, '').trim())
    .slice(0, 5);

  if (matched.length > 0) return matched;
  return lines.slice(0, 2).map((line) => `Follow up on: ${line.slice(0, 90)}`);
}

export interface ReviewBriefing {
  cadence: 'daily' | 'weekly' | 'monthly';
  headline: string;
  summary: string;
  highlights: string[];
  risksAndEscalations: string[];
  adjustments: string[];
  nextStep: string;
}

export function buildReviewBriefing(
  state: FluxCommandState,
  cadence: 'daily' | 'weekly' | 'monthly',
): ReviewBriefing {
  const scores = computeCommandScores(state);
  const gap = computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals);

  if (cadence === 'daily') {
    const remaining = state.dailyPlan.actions.filter((a) => !a.completed);
    const activeSignals = state.signals.filter((s) => s.status === 'new');
    return {
      cadence: 'daily',
      headline: `${remaining.length} priority action(s) left today · ${activeSignals.length} live signal(s)`,
      summary: `Weekly execution stands at ${scores.weeklyExecutionScore}/100 with ${state.weeklyPlan.outreachActual}/${state.weeklyPlan.outreachTarget} weekly touches logged.`,
      highlights: [
        `Completed ${state.dailyPlan.actions.length - remaining.length} of ${state.dailyPlan.actions.length} planned daily actions.`,
        `Follow-ups completed this week: ${state.weeklyPlan.followUpsCompleted}/${state.weeklyPlan.followUpsTarget}.`,
        `Meetings prepared: ${state.dailyPlan.meetingsToPrepare.length} brief(s) ready.`,
      ],
      risksAndEscalations: [
        ...state.dailyPlan.risksToResolve,
        ...activeSignals.filter((s) => s.urgency === 'high').map((s) => `${s.companyName}: ${s.title}`),
      ].slice(0, 4),
      adjustments: [
        remaining[0] ? `Complete "${remaining[0].title}" before adding new outbound tasks.` : 'All daily priorities cleared; prep tomorrow’s top 3.',
        ...gap.recoveryActions.slice(0, 1),
      ],
      nextStep: remaining[0]?.title || 'Review end-of-day reflections and confirm tomorrow’s top 3 priorities.',
    };
  }

  if (cadence === 'weekly') {
    const escalateAccounts = state.accounts.filter((a) => a.status === 'escalate').map((a) => a.companyName);
    const pauseAccounts = state.accounts.filter((a) => a.status === 'paused').map((a) => a.companyName);
    return {
      cadence: 'weekly',
      headline: `${state.weeklyPlan.weekLabel} · ${formatInrCompact(state.weeklyPlan.salesActualInr)} / ${formatInrCompact(state.weeklyPlan.salesTargetInr)} booked`,
      summary: `Weekly execution score is ${scores.weeklyExecutionScore}/100. Reply rate is ${scores.replyRatePct}% across ${state.funnel.outreachSent} tracked touches.`,
      highlights: [
        `Outreach: ${state.weeklyPlan.outreachActual}/${state.weeklyPlan.outreachTarget} · Meetings: ${state.weeklyPlan.meetingsCompleted}/${state.weeklyPlan.meetingsTarget}.`,
        `Active open pipeline: ${formatInrCompact(gap.activePipelineInr)} (weighted ${formatInrCompact(gap.weightedPipelineInr)}).`,
        `Pending adaptive recommendations ready for decision: ${state.recommendations.filter((r) => r.status === 'pending').length}.`,
      ],
      risksAndEscalations: [
        escalateAccounts.length ? `Escalate accounts: ${escalateAccounts.join(', ')}.` : 'No accounts currently flagged for escalation.',
        pauseAccounts.length ? `Paused accounts: ${pauseAccounts.join(', ')}.` : 'Review low-intent accounts older than 14 days for pause.',
        gap.weeklyVarianceInr < 0 ? `Weekly variance: ${formatInrCompact(gap.weeklyVarianceInr)} behind plan.` : 'Weekly sales target on pace.',
      ],
      adjustments: [
        `Set next week’s recovery target to ${formatInrCompact(gap.revisedWeeklyRevenueTargetInr)}.`,
        ...gap.recoveryActions.slice(0, 2),
      ],
      nextStep: 'Apply adjusted weekly target & approve next week’s coordinated outreach sequence.',
    };
  }

  const bestChannel = [...state.funnel.channelPerformance].sort(
    (a, b) => (b.replies / Math.max(1, b.sent)) - (a.replies / Math.max(1, a.sent)),
  )[0];
  const worstChannel = [...state.funnel.channelPerformance].sort(
    (a, b) => (a.replies / Math.max(1, a.sent)) - (b.replies / Math.max(1, b.sent)),
  )[0];
  const lossReasons = state.deals.filter((d) => d.stage === 'lost' && d.lossReason).map((d) => `${d.companyName}: ${d.lossReason}`);

  return {
    cadence: 'monthly',
    headline: `${state.monthlyPlan.monthLabel} · ${formatInrCompact(state.monthlyPlan.revenueActualInr)} / ${formatInrCompact(state.monthlyPlan.revenueTargetInr)} (${Math.round((state.monthlyPlan.revenueActualInr / Math.max(1, state.monthlyPlan.revenueTargetInr)) * 100)}%)`,
    summary: `Monthly business health score is ${scores.monthlyHealthScore}/100 with ${state.monthlyPlan.dealsWonActual}/${state.monthlyPlan.dealsWonTarget} deals won and ${scores.winRatePct}% closed win rate.`,
    highlights: [
      bestChannel ? `Best channel: ${bestChannel.channel} (${Math.round((bestChannel.replies / Math.max(1, bestChannel.sent)) * 100)}% reply rate).` : 'Track 10+ touches to rank channels.',
      worstChannel ? `Lowest channel: ${worstChannel.channel} (${Math.round((worstChannel.replies / Math.max(1, worstChannel.sent)) * 100)}% reply rate).` : 'Channel baseline building.',
      `Meetings: ${state.monthlyPlan.meetingsActual}/${state.monthlyPlan.meetingsTarget} · Proposals: ${state.monthlyPlan.proposalsActual}/${state.monthlyPlan.proposalsTarget}.`,
    ],
    risksAndEscalations: [
      `Remaining monthly revenue gap: ${formatInrCompact(gap.monthlyRevenueGapInr)}.`,
      ...(lossReasons.length ? lossReasons : ['No loss reasons recorded this month.']),
    ],
    adjustments: [
      'Double down on rate-contract EPC and industrial warehousing segments with documented SLA premiums.',
      'Update Q4/Annual quarterly pipeline target to maintain >= 3.0x coverage entering next month.',
    ],
    nextStep: 'Export monthly board brief and cascade revised Q4/next-month targets.',
  };
}

export function exportCommandPlanMarkdown(state: FluxCommandState): string {
  const scores = computeCommandScores(state);
  const gap = computePipelineGapAndRecovery(state.monthlyPlan, state.weeklyPlan, state.deals);
  const daily = buildReviewBriefing(state, 'daily');
  const weekly = buildReviewBriefing(state, 'weekly');

  return [
    `# Flux Business Command Center Brief — ${state.businessName}`,
    `Generated: ${new Date().toISOString()} | Operator: ${state.operatorName} (${state.activeRole})`,
    '',
    `## Executive Health`,
    `- Weekly Execution Score: **${scores.weeklyExecutionScore}/100**`,
    `- Monthly Business Health Score: **${scores.monthlyHealthScore}/100**`,
    `- Monthly Revenue: **${formatInrCompact(state.monthlyPlan.revenueActualInr)} / ${formatInrCompact(state.monthlyPlan.revenueTargetInr)}**`,
    `- Active Open Pipeline: **${formatInrCompact(gap.activePipelineInr)}** (Weighted: ${formatInrCompact(gap.weightedPipelineInr)})`,
    '',
    `## Annual & Quarterly Direction`,
    `- **${state.annualPlan.year} Vision:** ${state.annualPlan.vision}`,
    `- **${state.quarterlyPlan.quarterLabel} Objective:** ${state.quarterlyPlan.objective}`,
    '',
    `## Monthly & Weekly Plan`,
    `- **${state.monthlyPlan.monthLabel}:** ${state.monthlyPlan.objective}`,
    `- **${state.weeklyPlan.weekLabel}:** ${state.weeklyPlan.objective}`,
    `- **Recovery Status (${gap.status}):** ${gap.recoveryActions.join(' ')}`,
    '',
    `## Today's Top 3 Priorities`,
    ...state.dailyPlan.topThreePriorities.map((p, idx) => `${idx + 1}. ${p}`),
    '',
    `## Priority Target Accounts`,
    ...state.accounts.map((a) => {
      const ep = summarizeResearchEpistemics(a.research);
      return `- **${a.companyName}** (${a.location}) — Score ${a.accountScore}/100 | Status: ${a.status} | Confidence: ${a.research.confidenceScore}% (${ep.verified} verified, ${ep.inferred} inferred, ${ep.unknown} unknown)`;
    }),
    '',
    `## Daily & Weekly Review Summary`,
    `- **Daily:** ${daily.headline} — ${daily.nextStep}`,
    `- **Weekly:** ${weekly.headline} — ${weekly.nextStep}`,
  ].join('\n');
}

export function loadLocalFluxCommandState(): FluxCommandState {
  try {
    const raw = localStorage.getItem(FLUX_COMMAND_STORAGE_KEY);
    if (!raw) return createInitialFluxCommandState();
    const parsed = JSON.parse(raw) as Partial<FluxCommandState>;
    if (!parsed || typeof parsed !== 'object' || !parsed.annualPlan || !Array.isArray(parsed.accounts)) {
      return createInitialFluxCommandState();
    }
    return {
      ...createInitialFluxCommandState(),
      ...parsed,
    };
  } catch {
    return createInitialFluxCommandState();
  }
}

export function saveLocalFluxCommandState(state: FluxCommandState): void {
  try {
    localStorage.setItem(FLUX_COMMAND_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore storage quota errors */
  }
}

export function clearLocalFluxCommandState(): void {
  try {
    localStorage.removeItem(FLUX_COMMAND_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

export function getEpistemicBadgeLabel(status: EpistemicStatus): string {
  if (status === 'verified') return 'Verified fact';
  if (status === 'inferred') return 'Inferred insight';
  return 'Unknown / unverified';
}
