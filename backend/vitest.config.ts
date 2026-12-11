import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // The in-memory replica set takes a while to start on first run (binary download).
    hookTimeout: 60_000,
    testTimeout: 20_000,
    // Integration test files share one database helper, so they run one file at a time.
    fileParallelism: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // server.ts only wires real infrastructure; config/ is read once at boot.
      exclude: ['src/server.ts', 'src/config/**'],
      reporter: ['text', 'html'],
      thresholds: {
        lines: 90,
        statements: 90,
        functions: 90,
        branches: 85,
      },
    },
  },
});
