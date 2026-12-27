// The online ramming test (npm run build:online → "dist-online/Sloppy Rides - online ramming test.html"): the game's own page, booted
// through src/online/boot.js. One file, opened in Chrome on both computers. The main builds never include src/online.
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(new Date().toISOString()) },
  plugins: [{ name: 'online-entry', transformIndexHtml: { order: 'pre', handler: h => h.replace('/src/app.js', '/src/online/boot.js').replace(/<title>[^<]*/, '<title>Sloppy Rides: online ramming test') } }],
  build: { outDir: 'dist-online/parts', emptyOutDir: true, assetsInlineLimit: 1e9, chunkSizeWarningLimit: 5000, modulePreload: false,
    rollupOptions: { input: 'index.html', output: { inlineDynamicImports: true } } },
});
