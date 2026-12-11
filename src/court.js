// The title screen: a food truck court at dusk. Every truck parked around the edges with its window facing in,
// string lights sagging between poles, flower baskets, picnic tables (some bare wood, some white with the paint
// peeling off) with ketchup, mustard and napkins on them, and people working through a dinner routine on a loop.
import * as THREE from 'three';
import { toon, paint, addOutline, chrome } from './kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------- layout ----------
// trucks: five across the back (side-on, windows facing the camera), three down each side
export const COURT_SPOTS = [
  ...[-16, -8, 0, 8, 16].map(x => ({ pos: V(x, 0, -16.5), yaw: Math.PI / 2, win: V(x, 0, -12.6) })),
  ...[-8, 0, 8].map(z => ({ pos: V(-25, 0, z), yaw: Math.PI, win: V(-21.1, 0, z) })),
  ...[-8, 0, 8].map(z => ({ pos: V(25, 0, z), yaw: 0, win: V(21.1, 0, z) })),
];
const TABLES = []; for (const z of [-5, 3]) for (const x of [-12, -4, 4, 12]) TABLES.push({ x, z });
const LANES_Z = [-9.2, -1, 7.4], LANES_X = [-16, -8, 0, 8, 16];
const BINS = [V(-19, 0, -9.6), V(19, 0, -9.6), V(-8, 0, 9.4), V(8, 0, 9.4)];

export function buildCourt(envTex) {
  const S = new THREE.Scene(); S.background = new THREE.Color('#2a2440'); S.fog = new THREE.Fog('#2a2440', 34, 80); S.environment = envTex; S.environmentIntensity = .3;
  const sk = paint(16, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#141432'); gr.addColorStop(.55, '#4a3a6a'); gr.addColorStop(.8, '#c8687a'); gr.addColorStop(1, '#f2a46a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), new THREE.MeshBasicMaterial({ map: sk, side: THREE.BackSide, fog: false })); dome.position.y = -20; S.add(dome);

  // light: dusk sky, one moon key for shadows, warm pools under the string lights
  S.add(new THREE.HemisphereLight('#8a8ad8', '#3a2418', .75));
  const moon = new THREE.DirectionalLight('#c8d0ff', 1.1); moon.position.set(-18, 30, 20); moon.castShadow = true;
  Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 26, bottom: -26, far: 90 }); moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -.0005; moon.shadow.normalBias = .04; S.add(moon);
  for (const [x, z] of [[-12, -2], [12, -2], [0, -9], [0, 6]]) { const L = new THREE.PointLight('#ffb468', 26, 22, 1.6); L.position.set(x, 5.4, z); S.add(L); }

  ground(S); backdrop(S); stringLights(S); tables(S); bins(S); planters(S);
  const people = []; // the crowd (crowd(S)) is switched off for now
  let t = 0;
  return {
    scene: S,
    update(dt) { t += dt; for (const p of people) p.update(dt, t, people); },
    camera(cam, menuT) { const a = Math.sin(menuT * .07) * .12; cam.position.set(Math.sin(a) * 18, 3.5 + Math.sin(menuT * .11) * .2, 17 + Math.cos(a) * 1.2); cam.lookAt(-1.5 + Math.sin(menuT * .05) * 2.5, 2.6, -8); },
  };
}

// ---------- the ground: brick pavers in the court, cracked asphalt around it ----------
function ground(S) {
  const brick = paint(512, 512, (g, w, h) => {
    g.fillStyle = '#5a3a30'; g.fillRect(0, 0, w, h);
    const bw = 64, bh = 32;
    for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) {
      const x = c * bw + (r % 2 ? bw / 2 : 0), y = r * bh, k = rnd(.75, 1.1);
      g.fillStyle = `rgb(${150 * k | 0},${78 * k | 0},${58 * k | 0})`; g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      g.fillStyle = '#ffffff10'; g.fillRect(x + 2, y + 2, bw - 4, 4);
    }
    for (let i = 0; i < 26; i++) { const gr = g.createRadialGradient(rnd(0, w), rnd(0, h), 2, rnd(0, w), rnd(0, h), rnd(10, 40)); gr.addColorStop(0, '#0000003a'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 70; i++) { g.fillStyle = pick(['#e8d0a0', '#c84030', '#ffffff']); g.globalAlpha = .5; g.fillRect(rnd(0, w), rnd(0, h), 3, 2); } g.globalAlpha = 1; // dropped fries, ketchup, napkin scraps
  });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(11, 7);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(46, 30), new THREE.MeshStandardMaterial({ map: brick, roughness: .9 })); court.rotation.x = -Math.PI / 2; court.position.set(0, .01, -2); court.receiveShadow = true; S.add(court);
  const asph = paint(512, 512, (g, w, h) => { g.fillStyle = '#2c2a30'; g.fillRect(0, 0, w, h); for (let i = 0; i < 7000; i++) { const c = 30 + Math.random() * 28; g.fillStyle = `rgb(${c},${c},${c + 4})`; g.fillRect(rnd(0, w), rnd(0, h), 2, 2); } g.strokeStyle = '#151418'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); let x = rnd(0, w), y = rnd(0, h); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += rnd(-30, 30); y += rnd(-30, 30); g.lineTo(x, y); } g.stroke(); } });
  asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(10, 10);
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: asph, roughness: .95 })); lot.rotation.x = -Math.PI / 2; lot.receiveShadow = true; S.add(lot);
  // a concrete kerb round the bricks
  const kerbM = toon('#8a8680');
  for (const [x, z, w, d] of [[0, -17.05, 46.4, .4], [0, 13.05, 46.4, .4], [-23.05, -2, .4, 30.4], [23.05, -2, .4, 30.4]]) { const k = new THREE.Mesh(new THREE.BoxGeometry(w, .14, d), kerbM); k.position.set(x, .07, z); k.receiveShadow = true; S.add(k); }
}

// ---------- behind the trucks: a brick warehouse wall with a painted sign, lit windows, a water tower ----------
function backdrop(S) {
  const wallT = paint(1024, 256, (g, w, h) => {
    g.fillStyle = '#5a3028'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 * 10; x < w; x += 20) { const k = rnd(.8, 1.1); g.fillStyle = `rgb(${110 * k | 0},${52 * k | 0},${40 * k | 0})`; g.fillRect(x + 1, y + 1, 18, 6); }
    // a ghost sign, half faded
    g.globalAlpha = .28; g.fillStyle = '#e8dcc0'; g.font = '400 40px Bungee, Impact'; g.textAlign = 'center'; g.fillText('COLD STORAGE · ICE · BAIT', w / 2, 82); g.font = '400 22px Bungee, Impact'; g.fillText('EST. 1938 · SINCE BEFORE THE TRUCKS', w / 2, 122); g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { const x = 40 + i * 82; g.fillStyle = Math.random() < .55 ? '#ffc870' : '#1a1820'; g.fillRect(x, 160, 40, 56); g.fillStyle = '#2a1a18'; g.fillRect(x + 18, 160, 4, 56); g.fillRect(x, 186, 40, 4); }
  });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(96, 24), new THREE.MeshStandardMaterial({ map: wallT, roughness: .9, emissive: '#ffffff', emissiveMap: wallT, emissiveIntensity: .08, color: '#8a7a80' })); wall.position.set(0, 12, -34); S.add(wall);
  // water tower on the roof
  const wt = new THREE.Group(); wt.position.set(26, 24, -36); S.add(wt);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 4.5, 20), toon('#6a4a34')); tank.position.y = 4; wt.add(tank);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.3, 2, 20), toon('#3a2a22')); roof.position.y = 7.2; wt.add(roof);
  for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 4, 6), toon('#2a2a2a')); l.position.set(x, 0, z); wt.add(l); }
}

// ---------- string lights: poles round the court, strands sagging between them, flower baskets hung on the poles ----------
function stringLights(S) {
  const poles = [[-22.4, -12], [-22.4, 2], [-22.4, 12.4], [22.4, -12], [22.4, 2], [22.4, 12.4], [-8, 12.4], [8, 12.4], [-12, -12.2], [12, -12.2]].map(([x, z]) => V(x, 0, z));
  const poleM = toon('#2e2a28'), H = 6.2;
  for (const p of poles) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(.1, .14, H, 10), poleM); m.position.set(p.x, H / 2, p.z); m.castShadow = true; addOutline(m, .02); S.add(m);
    basket(S, p.x + (p.x > 0 ? -.55 : p.x < 0 ? .55 : 0), 3.6, p.z + (Math.abs(p.x) < 10 ? (p.z > 0 ? -.55 : .55) : 0));
  }
  const strands = [[0, 4], [1, 3], [2, 5], [0, 8], [1, 9], [2, 7], [8, 9], [6, 7], [0, 9], [3, 8], [1, 8], [4, 9], [6, 2], [7, 5], [6, 1], [7, 4]];
  const pts = [];
  const wireM = new THREE.LineBasicMaterial({ color: '#141014' });
  for (const [a, b] of strands) {
    const A = poles[a].clone().setY(H - .1), B = poles[b].clone().setY(H - .1), len = A.distanceTo(B), sag = .6 + len * .05, n = Math.round(len / .9);
    const line = [];
    for (let i = 0; i <= n; i++) { const u = i / n, p = A.clone().lerp(B, u); p.y -= Math.sin(u * Math.PI) * sag; line.push(p); if (i > 0 && i < n) pts.push(p.clone().add(V(0, -.14, 0))); }
    S.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), wireM));
  }
  // bulbs: one instanced mesh, a few warm colours, a couple dead ones like every real strand
  const geo = new THREE.SphereGeometry(.085, 8, 6), mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const bulbs = new THREE.InstancedMesh(geo, mat, pts.length), M = new THREE.Matrix4(), C = new THREE.Color();
  pts.forEach((p, i) => { M.makeTranslation(p.x, p.y, p.z); bulbs.setMatrixAt(i, M); const dead = Math.random() < .04; C.set(dead ? '#3a3020' : pick(['#ffd27a', '#ffd27a', '#ffb060', '#fff0c0', '#ff9a6a'])); if (!dead) C.multiplyScalar(1.7); bulbs.setColorAt(i, C); });
  S.add(bulbs);
}
function basket(S, x, y, z) {
  const g = new THREE.Group(); g.position.set(x, y, z); S.add(g);
  const weave = paint(128, 64, (c, w, h) => { c.fillStyle = '#6a4424'; c.fillRect(0, 0, w, h); c.strokeStyle = '#3a2410'; c.lineWidth = 2; for (let i = 0; i < w; i += 8) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 4, h); c.stroke(); } for (let j = 0; j < h; j += 6) { c.strokeStyle = j % 12 ? '#8a5a30' : '#3a2410'; c.beginPath(); c.moveTo(0, j); c.lineTo(w, j); c.stroke(); } });
  const pot = new THREE.Mesh(new THREE.SphereGeometry(.42, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), toon('#ffffff', { map: weave, side: THREE.DoubleSide })); g.add(pot);
  for (const a of [0, 2.1, 4.2]) { const ch = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, 1.1, 3), toon('#222')); ch.position.set(Math.cos(a) * .2, .5, Math.sin(a) * .2); ch.rotation.set(Math.sin(a) * .35, 0, -Math.cos(a) * .35); g.add(ch); }
  const cols = [['#ff4a7a', '#ffd84a'], ['#c84aff', '#ffffff'], ['#ff6a2a', '#ffe0a0'], ['#ff2a3a', '#ff9ac0']][Math.floor(Math.random() * 4)];
  const leaf = toon('#3a7a2a'), fl = [toon(cols[0]), toon(cols[1])], blob = new THREE.IcosahedronGeometry(.1, 0);
  for (let i = 0; i < 26; i++) { const a = Math.random() * 7, r = Math.random() * .4, m = new THREE.Mesh(blob, i % 3 ? fl[i % 2] : leaf); m.position.set(Math.cos(a) * r, .04 + Math.random() * .2, Math.sin(a) * r); m.scale.setScalar(rnd(.7, 1.4)); g.add(m); }
  // trailing ivy down the sides
  for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, len = rnd(.4, .9); for (let j = 0; j < 5; j++) { const m = new THREE.Mesh(blob, leaf); m.position.set(Math.cos(a) * .42, -j * len / 5, Math.sin(a) * .42); m.scale.setScalar(.65); g.add(m); } }
}

// ---------- picnic tables: bare wood, or white paint peeling back to the wood ----------
function woodTex(base) {
  return paint(256, 64, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(40,20,8,${rnd(.08, .25)})`; g.lineWidth = rnd(1, 2.5); g.beginPath(); const y = rnd(0, h); g.moveTo(0, y); g.bezierCurveTo(w * .3, y + rnd(-6, 6), w * .6, y + rnd(-6, 6), w, y + rnd(-4, 4)); g.stroke(); }
    for (let i = 0; i < 3; i++) { const x = rnd(20, w - 20), y = rnd(10, h - 10); g.strokeStyle = '#3a200c66'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, 7, 4, 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(x, y, 3, 2, 0, 0, 7); g.stroke(); } // knots
    g.fillStyle = '#1a1008'; for (const x of [8, w - 8]) for (const y of [h * .3, h * .7]) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); } // screws
  });
}
function peelTex() {
  return paint(256, 64, (g, w, h) => {
    const wood = woodTex('#8a6440').image; g.drawImage(wood, 0, 0, w, h);
    g.fillStyle = '#efece4'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${rnd(.02, .05)})`; g.fillRect(rnd(0, w), rnd(0, h), rnd(2, 8), 1); } // brush marks and grime
    // chips where the paint has given up: the wood shows through, with a darker lifted edge
    for (let i = 0; i < 14; i++) {
      const cx = rnd(0, w), cy = rnd(0, h), r = rnd(3, 14), n = 9; g.beginPath();
      for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, rr = r * rnd(.5, 1.2); g.lineTo(cx + Math.cos(a) * rr * 1.8, cy + Math.sin(a) * rr * .8); }
      g.closePath(); g.save(); g.clip(); g.drawImage(wood, 0, 0, w, h); g.restore(); g.strokeStyle = '#9a9488'; g.lineWidth = 1.5; g.stroke();
    }
    g.fillStyle = '#6a5a3a22'; g.fillRect(0, h - 6, w, 6);
  });
}
function tables(S) {
  const woodM = [toon('#ffffff', { map: woodTex('#9a6e44') }), toon('#ffffff', { map: woodTex('#7a5634') })], whiteM = toon('#ffffff', { map: peelTex() });
  const plank = new THREE.BoxGeometry(2.4, .06, .2), leg = new THREE.BoxGeometry(.09, .9, .14), benchLeg = new THREE.BoxGeometry(.08, .48, .1);
  TABLES.forEach((T, ti) => {
    const g = new THREE.Group(); g.position.set(T.x, 0, T.z); g.rotation.y = rnd(-.06, .06); S.add(g);
    const white = ti % 3 === 1 || ti === 6, m = white ? whiteM : woodM[ti % 2];
    for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(plank, m); p.position.set(rnd(-.02, .02), .78, -.33 + i * .22); p.castShadow = p.receiveShadow = true; g.add(p); }
    for (const s of [-1, 1]) { for (let i = 0; i < 2; i++) { const p = new THREE.Mesh(plank, m); p.position.set(0, .46, s * (.72 + i * .2)); p.castShadow = true; g.add(p); } }
    for (const x of [-.95, .95]) for (const s of [-1, 1]) { const l = new THREE.Mesh(leg, m); l.position.set(x, .4, s * .32); l.rotation.x = s * .55; g.add(l); const bl = new THREE.Mesh(benchLeg, m); bl.position.set(x, .22, s * .82); g.add(bl); }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(1.9, .08, .08), m); brace.position.set(0, .3, 0); g.add(brace);
    addOutline(g.children[0], .012);
    condiments(g, ti);
  });
}
// ketchup, mustard, a napkin dispenser, and sometimes the evidence of dinner
const BOTTLE = new THREE.CylinderGeometry(.045, .05, .2, 10), CAP = new THREE.ConeGeometry(.04, .07, 8), NOZ = new THREE.CylinderGeometry(.006, .012, .05, 6);
function condiments(g, ti) {
  const k = toon('#d81e1e'), mu = toon('#ffcf1a'), tip = toon('#e8e2d0');
  const caddy = new THREE.Group(); caddy.position.set(rnd(-.4, .4), .81, rnd(-.08, .08)); caddy.rotation.y = rnd(-.5, .5); g.add(caddy);
  const tray = new THREE.Mesh(new THREE.BoxGeometry(.42, .03, .18), toon('#3a3a3e')); tray.position.y = .015; caddy.add(tray);
  for (const [x, mat, capM] of [[-.13, k, k], [0, mu, toon('#d82a1a')]]) {
    const b = new THREE.Mesh(BOTTLE, mat); b.position.set(x, .13, 0); addOutline(b, .006); caddy.add(b);
    const c = new THREE.Mesh(CAP, capM); c.position.set(x, .26, 0); caddy.add(c); const n = new THREE.Mesh(NOZ, tip); n.position.set(x, .31, 0); caddy.add(n);
  }
  const disp = new THREE.Mesh(new THREE.BoxGeometry(.13, .15, .1), chrome()); disp.position.set(.15, .1, 0); caddy.add(disp);
  const nap = new THREE.Mesh(new THREE.BoxGeometry(.1, .04, .005), toon('#ffffff')); nap.position.set(.15, .19, .04); nap.rotation.x = -.4; caddy.add(nap);
  // a few tables have a basket of fries, a crumpled napkin, a smear
  if (ti % 2 === 0) { const bk = new THREE.Mesh(new THREE.BoxGeometry(.22, .05, .14), toon('#e8463a')); bk.position.set(rnd(-.9, -.6), .84, rnd(-.2, .2)); g.add(bk); for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.02, .02, .1), toon('#f2c04a')); f.position.set(bk.position.x + rnd(-.07, .07), .88, bk.position.z + rnd(-.04, .04)); f.rotation.set(rnd(-.4, .4), rnd(0, 3), 0); g.add(f); } }
  if (ti % 3 !== 2) { const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(.04, 0), toon('#f4f2ee')); cr.position.set(rnd(.5, .9), .83, rnd(-.25, .25)); g.add(cr); }
  if (ti % 4 === 1) { const sm = new THREE.Mesh(new THREE.CircleGeometry(.05, 10).rotateX(-Math.PI / 2), toon('#a81414')); sm.position.set(rnd(-.3, .3), .812, rnd(-.2, .2)); sm.scale.x = 1.8; g.add(sm); }
}
function bins(S) {
  const m = toon('#2f5a3a'), lid = toon('#22422a');
  for (const p of BINS) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.36, .32, .95, 14), m); b.position.set(p.x, .48, p.z); b.castShadow = true; addOutline(b, .015); S.add(b); const l = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .08, 14), lid); l.position.set(p.x, .99, p.z); S.add(l); }
}
function planters(S) {
  const box = toon('#6a4a30'), leaf = toon('#2e6a2a'), fl = ['#ff5a8a', '#ffd84a', '#ffffff', '#c86aff'].map(c => toon(c)), blob = new THREE.IcosahedronGeometry(.16, 0);
  for (const [x, z] of [[-22.2, -4], [-22.2, 5], [22.2, -4], [22.2, 5], [-14, 12.6], [14, 12.6], [0, 12.6]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x) > 20 ? .8 : 2.4, .55, Math.abs(x) > 20 ? 2.4 : .8), box); b.position.set(x, .28, z); b.castShadow = true; addOutline(b, .015); S.add(b);
    for (let i = 0; i < 20; i++) { const m = new THREE.Mesh(blob, i % 3 ? leaf : pick(fl)); const along = rnd(-1.05, 1.05); m.position.set(x + (Math.abs(x) > 20 ? rnd(-.3, .3) : along), .62 + rnd(0, .25), z + (Math.abs(x) > 20 ? along : rnd(-.3, .3))); m.scale.setScalar(rnd(.7, 1.3)); S.add(m); }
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
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .11, hip, 0); const l = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .62, 3, 8), pants); l.position.y = -.42; l.castShadow = true; g.add(l); const f = new THREE.Mesh(new THREE.BoxGeometry(.11, .07, .22), shoe); f.position.set(0, -.86, .04); g.add(f); body.add(g); return g; });
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.19, .36, 4, 10), shirt); torso.position.y = hip + .32; torso.scale.z = .72; torso.castShadow = true; addOutline(torso, .015); body.add(torso);
  if (i % 4 === 2) { const ap = new THREE.Mesh(new THREE.BoxGeometry(.3, .4, .02), toon(pick(['#ffffff', '#e8463a', '#2a2a2a']))); ap.position.set(0, hip + .22, .145); body.add(ap); } // apron: off-shift cook
  const arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .25, hip + .55, 0); const a = new THREE.Mesh(new THREE.CapsuleGeometry(.055, .46, 3, 8), i % 3 === 0 ? skin : shirt); a.position.y = -.27; g.add(a); const hd = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6), skin); hd.position.y = -.55; g.add(hd); body.add(g); return g; });
  const head = new THREE.Group(); head.position.y = hip + .8; body.add(head);
  const sk = new THREE.Mesh(new THREE.SphereGeometry(.15, 14, 10), skin); sk.scale.set(1, 1.1, 1); sk.castShadow = true; addOutline(sk, .012); head.add(sk);
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.018, 6, 4), toon('#141014')); e.position.set(s * .055, .02, .135); head.add(e); }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.025, 6, 4), skin); nose.position.set(0, -.02, .15); head.add(nose);
  const style = HAIRDOS[i % HAIRDOS.length];
  const cap = (col, brim) => { const c = new THREE.Mesh(new THREE.SphereGeometry(.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(col)); c.position.y = .04; head.add(c); if (brim) { const b = new THREE.Mesh(new THREE.CylinderGeometry(brim, brim, .02, 16, 1, false, 0, brim > .2 ? Math.PI * 2 : Math.PI), toon(col)); b.position.set(0, .05, brim > .2 ? 0 : .05); if (brim <= .2) b.rotation.y = -Math.PI / 2; head.add(b); } };
  if (style === 'short') cap(hairC); else if (style === 'buzz') { const c = new THREE.Mesh(new THREE.SphereGeometry(.153, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2.3), hair); c.position.y = .03; head.add(c); }
  else if (style === 'bun') { cap(hairC); const b = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), hair); b.position.set(0, .17, -.06); head.add(b); }
  else if (style === 'long') { cap(hairC); const b = new THREE.Mesh(new THREE.BoxGeometry(.3, .32, .1), hair); b.position.set(0, -.08, -.1); head.add(b); }
  else if (style === 'pony') { cap(hairC); const b = new THREE.Mesh(new THREE.CapsuleGeometry(.04, .18, 3, 6), hair); b.position.set(0, -.02, -.17); b.rotation.x = .4; head.add(b); }
  else if (style === 'afro') { const a = new THREE.Mesh(new THREE.SphereGeometry(.22, 12, 10), hair); a.position.set(0, .09, -.03); head.add(a); }
  else if (style === 'cap') { cap(pick(['#c41a1a', '#1f4a8a', '#2a6a2a', '#e8b83a']), .12); }
  else if (style === 'beanie') { cap(pick(['#e86a2a', '#3a3a6a', '#c42a5a'])); const p = new THREE.Mesh(new THREE.SphereGeometry(.045, 6, 4), toon('#f2f2f2')); p.position.y = .2; head.add(p); }
  else if (style === 'hat') { cap('#6a4a2a', .26); }
  if (i % 5 === 3) { for (const s of [-1, 1]) { const g = new THREE.Mesh(new THREE.BoxGeometry(.07, .04, .02), toon('#141414')); g.position.set(s * .055, .025, .15); head.add(g); } } // sunglasses at dusk: a choice
  // what they're carrying back to the table
  const tray = new THREE.Group(); tray.position.set(0, hip + .2, .3); tray.visible = false; body.add(tray);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(.32, .03, .22), toon(pick(['#c41a1a', '#2a7a3a', '#3a3a3e']))); tray.add(tb);
  const food = new THREE.Mesh(new THREE.BoxGeometry(.16, .07, .1), toon(pick(['#f2e8d0', '#e8463a', '#ffcf40', '#a86a3a']))); food.position.set(-.05, .05, 0); tray.add(food);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.04, .033, .14, 8), toon(pick(['#ffffff', '#d81e1e', '#2f6fb0']))); cup.position.set(.09, .08, 0); tray.add(cup);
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
