# ṚTA by KARM — Functional Verification Report

Generated: 2026-12-09
Environment: Linux `x86_64`, Node `v22.23.5`, Headless Chromium (`playwright-cli`), Practice Mode (`mode: "practice"`).

---

## 1. Automated Unit & Integration Suites

| Suite | Command | Passed | Failed | Notes |
|---|---|---:|---:|---|
| Zero-Math Scanner | `npm run scan:money` | 2 | 0 | 14 web/shared targets + 86 Flux source files (105 checked), 0 violations |
| Scanner Fixture Suite | `node --test scripts/zero-math-scan.test.mjs` | 4 | 0 | 26 bad fixtures caught, 16 good fixtures clean |
| Web Pure Logic Suites | `npx tsx --test apps/web/src/motion/spring.test.ts apps/web/src/components/charts/displayGeometry.test.ts apps/web/src/lib/offline-queue.test.ts` | 14 | 0 | Spring (7), Display Geometry (3), Offline Queue (4) |
| Proxy & Zoho Contract | `npm test -w apps/proxy` | 67 | 0 | Lossless JSON, 13 entities, PDF, clone, convert, draft-only DELETE, idempotency |
| Flux Backend | `npm test -w apps/flux` | 117 | 0 | RBAC, approvals, HMAC audit chain, briefing, board, tools |
| Unified Gateway | `npm test -w apps/gateway` | 15 | 0 | `/readyz`, `/healthz`, `/metrics`, auth bridge, merged briefing |
| **Total Automated Assertions** | | **219** | **0** | *(217 unit/integration tests + 2 static scanner passes)* |

---

## 2. Browser Verification (Headless Chromium — Rounds 1 & 2)

### Round 1 Defects Found & Fixed
1. **Unauthenticated 401 noise & hidden heading on `/documents`, `/customers`, `/vendors`:** Fixed by wiring clean practice/demo fallback loaders and removing `k-reveal` 0-opacity delay from `PageHeader`.
2. **Desktop hero crowding by `InstallCoach`:** Hidden on desktop (`md:hidden`) while remaining visible on iPhone/mobile widths (`390x844`).
3. **Golden invoice identifier mismatch in demo dataset:** Standardized demo golden invoice to `INV-KE-270031` (`₹64,944.84`).
4. **Dev server startup crash & port collision:** Added `"lossless-json"` to `apps/proxy/package.json` and `"pdfjs-dist"` to `apps/web/package.json`; added `excludePorts` to `server.ts` port resolution; bound port `3000` immediately (~3.5s) while initializing Gateway + Vite in parallel.

### Round 2 Verified Functional Checks

| Check | Route / Endpoint | Result | Observed Evidence |
|---|---|---|---|
| F1 | `GET /api/v1/health` | PASS | `{"ok":true,"mode":"practice","asOf":"...","data":{"mode":"practice","service":"karm-proxy","authenticated":true,"zohoConfigured":false}}` |
| F2 | `GET /readyz` | PASS | `{"ok":true,"proxy":{"ok":true,"status":200,"mode":"practice"},"flux":{"ok":true,"status":200}}` |
| F3 | `/today?autostart=1` (`1440x900`) | PASS | Clean executive hero + KPIs, `InstallCoach` hidden on desktop, 0 uncaught JS errors |
| F4 | `/today?autostart=1` (`390x844`) | PASS | `scrollWidth === innerWidth === 390` (0px overflow), `InstallCoach` visible |
| F5 | `/money` | PASS | Golden invoice `INV-KE-270031: ₹64,944.84`, `"GST lives in Zoho Books"` tile, 80 `[data-money]` elements, 9 reorderable cards persisted in `localStorage` |
| F6 | `/documents` | PASS | Immediate `h1: "Zoho Books documents, native PDFs."`, 13 Zoho kinds, 7 Zoho report tiles, separated Site Ops tab, `INV-KE-270031` row visible, 0 error banners |
| F7 | New Invoice Draft Modal | PASS | Displays `"Total will be calculated by Zoho Books"`, button `"Save as draft in Zoho"`, enqueues cleanly into IndexedDB `rta_zoho_offline_v1` |
| F8 | Local PDF Viewer (`pdfjs-dist@6.5.438`) | PASS | Bundled `pdf.worker.min.mjs` renders PDF `<canvas>` (`300x150`) with Download & Share controls |
| F9 | `/charts` | PASS | All 25 presets matching `CHART_MATRIX.md`, 25 accessible `<table>`s, 25 `Export CSV` buttons, linked legends |
| F10 | `/motion-lab` | PASS | Quality Governor (`ULTRA`–`STILL`), Calm static toggle, spring sandbox, frame stats labelled `"emulated, not representative"` |
| F11 | `/selftest` | PASS | 15 built-in checks (`11 PASS`, `0 FAIL`, `4 NOT RUN`) + Share results button |
| F12 | `/customers` & `/vendors` | PASS | 6 practice customers and vendor ledger render cleanly with 0 error banners |
| F13 | `/atlas`, `/gallery`, `/lock` | PASS | All secondary and operational routes render cleanly with 0 uncaught JS errors |
| F14 | Live Zoho OAuth & production write roundtrip | NOT RUN | No live Zoho credentials configured in container |
| F15 | Real iPhone Safari standalone PWA install & Share Sheet | NOT RUN | No physical iPhone attached to Linux container |
| F16 | Native iOS Xcode wrapper build | NOT RUN | `SKIPPED(no Mac)` — Linux host (`reports/native/NATIVE_NOT_RUN.md`) |

---

## Functional Verification Totals

- **Total:** 16
- **Passed:** 13
- **Failed:** 0
- **Not Run:** 3 (`F14`, `F15`, `F16` — 1 live Zoho, 1 physical iPhone, 1 `SKIPPED(no Mac)`)
