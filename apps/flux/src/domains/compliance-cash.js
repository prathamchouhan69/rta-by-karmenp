// D9: Compliance Sentinel & Data-Quality Guardian (owner-confirmed calendar, 7/3/1d alerts, Zoho hygiene).
// D10: Cash-Flow & Scenario Planner + Scheme/Loan Scout (13-week Class B forecast, verified-source-only schemes).
import { validateGstin } from '../checks/gstin.js';
import { daysBetween, istDate } from '../util/time.js';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function runComplianceSentinel({ calendar = [], zohoRecords = [], asOf = istDate() }) {
  const reminders = calendar.map((ev) => {
    const confirmed = Boolean(ev.ownerConfirmed && ev.source && ev.confirmedDate);
    const daysLeft = ev.dueDate ? daysBetween(asOf, ev.dueDate) : null;
    const window = daysLeft == null ? null : daysLeft <= 1 && daysLeft >= 0 ? '1d' : daysLeft <= 3 && daysLeft >= 0 ? '3d' : daysLeft <= 7 && daysLeft >= 0 ? '7d' : null;
    return {
      title: String(ev.title || 'Compliance event'),
      dueDate: ev.dueDate || null,
      daysLeft,
      ownerConfirmed: confirmed,
      source: ev.source || 'Missing source',
      confirmedDate: ev.confirmedDate || null,
      reminderWindow: confirmed ? window : null,
      status: confirmed ? (window ? `due_in_${window}` : 'scheduled') : 'needs_owner_confirmation',
    };
  });

  const hygieneIssues = [];
  const seenRefs = new Set();
  for (const rec of zohoRecords) {
    const id = rec.id || rec.invoiceNumber || rec.name || 'record';
    if (rec.gstin && !validateGstin(rec.gstin).valid) hygieneIssues.push({ id, issue: 'invalid_gstin', value: rec.gstin });
    if (!rec.hsn && rec.type === 'item') hygieneIssues.push({ id, issue: 'missing_hsn' });
    if (rec.type === 'invoice' && !rec.placeOfSupply) hygieneIssues.push({ id, issue: 'missing_place_of_supply' });
    if (rec.referenceNumber) {
      const k = String(rec.referenceNumber).toLowerCase();
      if (seenRefs.has(k)) hygieneIssues.push({ id, issue: 'duplicate_reference', value: rec.referenceNumber });
      seenRefs.add(k);
    }
  }

  return {
    ok: true,
    domain: 'D9_compliance',
    asOf,
    reminders,
    hygieneIssues,
    disclaimer: 'This compliance checklist is informational only and is not legal, tax, or chartered-accountancy advice.',
  };
}

export function buildCashflowScenario({
  openingCashInr = null,
  weeklyInflows = [],
  weeklyOutflows = [],
  scenario = 'base',
  schemes = [],
}) {
  const mult = scenario === 'downside' ? { in: 0.8, out: 1.1 } : scenario === 'upside' ? { in: 1.15, out: 0.95 } : { in: 1, out: 1 };
  if (openingCashInr == null) {
    return {
      ok: true,
      domain: 'D10_cashflow_schemes',
      estimate: true,
      scenario,
      openingCashStatus: 'unknown',
      weeks: [],
      note: 'Opening cash is unknown. Supply a confirmed opening cash balance to project 13 weeks — Flux never invents cash.',
      verifiedSchemes: schemes.filter((s) => s.verifiedSourceUrl && s.verifiedDate),
    };
  }

  let running = Number(openingCashInr);
  const weeks = [];
  for (let w = 0; w < 13; w++) {
    const inflow = r2(Number(weeklyInflows[w] || 0) * mult.in);
    const outflow = r2(Number(weeklyOutflows[w] || 0) * mult.out);
    running = r2(running + inflow - outflow);
    weeks.push({ week: w + 1, inflow, outflow, projectedClosingCash: running, negativeCashRisk: running < 0 });
  }

  const verifiedSchemes = schemes.filter((s) => Boolean(s.verifiedSourceUrl && s.verifiedDate));
  const unverifiedSkipped = schemes.length - verifiedSchemes.length;

  return {
    ok: true,
    domain: 'D10_cashflow_schemes',
    estimate: true,
    scenario,
    openingCashStatus: 'supplied',
    openingCashInr: r2(Number(openingCashInr)),
    formula: 'closing[w] = closing[w-1] + (inflow[w] x inFactor) - (outflow[w] x outFactor)',
    negativeWeeks: weeks.filter((w) => w.negativeCashRisk).map((w) => w.week),
    weeks,
    verifiedSchemes,
    unverifiedSchemesExcluded: unverifiedSkipped,
    disclaimer: '13-week cash forecast is a Class B planning estimate, not accounting truth or investment advice.',
  };
}
