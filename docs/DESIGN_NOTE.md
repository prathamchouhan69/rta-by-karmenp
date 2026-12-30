# ṚTA by KARM — Front-End Design Note

**Company:** Karm Enterprises · Mandideep, Madhya Pradesh, India  
**Brand Name:** **ṚTA by KARM**  
**Language & Conventions:** UK English (`optimisation`, `ageing`, `programme`, `visualisation`, `centre`, `utilised`), Indian numbering (`₹`, lakh, crore via string slicing only), and Indian Standard Time (`IST`, `Asia/Kolkata`).

---

## 1. Visual Direction & Matte Palette Logic

**ṚTA by KARM** leads with a **matte dark navy and cyan** operational control-room surface (`Signal` theme) paired with restrained per-reference domain accents:

- **Matte Dark Navy Surfaces (`Signal` / Night):**
  - Primary canvas: `#070c16` (`--k-bg`)
  - Secondary recessed plane: `#0a1120` (`--k-bg-2`)
  - Card / panel surface: `#0c1424` (`--k-panel-solid`, matte translucent `#0c1424/88`)
  - Raised hover surface: `#121d33` (`--k-raised`)
  - Crisp hairline borders: `rgba(148, 198, 232, 0.12)` (`--k-line`), `rgba(148, 198, 232, 0.22)` (`--k-line-strong`)
- **Primary Signal Accent:**
  - Cyan `#22d3ee` (`--k-cyan`) for active live state, verified Zoho flows, primary CTAs, and active focus rings.
- **Per-Reference Semantic Accents (Rationed — Never Neon Clutter):**
  - Sky/Indigo `#38bdf8` / `#818cf8` — institutional memory, analytical telemetry, planning horizons
  - Amber `#f59e0b` — watchlists, ageing receivables, preventive fleet maintenance, partial/uncertain data notices
  - Rose `#fb7185` — critical statutory gates, overdue risk singularities, quarantine holds
  - Sage / Emerald `#34d399` — cleared gates, healthy quarry cover, sustainable fuel economy
- **Reading Mode (`Studio` / Day):** Preserved as a warm low-glare reading theme (`#eef2f7` / `#f5f7fb`) for print/client reviews, while dark matte navy + cyan leads by default.

No glossy glass blobs, no neon glow stacks, and no decorative noise compete with ledger figures.

---

## 2. Unmodified KARM Logo Background Architecture

The legacy WebGL cloud background has been replaced across every page (including sign-in and authenticated screens) by a two-layer **unmodified KARM logo** backdrop (`apps/web/src/world/AmbientCanvas.tsx`):

1. **Layer 1 — Static 6% Opacity KARM Logo Watermark:**
   - Renders `/karm-symbol-white.png` (unmodified KARM asset) centred behind the workspace at exact **`0.06` opacity** (`data-watermark-opacity="0.06"`, `data-testid="karm-logo-watermark"`).
   - Remains visible and calm on desktop, tablet, and mobile without affecting text legibility.
2. **Layer 2 — Subtle 3D KARM Logo Drift at Rest:**
   - Renders `/karm-logo-cyan.png` inside a bounded CSS 3D perspective stage (`perspective: 1100px`, `.karm-3d-stage` / `.karm-3d-drift`) framed by thin matte cyan hairlines.
   - Gently drifts at low amplitude and responds to bounded desktop pointer parallax (clamped to safe angles).
   - **Strict Calm & Accessibility Pause:** Immediately freezes into static `.karm-3d-still` (`data-karm-logo-bg="still"`) whenever `prefers-reduced-motion: reduce`, user Calm mode, the quality governor `STILL` tier, or `document.hidden` is active.

---

## 3. Animation Direction & Meaning-First Motion Grammar

Every motion carries operational meaning and obeys strict comfort and performance rules:

- **Fixed-Step Physics (`1/240s`):** Interactive springs (`press`, `settle`, `sheet`, `reconcile`) settle crisply without sluggish overshoot.
- **90-Frame EMA Quality Governor:** Automatically steps down from `ULTRA` → `HIGH` → `BALANCED` → `LOW` → `STILL` on constrained hardware.
- **Zero Interference:** No animation ever delays typing, scrolling, number reading, or table clicks. All data numbers stay crisp and stationary.
- **Text Fallbacks:** Every one of the 35 merged workflow visuals ships with a plain-English provenance & reading summary drawer that auto-expands when Reduced Motion is active or when jumped to via deep-link (`/<screen>/visual/<id>`).

---

## 4. Typography & Iconography

- **Display & Brand Wordmark:** Self-hosted `Space Grotesk` (OFL 1.1) for architectural headings, section titles, navigation and capsule titles; `ṚTA by KARM` wordmark uses `KARM Brand Glyph` for the Ṛ diacritic with restrained letterspacing.
- **Operational UI Copy & Flux Responses:** Self-hosted `Inter` (OFL 1.1) tuned for clean density across tables, cards, forms, mobile views and Flux responses; `Noto Sans Devanagari` (OFL 1.1) supplies Hindi and Devanagari script with generous line height and zero tight tracking.
- **Figures, Codes & Timestamps:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` so ₹ amounts, GSTINs, vehicle plates, and IST timestamps align vertically without jitter; financial values stay in the Inter tabular role to preserve ₹, lakh and crore formatting verbatim.
- **Responsive Scale:** 15 levels (`typography-scale.css`) with mobile, tablet and desktop specifications, plus dedicated Flux response, guidance and technical roles inside the same system.
- **Iconography:** Proprietary KARM SVG icon set derived from the logo geometry (corner radius, stroke weight, 60° notch rhythm), with full states and accessible labels; third-party icon packs are being retired.

---

## 5. Merged Workflow Visuals, Provenance & Data Honesty

- **100% Coverage, Zero Collisions:** All **169 references** and all **95 business charts** (72 core + 23 cross-department & system) are organised into **35 semantically coherent merged workflow visuals** embedded across **20 live operational screens**. Each reference appears exactly once (`0` missing, `0` same-screen collisions), verified by automated unit tests and logged once per session via `logReferenceUsageMatrix()`.
- **Subtle Attribution Footer:** Every merged visual displays a quiet muted footer in the exact format `Inspired by <Primary>, <Secondary>, ...` (`.k-inspired-footer`) so scientific inspiration enhances understanding without overwhelming business readability.
- **Zero Local Money Math & Honest Empty States:**
  - All Zoho Books currency figures render verbatim via string-sliced Indian grouping (`Amount` / `data-money="verbatim"`). `npm run scan:money` enforces zero client-side money arithmetic.
  - Charts whose backend feeds are not yet connected (for example HR diversity, NPS, depreciation, churn cohorts) render an explicit **`Uncertain — data source not yet connected`** state with zero fabricated numbers.
- **Unified Live Index (`/gallery`) & Full 95-Chart Gallery (`/charts`):** Every reference and every chart can be searched, filtered, and clicked to jump directly to its live operational screen with smooth scroll and highlight focus.
