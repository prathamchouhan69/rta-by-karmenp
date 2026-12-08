import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

export type MobileDealStage = 'discovery' | 'qualified' | 'proposal' | 'negotiation' | 'won' | 'lost';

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

export interface MobileAppData {
  businessName: string;
  operatorName: string;
  monthlyTargetInr: number;
  monthlyActualInr: number;
  deals: MobileDeal[];
  tasks: MobileTask[];
  channels: Array<{ channel: string; sent: number; replies: number; meetings: number }>;
  queuedSyncCount: number;
  lastSyncedAt: string | null;
}

const DATA_CACHE_KEY = 'karm_mobile_data_v1';
const QUEUE_KEY = 'karm_mobile_sync_queue_v1';
const API_URL_KEY = 'karm_mobile_api_url_v1';
const AUTH_TOKEN_KEY = 'karm_mobile_auth_token';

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
  queuedSyncCount: 0,
  lastSyncedAt: null,
};

export async function loadCachedMobileData(): Promise<MobileAppData> {
  try {
    const raw = await AsyncStorage.getItem(DATA_CACHE_KEY);
    if (!raw) return DEFAULT_MOBILE_DATA;
    const parsed = JSON.parse(raw) as Partial<MobileAppData>;
    return { ...DEFAULT_MOBILE_DATA, ...parsed };
  } catch {
    return DEFAULT_MOBILE_DATA;
  }
}

export async function saveCachedMobileData(data: MobileAppData): Promise<void> {
  try {
    await AsyncStorage.setItem(DATA_CACHE_KEY, JSON.stringify(data));
  } catch {
    /* ignore storage errors */
  }
}

export async function loadApiBaseUrl(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(API_URL_KEY);
    return stored?.trim() || 'http://localhost:3000';
  } catch {
    return 'http://localhost:3000';
  }
}

export async function saveApiBaseUrl(url: string): Promise<void> {
  try {
    await AsyncStorage.setItem(API_URL_KEY, url.trim().replace(/\/+$/, ''));
  } catch {
    /* ignore */
  }
}

export async function getSecureSessionToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function setSecureSessionToken(token: string | null): Promise<void> {
  try {
    if (!token) await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
    else await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
}

export async function enqueueOfflineSyncMobile(payload: Record<string, unknown>): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    const list: Array<Record<string, unknown>> = raw ? JSON.parse(raw) : [];
    const next = [...list, { id: `m-${Date.now()}`, createdAt: new Date().toISOString(), payload }].slice(-40);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(next));
    return next.length;
  } catch {
    return 0;
  }
}

export async function flushOfflineSyncMobile(baseUrl: string): Promise<{ flushed: number; remaining: number }> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    const list: Array<{ id: string; payload: Record<string, unknown> }> = raw ? JSON.parse(raw) : [];
    if (list.length === 0) return { flushed: 0, remaining: 0 };

    const token = await getSecureSessionToken();
    const remaining: Array<{ id: string; payload: Record<string, unknown> }> = [];
    let flushed = 0;

    for (const item of list) {
      try {
        const res = await fetch(`${baseUrl}/api/business-os/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(item.payload),
        });
        if (res.ok) flushed += 1;
        else remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }

    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(remaining));
    return { flushed, remaining: remaining.length };
  } catch {
    return { flushed: 0, remaining: 0 };
  }
}

export async function runMobileExecutiveQa(
  baseUrl: string,
  question: string,
  data: MobileAppData,
): Promise<MobileQaResult> {
  try {
    const token = await getSecureSessionToken();
    const res = await fetch(`${baseUrl}/api/business-os/ai/qa`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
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
  return {
    answer: `Offline grounded readout: ${data.businessName} is at ${attainment}% of monthly revenue target with ₹${(weighted / 100_000).toFixed(1)}L in weighted pipeline across ${openDeals.length} open deals.`,
    confidence: 'medium',
    confidenceScore: 78,
    citations: [
      `Monthly Attainment: ${attainment}%`,
      `Weighted Pipeline: ₹${(weighted / 100_000).toFixed(1)}L`,
      `${openDeals.length} open deals`,
    ],
    unknowns: ['Connect to the live API URL in More → Server Settings for real-time Gemini 4 reasoning.'],
    recommendedActions: [
      data.tasks.find((t) => !t.completed)?.title || 'Review top negotiation deals in Pipeline tab.',
    ],
    sourceMode: 'grounded_analytics',
  };
}

export async function runMobileMeetingExtract(
  baseUrl: string,
  input: { title: string; companyName: string; rawNotes: string; operatorName: string },
): Promise<MobileMeetingExtraction> {
  try {
    const token = await getSecureSessionToken();
    const res = await fetch(`${baseUrl}/api/business-os/ai/meetings/extract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ ...input, persist: true }),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; extracted?: MobileMeetingExtraction };
      if (json.ok && json.extracted) return json.extracted;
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
    summary: `Extracted ${decisions.length} decision(s), ${actionLines.length || 1} action(s), and ${risks.length} risk(s) offline.`,
    decisions,
    risks,
    followUpDraft: `Subject: Recap — ${input.companyName || input.title}\n\nNext steps agreed:\n${(actionLines.length ? actionLines : lines.slice(0, 2))
      .slice(0, 4)
      .map((a, idx) => `${idx + 1}. ${a}`)
      .join('\n')}`,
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
