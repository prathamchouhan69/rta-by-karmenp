# Flux Business Command Center — Product & Architecture Specification

**Feature Name:** Flux Business Command Center  
**Short In-App Label:** Flux  
**Core Promise:** *Plan deeply. Execute daily. Adapt automatically.*

---

## 1. Product Strategy
Flux Business Command Center transforms Flux from a reactive Q&A and procurement desk into an always-on business co-pilot and execution operating system. It closes the loop between strategic direction (Annual → Quarterly → Monthly → Weekly → Daily), account/prospect deep research, buying-committee mapping, human-approved personalized outreach, real activity/outcome tracking, and adaptive plan recalculation.

Every surface is engineered around one executive question:
> *"What should I do next, why does it matter, and what outcome will it create?"*

---

## 2. Complete User Flows
1. **Morning Command Flow:** Open Flux → inspect *Next Best Move*, Weekly Execution Score, Monthly Business Health Score, Today's Top 3 Priorities, overdue follow-ups, and new buying signals → check off completed actions or launch outreach directly.
2. **Goal Cascade Planning Flow:** Open *Plans* → edit Annual/Quarterly/Monthly revenue or conversion targets → Flux automatically cascades downstream Weekly targets, Daily outreach quotas, required pipeline value, and meeting volume.
3. **Missed-Target Recovery & Scenario Flow:** Open *Sales* → advance deals, mark wins/losses (with loss reasons), or simulate scenarios (+20% outreach, high-intent focus, missed monthly pace) → apply recommended recovery adjustments directly to the active plan.
4. **Account & Prospect Deep Research Flow:** Open *Research* → select or add a target company → inspect strictly separated **Verified Facts** (with source links), **Inferred Insights**, and **Unknown Information** alongside confidence scores and timestamps → trigger live Gemini Google Search refresh or verify/correct facts inline → map the 8-role Buying Committee.
5. **Coordinated Multichannel Outreach Flow:** Open *Outreach* → select target account and stakeholder → verify same-day multi-stakeholder conflict guard → choose tone (6 options) → generate personalized opening, pain point, value prop, proof point, CTA, follow-ups, variations, objection responses, and proposal outline → explicitly review and confirm in the approval dialog before logging outbound communication.
6. **Review & Adaptive Learning Flow:** Open *Reviews & Memory* → run Daily, Weekly, or Monthly briefings → review evidence-backed Adaptive Recommendations → Accept (updates plan/priorities automatically) or Reject (logged to audit trail) → maintain Business Memory, extract actions from meeting notes, and export Markdown/JSON reports.

---

## 3. Information Architecture & Navigation Plan
Integrated directly into the Flux screen (`#/flux`) inside ṚTA by KARM:
- **Command Center** *(default)* — Executive dashboard, Next Best Move, priorities, pipeline snapshot, signals, scores.
- **Plans** — 5-level hierarchy switcher: Annual · Quarterly · Monthly · Weekly · Daily (with time-blocks, meeting prep, EOD reflections).
- **Sales** — Monthly/weekly sales targets, deal-stage tracker, gap & recovery engine, interactive scenario simulator, win/loss analytics.
- **Research** — Scored target accounts, company & prospect intelligence briefs (Verified / Inferred / Unknown), buying-committee contact mapper.
- **Outreach** — Multichannel sequence builder with same-day account conflict guard, 6-tone content studio, mandatory human approval modal.
- **Reviews & Memory** — Daily/Weekly/Monthly reviews, Adaptive Recommendations, Signal Action Center, Business Memory, Objection Library, Collaboration Roles, Data Retention & Audit Trail.
- **Flux Chat** — Grounded operational & sourcing assistant.
- **Sourcing** — Existing Product Search, Enquiries, Database & Alerts, Suppliers & Docs, Sourcing Dashboard.

---

## 4. Data Model & Entity Relationships
- `BusinessProfile` → `AnnualPlan` → `QuarterlyPlan` → `MonthlyPlan` → `WeeklyPlan` → `DailyPlan` (1:N cascade with live recalculated targets)
- `TargetAccount` (1:N) → `BuyingCommitteeContact` (1:N) → `OutreachSequenceStep` & `EngagementLog`
- `TargetAccount` (1:1) → `CompanyResearchBrief` (epistemic buckets: `verifiedFacts`, `inferredInsights`, `unknownInfo`, `sources`, `confidenceScore`, `lastResearchedAt`)
- `TargetAccount` (1:N) → `SalesDeal` (stage, amountInr, probability, nextStep, owner, lossReason, momentum)
- `BusinessSignal` (linked to `accountId` / `contactId`) → triggers priority boost, draft outreach, or daily task creation
- `AdaptiveRecommendation` (recommendation, reason, evidence, expectedImpact, confidence, actionRequired, status, appliedAt)
- `BusinessMemoryItem` (type: profile | offer | icp | meeting_note | winning_message | objection | playbook | competitive | decision | lesson, verified flag, retention control)
- `CommandAuditEntry` (timestamp, actor, role, category, action, detail, outcome)

---

## 5. API & Integration Requirements
Mounted under `/api/v1/flux/command-center/*` in `apps/proxy`:
- `GET /api/v1/flux/command-center/state` — Retrieve persisted command center state + AI capability flag.
- `PUT /api/v1/flux/command-center/state` — Persist updated plans, accounts, deals, memory, and audit entries.
- `POST /api/v1/flux/command-center/research` — Server-side Gemini (`gemini-4-hydrogen` + `googleSearch` tool) company/prospect deep research returning structured Verified / Inferred / Unknown intelligence with real grounding URLs.
- `POST /api/v1/flux/command-center/outreach/generate` — Generate tailored outreach copy grounded in account brief + business memory + selected tone.
- `POST /api/v1/flux/command-center/outreach/approve` — Enforce `confirmed: true`, record outbound touch, update funnel stats, write immutable audit log entry.
- `POST /api/v1/flux/command-center/plan/generate` — AI-assisted plan synthesis cascaded from business goals & ICP.

---

## 6. AI Research Workflow
1. Operator requests deep research on a target company or prospect.
2. Backend invokes `@google/genai` (`gemini-4-hydrogen`) with `tools: [{ googleSearch: {} }]` and strict non-fabrication system instructions.
3. Response extracts `groundingMetadata.groundingChunks` into verified URL citations and strictly partitions outputs into Verified Facts, Inferred Insights, and Unknown Information.
4. No email addresses, phone numbers, job titles, or financials are ever invented; unverified fields remain explicitly marked Unknown until human-verified.

---

## 7. Contact-Mapping Workflow
Maps up to 8 buying-committee roles per account (*Economic Buyer, Technical Evaluator, Operational Owner, Champion, Influencer, Gatekeeper, End User, Potential Blocker*), scoring influence, identifying practical entry points, recommended channels, likely priorities/objections, and maintaining engagement timelines.

---

## 8. Outreach-Sequence Workflow
Coordinated multichannel sequences (*Email, LinkedIn, Phone, In-Person/Event, Referral, Community*). Automatically checks `checkSameDayAccountConflict` to warn and block contacting multiple stakeholders at the same account on the same day unless explicitly overridden by the user. Every outbound action requires explicit user confirmation.

---

## 9. Planning & Review Workflow
- **Cascading Targets:** Annual Revenue → Quarterly Target → Monthly Target → Weekly Target & Pipeline Coverage (3x default) → Daily Outreach, Follow-up, and Priority Actions.
- **Automated Reviews:** Daily (priorities, overdue follow-ups, signals, EOD reflection), Weekly (variance vs target, funnel conversion, escalate/pause accounts, next-week adjustment), Monthly (revenue/pipeline, channel/segment performance, win/loss learnings, quarterly adjustment).

---

## 10. Adaptive Recommendation Logic
Deterministic + AI-assisted engine evaluates live funnel telemetry:
- Weekly pace < 80% → computes exact gap & recovery actions (increase qualified opps / focus high-intent accounts).
- Channel reply rate divergence → recommends shifting touches to highest-converting channel.
- Stalled accounts (>7 days silent in active stage) → recommends escalation, multi-threading, or pause/disqualification.
- Overdue follow-ups & high-urgency signals → surfaces immediately into Next Best Move and Daily Operating Plan.

---

## 11. UX Direction
Consistent with ṚTA by KARM's calm Signal (dark) and Studio (lavender light) design language: single-elevation surfaces with 1px hairline borders, zero static pill clutter (typographic `·` separators for metadata), `tabular-nums` on all financials and metrics, progressive disclosure drawers, and clear action-first hierarchies.

---

## 12. Analytics & Success Metrics
- Weekly Execution Score (`0–100`) & Monthly Business Health Score (`0–100`)
- Funnel conversion rates (Outreach → Reply → Positive Reply → Meeting → Proposal → Won)
- Pipeline coverage ratio vs target revenue
- Channel & segment reply rate breakdown
- Time-to-action on high-relevance buying signals

---

## 13. Security, Privacy & Compliance Requirements
- API keys (`GEMINI_API_KEY`) stay strictly server-side; zero browser exposure.
- All authenticated endpoints enforce session verification and Zod/runtime payload validation.
- External URLs are sanitized to `http:` / `https:` only; safe React text rendering prevents XSS.
- Explicit user confirmation (`confirmed: true`) required before recording/dispatching external outreach.
- Granular data retention & deletion controls (delete individual memory entries, clear unverified items, or purge local cache) + immutable audit trail.

---

## 14. Phased Implementation Roadmap
- **Phase 1 (Implemented):** Unified Command Center, 5-level Planning Cascade, Sales Forecast & Scenario Simulator, Deep Research & Buying-Committee Mapper, Multichannel Outreach Studio with Conflict Guard & Approval Gate, Automated Reviews, Adaptive Engine, Business Memory, Audit Trail, Server API & Gemini Search Grounding.
- **Phase 2 (Ready via existing Workspace hooks):** Live bi-directional Calendar/Gmail/CRM sync with OAuth scopes and team multi-user review workflows.
- **Phase 3:** Scheduled background research refresh webhooks and automated win/loss cohort attribution across fiscal years.

---

## 15. Assumptions Requiring User Confirmation
1. **Default Pipeline Coverage Multiple:** Assumed `3.0x` monthly revenue target for required active pipeline (editable in Sales Planner).
2. **Default Currency & Locale:** Indian Rupee (`₹` / Lakh / Crore formatting) aligned with ṚTA by KARM's Indian enterprise focus.
3. **Outbound Delivery Mode:** Outreach Studio logs human-approved messages and prepares copy/mailto/LinkedIn launch actions rather than sending emails silently from a background SMTP daemon.
4. **Live Web Research:** Uses server-side `GEMINI_API_KEY` with Google Search grounding when configured; operates in transparent deterministic/manual-verification mode without fabricating facts when no key is configured.
