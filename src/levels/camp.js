// TALL TALE LODGE: a kids' sleepaway camp on Salmon Lake, Montana, on a summer evening.
// Log cabins (Bear, Wildcat, Coyote... and Goat's Nest down by the swim beach), the mess hall, two fire pits,
// a swim area roped off with buoys, aluminium canoes and kayaks on the shore, the dock with the camp pontoon
// tied up, a lily-pad cove, and the mountain behind camp with the Big One (a giant white trout) on top that every camper hikes to.
// Drives easier than a real camp: wide lanes, gentle ground. The lake: wade the shallows (spray, drag, lily
// pads shoved aside), but get out past your depth and the water drags you down and the lifeguard blows the whistle.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, chrome, paint, addOutline, deformable } from '../kit.js';
import { surf, roofUV } from './mats.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { mudPit, findMudSpot } from '../mud.js';
import { waterMaterial, waterSheet, bedTexture } from '../waterkit.js';
import { sky } from './sky.js';
import { plantTree } from '../trees.js';
import { V, rnd, pick, words, grime, speckle, keyLight, followLight, terrain, slopes, onGround } from './lkit.js';
import { building } from './buildings.js';
import { topple, picnicTable } from './school.js';
import { waterFight } from '../gags2.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const lerp = THREE.MathUtils.lerp, smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const shadow = grp => { grp.traverse(o => { if (o.isMesh && !o.userData.outline) o.castShadow = true; }); return grp; };

// ---------- the lay of the land ----------
export const WY = 2.2; // lake surface
const COVE = { x: -74, w: 15 }; // the lily-pad cove bites into the shore west of camp
export const shoreZ = x => 30 + 4 * Math.sin(x * .035 + .7) + 2.5 * Math.sin(x * .09 + 2) - 24 * Math.exp(-(((x - COVE.x) / COVE.w) ** 2));
export const SWIM = { x0: 34, x1: 58, z1: 50 }, DOCK = { x: 0, z0: 30, z1: 62 };
const SUMMIT = { x: -20, z: -330 }; // far enough back that it sits in the frame from camp, not straight overhead
// Laid out with room to drive (Pat, 2026-12-12: the camp felt cramped): the mess hall sits back off a wide lawn, cabins
// and the court spread out toward the woods, and the trees thin out.
export const MESS = { x: 0, z: -21 }, COURT = { x: -48, z: -77.2 }, ARCHERY = { x: 81.6, z: -74.8 }, SUNDOWN = { x: 28.8, z: -65 }, COUNCIL = { x: -36, z: 18 };
export const CABINS = [ // name, x, z, yaw (front faces local +z), sign line, colour of the trim
  ['BEAR', -48, -12.7, Math.PI / 2 - .2, 'LIGHTS OUT 9:30 · WE MEAN IT', '#c4161c'],
  ['WILDCAT', -76.8, -26, Math.PI / 2, 'NO FOOD IN CABINS (LOOKING AT YOU, TYLER)', '#e8a020'],
  ['COYOTE', -55.2, -47.9, Math.PI / 2 + .3, 'HOWL QUIETLY', '#2f6fb0'],
  ['MARMOT', -96, -55.2, Math.PI / 3, 'WHISTLE IF YOU NEED US', '#5a8a3a'],
  ['ELK', 48, -15.9, -Math.PI / 2 + .2, 'BUGLE PRACTICE CANCELLED', '#7a3a8a'],
  ['OSPREY', 86.4, -9.3, -Math.PI / 2, 'SHOES OFF · FISH OUTSIDE', '#1c6a7a'],
  ['WOLVERINE', 100.8, -43, -Math.PI / 2 - .3, 'CABIN OF THE WEEK (WEEK 2)', '#3a3a40'],
];
export const GOATS = { x: 63, z: 15, yaw: Math.PI + .25 }; // Goat's Nest: up on the knoll over the swim beach, porch facing the water
const FLATS = [[MESS.x, MESS.z, 22], [COURT.x, COURT.z, 18], [ARCHERY.x, ARCHERY.z, 14], [SUNDOWN.x, SUNDOWN.z, 12], [COUNCIL.x, COUNCIL.z, 9], [GOATS.x, GOATS.z, 8],
  ...CABINS.map(c => [c[1], c[2], 7.5])];

function bedH(x, z, d) { // the lake floor, d metres out from the shore
  let b = WY + .3 - Math.min(d, 6) * .15 - Math.max(0, d - 6) * .13;
  const c = Math.exp(-(((x - COVE.x) / 21) ** 2)); b = lerp(b, Math.max(b, WY - .5 - Math.max(0, d - 30) * .12), c); // the cove stays shallow: lily pads, mud
  const s = Math.exp(-(((x - 46) / 13) ** 2)); b = lerp(b, WY + .3 - Math.min(d, 3) * .25 - Math.max(0, Math.min(d, 16) - 3) * .03 - Math.max(0, d - 16) * .2, s); // the swim area: wading depth out to the raft
  b = Math.max(b, WY - 2.4 + Math.max(0, z - 165) * .36 + Math.max(0, z - 172) ** 1.2 * .12 + (z > 168 ? 1.5 * Math.sin(x * .05) * Math.sin(z * .07) : 0)); // the far shore climbs into hills
  b = Math.max(b, WY + 1.5 - Math.hypot((x - 70) * .9, z - 125) * .22); // a little pine island out in the lake
  return Math.max(.05, b);
}
function baseH(x, z) {
  const d = z - shoreZ(x); let h;
  if (d > 0) h = bedH(x, z, d);
  else { const L = -d; h = WY + .3 + Math.min(L, 4) * .06 + Math.min(Math.max(L - 4, 0), 30) * .035 + .45 * Math.sin(x * .045 + 1) * Math.sin(z * .05 + .3) * smooth(4, 14, L);
    h += Math.min(28, Math.max(0, Math.abs(x) - 118) ** 2 * .012) * smooth(2, 30, L); } // wooded hills either side, easing down to the shore
  h += Math.min(6, Math.max(0, -82 - z) ** 2 * .012); // a low bench behind camp, a meadow, then...
  const r = Math.hypot((x - SUMMIT.x) * .85, z - SUMMIT.z), k = Math.max(0, 1 - r / 225); // ...and then the mountain
  h += 30 * k ** 1.3 + 56 * k ** 4 + k * (7 * Math.sin(x * .05 + z * .02) + 5 * Math.sin(z * .08 - x * .04)); // low enough to sit in the chase camera's frame
  return h;
}
function heightFn(x, z) {
  let h = baseH(x, z);
  for (const [cx, cz, r] of FLATS) { const dd = Math.hypot(x - cx, z - cz); if (dd < r * 1.4) h = lerp(baseH(cx, cz), h, smooth(r * .75, r * 1.35, dd)); }
  return h;
}
const isLake = (x, z) => z > shoreZ(x) - .5 && heightFn(x, z) < WY;

// ---------- the ground: meadow, needles, dirt paths, the beach, and the lake floor seen through the water ----------
const GX0 = -200, GX1 = 200, GZ0 = -440, GZ1 = 220;
function groundTex() {
  const W = 1600, H = 2048, ppm = W / (GX1 - GX0), ppz = H / (GZ1 - GZ0), X = x => (x - GX0) * ppm, Z = z => (z - GZ0) * ppz;
  return paint(W, H, (c) => {
    // base colour per cell from where it is: lake depth, beach, meadow, forest floor, mountainside
    const lw = 400, lh = 660, img = c.createImageData(lw, lh), D = img.data, cs = (GX1 - GX0) / lw, csz = (GZ1 - GZ0) / lh;
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const MEADOW = [106, 138, 62], DRY = [150, 150, 84], NEEDLES = [92, 84, 52], SAND = [214, 192, 140], MUD = [84, 86, 52], SHALLOW = [150, 140, 96], DEEP = [38, 58, 52], ROCK = [118, 112, 100], MTN = [62, 88, 50];
    for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
      const x = GX0 + (i + .5) * cs, z = GZ0 + (j + .5) * csz, d = z - shoreZ(x), h = heightFn(x, z);
      let col;
      if (h < WY + .25 && d > -2) { const dep = WY - h; col = mix(SHALLOW, DEEP, smooth(0, 2, dep)); const cv = Math.exp(-(((x - COVE.x) / 20) ** 2)); col = mix(col, MUD, cv * .7 * smooth(-.3, .3, dep)); }
      else {
        const n = Math.sin(x * .13) * Math.sin(z * .11) + Math.sin(x * .031 + z * .027) * .8;
        col = mix(MEADOW, DRY, smooth(-.4, 1.2, n) * .45);
        const edge = Math.max(Math.abs(x) - 104, -z - 86, 0); col = mix(col, NEEDLES, smooth(0, 14, edge) * .8); // forest floor round the edge
        if (h > WY + 8) col = mix(col, MTN, smooth(WY + 8, WY + 30, h)); if (h > WY + 42) col = mix(col, ROCK, smooth(WY + 42, WY + 62, h) * .85); // bare rock up top
        const beach = Math.exp(-(((x - 50) / 22) ** 4)) * smooth(-9, -3, d); col = mix(col, SAND, Math.max(beach, smooth(-2.2, -.4, d) * .85));
      }
      const k = (j * lw + i) * 4; D[k] = col[0]; D[k + 1] = col[1]; D[k + 2] = col[2]; D[k + 3] = 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = lw; tmp.height = lh; tmp.getContext('2d').putImageData(img, 0, 0);
    c.imageSmoothingEnabled = true; c.drawImage(tmp, 0, 0, W, H);
    // patchy colour so the meadow isn't one flat green
    for (let i = 0; i < 500; i++) { c.fillStyle = pick(['rgba(130,150,60,.18)', 'rgba(70,100,40,.2)', 'rgba(160,150,80,.16)', 'rgba(90,80,50,.16)']); c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(10, 60), rnd(8, 40), rnd(0, 3), 0, 7); c.fill(); }
    speckle(c, W, H, 70000, ['rgba(130,160,70,.5)', 'rgba(70,96,40,.5)', 'rgba(150,140,90,.45)', 'rgba(60,70,40,.45)'], 2);
    // big soft drifts of colour across the meadow: clover, buttercups going over, damp hollows, grass gone to seed
    for (let i = 0; i < 150; i++) { let x = rnd(0, W), y = rnd(H * .45, H); const col = pick(['168,166,78', '66,104,42', '150,128,72', '92,132,48', '56,86,40', '186,180,96']); for (let k = 0; k < 6; k++) { const q = rnd(16, 60), gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${col},.2)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); x += rnd(-40, 40); y += rnd(-30, 30); } }
    for (let i = 0; i < 90; i++) { const x = rnd(0, W), y = rnd(H * .45, H), col = pick(['#e8d24a', '#d8cc6a', '#b8c04a']); for (let k = 0; k < 26; k++) { c.fillStyle = col; c.globalAlpha = .4; c.fillRect(x + rnd(-1, 1) * rnd(0, 34), y + rnd(-1, 1) * rnd(0, 26), 1.5, 1.5); } } c.globalAlpha = 1;
    // dirt paths worn between the buildings, the way kids actually walk
    const path = (pts, w = 3.2) => {
      c.strokeStyle = 'rgba(146,114,74,.85)'; c.lineWidth = w * .62 * ppm; c.lineCap = c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, z], k) => k ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke();
      // soft dabs thinning out to the sides, so the edge crumbles into the grass; pale and dusty down the middle where everybody walks
      for (let k = 1; k < pts.length; k++) { const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L, nz = (bx - ax) / L;
        for (let d = 0; d < L; d += .26) { const o = rnd(-1, 1), side = Math.sign(o) * Math.abs(o) ** .7 * (w * .5 + rnd(0, .9)), mid = Math.abs(side) < w * .28, x = X(ax + (bx - ax) * d / L + nx * side), y = Z(az + (bz - az) * d / L + nz * side), q = rnd(.5, 1.3) * ppm, col = mid ? pick(['186,154,110', '170,138,96']) : pick(['140,108,70', '122,96,60', '156,124,82']), gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${col},.55)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); } }
    };
    path([[0, 33], [0, 20], [0, -13]], 5); // dock, arch, lawn, mess hall steps
    path([[0, 8], [-21.6, 6], [-40.8, 0], [-48, -12.7], [-62.4, -21.1], [-76.8, -26], [-69.6, -40.6], [-55.2, -47.9], [-72, -57.7], [-96, -55.2]]);
    path([[0, 8], [24, 6], [40.8, -5.9], [48, -15.9], [67.2, -12.7], [86.4, -9.3], [96, -28.4], [100.8, -43]]);
    path([[24, 6], [40, 18], [52, 22], [GOATS.x, GOATS.z]]); // down to the beach and Goat's Nest
    path([[-21.6, 6], [-36, 18]]); path([[0, -31], [12, -52.8], [SUNDOWN.x, SUNDOWN.z], [9.6, -84.5], [0, -96.7], [-6, -100], [8, -130], [-14, -165], [6, -200], [-22, -240], [2, -275], [-26, -305], [SUMMIT.x, SUMMIT.z]], 2.6); // sundown, then the summit trail switchbacks
    path([[-24, -35.7], [COURT.x, COURT.z + 6]]); path([[48, -15.9], [67.2, -52.8], [ARCHERY.x, ARCHERY.z + 6]]);
    // basketball court (painted asphalt) and the sundown clearing
    c.save(); c.translate(X(COURT.x), Z(COURT.z)); c.fillStyle = '#4a4a4c'; c.fillRect(-15 * ppm, -8.5 * ppm, 30 * ppm, 17 * ppm); speckle(c, 0, 0, 0, []);
    c.strokeStyle = 'rgba(240,236,220,.85)'; c.lineWidth = .14 * ppm; c.strokeRect(-14 * ppm, -7.5 * ppm, 28 * ppm, 15 * ppm); c.beginPath(); c.moveTo(0, -7.5 * ppm); c.lineTo(0, 7.5 * ppm); c.stroke();
    c.beginPath(); c.arc(0, 0, 1.8 * ppm, 0, 7); c.stroke(); for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 14 * ppm, 0, 6.7 * ppm, Math.PI / 2, -Math.PI / 2, s > 0); c.stroke(); c.strokeRect(s > 0 ? 8.2 * ppm : -14 * ppm, -2.4 * ppm, 5.8 * ppm, 4.8 * ppm); }
    c.restore();
    c.fillStyle = 'rgba(150,120,80,.6)'; c.beginPath(); c.arc(X(SUNDOWN.x), Z(SUNDOWN.z), 9 * ppm, 0, 7); c.fill();
    c.fillStyle = 'rgba(140,116,80,.55)'; c.beginPath(); c.arc(X(COUNCIL.x), Z(COUNCIL.z), 8 * ppm, 0, 7); c.fill();
    // the swim beach gets raked lines; the shore elsewhere gets pebbles
    c.strokeStyle = 'rgba(190,168,118,.6)'; c.lineWidth = 1.5; for (let k = 0; k < 40; k++) { const z = 22 + k * .35; c.beginPath(); c.moveTo(X(32), Z(z)); c.lineTo(X(70), Z(z + rnd(-.3, .3))); c.stroke(); }
    for (let i = 0; i < 9000; i++) { const x = rnd(GX0, GX1), z = shoreZ(x) + rnd(-2.5, .8); c.fillStyle = pick(['#8a8478', '#6e6a62', '#a09a8c', '#5a5448']); c.fillRect(X(x), Z(z), 2, 2); }
    // weed beds on the lake floor and the mud in the cove
    for (let i = 0; i < 400; i++) { const x = rnd(-150, 150), z = shoreZ(x) + rnd(3, 30); c.fillStyle = 'rgba(50,70,40,.35)'; c.beginPath(); c.ellipse(X(x), Z(z), rnd(3, 12), rnd(2, 8), rnd(0, 3), 0, 7); c.fill(); }
    grime(c, W, H, 4000, .08);
  });
}

// ---------- trees ----------
function pine(g, x, z, s = 1, larch = false) { // one you can knock over
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const dark = toon(larch ? pick(['#7a9a3a', '#6a8a34']) : pick(['#2a4a2a', '#2f5230', '#244026']), { vc: true, leafy: 'pine' }), trunkM = toon('#5a3a22');
  const trunk = new THREE.Mesh(new Cyl(.18 * s, .3 * s, 3.4 * s, 7), trunkM); trunk.position.y = 1.7 * s; grp.add(trunk);
  for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(pineTier((2.1 - k * .45) * s, 2.5 * s), dark); c.position.y = (3 + k * 1.45) * s; c.rotation.y = rnd(0, 3); addOutline(c, .03); grp.add(c); }
  shadow(grp);
  return topple(g, grp, .3 * s, 2.5 * s, .3 * s, { name: 'Pine tree', points: 60, release: { mass: 300 * s }, onRelease() { sfx.treeFall(grp.position, Math.min(1.3, s)); for (let i = 0; i < 16; i++) g.fx.emit('dust', grp.position.clone().add(V(0, 4 * s, 0)), { vel: V(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2)), size: .5, grow: 1, life: 1.5, tint: '#4a6a30' }); } });
}
// Montana's mix: groves of aspen, and between them ponderosa, larch, spruce and fir
function mixed(g, x, z) {
  const kind = Math.sin(x * .07 + 1) * Math.cos(z * .06) > .3 && Math.random() < .85 ? 'aspen' : pick(['ponderosa', 'ponderosa', 'larch', 'spruce', 'fir']); if (kind === 'fir') return pine(g, x, z, rnd(.9, 1.5));
  return plantTree(g, kind, x, z, rnd(.95, 1.35), 0, { name: { aspen: 'Aspen', ponderosa: 'Ponderosa pine', larch: 'Larch', spruce: 'Spruce' }[kind], points: 60, mass: 300, box: .3 });
}
// the forest that fills the mountain and the far shore: instanced, a few draw calls for a thousand trees
function forest(g, spots, far) {
  const tiers = [], trunk = new THREE.CylinderGeometry(.16, .26, 3, 5).translate(0, 1.5, 0);
  for (let k = 0; k < (far ? 3 : 4); k++) {
    const t = far ? new THREE.ConeGeometry(2 - k * .5, 2.6, 8, 1) : pineTier(2.1 - k * .45, 2.5, undefined, { needles: .2 }); // a thousand of these: a light dusting of needles
    if (far) { const n = t.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const y = t.attributes.position.getY(i), l = y < -1.2 ? .55 : .75 + y * .1; col[i * 3] = l * .95; col[i * 3 + 1] = l; col[i * 3 + 2] = l * .9; } t.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
    t.translate(0, 2.8 + k * 1.45, 0); tiers.push(t.index ? t.toNonIndexed() : t);
  }
  for (const t of tiers) for (const k of Object.keys(t.attributes)) if (!['position', 'normal', 'color'].includes(k)) t.deleteAttribute(k);
  const crown = mergeGeometries(tiers);
  const cm = new THREE.InstancedMesh(crown, toon('#fff', { vc: true, leafy: far ? false : 'pine' }), spots.length), tm = new THREE.InstancedMesh(trunk, toon('#5a3a22'), spots.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), cols = ['#2a4a2a', '#2f5230', '#244026', '#335a34', '#7a9a3a', '#2a4a2a'].map(c => new THREE.Color(c));
  spots.forEach(([x, z, s], i) => {
    Q.setFromAxisAngle(V(0, 1, 0), rnd(0, 6.3)); M.compose(Pv.set(x, g.heightAt(x, z) - .2, z), Q, S.set(s, s * rnd(.9, 1.2), s));
    cm.setMatrixAt(i, M); tm.setMatrixAt(i, M); cm.setColorAt(i, Math.random() < .12 ? cols[4] : pick(cols).clone().multiplyScalar(rnd(.85, 1.1)));
  });
  cm.castShadow = !far; cm.receiveShadow = true; cm.frustumCulled = false; tm.frustumCulled = false; tm.castShadow = !far;
  g.add(cm); g.add(tm); g.noBake.push(cm, tm);
}

// ---------- signs ----------
function boardTex(lines, { w = 512, h = 256, bg = '#5a3a22', fg = '#f4e4b8', title = 54, sub = 22, border = '#3a2412' } = {}) {
  return paint(w, h, (c) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 22) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, y, w, 2); }
    c.strokeStyle = border; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
    const [t, ...rest] = lines; words(c, t, w / 2, rest.length ? h * .3 : h / 2, title, fg, 'rgba(0,0,0,.35)');
    rest.forEach((s, i) => words(c, s, w / 2, h * .58 + i * sub * 1.35, sub, fg, null, 'Rubik, Arial', 800)); grime(c, w, h, 300, .12);
  });
}
function signpost(g, x, z, yaw, lines, o = {}) {
  const grp = new THREE.Group(); grp.position.set(x, o.y0 || 0, z); grp.rotation.y = yaw; const bw = o.bw || 2.4, bh = o.bh || 1.2, wood = toon('#6a4a2a');
  const t = boardTex(lines, o), face = toon('#fff', { map: t });
  grp.add(PO(new THREE.Mesh(new Box(bw, bh, .1), [wood, wood, wood, wood, face, face]), 0, (o.y || 1.4) + bh / 2, 0));
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.14, (o.y || 1.4) + bh, .14), wood), s * (bw / 2 - .15), ((o.y || 1.4) + bh) / 2, -.1));
  shadow(grp);
  return topple(g, grp, bw / 2, .9, .15, { name: o.name || 'Camp sign', points: 40, mat: 'wood', release: { mass: 30 } });
}

// ---------- buildings ----------
function gable(w, d, h, m) { // a pitched roof, ridge along local x, eaves overhanging
  const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(0, h); sh.lineTo(d / 2, 0); sh.lineTo(-d / 2, 0);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 1 }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
  const r = new THREE.Mesh(roofUV(geo), m); addOutline(r, .03); return r;
}
const LOG = {}; // shared log-wall materials per colour
function logMat(col) {
  return LOG[col] || (LOG[col] = (() => {
    const t = paint(256, 256, (c, w, h) => { for (let y = 0; y < h; y += 21) { const gr = c.createLinearGradient(0, y, 0, y + 21); gr.addColorStop(0, 'rgba(255,220,170,.18)'); gr.addColorStop(.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = col; c.fillRect(0, y, w, 21); c.fillStyle = gr; c.fillRect(0, y, w, 21); c.fillStyle = 'rgba(230,220,190,.5)'; c.fillRect(0, y + 19, w, 2); for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(60,30,10,.45)'; c.beginPath(); c.ellipse(rnd(0, w), y + 10, rnd(2, 5), 3, 0, 0, 7); c.fill(); } } grime(c, w, h, 300, .1); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.6, 1); return toon('#fff', { map: t });
  })());
}
function cabinFront(name, line, trim, w, h) {
  return paint(512, Math.round(512 * h / w), (c, W, H) => {
    c.clearRect(0, 0, W, H);
    // door in the middle, a window either side with gingham curtains, a towel or two drying on the rail
    c.fillStyle = trim; c.fillRect(W * .42 - 6, H * .3 - 6, W * .16 + 12, H * .7 + 6); c.fillStyle = '#4a2e1a'; c.fillRect(W * .42, H * .3, W * .16, H * .7);
    c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = H * .34; y < H; y += 18) c.fillRect(W * .42, y, W * .16, 3); c.fillStyle = '#d8b04a'; c.beginPath(); c.arc(W * .555, H * .66, 5, 0, 7); c.fill();
    for (const x of [W * .1, W * .7]) {
      c.fillStyle = trim; c.fillRect(x - 6, H * .3 - 6, W * .2 + 12, H * .32 + 12); const gr = c.createLinearGradient(0, H * .3, 0, H * .62); gr.addColorStop(0, '#ffe7a8'); gr.addColorStop(1, '#e8a860'); c.fillStyle = gr; c.fillRect(x, H * .3, W * .2, H * .32);
      c.fillStyle = 'rgba(200,40,40,.85)'; c.fillRect(x, H * .3, W * .06, H * .32); c.fillRect(x + W * .14, H * .3, W * .06, H * .32); c.fillStyle = 'rgba(255,255,255,.5)'; for (let k = 0; k < 6; k++) { c.fillRect(x, H * .3 + k * H * .055, W * .06, H * .02); c.fillRect(x + W * .14, H * .3 + k * H * .055, W * .06, H * .02); }
      c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x + W * .1 - 2, H * .3, 4, H * .32);
    }
    if (Math.random() < .7) { c.fillStyle = pick(['#ffd84a', '#ff7aa8', '#7fd6ff', '#9ae07a']); c.fillRect(W * .72, H * .66, W * .14, H * .12); } // a beach towel over the rail
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 16px "Permanent Marker", cursive'; c.textAlign = 'center'; c.fillText(line, W / 2, H * .94);
  });
}
function cabin(g, x, z, yaw, name, line, trim, { w = 9, d = 6.4, h = 3.2, roof = '#5f7d57', big = false } = {}) {
  const y0 = g.heightAt(x, z), grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = yaw; g.add(grp);
  const lm = logMat(big ? '#8a5530' : pick(['#7a4a2a', '#83542e', '#6a3e22'])), fr = cabinFront(name, line, trim, w, h);
  const walls = PO(new THREE.Mesh(new Box(w, h, d), lm), 0, h / 2 + .3, 0); addOutline(walls, .04); grp.add(walls);
  const front = PO(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshToonMaterial({ map: fr, transparent: true, alphaTest: .05 })), 0, h / 2 + .3, d / 2 + .02); grp.add(front);
  const stone = surf('stone', 1, 2.5, '#c4beb0'); grp.add(PO(new THREE.Mesh(new Box(w + .3, .5, d + .3), surf('stone', 6, .4, '#c4beb0')), 0, .1, 0)); // the foundation
  for (const s of [-1, 1]) for (const e of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.2, .2, h + .2, 8), lm), s * (w / 2 + .05), h / 2 + .35, e * (d / 2 + .05))); // log ends at the corners
  const rm = surf('shakes', 1, 1, roof), r = gable(w + 1.4, d + 2.6, h * .62, rm); r.position.y = h + .3; grp.add(r);
  const gableT = paint(256, 128, (c, W, H) => { c.fillStyle = '#6a4428'; c.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 14) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x, 0, 2, H); } });
  for (const s of [-1, 1]) { const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(0, h * .6); tri.lineTo(d / 2, 0); const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), toon('#fff', { map: gableT, side: THREE.DoubleSide })); gm.rotation.y = Math.PI / 2; gm.position.set(s * w / 2, h + .3, 0); grp.add(gm); }
  // porch: a low deck, posts, a rail, and the name on a carved board under the eave
  const deck = toon('#8a6a48'); grp.add(PO(new THREE.Mesh(new Box(w, .16, 2.2), surf('boards', 1, 1, '#b08a60')), 0, .38, d / 2 + 1.1));
  const posts = [-w / 2 + .2, -1.2, 1.2, w / 2 - .2].map(px => { const p = PO(new THREE.Mesh(new Cyl(.1, .12, h, 8), lm), px, h / 2 + .4, d / 2 + 2.05); grp.add(p); return p; });
  const rails = [-1, 1].map(s => { const r = PO(new THREE.Mesh(new Box(w / 2 - 1.6, .1, .1), deck), s * (w / 4 + .7), 1.25, d / 2 + 2.05); grp.add(r); return r; });
  const sign = paint(512, 128, (c, W, H) => { c.fillStyle = '#4a2e1a'; c.beginPath(); c.roundRect(4, 4, W - 8, H - 8, 30); c.fill(); c.strokeStyle = trim; c.lineWidth = 6; c.stroke(); words(c, name, W / 2, H / 2 + 4, name.length > 9 ? 58 : 70, '#f4e4b8', 'rgba(0,0,0,.5)', '"Permanent Marker", Bungee, cursive', 400); });
  grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(3.6, .9), toon('#fff', { map: sign })), 0, h + .5, d / 2 + 2.12));
  const chim = PO(new THREE.Mesh(new Box(.9, 2.4, .9), stone), w / 2 - 1.4, h + 1.4, -d / 4); addOutline(chim, .03); grp.add(chim); grp.updateMatrixWorld(true); g.smokers.push(grp.localToWorld(V(w / 2 - 1.4, h + 2.8, -d / 4)));
  shadow(grp);
  g.solid(null, [[w / 2 + .1, h / 2 + .3, d / 2 + .1, V(0, h / 2 + .3, 0)]], { pos: grp.position, quat: grp.quaternion });
  // the porch posts and rails aren't load-bearing in this game: a truck clipping the porch knocks them flying
  grp.updateMatrixWorld(true);
  posts.forEach((p, i) => { const at = p.getWorldPosition(V(0, 0, 0)), rail = i === 0 ? rails[0] : i === 3 ? rails[1] : null;
    P.snapOff(g, [p, rail], { x: at.x, z: at.z, r: .45, y: y0, name: 'Porch post', points: 15, mass: 6 }); });
  return grp;
}
// Goat's Nest: the waterfront cabin, two storeys of logs with a sleeping loft up under a steep roof, a goat weathervane,
// a deck looking over the swim beach, and paddles and life jackets hung all over the porch
function goatsNest(g) {
  const { x, z, yaw } = GOATS, grp = cabin(g, x, z, yaw, "GOAT'S NEST", 'WATERFRONT STAFF · KNOCK, THEN WAIT', '#e8e0cc', { w: 10, d: 7, h: 5.4, roof: '#a8463a', big: true });
  const loft = paint(256, 128, (c, W, H) => { c.fillStyle = '#ffe2a0'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(W / 2 - 3, 0, 6, H); c.fillRect(0, H / 2 - 3, W, 6); });
  grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.8, .9), new THREE.MeshBasicMaterial({ map: loft })), 0, 6.6, 3.55));
  const vane = new THREE.Group(); vane.position.set(0, 9.4, 0); const blk = toon('#1c1c1c');
  vane.add(PO(new THREE.Mesh(new Cyl(.04, .04, 1.4, 6), blk), 0, -.7, 0)); const goat = new THREE.Group(); vane.add(goat);
  goat.add(PO(new THREE.Mesh(new Box(.9, .4, .25), blk), 0, .2, 0), PO(new THREE.Mesh(new Box(.3, .35, .22), blk), .55, .45, 0));
  for (const s of [-1, 1]) goat.add(PO(new THREE.Mesh(new Cone(.05, .35, 5), blk), .6, .75, s * .07)); for (const lx of [-.35, .35]) goat.add(PO(new THREE.Mesh(new Box(.08, .35, .2), blk), lx, -.15, 0));
  goat.add(PO(new THREE.Mesh(new Box(.6, .03, .03), blk), 0, -.45, 0)); grp.add(vane); g.vane = goat; g.noBake.push(vane);
  // paddles leaning on the porch, life jackets on hooks
  const paddles = []; for (let k = 0; k < 5; k++) { const p = new THREE.Group(); paddles.push(p); p.position.set(-4.4 + k * .35, 0, 4.4); p.rotation.set(.25, 0, rnd(-.1, .1)); p.add(PO(new THREE.Mesh(new Cyl(.03, .03, 1.7, 6), toon('#c8a070')), 0, 1.25, 0), PO(new THREE.Mesh(new Box(.2, .55, .03), toon(pick(['#c8a070', '#c4161c', '#2a2a2a']))), 0, .4, 0)); grp.add(p); }
  for (let k = 0; k < 4; k++) grp.add(PO(new THREE.Mesh(new Box(.5, .6, .15), toon(pick(['#ff6a1a', '#ff8a1a', '#ffd21a']))), 2 + k * .6, 2, 3.65));
  shadow(grp);
  grp.updateMatrixWorld(true); const pa = grp.localToWorld(V(-3.7, 0, 4.4)); P.snapOff(g, paddles, { x: pa.x, z: pa.z, r: .9, y: grp.position.y, name: 'Paddles', points: 15, mass: 2 }); // clatter everywhere
}
function messHall(g) {
  // the big log hall: crash in through the chow line or the canteen, the bell outside, the menu on the board
  building(g, { x: MESS.x, z: MESS.z, w: 30, d: 14, floors: 0, gh: 5.2, wall: 'log', color: '#7a4a2a', trim: '#3a2412', roof: '#3e5a3a', parapet: false, cornice: false, rooftop: false, lit: .8, sideWindows: true,
    shops: [{ name: 'CHOW LINE', sub: 'SLOPPY JOES · BUG JUICE', col: '#f4e4b8', theme: 'messhall', band: '#3a2412' }, { name: 'CANTEEN', sub: 'CANDY · STAMPS · BUG SPRAY', col: '#ffd84a', theme: 'canteen', band: '#3a2412' }] });
  const y0 = g.heightAt(MESS.x, MESS.z), rm = surf('shakes', 1, 1, '#5f7d57'), r = gable(32, 17, 5.5, rm); r.position.set(MESS.x, y0 + 5.2, MESS.z); g.add(r);
  const gt = paint(512, 256, (c, W, H) => { c.fillStyle = '#6a4428'; c.fillRect(0, 0, W, H); for (let x = 0; x < W; x += 16) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x, 0, 3, H); } words(c, 'EST. 1915', W / 2, H * .62, 46, '#f4e4b8', 'rgba(0,0,0,.4)'); });
  for (const s of [-1, 1]) { const tri = new THREE.Shape(); tri.moveTo(-7, 0); tri.lineTo(0, 5.4); tri.lineTo(7, 0); const gm = new THREE.Mesh(new THREE.ShapeGeometry(tri), toon('#fff', { map: gt, side: THREE.DoubleSide })); gm.rotation.y = Math.PI / 2; gm.position.set(MESS.x + s * 15, y0 + 5.2, MESS.z); g.add(gm); }
  const ms = paint(1024, 200, (c, W, H) => { c.fillStyle = '#3a2412'; c.fillRect(0, 0, W, H); c.strokeStyle = '#c8a070'; c.lineWidth = 8; c.strokeRect(8, 8, W - 16, H - 16); words(c, 'MESS HALL', W / 2, H * .42, 84, '#f4e4b8', 'rgba(0,0,0,.4)'); words(c, 'CLEAN PLATE CLUB MEETS DAILY', W / 2, H * .8, 26, '#ffd84a', null, 'Rubik, Arial', 800); });
  g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(10, 2), toon('#fff', { map: ms })), MESS.x, y0 + 7.2, MESS.z + 7.6));
  // chimney at each end
  for (const s of [-1, 1]) { const ch = PO(new THREE.Mesh(new Box(1.6, 9, 1.6), surf('stone', 1.5, 7, '#c4beb0')), MESS.x + s * 14, y0 + 4.5, MESS.z - 3); addOutline(ch, .04); g.add(ch); g.smokers.push(V(MESS.x + s * 14, y0 + 9.2, MESS.z - 3)); }
}
// the camp bell on its frame by the mess hall door: ring it with your bumper
function campBell(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const wood = toon('#6a4a2a'), brass = new THREE.MeshStandardMaterial({ color: '#c8a040', metalness: .9, roughness: .3 });
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.22, 3.6, .22), wood), s * .9, 1.8, 0)); grp.add(PO(new THREE.Mesh(new Box(2.2, .25, .3), wood), 0, 3.6, 0));
  const bell = PO(new THREE.Mesh(new Cyl(.18, .42, .6, 16, 1, true), brass), 0, 3.1, 0); bell.material.side = THREE.DoubleSide; grp.add(bell, PO(new THREE.Mesh(new Ball(.2, 12, 8), brass), 0, 3.4, 0));
  shadow(grp);
  const b = topple(g, grp, 1, 1.8, .2, { name: 'Camp bell', points: 150, release: { mass: 80 }, onRelease() { sfx.ding(grp.position); g.say('DINNER BELL! Everybody to the mess hall.'); } });
  b.body.addEventListener('collide', e => { if (g.time - (b.dingT || -9) > 1) { b.dingT = g.time; sfx.ding(grp.position); g.waterFight?.start(e.body?.userData?.truck); } });
}

// ---------- the waterfront ----------
function dock(g) {
  const top = WY + .55, plank = paint(256, 256, (c, w, h) => { for (let x = 0; x < w; x += 32) { c.fillStyle = pick(['#a88a62', '#9a7c56', '#b0926a', '#94764e']); c.fillRect(x, 0, 30, h); c.fillStyle = '#4a3420'; c.fillRect(x + 30, 0, 2, h); } speckle(c, w, h, 1500, ['rgba(60,40,20,.3)', 'rgba(255,240,210,.12)'], 2); grime(c, w, h, 200, .12); });
  plank.wrapS = plank.wrapT = THREE.RepeatWrapping;
  const deckM = (rx, rz) => { const t = plank.clone(); t.repeat.set(rx, rz); t.needsUpdate = true; return toon('#fff', { map: t }); };
  const L = DOCK.z1 - DOCK.z0, cz = (DOCK.z0 + DOCK.z1) / 2, side = toon('#6a5038');
  const walk = PO(new THREE.Mesh(new Box(4, .3, L), [side, side, deckM(1, L / 4), side, side, side]), DOCK.x, top - .15, cz); addOutline(walk, .02); g.add(walk);
  const head = PO(new THREE.Mesh(new Box(14, .3, 6), [side, side, deckM(3.5, 1.5), side, side, side]), DOCK.x, top - .15, DOCK.z1 + 3); addOutline(head, .02); g.add(head);
  g.solid(null, [[2, .25, L / 2]], { pos: V(DOCK.x, top - .25, cz), quat: new THREE.Quaternion() });
  g.solid(null, [[7, .25, 3]], { pos: V(DOCK.x, top - .25, DOCK.z1 + 3), quat: new THREE.Quaternion() });
  const pileM = toon('#4a3a2a');
  for (let zz = DOCK.z0 + 4; zz <= DOCK.z1; zz += 4) for (const s of [-1, 1]) { const p = PO(new THREE.Mesh(new Cyl(.16, .16, 3.6, 8), pileM), DOCK.x + s * 2.05, top - 1.5, zz); g.add(p); }
  for (const px of [-6.8, -3, 3, 6.8]) for (const pz of [DOCK.z1 + .2, DOCK.z1 + 5.8]) g.add(PO(new THREE.Mesh(new Cyl(.18, .18, 4.2, 8), pileM), DOCK.x + px, top - 1.4, pz));
  for (const [px, pz] of [[2, DOCK.z1 - 6], [2, DOCK.z1 - 14], [6.8, DOCK.z1 + 2]]) { g.add(PO(new THREE.Mesh(new Cyl(.12, .14, .4, 8), toon('#2a2a2a')), DOCK.x + px, top + .2, pz)); } // cleats
  // tyre bumpers along the side the pontoon ties up to
  for (const zz of [DOCK.z1 - 12, DOCK.z1 - 6]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.35, .13, 8, 16), toon('#1c1c1c')); t.position.set(DOCK.x + 2.15, top - .3, zz); t.rotation.y = Math.PI / 2; g.add(t); }
  // the boat rules, on a post at the end
  signpost(g, DOCK.x - 6, DOCK.z1 + 5.4, Math.PI, ['DOCK RULES', 'WALK · LIFE JACKETS ON', 'NO CANNONBALLS OFF THE PONTOON', 'NO FOOD TRUCKS ON THE DOCK'], { bw: 2.6, bh: 1.6, y0: top, y: 1.1, sub: 17, title: 44, name: 'Dock rules sign' });
}
// the camp pontoon, tied up alongside: blue bimini top, a ring of benches, an outboard. Blasts nearby swamp it.
function pontoon(g) {
  const grp = new THREE.Group(); grp.position.set(DOCK.x + 4.4, WY, DOCK.z1 - 9); const alu = chrome(), deck = toon('#d8d0b8'), rail = toon('#c8ccd0');
  for (const s of [-1, 1]) { const tube = PO(new THREE.Mesh(new Cyl(.45, .45, 8, 16).rotateX(Math.PI / 2), alu), s * 1.05, .05, 0); grp.add(tube); grp.add(PO(new THREE.Mesh(new Ball(.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), alu), s * 1.05, .05, 4)); }
  const hull = PO(new THREE.Mesh(new Box(2.9, .2, 8.4), deck), 0, .6, 0); addOutline(hull, .02); grp.add(hull);
  const fenceT = paint(256, 64, (c, w, h) => { c.fillStyle = '#e8ecef'; c.fillRect(0, 0, w, h); c.fillStyle = '#1c4a8a'; c.fillRect(0, h * .55, w, h * .2); words(c, 'REEL ESTATE', w / 2, h * .3, 22, '#1c4a8a'); });
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.06, .7, 7.2), [rail, rail, rail, rail, toon('#fff', { map: fenceT }), toon('#fff', { map: fenceT })]), s * 1.4, 1.05, -.2));
  grp.add(PO(new THREE.Mesh(new Box(2.8, .7, .06), rail), 0, 1.05, -3.8));
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.6, .45, 5), toon('#1c4a8a')), s * .95, .92, -.6)); // benches
  const bim = PO(new THREE.Mesh(new Box(2.9, .08, 3.4), toon('#2a6ab0')), 0, 2.6, .4); addOutline(bim, .02); grp.add(bim);
  for (const [px, pz] of [[-1.35, -1.2], [1.35, -1.2], [-1.35, 2], [1.35, 2]]) grp.add(PO(new THREE.Mesh(new Cyl(.03, .03, 1.9, 6), alu), px, 1.65, pz));
  grp.add(PO(new THREE.Mesh(new Box(.6, .9, .5), toon('#1c1c1c')), 0, 1.1, -4.4), PO(new THREE.Mesh(new Box(.2, .9, .2), toon('#2a2a2a')), 0, .35, -4.5)); // outboard
  grp.add(PO(new THREE.Mesh(new Box(.6, .8, .6), toon('#e8e0cc')), .8, 1.1, 2.6), PO(new THREE.Mesh(new Cyl(.2, .2, .05, 12).rotateX(-.6), toon('#1c1c1c')), .8, 1.6, 2.4)); // helm
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.32, .1, 8, 16), toon('#ff5a1a')); ring.position.set(-1.45, 1.1, 1); ring.rotation.y = Math.PI / 2; grp.add(ring);
  shadow(grp);
  const body = g.solid(null, [[1.5, .6, 4.2, V(0, .4, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body });
  g.add(grp); g.noBake.push(grp);
  const b = new Breakable(g, { obj: grp, body, hp: 1e9, name: 'Pontoon boat', points: 0, size: 2, centerOff: V(0, 1, 0), mat: 'metal' });
  g.pontoon = { grp, body, b, sink: 0, roll: 0, rollV: 0, y0: WY };
  body.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 2) { g.pontoon.rollV += (Math.random() < .5 ? -1 : 1) * Math.min(.6, v * .05); sfx.metalHit(Math.min(1, v * .08), grp.position, { against: 'metal', key: 'pontoon' }); } });
}
// aluminium canoes, upside down on the beach: light, they skate off a bumper and dent like a soda can
function canoe(g, x, z, yaw, { kayak = false, col } = {}) {
  const len = kayak ? 3.6 : 4.8, wid = kayak ? .7 : .95, grp = new THREE.Group(); grp.rotation.y = yaw;
  const m = kayak ? toon(col || pick(['#ff5a1a', '#ffd21a', '#2fb0d0', '#d8336c', '#5ac83a'])) : new THREE.MeshStandardMaterial({ color: col || '#c8ccd0', metalness: .7, roughness: .35 });
  const hullG = new Ball(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hullG.scale(wid / 2, kayak ? .32 : .42, len / 2);
  const hull = deformable(new THREE.Mesh(hullG, m)); hull.rotation.x = Math.PI; hull.position.y = .02; grp.add(hull); // upside down: keel to the sky
  if (!kayak) { const stripe = new THREE.Mesh(new THREE.TorusGeometry(1, .03, 4, 30), toon('#2a4a7a')); stripe.scale.set(wid / 2, len / 2, 1); stripe.rotation.x = Math.PI / 2; stripe.position.y = .05; grp.add(stripe); }
  else { const ck = new THREE.Mesh(new THREE.TorusGeometry(.26, .04, 6, 16), toon('#1c1c1c')); ck.rotation.x = Math.PI / 2; ck.position.set(0, .01, -.2); grp.add(ck); }
  shadow(grp);
  const b = new CANNON.Body({ mass: kayak ? 20 : 35, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(wid / 2, .22, len / 2)), new CANNON.Vec3(0, .2, 0));
  b.position.set(x, 0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, deform: kayak ? [] : [hull], hp: 1e9, name: kayak ? 'Kayak' : 'Canoe', points: kayak ? 20 : 30, size: 1, mat: kayak ? 'plastic' : 'metal', centerOff: V(0, .2, 0) });
}
function boatRack(g, x, z, yaw) { // a wooden rack with two kayaks up top: knock it and it all comes down
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const wood = toon('#7a5a3a');
  for (const s of [-1, 1]) { grp.add(PO(new THREE.Mesh(new Box(.14, 2, .14), wood), -.9, 1, s * 1.4), PO(new THREE.Mesh(new Box(.14, 2, .14), wood), .9, 1, s * 1.4), PO(new THREE.Mesh(new Box(2, .12, .14), wood), 0, 1.1, s * 1.4), PO(new THREE.Mesh(new Box(2, .12, .14), wood), 0, 1.95, s * 1.4)); }
  for (const [y, c] of [[1.25, '#ffd21a'], [2.1, '#2fb0d0']]) for (const px of [-.45, .45]) { const hg = new Ball(1, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); hg.scale(.33, .28, 1.8); const k = new THREE.Mesh(hg, toon(px < 0 ? c : '#ff5a1a')); k.rotation.x = Math.PI; k.position.set(px, y + .25, 0); grp.add(k); }
  shadow(grp);
  return topple(g, grp, 1, 1, 1.5, { name: 'Kayak rack', points: 80, mat: 'wood', release: { mass: 120 }, onRelease() { sfx.impact('plastic', 1, grp.position); } });
}
function lifeguardChair(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const wood = toon('#f4f0e6');
  for (const [px, pz] of [[-.7, -.5], [.7, -.5], [-.7, .7], [.7, .7]]) { const l = PO(new THREE.Mesh(new Box(.14, 3.2, .14), wood), px * .8, 1.6, pz * .8); l.rotation.set(pz * -.1, 0, px * .1); grp.add(l); }
  grp.add(PO(new THREE.Mesh(new Box(1.2, .12, 1), wood), 0, 3, 0), PO(new THREE.Mesh(new Box(1.2, 1, .1), wood), 0, 3.5, -.5));
  for (let k = 0; k < 4; k++) grp.add(PO(new THREE.Mesh(new Box(1, .06, .14), wood), 0, .6 + k * .6, .6 + k * .02));
  const sh = PO(new THREE.Mesh(new Cone(1.3, .5, 10, 1, true), toon('#d8336c', { side: THREE.DoubleSide })), 0, 4.6, 0); grp.add(sh, PO(new THREE.Mesh(new Cyl(.03, .03, 1.5, 6), wood), 0, 3.9, 0));
  const tube = PO(new THREE.Mesh(new Box(.25, .9, .12), toon('#e8251a')), .65, 2.4, .2); grp.add(tube);
  const brd = paint(256, 96, (c, w, h) => { c.fillStyle = '#e8251a'; c.fillRect(0, 0, w, h); words(c, 'LIFEGUARD', w / 2, h * .4, 34, '#fff'); words(c, 'ON DUTY (ON BREAK)', w / 2, h * .78, 16, '#fff', null, 'Rubik, Arial', 800); });
  grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.2, .45), toon('#fff', { map: brd, side: THREE.DoubleSide })), 0, 3.5, -.44));
  shadow(grp);
  return topple(g, grp, .7, 1.6, .6, { name: 'Lifeguard chair', points: 120, mat: 'wood', release: { mass: 70 }, onRelease() { g.say('Lifeguard is OFF duty now.'); } });
}
// the swim area: three lines of floats roped out from the beach, a raft to swim to, and a buddy board
function swimArea(g) {
  const ropeM = toon('#f4f0e6'), floats = [toon('#e8251a'), toon('#f4f0e6')], fg = new Ball(.16, 10, 8);
  const line = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / .7);
    const r = new THREE.Mesh(new Cyl(.025, .025, L, 4).rotateX(Math.PI / 2), ropeM); r.position.set((x0 + x1) / 2, WY + .05, (z0 + z1) / 2); r.rotation.y = Math.atan2(x1 - x0, z1 - z0); g.add(r);
    for (let k = 0; k <= n; k++) { const f = new THREE.Mesh(fg, floats[k % 2]); f.scale.set(1, .7, 1.6); f.position.set(lerp(x0, x1, k / n), WY + .04, lerp(z0, z1, k / n)); f.rotation.y = r.rotation.y; g.add(f); g.floats.push(f); }
  };
  line(SWIM.x0, shoreZ(SWIM.x0) + 1, SWIM.x0, SWIM.z1); line(SWIM.x1, shoreZ(SWIM.x1) + 1, SWIM.x1, SWIM.z1); line(SWIM.x0, SWIM.z1, SWIM.x1, SWIM.z1);
  line(SWIM.x0 + 9, shoreZ(SWIM.x0 + 9) + 9, SWIM.x0 + 9, SWIM.z1); // the shallow end (blue tags) and the deep end (red tags)
  // the raft: a floating deck on blue drums, with a ladder
  const raft = new THREE.Group(); raft.position.set(48, WY, 45); const dm = toon('#b8a07a');
  const top = PO(new THREE.Mesh(new Box(4, .2, 4), dm), 0, .45, 0); addOutline(top, .02); raft.add(top);
  for (const [px, pz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) raft.add(PO(new THREE.Mesh(new Cyl(.4, .4, .7, 12), toon('#2a6ab0')), px, .05, pz));
  for (const s of [-1, 1]) raft.add(PO(new THREE.Mesh(new Cyl(.03, .03, 1.2, 6), chrome()), s * .3, .6, -2.05));
  g.add(shadow(raft)); g.noBake.push(raft); g.raft = raft; g.solid(null, [[2, .25, 2]], { pos: V(48, WY + .3, 45), quat: new THREE.Quaternion() });
}
// lily pads: a few hundred in the cove, instanced. They ride the ripples and a truck wading through shoves them aside.
function lilyPads(g) {
  const sh = new THREE.Shape(); for (let k = 0; k <= 20; k++) { const a = .25 + k / 20 * (Math.PI * 2 - .5), r = 1; k ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(0, 0), k === 0 && sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); } sh.lineTo(0, 0);
  const geo = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), list = [];
  for (let i = 0; i < 2000 && list.length < 340; i++) {
    const x = rnd(COVE.x - 24, COVE.x + 22), z = rnd(4, 44), d = z - shoreZ(x);
    if (d < 1.2 || heightFn(x, z) > WY - .2 || Math.exp(-(((x - COVE.x) / 21) ** 2)) < .35) continue;
    const clump = Math.sin(x * .3) * Math.sin(z * .25) + Math.sin(x * .11 + z * .17); if (clump < -.4 && Math.random() < .8) continue;
    list.push({ hx: x, hz: z, x, z, vx: 0, vz: 0, s: rnd(.35, .8), yaw: rnd(0, 6.3), sp: rnd(-.1, .1), flower: Math.random() < .14 });
  }
  const im = new THREE.InstancedMesh(geo, toon('#fff', { side: THREE.DoubleSide }), list.length); const cols = ['#3f7a2a', '#4a8a30', '#5a9a3a', '#2f6a24', '#6aa040'].map(c => new THREE.Color(c));
  list.forEach((p, i) => im.setColorAt(i, pick(cols)));
  const fl = list.filter(p => p.flower), fgeo = mergeGeometries([0, 1, 2, 3, 4, 5].map(k => new THREE.ConeGeometry(.09, .22, 4, 1, true).translate(0, .11, .06).rotateX(.6).rotateY(k / 6 * Math.PI * 2)).map(x => x.toNonIndexed()));
  const fm = new THREE.InstancedMesh(fgeo, toon('#fff'), fl.length); fl.forEach((p, i) => fm.setColorAt(i, new THREE.Color(Math.random() < .6 ? '#f8f4f8' : '#f4a8c8')));
  im.receiveShadow = true; im.frustumCulled = fm.frustumCulled = false; g.add(im); g.add(fm); g.noBake.push(im, fm);
  // cattails and reeds along the cove's edge
  const reed = mergeGeometries([new THREE.CylinderGeometry(.015, .02, 1.6, 4).translate(0, .8, 0), new THREE.CylinderGeometry(.05, .05, .3, 6).translate(0, 1.5, 0)].map(x => x.toNonIndexed()));
  const reeds = []; for (let i = 0; i < 1500 && reeds.length < 420; i++) { const x = rnd(COVE.x - 30, COVE.x + 30), z = rnd(0, 40), d = z - shoreZ(x); if (d < -1 || d > 3.5) continue; reeds.push([x, z]); }
  const rm = new THREE.InstancedMesh(reed, toon('#6a7a3a'), reeds.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  reeds.forEach(([x, z], i) => { M.compose(V(x, Math.max(WY - .3, g.heightAt(x, z)) - .1, z), Q.setFromEuler(E.set(rnd(-.15, .15), rnd(0, 6), rnd(-.15, .15))), V(1, rnd(.7, 1.3), 1)); rm.setMatrixAt(i, M); rm.setColorAt(i, new THREE.Color(pick(['#6a7a3a', '#7a8a40', '#5a6a30']))); });
  rm.frustumCulled = false; g.add(rm); g.noBake.push(rm);
  g.lily = { list, im, fm, fl, active: 3, M: new THREE.Matrix4(), Q: new THREE.Quaternion(), S: new THREE.Vector3() };
}
function updateLily(g, dt) {
  const L = g.lily; if (!L) return; let near = false;
  for (const t of g.trucks) { const p = t.body.position; if (p.x > COVE.x - 30 && p.x < COVE.x + 28 && p.z < 48 && p.y < WY + 2.5) { near = true; break; } }
  if (near) L.active = 3; L.active -= dt; const tick = Math.floor(g.time * 8) !== Math.floor((g.time - dt) * 8); // ripples: a slow sway, refreshed a few times a second
  if (L.active <= 0 && !tick) return;
  const ts = g.trucks.filter(t => !t.dead && t.body.position.y < WY + 2.5);
  let fi = 0;
  L.list.forEach((p, i) => {
    for (const t of ts) {
      const b = t.body.position, dx = p.x - b.x, dz = p.z - b.z, d2 = dx * dx + dz * dz; if (d2 > 9) continue;
      const d = Math.sqrt(d2) || .01, sp = Math.hypot(t.body.velocity.x, t.body.velocity.z), k = (3 - d) * (2 + sp * .6) * dt * 3; p.vx += dx / d * k + t.body.velocity.x * dt * .6; p.vz += dz / d * k + t.body.velocity.z * dt * .6; p.sp += (Math.random() - .5) * sp * dt;
    }
    p.vx += (p.hx - p.x) * .25 * dt; p.vz += (p.hz - p.z) * .25 * dt; const damp = Math.exp(-dt * 1.6); p.vx *= damp; p.vz *= damp; p.sp *= Math.exp(-dt);
    p.x += p.vx * dt; p.z += p.vz * dt; p.yaw += p.sp * dt;
    const bob = Math.sin(g.time * 1.3 + p.hx * .7 + p.hz * .5) * .015;
    L.M.compose(L.S.set(p.x, WY + .02 + bob, p.z), L.Q.setFromAxisAngle(V(0, 1, 0), p.yaw), V(p.s, 1, p.s)); L.im.setMatrixAt(i, L.M);
    if (p.flower) { L.M.compose(L.S.set(p.x + Math.cos(p.yaw) * p.s * .3, WY + .04 + bob, p.z - Math.sin(p.yaw) * p.s * .3), L.Q, V(1.2, 1.2, 1.2)); L.fm.setMatrixAt(fi++, L.M); }
  });
  L.im.instanceMatrix.needsUpdate = true; L.fm.instanceMatrix.needsUpdate = true;
}

// ---------- fire pits ----------
function firePit(g, x, z, { benches = 6, r = 4.2, faceYaw = null, name } = {}) {
  const y = g.heightAt(x, z), ring = new THREE.Group(); ring.position.set(x, y, z); const stone = ['#8a867c', '#6e6a62', '#9a948a'].map(c => toon(c));
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, s = new THREE.Mesh(new THREE.DodecahedronGeometry(.32, 0), pick(stone)); s.position.set(Math.cos(a) * 1.15, .15, Math.sin(a) * 1.15); s.rotation.set(rnd(0, 3), rnd(0, 3), 0); s.scale.set(1, .7, 1); ring.add(s); }
  const logs = []; for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new Cyl(.1, .12, 1.3, 6).rotateZ(Math.PI / 2), toon('#3a2a1a')); l.rotation.y = k / 4 * Math.PI + rnd(-.2, .2); l.rotation.z = .5; l.position.y = .35; ring.add(l); logs.push(l); }
  const coals = new THREE.Mesh(new THREE.CircleGeometry(.85, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff6a1a' })); coals.position.y = .06; ring.add(coals);
  g.add(shadow(ring));
  g.fires_ = g.fires_ || []; g.fires_.push({ pos: V(x, y + .5, z), coals });
  // drive through the fire pit: the charred teepee goes everywhere in a shower of sparks
  P.snapOff(g, logs, { x, z, r: 1, y, name: 'Fire pit', points: 30, mass: 5, onSnap(t, sp, dir) {
    const at = V(x, y + .4, z); for (let i = 0; i < 40; i++) g.fx.emit('ember', at.clone(), { vel: V(dir.x * 3 + rnd(-3, 3), rnd(2, 7), dir.z * 3 + rnd(-3, 3)), size: .12, grow: .03, life: rnd(.8, 1.8) });
    for (let i = 0; i < 8; i++) g.fx.emit('smoke', at.clone(), { vel: V(rnd(-1, 1), rnd(1, 2), rnd(-1, 1)), size: .6, grow: 2.5, life: 2.5, shade: .3 }); sfx.crackle?.(at, 1);
  } });
  // log benches round it (or in rows facing one way, at the sundown circle); they're loose logs, so they roll and burn
  onGround(g, () => {
    if (faceYaw == null) for (let k = 0; k < benches; k++) { const a = k / benches * Math.PI * 2 + .3; logBench(g, x + Math.cos(a) * r, z + Math.sin(a) * r, -a); }
    else for (let row = 0; row < 3; row++) for (const s of [-1, 1]) { const off = r + row * 2.2, dx = Math.sin(faceYaw), dz = Math.cos(faceYaw); logBench(g, x - dx * off + dz * s * 2.2, z - dz * off - dx * s * 2.2, faceYaw + Math.PI / 2); }
  });
  if (name) onGround(g, () => signpost(g, x + r + 2, z + 1.5, -Math.PI / 2 + .4, name, { bw: 2.2, bh: 1, title: 46, sub: 20 }));
}
function logBench(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.rotation.y = yaw; const bark = toon(pick(['#5a3a22', '#6a4428', '#4a3020'])), endT = paint(64, 64, (c, w, h) => { c.fillStyle = '#c8a070'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,80,40,.6)'; for (let r = 3; r < 32; r += 4) { c.beginPath(); c.arc(32, 32, r, 0, 7); c.stroke(); } });
  const em = toon('#fff', { map: endT }), lg = new THREE.Mesh(new Cyl(.32, .32, 3, 12).rotateZ(Math.PI / 2), [bark, em, em]); lg.position.y = .32; addOutline(lg, .02); grp.add(lg); shadow(grp);
  const b = new CANNON.Body({ mass: 70, material: g.mats.prop, angularDamping: .2 }); b.addShape(new CANNON.Cylinder(.32, .32, 3, 10), new CANNON.Vec3(0, .32, 0), new CANNON.Quaternion().setFromEuler(0, 0, Math.PI / 2));
  b.position.set(x, 0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Log bench', points: 10, size: 1.2, burnTime: 30, centerOff: V(0, .3, 0) });
}
function woodpile(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const bark = toon('#5a3a22'), cut = toon('#c8a070');
  for (let row = 0; row < 3; row++) for (let k = 0; k < 6 - row; k++) { const l = new THREE.Mesh(new Cyl(.16, .16, 1, 7).rotateX(Math.PI / 2), row % 2 ? bark : toon('#6a4428')); l.position.set(-1.3 + k * .34 + row * .17, .16 + row * .3, 0); grp.add(l); }
  const stump = PO(new THREE.Mesh(new Cyl(.35, .4, .5, 10), bark), 1.7, .25, .4); grp.add(PO(new THREE.Mesh(new THREE.CircleGeometry(.35, 10).rotateX(-Math.PI / 2), cut), 1.7, .51, .4)); grp.add(stump);
  const axe = new THREE.Group(); axe.position.set(1.7, .5, .4); axe.rotation.z = -.4; axe.add(PO(new THREE.Mesh(new Cyl(.03, .03, .8, 6), toon('#a87a4a')), 0, .4, 0), PO(new THREE.Mesh(new Box(.25, .12, .03), chrome()), .1, .02, 0)); grp.add(axe);
  shadow(grp);
  const b = new CANNON.Body({ mass: 120, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.1, .45, .5)), new CANNON.Vec3(-.4, .45, 0)); b.position.set(x, 0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 40, name: 'Firewood pile', points: 25, size: 1, mat: 'wood', burnTime: 40, onBreak() { for (let i = 0; i < 6; i++) g.fx.emit('dust', grp.position.clone().add(V(0, .5, 0)), { vel: V(rnd(-3, 3), rnd(2, 5), rnd(-3, 3)), size: .4, grow: 1, life: 1, tint: '#a87a4a' }); } });
}

// ---------- the rest of camp ----------
function flagpole(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const pole = PO(new THREE.Mesh(new Cyl(.06, .1, 11, 10), chrome()), 0, 5.5, 0), ball = PO(new THREE.Mesh(new Ball(.15, 10, 8), toon('#d8b04a')), 0, 11.1, 0);
  const flag = paint(256, 160, (c, w, h) => { c.fillStyle = '#1e4a32'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4e4b8'; c.fillRect(0, h * .78, w, h * .1);
    c.fillStyle = '#f4e4b8'; c.beginPath(); c.ellipse(w * .45, h * .42, 60, 22, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(w * .66, h * .42); c.lineTo(w * .8, h * .26); c.lineTo(w * .8, h * .58); c.fill(); // a fish, the size it was when it got away
    c.fillStyle = '#1e4a32'; c.beginPath(); c.arc(w * .32, h * .38, 5, 0, 7); c.fill(); words(c, 'TALL TALE', w / 2, h * .1 + 10, 22, '#f4e4b8'); });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5, 8, 1), new THREE.MeshToonMaterial({ map: flag, side: THREE.DoubleSide })); fm.position.set(1.25, 10, 0); fm.userData.noBake = true; g.flag = fm;
  const base = PO(new THREE.Mesh(new Cyl(.8, .9, .4, 16), toon('#8a867c')), 0, .2, 0); grp.add(pole, ball, fm, base);
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; grp.add(PO(new THREE.Mesh(new THREE.DodecahedronGeometry(.18, 0), toon('#9a948a')), Math.cos(a) * 1.3, .1, Math.sin(a) * 1.3)); }
  shadow(grp);
  return topple(g, grp, .15, 5.5, .15, { name: 'Flagpole', points: 120, release: { mass: 80 }, keep: [fm] });
}
function tetherball(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const pole = PO(new THREE.Mesh(new Cyl(.05, .05, 3.2, 8), toon('#c8ccd0')), 0, 1.6, 0);
  const ball = PO(new THREE.Mesh(new Ball(.2, 12, 10), toon('#ffd21a')), .5, 1.6, 0), rope = PO(new THREE.Mesh(new Cyl(.01, .01, 1.6, 4), toon('#f4f0e6')), .25, 2.4, 0); rope.rotation.z = .32;
  grp.add(pole, ball, rope, PO(new THREE.Mesh(new Cyl(.35, .4, .25, 12), toon('#8a867c')), 0, .12, 0)); shadow(grp);
  return topple(g, grp, .1, 1.6, .1, { name: 'Tetherball pole', points: 40, release: { mass: 25 } });
}
function hoop(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const post = toon('#2a5a8a');
  grp.add(PO(new THREE.Mesh(new Cyl(.1, .12, 3.4, 10), post), 0, 1.7, 0), PO(new THREE.Mesh(new Box(.1, .1, 1.1), post), 0, 3.2, .55));
  const bb = paint(256, 160, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c4161c'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.strokeRect(w * .35, h * .45, w * .3, h * .4); });
  grp.add(PO(new THREE.Mesh(new Box(1.8, 1.1, .06), [toon('#ddd'), toon('#ddd'), toon('#ddd'), toon('#ddd'), toon('#fff', { map: bb }), toon('#ddd')]), 0, 3.4, 1.1));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.23, .02, 6, 16), toon('#ff5a1a')); rim.rotation.x = Math.PI / 2; rim.position.set(0, 3.05, 1.4); grp.add(rim);
  const net = new THREE.Mesh(new Cyl(.23, .15, .4, 10, 1, true), new THREE.MeshBasicMaterial({ color: '#fff', wireframe: true, transparent: true, opacity: .7 })); net.position.set(0, 2.85, 1.4); grp.add(net);
  shadow(grp);
  return topple(g, grp, .15, 1.7, .15, { name: 'Basketball hoop', points: 100, release: { mass: 90 } });
}
function archeryTarget(g, x, z) {
  const t = paint(128, 128, (c, w, h) => { for (const [r, col] of [[60, '#f4f4f0'], [48, '#1c1c1c'], [37, '#2a7ad0'], [26, '#e8251a'], [14, '#ffd21a']]) { c.fillStyle = col; c.beginPath(); c.arc(64, 64, r, 0, 7); c.fill(); } });
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const hay = toon('#d8b25a');
  grp.add(PO(new THREE.Mesh(new Box(1.4, 1.4, .8), [hay, hay, hay, hay, hay, hay]), 0, 1.1, 0), PO(new THREE.Mesh(new THREE.CircleGeometry(.62, 24), toon('#fff', { map: t })), 0, 1.15, .41));
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.1, 1.6, .1), toon('#6a4a2a')), s * .5, .8, -.5));
  for (let k = 0; k < 3; k++) { const ar = PO(new THREE.Mesh(new Cyl(.012, .012, .8, 4).rotateX(Math.PI / 2), toon('#c8a070')), rnd(-.3, .3), 1.15 + rnd(-.3, .3), .7); grp.add(ar); }
  shadow(grp);
  const b = new CANNON.Body({ mass: 50, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.7, .9, .45)), new CANNON.Vec3(0, .9, 0)); b.position.set(x, 0, z); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 25, name: 'Archery bale', points: 40, size: .9, burn: true, burnTime: 15, centerOff: V(0, 1, 0), mat: 'hay',
    onBreak() { for (let i = 0; i < 24; i++) g.fx.emit('dust', grp.position.clone().add(V(0, 1, 0)), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .5, grow: 1.5, life: 1.4, tint: '#e0c070' }); } });
}
function latrine(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const lm = logMat('#7a4a2a');
  const door = paint(128, 256, (c, w, h) => { c.fillStyle = '#6a4428'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x, 0, 2, h); } c.fillStyle = '#ffe28a'; c.beginPath(); c.moveTo(64, 30); for (let k = 1; k <= 10; k++) { const a = -Math.PI / 2 + k / 10 * Math.PI * 2, r = k % 2 ? 9 : 22; c.lineTo(64 + Math.cos(a) * 22 * (r / 22), 52 + Math.sin(a) * r); } c.fill(); c.fillStyle = '#f4e4b8'; c.font = '900 18px "Permanent Marker", cursive'; c.textAlign = 'center'; c.fillText('THE', 64, 120); c.fillText('THRONE', 64, 142); c.fillText('ROOM', 64, 164); });
  grp.add(PO(new THREE.Mesh(new Box(1.5, 2.4, 1.5), [lm, lm, lm, lm, toon('#fff', { map: door }), lm]), 0, 1.2, 0), PO(new THREE.Mesh(new Box(1.9, .12, 1.9), toon('#3e5a3a')), 0, 2.5, 0).rotateX(.15));
  shadow(grp);
  const b = new CANNON.Body({ mass: 140, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.75, 1.2, .75)), new CANNON.Vec3(0, 1.2, 0)); b.position.set(x, 0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  const br = new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Outhouse', points: 200, size: 1, mat: 'wood', centerOff: V(0, 1.1, 0), onRelease() {} });
  br.onHit = sev => { if (sev > .3 && g.trucks.some(t => t.center().distanceTo(br.center()) < 5)) br.score(); }; // it never breaks, so a good knock from a truck is what pays
  return br;
}
// the archway over the path up from the dock, where the boat drops campers off: logs, antlers, the camp's name
function arch(g) {
  const z = shoreZ(0) - 3.5, y = g.heightAt(0, z), lm = toon('#6a4428');
  for (const s of [-1, 1]) { const p = PO(new THREE.Mesh(new Cyl(.35, .42, 6.4, 12), lm), s * 5, y + 3.2, z); addOutline(p, .03); g.add(p); g.solid(null, [[.35, 3.2, .35]], { pos: V(s * 5, y + 3.2, z), quat: new THREE.Quaternion() }); }
  const beam = PO(new THREE.Mesh(new Cyl(.3, .3, 11.6, 12).rotateZ(Math.PI / 2), lm), 0, y + 6.1, z); addOutline(beam, .03); g.add(beam);
  const sg = paint(1024, 256, (c, w, h) => { c.fillStyle = '#4a2e1a'; c.beginPath(); c.roundRect(6, 6, w - 12, h - 12, 60); c.fill(); c.strokeStyle = '#c8a070'; c.lineWidth = 10; c.stroke(); words(c, 'TALL TALE LODGE', w / 2, h * .42, 92, '#f4e4b8', 'rgba(0,0,0,.5)'); words(c, 'SALMON LAKE · MONT. · EST. 1915 · EVERY FISH WAS THIS BIG', w / 2, h * .78, 30, '#ffd84a', null, 'Rubik, Arial', 800); });
  const sm = toon('#fff', { map: sg, side: THREE.DoubleSide }), sign = PO(new THREE.Mesh(new THREE.PlaneGeometry(8, 2), sm), 0, y + 4.8, z + .05); g.add(sign);
  for (const s of [-1, 1]) g.add(PO(new THREE.Mesh(new Cyl(.03, .03, 1.2, 4), toon('#2a2a2a')), s * 3.6, y + 5.6, z));
  const antler = toon('#e8dcc0'); for (const s of [-1, 1]) { const a = new THREE.Group(); a.position.set(s * .5, y + 6.5, z); a.rotation.z = -s * .5; a.add(PO(new THREE.Mesh(new Cyl(.06, .08, 1.6, 6), antler), 0, .8, 0)); for (let k = 0; k < 3; k++) { const t = PO(new THREE.Mesh(new Cyl(.03, .05, .6, 5), antler), 0, .5 + k * .4, 0); t.rotation.z = s * .9; t.position.x = s * .2; a.add(t); } g.add(a); }
}
// the Big One on the summit: a giant white-painted trout on a post, the fish every camp story ends with, big enough
// to read from the beach and white so it catches the evening sun
function summitFish(g) {
  const { x, z } = SUMMIT, y = g.heightAt(x, z), white = toon('#fffaf0', { emissive: '#6a6458' }), grp = new THREE.Group(); grp.position.set(x, y - 1, z); grp.rotation.y = .3;
  const body = PO(new THREE.Mesh(new Ball(1, 20, 14), white), 0, 19, 0); body.scale.set(7.5, 3, 1.3);
  const tail = PO(new THREE.Mesh(new Cone(3.2, 4.2, 4).rotateZ(-Math.PI / 2), white), 8.6, 19.4, 0); tail.scale.z = .35; tail.rotation.z = .12;
  const fin = PO(new THREE.Mesh(new Cone(1.6, 2.6, 4), white), -.8, 22.4, 0); fin.scale.z = .3; fin.rotation.z = .35;
  const eye = PO(new THREE.Mesh(new Ball(.42, 10, 8), toon('#1c1c1c')), -5.3, 19.7, 0); eye.scale.z = 3.4;
  const mouth = PO(new THREE.Mesh(new Box(1.6, .22, 2), toon('#3a2a22')), -6.9, 18.5, 0); mouth.rotation.z = -.2;
  grp.add(PO(new THREE.Mesh(new Box(1.6, 18, 1.6), toon('#8a6a48')), 0, 9, 0), body, tail, fin, eye, mouth);
  // a cairn at its foot: every camper who makes it up adds a stone
  for (let k = 0; k < 14; k++) { const a = k * 2.4, r = 2.2 - k * .12; grp.add(PO(new THREE.Mesh(new THREE.DodecahedronGeometry(.7 - k * .03, 0), toon('#9a948a')), Math.cos(a) * r, .4 + k * .22, Math.sin(a) * r)); }
  [...grp.children].forEach(m => { if (m !== eye && m !== mouth) addOutline(m, .06); }); g.add(grp);
  // the old fire lookout just below the summit
  const lk = new THREE.Group(); lk.position.set(x + 14, g.heightAt(x + 14, z + 8) - .5, z + 8); const wd = toon('#8a6a48');
  for (const [px, pz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) lk.add(PO(new THREE.Mesh(new Box(.25, 7, .25), wd), px, 3.5, pz));
  lk.add(PO(new THREE.Mesh(new Box(4, 2.6, 4), toon('#e8e0cc')), 0, 8.3, 0), PO(new THREE.Mesh(new Cone(3.4, 1.6, 4), toon('#5a3a2a')).rotateY(Math.PI / 4), 0, 10.4, 0)); g.add(lk);
}
// loons: black-and-white divers out on the lake; get close and they go under, and pop up somewhere else
function loons(g) {
  const blk = toon('#1c1c1c'), wht = toon('#f4f4f0'), list = [];
  for (let i = 0; i < 5; i++) {
    const grp = new THREE.Group();
    const body = new THREE.Mesh(new Ball(.3, 10, 8), blk); body.scale.set(1, .6, 1.8); const neck = PO(new THREE.Mesh(new Cyl(.07, .1, .35, 6), blk), 0, .2, .4); const head = PO(new THREE.Mesh(new Ball(.12, 8, 6), blk), 0, .38, .5);
    const bill = PO(new THREE.Mesh(new Cone(.03, .18, 5).rotateX(Math.PI / 2), toon('#2a2a2a')), 0, .37, .66), band = PO(new THREE.Mesh(new Cyl(.09, .09, .05, 8), wht), 0, .24, .42);
    grp.add(body, neck, head, bill, band); for (let k = 0; k < 6; k++) grp.add(PO(new THREE.Mesh(new Box(.05, .02, .05), wht), rnd(-.2, .2), .15, rnd(-.4, .2)));
    const x = rnd(-60, 80), z = rnd(58, 110); grp.position.set(x, WY, z); g.add(grp); g.noBake.push(grp); list.push({ grp, x, z, a: rnd(0, 6), under: 0, sp: rnd(.2, .5) });
  }
  g.loons = list;
}

export const camp = {
  id: 'camp', name: 'Tall Tale Lodge', place: 'Summer camp', surface: 'dirt', song: 'rally', bloom: 1.1, grain: .5,
  blurb: 'A sleepaway camp on a Montana lake at the end of a summer day. Log cabins, the mess hall, two fire pits, canoes on the beach and the pontoon at the dock, lily pads in the cove, and the mountain with the Big One, a giant white trout, on top. Wade the shallows if you like. Past the buoys, the lake wins.',
  mudPits(g) { // the boggy ground by the cove, and the Mud Run field the counselors dig out every summer by the archery range
    const a = findMudSpot(g, [[-79.2, -12.7], [-96, -21.1], [-69.6, -26]], 5.5, 3.8, 6); if (a) mudPit(g, a[0], a[1], 5.5, 3.8);
    const b = findMudSpot(g, [[ARCHERY.x - 18, ARCHERY.z + 16], [ARCHERY.x - 6, ARCHERY.z + 26], [55.2, -40.6]], 6, 4.2, 6); if (b) mudPit(g, b[0], b[1], 6, 4.2);
  },
  build(g) {
    const S = g.S; g.smokers = []; g.noBake = g.noBake || []; g.floats = [];
    S.background = new THREE.Color('#bcd8ec'); S.fog = new THREE.Fog('#c8dcea', 170, 720);
    sky(g, { top: '#2f6ab8', top2: '#5a92d0', mid: '#a8cce8', bot: '#f2e2c4', ground: '#c8dcea', dir: V(-.75, .36, .35), body: 'sun', bodySize: 46, bodyColor: '#fff0c8', glowInner: 'rgba(255,236,190,.9)', glowOuter: 'rgba(255,190,120,.3)',
      clouds: { n: 26, lit: '#fff8ea', shade: '#b8a8b8', rim: 'rgba(255,240,210,1)', el: [.06, .45], opacity: .9, drift: .004 }, birds: 'geese' });
    g.add(new THREE.HemisphereLight('#d8e8ff', '#6a7a48', 1.45));
    keyLight(g, '#ffe4b8', 2.6, V(-.75, .5, .35), 50);
    g.bounds = { x: 124, z: 104 };

    terrain(g, { x0: GX0, x1: GX1, z0: GZ0, z1: GZ1, es: 5, h: heightFn, map: groundTex(), steep: slopes('camp', '#8b8478', '#50702a') });
    g.siteWear = { dark: '#26301a', light: '#d2c890', patches: 120, tracks: 18, stains: 6, strength: 1.35 }; // tractor ruts, cloud-soft patches (sitemap.js)
    g.isWater = (x, z) => isLake(x, z);
    g.danger = (x, z) => isLake(x, z) && g.heightAt(x, z) < WY - 1.1; // rivals stay out of their depth

    // ---------- the lake: one sheet at the waterline (waterkit.js). Clear over the sand so the swim area shows, dark
    // and mirror-like out deep with the mountain in it, a lapping foam line all round the shore ----------
    const depth = bedTexture({ bed: heightFn, y: WY, rect: [-200, -6, 200, 220], res: 512, max: 10 });
    const water = waterSheet(900, 700, waterMaterial({ deep: '#082830', shallow: '#5a9a86', depth, scale: 1.1, strength: .8, foam: .55, alpha: [.18, .93], clarity: .4 }));
    water.position.set(0, WY, 150); g.add(water); g.waterMesh = water;
    g.addWater({ mesh: water, y: WY, test: isLake, envAt: V(10, WY + 2.5, 70) });

    // ---------- waterfront ----------
    dock(g); pontoon(g); swimArea(g); lilyPads(g); loons(g);
    arch(g); summitFish(g);
    // ---------- buildings ----------
    messHall(g);
    for (const [name, x, z, yaw, line, trim] of CABINS) cabin(g, x, z, yaw, name, line, trim);
    goatsNest(g);
    firePit(g, COUNCIL.x, COUNCIL.z, { benches: 7, r: 4.4, name: ['COUNCIL RING', 'SONGS NIGHTLY', 'NO MARSHMALLOW FIGHTS'] });
    firePit(g, SUNDOWN.x, SUNDOWN.z, { faceYaw: Math.PI + .05, r: 4, name: ['SUNDOWN CIRCLE', 'FACE THE BIG ONE', 'BUG SPRAY RECOMMENDED'] });

    waterFight(g, CABINS.map(([, x, z, yaw]) => ({ x, z, yaw }))); // (finds its own heights)
    onGround(g, () => {
      // the lawn between the dock and the mess hall: the flag, tetherball, picnic tables, the bell
      flagpole(g, -10.8, 15); tetherball(g, -26.4, -1.3); tetherball(g, 26.4, 6);
      for (const [x, z, yaw] of [[-13.2, -4.3, .1], [-6, -1.3, -.05], [6, -1.3, .05], [13.2, -4.3, -.1], [-18, 3, 1.4], [18, 3, 1.5]]) picnicTable(g, x, z, yaw);
      campBell(g, 20.4, -7.6);
      signpost(g, -8.4, -6.8, .3, ["TODAY'S GRUB", 'SLOPPY JOES · BUG JUICE', 'MYSTERY CASSEROLE (IT IS TUESDAY)', "S'MORES IF CABINS PASS INSPECTION"], { bw: 2.6, bh: 1.7, title: 40, sub: 16, name: 'Menu board' });
      for (const [x, z] of [[16, -31], [-16, -31], [8, -32]]) P.trashCan(g, x, z);
      woodpile(g, 10, -33, 0); woodpile(g, -40.8, 26, .6); woodpile(g, 37.2, -77.2, .2);
      // the swim beach: lifeguard, the buddy board, a canoe rack, canoes and kayaks on the sand by Goat's Nest
      lifeguardChair(g, 40, shoreZ(40) - 5, Math.PI);
      signpost(g, 33, shoreZ(33) - 7, Math.PI + .4, ['BUDDY BOARD', 'FLIP YOUR TAG IN · FLIP IT OUT', 'BLUE = SHALLOW · RED = DEEP', 'NO BUDDY, NO SWIM'], { bw: 2.6, bh: 1.6, bg: '#e8e0cc', fg: '#1c4a8a', border: '#c4161c', title: 40, sub: 15, name: 'Buddy board' });
      for (let k = 0; k < 5; k++) { const x = 66 + k * 2.3; canoe(g, x, shoreZ(x) - 3.2 - (k % 2) * .6, Math.PI / 2 + rnd(-.15, .15)); }
      for (let k = 0; k < 6; k++) { const x = 70 + k * 1.6; canoe(g, x, shoreZ(x) - 6.8 + rnd(-.3, .3), Math.PI / 2 + rnd(-.2, .2), { kayak: true }); }
      boatRack(g, 82, shoreZ(82) - 5, .1); boatRack(g, 60, shoreZ(60) - 6.5, 0);
      signpost(g, 74, shoreZ(74) - 10.5, Math.PI + .2, ['BOATHOUSE RULES', 'SIGN OUT EVERY CANOE', 'TWO PADDLES PER BOAT', 'RETURN THE PADDLES, OWEN'], { bw: 2.6, bh: 1.5, title: 38, sub: 16, name: 'Boat sign' });
      // the court, the archery range, the trailhead, the outhouse
      hoop(g, COURT.x - 14.6, COURT.z, Math.PI / 2); hoop(g, COURT.x + 14.6, COURT.z, -Math.PI / 2);
      for (let k = 0; k < 5; k++) archeryTarget(g, ARCHERY.x - 8 + k * 4, ARCHERY.z - 6);
      signpost(g, ARCHERY.x - 12, ARCHERY.z + 6, .4, ['ARCHERY RANGE', 'ARROWS POINT AT TARGETS', 'NOT AT COUNSELORS', 'OR FOOD TRUCKS'], { bw: 2.4, bh: 1.4, title: 38, sub: 16 });
      signpost(g, 7.2, -91.8, 0, ['SUMMIT TRAIL ↑', 'THE BIG ONE · 2.1 MI', 'BRING WATER · BEARS LIVE HERE', 'BACK BY SUNDOWN'], { bw: 2.4, bh: 1.5, title: 40, sub: 16, name: 'Trail sign' });
      latrine(g, -105.6, -21.1, Math.PI / 2); latrine(g, -105.6, -18.4, Math.PI / 2);
      P.junkCar(g, -21.6, -55.2, .4, '#e8e0cc', { type: 'wagon' }); P.junkCar(g, 26.4, -40.6, -.3, '#2f5a3a', { type: 'pickup' }); // the camp nurse's wagon and the maintenance pickup
      for (const [x, z] of [[-6, -35], [6, -37], [-28.8, -26], [33.6, -28.4]]) P.oilDrum(g, x, z, { kind: 'water' });
      for (let k = 0; k < 4; k++) P.propaneTank(g, -13 + k * .8, MESS.z - 9.5); // out back of the kitchen
      // trees round camp you can knock over: kept clear of the lanes, the buildings and the water
      const clear = [[MESS.x, MESS.z, 22], [0, 10, 14], [COURT.x, COURT.z, 18], [ARCHERY.x, ARCHERY.z, 14], [SUNDOWN.x, SUNDOWN.z, 12], [COUNCIL.x, COUNCIL.z, 9], [GOATS.x, GOATS.z, 10], [-66, -38.2, 16], [66, -28.4, 16], ...CABINS.map(c => [c[1], c[2], 9])];
      let n = 0;
      for (let i = 0; i < 3000 && n < 70; i++) {
        const x = rnd(-120, 120), z = rnd(-106, 30), d = z - shoreZ(x); if (d > -5 || clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) continue;
        const edge = Math.abs(x) > 98 || (z < -84 && Math.abs(x) > 48) || (Math.abs(x - 36) < 6 && z > -53 && z < -28);
        if (!edge && Math.random() > .25) continue;
        mixed(g, x, z); n++;
      }
    });
    // the forest proper: the mountainside, the belts round camp and the far shore, instanced
    const near = [], far = [];
    for (let i = 0; i < 12000 && (near.length < 260 || far.length < 1800); i++) {
      const x = rnd(GX0 + 5, GX1 - 5), z = rnd(GZ0 + 5, GZ1 - 5), h = heightFn(x, z); if (h < WY + .4) continue;
      const inPlay = Math.abs(x) < 132 && z > -118 && z < 40;
      if (Math.hypot(x - SUMMIT.x, z - SUMMIT.z) < 22) continue; // the summit's bald so the Big One shows
      const corridor = z < -60 && z > -240 && Math.abs(x - SUMMIT.x * (-z / 330)) < 55; // keep the view from camp to the Big One open
      if (corridor && Math.random() < .85) continue;
      if (inPlay) { if (Math.abs(x) < 124 && z > -112) continue; if (near.length < 260) near.push([x, z, rnd(1, 1.6)]); }
      else if (far.length < 1800 && Math.random() < (h > WY + 58 ? .03 : h > WY + 45 ? .3 : 1)) far.push([x, z, rnd(1.2, 2.2)]);
    }
    forest(g, near, false); forest(g, far, true);

    // spawns and pickups
    // spread round the whole camp; the game turns each one toward open ground (no more spawning nose-first into the mess hall)
    g.spawns = [[0, 8, Math.PI / 2], [-64, 2, Math.PI / 2], [68, -2, -Math.PI / 2], [0, -50, Math.PI / 2], [-76, -68, Math.PI / 2], [66, -56, -Math.PI / 2],
      [-28, -34, 0], [40, -48, 0], [-90, -6, 0], [100, -24, -Math.PI / 2]].map(([x, z, yaw]) => ({ pos: V(x, 0, z), yaw }));
    for (const s of g.spawns) s.pos.y = g.heightAt(s.pos.x, s.pos.z);
    g.spawn = { pos: g.spawns[0].pos.clone().setY(g.spawns[0].pos.y + 1.4), yaw: g.spawns[0].yaw };
    const pk = (kind, x, z) => ({ kind, pos: V(x, Math.max(WY, g.heightAt(x, z)), z) });
    g.pickupSpots = [pk('oil', -36, 10), pk('oil', 0, -45.5), pk('oil', 55.2, 24), pk('oil', COVE.x, 20), pk('ammo', 36, -28.4), pk('ammo', -26.4, -35.7), pk('ammo', 74.4, -91.8),
      pk('ammo', -105.6, -35.7), { kind: 'ammo', pos: V(DOCK.x, WY + .55, DOCK.z1 + 3) }, pk('ammo', COURT.x, COURT.z)];
  },
  // the meadow in July (plants.js)
  plants(g, P) {
    P.drift('lupine', 26, 8, 3.6, { s: 1.1 }); P.drift('paintbrush', 18, 6, 3, { s: 1.1 }); P.drift('beargrass', 14, 5, 3.4, { s: 1.1 }); P.drift('balsamroot', 16, 5, 3.2); P.drift('fireweed', 16, 7, 2.8, { at: P.edge(24, [0, 2, 3]) });
  },
  update(g, dt) {
    followLight(g);
    if (g.flag) { const p = g.flag.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.4 + g.time * 5) * .14 * (p.getX(i) + 1.2) / 2.4); p.needsUpdate = true; }
    if (g.vane) g.vane.rotation.y = Math.sin(g.time * .3) * .6 + .4;
    if (g.raft) { g.raft.position.y = WY + Math.sin(g.time * 1.1) * .04; g.raft.rotation.z = Math.sin(g.time * .8) * .015; }
    // the pontoon rocks on its lines, rolls when it's rammed, and settles low if it's been swamped
    const pt = g.pontoon; if (pt) { pt.rollV += (-pt.roll * 6 - pt.rollV * 1.4) * dt; pt.roll += pt.rollV * dt; pt.grp.rotation.z = pt.roll + Math.sin(g.time * .9) * .015 + pt.sink * .12; pt.grp.rotation.x = Math.sin(g.time * .7) * .01 + pt.sink * .05; pt.grp.position.y = WY + Math.sin(g.time * 1.2) * .05 - pt.sink * 1.1; }
    // smoke from the chimneys and the fire pits
    if (Math.random() < dt * 4) { const s = pick(g.smokers); if (s) g.fx.emit('smoke', s.clone(), { vel: V(rnd(-.2, .2) + .5, 1.6, rnd(-.2, .2)), size: .5, grow: 2.2, life: 3.2, shade: .7 }); }
    for (const f of g.fires_) {
      g.fx.fireAt(f.pos, .8, dt, .08, .25); f.coals.material.color.setHSL(.05, 1, .45 + Math.sin(g.time * 7 + f.pos.x) * .08);
      for (const t of g.trucks) if (!t.dead && t.center().distanceTo(f.pos) < 2) { t.damage(dt * 4, 'Fire pit'); if (Math.random() < dt * .8) t.ignite(); }
    }
    updateLily(g, dt);
    for (const L of g.loons) {
      if (L.under > 0) { L.under -= dt; if (L.under <= 0) { L.x = rnd(-60, 80); L.z = rnd(58, 110); L.grp.visible = true; } continue; }
      L.a += dt * L.sp * .2; L.x += Math.sin(L.a) * dt * L.sp; L.z += Math.cos(L.a) * dt * L.sp;
      L.grp.position.set(L.x, WY + Math.sin(g.time * 1.4 + L.x) * .03, L.z); L.grp.rotation.y = L.a;
      if (g.trucks.some(t => t.body.position.distanceTo(L.grp.position) < 12)) { L.under = rnd(5, 9); L.grp.visible = false; for (let k = 0; k < 8; k++) g.fx.emit('water', L.grp.position.clone(), { vel: V(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), size: .2, grow: .6, life: .6 }); }
    }
    // the lake: wading spray and drag in the shallows; past your depth it drags you down and the lifeguard yells
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, v = t.body.velocity;
      if (p.z < shoreZ(p.x) - 3) { if (t.wet) { t.wet = false; t.body.linearDamping = .04; } continue; }
      const sp = Math.hypot(v.x, v.z); let wet = 0;
      for (let i = 0; i < 4; i++) {
        const wi = t.vehicle.wheelInfos[i]; if (!wi) continue; const wp = wi.worldTransform.position; if (wp.y > WY + .15 || !isLake(wp.x, wp.z)) continue; wet++;
        if (sp > 2) { const n = Math.min(4, 1 + sp / 7) * (g.fx.budget < 2000 ? .5 : 1); for (let k = 0; k < n; k++) g.fx.emit('water', V(wp.x, WY, wp.z), { vel: V(-v.x * .3 + rnd(-2.5, 2.5), 2 + Math.random() * sp * .3, -v.z * .3 + rnd(-2.5, 2.5)), size: .32, grow: 1.5, life: 1 }); }
      }
      if (wet) {
        const k = Math.max(0, 1 - dt * .45 * wet); v.x *= k; v.z *= k; t.burnT = 0;
        if (sp > 3 && (!t.splashT || g.time - t.splashT > .35)) { t.splashT = g.time; sfx.splash(t.center()); }
        if (t === g.truck && sp > 7 && (!g.wetT || g.time - g.wetT > .5)) { g.wetT = g.time; g.wetScreen?.(t.center(), Math.min(1, sp / 20)); }
      }
      const deep = p.y < WY - .25 && isLake(p.x, p.z);
      if (deep) {
        if (!t.wet) { t.wet = true; sfx.splash(t.center()); sfx.thud(.7, t.center()); g.splash(V(p.x, WY, p.z), 1.6, { sound: false }); if (t === g.truck) g.wetScreen?.(t.center(), 1); }
        t.body.linearDamping = .5; t.damage(dt * 7, 'Went swimming');
        v.z -= dt * 9; v.y += dt * 6; // the lake shoves you back toward the beach, half floating
        if (t === g.truck && (!g.lifeT || g.time - g.lifeT > 6)) { g.lifeT = g.time; sfx.lifeguard(t.center()); g.say(pick(['LIFEGUARD: "OUT OF THE DEEP END!"', 'LIFEGUARD: "BUDDY CHECK! Where is your buddy?"', 'LIFEGUARD: "Trucks need a swim test first!"']), 2.4); }
      } else if (t.wet) { t.wet = false; t.body.linearDamping = .04; }
    }
  },
  onBlast(g, p, power) {
    const pt = g.pontoon; if (!pt || pt.sink >= 1) return;
    const d = p.distanceTo(pt.grp.position); if (d > 8) return;
    pt.sink = Math.min(1, pt.sink + power * (1 - d / 8) * .6); pt.rollV += .8; pt.body.position.y = WY - pt.sink * 1.1; pt.body.aabbNeedsUpdate = true;
    if (pt.sink >= 1 && !pt.sunk) { pt.sunk = true; g.addScore(400, 'SWAMPED THE PONTOON', pt.grp.position.clone()); g.say('The camp pontoon is swamped. Counselor Dave is going to cry.', 3); }
  },
};
