import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const root = process.cwd();
const files = execSync('git ls-files', { encoding: 'utf8', cwd: root })
  .split(/\r?\n/)
  .filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f) && !f.startsWith('tests/') && !f.startsWith('tools/mock-zoho/'));

const used = new Map();
const re = /process\.env\.([A-Za-z_][A-Za-z0-9_]*)|process\.env\[['"]([A-Za-z_][A-Za-z0-9_]*)['"]\]/g;
for (const f of files) {
  let s;
  try { s = readFileSync(`${root}/${f}`, 'utf8'); } catch { continue; }
  for (const m of s.matchAll(re)) {
    const k = m[1] || m[2];
    if (!used.has(k)) used.set(k, new Set());
    used.get(k).add(f);
  }
}

const example = readFileSync(`${root}/.env.example`, 'utf8')
  .split(/\r?\n/)
  .filter((l) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(l))
  .map((l) => l.split('=')[0]);

const renderYaml = readFileSync(`${root}/render.yaml`, 'utf8');
const renderKeys = [...renderYaml.matchAll(/^\s*(?:-\s*)?key:\s*([A-Za-z_][A-Za-z0-9_]*)/gm)].map((m) => m[1]);
const viteKeys = [...readFileSync(`${root}/apps/web/vite.config.ts`, 'utf8').matchAll(/VITE_[A-Z0-9_]+/g)].map((m) => m[0]);

const allExample = new Set(example);
const allRender = new Set(renderKeys);
const result = {
  generatedAt: new Date().toISOString(),
  usedCount: used.size,
  exampleCount: allExample.size,
  renderCount: allRender.size,
  notInExample: [...used.keys()].filter((k) => !allExample.has(k)).sort(),
  notInRender: [...used.keys()].filter((k) => !allRender.has(k)).sort(),
  viteKeysReferenced: [...new Set(viteKeys)].sort(),
  used: Object.fromEntries([...used.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, [...v].slice(0, 8)])),
};
mkdirSync(`${root}/reports/audit`, { recursive: true });
writeFileSync(`${root}/reports/audit/env-usage.json`, `${JSON.stringify(result, null, 2)}\n`);
console.log(`USED ${used.size} EXAMPLE ${allExample.size} RENDER ${allRender.size}`);
console.log('NOT_IN_EXAMPLE', result.notInExample.join(', '));
console.log('NOT_IN_RENDER', result.notInRender.join(', '));
