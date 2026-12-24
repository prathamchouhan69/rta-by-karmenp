#!/usr/bin/env node
/**
 * Restore verification & recovery CLI for ṚTA by KARM encrypted Drive backups.
 *
 * Uses the exact envelope format produced by `src/lib/backup-engine.ts`
 * (`karm-os-latest-backup.enc` — AES-256-GCM + SHA-256 integrity manifest).
 *
 * Usage:
 *   BACKUP_ENCRYPTION_KEY=... node scripts/restore-backup.mjs --file=./karm-os-latest-backup.enc
 *   BACKUP_ENCRYPTION_KEY=... node scripts/restore-backup.mjs --file=./karm-os-latest-backup.enc --verify-only
 */
import { readFileSync } from 'node:fs';
import { createDecipheriv, createHash } from 'node:crypto';

const args = process.argv.slice(2);
const fileArg = args.find((a) => a.startsWith('--file='))?.slice('--file='.length);
const rawKey = (process.env.BACKUP_ENCRYPTION_KEY ?? '').trim();

if (!fileArg) {
  console.error('Usage: BACKUP_ENCRYPTION_KEY=... node scripts/restore-backup.mjs --file=<path-to-karm-os-latest-backup.enc>');
  process.exit(1);
}
if (Buffer.byteLength(rawKey, 'utf8') < 16) {
  console.error('ERROR: BACKUP_ENCRYPTION_KEY must be set and at least 16 bytes long (32+ chars recommended).');
  process.exit(1);
}

const raw = readFileSync(fileArg);
const env = JSON.parse(raw.toString('utf8'));
if (
  env.formatVersion !== 1 ||
  env.algorithm !== 'aes-256-gcm' ||
  typeof env.ivBase64 !== 'string' ||
  typeof env.authTagBase64 !== 'string' ||
  typeof env.ciphertextBase64 !== 'string' ||
  typeof env.plaintextSha256 !== 'string'
) {
  console.error('ERROR: Unsupported or malformed backup envelope format.');
  process.exit(1);
}

// Mirrors src/lib/backup-engine.ts normalizeKey()
const key = createHash('sha256').update(Buffer.from(rawKey, 'utf8')).digest();
const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(env.ivBase64, 'base64'));
decipher.setAuthTag(Buffer.from(env.authTagBase64, 'base64'));
const plaintext = Buffer.concat([
  decipher.update(Buffer.from(env.ciphertextBase64, 'base64')),
  decipher.final(),
]);
key.fill(0);

const actualSha = createHash('sha256').update(plaintext).digest('hex');
if (actualSha !== env.plaintextSha256) {
  console.error('ERROR: SHA-256 checksum mismatch! Backup may be corrupted or tampered.');
  process.exit(1);
}

const data = JSON.parse(plaintext.toString('utf8'));
if (data.source !== 'karm-os' || typeof data.tables !== 'object' || !data.tables) {
  console.error('ERROR: Invalid backup manifest structure.');
  process.exit(1);
}

console.log('Backup verification PASSED');
console.log(`Source:       ${data.source}`);
console.log(`Created at:   ${data.createdAt}`);
console.log(`Record count: ${data.recordCount}`);
console.log(`SHA-256:      ${actualSha}`);
console.log('Table row counts:');
for (const [name, rows] of Object.entries(data.tables)) {
  const count = Array.isArray(rows) ? rows.length : 0;
  console.log(`  - ${name}: ${count}`);
}
console.log('Dry-run complete. No database records were modified.');

