import { defineConfig } from 'vitest/config';
import path from 'node:path';

/** Seed tests load the real seed files (seconds per test), so they run separately: `npm run test:seed`. */
export default defineConfig({
  resolve: {
    alias: {
      '@db': path.join(import.meta.dirname, 'electron/db'),
      '@services': path.join(import.meta.dirname, 'electron/services'),
    },
  },
  test: {
    name: 'seed',
    environment: 'node',
    include: ['tests/seed/**/*.test.ts'],
  },
});
