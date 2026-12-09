# iPhone VoiceOver Verification Checklist — ṚTA by KARM

**Overall Status:** `NOT RUN` (Requires a human tester on a physical iPhone with VoiceOver enabled — Settings -> Accessibility -> VoiceOver).

Do **not** mark any row `PASS` based on desktop browser automation. Complete each step on a real iPhone in standalone PWA mode.

| # | Screen / Flow | Expected VoiceOver Announcement & Behaviour | Status |
| --- | --- | --- | --- |
| VO-01 | Launch from Home Screen (`/today?source=pwa`) | Announces app title `"ṚTA by KARM"`, skip link, and daily heading without focus trap. | NOT RUN |
| VO-02 | Bottom navigation bar | Each tab announces clear label (`Today`, `Money`, `Docs`, `Charts`, `Flux`, `Settings`, `More`) and selected state. | NOT RUN |
| VO-03 | `/money` KPI & golden invoice (`INV-KE-270031`) | Announces `"₹64,944.84"` cleanly as Indian Rupees; `[data-money]` text selectable via rotor. | NOT RUN |
| VO-04 | `/money` card reorder buttons | Move Up / Move Down buttons announce card title and direction; focus remains logical after reorder. | NOT RUN |
| VO-05 | `/money` honest GST card | Reads `"GST lives in Zoho Books"` clearly without implying local filing calculation. | NOT RUN |
| VO-06 | `/documents` 13 Zoho kinds tablist | Announces tab role, selected state, and document kind label across all 13 kinds. | NOT RUN |
| VO-07 | `/documents` New Draft modal | Traps focus inside `role="dialog"`, announces `"Total will be calculated by Zoho Books"`, and labels every input. | NOT RUN |
| VO-08 | `/documents` PDF viewer (`pdf.js`) | Announces document title, page controls, zoom controls, Download, and Share buttons; Close button reachable by swipe. | NOT RUN |
| VO-09 | `/documents` Destructive Void/Delete modal | Announces required exact document number confirmation before enabling destructive submit button. | NOT RUN |
| VO-10 | `/charts` `<ChartFrame>` cards | Announces chart title, interactive legend buttons, expandable accessible `<table>`, and `Export CSV` button. | NOT RUN |
| VO-11 | `/motion-lab` Calm Mode & Quality Governor | Announces active tier (`ULTRA`–`STILL`) and Calm static mode toggle state. | NOT RUN |
| VO-12 | `/selftest` Diagnostics | Reads all 15 check names, status (`PASS`/`FAIL`/`NOT RUN`), and `Share results` button. | NOT RUN |
| VO-13 | `/lock` Privacy Lock screen | Announces PIN input label, Lock now, and Unlock desk actions cleanly. | NOT RUN |
| VO-14 | SW Update Toast (`SwUpdateToast`) | Announces `"New version ready — refresh"` via polite live region without stealing active form focus. | NOT RUN |
| VO-15 | Offline Queue status banner | Announces `"Waiting for Zoho"` status via `role="status"` when a draft is queued offline. | NOT RUN |

## Summary

- **Total:** 15
- **Passed:** 0
- **Failed:** 0
- **Not Run:** 15
