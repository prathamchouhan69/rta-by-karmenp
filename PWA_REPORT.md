# ṚTA by KARM — PWA Verification Report

**App Name:** `ṚTA by KARM`  
**Manifest Start URL:** `/today?source=pwa`  
**Orientation:** `portrait` · **Language:** `en-IN`  
**Verification Date:** 2026-12-09  

## 1. Automated & Container-Verified Checks

| Check | Status | Evidence / Notes |
| --- | --- | --- |
| Web App Manifest (`apps/web/public/manifest.json`) | **PASS** | Valid JSON; `name: "ṚTA by KARM"`, `short_name: "ṚTA by KARM"`, `start_url: "/today?source=pwa"`, `display: "standalone"`, `orientation: "portrait"`, `lang: "en-IN"`, shortcuts (`/today`, `/money`, `/documents`, `/charts`), icon set (`192`, `512`, `maskable`). |
| iOS Safari HTML meta tags (`apps/web/index.html`) | **PASS** | `viewport-fit=cover`, `apple-mobile-web-app-capable="yes"`, `apple-mobile-web-app-title="ṚTA by KARM"`, `apple-mobile-web-app-status-bar-style="black-translucent"`, `format-detection="telephone=no"`, light & dark `theme-color`, `apple-touch-icon`, and iPhone startup splash links (`apple-touch-startup-image`). |
| Workbox Service Worker build (`vite-plugin-pwa`) | **PASS** | Production `npm run build -w apps/web` emits `sw.js` with `registerType: "prompt"`, `navigateFallback: "/offline.html"`, `navigateFallbackDenylist: [/^\/api/, /^\/flux/, /^\/healthz/, /^\/readyz/]`, and explicit `NetworkOnly` runtime rule for `/api/*` and `/flux/*` (accounting data is never served stale from SW cache). |
| Form-gated SW Update Toast (`SwUpdateToast.tsx`) | **PASS** | Listens for waiting SW registration (`rta:sw-update-available`), suppresses automatic reload while forms/dialogs are open, and displays `"New version ready — refresh"`. |
| Mobile viewport (`390x844`) responsive check | **PASS** | Verified in headless Chromium (`playwright-cli`): `scrollWidth === innerWidth === 390` (zero horizontal overflow), mobile bottom navigation visible, `InstallCoach` visible on mobile and hidden on desktop (`md:hidden`). |
| iPhone touch & CSS hygiene (`styles/index.css`) | **PASS** | `100dvh`, `--sat/--sab/--sal/--sar` `env(safe-area-inset-*)`, `overscroll-behavior: none`, `touch-action: manipulation`, `[data-money] { user-select: text; }`, and `font-size: 16px` on mobile form inputs to prevent Safari auto-zoom. |
| IndexedDB offline queue (`rta_zoho_offline_v1`) | **PASS** | 4/4 automated unit tests passing (`offline-queue.test.ts`): FIFO ordering, 4xx preservation with Zoho error hint, 5xx exponential backoff up to 8 attempts, and cached doc `"As of …"` timestamps. Verified in browser on `/documents`. |
| On-device Self-Test screen (`/selftest`) | **PASS** | Verified in headless Chromium: renders 15 diagnostic checks with honest `PASS` / `NOT RUN` badges and Share/Copy report action. |

## 2. Real-Device & External Audit Items (Honest Status)

| Check | Status | Reason |
| --- | --- | --- |
| Real iPhone Safari Add-to-Home-Screen launch | **NOT RUN** | No physical iPhone hardware available in container. |
| iOS splash screen visual inspection on iPhone 16 Pro / SE | **NOT RUN** | Requires physical iPhone Safari standalone launch. |
| Real iOS VoiceOver swipe navigation | **NOT RUN** | Requires physical iPhone (`tests/a11y/VOICEOVER_CHECKLIST.md` prepared). |
| Native Face ID / iOS wrapper build | **SKIPPED(no Mac)** | Container host is Linux (`reports/native/NATIVE_NOT_RUN.md`). |
| Production HTTPS Lighthouse PWA audit | **NOT RUN** | Requires deployed public HTTPS origin with live TLS certificate. |

## Summary

- **Total Checks Listed:** 13
- **Passed:** 8
- **Failed:** 0
- **Not Run / Skipped:** 5 (`4 NOT RUN`, `1 SKIPPED(no Mac)`)
