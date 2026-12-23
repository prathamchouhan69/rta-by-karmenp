import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canApproveRequest,
  canManageMemberRoleChange,
  canViewSensitiveBankData,
  deriveVerifiedActor,
  evaluateApprovalRequestPolicy,
  evaluateRecordEditPermission,
  isSensitiveLinkedRecordType,
  supportsZohoDelete,
} from '../src/lib/policy-engine.ts';
import { assessPostgresStorage } from '../src/lib/neon-storage-guard.ts';
import {
  classifyUploadOutcome,
  evaluateDriveQuota,
  MAX_UPLOAD_BYTES,
  validateUploadFile,
} from '../src/lib/drive-storage.ts';
import {
  decryptAndVerifyBackupBundle,
  encryptBackupBundle,
  runSafeSingleBackupReplacement,
  SINGLE_BACKUP_OBJECT_NAME,
  stripSecretsDeep,
} from '../src/lib/backup-engine.ts';
import {
  buildSafeAiUsageLog,
  evaluateAiCostPolicy,
  sanitizeTextForAi,
} from '../src/lib/ai-privacy-guard.ts';

const OWNERS = ['prathamchouhan73@gmail.com', 'karmenterprises69@gmail.com'];

describe('RBAC & verified actor derivation', () => {
  it('blocks unauthenticated and unverified email users', () => {
    assert.equal(deriveVerifiedActor({ ownerEmails: OWNERS }).ok, false);
    const unverified = deriveVerifiedActor({
      token: { uid: 'u1', email: 'prathamchouhan73@gmail.com', email_verified: false },
      ownerEmails: OWNERS,
    });
    assert.equal(unverified.ok, false);
    assert.equal(unverified.status, 403);
  });

  it('blocks new unapproved Staff until Owner/Manager approves', () => {
    const res = deriveVerifiedActor({
      token: { uid: 's1', email: 'newstaff@example.com', email_verified: true },
      membership: null,
      ownerEmails: OWNERS,
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'ACCOUNT_NOT_APPROVED');
  });

  it('prevents Manager from promoting to Manager/Owner or touching Owner, and protects last Owner', () => {
    assert.equal(canManageMemberRoleChange({ actorRole: 'manager', targetCurrentRole: 'staff', nextRole: 'manager', activeOwnerCount: 1 }).ok, false);
    assert.equal(canManageMemberRoleChange({ actorRole: 'manager', targetCurrentRole: 'owner', nextRole: 'staff', activeOwnerCount: 1 }).ok, false);
    assert.equal(canManageMemberRoleChange({ actorRole: 'manager', targetCurrentRole: 'staff', nextRole: 'staff', activeOwnerCount: 1 }).ok, true);
    assert.equal(canManageMemberRoleChange({ actorRole: 'owner', targetCurrentRole: 'owner', nextRole: 'manager', activeOwnerCount: 1 }).ok, false);
    assert.equal(canManageMemberRoleChange({ actorRole: 'owner', targetCurrentRole: 'owner', nextRole: 'manager', activeOwnerCount: 2 }).ok, true);
  });

  it('enforces Staff assignment, draft-only creation, confirmation, and bank balance permission', () => {
    const staff = deriveVerifiedActor({
      token: { uid: 's1', email: 'staff@example.com', email_verified: true },
      membership: { role: 'staff', status: 'active', canViewBankBalances: false },
      ownerEmails: OWNERS,
    });
    assert.equal(staff.ok, true);
    if (!staff.ok) return;

    assert.equal(canViewSensitiveBankData(staff.actor), false);
    assert.equal(
      evaluateRecordEditPermission({ actor: staff.actor, recordAssignedEmail: 'other@example.com', isNewRecord: false, isZohoWrite: true, explicitConfirmation: true }).allowed,
      false,
    );
    assert.equal(
      evaluateRecordEditPermission({ actor: staff.actor, recordAssignedEmail: 'staff@example.com', isNewRecord: false, isZohoWrite: true, explicitConfirmation: false }).allowed,
      false,
    );
    assert.equal(
      evaluateRecordEditPermission({ actor: staff.actor, recordAssignedEmail: 'staff@example.com', isNewRecord: false, isZohoWrite: true, explicitConfirmation: true }).allowed,
      true,
    );
    const draft = evaluateRecordEditPermission({ actor: staff.actor, isNewRecord: true, isZohoWrite: true, explicitConfirmation: true });
    assert.equal(draft.storeAsKarmDraft, true);
    assert.equal(draft.requiresApprovalRole, 'manager');
  });

  it('enforces approval rules, blocks self-approval, and rejects unsupported Zoho delete types', () => {
    const managerRes = deriveVerifiedActor({
      token: { uid: 'm1', email: 'mgr@example.com', email_verified: true },
      membership: { role: 'manager', status: 'active' },
      ownerEmails: OWNERS,
    });
    assert.equal(managerRes.ok, true);
    if (!managerRes.ok) return;

    assert.equal(supportsZohoDelete('invoice'), true);
    assert.equal(supportsZohoDelete('bank_account'), false);
    assert.equal(
      evaluateApprovalRequestPolicy({ requester: managerRes.actor, actionType: 'zoho_record_delete', resourceType: 'bank_account' }).ok,
      false,
    );
    const sendPolicy = evaluateApprovalRequestPolicy({ requester: managerRes.actor, actionType: 'invoice_send', resourceType: 'invoice' });
    assert.equal(sendPolicy.requiredApproverRole, 'owner');
    assert.equal(sendPolicy.directExecuteAllowed, false);
    assert.equal(canApproveRequest({ approver: managerRes.actor, requesterEmail: 'mgr@example.com', requiredApproverRole: 'owner' }).ok, false);
    assert.equal(canApproveRequest({ approver: managerRes.actor, requesterEmail: 'mgr@example.com', requiredApproverRole: 'manager' }).ok, false);
  });
});

describe('Neon Free storage quota guard', () => {
  it('warns at 70%, blocks writes at 85%, and reports compute quota honestly as unmeasurable', () => {
    const ok = assessPostgresStorage(100 * 1024 * 1024, { limitMb: 512 });
    assert.equal(ok.status, 'ok');
    assert.equal(ok.computeQuota.status, 'unmeasurable_from_app');

    const warn = assessPostgresStorage(370 * 1024 * 1024, { limitMb: 512 });
    assert.equal(warn.status, 'warning');
    assert.ok(warn.ownerAlert);

    const blocked = assessPostgresStorage(450 * 1024 * 1024, { limitMb: 512 });
    assert.equal(blocked.status, 'write_blocked');
    assert.ok(blocked.ownerAlert);
  });
});

describe('Google Drive file validation, quota, and partial upload tracking', () => {
  it('validates PDF magic bytes, blocks spoofed HTML/oversize/missing record link', () => {
    const pdfBytes = Buffer.from('%PDF-1.7\ncontent');
    assert.equal(
      validateUploadFile({ fileName: 'invoice.pdf', declaredMimeType: 'application/pdf', bytes: pdfBytes, linkedRecordType: 'invoice', linkedRecordId: 'inv-1' }).ok,
      true,
    );
    assert.equal(
      validateUploadFile({ fileName: 'invoice.pdf', declaredMimeType: 'application/pdf', bytes: Buffer.from('<html>bad</html>'), linkedRecordType: 'invoice', linkedRecordId: 'inv-1' }).ok,
      false,
    );
    assert.equal(
      validateUploadFile({ fileName: 'huge.pdf', declaredMimeType: 'application/pdf', bytes: new Uint8Array(MAX_UPLOAD_BYTES + 1), linkedRecordType: 'invoice', linkedRecordId: 'inv-1' }).ok,
      false,
    );
    assert.equal(
      validateUploadFile({ fileName: 'notes.csv', declaredMimeType: 'text/csv', bytes: Buffer.from('<script>alert(1)</script>'), linkedRecordType: 'client', linkedRecordId: 'c1' }).ok,
      false,
    );
    assert.equal(
      validateUploadFile({ fileName: 'invoice.pdf', declaredMimeType: 'application/pdf', bytes: pdfBytes }).ok,
      false,
    );
  });

  it('pauses uploads at 80% quota, reports unknown quota honestly, and flags partial orphans', () => {
    assert.equal(evaluateDriveQuota({ usedBytes: 85, limitBytes: 100 }).allowUpload, false);
    assert.equal(evaluateDriveQuota(undefined).status, 'unknown');
    assert.equal(
      classifyUploadOutcome({ driveFileId: 'drv-1', zohoAttachmentId: null, metadataSaved: false, zohoAttachSupported: false }).status,
      'partial_orphan',
    );
    assert.equal(isSensitiveLinkedRecordType('bank_statement'), true);
    assert.equal(isSensitiveLinkedRecordType('financial_report'), true);
    assert.equal(isSensitiveLinkedRecordType('invoice'), false);
  });
});

describe('Encrypted single-latest backup & safe replacement', () => {
  const key = 'test-only-encryption-key-2026-secure';

  it('strips secrets, encrypts/decrypts round-trip, and rejects tampered ciphertext', () => {
    const cleaned = stripSecretsDeep({ name: 'ok', apiKey: 'secret', nested: { database_url: 'postgres://x', keep: 1 } });
    assert.deepEqual(cleaned, { name: 'ok', nested: { keep: 1 } });

    const env = encryptBackupBundle({ tables: { workspace_members: [{ email: 'a@b.com', token: 'drop-me' }] } }, key);
    const verified = decryptAndVerifyBackupBundle(env, key);
    assert.equal(verified.recordCount, 1);
    assert.equal(verified.tables.workspace_members[0].token, undefined);

    const tampered = { ...env, ciphertextBase64: Buffer.from('corrupt').toString('base64') };
    assert.throws(() => decryptAndVerifyBackupBundle(tampered, key));
  });

  it('preserves previous verified backup if staging upload or verification fails', async () => {
    const objects = new Map([['old-1', 'old-verified-backup']]);
    let seq = 0;
    const adapter = {
      async findLatest() {
        return objects.has('old-1') ? { id: 'old-1' } : null;
      },
      async uploadStaging(_name, content) {
        seq += 1;
        const id = `stg-${seq}`;
        objects.set(id, content);
        return { id };
      },
      async downloadObject(id) {
        if (id === 'stg-1') return '{"bad":true}'; // force verification failure
        return objects.get(id) ?? '';
      },
      async renameToLatest(id, name) {
        const val = objects.get(id);
        if (val) objects.set(name, val);
        objects.delete(id);
      },
      async deleteObject(id) {
        objects.delete(id);
      },
    };

    const failRun = await runSafeSingleBackupReplacement({ adapter, encryptionKey: key, tables: { logs: [{ id: 1 }] } });
    assert.equal(failRun.ok, false);
    assert.equal(failRun.preservedPreviousBackupId, 'old-1');
    assert.equal(objects.has('old-1'), true);
    assert.equal(objects.has('stg-1'), false);

    const okRun = await runSafeSingleBackupReplacement({ adapter, encryptionKey: key, tables: { logs: [{ id: 1 }] } });
    assert.equal(okRun.ok, true);
    assert.equal(objects.has(SINGLE_BACKUP_OBJECT_NAME), true);
    assert.equal(objects.has('old-1'), false);
  });
});

describe('AI $0 free-only policy & PII/financial redaction', () => {
  it('blocks paid providers and blocks credits by default', () => {
    assert.equal(evaluateAiCostPolicy('paid', { allowTrialCredits: true, freeOnlyMode: false }).allowed, false);
    assert.equal(evaluateAiCostPolicy('credits', { allowTrialCredits: false, freeOnlyMode: true }).allowed, false);
    assert.equal(evaluateAiCostPolicy('free', { allowTrialCredits: false, freeOnlyMode: true }).allowed, true);
  });

  it('redacts GSTIN, PAN, IFSC, email, phone, INR amounts, and secrets from prompts', () => {
    const raw = 'GSTIN 23ABCDE1234F1Z5 PAN ABCDE1234F IFSC HDFC0001234 mail test@karm.in +91 9876543210 total ₹64,944.84 key AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123';
    const res = sanitizeTextForAi(raw);
    assert.ok(res.redactionCount >= 6);
    assert.doesNotMatch(res.sanitizedText, /23ABCDE1234F1Z5|ABCDE1234F|HDFC0001234|test@karm\.in|9876543210|64,944\.84|AIzaSy/);

    const log = buildSafeAiUsageLog({ provider: 'gemini', model: 'flash', costTier: 'free', latencyMs: 120, redactionCount: res.redactionCount, promptLength: raw.length, succeeded: true });
    assert.equal('prompt' in log, false);
    assert.equal(log.redactionCount, res.redactionCount);
  });

  it('disables same-provider multi-key account rotation by default (Q38)', async () => {
    const { shouldAllowAccountRotation } = await import('../src/lib/ai-privacy-guard.ts');
    assert.equal(shouldAllowAccountRotation({ freeOnlyMode: true, allowKeyRotation: false }), false);
  });

  it('blocks Neon writes once cached database size reaches 85% threshold (Q10)', async () => {
    const { checkNeonWriteQuota, resetNeonWriteQuotaCache } = await import('../src/lib/neon-storage-guard.ts');
    resetNeonWriteQuotaCache();
    const blocked = await checkNeonWriteQuota(async () => ({
      rows: [{ bytes: 450 * 1024 * 1024 }],
    }), { nowMs: 1000 });
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.assessment.status, 'write_blocked');
    resetNeonWriteQuotaCache();
  });
});
