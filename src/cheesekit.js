// Cheddar's pantry: one painted sheet (toast, crumb, cheese, wax rind, wood, soup, labels) and the shapes cut from it.
// The truck's roof sandwich, the shots and the launchers all wear the same sheet, so they match and share one material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shrinkCanvas } from './lowmem.js';
import { toon } from './kit.js';

const S = 1024;
// where each surface lives on the sheet: x, y, w, h in pixels
const CELL = { toast: [0, 0, 512, 512], wheel: [0, 512, 512, 512], crumb: [512, 0, 256, 256], cheese: [768, 0, 256, 256], rind: [512, 256, 512, 192],
  wood: [512, 448, 256, 192], crust: [768, 448, 256, 192], soup: [512, 640, 256, 256], label: [512, 896, 512, 128], badge: [768, 640, 256, 128], basil: [768, 768, 128, 128], steel: [896, 768, 128, 128] };
function seeded(s) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

function drawSheet(c) {
  const g = c.getContext('2d'), r = seeded(4061);
  const cell = (id, fn) => { const [x, y, w, h] = CELL[id]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore(); };
  const fill = (w, h, ...stops) => { const l = g.createLinearGradient(0, 0, 0, h); stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); g.fillStyle = l; g.fillRect(0, 0, w, h); };
  const specks = (w, h, n, cols, a, b) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.beginPath(); g.ellipse(r() * w, r() * h, a + r() * (b - a), (a + r() * (b - a)) * .7, r() * 3, 0, 7); g.fill(); } };
  // a hole in the cheese: dark back wall, lit floor, a bright lip where the light catches the near edge
  const hole = (x, y, R, sq = .86) => { g.fillStyle = '#b8620c'; g.beginPath(); g.ellipse(x, y, R, R * sq, 0, 0, 7); g.fill(); g.fillStyle = '#e08a18'; g.beginPath(); g.ellipse(x + R * .1, y + R * .2, R * .8, R * .66 * sq, 0, 0, 7); g.fill();
    g.strokeStyle = '#ffe48e'; g.lineWidth = Math.max(1.5, R * .13); g.beginPath(); g.ellipse(x, y, R, R * sq, 0, .25, 2.6); g.stroke(); };
  cell('toast', (w, h) => {
    const c = g.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * .68); c.addColorStop(0, '#f2c273'); c.addColorStop(.5, '#dda04c'); c.addColorStop(.82, '#b87430'); c.addColorStop(1, '#8a4c1c'); g.fillStyle = c; g.fillRect(0, 0, w, h);
    specks(w, h, 900, ['#f9dc9a66', '#a3602a40', '#7d441a3a', '#ffe9b455'], 1.5, 7); specks(w, h, 60, ['#fbe0a04d', '#8f501e33'], 14, 34); // open crumb, browned unevenly
    g.lineCap = 'round'; for (let k = -4; k < 9; k++) for (const [lw, col, o] of [[34, '#8a481a55', 0], [22, '#5a2a0ecc', 0], [12, '#34170af0', 1], [3, '#c98a4a66', -10]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(k * 84 - 60 + o, -20); g.quadraticCurveTo(k * 84 + 46 + o, h / 2, k * 84 + 130 + o, h + 20); g.stroke(); } // grill marks: scorched halo, char, a lit edge
    specks(w, h, 170, ['#ffedb880', '#5a2c1080'], 1, 3.4); // salt and char
  });
  cell('wheel', (w, h) => {
    const c = g.createRadialGradient(w * .42, h * .4, 20, w / 2, h / 2, w * .52); c.addColorStop(0, '#ffd964'); c.addColorStop(.7, '#ffb832'); c.addColorStop(1, '#ee9318'); g.fillStyle = c; g.fillRect(0, 0, w, h);
    specks(w, h, 240, ['#ffe79a4d', '#e08a1838'], 3, 14);
    for (const [a, d, R] of [[.8, .62, 38], [1.5, .33, 26], [1.95, .78, 22], [2.5, .55, 44], [3.2, .8, 18], [3.45, .3, 20], [3.9, .62, 34], [4.6, .4, 28], [4.9, .8, 24], [5.45, .58, 36], [1.15, .84, 12], [2.9, .32, 10], [4.25, .82, 11], [5.1, .2, 12]]) hole(w / 2 + Math.sin(a) * d * w / 2, h / 2 + Math.cos(a) * d * h / 2, R, .94);
  });
  cell('crumb', (w, h) => { g.fillStyle = '#f6dfae'; g.fillRect(0, 0, w, h); specks(w, h, 420, ['#fff3d2aa', '#dcb878aa', '#c99c5a77'], 2, 7); specks(w, h, 90, ['#b98544aa'], 2, 5); });
  cell('cheese', (w, h) => { fill(w, h, '#ffd55c', '#ffbd38', '#f5a01f'); specks(w, h, 60, ['#ffe9a03a', '#e68a1430'], 8, 26); g.fillStyle = '#fff3c04d'; g.fillRect(0, h * .1, w, h * .05); });
  cell('rind', (w, h) => { // the wax round the wheel, with a paper band
    fill(w, h, '#8e1d12', '#cf3420', '#e04a2e', '#c22c1a', '#84180f'); specks(w, h, 160, ['#ff8a6640', '#6a100a40'], 2, 9);
    g.fillStyle = '#fff1cf'; g.fillRect(0, h * .3, w, h * .4); g.fillStyle = '#f0a42a'; g.fillRect(0, h * .3, w, 7); g.fillRect(0, h * .7 - 7, w, 7);
    g.font = '900 46px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#b32616'; g.fillText('EXTRA SHARP', w / 2, h * .51);
  });
  cell('wood', (w, h) => { fill(w, h, '#b97a42', '#a56a36'); for (let i = 0; i < 46; i++) { g.strokeStyle = i % 3 ? '#7a481f55' : '#dba56a55'; g.lineWidth = 1 + r() * 3; const y = r() * h; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + r() * 14 - 7, w * .7, y + r() * 14 - 7, w, y); g.stroke(); } });
  cell('crust', (w, h) => { fill(w, h, '#9c5a26', '#b87034', '#8a4a1c'); specks(w, h, 260, ['#d6964c55', '#5e2e1055'], 2, 9); });
  cell('soup', (w, h) => { const c = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .5); c.addColorStop(0, '#f8803a'); c.addColorStop(.75, '#e2561f'); c.addColorStop(1, '#b03412'); g.fillStyle = c; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff0d2d9'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); for (let k = 0; k < 74; k++) { const a = k * .16, d = 8 + k * 1.05; g.lineTo(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d); } g.stroke(); specks(w, h, 60, ['#ffb060a0', '#8a2408a0', '#3f7a2cc0'], 1.5, 4); });
  cell('label', (w, h) => { fill(w, h, '#fff8e6', '#f3e4c2'); g.fillStyle = '#cf2f1c'; g.fillRect(0, 0, w, h * .16); g.fillRect(0, h * .84, w, h * .16); g.font = '900 54px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SOUP', w * .25, h * .53); g.fillText('SOUP', w * .75, h * .53); g.beginPath(); g.arc(w * .5, h * .5, 24, 0, 7); g.arc(0, h * .5, 24, 0, 7); g.arc(w, h * .5, 24, 0, 7); g.fill(); });
  cell('badge', (w, h) => { fill(w, h, '#d8321e', '#a81e10'); g.strokeStyle = '#ffe0a0'; g.lineWidth = 6; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = '#ffe9b8'; g.font = '900 34px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PANINI', w / 2, h * .36); g.font = '400 27px "Permanent Marker", cursive'; g.fillText('no peeking', w / 2, h * .7); });
  cell('basil', (w, h) => { fill(w, h, '#4c9a38', '#2f6e24'); g.strokeStyle = '#a4d678'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); });
  cell('steel', (w, h) => { fill(w, h, '#f4f7fa', '#aab4be', '#7b8691', '#dbe2e8', '#8a949e'); });
}
let sheet = null, mat = null;
export function pantryMat() {
  if (mat) return mat;
  const c = document.createElement('canvas'); c.width = c.height = S; drawSheet(c); sheet = new THREE.CanvasTexture(shrinkCanvas(c)); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8;
  if (document.fonts?.load) Promise.all([document.fonts.load('900 40px Bungee'), document.fonts.load('400 30px "Permanent Marker"')]).then(() => { const d = document.createElement('canvas'); d.width = d.height = S; drawSheet(d); sheet.image = shrinkCanvas(d); sheet.needsUpdate = true; }).catch(() => {});
  return (mat = toon('#ffffff', { map: sheet }));
}

// ---------- cutting shapes out of the sheet ----------
// Lay a surface on a geometry. pick(normal, centre) names the cell for each triangle; at(p, n, c) gives u, v in 0..1.
const flat = g => { const o = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(o.attributes)) if (!['position', 'normal', 'uv'].includes(k)) o.deleteAttribute(k); o.clearGroups(); o.morphAttributes = {}; return o; };
function skin(geo, pick, at) {
  const g = flat(geo), p = g.attributes.position, uv = new Float32Array(p.count * 2), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], n = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, i + k); n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])).normalize(); c.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
    const id = typeof pick === 'string' ? pick : pick(n, c), [x, y, w, h] = CELL[id];
    for (let k = 0; k < 3; k++) { const [a, b] = at(v[k], n, c, id); uv[(i + k) * 2] = (x + 4 + Math.min(1, Math.max(0, a)) * (w - 8)) / S; uv[(i + k) * 2 + 1] = 1 - (y + 4 + (1 - Math.min(1, Math.max(0, b))) * (h - 8)) / S; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
export const slab = (geo, id, sx = 1, sy = 1) => { geo.computeBoundingBox(); const b = geo.boundingBox, d = b.getSize(new THREE.Vector3()); // any solid, each side showing the cell once
  return skin(geo, id, (p, n) => { const x = (p.x - b.min.x) / (d.x || 1), y = (p.y - b.min.y) / (d.y || 1), z = (p.z - b.min.z) / (d.z || 1), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z); return ay > ax && ay > az ? [z * sx, x * sy] : ax > az ? [z * sx, y * sy] : [x * sx, y * sy]; }); };
export const merge = list => mergeGeometries(list.map(flat));
const place = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return g.translate(x, y, z); };

// A run of melted cheese: thin at the top, a fat bead at the bottom
export function drip(l, r = .035) { const pts = [[r * 1.5, .02], [r * 1.05, -l * .12], [r * .78, -l * .38], [r * .74, -l * .62], [r * .92, -l * .8], [r * .86, -l * .93], [r * .5, -l], [0, -l * 1.02]].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  return slab(new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(8).map(q => new THREE.Vector2(Math.max(0, q.x), q.y)), 7), 'cheese'); }
// A whole slice standing up: square shoulders, muffin top
export function sliceGeo(w, h, d) {
  const s = new THREE.Shape(); s.moveTo(-w * .42, 0); s.quadraticCurveTo(-w * .46, 0, -w * .46, h * .06); s.lineTo(-w * .45, h * .52); s.bezierCurveTo(-w * .64, h * .62, -w * .56, h, -w * .28, h); s.quadraticCurveTo(0, h * 1.04, w * .28, h); s.bezierCurveTo(w * .56, h, w * .64, h * .62, w * .45, h * .52); s.lineTo(w * .46, h * .06); s.quadraticCurveTo(w * .46, 0, w * .42, 0); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3, curveSegments: 9 }).translate(0, 0, -d / 2);
  return skin(g, n => Math.abs(n.z) > .75 ? 'toast' : 'crust', (p, n, c, id) => id === 'toast' ? [p.x / w + .5, p.y / h] : [p.y / h, p.z / d + .5]);
}
// Half a grilled cheese, lying down: the cut edge runs along x at z = 0, the corner points to +z. 1 m along the cut.
// Toast above and below, crumb showing where the knife went, cheddar oozing past the crust all the way round.
// down = which way the cheese runs: '-y' (lying flat, in flight) or '-x' (stood on end, on the roof)
// fine = false: the small ones on the counter
export function halfGeo(down = '-y', fine = true) {
  const tri = k => { const s = new THREE.Shape(), a = .5 * k, D = .56 * k; s.moveTo(-a + .03, 0); s.lineTo(a - .03, 0); s.quadraticCurveTo(a + .02, .01, a - .03, .07); s.lineTo(.11, D - .06); s.quadraticCurveTo(0, D + .035, -.11, D - .06); s.lineTo(-a + .03, .07); s.quadraticCurveTo(-a - .02, .01, -a + .03, 0); return s; };
  const layer = (k, t, y, bev) => new THREE.ExtrudeGeometry(tri(k), { depth: t, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: fine ? 2 : 1, curveSegments: fine ? 5 : 2 }).rotateX(Math.PI / 2).translate(0, y + t, 0); // shape y -> +z
  const L = []; for (const y of [-.155, .075]) L.push(skin(layer(1, .07, y, .03), n => Math.abs(n.y) > .75 ? 'toast' : n.z < -.6 ? 'crumb' : 'crust', (p, n, c, id) => id === 'toast' ? [p.x + .5, p.z * 1.3 + .12] : [p.x + .5, (p.y - y) / .13 + .3]));
  const ch = layer(1.045, .05, -.03, .035), q = ch.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i); q.setY(i, q.getY(i) + .012 * Math.sin(x * 23) * Math.cos(z * 19)); } ch.computeVertexNormals(); L.push(slab(ch, 'cheese'));
  const runs = down === '-y' && fine ? [[-.38, .17, .15, .034], [-.2, .37, .22, .042], [.06, .57, .13, .034], [.24, .33, .27, .045], [.4, .15, .12, .03], [-.3, -.035, .2, .04], [-.02, -.04, .28, .05], [.27, -.035, .16, .036]] : [];
  for (const [x, z, l, r] of runs) L.push(place(drip(l, r), x, -.02, z));
  if (down === '-x') for (const [x, z, l, r] of [[-.36, .2, .18, .04], [-.22, .37, .3, .05], [-.05, .55, .24, .045], [.08, .5, .15, .035], [-.44, .06, .12, .036]]) L.push(place(drip(l, r), x, 0, z, 0, 0, -Math.PI / 2));
  return merge(L);
}
// The pull between two halves, one metre along x: a fat rope, thin in the middle, with loose strands sagging beside it
export function pullRope() {
  const L = [], strand = (r0, r1, sag, side, n) => { const g = new THREE.CylinderGeometry(1, 1, 1, n, 12, true).rotateZ(Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), e = Math.min(1, Math.abs(x) * 2), k = r1 + (r0 - r1) * e ** 2.4, m = 1 - e * e; p.setY(i, p.getY(i) * k - sag * m); p.setZ(i, p.getZ(i) * k + side * m); } g.computeVertexNormals(); L.push(slab(g, 'cheese')); };
  strand(1, .34, .1, 0, 10); strand(.55, .11, 1.1, .5, 7); strand(.5, .09, .5, -.9, 7); strand(.4, .07, 1.9, -.2, 6); return merge(L);
}
// The whole wheel, axle along x, one wedge short: wax and a paper band round the rim, bare cheddar on the faces
export function wheelGeometry(R, W) {
  const gap = .75, b = .11, prof = [[0, -W / 2], [R - b, -W / 2], [R - b * .3, -W / 2 + b * .3], [R, -W / 2 + b], [R, 0], [R, W / 2 - b], [R - b * .3, W / 2 - b * .3], [R - b, W / 2], [0, W / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const full = Math.PI * 2 - gap, REP = 4, ang = p => { let a = Math.atan2(p.x, p.z); if (a < 0) a += Math.PI * 2; return (a - gap / 2) / full; };
  const L = [skin(new THREE.LatheGeometry(prof, 64, gap / 2, full), n => Math.abs(n.y) > .85 ? 'wheel' : 'rind', (p, n, c, id) => id === 'wheel' ? [p.x / R / 2 + .5, p.z / R / 2 + .5] : [Math.min(1, Math.max(0, ang(p))) * REP - Math.min(REP - 1, Math.floor(ang(c) * REP)), p.y / W + .5])];
  for (const s of [-1, 1]) { const f = new THREE.PlaneGeometry(R - .02, W * .985).rotateY(-Math.PI / 2 * s).translate(0, 0, R / 2); L.push(skin(f, 'wheel', p => [.2 + p.z / R * .6, .3 + (p.y / W + .5) * .4]).rotateY(s * gap / 2)); // the two cut faces
    for (const [z, y, k] of [[.45, .1, .13], [.85, -.2, .17], [1.12, .2, .09]]) L.push(slab(new THREE.SphereGeometry(k, 14, 10).scale(.12, 1, 1), 'crust').translate(0, y * W, z * R / 1.45).rotateY(s * gap / 2)); }
  for (const s of [1, -1]) for (const [a, d, l] of [[1.1, .98, .3], [2.7, .98, .36], [4.4, .98, .26]]) L.push(place(drip(l, .06), Math.sin(a) * R * d * .98, s * W * .5, Math.cos(a) * R * d * .98, 0, 0, s > 0 ? 0 : Math.PI)); // and it's warm
  return merge(L).rotateZ(Math.PI / 2);
}
// A pail of tomato soup: rolled rim, paper label, wire handle, brimming, with croutons and a leaf of basil
export function pailGeometry() {
  const P = (...a) => a.map(([x, y]) => new THREE.Vector2(x, y)), R = y => .27 + (y + .25) * .15;
  const L = [slab(new THREE.LatheGeometry(P([0, -.25], [.25, -.25], [.28, -.23], [R(-.15), -.15]), 24), 'steel'), skin(new THREE.CylinderGeometry(R(.13) + .004, R(-.15) + .004, .28, 24, 1, true).translate(0, -.01, 0), 'label', (p, n, c) => { let a = Math.atan2(p.x, p.z) / Math.PI / 2 + .5; if (a > .99 && Math.atan2(c.x, c.z) < 0) a = 0; return [a, (p.y + .15) / .28]; }),
    slab(new THREE.LatheGeometry(P([R(.13), .13], [.345, .22], [.375, .235], [.375, .26], [.335, .265], [.32, .2]), 24), 'steel')];
  L.push(skin(new THREE.SphereGeometry(.34, 22, 8, 0, Math.PI * 2, 0, 1.25).scale(1, .3, 1).translate(0, .17, 0), 'soup', p => [p.x / .68 + .5, p.z / .68 + .5]));
  for (const [a, d, t] of [[.4, .17, .3], [2.3, .2, -.4], [4.1, .15, .5], [5.4, .22, .1]]) L.push(slab(new THREE.BoxGeometry(.09, .08, .09), 'toast', .3, .3).rotateY(a).rotateX(t).translate(Math.cos(a) * d, .275, Math.sin(a) * d));
  L.push(slab(new THREE.SphereGeometry(.09, 10, 6).scale(1.3, .18, .6), 'basil').rotateZ(.15).translate(.02, .295, .02));
  const h = new THREE.TorusGeometry(.36, .014, 6, 22, Math.PI).rotateZ(0).scale(1, 1.05, 1).rotateX(.45).translate(0, .22, 0); L.push(slab(h, 'steel'), slab(new THREE.CylinderGeometry(.028, .028, .16, 10).rotateZ(Math.PI / 2), 'wood').translate(0, .22 + .378 * Math.cos(.45), .378 * Math.sin(.45)));
  for (const [a, l] of [[.9, .16], [2.6, .1], [4.4, .2]]) L.push(skin(drip(l, .035), 'soup', () => [.5, .06]).translate(Math.cos(a) * .375, .25, Math.sin(a) * .375)); // slopped over the side
  return merge(L);
}
// Two straps of cheese for a truck that's been wrapped: over the roof and down both sides, beading at the ends
export function strapGeometry(hw = 1.17) {
  const L = []; for (const [z, z2, l, r] of [[-.55, .1, .8, .075], [.5, -.15, 1.0, .06], [.15, .65, .6, .05]]) {
    const c = new THREE.CatmullRomCurve3([[-hw - .05, -l, z - .1], [-hw - .03, -l * .4, z], [-hw + .06, .02, z], [-.4, .07, z * .7 + z2 * .3], [.4, .07, z2 * .7 + z * .3], [hw - .06, .02, z2], [hw + .03, -l * .5, z2], [hw + .05, -l * .8, z2 + .1]].map(a => new THREE.Vector3(...a)), false, 'centripetal');
    const g = new THREE.TubeGeometry(c, 44, r, 6); const p = g.attributes.position, ctr = c.getSpacedPoints(44); for (let i = 0; i < p.count; i++) { const q = ctr[Math.min(44, Math.floor(i / 7))], k = 1 + .35 * Math.sin(i / 7 * .9 + z * 9); p.setXYZ(i, q.x + (p.getX(i) - q.x) * k, q.y + (p.getY(i) - q.y) * k, q.z + (p.getZ(i) - q.z) * k); } g.computeVertexNormals(); L.push(slab(g, 'cheese'));
    for (const e of [ctr[0], ctr[44]]) L.push(slab(new THREE.SphereGeometry(r * 1.6, 10, 8).scale(1, 1.4, 1), 'cheese').translate(e.x, e.y, e.z));
    L.push(place(drip(.3, .05), hw - .02, .0, z2 + .22), place(drip(.38, .045), -hw + .02, 0, z - .24)); }
  return merge(L);
}
