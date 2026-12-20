import type { TriText } from './i18n';
import type { Tone } from './types';

export type WaveKey =
  | 'foundation'
  | 'core-money'
  | 'compliance'
  | 'operations'
  | 'intelligence'
  | 'later';

export type ParityStatus = 'built' | 'partly_built' | 'plan_gated' | 'uncertain_live';

export type ParityModuleKey =
  | 'm16_numbering'
  | 'm17_roles'
  | 'm1_sales'
  | 'm2_purchases'
  | 'm3_banking'
  | 'm4_accounts'
  | 'm11_gst'
  | 'm12_einvoice'
  | 'm13_eway'
  | 'm14_tds'
  | 'm15_msme'
  | 'm6_inventory'
  | 'm7_projects'
  | 'm9_reports'
  | 'm10_automation'
  | 'm19_ai'
  | 'm5_multicurrency'
  | 'm8_assets'
  | 'm18_integrations';

export interface ParityModuleMeta {
  key: ParityModuleKey;
  number: number;
  wave: WaveKey;
  shortTitle: TriText;
  title: TriText;
  status: ParityStatus;
  planBadge: TriText;
  verification: 'verified_practice' | 'uncertain_live';
  whatItIs: TriText;
  whyKarm: TriText;
  rules: TriText;
  tests: TriText;
  zohoApiNote: string;
}

export const WAVE_DEFS: Array<{ key: WaveKey; label: TriText; order: number }> = [
  { key: 'foundation', label: { 'en-GB': '1 · Foundation', hinglish: '1 · Foundation', hi: '1 · आधार' }, order: 1 },
  { key: 'core-money', label: { 'en-GB': '2 · Core Money', hinglish: '2 · Core Money', hi: '2 · मुख्य वित्त' }, order: 2 },
  { key: 'compliance', label: { 'en-GB': '3 · India Compliance', hinglish: '3 · India Compliance', hi: '3 · भारत अनुपालन' }, order: 3 },
  { key: 'operations', label: { 'en-GB': '4 · Operations', hinglish: '4 · Operations', hi: '4 · संचालन' }, order: 4 },
  { key: 'intelligence', label: { 'en-GB': '5 · Intelligence', hinglish: '5 · Intelligence', hi: '5 · बुद्धिमत्ता' }, order: 5 },
  { key: 'later', label: { 'en-GB': '6 · Later / Elite', hinglish: '6 · Later / Elite', hi: '6 · उन्नत / बाद में' }, order: 6 },
];

export const SEMANTIC_COLOUR_LEGEND: Array<{
  tone: Tone;
  label: TriText;
  meaning: TriText;
  examples: TriText;
}> = [
  {
    tone: 'rose',
    label: { 'en-GB': 'Red / Rose — Alert & Urgent', hinglish: 'Laal / Rose — Alert & Urgent', hi: 'लाल / रोज़ — तत्काल चेतावनी' },
    meaning: {
      'en-GB': 'Action required now or overdue risk.',
      hinglish: 'Abhi action chahiye ya overdue risk hai.',
      hi: 'तुरंत कार्रवाई आवश्यक या अतिदेय जोखिम।',
    },
    examples: {
      'en-GB': 'Overdue invoices, rejected IRP/e-way bills, expired licences, MSME > 40 days.',
      hinglish: 'Overdue invoices, rejected IRP/e-way bills, expired licences, MSME > 40 days.',
      hi: 'बकाया बिल, अस्वीकृत ई-इनवॉइस/ई-वे बिल, समाप्त लाइसेंस, MSME 40+ दिन।',
    },
  },
  {
    tone: 'amber',
    label: { 'en-GB': 'Amber — Watch & Pending', hinglish: 'Amber — Watch & Pending', hi: 'एम्बर — निगरानी और लंबित' },
    meaning: {
      'en-GB': 'Needs review, approval, or approaching deadline.',
      hinglish: 'Review, approval ya aane wali deadline hai.',
      hi: 'समीक्षा, स्वीकृति या नज़दीकी समय-सीमा।',
    },
    examples: {
      'en-GB': 'Due this week, MSME countdown, plan-gated features, GST/TDS warnings.',
      hinglish: 'Is hafte due, MSME countdown, plan-gated features, GST/TDS warnings.',
      hi: 'इस सप्ताह देय, MSME उलटी गिनती, प्लान-सीमित फ़ीचर, GST/TDS चेतावनी।',
    },
  },
  {
    tone: 'cyan',
    label: { 'en-GB': 'Cyan — Verified & Synced', hinglish: 'Cyan — Verified & Synced', hi: 'सियान — सत्यापित और सिंक' },
    meaning: {
      'en-GB': 'Active, live-synced, or confirmed.',
      hinglish: 'Active, live-synced ya confirmed hai.',
      hi: 'सक्रिय, लाइव-सिंक या पुष्ट।',
    },
    examples: {
      'en-GB': 'Live Zoho Books sync, healthy API, verified GSTIN/HSN, approved records.',
      hinglish: 'Live Zoho Books sync, healthy API, verified GSTIN/HSN, approved records.',
      hi: 'लाइव Zoho सिंक, स्वस्थ API, सत्यापित GSTIN/HSN, स्वीकृत रिकॉर्ड।',
    },
  },
  {
    tone: 'sage',
    label: { 'en-GB': 'Sage / Green — Settled & Clear', hinglish: 'Hara / Sage — Settled & Clear', hi: 'हरा / सेज — पूर्ण और स्पष्ट' },
    meaning: {
      'en-GB': 'Completed, paid, reconciled, or matched.',
      hinglish: 'Complete, paid, reconciled ya match ho gaya.',
      hi: 'भुगतान पूर्ण, मिलान समाप्त या स्वीकृत।',
    },
    examples: {
      'en-GB': 'Paid invoices, zero-difference reconciliation, compliant MSME bills.',
      hinglish: 'Paid invoices, zero-difference reconciliation, compliant MSME bills.',
      hi: 'चुकता बिल, शून्य-अंतर मिलान, समय पर MSME भुगतान।',
    },
  },
  {
    tone: 'violet',
    label: { 'en-GB': 'Violet — Draft & AI Suggestion', hinglish: 'Violet — Draft & AI Suggestion', hi: 'वायलेट — ड्राफ़्ट और AI सुझाव' },
    meaning: {
      'en-GB': 'Advisory suggestion or waiting for human approval.',
      hinglish: 'Suggestion ya human approval ka wait kar raha hai.',
      hi: 'AI सुझाव या मानवीय स्वीकृति की प्रतीक्षा।',
    },
    examples: {
      'en-GB': 'Flux explanations, AI bank category suggestions, recurring drafts, in-transit.',
      hinglish: 'Flux explanations, AI bank category suggestions, recurring drafts, in-transit.',
      hi: 'Flux व्याख्या, बैंक श्रेणी सुझाव, ड्राफ़्ट इनवॉइस, पारगमन में।',
    },
  },
  {
    tone: 'neutral',
    label: { 'en-GB': 'Neutral — Reference & Archived', hinglish: 'Neutral — Reference & Archived', hi: 'न्यूट्रल — संदर्भ और संग्रहीत' },
    meaning: {
      'en-GB': 'Informational, inactive, or historical records.',
      hinglish: 'Sirf jaankari, inactive ya purana record.',
      hi: 'केवल जानकारी, निष्क्रिय या पुराना रिकॉर्ड।',
    },
    examples: {
      'en-GB': 'Voided docs, closed periods, optional integrations, paused rules.',
      hinglish: 'Voided docs, closed periods, optional integrations, paused rules.',
      hi: 'निरस्त दस्तावेज़, बंद अवधि, वैकल्पिक एकीकरण, रुके हुए नियम।',
    },
  },
];

export const PARITY_MODULES: ParityModuleMeta[] = [
  {
    key: 'm16_numbering',
    number: 16,
    wave: 'foundation',
    shortTitle: { 'en-GB': 'Numbering & Legend', hinglish: 'Numbering & Legend', hi: 'नंबरिंग और रंग संकेत' },
    title: { 'en-GB': 'Module 16 · Document Numbering & Default Template', hinglish: 'Module 16 · Document Numbering aur Default Template', hi: 'मॉड्यूल 16 · दस्तावेज़ नंबरिंग और डिफ़ॉल्ट टेम्पलेट' },
    status: 'built',
    planBadge: { 'en-GB': 'Free compatible · Local parity', hinglish: 'Free plan OK · Local parity', hi: 'फ़्री प्लान अनुकूल' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Editable prefixes, series, and sequence numbers for every invoice (INV-KE-27xxxx), challan (KE-CM-Axxxxx), and quotation (KE-CM-QT26xxxx), plus the KARM-Consolidated-Set.pdf template and one shared colour legend.',
      hinglish: 'Har invoice, challan aur quotation ke editable prefixes/series, default KARM-Consolidated-Set.pdf template aur ek common colour legend.',
      hi: 'हर चालान, कोटेशन और इनवॉइस के लिए संपादन योग्य प्रीफ़िक्स, सीरीज़, डिफ़ॉल्ट टेम्पलेट और साझा रंग संकेत।',
    },
    whyKarm: {
      'en-GB': 'Dilip Buildcon expects consistent, cleanly numbered paperwork before releasing payments. Nothing is hard-coded.',
      hinglish: 'Dilip Buildcon payment release karne se pehle saaf aur numbered documents maangta hai.',
      hi: 'Dilip Buildcon भुगतान से पहले सही क्रमबद्ध और स्पष्ट दस्तावेज़ चाहता है।',
    },
    rules: {
      'en-GB': 'Changing a prefix never rewrites previously issued documents. Every change is approved and logged with before/after values.',
      hinglish: 'Prefix badalne se purane issued documents change nahi hote. Har change approval ke baad audit log mein aata hai.',
      hi: 'प्रीफ़िक्स बदलने से पहले जारी दस्तावेज़ नहीं बदलते। हर बदलाव ऑडिट लॉग में दर्ज होता है।',
    },
    tests: {
      'en-GB': 'Edit a series prefix in Settings → Numbering, verify preview matches format, and confirm audit trail captures before/after values.',
      hinglish: 'Settings → Numbering mein prefix badlein, preview check karein aur audit trail verify karein.',
      hi: 'सेटिंग्स → नंबरिंग में प्रीफ़िक्स बदलें, पूर्वावलोकन और ऑडिट लॉग सत्यापित करें।',
    },
    zohoApiNote: 'Syncs with Zoho Books when live; local document-system store persists series safely on Free plan.',
  },
  {
    key: 'm17_roles',
    number: 17,
    wave: 'foundation',
    shortTitle: { 'en-GB': 'Roles & Audit', hinglish: 'Roles aur Audit', hi: 'भूमिकाएँ और ऑडिट' },
    title: { 'en-GB': 'Module 17 · Users, Roles, Bank-Balance Lock & Audit Trail', hinglish: 'Module 17 · Roles, Bank Lock aur Audit Trail', hi: 'मॉड्यूल 17 · उपयोगकर्ता, भूमिकाएँ और ऑडिट ट्रेल' },
    status: 'built',
    planBadge: { 'en-GB': 'Free compatible · Enhanced RBAC', hinglish: 'Free plan OK · Enhanced RBAC', hi: 'फ़्री प्लान अनुकूल' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Role-based access control supporting Owner, Admin, Accountant, Finance, Operations, Staff, and Viewer — with strict bank-balance visibility gating and an immutable before/after audit log.',
      hinglish: 'Owner, Admin, Accountant, Finance, Operations, Staff aur Viewer roles, bank-balance hiding aur immutable before/after audit log.',
      hi: 'सभी भूमिकाओं के लिए मॉड्यूल-स्तरीय अनुमतियाँ, बैंक शेष छिपाने का लॉक और पहले/बाद के मानों सहित ऑडिट लॉग।',
    },
    whyKarm: {
      'en-GB': 'Site staff need challans and materials without seeing bank balances or approving accounting writes.',
      hinglish: 'Site staff ko challan aur material dikhe, lekin bank balance ya accounting write permission na mile.',
      hi: 'साइट स्टाफ़ को चालान और सामग्री दिखे, लेकिन बैंक शेष या खाता संशोधन की अनुमति न मिले।',
    },
    rules: {
      'en-GB': 'Staff and Operations cannot view bank balances unless explicitly enabled by Owner. 2FA and SSO hooks require identity provider configuration (marked uncertain until wired).',
      hinglish: 'Staff aur Operations ko bank balance tabhi dikhega jab Owner allow kare. 2FA/SSO identity provider par depend karta hai.',
      hi: 'Owner की अनुमति के बिना Staff/Operations को बैंक शेष नहीं दिखेगा। 2FA/SSO प्रदाता सेटअप पर निर्भर है।',
    },
    tests: {
      'en-GB': 'Switch preview role to Staff and confirm bank balances mask out; switch to Owner/Accountant and verify visibility restores.',
      hinglish: 'Role Staff par set karein aur check karein bank balance hide ho; Owner/Accountant par wapas dikhe.',
      hi: 'भूमिका Staff चुनकर जाँचें कि बैंक शेष छिप जाए और Owner/Accountant पर दिखे।',
    },
    zohoApiNote: 'Local RBAC extends Zoho Free plan user cap (1 user + 1 accountant in Zoho Free).',
  },
  {
    key: 'm1_sales',
    number: 1,
    wave: 'core-money',
    shortTitle: { 'en-GB': 'Sales+', hinglish: 'Sales+', hi: 'बिक्री+' },
    title: { 'en-GB': 'Module 1 · Sales & Receivables Parity', hinglish: 'Module 1 · Sales aur Receivables Parity', hi: 'मॉड्यूल 1 · बिक्री और प्राप्य राशि' },
    status: 'partly_built',
    planBadge: { 'en-GB': 'Zoho Core + Local Elite Parity', hinglish: 'Zoho Core + Local Elite', hi: 'Zoho कोर + लोकल सुविधाएँ' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Recurring invoices, progress/milestone invoicing, automatic payment reminders, payment links, customer portal status, and approval-gated bulk write-offs — extending existing Customers, Invoices, Quotes, SOs, Challans & Credit Notes.',
      hinglish: 'Recurring invoices, milestone billing, payment reminders, payment links, portal link aur approval-based bulk write-off.',
      hi: 'आवर्ती इनवॉइस, चरणबद्ध बिलिंग, भुगतान रिमाइंडर, भुगतान लिंक, ग्राहक पोर्टल और थोक राइट-ऑफ़।',
    },
    whyKarm: {
      'en-GB': 'As Karm shifts into civil contracting, staged milestone invoices and polite Dilip Buildcon follow-ups protect cash flow.',
      hinglish: 'Civil contracting mein milestone billing aur timely payment follow-up se cash flow safe rehta hai.',
      hi: 'सिविल कॉन्ट्रैक्टिंग में चरणबद्ध बिलिंग और समय पर अनुस्मारक से नकदी प्रवाह सुरक्षित रहता है।',
    },
    rules: {
      'en-GB': 'Paid invoices are never silently edited. Bulk write-offs always require explicit approval confirmation. Customer Portal & live recurring auto-send depend on Zoho plan.',
      hinglish: 'Paid invoice silently edit nahi hoga. Bulk write-off ke liye approval zaroori hai.',
      hi: 'भुगतान किए गए इनवॉइस चुपचाप नहीं बदले जा सकते। थोक राइट-ऑफ़ के लिए स्वीकृति अनिवार्य है।',
    },
    tests: {
      'en-GB': 'Create a recurring invoice draft, add a progress milestone plan, configure a payment reminder, and confirm every entry records an audit trail.',
      hinglish: 'Recurring invoice draft, milestone plan aur reminder add karein aur audit trail check karein.',
      hi: 'आवर्ती इनवॉइस ड्राफ़्ट, माइलस्टोन योजना और रिमाइंडर जोड़कर ऑडिट लॉग जाँचें।',
    },
    zohoApiNote: 'Core invoices/quotes work on Free; recurringinvoices & customer portal availability on Free plan is uncertain_live.',
  },
  {
    key: 'm2_purchases',
    number: 2,
    wave: 'core-money',
    shortTitle: { 'en-GB': 'Purchases+', hinglish: 'Purchases+', hi: 'खरीद+' },
    title: { 'en-GB': 'Module 2 · Purchases & Payables Parity', hinglish: 'Module 2 · Purchases aur Payables Parity', hi: 'मॉड्यूल 2 · खरीद और देय राशि' },
    status: 'partly_built',
    planBadge: { 'en-GB': 'Zoho Core + Local Elite Parity', hinglish: 'Zoho Core + Local Elite', hi: 'Zoho कोर + लोकल सुविधाएँ' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Recurring bills, bill-to-PO matching, open purchase order alerts, expense receipt log with billable flag, payables due this week, and vendor portal status.',
      hinglish: 'Recurring bills, bill-to-PO matching, open PO alert, expense receipt tracking aur vendor portal status.',
      hi: 'आवर्ती बिल, PO-बिल मिलान, खुले PO अलर्ट, खर्च रसीद ट्रैकिंग और वेंडर पोर्टल स्थिति।',
    },
    whyKarm: {
      'en-GB': 'Karm buys sand, aggregate, paver blocks, and fittings daily — matching bills against POs stops double-billing.',
      hinglish: 'Ret, gitti aur paver blocks ke bill ko PO se match karne se double billing rukti hai.',
      hi: 'रेत, गिट्टी और पेवर ब्लॉक के बिलों को PO से मिलाने से दोहरा भुगतान रुकता है।',
    },
    rules: {
      'en-GB': 'Vendor portal is plan-dependent (typically Professional+ in Zoho). Unmatched bill variances are flagged amber.',
      hinglish: 'Vendor portal Zoho plan par depend karta hai. Unmatched bill variances amber highlight hote hain.',
      hi: 'वेंडर पोर्टल Zoho प्लान पर निर्भर है। बिना मिलान वाले बिल एम्बर रंग में दिखते हैं।',
    },
    tests: {
      'en-GB': 'Add a recurring supplier bill and a PO-to-bill match record; verify billable flag and approval audit log.',
      hinglish: 'Recurring bill aur PO-to-bill match add karke approval audit log check karein.',
      hi: 'आवर्ती बिल और PO मिलान जोड़कर ऑडिट लॉग जाँचें।',
    },
    zohoApiNote: 'Bills/POs work on Free; recurringbills & vendor portal are plan-gated (uncertain_live).',
  },
  {
    key: 'm3_banking',
    number: 3,
    wave: 'core-money',
    shortTitle: { 'en-GB': 'Banking & Recon', hinglish: 'Banking & Recon', hi: 'बैंकिंग और मिलान' },
    title: { 'en-GB': 'Module 3 · Banking, Cash Accounts & Reconciliation', hinglish: 'Module 3 · Banking, Cash Accounts aur Recon', hi: 'मॉड्यूल 3 · बैंकिंग, नकद खाते और मिलान' },
    status: 'built',
    planBadge: { 'en-GB': 'Local Recon Engine + Zoho Sync', hinglish: 'Local Recon Engine', hi: 'लोकल मिलान इंजन' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Multiple cash/UPI/bank accounts, CSV statement import, auto-categorisation banking rules, match/split/exclude/undo reconciliation, undeposited funds, period lock with unlock reason, and AI suggestions (never auto-posted).',
      hinglish: 'Multiple cash/UPI accounts, CSV import, banking rules, match/split/exclude/undo recon, undeposited funds aur AI suggestions.',
      hi: 'कई नकद/UPI खाते, CSV स्टेटमेंट इम्पोर्ट, बैंकिंग नियम, मिलान/विभाजन/अनडू, अनडिपॉज़िटेड फंड्स और AI सुझाव।',
    },
    whyKarm: {
      'en-GB': 'Frequent cash, UPI, and bank transfers lose track fast without daily reconciliation and rule-based matching.',
      hinglish: 'Cash, UPI aur bank transfers ka rozana milaan na ho to paise miss hone ka risk rehta hai.',
      hi: 'नकद, UPI और बैंक ट्रांसफर का नियमित मिलान न होने पर गड़बड़ी का जोखिम रहता है।',
    },
    rules: {
      'en-GB': 'AI suggestions only display reason + confidence — human confirmation is required before posting. Locked periods require an explicit unlock reason. Staff cannot view balances.',
      hinglish: 'AI sirf reason aur confidence batata hai — save karne se pehle human approval zaroori hai.',
      hi: 'AI केवल सुझाव देता है — सहेजने से पहले मानवीय स्वीकृति अनिवार्य है।',
    },
    tests: {
      'en-GB': 'Import CSV rows, apply banking rules, match/exclude a row, and verify reconciled lock prevents accidental edits.',
      hinglish: 'CSV import karein, rule lagayein, row match/exclude karein aur lock check karein.',
      hi: 'CSV इम्पोर्ट करें, नियम लागू करें और लॉक अवधि जाँचें।',
    },
    zohoApiNote: 'Live bank feeds are plan-gated on Zoho Free; CSV statement import works everywhere as workaround.',
  },
  {
    key: 'm4_accounts',
    number: 4,
    wave: 'core-money',
    shortTitle: { 'en-GB': 'COA & Ledger', hinglish: 'COA aur Ledger', hi: 'खाता सूची और लेजर' },
    title: { 'en-GB': 'Module 4 · Chart of Accounts, Journals & Lock Date', hinglish: 'Module 4 · Chart of Accounts aur Lock Date', hi: 'मॉड्यूल 4 · खाता सूची, जर्नल और लॉक तिथि' },
    status: 'built',
    planBadge: { 'en-GB': 'Zoho Core + Local Lock Date', hinglish: 'Zoho Core + Local Lock', hi: 'Zoho कोर + लोकल लॉक' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Hierarchical Chart of Accounts with sub-accounts, account transaction log, opening balances, manual journal TDS/GST impact warnings, and accounting lock-date control.',
      hinglish: 'Sub-accounts ke saath Chart of Accounts, opening balances, TDS/GST journal warnings aur lock-date control.',
      hi: 'उप-खातों सहित खाता सूची, प्रारंभिक शेष, TDS/GST चेतावनी और लॉक-तिथि नियंत्रण।',
    },
    whyKarm: {
      'en-GB': 'Prevents accidental back-dated edits after CA reviews and warns before a manual journal alters tax reports.',
      hinglish: 'CA review ke baad back-dated galti se bachata hai aur tax account touch hone par warning deta hai.',
      hi: 'CA समीक्षा के बाद पिछली तारीख के बदलाव रोकता है और कर खाते छूने पर चेतावनी देता है।',
    },
    rules: {
      'en-GB': 'Manual journals must always balance (debit = credit). Touching GST or TDS accounts triggers an amber tax-report warning.',
      hinglish: 'Manual journal hamesha balance hona chahiye. GST/TDS account touch hone par warning aati hai.',
      hi: 'मैन्युअल जर्नल संतुलित होना चाहिए। GST/TDS खाते चुनने पर चेतावनी दिखती है।',
    },
    tests: {
      'en-GB': 'Add a sub-account, set a lock date with approval, and verify GST/TDS journal warning badge renders.',
      hinglish: 'Sub-account add karein, lock date lagayein aur GST/TDS warning verify karein.',
      hi: 'उप-खाता जोड़ें, लॉक तिथि सेट करें और चेतावनी सत्यापित करें।',
    },
    zohoApiNote: 'GET /chartofaccounts available in Zoho v3; local lock-date enforces workspace guardrails.',
  },
  {
    key: 'm11_gst',
    number: 11,
    wave: 'compliance',
    shortTitle: { 'en-GB': 'GST (India)', hinglish: 'GST (India)', hi: 'GST (भारत)' },
    title: { 'en-GB': 'Module 11 · GST India, Place of Supply & HSN/SAC Checker', hinglish: 'Module 11 · GST India aur HSN/SAC Checker', hi: 'मॉड्यूल 11 · GST भारत और HSN/SAC जाँचकर्ता' },
    status: 'built',
    planBadge: { 'en-GB': 'India GST Ready · GSP Filing Uncertain', hinglish: 'GST Ready · GSP Uncertain', hi: 'GST तैयार · GSP अनिश्चित' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'GSTIN format validator, Place of Supply switcher (CGST+SGST vs IGST), live HSN/SAC checker for construction/aggregates, GSTR-1 & GSTR-3B return readiness tracker, and GST rate-change impact flagger.',
      hinglish: 'GSTIN validator, Place of Supply logic (CGST+SGST ya IGST), HSN/SAC checker, GSTR-1/3B tracker aur rate-change flagger.',
      hi: 'GSTIN सत्यापक, आपूर्ति स्थान तर्क, HSN/SAC जाँचकर्ता, GSTR-1/3B स्थिति और दर-परिवर्तन अलर्ट।',
    },
    whyKarm: {
      'en-GB': 'Madhya Pradesh intra-state supplies (23→23) charge CGST+SGST while interstate orders charge IGST — wrong splits cause ITC mismatches.',
      hinglish: 'MP ke andar CGST+SGST lagta hai aur bahar IGST — galat split se client ka ITC phas jaata hai.',
      hi: 'म.प्र. के भीतर CGST+SGST और बाहर IGST लगता है — गलत कर से ITC अटक सकता है।',
    },
    rules: {
      'en-GB': 'Rate-change alerts flag items and open drafts only — posted invoices are never altered. Direct GSP return filing requires Zoho GSP authorisation and explicit approval.',
      hinglish: 'Rate change sirf items/drafts flag karta hai — posted invoice nahi badalta. GSP filing Zoho authorisation par depend karti hai.',
      hi: 'दर परिवर्तन केवल ड्राफ़्ट को चिह्नित करता है। GSP फ़ाइलिंग Zoho अनुमति पर निर्भर है।',
    },
    tests: {
      'en-GB': 'Validate a 23AAGCK... GSTIN, search HSN 2517 (crushed stone/aggregates), and record a GST rate-change watch.',
      hinglish: 'GSTIN check karein, HSN 2517 search karein aur rate-change flag add karein.',
      hi: 'GSTIN जाँचें, HSN 2517 खोजें और दर-परिवर्तन अलर्ट जोड़ें।',
    },
    zohoApiNote: 'Direct GSTR filing via API is restricted/plan-dependent; return-ready JSON/CSV export provided as workaround.',
  },
  {
    key: 'm12_einvoice',
    number: 12,
    wave: 'compliance',
    shortTitle: { 'en-GB': 'e-Invoicing', hinglish: 'e-Invoicing (IRP)', hi: 'ई-इनवॉइसिंग' },
    title: { 'en-GB': 'Module 12 · e-Invoicing (IRP / IRN / QR)', hinglish: 'Module 12 · e-Invoicing (IRP/IRN/QR)', hi: 'मॉड्यूल 12 · ई-इनवॉइसिंग (IRP/IRN/QR)' },
    status: 'plan_gated',
    planBadge: { 'en-GB': 'Plan-gated · Threshold Check Active', hinglish: 'Plan-gated · Threshold Active', hi: 'प्लान-सीमित · सीमा जाँच सक्रिय' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'AATO turnover eligibility checker (mandatory above ₹5 Cr; 30-day IRP reporting limit above ₹10 Cr), single/bulk IRP push queue, IRN/QR status tracker, and 24-hour cancellation reason log.',
      hinglish: '₹5 Cr AATO eligibility check (₹10 Cr par 30-day limit), single/bulk IRP queue, IRN/QR status aur cancellation reason.',
      hi: '₹5 करोड़ AATO पात्रता जाँच, एकल/थोक IRP कतार, IRN/QR स्थिति और रद्दीकरण कारण लॉग।',
    },
    whyKarm: {
      'en-GB': 'Prepares Karm cleanly so the moment turnover crosses ₹5 Cr, B2B invoices to Dilip Buildcon stay GST-compliant.',
      hinglish: 'Jab turnover ₹5 Cr cross karega, tab Dilip Buildcon ko B2B e-invoice dene ke liye app ready rahega.',
      hi: '₹5 करोड़ से अधिक टर्नओवर होते ही Dilip Buildcon के लिए ई-इनवॉइसिंग तुरंत तैयार रहेगी।',
    },
    rules: {
      'en-GB': 'Plan-dependent on Zoho Books India + GSP API registration. Turnover is set to “Not sure yet” until confirmed by CA.',
      hinglish: 'Zoho plan aur GSP setup par depend karta hai. Jab tak CA confirm na kare, status “Not sure yet” rahega.',
      hi: 'यह Zoho प्लान और GSP सेटअप पर निर्भर है। CA की पुष्टि तक “अनिश्चित” चिह्नित रहता है।',
    },
    tests: {
      'en-GB': 'Toggle turnover band, queue an invoice for IRP readiness, and verify rejection/cancellation reason logging.',
      hinglish: 'Turnover band badlein, invoice queue karein aur cancel reason check karein.',
      hi: 'टर्नओवर सीमा बदलें और ई-इनवॉइस कतार सत्यापित करें।',
    },
    zohoApiNote: 'Live IRP push requires Zoho Books India e-invoicing enabled + GSP credentials (uncertain_live on Free plan).',
  },
  {
    key: 'm13_eway',
    number: 13,
    wave: 'compliance',
    shortTitle: { 'en-GB': 'e-Way Bills', hinglish: 'e-Way Bills', hi: 'ई-वे बिल' },
    title: { 'en-GB': 'Module 13 · e-Way Bills, Multi-Vehicle & Validity', hinglish: 'Module 13 · e-Way Bills aur Multi-Vehicle', hi: 'मॉड्यूल 13 · ई-वे बिल और वाहन ट्रैकिंग' },
    status: 'built',
    planBadge: { 'en-GB': 'Local Tracker + Zoho Dispatch Ready', hinglish: 'Local Tracker + Zoho Ready', hi: 'लोकल ट्रैकर + Zoho तैयार' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Threshold-flagged e-way bill register with transporter/vehicle details, multi-vehicle legs, validity extension window tracking, expiry countdowns, and cancellation reason logging.',
      hinglish: 'Transporter/vehicle details, multi-vehicle legs, validity extension aur expiry countdown ke saath e-way bill register.',
      hi: 'ट्रांसपोर्टर/वाहन विवरण, मल्टी-व्हीकल मूवमेंट, वैधता विस्तार और समाप्ति उलटी गिनती सहित ई-वे बिल रजिस्टर।',
    },
    whyKarm: {
      'en-GB': 'Tippers carrying aggregates or paver blocks risk highway detention if an e-way bill expires mid-transit.',
      hinglish: 'Highway par tipper rokne se bachne ke liye expiry countdown aur extension window zaroori hai.',
      hi: 'मार्ग में वाहन रुकने से बचने के लिए ई-वे बिल वैधता और विस्तार ट्रैकिंग आवश्यक है।',
    },
    rules: {
      'en-GB': 'NIC validity extension is allowed within 8 hours before or after expiry. Direct NIC push requires Zoho plan/GSP.',
      hinglish: 'Validity extension expiry se 8 ghante pehle/baad allowed hota hai. Direct NIC push plan-dependent hai.',
      hi: 'वैधता विस्तार समाप्ति से 8 घंटे पहले/बाद संभव है। सीधा NIC पुश प्लान-आधारित है।',
    },
    tests: {
      'en-GB': 'Create an e-way dispatch record, append a second vehicle leg, extend validity, and verify audit log.',
      hinglish: 'E-way record banayein, multi-vehicle leg add karein aur validity extend karein.',
      hi: 'ई-वे बिल बनाएँ, दूसरा वाहन जोड़ें और वैधता विस्तार सत्यापित करें।',
    },
    zohoApiNote: 'Portal generation/extension requires NIC/GSP via Zoho India paid plan; tracker works locally on Free.',
  },
  {
    key: 'm14_tds',
    number: 14,
    wave: 'compliance',
    shortTitle: { 'en-GB': 'TDS & TCS', hinglish: 'TDS & TCS', hi: 'TDS और TCS' },
    title: { 'en-GB': 'Module 14 · TDS/TCS Sections, Challans & Form 26AS', hinglish: 'Module 14 · TDS/TCS, Challans aur 26AS', hi: 'मॉड्यूल 14 · TDS/TCS, चालान और फ़ॉर्म 26AS' },
    status: 'built',
    planBadge: { 'en-GB': 'Local Master + Zoho Tax Tags', hinglish: 'Local Master + Zoho Tags', hi: 'लोकल मास्टर + Zoho टैग' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Editable TDS section master (194C, 194J, 194I, 194Q, 194H), TDS recognition switcher (Invoice/Bill Date vs Payment Date — default + per entry!), challan recorder & CSV import, part-payment remaining tracker, and Form 26AS mismatch check.',
      hinglish: 'Editable TDS sections, Invoice vs Payment date recognition switch, challan import, part-payment TDS tracker aur Form 26AS mismatch check.',
      hi: 'संपादन योग्य TDS सेक्शन, इनवॉइस बनाम भुगतान तिथि विकल्प, चालान इम्पोर्ट और फ़ॉर्म 26AS मिलान।',
    },
    whyKarm: {
      'en-GB': 'Dilip Buildcon may deduct TDS under 194C on contract payments; matching against Form 26AS protects your annual refund/credit.',
      hinglish: 'Dilip Buildcon 194C TDS kaat sakta hai — Form 26AS se match karne par koi credit miss nahi hota.',
      hi: 'Dilip Buildcon द्वारा काटे गए 194C TDS का फ़ॉर्म 26AS से मिलान कर क्रेडिट सुरक्षित रखें।',
    },
    rules: {
      'en-GB': 'Invoice-date recognition books TDS liability immediately when billed; Payment-date recognition records it when cash settles — clearly displayed on every entry.',
      hinglish: 'Invoice-date par bill bante hi TDS book hota hai; Payment-date par paisa aane/jaane par book hota hai.',
      hi: 'इनवॉइस तिथि पर बिल बनते ही और भुगतान तिथि पर राशि मिलने पर TDS दर्ज होता है।',
    },
    tests: {
      'en-GB': 'Add an editable TDS section, switch default recognition mode, import a sample challan, and verify 26AS status badge.',
      hinglish: 'TDS section add karein, recognition mode badlein aur challan record verify karein.',
      hi: 'TDS सेक्शन जोड़ें, पहचान तिथि बदलें और चालान सत्यापित करें।',
    },
    zohoApiNote: 'Zoho API accepts tds_tax_id on bills; challans & 26AS reconciliation are local workspace parity.',
  },
  {
    key: 'm15_msme',
    number: 15,
    wave: 'compliance',
    shortTitle: { 'en-GB': 'MSME 45-Day', hinglish: 'MSME 45-Day Rule', hi: 'MSME 45-दिन नियम' },
    title: { 'en-GB': 'Module 15 · MSME 45-Day Rule (Section 43B(h))', hinglish: 'Module 15 · MSME 45-Day Rule (43B(h))', hi: 'मॉड्यूल 15 · MSME 45-दिन नियम (धारा 43B(h))' },
    status: 'built',
    planBadge: { 'en-GB': 'Free compatible · Automated Tracker', hinglish: 'Free plan OK · Tracker', hi: 'फ़्री प्लान अनुकूल' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Vendor MSME/Udyam status registry, unpaid MSME bills countdown with days remaining to the 45-day Section 43B(h) deadline, pre-deadline alerts, and printable MSME invoice footer snippet.',
      hinglish: 'Vendor MSME/Udyam register, 45-day 43B(h) countdown alerts aur documents par print hone wala MSME footer.',
      hi: 'वेंडर MSME/उद्यम रजिस्टर, 45-दिन धारा 43B(h) उलटी गिनती और दस्तावेज़ों पर मुद्रित MSME फुटर।',
    },
    whyKarm: {
      'en-GB': 'Paying Micro/Small suppliers within 45 days prevents income-tax disallowance under Section 43B(h) and keeps Karm’s own Udyam rights visible to buyers.',
      hinglish: 'Micro/Small vendors ko 45 din ke andar payment dene se income tax penalty/disallowance bachta hai.',
      hi: '45 दिनों में भुगतान न होने पर धारा 43B(h) के तहत आयकर कटौती अस्वीकृत हो सकती है।',
    },
    rules: {
      'en-GB': 'Red alert triggers at ≤ 5 days left or overdue (> 45 days); Amber triggers at ≤ 15 days left.',
      hinglish: '5 din ya kam bache to red alert; 15 din ya kam bache to amber alert.',
      hi: '5 दिन या कम शेष होने पर लाल और 15 दिन या कम पर एम्बर चेतावनी।',
    },
    tests: {
      'en-GB': 'Register a Micro vendor with Udyam number, log an unpaid bill, and confirm countdown days & severity badge.',
      hinglish: 'Micro vendor + Udyam number add karein aur 45-day countdown check karein.',
      hi: 'सूक्ष्म वेंडर और उद्यम नंबर जोड़कर 45-दिन की उलटी गिनती जाँचें।',
    },
    zohoApiNote: 'Fully compatible with Zoho Free via custom vendor metadata stored safely in workspace DB.',
  },
  {
    key: 'm6_inventory',
    number: 6,
    wave: 'operations',
    shortTitle: { 'en-GB': 'Inventory+', hinglish: 'Inventory+', hi: 'इन्वेंटरी+' },
    title: { 'en-GB': 'Module 6 · Inventory, Multi-Location, Batches & Assemblies', hinglish: 'Module 6 · Inventory, Locations & Assemblies', hi: 'मॉड्यूल 6 · इन्वेंटरी, स्थान और असेंबली' },
    status: 'partly_built',
    planBadge: { 'en-GB': 'Zoho Free + Local Multi-Location Parity', hinglish: 'Local Multi-Location', hi: 'लोकल मल्टी-लोकेशन' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Items with HSN/SAC, unit, MPN, reorder alerts, multi-location yard tracking (e.g. Mandideep Yard, Kolar Quarry), batch/serial numbers, stock adjustments, transfers, and composite assemblies.',
      hinglish: 'HSN/SAC/MPN items, reorder alerts, multiple yards, batch/serial tracking, stock adjustments, transfers aur assemblies.',
      hi: 'HSN/SAC/MPN आइटम, रीऑर्डर अलर्ट, बहु-स्थान स्टॉक, बैच/सीरियल, समायोजन और असेंबली।',
    },
    whyKarm: {
      'en-GB': 'Sand, aggregate, and paver blocks sit across quarry and Mandideep yards — reorder alerts stop sudden site shortages.',
      hinglish: 'Ret, gitti aur paver blocks alag yards mein hote hain — reorder alert se stock khatam hone se pehle pata chalta hai.',
      hi: 'रेत, गिट्टी और पेवर ब्लॉक कई यार्डों में रहते हैं — रीऑर्डर अलर्ट कमी रोकता है।',
    },
    rules: {
      'en-GB': 'Adjustments and transfers require approval and log before/after quantities. Multi-location/batch API requires Zoho Inventory / Elite plan.',
      hinglish: 'Har adjustment/transfer ke liye approval zaroori hai. Batch/locations Zoho paid plan par depend karte hain.',
      hi: 'हर समायोजन और ट्रांसफर के लिए स्वीकृति और ऑडिट लॉग अनिवार्य है।',
    },
    tests: {
      'en-GB': 'Start with 100 units, record -40 sale & -2 adjustment, verify on-hand reads 58 (matching Zoho test expectation).',
      hinglish: '100 units mein se -40 aur -2 adjust karke 58 stock verify karein.',
      hi: '100 यूनिट से -40 और -2 समायोजित कर 58 स्टॉक सत्यापित करें।',
    },
    zohoApiNote: 'Basic /items works on Zoho Free; warehouses, batches, serials & assemblies are Elite/Inventory-gated.',
  },
  {
    key: 'm7_projects',
    number: 7,
    wave: 'operations',
    shortTitle: { 'en-GB': 'Projects & Time', hinglish: 'Projects & Time', hi: 'परियोजनाएँ और समय' },
    title: { 'en-GB': 'Module 7 · Projects, Tasks, Timesheets & Retainers', hinglish: 'Module 7 · Projects, Timesheets & Retainers', hi: 'मॉड्यूल 7 · प्रोजेक्ट्स, टाइमशीट और रिटेनर' },
    status: 'partly_built',
    planBadge: { 'en-GB': 'Zoho Core + Local Time Tracking', hinglish: 'Local Time Tracking', hi: 'लोकल टाइम ट्रैकिंग' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Jobs linked to customers, tasks, billable timesheets, project-tagged expenses, retainers, activity log per project, and bill-from-timesheet queue.',
      hinglish: 'Customer-linked jobs, tasks, billable timesheets, project expenses, retainers aur per-project activity log.',
      hi: 'ग्राहक से जुड़े प्रोजेक्ट, कार्य, बिल करने योग्य टाइमशीट, खर्च, रिटेनर और गतिविधि लॉग।',
    },
    whyKarm: {
      'en-GB': 'As Karm expands into civil contracting, knowing whether each site contract is profitable protects margins.',
      hinglish: 'Civil contracting mein har site profit de rahi hai ya nahi, yeh track karna zaroori hai.',
      hi: 'सिविल कॉन्ट्रैक्टिंग में प्रत्येक साइट के लाभ की स्पष्ट जानकारी आवश्यक है।',
    },
    rules: {
      'en-GB': 'Profitability reads verbatim income vs cost from Zoho/stored records — zero frontend money math.',
      hinglish: 'Profitability figures verbatim source se aate hain — UI koi calculation nahi karta.',
      hi: 'लाभ-हानि के आँकड़े सीधे स्रोत से आते हैं — UI स्वयं गणना नहीं करता।',
    },
    tests: {
      'en-GB': 'Log a task and billable timesheet entry against a project and verify it appears in the activity log.',
      hinglish: 'Project mein task aur timesheet add karke activity log check karein.',
      hi: 'प्रोजेक्ट में कार्य और टाइमशीट जोड़कर गतिविधि लॉग जाँचें।',
    },
    zohoApiNote: 'Zoho /projects API availability varies by Free plan edition (uncertain_live).',
  },
  {
    key: 'm9_reports',
    number: 9,
    wave: 'intelligence',
    shortTitle: { 'en-GB': 'Reports & Export', hinglish: 'Reports & Export', hi: 'रिपोर्ट्स और एक्सपोर्ट' },
    title: { 'en-GB': 'Module 9 · Standard, Custom Reports & Explain Mode', hinglish: 'Module 9 · Custom Reports & Explain', hi: 'मॉड्यूल 9 · कस्टम रिपोर्ट्स और व्याख्या' },
    status: 'built',
    planBadge: { 'en-GB': '6 Live Zoho Reports + Custom Builder', hinglish: '6 Live Reports + Builder', hi: '6 लाइव रिपोर्ट + बिल्डर' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Direct links to Zoho standard reports (P&L, Balance Sheet, Cash Flow, AR/AP Ageing, Tax Summary), saved custom report layouts with columns/filters/date ranges/text blocks, scheduled email rules, CSV export, and “Explain this report” (only describes shown numbers).',
      hinglish: 'Standard Zoho reports, custom report builder with text blocks & date range, CSV export, schedules aur “Explain this report”.',
      hi: 'मानक Zoho रिपोर्ट, टेक्स्ट ब्लॉक और तिथि फ़िल्टर सहित कस्टम रिपोर्ट बिल्डर, CSV एक्सपोर्ट और सरल व्याख्या।',
    },
    whyKarm: {
      'en-GB': 'Lets you save monthly management notes right next to the numbers and share crisp packs with your CA.',
      hinglish: 'Monthly notes numbers ke saath save karke CA ko ready pack bhej sakte hain.',
      hi: 'CA और प्रबंधन के लिए टिप्पणियों सहित रिपोर्ट सहेजना और साझा करना आसान बनाता है।',
    },
    rules: {
      'en-GB': '“Explain this report” only narrates values already returned by Zoho — it never computes new totals.',
      hinglish: '“Explain this report” sirf existing numbers batata hai — koi naya math nahi karta.',
      hi: 'व्याख्या बटन केवल दिखाए गए आँकड़ों का वर्णन करता है, नई गणना नहीं करता।',
    },
    tests: {
      'en-GB': 'Create a custom report preset with commentary block, export CSV, and run the plain-language explanation.',
      hinglish: 'Custom report save karein, CSV export karein aur explain button check karein.',
      hi: 'कस्टम रिपोर्ट सहेजें, CSV एक्सपोर्ट करें और व्याख्या जाँचें।',
    },
    zohoApiNote: '6 core reports proxy directly; custom scheduled report emails run locally with approval.',
  },
  {
    key: 'm10_automation',
    number: 10,
    wave: 'intelligence',
    shortTitle: { 'en-GB': 'Automations', hinglish: 'Automations', hi: 'ऑटोमेशन और मॉड्यूल' },
    title: { 'en-GB': 'Module 10 · Workflows, WhatsApp/Webhooks & Custom Modules', hinglish: 'Module 10 · Workflows, WhatsApp & Custom Modules', hi: 'मॉड्यूल 10 · वर्कफ़्लो, WhatsApp और कस्टम मॉड्यूल' },
    status: 'built',
    planBadge: { 'en-GB': 'Local Engine · All Channels Ready', hinglish: 'All Channels Ready', hi: 'सभी चैनल तैयार' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Trigger → Condition → Action workflow builder supporting Email, WhatsApp (Draft share link + Meta/Gupshup/Interakt/Twilio env-ready status), Task creation, Field update, and Webhook — plus Custom Modules pre-seeded with Site Visits & Material Requests.',
      hinglish: 'Trigger → Condition → Action rules (Email, WhatsApp, Webhook, Task) aur Custom Modules (Site Visits, Material Requests).',
      hi: 'ट्रिगर-शर्त-क्रिया नियम बिल्डर (ईमेल, WhatsApp, वेबहुक, कार्य) और कस्टम मॉड्यूल (साइट विज़िट, सामग्री अनुरोध)।',
    },
    whyKarm: {
      'en-GB': 'Turns repetitive WhatsApp reminders, site visit logs, and material requests into repeatable one-tap workflows.',
      hinglish: 'Baar-baar ke reminders, site visits aur material requests ko easy one-tap workflow banata hai.',
      hi: 'बार-बार होने वाले रिमाइंडर, साइट विज़िट और सामग्री अनुरोध को व्यवस्थित करता है।',
    },
    rules: {
      'en-GB': 'Every rule defaults to “Draft for approval”. Zero WhatsApp/email API keys are ever stored in browser.',
      hinglish: 'Har rule default “Draft for approval” mode mein hota hai. Keys server env mein hi rehti hain.',
      hi: 'हर नियम डिफ़ॉल्ट रूप से स्वीकृति ड्राफ़्ट मोड में रहता है। API कुंजियाँ सर्वर पर ही रहती हैं।',
    },
    tests: {
      'en-GB': 'Create a workflow rule, toggle active/draft, log a Site Visit custom record, and generate a WhatsApp share draft.',
      hinglish: 'Rule banayein, Site Visit record add karein aur WhatsApp draft check karein.',
      hi: 'नियम बनाएँ, साइट विज़िट रिकॉर्ड जोड़ें और WhatsApp ड्राफ़्ट जाँचें।',
    },
    zohoApiNote: 'Zoho native workflows & custom modules are Elite-gated; fully functional in workspace parity engine.',
  },
  {
    key: 'm19_ai',
    number: 19,
    wave: 'intelligence',
    shortTitle: { 'en-GB': 'AI & Briefing', hinglish: 'AI & Briefing', hi: 'AI और सुबह ब्रीफिंग' },
    title: { 'en-GB': 'Module 19 · Flux Explain Mode & 08:00 IST Morning Briefing', hinglish: 'Module 19 · Flux Explain & 08:00 IST Briefing', hi: 'मॉड्यूल 19 · Flux व्याख्या और 08:00 IST ब्रीफिंग' },
    status: 'built',
    planBadge: { 'en-GB': 'Zero-Math AI · Source-Grounded', hinglish: 'Zero-Math AI', hi: 'जीरो-मैथ AI' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Daily 08:00 IST morning briefing pulling overdue receivables, bills due this week, MSME deadlines, expiring e-way bills, unreconciled bank rows, and low stock — plus English/Hinglish/Hindi “explain this to me” guides across every module.',
      hinglish: 'Roz subah 08:00 IST briefing: overdue receivables, bills due, MSME deadlines, e-way expiry, unreconciled bank rows aur low stock.',
      hi: 'रोज़ सुबह 08:00 IST ब्रीफिंग: बकाया राशि, देय बिल, MSME सीमा, ई-वे समाप्ति, असंगत बैंक पंक्तियाँ और कम स्टॉक।',
    },
    whyKarm: {
      'en-GB': 'Gives Owner, Mother, and Staff one calm morning summary in plain English, Hinglish, or Hindi.',
      hinglish: 'Aap, Mummy aur Staff sabke liye ek simple morning summary.',
      hi: 'आपके, माताजी और स्टाफ़ के लिए एक सरल दैनिक सारांश।',
    },
    rules: {
      'en-GB': 'AI may read, explain, flag, suggest, and draft only. It never calculates money, posts entries, or sends messages silently.',
      hinglish: 'AI sirf padh, samjha, suggest aur draft kar sakta hai — kabhi khud math ya post nahi karta.',
      hi: 'AI केवल पढ़, समझा, सुझाव दे और ड्राफ़्ट बना सकता है — स्वयं गणना या पोस्ट नहीं करता।',
    },
    tests: {
      'en-GB': 'Open the 08:00 IST Briefing tab, switch EN → Hinglish → Hindi, and confirm all 6 sections load with source labels.',
      hinglish: '08:00 IST Briefing kholein aur EN → Hinglish → Hindi switch karke verify karein.',
      hi: 'ब्रीफिंग टैब खोलें और तीनों भाषाओं में सभी 6 खंड सत्यापित करें।',
    },
    zohoApiNote: 'Aggregates live Zoho counts when connected, and workspace parity counts in practice mode.',
  },
  {
    key: 'm5_multicurrency',
    number: 5,
    wave: 'later',
    shortTitle: { 'en-GB': 'Multi-Currency', hinglish: 'Multi-Currency', hi: 'बहु-मुद्रा' },
    title: { 'en-GB': 'Module 5 · Multi-Currency & FX Gain/Loss Model', hinglish: 'Module 5 · Multi-Currency & FX Model', hi: 'मॉड्यूल 5 · बहु-मुद्रा और FX लाभ/हानि' },
    status: 'plan_gated',
    planBadge: { 'en-GB': 'Low priority · Schema Ready', hinglish: 'Low priority · Ready', hi: 'कम प्राथमिकता · तैयार' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Per-customer/vendor currency codes, exchange rate table with INR base column, and realised/unrealised FX gain/loss placeholders.',
      hinglish: 'Foreign currency codes, exchange rate entries (INR base ke saath) aur realised/unrealised gain/loss slots.',
      hi: 'ग्राहक/वेंडर मुद्रा कोड, विनिमय दर तालिका (INR आधार सहित) और FX लाभ/हानि स्लॉट।',
    },
    whyKarm: {
      'en-GB': 'Low priority today while Karm transacts in INR, but ready if imported machinery or overseas spares arrive later.',
      hinglish: 'Abhi INR mein kaam hai, par future imports ke liye data model tayyar hai.',
      hi: 'वर्तमान में INR में लेन-देन है, भविष्य के आयात के लिए मॉडल तैयार है।',
    },
    rules: {
      'en-GB': 'INR remains the base reporting currency. Exchange rates require explicit manual entry or Zoho sync.',
      hinglish: 'Base currency hamesha INR rahegi.',
      hi: 'आधार मुद्रा सदैव INR रहेगी।',
    },
    tests: {
      'en-GB': 'Add a USD/EUR exchange rate entry and confirm INR base column stays verbatim.',
      hinglish: 'USD/EUR rate add karke base column check karein.',
      hi: 'USD/EUR दर जोड़कर INR आधार कॉलम जाँचें।',
    },
    zohoApiNote: 'Multi-currency is typically Standard/Professional+ in Zoho Books India (plan_gated).',
  },
  {
    key: 'm8_assets',
    number: 8,
    wave: 'later',
    shortTitle: { 'en-GB': 'Assets & Budgets', hinglish: 'Assets & Budgets', hi: 'संपत्ति और बजट' },
    title: { 'en-GB': 'Module 8 · Fixed Assets, Budgets, Forecasting & Rev Rec', hinglish: 'Module 8 · Fixed Assets, Budgets & Forecast', hi: 'मॉड्यूल 8 · स्थिर संपत्ति, बजट और पूर्वानुमान' },
    status: 'plan_gated',
    planBadge: { 'en-GB': 'Plan-gated (Zoho Elite / Local)', hinglish: 'Plan-gated (Elite / Local)', hi: 'प्लान-सीमित (Elite / लोकल)' },
    verification: 'uncertain_live',
    whatItIs: {
      'en-GB': 'Fixed asset register (tippers, crushers, plant) with depreciation method metadata, period budgets vs actuals slots, cash-flow forecast notes, and revenue recognition policy status.',
      hinglish: 'Fixed assets (tippers, crusher), budgets vs actuals, cash-flow forecast aur revenue recognition status.',
      hi: 'स्थिर संपत्ति रजिस्टर (टिपर, क्रशर), बजट बनाम वास्तविक, नकदी पूर्वानुमान और राजस्व मान्यता।',
    },
    whyKarm: {
      'en-GB': 'Tracks heavy machinery depreciation and annual quarry budgets cleanly without breaking on Zoho Free.',
      hinglish: 'Heavy machinery depreciation aur budgets Zoho Free par bhi cleanly track hote hain.',
      hi: 'भारी मशीनरी मूल्यह्रास और बजट बिना किसी त्रुटि के ट्रैक होते हैं।',
    },
    rules: {
      'en-GB': 'Clearly marked as plan-dependent in Zoho Books India. No broken screens — honest status cards.',
      hinglish: 'Plan-dependent items clearly mark hain — koi broken screen nahi.',
      hi: 'प्लान-आधारित सुविधाएँ स्पष्ट रूप से चिह्नित हैं।',
    },
    tests: {
      'en-GB': 'Register a plant asset (e.g. Tipper MP04...) and a quarterly budget row, verify plan badge displays.',
      hinglish: 'Plant asset aur budget row add karke plan badge check karein.',
      hi: 'संपत्ति और बजट पंक्ति जोड़कर प्लान बैज जाँचें।',
    },
    zohoApiNote: 'Fixed assets, budgets & rev-rec are higher-tier Zoho Books features; local workspace register active.',
  },
  {
    key: 'm18_integrations',
    number: 18,
    wave: 'later',
    shortTitle: { 'en-GB': 'Integrations', hinglish: 'Integrations', hi: 'एकीकरण (Integrations)' },
    title: { 'en-GB': 'Module 18 · Full Zoho Suite Integration Map', hinglish: 'Module 18 · Zoho Suite Integration Map', hi: 'मॉड्यूल 18 · Zoho सूट एकीकरण मानचित्र' },
    status: 'built',
    planBadge: { 'en-GB': 'All 8 Zoho Apps Mapped', hinglish: 'All 8 Apps Mapped', hi: 'सभी 8 ऐप्स मैप किए गए' },
    verification: 'verified_practice',
    whatItIs: {
      'en-GB': 'Maps CRM, Inventory, Projects, Expense, Analytics, Mail, Sign, and E-commerce connectors to exact screens inside ṚTA by KARM, showing whether each is needed Now, Later, or Optional.',
      hinglish: 'CRM, Inventory, Projects, Expense, Analytics, Mail, Sign aur E-commerce ko exact app screens ke saath map karta hai.',
      hi: 'CRM, इन्वेंटरी, प्रोजेक्ट्स, खर्च, एनालिटिक्स, मेल, साइन और ई-कॉमर्स को ऐप स्क्रीन से जोड़ता है।',
    },
    whyKarm: {
      'en-GB': 'Stops unnecessary subscription spend by showing clearly what you need now vs later.',
      hinglish: 'Faltu subscriptions se bachata hai — clearly dikhata hai kya abhi chahiye aur kya baad mein.',
      hi: 'यह दिखाकर अनावश्यक खर्च रोकता है कि अभी कौन-से ऐप आवश्यक हैं।',
    },
    rules: {
      'en-GB': 'OAuth credentials stay server-side only; Google Workspace is already connected separately.',
      hinglish: 'OAuth credentials sirf server par rehte hain.',
      hi: 'OAuth क्रेडेंशियल केवल सर्वर पर सुरक्षित रहते हैं।',
    },
    tests: {
      'en-GB': 'Inspect all 8 Zoho app cards, filter/toggle priority status, and verify mapped route links work.',
      hinglish: 'Saare 8 Zoho app cards check karein aur route links test karein.',
      hi: 'सभी 8 Zoho ऐप कार्ड और रूट लिंक जाँचें।',
    },
    zohoApiNote: 'Zoho Books Free + Google Workspace active today; remaining suite apps tagged honestly.',
  },
];

export const ROLE_GUIDES: Array<{
  audience: string;
  title: TriText;
  steps: TriText[];
}> = [
  {
    audience: 'owner',
    title: {
      'en-GB': 'Owner (Full Control)',
      hinglish: 'Owner (Poora Control)',
      hi: 'मालिक (पूर्ण नियंत्रण)',
    },
    steps: [
      {
        'en-GB': 'Start at 08:00 IST Briefing in Books Hub to see overdue invoices, bills due this week, MSME 45-day alerts, and expiring e-way bills.',
        hinglish: 'Subah 08:00 IST Briefing kholein — overdue bills, MSME deadlines aur expiring e-way bills ek jagah dikhenge.',
        hi: 'सुबह 08:00 IST ब्रीफिंग खोलकर बकाया इनवॉइस, देय बिल, MSME सीमा और ई-वे बिल देखें।',
      },
      {
        'en-GB': 'Open Settings → Secrets Management (or Data & sync) to connect live Zoho Books keys inside the modal.',
        hinglish: 'Settings → Secrets Management se Zoho Books keys modal mein connect karein.',
        hi: 'सेटिंग्स → सीक्रेट्स मैनेजमेंट में जाकर Zoho Books कुंजियाँ जोड़ें।',
      },
      {
        'en-GB': 'Review “What will change” before approving any write, bulk write-off, lock date, or bank unlock.',
        hinglish: 'Har write, bulk write-off ya lock date se pehle “What will change” summary approve karein.',
        hi: 'किसी भी बदलाव या राइट-ऑफ़ से पहले सारांश पढ़कर स्वीकृति दें।',
      },
    ],
  },
  {
    audience: 'mother',
    title: {
      'en-GB': 'Mother / Family Co-Owner (Simple View)',
      hinglish: 'Mummy / Family Co-Owner (Aasan View)',
      hi: 'माताजी / सह-स्वामी (सरल दृश्य)',
    },
    steps: [
      {
        'en-GB': 'Use the EN | Hing | हि switcher in the top header to read every module in Hinglish or Hindi.',
        hinglish: 'Upar header mein EN | Hing | हि button dabakar apni pasand ki bhasha chunein.',
        hi: 'ऊपर हेडर में EN | Hing | हि बटन से हिन्दी या हिंग्लिश भाषा चुनें।',
      },
      {
        'en-GB': 'Tap “Explain this to me” inside any module to understand what it means for Karm Enterprises in plain words.',
        hinglish: 'Kisi bhi module mein “Ise samjhao” dabakar simple language mein matlab samjhein.',
        hi: 'किसी भी मॉड्यूल में “इसे सरल भाषा में समझाएँ” दबाकर उसका उपयोग जानें।',
      },
      {
        'en-GB': 'Check red (urgent) and amber (due soon) chips first — green/cyan means safe and settled.',
        hinglish: 'Pehle laal (urgent) aur peele/amber (due soon) chips dekhein — hara/cyan matlab sab sahi hai.',
        hi: 'पहले लाल (तत्काल) और एम्बर (शीघ्र देय) संकेत देखें — हरा/सियान सुरक्षित है।',
      },
    ],
  },
  {
    audience: 'staff',
    title: {
      'en-GB': 'Site Staff & Dispatch Team',
      hinglish: 'Site Staff & Dispatch Team',
      hi: 'साइट स्टाफ़ और डिस्पैच टीम',
    },
    steps: [
      {
        'en-GB': 'Use Delivery Challans, e-Way Bills, Material Requests, and Site Visits — bank balances remain hidden for your role.',
        hinglish: 'Delivery Challans, e-Way Bills, Material Requests aur Site Visits use karein — bank balances hidden rahenge.',
        hi: 'डिलीवरी चालान, ई-वे बिल, सामग्री अनुरोध और साइट विज़िट का उपयोग करें — बैंक शेष छिपे रहेंगे।',
      },
      {
        'en-GB': 'If internet drops at the quarry, drafts queue safely offline and show in the top sync badge until back online.',
        hinglish: 'Quarry par net jaane par draft offline queue mein safe rehta hai aur upar sync badge par dikhta hai.',
        hi: 'इंटरनेट बंद होने पर ड्राफ़्ट ऑफ़लाइन कतार में सुरक्षित रहता है और सिंक बैज पर दिखता है।',
      },
      {
        'en-GB': 'Never change GST rates or posted invoices directly — flag an alert for the Owner or Accountant.',
        hinglish: 'GST rates ya posted invoice khud change na karein — Owner/Accountant ko flag karein.',
        hi: 'GST दरें या पोस्ट किए गए बिल न बदलें — मालिक या अकाउंटेंट को सूचित करें।',
      },
    ],
  },
];
