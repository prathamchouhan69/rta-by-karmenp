import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCollectionsPlan, buildRfqQuoteDraft } from '../src/domains/collections-rfq.js';
import { analyseTenderBoq, compareVendorQuotes } from '../src/domains/tender-procure.js';
import { analyseFleetTrip, analysePriceWatch } from '../src/domains/price-fleet.js';
import { buildSiteProjectBrief, intakeAndThreeWayMatch } from '../src/domains/site-intake.js';
import { buildCashflowScenario, runComplianceSentinel } from '../src/domains/compliance-cash.js';
import { buildCustomer360, parseVoiceFieldTranscript } from '../src/domains/customer-voice.js';

test('D1 collections autopilot ranks by overdue days, preserves verbatim balance, pauses DNC/dispute/promise, requires G4', () => {
  const res = buildCollectionsPlan({
    asOf: '2026-11-10',
    invoices: [
      { id: '1', invoiceNumber: 'INV-1', customer: 'Alpha', dueDate: '2026-10-01', balanceFormatted: '₹1,25,000.00' },
      { id: '2', invoiceNumber: 'INV-2', customer: 'Beta', dueDate: '2026-11-05', balanceFormatted: '₹42,000.00' },
      { id: '3', invoiceNumber: 'INV-3', customer: 'Gamma', dueDate: '2026-09-01', balanceFormatted: '₹90,000.00' },
    ],
    doNotContact: ['Gamma'],
    promises: [{ invoiceId: '2', promiseDate: '2026-11-12' }],
  });
  assert.equal(res.autoSendAllowed, false);
  assert.equal(res.gateRequired, 'G4');
  assert.equal(res.items[0].invoiceNumber, 'INV-3');
  assert.equal(res.items[0].pausedReason, 'do_not_contact');
  assert.equal(res.items[1].balanceVerbatim, '₹1,25,000.00');
  assert.ok(res.items[1].draftMessage.includes('₹1,25,000.00'));
  assert.equal(res.items[2].pausedReason, 'promise_to_pay');
});

test('D2 RFQ-to-quote keeps numbers verbatim, flags missing HSN/freight/validity, blocks below floor margin', () => {
  const res = buildRfqQuoteDraft({
    items: [{ item: 'TMT Steel', qtyVerbatim: '25', unit: 'MT' }],
    floorMarginPct: 12,
    estimatedMarginPct: 9,
  });
  assert.equal(res.lines[0].silentUnitConversion, false);
  assert.equal(res.floorMarginBlocked, true);
  assert.equal(res.readyForPropose, false);
  assert.ok(res.missingData.some((m) => m.includes('HSN')));
  assert.ok(res.missingData.some((m) => m.includes('Freight')));
  assert.ok(res.missingData.some((m) => m.includes('validity')));
});

test('D3 tender analyst and D4 multi-vendor RFQ comparison work safely', () => {
  const tender = analyseTenderBoq({
    title: 'Road Pack',
    closingDate: '2026-11-12',
    asOf: '2026-11-10',
    requirements: [{ requirement: 'Turnover', status: 'Unknown' }],
    clauses: ['Liquidated damages up to 10% apply.'],
    boqLines: [{ item: 'Aggregate', qty: 200, unit: 'CUM' }],
  });
  assert.equal(tender.eligibility[0].status, 'Unknown');
  assert.equal(tender.flaggedClauses.length, 1);
  assert.equal(tender.deadlineAlerts[0].triggered, true);
  assert.equal(tender.takeOff[0].unitConversionApplied, false);

  const proc = compareVendorQuotes({
    item: 'Cement',
    unit: 'bag',
    qty: 100,
    vendors: ['Vendor A', 'Vendor B'],
    quotes: [
      { vendor: 'Vendor A', baseRate: 350, gstPct: 28, freight: 2000, deliveryDays: 3 },
      { vendor: 'Vendor B', baseRate: 340, gstPct: 28, freight: null, deliveryDays: 4 },
    ],
  });
  assert.equal(proc.identicalRfqs[0].message, proc.identicalRfqs[1].message);
  assert.equal(proc.incompleteCount, 1);
  assert.equal(proc.lowestCompleteVendor, 'Vendor A');
  assert.equal(proc.comparisons[0].estimate, true);
  assert.ok(proc.comparisons[0].formula);
});

test('D5 price watch blocks seasonality under 24 months; D6 fleet matches exact 100km/4/6/₹90 = 41.67L & ₹3,750 benchmark', () => {
  const pw = analysePriceWatch({
    material: 'Bitumen',
    monthsOfHistory: 10,
    observations: [
      { vendor: 'V1', date: '2026-11-01', rate: 50 },
      { vendor: 'V2', date: '2026-10-20', rate: 52 },
      { vendor: 'V3', date: '2026-10-10', rate: 51 },
    ],
  });
  assert.equal(pw.seasonalityAllowed, false);
  assert.equal(pw.confidence, 'low');

  const fleet = analyseFleetTrip({
    distanceKm: 100,
    loadedKmpl: 4,
    emptyKmpl: 6,
    dieselPrice: 90,
    loadMt: 20,
    actualLitres: 48,
    documents: [{ vehicle: 'MP04AA1111', docType: 'Insurance', expiryDate: '2026-11-25' }],
    asOf: '2026-11-10',
  });
  assert.equal(fleet.ok, true);
  assert.equal(fleet.estimate, true);
  assert.equal(fleet.benchmark.litresPerTrip, 41.67);
  assert.equal(fleet.benchmark.fuelCostInr, 3750);
  assert.equal(fleet.variance.flagged, true);
  assert.ok(fleet.neutralVarianceNote.includes('route diversion'));
  assert.equal(fleet.expiringDocuments30d.length, 1);
});

test('D7 site/RA bill and D8 intake 3-way match enforce owner rates, D3 redaction, and PAN blur prompt', () => {
  const site = buildSiteProjectBrief({
    projectName: 'Site A',
    plannedPct: 60,
    actualPct: 45,
    openBlockers: 2,
    raItems: [{ item: 'Excavation', qtyCompleted: 10, unit: 'CUM', ownerRate: null }],
    changeOrders: [{ title: 'Extra depth', ownerApproved: false }],
    retentionDueDate: '2027-01-15',
  });
  assert.equal(site.estimate, true);
  assert.equal(site.sCurve.variancePct, -15);
  assert.ok(site.raBillDraft.blockedReason);
  assert.equal(site.pendingChangeOrders[0].blocked, true);

  const intake = intakeAndThreeWayMatch({
    rawText: 'Bill ref INV-9 PAN ABCDE1234F',
    invoiceRef: 'INV-9',
    seenRefs: ['INV-9'],
    printedSubtotal: 1000,
    printedTax: 180,
    printedTotal: 1200,
    po: { qty: 10 },
    challan: { qty: 9 },
    bill: { qty: 10 },
    panImageBlurred: true,
  });
  assert.equal(intake.checks.duplicateRef, true);
  assert.equal(intake.checks.printedMathMismatch, true);
  assert.equal(intake.checks.threeWayMatch, false);
  assert.ok(!intake.redactedPreview.includes('ABCDE1234F'));
  assert.ok(intake.issues.some((i) => i.includes('blurry')));
});

test('D9 compliance, D10 cash-flow unknown opening cash, D11 customer 360, D12 Devanagari voice parsing', () => {
  const comp = runComplianceSentinel({
    asOf: '2026-11-10',
    calendar: [
      { title: 'GSTR-3B', dueDate: '2026-11-12', ownerConfirmed: true, source: 'GST Portal', confirmedDate: '2026-11-01' },
      { title: 'TDS', dueDate: '2026-11-12', ownerConfirmed: false },
    ],
    zohoRecords: [{ id: 'it-1', type: 'item' }],
  });
  assert.equal(comp.reminders[0].reminderWindow, '3d');
  assert.equal(comp.reminders[1].status, 'needs_owner_confirmation');
  assert.equal(comp.hygieneIssues[0].issue, 'missing_hsn');

  const unknownCash = buildCashflowScenario({ openingCashInr: null, schemes: [{ title: 'Verified', verifiedSourceUrl: 'https://msme.gov.in', verifiedDate: '2026-11-01' }, { title: 'Unverified' }] });
  assert.equal(unknownCash.openingCashStatus, 'unknown');
  assert.equal(unknownCash.verifiedSchemes.length, 1);

  const cust = buildCustomer360({ customer: 'Acme', creditLimit: 500000, currentOutstanding: 600000, avgDelayDays: 10, whatsappConsent: false });
  assert.equal(cust.creditCheck.withinLimit, false);
  assert.equal(cust.greetingAllowed, false);

  const voice = parseVoiceFieldTranscript({ transcript: 'बिल अमाउंट २.५ लाख रुपये', lang: 'hi' });
  assert.equal(voice.ok, true);
  assert.equal(voice.backgroundRecording, false);
  assert.equal(voice.tapRequiredForMoney, true);
  assert.equal(voice.parsedAmounts[0].numericEstimate, 250000);
  assert.equal(parseVoiceFieldTranscript({ transcript: 'test', backgroundRecording: true }).ok, false);
});
