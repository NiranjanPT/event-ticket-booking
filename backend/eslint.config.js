import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist/', 'coverage/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      // Express recognises error middleware by its four parameters, so unused ones are prefixed with _.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-console': 'error',
    },
  },
  {
    // Unexpected errors must reach the host's logs; this is the only place that logs them.
    files: ['src/shared/middleware/error-handler.ts'],
    rules: {
      'no-console': ['error', { allow: ['error'] }],
    },
  },
);
