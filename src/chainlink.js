// Chain-link fence panels that behave like chain-link when a truck goes through them. A panel stands as an ordinary
// Breakable until it's hit; then the real one is hidden and a bendable copy takes over (wire, rail and posts deformed by
// one function), so it never blocks or snags anybody. Two endings:
//   flat: the panel folds down ahead of the bumper, wrapping it where the truck hit, and lies crumpled on the ground
//   over: hit fast and square, it rips off its posts and scrapes up the hood, over the windshield and roof, and off the back
// The panels either side shiver. Driving over a flattened one rattles it.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sfx } from './audio.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = THREE.MathUtils.clamp;
const OVER_ODDS = .55;
const OVER_SPEED = 9; // m/s: slower than this a panel always folds flat

// the bendable copy: x along the panel, y up it, z = thickness of the pipes
function bendy(L, H, wire, steel) {
  const sheet = new THREE.PlaneGeometry(L, H, 18, 12).translate(0, H / 2 + .05, 0);
  const pipe = [new THREE.CylinderGeometry(.04, .04, L, 6, 18, true).rotateZ(Math.PI / 2).translate(0, H + .05, 0)];
  for (const s of [-1, 1]) pipe.push(new THREE.CylinderGeometry(.05, .05, H + .2, 6, 12, true).translate(s * L / 2, (H + .2) / 2, 0));
  const grp = new THREE.Group(), parts = [];
  for (const [geo, mat] of [[sheet, wire], [mergeGeometries(pipe), steel]]) {
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = mat === steel; grp.add(m);
    parts.push({ geo, base: geo.attributes.position.array.slice() });
  }
  return { grp, bend(fn) {
    const o = V(0, 0, 0);
    for (const { geo, base } of parts) {
      const P = geo.attributes.position;
      for (let i = 0; i < P.count; i++) { fn(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], o); P.setXYZ(i, o.x, o.y, o.z); }
      P.needsUpdate = true; geo.computeVertexNormals();
    }
  } };
}

// The line a panel slides along over a truck, seen from the side: up the front, over the cab and roof, off the tail.
// Points are (z, y) in the truck's own frame, with the length so far.
function profile(t) {
  const B = t.m.physics.boxes, zF = Math.max(...B.map(b => b[3].z + b[2])), zB = Math.min(...B.map(b => b[3].z - b[2]));
  const top = z => Math.max(-9, ...B.filter(b => Math.abs(z - b[3].z) <= b[2] + .01).map(b => b[3].y + b[1]));
  const pts = [[zF + .15, t.bottom ?? -.6]];
  let y = -9; for (let z = zF; z >= zB; z -= .25) { const h = Math.max(top(z), -.4); if (h > y + .05) pts.push([z + .15, h + .1]); else pts.push([z, h + .1]); y = h; }
  const last = pts[pts.length - 1]; pts.push([last[0] - 6, last[1] + .5]); // past the tail it streams straight back
  let a = 0; const out = [{ a: 0, z: pts[0][0], y: pts[0][1] }];
  for (let i = 1; i < pts.length; i++) { a += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); out.push({ a, z: pts[i][0], y: pts[i][1] }); }
  out.tail = zB; return out;
}
function along(pr, a, o) {
  if (a <= 0) { o.z = pr[0].z; o.y = pr[0].y + a; return; }
  for (let i = 1; i < pr.length; i++) if (a <= pr[i].a || i === pr.length - 1) { const p = pr[i - 1], q = pr[i], k = (a - p.a) / Math.max(1e-4, q.a - p.a); o.z = p.z + (q.z - p.z) * k; o.y = p.y + (q.y - p.y) * k; return; }
}

// br: the standing panel's Breakable (its obj: x along the panel, z through it). Returns nothing; the panel is gone after.
export function dropPanel(g, br, L, H, wire, steel, other, pre) {
  const obj = br.obj, t = other?.userData?.truck, v = pre?.v || other?.velocity, hs = v ? Math.hypot(v.x, v.z) : 0;
  const at = V(0, H * .4, 0).applyMatrix4(obj.matrixWorld);
  br.broken = true; obj.visible = false; g.W.removeBody(br.body); g.dyn = g.dyn.filter(d => d.body !== br.body);
  const B = bendy(L, H, wire, steel), q = obj.quaternion.clone(), qi = q.clone().invert(), p0 = obj.position.clone();
  B.grp.position.copy(p0); B.grp.quaternion.copy(q); g.S.add(B.grp);
  const lv = v ? V(v.x, 0, v.z).applyQuaternion(qi) : V(0, 0, rnd(-1, 1)), side = Math.sign(lv.z) || 1; // which way it's pushed
  const u0 = t ? clamp(V(other.position.x, 0, other.position.z).sub(p0).applyQuaternion(qi).x, -L / 2, L / 2) : 0;
  const seed = rnd(0, 9), ripple = (x, y) => (Math.sin(x * 2.1 + seed) * Math.sin(y * 2.7 + seed * 2) + .6 * Math.sin(x * 4.3 + y * 3.1 + seed)) * .5;
  sfx.chainlink(at, clamp(hs / 14, .35, 1.2)); if (hs > 4) g.fx.sparks(at, Math.round(4 + hs * .5));
  t?.feel?.(.3, .7, 260, 1.2);
  shiver(g, br, at, hs);
  const back = t ? Math.sign(t.speed()) < 0 : false; // reversing through it: the tail does the pushing
  const over = t && !back && !t.dead && hs > OVER_SPEED && Math.abs(lv.z) > hs * .7 && Math.abs(u0) < L * .3 && t.up().y > .85 && !t.fenced && Math.random() < OVER_ODDS;
  (g.tickers ||= []).push(over ? overTruck() : foldFlat());

  function foldFlat() {
    let th = 0, w = clamp(hs * .25, .6, 3), T = 0, done = false, cool = 0;
    const zF = !t ? 0 : back ? Math.min(...t.m.physics.boxes.map(b => b[3].z - b[2])) : Math.max(...t.m.physics.boxes.map(b => b[3].z + b[2])), nose = V(0, 0, 0);
    const pose = (th, settle) => B.bend((x, y, z, o) => {
      // round the bumper it's pushed ahead of the rest; away from it the wire lags and the posts lean in
      const d = Math.abs(x - u0), k = Math.exp(-d * d * .35), a = Math.min(Math.PI / 2, th * (.72 + .28 * k) + settle * Math.PI / 2 * .28 * (1 - k)), c = Math.cos(a), s = Math.sin(a);
      const lie = s * s, lump = lie * (.07 + .07 * ripple(x, y)) * Math.min(1, y);
      o.set(x * (1 - .03 * lie), y * c + z * s + .05 + lump, side * (y * s + .5 * k * Math.sin(y / H * Math.PI) * c) + z * c);
    });
    return dt => {
      if (done) { // lying there: anyone driving over it rattles it
        if (g.time < cool) return;
        for (const k of g.trucks) { const b = k.body, sp = Math.hypot(b.velocity.x, b.velocity.z); if (k.dead || sp < 3) continue; const l = V(b.position.x, 0, b.position.z).sub(p0).applyQuaternion(qi); if (Math.abs(l.x) < L / 2 && l.z * side > -1 && l.z * side < H + 1 && Math.abs(b.position.y - p0.y) < 2.5) { cool = g.time + .5; sfx.chainlink(V(b.position.x, p0.y, b.position.z), Math.min(.45, sp / 40)); break; } }
        return;
      }
      T += dt; w += dt * (2 + 9 * Math.sin(th)); th += w * dt; // its own weight
      if (t && !t.dead && T < 2) { // and the bumper leaning on it
        const b = t.body; nose.set(0, 0, zF).applyQuaternion(b.quaternion); const s = (V(b.position.x + nose.x, 0, b.position.z + nose.z).sub(p0).applyQuaternion(qi).z) * side;
        if (s > 0) th = Math.max(th, Math.atan2(s, .9), s > 2.4 ? 1.5 : 0);
      }
      if (th >= Math.PI / 2) { done = true; pose(Math.PI / 2, 1); sfx.chainlink(at, .3); for (let i = 0; i < 6; i++) g.fx.emit('dust', p0.clone().add(V(rnd(-L / 2, L / 2), .2, side * rnd(0, H)).applyQuaternion(q)), { vel: V(rnd(-1, 1), rnd(.4, 1), rnd(-1, 1)), size: .5, grow: 1.6, life: .8 }); }
      else pose(th, clamp((th - 1) / .57, 0, 1));
    };
  }

  function overTruck() {
    t.fenced = true; const pr = profile(t), tail = pr[pr.length - 2].a, W = 1.25, o2 = { y: 0, z: 0 }, uc = u0;
    let slide = 0, T = 0, fly = null, scrape = 0, done = false;
    // the shape in the truck's frame: every row of wire sits at its own distance along the line over the truck
    const wrap = () => B.bend((x, y, z, o) => {
      along(pr, y - .3 + slide, o2); const X = (x - uc) * side, hang = Math.max(0, Math.abs(X) - W);
      const flap = Math.sin(T * 26 + x * 2 + y * 1.6) * .1 * Math.min(1, slide);
      o.set(Math.sign(X || 1) * (Math.min(Math.abs(X), W) + hang * .8), o2.y + z + flap * (.3 + hang) - hang * hang * .12, o2.z - hang * .75);
    });
    const land = [];
    return dt => {
      if (done) return; T += dt;
      if (!fly) {
        const b = t.body; B.grp.position.set(b.position.x, b.position.y, b.position.z); B.grp.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
        const sp = Math.hypot(b.velocity.x, b.velocity.z);
        slide += dt * Math.max(5, sp * .62) * Math.min(1, .35 + T * 2.5); wrap(); // it wants to stay put; the truck drives out from under it
        if ((scrape -= dt) <= 0) { scrape = .16; const p = V(rnd(-1, 1), 0, 0); along(pr, slide + 1.5, o2); p.y = o2.y; p.z = o2.z; B.grp.localToWorld(p); g.fx.sparks(p, 3); sfx.chainlink(p, .35); }
        if (slide + H * .5 > tail || t.dead || t.up().y < .5) {
          t.fenced = false; fly = { v: V(b.velocity.x * .45, 3.2, b.velocity.z * .45), w: rnd(3, 5), a: 0, k: 0 };
          // let go of the truck: turn about its own middle from here on
          B.grp.updateMatrixWorld(); const c = new THREE.Box3(); for (const m of B.grp.children) { m.geometry.computeBoundingBox(); c.union(m.geometry.boundingBox); } const mid = c.getCenter(V(0, 0, 0));
          for (const m of B.grp.children) { const P = m.geometry.attributes.position; land.push({ P, from: P.array.slice().map((x, i) => x - mid.getComponent(i % 3)) }); }
          B.grp.position.copy(B.grp.localToWorld(mid.clone())); fly.q = B.grp.quaternion.clone();
          fly.yaw = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(b.velocity.x, b.velocity.z));
          land.forEach(({ from }, n) => { land[n].to = flat(n, from.length); });
        }
        return;
      }
      // in the air: tumbling, springing back toward flat; then it slaps down and stays
      fly.v.y -= 11 * dt; B.grp.position.addScaledVector(fly.v, dt); fly.a += fly.w * dt; fly.k = Math.min(1, fly.k + dt * 1.6);
      const gy = g.heightAt(B.grp.position.x, B.grp.position.z), h = B.grp.position.y - gy;
      const near = clamp(1 - h / 1.6, 0, 1);
      for (const { P, from, to } of land) { for (let i = 0; i < from.length; i++) P.array[i] = from[i] + (to[i] - from[i]) * Math.max(fly.k, near); P.needsUpdate = true; }
      const spin = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -fly.a); B.grp.quaternion.copy(fly.yaw).multiply(spin.slerp(new THREE.Quaternion(), near));
      if (h < .08 && fly.v.y < 0) { done = true; B.grp.position.y = gy + .06; B.grp.quaternion.copy(fly.yaw); for (const { P, to } of land) { P.array.set(to); P.needsUpdate = true; } sfx.chainlink(B.grp.position, .7); for (let i = 0; i < 8; i++) g.fx.emit('dust', B.grp.position.clone().add(V(rnd(-2, 2), .2, rnd(-2, 2))), { vel: V(rnd(-1, 1), rnd(.4, 1), rnd(-1, 1)), size: .5, grow: 1.6, life: .8 }); }
    };
  }
  // lying flat on its own, crumpled, centred on its middle: the resting shape of mesh n (0 the wire, 1 the pipes)
  function flat(n, len) {
    const F = bendy(L, H, wire, steel), out = new Float32Array(len);
    F.bend((x, y, z, o) => o.set(x * .96, z + .06 + .09 * Math.abs(ripple(x, y)), y - H / 2)); out.set(F.grp.children[n].geometry.attributes.position.array);
    for (const m of F.grp.children) m.geometry.dispose(); return out;
  }
}

// the standing panels next door shake on their posts for a second
function shiver(g, hit, at, hs) {
  for (const b of g.breakables) {
    if (b === hit || b.broken || b.name !== hit.name || b.body.type !== CANNON.Body.STATIC || b.shaking) continue;
    const d = b.obj.position.distanceTo(hit.obj.position); if (d > 9) continue;
    b.shaking = true; const q0 = b.obj.quaternion.clone(), amp = Math.min(.09, .02 + hs * .005), e = new THREE.Quaternion(), ax = V(1, 0, 0); let t = 0;
    g.tickers.push(dt => { if (!b.shaking) return; t += dt; const k = Math.max(0, 1 - t / 1.1); b.obj.quaternion.copy(q0).multiply(e.setFromAxisAngle(ax, Math.sin(t * 34) * amp * k * k)); if (!k) b.shaking = false; });
  }
}
