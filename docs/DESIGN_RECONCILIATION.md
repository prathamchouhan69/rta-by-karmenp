# ṚTA by KARM — Design Source Reconciliation & MCP Health Check

**Audit Date:** December 2026  
**Workspace:** ṚTA by KARM (`apps/web`, `apps/proxy`, `apps/gateway`)  
**Decision Authority:** User-approved build strategy (build using verified repository assets, design tokens, and reference dossiers when external design MCP servers are unavailable).

---

## 1. MCP Server Health Check (Honest Runtime Audit)

Per the build brief, all external design MCP servers were checked against the active AI Studio Build runtime environment before implementation began. No MCP tools were fabricated or simulated.

| MCP Server | Prompt Directive | Runtime Health Check | Status | Notes |
| --- | --- | --- | --- | --- |
| **Figma MCP** | Check health; extract tokens/layouts if active | Not connected / no Figma MCP server exposed in workspace tools | **UNAVAILABLE** | Resolved via repository tokens and `apps/web/src/styles/index.css` |
| **Stitch MCP** | Check health; extract screens if active | Not connected / no Stitch MCP server exposed in workspace tools | **UNAVAILABLE** | Resolved via repository multi-screen architecture across 20 routes |
| **Canva MCP** | Check health; extract visual assets if active | Not connected / no Canva MCP server exposed in workspace tools | **UNAVAILABLE** | Resolved via unmodified local KARM PNG assets in `apps/web/public/` |
| **Penpot MCP** | Check health; extract tokens/components if active | Not connected / no Penpot MCP server exposed in workspace tools | **UNAVAILABLE** | Resolved via unified token map in `apps/web/src/styles/index.css` |
| **UXPin MCP** | **DO NOT USE — skip completely** | Explicitly skipped and confirmed disabled | **SKIPPED / DISABLED** | Zero calls made; zero UXPin dependencies present |

---

## 2. Unified Design Token Map (Reconciled Source of Truth)

All design tokens are consolidated in `/apps/web/src/styles/index.css` and `/apps/web/src/motion/tokens.ts` so there is zero drift between screens:

| Token Group | CSS Variable / Constant | Resolved Value (Matte Signal Dark) | Source of Truth |
| --- | --- | --- | --- |
| Primary Canvas | `--k-bg` | `#070c16` | Matte dark navy brief + user palette selection |
| Secondary Surface | `--k-bg-2` | `#0a1120` | `apps/web/src/styles/index.css` |
| Panel Solid | `--k-panel-solid` | `#0c1424` | `apps/web/src/styles/index.css` |
| Raised Surface | `--k-raised` | `#121d33` | `apps/web/src/styles/index.css` |
| Primary Signal | `--k-cyan` | `#22d3ee` | Matte dark navy & cyan palette brief |
| Semantic Amber | `--k-amber` | `#f59e0b` | `apps/web/src/styles/index.css` |
| Semantic Rose | `--k-rose` | `#fb7185` | `apps/web/src/styles/index.css` |
| Semantic Sage | `--k-sage` | `#34d399` | `apps/web/src/styles/index.css` |
| Semantic Violet/Indigo | `--k-violet` | `#818cf8` | `apps/web/src/styles/index.css` |
| Text Hierarchy | `--k-t1` / `--k-t2` / `--k-t3` / `--k-t4` | `#eef4fa` / `#b7c8dc` / `#7b93b0` / `#4e6582` | High-contrast WCAG AA dark navy text scale |
| Background Watermark | `data-watermark-opacity` | `0.06` (`6%` static KARM logo) | `apps/web/src/world/AmbientCanvas.tsx` |
| 3D Perspective Stage | `.karm-3d-stage` | `perspective: 1100px`, bounded tilt & drift | `apps/web/src/styles/index.css` + `AmbientCanvas.tsx` |
| Fixed-Step Springs | `MOTION_SPRINGS` | `1/240s` semi-implicit Euler (`press`, `settle`, `sheet`, `reconcile`) | `apps/web/src/motion/tokens.ts` |

---

## 3. Local Static Asset Manifest (`/apps/web/public/`)

All brand marks are served from unmodified local repository files (zero redesigned logos, zero external hotlinks):

| File Path | Usage in ṚTA by KARM | Modification Status |
| --- | --- | --- |
| `/karm-symbol-white.png` | 6% opacity static background watermark (`AmbientCanvas.tsx`) & sidebar `BrandMark` (`Shell.tsx`) | Unmodified |
| `/karm-logo-cyan.png` | Subtle 3D drifting KARM logo layer at rest (`AmbientCanvas.tsx`) | Unmodified |
| `/karm-logo-white.png` | High-contrast monochrome KARM wordmark asset | Unmodified |
| `/karm-logo-original.png` | Original KARM company logo archive | Unmodified |
| `/karm-logo-transparent.png` | Transparent-background KARM logo asset | Unmodified |
| `/karm-icon-192.png`, `/karm-icon-512.png`, `/pwa-maskable-512x512.png`, `/apple-touch-icon.png` | PWA manifest & iOS Home Screen icons | Unmodified |
| `/karm-splash-portrait.png`, `/karm-splash-landscape.png` | PWA launch splash assets | Unmodified |

---

## 4. Screen & Feature Source Attribution

| Area / Route | Authoritative Sources Used |
| --- | --- |
| Background across all routes (`/login` + 20 authenticated screens) | Local KARM PNG assets (`/karm-symbol-white.png`, `/karm-logo-cyan.png`) + `apps/web/src/world/AmbientCanvas.tsx` + user decision (`6% watermark + subtle 3D drift`) |
| Command & Workspace (`/today`, `/dashboard`, `/workspace`, `/flux`) | `docs/mapping/01-command-today-workspace.md`, `apps/web/src/data/workflowVisuals/`, Zoho/ops snapshot via `useWorkspace()` |
| Money & Payables (`/money`, `/vendors`) | `docs/mapping/02-money-accounting.md`, Zoho Books proxy (`/api/v1/*`, verbatim text only, zero local money math) |
| Projects & Materials (`/projects`, `/materials`) | `docs/mapping/03-projects-civil-materials.md`, KARM project S-curves & weighbridge inventory snapshot |
| Fleet & Atlas (`/fleet`, `/atlas`) | `docs/mapping/04-fleet-transportation-atlas.md`, KARM dispatch corridor & fleet telemetry |
| People & HR (`/people`) | `docs/mapping/05-people-hr.md`, KARM roster + explicit `Uncertain` states for unconnected HRIS/diversity feeds |
| Clients & Customers (`/clients`, `/customers`) | `docs/mapping/06-clients-vendors-relationships.md`, Zoho Books customer receivables + relationship watchlist |
| Documents, Settings & Gates (`/documents`, `/settings`, `/gates`) | `docs/mapping/07a-documents-gates-resilience.md`, 13 Zoho accounting kinds, IndexedDB offline queue (`rta_zoho_offline_v1`), statutory compliance register |
| Charts, Vitals, Self-Test, Lock, Motion Lab & Reference Index (`/charts`, `/vitals`, `/selftest`, `/lock`, `/motion-lab`, `/gallery`) | `docs/mapping/07b-telemetry-vitals-privacy-studio.md`, `docs/mapping/00-merged-visuals-index.md`, `docs/reference-dossiers/*` (169 dossiers), 95 business charts + 25 Zoho-verbatim presets |
