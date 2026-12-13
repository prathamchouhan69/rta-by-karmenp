/* Pure financial summary aggregation for the Dashboard revenue-tracking KPI row.
 * Zero React or DOM dependencies so calculations are deterministic and unit-testable. */
import type { LedgerInvoice, Tone, WorkspaceSnapshot } from '../../types';

export type RevenueRange = '1M' | '3M' | 'YTD';

export interface RevenueMetricSummary {
  amountLakhs: number;
  targetLakhs: number;
  formattedValue: string;
  formattedTarget: string;
  attainmentPct: number;
  deltaLabel: string;
  deltaPositive: boolean | null;
  caption: string;
  tone: Tone;
  spark: number[];
}

export interface CollectionMetricSummary {
  collectedInr: number;
  billedInr: number;
  formattedValue: string;
  formattedBilled: string;
  collectionRatePct: number;
  paidCount: number;
  activeCount: number;
  caption: string;
  tone: Tone;
}

export interface PipelineMetricSummary {
  openInr: number;
  overdueInr: number;
  formattedOpen: string;
  formattedOverdue: string;
  overdueSharePct: number;
  openCount: number;
  overdueCount: number;
  caption: string;
  tone: Tone;
}

export interface CashflowMetricSummary {
  netLakhs: number;
  inflowLakhs: number;
  outflowLakhs: number;
  formattedNet: string;
  formattedInflow: string;
  formattedOutflow: string;
  marginPct: number;
  deltaLabel: string;
  deltaPositive: boolean | null;
  caption: string;
  tone: Tone;
  spark: number[];
}

export interface FinancialSummaryModel {
  range: RevenueRange;
  periodLabel: string;
  hasRevenueData: boolean;
  revenue: RevenueMetricSummary;
  collected: CollectionMetricSummary;
  pipeline: PipelineMetricSummary;
  netCash: CashflowMetricSummary;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseAmount(raw: string | number | undefined): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^0-9.-]/g, '');
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}

function groupIndianInteger(whole: number): string {
  const digits = String(Math.round(Math.abs(whole)));
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const pairs: string[] = [];
  for (let i = rest.length; i > 0; i -= 2) {
    pairs.unshift(rest.slice(Math.max(0, i - 2), i));
  }
  return `${pairs.join(',')},${lastThree}`;
}

/** Formats a value already expressed in ₹ Lakhs into compact Indian notation. */
export function formatLakhsInr(lakhs: number): string {
  if (!Number.isFinite(lakhs) || Math.abs(lakhs) < 0.005) return '₹0';
  const sign = lakhs < 0 ? '-' : '';
  const abs = Math.abs(lakhs);
  if (abs >= 100) {
    return `${sign}₹${round2(abs / 100).toFixed(2)} Cr`;
  }
  if (abs >= 1) {
    return `${sign}₹${round1(abs).toFixed(1)} L`;
  }
  const rupees = Math.round(abs * 100000);
  return `${sign}₹${groupIndianInteger(rupees)}`;
}

/** Formats a raw INR amount into compact Indian notation (Cr / L / K / ₹). */
export function formatCompactInr(amountInr: number): string {
  if (!Number.isFinite(amountInr) || Math.abs(amountInr) < 0.5) return '₹0';
  const sign = amountInr < 0 ? '-' : '';
  const abs = Math.abs(amountInr);
  if (abs >= 10_000_000) {
    return `${sign}₹${round2(abs / 10_000_000).toFixed(2)} Cr`;
  }
  if (abs >= 100_000) {
    return `${sign}₹${round1(abs / 100_000).toFixed(1)} L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${round1(abs / 1_000).toFixed(1)} K`;
  }
  return `${sign}₹${groupIndianInteger(abs)}`;
}

function sliceWindow<T>(rows: readonly T[], range: RevenueRange): T[] {
  if (rows.length === 0) return [];
  if (range === '1M') return rows.slice(-1);
  if (range === '3M') return rows.slice(-3);
  return [...rows];
}

function slicePreviousWindow<T>(rows: readonly T[], range: RevenueRange): T[] {
  if (range === '1M') {
    return rows.length >= 2 ? rows.slice(-2, -1) : [];
  }
  if (range === '3M') {
    if (rows.length < 4) return [];
    const end = rows.length - 3;
    return rows.slice(Math.max(0, end - 3), end);
  }
  return [];
}

function describePeriod(months: string[], range: RevenueRange): string {
  if (months.length === 0) {
    return range === '1M' ? 'Latest month' : range === '3M' ? 'Last 3 months' : 'Year to date';
  }
  if (months.length === 1) return months[0];
  return `${months[0]} – ${months[months.length - 1]}`;
}

function formatPctDelta(current: number, previous: number, suffix: string): { label: string; positive: boolean | null } {
  if (!Number.isFinite(previous) || Math.abs(previous) < 0.001) {
    return { label: suffix, positive: null };
  }
  const pct = round1(((current - previous) / Math.abs(previous)) * 100);
  const sign = pct > 0 ? '+' : '';
  return {
    label: `${sign}${pct.toFixed(1)}% ${suffix}`,
    positive: pct >= 0,
  };
}

function summarizeInvoices(invoices: readonly LedgerInvoice[]): {
  collected: CollectionMetricSummary;
  pipeline: PipelineMetricSummary;
} {
  const active = invoices.filter((inv) => inv.status !== 'draft' && inv.status !== 'void');
  let billedInr = 0;
  let collectedInr = 0;
  let openInr = 0;
  let overdueInr = 0;
  let paidCount = 0;
  let openCount = 0;
  let overdueCount = 0;

  for (const inv of active) {
    const amount = Math.max(0, parseAmount(inv.amount));
    const balance = Math.max(0, Math.min(amount, parseAmount(inv.balance)));
    billedInr += amount;

    if (inv.status === 'paid' || balance <= 0.01) {
      collectedInr += amount;
      paidCount += 1;
    } else {
      collectedInr += Math.max(0, amount - balance);
      openInr += balance;
      openCount += 1;
      if (inv.status === 'overdue') {
        overdueInr += balance;
        overdueCount += 1;
      }
    }
  }

  const collectionRatePct = billedInr > 0 ? round1((collectedInr / billedInr) * 100) : 0;
  const overdueSharePct = openInr > 0 ? round1((overdueInr / openInr) * 100) : 0;

  const collectedTone: Tone =
    active.length === 0 ? 'neutral' : collectionRatePct >= 70 ? 'sage' : collectionRatePct >= 40 ? 'cyan' : 'amber';

  const pipelineTone: Tone =
    overdueCount > 0 ? 'rose' : openCount > 0 ? 'amber' : 'sage';

  return {
    collected: {
      collectedInr,
      billedInr,
      formattedValue: formatCompactInr(collectedInr),
      formattedBilled: formatCompactInr(billedInr),
      collectionRatePct,
      paidCount,
      activeCount: active.length,
      caption:
        active.length > 0
          ? `${paidCount} of ${active.length} active invoices settled`
          : 'No billed invoices in ledger',
      tone: collectedTone,
    },
    pipeline: {
      openInr,
      overdueInr,
      formattedOpen: formatCompactInr(openInr),
      formattedOverdue: formatCompactInr(overdueInr),
      overdueSharePct,
      openCount,
      overdueCount,
      caption:
        overdueCount > 0
          ? `${overdueCount} overdue (${formatCompactInr(overdueInr)}) · ${openCount} open`
          : openCount > 0
            ? `${openCount} open · 0 overdue`
            : 'All billed invoices settled',
      tone: pipelineTone,
    },
  };
}

export function buildFinancialSummary(
  snapshot: Pick<WorkspaceSnapshot, 'revenue' | 'cashflow' | 'invoices'>,
  range: RevenueRange,
): FinancialSummaryModel {
  const revenueRows = snapshot.revenue ?? [];
  const cashflowRows = snapshot.cashflow ?? [];
  const invoices = snapshot.invoices ?? [];

  const activeRevRows = sliceWindow(revenueRows, range);
  const prevRevRows = slicePreviousWindow(revenueRows, range);

  const amountLakhs = round2(activeRevRows.reduce((sum, row) => sum + (row.revenue || 0), 0));
  const targetLakhs = round2(activeRevRows.reduce((sum, row) => sum + (row.target || 0), 0));
  const attainmentPct = targetLakhs > 0 ? round1((amountLakhs / targetLakhs) * 100) : 0;

  let revDelta: { label: string; positive: boolean | null };
  if (range === '1M' && prevRevRows.length === 1) {
    revDelta = formatPctDelta(amountLakhs, prevRevRows[0].revenue, `vs ${prevRevRows[0].month}`);
  } else if (range === '3M' && prevRevRows.length > 0) {
    const prevSum = prevRevRows.reduce((sum, row) => sum + (row.revenue || 0), 0);
    const prevLabel =
      prevRevRows.length === 1
        ? prevRevRows[0].month
        : `${prevRevRows[0].month}–${prevRevRows[prevRevRows.length - 1].month}`;
    revDelta = formatPctDelta(amountLakhs, prevSum, `vs ${prevLabel}`);
  } else if (activeRevRows.length > 0) {
    const monthlyAvg = amountLakhs / activeRevRows.length;
    revDelta = { label: `${formatLakhsInr(monthlyAvg)}/mo avg`, positive: null };
  } else {
    revDelta = { label: 'Awaiting ledger sync', positive: null };
  }

  const revTone: Tone =
    activeRevRows.length === 0
      ? 'neutral'
      : attainmentPct >= 100
        ? 'cyan'
        : attainmentPct >= 85
          ? 'violet'
          : 'amber';

  const activeCashRows = sliceWindow(cashflowRows, range);
  const prevCashRows = slicePreviousWindow(cashflowRows, range);

  const inflowLakhs = round2(activeCashRows.reduce((sum, row) => sum + (row.inflow || 0), 0));
  const outflowLakhs = round2(activeCashRows.reduce((sum, row) => sum + (row.outflow || 0), 0));
  const netLakhs = round2(activeCashRows.reduce((sum, row) => sum + (row.net ?? (row.inflow - row.outflow)), 0));
  const marginPct = inflowLakhs > 0 ? round1((netLakhs / inflowLakhs) * 100) : 0;

  let cashDelta: { label: string; positive: boolean | null };
  if (range === '1M' && prevCashRows.length === 1) {
    const prevNet = prevCashRows[0].net ?? (prevCashRows[0].inflow - prevCashRows[0].outflow);
    cashDelta = formatPctDelta(netLakhs, prevNet, `vs ${prevCashRows[0].month}`);
  } else if (range === '3M' && prevCashRows.length > 0) {
    const prevNet = prevCashRows.reduce((sum, row) => sum + (row.net ?? (row.inflow - row.outflow)), 0);
    cashDelta = formatPctDelta(netLakhs, prevNet, 'vs prior 3M');
  } else {
    cashDelta = {
      label: inflowLakhs > 0 ? `${marginPct.toFixed(1)}% cash margin` : 'No cashflow series',
      positive: inflowLakhs > 0 ? netLakhs >= 0 : null,
    };
  }

  const cashTone: Tone =
    activeCashRows.length === 0 ? 'neutral' : netLakhs >= 0 ? 'sage' : 'rose';

  const { collected, pipeline } = summarizeInvoices(invoices);
  const periodLabel = describePeriod(
    activeRevRows.length > 0 ? activeRevRows.map((r) => r.month) : activeCashRows.map((r) => r.month),
    range,
  );

  return {
    range,
    periodLabel,
    hasRevenueData: activeRevRows.length > 0,
    revenue: {
      amountLakhs,
      targetLakhs,
      formattedValue: formatLakhsInr(amountLakhs),
      formattedTarget: formatLakhsInr(targetLakhs),
      attainmentPct,
      deltaLabel: revDelta.label,
      deltaPositive: revDelta.positive,
      caption:
        targetLakhs > 0
          ? `${attainmentPct.toFixed(1)}% of ${formatLakhsInr(targetLakhs)} target`
          : 'No revenue target set',
      tone: revTone,
      spark: revenueRows.map((row) => row.revenue),
    },
    collected,
    pipeline,
    netCash: {
      netLakhs,
      inflowLakhs,
      outflowLakhs,
      formattedNet: formatLakhsInr(netLakhs),
      formattedInflow: formatLakhsInr(inflowLakhs),
      formattedOutflow: formatLakhsInr(outflowLakhs),
      marginPct,
      deltaLabel: cashDelta.label,
      deltaPositive: cashDelta.positive,
      caption:
        inflowLakhs > 0
          ? `In ${formatLakhsInr(inflowLakhs)} · Out ${formatLakhsInr(outflowLakhs)}`
          : 'Awaiting bank & cashflow sync',
      tone: cashTone,
      spark: cashflowRows.map((row) => row.net),
    },
  };
}
