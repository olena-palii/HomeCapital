import { defineConfig } from 'vitest/config';

const FILES_AT_ONCE_WITHOUT_SLOWING_ONE_ANOTHER = 4;

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    name: 'performance',
    environment: 'node',
    include: ['tests/performance/**/*.test.ts'],
    testTimeout: 30_000,
    maxWorkers: FILES_AT_ONCE_WITHOUT_SLOWING_ONE_ANOTHER,
    reporters: ['verbose'],
  },
});
