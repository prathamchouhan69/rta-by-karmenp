import type { AiCostTier } from './ai-router.ts';

export interface AiCostPolicyDecision {
  allowed: boolean;
  reason?: string;
}

/**
 * Enforces $0-only AI operation by default.
 * Never allows paid-tier providers or account-rotation/evasion paths.
 */
export function evaluateAiCostPolicy(
  costTier: AiCostTier,
  options?: { allowTrialCredits?: boolean; freeOnlyMode?: boolean },
): AiCostPolicyDecision {
  const freeOnly = options?.freeOnlyMode ?? process.env.AI_FREE_ONLY !== 'false';
  const allowCredits = options?.allowTrialCredits ?? process.env.AI_ALLOW_TRIAL_CREDITS === 'true';

  if (costTier === 'paid') {
    return {
      allowed: false,
      reason: 'Paid AI providers are blocked under the $0 free-tier policy.',
    };
  }
  if (freeOnly && costTier === 'credits' && !allowCredits) {
    return {
      allowed: false,
      reason: 'Trial-credit providers are paused under strict free-only mode (set AI_ALLOW_TRIAL_CREDITS=true to allow existing free credits).',
    };
  }
  return { allowed: true };
}

/**
 * Prevents rotating across multiple accounts on the same provider to evade
 * published free-tier quotas (Q38). Cross-provider failover remains enabled.
 */
export function shouldAllowAccountRotation(options?: { allowKeyRotation?: boolean; freeOnlyMode?: boolean }): boolean {
  const freeOnly = options?.freeOnlyMode ?? process.env.AI_FREE_ONLY !== 'false';
  const explicitAllow = options?.allowKeyRotation ?? process.env.AI_ALLOW_KEY_ROTATION === 'true';
  if (freeOnly && !explicitAllow) return false;
  return explicitAllow;
}

const REDACTION_RULES: ReadonlyArray<{ pattern: RegExp; replacement: string }> = [
  // API keys & tokens
  { pattern: /\b(AIza[0-9A-Za-z\-_]{20,}|sk-[0-9A-Za-z\-_]{16,}|ghp_[0-9A-Za-z]{20,}|gsk_[0-9A-Za-z]{16,}|xox[baprs]-[0-9A-Za-z\-]{10,})\b/g, replacement: '[REDACTED_SECRET]' },
  { pattern: /\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g, replacement: '[REDACTED_JWT]' },
  // GSTIN (15-char Indian tax ID)
  { pattern: /\b\d{2}[A-Z]{5}\d{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}\b/gi, replacement: '[REDACTED_GSTIN]' },
  // PAN (10-char Indian tax ID)
  { pattern: /\b[A-Z]{5}\d{4}[A-Z]{1}\b/g, replacement: '[REDACTED_PAN]' },
  // IFSC code
  { pattern: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, replacement: '[REDACTED_IFSC]' },
  // Email addresses
  { pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, replacement: '[REDACTED_EMAIL]' },
  // Phone numbers (Indian +91 and 10+ digit sequences)
  { pattern: /(?:\+?91[\s\-]?)?[6-9]\d{4}[\s\-]?\d{5}\b/g, replacement: '[REDACTED_PHONE]' },
  // Bank account / Aadhaar-like long digit runs (9–18 digits)
  { pattern: /\b\d{4}[\s\-]?\d{4}[\s\-]?\d{4}\b/g, replacement: '[REDACTED_ID]' },
  { pattern: /\b\d{9,18}\b/g, replacement: '[REDACTED_ACCOUNT]' },
  // Exact INR currency figures (₹ / Rs. / INR followed by numbers)
  { pattern: /(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?/gi, replacement: '[REDACTED_AMOUNT]' },
];

export interface SanitizationResult {
  sanitizedText: string;
  redactionCount: number;
}

export function sanitizeTextForAi(input: string): SanitizationResult {
  let text = input;
  let redactionCount = 0;
  for (const rule of REDACTION_RULES) {
    text = text.replace(rule.pattern, () => {
      redactionCount += 1;
      return rule.replacement;
    });
  }
  return { sanitizedText: text, redactionCount };
}

const SENSITIVE_BUSINESS_HINT_PATTERN =
  /\b(gstin|gst\s*(?:no|number|return|invoice|filing|rate)?|gstr-?[123]|hsn|sac\s*code|pan\s*(?:no|number|card)?|aadhaar|ifsc|bank\s*(?:account|balance|statement|details)|account\s*(?:no|number)|invoice\s*(?:no|number|#)|ledger|balance\s*sheet|p&l|profit\s*and\s*loss|payable|receivable|outstanding\s*dues|tax\s*invoice|e-?way\s*bill|zoho\s*books|salary|payroll|customer\s*(?:data|list|gst|ledger|balance)|client\s*(?:gst|ledger|balance))\b/i;

/**
 * Detects whether text references customer, GST, tax, or financial data that must
 * never be routed to providers that may train on prompts (e.g., Gemini free tier,
 * NVIDIA trial, Cohere trial, or OmniRoute).
 */
export function containsSensitiveBusinessData(input: string): boolean {
  if (!input) return false;
  if (REDACTION_RULES.some((rule) => { rule.pattern.lastIndex = 0; return rule.pattern.test(input); })) {
    return true;
  }
  return SENSITIVE_BUSINESS_HINT_PATTERN.test(input);
}

/**
 * In production, prototyping/trial-only providers (NVIDIA NIM, Cohere) are disabled
 * unless ALLOW_TRIAL_PROVIDERS=true is explicitly configured.
 */
export function isTrialProviderAllowed(
  env: Record<string, string | undefined> = process.env,
): boolean {
  if ((env.NODE_ENV ?? '').trim().toLowerCase() !== 'production') return true;
  return (env.ALLOW_TRIAL_PROVIDERS ?? '').trim().toLowerCase() === 'true';
}

export interface SafeAiUsageLogEntry {
  provider: string;
  model: string;
  costTier: AiCostTier;
  latencyMs: number;
  redactionCount: number;
  promptLength: number;
  succeeded: boolean;
  timestamp: string;
}

export function buildSafeAiUsageLog(input: {
  provider: string;
  model: string;
  costTier: AiCostTier;
  latencyMs: number;
  redactionCount: number;
  promptLength: number;
  succeeded: boolean;
}): SafeAiUsageLogEntry {
  // Never store raw prompts, responses, emails, or financial figures
  return {
    provider: input.provider.slice(0, 48),
    model: input.model.slice(0, 96),
    costTier: input.costTier,
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    redactionCount: Math.max(0, Math.floor(input.redactionCount)),
    promptLength: Math.max(0, Math.floor(input.promptLength)),
    succeeded: input.succeeded,
    timestamp: new Date().toISOString(),
  };
}
