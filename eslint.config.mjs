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
];