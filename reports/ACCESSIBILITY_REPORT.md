# ṚTA by KARM — Accessibility Verification Report

Generated: 2026-12-09
Method: Automated DOM/CSS inspection in headless Chromium (`playwright-cli`) + static code audit.
VoiceOver & Physical iOS Device Checklist: `tests/a11y/VOICEOVER_CHECKLIST.md` (15 rows — explicitly `NOT RUN` on Linux container).

---

## Accessibility Audit Checklist

| ID | Criterion | Verification | Status | Details |
|---|---|---|---|---|
| AC-01 | Document landmarks & single primary `<h1>` per screen | Playwright DOM audit across core routes | PASS | `/today`, `/money`, `/documents`, `/charts`, `/customers`, `/vendors`, `/motion-lab`, `/selftest` expose clear primary headings |
| AC-02 | Selectable money values for copy & screen readers | CSS inspection + Playwright `/money` | PASS | `[data-money]` enforces `user-select: text` and `font-variant-numeric: tabular-nums` across 80+ money nodes |
| AC-03 | Screen-reader data tables for all data visualizations | Playwright DOM audit on `/charts` | PASS | All 25 `<ChartFrame>` presets render an accessible visually-hidden `<table>` with `<thead>`/`<tbody>` |
| AC-04 | Keyboard-accessible modal dialogs (`role="dialog"`, `aria-modal="true"`, Escape close) | Component inspection + Playwright modal interaction | PASS | Verified on `Modal`, `ZohoDocumentEditorModal`, and `ZohoPdfViewerModal` |
| AC-05 | Semantic live regions for loading & toast updates | Component audit (`Loaders.tsx`, `SwUpdateToast.tsx`) | PASS | `role="status"` and polite announcements present |
| AC-06 | `prefers-reduced-motion: reduce` compliance | `apps/web/src/motion/governor.ts` + `AmbientCanvas.tsx` | PASS | Locks Quality Governor to `STILL`, halts spring/tilt/WebGL2 loops |
| AC-07 | User-controlled Calm static mode toggle | Playwright `/motion-lab` | PASS | Persists Calm mode override in `localStorage` |
| AC-08 | Mobile input font size `>= 16px` (prevents iOS Safari auto-zoom) | `apps/web/src/styles/index.css` | PASS | Enforced under `@media (max-width: 768px)` |
| AC-09 | Zero horizontal scrolling at mobile `390x844` width | Playwright Round 1 mobile viewport check | PASS | `document.documentElement.scrollWidth === 390 === window.innerWidth` |
| AC-10 | Honest non-blocking UX (no `window.alert` / `window.confirm` traps) | Static codebase check | PASS | Exact-number confirmation dialogs rendered inline in React modals |
| AC-11 | iOS VoiceOver 15-step gesture, rotor, and table reading audit | `tests/a11y/VOICEOVER_CHECKLIST.md` | NOT RUN | Requires physical iPhone with VoiceOver enabled |
| AC-12 | iOS Dynamic Type 200% scaling & Bold Text verification | Physical iOS Accessibility settings | NOT RUN | Requires physical iPhone |

---

## Accessibility Verification Totals

- **Total:** 12
- **Passed:** 10
- **Failed:** 0
- **Not Run:** 2 (`AC-11`, `AC-12` — require physical iPhone VoiceOver / iOS accessibility testing)
