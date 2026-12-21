// D7: Site & Project Agent (daily report, S-curve, delay-risk Class B score, RA bill draft, change-order gate).
// D8: Document Intake & 3-Way Match (classify, side-by-side confirm, GSTIN/HSN/duplicate/math check, PAN blur prompt).
import { validateGstin } from '../checks/gstin.js';
import { redactText } from '../util/redact.js';

const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export function buildSiteProjectBrief({
  projectName = '',
  dailyReport = null,
  plannedPct = null,
  actualPct = null,
  openBlockers = 0,
  requisitions = [],
  raItems = [],
  changeOrders = [],
  retentionDueDate = null,
}) {
  const variancePct = plannedPct != null && actualPct != null ? r2(Number(actualPct) - Number(plannedPct)) : null;
  const delayRiskScore = variancePct == null
    ? null
    : Math.min(100, Math.max(0, Math.round(Math.max(0, -variancePct) * 2.5 + Number(openBlockers || 0) * 10)));

  const unpricedRa = raItems.filter((it) => it.ownerRate == null);
  const raBillDraft = {
    draftOnly: true,
    gateRequired: 'G2',
    usesOwnerRatesOnly: true,
    items: raItems.map((it) => ({
      item: it.item,
      qtyCompleted: it.qtyCompleted,
      unit: it.unit,
      ownerRateVerbatim: it.ownerRate != null ? String(it.ownerRate) : 'Missing — owner must enter',
    })),
    blockedReason: unpricedRa.length ? `${unpricedRa.length} RA item(s) lack owner-supplied rates.` : null,
  };

  const pendingChangeOrders = changeOrders.filter((co) => !co.ownerApproved).map((co) => ({ ...co, gateRequired: 'G2', blocked: true }));

  return {
    ok: true,
    domain: 'D7_projects_ra',
    projectName,
    dailyReportSummary: dailyReport ? String(dailyReport).slice(0, 320) : 'No daily site report supplied.',
    sCurve: {
      plannedPct,
      actualPct,
      variancePct,
      status: variancePct == null ? 'unknown' : variancePct >= -5 ? 'on_track' : variancePct >= -12 ? 'watch' : 'at_risk',
    },
    estimate: true,
    delayRiskScore,
    delayRiskFormula: 'clamp(0..100, max(0, plannedPct - actualPct) x 2.5 + openBlockers x 10)',
    requisitionsCount: requisitions.length,
    raBillDraft,
    pendingChangeOrders,
    retentionReminderOnly: retentionDueDate ? { dueDate: retentionDueDate, note: 'Reminder only. Flux never releases retention funds.' } : null,
  };
}

export function intakeAndThreeWayMatch({
  rawText = '',
  docType = 'bill',
  gstin = '',
  hsn = '',
  invoiceRef = '',
  seenRefs = [],
  printedSubtotal = null,
  printedTax = null,
  printedTotal = null,
  po = null,
  challan = null,
  bill = null,
  panImageBlurred = false,
}) {
  const red = redactText(rawText);
  const hasD3 = red.found.length > 0;
  const gstCheck = gstin ? validateGstin(gstin) : { valid: null, reason: 'GSTIN missing' };
  const duplicate = Boolean(invoiceRef && seenRefs.some((r) => String(r).toLowerCase() === String(invoiceRef).toLowerCase()));
  const mathMismatch = printedSubtotal != null && printedTax != null && printedTotal != null
    ? Math.abs(r2(Number(printedSubtotal) + Number(printedTax)) - r2(Number(printedTotal))) > 0.05
    : null;

  const qtyPo = po?.qty ?? null;
  const qtyChallan = challan?.qty ?? null;
  const qtyBill = bill?.qty ?? null;
  const threeWayMatch = qtyPo != null && qtyChallan != null && qtyBill != null
    ? Number(qtyPo) === Number(qtyChallan) && Number(qtyChallan) === Number(qtyBill)
    : null;

  const issues = [];
  if (gstin && !gstCheck.valid) issues.push(`Invalid GSTIN: ${gstCheck.reason || 'format mismatch'}`);
  if (!hsn) issues.push('HSN/SAC missing — needs verification');
  if (duplicate) issues.push(`Duplicate invoice reference: ${invoiceRef}`);
  if (mathMismatch === true) issues.push('Printed subtotal + tax does not match printed total');
  if (threeWayMatch === false) issues.push(`3-way qty mismatch (PO: ${qtyPo}, Challan: ${qtyChallan}, Bill: ${qtyBill})`);
  if (panImageBlurred) issues.push('PAN document appears blurry — ask operator to re-upload a clear photo (never sent to model)');
  if (hasD3) issues.push(`D3 fields detected and redacted before processing: ${red.found.join(', ')}`);

  return {
    ok: true,
    domain: 'D8_intake_match',
    classifiedAs: docType,
    sideBySideConfirmRequired: true,
    redactedPreview: red.text.slice(0, 320),
    checks: {
      gstinValid: gstCheck.valid,
      hsnPresent: Boolean(hsn),
      duplicateRef: duplicate,
      printedMathMismatch: mathMismatch,
      threeWayMatch,
      d3RedactedTypes: red.found,
    },
    issues,
    needsHumanReview: issues.length > 0 || threeWayMatch !== true,
  };
}
