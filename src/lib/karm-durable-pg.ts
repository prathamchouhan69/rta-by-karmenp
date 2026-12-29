/**
 * Durable PostgreSQL / Neon Free store for KARM OS operational state:
 * - Revoked auth tokens & sign-out-everywhere epoch
 * - IST security & action audit log (Asia/Kolkata, device_id, route)
 * - Workspace records: tasks, goals, notes, slash_commands, briefing_schedules (with soft-delete Undo)
 * - Flux action history & preview/confirm/execute/undo approval records
 *
 * Strictly zero local Zoho money caching — Zoho ledger stays read-through only.
 * Gracefully falls back to an atomic local JSON store when DATABASE_URL is not configured.
 */
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Pool } from 'pg';
import { createPool, isPostgresConfigured } from '../db/index.ts';
import { sanitizeTextForAi } from './ai-privacy-guard.ts';

export type WorkspaceRecordKind =
  | 'task'
  | 'goal'
  | 'note'
  | 'slash_command'
  | 'briefing_schedule';

export type FluxActionTarget = 'karm' | 'zoho';
export type FluxActionOp = 'create' | 'edit' | 'delete';
export type FluxActionStatus = 'preview' | 'executed' | 'undone' | 'cancelled';

export interface SecurityAuditEntry {
  id: string;
  timeUtc: string;
  timeIst: string;
  deviceId: string;
  route: string;
  actor: string;
  action: string;
  resource: string;
  result: string;
  summary: string;
}

export interface WorkspaceRecord {
  id: string;
  kind: WorkspaceRecordKind;
  ownerKey: string;
  title: string;
  status: string;
  data: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface FluxActionRecord {
  id: string;
  actorKey: string;
  targetSystem: FluxActionTarget;
  operation: FluxActionOp;
  resourceKind: WorkspaceRecordKind | 'zoho_draft';
  resourceId: string | null;
  summary: string;
  status: FluxActionStatus;
  requiresApproval: boolean;
  approvalTokenHash: string | null;
  preview: Record<string, unknown>;
  beforeState: Record<string, unknown> | null;
  afterState: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface DefaultSlashCommandSeed {
  command: string;
  label: string;
  prompt: string;
  language: 'en' | 'hi' | 'auto';
}

export const BUILTIN_SLASH_COMMANDS: readonly DefaultSlashCommandSeed[] = [
  { command: '/brief', label: 'Daily Briefing', prompt: 'Give me today’s KARM priority briefing in 5 concise bullets.', language: 'en' },
  { command: '/overdue', label: 'Overdue Follow-ups', prompt: 'Draft a polite payment reminder WhatsApp message for overdue receivables.', language: 'en' },
  { command: '/gst', label: 'GST Check', prompt: 'List the GST checks needed before finalizing an intra-state vs inter-state construction invoice.', language: 'en' },
  { command: '/hindi', label: 'Hindi Summary', prompt: 'आज के मुख्य व्यावसायिक कार्यों और फॉलो-अप का सरल हिंदी में सारांश दें।', language: 'hi' },
  { command: '/task', label: 'Create Task', prompt: 'Create a task:', language: 'auto' },
  { command: '/goal', label: 'Create Goal', prompt: 'Create a goal:', language: 'auto' },
  { command: '/note', label: 'Save Note', prompt: 'Save a note:', language: 'auto' },
];

export function formatIstTimestamp(date: Date = new Date()): string {
  try {
    return (
      new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
        .format(date)
        .replace(', ', 'T') + '+05:30'
    );
  } catch {
    return date.toISOString();
  }
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function sanitizeJsonObject(input: Record<string, unknown> | null | undefined): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (typeof val === 'string') {
      cleaned[key] = sanitizeTextForAi(val).sanitizedText;
    } else if (typeof val === 'number' || typeof val === 'boolean' || val === null) {
      cleaned[key] = val;
    } else if (Array.isArray(val)) {
      cleaned[key] = val.slice(0, 50).map((item) =>
        typeof item === 'string' ? sanitizeTextForAi(item).sanitizedText : item,
      );
    } else if (typeof val === 'object') {
      cleaned[key] = sanitizeJsonObject(val as Record<string, unknown>);
    }
  }
  return cleaned;
}

export interface KarmDurableStore {
  readonly backend: 'postgres' | 'file';
  recordAudit(entry: Omit<SecurityAuditEntry, 'id' | 'timeUtc' | 'timeIst'>): Promise<SecurityAuditEntry>;
  listAudit(limit?: number): Promise<SecurityAuditEntry[]>;
  revokeToken(jti: string, expiresAtSec: number): Promise<void>;
  isTokenRevoked(jti: string, issuedAtSec: number): Promise<boolean>;
  revokeAllBefore(epochSec: number): Promise<void>;
  listRecords(kind: WorkspaceRecordKind, ownerKey?: string, includeDeleted?: boolean): Promise<WorkspaceRecord[]>;
  getRecord(id: string): Promise<WorkspaceRecord | null>;
  createRecord(input: {
    kind: WorkspaceRecordKind;
    ownerKey: string;
    title: string;
    status?: string;
    data?: Record<string, unknown>;
  }): Promise<WorkspaceRecord>;
  updateRecord(
    id: string,
    patch: { title?: string; status?: string; data?: Record<string, unknown>; deletedAt?: string | null },
  ): Promise<WorkspaceRecord | null>;
  softDeleteRecord(id: string): Promise<WorkspaceRecord | null>;
  restoreRecord(id: string): Promise<WorkspaceRecord | null>;
  createActionPreview(input: {
    actorKey: string;
    targetSystem: FluxActionTarget;
    operation: FluxActionOp;
    resourceKind: WorkspaceRecordKind | 'zoho_draft';
    resourceId?: string | null;
    summary: string;
    preview: Record<string, unknown>;
    beforeState?: Record<string, unknown> | null;
  }): Promise<{ action: FluxActionRecord; approvalToken: string }>;
  getAction(id: string): Promise<FluxActionRecord | null>;
  listActions(actorKey?: string, limit?: number): Promise<FluxActionRecord[]>;
  markActionStatus(
    id: string,
    status: FluxActionStatus,
    afterState?: Record<string, unknown> | null,
  ): Promise<FluxActionRecord | null>;
}

export class PostgresKarmDurableStore implements KarmDurableStore {
  readonly backend = 'postgres' as const;
  private readonly pool: Pool;
  private ready = false;
  private initPromise: Promise<void> | null = null;

  constructor(pool?: Pool) {
    this.pool = pool ?? createPool();
  }

  private async ensureSchema(): Promise<void> {
    if (this.ready) return;
    if (!this.initPromise) {
      this.initPromise = (async () => {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS karm_security_audit (
            id TEXT PRIMARY KEY,
            time_utc TIMESTAMPTZ NOT NULL,
            time_ist TEXT NOT NULL,
            device_id TEXT NOT NULL,
            route TEXT NOT NULL,
            actor TEXT NOT NULL,
            action TEXT NOT NULL,
            resource TEXT NOT NULL,
            result TEXT NOT NULL,
            summary TEXT NOT NULL
          );
        `);
        await this.pool.query(`
          CREATE INDEX IF NOT EXISTS idx_karm_security_audit_time
          ON karm_security_audit (time_utc DESC);
        `);
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS karm_revoked_tokens (
            jti TEXT PRIMARY KEY,
            expires_at_sec BIGINT NOT NULL,
            revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS karm_revocation_meta (
            id TEXT PRIMARY KEY,
            revoked_before_sec BIGINT NOT NULL DEFAULT 0,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS karm_workspace_records (
            id TEXT PRIMARY KEY,
            kind TEXT NOT NULL,
            owner_key TEXT NOT NULL,
            title TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'open',
            data JSONB NOT NULL DEFAULT '{}'::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            deleted_at TIMESTAMPTZ
          );
        `);
        await this.pool.query(`
          CREATE INDEX IF NOT EXISTS idx_karm_workspace_records_kind
          ON karm_workspace_records (kind, updated_at DESC);
        `);
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS karm_flux_actions (
            id TEXT PRIMARY KEY,
            actor_key TEXT NOT NULL,
            target_system TEXT NOT NULL,
            operation TEXT NOT NULL,
            resource_kind TEXT NOT NULL,
            resource_id TEXT,
            summary TEXT NOT NULL,
            status TEXT NOT NULL,
            requires_approval BOOLEAN NOT NULL DEFAULT TRUE,
            approval_token_hash TEXT,
            preview JSONB NOT NULL DEFAULT '{}'::jsonb,
            before_state JSONB,
            after_state JSONB,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        await this.pool.query(`
          CREATE INDEX IF NOT EXISTS idx_karm_flux_actions_time
          ON karm_flux_actions (created_at DESC);
        `);
        this.ready = true;
      })().catch((err) => {
        this.initPromise = null;
        throw err;
      });
    }
    await this.initPromise;
  }

  async recordAudit(entry: Omit<SecurityAuditEntry, 'id' | 'timeUtc' | 'timeIst'>): Promise<SecurityAuditEntry> {
    await this.ensureSchema();
    const now = new Date();
    const record: SecurityAuditEntry = {
      id: `aud_${randomUUID()}`,
      timeUtc: now.toISOString(),
      timeIst: formatIstTimestamp(now),
      deviceId: (entry.deviceId || 'web').slice(0, 64),
      route: (entry.route || 'unknown').slice(0, 200),
      actor: (entry.actor || 'anonymous').slice(0, 120),
      action: (entry.action || 'unknown').slice(0, 80),
      resource: (entry.resource || 'system').slice(0, 120),
      result: (entry.result || 'ok').slice(0, 40),
      summary: sanitizeTextForAi(entry.summary || '').sanitizedText.slice(0, 500),
    };
    await this.pool.query(
      `INSERT INTO karm_security_audit
       (id, time_utc, time_ist, device_id, route, actor, action, resource, result, summary)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        record.id, record.timeUtc, record.timeIst, record.deviceId, record.route,
        record.actor, record.action, record.resource, record.result, record.summary,
      ],
    );
    return record;
  }

  async listAudit(limit = 100): Promise<SecurityAuditEntry[]> {
    await this.ensureSchema();
    const safeLimit = Math.min(500, Math.max(1, limit));
    const { rows } = await this.pool.query<{
      id: string; time_utc: Date | string; time_ist: string; device_id: string;
      route: string; actor: string; action: string; resource: string; result: string; summary: string;
    }>(
      `SELECT id, time_utc, time_ist, device_id, route, actor, action, resource, result, summary
       FROM karm_security_audit ORDER BY time_utc DESC LIMIT $1`,
      [safeLimit],
    );
    return rows.map((r) => ({
      id: r.id,
      timeUtc: r.time_utc instanceof Date ? r.time_utc.toISOString() : String(r.time_utc),
      timeIst: r.time_ist,
      deviceId: r.device_id,
      route: r.route,
      actor: r.actor,
      action: r.action,
      resource: r.resource,
      result: r.result,
      summary: r.summary,
    }));
  }

  async revokeToken(jti: string, expiresAtSec: number): Promise<void> {
    await this.ensureSchema();
    await this.pool.query(
      `INSERT INTO karm_revoked_tokens (jti, expires_at_sec)
       VALUES ($1, $2)
       ON CONFLICT (jti) DO UPDATE SET expires_at_sec = EXCLUDED.expires_at_sec`,
      [jti, expiresAtSec],
    );
  }

  async isTokenRevoked(jti: string, issuedAtSec: number): Promise<boolean> {
    await this.ensureSchema();
    const [tok, meta] = await Promise.all([
      this.pool.query<{ jti: string }>('SELECT jti FROM karm_revoked_tokens WHERE jti = $1', [jti]),
      this.pool.query<{ revoked_before_sec: string }>(
        "SELECT revoked_before_sec FROM karm_revocation_meta WHERE id = 'global'",
      ),
    ]);
    const before = Number(meta.rows[0]?.revoked_before_sec || 0);
    if (issuedAtSec < before) return true;
    return tok.rows.length > 0;
  }

  async revokeAllBefore(epochSec: number): Promise<void> {
    await this.ensureSchema();
    await this.pool.query(
      `INSERT INTO karm_revocation_meta (id, revoked_before_sec, updated_at)
       VALUES ('global', $1, NOW())
       ON CONFLICT (id) DO UPDATE SET revoked_before_sec = GREATEST(karm_revocation_meta.revoked_before_sec, EXCLUDED.revoked_before_sec), updated_at = NOW()`,
      [epochSec],
    );
  }

  private mapRecord(r: {
    id: string; kind: WorkspaceRecordKind; owner_key: string; title: string; status: string;
    data: Record<string, unknown>; created_at: Date | string; updated_at: Date | string; deleted_at: Date | string | null;
  }): WorkspaceRecord {
    return {
      id: r.id,
      kind: r.kind,
      ownerKey: r.owner_key,
      title: r.title,
      status: r.status,
      data: r.data ?? {},
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
      deletedAt: r.deleted_at ? (r.deleted_at instanceof Date ? r.deleted_at.toISOString() : String(r.deleted_at)) : null,
    };
  }

  async listRecords(kind: WorkspaceRecordKind, ownerKey?: string, includeDeleted = false): Promise<WorkspaceRecord[]> {
    await this.ensureSchema();
    const clauses = ['kind = $1'];
    const params: unknown[] = [kind];
    if (ownerKey) {
      params.push(ownerKey);
      clauses.push(`owner_key = $${params.length}`);
    }
    if (!includeDeleted) {
      clauses.push('deleted_at IS NULL');
    }
    const { rows } = await this.pool.query(
      `SELECT id, kind, owner_key, title, status, data, created_at, updated_at, deleted_at
       FROM karm_workspace_records WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC LIMIT 200`,
      params,
    );
    return rows.map((r) => this.mapRecord(r));
  }

  async getRecord(id: string): Promise<WorkspaceRecord | null> {
    await this.ensureSchema();
    const { rows } = await this.pool.query(
      `SELECT id, kind, owner_key, title, status, data, created_at, updated_at, deleted_at
       FROM karm_workspace_records WHERE id = $1`,
      [id],
    );
    return rows[0] ? this.mapRecord(rows[0]) : null;
  }

  async createRecord(input: {
    kind: WorkspaceRecordKind;
    ownerKey: string;
    title: string;
    status?: string;
    data?: Record<string, unknown>;
  }): Promise<WorkspaceRecord> {
    await this.ensureSchema();
    const id = `${input.kind.slice(0, 3)}_${randomUUID()}`;
    const now = new Date().toISOString();
    const safeTitle = sanitizeTextForAi(input.title).sanitizedText.slice(0, 200);
    const safeData = sanitizeJsonObject(input.data);
    const status = (input.status || 'open').slice(0, 40);
    const { rows } = await this.pool.query(
      `INSERT INTO karm_workspace_records (id, kind, owner_key, title, status, data, created_at, updated_at, deleted_at)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$7,NULL)
       RETURNING id, kind, owner_key, title, status, data, created_at, updated_at, deleted_at`,
      [id, input.kind, input.ownerKey, safeTitle, status, JSON.stringify(safeData), now],
    );
    return this.mapRecord(rows[0]);
  }

  async updateRecord(
    id: string,
    patch: { title?: string; status?: string; data?: Record<string, unknown>; deletedAt?: string | null },
  ): Promise<WorkspaceRecord | null> {
    await this.ensureSchema();
    const existing = await this.getRecord(id);
    if (!existing) return null;
    const nextTitle = patch.title !== undefined ? sanitizeTextForAi(patch.title).sanitizedText.slice(0, 200) : existing.title;
    const nextStatus = patch.status !== undefined ? patch.status.slice(0, 40) : existing.status;
    const nextData = patch.data !== undefined ? { ...existing.data, ...sanitizeJsonObject(patch.data) } : existing.data;
    const nextDeleted = patch.deletedAt !== undefined ? patch.deletedAt : existing.deletedAt;
    const now = new Date().toISOString();
    const { rows } = await this.pool.query(
      `UPDATE karm_workspace_records
       SET title = $2, status = $3, data = $4::jsonb, deleted_at = $5, updated_at = $6
       WHERE id = $1
       RETURNING id, kind, owner_key, title, status, data, created_at, updated_at, deleted_at`,
      [id, nextTitle, nextStatus, JSON.stringify(nextData), nextDeleted, now],
    );
    return rows[0] ? this.mapRecord(rows[0]) : null;
  }

  async softDeleteRecord(id: string): Promise<WorkspaceRecord | null> {
    return this.updateRecord(id, { deletedAt: new Date().toISOString(), status: 'deleted' });
  }

  async restoreRecord(id: string): Promise<WorkspaceRecord | null> {
    return this.updateRecord(id, { deletedAt: null, status: 'open' });
  }

  private mapAction(r: {
    id: string; actor_key: string; target_system: FluxActionTarget; operation: FluxActionOp;
    resource_kind: WorkspaceRecordKind | 'zoho_draft'; resource_id: string | null; summary: string;
    status: FluxActionStatus; requires_approval: boolean; approval_token_hash: string | null;
    preview: Record<string, unknown>; before_state: Record<string, unknown> | null;
    after_state: Record<string, unknown> | null; created_at: Date | string; updated_at: Date | string;
  }): FluxActionRecord {
    return {
      id: r.id,
      actorKey: r.actor_key,
      targetSystem: r.target_system,
      operation: r.operation,
      resourceKind: r.resource_kind,
      resourceId: r.resource_id,
      summary: r.summary,
      status: r.status,
      requiresApproval: Boolean(r.requires_approval),
      approvalTokenHash: r.approval_token_hash,
      preview: r.preview ?? {},
      beforeState: r.before_state ?? null,
      afterState: r.after_state ?? null,
      createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
      updatedAt: r.updated_at instanceof Date ? r.updated_at.toISOString() : String(r.updated_at),
    };
  }

  async createActionPreview(input: {
    actorKey: string;
    targetSystem: FluxActionTarget;
    operation: FluxActionOp;
    resourceKind: WorkspaceRecordKind | 'zoho_draft';
    resourceId?: string | null;
    summary: string;
    preview: Record<string, unknown>;
    beforeState?: Record<string, unknown> | null;
  }): Promise<{ action: FluxActionRecord; approvalToken: string }> {
    await this.ensureSchema();
    const id = `act_${randomUUID()}`;
    const approvalToken = randomUUID().replace(/-/g, '');
    const now = new Date().toISOString();
    const safeSummary = sanitizeTextForAi(input.summary).sanitizedText.slice(0, 300);
    const safePreview = sanitizeJsonObject(input.preview);
    const safeBefore = input.beforeState ? sanitizeJsonObject(input.beforeState) : null;
    const { rows } = await this.pool.query(
      `INSERT INTO karm_flux_actions
       (id, actor_key, target_system, operation, resource_kind, resource_id, summary, status, requires_approval, approval_token_hash, preview, before_state, after_state, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'preview',TRUE,$8,$9::jsonb,$10::jsonb,NULL,$11,$11)
       RETURNING *`,
      [
        id, input.actorKey, input.targetSystem, input.operation, input.resourceKind,
        input.resourceId ?? null, safeSummary, hashToken(approvalToken),
        JSON.stringify(safePreview), safeBefore ? JSON.stringify(safeBefore) : null, now,
      ],
    );
    return { action: this.mapAction(rows[0]), approvalToken };
  }

  async getAction(id: string): Promise<FluxActionRecord | null> {
    await this.ensureSchema();
    const { rows } = await this.pool.query('SELECT * FROM karm_flux_actions WHERE id = $1', [id]);
    return rows[0] ? this.mapAction(rows[0]) : null;
  }

  async listActions(actorKey?: string, limit = 50): Promise<FluxActionRecord[]> {
    await this.ensureSchema();
    const safeLimit = Math.min(200, Math.max(1, limit));
    const { rows } = actorKey
      ? await this.pool.query('SELECT * FROM karm_flux_actions WHERE actor_key = $1 ORDER BY created_at DESC LIMIT $2', [actorKey, safeLimit])
      : await this.pool.query('SELECT * FROM karm_flux_actions ORDER BY created_at DESC LIMIT $1', [safeLimit]);
    return rows.map((r) => this.mapAction(r));
  }

  async markActionStatus(
    id: string,
    status: FluxActionStatus,
    afterState?: Record<string, unknown> | null,
  ): Promise<FluxActionRecord | null> {
    await this.ensureSchema();
    const now = new Date().toISOString();
    const safeAfter = afterState !== undefined ? (afterState ? sanitizeJsonObject(afterState) : null) : undefined;
    const { rows } = safeAfter !== undefined
      ? await this.pool.query(
          'UPDATE karm_flux_actions SET status = $2, after_state = $3::jsonb, updated_at = $4 WHERE id = $1 RETURNING *',
          [id, status, safeAfter ? JSON.stringify(safeAfter) : null, now],
        )
      : await this.pool.query(
          'UPDATE karm_flux_actions SET status = $2, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, status, now],
        );
    return rows[0] ? this.mapAction(rows[0]) : null;
  }
}

interface FileStoreSnapshot {
  audit: SecurityAuditEntry[];
  revokedJtis: Record<string, number>;
  revokedBeforeSec: number;
  records: WorkspaceRecord[];
  actions: FluxActionRecord[];
}

export class FileKarmDurableStore implements KarmDurableStore {
  readonly backend = 'file' as const;
  private readonly filePath: string;
  private state: FileStoreSnapshot;

  constructor(filePath?: string) {
    this.filePath = filePath ?? resolve(process.cwd(), 'data', 'karm-durable-state.json');
    this.state = this.load();
  }

  private load(): FileStoreSnapshot {
    try {
      if (existsSync(this.filePath)) {
        const parsed = JSON.parse(readFileSync(this.filePath, 'utf8')) as Partial<FileStoreSnapshot>;
        return {
          audit: Array.isArray(parsed.audit) ? parsed.audit : [],
          revokedJtis: parsed.revokedJtis && typeof parsed.revokedJtis === 'object' ? parsed.revokedJtis : {},
          revokedBeforeSec: typeof parsed.revokedBeforeSec === 'number' ? parsed.revokedBeforeSec : 0,
          records: Array.isArray(parsed.records) ? parsed.records : [],
          actions: Array.isArray(parsed.actions) ? parsed.actions : [],
        };
      }
    } catch {
      /* start fresh */
    }
    return { audit: [], revokedJtis: {}, revokedBeforeSec: 0, records: [], actions: [] };
  }

  private persist(): void {
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      const tmp = `${this.filePath}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
      renameSync(tmp, this.filePath);
    } catch {
      /* non-fatal in read-only sandbox */
    }
  }

  async recordAudit(entry: Omit<SecurityAuditEntry, 'id' | 'timeUtc' | 'timeIst'>): Promise<SecurityAuditEntry> {
    const now = new Date();
    const record: SecurityAuditEntry = {
      id: `aud_${randomUUID()}`,
      timeUtc: now.toISOString(),
      timeIst: formatIstTimestamp(now),
      deviceId: (entry.deviceId || 'web').slice(0, 64),
      route: (entry.route || 'unknown').slice(0, 200),
      actor: (entry.actor || 'anonymous').slice(0, 120),
      action: (entry.action || 'unknown').slice(0, 80),
      resource: (entry.resource || 'system').slice(0, 120),
      result: (entry.result || 'ok').slice(0, 40),
      summary: sanitizeTextForAi(entry.summary || '').sanitizedText.slice(0, 500),
    };
    this.state.audit.unshift(record);
    this.state.audit.length = Math.min(this.state.audit.length, 2000);
    this.persist();
    return record;
  }

  async listAudit(limit = 100): Promise<SecurityAuditEntry[]> {
    return this.state.audit.slice(0, Math.min(500, Math.max(1, limit)));
  }

  async revokeToken(jti: string, expiresAtSec: number): Promise<void> {
    this.state.revokedJtis[jti] = expiresAtSec;
    this.persist();
  }

  async isTokenRevoked(jti: string, issuedAtSec: number): Promise<boolean> {
    if (issuedAtSec < this.state.revokedBeforeSec) return true;
    return Boolean(this.state.revokedJtis[jti]);
  }

  async revokeAllBefore(epochSec: number): Promise<void> {
    if (epochSec > this.state.revokedBeforeSec) {
      this.state.revokedBeforeSec = epochSec;
      this.state.revokedJtis = {};
      this.persist();
    }
  }

  async listRecords(kind: WorkspaceRecordKind, ownerKey?: string, includeDeleted = false): Promise<WorkspaceRecord[]> {
    return this.state.records
      .filter((r) => r.kind === kind && (!ownerKey || r.ownerKey === ownerKey) && (includeDeleted || !r.deletedAt))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, 200);
  }

  async getRecord(id: string): Promise<WorkspaceRecord | null> {
    return this.state.records.find((r) => r.id === id) ?? null;
  }

  async createRecord(input: {
    kind: WorkspaceRecordKind;
    ownerKey: string;
    title: string;
    status?: string;
    data?: Record<string, unknown>;
  }): Promise<WorkspaceRecord> {
    const now = new Date().toISOString();
    const record: WorkspaceRecord = {
      id: `${input.kind.slice(0, 3)}_${randomUUID()}`,
      kind: input.kind,
      ownerKey: input.ownerKey,
      title: sanitizeTextForAi(input.title).sanitizedText.slice(0, 200),
      status: (input.status || 'open').slice(0, 40),
      data: sanitizeJsonObject(input.data),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    this.state.records.unshift(record);
    this.persist();
    return record;
  }

  async updateRecord(
    id: string,
    patch: { title?: string; status?: string; data?: Record<string, unknown>; deletedAt?: string | null },
  ): Promise<WorkspaceRecord | null> {
    const idx = this.state.records.findIndex((r) => r.id === id);
    if (idx === -1) return null;
    const prev = this.state.records[idx]!;
    const next: WorkspaceRecord = {
      ...prev,
      title: patch.title !== undefined ? sanitizeTextForAi(patch.title).sanitizedText.slice(0, 200) : prev.title,
      status: patch.status !== undefined ? patch.status.slice(0, 40) : prev.status,
      data: patch.data !== undefined ? { ...prev.data, ...sanitizeJsonObject(patch.data) } : prev.data,
      deletedAt: patch.deletedAt !== undefined ? patch.deletedAt : prev.deletedAt,
      updatedAt: new Date().toISOString(),
    };
    this.state.records[idx] = next;
    this.persist();
    return next;
  }

  async softDeleteRecord(id: string): Promise<WorkspaceRecord | null> {
    return this.updateRecord(id, { deletedAt: new Date().toISOString(), status: 'deleted' });
  }

  async restoreRecord(id: string): Promise<WorkspaceRecord | null> {
    return this.updateRecord(id, { deletedAt: null, status: 'open' });
  }

  async createActionPreview(input: {
    actorKey: string;
    targetSystem: FluxActionTarget;
    operation: FluxActionOp;
    resourceKind: WorkspaceRecordKind | 'zoho_draft';
    resourceId?: string | null;
    summary: string;
    preview: Record<string, unknown>;
    beforeState?: Record<string, unknown> | null;
  }): Promise<{ action: FluxActionRecord; approvalToken: string }> {
    const approvalToken = randomUUID().replace(/-/g, '');
    const now = new Date().toISOString();
    const action: FluxActionRecord = {
      id: `act_${randomUUID()}`,
      actorKey: input.actorKey,
      targetSystem: input.targetSystem,
      operation: input.operation,
      resourceKind: input.resourceKind,
      resourceId: input.resourceId ?? null,
      summary: sanitizeTextForAi(input.summary).sanitizedText.slice(0, 300),
      status: 'preview',
      requiresApproval: true,
      approvalTokenHash: hashToken(approvalToken),
      preview: sanitizeJsonObject(input.preview),
      beforeState: input.beforeState ? sanitizeJsonObject(input.beforeState) : null,
      afterState: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.actions.unshift(action);
    this.state.actions.length = Math.min(this.state.actions.length, 500);
    this.persist();
    return { action, approvalToken };
  }

  async getAction(id: string): Promise<FluxActionRecord | null> {
    return this.state.actions.find((a) => a.id === id) ?? null;
  }

  async listActions(actorKey?: string, limit = 50): Promise<FluxActionRecord[]> {
    return this.state.actions
      .filter((a) => !actorKey || a.actorKey === actorKey)
      .slice(0, Math.min(200, Math.max(1, limit)));
  }

  async markActionStatus(
    id: string,
    status: FluxActionStatus,
    afterState?: Record<string, unknown> | null,
  ): Promise<FluxActionRecord | null> {
    const idx = this.state.actions.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const prev = this.state.actions[idx]!;
    const next: FluxActionRecord = {
      ...prev,
      status,
      ...(afterState !== undefined ? { afterState: afterState ? sanitizeJsonObject(afterState) : null } : {}),
      updatedAt: new Date().toISOString(),
    };
    this.state.actions[idx] = next;
    this.persist();
    return next;
  }
}

export function verifyActionApprovalToken(action: FluxActionRecord, token: string): boolean {
  if (!action.approvalTokenHash || !token) return false;
  return hashToken(token) === action.approvalTokenHash;
}

let pgSingleton: PostgresKarmDurableStore | null = null;
let fileSingleton: FileKarmDurableStore | null = null;

export function getKarmDurableStore(): KarmDurableStore {
  if (isPostgresConfigured()) {
    if (!pgSingleton) pgSingleton = new PostgresKarmDurableStore();
    return pgSingleton;
  }
  if (!fileSingleton) fileSingleton = new FileKarmDurableStore();
  return fileSingleton;
}
