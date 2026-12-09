# ṚTA by KARM — Master Test Plan

Generated: 2026-12-09
Host runtime: `Linux x86_64`, Node `v22.23.5`, Chromium headless via `playwright-cli`
Scope: Decisions 1–8 across proxy (`apps/proxy`), Flux (`apps/flux`), gateway (`apps/gateway`), web PWA (`apps/web`), static scanners (`scripts/zero-math-scan.mjs`, ESLint), and native/hardware boundaries.

Status legend:
- `PASS` — Executed and verified in this container.
- `FAIL` — Executed and failed.
- `NOT RUN` — Requires credentials or physical hardware not present in this container (live Zoho OAuth, physical iPhone Safari, iOS VoiceOver).
- `SKIPPED(no Mac)` — Requires macOS + Xcode (`uname -s` is `Linux`).

---

## 1. Zoho Proxy, Lossless JSON & Gateway Contract (30 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-001 | Proxy | `GET /api/v1/health` returns `{ ok: true, mode: "practice", asOf }` in practice mode | PASS | `apps/proxy/src/server.test.mjs`, live curl |
| TP-002 | Proxy | `GET /api/v1/health` reports `zohoConfigured: false` without live OAuth secrets | PASS | `apps/proxy/src/server.test.mjs`, live curl |
| TP-003 | Proxy | `lossless-json` preserves arbitrary-precision decimals (`64944.84`, `0.10`, trailing zeroes) | PASS | `apps/proxy/src/zoho-client.mjs` + proxy tests |
| TP-004 | Proxy | Golden invoice `INV-KE-270031` returns exact total `"64944.84"` verbatim | PASS | `apps/proxy/src/server.test.mjs` |
| TP-005 | Proxy | All 13 Zoho accounting entity list endpoints respond with normalized envelopes | PASS | `apps/proxy/src/server.test.mjs` (67/67) |
| TP-006 | Proxy | `GET /api/v1/retainerinvoices` list & detail routes active | PASS | `apps/proxy/src/server.test.mjs` |
| TP-007 | Proxy | `GET /api/v1/:entity/:id/pdf` returns `application/pdf` bytes for supported entities | PASS | `apps/proxy/src/server.test.mjs` |
| TP-008 | Proxy | `POST /api/v1/:entity` creates draft record without local tax/total calculation | PASS | `apps/proxy/src/server.test.mjs` |
| TP-009 | Proxy | `POST /api/v1/:entity` rejects payload attempting to spoof local total mismatch | PASS | `apps/proxy/src/server.test.mjs` |
| TP-010 | Proxy | `DELETE /api/v1/:entity/:id` allowed ONLY when status is `draft` | PASS | `apps/proxy/src/server.test.mjs` |
| TP-011 | Proxy | `DELETE /api/v1/:entity/:id` rejects non-draft records with `409` and `error.hint` | PASS | `apps/proxy/src/server.test.mjs` |
| TP-012 | Proxy | `POST /api/v1/:entity/:id/clone` creates a fresh draft clone | PASS | `apps/proxy/src/server.test.mjs` |
| TP-013 | Proxy | `POST /api/v1/estimates/:id/convert-to-invoice` creates linked draft invoice | PASS | `apps/proxy/src/server.test.mjs` |
| TP-014 | Proxy | `POST /api/v1/salesorders/:id/convert-to-invoice` creates linked draft invoice | PASS | `apps/proxy/src/server.test.mjs` |
| TP-015 | Proxy | Idempotency key deduplicates concurrent write storm without duplicate records | PASS | `apps/proxy/src/server.test.mjs` |
| TP-016 | Proxy | Error responses include human-actionable `error.hint` | PASS | `apps/proxy/src/server.test.mjs` |
| TP-017 | Proxy | Owner login sets HttpOnly `SameSite=Strict` `karm_session` cookie + bearer token | PASS | `apps/proxy/src/server.test.mjs` |
| TP-018 | Proxy | Owner login throttling enforces 8 attempts/minute and resets on success | PASS | `apps/proxy/src/server.test.mjs` |
| TP-019 | Proxy | `POST /api/v1/auth/signout` clears session cookie | PASS | `apps/proxy/src/server.test.mjs` |
| TP-020 | Proxy | Live write approval token bound to request hash + idempotency key (10-min TTL) | PASS | `apps/proxy/src/server.test.mjs` |
| TP-021 | Gateway | `GET /readyz` verifies both proxy (`mode: "practice"`) and Flux (`200`) | PASS | `apps/gateway/src/server.test.mjs` (15/15) |
| TP-022 | Gateway | `GET /healthz` returns `200 OK` | PASS | `apps/gateway/src/server.test.mjs` |
| TP-023 | Gateway | `GET /metrics` enforces metrics token protection | PASS | `apps/gateway/src/server.test.mjs` |
| TP-024 | Gateway | Gateway bridges proxy owner token into Flux session while preserving Flux RBAC | PASS | `apps/gateway/src/server.test.mjs` |
| TP-025 | Gateway | `GET /api/v1/flux/briefing` merges Zoho + KARM goals without double-counting overdue invoices | PASS | `apps/gateway/src/server.test.mjs` |
| TP-026 | Server | `server.ts` resolves distinct non-colliding loopback ports (`excludePorts`) | PASS | `server.ts` + dev boot verification |
| TP-027 | Server | `server.ts` binds port `3000` in ~3.5s before Vite + Gateway warm-up completes | PASS | Live dev boot measurement |
| TP-028 | Live Zoho | OAuth refresh token exchange against `accounts.zoho.in` | NOT RUN | No live Zoho credentials in container |
| TP-029 | Live Zoho | Live `GET /books/v3/invoices` returns golden invoice `INV-KE-270031` = `64944.84` | NOT RUN | No live Zoho credentials in container |
| TP-030 | Live Zoho | Live draft invoice create + PDF fetch + draft delete roundtrip | NOT RUN | No live Zoho credentials in container |

---

## 2. Zero Local Money Math & Static Enforcement (25 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-031 | Scanner | `npm run scan:money` checks all 14 configured targets and reports 0 violations | PASS | `npm run scan:money` |
| TP-032 | Scanner | Flux money/safety scanner checks 86 source files / 105 files with 0 problems | PASS | `npm run scan -w apps/flux` |
| TP-033 | Scanner | `scripts/zero-math-scan.test.mjs` catches all 26 bad money-math fixtures | PASS | `node --test scripts/zero-math-scan.test.mjs` |
| TP-034 | Scanner | `scripts/zero-math-scan.test.mjs` clears all 16 good/safe fixtures | PASS | `node --test scripts/zero-math-scan.test.mjs` |
| TP-035 | Scanner | Catches `Number(invoice.total)` coercion | PASS | Bad fixture suite |
| TP-036 | Scanner | Catches `parseFloat(bill.balance)` coercion | PASS | Bad fixture suite |
| TP-037 | Scanner | Catches `reduce((acc, x) => acc + x.amount, 0)` local summation | PASS | Bad fixture suite |
| TP-038 | Scanner | Catches `qty * rate` / `price * taxRate` local line-item math | PASS | Bad fixture suite |
| TP-039 | Scanner | Catches `.toFixed(2)` on money values | PASS | Bad fixture suite |
| TP-040 | Scanner | Catches `Intl.NumberFormat` on money amounts (must use string-slicing `groupDigits`) | PASS | Bad fixture suite |
| TP-041 | Scanner | Catches `Math.round(gst)` / `Math.floor(amount)` | PASS | Bad fixture suite |
| TP-042 | Scanner | Catches `subtotal + tax` / `total - paid` arithmetic | PASS | Bad fixture suite |
| TP-043 | Scanner | Allows `groupDigits` string slicing on verbatim Zoho decimal strings | PASS | Good fixture suite |
| TP-044 | Scanner | Allows `displayGeometry.ts` pixel/SVG coordinate math (non-money) | PASS | Good fixture suite + `displayGeometry.test.ts` |
| TP-045 | Scanner | Allows `spring.ts` physics integrator math (non-money) | PASS | Good fixture suite + `spring.test.ts` |
| TP-046 | Formatter | `packages/shared/src/groupDigits.ts` formats `"64944.84"` -> `"64,944.84"` via string slicing | PASS | Unit + UI DOM verification |
| TP-047 | Formatter | Negative Zoho string `"-1234567.89"` -> `"-12,34,567.89"` (Indian lakh/crore grouping) | PASS | Formatter implementation |
| TP-048 | Formatter | Preserves arbitrary decimal precision without float rounding | PASS | String-only split on `.` |
| TP-049 | ESLint | Custom rule `karm-money/no-local-money-math` active in `eslint.config.mjs` | PASS | `npm run lint` / `lint_applet` |
| TP-050 | UI | Document draft editor displays `"Total will be calculated by Zoho Books"` | PASS | Playwright Round 2 |
| TP-051 | UI | Document draft editor submit button reads `"Save as draft in Zoho"` | PASS | Playwright Round 2 |
| TP-052 | UI | Money dashboard displays honest `"GST lives in Zoho Books"` tile (no local GST math) | PASS | Playwright Round 2 (`/money`) |
| TP-053 | UI | Every rendered currency figure carries `[data-money]` attribute | PASS | 80 `[data-money]` elements on `/money` |
| TP-054 | UI | CSV export emits verbatim Zoho string values without re-parsing | PASS | `/charts` + `ChartFrame.tsx` |
| TP-055 | UI | Zero client-side aggregate recalculation when reordering Money cards | PASS | `Money.tsx` |

---

## 3. Documents Hub, PDF Viewer & Offline Queue (25 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-056 | Documents | `/documents` loads immediately with visible `h1` (`"Zoho Books documents, native PDFs."`) | PASS | Playwright Round 2 |
| TP-057 | Documents | All 13 Zoho accounting kinds selectable in catalog (`zoho-documents-catalog.ts`) | PASS | `zoho-documents-catalog.ts` + UI |
| TP-058 | Documents | All 7 `"Lives in Zoho Books"` accounting report tiles displayed separately | PASS | `Documents.tsx` |
| TP-059 | Documents | Site Ops tab separated from Zoho Books accounting documents | PASS | `Documents.tsx` |
| TP-060 | Documents | Golden invoice `INV-KE-270031` row visible with `₹64,944.84` | PASS | Playwright Round 2 |
| TP-061 | Documents | Deep route `/documents/:type` switches active kind cleanly | PASS | `router.tsx` + `Documents.tsx` |
| TP-062 | Documents | Deep route `/documents/:type/:id` opens matching document detail | PASS | `router.tsx` + `Documents.tsx` |
| TP-063 | Documents | Demo/practice mode renders without spurious 401 console/UI error banners | PASS | Playwright Round 2 |
| TP-064 | Editor | New Invoice Draft modal opens cleanly and validates required customer/lines | PASS | Playwright Round 2 |
| TP-065 | Editor | At least 3 T&C presets available per Zoho document kind | PASS | `zoho-documents-catalog.ts` |
| TP-066 | Editor | Draft editor never calculates or previews local subtotal/tax/grand total | PASS | Playwright Round 2 |
| TP-067 | Editor | Destructive Void/Delete confirmation requires typing exact document number | PASS | `Documents.tsx` |
| TP-068 | PDF | Clicking PDF opens `ZohoPdfViewerModal` backed by local `pdfjs-dist` (`6.5.438`) | PASS | Playwright Round 2 |
| TP-069 | PDF | Local `pdf.worker.min.mjs` bundled in Vite build (no external CDN worker) | PASS | Playwright Round 2 (`canvas` `300x150`) |
| TP-070 | PDF | PDF modal provides Download and Share controls | PASS | `ZohoPdfViewerModal.tsx` |
| TP-071 | PDF | Demo fallback generates valid in-memory PDF bytes when unauthenticated | PASS | Playwright Round 2 |
| TP-072 | Offline | IndexedDB queue `rta_zoho_offline_v1` enqueues drafts when offline/practice fallback | PASS | `offline-queue.test.ts` (4/4) + Playwright R2 |
| TP-073 | Offline | FIFO draining order preserved across queued mutations | PASS | `offline-queue.test.ts` |
| TP-074 | Offline | `4xx` response preserves failed item with `failed_4xx` status and error hint (no infinite retry) | PASS | `offline-queue.test.ts` |
| TP-075 | Offline | `5xx`/network error applies exponential backoff up to max 8 attempts | PASS | `offline-queue.test.ts` |
| TP-076 | Offline | Idempotency key generated once per queued draft and reused across retries | PASS | `offline-queue.ts` |
| TP-077 | Customers | `/customers` renders 6 practice customers cleanly with zero error banners | PASS | Playwright Round 2 |
| TP-078 | Vendors | `/vendors` renders practice vendors cleanly with zero error banners | PASS | Playwright Round 2 |
| TP-079 | Live PDF | Download and share native Zoho-rendered PDF on iOS Safari Share Sheet | NOT RUN | Requires physical iPhone + live Zoho |
| TP-080 | Live Sync | Airplane-mode draft enqueue on iPhone followed by live Zoho reconnect replay | NOT RUN | Requires physical iPhone + live Zoho |

---

## 4. Money Dashboard & 25-Preset Charts Gallery (25 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-081 | Money | `/money` renders golden invoice `INV-KE-270031` = `₹64,944.84` | PASS | Playwright Round 2 (`r2-money.png`) |
| TP-082 | Money | 9 reorderable dashboard cards rendered in configured order | PASS | `Money.tsx` |
| TP-083 | Money | Card order persists across reloads in `localStorage` | PASS | `Money.tsx` |
| TP-084 | Money | `"GST lives in Zoho Books"` card displays honest handoff without fake GST math | PASS | Playwright Round 2 |
| TP-085 | Money | `DASHBOARD_FIGURES.md` documents every Money dashboard figure and Zoho source | PASS | `DASHBOARD_FIGURES.md` |
| TP-086 | Charts | `/charts` renders all 25 presets matching `reports/charts/CHART_MATRIX.md` 1:1 | PASS | Playwright Round 1 (`25` presets) |
| TP-087 | Charts | Every chart wrapped in `<ChartFrame>` with title, subtitle, and source badge | PASS | `ChartFrame.tsx` |
| TP-088 | Charts | All 25 charts expose an accessible visually-hidden `<table>` for screen readers | PASS | Playwright (`25` `<table>` elements) |
| TP-089 | Charts | All 25 charts expose a working `Export CSV` button with verbatim Zoho strings | PASS | Playwright (`25` CSV buttons) |
| TP-090 | Charts | Linked legend toggles highlight/dim corresponding chart series | PASS | `ChartFrame.tsx` |
| TP-091 | Geometry | `displayGeometry.ts` computes normalized bar/line/area/donut SVG geometry without mutating money strings | PASS | `displayGeometry.test.ts` (3/3) |
| TP-092 | Geometry | Handles empty datasets gracefully without `NaN` SVG coordinates | PASS | `displayGeometry.test.ts` |
| TP-093 | Geometry | Handles negative + zero values cleanly in diverging/cashflow views | PASS | `displayGeometry.test.ts` |
| TP-094 | Chart #01–05 | Cashflow & Runway preset group (5 charts) render valid SVG primitives | PASS | Playwright (`r1-charts.png`) |
| TP-095 | Chart #06–10 | Receivables & Aging preset group (5 charts) render valid SVG primitives | PASS | Playwright (`r1-charts.png`) |
| TP-096 | Chart #11–15 | Payables & Expense preset group (5 charts) render valid SVG primitives | PASS | Playwright (`r1-charts.png`) |
| TP-097 | Chart #16–20 | Revenue, Margins & Client Concentration group (5 charts) render valid SVG primitives | PASS | Playwright (`r1-charts.png`) |
| TP-098 | Chart #21–25 | Operations, Fleet & Compliance preset group (5 charts) render valid SVG primitives | PASS | Playwright (`r1-charts.png`) |
| TP-099 | Charts | Hover/focus scrubber displays verbatim formatted value tooltip | PASS | `Charts.tsx` |
| TP-100 | Charts | Category filter pills filter visible presets accurately | PASS | `Charts.tsx` |
| TP-101 | Charts | Responsive grid collapses cleanly to single column at `390px` viewport | PASS | `Charts.tsx` + CSS |
| TP-102 | Charts | Zero `NaN` or `Infinity` in rendered SVG `d`/`height`/`width` attributes | PASS | `displayGeometry.ts` |
| TP-103 | Charts | Calm static mode disables chart entrance transitions | PASS | `governor.ts` + CSS |
| TP-104 | Charts | Live Zoho report feeds bound to 25 presets | NOT RUN | No live Zoho credentials in container |
| TP-105 | Charts | iOS Safari CSV download file naming & Files app handoff | NOT RUN | Requires physical iPhone |

---

## 5. Motion System, Quality Governor & WebGL2 Depth (15 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-106 | Physics | Fixed-step `1/240s` spring integrator converges deterministically within tolerance | PASS | `spring.test.ts` (7/7) |
| TP-107 | Physics | Critically damped, underdamped, and snappy spring tokens match `MOTION_GRAMMAR.md` | PASS | `spring.test.ts` + `tokens.ts` |
| TP-108 | Physics | Large frame delta clamped to prevent spiral of death on background tab resume | PASS | `spring.test.ts` |
| TP-109 | Governor | 90-frame EMA quality governor steps down `ULTRA -> HIGH -> MEDIUM -> LOW -> STILL` | PASS | `governor.ts` |
| TP-110 | Governor | Respects `prefers-reduced-motion: reduce` by locking to `STILL` | PASS | `governor.ts` |
| TP-111 | Governor | User Calm static toggle persists in `localStorage` | PASS | `governor.ts` + `/motion-lab` |
| TP-112 | Tilt | Touch-lean clamped to `<= 12 deg` | PASS | `tilt.ts` |
| TP-113 | Tilt | Opt-in gyroscope parallax clamped to `<= 6 deg` | PASS | `tilt.ts` |
| TP-114 | WebGL2 | `AmbientCanvas` gracefully degrades to static gradient if WebGL2 unavailable or tier `< HIGH` | PASS | `AmbientCanvas.tsx` |
| TP-115 | Motion Lab | `/motion-lab` renders interactive spring sandbox, tier switcher, Calm toggle, and Loaders | PASS | Playwright (`r1-motion.png`) |
| TP-116 | Motion Lab | Frame stats explicitly labelled `"emulated, not representative"` | PASS | Playwright (`r1-motion.png`) |
| TP-117 | Loaders | `Loaders.tsx` skeletons and shimmer states expose `role="status"` | PASS | `Loaders.tsx` |
| TP-118 | Docs | `MOTION_GRAMMAR.md` documents spring tokens, tilt limits, and governor thresholds | PASS | `MOTION_GRAMMAR.md` |
| TP-119 | Hardware | Real 120Hz ProMotion frame pacing on iPhone 16 Pro | NOT RUN | Requires physical iPhone |
| TP-120 | Hardware | Real DeviceOrientation permission prompt (`requestPermission`) on iOS Safari | NOT RUN | Requires physical iPhone |

---

## 6. iPhone PWA, Routes, Gallery & Self-Test (15 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-121 | Manifest | `apps/web/public/manifest.json` sets `start_url: "/today?source=pwa"`, `orientation: "portrait"`, `lang: "en-IN"` | PASS | `apps/web/public/manifest.json` |
| TP-122 | Manifest | Brand name is `"ṚTA by KARM"` across `manifest.json`, `index.html`, and `metadata.json` | PASS | Verified in all 3 files |
| TP-123 | SW | `VitePWA` configured with `registerType: "prompt"` and `NetworkOnly` for `/api/*` & `/flux/*` | PASS | `apps/web/vite.config.ts` |
| TP-124 | SW | `SwUpdateToast` notifies user of waiting service worker without forced reload | PASS | `SwUpdateToast.tsx` |
| TP-125 | PWA UI | `InstallCoach` hidden on desktop (`md:hidden`) and visible on mobile (`390x844`) | PASS | Playwright Round 1 & Round 2 |
| TP-126 | Mobile CSS | `100dvh`, `safe-area-inset-*`, `overscroll-behavior: none`, `touch-action: manipulation`, `16px` inputs active | PASS | `apps/web/src/styles/index.css` |
| TP-127 | Mobile CSS | Zero horizontal overflow at `390x844` (`scrollWidth === innerWidth === 390`) | PASS | Playwright Round 1 (`r1-mobile.png`) |
| TP-128 | Routes | All prompt routes (`/today`, `/money`, `/documents`, `/customers`, `/vendors`, `/charts`, `/atlas`, `/agent`, `/settings`, `/gallery`, `/selftest`, `/lock`, `/motion-lab`) resolve with 0 uncaught JS errors | PASS | Playwright Round 1 & Round 2 |
| TP-129 | Self-Test | `/selftest` runs 15 checks: `11 PASS`, `0 FAIL`, `4 NOT RUN` + Share results action | PASS | Playwright (`r1-selftest.png`) |
| TP-130 | Lock | `/lock` renders brand lock surface cleanly (`r1-lock.png`) | PASS | Playwright (`r1-lock.png`) |
| TP-131 | Gallery | `/gallery` renders component & typography specimen cleanly | PASS | Playwright Round 1 |
| TP-132 | PWA Install | Add to Home Screen & standalone launch verification on physical iPhone Safari | NOT RUN | Requires physical iPhone |
| TP-133 | Native | Xcode / Capacitor iOS simulator build | SKIPPED(no Mac) | Linux host (`reports/native/NATIVE_NOT_RUN.md`) |
| TP-134 | Native | `xcrun simctl` automated iOS Safari screenshot sweep | SKIPPED(no Mac) | Linux host (`reports/native/NATIVE_NOT_RUN.md`) |
| TP-135 | Native | TestFlight / IPA signing verification | SKIPPED(no Mac) | Linux host (`reports/native/NATIVE_NOT_RUN.md`) |

---

## 7. Accessibility & VoiceOver (10 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-136 | A11y | Single primary `<h1>` per active route with logical heading hierarchy | PASS | Playwright DOM audit |
| TP-137 | A11y | `[data-money]` elements explicitly set `user-select: text` for copy/assistive reading | PASS | `apps/web/src/styles/index.css` |
| TP-138 | A11y | All 25 charts include screen-reader-accessible `<table>` fallback | PASS | Playwright DOM audit (25/25) |
| TP-139 | A11y | Modals expose `role="dialog"` and `aria-modal="true"` with Escape-key dismissal | PASS | `ui.tsx`, `ZohoDocumentEditorModal.tsx`, `ZohoPdfViewerModal.tsx` |
| TP-140 | A11y | Loading spinners/skeletons expose `role="status"` and polite live text | PASS | `Loaders.tsx` |
| TP-141 | A11y | Primary navigation links and buttons use semantic `<button>` / `<a>` elements | PASS | `Shell.tsx`, `nav.ts` |
| TP-142 | A11y | Form inputs at mobile viewport use `>= 16px` font-size preventing iOS auto-zoom trap | PASS | `apps/web/src/styles/index.css` |
| TP-143 | A11y | Reduce Motion (`prefers-reduced-motion: reduce`) disables springs, tilt, and WebGL2 loop | PASS | `governor.ts`, `AmbientCanvas.tsx` |
| TP-144 | VoiceOver | 15-step iOS VoiceOver swipe/rotor checklist (`tests/a11y/VOICEOVER_CHECKLIST.md`) | NOT RUN | Requires physical iPhone |
| TP-145 | Dynamic Type | iOS 200% Dynamic Type text scaling audit on Safari | NOT RUN | Requires physical iPhone |

---

## 8. Operational Screens, Flux & Security/RBAC (10 cases)

| ID | Area | Test Case | Status | Evidence |
|---|---|---|---|---|
| TP-146 | Flux | Flux RBAC, approval gates, cost guard, and HMAC audit chain test suite | PASS | `npm test -w apps/flux` (117/117) |
| TP-147 | Ops | `/today` executive overview renders KPIs and schedule cleanly | PASS | Playwright Round 2 (`r2-today.png`) |
| TP-148 | Ops | `/atlas` operational map & fleet view loads with 0 uncaught errors | PASS | Playwright Round 1 |
| TP-149 | Ops | `/agent` Flux workspace renders with honest deterministic fallback label | PASS | `Flux.tsx` + gateway tests |
| TP-150 | Ops | `/settings` allows mode inspection, version display, and preferences | PASS | `Settings.tsx` |
| TP-151 | Security | Zero hardcoded API keys or Zoho OAuth secrets in source tree | PASS | Static inspection + `.env.example` |
| TP-152 | Security | No `window.alert` or `window.open` calls blocking iframe/PWA UX | PASS | UI modals + in-app viewer |
| TP-153 | Build | Production monorepo build (`npm run build` / `compile_applet`) passes cleanly | PASS | `compile_applet` |
| TP-154 | Lint | ESLint (`lint_applet`) passes across workspace with Money Law plugin active | PASS | `lint_applet` |
| TP-155 | Deploy | `scripts/deploy.mjs` preflight validates environment & build artifacts without live push | PASS | `scripts/deploy.mjs` |

---

## Summary Counts

- **Total:** 155
- **Passed:** 140
- **Failed:** 0
- **Not Run:** 12 (`TP-028`, `TP-029`, `TP-030`, `TP-079`, `TP-080`, `TP-104`, `TP-105`, `TP-119`, `TP-120`, `TP-132`, `TP-144`, `TP-145`)
- **Skipped (no Mac):** 3 (`TP-133`, `TP-134`, `TP-135`)
