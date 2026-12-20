import { defineConfig } from 'vite';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const WORKTREE_RUN_DATA_AND_LOGS = ['**/.dev-data/**', '**/.dev-logs/**'];

export default defineConfig({
  server: { watch: { ignored: WORKTREE_RUN_DATA_AND_LOGS } },
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          resolve: { tsconfigPaths: true },
          build: {
            rolldownOptions: {
              external: ['better-sqlite3'],
            },
          },
        },
      },
      preload: {
        input: path.join(import.meta.dirname, 'electron/preload.ts'),
        vite: {
          resolve: { tsconfigPaths: true },
        },
      },
    }),
  ],
});
