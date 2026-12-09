#!/usr/bin/env node
/**
 * Zero Local Money Math Scanner (Decision 2 — Money Law)
 *
 * Enforces that accounting and UI code NEVER performs local arithmetic or
 * locale float formatting on monetary values. Zoho Books is the sole calculator.
 *
 * Allow-listed modules ONLY:
 *  - packages/shared/src/groupDigits.ts (pure string-slicing Indian digit grouping)
 *  - apps/web/src/components/charts/displayGeometry.ts (chart pixel/coordinate geometry ONLY; must never return strings)
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';

export const ALLOWLIST_PATHS = new Set([
  'packages/shared/src/groupDigits.ts',
  'apps/web/src/components/charts/displayGeometry.ts',
]);

const MONEY_NAME =
  '(?:amount|total|subTotal|sub_total|tax|taxTotal|tax_total|taxAmount|tax_amount|balance|price|rate|discount|receivable|receivables|payable|payables|inr|rupee|rupees|paise|money|outstanding|credit|debit|gst|cgst|sgst|igst|netProfit|cashflow|inflow|outflow|revenue|billed|billings|paid|unpaid|roundOff|round_off|invoiceTotal|billTotal|grandTotal|lineTotal|unitPrice|subtotal)';

const RULES = [
  {
    id: 'no-intl-numberformat',
    message: 'Intl.NumberFormat is forbidden for money formatting; use string-only groupDigits/formatZohoMoney.',
    regex: /\bnew\s+Intl\.NumberFormat\b|\bIntl\.NumberFormat\s*\(/,
  },
  {
    id: 'no-money-tolocalestring',
    message: '.toLocaleString() on money/currency is forbidden; use string-only formatZohoMoney.',
    regex: new RegExp(`(?:${MONEY_NAME}|['"]en-IN['"]|currency\\s*:\\s*['"]INR['"])[^\\n]*\\.toLocaleString\\s*\\(|\\.toLocaleString\\s*\\(\\s*['"]en-IN['"]`, 'i'),
  },
  {
    id: 'no-money-parse',
    message: 'parseFloat/parseInt/Number()/BigInt() on a money operand is forbidden.',
    regex: new RegExp(`\\b(?:Number\\.parseFloat|parseFloat|Number\\.parseInt|parseInt|Number|BigInt)\\s*\\([^)]*\\b${MONEY_NAME}\\b`, 'i'),
  },
  {
    id: 'no-money-unary-plus',
    message: 'Unary + coercion on a money operand is forbidden.',
    regex: new RegExp(`(?:=|\\(|,|return|:)\\s*\\+\\s*(?:[a-zA-Z_$][\\w$]*\\.)*${MONEY_NAME}\\b`, 'i'),
  },
  {
    id: 'no-money-tofixed',
    message: '.toFixed() or .toPrecision() on a money operand is forbidden.',
    regex: new RegExp(`\\b${MONEY_NAME}\\b[^;\\n]*\\.(?:toFixed|toPrecision)\\s*\\(`, 'i'),
  },
  {
    id: 'no-money-math-round',
    message: 'Math.round/floor/ceil/trunc on a money operand is forbidden.',
    regex: new RegExp(`\\bMath\\.(?:round|floor|ceil|trunc)\\s*\\([^)]*\\b${MONEY_NAME}\\b`, 'i'),
  },
  {
    id: 'no-money-arithmetic',
    message: 'Arithmetic operator (+ - * / % **) on a money operand is forbidden.',
    regex: new RegExp(
      `(?:\\b[a-zA-Z_$][\\w$]*\\.)?\\b${MONEY_NAME}\\b\\s*(?:\\*\\*|[+\\-*/%]=|\\s[+\\-*/%]\\s)\\s*(?:\\d|\\(|[a-zA-Z_$])`,
      'i',
    ),
  },
  {
    id: 'no-money-reduce',
    message: '.reduce() summing or accumulating money fields is forbidden.',
    regex: new RegExp(`\\.reduce\\s*\\([^;\\n]*=>[^;\\n]*\\b${MONEY_NAME}\\b`, 'i'),
  },
];

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');
}

export function scanSource(source, relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized === 'packages/shared/src/groupDigits.ts') {
    // Verify groupDigits itself stays strictly string-only
    const clean = stripComments(source);
    const forbidden = /\b(?:parseFloat|parseInt|Number\s*\(|BigInt\s*\(|Intl\.NumberFormat|\.toFixed\s*\(|\.toPrecision\s*\(|Math\.(?:round|floor|ceil|trunc))\b/;
    if (forbidden.test(clean)) {
      return [{
        file: normalized,
        line: 1,
        rule: 'allowlist-groupDigits-purity',
        message: 'groupDigits.ts must remain 100% string-slicing only (no Number/parseFloat/Intl/toFixed/Math).',
      }];
    }
    return [];
  }

  if (normalized === 'apps/web/src/components/charts/displayGeometry.ts') {
    // Verify displayGeometry.ts never returns strings or formats currency
    const clean = stripComments(source);
    const forbidden = /\b(?:Intl\.NumberFormat|\.toLocaleString\s*\(|\.toFixed\s*\(|₹|INR)\b|:\s*string\b/;
    if (forbidden.test(clean)) {
      return [{
        file: normalized,
        line: 1,
        rule: 'allowlist-displayGeometry-no-strings',
        message: 'displayGeometry.ts must return pixel/coordinate numbers only and never format or return strings.',
      }];
    }
    return [];
  }

  const clean = stripComments(source);
  const lines = clean.split('\n');
  const violations = [];

  for (let i = 0; i < lines.length; i += 1) {
    const lineText = lines[i];
    if (!lineText.trim()) continue;
    // Skip pure import/type/interface declarations
    if (/^\s*(?:import|export\s+type|type\s+\w+|interface\s+\w+)/.test(lineText)) continue;
    // Skip pure JSX/template string labels without numeric operators where appropriate
    for (const rule of RULES) {
      if (rule.regex.test(lineText)) {
        violations.push({
          file: normalized,
          line: i + 1,
          rule: rule.id,
          message: rule.message,
          excerpt: lineText.trim().slice(0, 140),
        });
        break;
      }
    }
  }
  return violations;
}

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'build' || entry.startsWith('.')) continue;
    const full = resolve(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      collectFiles(full, out);
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry) && !/\.test\.|\.spec\./.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

export function scanPaths(roots, repoRoot = process.cwd()) {
  const allViolations = [];
  for (const root of roots) {
    const absRoot = resolve(repoRoot, root);
    let st;
    try {
      st = statSync(absRoot);
    } catch {
      continue;
    }
    const files = st.isDirectory() ? collectFiles(absRoot) : [absRoot];
    for (const file of files) {
      const rel = relative(repoRoot, file).replace(/\\/g, '/');
      const src = readFileSync(file, 'utf8');
      allViolations.push(...scanSource(src, rel));
    }
  }
  return allViolations;
}

// Default scan targets: active accounting & money UI modules + shared string formatter
const DEFAULT_TARGETS = [
  'packages/shared/src/groupDigits.ts',
  'apps/web/src/components/charts/displayGeometry.ts',
  'apps/web/src/components/charts/ChartFrame.tsx',
  'apps/web/src/app/format.ts',
  'apps/web/src/app/ui.tsx',
  'apps/web/src/app/screens/Money.tsx',
  'apps/web/src/app/screens/Documents.tsx',
  'apps/web/src/app/screens/Customers.tsx',
  'apps/web/src/app/screens/Vendors.tsx',
  'apps/web/src/app/screens/Charts.tsx',
  'apps/web/src/app/components/documents/ZohoDocumentEditorModal.tsx',
  'apps/web/src/app/components/documents/ZohoPdfViewerModal.tsx',
  'apps/web/src/lib/offline-queue.ts',
  'apps/web/src/lib/workspace-helpers.ts',
];

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const targetFlagIdx = process.argv.indexOf('--target');
  const targets = targetFlagIdx !== -1 && process.argv[targetFlagIdx + 1]
    ? process.argv.slice(targetFlagIdx + 1)
    : DEFAULT_TARGETS;
  const violations = scanPaths(targets, process.cwd());
  if (violations.length > 0) {
    console.error(`Zero-math scan FAILED with ${violations.length} violation(s):`);
    for (const v of violations) {
      console.error(`  ${v.file}:${v.line} [${v.rule}] ${v.message}`);
      if (v.excerpt) console.error(`    > ${v.excerpt}`);
    }
    process.exit(1);
  }
  console.log(`Zero-math scan PASSED (${targets.length} target entries verified, 0 violations).`);
}
