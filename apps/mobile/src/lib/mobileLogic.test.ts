import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFuelTripEstimate,
  computeNextStage,
  computePipelineBi,
  generatePinSalt,
  hashPinLocal,
  isValidPinCode,
  sanitizeApiBaseUrl,
  validateGstinLocal,
  verifyPinLocal,
} from './mobileLogic.ts';

test('computeNextStage advances deals cleanly and reopens lost deals', () => {
  assert.deepEqual(computeNextStage('discovery'), { stage: 'qualified', probabilityBump: 20 });
  assert.deepEqual(computeNextStage('negotiation'), { stage: 'won', probabilityBump: 100 });
  assert.deepEqual(computeNextStage('won'), { stage: 'won', probabilityBump: 0 });
  assert.deepEqual(computeNextStage('lost'), { stage: 'discovery', probabilityBump: 20 });
});

test('computePipelineBi calculates weighted pipeline, won total, and attainment accurately', () => {
  const bi = computePipelineBi(
    [
      { stage: 'negotiation', valueInr: 1_000_000, probability: 80, momentum: 'accelerating' },
      { stage: 'proposal', valueInr: 500_000, probability: 40, momentum: 'stalling' },
      { stage: 'won', valueInr: 2_000_000, probability: 100, momentum: 'accelerating' },
    ],
    7_500_000,
    10_000_000,
    2,
    4,
  );
  assert.equal(bi.totalOpen, 1_500_000);
  assert.equal(bi.weighted, 1_000_000);
  assert.equal(bi.won, 2_000_000);
  assert.equal(bi.attainmentPct, 75);
  assert.equal(bi.taskPct, 50);
  assert.equal(bi.forecast.length, 6);
  assert.equal(bi.funnel.length, 5);
});

test('validateGstinLocal accepts valid MP GSTIN and rejects malformed strings', () => {
  const ok = validateGstinLocal('23aabck1234f1z5');
  assert.equal(ok.validFormat, true);
  assert.equal(ok.stateCode, '23');
  assert.equal(ok.stateName, 'Madhya Pradesh');
  assert.equal(ok.pan, 'AABCK1234F');

  const bad = validateGstinLocal('INVALID-123');
  assert.equal(bad.validFormat, false);
});

test('calculateFuelTripEstimate returns accurate diesel, total cost, and net margin', () => {
  const est = calculateFuelTripEstimate({
    distanceKm: 400,
    mileageKmPerL: 4,
    dieselPriceInr: 95,
    tollInr: 1200,
    driverInr: 1800,
    freightRevenueInr: 20000,
  });
  assert.equal(est.litresNeeded, 100);
  assert.equal(est.fuelCostInr, 9500);
  assert.equal(est.totalTripCostInr, 12500);
  assert.equal(est.netMarginInr, 7500);
  assert.equal(est.marginPct, 37.5);
  assert.equal(est.costPerKmInr, 31.3);
});

test('sanitizeApiBaseUrl trims trailing slashes and adds http:// if missing', () => {
  assert.equal(sanitizeApiBaseUrl('https://example.com///'), 'https://example.com');
  assert.equal(sanitizeApiBaseUrl('192.168.1.10:3000/'), 'http://192.168.1.10:3000');
});

test('FIXED [SEC-003]: PIN hashing uses salted SHA-256 stretching with legacy hash compatibility', () => {
  assert.equal(isValidPinCode('1234'), true);
  assert.equal(isValidPinCode('12a4'), false);
  assert.equal(isValidPinCode('123'), false);

  const saltA = generatePinSalt();
  const saltB = generatePinSalt();
  assert.equal(saltA.length, 32);
  assert.notEqual(saltA, saltB);

  const hashA = hashPinLocal('2580', saltA);
  const hashB = hashPinLocal('2580', saltB);
  assert.ok(hashA.startsWith('s256_v2$'));
  assert.notEqual(hashA, hashB);
  assert.equal(verifyPinLocal('2580', hashA), true);
  assert.equal(verifyPinLocal('0000', hashA), false);

  // Verify legacy FNV-1a p_... hash format still unlocks so existing devices never lock out
  let legacy = 2166136261;
  const legacyInput = 'rta-karm-pin-v1:2580';
  for (let i = 0; i < legacyInput.length; i += 1) {
    legacy ^= legacyInput.charCodeAt(i);
    legacy = Math.imul(legacy, 16777619);
  }
  const legacyStored = `p_${(legacy >>> 0).toString(16)}`;
  assert.equal(verifyPinLocal('2580', legacyStored), true);
  assert.equal(verifyPinLocal('9999', legacyStored), false);
});

test('computePipelineBi handles empty deals, zero targets, and huge crore values without NaN', () => {
  const empty = computePipelineBi([], 0, 0, 0, 0);
  assert.equal(empty.weighted, 0);
  assert.equal(empty.totalOpen, 0);
  assert.equal(empty.attainmentPct, 0);
  assert.equal(empty.taskPct, 0);
  assert.ok(Number.isFinite(empty.totals90d.base));

  const big = computePipelineBi(
    [
      { stage: 'discovery', valueInr: 90_000_000, probability: 30, momentum: 'steady' },
      { stage: 'won', valueInr: 50_000_000, probability: 100, momentum: 'accelerating' },
      { stage: 'lost', valueInr: 20_000_000, probability: 0, momentum: 'at_risk' },
    ],
    150_000_000,
    100_000_000,
    5,
    5,
  );
  assert.equal(big.attainmentPct, 100);
  assert.equal(big.totalOpen, 90_000_000);
  assert.equal(big.weighted, 27_000_000);
  assert.equal(big.won, 50_000_000);
  assert.equal(big.funnel.reduce((s, f) => s + f.totalInr, 0), big.totalOpen + big.won);
});

test('FIXED [MOB-001]: calculateFuelTripEstimate computes fuel cost from unrounded litres', () => {
  // Exact: 100 km / 3 km/L = 33.3333... L * ₹95 = ₹3,166.666... -> ₹3,167
  const est = calculateFuelTripEstimate({
    distanceKm: 100,
    mileageKmPerL: 3,
    dieselPriceInr: 95,
    tollInr: 0,
    driverInr: 0,
    freightRevenueInr: 5000,
  });
  assert.equal(est.litresNeeded, 33.3);
  assert.equal(est.fuelCostInr, 3167);
});

test('FIXED [SEC-001]: sanitizeApiBaseUrl defaults public hosts to https:// while preserving local dev http://', () => {
  assert.equal(sanitizeApiBaseUrl(''), 'http://localhost:3000');
  assert.equal(sanitizeApiBaseUrl('localhost:3000'), 'http://localhost:3000');
  assert.equal(sanitizeApiBaseUrl('192.168.1.10:3000'), 'http://192.168.1.10:3000');
  assert.equal(sanitizeApiBaseUrl('10.0.0.5:3000'), 'http://10.0.0.5:3000');
  assert.equal(sanitizeApiBaseUrl('172.16.0.10:3000'), 'http://172.16.0.10:3000');
  assert.equal(sanitizeApiBaseUrl('api.example.com'), 'https://api.example.com');
  assert.equal(sanitizeApiBaseUrl('ais-pre.run.app/'), 'https://ais-pre.run.app');
});

