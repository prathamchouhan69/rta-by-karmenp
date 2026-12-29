/**
 * Durable PostgreSQL / Neon Free storage adapter for the Flux Free-Usage Assistant.
 *
 * Keeps daily IST quotas (per-user + global) and bounded redacted chat history across
 * Render Free container restarts and redeploys. Uses parameterized queries only.
 */
import type { Pool } from 'pg';
import { createPool, isPostgresConfigured } from '../db/index.ts';
import { sanitizeTextForAi } from './ai-privacy-guard.ts';
import {
  getIstDateKey,
  getNextIstMidnightIso,
  loadAssistantLimits,
  normalizeUserKey,
  type AssistantLanguage,
  type AssistantLimitsConfig,
  type AssistantMessage,
  type AssistantQuotaCheckResult,
  type AssistantQuotaStatus,
} from './free-assistant.ts';

const GLOBAL_BUCKET_KEY = '__global__';
const MAX_HISTORY_PER_USER = 40;

export interface PgFreeAssistantOptions {
  pool?: Pool;
  configuredProviders?: () => number;
}

export class PostgresFreeAssistantStore {
  private readonly pool: Pool;
  private readonly configuredProvidersFn: () => number;
  private schemaReady = false;
  private initPromise: Promise<void> | null = null;

  constructor(options?: PgFreeAssistantOptions) {
    this.pool = options?.pool ?? createPool();
    this.configuredProvidersFn = options?.configuredProviders ?? (() => 0);
  }

  private async ensureSchema(): Promise<void> {
    if (this.schemaReady) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS free_assistant_quotas (
            date_key TEXT NOT NULL,
            user_key TEXT NOT NULL,
            used_count INTEGER NOT NULL DEFAULT 0,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            PRIMARY KEY (date_key, user_key)
          );
        `);
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS free_assistant_messages (
            id TEXT PRIMARY KEY,
            user_key TEXT NOT NULL,
            role TEXT NOT NULL,
            text TEXT NOT NULL,
            language TEXT NOT NULL DEFAULT 'auto',
            provider TEXT,
            provider_name TEXT,
            model TEXT,
            fallback_used BOOLEAN,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        await this.pool.query(`
          CREATE INDEX IF NOT EXISTS idx_free_assistant_messages_user_time
          ON free_assistant_messages (user_key, created_at DESC);
        `);
        this.schemaReady = true;
      })().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  private buildStatus(params: {
    dateKey: string;
    userUsed: number;
    globalUsed: number;
    isOwner: boolean;
    limits: AssistantLimitsConfig;
    now: Date;
  }): AssistantQuotaStatus {
    const globalRemaining = Math.max(0, params.limits.globalDailyLimit - params.globalUsed);
    const userRemaining = params.isOwner
      ? null
      : Math.max(0, params.limits.userDailyLimit - params.userUsed);
    return {
      dateKey: params.dateKey,
      resetAt: getNextIstMidnightIso(params.now),
      userUsed: params.userUsed,
      userLimit: params.limits.userDailyLimit,
      userRemaining,
      globalUsed: params.globalUsed,
      globalLimit: params.limits.globalDailyLimit,
      globalRemaining,
      ownerBypass: params.isOwner,
      maxInputTokens: params.limits.maxInputTokens,
      maxOutputTokens: params.limits.maxOutputTokens,
      configuredProviders: this.configuredProvidersFn(),
    };
  }

  async getQuotaStatus(params: {
    userKey: string;
    isOwner: boolean;
    limits?: AssistantLimitsConfig;
    now?: Date;
  }): Promise<AssistantQuotaStatus> {
    await this.ensureSchema();
    const now = params.now ?? new Date();
    const limits = params.limits ?? loadAssistantLimits();
    const dateKey = getIstDateKey(now);
    const userKey = normalizeUserKey(params.userKey);
    const { rows } = await this.pool.query<{ user_key: string; used_count: number }>(
      `SELECT user_key, used_count FROM free_assistant_quotas WHERE date_key = $1 AND user_key IN ($2, $3)`,
      [dateKey, userKey, GLOBAL_BUCKET_KEY],
    );
    let userUsed = 0;
    let globalUsed = 0;
    for (const row of rows) {
      if (row.user_key === GLOBAL_BUCKET_KEY) globalUsed = Math.max(0, Number(row.used_count) || 0);
      if (row.user_key === userKey) userUsed = Math.max(0, Number(row.used_count) || 0);
    }
    return this.buildStatus({ dateKey, userUsed, globalUsed, isOwner: params.isOwner, limits, now });
  }

  async consumeQuota(params: {
    userKey: string;
    isOwner: boolean;
    limits?: AssistantLimitsConfig;
    now?: Date;
  }): Promise<AssistantQuotaCheckResult> {
    await this.ensureSchema();
    const now = params.now ?? new Date();
    const limits = params.limits ?? loadAssistantLimits();
    const dateKey = getIstDateKey(now);
    const userKey = normalizeUserKey(params.userKey);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Lock/ensure global & user counters atomically inside transaction
      await client.query(
        `INSERT INTO free_assistant_quotas (date_key, user_key, used_count)
         VALUES ($1, $2, 0), ($1, $3, 0)
         ON CONFLICT (date_key, user_key) DO NOTHING`,
        [dateKey, GLOBAL_BUCKET_KEY, userKey],
      );
      const { rows } = await client.query<{ user_key: string; used_count: number }>(
        `SELECT user_key, used_count
         FROM free_assistant_quotas
         WHERE date_key = $1 AND user_key IN ($2, $3)
         FOR UPDATE`,
        [dateKey, GLOBAL_BUCKET_KEY, userKey],
      );
      let globalUsed = 0;
      let userUsed = 0;
      for (const row of rows) {
        if (row.user_key === GLOBAL_BUCKET_KEY) globalUsed = Math.max(0, Number(row.used_count) || 0);
        if (row.user_key === userKey) userUsed = Math.max(0, Number(row.used_count) || 0);
      }

      if (globalUsed >= limits.globalDailyLimit) {
        await client.query('ROLLBACK');
        return {
          ...this.buildStatus({ dateKey, userUsed, globalUsed, isOwner: params.isOwner, limits, now }),
          allowed: false,
          code: 'GLOBAL_LIMIT_REACHED',
          message:
            'Daily app-wide free message limit reached. Resets at midnight IST. / आज की ऐप-व्यापी नि:शुल्क संदेश सीमा पूरी हो गई है। रात 12:00 बजे IST पर रीसेट होगी।',
        };
      }

      if (!params.isOwner && userUsed >= limits.userDailyLimit) {
        await client.query('ROLLBACK');
        return {
          ...this.buildStatus({ dateKey, userUsed, globalUsed, isOwner: params.isOwner, limits, now }),
          allowed: false,
          code: 'USER_LIMIT_REACHED',
          message:
            `You have used all ${limits.userDailyLimit} free messages for today. Limit resets at midnight IST. / आज के आपके सभी ${limits.userDailyLimit} नि:शुल्क संदेश समाप्त हो चुके हैं। रात 12:00 बजे IST पर रीसेट होंगे।`,
        };
      }

      await client.query(
        `UPDATE free_assistant_quotas
         SET used_count = used_count + 1, updated_at = NOW()
         WHERE date_key = $1 AND user_key IN ($2, $3)`,
        [dateKey, GLOBAL_BUCKET_KEY, userKey],
      );
      await client.query('COMMIT');
      return {
        ...this.buildStatus({
          dateKey,
          userUsed: userUsed + 1,
          globalUsed: globalUsed + 1,
          isOwner: params.isOwner,
          limits,
          now,
        }),
        allowed: true,
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  async refundQuota(params: { userKey: string; now?: Date }): Promise<void> {
    await this.ensureSchema();
    const dateKey = getIstDateKey(params.now ?? new Date());
    const userKey = normalizeUserKey(params.userKey);
    await this.pool.query(
      `UPDATE free_assistant_quotas
       SET used_count = GREATEST(used_count - 1, 0), updated_at = NOW()
       WHERE date_key = $1 AND user_key IN ($2, $3)`,
      [dateKey, GLOBAL_BUCKET_KEY, userKey],
    );
  }

  async getHistory(userKey: string): Promise<AssistantMessage[]> {
    await this.ensureSchema();
    const key = normalizeUserKey(userKey);
    const { rows } = await this.pool.query<{
      id: string;
      role: 'user' | 'assistant';
      text: string;
      language: AssistantLanguage;
      provider: string | null;
      provider_name: string | null;
      model: string | null;
      fallback_used: boolean | null;
      created_at: Date | string;
    }>(
      `SELECT id, role, text, language, provider, provider_name, model, fallback_used, created_at
       FROM free_assistant_messages
       WHERE user_key = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [key, MAX_HISTORY_PER_USER],
    );
    return rows.reverse().map((r) => ({
      id: r.id,
      role: r.role,
      text: r.text,
      language: r.language,
      ...(r.provider ? { provider: r.provider } : {}),
      ...(r.provider_name ? { providerName: r.provider_name } : {}),
      ...(r.model ? { model: r.model } : {}),
      ...(r.fallback_used !== null ? { fallbackUsed: r.fallback_used } : {}),
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
    }));
  }

  async appendMessage(userKey: string, msg: AssistantMessage): Promise<AssistantMessage[]> {
    await this.ensureSchema();
    const key = normalizeUserKey(userKey);
    const safeText = sanitizeTextForAi(msg.text).sanitizedText;
    await this.pool.query(
      `INSERT INTO free_assistant_messages
       (id, user_key, role, text, language, provider, provider_name, model, fallback_used, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (id) DO NOTHING`,
      [
        msg.id,
        key,
        msg.role,
        safeText,
        msg.language,
        msg.provider ?? null,
        msg.providerName ?? null,
        msg.model ?? null,
        msg.fallbackUsed ?? null,
        msg.createdAt,
      ],
    );
    await this.pool.query(
      `DELETE FROM free_assistant_messages
       WHERE user_key = $1
         AND id NOT IN (
           SELECT id FROM free_assistant_messages
           WHERE user_key = $1
           ORDER BY created_at DESC
           LIMIT $2
         )`,
      [key, MAX_HISTORY_PER_USER],
    );
    return this.getHistory(key);
  }

  async clearHistory(userKey: string): Promise<void> {
    await this.ensureSchema();
    const key = normalizeUserKey(userKey);
    await this.pool.query(`DELETE FROM free_assistant_messages WHERE user_key = $1`, [key]);
  }
}

let pgSingleton: PostgresFreeAssistantStore | null = null;

export function getPostgresFreeAssistantStore(
  configuredProviders?: () => number,
): PostgresFreeAssistantStore | null {
  if (!isPostgresConfigured()) return null;
  if (!pgSingleton) {
    pgSingleton = new PostgresFreeAssistantStore(
      configuredProviders ? { configuredProviders } : {},
    );
  }
  return pgSingleton;
}
