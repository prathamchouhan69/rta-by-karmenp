/* Pure live-data transformers for the unified Home (Dashboard + Command Deck).
 * Zero React/DOM dependencies; zero fabricated placeholder telemetry. */
import type { RouteKey } from '../../nav';
import type { Tone, WorkspaceSnapshot } from '../../types';
import { formatCompactInr, type RevenueRange } from './financialSummary';

export type ReceivablesWindow = 'all' | '90d' | '30d';

export interface AllocationSegment {
  id: string;
  label: string;
  amountInr: number;
  formattedValue: string;
  sharePct: number;
  color: string;
  route: RouteKey;
  sub?: string;
}

export type WorkflowCategory = 'compliance' | 'ledger' | 'dispatch' | 'sites';

export interface WorkflowMatrixRow {
  id: string;
  code: string;
  title: string;
  category: WorkflowCategory;
  categoryLabel: string;
  status: string;
  metric: string;
  tone: Tone;
  route: RouteKey;
  sub?: string;
  itemId?: string;
}

export interface AgingBucketDatum {
  name: string;
  value: number;
  count: number;
  color: string;
}

export interface ActionInsightItem {
  id: string;
  title: string;
  detail: string;
  tone: Tone;
  route: RouteKey;
  sub?: string;
}

export interface SequencedMove {
  step: string;
  title: string;
  detail: string;
  tone: Tone;
  route: RouteKey;
  sub?: string;
  id?: string;
}

const BUCKET_META: Array<{ name: string; color: string }> = [
  { name: '0–30 days', color: 'var(--k-cyan)' },
  { name: '31–60 days', color: 'var(--k-violet)' },
  { name: '61–90 days', color: 'var(--k-amber)' },
  { name: '90+ days', color: 'var(--k-rose)' },
];

function parseAmount(raw: string | number | undefined): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^0-9.-]/g, '');
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function classifyInvoiceAgeingBucket(dueDate: string, refMs: number): string {
  const parsed = new Date(dueDate).getTime();
  if (Number.isNaN(parsed)) return '0–30 days';
  const daysPastDue = Math.floor((refMs - parsed) / 86_400_000);
  if (daysPastDue <= 30) return '0–30 days';
  if (daysPastDue <= 60) return '31–60 days';
  if (daysPastDue <= 90) return '61–90 days';
  return '90+ days';
}

export function filterReceivablesInvoices(
  invoices: WorkspaceSnapshot['invoices'],
  window: ReceivablesWindow,
  refMs: number,
  bucket?: string | null,
): WorkspaceSnapshot['invoices'] {
  const maxDays = window === '30d' ? 30 : window === '90d' ? 90 : Number.POSITIVE_INFINITY;
  return invoices.filter((invoice) => {
    if (['draft', 'paid', 'void'].includes(invoice.status) || parseAmount(invoice.balance) <= 0.01) return false;
    const dueMs = new Date(invoice.dueDate).getTime();
    if (Number.isFinite(maxDays) && (!Number.isFinite(dueMs) || Math.floor((refMs - dueMs) / 86_400_000) > maxDays)) return false;
    return !bucket || classifyInvoiceAgeingBucket(invoice.dueDate, refMs) === bucket;
  });
}

/**
 * Always returns ₹ INR amounts (never mixing invoice counts with rupee values)
 * across 'all', '90d', and '30d' windows.
 */
export function buildReceivablesAgingBuckets(
  snapshot: Pick<WorkspaceSnapshot, 'invoices' | 'receivables'>,
  window: ReceivablesWindow,
  refMs: number = Date.now(),
): { buckets: AgingBucketDatum[]; totalInr: number; invoiceCount: number } {
  const filtered = filterReceivablesInvoices(snapshot.invoices, window, refMs);

  if (window === 'all' && (snapshot.receivables?.length ?? 0) > 0 && filtered.length === 0) {
    const fallback = snapshot.receivables.map((row, idx) => ({
      name: row.name,
      value: Math.max(0, Number(row.value) || 0),
      count: 0,
      color: row.color || BUCKET_META[idx % BUCKET_META.length].color,
    }));
    return {
      buckets: fallback,
      totalInr: fallback.reduce((sum, b) => sum + b.value, 0),
      invoiceCount: 0,
    };
  }

  const colorMap = new Map((snapshot.receivables ?? []).map((r) => [r.name, r.color]));

  // For 'all' when snapshot.receivables has org-wide Zoho ageing totals larger than loaded page, keep those totals if present
  if (window === 'all' && (snapshot.receivables?.length ?? 0) > 0) {
    const bucketTotals = snapshot.receivables.reduce((sum, row) => sum + (Number(row.value) || 0), 0);
    const loadedSum = filtered.reduce((sum, inv) => sum + parseAmount(inv.balance), 0);
    if (bucketTotals >= loadedSum && bucketTotals > 0) {
      const counts = new Map<string, number>();
      for (const inv of filtered) {
        const b = classifyInvoiceAgeingBucket(inv.dueDate, refMs);
        counts.set(b, (counts.get(b) ?? 0) + 1);
      }
      const buckets = snapshot.receivables.map((row, idx) => ({
        name: row.name,
        value: Math.max(0, Number(row.value) || 0),
        count: counts.get(row.name) ?? 0,
        color: row.color || BUCKET_META[idx % BUCKET_META.length].color,
      }));
      return { buckets, totalInr: bucketTotals, invoiceCount: filtered.length };
    }
  }

  const buckets: AgingBucketDatum[] = BUCKET_META.map((meta) => {
    const matched = filtered.filter((inv) => classifyInvoiceAgeingBucket(inv.dueDate, refMs) === meta.name);
    const value = Math.round(matched.reduce((sum, inv) => sum + Math.max(0, parseAmount(inv.balance)), 0));
    return {
      name: meta.name,
      value,
      count: matched.length,
      color: colorMap.get(meta.name) ?? meta.color,
    };
  });

  return {
    buckets,
    totalInr: buckets.reduce((sum, b) => sum + b.value, 0),
    invoiceCount: filtered.length,
  };
}

/** Slices cashflow series according to the unified RevenueRange selector. */
export function filterCashflowByRange(
  cashflow: WorkspaceSnapshot['cashflow'],
  range: RevenueRange,
): WorkspaceSnapshot['cashflow'] {
  const rows = cashflow ?? [];
  if (rows.length === 0) return [];
  if (range === '1M') return rows.slice(-2); // show at least 2 points so area/line renders cleanly
  if (range === '3M') return rows.slice(-3);
  return [...rows];
}

/** Real capital allocation across receivables, payables, and active project burn. */
export function buildCapitalAllocation(
  snapshot: Pick<WorkspaceSnapshot, 'invoices' | 'bills' | 'projects'>,
): AllocationSegment[] {
  const activeInvoices = (snapshot.invoices ?? []).filter(
    (inv) => inv.status !== 'draft' && inv.status !== 'void',
  );
  const openReceivables = activeInvoices.reduce((sum, inv) => sum + Math.max(0, parseAmount(inv.balance)), 0);
  const collectedRevenue = activeInvoices.reduce((sum, inv) => {
    const amt = Math.max(0, parseAmount(inv.amount));
    const bal = Math.max(0, Math.min(amt, parseAmount(inv.balance)));
    return sum + (inv.status === 'paid' ? amt : Math.max(0, amt - bal));
  }, 0);
  const openPayables = (snapshot.bills ?? [])
    .filter((b) => b.status !== 'paid' && b.status !== 'draft')
    .reduce((sum, b) => sum + Math.max(0, parseAmount(b.balance || b.amount)), 0);

  const total = openReceivables + collectedRevenue + openPayables;
  if (total <= 0) return [];

  const toPct = (v: number) => Math.round((v / total) * 1000) / 10;

  return [
    {
      id: 'collected',
      label: 'Collected invoices',
      amountInr: collectedRevenue,
      formattedValue: formatCompactInr(collectedRevenue),
      sharePct: toPct(collectedRevenue),
      color: 'var(--k-cyan)',
      route: 'money',
      sub: 'invoices',
    },
    {
      id: 'receivables',
      label: 'Open receivables',
      amountInr: openReceivables,
      formattedValue: formatCompactInr(openReceivables),
      sharePct: toPct(openReceivables),
      color: 'var(--k-amber)',
      route: 'money',
      sub: 'invoices',
    },
    {
      id: 'payables',
      label: 'Open vendor bills',
      amountInr: openPayables,
      formattedValue: formatCompactInr(openPayables),
      sharePct: toPct(openPayables),
      color: 'var(--k-violet)',
      route: 'money',
      sub: 'bills',
    },
  ];
}

/** Real live operational matrix built solely from actual workspace records. */
export function buildWorkflowMatrix(
  snapshot: Pick<WorkspaceSnapshot, 'gates' | 'invoices' | 'dispatches' | 'projects'>,
): WorkflowMatrixRow[] {
  const rows: WorkflowMatrixRow[] = [];

  for (const gate of snapshot.gates ?? []) {
    if (gate.status === 'cleared') continue;
    rows.push({
      id: `gate-${gate.id}`,
      code: gate.reference || gate.id.toUpperCase(),
      title: gate.title,
      category: 'compliance',
      categoryLabel: 'Compliance',
      status: gate.severity === 'critical' ? 'CRITICAL' : gate.severity === 'warning' ? 'DUE SOON' : 'MONITORING',
      metric: gate.due,
      tone: gate.severity === 'critical' ? 'rose' : gate.severity === 'warning' ? 'amber' : 'cyan',
      route: 'gates',
    });
  }

  for (const inv of snapshot.invoices ?? []) {
    if (inv.status !== 'overdue' && inv.status !== 'sent') continue;
    if (parseAmount(inv.balance) <= 0.01) continue;
    rows.push({
      id: `inv-${inv.id}`,
      code: inv.number,
      title: inv.customer,
      category: 'ledger',
      categoryLabel: 'Receivables',
      status: inv.status === 'overdue' ? 'OVERDUE' : 'OPEN',
      metric: formatCompactInr(parseAmount(inv.balance)),
      tone: inv.status === 'overdue' ? 'rose' : 'amber',
      route: 'money',
      sub: 'invoice',
      itemId: inv.id,
    });
  }

  for (const disp of snapshot.dispatches ?? []) {
    if (disp.status === 'delivered') continue;
    rows.push({
      id: `disp-${disp.id}`,
      code: disp.vehicle,
      title: `${disp.from} → ${disp.to}`,
      category: 'dispatch',
      categoryLabel: 'Dispatch',
      status: disp.status.replace('_', ' ').toUpperCase(),
      metric: disp.eta || 'Active',
      tone: disp.status === 'hold' ? 'rose' : 'cyan',
      route: 'fleet',
    });
  }

  for (const proj of snapshot.projects ?? []) {
    if (proj.status === 'closing') continue;
    rows.push({
      id: `proj-${proj.id}`,
      code: proj.code,
      title: proj.name,
      category: 'sites',
      categoryLabel: 'Site',
      status: proj.status.replace('_', ' ').toUpperCase(),
      metric: `${proj.progress}% complete`,
      tone: proj.status === 'delayed' ? 'rose' : proj.status === 'at_risk' ? 'amber' : 'sage',
      route: 'projects',
      itemId: proj.id,
    });
  }

  const toneRank: Record<Tone, number> = {
    rose: 0,
    amber: 1,
    violet: 2,
    cyan: 3,
    sage: 4,
    neutral: 5,
  };

  return rows.sort((a, b) => toneRank[a.tone] - toneRank[b.tone]);
}

export interface WorkflowStatusOption {
  value: string;
  count: number;
}

export function collectWorkflowStatuses(rows: readonly WorkflowMatrixRow[]): WorkflowStatusOption[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = row.status.trim().toUpperCase();
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

export function filterWorkflowMatrix(
  rows: readonly WorkflowMatrixRow[],
  filter: {
    category: 'all' | WorkflowCategory;
    status: 'all' | string;
    query: string;
  },
): WorkflowMatrixRow[] {
  const statusNeedle = filter.status.trim().toUpperCase();
  const queryNeedle = filter.query.trim().toLowerCase();

  return rows.filter((row) => {
    if (filter.category !== 'all' && row.category !== filter.category) return false;
    if (filter.status !== 'all' && row.status.trim().toUpperCase() !== statusNeedle) return false;
    if (queryNeedle) {
      const haystack = `${row.code} ${row.title} ${row.categoryLabel} ${row.status} ${row.metric}`.toLowerCase();
      if (!haystack.includes(queryNeedle)) return false;
    }
    return true;
  });
}

/** Real insight prompts derived strictly from live workspace state. */
export function buildLiveActionInsights(
  snapshot: Pick<WorkspaceSnapshot, 'invoices' | 'gates' | 'projects' | 'insights'>,
): ActionInsightItem[] {
  const items: ActionInsightItem[] = [];
  const overdue = (snapshot.invoices ?? []).filter((inv) => inv.status === 'overdue');
  const criticalGates = (snapshot.gates ?? []).filter((g) => g.severity === 'critical' && g.status !== 'cleared');
  const delayedSites = (snapshot.projects ?? []).filter((p) => p.status === 'delayed' || p.status === 'at_risk');

  if (criticalGates.length > 0) {
    items.push({
      id: 'insight-gates',
      title: `${criticalGates.length} critical statutory gate${criticalGates.length === 1 ? '' : 's'} pending`,
      detail: criticalGates[0].title,
      tone: 'rose',
      route: 'gates',
    });
  }

  if (overdue.length > 0) {
    const overdueSum = overdue.reduce((s, inv) => s + Math.max(0, parseAmount(inv.balance)), 0);
    items.push({
      id: 'insight-overdue',
      title: `Follow up ${overdue.length} overdue invoice${overdue.length === 1 ? '' : 's'}`,
      detail: `${formatCompactInr(overdueSum)} at risk · draft reminders in Daily Copilot`,
      tone: 'amber',
      route: 'flux',
      sub: 'copilot',
    });
  }

  if (delayedSites.length > 0) {
    items.push({
      id: 'insight-sites',
      title: `${delayedSites[0].name} needs attention`,
      detail: `${delayedSites[0].progress}% complete · status ${delayedSites[0].status.replace('_', ' ')}`,
      tone: 'violet',
      route: 'projects',
    });
  }

  if (items.length === 0 && snapshot.insights?.[0]) {
    items.push({
      id: `snap-${snapshot.insights[0].id}`,
      title: snapshot.insights[0].question,
      detail: snapshot.insights[0].answer,
      tone: 'cyan',
      route: 'flux',
      sub: 'chat',
    });
  }

  return items;
}

/** Real sequenced moves for Today's Actions (zero hardcoded fictional items when live ledger is clear). */
export function buildSequencedMoves(
  snapshot: Pick<WorkspaceSnapshot, 'gates' | 'invoices' | 'projects'>,
): SequencedMove[] {
  const moves: SequencedMove[] = [];
  const criticalGate = (snapshot.gates ?? []).find((g) => g.status !== 'cleared' && g.severity === 'critical')
    ?? (snapshot.gates ?? []).find((g) => g.status !== 'cleared');
  const overdueInv = (snapshot.invoices ?? []).find((inv) => inv.status === 'overdue');
  const riskSite = (snapshot.projects ?? []).find((p) => p.status === 'delayed' || p.status === 'at_risk')
    ?? (snapshot.projects ?? [])[0];

  if (criticalGate) {
    moves.push({
      step: '01',
      title: criticalGate.title,
      detail: `${criticalGate.due} · ${criticalGate.owner}`,
      tone: criticalGate.severity === 'critical' ? 'rose' : 'amber',
      route: 'gates',
    });
  }

  if (overdueInv) {
    moves.push({
      step: String(moves.length + 1).padStart(2, '0'),
      title: `Follow up ${overdueInv.customer}`,
      detail: `${formatCompactInr(parseAmount(overdueInv.balance))} · ${overdueInv.number}`,
      tone: 'amber',
      route: 'money',
      sub: 'invoice',
      id: overdueInv.id,
    });
  }

  if (riskSite) {
    const nextMilestone = riskSite.milestones?.find((m) => !m.done);
    moves.push({
      step: String(moves.length + 1).padStart(2, '0'),
      title: `Review ${riskSite.name}`,
      detail: nextMilestone ? `${riskSite.progress}% · Next: ${nextMilestone.title}` : `${riskSite.progress}% complete`,
      tone: riskSite.status === 'delayed' ? 'rose' : 'violet',
      route: 'projects',
      id: riskSite.id,
    });
  }

  return moves;
}
