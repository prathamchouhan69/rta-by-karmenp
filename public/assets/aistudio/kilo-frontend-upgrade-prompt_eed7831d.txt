# ṚTA by KARM — Reference Study and Front-End Build Prompt

## 0. Your role

You are a senior creative technologist, researcher, motion designer and front-end engineer working on **ṚTA by KARM** (Karm Enterprises, Mandideep, Madhya Pradesh). Your job has two parts, in this order:

1. **Study** every one of the 169 references below, deeply, until you understand each one completely.
2. **Build or update** the current front end so that every reference is genuinely used, linked to real app data, and meaningful. Not decoration.

Use **UK English** in all user-facing text. Use the Indian number format (lakh/crore, ₹) and IST wherever relevant.

---

## 1. Working rules

- **Ask all your questions once, at the very start.** Ask everything you need in a single batch. After I answer, work through to the end with no stopping and no approval-wait steps.
- **Audit first.** Before changing anything, read the whole project folder: the Prompt folder, the "update me" file, all other folders, links, and the screen-recording videos (study the 3D motion closely). Then state what exists, what you will keep, and what you will change.
- **Original design only.** Do not copy any existing app, site or template.
- **Money rule.** Every money figure shown anywhere in the app must come from Zoho Books. Never calculate or invent money values in the front end.
- **No fake data.** If a value is uncertain or unavailable, label it "uncertain" or show an empty state. Never fabricate numbers.
- **Brand.** Write the name exactly as **ṚTA by KARM** (dot under the R, KARM in capitals). Do not redesign the KARM logo.
- **Audience.** Gen Z founder, co-workers and staff. Choose colour, typography and iconography with that audience in mind: colours that attract and help people work, unique typography, unique iconography. Colour is allowed everywhere. Where a reference needs its own colours, use them; otherwise keep to the app's dark navy / cyan dashboard look (matte, not glossy).

### Design MCP servers — use all of them together

These MCP servers are configured and authenticated. Use all of them in the same build, not one at a time. Every phase must combine them.

- **Figma** — connected, read-only.
  Tools: `get_figma_data`, `download_figma_images`.
  Use for approved layouts, typography, colours, spacing, components and asset export. Never attempt to write to Figma.

- **Stitch** — connected.
  Tools include: `list_projects`, `get_project`, `list_screens`, `get_screen`, `create_project`, `generate_screen_from_text`, `edit_screens`, `generate_variants`, `download_file`, `create_design_system`, `update_design_system`, `apply_design_system`.
  Use for net-new screens, variants and design-system generation only where Figma or Penpot do not already define the design. Do not delete existing Stitch projects. Create or update only in a dedicated project unless I approve otherwise.

- **Canva** — connected.
  Tools include: `get-logged-in-account-details`, `search-designs`, `read-design`, `get-design-pages`, `export-design`, `search-brand-templates`, `get-brand-template-dataset`, `list-brand-kits`, `get-assets`, `generate-image`, `remove-background`.
  Use for brand assets, logos, marketing and social visuals, and exported imagery. Treat Canva as an asset and brand source, not as the UI layout authority. Do not publish, comment, move or delete anything in Canva without explicit approval.

- **Penpot** — authenticated.
  Tools: `high_level_overview`, `penpot_api_info`, `execute_code`, `export_shape`, `submit_feedback`.
  Penpot requires a connected design file. If `execute_code` returns "No Penpot sessions are connected. Please connect the Penpot MCP plugin and retry.", STOP and ask me to open the Penpot file and click **MCP → Connect** in the toolbar. Do not retry in a loop and do not assume Penpot is broken. Read-only inventory first; any mutation through `execute_code` requires my explicit approval.

- **UXPin** — disabled because the current plan does not include UXPin AI / Wire MCP. Do NOT call UXPin and do NOT re-enable it unless I explicitly say the plan was upgraded.

MCP rules:

- Never hotlink expiring asset URLs from Figma, Canva, Stitch or Penpot. Download assets into the repo and reference local paths.
- If an MCP returns an auth, plan or session error, stop and report the exact error. Do not silently substitute another tool.
- Do not fabricate design data. If a design source is unavailable, say so.
- Do not paste raw generated HTML from Stitch into the app. Translate it into the existing component system and styling conventions.
- Design source hierarchy when sources disagree:
  1. The documentation and brand guidelines I provide.
  2. Figma for approved screens and visual layout.
  3. Penpot for components, tokens and design-system source of truth.
  4. Stitch for net-new screens or variants where no Figma or Penpot design exists.
  5. Canva for brand and marketing assets and exported imagery.
  6. UXPin: unavailable.
- If two sources conflict on something high-impact (navigation, pricing, copy, data fields, API behaviour), stop and ask. Do not guess.
- At the very start, run an MCP health check before any coding:
  - Figma: call `get_figma_data` on the project's Figma file or a small node, and report success or failure.
  - Stitch: call `list_projects` and report the project count and names.
  - Canva: call `get-logged-in-account-details` and `search-designs` with a small limit.
  - Penpot: call `high_level_overview` and report whether a file session is connected.
  - UXPin: confirm skipped and disabled.

### Large files and long outputs

Never try to write a very large document in a single tool call. Long tool arguments get truncated, the `content` field goes missing, and the turn fails.

- Keep every single `write` call under about 20,000 characters.
- Split large deliverables into multiple files in a folder. For the 169 dossiers, create `docs/reference-dossiers/` and write batches of 8–12 references per file, named by group (for example `01-animals-extreme-biology.md`).
- Split the mapping table the same way: one file per business domain or screen group, at most 25 rows per file.
- If a write fails because `content` is missing or the input was truncated, do NOT repeat the same call. Reduce the batch size immediately, write a smaller file, and continue.
- Prefer several complete small files over one incomplete large file. Never leave a deliverable half-written.

---

## 2. Phase 1: Deep study of each reference

For **each** of the 169 references, produce a study dossier before you design with it. Write the dossiers into `docs/reference-dossiers/` in small batches, following the large-file rule above. Each dossier must cover:

1. **What it is**: a plain-language explanation, then the technical/scientific detail.
2. **How it works**: the actual mechanism, step by step, with real facts, numbers and scale where known.
3. **What makes it remarkable**: the one or two properties that give it meaning.
4. **Visual signature**: its shape, motion, rhythm, colour, light and timing as they really appear (for example, firefly flash pattern, jellyfish pulse, murmuration flow, wave collapse).
5. **Core metaphor**: the single business idea it naturally stands for (growth, resilience, sync, recovery, risk, optimisation, memory, hidden value, and so on).
6. **Misuse warnings**: ways it could be shown wrongly, or meanings it must not be given.
7. **Mapping to ṚTA by KARM**: the specific task, workflow or status it represents (see Phase 2).
8. **Chart pairing**: which of the 95 business charts it works with (see section 8), and why.
9. **Animation spec**: what moves, how fast, what triggers it, and what each stage of the animation means.
10. **Text fallback**: the plain-text version for accessibility, reduced-motion and low-power mode.
11. **Source notes**: what you based the facts on, flagging anything you are unsure about.

Do not skim. Do not write the same template text for different references. If two references look similar, explain exactly how they differ and give each a different job.

---

## 3. Phase 2: Mapping (reference → business meaning → data → action)

Do not add nature or science visuals at random. For every reference:

1. Choose the business meaning whose natural pattern matches the reference. Examples: firefly pulse for a sync indicator, slime-mould pattern for route optimisation, beaver dam for reserve growth.
2. Connect it to **real ṚTA by KARM / Zoho Books data** (invoice status, quotation status, payables, receivables, challans, projects, site progress, stock, attendance, reminders, and so on).
3. Give it a **click action** (open a detail view, filter a list, jump to a record, start a workflow).
4. Add its **text fallback**.
5. Make it represent a **particular task, activity or status**, so that anything being worked on anywhere in the app is shown through the right reference.

Produce a mapping table covering all 169 references: reference, business meaning, data source, screen/page, chart, click action, status states it can show, fallback text.

No reference may appear only once as an ornament, and no two references may do the same job on the same screen.

---

## 4. Phase 3: Build or update the front end

- It must be a **multi-page app**, not a single page. Distribute the references across the real screens where their meaning fits (dashboard, finance, projects, sales, purchases, stock, HR, documents, reminders, settings, and so on).
- **Reconcile the design with all MCP sources before coding.** Extract Figma frames, layout, typography, colours, spacing, component names and assets. Inventory Penpot pages, components, tokens and styles (read-only first). Inventory Stitch screens and use them only for net-new screens or variants. Retrieve Canva brand assets, logos and imagery. Produce one unified design-token map, component inventory and asset manifest, downloaded locally. Record which MCP source defined each screen, token and asset.
- All 169 references must be used, integrated as live task reports and status indicators, not dumped in one gallery. A single "reference library" page is allowed only as an index that links back to where each one is used.
- Use real 3D graphics and motion where it gives meaning. Study the screen-recording videos and learn from their 3D motion.
- **Background:** remove the current 3D background. Replace it with the KARM logo as a **6% opacity watermark** on every page background. Also use the logo as a subtle 3D animation in the background that fits the KARM theme and never competes with content.
- **Animations:** every animation needs a deep, specific meaning tied to its reference and the task it represents. Before building, state the animation direction you chose and why.
- Respect `prefers-reduced-motion`, low-power devices, and phone performance (iPhone 16 Pro, iPad and desktop are the targets).
- Keep performance smooth: lazy-load heavy scenes, pause off-screen animation.
- Every interactive element needs a click action, a hover/focus state, a keyboard path and a text fallback.
- Keep a **console-log matrix** of which reference/option is used where, so nothing repeats unintentionally.

---

## 5. Phase 4: Complete professional testing

When the build is done, run a full professional test of ṚTA by KARM and report the results:

- Every one of the 169 references: renders, animates, is linked to data, click action works, fallback text appears.
- Every one of the 95 charts: correct data, correct totals, correct labels, empty and error states.
- All pages and navigation, responsiveness (phone, iPad, desktop), reduced-motion mode, performance, accessibility (contrast, keyboard, screen-reader labels), console errors, and the Zoho Books money rule.
- Design fidelity: built screens match the Figma, Penpot and Stitch references; Canva assets are stored locally and used correctly; no expiring asset URLs remain.
- List every problem found and fix it, then re-test.

---

## 6. Deliverables

1. Reference dossiers for all 169, written in batches under `docs/reference-dossiers/`, and the full mapping table split by domain under `docs/mapping/`.
2. The updated or rebuilt multi-page front end.
3. A short design note explaining the animation direction, colour logic, typography and iconography.
4. A design reconciliation note listing which MCP source (Figma, Penpot, Stitch, Canva) defined each screen, token and asset, with the MCP health-check results.
5. The test report.

---

## 7. The 169 references

### Animals: extreme biology and survival
1. Immortal Jellyfish
2. Tardigrade
3. Tardigrade Cryptobiosis
4. Mantis Shrimp Punch
5. Mantis Shrimp Vision
6. Peacock Mantis Shrimp Club
7. Bombardier Beetle
8. Electric Eel
9. Electric Eel Hunting
10. Anglerfish Lure
11. Deep-Sea Anglerfish Males
12. Barreleye Fish
13. Dragonfish Black Skin
14. Dragonfish Transparent Teeth
15. Vampire Squid
16. Giant Siphonophore
17. Siphonophore Length
18. Comb Jelly Rainbow Light
19. Comb Jelly Ancient Lineage
20. Box Jellyfish Eyes

### Regeneration
21. Hydra Regeneration
22. Planarian Regeneration
23. Planarian Memory
24. Axolotl Regeneration
25. Axolotl Transplants
26. Deer Antler Regrowth
27. Sea Star Regeneration
28. Sea Cucumber Organ Ejection
29. Lizard Tail Autotomy
30. Octopus Arm Regrowth
31. Octopus RNA Editing

### Camouflage, movement and adaptation
32. Cuttlefish Camouflage
33. Cuttlefish Colorblind Camouflage
34. Mimic Octopus
35. Chameleon Tongue
36. Gecko Feet
37. Basilisk Lizard
38. Flying Fish
39. Mudskipper
40. Saharan Silver Ant
41. Namib Desert Beetle
42. Naked Mole Rat

### Cold, drought and survival
43. Antarctic Icefish
44. Icefish Antifreeze Blood
45. Arctic Woolly Bear Caterpillar
46. Wood Frog Freeze Tolerance
47. Painted Turtle Oxygen-Free Survival
48. Brine Shrimp Cysts
49. Resurrection Plant
50. Desert Snail Aestivation
51. Spiny Mouse Regeneration
52. Zebrafish Heart Repair
53. Salamander Retina Regrowth
54. High-Altitude Deer Mice
55. Tibetan Adaptation

### Light and bioluminescence
56. Bioluminescent Plankton
57. Bioluminescent Bay
58. Milky Sea
59. Firefly Squid
60. Foxfire Fungus
61. Ghost Mushroom
62. Deep-Sea Bioluminescence
63. Anglerfish Bacterial Symbiosis
64. Lanternfish Light Show
65. Synchronous Fireflies
66. Coral Spawning

### Living fossils and ancient survivors
67. Horseshoe Crab
68. Horseshoe Crab Blood
69. Coelacanth
70. Tuatara Third Eye
71. Ginkgo Survivor Tree
72. Welwitschia
73. Pando
74. Armillaria Fungus
75. Mycorrhizal Network

### Collective intelligence, builders and display
76. Slime Mold Maze Solving
77. Slime Mold Memory
78. Ant Colony Intelligence
79. Termite Mound Climate Control
80. Weaver Bird Nest
81. Bowerbird Gallery
82. Lyrebird Mimicry
83. Bird-of-Paradise Display
84. Peacock Spider Dance
85. Orchid Mantis
86. Ophrys Orchid Mimicry
87. Corpse Flower
88. Fig–Wasp Coevolution

### Control, parasites and invisible influence
89. Cordyceps Control
90. Parasitic Wasp Mind Control
91. Sacculina Barnacle
92. Toxoplasma Behavior Change
93. Viral Gene Insertion

### Deep earth and ocean life
94. Cyanobacteria Oxygen Revolution
95. Hydrothermal Vent Life
96. Chemosynthesis
97. Giant Tube Worm
98. Yeti Crab Farming
99. Whale Fall Ecosystem
100. Brinicle
101. Underwater Brine Lake
102. Methane Seep Ecosystem
103. Deep Subsurface Microbes
104. Rock-Deep Microbes
105. Extremophile Life

### Natural patterns and swarms
106. Fibonacci Spiral
107. Golden Angle Phyllotaxis
108. Romanesco Fractal
109. Natural Fractal Branching
110. Starling Murmuration
111. Honeybee Waggle Dance

### Electricity, fields and resonance
112. Tesla Coil Arcs
113. Rotating Magnetic Field
114. Wireless Power Transmission
115. Resonance
116. Plasma Globe Filaments
117. High-Frequency Discharge

### Quantum physics
118. Schrödinger's Cat
119. EPR Paradox
120. Quantum Zeno Effect
121. Double-Slit Experiment
122. Delayed-Choice Experiment
123. Quantum Eraser
124. Quantum Entanglement
125. Quantum Superposition
126. Quantum Tunneling
127. Heisenberg Uncertainty Principle
128. Wave–Particle Duality
129. Quantum Probability Cloud
130. Bose–Einstein Condensate
131. Superfluid Helium
132. Superconductor Meissner Effect
133. Antimatter Annihilation
134. Neutrino Passage

### Relativity and gravity
135. Time Dilation
136. Twin Paradox
137. Length Contraction
138. Relativity of Simultaneity
139. Gravitational Lensing
140. Black Hole Event Horizon
141. Spaghettification
142. Gravitational Waves
143. Black Hole Merger
144. Neutron Star Density
145. Pulsar Lighthouse
146. Magnetar
147. Hawking Radiation
148. Information Paradox
149. Cosmological Horizon

### Cosmos and planets
150. Dark Matter
151. Dark Energy
152. Fast Radio Burst
153. Cosmic Microwave Background
154. Saturn Hexagon
155. Diamond Rain
156. Enceladus Geysers
157. Europa Subsurface Ocean
158. Titan Methane Lakes
159. Rogue Planet

### Paradoxes and mathematics
160. Zeno's Achilles Paradox
161. Zeno's Dichotomy Paradox
162. Russell's Paradox
163. Banach–Tarski Paradox
164. Cantor's Infinity
165. Hilbert's Hotel
166. Gödel Incompleteness
167. Halting Problem
168. Simpson's Paradox
169. Four Color Theorem

---

## 8. The 95 business charts

The full inventory is **95 charts**: 72 core charts in six business domains plus 23 cross-department workflow and system charts. Every chart must be represented in the real app and connected to real data.

### Business OS
1. KPI Scorecard
2. Revenue Trend Line
3. Profit & Loss Waterfall
4. Cash-Flow Forecast
5. Sales Funnel Chart
6. Customer Cohort Retention Chart
7. Unit Economics Chart
8. Department Budget vs Actual Chart
9. Employee Productivity Chart
10. OKR Progress Chart
11. Inventory Turnover Chart
12. Customer Lifetime Value Chart

### Civil Engineering
13. Gantt Chart
14. S-Curve
15. Cash-Flow S-Curve
16. Earned Value Chart
17. Resource Histogram
18. Material Consumption Chart
19. Productivity Chart
20. Quality-Control Chart
21. Safety Incident Chart
22. Delay Analysis Chart
23. Progress Payment Chart
24. Equipment Utilization Chart

### Accounting
25. Income Statement Waterfall
26. Cash-Flow Chart
27. Accounts-Receivable Aging Chart
28. Accounts-Payable Aging Chart
29. Budget vs Actual Chart
30. Expense Breakdown Donut
31. Profit-Margin Trend Chart
32. Working-Capital Chart
33. Debt-to-Equity Trend Chart
34. Tax Provision Chart
35. Bank Reconciliation Status Chart
36. Fixed-Asset Depreciation Chart

### Transportation
37. On-Time Delivery Chart
38. Fleet Utilization Chart
39. Cost per Mile / Kilometer Chart
40. Delivery Performance Chart
41. Route Efficiency Chart
42. Driver Performance Chart
43. Vehicle Maintenance Chart
44. Fuel Consumption Chart
45. Load Capacity Chart
46. Shipment Status Chart
47. Carrier Performance Chart
48. Transportation Cost Trend Chart

### Human Resources
49. Headcount Trend Chart
50. Hiring Funnel Chart
51. Time-to-Hire Chart
52. Attrition Chart
53. Retention Cohort Chart
54. Attendance and Absence Chart
55. Performance Distribution Chart
56. Payroll Cost Chart
57. Training Completion Chart
58. Overtime Chart
59. Diversity Chart
60. Succession Coverage Chart

### Business Relationships
61. Sales Pipeline Chart
62. Lead-Source Chart
63. Win-Loss Chart
64. Customer Health Score Chart
65. Customer Retention Chart
66. Customer Lifetime Value Chart
67. Account Growth Chart
68. Complaint and Resolution Chart
69. Meeting and Follow-Up Chart
70. Partner Performance Chart
71. Net Promoter Score Chart
72. Renewal and Churn Chart

### Cross-department workflow and system charts

73. Access Control Chart
74. Activity Trend Chart
75. Alert Trend Chart
76. Audit History Chart
77. Automation Performance Chart
78. Data Growth Chart
79. Data Quality Chart
80. Deletion History Chart
81. File Network Graph
82. Integration Status Chart
83. Notification Trend Chart
84. Recovery History Chart
85. Referral Source Chart
86. Risk Concentration Chart
87. Storage Usage Chart
88. Sync Health Chart
89. System Health Chart
90. System Performance Chart
91. Task Completion Chart
92. Task Distribution Chart
93. Task Due Trend Chart
94. Task Status Chart
95. Template Usage Chart

---

## 9. References and charts can merge

I want all 169 references and all 95 charts represented inside the real app workflow and real app data.

You do not always need to show one reference and one chart as two separate things.

If two or more references and charts naturally connect to the same workflow, same data, or same user action, you may merge them into one combined visual representation.

### Example — live accounting data visual

**Tesla Coil + Electric Eel + Cash-Flow Chart + Receivables Aging Chart**

Can become one live accounting data visual:

- **Tesla Coil** represents live scanning and connection to Zoho Books data.
- **Electric Eel** represents money energy, payments, and financial alerts.
- **Cash-Flow Chart** shows real money coming in and going out.
- **Receivables Aging Chart** shows overdue invoices.

Together, they become one animated accounting workflow visual that shows live financial data scanning, money flow, overdue invoices, and collection alerts.

At the very bottom of that visual, in very small, subtle text, write:

“Inspired by Tesla Coil, Electric Eel, Cash-Flow, and Receivables Aging.”

### Example — recovery and resilience visual

**Immortal Jellyfish + Tardigrade + Recovery History Chart + Sync Health Chart**

Can become one recovery and resilience visual:

- **Immortal Jellyfish** represents restore, undo, and version history.
- **Tardigrade** represents offline protection, backup, and resilience.
- **Recovery History Chart** shows restored files and versions.
- **Sync Health Chart** shows offline and sync status.

Together, they become one recovery-and-protection workflow visual.

At the bottom, write in very small text:

“Inspired by Immortal Jellyfish, Tardigrade, Recovery History, and Sync Health.”

### Example — smart work-and-delivery routing visual

**Slime Mold + Ant Colony + Route Efficiency Chart + Task Distribution Chart**

Can become one smart work-and-delivery routing visual:

- **Slime Mold** represents the best path and smart routing.
- **Ant Colony** represents task distribution and teamwork.
- **Route Efficiency Chart** shows delivery performance.
- **Task Distribution Chart** shows workload balance.

Together, they become one intelligent routing and workload visual.

At the bottom, write in very small text:

“Inspired by Slime Mold, Ant Colony, Route Efficiency, and Task Distribution.”

### Example — risk-and-delay visual

**Black Hole + Time Dilation + Risk Concentration Chart + Receivables Aging Chart**

Can become one risk-and-overdue-payment visual:

- **Black Hole** represents critical risk and overdue payments.
- **Time Dilation** represents delayed deadlines and time pressure.
- **Risk Concentration Chart** shows where risks are concentrated.
- **Receivables Aging Chart** shows overdue invoices.

Together, they become one risk-and-delay visual.

At the bottom, write in very small text:

“Inspired by Black Hole, Time Dilation, Risk Concentration, and Receivables Aging.”

### Merging rules

You may merge references and charts only when they genuinely connect to the same workflow, action, data, or decision.

Examples of good merges:

- Tesla Coil + Electric Eel + Cash-Flow Chart
- Immortal Jellyfish + Tardigrade + Recovery History Chart
- Slime Mold + Ant Colony + Route Efficiency Chart
- Black Hole + Time Dilation + Risk Concentration Chart
- Coral Growth + Fibonacci Spiral + S-Curve
- Mycorrhizal Network + Starling Murmuration + Referral Source Chart
- Honeybee Waggle Dance + Ant Colony + Task Distribution Chart
- Firefly + Pulsar + Notification Trend Chart
- Quantum Probability Cloud + Cash-Flow Forecast
- Natural Fractal Branching + File Network Graph
- Resurrection Plant + Recovery History Chart
- Axolotl + Training Completion Chart
- Bioluminescent Plankton + Activity Trend Chart
- Yeti Crab + Data Growth Chart
- Gravitational Waves + Activity Trend Chart

Do not merge randomly.

Do not merge references that do not make sense together.

Do not lose the meaning of any reference.

Do not lose the meaning of any chart.

Do not hide important data.

Do not make the visual confusing.

### Coverage rule

Even if you merge references and charts:

- All 169 references must still be represented somewhere in the app.
- All 95 charts must still be represented somewhere in the app.
- No reference may disappear.
- No chart may disappear.
- Every merged visual must clearly show which references and charts inspired it.
- Every merged visual must connect to real app workflow and real app data.
- Every merged visual must remain easy to understand.

The Phase 2 mapping table must include a row for every merged visual, listing the visual name, the references merged, the charts merged, the real data source, the screen/page, the click action, and the text fallback. A merge must never be used to hide an unrepresented reference or chart.

### Small inspiration label

At the bottom of every merged visual, add very small, subtle text:

“Inspired by [Reference 1], [Reference 2], [Chart 1], [Chart 2].”

Rules for this label:

- Keep it very small.
- Keep it subtle.
- Keep it readable.
- Do not make it louder than the main data.
- Do not make it a big title.
- Do not use it as decoration.
- Use it only to tell the user which nature references and charts inspired that visual.

Example:

“Inspired by Tesla Coil, Electric Eel, Cash-Flow, and Receivables Aging.”

Example:

“Inspired by Immortal Jellyfish, Tardigrade, Recovery History, and Sync Health.”

Example:

“Inspired by Slime Mold, Ant Colony, Route Efficiency, and Task Distribution.”

### Final rule

Build all 169 references and all 95 charts as real workflow visuals connected to real app data.

Merge references and charts when they naturally belong together.

Show the inspiration in very small text at the bottom of each visual.

Make every visual useful, clear, interactive, and connected to real work, tasks, projects, files, accounting, transportation, HR, relationships, risks, and alerts.

Do not create a checklist.

Do not create a library-only experience.

Build the real, deeply integrated ṚTA by KARM frontend now.

---

## 10. Start now

Begin by asking all your questions in one batch. Then run the MCP health check for Figma, Stitch, Canva and Penpot (and confirm UXPin is skipped) before any coding. When I answer, complete Phases 1 to 4 without stopping, then deliver everything in section 6. Use all connected MCP servers together throughout, apply the merge rules, coverage rule and inspiration-label rule in section 9 throughout Phases 1–4, and follow the large-file rule in section 1 so no write is ever truncated.
