// CENTRAL SPORK: the big park in the middle of downtown Sloppy Junction, on a gold October afternoon.
// Towers all round, a stone wall with iron railings, and inside: a playground on wood chips (swings, a slide
// tower, a glider, a climbing wall), two tennis courts in a chain-link cage, a basketball court, the
// Gravy-Go-Round carousel, a sculpture garden, a classic brick comfort station with the drinking fountain
// between the doors, and a walking path that is anything but a loop: the Ramble wanders round the whole
// park and curls back on itself, the Pretzel Walk is a figure-eight through the middle, and the Mustard Mile
// runs straight in from the south gate under a row of lamps.
import { dropPanel } from '../chainlink.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, shapeQ, setShapeQuality } from '../shape.js';
import { withLeaves } from '../foliage.js';
import * as CANNON from 'cannon-es';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { sky } from './sky.js';
import { V, rnd, pick, words, grime, speckle, block, decal, keyLight, followLight, wear, fenceMat } from './lkit.js';
import { topple } from './school.js';
import { building } from './buildings.js';
import { surf } from './mats.js';
import { vendorCart } from '../vendor.js';
import { waterMaterial, bedTexture } from '../waterkit.js';
import { dressTower, dressBlock } from '../architecture.js';
import { pinata } from '../gags2.js';
import { plantTree } from '../trees.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const shadows = o => { o.traverse(m => m.isMesh && (m.castShadow = true)); return o; };
const WALL_X = 108, WALL_Z = 92; // the park wall, just past the soft edge of the arena

// ---------- where everything is (world x east, z south) ----------
const PG = { x: -70, z: -60, rx: 22, rz: 16 };          // playground, on wood chips
const TN = { x0: 52, x1: 96, z0: -80, z1: -44 };         // tennis cage (two courts)
const BB = { x: 72, z: 8, w: 30, d: 17 };               // basketball court
const CAR = { x: 0, z: -14, r: 7 };                     // the carousel
const PLZ = { x: 0, z: 34 };                            // fountain plaza in the Pretzel Walk's south lobe
const SCU = { x0: -98, x1: -44, z0: 0, z1: 50 };         // sculpture garden
const WC = { x: 36, z: 67, w: 10, d: 6 };               // comfort station, doors facing north
const GATES = [[-WALL_X, 28, 'x'], [-8, WALL_Z, 'z'], [4, -WALL_Z, 'z'], [WALL_X, -18, 'x']];

// the paths: control points, smoothed with a Catmull-Rom spline when drawn
const PATHS = {
  ramble: { w: 3.8, closed: false, pts: [[-112, 28], [-92, 36], [-96, 58], [-84, 78], [-58, 82], [-34, 72], [-6, 58], [20, 54], [38, 57], [58, 64], [78, 82], [96, 72], [98, 44], [95, 22], [97, -6], [96, -30], [84, -38], [60, -37], [44, -46], [42, -70], [30, -84], [6, -86], [-22, -80], [-42, -70], [-44, -44], [-60, -34], [-86, -30], [-98, -14], [-90, -2]] },
  pretzel: { w: 3.4, closed: true, pts: [[0, 12], [12, 4], [16, -10], [10, -26], [0, -30], [-10, -26], [-16, -10], [-12, 4], [0, 12], [12, 20], [15, 34], [8, 46], [0, 48], [-8, 46], [-15, 34], [-12, 20]] },
  mile: { w: 5, closed: false, pts: [[-8, 98], [-8, 76], [-6, 58], [-2, 50], [0, 48]] },
  west: { w: 3, closed: false, pts: [[-12, 4], [-30, 9], [-50, 15], [-70, 12], [-90, -2]] },
  east: { w: 3, closed: false, pts: [[12, 4], [32, 3], [56, 8]] },
  north: { w: 3, closed: false, pts: [[4, -98], [5, -86]] },
  eastGate: { w: 3, closed: false, pts: [[112, -18], [97, -16]] },
  tennis: { w: 2.6, closed: false, pts: [[74, -37.5], [74, -44]] },
};
for (const p of Object.values(PATHS)) p.curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => V(x, 0, z)), p.closed, 'centripetal');
const SAMPLES = Object.values(PATHS).flatMap(p => p.curve.getSpacedPoints(Math.ceil(p.curve.getLength() / 2)).map(v => [v.x, v.z, p.w]));
const nearPath = (x, z, pad = 0) => SAMPLES.some(([px, pz, w]) => (px - x) ** 2 + (pz - z) ** 2 < (w / 2 + pad) ** 2);
// keep-out zones for trees and lawn clutter
const ZONES = [
  (x, z) => ((x - PG.x) / (PG.rx + 3)) ** 2 + ((z - PG.z) / (PG.rz + 3)) ** 2 < 1,
  (x, z) => x > TN.x0 - 3 && x < TN.x1 + 3 && z > TN.z0 - 3 && z < TN.z1 + 3,
  (x, z) => Math.abs(x - BB.x) < BB.w / 2 + 4 && Math.abs(z - BB.z) < BB.d / 2 + 4,
  (x, z) => Math.hypot(x - CAR.x, z - CAR.z) < 20,
  (x, z) => Math.hypot(x - PLZ.x, z - PLZ.z) < 17,
  (x, z) => Math.abs(x - WC.x) < 11 && Math.abs(z - WC.z) < 8,
  (x, z) => Math.hypot(x - NUTS.x, z - NUTS.z) < 4,
];

// ---------- textures ----------
export function grassTex() { // turf up close: a dense mat of short blade strokes in a dozen greens, clover, a few bare specks
  return paint(512, 512, (c, w, h) => {
    c.fillStyle = '#58832f'; c.fillRect(0, 0, w, h);
    speckle(c, w, h, 9000, ['#4a7428', '#5f8a34', '#6a9a3a'], 3);
    const greens = ['#3e6a22', '#4a7a2a', '#5a8c32', '#6a9c3a', '#7aac44', '#86b44c', '#507e2c', '#94bc58', '#44702a'];
    for (let i = 0; i < 26000; i++) { // blades: short tapered strokes, mostly upright-ish in texture space so the lawn has a nap
      const x = Math.random() * w, y = Math.random() * h, a = -1.57 + (Math.random() - .5) * 1.4, L = 3 + Math.random() * 6;
      c.strokeStyle = greens[(Math.random() * greens.length) | 0]; c.globalAlpha = .55 + Math.random() * .45; c.lineWidth = .8 + Math.random() * 1.1;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + .3) * L * .5, y + Math.sin(a + .3) * L * .5, x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
      for (const dx of [-w, w]) if ((x + dx) > -10 && (x + dx) < w + 10) { c.beginPath(); c.moveTo(x + dx, y); c.lineTo(x + dx + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke(); }
    }
    c.globalAlpha = 1;
    for (let i = 0; i < 70; i++) { // clover clumps: little trefoils, a shade bluer
      const cx = Math.random() * w, cy = Math.random() * h;
      for (let k = 0; k < 9; k++) { const x = cx + (Math.random() - .5) * 22, y = cy + (Math.random() - .5) * 22; c.fillStyle = pick(['#4e8a3a', '#5a9a44', '#3e7a30']);
        for (let l = 0; l < 3; l++) { const a = l * 2.1 + Math.random(); c.beginPath(); c.arc(x + Math.cos(a) * 2, y + Math.sin(a) * 2, 2, 0, 7); c.fill(); } }
    }
    for (let i = 0; i < 90; i++) { c.fillStyle = `rgba(${pick(['120,95,60', '90,70,45'])},${rnd(.25, .5)})`; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(1, 2.5), rnd(.8, 1.6), rnd(0, 3), 0, 7); c.fill(); } // soil specks
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${pick(['200,150,60', '180,90,40', '220,180,80'])},${rnd(.3, .6)})`; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(2.5, 4.5), rnd(1.4, 2.6), rnd(0, 3), 0, 7); c.fill(); } // fallen leaves
    for (let i = 0; i < 12; i++) { c.fillStyle = pick(['#f4f0e0', '#f8e040']); const x = rnd(0, w), y = rnd(0, h); for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + Math.cos(k * 1.26) * 1.6, y + Math.sin(k * 1.26) * 1.6, 1.3, 0, 7); c.fill(); } c.fillStyle = '#e8b020'; c.beginPath(); c.arc(x, y, 1, 0, 7); c.fill(); } // daisies and buttercups
  });
}
// lawn-scale light and shade, so the tile never reads as a repeat: soft blobs of lush and of tired grass (used as an aoMap at repeat 1)
export function lawnMacro() {
  const t = paint(256, 256, (c, w, h) => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.filter = 'blur(10px)';
    for (let i = 0; i < 70; i++) { const v = Math.round(rnd(110, 235)); c.fillStyle = `rgba(${v},${v},${v},${rnd(.3, .7)})`; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(8, 30), rnd(6, 22), rnd(0, 3), 0, 7); c.fill(); }
    c.filter = 'none';
  });
  t.colorSpace = THREE.NoColorSpace; return t;
}
// one big transparent sheet over the lawn: every path, the wood chips, worn grass, the lawn stripes
function parkSheet() {
  const W = 2048, ppm = W / (WALL_X * 2), H = Math.round(WALL_Z * 2 * ppm), X = x => (x + WALL_X) * ppm, Z = z => (z + WALL_Z) * ppm;
  return paint(W, H, (c) => {
    c.clearRect(0, 0, W, H);
    // lawn-scale colour: lush dark patches under where the sprinklers overlap, tired yellow-green where they don't
    c.filter = 'blur(18px)';
    for (let i = 0; i < 140; i++) { c.fillStyle = pick(['rgba(40,80,20,.28)', 'rgba(30,60,18,.24)', 'rgba(170,170,70,.22)', 'rgba(150,140,60,.2)', 'rgba(110,160,50,.22)']); c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(3, 12) * ppm, rnd(2, 8) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    c.filter = 'none';
    // the Great Lawn: mowing stripes
    c.save(); c.beginPath(); c.ellipse(X(0), Z(-62), 34 * ppm, 20 * ppm, 0, 0, 7); c.clip();
    for (let k = -40; k < 40; k += 4) { c.fillStyle = k % 8 ? 'rgba(120,170,60,.22)' : 'rgba(40,70,20,.16)'; c.fillRect(X(k), Z(-90), 4 * ppm, 60 * ppm); } c.restore();
    // worn grass: desire lines and bald patches where people actually walk
    c.strokeStyle = 'rgba(140,110,70,.35)'; c.lineCap = 'round';
    for (const [a, b] of [[[-44, -44], [-30, -20]], [[60, -37], [40, -15]], [[20, 54], [10, 42]], [[-86, -30], [-80, -10]], [[42, -70], [20, -60]]]) { c.lineWidth = 1.4 * ppm; c.beginPath(); c.moveTo(X(a[0]), Z(a[1])); c.lineTo(X(b[0]), Z(b[1])); c.stroke(); }
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(150,120,80,${rnd(.12, .28)})`; c.beginPath(); c.ellipse(X(rnd(-100, 100)), Z(rnd(-86, 86)), rnd(1, 4) * ppm, rnd(.8, 3) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    // playground: wood chips inside a timber edge
    c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.ellipse(X(PG.x), Z(PG.z), PG.rx * ppm, PG.rz * ppm, 0, 0, 7); c.fill(); c.restore(); // a hole: the bark is its own mesh (build)
    c.strokeStyle = '#5a3a1e'; c.lineWidth = .45 * ppm; c.beginPath(); c.ellipse(X(PG.x), Z(PG.z), PG.rx * ppm, PG.rz * ppm, 0, 0, 7); c.stroke();
    // sculpture garden: crushed-granite floor
    c.fillStyle = 'rgba(200,184,150,.85)'; c.beginPath(); c.roundRect(X(SCU.x0 + 4), Z(SCU.z0 + 2), (SCU.x1 - SCU.x0 - 8) * ppm, (SCU.z1 - SCU.z0 - 6) * ppm, 6 * ppm); c.fill();
    c.save(); c.clip(); speckle(c, W, H, 9000, ['#d8c8a8', '#b8a888', '#e0d4b8', '#a89878'], 2); c.restore();
    // plaza paving round the fountain, and the carousel's apron
    for (const [x, z, r, col] of [[PLZ.x, PLZ.z, 11, '#c8bca8'], [CAR.x, CAR.z, 11.5, '#bdb2a0']]) {
      c.fillStyle = col; c.beginPath(); c.arc(X(x), Z(z), r * ppm, 0, 7); c.fill();
      c.strokeStyle = 'rgba(90,80,70,.4)'; c.lineWidth = 2; for (let k = 1; k < 6; k++) { c.beginPath(); c.arc(X(x), Z(z), r * ppm * k / 6, 0, 7); c.stroke(); }
      for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; c.beginPath(); c.moveTo(X(x) + Math.cos(a) * r * ppm * .33, Z(z) + Math.sin(a) * r * ppm * .33); c.lineTo(X(x) + Math.cos(a) * r * ppm, Z(z) + Math.sin(a) * r * ppm); c.stroke(); }
    }
    // the comfort station's apron
    c.fillStyle = '#bdb2a0'; c.fillRect(X(WC.x - 8), Z(WC.z - 7), 16 * ppm, 10 * ppm);
    // paths: a light kerb, then warm grey asphalt with grit, then a faint centre wear
    const stroke = (p, w, col) => { const pts = p.curve.getSpacedPoints(Math.ceil(p.curve.getLength() / 1.5)); c.strokeStyle = col; c.lineWidth = w * ppm; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((v, i) => c[i ? 'lineTo' : 'moveTo'](X(v.x), Z(v.z))); c.stroke(); };
    for (const p of Object.values(PATHS)) stroke(p, p.w + .7, '#c9c0ae');
    for (const p of Object.values(PATHS)) stroke(p, p.w, p === PATHS.mile ? '#a8a092' : '#878079');
    c.save(); c.globalCompositeOperation = 'source-atop'; speckle(c, W, H, 60000, ['rgba(0,0,0,.12)', 'rgba(255,255,255,.1)', 'rgba(60,50,40,.12)'], 2); c.restore();
    for (const p of Object.values(PATHS)) stroke(p, p.w * .35, 'rgba(255,255,255,.05)');
    // the Mustard Mile has a painted strip down the middle (the city's idea of whimsy)
    stroke(PATHS.mile, .35, 'rgba(232,180,40,.9)');
    // names stencilled where the paths meet
    const stamp = (s, x, z, r = 0) => { c.save(); c.translate(X(x), Z(z)); c.rotate(r); words(c, s, 0, 0, 1.1 * ppm, 'rgba(255,250,235,.75)', null, 'Rubik, Arial', 800); c.restore(); };
    stamp('THE RAMBLE', -96, 46, Math.PI / 2 - .3); stamp('PRETZEL WALK', 13, 30, Math.PI / 2); stamp('MUSTARD MILE', -8, 84, -Math.PI / 2); stamp('THE RAMBLE', 97, 0, Math.PI / 2);
    c.fillStyle = 'rgba(255,255,255,.7)'; for (const [x, z] of [[-8, 70], [-8, 66]]) { c.save(); c.translate(X(x), Z(z)); words(c, 'WALK', 0, 0, 1.2 * ppm, 'rgba(255,255,255,.75)', null, 'Rubik, Arial', 800); c.restore(); }
    grime(c, W, H, 5000, .05);
  });
}
export const AVE_X = WALL_X + 14, AVE_Z = WALL_Z + 14, AVE_LEN = 780; // the four avenues' centre lines; they run on to the end of the ground, and the far city's streets carry them on
// the city outside: sidewalk, kerb and a four-lane avenue on every side
function cityGround(g) {
  const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#58565a'; c.fillRect(0, 0, w, h); speckle(c, w, h, 7000, ['#646266', '#4a484c', '#706d70'], 2); for (let i = 0; i < 4; i++) { c.strokeStyle = 'rgba(15,15,18,.55)'; c.lineWidth = 2; c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 5; k++) c.lineTo(x += rnd(-30, 30), y += rnd(-30, 30)); c.stroke(); } });
  asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(90, 90);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), toon('#fff', { map: asph })); ground.rotation.x = -Math.PI / 2; ground.position.y = -.08; /* 1 cm under the lawn it showed through at a low angle: an 800 m sheet's depth isn't that exact */ ground.receiveShadow = true; g.add(ground);
  const walk = paint(128, 128, (c, w, h) => { c.fillStyle = '#b8b2a6'; c.fillRect(0, 0, w, h); speckle(c, w, h, 2500, ['#c4beb2', '#a8a296', '#bcb6aa'], 2); c.fillStyle = 'rgba(60,55,50,.35)'; c.fillRect(0, 0, w, 2); c.fillRect(0, 0, 2, h); grime(c, w, h, 120, .1); });
  walk.wrapS = walk.wrapT = THREE.RepeatWrapping;
  const road = paint(128, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#f2c230'; c.fillRect(w / 2 - 5, 0, 3, h); c.fillRect(w / 2 + 2, 0, 3, h); c.fillStyle = 'rgba(240,240,235,.8)'; for (let y = 0; y < h; y += 64) { c.fillRect(w * .25, y, 3, 34); c.fillRect(w * .75, y, 3, 34); } });
  road.wrapS = road.wrapT = THREE.RepeatWrapping;
  // pavements and lane lines stop at the kerb of a street they meet; one mesh of each for the whole neighbourhood
  const flat = (mat, y, order) => { const pos = [], uv = [], idx = []; return { quad(x0, z0, x1, z1, u) { const b = pos.length / 3; for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { pos.push(x, y, z); uv.push(...u(x, z)); } idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); },
    done() { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(idx); q.computeVertexNormals(); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; m.renderOrder = order; m.userData.ground = true; g.add(m); } }; };
  const W = flat(toon('#fff', { map: walk }), .015, 0), R = flat(new THREE.MeshToonMaterial({ map: road, transparent: true, depthWrite: false }), .02, 0), E = AVE_LEN / 2;
  for (const [a, b, hor] of [[AVE_X, AVE_Z, 1], [AVE_Z, AVE_X, 0]]) for (const s of [-1, 1]) for (const [p, q] of [[-E, -a - 8], [-a + 8, a - 8], [a + 8, E]]) {
    const put = (F, c, h, u) => hor ? F.quad(p, c - h, q, c + h, u) : F.quad(c - h, p, c + h, q, u);
    for (const o of [-11, 11]) put(W, s * (b + o), 3, (x, z) => [x / 3, z / 3]);
    put(R, s * b, 8, (x, z) => hor ? [(z - s * b) / 16 + .5, x / 24] : [(x - s * b) / 16 + .5, z / 24]);
  }
  W.done(); R.done();
}
// iron railings on a low granite wall, with gaps and pillars at the four gates
function parkWall(g) {
  const stone = paint(256, 128, (c, w, h) => { c.fillStyle = '#9a9488'; c.fillRect(0, 0, w, h); for (let y = 0, r = 0; y < h; y += 32, r++) for (let x = (r % 2) * -40; x < w; x += 80) { c.fillStyle = `rgba(${pick(['255,250,240', '0,0,0', '120,100,80'])},${rnd(.04, .14)})`; c.fillRect(x + 2, y + 2, 76, 28); } c.fillStyle = 'rgba(40,36,30,.5)'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 2); for (let y = 0, r = 0; y < h; y += 32, r++) for (let x = (r % 2) * -40; x < w; x += 80) c.fillRect(x, y, 2, 32); grime(c, w, h, 500, .14); });
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  const rail = paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#1c1e1c'; for (let x = 4; x < w; x += 16) { c.fillRect(x, 12, 3, h - 12); c.beginPath(); c.moveTo(x - 3, 14); c.lineTo(x + 1.5, 0); c.lineTo(x + 6, 14); c.fill(); } c.fillRect(0, 20, w, 4); c.fillRect(0, h - 14, w, 4); });
  rail.wrapS = THREE.RepeatWrapping;
  const capM = toon('#b4aea2'), pillarM = toon('#8a847a');
  const run = (x0, z0, x1, z1) => { // one straight stretch of wall between two points
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, yaw = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    const st = stone.clone(); st.repeat.set(L / 6, 1); st.needsUpdate = true;
    const w = new THREE.Mesh(new Box(L, .8, .6), toon('#fff', { map: st })); w.position.set(cx, .4, cz); w.rotation.y = yaw; w.castShadow = w.receiveShadow = true; addOutline(w, .02); g.add(w);
    const cap = new THREE.Mesh(new Box(L, .12, .75), capM); cap.position.set(cx, .86, cz); cap.rotation.y = yaw; g.add(cap);
    const rt = rail.clone(); rt.repeat.set(L / 2.2, 1); rt.needsUpdate = true;
    const r = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.5), new THREE.MeshBasicMaterial({ map: rt, transparent: true, alphaTest: .4, side: THREE.DoubleSide })); r.position.set(cx, 1.67, cz); r.rotation.y = yaw; g.add(r);
  };
  const pillar = (x, z) => { const p = PO(new THREE.Mesh(new Box(1.3, 2.8, 1.3), pillarM), x, 1.4, z); p.castShadow = true; addOutline(p, .03); g.add(p); g.add(PO(new THREE.Mesh(new Box(1.6, .3, 1.6), capM), x, 2.95, z));
    const glob = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d0').multiplyScalar(1.6) }); glob.userData.noBake = true; g.add(PO(new THREE.Mesh(new Ball(.38, 14, 10), glob), x, 3.5, z)); };
  // walk each side, leaving a 9 m gate where one is
  const sides = [[-WALL_X, -WALL_Z, WALL_X, -WALL_Z, 'z', -WALL_Z], [WALL_X, -WALL_Z, WALL_X, WALL_Z, 'x', WALL_X], [WALL_X, WALL_Z, -WALL_X, WALL_Z, 'z', WALL_Z], [-WALL_X, WALL_Z, -WALL_X, -WALL_Z, 'x', -WALL_X]];
  for (const [x0, z0, x1, z1, ax, at] of sides) {
    const gs = GATES.filter(([gx, gz, a]) => a === ax && (ax === 'z' ? gz === at : gx === at)).map(([gx, gz]) => ax === 'z' ? gx : gz);
    const along0 = ax === 'z' ? x0 : z0, along1 = ax === 'z' ? x1 : z1, dir = Math.sign(along1 - along0);
    let cur = along0; const cuts = gs.sort((a, b) => (a - b) * dir);
    const pt = a => ax === 'z' ? [a, at] : [at, a];
    for (const gc of cuts) { const a = gc - dir * 4.5, b = gc + dir * 4.5; run(...pt(cur), ...pt(a)); pillar(...pt(a)); pillar(...pt(b)); cur = b; }
    run(...pt(cur), ...pt(along1));
  }
  for (const [x, z] of [[-WALL_X, -WALL_Z], [WALL_X, -WALL_Z], [WALL_X, WALL_Z], [-WALL_X, WALL_Z]]) pillar(x, z);
  // the south gate gets the big iron arch with the park's name
  const arch = paint(1024, 192, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#1c1e1c'; c.lineWidth = 10; c.beginPath(); c.moveTo(20, h - 10); c.quadraticCurveTo(w / 2, -40, w - 20, h - 10); c.stroke(); c.lineWidth = 6; c.beginPath(); c.moveTo(60, h - 10); c.quadraticCurveTo(w / 2, 10, w - 60, h - 10); c.stroke();
    for (let i = 0; i < 18; i++) { const x = 60 + i * (w - 120) / 17; c.fillRect(x, h * .55, 4, h * .45); } words(c, 'CENTRAL SPORK', w / 2, h * .52, 70, '#e8c45a', '#1c1e1c'); });
  const am = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 1.8), new THREE.MeshBasicMaterial({ map: arch, transparent: true, alphaTest: .3, side: THREE.DoubleSide, color: new THREE.Color('#fff').multiplyScalar(.9) })); am.position.set(-8, 3.9, WALL_Z); g.add(am);
}

// ---------- the skyline: towers on every side, hazy with distance ----------
const TOWER_TEX = {};
function towerTex(kind) {
  return TOWER_TEX[kind] || (TOWER_TEX[kind] = paint(128, 256, (c, w, h) => {
    const [wall, glass, litP] = { glass: ['#4a6a88', '#8ab0cc', .12], brick: ['#a8745a', '#2a3440', .22], lime: ['#d8cdb4', '#3a4450', .18], dark: ['#3a3c44', '#5a7088', .3] }[kind];
    c.fillStyle = wall; c.fillRect(0, 0, w, h);
    const cols = kind === 'glass' ? 8 : 6, rows = 16, cw = w / cols, rh = h / rows;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const lit = Math.random() < litP; c.fillStyle = lit ? pick(['#ffd890', '#ffe8b8', '#f8c070']) : glass;
      if (kind === 'glass') c.fillRect(k * cw + 1, r * rh + 1, cw - 2, rh - 3); else c.fillRect(k * cw + cw * .22, r * rh + rh * .2, cw * .56, rh * .6);
      if (!lit) { c.fillStyle = 'rgba(255,230,190,.18)'; c.fillRect(k * cw + cw * .22, r * rh + rh * .2, cw * .2, rh * .6); }
    }
    if (kind === 'glass') { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, 'rgba(255,210,150,.35)'); gr.addColorStop(.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,190,120,.2)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); }
    grime(c, w, h, 300, .08);
  }));
}
function tower(g, x, z, w, d, h, kind, o = {}) {
  const t = towerTex(kind).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(Math.max(1, Math.round(w / 14)), Math.max(1, Math.round(h / 40))); t.needsUpdate = true;
  const roofM = toon('#5a5a60'), m = toon('#fff', { map: t });
  const b = PO(new THREE.Mesh(new Box(w, h, d), [m, m, roofM, roofM, m, m]), x, h / 2, z); b.rotation.y = o.yaw || 0; g.add(b);
  const TW = { glass: ['#4a6a88', '#c8d0d8'], brick: ['#a8745a', '#d8cdb4'], lime: ['#d8cdb4', '#f0e8d4'], dark: ['#3a3c44', '#8a8c94'] }[kind];
  const cpr = kind === 'glass' ? 8 : 6, rx = t.repeat.x, ry = t.repeat.y;
  dressTower(b, { w, h, d, colsW: rx * cpr, colsD: rx * cpr, floors: ry * 16, kind, wall: TW[0], trim: TW[1], crown: !o.setback });
  let top = h;
  if (o.setback) { const h2 = h * .25; const t2 = PO(new THREE.Mesh(new Box(w * .7, h2, d * .7), [m, m, roofM, roofM, m, m]), x, h + h2 / 2, z); t2.rotation.y = b.rotation.y; g.add(t2); top += h2;
    dressTower(t2, { w: w * .7, h: h2, d: d * .7, colsW: rx * cpr, colsD: rx * cpr, floors: Math.max(2, Math.round(ry * 4)), kind, wall: TW[0], trim: TW[1], base: false });
    const h3 = h * .1; g.add(PO(new THREE.Mesh(new Box(w * .42, h3, d * .42), toon('#d8cdb4')), x, top + h3 / 2, z)); top += h3; }
  if (o.spire) { g.add(PO(new THREE.Mesh(new Cone(w * .12, o.spire, 8), toon('#c8ccd0')), x, top + o.spire / 2, z)); const bl = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3a2a').multiplyScalar(3) }); bl.userData.noBake = true; g.add(PO(new THREE.Mesh(new Ball(.6, 8, 6), bl), x, top + o.spire, z)); (g.beacons || (g.beacons = [])).push(bl); }
  if (o.tank) { const tg = new THREE.Group(); tg.position.set(x + w * .2, top, z - d * .15); for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) tg.add(PO(new THREE.Mesh(new Box(.3, 3, .3), toon('#4a3a2a')), a * 1.4, 1.5, c * 1.4)); tg.add(PO(new THREE.Mesh(new Cyl(2.2, 2.2, 3.6, 14), toon('#7a5a3a')), 0, 4.8, 0), PO(new THREE.Mesh(new Cone(2.4, 1.4, 14), toon('#4a3a2a')), 0, 7.3, 0)); g.add(tg); }
  if (o.sign) { // a rooftop sign that faces the park
    const st = paint(512, 128, (c, ww, hh) => { c.fillStyle = o.sign[1]; c.fillRect(0, 0, ww, hh); words(c, o.sign[0], ww / 2, hh / 2, o.sign[0].length > 14 ? 40 : 56, o.sign[2], '#000'); });
    const sm = new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color('#fff').multiplyScalar(1.15), side: THREE.DoubleSide }); sm.userData.noBake = true;
    const face = V(-x, 0, -z).normalize(), sp = PO(new THREE.Mesh(new THREE.PlaneGeometry(w * .9, w * .225), sm), x + face.x * d * .3, top + w * .14, z + face.z * d * .3); sp.lookAt(0, top + w * .14, 0); g.add(sp);
  }
}
function skyline(g) {
  const kinds = ['glass', 'brick', 'lime', 'dark'];
  const signs = [['GRAVY TRAIN', '#1c2f55', '#ffd84a'], ['BANK OF BISCUITS', '#2a5a3a', '#f4ecd8'], ['SPUDCO', '#c4161c', '#fff'], ['FRY-COLA', '#c4161c', '#ffd84a'], ['WKRP... NO, WSPK 98.7', '#1a1a1a', '#ff8a3a'], ['HOTEL CONDIMENTAL', '#5a2a5a', '#ffd0ec']];
  let si = 0;
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * Math.PI * 2 + rnd(-.04, .04), sx = Math.cos(a), sz = Math.sin(a);
    // push each one out to just past the avenue, then a random way further, so the ring has depth
    const kx = (WALL_X + 52) / Math.max(.01, Math.abs(sx)), kz = (WALL_Z + 52) / Math.max(.01, Math.abs(sz)), k = Math.min(kx, kz) + rnd(0, 120);
    const w = rnd(18, 32), d = rnd(18, 30), clear = (v, a, q) => { const o = Math.abs(v) - a, r = 13.5 + q / 2; return Math.abs(o) < r ? Math.sign(v) * (a + (o < 0 ? -r : r)) : v; };
    const x = clear(sx * k, WALL_X + 14, w), z = clear(sz * k, WALL_Z + 14, d), h = rnd(36, 120) * (k > 220 ? 1.25 : 1); // never on an avenue: from the park's corners you look straight down them
    const big = i % 7 === 3;
    tower(g, x, z, w, d, big ? h * 1.4 : h, pick(kinds), { setback: big || Math.random() < .25, spire: big ? rnd(14, 30) : 0, tank: !big && Math.random() < .3, sign: Math.random() < .2 && si < signs.length ? signs[si++] : null, yaw: rnd(-.06, .06) });
  }
}
// the row of shops and walk-ups across the avenue: what you actually see over the wall
const SHOPS = [
  [['THE DAILY GRIND', 'COFFEE · SINCE 9AM-ISH', '#8a5a2a'], ['BAGEL & GOLIATH', 'BIG BAGELS · SMALL TALK', '#c4161c'], ['LOX POPULI', 'THE PEOPLE\'S FISH', '#1f6fb0']],
  [['THYME SQUARE DELI', 'OPEN 24/7 (ASK)', '#2a7a3a'], ['WOK THIS WAY', 'NOODLES · NO REFUNDS', '#c4161c'], ['PHO-NOMENAL', 'BROTH OF THE TOWN', '#e8a020']],
  [['GYRO SANDWICH', 'HERO OF THE PEOPLE', '#1c2f55'], ['CURRY FAVOUR', 'INDIAN · TAKEAWAY', '#e8a020'], ['DONUT WORRY', 'BE HOPPY', '#ff4fa3']],
  [['PIZZA MY HEART', 'BY THE SLICE', '#c4161c'], ['SEOUL FOOD', 'KOREAN BBQ', '#2a2a2a'], ['FOR LEASE', '', '#5a5258', 'lease']],
];
function avenueRow(g) {
  // these are only ever seen from across the avenue: build them with plain (unbevelled) boxes, a quarter of the triangles
  const q = shapeQ.name; setShapeQuality('low');
  try { avenueRow_(g); } finally { setShapeQuality(q); }
}
function avenueRow_(g) {
  const colors = ['#9a5a44', '#7a4a3a', '#b88a6a', '#c8bca6', '#6a5a4a', '#a8a090'];
  const off = 32; let k = 0;
  for (const [ax, s, yaw] of [['z', -1, 0], ['z', 1, Math.PI], ['x', 1, -Math.PI / 2], ['x', -1, Math.PI / 2]]) {
    const L = ax === 'z' ? WALL_X : WALL_Z, n = ax === 'z' ? 4 : 3, span = (L * 2) / n;
    for (let i = 0; i < n; i++) {
      const along = -L + span * (i + .5), w = span - 4, d = 14;
      const x = ax === 'z' ? along : s * (WALL_X + off + d / 2), z = ax === 'z' ? s * (WALL_Z + off + d / 2) : along;
      const row = SHOPS[k++ % SHOPS.length].map(([name, sub, col, state]) => ({ name, sub, col, state: state || 'open' }));
      building(g, { x, z, yaw, w, d, floors: 2 + (k % 3), winSpacing: 3.8, wall: k % 2 ? 'brick' : 'stucco', color: pick(colors), trim: '#e8e0cc', roof: '#4a4448', shops: row, crash: false, lit: .3, fireEscape: k % 2 ? -w / 4 : null, sideWindows: false, rooftop: true, tank: k % 3 === 0 });
    }
  }
}
// parked cars along the kerb outside the wall (no physics: out of reach)
function curbCars(g) {
  const cols = ['#f2c21c', '#f2c21c', '#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a'];
  const body = new Box(1.8, .75, 4.3), cab = new Box(1.6, .6, 2.1), wheel = new Cyl(.34, .34, .25, 12).rotateZ(Math.PI / 2), glass = toon('#2a3a48'), tyre = toon('#151515');
  for (const [hor, s] of [[1, -1], [1, 1], [0, -1], [0, 1]]) {
    const L = hor ? WALL_X : WALL_Z;
    for (let a = -L + 6; a < L - 6; a += rnd(6, 16)) {
      if (Math.random() < .35) continue;
      const col = pick(cols), grp = new THREE.Group(), lane = s * ((hor ? WALL_Z : WALL_X) + 7.2);
      grp.position.set(hor ? a : lane, .62, hor ? lane : a); grp.rotation.y = hor ? Math.PI / 2 : 0;
      grp.add(new THREE.Mesh(body, toon(col)), PO(new THREE.Mesh(cab, [toon(col), toon(col), toon(col), toon(col), glass, glass]), 0, .65, -.2));
      if (col === '#f2c21c') { grp.add(PO(new THREE.Mesh(new Box(.7, .25, .3), toon('#fff')), 0, 1.1, -.2)); }
      for (const [wx, wz] of [[-.85, 1.35], [.85, 1.35], [-.85, -1.35], [.85, -1.35]]) grp.add(PO(new THREE.Mesh(wheel, tyre), wx, -.32, wz));
      g.add(shadows(grp));
    }
  }
}

// ---------- trees, bushes, lamps, benches ----------
const LEAF = ['#4f7a2e', '#5d8a34', '#6a9a3a', '#c8a030', '#d89a2a', '#d0702a', '#b8442a', '#8a9a30'];
const barkM = toon('#5a4232'), leafM = toon('#fff', { vc: true });
// ---------- trees ----------
// Drawn the way an illustrator builds a storybook tree, not as a pile of faceted balls: a trunk that leans and curves
// and flares at the roots, limbs that fork off and actually carry the foliage, and a crown of soft cloud-like clumps,
// each sitting on a limb end, flat-bottomed, lit warm on top and cool and dark underneath and toward the middle.
// Three habits (round shade tree, tall columnar, wide umbrella), so a row of them never looks stamped.
const _tv = new THREE.Vector3();
// a tapered, curving limb: a tube along a curve whose radius eases from r0 to r1 (root flare at the base if asked)
function limb(pts, r0, r1, flare = 0, radial = 9, seg = 10) {
  const curve = new THREE.CatmullRomCurve3(pts), geo = new THREE.TubeGeometry(curve, seg, 1, radial, false), p = geo.attributes.position;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), r = THREE.MathUtils.lerp(r0, r1, Math.pow(t, .8)) * (1 + flare * Math.max(0, 1 - t * 7) ** 2);
    for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; _tv.fromBufferAttribute(p, k).sub(c).multiplyScalar(r * (1 + .06 * Math.sin(j * 2.1 + i))); p.setXYZ(k, c.x + _tv.x, c.y + _tv.y, c.z + _tv.z); }
  }
  geo.deleteAttribute('uv'); geo.computeVertexNormals(); return geo;
}
// one clump of foliage: a smooth sphere, squashed, its underside flattened like a painted cloud, its outline lumpy
function clump(r, cx, cy, cz, seed) {
  const geo = new THREE.SphereGeometry(r, 10, 7), p = geo.attributes.position;
  for (let k = 0; k < p.count; k++) {
    let x = p.getX(k), y = p.getY(k), z = p.getZ(k);
    const n = 1 + .13 * Math.sin(x / r * 2.7 + seed) * Math.cos(z / r * 2.3 - seed * .7) + .07 * Math.sin(y / r * 4.1 + x / r * 3 + seed * 1.3);
    x *= n; z *= n; y *= n * .9; if (y < -r * .45) y = -r * .45 + (y + r * .45) * .35; // flat-ish bottom
    p.setXYZ(k, x + cx, y + cy, z + cz);
  }
  geo.deleteAttribute('uv'); geo.computeVertexNormals(); return geo;
}
function treeShape(s, base) {
  const habit = pick(['round', 'round', 'tall', 'spread']), c0 = new THREE.Color(base), lean = V(rnd(-.25, .25), 0, rnd(-.25, .25));
  const hT = (habit === 'tall' ? rnd(3, 3.9) : habit === 'spread' ? rnd(2.2, 2.9) : rnd(2.4, 3.1)) * s;
  // the trunk: leans a little, bends back, flares at the roots
  const top = V(lean.x * s, hT, lean.z * s), mid = V(lean.x * .2 * s + rnd(-.15, .15) * s, hT * .5, lean.z * .2 * s + rnd(-.15, .15) * s);
  const wood = [limb([V(0, -.2, 0), mid, top], .3 * s, .17 * s, .9, 10, 12)];
  // limbs fork off the upper trunk toward where the clumps will sit
  const n = habit === 'tall' ? 4 : habit === 'spread' ? 6 : 5, lobes = [], a0 = rnd(0, 6.28);
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * 6.28 + rnd(-.35, .35), from = V(0, 0, 0).lerpVectors(mid, top, rnd(.35, .9));
    const reach = (habit === 'spread' ? rnd(1.4, 2) : habit === 'tall' ? rnd(.45, .8) : rnd(.8, 1.25)) * s, rise = (habit === 'spread' ? rnd(.5, 1) : habit === 'tall' ? rnd(1, 3) : rnd(.8, 1.7)) * s;
    const end = V(from.x + Math.cos(a) * reach, from.y + rise, from.z + Math.sin(a) * reach), knee = V(from.x + Math.cos(a) * reach * .45, from.y + rise * .65, from.z + Math.sin(a) * reach * .45);
    wood.push(limb([from, knee, end], .1 * s, .045 * s, 0, 7, 6));
    lobes.push([end, (habit === 'tall' ? rnd(1.05, 1.35) : habit === 'spread' ? rnd(1.2, 1.55) : rnd(1.15, 1.5)) * s]);
  }
  // smaller clumps tucked between the big ones, so the crown is one lumpy mass rather than a ring of caps
  for (let i = 0, m = lobes.length; i < m; i++) { const [pa, ra] = lobes[i], [pb, rb] = lobes[(i + 1) % m]; lobes.push([V(0, 0, 0).lerpVectors(pa, pb, .5).add(V(0, rnd(.2, .7) * s, 0)), (ra + rb) * rnd(.32, .42)]); }
  // the crown's own top clump (two stacked for the tall ones) and a filler in the middle so it reads as one mass
  lobes.push([V(top.x, top.y + (habit === 'spread' ? .9 : 1.5) * s, top.z), (habit === 'spread' ? 1.5 : 1.45) * s]);
  if (habit === 'tall') lobes.push([V(top.x + rnd(-.3, .3) * s, top.y + 3 * s, top.z + rnd(-.3, .3) * s), 1.1 * s]);
  const cm = lobes.reduce((a, [p]) => a.add(p), V(0, 0, 0)).multiplyScalar(1 / lobes.length);
  lobes.push([V(cm.x, cm.y - .1 * s, cm.z), (habit === 'spread' ? 1.7 : 1.35) * s]);
  // the clumps, coloured like a painting: warm sunlit tops, cool shadowed bellies, darker toward the heart of the crown
  const warm = c0.clone().lerp(new THREE.Color('#f2e27a'), .28).multiplyScalar(1.12), cool = c0.clone().lerp(new THREE.Color('#24405a'), .4).multiplyScalar(.76);
  let ymin = Infinity, ymax = -Infinity; for (const [p, r] of lobes) { ymin = Math.min(ymin, p.y - r); ymax = Math.max(ymax, p.y + r); }
  const crowns = lobes.map(([p, r], i) => {
    const geo = clump(r, p.x - top.x, p.y - top.y, p.z - top.z, i * 1.7 + rnd(0, 9)), pa = geo.attributes.position, na = geo.attributes.normal, col = [], c = new THREE.Color();
    for (let k = 0; k < pa.count; k++) {
      const wy = pa.getY(k) + top.y, h = (wy - ymin) / Math.max(.1, ymax - ymin), up = na.getY(k), dx = pa.getX(k) + top.x - cm.x, dz = pa.getZ(k) + top.z - cm.z, out = Math.min(1, Math.hypot(dx, wy - cm.y, dz) / (2.4 * s));
      c.copy(cool).lerp(c0, Math.min(1, h * 1.3)).lerp(warm, Math.max(0, up) * h * .9).multiplyScalar(.84 + .3 * out); col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo;
  });
  const crown = mergeGeometries(crowns); crown.computeBoundingBox();
  return { wood: mergeGeometries(wood), crown: withLeaves(crown, { count: Math.round(640 * s), size: .28 * s, up: .65, seed: Math.floor(rnd(0, 1e4)) }), top, hT };
}
export function tree(g, x, z, s = 1, leaf = pick(LEAF)) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rnd(0, 6.3);
  const T = treeShape(s, leaf), hT = T.hT;
  grp.add(new THREE.Mesh(T.wood, barkM));
  const crown = PO(new THREE.Mesh(T.crown, leafM), T.top.x, T.top.y, T.top.z); addOutline(crown, .035); grp.add(crown);
  shadows(grp);
  return topple(g, grp, .35 * s, 2.2 * s, .35 * s, { name: 'Park tree', mat: 'wood', points: 60, release: { mass: 380 * s },
    onRelease() { sfx.treeFall(grp.position, Math.min(1.3, s)); for (let i = 0; i < 22; i++) g.fx.emit('dust', grp.position.clone().add(V(rnd(-2, 2), (hT + 1) * 1, rnd(-2, 2))), { vel: V(rnd(-3, 3), rnd(-1, 2), rnd(-3, 3)), size: .35, grow: .5, life: 2.2, tint: leaf }); } });
}
// Which kind grows where in the park. Groves have a middle and a reach; near one, most trees are its kind, and the lawns between are mixed.
const GROVES = [['elm', -8, 72, 26], ['willow', 0, 34, 30], ['crab', 0, -14, 30], ['birch', -34, -46, 20], ['spruce', -96, -82, 34], ['pine', -20, -84, 26], ['jmaple', -70, 25, 34], ['ginkgo', 92, 40, 30], ['oak', 60, 40, 26], ['poplar', 100, -36, 22], ['maple', 34, -58, 28], ['birch', 66, 80, 20]];
function growsAt(x, z) {
  const near = GROVES.map(([k, gx, gz, r]) => [k, 1 - Math.hypot(x - gx, z - gz) / r]).filter(q => q[1] > 0).sort((a, b) => b[1] - a[1])[0];
  if (near && Math.random() < .45 + near[1] * .5) return near[0];
  if (Math.abs(x) > 88 || Math.abs(z) > 74) return pick(['plane', 'plane', 'ginkgo', 'spruce', 'poplar', 'pine']); // tall ones along the wall
  return pick(['maple', 'oak', 'elm', 'plane', 'maple', 'oak', 'birch', 'pine', 'ginkgo', 'willow']);
}
// bushes: no collider at all. A truck flattens them (leaves fly, they stay squashed) instead of being stopped
function bushGeos() {
  return [0, 1, 2].map(v => {
    const parts = [], base = new THREE.Color(['#3e6a2a', '#4a7a30', '#5a6a28'][v]);
    for (let i = 0; i < 5; i++) {
      const r = rnd(.45, .75), geo = new THREE.IcosahedronGeometry(r, 1), a = i / 5 * Math.PI * 2 + v, d = i ? rnd(.35, .6) : 0;
      geo.translate(Math.cos(a) * d, r * .7, Math.sin(a) * d);
      const p = geo.attributes.position, col = []; for (let k = 0; k < p.count; k++) { const cc = base.clone().multiplyScalar((.65 + .5 * Math.min(1, p.getY(k) / 1.2)) * rnd(.9, 1.1)); col.push(cc.r, cc.g, cc.b); }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); parts.push(geo);
    }
    const m = mergeGeometries(parts); m.computeVertexNormals(); return withLeaves(m, { count: 260, size: .17, up: .45, seed: v + 3 });
  });
}
function plantBushes(g, spots) {
  const geos = bushGeos(), groups = [[], [], []];
  spots.forEach(s => groups[Math.floor(Math.random() * 3)].push(s));
  g.bushes = [];
  groups.forEach((list, v) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geos[v], toon('#fff', { vc: true }), list.length); im.castShadow = true; im.receiveShadow = true;
    list.forEach((s, i) => { const b = { im, i, x: s[0], z: s[1], s: s[2], yaw: rnd(0, 6.3), flat: 0, t: 0 }; g.bushes.push(b); setBush(b); });
    g.add(im); (g.noBake || (g.noBake = [])).push(im);
  });
}
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
function setBush(b) {
  const k = b.flat, sy = b.s * (1 - .72 * k), sx = b.s * (1 + .3 * k);
  _bm.compose(_bp.set(b.x, 0, b.z), _bq.setFromAxisAngle(_up, b.yaw), _bs.set(sx, sy, sx)); b.im.setMatrixAt(b.i, _bm); b.im.instanceMatrix.needsUpdate = true;
}
function crushBushes(g, dt) {
  for (const t of g.trucks) {
    if (t.dead) continue; const p = t.body.position; if (p.y > 3) continue;
    for (const b of g.bushes) {
      if (b.flat || Math.abs(b.x - p.x) > 3 || Math.abs(b.z - p.z) > 3) continue;
      if ((b.x - p.x) ** 2 + (b.z - p.z) ** 2 > (1.5 + b.s * .7) ** 2) continue;
      b.flat = .01; b.t = 0; const at = V(b.x, .8, b.z), v = t.body.velocity;
      for (let i = 0; i < 12; i++) g.fx.emit('dust', at.clone().add(V(rnd(-.5, .5), rnd(0, .5), rnd(-.5, .5))), { vel: V(v.x * .25 + rnd(-2.5, 2.5), rnd(1.5, 4), v.z * .25 + rnd(-2.5, 2.5)), size: .22, grow: .3, life: 1.2, tint: pick(['#4a7a30', '#3e6a2a', '#6a9a3a', '#8a7a30']) });
      sfx.rustle(at, Math.min(1.2, Math.hypot(v.x, v.z) / 12));
      const f = g.fighters.find(ff => ff.truck === t); if (f?.human && Math.random() < .5) g.addScore(5, 'Topiary', at, f);
    }
  }
  for (const b of g.bushes) if (b.flat && b.flat < 1) { b.flat = Math.min(1, b.flat + dt * 5); setBush(b); }
}
// ---------- the squirrels' nut pile: a winter fund, guarded, badly ----------
// A heap of acorns and walnuts under a hand-lettered sign. Drive through it and the nuts go everywhere and the
// squirrels scatter up the nearest tree, chattering; give them a while and they come back down and pile it all up again.
const NUTS = { x: 28, z: 22 };
function squirrel(col = '#8a6a50') {
  const s = new THREE.Group(), fur = toon(col), belly = toon('#d8c4a8'), black = toon('#1a1210');
  const body = PO(new THREE.Mesh(new Ball(.16, 12, 9), fur), 0, .17, 0); body.scale.set(1, 1.25, 1.35); body.rotation.x = -.5;
  const chest = PO(new THREE.Mesh(new Ball(.1, 10, 8), belly), 0, .2, .1); chest.scale.set(1, 1.4, .8);
  const head = PO(new THREE.Mesh(new Ball(.1, 12, 9), fur), 0, .38, .12); head.scale.set(1, .95, 1.15);
  s.add(body, chest, head);
  for (const sx of [-1, 1]) {
    const ear = PO(new THREE.Mesh(new Cone(.035, .08, 6), fur), sx * .055, .48, .1); ear.rotation.z = -sx * .25; s.add(ear);
    s.add(PO(new THREE.Mesh(new Ball(.022, 8, 6), black), sx * .052, .4, .21));
    const paw = PO(new THREE.Mesh(new Ball(.035, 8, 6), fur), sx * .05, .24, .2); s.add(paw);
  }
  s.add(PO(new THREE.Mesh(new Ball(.018, 6, 5), black), 0, .37, .245)); // nose
  // the tail: a fat S-curve, the best part of any squirrel
  const curve = new THREE.CatmullRomCurve3([V(0, .1, -.18), V(0, .2, -.36), V(0, .45, -.38), V(0, .62, -.26), V(0, .66, -.12)]);
  const tail = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, .085, 8, false), fur); s.add(tail);
  const tip = PO(new THREE.Mesh(new Ball(.085, 8, 6), fur), 0, .66, -.12); s.add(tip);
  s.traverse(m => { if (m.isMesh) { m.castShadow = true; } }); addOutline(body, .012); addOutline(head, .012); addOutline(tail, .012);
  return s;
}
function nutPile(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp);
  // one acorn = a nut with a knobbly cap; walnuts are rounder and paler. Vertex-coloured so a single instanced mesh does both.
  const colour = (geo, c) => { const col = new THREE.Color(c), a = new Float32Array(geo.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([col.r, col.g, col.b], i); geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo; };
  const strip = geo => { for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k); return geo.index ? geo.toNonIndexed() : geo; };
  const acorn = mergeGeometries([strip(colour(new Ball(.07, 10, 8).scale(1, 1.3, 1), '#b07a3a')), strip(colour(new Ball(.074, 10, 6, 0, Math.PI * 2, 0, Math.PI * .5).translate(0, .045, 0), '#5a3c22')), strip(colour(new Cyl(.008, .012, .04, 5).translate(0, .1, 0), '#4a3018'))]);
  const N = 240, im = new THREE.InstancedMesh(acorn, toon('#fff', { vc: true }), N); im.castShadow = true; im.receiveShadow = true; grp.add(im);
  const tint = new THREE.Color(), nuts = [];
  for (let i = 0; i < N; i++) { // a heap: denser and higher in the middle
    const r = 1.25 * Math.sqrt(Math.random()), a = Math.random() * 6.283, h = .75 * (1 - r / 1.25) ** 1.3 + Math.random() * .05;
    const n = { home: V(Math.cos(a) * r, .06 + h, Math.sin(a) * r), p: V(), v: V(), rot: V(rnd(0, 6), rnd(0, 6), rnd(0, 6)), s: rnd(.8, 1.25) * (Math.random() < .25 ? 1.35 : 1) };
    n.p.copy(n.home); nuts.push(n);
    im.setColorAt(i, tint.setHSL(rnd(.06, .1), rnd(.35, .6), rnd(.55, 1)));
  }
  // the sign: a paint-stirrer post and a board, lettered by someone with paws
  const st = paint(256, 160, (c, w, h) => {
    c.fillStyle = '#c8a070'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 7) { c.fillStyle = 'rgba(90,60,30,.12)'; c.fillRect(0, y, w, 2); }
    words(c, 'NUT RESERVE', w / 2, 30, 28, '#5a2a14', null, '"Permanent Marker", "Comic Sans MS", cursive', 700);
    c.font = '700 17px "Comic Sans MS", cursive'; c.fillStyle = '#3a2010'; c.textAlign = 'center';
    c.fillText('PROPERTY OF THE SQUIRRELS', w / 2, 66); c.fillText('NO TRUCKS. NO TAKESIES.', w / 2, 90); c.fillText('WINTER FUND: 4,207', w / 2, 114);
    c.font = '700 13px "Comic Sans MS", cursive'; c.fillStyle = '#7a2a14'; c.fillText('(we counted)', w / 2, 138);
    grime(c, w, h, 160, .14);
  });
  const sign = new THREE.Group(); sign.position.set(-1.7, 0, .6); sign.rotation.y = .5; grp.add(sign);
  sign.add(PO(new THREE.Mesh(new Box(.08, 1.1, .06), toon('#7a5a3a')), 0, .55, 0));
  const board = PO(new THREE.Mesh(new Box(.9, .56, .04), [toon('#a07a50'), toon('#a07a50'), toon('#a07a50'), toon('#a07a50'), toon('#fff', { map: st }), toon('#a07a50')]), 0, 1.05, .04); board.rotation.z = .06; sign.add(board); addOutline(board, .015);
  shadows(sign);
  // three squirrels on duty: one on top of the heap with a nut, two on the lookout
  const sq = [[0, .8, 0, 2.6, '#8a6a50'], [1.3, 0, .5, -1.2, '#7a7a78'], [-.9, 0, -1.1, .4, '#9a6a44']].map(([sx, sy, sz, yaw, col]) => {
    const m = squirrel(col); m.position.set(sx, sy, sz); m.rotation.y = yaw; grp.add(m);
    return { m, home: V(sx, sy, sz), yaw, t: rnd(0, 6), run: null };
  });
  const nutInPaws = PO(new THREE.Mesh(acorn, toon('#fff', { vc: true })), 0, .26, .25); nutInPaws.scale.setScalar(.8); sq[0].m.add(nutInPaws);
  g.nutPile = { grp, im, nuts, sq, state: 'piled', t: 0, centre: V(x, 0, z) };
  setNuts(g.nutPile);
}
const _nm = new THREE.Matrix4(), _nq = new THREE.Quaternion(), _ne = new THREE.Euler(), _ns = new THREE.Vector3();
function setNuts(P) {
  P.nuts.forEach((n, i) => { _nm.compose(n.p, _nq.setFromEuler(_ne.set(n.rot.x, n.rot.y, n.rot.z)), _ns.setScalar(n.s)); P.im.setMatrixAt(i, _nm); });
  P.im.instanceMatrix.needsUpdate = true;
}
function updateNuts(g, dt) {
  const P = g.nutPile; if (!P) return; P.t += dt;
  if (P.state === 'piled') {
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, v = t.body.velocity, dx = p.x - P.centre.x, dz = p.z - P.centre.z;
      if (dx * dx + dz * dz > 2.6 * 2.6 || p.y > 3) continue;
      P.state = 'flying'; P.t = 0; const sp = Math.hypot(v.x, v.z);
      for (const n of P.nuts) { // spray outward from the truck, carried along by it
        const ox = n.p.x - dx * .3, oz = n.p.z - dz * .3, d = Math.hypot(ox, oz) || 1;
        n.v.set(ox / d * rnd(1.5, 4) + v.x * rnd(.3, .7), rnd(2, 5 + sp * .15), oz / d * rnd(1.5, 4) + v.z * rnd(.3, .7)); n.spin = rnd(4, 14);
      }
      for (const s of P.sq) { const a = Math.atan2(s.home.x, s.home.z) + rnd(-.6, .6); s.run = { dir: V(Math.sin(a), 0, Math.cos(a)), hop: 0 }; }
      sfx.crunch(.6, V(P.centre.x, .5, P.centre.z));
      for (let i = 0; i < 10; i++) g.fx.emit('dust', V(P.centre.x + rnd(-1, 1), .4, P.centre.z + rnd(-1, 1)), { vel: V(rnd(-2, 2), rnd(1, 3), rnd(-2, 2)), size: .25, grow: .4, life: 1, tint: '#8a6a40' });
      const f = g.fighters.find(ff => ff.truck === t); if (f?.human) g.addScore(15, 'NUT HEIST', V(P.centre.x, 1.5, P.centre.z), f);
      break;
    }
  }
  if (P.state === 'flying') {
    let moving = 0;
    for (const n of P.nuts) {
      if (n.v.lengthSq() < .01 && n.p.y <= .07) continue; moving++;
      n.v.y -= 18 * dt; n.p.addScaledVector(n.v, dt); n.rot.x += n.spin * dt; n.rot.z += n.spin * .7 * dt;
      if (n.p.y < .06) { n.p.y = .06; n.v.y *= -.35; n.v.x *= .6; n.v.z *= .6; n.spin *= .6; if (Math.abs(n.v.y) < .6) { n.v.set(0, 0, 0); n.rot.x = 1.57 * Math.round(n.rot.x / 1.57); } }
    }
    setNuts(P);
    if (P.t > 9) { P.state = 'regather'; P.t = 0; for (const n of P.nuts) n.from = n.p.clone(); }
  }
  if (P.state === 'regather') { // the squirrels put it all back, a nut at a time (in practice: all at once, slowly)
    const k = Math.min(1, P.t / 14), e = k * k * (3 - 2 * k);
    for (const n of P.nuts) { n.p.lerpVectors(n.from, n.home, e); n.p.y += Math.sin(e * Math.PI) * .3; }
    setNuts(P); if (k >= 1) { P.state = 'piled'; }
  }
  // squirrels: twitch and look around when idle; bolt in hops when the pile goes up, then come home
  for (const s of P.sq) {
    s.t += dt; const m = s.m;
    if (s.run && P.state === 'flying') {
      s.run.hop += dt * 9; const sp = P.t < 2.5 ? 5 : 0; m.position.addScaledVector(s.run.dir, sp * dt); m.position.y = s.home.y * Math.max(0, 1 - P.t * 3) + Math.abs(Math.sin(s.run.hop)) * .25 * (sp ? 1 : 0);
      m.rotation.y = Math.atan2(s.run.dir.x, s.run.dir.z); if (!sp) m.rotation.y += Math.sin(s.t * 7) * .4;
    } else if (s.run && P.state !== 'flying') {
      const to = s.home.clone().sub(m.position); to.y = 0; const d = to.length();
      if (d < .1) { s.run = null; m.position.copy(s.home); m.rotation.y = s.yaw; }
      else { to.normalize(); m.position.addScaledVector(to, Math.min(d, 2.2 * dt)); m.position.y = Math.abs(Math.sin(s.t * 9)) * .15 + (d < .6 ? s.home.y * (1 - d / .6) : 0); m.rotation.y = Math.atan2(to.x, to.z); }
    } else { // idle: the head-flick, tail-twitch business
      m.rotation.y = s.yaw + (Math.sin(s.t * 1.3) > .7 ? Math.sin(s.t * 13) * .25 : 0);
      m.position.y = s.home.y + (Math.sin(s.t * 2.1) > .93 ? .06 : 0);
    }
  }
}
// park lamp: a black iron post with an acorn globe. Knock it and it goes over, and the globe shatters
export function parkLamp(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const iron = toon('#1c1e1c');
  grp.add(PO(new THREE.Mesh(new Cyl(.2, .26, .6, 10), iron), 0, .3, 0), PO(new THREE.Mesh(new Cyl(.07, .1, 3.6, 8), iron), 0, 2.3, 0), PO(new THREE.Mesh(new Cyl(.16, .1, .25, 10), iron), 0, 4.1, 0));
  const gm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0c8').multiplyScalar(1.5) }); gm.userData.noBake = true;
  const globe = PO(new THREE.Mesh(new Ball(.3, 14, 10), gm), 0, 4.48, 0); globe.scale.y = 1.25; grp.add(globe);
  grp.add(PO(new THREE.Mesh(new Cone(.18, .3, 10), iron), 0, 4.98, 0));
  shadows(grp);
  return topple(g, grp, .16, 2.3, .16, { name: 'Park lamp', points: 40, release: { mass: 90 }, keep: [globe],
    onRelease() { const top = grp.localToWorld(V(0, 4.4, 0)); sfx.glass(top); globe.visible = false; for (let i = 0; i < 14; i++) g.fx.chunk(top, V(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), true); g.fx.sparks(top, 8); } });
}
// walk along a path, calling fn(x, z, yaw toward the path, side) every `every` metres, `off` metres to one side
function alongPath(path, every, off, fn, { both = false, from = 0, to = 1 } = {}) {
  const c = path.curve, L = c.getLength(), n = Math.floor(L * (to - from) / every);
  for (let i = 0; i <= n; i++) {
    const u = from + (to - from) * (i / Math.max(1, n)), p = c.getPointAt(u), t = c.getTangentAt(u), nx = -t.z, nz = t.x;
    for (const s of both ? [-1, 1] : [i % 2 ? 1 : -1]) { const x = p.x + nx * off * s, z = p.z + nz * off * s; fn(x, z, Math.atan2(-nx * s, -nz * s), s, i); }
  }
}

// ---------- the playground ----------
const steel = c => toon(c);
function swingset(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const frame = steel('#2f6fb0'), chain = toon('#9a9a9a'), H = 2.7;
  for (const sx of [-3.2, 3.2]) for (const s of [-1, 1]) { const leg = PO(new THREE.Mesh(new Cyl(.06, .06, Math.hypot(H, 1.4), 8), frame), sx, H / 2, s * .7); leg.rotation.x = -s * Math.atan2(1.4, H); grp.add(leg); }
  grp.add(PO(new THREE.Mesh(new Cyl(.07, .07, 6.8, 10).rotateZ(Math.PI / 2), frame), 0, H, 0));
  const pivots = [];
  [[-2, 'belt'], [0, 'belt'], [2, 'bucket']].forEach(([sx, kind]) => {
    const pv = new THREE.Group(); pv.position.set(sx, H - .05, 0); grp.add(pv);
    for (const s of [-1, 1]) pv.add(PO(new THREE.Mesh(new Cyl(.015, .015, 2.05, 4), chain), s * .24, -1.02, 0));
    if (kind === 'belt') pv.add(PO(new THREE.Mesh(new Box(.6, .05, .22), toon('#1a1a1a')), 0, -2.08, 0));
    else { const b = PO(new THREE.Mesh(new Cyl(.26, .2, .34, 12, 1, true), toon('#e8a020')), 0, -2.0, 0); b.material.side = THREE.DoubleSide; pv.add(b); }
    pivots.push(pv); (g.swings || (g.swings = [])).push({ pv, a: rnd(-.1, .1), v: 0, L: 2.05, axis: 'x' });
  });
  shadows(grp);
  return topple(g, grp, 3.3, 1.35, .35, { name: 'Swing set', points: 150, release: { mass: 160 }, keep: pivots, onRelease() { g.say('Swing set down! Recess is cancelled.'); sfx.crunch(1, grp.position); } });
}
function slideTower(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const post = toon('#2a8a4a'), deckY = 1.8;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) grp.add(PO(new THREE.Mesh(new Cyl(.08, .08, 3.8, 8), post), a * 1, 1.9, b * 1));
  grp.add(PO(new THREE.Mesh(new Box(2.1, .12, 2.1), toon('#4a4a4a')), 0, deckY, 0));
  const roof = PO(new THREE.Mesh(new Cone(1.75, 1.1, 4), toon('#c4161c')), 0, 4.3, 0); roof.rotation.y = Math.PI / 4; addOutline(roof, .03); grp.add(roof);
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.05, .8, 2), toon('#e8a020')), s * 1.02, deckY + .45, 0)); // side panels
  grp.add(PO(new THREE.Mesh(new Box(2, .8, .05), toon('#e8a020')), 0, deckY + .45, -1.02));
  // ladder at the back, slide out the front: a yellow tube-chute with lips
  for (const s of [-1, 1]) { const r = PO(new THREE.Mesh(new Cyl(.04, .04, 2.2, 6), post), s * .35, .95, -1.6); r.rotation.x = .3; grp.add(r); }
  for (let k = 0; k < 5; k++) grp.add(PO(new THREE.Mesh(new Cyl(.03, .03, .7, 6).rotateZ(Math.PI / 2), post), 0, .25 + k * .37, -1.95 + k * .14));
  const len = 4.2, ang = Math.atan2(deckY - .4, len - .6);
  const chute = PO(new THREE.Mesh(new Box(.75, .06, len), toon('#ffd21a')), 0, deckY / 2 + .2, 1 + len / 2 * Math.cos(ang)); chute.rotation.x = ang; addOutline(chute, .02); grp.add(chute);
  for (const s of [-1, 1]) { const lip = PO(new THREE.Mesh(new Box(.06, .28, len), toon('#ffd21a')), s * .38, deckY / 2 + .32, 1 + len / 2 * Math.cos(ang)); lip.rotation.x = ang; grp.add(lip); }
  const sign = paint(256, 96, (c, w, h) => { c.fillStyle = '#2a8a4a'; c.fillRect(0, 0, w, h); words(c, 'FRY-SLIDE', w / 2, h / 2, 40, '#ffd21a', '#1a1a1a'); });
  grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.6, .6), toon('#fff', { map: sign })), 0, deckY + .55, 1.04));
  shadows(grp);
  return topple(g, grp, 1.1, 1.5, 1.1, { name: 'Slide tower', points: 200, release: { mass: 320 }, onRelease() { g.say('The slide tower is coming down!'); sfx.crunch(1.2, grp.position); } });
}
function glider(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const frame = steel('#c4161c'), H = 2.3;
  for (const sx of [-1.1, 1.1]) for (const s of [-1, 1]) { const leg = PO(new THREE.Mesh(new Cyl(.06, .06, Math.hypot(H, .9), 8), frame), sx, H / 2, s * .45); leg.rotation.x = -s * Math.atan2(.9, H); grp.add(leg); }
  grp.add(PO(new THREE.Mesh(new Cyl(.07, .07, 2.4, 10).rotateZ(Math.PI / 2), frame), 0, H, 0));
  const pv = new THREE.Group(); pv.position.set(0, H, 0); grp.add(pv);
  for (const sx of [-.85, .85]) for (const s of [-1, 1]) { const arm = PO(new THREE.Mesh(new Cyl(.03, .03, 1.75, 6), toon('#9a9a9a')), sx, -.88, s * .5); arm.rotation.x = -s * .55; pv.add(arm); }
  pv.add(PO(new THREE.Mesh(new Box(1.8, .06, 1.9), toon('#ffd21a')), 0, -1.65, 0)); // the footplate
  for (const s of [-1, 1]) { pv.add(PO(new THREE.Mesh(new Box(1.6, .06, .4), toon('#2f6fb0')), 0, -1.3, s * .72), PO(new THREE.Mesh(new Box(1.6, .5, .05), toon('#2f6fb0')), 0, -1.05, s * .92)); }
  (g.swings || (g.swings = [])).push({ pv, a: 0, v: rnd(-.2, .2), L: 1.7, axis: 'z' });
  shadows(grp);
  return topple(g, grp, 1.2, 1.15, .55, { name: 'Glider swing', points: 120, release: { mass: 120 }, keep: [pv] });
}
function climbingWall(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const face = paint(256, 192, (c, w, h) => { c.fillStyle = '#2f6fb0'; c.fillRect(0, 0, w, h); speckle(c, w, h, 2500, ['#3a7ac0', '#2a62a0', '#4a8ad0'], 3); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 2; for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } words(c, 'SUMMIT', w / 2, 18, 18, '#ffd21a', '#1a1a1a'); });
  const panel = PO(new THREE.Mesh(new Box(4, 3.2, .18), [toon('#2a5a90'), toon('#2a5a90'), toon('#2a5a90'), toon('#2a5a90'), toon('#fff', { map: face }), toon('#2a5a90')]), 0, 1.6, 0); panel.rotation.x = -.18; addOutline(panel, .025); grp.add(panel);
  const cols = ['#ff3a3a', '#ffd21a', '#3aff7a', '#ff7ad0', '#ffffff', '#ff8a1a'];
  for (let i = 0; i < 26; i++) { const hx = rnd(-1.8, 1.8), hy = rnd(.3, 3), hold = PO(new THREE.Mesh(new THREE.DodecahedronGeometry(rnd(.06, .12), 0), toon(pick(cols))), hx, hy, .14 + hy * .18); hold.scale.z = .6; grp.add(hold); }
  for (const s of [-1, 1]) { const st = PO(new THREE.Mesh(new Box(.12, 3.2, .12), toon('#555')), s * 1.8, 1.55, -.7); st.rotation.x = .3; grp.add(st); }
  shadows(grp);
  return topple(g, grp, 2, 1.6, .5, { name: 'Climbing wall', points: 150, release: { mass: 200 } });
}
function springRider(g, x, z) { // Frankie the hot dog, on a big spring
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rnd(0, 6);
  for (let k = 0; k < 5; k++) grp.add(PO(new THREE.Mesh(new THREE.TorusGeometry(.16, .035, 6, 14).rotateX(Math.PI / 2), toon('#888')), 0, .1 + k * .1, 0));
  const top = new THREE.Group(); top.position.y = .6; grp.add(top);
  top.add(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.24, .9, 6, 12).rotateZ(Math.PI / 2), toon('#e8b070')), 0, .2, 0)); // bun
  top.add(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.15, 1.15, 6, 12).rotateZ(Math.PI / 2), toon('#c45a3a')), 0, .38, 0)); // frank
  top.add(PO(new THREE.Mesh(new Box(1.1, .02, .06), toon('#ffd21a')), 0, .54, 0)); // mustard
  for (const s of [-1, 1]) top.add(PO(new THREE.Mesh(new Ball(.05, 8, 6), toon('#111')), .6, .46, s * .07));
  top.add(PO(new THREE.Mesh(new Cyl(.02, .02, .4, 6).rotateX(Math.PI / 2), toon('#333')), .35, .6, 0));
  (g.riders || (g.riders = [])).push({ top, a: 0, v: 0, x, z });
  shadows(grp);
  return topple(g, grp, .45, .5, .3, { name: 'Spring rider', mat: 'plastic', points: 60, release: { mass: 30 }, keep: [top] });
}
function sign(g, x, z, yaw, w, h, draw, post = '#3a3a3a') {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(Math.round(256 * w / h) > 1024 ? 1024 : Math.round(256 * w / h), 256, draw);
  grp.add(PO(new THREE.Mesh(new Box(w, h, .06), [toon(post), toon(post), toon(post), toon(post), toon('#fff', { map: t }), toon('#5a5a5a')]), 0, 1.2 + h / 2, 0));
  for (const s of w > 1.2 ? [-1, 1] : [0]) grp.add(PO(new THREE.Mesh(new Cyl(.04, .04, 1.25 + h, 6), toon(post)), s * (w / 2 - .1), (1.25 + h) / 2, -.05));
  shadows(grp);
  return topple(g, grp, w / 2, .8, .1, { name: 'Park sign', points: 25, release: { mass: 20 } });
}
// wood chips: a pool of little flakes that a truck throws up when it tears across the playground
function chipSystem(g) {
  const N = 360, im = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .03, .07), toon('#fff'), N); im.count = 0; im.frustumCulled = false; im.castShadow = true;
  const cols = ['#9a6a3a', '#6a4220', '#b07a44', '#c08a50', '#7a5030'].map(c => new THREE.Color(c));
  for (let i = 0; i < N; i++) im.setColorAt(i, pick(cols));
  g.add(im); (g.noBake || (g.noBake = [])).push(im);
  g.chips = { im, N, list: [] };
}
const _cm = new THREE.Matrix4(), _cq = new THREE.Quaternion(), _ce = new THREE.Euler(), _cs = new THREE.Vector3(), _cp = new THREE.Vector3();
function updateChips(g, dt) {
  const C = g.chips; if (!C) return;
  for (const t of g.trucks) {
    if (t.dead) continue; const p = t.body.position, v = t.body.velocity;
    if (p.y > 2.2 || ((p.x - PG.x) / PG.rx) ** 2 + ((p.z - PG.z) / PG.rz) ** 2 > 1) continue;
    const spd = Math.hypot(v.x, v.z); if (spd < 2) continue;
    const n = spd * dt * 7; for (let i = 0; i < n || Math.random() < n - i; i++) {
      if (C.list.length >= C.N) C.list.shift();
      const bx = -v.x / spd, bz = -v.z / spd, side = rnd(-1, 1);
      C.list.push({ x: p.x + bx * 1.6 + bz * side, y: .1, z: p.z + bz * 1.6 - bx * side, vx: -v.x * rnd(.1, .35) + rnd(-1.5, 1.5), vy: rnd(2, 5) + spd * .12, vz: -v.z * rnd(.1, .35) + rnd(-1.5, 1.5), rx: rnd(0, 6), ry: rnd(0, 6), sx: rnd(-14, 14), sy: rnd(-14, 14), age: 0, life: rnd(3, 5) });
    }
    if (Math.random() < dt * spd * .5) g.fx.emit('dust', V(p.x, .3, p.z), { vel: V(-v.x * .2, 1.2, -v.z * .2), size: .7, grow: 2, life: .9, tint: '#8a6040' });
  }
  let k = 0;
  for (let i = C.list.length - 1; i >= 0; i--) {
    const c = C.list[i]; c.age += dt; if (c.age > c.life) { C.list.splice(i, 1); continue; }
    if (c.y > .02 || c.vy > 0) { c.vy -= 14 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.rx += c.sx * dt; c.ry += c.sy * dt; if (c.y < .02) { c.y = .02; c.vy = 0; c.rx = 0; c.vx *= .2; c.vz *= .2; } }
    const s = c.age > c.life - .5 ? (c.life - c.age) * 2 : 1;
    _cm.compose(_cp.set(c.x, c.y, c.z), _cq.setFromEuler(_ce.set(c.rx, c.ry, 0)), _cs.setScalar(s)); C.im.setMatrixAt(k++, _cm);
  }
  C.im.count = k; C.im.instanceMatrix.needsUpdate = true;
}
function playground(g) {
  swingset(g, PG.x - 10, PG.z - 5, 0);
  slideTower(g, PG.x + 8, PG.z - 6, Math.PI);
  glider(g, PG.x - 4, PG.z + 7, Math.PI / 2);
  climbingWall(g, PG.x + 11, PG.z + 6, -.5);
  springRider(g, PG.x + 1, PG.z - 10); springRider(g, PG.x + 3.5, PG.z - 9);
  sign(g, PG.x + 14, PG.z + 15, Math.PI - .5, 2.6, 1.2, (c, w, h) => { c.fillStyle = '#2a6a3a'; c.fillRect(0, 0, w, h); words(c, 'LITTLE SPORKS', w / 2, h * .22, 54, '#ffd21a', '#1a1a1a'); words(c, 'PLAYGROUND', w / 2, h * .46, 40, '#fff'); c.font = '700 22px Rubik, Arial'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('AGES 5-12 · ADULT SUPERVISION REQUIRED', w / 2, h * .68); c.fillText('NO DOGS · NO GLASS · NO FOOD TRUCKS (WE MEAN IT)', w / 2, h * .84); });
  // parents' benches round the edge, and the bins
  for (let i = 0; i < 6; i++) { const a = -.4 + i * .5, x = PG.x + Math.cos(a) * (PG.rx + 1.6), z = PG.z + Math.sin(a) * (PG.rz + 1.6); if (nearPath(x, z, 1)) continue; P.bench(g, x, z, Math.atan2(PG.x - x, PG.z - z)); }
  P.trashCan(g, PG.x + PG.rx + 1, PG.z - 3); P.trashCan(g, PG.x - 6, PG.z + PG.rz + 1.5);
  chipSystem(g);
}

// ---------- tennis and basketball ----------
const CHAIN = () => paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(200,204,208,.85)'; c.lineWidth = 2; for (let i = -h; i < w; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); } });
function tennis(g) {
  const ppm = 20, W = TN.x1 - TN.x0, D = TN.z1 - TN.z0, cz = (TN.z0 + TN.z1) / 2;
  const courts = [TN.x0 + W * .27, TN.x0 + W * .73];
  const t = paint(W * ppm, D * ppm, (c, w, h) => {
    c.fillStyle = '#3a7a4a'; c.fillRect(0, 0, w, h); speckle(c, w, h, 9000, ['#428452', '#347040'], 2);
    for (const cx of courts) {
      const X = x => (x - TN.x0) * ppm, Z = z => (z - TN.z0) * ppm;
      c.fillStyle = '#2a5a9a'; c.fillRect(X(cx - 5.49), Z(cz - 11.89), 10.97 * ppm, 23.77 * ppm);
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(X(cx - 5.49), Z(cz - 11.89), 10.97 * ppm, 23.77 * ppm);
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(X(cx + s * 4.11), Z(cz - 11.89)); c.lineTo(X(cx + s * 4.11), Z(cz + 11.89)); c.stroke(); }
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(X(cx - 4.11), Z(cz + s * 6.4)); c.lineTo(X(cx + 4.11), Z(cz + s * 6.4)); c.stroke(); }
      c.beginPath(); c.moveTo(X(cx), Z(cz - 6.4)); c.lineTo(X(cx), Z(cz + 6.4)); c.stroke();
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(X(cx), Z(cz + s * 11.89)); c.lineTo(X(cx), Z(cz + s * 11.6)); c.stroke(); }
    }
    for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(20,30,20,.15)'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(10, 40), rnd(4, 10), rnd(0, 3), 0, 7); c.fill(); } // skid marks and old puddles
  });
  decal(g, W, D, t, (TN.x0 + TN.x1) / 2, cz, 0, .025);
  // nets: knocked over by anything heavier than a tennis ball
  const netT = paint(128, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(20,20,20,.9)'; c.lineWidth = 1; for (let x = 0; x < w; x += 6) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x, h); c.stroke(); } for (let y = 6; y < h; y += 6) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, 6); });
  netT.wrapS = THREE.RepeatWrapping; netT.repeat.set(6, 1);
  for (const cx of courts) {
    const grp = new THREE.Group(); grp.position.set(cx, 0, cz);
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, 1.07, 8), toon('#1a3a2a')), s * 6.4, .535, 0));
    const net = PO(new THREE.Mesh(new THREE.PlaneGeometry(12.8, 1), fenceMat(netT, '#fff')), 0, .5, 0); grp.add(net);
    topple(g, shadows(grp), 6.4, .5, .06, { name: 'Tennis net', mat: 'cloth', points: 40, release: { mass: 25 } });
  }
  // the cage: chain-link panels that fold flat under a truck or ride up over its windshield (chainlink.js)
  const ct = CHAIN(); ct.wrapS = ct.wrapT = THREE.RepeatWrapping; ct.repeat.set(2, 1.2);
  const post = toon('#5a5e60'), cm = fenceMat(ct, '#ddd');
  const panel = (x0, z0, x1, z1) => {
    const L = Math.hypot(x1 - x0, z1 - z0), grp = new THREE.Group(); grp.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2); grp.rotation.y = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2;
    grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(L, 3.4), cm), 0, 1.75, 0), PO(new THREE.Mesh(new Cyl(.04, .04, L, 6).rotateZ(Math.PI / 2), post), 0, 3.45, 0));
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, 3.6, 8), post), s * L / 2, 1.8, 0));
    const br = topple(g, shadows(grp), L / 2, 1.7, .06, { name: 'Court fence', mat: 'metal', points: 30, release: { mass: 70, keep: .95 }, fall(other, pre) { dropPanel(g, br, L, 3.4, cm, post, other, pre); } });
  };
  const n = 7, m = 6;
  for (let i = 0; i < n; i++) { const a = TN.x0 + W * i / n, b = TN.x0 + W * (i + 1) / n; panel(a, TN.z0, b, TN.z0); if (i !== 3) panel(a, TN.z1, b, TN.z1); } // gate on the south side
  for (let i = 0; i < m; i++) { const a = TN.z0 + D * i / m, b = TN.z0 + D * (i + 1) / m; panel(TN.x0, a, TN.x0, b); panel(TN.x1, a, TN.x1, b); }
  sign(g, 70, TN.z1 + .6, 0, 1.6, .8, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); words(c, 'COURTS 1 & 2', w / 2, h * .25, 34, '#fff'); c.font = '700 18px Rubik'; c.fillStyle = '#ffd21a'; c.textAlign = 'center'; c.fillText('ONE HOUR LIMIT · NON-MARKING SOLES', w / 2, h * .55); c.fillText('NO DONUTS. THE OTHER KIND.', w / 2, h * .78); });
  // the LOB-O-TRON and a hopper of balls
  const lob = new THREE.Group(); lob.position.set(courts[1], .5, cz + 9); lob.rotation.y = Math.PI;
  const lt = paint(256, 128, (c, w, h) => { c.fillStyle = '#e8e0cc'; c.fillRect(0, 0, w, h); words(c, 'LOB-O-TRON', w / 2, h * .35, 38, '#c4161c'); c.font = '700 16px Rubik'; c.fillStyle = '#333'; c.textAlign = 'center'; c.fillText('3000 · DO NOT STAND IN FRONT OF', w / 2, h * .7); });
  lob.add(PO(new THREE.Mesh(new Box(.8, .7, 1), [toon('#c4161c'), toon('#c4161c'), toon('#c4161c'), toon('#c4161c'), toon('#fff', { map: lt }), toon('#c4161c')]), 0, 0, 0), PO(new THREE.Mesh(new Cyl(.3, .2, .4, 12, 1, true), toon('#333')), 0, .55, -.1));
  for (const s of [-1, 1]) lob.add(PO(new THREE.Mesh(new Cyl(.15, .15, .1, 10).rotateZ(Math.PI / 2), toon('#111')), s * .45, -.35, .3));
  const lb = new CANNON.Body({ mass: 60, material: g.mats.prop }); lb.addShape(new CANNON.Box(new CANNON.Vec3(.4, .5, .5))); lb.position.set(lob.position.x, .5, lob.position.z); lb.quaternion.setFromEuler(0, Math.PI, 0); lb.allowSleep = true; g.dynamic(shadows(lob), lb);
  new Breakable(g, { obj: lob, body: lb, hp: 40, name: 'Ball machine', points: 80, size: .6 });
  const ballG = new Ball(.034 * 3, 8, 6), ballM = toon('#d8f040');
  for (let i = 0; i < 14; i++) { const m2 = new THREE.Mesh(ballG, ballM); const b = new CANNON.Body({ mass: .5, material: g.mats.debris }); b.addShape(new CANNON.Sphere(.1)); b.position.set(courts[0] + rnd(-4, 4), .1, cz + rnd(-10, 10)); b.allowSleep = true; b.linearDamping = .2; g.dynamic(m2, b); }
}
function hoop(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const pole = toon('#2a2a30');
  grp.add(PO(new THREE.Mesh(new Cyl(.1, .12, 3.4, 10), pole), 0, 1.7, 0), PO(new THREE.Mesh(new Box(.12, .12, 1.3), pole), 0, 3.3, .6));
  const bt = paint(256, 160, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c4161c'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.strokeRect(w * .34, h * .45, w * .32, h * .4); c.font = '700 14px Rubik'; c.fillStyle = '#888'; c.textAlign = 'center'; c.fillText('PROPERTY OF SLOPPY JCT PARKS DEPT', w / 2, h * .3); });
  grp.add(PO(new THREE.Mesh(new Box(1.8, 1.05, .05), [toon('#ccc'), toon('#ccc'), toon('#ccc'), toon('#ccc'), toon('#fff', { map: bt }), toon('#fff', { map: bt })]), 0, 3.35, 1.25));
  grp.add(PO(new THREE.Mesh(new THREE.TorusGeometry(.23, .02, 6, 18).rotateX(Math.PI / 2), toon('#e85a1a')), 0, 3.05, 1.55));
  const netT = paint(64, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(240,240,240,.9)'; c.lineWidth = 2; for (let i = -h; i < w; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); } });
  grp.add(PO(new THREE.Mesh(new Cyl(.23, .15, .4, 12, 1, true), new THREE.MeshBasicMaterial({ map: netT, transparent: true, alphaTest: .3, side: THREE.DoubleSide })), 0, 2.85, 1.55));
  shadows(grp);
  return topple(g, grp, .14, 1.7, .14, { name: 'Basketball hoop', points: 120, release: { mass: 150 }, onRelease() { sfx.clank(grp.position); g.say('Hoop dreams: crushed.'); } });
}
function basketball(g) {
  const ppm = 24, W = BB.w, D = BB.d;
  const t = paint(W * ppm, D * ppm, (c, w, h) => {
    c.fillStyle = '#4a4a52'; c.fillRect(0, 0, w, h); speckle(c, w, h, 12000, ['#55555c', '#404048', '#5c5c62'], 2);
    const X = x => (x + W / 2) * ppm, Z = z => (z + D / 2) * ppm;
    c.strokeStyle = '#f4f0e0'; c.lineWidth = 4; c.strokeRect(X(-14), Z(-7.5), 28 * ppm, 15 * ppm);
    c.beginPath(); c.moveTo(X(0), Z(-7.5)); c.lineTo(X(0), Z(7.5)); c.stroke(); c.beginPath(); c.arc(X(0), Z(0), 1.8 * ppm, 0, 7); c.stroke();
    for (const s of [-1, 1]) {
      c.fillStyle = 'rgba(196,22,28,.75)'; c.fillRect(s < 0 ? X(-14) : X(14 - 5.8), Z(-2.45), 5.8 * ppm, 4.9 * ppm); c.strokeRect(s < 0 ? X(-14) : X(14 - 5.8), Z(-2.45), 5.8 * ppm, 4.9 * ppm);
      c.beginPath(); c.arc(X(s * 8.2), Z(0), 1.8 * ppm, 0, 7); c.stroke();
      c.beginPath(); c.arc(X(s * 12.4), Z(0), 6.75 * ppm, s < 0 ? -Math.PI / 2 + .25 : Math.PI / 2 + .25, s < 0 ? Math.PI / 2 - .25 : Math.PI * 1.5 - .25); c.stroke();
    }
    c.save(); c.translate(X(0), Z(0)); words(c, 'SPORK', 0, 0, 1.4 * ppm, 'rgba(232,196,90,.85)'); c.restore();
    for (let i = 0; i < 20; i++) { c.fillStyle = 'rgba(10,10,12,.3)'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(6, 30), rnd(3, 8), rnd(0, 3), 0, 7); c.fill(); }
    grime(c, w, h, 2000, .08);
  });
  decal(g, W, D, t, BB.x, BB.z, 0, .025);
  hoop(g, BB.x - 14.6, BB.z, Math.PI / 2); hoop(g, BB.x + 14.6, BB.z, -Math.PI / 2);
  const ballM = toon('#e0702a'), ballG = new Ball(.12, 12, 8);
  for (let i = 0; i < 3; i++) { const m2 = new THREE.Mesh(ballG, ballM); m2.castShadow = true; const b = new CANNON.Body({ mass: .6, material: g.mats.debris }); b.addShape(new CANNON.Sphere(.12)); b.position.set(BB.x + rnd(-10, 10), .12, BB.z + rnd(-5, 5)); b.allowSleep = true; b.linearDamping = .15; g.dynamic(m2, b); }
  // a little two-row bleacher on the sideline: heavy, but it slides when you hit it
  const bl = new THREE.Group(); bl.position.set(BB.x, 0, BB.z + D / 2 + 2); const al = toon('#c8ccd0');
  for (let r = 0; r < 3; r++) bl.add(PO(new THREE.Mesh(new Box(8, .06, .4), al), 0, .4 + r * .4, .5 - r * .45));
  for (const s of [-3.6, 0, 3.6]) bl.add(PO(new THREE.Mesh(new Box(.08, 1.3, 1.6), toon('#8a8e92')), s, .6, 0));
  const bb = new CANNON.Body({ mass: 280, material: g.mats.prop }); bb.addShape(new CANNON.Box(new CANNON.Vec3(4, .65, .8)), new CANNON.Vec3(0, .65, 0)); bb.position.set(bl.position.x, 0, bl.position.z); bb.allowSleep = true; g.dynamic(shadows(bl), bb);
  new Breakable(g, { obj: bl, body: bb, hp: 1e9, name: 'Bleacher', size: 2 });
}

// ---------- the Gravy-Go-Round ----------
function horse(col) {
  const h = new THREE.Group(), coat = toon(col), dark = toon('#3a2a1a');
  h.add(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.26, .8, 6, 12).rotateZ(Math.PI / 2), coat), 0, 0, 0));
  const neck = PO(new THREE.Mesh(new Box(.22, .6, .26), coat), .5, .32, 0); neck.rotation.z = -.5; h.add(neck);
  h.add(PO(new THREE.Mesh(new Box(.42, .2, .2), coat), .78, .6, 0));
  const mane = PO(new THREE.Mesh(new Box(.1, .5, .08), dark), .4, .42, 0); mane.rotation.z = -.5; h.add(mane);
  for (const [lx, a] of [[.35, -.7], [.25, .5], [-.35, .7], [-.28, -.4]]) for (const s of [-1, 1]) { const leg = PO(new THREE.Mesh(new Box(.08, .55, .08), coat), lx, -.38, s * .13); leg.rotation.z = a * (s > 0 ? 1 : .8); h.add(leg); }
  const tail = PO(new THREE.Mesh(new Cone(.08, .5, 6), dark), -.62, .05, 0); tail.rotation.z = -2.2; h.add(tail);
  h.add(PO(new THREE.Mesh(new Box(.4, .08, .36), toon(pick(['#c4161c', '#1c2f55', '#e8a020', '#2a8a4a']))), -.05, .26, 0)); // saddle
  for (const s of [-1, 1]) h.add(PO(new THREE.Mesh(new Ball(.03, 6, 4), toon('#111')), .9, .66, s * .1));
  h.traverse(m => m.isMesh && (m.castShadow = true));
  return h;
}
function carousel(g) {
  const { x, z, r } = CAR, top = .35, roofY = 4.4;
  // static base: the skirt you drive up, and the deck's collider (the deck itself spins, visually)
  const base = PO(new THREE.Mesh(new Cyl(r + 1.6, r + 1.6, .05, 40), toon('#8a7a68')), x, .025, z); base.receiveShadow = true; g.add(base);
  const skirt = PO(new THREE.Mesh(new Cyl(r, r + 1.6, top, 40, 1, true), toon('#b89a5a')), x, top / 2, z); g.add(skirt);
  const deckB = new CANNON.Body({ mass: 0, material: g.mats.ground }); deckB.addShape(new CANNON.Cylinder(r, r, top, 24)); deckB.position.set(x, top / 2, z); g.W.addBody(deckB);
  const slope = Math.atan2(top, 1.6), boxes = [];
  for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -slope))); boxes.push([.85, .1, (r + .8) * Math.PI / 24 + .1, V(Math.cos(a) * (r + .8), top / 2 - .1, Math.sin(a) * (r + .8)), q]); }
  g.solid(null, boxes, { pos: V(x, 0, z), quat: new THREE.Quaternion(), userData: { ramp: true } });
  g.solid(null, [[1.2, 2.2, 1.2, V(0, 2.2, 0)]], { pos: V(x, 0, z), quat: new THREE.Quaternion() }); // the centre column
  // the spinning part
  const spin = new THREE.Group(); spin.position.set(x, 0, z); g.add(spin); (g.noBake || (g.noBake = [])).push(spin);
  const boards = paint(512, 512, (c, w, h) => { c.fillStyle = '#9a6a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(60,35,15,.6)'; c.lineWidth = 2; for (let k = 0; k < 32; k++) { const a = k / 32 * Math.PI * 2; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * w, h / 2 + Math.sin(a) * w); c.stroke(); } for (let k = 1; k < 5; k++) { c.beginPath(); c.arc(w / 2, h / 2, w / 2 * k / 5, 0, 7); c.stroke(); } grime(c, w, h, 900, .14); });
  spin.add(PO(new THREE.Mesh(new Cyl(r, r, .06, 40), [toon('#c4161c'), toon('#fff', { map: boards }), toon('#5a3a1a')]), 0, top + .03, 0));
  const mirror = paint(512, 128, (c, w, h) => { for (let k = 0; k < 8; k++) { c.fillStyle = '#d8b04a'; c.fillRect(k * w / 8, 0, w / 8, h); const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c8e0f0'); gr.addColorStop(1, '#6a8aa0'); c.fillStyle = gr; c.fillRect(k * w / 8 + 6, 10, w / 8 - 12, h - 20); } });
  const colM = new THREE.MeshStandardMaterial({ map: mirror, metalness: .6, roughness: .25, emissive: '#3a2a10' }); colM.userData.noBake = true;
  spin.add(PO(new THREE.Mesh(new Cyl(1.15, 1.15, roofY - top, 16), colM), 0, (roofY + top) / 2, 0));
  const stripes = paint(512, 64, (c, w, h) => { for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#f4ecd8' : '#c4161c'; c.fillRect(k * w / 16, 0, w / 16, h); } });
  const roof = PO(new THREE.Mesh(new Cone(r + 1, 2.4, 32, 1, true), toon('#fff', { map: stripes, side: THREE.DoubleSide })), 0, roofY + 1.2, 0); addOutline(roof, .04); spin.add(roof);
  const val = paint(1024, 96, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h * .62); for (let k = 0; k < 32; k++) { c.beginPath(); c.arc((k + .5) * w / 32, h * .62, w / 64, 0, Math.PI); c.fill(); }
    c.fillStyle = '#e8c45a'; c.fillRect(0, h * .05, w, 4); for (const k of [0, .5]) words(c, 'THE GRAVY-GO-ROUND · 25¢ A RIDE ·', w * (k + .25), h * .34, 26, '#ffe8a0', '#5a1010'); });
  const valM = toon('#fff', { map: val, side: THREE.DoubleSide, transparent: true, alphaTest: .4 });
  spin.add(PO(new THREE.Mesh(new Cyl(r + 1, r + 1, 1, 48, 1, true), valM), 0, roofY - .2, 0));
  spin.add(PO(new THREE.Mesh(new Ball(.35, 10, 8), toon('#e8c45a')), 0, roofY + 2.5, 0), PO(new THREE.Mesh(new Cyl(.03, .03, 1.2, 6), toon('#888')), 0, roofY + 3.1, 0));
  const flag = PO(new THREE.Mesh(new THREE.PlaneGeometry(.9, .5), toon('#c4161c', { side: THREE.DoubleSide })), .45, roofY + 3.45, 0); spin.add(flag);
  const bulbM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe0a0').multiplyScalar(2.2) }); bulbM.userData.noBake = true; g.carouselBulbs = bulbM;
  const bulbs = []; for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; bulbs.push(new Ball(.08, 6, 4).translate(Math.cos(a) * (r + 1.02), roofY - .72, Math.sin(a) * (r + 1.02))); }
  spin.add(new THREE.Mesh(mergeGeometries(bulbs), bulbM));
  // the horses: two rings, gold poles, bobbing out of step
  g.horses = []; const poleM = toon('#e8c45a'), cols = ['#f4f0e8', '#3a2a22', '#c8a070', '#8a5a3a', '#f4f0e8', '#5a5a60'];
  for (const [rr, n, off] of [[5.4, 10, 0], [3.3, 6, .3]]) for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + off, hx = Math.cos(a) * rr, hz = Math.sin(a) * rr;
    const pole = PO(new THREE.Mesh(new Cyl(.04, .04, roofY - top, 6), poleM), hx, (roofY + top) / 2, hz); spin.add(pole);
    const h = horse(pick(cols)); h.position.set(hx, 1.4, hz); h.rotation.y = -a - Math.PI / 2 * (rr > 4 ? 1 : 1); spin.add(h);
    g.horses.push({ h, pole, ph: rnd(0, 6.3), gone: false });
  }
  g.carousel = { spin, w: .55 };
}
function updateCarousel(g, dt) {
  const C = g.carousel; if (!C) return;
  C.spin.rotation.y += C.w * dt;
  const wp = new THREE.Vector3();
  for (const H of g.horses) {
    if (H.gone) continue;
    H.h.position.y = 1.35 + .32 * Math.sin(g.time * 2.2 + H.ph);
    H.h.getWorldPosition(wp);
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position; if (Math.abs(p.x - wp.x) > 2 || Math.abs(p.z - wp.z) > 2 || p.y > 3) continue;
      if ((p.x - wp.x) ** 2 + (p.z - wp.z) ** 2 > 1.6 ** 2) continue;
      // this one bolts: off the pole, out into the world as a loose piece of debris
      H.gone = true; H.pole.visible = false;
      const q = H.h.getWorldQuaternion(new THREE.Quaternion()); C.spin.remove(H.h); H.h.position.copy(wp); H.h.quaternion.copy(q); g.add(H.h);
      const b = new CANNON.Body({ mass: 30, material: g.mats.debris }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, .35, .2))); b.position.set(wp.x, wp.y, wp.z); b.quaternion.set(q.x, q.y, q.z, q.w);
      const v = t.body.velocity; b.velocity.set(v.x * .8 + rnd(-2, 2), 4 + rnd(0, 3), v.z * .8 + rnd(-2, 2)); b.angularVelocity.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); g.onDebris(H.h, b);
      sfx.impact('wood', .8, wp); g.fx.sparks(wp, 6);
      const f = g.fighters.find(ff => ff.truck === t); if (f?.human) { g.addScore(25, 'Carousel horse', wp.clone(), f); if (!g.saidHorse) { g.saidHorse = true; g.say('A horse has bolted from the Gravy-Go-Round!'); } }
      break;
    }
  }
  // anything on the deck gets carried round with it
  for (const t of g.trucks) {
    if (t.dead) continue; const b = t.body, p = b.position, dx = p.x - CAR.x, dz = p.z - CAR.z, d = Math.hypot(dx, dz);
    if (d > CAR.r || d < 1.2 || p.y > 2.2) continue;
    const ux = dz / d, uz = -dx / d, cur = b.velocity.x * ux + b.velocity.z * uz, push = (C.w * d - cur) * Math.min(1, dt * 1.5); // only the round-and-round part: you can still drive
    b.velocity.x += ux * push; b.velocity.z += uz * push; b.angularVelocity.y += (C.w - b.angularVelocity.y) * Math.min(1, dt * .8);
  }
  if (g.carouselBulbs) g.carouselBulbs.color.setScalar(1.6 + .8 * (Math.sin(g.time * 6) > 0 ? 1 : 0));
}

// ---------- the sculpture garden ----------
function plaque(g, x, z, yaw, title, line) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(256, 160, (c, w, h) => { c.fillStyle = '#2a2420'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8a050'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); words(c, title, w / 2, h * .26, title.length > 14 ? 20 : 26, '#e8c45a', null, 'Rubik, Arial', 800);
    c.font = 'italic 600 15px Georgia, serif'; c.fillStyle = '#e8dcc0'; c.textAlign = 'center'; line.split('|').forEach((l, i) => c.fillText(l, w / 2, h * (.5 + i * .15))); });
  const top = PO(new THREE.Mesh(new Box(.7, .45, .05), [toon('#333'), toon('#333'), toon('#333'), toon('#333'), toon('#fff', { map: t }), toon('#333')]), 0, .95, 0); top.rotation.x = -.6; grp.add(top);
  grp.add(PO(new THREE.Mesh(new Cyl(.04, .04, .9, 6), toon('#333')), 0, .45, -.05));
  return topple(g, shadows(grp), .3, .5, .1, { name: 'Plaque', points: 15, release: { mass: 10 } });
}
function plinth(grp, w, h, d, col = '#9a948a') { const p = PO(new THREE.Mesh(new Box(w, h, d), toon(col)), 0, h / 2, 0); addOutline(p, .03); grp.add(p); return h; }
function sculptures(g) {
  const bronze = new THREE.MeshStandardMaterial({ color: '#5a8a6a', metalness: .55, roughness: .45 }), steelM = chrome();
  // UTENSIL ASCENDING: a seven-metre red spork, planted at a jaunty angle
  { const grp = new THREE.Group(); grp.position.set(-56, 0, 30); grp.rotation.y = .5; const red = toon('#d0281e');
    const tilt = new THREE.Group(); tilt.rotation.z = .32; grp.add(tilt);
    tilt.add(PO(new THREE.Mesh(new Box(.5, 5.2, .16), red), 0, 2.6, 0));
    const bowl = PO(new THREE.Mesh(new Ball(1, 20, 12), red), 0, 6, 0); bowl.scale.set(.95, 1.3, .25); tilt.add(bowl);
    for (const s of [-.5, 0, .5]) tilt.add(PO(new THREE.Mesh(new Box(.22, 1.1, .14), red), s, 7.6, 0));
    [...tilt.children].forEach(m => addOutline(m, .03));
    topple(g, shadows(grp), .45, 2.5, .45, { name: 'Utensil Ascending', mat: 'metal', points: 300, release: { mass: 400 }, onRelease() { g.say('Art critic.'); } });
    plaque(g, -52, 34, Math.PI + .5, 'UTENSIL ASCENDING', 'Painted steel, 1989.|"Neither spoon nor fork,|and at peace with it."'); }
  // AL DENTE: a chrome meatball the size of a car, skewered on a giant fork
  { const grp = new THREE.Group(); grp.position.set(-80, 0, 32); const h = plinth(grp, 2.4, 1, 2.4);
    grp.add(PO(new THREE.Mesh(new Cyl(.14, .18, 3.4, 10), steelM), 0, h + 1.7, 0), PO(new THREE.Mesh(new Box(1.3, .25, .2), steelM), 0, h + 3.4, 0));
    for (const s of [-.55, -.18, .18, .55]) grp.add(PO(new THREE.Mesh(new Cyl(.06, .06, 1.8, 8), steelM), s, h + 4.3, 0));
    const mg = new THREE.IcosahedronGeometry(1.6, 3), mp = mg.attributes.position; for (let i = 0; i < mp.count; i++) { const v = V(mp.getX(i), mp.getY(i), mp.getZ(i)), n = 1 + .06 * Math.sin(v.x * 5.1) * Math.cos(v.y * 4.3 + v.z * 3.7); mp.setXYZ(i, v.x * n, v.y * n, v.z * n); } mg.computeVertexNormals();
    grp.add(PO(new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: '#8a4a2a', metalness: .7, roughness: .3 })), 0, h + 5.2, 0));
    const sauce = PO(new THREE.Mesh(new Ball(1.62, 20, 10, 0, Math.PI * 2, 0, 1), new THREE.MeshStandardMaterial({ color: '#b8201a', metalness: .3, roughness: .2 })), 0, h + 5.25, 0); grp.add(sauce);
    topple(g, shadows(grp), 1.2, 3, 1.2, { name: 'Al Dente', mat: 'metal', points: 350, release: { mass: 700 }, onRelease() { g.say('That\'s a spicy meatball.'); } });
    plaque(g, -77, 35.5, Math.PI * .8, 'AL DENTE', 'Stainless steel, 2004.|On loan from the|Meatball Foundation.'); }
  // PRECARIOUS No. 3: three cubes, stacked, and they stay that way until somebody touches them
  { const cols = ['#ffd21a', '#c4161c', '#2f6fb0'];
    cols.forEach((col, i) => { const s = 1.9 - i * .25, m = new THREE.Mesh(new Box(s, s, s), toon(col)); addOutline(m, .03); m.castShadow = true; const y = [0, 1.9, 3.55][i] + s / 2;
      const b = new CANNON.Body({ mass: 260 - i * 60, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2))); b.position.set(-66 + i * .25, y, 44 - i * .15); b.quaternion.setFromEuler(0, i * .6, 0); b.allowSleep = true;
      g.dynamic(m, b); new Breakable(g, { obj: m, body: b, hp: 1e9, name: 'Precarious No. 3', mat: 'metal', size: s * .7 }); });
    plaque(g, -62, 41, Math.PI * .75, 'PRECARIOUS No. 3', 'Painted aluminium, 1996.|Nos. 1 and 2 were|"too close to the road."'); }
  // the founder: Col. Horace P. Gravy, in patinated bronze, pointing at lunch. Pigeon included
  { const grp = new THREE.Group(); grp.position.set(-86, 0, 18); grp.rotation.y = -Math.PI / 2 - .3; const h = plinth(grp, 2, 2.2, 2, '#a8a294');
    const t = paint(256, 96, (c, w, h2) => { c.fillStyle = '#a8a294'; c.fillRect(0, 0, w, h2); words(c, 'COL. HORACE P. GRAVY', w / 2, h2 * .35, 20, '#3a3a34', null, 'Georgia, serif', 700); c.font = 'italic 14px Georgia'; c.fillStyle = '#3a3a34'; c.textAlign = 'center'; c.fillText('1841-1912 · FOUNDER · NEVER SAID NO TO SECONDS', w / 2, h2 * .72); });
    grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.8, .68), toon('#fff', { map: t })), 0, 1.4, 1.01));
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.13, .11, 1.1, 8), bronze), s * .18, h + .55, 0));
    grp.add(PO(new THREE.Mesh(new Cyl(.32, .45, 1.2, 10), bronze), 0, h + 1.5, 0)); // frock coat
    const belly = PO(new THREE.Mesh(new Ball(.42, 12, 10), bronze), 0, h + 1.4, .1); belly.scale.z = 1.15; grp.add(belly);
    grp.add(PO(new THREE.Mesh(new Ball(.22, 12, 10), bronze), 0, h + 2.32, 0), PO(new THREE.Mesh(new Cyl(.16, .16, .42, 12), bronze), 0, h + 2.65, 0), PO(new THREE.Mesh(new Cyl(.26, .26, .04, 14), bronze), 0, h + 2.45, 0));
    const arm = PO(new THREE.Mesh(new Cyl(.07, .07, .8, 8), bronze), .35, h + 2.05, .3); arm.rotation.set(1.2, 0, -.4); grp.add(arm);
    grp.add(PO(new THREE.Mesh(new Cyl(.07, .07, .7, 8), bronze), -.38, h + 1.6, 0));
    grp.add(PO(new THREE.Mesh(new Box(.22, .04, .05), bronze), 0, h + 2.25, .2)); // the moustache
    const pg = new THREE.Group(); pg.position.set(0, h + 2.9, 0); pg.add(PO(new THREE.Mesh(new Ball(.1, 8, 6), toon('#8a8a94')), 0, 0, 0), PO(new THREE.Mesh(new Ball(.06, 8, 6), toon('#6a6a78')), 0, .08, .08), PO(new THREE.Mesh(new Cone(.02, .05, 4).rotateX(Math.PI / 2), toon('#e8a020')), 0, .08, .15)); grp.add(pg);
    topple(g, shadows(grp), 1, 1.6, 1, { name: 'Statue of the founder', mat: 'stone', points: 500, release: { mass: 900 }, onRelease() { g.say('The Colonel has fallen. The pigeon is fine.'); } }); }
  // FRANK (1977): twenty feet of fiberglass hot dog on two legs
  { const grp = new THREE.Group(); grp.position.set(-46, 0, 42); grp.rotation.y = 1.1;
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.12, .12, 1.4, 8), toon('#555')), s * 1.8, .7, 0));
    grp.add(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.75, 4.6, 8, 16).rotateZ(Math.PI / 2), toon('#e8b070')), 0, 1.9, 0));
    grp.add(PO(new THREE.Mesh(new THREE.CapsuleGeometry(.48, 5.8, 8, 16).rotateZ(Math.PI / 2), toon('#c4502e')), 0, 2.4, 0));
    const must = []; for (let k = 0; k < 14; k++) must.push(new Ball(.12, 6, 4).translate(-2.6 + k * .4, 2.88 + Math.sin(k * 1.4) * .05, Math.sin(k * 1.1) * .2)); grp.add(new THREE.Mesh(mergeGeometries(must), toon('#ffd21a')));
    grp.children.filter(m => m.geometry.type === 'CapsuleGeometry').forEach(m => addOutline(m, .03));
    topple(g, shadows(grp), 3, 1.4, .8, { name: 'Frank (1977)', mat: 'plastic', points: 250, release: { mass: 180 } });
    plaque(g, -49, 46.5, Math.PI + 1.1, 'FRANK', 'Fiberglass and relish, 1977.|Gift of the Weiner family.|Please do not lick.'); }
  // PORTAL TO LUNCH: a steel ring right over the path. Drive through it
  { const grp = new THREE.Group(); grp.position.set(-61, 0, 13.6); grp.rotation.y = Math.atan2(-20, -3); // the ring faces along the path
    grp.add(PO(new THREE.Mesh(new THREE.TorusGeometry(4.2, .3, 12, 48), steelM), 0, 4.4, 0));
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(1, .4, 1.2), toon('#6a6660')), s * 3.6, .2, 0));
    shadows(grp); g.add(grp);
    const b = g.solid(null, [[.5, .6, .6, V(-3.6, .6, 0)], [.5, .6, .6, V(3.6, .6, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body: b });
    new Breakable(g, { obj: grp, body: b, hp: 999, size: .5, centerOff: V(0, 2, 0), name: 'Portal to Lunch', mat: 'metal', points: 400, release: { mass: 500 }, onRelease() { g.say('The portal is closed.'); } });
    plaque(g, -61, 19.5, Math.PI, 'PORTAL TO LUNCH', 'Brushed steel, 2016.|Walk through hungry.|Come out the same.'); }
  // KNOT AGAIN: a bronze knot that the artist insists is not a pretzel
  { const grp = new THREE.Group(); grp.position.set(-73, 0, 22); const h = plinth(grp, 1.6, 1.1, 1.6, '#c8c0b0');
    const k = PO(new THREE.Mesh(new THREE.TorusKnotGeometry(.9, .26, 140, 14, 2, 3), new THREE.MeshStandardMaterial({ color: '#9a5a26', metalness: .6, roughness: .35 })), 0, h + 1.5, 0); grp.add(k);
    const salt = []; for (let i = 0; i < 40; i++) { const a = rnd(0, 6.3), r2 = rnd(.6, 1.2); salt.push(new Box(.06, .06, .06).translate(Math.cos(a) * r2, rnd(-.6, .6) + h + 1.5, Math.sin(a) * r2 * .4 + .3)); }
    grp.add(new THREE.Mesh(mergeGeometries(salt), toon('#fff')));
    topple(g, shadows(grp), .8, 1.4, .8, { name: 'Knot Again', mat: 'metal', points: 250, release: { mass: 300 } });
    plaque(g, -70, 24.5, Math.PI * .7, 'KNOT AGAIN', 'Bronze, 2011.|The artist insists this|is not a pretzel.'); }
  sign(g, -48, 6, Math.PI + 1.3, 2.4, 1, (c, w, h) => { c.fillStyle = '#2a2420'; c.fillRect(0, 0, w, h); words(c, 'GRAVY SCULPTURE GARDEN', w / 2, h * .32, 34, '#e8c45a'); c.font = 'italic 22px Georgia'; c.fillStyle = '#e8dcc0'; c.textAlign = 'center'; c.fillText('Please do not touch, climb, or ram the art.', w / 2, h * .68); }, '#2a2420');
}

// ---------- the comfort station ----------
function comfortStation(g) {
  const { x, z, w, d } = WC, H = 3.3, F = z - d / 2; // the front faces north (-z)
  const brick = paint(256, 256, (c, ww, hh) => { c.fillStyle = '#8a4a36'; c.fillRect(0, 0, ww, hh); for (let y = 0, r = 0; y < hh; y += 16, r++) for (let xx = (r % 2) * -21; xx < ww; xx += 42) { c.fillStyle = `rgba(${pick(['0,0,0', '255,220,190'])},${rnd(.03, .14)})`; c.fillRect(xx + 1, y + 1, 40, 14); } c.fillStyle = 'rgba(220,210,190,.45)'; for (let y = 0; y < hh; y += 16) c.fillRect(0, y, ww, 2); for (let y = 0, r = 0; y < hh; y += 16, r++) for (let xx = (r % 2) * -21; xx < ww; xx += 42) c.fillRect(xx, y, 2, 16); grime(c, ww, hh, 700, .12); });
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(w / 3, H / 3);
  const front = paint(1024, 340, (c, ww, hh) => {
    const ppm = ww / w; c.drawImage(brick.image, 0, 0, ww, hh); c.fillStyle = 'rgba(0,0,0,0)';
    const door = (cx, label, fig) => {
      c.fillStyle = '#d8d0bc'; c.fillRect(cx - .7 * ppm, hh * .26, 1.4 * ppm, hh * .74); // stone surround
      c.fillStyle = '#2a5a3a'; c.fillRect(cx - .55 * ppm, hh * .32, 1.1 * ppm, hh * .68);
      c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 3; c.strokeRect(cx - .45 * ppm, hh * .38, .9 * ppm, hh * .26); c.strokeRect(cx - .45 * ppm, hh * .7, .9 * ppm, hh * .26);
      c.fillStyle = '#c8a050'; c.beginPath(); c.arc(cx + .38 * ppm, hh * .68, 5, 0, 7); c.fill();
      c.fillStyle = '#f4f0e4'; c.fillRect(cx - .5 * ppm, hh * .12, 1 * ppm, hh * .11); words(c, label, cx, hh * .175, 30, '#1c2f55');
      c.fillStyle = '#1c2f55'; c.beginPath(); c.arc(cx, hh * .44, 9, 0, 7); c.fill(); // the little figure on the door
      if (fig === 'w') { c.beginPath(); c.moveTo(cx, hh * .47); c.lineTo(cx - 16, hh * .6); c.lineTo(cx + 16, hh * .6); c.fill(); } else c.fillRect(cx - 9, hh * .47, 18, hh * .13);
      c.fillRect(cx - 8, hh * .6, 5, hh * .05); c.fillRect(cx + 3, hh * .6, 5, hh * .05);
    };
    door(ww * .22, 'MEN', 'm'); door(ww * .78, 'WOMEN', 'w');
    // between the doors: a tiled niche behind the drinking fountain, and the plaque
    c.fillStyle = '#e8e4d8'; c.fillRect(ww * .42, hh * .42, ww * .16, hh * .58); c.strokeStyle = 'rgba(80,90,100,.3)'; c.lineWidth = 1; for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(ww * .42, hh * (.42 + k * .066)); c.lineTo(ww * .58, hh * (.42 + k * .066)); c.stroke(); } for (let k = 0; k < 6; k++) { c.beginPath(); c.moveTo(ww * (.42 + k * .032), hh * .42); c.lineTo(ww * (.42 + k * .032), hh); c.stroke(); }
    c.fillStyle = '#c8a050'; c.fillRect(ww * .4, hh * .14, ww * .2, hh * .2); c.fillStyle = '#3a2a10'; c.font = '700 18px Georgia'; c.textAlign = 'center'; c.fillText('COMFORT STATION', ww / 2, hh * .21); c.font = 'italic 14px Georgia'; c.fillText('DEPT. OF PARKS & GRAVY · 1938', ww / 2, hh * .27); c.fillText('"Rest. Refresh. Return."', ww / 2, hh * .32);
    c.fillStyle = '#f4f0e4'; c.fillRect(ww * .445, hh * .5, ww * .11, hh * .12); c.font = '700 11px Rubik'; c.fillStyle = '#c4161c'; c.fillText('PRESS GENTLY', ww / 2, hh * .55); c.fillStyle = '#333'; c.fillText("IT'S OLDER THAN YOU", ww / 2, hh * .595);
    c.fillStyle = '#d8d0bc'; c.fillRect(0, hh * .96, ww, hh * .04);
  });
  const wallM = toon('#fff', { map: brick }), roofM = toon('#3a4a3a');
  dressBlock(block(g, w, H, d, [wallM, wallM, roofM, roofM, wallM, toon('#fff', { map: front })], x, 0, z, 0, { outline: .04 }), { w, h: H, d, wall: '#9a5a44', trim: '#d8d0bc', cornice: false, parapet: false, units: false });
  const roof = PO(new THREE.Mesh(new Cone(1, 1, 4), roofM), x, H + .9, z); roof.rotation.y = Math.PI / 4; roof.scale.set((w / 2 + .7) / .7071, 1.8, (d / 2 + .7) / .7071); roof.castShadow = true; addOutline(roof, .02); g.add(roof);
  g.add(PO(new THREE.Mesh(new Box(w + 1.2, .25, d + 1.2), toon('#d8d0bc')), x, H + .05, z)); // eaves
  for (const s of [-1, 1]) { const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0c0').multiplyScalar(1.6) }); lm.userData.noBake = true; g.add(PO(new THREE.Mesh(new Cyl(.12, .16, .25, 10), lm), x + s * w * .28, 2.9, F - .2)); }
  g.add(PO(new THREE.Mesh(new Box(.9, .5, .05), toon('#888')), x, H - .5, z + d / 2 + .03)); // a vent round the back
  // the drinking fountain, right between the doors. Clip it and it finally has some pressure
  const fx = x, fz = F - .35, grp = new THREE.Group(); grp.position.set(fx, 0, fz); g.add(grp); const steelM = toon('#a8acb0'), top = new THREE.Group();
  grp.add(PO(new THREE.Mesh(new Cyl(.16, .2, .8, 12), toon('#8a8478')), 0, .4, 0));
  top.add(PO(new THREE.Mesh(new Cyl(.32, .24, .14, 16), steelM), 0, .87, 0), PO(new THREE.Mesh(new Cyl(.03, .03, .12, 6), chrome()), 0, 1, .05), PO(new THREE.Mesh(new Box(.08, .06, .06), chrome()), .22, .86, .26));
  grp.add(top); shadows(grp);
  const fb = g.solid(null, [[.3, .5, .3]], { pos: V(fx, .5, fz), quat: new THREE.Quaternion() });
  new Breakable(g, { obj: grp, body: fb, keep: [top], hp: 10, fragile: 2.5, name: 'Drinking fountain', mat: 'metal', points: 120, size: .4, centerOff: V(0, .6, 0),
    onBreak() { grp.remove(top); top.position.set(fx, .2, fz); const tb = new CANNON.Body({ mass: 8, material: g.mats.debris }); tb.addShape(new CANNON.Box(new CANNON.Vec3(.3, .1, .3)), new CANNON.Vec3(0, .87, 0)); tb.position.set(fx, .2, fz); tb.velocity.set(rnd(-3, 3), 9, rnd(-4, -1)); tb.angularVelocity.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)); g.onDebris(top, tb);
      g.geyser(V(fx, .9, fz), 22); g.wetScreen?.(V(fx, 1, fz), .7); g.say('The drinking fountain finally has some pressure.'); } });
  // round it off: a bike rack, the bins, a bench, and a hedge either side
  P.trashCan(g, x - w / 2 - 1, F + .5); P.trashCan(g, x + w / 2 + 1, F + .5);
  const rack = new THREE.Group(); rack.position.set(x + w / 2 + 3.5, 0, z); for (let k = 0; k < 5; k++) { const hp = PO(new THREE.Mesh(new THREE.TorusGeometry(.4, .03, 6, 14, Math.PI), toon('#555')), 0, 0, -1.6 + k * .8); hp.rotation.y = Math.PI / 2; rack.add(hp); }
  topple(g, shadows(rack), .3, .4, 1.8, { name: 'Bike rack', points: 20, release: { mass: 40 } });
}

// ---------- the plaza: a fountain, carts, chess tables ----------
function chessTable(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const conc = toon('#a8a49c');
  const board = paint(128, 128, (c, w, h) => { c.fillStyle = '#a8a49c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) for (let k = 0; k < 8; k++) { c.fillStyle = (i + k) % 2 ? '#2a2a2a' : '#e8e0cc'; c.fillRect(16 + i * 12, 16 + k * 12, 12, 12); } });
  grp.add(PO(new THREE.Mesh(new Cyl(.2, .3, .72, 10), conc), 0, .36, 0), PO(new THREE.Mesh(new Box(1.1, .08, 1.1), [conc, conc, toon('#fff', { map: board }), conc, conc, conc]), 0, .76, 0));
  for (const [a, b] of [[1, 0], [-1, 0]]) grp.add(PO(new THREE.Mesh(new Cyl(.22, .22, .45, 10), conc), a * .95, .22, b));
  for (let i = 0; i < 5; i++) grp.add(PO(new THREE.Mesh(new Cyl(.03, .04, .08 + Math.random() * .06, 6), toon(i % 2 ? '#111' : '#f4f0e8')), rnd(-.35, .35), .84, rnd(-.35, .35)));
  shadows(grp);
  const b = new CANNON.Body({ mass: 240, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, .4, .6)), new CANNON.Vec3(0, .4, 0)); b.position.set(x, 0, z); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Chess table', mat: 'stone', size: .8 });
}
function plaza(g) {
  const { x, z } = PLZ;
  const rim = PO(new THREE.Mesh(new Cyl(4.4, 4.7, .7, 28, 1, true), toon('#b8ac98')), x, .35, z); addOutline(rim, .03); g.add(rim);
  g.add(PO(new THREE.Mesh(new THREE.RingGeometry(4.2, 4.55, 28).rotateX(-Math.PI / 2), toon('#d8ccb8')), x, .71, z));
  g.solid(null, Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [.35, .6, 1.25, V(Math.cos(a) * 4.45, .6, Math.sin(a) * 4.45) /* taller than the rim, so a bumper can't ride up and hang on it */, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)]; }), { pos: V(x, 0, z), quat: new THREE.Quaternion() });
  // the basin water (waterkit.js): knee-deep and clear down to the tiles, foam round the rim and the pedestal, and
  // the spray landing in it keeps it ringing
  const bed = (bx, bz) => { const r = Math.hypot(bx - x, bz - z); return r > 4.3 || r < 1.05 ? 1 : .05; };
  const water = PO(new THREE.Mesh(new THREE.CircleGeometry(4.4, 40).rotateX(-Math.PI / 2), waterMaterial({ deep: '#1f5a6e', shallow: '#4f98a0', depth: bedTexture({ bed, y: .5, rect: [x - 4.6, z - 4.6, x + 4.6, z + 4.6], res: 96, max: 1 }), scale: 2.2, strength: .7, foam: .12, alpha: [.55, .9], clarity: 2.2 })), x, .5, z);
  water.renderOrder = 1; g.add(water);
  g.addWater({ mesh: water, y: .5, test: (px, pz) => { const r = Math.hypot(px - x, pz - z); return r < 4.3 && r > 1.05; }, envAt: V(x, 2.2, z + 6) });
  // a floor under it, so you see tiles through the water rather than the plaza
  { const tiles = paint(128, 128, (c, w, h) => { c.fillStyle = '#5f8f98'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(20,50,60,.45)'; c.lineWidth = 2; for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(4, 4); g.add(PO(new THREE.Mesh(new THREE.CircleGeometry(4.4, 40).rotateX(-Math.PI / 2), toon('#fff', { map: tiles })), x, .08, z)); }
  // the centrepiece: a fork and a spoon crossed, spouting from the tips
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const cm = new THREE.MeshStandardMaterial({ color: '#c8a050', metalness: .8, roughness: .3 });
  grp.add(PO(new THREE.Mesh(new Cyl(.9, 1.1, 1.2, 16), toon('#b8ac98')), 0, .6, 0));
  for (const s of [-1, 1]) { const u = new THREE.Group(); u.position.set(0, 1.2, 0); u.rotation.z = s * .35; u.add(PO(new THREE.Mesh(new Box(.2, 3, .1), cm), 0, 1.5, 0)); if (s < 0) { const sp = PO(new THREE.Mesh(new Ball(.5, 14, 10), cm), 0, 3.3, 0); sp.scale.set(.8, 1.2, .25); u.add(sp); } else for (const t of [-.24, -.08, .08, .24]) u.add(PO(new THREE.Mesh(new Box(.07, .8, .07), cm), t, 3.4, 0)); grp.add(u); }
  g.add(shadows(grp));
  g.fountain = [V(x - 1.3, 4.6, z), V(x + 1.3, 4.6, z)];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .2; if (Math.abs(Math.sin(a)) > .9) continue; P.bench(g, x + Math.cos(a) * 8.6, z + Math.sin(a) * 8.6, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  // the vendors: Sal roasts nuts where the Pretzel Walk crosses into the plaza, so the whole plaza smells of them;
  // pretzels on the far side of the fountain; soft serve out by the basketball court where the kids are.
  // Frank works the south gate, first thing you pass coming up the Mustard Mile (see build()).
  vendorCart(g, x - 7, z - 12, .3, 'nuts');
  vendorCart(g, x + 8, z + 9, -2.2, 'pretzel');
  vendorCart(g, 30, 20, 2.6, 'scoop');
  chessTable(g, -24, 26); chessTable(g, -20, 30); chessTable(g, -26, 32);
  for (const [tx, tz] of [[-10, 20], [10, 22], [-14, 44], [12, 46]]) P.trashCan(g, tx, tz);
}

// ---------- the level ----------
export const park = {
  id: 'park', name: 'Central Spork', place: 'City park', surface: 'dirt', song: 'park', grain: .5,
  blurb: 'A gold October afternoon in the big park downtown. Tear up the wood chips, knock the horses off the Gravy-Go-Round, fold up the tennis cage, flatten the hedges on the Mustard Mile, and do not touch the art. The comfort station closes at dusk. So do you.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#e8c8a0'); S.fog = new THREE.Fog('#e6c6a2', 110, 470);
    sky(g, { top: '#3a6ab8', top2: '#6a9ad0', mid: '#e8c098', bot: '#f6d8b0', ground: '#e8c8a0', dir: V(-.82, .36, -.44), body: 'sun', bodySize: 50, bodyColor: '#ffe2b0',
      glowInner: 'rgba(255,220,160,.95)', glowOuter: 'rgba(255,160,90,.32)', clouds: { n: 16, lit: '#fff4e4', shade: '#d8b8a8', rim: 'rgba(255,200,140,.5)', el: [.08, .45], drift: .003 }, birds: 'pigeons' });
    g.add(new THREE.HemisphereLight('#cfe0ff', '#7a6a3a', 1.15));
    keyLight(g, '#ffe0b0', 2.5, V(-.82, .36, -.44), 50);
    g.bounds = { x: 104, z: 88 };

    // ---------- the ground ----------
    cityGround(g);
    const grass = grassTex(); grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set(36, 31); grass.anisotropy = 8;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(WALL_X * 2, WALL_Z * 2), Object.assign(toon('#fff', { map: grass }), { aoMap: lawnMacro(), aoMapIntensity: 1 })); lawn.rotation.x = -Math.PI / 2; lawn.position.y = .005; lawn.receiveShadow = true; g.add(lawn);
    wear(g, WALL_X * 2, WALL_Z * 2, { dark: '#3a3a1a', light: '#c8d890', patches: 80, tracks: 14, stains: 10, strength: 1.1 });
    decal(g, WALL_X * 2, WALL_Z * 2, parkSheet(), 0, 0, 0, .02, { transparent: true });
    { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), surf('chips', Math.round(PG.rx * 2 / 2.4), Math.round(PG.rz * 2 / 2.4))); m.scale.set(PG.rx - .2, 1, PG.rz - .2); m.position.set(PG.x, .035, PG.z); m.receiveShadow = true; m.userData.ground = true; g.add(m); } // real bark, sharp up close, over the sheet's flat brown
    parkWall(g); avenueRow(g); skyline(g); curbCars(g);

    // ---------- the attractions ----------
    playground(g); tennis(g); basketball(g); carousel(g); sculptures(g); comfortStation(g); plaza(g); nutPile(g, NUTS.x, NUTS.z);
    vendorCart(g, -6.6, 78, Math.PI / 2, 'dog'); // Frank's Franks: parked on the Mustard Mile just inside the south gate, where everyone comes in

    // ---------- along the paths: lamps, benches, bins, a hedge down the Mustard Mile ----------
    const taken = [];
    const clear = (x, z, r) => Math.abs(x) < 101 && Math.abs(z) < 86 && !ZONES.some(f => f(x, z)) && !taken.some(([tx, tz, tr]) => (tx - x) ** 2 + (tz - z) ** 2 < (tr + r) ** 2) && !nearPath(x, z, r);
    alongPath(PATHS.ramble, 26, PATHS.ramble.w / 2 + .9, (x, z) => { if (clear(x, z, .4)) { parkLamp(g, x, z); taken.push([x, z, 1.5]); } });
    alongPath(PATHS.mile, 11, PATHS.mile.w / 2 + .9, (x, z) => { if (Math.abs(z) < 86) { parkLamp(g, x, z); taken.push([x, z, 1.5]); } }, { both: true, from: .08, to: .95 });
    alongPath(PATHS.pretzel, 18, PATHS.pretzel.w / 2 + .9, (x, z) => { if (clear(x, z, .4) || ZONES[3](x, z) || ZONES[4](x, z)) { if (!nearPath(x, z, .3)) { parkLamp(g, x, z); taken.push([x, z, 1.5]); } } });
    alongPath(PATHS.ramble, 31, PATHS.ramble.w / 2 + 1.2, (x, z, yaw, s, i) => { if (!clear(x, z, 1.2)) return; P.bench(g, x, z, yaw); taken.push([x, z, 2]); if (i % 2) { const bx = x + Math.sin(yaw + Math.PI / 2) * 1.8, bz = z + Math.cos(yaw + Math.PI / 2) * 1.8; if (clear(bx, bz, .4)) { P.trashCan(g, bx, bz); taken.push([bx, bz, .8]); } } }, { from: .02 });
    const bushes = [];
    alongPath(PATHS.mile, 2.6, PATHS.mile.w / 2 + 2.6, (x, z) => { if (Math.abs(z) < 88) bushes.push([x, z, rnd(.9, 1.15)]); }, { both: true, from: .1, to: .9 });
    for (let k = 0; k < 9; k++) bushes.push([WC.x - WC.w / 2 + .6 + k * 1.1, WC.z + WC.d / 2 + .9, rnd(.7, .9)]); // along the back of the comfort station
    for (let k = 0; k < 16; k++) { const t = k / 16; bushes.push([SCU.x0 + 6 + t * (SCU.x1 - SCU.x0 - 12), SCU.z1 - 1, rnd(.8, 1.1)]); }
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; bushes.push([CAR.x + Math.cos(a) * 12.8, CAR.z + Math.sin(a) * 12.8, rnd(.6, .8)]); }
    for (let c = 0; c < 22; c++) { // clumps of three or four out on the lawn
      const x = rnd(-98, 98), z = rnd(-84, 84); if (!clear(x, z, 3)) continue;
      for (let k = 0; k < 3 + (Math.random() < .5); k++) bushes.push([x + rnd(-1.8, 1.8), z + rnd(-1.8, 1.8), rnd(.7, 1.3)]); taken.push([x, z, 3]);
    }
    plantBushes(g, bushes.filter(([x, z]) => !nearPath(x, z, .6)));

    // ---------- signs, hydrants, the rules ----------
    sign(g, -2, 82, Math.PI, 2.6, 1.7, (c, w, h) => { c.fillStyle = '#1e4a2e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#e8c45a'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); words(c, 'PARK RULES', w / 2, h * .14, 40, '#e8c45a');
      c.font = '600 19px Rubik, Arial'; c.fillStyle = '#f4f0e4'; c.textAlign = 'left';
      ['1. Dogs on leash. Owners also on leash.', '2. Do not feed the pigeons gravy.', '3. No vehicles. This means you, food trucks.', '4. No skateboarding on the Colonel.', '5. Carousel riders must be under 60 in.', '6. Park closes at dusk. Dusk is negotiable.'].forEach((l, i) => c.fillText(l, 26, h * (.3 + i * .11)));
      c.font = 'italic 14px Georgia'; c.textAlign = 'center'; c.fillStyle = '#e8c45a'; c.fillText('Dept. of Parks & Gravy, City of Sloppy Junction', w / 2, h * .95); }, '#1e4a2e');
    const keepOff = (c, w, h) => { c.fillStyle = '#f4f0e4'; c.fillRect(0, 0, w, h); words(c, 'KEEP OFF', w / 2, h * .32, 38, '#1e4a2e'); words(c, 'THE GRASS', w / 2, h * .7, 38, '#1e4a2e'); };
    for (const [x, z, yaw] of [[-30, -48, .4], [26, -50, -.3], [-30, 62, 2.6], [60, 40, -2]]) if (clear(x, z, 1)) { sign(g, x, z, yaw, .8, .5, keepOff); taken.push([x, z, 1.5]); }
    const post = (x, z, yaw, lines) => sign(g, x, z, yaw, 1.3, .9, (c, w, h) => { c.fillStyle = '#2a2420'; c.fillRect(0, 0, w, h); c.font = '800 22px Rubik, Arial'; c.fillStyle = '#f4f0e4'; c.textAlign = 'left'; lines.forEach((l, i) => c.fillText(l, 18, h * (.28 + i * .24))); }, '#2a2420');
    post(4.5, 15, 0, ['← SCULPTURE GARDEN', 'CAROUSEL ↑', 'BASKETBALL →']); post(-4, 62, 0, ['↑ PRETZEL PLAZA', '→ COMFORT STATION', '← THE RAMBLE']); post(-40, -40, .5, ['↑ PLAYGROUND', '→ GREAT LAWN']);
    for (const [x, z] of [[-100, 34], [100, -10], [-14, 86], [10, -86]]) P.hydrant(g, x, z);

    pinata(g, 24, -76, 0); taken.push([24, -76, 9]); // the birthday party's (the bounce house is just west of here)

    // ---------- trees: everywhere there is lawn, each kind where a park's gardeners would have put it ----------
    // The number of trees and the room round each are what they were when every tree was the same kind: change what grows, not how tight it is.
    let n = 0;
    for (let tries = 0; n < 66 && tries < 2000; tries++) {
      const x = rnd(-100, 100), z = rnd(-85, 85), s = rnd(.85, 1.25);
      if (!clear(x, z, 2.4 * s)) continue;
      plantTree(g, growsAt(x, z), x, z, s); taken.push([x, z, 3.2 * s]); n++;
    }

    g.spawns = [{ pos: V(-24, 0, -58), yaw: Math.PI / 2 }, { pos: V(24, 0, -60), yaw: -Math.PI / 2 }, { pos: V(36, 0, -16), yaw: -Math.PI / 2 }, { pos: V(-36, 0, -16), yaw: Math.PI / 2 },
      { pos: V(-36, 0, 46), yaw: Math.PI }, { pos: V(36, 0, 36), yaw: Math.PI }, { pos: V(74, 0, 40), yaw: Math.PI }, { pos: V(-62, 0, 66), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, 12) }, { kind: 'oil', pos: V(PG.x, 0, PG.z) }, { kind: 'oil', pos: V(74, 0, -62) }, { kind: 'oil', pos: V(-60, 0, 60) },
      { kind: 'ammo', pos: V(BB.x, 0, BB.z) }, { kind: 'ammo', pos: V(-66, 0, 24) }, { kind: 'ammo', pos: V(36, 0, 48) }, { kind: 'ammo', pos: V(-4, 0, -60) }, { kind: 'ammo', pos: V(88, 0, -24) }];
    for (const s of [...g.spawns, ...g.pickupSpots]) taken.push([s.pos.x, s.pos.z, 4]);
  },
  onBlast(g, p, power, by) { g.pinata?.blast(p, power, by); },
  update(g, dt) {
    followLight(g);
    updateCarousel(g, dt); updateChips(g, dt); crushBushes(g, dt); updateNuts(g, dt);
    // swings and the glider: pendulums that a passing truck sets going
    const wp = new THREE.Vector3();
    for (const s of g.swings || []) {
      s.pv.getWorldPosition(wp);
      for (const t of g.trucks) { if (t.dead) continue; const p = t.body.position, d2 = (p.x - wp.x) ** 2 + (p.z - wp.z) ** 2; if (d2 < 16) { const v = t.body.velocity; s.v += Math.sign(v.x + v.z || 1) * Math.min(3, Math.hypot(v.x, v.z) * .15) * dt * 6 * (1 - Math.sqrt(d2) / 4); } }
      s.v += (-9.8 / s.L * Math.sin(s.a) - .25 * s.v) * dt; s.v += Math.sin(g.time * .7 + s.L * 3) * dt * .05; // and the breeze
      s.a = Math.max(-1.3, Math.min(1.3, s.a + s.v * dt)); s.pv.rotation.x = s.a;
    }
    for (const r of g.riders || []) {
      for (const t of g.trucks) if (!t.dead && Math.hypot(t.body.position.x - r.x, t.body.position.z - r.z) < 4) r.v += rnd(-1, 1) * dt * 30;
      r.v += (-40 * r.a - 2 * r.v) * dt; r.a += r.v * dt; r.top.rotation.z = r.a; r.top.rotation.x = r.a * .5;
    }
    // the fountain sprays from the fork and the spoon
    if (g.fountain && Math.random() < dt * 5) { const s = Math.random() < .5 ? -1 : 1; g.ripple(PLZ.x + s * rnd(2, 3.6), PLZ.z + rnd(-1.2, 1.2), rnd(.25, .45), true); }
    if (g.fountain && Math.random() < .8) for (const f of g.fountain) g.fx.emit('water', f.clone(), { vel: V(rnd(-1, 1) + (f.x - PLZ.x) * .8, rnd(3, 4.5), rnd(-1, 1)), size: .2, grow: .5, life: 1.2 });
    // leaves come down out of the trees near you
    if (Math.random() < dt * 3 && g.truck) { const p = g.truck.body.position; g.fx.emit('dust', V(p.x + rnd(-18, 18), rnd(6, 10), p.z + rnd(-18, 18)), { vel: V(rnd(-.6, .6) + .6, -.9, rnd(-.6, .6)), size: .16, grow: .16, life: 7, tint: pick(LEAF), opacity: .9 }); }
    for (const b of g.beacons || []) b.color.setRGB(Math.sin(g.time * 3) > .6 ? 3 : .3, 0, 0);
  },
};
