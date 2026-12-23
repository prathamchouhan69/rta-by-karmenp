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
  cashBalanceInr: number;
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
  typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL
    ? process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, '')
    : '';

export const PRESET_API_URLS = {
  shared: CONFIGURED_MOBILE_API_URL,
  dev: CONFIGURED_MOBILE_API_URL,
  lan: 'http://192.168.1.10:3000',
} as const;

const LEGACY_API_HOST = 'crjfkasmrffqcnjb4jpryw-589181018738';

const DATA_CACHE_KEY = 'karm_mobile_data_v2';
const QUEUE_KEY = 'karm_mobile_sync_queue_v2';
const API_URL_KEY = 'karm_mobile_api_url_v2';
const THEME_PREF_KEY = 'karm_mobile_theme_pref_v2';
const AUTH_TOKEN_KEY = 'karm_mobile_auth_token';
const PIN_HASH_KEY = 'karm_mobile_pin_hash_v1';

export const DEFAULT_MOBILE_DATA: MobileAppData = {
  businessName: 'Karm Enterprises',
  operatorName: 'Karmen',
  monthlyTargetInr: 12_500_000,
  monthlyActualInr: 8_400_000,
  deals: [
    {
      id: 'deal-dbl-p4',
      companyName: 'Dilip Buildcon Ltd',
      title: 'Bhopal Ring Road Package 4 TMT & Precast Supply',
      stage: 'negotiation',
      valueInr: 4_800_000,
      probability: 75,
      momentum: 'accelerating',
      nextStep: 'Finalize GST-inclusive landed rate contract by Friday',
    },
    {
      id: 'deal-apex-infra',
      companyName: 'Apex Infra Projects',
      title: 'Indore Corridor Structural Steel Lot B',
      stage: 'proposal',
      valueInr: 3_200_000,
      probability: 55,
      momentum: 'stalling',
      nextStep: 'Confirm retention clearance before releasing lot B dispatch',
      riskFlag: 'Overdue accounts desk sign-off',
    },
    {
      id: 'deal-bansal-epc',
      companyName: 'Bansal Construction Works',
      title: 'Submersible Pumps & Site Dewatering Fleet',
      stage: 'qualified',
      valueInr: 1_950_000,
      probability: 40,
      momentum: 'steady',
      nextStep: 'Share Kirloskar 5HP spec sheet & warranty terms',
    },
    {
      id: 'deal-mp-smart',
      companyName: 'MP Urban Infra Corp',
      title: 'Smart Drainage Grating Supply — Zone 3',
      stage: 'won',
      valueInr: 2_600_000,
      probability: 100,
      momentum: 'accelerating',
      nextStep: 'Dispatch batch 2 with quality certificates',
    },
  ],
  tasks: [
    {
      id: 'task-1',
      title: 'Share revised landed BOQ with Dilip Buildcon procurement',
      category: 'proposal',
      dueHint: 'Today 5 PM',
      completed: false,
    },
    {
      id: 'task-2',
      title: 'Follow up with Apex Infra accounts on overdue invoice',
      category: 'followup',
      dueHint: 'Tomorrow 10 AM',
      completed: false,
    },
    {
      id: 'task-3',
      title: 'Verify GST e-way bills for Bhopal Ring Road dispatch',
      category: 'decision',
      dueHint: 'Completed',
      completed: true,
    },
  ],
  channels: [
    { channel: 'Email', sent: 42, replies: 11, meetings: 5 },
    { channel: 'Phone', sent: 28, replies: 14, meetings: 7 },
    { channel: 'LinkedIn', sent: 30, replies: 6, meetings: 2 },
    { channel: 'Referral', sent: 12, replies: 8, meetings: 5 },
  ],
  money: {
    receivablesInr: 4_620_000,
    payablesInr: 1_890_000,
    overdueInvoicesInr: 1_140_000,
    cashBalanceInr: 6_380_000,
    monthlyRevenue: [
      { label: 'Jul', valueInr: 6_200_000 },
      { label: 'Aug', valueInr: 7_150_000 },
      { label: 'Sep', valueInr: 6_840_000 },
      { label: 'Oct', valueInr: 7_920_000 },
      { label: 'Nov', valueInr: 8_400_000 },
      { label: 'Dec', valueInr: 9_100_000 },
    ],
    agingBuckets: [
      { label: 'Current', valueInr: 2_380_000, tone: 'emerald' },
      { label: '1–30d', valueInr: 1_100_000, tone: 'cyan' },
      { label: '31–60d', valueInr: 690_000, tone: 'amber' },
      { label: '60d+', valueInr: 450_000, tone: 'rose' },
    ],
  },
  operations: {
    clients: [
      { id: 'c1', name: 'Dilip Buildcon Ltd', city: 'Bhopal', outstandingInr: 1_840_000 },
      { id: 'c2', name: 'Apex Infra Projects', city: 'Indore', outstandingInr: 1_420_000 },
      { id: 'c3', name: 'Bansal Construction Works', city: 'Bhopal', outstandingInr: 860_000 },
    ],
    vendors: [
      { id: 'v1', name: 'Shreeji Steel Rolling Mills', category: 'TMT & Structurals', payableInr: 920_000 },
      { id: 'v2', name: 'Narmada Aggregates LLP', category: 'Stone & Sand', payableInr: 510_000 },
      { id: 'v3', name: 'Kirloskar Authorized Depot', category: 'Site Pumps', payableInr: 460_000 },
    ],
    fleet: [
      { id: 'f1', unit: 'MP-04-GA-4120 · Tipper 12T', route: 'Bhopal → Ring Rd P4', status: 'On route' },
      { id: 'f2', unit: 'MP-04-GB-7891 · Flatbed 20T', route: 'Indore Depot', status: 'Loading' },
      { id: 'f3', unit: 'MP-04-GC-1044 · Tanker', route: 'Yard Bay 2', status: 'Standby' },
    ],
    materials: [
      { id: 'm1', name: 'Fe500D TMT Steel (12mm)', hsn: '7214', stockLabel: '48 MT available' },
      { id: 'm2', name: 'OPC 53 Grade Cement', hsn: '2523', stockLabel: '620 bags' },
      { id: 'm3', name: 'Precast Drainage Kerb', hsn: '6810', stockLabel: '310 units' },
    ],
  },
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
        if (res.ok) flushed += 1;
        else remaining.push(item);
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
        : `Synced ${flushed}, ${remaining.length} still queued (server unreachable).`,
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

export async function loadFluxBriefing(baseUrl: string, data: MobileAppData): Promise<MobileBriefing> {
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
  const openTasks = data.tasks.filter((t) => !t.completed).length;
  const stalled = data.deals.filter((d) => d.momentum === 'stalling' || Boolean(d.riskFlag));
  return {
    date: new Date().toISOString().slice(0, 10),
    headline: `${data.businessName}: ₹${(data.monthlyActualInr / 100_000).toFixed(1)}L booked vs ₹${(data.monthlyTargetInr / 100_000).toFixed(1)}L target.`,
    highlights: [
      `${openTasks} open action item(s) waiting in Today’s Plan.`,
      `Cash balance standing at ₹${(data.money.cashBalanceInr / 100_000).toFixed(1)}L; receivables ₹${(data.money.receivablesInr / 100_000).toFixed(1)}L.`,
    ],
    risks: stalled.length
      ? stalled.map((d) => `${d.companyName}: ${d.riskFlag || `stalling in ${d.stage}`}`)
      : ['No critical deal stall alerts right now.'],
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
  return {
    rows: [
      { id: 'local-1', action: 'pipeline.stage_checked', actor: 'Karmen', createdAt: new Date().toISOString(), hashShort: 'cached-01' },
      { id: 'local-2', action: 'mobile.theme_synced', actor: 'iPhone 16 Pro', createdAt: new Date().toISOString(), hashShort: 'cached-02' },
    ],
    verified: true,
    source: 'local',
  };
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
      message: 'Could not reach the backend server. Showing cached ledger summary below.',
      invoices: [],
      bills: [],
      overdueCount: 0,
      fetchedAt: new Date().toISOString(),
    };
  }
}
