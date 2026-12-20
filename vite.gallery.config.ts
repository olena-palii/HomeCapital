import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const WORKTREE_RUN_DATA_AND_LOGS = ['**/.dev-data/**', '**/.dev-logs/**'];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { open: '/gallery.html', watch: { ignored: WORKTREE_RUN_DATA_AND_LOGS } },
});
