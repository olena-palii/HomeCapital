import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The component gallery (`npm run gallery`): the renderer's styles in a plain browser, without Electron.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { open: '/gallery.html' },
});
