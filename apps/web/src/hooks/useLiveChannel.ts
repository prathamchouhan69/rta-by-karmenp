import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveChannelStatus = 'connecting' | 'live' | 'syncing' | 'degraded' | 'offline' | 'paused';

export interface LiveChannelEvent<T = unknown> {
  id: number;
  topic: string;
  kind: 'created' | 'updated' | 'deleted' | 'status' | 'snapshot';
  serverTs: string;
  serverMs: number;
  source: 'flux' | 'zoho' | 'system' | 'agent';
  payload: T;
}

export interface LiveChannelState {
  status: LiveChannelStatus;
  transport: 'sse' | 'poll' | 'none';
  lastEventId: number;
  lastEventAtMs: number | null;
  lastSourceAges: Partial<Record<'flux' | 'zoho' | 'system' | 'agent', number>>;
  clockOffsetMs: number;
  ladderLevel: number;
  ladderLabel: string;
  reconnectAttempt: number;
  lastLatencyMs: number | null;
}

const SEEN_CAP = 500;
const BASE_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 20_000;

export function formatAgeLabel(lastMs: number | null, clockOffsetMs: number, lang: 'en' | 'hi' = 'en'): string {
  if (!lastMs) return lang === 'hi' ? 'प्रतीक्षा' : 'pending';
  const estServerNow = Date.now() + clockOffsetMs;
  const sec = Math.max(0, Math.floor((estServerNow - lastMs) / 1000));
  if (sec < 5) return lang === 'hi' ? 'अभी-अभी' : 'just now';
  if (sec < 60) return lang === 'hi' ? `${sec} सेकंड पहले` : `${sec} s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return lang === 'hi' ? `${min} मि पहले` : `${min} m ago`;
  return lang === 'hi' ? `${Math.floor(min / 60)} घं पहले` : `${Math.floor(min / 60)} h ago`;
}

export function useLiveChannel(options?: {
  topics?: string[];
  role?: string;
  onEvent?: (ev: LiveChannelEvent) => void;
}) {
  const [state, setState] = useState<LiveChannelState>({
    status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting',
    transport: 'none',
    lastEventId: 0,
    lastEventAtMs: null,
    lastSourceAges: {},
    clockOffsetMs: 0,
    ladderLevel: 0,
    ladderLabel: 'L0 Normal',
    reconnectAttempt: 0,
    lastLatencyMs: null,
  });

  const lastIdRef = useRef(0);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const seenQueueRef = useRef<number[]>([]);
  const onEventRef = useRef(options?.onEvent);
  onEventRef.current = options?.onEvent;
  const topicsKey = (options?.topics ?? []).join(',');
  const role = options?.role ?? 'owner';
  const retryTimerRef = useRef<number | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const esRef = useRef<EventSource | null>(null);
  const closedRef = useRef(false);
  const attemptRef = useRef(0);

  const recordEvent = useCallback((ev: LiveChannelEvent) => {
    if (seenIdsRef.current.has(ev.id)) return;
    seenIdsRef.current.add(ev.id);
    seenQueueRef.current.push(ev.id);
    if (seenQueueRef.current.length > SEEN_CAP) {
      const drop = seenQueueRef.current.shift();
      if (drop !== undefined) seenIdsRef.current.delete(drop);
    }
    if (ev.id > lastIdRef.current) lastIdRef.current = ev.id;

    const now = Date.now();
    const latency = typeof ev.serverMs === 'number' ? Math.max(0, Math.round(now - ev.serverMs)) : null;

    setState((prev) => ({
      ...prev,
      lastEventId: Math.max(prev.lastEventId, ev.id),
      lastEventAtMs: ev.serverMs || now,
      lastSourceAges: { ...prev.lastSourceAges, [ev.source]: ev.serverMs || now },
      lastLatencyMs: latency,
      status: prev.ladderLevel >= 1 ? 'degraded' : 'live',
    }));

    if (ev.topic === 'ladder' && ev.payload && typeof ev.payload === 'object') {
      const p = ev.payload as { level?: number; shortLabel?: string };
      if (typeof p.level === 'number') {
        setState((prev) => ({
          ...prev,
          ladderLevel: p.level!,
          ladderLabel: p.shortLabel ?? `L${p.level}`,
          status: p.level! >= 1 ? 'degraded' : 'live',
        }));
        window.dispatchEvent(new CustomEvent('rta:ladder-changed', { detail: p }));
      }
    }

    onEventRef.current?.(ev);
    window.dispatchEvent(new CustomEvent('rta:live-event', { detail: ev }));
  }, []);

  const stopAll = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const pollOnce = useCallback(async () => {
    if (closedRef.current || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const t0 = performance.now();
    const params = new URLSearchParams({ lastEventId: String(lastIdRef.current), role });
    if (topicsKey) params.set('topics', topicsKey);
    try {
      const res = await fetch(`/v1/events/poll?${params.toString()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const rtt = performance.now() - t0;
      const data = (await res.json()) as {
        ok?: boolean;
        serverMs?: number;
        lastEventId?: number;
        events?: LiveChannelEvent[];
      };
      if (!data.ok) return;
      const offset = typeof data.serverMs === 'number' ? Math.round(data.serverMs - (Date.now() - rtt / 2)) : 0;
      setState((prev) => ({
        ...prev,
        transport: 'poll',
        clockOffsetMs: offset,
        lastEventAtMs: prev.lastEventAtMs ?? data.serverMs ?? Date.now(),
        status: prev.ladderLevel >= 1 ? 'degraded' : 'live',
      }));
      for (const ev of data.events ?? []) recordEvent(ev);
    } catch {
      setState((prev) => ({ ...prev, status: navigator.onLine ? 'degraded' : 'offline' }));
    }
  }, [role, topicsKey, recordEvent]);

  const connect = useCallback(() => {
    stopAll();
    if (closedRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setState((prev) => ({ ...prev, status: 'offline', transport: 'none' }));
      return;
    }
    if (typeof document !== 'undefined' && document.hidden) {
      setState((prev) => ({ ...prev, status: 'paused' }));
      return;
    }

    if (typeof EventSource === 'undefined') {
      void pollOnce();
      pollTimerRef.current = window.setInterval(() => void pollOnce(), 5000);
      return;
    }

    const params = new URLSearchParams({ lastEventId: String(lastIdRef.current), role });
    if (topicsKey) params.set('topics', topicsKey);
    const tConnect = performance.now();
    const es = new EventSource(`/v1/events/stream?${params.toString()}`);
    esRef.current = es;

    es.addEventListener('hello', (e) => {
      const rtt = performance.now() - tConnect;
      attemptRef.current = 0;
      try {
        const data = JSON.parse((e as MessageEvent<string>).data) as {
          serverMs?: number;
          lastEventId?: number;
          ladderLevel?: number;
          ladderLabel?: string;
        };
        const offset = typeof data.serverMs === 'number' ? Math.round(data.serverMs - (Date.now() - rtt / 2)) : 0;
        if (typeof data.lastEventId === 'number' && data.lastEventId > lastIdRef.current) {
          lastIdRef.current = data.lastEventId;
        }
        const level = typeof data.ladderLevel === 'number' ? data.ladderLevel : 0;
        setState((prev) => ({
          ...prev,
          transport: 'sse',
          clockOffsetMs: offset,
          lastEventAtMs: data.serverMs ?? Date.now(),
          lastEventId: lastIdRef.current,
          ladderLevel: level,
          ladderLabel: data.ladderLabel ?? prev.ladderLabel,
          reconnectAttempt: 0,
          status: level >= 1 ? 'degraded' : 'live',
        }));
      } catch {
        setState((prev) => ({ ...prev, transport: 'sse', status: 'live' }));
      }
    });

    es.addEventListener('heartbeat', (e) => {
      try {
        const data = JSON.parse((e as MessageEvent<string>).data) as {
          serverMs?: number;
          ladderLevel?: number;
        };
        setState((prev) => ({
          ...prev,
          lastEventAtMs: data.serverMs ?? Date.now(),
          ladderLevel: typeof data.ladderLevel === 'number' ? data.ladderLevel : prev.ladderLevel,
          status: (typeof data.ladderLevel === 'number' ? data.ladderLevel : prev.ladderLevel) >= 1 ? 'degraded' : 'live',
        }));
      } catch {
        // ignore malformed heartbeat
      }
    });

    es.addEventListener('delta', (e) => {
      try {
        const ev = JSON.parse((e as MessageEvent<string>).data) as LiveChannelEvent;
        recordEvent(ev);
      } catch {
        // ignore malformed delta
      }
    });

    es.onerror = () => {
      es.close();
      esRef.current = null;
      if (closedRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setState((prev) => ({ ...prev, status: 'offline', transport: 'none' }));
        return;
      }
      attemptRef.current += 1;
      const attempt = attemptRef.current;
      const jitter = Math.random() * 400;
      const delay = Math.min(MAX_BACKOFF_MS, BASE_BACKOFF_MS * 2 ** Math.min(attempt - 1, 5)) + jitter;
      setState((prev) => ({ ...prev, status: 'degraded', reconnectAttempt: attempt }));

      // Switch to short-poll fallback after 2 failed SSE reconnects while retrying
      if (attempt >= 2 && pollTimerRef.current === null) {
        void pollOnce();
        pollTimerRef.current = window.setInterval(() => void pollOnce(), 6000);
      }
      retryTimerRef.current = window.setTimeout(() => connect(), delay);
    };
  }, [pollOnce, recordEvent, role, stopAll, topicsKey]);

  useEffect(() => {
    closedRef.current = false;
    connect();

    const onVisibility = () => {
      if (document.hidden) {
        stopAll();
        setState((prev) => ({ ...prev, status: 'paused' }));
      } else {
        connect();
      }
    };
    const onOnline = () => connect();
    const onOffline = () => {
      stopAll();
      setState((prev) => ({ ...prev, status: 'offline', transport: 'none' }));
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      closedRef.current = true;
      stopAll();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [connect, stopAll]);

  return { ...state, reconnectNow: connect, pollNow: pollOnce };
}
