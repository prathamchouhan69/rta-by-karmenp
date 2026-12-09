# ṚTA by KARM (`karm-os`) — Project Status

Updated: 2026-12-09

## Current Runtime & Dev Server

- **Brand:** `ṚTA by KARM` across `metadata.json`, `apps/web/index.html`, `apps/web/public/manifest.json`, and all UI surfaces.
- **Unified Dev Entry (`server.ts`):** Binds `0.0.0.0:3000` immediately (~3.5s) while initializing the unified Gateway (`apps/gateway` -> proxy + Flux) and Vite middleware in parallel. Port selection excludes previously assigned loopback ports (`excludePorts`) to prevent `EADDRINUSE` collisions on restart.
- **Workspace Dependencies:** `lossless-json` is declared in `apps/proxy/package.json` and `pdfjs-dist` (`6.5.438`) is declared in `apps/web/package.json`.
- **Active Mode:** Practice mode (`mode: "practice"`, `zohoConfigured: false`). `GET /api/v1/health` and `GET /readyz` both return `200 OK` with `asOf` timestamps. No live Zoho credentials are stored in this checkout.

## Implemented Redesign Alignment (Decisions 1–8)

1. **Brand & iPhone PWA:** `start_url: "/today?source=pwa"`, `orientation: "portrait"`, `lang: "en-IN"`, Workbox SW (`registerType: "prompt"`, `NetworkOnly` for `/api/*` and `/flux/*`), `SwUpdateToast`, mobile-only `InstallCoach` (`md:hidden`), iOS CSS hygiene (`100dvh`, safe-area insets, `overscroll-behavior: none`, `16px` mobile inputs, `[data-money]` selectable text), `INSTALL_ON_IPHONE.md`, `PWA_REPORT.md`.
2. **Strict Zero Local Money Math:** Verbatim Zoho decimal strings preserved via `lossless-json` and formatted via string-slicing (`packages/shared/src/groupDigits.ts`). Enforced by `scripts/zero-math-scan.mjs` (26 bad / 16 good fixtures) and ESLint `karm-money/no-local-money-math`. Document draft editors state `"Total will be calculated by Zoho Books"` and submit via `"Save as draft in Zoho"`.
3. **Zoho Documents Hub, Local PDF & Offline Queue:** All 13 Zoho accounting kinds, 7 `"Lives in Zoho Books"` report tiles, separated Site Ops tab, ≥3 T&C presets per kind, exact document-number confirmation for destructive actions, local `pdfjs-dist` viewer (`ZohoPdfViewerModal`) with Download & Share, and IndexedDB offline queue (`rta_zoho_offline_v1`) with FIFO draining, `4xx` preservation, and `5xx` exponential backoff up to 8 attempts.
4. **Hybrid Routes:** `/today`, `/money`, `/documents`, `/documents/:type`, `/documents/:type/:id`, `/customers`, `/vendors`, `/charts`, `/atlas`, `/agent`, `/settings`, `/gallery`, `/selftest`, `/lock`, and `/motion-lab` all wired and verified in headless Chromium.
5. **Proxy & Mock Contract:** `lossless-json`, `mode: "practice" | "live"`, `asOf`, `error.hint`, `retainerinvoices`, `/api/v1/:entity/:id/pdf`, draft-only `DELETE`, `/clone`, `convert-to-invoice`, and golden invoice `INV-KE-270031` = `₹64,944.84`.
6. **Motion & Depth System:** `MOTION_GRAMMAR.md`, `1/240s` fixed-step springs (`apps/web/src/motion/spring.ts`), 90-frame EMA Quality Governor (`ULTRA` -> `STILL`), touch-lean (`<= 12°`) and opt-in gyro (`<= 6°`), optional WebGL2 `AmbientCanvas`, and `/motion-lab`.
7. **Hybrid Money Dashboard & 25-Preset Charts Gallery:** 9 reorderable Money cards persisted in `localStorage`, golden invoice `INV-KE-270031` (`₹64,944.84`), honest `"GST lives in Zoho Books"` tile, `DASHBOARD_FIGURES.md`, and `/charts` with all 25 presets matching `reports/charts/CHART_MATRIX.md` inside `<ChartFrame>` with linked legends, accessible `<table>`s, and verbatim CSV export.
8. **Testing, Browser Verification & Honest Reporting:** 217/217 automated tests passing, 0 zero-math scan violations, Round 1 & Round 2 headless Chromium verification complete, and full QA reports published in `reports/`.

## Verification Summary

- `npm run scan:money` — PASS (14 targets + 86 Flux files, 0 violations)
- `node --test scripts/zero-math-scan.test.mjs` — 4/4 PASS
- Web pure logic tests (`spring`, `displayGeometry`, `offline-queue`) — 14/14 PASS
- `npm test -w apps/proxy` — 67/67 PASS
- `npm test -w apps/flux` — 117/117 PASS
- `npm test -w apps/gateway` — 15/15 PASS
- Headless Chromium (`playwright-cli`) Round 1 & Round 2 — PASS (0 uncaught JS errors)

## Remaining Manual / External Steps (`NOT RUN` / `SKIPPED(no Mac)`)

- **Live Zoho Books Acceptance (`NOT RUN`):** Supply live Zoho OAuth credentials in `.env` and run live read + draft-create + PDF + draft-delete acceptance against `books.zoho.in`.
- **Physical iPhone Safari, PWA & VoiceOver (`NOT RUN`):** Verify Add to Home Screen, standalone launch, Share Sheet PDF handoff, 120Hz ProMotion frame pacing, and the 15-step checklist in `tests/a11y/VOICEOVER_CHECKLIST.md` on a physical iPhone.
- **macOS / Xcode Native Wrapper (`SKIPPED(no Mac)`):** Host is Linux `x86_64`; see `reports/native/NATIVE_NOT_RUN.md`.
- **Production Hosting / Model Gateway:** Configure `APP_ORIGIN`, HTTPS ingress, and an LLM provider (`OPENROUTER_API_KEY` or OmniRoute) when moving Flux from deterministic fallback to model-backed chat.
