// Battle settings: the house rules for a Quick Match or a 2-player game, picked on the chalkboard after the title.
// Saved between visits in localStorage 'fryhard.battle'. The Tournament keeps its own fixed rules.
import { persist } from './cloudsave.js';
const KEY = 'fryhard.battle';

// [key, label, options]; each option is [value, shown, blurb]
export const BATTLE_ROWS = [
  ['time', 'Match length', [
    [3, '3 min', 'A lunch rush. In, wreck, out.'],
    [5, '5 min', 'The usual shift.'],
    [10, '10 min', 'A double. Bring snacks.'],
    [20, '20 min', 'The overnight. Somebody is going to need a new transmission.'],
  ]],
  ['weather', 'Weather', [
    ['random', 'Randomized', 'Check the forecast when you get there. About one night in three, it storms.'],
    ['storm', 'Stormy', 'Sideways rain, lightning that picks favourites, and gusts that shove you around. Roads go shiny. Lens gets wet.'],
    ['calm', 'Calm', 'Clear skies. Nothing to blame but your driving.'],
  ]],
  ['diff', 'Difficulty', [
    ['easy', 'Easy', 'The rivals are on their lunch break. They miss a lot and forgive more.'],
    ['normal', 'Normal', 'Fair fight. Mostly.'],
    ['hard', 'Hard', 'They aim, they flank, they hold grudges.'],
  ]],
  ['rivals', 'Rivals', [1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n), [
    'One rival. A duel at high noon, but with deep fryers.', 'Two rivals. Somebody gets ganged up on.', 'Three rivals. The classic.',
    'Four rivals. Getting crowded.', 'Five rivals. Wall-to-wall bumper cars.', 'Six rivals. Absolute food court.', 'Seven rivals. Every truck in the county. Pure chaos.'][n - 1]]),
  ],
  ['win', 'Win by', [
    ['wrecks', 'Most wrecks', 'First to the wreck target wins, or whoever has the most when time runs out.'],
    ['last', 'Last truck standing', 'Everyone gets a few lives. Run out and you are scrap. Last one rolling wins.'],
    ['points', 'Most points', 'No wreck target. Hits, stunts, smashed stuff and wrecks all score. Top score at the buzzer wins.'],
  ]],
  ['tod', 'Time of day', [
    ['native', "Lot's own", 'Each lot the way it was built: the school at night, the pier at sunset, the desert at noon.'],
    ['day', 'Day', 'Broad daylight. Everyone can see you coming.'],
    ['sunset', 'Sunset', 'Golden hour, long shadows, everything looks like a postcard right before it explodes.'],
    ['night', 'Night', 'Lights out. Headlights on every truck, and explosions glow for blocks.'],
  ]],
  ['weapons', 'Weapons', [
    ['all', 'All weapons', 'Pick any two off the menu, restock crates on the lot.'],
    ['power', 'Big guns only', 'Rockets, mortars, meatballs, soda geysers, freezer rays, harpoons and saws. No pea-shooters.'],
    ['ram', 'Ramming only', 'No weapons, no specials. Bumpers hit harder, fry oil everywhere. Boost into them.'],
  ]],
];
export const POWER_WEAPONS = ['rocket', 'mortar', 'meatball', 'waffle', 'popper', 'melt', 'soup', 'press', 'soda', 'freeze', 'harpoon', 'saw'];

const DEFAULTS = { time: 5, weather: 'calm', diff: 'normal', rivals: 3, win: 'wrecks', tod: 'native', weapons: 'all' };
export function loadBattle(legacyDiff) {
  let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* none */ }
  const B = { ...DEFAULTS, ...(legacyDiff ? { diff: legacyDiff } : {}), ...saved };
  for (const [key, , opts] of BATTLE_ROWS) if (!opts.some(o => o[0] === B[key])) B[key] = DEFAULTS[key];
  return B;
}
export function saveBattle(B) { persist(KEY, JSON.stringify(B)); }
export function cycleBattle(B, key, dir = 1) {
  const opts = BATTLE_ROWS.find(r => r[0] === key)[2], i = opts.findIndex(o => o[0] === B[key]);
  B[key] = opts[(i + dir + opts.length) % opts.length][0]; saveBattle(B);
}
export const battleOpt = (B, key) => BATTLE_ROWS.find(r => r[0] === key)[2].find(o => o[0] === B[key]);

// what one match plays by: the screen's choices turned into numbers, with the randomized weather rolled now
// A one-off match on your own, Easy or Normal (Pat 2026-12-27). PostHog, Dec 22-27: players won 20 of 81 finished ones, 2 of 26 against
// four rivals or more and 0 of 15 on points. The rivals hit you softer (`you`) and each other softer (`them`, so they don't run away with
// the count), take more from you (`hits`), look at you less often (heat: see story.js HEAT) and need `extra` more wrecks than you to end it; a tie is yours. Hard, the
// Tournament and split screen are as they were.
export const FAIR = { you: .4, them: .5, hits: 1.35, extra: 1, heat: { chase: 1.3, gang: 1 } };
export const fairRules = rules => Object.assign(rules, { fair: FAIR, heat: FAIR.heat });
export function matchRules(B) {
  const t = B.time;
  return {
    timeLimit: t * 60,
    fragLimit: B.win === 'wrecks' ? ({ 3: 4, 5: 5, 10: 8, 20: 12 }[t] || 5) : Infinity,
    lives: B.win === 'last' ? ({ 3: 3, 5: 3, 10: 4, 20: 5 }[t] || 3) : 0,
    win: B.win, weapons: B.weapons, tod: B.tod,
    storm: B.weather === 'storm' || (B.weather === 'random' && Math.random() < .35),
  };
}
