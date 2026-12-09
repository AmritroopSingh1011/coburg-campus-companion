import js from '@eslint/js';
import tseslint from 'typescript-eslint';

// One config at the repo root: ESLint searches upward from the directory it
// runs in, so every workspace inherits these rules without its own copy.
export default tseslint.config(
  { ignores: ['apps/*/dist/**'] },

  js.configs.recommended,

  // Type-aware rules, not just syntax ones. These are what catch a forgotten
  // await (no-floating-promises) and values typed as any leaking in from
  // untyped libraries, both of which plain ESLint cannot see.
  tseslint.configs.recommendedTypeChecked,
  {
    files: ['apps/*/src/**/*.ts', 'apps/*/tests/**/*.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  // This config file itself is plain JavaScript and belongs to no tsconfig.
  {
    files: ['**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
  },
);
