import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const FORBIDDEN_PATTERNS = [
  { name: 'LifeScanMotionRadar component', regex: /\bLifeScanMotionRadar\b/ },
  { name: 'IconLifeScan duplicate icon', regex: /\bIconLifeScan\b/ },
  { name: 'dynamic-island-lifescan-right testid', regex: /dynamic-island-lifescan-right/ },
  { name: 'LIFE SCAN duplicate label', regex: />\s*LIFE SCAN\s*</ },
];

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', '.data', 'coverage']);
const ROOT = resolve('.');
const TARGET_DIRS = [join(ROOT, 'apps/web/src'), join(ROOT, 'src')];

const violations = [];
const liveStatusMarkers = [];

function walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    if (SKIP_DIRS.has(name)) continue;
    const full = join(dir, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      walk(full);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name) && !name.includes('.test.')) {
      const content = readFileSync(full, 'utf8');
      const rel = relative(ROOT, full);
      for (const pat of FORBIDDEN_PATTERNS) {
        if (pat.regex.test(content)) {
          violations.push({ file: rel, rule: pat.name });
        }
      }
      if (/data-testid=["']live-status-indicator["']/.test(content)) {
        liveStatusMarkers.push(rel);
      }
    }
  }
}

for (const d of TARGET_DIRS) walk(d);

if (violations.length > 0) {
  console.error('SINGLE LIVE-INDICATOR SCAN FAILED — Forbidden duplicate found:');
  for (const v of violations) console.error(`  - ${v.file}: ${v.rule}`);
  process.exit(1);
}

if (liveStatusMarkers.length !== 1) {
  console.error(
    `SINGLE LIVE-INDICATOR SCAN FAILED — Expected exactly 1 LiveStatus marker, found ${liveStatusMarkers.length}:`,
    liveStatusMarkers,
  );
  process.exit(1);
}

console.log(
  `Single live-indicator scan PASSED: exactly 1 LiveStatus indicator (${liveStatusMarkers[0]}), 0 duplicate LIFE SCAN remnants.`,
);
