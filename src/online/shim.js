// Runs before the game (boot.js). The online test keeps its hands off the real save: settings are read from it (volume, graphics,
// controls), everything written stays in memory, and no play stats are sent.
export const ROBOT = location.hash.startsWith('#robot'); // the pretend second computer, in a small frame of the same page (online.js)
const mem = new Map([['sloppy.visited', '1']]), S = Storage.prototype, read = S.getItem;
S.setItem = function (k, v) { mem.set(String(k), String(v)); };
S.removeItem = function (k) { mem.set(String(k), null); };
S.getItem = function (k) {
  k = String(k); let v = mem.has(k) ? mem.get(k) : read.call(this, k);
  if (k !== 'fryhard.settings') return v;
  let s = {}; try { s = JSON.parse(v) || {}; } catch (e) { /* nothing saved yet */ }
  return JSON.stringify({ ...s, stats: false, tips: false, ...(ROBOT ? { gfx: 'low', music: 0, sfx: 0, rumble: 0, cab: false } : {}) });
};
