import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const BACKUP_FORMAT_VERSION = 1;
export const SINGLE_BACKUP_OBJECT_NAME = 'karm-os-latest-backup.enc';

const SECRET_KEY_PATTERN =
  /(secret|password|token|api[_-]?key|private[_-]?key|refresh[_-]?token|client[_-]?secret|database_url|sql_password|kek|master[_-]?key|encryption[_-]?key|service[_-]?account|credential)/i;

export interface BackupPayload {
  formatVersion: number;
  createdAt: string;
  source: 'karm-os';
  tables: Record<string, unknown[]>;
  safeConfig: Record<string, unknown>;
  recordCount: number;
}

export interface EncryptedBackupEnvelope {
  formatVersion: number;
  algorithm: 'aes-256-gcm';
  ivBase64: string;
  authTagBase64: string;
  ciphertextBase64: string;
  plaintextSha256: string;
  createdAt: string;
  recordCount: number;
}

export function stripSecretsDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripSecretsDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_PATTERN.test(k)) continue;
      out[k] = stripSecretsDeep(v);
    }
    return out as T;
  }
  return value;
}

function normalizeKey(rawKey: string | Buffer): Buffer {
  const buf = Buffer.isBuffer(rawKey) ? rawKey : Buffer.from(rawKey, 'utf8');
  if (buf.length < 16) {
    throw new Error('BACKUP_ENCRYPTION_KEY must be at least 16 bytes.');
  }
  return createHash('sha256').update(buf).digest();
}

export function encryptBackupBundle(
  input: { tables: Record<string, unknown[]>; safeConfig?: Record<string, unknown>; nowIso?: string },
  encryptionKey: string | Buffer,
): EncryptedBackupEnvelope {
  const key = normalizeKey(encryptionKey);
  const safeTables = stripSecretsDeep(input.tables);
  const safeConfig = stripSecretsDeep(input.safeConfig ?? {});
  const recordCount = Object.values(safeTables).reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0);
  const createdAt = input.nowIso ?? new Date().toISOString();

  const payload: BackupPayload = {
    formatVersion: BACKUP_FORMAT_VERSION,
    createdAt,
    source: 'karm-os',
    tables: safeTables,
    safeConfig,
    recordCount,
  };

  const plaintext = Buffer.from(JSON.stringify(payload, (_k, v) => (typeof v === 'bigint' ? v.toString() : v)), 'utf8');
  const plaintextSha256 = createHash('sha256').update(plaintext).digest('hex');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    algorithm: 'aes-256-gcm',
    ivBase64: iv.toString('base64'),
    authTagBase64: authTag.toString('base64'),
    ciphertextBase64: ciphertext.toString('base64'),
    plaintextSha256,
    createdAt,
    recordCount,
  };
}

export function decryptAndVerifyBackupBundle(
  envelope: EncryptedBackupEnvelope,
  encryptionKey: string | Buffer,
): BackupPayload {
  if (envelope.algorithm !== 'aes-256-gcm') {
    throw new Error('Unsupported backup cipher algorithm.');
  }
  const key = normalizeKey(encryptionKey);
  const iv = Buffer.from(envelope.ivBase64, 'base64');
  const authTag = Buffer.from(envelope.authTagBase64, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertextBase64, 'base64');

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  const actualSha = createHash('sha256').update(plaintext).digest('hex');
  if (actualSha !== envelope.plaintextSha256) {
    throw new Error('Backup integrity verification failed (SHA-256 mismatch).');
  }
  const parsed = JSON.parse(plaintext.toString('utf8')) as BackupPayload;
  if (parsed.source !== 'karm-os' || typeof parsed.tables !== 'object' || !parsed.tables) {
    throw new Error('Invalid backup manifest structure.');
  }
  return parsed;
}

export interface BackupDriveAdapter {
  uploadStaging(name: string, content: string): Promise<{ id: string }>;
  downloadObject(id: string): Promise<string>;
  renameToLatest(id: string, targetName: string): Promise<void>;
  deleteObject(id: string): Promise<void>;
  findLatest(): Promise<{ id: string } | null>;
}

export interface BackupRunOutcome {
  ok: boolean;
  verifiedBackupId: string | null;
  preservedPreviousBackupId: string | null;
  ownerWarning: string | null;
  completedAt: string;
  recordCount: number;
  singlePointOfFailureNotice: string;
}

const SPOF_NOTICE =
  'Single-account limitation: launch backups are stored in the same Google Workspace Drive account as uploaded files. Account deletion or loss affects both copies.';

/**
 * Safe single-latest verified backup replacement:
 * 1. Upload temporary staging object
 * 2. Read back, decrypt, and verify SHA-256 checksum + manifest
 * 3. Promote staging object to latest verified backup name
 * 4. Delete previous backup copy ONLY after promotion succeeds
 * On any failure, deletes staging object and preserves last known-good backup untouched.
 */
export async function runSafeSingleBackupReplacement(input: {
  adapter: BackupDriveAdapter;
  encryptionKey: string | Buffer;
  tables: Record<string, unknown[]>;
  safeConfig?: Record<string, unknown>;
  nowIso?: string;
}): Promise<BackupRunOutcome> {
  const completedAt = input.nowIso ?? new Date().toISOString();
  const previous = await input.adapter.findLatest().catch(() => null);
  let stagingId: string | null = null;

  try {
    const envelope = encryptBackupBundle(
      {
        tables: input.tables,
        ...(input.safeConfig ? { safeConfig: input.safeConfig } : {}),
        nowIso: completedAt,
      },
      input.encryptionKey,
    );
    const serialized = JSON.stringify(envelope);
    const stagingName = `karm-os-staging-${Date.now()}.enc`;
    const uploaded = await input.adapter.uploadStaging(stagingName, serialized);
    stagingId = uploaded.id;

    // Verify uploaded copy round-trip before touching the previous verified backup
    const downloadedRaw = await input.adapter.downloadObject(stagingId);
    const downloadedEnvelope = JSON.parse(downloadedRaw) as EncryptedBackupEnvelope;
    const verified = decryptAndVerifyBackupBundle(downloadedEnvelope, input.encryptionKey);

    await input.adapter.renameToLatest(stagingId, SINGLE_BACKUP_OBJECT_NAME);

    // Delete old copy only AFTER new verified backup is safely promoted
    if (previous && previous.id !== stagingId) {
      await input.adapter.deleteObject(previous.id).catch(() => {
        /* non-fatal cleanup error; never mask verified backup success */
      });
    }

    return {
      ok: true,
      verifiedBackupId: stagingId,
      preservedPreviousBackupId: null,
      ownerWarning: null,
      completedAt,
      recordCount: verified.recordCount,
      singlePointOfFailureNotice: SPOF_NOTICE,
    };
  } catch (err) {
    if (stagingId) {
      await input.adapter.deleteObject(stagingId).catch(() => {});
    }
    const reason = err instanceof Error ? err.message : 'Backup failed';
    return {
      ok: false,
      verifiedBackupId: null,
      preservedPreviousBackupId: previous?.id ?? null,
      ownerWarning: `Latest backup failed (${reason}). Previous verified backup was preserved.`,
      completedAt,
      recordCount: 0,
      singlePointOfFailureNotice: SPOF_NOTICE,
    };
  }
}
