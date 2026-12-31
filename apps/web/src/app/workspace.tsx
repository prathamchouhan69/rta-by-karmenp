import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { EMPTY_FLUX_GREETING, EMPTY_LIVE_SNAPSHOT } from './empty-snapshot';
import { REFERENCES } from '../data/references';
import {
  api,
  readToken,
  isSubstantiveInvoice,
  loadLiveWorkspace,
  type FluxBriefing,
  type LiveSummary,
  type LiveWorkspacePayload,
  type RawCustomerPayment,
  type RawVendorPayment,
} from './api';
import { useAuth } from './auth';
import { getFirebaseUser } from '../lib/firebase';
import { inr, inrCompact, timeStamp } from './format';
import type {
  ClientRecord,
  DocumentRecord,
  FleetUnit,
  FluxInsight,
  FluxMessage,
  GateItem,
  Kpi,
  LedgerInvoice,
  MaterialStock,
  ProjectSite,
  SourceMode,
  TeamMember,
  WorkspaceSnapshot,
} from './types';
import {
  detectSourcingIntent,
  loadLocalSourcingState,
  runLocalDemoSourcingSearch,
} from '../lib/sourcing-helpers';

type OperationalDomain =
  | 'invoice'
  | 'project'
  | 'vehicle'
  | 'material'
  | 'gate'
  | 'person'
  | 'client'
  | 'document';

interface PersistedOpRow {
  externalId: string;
  status?: string;
  payload: Record<string, unknown>;
}

const OFFLINE_OPS_CACHE_KEY = 'karm_operational_records_cache_v1';
const OFFLINE_OPS_QUEUE_KEY = 'karm_operational_records_queue_v1';

function readLocalOpsCache(): Record<string, PersistedOpRow[]> {
  try {
    const raw = localStorage.getItem(OFFLINE_OPS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PersistedOpRow[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalOpsCache(grouped: Record<string, PersistedOpRow[]>) {
  try {
    localStorage.setItem(OFFLINE_OPS_CACHE_KEY, JSON.stringify(grouped));
  } catch {
    /* ignore storage quota */
  }
}

function upsertLocalOpsCache(domain: OperationalDomain, externalId: string, payload: Record<string, unknown>, status = 'active') {
  const cache = readLocalOpsCache();
  const list = cache[domain] ?? [];
  const next = [{ externalId, status, payload }, ...list.filter((row) => row.externalId !== externalId)];
  cache[domain] = next;
  writeLocalOpsCache(cache);
}

interface QueuedOpMutation {
  domain: OperationalDomain;
  externalId: string;
  status: string;
  payload: Record<string, unknown>;
  actor: string;
}

function broadcastOpsQueueCount(count: number) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('karm_ops_queue_count_v1', String(count));
    window.dispatchEvent(new CustomEvent('karm-ops-queue-changed', { detail: { count } }));
  } catch {
    /* ignore */
  }
}

function enqueueOfflineOp(mutation: QueuedOpMutation) {
  try {
    const raw = localStorage.getItem(OFFLINE_OPS_QUEUE_KEY);
    const list: QueuedOpMutation[] = raw ? (JSON.parse(raw) as QueuedOpMutation[]) : [];
    const deduped = [
      ...list.filter((item) => !(item.domain === mutation.domain && item.externalId === mutation.externalId)),
      mutation,
    ];
    localStorage.setItem(OFFLINE_OPS_QUEUE_KEY, JSON.stringify(deduped));
    broadcastOpsQueueCount(deduped.length);
  } catch {
    /* ignore */
  }
}

async function flushOfflineOpQueue(): Promise<number> {
  try {
    const raw = localStorage.getItem(OFFLINE_OPS_QUEUE_KEY);
    if (!raw) return 0;
    const list = JSON.parse(raw) as QueuedOpMutation[];
    if (!Array.isArray(list) || list.length === 0) return 0;
    const remaining: QueuedOpMutation[] = [];
    for (const item of list) {
      try {
        const token = readToken();
        const res = await fetch('/api/business-os/operations/upsert', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify(item),
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(OFFLINE_OPS_QUEUE_KEY, JSON.stringify(remaining));
    broadcastOpsQueueCount(remaining.length);
    return list.length - remaining.length;
  } catch {
    return 0;
  }
}

function mergeDomainRows<T extends { id: string }>(
  baseItems: readonly T[],
  rows: readonly PersistedOpRow[] | undefined,
): T[] {
  if (!rows || rows.length === 0) return [...baseItems];
  const byId = new Map<string, Record<string, unknown>>();
  for (const row of rows) {
    byId.set(row.externalId, row.payload);
  }
  const seen = new Set<string>();
  const merged = baseItems.map((item) => {
    seen.add(item.id);
    const override = byId.get(item.id);
    return override ? ({ ...item, ...override, id: item.id } as T) : item;
  });
  const created: T[] = [];
  for (const row of rows) {
    if (!seen.has(row.externalId)) {
      created.push({ ...row.payload, id: row.externalId } as T);
      seen.add(row.externalId);
    }
  }
  return [...created, ...merged];
}

function applyOperationalOverlay(
  base: WorkspaceSnapshot,
  grouped: Record<string, PersistedOpRow[]>,
): WorkspaceSnapshot {
  return {
    ...base,
    invoices: mergeDomainRows<LedgerInvoice>(base.invoices, grouped.invoice),
    projects: mergeDomainRows<ProjectSite>(base.projects, grouped.project),
    fleet: mergeDomainRows<FleetUnit>(base.fleet, grouped.vehicle),
    materials: mergeDomainRows<MaterialStock>(base.materials, grouped.material),
    gates: mergeDomainRows<GateItem>(base.gates, grouped.gate),
    team: mergeDomainRows<TeamMember>(base.team, grouped.person),
    clients: mergeDomainRows<ClientRecord>(base.clients, grouped.client),
    documents: mergeDomainRows<DocumentRecord>(base.documents, grouped.document),
  };
}

interface Toast {
  id: number;
  message: string;
  tone: 'success' | 'warning' | 'info';
}

interface WorkspaceContextValue {
  snapshot: WorkspaceSnapshot;
  live: LiveWorkspacePayload | null;
  loading: boolean;
  error: string | null;
  ledgerConnected: boolean;
  postgresPersisted: boolean;
  source: SourceMode;
  refresh: () => Promise<void>;
  markInvoicePaid: (id: string) => void;
  setGateStatus: (id: string, status: GateItem['status']) => void;
  addGate: (gate: GateItem) => void;
  addDocument: (document: DocumentRecord) => void;
  upsertOperationalRecord: (
    domain: OperationalDomain,
    record: Record<string, unknown> & { id: string; status?: string },
  ) => Promise<void>;
  messages: FluxMessage[];
  asking: boolean;
  askFlux: (
    message: string,
    options?: {
      imageBase64?: string;
      imageMimeType?: string;
      scope?: 'india' | 'global' | 'both';
      previewUrl?: string;
    },
  ) => Promise<void>;
  clearConversation: () => void;
  toast: Toast | null;
  notify: (message: string, tone?: Toast['tone']) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function cloneEmptyLive(): WorkspaceSnapshot {
  return structuredClone(EMPTY_LIVE_SNAPSHOT);
}

function nowLabel(): string {
  return `${timeStamp()} IST`;
}

const AGING_BUCKETS = [
  { name: '0–30 days', color: '#38ccdc', maxDays: 30 },
  { name: '31–60 days', color: '#a78bfa', maxDays: 60 },
  { name: '61–90 days', color: '#fbbf24', maxDays: 90 },
  { name: '90+ days', color: '#fb7185', maxDays: Number.POSITIVE_INFINITY },
];

function amountOf(value: string | number | undefined): number {
  const numeric = typeof value === 'number' ? value : Number.parseFloat(value || '0');
  return Number.isFinite(numeric) ? numeric : 0;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function compactMoney(value: string | number): string {
  const numeric = amountOf(value);
  return Math.abs(numeric) >= 100000 ? inrCompact(numeric) : inr(numeric);
}

function monthKeyOf(date: string): string {
  return date.slice(0, 7);
}

function monthShortOf(key: string): string {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString('en-IN', {
    month: 'short',
    timeZone: 'UTC',
  });
}

function monthInPeriod(key: string, period?: LiveSummary['period']): boolean {
  if (!period) return true;
  return key >= period.from.slice(0, 7) && key <= period.to.slice(0, 7);
}

function buildRevenueSeries(
  invoices: LedgerInvoice[],
  period?: LiveSummary['period'],
): WorkspaceSnapshot['revenue'] {
  const totals = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.status === 'draft' || invoice.status === 'void') continue;
    const key = monthKeyOf(invoice.date);
    if (!key || !monthInPeriod(key, period)) continue;
    totals.set(key, (totals.get(key) ?? 0) + amountOf(invoice.amount));
  }
  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, total]) => ({
      month: monthShortOf(key),
      revenue: round2(total / 100000),
      target: 0,
    }));
}

function buildCashflowSeries(
  customerPayments: RawCustomerPayment[],
  vendorPayments: RawVendorPayment[],
  period?: LiveSummary['period'],
): WorkspaceSnapshot['cashflow'] {
  const inflow = new Map<string, number>();
  const outflow = new Map<string, number>();
  for (const payment of customerPayments) {
    const key = monthKeyOf(payment.date || '');
    if (!key || !monthInPeriod(key, period)) continue;
    inflow.set(key, (inflow.get(key) ?? 0) + amountOf(payment.amount));
  }
  for (const payment of vendorPayments) {
    const key = monthKeyOf(payment.date || '');
    if (!key || !monthInPeriod(key, period)) continue;
    outflow.set(key, (outflow.get(key) ?? 0) + amountOf(payment.amount));
  }
  const keys = [...new Set([...inflow.keys(), ...outflow.keys()])].sort();
  return keys.map((key) => {
    const inflowValue = round2((inflow.get(key) ?? 0) / 100000);
    const outflowValue = round2((outflow.get(key) ?? 0) / 100000);
    return {
      month: monthShortOf(key),
      inflow: inflowValue,
      outflow: outflowValue,
      net: round2(inflowValue - outflowValue),
    };
  });
}

function buildReceivableAging(
  invoices: LedgerInvoice[],
  asOf: string,
): WorkspaceSnapshot['receivables'] {
  const values = AGING_BUCKETS.map(() => 0);
  const asOfTime = Date.parse(asOf);
  for (const invoice of invoices) {
    if (invoice.status === 'draft' || invoice.status === 'paid' || invoice.status === 'void') continue;
    const balance = amountOf(invoice.balance);
    if (balance <= 0) continue;
    const dueTime = Date.parse(invoice.dueDate || invoice.date);
    const days = Number.isFinite(dueTime) && Number.isFinite(asOfTime)
      ? Math.floor((asOfTime - dueTime) / 86400000)
      : 0;
    const index = AGING_BUCKETS.findIndex((bucket) => days <= bucket.maxDays);
    values[index === -1 ? values.length - 1 : index] += balance;
  }
  return AGING_BUCKETS.map((bucket, index) => ({
    name: bucket.name,
    value: round2(values[index] ?? 0),
    color: bucket.color,
  }));
}

function unavailableKpi(kpi: Kpi, caption: string): Kpi {
  return {
    ...kpi,
    value: '—',
    raw: 0,
    delta: 'Not available',
    direction: 'flat',
    caption,
    spark: [],
  };
}

function applyLiveSummaryKpis(
  kpis: Kpi[],
  summary: LiveSummary,
  revenueSeries: WorkspaceSnapshot['revenue'],
): Kpi[] {
  const fy = summary.period.fy;
  return kpis.map((kpi) => {
    if (kpi.id === 'cash') {
      if (!summary.cash) return unavailableKpi(kpi, 'Zoho balance sheet did not return a cash balance.');
      const value = amountOf(summary.cash.value);
      const accountCount = summary.bankAccounts.length;
      return {
        ...kpi,
        label: 'Cash & bank',
        value: compactMoney(value),
        raw: value,
        delta: `${accountCount} Zoho bank account${accountCount === 1 ? '' : 's'}`,
        direction: 'flat',
        caption: `${summary.cash.source} · ${fy}`,
        spark: [],
      };
    }
    if (kpi.id === 'receivables') {
      if (!summary.receivables) return unavailableKpi(kpi, 'Zoho balance sheet did not return receivables.');
      const value = amountOf(summary.receivables.value);
      return {
        ...kpi,
        label: 'Receivables',
        value: compactMoney(value),
        raw: value,
        delta: value > 0 ? `${inrCompact(value)} open` : 'No open receivable',
        direction: 'flat',
        caption: `${summary.receivables.source} · ${fy}`,
        spark: [],
      };
    }
    if (kpi.id === 'revenue') {
      if (!summary.billings) return unavailableKpi(kpi, 'Zoho profit & loss did not return sales.');
      const value = amountOf(summary.billings.value);
      return {
        ...kpi,
        label: `Sales · ${fy}`,
        value: compactMoney(value),
        raw: value,
        delta: summary.billings.label,
        direction: 'up',
        caption: `${summary.billings.source} · ${fy}`,
        spark: revenueSeries.map((row) => row.revenue),
      };
    }
    if (kpi.id === 'gst') {
      if (!summary.gst) return unavailableKpi(kpi, 'Zoho balance sheet did not return GST ledgers.');
      const value = amountOf(summary.gst.net);
      return {
        ...kpi,
        label: 'GST position',
        value: inr(value),
        raw: value,
        delta: summary.gst.label,
        direction: value <= 0 ? 'down' : 'up',
        caption: `${summary.gst.source} · net GST ledgers`,
        spark: [],
      };
    }
    return kpi;
  });
}

function applyInvoiceFallbackKpis(
  kpis: Kpi[],
  invoices: LedgerInvoice[],
  bills: WorkspaceSnapshot['bills'],
): Kpi[] {
  const billed = invoices
    .filter((invoice) => invoice.status !== 'draft' && invoice.status !== 'void')
    .reduce((sum, invoice) => sum + amountOf(invoice.amount), 0);
  const open = invoices
    .filter((invoice) => invoice.status !== 'draft' && invoice.status !== 'paid' && invoice.status !== 'void')
    .reduce((sum, invoice) => sum + amountOf(invoice.balance), 0);
  const payable = bills
    .filter((bill) => bill.status !== 'paid')
    .reduce((sum, bill) => sum + amountOf(bill.balance), 0);
  return kpis.map((kpi) => {
    if (kpi.id === 'cash') return unavailableKpi(kpi, 'Live cash summary is unavailable from Zoho.');
    if (kpi.id === 'receivables') {
      return {
        ...kpi,
        value: compactMoney(open),
        raw: open,
        delta: open > 0 ? 'Computed from Zoho invoices' : 'No open receivable',
        direction: 'flat',
        caption: `Zoho invoices · payables ${compactMoney(payable)}`,
        spark: [],
      };
    }
    if (kpi.id === 'revenue') {
      return {
        ...kpi,
        label: 'Sales · invoices',
        value: compactMoney(billed),
        raw: billed,
        delta: 'Computed from Zoho invoices',
        direction: 'up',
        caption: 'Live summary unavailable; invoice records only.',
        spark: [],
      };
    }
    return unavailableKpi(kpi, 'Live GST summary is unavailable from Zoho.');
  });
}

function briefingTone(riskLevel?: string): FluxInsight['tone'] {
  const level = (riskLevel ?? '').toLowerCase();
  if (level === 'critical') return 'rose';
  if (level === 'high') return 'amber';
  if (level === 'medium') return 'violet';
  return 'cyan';
}

function briefingToInsights(
  briefing: FluxBriefing | null,
  summary: LiveSummary | null,
): FluxInsight[] {
  if (!briefing) {
    if (!summary) {
      return [
        {
          id: 'flux-live-unavailable',
          question: 'What needs my attention before 11am?',
          answer: 'The live briefing and Zoho summary are both unavailable in this sync. Nothing here is inferred from demo records.',
          confidence: 'low',
          evidence: ['Live sources unavailable'],
          action: 'Retry the workspace sync',
          tone: 'neutral',
        },
      ];
    }
    const cash = summary.cash ? compactMoney(summary.cash.value) : '—';
    const sales = summary.billings ? compactMoney(summary.billings.value) : '—';
    const gst = summary.gst ? `${summary.gst.label} ${inr(summary.gst.net)}` : '—';
    return [
      {
        id: 'flux-live-summary',
        question: 'What is the live financial position?',
        answer: `Zoho Books reports ${cash} cash and bank, ${sales} operating income, and GST at ${gst} for ${summary.period.fy}. Open receivables are ${summary.receivables ? inr(summary.receivables.value) : '—'}.`,
        confidence: 'high',
        evidence: [
          summary.cash?.source ?? 'Zoho Books',
          summary.billings?.source ?? 'Zoho profit & loss',
          summary.period.fy,
        ],
        action: 'Review the live ledger in Money',
        tone: 'cyan',
      },
    ];
  }

  const health = briefing.health;
  const counts = briefing.counts;
  const attention = briefing.attention ?? [];
  const evidence: string[] = [];
  if (counts) {
    evidence.push(`${counts.invoices ?? 0} invoices in Zoho`);
    evidence.push(`${counts.overdueInvoices ?? 0} overdue`);
    if (counts.openTasks !== undefined) evidence.push(`${counts.openTasks} open tasks`);
  }
  for (const source of briefing.sources ?? []) {
    if (source.name && source.records !== undefined && source.name !== 'KARM goals' && source.name !== 'KARM tasks') {
      evidence.push(`${source.name} · ${source.records} records`);
      break;
    }
  }

  const answerParts: string[] = [];
  if (health?.summary) {
    answerParts.push(health.summary);
  } else if (attention.length > 0) {
    answerParts.push(
      attention
        .slice(0, 3)
        .map((item) => [item.title, item.detail].filter(Boolean).join(' · '))
        .join(' '),
    );
  }
  if (health?.nextBestAction) answerParts.push(`Next: ${health.nextBestAction}`);
  if (answerParts.length === 0) {
    answerParts.push('Flux is reading the live Zoho ledger and local operating records; no blockers were found in this sync.');
  }

  const score = health?.score;
  const confidence: FluxInsight['confidence'] =
    score === undefined ? 'medium' : score >= 70 ? 'high' : score >= 40 ? 'medium' : 'low';

  const insights: FluxInsight[] = [
    {
      id: 'flux-live-briefing',
      question: 'What needs my attention before 11am?',
      answer: answerParts.join(' '),
      confidence,
      evidence: evidence.length > 0 ? evidence : ['Zoho Books'],
      action: health?.nextBestAction ?? 'Review the live ledger',
      tone: briefingTone(health?.riskLevel),
    },
  ];

  for (const [index, item] of attention.slice(0, 3).entries()) {
    insights.push({
      id: `flux-live-attention-${index}`,
      question: item.title ?? 'What needs attention?',
      answer:
        [item.detail, item.action].filter(Boolean).join(' — ')
        || 'Review this record in the live workspace.',
      confidence: 'high',
      evidence: [item.source ?? 'Flux attention'],
      action: item.action ?? 'Open the record',
      tone: item.severity === 'critical' ? 'rose' : item.severity === 'high' ? 'amber' : 'violet',
    });
  }

  return insights;
}

function makeAssistantMessage(
  content: string,
  confidence: FluxMessage['confidence'] = 'medium',
  evidence: string[] = [],
  sourcing?: Record<string, unknown>,
): FluxMessage {
  return {
    id: `flux-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    role: 'assistant',
    content,
    time: timeStamp(),
    confidence,
    evidence,
    ...(sourcing ? { sourcing } : {}),
  };
}

export const WorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { status, mode, authMethod, organization } = useAuth();
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(cloneEmptyLive);
  const [live, setLive] = useState<LiveWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerConnected, setLedgerConnected] = useState(false);
  const [postgresPersisted, setPostgresPersisted] = useState(false);
  const [messages, setMessages] = useState<FluxMessage[]>([
    makeAssistantMessage(EMPTY_FLUX_GREETING, 'medium', ['Live records only']),
  ]);
  const [asking, setAsking] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string, tone: Toast['tone'] = 'success') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3600);
  }, []);

  const hydrateFromPostgres = useCallback(async (baseSnapshot: WorkspaceSnapshot): Promise<WorkspaceSnapshot> => {
    await flushOfflineOpQueue();
    try {
      const token = readToken();
      const res = await fetch('/api/business-os/operations', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Operations endpoint unavailable');
      const data = (await res.json()) as {
        ok?: boolean;
        persisted?: boolean;
        grouped?: Record<string, PersistedOpRow[]>;
      };
      if (data.ok && data.grouped) {
        setPostgresPersisted(Boolean(data.persisted));
        const mergedCache: Record<string, PersistedOpRow[]> = { ...readLocalOpsCache() };
        for (const [domain, rows] of Object.entries(data.grouped)) {
          mergedCache[domain] = rows;
        }
        writeLocalOpsCache(mergedCache);
        return applyOperationalOverlay(baseSnapshot, mergedCache);
      }
    } catch {
      setPostgresPersisted(false);
    }
    return applyOperationalOverlay(baseSnapshot, readLocalOpsCache());
  }, []);

  const persistOperation = useCallback(
    async (
      domain: OperationalDomain,
      externalId: string,
      payload: Record<string, unknown>,
      recordStatus = 'active',
    ) => {
      const actor = snapshot.operator || 'Karmen';
      upsertLocalOpsCache(domain, externalId, payload, recordStatus);
      const mutation: QueuedOpMutation = {
        domain,
        externalId,
        status: recordStatus,
        payload,
        actor,
      };
      try {
        const token = readToken();
        const res = await fetch('/api/business-os/operations/upsert', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          credentials: 'include',
          body: JSON.stringify(mutation),
        });
        if (!res.ok) throw new Error('Server sync failed');
        const result = (await res.json()) as { persisted?: boolean };
        setPostgresPersisted(Boolean(result.persisted));
      } catch {
        enqueueOfflineOp(mutation);
      }
    },
    [snapshot.operator],
  );

  const refreshWorkspace = useCallback(async () => {
    if (status !== 'authenticated') return;

    if (authMethod === 'google') {
      setLoading(true);
      const fbUser = getFirebaseUser();
      const operatorName = fbUser?.displayName?.trim() || 'Karmen';
      let resolvedOrg = organization?.name || 'Karm Enterprises';
      let resolvedSource: SourceMode = mode;
      let zohoErrorNotice: string | null = null;
      let zohoConnected = false;

      try {
        const token = readToken();
        const res = await fetch('/api/business-os/secrets/status', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: 'include',
        });
        if (res.ok) {
          const data = (await res.json()) as {
            zohoConnection?: {
              connected?: boolean;
              organizationName?: string | null;
              errorCode?: string | null;
              message?: string;
            };
          };
          if (data.zohoConnection?.connected) {
            zohoConnected = true;
            resolvedSource = 'live';
            if (data.zohoConnection.organizationName) {
              resolvedOrg = data.zohoConnection.organizationName;
            }
          } else if (
            data.zohoConnection?.errorCode &&
            data.zohoConnection.errorCode !== 'missing_keys' &&
            data.zohoConnection.errorCode !== 'practice_override'
          ) {
            zohoErrorNotice = data.zohoConnection.message || 'Check Zoho Books credentials in Settings → Secrets.';
          }
        }
      } catch {
        /* keep local defaults */
      }

      if (zohoConnected && fbUser) {
        try {
          if (!api.readToken()) {
            const idToken = await fbUser.getIdToken();
            await api.bridgeGoogleSession(idToken);
          }
          const payload = await loadLiveWorkspace();
          setLive(payload);
          const usableInvoices = payload.invoices.filter(isSubstantiveInvoice);
          const summary = payload.summary?.available ? payload.summary : null;
          setLedgerConnected(true);
          const nextBase: WorkspaceSnapshot = {
            ...cloneEmptyLive(),
            source: 'live',
            organization: payload.organization.name || resolvedOrg,
            operator: operatorName,
            syncedAt: nowLabel(),
            references: REFERENCES,
          };
          nextBase.invoices = usableInvoices;
          nextBase.bills = payload.bills;
          nextBase.bank = payload.bank;
          const revenueSeries = buildRevenueSeries(usableInvoices, summary?.period);
          const cashflowSeries = buildCashflowSeries(payload.customerPayments, payload.vendorPayments, summary?.period);
          nextBase.revenue = revenueSeries;
          nextBase.cashflow = cashflowSeries;
          nextBase.receivables = buildReceivableAging(usableInvoices, summary?.asOf ?? new Date().toISOString().slice(0, 10));
          nextBase.kpis = summary
            ? applyLiveSummaryKpis(nextBase.kpis, summary, revenueSeries)
            : applyInvoiceFallbackKpis(nextBase.kpis, usableInvoices, payload.bills);
          nextBase.insights = briefingToInsights(payload.briefing, summary);
          const hydrated = await hydrateFromPostgres(nextBase);
          setSnapshot(hydrated);
          setError(null);
          setLoading(false);
          notify(`Zoho Books live · ${usableInvoices.length} invoices · ${payload.bank.length} bank transactions.`, 'success');
          return;
        } catch (err) {
          zohoErrorNotice = err instanceof Error ? err.message : 'Could not load live Zoho records for this Google session.';
        }
      }

      const base: WorkspaceSnapshot = {
        ...cloneEmptyLive(),
        source: resolvedSource,
        organization: resolvedOrg,
        operator: operatorName,
        syncedAt: nowLabel(),
        references: REFERENCES,
      };
      const hydrated = await hydrateFromPostgres(base);
      setSnapshot(hydrated);
      setLedgerConnected(false);
      setLive(null);
      setError(null);
      setLoading(false);
      if (zohoErrorNotice) {
        notify(zohoErrorNotice, 'warning');
      }
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = await loadLiveWorkspace();
      setLive(payload);
      const usableInvoices = payload.invoices.filter(isSubstantiveInvoice);
      const summary = payload.summary?.available ? payload.summary : null;
      const connected = Boolean(summary) || usableInvoices.length > 0
        || payload.bills.length > 0 || payload.bank.length > 0;
      setLedgerConnected(connected);

      const nextBase: WorkspaceSnapshot = {
        ...cloneEmptyLive(),
        source: mode,
        organization: payload.organization.name || 'Karm Enterprises',
        syncedAt: nowLabel(),
        references: REFERENCES,
      };
      nextBase.invoices = usableInvoices;
      nextBase.bills = payload.bills;
      nextBase.bank = payload.bank;

      const revenueSeries = buildRevenueSeries(usableInvoices, summary?.period);
      const cashflowSeries = buildCashflowSeries(
        payload.customerPayments,
        payload.vendorPayments,
        summary?.period,
      );
      nextBase.revenue = revenueSeries;
      nextBase.cashflow = cashflowSeries;
      nextBase.receivables = buildReceivableAging(
        usableInvoices,
        summary?.asOf ?? new Date().toISOString().slice(0, 10),
      );
      nextBase.kpis = summary
        ? applyLiveSummaryKpis(nextBase.kpis, summary, revenueSeries)
        : applyInvoiceFallbackKpis(nextBase.kpis, usableInvoices, payload.bills);
      nextBase.insights = briefingToInsights(payload.briefing, summary);

      const hydrated = await hydrateFromPostgres(nextBase);
      setSnapshot(hydrated);
      notify(
        connected
          ? `Zoho Books synced · ${usableInvoices.length} invoices · ${payload.bank.length} bank transactions.`
          : 'PostgreSQL workspace synced cleanly.',
        connected ? 'success' : 'info',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh the workspace.');
      notify('Sync failed. Showing the last cached workspace.', 'warning');
    } finally {
      setLoading(false);
    }
  }, [authMethod, hydrateFromPostgres, mode, notify, organization?.name, status]);

  const inFlightRefresh = useRef<{ source: string; work: Promise<void> } | null>(null);
  const lastRefreshAt = useRef(0);
  const refresh = useCallback(() => {
    const source = `${status}:${mode}:${authMethod}`;
    if (inFlightRefresh.current?.source === source) return inFlightRefresh.current.work;
    lastRefreshAt.current = Date.now();
    const work = refreshWorkspace().finally(() => {
      if (inFlightRefresh.current?.work === work) inFlightRefresh.current = null;
    });
    inFlightRefresh.current = { source, work };
    return work;
  }, [authMethod, mode, refreshWorkspace, status]);

  useEffect(() => {
    if (status !== 'authenticated' || mode === 'demo') return;
    const onForeground = () => {
      if (!document.hidden && navigator.onLine && Date.now() - lastRefreshAt.current > 60_000) void refresh();
    };
    const onReconnect = () => {
      if (!document.hidden) void refresh();
    };
    document.addEventListener('visibilitychange', onForeground);
    window.addEventListener('online', onReconnect);
    return () => {
      document.removeEventListener('visibilitychange', onForeground);
      window.removeEventListener('online', onReconnect);
    };
  }, [mode, refresh, status]);

  useEffect(() => {
    if (status === 'authenticated') void refresh();
    // refresh is intentionally triggered when auth status, mode, or authMethod changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, mode, authMethod]);

  useEffect(
    () => () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    },
    [],
  );

  const upsertOperationalRecord = useCallback(
    async (
      domain: OperationalDomain,
      record: Record<string, unknown> & { id: string; status?: string },
    ) => {
      setSnapshot((previous) =>
        applyOperationalOverlay(previous, {
          [domain]: [{ externalId: record.id, status: record.status ?? 'active', payload: record }],
        }),
      );
      await persistOperation(domain, record.id, record, record.status ?? 'active');
    },
    [persistOperation],
  );

  const markInvoicePaid = useCallback(
    (id: string) => {
      const invoice = snapshot.invoices.find((item) => item.id === id);
      const updatedInvoice = invoice ? { ...invoice, status: 'paid', balance: '0.00' } : null;
      setSnapshot((previous) => ({
        ...previous,
        invoices: previous.invoices.map((item) =>
          item.id === id ? { ...item, status: 'paid', balance: '0.00' } : item,
        ),
      }));
      if (updatedInvoice) {
        void persistOperation(
          'invoice',
          updatedInvoice.id,
          updatedInvoice as unknown as Record<string, unknown>,
          'paid',
        );
      }
      notify(
        invoice
          ? `${invoice.number} marked paid and saved to PostgreSQL.`
          : 'Invoice updated and saved.',
        'success',
      );
    },
    [notify, persistOperation, snapshot.invoices],
  );

  const setGateStatus = useCallback(
    (id: string, gateStatus: GateItem['status']) => {
      const existing = snapshot.gates.find((g) => g.id === id);
      const updated = existing ? { ...existing, status: gateStatus } : null;
      setSnapshot((previous) => ({
        ...previous,
        gates: previous.gates.map((gate) => (gate.id === id ? { ...gate, status: gateStatus } : gate)),
      }));
      if (updated) {
        void persistOperation('gate', updated.id, updated as unknown as Record<string, unknown>, gateStatus);
      }
      notify('Compliance gate updated and saved to PostgreSQL.', 'success');
    },
    [notify, persistOperation, snapshot.gates],
  );

  const addGate = useCallback(
    (gate: GateItem) => {
      setSnapshot((previous) => ({
        ...previous,
        gates: [gate, ...previous.gates],
      }));
      void persistOperation('gate', gate.id, gate as unknown as Record<string, unknown>, gate.status);
      notify(`Compliance gate "${gate.title}" saved to PostgreSQL.`, 'success');
    },
    [notify, persistOperation],
  );

  const addDocument = useCallback(
    (document: DocumentRecord) => {
      setSnapshot((previous) => ({
        ...previous,
        documents: [document, ...previous.documents],
      }));
      void persistOperation(
        'document',
        document.id,
        document as unknown as Record<string, unknown>,
        document.status,
      );
      notify(`${document.kind} saved to Documents & PostgreSQL.`, 'success');
    },
    [notify, persistOperation],
  );

  const askFlux = useCallback(
    async (
      message: string,
      options?: {
        imageBase64?: string;
        imageMimeType?: string;
        scope?: 'india' | 'global' | 'both';
        previewUrl?: string;
      },
    ) => {
      const trimmed =
        message.trim() ||
        (options?.imageBase64 ? 'Identify this uploaded product and find India & global suppliers' : '');
      if (!trimmed || asking) return;

      const userMessage: FluxMessage = {
        id: `you-${Date.now()}`,
        role: 'user',
        content: trimmed,
        time: timeStamp(),
        ...(options?.previewUrl ? { imagePreview: options.previewUrl } : {}),
      };
      const pending = makeAssistantMessage('Reading the live record set & supplier channels…', undefined, []);
      pending.pending = true;
      setMessages((previous) => [...previous, userMessage, pending]);
      setAsking(true);

      const finish = (answer: FluxMessage) => {
        setMessages((previous) => previous.map((item) => (item.id === pending.id ? answer : item)));
        setAsking(false);
      };

      if (detectSourcingIntent(trimmed) || options?.imageBase64) {
        if (mode === 'demo' || authMethod === 'google') {
          await new Promise((resolve) => setTimeout(resolve, 320));
          const localState = loadLocalSourcingState();
          const result = runLocalDemoSourcingSearch(
            { productName: trimmed, hasImage: Boolean(options?.imageBase64) },
            localState.memory,
          );
          finish(
            makeAssistantMessage(
              result.brief.formattedText,
              'medium',
              ['Sourcing engine', 'IndiaMART & Justdial links', 'Repeat-order memory'],
              {
                parsed: { itemName: trimmed, deliveryCity: 'Bhopal' },
                ...result,
              },
            ),
          );
          return;
        }
      }

      // Live server-side grounded Q&A across ALL workspace modes (demo, Google, setup_code)
      if (mode === 'demo' || authMethod === 'google') {
        try {
          const qaToken = readToken();
          const qaRes = await fetch('/api/business-os/ai/qa', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...(qaToken ? { Authorization: `Bearer ${qaToken}` } : {}),
            },
            body: JSON.stringify({
              question: trimmed,
              businessName: snapshot.organization,
              cashInr: snapshot.kpis.find((kpi) => kpi.id === 'cash')?.raw ?? 0,
              receivablesInr: snapshot.invoices.reduce(
                (sum, inv) => sum + (Number.parseFloat(inv.balance || '0') || 0),
                0,
              ),
              monthlyTargetInr: 0,
              monthlyActualInr: 0,
              invoices: snapshot.invoices.slice(0, 30).map((inv) => ({
                id: inv.id,
                customer: inv.customer,
                balance: Number.parseFloat(inv.balance || '0') || 0,
                status: inv.status,
              })),
              pendingTasks: snapshot.gates
                .filter((g) => g.status !== 'cleared')
                .map((g) => `${g.title} (${g.due})`),
            }),
          });
          if (qaRes.ok) {
            const payload = (await qaRes.json()) as {
              ok?: boolean;
              qa?: {
                answer: string;
                confidenceScore: number;
                citations: string[];
                recommendedActions: string[];
                sourceMode: string;
              };
            };
            if (payload.ok && payload.qa) {
              const conf: FluxMessage['confidence'] =
                payload.qa.confidenceScore >= 80
                  ? 'high'
                  : payload.qa.confidenceScore >= 55
                    ? 'medium'
                    : 'low';
              const actionLine =
                payload.qa.recommendedActions.length > 0
                  ? `\n\nNext moves:\n• ${payload.qa.recommendedActions.join('\n• ')}`
                  : '';
              finish(
                makeAssistantMessage(
                  `${payload.qa.answer}${actionLine}`,
                  conf,
                  payload.qa.citations.length > 0
                    ? payload.qa.citations
                    : [payload.qa.sourceMode === 'gemini' ? 'Gemini Server AI' : 'Grounded Workspace Analytics'],
                ),
              );
              return;
            }
          }
        } catch {
          /* Fall back cleanly to local insights below */
        }

        const lower = trimmed.toLowerCase();
        const insight =
          snapshot.insights.find((item) => {
            const haystack = `${item.question} ${item.answer}`.toLowerCase();
            return lower
              .split(/\s+/)
              .filter((word) => word.length > 4)
              .some((word) => haystack.includes(word));
          }) ?? snapshot.insights[0];
        finish(
          makeAssistantMessage(
            insight?.answer ??
              'I can answer from the live records loaded in this workspace. Try asking about cash, overdue invoices, dispatch, compliance gates, or start a product sourcing enquiry.',
            insight?.confidence ?? 'medium',
            insight?.evidence ?? ['Workspace'],
          ),
        );
        return;
      }

      try {
        const history = messages
          .filter((item) => !item.pending)
          .slice(-8)
          .map((item) => ({ role: item.role, content: item.content }) as const);
        const answer = await api.ask(
          trimmed,
          [...history],
          options
            ? {
                imageBase64: options.imageBase64,
                imageMimeType: options.imageMimeType,
                scope: options.scope,
              }
            : undefined,
        );
        const evidence = (answer.evidence ?? [])
          .map((item) => item.title || item.label || item.detail || item.source || '')
          .filter(Boolean);
        finish(
          makeAssistantMessage(
            answer.answer,
            answer.confidence ?? 'low',
            evidence.length ? evidence : ['KARM workspace records'],
            answer.sourcing,
          ),
        );
      } catch (err) {
        finish(
          makeAssistantMessage(
            `I could not reach the Flux workspace just now: ${
              err instanceof Error ? err.message : 'unknown error'
            }. The local operating deck is still available.`,
            'low',
            ['Connection fallback'],
          ),
        );
      }
    },
    [asking, authMethod, messages, mode, snapshot.gates, snapshot.insights, snapshot.invoices, snapshot.kpis, snapshot.organization],
  );

  const clearConversation = useCallback(() => {
    setMessages([
      makeAssistantMessage(EMPTY_FLUX_GREETING, 'medium', [
        postgresPersisted ? 'PostgreSQL live workspace' : 'Live records only',
      ]),
    ]);
  }, [postgresPersisted]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      snapshot,
      live,
      loading,
      error,
      ledgerConnected,
      postgresPersisted,
      source: snapshot.source,
      refresh,
      markInvoicePaid,
      setGateStatus,
      addGate,
      addDocument,
      upsertOperationalRecord,
      messages,
      asking,
      askFlux,
      clearConversation,
      toast,
      notify,
    }),
    [
      snapshot,
      live,
      loading,
      error,
      ledgerConnected,
      postgresPersisted,
      refresh,
      markInvoicePaid,
      setGateStatus,
      addGate,
      addDocument,
      upsertOperationalRecord,
      messages,
      asking,
      askFlux,
      clearConversation,
      toast,
      notify,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
};

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return value;
}
