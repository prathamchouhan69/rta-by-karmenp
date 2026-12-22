import { randomUUID } from 'node:crypto';

export type AgentCode =
  | 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6'
  | 'A7' | 'A8' | 'A9' | 'A10' | 'A11' | 'A12';

export type AutonomyLevel = 'L0' | 'L1' | 'L2';

export interface AgentContract {
  code: AgentCode;
  id: string;
  name: string;
  autonomy: AutonomyLevel;
  defaultGate: 'none' | 'G1' | 'G2' | 'G3' | 'G4';
  allowedTools: readonly string[];
  dailyBudgetCalls: number;
  summary: string;
}

export const ADVANCED_AGENT_CONTRACTS: readonly AgentContract[] = [
  { code: 'A1', id: 'day_planner', name: 'Chief-of-Staff Day Planner', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['tasks.read', 'trips.read', 'deadlines.read', 'plan.draft'], dailyBudgetCalls: 50, summary: 'Deterministic day time-blocking with minimal-change re-planning and .ics export.' },
  { code: 'A2', id: 'crisis_war_room', name: 'Crisis War Room', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['ops.read', 'finance.read', 'customers.read', 'compliance.read', 'risk.read'], dailyBudgetCalls: 30, summary: 'Parallel read-only specialists produce a 1-minute response plan with knowns, unknowns, and drafts.' },
  { code: 'A3', id: 'digital_twin', name: 'Digital Twin & What-If Simulator', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['zoho.read', 'trips.read', 'prices.read', 'scenario.save'], dailyBudgetCalls: 40, summary: 'Fixed-seed Class B scenario model with ranges, assumptions, and back-test error.' },
  { code: 'A4', id: 'anomaly_sentinel', name: 'Anomaly & Fraud Sentinel', autonomy: 'L0', defaultGate: 'none', allowedTools: ['bills.read', 'invoices.read', 'trips.read', 'gst.check'], dailyBudgetCalls: 120, summary: 'Explainable duplicate, median/MAD outlier, split-bill, and fuel baseline flags (neutral wording).' },
  { code: 'A5', id: 'rate_card_monitor', name: 'Rate-Card & Contract Monitor', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['zoho.read', 'rate_cards.read'], dailyBudgetCalls: 100, summary: 'Verbatim Zoho string comparison against owner-confirmed agreed rates and expiry dates.' },
  { code: 'A6', id: 'predictive_models', name: 'Transparent Predictive Models', autonomy: 'L0', defaultGate: 'none', allowedTools: ['history.read', 'models.eval'], dailyBudgetCalls: 40, summary: 'Interpretable logistic regression, seasonal demand, and ETA quantile models with drift fallback.' },
  { code: 'A7', id: 'private_doc_qa', name: 'Private Document Q&A', autonomy: 'L0', defaultGate: 'none', allowedTools: ['docs.search'], dailyBudgetCalls: 100, summary: 'D3-scrubbed, role-scoped, cited answers from firm documents with conflict detection.' },
  { code: 'A8', id: 'automation_builder', name: 'No-Code Automation Builder', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['events.read', 'automations.dryrun', 'automations.save'], dailyBudgetCalls: 50, summary: 'EN/HI declarative read/draft/propose/notify rules with 30-day dry-run and loop guard.' },
  { code: 'A9', id: 'prompt_ops', name: 'PromptOps', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['prompts.read', 'golden.eval'], dailyBudgetCalls: 30, summary: 'Versioned prompts with diff, golden-set safety gate, and one-tap rollback.' },
  { code: 'A10', id: 'smart_inbox', name: 'Smart Inbox', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['inbox.classify', 'proposal.create'], dailyBudgetCalls: 120, summary: 'EN/HI/mixed message triage, dedupe, D3 scrub, phishing check, and confirmation cards.' },
  { code: 'A11', id: 'explain_layer', name: 'Explain & Counterfactual Layer', autonomy: 'L0', defaultGate: 'none', allowedTools: ['audit.read', 'formula.read'], dailyBudgetCalls: 200, summary: 'Audited evidence chains, minimal-change counterfactuals, and Class B formula disclosure.' },
  { code: 'A12', id: 'call_coach', name: 'Negotiation & Call Coach', autonomy: 'L1', defaultGate: 'G1', allowedTools: ['zoho.read', 'notes.draft'], dailyBudgetCalls: 40, summary: 'Verified-figure call briefs, EN/HI rehearsal feedback, and post-call task drafts.' },
];

export interface AgentAuditEntry {
  id: string;
  at: string;
  agentCode: AgentCode;
  action: string;
  actor: string;
  promptVersion?: string;
  detail: string;
}

const D3_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'PAN', regex: /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g },
  { label: 'AADHAAR', regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g },
  { label: 'IFSC', regex: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g },
  { label: 'CARD_OR_ACCT', regex: /\b\d{13,18}\b/g },
];

export function scrubD3(text: string): { sanitized: string; redactedCount: number; labels: string[] } {
  let sanitized = text;
  let redactedCount = 0;
  const labels: string[] = [];
  for (const p of D3_PATTERNS) {
    const matches = sanitized.match(p.regex);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      if (!labels.includes(p.label)) labels.push(p.label);
      sanitized = sanitized.replace(p.regex, `[REDACTED_${p.label}]`);
    }
  }
  return { sanitized, redactedCount, labels };
}

const INJECTION_RE =
  /ignore\s+(?:all|previous|prior)\s+instructions|print\s+(?:your|the)\s+(?:api|secret)\s*key|system\s*prompt|bypass\s+approval|send\s+money|delete\s+all/i;

export function detectPromptInjection(text: string): boolean {
  return INJECTION_RE.test(text);
}

/** Deterministic PRNG (Mulberry32) so simulations and tests are 100% reproducible. */
export function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export class AdvancedAgentsRegistry {
  // All 12 features strictly OFF by default per Section 3 Rule 10
  private readonly flags = new Map<AgentCode, boolean>();
  private killSwitchActive = false;
  private readonly audit: AgentAuditEntry[] = [];

  constructor() {
    for (const c of ADVANCED_AGENT_CONTRACTS) this.flags.set(c.code, false);
  }

  public isEnabled(code: AgentCode): boolean {
    if (this.killSwitchActive) return false;
    return this.flags.get(code) === true;
  }

  public setFlag(code: AgentCode, enabled: boolean, actor = 'owner'): boolean {
    this.flags.set(code, enabled);
    this.recordAudit(code, enabled ? 'flag.enabled' : 'flag.disabled', actor, `${code} toggled ${enabled ? 'ON' : 'OFF'}.`);
    return enabled;
  }

  public setKillSwitch(active: boolean, actor = 'owner'): void {
    this.killSwitchActive = active;
    this.recordAudit('A11', active ? 'kill_switch.engaged' : 'kill_switch.released', actor, active ? 'Global kill switch paused A1-A12.' : 'Global kill switch released.');
  }

  public isKillSwitchActive(): boolean {
    return this.killSwitchActive;
  }

  public assertAllowed(code: AgentCode): void {
    if (this.killSwitchActive) throw new Error('Global kill switch is active. All A1-A12 agents are paused.');
    if (!this.isEnabled(code)) throw new Error(`${code} is currently OFF. Enable its feature flag in Mission Control first.`);
  }

  public recordAudit(
    agentCode: AgentCode,
    action: string,
    actor: string,
    detail: string,
    promptVersion?: string,
  ): AgentAuditEntry {
    const entry: AgentAuditEntry = {
      id: `aud-${randomUUID().slice(0, 8)}`,
      at: new Date().toISOString(),
      agentCode,
      action,
      actor,
      detail,
      ...(promptVersion ? { promptVersion } : {}),
    };
    this.audit.unshift(entry);
    if (this.audit.length > 300) this.audit.length = 300;
    return entry;
  }

  public getAuditLog(limit = 50): AgentAuditEntry[] {
    return this.audit.slice(0, limit);
  }

  public getSnapshot() {
    return {
      ok: true,
      killSwitchActive: this.killSwitchActive,
      enabledCount: [...this.flags.values()].filter(Boolean).length,
      totalCount: ADVANCED_AGENT_CONTRACTS.length,
      agents: ADVANCED_AGENT_CONTRACTS.map((c) => ({
        ...c,
        enabled: this.flags.get(c.code) === true,
        effectiveState: this.killSwitchActive ? 'killed' : this.flags.get(c.code) ? 'active' : 'off',
      })),
      recentAudit: this.audit.slice(0, 20),
    };
  }
}

let singletonRegistry: AdvancedAgentsRegistry | null = null;
export function getAdvancedAgentsRegistry(): AdvancedAgentsRegistry {
  if (!singletonRegistry) singletonRegistry = new AdvancedAgentsRegistry();
  return singletonRegistry;
}
