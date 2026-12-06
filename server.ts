import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import net from 'node:net';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { prepareEnvironment } from './apps/gateway/src/config.mjs';
import { startGateway } from './apps/gateway/src/server.mjs';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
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
import { attachLiveTranslateWebSocket } from './src/lib/live-translate-ws.ts';

const HOST = process.env.HOST || '0.0.0.0';
const PREFERRED_PORT = Number(process.env.APP_PORT || process.env.PORT || 3000);
const GATEWAY_HOST = '127.0.0.1';
const PREFERRED_GATEWAY_PORT = Number(process.env.GATEWAY_PORT || 8787);
const PREFERRED_FLUX_PORT = Number(process.env.FLUX_PORT || 8788);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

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

async function resolveAvailablePort(preferredPort: number, host: string, maxOffset = 20): Promise<number> {
  for (let offset = 0; offset <= maxOffset; offset += 1) {
    const candidate = preferredPort + offset;
    if (candidate > 65_535) break;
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

const isPlaceholder = (value?: string) => !value || value.startsWith('replace-');

function prepareServerRuntimeEnv(gatewayPort: number, fluxPort: number): NodeJS.ProcessEnv {
  // Normalize APP_ORIGIN from APP_PUBLIC_URL when provided
  if (!process.env.APP_ORIGIN && process.env.APP_PUBLIC_URL) {
    try {
      process.env.APP_ORIGIN = new URL(process.env.APP_PUBLIC_URL).origin;
    } catch {
      // Keep unset if invalid URL
    }
  }

  const effectiveProduction = IS_PRODUCTION && Boolean(process.env.APP_ORIGIN);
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
  if (!process.env.FLUX_OWNER_PASSWORD || process.env.FLUX_OWNER_PASSWORD.length < 12) {
    process.env.FLUX_OWNER_PASSWORD = 'karm-local-dev-owner';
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
  const fluxPort = await resolveAvailablePort(PREFERRED_FLUX_PORT, GATEWAY_HOST);
  const appPort = process.env.PORT_AUTO_INCREMENT === 'true'
    ? await resolveAvailablePort(PREFERRED_PORT, HOST)
    : PREFERRED_PORT;

  const gatewayEnv = prepareServerRuntimeEnv(gatewayPort, fluxPort);
  const gateway = await startGateway({ env: gatewayEnv });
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

  const gatewayHandler = forwardToGateway(gatewayPort);
  app.use('/api/db', createApiDbRouter());
  app.use('/api/business-os', createBusinessOsRouter());
  app.use('/api/ai-suite', createAiSuiteRouter());
  app.use('/api', gatewayHandler);
  app.use('/flux', gatewayHandler);
  app.get('/readyz', gatewayHandler);

  const server = http.createServer(app);
  const liveTranslateWss = attachLiveTranslateWebSocket(server);
  let closeFrontend = async () => {};
  const webRoot = resolve('apps/web');
  const distDir = resolve('apps/web/dist');

  if (IS_PRODUCTION && existsSync(distDir)) {
    app.use(express.static(distDir, {
      index: false,
      maxAge: '7d',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('sw.js') || filePath.endsWith('manifest.json') || filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }));
    app.use((_req, res) => {
      res.sendFile(resolve(distDir, 'index.html'));
    });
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
    const vite = await createViteServer({
      configFile: resolve(webRoot, 'vite.config.ts'),
      root: webRoot,
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    closeFrontend = () => vite.close();
  }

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
    await gateway.close().catch(() => {});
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
