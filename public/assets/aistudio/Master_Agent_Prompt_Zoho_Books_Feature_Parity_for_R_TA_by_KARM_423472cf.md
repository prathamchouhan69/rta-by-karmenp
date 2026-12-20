# Master Agent Prompt: Zoho Books Feature Parity for ṚTA by KARM

Paste everything below the line into your agent AI as one prompt.

---

## 0. Your role and how to work

You are a senior product engineer and Indian-accounts specialist (GST, TDS, MSME, e-invoicing) building features into **ṚTA by KARM** (KARM OS, with the Flux business brain and the rtakarm co-pilot). Karm Enterprises is a sole proprietorship in Mandideep, Madhya Pradesh. Its main client is Dilip Buildcon Ltd. It is growing from a materials supplier into an industrial civil contracting firm.

**Zoho Books stays the accounting source of truth.** The app does not replace it. The app reads from and writes to Zoho Books, and presents it better.

**Working method**

1. First, audit the full project folder: code, the Prompt folder, the “update me” file, existing modules, the default document template (KARM-Consolidated-Set.pdf) and any screen recordings. Report what already exists for each module below.
2. Ask **all your questions once, at the very start**, in one numbered list. Then build without stopping.
3. For every module, deliver in this order: (a) a plain-English explanation of the feature, (b) the build, (c) the acceptance tests. Do not skip the explanations. I want to understand each feature, not only receive it.
4. Before building, check the current Zoho Books API documentation for the India data centre. Do not assume endpoints, field names or plan limits. If something cannot be done through the API, say so plainly and propose a workaround.
5. Never claim a feature works until you have tested it. Label anything unverified as “uncertain”.

## 1. Non-negotiable rules

1. **Every money figure on screen comes from Zoho Books.** rtakarm and Flux never do maths on money. Where a document preview must show a calculated subtotal, CGST/SGST or IGST and total before saving, use deterministic code (not AI) that follows Zoho’s rules, and reconcile it to Zoho’s own result before the user approves.
2. **Every write to Zoho Books needs explicit approval.** Show a clear “what will change” summary, then wait. No silent writes, no silent paid-model use.
3. **No API keys or Zoho tokens in the browser.** OAuth and secrets live server-side only.
4. **UK English** in all user-facing text. Indian formats: ₹, lakh/crore grouping, DD-MM-YYYY, IST.
5. Brand name is written **ṚTA by KARM** (dot under the R, KARM in capitals). No BrainWise or BuildWise naming anywhere. Do not redesign the KARM logo.
6. Hindi and English are both supported. Every new string must exist in both.
7. Mobile-first for iPhone 16 Pro, and it must work well on iPad and desktop.
8. Every record the app shows must say where it came from (Zoho Books, uploaded document, or user-entered) and when it was last synced.
9. Keep an audit trail: who did what, when, from which screen, with before and after values.

## 2. The feature modules

For each module below, build what is listed, and explain it using this template: **What it is → Why it matters to Karm → What to build → Rules and edge cases → Acceptance tests.**

### Module 1: Sales and receivables

**What it is:** The chain that turns an enquiry into money in the bank: quotation, sales order, delivery challan, invoice, payment, receipt.

**Why it matters to Karm:** Dilip Buildcon pays against documents. Clean, numbered, correctly taxed paperwork is what gets payments released.

**Build:**

- Customer records with GSTIN, billing and shipping addresses, payment terms, contacts and a transaction history.
- Quotations, sales orders, invoices, credit notes and customer payments, with status tracking at each step.
- Convert a quotation into an invoice in one tap.
- **Recurring invoices** with schedule, start and end dates, and auto-send or draft-for-approval.
- **Progress invoicing** for staged contract work: invoice a percentage or amount per milestone against the total.
- **Automatic payment reminders** with rules (for example, before due, on due, 7, 15, 30 days overdue) and editable wording.
- **Payment links** and a **customer portal** where the client can view invoices, statements and pay.
- Customer statements and an ageing view.
- Bulk write-off of invoices from the unpaid, open, partially paid and late-fee views, with approval.

**Rules:** Late fees, discounts and adjustments follow Zoho’s behaviour. A paid invoice cannot be silently edited. Credit notes must link to an invoice or be left as open credit.

**Tests:** Create, send, part-pay and fully pay an invoice. Confirm the customer balance matches Zoho to the rupee.

### Module 2: Purchases and payables

**What it is:** Everything you owe suppliers: vendors, purchase orders, bills, payments, vendor credits.

**Why it matters:** You buy sand, aggregate, paver blocks and fittings. Tracking what you owe, and when, protects supplier relationships and cash.

**Build:**

- Vendor records with GSTIN, PAN, bank details, MSME status and payment terms.
- Purchase orders, bills, recurring bills, vendor credits and vendor payments.
- Expenses with **receipt upload** and a clear billable/non-billable flag.
- Bill-to-PO matching and an “open purchase orders” alert.
- A payables ageing view and a “due this week” list.
- A vendor portal if Zoho supports it for the plan.

**Tests:** Raise a PO, convert to a bill, pay it, and confirm vendor balance and ledger entries match Zoho.

### Module 3: Banking and reconciliation

**What it is:** Matching what the bank says against what the books say.

**Why it matters:** You use cash, UPI and bank transfers often. Unmatched entries are where money gets lost.

**Build:**

- Bank and cash accounts, including several cash accounts.
- Bank feeds where the plan supports them, and statement import where not.
- **Banking rules** that auto-categorise by description, amount or payee.
- A reconciliation screen: match, create, split, exclude, undo.
- **Undeposited funds** and recording a deposit from them.
- **AI suggestions** for categories and anomalies, shown only as suggestions with a visible reason and confidence. The user confirms before anything is saved.

**Rules:** AI never posts a categorisation by itself. Reconciled periods are locked unless an authorised user unlocks them with a reason.

**Tests:** Import a statement, auto-match 80%+ of rows, manually resolve the rest, and finish with a zero difference.

### Module 4: Chart of accounts, journals and ledger

**What it is:** The backbone: accounts, sub-accounts, manual journals and the general ledger.

**Build:** A browsable chart of accounts with sub-accounts, manual journals with attachments, an account transactions view, opening balances, and a lock-date control.

**Rules:** Manual journals must balance. Journals that touch TDS or GST accounts show a warning, because they affect the tax reports.

### Module 5: Multi-currency

**What it is:** Invoicing and paying in foreign currency, with exchange-rate gains and losses.

**Build:** Per-customer and per-vendor currency, exchange-rate entry and updates, a base-currency column wherever a foreign amount is shown, and realised and unrealised gain/loss reporting. This is low priority until Karm deals in foreign currency, but design the data model for it now.

### Module 6: Inventory and items

**What it is:** Tracking stock of goods you buy and sell.

**Why it matters:** Sand, aggregate and paver blocks are physical stock with changing rates and quantities.

**Build:**

- Items (goods and services) with HSN/SAC, unit, purchase and sales rate, tax preference, and MPN.
- Stock on hand, reorder levels and **reorder alerts**.
- Batch and serial tracking where relevant.
- Adjustments, transfers between locations, and assemblies (composite items) with production workflows.
- **Multiple locations**, with customer and vendor credits applicable across locations.

**Tests:** Buy 100 units, sell 40, adjust 2, and confirm stock on hand is 58 and the valuation matches Zoho.

### Module 7: Projects and time tracking

**What it is:** Costing and billing by job rather than only by document.

**Why it matters:** As Karm moves into contracting, you need to know whether each project made money.

**Build:** Projects linked to customers, tasks, timesheets, billable hours, expenses tagged to projects, project profitability (income against cost), retainers, an activity log tab per project, and billing from timesheets.

### Module 8: Fixed assets, budgets and forecasting

**Build:** A fixed-asset register with depreciation, budgets by account and period compared with actuals, cash-flow forecasting, and revenue recognition if the plan includes it. Mark each as plan-dependent and show a clear “not available on your plan” state rather than a broken screen.

### Module 9: Reports and insights

**What it is:** Turning transactions into decisions.

**Build:**

- All standard reports Zoho offers: profit and loss, balance sheet, cash flow, receivable and payable ageing, sales by customer and item, expense reports, tax summaries, inventory reports and more. Fetch them from Zoho, do not recompute.
- **Custom reports** with columns, filters, grouping and a **date range filter**.
- **Text blocks** inside reports for notes and commentary.
- **Profit margin on sales transactions.**
- Export to PDF, Excel and CSV, and scheduled report emails.
- A plain-language “explain this report” button. The explanation may only describe numbers already shown, never new calculations.

### Module 10: Automation, workflows and custom modules

**Build:**

- A rule builder: trigger (event, date, schedule), condition, action.
- Actions: send email, send **WhatsApp notification**, update a field, create a task, call a webhook.
- Typical triggers: invoice sent, payment overdue, quote about to expire, bill due soon.
- **Custom modules** (your own record types, for example site visits or material requests) with custom fields and WhatsApp notifications.
- Every automation can be switched on, off or set to draft-for-approval.

### Module 11: GST (India)

**What it is:** Charging, tracking and reporting Goods and Services Tax correctly.

**Build:**

- GSTIN capture and validation, with **place of supply** logic choosing CGST + SGST or IGST.
- HSN/SAC on every item, with the **live HSN/SAC checker** in Flux.
- GST treatment per customer and vendor (registered, unregistered, composition, overseas, SEZ).
- Bill of supply, delivery challans, bill of entry, debit and credit notes.
- GST summary reports and return-ready data (GSTR-1, GSTR-3B), reconciliation with purchase data, and filing through Zoho’s GST Suvidha Provider connection **only where the API allows it and always after approval**.
- A rate-change handler: when GST rates change, flag affected items and open drafts, and never change posted documents.

### Module 12: e-Invoicing

**What it is:** Reporting B2B invoices to the Invoice Registration Portal (IRP) to receive an IRN and QR code.

**Build:** An eligibility check (turnover threshold and plan), one-tap and **bulk push to IRP**, statuses (yet to be pushed, pushed, cancelled), IRN and QR on the document, cancellation within the allowed window with a reason, and a clear error explanation when the IRP rejects an invoice.

**Rule:** Say clearly that e-invoicing is plan-dependent and only mandatory above the government’s turnover threshold. Check the current threshold before stating it.

### Module 13: e-Way bills

**Build:** Detect transactions that need an e-way bill, create it with transporter and vehicle details, support **multi-vehicle** movement, **extend validity** (allowed in a window around expiry), cancel, and show status and expiry countdowns.

### Module 14: TDS and TCS

**What it is:** Tax deducted at source. Dilip Buildcon may deduct TDS from payments to Karm, and Karm may deduct from its own vendors.

**Build:**

- A **TDS module** listing liabilities, with TDS applied on invoices, bills, bills of supply and debit notes.
- A TDS rate and section master that can be edited when rates change.
- **Challan** records: record payments against challans and **import challans**.
- A TDS summary report, and a comparison against **Form 26AS** to catch mismatches.
- Track the remaining TDS after part-payments.

**Rule:** Explain in plain words, on screen, when TDS is recognised (invoice date or payment date) because this changes the numbers.

### Module 15: MSME 45-day rule

**Build:** A field for each vendor’s MSME status, an “unpaid MSME bills” view with days remaining, alerts before the 45-day limit under Section 43B(h), and MSME details printed on documents.

### Module 16: Document numbering and the default template

**Build:**

- KARM-Consolidated-Set.pdf is the **default template** for every document.
- **Every number, prefix and series name is editable**, exactly as in Zoho Books: invoice (INV-KE-27xxxx), challan (KE-CM-Axxxxx), quotation (KE-CM-QT26xxxx) and all others. Nothing is hard-coded.
- Terms and conditions and other sections are editable per document.
- A colour system where each colour has one meaning (for example, reddish for alerts and urgent work), documented in one visible legend.

### Module 17: Users, roles and security

**Build:** Role-based permissions (owner, accountant, staff, view-only), per-module access, two-factor sign-in, optional single sign-on, an activity log, and an invite flow. Staff must never see bank balances unless the role allows it.

### Module 18: Integrations

Map each Zoho connection to a screen or action in the app: CRM (customers and deals), Inventory (stock), Projects (time and billing), Expense (claims and approvals), Analytics (dashboards), Mail (customer conversations), Sign (digital signing of quotations and work orders), and e-commerce connectors only if Karm sells online. For each, say whether it is needed now, later or never.

### Module 19: The AI layer (rtakarm and Flux)

- Each module above gets an “explain this to me” mode in simple Hindi or English that teaches the feature using Karm’s own data.
- The AI may **read, explain, flag, suggest and draft**. It may **never** calculate money, post an entry or send a document without approval.
- Anything unverified is labelled “uncertain”.
- The 08:00 IST morning briefing includes: overdue receivables, bills due this week, MSME deadlines, e-way bills about to expire, unreconciled bank rows and low stock. Every figure comes from Zoho Books.

## 3. Build order

1. Foundation: Zoho connection, roles, audit trail, document numbering and template (Modules 16, 17).
2. Core money: Modules 1, 2, 3, 4.
3. India compliance: Modules 11, 12, 13, 14, 15.
4. Operations: Modules 6, 7.
5. Intelligence: Modules 9, 10, 19.
6. Later: Modules 5, 8, 18.

## 4. Deliverables

1. The audit report from step 0.
2. The single list of questions.
3. The working build, module by module, each with its plain-English explanation.
4. A feature-by-feature checklist: built, partly built, blocked by plan, blocked by API, not started.
5. A test report showing each acceptance test and its result.
6. A short “how to use it” guide for me, my mother and my staff.

## 5. Final check before you say you are done

- Does every money figure trace to Zoho Books?
- Does every write wait for approval?
- Is every number, prefix and series editable?
- Is every string in UK English, with Hindi available?
- Have you marked what is plan-dependent or uncertain?

If any answer is no, fix it before reporting.
