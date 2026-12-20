import assert from 'node:assert/strict';
import test from 'node:test';
import { extractJsonObjectFromText, rankProvidersForCall } from './ai-router.ts';

test('rankProvidersForCall respects preferFreeFirst and disabledProviders', () => {
  const prevGroq = process.env.GROQ_API_KEY;
  const prevOpenAi = process.env.OPENAI_API_KEY;
  process.env.GROQ_API_KEY = 'test-groq-key';
  process.env.OPENAI_API_KEY = 'test-openai-key';
  try {
    const ranked = rankProvidersForCall({
      configuredOnly: true,
      config: {
        priorityOrder: ['openai', 'groq'],
        disabledProviders: [],
        preferFreeFirst: true,
        updatedAt: new Date().toISOString(),
      },
    });
    assert.equal(ranked[0]?.id, 'groq');
    assert.equal(ranked[1]?.id, 'openai');

    const withDisabled = rankProvidersForCall({
      configuredOnly: true,
      config: {
        priorityOrder: ['openai', 'groq'],
        disabledProviders: ['groq'],
        preferFreeFirst: true,
        updatedAt: new Date().toISOString(),
      },
    });
    assert.equal(withDisabled.length, 1);
    assert.equal(withDisabled[0]?.id, 'openai');
  } finally {
    if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = prevGroq;
    if (prevOpenAi === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevOpenAi;
  }
});

test('extractJsonObjectFromText handles markdown fences and surrounding prose', () => {
  const fenced = '```json\n{"answer":"All good","confidenceScore":88}\n```';
  const parsed = extractJsonObjectFromText(fenced);
  assert.equal(parsed?.answer, 'All good');
  assert.equal(parsed?.confidenceScore, 88);

  const embedded = 'Here is the summary:\n{"narrative":"Steady growth","keyDrivers":["Pipeline"]}\nThanks!';
  const parsed2 = extractJsonObjectFromText(embedded);
  assert.equal(parsed2?.narrative, 'Steady growth');
  assert.equal(extractJsonObjectFromText('not json at all'), null);
});
