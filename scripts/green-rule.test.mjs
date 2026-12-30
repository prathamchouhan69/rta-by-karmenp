import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Green rule regression check (UK English):
 * Green must stay under 1–2% of the visible interface; in practice the KARM
 * interface uses zero green UI tokens. The only allowed green literal is the
 * unmodified Google "G" brand mark in the Google sign-in button.
 */
const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCAN_DIRS = [
  join(ROOT, 'apps/web/src/styles'),
  join(ROOT, 'apps/web/src/app'),
  join(ROOT, 'apps/web/src/components'),
  join(ROOT, 'apps/web/src/data'),
  join(ROOT, 'apps/mobile/src'),
  join(ROOT, 'apps/flux/src/agents'),
];
const SCAN_FILES = [join(ROOT, 'apps/mobile/App.tsx')];
const ALLOWLIST = new Set(['apps/web/src/app/components/GoogleSignInButton.tsx']);

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', 'dist', '.git'].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (/\.(css|ts|tsx|js|mjs|html)$/.test(entry.name)) out.push(path);
  }
  return out;
}

function isGreen(r, g, b) {
  return g > r + 18 && g > b + 18 && g > 60;
}

test('KARM interface contains no green UI colour literals', () => {
  const violations = [];
  const files = [...SCAN_DIRS.flatMap(walk), ...SCAN_FILES];
  for (const file of files) {
    const rel = relative(ROOT, file).replace(/\\/g, '/');
    if (ALLOWLIST.has(rel)) continue;
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/#([0-9a-fA-F]{6})\b/g)) {
      const hex = match[1];
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (isGreen(r, g, b)) violations.push(`${rel}: ${match[0]}`);
    }
    for (const match of source.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
      const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
      if (isGreen(r, g, b)) violations.push(`${rel}: ${match[0]}`);
    }
  }
  assert.deepEqual(violations, [], `Unexpected green UI colours:\n${violations.join('\n')}`);
});
