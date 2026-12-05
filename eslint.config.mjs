// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Regla de la sección 7: prohibido usar la paleta por defecto de Tailwind.
 * Detecta clases como `bg-green-600`, `text-slate-900/50`, `bg-white`, `text-black`.
 */
const PALETA_TAILWIND =
  '(^|[\\s:"\'`])-?(bg|text|border|border-[trblxyse]|ring|ring-offset|outline|fill|stroke|from|via|to|decoration|divide|placeholder|accent|caret|shadow|inset-shadow|drop-shadow)-((slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|mauve|olive|mist|taupe)-\\d{2,3}|white|black)(\\/\\d+)?($|[\\s"\'`])';
const mensajePaleta =
  'Usa solo los tokens de Cuadre (bg-surface, text-ink, bg-brand…). La paleta por defecto de Tailwind está prohibida (sección 7).';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/coverage/**',
      '**/node_modules/**',
      'apps/api/src/generated/**',
      'apps/api/prisma/migrations/**',
      // Infraestructura de Railway: la valida `railway config plan`, no el tsconfig de la app.
      '.railway/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
  // Web: React, navegador y prohibición de la paleta por defecto.
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    languageOptions: { globals: globals.browser },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=/${PALETA_TAILWIND}/]`, message: mensajePaleta },
        { selector: `TemplateElement[value.raw=/${PALETA_TAILWIND}/]`, message: mensajePaleta },
      ],
    },
  },
  {
    // El router no es un módulo de componentes: Fast Refresh no aplica.
    files: ['apps/web/src/app/router.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  // API: Node y decoradores de NestJS (clases vacías de módulo son idiomáticas).
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: {
      globals: { ...globals.node, ...globals.jest },
      // Evita que consistent-type-imports convierta en `import type` las clases que Nest inyecta.
      parserOptions: { emitDecoratorMetadata: true, experimentalDecorators: true },
    },
    rules: {
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  prettier,
);
