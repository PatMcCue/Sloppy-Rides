// Mud pits: sloppy, glossy holes of churned mud on the dirt levels. Drive through and the mud drags at the tyres
// (a bit, never enough to strand you), rooster-tails brown spray and clods off every wheel, splatters the camera
// if you're close, and cakes onto the truck from the wheels up. The mud stays on, drying from dark and wet to pale
// and crusty, until you drive through water (puddles, the creek, the lake) and it washes off.
//   mudPit(g, x, z, rx, rz, yaw) places one; findMudSpot(g, candidates, rx) picks a flat, open spot from a list.
//   updateMud(g, dt) runs every frame from game.js when the level has any.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { paint, toon } from './kit.js';
import { sfx } from './fx.js';
import { wear } from './surface.js';
import { blob } from './blobs.js';

const rnd = (a, b) => a + Math.random() * (b - a);
let TEX = null;
function mudTextures() { // colour, wetness (roughness) and bumps for the pit, drawn once and shared
  if (TEX) return TEX;
  const N = 512, hgt = new Float32Array(N * N);
  // height: lumpy churned mud, a few tyre ruts curving through, a raised lip round the edge
  const blobs = Array.from({ length: 260 }, () => [Math.random() * N, Math.random() * N, rnd(4, 30), rnd(-1, 1)]);
  const ruts = Array.from({ length: 5 }, () => { const a = rnd(0, 6.28), c = rnd(-.25, .25); return [a, c, rnd(-120, 120)]; });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0; const u = x / N * 2 - 1, v = y / N * 2 - 1, r = Math.hypot(u, v);
    h += Math.sin(x * .09 + Math.sin(y * .05) * 2) * .15 + Math.sin(y * .11 + Math.sin(x * .04) * 3) * .15;
    for (const [a, c, off] of ruts) { const ca = Math.cos(a), sa = Math.sin(a), px = (x - N / 2) * ca + (y - N / 2) * sa, py = -(x - N / 2) * sa + (y - N / 2) * ca + off + c * px * px / N; for (const w of [-22, 22]) { const d = Math.abs(py - w); if (d < 9) h -= (1 - d / 9) * .9; else if (d < 14) h += (1 - (d - 9) / 5) * .35; } }
    h += Math.max(0, 1 - Math.abs(r - .82) / .12) * 1.1; // the lip
    hgt[y * N + x] = h;
  }
  for (const [bx, by, br, bh] of blobs) { const x0 = Math.max(0, bx - br | 0), x1 = Math.min(N - 1, bx + br | 0), y0 = Math.max(0, by - br | 0), y1 = Math.min(N - 1, by + br | 0);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const d = Math.hypot(x - bx, y - by) / br; if (d < 1) hgt[y * N + x] += bh * .5 * (1 - d * d); } }
  const col = paint(N, N, (c) => {
    const im = c.createImageData(N, N), D = im.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, h = hgt[i], u = x / N * 2 - 1, v = y / N * 2 - 1, r = Math.hypot(u, v), n = Math.random() * .08;
      const wet = Math.max(0, Math.min(1, (r < .7 ? 1 : 1 - (r - .7) / .2) - h * .35)); // pools in the low spots and the middle
      const dry = 1 - wet, k = .78 + n + h * .06;
      D[i * 4] = (66 * wet + 124 * dry) * k; D[i * 4 + 1] = (42 * wet + 92 * dry) * k; D[i * 4 + 2] = (20 * wet + 56 * dry) * k;
      D[i * 4 + 3] = Math.max(0, Math.min(255, (1 - (r - .88) / .1) * 255 + (Math.random() - .5) * 60)); // ragged edge
    }
    c.putImageData(im, 0, 0);
  });
  const rough = paint(N, N, (c) => {
    const im = c.createImageData(N, N), D = im.data;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, r = Math.hypot(x / N * 2 - 1, y / N * 2 - 1), wet = Math.max(0, Math.min(1, (r < .7 ? 1 : 1 - (r - .7) / .2) - hgt[i] * .35));
      const g = 255 * (.97 - wet * .6) + (Math.random() - .5) * 20; D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = g; D[i * 4 + 3] = 255; }
    c.putImageData(im, 0, 0);
  });
  const nrm = paint(N, N, (c) => {
    const im = c.createImageData(N, N), D = im.data, H = (x, y) => hgt[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (H(x + 1, y) - H(x - 1, y)) * 1.6, dy = (H(x, y + 1) - H(x, y - 1)) * 1.6, l = Math.hypot(dx, dy, 1), i = (y * N + x) * 4;
      D[i] = (-dx / l * .5 + .5) * 255; D[i + 1] = (dy / l * .5 + .5) * 255; D[i + 2] = (1 / l * .5 + .5) * 255; D[i + 3] = 255; }
    c.putImageData(im, 0, 0);
  });
  for (const t of [rough, nrm]) t.colorSpace = THREE.NoColorSpace;
  return (TEX = { col, rough, nrm });
}

const TAU = Math.PI * 2, smooth01 = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// where (wx, wz) falls in a pit's own outline: 1 = on the edge, 0 = the middle (rx, rz = the full pit size)
const pitT = (x, z, rx, rz, c, s, sh, wx, wz) => { const dx = wx - x, dz = wz - z, u = (dx * c - dz * s) / rx, v = (dx * s + dz * c) / rz; return Math.hypot(u, v) / sh.at(Math.atan2(v, u)); };

// On terrain, a bog sits in a hollow: lower the ground under it (height map, the drawn terrain and the physics all
// together) so it reads as low ground that water and dirt drained into, with a soft rim all round.
function dent(g, x, z, rx, rz, c, s, sh, depth) {
  const T = g.terrain; if (!T || depth <= 0) return;
  const { grid, nx, nz, es, x0, z0, z1, mesh, hf } = T, reach = Math.max(rx, rz) * sh.max * 1.6 + es;
  const i0 = Math.max(0, Math.floor((x - reach - x0) / es)), i1 = Math.min(nx, Math.ceil((x + reach - x0) / es));
  const j0 = Math.max(0, Math.floor((z - reach - z0) / es)), j1 = Math.min(nz, Math.ceil((z + reach - z0) / es));
  let lo = Infinity;
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
    const t = pitT(x, z, rx, rz, c, s, sh, x0 + i * es, z0 + j * es), d = depth * (1 - smooth01(.25, 1.55, t)); if (d <= .001) continue;
    const k = i * (nz + 1) + j; grid[k] = grid[k] - d; lo = Math.min(lo, grid[k]); hf.data[i][nz - j] = grid[k];
  }
  if (lo === Infinity) return;
  if (g.floor && lo < g.floor.position.y + .3) g.floor.position.y = lo - .6; // the flat catch-floor under every level must not poke through
  hf.update(); hf.updateMinValue(); hf.updateMaxValue(); T.body.updateAABB?.();
  const P = mesh.geometry.attributes.position;
  for (let k = 0; k < P.count; k++) { const px = P.getX(k), pz = P.getZ(k); if (Math.abs(px - x) <= reach + es && Math.abs(pz - z) <= reach + es) P.setY(k, T.at(px, pz)); }
  P.needsUpdate = true; mesh.geometry.computeVertexNormals(); mesh.geometry.computeBoundingSphere();
}

// one pit: an irregular outline (blobs.js), a hollow in the ground on terrain levels, and a mud surface that pools
// flat in the low middle and thins out to nothing at the edge, so tyres sink into it a little
export function mudPit(g, x, z, rx = 5, rz = rx * .7, yaw = rnd(0, 3), kind) {
  const T = mudTextures(), sh = blob(kind || ['bog', 'bog', 'wallow', 'puddle'][Math.floor(Math.random() * 4)]);
  const c = Math.cos(yaw), s = Math.sin(yaw), H = (wx, wz) => g.heightAt?.(wx, wz) ?? 0;
  const local = (t, a) => { const r = t * sh.at(a), u = Math.cos(a) * r * rx, v = Math.sin(a) * r * rz; return [x + u * c + v * s, z - u * s + v * c]; };
  dent(g, x, z, rx, rz, c, s, sh, g.terrain ? rnd(.5, .7) : 0);
  let lo = Infinity; for (let k = 0; k < 40; k++) { const [wx, wz] = local(Math.sqrt(Math.random()) * .6, rnd(0, TAU)); lo = Math.min(lo, H(wx, wz)); }
  const pool = lo + .28; // the level the slop settles at
  const mat = new THREE.MeshStandardMaterial({ map: T.col, roughnessMap: T.rough, normalMap: T.nrm, normalScale: new THREE.Vector2(.9, .9), roughness: 1, metalness: 0, envMapIntensity: .25,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  mat.userData.noBake = true;
  // a polar mesh: rings out from the middle to past the edge, following the ground (and the pool level in the middle)
  const RINGS = 18, SEG = 72, TM = 1.15, rot = rnd(0, TAU), pos = [], uv = [], idx = [];
  for (let j = 0; j <= RINGS; j++) for (let i = 0; i < (j ? SEG : 1); i++) {
    const t = j / RINGS * TM, a = i / SEG * TAU, [wx, wz] = local(t, a), h = H(wx, wz), fill = Math.max(0, Math.min(.3, pool - h)) * (1 - smooth01(.7, .98, t));
    pos.push(wx, h + .04 + fill, wz); const r = t / TM * .5; uv.push(.5 + Math.cos(a + rot) * r, .5 + Math.sin(a + rot) * r);
  }
  const ring = j => j ? 1 + (j - 1) * SEG : 0;
  for (let i = 0; i < SEG; i++) idx.push(0, 1 + (i + 1) % SEG, 1 + i);
  for (let j = 1; j < RINGS; j++) for (let i = 0; i < SEG; i++) { const a = ring(j) + i, b = ring(j) + (i + 1) % SEG, cc = ring(j + 1) + i, d = ring(j + 1) + (i + 1) % SEG; idx.push(a, b, cc, b, d, cc); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  geo.computeVertexNormals(); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 2; m.userData.camThrough = true; g.add(m);
  // churned clods thrown up round the rim, following the outline
  const clodG = new THREE.IcosahedronGeometry(.5, 1), clodM = toon('#4e3a26'), n = Math.round((rx + rz) * 4.5), clods = new THREE.InstancedMesh(clodG, clodM, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (let i = 0; i < n; i++) { const [wx, wz] = local(rnd(.92, 1.14), rnd(0, TAU)), k = rnd(.18, .5);
    M.compose(new THREE.Vector3(wx, H(wx, wz) + k * .15, wz), Q.setFromEuler(E.set(rnd(0, 3), rnd(0, 6), rnd(0, 3))), new THREE.Vector3(k * rnd(1, 1.8), k * .45, k * rnd(1, 1.6))); clods.setMatrixAt(i, M); }
  clods.receiveShadow = true; g.add(clods);
  (g.mud || (g.mud = [])).push({ x, z, rx: rx * .85, rz: rz * .85, c, s, sh, m, rip: 0, pool });
  g.mudAt = (x, z, k) => inMud(g, x, z, k); // detail.js keeps grass and stones out of it
  return m;
}
export function inMud(g, x, z, k = 1) {
  if (!g.mud) return null;
  for (const p of g.mud) { const dx = x - p.x, dz = z - p.z, u = dx * p.c - dz * p.s, v = dx * p.s + dz * p.c; if (p.sh.inside(u / (p.rx * k), v / (p.rz * k))) return p; }
  return null;
}
// Where a pit goes: from each candidate [x, z], look round within `jitter` metres for open ground with nothing solid on
// it. On terrain, water runs downhill: each try walks down the slope to the bottom of its hollow, and the spot whose
// rim is highest all round (the deepest natural basin) wins. Flat levels take the first clear spot.
const _ray = new CANNON.RaycastResult();
export function findMudSpot(g, cands, rx, rz = rx * .7, jitter = 0) {
  const clear = (x, z) => { _ray.reset(); g.W.raycastClosest(new CANNON.Vec3(x, 40, z), new CANNON.Vec3(x, -5, z), { collisionFilterMask: g.terrain ? ~(2 | 4 | 8 | 16) : 1, skipBackfaces: true }, _ray); return !_ray.hasHit || _ray.hitPointWorld.y < (g.heightAt?.(x, z) ?? 0) + .3; };
  const hilly = !!g.terrain, H = g.heightAt, R = Math.max(rx, rz) * 1.25;
  const loose = hilly ? g.W.bodies.filter(b => b.type !== CANNON.Body.STATIC && !(b.collisionFilterGroup & (4 | 8))) : [];
  const ring = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [R * .7, R * .7], [-R * .7, R * .7], [R * .7, -R * .7], [-R * .7, -R * .7]];
  // the outline can bulge well past the nominal size, so check a close net of points out to there for posts, trees, sheds
  const net = [[0, 0]]; for (const [k, n] of [[.45, 6], [.85, 12], [1.25, 16], [1.6, 20]]) for (let i = 0; i < n; i++) { const a = i / n * TAU + k; net.push([Math.cos(a) * R * k, Math.sin(a) * R * k]); }
  const downhill = (x, z, cx, cz) => { // follow the slope down, a metre a step, staying near the candidate
    for (let k = 0; k < 14; k++) { const e = .8, gx = H(x + e, z) - H(x - e, z), gz = H(x, z + e) - H(x, z - e), l = Math.hypot(gx, gz); if (l < .01) break;
      const nx = x - gx / l, nz = z - gz / l; if (Math.hypot(nx - cx, nz - cz) > jitter * 1.6 + 2 || H(nx, nz) >= H(x, z)) break; x = nx; z = nz; }
    return [x, z];
  };
  for (const [cx, cz] of cands) {
    let best = null, bestS = -Infinity;
    for (let k = 0; k < (jitter ? (hilly ? 18 : 12) : 1); k++) {
      let x = cx + (k ? rnd(-jitter, jitter) : 0), z = cz + (k ? rnd(-jitter, jitter) : 0);
      if (hilly) [x, z] = downhill(x, z, cx, cz);
      if (inMud(g, x, z, 2.2) || (g.puddles && g.inPuddle(x, z)) || g.isWater?.(x, z) || g.waterAt?.(x, z) != null) continue;
      if (!(hilly ? net : ring).every(([dx, dz]) => clear(x + dx, z + dz))) continue;
      if (loose.some(b => Math.hypot(b.position.x - x, b.position.z - z) < R * .85 + Math.min(1, b.boundingRadius))) continue; // outhouses, bales, drums: a ray from above misses props that haven't settled yet
      if (!hilly) return [x, z];
      // a basin: no side much lower than the middle (it would drain away), and not a cliff either
      const h0 = H(x, z), rim = ring.slice(1).map(([dx, dz]) => H(x + dx * 1.3, z + dz * 1.3) - h0);
      if (Math.min(...rim) < -.35 || Math.max(...rim) > 2.2) continue;
      const sc = Math.min(...rim) * 2 + rim.reduce((a, b) => a + b, 0) / rim.length - Math.hypot(x - cx, z - cz) * .02;
      if (sc > bestS) { bestS = sc; best = [x, z]; }
    }
    if (best) return best;
  }
  return null;
}

// give a truck its own mud uniform on every surface it owns (surface.js draws the mud)
// which truck a shared material's mud belongs to. Not in userData: three copies userData through JSON when a
// material is cloned (a windshield cracking), and a truck in there is a circular structure that throws.
// Held weakly, and only while that truck is still on the field: shared materials outlive the match, and a strong
// truck here kept the whole finished match (level, physics, every fighter) in memory through the menus.
const mudOwner = new WeakMap();
// Every muddy truck has a place in this table, so that its pieces can stay in the shared batches (truckbatch.js): a batched piece says
// which place is its truck's and the shader looks the mud up here. Place 0 is always clean.
export const mudT = { value: Array.from({ length: 25 }, () => new THREE.Vector3()) };
const mudSeats = [];
function seat(t) {
  for (let i = 1; i < mudT.value.length; i++) { const o = mudSeats[i]?.deref(); if (o && o !== t && o.m?.root?.parent) continue; mudSeats[i] = new WeakRef(t); mudT.value[i].set(0, 0, 0); return i; }
  return 0; // full: that truck's pieces draw themselves while they're muddy
}
const ownerOf = m => { const t = mudOwner.get(m)?.deref(); return t && t.m?.root?.parent ? t : null; };
function mudUp(t) {
  if (t.mudRoot === t.m.root) return; t.mudRoot = t.m.root;
  t.mud = 0; t.mudWet = 0; t.mudUs = []; t.mudSeat = seat(t);
  t.m.root.traverse(o => { if (!o.isMesh || o.userData.outline) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
    if (!m || (ownerOf(m) && ownerOf(m) !== t)) continue; // shared with another truck: leave it clean rather than muddy both
    const had = m.userData.wear; if (!had) wear(m); if (!m.userData.mudU || ownerOf(m) === t) continue;
    mudOwner.set(m, new WeakRef(t)); m.userData.mudU.seat = had ? t.mudSeat : 0; /* (one that had no wear is in a batch that can't show mud: it leaves it and draws itself) */ t.mudUs.push(m.userData.mudU.value);
  } });
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export function updateMud(g, dt) {
  for (const t of g.trucks) {
    if (t.dead || !t.m?.root) continue; mudUp(t);
    const v = t.body.velocity, sp = Math.hypot(v.x, v.z); let n = 0;
    for (let i = 0; i < 4; i++) {
      const wi = t.vehicle.wheelInfos[i]; if (t.wheelLost?.[i]) continue; const wp = wi.worldTransform.position; if (!t.grounded?.[i] && wp.y - (g.heightAt ? g.heightAt(wp.x, wp.z) : 0) > 1) continue; const p = inMud(g, wp.x, wp.z); if (!p) continue;
      n++; if (sp < 1.5) continue;
      const k = Math.min(5, 1 + sp / 6) * (g.fx.budget < 2000 ? .5 : 1), spin = 1 + Math.random(); // brown rooster tails and clods off each tyre
      for (let j = 0; j < k; j++) g.fx.emit('mud', V(wp.x, wp.y - .25, wp.z), { vel: V(-v.x * .45 + rnd(-3, 3), 2 + Math.random() * sp * .3 * spin, -v.z * .45 + rnd(-3, 3)), size: rnd(.16, .34), grow: rnd(.4, .9), life: rnd(.6, 1.1) });
      if (Math.random() < dt * sp * .5) g.fx.chunk(V(wp.x, wp.y - .2, wp.z), V(-v.x * .3 + rnd(-2, 2), 3 + Math.random() * 4, -v.z * .3 + rnd(-2, 2)));
    }
    const gy = g.heightAt ? g.heightAt(t.body.position.x, t.body.position.z) : 0;
    if (n) {
      const k = Math.max(0, 1 - dt * .55 * n); v.x *= k; v.z *= k; // the mud sucks at the tyres: slower, never stuck
      t.mud = Math.min(1, t.mud + dt * n * (sp > 3 ? .09 : .025)); t.mudWet = 1;
      if (sp > 3 && (!t.mudT || g.time - t.mudT > .4)) { t.mudT = g.time; sfx.splash(t.center()); g.wetScreen?.(t === g.truck && g.cam ? g.cam.position.clone().lerp(t.center(), .45) : t.center().add(V(-v.x * .12, .5, -v.z * .12)), Math.min(1, sp / 14) * (t === g.truck ? .9 : .8), 'mud'); } // your own rear tyres throw it straight back at the chase camera
    } else {
      t.mudWet = Math.max(0, t.mudWet - dt / 9); // dries: dark and glossy to pale and crusty
      if (t.mud > 0) { // water washes it off
        const c = t.body.position, inWater = (t.sunk && t.sunk.d > .4) || t.wet || (g.puddles && sp > 2 && g.inPuddle(c.x, c.z)) || (g.creek && g.waterAt?.(c.x, c.z) != null && c.y < g.waterAt(c.x, c.z) + .9);
        if (inWater) t.mud = Math.max(0, t.mud - dt * .3); else t.mud = Math.max(0, t.mud - dt * .002);
      }
    }
    for (const u of t.mudUs) u.set(t.mud, gy, t.mudWet); if (t.mudSeat) mudT.value[t.mudSeat].set(t.mud, gy, t.mudWet);
  }
  for (const p of g.mud) if (p.rip > 0) p.rip = Math.max(0, p.rip - dt);
}
