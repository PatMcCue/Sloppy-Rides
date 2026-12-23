// Things on a lot that go off when you mess with them (Pat 2026-12-22): field goals at the school, the Trading Post's
// fireworks, a train on the pier's coaster, and shoving someone in the Mill Stream. Each feeds a stamp (stamps.js).
// House rules: everything is built with the level, nothing mid-match; what moves goes in g.noBake; no new lights.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, paint } from './kit.js';
import { sfx } from './fx.js';
import { Breakable } from './props.js';
import { V, rnd, pick, bank } from './levels/lkit.js';

export const tick = (g, fn) => { (g.tickers || (g.tickers = [])).push(fn); };
export const keep = (g, o) => { (g.noBake || (g.noBake = [])).push(o); };
const humanNear = (g, p) => { const f = g.nearestFighter(p); return f?.human ? f : null; };

// one coloured piece of a vertex-coloured mesh: merge a list of them with mergeGeometries, draw with toon('#fff', { vc: true })
export const part = (geo, col, x, y, z) => { const q = (geo.index ? geo.toNonIndexed() : geo).translate(x, y, z), c = new THREE.Color(col), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; };

// ---------- school: field goals ----------
// A tall kicker in front of each set of posts throws a truck over the bar from about 14 m/s (a run-up with some boost);
// slower than that you roll over it, and every side can be driven off. posts: [{ br, x, z, from }], from = which side
// the ramp is on (+1: east of the posts). onGood(points) repaints the scoreboard.
const BAR = 3.35, TOP = 9.5, HALF = 2.75;
export function fieldGoals(g, posts, mat, sideMat, onGood) {
  const up = paint(256, 256, (c, w, h) => { c.fillStyle = '#b08a56'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) { c.fillStyle = y / 32 % 2 ? '#a57f4c' : '#b9925e'; c.fillRect(0, y, w, 30); }
    c.strokeStyle = '#ffd21a'; c.lineWidth = 26; for (const y of [70, 140, 210]) { c.beginPath(); c.moveTo(50, y + 34); c.lineTo(w / 2, y - 34); c.lineTo(w - 50, y + 34); c.stroke(); } }), upM = toon('#fff', { map: up });
  const D = 3, H = 2.4, F = 7, len = Math.hypot(F, H);
  for (const p of posts) {
    const x = p.x + p.from * 8.5, yaw = -p.from * Math.PI / 2; bank(g, x, p.z, yaw, { w: 6, d: D, h: H, front: F, back: 5.4, ends: 3.5, mat, sideMat });
    const boards = new THREE.Mesh(new THREE.PlaneGeometry(5.8, len - .2).rotateX(-Math.PI / 2).rotateY(Math.PI).rotateX(-Math.atan2(H, F)), upM); // the arrows point up the slope, at the posts
    boards.position.set(x + p.from * (D + F) / 2, H / 2 + .03, p.z); boards.rotation.y = yaw; boards.receiveShadow = true; g.add(boards);
  }
  const last = new Map();
  tick(g, () => {
    for (const f of g.players) {
      const t = f.truck; if (!t || t.dead) { last.delete(f); continue; }
      const c = t.body.position, q = last.get(f);
      if (q && q.t === t) for (const p of posts) {
        if (p.br.scored || (q.x - p.x) * (c.x - p.x) > 0 || q.x === c.x || Math.abs(c.x - q.x) > 4) continue; // over 4 m in a frame is a respawn
        const u = (p.x - q.x) / (c.x - q.x), y = q.y + (c.y - q.y) * u, z = q.z + (c.z - q.z) * u;
        if (y < BAR || y > TOP || Math.abs(z - p.z) > HALF || t.contacts) continue;
        onGood(3); g.addScore(300, 'FIELD GOAL', V(p.x, y + 1, p.z), f); sfx.cheer(.9); g.say('IT’S GOOD! Three points for the food truck.', 3, '#ffd23a', 2); g.stampEvent('fieldgoal', f);
        for (let i = 0; i < 40; i++) g.fx.emit('spark', V(p.x, rnd(4, 8), p.z + rnd(-3, 3)), { vel: V(rnd(-4, 4), rnd(3, 9), rnd(-5, 5)), size: .45, life: rnd(.9, 1.6), tint: pick(['#ffd21a', '#fff8e8', '#ff5a3a']) });
      }
      last.set(f, { x: c.x, y: c.y, z: c.z, t });
    }
  });
}

// ---------- desert: the Trading Post sells fireworks ----------
// shop = { x, z, w, d, h }. A blast against the building, or fire at it, lights the stock: rockets out of the front, the
// ends and the roof for ten seconds, flying low and going off where they please. Restocked after a while.
const STOCK = [['#ff5a3a', '#ffd84a'], ['#4ac8ff', '#ffffff'], ['#7aff5a', '#fff0a0'], ['#ff6ad0', '#ffd0f0'], ['#ffd21a', '#ff8a2a']];
export function shopFireworks(g, shop) {
  const N = 22, m = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, .16, 1.1, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe8b0', fog: false }), N);
  m.frustumCulled = false; m.castShadow = false; m.userData.noOutline = true; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1), Z = V(0, 0, 1), gone = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < N; i++) m.setMatrixAt(i, gone); g.add(m); keep(g, m);
  const pool = Array.from({ length: N }, () => ({ on: false, p: V(0, 0, 0), v: V(0, 0, 0) })), F = g.shopFire = { state: 'idle', t: 0, gap: 0, by: null, look: 0 };
  const near = (p, pad) => Math.abs(p.x - shop.x) < shop.w / 2 + pad && Math.abs(p.z - shop.z) < shop.d / 2 + pad && p.y < shop.h + pad;
  F.light = by => {
    if (F.state !== 'idle') return; F.state = 'fuse'; F.t = 1.3; F.by = by || null; const at = V(shop.x, 2, shop.z + shop.d / 2);
    sfx.hiss(at); g.say('The Trading Post’s fireworks just caught!', 3, '#ffd84a', 2); if (by?.fighter?.human) g.stampEvent('shopfire', by.fighter);
  };
  F.blast = (p, power, by) => { if (power >= .5 && near(p, 1.5 + power * 2)) F.light(by || humanNear(g, p)?.truck); };
  const pop = (r, hit) => {
    r.on = false; const c = r.cols, small = g.fx.budget < 2000 ? 12 : 26;
    for (let i = 0; i < small; i++) { const s = g.fx.emit('spark', r.p, { vel: V(rnd(-1, 1), rnd(-.6, 1), rnd(-1, 1)).normalize().multiplyScalar(rnd(9, 14)), size: 1.7, grow: .4, life: rnd(.8, 1.4), tint: c[i % 2] }); if (s) { s.grav = 3; s.drag = 1.6; } }
    g.fx.emit('flash', r.p, { size: 4, grow: 10, life: .2, tint: c[0] }); g.fx.light(r.p, new THREE.Color(c[0]).getHex(), 300, .35, 40); sfx.firework(r.p);
    if (hit) g.blastAt(r.p.clone(), .4, null, F.by?.dead ? null : F.by, F.by);
  };
  tick(g, dt => {
    let moved = false;
    for (let i = 0; i < N; i++) {
      const r = pool[i]; if (!r.on) continue; moved = true; r.t += dt;
      r.v.x += rnd(-22, 22) * dt; r.v.z += rnd(-22, 22) * dt; r.v.y += (r.climb - r.v.y) * dt * 2; r.p.addScaledVector(r.v, dt); const gy = g.heightAt(r.p.x, r.p.z) + .5; if (r.p.y < gy) { r.p.y = gy; r.v.y = 2; }
      r.tail += dt * (g.fx.budget < 2000 ? 30 : 75); while (r.tail > 1) { r.tail--; const s = g.fx.emit('spark', V(r.p.x - r.v.x * dt * Math.random(), r.p.y, r.p.z - r.v.z * dt * Math.random()), { vel: V(r.v.x * -.1 + rnd(-1, 1), rnd(-.5, 1), r.v.z * -.1 + rnd(-1, 1)), size: 1, life: rnd(.5, .9), tint: Math.random() < .4 ? '#fff0c0' : r.cols[0] }); if (s) s.bounce = false; }
      let hit = false; for (const t of g.trucks) if (!t.dead && t !== F.by && t.center().distanceToSquared(r.p) < 5) hit = true;
      if (hit || r.t > r.life) pop(r, hit);
      m.setMatrixAt(i, r.on ? M.compose(r.p, q.setFromUnitVectors(Z, r.v.clone().normalize()), one) : gone);
    }
    if (moved) m.instanceMatrix.needsUpdate = true;
    if (F.state === 'idle') { // something burning against the building sets it off too
      if ((F.look += dt) < .5) return; F.look = 0;
      const b = g.breakables.find(b => b.burning && near(b.center(), 1.2)), f = !b && g.fires.find(f => near(f.pos, .8)); if (b || f) { const at = b ? b.center() : f.pos; F.light(humanNear(g, at)?.truck); } return;
    }
    F.t -= dt;
    if (F.state === 'fuse') { if (Math.random() < dt * 40) g.fx.emit('spark', V(shop.x + rnd(-1, 1) * shop.w / 2, rnd(1, 3), shop.z + shop.d / 2 + .3), { vel: V(rnd(-2, 2), rnd(1, 5), rnd(1, 4)), size: .4, life: .6, tint: '#ffe0a0' }); if (F.t <= 0) { F.state = 'show'; F.t = 10; F.gap = 0; sfx.mortar(V(shop.x, 2, shop.z)); } return; }
    if (F.state === 'spent') { if (F.t <= 0) F.state = 'idle'; return; }
    if (F.t <= 0) { F.state = 'spent'; F.t = 60; return; }
    if ((F.gap -= dt) > 0) return; F.gap = rnd(.07, .2);
    const r = pool.find(r => !r.on); if (!r) return; const side = Math.random();
    if (side < .6) { r.p.set(shop.x + rnd(-.45, .45) * shop.w, rnd(1.2, 2.6), shop.z + shop.d / 2 + .4); r.v.set(rnd(-14, 14), 0, rnd(16, 24)); } // out of the front windows
    else if (side < .8) { const s = Math.random() < .5 ? -1 : 1; r.p.set(shop.x + s * (shop.w / 2 + .4), rnd(1.5, 3), shop.z + rnd(-.3, .4) * shop.d); r.v.set(s * rnd(16, 22), 0, rnd(-4, 14)); }
    else { r.p.set(shop.x + rnd(-.4, .4) * shop.w, shop.h + .5, shop.z + rnd(-.3, .3) * shop.d); r.v.set(rnd(-9, 9), 14, rnd(-2, 12)); }
    Object.assign(r, { on: true, t: 0, tail: 0, life: rnd(1, 2.1), climb: side < .8 ? rnd(.3, 3) : rnd(8, 14), cols: pick(STOCK) }); if (Math.random() < .5) sfx.whistle(r.p); else sfx.whoosh(r.p);
  });
}

// ---------- pier: the coaster runs, empty ----------
// pt(k) = a point on the track, k in 0..N round the loop; bents = the solid bodies under it. Four cars, one draw each.
// A blast by the train, or a truck slamming a support while the train is overhead, shakes one off: it keeps going the
// way it was headed, comes down on the boardwalk and stays there as something to shove around.
function carGeo() {
  const box = (w, h, d, ...r) => part(new THREE.BoxGeometry(w, h, d), ...r), list = [
    box(1.5, .5, 2.3, '#c4161c', 0, .45, 0), box(.14, .5, 2.1, '#a01216', -.68, .85, -.05), box(.14, .5, 2.1, '#a01216', .68, .85, -.05), box(1.5, .55, .16, '#ffd21a', 0, .88, 1.12), box(1.3, .1, .3, '#e8e8ec', 0, 1.02, 1.05),
    box(1.2, .22, .55, '#3a2a30', 0, .75, .3), box(1.2, .75, .16, '#3a2a30', 0, 1.05, 0), box(1.2, .22, .55, '#3a2a30', 0, .75, -.7), box(1.2, .75, .16, '#3a2a30', 0, 1.05, -1.02), box(1.3, .08, .08, '#d8dce0', 0, 1.18, .62), box(1.3, .08, .08, '#d8dce0', 0, 1.18, -.4)];
  for (const x of [-.6, .6]) for (const z of [-.8, .8]) list.push(part(new THREE.CylinderGeometry(.2, .2, .16, 12).rotateZ(Math.PI / 2), '#22242a', x, .2, z));
  return mergeGeometries(list);
}
export function coasterTrain(g, pt, N, bents) {
  const geo = carGeo(), mat = toon('#fff', { vc: true }), cars = [], LEN = 2.7, look = V(0, 0, 0);
  for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; g.add(m); keep(g, m); cars.push({ m, i, on: true, k: 0, p: V(0, 0, 0), dir: V(1, 0, 0) }); }
  const T = g.coaster = { k: 0, v: 9, cars }, step = (k, d) => { for (let n = 0; n < 4; n++) { const s = pt(k + .05).distanceTo(pt(k - .05)) / .1; k += d / 4 / s; } return ((k % N) + N) % N; }; // d metres along the track
  const place = c => { c.p.copy(pt(c.k)); c.p.y += .16; look.copy(pt(c.k + .3)); look.y += .16; c.dir.copy(look).sub(c.p).normalize(); c.m.position.copy(c.p); c.m.lookAt(look); };
  T.drop = (from, f, reach = 99) => {
    const c = cars.filter(c => c.on).sort((a, b) => a.p.distanceTo(from) - b.p.distanceTo(from))[0]; if (!c || c.p.distanceTo(from) > reach) return false;
    c.on = false; g.noBake = g.noBake.filter(o => o !== c.m);
    const out = V(c.p.x - from.x, 0, c.p.z - from.z); if (out.lengthSq() < .1) out.set(c.dir.z, 0, -c.dir.x); out.normalize();
    const b = new CANNON.Body({ mass: 220, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.75, .5, 1.15)), new CANNON.Vec3(0, .5, 0)); b.position.copy(c.p).y += .3; b.quaternion.copy(c.m.quaternion);
    b.velocity.set(c.dir.x * T.v * .9 + out.x * 4, 3.5, c.dir.z * T.v * .9 + out.z * 4); b.angularVelocity.set(rnd(-2, 2), rnd(-2, 2), rnd(-3, 3)); b.linearDamping = .05; b.allowSleep = true; b.sleepSpeedLimit = .4;
    g.dynamic(c.m, b); new Breakable(g, { obj: c.m, body: b, hp: 1e9, name: 'Coaster car', mat: 'metal', size: 1.2, centerOff: V(0, .6, 0) }); c.body = b; c.live = 5;
    sfx.crunch(1.3, c.p); g.fx.sparks(c.p, 24); g.say('A car’s come off The Gullotine!', 3, '#ffd84a', 2);
    if (f?.human) { g.addScore(300, 'OFF THE RAILS', c.p.clone(), f); g.stampEvent('coaster', f); } return true;
  };
  T.blast = (p, power, by) => { if (power >= .5) T.drop(p, by?.fighter || humanNear(g, p), 4 + power * 5); };
  for (const b of bents) b.addEventListener('collide', e => {
    const t = e.body?.userData?.truck || g.trucks.find(t => t.body === e.body); if (!t || !t.fighter || T.shook > g.time) return;
    if (Math.abs(e.contact.getImpactVelocityAlongNormal()) < 7) return; T.shook = g.time + 1.5; const f = t.fighter; g.after(0, () => T.drop(V(b.position.x, 6, b.position.z), f, 11));
  });
  let clack = 0;
  tick(g, dt => {
    const lead = cars.find(c => c.on);
    if (lead) {
      const y = lead.p.y, want = Math.sqrt(Math.max(16, 9 * (13.4 - y) + 22)); T.v += (want - T.v) * Math.min(1, dt * 1.4); T.k = step(T.k, T.v * dt); // slow over the top, quick in the dips
      let k = T.k; for (const c of cars) { if (c.on) { c.k = k; place(c); } k = step(k, -LEN); }
      if ((clack -= dt * T.v) <= 0) { clack = 7; if (g.truck && lead.p.distanceTo(g.truck.center()) < 45) sfx.clank(lead.p); }
    }
    for (const c of cars) if (c.live > 0) { // two hundred kilos of runaway coaster car
      c.live -= dt; const v = c.body.velocity, sp = Math.hypot(v.x, v.y, v.z); if (sp < 6) continue;
      for (const t of g.trucks) if (!t.dead && t.center().distanceTo(c.m.position) < 2.6) { c.live = 0; const dir = V(v.x, 0, v.z).normalize(); t.hit(c.m.position.clone(), dir, 28, .8, 'ram', null); t.push(c.m.position.clone(), dir, 500); sfx.crunch(1, c.m.position); break; }
    }
  });
  let k = 0; for (const c of cars) { c.k = k; place(c); k = step(k, -LEN); }
}

// ---------- campus: into the Mill Stream ----------
// The old birthday tradition, with trucks. Whoever touched them last in the past 3 s did the dunking.
export function streamDunks(g, wet, waterY) {
  const was = new Map(), next = new Map();
  tick(g, () => {
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, w = wet(p.x, p.z) && p.y < waterY + 1.45, before = was.get(t); was.set(t, w);
      if (!w || before !== false || (next.get(t) || 0) > g.time) continue; const h = t.lastHit; if (!h || t.time - h.t > 3) continue;
      const f = h.by?.fighter; if (!f?.human || f === t.fighter) continue; next.set(t, g.time + 10);
      g.addScore(150, 'MILL STREAM DUNK', t.center(), f); g.stampEvent('dunk', f, t);
    }
  });
}
