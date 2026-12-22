# ṚTA by KARM · upgrade report

## Choices

- Signal is the hero: midnight indigo and plum with restrained brass for editorial emphasis. Studio uses equivalent roles on pale lavender. Warning amber is separate from brass; compact status marks retain text.
- The existing locally licensed typefaces stay in place. Headings and Hindi text have more vertical room; data roles use matching-width numerals. Existing Indian rupee, date, unit and source-document formatters remain the authority; no ledger or document IDs were changed.
- Atlas Patterns uses a circular deck; Projects Portfolio uses perspective. Both expose native navigation and a grid, do not advance automatically, and omit visual depth under reduced motion. Logo interaction uses touch and pointer, without sensor permission.
- Branding was corrected in the sign-in and Settings version labels, the secondary lock screen and dashboard, the Flux cockpit label and the statutory report copy. Deployment names, machine identifiers, diagnostic labels and sample record titles were not renamed. No changes to navigation, source arithmetic or stored records were made.

## Reference status

“Done” refers to the scoped implementation, not exhaustive device coverage.

| Clip | Status | Surface and scope |
| --- | --- | --- |
| 01 | Partly done | Shared buttons and tabs have clearer state and keyboard behaviour; not every checkbox, toggle or select was manually exercised. |
| 02 | Done | Receivables donut and ledger rows retain a shared time range and selected bucket; improved legend sizing and theme colours. |
| 03 | Partly done | Documents folder and file layers are in place; opening a folder was checked, but live file/PDF and touch checks remain outstanding. |
| 04 | Done | Existing cash-flow lines and revenue bars were refined; no new tooltips. |
| 05 | Partly done | The sign-in emblem has a bounded pointer impulse and settles; native touch and idle frame timing were not measured. |
| 06 | Partly done | Routes has a theme-aware schematic with selectable tiles, queue filtering and existing project navigation. It is not live GPS or turn-by-turn navigation. |
| 07 | Partly done | Now and the existing analytics surfaces retain draggable cards and move buttons; the Now move button was checked, not native drag across devices. Order remains a browser preference. |
| 08 | Done | Atlas Patterns circular browser; arrow navigation and flat grid checked in the preview. |
| 09 | Partly done | Compact rows and the existing single LiveStatus retain text labels with status dots. Not every status variant was exercised. |
| 10 | Done | Gates filters real snapshot categories by severity; the demo is labelled and counts follow the active tab. |
| 11 | Partly done | Same implementation and verification boundary as 03. |
| 12 | Done | Same chart direction as 04; no additional tooltip system. |
| 13 | Partly done | Existing Flux and route-loading animation pauses offscreen; a live Flux provider was not exercised. |
| 14 | Done | Projects Portfolio perspective deck; next-item and open-project actions checked. |

## Verification boundaries

All 14 reference clips decoded; visual review used sampled frames, not a human inspection of every frame. Preview checks used demo records, not a live ledger. Before and after screenshot attempts both returned a blank 1 × 1 image; no screenshots can be used as evidence. The full cross-screen matrix for both themes, long text, large amounts, Hindi, large-text settings, native touch and physical devices remains unverified. This is not a WCAG conformance claim.

The production web build, web and Expo type checks, lint and targeted telemetry tests were run separately. The repository-wide verification stops at the existing missing `tests/fixtures/zero-math/good` and `tests/fixtures/zero-math/bad` directories and does not reach end-to-end testing.
