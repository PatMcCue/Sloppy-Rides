// Progress: points per driver, driver levels, weapon unlocks and the hidden drivers.
// Everything is saved through `store` alone, so a cloud save (e.g. a portal SDK's data module) can replace
// localStorage later: call setStore({ load() -> object|null, save(obj) }) before the menus are built.

import { persist } from './cloudsave.js';

// ---------- the save ----------
const KEY = 'sloppy.progress';
let store = {
  load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
  save(d) { persist(KEY, JSON.stringify(d)); }, // browser, plus the CrazyGames account on that build (cloudsave.js)
};
const blank = () => ({ v: 1, played: 0, wins: 0, wrecks: 0, pts: {}, seen: { drivers: [], weapons: {}, lots: [] } });
let P = blank();
export function loadProgress(seed) {
  const d = store.load();
  P = d && d.v === 1 ? { ...blank(), ...d, seen: { drivers: [], weapons: {}, lots: [], ...(d.seen || {}) } } : blank();
  if (!d && seed) { P.played = seed.played || 0; P.wins = seed.wins || 0; markDriversSeen(); store.save(P); } // older saves (tournament champs) skip the early drivers
  return P;
}
export const setStore = s => { store = s; loadProgress(); };
export const saveProgress = () => store.save(P);
export const progress = () => P;
export function resetProgress() { P = blank(); store.save(P); }

// ---------- weapons: two slots, three choices each, per driver ----------
// To Go = anything that leaves the truck; Dine In = what stays on it or gets left behind.
export const SLOTS = [{ id: 'togo', name: 'To Go' }, { id: 'dinein', name: 'Dine In' }];
export const CATEGORY = { fry: 'togo', rocket: 'togo', mortar: 'togo', waffle: 'togo', popper: 'togo', meatball: 'togo', shotgun: 'togo', flame: 'togo', freeze: 'togo', soda: 'togo', melt: 'togo', soup: 'togo',
  press: 'dinein', saw: 'dinein', ram: 'dinein', mine: 'dinein', harpoon: 'dinein' };
// First of each list is what the driver starts with. Every kit has at least one "Big guns only" weapon per slot.
export const KITS = {
  jefe: [['rocket', 'shotgun', 'fry', 'popper'], ['saw', 'mine', 'ram']],
  sprinkles: [['freeze', 'soda', 'mortar', 'waffle'], ['mine', 'harpoon', 'ram']],
  bill: [['flame', 'meatball', 'fry', 'popper'], ['ram', 'mine', 'saw']],
  glaze: [['fry', 'meatball', 'soda', 'waffle'], ['ram', 'saw', 'mine']],
  dill: [['soda', 'shotgun', 'freeze', 'popper'], ['mine', 'harpoon', 'saw']],
  kernel: [['mortar', 'soda', 'fry', 'popper'], ['mine', 'ram', 'harpoon']],
  wurst: [['meatball', 'fry', 'mortar', 'waffle'], ['harpoon', 'ram', 'mine']],
  lobster: [['shotgun', 'freeze', 'rocket', 'waffle'], ['harpoon', 'saw', 'mine']],
  curry: [['flame', 'rocket', 'shotgun', 'waffle'], ['saw', 'mine', 'ram']],
  brunch: [['fry', 'meatball', 'freeze', 'waffle'], ['mine', 'harpoon', 'saw']],
  greekish: [['fry', 'flame', 'meatball', 'waffle'], ['ram', 'saw', 'harpoon']],
  habana: [['shotgun', 'rocket', 'soda', 'popper'], ['ram', 'mine', 'saw']],
  cheddar: [['melt', 'popper', 'waffle', 'soup'], ['press', 'mine', 'ram']],
  inspector: [['freeze', 'soda', 'mortar', 'popper'], ['mine', 'harpoon', 'ram']],
};
export const kitOf = id => KITS[id] || KITS.jefe;
// which driver level opens each kit spot: [slot][choice]
// (the fourth To Go, Waffle Discs, Jalapeño Poppers or Soup of the Day, is open from the start while Pat tries them out)
const OPENS_AT = [[1, 2, 4, 1], [1, 3, 5]];

// ---------- driver levels ----------
// Quick early levels (one or two matches each), then a steady climb that never ends.
const NEED = [0, 0, 300, 800, 1500, 2400, 3500];
export const ptsForLevel = lv => lv < NEED.length ? NEED[lv] : NEED[NEED.length - 1] + (lv - NEED.length + 1) * 1000;
export const levelOf = pts => { let lv = 1; while (pts >= ptsForLevel(lv + 1)) lv++; return lv; };
export const TITLES = ['', 'Dishwasher', 'Fry Cook', 'Line Cook', 'Sous Chef', 'Head Chef', 'Owner-Operator', 'Local Legend', 'Health Code Violation', 'Food Critic\'s Nightmare', 'Folk Hero'];
export const titleFor = lv => TITLES[Math.min(lv, TITLES.length - 1)] + (lv >= TITLES.length ? ` ${'★'.repeat(Math.min(5, lv - TITLES.length + 1))}` : '');
export const driverPts = id => P.pts[id] || 0;
export const driverLevel = id => levelOf(driverPts(id));
export const opensAt = (id, w) => { const k = kitOf(id); for (let s = 0; s < 2; s++) { const c = k[s].indexOf(w); if (c >= 0) return OPENS_AT[s][c]; } return 99; };
export const weaponOpen = (id, w) => driverLevel(id) >= opensAt(id, w);
export const starterPicks = id => kitOf(id).map(l => l[0]);

// ---------- hidden drivers ----------
// About a quarter of the roster starts sealed. The Health Inspector stays the Tournament prize (app.js).
export const HIDDEN = [
  { id: 'wurst', played: 1 },
  { id: 'lobster', played: 5 },
  { id: 'curry', played: 10 },
  { id: 'brunch', wins: 3 },
];
const hid = id => HIDDEN.find(h => h.id === id);
export const driverOpen = id => { const h = hid(id); return !h || !!P.gifts?.includes(id) || (h.played ? P.played >= h.played : P.wins >= h.wins); };
export const unlockHint = id => { const h = hid(id); if (!h) return ''; return h.played ? `Play ${h.played} match${h.played > 1 ? 'es' : ''} (${Math.min(P.played, h.played)} of ${h.played})` : `Win ${h.wins} matches (${Math.min(P.wins, h.wins)} of ${h.wins})`; };
// what to chase next: the next mystery box for this driver, and the next sealed driver
export function nextBox(id) { const lv = driverLevel(id), at = Math.min(...OPENS_AT.flat().filter(l => l > lv)); return isFinite(at) ? { level: at, pts: ptsForLevel(at) - driverPts(id) } : null; }
export function nextDriver() { const h = HIDDEN.find(h => !driverOpen(h.id)); return h ? unlockHint(h.id) : ''; }
export const unlockShort = id => { const h = hid(id); return !h ? '' : h.played ? `play ${h.played}` : `win ${h.wins}`; };
function markDriversSeen() { for (const h of HIDDEN) if (driverOpen(h.id) && !P.seen.drivers.includes(h.id)) P.seen.drivers.push(h.id); }
// "NEW" badges: unlocked but not looked at yet
export const driverIsNew = id => !!hid(id) && driverOpen(id) && !P.seen.drivers.includes('look:' + id);
export const seeDriver = id => { if (driverIsNew(id)) { P.seen.drivers.push('look:' + id); store.save(P); } };
export const weaponIsNew = (id, w) => weaponOpen(id, w) && opensAt(id, w) > 1 && !(P.seen.weapons[id] || []).includes(w);
export const seeWeapon = (id, w) => { if (weaponIsNew(id, w)) { (P.seen.weapons[id] ??= []).push(w); store.save(P); } };

// ---------- sealed lots ----------
// The bottom row of the level select (the last four lots) starts sealed: question marks until you earn them.
// Each asks for something different: show up, win, wreck. The Tournament still drives through them.
export const LOCKED_LOTS = [
  { id: 'camp', played: 3 },
  { id: 'stadium', wrecks: 15 },
  { id: 'park', wins: 1 },
  { id: 'campus', wins: 4 },
];
const lot = id => LOCKED_LOTS.find(h => h.id === id);
const goal = h => h.played ? ['played', h.played, n => `Play ${n} match${n > 1 ? 'es' : ''}`, n => `play ${n}`]
  : h.wrecks ? ['wrecks', h.wrecks, n => `Wreck ${n} trucks`, n => `wreck ${n}`]
  : ['wins', h.wins, n => `Win ${n} match${n > 1 ? 'es' : ''}`, n => `win ${n}`];
export const lotOpen = id => { const h = lot(id); if (!h) return true; const [k, n] = goal(h); return (P[k] || 0) >= n; };
export const lotHint = id => { const h = lot(id); if (!h) return ''; const [k, n, say] = goal(h); return `${say(n)} (${Math.min(P[k] || 0, n)} of ${n})`; };
export const lotShort = id => { const h = lot(id); if (!h) return ''; const [, n, , say] = goal(h); return say(n); };
export const lotIsNew = id => !!lot(id) && lotOpen(id) && !P.seen.lots.includes(id);
export const seeLot = id => { if (lotIsNew(id)) { P.seen.lots.push(id); store.save(P); } };
export function nextLot() { const h = LOCKED_LOTS.find(h => !lotOpen(h.id)); return h ? h.id : null; }

// ---------- the payout ----------
// f: { charId, kills, score, place (1-based), won, round? } → the tally the results card plays back.
// gift: a sealed driver this match opens outright (the end of a story)
export function award(list, gift = null, bonus = 0) { // bonus: a story just finished (story.js BONUS)
  const out = [], driversBefore = HIDDEN.filter(h => driverOpen(h.id)).map(h => h.id), lotsBefore = LOCKED_LOTS.filter(h => lotOpen(h.id)).map(h => h.id);
  if (gift && !driverOpen(gift)) P.gifts = [...(P.gifts || []), gift];
  P.played++; if (list.some(f => f.won)) P.wins++; P.wrecks = (P.wrecks || 0) + list.reduce((a, f) => a + (f.kills || 0), 0);
  for (const f of list) {
    const lines = [['Showed up', 100]];
    if (f.kills) lines.push([`${f.kills} wreck${f.kills > 1 ? 's' : ''}`, f.kills * 60]);
    const mayhem = Math.min(250, Math.round(Math.max(0, f.score - f.kills * 1000) / 40 / 5) * 5);
    if (mayhem >= 5) lines.push(['Mayhem', mayhem]);
    if (f.won) lines.push(['Won the lot', 200]);
    else if (f.place && f.place <= 3) lines.push([f.place === 2 ? 'Runner-up' : 'Third place', f.place === 2 ? 120 : 60]);
    if (f.round) lines.push(['Tournament round', 100]);
    if (bonus && f.won) lines.push(['Story finished', bonus]);
    const before = driverPts(f.charId), gain = lines.reduce((a, l) => a + l[1], 0), after = before + gain;
    P.pts[f.charId] = after;
    const lvA = levelOf(before), lvB = levelOf(after), weapons = [];
    for (let s = 0; s < 2; s++) kitOf(f.charId)[s].forEach((w, c) => { const at = OPENS_AT[s][c]; if (at > lvA && at <= lvB) weapons.push({ id: w, slot: s, level: at }); });
    out.push({ charId: f.charId, lines, before, after, lvA, lvB, weapons });
  }
  const drivers = HIDDEN.filter(h => driverOpen(h.id) && !driversBefore.includes(h.id)).map(h => h.id);
  const lots = LOCKED_LOTS.filter(h => lotOpen(h.id) && !lotsBefore.includes(h.id)).map(h => h.id);
  markDriversSeen(); store.save(P);
  return { players: out, drivers, lots };
}
