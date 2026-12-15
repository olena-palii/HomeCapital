import { defineConfig } from 'vitest/config';

/** Performance tests import large files (seconds per test), so they run separately: `npm run test:performance`. */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: 'performance',
    environment: 'node',
    include: ['tests/performance/**/*.test.ts'],
    testTimeout: 30_000,
    // Four files at a time: all at once, they take the time of one another and a limit of a few hundred ms fails.
    maxWorkers: 4,
    // Print every test with its duration; the default reporter hides tests under total time.
    reporters: ['verbose'],
  },
});
