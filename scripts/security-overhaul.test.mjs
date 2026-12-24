import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  assertPaiseSumEquals,
  inrToPaiseBigIntStrict,
  isValidInrDecimalInput,
  paiseBigIntToInrNumber,
  paiseBigIntToInrString,
} from '../src/lib/paise-validation.ts';
import {
  canAccessAssignedTask,
  hasMinimumRole,
  normalizeMemberRole,
} from '../src/lib/operations-engine.ts';
import { resolveEffectiveRole } from '../src/middleware/rbac.ts';
import {
  decryptStringAesGcm,
  encryptStringAesGcm,
  isEncryptedEnvelope,
} from '../apps/mobile/src/lib/encryptedEnvelope.ts';
import { generatePinSalt } from '../apps/mobile/src/lib/mobileLogic.ts';

test('integer-paise validation: exact conversions and strict rejection of bad floats', () => {
  assert.equal(inrToPaiseBigIntStrict('100.05'), 10005n);
  assert.equal(inrToPaiseBigIntStrict(4800000.25), 480000025n);
  assert.equal(inrToPaiseBigIntStrict('99999999999.99'), 9999999999999n);
  assert.equal(paiseBigIntToInrString(inrToPaiseBigIntStrict('0.10') + inrToPaiseBigIntStrict('0.20')), '0.30');
  assert.equal(paiseBigIntToInrNumber(10005n), 100.05);

  assert.equal(isValidInrDecimalInput(123.45), true);
  assert.equal(isValidInrDecimalInput(123.456), false);
  assert.equal(isValidInrDecimalInput(Number.NaN), false);
  assert.equal(isValidInrDecimalInput(Number.POSITIVE_INFINITY), false);

  assert.throws(() => inrToPaiseBigIntStrict(12.345), /at most 2 decimal/);
  assert.throws(() => inrToPaiseBigIntStrict(-1), /non-negative/);
  assert.throws(() => inrToPaiseBigIntStrict(Number.NaN), /finite/);

  assert.doesNotThrow(() => assertPaiseSumEquals([303300n, 303300n], 606600n, 'GST split'));
  assert.throws(() => assertPaiseSumEquals([303299n, 303300n], 606600n, 'GST split'), /imbalance/);
});

test('3-tier RBAC: canonical normalization, hierarchy, email-spoof defense, and staff task scoping', () => {
  assert.equal(normalizeMemberRole('owner'), 'owner');
  assert.equal(normalizeMemberRole('admin'), 'manager');
  assert.equal(normalizeMemberRole('manager'), 'manager');
  assert.equal(normalizeMemberRole('accountant'), 'manager');
  assert.equal(normalizeMemberRole('finance'), 'manager');
  assert.equal(normalizeMemberRole('operations'), 'manager');
  assert.equal(normalizeMemberRole('staff'), 'staff');
  assert.equal(normalizeMemberRole('viewer'), 'staff');
  assert.equal(normalizeMemberRole('unknown'), 'staff');

  assert.equal(hasMinimumRole('owner', 'owner'), true);
  assert.equal(hasMinimumRole('owner', 'manager'), true);
  assert.equal(hasMinimumRole('manager', 'owner'), false);
  assert.equal(hasMinimumRole('manager', 'manager'), true);
  assert.equal(hasMinimumRole('staff', 'manager'), false);
  assert.equal(hasMinimumRole('staff', 'staff'), true);

  assert.equal(canAccessAssignedTask('owner', 'a@b.in', 'other@b.in'), true);
  assert.equal(canAccessAssignedTask('manager', 'a@b.in', 'other@b.in'), true);
  assert.equal(canAccessAssignedTask('staff', 'worker@karm.in', 'worker@karm.in'), true);
  assert.equal(canAccessAssignedTask('staff', 'worker@karm.in', 'other@karm.in'), false);
  assert.equal(canAccessAssignedTask('staff', 'worker@karm.in', null), false);

  // Unverified owner emails MUST NOT escalate to owner
  assert.equal(
    resolveEffectiveRole({ email: 'prathamchouhan73@gmail.com', emailVerified: false }),
    'staff',
  );
  assert.equal(
    resolveEffectiveRole({ email: 'karmenterprises69@gmail.com', emailVerified: false }),
    'staff',
  );
  // Verified owner emails resolve to owner
  assert.equal(
    resolveEffectiveRole({ email: 'prathamchouhan73@gmail.com', emailVerified: true }),
    'owner',
  );
  assert.equal(
    resolveEffectiveRole({ email: 'karmenterprises69@gmail.com', emailVerified: true }),
    'owner',
  );
  // Removed legacy owner email must default strictly to staff
  assert.equal(
    resolveEffectiveRole({ email: 'prafulrane333@gmail.com', emailVerified: true }),
    'staff',
  );
  // DB member role resolves accurately
  assert.equal(
    resolveEffectiveRole({ email: 'ops@karm.in', emailVerified: true, dbMemberRole: 'manager' }),
    'manager',
  );
  // Unknown user defaults strictly to least-privilege staff
  assert.equal(
    resolveEffectiveRole({ email: 'new@karm.in', emailVerified: true }),
    'staff',
  );
});

test('AES-256-GCM cache encryption: roundtrip, no plaintext leak, tamper rejection, unique CSPRNG salts', () => {
  const key = new Uint8Array(randomBytes(32));
  const iv1 = new Uint8Array(randomBytes(12));
  const iv2 = new Uint8Array(randomBytes(12));
  const secretPayload = JSON.stringify({
    businessName: 'Karm Enterprises',
    cashBalanceInr: 6380000,
    deals: [{ companyName: 'Dilip Buildcon Ltd', valueInr: 4800000 }],
  });

  const enc1 = encryptStringAesGcm(secretPayload, key, iv1);
  const enc2 = encryptStringAesGcm(secretPayload, key, iv2);

  assert.equal(isEncryptedEnvelope(enc1), true);
  assert.equal(isEncryptedEnvelope(secretPayload), false);
  assert.notEqual(enc1, enc2, 'Fresh nonce must produce distinct ciphertext');
  assert.equal(enc1.includes('Dilip Buildcon'), false, 'No plaintext leak allowed');
  assert.equal(enc1.includes('4800000'), false, 'No monetary plaintext leak allowed');
  assert.equal(decryptStringAesGcm(enc1, key), secretPayload);

  // Wrong key rejected
  const wrongKey = new Uint8Array(randomBytes(32));
  assert.throws(() => decryptStringAesGcm(enc1, wrongKey));

  // Tampered ciphertext rejected
  const parsed = JSON.parse(enc1);
  const rawCt = Buffer.from(parsed.ct, 'base64');
  rawCt[0] ^= 0xff;
  parsed.ct = rawCt.toString('base64');
  assert.throws(() => decryptStringAesGcm(JSON.stringify(parsed), key));

  // CSPRNG PIN salt produces unique 32-char hex strings
  const s1 = generatePinSalt();
  const s2 = generatePinSalt();
  assert.match(s1, /^[0-9a-f]{32}$/);
  assert.match(s2, /^[0-9a-f]{32}$/);
  assert.notEqual(s1, s2);
});
