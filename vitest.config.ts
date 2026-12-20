import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          exclude: ['tests/unit/release-flow/**', 'tests/unit/demo/**'],
          globalSetup: ['tests/unit/global-setup.ts'],
          setupFiles: ['tests/unit/setup.ts'],
        },
      },
      {
        extends: true,
        // Unit tests that generate the demo, seconds each: a project of their own, so the Quality gate runs them in a job
        // of their own instead of in one of the shards of unit.
        test: {
          name: 'demo',
          environment: 'node',
          include: ['tests/unit/demo/**/*.test.ts'],
          globalSetup: ['tests/unit/global-setup.ts'],
          setupFiles: ['tests/unit/setup.ts'],
        },
      },
      {
        extends: true,
        // They start many git and drizzle-kit processes, so they wait until every other test is done: beside them,
        // tests that wait for a delay time out. More than two workers do not make them faster.
        test: {
          name: 'release-flow',
          environment: 'node',
          include: ['tests/unit/release-flow/**/*.test.ts'],
          sequence: { groupOrder: 1 },
          maxWorkers: 2,
        },
      },
      {
        extends: true,
        plugins: [react(), tailwindcss()],
        // Prebundled up front: optimizing them on first import reloads the test page and loads React twice.
        optimizeDeps: {
          include: [
            'react',
            'react/jsx-dev-runtime',
            'react-dom/client',
            'lucide-react',
            'radix-ui',
            'dayjs',
            'pluralize',
            'papaparse',
            'react-day-picker',
            'recharts',
            'vitest-browser-react',
          ],
        },
        test: {
          name: 'component',
          include: ['tests/component/**/*.test.tsx'],
          setupFiles: ['tests/component/setup.ts'],
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});
