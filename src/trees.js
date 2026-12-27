// Kinds of trees you can tell apart by their outline, not just their colour (Pat 2026-12-27: "the whole game only have like 2 types of
// trees, just varying shades"). SPECIES holds one recipe each: how the trunk forks, where the masses of leaves sit, the bark, the colours.
//
// A recipe is built at size 1 a few times per match (`shapes`), and every tree of that kind shares one of those: turned and sized on the
// spot. So a park of 66 trees holds some 25 shapes on the graphics card, where each tree used to bring its own.
// Each tree is two meshes, wood and crown, in the two materials all kinds share, so they are drawn together (truckbatch.js).
// The trunk's box is the same for every kind (see plantTree): a new kind never makes a lot tighter to drive.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withLeaves } from './foliage.js';
import { toon, addOutline } from './kit.js';
import { sfx } from './fx.js';
import { shapeQ } from './shape.js';
import { V, rnd, pick } from './levels/lkit.js';
import { topple } from './levels/school.js';

const PI2 = Math.PI * 2, _v = new THREE.Vector3(), _c = new THREE.Color();
const woodM = toon('#fff', { vc: true }), leafM = toon('#fff', { vc: true, leafy: true }), needleM = toon('#fff', { vc: true, leafy: 'pine' });

// ---------- wood: a tapered tube along a curve. bark(t, a) = its colour at height t (0..1) and angle a ----------
function limb(pts, r0, r1, bark, { flare = 0, radial = 7, seg = 6, rib = 0, cap = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(curve, seg, 1, radial, false), p = geo.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i <= seg; i++) {
    // (a round end needs its rings close together: the last four share the cap)
    const n = seg - 4, t = !cap ? i / seg : i <= n ? i / n * (1 - cap) : 1 - cap + cap * Math.sin((i - n) / 4 * Math.PI / 2), c = curve.getPointAt(t), from = cap ? curve.getPointAt(i / seg) : c, r = THREE.MathUtils.lerp(r0, r1, t ** .8) * (1 + flare * Math.max(0, 1 - t * 7) ** 2) * (cap && t > 1 - cap ? Math.sqrt(Math.max(0, 1 - ((t - 1 + cap) / cap) ** 2)) : 1);
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j; _v.fromBufferAttribute(p, k).sub(from).multiplyScalar(r * (rib ? 1 + (j % 2 ? -rib : rib) : 1 + .06 * Math.sin((j % radial) * 2.1 + i))); p.setXYZ(k, c.x + _v.x, c.y + _v.y, c.z + _v.z);
      _c.set(bark(t, j % radial, i)); col[k * 3] = _c.r; col[k * 3 + 1] = _c.g; col[k * 3 + 2] = _c.b;
    }
  }
  geo.deleteAttribute('uv'); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
}
const plain = (...cols) => (t, j, i) => cols[(j * 7 + i * 3) % cols.length];

// ---------- a mass of leaves: a lumpy ball, r across, squashed or stretched to k = [x, y, z], leaning along `dir` ----------
function mass(c, r, k = [1, 1, 1], { seed = rnd(0, 9), rough = 1, flat = .45, dir = null, w = 9, h = 6 } = {}) {
  const geo = new THREE.SphereGeometry(r, w, h), p = geo.attributes.position, q = dir && new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.clone().normalize());
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + rough * (.13 * Math.sin(x / r * 2.7 + seed) * Math.cos(z / r * 2.3 - seed * .7) + .08 * Math.sin(y / r * 4.1 + x / r * 3 + seed * 1.3));
    x *= n; z *= n; y *= n; if (y < -r * flat) y = -r * flat + (y + r * flat) * .35; // undersides are flattish
    _v.set(x * k[0], y * k[1], z * k[2]); if (q) _v.applyQuaternion(q); p.setXYZ(i, _v.x + c.x, _v.y + c.y, _v.z + c.z);
  }
  geo.deleteAttribute('uv'); geo.computeVertexNormals(); return geo;
}
// a bough or a tier of a conifer: a low cone cut into ragged, hanging tips. ox, oz push the point off centre (a plate that grows to one side)
function tier(c, r, h, { tips = 9, notch = .26, hang = .3, ox = 0, oz = 0, rows = 2 } = {}) {
  const seg = tips * 2, g = new THREE.ConeGeometry(r, h, seg, rows, false), p = g.attributes.position, off = rnd(0, 9), len = Array.from({ length: tips }, () => rnd(.92, 1.24)), fall = Array.from({ length: tips }, () => rnd(.6, 1.4));
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), rr = Math.hypot(x, z), d = (h / 2 - y) / h; if (rr < 1e-3) { p.setXYZ(k, y > 0 ? ox : 0, y, y > 0 ? oz : 0); continue; }
    const s = Math.round((Math.atan2(z, x) / PI2 + 1) * seg) % seg, tip = s % 2, b = s >> 1, m = 1 + ((tip ? len[b] : 1 - notch) - 1) * d * d; p.setXYZ(k, x * m + ox * (1 - d), y - (tip ? hang * fall[b] : -.12 * hang) * r * d ** 3, z * m + oz * (1 - d));
  }
  g.deleteAttribute('uv'); g.rotateY(off); g.translate(c.x, c.y, c.z); g.computeVertexNormals(); return g;
}
// a hanging strand (willow): a thin three-sided ribbon that falls from `a`, a little outward, to height y1
function strand(a, out, y1, w) {
  const pos = [], idx = [], n = 4, L = a.y - y1, px = -out.z, pz = out.x;
  for (let i = 0; i <= n; i++) {
    const t = i / n, o = Math.sin(Math.min(1, t * 1.6) * 1.57) * .55, ww = w * (.55 + .9 * Math.sin(Math.min(1, t * 1.15) * 2.6)) * (i === n ? .15 : 1), x = a.x + out.x * o, y = a.y - L * t, z = a.z + out.z * o;
    pos.push(x + px * ww, y, z + pz * ww, x + out.x * ww * .7, y, z + out.z * ww * .7, x - px * ww, y, z - pz * ww);
    if (i) for (let j = 0; j < 3; j++) { const p = (i - 1) * 3 + j, q = (i - 1) * 3 + (j + 1) % 3; idx.push(p, q, p + 3, q, q + 3, p + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a dagger ball (Joshua tree): stiff leaves out from `c`, mostly along dir, green above and dead straw below
function burst(c, dir, r, cols, n = 34) {
  const pos = [], col = [], u = V(0, 1, 0), w = V(0, 0, 0), a = new THREE.Color(), b = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + .5) / n * 1.75, q = Math.sqrt(Math.max(0, 1 - y * y)), t = i * 2.4; w.set(Math.cos(t) * q, y, Math.sin(t) * q).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(u, dir)); const L = r * (y < -.2 ? .7 : 1) * rnd(.85, 1.15), px = -w.z, pz = w.x, l = Math.hypot(px, pz) || 1, k = .055;
    const A = [c.x + px / l * k, c.y, c.z + pz / l * k], B = [c.x - px / l * k, c.y, c.z - pz / l * k], D = [c.x, c.y + k * 1.4, c.z], T = [c.x + w.x * L, c.y + w.y * L, c.z + w.z * L];
    b.set(y < -.2 ? '#b09a68' : pick(cols)); a.copy(b).multiplyScalar(.55); for (const [m, o] of [[A, D], [D, B], [B, A]]) { pos.push(...m, ...T, ...o, ...m, ...o, ...T); for (let f = 0; f < 2; f++) col.push(a.r, a.g, a.b, ...(f ? [a.r, a.g, a.b, b.r, b.g, b.b] : [b.r, b.g, b.b, a.r, a.g, a.b])); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// both faces of a list of triangles
function leafy2(tris) { const pos = []; for (const [a, b, c] of tris) pos.push(...a, ...b, ...c, ...a, ...c, ...b); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; }
// a palm feather: a rib that rises and falls over, leaflets hanging off both sides of it
function frond(a, x, z, L, rise, drop, w) {
  const n = 7, p = t => [a.x + x * L * t, a.y + rise * t - drop * t * t * 1.5, a.z + z * L * t], T = [];
  for (let i = 0; i < n; i++) { const t = (i + .3) / n, u = (i + 1.1) / n, A = p(t), B = p(Math.min(1, u)), m = p(Math.min(1.06, u + .1)), k = w * Math.sin(Math.min(1, .25 + t * .8) * Math.PI) ** .6 + .05; for (const s of [-1, 1]) T.push([A, B, [m[0] - z * s * k, m[1] - k * .55, m[2] + x * s * k]]); }
  return leafy2(T);
}
// a fan palm's leaf: a stalk, then a hand of stiff fingers with drooping tips
function fan(a, d, L) {
  const c = [a.x + d.x * L * .5, a.y + d.y * L * .5, a.z + d.z * L * .5], h = Math.hypot(d.x, d.z) || 1, px = -d.z / h, pz = d.x / h, T = [[[a.x, a.y, a.z], [c[0] + px * .04, c[1], c[2] + pz * .04], [c[0] - px * .04, c[1], c[2] - pz * .04]]], q = i => { const g = (i - 3) / 3 * 1.75, u = Math.cos(g), v = Math.sin(g); return [c[0] + (d.x * u + px * v) * L * .62, c[1] + d.y * u * L * .62 - .1 * L - .12 * Math.abs(v), c[2] + (d.z * u + pz * v) * L * .62]; };
  for (let i = 0; i < 6; i++) { const A = q(i), B = q(i + 1), M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], e = k => [c[0] + (k[0] - c[0]) * .62, c[1] + (k[1] - c[1]) * .5 + .02, c[2] + (k[2] - c[2]) * .62]; T.push([c, e(A), e(B)], [e(A), M, e(B)]); }
  return leafy2(T);
}
function tint(geo, c0, c1) { geo.computeBoundingBox(); const b = geo.boundingBox, p = geo.attributes.position, A = new THREE.Color(c0), B = new THREE.Color(c1), col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { _c.copy(A).lerp(B, (p.getY(i) - b.min.y) / Math.max(.01, b.max.y - b.min.y)); col.set([_c.r, _c.g, _c.b], i * 3); } geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo; }
const ball0 = (c, r, color) => { const g = new THREE.IcosahedronGeometry(r, 0); g.deleteAttribute('uv'); g.translate(c.x, c.y, c.z); return tint(g, color, color); };
// Painted light, as on every crown in the game: sunlit warm on top, cool and dark below and toward the heart.
// low: another colour the crown turns to lower down (a maple goes from red to gold)
function shade(geos, base, { low = null, warmth = .28 } = {}) {
  const c0 = new THREE.Color(base), c1 = low ? new THREE.Color(low) : c0, m = mergeGeometries(geos.map(g => (g.index ? g.toNonIndexed() : g)));
  m.computeBoundingBox(); const b = m.boundingBox, mid = b.getCenter(V(0, 0, 0)), H = Math.max(.1, b.max.y - b.min.y), R = Math.max(b.max.x - b.min.x, H, b.max.z - b.min.z) / 2;
  const p = m.attributes.position, n = m.attributes.normal, col = new Float32Array(p.count * 3), body = new THREE.Color(), hot = new THREE.Color('#f2e27a'), cold = new THREE.Color('#24405a'), warm = new THREE.Color(), cool = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const h = (p.getY(i) - b.min.y) / H, out = Math.min(1, Math.hypot(p.getX(i) - mid.x, p.getY(i) - mid.y, p.getZ(i) - mid.z) / R);
    body.copy(c1).lerp(c0, Math.min(1, Math.max(0, h * 1.7 - .35))); warm.copy(body).lerp(hot, warmth).multiplyScalar(1.12); cool.copy(body).lerp(cold, .4).multiplyScalar(.76);
    _c.copy(cool).lerp(body, Math.min(1, h * 1.3 + Math.max(0, n.getY(i)) * .35)).lerp(warm, Math.max(0, n.getY(i)) * (.35 + .55 * h)).multiplyScalar(.82 + .32 * out);
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
  }
  m.setAttribute('color', new THREE.BufferAttribute(col, 3)); return m;
}
const around = (n, fn, jit = .3) => { const o = rnd(0, PI2); for (let i = 0; i < n; i++) { const a = o + i / n * PI2 + rnd(-jit, jit); fn(Math.cos(a), Math.sin(a), i, a); } };
const around2 = (n, fn) => Array.from({ length: n }, (_, i) => { const a = i / n * PI2; return fn(Math.cos(a), Math.sin(a)); });
const at = (a, b, t) => V(0, 0, 0).lerpVectors(a, b, t);

// ---------- the kinds ----------
// Each returns { wood: [limbs], crown: [masses], hidden?: [masses without an ink line], ink?: line width, paint, leaves, needles? } at size 1 (metres).
// Leaves start about 2.3 m up, so a truck is no more hidden from the chase camera than it was behind the old round trees (measured: camt.mjs).
const COL = { // what each turns to in October; the same recipes take summer greens
  elm: ['#c8a83a', '#a8a83c', '#7f9438'], oak: ['#9a4a26', '#a8622c', '#7a4a2a'], maple: [['#c8381e', '#e8902a'], ['#d8602a', '#e8b23a'], ['#e08a2a', '#d8b43a']], ginkgo: ['#f0c828', '#e6cf3c'], plane: ['#7d8a3a', '#97903c'],
  birch: ['#e2bc3e', '#c9b64a'], willow: ['#a9b04a', '#8fa244'], poplar: ['#c9b43a', '#8f9a3a'], pine: ['#3f6a52', '#48704a'], spruce: ['#2f5548', '#3a6258'], crab: ['#8a2f3c', '#a04432'], jmaple: ['#b0202a', '#8f1c30'],
  // other places, other seasons: 'maple.gold' is the maple's recipe in these colours
  bigleaf: [['#c9b23a', '#7f9a34'], '#7f9c38', '#93a83a'], alder: ['#7da040', '#8fae48'], 'jmaple.vine': ['#b8c040', '#d08a2c', '#9ab040'], // Mudlick Hollow: the understorey of a redwood wood
  joshua: ['#7f9152'], saguaro: ['#4f8a4a'], paloverde: ['#a8b440', '#b8ba48', '#94a83e'],
  palm: ['#5d8a3c', '#6c9444'], fanpalm: ['#6a9048', '#5c8440'], cypress: ['#3f5c36', '#486238'],
  aspen: ['#8fb83e', '#7fa83a', '#a4c048'], ponderosa: ['#55803e', '#4a7540'], larch: ['#9cb844', '#86a83c'], 'spruce.blue': ['#4a7a72', '#3f6c60'],
  cottonwood: ['#d8a62e', '#c4982e', '#a8983a'], 'maple.gold': [['#e0a42e', '#c8b440'], '#d89030'], 'oak.dusk': ['#8a5230', '#76602e'],
  bare: ['#5a5048'],
};
const SPECIES = {
  // American elm: a vase. The trunk forks low into long limbs that sweep up and arch over into a wide, flat umbrella
  elm() {
    const bark = plain('#5e5148', '#544840', '#6a5c50'), fork = V(rnd(-.1, .1), 2.1, rnd(-.1, .1)), wood = [limb([V(0, -.2, 0), V(0, 1, 0), fork], .36, .2, bark, { flare: .9, radial: 9 })], crown = [];
    around(6, (x, z, i) => { const R = rnd(2, 2.7), y = rnd(5.3, 6), end = V(x * R, y, z * R); wood.push(limb([V(x * .06, 1.75, z * .06), V(x * .16, 2.35, z * .16), V(x * R * .28, 3.6, z * R * .28), V(x * R * .62, y - .7, z * R * .62), end], .16, .05, bark, { seg: 8 }));
      crown.push(mass(end, rnd(1.15, 1.4), [1, .62, 1]), mass(V(x * R * 1.32, y - .75, z * R * 1.32), rnd(.65, .85), [1, .8, 1])); });
    crown.push(mass(V(0, 6.5, 0), 1.75, [1.1, .6, 1.1]), mass(V(rnd(-.6, .6), 6.95, rnd(-.6, .6)), 1.05, [1, .7, 1]));
    return { wood, crown, leaves: { count: 640, size: .27, droop: .4 } };
  },
  // Red oak: a stout trunk and heavy limbs held straight out, one shelf of leaves over another with daylight between
  oak() {
    const bark = plain('#463a34', '#3c322e', '#50443c'), top = V(rnd(-.2, .2), 5.5, rnd(-.2, .2)), mid = V(rnd(-.12, .12), 2.6, rnd(-.12, .12)), wood = [limb([V(0, -.2, 0), mid, top], .42, .16, bark, { flare: 1, radial: 9, seg: 9 })], crown = [];
    for (const [n, y0, r0, r1, big] of [[5, 3.05, 2.1, 2.8, 1.05], [4, 4.2, 1.6, 2.1, 1.1]]) around(n, (x, z) => { const R = rnd(r0, r1), from = at(mid, top, (y0 - 2.6) / 2.9), end = V(x * R, y0 + rnd(.2, 1.15), z * R);
      wood.push(limb([from, V(x * R * .5, y0 + .05, z * R * .5), end], .13, .05, bark)); crown.push(mass(end, rnd(.9, 1) * big, [1.1, .66, 1.1], { rough: 1.5 }), mass(V(x * R * .52, end.y + .3, z * R * .52), .8, [1, .6, 1], { rough: 1.5 })); });
    crown.push(mass(V(top.x, 5.9, top.z), 1.35, [1, .85, 1], { rough: 1.5 }), mass(V(top.x + rnd(-.5, .5), 6.8, top.z + rnd(-.5, .5)), .8, [1, .8, 1], { rough: 1.5 }));
    return { wood, crown, leaves: { count: 600, size: .32, up: .5 } };
  },
  // Sugar maple: one dense egg on a short trunk, turning from the top down
  maple() {
    const bark = plain('#6a5e54', '#5c5048', '#74685c'), wood = [limb([V(0, -.2, 0), V(rnd(-.1, .1), 1.4, 0), V(0, 4.6, 0)], .3, .1, bark, { flare: .9, radial: 9 })], crown = [];
    for (const [n, y, R, r] of [[5, 2.95, 1, 1.02], [5, 4, 1.05, 1.12], [4, 5.1, .68, .95]]) around(n, (x, z) => { crown.push(mass(V(x * R, y + rnd(-.15, .15), z * R), r * rnd(.92, 1.08), [1, .95, 1], { flat: .6 })); if (y < 3) wood.push(limb([V(0, 1.9, 0), V(x * .4, 2.4, z * .4), V(x * .9, 2.9, z * .9)], .09, .05, bark, { seg: 3, radial: 5 })); });
    crown.push(mass(V(0, 6.05, 0), .85, [1, 1.15, 1]));
    return { wood, crown, leaves: { count: 680, size: .28, up: .6 } };
  },
  // Ginkgo: a straight mast with spokes going up and out, each wrapped in its own sleeve of clear yellow
  ginkgo() {
    const bark = plain('#7a6c5c', '#6a5e50', '#84766a'), wood = [limb([V(0, -.2, 0), V(rnd(-.1, .1), 3, 0), V(0, 7.6, 0)], .26, .05, bark, { flare: .6, radial: 8, seg: 8 })], crown = [];
    for (let i = 0; i < 12; i++) { const a = i * 2.4 + rnd(-.3, .3), y = 2.1 + i * .37, L = (2.5 - i * .13) * rnd(.8, 1.15), d = V(Math.cos(a), .78, Math.sin(a)).normalize(), from = V(0, y, 0), end = from.clone().addScaledVector(d, L);
      wood.push(limb([from, at(from, end, .5).add(V(0, -.08, 0)), end], .06, .025, bark, { seg: 3, radial: 5 })); crown.push(mass(at(from, end, .62), .43, [1, L * 1.02, 1], { dir: d, rough: 1.6, flat: 2, w: 7, h: 6 })); }
    crown.push(mass(V(0, 7.1, 0), .42, [1, 2.1, 1], { rough: 1.6, flat: 2, w: 7 }));
    return { wood, crown, ink: .02, paint: { warmth: .12 }, leaves: { count: 620, size: .22, up: .3, tint: [.82, 1.3] } };
  },
  // London plane: a tall cream and olive trunk, bark coming off in patches, and big clouds of leaves held well apart, high up
  plane() {
    const patch = ['#cfc8a8', '#b9b48e', '#8f9070', '#d8d2b8', '#77765c', '#c4bc98'], bark = (t, j, i) => patch[(j * 5 + i * 11 + (j * i) % 3) % 6], top = V(rnd(-.4, .4), 6.4, rnd(-.4, .4)), mid = V(-top.x * .5, 3, -top.z * .5), wood = [limb([V(0, -.2, 0), mid, top], .36, .14, bark, { flare: .5, radial: 9, seg: 14 })], crown = [];
    around(6, (x, z, i) => { const from = at(mid, top, .15 + i * .13), R = rnd(1.5, 2.3), end = V(from.x + x * R, from.y + rnd(.9, 1.5), from.z + z * R); wood.push(limb([from, V(from.x + x * R * .5, from.y + .35, from.z + z * R * .5), end], .13, .05, bark)); crown.push(mass(end, rnd(.95, 1.25), [1.05, .82, 1.05])); });
    crown.push(mass(V(top.x, 7.3, top.z), 1.4, [1, .9, 1]), mass(V(top.x * .4, 5.6, top.z * .4), 1.05, [1, .9, 1]));
    return { wood, crown, leaves: { count: 560, size: .34 } };
  },
  // Paper birch: three white stems leaning apart from one foot, with small loose tufts of yellow
  birch() {
    const bark = (t, j, i) => (t < .06 ? '#5a5048' : (i * 5 + j * 3) % 11 < 2 ? '#3a3634' : (i + j) % 4 ? '#f2eee4' : '#ddd6c8'), wood = [], crown = [];
    around(3, (x, z, s) => { const H = [6.6, 5.6, 5][s], R = [.35, 1.1, 1.3][s], top = V(x * R, H, z * R), foot = V(x * .1, -.2, z * .1), mid = V(x * R * .4, H * .5, z * R * .4); wood.push(limb([foot, mid, top], .15, .035, bark, { flare: .4, radial: 7, seg: 16 }));
      for (let i = 0; i < 8; i++) { const t = .47 + i * .075, p = at(mid, top, (t - .5) * 2), a = i * 2.4 + s, r = rnd(.42, .58) * (1.3 - t * .6), R = (i % 2 ? .75 : .4) * (1.35 - t * .6), q = V(p.x + Math.cos(a) * R, p.y + .1, p.z + Math.sin(a) * R); wood.push(limb([p, at(p, q, .5), q], .03, .015, bark, { seg: 2, radial: 4 })); crown.push(mass(q, r, [1, .85, 1], { rough: 1.8, w: 6, h: 4 })); } });
    return { wood, crown, ink: .014, paint: { warmth: .15 }, leaves: { count: 760, size: .2, droop: .5, up: .3, tint: [.8, 1.35] } };
  },
  // Weeping willow: a low dome with curtains of long strands
  willow() {
    const bark = plain('#5e5240', '#524636', '#6a5c48'), fork = V(rnd(-.15, .15), 2.3, rnd(-.15, .15)), wood = [limb([V(0, -.2, 0), V(.1, 1.1, 0), fork], .42, .24, bark, { flare: .8, radial: 9 })], crown = [], hidden = [];
    around(6, (x, z) => { const R = rnd(1.4, 1.8), end = V(x * R, rnd(4.4, 4.9), z * R); wood.push(limb([fork, V(x * R * .5, 3.6, z * R * .5), end], .15, .06, bark)); crown.push(mass(end, rnd(1.05, 1.25), [1, .75, 1])); });
    crown.push(mass(V(0, 5.3, 0), 1.6, [1.1, .75, 1.1]));
    around(50, (x, z, i) => { const R = [2.6, 1.9, 2.3][i % 3] + rnd(-.15, .15); hidden.push(strand(V(x * R, [4.6, 4.5, 4.8][i % 3], z * R), V(x, 0, z), rnd(2.4, 3.3), rnd(.09, .16))); }, .06);
    return { wood, crown, hidden, paint: { warmth: .2 }, leaves: { count: 800, size: .3, up: 0, droop: 1.6 } };
  },
  // Lombardy poplar: a spindle, all height
  poplar() {
    const bark = plain('#5c5446', '#50483c'), wood = [limb([V(0, -.2, 0), V(0, 1.5, 0), V(0, 7, 0)], .26, .06, bark, { flare: .8 })], crown = [mass(V(0, 5.3, 0), .8, [1, 3.5, 1], { flat: 2, w: 9, h: 9 }), mass(V(rnd(-.1, .1), 8.3, 0), .42, [1, 3, 1], { flat: 2, w: 7 })];
    for (let i = 0; i < 13; i++) { const t = i / 12, a = i * 2.4, w = .62 * Math.sin(Math.min(1, t * .85 + .25) * Math.PI) ** .7; crown.push(mass(V(Math.cos(a) * w, 3.2 + t * 4.5, Math.sin(a) * w), rnd(.36, .46), [1, 2.3, 1], { dir: V(Math.cos(a) * .16, 1, Math.sin(a) * .16), rough: 1.2, flat: 2, w: 6, h: 5 })); }
    return { wood, crown, ink: .022, paint: { warmth: .18 }, leaves: { count: 520, size: .22, up: .2, droop: -.5 } };
  },
  // Eastern white pine: a bare mast and flat, wind-pulled plates of soft needles, longer on one side
  pine() {
    const bark = plain('#4e4038', '#43362f', '#5a4a40'), wind = rnd(0, PI2), wood = [limb([V(0, -.2, 0), V(rnd(-.15, .15), 4, 0), V(Math.cos(wind) * .4, 8.6, Math.sin(wind) * .4)], .32, .06, bark, { flare: .7, radial: 8, seg: 8 })], crown = [];
    for (let i = 0; i < 11; i++) { const t = i / 10, a = i * 2.4 + rnd(-.3, .3), y = 3 + t * 5.3, lee = 1 + .4 * Math.cos(a - wind), R = (1.75 - t * 1.25) * lee, x = Math.cos(a), z = Math.sin(a), end = V(x * R, y + .3, z * R);
      wood.push(limb([V(0, y - .2, 0), V(x * R * .5, y, z * R * .5), end], .07, .03, bark, { seg: 3, radial: 5 })); { const r = 1.3 - t * .5; crown.push(tier(V(end.x, end.y + .1, end.z), r, .62, { tips: 8, hang: -.1, notch: .34 }), tier(V(end.x * .62, end.y + .3, end.z * .62), r * .72, .5, { tips: 7, hang: -.12, notch: .34 })); } }
    crown.push(tier(V(Math.cos(wind) * .4, 8.9, Math.sin(wind) * .4), .75, 1.1, { tips: 6, hang: .1 }));
    return { wood, crown, ink: .022, needles: true, paint: { warmth: .12 }, leaves: { kind: 'needle', count: 640, size: .4, up: .4, droop: -.3, tint: [.9, 1.7] } };
  },
  // Norway spruce: a steep dark steeple whose boughs hang like sleeves
  spruce() {
    const bark = plain('#54443a', '#483a32'), wood = [limb([V(0, -.2, 0), V(0, 2, 0), V(0, 8.6, 0)], .3, .05, bark, { flare: .6 })], crown = [], n = 8;
    for (let i = 0; i < n; i++) { const t = i / n; crown.push(tier(V(rnd(-.06, .06), 3.15 + t * 6.1, rnd(-.06, .06)), 1.95 * (1 - t) + .34, 1.7 - t * .3, { tips: 12 - Math.round(t * 5), hang: .2 + .1 * (1 - t), rows: 3 })); }
    return { wood, crown, ink: .022, needles: true, paint: { warmth: .1 }, leaves: { kind: 'needle', count: 620, size: .42, up: .2, droop: .9, tint: [.95, 1.75] } };
  },
  // Crabapple: short, crooked and wider than it is tall
  crab() {
    const bark = plain('#5a4844', '#4c3c38', '#66524c'), fork = V(rnd(-.2, .2), 1.35, rnd(-.2, .2)), wood = [limb([V(0, -.2, 0), V(-fork.x, .7, -fork.z), fork], .27, .22, bark, { flare: .7 })], crown = [];
    around(5, (x, z) => { const R = rnd(1.3, 1.9), y = rnd(2.75, 3.2), end = V(x * R, y, z * R); wood.push(limb([fork, V(x * R * .6 + rnd(-.2, .2), 1.95, z * R * .6 + rnd(-.2, .2)), end], .12, .05, bark)); crown.push(mass(end, rnd(.75, .95), [1.1, .66, 1.1], { rough: 1.4 })); });
    crown.push(mass(V(0, 3.5, 0), 1.15, [1.15, .62, 1.15], { rough: 1.4 }));
    return { wood, crown, leaves: { count: 480, size: .2 } };
  },
  // Japanese maple: thin leaning stems under flat pads of crimson, one floating over the next
  jmaple() {
    const bark = plain('#5e4a48', '#503e3e'), wood = [], crown = [];
    around(3, (x, z, s) => { const R = [1.2, 1.35, .5][s], y = [2.5, 3, 3.7][s], end = V(x * R, y, z * R); wood.push(limb([V(x * .08, -.2, z * .08), V(x * R * .2, 1.1, z * R * .2), V(x * R * .75, y * .72, z * R * .75), end], .13, .04, bark, { flare: .5 }));
      crown.push(mass(end, 1.25, [1.05, .34, 1.05], { rough: 1.4, flat: .2, w: 10 }), mass(V(x * R - z * .95, y - .28, z * R + x * .95), .8, [1, .34, 1], { rough: 1.4, flat: .2 })); });
    return { wood, crown, paint: { warmth: .1 }, leaves: { count: 560, size: .2, droop: .45, tint: [.75, 1.4] } };
  },
  // ---------- other lots ----------
  // Bigleaf maple: several mossy trunks from one stool, and a broad, broken dome
  bigleaf() {
    const bark = (t, j, i) => ((j + i) % 5 < 2 && t < .7 ? '#6a7c38' : (j * 3 + i) % 4 ? '#5a4a3a' : '#4c3e32'), wood = [], crown = [];
    around(3, (x, z, s) => { const R = [1.1, 1.5, 1.3][s], H = [5.6, 4.9, 4.4][s], top = V(x * R, H, z * R); wood.push(limb([V(x * .1, -.2, z * .1), V(x * .2, 1.5, z * .2), V(x * R * .55, H * .6, z * R * .55), top], .21, .08, bark, { flare: .8, seg: 9 }));
      crown.push(mass(top, 1.45, [1.05, .8, 1.05], { rough: 1.3 }), mass(V(x * R * 1.9, H - .9, z * R * 1.9), 1, [1.05, .75, 1.05], { rough: 1.3 })); });
    crown.push(mass(V(0, 6.2, 0), 1.6, [1, .8, 1], { rough: 1.3 }));
    return { wood, crown, paint: { warmth: .2 }, leaves: { count: 480, size: .42, up: .5 } };
  },
  // Red alder: a slim, pale, spotted trunk, bare for a good way, and a narrow loose crown
  alder() {
    const bark = (t, j, i) => ((j * 5 + i * 7) % 9 < 2 ? '#6a6c5c' : (i + j) % 3 ? '#cfcabc' : '#b4b0a0'), lean = V(rnd(-.5, .5), 7.4, rnd(-.5, .5)), wood = [limb([V(0, -.2, 0), V(-lean.x * .3, 3, -lean.z * .3), lean], .2, .05, bark, { flare: .5, radial: 8, seg: 14 })], crown = [];
    for (let i = 0; i < 11; i++) { const t = i / 10, a = i * 2.4, y = 3.2 + t * 4.1, R = 1.15 * Math.sin((.2 + t * .75) * Math.PI), c = V(lean.x * t * .8 + Math.cos(a) * R, y + .2, lean.z * t * .8 + Math.sin(a) * R); wood.push(limb([V(lean.x * t * .7, y - .3, lean.z * t * .7), V(c.x * .6, y, c.z * .6), c], .045, .02, bark, { seg: 2, radial: 4 })); crown.push(mass(c, rnd(.62, .8) * (1.1 - t * .3), [1, .72, 1], { rough: 1.6, w: 7, h: 5 })); }
    return { wood, crown, ink: .02, leaves: { count: 520, size: .24, up: .4 } };
  },
  // Joshua tree: shaggy arms that fork and fork again, a ball of daggers on every end
  joshua() {
    const bark = plain('#7a6248', '#6a543c', '#8a7254', '#5c4a36'), wood = [], tufts = [], green = ['#6f8450', '#8fa062', '#a4b070'];
    const grow = (from, dir, L, r, n) => { const end = from.clone().addScaledVector(dir, L), mid = at(from, end, .5).add(V(dir.x * .16 * L, -.08 * L, dir.z * .16 * L)); wood.push(limb([from, mid, end], r, r * .85, bark, { radial: 6, seg: 4, flare: n === 3 ? .5 : 0 }));
      if (!n || (n < 2 && Math.random() < .3)) { tufts.push(burst(end.clone().addScaledVector(dir, .06), dir, rnd(.6, .72), green)); return; }
      const o = rnd(0, PI2), k = n === 3 ? 3 : 2; for (let i = 0; i < k; i++) { const a = o + i / k * PI2 + rnd(-.4, .4); grow(end, V(dir.x * .5 + Math.cos(a) * .75, rnd(.55, .95), dir.z * .5 + Math.sin(a) * .75).normalize(), rnd(.7, 1.1), r * .8, n - 1); } };
    grow(V(0, -.2, 0), V(rnd(-.1, .1), 1, rnd(-.1, .1)).normalize(), 2.1, .24, 3);
    return { inkWood: wood.length, wood: [...wood, ...tufts], crown: [] };
  },
  // Saguaro: ribbed, round-topped, arms that start low and turn up. No two alike
  saguaro() {
    const bark = (t, j) => (j % 2 ? '#3f7a40' : '#6aa85a'), rib = { rib: .1, radial: 18, cap: .5 }, wood = [limb([V(0, -.2, 0), V(rnd(-.06, .06), 2.6, 0), V(rnd(-.12, .12), 5.4, 0)], .4, .42, bark, { ...rib, seg: 12, cap: .08 })], o = rnd(0, PI2);
    for (let i = 0; i < 2 + Math.round(rnd(0, 1.4)); i++) { const a = o + i * 2.3 + rnd(-.4, .4), x = Math.cos(a), z = Math.sin(a), y = rnd(1.9, 3.1), up = rnd(1, 2.1), R = rnd(.85, 1.1); wood.push(limb([V(x * .2, y, z * .2), V(x * .62, y + .02, z * .62), V(x * R, y + .42, z * R), V(x * (R + .03), y + .42 + up, z * (R + .03))], .23, .27, bark, { ...rib, radial: 14, seg: 11, cap: .13 })); }
    const buds = around2(7, (x, z) => ball0(V(x * .24, 5.35, z * .24), .09, '#f4ecd0')); return { inkWood: wood.length, wood: [...wood, ...buds], crown: [] };
  },
  // Palo verde: thin green stems from the ground and a wide, airy yellow-green haze
  paloverde() {
    const bark = plain('#7a9440', '#6c8638', '#8aa24a'), wood = [], crown = [];
    around(4, (x, z, s) => { const R = rnd(1.5, 2.1), y = rnd(3, 3.8), end = V(x * R, y, z * R); wood.push(limb([V(x * .1, -.2, z * .1), V(x * R * .35, 1.2, z * R * .35), V(x * R * .7, y * .72, z * R * .7), end], .12, .04, bark, { flare: .4 }));
      for (let k = 0; k < 3; k++) { const a = rnd(0, PI2), q = V(end.x + Math.cos(a) * .8, y + rnd(-.3, .5), end.z + Math.sin(a) * .8); wood.push(limb([V(x * R * .7, y * .72, z * R * .7), at(end, q, .4), q], .04, .02, bark, { seg: 2, radial: 4 })); crown.push(mass(q, rnd(.5, .68), [1.15, .6, 1.15], { rough: 2, w: 7, h: 4 })); } });
    crown.push(mass(V(0, 3.9, 0), .85, [1.2, .55, 1.2], { rough: 2 }));
    return { wood, crown, ink: .014, paint: { warmth: .35 }, leaves: { count: 700, size: .17, up: .3, droop: .4, tint: [.8, 1.4] } };
  },
  // Queen palm: a ringed grey mast with long feathers that arch over and hang
  palm() {
    const bark = (t, j, i) => (i % 2 ? '#8a8070' : '#a49a88'), bend = rnd(0, PI2), bx = Math.cos(bend), bz = Math.sin(bend), top = V(bx * .8, 7.2, bz * .8), wood = [limb([V(0, -.2, 0), V(bx * .05, 2.4, bz * .05), V(bx * .35, 5, bz * .35), top], .21, .13, bark, { flare: .7, radial: 6, seg: 13 })], crown = [mass(V(top.x, 7.4, top.z), .34, [1, 1.3, 1], { flat: 2, w: 7 })], hidden = [];
    for (const [n, rise, L] of [[8, .75, 2.9], [7, .2, 3.1], [5, 1.5, 2.1]]) around(n, (x, z) => hidden.push(frond(V(top.x, 7.45, top.z), x, z, L * rnd(.88, 1.1), rise * L, L * (.36 + rise * .72), .7)), .15);
    around2(5, (x, z) => wood.push(ball0(V(top.x + x * .3, 6.95, top.z + z * .3), .15, '#e09a3a'))); // dates, sort of
    return { wood, crown, hidden, ink: .02, paint: { warmth: .22 }, leaves: null };
  },
  // Mexican fan palm: twice as thin, taller, a shaggy brown skirt and a mop of fans on top
  fanpalm() {
    const bark = (t, j, i) => (i % 2 ? '#7a6450' : '#927a62'), bend = rnd(0, PI2), bx = Math.cos(bend), bz = Math.sin(bend), top = V(bx * .5, 9.2, bz * .5), wood = [limb([V(0, -.2, 0), V(bx * -.1, 4, bz * -.1), top], .19, .11, bark, { flare: .8, radial: 6, seg: 14 })], crown = [mass(V(top.x, 9.35, top.z), .4, [1, 1, 1], { flat: 2, w: 7 })], hidden = [];
    wood.push(tint(mass(V(top.x, 8.5, top.z), .4, [1, 1.9, 1], { rough: 2.2, flat: 2, w: 9, h: 6 }), '#5e4830', '#b8985e'));
    for (const [n, y, L] of [[8, -.45, 2], [7, .25, 2.2], [5, .95, 1.9]]) around(n, (x, z) => hidden.push(fan(V(top.x, 9.3, top.z), V(x, y, z).normalize(), L * rnd(.9, 1.1))), .2);
    return { wood, crown, hidden, ink: .02, paint: { warmth: .2 }, leaves: null };
  },
  // Monterey cypress: a leaning trunk and flat dark shelves, all combed the same way by the wind
  cypress() {
    const bark = plain('#8a7e70', '#766a5e', '#9a8e7e'), wood = [limb([V(0, -.2, 0), V(.15, 1.5, 0), V(.9, 3.3, .1), V(1.6, 4.8, 0)], .34, .1, bark, { flare: .8, radial: 8, seg: 8 })], crown = []; // leans along +x
    for (const [x, y, z, r, k] of [[1.9, 5.3, 0, 1.55, 1], [.7, 4.5, .9, 1.1, .9], [.9, 4.1, -1, 1.15, .9], [3.1, 4.75, .4, 1.15, .8], [2.6, 4.2, -.9, .95, .8], [-.5, 3.7, .2, .75, .8]]) { crown.push(mass(V(x + rnd(-.2, .2), y, z + rnd(-.2, .2)), r, [1.35, .36 * k, 1.05], { rough: 1.5, flat: .3, w: 10 })); wood.push(limb([V(.35 + y * .1, y * .55 + .2, 0), V(x * .6, y - .8, z * .6), V(x, y - .2, z)], .09, .04, bark, { seg: 3, radial: 5 })); }
    return { wood, crown, needles: true, paint: { warmth: .18 }, leaves: { kind: 'needle', count: 560, size: .3, up: .7, droop: -.2 } };
  },
  // Quaking aspen: a straight white pole with black eyes and a light, narrow crown
  aspen() {
    const bark = (t, j, i) => (t < .05 ? '#4a4640' : (i * 5 + j * 3) % 13 < 2 ? '#2e2c2a' : (i + j) % 4 ? '#f0eee2' : '#dcdccc'), top = V(rnd(-.3, .3), 7.6, rnd(-.3, .3)), wood = [limb([V(0, -.2, 0), V(-top.x * .4, 3.4, -top.z * .4), top], .17, .035, bark, { flare: .4, radial: 7, seg: 20 })], crown = [];
    for (let i = 0; i < 13; i++) { const t = i / 12, a = i * 2.4 + rnd(-.3, .3), y = 3 + t * 4.4, R = (.3 + .75 * Math.sin((.15 + t * .8) * Math.PI)) * rnd(.8, 1.1), q = V(top.x * t + Math.cos(a) * R, y + .15, top.z * t + Math.sin(a) * R); wood.push(limb([V(top.x * t * .7, y - .15, top.z * t * .7), q], .03, .014, bark, { seg: 1, radial: 4 })); crown.push(mass(q, rnd(.42, .58) * (1.15 - t * .35), [1, .8, 1], { rough: 1.7, w: 6, h: 5 })); }
    return { wood, crown, ink: .016, paint: { warmth: .3 }, leaves: { count: 700, size: .19, up: .35, droop: .4, tint: [.8, 1.45] } };
  },
  // Ponderosa: orange plates of bark on a thick straight trunk, needles in round clumps high up
  ponderosa() {
    const bark = (t, j, i) => ['#b8683a', '#a65a30', '#c47a48', '#6a3e28', '#b26238'][(j * 2 + i * 3) % 5], wood = [limb([V(0, -.2, 0), V(rnd(-.1, .1), 4, 0), V(0, 9, 0)], .4, .1, bark, { flare: .5, radial: 9, seg: 16 })], crown = [];
    for (let i = 0; i < 12; i++) { const t = i / 11, a = i * 2.4 + rnd(-.3, .3), y = 3.9 + t * 4.7, R = (1.7 - t * 1.25) * rnd(.85, 1.1), q = V(Math.cos(a) * R, y + .25, Math.sin(a) * R); wood.push(limb([V(0, y - .15, 0), V(q.x * .6, y - .1, q.z * .6), q], .08, .035, bark, { seg: 3, radial: 5 })); crown.push(mass(q, rnd(.74, .9) * (1.1 - t * .3), [1.05, .66, 1.05], { rough: 1.4, w: 8, h: 5 })); }
    crown.push(mass(V(0, 9.1, 0), .8, [1, .95, 1], { rough: 1.4, w: 8, h: 5 }));
    return { wood, crown, ink: .024, needles: true, paint: { warmth: .14 }, leaves: { kind: 'needle', count: 760, size: .42, up: .3, droop: -.2, tint: [.85, 1.6] } };
  },
  // Western larch: a tall thin spire with gaps you can see through, soft bright green
  larch() {
    const bark = plain('#8a5a3c', '#744a32', '#9a6a48'), wood = [limb([V(0, -.2, 0), V(0, 4, 0), V(0, 9.6, 0)], .28, .04, bark, { flare: .6, radial: 8, seg: 8 })], crown = [];
    for (let i = 0; i < 10; i++) { const t = i / 10; crown.push(tier(V(rnd(-.1, .1), 3.1 + t * 6.4, rnd(-.1, .1)), (1.35 * (1 - t) + .28) * (i % 2 ? .8 : 1.05), .62, { tips: 7, hang: .28, notch: .45, rows: 2 })); }
    return { wood, crown, ink: .016, needles: true, paint: { warmth: .22 }, leaves: { kind: 'needle', count: 620, size: .3, up: .2, droop: .5, tint: [.9, 1.6] } };
  },
  // Plains cottonwood: a thick furrowed trunk that splits low, a big ragged head of gold
  cottonwood() {
    const bark = (t, j, i) => (j % 2 ? '#6e6456' : (i % 2 ? '#8e8474' : '#9c9282')), wood = [limb([V(0, -.2, 0), V(.05, 1, 0), V(0, 2.2, 0)], .46, .34, bark, { flare: .8, radial: 10 })], crown = [];
    around(3, (x, z, s) => { const R = rnd(1.4, 1.9), H = [7, 6.2, 5.6][s], top = V(x * R, H, z * R); wood.push(limb([V(x * .08, 1.8, z * .08), V(x * R * .45, 3.4, z * R * .45), top], .24, .07, bark, { seg: 7 }));
      crown.push(mass(top, 1.4, [1, .95, 1], { rough: 1.8 }), mass(V(x * R * 1.7 - z * .5, H - 1.8, z * R * 1.7 + x * .5), 1.05, [1.05, .85, 1.05], { rough: 1.8 }), mass(V(x * R * .8 + z * 1.2, H - 1, z * R * .8 - x * 1.2), .95, [1, .85, 1], { rough: 1.8 })); });
    crown.push(mass(V(0, 7.4, 0), 1.2, [1, 1, 1], { rough: 1.8 }));
    return { wood, crown, paint: { warmth: .26 }, leaves: { count: 640, size: .3, up: .4, droop: .4 } };
  },
  // Somebody's street tree in December: every twig of it, and nothing else
  bare() {
    const bark = plain('#5a5048', '#4a423c', '#685e54'), wood = [], grow = (from, dir, L, r, n) => { const end = from.clone().addScaledVector(dir, L); wood.push(limb([from, at(from, end, .5).add(V(rnd(-.08, .08) * L, 0, rnd(-.08, .08) * L)), end], r, r * .62, bark, { radial: n > 1 ? 6 : 3, seg: n > 1 ? 3 : 2, flare: n === 4 ? .7 : 0 })); if (!n) return;
      const k = n > 2 ? 3 : 2 + (Math.random() < .4), o = rnd(0, PI2); for (let i = 0; i < k; i++) { const a = o + i / k * PI2 + rnd(-.3, .3), w = rnd(.5, .75); grow(end, V(dir.x * .7 + Math.cos(a) * w, rnd(.6, 1), dir.z * .7 + Math.sin(a) * w).normalize(), L * rnd(.62, .78), r * .6, n - 1); } };
    grow(V(0, -.2, 0), V(0, 1, 0), 2.3, .2, 4); return { inkWood: 5, wood, crown: [] };
  },
};
export const KINDS = Object.keys(SPECIES);

function shape(kind, col) {
  const S = SPECIES[kind.split('.')[0]](), mixed = S.wood.some(q => !q.index), wood = mergeGeometries(S.wood.map(q => (mixed && q.index ? q.toNonIndexed() : q)));
  if (S.inkWood) { wood.userData.outlineGeo = mergeGeometries(S.wood.slice(0, S.inkWood)); wood.computeBoundingBox(); }
  if (!S.crown.length) return { wood, crown: null, ink: S.ink || .024, leaf: '#8a9a6a', H: wood.boundingBox.max.y };
  const [top, low] = Array.isArray(col) ? col : [col], n = S.crown.length, all = S.hidden ? [...S.crown, ...S.hidden] : S.crown;
  // painted as one crown, then parted again: the ink line goes round the masses only, never round a willow's strands
  const paintd = shade(all, top, { ...S.paint, low }), count = all.slice(0, n).reduce((a, g) => a + (g.index ? g.index.count : g.attributes.position.count), 0);
  let crown = S.leaves === null ? paintd : withLeaves(paintd, { seed: Math.floor(rnd(0, 1e4)), ...S.leaves });
  if (crown === paintd) { crown = paintd.clone(); crown.userData = {}; }
  const ink = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) ink.setAttribute(k, new THREE.BufferAttribute(paintd.attributes[k].array.slice(0, count * 3), 3));
  crown.userData.outlineGeo = ink; crown.computeBoundingBox(); crown.computeBoundingSphere();
  return { wood, crown, needles: S.needles, ink: S.ink || .032, leaf: top, H: crown.boundingBox.max.y };
}
// a few shapes of each kind per match, made the first time one is planted; shorter lists on Low
function shapes(g, kind) {
  const all = g.treeShapes || (g.treeShapes = {}); if (all[kind]) return all[kind];
  const cols = COL[kind]; return (all[kind] = cols.slice(0, shapeQ.name === 'low' ? 2 : 3).map(c => shape(kind, c)));
}

/** One tree of a kind at (x, z), a third to a tenth bigger or smaller with s. Knock-down-able like every park tree; same trunk box for all kinds.
 * o: name, points and mass for the wreckers, `box` = half the trunk box's width at size 1, yaw. */
export function plantTree(g, kind, x, z, s = 1, y = 0, o = {}) {
  const T = pick(shapes(g, kind)), grp = new THREE.Group(), box = o.box ?? .35; grp.position.set(x, y, z); grp.rotation.y = o.yaw ?? rnd(0, 6.3); grp.userData.kind = kind;
  const wood = new THREE.Mesh(T.wood, woodM), crown = T.crown && new THREE.Mesh(T.crown, T.needles ? needleM : leafM); if (crown) addOutline(crown, T.ink); if (T.wood.userData.outlineGeo) addOutline(wood, T.ink);
  for (const m of [wood, crown]) if (m) { m.scale.setScalar(s); m.castShadow = true; m.receiveShadow = false; grp.add(m); }
  return topple(g, grp, box * s, 2.2 * s, box * s, { name: o.name || 'Park tree', mat: 'wood', tree: o.tree ?? true, points: o.points || 60, release: { mass: (o.mass || 380) * s },
    onRelease() { (o.fell || (() => sfx.treeFall(grp.position, Math.min(1.3, s))))(grp.position); for (let i = 0; i < 22; i++) g.fx.emit('dust', grp.position.clone().add(V(rnd(-2, 2), T.H * s * .7, rnd(-2, 2))), { vel: V(rnd(-3, 3), rnd(-1, 2), rnd(-3, 3)), size: .35, grow: .5, life: 2.2, tint: T.leaf }); } });
}
