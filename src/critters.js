// Scavengers: in the woods, now and then, a wreck draws a visitor. A grizzly, a wolf or a fox comes out of the trees,
// noses up to the burnt-out truck and starts pulling at it, and bolts the moment a live truck comes near.
// They are never hurt: anything that gets close, they get out of the way of.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from './shape.js';
import { toon, addOutline } from './kit.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const out = (m, w = .02) => { m.castShadow = true; addOutline(m, w); return m; };

// Each animal: a body group with legs that swing, a head that can dip, a tail that wags. Units are metres; +z is forward.
const KINDS = {
  bear: { name: 'A grizzly', len: 2.1, speed: 2.6, run: 8, col: '#5a3a22', dark: '#3a2414', light: '#8a6038', line: ['A grizzly wandered over to the wreck.', 'Bear. Bear! Big bear.', 'A grizzly is checking the wreck for snacks.'] },
  wolf: { name: 'A wolf', len: 1.4, speed: 3.2, run: 10, col: '#7a7a7e', dark: '#3a3a3e', light: '#c8c4bc', line: ['A wolf slunk out of the pines.', 'Something with yellow eyes is circling the wreck.', 'A wolf is sniffing the wreck.'] },
  fox: { name: 'A fox', len: .9, speed: 3.4, run: 11, col: '#c8561a', dark: '#2a1a14', light: '#f4ece0', line: ['A fox came to see what smells like fries.', 'A fox is stealing a hot dog off the wreck.', 'Fox. Tiny. Brave. Hungry.'] },
};

function build(kind) {
  const K = KINDS[kind], s = K.len, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const fur = toon(K.col), dark = toon(K.dark), light = toon(K.light);
  const legs = [], parts = {};
  if (kind === 'bear') {
    body.position.y = .62 * s;
    const torso = out(new THREE.Mesh(new Ball(.5 * s, 18, 12), fur)); torso.scale.set(.78, .72, 1.15); body.add(torso);
    const hump = out(PO(new THREE.Mesh(new Ball(.3 * s, 14, 10), fur), 0, .22 * s, .2 * s)); hump.scale.set(1, .7, 1.1); body.add(hump);
    const head = new THREE.Group(); head.position.set(0, .12 * s, .58 * s); body.add(head); parts.head = head;
    head.add(out(PO(new THREE.Mesh(new Ball(.2 * s, 14, 10), fur), 0, 0, 0)));
    const snout = out(PO(new THREE.Mesh(new Ball(.11 * s, 12, 8), toon(K.light)), 0, -.04 * s, .18 * s)); snout.scale.set(1, .85, 1.4); head.add(snout);
    head.add(PO(new THREE.Mesh(new Ball(.04 * s, 8, 6), dark), 0, -.01 * s, .32 * s));
    for (const sd of [-1, 1]) { head.add(out(PO(new THREE.Mesh(new Ball(.065 * s, 10, 8), fur), sd * .13 * s, .15 * s, -.02 * s))); head.add(PO(new THREE.Mesh(new Ball(.025 * s, 8, 6), dark), sd * .08 * s, .05 * s, .15 * s)); }
    for (const [lx, lz] of [[-.2, .3], [.2, .3], [-.22, -.3], [.22, -.3]]) { const l = new THREE.Group(); l.position.set(lx * s, -.1 * s, lz * s); body.add(l); const m = out(PO(new THREE.Mesh(new Cyl(.1 * s, .085 * s, .52 * s, 10), fur), 0, -.24 * s, 0)); l.add(m); l.add(PO(new THREE.Mesh(new Box(.2 * s, .06 * s, .24 * s), dark), 0, -.5 * s, .03 * s)); legs.push(l); }
    const tail = new THREE.Group(); tail.position.set(0, .05 * s, -.56 * s); body.add(tail); tail.add(PO(new THREE.Mesh(new Ball(.06 * s, 8, 6), fur), 0, 0, 0)); parts.tail = tail;
  } else { // canids: wolf and fox share a build, the fox is redder, smaller and fluffier at the tail
    const fox = kind === 'fox'; body.position.y = fox ? .32 : .62;
    const torso = out(new THREE.Mesh(new THREE.CapsuleGeometry(.16 * s, .45 * s, 6, 14).rotateX(Math.PI / 2), fur)); torso.scale.set(1, fox ? .95 : 1.05, 1); body.add(torso);
    const chest = out(PO(new THREE.Mesh(new Ball(.15 * s, 12, 8), light), 0, -.04 * s, .26 * s)); chest.scale.set(.9, 1, .8); body.add(chest);
    const head = new THREE.Group(); head.position.set(0, .14 * s, .42 * s); body.add(head); parts.head = head;
    head.add(out(PO(new THREE.Mesh(new Ball(.12 * s, 12, 10), fur), 0, 0, 0)));
    const snout = out(PO(new THREE.Mesh(new Cone(.07 * s, .24 * s, 10).rotateX(Math.PI / 2), fox ? light : fur), 0, -.03 * s, .17 * s)); head.add(snout);
    head.add(PO(new THREE.Mesh(new Ball(.025 * s, 8, 6), dark), 0, -.02 * s, .29 * s));
    for (const sd of [-1, 1]) { const ear = out(PO(new THREE.Mesh(new Cone(.05 * s, (fox ? .16 : .13) * s, 6), fur), sd * .07 * s, .13 * s, -.02 * s)); ear.rotation.z = -sd * .25; head.add(ear); head.add(PO(new THREE.Mesh(new Ball(.018 * s, 8, 6), toon('#e8c020')), sd * .055 * s, .04 * s, .09 * s)); }
    for (const [lx, lz] of [[-.08, .24], [.08, .24], [-.08, -.24], [.08, -.24]]) { const l = new THREE.Group(); l.position.set(lx * s, -.06 * s, lz * s); body.add(l); l.add(out(PO(new THREE.Mesh(new Cyl(.04 * s, .03 * s, .4 * s, 8), fur), 0, -.18 * s, 0), .012)); l.add(PO(new THREE.Mesh(new Cyl(.033 * s, .03 * s, .12 * s, 8), fox ? dark : fur), 0, -.36 * s, 0)); legs.push(l); }
    const tail = new THREE.Group(); tail.position.set(0, .06 * s, -.42 * s); tail.rotation.x = fox ? -2.2 : -2.5; body.add(tail); parts.tail = tail;
    const tm = out(PO(new THREE.Mesh(new Ball(.1 * s, 12, 8), fur), 0, .22 * s, 0)); tm.scale.set(fox ? 1.1 : .8, fox ? 2.6 : 2.4, fox ? 1.1 : .8); tail.add(tm);
    tail.add(PO(new THREE.Mesh(new Ball(.07 * s, 10, 8), fox ? light : dark), 0, .46 * s, 0));
  }
  root.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; m.userData.noBake = true; });
  return { root, body, legs, ...parts };
}

// a level's onWreck hook calls this; chance of a visitor, one at a time
export function maybeScavenger(g, truck, chance = .1, kinds = ['bear', 'wolf', 'fox']) {
  if (!truck || Math.random() > (g.scavengerChance ?? chance) || (g.critters || []).some(c => !c.gone)) return null;
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  if (kind === 'vulture') { const n = 2 + Math.floor(Math.random() * 2); for (let i = 0; i < n; i++) vulture(g, truck, i); return true; }
  return scavenger(g, truck, kind);
}

// ---------- vultures: they find you from the sky ----------
// a kettle of two or three circles high over the wreck, spirals down, lands round it and hops in to pick at it.
// Anything moving close and they lumber off, flapping hard.
function vultureModel() {
  const root = new THREE.Group(), blk = toon('#1e1a1c'), brown = toon('#3a2e2a'), red = toon('#c8564a'), bone = toon('#e8dcc0');
  const body = new THREE.Group(); body.position.y = .55; root.add(body);
  const torso = out(new THREE.Mesh(new Ball(.28, 14, 10), blk)); torso.scale.set(.85, .8, 1.35); body.add(torso);
  const ruff = out(PO(new THREE.Mesh(new Ball(.15, 10, 8), toon('#5a4a44')), 0, .1, .26)); body.add(ruff);
  const head = new THREE.Group(); head.position.set(0, .2, .36); body.add(head);
  const neck = PO(new THREE.Mesh(new Cyl(.04, .05, .2, 8), red), 0, -.03, 0); neck.rotation.x = .6; head.add(neck);
  head.add(out(PO(new THREE.Mesh(new Ball(.075, 10, 8), red), 0, .06, .06)));
  const beak = PO(new THREE.Mesh(new Cone(.03, .1, 6).rotateX(Math.PI / 2), bone), 0, .05, .16); head.add(beak);
  const wings = [-1, 1].map(sd => { const w = new THREE.Group(); w.position.set(sd * .2, .08, 0); body.add(w);
    const inner = out(PO(new THREE.Mesh(new Box(.6, .04, .38, 2, 1, 2, { r: .02 }), brown), sd * .3, 0, 0)); w.add(inner);
    const tip = new THREE.Group(); tip.position.set(sd * .6, 0, 0); w.add(tip);
    tip.add(out(PO(new THREE.Mesh(new Box(.5, .03, .3, 2, 1, 2, { r: .015 }), blk), sd * .25, 0, -.03)));
    for (let k = 0; k < 4; k++) tip.add(PO(new THREE.Mesh(new Box(.16, .015, .05), blk), sd * (.55 + .02 * k), 0, .1 - k * .08)); // fingered primaries
    return { w, tip, sd }; });
  const tail = out(PO(new THREE.Mesh(new Box(.22, .03, .25), blk), 0, -.02, -.42)); body.add(tail);
  const legs = [-1, 1].map(sd => { const l = PO(new THREE.Mesh(new Cyl(.02, .02, .35, 5), toon('#c8b8a0')), sd * .08, .2, 0); root.add(l); return l; });
  root.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; m.userData.noBake = true; });
  return { root, body, head, wings, legs };
}
function vulture(g, truck, i) {
  const A = vultureModel(), c = { kind: 'vulture', A, truck, state: 'circle', t: -i * 1.3, ang: Math.random() * 6.28 + i * 2.1, r: 9 + i * 2, alt: 18 + i * 3, gone: false };
  const at = truck.body.position; A.root.position.set(at.x + Math.cos(c.ang) * c.r, (g.heightAt(at.x, at.z) || 0) + c.alt, at.z + Math.sin(c.ang) * c.r); g.add(A.root);
  (g.critters || (g.critters = [])).push(c);
  if (!g.critterTick) { g.critterTick = true; (g.tickers || (g.tickers = [])).push(dt => { for (const k of g.critters) if (!k.gone) tick(g, k, dt); }); }
  if (!i && g.player?.truck && g.player.truck.center().distanceTo(at) < 90) g.say(['Vultures. Of course there are vultures.', 'Something is circling the wreck.', 'The buzzards have spotted dinner.'][Math.floor(Math.random() * 3)], 3);
  return c;
}
function tickVulture(g, c, dt) {
  const A = c.A, p = A.root.position, w = c.truck.body.position, gy = g.heightAt(w.x, w.z) || 0; c.t += dt;
  const flap = (amp, sp) => { for (const k of A.wings) { const f = Math.sin(c.t * sp) * amp; k.w.rotation.z = k.sd * f; k.tip.rotation.z = k.sd * f * .6; } };
  if (c.state !== 'flee') { for (const t of g.trucks) { if (t.dead || t === c.truck) continue; const tp = t.body.position; if (Math.hypot(tp.x - p.x, tp.z - p.z) < 10 && p.y < gy + 4) { c.state = 'flee'; c.fleeT = c.t + 8; c.fleeFrom = tp.clone(); break; } } if (!c.truck.body?.world) { c.state = 'flee'; c.fleeT = c.t + 8; c.fleeFrom = w.clone(); } }
  if (c.state === 'circle') { // soaring: wings flat and still, tilted into the turn, spiralling down
    c.ang += dt * (6 / c.r); c.alt = Math.max(3, c.alt - dt * (c.t > 0 ? 1.4 : 0));
    p.set(w.x + Math.cos(c.ang) * c.r, gy + c.alt, w.z + Math.sin(c.ang) * c.r); A.root.rotation.set(0, -c.ang, 0); A.body.rotation.z = -.35; flap(.06, 2);
    for (const l of A.legs) l.visible = false;
    if (c.alt <= 3.2) { c.state = 'land'; c.spot = V(w.x + Math.cos(c.ang) * 2.4, 0, w.z + Math.sin(c.ang) * 2.4); }
  } else if (c.state === 'land') {
    const d = V(c.spot.x - p.x, 0, c.spot.z - p.z), dist = d.length(); const ty = (g.heightAt(c.spot.x, c.spot.z) || 0);
    p.addScaledVector(d.normalize(), Math.min(dist, dt * 4)); p.y += (ty - p.y) * Math.min(1, dt * 2.5); A.root.rotation.y = Math.atan2(w.x - p.x, w.z - p.z); A.body.rotation.z *= .9; flap(.9, 14);
    if (dist < .2 && p.y < ty + .15) { c.state = 'eat'; c.eatT = 0; for (const l of A.legs) l.visible = true; }
  } else if (c.state === 'eat') { // hop, peck, mantle the wings, hop again
    c.eatT += dt; const ty = g.heightAt(p.x, p.z) || 0, hop = Math.max(0, Math.sin(c.eatT * 1.7 + c.ang)) > .97;
    A.root.rotation.y = Math.atan2(w.x - p.x, w.z - p.z) + Math.sin(c.eatT * .8) * .4;
    const peck = Math.max(0, Math.sin(c.eatT * 7 + c.ang * 3)); A.head.rotation.x = .3 + peck * .7; A.body.rotation.x = .25 + peck * .15;
    if (hop) { p.y = ty + .25; const d = V(w.x - p.x, 0, w.z - p.z); if (d.length() > 1.4) p.addScaledVector(d.normalize(), dt * 2); flap(.7, 16); } else { p.y += (ty - p.y) * .3; for (const k of A.wings) { k.w.rotation.z = k.sd * -.25; k.tip.rotation.z = k.sd * .3; } }
    if (Math.random() < dt * .3) sfx.growl?.(p.clone().setY(p.y + .6), 'vulture');
  } else { // flee: labouring flaps, climbing away
    const f = c.fleeFrom || w, d = V(p.x - f.x, 0, p.z - f.z).normalize();
    p.addScaledVector(d, dt * 7); p.y += dt * 4; A.root.rotation.y = Math.atan2(d.x, d.z); A.body.rotation.x = -.2; flap(1.1, 12); for (const l of A.legs) l.visible = false;
    if (c.t > c.fleeT) { g.S.remove(A.root); c.gone = true; }
  }
}

export function scavenger(g, truck, kind) {
  const K = KINDS[kind], A = build(kind), at = truck.body.position, h = g.heightAt;
  // come in from the edge of the nearest woods: a point ~30 m away, on the side away from other trucks
  let best = null, bestD = -1;
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = V(at.x + Math.cos(a) * 30, 0, at.z + Math.sin(a) * 30); if (Math.abs(p.x) > (g.bounds?.x || 120) || Math.abs(p.z) > (g.bounds?.z || 90)) continue; const d = Math.min(99, ...g.trucks.filter(t => t !== truck && !t.dead).map(t => t.body.position.distanceTo(V(p.x, t.body.position.y, p.z)))); if (d > bestD) { bestD = d; best = p; } }
  if (!best) return null;
  A.root.position.set(best.x, h(best.x, best.z), best.z); g.add(A.root);
  const c = { kind, A, truck, state: 'approach', t: 0, step: rnd(0, 6), yaw: 0, gone: false, speed: K.speed, eatT: 0, fleeFrom: null, said: false };
  (g.critters || (g.critters = [])).push(c);
  if (!g.critterTick) { g.critterTick = true; (g.tickers || (g.tickers = [])).push(dt => { for (const k of g.critters) if (!k.gone) tick(g, k, dt); }); }
  return c;
}

function tick(g, c, dt) {
  if (c.kind === 'vulture') return tickVulture(g, c, dt);
  const K = KINDS[c.kind], A = c.A, p = A.root.position, h = g.heightAt; c.t += dt;
  const wreckAlive = !!c.truck.body?.world; // until the wreck is towed away (disposed)
  const target = c.truck.body.position;
  // anything alive and moving nearby scares it off
  if (c.state !== 'flee') {
    for (const t of g.trucks) { if (t.dead || t === c.truck) continue; const tp = t.body.position, d = Math.hypot(tp.x - p.x, tp.z - p.z); if (d < (c.kind === 'bear' ? 8 : 12) && Math.hypot(t.body.velocity.x, t.body.velocity.z) > 2.5 || d < 4) { c.state = 'flee'; c.fleeFrom = t; c.speed = K.run; growl(c, p); break; } }
    if (!wreckAlive) { c.state = 'flee'; c.speed = K.run * .6; }
  }
  let move = 0, want = c.yaw;
  if (c.state === 'approach') {
    const dx = target.x - p.x, dz = target.z - p.z, d = Math.hypot(dx, dz);
    want = Math.atan2(dx, dz);
    if (d > K.len * 1.6 + 1.3) move = K.speed; else { c.state = 'eat'; c.eatT = 0; }
    if (!c.said && d < 20) { c.said = true; if (g.player?.truck && g.player.truck.center().distanceTo(p) < 70) g.say(K.line[Math.floor(Math.random() * K.line.length)], 3); }
  } else if (c.state === 'eat') {
    const dx = target.x - p.x, dz = target.z - p.z; want = Math.atan2(dx, dz); c.eatT += dt;
    // nose down, tug, chew; the bear rears up once and has a look round
    const tug = Math.max(0, Math.sin(c.eatT * (c.kind === 'fox' ? 6 : 3.5)));
    A.head.rotation.x = .55 + tug * .25; A.body.position.z = -tug * .06 * K.len;
    if (c.kind === 'bear' && c.eatT > 4 && c.eatT < 6.2) { const k = Math.sin((c.eatT - 4) / 2.2 * Math.PI); A.body.rotation.x = -k * 1.0; A.head.rotation.x = -.3 * k; if (!c.roared && k > .8) { c.roared = true; growl(c, p, true); } }
    else A.body.rotation.x = 0;
    if (Math.random() < dt * .8) g.fx.emit('dust', V(target.x + rnd(-.5, .5), h(target.x, target.z) + .4, target.z + rnd(-.5, .5)), { vel: V(rnd(-1, 1), rnd(.5, 1.5), rnd(-1, 1)), size: .2, grow: .6, life: .6, tint: '#5a4a3a' });
    if (Math.random() < dt * .25) growl(c, p);
  } else { // flee: away from what scared it, then gone
    const f = c.fleeFrom?.body.position || target; want = Math.atan2(p.x - f.x, p.z - f.z); move = c.speed;
    A.head.rotation.x *= .9; A.body.rotation.x *= .9; A.body.position.z *= .9;
    if (c.t > (c.fleeT || (c.fleeT = c.t + 7))) { g.S.remove(A.root); c.gone = true; return; }
  }
  // turn and walk
  let dy = want - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += Math.sign(dy) * Math.min(Math.abs(dy), dt * (c.state === 'flee' ? 6 : 2.5));
  if (move) { p.x += Math.sin(c.yaw) * move * dt; p.z += Math.cos(c.yaw) * move * dt; }
  p.y = h(p.x, p.z); A.root.rotation.y = c.yaw;
  // legs: a walk, or a bounding run when it's fleeing
  c.step += dt * (move ? move * (c.kind === 'bear' ? 2.6 : 3.8) / K.len : 0);
  const gait = c.state === 'flee' ? .8 : .45;
  A.legs.forEach((l, i) => { l.rotation.x = move ? Math.sin(c.step + (i === 0 || i === 3 ? 0 : Math.PI) + (c.state === 'flee' && i > 1 ? .9 : 0)) * gait : l.rotation.x * .85; });
  if (move) { A.body.position.y += (((c.kind === 'bear' ? .62 * K.len : c.kind === 'fox' ? .32 : .62) + Math.abs(Math.sin(c.step)) * .04 * K.len * (c.state === 'flee' ? 2.5 : 1)) - A.body.position.y) * .5; if (c.state === 'approach') A.head.rotation.x = .15 + Math.sin(c.step * 2) * .05; }
  if (A.tail) A.tail.rotation.z = Math.sin(c.t * (c.state === 'eat' ? 9 : 4)) * (c.kind === 'bear' ? .2 : .35);
}

function growl(c, p, big) { (sfx.growl || (() => {}))(p.clone().setY(p.y + 1), c.kind, big); }
