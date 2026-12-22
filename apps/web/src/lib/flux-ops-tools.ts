/* Pure, deterministic Flux intelligence & ops utilities.
 * No Zoho ledger arithmetic: all Zoho invoice/bill figures stay verbatim strings.
 * Fuel & engineering formulas mirror apps/flux/src/checks/gstin.js, calc/fuel.js, and construction/cost.js. */

export type AdvisorTone = 'cyan' | 'violet' | 'amber' | 'rose' | 'sage';

export interface FluxAdvisorMeta {
  id: string;
  title: string;
  shortTitle: string;
  scope: string;
  tone: AdvisorTone;
  disclaimer?: string;
}

export const FLUX_ADVISORS: FluxAdvisorMeta[] = [
  { id: 'growth', title: 'Chief Growth Advisor', shortTitle: 'Growth', scope: 'Expansion, new revenue streams, market roadmap & quarterly growth plans', tone: 'cyan' },
  { id: 'financial', title: 'Chief Financial Advisor', shortTitle: 'Financial', scope: 'Cash-flow discipline, margins, working-capital buffers & break-even planning', tone: 'cyan' },
  { id: 'marketing', title: 'Chief Marketing Advisor', shortTitle: 'Marketing', scope: 'Brand positioning, lead-gen channels, WhatsApp/B2B outreach & retention', tone: 'violet' },
  { id: 'sales', title: 'Chief Sales Advisor', shortTitle: 'Sales', scope: 'Pipeline hygiene, quote conversion, follow-up cadence & account expansion', tone: 'amber' },
  { id: 'operations', title: 'Chief Operations Advisor', shortTitle: 'Operations', scope: 'Delivery workflow, site productivity, dispatch efficiency & fleet planning', tone: 'cyan' },
  { id: 'construction', title: 'Chief Construction & Projects Advisor', shortTitle: 'Construction', scope: 'PEB, steel structures, RCC sites, BOQ review & delay-risk tracking', tone: 'rose' },
  { id: 'procurement', title: 'Chief Procurement Advisor', shortTitle: 'Procurement', scope: 'Supplier comparison, vendor negotiation prep & PO terms hygiene', tone: 'violet' },
  { id: 'hr', title: 'Chief HR & Team Advisor', shortTitle: 'HR & Team', scope: 'Hiring plans, role clarity, site crew productivity & training', tone: 'cyan' },
  {
    id: 'legal',
    title: 'Chief Legal & Compliance Advisor',
    shortTitle: 'Legal',
    scope: 'Compliance awareness, contract risk checklists, GST & statutory reminders',
    tone: 'rose',
    disclaimer: 'General information only, not legal advice. Consult a qualified CA, advocate, or compliance professional before acting.',
  },
  { id: 'technology', title: 'Chief Technology & Automation Advisor', shortTitle: 'Tech & AI', scope: 'Process automation, AI governance, data organisation & tool selection', tone: 'violet' },
  { id: 'risk', title: 'Chief Risk Advisor', shortTitle: 'Risk', scope: 'Credit risk, supplier concentration, delay exposure & early-warning alerts', tone: 'amber' },
  { id: 'strategy', title: 'Chief Strategy Advisor', shortTitle: 'Strategy', scope: 'Long-term positioning, decision trade-offs, OKRs & quarterly reviews', tone: 'violet' },
];

export const BOARD_PRESETS: Array<{ id: string; label: string; advisorIds: string[]; description: string }> = [
  { id: 'cash-risk', label: 'Cash & Risk', advisorIds: ['financial', 'risk', 'sales', 'legal'], description: 'Receivables, credit terms & compliance check' },
  { id: 'site-bid', label: 'Site & Bid', advisorIds: ['construction', 'procurement', 'operations', 'risk'], description: 'Tender pricing, materials & delivery risk' },
  { id: 'growth-push', label: 'Growth Push', advisorIds: ['growth', 'marketing', 'sales', 'strategy'], description: 'Pipeline expansion & Q4/Q1 positioning' },
  { id: 'all', label: 'All 12 Council', advisorIds: FLUX_ADVISORS.map((a) => a.id), description: 'Full board synthesis (requires call confirmation)' },
];

export interface BoardAdvisorResponse {
  id: string;
  title: string;
  tone: AdvisorTone;
  priority: 'High' | 'Medium' | 'Low';
  confidence: 'High' | 'Medium' | 'Low';
  keyObservation: string;
  opportunityOrRisk: string;
  recommendedAction: string;
  expectedImpact: string;
  missingDataOrAssumptions: string;
  disclaimer?: string;
}

export interface BoardActionItem {
  id: string;
  action: string;
  priority: 'High' | 'Medium' | 'Low';
  advisors: string[];
  status: 'proposed' | 'approved_task';
}

export interface BoardSessionResult {
  id: string;
  question: string;
  evidenceSummary: string;
  origin: 'demo_framework' | 'live_server';
  createdAt: string;
  estimatedCalls: number;
  advisors: BoardAdvisorResponse[];
  conflicts: string[];
  tradeoffs: string[];
  dissent: string[];
  rankedActions: BoardActionItem[];
}

export function estimateBoardCalls(advisorIds: string[]): number {
  const unique = new Set(advisorIds.filter((id) => FLUX_ADVISORS.some((a) => a.id === id)));
  const count = unique.size;
  return count + (count > 1 ? 1 : 0);
}

export function runLocalBoardSession(input: {
  question: string;
  advisorIds: string[];
  evidence?: string;
  now?: Date;
}): BoardSessionResult {
  const cleanQuestion = input.question.trim();
  const cleanEvidence = (input.evidence ?? '').trim();
  const lower = `${cleanQuestion} ${cleanEvidence}`.toLowerCase();
  const selected = FLUX_ADVISORS.filter((a) => input.advisorIds.includes(a.id));
  const list = selected.length > 0 ? selected : FLUX_ADVISORS.slice(0, 4);

  const touchesCash = /cash|collect|receiv|overdue|invoice|payment|credit|retention|gst|working capital/.test(lower);
  const touchesTender = /tender|bid|steel|tmt|cement|concrete|boq|site|flyover|metro|quarry|material|freight/.test(lower);
  const touchesGrowth = /grow|expand|new client|pipeline|sales|target|marketing|hire|scale/.test(lower);

  const buildAdvisorResponse = (a: FluxAdvisorMeta): BoardAdvisorResponse => {
    const baseMissing = cleanEvidence
      ? 'Confirm exact Zoho Books dates, signed PO clauses, and latest site certification before committing.'
      : 'No supporting document or Zoho record text was supplied; guidance is framework-level only.';

    let keyObservation = `Evaluating "${cleanQuestion.slice(0, 90)}${cleanQuestion.length > 90 ? '…' : ''}" through ${a.shortTitle.toLowerCase()} lens.`;
    let opportunityOrRisk = 'Decision carries execution risk if owner approval gates and source documents are skipped.';
    let recommendedAction = 'Document success criteria, named owner, and verification date before starting execution.';
    let priority: 'High' | 'Medium' | 'Low' = 'Medium';
    let expectedImpact = 'Reduces unreviewed decision drift and keeps actions auditable.';
    const confidence: 'High' | 'Medium' | 'Low' = cleanEvidence ? 'Medium' : 'Low';

    switch (a.id) {
      case 'financial':
        priority = touchesCash || touchesTender ? 'High' : 'Medium';
        keyObservation = touchesCash
          ? 'Cash timing matters more than headline revenue when receivables or retention remain open.'
          : 'Working-capital buffer should be checked before locking upfront commitments.';
        opportunityOrRisk = 'Risk: stretching credit or paying high vendor advances narrows short-term operating cushion.';
        recommendedAction = 'Check Zoho Books ageing and upcoming statutory dues before approving any new outflow.';
        expectedImpact = 'Protects liquidity across the next 30-day cycle.';
        break;
      case 'risk':
        priority = 'High';
        keyObservation = 'Concentrating exposure on one counterparty or unverified timeline compounds downside.';
        opportunityOrRisk = 'Risk: undocumented variations, verbal commitments, or missed validity windows cause silent losses.';
        recommendedAction = 'Attach one explicit stop-condition and escalation trigger to the proposed decision.';
        expectedImpact = 'Prevents irreversible commitments before facts are verified.';
        break;
      case 'legal':
        priority = touchesCash || touchesTender ? 'High' : 'Low';
        keyObservation = 'Statutory compliance, GSTIN validity, and written scope terms must precede execution.';
        opportunityOrRisk = 'Risk: missing retention, penalty, or GST tax-invoice clauses weaken dispute protection.';
        recommendedAction = 'Review payment terms, HSN/SAC confirmation, and written PO annexures with your CA/legal advisor.';
        expectedImpact = 'Improves enforceability and avoids avoidable GST/contract rework.';
        break;
      case 'sales':
        priority = touchesGrowth || touchesCash ? 'High' : 'Medium';
        keyObservation = 'Clear next-step commitments outperform broad follow-up volume.';
        opportunityOrRisk = 'Opportunity: linking commercial sign-off to a dated milestone accelerates conversion.';
        recommendedAction = 'Prepare a concise written decision ask with one clear deadline for the buyer or client.';
        expectedImpact = 'Improves quote-to-PO clarity without discounting prematurely.';
        break;
      case 'construction':
        priority = touchesTender ? 'High' : 'Medium';
        keyObservation = 'Site schedule slippage erodes margin faster than small unit-rate differences.';
        opportunityOrRisk = 'Risk: BOQ assumptions, curing/testing windows, and haulage constraints may be understated.';
        recommendedAction = 'Cross-check revised programme critical path, BIS/test certs, and site access before award.';
        expectedImpact = 'Lowers idle plant and rework exposure on live sites.';
        break;
      case 'procurement':
        priority = touchesTender ? 'High' : 'Medium';
        keyObservation = 'Headline unit rate hides freight, packing, GST, and advance-payment cost.';
        opportunityOrRisk = 'Opportunity: comparing landed cost across 3 quotes strengthens negotiation leverage.';
        recommendedAction = 'Collect at least 2–3 written quotes with identical delivery city and validity terms.';
        expectedImpact = 'Creates transparent audit trail prior to owner PO approval.';
        break;
      case 'operations':
        priority = touchesTender ? 'High' : 'Medium';
        keyObservation = 'Dispatch reliability depends on realistic truck turnaround and weighbridge checks.';
        opportunityOrRisk = 'Risk: promising tight site drops without buffer triggers detention or demurrage.';
        recommendedAction = 'Confirm vehicle availability, empty-return mileage assumption, and unloading slot.';
        expectedImpact = 'Keeps challan cycle predictable and avoids rush-freight penalties.';
        break;
      case 'growth':
        priority = touchesGrowth ? 'High' : 'Medium';
        keyObservation = 'Expansion works best when built on repeatable, margin-positive customer segments.';
        opportunityOrRisk = 'Opportunity: winning adjacent packages with existing contractors lowers acquisition friction.';
        recommendedAction = 'List the top 3 repeat-buyer opportunities tied to current delivery capacity.';
        expectedImpact = 'Focuses effort on higher-probability pipeline.';
        break;
      case 'marketing':
        priority = touchesGrowth ? 'Medium' : 'Low';
        keyObservation = 'Proof of past project execution converts B2B industrial buyers better than generic pitches.';
        opportunityOrRisk = 'Opportunity: sharing verified completion photos and specs sharpens outreach trust.';
        recommendedAction = 'Draft a one-page capability snapshot referencing completed corridors for outreach review.';
        expectedImpact = 'Lifts reply quality on cold and warm follow-ups.';
        break;
      case 'hr':
        priority = 'Low';
        keyObservation = 'Clear ownership prevents site and desk hand-offs from stalling critical items.';
        opportunityOrRisk = 'Risk: overloading one project manager slows both collections and site close-out.';
        recommendedAction = 'Assign one accountable owner and one backup reviewer for the action plan.';
        expectedImpact = 'Speeds internal execution without extra headcount.';
        break;
      case 'technology':
        priority = 'Low';
        keyObservation = 'Human-approved drafts and structured records beat ad-hoc spreadsheets and WhatsApp threads.';
        opportunityOrRisk = 'Opportunity: turning recurring checks into Flux templates saves desk review time.';
        recommendedAction = 'Capture the final checklist inside Flux Memory or Documents once confirmed.';
        expectedImpact = 'Improves institutional memory and repeatability.';
        break;
      case 'strategy':
        priority = touchesGrowth || touchesTender ? 'High' : 'Medium';
        keyObservation = 'Protect core execution reputation before accepting lower-margin volume.';
        opportunityOrRisk = 'Risk: chasing every enquiry fragments management focus and cash buffer.';
        recommendedAction = 'Score this move against the 90-day priority: cash speed, margin discipline, and delivery reliability.';
        expectedImpact = 'Keeps leadership attention on compounding priorities.';
        break;
    }

    return {
      id: a.id,
      title: a.title,
      tone: a.tone,
      priority,
      confidence,
      keyObservation,
      opportunityOrRisk,
      recommendedAction,
      expectedImpact,
      missingDataOrAssumptions: baseMissing,
      ...(a.disclaimer ? { disclaimer: a.disclaimer } : {}),
    };
  };

  const advisors = list.map(buildAdvisorResponse);
  const highPriority = advisors.filter((a) => a.priority === 'High');
  const conflicts: string[] = [];
  const tradeoffs: string[] = [];
  const dissent: string[] = [];

  if (list.some((a) => a.id === 'growth' || a.id === 'sales') && list.some((a) => a.id === 'financial' || a.id === 'risk')) {
    conflicts.push('Growth & Sales favour faster movement and volume; Financial & Risk insist on credit guardrails and verified cash buffer first.');
  }
  if (list.some((a) => a.id === 'procurement') && list.some((a) => a.id === 'construction' || a.id === 'operations')) {
    conflicts.push('Procurement prioritises lowest landed cost; Construction & Operations prioritise guaranteed delivery schedule and spec certainty.');
  }
  if (conflicts.length === 0) {
    conflicts.push('No sharp cross-advisor deadlock detected; verify missing evidence fields before finalising.');
  }

  tradeoffs.push('Speed of closing vs. completeness of written verification and approval trails.');
  tradeoffs.push('Short-term cash retention vs. upfront commitment needed for pricing or schedule lock-in.');

  if (list.some((a) => a.id === 'legal')) {
    dissent.push('Legal cautions against acting on verbal assurances even when commercial teams see low perceived relationship risk.');
  } else {
    dissent.push('Consider adding Chief Legal & Compliance if this decision involves contracts, GST, or statutory deadlines.');
  }

  const rankedActions: BoardActionItem[] = (highPriority.length > 0 ? highPriority : advisors)
    .slice(0, 4)
    .map((a, idx) => ({
      id: `bact-${idx + 1}`,
      action: a.recommendedAction,
      priority: a.priority,
      advisors: [a.id],
      status: 'proposed',
    }));

  const createdAt = (input.now ?? new Date()).toISOString();
  return {
    id: `brd-${Date.now().toString(36)}`,
    question: cleanQuestion,
    evidenceSummary: cleanEvidence ? `${cleanEvidence.slice(0, 140)}${cleanEvidence.length > 140 ? '…' : ''}` : 'No evidence text attached',
    origin: 'demo_framework',
    createdAt,
    estimatedCalls: estimateBoardCalls(list.map((a) => a.id)),
    advisors,
    conflicts,
    tradeoffs,
    dissent,
    rankedActions,
  };
}

export function buildBoardMinutesMarkdown(session: BoardSessionResult): string {
  const lines: string[] = [
    '# Flux Advisory Board Minutes',
    '',
    `- **Session ID:** ${session.id}`,
    `- **Date:** ${session.createdAt}`,
    `- **Origin:** ${session.origin === 'live_server' ? 'Flux Live Council' : 'Local Structured Framework (Demo)'}`,
    `- **Attendees (${session.advisors.length}):** ${session.advisors.map((a) => a.title).join(', ')}`,
    '',
    '## Question',
    session.question,
    '',
    '## Key Conflicts',
    ...session.conflicts.map((c) => `- ${c}`),
    '',
    '## Trade-offs',
    ...session.tradeoffs.map((t) => `- ${t}`),
    '',
    '## Dissent',
    ...session.dissent.map((d) => `- ${d}`),
    '',
    '## Ranked Action Proposals (Require Human Approval)',
    ...session.rankedActions.map((a, i) => `${i + 1}. **[${a.priority}]** ${a.action} _(${a.status === 'approved_task' ? 'Queued as task' : 'Proposed'})_`),
    '',
    '## Advisor Notes',
    ...session.advisors.flatMap((a) => [
      `### ${a.title} (${a.priority} priority · ${a.confidence} confidence)`,
      `- **Observation:** ${a.keyObservation}`,
      `- **Opportunity / Risk:** ${a.opportunityOrRisk}`,
      `- **Recommended Action:** ${a.recommendedAction}`,
      `- **Missing Data:** ${a.missingDataOrAssumptions}`,
      ...(a.disclaimer ? [`- _Disclaimer: ${a.disclaimer}_`] : []),
      '',
    ]),
  ];
  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* GSTIN Format & Checksum Validator (mirrors apps/flux/src/checks/gstin.js)  */
/* -------------------------------------------------------------------------- */

const GST_STATES: Record<string, string> = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh',
  '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan',
  '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura',
  '17': 'Meghalaya', '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand',
  '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory', '99': 'Centre Jurisdiction',
};

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export interface GstinValidationResult {
  gstin: string;
  valid: boolean;
  reasons: string[];
  stateCode: string;
  stateName: string | null;
  pan: string;
  checksumOk: boolean;
  note: string;
}

export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i += 1) {
    const ch = first14[i] ?? '';
    const idx = GST_CHARS.indexOf(ch);
    const v = idx * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36] ?? '';
}

export function validateGstinLocal(input: string): GstinValidationResult {
  const g = String(input ?? '').trim().toUpperCase();
  const reasons: string[] = [];
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) {
    reasons.push('Does not match the 15-character GSTIN structure');
  }
  const stateCode = g.slice(0, 2);
  if (g.length === 15 && !GST_STATES[stateCode]) {
    reasons.push(`Unknown state code ${stateCode}`);
  }
  const checksumOk = g.length === 15 && gstinCheckChar(g.slice(0, 14)) === g[14];
  if (g.length === 15 && !checksumOk) {
    reasons.push('Check character does not match');
  }
  return {
    gstin: g,
    valid: reasons.length === 0,
    reasons,
    stateCode,
    stateName: GST_STATES[stateCode] ?? null,
    pan: g.slice(2, 12),
    checksumOk,
    note: 'Format and checksum verification only. Not a live GST portal registration check.',
  };
}

/* -------------------------------------------------------------------------- */
/* Fleet Fuel & Trip Estimator (operational estimate; never written to Zoho)  */
/* -------------------------------------------------------------------------- */

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

export interface TripFuelInput {
  distanceKm: number;
  loadedKmpl: number;
  emptyKmpl: number;
  dieselPerLitre: number;
  loadMt: number;
  otherCharges: number;
  returnMode: 'empty' | 'loaded' | 'oneway';
  actualLitres?: number;
  alertPct?: number;
}

export interface TripFuelResult {
  ok: true;
  litresPerTrip: number;
  fuelOutlay: number;
  fuelPlusOther: number;
  fuelPerMt: number;
  breakEvenPerMt: number;
  variance?: { litres: number; pct: number; flagged: boolean; alertPct: number };
}

export function calculateTripFuelEstimate(
  input: TripFuelInput,
): TripFuelResult | { ok: false; error: string } {
  if (!(input.distanceKm > 0) || !(input.loadedKmpl > 0) || !(input.dieselPerLitre > 0) || !(input.loadMt > 0)) {
    return { ok: false, error: 'Enter positive numbers for distance, loaded mileage, diesel cost, and load MT.' };
  }
  if (input.returnMode === 'empty' && !(input.emptyKmpl > 0)) {
    return { ok: false, error: 'Enter empty-truck mileage for an empty return leg.' };
  }
  const loadedL = input.distanceKm / input.loadedKmpl;
  const returnL =
    input.returnMode === 'oneway'
      ? 0
      : input.returnMode === 'loaded'
        ? input.distanceKm / input.loadedKmpl
        : input.distanceKm / input.emptyKmpl;
  const litres = loadedL + returnL;
  const fuelOutlay = litres * input.dieselPerLitre;
  const other = Math.max(0, input.otherCharges || 0);
  const out: TripFuelResult = {
    ok: true,
    litresPerTrip: round2(litres),
    fuelOutlay: round2(fuelOutlay),
    fuelPlusOther: round2(fuelOutlay + other),
    fuelPerMt: round2(fuelOutlay / input.loadMt),
    breakEvenPerMt: round2((fuelOutlay + other) / input.loadMt),
  };
  if (typeof input.actualLitres === 'number' && input.actualLitres > 0) {
    const diff = input.actualLitres - litres;
    const pct = (diff / litres) * 100;
    const alertPct = input.alertPct ?? 10;
    out.variance = { litres: round2(diff), pct: round2(pct), flagged: Math.abs(pct) > alertPct, alertPct };
  }
  return out;
}

/* -------------------------------------------------------------------------- */
/* Civil Engineering: Steel Weight & Concrete Mix Calculators                 */
/* -------------------------------------------------------------------------- */

export interface SteelWeightResult {
  kgPerMeter: number;
  singleBarKg: number;
  totalKg: number;
  totalMt: number;
}

export function calculateSteelBarWeight(diameterMm: number, lengthM: number, count: number): SteelWeightResult | null {
  if (!(diameterMm > 0) || !(lengthM > 0) || !(count > 0)) return null;
  const kgPerMeter = (diameterMm * diameterMm) / 162;
  const singleBarKg = kgPerMeter * lengthM;
  const totalKg = singleBarKg * count;
  return {
    kgPerMeter: round2(kgPerMeter),
    singleBarKg: round2(singleBarKg),
    totalKg: round2(totalKg),
    totalMt: round2(totalKg / 1000),
  };
}

export type ConcreteGrade = 'M15' | 'M20' | 'M25' | 'M30';

const CONCRETE_RATIOS: Record<ConcreteGrade, { ratio: string; parts: [number, number, number] }> = {
  M15: { ratio: '1 : 2 : 4', parts: [1, 2, 4] },
  M20: { ratio: '1 : 1.5 : 3', parts: [1, 1.5, 3] },
  M25: { ratio: '1 : 1 : 2', parts: [1, 1, 2] },
  M30: { ratio: '1 : 0.75 : 1.5', parts: [1, 0.75, 1.5] },
};

export interface ConcreteMixResult {
  grade: ConcreteGrade;
  ratio: string;
  wetCum: number;
  dryCum: number;
  cementCum: number;
  cementBags50kg: number;
  sandCum: number;
  aggregateCum: number;
}

export function calculateConcreteMix(grade: ConcreteGrade, wetCum: number): ConcreteMixResult | null {
  if (!(wetCum > 0)) return null;
  const spec = CONCRETE_RATIOS[grade];
  const [c, s, a] = spec.parts;
  const sum = c + s + a;
  const dryCum = wetCum * 1.54;
  const cementCum = (dryCum * c) / sum;
  const cementBags50kg = Math.ceil(cementCum / 0.0347);
  return {
    grade,
    ratio: spec.ratio,
    wetCum: round2(wetCum),
    dryCum: round2(dryCum),
    cementCum: round2(cementCum),
    cementBags50kg,
    sandCum: round2((dryCum * s) / sum),
    aggregateCum: round2((dryCum * a) / sum),
  };
}

/* -------------------------------------------------------------------------- */
/* Construction Unit Converter                                                */
/* -------------------------------------------------------------------------- */

export type UnitGroup = 'length' | 'area' | 'mass' | 'volume';

export const UNIT_FACTORS: Record<UnitGroup, Record<string, { label: string; toBase: number }>> = {
  length: {
    m: { label: 'Metre (m)', toBase: 1 },
    ft: { label: 'Foot (ft)', toBase: 0.3048 },
    in: { label: 'Inch (in)', toBase: 0.0254 },
    km: { label: 'Kilometre (km)', toBase: 1000 },
  },
  area: {
    sqm: { label: 'Sq Metre (m²)', toBase: 1 },
    sqft: { label: 'Sq Foot (ft²)', toBase: 0.09290304 },
    sqyd: { label: 'Sq Yard (gaj)', toBase: 0.83612736 },
    acre: { label: 'Acre', toBase: 4046.8564224 },
  },
  mass: {
    kg: { label: 'Kilogram (kg)', toBase: 1 },
    mt: { label: 'Metric Tonne (MT)', toBase: 1000 },
    qtl: { label: 'Quintal', toBase: 100 },
    bag50: { label: 'Cement Bag (50 kg)', toBase: 50 },
  },
  volume: {
    cum: { label: 'Cubic Metre (m³)', toBase: 1 },
    cft: { label: 'Cubic Foot (ft³)', toBase: 0.0283168466 },
    brass: { label: 'Brass (100 ft³)', toBase: 2.83168466 },
    litre: { label: 'Litre (L)', toBase: 0.001 },
  },
};

export function convertConstructionUnit(group: UnitGroup, value: number, from: string, to: string): number | null {
  const table = UNIT_FACTORS[group];
  const src = table[from];
  const dst = table[to];
  if (!src || !dst || !Number.isFinite(value)) return null;
  const base = value * src.toBase;
  return round2(base / dst.toBase);
}

/* -------------------------------------------------------------------------- */
/* Curated India MSME & Infrastructure Scheme Directory                       */
/* -------------------------------------------------------------------------- */

export interface SchemeEntry {
  id: string;
  title: string;
  category: string;
  authority: string;
  officialUrl: string;
  summary: string;
  tags: string[];
}

export const FLUX_SCHEMES_CATALOG: SchemeEntry[] = [
  {
    id: 'udyam',
    title: 'Udyam MSME Registration',
    category: 'MSME Foundation',
    authority: 'Ministry of MSME, Govt. of India',
    officialUrl: 'https://udyamregistration.gov.in',
    summary: 'Free official registration enabling MSME priority lending, delayed-payment protection, and tender exemptions.',
    tags: ['msme', 'registration', 'tender', 'credit', 'udyam'],
  },
  {
    id: 'cgtmse',
    title: 'CGTMSE Credit Guarantee Scheme',
    category: 'Collateral-Free Finance',
    authority: 'SIDBI & Ministry of MSME',
    officialUrl: 'https://www.cgtmse.in',
    summary: 'Guarantee cover for collateral-free term loans and working-capital facilities via eligible lending institutions.',
    tags: ['loan', 'guarantee', 'working capital', 'collateral', 'finance'],
  },
  {
    id: 'treds',
    title: 'TReDS Receivables Discounting',
    category: 'Cash Flow',
    authority: 'RBI-regulated Platforms',
    officialUrl: 'https://www.rbi.org.in',
    summary: 'Institutional platform for MSMEs to discount approved corporate/PSU receivables faster without adding traditional debt.',
    tags: ['receivables', 'invoice', 'discounting', 'cash flow', 'msme'],
  },
  {
    id: 'samadhaan',
    title: 'MSME Samadhaan Delayed Payment Portal',
    category: 'Collections Protection',
    authority: 'Ministry of MSME',
    officialUrl: 'https://samadhaan.msme.gov.in',
    summary: 'Official filing channel for Micro & Small Enterprises facing delayed payments beyond statutory timelines.',
    tags: ['overdue', 'payment', 'collections', 'dispute', 'msme'],
  },
  {
    id: 'gem',
    title: 'GeM Government e-Marketplace',
    category: 'Public Procurement',
    authority: 'Ministry of Commerce & Industry',
    officialUrl: 'https://gem.gov.in',
    summary: 'Central portal for supplying materials, transport, and services to government departments and PSUs.',
    tags: ['tender', 'procurement', 'government', 'supply', 'gem'],
  },
  {
    id: 'pm-gatishakti',
    title: 'PM GatiShakti / Infrastructure Pipeline Awareness',
    category: 'Infra & Logistics',
    authority: 'DPIIT / India Investment Grid',
    officialUrl: 'https://indiainvestmentgrid.gov.in',
    summary: 'Reference directory of multimodal logistics and highway corridors relevant to construction-material contractors.',
    tags: ['highway', 'infrastructure', 'logistics', 'corridor', 'construction'],
  },
];

export function searchSchemesLocal(query: string): SchemeEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return FLUX_SCHEMES_CATALOG;
  return FLUX_SCHEMES_CATALOG.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.summary.toLowerCase().includes(q) ||
      s.tags.some((t) => t.includes(q)),
  );
}

/* -------------------------------------------------------------------------- */
/* Deterministic Audit Hash-Chain Verifier                                    */
/* -------------------------------------------------------------------------- */

export interface AuditChainEntry {
  seq: number;
  timestamp: string;
  actor: string;
  action: string;
  summary: string;
  prevHash: string;
  hash: string;
}

export function computeAuditDigest(payload: string): string {
  // Deterministic 64-bit-style hex digest (pure JS, sync-safe for browsers & Node tests).
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i += 1) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildChainedAuditEntries(
  rows: Array<{ timestamp: string; actor: string; action: string; summary: string }>,
): AuditChainEntry[] {
  let prevHash = '0000000000000000';
  return rows.map((row, idx) => {
    const seq = idx + 1;
    const hash = computeAuditDigest(`${seq}|${row.timestamp}|${row.actor}|${row.action}|${row.summary}|${prevHash}`);
    const entry: AuditChainEntry = { seq, ...row, prevHash, hash };
    prevHash = hash;
    return entry;
  });
}

export function verifyAuditChain(entries: AuditChainEntry[]): { ok: boolean; checked: number; brokenAt: number | null } {
  let prevHash = '0000000000000000';
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    if (!entry) continue;
    const expected = computeAuditDigest(`${entry.seq}|${entry.timestamp}|${entry.actor}|${entry.action}|${entry.summary}|${prevHash}`);
    if (entry.prevHash !== prevHash || entry.hash !== expected) {
      return { ok: false, checked: i + 1, brokenAt: entry.seq };
    }
    prevHash = entry.hash;
  }
  return { ok: true, checked: entries.length, brokenAt: null };
}
