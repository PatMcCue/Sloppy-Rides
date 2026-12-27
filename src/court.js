// The title screen: a food truck court just after sundown. The trucks parked round the bricks with their windows lit, strings of
// bulbs overhead and their light in the damp pavers, picnic tables with ketchup, mustard and napkins on them, parasols and
// planters, and the old brick block behind. First thing anyone sees, so everything in it is built for a sharp 2x screen, and
// nothing in it moves but the camera, the steam and the bulbs' reflections: app.js welds the lot (weld.js) and draws its shadows once.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from './shape.js';
import { toon, paint, addOutline, chrome } from './kit.js';
import { crownGeo } from './foliage.js';
import { weld } from './weld.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------- layout ----------
// The nine trucks anyone can drive from the start (the sealed ones would give themselves away), by driver id: four near, turned
// toward the camera, the rest behind them. The left of the picture is under the menu, the top right under the marquee.
const spot = (id, x, z, yaw) => ({ id, pos: V(x, 0, z), yaw, win: V(x, 0, z + 3.9) });
export const COURT_SPOTS = [
  spot('jefe', 2.2, -6.6, 1.02), spot('sprinkles', -6.6, -9.4, 1.22), spot('habana', 11.4, -5.2, .72), spot('glaze', -14.6, -7.2, 1.3),
  spot('dill', 9.6, -15.6, 1.3), spot('cheddar', -1.6, -17.4, 1.45), spot('kernel', 18.6, -13.4, 1.1), spot('greekish', -11.4, -17.6, 1.5), spot('bill', -20.4, -16.4, 1.4),
];
const TABLES = [[-9.2, -1.2], [-2.9, .9], [4.4, 2.6], [13.6, .4], [-13.6, 3.2]].map(([x, z]) => ({ x, z }));
const LANES_Z = [-9.2, -1, 7.4], LANES_X = [-16, -8, 0, 8, 16];
const BINS = [V(-5.8, 0, -4.6), V(15.4, 0, -1.8)];
const POLES = [[-17.5, -3.5], [-9.6, -12.6], [6.6, -11.6], [17.2, -8.4], [-14.5, 5], [7.9, .6], [20.5, .8]].map(([x, z]) => V(x, 0, z));
const STRANDS = [[0, 1], [1, 2], [2, 3], [0, 4], [1, 4], [2, 5], [3, 6], [5, 6], [1, 5], [2, 4], [3, 5]], POLE_H = 6.6;

// where the light lies: worked out before anything is built, because the ground, the tables' shade and the bulbs all read it
function lampsOf() {
  const out = [];
  for (const [a, b] of STRANDS) {
    const A = POLES[a].clone().setY(POLE_H - .1), B = POLES[b].clone().setY(POLE_H - .1), len = A.distanceTo(B), sag = .5 + len * .055, n = Math.round(len / .95), line = [];
    for (let i = 0; i <= n; i++) { const u = i / n, p = A.clone().lerp(B, u); p.y -= Math.sin(u * Math.PI) * sag; line.push(p); }
    out.push(line);
  }
  return out;
}

/** trucks: { driver id: its model's root }, as parked in the garage. They're copied into the court, not moved. */
export function buildCourt(envTex, trucks, { rich = false, low = false } = {}) {
  const S = new THREE.Scene(); S.fog = new THREE.Fog('#4a3558', 40, 150); S.environment = envTex; S.environmentIntensity = .34;
  const sky = paint(8, 512, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); for (const [o, c] of [[0, '#10173c'], [.26, '#25285e'], [.39, '#5c3d74'], [.455, '#c1596f'], [.49, '#f39a5e'], [.52, '#ffc987'], [1, '#ffc987']]) gr.addColorStop(o, c); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 32), new THREE.MeshBasicMaterial({ map: sky, side: THREE.BackSide, fog: false })); dome.position.y = 4; dome.renderOrder = 3; S.add(dome); // the sky fills what's left
  stars(S);

  // light: what's left of the sky, a low cool key that casts the shadows, and warm pools under the bulbs
  S.add(new THREE.HemisphereLight('#a99be6', '#6a3c26', 1.15));
  const key = new THREE.DirectionalLight('#ffd9b0', 1.5); key.position.set(-15, 24, 24); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -27, right: 27, top: 18, bottom: -20, near: 1, far: 80 }); key.shadow.mapSize.set(low ? 1024 : 2048, low ? 1024 : 2048); key.shadow.bias = -.0005; key.shadow.normalBias = .04; key.target.position.set(0, 0, -7); S.add(key, key.target);
  for (const [x, y, z, k] of [[-6, 5, -3, 34], [6.5, 5, -1.5, 34], [15, 4.6, -8, 22]]) { const L = new THREE.PointLight('#ffae5e', k, 20, 1.5); L.position.set(x, y, z); S.add(L); }

  const lines = lampsOf(), still = new THREE.Group(), far = new THREE.Group(); // everything that only ever stands there; the block behind goes in last, so what the trucks hide of it is never shaded
  block(far); trees(still); poles(still, lines); tables(still); bins(still); planters(still);
  const parked = COURT_SPOTS.filter(p => trucks[p.id]).map(p => { const r = trucks[p.id], s = { p: r.position.clone(), q: r.quaternion.clone(), v: r.visible }; return { r, s, p }; });
  for (const { r, p } of parked) { r.visible = true; r.position.set(p.pos.x, r.userData.lift ?? r.position.y, p.pos.z); r.rotation.set(0, p.yaw, 0); }
  // (a truck hangs off the garage, which sits at the origin: its world matrix is already the court's)
  const all = weld([still, ...parked.map(x => x.r)]);
  for (const { r, s } of parked) { r.position.copy(s.p); r.quaternion.copy(s.q); r.visible = s.v; }
  if (rich) all.traverse(o => { if (o.material?.userData.sheet) o.material.userData.paint = true; }); // High: the bodywork gets its clear coat (paint.js)
  S.add(all); { const back = weld([far]); for (const m of back.children) m.renderOrder = m.userData.outline ? 0 : 1; S.add(back); }
  ground(S, lines, low); contact(S); wires(S, lines); const glints = bulbs(S, lines), puffs = steam(S);
  const people = []; // the crowd (crowd(S)) is switched off for now
  let t = 0; S.traverse(o => { if (!o.isLight) { o.updateMatrix(); o.matrixAutoUpdate = false; } });
  return {
    scene: S, fresh: 3,
    update(dt) { t += dt; glints.value = puffs.value = t; for (const p of people) p.update(dt, t, people); },
    camera(cam, menuT) { const a = Math.sin(menuT * .07) * .1; cam.position.set(Math.sin(a) * 18, 3.1 + Math.sin(menuT * .11) * .2, 14.2 + Math.cos(a) * 1.2); cam.lookAt(-1.4 + Math.sin(menuT * .05) * 1.6, 3.1, -8); },
  };
}

function stars(S) {
  const n = 260, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const a = rnd(-1.2, 1.2), e = rnd(.16, .7), r = 280; P.set([Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, -Math.cos(a) * Math.cos(e) * r], i * 3); const k = rnd(.15, .9) * Math.min(1, (e - .1) * 4); C.set([k, k, k * 1.1], i * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const dot = paint(16, 16, c => { const r = c.createRadialGradient(8, 8, 0, 8, 8, 8); r.addColorStop(0, '#fff'); r.addColorStop(.35, '#fff'); r.addColorStop(1, '#fff0'); c.fillStyle = r; c.fillRect(0, 0, 16, 16); });
  S.add(new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
}

// ---------- the ground: brick pavers, damp from the evening hose-down, lit by what hangs over them ----------
const FLOOR = { x: 0, z: -6, w: 64, d: 52 };
function ground(S, lines, low) {
  const N = 1024, rows = 16, cols = 8, bw = N / cols, bh = N / rows, wet = [];
  const pav = paint(N, N, (g, w, h) => {
    g.fillStyle = '#2e1c18'; g.fillRect(0, 0, w, h);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, k = rnd(.72, 1.12), hue = Math.random(), col = hue < .12 ? [116, 84, 76] : hue < .24 ? [172, 98, 66] : [150, 74, 54];
      for (const ox of x + bw > w ? [0, -w] : [0]) {
        g.fillStyle = `rgb(${col.map(v => v * k | 0).join()})`; g.beginPath(); g.roundRect(x + ox + 4, y + 4, bw - 8, bh - 8, 6); g.fill();
        g.fillStyle = 'rgba(255,226,190,.16)'; g.fillRect(x + ox + 8, y + 5, bw - 16, 3); g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(x + ox + 8, y + bh - 8, bw - 16, 3);
      }
      const seed = Math.random(); for (let i = 0; i < 26; i++) { g.fillStyle = Math.random() < .6 ? `rgba(20,8,4,${rnd(.06, .26)})` : `rgba(255,214,176,${rnd(.04, .16)})`; g.fillRect((x + rnd(7, bw - 12)) % w, y + rnd(7, bh - 12), rnd(1.5, 5), rnd(1.5, 4)); }
      if (seed < .1) { g.strokeStyle = 'rgba(16,8,6,.6)'; g.lineWidth = 2; g.beginPath(); const cx = (x + rnd(20, bw - 20)) % w; g.moveTo(cx, y + 5); g.lineTo(cx + rnd(-10, 10), y + bh / 2); g.lineTo(cx + rnd(-10, 10), y + bh - 5); g.stroke(); }
    }
  });
  const grey = (src, f, W = 512) => { const c = document.createElement('canvas'); c.width = c.height = low ? W / 2 : W; const g = c.getContext('2d'); g.filter = f; g.drawImage(src, 0, 0, c.width, c.height); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t; };
  const bump = grey(pav.image, 'grayscale(1) contrast(1.5) blur(.6px)');
  for (const t of [pav, bump]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(FLOOR.w / 4, FLOOR.d / 4); t.anisotropy = 16; }
  // the bulbs' and the serving windows' light, added up once on a small map
  const lit = document.createElement('canvas'), k = 6; lit.width = FLOOR.w * k; lit.height = FLOOR.d * k; const g = lit.getContext('2d'), at = (x, z) => [(x - FLOOR.x + FLOOR.w / 2) * k, (z - FLOOR.z + FLOOR.d / 2) * k];
  g.fillStyle = '#0b0a14'; g.fillRect(0, 0, lit.width, lit.height); g.globalCompositeOperation = 'lighter';
  const pool = (x, z, r, c) => { const [a, b] = at(x, z), q = r * k, gr = g.createRadialGradient(a, b, 0, a, b, q); gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(.35, `rgba(${c},.45)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(a - q, b - q, q * 2, q * 2); };
  for (const l of lines) l.forEach((p, i) => { if (i % 2) pool(p.x, p.z, 9.5 - p.y * .4, '30,18,8'); });
  for (const s of COURT_SPOTS) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); pool(s.pos.x - c * 2.6, s.pos.z + n * 2.6, 4.6, '92,58,24'); pool(s.pos.x + n * 5.4, s.pos.z + c * 5.4, 3.6, '80,72,52'); } // under the window, ahead of the headlamps
  const glow = new THREE.CanvasTexture(lit); glow.colorSpace = THREE.SRGBColorSpace;
  // damp here, dry there: smooth patches in the roughness, so the sky and the bulbs sit in some of the pavers
  const damp = paint(256, 256, (c, w, h) => { c.fillStyle = '#00d800'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(8, 34), gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(0,70,0,.6)'); gr.addColorStop(1, 'rgba(0,70,0,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); } }); damp.colorSpace = THREE.NoColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: pav, bumpMap: bump, bumpScale: 3, roughness: 1, roughnessMap: damp, lightMap: glow, lightMapIntensity: 5.5, envMapIntensity: 1.2 });
  const court = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.w, FLOOR.d), m); court.rotation.x = -Math.PI / 2; court.position.set(FLOOR.x, 0, FLOOR.z); court.receiveShadow = true; court.renderOrder = 2; m.userData.noWear = true; /* painted at full detail already */ S.add(court);
  // the street past the bricks
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(360, 200), new THREE.MeshStandardMaterial({ color: '#2b2730', roughness: .8 })); lot.rotation.x = -Math.PI / 2; lot.position.set(0, -.06, -60); lot.renderOrder = 2; lot.material.userData.noWear = true; S.add(lot);
}
// the shade right under things, which the sun-angle shadow alone leaves out: trucks, tables, planters stop floating
function contact(S) {
  const t = paint(64, 64, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const f = v => { const e = Math.min(1, (.5 - Math.abs(v / 63 - .5)) / .2); return e * e * (3 - 2 * e); }; d.data[(y * w + x) * 4 + 3] = 255 * f(x) * f(y); } g.putImageData(d, 0, 0); });
  const list = [...COURT_SPOTS.map(s => [s.pos.x, s.pos.z, s.yaw, 3.3, 8, .8]), ...TABLES.map(T => [T.x, T.z, Math.PI / 2, 2.5, 3.2, .5]), ...PLANTERS.map(([x, z]) => [x, z, 0, 3.1, 1.5, .7]), ...BINS.map(p => [p.x, p.z, 0, 1.2, 1.2, .7]), ...POLES.map(p => [p.x, p.z, 0, .8, .8, .6])];
  const P = [], U = [], C = [], I = [];
  for (const [x, z, yaw, w, l, a] of list) { const c = Math.cos(yaw), n = Math.sin(yaw), b = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const X = (u - .5) * w, Z = (v - .5) * l; P.push(x + X * c + Z * n, .012, z - X * n + Z * c); U.push(u, v); C.push(0, 0, 0, a); } I.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, transparent: true, depthWrite: false, fog: false })); m.renderOrder = 4; S.add(m);
}

// ---------- behind the trucks: an old brick block with its lamps on, shopfronts, a water tower ----------
function brickTex() {
  const t = paint(512, 512, (g, w, h) => {
    g.fillStyle = '#8d8379'; g.fillRect(0, 0, w, h); const R = 24, C = 8, bh = h / R, bw = w / C;
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const x = c * bw + (r % 2 ? bw / 2 : 0), k = rnd(.74, 1.08), v = Math.random() < .08 ? 150 : 214; for (const ox of x + bw > w ? [0, -w] : [0]) { g.fillStyle = `rgb(${v * k | 0},${v * k * .97 | 0},${v * k * .94 | 0})`; g.fillRect(x + ox + 1.5, r * bh + 1.5, bw - 3, bh - 3); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + ox + 2, r * bh + 2, bw - 4, 2); g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(x + ox + 2, r * bh + bh - 4, bw - 4, 2); } }
    for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(20,14,10,${rnd(.04, .2)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(1, 4), rnd(1, 4)); }
  }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; // 3.2 m a side
}
const plainer = m => { m.userData.noWear = true; return m; }; // no grime pass on top: it's far off and drawn in detail
const quad = (w, h) => new THREE.PlaneGeometry(w, h);
function block(S) {
  const brick = brickTex(), trim = toon('#b9a890'), dark = toon('#2a2430'), sash = toon('#e4d8c2');
  const panes = [['#ffd38a', '#ffab52'], ['#ffe2ae', '#ffbe6c'], ['#ffc06a', '#e8843a']].map(([a, b], i) => new THREE.MeshBasicMaterial({ map: paint(64, 96, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,52,20,.5)'; if (i === 0) { g.fillRect(0, 0, 13, h); g.fillRect(w - 13, 0, 13, h); } if (i === 1) { g.fillRect(0, 0, w, 34); g.fillStyle = 'rgba(255,240,200,.6)'; g.fillRect(w / 2 - 1, 34, 2, 12); } if (i === 2) { g.beginPath(); g.ellipse(40, h, 13, 34, 0, 0, 7); g.arc(40, h - 40, 9, 0, 7); g.fill(); g.fillRect(8, h - 22, 14, 22); }
  }) })), off = new THREE.MeshStandardMaterial({ color: '#2c3350', roughness: .18, metalness: .2 });
  // [x of its left end, width, height, how far back, brick colour, storeys]
  const HOUSES = [[-47, 15, 9.6, -31, '#9a5a48', 2], [-32, 13, 12.6, -32, '#b0705a', 3], [-19, 24, 10.2, -30, '#a14f3e', 2], [5, 12.5, 13, -31.5, '#8a6a62', 3], [17.5, 16, 9.8, -30, '#b46a4c', 2], [33.5, 16, 12, -32, '#94564a', 3]];
  for (const [x, w, h, z, col, n] of HOUSES) {
    const g = new THREE.BoxGeometry(w, h, 9), uv = g.attributes.uv, p = g.attributes.position, nn = g.attributes.normal; for (let i = 0; i < uv.count; i++) uv.setXY(i, (Math.abs(nn.getX(i)) > .5 ? p.getZ(i) : p.getX(i)) / 3.2, p.getY(i) / 3.2);
    const cx = x + w / 2, b = new THREE.Mesh(g, plainer(toon(col, { map: brick }))); b.position.set(cx, h / 2, z - 4.5); S.add(b);
    const slab = (W, H, D, X, Y, m, Z = 0) => { const s = new THREE.Mesh(new THREE.BoxGeometry(W, H, D), m); s.position.set(X, Y, z + Z + D / 2 - .02); S.add(s); };
    slab(w + .3, .5, .55, cx, h - .1, trim); slab(w, .22, .3, cx, h - .75, trim); slab(w, .24, .3, cx, 4.05, trim); for (let i = 0; i < w / .8 - 1; i++) slab(.24, .32, .34, x + .7 + i * .8, h - .5, trim); // cornice and its brackets, the band over the shops
    const cols = Math.floor((w - 1.4) / 2.5), gap = (w - 1) / cols, fh = (h - 5) / (n - 1);
    for (let f = 0; f < n - 1; f++) for (let i = 0; i < cols; i++) {
      const X = x + .5 + (i + .5) * gap, Y = 4.35 + (f + .5) * fh, on = Math.random() < .6, W = 1.15, H = Math.min(2.1, fh - .9);
      const pane = new THREE.Mesh(quad(W, H), on ? pick(panes) : off); pane.position.set(X, Y, z + .03); S.add(pane);
      slab(W + .5, .2, .24, X, Y - H / 2 - .1, trim); slab(W + .36, .26, .16, X, Y + H / 2 + .13, trim); for (const s of [-1, 1]) slab(.09, H, .1, X + s * W / 2, Y, sash); slab(W, .08, .1, X, Y, sash); slab(.06, H, .08, X, Y, sash);
    }
    // shopfronts: a lit window, a door, a striped awning
    const shops = Math.max(1, Math.round(w / 7)), sw = w / shops;
    for (let i = 0; i < shops; i++) { const X = x + (i + .5) * sw, open = Math.random() < .75; const wn = new THREE.Mesh(quad(sw - 2.6, 2.1), open ? panes[1] : off); wn.position.set(X + .5, 1.95, z + .04); S.add(wn);
      slab(sw - .8, .7, .16, X, .4, dark); slab(1, 2.7, .12, X - sw / 2 + 1.05, 1.5, dark); for (let k = 0; k <= 3; k++) slab(.1, 2.2, .14, X + .5 + (k / 3 - .5) * (sw - 2.6), 1.95, dark);
      const c = pick([['#c8413a', '#f4e6cc'], ['#2f7a6c', '#f4e6cc'], ['#e0a53a', '#5a2c24'], ['#3d5a94', '#f4e6cc']]).map(q => toon(q, { side: THREE.DoubleSide })), m = Math.round((sw - 1) / .55);
      for (let k = 0; k < m; k++) { const s = new THREE.Mesh(quad((sw - 1) / m, 1.35), c[k % 2]); s.position.set(X + ((k + .5) / m - .5) * (sw - 1), 3.35, z + .55); s.rotation.x = -.95; S.add(s); } }
  }
  // the ghost sign on the wide one, faded but easy to read
  const sign = paint(1024, 160, (g, w) => { g.textAlign = 'center'; g.fillStyle = '#f0dfbe'; g.font = '400 66px Bungee, Impact'; g.fillText('COLD STORAGE · ICE · BAIT', w / 2, 74, w - 20); g.font = '400 30px Bungee, Impact'; g.fillText('EST. 1938 · SINCE BEFORE THE TRUCKS', w / 2, 124, w - 80); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${rnd(.1, .5)})`; g.fillRect(rnd(0, w), rnd(0, 160), rnd(2, 12), rnd(1, 3)); } });
  const sg = new THREE.Mesh(quad(17, 2.66), new THREE.MeshBasicMaterial({ map: sign, transparent: true, opacity: .8, depthWrite: false })); sg.position.set(-7, 11.9, -30.4); S.add(sg);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(17.6, 2.9, .2), toon('#5a2f28')); rail.position.set(-7, 11.9, -30.6); S.add(rail); for (const x of [-14, -7, 0]) { const l = new THREE.Mesh(new Cyl(.1, .1, 1.4, 8), dark); l.position.set(x, 10.4, -30.7); S.add(l); }
  // a water tower over the roofs
  const wt = new THREE.Group(); wt.position.set(14.5, 13, -37); S.add(wt);
  const tank = new THREE.Mesh(new Cyl(2.3, 2.3, 3.8, 24), toon('#8a5a3c')); tank.position.y = 5; wt.add(tank); for (const y of [3.6, 5, 6.4]) { const r = new THREE.Mesh(new Cyl(2.36, 2.36, .12, 24), dark); r.position.y = y; wt.add(r); }
  const roof = new THREE.Mesh(new Cone(2.6, 1.6, 24), toon('#4a3440')); roof.position.y = 7.7; wt.add(roof);
  for (const [x, z] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) { const l = new THREE.Mesh(new Cyl(.12, .12, 5.4, 6), dark); l.position.set(x, .6, z); wt.add(l); }
}
function trees(S) {
  const crowns = ['#5a7a34', '#6a7430', '#47703a'].map((c, i) => crownGeo(2.1, c, i + 3)), leaf = toon('#ffffff', { vc: true, leafy: true }), bark = toon('#4a3326');
  [[-25, -24, 1.25], [-15.5, -25.5, 1], [3.6, -25.5, 1.15], [15.4, -24.5, .95], [26, -22, 1.3]].forEach(([x, z, k], i) => { const t = new THREE.Mesh(new Cyl(.16 * k, .24 * k, 4 * k, 10), bark); t.position.set(x, 2 * k, z); S.add(t); const c = new THREE.Mesh(crowns[i % 3], leaf); c.position.set(x, 5.2 * k, z); c.scale.setScalar(k); c.rotation.y = i * 2; S.add(c); });
}

// ---------- string lights ----------
function poles(S, lines) {
  const m = toon('#38302e'), iron = toon('#1f1b1e');
  for (const p of POLES) {
    const a = new THREE.Mesh(new Cyl(.07, .1, POLE_H, 14), m); a.position.set(p.x, POLE_H / 2, p.z); a.castShadow = true; addOutline(a, .012); S.add(a);
    const f = new THREE.Mesh(new Cyl(.2, .26, .3, 14), iron); f.position.set(p.x, .15, p.z); S.add(f); const b = new THREE.Mesh(new Ball(.13, 14, 10), iron); b.position.set(p.x, POLE_H + .06, p.z); S.add(b);
    const s = p.x > 0 ? -1 : 1, arm = new THREE.Mesh(new Cyl(.02, .02, .7, 6), iron); arm.position.set(p.x + s * .32, 4.5, p.z); arm.rotation.z = Math.PI / 2; S.add(arm); basket(S, p.x + s * .6, 3.75, p.z);
  }
  const cap = new Cyl(.035, .045, .09, 8); for (const l of lines) l.forEach((p, i) => { if (i && i < l.length - 1) { const c = new THREE.Mesh(cap, iron); c.position.set(p.x, p.y - .05, p.z); S.add(c); } }); // each bulb's socket
}
function wires(S, lines) { const P = []; for (const l of lines) for (let i = 1; i < l.length; i++) P.push(...l[i - 1].toArray(), ...l[i].toArray()); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); S.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#17111a' }))); }
// The bulbs, one draw; and their light in the damp bricks, one more: each has a long soft streak lying on the ground where the eye
// would see it mirrored, worked out per frame in the vertex shader. No second drawing of the scene.
function bulbs(S, lines) {
  const at = [], cols = []; for (const l of lines) l.forEach((p, i) => { if (i && i < l.length - 1) { at.push(V(p.x, p.y - .15, p.z)); cols.push(new THREE.Color(Math.random() < .03 ? '#3a3020' : pick(['#ffd27a', '#ffcf78', '#ffb868', '#ffe2a8']))); } });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(.075, 12, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 2.3, 2.3), fog: false }), at.length), M = new THREE.Matrix4(); at.forEach((p, i) => { mesh.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)); mesh.setColorAt(i, cols[i]); }); mesh.computeBoundingSphere(); S.add(mesh);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
  // the lamps in the picture that aren't bulbs: serving windows and headlamps, wider and softer
  const L = [...at.map((p, i) => [p, cols[i], .1, .8])]; for (const s of COURT_SPOTS) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); L.push([V(s.pos.x - c * 1.4, 2.2, s.pos.z + n * 1.4), new THREE.Color('#ffc27a'), .85, .3]); for (const o of [-.8, .8]) L.push([V(s.pos.x + n * 3.4 + c * o, 1.2, s.pos.z + c * 3.4 - n * o), new THREE.Color('#fff0cc'), .2, .7]); }
  g.setAttribute('lamp', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(l => [...l[0].toArray(), l[2]])), 4)); g.setAttribute('ink', new THREE.InstancedBufferAttribute(new Float32Array(L.flatMap(l => [l[1].r * l[3], l[1].g * l[3], l[1].b * l[3]])), 3)); g.instanceCount = L.length;
  const time = { value: 0 };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time },
    vertexShader: `attribute vec4 lamp; attribute vec3 ink; varying vec2 q; varying vec3 c, w; void main() {
      vec3 e = cameraPosition; float k = e.y / (e.y + lamp.y); vec2 p = mix(e.xz, lamp.xz, k), d = normalize(lamp.xz - e.xz), s = vec2(-d.y, d.x); // where the mirror image touches the ground
      float far = length(p - e.xz); q = position.xz; w = vec3(p + d * q.y * (0.35 + lamp.y * 0.22) * (0.5 + far * 0.05) + s * q.x * (lamp.w + far * 0.006), far); c = ink; gl_Position = projectionMatrix * viewMatrix * vec4(w.x, 0.02, w.y, 1.0); }`,
    fragmentShader: `varying vec2 q; varying vec3 c, w; uniform float time;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() { float a = exp(-q.x * q.x * 5.0) * (1.0 - q.y * q.y) * smoothstep(0.2, 0.6, n(w.xy * 0.32) * 0.7 + n(w.xy * 1.3) * 0.3); // only where it's damp
        vec2 b = w.xy * vec2(2.0, 4.0); b.x += step(1.0, mod(b.y, 2.0)) * 0.5; b = abs(fract(b) - 0.5); float joint = 1.0 - 0.6 * smoothstep(0.42, 0.48, max(b.x, b.y)) * (1.0 - smoothstep(14.0, 26.0, w.z)); // broken up by the joints between the bricks
        gl_FragColor = vec4(c * a * joint * 0.8, 1.0); }` })); m.frustumCulled = false; m.renderOrder = 5; S.add(m);
  return time;
}
// ---------- a little steam off the roofs: soft puffs that rise, spread and thin out, all in one draw ----------
function steam(S) {
  const g = new THREE.InstancedBufferGeometry(), time = { value: 0 }, A = []; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const s of COURT_SPOTS.slice(0, 6)) for (let i = 0; i < 7; i++) A.push(s.pos.x - Math.sin(s.yaw) * 1.8, 3.9, s.pos.z - Math.cos(s.yaw) * 1.8, i / 7 + s.pos.x * .13);
  g.setAttribute('at', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = A.length / 4;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time },
    vertexShader: `attribute vec4 at; varying vec2 q; varying float a; uniform float time; void main() { float l = fract(at.w + time * 0.09); q = position.xy; a = smoothstep(0.0, 0.15, l) * pow(1.0 - l, 1.6);
      vec4 v = viewMatrix * vec4(at.xyz + vec3(sin(l * 5.0 + at.w * 9.0) * 0.35 + l * 1.1, l * 4.2, 0.0), 1.0); v.xy += q * (0.3 + l * 1.3); gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 q; varying float a; void main() { float r = 1.0 - dot(q, q); if (r <= 0.0) discard; gl_FragColor = vec4(1.0, 0.86, 0.76, r * r * a * 0.17); }` })); m.frustumCulled = false; m.renderOrder = 6; S.add(m); return time;
}

// flowers and leaves: round petals in the light, not chips
const PETAL = new THREE.IcosahedronGeometry(.075, 1), SPRIG = new THREE.IcosahedronGeometry(.12, 1), LEAF = {}, matOf = c => LEAF[c] || (LEAF[c] = toon(c)), GREEN = () => [matOf('#3f7a2e'), matOf('#55903a'), matOf('#2f5f28')];
let weaveT = null;
function basket(S, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); S.add(g);
  weaveT ||= paint(256, 128, (c, w, h) => { c.fillStyle = '#5a3a1e'; c.fillRect(0, 0, w, h); for (let j = 0; j < 10; j++) for (let i = 0; i < 20; i++) { c.fillStyle = (i + j) % 2 ? '#a06c3a' : '#7c5028'; c.beginPath(); c.roundRect(i * w / 20 + .5, j * h / 10 + 1, w / 20 - 1, h / 10 - 2, 4); c.fill(); } });
  const pot = new THREE.Mesh(new Ball(.4, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#ffffff', { map: weaveT, side: THREE.DoubleSide })); g.add(pot);
  for (const a of [0, 2.1, 4.2]) { const ch = new THREE.Mesh(new Cyl(.008, .008, .85, 3), matOf('#222222')); ch.position.set(Math.cos(a) * .2, .4, Math.sin(a) * .2); ch.rotation.set(Math.sin(a) * .45, 0, -Math.cos(a) * .45); g.add(ch); }
  const cols = pick([['#ff4a7a', '#ffd84a'], ['#c86aff', '#ffffff'], ['#ff6a2a', '#ffe0a0'], ['#ff3a4a', '#ff9ac0']]).map(matOf), leaf = GREEN();
  const put = (m, geo, X, Y, Z, k) => { const o = new THREE.Mesh(geo, m); o.position.set(X, Y, Z); o.scale.set(k, k * .7, k); o.rotation.set(rnd(-.5, .5), rnd(0, 6), 0); g.add(o); };
  for (let i = 0; i < 34; i++) { const a = rnd(0, 6.3), r = Math.sqrt(Math.random()) * .46; put(pick(leaf), SPRIG, Math.cos(a) * r, .05 + (.46 - r) * .5, Math.sin(a) * r, rnd(.7, 1.2)); } for (let i = 0; i < 26; i++) { const a = rnd(0, 6.3), r = Math.sqrt(Math.random()) * .48; put(cols[i % 2], PETAL, Math.cos(a) * r, .13 + (.5 - r) * .6, Math.sin(a) * r, rnd(.8, 1.3)); }
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, len = rnd(.4, .95); for (let j = 0; j < 6; j++) put(leaf[j % 3], SPRIG, Math.cos(a) * .43, -j * len / 6, Math.sin(a) * .43, .55 - j * .04); }
}

// ---------- picnic tables: bare wood, or white paint peeling back to the wood ----------
function woodTex(base) {
  return paint(512, 64, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.strokeStyle = Math.random() < .7 ? `rgba(40,20,8,${rnd(.08, .32)})` : `rgba(255,220,170,${rnd(.05, .16)})`; g.lineWidth = rnd(.7, 2.2); g.beginPath(); const y = rnd(0, h); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rnd(-6, 6), w * .6, y + rnd(-6, 6), w, y + rnd(-4, 4)); g.stroke(); }
    for (let i = 0; i < 3; i++) { const x = rnd(40, w - 40), y = rnd(12, h - 12); for (const r of [9, 6, 3]) { g.strokeStyle = 'rgba(52,28,12,.5)'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, r * 1.5, r * .8, 0, 0, 7); g.stroke(); } }
    g.fillStyle = '#1a1008'; for (const x of [16, w - 16]) for (const y of [h * .3, h * .7]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,235,205,.25)'; g.fillRect(0, 0, w, 3); g.fillStyle = 'rgba(20,10,4,.4)'; g.fillRect(0, h - 3, w, 3);
  });
}
function peelTex() {
  const wood = woodTex('#8a6440').image;
  return paint(512, 64, (g, w, h) => {
    g.fillStyle = '#efece4'; g.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(60,40,20,${rnd(.02, .08)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(4, 26), 1); }
    for (let i = 0; i < 15; i++) { // chips where the paint has given up: the wood shows through, with a darker lifted edge
      const cx = rnd(0, w), cy = rnd(0, h), r = rnd(3, 12); g.beginPath(); for (let k = 0; k <= 11; k++) { const a = k / 11 * 6.283, q = r * rnd(.5, 1.2); g.lineTo(cx + Math.cos(a) * q * 2.6, cy + Math.sin(a) * q * .8); }
      g.closePath(); g.save(); g.clip(); g.drawImage(wood, 0, 0, w, h); g.restore(); g.strokeStyle = 'rgba(70,58,44,.6)'; g.lineWidth = 1.5; g.stroke();
    }
    g.fillStyle = 'rgba(80,66,40,.25)'; g.fillRect(0, h - 5, w, 5);
  });
}
function tables(S) {
  const woodM = [toon('#ffffff', { map: woodTex('#b07c4c') }), toon('#ffffff', { map: woodTex('#8f6238') })], whiteM = toon('#ffffff', { map: peelTex() });
  const plank = new Box(2.4, .06, .2), leg = new Box(.09, .9, .14), benchLeg = new Box(.08, .48, .1);
  TABLES.forEach((T, ti) => {
    const g = new THREE.Group(); g.position.set(T.x, 0, T.z); g.rotation.y = rnd(-.2, .2); S.add(g);
    const m = ti === 1 || ti === 4 ? whiteM : woodM[ti % 2], put = (geo, x, y, z, rx = 0) => { const p = new THREE.Mesh(geo, m); p.position.set(x, y, z); p.rotation.x = rx; p.castShadow = p.receiveShadow = true; addOutline(p, .006); g.add(p); return p; };
    for (let i = 0; i < 4; i++) put(plank, rnd(-.02, .02), .78, -.33 + i * .22);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) put(plank, 0, .46, s * (.72 + i * .22));
    for (const x of [-.95, .95]) for (const s of [-1, 1]) { put(leg, x, .4, s * .32, s * .55); put(benchLeg, x, .22, s * .82); }
    put(new Box(1.9, .08, .08), 0, .3, 0); condiments(g, ti); if (ti === 0 || ti === 2 || ti === 3) parasol(g, [['#d8413a', '#fff1d8'], 0, ['#2a9a8c', '#fff1d8'], ['#f0a52e', '#fff1d8']][ti]);
  });
}
function parasol(g, cols) {
  const pole = new THREE.Mesh(new Cyl(.03, .03, 2.3, 10), matOf('#d9d2c4')); pole.position.y = 1.4; g.add(pole); const M = cols.map(c => toon(c, { side: THREE.DoubleSide })), n = 8, R = 1.45;
  for (let i = 0; i < n; i++) { // eight panels, each sagging a little between its ribs, with a scalloped skirt
    const a0 = i / n * 6.2832 + .2, da = 6.2832 / n, P = [], N = [], I = [], C = 6, K = 5, at = (u, v) => { const a = a0 + u * da, r = R * v * (1 - .05 * Math.sin(u * Math.PI) * v); return [Math.cos(a) * r, 2.62 - v * v * .5 - v * .12 - .05 * Math.sin(u * Math.PI) * v, Math.sin(a) * r]; };
    for (let k = 0; k <= K + 1; k++) for (let c = 0; c <= C; c++) { const p = at(c / C, Math.min(1, k / K)); if (k > K) p[1] -= .1 + .08 * Math.sin(c / C * Math.PI); P.push(...p); }
    for (let k = 0; k <= K; k++) for (let c = 0; c < C; c++) { const b = k * (C + 1) + c; I.push(b, b + 1, b + C + 1, b + 1, b + C + 2, b + C + 1); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); q.setIndex(I); q.computeVertexNormals(); const s = new THREE.Mesh(q, M[i % 2]); s.castShadow = true; g.add(s);
  }
  const top = new THREE.Mesh(new Ball(.06, 10, 8), matOf('#d9d2c4')); top.position.y = 2.66; g.add(top);
}
// ketchup, mustard, a napkin dispenser, and sometimes the evidence of dinner
const BOTTLE = new Cyl(.045, .05, .2, 14), CAP = new Cone(.04, .07, 12), NOZ = new Cyl(.006, .012, .05, 6);
function condiments(g, ti) {
  const k = matOf('#d81e1e'), mu = matOf('#ffcf1a'), tip = matOf('#e8e2d0');
  const caddy = new THREE.Group(); caddy.position.set(rnd(.35, .6), .81, rnd(-.08, .08)); caddy.rotation.y = rnd(-.5, .5); g.add(caddy);
  const tray = new THREE.Mesh(new Box(.42, .03, .18), matOf('#3a3a3e')); tray.position.y = .015; caddy.add(tray);
  for (const [x, mat, capM] of [[-.13, k, k], [0, mu, matOf('#d82a1a')]]) {
    const b = new THREE.Mesh(BOTTLE, mat); b.position.set(x, .13, 0); addOutline(b, .006); caddy.add(b);
    const c = new THREE.Mesh(CAP, capM); c.position.set(x, .26, 0); caddy.add(c); const n = new THREE.Mesh(NOZ, tip); n.position.set(x, .31, 0); caddy.add(n);
  }
  const disp = new THREE.Mesh(new Box(.13, .15, .1), chrome()); disp.position.set(.15, .1, 0); caddy.add(disp);
  const nap = new THREE.Mesh(new Box(.1, .04, .005), matOf('#ffffff')); nap.position.set(.15, .19, .04); nap.rotation.x = -.4; caddy.add(nap);
  if (ti % 2 === 0) { const bk = new THREE.Mesh(new Box(.26, .06, .17), matOf('#e8463a')); bk.position.set(rnd(-.8, -.5), .84, rnd(-.1, .2)); g.add(bk); for (let i = 0; i < 16; i++) { const f = new THREE.Mesh(new Box(.02, .02, .13), matOf('#f2c04a')); f.position.set(bk.position.x + rnd(-.09, .09), .89 + rnd(0, .03), bk.position.z + rnd(-.05, .05)); f.rotation.set(rnd(-.5, .5), rnd(0, 3), 0); g.add(f); } } // fries
  if (ti % 2) { const cup = new THREE.Mesh(new Cyl(.05, .038, .17, 14), matOf('#f6f2ea')); cup.position.set(-.55, .9, .12); addOutline(cup, .005); g.add(cup); const band = new THREE.Mesh(new Cyl(.048, .044, .06, 14), matOf('#2f8fd0')); band.position.set(-.55, .9, .12); band.scale.set(1.03, 1, 1.03); g.add(band); }
}
function bins(S) {
  const m = toon('#3f7a50'), lid = toon('#2a5236');
  for (const p of BINS) { const b = new THREE.Mesh(new Cyl(.36, .32, .95, 24), m); b.position.set(p.x, .48, p.z); b.castShadow = true; addOutline(b, .012); S.add(b); for (const y of [.2, .75]) { const r = new THREE.Mesh(new Cyl(.375, .37, .05, 24), lid); r.position.set(p.x, y, p.z); S.add(r); } const l = new THREE.Mesh(new Ball(.4, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), lid); l.scale.y = .45; l.position.set(p.x, .95, p.z); S.add(l); }
}
const PLANTERS = [[-11.6, -4.6], [6.9, -2.6], [17.6, -.6], [-1.6, -11.4], [-18, 1]];
function planters(S) {
  const box = [toon('#ffffff', { map: woodTex('#96663c') })], leaf = GREEN(), fl = ['#ff5a8a', '#ffd84a', '#ffffff', '#c86aff', '#ff7a3a'].map(matOf);
  for (const [x, z] of PLANTERS) {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new Box(2.4, .18, .06), box[0]); b.position.set(x, .12 + i * .19, z + s * .4); b.castShadow = true; addOutline(b, .008); S.add(b); const e = new THREE.Mesh(new Box(.06, .18, .8), box[0]); e.position.set(x + s * 1.18, .12 + i * .19, z); e.castShadow = true; S.add(e); }
    const soil = new THREE.Mesh(new Box(2.3, .1, .74), matOf('#3a2416')); soil.position.set(x, .5, z); S.add(soil);
    for (let i = 0; i < 95; i++) { const m = new THREE.Mesh(SPRIG, pick(leaf)), a = rnd(-1.1, 1.1); m.position.set(x + a, .58 + rnd(0, .34), z + rnd(-.38, .38)); m.scale.set(rnd(.8, 1.5), rnd(.5, 1), rnd(.8, 1.5)); m.rotation.y = rnd(0, 6); m.castShadow = i % 4 === 0; S.add(m); }
    for (let i = 0; i < 44; i++) { const m = new THREE.Mesh(PETAL, pick(fl)); m.position.set(x + rnd(-1.12, 1.12), .74 + rnd(0, .32), z + rnd(-.4, .42)); m.scale.setScalar(rnd(.8, 1.35)); S.add(m); }
  }
}

// ---------- people: no two alike, each on their own dinner loop ----------
const SKIN = ['#f2d0b6', '#e2b08a', '#c88a5e', '#a4683e', '#7a4a2a', '#5a341e', '#f6dcc8', '#b87a52'];
const HAIR = ['#1a1210', '#3a2418', '#6a4424', '#a8743a', '#d8b46a', '#8a8a8a', '#e8e4dc', '#b8442a', '#2a2a4a'];
const SHIRT = ['#d84a3a', '#2f6fb0', '#3a8a4a', '#e8b83a', '#7a4ab0', '#f2f0ea', '#222428', '#e87aa8', '#2bb3a8', '#ff8a2a', '#8a6a4a', '#4a5a6a'];
const PANTS = ['#2a3a5a', '#1e1e22', '#6a5a44', '#3a4a3a', '#8a7a6a', '#4a2a2a', '#5a6a8a'];
const HAIRDOS = ['short', 'bun', 'long', 'cap', 'afro', 'bald', 'pony', 'beanie', 'hat', 'buzz'];

function person(i) {
  const kid = i === 4 || i === 11, h = kid ? .62 : rnd(.9, 1.08), wide = rnd(.85, 1.25);
  const skin = toon(SKIN[i % SKIN.length]), shirtC = SHIRT[(i * 5) % SHIRT.length], shirt = toon(shirtC), pants = toon(PANTS[(i * 3) % PANTS.length]), hairC = HAIR[(i * 7) % HAIR.length], hair = toon(hairC), shoe = toon(pick(['#1a1a1a', '#f2f2f2', '#6a3a22', '#c84a3a']));
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); body.scale.set(wide * h, h, h);
  const hip = 0.92;
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .11, hip, 0); const l = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .62, 3, 8), pants); l.position.y = -.42; l.castShadow = true; g.add(l); const f = new THREE.Mesh(new Box(.11, .07, .22), shoe); f.position.set(0, -.86, .04); g.add(f); body.add(g); return g; });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.19, .36, 4, 10), shirt); torso.position.y = hip + .32; torso.scale.z = .72; torso.castShadow = true; addOutline(torso, .015); body.add(torso);
  if (i % 4 === 2) { const ap = new THREE.Mesh(new Box(.3, .4, .02), toon(pick(['#ffffff', '#e8463a', '#2a2a2a']))); ap.position.set(0, hip + .22, .145); body.add(ap); } // apron: off-shift cook
  const arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .25, hip + .55, 0); const a = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .46, 3, 8), i % 3 === 0 ? skin : shirt); a.position.y = -.27; g.add(a); const hd = new THREE.Mesh(new Ball(.055, 8, 6), skin); hd.position.y = -.55; g.add(hd); body.add(g); return g; });
  const head = new THREE.Group(); head.position.y = hip + .8; body.add(head);
  const sk = new THREE.Mesh(new Ball(.15, 14, 10), skin); sk.scale.set(1, 1.1, 1); sk.castShadow = true; addOutline(sk, .012); head.add(sk);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new Ball(.018, 6, 4), toon('#141014')); e.position.set(s * .055, .02, .135); head.add(e); }
  const nose = new THREE.Mesh(new Ball(.025, 6, 4), skin); nose.position.set(0, -.02, .15); head.add(nose);
  const style = HAIRDOS[i % HAIRDOS.length];
  const cap = (col, brim) => { const c = new THREE.Mesh(new Ball(.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(col)); c.position.y = .04; head.add(c); if (brim) { const b = new THREE.Mesh(new Cyl(brim, brim, .02, 16, 1, false, 0, brim > .2 ? Math.PI * 2 : Math.PI), toon(col)); b.position.set(0, .05, brim > .2 ? 0 : .05); if (brim <= .2) b.rotation.y = -Math.PI / 2; head.add(b); } };
  if (style === 'short') cap(hairC); else if (style === 'buzz') { const c = new THREE.Mesh(new Ball(.153, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), hair); c.position.y = .03; head.add(c); }
  else if (style === 'bun') { cap(hairC); const b = new THREE.Mesh(new Ball(.07, 8, 6), hair); b.position.set(0, .17, -.06); head.add(b); }
  else if (style === 'long') { cap(hairC); const b = new THREE.Mesh(new Box(.3, .32, .1), hair); b.position.set(0, -.08, -.1); head.add(b); }
  else if (style === 'pony') { cap(hairC); const b = new THREE.Mesh(new THREE.CapsuleGeometry(.04, .18, 3, 6), hair); b.position.set(0, -.02, -.17); b.rotation.x = .4; head.add(b); }
  else if (style === 'afro') { const a = new THREE.Mesh(new Ball(.22, 12, 10), hair); a.position.set(0, .09, -.03); head.add(a); }
  else if (style === 'cap') { cap(pick(['#c41a1a', '#1f4a8a', '#2a6a2a', '#e8b83a']), .12); }
  else if (style === 'beanie') { cap(pick(['#e86a2a', '#3a3a6a', '#c42a5a'])); const p = new THREE.Mesh(new Ball(.045, 6, 4), toon('#f2f2f2')); p.position.y = .2; head.add(p); }
  else if (style === 'hat') { cap('#6a4a2a', .26); }
  if (i % 5 === 3) { for (const s of [-1, 1]) { const g = new THREE.Mesh(new Box(.07, .04, .02), toon('#141414')); g.position.set(s * .055, .025, .15); head.add(g); } } // sunglasses at dusk: a choice
  // what they're carrying back to the table
  const tray = new THREE.Group(); tray.position.set(0, hip + .2, .3); tray.visible = false; body.add(tray);
  const tb = new THREE.Mesh(new Box(.32, .03, .22), toon(pick(['#c41a1a', '#2a7a3a', '#3a3a3e']))); tray.add(tb);
  const food = new THREE.Mesh(new Box(.16, .07, .1), toon(pick(['#f2e8d0', '#e8463a', '#ffcf40', '#a86a3a']))); food.position.set(-.05, .05, 0); tray.add(food);
  const cup = new THREE.Mesh(new Cyl(.04, .033, .14, 8), toon(pick(['#ffffff', '#d81e1e', '#2f6fb0']))); cup.position.set(.09, .08, 0); tray.add(cup);
  return { root, body, legs, arms, head, tray, h, kid };
}

// a routine: at least five stops, ending where it started so the loop is seamless
function routine(i, home, used) {
  const truckA = COURT_SPOTS[(i * 3) % COURT_SPOTS.length], truckB = COURT_SPOTS[(i * 7 + 2) % COURT_SPOTS.length];
  let seat; do { const T = TABLES[Math.floor(Math.random() * TABLES.length)], s = Math.random() < .5 ? -1 : 1; seat = { x: T.x + (Math.random() < .5 ? -.6 : .6), z: T.z + s * .78, face: s < 0 ? 0 : Math.PI, key: `${T.x},${T.z},${s},${Math.random() < .5}` }; } while (used.has(seat.key)); used.add(seat.key);
  const win = truckA.win, side = truckA.yaw === Math.PI / 2 ? V(1, 0, 0) : V(0, 0, 1), faceTruck = Math.atan2(truckA.pos.x - win.x, truckA.pos.z - win.z);
  const off = (i % 3 - 1) * .7, order = win.clone().addScaledVector(side, off), wait = win.clone().addScaledVector(side, off + 1.6).add(V(truckA.yaw === Math.PI / 2 ? 0 : Math.sign(-win.x) * 1.2, 0, truckA.yaw === Math.PI / 2 ? 1.2 : 0));
  const bin = BINS.reduce((a, b) => (b.distanceTo(V(seat.x, 0, seat.z)) < a.distanceTo(V(seat.x, 0, seat.z)) ? b : a)), binStand = bin.clone().add(V(0, 0, bin.z < 0 ? .8 : -.8));
  const browse = truckB.win.clone().add(V(truckB.yaw === Math.PI / 2 ? (i % 2 ? -1.8 : 1.8) : 0, 0, truckB.yaw === Math.PI / 2 ? .6 : (i % 2 ? -1.8 : 1.8)));
  const steps = [
    { at: home, act: 'idle', t: rnd(2, 6) },                                                    // 1. hang out at their spot (phone, chatting)
    { at: browse, act: 'read', t: rnd(3, 5), face: Math.atan2(truckB.pos.x - browse.x, truckB.pos.z - browse.z) }, // 2. read another truck's menu board, decide against it
    { at: order, act: 'order', t: rnd(3, 6), face: faceTruck },                                 // 3. order at the window
    { at: wait, act: 'wait', t: rnd(4, 7), face: faceTruck, then: 'food' },                     // 4. stand aside until the name gets called, pick up the tray
    { at: V(seat.x, 0, seat.z), act: 'sit', t: rnd(10, 16), face: seat.face },                  // 5. sit and eat
    { at: binStand, act: 'bin', t: 1.2, face: Math.atan2(bin.x - binStand.x, bin.z - binStand.z), then: 'nofood' }, // 6. bin the trash
  ];
  return steps; // and after the last stop, walk home: step 1 again
}
// walking from A to B without cutting through tables: along the aisles
function route(a, b) {
  const near = (v, arr) => arr.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p));
  const la = near(a.z, LANES_Z), lb = near(b.z, LANES_Z), pts = [V(a.x, 0, la)];
  if (la !== lb) { const xl = near((a.x + b.x) / 2, LANES_X); pts.push(V(xl, 0, la), V(xl, 0, lb)); }
  pts.push(V(b.x, 0, lb), b.clone());
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > .05);
}

function crowd(S) {
  const homes = [V(-19.5, 0, 10.8), V(-15, 0, 10.6), V(-4, 0, 10.9), V(3.5, 0, 10.8), V(-3.4, 0, 10.9), V(12, 0, 10.7), V(18.5, 0, 11), V(-20, 0, -2.4), V(20, 0, -2.6), V(-18.5, 0, 5.6), V(18.6, 0, 5.4), V(-11.5, 0, -10.6), V(11.6, 0, -10.6), V(-3.6, 0, -10.4), V(4, 0, -10.5), V(-17.6, 0, -6.4), V(17.4, 0, -6.2), V(-.2, 0, 11)];
  const used = new Set(), people = [];
  homes.forEach((home, i) => {
    const p = person(i); S.add(p.root);
    const steps = routine(i, home, used);
    const st = { i: Math.floor(Math.random() * steps.length), phase: 'do', t: rnd(0, steps[0].t), path: null, k: 0, yaw: rnd(0, 6), walk: rnd(0, 6), speed: (p.kid ? 1.25 : rnd(1.05, 1.45)) };
    // start somewhere sensible: at the stop they're on, already part-way through it
    const s0 = steps[st.i]; p.root.position.copy(s0.at); if (st.i >= 4) p.tray.visible = st.i === 4;
    p.update = (dt, t, all) => {
      const s = steps[st.i], pos = p.root.position;
      if (st.phase === 'walk') {
        const goal = st.path[st.k], d = V(goal.x - pos.x, 0, goal.z - pos.z), dist = d.length();
        // keep a polite distance from everyone else
        const push = V(0, 0, 0); for (const o of all) { if (o === p) continue; const q = o.root.position, dx = pos.x - q.x, dz = pos.z - q.z, dd = dx * dx + dz * dz; if (dd < .5 && dd > 1e-4) push.add(V(dx, 0, dz).multiplyScalar((.5 - dd) * 2.2)); }
        if (dist < .12) { if (++st.k >= st.path.length) { st.phase = 'do'; st.t = s.t; } }
        else { const v = d.multiplyScalar(Math.min(st.speed, dist * 4) / dist).add(push); pos.addScaledVector(v, dt); turn(Math.atan2(v.x, v.z), dt * 7); }
        st.walk += dt * st.speed * 6.5; const sw = Math.sin(st.walk) * .55;
        p.legs[0].rotation.x = sw; p.legs[1].rotation.x = -sw; p.arms[0].rotation.x = p.tray.visible ? -1.2 : -sw * .8; p.arms[1].rotation.x = p.tray.visible ? -1.2 : sw * .8;
        p.body.position.y = Math.abs(Math.cos(st.walk)) * .035; p.root.rotation.z = 0;
        return;
      }
      // doing the thing at this stop
      if (s.face !== undefined) turn(s.face, dt * 4);
      p.body.position.y = 0; for (const l of p.legs) l.rotation.x *= .8;
      if (s.act === 'sit') { p.body.position.y = -.42 * p.h; p.legs[0].rotation.x = p.legs[1].rotation.x = -1.45; const bite = Math.max(0, Math.sin(t * 1.3 + st.i * 2)) ; p.arms[0].rotation.x = -.9 - bite * 1.2; p.arms[1].rotation.x = -.7; p.head.rotation.x = .12 - bite * .1; }
      else if (s.act === 'order') { p.arms[0].rotation.x = -.3 + Math.sin(t * 5) * .25; p.arms[1].rotation.x = 0; p.head.rotation.x = -.15; }
      else if (s.act === 'read') { p.arms[0].rotation.x = p.arms[1].rotation.x = 0; p.head.rotation.x = -.2; p.head.rotation.y = Math.sin(t * .8) * .3; p.arms[1].rotation.z = -.2; }
      else if (s.act === 'idle') { p.arms[0].rotation.x = -1.3; p.arms[1].rotation.x = 0; p.head.rotation.x = .35; p.head.rotation.y = 0; } // eyes on the phone
      else { p.arms[0].rotation.x = p.tray.visible ? -1.2 : 0; p.arms[1].rotation.x = p.tray.visible ? -1.2 : 0; p.head.rotation.x = 0; p.head.rotation.y = Math.sin(t * .6 + st.i) * .4; }
      if ((st.t -= dt) <= 0) {
        if (s.then === 'food') p.tray.visible = true; if (s.then === 'nofood') p.tray.visible = false;
        p.head.rotation.set(0, 0, 0); p.arms[1].rotation.z = 0;
        st.i = (st.i + 1) % steps.length; st.phase = 'walk'; st.k = 0; st.path = route(pos.clone(), steps[st.i].at);
      }
    };
    const turn = (want, k) => { let d = want - st.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); st.yaw += d * Math.min(1, k); p.root.rotation.y = st.yaw; };
    people.push(p);
  });
  return people;
}
