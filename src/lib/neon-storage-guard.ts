export interface StorageQuotaAssessment {
  usedBytes: number;
  limitBytes: number;
  usagePct: number;
  warningThresholdPct: number;
  writeStopThresholdPct: number;
  status: 'ok' | 'warning' | 'write_blocked';
  ownerAlert: string | null;
  computeQuota: {
    status: 'unmeasurable_from_app';
    note: string;
  };
}

export const DEFAULT_NEON_LIMIT_MB = 512;
export const DEFAULT_WARNING_PCT = 70;
export const DEFAULT_WRITE_STOP_PCT = 85;

export function assessPostgresStorage(
  usedBytes: number,
  options?: { limitMb?: number; warningPct?: number; writeStopPct?: number },
): StorageQuotaAssessment {
  const limitMb = Math.max(10, Number(options?.limitMb ?? process.env.NEON_STORAGE_LIMIT_MB ?? DEFAULT_NEON_LIMIT_MB));
  const warningThresholdPct = Math.min(95, Math.max(10, Number(options?.warningPct ?? process.env.NEON_WARNING_PCT ?? DEFAULT_WARNING_PCT)));
  const writeStopThresholdPct = Math.min(99, Math.max(warningThresholdPct, Number(options?.writeStopPct ?? process.env.NEON_WRITE_STOP_PCT ?? DEFAULT_WRITE_STOP_PCT)));
  const limitBytes = limitMb * 1024 * 1024;
  const safeUsed = Math.max(0, Math.floor(Number.isFinite(usedBytes) ? usedBytes : 0));
  const usagePct = Number(((safeUsed / limitBytes) * 100).toFixed(2));

  let status: StorageQuotaAssessment['status'] = 'ok';
  let ownerAlert: string | null = null;
  if (usagePct >= writeStopThresholdPct) {
    status = 'write_blocked';
    ownerAlert = `PostgreSQL storage reached ${usagePct}% (${Math.round(safeUsed / (1024 * 1024))} MB / ${limitMb} MB). New writes are paused to stay inside Neon Free limits.`;
  } else if (usagePct >= warningThresholdPct) {
    status = 'warning';
    ownerAlert = `PostgreSQL storage is at ${usagePct}% (${Math.round(safeUsed / (1024 * 1024))} MB / ${limitMb} MB). Review stored data before reaching the ${writeStopThresholdPct}% write stop.`;
  }

  return {
    usedBytes: safeUsed,
    limitBytes,
    usagePct,
    warningThresholdPct,
    writeStopThresholdPct,
    status,
    ownerAlert,
    computeQuota: {
      status: 'unmeasurable_from_app',
      note: 'Neon remaining free-tier compute hours cannot be read from standard PostgreSQL SQL queries; monitor Neon Console → Usage.',
    },
  };
}

export async function measurePostgresStorage(queryFn: (sql: string) => Promise<{ rows: Array<{ bytes?: string | number }> }>): Promise<StorageQuotaAssessment> {
  const result = await queryFn('SELECT pg_database_size(current_database())::bigint AS bytes');
  const raw = result.rows[0]?.bytes ?? 0;
  const usedBytes = typeof raw === 'number' ? raw : Number.parseInt(String(raw), 10) || 0;
  return assessPostgresStorage(usedBytes);
}

let cachedAssessment: { atMs: number; value: StorageQuotaAssessment } | null = null;
const CACHE_TTL_MS = 30_000;

export async function checkNeonWriteQuota(
  queryFn: (sql: string) => Promise<{ rows: Array<{ bytes?: string | number }> }>,
  options?: { nowMs?: number; ttlMs?: number },
): Promise<{ allowed: boolean; assessment: StorageQuotaAssessment }> {
  const nowMs = options?.nowMs ?? Date.now();
  const ttlMs = options?.ttlMs ?? CACHE_TTL_MS;
  if (!cachedAssessment || nowMs - cachedAssessment.atMs >= ttlMs) {
    const value = await measurePostgresStorage(queryFn);
    cachedAssessment = { atMs: nowMs, value };
  }
  return {
    allowed: cachedAssessment.value.status !== 'write_blocked',
    assessment: cachedAssessment.value,
  };
}

export function resetNeonWriteQuotaCache(): void {
  cachedAssessment = null;
}
