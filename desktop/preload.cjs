// Runs before the game. The game saves to localStorage; this keeps the same saves in a file next to it (main.cjs).
const { ipcRenderer } = require('electron');
const MINE = /^(sloppy|fryhard)\./, SKIP = new Set(['sloppy.stats.id', 'sloppy.crumb']); // these two belong to one computer, not to a save
const take = () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (MINE.test(k) && !SKIP.has(k)) o[k] = localStorage.getItem(k); } return o; };

const disk = ipcRenderer.sendSync('save:read');
if (disk?.keys) { // the file wins: Steam may have just brought a newer one from another computer
  for (const k of Object.keys(take())) if (!(k in disk.keys)) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(disk.keys)) if (MINE.test(k) && !SKIP.has(k)) localStorage.setItem(k, v);
}
let last = JSON.stringify(take()), wrote = !!disk;
function write() {
  const keys = take(), s = JSON.stringify(keys);
  if (s === last && wrote) return;
  if (s === '{}') return;
  last = s; wrote = true; ipcRenderer.sendSync('save:write', { v: 1, at: new Date().toISOString(), keys });
}
setInterval(write, 3000);
addEventListener('pagehide', write);
