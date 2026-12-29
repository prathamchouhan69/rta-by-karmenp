import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';
import { PostgresFreeAssistantStore } from './free-assistant-pg.ts';
import type { AssistantMessage } from './free-assistant.ts';

function createMockPgPool() {
  const quotas = new Map<string, number>();
  const messages: Array<{
    id: string;
    user_key: string;
    role: 'user' | 'assistant';
    text: string;
    language: 'en' | 'hi' | 'auto';
    provider: string | null;
    provider_name: string | null;
    model: string | null;
    fallback_used: boolean | null;
    created_at: string;
  }> = [];

  const runQuery = async (sql: string, params: unknown[] = []) => {
    const q = sql.trim();
    if (/^(CREATE TABLE|CREATE INDEX|BEGIN|COMMIT|ROLLBACK)/i.test(q)) {
      return { rows: [] };
    }
    if (/INSERT INTO free_assistant_quotas/i.test(q)) {
      const [dateKey, k1, k2] = params as [string, string, string];
      for (const k of [k1, k2]) {
        const key = `${dateKey}::${k}`;
        if (!quotas.has(key)) quotas.set(key, 0);
      }
      return { rows: [] };
    }
    if (/SELECT\s+user_key,\s+used_count\s+FROM\s+free_assistant_quotas/i.test(q)) {
      const [dateKey, k1, k2] = params as [string, string, string];
      return {
        rows: [k1, k2].map((k) => ({ user_key: k, used_count: quotas.get(`${dateKey}::${k}`) ?? 0 })),
      };
    }
    if (/UPDATE free_assistant_quotas[\s\S]*used_count \+ 1/i.test(q)) {
      const [dateKey, k1, k2] = params as [string, string, string];
      for (const k of [k1, k2]) {
        const key = `${dateKey}::${k}`;
        quotas.set(key, (quotas.get(key) ?? 0) + 1);
      }
      return { rows: [] };
    }
    if (/UPDATE free_assistant_quotas[\s\S]*GREATEST/i.test(q)) {
      const [dateKey, k1, k2] = params as [string, string, string];
      for (const k of [k1, k2]) {
        const key = `${dateKey}::${k}`;
        quotas.set(key, Math.max(0, (quotas.get(key) ?? 0) - 1));
      }
      return { rows: [] };
    }
    if (/INSERT INTO free_assistant_messages/i.test(q)) {
      const [id, user_key, role, text, language, provider, provider_name, model, fallback_used, created_at] = params as [
        string, string, 'user' | 'assistant', string, 'en' | 'hi' | 'auto',
        string | null, string | null, string | null, boolean | null, string,
      ];
      if (!messages.some((m) => m.id === id)) {
        messages.push({ id, user_key, role, text, language, provider, provider_name, model, fallback_used, created_at });
      }
      return { rows: [] };
    }
    if (/SELECT id, role, text/i.test(q)) {
      const [user_key, limit] = params as [string, number];
      const rows = messages
        .filter((m) => m.user_key === user_key)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, limit);
      return { rows };
    }
    if (/DELETE FROM free_assistant_messages[\s\S]*NOT IN/i.test(q)) {
      return { rows: [] };
    }
    if (/DELETE FROM free_assistant_messages/i.test(q)) {
      const [user_key] = params as [string];
      for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i]!.user_key === user_key) messages.splice(i, 1);
      }
      return { rows: [] };
    }
    throw new Error(`Unhandled mock query: ${q}`);
  };

  const pool = {
    query: runQuery,
    connect: async () => ({
      query: runQuery,
      release: () => undefined,
    }),
  };
  return pool as unknown as Pool;
}

test('PostgresFreeAssistantStore persists IST quotas, owner bypass, refunds, and redacted history', async () => {
  const pool = createMockPgPool();
  const store = new PostgresFreeAssistantStore({ pool, configuredProviders: () => 5 });
  const now = new Date('2026-12-27T06:00:00Z');
  const limits = { userDailyLimit: 2, globalDailyLimit: 3, maxInputTokens: 2000, maxOutputTokens: 1000 };

  const q1 = await store.consumeQuota({ userKey: 'staff@karm.in', isOwner: false, limits, now });
  assert.equal(q1.allowed, true);
  assert.equal(q1.userRemaining, 1);
  assert.equal(q1.configuredProviders, 5);

  const q2 = await store.consumeQuota({ userKey: 'staff@karm.in', isOwner: false, limits, now });
  assert.equal(q2.allowed, true);
  assert.equal(q2.userRemaining, 0);

  const blocked = await store.consumeQuota({ userKey: 'staff@karm.in', isOwner: false, limits, now });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, 'USER_LIMIT_REACHED');

  // Owner bypasses per-user cap but respects global cap
  const ownerOk = await store.consumeQuota({ userKey: 'owner@karm.in', isOwner: true, limits, now });
  assert.equal(ownerOk.allowed, true);
  assert.equal(ownerOk.userRemaining, null);
  assert.equal(ownerOk.globalRemaining, 0);

  await store.refundQuota({ userKey: 'owner@karm.in', now });
  const afterRefund = await store.getQuotaStatus({ userKey: 'owner@karm.in', isOwner: true, limits, now });
  assert.equal(afterRefund.globalRemaining, 1);

  const msg: AssistantMessage = {
    id: 'm1',
    role: 'user',
    text: 'Email test@example.com with key sk-1234567890abcdefghijklmnop',
    language: 'en',
    createdAt: now.toISOString(),
  };
  await store.appendMessage('staff@karm.in', msg);
  const hist = await store.getHistory('staff@karm.in');
  assert.equal(hist.length, 1);
  assert.equal(hist[0]!.text.includes('test@example.com'), false);
  assert.equal(hist[0]!.text.includes('sk-1234567890abcdefghijklmnop'), false);

  await store.clearHistory('staff@karm.in');
  assert.deepEqual(await store.getHistory('staff@karm.in'), []);
});
