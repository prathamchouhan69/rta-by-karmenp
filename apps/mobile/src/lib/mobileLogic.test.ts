import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFuelTripEstimate,
  computeNextStage,
  computePipelineBi,
  hashPinLocal,
  isValidPinCode,
  sanitizeApiBaseUrl,
  validateGstinLocal,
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

test('PIN validation and hashing work deterministically', () => {
  assert.equal(isValidPinCode('1234'), true);
  assert.equal(isValidPinCode('12a4'), false);
  assert.equal(isValidPinCode('123'), false);
  assert.equal(hashPinLocal('2580'), hashPinLocal('2580'));
  assert.notEqual(hashPinLocal('2580'), hashPinLocal('0000'));
});
