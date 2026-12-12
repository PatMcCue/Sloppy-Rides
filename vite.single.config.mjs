// One self-contained page (npm run build:single → dist-single/Sloppy Rides.html), for playing from a file in Chrome,
// where WebUSB is allowed (the Claude artifact frame blocks it, which the Switch 2 Pro Controller needs).
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  build: { outDir: 'dist-single/parts', emptyOutDir: true, assetsInlineLimit: 1e9, chunkSizeWarningLimit: 5000, modulePreload: false,
    rollupOptions: { input: 'index.html', output: { inlineDynamicImports: true } } },
});
