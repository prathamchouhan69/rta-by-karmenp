import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules enforces default deny and verified email auth', () => {
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(rulesSource, /request\.auth != null && request\.auth\.token\.email_verified == true/);
});

test('firestore.rules isolates /users PII and locks email against spoofing', () => {
  assert.match(rulesSource, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rulesSource, /data\.email == request\.auth\.token\.email/);
  assert.match(rulesSource, /incoming\(\)\.email == existing\(\)\.email/);
  assert.match(rulesSource, /incoming\(\)\.uid == existing\(\)\.uid/);
});

test('firestore.rules enforces strict schema, size bounds, parent existence, and action branches on insights', () => {
  assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesSource, /data\.summary\.size\(\) <= 4000/);
  assert.match(rulesSource, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rulesSource, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['pinned', 'updatedAt'\]\)/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
});
