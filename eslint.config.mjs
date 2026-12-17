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
    files: ['apps/*/src/**/*.{ts,tsx}', 'apps/*/tests/**/*.ts', 'apps/web/vite.config.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    files: ['apps/*/src/**/*.{ts,tsx}', 'apps/*/tests/**/*.ts'],
    rules: {
      // SEC-8: values belong in query parameters, never in the SQL string. The
      // selector catches any template literal with a ${...} in it passed to a
      // .query() call, which is how injectable SQL gets built.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.property.name='query'] > TemplateLiteral.arguments[expressions.length>0]",
          message:
            'SQL must be parameterized (SEC-8): pass values as $1, $2 parameters, not inside a template literal.',
        },
      ],
    },
  },

  {
    files: ['apps/*/tests/**/*.ts'],
    rules: {
      // node:test's test() returns a promise the runner awaits itself, so a
      // bare call is correct here and not a forgotten await.
      '@typescript-eslint/no-floating-promises': [
        'error',
        { allowForKnownSafeCalls: [{ from: 'package', name: 'test', package: 'node:test' }] },
      ],
    },
  },

  // Build scripts and this config are plain JavaScript and belong to no
  // tsconfig. They run in Node, so console is defined.
  {
    files: ['**/*.mjs'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: { console: 'readonly' } },
  },
);
