import { median } from './advanced-agents-core.ts';

// --- A1: Chief-of-Staff Day Planner (Deterministic scorer + minimal-change re-plan) ---
export interface PlannerTask {
  id: string;
  title: string;
  importance: number; // 1-5
  urgency: number; // 1-5
  effortMin: number;
  isDeadline?: boolean;
  preferredSlot?: 'morning' | 'afternoon' | 'any';
}

export interface PlannerBlock {
  taskId: string;
  title: string;
  startMin: number; // minutes since midnight IST
  endMin: number;
  score: number;
  isDeadline: boolean;
  moved?: boolean;
}

export interface DayPlanResult {
  blocks: PlannerBlock[];
  dropped: Array<{ taskId: string; title: string; reason: string }>;
  changedSummary: string[];
  icsExport: string;
  weights: { importance: number; urgency: number; effortPenalty: number };
}

function fmtMin(m: number): string {
  const hh = String(Math.floor(m / 60)).padStart(2, '0');
  const mm = String(m % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function buildDayPlan(
  tasks: PlannerTask[],
  options?: {
    startMin?: number;
    endMin?: number;
    bufferMin?: number;
    weights?: { importance: number; urgency: number; effortPenalty: number };
    previousPlan?: DayPlanResult;
  },
): DayPlanResult {
  const startMin = options?.startMin ?? 9 * 60;
  const endMin = options?.endMin ?? 19 * 60;
  const bufferMin = options?.bufferMin ?? 10;
  const weights = options?.weights ?? { importance: 1.0, urgency: 1.0, effortPenalty: 0.01 };

  const scored = tasks
    .map((t) => ({
      t,
      score: Math.round((t.importance * weights.importance * t.urgency * weights.urgency - t.effortMin * weights.effortPenalty + (t.isDeadline ? 100 : 0)) * 100) / 100,
    }))
    .sort((a, b) => b.score - a.score || a.t.id.localeCompare(b.t.id));

  let cursor = startMin;
  const blocks: PlannerBlock[] = [];
  const dropped: DayPlanResult['dropped'] = [];
  const prevById = new Map((options?.previousPlan?.blocks ?? []).map((b) => [b.taskId, b]));
  const changedSummary: string[] = [];

  for (const item of scored) {
    const dur = Math.max(15, item.t.effortMin);
    const fits = cursor + dur <= endMin;
    if (fits || item.t.isDeadline) {
      const start = cursor;
      const end = start + dur;
      const prev = prevById.get(item.t.id);
      const moved = Boolean(prev && prev.startMin !== start);
      if (moved && prev) changedSummary.push(`Moved "${item.t.title}" from ${fmtMin(prev.startMin)} to ${fmtMin(start)}.`);
      else if (options?.previousPlan && !prev) changedSummary.push(`Added "${item.t.title}" at ${fmtMin(start)}.`);
      blocks.push({ taskId: item.t.id, title: item.t.title, startMin: start, endMin: end, score: item.score, isDeadline: Boolean(item.t.isDeadline), moved });
      cursor = end + bufferMin;
    } else {
      dropped.push({ taskId: item.t.id, title: item.t.title, reason: 'Exceeded working hours; reschedule tomorrow (deadlines never dropped).' });
      changedSummary.push(`Deferred "${item.t.title}" (outside work window).`);
    }
  }

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ṚTA by KARM//Day Planner//EN',
    ...blocks.flatMap((b) => [
      'BEGIN:VEVENT',
      `UID:${b.taskId}@rta-karm`,
      `SUMMARY:${b.title.replace(/[\r\n]/g, ' ')}`,
      `DESCRIPTION:Score ${b.score} (${fmtMin(b.startMin)}-${fmtMin(b.endMin)} IST)`,
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ];

  return { blocks, dropped, changedSummary, icsExport: icsLines.join('\r\n'), weights };
}

// --- A2: Crisis War Room ---
export interface WarRoomPlan {
  incidentType: string;
  severity: 'critical' | 'high' | 'medium';
  factsKnown: string[];
  factsUnknown: string[];
  options: Array<{ title: string; pros: string; cons: string }>;
  actionPlan: Array<{ owner: string; step: string; timerMin: number }>;
  draftMessage: string;
  professionalEscalationNote: string;
  fallbackUsed: boolean;
  generatedInMs: number;
}

export function buildWarRoomPlan(input: {
  incidentType: string;
  summary: string;
  severity?: 'critical' | 'high' | 'medium';
  knownFacts?: string[];
  unknowns?: string[];
}): WarRoomPlan {
  const t0 = Date.now();
  const type = input.incidentType.trim() || 'Operational incident';
  const severity = input.severity ?? 'high';
  return {
    incidentType: type,
    severity,
    factsKnown: input.knownFacts?.length ? input.knownFacts : [`Reported event: ${input.summary}`],
    factsUnknown: input.unknowns?.length
      ? input.unknowns
      : ['Exact financial impact requires Zoho Books verification.', 'Current customer/site confirmation pending call.'],
    options: [
      { title: 'Option A: Immediate containment & backup dispatch', pros: 'Protects delivery promise and SLA.', cons: 'Higher short-term spot rate.' },
      { title: 'Option B: Negotiate revised ETA transparently', pros: 'Zero unbudgeted spend.', cons: 'May delay site schedule by 4–12 hours.' },
    ],
    actionPlan: [
      { owner: 'Operations', step: 'Confirm exact vehicle/material status and backup availability', timerMin: 10 },
      { owner: 'Customer Desk', step: 'Review and manually send status update draft (G4)', timerMin: 15 },
      { owner: 'Finance', step: 'Verify exposure against Zoho Books verbatim figures only', timerMin: 20 },
      { owner: 'Compliance / Risk', step: 'Log incident record and check if legal/insurance advice is needed', timerMin: 30 },
    ],
    draftMessage: `Namaste, we are actively managing a ${type.toLowerCase()} affecting your schedule. Our team will confirm the revised ETA shortly. — Karm Enterprises (Draft · G4 manual send required)`,
    professionalEscalationNote: 'Flux does not provide legal conclusions. Consult a qualified CA, lawyer, or insurer for claims or disputes.',
    fallbackUsed: true,
    generatedInMs: Math.max(1, Date.now() - t0),
  };
}

// --- A4: Anomaly & Fraud Sentinel ---
export interface BillRecord {
  id: string;
  vendor: string;
  billNumber: string;
  date: string;
  amountText: string; // verbatim text
  unitRate?: number;
  item?: string;
  gstin?: string;
}

export interface AnomalyFlag {
  id: string;
  rule: string;
  severity: 'high' | 'medium' | 'low';
  recordId: string;
  evidence: string;
  baseline: string;
  wording: string; // strictly neutral ("needs checking")
}

export function scanAnomalies(bills: BillRecord[], historicalItemRates: Record<string, number[]> = {}, approvalLimit = 50_000): AnomalyFlag[] {
  const flags: AnomalyFlag[] = [];
  const seenKeys = new Map<string, string>();
  const vendorDaily = new Map<string, BillRecord[]>();

  for (const b of bills) {
    const key = `${b.vendor.toLowerCase().trim()}::${b.billNumber.toLowerCase().trim()}::${b.amountText.trim()}`;
    const prevId = seenKeys.get(key);
    if (prevId) {
      flags.push({
        id: `anom-dup-${b.id}`,
        rule: 'duplicate_bill',
        severity: 'high',
        recordId: b.id,
        evidence: `Matches ${prevId} (${b.vendor}, #${b.billNumber}, ₹${b.amountText})`,
        baseline: 'Each vendor bill number & amount should appear once',
        wording: 'Possible duplicate bill — needs checking before payment.',
      });
    } else {
      seenKeys.set(key, b.id);
    }

    if (b.item && typeof b.unitRate === 'number') {
      const hist = historicalItemRates[b.item] ?? [];
      if (hist.length >= 3) {
        const med = median(hist);
        const mad = median(hist.map((v) => Math.abs(v - med))) || 1;
        const deviation = Math.abs(b.unitRate - med) / mad;
        if (deviation > 3.5) {
          flags.push({
            id: `anom-rate-${b.id}`,
            rule: 'rate_outlier_mad',
            severity: 'medium',
            recordId: b.id,
            evidence: `${b.item} billed at ₹${b.unitRate}/unit`,
            baseline: `Historical median ₹${med} (MAD ${mad})`,
            wording: 'Unit rate differs notably from recent history — needs checking.',
          });
        }
      }
    }

    const numeric = Number(b.amountText.replace(/,/g, ''));
    if (Number.isFinite(numeric) && numeric >= 10_000 && numeric % 5000 === 0) {
      flags.push({
        id: `anom-round-${b.id}`,
        rule: 'round_number_pattern',
        severity: 'low',
        recordId: b.id,
        evidence: `Amount ₹${b.amountText} is an exact multiple of ₹5,000`,
        baseline: 'Standard bills usually reflect metered tax/weight decimals',
        wording: 'Round-number invoice pattern — needs checking with weighment slip.',
      });
    }

    const dKey = `${b.vendor.toLowerCase().trim()}::${b.date}`;
    const arr = vendorDaily.get(dKey) ?? [];
    arr.push(b);
    vendorDaily.set(dKey, arr);
  }

  for (const [k, group] of vendorDaily.entries()) {
    if (group.length >= 2) {
      const nums = group.map((g) => Number(g.amountText.replace(/,/g, ''))).filter(Number.isFinite);
      const sum = nums.reduce((a, b) => a + b, 0);
      if (nums.every((n) => n < approvalLimit) && sum >= approvalLimit) {
        flags.push({
          id: `anom-split-${group[0]!.id}`,
          rule: 'split_bill_pattern',
          severity: 'medium',
          recordId: group[0]!.id,
          evidence: `${group.length} same-day bills for ${k.split('::')[0]} totalling ₹${sum.toLocaleString('en-IN')}`,
          baseline: `Approval threshold ₹${approvalLimit.toLocaleString('en-IN')}`,
          wording: 'Same-day bills sit just below threshold individually — needs checking.',
        });
      }
    }
  }

  return flags;
}

// --- A5: Rate-Card & Contract Compliance Monitor ---
export interface RateCardEntry {
  id: string;
  party: string;
  item: string;
  agreedRateText: string; // verbatim text
  paymentTermsDays: number;
  validUntil: string; // YYYY-MM-DD
  confirmed: boolean;
  sourceDate: string;
}

export interface RateDeviationAlert {
  id: string;
  type: 'vendor_above_agreed' | 'invoice_below_agreed' | 'expired_rate_card' | 'terms_mismatch';
  severity: 'high' | 'medium';
  party: string;
  item: string;
  zohoValueText: string;
  agreedValueText: string;
  sourceNote: string;
}

export function checkRateCardDeviations(
  rateCards: RateCardEntry[],
  docs: Array<{ kind: 'bill' | 'invoice'; party: string; item: string; rateText: string; paymentTermsDays?: number; docDate: string }>,
): RateDeviationAlert[] {
  const alerts: RateDeviationAlert[] = [];
  for (const doc of docs) {
    const card = rateCards.find(
      (rc) => rc.confirmed && rc.party.toLowerCase() === doc.party.toLowerCase() && rc.item.toLowerCase() === doc.item.toLowerCase(),
    );
    if (!card) continue;

    if (doc.docDate > card.validUntil) {
      alerts.push({
        id: `dev-exp-${card.id}-${doc.docDate}`,
        type: 'expired_rate_card',
        severity: 'medium',
        party: doc.party,
        item: doc.item,
        zohoValueText: doc.docDate,
        agreedValueText: card.validUntil,
        sourceNote: `Rate card ${card.id} (confirmed ${card.sourceDate})`,
      });
    }

    const zNum = Number(doc.rateText.replace(/,/g, ''));
    const aNum = Number(card.agreedRateText.replace(/,/g, ''));
    if (doc.rateText.trim() !== card.agreedRateText.trim() && Number.isFinite(zNum) && Number.isFinite(aNum)) {
      if (doc.kind === 'bill' && zNum > aNum) {
        alerts.push({
          id: `dev-high-${card.id}-${doc.docDate}`,
          type: 'vendor_above_agreed',
          severity: 'high',
          party: doc.party,
          item: doc.item,
          zohoValueText: doc.rateText,
          agreedValueText: card.agreedRateText,
          sourceNote: `Verbatim bill rate vs confirmed rate card (${card.sourceDate})`,
        });
      } else if (doc.kind === 'invoice' && zNum < aNum) {
        alerts.push({
          id: `dev-low-${card.id}-${doc.docDate}`,
          type: 'invoice_below_agreed',
          severity: 'high',
          party: doc.party,
          item: doc.item,
          zohoValueText: doc.rateText,
          agreedValueText: card.agreedRateText,
          sourceNote: `Verbatim invoice rate vs confirmed rate card (${card.sourceDate})`,
        });
      }
    }

    if (typeof doc.paymentTermsDays === 'number' && doc.paymentTermsDays !== card.paymentTermsDays) {
      alerts.push({
        id: `dev-terms-${card.id}-${doc.docDate}`,
        type: 'terms_mismatch',
        severity: 'medium',
        party: doc.party,
        item: doc.item,
        zohoValueText: `${doc.paymentTermsDays} days`,
        agreedValueText: `${card.paymentTermsDays} days`,
        sourceNote: `Payment terms mismatch vs rate card ${card.id}`,
      });
    }
  }
  return alerts;
}
