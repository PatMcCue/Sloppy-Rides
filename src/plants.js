// Small plants: flowers, grasses, cactus, whatever grows at bumper height, on every lot.
// Many plants of a few kinds, one draw per kind and lot, no colliders, laid flat where a truck has been. So a truck never notices them
// (Pat 2026-12-27: "none of this work should decrease drivability or getting stuck").
//  - planting(g, [[kind, x, z, size], ...]) puts them exactly where you say (the gardens at Willamette, planting beds).
//  - a level's own `plants(g, P)` strews them the way they grow: P.drift = patches of one kind here, another there. Called by game.js after the
//    props are in, so nothing grows through a crate, on blacktop or in the water.
import * as THREE from 'three';
import { toon } from './kit.js';
import { sfx } from './fx.js';
import { V, rnd, pick } from './levels/lkit.js';

const PI = Math.PI;

// ---------- planting: many plants of a few kinds, one draw per kind and garden, laid flat where a truck has been ----------
// A plant is thin bent blades (leaves, stalks) and small faceted buds, coloured in its vertices and lit like the ground it stands on.
function build(fn) {
  const pos = [], col = [], C = new THREE.Color(), tri = (a, b, c, ca, cb, cc) => { pos.push(...a, ...b, ...c); for (const q of [ca, cb, cc]) { C.set(q); col.push(C.r, C.g, C.b); } };
  const blade = (a, r0, y0, len, lean, w, c0, c1, droop = .3) => { // from (r0, y0) out along angle a
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w / 2, pz = ca * w / 2, p = t => [ca * (r0 + lean * len * t), y0 + len * (t - droop * t * t), sa * (r0 + lean * len * t)], A = p(0), B = p(.5), T = p(1), o = (q, k) => [q[0] + px * k, q[1], q[2] + pz * k], cm = new THREE.Color(c0).lerp(new THREE.Color(c1), .6);
    tri(o(A, .7), o(A, -.7), o(B, 1), c0, c0, cm); tri(o(A, -.7), o(B, -1), o(B, 1), c0, cm, cm); tri(o(B, 1), o(B, -1), T, cm, cm, c1); return T; };
  const bud = (x, y, z, r, h, c0, c1) => { for (let k = 0; k < 4; k++) { const a = k * PI / 2, b = a + PI / 2, p = [x + Math.cos(a) * r, y, z + Math.sin(a) * r], q = [x + Math.cos(b) * r, y, z + Math.sin(b) * r]; tri(q, p, [x, y + h, z], c0, c0, c1); tri(p, q, [x, y - h * .5, z], c0, c0, c0); } };
  // a round thing (barrel cactus, clump of leaves) or, squashed and tilted, a cactus pad: dark at the foot, light on top
  const ball = (x, y, z, rx, ry, rz, c0, c1, { yaw = 0, tilt = 0, seg = 7, rows = 4 } = {}) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), at = (i, j) => { const u = i / seg * PI * 2, v = j / rows * PI, a = Math.sin(v) * Math.cos(u) * rx, b = -Math.cos(v) * ry, c = Math.sin(v) * Math.sin(u) * rz, b2 = b * ct - c * st, c2 = b * st + c * ct; return [x + a * cy + c2 * sy, y + b2, z - a * sy + c2 * cy]; };
    const A = new THREE.Color(c0), B = new THREE.Color(c1), tone = (i, j) => A.clone().lerp(B, (j / rows) ** 1.2).multiplyScalar(i % 2 ? .88 : 1.06);
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const p = at(i, j), q = at(i + 1, j), r = at(i, j + 1), s = at(i + 1, j + 1); if (j) tri(p, r, q, tone(i, j), tone(i, j + 1), tone(i + 1, j)); if (j < rows - 1) tri(q, r, s, tone(i + 1, j), tone(i, j + 1), tone(i + 1, j + 1)); } };
  blade.tri = tri; fn(blade, bud, ball); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g;
}
const ring = (n, f, o = 0) => { for (let i = 0; i < n; i++) f(i / n * PI * 2 + o + rnd(-.25, .25), i); };
export const PLANTS = {
  fern: { leaf: '#4f8a34', make: (l) => ring(11, a => { l(a, .03, 0, rnd(.7, .95), .85, .2, '#2c5420', '#6aa042', .55); }) },
  iris: { leaf: '#6a5ac8', make: (l, b) => { ring(9, a => l(a, .04, 0, rnd(.6, .85), .25, .06, '#2f5a30', '#6a9a50', .1)); ring(3, a => { const T = l(a, .02, 0, rnd(.8, .95), .16, .025, '#3a6a34', '#5a8a44', 0); b(T[0], T[1], T[2], .11, .12, '#5a48b8', '#8f7ee0'); }); } },
  poker: { leaf: '#f0a020', make: (l, b) => { ring(12, a => l(a, .03, 0, rnd(.6, .8), .7, .05, '#3a6428', '#7a9a48', .5)); ring(5, a => { const T = l(a, .03, 0, rnd(.75, 1.05), .14, .03, '#4a6a30', '#7a8a40', 0); b(T[0], T[1], T[2], .07, .26, '#f6c832', '#f07820'); }); } }, // red hot pokers, as in the photo
  lavender: { leaf: '#8a7ad0', make: (l, b) => ring(14, a => { const T = l(a, .03, 0, rnd(.4, .62), .5, .03, '#5a7050', '#8a9a7a', .1); b(T[0], T[1], T[2], .035, .16, '#7a62c0', '#a894e4'); }) },
  hosta: { leaf: '#7aa84a', make: (l) => { ring(9, a => l(a, .05, .02, rnd(.42, .55), 1, .26, '#3a6a2c', '#8ab850', .6)); ring(5, a => l(a, .02, .1, .36, .6, .2, '#4a7a34', '#a0c860', .4), .4); } },
  daisy: { leaf: '#ffffff', make: (l, b) => ring(9, a => { const T = l(a, .02, 0, rnd(.3, .5), .45, .03, '#3a6428', '#5a8a3a', .05); b(T[0], T[1], T[2], .075, .04, '#fbfaf2', '#f0c030'); }) },
  rose: { leaf: '#e0508a', make: (l, b) => { ring(13, a => l(a, .02, 0, rnd(.55, .85), .5, .13, '#264a22', '#4a7a36', .25)); ring(8, a => { const T = l(a, .02, .1, rnd(.6, .85), .42, .03, '#3a5a2a', '#4a7a36', .1); b(T[0], T[1], T[2], .1, .1, '#c8306e', '#f08ab4'); }); } },
  reed: { leaf: '#8a9a50', make: (l) => ring(12, a => l(a, .05, 0, rnd(.8, 1.25), .2, .04, '#4a6a34', '#a0a85a', .06)) },
  bamboo: { leaf: '#8ab04a', r: 1.1, tall: true, make: (l) => ring(7, a => { const x = .35 + rnd(-.1, .2), h = rnd(4, 5.6); l(a, x, 0, h, .05, .1, '#5a7a30', '#8aa84a', 0); for (let k = 0; k < 13; k++) { const y = h * rnd(.35, .98), q = rnd(0, 6.3); l(q, x * .4 + rnd(0, .3), y, rnd(.5, .8), .9, .13, '#5a8a34', '#a4c860', .9); } }) },
  // ---- the desert (Fry Gulch) ----
  yucca: { leaf: '#8a9a6a', make: (l, b) => { ring(22, a => l(a, .04, .05, rnd(.6, .85), rnd(.35, 1.1), .055, '#6a7a50', '#b4bc84', .05)); const T = l(0, 0, .1, 1.75, .05, .05, '#7a8a4a', '#a8a868', 0); ring(16, (a, i) => { const y = .95 + i * .055, r = .15 - i * .005; b(Math.cos(a * 3) * r + T[0] * .6, y, Math.sin(a * 3) * r, .075, .1, '#e8dfb8', '#fffbe8'); }); } },
  agave: { leaf: '#7f9a90', r: .6, make: (l) => { ring(11, a => l(a, .05, 0, rnd(.75, .9), .95, .24, '#5a7a74', '#a4bcb0', .3)); ring(8, a => l(a, .03, .06, rnd(.65, .8), .5, .2, '#6a8a82', '#b4c8b8', .1), .3); ring(4, a => l(a, .01, .1, .62, .2, .14, '#7a9a8e', '#c4d4c0', 0)); } },
  pricklypear: { leaf: '#6a9a4a', r: .6, make: (l, b, o) => { ring(5, (a, i) => { const x = Math.cos(a) * .34, z = Math.sin(a) * .34, y = rnd(.22, .3), w = rnd(.2, .26); o(x, y, z, w, w * 1.25, .06, '#4a7a3c', '#8ab45c', { yaw: a + 1.2, tilt: rnd(-.25, .25), seg: 8 });
    for (const s of [-1, 1]) { const x2 = x + Math.cos(a) * .1 + s * Math.sin(a) * .15, z2 = z + Math.sin(a) * .1 - s * Math.cos(a) * .15, y2 = y + w * 1.9, w2 = rnd(.15, .2); if (s > 0 && i % 3 === 0) continue; o(x2, y2, z2, w2, w2 * 1.25, .05, '#568a44', '#a0c468', { yaw: a + rnd(.2, 2), tilt: s * .3, seg: 8 }); for (const q of [-.6, 0, .6]) b(x2 + q * w2, y2 + w2 * 1.15 * (1 - q * q * .5), z2, .035, .09, '#a82a5a', '#e0508a'); } }); } },
  barrel: { leaf: '#7a9a4a', make: (l, b, o) => { for (const [x, z, r] of [[0, 0, .3], [.42, .16, .2], [.12, -.42, .17]]) { o(x, r * .95, z, r, r * 1.15, r, '#3a5e34', '#8aa850', { seg: 16, rows: 6 }); ring(6, a => b(x + Math.cos(a) * r * .35, r * 2.02, z + Math.sin(a) * r * .35, .045, .07, '#e0a020', '#ffe04a')); } } },
  cholla: { leaf: '#d8c878', tall: true, make: (l, b, o) => { o(0, .35, 0, .09, .42, .09, '#4a3a28', '#7a6440', { seg: 6 }); ring(9, (a, i) => { const y = .6 + i * .1, r = .16 + (i % 3) * .1; for (let k = 0; k < 2; k++) o(Math.cos(a) * (r + k * .17), y + k * .16, Math.sin(a) * (r + k * .17), .085, .17, .085, k ? '#b8a858' : '#8a8448', k ? '#f6ecb0' : '#dccf88', { yaw: a, tilt: -.7, seg: 6, rows: 3 }); }); } },
  ocotillo: { leaf: '#d8402a', r: .7, tall: true, make: (l, b) => ring(11, a => { const T = l(a, .06, 0, rnd(2.3, 3.2), rnd(.22, .42), .05, '#6a5e44', '#6f9044', -.12); b(T[0], T[1] - .1, T[2], .06, .32, '#c8301e', '#ff6a3a'); }) },
  brittlebush: { leaf: '#f4cc30', r: .55, make: (l, b, o) => { o(0, .2, 0, .5, .3, .5, '#6a7a64', '#b0bca0', { seg: 9 }); ring(16, (a, i) => { const T = l(a, .1, .2, rnd(.38, .6), rnd(.3, .9), .02, '#8a9a6a', '#a8a860', .1); b(T[0], T[1], T[2], .075, .05, '#e0a818', '#ffe04a'); }); } },
  mallow: { leaf: '#f07a3a', make: (l, b) => ring(9, a => { const T = l(a, .03, 0, rnd(.4, .65), .4, .05, '#6a7a54', '#98a474', .05); for (const k of [.98, .8, .62]) b(T[0] * k, T[1] * k, T[2] * k + (k - .8) * .2, .055, .06, '#d85a24', '#ff9a5a'); }) },
  // ---- redwood country (Mudlick Hollow) ----
  foxglove: { leaf: '#c86ab8', make: (l, b) => { ring(8, a => l(a, .03, 0, rnd(.3, .42), .95, .13, '#33602c', '#6a9a44', .5)); ring(3, (a, i) => { const T = l(a, .03, 0, 1.25 - i * .22, .1, .03, '#4a7a34', '#7a9a4a', 0); for (let k = 0; k < 8; k++) { const t = .42 + k * .075, q = a + k * 2.4, r = .08 * (1.35 - t); b(T[0] * t + Math.cos(q) * r, T[1] * t, T[2] * t + Math.sin(q) * r, .062 * (1.5 - t), .1, '#a83a98', k % 2 ? '#f0a8dc' : '#dc78c4'); } }); } },
  sorrel: { leaf: '#6aa048', r: .6, make: (l, b) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = .12 * Math.sqrt(i); l(a, r, .06 + rnd(0, .08), .17, .8, .15, '#3a6e30', i % 3 ? '#74ac4c' : '#8cc05c', .7); } for (let i = 0; i < 6; i++) b(rnd(-.4, .4), .17, rnd(-.4, .4), .035, .04, '#f4e8f0', '#ffffff'); } },
  parsnip: { leaf: '#f4f2e4', make: (l, b, o) => { ring(6, a => l(a, .04, 0, rnd(.5, .7), .9, .3, '#3a6a30', '#7aa84a', .5)); ring(4, (a, i) => { const T = l(a, .02, 0, rnd(.9, 1.3), .25, .04, '#5a8a3a', '#8aa85a', 0); for (let k = 0; k < 7; k++) { const q = k * 1.05, r = k ? .15 : 0; o(T[0] + Math.cos(q) * r, T[1] - (k ? .03 : 0), T[2] + Math.sin(q) * r, .075, .035, .075, '#b8c090', '#fdfcf0', { seg: 6, rows: 3 }); } }); } },
  skunkcabbage: { leaf: '#6aa83a', r: .7, make: (l, b, o) => { ring(9, a => l(a, .05, 0, rnd(.75, 1.05), .7, .36, '#2f6a28', '#86bc48', .42)); ring(2, a => { l(a, .1, 0, .5, .12, .22, '#d8b820', '#ffe84a', 0); o(Math.cos(a) * .13, .26, Math.sin(a) * .13, .035, .14, .035, '#a8a030', '#e8dc70', { seg: 5, rows: 3 }); }, .8); } },
  horsetail: { leaf: '#5a9a44', make: (l) => ring(9, a => { const x = rnd(.05, .3), h = rnd(.6, 1); l(a, x, 0, h, .06, .035, '#3a6a30', '#7aa84c', 0); for (let k = 1; k < 5; k++) for (let j = 0; j < 4; j++) l(a, x + h * k * .012, h * k * .19, .17 * (1.2 - k * .16), 1, .02, '#4a8a3a', '#8abc58', .2), a += 1.57; }) },
  poppy: { leaf: '#ff8a1a', make: (l, b) => { ring(10, a => l(a, .02, 0, rnd(.18, .28), .8, .05, '#5a8064', '#8aa884', .3)); ring(8, a => { const T = l(a, .03, 0, rnd(.28, .42), .5, .015, '#6a8a5a', '#8aa86a', .05); b(T[0], T[1], T[2], .075, -.02, '#ff9a20', '#f07010'); b(T[0], T[1] + .02, T[2], .085, .02, '#ffa428', '#ff7a10'); }); } },
  // ---- mountain meadow (Tall Tale Lodge) ----
  lupine: { leaf: '#6a6ad8', make: (l, b) => { ring(11, a => l(a, .04, 0, rnd(.3, .45), .9, .12, '#3a6a3a', '#7aa85a', .35)); ring(5, a => { const T = l(a, .05, 0, rnd(.6, .85), .22, .025, '#4a7a3a', '#6a8a4a', 0); for (let k = 0; k < 4; k++) { const t = .62 + k * .125; b(T[0] * t, T[1] * t, T[2] * t, .075 - k * .013, .1, k % 2 ? '#5a4ac8' : '#4a5ad0', '#a8a0f4'); } }); } },
  paintbrush: { leaf: '#e8402a', make: (l, b) => ring(7, a => { const T = l(a, .03, 0, rnd(.35, .55), .3, .035, '#4a6a34', '#6a8a44', 0); for (let k = 0; k < 4; k++) l(a + k * 1.57, .3 * Math.hypot(T[0], T[2]) + .06, T[1] * .75, .17, .35, .06, '#c8281e', '#ff7a3a', 0); b(T[0], T[1] - .05, T[2], .06, .14, '#d8301e', '#ff6a3a'); }) },
  beargrass: { leaf: '#f8f4e0', make: (l, b, o) => { ring(20, a => l(a, .03, 0, rnd(.4, .6), .9, .025, '#4a7a3a', '#9ab86a', .6)); ring(2, a => { const T = l(a, .02, 0, rnd(.95, 1.2), .08, .035, '#6a8a4a', '#9aa86a', 0); for (let k = 0; k < 14; k++) { const q = k * 2.4, t = k / 13, r = .1 * Math.sin(.5 + t * 2.4); b(T[0] + Math.cos(q) * r, T[1] - .2 + t * .3, T[2] + Math.sin(q) * r, .05, .05, '#e4e0c0', '#fffef4'); } }); } },
  fireweed: { leaf: '#d84a9a', make: (l, b) => ring(5, a => { const T = l(a, .06, 0, rnd(1, 1.35), .16, .03, '#6a4a34', '#a84a6a', 0); for (let k = 0; k < 5; k++) l(a + k * 2.4, Math.hypot(T[0], T[2]) * .35, .2 + k * .11, .24, .9, .05, '#3f6e34', '#7a9a4a', .3); for (let k = 0; k < 6; k++) { const t = .6 + k * .07, q = k * 2.4, r = .1 * (1.3 - t); b(T[0] * t + Math.cos(q) * r, T[1] * t, T[2] * t + Math.sin(q) * r, .05, .08, '#b82a80', '#f07abc'); } }) },
  balsamroot: { leaf: '#f4c420', r: .55, make: (l, b) => { ring(12, a => l(a, .04, 0, rnd(.4, .55), .8, .17, '#5a7a54', '#9ab488', .35)); ring(8, a => { const T = l(a, .04, .05, rnd(.45, .65), .5, .025, '#6a8a4a', '#8a9a5a', .05); b(T[0], T[1], T[2], .1, .04, '#f0b818', '#8a5a1a'); }); } },
  // ---- weeds with ambitions (railyard, drive-in) ----
  goldenrod: { leaf: '#e8b820', make: (l, b) => ring(9, a => { const T = l(a, .05, 0, rnd(.75, 1.1), .3, .045, '#4a6a30', '#7a8a3a', .02); for (let k = 0; k < 4; k++) { const t = .8 + k * .07, q = a + (k - 1.5) * .8; b(T[0] * t + Math.cos(q) * .09, T[1] * t, T[2] * t + Math.sin(q) * .09, .055, .13, '#c8921a', '#ffd840'); } }) },
  mullein: { leaf: '#b8b468', make: (l, b, o) => { ring(12, a => l(a, .04, 0, rnd(.38, .5), 1, .19, '#7a8a6a', '#b4bc98', .55)); l(0, 0, .05, 1.5, .03, .07, '#7a8a5a', '#a8a868', 0); o(.03, 1.15, 0, .07, .46, .07, '#8a8a4a', '#d8c84a', { seg: 7, rows: 5 }); ring(7, (a, i) => b(Math.cos(a) * .07 + .03, .85 + i * .08, Math.sin(a) * .07, .035, .04, '#f0c820', '#fff070')); } },
  thistle: { leaf: '#a85ac0', make: (l, b, o) => { ring(9, a => l(a, .03, 0, rnd(.35, .5), .9, .1, '#4a6a4a', '#90a880', .4)); ring(5, a => { const T = l(a, .03, 0, rnd(.65, .95), .35, .035, '#5a7a4a', '#8a9a70', .05); for (const t of [.4, .65]) l(a + 1.8 + t * 5, Math.hypot(T[0], T[2]) * t, T[1] * t, .24, .8, .06, '#4a6a4a', '#90a880', .2); o(T[0], T[1], T[2], .065, .075, .065, '#4a6a44', '#7a9a64', { seg: 6, rows: 3 }); b(T[0], T[1] + .05, T[2], .07, .13, '#8a3aa8', '#d88ae4'); }); } },
  milkweed: { leaf: '#d890a0', make: (l, b, o) => ring(5, a => { const T = l(a, .06, 0, rnd(.7, .95), .22, .04, '#5a7a4a', '#8a9a64', 0); for (let k = 0; k < 5; k++) for (const s of [0, PI]) l(a + k * 1.57 + s, Math.hypot(T[0], T[2]) * k * .18, .12 + k * .13, .22, .75, .1, '#4f7a44', '#9ab47a', .3); o(T[0], T[1], T[2], .11, .08, .11, '#b05a78', '#f0b4c0', { seg: 7, rows: 3 }); }) },
  cattail: { leaf: '#8a5a34', r: .6, tall: true, make: (l, b, o) => { ring(13, a => l(a, rnd(.04, .22), 0, rnd(1.2, 1.7), .16, .045, '#4a6a30', '#a0a854', .04)); ring(5, a => { const T = l(a, .1, 0, rnd(1.3, 1.65), .05, .025, '#6a7a3a', '#8a8a4a', 0); o(T[0], T[1], T[2], .045, .15, .045, '#4a2e1a', '#7a4e2c', { seg: 6 }); }); } },
  sunflower: { leaf: '#ffc820', tall: true, make: (l, b, o) => ring(3, a => { const T = l(a, .12, 0, rnd(1.35, 1.9), .06, .05, '#4a7a30', '#7a9a40', 0), y = T[1]; for (let k = 0; k < 6; k++) l(k * 2.4 + a, Math.hypot(T[0], T[2]) * .6, .35 + k * .16, .34, .85, .2, '#3f7030', '#7ea844', .5); for (let k = 0; k < 11; k++) { const q = k / 11 * PI * 2, c = Math.cos(a), s = Math.sin(a), u = Math.cos(q) * .21, v = Math.sin(q) * .21, m = q + .28, u2 = Math.cos(m) * .1, v2 = Math.sin(m) * .1, n = q - .28, u3 = Math.cos(n) * .1, v3 = Math.sin(n) * .1, P = (e, f, d) => [T[0] - s * e + c * d, y + f, T[2] + c * e + s * d]; l.tri(P(u3, v3, .02), P(u2, v2, .02), P(u, v, .05), '#e89a10', '#e89a10', '#ffd830'); } o(T[0] + Math.cos(a) * .02, y, T[2] + Math.sin(a) * .02, .1, .1, .035, '#4a2c14', '#6a4422', { yaw: PI / 2 - a, seg: 8, rows: 3 }); }) },
  queenanne: { leaf: '#f6f4ea', make: (l, b, o) => { ring(7, a => l(a, .02, 0, rnd(.3, .45), .8, .07, '#4a7a3a', '#7a9a50', .3)); ring(6, a => { const T = l(a, .03, 0, rnd(.55, .9), .32, .02, '#5a8a44', '#8aa86a', 0); o(T[0], T[1], T[2], .13, .035, .13, '#c4cca8', '#ffffff', { seg: 8, rows: 3 }); }); } },
  aster: { leaf: '#8a6ad8', r: .5, make: (l, b) => { ring(12, a => l(a, .03, 0, rnd(.4, .55), .6, .07, '#3a5a30', '#6a8a44', .3)); ring(18, (a, i) => { const T = l(a * 2.7, .03, .1, rnd(.4, .6), rnd(.2, .8), .02, '#4a6a34', '#6a8a44', .05); b(T[0], T[1], T[2], .06, .03, '#7a54c8', '#f0d050'); }); } },
  // ---- the seaside (Vinegar Pier) ----
  dunegrass: { leaf: '#b8b06a', r: .6, make: (l) => ring(24, a => l(a, rnd(.02, .16), 0, rnd(.7, 1.15), rnd(.3, .6), .03, '#6a7a44', '#d8cc88', .38)) },
  iceplant: { leaf: '#e04aa0', r: .7, make: (l, b) => { for (let i = 0; i < 44; i++) { const a = i * 2.4, r = .095 * Math.sqrt(i); l(a, r, 0, rnd(.14, .24), .6, .06, '#5a7a34', i % 4 ? '#94ac4c' : '#c8784a', .1); } for (let i = 0; i < 13; i++) { const a = i * 2.4, r = .17 * Math.sqrt(i); b(Math.cos(a) * r, .17, Math.sin(a) * r, .085, .03, '#e0309a', i % 3 ? '#ff8ad0' : '#fff0a0'); } } },
  madeira: { leaf: '#7a5ad8', r: .7, make: (l, b, o) => { ring(18, a => l(a, .06, .05, rnd(.4, .6), .8, .1, '#5a7a5a', '#a0b48c', .25)); ring(7, a => { const T = l(a, .1, .1, rnd(.65, .95), .45, .05, '#5a6a5a', '#8a9a7a', 0); for (let k = 0; k < 9; k++) { const q = k * 2.4, y = T[1] - .18 + k * .055, r = .085 * (1 - k * .085); b(T[0] + Math.cos(q) * r, y, T[2] + Math.sin(q) * r, .05, .08, '#4a3ab0', k % 3 ? '#8f74e6' : '#c0a8ff'); } }); } },
  pampas: { leaf: '#f4e8cc', r: .8, tall: true, make: (l, b, o) => { ring(30, a => l(a, .08, 0, rnd(1, 1.4), .75, .03, '#6a7a44', '#b8b878', .65)); ring(8, a => { const T = l(a, .06, 0, rnd(1.6, 2.2), .2, .025, '#a8a068', '#d8c890', 0); o(T[0] * .95, T[1] - .16, T[2] * .95, .055, .24, .055, '#c8ae7c', '#efdcb8', { seg: 5, rows: 3 }); for (let k = 0; k < 7; k++) l(a + k * .9, Math.hypot(T[0], T[2]) * .93, T[1] - .32 + k * .055, .3, .35, .07, '#dcc698', '#fffaec', -.1 + k * .03); }); } },
  // ---- December (Crinkle Cut Mall) ----
  dogwood: { leaf: '#c83a2a', r: .6, make: (l) => ring(26, a => { const x = rnd(.02, .2), h = rnd(.7, 1.15); l(a, x, 0, h, rnd(.15, .4), .035, '#7a1e1a', '#e0442e', -.05); l(a + .6, x + h * .12, h * .5, h * .4, .5, .025, '#a82a20', '#f05a3a', 0); }) }, // red-twig dogwood: bare, and the only colour out there
  winterberry: { leaf: '#e02a20', r: .6, make: (l, b) => ring(15, a => { const x = rnd(.02, .15), T = l(a, x, 0, rnd(.65, 1), .4, .03, '#4a3a30', '#6a5444', 0); for (let k = 0; k < 4; k++) { const t = .5 + k * .16; b(T[0] * t + rnd(-.05, .05), T[1] * t, T[2] * t + rnd(-.05, .05), .035, .05, '#b81a18', '#ff4a34'); } }) },
  feathergrass: { leaf: '#d8bc80', r: .5, make: (l, b, o) => { ring(18, a => l(a, .03, 0, rnd(.6, .9), .45, .028, '#8a7444', '#d8bc80', .3)); ring(8, a => { const T = l(a, .03, 0, rnd(1, 1.3), .2, .02, '#a08a54', '#d0b47a', 0); o(T[0], T[1], T[2], .035, .17, .035, '#c0a068', '#f4e0b0', { seg: 5, rows: 3 }); }); } },
};
// one shape per kind for the whole visit
const GEO = {};
export const plantGeo = kind => { const q = GEO[kind]; return (GEO[kind] = q || build(PLANTS[kind].make)).clone(); };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3(), _tone = new THREE.Color();
// Only what stands near a camera is on the graphics card's list: a lot has hundreds of these and nobody can see a poppy across it. They
// grow in from nothing over the last stretch (FAR.. NEAR metres), so none pops up. `slot` = where a plant sits in its mesh's list, -1 = not drawn.
const NEAR = 48, FAR = 72, STEP = 2.5;
export function planting(g, list) { // list: [kind, x, z, size]
  const meshes = [], seen = [], last = [];
  const cells = new Map(), mat = toon('#fff', { vc: true, side: THREE.DoubleSide }); mat.userData.noWear = true;
  const set = b => { _q.setFromAxisAngle(_up, b.yaw); if (b.slot < 0) return; const s = b.s * b.near, k = b.flat; if (k) { _q2.setFromAxisAngle(_ax.set(b.dz, 0, -b.dx), k * (b.tall ? 1.42 : .7)); _q.premultiply(_q2); }
    b.im.setMatrixAt(b.slot, _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(s * (1 + .2 * k), s * (b.tall ? 1 : 1 - .7 * k), s * (1 + .2 * k)))); };
  for (const kind of Object.keys(PLANTS)) {
    const some = list.filter(p => p[0] === kind); if (!some.length) continue; const K = PLANTS[kind], im = new THREE.InstancedMesh(plantGeo(kind), mat, some.length);
    const all = []; meshes.push({ im, all });
    some.forEach(([, x, z, s = 1], i) => { const b = { im, slot: i, near: 1, shade: rnd(.85, 1.12), x, z, y: g.heightAt(x, z) - .02, s: s * rnd(.85, 1.15), yaw: rnd(0, 6.3), flat: 0, r: K.r || .5, tall: K.tall, leaf: K.leaf }; set(b); im.setColorAt(i, _tone.setScalar(b.shade)); all.push(b); const key = Math.floor(x / 4) * 4096 + Math.floor(z / 4); cells.has(key) ? cells.get(key).push(b) : cells.set(key, [b]); });
    im.castShadow = !!K.tall; im.receiveShadow = true; im.userData.camThrough = true; im.name = 'planting'; im.frustumCulled = false; im.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements; if (!seen.some(p => p[0] === e[12] && p[1] === e[14])) seen.push([e[12], e[14]]); }; g.add(im); (g.noBake || (g.noBake = [])).push(im);
  }
  const near = () => { // which plants are near any camera that drew the last frame (split screen has up to four)
    if (!seen.length) return; const same = seen.length === last.length && seen.every((p, i) => Math.hypot(p[0] - last[i][0], p[1] - last[i][1]) < STEP); if (same) { seen.length = 0; return; }
    last.length = 0; last.push(...seen); seen.length = 0;
    for (const { im, all } of meshes) {
      let n = 0; for (const b of all) { let d = 1e9; for (const [x, z] of last) d = Math.min(d, (b.x - x) ** 2 + (b.z - z) ** 2); if (d > FAR * FAR) { b.slot = -1; continue; } b.slot = n; b.near = Math.min(1, (FAR - Math.sqrt(d)) / (FAR - NEAR) + .05); im.setColorAt(n++, _tone.setScalar(b.shade)); set(b); }
      im.count = n; for (const a of [im.instanceMatrix, im.instanceColor]) { a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
    }
  };
  const falling = new Set(); let rustle = 0;
  (g.tickers || (g.tickers = [])).push(dt => {
    near(); rustle -= dt;
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < 1) continue; const ci = Math.floor(p.x / 4), cj = Math.floor(p.z / 4);
      for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const b of cells.get(i * 4096 + j) || []) {
        if (b.flat || Math.abs(p.y - b.y - 1) > 2.2) continue; const dx = b.x - p.x, dz = b.z - p.z; if (dx * dx + dz * dz > (1.35 + b.r) ** 2) continue;
        b.flat = .01; b.dx = v.x / sp; b.dz = v.z / sp; falling.add(b);
        for (let k = 0; k < (b.tall ? 6 : 3); k++) g.fx.emit('dust', V(b.x + rnd(-.3, .3), b.y + (b.tall ? rnd(.5, 3) : .5), b.z + rnd(-.3, .3)), { vel: V(v.x * .25 + rnd(-2, 2), rnd(1.5, 4), v.z * .25 + rnd(-2, 2)), size: .13, grow: .05, life: rnd(.9, 1.7), tint: b.leaf, grav: 3 });
        if (rustle <= 0) { rustle = .12; sfx.rustle?.(V(b.x, b.y + .5, b.z), Math.min(1, sp / 14)); }
      }
    }
    for (const b of falling) { b.flat = Math.min(1, b.flat + dt * (b.tall ? 3 : 7)); set(b); if (b.slot >= 0) { b.im.instanceMatrix.addUpdateRange(b.slot * 16, 16); b.im.instanceMatrix.needsUpdate = true; } if (b.flat >= 1) falling.delete(b); }
  });
}

// ---------- wild plants ----------
const GROUND = ['grass', 'dirt', 'sand'];
/** Strew a level's own plants (its `plants(g, P)`), `quality` 0..1 of them. After the props, before the scenery is welded. */
export function growPlants(g, quality = 1) {
  if (!g.level.plants) return; const list = [], B = g.bounds, x0 = B.x0 ?? -B.x, x1 = B.x1 ?? B.x, z0 = B.z0 ?? -B.z, z1 = B.z1 ?? B.z;
  const props = g.breakables.map(b => { const c = b.center(); return [c.x, c.z, Math.min(b.radius, 3) * .7]; });
  const free = (x, z, on) => {
    if (x < x0 - 3 || x > x1 + 3 || z < z0 - 3 || z > z1 + 3 || props.some(([a, b, r]) => (a - x) ** 2 + (b - z) ** 2 < r * r) || g.isWater?.(x, z) || g.mudAt?.(x, z, 1.15)) return false;
    const h = g.heightAt(x, z), y = g.groundAt(x, z, h + 1.5); if (y == null || Math.abs(y - h) > .3) return false; // a roof, a wall, a deck
    return !on || !g.surface || on.includes(g.surface.sample(x, z, y).kind);
  };
  const P = {
    /** n patches, each `per` plants of one kind within `r` metres. at() = where a patch may start, ok(x, z) = the level's own say, on = kinds of ground */
    drift(kinds, n, per, r, { at = () => [rnd(x0, x1), rnd(z0, z1)], ok = null, s = 1, on = GROUND } = {}) {
      for (let k = 0, tries = 0; k < n * quality && tries < n * 8; tries++) {
        const c = at(); if (!c || (ok && !ok(c[0], c[1]))) continue; const kind = Array.isArray(kinds) ? pick(kinds) : kinds; let got = 0;
        for (let i = 0; i < per; i++) { const a = rnd(0, 6.3), d = i ? r * Math.sqrt(Math.random()) : 0, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; if ((ok && !ok(x, z)) || !free(x, z, on)) continue; list.push([kind, x, z, s * rnd(.8, 1.25)]); got++; }
        if (got) k++;
      }
    },
    /** a spot within `d` metres of the lot's edge; sides: 0 north, 1 south, 2 west, 3 east */
    edge: (d, sides = [0, 1, 2, 3]) => () => { const q = pick(sides), e = rnd(-1, d); return q < 2 ? [rnd(x0, x1), q ? z1 - e : z0 + e] : [q === 2 ? x0 + e : x1 - e, rnd(z0, z1)]; },
    put: (kind, x, z, s = 1) => { if (Math.random() < quality) list.push([kind, x, z, s]); },
  };
  g.level.plants(g, P); if (list.length) planting(g, list);
}
/** A planting bed: a strip of soil or blown sand along a line of points, `w` metres wide, with a ragged edge. Flat: trucks drive over it. */
export function bed(g, pts, w, cols = ['#4a3626', '#5a4430', '#3e2e20'], y = .035) {
  const pos = [], col = [], C = new THREE.Color(), curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', 0), n = Math.max(2, Math.round(curve.getLength() / 1.2)), P = curve.getSpacedPoints(n), rows = [];
  for (let i = 0; i <= n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L, end = Math.min(1, Math.min(i, n - i) / 2 + .25);
    rows.push([-1, -.55, 0, .55, 1].map(k => { const o = k * w / 2 * end * (Math.abs(k) === 1 ? rnd(.86, 1.1) : 1); return [P[i].x + nx * o, y, P[i].z + nz * o]; })); }
  const tone = () => { C.set(pick(cols)).multiplyScalar(rnd(.92, 1.08)); return [C.r, C.g, C.b]; }, cs = rows.map(r => r.map(tone)), put = (i, j) => { pos.push(...rows[i][j]); col.push(...cs[i][j]); };
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { put(i, j); put(i, j + 1); put(i + 1, j); put(i, j + 1); put(i + 1, j + 1); put(i + 1, j); }
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.computeVertexNormals();
  const N = q.attributes.normal; if (N.getY(0) < 0) { const p = q.attributes.position.array, c = q.attributes.color.array; for (let i = 0; i < p.length; i += 9) for (let k = 0; k < 3; k++) { let t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; t = c[i + 3 + k]; c[i + 3 + k] = c[i + 6 + k]; c[i + 6 + k] = t; } q.computeVertexNormals(); }
  const m = new THREE.Mesh(q, toon('#fff', { vc: true })); m.receiveShadow = true; m.userData.ground = m.userData.noWear = true; m.name = 'bed'; g.add(m); return m;
}
