import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MASTER_REFERENCES, MASTER_REFERENCE_COUNTS, LIVE_BINDING_FIELDS } from '../apps/web/src/data/masterReferences.ts';

const source = readFileSync(new URL('../apps/web/src/data/masterReferences.ts', import.meta.url), 'utf8');
const router = readFileSync(new URL('../apps/web/src/app/router.tsx', import.meta.url), 'utf8');
const apiTypes = readFileSync(new URL('../apps/web/src/app/api.ts', import.meta.url), 'utf8');
const appTypes = readFileSync(new URL('../apps/web/src/app/types.ts', import.meta.url), 'utf8');

const COUNTS = {
  original_top_60: 60,
  maths_60: 60,
  geometry_60: 60,
  science_60: 60,
  biodiversity_60: 60,
  nature_ranked_69: 69,
  app_marketing_69: 69,
};

test('master catalogue contains all 438 names by the seven required list counts', () => {
  assert.equal(Object.values(COUNTS).reduce((a, b) => a + b, 0), 438);
  assert.equal(MASTER_REFERENCES.length, 438);
  for (const [listId, count] of Object.entries(COUNTS)) {
    assert.equal(MASTER_REFERENCE_COUNTS[listId], count);
    assert.equal(MASTER_REFERENCES.filter((r) => r.listId === listId).length, count);
  }
  for (const name of ['Nautilus shell', 'Slime mold', 'Fireflies', 'Beaver dams', 'Honeycomb', 'Fibonacci sequence', 'DNA double helix', 'Immortal jellyfish', 'Golden-ratio layouts', 'Firefly-synced notifications', 'Slime-mold route suggestion', 'Beaver-dam data pooling']) {
    assert.ok(MASTER_REFERENCES.some((r) => r.name === name), `Missing named reference: ${name}`);
  }
});

test('every reference contract includes live binding, real field, action, valid route, fallback and verification', () => {
  const validRoutes = [...router.match(/const VALID: RouteKey\[\] = \[([\s\S]*?)\];/)[1].matchAll(/'([a-z-]+)'/g)].map((m) => m[1]);
  const livePayload = apiTypes.match(/export interface LiveWorkspacePayload \{([\s\S]*?)\n\}/)[1];
  const snapshot = appTypes.match(/export interface WorkspaceSnapshot \{([\s\S]*?)\n\}/)[1];
  const fields = new Set([...livePayload.matchAll(/^\s+([A-Za-z0-9_]+):/gm)].map((m) => m[1]));
  const snapshotFields = new Set([...snapshot.matchAll(/^\s+([A-Za-z0-9_]+):/gm)].map((m) => m[1]));
  const ids = new Set();

  for (const ref of MASTER_REFERENCES) {
    assert.ok(!ids.has(ref.id), `Duplicate reference id ${ref.id}`);
    ids.add(ref.id);
    assert.ok(ref.action && ref.action.length > 8, `Missing click action on ${ref.name}`);
    assert.ok(ref.textFallback.includes(ref.name), `Text fallback missing name on ${ref.name}`);
    assert.ok(ref.dataMeaning.length > 16, `Missing business meaning on ${ref.name}`);
    assert.ok(validRoutes.includes(ref.route.replace(/^\//, '')), `Unknown route ${ref.route} on ${ref.name}`);
    assert.ok(LIVE_BINDING_FIELDS[ref.liveBinding], `Unknown live binding ${ref.liveBinding}`);
    assert.equal(ref.liveField, LIVE_BINDING_FIELDS[ref.liveBinding]);
    const [liveSide, fieldName] = ref.liveField.split('.');
    assert.ok(liveSide === 'live' ? fields.has(fieldName) : snapshotFields.has(fieldName), `Live field ${ref.liveField} does not exist for ${ref.name}`);
    assert.equal(ref.verify, `route=${ref.route};field=${ref.liveField};no-demo-fallback`);
  }
  assert.equal(ids.size, 438);
  assert.ok(source.includes('liveField'), 'Catalogue must expose exact live field bindings');
});

test('web and mobile surfaces render the same 438 references with live bindings, actions and fallbacks', () => {
  const mobileCatalogue = readFileSync(new URL('../apps/mobile/src/data/masterReferences.ts', import.meta.url), 'utf8');
  assert.equal(mobileCatalogue, source, 'Mobile catalogue must stay byte-identical to the web catalogue');
  const webUi = readFileSync(new URL('../apps/web/src/app/components/ReferenceRegistry.tsx', import.meta.url), 'utf8');
  const mobileUi = readFileSync(new URL('../apps/mobile/src/components/ReferenceFieldGuide.tsx', import.meta.url), 'utf8');
  for (const marker of ['MASTER_REFERENCES', 'textFallback', 'liveBinding', 'navigate(', 'no cached']) {
    assert.ok(webUi.toLowerCase().includes(marker.toLowerCase()), `Web registry missing ${marker}`);
    assert.ok(mobileUi.toLowerCase().includes(marker.toLowerCase()), `Mobile guide missing ${marker}`);
  }
  const gallery = readFileSync(new URL('../apps/web/src/app/screens/Gallery.tsx', import.meta.url), 'utf8');
  assert.ok(gallery.includes('<ReferenceRegistry />'), 'Gallery screen must mount the 438-reference registry');
  const settings = readFileSync(new URL('../apps/mobile/src/screens/MoreSettingsScreen.tsx', import.meta.url), 'utf8');
  assert.ok(settings.includes('<ReferenceFieldGuide'), 'Mobile More screen must mount the 438-reference field guide');
});
