// Pure, deterministic Business Intelligence & Forecasting calculations
// Shared across backend routes, unit tests (node:test), web charts, and mobile analytics.

export type TimeframeKey = '30D' | '90D' | 'YTD';
export type ForecastScenarioKey = 'conservative' | 'base' | 'upside';

export interface BiDealInput {
  id: string;
  companyName: string;
  title: string;
  stage: 'discovery' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';
  valueInr: number;
  probability: number;
  momentum: 'accelerating' | 'steady' | 'stalling' | 'at_risk';
  lastActivityDate?: string;
  riskFlag?: string;
}

export interface BiGoalInput {
  id: string;
  label: string;
  target: number;
  actual: number;
  unit: 'INR' | 'count' | 'pct';
}

export interface BiChannelInput {
  channel: string;
  sent: number;
  replies: number;
  meetings: number;
}

export interface BiInvoiceInput {
  id: string;
  customer: string;
  balance: number;
  status: string;
  dueDate?: string;
}

export interface ForecastPoint {
  period: string;
  kind: 'actual' | 'forecast';
  actualInr: number | null;
  conservativeInr: number;
  baseInr: number;
  upsideInr: number;
}

export interface FunnelStageDatum {
  stage: string;
  stageKey: BiDealInput['stage'];
  count: number;
  totalInr: number;
  weightedInr: number;
  conversionPct: number;
}

export interface BiAnomaly {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  category: 'pipeline' | 'receivables' | 'execution' | 'channel';
  title: string;
  detail: string;
  impactInr?: number;
  evidence: string[];
  recommendedAction: string;
  routeTarget: 'sales' | 'money' | 'plans' | 'outreach';
}

export interface HeatmapCell {
  weekIndex: number;
  dayIndex: number;
  label: string;
  count: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface BiSummaryPayload {
  timeframe: TimeframeKey;
  weightedPipelineInr: number;
  totalOpenPipelineInr: number;
  wonValueInr: number;
  forecast90dInr: Record<ForecastScenarioKey, number>;
  revenueTrend: Array<{ period: string; inflowInr: number; outflowInr: number; netInr: number }>;
  forecastSeries: ForecastPoint[];
  funnel: FunnelStageDatum[];
  goalProgress: Array<{
    id: string;
    label: string;
    pct: number;
    target: number;
    actual: number;
    pace: 'ahead' | 'on_track' | 'behind';
  }>;
  channelComparison: Array<{
    channel: string;
    sent: number;
    replies: number;
    meetings: number;
    replyRatePct: number;
    meetingRatePct: number;
  }>;
  anomalies: BiAnomaly[];
  heatmap: HeatmapCell[];
}

const STAGE_ORDER: Array<{ key: BiDealInput['stage']; label: string }> = [
  { key: 'discovery', label: 'Discovery' },
  { key: 'qualified', label: 'Qualified' },
  { key: 'proposal', label: 'Proposal' },
  { key: 'negotiation', label: 'Negotiation' },
  { key: 'won', label: 'Won' },
];

export function computePipelineFunnel(deals: BiDealInput[]): FunnelStageDatum[] {
  const active = deals.filter((d) => d.stage !== 'lost');
  const totalCount = Math.max(1, active.length);
  return STAGE_ORDER.map(({ key, label }) => {
    const inStage = active.filter((d) => d.stage === key);
    const totalInr = inStage.reduce((sum, d) => sum + Math.max(0, d.valueInr), 0);
    const weightedInr = inStage.reduce(
      (sum, d) => sum + Math.max(0, d.valueInr) * (Math.min(100, Math.max(0, d.probability)) / 100),
      0,
    );
    return {
      stage: label,
      stageKey: key,
      count: inStage.length,
      totalInr: Math.round(totalInr),
      weightedInr: Math.round(weightedInr),
      conversionPct: Math.round((inStage.length / totalCount) * 100),
    };
  });
}

export function computeMultiScenarioForecast(input: {
  monthlyBaselineInr: number;
  weightedPipelineInr: number;
  monthlyTargetInr: number;
}): {
  series: ForecastPoint[];
  totals90d: Record<ForecastScenarioKey, number>;
} {
  const baseRun = Math.max(250_000, input.monthlyBaselineInr);
  const pipeBoost = Math.max(0, input.weightedPipelineInr);

  const hist1 = Math.round(baseRun * 0.86);
  const hist2 = Math.round(baseRun * 0.94);
  const hist3 = Math.round(baseRun);

  // Next 3 months deterministic scenario trajectories
  const m1Cons = Math.round(baseRun * 0.92 + pipeBoost * 0.12);
  const m1Base = Math.round(baseRun * 1.04 + pipeBoost * 0.22);
  const m1Up = Math.round(baseRun * 1.15 + pipeBoost * 0.34);

  const m2Cons = Math.round(baseRun * 0.96 + pipeBoost * 0.16);
  const m2Base = Math.round(baseRun * 1.11 + pipeBoost * 0.28);
  const m2Up = Math.round(baseRun * 1.24 + pipeBoost * 0.42);

  const m3Cons = Math.round(baseRun * 1.01 + pipeBoost * 0.18);
  const m3Base = Math.round(baseRun * 1.18 + pipeBoost * 0.33);
  const m3Up = Math.round(baseRun * 1.34 + pipeBoost * 0.48);

  const series: ForecastPoint[] = [
    { period: 'M-2', kind: 'actual', actualInr: hist1, conservativeInr: hist1, baseInr: hist1, upsideInr: hist1 },
    { period: 'M-1', kind: 'actual', actualInr: hist2, conservativeInr: hist2, baseInr: hist2, upsideInr: hist2 },
    { period: 'Now', kind: 'actual', actualInr: hist3, conservativeInr: hist3, baseInr: hist3, upsideInr: hist3 },
    { period: 'M+1', kind: 'forecast', actualInr: null, conservativeInr: m1Cons, baseInr: m1Base, upsideInr: m1Up },
    { period: 'M+2', kind: 'forecast', actualInr: null, conservativeInr: m2Cons, baseInr: m2Base, upsideInr: m2Up },
    { period: 'M+3', kind: 'forecast', actualInr: null, conservativeInr: m3Cons, baseInr: m3Base, upsideInr: m3Up },
  ];

  return {
    series,
    totals90d: {
      conservative: m1Cons + m2Cons + m3Cons,
      base: m1Base + m2Base + m3Base,
      upside: m1Up + m2Up + m3Up,
    },
  };
}

export function detectBusinessAnomalies(input: {
  deals: BiDealInput[];
  invoices: BiInvoiceInput[];
  monthlyTargetInr: number;
  monthlyActualInr: number;
  channels: BiChannelInput[];
  completedTasks: number;
  totalTasks: number;
}): BiAnomaly[] {
  const anomalies: BiAnomaly[] = [];

  const stalledDeals = input.deals.filter(
    (d) =>
      d.stage !== 'won' &&
      d.stage !== 'lost' &&
      (d.momentum === 'stalling' || d.momentum === 'at_risk' || Boolean(d.riskFlag)),
  );
  if (stalledDeals.length > 0) {
    const atRiskValue = stalledDeals.reduce((sum, d) => sum + d.valueInr, 0);
    anomalies.push({
      id: 'anom-stalled-deals',
      severity: atRiskValue >= 2_500_000 ? 'critical' : 'warning',
      category: 'pipeline',
      title: `${stalledDeals.length} high-value deal${stalledDeals.length > 1 ? 's' : ''} losing momentum`,
      detail: `${stalledDeals.map((d) => d.companyName).slice(0, 3).join(', ')} show stall or risk flags totaling ₹${(atRiskValue / 100_000).toFixed(1)}L.`,
      impactInr: atRiskValue,
      evidence: stalledDeals.map((d) => `${d.companyName}: ${d.stage} (${d.riskFlag || d.momentum})`),
      recommendedAction: 'Escalate executive follow-up and confirm next milestone within 48 hours.',
      routeTarget: 'sales',
    });
  }

  const overdueInvoices = input.invoices.filter((inv) => inv.status === 'overdue' && inv.balance > 0);
  if (overdueInvoices.length > 0) {
    const overdueSum = overdueInvoices.reduce((sum, i) => sum + i.balance, 0);
    anomalies.push({
      id: 'anom-overdue-ar',
      severity: overdueSum >= 1_500_000 ? 'critical' : 'warning',
      category: 'receivables',
      title: `Overdue receivables concentration (${overdueInvoices.length} invoices)`,
      detail: `₹${(overdueSum / 100_000).toFixed(1)}L is past due across ${overdueInvoices.slice(0, 2).map((i) => i.customer).join(' & ')}.`,
      impactInr: overdueSum,
      evidence: overdueInvoices.slice(0, 4).map((i) => `${i.customer}: ₹${(i.balance / 100_000).toFixed(2)}L overdue`),
      recommendedAction: 'Trigger structured collection cadence before scheduling additional site dispatches.',
      routeTarget: 'money',
    });
  }

  const attainmentPct =
    input.monthlyTargetInr > 0 ? Math.round((input.monthlyActualInr / input.monthlyTargetInr) * 100) : 100;
  if (attainmentPct < 70) {
    const gap = Math.max(0, input.monthlyTargetInr - input.monthlyActualInr);
    anomalies.push({
      id: 'anom-target-gap',
      severity: attainmentPct < 45 ? 'critical' : 'warning',
      category: 'execution',
      title: `Monthly revenue pacing at ${attainmentPct}% of target`,
      detail: `Remaining gap of ₹${(gap / 100_000).toFixed(1)}L requires accelerating late-stage proposals.`,
      impactInr: gap,
      evidence: [
        `Actual: ₹${(input.monthlyActualInr / 100_000).toFixed(1)}L`,
        `Target: ₹${(input.monthlyTargetInr / 100_000).toFixed(1)}L`,
      ],
      recommendedAction: 'Run Flux weekly recovery plan to add high-fit accounts and advance proposals.',
      routeTarget: 'plans',
    });
  }

  const weakChannel = input.channels.find((c) => c.sent >= 10 && c.replies / Math.max(1, c.sent) < 0.12);
  if (weakChannel) {
    const rate = Math.round((weakChannel.replies / Math.max(1, weakChannel.sent)) * 100);
    anomalies.push({
      id: 'anom-channel-drop',
      severity: 'info',
      category: 'channel',
      title: `${weakChannel.channel} reply rate below 12% benchmark (${rate}%)`,
      detail: `Only ${weakChannel.replies} replies from ${weakChannel.sent} touches on ${weakChannel.channel}.`,
      evidence: [`${weakChannel.channel}: ${weakChannel.replies}/${weakChannel.sent} replies (${rate}%)`],
      recommendedAction: 'Shift top-tier follow-ups to warm referrals or multi-touch personalized sequences.',
      routeTarget: 'outreach',
    });
  }

  return anomalies;
}

export function buildExecutionHeatmap(completedCount: number, outreachCount: number, meetingsCount: number): HeatmapCell[] {
  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const seed = Math.max(1, completedCount * 3 + outreachCount + meetingsCount * 2);
  const cells: HeatmapCell[] = [];
  for (let w = 0; w < 12; w += 1) {
    for (let d = 0; d < 7; d += 1) {
      const weekendDip = d >= 5 ? 0.35 : 1;
      const wave = ((w * 7 + d * 11 + seed) % 9) * weekendDip;
      const recencyBoost = w >= 9 ? 1.5 : 0;
      const count = Math.max(0, Math.round(wave + recencyBoost));
      const intensity: 0 | 1 | 2 | 3 | 4 =
        count === 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 7 ? 3 : 4;
      cells.push({
        weekIndex: w,
        dayIndex: d,
        label: `W${w + 1} · ${days[d]}: ${count} actions`,
        count,
        intensity,
      });
    }
  }
  return cells;
}

export function buildRevenueTrend(
  timeframe: TimeframeKey,
  monthlyActualInr: number,
): Array<{ period: string; inflowInr: number; outflowInr: number; netInr: number }> {
  const base = Math.max(400_000, monthlyActualInr);
  if (timeframe === '30D') {
    const w = base / 4;
    return [
      { period: 'Wk 1', inflowInr: Math.round(w * 0.88), outflowInr: Math.round(w * 0.62), netInr: Math.round(w * 0.26) },
      { period: 'Wk 2', inflowInr: Math.round(w * 1.04), outflowInr: Math.round(w * 0.71), netInr: Math.round(w * 0.33) },
      { period: 'Wk 3', inflowInr: Math.round(w * 0.96), outflowInr: Math.round(w * 0.68), netInr: Math.round(w * 0.28) },
      { period: 'Wk 4', inflowInr: Math.round(w * 1.18), outflowInr: Math.round(w * 0.74), netInr: Math.round(w * 0.44) },
    ];
  }
  if (timeframe === '90D') {
    return [
      { period: 'Month 1', inflowInr: Math.round(base * 0.86), outflowInr: Math.round(base * 0.64), netInr: Math.round(base * 0.22) },
      { period: 'Month 2', inflowInr: Math.round(base * 0.95), outflowInr: Math.round(base * 0.69), netInr: Math.round(base * 0.26) },
      { period: 'Current', inflowInr: Math.round(base * 1.08), outflowInr: Math.round(base * 0.72), netInr: Math.round(base * 0.36) },
    ];
  }
  return [
    { period: 'Q1', inflowInr: Math.round(base * 2.4), outflowInr: Math.round(base * 1.78), netInr: Math.round(base * 0.62) },
    { period: 'Q2', inflowInr: Math.round(base * 2.75), outflowInr: Math.round(base * 1.98), netInr: Math.round(base * 0.77) },
    { period: 'Q3', inflowInr: Math.round(base * 3.05), outflowInr: Math.round(base * 2.12), netInr: Math.round(base * 0.93) },
    { period: 'Q4*', inflowInr: Math.round(base * 3.35), outflowInr: Math.round(base * 2.28), netInr: Math.round(base * 1.07) },
  ];
}

export function buildBiSummary(input: {
  timeframe: TimeframeKey;
  deals: BiDealInput[];
  goals: BiGoalInput[];
  channels: BiChannelInput[];
  invoices: BiInvoiceInput[];
  monthlyTargetInr: number;
  monthlyActualInr: number;
  completedTasks: number;
  totalTasks: number;
}): BiSummaryPayload {
  const openDeals = input.deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const wonDeals = input.deals.filter((d) => d.stage === 'won');
  const totalOpenPipelineInr = openDeals.reduce((sum, d) => sum + d.valueInr, 0);
  const weightedPipelineInr = Math.round(
    openDeals.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0),
  );
  const wonValueInr = wonDeals.reduce((sum, d) => sum + d.valueInr, 0);

  const forecast = computeMultiScenarioForecast({
    monthlyBaselineInr: input.monthlyActualInr,
    weightedPipelineInr,
    monthlyTargetInr: input.monthlyTargetInr,
  });

  const funnel = computePipelineFunnel(input.deals);
  const goalProgress = input.goals.map((g) => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.actual / g.target) * 100)) : 0;
    const pace: 'ahead' | 'on_track' | 'behind' = pct >= 85 ? 'ahead' : pct >= 60 ? 'on_track' : 'behind';
    return { id: g.id, label: g.label, pct, target: g.target, actual: g.actual, pace };
  });

  const channelComparison = input.channels.map((c) => ({
    channel: c.channel,
    sent: c.sent,
    replies: c.replies,
    meetings: c.meetings,
    replyRatePct: c.sent > 0 ? Math.round((c.replies / c.sent) * 100) : 0,
    meetingRatePct: c.sent > 0 ? Math.round((c.meetings / c.sent) * 100) : 0,
  }));

  const anomalies = detectBusinessAnomalies({
    deals: input.deals,
    invoices: input.invoices,
    monthlyTargetInr: input.monthlyTargetInr,
    monthlyActualInr: input.monthlyActualInr,
    channels: input.channels,
    completedTasks: input.completedTasks,
    totalTasks: input.totalTasks,
  });

  const totalOutreach = input.channels.reduce((sum, c) => sum + c.sent, 0);
  const totalMeetings = input.channels.reduce((sum, c) => sum + c.meetings, 0);

  return {
    timeframe: input.timeframe,
    weightedPipelineInr,
    totalOpenPipelineInr,
    wonValueInr,
    forecast90dInr: forecast.totals90d,
    revenueTrend: buildRevenueTrend(input.timeframe, input.monthlyActualInr),
    forecastSeries: forecast.series,
    funnel,
    goalProgress,
    channelComparison,
    anomalies,
    heatmap: buildExecutionHeatmap(input.completedTasks, totalOutreach, totalMeetings),
  };
}

export interface ExtractedMeetingIntelligence {
  summary: string;
  decisions: string[];
  actions: Array<{
    id: string;
    title: string;
    owner: string;
    category: 'followup' | 'proposal' | 'decision' | 'outreach' | 'risk';
    dueHint: string;
    priority: 1 | 2 | 3;
  }>;
  risks: string[];
  followUpDraft: string;
  sourceMode: 'gemini' | 'deterministic_parser';
  confidenceScore: number;
}

export function extractMeetingIntelligenceDeterministic(
  rawNotes: string,
  companyName?: string,
  operatorName = 'Operator',
): ExtractedMeetingIntelligence {
  const lines = rawNotes
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((line) => line.length >= 8);

  const decisions: string[] = [];
  const risks: string[] = [];
  const actions: ExtractedMeetingIntelligence['actions'] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    const isDecision = /(^confirmed\b|^decided\b|^agreed\b|^approved\b|finaliz|sign-?off|budget locked)/.test(lower);
    const isRisk = /(^risk:|risk|delay|blocker|concern|pending|overdue|issue|hold|waiting|objection)/.test(lower);
    const isAction =
      /(^(send|share|follow\s?up|call|schedule|prepare|quote|revise|check|review|deliver|dispatch|submit)\b|\b(send|share|follow\s?up|call|schedule|prepare|revise|submit)\b)/.test(
        lower,
      ) && !/^(confirmed|decided|agreed|approved|risk:)\b/.test(lower);

    if (isDecision) {
      decisions.push(line);
    }
    if (isRisk) {
      risks.push(line);
    }
    if (isAction) {
      const category: ExtractedMeetingIntelligence['actions'][number]['category'] = /proposal|quote|boq|pricing/.test(
        lower,
      )
        ? 'proposal'
        : /risk|delay|blocker|overdue/.test(lower)
          ? 'risk'
          : /call|email|whatsapp|message|intro/.test(lower)
            ? 'outreach'
            : /decid|approve|sign/.test(lower)
              ? 'decision'
              : 'followup';

      const dueHint = /today|eod|asap|urgent/.test(lower)
        ? 'Today'
        : /tomorrow/.test(lower)
          ? 'Tomorrow'
          : /friday|week/.test(lower)
            ? 'This week'
            : 'Within 48 hours';

      actions.push({
        id: `mact-${actions.length + 1}-${line.slice(0, 8).replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
        title: line.length > 120 ? `${line.slice(0, 117)}…` : line,
        owner: operatorName,
        category,
        dueHint,
        priority: /today|urgent|asap|blocker|proposal/.test(lower) ? 1 : 2,
      });
    }
  }

  if (actions.length === 0 && lines.length > 0) {
    actions.push({
      id: 'mact-1-followup',
      title: `Send recap and next-step confirmation to ${companyName || 'stakeholders'}`,
      owner: operatorName,
      category: 'followup',
      dueHint: 'Within 24 hours',
      priority: 1,
    });
  }

  const summary =
    lines.length === 0
      ? 'No meeting details were provided.'
      : `Captured ${lines.length} note segments${companyName ? ` for ${companyName}` : ''}: ${decisions.length} key decision(s), ${actions.length} actionable next step(s), and ${risks.length} risk flag(s).`;

  const followUpDraft = [
    `Subject: Recap & Next Steps${companyName ? ` — ${companyName}` : ''}`,
    '',
    'Thank you for the productive discussion today. Here is a crisp recap of our agreed next steps:',
    ...actions.slice(0, 4).map((a, idx) => `${idx + 1}. ${a.title} (${a.dueHint})`),
    '',
    decisions.length > 0 ? `Confirmed decisions: ${decisions.slice(0, 2).join(' ')}` : '',
    'Please let us know if anything should be adjusted before we proceed.',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    summary,
    decisions: decisions.slice(0, 6),
    actions: actions.slice(0, 8),
    risks: risks.slice(0, 5),
    followUpDraft,
    sourceMode: 'deterministic_parser',
    confidenceScore: Math.min(92, 68 + Math.min(20, actions.length * 4 + decisions.length * 4)),
  };
}
