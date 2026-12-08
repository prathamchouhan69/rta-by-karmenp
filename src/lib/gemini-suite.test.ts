import test from 'node:test';
import assert from 'node:assert/strict';
import { cosineSimilarity, GeminiSuiteError, normalizeGeminiError } from './gemini-suite.ts';

test('cosineSimilarity returns 1 for identical vectors and 0 for orthogonal or empty vectors', () => {
  assert.equal(cosineSimilarity([1, 2, 3], [1, 2, 3]), 1);
  assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
  assert.equal(cosineSimilarity([], []), 0);
  assert.equal(cosineSimilarity([0, 0], [1, 1]), 0);
  const partial = cosineSimilarity([1, 1, 0], [1, 0, 0]);
  assert.ok(partial > 0.7 && partial < 0.72);
});

test('normalizeGeminiError maps 403, 429, invalid key, and safety errors cleanly', () => {
  const err403 = normalizeGeminiError({ status: 403, message: 'PERMISSION_DENIED' });
  assert.equal(err403.status, 403);
  assert.equal(err403.code, 'PERMISSION_DENIED');

  const err429 = normalizeGeminiError(new Error('RESOURCE_EXHAUSTED quota exceeded'));
  assert.equal(err429.status, 429);
  assert.equal(err429.code, 'RESOURCE_EXHAUSTED');

  const errKey = normalizeGeminiError(new Error('API_KEY_INVALID'));
  assert.equal(errKey.status, 400);
  assert.equal(errKey.code, 'API_KEY_INVALID');

  const errSafety = normalizeGeminiError(new Error('CONTENT_BLOCKED by safety filter'));
  assert.equal(errSafety.status, 400);
  assert.equal(errSafety.code, 'CONTENT_BLOCKED');

  const passthrough = new GeminiSuiteError('Custom', 418, 'TEAPOT');
  assert.equal(normalizeGeminiError(passthrough), passthrough);
});
