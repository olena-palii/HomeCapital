import { defineConfig } from 'vite';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // The data and logs of a development run from a git worktree are not source files.
  server: { watch: { ignored: ['**/.dev-data/**', '**/.dev-logs/**'] } },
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
