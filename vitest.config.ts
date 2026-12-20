import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';

const AFTER_EVERY_OTHER_TEST = 1;
const MORE_WORKERS_ARE_NOT_FASTER = 2;
const PREBUNDLED_SO_FIRST_IMPORT_DOES_NOT_RELOAD_THE_PAGE = [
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
];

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
        test: {
          name: 'release-flow',
          environment: 'node',
          include: ['tests/unit/release-flow/**/*.test.ts'],
          sequence: { groupOrder: AFTER_EVERY_OTHER_TEST },
          maxWorkers: MORE_WORKERS_ARE_NOT_FASTER,
        },
      },
      {
        extends: true,
        plugins: [react(), tailwindcss()],
        optimizeDeps: {
          include: PREBUNDLED_SO_FIRST_IMPORT_DOES_NOT_RELOAD_THE_PAGE,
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
