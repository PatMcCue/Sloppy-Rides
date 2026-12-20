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
const blank = () => ({ v: 1, played: 0, wins: 0, pts: {}, seen: { drivers: [], weapons: {} } });
let P = blank();
export function loadProgress(seed) {
  const d = store.load();
  P = d && d.v === 1 ? { ...blank(), ...d, seen: { drivers: [], weapons: {}, ...(d.seen || {}) } } : blank();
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
export const CATEGORY = { fry: 'togo', rocket: 'togo', mortar: 'togo', meatball: 'togo', shotgun: 'togo', flame: 'togo', freeze: 'togo', soda: 'togo',
  saw: 'dinein', ram: 'dinein', mine: 'dinein', harpoon: 'dinein' };
// First of each list is what the driver starts with. Every kit has at least one "Big guns only" weapon per slot.
export const KITS = {
  jefe: [['rocket', 'shotgun', 'fry'], ['saw', 'mine', 'ram']],
  sprinkles: [['freeze', 'soda', 'mortar'], ['mine', 'harpoon', 'ram']],
  bill: [['flame', 'meatball', 'fry'], ['ram', 'mine', 'saw']],
  glaze: [['fry', 'meatball', 'soda'], ['ram', 'saw', 'mine']],
  dill: [['soda', 'shotgun', 'freeze'], ['mine', 'harpoon', 'saw']],
  kernel: [['mortar', 'soda', 'fry'], ['mine', 'ram', 'harpoon']],
  wurst: [['meatball', 'fry', 'mortar'], ['harpoon', 'ram', 'mine']],
  lobster: [['shotgun', 'freeze', 'rocket'], ['harpoon', 'saw', 'mine']],
  curry: [['flame', 'rocket', 'shotgun'], ['saw', 'mine', 'ram']],
  brunch: [['fry', 'meatball', 'freeze'], ['mine', 'harpoon', 'saw']],
  greekish: [['fry', 'flame', 'meatball'], ['ram', 'saw', 'harpoon']],
  habana: [['shotgun', 'rocket', 'soda'], ['ram', 'mine', 'saw']],
  inspector: [['freeze', 'soda', 'mortar'], ['mine', 'harpoon', 'ram']],
};
export const kitOf = id => KITS[id] || KITS.jefe;
// which driver level opens each kit spot: [slot][choice]
const OPENS_AT = [[1, 2, 4], [1, 3, 5]];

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
export const driverOpen = id => { const h = hid(id); return !h || (h.played ? P.played >= h.played : P.wins >= h.wins); };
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

// ---------- the payout ----------
// f: { charId, kills, score, place (1-based), won, round? } → the tally the results card plays back.
export function award(list) {
  const out = [], driversBefore = HIDDEN.filter(h => driverOpen(h.id)).map(h => h.id);
  P.played++; if (list.some(f => f.won)) P.wins++;
  for (const f of list) {
    const lines = [['Showed up', 100]];
    if (f.kills) lines.push([`${f.kills} wreck${f.kills > 1 ? 's' : ''}`, f.kills * 60]);
    const mayhem = Math.min(250, Math.round(Math.max(0, f.score - f.kills * 1000) / 40 / 5) * 5);
    if (mayhem >= 5) lines.push(['Mayhem', mayhem]);
    if (f.won) lines.push(['Won the lot', 200]);
    else if (f.place && f.place <= 3) lines.push([f.place === 2 ? 'Runner-up' : 'Third place', f.place === 2 ? 120 : 60]);
    if (f.round) lines.push(['Tournament round', 100]);
    const before = driverPts(f.charId), gain = lines.reduce((a, l) => a + l[1], 0), after = before + gain;
    P.pts[f.charId] = after;
    const lvA = levelOf(before), lvB = levelOf(after), weapons = [];
    for (let s = 0; s < 2; s++) kitOf(f.charId)[s].forEach((w, c) => { const at = OPENS_AT[s][c]; if (at > lvA && at <= lvB) weapons.push({ id: w, slot: s, level: at }); });
    out.push({ charId: f.charId, lines, before, after, lvA, lvB, weapons });
  }
  const drivers = HIDDEN.filter(h => driverOpen(h.id) && !driversBefore.includes(h.id)).map(h => h.id);
  markDriversSeen(); store.save(P);
  return { players: out, drivers };
}
