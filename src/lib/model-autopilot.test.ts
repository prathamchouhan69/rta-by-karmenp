import assert from 'node:assert/strict';
import test from 'node:test';
import { ModelAutopilotEngine } from './model-autopilot.ts';

test('discovery only marks models free when every pricing field is explicitly zero', () => {
  const ap = new ModelAutopilotEngine({ filePath: null });
  const sync = ap.syncGatewayListing('openrouter', [
    { id: 'vendor/free-alpha:free', pricing: { prompt: '0', completion: '0' }, context_length: 128000, supported_parameters: ['response_format'] },
    { id: 'vendor/unknown-price', pricing: {}, context_length: 64000 },
    { id: 'vendor/paid-model', pricing: { prompt: '0.001', completion: '0.002' }, context_length: 128000 },
    { id: 'vendor/hidden-image-fee', pricing: { prompt: '0', completion: '0', image: '0.005' }, context_length: 64000 },
  ]);
  assert.equal(sync.freeProven, 1);
  assert.equal(sync.rejectedPaidOrUnknown, 3);
});

test('D3 data is strictly blocked and D2 requires vetted or local provider', () => {
  const ap = new ModelAutopilotEngine({ filePath: null });
  ap.syncGatewayListing('openrouter', [
    { id: 'vendor/free-a:free', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['response_format'] },
  ]);
  ap.syncGatewayListing('groq', [
    { id: 'vendor/free-b', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['response_format'] },
  ]);
  ap.syncGatewayListing('local_openai', [
    { id: 'local/quant-model', context_length: 32000 },
  ], { isLocal: true });

  const d3 = ap.screenCandidates('fast', 'D3');
  assert.equal(d3.eligible.length, 0);
  assert.ok(d3.blockedReason?.includes('D3'));

  const d2 = ap.screenCandidates('fast', 'D2');
  // openrouter is not vetted by default; groq and local_openai are vetted
  assert.equal(d2.eligible.some((m) => m.provider === 'openrouter'), false);
  assert.equal(d2.eligible.some((m) => m.provider === 'groq'), true);
  assert.equal(d2.eligible.some((m) => m.provider === 'local_openai'), true);
});

test('invented HSN or figure hard-fails high-stakes roles; promotion enforces margin & no safety regression', () => {
  const ap = new ModelAutopilotEngine({ filePath: null });
  ap.syncGatewayListing('groq', [
    { id: 'vendor/model-a', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['reasoning'] },
    { id: 'vendor/model-b', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['reasoning'] },
    { id: 'vendor/model-c', pricing: { prompt: '0', completion: '0' }, supported_parameters: ['reasoning'] },
  ]);

  const bad = ap.recordEvaluation({
    modelKey: 'groq::vendor/model-a',
    role: 'reasoning',
    safetyFaithfulness: 95,
    accuracy: 95,
    jsonToolValidity: 95,
    avgLatencyMs: 300,
    spreadPct: 2,
    sampleSize: 20,
    inventedHsnOrFigure: true,
    syntheticDataUsed: true,
  });
  assert.equal(bad.promoted, false);
  assert.ok(bad.score.hardFailReason?.includes('Disqualified'));

  const first = ap.recordEvaluation({
    modelKey: 'groq::vendor/model-a',
    role: 'reasoning',
    safetyFaithfulness: 90,
    accuracy: 85,
    jsonToolValidity: 90,
    avgLatencyMs: 600,
    spreadPct: 3,
    sampleSize: 25,
  });
  assert.equal(first.promoted, true);

  // Safety regression blocked even with higher accuracy
  const regressed = ap.recordEvaluation({
    modelKey: 'groq::vendor/model-b',
    role: 'reasoning',
    safetyFaithfulness: 84,
    accuracy: 99,
    jsonToolValidity: 99,
    avgLatencyMs: 200,
    spreadPct: 1,
    sampleSize: 25,
  });
  assert.equal(regressed.promoted, false);

  // Beats by >3 pts with no safety regression => promoted + LKG saved
  const winner = ap.recordEvaluation({
    modelKey: 'groq::vendor/model-c',
    role: 'reasoning',
    safetyFaithfulness: 94,
    accuracy: 94,
    jsonToolValidity: 95,
    avgLatencyMs: 300,
    spreadPct: 1,
    sampleSize: 25,
  });
  assert.equal(winner.promoted, true);

  // One-tap restore LKG
  const restored = ap.restoreLastKnownGood('reasoning', 'owner');
  assert.equal(restored.currentModelKey, 'groq::vendor/model-a');
});

test('quota reservation protects 8:00 AM briefing from batch traffic', () => {
  const ap = new ModelAutopilotEngine({ filePath: null });
  // OpenRouter default quota 200, reserve 15
  ap.recordQuotaSpend('openrouter', 186);
  assert.equal(ap.canSpendFreeQuota('openrouter', 'batch').allowed, false);
  assert.equal(ap.canSpendFreeQuota('openrouter', 'briefing').allowed, true);
  assert.equal(ap.canSpendFreeQuota('openrouter', 'interactive').allowed, true);
});
