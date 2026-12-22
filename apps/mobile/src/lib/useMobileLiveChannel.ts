import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

export type MobileLiveStatus = 'connecting' | 'live' | 'syncing' | 'degraded' | 'offline' | 'paused';

export interface MobileScanSummary {
  lastEventId: number;
  ladderLevel: number;
  ladderLabel: string;
  enabledAgents: number;
  totalAgents: number;
  killSwitchActive: boolean;
  clockOffsetMs: number;
  lastCheckedAtMs: number | null;
}

export interface MobileLiveChannelState {
  status: MobileLiveStatus;
  lastEventId: number;
  ladderLevel: number;
  ladderLabel: string;
  clockOffsetMs: number;
  lastEventAtMs: number | null;
  scanSummary: MobileScanSummary | null;
  errorCount: number;
}

const POLL_BASE_MS = 6_000;
const POLL_MAX_MS = 30_000;

export function formatMobileAge(lastMs: number | null, clockOffsetMs: number): string {
  if (!lastMs) return 'pending';
  const estNow = Date.now() + clockOffsetMs;
  const sec = Math.max(0, Math.floor((estNow - lastMs) / 1000));
  if (sec < 5) return 'just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}

/**
 * Pure Expo Go SDK 58 live channel hook.
 * Polls `/v1/events/poll` with monotonic event IDs, pauses automatically when
 * backgrounded via AppState, and supports exponential backoff without any
 * custom native modules.
 */
export function useMobileLiveChannel(apiBaseUrl: string) {
  const [state, setState] = useState<MobileLiveChannelState>({
    status: 'connecting',
    lastEventId: 0,
    ladderLevel: 0,
    ladderLabel: 'L0 Normal',
    clockOffsetMs: 0,
    lastEventAtMs: null,
    scanSummary: null,
    errorCount: 0,
  });

  const lastIdRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const errorCountRef = useRef(0);
  const activeRef = useRef(true);
  const mountedRef = useRef(true);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const fetchScanSummary = useCallback(async (): Promise<MobileScanSummary | null> => {
    try {
      const t0 = Date.now();
      const [evRes, agRes] = await Promise.all([
        fetch(`${apiBaseUrl}/v1/events/status`),
        fetch(`${apiBaseUrl}/v1/agents`),
      ]);
      if (!evRes.ok && !agRes.ok) return null;
      const evJson = evRes.ok ? ((await evRes.json()) as Record<string, unknown>) : {};
      const agJson = agRes.ok ? ((await agRes.json()) as Record<string, unknown>) : {};
      const serverMs = typeof evJson.serverTs === 'string' ? Date.parse(evJson.serverTs) : Date.now();
      const rtt = Date.now() - t0;
      const clockOffsetMs = Number.isFinite(serverMs) ? Math.round(serverMs - (Date.now() - rtt / 2)) : 0;

      const summary: MobileScanSummary = {
        lastEventId: Number(evJson.lastEventId ?? lastIdRef.current),
        ladderLevel: Number(evJson.ladderLevel ?? 0),
        ladderLabel: typeof evJson.ladderLabel === 'string' ? evJson.ladderLabel : 'L0 Normal',
        enabledAgents: Number(agJson.enabledCount ?? 0),
        totalAgents: Number(agJson.totalCount ?? 12),
        killSwitchActive: Boolean(agJson.killSwitchActive),
        clockOffsetMs,
        lastCheckedAtMs: Date.now(),
      };
      if (mountedRef.current) {
        setState((prev) => ({
          ...prev,
          ladderLevel: summary.ladderLevel,
          ladderLabel: summary.ladderLabel,
          lastEventId: Math.max(prev.lastEventId, summary.lastEventId),
          clockOffsetMs,
          scanSummary: summary,
        }));
      }
      return summary;
    } catch {
      return null;
    }
  }, [apiBaseUrl]);

  const pollOnce = useCallback(async () => {
    if (!activeRef.current || !mountedRef.current) return;
    try {
      const t0 = Date.now();
      const url = `${apiBaseUrl}/v1/events/poll?role=owner&lastEventId=${lastIdRef.current}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = (await res.json()) as {
        ok?: boolean;
        lastEventId?: number;
        serverMs?: number;
        events?: Array<{ id?: number; topic?: string; payload?: { level?: number; shortLabel?: string } }>;
      };
      const t1 = Date.now();
      const rtt = t1 - t0;
      const offset = typeof json.serverMs === 'number' ? Math.round(json.serverMs - (t1 - rtt / 2)) : 0;
      const nextId = typeof json.lastEventId === 'number' ? json.lastEventId : lastIdRef.current;
      if (nextId > lastIdRef.current) lastIdRef.current = nextId;

      let ladderPatch: { level?: number; label?: string } = {};
      if (Array.isArray(json.events)) {
        for (const ev of json.events) {
          if (ev.topic === 'ladder' && ev.payload && typeof ev.payload.level === 'number') {
            ladderPatch = {
              level: ev.payload.level,
              label: ev.payload.shortLabel ?? `L${ev.payload.level}`,
            };
          }
        }
      }

      errorCountRef.current = 0;
      if (mountedRef.current) {
        setState((prev) => {
          const nextLevel = ladderPatch.level ?? prev.ladderLevel;
          return {
            ...prev,
            status: nextLevel >= 1 ? 'degraded' : 'live',
            lastEventId: Math.max(prev.lastEventId, nextId),
            ladderLevel: nextLevel,
            ladderLabel: ladderPatch.label ?? prev.ladderLabel,
            clockOffsetMs: offset,
            lastEventAtMs: json.serverMs ?? t1,
            errorCount: 0,
          };
        });
      }
    } catch {
      errorCountRef.current += 1;
      if (mountedRef.current) {
        setState((prev) => ({
          ...prev,
          status: errorCountRef.current >= 2 ? 'offline' : 'degraded',
          errorCount: errorCountRef.current,
        }));
      }
    } finally {
      clearTimer();
      if (activeRef.current && mountedRef.current) {
        const exp = Math.min(4, Math.max(0, errorCountRef.current));
        const jitter = Math.floor(Math.random() * 600);
        const delay = Math.min(POLL_MAX_MS, POLL_BASE_MS * 2 ** exp) + jitter;
        timerRef.current = setTimeout(() => {
          void pollOnce();
        }, delay);
      }
    }
  }, [apiBaseUrl, clearTimer]);

  const reconnectNow = useCallback(() => {
    clearTimer();
    errorCountRef.current = 0;
    setState((prev) => ({ ...prev, status: 'syncing' }));
    void pollOnce();
    void fetchScanSummary();
  }, [clearTimer, fetchScanSummary, pollOnce]);

  useEffect(() => {
    mountedRef.current = true;
    lastIdRef.current = 0;
    errorCountRef.current = 0;
    activeRef.current = AppState.currentState === 'active';
    if (activeRef.current) {
      void pollOnce();
      void fetchScanSummary();
    }

    const sub = AppState.addEventListener('change', (nextState) => {
      const isNowActive = nextState === 'active';
      activeRef.current = isNowActive;
      clearTimer();
      if (isNowActive) {
        setState((prev) => ({ ...prev, status: 'syncing' }));
        void pollOnce();
        void fetchScanSummary();
      } else if (mountedRef.current) {
        setState((prev) => ({ ...prev, status: 'paused' }));
      }
    });

    return () => {
      mountedRef.current = false;
      clearTimer();
      sub.remove();
    };
  }, [apiBaseUrl, clearTimer, fetchScanSummary, pollOnce]);

  return {
    ...state,
    reconnectNow,
    refreshScanSummary: fetchScanSummary,
  };
}
