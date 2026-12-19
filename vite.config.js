import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) }, // shown on the Controls screen, so a downloaded copy can be told apart
  build: { chunkSizeWarningLimit: 2000, rollupOptions: { input: { main: 'index.html', testlot: 'testlot.html', pad: 'pad.html' } } },
});
