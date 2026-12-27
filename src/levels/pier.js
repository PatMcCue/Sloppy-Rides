// VINEGAR PIER: a seaside boardwalk at sunset. A row of shops facing the sea, a wooden roller coaster,
// a carousel that's closed for the season, bumper cars, and a long pier on stilts with wooden rails
// you can smash through. The ocean is not a wall: drive (or get shoved) off the edge and you go swimming.
import { dressBlock } from '../architecture.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline, deformable } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { fireboat } from './setpieces.js';
import { waterMaterial, waterSheet, bedTexture } from '../waterkit.js';
import { serviceWall } from './servicewall.js';
import { bulbs } from './bulbs.js';
import { sky } from './sky.js';
import { plantTree } from '../trees.js';
import { bed } from '../plants.js';
import { roadClosed } from './wayout.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, decal, keyLight, followLight } from './lkit.js';
import { topple } from './school.js';
import { coasterTrain } from '../gags.js';
import { backdrop, gridPlane, fbm } from './backdrop.js';
import { townKit } from './townkit.js';

const PO = (m, o) => { m.position.copy(o.position); return m; }; // place a mesh: PO(mesh, { position })
const SHORE = 30, WATER_Y = -1.6, SEABED = -14;
const onPier = (x, z) => (z >= SHORE - .5 && z <= 70 && Math.abs(x) <= 9) || (z >= 70 && z <= 84 && Math.abs(x) <= 24);
const isLand = (x, z) => z < SHORE || onPier(x, z);

// ---------- shops ----------
const SHOPS = [
  ['THE CODFATHER', "Fish & Chips · An Offer You Can't Refuse", '#1c2f55', '#f4ecd2', '#e8b030'],
  ["TAFFY TINA'S", 'Saltwater Taffy · Pulled Fresh Daily', '#f7a8c4', '#8fe3c8', '#d6336c'],
  ['FUN-O-RAMA', 'ARCADE · SKEE-BALL · PRIZES (SOME)', '#4a2a7a', '#ffd84a', '#ff4fa3'],
  ['PSYCHIC GULL', 'Palms Read $5 · He Knew You Would Come', '#1f6f6a', '#f2d48a', '#f2d48a'],
  ['SHELL SHOCKED', 'T-Shirts · Shells · Hermit Crabs', '#e86a2a', '#fbf3e2', '#1f4a6a'],
  ['CORN DOG CASTLE', 'Foot-Longs · Battered While-U-Wait', '#c4161c', '#ffd23a', '#ffd23a'],
  ['BOARD STIFF', 'Surf & Skate Rentals · No Lessons', '#2f6fb0', '#f4f4ec', '#f2c230'],
  ['FUDGE MOUNTAIN', 'Fudge · Since Whenever · Free Samples (1)', '#5a3420', '#f4e2c0', '#e8a85a'],
];
function storefront(name, sub, base, trim, accent, i) {
  return paint(768, 384, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, y, w, 2); c.fillStyle = 'rgba(255,255,255,.05)'; c.fillRect(0, y + 2, w, 1); } // clapboard
    c.fillStyle = trim; c.fillRect(w * .04, h * .05, w * .92, h * .32); c.strokeStyle = accent; c.lineWidth = 8; c.strokeRect(w * .04, h * .05, w * .92, h * .32);
    words(c, name, w / 2, h * .2, /* clear of the cornice */ Math.min(64, w * 1.25 / name.length), base, null);
    c.font = '700 20px Rubik, Arial'; c.fillStyle = base; c.textAlign = 'center'; c.fillText(sub, w / 2, h * .325);
    // display windows with stuff in them, and a door
    for (const x0 of [w * .06, w * .62]) {
      c.fillStyle = '#18242c'; c.fillRect(x0, h * .44, w * .32, h * .36); c.fillStyle = 'rgba(255,230,170,.35)'; c.fillRect(x0, h * .44, w * .32, h * .36);
      for (let k = 0; k < 7; k++) { c.fillStyle = [accent, trim, '#fff', '#ff6a5a', '#5ac8ff'][(k + i) % 5]; const bx = x0 + 10 + k * w * .043; c.beginPath(); c.arc(bx + 8, h * .74, 9 + (k * 7 % 5), 0, 7); c.fill(); }
      c.strokeStyle = trim; c.lineWidth = 6; c.strokeRect(x0, h * .44, w * .32, h * .36);
    }
    c.fillStyle = '#3a2a20'; c.fillRect(w * .43, h * .46, w * .14, h * .54); c.fillStyle = 'rgba(255,230,170,.5)'; c.fillRect(w * .45, h * .5, w * .1, h * .16);
    c.fillStyle = '#fff'; c.font = '800 16px Rubik, Arial'; const note = pick(['OPEN', 'OPEN', 'BACK IN 5', 'CASH ONLY', 'NO SHIRT NO SHOES NO PROBLEM']).split(/ (?=NO )/); note.forEach((t, k) => c.fillText(t, w / 2, h * .74 + k * 19)); // one line each, so it stays on the door
    grime(c, w, h, 900, .14);
  });
}
function shop(g, x, z, i) {
  const [name, sub, base, trim, accent] = SHOPS[i], wdt = 14, dep = 8, ht = 6 + (i % 3) * .9;
  const side = paint(256, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 6) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(0, y, w, 1); } grime(c, w, h, 200, .2); });
  const front = storefront(name, sub, base, trim, accent, i), roof = toon('#4a4040');
  dressBlock(block(g, wdt, ht, dep, [toon('#fff', { map: side }), toon('#fff', { map: side }), roof, roof, toon('#fff', { map: front }), toon('#fff', { map: side })], x, 0, z, 0, { outline: .04 }), { w: wdt, h: ht, d: dep, wall: base, trim, parapet: false, faces: ['+x', '-x'], pil: [.5] });
  (g.shopRoofs ||= []).push([x, ht + .24, z + dep / 2 + .55]);
  serviceWall(g, { x, z: z - dep / 2, ry: Math.PI, len: wdt, h: ht, every: 3.3 }); for (const s of [-1, 1]) serviceWall(g, { x: x + s * wdt / 2, z, ry: s * Math.PI / 2, len: dep, h: ht, every: 3.1, kinds: ['louver', 'meter', 'window', 'fan'] });
  // false-front parapet with a scalloped top, like every boardwalk building ever
  const pp = new THREE.Shape(); pp.moveTo(-wdt / 2, 0); for (let k = 0; k <= 6; k++) pp.lineTo(-wdt / 2 + k * wdt / 6, k % 2 ? 1.6 : 1.1); pp.lineTo(wdt / 2, 0);
  const par = new THREE.Mesh(new THREE.ShapeGeometry(pp), toon(trim, { side: THREE.DoubleSide })); par.position.set(x, ht, z + dep / 2 + .02); g.add(par);
  // striped awning over the windows
  const at = paint(64, 256, (c, w, h) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? trim : accent; c.fillRect(0, k * h / 8, w, h / 8 + 1); } });
  at.rotation = Math.PI / 2; at.center.set(.5, .5);
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(wdt * .9, 2), toon('#fff', { map: at, side: THREE.DoubleSide })); awn.position.set(x, 3.1, z + dep / 2 + .9); awn.rotation.x = -Math.PI / 2 + .45; awn.castShadow = true; g.add(awn);
  return { x, z, front: z + dep / 2 };
}

// a section of wooden railing that breaks free and flies when something big hits it
function railing(g, x, z, yaw, len = 6) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; g.add(grp);
  const wood = toon('#e8dcc0'), post = toon('#cfc2a0');
  for (const px of [-len / 2 + .1, len / 2 - .1]) { const p = new THREE.Mesh(new Box(.18, 1.15, .18), post); p.position.set(px, .58, 0); p.castShadow = true; grp.add(p); }
  for (const y of [.5, 1.05]) { const r = new THREE.Mesh(new Box(len, .12, .1), wood); r.position.y = y; r.castShadow = true; addOutline(r, .015); grp.add(r); }
  for (let k = 1; k < len / .5; k++) { const b = new THREE.Mesh(new Box(.05, .5, .05), wood); b.position.set(-len / 2 + k * .5, .78, 0); grp.add(b); }
  const b = g.solid(null, [[len / 2, .55, .1, V(0, .55, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 999, name: 'Railing', points: 25, size: len / 2, centerOff: V(0, .6, 0), release: { mass: 45 }, onRelease() { sfx.wood?.(grp.position) ?? sfx.clank(grp.position); } });
}
// coin-op telescope: 25 cents for two minutes of fog
function viewer(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const steel = toon('#2f7a6a'); grp.add(PO(new THREE.Mesh(new Cyl(.08, .14, 1.1, 10), toon('#555')), { position: V(0, .55, 0) }));
  const head = new THREE.Group(); head.position.y = 1.25; head.rotation.x = -.15;
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(.22, .4, 4, 12).rotateX(Math.PI / 2), steel); addOutline(body, .015); head.add(body);
  for (const s of [-1, 1]) head.add(PO(new THREE.Mesh(new Cyl(.07, .07, .3, 10).rotateX(Math.PI / 2), toon('#222')), { position: V(s * .1, .05, .42) }));
  grp.add(head); grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, .25, .8, .25, { name: 'Coin viewer', points: 60, release: { mass: 60 } });
}
// bumper car: light, bouncy, and already used to being hit
function bumperCar(g, x, z, yaw, col) {
  const grp = new THREE.Group(); grp.position.set(x, .45, z); grp.rotation.y = yaw;
  const shell = deformable(new THREE.Mesh(new Box(1.3, .5, 1.9, 4, 2, 5), toon(col, { vc: true }))); shell.castShadow = true; addOutline(shell, .02); grp.add(shell);
  const bump = new THREE.Mesh(new THREE.TorusGeometry(1, .16, 6, 24).rotateX(Math.PI / 2), toon('#1a1a1a')); bump.scale.set(.78, 1, 1.08); bump.position.y = -.2; grp.add(bump);
  grp.add(PO(new THREE.Mesh(new Box(.9, .5, .3), toon('#222')), { position: V(0, .45, -.5) }));
  grp.add(PO(new THREE.Mesh(new Cyl(.03, .03, 2.2), chrome()), { position: V(0, 1.3, -.7) }));
  grp.add(PO(new THREE.Mesh(new Ball(.08, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color('#9ff').multiplyScalar(2) })), { position: V(0, 2.4, -.7) }));
  const b = new CANNON.Body({ mass: 90, material: g.mats.prop, linearDamping: .2 }); b.addShape(new CANNON.Box(new CANNON.Vec3(.75, .35, 1.05))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true;
  g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [shell], hp: 1e9, name: 'Bumper car', points: 30, size: 1.1, dentScale: 1.2 });
}

// ---------- past the fence: the rest of the bay ----------
// Laid out like Monterey: the boardwalk sits where the harbour meets the beach. West of it the seawall carries on past
// a waterfront of parking lots and tile-roofed hotels to the marina (rows of slips full of boats, a rock breakwater,
// a wharf of fish shops on piles) and the wooded point with the lighthouse. East of it a long sandy beach sweeps out
// in a crescent to the haze, dunes and palms behind it. The town climbs the hills on streets that wind with the slope.
const BEACH0 = 160;
const beachZ = x => SHORE + 14 + Math.max(0, x - BEACH0) ** 2 / 700;   // the crescent's waterline, east
const pointZ = x => SHORE + Math.max(0, -420 - x) ** 2 / 200;           // the point's waterline, west
const across = (z, cz, sl) => (z - cz) / Math.sqrt(1 + sl * sl);       // signed metres seaward of a waterline
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const beachS = (x, z) => across(z, beachZ(x), 2 * Math.max(0, x - BEACH0) / 700);
const pointS = (x, z) => across(z, pointZ(x), 2 * Math.max(0, -420 - x) / 200);
function coastY(x, z) {
  if (Math.abs(x) < 134 && z < SHORE && z > SHORE - 2) return 0;
  const bK = smooth(128, 230, x), rK = smooth(-400, -470, x), s = beachS(x, z), s2 = pointS(x, z);
  const wall = z < SHORE ? 0 : Math.max(SEABED, -4.5 - (z - SHORE) * .12);                                       // seawall and harbour
  let beach = s < -70 ? .4 : s < -8 ? .4 - (s + 70) / 62 * 1.6 : s < 0 ? -1.2 - (s + 8) / 8 * .4 : s < 70 ? -1.6 - s / 70 * 3.4 : Math.max(SEABED, -5 - (s - 70) * .12);
  beach += smooth(-130, -95, s) * smooth(-40, -70, s) * 2.6 * fbm(x / 22, z / 22, 2, 6);                             // dunes
  const rock = s2 < 0 ? Math.min(9, 2 - s2 * .35) + 3 * fbm(x / 30, z / 30, 2, 8) * smooth(0, -10, s2) : Math.max(SEABED, -2 - s2 * .25);
  const sea = wall * (1 - bK - rK) + beach * bK + rock * rK;
  const hills = smooth(-140, -460, z) * (26 + 30 * fbm(x / 170, z / 170, 3, 4)) + smooth(-420, -760, z) * 70 * fbm(x / 260, z / 260, 3, 5); // the town's hills
  const point = rK * smooth(-10, -90, s2) * (8 + 16 * fbm(x / 90, z / 90, 3, 9));                                    // the wooded point
  return sea + hills + point;
}
function boatGeo(L, B, c) { // a pointed hull, deck up
  const s = new THREE.Shape(); s.moveTo(-L / 2, -B / 2); s.lineTo(L * .2, -B / 2); s.quadraticCurveTo(L * .45, -B * .4, L / 2, 0); s.quadraticCurveTo(L * .45, B * .4, L * .2, B / 2); s.lineTo(-L / 2, B / 2); s.lineTo(-L / 2, -B / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: 1.1, bevelEnabled: false, curveSegments: 3 }); g.rotateX(-Math.PI / 2); return g;
}
function pierBackdrop(g) {
  const B = backdrop(g, { seed: 31 }), T = townKit(B), WY = WATER_Y;
  const C = c => new THREE.Color(c);
  const tint = (x, z) => {
    const y = coastY(x, z), n = fbm(x / 90, z / 90, 3, 2), bK = smooth(128, 230, x), rK = smooth(-400, -470, x), s = beachS(x, z), s2 = pointS(x, z);
    if (y < WY + .1) return C('#d8c49a').lerp(C('#3a5a58'), Math.min(1, (WY + .1 - y) / 8));                                 // sand going down into the deep
    if (bK > .5 && s > -72) return C(y < -1.2 ? '#c8b080' : '#f0dcae').multiplyScalar(.95 + .1 * n);                         // the beach
    if (bK > .5 && s > -135) return C('#d8c8a0').lerp(C('#9a9a60'), n * 1.2);                                                // dunes, ice plant and grass
    if (rK > .5 && s2 > -14) return C('#8a7c6c').lerp(C('#a89a84'), n);                                                     // the point's rocks
    if (y > 10) return C('#b4a062').lerp(C('#56743c'), smooth(.35, .65, n) * .9 + smooth(20, 70, y) * .3);                // golden grass, dark oaks in the gullies
    const m = fbm(x / 35, z / 35, 2, 14);                                                                                     // the town: lawns, dry lots, gardens, pavement
    return C('#7c8a64').lerp(C('#5c7a48'), n).lerp(C('#a89c78'), smooth(.55, .75, m) * .7).lerp(C('#8a8a84'), smooth(.4, .2, m) * .5);
  };
  B.land({ hole: [-120, -100, 120, SHORE], plane: null, R: 2000, base: coastY, tint, y: -.04, cell: 10, grow: 1.05 });

  // ---- roads: the coast road behind the arena, along the waterfront and round the bay ----
  const coast = [[-760, 300], [-660, 150], [-580, 40], [-500, -30], [-400, -70], [-290, -95], [-170, -113], [170, -113], [290, -100]];
  for (let x = 380; x <= 1150; x += 55) coast.push([x, beachZ(x) - 150]);
  const front = [[-470, 2], [-300, 4], [-262, 4]];                    // the waterfront street by the marina lots
  // the street behind the shops runs on out of the lot: west to the marina, east to the beach road
  const west = [[-109, -21], [-170, -21], [-215, -18], [-245, -8], [-262, 4]];
  const main = [[-262, 4], [-268, -50], [-280, -113], [-300, -190], [-330, -260]], main2 = [[-400, 0], [-420, -60], [-440, -100]];
  const beachRd = [[109, -21], [124, -23], [138, -31], [152, -43], [166, -55], [184, -64]]; for (let x = 220; x <= 1100; x += 40) beachRd.push([x, beachZ(x) - 112]);
  for (const p of [coast, front, west, main, main2, beachRd]) { T.roads.push(p); T.mark(p, p === west ? 20 : 10); }
  B.roads([coast, main, main2], { w: 10 }); B.roads([front], { w: 8, color: '#55525a' });
  B.roads([west, beachRd], { w: (x, z) => 18 - 9.5 * smooth(116, 200, Math.abs(x)), color: '#fff', map: g.streetTex, per: 220, step: 6, clip: false, lift: .07 });
  B.traffic(coast, { n: 18, speed: 18 }); B.traffic(beachRd.slice(5), { n: 6, speed: 14 });

  // ---- the waterfront: marina parking, hotels and shops between the harbour and the coast road ----
  T.lot(-330, 17, 150, 22, 0, { fill: .8 }); T.lot(-200, 17, 70, 22, 0, { fill: .6 }); T.lot(-215, -64, 60, 50, 0, { fill: .75 });
  T.one('garage', -330, -55, 0, { style: 'coastal' });
  T.lots([front, west, main, main2], { style: 'coastal', mix: { block: 5, hotel: 1.2, apartments: 1 }, setback: [1, 4], gap: [1, 4], w: 10, p: .95, trees: true, treeK: .35, test: (x, z) => coastY(x, z) > -.3 && z < 4 && !(x > -140 && z > -125) });
  // the big tile-roofed hotels on the beach east of the boardwalk, facing the water
  T.one('hotel', 205, -50, 0, { style: 'coastal', scale: 1.1 }); T.one('hotel', 300, -30, -.12, { style: 'coastal' }); T.one('villa', 160, -6, 0, { style: 'coastal', scale: 1.2 });
  T.lot(250, -85, 80, 24, 0, { fill: .6 });

  // ---- the town: streets grown up the hills from the coast road, lined with houses, villas and apartments ----
  const inTown = (x, z) => { const y = coastY(x, z); return y > -.2 && y < 75 && z > -760 && Math.abs(x) < 1150 && !(x > -140 && x < 140 && z > -125) && (x < 128 || beachS(x, z) < -150) && (x > -420 || pointS(x, z) < -40); };
  const seeds = [];
  for (let i = 0; i < coast.length - 1; i++) { const [ax, az] = coast[i], [bx, bz] = coast[i + 1], h = Math.atan2(bz - az, bx - ax); for (const f of [.3, .8]) { const x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (B.rnd() < .8) seeds.push([x, z, h + (x < -500 ? Math.PI / 2 : -Math.PI / 2) + (B.rnd() - .5) * .5]); } }
  for (const p of [main, main2]) { const [x, z] = p[p.length - 1]; seeds.push([x, z, -Math.PI / 2]); }
  const streets = T.streets({ seeds, test: inTown, n: 150, step: 14, len: [120, 380], gap: 46, branch: .14, fill: 60, rect: [-900, -720, 1100, 400] });
  B.roads(streets, { w: 8 });
  T.lots([coast], { style: 'coastal', mix: { block: 3, hotel: .6, apartments: 1.5, villa: 1 }, setback: [2, 6], w: 10, p: .85, trees: true, treeK: .6, test: (x, z) => coastY(x, z) > -.2 && !(x > -140 && x < 140 && z > -125) && (x < 128 || beachS(x, z) < -150) && (x > -420 || pointS(x, z) < -30) });
  const lamps = [];
  T.lots(streets, { style: 'coastal', mix: { house: 6, villa: 3, apartments: .6, block: .3 }, test: (x, z) => inTown(x, z) && coastY(x, z) < 60, p: .86, trees: true, treeK: .6, lights: lamps, max: 700 });
  // beach houses and a few motels along the crescent road
  T.lots([beachRd], { style: 'coastal', mix: { house: 3, villa: 1, apartments: 1 }, test: (x, z) => beachS(x, z) < -130 && coastY(x, z) > -.2 && !(x < 140 && z > -125), sides: [-1], p: .7, trees: true, treeK: .4, lights: lamps });
  B.lights(lamps, { color: '#ffd8a0', size: 3 });

  // ---- trees: oaks and cypress in the town, pines on the ridges, cypress and pines on the point, palms on the front ----
  B.place('pine', B.spots(380, { rIn: 200, rOut: 900, clear: 30, test: (x, z) => { const y = coastY(x, z); return y > 30 && T.free(x, z, 4) && fbm(x / 80, z / 80, 2, 3) > .42; } }), { variants: 3 });
  B.place('oak', B.spots(180, { rIn: 160, rOut: 800, clear: 30, test: (x, z) => { const y = coastY(x, z); return y > 8 && y < 50 && T.free(x, z, 4); } }), { variants: 3 });
  B.place('tree', B.spots(220, { rIn: 140, rOut: 750, clear: 24, test: (x, z) => inTown(x, z) && T.free(x, z, 5) && fbm(x / 60, z / 60, 2, 12) > .45 }), { variants: 4 });
  B.place('cypress', B.spots(130, { rect: [-900, -200, -400, 450], clear: -1, test: (x, z) => { const s2 = pointS(x, z); return s2 < -6 && s2 > -160 && T.free(x, z, 4); }, scale: [1, 1.6] }), { variants: 4 });
  const prom = []; for (let x = 170; x < 900; x += 26) { const z = beachZ(x) - 128 + B.rnd() * 4; prom.push([x + B.rnd() * 6, z, B.rnd() * 6, .9 + B.rnd() * .3]); }
  for (let x = -460; x < -140; x += 24) prom.push([x + B.rnd() * 4, -6 + B.rnd() * 2, B.rnd() * 6, .9 + B.rnd() * .3]);
  B.place('palm', prom, { variants: 4 });
  B.place('scrub', B.spots(220, { rect: [150, -40, 1100, 900], clear: -1, test: (x, z) => { const s = beachS(x, z); return s < -76 && s > -135; } }), { variants: 3 });

  // ---- the harbour: seawall rocks, a breakwater, the marina's slips, the wharf, boats on moorings ----
  const S = T.S; S.at(0, 0, 0, 0);
  for (const s of [-1, 1]) B.place('rock', B.row(s * 136, SHORE - 2, s * 138, SHORE + 34, 9, { jitter: 3, scale: [.5, .9] }), { variants: 2, sink: .8 });
  const bw = [[-478, 40], [-420, 96], [-350, 136], [-270, 156], [-215, 160]], rockC = '#7a7470';
  for (let i = 0; i < bw.length - 1; i++) { const [ax, az] = bw[i], [bx, bz] = bw[i + 1], l = Math.hypot(bx - ax, bz - az); S.box((ax + bx) / 2, -7, (az + bz) / 2, l + 6, 7 + WY + 2.2, 9, rockC, '#8a847e', Math.atan2(-(bz - az), bx - ax)); }
  const brk = []; for (let i = 0; i < bw.length - 1; i++) { const [ax, az] = bw[i], [bx, bz] = bw[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 5); for (let k = 0; k < n; k++) for (const o of [-3.6, 0, 3.6]) { const u = k / n, l = Math.hypot(bx - ax, bz - az); brk.push([ax + (bx - ax) * u - (bz - az) / l * o + (B.rnd() - .5) * 2, az + (bz - az) * u + (bx - ax) / l * o + (B.rnd() - .5) * 2, B.rnd() * 6, .5 + B.rnd() * .45 - Math.abs(o) * .06, WY + 1]); } }
  B.place('rock', brk, { variants: 3, absY: true, sink: .9 });
  // the slips: a walkway along the wall, fingers out into the basin, a boat in most berths
  const dock = '#c8c0b0', berths = [];
  S.box(-305, WY - .4, 36, 210, 1, 3, dock, '#d8d0c0');
  for (let x = -404; x <= -206; x += 18) {
    const len = 52 + (x % 36 === 0 ? 10 : 0); S.box(x, WY - .4, 36 + len / 2, 2.2, 1, len, dock, '#d8d0c0');
    for (let z = 42; z < 36 + len - 3; z += 5.6) for (const sd of [-1, 1]) if (B.rnd() < .7) berths.push([x + sd * 5.4, z, sd > 0 ? Math.PI : 0, .62 + B.rnd() * .3, WY]);
  }
  // the wharf: a broad deck on piles with fish shops and restaurants along both sides
  S.box(-170, -6, 92, 24, 7.2, 132, '#4a3e34', '#8a7a66');
  for (let z = 40; z < 150; z += 20) for (const sd of [-1, 1]) T.one('block', -170 + sd * 7, z + B.rnd() * 4, sd > 0 ? -Math.PI / 2 : Math.PI / 2, { style: 'coastal', y: 1.2, scale: .55 });
  T.one('block', -170, 152, Math.PI, { style: 'coastal', y: 1.2, scale: .7 });
  // boats: sloops and cruisers in the slips, more on moorings off the breakwater, sails out on the bay
  const yacht = [], sloop = []; berths.forEach((b, i) => (i % 3 ? sloop : yacht).push(b));
  const moor = []; for (let i = 0; i < 90; i++) { const x = -520 + B.rnd() * 360, z = 175 + B.rnd() * 170; if (pointS(x, z) < 20) continue; moor.push([x, z, -.4 + (B.rnd() - .5) * .3, .8 + B.rnd() * .5, WY]); }
  placeBoats(B, sloop.concat(moor.filter((_, i) => i % 2)), yacht.concat(moor.filter((_, i) => !(i % 2))));
  B.place('boat', B.spots(14, { rect: [-300, 220, 600, 620], clear: -1, test: (x, z) => (Math.abs(x) > 40 || z > 240) && beachS(x, z) > 60, scale: [.9, 1.3] }).map(s => [...s, WY + .1]), { variants: 3, sink: 0, absY: true });
  B.place('ship', [[320, 640, -.25, 1.2, WY - 1]], { variants: 1, sink: 0, absY: true });
  // the lighthouse on the point
  const lx = -520, lz = 44; B.place('lighthouse', [[lx, lz, 0, 1.2]], { variants: 1, sink: 0 });
  g.lighthouse = B.lights([[lx, lz, 30]], { color: '#fff0c0', size: 16 });
  B.place('rock', B.spots(70, { rect: [-900, 0, -420, 600], clear: -1, test: (x, z) => { const s2 = pointS(x, z); return s2 > -8 && s2 < 10; }, scale: [1, 2.2] }), { variants: 3, sink: 1 });
  B.lights(prom.filter((_, i) => i % 2 === 0).map(([x, z]) => [x + 3, z, 6]), { color: '#ffe0a0', size: 3.5 });
  const mast = [];
  for (const [x, z] of [[-305, 36], [-170, 30], [-170, 155]]) mast.push([x, z, 4]);
  B.lights(mast, { color: '#ffe8c0', size: 4 });
  T.done({ tree: ['oak', 'italcypress', 'oak', 'tree', 'cypress', 'italcypress'], treeVariants: 3 });
  g._townStats = { buildings: T.buildings, streets: streets.length };
}
// boats in two shapes, each instanced: a sloop (mast, furled boom) and a motor cruiser
function placeBoats(B, sloops, cruisers) {
  const kinds = {
    sloop: r => { const L = 8 + r() * 3, hull = boatGeo(L, 2.8, 0); return [[hull, ['#f4f4f0', '#e8ecf0', '#1e3a5a', '#f0ece0'][Math.floor(r() * 4)]], [new THREE.BoxGeometry(2.4, .8, 1.8).translate(-.6, 1.5, 0), '#e8e8e4'], [new THREE.CylinderGeometry(.07, .08, 11, 4).translate(.4, 6.5, 0), '#d8d8d8'], [new THREE.CylinderGeometry(.18, .18, 4, 5).rotateZ(Math.PI / 2).translate(-1.6, 2.6, 0), ['#1e4a8a', '#c8c0b0', '#8a2a2a'][Math.floor(r() * 3)]]]; },
    cruiser: r => { const L = 9 + r() * 5, hull = boatGeo(L, 3.4, 0); return [[hull, '#f6f6f4'], [new THREE.BoxGeometry(L * .45, 1.2, 2.8).translate(-L * .08, 1.7, 0), '#f0f0ee'], [new THREE.BoxGeometry(L * .42, .5, 2.84).translate(-L * .08, 2, 0), '#2a3644'], [new THREE.BoxGeometry(L * .25, .9, 2.4).translate(-L * .12, 2.8, 0), '#f4f4f2']]; },
  };
  B.placeCustom('sloop', kinds.sloop, sloops, 4); B.placeCustom('cruiser', kinds.cruiser, cruisers, 4);
}

export const pier = {
  onBlast(g, p, power, by) { g.coaster?.blast(p, power, by); },
  id: 'pier', puddles: { n: 10, rects: [[-100, -29, 100, -13], [55, -85, 95, -58], [-100, -60, 100, -32]] }, name: 'Vinegar Pier', place: 'Boardwalk & pier', surface: 'asphalt',
  blurb: 'Sunset on the boardwalk. Shops, a wooden roller coaster, bumper cars, and a pier on stilts with rails that snap. The ocean is not a wall: shove somebody off the end and they go swimming. So will you, if the fireboat’s water cannon catches you broadside.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#e88a6a'); S.fog = new THREE.Fog('#e89a7a', 120, 470); // far enough to see across the bay to the headlands
    sky(g, { top: '#2a2060', top2: '#5a3a80', mid: '#e8707a', bot: '#ffc488', ground: '#e89a7a', dir: V(-.2, .14, 1), body: 'sun', bodySize: 70, bodyColor: '#ffb070', glowInner: 'rgba(255,190,120,1)', glowOuter: 'rgba(255,110,90,.4)', stars: 150,
      clouds: { n: 26, lit: '#ffc0a0', shade: '#8a4a7a', rim: 'rgba(255,230,180,1)', el: [.04, .35] }, birds: 'gulls' });
    g.add(new THREE.HemisphereLight('#ffd0b0', '#4a4460', 1.3));
    keyLight(g, '#ffb878', 2.4, V(-.2, .55, 1)); // low sun out over the water

    // ---------- the ground is land, pier and seabed: no infinite floor here ----------
    g.W.removeBody(g.floor);
    const slab = (hx, hy, hz, x, y, z) => { const b = new CANNON.Body({ mass: 0, material: g.mats.ground }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.set(x, y, z); b.collisionFilterGroup = 2; b.userData = { isFloor: true }; g.W.addBody(b); return b; };
    slab(160, 5, 90, 0, -5, SHORE - 90);           // the land
    slab(300, 2, 200, 0, SEABED - 2, SHORE + 200);  // the seabed
    slab(9, .25, 20.25, 0, -.25, 50);               // pier
    slab(24, .25, 7, 0, -.25, 77);                  // pier head (the T)
    g.heightAt = (x, z) => isLand(x, z) ? 0 : WATER_Y; g.fx.heightAt = g.heightAt;
    g.danger = (x, z) => !isLand(x, z);
    g.bounds = { x: 100, z: 88 };

    // ---------- ground surfaces ----------
    const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#6a625f'; c.fillRect(0, 0, w, h); speckle(c, w, h, 6000, ['#766e6a', '#5a5350', '#837b74', '#4e4745'], 2); });
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(30, 16);
    const land = new THREE.Mesh(new THREE.PlaneGeometry(240, 130), toon('#fff', { map: asph })); land.rotation.x = -Math.PI / 2; land.position.set(0, 0, SHORE - 65); land.receiveShadow = true; g.add(land);
    g.siteWear = { dark: '#1a1210', light: '#c8b49c', patches: 90, tracks: 30, stains: 40, cracks: 90, drifts: 26, strength: 1.35 }; // salt, sand blown in off the beach, seventy summers of tyres (sitemap.js; Medium and High)
    const planks = paint(512, 512, (c, w, h) => {
      for (let y = 0; y < h; y += 32) { c.fillStyle = ['#b08a5a', '#a27e50', '#b89464', '#9c7848'][(y / 32) % 4]; c.fillRect(0, y, w, 31); c.fillStyle = '#5a4028'; c.fillRect(0, y + 30, w, 2);
        const off = (y * 7) % w; c.fillRect(off, y, 2, 31); c.fillRect((off + w / 2) % w, y, 2, 31); }
      speckle(c, w, h, 3000, ['rgba(60,40,20,.25)', 'rgba(255,240,210,.12)'], 2); grime(c, w, h, 400, .15);
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    const bw = planks.clone(); bw.repeat.set(220 / 8, 22 / 8); bw.needsUpdate = true; decal(g, 220, 22, bw, 0, SHORE - 11, 0, .02);
    // the street behind the shops, with a crosswalk at the plaza
    const streetT = walk => paint(1024, 128, (c, w, h) => { c.fillStyle = '#4b494c'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#585659', '#3e3c40', '#646164'], 2); c.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 40) c.fillRect(x, h / 2 - 2, 22, 4); if (!walk) return; c.fillStyle = '#eee'; for (let k = 0; k < 8; k++) c.fillRect(w / 2 - 50 + k * 13, 8, 7, h - 16); });
    decal(g, 220, 18, streetT(true), 0, -21, 0, .02); g.streetTex = streetT(false); g.streetTex.wrapS = THREE.RepeatWrapping; // it goes on past both ends (pierBackdrop)
    for (const s of [-1, 1]) roadClosed(g, s * (g.bounds.x + 4), -21, Math.PI / 2, 18);
    // the water: a big sheet that heaves on a slow swell, wavelets on top, the sunset in it, and foam slapping the
    // seawall and wrapping round every piling (waterkit.js)
    const pilings = []; for (let z = SHORE + 2; z <= 70; z += 5) pilings.push([-8.6, z], [8.6, z], [0, z]); for (let x = -23.5; x <= 23.5; x += 4.7) pilings.push([x, 70.6], [x, 83.6], [x, 77]);
    const depth = bedTexture({ bed: (x, z) => coastY(x, z), y: WATER_Y, rect: [-800, SHORE - 4, 1000, 900], res: 1536, max: 12, foam: pilings.map(([x, z]) => [x, z, 1.3]) });
    // one sheet out to the horizon: 6 m cells (for the swell) near the pier, wider and wider out to sea
    const water = waterSheet(1, 1, waterMaterial({ deep: '#06202c', shallow: '#3c8a8c', depth, swell: .14, scale: .8, strength: 1.1, foam: 1.1, alpha: [.5, .95] }));
    water.geometry.dispose(); water.geometry = gridPlane([-400, SHORE - 10, 400, 630], 6, 2100, 1.1); water.position.set(0, WATER_Y, 0); g.add(water);
    g.addWater({ mesh: water, y: WATER_Y, test: (x, z) => !isLand(x, z), envAt: V(-60, WATER_Y + 4, SHORE + 90) });
    const wallT = paint(512, 128, (c, w, h) => { c.fillStyle = '#a8a294'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 64) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x, 0, 2, h); } c.fillStyle = '#4a6a4a'; c.fillRect(0, h * .55, w, h * .45); speckle(c, w, h, 1500, ['rgba(0,0,0,.2)', 'rgba(255,255,255,.1)'], 3); });
    wallT.wrapS = THREE.RepeatWrapping; wallT.repeat.set(30, 1);
    block(g, 260, 14.6, 1, toon('#fff', { map: wallT }), 0, SEABED - .5, SHORE - .5, 0, { outline: 0, shadow: false, solid: false });

    // ---------- the pier: deck on pilings, a T at the end, rails all round ----------
    const deckT = planks.clone(); deckT.repeat.set(18 / 6, 40 / 6); deckT.rotation = Math.PI / 2; deckT.needsUpdate = true;
    block(g, 18, .5, 40.5, [toon('#7a5a3a'), toon('#7a5a3a'), toon('#fff', { map: deckT }), toon('#5a4028'), toon('#7a5a3a'), toon('#7a5a3a')], 0, -.5, 50, 0, { outline: .03, solid: false });
    const headT = planks.clone(); headT.repeat.set(48 / 6, 14 / 6); headT.needsUpdate = true;
    block(g, 48, .5, 14, [toon('#7a5a3a'), toon('#7a5a3a'), toon('#fff', { map: headT }), toon('#5a4028'), toon('#7a5a3a'), toon('#7a5a3a')], 0, -.5, 77, 0, { outline: .03, solid: false });
    const pil = toon('#4a3a2a'), pilG = new Cyl(.28, .32, -SEABED, 8);
    const piling = (x, z) => { const p = new THREE.Mesh(pilG, pil); p.position.set(x, SEABED / 2 - .3, z); g.add(p); };
    for (let z = SHORE + 2; z <= 70; z += 5) { piling(-8.6, z); piling(8.6, z); piling(0, z); }
    for (let x = -23.5; x <= 23.5; x += 4.7) { piling(x, 70.6); piling(x, 83.6); piling(x, 77); }
    for (let z = SHORE + 3; z < 70; z += 5) { railing(g, -8.9, z, Math.PI / 2, 5); railing(g, 8.9, z, Math.PI / 2, 5); }
    for (let x = -21.5; x < 22; x += 5) railing(g, x, 83.9, 0, 5);
    for (const s of [-1, 1]) { for (let x = 11.5; x < 22; x += 5) railing(g, s * x, 70.1, 0, 5); railing(g, s * 23.9, 74.5, Math.PI / 2, 4.6); railing(g, s * 23.9, 79.5, Math.PI / 2, 4.6); }
    // the seawall railing, broken by the pier entrance
    for (let x = -97; x < -10; x += 6) railing(g, x + 3, SHORE - .4, 0, 6);
    for (let x = 10; x < 97; x += 6) railing(g, x + 3, SHORE - .4, 0, 6);

    // entrance arch: two pylons and a lit sign
    const arch = new THREE.Group(); arch.position.set(0, 0, SHORE - 1.5); g.add(arch);
    const archT = paint(1024, 192, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd84a'; c.lineWidth = 10; c.strokeRect(6, 6, w - 12, h - 12); words(c, 'VINEGAR PIER', w / 2, h * .42, 96, '#ffd84a', '#c4161c'); c.font = '700 26px Rubik, Arial'; c.fillStyle = '#f4ecd2'; c.textAlign = 'center'; c.fillText('EST. 1924 · NO FISHING FROM THE ROLLER COASTER', w / 2, h * .82); });
    const sign = new THREE.Mesh(new Box(18, 3.2, .4), [toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#fff', { map: archT }), toon('#fff', { map: archT })]); sign.position.y = 8.2; addOutline(sign, .04); arch.add(sign);
    const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe8a0').multiplyScalar(2.6) }); bulb.userData.noBake = true;
    for (let k = 0; k < 24; k++) for (const zz of [.22, -.22]) { const b = new THREE.Mesh(new Ball(.09, 6, 4), bulb); b.position.set(-8.6 + k * .75, 9.95, zz); arch.add(b); }
    for (const s of [-1, 1]) block(g, 1.3, 9.8, 1.3, toon('#f4ecd2'), s * 10.2, 0, SHORE - 1.5, 0, { outline: .03 });

    // ---------- the shops, facing the sea ----------
    const xs = [-88, -68.5, -49, -29.5, 29.5, 49, 68.5, 88]; // alleys between them wide enough to shoot through
    const order = [0, 2, 4, 6, 1, 3, 5, 7];
    xs.forEach((x, k) => shop(g, x, -4, order[k]));
    // ---------- boardwalk furniture ----------
    { // bulbs swagged from lamp to lamp along the seawall, down both sides of the pier, round the arch's shops and the carousel
      const B = bulbs(g, { power: 2.2 }); for (const s of [-1, 1]) { B.swag(s * 24, SHORE - 2, s * 94, SHORE - 2, 5.6, 14, 1.1); B.swag(s * 8.9, SHORE + 1, s * 8.9, 69, 3.4, 8, .7); }
      for (const [x, y, z] of g.shopRoofs || []) B.line([x - 7.2, y, z], [x + 7.2, y, z]); B.ring(42, 4.35, -58, 7.75); B.done(); // shops: along the edge of the cornice, never across a sign
      const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(.05, .06, 3.5, 5), toon('#5a4a3a'), 14), M = new THREE.Matrix4(); let n = 0; for (const s of [-1, 1]) for (let z = SHORE + 1; z < 71 && n < 14; z += 8) post.setMatrixAt(n++, M.makeTranslation(s * 8.95, 1.75, z)); post.count = n; post.computeBoundingSphere(); post.userData.noBake = true; g.add(post); // in line with the railings
    }
    for (let x = -94; x <= 94; x += 14) { if (Math.abs(x) < 14) continue; P.lampPost(g, x, SHORE - 2, Math.PI, 6); }
    for (let x = -90; x <= 90; x += 18) { if (Math.abs(x) < 16) continue; P.bench(g, x + 5, SHORE - 3.2, 0); }
    for (const x of [-80, -45, -20, 20, 45, 80]) viewer(g, x, SHORE - 1.4, 0);
    for (const x of [-62, -28, 26, 61, 94]) P.trashCan(g, x, 4);
    P.hydrant(g, -20, -9.5); P.hydrant(g, 20, -9.5); P.hydrant(g, 60, -32);
    for (const x of [-45, -64, 45, 84]) { P.oilDrum(g, x, -9, { kind: pick(['fuel', 'oil', 'water']) }); }
    for (const x of [-84, 65]) P.propaneTank(g, x, -9.5);
    P.vendingMachine(g, -16, -6, Math.PI / 2); P.vendingMachine(g, 16, -6, -Math.PI / 2);
    // Gully: twenty feet of fiberglass seagull with a french fry in his beak. The town's mascot. The town's problem.
    {
      const grp = new THREE.Group(); grp.position.set(0, 0, 6);
      grp.add(PO(new THREE.Mesh(new Cyl(1.6, 1.9, 1.2, 16), toon('#a8a294')), { position: V(0, .6, 0) }));
      const wht = toon('#f8f6ee'), gry = toon('#8a94a0'), yel = toon('#f2b51c');
      const body = new THREE.Mesh(new Ball(1.3, 20, 14), wht); body.scale.set(1, 1.1, 1.5); body.position.set(0, 3.4, 0); addOutline(body, .04); grp.add(body);
      const head = new THREE.Mesh(new Ball(.8, 18, 12), wht); head.position.set(0, 5, .9); addOutline(head, .04); grp.add(head);
      const beak = new THREE.Mesh(new Cone(.28, 1.1, 10).rotateX(Math.PI / 2), yel); beak.position.set(0, 4.85, 1.9); addOutline(beak, .03); grp.add(beak);
      const fry = new THREE.Mesh(new Box(1.6, .22, .22), toon('#ffd24a')); fry.position.set(.3, 4.8, 2.2); fry.rotation.z = .2; addOutline(fry, .02); grp.add(fry);
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(new Ball(1, 14, 10), gry); wing.scale.set(.25, .8, 1.5); wing.position.set(s * 1.25, 3.7, -.2); wing.rotation.z = s * .35; addOutline(wing, .03); grp.add(wing);
        const eye = new THREE.Mesh(new Ball(.16, 10, 8), toon('#111')); eye.position.set(s * .42, 5.2, 1.5); grp.add(eye);
        const brow = new THREE.Mesh(new Box(.4, .08, .1), toon('#555')); brow.position.set(s * .42, 5.45, 1.52); brow.rotation.z = s * .4; grp.add(brow); // he is plotting
        const leg = new THREE.Mesh(new Cyl(.1, .1, 1.2), yel); leg.position.set(s * .5, 1.8, 0); grp.add(leg);
      }
      const tail = new THREE.Mesh(new Cone(.7, 1.4, 4).rotateX(-Math.PI / 2), gry); tail.position.set(0, 3.2, -2.1); grp.add(tail);
      grp.traverse(m => m.isMesh && !m.userData.outline && (m.castShadow = true));
      topple(g, grp, 1.6, 3, 1.6, { name: 'Gully the gull', points: 800, release: { mass: 700 }, onRelease() { g.say('GULLY IS DOWN. The gulls will remember this.'); } });
    }

    // ---------- the roller coaster: THE GULLOTINE ----------
    {
      const cx = -50, cz = -60, a = 27, bz = 15, N = 72, wood = toon('#d8ccb0'), rail = toon('#8a3a2a'), tie = toon('#6a4a2a');
      const pt = k => { const t = k / N * Math.PI * 2; return V(cx + a * Math.cos(t), 6.2 + 2.4 * Math.sin(2 * t) + 3.5 * Math.exp(-(((t - 1.2) / .45) ** 2)), cz + bz * Math.sin(t)); };
      const trk = new THREE.Group(), bents = []; g.add(trk);
      for (let k = 0; k < N; k++) {
        const p0 = pt(k), p1 = pt(k + 1), mid = p0.clone().lerp(p1, .5), len = p0.distanceTo(p1);
        const seg = new THREE.Group(); seg.position.copy(mid); seg.lookAt(p1); trk.add(seg);
        for (const s of [-.55, .55]) seg.add(PO(new THREE.Mesh(new Box(.12, .12, len + .05), rail), { position: V(s, .1, 0) }));
        seg.add(new THREE.Mesh(new Box(1.6, .14, .3), tie));
        seg.add(PO(new THREE.Mesh(new Box(1.8, .3, len + .05), wood), { position: V(0, -.25, 0) }));
        if (k % 4 === 0) { // a bent (every fourth: a truck fits between them): two legs and a cross brace, down to the ground
          const right = V(0, 0, 1).applyQuaternion(seg.quaternion).cross(V(0, 1, 0)).normalize(), h = p0.y - .4;
          const bent = new THREE.Group(); bent.position.set(p0.x, 0, p0.z); bent.lookAt(p0.x + right.x, 0, p0.z + right.z); g.add(bent);
          for (const s of [-1.1, 1.1]) bent.add(PO(new THREE.Mesh(new Box(.25, h, .25), wood), { position: V(0, h / 2, s) }));
          const br = new THREE.Mesh(new Box(.12, Math.hypot(h, 2.2), .12), wood); br.position.set(0, h / 2, 0); br.rotation.x = Math.atan2(2.2, h); bent.add(br);
          bent.traverse(m => m.isMesh && (m.castShadow = true));
          bents.push(g.solid(null, [[.2, h / 2, .2, V(0, h / 2, -1.1)], [.2, h / 2, .2, V(0, h / 2, 1.1)]], { pos: bent.position, quat: bent.quaternion }));
        }
      }
      trk.traverse(m => m.isMesh && (m.castShadow = true));
      coasterTrain(g, pt, N, bents);
      // the station, and the "you must be this tall" gull
      const stT = paint(512, 128, (c, w, h) => { c.fillStyle = '#8a3a2a'; c.fillRect(0, 0, w, h); words(c, 'THE GULLOTINE', w / 2, h * .45, 50, '#ffd84a', '#1c2f55'); c.font = '700 18px Rubik'; c.fillStyle = '#f4ecd2'; c.textAlign = 'center'; c.fillText('KEEP HANDS, FEET & FRIES INSIDE', w / 2, h * .85); });
      block(g, 10, 3, 4, [toon('#d8ccb0'), toon('#d8ccb0'), toon('#6a4a3a'), toon('#333'), toon('#fff', { map: stT }), toon('#d8ccb0')], cx + 6, 0, cz - bz - 4.5, 0, { outline: .03 });
      const tall = new THREE.Group(); tall.position.set(cx - 2, 0, cz - bz - 2.5);
      const tt = paint(128, 256, (c, w, h) => { c.fillStyle = '#f4ecd2'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, h * .08, w, 6); words(c, 'YOU MUST', w / 2, h * .2, 18, '#1c2f55'); words(c, 'BE THIS', w / 2, h * .3, 18, '#1c2f55'); words(c, 'SALTY', w / 2, h * .42, 26, '#c4161c'); c.fillStyle = '#8a94a0'; c.beginPath(); c.ellipse(w / 2, h * .7, 30, 40, 0, 0, 7); c.fill(); c.fillStyle = '#f2b51c'; c.fillRect(w / 2 + 20, h * .6, 30, 8); });
      tall.add(PO(new THREE.Mesh(new Box(.9, 2, .1), toon('#fff', { map: tt })), { position: V(0, 1.6, 0) }));
      tall.add(PO(new THREE.Mesh(new Cyl(.05, .05, 1), toon('#555')), { position: V(0, .5, 0) }));
      topple(g, tall, .45, 1.2, .1, { name: '"Must be this salty" sign', points: 50, release: { mass: 30 } });
    }

    // ---------- carousel: closed for the season, horses still bolted on (for now) ----------
    {
      const cx = 42, cz = -58, R = 7;
      const base = new THREE.Mesh(new Cyl(R, R + .2, .22, 40), toon('#c9b08a')); base.position.set(cx, .11, cz); base.receiveShadow = true; addOutline(base, .03); g.add(base);
      const pb = new CANNON.Body({ mass: 0, material: g.mats.ground }); pb.addShape(new CANNON.Cylinder(R, R + .2, .22, 20)); pb.position.set(cx, .11, cz); pb.userData = { ramp: true }; g.W.addBody(pb);
      block(g, 1.4, 5.2, 1.4, toon('#e8d0a0'), cx, 0, cz, Math.PI / 4, { outline: .03 });
      const canT = paint(512, 64, (c, w, h) => { for (let k = 0; k < 16; k++) { c.fillStyle = k % 2 ? '#c4161c' : '#f4ecd2'; c.fillRect(k * w / 16, 0, w / 16 + 1, h); } });
      const can = new THREE.Mesh(new Cone(R + .8, 2.4, 16, 1, true), toon('#fff', { map: canT, side: THREE.DoubleSide })); can.position.set(cx, 6.4, cz); can.castShadow = true; g.add(can);
      const valT = paint(1024, 64, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) words(c, 'CLOSED FOR THE SEASON', (k + .5) * w / 4, h / 2, 20, '#ffd84a'); });
      const val = new THREE.Mesh(new Cyl(R + .8, R + .8, .8, 16, 1, true), toon('#fff', { map: valT, side: THREE.DoubleSide })); val.position.set(cx, 4.8, cz); g.add(val);
      const cols = ['#f4ecd2', '#c9a06a', '#3a3a3a', '#f4ecd2', '#d88aa8', '#8ab8d8', '#f4ecd2', '#c9a06a'];
      for (let k = 0; k < 8; k++) {
        const t = k / 8 * Math.PI * 2, x = cx + Math.cos(t) * (R - 1.6), z = cz + Math.sin(t) * (R - 1.6);
        const h = new THREE.Group(); h.position.set(x, .22, z); h.rotation.y = -t; const hm = toon(cols[k]);
        const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.28, .9, 4, 10).rotateX(Math.PI / 2), hm); torso.position.y = 1.2; addOutline(torso, .02); h.add(torso);
        const neck = new THREE.Mesh(new THREE.CapsuleGeometry(.16, .5, 4, 8), hm); neck.position.set(0, 1.6, .5); neck.rotation.x = .6; h.add(neck);
        const head = new THREE.Mesh(new Box(.22, .25, .55), hm); head.position.set(0, 1.95, .75); head.rotation.x = .4; addOutline(head, .02); h.add(head);
        for (const [lx, lz] of [[-.15, .35], [.15, .35], [-.15, -.35], [.15, -.35]]) h.add(PO(new THREE.Mesh(new Cyl(.05, .05, .7), hm), { position: V(lx, .75, lz) }));
        h.add(PO(new THREE.Mesh(new Box(.4, .08, .35), toon('#c4161c')), { position: V(0, 1.5, 0) })); // saddle
        h.add(PO(new THREE.Mesh(new Cyl(.04, .04, 4.8), chrome()), { position: V(0, 2.4, 0) }));
        h.traverse(m => m.isMesh && (m.castShadow = true));
        topple(g, h, .25, 1, .55, { name: 'Carousel horse', points: 150, release: { mass: 70 } });
      }
    }

    // ---------- bumper cars: BUMP-O-RAMA ----------
    {
      const cx = 4, cz = -56, W2 = 12, D2 = 8;
      const floorT = paint(512, 384, (c, w, h) => { c.fillStyle = '#5a5a66'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) for (let y = 0; y < h; y += 32) { c.fillStyle = (x + y) / 32 % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.06)'; c.fillRect(x, y, 32, 32); } c.strokeStyle = '#ffd84a'; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); });
      decal(g, W2 * 2, D2 * 2, floorT, cx, cz, 0, .025);
      const post = toon('#e8e0d0');
      for (const [px, pz] of [[-W2, -D2], [W2, -D2], [-W2, D2], [W2, D2]]) block(g, .4, 4.6, .4, post, cx + px, 0, cz + pz, 0, { outline: .02 });
      const roofT = paint(512, 128, (c, w, h) => { for (let k = 0; k < 12; k++) { c.fillStyle = k % 2 ? '#ffd84a' : '#4a2a7a'; c.fillRect(k * w / 12, 0, w / 12 + 1, h); } c.fillStyle = '#4a2a7a'; c.fillRect(w * .25, h * .2, w * .5, h * .6); words(c, 'BUMP-O-RAMA', w / 2, h / 2, 40, '#ffd84a'); });
      const roof = new THREE.Mesh(new Box(W2 * 2 + 1, .5, D2 * 2 + 1), [toon('#fff', { map: roofT }), toon('#fff', { map: roofT }), toon('#3a3a44'), toon('#3a3a44'), toon('#fff', { map: roofT }), toon('#fff', { map: roofT })]);
      roof.position.set(cx, 4.85, cz); roof.castShadow = true; addOutline(roof, .04); g.add(roof);
      const grid = new THREE.Mesh(new THREE.PlaneGeometry(W2 * 2, D2 * 2), new THREE.MeshBasicMaterial({ color: '#2a2a30', side: THREE.DoubleSide })); grid.rotation.x = Math.PI / 2; grid.position.set(cx, 4.58, cz); g.add(grid);
      const bc = ['#c4161c', '#2f6fb0', '#ffd23a', '#3a9a4a', '#ff7ab0', '#e86a2a', '#7a5ad0', '#1fb3a8'];
      for (let k = 0; k < 8; k++) bumperCar(g, cx - 9 + (k % 4) * 6, cz - 3.5 + Math.floor(k / 4) * 7, rnd(-.6, .6) + (k % 2) * Math.PI, bc[k]);
    }

    // ---------- the lot, south-east ----------
    { const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a'];
      for (let k = 0; k < 7; k++) if (Math.random() < .75) P.junkCar(g, 64 + k * 4.2, -78, rnd(-.05, .05), pick(cols));
      for (let k = 0; k < 6; k++) if (Math.random() < .6) P.junkCar(g, 64 + k * 4.2, -64, Math.PI + rnd(-.05, .05), pick(cols));
      for (let k = 0; k < 6; k++) P.cone(g, 60 + k * 5, -71); }
    // pier furniture: benches, a bait shack, coolers, and a fiberglass crab on the end
    for (let z = 46; z < 68; z += 10) { // none at the mouth of the pier
      P.bench(g, -6.8, z, Math.PI / 2); P.bench(g, 6.8, z + 5, -Math.PI / 2); }
    for (const z of [40, 56]) { P.lampPost(g, -8.2, z, Math.PI / 2, 5.5); P.lampPost(g, 8.2, z + 8, -Math.PI / 2, 5.5); }
    {
      const bt = paint(512, 256, (c, w, h) => { c.fillStyle = '#3a6a8a'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 18) { c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(x, 0, 2, h); } c.fillStyle = '#f4ecd2'; c.fillRect(w * .05, h * .08, w * .9, h * .32); words(c, 'BAIT · TACKLE · ICE · LIES', w / 2, h * .24, 34, '#c4161c'); c.fillStyle = '#18242c'; c.fillRect(w * .1, h * .5, w * .35, h * .3); c.fillStyle = '#5a3a20'; c.fillRect(w * .6, h * .48, w * .2, h * .52); grime(c, w, h, 500, .2); });
      block(g, 7, 3.4, 5, [toon('#3a6a8a'), toon('#3a6a8a'), toon('#6a5a4a'), toon('#333'), toon('#fff', { map: bt }), toon('#3a6a8a')], -16, 0, 77.5, 0, { outline: .03 });
      for (const [x, z] of [[-11, 80], [-11.8, 81.2], [12, 75]]) P.trashCan(g, x, z);
      viewer(g, -4, 82.8, Math.PI); viewer(g, 4, 82.8, Math.PI);
      // Clawdia the crab, guardian of the pier head
      const grp = new THREE.Group(); grp.position.set(16, 0, 78); grp.rotation.y = -Math.PI / 2;
      const red = toon('#e0442a'), shell = new THREE.Mesh(new Ball(1.4, 18, 10), red); shell.scale.set(1.3, .55, 1); shell.position.y = 1.4; addOutline(shell, .04); grp.add(shell);
      for (const s of [-1, 1]) {
        const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.18, 1.1, 4, 8), red); arm.position.set(s * 1.6, 1.8, .9); arm.rotation.set(.8, 0, s * -.6); grp.add(arm);
        const claw = new THREE.Mesh(new Ball(.55, 12, 8), red); claw.scale.set(1, .7, 1.3); claw.position.set(s * 2.1, 2.5, 1.5); addOutline(claw, .03); grp.add(claw);
        const stalk = new THREE.Mesh(new Cyl(.06, .06, .6), red); stalk.position.set(s * .35, 2.1, .9); grp.add(stalk);
        const eye = new THREE.Mesh(new Ball(.17, 10, 8), toon('#fff')); eye.position.set(s * .35, 2.45, .95); grp.add(eye);
        grp.add(PO(new THREE.Mesh(new Ball(.08, 8, 6), toon('#111')), { position: V(s * .35, 2.47, 1.1) }));
        for (let k = 0; k < 3; k++) { const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.09, .9, 3, 6), red); leg.position.set(s * 1.6, .7, -.6 + k * .55); leg.rotation.z = s * .9; grp.add(leg); }
      }
      grp.traverse(m => m.isMesh && !m.userData.outline && (m.castShadow = true));
      topple(g, grp, 1.8, 1.4, 1.4, { name: 'Clawdia the crab', points: 600, release: { mass: 500 }, onRelease() { g.say('Clawdia has left her post.'); } });
    }
    // gulls wheeling overhead (scenery: they're too smart to get hit)
    g.gulls = [];
    const gm = toon('#f8f6ee'), gw = toon('#8a94a0');
    for (let k = 0; k < 14; k++) {
      const b = new THREE.Group(), w1 = new THREE.Mesh(new Box(.9, .04, .3), gw), w2 = w1.clone(); w1.position.x = -.45; w2.position.x = .45;
      b.add(new THREE.Mesh(new THREE.CapsuleGeometry(.12, .4, 3, 6).rotateX(Math.PI / 2), gm), w1, w2); g.add(b);
      g.gulls.push({ b, w1, w2, c: V(rnd(-70, 70), rnd(12, 24), rnd(-40, 60)), r: rnd(8, 22), sp: rnd(.25, .5) * (k % 2 ? 1 : -1), t: rnd(0, 7) });
    }
    g.edgeInfo = { shore: SHORE - 1 }; pierBackdrop(g);
    // sand blown up against the walls, and palms out of everybody's way: along the back, down the sides, and by the seawall between the lamps
    for (const pts of [[[-98, -85.6], [98, -85.6]], ...[-97.8, 97.8].flatMap(x => [[[x, -82], [x, -32]], [[x, -10], [x, 26]]])]) bed(g, pts, 4.2, ['#c8b088', '#b89e74', '#d4be98']);
    const palm = (x, z, kind = pick(['palm', 'fanpalm'])) => plantTree(g, kind, x, z, rnd(.9, 1.15), 0, { name: 'Palm tree', points: 60, mass: 260, box: .28 });
    for (let x = -88; x <= 90; x += 22) palm(x + rnd(-2, 2), -86.4); for (const s of [-1, 1]) for (const z of [-60, -38, 4]) palm(s * 98.6, z + rnd(-3, 3));
    for (let x = 31; x < 96; x += 28) for (const s of [-1, 1]) palm(s * x, SHORE - 1.3, 'palm');
    for (const [x, z] of [[-96, -84], [96.5, -84], [97.5, 18], [-97.5, 18]]) plantTree(g, 'cypress', x, z, rnd(.95, 1.1), 0, { name: 'Cypress tree', points: 60, mass: 320, box: .3, yaw: x < 0 ? 0 : Math.PI });

    g.spawns = [{ pos: V(-60, 0, 18), yaw: Math.PI / 2 }, { pos: V(60, 0, 18), yaw: -Math.PI / 2 }, { pos: V(-30, 0, -20), yaw: Math.PI / 2 }, { pos: V(30, 0, -20), yaw: -Math.PI / 2 },
      { pos: V(0, 0, -40), yaw: 0 }, { pos: V(85, 0, -40), yaw: Math.PI }, { pos: V(-90, 0, -40), yaw: 0 }, { pos: V(0, 0, 45), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, 78) }, { kind: 'oil', pos: V(-50, 0, -60) }, { kind: 'oil', pos: V(80, 0, -20) }, { kind: 'oil', pos: V(-80, 0, 15) },
      { kind: 'ammo', pos: V(42, .22, -58 + 4) }, { kind: 'ammo', pos: V(80, 0, 15) }, { kind: 'ammo', pos: V(4, 0, -56) }, { kind: 'ammo', pos: V(0, 0, 55) }, { kind: 'ammo', pos: V(-24, 0, -20) }];
    fireboat(g, { shore: SHORE, waterY: WATER_Y, onDeck: onPier });
  },
  plants(g, P) { // in the sand along the walls, and what gets a foothold behind the shops (plants.js)
    const on = null; P.drift(['dunegrass', 'dunegrass', 'pampas'], 40, 3, 1.6, { at: P.edge(4, [0, 2, 3]), on, ok: (x, z) => Math.abs(x) < 99.4 && (z < -31 || z > -11) }); P.drift('iceplant', 34, 4, 1.6, { at: P.edge(4, [0, 2, 3]), on, ok: (x, z) => (z < -31 || z > -11) && (Math.abs(x) > 95 || z < -83) });
    P.drift('madeira', 14, 1, 0, { at: P.edge(3.5, [0, 2, 3]), on, s: 1.2 }); P.drift('agave', 10, 1, 0, { at: P.edge(4, [0, 2, 3]), on, s: 1.2 });
  },
  update(g, dt) {
    followLight(g);
    for (const q of g.gulls) { q.t += dt * q.sp; q.b.position.set(q.c.x + Math.cos(q.t) * q.r, q.c.y + Math.sin(q.t * 3) * .8, q.c.z + Math.sin(q.t) * q.r); q.b.rotation.y = -q.t + (q.sp > 0 ? 0 : Math.PI); const f = Math.sin(g.time * 9 + q.r) * .5; q.w1.rotation.z = f; q.w2.rotation.z = -f; }
    // the ocean: anything that ends up in it is done
    for (const t of g.trucks) {
      const p = t.body.position;
      if (p.y < WATER_Y + .5 && !isLand(p.x, p.z) || p.y < -3) {
        if (!t.wet) { t.wet = true; const at = V(p.x, WATER_Y, p.z); sfx.splash(at); sfx.thud(.8, at); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? .5 : .1);
          g.splash(at, 2.2, { sound: false }); }
        t.body.linearDamping = .9; t.body.angularDamping = .9; t.burnT = 0;
        if (!t.dead) { t.damage(999, 'Went swimming'); if (t === g.truck) g.say('You went swimming.', 3); }
      } else if (t.wet && !t.dead) { t.wet = false; t.body.linearDamping = .04; t.body.angularDamping = .35; }
    }
    for (const d of [...g.debris]) if (d.body.position.y < WATER_Y - 2) g.removeDebris(d);
  },
};
