import { defineConfig } from 'vite';
// `vite build --mode crazygames` (npm run build:crazygames) is the CrazyGames upload: it boots through
// src/boot-crazygames.js, which loads their SDK and pulls the cloud save before the game starts, and builds to
// dist-crazygames/. Every other build never loads the SDK.
export default defineConfig(({ mode }) => {
  const cg = mode === 'crazygames';
  return {
    base: './',
    define: { __BUILD__: JSON.stringify(new Date().toISOString()) }, // shown on the Controls screen, so a downloaded copy can be told apart
    plugins: cg ? [{ name: 'crazygames-entry', transformIndexHtml: { order: 'pre', handler: (html, ctx) => ctx.filename.endsWith('index.html') && !/testlot|pad|arena/.test(ctx.filename) ? html.replace('/src/app.js', '/src/boot-crazygames.js') : html } }] : [],
    build: { outDir: cg ? 'dist-crazygames' : 'dist', chunkSizeWarningLimit: 2000, rollupOptions: { input: { main: 'index.html', testlot: 'testlot.html', pad: 'pad.html' } } },
  };
});
