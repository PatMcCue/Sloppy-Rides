// Tumbleweeds: a dry, open tangle of curved twigs (not a wireframe ball), rolling on a gusty wind. They lope along,
// hop when they catch a bump or a gust, slow in the lulls, and burst into twigs if a truck hits one; a new one rolls
// in from upwind a little later.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './kit.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const GEOS = [];
// branches grow from near the middle and curl round the outside, so the silhouette is round but you can see through it
function weedGeo(seed) {
  if (GEOS[seed]) return GEOS[seed];
  const parts = [], col = new THREE.Color(), c1 = new THREE.Color('#b8925a'), c2 = new THREE.Color('#7a5a34');
  for (let i = 0; i < 34; i++) {
    const a = rnd(0, 6.283), b = Math.acos(rnd(-1, 1)), dir = V(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
    const side = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).cross(dir).normalize(), pts = [];
    const r0 = rnd(.05, .3), r1 = rnd(.75, 1), curl = rnd(.6, 1.6);
    for (let k = 0; k <= 5; k++) { const t = k / 5, r = r0 + (r1 - r0) * t; pts.push(dir.clone().multiplyScalar(r).addScaledVector(side, Math.sin(t * curl) * .35 * t)); }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 6, rnd(.008, .02), 3, false);
    col.copy(c1).lerp(c2, Math.random()); const n = g.attributes.position.count, cs = new Float32Array(n * 3); for (let k = 0; k < n; k++) { cs[k * 3] = col.r; cs[k * 3 + 1] = col.g; cs[k * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(cs, 3)); g.deleteAttribute('uv'); parts.push(g);
  }
  return (GEOS[seed] = mergeGeometries(parts));
}
let MAT = null;

// opts.wind: [x, z] prevailing wind (m/s-ish push), opts.wrap: { x0, x1, z0, z1 } where they re-enter
export function tumbleweeds(g, n, area, opts = {}) {
  const wind = V(opts.wind?.[0] ?? 1, 0, opts.wind?.[1] ?? .2).normalize(), list = [];
  MAT = MAT || toon('#fff', { vc: true, side: THREE.DoubleSide });
  const make = (x, z) => {
    const s = rnd(.45, .9), m = new THREE.Mesh(weedGeo(Math.floor(rnd(0, 4))), MAT); m.scale.setScalar(s); m.castShadow = true; m.userData.noBake = true;
    const y = (g.heightAt?.(x, z) ?? 0) + s;
    const b = new CANNON.Body({ mass: 2, material: g.mats.debris, linearDamping: .25, angularDamping: .1 }); b.addShape(new CANNON.Sphere(s * .9)); b.position.set(x, y, z);
    b.collisionFilterGroup = 8; b.collisionFilterMask = 1 | 2 | 16; // tumbles over the ground, doesn't argue with trucks
    m.position.set(x, y, z); const d = g.dynamic(m, b); const w = { m, b, d, s, ph: rnd(0, 99), gone: 0 }; list.push(w); return w;
  };
  for (let i = 0; i < n; i++) make(rnd(area.x0, area.x1), rnd(area.z0, area.z1));
  let t = 0;
  (g.tickers || (g.tickers = [])).push(dt => {
    t += dt;
    for (const w of list) {
      const b = w.b;
      if (w.gone > 0) { if ((w.gone -= dt) <= 0) { const z = rnd(area.z0, area.z1), x = wind.x > 0 ? area.x0 : area.x1; b.position.set(x, (g.heightAt?.(x, z) ?? 0) + w.s + 1, z); b.velocity.set(wind.x * 3, 0, wind.z * 3); w.m.visible = true; b.collisionFilterMask = 1 | 2 | 16; } continue; }
      // gusts: the wind builds and drops on a slow wobble, different for each weed so they don't move as a pack
      const gust = .35 + .65 * Math.max(0, Math.sin(t * .45 + w.ph) * .6 + Math.sin(t * 1.3 + w.ph * 2) * .4 + .3);
      b.wakeUp(); b.applyForce(new CANNON.Vec3(wind.x * 7 * gust, 0, wind.z * 7 * gust + Math.sin(t * .7 + w.ph) * 1.5), b.position);
      const gy = g.heightAt?.(b.position.x, b.position.z) ?? 0, onGround = b.position.y < gy + w.s + .08;
      if (onGround && gust > .75 && Math.random() < dt * 1.6) b.velocity.y += rnd(2, 4.5); // a hop as a gust catches it
      // roll to match travel (the sphere has little grip on its own)
      const v = b.velocity; if (onGround) { b.angularVelocity.x += (v.z / w.s - b.angularVelocity.x) * dt * 4; b.angularVelocity.z += (-v.x / w.s - b.angularVelocity.z) * dt * 4; }
      // a truck through it: twigs everywhere, gone, another rolls in later
      for (const tr of g.trucks) { if (tr.dead) continue; const p = tr.body.position, dx = p.x - b.position.x, dz = p.z - b.position.z; if (dx * dx + dz * dz < (w.s + 1.6) ** 2 && Math.abs(p.y - b.position.y) < 2.5 && Math.hypot(tr.body.velocity.x, tr.body.velocity.z) > 3) { burst(g, w, tr.body.velocity); break; } }
      const B = opts.wrap || area;
      if (b.position.x > B.x1 + 4 || b.position.x < B.x0 - 4 || b.position.z > B.z1 + 4 || b.position.z < B.z0 - 4) w.gone = rnd(2, 6), w.m.visible = false, b.collisionFilterMask = 0, b.velocity.set(0, 0, 0);
    }
  });
  return list;
}
function burst(g, w, v) {
  const at = w.b.position;
  for (let i = 0; i < 26; i++) g.fx.emit('dust', V(at.x + rnd(-.5, .5), at.y + rnd(-.4, .4), at.z + rnd(-.5, .5)), { vel: V(v.x * .3 + rnd(-3, 3), rnd(1, 4), v.z * .3 + rnd(-3, 3)), size: .12, grow: .04, life: rnd(1, 2), tint: '#a8865a', grav: 3 });
  for (let i = 0; i < 6; i++) g.fx.emit('dust', V(at.x, at.y, at.z), { vel: V(rnd(-2, 2), rnd(.5, 2), rnd(-2, 2)), size: .5, grow: 1.6, life: .9, tint: '#c8a878' });
  w.m.visible = false; w.gone = rnd(4, 9); w.b.collisionFilterMask = 0; w.b.velocity.set(0, 0, 0); w.b.position.y = -50;
}
