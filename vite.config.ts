import { build, defineConfig } from 'vite';
import type { Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import electron from 'vite-plugin-electron/simple';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const WORKTREE_RUN_DATA_AND_LOGS = ['**/.dev-data/**', '**/.dev-logs/**'];

const { version } = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'package.json'), 'utf8')) as {
  version: string;
};

const MCP_PROXY = 'mcp-proxy.mjs';

const mcpProxyBesideMain = (): Plugin => ({
  name: 'mcp-proxy',
  async closeBundle() {
    await build({
      configFile: false,
      logLevel: 'warn',
      resolve: { tsconfigPaths: true },
      define: { __HOME_CAPITAL_VERSION__: JSON.stringify(version) },
      ssr: { noExternal: true },
      build: {
        ssr: path.join(import.meta.dirname, 'electron/mcp/proxy-main.ts'),
        outDir: path.join(import.meta.dirname, 'dist-electron'),
        emptyOutDir: false,
        rolldownOptions: { output: { entryFileNames: MCP_PROXY } },
      },
    });
  },
});

export default defineConfig({
  server: { watch: { ignored: WORKTREE_RUN_DATA_AND_LOGS } },
  plugins: [
    react(),
    tailwindcss(),
    electron({
      main: {
        entry: 'electron/main.ts',
        vite: {
          plugins: [mcpProxyBesideMain()],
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
