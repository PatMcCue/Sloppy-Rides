// The Loyalty Card: three stamps per lot for doing something silly there, and the whole game as one number out of 100
// (Pat 2026-12-22). A stamp is earned once and kept (`sloppy.stamps`). game.js feeds this two ways: every thing a player
// smashes (Game.addScore) and `g.stampEvent(name, fighter, victim, data)` for the rest. The page is card.js.
import { persist } from './cloudsave.js';
import * as PG from './progress.js';

const KEY = 'sloppy.stamps';
let S = {};
export function loadStamps() { try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { S = {}; } return S; }
export const hasStamp = id => !!S[id];
export function resetStamps() { S = {}; persist(KEY, '{}'); }
loadStamps();

// Pat: every name and how-to on the card is here.
// smash: things knocked down, by their prop name; n = how many in one match. on: an event; when: what has to be true of it.
const rival = why => (g, d) => d.why === why;
export const STAMPS = [
  { id: 'tankers', lot: 'railyard', name: 'Full tank', how: 'Blow up all three gasoline tankers in one match.', smash: ['Gasoline tanker'], n: 3 },
  { id: 'express', lot: 'railyard', name: 'Express delivery', how: 'Knock a rival into the path of the Fry Express.', on: 'express' },
  { id: 'signals', lot: 'railyard', name: 'Signal failure', how: 'Flatten four rail or crossing signals in one match.', smash: ['Rail signal', 'Crossing signal'], n: 4 },
  { id: 'fieldgoal', lot: 'school', name: 'It’s good!', how: 'Boost up a ramp on the football field and jump between the goal posts.', on: 'fieldgoal' },
  { id: 'spuddy', lot: 'school', name: 'Mascot down', how: 'Knock over Spuddy, the giant french fry out front.', smash: ['Spuddy the mascot'] },
  { id: 'sprinklers', lot: 'school', name: 'Slip and slide', how: 'Wreck a rival while the field sprinklers are running.', on: 'wreck', when: g => g.sprinklers?.state === 'on' },
  { id: 'windmill', lot: 'rally', name: 'Wind down', how: 'Bring down the farm windmill.', smash: ['Windmill'] },
  { id: 'cows', lot: 'rally', name: 'Tip your server', how: 'Tip three cows in one match.', smash: ['Cow tipped'], n: 3 },
  { id: 'tents', lot: 'rally', name: 'Unhappy campers', how: 'Flatten three pop-up tents in one match.', smash: ['Pop-up tent'], n: 3 },
  { id: 'coaster', lot: 'pier', name: 'Off the rails', how: 'Knock a car off The Gullotine with a blast, or by ramming the track as the train goes over.', on: 'coaster' },
  { id: 'overboard', lot: 'pier', name: 'Man overboard', how: 'Send a rival into the ocean.', on: 'wreck', when: rival('Went swimming') },
  { id: 'seafood', lot: 'pier', name: 'Seafood platter', how: 'Topple Gully the gull and Clawdia the crab in one match.', smash: ['Gully the gull', 'Clawdia the crab'], n: 2 },
  { id: 'speakers', lot: 'drivein', name: 'Turn it down', how: 'Run over twenty speaker posts in one match.', smash: ['Speaker post'], n: 20 },
  { id: 'fireworks', lot: 'drivein', name: 'Grand finale', how: 'Wreck a rival during the midnight fireworks.', on: 'wreck', when: g => g.fireworks?.state === 'show' },
  { id: 'popcorn', lot: 'drivein', name: 'Extra butter', how: 'Smash the popcorn wagon.', smash: ['Popcorn wagon'] },
  { id: 'trees', lot: 'mall', name: 'Timber!', how: 'Knock down twelve Christmas trees in one match.', smash: ['Christmas tree'], n: 12 },
  { id: 'snowman', lot: 'mall', name: 'Let the air out', how: 'Pop the giant inflatable snowman.', smash: ['Inflatable snowman'] },
  { id: 'windows', lot: 'mall', name: 'Window shopping', how: 'Crash through five shop windows in one match.', smash: ['Shop window'], n: 5 },
  { id: 'shacks', lot: 'lake', name: 'Gone fishing', how: 'Flatten five ice shacks in one match.', smash: ['Ice shack'], n: 5 },
  { id: 'icebath', lot: 'lake', name: 'Ice bath', how: 'Put a rival through the ice.', on: 'wreck', when: rival('Went through the ice') },
  { id: 'leaderboard', lot: 'lake', name: 'Final standings', how: 'Knock down the fishing derby leaderboard.', smash: ['Derby leaderboard'] },
  { id: 'corndog', lot: 'desert', name: 'Off the stick', how: 'Topple the World’s Largest Corn Dog.', smash: ["World's Largest Corn Dog"] },
  { id: 'shopfire', lot: 'desert', name: 'Everything must go', how: 'Set off the fireworks at the Trading Post. Fire or a good blast will do it.', on: 'shopfire' },
  { id: 'hauler', lot: 'desert', name: 'Hot potato', how: 'Knock a rival in front of the potato truck.', on: 'hauler' },
  { id: 'bell', lot: 'camp', name: 'Dinner bell', how: 'Flatten the camp bell.', smash: ['Camp bell'] },
  { id: 'pontoon', lot: 'camp', name: 'Swim test', how: 'Sink the pontoon boat by the dock with a few blasts.', smash: ['SWAMPED THE PONTOON'] },
  { id: 'lifeguard', lot: 'camp', name: 'Off duty', how: 'Knock over the lifeguard’s chair.', smash: ['Lifeguard chair'] },
  { id: 'buses', lot: 'stadium', name: 'Skipped the bus', how: 'Clear the whole row of buses in one jump and land on your wheels.', on: 'air',
    when: (g, d) => d.flat && Math.abs(d.from.x) > 6.5 && Math.abs(d.to.x) > 7.4 && d.from.x * d.to.x < 0 && Math.abs(d.from.z) < 7 && Math.abs(d.to.z) < 9 },
  { id: 'drums', lot: 'stadium', name: 'Barrel of laughs', how: 'Wreck ten oil drums in one match.', smash: ['Oil drum'], n: 10 },
  { id: 'crowd', lot: 'stadium', name: 'Crowd pleaser', how: 'Wreck three rivals in one match.', on: 'wreck', n: 3 },
  { id: 'art', lot: 'park', name: 'Art critic', how: 'Topple four of the park’s sculptures in one match.', smash: ['Statue of the founder', 'Frank (1977)', 'Portal to Lunch', 'Knot Again', 'Al Dente', 'Utensil Ascending'], n: 4 },
  { id: 'nuts', lot: 'park', name: 'Nut heist', how: 'Drive through the squirrels’ nut pile.', smash: ['NUT HEIST'] },
  { id: 'horses', lot: 'park', name: 'Hold your horses', how: 'Knock three horses off the Gravy-Go-Round in one match.', smash: ['Carousel horse'], n: 3 },
  { id: 'dunk', lot: 'campus', name: 'Mill Stream dunk', how: 'Knock a rival into the Mill Stream.', on: 'dunk' },
  { id: 'freight', lot: 'campus', name: 'Freight charges', how: 'Knock a rival in front of the 4:15 freight.', on: 'freight' },
  { id: 'smoker', lot: 'campus', name: 'Smoke break', how: 'Smash the barbecue smoker.', smash: ['BBQ smoker'] },
];
export const stampsOf = lot => STAMPS.filter(s => s.lot === lot);

// ---------- one match ----------
// Counts start over each match. `earned(stamp, fighter)` is called once, the first time ever a stamp is won.
export class StampWatch {
  constructor(g, earned) { this.g = g; this.earned = earned; this.n = {}; this.got = []; this.list = stampsOf(g.level.id); }
  add(s, f) {
    this.n[s.id] = (this.n[s.id] || 0) + 1;
    if (this.n[s.id] < (s.n || 1) || S[s.id]) return;
    S[s.id] = Date.now(); persist(KEY, JSON.stringify(S)); this.got.push(s); this.earned(s, f);
  }
  smash(what, f) { const w = what.replace(' (burned down)', ''); for (const s of this.list) if (s.smash?.includes(w)) this.add(s, f); }
  event(name, f, d) { for (const s of this.list) if (s.on === name && (!s.when || s.when(this.g, d))) this.add(s, f); }
}

// ---------- the whole game, out of 100 ----------
// Only what has to be earned counts: what's open from the start would hand a new player half the card.
const WEIGHT = { stamps: 50, weapons: 25, drivers: 15, lots: 10 };
export function completion(inspector) { // inspector: is the Tournament's prize driver open (app.js knows)
  let w = 0, wn = 0; for (const id in PG.KITS) for (const slot of PG.KITS[id]) for (const k of slot) if (PG.opensAt(id, k) > 1) { wn++; if (PG.weaponOpen(id, k)) w++; }
  const parts = [
    { id: 'stamps', name: 'Stamps', n: STAMPS.filter(s => S[s.id]).length, of: STAMPS.length },
    { id: 'weapons', name: 'Weapons', n: w, of: wn },
    { id: 'drivers', name: 'Drivers', n: PG.HIDDEN.filter(h => PG.driverOpen(h.id)).length + (inspector ? 1 : 0), of: PG.HIDDEN.length + 1 },
    { id: 'lots', name: 'Lots', n: PG.LOCKED_LOTS.filter(h => PG.lotOpen(h.id)).length, of: PG.LOCKED_LOTS.length },
  ];
  const raw = parts.reduce((a, p) => a + WEIGHT[p.id] * p.n / p.of, 0);
  return { parts, pct: parts.every(p => p.n === p.of) ? 100 : Math.min(99, Math.floor(raw + 1e-6)) }; // 100 means everything
}

// ---------- the pictures ----------
// One solid shape per stamp in currentColor, with details (class d) in the paper's colour. A stamp nobody has earned yet
// leaves the details out, so it's a plain silhouette.
const line = (d, w = 3) => `<path class="d" d="${d}" fill="none" stroke="var(--cut)" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const P = d => `<path d="${d}"/>`, cut = d => `<path class="d" d="${d}" fill="var(--cut)"/>`;
const holes = m => m.replaceAll('class="d" ', ''); // details that stay in the silhouette, where the outline alone says nothing
const C = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, dot = (x, y, r) => `<circle class="d" cx="${x}" cy="${y}" r="${r}" fill="var(--cut)"/>`;
const R = (x, y, w, h, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
const bar = (d, w = 4) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const TRUCK = (x, y) => `<g transform="translate(${x} ${y})">${P('M0 4h17v14H0zM18 8h6l4 5v5H18z')}${C(6, 19, 4)}${C(22, 19, 4)}<path class="d" d="M3 7h10v4H3zM20 10h4l2 3h-6z" fill="var(--cut)"/></g>`;
const TRAIN = P('M8 14q0-6 6-6h36q6 0 6 6v28q0 6-6 6H14q-6 0-6-6z') + P('M14 50h36l6 8H8z') + holes(cut('M14 14h15v13H14zM35 14h15v13H35z') + dot(17, 38, 4) + dot(47, 38, 4)) + line('M26 38h12');
const HORSE = P('M12 48l4-14q1-9 11-9h9l6-12 4-4 1 5q7 4 8 12l-5 3-6-4-2 11q-1 5-5 6l5 10-4 2-7-11H23l-5 11-4-2z') + bar('M32 4v56', 3) + dot(48, 19, 1.6);
const ICON = {
  tankers: R(5, 18, 54, 22, 11) + R(9, 40, 46, 5) + C(17, 50, 6) + C(47, 50, 6) + R(27, 12, 10, 8, 2) + line('M20 19v20M44 19v20') + cut('M32 22q6 6 4 10a4.5 4.5 0 0 1-9 0q0-3 2-4 1 2 2 2 2-3 1-8z'),
  express: TRAIN,
  signals: R(20, 5, 24, 36, 8) + R(30, 41, 4, 19) + R(20, 57, 24, 4) + holes(dot(32, 15, 6) + dot(32, 31, 6)),
  fieldgoal: bar('M32 60V42M12 6v36h40V6', 5) + TRUCK(18, 13),
  spuddy: P('M22 6h18l3 44H20z') + bar('M21 28L9 20M42 28l12-8M27 50v9h-5M37 50v9h5', 4) + dot(28, 19, 3.5) + dot(36, 19, 3.5) + line('M26 28q6 6 11 0'),
  sprinklers: R(28, 34, 8, 24, 2) + R(20, 56, 24, 5, 2) + R(24, 29, 16, 7, 2) + bar('M32 24V6M24 26Q18 10 8 12M40 26Q46 10 56 12M20 32Q10 26 5 32M44 32q10-6 15 0', 3),
  windmill: P('M29 26h6l7 34H22z') + C(32, 23, 4) + P('M31 20L27 2h10l-4 18zM35 22l18-4v10l-18-4zM29 24l-18 4V18l18 4zM30 26l-4 17-8-6 10-13zM34 26l12 12 5-8-15-6z') + line('M27 40h10M25 50h14', 2),
  cows: P('M10 22h34q4-9 6-9l1 5h6l3 8-5 5-6 1-3 10v8h-6v-8H20v8h-6V38q-5-4-5-10l-4 8-2-1 4-11z') + cut('M16 25q8-3 10 3t-8 5zM33 24q6 0 5 6t-7 1z') + dot(53, 21, 1.6),
  tents: P('M32 10l25 18H7z') + bar('M10 28v30M54 28v30', 4) + P('M7 28h50v5l-6 4-6-4-7 4-6-4-6 4-7-4-6 4-6-4z') + line('M32 12L22 28M32 12l10 16', 2),
  coaster: bar('M3 50Q20 50 32 32T61 14', 4) + bar('M12 50v10M26 41v19M40 24v36M54 15v45', 3) + `<g transform="rotate(-42 28 24)">${P('M12 14h26q4 0 4 5v9H12z')}${C(18, 30, 3)}${C(36, 30, 3)}<path class="d" d="M17 17h7v5h-7zM29 17h7v5h-7z" fill="var(--cut)"/></g>`,
  overboard: `<g transform="rotate(28 32 24)">${TRUCK(17, 8)}</g>` + P('M2 42q7-7 14 0t14 0 14 0 14 0 6 0v18H2z') + line('M6 52q6-5 12 0t12 0 12 0 12 0', 2.5),
  seafood: P('M18 34q-4-18 14-18t14 18-14 16-14-16z') + P('M16 24Q4 24 4 12l7 4 5-8q6 9 0 16zM48 24q12 0 12-12l-7 4-5-8q-6 9 0 16z') + bar('M18 40L7 44M20 46l-9 8M46 40l11 4M44 46l9 8', 4) + dot(27, 25, 3) + dot(37, 25, 3) + line('M27 37q5 4 10 0'),
  speakers: R(18, 5, 28, 32, 5) + R(29, 37, 6, 22) + R(20, 57, 24, 4) + holes(dot(32, 24, 8)) + C(32, 24, 3) + line('M25 11h14'),
  fireworks: bar('M32 26V6M32 34v20M28 30H8M36 30h20M29 27L15 13M35 27l14-14M29 33L15 47M35 33l14 14', 4) + C(32, 30, 5) + C(32, 3, 2) + C(32, 58, 2) + C(4, 30, 2) + C(60, 30, 2),
  popcorn: P('M14 26h36l-6 34H20z') + C(18, 22, 7) + C(28, 16, 8) + C(39, 16, 8) + C(47, 23, 6) + C(33, 23, 7) + cut('M23 30h5l1 26h-4zM36 30h5l-2 26h-4z'),
  trees: P('M32 3l13 16h-6l11 14h-7l12 16H9l12-16h-7l11-14h-6z') + R(28, 49, 8, 11) + dot(28, 26, 2) + dot(37, 34, 2) + dot(26, 42, 2) + dot(42, 44, 2),
  snowman: C(32, 45, 16) + C(32, 21, 11) + R(22, 8, 20, 4, 1) + R(25, 0, 14, 10, 1) + bar('M17 40L5 30M47 40l12-10', 3) + dot(28, 19, 1.8) + dot(36, 19, 1.8) + cut('M32 22l9 2-9 2z') + dot(32, 39, 2) + dot(32, 47, 2),
  windows: P('M5 8h54v50H5z') + holes(cut('M10 13h20l-6 12 5 8-10 6-9 2zM35 13h19v14l-12 6-9-7zM54 34v19H36l4-12zM10 47l10-3 9-3 2 12H10z')),
  shacks: P('M10 26l22-16 22 16v5h-4v24H14V31h-4z') + R(42, 8, 5, 12) + cut('M27 36h10v19H27z') + bar('M4 58h56', 4) + cut('M17 34h7v6h-7zM40 34h7v6h-7z'),
  icebath: P('M3 44l10-8 9 6 8-6h8l8 7 8-6 8 8-4 14H6z') + `<g transform="rotate(-58 32 26)">${TRUCK(18, 12)}</g>` + cut('M20 46h25l4 7H15z'),
  leaderboard: R(8, 8, 48, 34, 3) + bar('M17 42v18M47 42v18', 5) + cut('M13 14h38v5H13zM13 23h24v4H13zM13 31h16v4H13zM43 23h8v4h-8zM43 31h8v4h-8z'),
  corndog: R(20, 3, 24, 42, 12) + R(29, 45, 6, 17, 2) + line('M26 13q6 5 11 0t-11 9 12 9', 3.5),
  shopfire: P('M22 26h12v26H22zM28 8l7 18H21z') + P('M22 44l-7 12h7zM34 44l7 12h-7z') + bar('M28 56v5', 4) + cut('M22 32h12v5H22z') + P('M50 6l2 6 6 1-5 4 2 6-5-4-5 4 2-6-5-4 6-1zM48 34l1 4 4 1-3 3 1 4-3-2-4 2 1-4-3-3 4-1z'),
  hauler: P('M3 18h36v26H3zM41 24h11l9 11v9H41z') + C(13, 48, 6) + C(29, 48, 6) + C(51, 48, 6) + C(10, 15, 5) + C(20, 12, 6) + C(31, 15, 5) + cut('M45 28h6l5 7H45z') + line('M8 27h26M8 35h26', 2),
  bell: P('M32 8q14 0 15 18 0 12 7 18H10q7-6 7-18Q18 8 32 8z') + C(32, 50, 6) + C(32, 7, 4) + line('M24 20q1-6 6-6M15 39h34', 2.5),
  pontoon: R(12, 12, 36, 5, 2) + bar('M17 16v18M43 16v18', 3) + P('M6 32h50v8H6z') + R(4, 41, 54, 9, 4.5) + P('M56 28h5v18h-5z') + cut('M12 34h38v2H12z') + bar('M3 57q6-5 12 0t12 0 12 0 12 0 10 0', 3),
  lifeguard: P('M20 6h24v24H20zM15 28h34v5H15z') + bar('M20 32L12 60M44 32l8 28M17 44h30M15 53h34', 4) + cut('M27 11h10v8H27z') + bar('M14 4q18-7 36 0', 4),
  buses: P('M2 42h60v14H2z') + C(10, 57, 5) + C(24, 57, 5) + C(40, 57, 5) + C(54, 57, 5) + cut('M5 45h8v5H5zM16 45h8v5h-8zM27 45h8v5h-8zM38 45h8v5h-8zM49 45h9v5h-9z') + `<g transform="rotate(-12 32 20)">${TRUCK(18, 6)}</g>` + bar('M6 36Q10 24 15 20', 2.5),
  drums: P('M14 10q18-7 36 0v44q-18 7-36 0z') + holes(line('M14 24q18 6 36 0M14 40q18 6 36 0')) + cut('M32 27q5 5 4 8a4 4 0 0 1-8 0q0-3 2-4z'),
  crowd: C(14, 34, 7) + C(32, 28, 8) + C(50, 34, 7) + P('M3 60V48q0-6 11-6 5 0 7 2 3-6 11-6t11 6q2-2 7-2 11 0 11 6v12z') + bar('M6 44L4 18M22 40L20 8M42 40l2-32M58 44l2-26', 4),
  art: P('M16 48h32v12H16z') + P('M22 48q-4-20 3-24-4-14 7-14t7 14q8 4 3 24z') + line('M22 54h20', 2.5) + dot(30, 19, 1.5) + dot(35, 19, 1.5) + P('M20 11h24l-4-7H24z'),
  nuts: P('M32 60Q12 48 14 26h36q2 22-18 34z') + P('M10 25q0-14 22-14t22 14q-22 5-44 0z') + bar('M32 12V4', 4) + line('M17 22q15 3 30 0M23 34q1 9 6 14', 2.5),
  horses: HORSE,
  dunk: `<g transform="rotate(75 32 20)">${TRUCK(17, 8)}</g>` + bar('M16 34L8 22M48 34l8-12M12 42L3 36M52 42l9-6', 4) + P('M4 46q7-6 14 0t14 0 14 0 14 0v14H4z') + line('M9 54q6-4 12 0t12 0 12 0 10 0', 2.5),
  freight: P('M6 18h30V8h20v36H6z') + P('M56 44l6 8H4l2-8z') + C(14, 53, 6) + C(29, 53, 6) + C(47, 53, 6) + R(12, 8, 7, 11) + cut('M41 13h10v10H41z') + line('M12 26h18M12 34h18', 2.5),
  smoker: R(8, 24, 40, 20, 10) + R(44, 8, 7, 24, 1) + bar('M16 43l-4 17M40 43l4 17', 4) + line('M9 34h38M24 28h8', 2.5) + bar('M50 4q6-4 10 0', 3) + C(17, 58, 4) + P('M48 34h12v8H48z'),
};
export const iconSVG = (id, done) => `<svg viewBox="0 0 64 64" class="${done ? 'done' : 'todo'}" fill="currentColor" aria-hidden="true">${ICON[id]}</svg>`;
// the same picture for the in-game stamp (a 2D canvas needs an image)
export function iconImage(id, ink, paper) {
  const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 64 64" fill="${ink}" color="${ink}">${ICON[id].replaceAll('var(--cut)', paper)}</svg>`); return im;
}
