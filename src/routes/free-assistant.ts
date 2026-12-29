import { randomUUID } from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { z } from 'zod';
import type { RbacRequest } from '../middleware/rbac.ts';
import {
  chunkTextForStream,
  countConfiguredAssistantProviders,
  estimateTokensApprox,
  generateAssistantReply,
  getFreeAssistantStore,
  loadAssistantLimits,
  normalizeUserKey,
  type AssistantLanguage,
  type AssistantLimitsConfig,
  type AssistantMessage,
  type AssistantQuotaCheckResult,
  type AssistantQuotaStatus,
} from '../lib/free-assistant.ts';
import { getPostgresFreeAssistantStore } from '../lib/free-assistant-pg.ts';

import { sanitizeTextForAi } from '../lib/ai-privacy-guard.ts';

const attachmentSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    kind: z.enum(['csv', 'txt', 'md', 'json']),
    content: z.string().min(1).max(12_000),
  })
  .strict();

const chatBodySchema = z
  .object({
    message: z.string().trim().min(1, 'Please enter a message.').max(16_000, 'Message is too long.'),
    language: z.enum(['en', 'hi', 'auto']).default('auto'),
    attachment: attachmentSchema.optional(),
  })
  .strict();

function resolveCallerIdentity(req: Request): { userKey: string; isOwner: boolean } {
  const rbacReq = req as RbacRequest;
  const email = rbacReq.user?.email;
  const uid = rbacReq.user?.uid;
  const userKey = normalizeUserKey(email || uid || 'anonymous-local');
  // Strictly server-derived RBAC owner check — never trust client-supplied flags.
  const isOwner = rbacReq.userRole === 'owner';
  return { userKey, isOwner };
}

function writeSseEvent(res: Response, event: string, data: Record<string, unknown>): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// Prefer durable PostgreSQL/Neon Free when DATABASE_URL/SQL_* is configured;
// fall back cleanly to the atomic local JSON store during local dev or transient DB errors.
async function getStatus(params: {
  userKey: string;
  isOwner: boolean;
  limits?: AssistantLimitsConfig;
}): Promise<AssistantQuotaStatus> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      return await pg.getQuotaStatus(params);
    } catch {
      /* fall back to local JSON store */
    }
  }
  return getFreeAssistantStore().getQuotaStatus(params);
}

async function consumeQuota(params: {
  userKey: string;
  isOwner: boolean;
  limits?: AssistantLimitsConfig;
}): Promise<AssistantQuotaCheckResult> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      return await pg.consumeQuota(params);
    } catch {
      /* fall back to local JSON store */
    }
  }
  return getFreeAssistantStore().consumeQuota(params);
}

async function refundQuota(params: { userKey: string }): Promise<void> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      await pg.refundQuota(params);
      return;
    } catch {
      /* fall back to local JSON store */
    }
  }
  getFreeAssistantStore().refundQuota(params);
}

async function getHistory(userKey: string): Promise<AssistantMessage[]> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      return await pg.getHistory(userKey);
    } catch {
      /* fall back to local JSON store */
    }
  }
  return getFreeAssistantStore().getHistory(userKey);
}

async function appendMessage(userKey: string, msg: AssistantMessage): Promise<AssistantMessage[]> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      return await pg.appendMessage(userKey, msg);
    } catch {
      /* fall back to local JSON store */
    }
  }
  return getFreeAssistantStore().appendMessage(userKey, msg);
}

async function clearHistory(userKey: string): Promise<void> {
  const pg = getPostgresFreeAssistantStore(countConfiguredAssistantProviders);
  if (pg) {
    try {
      await pg.clearHistory(userKey);
      return;
    } catch {
      /* fall back to local JSON store */
    }
  }
  getFreeAssistantStore().clearHistory(userKey);
}

export function createFreeAssistantRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '128kb' }));

  router.get('/status', async (req: Request, res: Response) => {
    const { userKey, isOwner } = resolveCallerIdentity(req);
    const status = await getStatus({ userKey, isOwner });
    res.json({ ok: true, ...status });
  });

  router.get('/history', async (req: Request, res: Response) => {
    const { userKey, isOwner } = resolveCallerIdentity(req);
    const [messages, status] = await Promise.all([
      getHistory(userKey),
      getStatus({ userKey, isOwner }),
    ]);
    res.json({ ok: true, messages, status });
  });

  router.delete('/history', async (req: Request, res: Response) => {
    const { userKey, isOwner } = resolveCallerIdentity(req);
    await clearHistory(userKey);
    const status = await getStatus({ userKey, isOwner });
    res.json({ ok: true, messages: [], status });
  });

  router.post('/chat', async (req: Request, res: Response) => {
    const parsed = chatBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_MESSAGE',
        error: parsed.error.issues[0]?.message ?? 'Invalid chat payload.',
      });
      return;
    }

    const { userKey, isOwner } = resolveCallerIdentity(req);
    const limits = loadAssistantLimits();
    const inputTokens = estimateTokensApprox(parsed.data.message);
    if (inputTokens > limits.maxInputTokens) {
      res.status(400).json({
        ok: false,
        code: 'INPUT_TOKEN_LIMIT',
        error: `Message exceeds the ${limits.maxInputTokens}-token input limit (~${inputTokens} tokens). Please shorten it.`,
      });
      return;
    }

    const quota = await consumeQuota({ userKey, isOwner, limits });
    if (!quota.allowed) {
      res.status(429).json({
        ok: false,
        code: quota.code,
        error: quota.message,
        status: quota,
      });
      return;
    }

    // Stream SSE response
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const language: AssistantLanguage = parsed.data.language;
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
    });

    try {
      const priorHistory = await getHistory(userKey);
      const userMsg: AssistantMessage = {
        id: `u_${randomUUID()}`,
        role: 'user',
        text: parsed.data.message,
        language,
        createdAt: new Date().toISOString(),
      };
      await appendMessage(userKey, userMsg);

      const safeAttachment = parsed.data.attachment
        ? sanitizeTextForAi(parsed.data.attachment.content).sanitizedText.slice(0, 6_000)
        : '';
      const composedMessage = parsed.data.attachment
        ? `${parsed.data.message}\n\n[Attached ${parsed.data.attachment.kind.toUpperCase()} file "${parsed.data.attachment.name}" — sanitized excerpt]\n${safeAttachment}`
        : parsed.data.message;

      const reply = await generateAssistantReply({
        userKey,
        message: composedMessage,
        language,
        history: priorHistory,
        limits,
      });

      if (!reply) {
        await refundQuota({ userKey });
        const refundedStatus = await getStatus({ userKey, isOwner, limits });
        if (!clientClosed) {
          writeSseEvent(res, 'error', {
            code: 'NO_PROVIDER_AVAILABLE',
            error:
              'No eligible AI provider is currently available. Configure API keys in Render environment settings or try again shortly.',
            status: refundedStatus,
          });
          res.end();
        }
        return;
      }

      const assistantMsg: AssistantMessage = {
        id: `a_${randomUUID()}`,
        role: 'assistant',
        text: reply.text,
        language,
        provider: reply.provider,
        providerName: reply.providerName,
        model: reply.model,
        fallbackUsed: reply.fallbackUsed,
        createdAt: new Date().toISOString(),
      };
      await appendMessage(userKey, assistantMsg);

      if (!clientClosed) {
        const currentStatus = await getStatus({ userKey, isOwner, limits });
        writeSseEvent(res, 'meta', {
          id: assistantMsg.id,
          provider: reply.provider,
          providerName: reply.providerName,
          model: reply.model,
          fallbackUsed: reply.fallbackUsed,
          status: currentStatus,
        });

        const chunks = chunkTextForStream(reply.text, 28);
        for (const chunk of chunks) {
          if (clientClosed) break;
          writeSseEvent(res, 'delta', { text: chunk });
        }

        if (!clientClosed) {
          writeSseEvent(res, 'done', {
            message: assistantMsg,
            status: currentStatus,
          });
          res.end();
        }
      }
    } catch (error) {
      await refundQuota({ userKey });
      const errObj = error as { status?: number; code?: string; message?: string };
      if (!clientClosed) {
        const currentStatus = await getStatus({ userKey, isOwner, limits });
        writeSseEvent(res, 'error', {
          code: errObj?.code ?? 'ASSISTANT_ERROR',
          error: errObj?.message ?? 'Assistant failed to respond.',
          status: currentStatus,
        });
        res.end();
      }
    }
  });

  return router;
}
