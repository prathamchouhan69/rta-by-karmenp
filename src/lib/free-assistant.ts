import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { containsSensitiveBusinessData, sanitizeTextForAi } from './ai-privacy-guard.ts';
import { getPublicRoutingSnapshot, runUnifiedAiCompletion } from './ai-router.ts';
import {
  describeUnifiedProviders,
  runThirteenProviderCompletion,
} from './ten-provider-router.ts';

export function countConfiguredAssistantProviders(): number {
  let routerCount = 0;
  let unifiedCount = 0;
  try {
    routerCount = getPublicRoutingSnapshot().enabledLiveCount;
  } catch {
    routerCount = 0;
  }
  try {
    unifiedCount = describeUnifiedProviders().filter((p) => p.configured).length;
  } catch {
    unifiedCount = 0;
  }
  return Math.max(routerCount, unifiedCount);
}

export type AssistantLanguage = 'en' | 'hi' | 'auto';

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language: AssistantLanguage;
  provider?: string | undefined;
  providerName?: string | undefined;
  model?: string | undefined;
  fallbackUsed?: boolean | undefined;
  createdAt: string;
}

export interface AssistantLimitsConfig {
  userDailyLimit: number;
  globalDailyLimit: number;
  maxInputTokens: number;
  maxOutputTokens: number;
}

export interface AssistantQuotaStatus {
  dateKey: string;
  resetAt: string;
  userUsed: number;
  userLimit: number;
  userRemaining: number | null; // null when ownerBypass === true (unlimited per-user)
  globalUsed: number;
  globalLimit: number;
  globalRemaining: number;
  ownerBypass: boolean;
  maxInputTokens: number;
  maxOutputTokens: number;
  configuredProviders: number;
}

export interface AssistantQuotaCheckResult extends AssistantQuotaStatus {
  allowed: boolean;
  code?: 'USER_LIMIT_REACHED' | 'GLOBAL_LIMIT_REACHED';
  message?: string;
}

interface PersistedAssistantState {
  dateKey: string;
  globalUsed: number;
  userCounts: Record<string, number>;
  histories: Record<string, AssistantMessage[]>;
}

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_HISTORY_PER_USER = 40;
const MAX_STORED_USERS = 200;
const DEFAULT_STATE_FILE = resolve(process.cwd(), 'data', 'free-assistant-state.json');

function parsePositiveInt(raw: string | undefined, fallback: number, max = 100_000): number {
  const n = Number.parseInt((raw ?? '').trim(), 10);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(max, n);
}

export function loadAssistantLimits(
  env: Record<string, string | undefined> = process.env,
): AssistantLimitsConfig {
  return {
    userDailyLimit: parsePositiveInt(env.FLUX_FREE_DAILY_MESSAGES, 20, 10_000),
    globalDailyLimit: parsePositiveInt(env.FLUX_GLOBAL_DAILY_MESSAGES, 200, 100_000),
    maxInputTokens: parsePositiveInt(env.FLUX_ASSISTANT_MAX_INPUT_TOKENS, 2000, 32_000),
    maxOutputTokens: parsePositiveInt(env.FLUX_ASSISTANT_MAX_OUTPUT_TOKENS, 1000, 8_192),
  };
}

/**
 * Returns current calendar date key (YYYY-MM-DD) in IST (Asia/Kolkata, UTC+05:30).
 */
export function getIstDateKey(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns the exact UTC ISO timestamp for the next midnight (00:00:00) in IST.
 */
export function getNextIstMidnightIso(now: Date = new Date()): string {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const nextIstMidnightUtcMs =
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + 1, 0, 0, 0, 0) -
    IST_OFFSET_MS;
  return new Date(nextIstMidnightUtcMs).toISOString();
}

/**
 * Conservative token estimate handling both English (ASCII) and Hindi (Devanagari).
 */
export function estimateTokensApprox(text: string): number {
  if (!text) return 0;
  let devanagariChars = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0x0900 && code <= 0x097f) devanagariChars += 1;
  }
  const otherChars = text.length - devanagariChars;
  return Math.ceil(devanagariChars / 2 + otherChars / 4);
}

export function normalizeUserKey(raw: string | undefined): string {
  const cleaned = (raw ?? '').trim().toLowerCase();
  return cleaned || 'anonymous-local';
}

export function buildAssistantSystemPrompt(language: AssistantLanguage): string {
  const langInstruction =
    language === 'hi'
      ? 'Always respond in clear, natural Hindi (Devanagari script), keeping code snippets and technical identifiers in English.'
      : language === 'en'
        ? 'Respond in clear, concise English.'
        : 'Respond in the same language the user writes in (English or Hindi / Hinglish).';

  return [
    'You are Flux Assistant, a helpful general-purpose assistant built inside ṚTA by KARM.',
    'You answer questions, draft clear messages and quotations, explain concepts simply, and help write or debug code.',
    langInstruction,
    'Never claim to directly modify Zoho Books, execute payments, approve transactions, or access private credentials.',
    'Format answers cleanly with short paragraphs, bullet points, or fenced code blocks where useful.',
  ].join(' ');
}

export function buildConversationPrompt(
  history: AssistantMessage[],
  userMessage: string,
  maxInputTokens: number,
): { prompt: string; inputTokens: number; trimmedHistoryCount: number } {
  const cleanUser = userMessage.trim();
  const baseOverhead = 24;
  const userTokens = estimateTokensApprox(cleanUser);
  const budgetForHistory = Math.max(0, maxInputTokens - userTokens - baseOverhead);

  const selected: AssistantMessage[] = [];
  let usedHistoryTokens = 0;
  for (let i = history.length - 1; i >= 0; i -= 1) {
    const msg = history[i]!;
    const msgTokens = estimateTokensApprox(msg.text) + 6;
    if (usedHistoryTokens + msgTokens > budgetForHistory) break;
    selected.unshift(msg);
    usedHistoryTokens += msgTokens;
  }

  const lines: string[] = [];
  if (selected.length > 0) {
    lines.push('Conversation history:');
    for (const msg of selected) {
      lines.push(`${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.text}`);
    }
    lines.push('');
  }
  lines.push(`User: ${cleanUser}`);
  const prompt = lines.join('\n');
  return {
    prompt,
    inputTokens: estimateTokensApprox(prompt),
    trimmedHistoryCount: history.length - selected.length,
  };
}

export function chunkTextForStream(text: string, targetChunkChars = 24): string[] {
  if (!text) return [];
  const parts = text.match(/(\S+\s*|\s+)/g) ?? [text];
  const chunks: string[] = [];
  let buffer = '';
  for (const part of parts) {
    if (buffer && buffer.length + part.length > targetChunkChars) {
      chunks.push(buffer);
      buffer = part;
    } else {
      buffer += part;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

export class FreeAssistantStore {
  private readonly filePath: string | null;
  private state: PersistedAssistantState;

  constructor(options?: { filePath?: string | null; now?: Date }) {
    this.filePath = options?.filePath === undefined ? DEFAULT_STATE_FILE : options.filePath;
    this.state = {
      dateKey: getIstDateKey(options?.now),
      globalUsed: 0,
      userCounts: {},
      histories: {},
    };
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.filePath || !existsSync(this.filePath)) return;
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<PersistedAssistantState>;
      this.state = {
        dateKey: typeof parsed.dateKey === 'string' && parsed.dateKey ? parsed.dateKey : this.state.dateKey,
        globalUsed:
          typeof parsed.globalUsed === 'number' && Number.isFinite(parsed.globalUsed) && parsed.globalUsed >= 0
            ? Math.floor(parsed.globalUsed)
            : 0,
        userCounts: parsed.userCounts && typeof parsed.userCounts === 'object' ? { ...parsed.userCounts } : {},
        histories: parsed.histories && typeof parsed.histories === 'object' ? { ...parsed.histories } : {},
      };
    } catch {
      /* ignore corrupt persisted state and start fresh */
    }
  }

  private saveToDisk(): void {
    if (!this.filePath) return;
    try {
      const dir = dirname(this.filePath);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state), 'utf8');
      renameSync(tmp, this.filePath);
    } catch {
      /* tolerate read-only or ephemeral filesystem failures */
    }
  }

  private rollDateIfNeeded(now: Date): boolean {
    const todayIst = getIstDateKey(now);
    if (this.state.dateKey !== todayIst) {
      this.state.dateKey = todayIst;
      this.state.globalUsed = 0;
      this.state.userCounts = {};
      return true;
    }
    return false;
  }

  getQuotaStatus(params: {
    userKey: string;
    isOwner: boolean;
    limits?: AssistantLimitsConfig;
    now?: Date;
  }): AssistantQuotaStatus {
    const now = params.now ?? new Date();
    const limits = params.limits ?? loadAssistantLimits();
    if (this.rollDateIfNeeded(now)) {
      this.saveToDisk();
    }
    const key = normalizeUserKey(params.userKey);
    const userUsed = Math.max(0, Math.floor(this.state.userCounts[key] ?? 0));
    const globalUsed = Math.max(0, Math.floor(this.state.globalUsed));
    const globalRemaining = Math.max(0, limits.globalDailyLimit - globalUsed);
    const userRemaining = params.isOwner ? null : Math.max(0, limits.userDailyLimit - userUsed);

    const configuredProviders = countConfiguredAssistantProviders();

    return {
      dateKey: this.state.dateKey,
      resetAt: getNextIstMidnightIso(now),
      userUsed,
      userLimit: limits.userDailyLimit,
      userRemaining,
      globalUsed,
      globalLimit: limits.globalDailyLimit,
      globalRemaining,
      ownerBypass: params.isOwner,
      maxInputTokens: limits.maxInputTokens,
      maxOutputTokens: limits.maxOutputTokens,
      configuredProviders,
    };
  }

  consumeQuota(params: {
    userKey: string;
    isOwner: boolean;
    limits?: AssistantLimitsConfig;
    now?: Date;
  }): AssistantQuotaCheckResult {
    const now = params.now ?? new Date();
    const limits = params.limits ?? loadAssistantLimits();
    this.rollDateIfNeeded(now);
    const key = normalizeUserKey(params.userKey);
    const userUsed = Math.max(0, Math.floor(this.state.userCounts[key] ?? 0));
    const globalUsed = Math.max(0, Math.floor(this.state.globalUsed));

    if (globalUsed >= limits.globalDailyLimit) {
      return {
        ...this.getQuotaStatus({ userKey: key, isOwner: params.isOwner, limits, now }),
        allowed: false,
        code: 'GLOBAL_LIMIT_REACHED',
        message:
          'Daily app-wide free message limit reached. Resets at midnight IST. / आज की ऐप-व्यापी नि:शुल्क संदेश सीमा पूरी हो गई है। रात 12:00 बजे IST पर रीसेट होगी।',
      };
    }

    if (!params.isOwner && userUsed >= limits.userDailyLimit) {
      return {
        ...this.getQuotaStatus({ userKey: key, isOwner: params.isOwner, limits, now }),
        allowed: false,
        code: 'USER_LIMIT_REACHED',
        message:
          `You have used all ${limits.userDailyLimit} free messages for today. Limit resets at midnight IST. / आज के आपके सभी ${limits.userDailyLimit} नि:शुल्क संदेश समाप्त हो चुके हैं। रात 12:00 बजे IST पर रीसेट होंगे।`,
      };
    }

    this.state.globalUsed = globalUsed + 1;
    this.state.userCounts[key] = userUsed + 1;
    this.saveToDisk();

    return {
      ...this.getQuotaStatus({ userKey: key, isOwner: params.isOwner, limits, now }),
      allowed: true,
    };
  }

  refundQuota(params: { userKey: string; now?: Date }): void {
    const now = params.now ?? new Date();
    if (this.rollDateIfNeeded(now)) return;
    const key = normalizeUserKey(params.userKey);
    if (this.state.globalUsed > 0) this.state.globalUsed -= 1;
    if ((this.state.userCounts[key] ?? 0) > 0) {
      this.state.userCounts[key] = (this.state.userCounts[key] ?? 0) - 1;
    }
    this.saveToDisk();
  }

  getHistory(userKey: string): AssistantMessage[] {
    const key = normalizeUserKey(userKey);
    return [...(this.state.histories[key] ?? [])];
  }

  appendMessage(userKey: string, msg: AssistantMessage): AssistantMessage[] {
    const key = normalizeUserKey(userKey);
    const list = this.state.histories[key] ? [...this.state.histories[key]!] : [];
    const safeText = sanitizeTextForAi(msg.text).sanitizedText;
    list.push({ ...msg, text: safeText });
    if (list.length > MAX_HISTORY_PER_USER) {
      list.splice(0, list.length - MAX_HISTORY_PER_USER);
    }
    this.state.histories[key] = list;

    // Bound number of persisted user buckets
    const userKeys = Object.keys(this.state.histories);
    if (userKeys.length > MAX_STORED_USERS) {
      delete this.state.histories[userKeys[0]!];
    }
    this.saveToDisk();
    return [...list];
  }

  clearHistory(userKey: string): void {
    const key = normalizeUserKey(userKey);
    delete this.state.histories[key];
    this.saveToDisk();
  }
}

let singletonStore: FreeAssistantStore | null = null;

export function getFreeAssistantStore(): FreeAssistantStore {
  if (!singletonStore) {
    singletonStore = new FreeAssistantStore();
  }
  return singletonStore;
}

export async function generateAssistantReply(params: {
  userKey: string;
  message: string;
  language?: AssistantLanguage;
  history?: AssistantMessage[];
  store?: FreeAssistantStore;
  limits?: AssistantLimitsConfig;
}) {
  const store = params.store ?? getFreeAssistantStore();
  const limits = params.limits ?? loadAssistantLimits();
  const language: AssistantLanguage = params.language ?? 'auto';
  const rawMessage = params.message.trim();
  const sanitizedMessage = sanitizeTextForAi(rawMessage).sanitizedText;
  const messageTokens = estimateTokensApprox(sanitizedMessage);

  if (messageTokens > limits.maxInputTokens) {
    throw Object.assign(
      new Error(`Message exceeds the ${limits.maxInputTokens}-token input limit. Please shorten your prompt.`),
      { status: 400, code: 'INPUT_TOKEN_LIMIT' },
    );
  }

  const history = params.history ?? store.getHistory(params.userKey);
  const system = buildAssistantSystemPrompt(language);
  const { prompt } = buildConversationPrompt(history, sanitizedMessage, limits.maxInputTokens);
  const sensitiveData = containsSensitiveBusinessData(`${system}\n${rawMessage}`);

  const result = await runUnifiedAiCompletion({
    system,
    prompt,
    maxTokens: limits.maxOutputTokens,
    temperature: 0.35,
    role: 'fast',
    sensitiveData,
  });

  if (result) {
    return {
      ...result,
      sanitizedMessage,
      language,
      sensitiveData,
    };
  }

  // Fall through to the unified 13-provider pool (canonical 10 + Z.ai, Cohere, OmniRoute)
  // so Cloudflare, Bedrock, Z.ai, and OmniRoute also power the Free Assistant cleanly.
  try {
    const pooled = await runThirteenProviderCompletion({
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      maxTokens: limits.maxOutputTokens,
      temperature: 0.35,
      sensitiveData,
    });
    return {
      text: pooled.text,
      provider: pooled.provider,
      providerName: pooled.providerName,
      model: pooled.model,
      fallbackUsed: pooled.fallbackUsed,
      sanitizedMessage,
      language,
      sensitiveData,
    };
  } catch {
    return null;
  }
}
