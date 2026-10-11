import { defineConfig } from 'vitest/config';
import path from 'node:path';

/** Performance tests import large files (seconds per test), so they run separately: `npm run test:performance`. */
export default defineConfig({
  resolve: {
    alias: {
      '@db': path.join(import.meta.dirname, 'electron/db'),
      '@services': path.join(import.meta.dirname, 'electron/services'),
    },
  },
  test: {
    name: 'performance',
    environment: 'node',
    include: ['tests/performance/**/*.test.ts'],
    testTimeout: 30_000,
  },
});
