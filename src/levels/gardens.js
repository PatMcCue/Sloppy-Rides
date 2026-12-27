// Two gardens at Willamette U (Pat 2026-12-27, with photos of the first).
//  - The Martha Springer Botanical Garden, between Sparks and the Sky Bridge: a lawn walk with stepping stones between deep borders,
//    raised timber beds, and the dark wooden sign with gold lettering.
//  - The Japanese garden, in the corner of State and Winter: a koi pond (the Mill Stream's own sheet of water over a dish in the lawn, see
//    heightFn in campus.js), an arched bridge you can jump, raked gravel round standing rocks, maples, pines, bamboo and stone lanterns.
// Everything here is meant to be driven through. Plants have no colliders: `planting` lays them flat where a truck has been. Timber,
// fences and the tea house come apart. Only the trees, lanterns and a few big rocks are solid, 6 m or more apart.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, paint, addOutline } from '../kit.js';
import { sfx } from '../fx.js';
import * as P from '../props.js';
import { bush } from '../dressing.js';
import { V, rnd, pick, words, speckle, onGround } from './lkit.js';
import { topple } from './school.js';
import { tree } from './park.js';

const PI = Math.PI, Y0 = 1, WY = Y0 - .48; // the lawn and the water, as in campus.js
export const SPRINGER = { x0: 0, z0: 71, x1: 52, z1: 94 };
export const NIWA = { x0: -150, z0: -69, x1: -118, z1: -28, gx: -125, gz: -61 }; // gx, gz: the coffee on the lawn by the gravel
const POND = [[-139.5, -43.5, 6.6], [-129.5, -48.8, 5.6]], ARCH = { x: -134.6, z: -46.1, yaw: Math.atan2(5.3, 10), L: 15, w: 6, h: 1.35 };
const GRAVEL = { x0: -148, z0: -66.5, x1: -134, z1: -57.5 }, ROCKS = [[-144.6, -63.4, 1.15], [-137.6, -60.4, .95]];
/** metres outside the pond's edge (negative = in it); the two rounds run into each other at the waist */
export function pondDist(x, z) {
  if (x < -150 || x > -120 || z < -58 || z > -33) return 99;
  const a = Math.hypot(x - POND[0][0], z - POND[0][1]) - POND[0][2], b = Math.hypot(x - POND[1][0], z - POND[1][1]) - POND[1][2], k = 3.5, h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * .25;
}
const lane = x => 83 + 1.6 * Math.sin((x - 4) / 9); // the lawn walk's middle

// ---------- what's painted on the ground (campusSheet) ----------
export function gardenPaint(c, X, Z, ppm) {
  const blob = (x, z, rx, rz, col, n = 14) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, k = 1 + .12 * Math.sin(a * 3 + x) + .06 * Math.sin(a * 7 + z); c[i ? 'lineTo' : 'moveTo'](X(x + Math.cos(a) * rx * k), Z(z + Math.sin(a) * rz * k)); } c.fill(); };
  const rect = (x0, z0, x1, z1, col) => { c.fillStyle = col; c.fillRect(X(x0), Z(z0), (x1 - x0) * ppm, (z1 - z0) * ppm); };
  const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w * ppm; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.stroke(); };
  // the botanical garden's borders: dark soil with a wavy edge along the walk
  for (const [x0, x1, s] of BORDERS) { c.fillStyle = '#4a3a2a'; c.beginPath(); c.moveTo(X(x0), Z(lane(x0) + s * 11.2)); for (let x = x0; x <= x1; x += .5) c.lineTo(X(x), Z(lane(x) + s * (5.9 + .5 * Math.sin(x * 1.3) + (x < x0 + 1 || x > x1 - 1 ? .8 : 0)))); c.lineTo(X(x1), Z(lane(x1) + s * 11.2)); c.fill(); }
  blob(14, 73.4, 10.5, 2.5, '#b8ab94'); // gravel round the sign and the raised beds
  for (const [x, z, r] of STONES) blob(x, z, r * 1.14, r * .96, 'rgba(30,50,20,.5)', 9);
  // the Japanese garden: moss, a gravel path that wanders past the pond, and the raked bed
  for (let i = 0; i < 46; i++) { const x = rnd(NIWA.x0 + 2, NIWA.x1 - 2), z = rnd(NIWA.z0 + 2, NIWA.z1 - 2); if (pondDist(x, z) > 1) blob(x, z, rnd(1.2, 3), rnd(1, 2.4), pick(['rgba(96,130,40,.5)', 'rgba(70,110,40,.5)', 'rgba(120,140,50,.4)'])); }
  line(PATH, 4.6, '#a89c84'); line(PATH, 4, '#cdc2a8');
  { const [bx, bz] = [Math.sin(ARCH.yaw), Math.cos(ARCH.yaw)]; for (const s of [-1, 1]) blob(ARCH.x + bx * s * (ARCH.L / 2 + .6), ARCH.z + bz * s * (ARCH.L / 2 + .6), 3.4, 2.4, '#cdc2a8'); }
  pondPaint(c, X, Z, ppm);
  const G = GRAVEL; rect(G.x0 - .35, G.z0 - .35, G.x1 + .35, G.z1 + .35, '#5e5648'); rect(G.x0, G.z0, G.x1, G.z1, '#e2dccd');
  c.save(); c.beginPath(); c.rect(X(G.x0), Z(G.z0), (G.x1 - G.x0) * ppm, (G.z1 - G.z0) * ppm); c.clip(); c.strokeStyle = 'rgba(120,112,96,.55)'; c.lineWidth = Math.max(1, .13 * ppm);
  for (let z = G.z0 + .3; z < G.z1; z += .42) { c.beginPath(); c.moveTo(X(G.x0), Z(z)); c.lineTo(X(G.x1), Z(z)); c.stroke(); }
  for (const [x, z, r] of ROCKS) { c.fillStyle = '#e2dccd'; c.beginPath(); c.arc(X(x), Z(z), (r + 2.2) * ppm, 0, 7); c.fill(); for (let q = r + .3; q < r + 2.3; q += .42) { c.beginPath(); c.arc(X(x), Z(z), q * ppm, 0, 7); c.stroke(); } blob(x, z, r + .15, r + .15, '#6a7a3a'); }
  c.restore();
}
function pondPaint(c, X, Z, ppm) { // stones round the rim, a dark bed under the water
  const at = (x, z, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(X(x), Z(z), r * ppm, 0, 7); c.fill(); };
  for (let x = -149; x < -121; x += .3) for (let z = -57; z < -34; z += .3) { const d = pondDist(x, z); if (d < .5) at(x, z, .3, d < -2.2 ? '#3c4638' : d < -1 ? '#565a48' : '#7c7666'); }
  for (let i = 0; i < 900; i++) { const x = rnd(-149, -121), z = rnd(-57, -34), d = pondDist(x, z); if (d < .5) at(x, z, rnd(.1, .3), pick(d < -1.6 ? ['#5e6650', '#4a5444', '#767a62'] : ['#9a9484', '#6e6858', '#b0a898', '#7a7666'])); }
}
const BORDERS = [[24, 50, -1], [1, 22.5, 1], [33.5, 51, 1]], PATH = [[-117, -33], [-122.5, -38], [-122, -46], [-121.5, -54], [-127, -57.5], [-131.5, -62], [-131, -72]];
const STONES = []; { let s = 7; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280); for (let x = 2; x < 51; x += 1.55) STONES.push([x + r() * .5, lane(x) + (STONES.length % 2 ? 1 : -1) * (.45 + r() * .7), .5 + r() * .35]); }

// ---------- planting: many plants of a few kinds, one draw per kind and garden, laid flat where a truck has been ----------
// A plant is thin bent blades (leaves, stalks) and small faceted buds, coloured in its vertices and lit like the ground it stands on.
function build(fn) {
  const pos = [], col = [], C = new THREE.Color(), tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); for (const q of [ca, cb, cc]) { C.set(q); col.push(C.r, C.g, C.b); } };
  const blade = (a, r0, y0, len, lean, w, c0, c1, droop = .3) => { // from (r0, y0) out along angle a
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w / 2, pz = ca * w / 2, p = t => [ca * (r0 + lean * len * t), y0 + len * (t - droop * t * t), sa * (r0 + lean * len * t)], A = p(0), B = p(.5), T = p(1), o = (q, k) => [q[0] + px * k, q[1], q[2] + pz * k], cm = new THREE.Color(c0).lerp(new THREE.Color(c1), .6);
    tri(o(A, .7), o(A, -.7), o(B, 1), c0, c0, cm); tri(o(A, -.7), o(B, -1), o(B, 1), c0, cm, cm); tri(o(B, 1), o(B, -1), T, cm, cm, c1); return T; };
  const bud = (x, y, z, r, h, c0, c1) => { for (let k = 0; k < 4; k++) { const a = k * PI / 2, b = a + PI / 2, p = [x + Math.cos(a) * r, y, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, y, z + Math.sin(b) * r]; tri(p, q, [x, y + h, z], c0, c0, c1); tri(q, p, [x, y - h * .5, z], c0, c0, c0); } };
  fn(blade, bud); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g;
}
const ring = (n, f, o = 0) => { for (let i = 0; i < n; i++) f(i / n * PI * 2 + o + rnd(-.25, .25), i); };
const KINDS = {
  fern: { leaf: '#4f8a34', make: (l) => ring(11, a => { l(a, .03, 0, rnd(.7, .95), .85, .2, '#2c5420', '#6aa042', .55); }) },
  iris: { leaf: '#6a5ac8', make: (l, b) => { ring(9, a => l(a, .04, 0, rnd(.6, .85), .25, .06, '#2f5a30', '#6a9a50', .1)); ring(3, a => { const T = l(a, .02, 0, rnd(.8, .95), .16, .025, '#3a6a34', '#5a8a44', 0); b(T[0], T[1], T[2], .11, .12, '#5a48b8', '#8f7ee0'); }); } },
  poker: { leaf: '#f0a020', make: (l, b) => { ring(12, a => l(a, .03, 0, rnd(.6, .8), .7, .05, '#3a6428', '#7a9a48', .5)); ring(5, a => { const T = l(a, .03, 0, rnd(.75, 1.05), .14, .03, '#4a6a30', '#7a8a40', 0); b(T[0], T[1], T[2], .07, .26, '#f6c832', '#f07820'); }); } }, // red hot pokers, as in the photo
  lavender: { leaf: '#8a7ad0', make: (l, b) => ring(14, a => { const T = l(a, .03, 0, rnd(.4, .62), .5, .03, '#5a7050', '#8a9a7a', .1); b(T[0], T[1], T[2], .035, .16, '#7a62c0', '#a894e4'); }) },
  hosta: { leaf: '#7aa84a', make: (l) => { ring(9, a => l(a, .05, .02, rnd(.42, .55), 1, .26, '#3a6a2c', '#8ab850', .6)); ring(5, a => l(a, .02, .1, .36, .6, .2, '#4a7a34', '#a0c860', .4), .4); } },
  daisy: { leaf: '#ffffff', make: (l, b) => ring(9, a => { const T = l(a, .02, 0, rnd(.3, .5), .45, .03, '#3a6428', '#5a8a3a', .05); b(T[0], T[1], T[2], .075, .04, '#fbfaf2', '#f0c030'); }) },
  rose: { leaf: '#e0508a', make: (l, b) => { ring(13, a => l(a, .02, 0, rnd(.55, .85), .5, .13, '#264a22', '#4a7a36', .25)); ring(8, a => { const T = l(a, .02, .1, rnd(.6, .85), .42, .03, '#3a5a2a', '#4a7a36', .1); b(T[0], T[1], T[2], .1, .1, '#c8306e', '#f08ab4'); }); } },
  reed: { leaf: '#8a9a50', make: (l) => ring(12, a => l(a, .05, 0, rnd(.8, 1.25), .2, .04, '#4a6a34', '#a0a85a', .06)) },
  bamboo: { leaf: '#8ab04a', r: 1.1, tall: true, make: (l) => ring(7, a => { const x = .35 + rnd(-.1, .2), h = rnd(4, 5.6); l(a, x, 0, h, .05, .1, '#5a7a30', '#8aa84a', 0); for (let k = 0; k < 13; k++) { const y = h * rnd(.35, .98), q = rnd(0, 6.3); l(q, x * .4 + rnd(0, .3), y, rnd(.5, .8), .9, .13, '#5a8a34', '#a4c860', .9); } }) },
};
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3();
function planting(g, list) { // list: [kind, x, z, size]
  const cells = new Map(), mat = toon('#fff', { vc: true, side: THREE.DoubleSide }); mat.userData.noWear = true;
  const set = b => { _q.setFromAxisAngle(_up, b.yaw); const s = b.s, k = b.flat; if (k) { _q2.setFromAxisAngle(_ax.set(b.dz, 0, -b.dx), k * (b.tall ? 1.42 : .7)); _q.premultiply(_q2); }
    b.im.setMatrixAt(b.i, _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(s * (1 + .2 * k), s * (b.tall ? 1 : 1 - .7 * k), s * (1 + .2 * k)))); };
  for (const kind of Object.keys(KINDS)) {
    const some = list.filter(p => p[0] === kind); if (!some.length) continue; const K = KINDS[kind], im = new THREE.InstancedMesh(build(K.make), mat, some.length);
    some.forEach(([, x, z, s = 1], i) => { const b = { im, i, x, z, y: g.heightAt(x, z) - .02, s: s * rnd(.85, 1.15), yaw: rnd(0, 6.3), flat: 0, r: K.r || .5, tall: K.tall, leaf: K.leaf }; set(b); im.setColorAt(i, new THREE.Color().setScalar(rnd(.85, 1.12))); const key = Math.floor(x / 4) * 4096 + Math.floor(z / 4); cells.has(key) ? cells.get(key).push(b) : cells.set(key, [b]); });
    im.castShadow = !!K.tall; im.receiveShadow = true; im.userData.camThrough = true; im.name = 'planting'; g.add(im); (g.noBake || (g.noBake = [])).push(im);
  }
  const falling = new Set(); let rustle = 0;
  (g.tickers || (g.tickers = [])).push(dt => {
    rustle -= dt;
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < 1) continue; const ci = Math.floor(p.x / 4), cj = Math.floor(p.z / 4);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const b of cells.get(i * 4096 + j) || []) {
        if (b.flat || Math.abs(p.y - b.y - 1) > 2.2) continue; const dx = b.x - p.x, dz = b.z - p.z; if (dx * dx + dz * dz > (1.35 + b.r) ** 2) continue;
        b.flat = .01; b.dx = v.x / sp; b.dz = v.z / sp; falling.add(b);
        for (let k = 0; k < (b.tall ? 6 : 3); k++) g.fx.emit('dust', V(b.x + rnd(-.3, .3), b.y + (b.tall ? rnd(.5, 3) : .5), b.z + rnd(-.3, .3)), { vel: V(v.x * .25 + rnd(-2, 2), rnd(1.5, 4), v.z * .25 + rnd(-2, 2)), size: .13, grow: .05, life: rnd(.9, 1.7), tint: b.leaf, grav: 3 });
        if (rustle <= 0) { rustle = .12; sfx.rustle?.(V(b.x, b.y + .5, b.z), Math.min(1, sp / 14)); }
      }
    }
    for (const b of falling) { b.flat = Math.min(1, b.flat + dt * (b.tall ? 3 : 7)); set(b); b.im.instanceMatrix.addUpdateRange(b.i * 16, 16); b.im.instanceMatrix.needsUpdate = true; if (b.flat >= 1) falling.delete(b); }
  });
}

// ---------- shared bits ----------
const box = (w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) => { const q = new THREE.BoxGeometry(w, h, d); q.rotateX(rx); q.rotateZ(rz); q.rotateY(ry); return q.translate(x, y, z); };
const cyl = (a, b, h, x, y, z, s = 10) => new THREE.CylinderGeometry(a, b, h, s).translate(x, y, z);
const mesh = (grp, geo, mat, ol = 0) => { const m = new THREE.Mesh(Array.isArray(geo) ? mergeGeometries(geo.map(q => { q = q.index ? q.toNonIndexed() : q; return q; })) : geo, mat); m.castShadow = m.receiveShadow = true; if (ol) addOutline(m, ol); grp.add(m); return m; };
const at = (g, x, z, yaw = 0) => { const o = new THREE.Group(); o.position.set(x, g.heightAt(x, z), z); o.rotation.y = yaw; g.add(o); return o; };
function rock(r, seed, sx = 1, sy = 1) { const q = new THREE.DodecahedronGeometry(r, 1), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + .16 * Math.sin(x * 5 / r + seed) * Math.cos(z * 4 / r - seed) + .08 * Math.sin(y * 7 / r + seed * 2); p.setXYZ(i, x * k * sx, y * k * sy, z * k); } q.computeVertexNormals(); return q; }

// ---------- the Martha Springer Botanical Garden ----------
export function springerGarden(g) {
  const timber = toon('#6a4a30'), dark = toon('#2e211a'), stone = toon('#9a968c'), soil = toon('#4a3a2a'), S = [];
  // the stepping stones: broad, rough, flush with the grass
  mesh(g, STONES.map(([x, z, r], i) => { const q = new THREE.CylinderGeometry(r, r * 1.04, .07, 9), p = q.attributes.position; for (let k = 0; k < p.count; k++) { const a = Math.atan2(p.getZ(k), p.getX(k)), f = 1 + .1 * Math.sin(a * 2 + i) + .06 * Math.sin(a * 5 + i * 2); p.setXYZ(k, p.getX(k) * f * 1.12, p.getY(k), p.getZ(k) * f * .92); } q.rotateY(i * 1.7); return q.translate(x, g.heightAt(x, z) + .012, z); }), stone).castShadow = false;
  // the sign: two dark posts, the name in gold, a board of plant pictures behind glass
  const face = paint(512, 640, (c, w, h) => {
    c.fillStyle = '#2e211a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(255,220,170,.06)'; c.lineWidth = 2; for (let i = 0; i < 40; i++) { const x = rnd(0, w); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + rnd(-6, 6), h); c.stroke(); }
    words(c, 'Martha Springer', w / 2, 62, 58, '#e8cf86', null, 'Georgia, serif', 700); words(c, 'BOTANICAL GARDEN', w / 2, 116, 32, '#e8cf86', null, 'Georgia, serif', 700);
    c.fillStyle = '#b89a4a'; c.fillRect(36, 150, w - 72, 400); c.fillStyle = '#e9e4d2'; c.fillRect(46, 160, w - 92, 380);
    const cols = [['#5a8a3a', '#f0c030'], ['#3a6a4a', '#d84a8a'], ['#6a9a4a', '#7a62c0'], ['#4a7a5a', '#f07820'], ['#2f5a36', '#f4f0f0'], ['#7a9a3a', '#c8304a']];
    cols.forEach(([a, b], i) => { const x = 62 + (i % 2) * 196, y = 176 + (i / 2 | 0) * 118; c.fillStyle = a; c.fillRect(x, y, 184, 104); for (let k = 0; k < 16; k++) { c.fillStyle = k % 3 ? b : 'rgba(255,255,255,.25)'; c.beginPath(); c.arc(x + rnd(12, 172), y + rnd(12, 92), rnd(5, 13), 0, 7); c.fill(); } });
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(46, 160); c.lineTo(230, 160); c.lineTo(110, 540); c.lineTo(46, 540); c.fill();
    words(c, 'A place for learning. Not for parking.', w / 2, 590, 25, '#e8cf86', null, 'Georgia, serif', 600); });
  const sg = at(g, 21.8, 75.3, PI + .35); sg.position.y = Y0; const fm = toon('#fff', { map: face });
  mesh(sg, [cyl(.13, .14, 3.1, -1.02, 1.55, 0), cyl(.13, .14, 3.1, 1.02, 1.55, 0), box(2.4, .16, .3, 0, 3.12, 0)], dark, .02);
  { const m = new THREE.Mesh(new THREE.BoxGeometry(1.84, 2.3, .12), [dark, dark, dark, dark, fm, fm]); m.position.y = 1.88; m.castShadow = true; sg.add(m); }
  topple(g, sg, 1.1, 1.5, .16, { name: 'Garden sign', mat: 'wood', points: 80, release: { mass: 130 }, onRelease() { g.say('The botanical garden is now a sculpture garden'); } });
  // three raised beds of old timbers, set at angles like the real ones: they burst, and the soil goes everywhere
  for (const [x, z, yaw, w, kind] of [[3.4, 74.3, .1, 3.6, 'daisy'], [8.6, 74.2, -.05, 4, 'lavender'], [14, 74.4, -.42, 5, 'poker']]) {
    const o = at(g, x, z, yaw), D = 2.3, H = .52, boards = [];
    for (const s of [-1, 1]) for (const y of [.13, .39]) { boards.push(mesh(o, box(w, .25, .14, 0, y, s * D / 2), timber)); boards.push(mesh(o, box(.14, .25, D, s * w / 2, y, 0), timber)); }
    const fill = mesh(o, box(w - .1, .4, D - .1, 0, .2, 0), soil); fill.castShadow = false;
    const top = new THREE.Group(); o.add(top); const spots = []; for (let i = 0; i < w * 3; i++) spots.push([rnd(-w / 2 + .3, w / 2 - .3), rnd(-D / 2 + .3, D / 2 - .3)]);
    const im = new THREE.InstancedMesh(build(KINDS[kind].make), toon('#fff', { vc: true, side: THREE.DoubleSide }), spots.length); spots.forEach(([a, b], i) => im.setMatrixAt(i, _m.compose(_p.set(a, .4, b), _q.setFromAxisAngle(_up, rnd(0, 6)), _s.setScalar(rnd(.8, 1.1))))); im.receiveShadow = true; top.add(im);
    P.snapOff(g, boards, { x, z, r: w * .36, y: Y0, mat: 'wood', name: 'Raised bed', points: 25, mass: 9, keep: .96, onSnap(t, sp, dir) { top.visible = fill.visible = false; for (let i = 0; i < 34; i++) g.fx.emit('dust', V(x + rnd(-w, w) * .4, Y0 + .5, z + rnd(-1, 1)), { vel: V((dir?.x || 0) * 5 + rnd(-3, 3), rnd(2, 6), (dir?.z || 0) * 5 + rnd(-3, 3)), size: rnd(.12, .3), grow: .1, life: 1.3, tint: i % 4 ? '#4a3626' : KINDS[kind].leaf, grav: 9 }); } });
    (g.noBake || (g.noBake = [])).push(o);
  }
  // the borders: tall things at the back, flowers in drifts, low things along the grass
  for (const [x0, x1, s] of BORDERS) for (let x = x0 + .4; x < x1 - .2; x += .62) {
    const L = lane(x), drift = Math.floor((x - x0) / 3.1 + (s > 0 ? 1 : 0)), z = d => L + s * d; if (s < 0 && L - 9 < SPRINGER.z0 - 2) continue;
    S.push([['hosta', 'daisy', 'fern', 'lavender'][drift % 4], x + rnd(-.2, .2), z(rnd(6.5, 7)), rnd(.8, 1)]);
    S.push([['iris', 'poker', 'rose', 'lavender', 'daisy'][drift % 5], x + rnd(-.2, .2), z(rnd(7.5, 8.2)), rnd(.95, 1.2)]);
    if (Math.random() < .8) S.push([['rose', 'fern', 'reed', 'iris'][drift % 4], x + rnd(-.3, .3), z(rnd(8.7, 9.7)), rnd(1.1, 1.45)]);
  }
  planting(g, S);
  for (const [x, d, k] of [[27, -10.2, 'green'], [31.5, -10.4, 'rhodo'], [36, -10.3, 'green'], [41, -10, 'rhodo'], [3, 10.2, 'rhodo'], [11.5, 10.3, 'green'], [15.5, 10.4, 'rhodo'], [21, 10.2, 'green'], [36, 10.3, 'rhodo'], [44, 10.4, 'green']]) bush(g, x, lane(x) + d, rnd(1.15, 1.5), k);
  for (const [x, z, s, c] of [[7.2, 92.6, 1.15, '#7a2f3a'], [40, 92.8, 1.2, '#4a8a3a'], [49.6, 91.5, 1, '#8a9a34'], [2.2, 70, 1, '#5d8a34']]) onGround(g, () => tree(g, x, z, s, c));
  for (const [x, z, yaw] of [[13, 88.2, PI], [44, 77.6, 0]]) onGround(g, () => P.bench(g, x, z, yaw));
  // a rose arbour at the east end, wide enough for a truck; each side comes away with its half of the arch
  const lat = toon('#e9e4d8'), green = toon('#3f6e2e'), pink = toon('#e0608e'), ax = 51, az = lane(51);
  for (const s of [-1, 1]) {
    const o = at(g, ax, az + s * 4); o.position.y = g.heightAt(ax, az + s * 4); const parts = [];
    for (const dx of [-.5, .5]) { parts.push(box(.12, 3.2, .12, dx, 1.6, 0)); for (let k = 0; k < 5; k++) { const a = k / 5 * PI / 2, b = (k + 1) / 5 * PI / 2, y0 = 3.2 + Math.sin(a) * 1.3, y1 = 3.2 + Math.sin(b) * 1.3, z0 = -s * (4 - Math.cos(a) * 4), z1 = -s * (4 - Math.cos(b) * 4), l = Math.hypot(y1 - y0, z1 - z0); parts.push(box(.1, .1, l + .05, dx, (y0 + y1) / 2, (z0 + z1) / 2, 0, 0, -Math.atan2(y1 - y0, z1 - z0))); } }
    for (let k = 1; k < 8; k++) parts.push(box(1, .05, .05, 0, k * .42, 0)); const vine = [], rose = [];
    for (let k = 0; k < 24; k++) { const f = k / 24, y = f < .6 ? f / .6 * 3.2 : 3.2 + Math.sin((f - .6) / .4 * PI / 2) * 1.3, z = f < .6 ? 0 : -s * (4 - Math.cos((f - .6) / .4 * PI / 2) * 4), q = new THREE.IcosahedronGeometry(rnd(.2, .34), 0); q.translate(rnd(-.5, .5), y + rnd(-.1, .1), z + rnd(-.15, .15)); vine.push(q); if (k % 2) rose.push(new THREE.IcosahedronGeometry(.12, 0).translate(rnd(-.6, .6), y + rnd(0, .3), z + rnd(-.35, .35))); }
    const m = [mesh(o, parts, lat, .015), mesh(o, vine, green), mesh(o, rose, pink)]; const h = new THREE.Group(); m.forEach(q => h.add(q)); o.add(h);
    P.snapOff(g, [h], { x: ax, z: az + s * 4, r: .5, y: o.position.y, mat: 'wood', name: 'Rose arbor', points: 30, mass: 30, keep: .96 });
  }
}

// ---------- the Japanese garden ----------
function lantern(g, x, z, h = 1) { // a stone garden lantern: foot, shaft, lamp box, a wide roof, a round knob
  const o = at(g, x, z, rnd(0, 1.5)), gray = toon('#9a988e'), s = h;
  mesh(o, [cyl(.42 * s, .5 * s, .24 * s, 0, .12 * s, 0, 6), cyl(.17 * s, .22 * s, .8 * s, 0, .62 * s, 0, 8), cyl(.44 * s, .26 * s, .2 * s, 0, 1.1 * s, 0, 6), ...[0, 1, 2, 3, 4, 5].map(k => cyl(.045 * s, .045 * s, .42 * s, Math.cos(k * PI / 3) * .3 * s, 1.4 * s, Math.sin(k * PI / 3) * .3 * s, 5)), cyl(.14 * s, .72 * s, .34 * s, 0, 1.76 * s, 0, 6), new THREE.SphereGeometry(.13 * s, 8, 6).translate(0, 2.02 * s, 0)], gray, .02);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(.21 * s, .21 * s, .36 * s, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd890').multiplyScalar(1.5) })); lamp.position.y = 1.4 * s; o.add(lamp);
  return topple(g, o, .42 * s, 1.05 * s, .42 * s, { name: 'Stone lantern', mat: 'stone', points: 50, release: { mass: 210 }, onRelease() { lamp.visible = false; } });
}
function cloudPine(g, x, z, s = 1) { // clipped into pads, on a trunk that leans one way and then the other
  const o = at(g, x, z, rnd(0, 6)), bark = toon('#5a4030'), wood = [], pads = [], P3 = [[0, 0, 0], [.35, 1.1, .1], [.15, 2.2, .3], [-.35, 3.1, .1], [-.1, 4.2, -.1]].map(p => V(...p).multiplyScalar(s));
  wood.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P3), 10, .17 * s, 7));
  for (const [px, py, pz, r] of [[1.35, 1.75, .3, 1], [-1.1, 2.45, .7, .95], [.95, 3.2, -.7, .9], [-1.05, 3.75, -.4, .8], [-.05, 4.55, -.1, 1.05]]) {
    const q = new THREE.IcosahedronGeometry(r * s, 2), p = q.attributes.position, col = [], c = new THREE.Color(); for (let i = 0; i < p.count; i++) { const yy = p.getY(i) / r / s, k = 1 + .07 * Math.sin(p.getX(i) * 6) * Math.cos(p.getZ(i) * 6); p.setXYZ(i, p.getX(i) * k, p.getY(i) * .42, p.getZ(i) * k); c.set('#23452a').lerp(new THREE.Color('#5f8a40'), THREE.MathUtils.clamp(.5 + yy * .6, 0, 1)); col.push(c.r, c.g, c.b); }
    q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.computeVertexNormals(); q.translate(px * s, py * s, pz * s); pads.push(q);
    const near = P3.reduce((a, b) => (Math.abs(b.y - py * s + .3) < Math.abs(a.y - py * s + .3) ? b : a)), L = new THREE.LineCurve3(near, V(px * s, py * s - .15, pz * s)); wood.push(new THREE.TubeGeometry(L, 1, .08 * s, 5));
  }
  mesh(o, wood, bark, .02); mesh(o, pads, toon('#fff', { vc: true, leafy: 'pine' }), .03);
  return topple(g, o, .32 * s, 1.9 * s, .32 * s, { name: 'Pruned pine', mat: 'wood', points: 60, release: { mass: 260 * s }, onRelease() { sfx.treeFall?.(o.position, .8); } });
}
export function japaneseGarden(g) {
  const red = toon('#b8402a'), deckM = toon('#8a5a38'), gray = toon('#8d8a80'), moss = toon('#77826a'), bamboo = toon('#b39a58'), dark = toon('#3a2a20'), S = [];
  // the arched bridge: one smooth hump, wide enough to take at speed
  { const { L, w, h, yaw } = ARCH, N = 8, y = t => h * (1 - (2 * t - 1) ** 2), top = [...Array(N + 1)].map((_, i) => [(i / N - .5) * L, y(i / N)]), o = new THREE.Group(); o.position.set(ARCH.x, Y0 - .03, ARCH.z); o.rotation.y = yaw; g.add(o);
    const planks = [], sides = []; const M = 30; for (let i = 0; i < M; i++) { const t = (i + .5) / M, z = (t - .5) * L, a = Math.atan2(y(t + .01) - y(t - .01), .02 * L); planks.push(box(w, .12, L / M * 1.08 - .06, 0, y(t) - .03, z, 0, 0, -a)); for (const s of [-1, 1]) sides.push(box(.2, .42, L / M * 1.12, s * (w / 2 + .02), y(t) - .2, z, 0, 0, -a)); }
    mesh(o, planks, deckM); mesh(o, sides, red, .02);
    const v = [], f = []; for (const s of [-1, 1]) for (const [z, yy] of top) v.push([s * w / 2, yy, z]); const n = N + 1; for (let i = 0; i < N; i++) f.push([i, i + 1, n + i + 1, n + i]); f.push([0, n, 2 * n - 1, n - 1]); f.push([...Array(n)].map((_, i) => N - i)); f.push([...Array(n)].map((_, i) => n + i));
    g.convex(v, f, V(ARCH.x, Y0 - .03, ARCH.z), new THREE.Quaternion().setFromAxisAngle(_up, yaw), { ramp: true, slick: true, mat: 'pine' });
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // the rail, in four lengths a side
      const r = new THREE.Group(); o.add(r); const t0 = .1 + k * .2, t1 = t0 + .2, z0 = (t0 - .5) * L, z1 = (t1 - .5) * L, a = Math.atan2(y(t1) - y(t0), z1 - z0), l = Math.hypot(z1 - z0, y(t1) - y(t0)), zm = (z0 + z1) / 2, ym = (y(t0) + y(t1)) / 2, x = s * (w / 2 - .12), q = [];
      for (const hh of [.5, .95]) q.push(box(.1, hh > .9 ? .13 : .08, l + .04, x, ym + hh, zm, 0, 0, -a)); for (const t of [t0, (t0 + t1) / 2]) q.push(box(.13, 1.1, .13, x, y(t) + .5, (t - .5) * L)); mesh(r, q, red, .012);
      o.updateMatrixWorld(true); const wp = o.localToWorld(V(x, ym, zm)); P.snapOff(g, [r], { x: wp.x, z: wp.z, r: .35, y: wp.y, mat: 'wood', name: 'Bridge rail', points: 10, mass: 9, keep: .98 }); } }
  // stones round the pond: low ones, that a wheel rolls over
  { const list = [], low = []; for (let i = 0; i < 400 && list.length + low.length < 52; i++) { const x = rnd(-149, -121), z = rnd(-57, -34), d = pondDist(x, z); if (d < -.1 || d > .45) continue; const [c, s] = [Math.cos(ARCH.yaw), Math.sin(ARCH.yaw)], bx = (x - ARCH.x) * c - (z - ARCH.z) * s; if (Math.abs(bx) < ARCH.w / 2 + .5) continue; (i % 3 ? list : low).push(rock(rnd(.24, .52), i, 1.25, .55).rotateY(i).translate(x, g.heightAt(x, z) + .04, z)); } mesh(g, list, gray, .015); mesh(g, low, moss, .015); }
  // the raked gravel's standing rocks: tall enough to stop a bumper cleanly, and trucks slide round them
  for (const [i, [x, z, r]] of ROCKS.entries()) { mesh(g, [rock(r, i + 3, 1, 1.35).translate(x, Y0 + r * .8, z), rock(r * .55, i + 9, 1.2, .8).translate(x + r * .95, Y0 + .2, z + r * .5)], gray, .03); g.solid(null, [[r * .78, 1, r * .78]], { pos: V(x, Y0 + 1, z), quat: new THREE.Quaternion().setFromAxisAngle(_up, .6), userData: { slick: true, mat: 'stone' } }); }
  for (const [x, z, h] of [[-131.6, -55.8, 1], [-138.8, -36, .9], [-124.6, -40.6, 1], [-121.6, -62.2, 1.1], [-146.8, -52, .9]]) lantern(g, x, z, h);
  for (const [x, z, s, c] of [[-147, -47, .9, '#a8281e'], [-120.6, -48.5, .85, '#c23a22'], [-130.8, -34, .9, '#b02e20'], [-124.5, -67, .9, '#d0562a'], [-141, -31.8, .85, '#f0b0c8']]) onGround(g, () => tree(g, x, z, s, c)); // Japanese maples, and one cherry
  cloudPine(g, -147, -39.5, 1); cloudPine(g, -119.6, -56, .9);
  // the tea house: four posts, a bench, a hipped roof. It holds a roof up, not a truck out
  { const x = -122.2, z = -32.6, o = at(g, x, z, .2), W = 2.5, posts = [], roof = new THREE.ConeGeometry(4.6, 1.9, 4, 1).rotateY(PI / 4).toNonIndexed(); roof.computeVertexNormals(); roof.translate(0, 3.65, 0);
    for (const a of [-1, 1]) for (const b of [-1, 1]) posts.push(box(.2, 2.8, .2, a * W * .82, 1.4, b * W * .82)); posts.push(box(W * 1.9, .2, .2, 0, 2.72, W * .82), box(W * 1.9, .2, .2, 0, 2.72, -W * .82), box(W * 1.7, .1, .6, 0, .5, -W * .6), box(.1, .5, .5, -1.5, .25, -W * .6), box(.1, .5, .5, 1.5, .25, -W * .6));
    const a = new THREE.Group(), b = new THREE.Group(); o.add(a, b); mesh(a, posts, dark, .02); mesh(b, [roof, cyl(.16, .3, .35, 0, 4.65, 0, 6)], toon('#4a5248'), .03);
    P.snapOff(g, [a, b], { x, z, r: 1.7, y: Y0, mat: 'wood', name: 'Tea house', points: 120, mass: 60, keep: .9, onSnap() { P.splinter(g, V(x, Y0 + 1.6, z), 16, 'wood', 1.2, 1.2); g.say('Tea is cancelled'); } }); }
  // bamboo fence on the two street sides and part of the south, in panels, with plain gaps to drive through
  { const pg = []; for (let k = 0; k < 13; k++) pg.push(cyl(.075, .075, 1.45 + (k % 2) * .06, -1.44 + k * .24, .75, 0, 6)); for (const y of [.35, 1.15]) pg.push(cyl(.05, .05, 3.1, 0, 0, 0, 6).rotateZ(PI / 2).translate(0, y, .1)); const geo = mergeGeometries(pg.map(q => q.toNonIndexed()));
    const run = [...[-66, -62.9, -59.8, -56.7, -53.6, -41, -37.9, -34.8].map(z => [-150.2, z, PI / 2]), ...[-147.5, -144.4, -141.3, -138.2].map(x => [x, -68.7, 0]), ...[-124, -120.9].map(x => [x, -68.7, 0]), ...[-147.5, -144.4, -141.3].map(x => [x, -28, 0])];
    for (const [x, z, yaw] of run) { const o = at(g, x, z, yaw), m = new THREE.Mesh(geo, bamboo), h = new THREE.Group(); m.castShadow = m.receiveShadow = true; h.add(m); o.add(h); P.snapOff(g, [h], { x, z, r: .7, y: Y0, mat: 'wood', name: 'Bamboo fence', points: 8, mass: 7, keep: .98 }); } }
  // the sign
  { const t = paint(512, 256, (c, w, h) => { c.fillStyle = '#4a3222'; c.fillRect(0, 0, w, h); speckle(c, w, h, 900, ['rgba(255,220,170,.05)', 'rgba(0,0,0,.12)'], 3); words(c, 'JAPANESE GARDEN', w / 2, 70, 50, '#f0e4c4', null, 'Georgia, serif', 700); words(c, 'Please keep your voice down.', w / 2, 140, 30, '#e0d0a8', null, 'Georgia, serif', 600); words(c, 'And your horn. And your fryer.', w / 2, 188, 30, '#e0d0a8', null, 'Georgia, serif', 600); });
    const o = at(g, -115.6, -31, PI / 2 + .3), m = toon('#fff', { map: t }), b = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.3, .12), [dark, dark, dark, dark, m, m]); b.position.y = 1.35; b.castShadow = true; o.add(b); mesh(o, [box(.14, 2, .14, -1.1, 1, -.1), box(.14, 2, .14, 1.1, 1, -.1)], dark);
    topple(g, o, 1.3, 1, .14, { name: 'Garden sign', mat: 'wood', points: 40, release: { mass: 60 } }); }
  // planting: irises and reeds at the water, ferns under the trees, clipped azaleas, a stand of bamboo along the fence
  for (let i = 0, n = 0; i < 900 && n < 74; i++) { const x = rnd(-149, -121), z = rnd(-57, -34), d = pondDist(x, z); if (d < .3 || d > 1.7) continue; const c = Math.cos(ARCH.yaw), s = Math.sin(ARCH.yaw), bx = (x - ARCH.x) * c - (z - ARCH.z) * s; if (Math.abs(bx) < ARCH.w / 2 + .9) continue; S.push([pick(['iris', 'iris', 'reed', 'fern', 'hosta']), x, z, rnd(.9, 1.2)]); n++; }
  for (const [x, z] of [[-147, -47], [-120.6, -48.5], [-130.8, -34], [-124.5, -67], [-141, -31.8], [-147, -39.5], [-119.6, -56]]) for (let k = 0; k < 5; k++) { const a = rnd(0, 6.3); S.push([pick(['fern', 'hosta', 'fern']), x + Math.cos(a) * rnd(.9, 1.8), z + Math.sin(a) * rnd(.9, 1.8), rnd(.8, 1.1)]); }
  for (const [x, z] of [[-148.9, -65], [-148.9, -61.8], [-148.9, -58.4], [-148.8, -55.2], [-146.4, -67.8], [-143.2, -67.7], [-140, -67.8], [-122.6, -67.5]]) for (let k = 0; k < 2; k++) S.push(['bamboo', x + rnd(-.5, .5), z + rnd(-.7, .7), rnd(.85, 1.1)]);
  planting(g, S);
  for (const [x, z, s] of [[-145.4, -35, 1], [-143.4, -34, .8], [-126.5, -58.8, 1], [-128.4, -60.4, .8], [-119.2, -41.5, 1], [-118.9, -43.6, .8], [-134.5, -33, .9], [-149, -43.5, 1]]) bush(g, x, z, s, pick(['boxwood', 'rhodo', 'boxwood']));
  // the koi
  g.koi = []; const cols = ['#f07020', '#f4f0e6', '#f07020', '#e8b030', '#f4f0e6', '#d84a20', '#f08a30']; const geo = mergeGeometries([new THREE.SphereGeometry(.13, 8, 6).scale(2.4, .7, 1).toNonIndexed(), new THREE.ConeGeometry(.13, .26, 4).rotateZ(-PI / 2).scale(1, .3, 1).translate(-.4, 0, 0).toNonIndexed()]);
  cols.forEach((c, i) => { const m = new THREE.Mesh(geo, toon(c)); m.userData.camThrough = true; g.add(m); (g.noBake || (g.noBake = [])).push(m); const [px, pz] = POND[i % 2]; g.koi.push({ m, x: px + rnd(-2, 2), z: pz + rnd(-2, 2), yaw: rnd(0, 6), sp: .6, base: rnd(.45, .8), t: rnd(0, 6) }); });
}
/** The koi mill about just under the surface, and dart off when something heavy comes in after them. */
export function updateKoi(g, dt) {
  for (const f of g.koi || []) {
    let want = f.base; for (const t of g.trucks) { const dx = f.x - t.body.position.x, dz = f.z - t.body.position.z; if (dx * dx + dz * dz < 30) { want = 4.5; const a = Math.atan2(-dz, dx); f.yaw += Math.atan2(Math.sin(a - f.yaw), Math.cos(a - f.yaw)) * Math.min(1, dt * 6); } }
    f.sp += (want - f.sp) * Math.min(1, dt * 4); f.t += dt; f.yaw += Math.sin(f.t * .7 + f.base * 9) * dt * .5;
    const nx = f.x + Math.cos(f.yaw) * f.sp * dt, nz = f.z - Math.sin(f.yaw) * f.sp * dt, d = pondDist(nx, nz);
    if (d < -2.2) { f.x = nx; f.z = nz; } if (d > -2.9) { const p = POND.reduce((a, b) => ((a[0] - f.x) ** 2 + (a[1] - f.z) ** 2 < (b[0] - f.x) ** 2 + (b[1] - f.z) ** 2 ? a : b)), a = Math.atan2(-(p[1] - f.z), p[0] - f.x); f.yaw += Math.atan2(Math.sin(a - f.yaw), Math.cos(a - f.yaw)) * Math.min(1, dt * 3); }
    f.m.position.set(f.x, WY - .13, f.z); f.m.rotation.y = f.yaw + Math.sin(f.t * 7) * .12;
  }
}
