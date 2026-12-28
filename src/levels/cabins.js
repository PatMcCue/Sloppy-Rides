// The log cabins at Tall Tale Lodge, built from Pat's photos of the real ones (2026-12-28): round, red-brown stained logs
// that cross at the corners with their sawn ends sticking out, red standing-seam metal roofs edged in dark green, green
// window frames, a stepped brick chimney up the gable end. Two kinds of front:
//   'open'     the gable faces you over a low porch roof on log posts, peeled-pole rails, the name on a board under the eave
//   'screened' the roof runs on down over a porch closed in with insect screen in green frames
// Everything is one painted sheet (SHEET) and one material, coloured per vertex, so a cabin is one draw however many logs
// it has. The porch is the exception: trucks knock it off in halves.
import * as THREE from 'three';
import { toon, paint } from '../kit.js';
import { snapOff } from '../props.js';
import { words } from './lkit.js';

const R = (a, b) => a + Math.random() * (b - a), V = (x, y, z) => new THREE.Vector3(x, y, z);
export const GREEN = '#24503f', ROOF = '#96402e', LOGS = ['#a4683e', '#94593a', '#ae7046'];

// ---------- the sheet ----------
const W = 1024, H = 512, CELL = { seam: [0, 0, 256, 256], brick: [256, 0, 256, 256], stone: [512, 0, 256, 256], boards: [768, 0, 256, 256], window: [0, 256, 256, 256], door: [256, 256, 128, 256], log: [384, 256, 512, 128], cap: [896, 256, 128, 128], plain: [384, 384, 128, 128] };
let sheet = null, screenMat = null;
export const cabinMat = () => sheet || (sheet = toon('#fff', { vc: true, map: paint(W, H, c => {
  const cell = (n, fn) => { const [x, y, w, h] = CELL[n]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); fn(w, h); c.restore(); };
  cell('plain', (w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); });
  cell('seam', (w, h) => { // sheet metal: a raised seam every 32 px, faint streaks down the slope, a few sun-bleached pans
    for (let k = 0; k < 8; k++) { const x = k * 32, v = R(214, 246); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 32, h); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '40,16,10'},${R(.03, .1)})`; c.fillRect(x + R(4, 30), R(-60, h), R(1, 5), R(60, 220)); }
      c.fillStyle = 'rgba(30,6,4,.5)'; c.fillRect(x + 4, 0, 4, h); c.fillStyle = '#fff'; c.fillRect(x, 0, 4, h); } });
  cell('brick', (w, h) => { c.fillStyle = '#b8aea0'; c.fillRect(0, 0, w, h); for (let j = 0; j < 16; j++) for (let i = -1; i < 6; i++) { const v = R(.78, 1.08), x = i * 42.67 + (j % 2) * 21.3, y = j * 16; c.fillStyle = `rgb(${168 * v},${74 * v},${50 * v})`; c.fillRect(x + 1.5, y + 1.5, 39.5, 13); c.fillStyle = 'rgba(255,220,190,.16)'; c.fillRect(x + 1.5, y + 1.5, 39.5, 2.5); if (Math.random() < .12) { c.fillStyle = 'rgba(30,14,10,.4)'; c.fillRect(x + 1.5, y + 1.5, 39.5, 13); } } });
  cell('stone', (w, h) => { c.fillStyle = '#5c564c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 420; i++) { const x = R(0, w), y = R(0, h), q = R(7, 17), v = R(130, 210); c.fillStyle = 'rgba(20,16,12,.6)'; c.beginPath(); c.ellipse(x + 2, y + 3, q, q * .7, 0, 0, 7); c.fill(); c.fillStyle = `rgb(${v},${v * .96},${v * .9})`; c.beginPath(); c.ellipse(x, y, q, q * .68, 0, 0, 7); c.fill(); } });
  cell('boards', (w, h) => { for (let k = 0; k < 8; k++) { const v = R(190, 236); c.fillStyle = `rgb(${v},${v * .97},${v * .93})`; c.fillRect(0, k * 32, w, 32); for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(50,30,16,${R(.05, .16)})`; c.fillRect(R(-40, w), k * 32 + R(2, 28), R(40, 180), 1.4); } c.fillStyle = 'rgba(16,8,4,.7)'; c.fillRect(0, k * 32 + 29, w, 3); } });
  cell('log', (w, h) => { // along = the grain; checks (long drying cracks), knots
    c.fillStyle = '#e6e0d8'; c.fillRect(0, 0, w, h); for (let i = 0; i < 520; i++) { c.fillStyle = `rgba(${Math.random() < .4 ? '255,246,226' : '64,26,10'},${R(.05, .2)})`; c.fillRect(R(-80, w), R(0, h), R(40, 260), R(.8, 2.4)); }
    for (let i = 0; i < 6; i++) { const x = R(20, w - 220), y = R(10, h - 10), l = R(90, 200); c.strokeStyle = 'rgba(38,14,6,.7)'; c.lineWidth = R(1.4, 3); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y + R(-6, 6), x + l, y + R(-3, 3)); c.stroke(); }
    for (let i = 0; i < 9; i++) { const x = R(10, w - 10), y = R(8, h - 8); c.fillStyle = 'rgba(56,20,8,.65)'; c.beginPath(); c.ellipse(x, y, R(5, 9), R(3, 5), 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(80,34,14,.4)'; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 14, 8, 0, 0, 7); c.stroke(); } });
  cell('cap', (w, h) => { c.fillStyle = '#e8cfa8'; c.fillRect(0, 0, w, h); for (let q = 60; q > 3; q -= R(4, 8)) { c.strokeStyle = `rgba(90,48,22,${R(.3, .6)})`; c.lineWidth = R(1.4, 3); c.beginPath(); c.ellipse(64, 64, q, q * .96, 0, 0, 7); c.stroke(); } c.strokeStyle = 'rgba(40,18,8,.8)'; c.lineWidth = 3; for (const a of [.4, 2.3, 4.4]) { c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52); c.stroke(); } });
  cell('window', (w, h) => { // two sashes: a lamp on inside, a curtain pulled back, the pines in the top of the glass
    c.fillStyle = '#24503f'; c.fillRect(0, 0, w, h); const a = 18; let gr = c.createLinearGradient(0, a, 0, h); gr.addColorStop(0, '#5c7478'); gr.addColorStop(.4, '#8a7048'); gr.addColorStop(1, '#e0a04c'); c.fillStyle = gr; c.fillRect(a, a, w - a * 2, h - a * 2);
    c.fillStyle = 'rgba(20,44,36,.6)'; for (let x = a; x < w - a; x += 22) { const q = R(40, 86); c.beginPath(); c.moveTo(x - 4, a); c.lineTo(x + 26, a); c.lineTo(x + 11, a + q); c.fill(); }
    for (const s of [0, 1]) { c.fillStyle = '#b8382c'; c.beginPath(); const x = s ? w - a : a, d = s ? -1 : 1; c.moveTo(x, a); c.lineTo(x + d * 62, a); c.quadraticCurveTo(x + d * 50, h * .6, x + d * 20, h - a); c.lineTo(x, h - a); c.fill(); c.fillStyle = 'rgba(255,244,226,.4)'; for (let y = a + 10; y < h - a; y += 24) c.fillRect(s ? x - 44 * (1 - y / h * .5) : x, y, 44 * (1 - y / h * .5), 7); }
    c.fillStyle = '#24503f'; c.fillRect(a, h / 2 - 6, w - a * 2, 12); c.fillStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.moveTo(a, h * .46); c.lineTo(w * .42, a); c.lineTo(w * .3, a); c.lineTo(a, h * .3); c.fill(); });
  cell('door', (w, h) => { c.fillStyle = '#7e4426'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 25.6) { c.fillStyle = 'rgba(24,8,2,.65)'; c.fillRect(x, 0, 3, h); for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(30,12,4,.2)'; c.fillRect(x + R(5, 22), R(0, h), 1.5, R(30, 120)); } } c.fillStyle = '#1e1c1a'; for (const y of [38, 200]) c.fillRect(0, y, 74, 9); c.beginPath(); c.arc(106, 136, 7, 0, 7); c.fill(); });
}) }));

// ---------- a builder that writes straight into one geometry ----------
export class Build {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; this.m = null; }
  col(c) { this.k = (Build.C || (Build.C = {}))[c] || (Build.C[c] = new THREE.Color(c)); return this; }
  vert(q, n, u, v, l = 1) { if (this.m) { q = q.clone().applyMatrix4(this.m); n = n.clone().transformDirection(this.m); } this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); this.t.push(u, v); this.c.push(this.k.r * l, this.k.g * l, this.k.b * l); return this.p.length / 3 - 1; }
  uv(cell, u, v) { const [x, y, w, h] = CELL[cell], e = 2.5; return [(x + e + u * (w - e * 2)) / W, 1 - (y + h - e - v * (h - e * 2)) / H]; }
  // a flat panel from corner o along U and up Vv (outside = U x Vv), the cell repeating every su x sv metres (none = once)
  panel(o, U, Vv, cell = 'plain', su = 0, sv = 0, l = 1) {
    const n = U.clone().cross(Vv).normalize(), lu = U.length(), lv = Vv.length(), nu = su ? Math.max(1, Math.ceil(lu / su - .01)) : 1, nv = sv ? Math.max(1, Math.ceil(lv / sv - .01)) : 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a0 = su ? i * su / lu : 0, a1 = su ? Math.min(1, (i + 1) * su / lu) : 1, b0 = sv ? j * sv / lv : 0, b1 = sv ? Math.min(1, (j + 1) * sv / lv) : 1, eu = su ? (a1 - a0) * lu / su : 1, ev = sv ? (b1 - b0) * lv / sv : 1;
      const at = (a, b, u, v) => this.vert(o.clone().addScaledVector(U, a).addScaledVector(Vv, b), n, ...this.uv(cell, u, v), l), k = at(a0, b0, 0, 0); at(a1, b0, eu, 0); at(a1, b1, eu, ev); at(a0, b1, 0, ev); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
    } return this;
  }
  tri(a, b, c, l = 1) { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), uv = this.uv('plain', .5, .5), k = this.vert(a, n, ...uv, l); this.vert(b, n, ...uv, l); this.vert(c, n, ...uv, l); this.i.push(k, k + 1, k + 2); return this; }
  box(x, y, z, w, h, d, cell, su, sv) { // middle of its foot at (x, y, z)
    const X = V(w, 0, 0), Y = V(0, h, 0), Z = V(0, 0, d), x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h, f = (o, U, Vv) => this.panel(o, U, Vv, cell, su, sv);
    f(V(x0, y, z1), X, Y); f(V(x1, y, z0), X.clone().negate(), Y); f(V(x1, y, z1), Z.clone().negate(), Y); f(V(x0, y, z0), Z, Y); return this.panel(V(x0, y1, z1), X, Z.clone().negate(), cell, su, sv);
  }
  beam(a, b, w, h) { // a plain board from a to b, w thick, h deep, on edge
    const d = b.clone().sub(a), s = d.clone().cross(V(0, 1, 0)); if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize(); const u = s.clone().cross(d).normalize().multiplyScalar(h), S = s.multiplyScalar(w), nS = S.clone().negate(), nd = d.clone().negate();
    const o = a.clone().addScaledVector(S, -.5).addScaledVector(u, -.5), q = (x, y, z) => o.clone().addScaledVector(d, x).addScaledVector(u, y).addScaledVector(S, z);
    this.panel(q(0, 0, 1), d, u); this.panel(q(1, 0, 0), nd, u); this.panel(q(0, 1, 1), d, nS); this.panel(q(0, 0, 0), d, S); this.panel(q(0, 0, 0), S, u); return this.panel(q(1, 0, 1), nS, u);
  }
  log(a, b, r, { seg = 6, cap = true, r1 = r, out = null } = {}) { // a round log from a to b; out = only the side that faces that way
    const d = b.clone().sub(a), D = d.clone().normalize(), s = Math.abs(D.y) > .9 ? V(1, 0, 0) : D.clone().cross(V(0, 1, 0)).normalize(), u = s.clone().cross(D), l = R(.86, 1.1), v0 = Math.random() * .4, base = this.p.length / 3;
    for (let k = 0; k <= seg; k++) { const A = k / seg * Math.PI * 2, n = s.clone().multiplyScalar(Math.cos(A)).addScaledVector(u, Math.sin(A)), v = v0 + Math.abs(k / seg * 2 - 1) * .6; this.vert(a.clone().addScaledVector(n, r), n, ...this.uv('log', 0, v), l); this.vert(b.clone().addScaledVector(n, r1), n, ...this.uv('log', Math.min(1, d.length() / 5), v), l); }
    for (let k = 0; k < seg; k++) { const j = base + k * 2, A = (k + .5) / seg * Math.PI * 2; if (out && Math.cos(A) * s.dot(out) + Math.sin(A) * u.dot(out) < -.1) continue; this.i.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    if (cap) for (const [at, n, rr] of [[a, D.clone().negate(), r], [b, D, r1]]) { const c0 = this.vert(at, n, ...this.uv('cap', .5, .5), 1.25); for (let k = 0; k <= seg; k++) { const A = k / seg * Math.PI * 2; this.vert(at.clone().addScaledVector(s, Math.cos(A) * rr).addScaledVector(u, Math.sin(A) * rr), n, ...this.uv('cap', .5 + Math.cos(A) * .46, .5 + Math.sin(A) * .46), 1.25); } for (let k = 0; k < seg; k++) n === D ? this.i.push(c0, c0 + k + 2, c0 + k + 1) : this.i.push(c0, c0 + k + 1, c0 + k + 2); }
    return this;
  }
  // a sheet of roof: lower corner o (left as you face the slope), U along the eave, S up the slope. Red metal on top, boards under
  roof(o, U, S, red = ROOF) { this.col(red).panel(o, U, S, 'seam', 3.2, 0); const d = U.clone().cross(S).normalize().multiplyScalar(-.1); return this.col('#8a5a3a').panel(o.clone().add(U).add(d), U.clone().negate(), S, 'boards', 3, 3); }
  mesh(mat = cabinMat()) {
    const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['color', this.c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(this.i);
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
  }
}

// ---------- the pieces ----------
const TH = .2, Y0 = .3; // a log's half thickness; the floor
// four walls of logs, crossing at the corners half a log out of step the way saddle-notched ones do
function logWalls(B, w, d, h, tint) {
  const n = Math.round(h / (TH * 2)), r = h / n / 2, over = .38, x = w / 2 - .06, z = d / 2 - .06; B.col('#2c1a12').box(0, Y0, 0, w - .1, h, d - .1);
  B.col(tint); for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const y = Y0 + r + k * r * 2; B.log(V(-w / 2 - over - R(0, .07), y, s * z), V(w / 2 + over + R(0, .07), y, s * z), r * 1.03); B.log(V(s * x, y + r * (k < n - 1 ? 1 : .3), -d / 2 - over - R(0, .07)), V(s * x, y + r * (k < n - 1 ? 1 : .3), d / 2 + over + R(0, .07)), r * 1.03); }
}
// the triangle under a roof, logs all the way up: span = its width, along x at depth z (ry turns it to face sideways)
export function logGable(B, span, rise, y, z, tint, ry = 0) {
  const keep = B.m, m = new THREE.Matrix4().makeRotationY(ry); B.m = keep ? keep.clone().multiply(m) : m; const s = Math.sign(z), n = Math.floor(rise / (TH * 2)), a = V(-span / 2 * s, y, z - s * .08), b = V(span / 2 * s, y, z - s * .08);
  B.col('#2c1a12').tri(a, b, V(0, y + rise, z - s * .08)); B.col(tint);
  for (let k = 0; k < n; k++) { const yy = y + TH + k * TH * 2, hs = span / 2 * (1 - (yy + TH * .6 - y) / rise); if (hs > .3) B.log(V(-hs, yy, z - s * .06), V(hs, yy, z - s * .06), TH * 1.03, { cap: false, out: V(0, 0, s) }); }
  B.m = keep;
}
function windowAt(B, x, y, z, w = 1.3, h = 1.15, ry = 0) {
  const keep = B.m, m = new THREE.Matrix4().makeRotationY(ry); B.m = keep ? keep.clone().multiply(m) : m;
  B.col('#ffffff').panel(V(x - w / 2, y - h / 2, z + .19), V(w, 0, 0), V(0, h, 0), 'window'); B.col(GREEN);
  for (const s of [-1, 1]) { B.beam(V(x + s * (w / 2 + .05), y - h / 2 - .1, z + .16), V(x + s * (w / 2 + .05), y + h / 2 + .1, z + .16), .16, .2); B.beam(V(x - w / 2 - (s < 0 ? .2 : .1), y + s * (h / 2 + .06), z + .17), V(x + w / 2 + (s < 0 ? .2 : .1), y + s * (h / 2 + .06), z + .17), .22, .15); }
  B.m = keep;
}
function doorAt(B, x, z) { B.col('#ffffff').panel(V(x - .52, Y0 + .16, z + .19), V(1.04, 0, 0), V(0, 2.05, 0), 'door'); B.col(GREEN); for (const s of [-1, 1]) B.beam(V(x + s * .6, Y0 + .16, z + .17), V(x + s * .6, Y0 + 2.3, z + .17), .16, .2); B.beam(V(x - .7, Y0 + 2.28, z + .17), V(x + .7, Y0 + 2.28, z + .17), .2, .16); }
// brick, standing against a wall that faces +z at z: wide at the hearth, two sloped shoulders with pale caps, up through the roof
export function chimney(B, x, z, top, ry = 0, k = 1) {
  const keep = B.m, m = new THREE.Matrix4().makeRotationY(ry); B.m = keep ? keep.clone().multiply(m) : m; const at = z + .36 * k, part = (y0, y1, w, d) => B.col('#ffffff').box(x, y0, at - (.8 * k - d) / 2, w, y1 - y0, d, 'brick', 1.7, 1.7), cap = (y, w, d) => B.col('#c9c2b2').box(x, y, at - (.8 * k - d) / 2, w + .14, .13, d + .1);
  B.col('#c8b878').box(x, -.3, at, 1.86 * k, .75, .9 * k); part(.45, 2.3, 1.7 * k, .8 * k); cap(2.3, 1.7 * k, .8 * k); part(2.43, 3.3, 1.3 * k, .72 * k); cap(3.3, 1.3 * k, .72 * k); part(3.43, top, .92 * k, .66 * k); cap(top, .92 * k, .66 * k); B.col('#1c1614').box(x, top + .13, at - .07 * k, .5 * k, .1, .34 * k); B.m = keep;
  return V(x, top + .4, at).applyAxisAngle(V(0, 1, 0), ry);
}
// river stones tucked in along the foot of the walls
function stones(B, w, d) { for (let i = 0; i < 16; i++) { const a = i % 4, s = a < 2 ? -1 : 1, t = R(-.5, .5), x = a % 2 ? t * w : s * (w / 2 + R(.2, .45)), z = a % 2 ? s * (d / 2 + R(.2, .45)) : t * d; if (z > d / 2) continue; const q = R(.12, .26), v = Math.floor(R(120, 190)); B.col(`rgb(${v},${Math.floor(v * .96)},${Math.floor(v * .9)})`); B.log(V(x - q * .7, q * .3, z), V(x + q * .7, q * .35, z + R(-.1, .1)), q, { seg: 5, r1: q * .75 }); } }

// ---------- signs: all eight on one sheet ----------
export function nameSigns(list) { // [[name, small print]...]; returns i -> a sign mesh
  const mat = toon('#fff', { map: paint(1024, 512, c => { list.slice(0, 8).forEach(([name, line], i) => { c.save(); c.translate((i % 2) * 512, Math.floor(i / 2) * 128); c.beginPath(); c.rect(0, 0, 512, 128); c.clip();
    c.fillStyle = '#4a2a18'; c.fillRect(0, 0, 512, 128); for (let k = 0; k < 60; k++) { c.fillStyle = `rgba(${k % 3 ? '20,8,2' : '200,140,90'},${R(.08, .25)})`; c.fillRect(R(-60, 480), R(0, 128), R(60, 260), R(1, 2.4)); } c.strokeStyle = '#2a160a'; c.lineWidth = 8; c.strokeRect(4, 4, 504, 120);
    words(c, name, 256, 50, name.length > 9 ? 58 : 68, '#f2c23e', 'rgba(0,0,0,.6)', '"Permanent Marker", Bungee, cursive', 400); words(c, line, 256, 103, 20, '#ecd9b0', null, 'Rubik, Arial', 800); c.restore(); }); }) });
  return i => { const g = new THREE.PlaneGeometry(3.2, .8), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (i % 2 + uv.getX(k)) / 2, 1 - (Math.floor(i / 2) + 1 - uv.getY(k)) / 4); const m = new THREE.Mesh(g, mat); m.castShadow = true; return m; };
}

// ---------- a cabin ----------
export const PORCH = 2.6;
export function logCabin(g, { x, z, yaw, sign, style = 'open', w = 9, d = 6.4, h = 3.2, tint = LOGS[0], loft = false }) {
  const y0 = g.heightAt(x, z), grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = yaw; g.add(grp);
  const B = new Build(), F = d / 2, top = Y0 + h, open = style === 'open', ov = .75;
  B.col('#ffffff').box(0, -.4, 0, w + .2, .74, d + .2, 'stone', 2, 2); B.col('#c09468').box(0, .24, F + PORCH / 2, w + .4, .22, PORCH, 'boards', 2.4, 2.4);
  logWalls(B, w, d, h, tint); stones(B, w, d); doorAt(B, 0, F);
  for (const s of [-1, 1]) for (let y = 1.75; y < h; y += 2.75) windowAt(B, s * 2.7, y + .1, F);
  const rise = (open ? w : d) * (open ? .31 : .34), ridge = top + rise, solids = [[w / 2 + .1, h / 2 + .3, d / 2 + .1, V(0, h / 2 + .3, 0)]]; let smoke;
  // boards along the edges of the roof, standing a little proud of the metal
  const edge = (a, b) => B.col(GREEN).beam(a.clone().setY(a.y - .06), b.clone().setY(b.y - .06), .1, .3);
  if (open) { // the ridge runs front to back
    const ex = w / 2 + ov, ey = top - ov * rise / (w / 2) + .1, zf = F + .95, zb = -F - .7, r = ridge + .1; B.roof(V(ex, ey, zf), V(0, 0, zb - zf), V(-ex, r - ey, 0)); B.roof(V(-ex, ey, zb), V(0, 0, zf - zb), V(ex, r - ey, 0));
    for (const zz of [zf, zb]) for (const s of [-1, 1]) edge(V(s * (ex + .04), ey, zz), V(0, r + .02, zz)); for (const s of [-1, 1]) edge(V(s * ex, ey, zf), V(s * ex, ey, zb));
    B.col(ROOF).beam(V(0, r + .05, zf + .04), V(0, r + .05, zb - .04), .42, .08); for (const s of [-1, 1]) logGable(B, w, rise, top, s * F, tint);
    for (const px of [-w / 4, 0, w / 4]) B.col(tint).log(V(px, top + rise * (1 - Math.abs(px) / (w / 2)) - .16, F), V(px, top + rise * (1 - Math.abs(px) / (w / 2)) - .16, zf - .12), .13); // purlin ends under the overhang
    if (loft) windowAt(B, 0, top + 1.05, F, 1.5, 1); smoke = chimney(B, 1.3, F, ridge + 1.1, Math.PI); solids.push([.86, h / 2 + .3, .4, V(-1.3, h / 2 + .3, -F - .4)]);
    for (const s of [-1, 1]) windowAt(B, 0, 1.85, w / 2, 1.3, 1.15, s * Math.PI / 2);
  } else { // the ridge runs across, and the front slope eases out over the porch
    const ex = w / 2 + ov, ez = F + ov, ey = top - ov * rise / F + .1, r = ridge + .1, fy = top + .1; B.roof(V(-ex, fy, F), V(ex * 2, 0, 0), V(0, r - fy, -F)); B.roof(V(ex, ey, -ez), V(-ex * 2, 0, 0), V(0, r - ey, ez));
    for (const s of [-1, 1]) { edge(V(s * ex, fy, F), V(s * ex, r + .02, 0)); edge(V(s * ex, ey, -ez), V(s * ex, r + .02, 0)); logGable(B, d, rise, top, w / 2, tint, s * Math.PI / 2); } edge(V(-ex, ey, -ez), V(ex, ey, -ez)); B.col(ROOF).beam(V(-ex - .04, r + .05, 0), V(ex + .04, r + .05, 0), .42, .08);
    smoke = chimney(B, -.4, w / 2, ridge + 1.2, Math.PI / 2); solids.push([.4, h / 2 + .3, .86, V(w / 2 + .4, h / 2 + .3, .4)]);
    for (const [px, ry] of [[1.95, 1], [-2.3, 1], [1.6, -1], [-1.6, -1]]) windowAt(B, px, 1.85, w / 2, 1, 1.05, ry * Math.PI / 2);
  }
  grp.add(B.mesh()); grp.updateMatrixWorld(true); (g.smokers || (g.smokers = [])).push(grp.localToWorld(smoke.clone()));
  g.solid(null, solids, { pos: grp.position, quat: grp.quaternion });

  // ---------- the porch, in halves: posts, rails and roof hold nobody up, so a truck through it sends the lot flying ----------
  const zp = F + PORCH - .18, wy = open ? Math.min(top, 3.5) - .06 : top + .1, py = wy - (open ? .62 : .66), hw = open ? w / 2 + ov : w / 2 + ov, zo = F + PORCH + .3;
  screenMat ||= new THREE.MeshToonMaterial({ color: '#18221f', transparent: true, opacity: .46, side: THREE.DoubleSide, depthWrite: false });
  const add = b => { const m = b.mesh(); m.userData.camThrough = true; grp.add(m); return m; };
  const name = sign(); name.position.set(0, py - .42, zp + .24); name.userData.camThrough = true; grp.add(name);
  for (const s of [-1, 1]) {
    const T = new Build(), P = new Build(), x0 = Math.min(0, s * hw), parts = []; T.roof(V(x0, py, zo), V(hw, 0, 0), V(0, wy - py, F - zo + (open ? .1 : 0)));
    T.col(GREEN).beam(V(x0, py - .07, zo), V(x0 + hw, py - .07, zo), .1, .24); T.beam(V(s * hw, py - .06, zo), V(s * hw, wy - .06, F), .1, .28);
    if (open) {
      const xo = s * (w / 2 + .3), xi = s * 1.75, by = py - .2; P.col(tint).log(V(0, by, zp), V(s * (hw - .1), by, zp), .12);
      for (const px of [xo, xi]) { P.col(tint).log(V(px, .2, zp), V(px, by, zp), .15); for (const q of px === xo ? [-s] : [-1, 1]) P.log(V(px, by - .75, zp), V(px + q * .6, by - .02, zp), .07, { seg: 5 }); }
      P.col('#a89478'); for (const y of [.68, 1.24]) { P.log(V(xi, y, zp), V(xo, y, zp), .055, { seg: 5 }); P.log(V(xo, y, zp), V(xo, y, F + .2), .055, { seg: 5 }); } const n = 3; for (let k = 0; k < n * 2; k++) { const a = xi + (xo - xi) * k / (n * 2), b = xi + (xo - xi) * (k + 1) / (n * 2); P.log(V(a, k % 2 ? 1.24 : .68, zp), V(b, k % 2 ? .68 : 1.24, zp), .035, { seg: 5, cap: false }); }
    } else {
      const xo = s * w / 2, xi = s * .62, S = new Build(), hy = py - .62; P.col(GREEN); for (const px of [xo, s * (w / 4 + .3), xi]) P.beam(V(px, .4, zp), V(px, py, zp), .13, .13); P.beam(V(xo, .4, F + 1.3), V(xo, wy - .3, F + 1.3), .11, .11); // the frames
      P.beam(V(0, py - .3, zp), V(xo, py - .3, zp), .09, .56); for (const y of [.5, 1.3]) { P.beam(V(xi, y, zp), V(xo, y, zp), .1, y < 1 ? .2 : .1); P.beam(V(xo, y, zp), V(xo, y, F + .1), .1, y < 1 ? .2 : .1); } P.beam(V(xo, py - .28, zp), V(xo, wy - .28, F + .1), .09, .5);
      P.col(tint).log(V(xo, .2, zp - .16), V(xo, py - .1, zp - .16), .13);
      S.col('#ffffff'); S.panel(V(Math.min(xi, xo), .5, zp), V(Math.abs(xo - xi), 0, 0), V(0, hy - .4, 0)); S.panel(V(xo, .5, zp), V(0, 0, F - zp), V(0, hy - .4, 0)); const m = S.mesh(screenMat); m.castShadow = false; m.userData.camThrough = true; grp.add(m); parts.push(m);
    }
    parts.push(add(T), add(P)); if (s > 0) parts.push(name);
    // either end of a half brings that half down, once
    const spots = []; for (const px of [s * (w / 2), s * 1.7]) { const at = grp.localToWorld(V(px, 0, zp - .2)); spots.push(snapOff(g, parts, { x: at.x, z: at.z, r: .6, y: y0, min: 2, name: 'Cabin porch', points: 40, mass: 14, onSnap: () => { for (const c of spots) c.done = true; } })); }
  }
  return grp;
}
