import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

/**
 * Layer boundaries (see docs/ARCHITECTURE.md):
 * - Only `src/lib/api` may talk to Tauri.
 * - Components never import the API layer directly; they go through stores and commands.
 */
const tauriImports = {
  group: ['@tauri-apps/*'],
  message: 'Only src/lib/api may import Tauri. Use a store or command instead.',
};
const apiImports = {
  group: ['#lib/api', '#lib/api/*', '**/api/*'],
  message: 'Components must not call the backend. Use a store or command instead.',
};

export default ts.config(
  { ignores: ['build/', '.svelte-kit/', 'target/', 'src-tauri/', 'src/lib/api/bindings/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs.recommended,
  prettier,
  ...svelte.configs.prettier,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        extraFileExtensions: ['.svelte'],
        parser: ts.parser,
      },
    },
  },
  {
    files: ['src/**/*.{ts,svelte}'],
    ignores: ['src/lib/api/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [tauriImports] }] },
  },
  {
    files: ['src/lib/components/**', 'src/routes/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [tauriImports, apiImports] }] },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'svelte/no-at-html-tags': 'error',
      // Large collections are replaced, never mutated, and kept in `$state.raw`, so that
      // a listing of 100 000 entries is not wrapped in per-item reactivity. Maps and Sets
      // used as caches are deliberately not reactive either.
      'svelte/prefer-svelte-reactivity': 'off',
    },
  },
);
