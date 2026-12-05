export type WebVitalMetricName = 'LCP' | 'FID' | 'CLS';
export type WebVitalRating = 'good' | 'needs-improvement' | 'poor';

export interface WebVitalTargetSpec {
  name: WebVitalMetricName;
  fullName: string;
  unit: 'ms' | 'score';
  goodThreshold: number;
  poorThreshold: number;
  targetLabel: string;
  description: string;
}

export interface WebVitalEntry {
  id: string;
  sessionId: string;
  metric: WebVitalMetricName;
  value: number;
  rating: WebVitalRating;
  route: string;
  detail: string;
  recordedAtMs: number;
}

export interface WebVitalSummary {
  metric: WebVitalMetricName;
  count: number;
  latest: WebVitalEntry | null;
  best: number | null;
  worst: number | null;
  p75: number | null;
  rating: WebVitalRating | 'pending';
  passing: boolean;
}

export interface HardeningReadiness {
  passedCount: number;
  measuredCount: number;
  failingCount: number;
  overallStatus: 'passing' | 'partial' | 'failing' | 'pending';
}

export interface NavigationTimingSnapshot {
  ttfbMs: number | null;
  domInteractiveMs: number | null;
  loadEventMs: number | null;
}

export interface WebVitalsState {
  entries: WebVitalEntry[];
  navigation: NavigationTimingSnapshot;
  sessionId: string;
  supportedObservers: Record<WebVitalMetricName, boolean>;
}

export const WEB_VITALS_STORAGE_KEY = 'karm_web_vitals_log_v1';
export const MAX_WEB_VITAL_LOG_ENTRIES = 120;

export const WEB_VITAL_TARGETS: Record<WebVitalMetricName, WebVitalTargetSpec> = {
  LCP: {
    name: 'LCP',
    fullName: 'Largest Contentful Paint',
    unit: 'ms',
    goodThreshold: 2500,
    poorThreshold: 4000,
    targetLabel: '< 2.5s',
    description: 'Measures how quickly the primary screen content finishes rendering.',
  },
  FID: {
    name: 'FID',
    fullName: 'First Input Delay',
    unit: 'ms',
    goodThreshold: 100,
    poorThreshold: 300,
    targetLabel: '< 100ms',
    description: 'Measures main-thread responsiveness on the first tap, click, or key press.',
  },
  CLS: {
    name: 'CLS',
    fullName: 'Cumulative Layout Shift',
    unit: 'score',
    goodThreshold: 0.1,
    poorThreshold: 0.25,
    targetLabel: '< 0.10',
    description: 'Measures unexpected visual movement while views and data hydrate.',
  },
};

export function sanitizeVitalValue(metric: WebVitalMetricName, value: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  if (metric === 'CLS') {
    return Math.round(value * 10000) / 10000;
  }
  return Math.round(value * 10) / 10;
}

export function rateWebVital(metric: WebVitalMetricName, value: number): WebVitalRating {
  const clean = sanitizeVitalValue(metric, value);
  const spec = WEB_VITAL_TARGETS[metric];
  if (clean <= spec.goodThreshold) return 'good';
  if (clean <= spec.poorThreshold) return 'needs-improvement';
  return 'poor';
}

export function formatWebVitalValue(metric: WebVitalMetricName, value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'Pending';
  const clean = sanitizeVitalValue(metric, value);
  if (metric === 'CLS') return clean.toFixed(3);
  if (metric === 'LCP' && clean >= 1000) return `${(clean / 1000).toFixed(2)} s`;
  if (clean < 10) return `${clean.toFixed(1)} ms`;
  return `${Math.round(clean)} ms`;
}

export function formatRatingLabel(rating: WebVitalRating | 'pending'): string {
  switch (rating) {
    case 'good':
      return 'On target';
    case 'needs-improvement':
      return 'Needs work';
    case 'poor':
      return 'Over budget';
    case 'pending':
      return 'Awaiting input';
  }
}

export function computeBudgetMarkerPercent(metric: WebVitalMetricName, value: number | null): number {
  if (value === null || !Number.isFinite(value)) return 0;
  const spec = WEB_VITAL_TARGETS[metric];
  const maxScale = spec.poorThreshold * 1.25;
  if (maxScale <= 0) return 0;
  const pct = (Math.max(0, value) / maxScale) * 100;
  return Math.min(100, Math.max(2, Math.round(pct * 10) / 10));
}

export function computePercentile(sortedAsc: number[], percentile: number): number | null {
  if (sortedAsc.length === 0) return null;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedAsc.length) - 1),
  );
  return sortedAsc[idx] ?? null;
}

export function summarizeVitalSamples(
  metric: WebVitalMetricName,
  entries: readonly WebVitalEntry[],
): WebVitalSummary {
  const matching = entries
    .filter((entry) => entry.metric === metric && Number.isFinite(entry.value))
    .slice()
    .sort((a, b) => a.recordedAtMs - b.recordedAtMs);

  if (matching.length === 0) {
    return {
      metric,
      count: 0,
      latest: null,
      best: null,
      worst: null,
      p75: null,
      rating: 'pending',
      passing: false,
    };
  }

  const valuesAsc = matching.map((item) => item.value).sort((a, b) => a - b);
  const latest = matching[matching.length - 1] ?? null;
  const rating = latest ? latest.rating : 'pending';

  return {
    metric,
    count: matching.length,
    latest,
    best: valuesAsc[0] ?? null,
    worst: valuesAsc[valuesAsc.length - 1] ?? null,
    p75: computePercentile(valuesAsc, 75),
    rating,
    passing: rating === 'good',
  };
}

export function computeHardeningReadiness(
  summaries: Record<WebVitalMetricName, WebVitalSummary>,
): HardeningReadiness {
  const list = [summaries.LCP, summaries.FID, summaries.CLS];
  const measuredCount = list.filter((item) => item.count > 0).length;
  const passedCount = list.filter((item) => item.passing).length;
  const failingCount = list.filter((item) => item.rating === 'poor').length;

  let overallStatus: HardeningReadiness['overallStatus'] = 'pending';
  if (measuredCount > 0) {
    if (failingCount > 0) overallStatus = 'failing';
    else if (measuredCount === 3 && passedCount === 3) overallStatus = 'passing';
    else overallStatus = 'partial';
  }

  return {
    passedCount,
    measuredCount,
    failingCount,
    overallStatus,
  };
}

export function appendVitalEntry(
  log: readonly WebVitalEntry[],
  next: WebVitalEntry,
  maxEntries = MAX_WEB_VITAL_LOG_ENTRIES,
): WebVitalEntry[] {
  const existingIdx = log.findIndex((item) => item.id === next.id);
  const updated = existingIdx >= 0
    ? log.map((item, idx) => (idx === existingIdx ? next : item))
    : [...log, next];

  updated.sort((a, b) => b.recordedAtMs - a.recordedAtMs);
  return updated.slice(0, Math.max(1, maxEntries));
}

export function parseStoredVitalLog(raw: string | null): WebVitalEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: WebVitalEntry[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const metric = item.metric as WebVitalMetricName;
      if (metric !== 'LCP' && metric !== 'FID' && metric !== 'CLS') continue;
      const value = Number(item.value);
      const recordedAtMs = Number(item.recordedAtMs);
      if (!Number.isFinite(value) || value < 0 || !Number.isFinite(recordedAtMs)) continue;
      const cleanValue = sanitizeVitalValue(metric, value);
      valid.push({
        id: typeof item.id === 'string' && item.id ? item.id : `${metric}-${recordedAtMs}`,
        sessionId: typeof item.sessionId === 'string' && item.sessionId ? item.sessionId : 'legacy',
        metric,
        value: cleanValue,
        rating: rateWebVital(metric, cleanValue),
        route: typeof item.route === 'string' && item.route ? item.route : '/today',
        detail: typeof item.detail === 'string' ? item.detail : '',
        recordedAtMs,
      });
    }
    valid.sort((a, b) => b.recordedAtMs - a.recordedAtMs);
    return valid.slice(0, MAX_WEB_VITAL_LOG_ENTRIES);
  } catch {
    return [];
  }
}

export function filterVitalLog(
  entries: readonly WebVitalEntry[],
  metricFilter: 'ALL' | WebVitalMetricName,
  ratingFilter: 'all' | WebVitalRating,
  query: string,
): WebVitalEntry[] {
  const lower = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (metricFilter !== 'ALL' && entry.metric !== metricFilter) return false;
    if (ratingFilter !== 'all' && entry.rating !== ratingFilter) return false;
    if (!lower) return true;
    const haystack = `${entry.metric} ${entry.route} ${entry.detail} ${formatRatingLabel(entry.rating)}`.toLowerCase();
    return haystack.includes(lower);
  });
}

/* -------------------------------------------------------------------------- */
/* Browser Runtime Monitor (mounted silently at app root)                     */
/* -------------------------------------------------------------------------- */

type Listener = (state: WebVitalsState) => void;

const SESSION_ID = `ses-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
let monitorStarted = false;
let clsBaselineTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<Listener>();

let state: WebVitalsState = {
  entries: [],
  navigation: { ttfbMs: null, domInteractiveMs: null, loadEventMs: null },
  sessionId: SESSION_ID,
  supportedObservers: { LCP: false, FID: false, CLS: false },
};

function currentHashRoute(): string {
  if (typeof window === 'undefined') return '/today';
  const raw = window.location.hash.replace(/^#\/?/, '');
  const segment = raw.split('/').filter(Boolean)[0] || 'today';
  return `/${segment}`;
}

function readStoredEntries(): WebVitalEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    return parseStoredVitalLog(window.localStorage.getItem(WEB_VITALS_STORAGE_KEY));
  } catch {
    return [];
  }
}

function writeStoredEntries(entries: readonly WebVitalEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(WEB_VITALS_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* ignore quota errors */
  }
}

function emitState(): void {
  const snapshot: WebVitalsState = {
    entries: state.entries,
    navigation: { ...state.navigation },
    sessionId: state.sessionId,
    supportedObservers: { ...state.supportedObservers },
  };
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function recordVital(metric: WebVitalMetricName, rawValue: number, detail: string, routeOverride?: string): void {
  const value = sanitizeVitalValue(metric, rawValue);
  const entry: WebVitalEntry = {
    id: `${SESSION_ID}:${metric}`,
    sessionId: SESSION_ID,
    metric,
    value,
    rating: rateWebVital(metric, value),
    route: routeOverride ?? currentHashRoute(),
    detail,
    recordedAtMs: Date.now(),
  };
  const nextEntries = appendVitalEntry(state.entries, entry);
  state = { ...state, entries: nextEntries };
  writeStoredEntries(nextEntries);
  emitState();
}

function describeElement(el: Element | null | undefined): string {
  if (!el) return 'document';
  const tag = el.tagName.toLowerCase();
  const idPart = el.id ? `#${el.id}` : '';
  const className = typeof el.className === 'string'
    ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
    : '';
  const classPart = className ? `.${className}` : '';
  return `${tag}${idPart}${classPart}`.slice(0, 48);
}

export function refreshNavigationSnapshot(): void {
  if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return;
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (!nav) return;
  state = {
    ...state,
    navigation: {
      ttfbMs: nav.responseStart > 0 ? Math.round(nav.responseStart) : null,
      domInteractiveMs: nav.domInteractive > 0 ? Math.round(nav.domInteractive) : null,
      loadEventMs: nav.loadEventEnd > 0 ? Math.round(nav.loadEventEnd) : null,
    },
  };
  emitState();
}

export function startWebVitalsMonitor(): void {
  if (monitorStarted || typeof window === 'undefined') return;
  monitorStarted = true;

  state = {
    ...state,
    entries: readStoredEntries(),
  };
  refreshNavigationSnapshot();

  if (typeof PerformanceObserver === 'undefined') {
    emitState();
    return;
  }

  const supported = Array.isArray(PerformanceObserver.supportedEntryTypes)
    ? PerformanceObserver.supportedEntryTypes
    : [];

  let initialRoute = currentHashRoute();
  window.addEventListener('hashchange', () => {
    initialRoute = currentHashRoute();
  });

  // Largest Contentful Paint
  if (supported.includes('largest-contentful-paint')) {
    try {
      state.supportedObservers.LCP = true;
      const lcpObserver = new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1] as (PerformanceEntry & { element?: Element }) | undefined;
        if (!last) return;
        const elemDesc = describeElement(last.element);
        recordVital('LCP', last.startTime, `Candidate: ${elemDesc}`, initialRoute);
      });
      lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {
      state.supportedObservers.LCP = false;
    }
  }

  // First Input Delay
  if (supported.includes('first-input')) {
    try {
      state.supportedObservers.FID = true;
      const fidObserver = new PerformanceObserver((list) => {
        for (const rawEntry of list.getEntries()) {
          const entry = rawEntry as PerformanceEntry & { processingStart?: number; target?: Element };
          const processingStart = typeof entry.processingStart === 'number' ? entry.processingStart : entry.startTime;
          const delay = Math.max(0, processingStart - entry.startTime);
          const targetDesc = describeElement(entry.target);
          recordVital('FID', delay, `${entry.name || 'input'} on ${targetDesc}`);
        }
      });
      fidObserver.observe({ type: 'first-input', buffered: true });
    } catch {
      state.supportedObservers.FID = false;
    }
  }

  // Cumulative Layout Shift (official session window accumulation)
  if (supported.includes('layout-shift')) {
    try {
      state.supportedObservers.CLS = true;
      let maxCls = 0;
      let sessionValue = 0;
      let sessionStart = 0;
      let lastShiftTime = 0;

      const clsObserver = new PerformanceObserver((list) => {
        for (const rawEntry of list.getEntries()) {
          const entry = rawEntry as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
          if (entry.hadRecentInput) continue;
          const shift = typeof entry.value === 'number' ? entry.value : 0;
          if (shift <= 0) continue;

          if (
            sessionStart > 0 &&
            entry.startTime - lastShiftTime < 1000 &&
            entry.startTime - sessionStart < 5000
          ) {
            sessionValue += shift;
          } else {
            sessionValue = shift;
            sessionStart = entry.startTime;
          }
          lastShiftTime = entry.startTime;

          if (sessionValue >= maxCls) {
            maxCls = sessionValue;
            recordVital('CLS', maxCls, 'Layout shift session window peak');
          }
        }
      });
      clsObserver.observe({ type: 'layout-shift', buffered: true });

      // Record baseline 0.000 after initial render settles if no shifts occurred
      clsBaselineTimer = setTimeout(() => {
        const hasSessionCls = state.entries.some((item) => item.id === `${SESSION_ID}:CLS`);
        if (!hasSessionCls) {
          recordVital('CLS', 0, 'Zero unexpected layout shift observed', initialRoute);
        }
      }, 1200);
    } catch {
      state.supportedObservers.CLS = false;
    }
  }

  if (document.readyState === 'complete') {
    setTimeout(refreshNavigationSnapshot, 50);
  } else {
    window.addEventListener('load', () => {
      setTimeout(refreshNavigationSnapshot, 50);
    }, { once: true });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const hasSessionCls = state.entries.some((item) => item.id === `${SESSION_ID}:CLS`);
      if (!hasSessionCls && state.supportedObservers.CLS) {
        recordVital('CLS', 0, 'Session flushed with zero layout shifts', initialRoute);
      }
      refreshNavigationSnapshot();
    }
  });

  emitState();
}

export function getWebVitalsSnapshot(): WebVitalsState {
  if (!monitorStarted && typeof window !== 'undefined') {
    state = {
      ...state,
      entries: readStoredEntries(),
    };
  }
  return {
    entries: state.entries,
    navigation: { ...state.navigation },
    sessionId: state.sessionId,
    supportedObservers: { ...state.supportedObservers },
  };
}

export function subscribeWebVitals(listener: Listener): () => void {
  listeners.add(listener);
  listener(getWebVitalsSnapshot());
  return () => {
    listeners.delete(listener);
  };
}

export function clearWebVitalsLog(): void {
  if (clsBaselineTimer) {
    clearTimeout(clsBaselineTimer);
    clsBaselineTimer = null;
  }
  state = { ...state, entries: [] };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(WEB_VITALS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  emitState();
}
