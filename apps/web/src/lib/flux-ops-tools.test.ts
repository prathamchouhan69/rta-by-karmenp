import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FLUX_ADVISORS,
  estimateBoardCalls,
  runLocalBoardSession,
  buildBoardMinutesMarkdown,
  validateGstinLocal,
  calculateTripFuelEstimate,
  calculateSteelBarWeight,
  calculateConcreteMix,
  convertConstructionUnit,
  searchSchemesLocal,
  buildChainedAuditEntries,
  verifyAuditChain,
} from './flux-ops-tools';

test('advisory board estimates calls, synthesizes conflicts, and exports minutes markdown', () => {
  assert.equal(FLUX_ADVISORS.length, 12);
  assert.equal(estimateBoardCalls(['financial']), 1);
  assert.equal(estimateBoardCalls(['financial', 'risk', 'sales', 'legal']), 5);
  assert.equal(estimateBoardCalls(FLUX_ADVISORS.map((a) => a.id)), 13);

  const session = runLocalBoardSession({
    question: 'Should we accept 45-day credit terms for the NH-46 steel tender?',
    advisorIds: ['growth', 'financial', 'risk', 'legal'],
    evidence: 'Client requested 120 MT TMT bars with 45-day credit.',
    now: new Date('2026-12-18T08:00:00Z'),
  });
  assert.equal(session.advisors.length, 4);
  assert.ok(session.conflicts.length >= 1);
  assert.ok(session.rankedActions.length >= 1);
  assert.ok(session.advisors.find((a) => a.id === 'legal')?.disclaimer);

  const md = buildBoardMinutesMarkdown(session);
  assert.match(md, /# Flux Advisory Board Minutes/);
  assert.match(md, /Chief Legal & Compliance Advisor/);
});

test('GSTIN validator verifies structure, state, PAN extraction, and checksum', () => {
  const ok = validateGstinLocal('27AAPFU0939F1ZV');
  assert.equal(ok.valid, true);
  assert.equal(ok.stateCode, '27');
  assert.equal(ok.stateName, 'Maharashtra');
  assert.equal(ok.pan, 'AAPFU0939F');

  const badChecksum = validateGstinLocal('27AAPFU0939F1Z0');
  assert.equal(badChecksum.valid, false);
  assert.equal(badChecksum.checksumOk, false);
});

test('trip fuel estimator matches worked example and flags variance', () => {
  const res = calculateTripFuelEstimate({
    distanceKm: 100,
    loadedKmpl: 4,
    emptyKmpl: 6,
    dieselPerLitre: 90,
    loadMt: 10,
    otherCharges: 500,
    returnMode: 'empty',
    actualLitres: 50,
    alertPct: 10,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.litresPerTrip, 41.67);
    assert.equal(res.fuelOutlay, 3750);
    assert.equal(res.fuelPlusOther, 4250);
    assert.equal(res.breakEvenPerMt, 425);
    assert.equal(res.variance?.flagged, true);
  }

  const invalid = calculateTripFuelEstimate({
    distanceKm: 0,
    loadedKmpl: 4,
    emptyKmpl: 6,
    dieselPerLitre: 90,
    loadMt: 10,
    otherCharges: 0,
    returnMode: 'empty',
  });
  assert.equal(invalid.ok, false);
});

test('steel weight, concrete mix, unit converter, and schemes directory compute accurately', () => {
  const steel = calculateSteelBarWeight(16, 12, 10);
  assert.ok(steel);
  assert.equal(steel.kgPerMeter, 1.58);
  assert.equal(steel.totalKg, 189.63);

  const mix = calculateConcreteMix('M20', 10);
  assert.ok(mix);
  assert.equal(mix.ratio, '1 : 1.5 : 3');
  assert.equal(mix.dryCum, 15.4);
  assert.ok(mix.cementBags50kg > 70 && mix.cementBags50kg < 90);

  assert.equal(convertConstructionUnit('mass', 2, 'mt', 'kg'), 2000);
  assert.equal(convertConstructionUnit('area', 1, 'sqm', 'sqft'), 10.76);
  assert.equal(convertConstructionUnit('volume', 1, 'brass', 'cft'), 100);

  assert.ok(searchSchemesLocal('udyam').length >= 1);
  assert.ok(searchSchemesLocal('tender').length >= 2);
});

test('audit hash-chain verifier passes intact chains and detects tampering', () => {
  const chain = buildChainedAuditEntries([
    { timestamp: '2026-12-18T02:30:00Z', actor: 'flux', action: 'briefing.built', summary: 'Daily briefing built' },
    { timestamp: '2026-12-18T03:00:00Z', actor: 'owner', action: 'board.meeting', summary: 'Cash & risk council ran' },
  ]);
  assert.deepEqual(verifyAuditChain(chain), { ok: true, checked: 2, brokenAt: null });

  const tampered = chain.map((row, idx) => (idx === 1 ? { ...row, summary: 'Forged entry' } : row));
  assert.deepEqual(verifyAuditChain(tampered), { ok: false, checked: 2, brokenAt: 2 });
});
