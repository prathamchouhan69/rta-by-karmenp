import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gatewaySettings, prepareEnvironment } from './config.mjs';

test('production requires an exact public HTTPS origin', () => {
  const settings = gatewaySettings({
    NODE_ENV: 'production',
    APP_ORIGIN: 'https://app.karmos.in',
  });
  assert.equal(settings.appOrigin, 'https://app.karmos.in');

  for (const appOrigin of [
    '',
    'http://app.karmos.in',
    'https://localhost',
    'https://127.0.0.1',
    'https://app.karmos.in/path',
    'https://app.karmos.in?next=/',
    'https://app.karmos.in:8443',
    'https://app.example.com',
    'https://*.karmos.in',
    'https://singlelabel',
  ]) {
    assert.throws(
      () => gatewaySettings({ NODE_ENV: 'production', APP_ORIGIN: appOrigin }),
      /exact public HTTPS origin/,
      appOrigin || 'missing origin',
    );
  }
});

test('live Zoho write mode reuses base Zoho credentials by default and honors explicit opt-out', () => {
  const base = {
    ZOHO_MODE: 'live',
    ZOHO_ORG_ID: '60073102125',
    ZOHO_CLIENT_ID: '1000.read-client',
    ZOHO_CLIENT_SECRET: 'read-secret-of-sufficient-length',
    ZOHO_REFRESH_TOKEN: '1000.read-refresh-token-of-sufficient-length',
  };

  const inherited = prepareEnvironment({ ...base });
  assert.equal(inherited.ZOHO_READ_CLIENT_ID, base.ZOHO_CLIENT_ID);
  assert.equal(inherited.ZOHO_WRITE_ENABLED, 'true');
  assert.equal(inherited.ZOHO_WRITE_CLIENT_ID, base.ZOHO_CLIENT_ID);
  assert.equal(inherited.ZOHO_WRITE_CLIENT_SECRET, base.ZOHO_CLIENT_SECRET);
  assert.equal(inherited.ZOHO_WRITE_REFRESH_TOKEN, base.ZOHO_REFRESH_TOKEN);

  const explicitOn = prepareEnvironment({ ...base, ZOHO_WRITE_ENABLED: 'true' });
  assert.equal(explicitOn.ZOHO_WRITE_ENABLED, 'true');
  assert.equal(explicitOn.ZOHO_WRITE_CLIENT_ID, base.ZOHO_CLIENT_ID);

  const identical = prepareEnvironment({
    ...base,
    ZOHO_WRITE_ENABLED: 'true',
    ZOHO_WRITE_CLIENT_ID: base.ZOHO_CLIENT_ID,
    ZOHO_WRITE_CLIENT_SECRET: base.ZOHO_CLIENT_SECRET,
    ZOHO_WRITE_REFRESH_TOKEN: base.ZOHO_REFRESH_TOKEN,
  });
  assert.equal(identical.ZOHO_WRITE_ENABLED, 'true');
  assert.equal(identical.ZOHO_WRITE_CLIENT_ID, base.ZOHO_CLIENT_ID);

  const dedicated = prepareEnvironment({
    ...base,
    ZOHO_WRITE_ENABLED: 'true',
    ZOHO_WRITE_CLIENT_ID: '1000.write-client',
    ZOHO_WRITE_CLIENT_SECRET: 'write-secret-of-sufficient-length',
    ZOHO_WRITE_REFRESH_TOKEN: '1000.write-refresh-token-of-sufficient-length',
  });
  assert.equal(dedicated.ZOHO_WRITE_ENABLED, 'true');
  assert.equal(dedicated.ZOHO_WRITE_CLIENT_ID, '1000.write-client');

  const optOut = prepareEnvironment({ ...base, ZOHO_WRITE_ENABLED: 'false' });
  assert.equal(optOut.ZOHO_WRITE_ENABLED, 'false');

  const mockMode = prepareEnvironment({ ...base, ZOHO_MODE: 'mock', ZOHO_WRITE_ENABLED: 'true' });
  assert.equal(mockMode.ZOHO_WRITE_ENABLED, 'false');
});

test('browser Zoho key connection enables draft writes with the connected Zoho credentials', async () => {
  const source = await readFile(new URL('../../../src/routes/business-os.ts', import.meta.url), 'utf8');
  assert.match(source, /enableWrites: z\.boolean\(\)\.optional\(\)\.default\(true\)/);
  assert.match(source, /process\.env\.ZOHO_WRITE_ENABLED = enableWrites \? 'true' : 'false'/);
  assert.match(source, /const effectiveWriteEnabled = process\.env\.ZOHO_WRITE_ENABLED === 'true'/);
});
