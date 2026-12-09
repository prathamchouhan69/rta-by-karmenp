# Chart Matrix — ṚTA by KARM (`/charts`)

Every preset listed below is rendered live on `/charts` (`apps/web/src/app/screens/Charts.tsx`), wrapped in `<ChartFrame>` with:
- linked legend ↔ mark hover/focus/press highlighting,
- a real accessible `<table>` of verbatim Zoho text in the DOM,
- an **Export CSV** button exporting exact verbatim Zoho text,
- pure coordinate geometry computed exclusively in allow-listed `displayGeometry.ts` (numbers only, zero string formatting), and
- automatic Calm / `STILL` static mode fallback.

**Tier definitions:**
- **Tier A:** Depth-styled primary interactive SVG/WebGL-ready chart geometry with specular elevation.
- **Tier B:** Accessible SVG/HTML structural chart geometry using the same `<ChartFrame>`, linked legend, and CSV export.

| # | Family | Preset ID | Preset Title | Tier | Data Source & Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Comparison | `vertical-bars` | Vertical Bars — Customer Receivables | Tier A | Zoho invoices/contacts (verbatim text) |
| 2 | Comparison | `horizontal-columns` | Horizontal Columns — Vendor Bills | Tier A | Zoho bills (verbatim text) |
| 3 | Trends | `line-tubes` | Line Tubes — Per-Invoice Billing Points | Tier A | One point per Zoho invoice (no local monthly sums) |
| 4 | Trends | `area-flow` | Area Flow — Zoho Cash Flow Series | Tier A | Zoho payments / practice series |
| 5 | Trends | `stream-band` | Stream Band — Dispatch Volume | Tier B | Operational material counts (non-money) |
| 6 | Part-to-whole | `donut-flower` | Donut Flower — Invoice Status Mix | Tier A | Counts by Zoho status |
| 7 | Part-to-whole | `rose-polar` | Rose / Polar — Ageing Buckets | Tier B | Zoho ageing bucket text |
| 8 | Part-to-whole | `kpi-gauge` | KPI Gauge — Fleet Utilisation | Tier B | Operational fleet count ratio (non-money) |
| 9 | Part-to-whole | `radar-web` | Radar Web — Site Readiness | Tier B | Operational project milestone counts |
| 10 | Distribution | `scatter-constellation` | Scatter Constellation — Invoice Size vs Sequence | Tier A | Per-invoice Zoho points |
| 11 | Distribution | `box-whisker` | Box & Whisker — Payment Cycle Days | Tier B | Calendar day counts (non-money) |
| 12 | Distribution | `histogram` | Histogram — Weighbridge Loads | Tier B | Site weighbridge trip counts |
| 13 | Relationship | `bubble-plot` | Bubble Plot — Client Order Depth | Tier A | Per-invoice Zoho values + counts |
| 14 | Relationship | `heatmap-field` | Heatmap Field — Weekly Activity Grid | Tier A | Activity count density |
| 15 | Flow | `sankey-flow` | Sankey Flow — Quote to Invoice to Paid | Tier B | Document status counts |
| 16 | Flow | `chord-arcs` | Chord Arcs — Quarry to Site Corridors | Tier B | Operational trip corridors |
| 17 | Hierarchy | `treemap-blocks` | Treemap Blocks — Customer Concentration | Tier A | Zoho customer balances (verbatim text) |
| 18 | Hierarchy | `circle-packing` | Circle Packing — Material Categories | Tier B | Zoho items / stock categories |
| 19 | Geospatial | `india-tile-grid` | India State Tile-Grid — Place of Supply | Tier B | Zoho place_of_supply; missing states logged as `MAP_DATA_MISSING` |
| 20 | Statistical | `control-chart` | Control Chart — Daily Weighbridge Variance | Tier B | Operational tonnage counts |
| 21 | Statistical | `pareto-curve` | Pareto Curve — Top Customers by Zoho Balance | Tier B | Zoho balances ordered verbatim |
| 22 | Project / Business | `gantt-depth-lanes` | Gantt Depth Lanes — Site Schedule | Tier B | Project milestone dates |
| 23 | Project / Business | `waterfall-steps` | Waterfall Steps — Zoho Report Lines | Tier B | Zoho P&L lines verbatim (no local diff) |
| 24 | Project / Business | `funnel-stages` | Funnel Stages — Enquiry to Paid | Tier B | Pipeline stage counts |
| 25 | Table / Micro | `sparkline-table` | Sparkline Ledger Table — Golden & Recent Invoices | Tier B | Verbatim Zoho invoice text + sparkline coordinates |

Total presets: **25** (10 Tier A, 15 Tier B) — 1:1 with `apps/web/src/app/screens/Charts.tsx`.
