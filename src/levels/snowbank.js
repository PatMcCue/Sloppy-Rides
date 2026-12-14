// Plowed snowbanks you can crash into. A bank is powder, not a wall: it has no collider. Each one is a little height
// grid, and a truck that drives into it carves out its own shape (a truck-sized dent with packed, blue-shadowed walls
// and floor). The snow it shoves aside slows it down (the more snow, the harder the stop) and bursts out as powder,
// so a fast hit buries your nose in a cloud and leaves a crater, and backing out is free: there's no snow left where
// you've been. Untouched for a while with nobody near, wind drifts a bank back to its plowed shape.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon } from '../kit.js';
import { sfx } from '../fx.js';

const NX = 48, NZ = 16;           // grid cells along / across a bank
const FLOOR = .08;                // how far down a truck packs the snow under it
const DRAG = .2;                  // speed kept per cubic metre shoved: exp(-DRAG * m³)
const REGROW = 40, RISE = .12;    // seconds untouched before it drifts back, metres a second it rises
const WHITE = new THREE.Color('#f4f8ff'), PACKED = new THREE.Color('#b8cce4'), _c = new THREE.Color();
const rnd = (a, b) => a + Math.random() * (b - a);

// the truck's half length / width / height below its centre, from its collision boxes (once per truck)
function extent(t) {
  if (t._snowExt) return t._snowExt;
  let x = 0, z = 0, y = 0; const b = t.body;
  b.shapes.forEach((s, i) => { const h = s.halfExtents, o = b.shapeOffsets[i]; if (!h) return; x = Math.max(x, Math.abs(o.x) + h.x); z = Math.max(z, Math.abs(o.z) + h.z); y = Math.max(y, h.y - o.y); });
  return (t._snowExt = { hw: (x || 1.1) + .12, hl: (z || 2.4) + .15, below: y || .5 });
}

// banks: [{ x, z, yaw, L, D, H }] (half length, half depth, height). Returns the ticker.
export function snowBanks(g, banks) {
  const mat = toon('#ffffff', { vc: true }), list = [];
  for (const def of banks) {
    const { x, z, yaw, L, D, H } = def, n = (NX + 1) * (NZ + 1);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), h0 = new Float32Array(n), cap = new Float32Array(n).fill(99);
    const s1 = rnd(0, 6), s2 = rnd(0, 6);
    for (let j = 0, k = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++, k++) {
      const lx = (i / NX * 2 - 1) * L, lz = (j / NZ * 2 - 1) * D, r2 = (lx / L) ** 2 + (lz / D) ** 2;
      // plowed: a rounded, flat-ish top, lumpy where the blade left it, a steeper face on the lake side
      const lump = 1 + .1 * Math.sin(lx * 1.3 + s1) * Math.sin(lz * 2.2 + s2) + .05 * Math.sin(lx * 3.7 + s2);
      h0[k] = r2 >= 1 ? 0 : H * Math.pow(1 - r2, .55 + (lz < 0 ? .1 : 0)) * lump;
      pos[k * 3] = lx; pos[k * 3 + 2] = lz;
    }
    const idx = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, 0, z); m.rotation.y = yaw; m.receiveShadow = true; m.userData.noBake = true; g.add(m); (g.noBake || (g.noBake = [])).push(m);
    const b = { m, geo, pos, col, h0, cap, x, z, c: Math.cos(yaw), s: Math.sin(yaw), L, D, H, R: L + D, touched: -1e9, full: true, dirty: true };
    list.push(b); shape(b);
  }
  g.snowBanks = list;
  return dt => tick(g, list, dt);
}

// write heights + colours from h0/cap into the mesh
function shape(b) {
  const { pos, col, h0, cap } = b;
  for (let k = 0; k < h0.length; k++) {
    const h = Math.min(h0[k], cap[k]); pos[k * 3 + 1] = h - .04; // the rim tucks just under the ground
    const packed = Math.min(1, Math.max(0, (h0[k] - h) / .5)); _c.copy(WHITE).lerp(PACKED, packed * .8); col[k * 3] = _c.r; col[k * 3 + 1] = _c.g; col[k * 3 + 2] = _c.b;
  }
  b.geo.attributes.position.needsUpdate = true; b.geo.attributes.color.needsUpdate = true; b.geo.computeVertexNormals(); b.geo.computeBoundingSphere(); b.dirty = false;
}

const _at = new THREE.Vector3(), _lens = new THREE.Vector3(), _z = new CANNON.Vec3(0, 0, 1), _f = new CANNON.Vec3();
function tick(g, list, dt) {
  for (const b of list) {
    let near = false;
    for (const t of g.trucks) {
      if (t.dead || t.sunk) continue;
      const p = t.body.position, dx = p.x - b.x, dz = p.z - b.z;
      if (dx * dx + dz * dz > (b.R + 4) ** 2) continue;
      near = near || dx * dx + dz * dz < (b.R + 10) ** 2;
      if (p.y > b.H + 2.5) continue;
      carve(g, b, t, dx, dz);
    }
    if (!near && !b.full && g.time - b.touched > REGROW) { // drifting back
      let all = true; for (let k = 0; k < b.cap.length; k++) if (b.cap[k] < b.h0[k]) { b.cap[k] += RISE * dt; all = false; }
      if (all) { b.cap.fill(99); b.full = true; } b.dirty = true;
    }
    if (b.dirty) shape(b);
  }
}

// one truck in one bank: pack the snow under its footprint down to the floor (or the truck's belly, if it's above
// that), with sloped walls round the dent, then charge it for the snow it moved
function carve(g, b, t, dx, dz) {
  const e = extent(t), q = t.body.quaternion, v = t.body.velocity, p = t.body.position;
  const f = q.vmult(_z, _f);
  let fx = f.x, fz = f.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
  // the truck in the bank's frame: centre (lx, lz), forward (ux, uz)
  const lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c, ux = fx * b.c - fz * b.s, uz = fx * b.s + fz * b.c;
  const reach = e.hl + 1.2; if (Math.abs(lx) > b.L + reach || Math.abs(lz) > b.D + reach) return;
  const floor = Math.max(FLOOR, p.y - e.below - .05);
  const ex = e.hl * Math.abs(ux) + e.hw * Math.abs(uz) + 1, ez = e.hl * Math.abs(uz) + e.hw * Math.abs(ux) + 1; // the footprint's box in the grid, plus the wall slope
  const i0 = Math.max(0, Math.floor(((lx - ex) / b.L + 1) / 2 * NX)), i1 = Math.min(NX, Math.ceil(((lx + ex) / b.L + 1) / 2 * NX));
  const j0 = Math.max(0, Math.floor(((lz - ez) / b.D + 1) / 2 * NZ)), j1 = Math.min(NZ, Math.ceil(((lz + ez) / b.D + 1) / 2 * NZ));
  if (i0 > i1 || j0 > j1) return;
  const cell = (2 * b.L / NX) * (2 * b.D / NZ);
  let vol = 0, sx = 0, sz = 0, sy = 0;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * (NX + 1) + i, h = Math.min(b.h0[k], b.cap[k]); if (h <= floor) continue;
    const px = b.pos[k * 3] - lx, pz = b.pos[k * 3 + 2] - lz, a = Math.abs(px * ux + pz * uz) - e.hl, c = Math.abs(px * uz - pz * ux) - e.hw;
    const d = Math.max(a, c); if (d > 1) continue;
    const want = floor + Math.max(0, d) * 2.6; if (want >= h) continue; // the dent's walls slope up from its edge
    b.cap[k] = want; const dv = (h - want) * cell; vol += dv; sx += b.pos[k * 3] * dv; sz += b.pos[k * 3 + 2] * dv; sy += (h + want) / 2 * dv;
  }
  if (vol <= 0) return;
  b.dirty = true; b.full = false; b.touched = g.time;
  // the snow it shoved slows it (sideways too); a truck reversing out of its own dent moves none, so it's free
  const keep = Math.exp(-DRAG * vol);
  v.x *= keep; v.z *= keep; if (vol > .4) { t.body.angularVelocity.x *= keep; t.body.angularVelocity.z *= keep; }
  // where it hit, in the world
  const cx = sx / vol, cz = sz / vol; _at.set(b.x + cx * b.c + cz * b.s, sy / vol, b.z - cx * b.s + cz * b.c);
  burst(g, b, t, _at, vol);
}

// powder: puffs thrown up over the hood and out to the sides, a slow cloud that hangs, clods. The whumpf, the shake
// and the snow on the lens go off once per crash: a truck's shove is spread over frames, so it's added up per truck.
function burst(g, b, t, at, vol) {
  const fx = g.fx, v = t.body.velocity, sp = Math.hypot(v.x, v.z) || 1, ux = v.x / sp, uz = v.z / sp;
  const S = t._snow || (t._snow = { acc: 0, at: 0, cool: 0 });
  S.acc = S.acc * Math.exp(-(g.time - S.at) * 3) + vol; S.at = g.time;
  const k = Math.min(1, S.acc / 3), n = Math.min(24, Math.round(vol * 6 + Math.random()));
  for (let i = 0; i < n; i++) { const back = Math.random() < .35 ? -rnd(1, 4) : rnd(0, 3), side = rnd(-5, 5); // some blows back over the hood
    fx.emit('dust', at.clone().add({ x: rnd(-.8, .8), y: rnd(0, .8), z: rnd(-.8, .8) }), { vel: { x: ux * back + uz * side, y: rnd(3, 9) * (.6 + k * .6), z: uz * back - ux * side }, size: rnd(.7, 1.5), grow: rnd(3, 6), life: rnd(1.2, 2.4), tint: Math.random() < .6 ? '#ffffff' : '#d4e0ee', opacity: .85 }); }
  for (let i = Math.round(n / 4); i > 0; i--) fx.emit('mist', at.clone().add({ x: rnd(-1.5, 1.5), y: rnd(.5, 2), z: rnd(-1.5, 1.5) }), { vel: { x: rnd(-1, 1), y: rnd(.4, 1.4), z: rnd(-1, 1) }, size: rnd(2, 3), grow: rnd(6, 9), life: rnd(2.5, 4), tint: '#eef4fc', opacity: .45 });
  for (let i = Math.min(14, Math.round(vol * 4)); i > 0; i--) fx.chip(at.clone().add({ x: rnd(-.8, .8), y: rnd(.2, .9), z: rnd(-.8, .8) }), { x: rnd(-3, 3) + v.x * .2, y: rnd(3, 7), z: rnd(-3, 3) + v.z * .2 }, Math.random() < .7 ? '#f4f8ff' : '#dce8f6', { size: rnd(1.8, 3.4), life: rnd(1.5, 3) });
  if (S.acc < 1 || S.cool > g.time) return;
  // the crash itself
  S.cool = g.time + .7; const human = g.fighters?.find(f => f.truck === t && f.human), big = Math.min(1.4, .4 + S.acc * .2);
  sfx.snowBurst?.(big, at);
  for (let i = 0; i < 14; i++) fx.emit('dust', at.clone().add({ x: rnd(-1, 1), y: rnd(.5, 1.5), z: rnd(-1, 1) }), { vel: { x: rnd(-6, 6), y: rnd(6, 12) * big, z: rnd(-6, 6) }, size: rnd(1.2, 2), grow: rnd(5, 8), life: rnd(1.6, 2.6), tint: '#ffffff', opacity: .9 }); // the plume
  // the spray hits the lens: your own camera when it's your truck, anyone else's if it happens right in front of them
  const cams = g.cams || [g.cam], own = human && cams[(human.human || 1) - 1];
  for (const cam of cams) if (cam && (cam === own || cam.position.distanceTo(at) < 9)) {
    if (cam === own) { _lens.set(0, 0, -1.2).applyQuaternion(cam.quaternion).add(cam.position); } else _lens.lerpVectors(at, cam.position, .7);
    g.wetScreen?.(_lens, Math.min(1, .35 + S.acc * .15), 'snow');
  }
  if (!human) return;
  fx.shake = Math.max(fx.shake, Math.min(.45, S.acc * .1));
  if (S.acc > 2 && !(b.scored > g.time)) { b.scored = g.time + 8; g.addScore(15, 'SNOWBANK', at.clone(), human); }
}
