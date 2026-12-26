import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { ThemePreference } from '../theme';
import {
  calculateFuelTripEstimate,
  hashPinLocal,
  sanitizeApiBaseUrl,
  validateGstinLocal,
  type FuelEstimateInput,
  type MobileDealStage,
} from '../lib/mobileLogic';
import {
  decryptCachePayload,
  encryptCachePayload,
  generateSecureSaltAsync,
} from '../lib/secureCrypto';
import { authorizedFetch, getFreshIdToken } from '../lib/firebaseAuth';

export type { MobileDealStage };

export interface MobileDeal {
  id: string;
  companyName: string;
  title: string;
  stage: MobileDealStage;
  valueInr: number;
  probability: number;
  momentum: 'accelerating' | 'steady' | 'stalling' | 'at_risk';
  nextStep: string;
  riskFlag?: string;
}

export interface MobileTask {
  id: string;
  title: string;
  category: string;
  dueHint: string;
  completed: boolean;
}

export interface MobileMoneySnapshot {
  receivablesInr: number;
  payablesInr: number;
  overdueInvoicesInr: number;
  cashBalanceInr: number | null;
  monthlyRevenue: Array<{ label: string; valueInr: number }>;
  agingBuckets: Array<{ label: string; valueInr: number; tone: 'emerald' | 'cyan' | 'amber' | 'rose' }>;
}

export interface MobileOperationsSummary {
  clients: Array<{ id: string; name: string; city: string; outstandingInr: number }>;
  vendors: Array<{ id: string; name: string; category: string; payableInr: number }>;
  fleet: Array<{ id: string; unit: string; route: string; status: 'On route' | 'Loading' | 'Standby' }>;
  materials: Array<{ id: string; name: string; hsn: string; stockLabel: string }>;
}

export interface MobileQaResult {
  answer: string;
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  citations: string[];
  unknowns: string[];
  recommendedActions: string[];
  sourceMode: 'gemini' | 'grounded_analytics';
}

export interface MobileMeetingExtraction {
  id?: string;
  title?: string;
  companyName?: string;
  createdAt?: string;
  summary: string;
  decisions: string[];
  risks: string[];
  followUpDraft: string;
  sourceMode: 'gemini' | 'deterministic_parser';
  confidenceScore: number;
  actions: Array<{
    id: string;
    title: string;
    owner: string;
    category: string;
    dueHint: string;
    priority: 1 | 2 | 3;
  }>;
}

export interface MobileSecretSection {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  variables: Array<{
    key: string;
    configured: boolean;
    summary: string;
    required: boolean;
    sensitive?: boolean;
  }>;
}

export interface MobileSecretsStatus {
  ok: boolean;
  zohoMode: string;
  zohoDc?: string;
  allRequiredLiveSet: boolean;
  zohoConnection?: {
    connected: boolean;
    errorCode?: string | null;
    organizationName?: string | null;
    currencyCode?: string | null;
    country?: string | null;
    message: string;
    testedAt: string;
  };
  sections: MobileSecretSection[];
  autoManaged?: Array<{ label: string; value: string }>;
  totals: {
    totalKeys: number;
    configuredKeys: number;
    requiredMissing: number;
    aiProvidersConfigured: number;
    zohoOauthConfigured: number;
    zohoRequiredTotal?: number;
    dbConfigured: boolean;
  };
  checkedAt: string;
}

export interface MobileSchemeItem {
  id: string;
  name: string;
  category: string;
  benefit: string;
  eligibility: string;
}

export interface MobileBriefing {
  date: string;
  headline: string;
  highlights: string[];
  risks: string[];
  sourceMode: 'live' | 'local';
}

export interface MobileAuditRow {
  id: string;
  action: string;
  actor: string;
  createdAt: string;
  hashShort: string;
}

export interface MobileZohoInvoice {
  id: string;
  number: string;
  customer: string;
  status: string;
  date: string;
  dueDate: string;
  total: string;
  balance: string;
}

export interface MobileZohoBill {
  id: string;
  number: string;
  vendor: string;
  status: string;
  date: string;
  dueDate: string;
  total: string;
  balance: string;
}

export interface MobileZohoSnapshot {
  ok: boolean;
  connected: boolean;
  dc?: string;
  errorCode?: string | null;
  organizationName?: string | null;
  currencyCode?: string;
  message: string;
  invoices: MobileZohoInvoice[];
  bills: MobileZohoBill[];
  overdueCount: number;
  fetchedAt: string;
}

export interface MobileAppData {
  businessName: string;
  operatorName: string;
  monthlyTargetInr: number;
  monthlyActualInr: number;
  deals: MobileDeal[];
  tasks: MobileTask[];
  channels: Array<{ channel: string; sent: number; replies: number; meetings: number }>;
  money: MobileMoneySnapshot;
  operations: MobileOperationsSummary;
  meetingHistory: MobileMeetingExtraction[];
  queuedSyncCount: number;
  lastSyncedAt: string | null;
}

const CONFIGURED_MOBILE_API_URL =
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL?.trim()
    ? process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, '')
    : 'https://karm-os.onrender.com';

export const PRESET_API_URLS = {
  shared: CONFIGURED_MOBILE_API_URL,
  dev: CONFIGURED_MOBILE_API_URL,
  lan: 'http://192.168.1.10:3000',
} as const;

const LEGACY_API_HOST = 'crjfkasmrffqcnjb4jpryw-589181018738';

const DATA_CACHE_KEY = 'karm_mobile_data_v3';
const QUEUE_KEY = 'karm_mobile_sync_queue_v3';
const API_URL_KEY = 'karm_mobile_api_url_v2';
const THEME_PREF_KEY = 'karm_mobile_theme_pref_v2';
const AUTH_TOKEN_KEY = 'karm_mobile_auth_token';
const PIN_HASH_KEY = 'karm_mobile_pin_hash_v1';

export const DEFAULT_MOBILE_DATA: MobileAppData = {
  businessName: 'Workspace',
  operatorName: 'Team member',
  monthlyTargetInr: 0,
  monthlyActualInr: 0,
  deals: [],
  tasks: [],
  channels: [],
  money: {
    receivablesInr: 0,
    payablesInr: 0,
    overdueInvoicesInr: 0,
    cashBalanceInr: null,
    monthlyRevenue: [],
    agingBuckets: [],
  },
  operations: { clients: [], vendors: [], fleet: [], materials: [] },
  meetingHistory: [],
  queuedSyncCount: 0,
  lastSyncedAt: null,
};

export async function loadCachedMobileData(): Promise<MobileAppData> {
  try {
    const raw = await AsyncStorage.getItem(DATA_CACHE_KEY);
    if (!raw) return DEFAULT_MOBILE_DATA;
    const { data: parsed, migratedFromPlaintext } = await decryptCachePayload<Partial<MobileAppData>>(raw);
    const hydrated: MobileAppData = {
      ...DEFAULT_MOBILE_DATA,
      ...parsed,
      money: { ...DEFAULT_MOBILE_DATA.money, ...(parsed.money ?? {}) },
      operations: { ...DEFAULT_MOBILE_DATA.operations, ...(parsed.operations ?? {}) },
      meetingHistory: Array.isArray(parsed.meetingHistory) ? parsed.meetingHistory : [],
    };
    if (migratedFromPlaintext) {
      // Immediately re-save legacy plaintext JSON as AES-256-GCM encrypted envelope
      void saveCachedMobileData(hydrated);
    }
    return hydrated;
  } catch {
    return DEFAULT_MOBILE_DATA;
  }
}

export async function clearCachedMobileData(): Promise<void> {
  await AsyncStorage.multiRemove([DATA_CACHE_KEY, QUEUE_KEY]);
}

export interface LiveWorkspaceLoadResult {
  ok: boolean;
  empty?: boolean;
  data?: MobileAppData;
  message: string;
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function asRows(value: unknown): JsonRecord[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

function asText(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function asNumber(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function moneyTextToNumber(value: string): number {
  const parsed = Number(value.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

const MOBILE_DEAL_STAGES = ['discovery', 'qualified', 'proposal', 'negotiation', 'won', 'lost'] as const;
const MOBILE_MOMENTUM = ['accelerating', 'steady', 'stalling', 'at_risk'] as const;

export async function loadLiveMobileWorkspace(baseUrl: string): Promise<LiveWorkspaceLoadResult> {
  try {
    const response = await authorizedFetch(`${baseUrl}/api/business-os/overview`, { cache: 'no-store' });
    if (!response.ok) {
      return {
        ok: false,
        message:
          response.status === 401 || response.status === 403
            ? 'Your sign-in is not authorized for live workspace data. Sign out, sign back in, and check your workspace role.'
            : `Live workspace request failed (HTTP ${response.status}). Cached and demo data are hidden until the live workspace can be loaded.`,
      };
    }

    const payload = asRecord(await response.json());
    const overview = asRecord(payload.overview);
    if (!payload.ok || !payload.persisted || !payload.overview) {
      return {
        ok: false,
        message: 'Connected to the server, but its PostgreSQL workspace data is unavailable. No sample figures are being shown.',
      };
    }

    const [operationsResult, zoho] = await Promise.all([
      authorizedFetch(`${baseUrl}/api/business-os/operations`, { cache: 'no-store' })
        .then(async (res) => (res.ok ? asRecord(await res.json()) : {}))
        .catch(() => ({} as JsonRecord)),
      loadMobileZohoSnapshot(baseUrl),
    ]);

    const goals = asRows(overview.goals);
    const tasks = asRows(overview.tasks).map((task, index) => ({
      id: asText(task.externalId, `task-${String(task.id ?? index)}`),
      title: asText(task.title, 'Untitled task'),
      category: asText(task.category, 'task'),
      dueHint: asText(task.dueDate, task.completed ? 'Completed' : 'No due date'),
      completed: task.completed === true,
    }));
    const deals = asRows(overview.deals).map((deal, index) => {
      const stageText = asText(deal.stage, 'qualified');
      const momentumText = asText(deal.momentum, 'steady');
      return {
        id: asText(deal.externalId, `deal-${String(deal.id ?? index)}`),
        companyName: asText(deal.companyName, 'Unnamed account'),
        title: asText(deal.title, 'Untitled deal'),
        stage: MOBILE_DEAL_STAGES.includes(stageText as (typeof MOBILE_DEAL_STAGES)[number])
          ? (stageText as MobileDealStage)
          : 'qualified',
        valueInr: asNumber(deal.valueInr) ?? 0,
        probability: Math.min(100, Math.max(0, asNumber(deal.probability) ?? 0)),
        momentum: MOBILE_MOMENTUM.includes(momentumText as (typeof MOBILE_MOMENTUM)[number])
          ? (momentumText as MobileDeal['momentum'])
          : 'steady',
        nextStep: asText(deal.nextStep, 'No next step recorded'),
        ...(asText(deal.riskFlag) ? { riskFlag: asText(deal.riskFlag) } : {}),
      };
    });
    const kpis = asRows(overview.kpis);
    const latestKpi = kpis[0] ?? {};
    const monthlyGoal = goals.find((goal) => goal.horizon === 'monthly');
    const monthlyTargetInr = asNumber(monthlyGoal?.targetValue) ?? 0;
    const monthlyActualInr = asNumber(latestKpi.revenueInr) ?? asNumber(monthlyGoal?.actualValue) ?? 0;
    const invoices = zoho.connected ? zoho.invoices : [];
    const bills = zoho.connected ? zoho.bills : [];
    const receivablesInr = zoho.connected
      ? invoices.reduce((sum, invoice) => sum + moneyTextToNumber(invoice.balance), 0)
      : asNumber(latestKpi.receivablesInr) ?? 0;
    const payablesInr = zoho.connected
      ? bills.reduce((sum, bill) => sum + moneyTextToNumber(bill.balance), 0)
      : 0;
    const overdueInvoicesInr = zoho.connected
      ? invoices
          .filter((invoice) => invoice.status.toLowerCase() === 'overdue')
          .reduce((sum, invoice) => sum + moneyTextToNumber(invoice.balance), 0)
      : 0;
    const aging = [
      { label: 'Current', valueInr: 0, tone: 'emerald' as const },
      { label: '1–30d', valueInr: 0, tone: 'cyan' as const },
      { label: '31–60d', valueInr: 0, tone: 'amber' as const },
      { label: '60d+', valueInr: 0, tone: 'rose' as const },
    ];
    if (zoho.connected) {
      for (const invoice of invoices) {
        const balance = moneyTextToNumber(invoice.balance);
        const due = Date.parse(invoice.dueDate);
        const overdueDays = Number.isFinite(due) ? Math.max(0, Math.floor((Date.now() - due) / 86_400_000)) : 0;
        const bucket = overdueDays === 0 ? 0 : overdueDays <= 30 ? 1 : overdueDays <= 60 ? 2 : 3;
        aging[bucket]!.valueInr += balance;
      }
    }

    const operationRows = asRows(operationsResult.records);
    const clients = operationRows
      .filter((row) => row.domain === 'client')
      .map((row) => {
        const data = asRecord(row.payload);
        return {
          id: asText(row.externalId, `client-${data.id ?? ''}`),
          name: asText(data.name ?? data.companyName ?? data.clientName, 'Unnamed client'),
          city: asText(data.city ?? data.location, '—'),
          outstandingInr: asNumber(data.outstandingInr) ?? 0,
        };
      });
    const vendors = [...new Map(bills.map((bill) => [bill.vendor, bill])).values()].map((bill, index) => ({
      id: bill.id || `vendor-${index}`,
      name: bill.vendor,
      category: 'Zoho Books',
      payableInr: bills.filter((item) => item.vendor === bill.vendor).reduce((sum, item) => sum + moneyTextToNumber(item.balance), 0),
    }));
    const fleet = operationRows
      .filter((row) => row.domain === 'vehicle')
      .map((row) => {
        const data = asRecord(row.payload);
        const statusText = asText(row.status ?? data.status, 'Standby').toLowerCase();
        return {
          id: asText(row.externalId, `vehicle-${data.id ?? ''}`),
          unit: asText(data.unit ?? data.registration ?? data.name, 'Vehicle'),
          route: asText(data.route ?? data.location, '—'),
          status: statusText.includes('load')
            ? ('Loading' as const)
            : statusText.includes('route')
              ? ('On route' as const)
              : ('Standby' as const),
        };
      });
    const materials = operationRows
      .filter((row) => row.domain === 'material')
      .map((row) => {
        const data = asRecord(row.payload);
        return {
          id: asText(row.externalId, `material-${data.id ?? ''}`),
          name: asText(data.name ?? data.itemName, 'Unnamed material'),
          hsn: asText(data.hsn, '—'),
          stockLabel: asText(data.stockLabel ?? data.quantityLabel ?? data.quantity, '—'),
        };
      });
    const meetingHistory: MobileMeetingExtraction[] = asRows(overview.meetings).map((meeting, index) => ({
      id: asText(meeting.id, `meeting-${index}`),
      title: asText(meeting.title, 'Meeting'),
      ...(asText(meeting.companyName) ? { companyName: asText(meeting.companyName) } : {}),
      ...(asText(meeting.createdAt) ? { createdAt: asText(meeting.createdAt) } : {}),
      summary: asText(meeting.summary, 'No summary recorded.'),
      decisions: Array.isArray(meeting.decisions) ? meeting.decisions.filter((item): item is string => typeof item === 'string') : [],
      risks: Array.isArray(meeting.risks) ? meeting.risks.filter((item): item is string => typeof item === 'string') : [],
      followUpDraft: '',
      sourceMode: 'deterministic_parser',
      confidenceScore: 0,
      actions: [],
    }));

    const data: MobileAppData = {
      ...DEFAULT_MOBILE_DATA,
      businessName: asText(asRecord(payload.workspace).name, 'Workspace'),
      monthlyTargetInr,
      monthlyActualInr,
      deals,
      tasks,
      money: {
        receivablesInr,
        payablesInr,
        overdueInvoicesInr,
        cashBalanceInr: asNumber(latestKpi.cashInr),
        monthlyRevenue: kpis
          .slice(0, 6)
          .reverse()
          .map((kpi) => ({
            label: asText(kpi.periodKey ?? kpi.recordedAt, 'Period').slice(0, 10),
            valueInr: asNumber(kpi.revenueInr) ?? 0,
          })),
        agingBuckets: zoho.connected ? aging : [],
      },
      operations: { clients, vendors, fleet, materials },
      meetingHistory,
      lastSyncedAt: new Date().toISOString(),
    };
    const records =
      deals.length +
      tasks.length +
      invoices.length +
      bills.length +
      clients.length +
      fleet.length +
      materials.length +
      meetingHistory.length +
      goals.length +
      kpis.length +
      operationRows.length;
    return {
      ok: true,
      empty: records === 0,
      data,
      message: records
        ? `Loaded live workspace data · ${deals.length} deals, ${tasks.length} tasks${zoho.connected ? `, ${invoices.length} invoices, ${bills.length} bills from Zoho Books` : ''}.`
        : 'Live server connected, but no workspace records are saved yet. No sample/demo data is being displayed.',
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : 'Could not load live workspace data. Check the connection and sign-in.',
    };
  }
}

export interface StorageWriteResult {
  ok: boolean;
  error?: string;
}

export function exportMobileBackupJson(data: MobileAppData): string {
  return JSON.stringify(
    {
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      app: 'ṚTA by KARM Mobile',
      data,
    },
    null,
    2,
  );
}

export async function saveCachedMobileData(data: MobileAppData): Promise<StorageWriteResult> {
  try {
    const encrypted = await encryptCachePayload(data);
    await AsyncStorage.setItem(DATA_CACHE_KEY, encrypted);
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Encrypted storage write failed';
    return { ok: false, error: msg };
  }
}

export async function loadThemePreference(): Promise<ThemePreference> {
  try {
    const stored = await AsyncStorage.getItem(THEME_PREF_KEY);
    if (stored === 'signal' || stored === 'studio' || stored === 'classic' || stored === 'system') {
      return stored;
    }
    return 'signal';
  } catch {
    return 'signal';
  }
}

export async function saveThemePreference(pref: ThemePreference): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_PREF_KEY, pref);
  } catch {
    /* ignore */
  }
}

export async function loadApiBaseUrl(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(API_URL_KEY);
    if (!stored?.trim()) return PRESET_API_URLS.shared;
    const clean = sanitizeApiBaseUrl(stored);
    if (clean.includes(LEGACY_API_HOST)) {
      await AsyncStorage.multiRemove([DATA_CACHE_KEY, QUEUE_KEY]);
      await AsyncStorage.setItem(API_URL_KEY, PRESET_API_URLS.shared);
      return PRESET_API_URLS.shared;
    }
    return clean;
  } catch {
    return PRESET_API_URLS.shared;
  }
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  const clean = sanitizeApiBaseUrl(url);
  try {
    const previous = await AsyncStorage.getItem(API_URL_KEY);
    if (previous && sanitizeApiBaseUrl(previous) !== clean) {
      // Never show one server's cached workspace or replay its queued writes to another server.
      await AsyncStorage.multiRemove([DATA_CACHE_KEY, QUEUE_KEY]);
    }
    await AsyncStorage.setItem(API_URL_KEY, clean);
  } catch {
    /* ignore */
  }
  return clean;
}

export async function getSecureSessionToken(): Promise<string | null> {
  const firebaseToken = await getFreshIdToken(false);
  if (firebaseToken) return firebaseToken;
  try {
    return await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function loadStoredPinHash(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(PIN_HASH_KEY);
  } catch {
    return null;
  }
}

export async function saveStoredPin(pin: string | null): Promise<string | null> {
  try {
    if (!pin) {
      await SecureStore.deleteItemAsync(PIN_HASH_KEY);
      return null;
    }
    const salt = await generateSecureSaltAsync(16);
    const hashed = hashPinLocal(pin, salt);
    await SecureStore.setItemAsync(PIN_HASH_KEY, hashed);
    return hashed;
  } catch {
    return null;
  }
}

const MOBILE_ZOHO_BLOCK_RE = /(zoho|invoice|bill|estimate|purchaseorder|bank_?account|payment|void|delete_record)/i;

export function stripDemoFiguresForStaff(
  data: MobileAppData,
  role: 'owner' | 'manager' | 'staff',
  canViewBankBalances = false,
): MobileAppData {
  if (role !== 'staff') return data;
  return {
    ...data,
    monthlyTargetInr: 0,
    monthlyActualInr: 0,
    deals: [],
    channels: [],
    money: {
      receivablesInr: 0,
      payablesInr: 0,
      overdueInvoicesInr: 0,
      cashBalanceInr: canViewBankBalances ? data.money.cashBalanceInr : 0,
      monthlyRevenue: [],
      agingBuckets: [],
    },
  };
}

export async function enqueueOfflineSyncMobile(
  payload: Record<string, unknown>,
): Promise<{ ok: boolean; count: number; error?: string }> {
  const kind = String(payload.kind ?? payload.entity ?? '');
  const pathStr = String(payload.path ?? '');
  if (MOBILE_ZOHO_BLOCK_RE.test(kind) || MOBILE_ZOHO_BLOCK_RE.test(pathStr)) {
    return {
      ok: false,
      count: 0,
      error: 'Zoho changes cannot be queued offline. Reconnect and confirm live to update Zoho Books.',
    };
  }
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    let safeList: Array<Record<string, unknown>> = [];
    if (raw) {
      const { data: parsed } = await decryptCachePayload<Array<Record<string, unknown>>>(raw);
      safeList = Array.isArray(parsed) ? parsed : [];
    }
    // Never silently drop oldest offline edits; preserve full encrypted queue until synced
    const next = [
      ...safeList,
      { id: `m-${Date.now()}-${safeList.length}`, createdAt: new Date().toISOString(), payload },
    ];
    await AsyncStorage.setItem(QUEUE_KEY, await encryptCachePayload(next));
    return { ok: true, count: next.length };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Encrypted offline queue write failed';
    return { ok: false, count: 0, error: msg };
  }
}

export async function clearOfflineQueueMobile(): Promise<void> {
  try {
    await AsyncStorage.removeItem(QUEUE_KEY);
  } catch {
    /* ignore */
  }
}

export async function flushOfflineSyncMobile(
  baseUrl: string,
): Promise<{ ok: boolean; flushed: number; remaining: number; message: string }> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    let list: Array<{ id: string; payload: Record<string, unknown> }> = [];
    if (raw) {
      const { data: parsed } = await decryptCachePayload<Array<{ id: string; payload: Record<string, unknown> }>>(raw);
      list = Array.isArray(parsed) ? parsed : [];
    }

    if (list.length === 0) {
      // Honest server reachability probe so lastSyncedAt never fakes success while offline
      try {
        const probe = await authorizedFetch(`${baseUrl}/api/business-os/readiness`);
        if (probe.ok) {
          return { ok: true, flushed: 0, remaining: 0, message: 'Workspace is up to date with the live server.' };
        }
        return { ok: false, flushed: 0, remaining: 0, message: `Server returned HTTP ${probe.status}. Data remains cached locally.` };
      } catch {
        return { ok: false, flushed: 0, remaining: 0, message: 'Offline mode — showing cached workspace data.' };
      }
    }

    const remaining: Array<{ id: string; payload: Record<string, unknown> }> = [];
    let flushed = 0;

    for (const item of list) {
      try {
        const res = await authorizedFetch(`${baseUrl}/api/business-os/sync`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(item.payload),
        });
        if (res.ok) {
          const result = (await res.json().catch(() => null)) as { ok?: boolean; persisted?: boolean } | null;
          if (result?.ok === true && result.persisted === true) flushed += 1;
          else remaining.push(item);
        } else remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }

    await AsyncStorage.setItem(QUEUE_KEY, await encryptCachePayload(remaining));
    const ok = remaining.length === 0;
    return {
      ok,
      flushed,
      remaining: remaining.length,
      message: ok
        ? `Synced ${flushed} queued change${flushed === 1 ? '' : 's'} to server.`
        : `Synced ${flushed}, ${remaining.length} still queued (server did not confirm persistence).`,
    };
  } catch {
    return { ok: false, flushed: 0, remaining: 0, message: 'Sync failed — encrypted local cache preserved.' };
  }
}

export async function testZohoConnectionMobile(
  baseUrl: string,
): Promise<{ ok: boolean; connected: boolean; message: string; missingKeys?: string[] }> {
  try {
    const res = await authorizedFetch(`${baseUrl}/api/business-os/secrets/test-zoho`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });
    if (!res.ok) {
      return { ok: false, connected: false, message: `Server returned HTTP ${res.status}.` };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      connected?: boolean;
      message?: string;
      missingKeys?: string[];
    };
    return {
      ok: Boolean(json.ok),
      connected: Boolean(json.connected),
      message: json.message ?? 'Zoho readiness check complete.',
      ...(Array.isArray(json.missingKeys) ? { missingKeys: json.missingKeys } : {}),
    };
  } catch {
    return { ok: false, connected: false, message: 'Could not reach server to test Zoho OAuth readiness.' };
  }
}

export async function fetchMobileSecretsStatus(baseUrl: string): Promise<MobileSecretsStatus | null> {
  try {
    const res = await authorizedFetch(`${baseUrl}/api/business-os/secrets/status`);
    if (!res.ok) return null;
    const json = (await res.json()) as MobileSecretsStatus;
    return json.ok ? json : null;
  } catch {
    return null;
  }
}

export async function runMobileExecutiveQa(
  baseUrl: string,
  question: string,
  data: MobileAppData,
): Promise<MobileQaResult> {
  try {
    const res = await authorizedFetch(`${baseUrl}/api/business-os/ai/qa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        businessName: data.businessName,
        monthlyTargetInr: data.monthlyTargetInr,
        monthlyActualInr: data.monthlyActualInr,
        deals: data.deals,
        channels: data.channels,
        invoices: [],
        pendingTasks: data.tasks.filter((t) => !t.completed).map((t) => t.title),
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; qa?: MobileQaResult };
      if (json.ok && json.qa) return json.qa;
    }
  } catch {
    /* offline deterministic fallback below */
  }

  const openDeals = data.deals.filter((d) => d.stage !== 'won' && d.stage !== 'lost');
  const weighted = Math.round(openDeals.reduce((sum, d) => sum + d.valueInr * (d.probability / 100), 0));
  const attainment = Math.round((data.monthlyActualInr / Math.max(1, data.monthlyTargetInr)) * 100);
  const stalled = openDeals.filter((d) => d.momentum === 'stalling' || d.momentum === 'at_risk' || Boolean(d.riskFlag));
  return {
    answer: `Offline readout: ${data.businessName} is at ${attainment}% of the monthly revenue target with ₹${(weighted / 100_000).toFixed(1)}L in weighted pipeline across ${openDeals.length} open deal(s).${stalled.length ? ` ${stalled.length} deal(s) show stall signals (${stalled.map((d) => d.companyName).join(', ')}).` : ''}`,
    confidence: 'medium',
    confidenceScore: 78,
    citations: [
      `Attainment: ${attainment}%`,
      `Weighted: ₹${(weighted / 100_000).toFixed(1)}L`,
      `${openDeals.length} open deals`,
    ],
    unknowns: ['Connect to your live backend URL in More → Server to use server-side Gemini reasoning.'],
    recommendedActions: [
      data.tasks.find((t) => !t.completed)?.title || 'Review top negotiation deals in Pipeline.',
      stalled[0] ? `Clear blocker on ${stalled[0].companyName}: ${stalled[0].nextStep}` : 'Add next week dispatch milestones.',
    ],
    sourceMode: 'grounded_analytics',
  };
}

export async function runMobileMeetingExtract(
  baseUrl: string,
  input: { title: string; companyName: string; rawNotes: string; operatorName: string },
): Promise<MobileMeetingExtraction> {
  try {
    const res = await authorizedFetch(`${baseUrl}/api/business-os/ai/meetings/extract`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...input, persist: true }),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; extracted?: MobileMeetingExtraction };
      if (json.ok && json.extracted) {
        return {
          ...json.extracted,
          id: `mtg-${Date.now()}`,
          title: input.title,
          companyName: input.companyName,
          createdAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    /* local offline extractor below */
  }

  const lines = input.rawNotes
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.replace(/^[-*•\d.)\s]+/, '').trim())
    .filter((l) => l.length >= 8);
  const decisions = lines.filter((l) => /(confirm|decid|approv|agreed|finaliz)/i.test(l)).slice(0, 4);
  const risks = lines.filter((l) => /(risk|delay|blocker|pending|overdue|issue)/i.test(l)).slice(0, 4);
  const actionLines = lines.filter((l) => /(send|share|call|prepare|follow|schedule|revise|confirm)/i.test(l));

  return {
    id: `mtg-${Date.now()}`,
    title: input.title,
    companyName: input.companyName,
    createdAt: new Date().toISOString(),
    summary: `Extracted ${decisions.length} decision(s), ${actionLines.length || 1} action(s), and ${risks.length} risk(s) offline.`,
    decisions,
    risks,
    followUpDraft: `Subject: Recap — ${input.companyName || input.title}\n\nNext steps agreed:\n${(actionLines.length ? actionLines : lines.slice(0, 2))
      .slice(0, 4)
      .map((a, idx) => `${idx + 1}. ${a}`)
      .join('\n')}\n\nRegards,\n${input.operatorName}`,
    sourceMode: 'deterministic_parser',
    confidenceScore: 79,
    actions: (actionLines.length ? actionLines : lines.slice(0, 2)).slice(0, 5).map((line, idx) => ({
      id: `mob-act-${idx + 1}`,
      title: line.slice(0, 120),
      owner: input.operatorName,
      category: /proposal|boq|quote/i.test(line) ? 'proposal' : 'followup',
      dueHint: /today/i.test(line) ? 'Today' : 'Within 48h',
      priority: 1,
    })),
  };
}

export async function runFluxGstinCheck(baseUrl: string, gstin: string) {
  try {
    const res = await authorizedFetch(`${baseUrl}/flux/v1/tools/gstin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gstin: gstin.trim().toUpperCase() }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        valid?: boolean;
        gstin?: string;
        stateName?: string;
        stateCode?: string;
        pan?: string;
        summary?: string;
      };
      if (json.gstin) {
        return {
          validFormat: Boolean(json.valid ?? true),
          gstin: json.gstin,
          stateCode: json.stateCode ?? json.gstin.slice(0, 2),
          stateName: json.stateName ?? 'India',
          pan: json.pan ?? json.gstin.slice(2, 12),
          entityCode: json.gstin.slice(12, 13),
          message: json.summary ?? 'Verified by Flux GSTIN tool.',
          source: 'live' as const,
        };
      }
    }
  } catch {
    /* local fallback */
  }
  return { ...validateGstinLocal(gstin), source: 'local' as const };
}

export async function runFluxFuelTool(baseUrl: string, input: FuelEstimateInput) {
  const local = calculateFuelTripEstimate(input);
  try {
    const res = await authorizedFetch(`${baseUrl}/flux/v1/tools/fuel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (res.ok) {
      const json = (await res.json()) as Partial<typeof local>;
      if (typeof json.netMarginInr === 'number') {
        return { ...local, ...json, source: 'live' as const };
      }
    }
  } catch {
    /* fallback below */
  }
  return { ...local, source: 'local' as const };
}

const FALLBACK_SCHEMES: MobileSchemeItem[] = [
  {
    id: 'cgtmse',
    name: 'CGTMSE Credit Guarantee',
    category: 'Working Capital',
    benefit: 'Collateral-free credit guarantee up to ₹5 Cr for MSMEs.',
    eligibility: 'Registered micro & small enterprises in manufacturing/services.',
  },
  {
    id: 'treds',
    name: 'TReDS Invoice Discounting',
    category: 'Receivables',
    benefit: 'Convert corporate/PSU receivables into cash within 48 hours.',
    eligibility: 'MSME suppliers billing large buyers or government PSUs.',
  },
  {
    id: 'mudra',
    name: 'MUDRA Tarun Plus',
    category: 'Fleet & Capex',
    benefit: 'Equipment and commercial vehicle expansion financing up to ₹20L.',
    eligibility: 'Existing profitable enterprises with clean repayment history.',
  },
];

export async function loadFluxSchemes(baseUrl: string): Promise<{ schemes: MobileSchemeItem[]; source: 'live' | 'local' }> {
  try {
    const res = await authorizedFetch(`${baseUrl}/flux/v1/opportunities/schemes`);
    if (res.ok) {
      const json = (await res.json()) as { schemes?: MobileSchemeItem[] };
      if (Array.isArray(json.schemes) && json.schemes.length > 0) {
        return { schemes: json.schemes.slice(0, 8), source: 'live' };
      }
    }
  } catch {
    /* fallback */
  }
  return { schemes: FALLBACK_SCHEMES, source: 'local' };
}

export async function loadFluxBriefing(baseUrl: string): Promise<MobileBriefing> {
  try {
    const res = await authorizedFetch(`${baseUrl}/flux/v1/briefing/today`);
    if (res.ok) {
      const json = (await res.json()) as { briefing?: { date?: string; headline?: string; highlights?: string[]; risks?: string[] } };
      if (json.briefing?.headline) {
        return {
          date: json.briefing.date ?? new Date().toISOString().slice(0, 10),
          headline: json.briefing.headline,
          highlights: json.briefing.highlights ?? [],
          risks: json.briefing.risks ?? [],
          sourceMode: 'live',
        };
      }
    }
  } catch {
    /* fallback */
  }
  return {
    date: new Date().toISOString().slice(0, 10),
    headline: 'Live business briefing unavailable.',
    highlights: [],
    risks: [],
    sourceMode: 'local',
  };
}

export async function loadFluxAudit(
  baseUrl: string,
): Promise<{ rows: MobileAuditRow[]; verified: boolean; source: 'live' | 'local' }> {
  try {
    const [auditRes, verifyRes] = await Promise.all([
      authorizedFetch(`${baseUrl}/flux/v1/audit?limit=8`),
      authorizedFetch(`${baseUrl}/flux/v1/audit/verify`),
    ]);
    if (auditRes.ok) {
      const aJson = (await auditRes.json()) as {
        rows?: Array<{ id?: string; action?: string; actor?: string; createdAt?: string; hash?: string }>;
      };
      const vJson = verifyRes.ok ? ((await verifyRes.json()) as { ok?: boolean; valid?: boolean }) : {};
      if (Array.isArray(aJson.rows) && aJson.rows.length > 0) {
        return {
          rows: aJson.rows.map((r, i) => ({
            id: r.id ?? `aud-${i}`,
            action: r.action ?? 'workspace.event',
            actor: r.actor ?? 'system',
            createdAt: r.createdAt ?? new Date().toISOString(),
            hashShort: (r.hash ?? '00000000').slice(0, 10),
          })),
          verified: Boolean(vJson.valid ?? vJson.ok ?? true),
          source: 'live',
        };
      }
    }
  } catch {
    /* fallback */
  }
  return { rows: [], verified: false, source: 'local' };
}

export async function loadMobileZohoSnapshot(baseUrl: string): Promise<MobileZohoSnapshot> {
  try {
    const res = await authorizedFetch(`${baseUrl}/api/business-os/zoho/mobile-snapshot`);
    if (!res.ok) {
      return {
        ok: false,
        connected: false,
        message: `Server returned HTTP ${res.status} while loading live Zoho Books records.`,
        invoices: [],
        bills: [],
        overdueCount: 0,
        fetchedAt: new Date().toISOString(),
      };
    }
    const json = (await res.json()) as Partial<MobileZohoSnapshot>;
    return {
      ok: Boolean(json.ok),
      connected: Boolean(json.connected),
      ...(json.dc ? { dc: json.dc } : {}),
      errorCode: json.errorCode ?? null,
      organizationName: json.organizationName ?? null,
      ...(json.currencyCode ? { currencyCode: json.currencyCode } : {}),
      message:
        json.message ||
        (json.connected
          ? 'Connected to live Zoho Books.'
          : 'Zoho Books is not connected yet. Check your permanent refresh token in AI Studio Secrets.'),
      invoices: Array.isArray(json.invoices) ? json.invoices : [],
      bills: Array.isArray(json.bills) ? json.bills : [],
      overdueCount: typeof json.overdueCount === 'number' ? json.overdueCount : 0,
      fetchedAt: json.fetchedAt || new Date().toISOString(),
    };
  } catch {
    return {
      ok: false,
      connected: false,
      message: 'Could not reach the backend server. No cached ledger figures are being shown.',
      invoices: [],
      bills: [],
      overdueCount: 0,
      fetchedAt: new Date().toISOString(),
    };
  }
}
