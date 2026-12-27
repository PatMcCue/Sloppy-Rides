// Parked cars: a lot full of real body styles instead of one box on wheels. Sedans, SUVs, minivans, a soft-top
// convertible, hatchbacks, a boxy wagon, a wood-panelled wagon, pickups, a fastback, a city car and a
// seventies land yacht. No makes, no badges: each is drawn from the shape of the type, not from a brand.
//
// How one is built, cheaply:
//   body    one lofted mesh: cross-sections along the car (rounded sill, a slight swell in the door, a shoulder at
//           the beltline, the greenhouse leaning in to a crowned roof), sized at each station from the type's side
//           silhouette (`top`), beltline (`belt`) and sill line (`yb`). Dense, even vertices, so dents look right.
//           Its texture is painted once per type in white and tinted by the material colour: windows, pillars,
//           door seams, handles, wheel arches, grille and trunk lines. Body-coloured extras (bug fenders, a hood
//           scoop) are merged into the same mesh. When the glass goes, the map swaps to a crazed copy.
//   detail  every small coloured piece (tyres, lamps, mirrors, trim, seats, roof rails) in one mesh, one material
//           that takes its colour from vertex colours.
//   chrome  rims, hubcaps, old-school bumpers: one more mesh.
// So a car costs about four draws (body, its outline, detail, chrome) where the old box car cost eleven.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Box, Cyl, Ball, tyreGeometry, shapeQ } from './shape.js';
import { toon, chrome, paint, deformable, dentWorld } from './kit.js';
import { Breakable, glassBurst } from './props.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[(Math.random() * a.length) | 0];
const Y0 = .62; // the car's origin sits this high above the ground (as the old junk car's did)

// ---------- the types ----------
// Lengths in metres. z runs from the rear bumper (0) to the front bumper (L). Profiles are [z, height] polylines.
//   g      [rear glass bottom, roof start, roof end, windshield bottom]
//   panes  side windows [z0, z1]; doors: seam positions; handles: where the door handles are
//   wheels [rear z, front z], R tyre radius, tw tyre width
//   face   front end paint (modern | truck | old | bug); tail: rear paint (trunk | hatch | gate)
//   head / taillights: lamp styles; bump: 'body' (painted, black lip) or 'chrome'
const TYPES = {
  sedan: { name: 'Sedan', L: 4.8, W: .92, mass: 520, R: .33, tw: .22, wheels: [.98, 3.85], tuck: .3, crown: .035, rf: .55, rr: .5,
    top: [[0, .7], [.1, .86], [.3, .95], [1.1, 1.0], [1.75, 1.4], [2.95, 1.44], [3.65, 1.02], [4.6, .9], [4.8, .68]],
    belt: [[0, .68], [.1, .84], [.3, .93], [1.1, .975], [3.65, .985], [4.6, .87], [4.8, .66]],
    yb: [[0, .42], [.35, .27], [4.4, .26], [4.8, .38]],
    g: [1.12, 1.75, 2.95, 3.62], panes: [[1.4, 2.28], [2.36, 3.6]], doors: [1.6, 2.32, 3.66], handles: [1.78, 2.5],
    face: 'modern', tail: 'trunk', head: 'wide', taillights: 'wide', bump: 'body', sunroof: true, bBlack: true },
  suv: { name: 'SUV', L: 4.75, W: .96, mass: 640, R: .38, tw: .25, wheels: [.95, 3.85], tuck: .2, crown: .03, rf: .5, rr: .35,
    top: [[0, .98], [.05, 1.3], [.14, 1.72], [.4, 1.8], [3.0, 1.82], [3.62, 1.3], [4.55, 1.15], [4.75, .92]],
    belt: [[0, .96], [.05, 1.1], [.14, 1.12], [3.62, 1.13], [4.55, 1.11], [4.75, .9]],
    yb: [[0, .56], [.3, .42], [4.4, .42], [4.75, .54]],
    g: [.08, .4, 3.0, 3.6], panes: [[.42, 1.22], [1.3, 2.22], [2.3, 3.58]], doors: [1.26, 2.26, 3.64], handles: [1.42, 2.42],
    face: 'truck', tail: 'hatch', head: 'wide', taillights: 'tall', bump: 'body', cladding: true, rails: true, bBlack: true },
  minivan: { name: 'Minivan', L: 5.0, W: .98, mass: 600, R: .34, tw: .23, wheels: [.98, 4.05], tuck: .22, crown: .04, rf: .6, rr: .4,
    top: [[0, .92], [.05, 1.3], [.16, 1.72], [.5, 1.78], [3.5, 1.78], [4.32, 1.16], [4.8, 1.0], [5.0, .82]],
    belt: [[0, .9], [.05, 1.0], [.16, 1.02], [3.5, 1.03], [4.32, 1.05], [4.8, .97], [5.0, .8]],
    yb: [[0, .44], [.3, .3], [4.6, .28], [5.0, .38]],
    g: [.1, .5, 3.5, 4.3], panes: [[.52, 1.42], [1.5, 2.95], [3.04, 4.26]], doors: [1.48, 3.0, 4.32], handles: [2.86, 3.18],
    face: 'modern', tail: 'hatch', head: 'wide', taillights: 'tall', bump: 'body', track: [.55, 1.48], bBlack: true },
  convertible: { name: 'Convertible', L: 4.2, W: .88, mass: 450, R: .31, tw: .22, wheels: [.8, 3.45], tuck: .2, crown: .03, rf: .55, rr: .5, open: [1.3, 2.62],
    top: [[0, .66], [.08, .8], [.3, .86], [1.3, .88], [2.62, .89], [3.95, .8], [4.12, .72], [4.2, .6]],
    belt: [[0, .64], [.08, .78], [.3, .84], [1.3, .86], [2.62, .87], [3.95, .78], [4.12, .7], [4.2, .58]],
    yb: [[0, .36], [.3, .22], [3.9, .2], [4.2, .32]],
    g: [1.3, 1.3, 2.62, 2.62], panes: [], doors: [1.45, 2.64], handles: [1.62],
    face: 'modern', tail: 'trunk', head: 'wide', taillights: 'wide', bump: 'body' },
  hatch: { name: 'Hatchback', L: 4.15, W: .89, mass: 460, R: .32, tw: .21, wheels: [.72, 3.4], tuck: .28, crown: .035, rf: .5, rr: .35,
    top: [[0, .82], [.06, 1.02], [.22, 1.38], [.48, 1.46], [2.25, 1.48], [2.95, 1.02], [3.95, .9], [4.15, .72]],
    belt: [[0, .8], [.06, .96], [.22, .97], [2.95, .97], [3.95, .87], [4.15, .7]],
    yb: [[0, .4], [.3, .25], [3.8, .24], [4.15, .36]],
    g: [.1, .48, 2.25, 2.92], panes: [[.62, 1.56], [1.63, 2.9]], doors: [1.02, 1.6, 2.96], handles: [1.16, 1.76],
    face: 'modern', tail: 'hatch', head: 'wide', taillights: 'tall', bump: 'body', bBlack: true },
  wagon: { name: 'Station wagon', L: 4.85, W: .9, mass: 520, R: .32, tw: .2, wheels: [1.0, 3.9], tuck: .16, crown: .025, rf: .3, rr: .25,
    top: [[0, .88], [.04, 1.2], [.1, 1.46], [.3, 1.5], [3.0, 1.5], [3.56, 1.06], [4.62, .95], [4.85, .8]],
    belt: [[0, .86], [.04, .96], [.1, .97], [3.56, .975], [4.62, .92], [4.85, .78]],
    yb: [[0, .4], [.3, .28], [4.5, .27], [4.85, .38]],
    g: [.06, .3, 3.0, 3.54], panes: [[.34, 1.26], [1.34, 2.3], [2.38, 3.52]], doors: [1.44, 2.34, 3.6], handles: [1.6, 2.5],
    face: 'old', tail: 'hatch', head: 'square', taillights: 'tall', bump: 'chrome', rails: true },
  woody: { name: 'Wood-panel wagon', L: 5.4, W: .98, mass: 600, R: .33, tw: .21, wheels: [1.05, 4.35], tuck: .18, crown: .025, rf: .35, rr: .3,
    top: [[0, .84], [.04, 1.16], [.1, 1.38], [.3, 1.42], [3.2, 1.42], [3.76, 1.0], [5.12, .92], [5.4, .76]],
    belt: [[0, .82], [.04, .9], [.1, .92], [3.76, .925], [5.12, .89], [5.4, .74]],
    yb: [[0, .36], [.3, .25], [5.0, .25], [5.4, .34]],
    g: [.06, .3, 3.2, 3.74], panes: [[.34, 1.5], [1.58, 2.5], [2.58, 3.72]], doors: [1.56, 2.54, 3.8], handles: [1.72, 2.7],
    face: 'old', tail: 'gate', head: 'round4', taillights: 'tall', bump: 'chrome', wood: true, rails: true, whitewall: true,
    colors: ['#e8dcc0', '#d8c8a0', '#f0e8d8', '#c8d8c0', '#e0d8d0'] }, // light paint, or the wood would come out black
  pickup: { name: 'Pickup', L: 5.45, W: .98, mass: 620, R: .4, tw: .26, wheels: [1.0, 4.35], tuck: .16, crown: .02, rf: .35, rr: .12, bed: [.06, 2.0],
    top: [[0, 1.05], [.06, 1.08], [2.04, 1.08], [2.08, 1.84], [2.2, 1.88], [3.25, 1.88], [3.86, 1.3], [5.2, 1.18], [5.45, .95]],
    belt: [[0, 1.03], [.06, 1.06], [2.04, 1.06], [2.08, 1.12], [3.86, 1.14], [5.2, 1.12], [5.45, .93]],
    yb: [[0, .62], [.3, .5], [5.1, .5], [5.45, .6]],
    g: [2.06, 2.2, 3.25, 3.84], panes: [[2.24, 2.84], [2.92, 3.82]], doors: [2.12, 2.88, 3.9], handles: [2.28, 3.04],
    face: 'truck', tail: 'gate', head: 'square', taillights: 'tall', bump: 'chrome', bBlack: true },
  coupe: { name: 'Fastback', L: 4.7, W: .93, mass: 500, R: .34, tw: .27, wheels: [.85, 3.75], tuck: .3, crown: .03, rf: .4, rr: .35, scoop: true, stripes: true,
    top: [[0, .74], [.06, .9], [.3, .96], [.95, 1.0], [1.95, 1.28], [2.55, 1.3], [3.05, 1.0], [4.5, .9], [4.7, .7]],
    belt: [[0, .72], [.06, .88], [.3, .93], [.95, .97], [3.05, .96], [4.5, .87], [4.7, .68]],
    yb: [[0, .34], [.3, .22], [4.4, .2], [4.7, .32]],
    g: [.98, 1.95, 2.55, 3.02], panes: [[1.6, 2.08], [2.14, 2.98]], doors: [1.95, 3.08], handles: [2.1],
    face: 'old', tail: 'trunk', head: 'round2', taillights: 'wide', bump: 'chrome' },
  compact: { name: 'City car', L: 3.7, W: .85, mass: 400, R: .3, tw: .19, wheels: [.6, 3.05], tuck: .24, crown: .04, rf: .5, rr: .3,
    top: [[0, .86], [.05, 1.1], [.16, 1.48], [.42, 1.55], [2.15, 1.56], [2.86, 1.04], [3.55, .92], [3.7, .74]],
    belt: [[0, .84], [.05, .98], [.16, .99], [2.86, 1.0], [3.55, .9], [3.7, .72]],
    yb: [[0, .38], [.25, .24], [3.4, .23], [3.7, .34]],
    g: [.1, .42, 2.15, 2.84], panes: [[.5, 1.36], [1.43, 2.8]], doors: [.98, 1.4, 2.9], handles: [1.1, 1.56],
    face: 'modern', tail: 'hatch', head: 'wide', taillights: 'tall', bump: 'body', bBlack: true },
  yacht: { name: 'Land yacht', L: 5.6, W: 1.0, mass: 640, R: .34, tw: .22, wheels: [1.1, 4.4], tuck: .2, crown: .02, rf: .25, rr: .25, vinyl: true, whitewall: true,
    top: [[0, .74], [.06, .88], [.4, .96], [1.25, .98], [1.75, 1.36], [3.05, 1.38], [3.65, 1.0], [5.35, .92], [5.6, .74]],
    belt: [[0, .72], [.06, .86], [.4, .94], [1.25, .96], [3.65, .965], [5.35, .9], [5.6, .72]],
    yb: [[0, .38], [.4, .26], [5.2, .26], [5.6, .36]],
    g: [1.27, 1.75, 3.05, 3.62], panes: [[1.55, 2.36], [2.44, 3.6]], doors: [1.66, 2.4, 3.7], handles: [1.82, 2.56],
    face: 'old', tail: 'trunk', head: 'square4', taillights: 'bar', bump: 'chrome' },
};
for (const [id, T] of Object.entries(TYPES)) T.id = id;
export const CAR_TYPES = Object.keys(TYPES);

// what turns up in an ordinary lot, and in a junkyard (older, cheaper cars)
const MIX = { sedan: 16, suv: 14, hatch: 10, minivan: 9, pickup: 9, compact: 8, wagon: 6, coupe: 5, convertible: 5, yacht: 4, woody: 3 };
const JUNK_MIX = { sedan: 10, yacht: 8, wagon: 8, pickup: 8, woody: 5, hatch: 6, coupe: 4, minivan: 4, suv: 3, compact: 3 };
function pickType(mix) { const all = Object.entries(mix), sum = all.reduce((a, [, w]) => a + w, 0); let r = Math.random() * sum; for (const [k, w] of all) if ((r -= w) <= 0) return k; return 'sedan'; }

// ---------- profiles and cross-sections ----------
function P(prof, z) {
  if (z <= prof[0][0]) return prof[0][1];
  for (let i = 1; i < prof.length; i++) if (z <= prof[i][0]) { const [z0, y0] = prof[i - 1], [z1, y1] = prof[i]; return y0 + (y1 - y0) * (z - z0) / Math.max(1e-6, z1 - z0); }
  return prof[prof.length - 1][1];
}
// plan view: the corners are rounded, so the body narrows a little toward each bumper
function planW(T, z) {
  let d = 0; if (z < T.rr) d = 1 - z / T.rr; else if (z > T.L - T.rf) d = (z - (T.L - T.rf)) / T.rf;
  return T.W * (1 - .17 * (1 - Math.sqrt(Math.max(0, 1 - d * d))));
}
// v coordinate of each ring point in the texture (non-uniform: the side and the glass get the most rows)
const VI = [0, .04, .08, .14, .28, .40, .52, .66, .76, .82, .91, 1];
// half a cross-section, bottom centre (0) round to the top centre (11)
function ring(T, z) {
  const yb = P(T.yb, z), belt = P(T.belt, z), top = Math.max(P(T.top, z), belt + .005), w = planW(T, z), h = top - belt;
  const wt = w - .04 - h * T.tuck, rr = Math.min(.09, h * .5 + .025), crown = T.crown * Math.min(1, w / .8), lo = belt - yb;
  const ye = Math.max(belt, top - rr);
  return [[0, yb], [w * .55, yb], [w - .07, yb + .025], [w, yb + Math.min(.1, lo * .25)], [w + .015, yb + lo * .45], [w + .006, yb + lo * .8], [w - .025, belt],
    [(w - .025 + wt) / 2, (belt + ye) / 2], [wt, ye], [wt - rr * .7, top - rr * .12], [wt * .5, top + crown * .75], [0, top + crown]];
}
// which fractional ring index sits at height y on the side of station z (for painting wheel arches)
function idxAtY(T, z, y) {
  const r = ring(T, z);
  if (y <= r[2][1]) return 2;
  for (let i = 3; i <= 8; i++) if (y <= r[i][1]) return i - 1 + (y - r[i - 1][1]) / Math.max(1e-4, r[i][1] - r[i - 1][1]);
  return 8;
}

// ---------- the body ----------
const LOFT = {};
function stations(T) {
  const step = shapeQ.name === 'low' ? .28 : shapeQ.name === 'medium' ? .17 : .11, zs = [];
  for (let z = 0; z < T.L; z += step) zs.push(z);
  for (const p of [T.top, T.belt, T.yb]) for (const [z] of p) zs.push(z);
  for (const z of T.g) zs.push(z);
  zs.push(T.L); zs.sort((a, b) => a - b);
  const out = [zs[0]]; for (const z of zs) if (z - out[out.length - 1] > .025) out.push(z);
  if (T.L - out[out.length - 1] > 1e-3) out[out.length - 1] = T.L; return out;
}
const WM = 1.1, HM = 2.0; // the cap paint area: x in [-WM, WM], y in [0, HM]
const capUV = (x, y, front) => [((front ? 512 : 0) + 256 + x / WM * 256) / 1024, 1 - (512 - y / HM * 256) / 512];
function loftGeo(T) {
  if (LOFT[T.id] && LOFT[T.id].q === shapeQ.name) return LOFT[T.id].geo;
  const zs = stations(T), N = 22, pos = [], uv = [], idx = [];
  for (const z of zs) {
    const r = ring(T, z);
    for (let j = 0; j < N; j++) { const i = j <= 11 ? 11 - j : j - 11, sx = j <= 11 ? -1 : 1; pos.push(sx * r[i][0], r[i][1] - Y0, z - T.L / 2); uv.push(z / T.L, .5 + .5 * VI[i]); }
  }
  for (let s = 0; s < zs.length - 1; s++) for (let j = 0; j < N; j++) {
    const a = s * N + j, b = (s + 1) * N + j, c = (s + 1) * N + (j + 1) % N, d = s * N + (j + 1) % N; idx.push(a, c, b, a, d, c);
  }
  for (const front of [false, true]) { // flat caps front and back, mapped onto their own corner of the texture
    const z = front ? T.L : 0, r = ring(T, z), base = pos.length / 3, cy = (P(T.yb, z) + P(T.belt, z)) / 2;
    pos.push(0, cy - Y0, z - T.L / 2); uv.push(...capUV(0, cy, front));
    for (let j = 0; j < N; j++) { const i = j <= 11 ? 11 - j : j - 11, sx = j <= 11 ? -1 : 1, x = sx * r[i][0], y = r[i][1]; pos.push(x, y - Y0, z - T.L / 2); uv.push(...capUV(x, y, front)); }
    for (let j = 0; j < N; j++) { const p = base + 1 + j, q = base + 1 + (j + 1) % N; if (front) idx.push(base, p, q); else idx.push(base, q, p); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  geo.computeVertexNormals();
  LOFT[T.id] = { q: shapeQ.name, geo }; return geo;
}

// ---------- the paint ----------
const TEX = {};
const PATCH = [1020 / 1024, 1 - 508 / 512]; // a plain painted texel no panel uses: for body-coloured extras
function carTexture(T, broken) {
  const k = T.id + (broken ? ':b' : '');
  return TEX[k] || (TEX[k] = paint(1024, 512, c => paintCar(c, T, broken)));
}
function rr(c, x, y, w, h, r) { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function paintCar(c, T, broken) {
  const L = T.L, X = z => z / L * 1024;
  const R = i => { const a = Math.max(0, Math.min(11, i)), k = Math.floor(a), f = a - k, v = VI[k] + (VI[Math.min(11, k + 1)] - VI[k]) * f; return 256 * (1 - v); };
  // base coat: white (the material colour tints it), a little darker low on the doors, a highlight on the shoulder
  c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, 1024, 512);
  let gr = c.createLinearGradient(0, R(6), 0, R(2.6)); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.6, '#e8e8e8'); gr.addColorStop(1, '#b8b8b8');
  c.fillStyle = gr; c.fillRect(0, R(6), 1024, R(2.6) - R(6));
  c.fillStyle = 'rgba(255,255,255,1)'; c.fillRect(0, R(6) - 3, 1024, 3);
  c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(0, R(4.75), 1024, 2); c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(0, R(4.75) - 2, 1024, 2); // the character line
  gr = c.createLinearGradient(0, R(11), 0, R(8.6)); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#e4e4e4'); c.fillStyle = gr; c.fillRect(0, 0, 1024, R(8.6));
  if (T.cladding) { c.fillStyle = '#2a2a2a'; c.fillRect(0, R(4.1), 1024, R(2.5) - R(4.1)); }
  if (T.wood) { // the wood panels, framed in a lighter "birch" trim, between the bumpers
    const x0 = X(.12), x1 = X(L - .55), y0 = R(5.75), y1 = R(3.55);
    c.fillStyle = '#7a4a26'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    for (let i = 0; i < 160; i++) { c.strokeStyle = `rgba(${40 + Math.random() * 30},${20 + Math.random() * 15},8,${.25 + Math.random() * .3})`; c.lineWidth = 1; const y = y0 + Math.random() * (y1 - y0); c.beginPath(); c.moveTo(x0, y); c.bezierCurveTo(x0 + 300, y + rnd(-3, 3), x1 - 300, y + rnd(-3, 3), x1, y + rnd(-2, 2)); c.stroke(); }
    c.strokeStyle = '#d8c090'; c.lineWidth = 5; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    for (const z of T.doors) { c.beginPath(); c.moveTo(X(z), y0); c.lineTo(X(z), y1); c.stroke(); }
  }
  // underneath
  c.fillStyle = '#242424'; c.fillRect(0, R(2.5), 1024, 256 - R(2.5));
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, R(3.1), 1024, R(2.5) - R(3.1)); // the sill in shadow
  // glass
  const glass = (x0, y0, x1, y1, pane) => {
    const g2 = c.createLinearGradient(0, y0, 0, y1); g2.addColorStop(0, '#34485a'); g2.addColorStop(.45, '#1a2630'); g2.addColorStop(1, '#0c1218');
    rr(c, x0, y0, x1 - x0, y1 - y0, 4); c.fillStyle = g2; c.fill();
    c.save(); c.clip();
    c.fillStyle = 'rgba(200,225,245,.16)'; for (let i = 0; i < 3; i++) { const s = x0 + (x1 - x0) * (.15 + i * .3) + rnd(-10, 10), w = rnd(8, 26); c.beginPath(); c.moveTo(s, y0); c.lineTo(s + w, y0); c.lineTo(s + w - (y1 - y0) * .8, y1); c.lineTo(s - (y1 - y0) * .8, y1); c.fill(); }
    if (pane) { c.fillStyle = 'rgba(0,0,0,.5)'; const hx = x0 + (x1 - x0) * .55; rr(c, hx, y0 + (y1 - y0) * .25, Math.min(40, (x1 - x0) * .25), (y1 - y0) * .9, 10); c.fill(); } // a headrest's shadow
    if (broken) { // crazed safety glass: a web from a few strikes, and a hole punched through
      for (let k = 0; k < 2; k++) {
        const cx = rnd(x0, x1), cy = rnd(y0, y1); c.strokeStyle = 'rgba(235,245,255,.45)'; c.lineWidth = 1;
        for (let a = 0; a < 9; a++) { const an = a / 9 * Math.PI * 2 + rnd(-.3, .3), len = rnd(25, 90); c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(an) * len, cy + Math.sin(an) * len * .6); c.stroke(); }
        for (let r2 = 10; r2 < 60; r2 += rnd(14, 24)) { c.beginPath(); for (let a = 0; a <= 14; a++) { const an = a / 14 * Math.PI * 2, rj = r2 * rnd(.8, 1.2); c[a ? 'lineTo' : 'moveTo'](cx + Math.cos(an) * rj, cy + Math.sin(an) * rj * .6); } c.stroke(); }
        c.fillStyle = 'rgba(4,6,8,.9)'; c.beginPath(); c.ellipse(cx, cy, rnd(5, 14), rnd(3, 8), rnd(0, 3), 0, 7); c.fill();
      }
      c.fillStyle = 'rgba(220,235,245,.1)'; c.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    c.restore();
    rr(c, x0, y0, x1 - x0, y1 - y0, 4); c.strokeStyle = '#0a0a0a'; c.lineWidth = 3; c.stroke(); // the rubber seal
  };
  const [g0, g1, g2, g3] = T.g;
  if (T.vinyl) { c.fillStyle = '#2a2420'; c.fillRect(X(g1 - .12), 0, X(g2) - X(g1 - .12), R(8.2)); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * .06})`; c.fillRect(X(g1) + Math.random() * (X(g2) - X(g1)), Math.random() * R(8.2), 2, 1); } }
  if (T.stripes) { c.fillStyle = '#141414'; for (const y of [R(11), R(10.35)]) c.fillRect(0, y, 1024, R(10.7) - R(11)); }
  if (T.open) { // the open cockpit: carpet, two buckets, a bench, the dash, the wheel
    const x0 = X(T.open[0]), x1 = X(T.open[1]);
    c.fillStyle = '#1e1c1a'; c.fillRect(x0, 0, x1 - x0, R(8.4));
    const seat = pick(['#7a4a2a', '#1a1a1a', '#c8b89a', '#8a1a1a']);
    c.fillStyle = seat; rr(c, X(T.open[1] - .75), R(10.85), X(.5), R(9.2) - R(10.85), 8); c.fill(); rr(c, X(T.open[0] + .05), R(10.9), X(.42), R(8.9) - R(10.9), 8); c.fill();
    c.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 4; i++) c.fillRect(X(T.open[1] - .7) + i * 12, R(10.8), 3, R(9.3) - R(10.8));
    c.fillStyle = '#121212'; c.fillRect(X(T.open[1] - .2), 0, X(.2), R(8.6)); c.fillStyle = '#333'; c.beginPath(); c.arc(X(T.open[1] - .3), R(9.6), 14, 0, 7); c.lineWidth = 4; c.strokeStyle = '#111'; c.stroke();
    c.fillStyle = '#2a2a2a'; c.fillRect(X(T.open[1] - .75), R(11), X(.55), R(10.8) - R(11)); // the console
  } else {
    if (g1 - g0 > .05) glass(X(g0) + 3, 0, X(g1) - 3, R(9.15), false); // rear glass (the top band, both sides meet at the middle)
    if (g3 - g2 > .05) glass(X(g2) + 3, 0, X(g3) - 4, R(9.15), false); // windshield
    if (T.sunroof) glass(X(g1 + (g2 - g1) * .45), 0, X(g1 + (g2 - g1) * .85), R(10.25), false);
    // wipers parked at the bottom of the windshield
    if (g3 - g2 > .05) { c.strokeStyle = '#0c0c0c'; c.lineWidth = 3; for (const y of [R(10.6), R(9.6)]) { c.beginPath(); c.moveTo(X(g3) - 8, y); c.lineTo(X(g3) - 12, y - 30); c.stroke(); } }
    if (T.bBlack) { c.fillStyle = '#141414'; for (let i = 0; i < T.panes.length - 1; i++) c.fillRect(X(T.panes[i][1]), R(8), X(T.panes[i + 1][0]) - X(T.panes[i][1]), R(6) - R(8)); }
    for (const [z0, z1] of T.panes) glass(X(z0), R(7.9), X(z1), R(6.12), true);
    if (T.track) { c.fillStyle = '#151515'; c.fillRect(X(T.track[0]), R(6.9), X(T.track[1]) - X(T.track[0]), 3); }
  }
  // cowl seam ahead of the windshield, hood and trunk shut lines
  c.fillStyle = 'rgba(0,0,0,.45)';
  c.fillRect(X(Math.min(L - .3, g3 + .07)), 0, 2, R(6.2));
  if (T.tail === 'trunk' || T.tail === 'bug') c.fillRect(X(Math.max(.2, g0 - .06)), 0, 2, R(6.2));
  if (T.bed) { const x0 = X(T.bed[0]), x1 = X(T.bed[1]); c.fillStyle = '#1a1a1a'; c.fillRect(x0, 0, x1 - x0, R(8.6)); c.fillStyle = '#262626'; for (let y = 6; y < R(8.6); y += 9) c.fillRect(x0, y, x1 - x0, 3); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x0 - 3, 0, 3, R(6)); }
  if (T.scoop) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(X(g3 + .4), 0, X(.5), R(10.6)); }
  // doors: shut lines, handles, the side mirrors' shadow
  for (const z of T.doors) { c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(X(z) - 1, R(8.1), 2, R(3.2) - R(8.1)); c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(X(z) + 1, R(8.1), 1, R(3.2) - R(8.1)); }
  for (const z of T.handles) { c.fillStyle = '#1a1a1a'; rr(c, X(z) - 9, R(5.85) - 3, 18, 7, 3); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(X(z) - 7, R(5.85) - 3, 14, 1); }
  // side markers: amber up front, red at the back
  c.fillStyle = '#e88a10'; rr(c, X(L - .32), R(5.1), 14, 7, 3); c.fill(); c.fillStyle = '#b8141a'; rr(c, X(.18), R(5.1), 14, 7, 3); c.fill();
  // fuel door on the rear quarter
  c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.5; rr(c, X(T.wheels[0] + .45), R(5.7), 22, 18, 4); c.stroke();
  // wheel arches: a dark well with a lip, shaped to the side so they come out round
  for (const wz of T.wheels) {
    const ra = T.R * 1.17, wy = T.R + .01; c.beginPath(); c.moveTo(X(wz - ra), R(2.5));
    for (let a = 0; a <= 24; a++) { const an = Math.PI - a / 24 * Math.PI, z = wz + Math.cos(an) * ra, y = wy + Math.sin(an) * ra; c.lineTo(X(z), R(idxAtY(T, z, y))); }
    c.lineTo(X(wz + ra), R(2.5)); c.closePath(); c.fillStyle = '#0c0c0c'; c.fill();
    c.strokeStyle = T.cladding ? '#1c1c1c' : 'rgba(0,0,0,.5)'; c.lineWidth = T.cladding ? 10 : 3; c.stroke();
  }
  if (!T.cladding && !T.wood) { c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 300; i++) c.fillRect(Math.random() * 1024, R(3.4) + Math.random() * (R(2.6) - R(3.4)), rnd(1, 4), 1); } // road grime on the sills
  // ----- the caps: front (right) and rear (left) -----
  const C = (x, y, front) => [(front ? 512 : 0) + 256 + x / WM * 256, 512 - y / HM * 256];
  const capRect = (front, x0, y0, x1, y1, r, fill) => { const [a, b] = C(x0, y1, front), [e, f] = C(x1, y0, front); rr(c, a, b, e - a, f - b, r); c.fillStyle = fill; c.fill(); };
  const yF = P(T.yb, L), tF = P(T.top, L), wF = planW(T, L), yR = P(T.yb, 0), tR = P(T.top, 0), wR = planW(T, 0);
  // front
  if (T.face === 'modern') {
    capRect(true, -wF * .42, yF + .14, wF * .42, tF - .02, 10, '#121212');
    c.fillStyle = '#2a2a2a'; for (let y = C(0, tF - .04, true)[1]; y < C(0, yF + .16, true)[1]; y += 5) c.fillRect(C(-wF * .4, 0, true)[0], y, C(wF * .4, 0, true)[0] - C(-wF * .4, 0, true)[0], 2);
    capRect(true, -wF * .62, yF + .02, wF * .62, yF + .1, 8, '#161616');
  } else if (T.face === 'truck') {
    capRect(true, -wF * .58, yF + .2, wF * .58, tF - .01, 6, '#101010');
    c.fillStyle = '#3a3a3a'; for (let i = 0; i < 5; i++) { const y = yF + .24 + i * (tF - yF - .28) / 5; capRect(true, -wF * .55, y, wF * .55, y + .02, 1, '#3a3a3a'); }
    capRect(true, -wF * .7, yF + .02, wF * .7, yF + .14, 6, '#1a1a1a');
  } else if (T.face === 'old') {
    capRect(true, -wF * .74, yF + .17, wF * .74, tF - .03, 3, '#151515');
    for (let i = 0; i <= 14; i++) { const x = -wF * .72 + i * wF * 1.44 / 14; capRect(true, x, yF + .18, x + .018, tF - .04, 1, '#4a4a4a'); }
  } else if (T.face === 'bug') {
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 2; const [a, b] = C(-wF * .4, tF - .02, true), [e, f] = C(wF * .4, yF + .15, true); rr(c, a, b, e - a, f - b, 30); c.stroke();
  }
  // rear
  if (T.tail === 'trunk' || T.tail === 'bug') { c.strokeStyle = 'rgba(0,0,0,.5)'; c.lineWidth = 2; const [a, b] = C(-wR * .7, tR - .01, false), [e, f] = C(wR * .7, yR + .22, false); rr(c, a, b, e - a, f - b, 8); c.stroke(); }
  if (T.tail === 'hatch' || T.tail === 'gate') { c.fillStyle = 'rgba(0,0,0,.5)'; const [a, b] = C(-wR * .75, yR + .22, false), [e] = C(wR * .75, 0, false); c.fillRect(a, b, e - a, 2); for (const s of [-1, 1]) { const [x] = C(s * wR * .75, 0, false); c.fillRect(x, C(0, tR, false)[1], 2, b - C(0, tR, false)[1]); } }
  if (T.tail === 'gate') capRect(false, -.12, tR - .16, .12, tR - .1, 3, '#151515'); // tailgate handle
  capRect(false, -.25, yR + .08, .25, yR + .26, 3, '#2a2a2a'); // the plate recess
  if (T.bump === 'body') { capRect(false, -wR * .8, yR, wR * .8, yR + .07, 4, '#181818'); }
  // the plain patch for extras
  c.fillStyle = '#f4f4f4'; c.fillRect(1008, 500, 16, 12);
}

// ---------- small parts ----------
const BLACK = '#161616', RUBBER = '#141414', LENS = '#f4f0e0', AMBER = '#f08a10', RED = '#c0141c', DGLASS = '#1a2630';
function colorize(geo, hex) {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
}
const keep = (geo, names) => { for (const k of Object.keys(geo.attributes)) if (!names.includes(k)) geo.deleteAttribute(k); geo.morphAttributes = {}; geo.clearGroups(); return geo; };
const place = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz); return geo.translate(x, y, z); };

let DETAIL_MAT = null, GLASS_HINT = null;
const detailMat = () => DETAIL_MAT || (DETAIL_MAT = toon('#ffffff', { vc: true }));

// ---------- the car ----------
// o: { type, junk (rusty, pre-dented, glass already gone sometimes), name }
export function parkedCar(g, x, z, yaw = 0, color, o = {}) {
  const T = TYPES[o.type] || TYPES[pickType(o.mix || (o.junk ? JUNK_MIX : MIX))];
  if (T.colors && (!o.keepColor || !color)) color = pick(T.colors);
  color = color || pick(['#c8ccd0', '#f0f0ee', '#1e1e22', '#5a6068', '#2a3a5a', '#8a1a1a', '#c8b89a', '#2f4a3a']);
  const L = T.L, hz = L / 2, W = T.W;
  const grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = yaw;
  // body, plus body-coloured extras merged in
  const extras = [];
  const paintUV = geo => { keep(geo, ['position', 'normal', 'uv']); const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, PATCH[0], PATCH[1]); return geo; };
  if (T.fenders) for (const wz of T.wheels) for (const s of [-1, 1]) { // the bug's round fenders
    const f = new Ball(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * .62); f.scale(T.R * .42, T.R * 1.05, T.R * 1.6); extras.push(paintUV(place(f, s * (W - .05), T.R - .04 - Y0, wz - hz))); // a dome over the wheel, open underneath
  }
  if (T.scoop) { const sc = new Box(.55, .08, .6, 1, 1, 1, { r: .03 }); extras.push(paintUV(place(sc, 0, P(T.top, T.g[3] + .65) + .03 - Y0, T.g[3] + .65 - hz))); }
  for (const s of [-1, 1]) { // mirrors, painted on most cars (black on trucks and old cars, below)
    if (T.bump === 'chrome' || T.cladding) continue;
    const zm = T.open ? T.open[1] - .12 : T.g[3] - .12, ym = P(T.belt, zm) + .1, m = new Box(.2, .13, .1, 1, 1, 1, { r: .035 });
    extras.push(paintUV(place(m, s * (planW(T, zm) + .1), ym - Y0, zm - hz, 0, -s * .2)));
  }
  let bodyGeo = loftGeo(T).clone();
  if (extras.length) bodyGeo = mergeGeometries([bodyGeo, ...extras], false) || bodyGeo;
  const bodyMat = toon(color, { map: carTexture(T, false), vc: true });
  const body = deformable(new THREE.Mesh(bodyGeo, bodyMat)); grp.add(body);
  // ----- detail: tyres, lamps, trim, seats... one mesh -----
  const D = [], CH = [];
  const xf = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { keep(geo, ['position', 'normal', 'uv']); if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz); return geo.translate(x, y - Y0, z - hz); };
  const part = (geo, hex, ...at) => D.push(colorize(xf(geo, ...at), hex)); // at: x, y (above ground), z (from the rear bumper), rx, ry, rz
  const shiny = (geo, ...at) => CH.push(xf(geo, ...at));
  const bx = (w, h, d, r = Math.min(.04, Math.min(w, h, d) * .3)) => new Box(w, h, d, 1, 1, 1, { r });
  const HALF = Math.PI / 2;
  const wx = W - T.tw / 2 + .02, wheelStyle = T.whitewall ? 'white' : pick(['alloy', 'alloy', 'cap', 'steel']);
  const D0 = D.length, C0 = CH.length;
  for (const wz of T.wheels) for (const s of [-1, 1]) {
    if (o.rolling && (s < 0 || wz !== T.wheels[0])) continue; // one is enough, below
    part(tyreGeometry(T.R, T.tw, 28), RUBBER, s * wx, T.R, wz);
    const ox = s * (wx + T.tw / 2 - .015);
    if (wheelStyle === 'white') { part(new Cyl(T.R * .8, T.R * .8, .012, 24), '#f0ece0', ox + s * .004, T.R, wz, 0, 0, HALF); shiny(new Cyl(T.R * .55, T.R * .55, .02, 20), ox + s * .01, T.R, wz, 0, 0, HALF); }
    else if (wheelStyle === 'steel') { part(new Cyl(T.R * .6, T.R * .6, .02, 18), '#2a2a2a', ox, T.R, wz, 0, 0, HALF); shiny(new Cyl(T.R * .16, T.R * .16, .03, 10), ox + s * .01, T.R, wz, 0, 0, HALF); }
    else {
      shiny(new Cyl(T.R * .62, T.R * .62, .02, 22), ox, T.R, wz, 0, 0, HALF);
      if (wheelStyle === 'alloy') { part(new Cyl(T.R * .5, T.R * .5, .012, 18), '#202020', ox + s * .008, T.R, wz, 0, 0, HALF); for (let k = 0; k < 5; k++) shiny(bx(.012, T.R * .95, .035, 0), ox + s * .016, T.R, wz, k / 5 * Math.PI); }
      shiny(new Cyl(T.R * .14, T.R * .14, .03, 10), ox + s * .02, T.R, wz, 0, 0, HALF);
    }
  }
  if (o.rolling) { // a car that drives: one wheel, drawn four times, so it can turn (levels/highway.js)
    const w = mergeGeometries([...D.splice(D0), ...CH.splice(C0).map(q => colorize(q, '#c9ced3'))].map(q => q.translate(-wx, Y0 - T.R, hz - T.wheels[0])), false);
    const at = T.wheels.flatMap(wz => [-1, 1].map(s => [s * wx, T.R - Y0, wz - hz])), m = new THREE.InstancedMesh(w, detailMat(), 4); m.castShadow = true; m.userData.noBake = true; grp.add(m); grp.userData.wheels = { mesh: m, at, r: T.R, half: hz };
    for (let i = 0; i < 4; i++) m.setMatrixAt(i, new THREE.Matrix4().makeRotationY(at[i][0] < 0 ? Math.PI : 0).setPosition(...at[i])); m.computeBoundingSphere();
  }
  // headlights
  const tF = P(T.top, L - .1), wF = planW(T, L), zF = L - .03, yb = P(T.yb, L);
  for (const s of [-1, 1]) {
    if (T.head === 'wide') { const hx = s * (wF - .26); part(bx(.38, .12, .14), BLACK, hx, tF - .14, zF - .01); part(bx(.32, .08, .1), LENS, hx, tF - .14, zF + .045); part(bx(.1, .05, .06), AMBER, s * (wF - .06), tF - .14, zF + .03); }
    else if (T.head === 'square' || T.head === 'square4') {
      for (const k of T.head === 'square4' ? [0, 1] : [0]) { const hx = s * (wF - .2 - k * .25); part(bx(.22, .16, .06), LENS, hx, tF - .17, zF + .03); shiny(bx(.25, .19, .04), hx, tF - .17, zF + .01); }
      part(bx(.12, .06, .05), AMBER, s * (wF - .12), yb + .19, zF + .03);
    } else if (T.head === 'round2' || T.head === 'round4') {
      for (const k of T.head === 'round4' ? [0, 1] : [0]) { const hx = s * (wF - .2 - k * .24); part(new Cyl(.085, .085, .05, 18), LENS, hx, tF - .17, zF + .03, HALF); shiny(new THREE.TorusGeometry(.09, .014, 6, 18), hx, tF - .17, zF + .05); }
      part(bx(.1, .05, .05), AMBER, s * (wF - .16), yb + .18, zF + .03);
    } else if (T.head === 'fender') { // the bug's lamps sit in the front fenders
      const fz = T.wheels[1] + T.R * 1.05; part(new Cyl(.09, .1, .12, 18), LENS, s * (W - .02), T.R + .32, fz, HALF); shiny(new THREE.TorusGeometry(.095, .014, 6, 18), s * (W - .02), T.R + .32, fz + .06);
    }
  }
  // taillights
  const tR = P(T.top, .1), wR = planW(T, 0), zR = .03, yR = P(T.yb, 0);
  for (const s of [-1, 1]) {
    if (T.taillights === 'wide') { part(bx(.42, .13, .1), RED, s * (wR - .27), tR - .12, zR - .02); part(bx(.1, .06, .1), '#f0f0f0', s * (wR - .52), tR - .12, zR - .025); }
    else if (T.taillights === 'tall') { const top = Math.min(tR - .08, P(T.belt, .1) + .3), h = Math.max(.2, top - yR - .3); part(bx(.12, h, .08), RED, s * (wR - .1), top - h / 2, zR - .02); }
    else if (T.taillights === 'round') { const tl = new Ball(.07, 12, 8); tl.scale(1, 1.4, .7); part(tl, RED, s * (W - .02), T.R + .36, T.wheels[0] - T.R * 1.1); }
    else if (T.taillights === 'bar') { part(bx(wR * .9, .1, .08), RED, s * wR * .47, tR - .14, zR - .02); }
  }
  // bumpers
  if (T.bump === 'chrome') { shiny(bx(wF * 2 + .06, .13, .12, .05), 0, yb + .12, L + .04); shiny(bx(wR * 2 + .06, .13, .12, .05), 0, yR + .12, -.04); }
  else { part(bx(wF * 1.5, .07, .12), BLACK, 0, yb + .05, L - .02); part(bx(wR * 1.6, .06, .1), BLACK, 0, yR + .04, .02); }
  // number plates: a white plate, a dark row of characters
  const cz = T.bump === 'chrome' ? .06 : 0;
  part(bx(.36, .13, .02, .008), '#f2f0e6', 0, yR + .2, -.02 - cz); part(bx(.26, .045, .01, 0), '#24324a', 0, yR + .19, -.032 - cz);
  if (T.face !== 'bug') { part(bx(.36, .13, .02, .008), '#f2f0e6', 0, yb + .17, L + .02 + cz); part(bx(.26, .045, .01, 0), '#24324a', 0, yb + .16, L + .032 + cz); }
  if (T.bump === 'chrome' || T.cladding) for (const s of [-1, 1]) { const zm = T.g[3] - .12; part(bx(.18, .12, .08), BLACK, s * (planW(T, zm) + .09), P(T.belt, zm) + .1, zm, 0, -s * .2); }
  if (T.face === 'truck' || T.face === 'old') shiny(bx(wF * (T.face === 'old' ? 1.5 : 1.15), .03, .03, 0), 0, (yb + tF) / 2 + .04, L + .01); // a chrome bar across the grille
  if (T.rails) for (const s of [-1, 1]) { const z0 = T.g[1] + .1, z1 = T.g[2] - .15, zc = (z0 + z1) / 2, y = P(T.top, zc) + T.crown * .3 + .04; part(bx(.05, .04, z1 - z0), BLACK, s * (W - .1 - (P(T.top, zc) - P(T.belt, zc)) * T.tuck) * .62, y, zc); }
  if (T.open) { // windshield frame and glass, seat backs, the folded top
    const zw = T.open[1], yw = P(T.belt, zw), ww = planW(T, zw) * .9;
    const lean = (geo, h) => { geo.translate(0, h / 2, 0); geo.rotateX(-.95); return geo; };
    part(lean(bx(ww * 2, .42, .02, .01), .42), DGLASS, 0, yw, zw - .02);
    part(lean(bx(ww * 2 + .04, .04, .05, .015), .84), BLACK, 0, yw, zw - .02);
    for (const s of [-1, 1]) part(lean(bx(.04, .44, .05, .015), .44), BLACK, s * ww, yw, zw - .02);
    const seat = pick(['#7a4a2a', '#1a1a1a', '#c8b89a']);
    for (const s of [-1, 1]) { part(bx(.44, .5, .12, .05), seat, s * ww * .48, yw + .15, zw - .95, -.2); part(bx(.24, .16, .1, .05), seat, s * ww * .48, yw + .46, zw - 1.0); }
    part(bx(ww * 1.7, .16, .32, .07), '#151515', 0, P(T.belt, T.open[0]) + .06, T.open[0] + .12); // the folded top
  }
  if (T.bed && Math.random() < .45) shiny(bx(W * 1.85, .32, .45, .03), 0, P(T.belt, 1.8) + .16, T.bed[1] - .3); // a toolbox across the bed
  if (T.id === 'suv' && Math.random() < .4) { part(tyreGeometry(T.R * .95, .24, 24), RUBBER, 0, P(T.belt, 0) - .1, -.14, 0, HALF); part(new Cyl(T.R * .9, T.R * .9, .2, 20), BLACK, 0, P(T.belt, 0) - .1, -.16, HALF); }
  if ((T.rails || T.id === 'hatch') && Math.random() < .3) { const zc = (T.g[1] + T.g[2]) / 2; part(bx(.9, .32, 1.7, .12), pick(['#1a1a1a', '#d8d8d4', '#3a3a3e']), 0, P(T.top, zc) + .26, zc); } // a roof box
  if (T.id === 'coupe' || (T.id === 'hatch' && Math.random() < .3)) { const zs = T.id === 'coupe' ? .1 : T.g[0] + .05; part(bx(planW(T, zs) * 1.7, .04, .2, .02), BLACK, 0, P(T.top, zs) + .06, zs); } // spoiler
  if (T.fenders) for (const s of [-1, 1]) part(bx(.16, .04, T.wheels[1] - T.wheels[0] - T.R * 2.6, .015), BLACK, s * (W - .02), P(T.yb, L / 2) + .02, (T.wheels[0] + T.wheels[1]) / 2); // running boards
  if (!T.open && Math.random() < .5) part(new Cyl(.004, .006, .8, 4), '#202020', -(planW(T, L - .7) - .1), P(T.top, L - .7) + .4, L - .7); // an antenna on the fender
  const det = new THREE.Mesh(mergeGeometries(D, false), detailMat()); det.castShadow = true; det.receiveShadow = true; det.userData.noBake = true; grp.add(det);
  if (CH.length) { const cm = new THREE.Mesh(mergeGeometries(CH, false), chrome()); cm.castShadow = true; cm.userData.noBake = true; grp.add(cm); }
  // ----- physics: the lower body and the cabin -----
  const lowH = (P(T.belt, L / 2) - P(T.yb, L / 2)) / 2, lowY = (P(T.belt, L / 2) + P(T.yb, L / 2)) / 2 - Y0;
  const b = new CANNON.Body({ mass: T.mass, material: g.mats.prop, angularDamping: .3 });
  b.addShape(new CANNON.Box(new CANNON.Vec3(W, lowH, hz)), new CANNON.Vec3(0, lowY, 0));
  if (!T.open) {
    const zc = (T.g[0] + T.g[3]) / 2, cl = (T.g[3] - T.g[0]) / 2 * .9, roof = P(T.top, (T.g[1] + T.g[2]) / 2), belt = P(T.belt, zc), ch = (roof - belt) / 2;
    if (ch > .05) b.addShape(new CANNON.Box(new CANNON.Vec3(W - .08 - ch * T.tuck, ch, cl)), new CANNON.Vec3(0, belt + ch - Y0, zc - hz));
  }
  b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  b.userData = { car: true };
  // the glass goes on the first real hit: shards, the crunch, and every window crazes
  let glass = !o.junk || Math.random() < .5;
  const smash = (at, dir, n) => {
    if (!glass) return; glass = false; bodyMat.map = carTexture(T, true); bodyMat.needsUpdate = true;
    grp.updateMatrixWorld(); glassBurst(g, grp.localToWorld(V(0, P(T.belt, L / 2) + .2 - Y0, 0)), n, 1, dir);
  };
  if (!glass) { bodyMat.map = carTexture(T, true); glass = false; }
  const onHit = (sev, at, dir) => {
    if (sev < .45) return; smash(at, dir, 14 + Math.round(sev * 6));
    for (let i = 0; i < 2 + Math.round(sev); i++) g.fx.chunk(at.clone().add(V(0, .2, 0)), V(dir.x * 3 + rnd(-2, 2), rnd(1.5, 4), dir.z * 3 + rnd(-2, 2)), false);
  };
  // rammed to bits (no fire involved): it doesn't go up, it dies. Glass out, steam from the radiator for a while
  const onDud = br => {
    smash(br.center(), V(0, 1, 0), 10); let n = 0;
    const steam = () => { if (n++ > 40 || br.burning) return; grp.updateMatrixWorld(); const p = grp.localToWorld(V(rnd(-.3, .3), P(T.top, L - .4) - Y0 + .1, hz - .4)); g.fx.emit('steam', p, { vel: V(rnd(-.4, .4), rnd(1, 1.8), rnd(-.4, .4)), size: .5, grow: 2.2, life: 1.6 }); g.after?.(.18, steam); };
    steam();
  };
  const name = o.name || T.name;
  const br = new Breakable(g, { obj: grp, body: b, deform: [body], hp: T.mass < 450 ? 140 : 160, name, points: 200, size: Math.max(2, L * .46), burn: true, explosive: .9,
    fireOff: V(0, .4, hz * .6), fireSize: 1.3, linger: 20, toughness: 1.4, dentScale: 1.25, ram: { keep: .84, shove: .8 }, onHit, onDud });
  if (o.junk) { // been here a while: a few old dents, the odd panel already caved
    grp.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) { const s = Math.random() < .5 ? -1 : 1, p = grp.localToWorld(V(s * W, rnd(-.2, .3), rnd(-hz * .9, hz * .9))), d = V(-s, rnd(-.3, .1), 0).transformDirection(grp.matrixWorld); dentWorld(body, p, d, rnd(.35, .7), rnd(.06, .16), .7); }
    if (Math.random() < .5) { const fz = Math.random() < .5 ? 1 : -1; dentWorld(body, grp.localToWorld(V(rnd(-.4, .4), 0, fz * hz)), V(0, 0, -fz).transformDirection(grp.matrixWorld), .8, .22, .8); }
  }
  br.carType = T.id;
  return br;
}

// ---------- nothing parked inside a ramp ----------
// Levels drop cars on a grid without knowing what else is there. Once the level is built, each car looks down its own
// footprint: anything solid between its sill and its roof (a ramp, a rock, a kerb block, the next car) or ground that
// tilts too much under it means it doesn't fit. It tries a few nearby spots, then gives up and is taken away.
const _from = new CANNON.Vec3(), _to = new CANNON.Vec3();
// how high the highest solid thing under the car's footprint reaches (between its sill and roof); -1 if clear,
// Infinity if the ground itself tilts too much under it
function under(g, br, x, y, z, yaw) {
  const T = TYPES[br.carType], hl = T.L / 2 - .05, hw = T.W - .02, c = Math.cos(yaw), s = Math.sin(yaw), base = y - Y0, top = base + 1.95;
  const own = br.body; let hi = -1;
  const h0 = g.heightAt ? g.heightAt(x, z) : null;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 3; j++) {
    const lz = -hl + i / 6 * hl * 2, lx = -hw + j / 3 * hw * 2, px = x + lx * c + lz * s, pz = z - lx * s + lz * c;
    if (h0 != null && Math.abs(g.heightAt(px, pz) - h0) > .3) return Infinity;
    _from.set(px, top + .6, pz); _to.set(px, base + .14, pz);
    g.W.raycastAll(_from, _to, { collisionFilterMask: ~(2 | 4 | 8 | 16), skipBackfaces: false }, r => { if (r.body !== own && !r.body.userData?.ignoreDamage) hi = Math.max(hi, r.hitPointWorld.y); });
  }
  return hi;
}
// a spot is fine if it's clear, or if what's under it is low and flat enough to park on top of (a drive-in hump):
// returns the height to put the car at, or null
function spot(g, br, x, y, z, yaw) {
  const hi = under(g, br, x, y, z, yaw); if (hi < 0) return y; if (!isFinite(hi)) return null;
  const base = y - Y0; if (hi - base > .6) return null;
  const ny = hi + Y0 + .04; return under(g, br, x, ny, z, yaw) < 0 ? ny : null;
}
export function vetCars(g) {
  const cars = g.breakables.filter(b => b.carType && !b.broken); let moved = 0, dropped = 0;
  for (const b of g.W.bodies) b.aabbNeedsUpdate = true; // levels nudge bodies into place after adding them (onGround)
  for (const br of cars) {
    const b = br.body, x = b.position.x, y = b.position.y, z = b.position.z, yaw = br.obj.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw);
    const y0 = spot(g, br, x, y, z, yaw);
    if (y0 === y) continue;
    if (y0 != null) { b.position.y = y0; b.aabbNeedsUpdate = true; br.obj.position.y = y0; b.wakeUp(); moved++; continue; } // parked up on a hump: let it settle
    let ok = false;
    for (const [dl, dw] of [[.6, 0], [-.6, 0], [1.2, 0], [-1.2, 0], [0, .4], [0, -.4], [.6, .4], [-.6, -.4], [1.8, 0], [-1.8, 0]]) {
      const nx = x + dw * c + dl * s, nz = z - dw * s + dl * c, ny = g.heightAt ? y + g.heightAt(nx, nz) - g.heightAt(x, z) : y;
      const sy = spot(g, br, nx, ny, nz, yaw);
      if (sy != null) { b.position.set(nx, sy, nz); b.aabbNeedsUpdate = true; br.obj.position.set(nx, sy, nz); if (sy !== ny) b.wakeUp(); ok = true; moved++; break; }
    }
    if (ok) continue;
    br.broken = true; br.obj.parent?.remove(br.obj); g.W.removeBody(b); dropped++;
    g.dyn = g.dyn.filter(d => d.body !== b); const k = g.breakables.indexOf(br); if (k >= 0) g.breakables.splice(k, 1);
  }
  g.carVet = { cars: cars.length, moved, dropped };
}
