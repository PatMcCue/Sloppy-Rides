// Story mode: a short run of five matches with one driver, picked from the menu or from the results card. Every stop has a
// line from the driver and a goal of its own; meet the goal and the match is won on the spot, however many wrecks anyone has.
// Miss it once and you get another go, miss it twice and the story moves on without you.
//  - STORIES: the stops. Every line and goal here is a PLACEHOLDER: Pat writes the game's words.
//  - StoryRun: one match's goals, polled a few times a second by Game.update; it also says what to point an arrow at.
//  - the save ('sloppy.story'): how far each driver has got. app.js runs the menus and the results card.
import * as THREE from 'three';
import { persist } from './cloudsave.js';
import { pops } from './hitfx.js';

// goal kinds: wrecks (n), smash (names, n: whoever knocks them down), wreck (id, n: a rival by name), dish, boost (n boost rams),
// air (n landed jumps), points (most points when the clock runs out). A stop with `first: n` and no goals is a plain race to n wrecks. `cast` = rivals who must be there, the rest are drawn from the roster.
export const STORIES = [
  { id: 'jefe', name: 'Who said mild?', about: 'Somebody told the whole county his salsa was mild. Ramón wants a name.', stops: [
    { lot: 'railyard', starter: true, secs: 120, rivals: 3, line: 'Somebody in this county said "mild." I start here.', say: 'Wreck the most trucks. First to 3 wins', goals: [] },
    { lot: 'school', secs: 120, rivals: 3, line: 'The potato saw everything. The potato is not talking.', say: 'Knock down Spuddy and wreck a truck', goals: [{ kind: 'smash', names: ['Spuddy the mascot'], n: 1, label: 'Spuddy' }, { kind: 'wrecks', n: 1, label: 'Wrecks' }] },
    { lot: 'pier', secs: 150, rivals: 3, cast: ['lobster'], line: 'The lobster lady put it in a chowder. She said it "needed help."', say: 'Wreck Big Claw twice', goals: [{ kind: 'wreck', id: 'lobster', n: 2, label: 'Big Claw' }] },
    { lot: 'camp', secs: 180, rivals: 2, callers: 2, line: 'There is a dish by the lake. It is telling the whole county I am mild.', say: 'Smash the Complaint Hotline before it calls in more trucks', goals: [{ kind: 'dish', n: 1, label: 'Hotline' }], dish: { near: [24, 6] } },
    { lot: 'desert', secs: 180, rivals: 2, boss: true, line: 'It was on a form. Line nine. "Salsa: mild." Signed, H. Grimsby.', say: 'Wreck Grimsby', goals: [{ kind: 'wreck', id: 'inspector', n: 1, label: 'Grimsby' }] },
  ] },
  { id: 'glaze', name: 'One more bout', about: 'The county condemned her roller rink. Tamika is lacing up again.', stops: [
    { lot: 'school', first: 3, secs: 120, rivals: 3, line: 'Sign says no donuts in the lot. Watch me.', say: 'Wreck the most trucks. First to 3 wins', goals: [] },
    { lot: 'lake', secs: 120, rivals: 3, line: 'They said get back on skates. This is close enough.', say: 'Flatten 8 ice shacks', goals: [{ kind: 'smash', names: ['Ice shack'], n: 8, label: 'Ice shacks' }] },
    { lot: 'railyard', secs: 150, rivals: 4, line: 'A jammer scores by going through people. Remember that.', say: 'Land 5 boost rams', goals: [{ kind: 'boost', n: 5, label: 'Boost rams' }] },
    { lot: 'stadium', secs: 120, rivals: 4, line: 'Eight thousand fans. I have played smaller rooms and louder ones.', say: 'Score the most points before the horn', goals: [{ kind: 'points', label: 'Most points' }] },
    { lot: 'pier', secs: 180, rivals: 2, boss: true, line: 'He is the one who condemned my rink. Lace up, Harold.', say: 'Wreck Grimsby twice', goals: [{ kind: 'wreck', id: 'inspector', n: 2, label: 'Grimsby' }] },
  ] },
  { id: 'habana', name: 'She said left', about: 'Rafa and Yoli are late to cater a party. He drives, she navigates.', stops: [
    { lot: 'pier', secs: 150, rivals: 4, line: 'Yoli: I said left. Rafa: Left is the ocean.', say: 'Wreck 4 trucks', goals: [{ kind: 'wrecks', n: 4, label: 'Wrecks' }] },
    { lot: 'rally', secs: 150, rivals: 4, line: 'Yoli: It is a shortcut. Rafa: It is a hill.', say: 'Land 4 jumps', goals: [{ kind: 'air', n: 4, label: 'Jumps' }] },
    { lot: 'desert', secs: 150, rivals: 4, line: 'Rafa: I will ask for directions. Yoli: You will not.', say: 'Blow up 3 gas pumps and wreck 2 trucks', goals: [{ kind: 'smash', names: ['Gas pump'], n: 3, label: 'Gas pumps' }, { kind: 'wrecks', n: 2, label: 'Wrecks' }] },
    { lot: 'campus', secs: 180, rivals: 4, cast: ['greekish'], line: 'Yoli: Dale says he knows the way. Rafa: Dale is from North Dakota.', say: 'Wreck Greekish 3 times', goals: [{ kind: 'wreck', id: 'greekish', n: 3, label: 'Greekish' }] },
    { lot: 'drivein', secs: 240, rivals: 1, callers: 2, boss: true, line: 'Yoli: We are here! Rafa: Who invited the inspector?', say: 'Smash the Complaint Hotline and wreck Grimsby', goals: [{ kind: 'dish', n: 1, label: 'Hotline' }, { kind: 'wreck', id: 'inspector', n: 1, label: 'Grimsby' }], dish: { near: [0, 10] } },
  ] },
];
export const storyOf = id => STORIES.find(s => s.id === id);
// Each story is tougher than the one before it, and opens when that one is finished (Pat 2026-12-22: the first was "a little too easy", fine
// for a first). skill = added to the rivals' aim, nerve and how hard they hit you (game.js skillBoost); boss = Grimsby's armour (damage taken,
// lower is tougher; the Tournament's is his own); chase = how much closer you look to a rival choosing a target; gang = how many go for you at once
const HEAT = [{ skill: -.14, boss: .62, chase: .9, gang: 2 }, { skill: .02, boss: .56, chase: .75, gang: 2 }, { skill: .14, boss: .5, chase: .6, gang: 3 }];
export const heatOf = id => HEAT[Math.min(HEAT.length - 1, STORIES.findIndex(s => s.id === id))];
export const storyOpen = id => { const i = STORIES.findIndex(s => s.id === id); return i <= 0 || storyAt(id).done || storyAt(STORIES[i - 1].id).done; };
export const storiesDone = () => STORIES.every(s => storyAt(s.id).done);
// finishing a first story opens the first of these that's still sealed, a second one the next; finishing them all brings in Grimsby (app.js)
export const PRIZES = ['curry', 'brunch'];

// ---------- the save: { jefe: { stop: next stop to play, best: ['won' | 'missed', ...], done: true } } ----------
const KEY = 'sloppy.story';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
export const storyAt = id => { const s = load()[id] || {}; return { stop: s.stop || 0, best: s.best || [], done: !!s.done }; };
export function saveStory(id, s) { const all = load(); all[id] = s; persist(KEY, JSON.stringify(all)); }
// a stop is over: won or missed. Returns the save after it
export function clearStop(id, k, won) {
  const s = storyAt(id), last = storyOf(id).stops.length - 1;
  if (won || s.best[k] !== 'won') s.best[k] = won ? 'won' : 'missed';
  if (k === last) { if (won) { s.done = true; s.stop = 0; } else s.stop = last; } else s.stop = k + 1;
  saveStory(id, s); return s;
}

const ASSIST = 30; // a rival you took this much health off counts as yours even if somebody else lands the last hit
export class StoryRun {
  constructor(g, stop) {
    this.g = g; this.stop = stop; this.t = 0; this.wrecked = {}; this.rams = 0; this.jumps = 0; this.goals = stop.goals.map(o => ({ ...o, have: 0 }));
    for (const o of this.goals) if (o.kind === 'smash') o.props = g.breakables.filter(b => o.names.includes(b.name));
    this.marks = [];
  }
  // game.js reports these two as they happen
  dealt(victim, lost) { victim.mine = (victim.mine || 0) + lost; }
  onWreck(f, killer) { if (f.human) return; if (killer?.human || (f.truck?.mine || 0) >= ASSIST) this.wrecked[f.char.id] = (this.wrecked[f.char.id] || 0) + 1; }
  count(o) {
    const g = this.g;
    if (o.kind === 'wrecks') return g.player.kills;
    if (o.kind === 'smash') return o.props.reduce((n, b) => n + (b.scored || b.broken ? 1 : 0), 0);
    if (o.kind === 'wreck') return this.wrecked[o.id] || 0;
    if (o.kind === 'boost') return this.rams;
    if (o.kind === 'air') return this.jumps;
    if (o.kind === 'dish') return g.dish?.down ? 1 : 0;
    return 0;
  }
  tick(dt) {
    const g = this.g; if ((this.t -= dt) > 0 || g.over) { if (g.over) this.marks.length = 0; return; } this.t = .2;
    for (const o of this.goals) {
      if (o.kind === 'points') continue; const was = o.have; o.have = Math.min(o.n, this.count(o));
      if (o.have > was && o.n > 1 && o.have < o.n) g.say(`${o.label}: ${o.have} of ${o.n}`, 2.4, '#ffc23a', 3);
    }
    if (this.goals.length && this.goals.every(o => o.kind !== 'points' && o.have >= o.n)) { this.met = true; g.end(g.player); g.over.pos = (g.dish?.down ? g.dish.pos : g.player.truck.center()).clone(); return; }
    this.point();
  }
  // out of time (Game.update): the goal wasn't met, so the best of the rivals takes it. Points stops are decided on points
  timeUp() { return this.goals.some(o => o.kind !== 'points') ? this.g.standings().find(f => !f.human) : this.g.leader(); }
  // what still needs hitting: the nearest two props, the named rival, the dish. hitfx.js and the radar draw them
  point() {
    const g = this.g, me = g.player.truck.center(), out = [];
    for (const o of this.goals) {
      if (o.have >= o.n) continue;
      if (o.kind === 'smash') for (const b of o.props.filter(b => !b.scored && !b.broken).map(b => ({ b, d: b.center().distanceTo(me) })).sort((a, b) => a.d - b.d).slice(0, 2)) { const p = b.b.center(); p.y += Math.min(6, b.b.radius * .8) + 1; out.push({ at: () => p, label: o.label === 'Ice shacks' ? 'Ice shack' : o.label }); }
      if (o.kind === 'wreck') for (const f of g.fighters) if (f.char.id === o.id && f.truck && !f.truck.dead && !f.away) out.push({ at: () => f.truck.center().setY(f.truck.center().y + 3.2), label: o.label, hp: () => f.truck.integrity / 100 });
      if (o.kind === 'air') { // the next kicker ahead: ones you've just been over, or are past, wait their turn
        const j = (g.jumps || []).map(j => ({ j, d: Math.hypot(j.x - me.x, j.z - me.z) + ((me.x - j.x) * j.dir.x + (me.z - j.z) * j.dir.z > -5 ? 400 : 0) })).sort((a, b) => a.d - b.d)[0]?.j;
        if (j) { const p = new THREE.Vector3(j.x, g.heightAt(j.x, j.z) + 4.5, j.z); out.push({ at: () => p, label: 'Jump', run: j.dir }); }
      }
      if (o.kind === 'dish' && g.dish) out.push({ at: () => g.dish.top, label: o.label, hp: () => g.dish.br.hp / g.dish.br.max });
    }
    this.marks = out; pops.marks = out;
  }
  get text() { return this.goals.map(o => o.kind === 'points' ? 'most points wins' : o.n > 1 ? `${o.label} ${o.have} of ${o.n}` : this.goals.length > 1 ? `${o.label}${o.have ? ' ✓' : ''}` : `${o.kind === 'dish' ? 'smash' : 'wreck'} ${o.kind === 'dish' ? 'the ' : ''}${o.label}`).join(' · '); }
}
