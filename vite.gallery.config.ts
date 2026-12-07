import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The component gallery (`npm run gallery`): the renderer's styles in a plain browser, without Electron.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The data and logs of a development run from a git worktree are not source files.
  server: { open: '/gallery.html', watch: { ignored: ['**/.dev-data/**', '**/.dev-logs/**'] } },
});
