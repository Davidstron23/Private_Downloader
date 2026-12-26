import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  // Carpetas de herramientas locales: David puede tener dentro copias enteras del repo.
  // La caché de `pnpm lint` es por fichero: con reglas que miren tipos dejaría de ser fiable.
  { ignores: ['**/dist/', 'downloads/', '.claude/', '.impeccable/', 'desktop/tools/'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['backend/**/*.ts', 'desktop/**/*.{ts,mjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['frontend/**/*.{ts,tsx,js}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: reactHooks.configs.recommended.rules,
  },
);
