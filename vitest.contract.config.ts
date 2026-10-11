import { defineConfig } from 'vitest/config';
import path from 'node:path';

/** Contract tests call real third-party APIs, so they run separately: `npm run test:contract`. */
export default defineConfig({
  resolve: {
    alias: {
      '@db': path.join(import.meta.dirname, 'electron/db'),
      '@services': path.join(import.meta.dirname, 'electron/services'),
    },
  },
  test: {
    name: 'contract',
    environment: 'node',
    include: ['tests/contract/**/*.test.ts'],
  },
});
