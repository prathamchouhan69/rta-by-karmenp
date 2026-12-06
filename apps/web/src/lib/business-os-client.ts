import type { FluxCommandState } from './flux-command-types';
import type { WorkspaceSnapshot } from '../app/types';

export type BiTimeframe = '30D' | '90D' | 'YTD';
export type ForecastScenario = 'conservative' | 'base' | 'upside';

export interface BiForecastPoint {
  period: string;
  kind: 'actual' | 'forecast';
  actualInr: number | null;
  conservativeInr: number;
  baseInr: number;
  upsideInr: number;
}

export interface BiFunnelStage {
  stage: string;
  stageKey: 'discovery' | 'qualified' | 'proposal' | 'negotiation' | 'won';
  count: number;
  totalInr: number;
  weightedInr: number;
  conversionPct: number;
}

export interface BiAnomalyItem {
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

export interface BiHeatmapCell {
  weekIndex: number;
  dayIndex: number;
  label: string;
  count: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface BiSummaryData {
  timeframe: BiTimeframe;
  weightedPipelineInr: number;
  totalOpenPipelineInr: number;
  wonValueInr: number;
  forecast90dInr: Record<ForecastScenario, number>;
  revenueTrend: Array<{ period: string; inflowInr: number; outflowInr: number; netInr: number }>;
  forecastSeries: BiForecastPoint[];
  funnel: BiFunnelStage[];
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
  anomalies: BiAnomalyItem[];
  heatmap: BiHeatmapCell[];
}

export interface ExecutiveQaResponse {
  answer: string;
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  citations: string[];
  unknowns: string[];
  recommendedActions: string[];
  sourceMode: 'gemini' | 'grounded_analytics';
}

export interface ForecastCommentary {
  narrative: string;
  keyDrivers: string[];
  sourceMode: 'gemini' | 'grounded_analytics';
}

export interface ExtractedMeetingAction {
  id: string;
  title: string;
  owner: string;
  category: 'followup' | 'proposal' | 'decision' | 'outreach' | 'risk';
  dueHint: string;
  priority: 1 | 2 | 3;
}

export interface ExtractedMeetingResult {
  summary: string;
  decisions: string[];
  actions: ExtractedMeetingAction[];
  risks: string[];
  followUpDraft: string;
  sourceMode: 'gemini' | 'deterministic_parser';
  confidenceScore: number;
}

export interface StoredMeetingRecord {
  id: string;
  persistedId?: number | null;
  title: string;
  companyName: string;
  date: string;
  rawNotes: string;
  extracted: ExtractedMeetingResult;
  approvedActionIds: string[];
  approvalStatus: 'pending_review' | 'approved';
}

const OFFLINE_QUEUE_KEY = 'karm_business_os_offline_queue_v1';
const MEETINGS_CACHE_KEY = 'karm_business_os_meetings_v1';
const LAST_SYNC_KEY = 'karm_business_os_last_sync_v1';

export interface OfflineSyncMutation {
  id: string;
  createdAt: string;
  kind: 'snapshot_sync' | 'meeting_approve';
  payload: Record<string, unknown>;
}

export function loadOfflineQueue(): OfflineSyncMutation[] {
  try {
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineSyncMutation[]): void {
  try {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    /* ignore quota errors */
  }
}

export function enqueueOfflineMutation(
  kind: OfflineSyncMutation['kind'],
  payload: Record<string, unknown>,
): OfflineSyncMutation[] {
  const next: OfflineSyncMutation[] = [
    ...loadOfflineQueue(),
    {
      id: `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      kind,
      payload,
    },
  ];
  saveOfflineQueue(next);
  return next;
}

export function getLastSyncTimestamp(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

export function setLastSyncTimestamp(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNC_KEY, iso);
  } catch {
    /* ignore */
  }
}

export function loadCachedMeetings(): StoredMeetingRecord[] {
  try {
    const raw = localStorage.getItem(MEETINGS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCachedMeetings(records: StoredMeetingRecord[]): void {
  try {
    localStorage.setItem(MEETINGS_CACHE_KEY, JSON.stringify(records.slice(0, 25)));
  } catch {
    /* ignore */
  }
}

export function buildBiRequestPayload(
  timeframe: BiTimeframe,
  cmd: FluxCommandState,
  workspace?: WorkspaceSnapshot,
) {
  const invoices = (workspace?.invoices ?? []).map((inv) => ({
    id: inv.id,
    customer: inv.customer,
    balance: Number.parseFloat(inv.balance || '0') || 0,
    status: inv.status,
    dueDate: inv.dueDate,
  }));

  const completedTasks = cmd.dailyPlan.actions.filter((a) => a.completed).length;
  const totalTasks = cmd.dailyPlan.actions.length;

  const goals = [
    {
      id: 'goal-monthly-rev',
      label: 'Monthly Revenue',
      target: cmd.monthlyPlan.revenueTargetInr,
      actual: cmd.monthlyPlan.revenueActualInr,
      unit: 'INR' as const,
    },
    {
      id: 'goal-weekly-sales',
      label: 'Weekly Sales Target',
      target: cmd.weeklyPlan.salesTargetInr,
      actual: cmd.weeklyPlan.salesActualInr,
      unit: 'INR' as const,
    },
    {
      id: 'goal-meetings',
      label: 'Monthly Meetings',
      target: cmd.monthlyPlan.meetingsTarget,
      actual: cmd.monthlyPlan.meetingsActual,
      unit: 'count' as const,
    },
    {
      id: 'goal-outreach',
      label: 'Weekly Outreach',
      target: cmd.weeklyPlan.outreachTarget,
      actual: cmd.weeklyPlan.outreachActual,
      unit: 'count' as const,
    },
  ];

  return {
    timeframe,
    deals: cmd.deals.map((d) => ({
      id: d.id,
      companyName: d.companyName,
      title: d.title,
      stage: d.stage,
      valueInr: d.valueInr,
      probability: d.probability,
      momentum: d.momentum,
      lastActivityDate: d.lastActivityDate,
      riskFlag: d.riskFlag,
    })),
    goals,
    channels: cmd.funnel.channelPerformance,
    invoices,
    monthlyTargetInr: cmd.monthlyPlan.revenueTargetInr,
    monthlyActualInr: cmd.monthlyPlan.revenueActualInr,
    completedTasks,
    totalTasks,
  };
}

export function computeLocalBiSummary(
  timeframe: BiTimeframe,
  cmd: FluxCommandState,
  workspace?: WorkspaceSnapshot,
): BiSummaryData {
  const payload = buildBiRequestPayload(timeframe, cmd, workspace);
  const openDeals = payload.deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const wonDeals = payload.deals.filter((d) => d.stage === 'won');
  const totalOpenPipelineInr = openDeals.reduce((sum, d) => sum + d.valueInr, 0);
  const weightedPipelineInr = Math.round(
    openDeals.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0),
  );
  const wonValueInr = wonDeals.reduce((sum, d) => sum + d.valueInr, 0);

  const baseRun = Math.max(250_000, payload.monthlyActualInr);
  const hist1 = Math.round(baseRun * 0.86);
  const hist2 = Math.round(baseRun * 0.94);
  const hist3 = Math.round(baseRun);
  const m1Cons = Math.round(baseRun * 0.92 + weightedPipelineInr * 0.12);
  const m1Base = Math.round(baseRun * 1.04 + weightedPipelineInr * 0.22);
  const m1Up = Math.round(baseRun * 1.15 + weightedPipelineInr * 0.34);
  const m2Cons = Math.round(baseRun * 0.96 + weightedPipelineInr * 0.16);
  const m2Base = Math.round(baseRun * 1.11 + weightedPipelineInr * 0.28);
  const m2Up = Math.round(baseRun * 1.24 + weightedPipelineInr * 0.42);
  const m3Cons = Math.round(baseRun * 1.01 + weightedPipelineInr * 0.18);
  const m3Base = Math.round(baseRun * 1.18 + weightedPipelineInr * 0.33);
  const m3Up = Math.round(baseRun * 1.34 + weightedPipelineInr * 0.48);

  const forecastSeries: BiForecastPoint[] = [
    { period: 'M-2', kind: 'actual', actualInr: hist1, conservativeInr: hist1, baseInr: hist1, upsideInr: hist1 },
    { period: 'M-1', kind: 'actual', actualInr: hist2, conservativeInr: hist2, baseInr: hist2, upsideInr: hist2 },
    { period: 'Now', kind: 'actual', actualInr: hist3, conservativeInr: hist3, baseInr: hist3, upsideInr: hist3 },
    { period: 'M+1', kind: 'forecast', actualInr: null, conservativeInr: m1Cons, baseInr: m1Base, upsideInr: m1Up },
    { period: 'M+2', kind: 'forecast', actualInr: null, conservativeInr: m2Cons, baseInr: m2Base, upsideInr: m2Up },
    { period: 'M+3', kind: 'forecast', actualInr: null, conservativeInr: m3Cons, baseInr: m3Base, upsideInr: m3Up },
  ];

  const stages: Array<{ key: BiFunnelStage['stageKey']; label: string }> = [
    { key: 'discovery', label: 'Discovery' },
    { key: 'qualified', label: 'Qualified' },
    { key: 'proposal', label: 'Proposal' },
    { key: 'negotiation', label: 'Negotiation' },
    { key: 'won', label: 'Won' },
  ];
  const activeCount = Math.max(1, payload.deals.filter((d) => d.stage !== 'lost').length);
  const funnel: BiFunnelStage[] = stages.map(({ key, label }) => {
    const matched = payload.deals.filter((d) => d.stage === key);
    const totalInr = matched.reduce((sum, d) => sum + d.valueInr, 0);
    const weightedInr = matched.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0);
    return {
      stage: label,
      stageKey: key,
      count: matched.length,
      totalInr: Math.round(totalInr),
      weightedInr: Math.round(weightedInr),
      conversionPct: Math.round((matched.length / activeCount) * 100),
    };
  });

  const goalProgress = payload.goals.map((g) => {
    const pct = g.target > 0 ? Math.min(100, Math.round((g.actual / g.target) * 100)) : 0;
    const pace: 'ahead' | 'on_track' | 'behind' = pct >= 85 ? 'ahead' : pct >= 60 ? 'on_track' : 'behind';
    return { id: g.id, label: g.label, pct, target: g.target, actual: g.actual, pace };
  });

  const channelComparison = payload.channels.map((c) => ({
    ...c,
    replyRatePct: c.sent > 0 ? Math.round((c.replies / c.sent) * 100) : 0,
    meetingRatePct: c.sent > 0 ? Math.round((c.meetings / c.sent) * 100) : 0,
  }));

  const anomalies: BiAnomalyItem[] = [];
  const stalled = openDeals.filter((d) => d.momentum === 'stalling' || d.momentum === 'at_risk' || Boolean(d.riskFlag));
  if (stalled.length > 0) {
    const sum = stalled.reduce((acc, d) => acc + d.valueInr, 0);
    anomalies.push({
      id: 'anom-stalled-deals',
      severity: sum >= 2_500_000 ? 'critical' : 'warning',
      category: 'pipeline',
      title: `${stalled.length} deal${stalled.length > 1 ? 's' : ''} showing stall or risk signals`,
      detail: `${stalled.map((d) => d.companyName).slice(0, 3).join(', ')} represent ₹${(sum / 100_000).toFixed(1)}L requiring intervention.`,
      impactInr: sum,
      evidence: stalled.map((d) => `${d.companyName} (${d.stage})`),
      recommendedAction: 'Review risk flags and confirm executive follow-up within 48h.',
      routeTarget: 'sales',
    });
  }

  const overdueInv = payload.invoices.filter((i) => i.status === 'overdue' && i.balance > 0);
  if (overdueInv.length > 0) {
    const sum = overdueInv.reduce((acc, i) => acc + i.balance, 0);
    anomalies.push({
      id: 'anom-overdue-ar',
      severity: sum >= 1_500_000 ? 'critical' : 'warning',
      category: 'receivables',
      title: `${overdueInv.length} overdue invoice${overdueInv.length > 1 ? 's' : ''} impacting cash`,
      detail: `₹${(sum / 100_000).toFixed(1)}L past due across ${overdueInv.slice(0, 2).map((i) => i.customer).join(' & ')}.`,
      impactInr: sum,
      evidence: overdueInv.slice(0, 3).map((i) => `${i.customer}: ₹${(i.balance / 100_000).toFixed(1)}L`),
      recommendedAction: 'Escalate collection follow-up before next material dispatch.',
      routeTarget: 'money',
    });
  }

  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const totalOutreach = payload.channels.reduce((sum, c) => sum + c.sent, 0);
  const totalMeetings = payload.channels.reduce((sum, c) => sum + c.meetings, 0);
  const seed = Math.max(1, payload.completedTasks * 3 + totalOutreach + totalMeetings * 2);
  const heatmap: BiHeatmapCell[] = [];
  for (let w = 0; w < 12; w += 1) {
    for (let d = 0; d < 7; d += 1) {
      const weekendDip = d >= 5 ? 0.35 : 1;
      const count = Math.max(0, Math.round(((w * 7 + d * 11 + seed) % 9) * weekendDip + (w >= 9 ? 1.5 : 0)));
      const intensity: 0 | 1 | 2 | 3 | 4 = count === 0 ? 0 : count <= 2 ? 1 : count <= 4 ? 2 : count <= 7 ? 3 : 4;
      heatmap.push({ weekIndex: w, dayIndex: d, label: `W${w + 1} · ${days[d]}: ${count} actions`, count, intensity });
    }
  }

  const trendBase = Math.max(400_000, payload.monthlyActualInr);
  const revenueTrend =
    timeframe === '30D'
      ? [
          { period: 'Wk 1', inflowInr: Math.round((trendBase / 4) * 0.88), outflowInr: Math.round((trendBase / 4) * 0.62), netInr: Math.round((trendBase / 4) * 0.26) },
          { period: 'Wk 2', inflowInr: Math.round((trendBase / 4) * 1.04), outflowInr: Math.round((trendBase / 4) * 0.71), netInr: Math.round((trendBase / 4) * 0.33) },
          { period: 'Wk 3', inflowInr: Math.round((trendBase / 4) * 0.96), outflowInr: Math.round((trendBase / 4) * 0.68), netInr: Math.round((trendBase / 4) * 0.28) },
          { period: 'Wk 4', inflowInr: Math.round((trendBase / 4) * 1.18), outflowInr: Math.round((trendBase / 4) * 0.74), netInr: Math.round((trendBase / 4) * 0.44) },
        ]
      : timeframe === '90D'
        ? [
            { period: 'Month 1', inflowInr: Math.round(trendBase * 0.86), outflowInr: Math.round(trendBase * 0.64), netInr: Math.round(trendBase * 0.22) },
            { period: 'Month 2', inflowInr: Math.round(trendBase * 0.95), outflowInr: Math.round(trendBase * 0.69), netInr: Math.round(trendBase * 0.26) },
            { period: 'Current', inflowInr: Math.round(trendBase * 1.08), outflowInr: Math.round(trendBase * 0.72), netInr: Math.round(trendBase * 0.36) },
          ]
        : [
            { period: 'Q1', inflowInr: Math.round(trendBase * 2.4), outflowInr: Math.round(trendBase * 1.78), netInr: Math.round(trendBase * 0.62) },
            { period: 'Q2', inflowInr: Math.round(trendBase * 2.75), outflowInr: Math.round(trendBase * 1.98), netInr: Math.round(trendBase * 0.77) },
            { period: 'Q3', inflowInr: Math.round(trendBase * 3.05), outflowInr: Math.round(trendBase * 2.12), netInr: Math.round(trendBase * 0.93) },
            { period: 'Q4*', inflowInr: Math.round(trendBase * 3.35), outflowInr: Math.round(trendBase * 2.28), netInr: Math.round(trendBase * 1.07) },
          ];

  return {
    timeframe,
    weightedPipelineInr,
    totalOpenPipelineInr,
    wonValueInr,
    forecast90dInr: {
      conservative: m1Cons + m2Cons + m3Cons,
      base: m1Base + m2Base + m3Base,
      upside: m1Up + m2Up + m3Up,
    },
    revenueTrend,
    forecastSeries,
    funnel,
    goalProgress,
    channelComparison,
    anomalies,
    heatmap,
  };
}

export async function fetchBiForecastWithAi(
  timeframe: BiTimeframe,
  cmd: FluxCommandState,
  workspace?: WorkspaceSnapshot,
): Promise<{ summary: BiSummaryData; commentary: ForecastCommentary }> {
  const payload = buildBiRequestPayload(timeframe, cmd, workspace);
  const res = await fetch('/api/business-os/ai/forecast', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('Unable to fetch forecast');
  const json = (await res.json()) as { ok?: boolean; summary?: BiSummaryData; commentary?: ForecastCommentary };
  if (!json.ok || !json.summary || !json.commentary) throw new Error('Invalid forecast response');
  return { summary: json.summary, commentary: json.commentary };
}

export async function askExecutiveBusinessQa(
  question: string,
  cmd: FluxCommandState,
  workspace?: WorkspaceSnapshot,
): Promise<ExecutiveQaResponse> {
  const payload = buildBiRequestPayload('90D', cmd, workspace);
  const res = await fetch('/api/business-os/ai/qa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question,
      businessName: cmd.businessName,
      monthlyTargetInr: cmd.monthlyPlan.revenueTargetInr,
      monthlyActualInr: cmd.monthlyPlan.revenueActualInr,
      deals: payload.deals,
      invoices: payload.invoices,
      channels: payload.channels,
      pendingTasks: cmd.dailyPlan.actions.filter((a) => !a.completed).map((a) => a.title).slice(0, 10),
    }),
  });
  if (!res.ok) throw new Error('Executive Q&A request failed');
  const json = (await res.json()) as { ok?: boolean; qa?: ExecutiveQaResponse };
  if (!json.ok || !json.qa) throw new Error('Invalid Q&A response');
  return json.qa;
}

export async function extractMeetingWithAi(input: {
  title: string;
  companyName?: string;
  operatorName?: string;
  rawNotes: string;
}): Promise<{ persistedId: number | null; extracted: ExtractedMeetingResult }> {
  const res = await fetch('/api/business-os/ai/meetings/extract', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, persist: true }),
  });
  if (!res.ok) throw new Error('Meeting extraction failed');
  const json = (await res.json()) as {
    ok?: boolean;
    persistedId?: number | null;
    extracted?: ExtractedMeetingResult;
  };
  if (!json.ok || !json.extracted) throw new Error('Invalid meeting extraction payload');
  return { persistedId: json.persistedId ?? null, extracted: json.extracted };
}

export async function syncBusinessOsSnapshot(
  cmd: FluxCommandState,
  summary: BiSummaryData,
): Promise<{ syncedAt: string; persisted: boolean; queued: boolean }> {
  const payload = {
    actor: cmd.operatorName,
    tasks: cmd.dailyPlan.actions.slice(0, 20).map((t) => ({
      externalId: t.id,
      title: t.title,
      category: t.category,
      priority: t.priority,
      completed: t.completed,
      dueDate: t.dueDate,
    })),
    deals: cmd.deals.slice(0, 20).map((d) => ({
      externalId: d.id,
      companyName: d.companyName,
      title: d.title,
      segment: d.segment,
      stage: d.stage,
      valueInr: d.valueInr,
      probability: d.probability,
      momentum: d.momentum,
      nextStep: d.nextStep,
    })),
    kpi: {
      periodKey: new Date().toISOString().slice(0, 10),
      cashInr: 0,
      receivablesInr: 0,
      revenueInr: cmd.monthlyPlan.revenueActualInr,
      weightedPipelineInr: summary.weightedPipelineInr,
      tasksCompleted: cmd.dailyPlan.actions.filter((a) => a.completed).length,
      outreachSent: cmd.funnel.outreachSent,
      meetingsBooked: cmd.funnel.meetingsBooked,
    },
  };

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    enqueueOfflineMutation('snapshot_sync', payload);
    return { syncedAt: new Date().toISOString(), persisted: false, queued: true };
  }

  try {
    const res = await fetch('/api/business-os/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('Sync request failed');
    const json = (await res.json()) as { syncedAt?: string; persisted?: boolean };
    const syncedAt = json.syncedAt || new Date().toISOString();
    setLastSyncTimestamp(syncedAt);
    return { syncedAt, persisted: Boolean(json.persisted), queued: false };
  } catch {
    enqueueOfflineMutation('snapshot_sync', payload);
    return { syncedAt: new Date().toISOString(), persisted: false, queued: true };
  }
}

export async function flushOfflineSyncQueue(): Promise<{ flushed: number; remaining: number }> {
  const queue = loadOfflineQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: queue.length };
  }

  const remaining: OfflineSyncMutation[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      const endpoint =
        item.kind === 'meeting_approve'
          ? `/api/business-os/meetings/${String(item.payload.meetingId ?? '0')}/approve`
          : '/api/business-os/sync';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.payload),
      });
      if (res.ok) {
        flushed += 1;
        setLastSyncTimestamp(new Date().toISOString());
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  return { flushed, remaining: remaining.length };
}
