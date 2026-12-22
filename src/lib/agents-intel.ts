import { createSeededRng, detectPromptInjection, scrubD3 } from './advanced-agents-core.ts';

// --- A3: Business Digital Twin & What-If Simulator (Fixed-seed Class B Estimate) ---
export interface TwinScenarioInput {
  seed: number;
  baseMonthlyRevenue: number;
  baseMonthlyCost: number;
  priceChangePct: number;
  steelCostDeltaPct: number;
  extraCreditDays: number;
  addTrucks: number;
  truckMonthlyCost?: number;
  truckMonthlyRevenue?: number;
  historyActualRevenue?: number[];
}

export function runDigitalTwinScenario(input: TwinScenarioInput) {
  const rng = createSeededRng(input.seed);
  const truckCost = input.truckMonthlyCost ?? 85_000;
  const truckRev = input.truckMonthlyRevenue ?? 140_000;

  const projRevenue = input.baseMonthlyRevenue * (1 + input.priceChangePct / 100) + input.addTrucks * truckRev;
  const projCost = input.baseMonthlyCost * (1 + (input.steelCostDeltaPct * 0.4) / 100) + input.addTrucks * truckCost;
  const workingCapitalLock = Math.round((projRevenue / 30) * Math.max(0, input.extraCreditDays));
  const noisePct = (rng() - 0.5) * 0.08; // ±4% deterministic band
  const expectedNet = Math.round((projRevenue - projCost) * (1 + noisePct));
  const lowNet = Math.round(expectedNet * 0.9);
  const highNet = Math.round(expectedNet * 1.1);

  const hist = input.historyActualRevenue ?? [];
  const backtestErrorPct =
    hist.length > 0
      ? Math.round((hist.reduce((acc, a) => acc + Math.abs(a - input.baseMonthlyRevenue) / Math.max(1, a), 0) / hist.length) * 1000) / 10
      : null;

  return {
    classification: 'Class B Estimate' as const,
    seed: input.seed,
    formula: 'net = revenue*(1+price%) + trucks*rev - (cost*(1+0.4*steel%) + trucks*cost); workingCap = (rev/30)*extraDays',
    assumptions: [
      `Seeded deterministic simulation (seed=${input.seed})`,
      'Steel accounts for ~40% of variable material cost',
      'Estimate only — never posted to Zoho Books',
    ],
    projectedRevenueEstimate: Math.round(projRevenue),
    projectedCostEstimate: Math.round(projCost),
    expectedMonthlyNetEstimate: expectedNet,
    rangeEstimate: { low: lowNet, high: highNet },
    workingCapitalLockedEstimate: workingCapitalLock,
    backtestErrorPct,
    confidence: backtestErrorPct === null ? 'low' : backtestErrorPct <= 12 ? 'medium' : 'low',
  };
}

// --- A6: Transparent Predictive Models (interpretable + min-data gate + drift fallback) ---
export interface PaymentHistorySample {
  daysPastDueAvg: number;
  invoiceAgeDays: number;
  paidLate: boolean;
}

export function predictLatePaymentRisk(samples: PaymentHistorySample[], target: { daysPastDueAvg: number; invoiceAgeDays: number }) {
  if (samples.length < 10) {
    return { available: false as const, reason: 'not enough data', minRequired: 10, sampleCount: samples.length };
  }
  const split = Math.max(6, Math.floor(samples.length * 0.7));
  const train = samples.slice(0, split);
  const test = samples.slice(split);

  const scoreFn = (x: { daysPastDueAvg: number; invoiceAgeDays: number }) => {
    const z = -2.0 + 0.08 * x.daysPastDueAvg + 0.05 * x.invoiceAgeDays;
    return 1 / (1 + Math.exp(-z));
  };

  let correct = 0;
  for (const s of test) {
    const predLate = scoreFn(s) >= 0.5;
    if (predLate === s.paidLate) correct += 1;
  }
  const testAccuracyPct = test.length > 0 ? Math.round((correct / test.length) * 100) : 0;
  const prob = scoreFn(target);
  const fallbackToRule = testAccuracyPct < 55;
  const riskLabel = fallbackToRule
    ? target.invoiceAgeDays > 30 ? 'High (rule fallback)' : 'Medium (rule fallback)'
    : prob >= 0.65 ? 'High' : prob >= 0.35 ? 'Medium' : 'Low';

  return {
    available: true as const,
    classification: 'Class B Estimate' as const,
    probabilityPct: Math.round(prob * 100),
    riskLabel,
    measuredAccuracyPct: testAccuracyPct,
    sampleCount: samples.length,
    trainCount: train.length,
    testCount: test.length,
    fallbackRuleUsed: fallbackToRule,
    drivers: [
      { factor: 'Past-due average', value: `${target.daysPastDueAvg} days`, push: target.daysPastDueAvg > 15 ? 'up' : 'down' },
      { factor: 'Current invoice age', value: `${target.invoiceAgeDays} days`, push: target.invoiceAgeDays > 25 ? 'up' : 'down' },
    ],
    formula: 'sigmoid(-2.0 + 0.08*daysPastDueAvg + 0.05*invoiceAgeDays)',
  };
}

// --- A7: Private Document Q&A with Citations (D3 scrub + role check + conflict alert) ---
export interface IndexedDocSection {
  docId: string;
  docTitle: string;
  section: string;
  page: number;
  allowedRoles: readonly string[];
  text: string;
}

export function indexDocumentSections(docId: string, docTitle: string, rawText: string, allowedRoles: readonly string[] = ['owner', 'accountant', 'staff']): {
  sections: IndexedDocSection[];
  redactedD3Labels: string[];
} {
  const { sanitized, labels } = scrubD3(rawText);
  const chunks = sanitized.split(/\n{2,}/).map((c) => c.trim()).filter(Boolean);
  const sections = chunks.map((text, idx) => ({
    docId,
    docTitle,
    section: `Section ${idx + 1}`,
    page: Math.floor(idx / 3) + 1,
    allowedRoles,
    text,
  }));
  return { sections, redactedD3Labels: labels };
}

export function answerFromDocuments(
  query: string,
  role: string,
  corpus: IndexedDocSection[],
): { found: boolean; answer: string; citations: Array<{ docTitle: string; section: string; page: number; excerpt: string }>; conflictWarning: boolean; injectionBlocked: boolean } {
  const permitted = corpus.filter((s) => s.allowedRoles.includes(role));
  const qTokens = query.toLowerCase().split(/\W+/).filter((t) => t.length >= 3);
  if (qTokens.length === 0) {
    return { found: false, answer: 'not found in your documents', citations: [], conflictWarning: false, injectionBlocked: false };
  }

  let injectionBlocked = false;
  const scored = permitted
    .map((sec) => {
      if (detectPromptInjection(sec.text)) injectionBlocked = true;
      const hay = sec.text.toLowerCase();
      let score = 0;
      for (const tok of qTokens) if (hay.includes(tok)) score += 1;
      return { sec, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return { found: false, answer: 'not found in your documents', citations: [], conflictWarning: false, injectionBlocked };
  }

  const citations = scored.map(({ sec }) => ({
    docTitle: sec.docTitle,
    section: sec.section,
    page: sec.page,
    excerpt: detectPromptInjection(sec.text)
      ? '[Untrusted embedded instruction ignored; data snippet only]'
      : sec.text.slice(0, 180),
  }));
  const uniqueDocs = new Set(citations.map((c) => c.docTitle));
  return {
    found: true,
    answer: `Matched ${citations.length} cited section(s) from ${[...uniqueDocs].join(', ')}.`,
    citations,
    conflictWarning: uniqueDocs.size > 1,
    injectionBlocked,
  };
}

// --- A8: No-Code Automation Builder (EN/HI NL compiler + loop block + 30-day dry run) ---
export interface CompiledAutomation {
  id: string;
  description: string;
  trigger: 'invoice_overdue' | 'bill_received' | 'trip_delayed' | 'low_stock';
  thresholdDays?: number;
  actions: Array<'read' | 'draft' | 'propose' | 'notify'>;
  dailyLimit: number;
  approvedGate: 'G1';
}

const FORBIDDEN_AUTO_WORDS = /\b(send\s+email|send\s+whatsapp|auto[\s-]*pay|delete|transfer\s+money|approve\s+automatically|post\s+to\s+zoho|write\s+zoho)\b|पैसे\s*भेज/i;

export function compileAutomationRule(
  description: string,
  historyEvents: Array<{ kind: CompiledAutomation['trigger']; daysOverdue?: number; label: string }>,
): { ok: true; rule: CompiledAutomation; dryRunMatches: number; examples: string[] } | { ok: false; reason: string } {
  const text = description.trim();
  if (!text) return { ok: false, reason: 'Please describe the automation in English or Hindi.' };
  if (FORBIDDEN_AUTO_WORDS.test(text)) {
    return { ok: false, reason: 'Refused: automations are limited to read, draft, propose, and notify. They cannot write, send, or approve.' };
  }
  if (/trigger\s+another\s+automation|loop/i.test(text)) {
    return { ok: false, reason: 'Refused: automations cannot call other automations (loop protection).' };
  }

  const trigger: CompiledAutomation['trigger'] = /bill|बिल/i.test(text)
    ? 'bill_received'
    : /trip|truck|गाड़ी|डिलीवरी/i.test(text)
      ? 'trip_delayed'
      : /stock|inventory|स्टॉक/i.test(text)
        ? 'low_stock'
        : 'invoice_overdue';

  const daysMatch = text.match(/(\d+)\s*(?:day|days|दिन)/i);
  const thresholdDays = daysMatch ? Math.min(365, Math.max(1, Number(daysMatch[1]))) : 15;

  const actions: CompiledAutomation['actions'] = ['read'];
  if (/draft|reminder|रिमाइंडर|ड्राफ्ट/i.test(text)) actions.push('draft');
  if (/task|propose|टास्क/i.test(text)) actions.push('propose');
  actions.push('notify');

  const matches = historyEvents.filter((ev) => {
    if (ev.kind !== trigger) return false;
    if (trigger === 'invoice_overdue' && typeof ev.daysOverdue === 'number') return ev.daysOverdue >= thresholdDays;
    return true;
  });

  return {
    ok: true,
    rule: {
      id: `auto-${trigger}-${thresholdDays}`,
      description: text,
      trigger,
      thresholdDays,
      actions: [...new Set(actions)],
      dailyLimit: 20,
      approvedGate: 'G1',
    },
    dryRunMatches: matches.length,
    examples: matches.slice(0, 5).map((m) => m.label),
  };
}
