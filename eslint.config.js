import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['**/dist/**', '**/build/**', '**/node_modules/**', 'playwright-report/**', 'test-results/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // Variáveis não usadas são erro, exceto as que começam com _ (convenção para "ignorado de propósito").
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Proíbe `any` explícito: use `unknown` e valide (ex.: com zod).
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['backend/**/*.ts', 'evals/**/*.ts', 'e2e/**/*.ts', 'scripts/**/*.mjs', '*.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['frontend/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
  {
    // A chave da API nunca pode aparecer no frontend: bloqueia acesso a variáveis com "KEY" ou "SECRET".
    files: ['frontend/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name=/(KEY|SECRET|TOKEN)/]",
          message: 'Segredos não podem ser lidos no frontend. Chame o backend.',
        },
      ],
    },
  },
);
