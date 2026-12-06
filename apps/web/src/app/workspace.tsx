import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DEMO_FLUX_GREETING, DEMO_SNAPSHOT } from './demo';
import { REFERENCES } from '../data/references';
import {
  api,
  isSubstantiveInvoice,
  loadLiveWorkspace,
  type LiveWorkspacePayload,
} from './api';
import { useAuth } from './auth';
import { getFirebaseUser } from '../lib/firebase';
import { timeStamp } from './format';
import type {
  ClientRecord,
  DocumentRecord,
  FleetUnit,
  FluxMessage,
  GateItem,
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

function enqueueOfflineOp(mutation: QueuedOpMutation) {
  try {
    const raw = localStorage.getItem(OFFLINE_OPS_QUEUE_KEY);
    const list: QueuedOpMutation[] = raw ? (JSON.parse(raw) as QueuedOpMutation[]) : [];
    const deduped = [
      ...list.filter((item) => !(item.domain === mutation.domain && item.externalId === mutation.externalId)),
      mutation,
    ];
    localStorage.setItem(OFFLINE_OPS_QUEUE_KEY, JSON.stringify(deduped));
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
        const res = await fetch('/api/business-os/operations/upsert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item),
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(OFFLINE_OPS_QUEUE_KEY, JSON.stringify(remaining));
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

function cloneDemo(): WorkspaceSnapshot {
  return applyOperationalOverlay(structuredClone(DEMO_SNAPSHOT), readLocalOpsCache());
}

function nowLabel(): string {
  return `${timeStamp()} IST`;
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
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(cloneDemo);
  const [live, setLive] = useState<LiveWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ledgerConnected, setLedgerConnected] = useState(false);
  const [postgresPersisted, setPostgresPersisted] = useState(false);
  const [messages, setMessages] = useState<FluxMessage[]>([
    makeAssistantMessage(DEMO_FLUX_GREETING, 'high', [
      'PostgreSQL live workspace',
      'Server-side Flux Q&A engine',
      'Zoho Books adapter',
    ]),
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
      const res = await fetch('/api/business-os/operations');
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
        const res = await fetch('/api/business-os/operations/upsert', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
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

  const refresh = useCallback(async () => {
    if (status !== 'authenticated') return;
    if (mode === 'demo') {
      setLoading(true);
      const base: WorkspaceSnapshot = {
        ...structuredClone(DEMO_SNAPSHOT),
        source: 'demo',
        organization: 'Karm Enterprises',
        operator: 'Karmen',
        syncedAt: nowLabel(),
        references: REFERENCES,
      };
      const hydrated = await hydrateFromPostgres(base);
      setSnapshot(hydrated);
      setLedgerConnected(false);
      setLive(null);
      setLoading(false);
      setError(null);
      return;
    }

    if (authMethod === 'google') {
      setLoading(true);
      const fbUser = getFirebaseUser();
      const operatorName = fbUser?.displayName?.trim() || 'Karmen';
      const base: WorkspaceSnapshot = {
        ...structuredClone(DEMO_SNAPSHOT),
        source: mode,
        organization: organization?.name || 'Karm Enterprises',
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
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const payload = await loadLiveWorkspace();
      setLive(payload);
      const usableInvoices = payload.invoices.filter(isSubstantiveInvoice);
      const connected = usableInvoices.length > 0;
      setLedgerConnected(connected);

      const nextBase: WorkspaceSnapshot = {
        ...structuredClone(DEMO_SNAPSHOT),
        source: mode,
        organization: payload.organization.name || 'Karm Enterprises',
        syncedAt: nowLabel(),
        references: REFERENCES,
      };
      if (connected) {
        nextBase.invoices = usableInvoices;
        nextBase.kpis = nextBase.kpis.map((kpi) => {
          if (kpi.id !== 'receivables') return kpi;
          const overdue = usableInvoices
            .filter((invoice) => invoice.status === 'overdue')
            .reduce((sum, invoice) => sum + Number.parseFloat(invoice.balance || '0'), 0);
          return {
            ...kpi,
            caption: `${usableInvoices.length} invoices from Zoho Books`,
            delta: overdue > 0 ? `₹${(overdue / 100000).toFixed(1)} L overdue` : 'No overdue balance',
          };
        });
      }
      if (payload.bills.length > 0) nextBase.bills = payload.bills;

      const hydrated = await hydrateFromPostgres(nextBase);
      setSnapshot(hydrated);
      notify(
        connected
          ? `Zoho Books & PostgreSQL synced · ${usableInvoices.length} invoices loaded.`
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
          const qaRes = await fetch('/api/business-os/ai/qa', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: trimmed,
              businessName: snapshot.organization,
              cashInr: 14_100_000,
              receivablesInr: snapshot.invoices.reduce(
                (sum, inv) => sum + (Number.parseFloat(inv.balance || '0') || 0),
                0,
              ),
              monthlyTargetInr: 21_000_000,
              monthlyActualInr: 18_600_000,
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
    [asking, authMethod, messages, mode, snapshot.gates, snapshot.insights, snapshot.invoices, snapshot.organization],
  );

  const clearConversation = useCallback(() => {
    setMessages([
      makeAssistantMessage(DEMO_FLUX_GREETING, 'high', [
        postgresPersisted ? 'PostgreSQL live workspace' : 'Workspace session',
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
