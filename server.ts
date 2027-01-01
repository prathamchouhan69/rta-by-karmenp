import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { accessSync, constants as fsConstants, existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { prepareEnvironment } from './apps/gateway/src/config.mjs';
import { startGateway } from './apps/gateway/src/server.mjs';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { attachRbacRole, DEFAULT_OWNER_EMAILS, type RbacRequest } from './src/middleware/rbac.ts';
import { createLaunchOpsRouter } from './src/routes/launch-ops.ts';
import { closePool } from './src/db/index.ts';
import { getOrCreateUser } from './src/db/users.ts';
import {
  createWorkspaceNote,
  createWorkspacePin,
  deleteWorkspaceNote,
  deleteWorkspacePin,
  listWorkspaceActivity,
  listWorkspaceNotes,
  listWorkspacePins,
  recordWorkspaceActivity,
  updateWorkspaceNote,
  type UpdateNoteInput,
} from './src/db/workspace.ts';
import { createBusinessOsRouter } from './src/routes/business-os.ts';
import { createAiSuiteRouter } from './src/routes/ai-suite.ts';
import { createFreeAssistantRouter } from './src/routes/free-assistant.ts';
import { createFluxWorkspaceRouter } from './src/routes/flux-workspace.ts';
import { createV1ControlCenterRouter } from './src/routes/v1-control-center.ts';
import { createLiveChannelRouter } from './src/routes/live-channel.ts';
import { createV3AgentsRouter } from './src/routes/v3-agents.ts';
import { attachLiveTranslateWebSocket } from './src/lib/live-translate-ws.ts';

const HOST = process.env.HOST || '0.0.0.0';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const PREFERRED_PORT = Number(
  process.env.APP_PORT || (IS_PRODUCTION ? process.env.PORT : undefined) || 3000,
);
const GATEWAY_HOST = '127.0.0.1';
const PREFERRED_GATEWAY_PORT = Number(process.env.GATEWAY_PORT || 8787);
const PREFERRED_FLUX_PORT = Number(process.env.FLUX_PORT || 8788);

function logStructured(level: 'info' | 'warn' | 'error', event: string, fields: Record<string, unknown> = {}) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    service: 'karm-app',
    event,
    ...fields,
  };
  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else console.warn(line);
}

async function isPortFree(port: number, host: string): Promise<boolean> {
  return new Promise((resolveCheck) => {
    const tester = net.createServer();
    tester.once('error', () => resolveCheck(false));
    tester.once('listening', () => {
      tester.close(() => resolveCheck(true));
    });
    tester.listen(port, host);
  });
}

async function resolveAvailablePort(
  preferredPort: number,
  host: string,
  maxOffset = 20,
  excludePorts: Set<number> = new Set(),
): Promise<number> {
  for (let offset = 0; offset <= maxOffset; offset += 1) {
    const candidate = preferredPort + offset;
    if (candidate > 65_535) break;
    if (excludePorts.has(candidate)) continue;
    if (await isPortFree(candidate, host)) {
      if (offset > 0) {
        logStructured('warn', 'port_reassigned', { host, preferredPort, assignedPort: candidate });
      }
      return candidate;
    }
  }
  return new Promise((resolveEphemeral, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, host, () => {
      const addr = probe.address();
      const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
      probe.close(() => resolveEphemeral(port));
    });
  });
}

function parseAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  const rawList = [
    process.env.APP_ORIGIN,
    process.env.APP_PUBLIC_URL,
    ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
  ];
  for (const item of rawList) {
    const trimmed = item?.trim();
    if (!trimmed) continue;
    try {
      origins.add(new URL(trimmed).origin);
    } catch {
      // Ignore invalid origin strings cleanly
    }
  }
  return origins;
}

const isPlaceholder = (value?: string, envKey?: string) => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.startsWith('replace-')) return true;
  if (envKey && (trimmed === `MY_${envKey}` || trimmed.startsWith(`MY_${envKey}_`))) return true;
  return false;
};

function ensureWritableDir(preferredDir: string, fallbackDir: string): string {
  for (const candidate of [preferredDir, fallbackDir]) {
    try {
      mkdirSync(candidate, { recursive: true });
      accessSync(candidate, fsConstants.R_OK | fsConstants.W_OK);
      const probe = join(candidate, `.write-probe-${process.pid}`);
      writeFileSync(probe, '');
      unlinkSync(probe);
      return candidate;
    } catch {
      // Try next candidate
    }
  }
  return fallbackDir;
}

function prepareServerRuntimeEnv(gatewayPort: number, fluxPort: number): NodeJS.ProcessEnv {
  const defaultProxyDir = process.env.DATA_DIR || resolve('apps/proxy/.data');
  process.env.DATA_DIR = ensureWritableDir(defaultProxyDir, resolve(tmpdir(), 'karm-os-data', 'proxy'));
  if (process.env.FLUX_DATA_DIR !== 'memory') {
    const defaultFluxDir = process.env.FLUX_DATA_DIR || (IS_PRODUCTION ? '/data/flux' : resolve('.data/flux'));
    process.env.FLUX_DATA_DIR = ensureWritableDir(defaultFluxDir, resolve(tmpdir(), 'karm-os-data', 'flux'));
  }
  // Normalize APP_ORIGIN from APP_PUBLIC_URL when provided
  if (!process.env.APP_ORIGIN && process.env.APP_PUBLIC_URL) {
    try {
      process.env.APP_ORIGIN = new URL(process.env.APP_PUBLIC_URL).origin;
    } catch {
      // Keep unset if invalid URL
    }
  }

  // Default Zoho data center to India when omitted so users only need the 4 Zoho codes.
  if (isPlaceholder(process.env.ZOHO_DC, 'ZOHO_DC')) {
    process.env.ZOHO_DC = 'in';
  }

  // Mirror GEMINI_API_KEY <-> GOOGLE_AI_API_KEY when only one is supplied so Flux and
  // the main server share the single key automatically without duplicate secret entries.
  const hasGeminiKey = !isPlaceholder(process.env.GEMINI_API_KEY, 'GEMINI_API_KEY');
  const hasGoogleAiKey = !isPlaceholder(process.env.GOOGLE_AI_API_KEY, 'GOOGLE_AI_API_KEY');
  if (hasGeminiKey && !hasGoogleAiKey) {
    process.env.GOOGLE_AI_API_KEY = process.env.GEMINI_API_KEY!.trim();
  } else if (hasGoogleAiKey && !hasGeminiKey) {
    process.env.GEMINI_API_KEY = process.env.GOOGLE_AI_API_KEY!.trim();
  }

  // Auto-enable live Zoho mode (and direct create/edit unless explicitly locked to false)
  // whenever all 4 Zoho API codes are set and ZOHO_MODE is not explicitly mock/practice.
  const requiredZoho = ['ZOHO_CLIENT_ID', 'ZOHO_CLIENT_SECRET', 'ZOHO_REFRESH_TOKEN', 'ZOHO_ORG_ID'] as const;
  const missingZoho = requiredZoho.filter((name) => isPlaceholder(process.env[name]));
  const rawZohoMode = (process.env.ZOHO_MODE || '').trim().toLowerCase();
  const explicitPractice = rawZohoMode === 'mock' || rawZohoMode === 'practice';
  const rawWriteFlag = (process.env.ZOHO_WRITE_ENABLED || '').trim().toLowerCase();
  const canWriteLive = !explicitPractice && missingZoho.length === 0;
  if (!canWriteLive) {
    process.env.ZOHO_WRITE_ENABLED = 'false';
  } else if (!rawWriteFlag || /^(true|1|yes|on)$/.test(rawWriteFlag)) {
    // Live draft writes default to ON with the 4 Zoho codes unless explicitly disabled.
    process.env.ZOHO_WRITE_ENABLED = 'true';
  } else {
    process.env.ZOHO_WRITE_ENABLED = 'false';
  }
  if (!explicitPractice && missingZoho.length === 0) {
    process.env.ZOHO_MODE = 'live';
    if (!rawZohoMode) {
      logStructured('info', 'zoho_auto_live_enabled', {
        reason: 'All 4 Zoho codes detected; live mode enabled automatically',
        writeEnabled: process.env.ZOHO_WRITE_ENABLED === 'true',
        dc: process.env.ZOHO_DC,
      });
    }
  } else if (rawZohoMode === 'live' && missingZoho.length > 0) {
    process.env.ZOHO_MODE = 'mock';
    logStructured('warn', 'zoho_live_fallback_to_practice', {
      reason: 'Live Zoho mode requested without complete credentials; starting in practice mode',
      missing: missingZoho,
    });
  } else {
    process.env.ZOHO_MODE = 'mock';
  }

  const effectiveProduction = IS_PRODUCTION && Boolean(process.env.APP_ORIGIN) && Boolean(process.env.DATABASE_URL);
  if (!effectiveProduction) {
    process.env.NODE_ENV = IS_PRODUCTION ? 'development' : (process.env.NODE_ENV || 'development');
    if (isPlaceholder(process.env.SETUP_CODE)) {
      delete process.env.SETUP_CODE;
    }
    if (isPlaceholder(process.env.SESSION_SECRET)) {
      delete process.env.SESSION_SECRET;
    }
    prepareEnvironment(process.env);
  } else {
    // Even if strict production flags are present, prevent literal example "replace-*"
    // values from crashing a preview container before secrets are rotated.
    if (isPlaceholder(process.env.SETUP_CODE)) {
      process.env.SETUP_CODE = randomBytes(24).toString('hex');
      logStructured('warn', 'ephemeral_setup_code_generated', {
        reason: 'SETUP_CODE was unset or left as an example placeholder',
      });
    }
    if (isPlaceholder(process.env.SESSION_SECRET) || (process.env.SESSION_SECRET?.length ?? 0) < 32) {
      process.env.SESSION_SECRET = randomBytes(32).toString('hex');
    }
    prepareEnvironment(process.env);
  }

  process.env.HOST = GATEWAY_HOST;
  process.env.GATEWAY_HOST = GATEWAY_HOST;
  process.env.PORT = String(gatewayPort);
  process.env.FLUX_PORT = String(fluxPort);
  const trimmedFluxOwnerPassword = (process.env.FLUX_OWNER_PASSWORD ?? '').trim();
  if (trimmedFluxOwnerPassword.length < 12) {
    if (effectiveProduction) {
      throw new Error('FLUX_OWNER_PASSWORD must be set to at least 12 characters in production.');
    }
    process.env.FLUX_OWNER_PASSWORD = randomBytes(16).toString('hex');
  } else {
    process.env.FLUX_OWNER_PASSWORD = trimmedFluxOwnerPassword;
  }
  return process.env;
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

const httpUrlSchema = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'Pin URL must use http or https.' },
  );

const createPinSchema = z.object({
  service: z.string().trim().min(1).max(40),
  externalId: z.string().trim().min(1).max(240),
  title: z.string().trim().min(1).max(240),
  subtitle: z.string().trim().max(300).optional().nullable(),
  url: httpUrlSchema.optional().nullable(),
  metadata: z
    .record(z.string(), z.unknown())
    .refine((obj) => Buffer.byteLength(JSON.stringify(obj), 'utf8') <= 16_384, {
      message: 'Pin metadata exceeds maximum allowed size.',
    })
    .optional()
    .nullable(),
});

const createNoteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(10_000),
  tag: z.string().trim().max(40).optional(),
  pinned: z.boolean().optional(),
});

const updateNoteSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().trim().min(1).max(10_000).optional(),
  tag: z.string().trim().max(40).optional(),
  pinned: z.boolean().optional(),
});

const createActivitySchema = z.object({
  service: z.string().trim().min(1).max(40),
  action: z.string().trim().min(1).max(80),
  targetLabel: z.string().trim().min(1).max(240),
});

async function resolveDbUser(req: AuthRequest) {
  const tokenUser = req.user;
  if (!tokenUser?.uid) {
    throw new Error('Authenticated user identity missing');
  }
  const email = typeof tokenUser.email === 'string' && tokenUser.email ? tokenUser.email : `${tokenUser.uid}@firebase.local`;
  const displayName = typeof tokenUser.name === 'string' ? tokenUser.name : null;
  const photoUrl = typeof tokenUser.picture === 'string' ? tokenUser.picture : null;
  return getOrCreateUser(tokenUser.uid, email, displayName, photoUrl);
}

function createApiDbRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));

  router.get('/me', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      res.json({ ok: true, user });
    } catch (error) {
      logStructured('error', 'db_me_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to load workspace profile.' });
    }
  });

  router.get('/pins', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const pins = await listWorkspacePins(user.uid);
      res.json({ ok: true, pins });
    } catch (error) {
      logStructured('error', 'db_list_pins_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to load pinned items.' });
    }
  });

  router.post('/pins', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const parsed = createPinSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid pin payload.';
        res.status(400).json({ error: message });
        return;
      }

      const pin = await createWorkspacePin(user.id, {
        service: parsed.data.service,
        externalId: parsed.data.externalId,
        title: parsed.data.title,
        subtitle: parsed.data.subtitle || null,
        url: parsed.data.url || null,
        metadata: parsed.data.metadata ?? null,
      });
      res.status(201).json({ ok: true, pin });
    } catch (error) {
      logStructured('error', 'db_create_pin_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to pin item.' });
    }
  });

  router.delete('/pins/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid pin id.' });
        return;
      }
      const deleted = await deleteWorkspacePin(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Pinned item not found.' });
        return;
      }
      res.json({ ok: true, id: deleted.id });
    } catch (error) {
      logStructured('error', 'db_delete_pin_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to remove pinned item.' });
    }
  });

  router.get('/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const notes = await listWorkspaceNotes(user.uid);
      res.json({ ok: true, notes });
    } catch (error) {
      logStructured('error', 'db_list_notes_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to load notes.' });
    }
  });

  router.post('/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const parsed = createNoteSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'title and content are required.';
        res.status(400).json({ error: message });
        return;
      }

      const note = await createWorkspaceNote(user.id, {
        title: parsed.data.title,
        content: parsed.data.content,
        tag: parsed.data.tag || 'general',
        pinned: Boolean(parsed.data.pinned),
      });
      res.status(201).json({ ok: true, note });
    } catch (error) {
      logStructured('error', 'db_create_note_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to save note.' });
    }
  });

  router.patch('/notes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid note id.' });
        return;
      }

      const parsed = updateNoteSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        const message = parsed.error.issues[0]?.message || 'Invalid note update.';
        res.status(400).json({ error: message });
        return;
      }

      const patch: UpdateNoteInput = {};
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
      if (parsed.data.content !== undefined) patch.content = parsed.data.content;
      if (parsed.data.tag !== undefined) patch.tag = parsed.data.tag || 'general';
      if (parsed.data.pinned !== undefined) patch.pinned = parsed.data.pinned;

      const updated = await updateWorkspaceNote(user.id, id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ ok: true, note: updated });
    } catch (error) {
      logStructured('error', 'db_update_note_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to update note.' });
    }
  });

  router.delete('/notes/:id', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const id = parsePositiveId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid note id.' });
        return;
      }
      const deleted = await deleteWorkspaceNote(user.id, id);
      if (!deleted) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      res.json({ ok: true, id: deleted.id });
    } catch (error) {
      logStructured('error', 'db_delete_note_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to delete note.' });
    }
  });

  router.get('/activity', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const activity = await listWorkspaceActivity(user.uid);
      res.json({ ok: true, activity });
    } catch (error) {
      logStructured('error', 'db_list_activity_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to load activity.' });
    }
  });

  router.post('/activity', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const parsed = createActivitySchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'service, action, and targetLabel are required.' });
        return;
      }
      const entry = await recordWorkspaceActivity(
        user.id,
        parsed.data.service,
        parsed.data.action,
        parsed.data.targetLabel,
      );
      res.status(201).json({ ok: true, entry });
    } catch (error) {
      logStructured('error', 'db_record_activity_failed', { error: (error as Error).message });
      res.status(500).json({ error: 'Unable to record activity.' });
    }
  });

  router.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    if (err.type === 'entity.too.large' || err.status === 413) {
      res.status(413).json({ error: 'Request payload too large.' });
      return;
    }
    next(err);
  });

  return router;
}

function forwardToGateway(gatewayPort: number) {
  return (req: Request, res: Response) => {
    const headers: http.OutgoingHttpHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (lower === 'host' || lower === 'origin' || lower === 'connection') continue;
      if (value !== undefined) headers[key] = value;
    }
    headers.host = `${GATEWAY_HOST}:${gatewayPort}`;

    const upstream = http.request(
      {
        hostname: GATEWAY_HOST,
        port: gatewayPort,
        path: req.originalUrl,
        method: req.method,
        headers,
      },
      (upstreamRes) => {
        const responseHeaders: http.OutgoingHttpHeaders = { ...upstreamRes.headers };
        delete responseHeaders['transfer-encoding'];
        res.writeHead(upstreamRes.statusCode || 502, responseHeaders);
        upstreamRes.pipe(res);
      },
    );

    upstream.setTimeout(30_000, () => {
      upstream.destroy(new Error('Gateway upstream timeout'));
      if (!res.headersSent) {
        res.status(504).json({ ok: false, error: { code: 'GATEWAY_TIMEOUT', message: 'Gateway request timed out' } });
      } else if (!res.writableEnded) {
        res.destroy();
      }
    });

    upstream.on('error', (error) => {
      logStructured('error', 'gateway_proxy_error', { error: error.message });
      if (!res.headersSent) {
        res.status(502).json({ ok: false, error: { code: 'GATEWAY_UNAVAILABLE', message: 'Gateway is unavailable' } });
      } else if (!res.writableEnded) {
        res.destroy();
      }
    });

    req.on('aborted', () => upstream.destroy());
    req.on('error', () => upstream.destroy());
    res.on('close', () => {
      if (!res.writableEnded) upstream.destroy();
    });

    req.pipe(upstream);
  };
}

async function main() {
  const gatewayPort = await resolveAvailablePort(PREFERRED_GATEWAY_PORT, GATEWAY_HOST);
  const fluxPort = await resolveAvailablePort(
    PREFERRED_FLUX_PORT,
    GATEWAY_HOST,
    20,
    new Set([gatewayPort]),
  );
  let appPort = process.env.PORT_AUTO_INCREMENT === 'true'
    ? await resolveAvailablePort(PREFERRED_PORT, HOST)
    : PREFERRED_PORT;
  if (appPort !== 3000 && !(await isPortFree(appPort, HOST)) && (await isPortFree(3000, HOST))) {
    logStructured('warn', 'port_fallback_3000', { host: HOST, occupiedPort: appPort, assignedPort: 3000 });
    appPort = 3000;
  }

  const gatewayEnv = prepareServerRuntimeEnv(gatewayPort, fluxPort);
  const allowedOrigins = parseAllowedOrigins();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Request correlation ID & structured request logging
  app.use((req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.header('x-request-id');
    const reqId = incomingId && /^[A-Za-z0-9._-]{4,64}$/.test(incomingId) ? incomingId : randomUUID();
    res.setHeader('X-Request-Id', reqId);
    const start = Date.now();
    res.on('finish', () => {
      if (IS_PRODUCTION || res.statusCode >= 500) {
        logStructured(res.statusCode >= 500 ? 'error' : 'info', 'http_request', {
          reqId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
        });
      }
    });
    next();
  });

  // Security & App Transport Security headers
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=(self)');
    const forwardedProto = (String(req.headers['x-forwarded-proto'] || '').split(',')[0] ?? '').trim();
    if (req.secure || forwardedProto === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const origin = req.header('Origin');
    if (origin && allowedOrigins.size > 0 && allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key, X-Confirm-Action, X-Request-Id');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, status: 'healthy', service: 'karm-app' });
  });
  app.get('/healthz', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      status: 'healthy',
      service: 'karm-app',
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });
  app.get('/health/live', (_req: Request, res: Response) => {
    res.json({ ok: true, status: 'alive', service: 'karm-app', uptimeSec: Math.round(process.uptime()), at: new Date().toISOString() });
  });
  app.get('/health/ready', (_req: Request, res: Response) => {
    res.redirect(307, '/v1/health/ready');
  });

  const server = http.createServer(app);
  const liveTranslateWss = attachLiveTranslateWebSocket(server);
  let gateway: { close: () => Promise<void> } | null = null;
  let closeFrontend = async () => {};
  let frontendMiddleware: express.RequestHandler | null = null;
  let bootError: Error | null = null;

  const webRoot = resolve('apps/web');
  const distDir = resolve('apps/web/dist');

  const bootSubsystems = async () => {
    const gatewayBoot = startGateway({ env: gatewayEnv }).then((gw) => {
      gateway = gw;
    });

    const frontendBoot = (async () => {
      if (IS_PRODUCTION && existsSync(distDir)) {
        const staticHandler = express.static(distDir, {
          index: false,
          maxAge: '7d',
          setHeaders: (res, filePath) => {
            if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.json') || filePath.endsWith('.html')) {
              res.setHeader('Cache-Control', 'no-cache');
            }
          },
        });
        frontendMiddleware = (req, res, next) => {
          staticHandler(req, res, (err) => {
            if (err) return next(err);
            res.sendFile(resolve(distDir, 'index.html'));
          });
        };
      } else {
        const webVitePath = resolve(webRoot, 'node_modules/vite/dist/node/index.js');
        const rootVitePath = resolve('node_modules/vite/dist/node/index.js');
        const vitePath = existsSync(webVitePath) ? webVitePath : rootVitePath;
        const viteMod = (await import(pathToFileURL(vitePath).href)) as {
          createServer?: (opts: Record<string, unknown>) => Promise<{
            middlewares: express.RequestHandler;
            close: () => Promise<void>;
          }>;
          default?: {
            createServer?: (opts: Record<string, unknown>) => Promise<{
              middlewares: express.RequestHandler;
              close: () => Promise<void>;
            }>;
          };
        };
        const createViteServer = viteMod.createServer ?? viteMod.default?.createServer;
        if (!createViteServer) {
          throw new Error('Vite createServer API could not be resolved');
        }
        const webReactPluginPath = resolve(webRoot, 'node_modules/@vitejs/plugin-react/dist/index.mjs');
        const rootReactPluginPath = resolve('node_modules/@vitejs/plugin-react/dist/index.mjs');
        const reactPluginPath = existsSync(webReactPluginPath) ? webReactPluginPath : rootReactPluginPath;
        const reactPluginMod = (await import(pathToFileURL(reactPluginPath).href)) as {
          default?: () => unknown;
        };
        const reactPlugin = reactPluginMod.default;
        const viteCacheDir = ensureWritableDir(
          resolve(webRoot, 'node_modules/.vite'),
          resolve(tmpdir(), 'karm-os-vite-cache'),
        );
        const vite = await createViteServer({
          configFile: false,
          root: webRoot,
          cacheDir: viteCacheDir,
          resolve: {
            alias: {
              '@karm/shared': resolve('packages/shared/src/index.ts'),
            },
          },
          optimizeDeps: {
            include: ['react', 'react-dom', 'react/jsx-runtime', 'lucide-react', 'recharts', 'zod'],
          },
          plugins: reactPlugin ? [reactPlugin()] : [],
          server: {
            middlewareMode: true,
            hmr: false,
            fs: {
              allow: [resolve('.')],
            },
          },
          appType: 'spa',
        });
        frontendMiddleware = vite.middlewares;
        closeFrontend = () => vite.close();
      }
    })();

    await Promise.all([gatewayBoot, frontendBoot]);
  };

  const subsystemsReady = bootSubsystems().catch((err) => {
    bootError = err instanceof Error ? err : new Error(String(err));
    logStructured('error', 'subsystems_boot_failed', { error: bootError.message });
  });

  // Gate API & frontend traffic cleanly until parallel gateway + Vite boot finishes
  app.use((_req: Request, res: Response, next: NextFunction) => {
    subsystemsReady.then(() => {
      if (bootError) {
        res.status(503).json({ ok: false, error: { code: 'BOOT_FAILED', message: bootError.message } });
        return;
      }
      next();
    }, next);
  });

  const gatewayHandler = forwardToGateway(gatewayPort);
  app.use('/api/db', createApiDbRouter());
  app.post('/api/business-os/auth/google-session', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const userEmail = (req.user?.email || '').trim().toLowerCase();
      const emailVerified = req.user?.email_verified === true;
      const envOwnersRaw = process.env.OWNER_EMAILS || process.env.KARM_OWNER_EMAIL || '';
      const allowed = new Set(
        (envOwnersRaw.trim() ? envOwnersRaw.split(',') : DEFAULT_OWNER_EMAILS)
          .map((entry) => entry.trim().toLowerCase())
          .filter(Boolean),
      );
      if (!userEmail || !emailVerified || !allowed.has(userEmail)) {
        res.status(403).json({
          ok: false,
          error: { code: 'OWNER_ONLY', message: 'A verified Owner Google account is required for live Zoho access.' },
        });
        return;
      }

      const setupCode = process.env.SETUP_CODE || '';
      if (!setupCode) {
        res.status(503).json({
          ok: false,
          error: { code: 'SETUP_CODE_UNAVAILABLE', message: 'Workspace session bridge is not initialized.' },
        });
        return;
      }

      const upstreamRes = await fetch(`http://${GATEWAY_HOST}:${gatewayPort}/api/v1/auth/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ setup_code: setupCode }),
      });
      const setCookie = upstreamRes.headers.getSetCookie?.() ?? [];
      if (setCookie.length > 0) {
        res.setHeader('Set-Cookie', setCookie);
      } else {
        const singleCookie = upstreamRes.headers.get('set-cookie');
        if (singleCookie) res.setHeader('Set-Cookie', singleCookie);
      }
      const payload = await upstreamRes.json().catch(() => null);
      res.status(upstreamRes.status).json(
        payload ?? { ok: false, error: { code: 'BRIDGE_ERROR', message: 'Could not open live workspace session.' } },
      );
    } catch (error) {
      logStructured('error', 'google_session_bridge_failed', {
        error: error instanceof Error ? error.message : 'unknown',
      });
      res.status(502).json({
        ok: false,
        error: { code: 'GATEWAY_UNAVAILABLE', message: 'Could not connect to the workspace gateway.' },
      });
    }
  });
  // Auth enforced by default across all business-critical routes.
  // Explicitly set ENFORCE_BUSINESS_OS_AUTH=false only for isolated local development.
  const enforceBusinessOsAuth = process.env.ENFORCE_BUSINESS_OS_AUTH !== 'false';
  const businessOsAuthGuard: express.RequestHandler = enforceBusinessOsAuth
    ? (req, res, next) => {
        if (req.path === '/readiness' || req.path === '/health/ready') {
          next();
          return;
        }
        void requireAuth(req as AuthRequest, res, (err?: unknown) => {
          if (err) {
            next(err);
            return;
          }
          void attachRbacRole(req as RbacRequest, res, next);
        });
      }
    : (_req, _res, next) => next();

  app.use(
    '/api/business-os',
    businessOsAuthGuard,
    createBusinessOsRouter({
      onZohoConfigChanged: async () => {
        const proxyModule = await import('./apps/proxy/src/server.mjs');
        proxyModule.syncRuntimeZohoConfig(process.env);
      },
      openGatewaySession: async () => {
        const setupCode = process.env.SETUP_CODE || '';
        if (!setupCode) {
          return { status: 503, setCookies: [], payload: null };
        }
        const upstreamRes = await fetch(`http://${GATEWAY_HOST}:${gatewayPort}/api/v1/auth/session`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ setup_code: setupCode }),
        });
        const setCookie = upstreamRes.headers.getSetCookie?.() ?? [];
        const singleCookie = upstreamRes.headers.get('set-cookie');
        const setCookies = setCookie.length > 0 ? setCookie : singleCookie ? [singleCookie] : [];
        const payload = await upstreamRes.json().catch(() => null);
        return { status: upstreamRes.status, setCookies, payload };
      },
    }),
  );
  app.use(
    '/api/launch',
    (req, res, next) => {
      if (
        req.method === 'POST' &&
        req.path === '/backups/trigger' &&
        Boolean(req.get('x-backup-cron-secret')?.trim())
      ) {
        next();
        return;
      }
      businessOsAuthGuard(req, res, next);
    },
    createLaunchOpsRouter(),
  );
  app.use('/api/ai-suite', businessOsAuthGuard, createAiSuiteRouter());
  app.use('/api/free-assistant', businessOsAuthGuard, createFreeAssistantRouter());
  app.use('/api/flux-workspace', businessOsAuthGuard, createFluxWorkspaceRouter());
  const liveChannel = createLiveChannelRouter();
  app.use('/v1/events', businessOsAuthGuard, liveChannel);
  app.use('/api/business-os/live', businessOsAuthGuard, liveChannel);
  const v3Agents = createV3AgentsRouter();
  app.use('/v1/agents', businessOsAuthGuard, v3Agents);
  app.use('/api/business-os/v1/agents', businessOsAuthGuard, v3Agents);
  const v1ControlCenter = createV1ControlCenterRouter();
  app.use('/v1', businessOsAuthGuard, v1ControlCenter);
  app.use('/api/business-os/v1', businessOsAuthGuard, v1ControlCenter);
  app.use('/api', gatewayHandler);
  app.use('/flux', (req, res, next) => {
    // Browser deep links share this prefix with the Flux API. Only explicit
    // HTML GET/HEAD for known UI routes belongs to the frontend.
    const isPage = /^\/(?:(?:copilot|chat)\/?)?$/.test(req.path);
    if (isPage && /^(GET|HEAD)$/.test(req.method) && /\btext\/html\b/i.test(req.get('accept') ?? '')) {
      res.vary('Accept');
      return next();
    }
    return gatewayHandler(req, res);
  });
  app.get('/readyz', gatewayHandler);
  app.use((err: { type?: string; status?: number; statusCode?: number; message?: string }, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      res.status(400).json({ ok: false, code: 'INVALID_JSON', error: 'Invalid JSON request body.' });
      return;
    }
    if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
      res.status(413).json({ ok: false, code: 'PAYLOAD_TOO_LARGE', error: 'Request payload exceeds allowed limit.' });
      return;
    }
    if (req.path.startsWith('/api') || req.path.startsWith('/v1') || req.path.startsWith('/flux')) {
      logStructured('error', 'api_unhandled_error', {
        path: req.path,
        method: req.method,
        message: err?.message ?? 'unknown',
      });
      res.status(500).json({ ok: false, code: 'INTERNAL_ERROR', error: 'Unexpected server error.' });
      return;
    }
    next(err);
  });
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (frontendMiddleware) {
      frontendMiddleware(req, res, next);
      return;
    }
    res.status(503).send('Frontend warming up');
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (err: Error) => rejectListen(err);
    server.once('error', onError);
    server.listen(appPort, HOST, () => {
      server.off('error', onError);
      resolveListen();
    });
  });

  logStructured('info', 'server_listening', {
    url: `http://${HOST}:${appPort}`,
    gatewayPort,
    fluxPort,
    mode: IS_PRODUCTION ? 'production' : 'development',
  });

  await subsystemsReady;
  if (bootError) {
    throw bootError;
  }

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logStructured('info', 'server_shutting_down', { signal });
    const forceExitTimer = setTimeout(() => process.exit(1), 8_000);
    forceExitTimer.unref();

    liveTranslateWss.close();
    server.closeIdleConnections?.();
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    await closeFrontend().catch(() => {});
    await gateway?.close().catch(() => {});
    await closePool().catch(() => {});
    clearTimeout(forceExitTimer);
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });
}

main().catch((error) => {
  logStructured('error', 'server_boot_failed', { error: (error as Error).message });
  process.exit(1);
});
