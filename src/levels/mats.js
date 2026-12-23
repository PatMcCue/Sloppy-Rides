// A handful of everyday surfaces for the plain things a level is full of (ramps, docks, posts, machines), painted once
// per page and shared by every lot: boards, checker plate, poured concrete, corrugated iron, crushed stone.
// surf(kind, across, along, tint) gives a material whose texture repeats that many times over a box face; the picture itself
// is on the graphics card once however many repeats are asked for.
import * as THREE from 'three';
import { toon, paint } from '../kit.js';

const R = (a, b) => a + Math.random() * (b - a), TEX = {}, MATS = new Map();
const flecks = (c, w, h, n, cols, s = 2) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; const q = 1 + Math.random() * s; c.fillRect(Math.random() * w, Math.random() * h, q, q); } };
const DRAW = {
  boards(c, w, h) { // laid across the way you drive, one or two replaced, tyre-polished down the middle
    for (let k = 0; k < 8; k++) { const y = k * h / 8, v = R(150, 205), d = Math.random() < .15 ? 26 : 0; c.fillStyle = `rgb(${v + d},${v * .86 + d},${v * .68 + d})`; c.fillRect(0, y, w, h / 8);
      for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(48,28,14,${R(.05, .2)})`; c.fillRect(R(-40, w), y + R(1, h / 8 - 3), R(30, 170), R(.6, 1.8)); } if (Math.random() < .7) { c.fillStyle = 'rgba(52,30,14,.45)'; c.beginPath(); c.ellipse(R(20, w - 20), y + R(8, h / 8 - 8), R(3, 7), R(2, 4), 0, 0, 7); c.fill(); }
      c.fillStyle = 'rgba(255,240,210,.22)'; c.fillRect(0, y + 1, w, 2); c.fillStyle = 'rgba(16,8,4,.72)'; c.fillRect(0, y + h / 8 - 3, w, 3); for (const x of [10, w - 14]) { c.fillStyle = '#2b2622'; c.fillRect(x, y + 9, 3, 3); c.fillRect(x, y + h / 8 - 12, 3, 3); } }
    for (const x of [.27, .73]) { const g = c.createLinearGradient((x - .13) * w, 0, (x + .13) * w, 0); g.addColorStop(0, 'rgba(30,22,16,0)'); g.addColorStop(.5, 'rgba(30,22,16,.34)'); g.addColorStop(1, 'rgba(30,22,16,0)'); c.fillStyle = g; c.fillRect((x - .13) * w, 0, .26 * w, h); }
  },
  plate(c, w, h) { // checker plate, scuffed bright on the raised bars
    c.fillStyle = '#b4b8bb'; c.fillRect(0, 0, w, h); flecks(c, w, h, 2200, ['rgba(0,0,0,.1)', 'rgba(255,255,255,.1)', 'rgba(110,60,26,.14)'], 3);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { c.save(); c.translate((i + .5) * w / 16, (j + .5) * h / 16); c.rotate((i + j) % 2 ? .785 : -.785); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(-5, -.4, 11, 3.4); c.fillStyle = `rgba(255,255,255,${R(.4, .85)})`; c.fillRect(-5.5, -1.6, 11, 2.4); c.restore(); }
    for (let i = 0; i < 12; i++) { c.fillStyle = `rgba(104,54,22,${R(.1, .26)})`; c.beginPath(); c.ellipse(R(0, w), R(0, h), R(8, 34), R(5, 16), R(0, 3), 0, 7); c.fill(); }
  },
  concrete(c, w, h) {
    c.fillStyle = '#c4c0b6'; c.fillRect(0, 0, w, h); flecks(c, w, h, 5200, ['rgba(0,0,0,.09)', 'rgba(255,255,255,.12)', 'rgba(90,70,46,.1)'], 3);
    for (let i = 0; i < 12; i++) { const x = R(0, w), y = R(0, h), q = R(20, 70), g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(40,32,24,${R(.08, .24)})`); g.addColorStop(1, 'rgba(40,32,24,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
    c.fillStyle = 'rgba(0,0,0,.34)'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(0, 3, w, 2); c.fillRect(3, 0, 2, h);
    c.strokeStyle = 'rgba(24,20,16,.5)'; c.lineWidth = 1.4; for (let i = 0; i < 3; i++) { let x = R(0, w), y = R(0, h), a = R(0, 6.3); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { a += R(-.6, .6); c.lineTo(x += Math.cos(a) * 14, y += Math.sin(a) * 14); } c.stroke(); }
    for (let i = 0; i < 9; i++) { c.fillStyle = 'rgba(46,38,32,.5)'; c.beginPath(); c.ellipse(R(0, w), R(0, h), R(2, 7), R(2, 5), R(0, 3), 0, 7); c.fill(); }
  },
  iron(c, w, h) { // corrugated sheet: ribs run up the wall, lapped joints, rust bleeding from the screws
    for (let x = 0; x < w; x += 16) { const g = c.createLinearGradient(x, 0, x + 16, 0); g.addColorStop(0, '#8b9092'); g.addColorStop(.35, '#dde0e0'); g.addColorStop(.7, '#9fa4a5'); g.addColorStop(1, '#6d7273'); c.fillStyle = g; c.fillRect(x, 0, 16, h); }
    flecks(c, w, h, 1500, ['rgba(0,0,0,.1)', 'rgba(110,56,22,.2)'], 4); for (const y of [0, h / 2]) { c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(0, y, w, 3); for (let x = 6; x < w; x += 32) { c.fillStyle = '#4a4d4e'; c.fillRect(x, y + 9, 4, 4); const g = c.createLinearGradient(0, y + 12, 0, y + 12 + R(20, 90)); g.addColorStop(0, 'rgba(126,60,22,.6)'); g.addColorStop(1, 'rgba(126,60,22,0)'); c.fillStyle = g; c.fillRect(x - 1, y + 12, R(3, 7), 90); } }
  },
  chips(c, w, h) { // playground bark: splintery flakes lying every way, each with its own little shadow; tiles without a seam
    c.fillStyle = '#4a2c16'; c.fillRect(0, 0, w, h); const COL = ['#8a5a30', '#6a4220', '#a87444', '#5c3a1c', '#bd8a54', '#7a4c28', '#94683c'];
    for (let i = 0; i < 1500; i++) { const x = R(0, w), y = R(0, h), l = R(7, 19), t = R(3, 6.5), a = R(0, 3.14); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx < -20 || x + dx > w + 20 || y + dy < -20 || y + dy > h + 20) continue; c.save(); c.translate(x + dx, y + dy); c.rotate(a); c.fillStyle = 'rgba(20,10,4,.5)'; c.fillRect(-l / 2 + 1.5, -t / 2 + 2, l, t); c.fillStyle = COL[i % COL.length]; c.fillRect(-l / 2, -t / 2, l, t); c.fillStyle = 'rgba(255,226,180,.22)'; c.fillRect(-l / 2, -t / 2, l, 1.2); c.restore(); } }
  },
  shakes(c, w, h) { // split cedar shakes in eight courses: uneven butts, a shadow under each course, a few weathered pale or gone green
    c.fillStyle = '#3c3630'; c.fillRect(0, 0, w, h); const H = h / 8;
    for (let k = 0; k < 8; k++) for (let x = -R(4, 20); x < w;) { const q = R(13, 27), v = R(150, 228), t = Math.random() < .16 ? 24 : 0, dy = R(-3, 2), y = k * H, end = Math.min(w, x + q - 1.5);
      c.fillStyle = `rgb(${v},${v * .95 + t * .3},${v * .88 - t})`; c.fillRect(x, y, end - x, H - 2 + dy); for (let i = 0; i < 3; i++) { c.fillStyle = `rgba(30,22,16,${R(.06, .2)})`; c.fillRect(R(x, end - 1), y, 1.2, H - 3 + dy); }
      c.fillStyle = 'rgba(16,12,10,.42)'; c.fillRect(x, y, end - x, 4); c.fillStyle = 'rgba(255,250,236,.3)'; c.fillRect(x, y + H - 5 + dy, end - x, 2); x += q; }
  },
  siding(c, w, h) { // upright boards and battens, weathered in streaks
    for (let k = 0; k < 8; k++) { const x = k * w / 8, v = R(168, 214); c.fillStyle = `rgb(${v},${v * .97},${v * .93})`; c.fillRect(x, 0, w / 8, h); for (let i = 0; i < 16; i++) { c.fillStyle = `rgba(30,18,12,${R(.05, .18)})`; c.fillRect(x + R(2, w / 8 - 3), R(-60, h), R(.6, 1.8), R(40, 200)); }
      c.fillStyle = 'rgba(14,8,6,.55)'; c.fillRect(x, 0, 3, h); c.fillStyle = 'rgba(255,246,232,.24)'; c.fillRect(x + 3, 0, 2, h); }
  },
  stone(c, w, h) {
    c.fillStyle = '#6f675c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const x = R(0, w), y = R(0, h), q = R(2, 7.5), v = R(118, 226), a = R(0, 3); c.fillStyle = 'rgba(20,15,10,.55)'; c.beginPath(); c.ellipse(x + 1.2, y + 1.8, q, q * .72, a, 0, 7); c.fill(); c.fillStyle = `rgb(${v},${v * .95},${v * .87})`; c.beginPath(); c.ellipse(x, y, q, q * .7, a, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.ellipse(x - q * .2, y - q * .22, q * .5, q * .3, a, 0, 7); c.fill(); }
  },
};
export function surf(kind, u = 1, v = 1, tint = '#fff') {
  const key = `${kind}|${u}|${v}|${tint}`; if (MATS.has(key)) return MATS.get(key);
  const base = TEX[kind] || (TEX[kind] = paint(256, 256, DRAW[kind])), t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(u, v); t.anisotropy = 4; t.needsUpdate = true;
  const m = toon(tint, { map: t }); MATS.set(key, m); return m;
}

// a pitched roof's courses run level along the ridge, whatever shape it was cut from: u along it, v up the slope (metres / size)
export function roofUV(geo, ridge = 'x', size = 3.2) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2), z = ridge === 'z';
  for (let i = 0; i < p.count; i++) { const along = z ? p.getZ(i) : p.getX(i), out = z ? p.getX(i) : p.getZ(i), y = p.getY(i), nx = z ? n.getX(i) : n.getZ(i), ny = n.getY(i), l = Math.hypot(nx, ny) || 1; // distance down the slope
    uv[i * 2] = along / size; uv[i * 2 + 1] = (y * Math.abs(nx) / l - out * Math.sign(nx || 1) * Math.abs(ny) / l) / size; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return geo;
}
