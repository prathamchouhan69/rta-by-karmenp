import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// Emoji pictographs, Unicode dingbats, variation selectors and miscellaneous symbols.
// Typographic arrows (U+2190-21FF) and keyboard glyphs (U+2300-23FF, e.g. ⌘) are
// deliberately not matched: they are plain text typography, not iconography.
const EMOJI_OR_DINGBAT = /[\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u{1F000}-\u{1FAFF}]/gu;

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', '.git', 'dist', 'build'].includes(entry.name)) out.push(...walk(full));
    } else if (/\.(ts|tsx|js|jsx|css|html)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const sourceFiles = [
  ...walk(path.join(ROOT, 'apps/web/src')),
  ...walk(path.join(ROOT, 'apps/mobile/src')),
  path.join(ROOT, 'apps/mobile/App.tsx'),
  path.join(ROOT, 'apps/web/index.html'),
];

test('first-party UI contains no emoji or dingbat pictographs', () => {
  assert.ok(sourceFiles.length > 100, `expected full source scan, got ${sourceFiles.length} files`);
  const violations = [];
  for (const file of sourceFiles) {
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, index) => {
      const matches = line.match(EMOJI_OR_DINGBAT);
      if (matches) {
        violations.push(`${path.relative(ROOT, file)}:${index + 1} [${matches.join(' ')}]`);
      }
    });
  }
  assert.deepEqual(violations, [], `replace emoji/dingbats with KARM SVG or plain text labels:\n${violations.join('\n')}`);
});
