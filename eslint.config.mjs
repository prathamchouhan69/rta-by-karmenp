import tsParser from '@typescript-eslint/parser';
import tsPlugin from '@typescript-eslint/eslint-plugin';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  firebaseRulesPlugin.configs['flat/recommended'],
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.tscache/**',
      '.gmp_cache/**',
      '*.config.*',
      '*.md',
      'tests/fixtures/**',
      'apps/mobile/src/**/*.test.ts',
      'apps/web/src/components/charts/**',
      'apps/web/src/components/dashboard/**',
      'apps/web/src/components/layout/**',
      'apps/web/src/components/nature/**',
      'apps/web/src/components/navigation/**',
      'apps/web/src/components/operations/**',
      'apps/web/src/components/screens/**',
      'apps/web/src/components/common/ConnectedIntelligenceNode.tsx',
      'apps/web/src/components/common/DepthCarousel.tsx',
      'apps/web/src/components/common/GlassFolderCard.tsx',
      'apps/web/src/components/common/LivesInZohoBooksTile.tsx',
      'apps/web/src/components/common/LogoParticle.tsx',
      'apps/web/src/components/common/PerspectiveCarousel.tsx',
      'apps/web/src/components/common/RearrangeableMetricCard.tsx',
      'apps/web/src/components/common/ReferenceVideoPlayer.tsx',
      'apps/web/src/components/common/SeverityDonut.tsx',
      'apps/web/src/components/common/TardigradeOfflineBanner.tsx',
    ],
  },
  {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      parser: tsParser,
      parserOptions: {
        project: ['./tsconfig.json', './apps/*/tsconfig.json'],
        ecmaFeatures: { jsx: true },
      },
      globals: {
        browser: true,
        es2022: true,
        node: true,
      },
    },
    settings: {
      react: { version: '18' },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-debugger': 'warn',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        browser: true,
        es2022: true,
        node: true,
      },
    },
    settings: {
      react: { version: '18' },
    },
    plugins: {
      react: reactPlugin,
      'react-hooks': reactHooksPlugin,
    },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
      'react-hooks/exhaustive-deps': 'warn',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-debugger': 'warn',
    },
  },
  {
    files: [
      'scripts/**/*.mjs',
      'reports/**/*.mjs',
      'tests/**/*.mjs',
      'tools/**/*.mjs',
      'apps/flux/scripts/**/*.js',
      'apps/proxy/src/migrations/runner.mjs',
    ],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['**/*.test.ts', '**/*.test.tsx', '**/*.spec.ts', '**/*.spec.tsx'],
    languageOptions: {
      globals: {
        jest: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: [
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
    ],
    plugins: {
      'karm-money': {
        rules: {
          'no-local-money-math': {
            meta: {
              type: 'problem',
              docs: { description: 'Disallow local money arithmetic and Intl.NumberFormat on monetary operands.' },
              schema: [],
            },
            create(context) {
              const moneyRegex = /^(?:amount|total|subTotal|sub_total|tax|taxTotal|tax_total|taxAmount|tax_amount|balance|price|rate|discount|receivable|receivables|payable|payables|inr|rupee|rupees|paise|money|outstanding|credit|debit|gst|cgst|sgst|igst|netProfit|cashflow|inflow|outflow|revenue|billed|billings|roundOff|round_off|invoiceTotal|billTotal|grandTotal|lineTotal|unitPrice|subtotal)$/i;
              const hasMoneyName = (node) => {
                if (!node) return false;
                if (node.type === 'Identifier') return moneyRegex.test(node.name);
                if (node.type === 'MemberExpression') return hasMoneyName(node.property) || hasMoneyName(node.object);
                return false;
              };
              return {
                NewExpression(node) {
                  if (
                    node.callee?.type === 'MemberExpression' &&
                    node.callee.object?.name === 'Intl' &&
                    node.callee.property?.name === 'NumberFormat'
                  ) {
                    context.report({ node, message: 'Intl.NumberFormat is forbidden for money formatting; use string-only groupDigits/formatZohoMoney.' });
                  }
                },
                CallExpression(node) {
                  const callee = node.callee;
                  if (callee?.type === 'Identifier' && ['parseFloat', 'parseInt', 'Number', 'BigInt'].includes(callee.name)) {
                    if (node.arguments.some((arg) => hasMoneyName(arg))) {
                      context.report({ node, message: `Do not parse money operand with ${callee.name}(); Zoho Books owns all money math.` });
                    }
                  }
                  if (callee?.type === 'MemberExpression') {
                    const prop = callee.property?.name;
                    if (prop === 'toFixed' || prop === 'toPrecision') {
                      if (hasMoneyName(callee.object)) {
                        context.report({ node, message: `Do not call .${prop}() on a money value.` });
                      }
                    }
                    if (prop === 'toLocaleString' && (hasMoneyName(callee.object) || node.arguments?.[0]?.value === 'en-IN')) {
                      context.report({ node, message: 'Do not format money with .toLocaleString(); use string-only formatZohoMoney.' });
                    }
                    if (callee.object?.name === 'Number' && (prop === 'parseFloat' || prop === 'parseInt')) {
                      if (node.arguments.some((arg) => hasMoneyName(arg))) {
                        context.report({ node, message: `Do not parse money operand with Number.${prop}().` });
                      }
                    }
                    if (callee.object?.name === 'Math' && ['round', 'floor', 'ceil', 'trunc'].includes(prop)) {
                      if (node.arguments.some((arg) => hasMoneyName(arg))) {
                        context.report({ node, message: `Do not round money with Math.${prop}().` });
                      }
                    }
                  }
                },
                BinaryExpression(node) {
                  if (['+', '-', '*', '/', '%', '**'].includes(node.operator)) {
                    if (hasMoneyName(node.left) || hasMoneyName(node.right)) {
                      // Allow string concatenation when one side is a string literal
                      if (node.operator === '+' && (typeof node.left?.value === 'string' || typeof node.right?.value === 'string')) return;
                      context.report({ node, message: `Local arithmetic ("${node.operator}") on money operands is forbidden; Zoho Books is the sole calculator.` });
                    }
                  }
                },
              };
            },
          },
        },
      },
    },
    rules: {
      'karm-money/no-local-money-math': 'error',
    },
  },
];