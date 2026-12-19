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
import { sky } from './sky.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, decal, boundsFence, keyLight, followLight } from './lkit.js';
import { topple } from './school.js';
import { backdrop, gridPlane, fbm } from './backdrop.js';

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
    c.fillStyle = trim; c.fillRect(w * .04, h * .05, w * .92, h * .3); c.strokeStyle = accent; c.lineWidth = 8; c.strokeRect(w * .04, h * .05, w * .92, h * .3);
    words(c, name, w / 2, h * .17, Math.min(64, w * 1.25 / name.length), base, null);
    c.font = '700 20px Rubik, Arial'; c.fillStyle = base; c.textAlign = 'center'; c.fillText(sub, w / 2, h * .29);
    // display windows with stuff in them, and a door
    for (const x0 of [w * .06, w * .62]) {
      c.fillStyle = '#18242c'; c.fillRect(x0, h * .44, w * .32, h * .36); c.fillStyle = 'rgba(255,230,170,.35)'; c.fillRect(x0, h * .44, w * .32, h * .36);
      for (let k = 0; k < 7; k++) { c.fillStyle = [accent, trim, '#fff', '#ff6a5a', '#5ac8ff'][(k + i) % 5]; const bx = x0 + 10 + k * w * .043; c.beginPath(); c.arc(bx + 8, h * .74, 9 + (k * 7 % 5), 0, 7); c.fill(); }
      c.strokeStyle = trim; c.lineWidth = 6; c.strokeRect(x0, h * .44, w * .32, h * .36);
    }
    c.fillStyle = '#3a2a20'; c.fillRect(w * .43, h * .46, w * .14, h * .54); c.fillStyle = 'rgba(255,230,170,.5)'; c.fillRect(w * .45, h * .5, w * .1, h * .16);
    c.fillStyle = '#fff'; c.font = '800 16px Rubik, Arial'; c.fillText(pick(['OPEN', 'OPEN', 'BACK IN 5', 'CASH ONLY', 'NO SHIRT NO SHOES NO PROBLEM']), w / 2, h * .74);
    grime(c, w, h, 900, .14);
  });
}
function shop(g, x, z, i) {
  const [name, sub, base, trim, accent] = SHOPS[i], wdt = 14, dep = 8, ht = 6 + (i % 3) * .9;
  const side = paint(256, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 6) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(0, y, w, 1); } grime(c, w, h, 200, .2); });
  const front = storefront(name, sub, base, trim, accent, i), roof = toon('#4a4040');
  dressBlock(block(g, wdt, ht, dep, [toon('#fff', { map: side }), toon('#fff', { map: side }), roof, roof, toon('#fff', { map: front }), toon('#fff', { map: side })], x, 0, z, 0, { outline: .04 }), { w: wdt, h: ht, d: dep, wall: base, trim, parapet: false, faces: ['+x', '-x'], pil: [.5] });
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

// ---------- past the fence: the rest of the coast ----------
// The boardwalk is one stretch of a long sandy bay. Past the seawall the beach carries on, palms along the
// promenade, hotels and beach houses behind, the town climbing the hills; the bay swings out to sea on both sides
// into rocky headlands, the lighthouse on the west one. Sailboats, a container ship, two islands, all in the sunset.
const coastZ = x => SHORE + 14 + Math.max(0, Math.abs(x) - 160) ** 2 / 330; // where the beach meets the water
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function coastY(x, z) {
  const ax = Math.abs(x);
  if (ax < 134 && z < SHORE && z > SHORE - 2) return 0;
  const cz = coastZ(x), wall = Math.max(SEABED, -4.5 - (z - SHORE) * .2); // deep water off the seawall...
  let sea = z < cz - 16 ? 0 : z < cz + 10 ? -(z - (cz - 16)) / 26 * 3.4 : Math.max(SEABED, -3.4 - (z - cz - 10) * .22); // ...a sandy beach past it
  if (z > SHORE) sea = wall + (sea - wall) * smooth(128, 230, ax);
  const hills = smooth(-140, -460, z) * (26 + 30 * fbm(x / 170, z / 170, 3, 4));                          // town climbing the hills
  const head = smooth(270, 430, ax) * (22 + 16 * fbm(x / 70, z / 70, 3, 9)) * smooth(cz + 3, cz - 16, z);  // headland cliffs
  return sea + hills + head;
}
function pierBackdrop(g, landPlane) {
  const B = backdrop(g, { seed: 31 });
  const tint = (x, z) => {
    const y = coastY(x, z), cz = coastZ(x), n = fbm(x / 90, z / 90, 3, 2), ax = Math.abs(x);
    if (y < -.6) return new THREE.Color('#c8b488').lerp(new THREE.Color('#3a5a58'), Math.min(1, -y / 10));            // sand going down into the deep
    if (z > cz - 22 && !(ax < 134 && z < SHORE)) return new THREE.Color(y < -.2 ? '#c8b080' : '#f0dcaa');                 // the beach
    if (y > 12 && smooth(270, 430, ax) > .5) return new THREE.Color('#a08a72').lerp(new THREE.Color('#c8b088'), n);      // headland rock and dry grass
    if (y > 6) return new THREE.Color('#b8a060').lerp(new THREE.Color('#6a8048'), n * 1.3);                               // golden hills, green in the gullies
    return new THREE.Color('#8a8a7a').lerp(new THREE.Color('#6a8a58'), n);                                                // town: lawns and pavement
  };
  B.land({ hole: [-120, -100, 120, SHORE], plane: null, R: 2000, base: coastY, tint, y: -.04 });
  // the coast road behind the arena and along the bay, with cars on it
  const roadZ = x => Math.abs(x) < 160 ? -113 : Math.min(-113 + (Math.abs(x) - 160) * .25, coastZ(x) - 60);
  const road = []; for (let x = -900; x <= 900; x += 60) road.push([x, roadZ(x)]);
  B.traffic(road, { n: 14, speed: 20 });
  const streets = [road]; for (let x = -720; x <= 720; x += 120) if (Math.abs(x) > 130) streets.push([[x, roadZ(x)], [x, -560]]);
  for (let z = -200; z >= -560; z -= 100) streets.push([[-760, z], [760, z]]);
  B.roads(streets, { w: 9 });
  // the beachfront: palms on the promenade, hotels and beach houses, jetty rocks where the seawall ends
  const prom = []; for (let x = 150; x < 520; x += 22) for (const s of [-1, 1]) prom.push([s * (x + B.rnd() * 6), coastZ(x) - 19, B.rnd() * 6, .9 + B.rnd() * .3]);
  B.place('palm', prom, { variants: 4 });
  for (const s of [-1, 1]) B.place('rock', B.row(s * 136, SHORE - 2, s * 138, SHORE + 34, 9, { jitter: 3, scale: [.5, .9] }), { variants: 2, sink: .8 });
  const hotels = []; for (let x = 165; x < 340; x += 34) for (const s of [-1, 1]) hotels.push([s * x, coastZ(x) - 44 - B.rnd() * 10, 0, .7 + B.rnd() * .25]);
  B.place('tower', hotels, { variants: 4 });
  const grid = (x, z) => [Math.round(x / 26) * 26 + (B.rnd() - .5) * 4, Math.round(z / 22) * 22 + (B.rnd() - .5) * 3];
  // the town: blocks of houses on a street grid, thick by the water and thinning out up the hills
  const houses = [];
  for (let x = -700; x <= 700; x += 24) for (let z = -520; z <= 300; z += 20) {
    if (Math.abs(x % 120) < 12 || Math.abs(z % 100) < 10) continue; // the streets
    const y = coastY(x, z); if (y < -.2 || y > 46 || z > coastZ(x) - 58 || (z > -130 && Math.abs(x) < 140) || (z > -130 && z < -96)) continue;
    if (B.rnd() > .78 - Math.max(0, y) / 70 - Math.max(0, -z - 200) / 900) continue;
    houses.push([x + (B.rnd() - .5) * 4, z + (B.rnd() - .5) * 3, (z % 40 < 0 ? 0 : Math.PI) + (B.rnd() - .5) * .1, .85 + B.rnd() * .25]);
  }
  B.place('house', houses, { variants: 6 });
  B.place('tree', B.spots(260, { rIn: 150, rOut: 700, clear: 30, test: (x, z) => { const y = coastY(x, z); return y > 4 && z < coastZ(x) - 30; } }), { variants: 3 });
  B.place('palm', B.spots(50, { rIn: 130, rOut: 420, clear: 26, test: (x, z) => coastY(x, z) > -.1 && z < coastZ(x) - 30 && z > -260 }), { variants: 3 });
  // the headlands: rocks at the foot of the cliffs, the lighthouse on the west point
  B.place('rock', B.spots(60, { rIn: 300, rOut: 900, clear: 30, test: (x, z) => { const y = coastY(x, z); return y < .5 && y > -4 && Math.abs(x) > 300; }, scale: [1, 2.4] }), { variants: 3, sink: 1 });
  const lx = -440, lz = coastZ(lx) - 14; B.place('lighthouse', [[lx, lz, 0, 1.2]], { variants: 1, sink: 0 });
  const beam = B.lights([[lx, lz, 30]], { color: '#fff0c0', size: 16 }); g.lighthouse = beam;
  // out at sea: two islands, sailboats, a container ship heading out
  B.hill({ x: -250, z: 470, r: 80, h: 34, c: '#6a7a50', top: '#9a8a60', shore: '#e0cc98', shoreY: WATER_Y, seed: 5, ex: 1.6 });
  B.hill({ x: 380, z: 600, r: 120, h: 70, c: '#5a6a4a', top: '#8a8060', shore: '#d8c490', shoreY: WATER_Y, seed: 8, ex: 1.3 });
  B.place('boat', B.spots(12, { rect: [-380, 150, 380, 520], clear: 40, test: (x, z) => Math.abs(x) > 40 || z > 240, scale: [.9, 1.3] }).map(s => [s[0], s[1], s[2], s[3]]), { variants: 2, y: WATER_Y + .6, sink: 0 });
  B.place('ship', [[120, 520, -.25, 1.2]], { variants: 1, y: WATER_Y - 1, sink: 0 });
  // the town's lights coming on at dusk
  B.lights(houses.filter(() => B.rnd() < .5).map(([x, z]) => [x + 4, z + 5, 4]), { color: '#ffc878', size: 3 });
  B.lights(prom.filter((_, i) => i % 2 === 0).map(([x, z]) => [x + 3, z, 6]), { color: '#ffe0a0', size: 3.5 });
}

export const pier = {
  id: 'pier', puddles: { n: 10, rects: [[-100, -29, 100, -13], [55, -85, 95, -58], [-100, -60, 100, -32]] }, name: 'Vinegar Pier', place: 'Boardwalk & pier', surface: 'asphalt',
  blurb: 'Sunset on the boardwalk. Shops, a wooden roller coaster, bumper cars, and a pier on stilts with rails that snap. The ocean is not a wall: shove somebody off the end and they go swimming. So will you, if the fireboat’s water cannon catches you broadside.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#e88a6a'); S.fog = new THREE.Fog('#e89a7a', 120, 470); // far enough to see across the bay to the headlands
    sky(g, { top: '#2a2060', top2: '#5a3a80', mid: '#e8707a', bot: '#ffc488', ground: '#e89a7a', dir: V(-.2, .14, 1), body: 'sun', bodySize: 70, bodyColor: '#ffb070', glowInner: 'rgba(255,190,120,1)', glowOuter: 'rgba(255,110,90,.4)', stars: 150,
      clouds: { n: 26, lit: '#ffc0a0', shade: '#8a4a7a', rim: 'rgba(255,230,180,1)', el: [.04, .35] }, birds: 'gulls' });
    g.add(new THREE.HemisphereLight('#ffd0b0', '#3a3a5a', 1.15));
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
    const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#4a4448'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#544e52', '#3e383c', '#5e585a'], 2); });
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(30, 16);
    const land = new THREE.Mesh(new THREE.PlaneGeometry(240, 130), toon('#fff', { map: asph })); land.rotation.x = -Math.PI / 2; land.position.set(0, 0, SHORE - 65); land.receiveShadow = true; g.add(land);
    const planks = paint(512, 512, (c, w, h) => {
      for (let y = 0; y < h; y += 32) { c.fillStyle = ['#b08a5a', '#a27e50', '#b89464', '#9c7848'][(y / 32) % 4]; c.fillRect(0, y, w, 31); c.fillStyle = '#5a4028'; c.fillRect(0, y + 30, w, 2);
        const off = (y * 7) % w; c.fillRect(off, y, 2, 31); c.fillRect((off + w / 2) % w, y, 2, 31); }
      speckle(c, w, h, 3000, ['rgba(60,40,20,.25)', 'rgba(255,240,210,.12)'], 2); grime(c, w, h, 400, .15);
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    const bw = planks.clone(); bw.repeat.set(220 / 8, 22 / 8); bw.needsUpdate = true; decal(g, 220, 22, bw, 0, SHORE - 11, 0, .02);
    // the street behind the shops, with a crosswalk at the plaza
    const street = paint(1024, 128, (c, w, h) => { c.fillStyle = '#2f2f35'; c.fillRect(0, 0, w, h); speckle(c, w, h, 4000, ['#3a3a40', '#26262b'], 2); c.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 40) c.fillRect(x, h / 2 - 2, 22, 4); c.fillStyle = '#eee'; for (let k = 0; k < 8; k++) c.fillRect(w / 2 - 50 + k * 13, 8, 7, h - 16); });
    decal(g, 220, 18, street, 0, -21, 0, .02);
    // the water: a big sheet that heaves on a slow swell, wavelets on top, the sunset in it, and foam slapping the
    // seawall and wrapping round every piling (waterkit.js)
    const pilings = []; for (let z = SHORE + 2; z <= 70; z += 5) pilings.push([-8.6, z], [8.6, z], [0, z]); for (let x = -23.5; x <= 23.5; x += 4.7) pilings.push([x, 70.6], [x, 83.6], [x, 77]);
    const depth = bedTexture({ bed: (x, z) => coastY(x, z), y: WATER_Y, rect: [-420, SHORE - 4, 420, 300], res: 1024, max: 12, foam: pilings.map(([x, z]) => [x, z, 1.3]) });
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
    const xs = [-88, -70, -52, -34, 34, 52, 70, 88];
    const order = [0, 2, 4, 6, 1, 3, 5, 7];
    xs.forEach((x, k) => shop(g, x, -4, order[k]));
    // ---------- boardwalk furniture ----------
    for (let x = -94; x <= 94; x += 14) { if (Math.abs(x) < 14) continue; P.lampPost(g, x, SHORE - 2, Math.PI, 6); }
    for (let x = -90; x <= 90; x += 18) { if (Math.abs(x) < 16) continue; P.bench(g, x + 5, SHORE - 3.2, 0); }
    for (const x of [-80, -45, -20, 20, 45, 80]) viewer(g, x, SHORE - 1.4, 0);
    for (const x of [-62, -28, 26, 61, 94]) P.trashCan(g, x, 4);
    P.hydrant(g, -24, -9.5); P.hydrant(g, 24, -9.5); P.hydrant(g, 60, -32);
    for (const x of [-43, -61, 43, 79]) { P.oilDrum(g, x, -9, { kind: pick(['fuel', 'oil', 'water']) }); }
    for (const x of [-79, 61]) P.propaneTank(g, x, -9.5);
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
      const trk = new THREE.Group(); g.add(trk);
      for (let k = 0; k < N; k++) {
        const p0 = pt(k), p1 = pt(k + 1), mid = p0.clone().lerp(p1, .5), len = p0.distanceTo(p1);
        const seg = new THREE.Group(); seg.position.copy(mid); seg.lookAt(p1); trk.add(seg);
        for (const s of [-.55, .55]) seg.add(PO(new THREE.Mesh(new Box(.12, .12, len + .05), rail), { position: V(s, .1, 0) }));
        seg.add(new THREE.Mesh(new Box(1.6, .14, .3), tie));
        seg.add(PO(new THREE.Mesh(new Box(1.8, .3, len + .05), wood), { position: V(0, -.25, 0) }));
        if (k % 3 === 0) { // a bent: two legs and a cross brace, down to the ground
          const right = V(0, 0, 1).applyQuaternion(seg.quaternion).cross(V(0, 1, 0)).normalize(), h = p0.y - .4;
          const bent = new THREE.Group(); bent.position.set(p0.x, 0, p0.z); bent.lookAt(p0.x + right.x, 0, p0.z + right.z); g.add(bent);
          for (const s of [-1.1, 1.1]) bent.add(PO(new THREE.Mesh(new Box(.25, h, .25), wood), { position: V(0, h / 2, s) }));
          const br = new THREE.Mesh(new Box(.12, Math.hypot(h, 2.2), .12), wood); br.position.set(0, h / 2, 0); br.rotation.x = Math.atan2(2.2, h); bent.add(br);
          bent.traverse(m => m.isMesh && (m.castShadow = true));
          g.solid(null, [[.2, h / 2, .2, V(0, h / 2, -1.1)], [.2, h / 2, .2, V(0, h / 2, 1.1)]], { pos: bent.position, quat: bent.quaternion });
        }
      }
      trk.traverse(m => m.isMesh && (m.castShadow = true));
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
      for (const [px, pz] of [[-W2, -D2], [W2, -D2], [-W2, D2], [W2, D2], [0, -D2], [0, D2]]) block(g, .4, 4.6, .4, post, cx + px, 0, cz + pz, 0, { outline: .02 });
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
    for (let z = 36; z < 68; z += 10) { P.bench(g, -6.8, z, Math.PI / 2); P.bench(g, 6.8, z + 5, -Math.PI / 2); }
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
    boundsFence(g, g.bounds, '#bbb', [1]);
    pierBackdrop(g, land);

    g.spawns = [{ pos: V(-60, 0, 18), yaw: Math.PI / 2 }, { pos: V(60, 0, 18), yaw: -Math.PI / 2 }, { pos: V(-30, 0, -20), yaw: Math.PI / 2 }, { pos: V(30, 0, -20), yaw: -Math.PI / 2 },
      { pos: V(0, 0, -40), yaw: 0 }, { pos: V(85, 0, -40), yaw: Math.PI }, { pos: V(-90, 0, -40), yaw: 0 }, { pos: V(0, 0, 45), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, 78) }, { kind: 'oil', pos: V(-50, 0, -60) }, { kind: 'oil', pos: V(80, 0, -20) }, { kind: 'oil', pos: V(-80, 0, 15) },
      { kind: 'ammo', pos: V(42, .22, -58 + 4) }, { kind: 'ammo', pos: V(80, 0, 15) }, { kind: 'ammo', pos: V(4, 0, -56) }, { kind: 'ammo', pos: V(0, 0, 55) }, { kind: 'ammo', pos: V(-24, 0, -20) }];
    fireboat(g, { shore: SHORE, waterY: WATER_Y, onDeck: onPier });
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
