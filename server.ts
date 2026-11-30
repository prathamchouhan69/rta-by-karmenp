import 'dotenv/config';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type Request, type Response } from 'express';
import { startGateway } from './apps/gateway/src/server.mjs';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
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

const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.APP_PORT || 3000);
const GATEWAY_HOST = '127.0.0.1';
const GATEWAY_PORT = Number(process.env.GATEWAY_PORT || 8787);
const FLUX_PORT = Number(process.env.FLUX_PORT || 8788);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function buildGatewayEnv(): NodeJS.ProcessEnv {
  return {
    ...process.env,
    HOST: GATEWAY_HOST,
    GATEWAY_HOST,
    PORT: String(GATEWAY_PORT),
    FLUX_PORT: String(FLUX_PORT),
    FLUX_OWNER_PASSWORD: process.env.FLUX_OWNER_PASSWORD || 'karm-local-dev-owner',
    NODE_ENV: process.env.APP_ORIGIN ? process.env.NODE_ENV : 'development',
  };
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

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
      console.error('Failed to resolve authenticated user:', error);
      res.status(500).json({ error: 'Unable to load workspace profile.' });
    }
  });

  router.get('/pins', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const pins = await listWorkspacePins(user.uid);
      res.json({ ok: true, pins });
    } catch (error) {
      console.error('Failed to list workspace pins:', error);
      res.status(500).json({ error: 'Unable to load pinned items.' });
    }
  });

  router.post('/pins', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const service = cleanText(body.service, 40);
      const externalId = cleanText(body.externalId, 240);
      const title = cleanText(body.title, 240);
      const subtitle = cleanText(body.subtitle, 300) || null;
      const url = cleanText(body.url, 1000) || null;
      const metadata =
        body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
          ? (body.metadata as Record<string, unknown>)
          : null;

      if (!service || !externalId || !title) {
        res.status(400).json({ error: 'service, externalId, and title are required.' });
        return;
      }

      const pin = await createWorkspacePin(user.id, {
        service,
        externalId,
        title,
        subtitle,
        url,
        metadata,
      });
      await recordWorkspaceActivity(user.id, service, 'pin', title);
      res.status(201).json({ ok: true, pin });
    } catch (error) {
      console.error('Failed to create workspace pin:', error);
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
      await recordWorkspaceActivity(user.id, deleted.service, 'unpin', deleted.title);
      res.json({ ok: true, id: deleted.id });
    } catch (error) {
      console.error('Failed to delete workspace pin:', error);
      res.status(500).json({ error: 'Unable to remove pinned item.' });
    }
  });

  router.get('/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const notes = await listWorkspaceNotes(user.uid);
      res.json({ ok: true, notes });
    } catch (error) {
      console.error('Failed to list workspace notes:', error);
      res.status(500).json({ error: 'Unable to load notes.' });
    }
  });

  router.post('/notes', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const title = cleanText(body.title, 200);
      const content = cleanText(body.content, 10_000);
      const tag = cleanText(body.tag, 40) || 'general';
      const pinned = Boolean(body.pinned);

      if (!title || !content) {
        res.status(400).json({ error: 'title and content are required.' });
        return;
      }

      const note = await createWorkspaceNote(user.id, { title, content, tag, pinned });
      await recordWorkspaceActivity(user.id, 'notes', 'create_note', title);
      res.status(201).json({ ok: true, note });
    } catch (error) {
      console.error('Failed to create workspace note:', error);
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

      const body = (req.body ?? {}) as Record<string, unknown>;
      const patch: UpdateNoteInput = {};
      if (typeof body.title === 'string') {
        const title = cleanText(body.title, 200);
        if (!title) {
          res.status(400).json({ error: 'title cannot be empty.' });
          return;
        }
        patch.title = title;
      }
      if (typeof body.content === 'string') {
        const content = cleanText(body.content, 10_000);
        if (!content) {
          res.status(400).json({ error: 'content cannot be empty.' });
          return;
        }
        patch.content = content;
      }
      if (typeof body.tag === 'string') {
        patch.tag = cleanText(body.tag, 40) || 'general';
      }
      if (typeof body.pinned === 'boolean') {
        patch.pinned = body.pinned;
      }

      const updated = await updateWorkspaceNote(user.id, id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Note not found.' });
        return;
      }
      await recordWorkspaceActivity(user.id, 'notes', 'update_note', updated.title);
      res.json({ ok: true, note: updated });
    } catch (error) {
      console.error('Failed to update workspace note:', error);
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
      await recordWorkspaceActivity(user.id, 'notes', 'delete_note', deleted.title);
      res.json({ ok: true, id: deleted.id });
    } catch (error) {
      console.error('Failed to delete workspace note:', error);
      res.status(500).json({ error: 'Unable to delete note.' });
    }
  });

  router.get('/activity', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const activity = await listWorkspaceActivity(user.uid);
      res.json({ ok: true, activity });
    } catch (error) {
      console.error('Failed to load workspace activity:', error);
      res.status(500).json({ error: 'Unable to load activity.' });
    }
  });

  router.post('/activity', requireAuth, async (req: AuthRequest, res: Response) => {
    try {
      const user = await resolveDbUser(req);
      const body = (req.body ?? {}) as Record<string, unknown>;
      const service = cleanText(body.service, 40);
      const action = cleanText(body.action, 80);
      const targetLabel = cleanText(body.targetLabel, 240);
      if (!service || !action || !targetLabel) {
        res.status(400).json({ error: 'service, action, and targetLabel are required.' });
        return;
      }
      const entry = await recordWorkspaceActivity(user.id, service, action, targetLabel);
      res.status(201).json({ ok: true, entry });
    } catch (error) {
      console.error('Failed to record workspace activity:', error);
      res.status(500).json({ error: 'Unable to record activity.' });
    }
  });

  return router;
}

function forwardToGateway(req: Request, res: Response) {
  const headers: http.OutgoingHttpHeaders = {};
  for (const [key, value] of Object.entries(req.headers)) {
    const lower = key.toLowerCase();
    if (lower === 'host' || lower === 'origin' || lower === 'connection') continue;
    if (value !== undefined) headers[key] = value;
  }
  headers.host = `${GATEWAY_HOST}:${GATEWAY_PORT}`;

  const upstream = http.request(
    {
      hostname: GATEWAY_HOST,
      port: GATEWAY_PORT,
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

  upstream.on('error', (error) => {
    console.error('Gateway proxy error:', error);
    if (!res.headersSent) {
      res.status(502).json({ ok: false, error: { code: 'GATEWAY_UNAVAILABLE', message: 'Gateway is unavailable' } });
    } else {
      res.destroy();
    }
  });

  req.pipe(upstream);
}

async function main() {
  const gateway = await startGateway({ env: buildGatewayEnv() });
  const app = express();
  app.disable('x-powered-by');

  app.use('/api/db', createApiDbRouter());
  app.use('/api', forwardToGateway);
  app.use('/flux', forwardToGateway);
  app.get('/healthz', forwardToGateway);
  app.get('/readyz', forwardToGateway);

  let closeFrontend = async () => {};
  const webRoot = resolve('apps/web');
  const distDir = resolve('apps/web/dist');

  if (IS_PRODUCTION && existsSync(distDir)) {
    app.use(express.static(distDir, { index: false }));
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

  const server = http.createServer(app);
  await new Promise<void>((resolveListen, rejectListen) => {
    const onError = (err: Error) => rejectListen(err);
    server.once('error', onError);
    server.listen(PORT, HOST, () => {
      server.off('error', onError);
      resolveListen();
    });
  });

  console.warn(`RTA by KARM server listening on http://${HOST}:${PORT}`);

  let shuttingDown = false;
  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    await new Promise<void>((resolveClose) => server.close(() => resolveClose()));
    await closeFrontend();
    await gateway.close();
    process.exit(0);
  };

  process.once('SIGINT', () => {
    void shutdown();
  });
  process.once('SIGTERM', () => {
    void shutdown();
  });
}

main().catch((error) => {
  console.error('Server boot failed:', error);
  process.exit(1);
});
