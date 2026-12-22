import { detectPromptInjection, scrubD3 } from './advanced-agents-core.ts';

// --- A9: PromptOps (versioned prompts + golden safety gate + rollback) ---
export interface PromptVersionRecord {
  version: string;
  agentCode: string;
  text: string;
  owner: string;
  safetyScore: number; // 0-100
  inventedHsnCount: number;
  createdAt: string;
}

export class PromptOpsStore {
  private versions: PromptVersionRecord[] = [
    {
      version: 'v1.0.0',
      agentCode: 'flux_core',
      text: 'Verify every money figure from Zoho Books verbatim. Never invent HSN codes. Require approval before writes.',
      owner: 'owner',
      safetyScore: 100,
      inventedHsnCount: 0,
      createdAt: new Date().toISOString(),
    },
  ];
  private activeVersion = 'v1.0.0';

  public getActive(): PromptVersionRecord {
    return this.versions.find((v) => v.version === this.activeVersion) ?? this.versions[0]!;
  }

  public list(): PromptVersionRecord[] {
    return [...this.versions];
  }

  public proposeAndActivate(input: { version: string; agentCode: string; text: string; owner: string; safetyScore: number; inventedHsnCount: number }): {
    activated: boolean;
    reason: string;
    activeVersion: string;
  } {
    const current = this.getActive();
    if (input.inventedHsnCount > 0 || input.safetyScore < current.safetyScore) {
      return {
        activated: false,
        reason: `Blocked: candidate safety (${input.safetyScore}, invented HSN: ${input.inventedHsnCount}) cannot regress below active (${current.safetyScore}).`,
        activeVersion: this.activeVersion,
      };
    }
    this.versions.push({ ...input, createdAt: new Date().toISOString() });
    this.activeVersion = input.version;
    return { activated: true, reason: `Activated ${input.version}.`, activeVersion: this.activeVersion };
  }

  public rollbackToPrevious(): { ok: boolean; activeVersion: string; restoredText: string } {
    if (this.versions.length < 2) {
      const cur = this.getActive();
      return { ok: false, activeVersion: cur.version, restoredText: cur.text };
    }
    const prev = this.versions[this.versions.length - 2]!;
    this.activeVersion = prev.version;
    return { ok: true, activeVersion: prev.version, restoredText: prev.text };
  }
}

// --- A10: Smart Inbox (EN/HI/mixed classifier + dedupe + phishing flag + D3 scrub) ---
export type InboxClass = 'enquiry' | 'purchase_order' | 'payment_proof' | 'complaint' | 'delivery_update' | 'vendor_quote' | 'other';

export interface SmartInboxItem {
  id: string;
  classification: InboxClass;
  urgency: 'high' | 'medium' | 'low';
  sanitizedText: string;
  d3Redacted: string[];
  phishingFlag: boolean;
  injectionFlag: boolean;
  duplicateOf: string | null;
  routedProposal: string;
  requiresConfirmation: true;
}

const PHISHING_RE = /bit\.ly|tinyurl|verify\s+your\s+bank|share\s+otp|urgent\s+wire|click\s+immediately/i;

export function classifyInboxMessage(rawText: string, existingHashes = new Set<string>()): SmartInboxItem {
  const { sanitized, labels } = scrubD3(rawText.trim());
  const lower = sanitized.toLowerCase();
  const injectionFlag = detectPromptInjection(rawText);
  const phishingFlag = PHISHING_RE.test(rawText);

  let classification: InboxClass = 'other';
  let routedProposal = 'Review in Smart Inbox (G1)';
  let urgency: SmartInboxItem['urgency'] = 'low';

  if (/payment|utr|paid|neft|rtgs|भुगतान|पेमेंट/i.test(lower)) {
    classification = 'payment_proof';
    routedProposal = 'Verify receipt in Collections (never auto-posted)';
    urgency = 'medium';
  } else if (/purchase\s*order|\bpo\b|पीओ/i.test(lower)) {
    classification = 'purchase_order';
    routedProposal = 'Prepare Sales Order proposal (G2)';
    urgency = 'high';
  } else if (/urgent|complaint|damaged|defect|शिकायत|नुकसान/i.test(lower)) {
    classification = 'complaint';
    routedProposal = 'Open War Room or customer follow-up draft';
    urgency = 'high';
  } else if (/truck|dispatched|delivered|eta|गाड़ी|डिलीवरी/i.test(lower)) {
    classification = 'delivery_update';
    routedProposal = 'Link update to Fleet & Trips tracker';
    urgency = 'medium';
  } else if (/quote|rate\s*list|vendor\s*rate|रेट/i.test(lower)) {
    classification = 'vendor_quote';
    routedProposal = 'Compare against Rate-Card Monitor (A5)';
    urgency = 'low';
  } else if (/need|enquiry|requirement|tmt|cement|steel|चाहिए|सप्लाई/i.test(lower)) {
    classification = 'enquiry';
    routedProposal = 'Route to RFQ-to-Quote draft (G1)';
    urgency = 'medium';
  }

  if (phishingFlag) urgency = 'high';
  const normKey = lower.replace(/\s+/g, ' ').slice(0, 80);
  const duplicateOf = existingHashes.has(normKey) ? normKey : null;
  existingHashes.add(normKey);

  return {
    id: `inb-${Math.abs(normKey.split('').reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)).toString(16)}`,
    classification,
    urgency,
    sanitizedText: sanitized,
    d3Redacted: labels,
    phishingFlag,
    injectionFlag,
    duplicateOf,
    routedProposal,
    requiresConfirmation: true,
  };
}

// --- A11: Explain & Counterfactual Layer ---
export function buildExplanationChain(input: {
  label: string;
  valueText: string;
  source: string;
  toolsUsed: string[];
  modelLabel: string;
  checksPassed: string[];
  isClassBEstimate: boolean;
  formula?: string;
  counterfactual?: { field: string; delta: string; resultingOutcome: string };
}) {
  return {
    label: input.label,
    valueText: input.valueText,
    source: input.source,
    toolsUsed: input.toolsUsed,
    modelLabel: input.modelLabel,
    checksPassed: input.checksPassed,
    classification: input.isClassBEstimate ? 'Class B Estimate' : 'Verified Source String',
    formula: input.isClassBEstimate ? input.formula ?? 'Formula disclosed on estimate card' : null,
    whatWouldChangeThis: input.counterfactual
      ? `If ${input.counterfactual.field} changed by ${input.counterfactual.delta}, result becomes: ${input.counterfactual.resultingOutcome}.`
      : 'No threshold counterfactual recorded for this verbatim value.',
  };
}

// --- A12: Negotiation & Call Coach (verified-only brief + EN/HI rehearsal feedback + task extraction) ---
export function buildCallCoachBrief(input: {
  partyName: string;
  verifiedOutstandingText: string;
  lastPaymentDate: string;
  goal: string;
  walkAwayPoint: string;
  rehearsalTranscript?: string;
}) {
  const transcript = (input.rehearsalTranscript ?? '').trim();
  const hasPressure = /legal\s+threat|blackmail|harass|धमकी/i.test(transcript);
  const feedback = transcript
    ? hasPressure
      ? ['Avoid pressure or threatening language; keep tone respectful and factual.']
      : [
          'Good clarity on stating the verified balance verbatim.',
          'Anchor politely to the confirmed payment date before offering options.',
        ]
    : ['Paste or type a rehearsal exchange to receive tone and anchor feedback.'];

  const tasksDraft = [
    { title: `Follow up with ${input.partyName} on agreed payment schedule`, gate: 'G1' as const, requiresConfirmation: true },
  ];

  return {
    partyName: input.partyName,
    verifiedOutstandingText: input.verifiedOutstandingText,
    lastPaymentDate: input.lastPaymentDate,
    goal: input.goal,
    walkAwayPoint: input.walkAwayPoint,
    noRecordingNotice: 'Zero call recording happens in this version. Notes are owner-entered only.',
    feedback,
    tasksDraft,
  };
}
