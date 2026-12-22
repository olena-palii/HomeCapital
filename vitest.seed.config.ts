import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: 'seed',
    environment: 'node',
    include: ['tests/seed/**/*.test.ts'],
    testTimeout: 20_000,
  },
});
