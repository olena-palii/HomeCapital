import { defineConfig } from 'vitest/config';

/** Seed tests load the real seed files (seconds per test), so they run separately: `npm run test:seed`. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: 'seed',
    environment: 'node',
    include: ['tests/seed/**/*.test.ts'],
  },
});
