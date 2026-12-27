// The Loyalty Card: five stamps per lot for doing something silly there, and the whole game as one number out of 100
// (Pat 2026-12-22). A stamp is earned once and kept (`sloppy.stamps`). game.js feeds this two ways: every thing a player
// smashes (Game.addScore) and `g.stampEvent(name, fighter, victim, data)` for the rest. The page is card.js.
import { persist } from './cloudsave.js';
import * as PG from './progress.js';
import { STORIES, storyAt } from './story.js';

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
  { id: 'magnet', lot: 'railyard', name: 'Going up', how: 'Stop under the scrapyard’s magnet crane and let it pick you up.', on: 'magnet' },
  { id: 'crates', lot: 'railyard', name: 'Crate expectations', how: 'Smash ten crates in one match. Any kind will do.', smash: ['Crate', 'Hot sauce crate', 'Soda crate'], n: 10 },
  { id: 'mattress', lot: 'railyard', name: 'Spring chicken', how: 'Bounce off the old mattress in the scrapyard.', smash: ['Mattress launch'] },
  { id: 'fieldgoal', lot: 'school', name: 'It’s good!', how: 'Boost up a ramp on the football field and jump between the goal posts.', on: 'fieldgoal' },
  { id: 'spuddy', lot: 'school', name: 'Mascot down', how: 'Knock over Spuddy, the giant french fry out front.', smash: ['Spuddy the mascot'] },
  { id: 'sprinklers', lot: 'school', name: 'Slip and slide', how: 'Wreck a rival while the field sprinklers are running.', on: 'wreck', when: g => g.sprinklers?.state === 'on' },
  { id: 'principal', lot: 'school', name: 'Go to the principal', how: 'Wreck the principal’s car. The seniors parked it on the school roof.', smash: ['The principal\'s car'] },
  { id: 'skylights', lot: 'school', name: 'Drop in for lunch', how: 'Drive up the grass banks to the school roof and smash three skylights in one match.', smash: ['Skylight'], n: 3 },
  { id: 'windmill', lot: 'rally', name: 'Wind down', how: 'Bring down the farm windmill.', smash: ['Windmill'] },
  { id: 'cows', lot: 'rally', name: 'Tip your server', how: 'Tip three cows in one match.', smash: ['Cow tipped'], n: 3 },
  { id: 'bees', lot: 'rally', name: 'Bee gone', how: 'Get chased by the farm’s bees, then lose them in the creek.', on: 'bees' },
  { id: 'hay', lot: 'rally', name: 'Hay fever', how: 'Plow through twelve hay bales in one match.', smash: ['Hay bale', 'Round bale'], n: 12 },
  { id: 'duster', lot: 'rally', name: 'Sack lunch', how: 'When the crop duster dives, park in its red rings and catch a sack of feed.', on: 'duster' },
  { id: 'coaster', lot: 'pier', name: 'Off the rails', how: 'Knock a car off The Gullotine with a blast, or by ramming the track as the train goes over.', on: 'coaster' },
  { id: 'overboard', lot: 'pier', name: 'Man overboard', how: 'Send a rival into the ocean.', on: 'wreck', when: rival('Went swimming') },
  { id: 'seafood', lot: 'pier', name: 'Seafood platter', how: 'Topple Gully the gull and Clawdia the crab in one match.', smash: ['Gully the gull', 'Clawdia the crab'], n: 2 },
  { id: 'bell', lot: 'pier', name: 'Ding ding ding', how: 'Boost into the strongman game hard enough to ring the bell.', smash: ['RANG THE BELL'] },
  { id: 'fireboat', lot: 'pier', name: 'Hosed down', how: 'Drive through the fireboat’s water cannon while it sprays the pier.', on: 'fireboat' },
  { id: 'speakers', lot: 'drivein', name: 'Turn it down', how: 'Run over twenty speaker posts in one match.', smash: ['Speaker post'], n: 20 },
  { id: 'fireworks', lot: 'drivein', name: 'Grand finale', how: 'Wreck a rival during the midnight fireworks.', on: 'wreck', when: g => g.fireworks?.state === 'show' },
  { id: 'downfront', lot: 'drivein', name: 'Down in front', how: 'Block the screen for three parked cars in one match. The ones that honk have people in them.', on: 'downfront', n: 3 },
  { id: 'popcorn', lot: 'drivein', name: 'Extra butter', how: 'Wreck the popcorn wagon outside the Snack Shack.', smash: ['Popcorn wagon'] },
  { id: 'recess', lot: 'drivein', name: 'Recess is over', how: 'Flatten the playground’s swing set and slide in one match.', smash: ['Swing set', 'Slide'], n: 2 },
  { id: 'trees', lot: 'mall', name: 'Timber!', how: 'Knock down twelve Christmas trees in one match.', smash: ['Christmas tree'], n: 12 },
  { id: 'snowman', lot: 'mall', name: 'Let the air out', how: 'Pop the giant inflatable snowman.', smash: ['Inflatable snowman'] },
  { id: 'ticket', lot: 'mall', name: 'License and registration', how: 'Speed around the parking lot until the security cart gives you a ticket.', on: 'ticket' },
  { id: 'doorbuster', lot: 'mall', name: 'Doorbuster', how: 'Get hit by two runaway shopping carts in one match. Wait by the mall doors for the sale.', on: 'doorbuster', n: 2 },
  { id: 'garage', lot: 'mall', name: 'No jumping', how: 'Drive off the side of the parking garage roof and land on your wheels.', on: 'air', when: (g, d) => d.flat && d.from.y > 5.2 && d.from.x < -50 && d.to.y < 3 },
  { id: 'shacks', lot: 'lake', name: 'Gone fishing', how: 'Flatten five ice shacks in one match.', smash: ['Ice shack'], n: 5 },
  { id: 'icebath', lot: 'lake', name: 'Ice bath', how: 'Put a rival through the ice.', on: 'wreck', when: rival('Went through the ice') },
  { id: 'icemachine', lot: 'lake', name: 'Off the ice', how: 'Knock over the ice machine that’s lapping the rink.', smash: ['Ice machine'] },
  { id: 'nets', lot: 'lake', name: 'Empty net', how: 'Flatten both hockey nets in one match.', smash: ['Hockey net'], n: 2 },
  { id: 'sleds', lot: 'lake', name: 'Trail closed', how: 'Wreck four snowmobiles in one match.', smash: ['Snowmobile'], n: 4 },
  { id: 'corndog', lot: 'desert', name: 'Off the stick', how: 'Topple the World’s Largest Corn Dog.', smash: ["World's Largest Corn Dog"] },
  { id: 'shopfire', lot: 'desert', name: 'Everything must go', how: 'Set off the fireworks at the Trading Post. Fire or a good blast will do it.', on: 'shopfire' },
  { id: 'hauler', lot: 'desert', name: 'Hot potato', how: 'Knock a rival in front of the potato truck.', on: 'hauler' },
  { id: 'pumps', lot: 'desert', name: 'Fill ’er up', how: 'Blow up all four gas pumps in one match.', smash: ['Gas pump'], n: 4 },
  { id: 'devil', lot: 'desert', name: 'Spin cycle', how: 'Drive into the middle of a dust devil.', on: 'devil' },
  { id: 'balloon', lot: 'camp', name: 'Water fight', how: 'Ring the camp bell, then get hit by three water balloons.', on: 'balloon', n: 3 },
  { id: 'pontoon', lot: 'camp', name: 'Swim test', how: 'Sink the pontoon boat by the dock with a few blasts.', smash: ['SWAMPED THE PONTOON'] },
  { id: 'lifeguard', lot: 'camp', name: 'Off duty', how: 'Knock over the lifeguard’s chair.', smash: ['Lifeguard chair'] },
  { id: 'archery', lot: 'camp', name: 'Bullseye', how: 'Smash four archery targets in one match.', smash: ['Archery bale'], n: 4 },
  { id: 'outhouse', lot: 'camp', name: 'Occupied', how: 'Knock over both outhouses in one match.', smash: ['Outhouse'], n: 2 },
  { id: 'buses', lot: 'stadium', name: 'Skipped the bus', how: 'Clear the whole row of buses in one jump and land on your wheels.', on: 'air',
    when: (g, d) => d.flat && Math.abs(d.from.x) > 6.5 && Math.abs(d.to.x) > 7.4 && d.from.x * d.to.x < 0 && Math.abs(d.from.z) < 7 && Math.abs(d.to.z) < 9 },
  { id: 'drums', lot: 'stadium', name: 'Barrel of laughs', how: 'Wreck ten oil drums in one match.', smash: ['Oil drum'], n: 10 },
  { id: 'gift', lot: 'stadium', name: 'Crowd pleaser', how: 'Get the crowd so loud that a fan throws you something, and pick it up.', on: 'gift' },
  { id: 'carline', lot: 'stadium', name: 'Compact cars', how: 'Crush three cars in the car line in one match.', smash: ['Sedan', 'SUV', 'Minivan', 'Convertible', 'Hatchback', 'Station wagon', 'Wood-panel wagon', 'Pickup', 'Fastback', 'City car', 'Land yacht'], n: 3 },
  { id: 'toasted', lot: 'stadium', name: 'Flame-broiled', how: 'Drive through one of the flame cannons while it’s firing.', on: 'toasted' },
  { id: 'art', lot: 'park', name: 'Art critic', how: 'Topple four of the park’s sculptures in one match.', smash: ['Statue of the founder', 'Frank (1977)', 'Portal to Lunch', 'Knot Again', 'Al Dente', 'Utensil Ascending'], n: 4 },
  { id: 'pinata', lot: 'park', name: 'Party crasher', how: 'Burst the giant piñata near the bounce house. It takes three good hits.', on: 'pinata' },
  { id: 'horses', lot: 'park', name: 'Hold your horses', how: 'Knock three horses off the Gravy-Go-Round in one match.', smash: ['Carousel horse'], n: 3 },
  { id: 'lunchrush', lot: 'park', name: 'Lunch rush', how: 'Wreck all four street vendor carts in one match.', smash: ['Nut cart', 'Pretzel cart', 'Ice cream cart', 'Hot dog cart'], n: 4 },
  { id: 'acorns', lot: 'park', name: 'Winter is cancelled', how: 'Plow through the squirrels’ acorn pile.', smash: ['NUT HEIST'] },
  { id: 'dunk', lot: 'campus', name: 'Mill Stream dunk', how: 'Knock a rival into the Mill Stream.', on: 'dunk' },
  { id: 'freight', lot: 'campus', name: 'Freight charges', how: 'Knock a rival in front of the 4:15 freight.', on: 'freight' },
  { id: 'smoker', lot: 'campus', name: 'Smoke break', how: 'Smash the barbecue smoker.', smash: ['BBQ smoker'] },
  { id: 'news', lot: 'campus', name: 'Stop the presses', how: 'Knock over four news boxes in one match.', smash: ['News box'], n: 4 },
  { id: 'ducks', lot: 'campus', name: 'Ruffled feathers', how: 'Scare three ducks off the Mill Stream in one match.', on: 'ducks', n: 3 },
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
const WEIGHT = { stamps: 45, weapons: 20, drivers: 15, lots: 10, stories: 10 };
export function completion(inspector) { // inspector: is the Tournament's prize driver open (app.js knows)
  let w = 0, wn = 0; for (const id in PG.KITS) for (const slot of PG.KITS[id]) for (const k of slot) if (PG.opensAt(id, k) > 1) { wn++; if (PG.weaponOpen(id, k)) w++; }
  const parts = [
    { id: 'stamps', name: 'Stamps', n: STAMPS.filter(s => S[s.id]).length, of: STAMPS.length },
    { id: 'weapons', name: 'Weapons', n: w, of: wn },
    { id: 'drivers', name: 'Drivers', n: PG.HIDDEN.filter(h => PG.driverOpen(h.id)).length + (inspector ? 1 : 0), of: PG.HIDDEN.length + 1 },
    { id: 'lots', name: 'Lots', n: PG.LOCKED_LOTS.filter(h => PG.lotOpen(h.id)).length, of: PG.LOCKED_LOTS.length },
    { id: 'stories', name: 'Stories', n: STORIES.filter(s => storyAt(s.id).done).length, of: STORIES.length },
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
  magnet: bar('M32 2v12', 4) + P('M14 16h36l4 12H10z') + R(12, 28, 40, 5, 2) + TRUCK(17, 38) + line('M8 37l-4 6M56 37l4 6M20 22h24', 2.5),
  fieldgoal: bar('M32 60V42M12 6v36h40V6', 5) + TRUCK(18, 13),
  spuddy: P('M22 6h18l3 44H20z') + bar('M21 28L9 20M42 28l12-8M27 50v9h-5M37 50v9h5', 4) + dot(28, 19, 3.5) + dot(36, 19, 3.5) + line('M26 28q6 6 11 0'),
  sprinklers: R(28, 34, 8, 24, 2) + R(20, 56, 24, 5, 2) + R(24, 29, 16, 7, 2) + bar('M32 24V6M24 26Q18 10 8 12M40 26Q46 10 56 12M20 32Q10 26 5 32M44 32q10-6 15 0', 3),
  windmill: P('M29 26h6l7 34H22z') + C(32, 23, 4) + P('M31 20L27 2h10l-4 18zM35 22l18-4v10l-18-4zM29 24l-18 4V18l18 4zM30 26l-4 17-8-6 10-13zM34 26l12 12 5-8-15-6z') + line('M27 40h10M25 50h14', 2),
  cows: P('M10 22h34q4-9 6-9l1 5h6l3 8-5 5-6 1-3 10v8h-6v-8H20v8h-6V38q-5-4-5-10l-4 8-2-1 4-11z') + cut('M16 25q8-3 10 3t-8 5zM33 24q6 0 5 6t-7 1z') + dot(53, 21, 1.6),
  bees: P('M32 16c12 0 18 10 18 20S42 58 32 58 14 46 14 36s6-20 18-20z') + C(32, 13, 8) + P('M18 30Q0 26 3 14q10-4 19 9zM46 30q18-4 15-16-10-4-19 9z') + bar('M28 7L23 1M36 7l5-6', 2.5) + holes(line('M17 30h30M15 40h34M20 50h24', 5)),
  coaster: bar('M3 50Q20 50 32 32T61 14', 4) + bar('M12 50v10M26 41v19M40 24v36M54 15v45', 3) + `<g transform="rotate(-42 28 24)">${P('M12 14h26q4 0 4 5v9H12z')}${C(18, 30, 3)}${C(36, 30, 3)}<path class="d" d="M17 17h7v5h-7zM29 17h7v5h-7z" fill="var(--cut)"/></g>`,
  overboard: `<g transform="rotate(28 32 24)">${TRUCK(17, 8)}</g>` + P('M2 42q7-7 14 0t14 0 14 0 14 0 6 0v18H2z') + line('M6 52q6-5 12 0t12 0 12 0 12 0', 2.5),
  seafood: P('M18 34q-4-18 14-18t14 18-14 16-14-16z') + P('M16 24Q4 24 4 12l7 4 5-8q6 9 0 16zM48 24q12 0 12-12l-7 4-5-8q-6 9 0 16z') + bar('M18 40L7 44M20 46l-9 8M46 40l11 4M44 46l9 8', 4) + dot(27, 25, 3) + dot(37, 25, 3) + line('M27 37q5 4 10 0'),
  speakers: R(18, 5, 28, 32, 5) + R(29, 37, 6, 22) + R(20, 57, 24, 4) + holes(dot(32, 24, 8)) + C(32, 24, 3) + line('M25 11h14'),
  fireworks: bar('M32 26V6M32 34v20M28 30H8M36 30h20M29 27L15 13M35 27l14-14M29 33L15 47M35 33l14 14', 4) + C(32, 30, 5) + C(32, 3, 2) + C(32, 58, 2) + C(4, 30, 2) + C(60, 30, 2),
  downfront: P('M8 38l6-14q2-4 6-4h24q4 0 6 4l6 14q4 2 4 7v9H4v-9q0-5 4-7z') + C(13, 55, 5) + C(51, 55, 5) + cut('M19 25h26l4 12H15z') + holes(dot(13, 45, 4) + dot(51, 45, 4)) + bar('M12 14L6 6M32 13V3M52 14l6-8', 4),
  trees: P('M32 3l13 16h-6l11 14h-7l12 16H9l12-16h-7l11-14h-6z') + R(28, 49, 8, 11) + dot(28, 26, 2) + dot(37, 34, 2) + dot(26, 42, 2) + dot(42, 44, 2),
  snowman: C(32, 45, 16) + C(32, 21, 11) + R(22, 8, 20, 4, 1) + R(25, 0, 14, 10, 1) + bar('M17 40L5 30M47 40l12-10', 3) + dot(28, 19, 1.8) + dot(36, 19, 1.8) + cut('M32 22l9 2-9 2z') + dot(32, 39, 2) + dot(32, 47, 2),
  ticket: P('M12 4h40v52l-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4z') + holes(cut('M19 11h26v6H19z') + line('M19 25h26M19 32h26M19 39h14', 3)) + dot(43, 42, 5),
  shacks: P('M10 26l22-16 22 16v5h-4v24H14V31h-4z') + R(42, 8, 5, 12) + cut('M27 36h10v19H27z') + bar('M4 58h56', 4) + cut('M17 34h7v6h-7zM40 34h7v6h-7z'),
  icebath: P('M3 44l10-8 9 6 8-6h8l8 7 8-6 8 8-4 14H6z') + `<g transform="rotate(-58 32 26)">${TRUCK(18, 12)}</g>` + cut('M20 46h25l4 7H15z'),
  icemachine: P('M10 14h22v8h18l6 8v18H6V22h4z') + C(16, 50, 7) + C(44, 50, 7) + C(42, 11, 5) + P('M37 16h10v8H37z') + bar('M2 58h60', 4) + cut('M11 27h14v5H11zM31 27h14v5H31z') + dot(16, 50, 3) + dot(44, 50, 3),
  corndog: R(20, 3, 24, 42, 12) + R(29, 45, 6, 17, 2) + line('M26 13q6 5 11 0t-11 9 12 9', 3.5),
  shopfire: P('M22 26h12v26H22zM28 8l7 18H21z') + P('M22 44l-7 12h7zM34 44l7 12h-7z') + bar('M28 56v5', 4) + cut('M22 32h12v5H22z') + P('M50 6l2 6 6 1-5 4 2 6-5-4-5 4 2-6-5-4 6-1zM48 34l1 4 4 1-3 3 1 4-3-2-4 2 1-4-3-3 4-1z'),
  hauler: P('M3 18h36v26H3zM41 24h11l9 11v9H41z') + C(13, 48, 6) + C(29, 48, 6) + C(51, 48, 6) + C(10, 15, 5) + C(20, 12, 6) + C(31, 15, 5) + cut('M45 28h6l5 7H45z') + line('M8 27h26M8 35h26', 2),
  balloon: P('M32 4c13 0 20 10 20 21S42 48 32 48 12 36 12 25 19 4 32 4z') + P('M27 48h10l3 7H24z') + bar('M8 50l-5 6M56 50l5 6M10 60h1M53 60h1', 4) + line('M21 24q0-9 8-12', 4),
  pontoon: R(12, 12, 36, 5, 2) + bar('M17 16v18M43 16v18', 3) + P('M6 32h50v8H6z') + R(4, 41, 54, 9, 4.5) + P('M56 28h5v18h-5z') + cut('M12 34h38v2H12z') + bar('M3 57q6-5 12 0t12 0 12 0 12 0 10 0', 3),
  lifeguard: P('M20 6h24v24H20zM15 28h34v5H15z') + bar('M20 32L12 60M44 32l8 28M17 44h30M15 53h34', 4) + cut('M27 11h10v8H27z') + bar('M14 4q18-7 36 0', 4),
  buses: P('M2 42h60v14H2z') + C(10, 57, 5) + C(24, 57, 5) + C(40, 57, 5) + C(54, 57, 5) + cut('M5 45h8v5H5zM16 45h8v5h-8zM27 45h8v5h-8zM38 45h8v5h-8zM49 45h9v5h-9z') + `<g transform="rotate(-12 32 20)">${TRUCK(18, 6)}</g>` + bar('M6 36Q10 24 15 20', 2.5),
  drums: P('M14 10q18-7 36 0v44q-18 7-36 0z') + holes(line('M14 24q18 6 36 0M14 40q18 6 36 0')) + cut('M32 27q5 5 4 8a4 4 0 0 1-8 0q0-3 2-4z'),
  gift: R(8, 24, 48, 11, 2) + R(12, 35, 40, 24, 2) + P('M31 22Q12 22 14 11q8-8 17 9 9-17 17-9 2 11-17 11z') + holes(line('M32 24v35', 5)) + cut('M12 35h40v2H12z'),
  art: P('M16 48h32v12H16z') + P('M22 48q-4-20 3-24-4-14 7-14t7 14q8 4 3 24z') + line('M22 54h20', 2.5) + dot(30, 19, 1.5) + dot(35, 19, 1.5) + P('M20 11h24l-4-7H24z'),
  pinata: bar('M32 2v12', 3) + P('M6 14h34v10h12l6 10v14H6z') + C(17, 50, 7) + C(47, 50, 7) + holes(line('M6 22h32M6 30h50M6 38h52', 2.5)) + cut('M44 27h7l3 5H44z') + P('M4 58l5-3v6zM30 57l5-3v6zM60 58l-5-3v6z'),
  horses: HORSE,
  dunk: `<g transform="rotate(75 32 20)">${TRUCK(17, 8)}</g>` + bar('M16 34L8 22M48 34l8-12M12 42L3 36M52 42l9-6', 4) + P('M4 46q7-6 14 0t14 0 14 0 14 0v14H4z') + line('M9 54q6-4 12 0t12 0 12 0 10 0', 2.5),
  freight: P('M6 18h30V8h20v36H6z') + P('M56 44l6 8H4l2-8z') + C(14, 53, 6) + C(29, 53, 6) + C(47, 53, 6) + R(12, 8, 7, 11) + cut('M41 13h10v10H41z') + line('M12 26h18M12 34h18', 2.5),
  smoker: R(8, 24, 40, 20, 10) + R(44, 8, 7, 24, 1) + bar('M16 43l-4 17M40 43l4 17', 4) + line('M9 34h38M24 28h8', 2.5) + bar('M50 4q6-4 10 0', 3) + C(17, 58, 4) + P('M48 34h12v8H48z'),
  crates: P('M6 22h28v28H6zM36 28h22v22H36zM16 4h22v16H16z') + holes(line('M10 26l20 20M30 26L10 46M40 32l14 14M54 32L40 46M20 8l14 8M34 8l-14 8', 3)) + bar('M3 54h58', 4),
  mattress: P('M4 40h56q3 0 3 4v6q0 4-3 4H4q-3 0-3-4v-6q0-4 3-4z') + TRUCK(18, 2) + bar('M12 37l5-7M52 37l-5-7M32 37v-8', 4) + line('M6 47h52', 2.5) + dot(14, 43.5, 1.4) + dot(32, 43.5, 1.4) + dot(50, 43.5, 1.4) + bar('M8 57v4M56 57v4', 4),
  principal: P('M4 40l6-3 8-11q2-3 6-3h14q4 0 7 3l9 10 5 3q2 1 2 4v8H3v-7q0-3 1-4z') + C(16, 51, 7) + C(48, 51, 7) + cut('M21 28h9v9H15zM33 28h7l7 9H33z') + dot(16, 51, 3) + dot(48, 51, 3) + P('M18 2h28v15H34l-3 4-3-4H18z') + holes(line('M23 7h18M23 12h11', 2.5)),
  skylights: P('M32 6L56 30H8z') + P('M6 32h52v7H6z') + holes(line('M32 7v22M20 19l5 10M44 19l-5 10', 2.5)) + bar('M12 45l6 8M26 44l-3 12M39 44l4 11M53 45l-7 7', 4) + P('M28 48h8l-4 12z'),
  hay: C(21, 40, 18) + R(38, 34, 24, 24, 2) + R(30, 8, 26, 16, 2) + holes(line('M21 40a4 4 0 1 1 4 4 9 9 0 1 1 5-8 14 14 0 1 0-12 17', 2.5) + line('M46 34v24M54 34v24M39 8v16M47 8v16', 2.5)) + bar('M2 60h60', 3),
  duster: P('M29 2h6l3 9h20v6H37l-2 9h6v4H23v-4h6l-2-9H6v-6h20z') + P('M24 38h16q-2 4 2 8 4 10-3 14H25q-7-4-3-14 4-4 2-8z') + line('M24 45h16M27 53h10', 2.5) + bar('M8 34v10M14 40v10M50 40v10M56 34v10', 3),
  bell: P('M27 18h10v38H27z') + R(18, 55, 28, 6, 2) + P('M20 16q0-13 12-13t12 13z') + R(17, 15, 30, 4, 2) + holes(line('M32 24v28', 3)) + R(28, 32, 8, 6, 1) + bar('M10 14L4 11M10 5L6 1M54 14l6-3M54 5l4-4', 3) + bar('M48 58l10-14', 4) + `<g transform="rotate(36 58 43)">${R(50, 38, 16, 9, 2)}</g>`,
  fireboat: P('M2 44h50l10-8-6 20H8z') + P('M10 32h24v11H10z') + R(15, 23, 12, 9, 1) + bar('M30 26l8-7', 5) + bar('M42 15Q52 6 61 18M43 19q8-3 12 6M41 11Q50 0 60 7', 3.5) + cut('M14 35h5v4h-5zM22 35h5v4h-5z') + bar('M2 61q7-5 14 0t14 0 14 0 16 0', 3),
  popcorn: P('M14 24h36l-5 36H19z') + C(20, 19, 8) + C(32, 13, 9) + C(44, 19, 8) + C(27, 23, 6) + C(38, 23, 6) + C(53, 6, 4) + C(9, 8, 3.5) + holes(line('M24 29l3 27M32 29v27M40 29l-3 27', 3.5)),
  recess: bar('M4 58L14 8h26l10 50M14 8l8 50', 4) + bar('M20 10v28M32 10v28', 2.5) + R(16, 37, 20, 5, 2) + bar('M44 16q8 0 10 14t8 26', 6) + bar('M2 60h60', 3),
  doorbuster: P('M8 10h8l3 8h38l-6 22H23l2 6h27v5H20L12 15H8z') + C(26, 56, 5) + C(47, 56, 5) + holes(line('M27 19l4 20M37 19v20M47 19l-3 20M21 26h33M23 33h28', 2.5)) + bar('M1 24h8M3 33h9M5 42h9', 3.5),
  garage: P('M2 26h26v6H2zM2 44h26v6H2z') + R(4, 32, 5, 28) + R(21, 32, 5, 28) + `<g transform="rotate(24 46 20)">${TRUCK(32, 8)}</g>` + bar('M2 61h60', 4) + bar('M40 38q6 6 7 14M47 53l-5-5M47 53l5-6', 3),
  nets: P('M6 14h52v40h-6V20H12v34H6z') + bar('M12 26h40M12 34h40M12 42h40M20 20v28M28 20v28M36 20v28M44 20v28', 1.8) + P('M23 52q0-4 9-4t9 4v5q0 4-9 4t-9-4z') + line('M24 53q8 4 16 0', 2),
  sleds: P('M8 34l14-4 8 4h12l6-14 5 1-2 9 9 8v6H14z') + P('M4 48h32q4 0 4 4t-4 4H8q-4 0-4-4z') + bar('M44 57h12q6 0 6-6M50 45v10', 4) + bar('M45 21l-8-4', 4) + cut('M49 33l6 5h-8z') + dot(12, 52, 2) + dot(22, 52, 2) + dot(32, 52, 2) + bar('M4 30l-3-4M10 27L8 21', 3),
  pumps: P('M10 10q0-6 6-6h18q6 0 6 6v46H10z') + R(6, 55, 38, 6, 2) + cut('M16 11h18v13H16z') + bar('M41 30h5q4 0 4 4v13q0 4 4 4t4-4V22l-8-8', 4) + cut('M25 31q7 7 5 12a5.5 5.5 0 0 1-11 0q0-4 3-5 1 2 2 2 2-3 1-9z'),
  devil: bar('M8 10h48M12 20h38M20 30h30M24 40h18M30 50h12', 6) + bar('M33 58h4', 5) + C(4, 24, 2.5) + C(58, 34, 2.5) + C(14, 42, 2.5) + C(54, 48, 2),
  archery: C(30, 28, 25) + bar('M16 48L8 61M44 48l8 13', 4.5) + holes(`<circle class="d" cx="30" cy="28" r="17" fill="none" stroke="var(--cut)" stroke-width="4"/><circle class="d" cx="30" cy="28" r="8" fill="none" stroke="var(--cut)" stroke-width="4"/>`) + bar('M31 27L56 6', 3.5) + P('M52 3l8-2 3 7-7 4z'),
  outhouse: P('M10 18L32 4l22 14v5H10z') + P('M14 23h36v37H14z') + cut('M22 28h20v28H22z') + P('M24 30h16v24H24z') + holes(cut('M35 33a6 6 0 1 0 0 9 7 7 0 0 1 0-9z')) + dot(37, 48, 1.6) + bar('M8 61h48', 4),
  carline: P('M6 50l3-7 11-3q3-4 7-4h13q4 0 8 4l8 3 3 7v5H6z') + C(17, 55, 5) + C(47, 55, 5) + TRUCK(18, 10) + line('M20 45l6-3 6 4 6-4 7 4', 2.5) + bar('M6 34l-4-5M58 34l4-5M10 25l-5-3M54 25l5-3', 3),
  toasted: P('M32 2q16 15 14 30a14.5 14.5 0 0 1-28 0q0-8 6-13 1 6 5 6 6-9 3-23z') + P('M16 48h32l4 12H12z') + cut('M33 21q8 9 6 15a7 7 0 0 1-14 0q0-4 3-6 1 3 3 3 3-5 2-12z') + line('M20 54h24', 2.5),
  lunchrush: P('M32 2q22 1 27 17H5Q10 3 32 2z') + bar('M32 18v14', 4) + R(8, 31, 44, 19, 2) + C(18, 54, 7) + C(43, 54, 7) + bar('M52 36h9', 4) + line('M23 18q1-10 9-15 8 5 9 15', 2.5) + cut('M13 36h34v5H13z') + dot(18, 54, 2.5) + dot(43, 54, 2.5),
  acorns: P('M8 26q0-14 24-14t24 14v5H8z') + P('M12 33h40q-1 18-20 28Q13 51 12 33z') + bar('M32 12q0-6 5-10', 5) + line('M14 25q18-7 36 0M23 16l4 14M41 16l-4 14', 2.5) + line('M21 39q2 7 7 11', 3),
  news: P('M12 4h40v40H12z') + bar('M20 44v14M44 44v14M14 60h12M38 60h12', 5) + cut('M17 17h30v17H17z') + P('M20 20h24v11H20z') + holes(line('M23 23h18M23 27h12', 2)) + line('M18 10h28', 4) + dot(44, 39, 2),
  ducks: P('M4 30q12 2 19 0 5-2 4-9-2-13 10-13 10 0 11 9l9 3-9 4q-1 5-4 8 6 4 5 11-3 10-20 10Q8 53 4 30z') + dot(39, 16, 2) + line('M17 38q9 8 19-1', 3) + bar('M2 60q7-5 14 0t14 0 14 0 16 0', 3) + bar('M52 8l5-5M55 13h6', 3),
};
export const draw = { line, P, cut, C, dot, R, bar }; // the weapon pictures on the card use the same pen (cardpages.js)
export const iconSVG = (id, done) => `<svg viewBox="0 0 64 64" class="${done ? 'done' : 'todo'}" fill="currentColor" aria-hidden="true">${ICON[id]}</svg>`;
// the same picture for the in-game stamp (a 2D canvas needs an image)
export function iconImage(id, ink, paper) {
  const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 64 64" fill="${ink}" color="${ink}">${ICON[id].replaceAll('var(--cut)', paper)}</svg>`); return im;
}
