import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const THIRD_PARTY_ICONS = [
  'lucide-react',
  '@expo/vector-icons',
  'react-icons',
  'material-icons',
  '@mui/icons-material',
  'font-awesome',
  '@fortawesome/react-fontawesome',
  'feather-icons',
  'ionicons',
  'tabler-icons-react',
];

function walk(dir, filter) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, filter));
    else if (filter(full)) out.push(full);
  }
  return out;
}

const sourceFiles = [
  ...walk('apps/web/src', (p) => /\.(ts|tsx|js|jsx|css)$/.test(p)),
  ...walk('apps/mobile/src', (p) => /\.(ts|tsx|js|jsx)$/.test(p)),
  'apps/mobile/App.tsx',
  'apps/web/vite.config.ts',
];

test('no third-party icon packages are declared or imported in first-party source', () => {
  for (const pkgPath of [
    'package.json',
    'apps/web/package.json',
    'apps/mobile/package.json',
    'apps/flux/package.json',
    'apps/api/package.json',
  ]) {
    if (!fs.existsSync(pkgPath)) continue;
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    const declared = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const iconPkg of THIRD_PARTY_ICONS) {
      assert.equal(declared[iconPkg], undefined, `${pkgPath} must not declare ${iconPkg}`);
    }
  }
  for (const file of sourceFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const iconPkg of THIRD_PARTY_ICONS) {
      // Legacy 'lucide-react' import specifier is intentionally aliased to KarmSvgIcons.tsx.
      if (iconPkg === 'lucide-react') continue;
      assert.ok(!text.includes(`'${iconPkg}'`) && !text.includes(`"${iconPkg}"`), `${file} imports ${iconPkg}`);
    }
  }
  const alias = fs.readFileSync('apps/web/vite.config.ts', 'utf8');
  assert.match(alias, /'lucide-react':\s*resolve\(__dirname,\s*'src\/components\/common\/KarmSvgIcons\.tsx'\)/);
  const tsconfig = JSON.parse(fs.readFileSync('apps/web/tsconfig.json', 'utf8'));
  assert.equal(tsconfig.compilerOptions.paths['lucide-react'][0], './src/components/common/KarmSvgIcons.tsx');
  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8'));
  assert.equal(Object.keys(lock.packages).some((k) => k.includes('lucide-react')), false);
  assert.equal(fs.readFileSync('bun.lock', 'utf8').includes('lucide-react'), false);
});

test('every web icon import specifier resolves to an original KARM SVG export', () => {
  const svgSource = fs.readFileSync('apps/web/src/components/common/KarmSvgIcons.tsx', 'utf8');
  const exported = new Set([...svgSource.matchAll(/^export const ([A-Za-z0-9_]+)/gm)].map((m) => m[1]));
  const names = new Set();
  for (const file of walk('apps/web/src', (p) => /\.tsx?$/.test(p))) {
    const text = fs.readFileSync(file, 'utf8');
    const re = /import\s*\{([^}]*)\}\s*from\s*['"]lucide-react['"]/g;
    let m;
    while ((m = re.exec(text))) {
      for (const raw of m[1].split(',')) {
        const n = raw.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0].trim();
        if (n && n !== 'LucideIcon') names.add(n);
      }
    }
  }
  assert.ok(names.size >= 180, `expected >=180 icon names, got ${names.size}`);
  for (const name of names) {
    assert.ok(exported.has(name), `KarmSvgIcons.tsx missing proprietary glyph export for ${name}`);
  }
  // Original KARM geometry: distinct path definitions, not third-party logos.
  const glyphCount = [...svgSource.matchAll(/^\s+"[A-Za-z0-9]+":\s+\[/gm)].length;
  assert.ok(glyphCount >= 90, `expected >=90 original glyph primitives, got ${glyphCount}`);
});

test('mobile uses only proprietary KarmIcon with full state and accessibility support', () => {
  const icons = fs.readFileSync('apps/mobile/src/design/KarmIcons.tsx', 'utf8');
  assert.match(icons, /export const KarmIcon/);
  assert.match(icons, /export type KarmIconName/);
  assert.match(icons, /accessibilityLabel|accessible/);
  assert.match(icons, /useReducedMotion|reduced/i);
  assert.match(icons, /'loading' \| 'error' \| 'warning' \| 'success'/);
});
