// Rounder shapes for everything built in code. Real objects have no razor edges: a truck panel, a crate, a kerb, a
// bench all have rounded or chamfered corners that catch the light, and that edge highlight is most of what makes
// a model read as "modelled" rather than "made of boxes". These drop-in geometries replace the stock three.js ones
// across the game (same arguments, same UVs and material groups, so painted signs and per-face materials still fit).
//
//   Box       a BoxGeometry with rounded edges and corners. Size of the round scales with the box, so a plank gets a
//             crisp 1 cm edge and a kitchen box a soft 12 cm one. Stays dentable (kit.js dentPanel) and keeps its
//             face-by-face texture mapping: the paint wraps over the curve.
//   Cyl, Ball cylinders and spheres with enough sides that big round things don't look like polygons up close.
//             Deliberately low counts (hex nuts, octagonal posts) are left alone.
//
// How round depends on the graphics preset: High = smooth rounds, Medium = one chamfer, Low = plain stock shapes.
// Call setShapeQuality() before building a level or truck; things built earlier keep the quality they were built at.
import * as THREE from 'three';

const Q = { high: { segs: 3, sides: 1 }, medium: { segs: 1, sides: .75 }, low: { segs: 0, sides: .5 } };
export const shapeQ = { name: 'high', ...Q.high };
export function setShapeQuality(name) { Object.assign(shapeQ, Q[name] || Q.high, { name: Q[name] ? name : 'high' }); }
try { setShapeQuality(JSON.parse(localStorage.getItem('fryhard.settings'))?.gfx || 'high'); } catch (e) { /* default */ }

// How round a box's edges are: about a fifth of its thinnest side, never more than 14 cm.
export const autoRadius = (w, h, d) => Math.min(.14, Math.min(Math.abs(w), Math.abs(h), Math.abs(d)) * .2);

// A truck is a few hundred boxes and is built again at every respawn: while `memo.on`, a box asked for before is copied, not worked out
// again (its own copy: builders move and dent them). app.js forgets them at the end of a match.
export const memo = { on: false, boxes: new Map(), clear() { this.boxes.clear(); } };
const ATTR = ['position', 'normal', 'uv'];
function recall(g, k) {
  const s = memo.boxes.get(k); if (!s) return false;
  for (const a of ATTR) g.setAttribute(a, new THREE.BufferAttribute(s[a].slice(), a === 'uv' ? 2 : 3));
  g.setIndex(new THREE.BufferAttribute(s.index.slice(), 1)); g.groups = s.groups.map(x => ({ ...x })); g.parameters = { ...s.parameters }; g.userData.round = s.round; g.boundingSphere = s.ball.clone(); return true;
}
function remember(g, k) {
  const s = { index: g.index.array.slice(), groups: g.groups.map(x => ({ ...x })), parameters: { ...g.parameters }, round: g.userData.round, ball: g.boundingSphere.clone() };
  for (const a of ATTR) s[a] = g.attributes[a].array.slice(); memo.boxes.set(k, s);
}
// a whole number for a spot in space, so that vertices at the same place can be matched up (a, b, c: rounded coordinates)
export const spotKey = (a, b, c) => (Math.abs(a) < 65536 && Math.abs(b) < 65536 && Math.abs(c) < 65536 ? (a + 65536) * 17179869184 + (b + 65536) * 131072 + (c + 65536) : a + ',' + b + ',' + c);

export class Box extends THREE.BoxGeometry {
  // o.r: edge radius in metres (default autoRadius); o.segs: segments around each rounded edge
  constructor(w = 1, h = 1, d = 1, sx = 1, sy = 1, sz = 1, o = {}) {
    const r = Math.min(o.r ?? autoRadius(w, h, d), Math.abs(w) / 2, Math.abs(h) / 2, Math.abs(d) / 2);
    // rounds too small to see get one chamfer; bigger ones get the preset's full count
    const m = Math.min(o.segs ?? shapeQ.segs, r < .045 ? 1 : r < .1 ? 2 : 9); // a 4 cm round is a few pixels: one chamfer catches the light just as well
    if (!m || !(r > .002)) { super(w, h, d, sx, sy, sz); return; }
    sx = Math.max(1, Math.floor(sx)); sy = Math.max(1, Math.floor(sy)); sz = Math.max(1, Math.floor(sz));
    const key = memo.on ? `${w},${h},${d},${sx},${sy},${sz},${r},${m}` : null, known = key !== null && memo.boxes.has(key);
    if (known) { super(w, h, d); recall(this, key); return; }
    super(w, h, d, sx + 2 * m, sy + 2 * m, sz + 2 * m);
    this.parameters = { width: w, height: h, depth: d, widthSegments: sx, heightSegments: sy, depthSegments: sz };
    this.userData.round = r;
    const half = [w / 2, h / 2, d / 2], N = [sx + 2 * m, sy + 2 * m, sz + 2 * m];
    const pos = this.attributes.position, nor = this.attributes.normal, uv = this.attributes.uv, p = [0, 0, 0], c = [0, 0, 0], t0 = [0, 0, 0];
    // Re-space each axis: m thin rows in each rounded band at the ends, the rest spread evenly across the flat.
    const remap = (v, a) => {
      const H = half[a], n = N[a], i = Math.round((v + H) / (2 * H) * n);
      if (i <= m) return -H + r * (i / m);
      if (i >= n - m) return H - r * ((n - i) / m);
      return (-H + r) + (2 * H - 2 * r) * (i - m) / (n - 2 * m);
    };
    for (let k = 0; k < pos.count; k++) {
      p[0] = pos.getX(k); p[1] = pos.getY(k); p[2] = pos.getZ(k);
      for (let a = 0; a < 3; a++) { t0[a] = (p[a] + half[a]) / (2 * half[a]); p[a] = remap(p[a], a); c[a] = Math.max(-half[a] + r, Math.min(half[a] - r, p[a])); }
      // keep the painting where it was: each uv follows the axis it was laid along, re-spaced like the vertices
      for (const ui of [0, 1]) {
        const u = ui ? uv.getY(k) : uv.getX(k); let best = -1, flip = false, err = 1e-4;
        for (let a = 0; a < 3; a++) { if (Math.abs(u - t0[a]) < err) { best = a; flip = false; err = Math.abs(u - t0[a]); } if (Math.abs(1 - u - t0[a]) < err) { best = a; flip = true; err = Math.abs(1 - u - t0[a]); } }
        if (best < 0) continue; const tn = (p[best] + half[best]) / (2 * half[best]), nu = flip ? 1 - tn : tn;
        if (ui) uv.setY(k, nu); else uv.setX(k, nu);
      }
      let dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2]; const L = Math.hypot(dx, dy, dz);
      if (L > 1e-6) {
        dx /= L; dy /= L; dz /= L;
        pos.setXYZ(k, c[0] + dx * r, c[1] + dy * r, c[2] + dz * r); nor.setXYZ(k, dx, dy, dz);
      } else pos.setXYZ(k, p[0], p[1], p[2]);
    }
    this.computeBoundingSphere(); if (key !== null) remember(this, key);
  }
}

// After a dent, normals are recomputed per face, which would put a crease where two faces of a rounded box meet.
// twins() maps every vertex to one shared copy at the same place so smoothNormals() can average across seams.
export function twins(g) {
  if (g.userData.twins) return g.userData.twins;
  const pos = g.attributes.position, map = new Map(), t = new Uint32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const k = spotKey(Math.round(pos.getX(i) * 2000), Math.round(pos.getY(i) * 2000), Math.round(pos.getZ(i) * 2000));
    let j = map.get(k); if (j === undefined) map.set(k, (j = i)); t[i] = j;
  }
  return (g.userData.twins = t);
}
export function smoothNormals(g) {
  const t = g.userData.twins; if (!t) return;
  const n = g.attributes.normal.array, acc = new Float32Array(n.length);
  for (let i = 0; i < t.length; i++) { const j = t[i] * 3; acc[j] += n[i * 3]; acc[j + 1] += n[i * 3 + 1]; acc[j + 2] += n[i * 3 + 2]; }
  for (let i = 0; i < t.length; i++) {
    const j = t[i] * 3, l = Math.hypot(acc[j], acc[j + 1], acc[j + 2]) || 1;
    n[i * 3] = acc[j] / l; n[i * 3 + 1] = acc[j + 1] / l; n[i * 3 + 2] = acc[j + 2] / l;
  }
  g.attributes.normal.needsUpdate = true;
}

// Sides a round thing needs so its outline doesn't show corners: about one every 6 cm of rim, 12 to 40.
const sidesFor = r => Math.round(Math.max(12, Math.min(40, Math.abs(r) * 2 * Math.PI / .06)) * shapeQ.sides);
export class Cyl extends THREE.CylinderGeometry {
  constructor(rt = 1, rb = 1, h = 1, seg = 32, hs = 1, open = false, t0 = 0, tl = Math.PI * 2) {
    if (seg >= 10) seg = Math.max(Math.round(seg * shapeQ.sides), sidesFor(Math.max(rt, rb)));
    super(rt, rb, h, Math.max(3, seg), hs, open, t0, tl);
  }
}
export class Ball extends THREE.SphereGeometry {
  constructor(r = 1, ws = 32, hs = 16, ...rest) {
    if (ws >= 8) { const s = Math.max(Math.round(ws * shapeQ.sides), sidesFor(r)); hs = Math.max(4, Math.round(hs * s / ws)); ws = s; }
    super(r, ws, hs, ...rest);
  }
}

// A tyre with rounded shoulders and a bulging sidewall (a lathe, axle along x), instead of a flat-sided drum.
export function tyreGeometry(r, w, segs = 40) {
  const pts = [], ri = r * .6, sh = Math.min(w * .32, r * .18), hw = w / 2;
  pts.push(new THREE.Vector2(ri, -hw * .92));
  for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(new THREE.Vector2(ri + (r - sh - ri) * t, -hw - Math.sin(t * Math.PI) * w * .05)); }
  for (let i = 1; i <= 6; i++) { const a = -Math.PI / 2 + i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - sh + Math.cos(a) * sh, -hw + sh + Math.sin(a) * sh)); }
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push(new THREE.Vector2(r - sh + Math.cos(a) * sh, hw - sh + Math.sin(a) * sh)); }
  for (let i = 1; i <= 5; i++) { const t = 1 - i / 5; pts.push(new THREE.Vector2(ri + (r - sh - ri) * t, hw + Math.sin(t * Math.PI) * w * .05)); }
  pts.push(new THREE.Vector2(ri, hw * .92));
  return new THREE.LatheGeometry(pts, Math.round(segs * shapeQ.sides) || 24).rotateZ(Math.PI / 2);
}

export class Cone extends THREE.ConeGeometry {
  constructor(r = 1, h = 1, seg = 32, hs = 1, open = false, t0 = 0, tl = Math.PI * 2) {
    if (seg >= 10) seg = Math.max(Math.round(seg * shapeQ.sides), sidesFor(r));
    super(r, h, Math.max(3, seg), hs, open, t0, tl);
  }
}

// One tier of a fir tree: a cone whose skirt is cut into drooping, ragged bough tips instead of a smooth rim,
// with a slight lean and lumps, shaded darker underneath and inside (vertex colour) so it reads as needles in depth.
// Same footprint as ConeGeometry(r, h) centred the same way, so it swaps straight in.
let _seed = 1;
export function pineTier(r, h, seed = _seed++, o = {}) {
  let s = (seed * 9301 + 49297) % 233280; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const tips = Math.round((9 + rnd() * 4) * Math.max(.6, shapeQ.sides)), seg = tips * 2, rows = shapeQ.segs ? 4 : 2;
  const g = new THREE.ConeGeometry(r, h, seg, rows, false);
  const pos = g.attributes.position, col = new Float32Array(pos.count * 3), ph = rnd() * 6.28, lean = (rnd() - .5) * .08;
  // every bough its own length and droop (an even zig-zag of tips is what made these read as computer-made)
  const tipLen = Array.from({ length: tips }, () => .04 + rnd() * .16), tipDrop = Array.from({ length: tips }, () => .08 + rnd() * .16);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), rr = Math.hypot(x, z), t = (h / 2 - y) / h; // t: 0 at the tip, 1 at the skirt
    let k = 1;
    if (rr > 1e-4) {
      const a = Math.atan2(z, x), si = ((Math.round((a / (Math.PI * 2)) * seg) % seg) + seg) % seg, tip = si % 2 === 0, b = (si >> 1) % tips; // alternate: bough tip, notch
      k = 1 + Math.sin(a * 3 + ph) * .05 * t + (tip ? tipLen[b] : -.16) * t ** 2.5;
      // boughs sag in the middle and lift a little at the ends, the swept silhouette of a real fir
      const droop = tip ? -tipDrop[b] * h * t ** 3 : .06 * h * t ** 3, sag = -.05 * h * Math.sin(Math.PI * Math.min(1, t)) * t;
      pos.setXYZ(i, x * k + lean * h * (1 - t), y + droop + sag, z * k);
    }
  }
  g.computeVertexNormals();
  const nrm = g.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), rr = Math.hypot(pos.getX(i), pos.getZ(i)), t = Math.min(1, Math.max(0, (h / 2 - y) / h));
    // painted light: sun-warmed where a bough faces up, cool and dark underneath and in toward the trunk
    const up = nrm.getY(i), under = y < -h / 2 + .02 * h && rr < r * .95 ? .5 : 1, out = Math.min(1, rr / (r * .9) + .25);
    // painted in two or three flat-ish values, like a storybook background: lit tops, mid sides, a dark skirt
    const u = Math.max(0, up), band = u > .55 ? 1 : u > .2 ? .55 + (u - .2) * 1.3 : .55 * Math.max(0, u + .2) / .4 + .3 * (1 - Math.max(0, u + .2) / .4);
    const light = (.62 + .7 * band + .18 * (1 - t * .5)) * (.72 + .28 * out) * under, warm = band * .22;
    col[i * 3] = light * (.9 + warm); col[i * 3 + 1] = light * (1 + warm * .35); col[i * 3 + 2] = light * (.9 - warm * .9);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // needle tufts bristling off the boughs, hanging down at the skirt (o.needles: 1 = full, 0 = bare, for far forests)
  const nd = o.needles ?? 1; if (!nd || !needleHook) return g;
  return needleHook(g, { kind: 'needle', count: Math.round(r * h * 18 * nd), size: Math.min(.6, .22 + r * .1), up: .2, droop: .7, tint: [.95, 1.85], seed }); // tufts sun-bleached lighter than the shaded tier
}
// foliage.js plugs itself in here (it imports shape.js, so shape.js can't import it)
let needleHook = null; export const setNeedleHook = f => { needleHook = f; };
