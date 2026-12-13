# ṚTA by KARM — Phase 4 Verification & Test Report

**Date (IST):** 10 December 2026  
**Organisation:** Karm Enterprises, Mandideep (Madhya Pradesh, India)  
**Scope:** End-to-end automated verification, zero-local-money-math audit, production build/lint checks, and real headless Chromium visual & behavioural QA across desktop (`1440×900`) and mobile (`390×844`) viewports.

---

## 1. Executive Summary

| Verification Gate | Status | Result Summary |
| --- | --- | --- |
| Reference & Chart Registry Unit Tests (`workflowVisuals.test.ts`) | **PASS** | 169/169 references mapped, 95/95 business charts mapped, 35 merged visuals across 20 operational screens, 0 same-screen collisions, `"Inspired by ..."` footer format verified. |
| Motion, Display Geometry & Offline Queue Unit Tests | **PASS** | 18/18 tests across 5 suites passed (`workflowVisuals.test.ts`, `spring.test.ts`, `displayGeometry.test.ts`, `offline-queue.test.ts`). |
| Zero-Local-Money-Math Static Scan (`npm run scan:money`) | **PASS** | 14 target entries verified with 0 violations; `flux-backend` 86 source files (105 checks) passed with 0 problems. |
| Proxy Workspace Integration Tests (`npm test -w apps/proxy`) | **PASS** | 67/67 tests passed across 13 suites (including Zoho practice mode, Flux sourcing, idempotency durability, and write approval tokens). |
| Gateway Integration Tests (`npm test -w apps/gateway`) | **PASS** | 15/15 tests passed across 3 suites (health/readiness, RBAC session bridge, briefing merge, Flux normalisation). |
| TypeScript & Production Build (`compile_applet` / `npm run build`) | **PASS** | Full workspace compilation and Vite production bundle succeeded with 0 errors. |
| ESLint Validation (`lint_applet` / `npm run lint`) | **PASS** | 0 errors, 0 warnings across `.ts`, `.tsx`, `.js`, `.mjs`. |
| Desktop Browser QA (`1440×900`, Headless Chromium) | **PASS** | Verified Login, `/today`, `/charts`, `/gallery`, and `/settings/visual/recovery-resilience-vault`. 0 console errors, 0 warnings, 0 horizontal overflow. |
| Mobile Browser QA (`390×844`, Headless Chromium) | **PASS** | Verified responsive layout, bottom navigation, KARM 6% watermark, highlighted deep-link card, and 0 horizontal overflow (`scrollWidth: 390 === innerWidth: 390`). |
| Calm / Reduced-Motion Background Pause Check | **PASS** | Toggling **Calm static mode** switched `[data-karm-logo-bg]` instantaneously from `"active"` to `"still"`, freezing 3D KARM logo drift. |
| Pre-existing `scripts/zero-math-scan.test.mjs` fixture subtests | **PARTIAL / KNOWN** | 2 of 4 subtests passed; 2 pre-existing fixture subtests reference `tests/fixtures/zero-math/bad` and `good`, which are absent from the repository snapshot. Live `npm run scan:money` scanner itself passed cleanly with 0 violations. |
| Live Zoho Books OAuth Credentials in Preview Container | **NOT RUN** | Real Zoho Books OAuth secrets are not configured in this sandbox; all UI and API flows were verified against Demo/Practice mode with honest source labelling. |
| External Design MCP Servers (Figma, Stitch, Canva, Penpot) | **NOT RUN** | MCP servers are not connected in this AI Studio Build environment (documented in `/docs/DESIGN_RECONCILIATION.md`). UXPin was intentionally skipped/disabled per specification. |
| Real iPhone 120 Hz ProMotion Frame Pacing & Physical Touch Gestures | **NOT RUN** | Headless Chromium emulates mobile viewport dimensions (`390×844`) but cannot measure physical Apple ProMotion display refresh or hardware GPU thermal throttling. |

---

## 2. Detailed Test Evidence

### 2.1 Automated Unit, Security & Backend Suites
Executed inside `/app/applet`:
- `npx --yes tsx --test apps/web/src/data/workflowVisuals/workflowVisuals.test.ts apps/web/src/motion/spring.test.ts apps/web/src/components/charts/displayGeometry.test.ts apps/web/src/lib/offline-queue.test.ts` -> **18 passed, 0 failed** (5 suites).
- `npm run scan:money` -> **0 violations** across all frontend and backend money-handling targets.
- `npm test -w apps/proxy` -> **67 passed, 0 failed** (13 suites).
- `npm test -w apps/gateway` -> **15 passed, 0 failed** (3 suites).

### 2.2 Production Build & Linting
- `compile_applet` (`npm run build`): **Build succeeded**.
- `lint_applet` (`eslint . --ext .ts,.tsx,.js,.mjs`): **0 errors, 0 warnings**.

### 2.3 Headless Chromium Visual & Interactive Verification (`playwright-cli`)
Inspected live at `http://localhost:3000`:
1. **Sign-in Screen (`1440×900` & `390×844`):**
   - Matte dark navy canvas (`#070c16`) with cyan (`#22d3ee`) accents and unmodified KARM logo watermark + concentric 3D rings active behind the hero.
   - Zero horizontal overflow on desktop and mobile.
2. **Command Deck (`/today`, `1440×900`):**
   - `[data-testid="karm-logo-background"]` confirmed `data-watermark-opacity="0.06"` and `data-karm-logo-bg="active"`; computed opacity of `[data-testid="karm-logo-watermark"]` confirmed `0.06`.
   - `logReferenceUsageMatrix()` emitted the structured 35-row `[TABLE]` to the browser console on workspace boot (`mergedVisuals.ts`), with **0 console errors and 0 console warnings**.
   - `[data-testid="screen-visual-band-today"]` rendered `Notification & Sync Beacon` and `Live Activity & Signal Field` with live IST timestamp, attention counters, and subtle `"Inspired by ..."` footers.
3. **Charts Gallery (`/charts`, `1440×900`):**
   - Rendered all **95 business charts** (`chartCardCount: 95`) across all 7 operational domains alongside the 25 Zoho-verbatim presets tab.
   - Honest data-completeness breakdown verified live: **45 live**, **18 partial**, **32 uncertain** (all 32 unconnected datasets rendered explicit `role="status"` `"Uncertain"` notices with zero fabricated figures).
   - Clicking **Calm static mode** immediately transitioned `[data-karm-logo-bg]` from `"active"` to `"still"` and back to `"active"` on toggle.
4. **Unified 169-Reference Live Index (`/gallery`, `1440×900`):**
   - Rendered all **169 references** (`refCardCount: 169`) with category filters, search, and direct provenance jump buttons.
   - Clicking `[data-testid="jump-ref-1"]` navigated directly to `/settings/visual/recovery-resilience-vault`, scrolled the merged visual into view, and highlighted `#visual-recovery-resilience-vault`.
5. **Mobile Authenticated Check (`/settings/visual/recovery-resilience-vault`, `390×844`):**
   - Verified `scrollWidth === innerWidth` (`390 === 390`, `overflowX: false`), highlighted card legibility, honest `"Uncertain"` label on `Deletion log`, bottom navigation bar, and 6% KARM watermark presence.

---

## 3. Defects Found & Resolved During Verification
1. **TypeScript Export Alignment (`Charts.tsx`, `Gallery.tsx`, `ScreenVisualBand.tsx`, `dataSelectors.ts`):** Aligned imports with canonical `ALL_REFERENCES`, `ALL_CHARTS`, `MERGED_WORKFLOW_VISUALS`, `selectVisualReadout`, and `listOfflineQueue`, and matched strict `ProjectSite`, `FleetUnit`, `MaterialStock`, and `TeamMember` union types.
2. **ESLint `no-console` Warning (`mergedVisuals.ts`):** Scoped `eslint-disable no-console` strictly to `logReferenceUsageMatrix()` (explicitly requested by the specification) so ESLint passes with 0 errors and 0 warnings.
3. **Zero-Collision Bar Representation (`dataSelectors.ts`):** Updated the `Collisions: 0` bar ratio in `curated_index` from `0.08` to `0` so zero collisions visually renders an empty track rather than a non-zero stub.

---

## 4. Residual Notes
- All 169 reference study dossiers live under `/docs/reference-dossiers/` (17 files covering Refs 1–169).
- All domain mapping tables and the 35-visual provenance matrix live under `/docs/mapping/` (8 files).
- Visual architecture and honest MCP reconciliation are documented in `/docs/DESIGN_NOTE.md` and `/docs/DESIGN_RECONCILIATION.md`.
