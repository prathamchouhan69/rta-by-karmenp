import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export type ApprovalGate = 'G1' | 'G2' | 'G3' | 'G4';
export type ActionRisk = 'low' | 'medium' | 'high';
export type ApprovalStatus = 'pending' | 'approved' | 'executed' | 'rejected' | 'revoked' | 'expired';

export type OpsActionKind =
  | 'gate_followup_note'
  | 'collection_reminder_draft'
  | 'material_reorder_alert'
  | 'vendor_rfq_followup'
  | 'compliance_checklist_task';

export interface OpsActionRecord {
  id: string;
  kind: OpsActionKind;
  title: string;
  summary: string;
  targetRef: string;
  gate: ApprovalGate;
  risk: ActionRisk;
  payload: Record<string, string | number | boolean | null>;
  proposedBy: string;
  proposedAt: string;
  status: ApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  tokenExpiresAt: string | null;
  tokenHash: string | null;
  executedAt: string | null;
  executionResult: string | null;
  rejectedBy: string | null;
  rejectedReason: string | null;
}

export interface PublicOpsActionRecord extends Omit<OpsActionRecord, 'tokenHash'> {
  hasActiveToken: boolean;
}

export interface ApprovalAuditEntry {
  seq: number;
  at: string;
  action:
    | 'proposed'
    | 'approved'
    | 'executed'
    | 'rejected'
    | 'revoked'
    | 'paused'
    | 'resumed'
    | 'denied';
  actor: string;
  approvalId: string | null;
  detail: string;
  prevHash: string;
  hash: string;
}

export interface PersistedApprovalsState {
  version: 1;
  pauseAll: boolean;
  actions: OpsActionRecord[];
  audit: ApprovalAuditEntry[];
}

export interface ProposeOpsActionInput {
  kind: OpsActionKind;
  title: string;
  summary: string;
  targetRef?: string | undefined;
  gate?: ApprovalGate | undefined;
  payload?: Record<string, string | number | boolean | null> | undefined;
  proposedBy?: string | undefined;
}

export interface ApprovalsSnapshot {
  pauseAll: boolean;
  summary: {
    pending: number;
    approved: number;
    executed: number;
    rejected: number;
    revoked: number;
    expired: number;
  };
  actions: PublicOpsActionRecord[];
  audit: ApprovalAuditEntry[];
  chainValid: boolean;
}

const DEFAULT_TOKEN_TTL_MS = 30 * 60 * 1000;
const MAX_ACTIONS = 150;
const MAX_AUDIT = 200;
const GENESIS_HASH = '0'.repeat(64);

const KIND_DEFAULTS: Record<OpsActionKind, { gate: ApprovalGate; risk: ActionRisk; label: string }> = {
  gate_followup_note: { gate: 'G2', risk: 'low', label: 'Compliance gate follow-up note' },
  compliance_checklist_task: { gate: 'G1', risk: 'low', label: 'Compliance checklist task' },
  material_reorder_alert: { gate: 'G2', risk: 'medium', label: 'Material reorder check' },
  vendor_rfq_followup: { gate: 'G4', risk: 'high', label: 'Vendor RFQ follow-up draft' },
  collection_reminder_draft: { gate: 'G4', risk: 'high', label: 'Collection reminder draft' },
};

export const OPS_ACTION_KINDS: OpsActionKind[] = Object.keys(KIND_DEFAULTS) as OpsActionKind[];

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function computeAuditHash(entry: Omit<ApprovalAuditEntry, 'hash'>): string {
  const canonical = JSON.stringify({
    seq: entry.seq,
    at: entry.at,
    action: entry.action,
    actor: entry.actor,
    approvalId: entry.approvalId,
    detail: entry.detail,
    prevHash: entry.prevHash,
  });
  return sha256Hex(canonical);
}

export function verifyAuditChain(audit: ApprovalAuditEntry[]): boolean {
  let expectedPrev = GENESIS_HASH;
  for (const entry of audit) {
    if (entry.prevHash !== expectedPrev) return false;
    const computed = computeAuditHash({
      seq: entry.seq,
      at: entry.at,
      action: entry.action,
      actor: entry.actor,
      approvalId: entry.approvalId,
      detail: entry.detail,
      prevHash: entry.prevHash,
    });
    if (computed !== entry.hash) return false;
    expectedPrev = entry.hash;
  }
  return true;
}

function toPublicRecord(record: OpsActionRecord, nowMs: number): PublicOpsActionRecord {
  const expired =
    record.status === 'approved' &&
    record.tokenExpiresAt !== null &&
    Date.parse(record.tokenExpiresAt) <= nowMs;
  const { tokenHash, ...rest } = record;
  return {
    ...rest,
    status: expired ? 'expired' : record.status,
    hasActiveToken: Boolean(tokenHash) && record.status === 'approved' && !expired,
  };
}

function sanitizePayload(
  raw?: Record<string, string | number | boolean | null>,
): Record<string, string | number | boolean | null> {
  if (!raw || typeof raw !== 'object') return {};
  const clean: Record<string, string | number | boolean | null> = {};
  const entries = Object.entries(raw).slice(0, 12);
  for (const [k, v] of entries) {
    const key = k.trim().slice(0, 48);
    if (!key) continue;
    if (v === null || typeof v === 'boolean' || typeof v === 'number') {
      clean[key] = typeof v === 'number' && !Number.isFinite(v) ? null : v;
    } else if (typeof v === 'string') {
      clean[key] = v.slice(0, 320);
    }
  }
  return clean;
}

function executeSafeHandler(record: OpsActionRecord): string {
  const ref = record.targetRef || record.id;
  switch (record.kind) {
    case 'gate_followup_note':
      return `Logged follow-up note for ${ref} (no external send).`;
    case 'compliance_checklist_task':
      return `Queued compliance checklist task for ${ref}.`;
    case 'material_reorder_alert':
      return `Recorded material reorder review alert for ${ref} (owner review required before PO).`;
    case 'vendor_rfq_followup':
      return `Prepared vendor RFQ follow-up draft for ${ref} (ready to send manually via Workspace).`;
    case 'collection_reminder_draft':
      return `Prepared collection reminder draft for ${ref} (G4 manual dispatch only — zero silent send).`;
  }
}

export class OpsApprovalEngine {
  private state: PersistedApprovalsState;
  private readonly persistPath: string | null;
  private readonly now: () => number;
  private readonly ttlMs: number;

  constructor(options: { persistPath?: string | null; now?: () => number; ttlMs?: number } = {}) {
    this.persistPath = options.persistPath === undefined ? resolve('data/ops-approvals.json') : options.persistPath;
    this.now = options.now ?? (() => Date.now());
    this.ttlMs = Math.max(60_000, options.ttlMs ?? DEFAULT_TOKEN_TTL_MS);
    this.state = {
      version: 1,
      pauseAll: false,
      actions: [],
      audit: [],
    };
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    if (!this.persistPath || !existsSync(this.persistPath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.persistPath, 'utf8')) as Partial<PersistedApprovalsState>;
      if (raw && raw.version === 1 && Array.isArray(raw.actions) && Array.isArray(raw.audit)) {
        this.state = {
          version: 1,
          pauseAll: Boolean(raw.pauseAll),
          actions: raw.actions.slice(0, MAX_ACTIONS),
          audit: raw.audit.slice(-MAX_AUDIT),
        };
      }
    } catch {
      // Ignore corrupt/unreadable state files; start clean
    }
  }

  private saveToDisk(): void {
    if (!this.persistPath) return;
    try {
      const dir = dirname(this.persistPath);
      mkdirSync(dir, { recursive: true });
      const tmp = `${this.persistPath}.tmp-${process.pid}`;
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      renameSync(tmp, this.persistPath);
    } catch {
      // Read-only filesystem fallback: keep in-memory state working
    }
  }

  private appendAudit(
    action: ApprovalAuditEntry['action'],
    actor: string,
    approvalId: string | null,
    detail: string,
  ): ApprovalAuditEntry {
    const prev = this.state.audit[this.state.audit.length - 1];
    const base: Omit<ApprovalAuditEntry, 'hash'> = {
      seq: prev ? prev.seq + 1 : 1,
      at: new Date(this.now()).toISOString(),
      action,
      actor: actor.trim().slice(0, 64) || 'owner',
      approvalId,
      detail: detail.slice(0, 280),
      prevHash: prev ? prev.hash : GENESIS_HASH,
    };
    const entry: ApprovalAuditEntry = {
      ...base,
      hash: computeAuditHash(base),
    };
    this.state.audit.push(entry);
    if (this.state.audit.length > MAX_AUDIT) {
      this.state.audit = this.state.audit.slice(-MAX_AUDIT);
    }
    return entry;
  }

  private expireStale(nowMs: number): boolean {
    let changed = false;
    for (const action of this.state.actions) {
      if (
        action.status === 'approved' &&
        action.tokenExpiresAt !== null &&
        Date.parse(action.tokenExpiresAt) <= nowMs
      ) {
        action.status = 'expired';
        action.tokenHash = null;
        changed = true;
      }
    }
    return changed;
  }

  getSnapshot(): ApprovalsSnapshot {
    const nowMs = this.now();
    if (this.expireStale(nowMs)) this.saveToDisk();
    const publicActions = this.state.actions.map((a) => toPublicRecord(a, nowMs));
    const summary = {
      pending: 0,
      approved: 0,
      executed: 0,
      rejected: 0,
      revoked: 0,
      expired: 0,
    };
    for (const item of publicActions) {
      summary[item.status] += 1;
    }
    return {
      pauseAll: this.state.pauseAll,
      summary,
      actions: publicActions,
      audit: [...this.state.audit].reverse().slice(0, 40),
      chainValid: verifyAuditChain(this.state.audit),
    };
  }

  getAuditReport(): { audit: ApprovalAuditEntry[]; chainValid: boolean; count: number } {
    return {
      audit: [...this.state.audit],
      chainValid: verifyAuditChain(this.state.audit),
      count: this.state.audit.length,
    };
  }

  propose(input: ProposeOpsActionInput): PublicOpsActionRecord {
    const nowMs = this.now();
    const meta = KIND_DEFAULTS[input.kind];
    const gate = input.gate ?? meta.gate;
    const record: OpsActionRecord = {
      id: `act_${nowMs.toString(36)}_${randomBytes(3).toString('hex')}`,
      kind: input.kind,
      title: input.title.trim().slice(0, 140),
      summary: input.summary.trim().slice(0, 400),
      targetRef: (input.targetRef ?? '').trim().slice(0, 80),
      gate,
      risk: meta.risk,
      payload: sanitizePayload(input.payload),
      proposedBy: (input.proposedBy ?? 'flux').trim().slice(0, 64) || 'flux',
      proposedAt: new Date(nowMs).toISOString(),
      status: 'pending',
      approvedBy: null,
      approvedAt: null,
      tokenExpiresAt: null,
      tokenHash: null,
      executedAt: null,
      executionResult: null,
      rejectedBy: null,
      rejectedReason: null,
    };
    this.state.actions.unshift(record);
    if (this.state.actions.length > MAX_ACTIONS) {
      this.state.actions.length = MAX_ACTIONS;
    }
    this.appendAudit('proposed', record.proposedBy, record.id, `[${record.gate}] ${record.title}`);
    this.saveToDisk();
    return toPublicRecord(record, nowMs);
  }

  approve(
    id: string,
    actor = 'owner',
  ): { ok: true; record: PublicOpsActionRecord; approvalToken: string } | { ok: false; code: string; message: string } {
    const nowMs = this.now();
    this.expireStale(nowMs);
    if (this.state.pauseAll) {
      this.appendAudit('denied', actor, id, 'Approval blocked because kill switch is active.');
      this.saveToDisk();
      return { ok: false, code: 'KILL_SWITCH_ACTIVE', message: 'Resume agents before approving actions.' };
    }
    const record = this.state.actions.find((a) => a.id === id);
    if (!record) return { ok: false, code: 'NOT_FOUND', message: 'Action not found.' };
    if (record.status !== 'pending') {
      return { ok: false, code: 'INVALID_STATE', message: `Action is already ${record.status}.` };
    }
    const approvalToken = randomBytes(16).toString('hex');
    record.status = 'approved';
    record.approvedBy = actor.trim().slice(0, 64) || 'owner';
    record.approvedAt = new Date(nowMs).toISOString();
    record.tokenExpiresAt = new Date(nowMs + this.ttlMs).toISOString();
    record.tokenHash = sha256Hex(approvalToken);
    this.appendAudit('approved', record.approvedBy, record.id, `[${record.gate}] Single-use token issued.`);
    this.saveToDisk();
    return { ok: true, record: toPublicRecord(record, nowMs), approvalToken };
  }

  reject(
    id: string,
    actor = 'owner',
    reason = '',
  ): { ok: true; record: PublicOpsActionRecord } | { ok: false; code: string; message: string } {
    const nowMs = this.now();
    const record = this.state.actions.find((a) => a.id === id);
    if (!record) return { ok: false, code: 'NOT_FOUND', message: 'Action not found.' };
    if (record.status !== 'pending' && record.status !== 'approved') {
      return { ok: false, code: 'INVALID_STATE', message: `Action is already ${record.status}.` };
    }
    record.status = 'rejected';
    record.tokenHash = null;
    record.tokenExpiresAt = null;
    record.rejectedBy = actor.trim().slice(0, 64) || 'owner';
    record.rejectedReason = reason.trim().slice(0, 200) || null;
    this.appendAudit('rejected', record.rejectedBy, record.id, record.rejectedReason || 'Rejected by owner.');
    this.saveToDisk();
    return { ok: true, record: toPublicRecord(record, nowMs) };
  }

  execute(
    id: string,
    approvalToken: string,
    actor = 'owner',
  ): { ok: true; record: PublicOpsActionRecord } | { ok: false; code: string; message: string } {
    const nowMs = this.now();
    this.expireStale(nowMs);
    if (this.state.pauseAll) {
      this.appendAudit('denied', actor, id, 'Execution blocked because kill switch is active.');
      this.saveToDisk();
      return { ok: false, code: 'KILL_SWITCH_ACTIVE', message: 'Execution blocked while kill switch is active.' };
    }
    const record = this.state.actions.find((a) => a.id === id);
    if (!record) return { ok: false, code: 'NOT_FOUND', message: 'Action not found.' };
    if (record.status !== 'approved' || !record.tokenHash) {
      this.appendAudit('denied', actor, id, `DENY — Missing valid approval (status: ${record.status}).`);
      this.saveToDisk();
      return { ok: false, code: 'APPROVAL_REQUIRED', message: `Action requires active approval (status: ${record.status}).` };
    }
    const providedHash = sha256Hex(String(approvalToken || '').trim());
    if (providedHash !== record.tokenHash) {
      this.appendAudit('denied', actor, id, 'DENY — Single-use approval token mismatch.');
      this.saveToDisk();
      return { ok: false, code: 'INVALID_TOKEN', message: 'Approval token is invalid or already consumed.' };
    }
    // Consume single-use token atomically before reporting execution
    record.tokenHash = null;
    record.tokenExpiresAt = null;
    record.status = 'executed';
    record.executedAt = new Date(nowMs).toISOString();
    record.executionResult = executeSafeHandler(record);
    this.appendAudit('executed', actor, record.id, `[${record.gate}] ${record.executionResult}`);
    this.saveToDisk();
    return { ok: true, record: toPublicRecord(record, nowMs) };
  }

  setPaused(paused: boolean, actor = 'owner'): ApprovalsSnapshot {
    this.state.pauseAll = paused;
    this.appendAudit(paused ? 'paused' : 'resumed', actor, null, paused ? 'Global kill switch engaged.' : 'Global kill switch cleared.');
    this.saveToDisk();
    return this.getSnapshot();
  }

  revokeAllPending(actor = 'owner'): { revokedCount: number; snapshot: ApprovalsSnapshot } {
    let revokedCount = 0;
    for (const action of this.state.actions) {
      if (action.status === 'pending' || action.status === 'approved') {
        action.status = 'revoked';
        action.tokenHash = null;
        action.tokenExpiresAt = null;
        revokedCount += 1;
      }
    }
    this.appendAudit('revoked', actor, null, `Revoked ${revokedCount} pending/approved action(s).`);
    this.saveToDisk();
    return { revokedCount, snapshot: this.getSnapshot() };
  }
}

let defaultEngine: OpsApprovalEngine | null = null;

export function getOpsApprovalEngine(): OpsApprovalEngine {
  if (!defaultEngine) {
    defaultEngine = new OpsApprovalEngine();
  }
  return defaultEngine;
}
