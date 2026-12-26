import assert from 'node:assert/strict';
import test from 'node:test';
import {
  detectProviderFromPrefix,
  PROVIDER_GUIDES,
  SecretsVault,
  VaultError,
} from './secrets-vault.ts';
import { AI_PROVIDER_SPECS } from './ai-router.ts';

function makeVault(now?: () => number) {
  return new SecretsVault({
    filePath: null,
    masterKey: 'test-master-key-that-is-32-bytes-long!!',
    now,
  });
}

test('in-app Vault provider catalog covers every Flux AI routing provider', () => {
  const guideIds = new Set(PROVIDER_GUIDES.map((guide) => guide.id));
  const missing = AI_PROVIDER_SPECS.map((provider) => provider.id).filter((id) => !guideIds.has(id));
  assert.deepEqual(missing, []);
  assert.ok(PROVIDER_GUIDES.find((guide) => guide.id === 'nvidia')?.prefixes.includes('nvapi-'));
});

test('envelope encryption is write-only, rotates KEK without re-entry, and never leaks plaintext', async () => {
  const vault = makeVault();
  const raw = 'sk-or-test-key-value-9876543210abcd';
  const { secret } = vault.addSecret({
    label: 'OpenRouter Primary',
    provider: 'openrouter',
    category: 'ai_models',
    purpose: 'Free model discovery',
    billingStatus: 'free',
    value: raw,
    actor: 'owner',
  });

  assert.equal(secret.lastFour, 'abcd');
  assert.equal(JSON.stringify(secret).includes(raw), false);
  assert.equal(vault.exportInventoryCsv().includes(raw), false);

  const rotated = vault.rotateKek('owner', 'second-rotated-master-key-32-bytes!!');
  assert.equal(rotated.newKekVersion, 2);
  assert.equal(rotated.rewrappedCount, 1);

  const seen = await vault.resolveForUse(secret.id, { purpose: 'chat', freeOnly: true }, (p) => p);
  assert.equal(seen, raw);
  assert.equal(vault.verifyAuditChain().valid, true);
});

test('tampered ciphertext or wrong AAD fails closed cleanly', async () => {
  const vault = makeVault();
  const { secret } = vault.addSecret({
    label: 'Groq Key',
    provider: 'groq',
    category: 'ai_models',
    purpose: 'Fast chat',
    billingStatus: 'free',
    value: 'gsk_supersecretkeyvalue1234567890',
    actor: 'owner',
  });
  // Mutate ciphertext in internal state to simulate tampering
  const internal = vault as unknown as { state: { versions: Record<string, Array<{ ciphertext: string }>> } };
  const orig = internal.state.versions[secret.id]![0]!.ciphertext;
  internal.state.versions[secret.id]![0]!.ciphertext = orig.slice(0, -2) + (orig.endsWith('AA') ? 'BB' : 'AA');

  await assert.rejects(
    () => vault.resolveForUse(secret.id, { purpose: 'chat' }, (p) => p),
  );
});

test('billing protection quarantines billing-enabled and unknown keys from free-only routes', async () => {
  const vault = makeVault();
  const { secret: unknownKey } = vault.addSecret({
    label: 'OpenRouter Unknown Billing',
    provider: 'openrouter',
    category: 'ai_models',
    purpose: 'Routing',
    billingStatus: 'unknown',
    value: 'sk-or-unknown-billing-key-123456',
    actor: 'owner',
  });
  assert.equal(unknownKey.quarantined, true);
  await assert.rejects(
    () => vault.resolveForUse(unknownKey.id, { purpose: 'chat', freeOnly: true }, (p) => p),
    (err: unknown) => err instanceof VaultError && err.code === 'BILLING_QUARANTINE',
  );

  vault.setBillingStatus(unknownKey.id, 'free', false, 'owner');
  const resolved = await vault.resolveForUse(unknownKey.id, { purpose: 'chat', freeOnly: true }, (p) => p.slice(-4));
  assert.equal(resolved, '3456');
});

test('Zoho write credentials require confirmation and are forbidden in pools and agents', async () => {
  const vault = makeVault();
  assert.throws(
    () =>
      vault.addSecret({
        label: 'Zoho Writer',
        provider: 'zoho_books_write',
        category: 'accounting_write',
        purpose: 'Draft writer',
        value: '1000.abcdef1234567890write',
        actor: 'owner',
        ownerWriteConfirmed: false,
      }),
    (err: unknown) => err instanceof VaultError && err.code === 'WRITE_CONFIRM_REQUIRED',
  );

  const { secret: writer } = vault.addSecret({
    label: 'Zoho Writer Confirmed',
    provider: 'zoho_books_write',
    category: 'accounting_write',
    purpose: 'Draft writer',
    value: '1000.abcdef1234567890write',
    actor: 'owner',
    ownerWriteConfirmed: true,
  });

  assert.throws(
    () =>
      vault.upsertPool({
        name: 'Illegal Pool',
        scope: 'provider',
        scopeId: 'zoho',
        strategy: 'priority',
        members: [{ secretId: writer.id, priority: 1, weight: 1, status: 'active', rpmLimit: null, dailyLimit: null }],
        actor: 'owner',
      }),
    (err: unknown) => err instanceof VaultError && err.code === 'ZOHO_WRITE_POOL_FORBIDDEN',
  );

  await assert.rejects(
    () => vault.resolveForUse(writer.id, { purpose: 'agent:flux_chat' }, (p) => p),
    (err: unknown) => err instanceof VaultError && err.code === 'ZOHO_WRITE_FORBIDDEN_FOR_AGENT',
  );
});

test('hot replacement, rollback, canary auto-abort, and dual-validity webhooks work cleanly', async () => {
  const vault = makeVault();
  const { secret } = vault.addSecret({
    label: 'Webhook Secret',
    provider: 'webhook_signing',
    category: 'webhooks',
    purpose: 'Inbound signature check',
    value: 'whsec_first_secret_11111111',
    actor: 'owner',
  });

  const payload = JSON.stringify({ event: 'invoice.paid' });
  const { createHmac } = await import('node:crypto');
  const sigOld = createHmac('sha256', 'whsec_first_secret_11111111').update(payload).digest('hex');
  const sigNew = createHmac('sha256', 'whsec_second_secret_22222222').update(payload).digest('hex');

  vault.addVersion(secret.id, {
    value: 'whsec_second_secret_22222222',
    actor: 'owner',
    activateImmediately: true,
    dualValidityMinutes: 30,
  });

  // Both old and new accepted inside overlap window
  assert.equal(vault.verifyWebhookSignature(secret.id, payload, sigOld), true);
  assert.equal(vault.verifyWebhookSignature(secret.id, payload, sigNew), true);

  // Roll back to v1
  const rolled = vault.rollbackSecret(secret.id, 'owner');
  assert.equal(rolled.lastFour, '1111');

  // Canary auto-abort on rising errors
  vault.addVersion(secret.id, { value: 'whsec_canary_bad_33333333', actor: 'owner', canaryWeightPct: 10 });
  for (let i = 0; i < 4; i++) vault.recordCanaryOutcome(secret.id, false);
  const res = vault.recordCanaryOutcome(secret.id, false);
  assert.equal(res.aborted, true);
  assert.equal(vault.getSecretMetadata(secret.id).state, 'active');
});

test('two-person approval blocks self-approval and replay; decoy & break-glass trigger incidents', () => {
  const vault = makeVault();
  const req = vault.createTwoPersonRequest({ action: 'emergency.revoke', requestedBy: 'owner', payload: { all: true } });
  assert.throws(() => vault.approveTwoPersonRequest(req.id, 'owner'), (e: unknown) => e instanceof VaultError && e.code === 'SELF_APPROVAL_DENIED');
  vault.approveTwoPersonRequest(req.id, 'second_admin');
  vault.consumeTwoPersonRequest(req.id, 'emergency.revoke');
  assert.throws(() => vault.consumeTwoPersonRequest(req.id, 'emergency.revoke'), (e: unknown) => e instanceof VaultError && e.code === 'REPLAY_BLOCKED');

  const { tokenPreviewOnce } = vault.createDecoy('Decoy Prod Key', '.env.example', 'owner');
  assert.equal(vault.checkDecoyHit(tokenPreviewOnce, '203.0.113.9'), true);
  assert.equal(vault.listIncidents().some((i) => i.kind === 'decoy_triggered'), true);

  const codes = vault.generateRecoveryCodes('owner', 3);
  assert.equal(codes.length, 3);
  assert.equal(vault.consumeRecoveryCode(codes[0]!), true);
  assert.equal(vault.consumeRecoveryCode(codes[0]!), false); // single-use enforced
});

test('encrypted backup export & restore drill pass and prefix detection works', () => {
  const vault = makeVault();
  vault.addSecret({
    label: 'Gemini Key',
    provider: 'gemini',
    category: 'ai_models',
    purpose: 'Reasoning',
    billingStatus: 'free',
    value: 'AIzaSyFakeTestValue1234567890abcdef',
    actor: 'owner',
  });
  const drill = vault.runRestoreDrill('strong-passphrase-1234');
  assert.equal(drill.ok, true);
  assert.equal(drill.secretCount, 1);
  assert.equal(drill.auditValid, true);
  assert.equal(detectProviderFromPrefix('sk-or-v1-xyz')?.id, 'openrouter');
  assert.equal(detectProviderFromPrefix('gsk_abc123')?.id, 'groq');
});
