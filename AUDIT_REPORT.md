# 360° Audit Report — ṚTA by KARM

- **Date:** 2026-12-27 (UTC)
- **Branch:** `fix/360-audit` (base `master@3f70eaa`); never pushed directly to `master`/production
- **Production target:** `https://karm-os.onrender.com` (Render service `karm-os`, `srv-dcmnpokipgvc739prdog`, branch `master`)
- **Method:** Discover → Test → Log → Fix → Retest → Document. Every result below is real command/probe output; no secrets, tokens, or key values are printed or committed.
- **Evidence:** `reports/audit/360/*`, `reports/audit/env-usage.json`, `reports/audit/env-inventory.mjs`

---

## 1. Summary

The live backend is healthy and connected to real data: `/api/business-os/readiness` returned **97% / `production_ready`**, with **Zoho Books connected live to organization "Karm Enterprises" (INR · IN)**, **PostgreSQL connected live** (0 operational records, 2 team members), **Firebase configured with 3-tier RBAC**, and **Secrets Vault open** (`/v1/health/ready` → `vaultOpen: true`, `auditValid: true`, `L0 Normal`).

Protected routes consistently returned `401` for missing/invalid tokens; no unauthenticated write/secret/backup endpoint executed during harmless read-only probes. CORS is restricted to the allowlisted origin; HSTS and `X-Content-Type-Options: nosniff` are present on live responses.

The mobile client remains live-only (no cached/demo fallback on startup), blocks on explicit loading/error/empty states, and clears cached data + queued writes when the backend host changes. Eight fixes were committed on `fix/360-audit`, including a critical Vite advisory fix, clickjacking headers, cross-platform `predev`, React type alignment, environment template documentation, and 8 new regression tests.

**Critical-path coverage at 2026-12-27: 17 / 20 verified = 85%** (see §8). Remaining 3 paths were **BLOCKED** pending owner credentials/actions, not skipped or simulated.

> **Latest live status (2026-12-29):** PR #2 merged all audit + master changes to `master@68dd739`; Render deploy `dep-dcpt2u7b9u1s7390dlpg` is live with `X-Frame-Options: DENY` + CSP, `npm run verify` passed (259 tests), and iOS export passed. A new Zoho OAuth `invalid_client` regression dropped live readiness to **65% (`setup_required`)** and requires owner re-authorization in Zoho API Console. See **§9** for full details and the updated BLOCKED list.

---

## 2. Issue Table

| ID | Area | Severity | Finding (real output) | Status | Evidence | Fix / Commit |
|----|------|----------|------------------------|--------|----------|--------------|
| A01 | Dependency security | Critical | `npm audit`: `vite <=6.4.5` critical (via `vite-plugin-pwa@2.0.0` forcing `vite@8.4.6` at root vs `apps/web/vite@5.4.10`) | **FIXED** | `reports/audit/360/npm-audit.txt` | `0ed6fa4` — `vite@7.3.8`, `@vitejs/plugin-react@5.2.0`, `vite-plugin-pwa@1.2.0`; critical count now 0 |
| A02 | TypeScript / monorepo types | High | `npm run typecheck -w apps/mobile` failed with TS7031/TS2786 (`react-native-svg` vs duplicate `@types/react` 18/19; root `typescript` unpinned) | **FIXED** | `reports/audit/360/mobile-typecheck.txt` | `0ed6fa4` — pin root `typescript@5.6.3`, align `@karm/mobile` to `@types/react@18.3.12`; mobile typecheck exit 0 |
| A03 | Security headers | Medium | Live main Express responses lacked `X-Frame-Options` and `Content-Security-Policy` (`/healthz`: `xfo: null, csp: null`); gateway `/readyz` already had both (`DENY`, `default-src 'none'; frame-ancestors 'none'`) | **FIXED (local); live retest pending promotion** | `reports/audit/360/live-probes.json` | `712cec4` — add `X-Frame-Options: DENY` and `frame-ancestors 'none'; base-uri 'self'; form-action 'self'` in `server.ts` |
| A04 | Developer experience / Windows | Medium | `predev` used POSIX-only `test -f`, failing on Windows PowerShell/CMD | **FIXED** | `npm.cmd run predev` → exit 0 | `8757d91` — Node `fs.accessSync` check |
| A05 | Env template drift | Low | 37 of 88 code-used env vars missing from `.env.example` (incl. `APP_ORIGIN`, `ALLOWED_ORIGINS`, `METRICS_TOKEN`, `OWNER_EMAILS`, `ZOHO_DC`, `ZOHO_MODE`) | **PARTIAL** | `reports/audit/env-usage.json` | `f1756a3` — documented 13 deployment overrides; 24 remaining are local/test/internal knobs (`PATH`, `HOST`, `PORT`, `VAULT_*`, `AWS_SECRETS_PREFIX`, `RTA_SAMPLES`, etc.) |
| A06 | Secrets canary | Low | TS narrowing error in `src/routes/v1-control-center.ts` canary probe | **FIXED** | `npm run typecheck` exit 0 | `c0bad11` |
| A07 | AI routing regression gap | Medium | No automated test for 10-provider priority, key rotation, skipped optional keys, or 429/413/5xx failover | **FIXED** | `reports/audit/360/test-final.txt` (5 new tests) | `11e6aa6` — `scripts/ten-provider-router.test.mjs` |
| A08 | Mobile live-only regression gap | Medium | No automated guard for no-demo startup, `cashBalanceInr: null`, or cache/queue invalidation on host change | **FIXED** | `reports/audit/360/test-final.txt` (3 new tests) | `d3a85b0` — `scripts/mobile-live-only.test.mjs` |
| A09 | Transitive high advisories | High | `npm audit`: `css-select`, `domutils` (via `react-native-svg@15.16.0`) and `image-size@1.2.1` (via `metro@0.81.5`) | **FIXED (A24)** | `reports/audit/360/npm-audit.txt`, `reports/audit/360/cycle2-design.txt` | Top-level overrides `css-select@7.0.0`, `domutils@4.1.2`, `css-what@8.1.0`, `metro`→`image-size@2.0.4`; 0 high |
| A10 | Transitive moderate/low advisories | Low–Moderate | 14 moderate + 1 low (minimatch via `@expo/fingerprint`, esbuild via `drizzle-kit`, uuid via `@expo/ngrok`) | **BLOCKED** | `npm audit --json` | Upstream/breaking upgrades; no safe non-breaking fix |
| A11 | Zoho write execution | High | `ZOHO_WRITE_ENABLED=true` applied in Render, but live write scope of refresh token and owner-authorized write test unverified | **BLOCKED** | `/api/business-os/readiness` (read connector only); no write performed | Owner must supply write-scoped `ZohoBooks.fullaccess.all` token in Render and authorize a safe test |
| A12 | Expo Go physical device | High | Metro tunnel reachable (`exps://silrous-anonymous-8083.exp.direct`), but Expo Go rejected QR: signed in as `pratham_chouhan73`, Expo CLI not signed in | **BLOCKED** | User device error; `apps/mobile` tunnel script `expo start --tunnel ngrok` | Owner completes `npm.cmd exec --package=expo -- expo login` (or `EXPO_TOKEN`), then scans QR |
| A13 | Cold-start availability | Medium | Intermittent `502` HTML from Render proxy during instance restart/cold start, then recovered to `200` (`uptimeSec: 66` → `399`) | **OPEN (environment)** | `reports/audit/360/live-probes.json` + repeated live checks | Free-tier single instance; no code fix; consider paid plan or warm-up |
| A14 | Auth kill-switch / ephemeral secrets | Medium | `ENFORCE_BUSINESS_OS_AUTH=false` disables auth guards; `SETUP_CODE`/`SESSION_SECRET` auto-regenerate at boot if placeholder in production (`FLUX_OWNER_PASSWORD` throws if <12 chars) | **VERIFIED / ACCEPTED** | `server.ts` lines 211–234, 819; live 401s confirm enforcement active | Ensure Render keeps `ENFORCE_BUSINESS_OS_AUTH=true` and stable generated secrets |

### Prior (already committed, part of audit baseline)
`1463b30` 10-provider AI routing + live mobile startup fixes · `237809b` in-app AI provider key management · `ff22616` frozen Bun lockfile fix · `3f70eaa` Expo Go Metro bundling/tunnel fixes · `c0bad11` secrets canary typing.

---

## 3. Connection Matrix (live production probes)

Harmless read-only checks executed at `2026-12-27T07:07:24Z` via `reports/audit/360/live-probe.mjs`; full output in `reports/audit/360/live-probes.json`. No credentials sent; no data mutated.

| Service / Layer | Endpoint or Resource | Method | Live Result | Notes |
|-----------------|----------------------|--------|-------------|-------|
| Main app health | `/healthz`, `/api/health`, `/health/live` | GET | `200` (102–934 ms) | `{"ok":true,"status":"healthy"}`; HSTS + nosniff + valid `X-Request-Id` |
| Readiness redirect | `/health/ready` | GET | `307` → `/v1/health/ready` | Expected |
| Proxy + Flux readiness | `/readyz` | GET | `200` (2475 ms) | `{"proxy":{"ok":true,"status":200,"mode":"live"},"flux":{"ok":true,"status":200}}`; `X-Frame-Options: DENY`, CSP present |
| Proxy health | `/api/v1/health` | GET | `200` (125 ms) | `mode: "live"`, `zohoConfigured: true`; XFO + CSP present |
| Reliability / Vault | `/v1/health/ready` | GET | `200` (172 ms) | `degradationLevel:0`, `L0 Normal`, `vaultOpen:true`, `auditValid:true`, `kekVersion:1` |
| Business OS readiness | `/api/business-os/readiness` | GET | `200` (817 ms) | `scorePct:97`, `production_ready`, 5/6 ready (`maps_spatial` = configured) |
| PostgreSQL | readiness `cloudsql` | GET | `ready` | `"Connected live · 0 operational record(s), 2 team member(s)"` |
| Firebase Auth + RBAC | readiness `firebase_rbac` | GET | `ready` | `"Firebase configured · 3-tier RBAC active (owner / manager / staff) (2 member(s))"` |
| Zoho Books (read) | readiness `zoho_books` | GET | `ready` | `"Connected live to Zoho Books organization \"Karm Enterprises\" (INR · IN)."` |
| AI / BI engine | readiness `ai_bi` | GET | `ready` | `"Gemini server proxy active (shared with Flux) with deterministic fallback"` |
| Expo mobile backend | readiness `expo_mobile` | GET | `ready` | Live server reachable; physical device blocked (§6) |
| Business OS protected | `/api/business-os/status`, `/overview` (GET/POST), `/secrets/status`, `/zoho/mobile-snapshot` | GET/POST | `401` | `{"error":"Unauthorized: Missing token"}`; forged bearer → `Invalid token` |
| Launch controls | `/api/launch/modules/coverage`, `/backups/status`, `/backups/trigger` (POST), `/ai/policy` | GET/POST | `401` | Backup cron bypass requires `BACKUP_CRON_SECRET` |
| AI suite / DB | `/api/ai-suite/decisions`, `/api/db/me` | GET | `401` | Auth enforced |
| Proxy / Flux / v1 | `/api/v1/invoices` (GET/POST), `/api/v1/flux/ask` (POST), `/v1/events/status`, `/v1/agents`, `/v1/secrets/catalog` (+POST `/v1/secrets`), `/v1/reliability/status`, `/v1/autopilot/status`, `/v1/health/ladder`, `/v1/providers/terms` | GET/POST | `401` | `AUTHENTICATION_REQUIRED` / `Unauthorized: Missing token`; no mutation occurred |
| SPA fallback | `/metrics` (main app) | GET | `200` HTML | Main app returns SPA HTML; no unauthenticated Prometheus metrics exposed |
| CORS allowlist | `Origin: https://karm-os.onrender.com` | GET | `ACAO: https://karm-os.onrender.com`, `ACAC: true` | Preflight `OPTIONS` → `204`, methods `GET, POST, PUT, PATCH, DELETE, OPTIONS` |
| CORS rejection | `Origin: https://example.com`, `exp://localhost:8081` | GET | no `ACAO` header | Strict allowlist; native RN fetch is not browser-CORS-blocked |
| Zoho write API | Zoho Books `/books/v3/*` | — | **BLOCKED** | No owner-authorized write or scope verification performed |
| External AI providers | 10-provider router live completion | — | **BLOCKED** | No provider keys supplied for live calls; rotation/failover verified via unit tests |

---

## 4. Commits Grouped by Fix (`fix/360-audit`)

| Fix | Commit | Message |
|-----|--------|---------|
| Secrets canary typing | `c0bad11` | Fix secrets canary probe type narrowing |
| Dependency security + React type alignment | `0ed6fa4` | Fix Vite critical advisory and React type mismatch |
| Clickjacking guards | `712cec4` | Add clickjacking response headers to main server |
| Windows dev script | `8757d91` | Make predev check cross-platform for Windows |
| Env documentation | `f1756a3` | Document optional deployment env overrides |
| AI router regression tests | `11e6aa6` | Add regression tests for 10-provider routing and failover |
| Mobile live-only regression guards | `d3a85b0` | Add regression guards for mobile live-only startup |
| Audit evidence + report | *(this commit)* | Document 360 audit findings and evidence |

No `.env` file, API key, token, or password is committed. `package-lock.json` and `bun.lock` were kept in sync (verified with `bun install --frozen-lockfile --ignore-scripts` → `1180 packages installed`).

---

## 5. Tests & Commands Executed (real results)

| Command | Exit | Result | Evidence |
|---------|------|--------|----------|
| `npm run typecheck` | 0 | Root + web + proxy + gateway clean | `reports/audit/360/typecheck-final.txt` |
| `npm run typecheck -w apps/mobile` | 0 | Mobile clean after React type alignment | `reports/audit/360/mobile-typecheck.txt` |
| `npm run lint` | 0 | ESLint clean | `reports/audit/360/lint-final.txt` |
| `npm test` | 0 | **255 tests / 0 fail** (69 proxy + 132 flux + 15 gateway + 39 root scripts, incl. 8 new) | `reports/audit/360/test-final.txt` |
| `npm run build` | 0 | All workspaces built (shared, web with Vite 7.3.8, proxy, gateway, mock-zoho) | `reports/audit/360/build-final.txt` |
| `npm run test:e2e` | 0 | `E2E smoke PASS: health, golden invoice, computed-field rejection, idempotency` | `reports/audit/360/e2e-final.txt` |
| `npm run scan:money` | 0 | `Scan passed: 101 source files, 123 files checked, 0 problems.` | `reports/audit/360/scan-money.txt` |
| `npm run verify` | 0 | Full chain (typecheck → lint → test → build → e2e) passed | `reports/audit/360/verify.txt` |
| `npm run predev` | 0 | Cross-platform shared build guard works | terminal |
| `npm.cmd exec --yes --package=bun -- bun install --frozen-lockfile --ignore-scripts` | 0 | `1180 packages installed` (Render Dockerfile parity) | terminal |
| `npm audit --json` | 1 (advisories) | **`0 critical`, 0 high, 12 moderate, 1 low** (down from 2 critical, 7 high; superseded by §10 A24) | `reports/audit/360/npm-audit.txt` |
| `node reports/audit/360/live-probe.mjs` | 0 | 31 endpoint checks + 4 CORS checks logged | `reports/audit/360/live-probes.json` |
| `node reports/audit/env-inventory.mjs` | 0 | 88 env vars used / 137 in `.env.example` / 103 in `render.yaml` | `reports/audit/env-usage.json` |
| Render `list_deploys` / `/healthz` | — | `dep-dcnvjfh5efls73e8au00` (`3f70eaa`) = `live`; `/healthz` 200 healthy | Render MCP + live probes |

---

## 6. BLOCKED List

| # | Blocker | Why blocked | Owner action required |
|---|---------|-------------|----------------------|
| B1 | **Expo Go physical-device verification** | Device showed `signed in to Expo Go as "pratham_chouhan73", but not signed in to Expo CLI`; assistant cannot enter the user's Expo password/token. Earlier assistant background tunnels ended with `Shell.NotFoundError`; current QR is from the owner's own CMD session (`exps://silrous-anonymous-8083.exp.direct`, Metro 8083). | Run `npm.cmd exec --package=expo -- expo login` (or set `EXPO_TOKEN` in the same terminal), then `npm.cmd --prefix apps\mobile run tunnel`, scan QR, and confirm live workspace loads with no demo figures. |
| B2 | **Zoho full-access write setup & test** | Owner asked to "set Zoho all by yourself / provide auth"; paired browser was `connected:false` (`paired-offline`), and no write-scoped refresh token was supplied. `ZOHO_WRITE_ENABLED=true` is applied but scope remains unverified. No real Zoho write performed. | Provide/authorize a `ZohoBooks.fullaccess.all` refresh token in Render (`ZOHO_WRITE_*` / `ZOHO_REFRESH_TOKEN`) through the Dashboard (not in chat), then authorize a harmless read/write acceptance test. |
| B3 | ~~3 remaining high npm advisories~~ **RESOLVED (A24)** | Fixed without breaking changes via top-level overrides; see §10. | None |
| B4 | **Live AI provider completion calls** | No provider API keys supplied for live probing; optional keys are intentionally skipped at boot. | Supply keys in Render Secrets Vault (never in chat/Git) to run live provider/rotation checks. |
| B5 | **Flux owner login / write approvals** | Requires `FLUX_OWNER_PASSWORD` (production-safe, ≥12 chars) and owner session. | Owner performs interactive login in their browser/device. |

---

## 7. Prioritized Risks

1. **P0 — Zoho write capability unverified (B2).** Read connector is live, but full-access write scope is unknown; do not rely on automated writes until an owner-authorized write test passes.
2. **P0 — Mobile live flow not yet confirmed on a real iPhone in Expo Go (B1).** Static/regression checks pass, but runtime Firebase session, AsyncStorage, and QR tunnel need device confirmation.
3. ~~**P1 — Transitive high advisories in mobile bundler/SVG stack (B3).**~~ **Resolved in Cycle 2 (A24):** 0 high advisories remain; 12 moderate + 1 low transitive dev/bundler advisories stay upstream.
4. **P1 — Clickjacking headers fixed locally but not yet deployed.** `fix/360-audit` must be merged to `master` (owner decision) to make `712cec4` live; retest `/healthz` for `XFO: DENY` + CSP after deploy.
5. **P2 — Free-tier single-instance 502 cold starts (A13).** Intermittent 502s during restart; consider a paid plan or health-check warm-up if uptime matters.
6. **P2 — Auth kill-switch & ephemeral auto-generated secrets (A14).** Keep `ENFORCE_BUSINESS_OS_AUTH=true` and stable production secrets in Render.
7. **P3 — Remaining env template drift (A05).** Local/test/internal env vars are not in `.env.example`; full inventory is in `reports/audit/env-usage.json`.

---

## 8. Critical-Path Coverage (17 / 20 = 85%)

| # | Critical Path | Verification Method | Result |
|---|---------------|---------------------|--------|
| 1 | Main app health/liveness/readiness | Live GET `/healthz`, `/api/health`, `/health/live` | PASS |
| 2 | Gateway + proxy + Flux readiness | Live GET `/readyz`, `/api/v1/health` | PASS |
| 3 | Reliability / Secrets Vault health | Live GET `/v1/health/ready` | PASS |
| 4 | Business OS overall readiness | Live GET `/api/business-os/readiness` (97%) | PASS |
| 5 | PostgreSQL live connection | Readiness `cloudsql` check | PASS |
| 6 | Firebase Auth + 3-tier RBAC active | Readiness `firebase_rbac` + live 401 invalid-token check | PASS |
| 7 | Zoho Books read connection | Readiness `zoho_books` ("Karm Enterprises", INR·IN) | PASS |
| 8 | Auth guards on protected endpoints | 22 live GET/POST probes returning 401 | PASS |
| 9 | CORS allowlist + preflight | 4 live Origin/OPTIONS probes | PASS |
| 10 | Security headers (HSTS/nosniff/reqId) | Live probes on all 31 endpoints | PASS |
| 11 | Clickjacking headers (XFO/CSP) | Code fix + `typecheck`/`lint`; gateway live already has them | PASS (local); live pending deploy |
| 12 | 10-provider routing, rotation, failover | 5 unit tests ('ten-provider-router') | PASS |
| 13 | Secrets descriptor no key leakage | Unit test + live `vaultOpen: true` | PASS |
| 14 | Money Law / golden invoice / zero math | `npm run scan:money`, `npm run test:e2e` | PASS |
| 15 | Idempotency + computed-field rejection | `npm run test:e2e` | PASS |
| 16 | Mobile live-only startup & cache/host invalidation | 3 regression tests + source audit | PASS (device pending) |
| 17 | Build/typecheck/lint/unit/E2E & Bun frozen lockfile | `npm run verify`, `npm run typecheck -w apps/mobile`, `bun install --frozen-lockfile` | PASS |
| 18 | Zoho Books write operation | — | **BLOCKED (B2)** |
| 19 | Expo Go on physical iPhone | — | **BLOCKED (B1)** |
| 20 | Live paid AI provider completion | — | **BLOCKED (B4)** |

---

## 9. Post-Merge Live Verification & Updated Blockers (2026-12-29)

### 9.1 Production release
- `origin/master` commits `7958ed2` (13-provider AI failover, Free Assistant, Flux Workspace, durable Postgres, gateway/proxy/web updates) and `bd9bf8c` (Firebase default DB ID `default`) merged into `fix/360-audit` at `f524f48`; sole conflict in `src/routes/v1-control-center.ts` resolved preserving stricter Secrets Vault probe typing.
- PR #2 (`fix/360-audit` → `master`) merged as `68dd73950e445f45fe74c302f1fb2200c6d82c1b`; Render auto-deploy `dep-dcpt2u7b9u1s7390dlpg` → **`live`** at `15:31:44Z`.
- Live retest: `GET /healthz` → `200`, `x-frame-options: DENY`, `content-security-policy: frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, HSTS, `nosniff`, valid `x-request-id`; `node reports/audit/360/live-probe.mjs` → 31 endpoint checks + 4 CORS checks; `/readyz` → `proxy.live=true, flux.ok=true`.
- Full `npm run verify` (259 tests / 0 fail), `npm run typecheck -w apps/mobile`, and `expo export --platform ios` (1118 modules) passed on the merged tree.

### 9.2 New live regression — Zoho OAuth `invalid_client` (A15, **BLOCKED**)
- `/api/business-os/readiness` now reports **65% / `setup_required`** (`zoho_books: action_needed`): `Zoho (in) returned "invalid_client"`.
- Direct read-only token-endpoint probes using the three Render credential sets (`ZOHO_*`, `ZOHO_READ_*`, `ZOHO_WRITE_*`) against `accounts.zoho.in`, `.com`, `.eu`, `.com.au` all returned `error=invalid_client`. This is upstream Zoho client rejection, not a code/region selection bug; no secret values were printed.
- **Owner action:** re-create/verify the Zoho Self-Client in Zoho API Console (with `ZohoBooks.fullaccess.READ`, or `.all` for writes), regenerate its refresh token, and update the corresponding Render env vars; then re-run `/api/business-os/readiness`.

### 9.3 Fixes applied after deploy (pending next release)
| ID | Area | Result | Evidence |
|----|------|--------|----------|
| A16 | `node-forge@1.4.5` high X.509 advisories | **FIXED** — `node-forge@1.5.0` override in `package.json`, `package-lock.json`, `bun.lock`; `npm audit` high count 4 → 3 | `npm.cmd install --ignore-scripts`, `npm audit --json` (18 vulnerabilities: 1 low, 14 moderate, 3 high) |
| A17 | Google iOS OAuth redirect `400` | **FIXED in code** — `apps/mobile/src/screens/AuthSignInScreen.tsx` now pins `com.googleusercontent.apps.57988316448-l8fe6itv249mofm71ig5mukhpd3ivj14:/oauthredirect` instead of `makeRedirectUri` (which in Expo Go returns `rta-karm://` / `exp://...`, causing `redirect_uri_mismatch`), and surfaces OAuth error guidance; regression test added in `scripts/google-mobile-auth.test.mjs` | `npm run typecheck -w apps/mobile`, `node --test scripts/google-mobile-auth.test.mjs` |

### 9.4 Updated BLOCKED list (supersedes B1–B5 where noted)
| # | Blocker | Why blocked | Owner action |
|---|---------|-------------|--------------|
| B6 | **Zoho OAuth `invalid_client` (P0)** | All 3 credential sets rejected by Zoho across all DC endpoints; readiness 65% | Verify/re-create Zoho Self-Client and refresh token in Zoho API Console, update Render env vars |
| B7 | **Google Cloud Console OAuth client / consent screen** | Console now redirects to `enable-mfa` for `prathamchouhan73@gmail.com`; assistant cannot complete owner MFA or enter passwords | Complete MFA, verify the iOS client's authorized redirect URI equals the reversed-client-ID URI above, and add the sign-in account as a test user on the OAuth consent screen (Testing mode), then confirm Google sign-in on iPhone |
| B1 | Expo Go physical-device acceptance | Tunnel providers (ngrok/Expo managed) timed out or failed DNS on this network; LAN Metro served `exp://192.168.31.222:8081` with iOS bundle 7.6 MB, but device acceptance could not be performed by assistant | Scan LAN QR on same Wi-Fi (or retry tunnel after network/DNS recovery) and complete Google/Email sign-in |
| B2 | Zoho full-access write test | No valid Zoho OAuth client + no owner-authorized write test | After B6, supply `ZohoBooks.fullaccess.all` token in Render and authorize a harmless write acceptance test |
| B3 | ~~3 high npm advisories~~ **RESOLVED (A24)** | Top-level overrides install patched `css-select@7.0.0`/`domutils@4.1.2`/`css-what@8.1.0` and `image-size@2.0.4` (CJS-compatible with Metro); `npm audit` now 0 high | No owner action; see §10 |
| B4/B5 | Live paid AI completion / Flux owner session | No paid calls permitted by zero-cost policy; owner password/session required | Owner performs interactive verification if desired |

---

## 10. Cycle 2 — Typography, Proprietary Iconography & 438-Reference UI (2026-12-30)

### 10.1 Root causes and fixes
| ID | Area | Finding | Status | Fix / Evidence |
|----|------|---------|--------|----------------|
| A18 | Third-party web icons | 185 Lucide glyphs imported across 86 web files; `lucide-react@1.77.0` declared and bundled | **FIXED** | `apps/web/src/components/common/KarmSvgIcons.tsx` (185 original KARM SVG glyph exports, >=90 authored path primitives); Vite + TS alias maps legacy specifier to first-party icons; dependency and both lockfiles cleaned |
| A19 | Third-party mobile icons & fonts | `@expo/vector-icons` (Ionicons) in `App.tsx`; system platform fonts despite self-hosted OFL assets | **FIXED** | `KarmIcon` tab bar + offline/empty states; `useFonts` loading Space Grotesk, Inter, JetBrains Mono, Noto Sans Devanagari; `apps/mobile/package.json` and lockfiles cleaned |
| A20 | Mobile type scale drift | `MOBILE_TYPOGRAPHY` used hard-coded sizes/weights instead of the 15-level responsive scale | **FIXED** | `apps/mobile/src/theme.ts` derives every role from `typeStyle()` in `apps/mobile/src/design/typography.ts` (tabular figures, Devanagari companion, no green success) |
| A21 | 438 references not applied | Catalogue existed only as data with generic `verify` strings and no rendered UI | **FIXED** | Exact 438 entries (60/60/60/60/60/69/69) now carry exact `liveField`, valid `route`, `action`, `textFallback` and `route=…;field=…;no-demo-fallback` verification; mounted in web `Gallery.tsx` (`ReferenceRegistry`) and mobile `MoreSettingsScreen.tsx` (`ReferenceFieldGuide`); 7 original SVG motif families, live-data-only values, working click actions, honest no-cached state |
| A22 | Regression coverage | No guards for third-party icons or catalogue/live-field integrity | **FIXED** | `scripts/icon-rule.test.mjs`, `scripts/master-references.test.mjs`, expanded `scripts/green-rule.test.mjs`, `scripts/emoji-rule.test.mjs` |
| A23 | Emoji/dingbat pictographs | 12 remaining pictographs in web/mobile UI text | **FIXED** | Replaced with proprietary KARM SVG glyphs (`X`, `Star`, `Zap`, `Lock`, `MapPin`) or plain text labels; guarded by `scripts/emoji-rule.test.mjs` |
| A24 | Transitive high npm advisories (B3 resolved) | `css-select@5.2.2`, `domutils@3.2.2` (via `react-native-svg@15.16.0`) and `image-size@1.2.1` (via `metro@0.81.5`) | **FIXED** | Top-level safe overrides `css-select@7.0.0`, `domutils@4.1.2`, `css-what@8.1.0`, `metro`→`image-size@2.0.4` (CJS export compatible with Metro; `require('css-select')` verified on Node 22); `npm prune --ignore-scripts`; `npm audit`: 0 high, 0 critical (1 low, 12 moderate) |

### 10.2 Verification evidence
- `npm.cmd run typecheck -w apps/mobile` → exit 0; `npm.cmd run -w apps/web typecheck` → exit 0.
- `node --test scripts/icon-rule.test.mjs scripts/green-rule.test.mjs scripts/master-references.test.mjs scripts/emoji-rule.test.mjs` → **8/8 pass** (438-count, valid routes against `router.tsx`, live field existence against `LiveWorkspacePayload`/`WorkspaceSnapshot`, web–mobile catalogue parity, zero third-party icon packages, zero green UI literals, zero emoji/dingbat pictographs).
- `npm.cmd run verify` → **PASS** on the complete tree: typecheck (root/web/proxy/gateway), eslint, 269 tests (69 proxy + 134 flux + 16 gateway + 50 scripts), full build (web 620 modules, PWA precache 76 entries), E2E smoke.
- `npm audit --json` → **13 vulnerabilities (1 low, 12 moderate, 0 high, 0 critical)**; extraneous `@expo/vector-icons`/React Native 0.76.6 tree pruned.
- PR #5 (`61772a5`) → first Render deploy `dep-dcqhevrncjis739cq7q0` failed at `bun install --frozen-lockfile`: `lockfile had changes, but lockfile is frozen / overrides in package.json changed since bun.lock was saved`. **Root cause:** `package.json` overrides updated via npm without regenerating `bun.lock`. **Fix:** regenerated `bun.lock` with `bun 1.5.0 install --lockfile-only --ignore-scripts`, merged PR #6 (`71050d6`) to `master`.
- Live `GET https://karm-os.onrender.com/api/health` → `200 {"ok":true,"status":"healthy","service":"karm-app"}`.
- Live `GET https://karm-os.onrender.com/api/business-os/readiness` → `200`, `scorePct: 65`, `tier: setup_required` (Zoho OAuth `invalid_client` unchanged — blocker B6).
- Detailed evidence: `reports/audit/360/cycle2-design.txt`.

### 10.3 Green rule disclosure
The supplied Google sign-in mark (`apps/web/src/app/components/GoogleSignInButton.tsx`) remains the only green literal in first-party source (allowlisted by `scripts/green-rule.test.mjs`); it is an unmodified brand mark, not a UI success or primary colour. Every ṚTA/KARM surface uses non-green sky/indigo/violet/amber/rose tokens with icon + text labels for status.

## 11. Cycle 3 — Live Deploy Verification & Web Live-Only Fix (2026-12-30)

| ID | Area | Finding | Status | Fix / Evidence |
|----|------|---------|--------|----------------|
| A25 | Web demo auto-restoration & fabricated Flux context | Persisted `karm_demo_workspace=1` and `?autostart=1` auto-restored sample figures (`₹1.41 Cr`, `DEMO RECORDS · LABELLED`) on `/today`; Login offered "Explore demo workspace"; `workspace.tsx` seeded state from `DEMO_SNAPSHOT` and sent hardcoded sample financials (`14_100_000`, `21_000_000`, `18_600_000`) to `/api/business-os/ai/qa`; `LiveTicker` labelled non-live source as Zoho source of truth | **FIXED** | Removed demo persistence/autostart/`enterDemo` from `auth.tsx` with legacy-key cleanup on boot; removed demo entry from `Login.tsx`; added blank `EMPTY_LIVE_SNAPSHOT` / `EMPTY_FLUX_GREETING`; Flux QA context now derives cash from live snapshot; ticker shows `AWAITING LIVE ZOHO LEDGER` until `source === 'live'`; guarded by `scripts/web-live-only.test.mjs` |
| A26 | Unreferenced sample workspace module | 1,400-line `apps/web/src/app/demo.ts` still shipped sample financial records in source | **FIXED** | Deleted unused module; guard added to `scripts/web-live-only.test.mjs` (bundle hash unchanged — already tree-shaken) |

### 11.1 Live deploy verification (PR #6, `71050d6`)
- Deploy `dep-dcqhgdmk1f9s738so4bg` live; bundles `index-6QHHVbcG.js`, `index-BkU9JSP1.css`; `/fonts/type.css` serves 8 self-hosted `@font-face` declarations and all 5 WOFF2 assets return `200 font/woff2`.
- Browser computed styles: `--font-display` Space Grotesk, `--font-interface` Inter, `--font-numeric` JetBrains Mono; 0 green computed styles, 0 emoji/dingbats, 92 original KARM SVGs; live CSS 0 green hex/rgb literals.
- During zero-downtime rollout one early HTML fetch served a cached prior bundle; hard reload after deploy live confirmed the new bundle and locked type families.
- `/api/health` 200 healthy; `/api/business-os/readiness` 200 `65% / setup_required` (Zoho OAuth `invalid_client`, owner-only blocker B6).
- PR #7 (`aa40ca4d`) → Render deploy `dep-dcqih78m7kps739hhpp0` **live** 15:54:56Z; browser reload on `/today?audit=cycle3` shows login gate only, `karm_demo_workspace` cleared (`null`), no `₹1.41 Cr` / `DEMO RECORDS` / demo entry, locked type families, 0 console errors, 0 KARM green styles (only the allowlisted Google "G" mark `rgb(52,168,83)` inside "Sign in with Google").
- Full `npm.cmd run verify` → **PASS** (272 tests: 69 proxy + 134 flux + 16 gateway + 53 scripts; 0 lint errors/warnings; 620 modules built; E2E smoke PASS); `npm.cmd run typecheck -w apps/mobile` PASS; `npm.cmd run scan:money` → 0 problems; `npm audit` → 0 high, 0 critical (1 low, 12 moderate); `node reports/audit/360/live-probe.mjs` → 31 endpoint checks + 4 CORS checks, security headers HSTS/nosniff/XFO DENY/CSP/valid request ID.
- Detailed evidence: `reports/audit/360/cycle3-live-only.txt`, `reports/audit/360/live-probes.json`.

---

## 12. Cycle 4 — Zoho Live Connection Resolved & Returning-Client Safety (2026-12-31)

### 12.1 Owner-account connection resolved (B6)
- Created a fresh Zoho Self Client in `api-console.zoho.in` while the owner was signed in, generated a 3-minute `ZohoBooks.fullaccess.all` grant code, and exchanged it immediately at `accounts.zoho.in/oauth/v2/token` for a permanent refresh token.
- **Root cause of prior `invalid_code`:** self-client grant codes are single-use and expire in 3 minutes; the old "Generated Code" popup retained a previously consumed code until closed and reopened. Exchanging a freshly generated code immediately succeeded.
- Queried `GET /books/v3/organizations` with the resulting access token and confirmed the sole organisation is `Karm Enterprises` (`organization_id: 60073102125`, INR · IN); read-only checks on `/books/v3/invoices` and `/books/v3/contacts` returned `code: 0` with live records.
- Updated Render `ZOHO_CLIENT_ID`, `ZOHO_CLIENT_SECRET`, `ZOHO_REFRESH_TOKEN`, `ZOHO_DC=in`, `ZOHO_ORG_ID=60073102125`, `ZOHO_MODE=live` (merged, no duplicate `ZOHO_READ_*`/`ZOHO_WRITE_*`; writes remain disabled). Deploy `dep-dcqu41nb9u1s73b8o790` live.
- Live `GET /api/business-os/readiness` → **97% / `production_ready`**, `zoho_books: ready` ("Connected live to Zoho Books organization "Karm Enterprises" (INR · IN)"). `maps_spatial` remains `configured` with interactive fallback maps (zero-cost policy, no paid Maps billing).

### 12.2 Returning-browser defects found and fixed
| ID | Area | Finding | Status | Fix / Evidence |
|----|------|---------|--------|----------------|
| A27 | Stale PWA bundle on returning browsers | With `registerType: 'prompt'`, a waiting Workbox service worker was never applied while the user stayed in the tab; a returning browser kept running an old cached bundle that still showed `DEMO WORKSPACE` and `₹1.41 Cr` even though the live bundle removed demo state | **FIXED** | `apps/web/src/main.tsx` auto-applies a waiting service worker (`SKIP_WAITING` + reload on `controllerchange`) whenever `hasUnsavedInput()` is false; `SwUpdateToast` still defers with a clear prompt when a form has unsaved input. Guard in `scripts/web-live-only.test.mjs`. |
| A28 | Google sign-in popup blocked | Pressing "Sign in with Google" in a popup-blocking browser failed with raw `Firebase: Error (auth/popup-blocked)` | **FIXED** | `apps/web/src/lib/firebase.ts` falls back to `signInWithRedirect` on `auth/popup-blocked` and restores the OAuth access token via `getRedirectResult` on return; guard in `scripts/web-live-only.test.mjs`. |

### 12.3 Live verification evidence
- Full `npm.cmd run verify` **PASS**: 275 tests (69 proxy + 134 flux + 16 gateway + 56 scripts), 0 lint errors/warnings, 620-module web build, E2E smoke PASS.
- Merged PR #11 (`b7946b10`) → Render deploy `dep-dcqugbcs728c73b09ui0` **live** (`index-CZuNO8AQ.js`); live bundle contains `auth/popup-blocked` redirect fallback and `SKIP_WAITING` auto-apply, with zero `DEMO WORKSPACE` / `₹1.41 Cr` strings.
- Google sign-in in a popup-blocking browser now redirects to Google's account chooser (verified live); in-app embedded browser blocks Firebase's third-party redirect handler storage, so full OAuth completion must be confirmed in Safari/Chrome on iPhone.
- Live probe (`node reports/audit/360/live-probe.mjs`): 31 endpoint checks + 4 CORS checks; only `GET /health/ready -> 307` (expected redirect); HSTS, `nosniff`, `XFO: DENY`, CSP and valid request ID present.
- Live bundle `index-BLUGYrdw.js` / `index-BtzcJJs5.css`: no `DEMO WORKSPACE`, no `₹1.41 Cr`; after service-worker activation `karm_demo_workspace` cleared to `null`, login gate only, 5 locked font families loaded, 0 green computed styles, 0 demo text.
- `GET /api/health` → `200 healthy`; login gate displays "Zoho Books connected".

---

## 13. Cycle 5 – Live Auth Hardening, Flux Gateway Fix & Zoho Write Guard (2026-12-31 to 2027-01-01)

### 13.1 Fixes merged to `master`
| ID | Area | Finding | Status | Fix / Evidence |
|----|------|---------|--------|----------------|
| A29 | Live auth fail-open | Sign-in bridge failures could be swallowed and the web client could enter a practice fallback | **FIXED** | `apps/web/src/app/auth.tsx` fails closed with `LIVE_ZOHO_REQUIRED`; raw `/api/business-os/*` fetches in `apps/web/src/app/workspace.tsx` carry bearer token; `apps/web/src/main.tsx` explicitly checks `reg.update()` for a waiting worker. PR #13 (`121a921` → `6cf82d5`), Render deploy `dep-dcqutnuk1f9s739gupo0` live. |
| A30 | Flux "Find me best vendor for MS nut bolt" | `Request JSON exceeds allowed nesting depth (12) or contains restricted keys` from `/api/v1/flux/ask` | **FIXED** | Exact root cause: `history` and `scope` were absent from gateway allowlist, while `role` was wrongly in `FORBIDDEN_KEYS` despite `history[i].role` being chat data. `apps/gateway/src/server.mjs` now accepts bounded `history`/`scope` and still blocks `roles`, `admin` and org privilege keys; regression in `apps/gateway/src/server.test.mjs`. PR #14 (`22cc1a7` → `2e1b94aa`), Render deploy `dep-dcqv9ouk1f9s739hbou0` live. |
| A31 | Browser write promotion | `/secrets/connect-zoho` `enableWrites` could treat read credentials as write-capable | **FIXED** | `src/routes/business-os.ts` requires dedicated `ZOHO_WRITE_CLIENT_ID/SECRET/REFRESH_TOKEN` that differ from read credentials; UI copy in `ZohoKeySignInForm.tsx`, `ZohoWriteModal.tsx`, `ZohoActionsModal.tsx` distinguishes live read connection from write approval; guards in `apps/gateway/src/config.test.mjs` and `scripts/web-live-only.test.mjs`. PR #15 (`413105e` → `a2f5417`), Render deploy `dep-dcr00p3rjlhs73cdfr9g` live. |
| A32 | Misleading write-status response | `/secrets/connect-zoho` echoed the browser request checkbox as `writeEnabled` even when the server kept writes off | **FIXED** | Response now reports the effective `ZOHO_WRITE_ENABLED === 'true'` state plus `writeApprovalNote` when dedicated owner-authorised write credentials are absent; regression guard in `scripts/web-live-only.test.mjs`. PR #16 (`39239a3` → `7e3cd031`), Render deploy `dep-dcrtrq6k1f9s73bk7eq0` live. |

### 13.2 Verification evidence
- `npm.cmd run verify` **PASS** after each PR: 278 tests (69 proxy + 134 flux + 17 gateway + 58 scripts), 0 lint errors/warnings, typecheck (root/web/proxy/gateway), 620-module web build (PWA precache 76 entries), E2E smoke PASS.
- `npm.cmd run scan:money` **0 problems**; `npm.cmd run typecheck -w apps/mobile` **PASS**; focused gateway and web guard tests **18/18 pass**.
- Live `GET /api/health` **200 healthy**; `GET /api/business-os/readiness` **200 `97% / production_ready`**, `zoho_books: ready` ("Connected live to Zoho Books organization \"Karm Enterprises\" (INR · IN)"); `maps_spatial` remains `configured` with interactive fallback maps under the zero-cost policy.
- `node reports/audit/360/live-probe.mjs`: 31 endpoint checks + 4 CORS checks; only `GET /health/ready -> 307` (expected redirect); HSTS, `nosniff`, `XFO: DENY`, CSP and valid request ID present.
- Live bundle `index-Cks_HTYP.js` and `dist/sw.js` precache match; `GET /api/v1/auth/session` anonymous until sign-in.
- Free-tier cold starts occasionally returned a transient Render 502 before `/healthz` warm-up; after warm-up `/healthz`, `/api/health`, readiness and `/` all returned `200`, with no server-failure event recorded.

### 13.3 Remaining owner-only item (B2)
Live Zoho writes remain intentionally off. Render has no `ZOHO_WRITE_ENABLED`, `ZOHO_WRITE_CLIENT_ID`, `ZOHO_WRITE_CLIENT_SECRET`, `ZOHO_WRITE_REFRESH_TOKEN`, `ZOHO_WRITE_DC`, or `ZOHO_WRITE_ORG_ID`. Activating writes requires the Zoho account owner to authorise a separate Self-Client with `ZohoBooks.fullaccess.all` and set those values in the Render Dashboard (never identical to read credentials), followed by one harmless live draft-write/void/delete acceptance test. Full Google OAuth completion and physical iPhone Google/Email sign-in also remain owner-confirmation items.

---

*No secrets in this report. All evidence in `reports/audit/360/` and `reports/audit/env-usage.json`.*
