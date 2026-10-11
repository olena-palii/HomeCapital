import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: {
    alias: {
      '@db': path.join(import.meta.dirname, 'electron/db'),
      '@services': path.join(import.meta.dirname, 'electron/services'),
    },
  },
  test: {
    name: 'unit',
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
