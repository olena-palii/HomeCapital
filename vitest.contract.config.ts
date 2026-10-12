import { defineConfig } from 'vitest/config';

/** Contract tests call real third-party APIs, so they run separately: `npm run test:contract`. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: 'contract',
    environment: 'node',
    include: ['tests/contract/**/*.test.ts'],
  },
});
