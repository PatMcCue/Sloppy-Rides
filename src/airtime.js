// Air time: jump something and land it, and a little ink stamp says how long you flew and what it paid (Pat 2026-12-22).
// More air pays more. Flips, full spins and flying over a rival add to it; coming down on the roof pays half.
// Getting blown up doesn't count: you have to drive off something. game.js ticks it, hitfx.js draws the stamp (`air`).
import { sfx } from './audio.js';
import { pops } from './hitfx.js';

export const AIR = {
  min: .45,     // seconds of flight worth mentioning (suspension hops and kerbs are under this)
  speed: 6,     // how fast you have to leave the ground, m/s
  ramp: .3,     // a story's marked ramps count from here: that's cruising speed, no boost needed (story.js offRamp)
  clear: 1.65,  // truck centre this far off the ground = flying (it rests at about 1.25)
  tiers: [0, .75, 1.2, 1.8], // seconds where the messages (and the stamp) step up: hop, good, big, huge
  pay: 100, curve: 1.6,     // points = pay x seconds ^ curve: .6 s = 45, 1 s = 100, 1.5 s = 190, 2.3 s = 380
  flip: 100, spin: 75, over: 50,
};

// Pat: everything the stamp can say is here. Each list is dealt like a deck: no repeats until it runs out.
export const AIR_LINES = {
  hop: ['Light and fluffy', 'Hop to go', 'Slightly airborne', 'Speed bump special', 'Small lift, no tip'],
  good: ['In-flight meal', 'Meals off wheels', 'Order up!', 'Free-range truck', 'Airmail delivery', 'Shaken, not spilled'],
  big: ['Air fryer', 'Cleared for takeout', 'Frequent fryer', 'Tray tables up', 'Now serving clouds', 'Flying saucer'],
  huge: ['Low Earth order', 'Houston, we have lunch', 'Sky-high prices', 'Dinner with a view', 'The soup is in orbit'],
  flip: ['Over easy', 'Pancake flip', 'Flipped like a burger', 'Apple turnover'],
  spin: ['Curly fry', 'Salad spinner', 'Rotisserie style'],
  over: ['Flyover special', 'Overhead costs', 'Went over their heads'],
  bail: ['Upside-down cake', 'Open-faced sandwich', 'Dropped the order', 'Wrong side down'],
};
const decks = {};
function deal(kind) {
  let d = decks[kind];
  if (!d?.length) { const last = d?.last; d = decks[kind] = AIR_LINES[kind].slice(); for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } if (d.length > 1 && d[d.length - 1] === last) d.reverse(); }
  const s = d.pop(); d.last = s; return s;
}
export const airPoints = t => Math.round(AIR.pay * t ** AIR.curve / 5) * 5;
const TURN = Math.PI * 2 * .85; // most of the way round counts: the suspension finishes it

export function airTick(g, f, dt) {
  const t = f.truck; if (!t) return;
  const s = f.air?.truck === t ? f.air : (f.air = { truck: t, wheelsT: -9, fly: null }), b = t.body, p = b.position, v = b.velocity;
  if (t.dead || t.dunk || g.hold || g.over) { // (a hop out of a hole in the lake is no jump)
    s.fly = null; return; }
  if (t.contacts >= 2) s.wheelsT = g.time;
  const run = f.human && g.story?.air ? g.story : null, ramp = run?.offRamp(t, s.fly); // a story stop that counts jumps: every try gets an answer, landed or not
  let a = s.fly;
  if (!a) {
    if (t.contacts || g.time - s.wheelsT > .15 || t.righting || !ramp && (t.ghost > 0 || t.time - (t.lastKnockT ?? -9) < .6 || Math.hypot(v.x, v.z) < AIR.speed)) return;
    a = s.fly = { t: 0, down: 0, pitch: 0, roll: 0, yaw: 0, over: null, rescued: t.rescued, ghost: t.ghost, from: { x: p.x, y: p.y, z: p.z } };
  }
  if (t.rescued !== a.rescued || (t.ghost > (a.ghost || 0) && !t.righting)) { s.fly = null; if (ramp) run.missed('Towed', 'Never landed · go again'); return; } // towed or put back on the road: that wasn't a landing
  const high = !t.contacts && !t.righting && p.y - (g.groundAt(p.x, p.z, p.y) ?? 0) > AIR.clear && v.length() > 3;
  const up = t.up().y;
  if (!t.contacts && !a.down) { // turning, in the truck's own axes
    const w = b.angularVelocity, q = b.quaternion.inverse().vmult(w); a.pitch += q.x * dt; a.yaw += q.y * dt; a.roll += q.z * dt;
  }
  if (high) {
    a.t += dt; a.down = 0;
    if (f.human) for (const r of g.fighters) if (r !== f && r.truck && !r.truck.dead) { const c = r.truck.body.position; if (p.y - c.y > 1.6 && Math.hypot(p.x - c.x, p.z - c.z) < 2.6) a.over = r; }
    return;
  }
  // still leaving the ramp, or down: give it a beat to settle before calling it
  a.down += dt; const flat = up > .6 && t.contacts >= 2;
  const min = ramp ? AIR.ramp : AIR.min;
  if (a.t < min) { if (a.down > .3) { s.fly = null; if (run && (ramp || a.t > .25 && !(g.time - run.told < 3))) run.missed('Not enough air', `${a.t.toFixed(2)} of ${min.toFixed(2)} sec · hit it faster, or boost`); } return; }
  if (!flat && !t.righting && a.down < 1.2) return;
  if (flat && a.down < .12) return;
  s.fly = null; landed(g, f, a, flat);
}

function landed(g, f, a, flat) {
  const flips = Math.floor((Math.max(Math.abs(a.pitch), Math.abs(a.roll)) + Math.PI * 2 - TURN) / (Math.PI * 2)), spins = Math.floor((Math.abs(a.yaw) + Math.PI * 2 - TURN) / (Math.PI * 2));
  let tier = 0; AIR.tiers.forEach((s, i) => { if (a.t >= s) tier = i; });
  let pts = airPoints(a.t), kind = ['hop', 'good', 'big', 'huge'][tier]; const did = [`${a.t.toFixed(1)} sec air`];
  if (!flat) { pts = Math.max(5, Math.round(pts / 10) * 5); kind = 'bail'; }
  else {
    if (a.over) { pts += AIR.over; kind = 'over'; did.push('over a rival'); }
    if (spins) { pts += AIR.spin * spins; kind = 'spin'; did.push(`${spins * 360}° spin`); }
    if (flips) { pts += AIR.flip * flips; kind = 'flip'; did.push(flips > 1 ? `${flips} flips` : 'flip'); }
  }
  if (!f.human) { if (g.rules.win === 'points') f.score += pts; return; } // rivals only earn it where points decide the match, like props
  g.stampEvent('air', f, null, { t: a.t, flat, from: a.from, to: f.truck.body.position });
  if (g.story) { if (flat) g.story.jumps++; g.story.off = null; g.story.told = g.time; if (g.story.air) did.push(flat ? `Jump ${Math.min(g.story.jumps, g.story.air.n)} of ${g.story.air.n}` : "on the roof doesn't count"); }
  const free = g.rules.free; if (!free) f.score += pts; // flat: no combo multiplier, and it doesn't feed one
  pops.air(deal(kind), did.join(' · '), free ? 0 : pts, tier, f.human - 1);
  sfx.stamp?.(tier);
}
