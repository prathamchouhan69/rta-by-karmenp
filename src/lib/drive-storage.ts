import path from 'node:path';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB per file
export const DRIVE_QUOTA_PAUSE_PCT = 80;

const ALLOWED_FILE_TYPES: Readonly<Record<string, readonly string[]>> = {
  '.pdf': ['application/pdf'],
  '.png': ['image/png'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.webp': ['image/webp'],
  '.csv': ['text/csv', 'application/csv', 'text/plain'],
  '.txt': ['text/plain'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.xls': ['application/vnd.ms-excel'],
  '.xlsx': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
};

export interface FileValidationResult {
  ok: boolean;
  sanitizedFileName?: string;
  extension?: string;
  mimeType?: string;
  sizeBytes?: number;
  error?: string;
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name.replace(/\\/g, '/')).trim();
  const clean = base.replace(/[^a-zA-Z0-9._\- ]+/g, '_').replace(/\s+/g, ' ').trim();
  return clean.slice(0, 140) || 'document';
}

function detectMagicMime(buffer: Uint8Array, ext: string): string | null {
  if (buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    return 'application/pdf';
  }
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) {
    return 'image/webp';
  }
  // OOXML (.docx / .xlsx) are ZIP containers (PK\x03\x04)
  if (buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) {
    if (ext === '.docx') return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (ext === '.xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  // Legacy OLE2 Compound Binary (.doc / .xls)
  if (
    buffer.length >= 8 &&
    buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 && buffer[5] === 0xb1 && buffer[6] === 0x1a && buffer[7] === 0xe1
  ) {
    if (ext === '.doc') return 'application/msword';
    if (ext === '.xls') return 'application/vnd.ms-excel';
  }
  // Plain text / CSV: reject NUL bytes and HTML/script tags
  if (ext === '.txt' || ext === '.csv') {
    const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
    for (let i = 0; i < sample.length; i += 1) {
      if (sample[i] === 0x00) return null;
    }
    const textHead = new TextDecoder('utf-8', { fatal: false }).decode(sample).toLowerCase();
    if (textHead.includes('<script') || textHead.includes('<!doctype html') || textHead.includes('<html')) {
      return null;
    }
    return ext === '.csv' ? 'text/csv' : 'text/plain';
  }
  return null;
}

export function validateUploadFile(input: {
  fileName: string;
  declaredMimeType: string;
  bytes: Uint8Array;
  linkedRecordType?: string;
  linkedRecordId?: string;
}): FileValidationResult {
  if (!input.linkedRecordType?.trim() || !input.linkedRecordId?.trim()) {
    return { ok: false, error: 'Every upload must be associated with a valid record type and ID.' };
  }
  if (!input.bytes || input.bytes.byteLength === 0) {
    return { ok: false, error: 'Empty files cannot be uploaded.' };
  }
  if (input.bytes.byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds the 10 MB maximum upload size.' };
  }

  const sanitizedFileName = sanitizeFileName(input.fileName);
  const ext = path.extname(sanitizedFileName).toLowerCase();
  const allowedMimes = ALLOWED_FILE_TYPES[ext];
  if (!allowedMimes) {
    return { ok: false, error: `Unsupported file extension "${ext || '(none)'}". Allowed: PDF, Office docs, CSV, TXT, PNG, JPG, WEBP.` };
  }

  const declared = input.declaredMimeType.trim().toLowerCase().split(';')[0] ?? '';
  if (declared && !allowedMimes.includes(declared)) {
    return { ok: false, error: `Declared MIME type "${declared}" does not match extension "${ext}".` };
  }

  const detected = detectMagicMime(input.bytes, ext);
  if (!detected || !allowedMimes.includes(detected)) {
    return { ok: false, error: `File contents do not match allowed type "${ext}" (failed signature verification).` };
  }

  return {
    ok: true,
    sanitizedFileName,
    extension: ext,
    mimeType: detected,
    sizeBytes: input.bytes.byteLength,
  };
}

export interface DriveQuotaDecision {
  status: 'ok' | 'paused_quota_80pct' | 'unknown';
  usagePct: number | null;
  limitBytes: number | null;
  usedBytes: number | null;
  allowUpload: boolean;
  ownerAlert: string | null;
}

export function evaluateDriveQuota(input?: { usedBytes?: number | null; limitBytes?: number | null }): DriveQuotaDecision {
  const used = input?.usedBytes;
  const limit = input?.limitBytes;
  if (typeof used !== 'number' || typeof limit !== 'number' || !Number.isFinite(used) || !Number.isFinite(limit) || limit <= 0) {
    return {
      status: 'unknown',
      usagePct: null,
      limitBytes: null,
      usedBytes: typeof used === 'number' && Number.isFinite(used) ? used : null,
      allowUpload: true,
      ownerAlert:
        'Google Drive storage quota could not be measured reliably from the current connection. Configure Drive OAuth with drive.metadata.readonly/drive.file scopes to enforce the 80% pause guard.',
    };
  }
  const usagePct = Number(((Math.max(0, used) / limit) * 100).toFixed(2));
  if (usagePct >= DRIVE_QUOTA_PAUSE_PCT) {
    return {
      status: 'paused_quota_80pct',
      usagePct,
      limitBytes: limit,
      usedBytes: used,
      allowUpload: false,
      ownerAlert: `Google Drive storage reached ${usagePct}% (>= ${DRIVE_QUOTA_PAUSE_PCT}%). New uploads are paused until space is freed.`,
    };
  }
  return {
    status: 'ok',
    usagePct,
    limitBytes: limit,
    usedBytes: used,
    allowUpload: true,
    ownerAlert: null,
  };
}

export interface UploadPhaseResult {
  driveFileId: string | null;
  zohoAttachmentId: string | null;
  metadataSaved: boolean;
  zohoAttachSupported: boolean;
}

export function classifyUploadOutcome(phases: UploadPhaseResult): {
  status: 'complete' | 'partial_orphan' | 'failed';
  orphanWarning: string | null;
} {
  if (!phases.driveFileId) {
    return { status: 'failed', orphanWarning: null };
  }
  if (!phases.metadataSaved) {
    return {
      status: 'partial_orphan',
      orphanWarning: `File uploaded to Drive (${phases.driveFileId}) but KARM metadata write failed. Orphan cleanup or reconciliation is required before reporting success.`,
    };
  }
  if (phases.zohoAttachSupported && !phases.zohoAttachmentId) {
    return {
      status: 'partial_orphan',
      orphanWarning: `File stored privately in Drive (${phases.driveFileId}) and indexed in KARM, but Zoho attachment failed. Retry attachment or review record manually.`,
    };
  }
  return { status: 'complete', orphanWarning: null };
}
