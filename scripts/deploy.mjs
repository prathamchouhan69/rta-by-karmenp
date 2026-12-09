#!/usr/bin/env node
/**
 * ṚTA by KARM — Honest Deployment Preflight & Command Helper
 *
 * Runs local verification gates (zero-math scan, env var check, production build)
 * and prints exact deployment commands for Cloud Run, Railway, or Fly.io.
 * This script NEVER fabricates a live deployment URL or deploys without explicit credentials.
 */

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const REQUIRED_LIVE_ENV = [
  'APP_ORIGIN',
  'SESSION_SECRET',
  'SETUP_CODE',
  'ZOHO_MODE',
];

const REQUIRED_ZOHO_LIVE_ENV = [
  'ZOHO_CLIENT_ID',
  'ZOHO_CLIENT_SECRET',
  'ZOHO_REFRESH_TOKEN',
  'ZOHO_ORG_ID',
  'ZOHO_ACCOUNTS_DOMAIN',
  'ZOHO_BOOKS_DOMAIN',
];

const args = new Set(process.argv.slice(2));
const skipBuild = args.has('--skip-build');

function run(cmd, label) {
  console.log(`\n[preflight] ${label}: ${cmd}`);
  execSync(cmd, { stdio: 'inherit' });
}

console.log('=== ṚTA by KARM — Deployment Preflight ===');

// 1. Check required files
for (const file of ['package.json', 'server.ts', 'Dockerfile.production', 'apps/web/public/manifest.json']) {
  if (!existsSync(file)) {
    console.error(`[FAIL] Missing required deployment file: ${file}`);
    process.exit(1);
  }
}
console.log('[OK] Core deployment files present.');

// 2. Check environment readiness (never prints secret values)
const missingCore = REQUIRED_LIVE_ENV.filter((k) => !process.env[k] || process.env[k].startsWith('replace-'));
const zohoMode = (process.env.ZOHO_MODE || 'practice').toLowerCase();
const missingZoho = zohoMode === 'live'
  ? REQUIRED_ZOHO_LIVE_ENV.filter((k) => !process.env[k] || process.env[k].startsWith('replace-'))
  : [];

if (missingCore.length > 0) {
  console.warn(`[WARN] Core production env vars not set in current shell: ${missingCore.join(', ')}`);
} else {
  console.log('[OK] Core production env vars set.');
}

if (zohoMode === 'live' && missingZoho.length > 0) {
  console.warn(`[WARN] ZOHO_MODE=live but missing Zoho env vars: ${missingZoho.join(', ')}`);
} else {
  console.log(`[OK] Zoho mode: ${zohoMode}`);
}

// 3. Run zero-math money-law gate
run('npm run scan:money', 'Zero Local Money Math Scan');

// 4. Optional production build
if (!skipBuild) {
  run('npm run build', 'Production Monorepo Build');
} else {
  console.log('[INFO] Skipped build (--skip-build).');
}

console.log('\n=== Ready to Deploy (Manual Target Selection) ===');
console.log('No live URL was created by this preflight script. Run one of the target commands below with your own account:\n');
console.log('1) Google Cloud Run:');
console.log('   gcloud run deploy rta-by-karm --source . --region asia-south1 --allow-unauthenticated --port 3000\n');
console.log('2) Fly.io:');
console.log('   fly launch --dockerfile Dockerfile.production --internal-port 3000 --no-deploy && fly deploy\n');
console.log('3) Railway:');
console.log('   railway up --detach\n');
console.log('After deploy, verify: curl -sf https://<YOUR-HOST>/readyz && curl -sf https://<YOUR-HOST>/api/v1/health');
