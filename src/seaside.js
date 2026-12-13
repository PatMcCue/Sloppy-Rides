// Life on and off Vinegar Pier: gulls perched on the rails that scatter when a truck comes and drift back later,
// surfers catching the little break either side of the pier and paddling back out, swimmers bobbing inside the
// buoys, and every so often something going by offshore: a sailboat, a big white yacht, a fishing boat, a jet ski.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from './shape.js';
import { toon, addOutline } from './kit.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const out = (m, w = .015) => { m.castShadow = true; addOutline(m, w); return m; };
const nb = o => { o.traverse(m => { m.userData.noBake = true; if (m.isMesh && !m.userData.outline) m.castShadow = true; }); return o; };

// ---------- gulls ----------
function gullModel() {
  const root = new THREE.Group(), wht = toon('#f8f6ee'), gry = toon('#9aa4ae'), yel = toon('#f2b51c');
  const body = out(PO(new THREE.Mesh(new Ball(.16, 12, 8), wht), 0, .22, 0)); body.scale.set(.8, .8, 1.5); root.add(body);
  const head = new THREE.Group(); head.position.set(0, .36, .18); root.add(head);
  head.add(out(PO(new THREE.Mesh(new Ball(.085, 10, 8), wht), 0, 0, 0)), PO(new THREE.Mesh(new Cone(.025, .12, 6).rotateX(Math.PI / 2), yel), 0, -.01, .12));
  for (const s of [-1, 1]) head.add(PO(new THREE.Mesh(new Ball(.015, 6, 4), toon('#111')), s * .05, .02, .05));
  const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * .1, .27, 0); root.add(w); const m = out(PO(new THREE.Mesh(new Box(.4, .02, .2, 2, 1, 1, { r: .01 }), gry), s * .2, 0, -.02)); w.add(m); const tip = PO(new THREE.Mesh(new Box(.12, .021, .12), toon('#222')), s * .38, 0, -.06); w.add(tip); w.rotation.z = s * -1.35; return { w, s }; });
  const tail = PO(new THREE.Mesh(new Box(.12, .02, .14), wht), 0, .24, -.25); root.add(tail);
  for (const s of [-1, 1]) root.add(PO(new THREE.Mesh(new Cyl(.008, .008, .12, 4), yel), s * .04, .06, 0));
  return nb(root), { root, head, wings };
}
function gulls(g, perches) {
  const list = perches.map(([x, y, z]) => { const G = gullModel(); G.root.position.set(x, y, z); G.root.rotation.y = rnd(0, 6.3); g.add(G.root); return { G, home: V(x, y, z), state: 'perch', t: rnd(0, 9), back: 0, vel: V(0, 0, 0), ang: 0 }; });
  return dt => {
    for (const q of list) {
      const G = q.G, p = G.root.position; q.t += dt;
      if (q.state === 'perch') {
        G.head.rotation.y = Math.sin(q.t * .7) * .8 * (Math.sin(q.t * .23) > .3 ? 1 : 0); for (const k of G.wings) k.w.rotation.z = k.s * -1.35;
        if (Math.random() < dt * .05) { G.head.rotation.x = -.6; sfx.squawk?.(p); } else G.head.rotation.x *= .9;
        for (const t of g.trucks) { if (t.dead) continue; const tp = t.body.position; if (Math.hypot(tp.x - p.x, tp.z - p.z) < 9 && Math.hypot(t.body.velocity.x, t.body.velocity.z) > 2) { q.state = 'fly'; q.back = rnd(18, 30); q.ang = Math.atan2(p.z - tp.z, p.x - tp.x); q.vel.set(Math.cos(q.ang) * 6, 5, Math.sin(q.ang) * 6); if (Math.random() < .5) sfx.squawk?.(p); break; } }
      } else if (q.state === 'fly') { // up and away out over the water, circling
        q.back -= dt; q.ang += dt * .6; q.vel.lerp(V(Math.cos(q.ang) * 7, p.y < q.home.y + 12 ? 2.5 : 0, Math.sin(q.ang) * 7), dt * 1.5); p.addScaledVector(q.vel, dt);
        G.root.rotation.y = Math.atan2(q.vel.x, q.vel.z); const f = Math.sin(q.t * 11) * .7; for (const k of G.wings) k.w.rotation.z = k.s * f;
        if (q.back <= 0) q.state = 'return';
      } else { // glide home and land
        const d = q.home.clone().sub(p), L = d.length(); p.addScaledVector(d.normalize(), Math.min(L, dt * 6)); G.root.rotation.y = Math.atan2(d.x, d.z);
        const f = L < 3 ? Math.sin(q.t * 14) * .8 : .1; for (const k of G.wings) k.w.rotation.z = k.s * f;
        if (L < .05) q.state = 'perch';
      }
    }
  };
}

// ---------- people in the water ----------
const SKIN = ['#f2c8a0', '#c89060', '#8a5a3a', '#e8b890', '#5a3a28'];
function person(suit, lying) {
  const root = new THREE.Group(), skin = toon(pick(SKIN)), wet = toon(suit), hair = toon(pick(['#2a1a10', '#d8b060', '#6a3a1a', '#111']));
  const torso = out(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.16, .4, 4, 10), wet), 0, .55, 0)); root.add(torso);
  const head = out(PO(new THREE.Mesh(new Ball(.12, 10, 8), skin), 0, 1, 0)); root.add(head); head.add(PO(new THREE.Mesh(new Ball(.125, 10, 6, 0, 6.3, 0, 1.4), hair), 0, .02, -.01));
  const arms = [-1, 1].map(s => { const a = new THREE.Group(); a.position.set(s * .2, .78, 0); root.add(a); a.add(out(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.05, .45, 3, 6), skin), 0, -.27, 0))); return a; });
  const legs = [-1, 1].map(s => { const l = new THREE.Group(); l.position.set(s * .09, .32, 0); root.add(l); l.add(out(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.06, .45, 3, 6), wet), 0, -.28, 0))); return l; });
  nb(root); return { root, arms, legs, head };
}
function surfer(g, x0, x1, zOut, zIn, wy) {
  const P = person(pick(['#1a1a1e', '#2a3a5a', '#1a1a1e'])), root = new THREE.Group(); g.add(root);
  const boardC = pick(['#ff5a3a', '#ffd21a', '#3ad0ff', '#f4f4f0', '#7aff5a']);
  const board = out(new THREE.Mesh(new Ball(1, 16, 6), toon(boardC))); board.scale.set(.28, .05, 1.1); root.add(board);
  const stripe = new THREE.Mesh(new Box(.04, .052, 1.8), toon('#fff')); stripe.position.y = .005; root.add(stripe);
  root.add(P.root); nb(root);
  const st = { phase: 'paddle', t: rnd(0, 10), x: rnd(x0, x1), z: zOut, dir: Math.random() < .5 ? 1 : -1 };
  return dt => {
    st.t += dt; const swell = Math.sin(st.t * 1.4 + st.x * .1) * .12;
    if (st.phase === 'paddle') { // lying on the board, arms windmilling, heading out
      st.z = Math.min(zOut, st.z + dt * 1.2); root.position.set(st.x, wy + .05 + swell, st.z); root.rotation.set(0, 0, 0);
      P.root.position.set(0, .12, -.15); P.root.rotation.set(-Math.PI / 2, 0, 0); P.arms.forEach((a, i) => { a.rotation.x = Math.sin(st.t * 4 + i * Math.PI) * 1.4 + 1.6; a.rotation.z = 0; }); P.legs.forEach(l => l.rotation.x = 0);
      if (st.z >= zOut && Math.random() < dt * .25) { st.phase = 'ride'; st.dir = Math.random() < .5 ? 1 : -1; }
    } else { // up and riding the wave in at an angle, carving
      st.z -= dt * 3.2; st.x += st.dir * dt * 3.5; if (st.x > x1 || st.x < x0) st.dir *= -1;
      const carve = Math.sin(st.t * 1.6) * .35;
      root.position.set(st.x, wy + .1 + Math.abs(swell), st.z); root.rotation.set(0, Math.atan2(st.dir * 3.5, -3.2) + carve * .5, carve * .4);
      P.root.position.set(0, .05, 0); P.root.rotation.set(0, Math.PI / 2 * st.dir, 0); P.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * 1.2; a.rotation.x = 0; }); P.legs.forEach((l, i) => l.rotation.z = (i ? -1 : 1) * .25);
      if (Math.random() < dt * 3) g.ripple?.(st.x, st.z, .4, true);
      if (Math.random() < .6) g.fx.emit('water', V(st.x - Math.sin(root.rotation.y) * .9, wy + .1, st.z - Math.cos(root.rotation.y) * .9), { vel: V(rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1)), size: .25, grow: .7, life: .6 });
      if (st.z < zIn) { st.phase = 'paddle'; if (Math.random() < .3) { st.phase = 'paddle'; g.fx.emit('water', V(st.x, wy, st.z), { vel: V(0, 3, 0), size: .6, grow: 1.6, life: .8 }); } } // kicked out (or wiped out)
    }
  };
}
function swimmer(g, cx, cz, wy) {
  const P = person(pick(['#c4161c', '#2f6fb0', '#ff4fa3', '#1a1a1e', '#ffd21a'])); g.add(P.root);
  const cap = new THREE.Mesh(new Ball(.13, 10, 6, 0, 6.3, 0, 1.5), toon(pick(['#fff', '#ffd21a', '#ff5a3a']))); cap.position.y = 1.02; P.root.add(cap); nb(P.root);
  const st = { t: rnd(0, 20), a: rnd(0, 6.3), r: rnd(3, 7), crawl: Math.random() < .6 };
  return dt => {
    st.t += dt; const bob = Math.sin(st.t * 2.2) * .05;
    if (st.crawl) { st.a += dt * .9 / st.r; const x = cx + Math.cos(st.a) * st.r, z = cz + Math.sin(st.a) * st.r; P.root.position.set(x, wy - .55 + bob, z); P.root.rotation.set(-1.25, Math.atan2(-Math.sin(st.a), Math.cos(st.a)), 0); P.arms.forEach((a, i) => a.rotation.x = st.t * 4 + i * Math.PI); P.legs.forEach((l, i) => l.rotation.x = Math.sin(st.t * 9 + i * Math.PI) * .3);
      if (Math.random() < dt * 1.5) g.ripple?.(x, z, .3, true);
      if (Math.random() < .25) g.fx.emit('water', V(x, wy + .05, z), { vel: V(rnd(-.5, .5), rnd(.5, 1.5), rnd(-.5, .5)), size: .15, grow: .4, life: .4 }); }
    else { P.root.position.set(cx + Math.sin(st.t * .2) * 2, wy - .82 + bob, cz); P.root.rotation.set(0, st.t * .1, 0); P.arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * (1.1 + Math.sin(st.t * 2.5) * .3); }); } // treading water
  };
}

// ---------- boats going by offshore ----------
function boatModel(kind) {
  const root = new THREE.Group();
  if (kind === 'jetski') {
    const hull = out(new THREE.Mesh(new Box(.9, .45, 2.6, 2, 1, 4, { r: .18 }), toon(pick(['#ffd21a', '#3ad0ff', '#ff3a6e'])))); hull.position.y = .25; root.add(hull);
    const seat = out(PO(new THREE.Mesh(new Box(.4, .2, 1, 1, 1, 1, { r: .08 }), toon('#1a1a1e')), 0, .55, -.3)); root.add(seat);
    const P = person('#1a1a1e'); P.root.position.set(0, .45, -.2); P.root.scale.setScalar(.95); P.arms.forEach(a => { a.rotation.x = -1.2; }); P.legs.forEach(l => l.rotation.x = -1.1); root.add(P.root);
    return { root, speed: 14, len: 2.6, wake: .8 };
  }
  if (kind === 'yacht') {
    const white = toon('#f8f8f4'), navy = toon('#1c2f55'), glass = toon('#2a3a4a');
    const hull = out(new THREE.Mesh(new Box(5, 2.4, 20, 2, 2, 6, { r: .9 }), white), .03); hull.position.y = .8; root.add(hull);
    root.add(PO(new THREE.Mesh(new Box(5.05, .3, 20.05), navy), 0, .3, 0));
    const deck1 = out(PO(new THREE.Mesh(new Box(4, 1.8, 10, 1, 1, 2, { r: .5 }), white), 0, 2.8, -2), .03); root.add(deck1);
    root.add(PO(new THREE.Mesh(new Box(4.05, .6, 9), glass), 0, 3, -1.8));
    const deck2 = out(PO(new THREE.Mesh(new Box(3.2, 1.3, 5.5, 1, 1, 1, { r: .4 }), white), 0, 4.3, -3), .03); root.add(deck2);
    root.add(PO(new THREE.Mesh(new Box(3.25, .45, 4.6), glass), 0, 4.45, -2.8));
    root.add(PO(new THREE.Mesh(new Cyl(.06, .06, 2.4, 6), white), 0, 6, -4));
    return { root, speed: 5, len: 20, wake: 2 };
  }
  if (kind === 'sail') {
    const hull = out(new THREE.Mesh(new Box(2.2, 1, 8, 2, 1, 4, { r: .45 }), toon('#f4f4f0')), .02); hull.position.y = .3; root.add(hull);
    root.add(PO(new THREE.Mesh(new Cyl(.07, .07, 10, 6), toon('#ccc')), 0, 5.6, .5));
    const sailC = pick(['#f8f8f4', '#ffd21a', '#ff7a5a']);
    const main = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V(0, 1.2, .4), V(0, 10.4, .55), V(0, 1.2, -3.2)]), toon(sailC, { side: THREE.DoubleSide })); main.geometry.computeVertexNormals(); root.add(main);
    const jib = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([V(0, 1.2, .7), V(0, 9.4, .65), V(0, 1.2, 3.8)]), toon('#f8f8f4', { side: THREE.DoubleSide })); jib.geometry.computeVertexNormals(); root.add(jib);
    return { root, speed: 4, len: 8, wake: 1, heel: .12 };
  }
  // the fishing boat: a wheelhouse, outriggers, gulls following it
  const hull = out(new THREE.Mesh(new Box(3.4, 1.8, 11, 2, 2, 4, { r: .6 }), toon('#c4161c')), .025); hull.position.y = .5; root.add(hull);
  root.add(PO(new THREE.Mesh(new Box(3.45, .5, 11.05), toon('#f4f4f0')), 0, 1.2, 0));
  const wh = out(PO(new THREE.Mesh(new Box(2.2, 2, 2.6, 1, 1, 1, { r: .2 }), toon('#f4f4f0')), 0, 2.6, 1.5), .02); root.add(wh);
  root.add(PO(new THREE.Mesh(new Box(2.25, .5, 2.2), toon('#2a3a4a')), 0, 3, 1.5));
  for (const s of [-1, 1]) { const o2 = PO(new THREE.Mesh(new Cyl(.05, .05, 7, 5), toon('#888')), s * 2.5, 4, -1); o2.rotation.z = s * .75; root.add(o2); }
  return { root, speed: 4.5, len: 11, wake: 1.4 };
}
function traffic(g, wy) {
  let next = rnd(6, 14), boat = null;
  return dt => {
    if (!boat && (next -= dt) <= 0) {
      const kind = pick(['sail', 'yacht', 'fishing', 'jetski', 'jetski', 'sail']), B = boatModel(kind), dir = Math.random() < .5 ? 1 : -1;
      const z = kind === 'jetski' ? rnd(95, 130) : kind === 'yacht' ? rnd(190, 240) : rnd(130, 200);
      B.root.position.set(-dir * 260, wy, z); B.root.rotation.y = dir * Math.PI / 2; nb(B.root); g.add(B.root);
      boat = { ...B, dir, t: 0, z, kind };
    }
    if (!boat) return;
    const b = boat; b.t += dt; const p = b.root.position;
    p.x += b.dir * b.speed * dt * (b.kind === 'jetski' ? 1 + .2 * Math.sin(b.t * .8) : 1);
    if (b.kind === 'jetski') { p.z = b.z + Math.sin(b.t * .45) * 18; b.root.rotation.y = b.dir * Math.PI / 2 - Math.cos(b.t * .45) * .5 * b.dir; p.y = wy + Math.max(0, Math.sin(b.t * 3.1)) * .35; b.root.rotation.z = Math.cos(b.t * .45) * .35 * b.dir; }
    else { p.y = wy + Math.sin(b.t * .9) * .15; b.root.rotation.z = (b.heel || 0) * b.dir + Math.sin(b.t * .7) * .03; b.root.rotation.x = Math.sin(b.t * 1.1) * .02; }
    // the wake: white water off the stern, a bow wave
    if (Math.random() < dt * 5) g.ripple?.(p.x - b.dir * b.len * .5, p.z, .5 + .4 * b.wake, true);
    if (Math.random() < .9) { const back = V(-b.dir * b.len * .5, 0, 0); g.fx.emit('water', V(p.x + back.x + rnd(-.5, .5), wy + .1, p.z + rnd(-b.wake, b.wake)), { vel: V(rnd(-.5, .5), rnd(.5, 1.5) * b.wake, rnd(-1, 1)), size: .4 * b.wake, grow: 1.4 * b.wake, life: 1.1 }); }
    if (Math.abs(p.x) > 270) { g.S.remove(b.root); boat = null; next = rnd(18, 45); }
  };
}

export function seaside(g, { shore, waterY, perches }) {
  const tick = [gulls(g, perches)];
  for (const [x0, x1] of [[-90, -25], [25, 90]]) for (let i = 0; i < 2; i++) tick.push(surfer(g, x0, x1, shore + rnd(30, 42), shore + 9, waterY));
  for (const [x, z] of [[-48, shore + 12], [55, shore + 14], [-70, shore + 18]]) tick.push(swimmer(g, x, z, waterY));
  // a line of swim buoys marking where the swimmers are meant to stay
  const buoy = toon('#ff7a1a');
  for (let x = -80; x <= -36; x += 4) { const b = PO(new THREE.Mesh(new Ball(.25, 10, 8), buoy), x, waterY + .05, shore + 24); nb(b); g.add(b); }
  tick.push(traffic(g, waterY));
  (g.tickers || (g.tickers = [])).push(dt => { for (const f of tick) f(dt); });
}
