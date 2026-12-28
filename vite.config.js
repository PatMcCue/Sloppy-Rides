import { defineConfig } from 'vite';
import { langBook } from './scripts/langbook.mjs';
// `vite build --mode crazygames` (npm run build:crazygames) is the CrazyGames upload: it boots through
// src/boot-crazygames.js, which loads their SDK and pulls the cloud save before the game starts, and builds to
// dist-crazygames/. Every other build never loads the SDK.
export default defineConfig(({ mode }) => {
  const cg = mode === 'crazygames', y8 = mode === 'y8'; // y8: npm run build:y8, see src/y8.js
  return {
    base: './',
    define: { __BUILD__: JSON.stringify(new Date().toISOString()) }, // shown on the Controls screen, so a downloaded copy can be told apart
    // the CrazyGames page boots through a small entry that waits for their SDK: fetch the game itself meanwhile
    plugins: [langBook(), ...(cg ? [{ name: 'crazygames-preload', transformIndexHtml: { order: 'post', handler: (html, ctx) => {
      const app = Object.values(ctx.bundle || {}).find(c => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/app.js'));
      return app && ctx.filename.endsWith('index.html') ? [app.fileName, ...app.imports].filter(f => !html.includes(f)).map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: './' + f }, injectTo: 'head' })) : html;
    } } }, { name: 'crazygames-entry', transformIndexHtml: { order: 'pre', handler: (html, ctx) => ctx.filename.endsWith('index.html') && !/testlot|arena/.test(ctx.filename) ? html.replace('/src/app.js', '/src/boot-crazygames.js') : html } }] : [])],
    build: { outDir: cg ? 'dist-crazygames' : y8 ? 'dist-y8' : 'dist', chunkSizeWarningLimit: 2000, rollupOptions: { input: y8 ? { main: 'index.html' } : { main: 'index.html', testlot: 'testlot.html' } } },
  };
});
