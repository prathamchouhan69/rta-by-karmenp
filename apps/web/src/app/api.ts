import type {
  DocumentAuditEntry,
  DocumentNumberSeries,
  DocumentTemplateJson,
  KarmCompanySettings,
  KarmDocument,
  TermsPreset,
} from '@karm/shared';
import type {
  BankLine,
  LedgerBill,
  LedgerInvoice,
  InvoiceStatus,
  RiskLevel,
} from './types';
import type {
  DocumentCategory,
  EnquiryStatus,
  SourcingAlert,
  SourcingDoc,
  SourcingEnquiry,
  SourcingOverview,
  SourcingRfqBundle,
  SourcingSearchResult,
  SourcingSupplier,
  SupplierScorecardMetrics,
} from '../lib/sourcing-helpers';

const API_BASE = '/api/v1';
let sessionToken: string | null = null;

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export interface LoginResult {
  access_token: string;
  token_type: string;
  expires_in: number;
  message?: string;
}

export interface Organization {
  name: string;
  mode: string;
}

export interface RawInvoice {
  invoice_id?: string;
  invoice_number?: string;
  customer_id?: string;
  customer_name?: string;
  status?: string;
  date?: string;
  due_date?: string;
  total?: string;
  balance?: string;
  sub_total?: string;
  tax_total?: string;
  currency_symbol?: string;
  reference_number?: string;
  place_of_supply?: string;
  gst_treatment?: string;
  line_items?: Array<{
    item_id?: string;
    name?: string;
    quantity?: string;
    rate?: string;
    hsn_or_sac?: string;
    unit?: string;
  }>;
  notes?: string;
}

export interface RawContact {
  contact_id?: string;
  contact_name?: string;
  contact_type?: string;
  company_name?: string;
  email?: string;
  phone?: string;
  gstin?: string;
  outstanding?: string;
  outstanding_formatted?: string;
  billing_address?: { city?: string };
}

export interface RawItem {
  item_id?: string;
  name?: string;
  hsn_or_sac?: string;
  rate?: string;
  rate_formatted?: string;
  stock_on_hand?: string;
  unit?: string;
}

export interface RawBill {
  bill_id?: string;
  bill_number?: string;
  vendor_id?: string;
  vendor_name?: string;
  status?: string;
  date?: string;
  due_date?: string;
  total?: string;
  balance?: string;
  category?: string;
}

export interface RawCustomerPayment {
  payment_id?: string;
  payment_number?: string;
  date?: string;
  amount?: string;
  customer_name?: string;
  account_name?: string;
  invoice_numbers?: string;
  reference_number?: string;
  payment_mode?: string;
}

export interface RawVendorPayment {
  payment_id?: string;
  payment_number?: string;
  date?: string;
  amount?: string;
  vendor_name?: string;
  account_name?: string;
  bill_numbers?: string;
  reference_number?: string;
  payment_mode?: string;
}

export interface RawBankTransaction {
  transaction_id?: string;
  date?: string;
  amount?: string;
  transaction_type?: string;
  transaction_type_formatted?: string;
  status?: string;
  account_name?: string;
  payee?: string;
  reference_number?: string;
  description?: string;
  debit_or_credit?: string;
  reconcile_status?: string;
  offset_account_name?: string;
  customer_name?: string;
  vendor_name?: string;
}

export interface LiveSummaryLine {
  name: string;
  total: string;
}

export interface LiveSummary {
  mode: string;
  available: boolean;
  message?: string;
  asOf: string;
  period: {
    from: string;
    to: string;
    asOf: string;
    fy: string;
  };
  cash: { value: string; cash: string; bank: string; source: string } | null;
  receivables: { value: string; source: string } | null;
  payables: { value: string; source: string };
  billings: { value: string; label: string; source: string } | null;
  netProfit: { value: string; source: string } | null;
  gst: { net: string; label: string; lines: LiveSummaryLine[]; source: string } | null;
  bankAccounts: Array<{
    id: string;
    name: string;
    number: string;
    type: string;
    currency: string;
    balance: string;
  }>;
  reports: {
    profitAndLoss: LiveSummaryLine[];
    balanceSheet: LiveSummaryLine[];
    cashflow: {
      beginning: string | null;
      netChange: string | null;
      ending: string | null;
    };
  };
  warnings: string[];
  fetchedAt: string;
}

export interface RawTask {
  task_id?: string;
  title?: string;
  status?: string;
  owner?: string;
  due_date?: string;
  project?: string;
  priority?: string;
  created_at?: string;
}

export interface RawGoal {
  goal_id?: string;
  title?: string;
  metric?: string;
  target?: string;
  current?: string;
  deadline?: string;
  status?: string;
  owner?: string;
}

export interface FluxAnswer {
  answer: string;
  confidence?: 'high' | 'medium' | 'low';
  dataSources?: Array<{ name: string; source: string }>;
  limitations?: string[];
  recommendedActions?: string[];
  evidence?: Array<{ title?: string; label?: string; detail?: string; source?: string }>;
  health?: { score?: number; riskLevel?: string; summary?: string; nextBestAction?: string };
  engine?: { name?: string; reason?: string };
  source?: string;
  modelConfigured?: boolean;
  sourcing?: Record<string, unknown>;
}

export interface FluxBriefing {
  generatedAt?: string;
  mode?: string;
  counts?: {
    invoices?: number;
    overdueInvoices?: number;
    goals?: number;
    openTasks?: number;
  };
  attention?: Array<{
    kind?: string;
    title?: string;
    detail?: string;
    severity?: string;
    source?: string;
    action?: string;
    recordId?: string;
  }>;
  health?: { score?: number; riskLevel?: string; summary?: string; nextBestAction?: string };
  sources?: Array<{ name?: string; records?: number; scope?: string }>;
}

export interface FluxStatus {
  gateway?: { uptimeSec?: number; requests?: number; errors?: number; avgLatencyMs?: number };
  flux?: { status?: string; auditChain?: { verified?: boolean }; models?: number };
  model?: { configured?: boolean; providers?: string[] };
}

export interface FluxCatalogResponse {
  service: string;
  advisorsCount: number;
  advisors: Array<{ id: string; title: string; scope: string }>;
  toolGroups: string[];
  guardrails: string[];
}

export interface FluxBoardEstimateResponse {
  advisors: string[];
  estimatedCalls: number;
  policy?: Record<string, unknown>;
}

export interface FluxRawBoardAdvisorRow {
  id: string;
  title: string;
  icon?: string;
  color?: string;
  ok: boolean;
  error?: string;
  advice?: {
    priority?: 'High' | 'Medium' | 'Low';
    confidence?: 'High' | 'Medium' | 'Low';
    keyObservation?: string;
    opportunityOrRisk?: string;
    recommendedAction?: string;
    expectedImpact?: string;
    missingDataOrAssumptions?: string;
    disclaimer?: string;
  };
  unsupportedNumbers?: string[];
  model?: string;
  latencyMs?: number;
}

export interface FluxRawBoardMeeting {
  question: string;
  advisors: FluxRawBoardAdvisorRow[];
  synthesis: {
    conflicts?: string[];
    tradeoffs?: string[];
    dissent?: string[];
    rankedActions?: Array<{
      action: string;
      priority: 'High' | 'Medium' | 'Low';
      advisors: string[];
    }>;
    model?: string;
    error?: string;
    timestamp?: string;
  } | null;
  failed: string[];
  callsUsed: number;
  budget?: string;
  timestamp: string;
}

export interface FluxBoardMinutesResponse {
  minutes: {
    date: string;
    attendees: Array<{ id: string; title: string; icon?: string }>;
    agenda: Array<{ topic: string }>;
    decisions: Array<{ action: string; priority: string; advisors: string[] }>;
    actionItems: Array<{ id: string; action: string; priority: string; owner: string; dueDate: string | null; status: string }>;
    conflicts: string[];
    tradeoffs: string[];
    dissent: string[];
  };
}

export interface FluxGstinResponse {
  gstin: string;
  valid: boolean;
  reasons: string[];
  state: string;
  stateName: string | null;
  pan: string;
  checksumOk: boolean;
  note: string;
}

export interface FluxFuelResponse {
  ok: boolean;
  error?: string;
  estimate?: boolean;
  litresPerTrip?: number;
  fuelCost?: number;
  fuelPlusOther?: number;
  fuelPerMt?: number;
  breakEvenFreightPerMt?: number;
  fuelPerMtKm?: number;
  variance?: { litres: number; pct: number; flagged: boolean; alertPct: number };
}

export interface FluxSchemesResponse {
  ok: boolean;
  count: number;
  lastReviewed: string;
  live: boolean;
  sourceType: string;
  schemes: Array<{
    id: string;
    title: string;
    author?: string;
    year?: string | number;
    officialUrl: string | null;
    source?: string;
    whatItIs?: string | null;
    confidence?: string;
  }>;
  verifyNote?: string;
  disclaimer?: string;
}

export interface FluxDailyBriefingSection {
  id: string;
  title: string;
  status: string;
  items: Array<{ text: string; evidence?: string; daysOverdue?: number; bucket?: string; tone?: string }>;
  reason?: string;
  insight?: string;
  confidence?: string;
}

export interface FluxDailyBriefingResponse {
  date: string;
  generatedAt: string;
  headline: string;
  sections: FluxDailyBriefingSection[];
  unverified: string[];
  status: string;
  metrics?: {
    overdueCount: number;
    overdueTotal: number;
    overdueBillsCount: number;
    upcomingBillsCount: number;
    verifiedSections: number;
    partialSections: number;
    unverifiedSections: number;
  };
}

export interface FluxAuditRow {
  seq: number;
  ts: string;
  actor: string;
  action: string;
  data?: Record<string, unknown>;
  prev: string;
  mac: string;
}

export interface FluxAuditVerifyResponse {
  ok: boolean;
  count: number;
  brokenAt?: number;
  reason?: string;
}

export function readToken(): string | null {
  return sessionToken;
}

export function writeToken(token: string | null): void {
  sessionToken = token;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = readToken();
  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
  if (token) headers.set('authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers,
      credentials: 'include',
      signal: init.signal ?? AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : 'The workspace API is unreachable.',
      0,
      'NETWORK_ERROR',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const envelope = payload as {
    ok?: boolean;
    data?: T;
    error?: string | { code?: string; message?: string };
  } | null;
  if (!response.ok || envelope?.ok === false) {
    const errObj = typeof envelope?.error === 'object' && envelope.error !== null ? envelope.error : undefined;
    const message =
      (typeof envelope?.error === 'string' ? envelope.error : errObj?.message) ??
      `Request failed (${response.status})`;
    throw new ApiError(message, response.status, errObj?.code ?? 'API_ERROR');
  }

  return (envelope?.data ?? (payload as T)) as T;
}

export const api = {
  readToken,
  writeToken,

  async login(setupCode: string): Promise<LoginResult> {
    const result = await request<LoginResult>('/auth/session', {
      method: 'POST',
      body: JSON.stringify({ setup_code: setupCode }),
    });
    if (result.access_token) writeToken(result.access_token);
    return result;
  },

  async bridgeGoogleSession(firebaseIdToken: string): Promise<LoginResult> {
    const response = await fetch('/api/business-os/auth/google-session', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${firebaseIdToken}`,
      },
      credentials: 'include',
      signal: AbortSignal.timeout(15000),
    });
    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      data?: LoginResult;
      error?: { message?: string };
    } | null;
    if (!response.ok || payload?.ok === false || !payload?.data) {
      throw new ApiError(
        payload?.error?.message || `Google live-session bridge failed (${response.status})`,
        response.status,
      );
    }
    if (payload.data.access_token) writeToken(payload.data.access_token);
    return payload.data;
  },

  async writePreview(operation: string, body: Record<string, unknown>, idempotencyKey: string): Promise<{
    operation: string;
    expiresAt: string;
    approvalToken: string | null;
    requiresExplicitApproval: boolean;
    mode: string;
  }> {
    return request('/write-previews', {
      method: 'POST',
      body: JSON.stringify({ operation, request: body, idempotencyKey }),
    });
  },

  async createZohoRecord<T = Record<string, unknown>>(
    entity: 'invoices' | 'bills' | 'contacts' | 'items' | 'estimates' | 'purchaseorders',
    body: Record<string, unknown>,
  ): Promise<{ mode: string; data: T }> {
    const key = `karm-${entity}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview(`create:${entity}`, body, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    const data = await request<T>(`/${entity}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    return { mode: preview.mode, data };
  },

  async updateZohoRecord<T = Record<string, unknown>>(
    entity: 'invoices' | 'bills' | 'contacts' | 'items' | 'estimates' | 'purchaseorders',
    id: string,
    body: Record<string, unknown>,
  ): Promise<{ mode: string; data: T }> {
    const key = `karm-${entity}-upd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview(`update:${entity}:${id}`, body, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    const data = await request<T>(`/${entity}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(body),
    });
    return { mode: preview.mode, data };
  },

  async setInvoiceStatus(
    id: string,
    status: 'sent' | 'void' | 'draft' | 'open',
  ): Promise<{ mode: string; data: Record<string, unknown> }> {
    const key = `karm-inv-status-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview(`status:invoices:${id}:${status}`, {}, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    else if (status === 'void') headers['X-Confirm-Action'] = `void-invoice:${id}`;
    const data = await request<Record<string, unknown>>(`/invoices/${encodeURIComponent(id)}/status/${status}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    return { mode: preview.mode, data };
  },

  async emailInvoice(
    id: string,
    payload: { to_mail_ids: string[]; subject?: string; body?: string },
  ): Promise<Record<string, unknown>> {
    const key = `karm-inv-mail-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview(`email:invoices:${id}`, payload, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    return request<Record<string, unknown>>(`/invoices/${encodeURIComponent(id)}/email`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
  },

  async recordCustomerPayment(payload: {
    customer_id: string;
    payment_mode: string;
    amount: string;
    date: string;
    reference_number?: string;
    description?: string;
    invoices: Array<{ invoice_id: string; amount_applied: string }>;
  }): Promise<{ mode: string; data: Record<string, unknown> }> {
    const key = `karm-cpay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview('create:customerpayments', payload, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    const data = await request<Record<string, unknown>>('/customerpayments', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return { mode: preview.mode, data };
  },

  async recordVendorPayment(payload: {
    vendor_id: string;
    payment_mode: string;
    amount: string;
    date: string;
    reference_number?: string;
    description?: string;
    bills: Array<{ bill_id: string; amount_applied: string }>;
  }): Promise<{ mode: string; data: Record<string, unknown> }> {
    const key = `karm-vpay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const preview = await api.writePreview('create:vendorpayments', payload, key);
    const headers: Record<string, string> = { 'Idempotency-Key': key };
    if (preview.approvalToken) headers['X-Confirm-Action'] = preview.approvalToken;
    const data = await request<Record<string, unknown>>('/vendorpayments', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return { mode: preview.mode, data };
  },

  async cloneZohoRecord(
    entity: 'invoices' | 'bills' | 'estimates' | 'purchaseorders',
    id: string,
  ): Promise<Record<string, unknown>> {
    const key = `karm-clone-${entity}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return request<Record<string, unknown>>(`/${entity}/${encodeURIComponent(id)}/clone`, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: JSON.stringify({}),
    });
  },

  async convertEstimateToInvoice(id: string): Promise<Record<string, unknown>> {
    const key = `karm-conv-est-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return request<Record<string, unknown>>(`/estimates/${encodeURIComponent(id)}/convert-to-invoice`, {
      method: 'POST',
      headers: { 'Idempotency-Key': key },
      body: JSON.stringify({}),
    });
  },

  contactsByType(type: 'customer' | 'vendor'): Promise<RawContact[]> {
    return request<RawContact[]>(`/contacts?contact_type=${encodeURIComponent(type)}&per_page=100`);
  },

  estimates(): Promise<Array<Record<string, unknown>>> {
    return request<Array<Record<string, unknown>>>('/estimates?per_page=100');
  },

  async logout(): Promise<void> {
    try {
      await request<unknown>('/auth/signout', { method: 'POST' });
    } catch {
      /* the local token is cleared regardless */
    } finally {
      writeToken(null);
    }
  },

  organization(): Promise<Organization> {
    return request<Organization>('/organization');
  },

  health(): Promise<{ mode: string; service: string; authenticated: boolean; zohoConfigured: boolean }> {
    return request('/health');
  },

  session(): Promise<{ authenticated: boolean; authRequired: boolean }> {
    return request('/auth/session');
  },

  invoices(): Promise<RawInvoice[]> {
    return request<RawInvoice[]>('/invoices?per_page=200');
  },

  contacts(): Promise<RawContact[]> {
    return request<RawContact[]>('/contacts?per_page=200');
  },

  items(): Promise<RawItem[]> {
    return request<RawItem[]>('/items?per_page=200');
  },

  bills(): Promise<RawBill[]> {
    return request<RawBill[]>('/bills?per_page=200');
  },

  summary(): Promise<LiveSummary> {
    return request<LiveSummary>('/zoho-summary');
  },

  customerPayments(): Promise<RawCustomerPayment[]> {
    return request<RawCustomerPayment[]>('/customerpayments?per_page=200');
  },

  vendorPayments(): Promise<RawVendorPayment[]> {
    return request<RawVendorPayment[]>('/vendorpayments?per_page=200');
  },

  bankTransactions(): Promise<RawBankTransaction[]> {
    return request<RawBankTransaction[]>('/banktransactions?per_page=200');
  },

  tasks(): Promise<RawTask[]> {
    return request<RawTask[]>('/tasks');
  },

  goals(): Promise<RawGoal[]> {
    return request<RawGoal[]>('/goals');
  },

  briefing(): Promise<FluxBriefing> {
    return request<FluxBriefing>('/flux/briefing');
  },

  fluxStatus(): Promise<FluxStatus> {
    return request<FluxStatus>('/flux/status');
  },

  fluxCatalog(): Promise<FluxCatalogResponse> {
    return request<FluxCatalogResponse>('/flux/v1/catalog');
  },

  fluxBoardEstimate(advisors: string[]): Promise<FluxBoardEstimateResponse> {
    return request<FluxBoardEstimateResponse>('/flux/v1/board/estimate', {
      method: 'POST',
      body: JSON.stringify({ advisors }),
    });
  },

  fluxBoardRun(payload: {
    question: string;
    advisors: string[];
    evidence?: string;
    confirmedCalls?: number | null;
  }): Promise<FluxRawBoardMeeting> {
    return request<FluxRawBoardMeeting>('/flux/v1/board/run', {
      method: 'POST',
      signal: AbortSignal.timeout(90000),
      body: JSON.stringify(payload),
    });
  },

  fluxBoardTasks(meeting: FluxRawBoardMeeting): Promise<{ proposals: unknown[] }> {
    return request<{ proposals: unknown[] }>('/flux/v1/board/tasks', {
      method: 'POST',
      body: JSON.stringify({ meeting }),
    });
  },

  fluxBoardMinutes(meeting: FluxRawBoardMeeting): Promise<FluxBoardMinutesResponse> {
    return request<FluxBoardMinutesResponse>('/flux/v1/board/minutes', {
      method: 'POST',
      body: JSON.stringify({ meeting }),
    });
  },

  fluxToolGstin(gstin: string): Promise<FluxGstinResponse> {
    return request<FluxGstinResponse>('/flux/v1/tools/gstin', {
      method: 'POST',
      body: JSON.stringify({ gstin }),
    });
  },

  fluxToolFuel(payload: {
    distanceKm: number;
    loadedKmpl: number;
    emptyKmpl: number;
    dieselPrice: number;
    loadMt: number;
    otherCosts: number;
    returnMode: 'empty' | 'loaded' | 'oneway';
    actualLitres?: number;
  }): Promise<FluxFuelResponse> {
    return request<FluxFuelResponse>('/flux/v1/tools/fuel', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  fluxSchemes(): Promise<FluxSchemesResponse> {
    return request<FluxSchemesResponse>('/flux/v1/opportunities/schemes');
  },

  fluxBriefingToday(): Promise<FluxDailyBriefingResponse> {
    return request<FluxDailyBriefingResponse>('/flux/v1/briefing/today');
  },

  fluxBriefingRun(): Promise<FluxDailyBriefingResponse> {
    return request<FluxDailyBriefingResponse>('/flux/v1/briefing/run', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
    });
  },

  fluxBriefingStatus(date: string, action: 'save' | 'snooze' | 'dismiss' | 'open'): Promise<FluxDailyBriefingResponse> {
    return request<FluxDailyBriefingResponse>(`/flux/v1/briefing/${encodeURIComponent(date)}/status`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  fluxAudit(limit = 50): Promise<{ rows: FluxAuditRow[] }> {
    return request<{ rows: FluxAuditRow[] }>(`/flux/v1/audit?limit=${encodeURIComponent(String(limit))}`);
  },

  fluxAuditVerify(): Promise<FluxAuditVerifyResponse> {
    return request<FluxAuditVerifyResponse>('/flux/v1/audit/verify');
  },

  ask(
    message: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
    options?: { imageBase64?: string | undefined; imageMimeType?: string | undefined; scope?: 'india' | 'global' | 'both' | undefined },
  ): Promise<FluxAnswer> {
    return request<FluxAnswer>('/flux/ask', {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({ message, history, ...(options ?? {}) }),
    });
  },

  sourcingOverview(): Promise<SourcingOverview> {
    return request<SourcingOverview>('/flux/sourcing/overview');
  },

  sourcingSearch(payload: {
    productName?: string;
    brand?: string;
    model?: string;
    specification?: string;
    quantity?: number | null;
    unit?: string;
    budget?: number | null;
    deliveryCity?: string;
    deliveryDate?: string;
    language?: 'english' | 'hinglish' | 'hindi';
    scope?: 'india' | 'global' | 'both';
    imageBase64?: string;
    imageMimeType?: string;
  }): Promise<SourcingSearchResult> {
    return request<SourcingSearchResult>('/flux/sourcing/search', {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify(payload),
    });
  },

  sourcingIdentifyImage(payload: {
    imageBase64: string;
    imageMimeType: string;
    productName?: string;
    deliveryCity?: string;
    scope?: 'india' | 'global' | 'both';
  }): Promise<SourcingSearchResult> {
    return request<SourcingSearchResult>('/flux/sourcing/identify-image', {
      method: 'POST',
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify(payload),
    });
  },

  sourcingCreateEnquiry(payload: {
    itemName: string;
    brand?: string | undefined;
    model?: string | undefined;
    specification?: string | undefined;
    quantity?: number | undefined;
    unit?: string | undefined;
    budget?: number | null | undefined;
    deliveryCity?: string | undefined;
    deliveryDate?: string | undefined;
    requestedBy?: string | undefined;
    followUpDate?: string | undefined;
    notes?: string | undefined;
    language?: 'english' | 'hinglish' | 'hindi' | undefined;
    draftMessage?: string | undefined;
    shortlist?: SourcingEnquiry['shortlist'];
  }): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>('/flux/sourcing/enquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingUpdateEnquiryStatus(
    id: string,
    payload: { status?: EnquiryStatus; selectedSupplier?: string; followUpDate?: string; notes?: string },
  ): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>(`/flux/sourcing/enquiries/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingAddQuotation(
    id: string,
    payload: {
      supplierName: string;
      itemPrice: number;
      quantity?: number;
      discount?: number;
      gstPercent?: number;
      freight?: number;
      packing?: number;
      insurance?: number;
      customsDuty?: number;
      deliveryTime?: string;
      paymentTerms?: string;
      warranty?: string;
      priceStatus?: 'Confirmed' | 'Estimated';
    },
  ): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>(`/flux/sourcing/enquiries/${encodeURIComponent(id)}/quotations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingGenerateRfq(
    id: string,
    suppliers: SourcingEnquiry['shortlist'],
  ): Promise<{ enquiry: SourcingEnquiry; bundle: SourcingRfqBundle }> {
    return request<{ enquiry: SourcingEnquiry; bundle: SourcingRfqBundle }>(
      `/flux/sourcing/enquiries/${encodeURIComponent(id)}/rfq`,
      { method: 'POST', body: JSON.stringify({ suppliers }) },
    );
  },

  sourcingDispatchEnquiry(
    id: string,
    payload: { confirmed: boolean; channel: 'Email' | 'WhatsApp' | 'Website Portal'; recipient: string; message: string; approvedBy?: string },
  ): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>(`/flux/sourcing/enquiries/${encodeURIComponent(id)}/dispatch`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingLogReply(
    id: string,
    payload: { channel: string; sender: string; summary: string; nextStatus?: EnquiryStatus },
  ): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>(`/flux/sourcing/enquiries/${encodeURIComponent(id)}/reply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingApproveEnquiry(
    id: string,
    payload: { decision: 'approve' | 'reject'; approvedBy?: string; comment?: string },
  ): Promise<SourcingEnquiry> {
    return request<SourcingEnquiry>(`/flux/sourcing/enquiries/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingCreateAlert(payload: {
    itemName: string;
    targetPriceInr?: number | null;
    deliveryCity?: string;
  }): Promise<SourcingAlert> {
    return request<SourcingAlert>('/flux/sourcing/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingUpdateAlertStatus(
    id: string,
    status: 'watching' | 'triggered' | 'acknowledged' | 'paused',
  ): Promise<SourcingAlert> {
    return request<SourcingAlert>(`/flux/sourcing/alerts/${encodeURIComponent(id)}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  sourcingSaveSupplier(payload: {
    supplier_id?: string;
    supplierName: string;
    city?: string;
    state?: string;
    country?: string;
    marketplace?: string;
    verified?: boolean;
    gstin?: string;
    contactPhone?: string;
    contactEmail?: string;
    sourceUrl?: string | null;
    specialties?: string[];
    scorecard?: SupplierScorecardMetrics;
  }): Promise<SourcingSupplier> {
    return request<SourcingSupplier>('/flux/sourcing/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingSaveDoc(payload: {
    category: DocumentCategory;
    title: string;
    supplierName?: string;
    enquiryId?: string;
    referenceNumber?: string;
    fileUrl?: string | null;
    notes?: string;
  }): Promise<SourcingDoc> {
    return request<SourcingDoc>('/flux/sourcing/docs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sourcingUpdateConfig(payload: {
    approvalThresholdInr: number;
    defaultDeliveryCity?: string | undefined;
  }): Promise<{ approvalThresholdInr: number; defaultDeliveryCity?: string }> {
    return request('/flux/sourcing/config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemState(): Promise<{
    template: DocumentTemplateJson;
    company: KarmCompanySettings;
    series: DocumentNumberSeries[];
    presets: TermsPreset[];
    documents: KarmDocument[];
    audit: DocumentAuditEntry[];
  }> {
    return request('/document-system/state');
  },

  documentSystemUpdateCompany(payload: Partial<KarmCompanySettings> & { confirmed: boolean; actor?: string; reason?: string }): Promise<KarmCompanySettings> {
    return request('/document-system/company', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  documentSystemResetTemplate(payload: { confirmed: boolean; actor?: string; reason?: string }): Promise<DocumentTemplateJson> {
    return request('/document-system/template/reset', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemSavePreset(payload: Partial<TermsPreset> & { confirmed: boolean; actor?: string; reason?: string }): Promise<TermsPreset> {
    return request('/document-system/presets', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemCreateSeries(payload: Partial<DocumentNumberSeries> & { confirmed: boolean; actor?: string; reason?: string }): Promise<{ series: DocumentNumberSeries; warnings: string[] }> {
    return request('/document-system/numbering', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemUpdateSeries(id: string, payload: Partial<DocumentNumberSeries> & { confirmed: boolean; actor?: string; reason?: string }): Promise<{ series: DocumentNumberSeries; warnings: string[] }> {
    return request(`/document-system/numbering/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  documentSystemZohoSync(payload: { action: 'preview' | 'apply'; confirmed?: boolean; actor?: string; reason?: string }): Promise<{
    mode: string;
    diffs?: Array<{
      seriesId: string;
      seriesName: string;
      documentType: string;
      appNextPreview: string;
      zohoObservedLast: string | null;
      zohoApiWritable: boolean;
      zohoSettingsScreen: string;
      status: string;
      note: string;
    }>;
    results?: unknown[];
  }> {
    return request('/document-system/numbering/zoho-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemCreateDocument(payload: Partial<KarmDocument> & { confirmed: boolean; actor?: string; reason?: string }): Promise<{ document: KarmDocument }> {
    return request('/document-system/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemUpdateDocument(id: string, payload: Partial<KarmDocument> & { confirmed: boolean; actor?: string; reason?: string; createRevision?: boolean }): Promise<{ document: KarmDocument; revisionCreated?: boolean }> {
    return request(`/document-system/documents/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  documentSystemIssueDocument(id: string, payload: { confirmed: boolean; status?: string; statusBadgeLabel?: string; actor?: string; reason?: string }): Promise<KarmDocument> {
    return request(`/document-system/documents/${encodeURIComponent(id)}/issue`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  documentSystemCancelDocument(id: string, payload: { confirmed: boolean; actor?: string; reason?: string }): Promise<KarmDocument> {
    return request(`/document-system/documents/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  commandCenterState(): Promise<{
    state: Record<string, unknown> | null;
    updatedAt: string | null;
    serverAudit: Array<{
      id: string;
      timestamp: string;
      actor: string;
      action: string;
      entityType: string;
      entityId: string;
      summary: string;
    }>;
    aiConfigured: boolean;
  }> {
    return request('/flux/command-center/state');
  },

  commandCenterSaveState(state: unknown): Promise<{ updatedAt: string; aiConfigured: boolean }> {
    return request('/flux/command-center/state', {
      method: 'PUT',
      body: JSON.stringify({ state }),
    });
  },

  commandCenterResearch(payload: {
    companyName: string;
    domain?: string;
    location?: string;
    industry?: string;
    contactName?: string;
    contactRole?: string;
  }): Promise<{
    aiConfigured: boolean;
    lastResearchedAt: string;
    message?: string;
    summary?: string;
    recommendedEntryAngle?: string;
    verifiedFacts: Array<{
      id: string;
      claim: string;
      sourceTitle: string;
      sourceUrl: string;
      verifiedAt: string;
      epistemic: 'verified';
    }>;
    inferredInsights: Array<{
      id: string;
      insight: string;
      rationale: string;
      epistemic: 'inferred';
    }>;
    unknownInfo: string[];
    sources: Array<{ title: string; url: string }>;
    confidenceScore: number | null;
  }> {
    return request('/flux/command-center/research', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35000),
    });
  },

  commandCenterGenerateOutreach(payload: {
    companyName: string;
    contactName: string;
    contactRole?: string;
    tone: string;
    channel: string;
    verifiedFacts: string[];
    offerSummary?: string;
  }): Promise<{
    aiConfigured: boolean;
    message?: string;
    subject?: string;
    openingAngle?: string;
    primaryMessage?: string;
    followUpMessage?: string;
    cta?: string;
  }> {
    return request('/flux/command-center/outreach/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(25000),
    });
  },

  commandCenterApproveOutreach(payload: {
    confirmed: boolean;
    accountId: string;
    accountName: string;
    contactName: string;
    channel: string;
    tone: string;
    actor?: string;
    summary?: string;
    overrideConflict?: boolean;
  }): Promise<{
    id: string;
    timestamp: string;
    actor: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
  }> {
    return request('/flux/command-center/outreach/approve', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

function statusOf(value: string | undefined): InvoiceStatus {
  const status = String(value || '').toLowerCase();
  if (status === 'paid' || status === 'void' || status === 'draft' || status === 'overdue') {
    return status;
  }
  if (status === 'sent' || status === 'open' || status === 'viewed') return 'sent';
  return 'draft';
}

function riskOf(invoice: RawInvoice): RiskLevel {
  const status = statusOf(invoice.status);
  if (status === 'overdue') return 'critical';
  if (status === 'sent') return 'medium';
  return 'low';
}

export function liveInvoiceToRecord(
  invoice: RawInvoice,
  contacts: Map<string, RawContact>,
  items: Map<string, RawItem>,
): LedgerInvoice {
  const contact = invoice.customer_id ? contacts.get(invoice.customer_id) : undefined;
  const customer = invoice.customer_name || contact?.contact_name || contact?.company_name || 'Zoho Books customer';
  const amount = invoice.total || invoice.balance || invoice.sub_total || '0';
  const date = invoice.date || new Date().toISOString().slice(0, 10);
  return {
    id: invoice.invoice_id || invoice.invoice_number || `zoho-${Math.random().toString(36).slice(2)}`,
    number: invoice.invoice_number || 'Zoho draft',
    customer,
    clientId: contact?.contact_id || invoice.customer_id || 'zoho-contact',
    date,
    dueDate: invoice.due_date || date,
    amount,
    balance: invoice.balance || amount,
    status: statusOf(invoice.status),
    risk: riskOf(invoice),
    project: invoice.reference_number || 'Zoho Books',
    gstin: contact?.gstin || '—',
    placeOfSupply: invoice.place_of_supply || '—',
    ...(invoice.sub_total ? { subTotal: invoice.sub_total } : {}),
    ...(invoice.tax_total ? { taxTotal: invoice.tax_total } : {}),
    lines: (invoice.line_items ?? []).map((line) => {
      const item = line.item_id ? items.get(line.item_id) : undefined;
      return {
        name: line.name || item?.name || 'Line item',
        hsn: line.hsn_or_sac || item?.hsn_or_sac || '—',
        qty: line.quantity || '1',
        unit: line.unit || item?.unit || 'unit',
        rate: line.rate || item?.rate || '0.00',
      };
    }),
    note: invoice.notes || 'Loaded from Zoho Books. Amounts and tax remain authoritative in Zoho.',
  };
}

export function liveBillToRecord(bill: RawBill): LedgerBill {
  const status = String(bill.status || '').toLowerCase();
  return {
    id: bill.bill_id || bill.bill_number || `bill-${Math.random().toString(36).slice(2)}`,
    number: bill.bill_number || 'Zoho bill',
    vendor: bill.vendor_name || 'Zoho Books vendor',
    category: bill.category || 'Purchases',
    date: bill.date || new Date().toISOString().slice(0, 10),
    dueDate: bill.due_date || bill.date || '',
    amount: bill.total || bill.balance || '0',
    balance: bill.balance || bill.total || '0',
    status: status === 'paid' || status === 'overdue' || status === 'draft' ? status : 'open',
  };
}

export function liveBankTransactionToRecord(transaction: RawBankTransaction): BankLine {
  const reconcile = String(transaction.reconcile_status || '').toLowerCase();
  const rawStatus = String(transaction.status || '').toLowerCase();
  const status: BankLine['status'] = reconcile === 'reconciled' || rawStatus === 'reconciled'
    ? 'reconciled'
    : rawStatus === 'matched'
      ? 'matched'
      : 'unreconciled';
  return {
    id: transaction.transaction_id || `bank-${transaction.date || ''}-${Math.random().toString(36).slice(2)}`,
    date: transaction.date || new Date().toISOString().slice(0, 10),
    account: transaction.account_name || 'Zoho bank account',
    party: transaction.payee
      || transaction.customer_name
      || transaction.vendor_name
      || transaction.offset_account_name
      || transaction.transaction_type_formatted
      || 'Bank transaction',
    reference: transaction.reference_number
      || transaction.description
      || transaction.transaction_type_formatted
      || transaction.transaction_id
      || '—',
    direction: transaction.debit_or_credit === 'debit' ? 'credit' : 'debit',
    amount: transaction.amount || '0',
    status,
  };
}

export interface LiveWorkspacePayload {
  organization: Organization;
  summary: LiveSummary | null;
  invoices: LedgerInvoice[];
  bills: LedgerBill[];
  bank: BankLine[];
  contacts: RawContact[];
  items: RawItem[];
  customerPayments: RawCustomerPayment[];
  vendorPayments: RawVendorPayment[];
  tasks: RawTask[];
  goals: RawGoal[];
  briefing: FluxBriefing | null;
  fetchedAt: string;
}

export async function loadLiveWorkspace(): Promise<LiveWorkspacePayload> {
  const organization = await api.organization();
  const [
    summary,
    rawInvoices,
    rawBills,
    rawContacts,
    rawItems,
    rawCustomerPayments,
    rawVendorPayments,
    rawBankTransactions,
    tasks,
    goals,
    briefing,
  ] = await Promise.all([
    api.summary().catch(() => null),
    api.invoices().catch(() => [] as RawInvoice[]),
    api.bills().catch(() => [] as RawBill[]),
    api.contacts().catch(() => [] as RawContact[]),
    api.items().catch(() => [] as RawItem[]),
    api.customerPayments().catch(() => [] as RawCustomerPayment[]),
    api.vendorPayments().catch(() => [] as RawVendorPayment[]),
    api.bankTransactions().catch(() => [] as RawBankTransaction[]),
    api.tasks().catch(() => [] as RawTask[]),
    api.goals().catch(() => [] as RawGoal[]),
    api.briefing().catch(() => null),
  ]);

  const contactMap = new Map<string, RawContact>();
  for (const contact of rawContacts) if (contact.contact_id) contactMap.set(contact.contact_id, contact);
  const itemMap = new Map<string, RawItem>();
  for (const item of rawItems) if (item.item_id) itemMap.set(item.item_id, item);

  return {
    organization,
    summary,
    invoices: rawInvoices.map((invoice) => liveInvoiceToRecord(invoice, contactMap, itemMap)),
    bills: rawBills.map(liveBillToRecord),
    bank: rawBankTransactions
      .map(liveBankTransactionToRecord)
      .sort((a, b) => b.date.localeCompare(a.date)),
    contacts: rawContacts,
    items: rawItems,
    customerPayments: rawCustomerPayments,
    vendorPayments: rawVendorPayments,
    tasks,
    goals,
    briefing,
    fetchedAt: new Date().toISOString(),
  };
}

export function isSubstantiveInvoice(invoice: LedgerInvoice): boolean {
  const cleaned = String(invoice.amount || '').replace(/[,₹\s]/g, '').trim();
  return cleaned.length > 0 && !cleaned.startsWith('-') && /[1-9]/.test(cleaned);
}
