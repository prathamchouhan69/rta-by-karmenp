# ṚTA by KARM — Final Redesign & QA Report

Date: 2026-12-09
Status: **Build, Automated Tests, Dev Server Fix & Headless Browser Verification Complete**

---

## Executive Summary Across All 8 Decisions

1. **Brand & iPhone PWA:** Preserved **`ṚTA by KARM`** everywhere and implemented full iPhone PWA rules (`start_url: "/today?source=pwa"`, `orientation: "portrait"`, `lang: "en-IN"`, Workbox `registerType: "prompt"`, `NetworkOnly` for `/api/*` and `/flux/*`, `SwUpdateToast`, mobile-only `InstallCoach`, iOS viewport/safe-area/input CSS hygiene, `INSTALL_ON_IPHONE.md`, `PWA_REPORT.md`).
2. **Zero Local Money Math:** Enforced verbatim Zoho decimal strings via `lossless-json` and string-slicing Indian grouping (`packages/shared/src/groupDigits.ts`). Verified 0 violations via `npm run scan:money`, `scripts/zero-math-scan.test.mjs` (26 bad / 16 good fixtures), and ESLint `karm-money/no-local-money-math`. Draft document editors display `"Total will be calculated by Zoho Books"` and submit via `"Save as draft in Zoho"`.
3. **Documents Hub, Local PDF & Offline Queue:** Built all 13 Zoho accounting kinds, 7 `"Lives in Zoho Books"` report tiles, separated Site Ops tab, ≥3 T&C presets per kind, exact document-number confirmation for destructive actions, local `pdfjs-dist@6.5.438` viewer (`ZohoPdfViewerModal`) with Download & Share, and IndexedDB offline queue (`rta_zoho_offline_v1`) with FIFO, `4xx` preservation, and `5xx` exponential backoff up to 8 attempts.
4. **Hybrid Routes:** Wired and verified `/today`, `/money`, `/documents`, `/documents/:type`, `/documents/:type/:id`, `/customers`, `/vendors`, `/charts`, `/atlas`, `/agent`, `/settings`, `/gallery`, `/selftest`, `/lock`, and `/motion-lab`.
5. **Proxy & Mock Contract:** Aligned `apps/proxy` and `apps/gateway` with `lossless-json`, `mode: "practice" | "live"`, `asOf`, `error.hint`, `retainerinvoices`, `/api/v1/:entity/:id/pdf`, draft-only `DELETE`, `/clone`, `convert-to-invoice`, and golden invoice `INV-KE-270031` (`₹64,944.84`). Fixed dev server startup (`lossless-json` workspace dependency, non-colliding loopback port selection, and fast ~3.5s port `3000` bind).
6. **Motion & Depth System:** Delivered `MOTION_GRAMMAR.md`, `1/240s` fixed-step spring physics, 90-frame EMA Quality Governor (`ULTRA` -> `STILL` with `prefers-reduced-motion` and Calm toggle), clamped tilt (`<= 12°` touch / `<= 6°` opt-in gyro), optional WebGL2 `AmbientCanvas`, and `/motion-lab`.
7. **Money Dashboard & 25-Preset Charts Gallery:** Upgraded `/money` with 9 reorderable `localStorage`-persisted cards, golden invoice `INV-KE-270031` (`₹64,944.84`), honest `"GST lives in Zoho Books"` tile, `DASHBOARD_FIGURES.md`, and `/charts` matching all 25 presets in `reports/charts/CHART_MATRIX.md` with `<ChartFrame>`, linked legends, hidden accessible `<table>`s, and verbatim CSV export.
8. **Testing, Browser QA & Honest Reporting:** All **217/217** automated tests pass, zero-math scans pass with **0 violations**, and Round 1 & Round 2 headless Chromium checks pass with **0 uncaught JS errors**.

---

## Report Index & Summary Counts

| Report | Path | Total | Passed | Failed | Not Run / Skipped |
|---|---|---:|---:|---:|---:|
| Master Test Plan | `reports/TEST_PLAN.md` | 155 | 140 | 0 | 12 NOT RUN, 3 SKIPPED(no Mac) |
| Functional Report | `reports/FUNCTION_REPORT.md` | 16 | 13 | 0 | 3 NOT RUN |
| Accounting Report | `reports/ACCOUNTING_REPORT.md` | 16 | 14 | 0 | 2 NOT RUN |
| Accessibility Report | `reports/ACCESSIBILITY_REPORT.md` | 12 | 10 | 0 | 2 NOT RUN |
| Performance Report | `reports/PERFORMANCE_REPORT.md` | 10 | 7 | 0 | 3 NOT RUN |
| Native Build Report | `reports/native/NATIVE_NOT_RUN.md` | — | — | — | SKIPPED(no Mac) |
| VoiceOver Checklist | `tests/a11y/VOICEOVER_CHECKLIST.md` | 15 | 0 | 0 | 15 NOT RUN |
| PWA Report | `PWA_REPORT.md` | — | — | — | Container checks PASS; iPhone install NOT RUN |

---

## Honest Boundaries & Next Human Checks

- **Live Zoho Books (`NOT RUN`):** Practice mode is active (`zohoConfigured: false`). Supply production Zoho OAuth credentials to run live reconciliation and draft write/PDF/delete acceptance.
- **Physical iPhone & VoiceOver (`NOT RUN`):** Headless Chromium verified `390x844` layout, PWA manifest, and DOM accessibility, and its FPS telemetry is explicitly labelled **emulated, not representative**. Run `INSTALL_ON_IPHONE.md` and `tests/a11y/VOICEOVER_CHECKLIST.md` on a real iPhone.
- **Native macOS / Xcode Build (`SKIPPED(no Mac)`):** This container runs Linux `x86_64`. Any optional Xcode/Capacitor packaging must run on macOS.
