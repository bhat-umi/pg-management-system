import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const firebaseImports = {
  group: ['firebase', 'firebase/*', '@/lib/firebase', '@/lib/firebase/*'],
  message: 'Firebase SDK access belongs in a repository adapter, not in UI or hooks.',
};

const repositoryImports = {
  group: [
    '../repositories/*',
    '../../repositories/*',
    '@/features/*/repositories/*',
    '@/features/*/repositories',
  ],
  message: 'Use a feature hook or service. Do not call a repository from UI or a hook.',
};

const serviceImports = {
  group: ['../services/*', '../../services/*', '@/features/*/services/*', '@/features/*/services'],
  message: 'Pages and components call hooks. Business logic belongs in services.',
};

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      'dist/**',
      'coverage/**',
      'functions/lib/**',
      '**/*.js',
      '**/*.mjs',
      '**/*.cjs',
      '**/*.config.ts',
      'tailwind.config.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    // Feature code cannot reach Firebase directly. Only adapters named
    // firebase*.ts under repositories may import it.
    files: ['src/features/**/*.{ts,tsx}'],
    ignores: ['src/features/**/repositories/firebase*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [firebaseImports] }],
    },
  },
  {
    // Components and pages use hooks only. They cannot call repositories or
    // services directly.
    files: ['src/features/**/components/**/*.{ts,tsx}', 'src/features/**/pages/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [firebaseImports, repositoryImports, serviceImports] },
      ],
    },
  },
  {
    // Hooks may call services, but never repositories or Firebase.
    files: ['src/features/**/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [firebaseImports, repositoryImports] }],
    },
  },
  {
    // The shared module is pure TypeScript used by app and functions.
    files: ['shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-dom',
                'firebase',
                'firebase/*',
                '@/features/*',
                '@/lib/*',
                'node:*',
              ],
              message:
                'shared must stay pure and usable by both the browser app and Cloud Functions.',
            },
          ],
        },
      ],
    },
  },
  {
    // Demo adapters are intentionally synchronous behind the async repository interfaces.
    files: ['src/features/**/repositories/demo*.ts'],
    rules: {
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    files: ['tests/**/*.{ts,tsx}', 'src/**/*.test.{ts,tsx}', 'shared/**/*.test.ts'],
    rules: {
      '@typescript-eslint/unbound-method': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    files: [
      'src/components/ui/**/*.tsx',
      'src/**/index.ts',
      'src/app/router.tsx',
      'src/**/*.test.{ts,tsx}',
    ],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  prettier,
);
