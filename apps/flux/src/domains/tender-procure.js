// D3: Tender & BOQ Analyst (eligibility Met/Unknown/Not met, risk clauses, unit-safe take-off).
// D4: Procurement Negotiator & Multi-Vendor RFQ (identical RFQs, Class B landed cost, incomplete flags).
import { daysBetween, istDate } from '../util/time.js';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function analyseTenderBoq({ title = 'Untitled tender', closingDate = null, requirements = [], clauses = [], boqLines = [], asOf = istDate() }) {
  const eligibility = requirements.map((req) => {
    const status = ['Met', 'Unknown', 'Not met'].includes(req.status) ? req.status : 'Unknown';
    return { requirement: String(req.requirement || ''), status, evidence: req.evidence || 'No evidence attached' };
  });

  const riskTerms = ['liquidated damages', 'penalty', 'retention', 'arbitration', 'indemnity', 'forfeiture', 'emd'];
  const flaggedClauses = clauses
    .map((c) => {
      const text = String(c.text || c);
      const hits = riskTerms.filter((t) => text.toLowerCase().includes(t));
      return hits.length ? { clause: text.slice(0, 260), riskTerms: hits, severity: hits.includes('forfeiture') || hits.includes('liquidated damages') ? 'high' : 'medium' } : null;
    })
    .filter(Boolean);

  const unitWarnings = [];
  const takeOff = boqLines.map((line, i) => {
    const qty = Number(line.qty);
    const unit = String(line.unit || '').trim();
    if (!unit || !Number.isFinite(qty)) unitWarnings.push(`Line ${i + 1}: missing numeric qty or explicit unit`);
    return { line: i + 1, item: String(line.item || ''), qtyVerbatim: String(line.qty ?? ''), unit: unit || 'Missing', unitConversionApplied: false };
  });

  const daysLeft = closingDate ? daysBetween(asOf, closingDate) : null;
  const deadlineAlerts = daysLeft == null ? [] : [
    { window: '72h', triggered: daysLeft <= 3 && daysLeft >= 0 },
    { window: '24h', triggered: daysLeft <= 1 && daysLeft >= 0 },
  ];

  return {
    ok: true,
    domain: 'D3_tender_boq',
    title,
    closingDate,
    daysLeft,
    deadlineAlerts,
    eligibility,
    flaggedClauses,
    takeOff,
    unitWarnings,
    submissionChecklist: [
      'Confirm EMD / tender fee receipt',
      'Verify GSTIN, PAN & MSME docs (kept outside model prompts)',
      'Sign BOQ rate sheet after owner approval',
      'Check closing date & portal upload buffer',
    ],
    legalDisclaimer: 'Clause flags assist review only and are not legal advice.',
  };
}

export function compareVendorQuotes({ item = '', unit = '', qty = 0, vendors = [], quotes = [] }) {
  const rfqTemplate = `RFQ for Karm Enterprises: Please quote firm rate per ${unit || '[unit]'} for ${qty || '[qty]'} ${unit || ''} of ${item || '[item]'}. State GST%, freight to site, unloading, packing, delivery lead time, payment terms, and quote validity separately.`;
  const identicalRfqs = vendors.map((v) => ({
    vendor: String(v.name || v),
    channel: v.channel || 'draft',
    draftOnly: true,
    message: rfqTemplate,
  }));

  const comparisons = quotes.map((q) => {
    const missing = [];
    if (q.baseRate == null) missing.push('baseRate');
    if (q.gstPct == null) missing.push('gstPct');
    if (q.freight == null) missing.push('freight');
    if (q.deliveryDays == null) missing.push('deliveryDays');
    const complete = missing.length === 0;
    const base = Number(q.baseRate || 0) * Number(qty || 1);
    const freight = Number(q.freight || 0);
    const packing = Number(q.packing || 0);
    const taxFactor = 1 + Number(q.gstPct || 0) / 100;
    const estLanded = complete ? r2((base + packing) * taxFactor + freight) : null;
    return {
      vendor: String(q.vendor || 'Unknown'),
      complete,
      incompleteFields: missing,
      baseRateVerbatim: String(q.baseRate ?? 'Missing'),
      gstPctVerbatim: String(q.gstPct ?? 'Missing'),
      freightVerbatim: String(q.freight ?? 'Missing'),
      deliveryDays: q.deliveryDays ?? null,
      estimate: true,
      estimatedLandedCostInr: estLanded,
      formula: '((baseRate x qty + packing) x (1 + gstPct/100)) + freight',
      historyNote: q.historyNote || 'No prior vendor history supplied',
    };
  });

  const completeOnly = comparisons.filter((c) => c.complete).sort((a, b) => a.estimatedLandedCostInr - b.estimatedLandedCostInr);
  return {
    ok: true,
    domain: 'D4_procurement',
    item,
    qty,
    unit,
    identicalRfqs,
    comparisons,
    lowestCompleteVendor: completeOnly[0]?.vendor || null,
    incompleteCount: comparisons.filter((c) => !c.complete).length,
    poDraftGate: 'G2',
    note: 'Landed costs are Class B estimates with formula shown; incomplete quotes are flagged and never silently filled.',
  };
}
