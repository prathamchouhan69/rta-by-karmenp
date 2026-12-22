import express, { type Request, type Response } from 'express';
import {
  getLiveEventBus,
  normalizeRole,
  roleCanReadTopic,
  type LiveTopic,
} from '../lib/live-event-bus.ts';
import { getReliabilityEngine } from '../lib/reliability-engine.ts';

function parseTopics(raw: unknown): LiveTopic[] | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const parts = raw
    .split(',')
    .map((p) => p.trim() as LiveTopic)
    .filter(Boolean);
  return parts.length > 0 ? parts : null;
}

function parseLastEventId(req: Request): number {
  const headerVal = req.headers['last-event-id'];
  const raw = req.query.lastEventId ?? (Array.isArray(headerVal) ? headerVal[0] : headerVal);
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : 0;
}

export function createLiveChannelRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));
  const bus = getLiveEventBus();
  const reliability = getReliabilityEngine();

  router.get('/status', (_req: Request, res: Response) => {
    const snap = reliability.getSnapshot();
    res.json({
      ok: true,
      ...bus.getStats(),
      ladderLevel: snap.level,
      ladderLabel: snap.meta.shortLabel,
    });
  });

  // Short-poll fallback for environments where SSE/WebSockets are blocked
  router.get('/poll', (req: Request, res: Response) => {
    const role = normalizeRole(req.headers['x-user-role'] ?? req.query.role);
    const lastId = parseLastEventId(req);
    const topics = parseTopics(req.query.topics);
    const allowedTopics = topics ? topics.filter((t) => roleCanReadTopic(role, t)) : undefined;
    const events = bus.getSince(lastId, role, allowedTopics);
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      role,
      lastEventId: bus.getLastEventId(),
      gap: bus.hasGap(lastId),
      serverMs: Date.now(),
      serverTs: new Date().toISOString(),
      events,
    });
  });

  // Server-Sent Events live stream with monotonic ID resume & 15s heartbeats
  router.get('/stream', (req: Request, res: Response) => {
    const role = normalizeRole(req.headers['x-user-role'] ?? req.query.role);
    const lastId = parseLastEventId(req);
    const requestedTopics = parseTopics(req.query.topics);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (eventName: string, data: unknown, id?: number) => {
      if (res.writableEnded) return;
      if (typeof id === 'number') res.write(`id: ${id}\n`);
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    const snap = reliability.getSnapshot();
    writeEvent('hello', {
      role,
      serverMs: Date.now(),
      serverTs: new Date().toISOString(),
      lastEventId: bus.getLastEventId(),
      gap: bus.hasGap(lastId),
      ladderLevel: snap.level,
      ladderLabel: snap.meta.shortLabel,
    });

    // Replay missed deltas cleanly if client resumed from lastEventId
    if (lastId > 0) {
      const missed = bus.getSince(lastId, role, requestedTopics ?? undefined);
      for (const ev of missed) {
        writeEvent('delta', ev, ev.id);
      }
    }

    const unsubscribe = bus.subscribe(role, requestedTopics, (ev) => {
      writeEvent('delta', ev, ev.id);
    });

    const heartbeat = setInterval(() => {
      writeEvent('heartbeat', {
        serverMs: Date.now(),
        serverTs: new Date().toISOString(),
        lastEventId: bus.getLastEventId(),
        ladderLevel: reliability.getSnapshot().level,
      });
    }, 15_000);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };
    req.on('close', cleanup);
    req.on('aborted', cleanup);
  });

  // Safe test/publish ping endpoint for latency harness (non-sensitive health topic only)
  router.post('/ping', (req: Request, res: Response) => {
    const clientTag = typeof req.body?.tag === 'string' ? req.body.tag.slice(0, 48) : 'harness';
    const ev = bus.publish({
      topic: 'health',
      kind: 'status',
      source: 'system',
      payload: { tag: clientTag, ok: true },
    });
    res.json({ ok: true, event: ev });
  });

  return router;
}
