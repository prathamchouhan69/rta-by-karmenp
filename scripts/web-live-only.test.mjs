import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const auth = readFileSync(new URL('../apps/web/src/app/auth.tsx', import.meta.url), 'utf8');
const login = readFileSync(new URL('../apps/web/src/app/screens/Login.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../apps/web/src/app/workspace.tsx', import.meta.url), 'utf8');
const empty = readFileSync(new URL('../apps/web/src/app/empty-snapshot.ts', import.meta.url), 'utf8');
const main = readFileSync(new URL('../apps/web/src/main.tsx', import.meta.url), 'utf8');
const firebase = readFileSync(new URL('../apps/web/src/lib/firebase.ts', import.meta.url), 'utf8');

test('web boot never restores or persists a demo workspace', () => {
  assert.match(auth, /clearLegacyDemoState\(\)/);
  assert.match(auth, /localStorage\.removeItem\(LEGACY_DEMO_KEY\)/);
  assert.equal(/localStorage\.setItem\(DEMO_KEY/.test(auth), false, 'demo must not be persisted');
  assert.equal(/autostart.*===.*'1'/.test(auth), false, 'demo autostart must be removed');
  assert.equal(/setMode\('demo'\)/.test(auth), false, 'boot/login must never enter demo mode');
});

test('login gate offers no demo/sample workspace entry point', () => {
  assert.equal(/enterDemo/.test(login), false, 'demo entry point must not appear on login');
  assert.equal(/Explore demo workspace/i.test(login), false);
  assert.equal(/Sample data is clearly labelled/i.test(login), false);
  assert.equal(/open the demo workspace/i.test(login), false, 'offline message must not promise a demo fallback');
});

test('workspace starts from blank live state with no sample financial figures', () => {
  assert.match(workspace, /EMPTY_LIVE_SNAPSHOT/);
  assert.match(workspace, /EMPTY_FLUX_GREETING/);
  assert.equal(/DEMO_SNAPSHOT/.test(workspace), false);
  assert.equal(/DEMO_FLUX_GREETING/.test(workspace), false);
  assert.equal(/cashInr:\s*14_100_000/.test(workspace), false, 'no hardcoded sample cash in Flux context');
  assert.equal(/monthlyTargetInr:\s*21_000_000/.test(workspace), false);
  assert.equal(/monthlyActualInr:\s*18_600_000/.test(workspace), false);
  assert.match(empty, /value:\s*'—'/);
  assert.match(empty, /invoices:\s*\[\]/);
  assert.equal(existsSync(new URL('../apps/web/src/app/demo.ts', import.meta.url)), false, 'sample workspace module must not ship');
});

test('service worker updates auto-apply when safe so stale demo bundles cannot persist', () => {
  assert.match(main, /const applyUpdate = \(\) => \{/);
  assert.match(main, /if \(!reg\.waiting \|\| hasUnsavedInput\(\)\) return false/);
  assert.match(main, /reg\.waiting\.postMessage\(\{ type: 'SKIP_WAITING' \}\)/);
  assert.match(main, /notifyUpdate = \(\) => \{[\s\S]*?applyUpdate\(\)/);
});

test('Google sign-in falls back to redirect when popups are blocked', () => {
  assert.match(firebase, /POPUP_BLOCKED_CODE = 'auth\/popup-blocked'/);
  assert.match(firebase, /signInWithRedirect\(auth, workspaceProvider\)/);
  assert.match(firebase, /getRedirectResult\(auth\)/);
});

test('authentication fails closed when live Zoho session is unavailable', () => {
  assert.equal(/catch \{\s*\/\* Allow sign-in to proceed/.test(auth), false, 'Google bridge failure must not be swallowed');
  assert.match(auth, /if \(!zoho\.connected\) throw new Error\(LIVE_ZOHO_REQUIRED\)/);
  assert.match(auth, /if \(org\.mode !== 'live'\) throw new Error\(LIVE_ZOHO_REQUIRED\)/);
  assert.equal(/setMode\('practice'\)/.test(auth), false, 'auth must never fall back to practice mode');
  assert.match(main, /void reg\.update\(\)\.then\(\(\) => \{\s*if \(reg\.waiting\) applyUpdate\(\)/);
});

test('Zoho UI clearly distinguishes read connection from write approval', () => {
  const writeModal = readFileSync(new URL('../apps/web/src/app/components/money/ZohoWriteModal.tsx', import.meta.url), 'utf8');
  const zohoForm = readFileSync(new URL('../apps/web/src/app/components/ZohoKeySignInForm.tsx', import.meta.url), 'utf8');
  assert.match(writeModal, /Write approval required · server guard active/);
  assert.match(zohoForm, /server requires separate owner-authorised write credentials/);
  assert.doesNotMatch(writeModal, /Writes to live Zoho Books/);
});

test('connect-zoho reports effective write state rather than the browser request', () => {
  const routes = readFileSync(new URL('../src/routes/business-os.ts', import.meta.url), 'utf8');
  const connect = routes.slice(routes.indexOf("router.post('/secrets/connect-zoho'"), routes.indexOf("router.post('/secrets/disconnect-zoho'"));
  assert.match(connect, /process\.env\.ZOHO_WRITE_ENABLED = enableWrites && writeCredentialsDiffer \? 'true' : 'false'/);
  assert.match(connect, /const effectiveWriteEnabled = process\.env\.ZOHO_WRITE_ENABLED === 'true'/);
  assert.match(connect, /writeEnabled: effectiveWriteEnabled/);
  assert.doesNotMatch(connect, /writeEnabled: Boolean\(enableWrites\)/);
});

test('workspace API calls carry the live session bearer token', () => {
  const calls = [...workspace.matchAll(/fetch\('\/api\/business-os\/[^']+'/g)];
  assert.ok(calls.length >= 5, 'expected raw business-os fetches to guard');
  for (const call of calls) {
    const window = workspace.slice(call.index - 60, call.index + 460);
    assert.match(window, /readToken\(\)/, `missing bearer token near ${call[0]}`);
  }
});
