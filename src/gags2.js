// More things that go off when you mess with them (Pat 2026-12-22), one for each lot gags.js doesn't cover: the scrapyard's
// magnet crane, beehives, moviegoers, the mall guard, the rink's ice machine, a water balloon fight, a gift from the
// crowd and the birthday pinata. Same house rules: built with the level, nothing mid-match, no new lights.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, addOutline } from './kit.js';
import { sfx } from './fx.js';
import { Breakable } from './props.js';
import { V, rnd, pick } from './levels/lkit.js';
import { topple } from './levels/school.js';
import { tick, keep, part } from './gags.js';

const box = (w, h, d, col, x, y, z) => part(new THREE.BoxGeometry(w, h, d), col, x, y, z);
const cyl = (r0, r1, h, col, x, y, z, n = 12, turn = null) => { const q = new THREE.CylinderGeometry(r0, r1, h, n); if (turn) q[turn](Math.PI / 2); return part(q, col, x, y, z); };
const ball = (r, col, x, y, z, n = 10) => part(new THREE.SphereGeometry(r, n, Math.ceil(n * .7)), col, x, y, z);
const solid = (list, outline = .02) => { const m = new THREE.Mesh(mergeGeometries(list), toon('#fff', { vc: true })); m.castShadow = m.receiveShadow = true; if (outline) addOutline(m, outline); return m; };
const GONE = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S1 = V(1, 1, 1), UP = V(0, 1, 0);
const swarm = (g, geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.userData.noOutline = true; for (let i = 0; i < n; i++) m.setMatrixAt(i, GONE); g.add(m); keep(g, m); return m; };
const alive = f => f.truck && !f.truck.dead;
const nearestTruck = (g, x, z, reach) => { let best = null, bd = reach; for (const f of g.fighters) if (alive(f)) { const p = f.truck.body.position, d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = f.truck; } } return best; };
const spray = (g, p, cols, n, speed, size = .5) => { for (let i = 0; i < (g.fx.budget < 2000 ? n / 2 : n); i++) g.fx.emit('spark', p, { vel: V(rnd(-1, 1) * speed, rnd(.2, 1) * speed, rnd(-1, 1) * speed), size, life: rnd(.4, .9), tint: pick(cols) }); };
// a prop that drives itself until something hits it: its body stays a static one (so it tips over like any other prop), moved by hand
const steer = (br, x, y, z, yaw) => { const b = br.body; b.position.set(x, y, z); b.quaternion.setFromEuler(0, yaw, 0); b.aabbNeedsUpdate = true; br.obj.position.set(x, y, z); br.obj.quaternion.copy(b.quaternion); };
const onItsWheels = br => br.body.type === CANNON.Body.STATIC && !br.broken && !br.burning;

// ---------- railyard: the scrapyard's magnet ----------
// The crane stands behind the crusher against the fence, so it costs no road. It picks up any parked car in reach and feeds
// the crusher, which hands back a cube; a truck that sits still underneath gets picked up too, and dropped out in the yard.
export function magnetCrane(g, { x, z, crusher }) {
  const TOP = 12, REACH = 20, IN = Math.abs(x - crusher.x), yel = '#e0a81c', dark = '#2c2e34';
  const mast = solid([box(1.3, TOP, 1.3, yel, 0, TOP / 2, 0), box(1.7, .5, 1.7, dark, 0, .25, 0), box(1.36, .3, 1.36, dark, 0, 4, 0), box(1.36, .3, 1.36, dark, 0, 8, 0)], .04); mast.position.set(x, 0, z); g.add(mast); g.solid(mast, [[.65, TOP / 2, .65]]);
  const boom = solid([box(REACH + 1, .5, .7, yel, -REACH / 2, .9, 0), box(REACH - 3, .14, .14, dark, -REACH / 2 + .5, 2.1, 0), ...Array.from({ length: 8 }, (_, i) => box(.12, 1.1, .12, dark, -1.5 - i * 2.2, 1.6, 0)), box(3, 1, 1, yel, 2, .8, 0), box(1.4, 1.5, 1.5, dark, 2.6, .5, 0), box(1.6, 1.6, 1.5, '#d8e6ee', -.4, -.3, 1.2), box(1.7, .2, 1.6, yel, -.4, .6, 1.2)], .04);
  boom.position.set(x, TOP, z); g.add(boom); keep(g, boom);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1, 6).translate(0, -.5, 0), toon('#1c1c20')); g.add(rope); keep(g, rope);
  const mag = solid([cyl(1.25, 1.35, .5, '#b8261c', 0, .3, 0, 20), cyl(1.15, 1.15, .14, '#c8ccd4', 0, 0, 0, 20), cyl(.3, .5, .5, dark, 0, .75, 0, 10)], .03); g.add(mag); keep(g, mag);
  // the crusher's hopper and its two rams
  const rim = solid([box(6, 1.3, .3, yel, 0, 4.6, -4.35), box(6, 1.3, .3, yel, 0, 4.6, 4.35), box(.3, 1.3, 8.4, yel, -2.85, 4.6, 0), box(.3, 1.3, 8.4, yel, 2.85, 4.6, 0), box(5.4, .1, 8.4, '#17181c', 0, 4.06, 0), box(.2, 1.9, 2.2, '#17181c', -3, 1.1, 0), box(.24, .2, 2.6, dark, -3.02, 2.15, 0)]); rim.position.copy(crusher); g.add(rim);
  const rams = [-1, 1].map(s => { const m = solid([cyl(.5, .5, 1.1, '#c8ccd4', 0, 0, 0, 14, 'rotateX'), cyl(.75, .75, .3, dark, 0, 0, s * .6, 14, 'rotateX')]); m.position.set(crusher.x, 2.6, crusher.z + s * 4.9); m.userData.s = s; g.add(m); keep(g, m); return m; });
  const cubes = ['#5a7d9a', '#9a5a4a', '#8a8a86'].map(c => { const l = [box(1.15, 1.15, 1.15, c, 0, 0, 0)]; for (let i = 0; i < 9; i++) l.push(box(rnd(.3, .8), rnd(.12, .4), rnd(.3, .8), pick([c, c, '#2c2e34', '#b8bcc4', '#7a4a34']), rnd(-.35, .35), rnd(-.4, .4), pick([-.5, .5]) * rnd(.6, 1))); const m = solid(l); m.position.set(crusher.x, -20, crusher.z); m.visible = false; g.add(m); keep(g, m); return m; });
  let nextCube = 0;
  const K = g.crane = { r: 13, a: .5, y: 8, state: 'idle', t: 3, load: null, want: null, chew: 0, sit: new Map(), ate: 0 };
  const spot = () => V(x - Math.cos(K.a) * K.r, K.y, z + Math.sin(K.a) * K.r);
  const aim = p => ({ r: Math.hypot(x - p.x, p.z - z), a: Math.atan2(p.z - z, x - p.x) });
  const inReach = p => { const q = aim(p); return q.r < REACH - 1 && q.r > 6.5 && Math.abs(q.a) < 1.35; };
  const bodyOf = l => l.truck ? l.truck.body : l.br.body, half = l => l.truck ? 1.3 : 1;
  const ok = l => l.truck ? !l.truck.dead : !l.br.broken && l.br.body.world;
  const move = (dt, r, a, y, k = 1) => { const c = (v, d) => Math.max(-d, Math.min(d, v)); K.r += c(r - K.r, 5 * k * dt); K.a += c(a - K.a, .5 * k * dt); K.y += c(y - K.y, 5 * k * dt); return Math.abs(r - K.r) + Math.abs(a - K.a) * K.r + Math.abs(y - K.y) < .25; };
  const go = (s, t = 0) => { K.state = s; K.t = t; };
  const chew = br => { // into the hopper: the car goes, the rams pump, a cube comes out of the front
    br.broken = br.burntOut = true; g.S.remove(br.obj); g.W.removeBody(br.body); g.dyn = g.dyn.filter(d => d.obj !== br.obj); K.chew = 3; K.ate++; sfx.crunch(1.3, crusher);
  };
  const spit = () => {
    const m = cubes[nextCube++ % cubes.length], from = V(crusher.x - 4, 1.2, crusher.z); m.visible = true;
    if (m.userData.b) { const b = m.userData.b; b.position.copy(from); b.quaternion.set(0, 0, 0, 1); b.wakeUp(); }
    else { const b = m.userData.b = new CANNON.Body({ mass: 260, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, .6, .6))); b.position.copy(from); b.allowSleep = true; b.sleepSpeedLimit = .4; g.noBake = g.noBake.filter(o => o !== m); g.dynamic(m, b); new Breakable(g, { obj: m, body: b, hp: 1e9, name: 'Car cube', mat: 'metal', size: .8 }); }
    m.userData.b.velocity.set(-7, 3, rnd(-1.5, 1.5)); m.userData.b.angularVelocity.set(0, 0, 3); sfx.clank(from); sfx.crunch(.8, from); g.fx.sparks(from, 14);
  };
  const place = () => { const p = spot(); boom.rotation.y = K.a; rope.position.set(p.x, TOP + .7, p.z); rope.scale.y = Math.max(.1, TOP + .7 - p.y - 1); mag.position.copy(p); mag.rotation.y = K.a; };
  place();
  tick(g, dt => {
    if (K.chew > 0) {
      const was = K.chew; K.chew -= dt; const u = Math.abs(Math.sin(K.chew * 5)); for (const m of rams) m.position.z = crusher.z + m.userData.s * (4.9 - u * .55);
      if (Math.floor(was * 1.6) !== Math.floor(K.chew * 1.6)) { sfx.crunch(.9, crusher); for (let i = 0; i < 4; i++) g.fx.emit('smoke', V(crusher.x + rnd(-2, 2), 4.8, crusher.z + rnd(-3, 3)), { vel: V(0, 2, 0), size: .8, grow: 1.6, life: .9 }); }
      if (K.chew <= 0) spit();
    }
    // who's been sitting underneath long enough to be mistaken for scrap
    let sitter = null;
    for (const t of g.trucks) { const p = t.body.position, v = t.body.velocity, still = !t.dead && Math.hypot(v.x, v.z) < 1.6 && p.y < 3.2 && inReach(p) && g.time > (t.magT || 0); const s = still ? (K.sit.get(t) || 0) + dt : 0; K.sit.set(t, s); if (s > 2.5 && !sitter) sitter = t; }
    if (sitter && !K.load && K.want?.truck !== sitter && K.state !== 'let') { K.want = { truck: sitter }; go('go', 9); }
    if (K.state === 'idle') {
      move(dt, 13, Math.sin(g.time * .12) * .9, 8, .4); if ((K.t -= dt) > 0) { place(); return; } K.t = 2;
      if (K.chew > 0) { place(); return; }
      const br = g.breakables.find(b => b.ram && !b.broken && !b.burning && b.body.world && b.body.type === CANNON.Body.DYNAMIC && b.body.position.y < 3 && inReach(b.body.position)); if (br) { K.want = { br }; go('go', 14); }
    } else if (K.state === 'go') {
      const w = K.want; if (!w || !ok(w) || !inReach(bodyOf(w).position) || (K.t -= dt) < 0) { K.want = null; go('idle', 3); place(); return; }
      if (w.truck && Math.hypot(w.truck.body.velocity.x, w.truck.body.velocity.z) > 4) { K.want = null; go('idle', 1); place(); return; } // it drove off
      const p = bodyOf(w).position, q = aim(p), over = Math.abs(q.r - K.r) + Math.abs(q.a - K.a) * K.r < 1.2; move(dt, q.r, q.a, over ? p.y + half(w) - .1 : 7, w.truck ? 1.7 : 1);
      if (over && K.y < p.y + half(w) + .7) { K.load = w; K.want = null; go('lift', 9); sfx.clank(V(p.x, p.y, p.z)); g.fx.sparks(V(p.x, p.y + 1.2, p.z), 16); if (w.truck) { const f = w.truck.fighter; if (f?.human) { g.say('The magnet thinks you’re scrap.', 3, '#ffd84a', 3); g.stampEvent('magnet', f); } else g.say(`The magnet’s got ${w.truck.name || 'somebody'}!`, 3, '#ffd84a', 2); } }
    } else if (K.state === 'lift') {
      const l = K.load, b = bodyOf(l); if (!ok(l) || (K.t -= dt) < 0) { K.load = null; go('let', 1.2); place(); return; }
      const up = K.y > 8.4 || K.high; K.high = up; const there = up ? (l.truck ? move(dt, 15, 0, 7, 1.6) : move(dt, IN, 0, 7.6, 1.5)) : (move(dt, K.r, K.a, 9, 1), false);
      const p = spot(), h = half(l); b.wakeUp(); const k = 7, c = v => Math.max(-14, Math.min(14, v)); b.velocity.set(c((p.x - b.position.x) * k), c((p.y - h - b.position.y) * k), c((p.z - b.position.z) * k)); b.angularVelocity.scale(.9, b.angularVelocity);
      if (there) { K.high = false; K.load = null; if (l.truck) { l.truck.magT = g.time + 12; K.sit.set(l.truck, 0); b.velocity.set(-3, 0, 0); sfx.clank(p); } else { b.velocity.set(0, -2, 0); K.falling = l.br; } go('let', 1.2); }
    } else if ((K.t -= dt) < 0) go('idle', rnd(3, 6));
    if (K.state === 'let' && K.high) K.high = false;
    if (K.falling) { const br = K.falling, p = br.body.position; if (br.broken || !br.body.world) K.falling = null; else if (p.y < 5.6) { K.falling = null; if (Math.abs(p.x - crusher.x) < 3.4 && Math.abs(p.z - crusher.z) < 5) chew(br); } }
    place();
  });
}

// ---------- rally: beehives ----------
// Four white boxes at the edge of the farm. Tip one and the bees go for the nearest truck until it takes a bath in the creek.
export function beehives(g, x, z, yaw) {
  const N = 90, geo = mergeGeometries([ball(.075, '#ffc21a', 0, 0, .05, 5), ball(.07, '#1c1408', 0, 0, -.05, 5), box(.24, .015, .09, '#f4f8ff', 0, .07, 0)]), m = swarm(g, geo, toon('#fff', { vc: true }), N); m.castShadow = false;
  const bees = Array.from({ length: N }, () => ({ a: rnd(0, 6.3), b: rnd(0, 6.3), r: rnd(.5, 2.1), w: rnd(3, 8) * pick([-1, 1]), y: rnd(-.6, 1.4) }));
  const B = g.bees = { t: 0, p: V(x, 1.5, z), on: null, by: null, hum: 0, sting: 0, k: 0 };
  B.out = (at, by) => { B.p.copy(at); B.t = 24; B.by = by; B.on = nearestTruck(g, at.x, at.z, 60); g.say(B.on?.fighter?.human ? 'Bees! Head for the creek!' : 'Somebody woke the bees.', 3, '#ffd84a', B.on?.fighter?.human ? 3 : 2); };
  for (let i = 0; i < 4; i++) {
    const hx = x + Math.cos(yaw) * (i - 1.5) * 2.1, hz = z - Math.sin(yaw) * (i - 1.5) * 2.1, grp = new THREE.Group(); grp.position.set(hx, g.heightAt(hx, hz), hz); grp.rotation.y = yaw + rnd(-.12, .12); const c = pick(['#f4f0e0', '#e8e4d0', '#cfe0e8']);
    grp.add(solid([box(1, .12, 1, '#6a4a2a', 0, .2, 0), ...[-.4, .4].flatMap(a => [-.4, .4].map(b => box(.12, .3, .12, '#6a4a2a', a, .1, b))), box(.9, .5, .9, c, 0, .5, 0), box(.92, .4, .92, c, 0, .97, 0), box(.94, .04, .94, '#a89878', 0, .76, 0), box(1.02, .1, 1.02, '#9aa2a8', 0, 1.22, 0), box(.5, .06, .04, '#1c1408', 0, .32, .46), box(.3, .05, .05, '#8a7a5a', 0, 1, .48)]));
    topple(g, grp, .5, .65, .5, { name: 'Beehive', mat: 'wood', points: 60, release: { mass: 45 }, onRelease(br) { const p = br.center(), t = nearestTruck(g, p.x, p.z, 14); sfx.crunch(.5, p); spray(g, p, ['#ffb81a', '#ffe08a'], 16, 4); B.out(p, t); } });
  }
  tick(g, dt => {
    if (B.t <= 0 && B.k <= 0) return; B.t -= dt; if (B.t <= 0) B.on = null;
    B.k = Math.max(0, Math.min(1, B.k + (B.t > 0 ? dt * 2 : -dt * .7)));
    if (B.t > 0 && (!B.on || B.on.dead)) B.on = nearestTruck(g, B.p.x, B.p.z, 40);
    const t = B.on; if (t && B.t > 0) {
      const c = t.center(), d = B.p.distanceTo(c), step = Math.min(d, (d > 20 ? 24 : 15.5) * dt); if (d > .01) B.p.lerp(c, step / d);
      const p = t.body.position, wy = g.waterAt?.(p.x, p.z);
      if (wy != null && p.y < wy + 1.7 && d < 25) { B.t = 0; const f = t.fighter; g.say(f?.human ? 'The bees don’t swim.' : 'The bees gave up at the creek.', 2.6, '#9ad8ff', f?.human ? 3 : 1); if (f?.human) g.stampEvent('bees', f); }
      else if (d < 2.6 && (B.sting -= dt) <= 0) { B.sting = .6; if (B.by && B.by !== t && !B.by.dead) t.lastHit = { by: B.by, t: t.time }; t.damage(.9, 'Stung'); t.feel?.(0, .2, 60, 1); }
      if ((B.hum -= dt) <= 0) { B.hum = .42; sfx.buzz(B.p); }
    } else B.p.y += dt * 2;
    const s = B.k; for (let i = 0; i < N; i++) { const b = bees[i]; b.a += b.w * dt; b.b += dt * 5; const r = b.r * (2 - s); M.compose(V(B.p.x + Math.cos(b.a) * r, B.p.y + b.y * r * .6 + Math.sin(b.b) * .35 + .4, B.p.z + Math.sin(b.a) * r), Q.setFromAxisAngle(UP, -b.a + (b.w > 0 ? 0 : Math.PI)), S1.setScalar(Math.max(.001, s * 1.25))); m.setMatrixAt(i, s > 0 ? M : GONE); } S1.set(1, 1, 1);
    m.instanceMatrix.needsUpdate = true;
  });
}

// ---------- drive-in: people are trying to watch this ----------
// Park between an occupied car and the screen and it honks, flashes its headlights and throws popcorn.
export function movieGoers(g, cars) {
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d0').multiplyScalar(4), side: THREE.DoubleSide }), m = swarm(g, new THREE.CircleGeometry(.2, 14), lamp, cars.length * 2);
  const seats = cars.map(br => { const b = new THREE.Box3().setFromObject(br.obj), p = br.body.position; return { br, x: p.x, z: p.z, front: b.min.z, lamp: V(.56, b.min.y + .72 - p.y, (b.max.z - b.min.z) / 2 + .03), wait: 0, next: 0, flash: 0, n: 0 }; });
  g.movieGoers = seats; const who = new Map();
  tick(g, dt => {
    let dirty = false;
    for (let i = 0; i < seats.length; i++) {
      const s = seats[i], b = s.br.body.position;
      if (s.flash > 0) { s.flash -= dt; dirty = true; const on = s.flash > 0 && Math.floor(s.flash * 7) % 2 === 0; for (const k of [0, 1]) m.setMatrixAt(i * 2 + k, on ? M.compose(s.br.obj.localToWorld(V(k ? s.lamp.x : -s.lamp.x, s.lamp.y, s.lamp.z)), s.br.obj.quaternion, S1) : GONE); if (on && Math.random() < .5) g.fx.emit('spark', V(s.x + pick([-.9, .9]), s.lamp.y + 1.9, s.z - .4), { vel: V((s.at.x - s.x) * .5 + rnd(-1, 1), rnd(4, 6), (s.at.z - s.z) * .8 + rnd(-1, 1)), size: .5, life: 1, tint: pick(['#fff8e0', '#ffe9a0']) }); }
      if (s.br.broken || s.br.burning || Math.hypot(b.x - s.x, b.z - s.z) > .7) { if (s.flash > 0) s.flash = Math.min(s.flash, dt); continue; } // shoved out of its spot: they've given up on the film
      let t = null; for (const q of g.trucks) { if (q.dead) continue; const p = q.body.position, v = q.body.velocity; if (Math.abs(p.x - s.x) < 2.3 && p.z < s.front - 1 && p.z > s.front - 9 && Math.hypot(v.x, v.z) < 3) { t = q; break; } }
      s.wait = t ? s.wait + dt : 0; if (s.wait < .7 || g.time < s.next) continue;
      s.next = g.time + rnd(2.6, 4); s.flash = 1.1; s.at = t.center(); s.n++; const f = t.fighter; sfx.honk(V(s.x, 1, s.front), pick(['jefe', 'glaze', 'bill', 'dill']));
      if (!f?.human) continue; const seen = who.get(f) || who.set(f, new Set()).get(f); if (!seen.size) g.say('“Down in front!”', 2.4, '#ffe9a0', 1);
      if (!seen.has(s)) { seen.add(s); g.stampEvent('downfront', f); }
    }
    if (dirty) m.instanceMatrix.needsUpdate = true;
  });
}

// ---------- mall: security ----------
// One guard, one golf cart, one very small siren. He goes after whoever is speeding, writes a ticket and rolls off again.
export function mallGuard(g, cart, bar) {
  const wheels = [-.62, .62].flatMap(a => [-.8, .8].map(b => cyl(.26, .26, .2, '#1c1c20', a, .26, b, 14, 'rotateZ')));
  const guy = [box(1.1, .16, .5, '#2a2a30', 0, 1.02, -.35), box(1.1, .5, .12, '#2a2a30', 0, 1.3, -.62), box(1.1, .3, .1, '#f4f4f0', 0, 1.1, .95), // the seat and the dash, then him
    box(.5, .62, .3, '#2b4a8a', -.15, 1.42, -.35), box(.14, .14, .55, '#2b4a8a', -.36, 1.5, -.05), box(.14, .14, .55, '#2b4a8a', .06, 1.5, -.05), box(.16, .16, .5, '#1f2a44', -.28, 1.15, 0), box(.16, .16, .5, '#1f2a44', 0, 1.15, 0), box(.1, .12, .02, '#ffd84a', -.28, 1.55, -.19), ball(.18, '#d8a078', -.15, 1.88, -.33), cyl(.2, .2, .1, '#1f2a44', -.15, 2, -.33), box(.3, .03, .2, '#14182a', -.15, 1.96, -.12), box(.14, .04, .04, '#4a2e1a', -.15, 1.83, -.15)].map(q => q.translate(0, -.2, 0)); cart.add(solid([...wheels, ...guy]));
  const br = topple(g, cart, .7, .9, 1.2, { name: 'Security cart', points: 250, release: { mass: 280 }, onRelease() { g.say('Mall security has been neutralized.'); } });
  const G = g.guard = { br, x: cart.position.x, z: cart.position.z, yaw: cart.rotation.y, v: 0, on: null, write: 0, rest: 4, look: 0, want: cart.rotation.y, blink: 0, stuck: 0, tickets: 0, nag: 0 }, home = V(G.x, 0, G.z), lit = bar.color.clone(), blue = new THREE.Color('#4a7aff').multiplyScalar(3);
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  tick(g, dt => {
    if (!onItsWheels(br)) { G.on = null; return; }
    if ((G.rest -= dt) < 0 && !G.on) { let best = 15.5; for (const f of g.fighters) if (alive(f)) { const p = f.truck.body.position, v = f.truck.body.velocity, s = Math.hypot(v.x, v.z) + (f.human ? 2 : 0); if (p.y < 3 && s > best && Math.hypot(p.x - G.x, p.z - G.z) < 60) { best = s; G.on = f.truck; } } if (G.on) { G.t = 22; G.write = 0; if (G.on.fighter.human) g.say('Mall security wants a word about your speed.', 2.6, '#9ac0ff', 3); } }
    const t = G.on, to = t ? t.body.position : home, dx = to.x - G.x, dz = to.z - G.z, d = Math.hypot(dx, dz);
    if (t && (t.dead || (G.t -= dt) < 0 || d > 90)) { G.on = null; G.rest = 5; return; }
    if ((G.look -= dt) < 0) { // which way is open: the way we'd like, or the nearest thing to it
      G.look = .22; const yaw = Math.atan2(dx, dz); let bs = -1e9; for (const o of [0, .45, -.45, .95, -.95, 1.6, -1.6, 2.6]) { const a = yaw + o, c = Math.min(g.clearance(G.x, G.z, a, 12), d + 1), s = Math.min(c, 9) - Math.abs(o) * 2.4 - Math.abs(turn(G.yaw, a)) * .8; if (s > bs) { bs = s; G.want = a; G.room = c; } }
    }
    const near = t ? 6.5 : 2, go = d > near ? Math.min(t ? 17 : 5, Math.max(2, (G.room || 4) * 2.2)) : 0; G.v += Math.max(-22 * dt, Math.min(9 * dt, go - G.v));
    G.yaw += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn(G.yaw, G.want))) * Math.min(1, G.v / 3); const nx = G.x + Math.sin(G.yaw) * G.v * dt, nz = G.z + Math.cos(G.yaw) * G.v * dt;
    if (g.clearance(G.x, G.z, G.yaw, 4) > 2.2 || G.v < .3) { G.x = nx; G.z = nz; G.stuck = 0; } else { G.v = 0; G.yaw += dt * 2.4; if ((G.stuck += dt) > 3) { G.on = null; G.rest = 3; G.stuck = 0; } }
    steer(br, G.x, g.heightAt(G.x, G.z), G.z, G.yaw);
    if (!t) { if (G.blink) { G.blink = 0; bar.color.copy(lit); } return; }
    G.blink += dt; bar.color.copy(Math.floor(G.blink * 6) % 2 ? lit : blue); if ((G.nag -= dt) < 0) { G.nag = .7; sfx.siren(V(G.x, 1.5, G.z)); }
    G.write = d < 10 ? G.write + dt : Math.max(0, G.write - dt * .5); if (G.write < 1.1) return;
    G.on = null; G.rest = rnd(9, 14); G.tickets++; sfx.lifeguard(V(G.x, 1.5, G.z)); const f = t.fighter; spray(g, t.center().setY(t.body.position.y + 1.6), ['#fff8a0', '#ffffff'], 14, 3, .6);
    if (f.human) { g.say(pick(['Ticketed! 48 in a 5.', 'Ticketed! No signal, no headlights, no shame.', 'Ticketed! It’s your copy. The yellow one.']), 3.4, '#ffe98a', 3); g.stampEvent('ticket', f); } else g.shout?.(t, 'A ticket?!');
  });
}

// ---------- lake: the ice machine ----------
// It laps the rink all day at walking pace and leaves a strip of wet, very slippery ice that takes ten seconds to set.
export function iceMachine(g, cx, cz, W, D) {
  const RX = W / 2 - 4, RZ = D / 2 - 2.6, N = 44, WET = 11, grp = new THREE.Group();
  grp.add(solid([box(2, 1, 3.4, '#2f6fb0', 0, .85, 0), box(1.9, .9, 1.7, '#e8eef4', 0, 1.7, .8), box(2.02, .16, 3.42, '#f4f4f0', 0, 1.05, 0), box(2.3, .5, .6, '#c4161c', 0, .4, -1.85), box(.9, .1, .7, '#22242a', 0, 1.42, -.6), box(.9, .7, .12, '#22242a', 0, 1.75, -.95), cyl(.24, .24, .05, '#22242a', 0, 1.95, -.2, 14), cyl(.04, .04, .6, '#22242a', 0, 1.65, -.2, 6),
    ...[-1, 1].flatMap(s => [-1.05, 1.05].map(b => cyl(.45, .45, .3, '#1c1c20', s * .95, .45, b, 14, 'rotateZ'))), box(.6, .7, .36, '#c4161c', 0, 1.8, -.62), ball(.2, '#e0b088', 0, 2.32, -.6), ball(.22, '#2a8a4a', 0, 2.42, -.62), box(.5, .1, .1, '#c4161c', 0, 2.02, -.4), box(.16, .16, .1, '#ffd84a', -.6, 1.5, 1.68), box(.16, .16, .1, '#ffd84a', .6, 1.5, 1.68)], .03));
  const at = u => { const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = Math.sign; return V(cx + k(c) * Math.abs(c) ** .6 * RX, 0, cz + k(s) * Math.abs(s) ** .75 * RZ); };
  grp.position.copy(at(0)); const br = topple(g, grp, 1.05, 1.15, 1.95, { name: 'Ice machine', points: 300, release: { mass: 900 }, onRelease() { sfx.crunch(1.2, grp.position); g.say('The ice machine is off the ice.'); } });
  const wet = swarm(g, new THREE.PlaneGeometry(2.3, 1.9).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#bfe4ff', transparent: true, opacity: .5, roughness: .04, metalness: .35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), N); wet.receiveShadow = true;
  const cells = Array.from({ length: N }, (_, i) => ({ p: at(i / N), yaw: 0, t: 0 })); cells.forEach((c, i) => { const n = cells[(i + 1) % N].p, q = cells[(i + N - 1) % N].p; c.yaw = Math.atan2(n.x - q.x, n.z - q.z); c.len = n.distanceTo(c.p) + .5; });
  const Z = g.iceMachine = { br, u: 0, cells, hum: 0 };
  tick(g, dt => {
    if (onItsWheels(br)) {
      const p = at(Z.u), ahead = at(Z.u + .004); Z.u = (Z.u + 2.6 * dt / Math.max(.5, p.distanceTo(ahead) / .004)) % 1; const q = at(Z.u), r = at(Z.u + .012); steer(br, q.x, 0, q.z, Math.atan2(r.x - q.x, r.z - q.z));
      let k = 0, bd = 9; for (let i = 0; i < N; i++) { const c = cells[i].p, d = Math.hypot(c.x - q.x, c.z - q.z); if (d < bd) { bd = d; k = i; } } cells[(k + N - 1) % N].t = WET;
    }
    let any = false; for (let i = 0; i < N; i++) { const c = cells[i]; if (c.t <= 0) continue; any = true; c.t -= dt; const s = Math.min(1, c.t / 3, (WET - c.t) * 2); wet.setMatrixAt(i, c.t > 0 ? M.compose(V(c.p.x, .05, c.p.z), Q.setFromAxisAngle(UP, c.yaw), V(Math.max(.01, s), 1, c.len / 1.9)) : GONE); }
    if (!any) return; wet.instanceMatrix.needsUpdate = true;
    for (const t of g.trucks) { const p = t.body.position; if (t.dead || Math.abs(p.x - cx) > W / 2 || Math.abs(p.z - cz) > D / 2 || p.y > 2.5) continue; for (const c of cells) if (c.t > 1 && (c.p.x - p.x) ** 2 + (c.p.z - p.z) ** 2 < 2.6) { t.slipT = Math.max(t.slipT || 0, .5); break; } }
  });
}

// ---------- camp: water balloons ----------
// Ring the bell and the kids come to the windows and throw at whichever truck is closest to their cabin. No harm done: it
// shoves you a little, soaks the glass and washes the food off.
export function waterFight(g, cabins) {
  const kidGeo = c => mergeGeometries([ball(.24, '#e8b48a', 0, .42, 0, 10), ball(.26, c, 0, .5, -.05, 10), box(.55, .5, .3, c, 0, 0, 0), box(.13, .5, .13, '#e8b48a', .34, .3, .08)]), kidMat = toon('#fff', { vc: true });
  const kids = [], sets = ['#4a2e1a', '#c4161c', '#ffd84a'].map(c => swarm(g, kidGeo(c), kidMat, Math.ceil(cabins.length * 2 / 3)));
  for (const c of cabins) { const y = g.heightAt(c.x, c.z), s = Math.sin(c.yaw), k = Math.cos(c.yaw); for (const w of [-2.7, 2.7]) { const n = kids.length; kids.push({ p: V(c.x + w * k + 3.42 * s, y + 1.75, c.z - w * s + 3.42 * k), yaw: c.yaw, m: sets[n % 3], i: Math.floor(n / 3), next: 0, arm: 0 }); } }
  const N = 26, balloon = swarm(g, new THREE.SphereGeometry(.3, 12, 9).scale(1, 1.12, 1), toon('#fff'), N), cols = ['#ff4a5a', '#3a9aff', '#ffd21a', '#4ad86a', '#ff7ad0'].map(c => new THREE.Color(c)); for (let i = 0; i < N; i++) balloon.setColorAt(i, cols[i % cols.length]);
  const pool = Array.from({ length: N }, () => ({ on: false, p: V(0, 0, 0), v: V(0, 0, 0), t: 0 })), F = g.waterFight = { t: 0, rest: 0, up: 0, hits: 0 };
  F.start = t => { if (F.t > 0 || g.time < F.rest) return; F.t = 15; F.rest = g.time + 26; for (const k of kids) k.next = rnd(.8, 2); g.say('Water balloon fight!', 3, '#9ad8ff', 2); };
  const burst = (b, t) => {
    b.on = false; sfx.splash(b.p); spray(g, b.p, ['#bfe6ff', '#ffffff', '#7ac4ff'], 18, 4.5, .55);
    if (!t) return; F.hits++; const d = V(b.v.x, 0, b.v.z).normalize(); t.push(b.p.clone(), d, 260); t.soakT = 1; t.feel?.(.2, .3, 120, 1); if (t.fighter?.human) { g.wetScreen?.(b.p, .8); g.stampEvent('balloon', t.fighter); }
  };
  tick(g, dt => {
    const was = F.up; if (F.t > 0) F.t -= dt; F.up = Math.max(0, Math.min(1, F.up + (F.t > 0 ? dt * 2.5 : -dt * 2)));
    if (F.up || was) {
      for (const k of kids) { const hop = Math.abs(Math.sin(g.time * 5 + k.p.x)) * .12; k.arm = Math.max(0, k.arm - dt * 3); k.m.setMatrixAt(k.i, F.up ? M.compose(V(k.p.x, k.p.y - .5 + F.up * .5 + hop, k.p.z), Q.setFromEuler(E.set(k.arm * .5, k.yaw, 0, 'YXZ')), S1.setScalar(Math.max(.01, F.up))) : GONE); } S1.set(1, 1, 1); for (const m of sets) m.instanceMatrix.needsUpdate = true;
      if (F.t > 0) for (const k of kids) {
        if ((k.next -= dt) > 0) continue; k.next = rnd(1.1, 2.4); const t = nearestTruck(g, k.p.x, k.p.z, 62), b = t && pool.find(b => !b.on); if (!b) continue;
        const c = t.center(), v = t.body.velocity, T = Math.max(.7, Math.min(2.3, k.p.distanceTo(c) / 22)); b.on = true; b.t = 0; k.arm = 1; b.p.copy(k.p); b.p.y += .6;
        b.v.set((c.x + v.x * T * .85 + rnd(-1.4, 1.4) - b.p.x) / T, (c.y - b.p.y) / T + 9.8 * T / 2, (c.z + v.z * T * .85 + rnd(-1.4, 1.4) - b.p.z) / T); if (Math.random() < .4) sfx.whoosh(b.p);
      }
    }
    let moved = false;
    for (let i = 0; i < N; i++) { const b = pool[i]; if (!b.on) continue; moved = true; b.t += dt; b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); const t = b.t > .25 && g.trucks.find(t => !t.dead && t.center().distanceToSquared(b.p) < 3.6); if (t) burst(b, t); else if (b.p.y < g.heightAt(b.p.x, b.p.z) + .2 || b.t > 4) burst(b); balloon.setMatrixAt(i, b.on ? M.compose(b.p, Q.setFromAxisAngle(UP, b.t * 5), S1) : GONE); }
    if (moved) balloon.instanceMatrix.needsUpdate = true;
  });
}

// ---------- stadium: a present from row M ----------
// Get the crowd properly loud and somebody lobs a pickup out of the stands to you: fry oil if you're hurting, ammo if not.
// It lands a little ahead of you and lies there for twenty seconds, for anyone.
export function crowdGift(g, H, A, B) {
  const G = g.crowdGift = { rest: 12, p: null, t: 0, up: false, from: V(0, 0, 0), to: V(0, 0, 0), thrown: 0, loud: 0 };
  const lands = (x, z) => Math.abs(x) < A - 12 && Math.abs(z) < B - 10 && g.elbowRoom(x, z) > 3;
  tick(g, dt => {
    const gifts = g.pickups.list.filter(p => p.gift), hide = p => { p.active = false; p.root.visible = false; p.t = Infinity; };
    if (G.p) {
      const p = G.p; G.t += dt;
      if (G.up) { // on its way down
        const u = Math.min(1, G.t / 1.7); p.root.position.lerpVectors(G.from, G.to, u); p.root.position.y += Math.sin(u * Math.PI) * 7; p.item.rotation.y += dt * 6; p.item.rotation.x = (1 - u) * 6;
        if (u >= 1) { G.up = false; G.t = 0; p.item.rotation.x = 0; p.ring.visible = p.beam.visible = p.active = true; p.pos.copy(G.to); sfx.thud(.8, G.to); }
      } else if (!p.active || G.t > 20) { hide(p); G.p = null; G.rest = 24; }
      return;
    }
    G.loud = H.hype > .72 ? G.loud + dt : 0; if ((G.rest -= dt) > 0 || G.loud < .5) return;
    const list = g.players.filter(alive), f = list.length && pick(list); if (!f || !gifts.length) return; const t = f.truck, c = t.body.position, v = t.body.velocity;
    for (let k = 0; k < 10; k++) {
      const x = c.x + v.x * 1.7 + rnd(-6, 6), z = c.z + v.z * 1.7 + rnd(-6, 6), y = g.groundAt?.(x, z, 6) ?? 0; if (!lands(x, z) || y > .5) continue;
      const p = gifts.find(q => q.kind === (t.integrity < 65 ? 'oil' : 'ammo')) || gifts[0]; G.to.set(x, 0, z); if (A - Math.abs(x) < B - Math.abs(z)) G.from.set(Math.sign(x || 1) * (A + 5), 6, z); else G.from.set(x, 6, Math.sign(z || 1) * (B + 5));
      Object.assign(G, { p, t: 0, up: true, loud: 0 }); G.thrown++; p.root.position.copy(G.from); p.root.visible = true; p.ring.visible = p.beam.visible = false; p.onTake = q => { if (q.human) g.stampEvent('gift', q); };
      sfx.whoosh(G.from); g.say(p.kind === 'oil' ? 'Somebody in row M threw you some fry oil!' : 'Somebody in row M threw you their snacks!', 3, '#ffd84a', 2); return;
    }
  });
}

// ---------- park: the birthday pinata ----------
// A food truck made of crepe paper, near enough life-size, on a rope between two poles. Nothing solid: trucks swing it and
// drive on through. Three good knocks (or a blast, or losing a pole) and it bursts.
export function pinata(g, x, z, yaw) {
  const H = 6.6, GAP = 6.2, L = 4.4, c = Math.cos(yaw), s = Math.sin(yaw), P = g.pinata = { hits: 0, a: V(0, 0, 0), v: V(0, 0, 0), next: 0, done: false, by: null };
  const poles = [-1, 1].map(k => { const grp = new THREE.Group(); grp.position.set(x + c * k * GAP, 0, z - s * k * GAP); const l = [cyl(.13, .17, H + .4, '#f4f4f0', 0, H / 2, 0, 10), ball(.24, '#ffd21a', 0, H + .3, 0)]; for (let i = 0; i < 7; i++) l.push(cyl(.18, .18, .3, i % 2 ? '#ff5a8a' : '#3ac0d8', 0, .5 + i * .95, 0, 10)); grp.add(solid(l)); return topple(g, grp, .17, 1.8, .17, { name: 'Pinata pole', mat: 'wood', points: 30, release: { mass: 60 }, onRelease() { P.drop(); } }); });
  const rope = solid([cyl(.05, .05, GAP * 2, '#8a6a40', 0, H, 0, 6, 'rotateZ')], 0); rope.position.set(x, 0, z); rope.rotation.y = yaw; g.add(rope); keep(g, rope);
  const cols = ['#ff4a7a', '#ffd21a', '#3ac0d8', '#7ad84a', '#ff8a2a', '#b06af0'], l = [cyl(.05, .05, 2.2, '#8a6a40', 0, -1.1, 0, 6)], TOP = -2.2;
  for (let i = 0; i < 8; i++) { const y = TOP - .13 - i * .26; l.push(box(L * .7, .22, 1.9, cols[i % 6], -L * .15, y, 0), box(L * .7 + .08, .08, 1.98, cols[(i + 3) % 6], -L * .15, y - .12, 0)); if (i > 2) l.push(box(L * .3, .22, 1.8, cols[(i + 2) % 6], L * .35, y, 0), box(L * .3 + .08, .08, 1.88, cols[(i + 5) % 6], L * .35, y - .12, 0)); }
  l.push(box(.06, .6, 1.4, '#fff8e8', L * .5 + .04, TOP - 1.1, 0), box(1.7, .7, .06, '#fff8e8', -L * .15, TOP - .75, .98), box(1.9, .1, .5, '#ff4a7a', -L * .15, TOP - .35, 1.2)); for (const a of [-1.2, 1.35]) for (const b of [-.85, .85]) l.push(cyl(.42, .42, .3, '#4a3a5a', a, TOP - 2.15, b, 14, 'rotateX'), cyl(.2, .2, .34, '#ffd21a', a, TOP - 2.15, b, 10, 'rotateX'));
  const bob = solid(l, .03); bob.position.set(x, H, z); bob.rotation.y = yaw; g.add(bob); keep(g, bob);
  // candy: one draw, flies by hand, lies where it lands
  const N = 170, candy = swarm(g, mergeGeometries([ball(.17, '#ffffff', 0, 0, 0, 7), part(new THREE.ConeGeometry(.13, .2, 6).rotateZ(Math.PI / 2), '#ffffff', -.24, 0, 0), part(new THREE.ConeGeometry(.13, .2, 6).rotateZ(-Math.PI / 2), '#ffffff', .24, 0, 0)]), toon('#fff'), N), bits = [], tint = cols.map(q => new THREE.Color(q)); for (let i = 0; i < N; i++) candy.setColorAt(i, tint[i % 6]);
  const middle = V(0, 0, 0), down = V(0, 0, 0), len = -TOP + 1.05; // the middle of the truck, from the rope
  const centre = () => { down.set(Math.sin(P.a.x), -1, Math.sin(P.a.z)).normalize(); return middle.set(x, H, z).addScaledVector(down, len); };
  P.burst = f => {
    if (P.done) return; P.done = true; const m = centre().clone(); bob.visible = false;
    for (let i = 0; i < N; i++) bits.push({ p: V(m.x + rnd(-1.8, 1.8), m.y + rnd(-.8, .8), m.z + rnd(-.8, .8)), v: V(rnd(-9, 9), rnd(3, 13), rnd(-9, 9)), r: rnd(0, 6.3), w: rnd(-9, 9), still: false });
    spray(g, m, cols, 60, 9, .8); sfx.gumballs(m); sfx.cheer(.7); g.quake?.(m, .4, 14); if (f?.human) { g.addScore(400, 'PINATA', m, f); g.stampEvent('pinata', f); } g.say('Happy birthday! Candy everywhere.', 3, '#ffb0e0', 2);
  };
  P.drop = () => { rope.visible = false; const t = nearestTruck(g, x, z, 16); g.after(.05, () => P.burst(P.by || t?.fighter)); };
  P.knock = (f, dir, power) => { if (P.done || g.time < P.next) return; P.next = g.time + .9; P.hits++; P.by = f || P.by; P.v.addScaledVector(dir, power); const m = centre(); spray(g, m, cols, 24, 5, .7); sfx.thunk(m, 1); if (P.hits >= 3) P.burst(f || P.by); else if (f?.human) g.say(P.hits === 1 ? 'Two more ought to do it.' : 'One more!', 2, '#ffb0e0', 2); };
  P.blast = (p, power, by) => { if (!P.done && p.distanceTo(centre()) < 3 + power * 4) P.knock(by?.fighter, V(middle.x - p.x, 0, middle.z - p.z).normalize(), 1.6 * power); };
  tick(g, dt => {
    if (!P.done) {
      const m = centre();
      for (const t of g.trucks) { if (t.dead) continue; const p = t.body.position; if (Math.abs(p.y + .5 - m.y) > 2.6) continue; const ox = m.x - p.x, oz = m.z - p.z, d = Math.hypot(ox, oz), v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (d > 3) continue;
        const push = (3 - d) * 16 * dt; if (d > .1) { P.v.x += ox / d * push; P.v.z += oz / d * push; } if (sp > 4.5) P.knock(t.fighter, V(v.x / sp, 0, v.z / sp), Math.min(2.6, sp * .14)); if (P.done) return; }
      P.v.x += -P.a.x * 2.6 * dt; P.v.z += -P.a.z * 2.6 * dt; P.v.multiplyScalar(1 - .35 * dt); P.a.addScaledVector(P.v, dt); for (const k of ['x', 'z']) if (Math.abs(P.a[k]) > 1.25) { P.a[k] = Math.sign(P.a[k]) * 1.25; P.v[k] *= -.3; }
      centre(); bob.quaternion.setFromUnitVectors(V(0, -1, 0), down).multiply(Q.setFromAxisAngle(UP, yaw)); return;
    }
    if (!bits.length || P.still) return; let live = false;
    for (let i = 0; i < N; i++) { const b = bits[i]; if (b.still) continue; live = true; b.v.y -= 14 * dt; b.p.addScaledVector(b.v, dt); b.r += b.w * dt; const y = g.heightAt(b.p.x, b.p.z) + .14; if (b.p.y < y) { b.p.y = y; b.v.y *= -.45; b.v.x *= .65; b.v.z *= .65; b.w *= .5; if (Math.abs(b.v.y) < .7) b.still = true; } candy.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(E.set(b.r, b.r * .7, 0)), S1)); }
    candy.instanceMatrix.needsUpdate = true; if (!live) P.still = true;
  });
}
