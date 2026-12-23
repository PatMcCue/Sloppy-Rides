// Packs dist/ (run `npx vite build` first) into desktop apps: node pack.mjs [win32-x64 linux-x64 darwin-arm64 ...] → out/
import { packager } from '@electron/packager';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
const here = path.dirname(fileURLToPath(import.meta.url)), web = path.join(here, 'web');
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['win32-x64', 'linux-x64', 'darwin-arm64'];
fs.rmSync(web, { recursive: true, force: true });
fs.cpSync(path.join(here, '..', 'dist'), web, { recursive: true });
for (const t of targets) {
  const i = t.indexOf('-');
  await packager({ dir: here, out: path.join(here, 'out'), overwrite: true, platform: t.slice(0, i), arch: t.slice(i + 1), name: 'Sloppy Rides', appBundleId: 'com.patmccue.sloppyrides',
    executableName: 'sloppy-rides', extraResource: [web], ignore: [/^\/(out|web|node_modules|pack\.mjs)/], prune: false });
}
fs.rmSync(web, { recursive: true, force: true });
