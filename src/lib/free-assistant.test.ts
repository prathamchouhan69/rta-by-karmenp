import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  FreeAssistantStore,
  buildConversationPrompt,
  chunkTextForStream,
  estimateTokensApprox,
  getIstDateKey,
  getNextIstMidnightIso,
  loadAssistantLimits,
} from './free-assistant.ts';

test('IST date key and next midnight IST reset timestamp are exact', () => {
  // 2026-12-24 18:29:59Z === 2026-12-24 23:59:59 IST
  const justBeforeMidnightIst = new Date('2026-12-24T18:29:59.000Z');
  assert.equal(getIstDateKey(justBeforeMidnightIst), '2026-12-24');
  assert.equal(getNextIstMidnightIso(justBeforeMidnightIst), '2026-12-24T18:30:00.000Z');

  // 2026-12-24 18:30:00Z === 2026-12-25 00:00:00 IST
  const exactMidnightIst = new Date('2026-12-24T18:30:00.000Z');
  assert.equal(getIstDateKey(exactMidnightIst), '2026-12-25');
  assert.equal(getNextIstMidnightIso(exactMidnightIst), '2026-12-25T18:30:00.000Z');
});

test('loadAssistantLimits defaults to 20 per-user, 200 global, 2000 input tokens, 1000 output tokens', () => {
  const defaults = loadAssistantLimits({});
  assert.deepEqual(defaults, {
    userDailyLimit: 20,
    globalDailyLimit: 200,
    maxInputTokens: 2000,
    maxOutputTokens: 1000,
  });

  const custom = loadAssistantLimits({
    FLUX_FREE_DAILY_MESSAGES: '10',
    FLUX_GLOBAL_DAILY_MESSAGES: '50',
    FLUX_ASSISTANT_MAX_INPUT_TOKENS: '1500',
    FLUX_ASSISTANT_MAX_OUTPUT_TOKENS: '600',
  });
  assert.deepEqual(custom, {
    userDailyLimit: 10,
    globalDailyLimit: 50,
    maxInputTokens: 1500,
    maxOutputTokens: 600,
  });
});

test('Per-user limit, owner bypass, global limit, restart persistence, and midnight IST reset work accurately', () => {
  const dir = mkdtempSync(join(tmpdir(), 'karm-assistant-'));
  const filePath = join(dir, 'state.json');
  const day1 = new Date('2026-12-24T10:00:00.000Z'); // 15:30 IST on Dec 24
  const day2 = new Date('2026-12-24T18:30:05.000Z'); // 00:00:05 IST on Dec 25
  const limits = { userDailyLimit: 2, globalDailyLimit: 4, maxInputTokens: 2000, maxOutputTokens: 1000 };

  try {
    const store1 = new FreeAssistantStore({ filePath, now: day1 });

    // Staff user consumes 2 allowed messages
    assert.equal(store1.consumeQuota({ userKey: 'staff@firm.in', isOwner: false, limits, now: day1 }).allowed, true);
    assert.equal(store1.consumeQuota({ userKey: 'staff@firm.in', isOwner: false, limits, now: day1 }).allowed, true);

    // 3rd message blocked for staff
    const blocked = store1.consumeQuota({ userKey: 'staff@firm.in', isOwner: false, limits, now: day1 });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.code, 'USER_LIMIT_REACHED');
    assert.equal(blocked.userRemaining, 0);
    assert.match(blocked.message ?? '', /midnight IST/i);

    // Save history & verify restart persistence in a fresh instance
    store1.appendMessage('staff@firm.in', {
      id: 'm1',
      role: 'user',
      text: 'Hello assistant',
      language: 'en',
      createdAt: day1.toISOString(),
    });

    const store2 = new FreeAssistantStore({ filePath, now: day1 });
    assert.equal(store2.getHistory('staff@firm.in').length, 1);
    const reloadedStatus = store2.getQuotaStatus({ userKey: 'staff@firm.in', isOwner: false, limits, now: day1 });
    assert.equal(reloadedStatus.userUsed, 2);
    assert.equal(reloadedStatus.globalUsed, 2);

    // Owner bypasses per-user limit up to global cap (2 remaining globally)
    assert.equal(store2.consumeQuota({ userKey: 'owner@firm.in', isOwner: true, limits, now: day1 }).userRemaining, null);
    assert.equal(store2.consumeQuota({ userKey: 'owner@firm.in', isOwner: true, limits, now: day1 }).allowed, true);

    // Now global limit (4) reached -> even owner gets GLOBAL_LIMIT_REACHED
    const globalBlocked = store2.consumeQuota({ userKey: 'owner@firm.in', isOwner: true, limits, now: day1 });
    assert.equal(globalBlocked.allowed, false);
    assert.equal(globalBlocked.code, 'GLOBAL_LIMIT_REACHED');

    // Roll past midnight IST -> counts reset cleanly
    const afterMidnight = store2.getQuotaStatus({ userKey: 'staff@firm.in', isOwner: false, limits, now: day2 });
    assert.equal(afterMidnight.dateKey, '2026-12-25');
    assert.equal(afterMidnight.userUsed, 0);
    assert.equal(afterMidnight.globalUsed, 0);
    assert.equal(afterMidnight.userRemaining, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('Token estimation handles English & Hindi, history trims within budget, and streaming chunks preserve text', () => {
  assert.ok(estimateTokensApprox('Hello world') > 0);
  assert.ok(estimateTokensApprox('नमस्ते दुनिया') >= estimateTokensApprox('Hello'));

  const history = Array.from({ length: 10 }, (_, i) => ({
    id: `m${i}`,
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    text: `Message number ${i} `.repeat(20),
    language: 'en' as const,
    createdAt: new Date().toISOString(),
  }));
  const built = buildConversationPrompt(history, 'Final question', 200);
  assert.ok(built.trimmedHistoryCount > 0);
  assert.ok(built.prompt.includes('Final question'));

  const sample = 'Hello! यहाँ कोटेशन का मसौदा है:\n1. Steel 10 MT\n2. Delivery next week.';
  const chunks = chunkTextForStream(sample, 18);
  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(''), sample);
});
