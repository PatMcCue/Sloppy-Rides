// CRINKLE CUT COMMONS: a dying 1980s shopping mall on a rainy December night. Half the stores are
// closing, the fountain still runs, the holiday tree is up anyway. A huge wet parking lot with light
// poles to knock down and carts to send flying, a two-level parking garage to drive up onto, a
// Christmas-tree lot, an inflatable snowman, a bus stop, and rain.
import { dressBlock } from '../architecture.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { cartStampede } from './setpieces.js';
import { sky, precip } from './sky.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, decal, boundsFence, keyLight, followLight, wear } from './lkit.js';
import { topple, dumpster } from './school.js';
import { building } from './buildings.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const FRONT = -60;            // the mall's storefront line (z)
const DECK_Y = 5.2;           // parking garage upper deck height
const STORES = [ // name, what they sell, sign color, state
  ['SALT & BATTER', 'FISH · CHIPS · REGRET', '#1f6fb0', 'open'], ['SOLE PROPRIETOR', 'SHOES FOR ONE', '#7a3a8a', 'closing'],
  ['WIRED & TIRED', 'ELECTRONICS · REPAIRS', '#2a9a6a', 'open'], ['THE GRAVY BOAT', 'NAUTICAL GIFTS', '#c4161c', 'lease'],
  ['MALL-RAT RECORDS', 'VINYL · TAPES · POSTERS', '#e8a020', 'open'], ['PRETZEL LOGIC', 'TWISTED SINCE 1983', '#a0522d', 'open'],
  ['CANDLE BARN', 'IT SMELLS LIKE THAT', '#d06a8a', 'closing'], ['FLASH! PORTRAITS', 'FEATHERED HAIR WELCOME', '#5ac8c8', 'lease'],
  ['SPACE MUTT ARCADE', 'TOKENS 4 FOR $1', '#ff4fa3', 'open'], ['SANTA (ON BREAK)', 'BACK IN 15 MIN', '#c4161c', 'open'],
];

function storefronts() { // one long texture: ten shopfronts, a sign band each, lit (or dead) windows
  const n = STORES.length;
  return paint(2048, 256, (c, w, h) => {
    const sw = w / n;
    STORES.forEach(([name, sub, col, state], i) => {
      const x = i * sw;
      c.fillStyle = i % 2 ? '#d8cdb8' : '#cfc2aa'; c.fillRect(x, 0, sw, h);
      c.fillStyle = '#3a3238'; c.fillRect(x, 0, sw, h * .3); // sign band
      const dead = state === 'lease';
      words(c, name, x + sw / 2, h * .12, name.length > 13 ? 15 : 18, dead ? '#5a5258' : col, dead ? null : '#fff');
      c.font = '700 9px Rubik, Arial'; c.fillStyle = dead ? '#5a5258' : '#f4ecd2'; c.textAlign = 'center'; c.fillText(sub, x + sw / 2, h * .25);
      // the window
      const wx = x + 8, wy = h * .38, ww = sw - 16, wh = h * .56;
      c.fillStyle = dead ? '#1a1a20' : '#ffe8b0'; c.fillRect(wx, wy, ww, wh);
      if (!dead) { const gr = c.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,160,80,.2)'); c.fillStyle = gr; c.fillRect(wx, wy, ww, wh);
        c.fillStyle = 'rgba(60,40,40,.55)'; for (let k = 0; k < 4; k++) c.fillRect(wx + 10 + k * (ww - 20) / 4, wy + wh * (.45 + (k % 2) * .1), (ww - 20) / 5, wh * .55); } // stuff on display
      c.fillStyle = '#2a2428'; c.fillRect(wx + ww * .42, wy + wh * .2, ww * .16, wh * .8); // door
      c.strokeStyle = '#8a8890'; c.lineWidth = 3; c.strokeRect(wx, wy, ww, wh);
      if (state === 'closing') { c.save(); c.translate(wx + ww / 2, wy + wh * .3); c.rotate(-.12); c.fillStyle = '#ffd84a'; c.fillRect(-ww * .42, -9, ww * .84, 18); c.font = '900 11px Bungee, Impact'; c.fillStyle = '#c4161c'; c.fillText('STORE CLOSING · EVERYTHING MUST GO', 0, 4); c.restore(); }
      if (dead) { c.fillStyle = '#f4ecd2'; c.fillRect(wx + ww * .2, wy + wh * .3, ww * .6, wh * .3); c.font = '900 14px Bungee, Impact'; c.fillStyle = '#c4161c'; c.fillText('FOR LEASE', wx + ww / 2, wy + wh * .47); c.font = '700 8px Rubik'; c.fillStyle = '#333'; c.fillText('CALL DALE', wx + ww / 2, wy + wh * .56); }
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + sw - 2, 0, 2, h); // pilaster shadow
    });
    grime(c, w, h, 2500, .12);
  });
}

function shoppingCart(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const wire = chrome(), red = toon('#c4161c');
  const basket = PO(new THREE.Mesh(new Box(.6, .45, .9), new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: .8, roughness: .3, wireframe: true })), 0, .72, 0);
  const floor = PO(new THREE.Mesh(new Box(.58, .03, .88), wire), 0, .5, 0);
  const handle = PO(new THREE.Mesh(new Cyl(.025, .025, .62, 6).rotateZ(Math.PI / 2), red), 0, 1.02, -.5);
  const frame = PO(new THREE.Mesh(new Box(.5, .04, .9), wire), 0, .18, 0);
  grp.add(basket, floor, handle, frame);
  for (const [sx, sz] of [[-.22, .38], [.22, .38], [-.22, -.38], [.22, -.38]]) grp.add(PO(new THREE.Mesh(new Cyl(.06, .06, .05, 8).rotateZ(Math.PI / 2), toon('#222')), sx, .06, sz));
  grp.traverse(m => m.isMesh && (m.castShadow = true)); g.add(grp);
  const b = new CANNON.Body({ mass: 14, material: g.mats.prop, linearDamping: .15, angularDamping: .3 });
  b.addShape(new CANNON.Box(new CANNON.Vec3(.3, .45, .45)), new CANNON.Vec3(0, .55, 0)); b.position.set(x, 0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true;
  g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 999, name: 'Shopping cart', points: 10, size: .5, centerOff: V(0, .5, 0) });
}
function cartCorral(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const m = chrome();
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, 5).rotateX(Math.PI / 2), m), s * .55, .9, 0));
  for (const zz of [-2.4, 2.4]) for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, .9), m), s * .55, .45, zz));
  const sg = paint(256, 128, (c, w, h) => { c.fillStyle = '#1f6fb0'; c.fillRect(0, 0, w, h); words(c, 'CART RETURN', w / 2, h * .35, 26, '#fff'); c.font = '700 15px Rubik'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('THANK YOU FOR NOT', w / 2, h * .68); c.fillText('RAMMING THE CARTS', w / 2, h * .85); });
  grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.2, .6), toon('#fff', { map: sg, side: THREE.DoubleSide })), 0, 1.5, 2.45));
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  topple(g, grp, .6, .5, 2.5, { name: 'Cart corral', points: 60, release: { mass: 60 } });
  for (let k = 0; k < 3; k++) if (Math.random() < .7) shoppingCart(g, x + (Math.random() - .5) * .2, z - 1.2 + k * 1, yaw);
}
function xmasTree(g, x, z, s = 1, lights = true) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const green = toon('#1e5a32', { vc: true });
  for (let k = 0; k < 3; k++) grp.add(PO(new THREE.Mesh(pineTier((1.3 - k * .3) * s, 1.6 * s), green), 0, (1 + k * .8) * s, 0));
  grp.add(PO(new THREE.Mesh(new Cyl(.12 * s, .14 * s, .6 * s, 6), toon('#4a3020')), 0, .3 * s, 0));
  if (lights) { const cols = ['#ff3a3a', '#ffd84a', '#3aff7a', '#4aa8ff', '#ff6af0']; for (let i = 0; i < 16; i++) { const a = i * 2.4, y = (.6 + (i / 16) * 2.2) * s, r = (1.25 - (i / 16) * .95) * s;
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(pick(cols)).multiplyScalar(2.5) }); m.userData.noBake = true; grp.add(PO(new THREE.Mesh(new Ball(.07 * s, 5, 4), m), Math.cos(a) * r, y, Math.sin(a) * r)); } }
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  return topple(g, grp, .7 * s, 1.4 * s, .7 * s, { name: 'Christmas tree', points: 30, release: { mass: 25 * s }, onRelease() { sfx.treeFall(grp.position, .45 * s); } });
}

export const mall = {
  id: 'mall', name: 'Crinkle Cut Commons', place: 'Shopping mall', surface: 'asphalt', song: 'mall',
  puddles: { n: 26, rects: [[-55, -36, 100, 70], [-100, 56, 100, 84]], size: [2, 5] },
  blurb: 'A dead mall in the December rain. Knock down the lot lights, launch the shopping carts, climb the parking garage, flatten the Christmas-tree lot, and leave the fountain alone (you won\'t). When the PA chimes, get clear of the doors: Black Friday carts.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#141824'); S.fog = new THREE.Fog('#232838', 60, 240);
    sky(g, { top: '#0a0c16', top2: '#141826', mid: '#2a2a3a', bot: '#5a4a48', ground: '#232838', dir: V(.3, .7, .5), stars: 0,
      clouds: { n: 40, lit: '#4a4a5a', shade: '#1c1e2a', rim: 'rgba(255,190,140,.35)', el: [.03, .5], opacity: .95, drift: .007 }, birds: null });
    g.add(new THREE.HemisphereLight('#8a90b0', '#3a2a22', .85));
    keyLight(g, '#ffd0a0', 1.1, V(.3, 1, .5), 50); // sodium-light glow standing in for the moon
    g.bounds = { x: 104, z: 88 };

    // ---------- ground: wet asphalt, painted stalls, a road along the south ----------
    const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#26262c'; c.fillRect(0, 0, w, h); speckle(c, w, h, 6000, ['#30303a', '#1c1c22', '#3a3a44'], 2); for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(10,10,12,.6)'; c.lineWidth = 1.5; c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 6; k++) c.lineTo(x += rnd(-20, 20), y += rnd(-20, 20)); c.stroke(); } });
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(50, 50);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: asph, roughness: .55, metalness: .25, envMapIntensity: .8 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    wear(g, 226, 194, { dark: '#000', light: '#5a5a66', patches: 70, tracks: 22, stains: 60, cracks: 140, strength: 1.4 }); // oil under every space, frost heave cracks
    const ROWS = [-26, -6, 14, 34, 54];
    const lot = paint(2048, 1536, (c, w, h) => { // stalls: x -60..100, z -40..70 (160 x 110 m)
      const ppm = w / 160, X = x => (x + 60) * ppm, Z = z => (z + 40) * ppm; c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(240,240,230,.8)';
      for (const r of ROWS) for (let x = -56; x <= 96; x += 2.8) { c.fillRect(X(x), Z(r - 5.5), 3, 5 * ppm); c.fillRect(X(x), Z(r + .5), 3, 5 * ppm); }
      c.fillStyle = 'rgba(242,194,48,.85)'; for (const r of ROWS) c.fillRect(X(-56), Z(r) - 2, 152 * ppm, 4);
      c.save(); c.translate(X(20), Z(-36)); words(c, 'FIRE LANE · NO PARKING · NO DERBIES', 0, 0, 2 * ppm, 'rgba(255,90,70,.85)'); c.restore();
      for (const [x, z] of [[-40, 4], [60, 24], [20, 44]]) { c.save(); c.translate(X(x), Z(z)); words(c, '→', 0, 0, 4 * ppm, 'rgba(255,255,255,.7)'); c.restore(); }
    });
    decal(g, 160, 110, lot, 20, 15, 0, .02, { transparent: true });
    const road = paint(1024, 128, (c, w, h) => { c.fillStyle = '#2a2a30'; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['#34343a', '#202024'], 2); c.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 40) c.fillRect(x, h / 2 - 2, 24, 4); c.fillStyle = '#ddd'; c.fillRect(0, 4, w, 3); c.fillRect(0, h - 7, w, 3); });
    decal(g, 220, 12, road, 0, 80, 0, .018);

    // ---------- the mall ----------

    const wallM = toon('#c8bca6'), roofM = toon('#5a5458'), backM = toon('#8a8070');
    // two wings either side of the atrium: ten real shops, and you can drive into every one of them
    const THEME = { 'SALT & BATTER': 'arcadeFood', 'SOLE PROPRIETOR': 'shoes', 'WIRED & TIRED': 'electronics', 'MALL-RAT RECORDS': 'records', 'PRETZEL LOGIC': 'arcadeFood', 'CANDLE BARN': 'candles', 'FLASH! PORTRAITS': 'portraits', 'SPACE MUTT ARCADE': 'arcade', 'SANTA (ON BREAK)': 'santa' };
    const shops = STORES.map(([name, sub, col, state]) => ({ name, sub, col, state, theme: THEME[name] }));
    for (const [x0, x1, k] of [[-62, -10, 0], [10, 62, 5]]) building(g, { x: (x0 + x1) / 2, z: FRONT - 13, w: x1 - x0, d: 26, floors: 1, wall: 'stucco', color: '#c8bca6', trim: '#ece2d0', roof: '#5a5458', shops: shops.slice(k, k + 5), lit: .5, sideWindows: false, cornice: true, antenna: false });
    // anchor stores at each end
    const anchor = (x, name, sub, col) => {
      const t = paint(1024, 512, (c, w, h) => { c.fillStyle = '#e8dcc8'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.fillRect(0, h * .78, w, h * .22);
        words(c, name, w / 2, h * .28, 110, col, '#fff'); c.font = '700 34px Rubik, Arial'; c.fillStyle = '#3a3238'; c.textAlign = 'center'; c.fillText(sub, w / 2, h * .48);
        c.fillStyle = '#2a2428'; for (let k = 0; k < 3; k++) c.fillRect(w * (.32 + k * .13), h * .6, w * .1, h * .4); grime(c, w, h, 1500, .14); });
      dressBlock(block(g, 36, 15, 34, [wallM, wallM, roofM, roofM, toon('#fff', { map: t }), backM], x, 0, FRONT - 15, 0, { outline: .06 }), { w: 36, h: 15, d: 34, wall: '#d8ccb6', trim: col, faces: ['+x', '-x'], pil: [.25, .5, .75], canopy: { u0: .29, u1: .71, y: 6.3, depth: 3.2, color: col } });
    };
    anchor(-81, "FRYER'S", 'DEPARTMENT STORE · EST. 1979 · 70% OFF EVERYTHING', '#1c2f55');
    anchor(81, 'SPUDPLEX 8', 'NOW SHOWING: ATTACK OF THE 50 FT FRY (STILL)', '#c4161c');
    // the glass atrium in the middle, with the mall's name in neon on top
    {
      const glass = new THREE.MeshStandardMaterial({ color: '#6a8aa0', metalness: .6, roughness: .1, transparent: true, opacity: .55, emissive: '#ffcf8a', emissiveIntensity: .35 });
      block(g, 20, 13, 16, [glass, glass, toon('#4a5058'), roofM, glass, glass], 0, 0, FRONT - 6, 0, { outline: .05 });
      for (let x = -10; x <= 10; x += 4) block(g, .3, 13, .3, toon('#d8d8dc'), x, 0, FRONT + 2.05, 0, { outline: 0, solid: false });
      for (const y of [4.3, 8.6]) block(g, 20.4, .3, .3, toon('#d8d8dc'), 0, y, FRONT + 2.05, 0, { outline: 0, solid: false });
      const neonT = paint(1024, 160, (c, w, h) => { c.clearRect(0, 0, w, h); c.shadowColor = '#ff4fa3'; c.shadowBlur = 18; words(c, 'CRINKLE CUT COMMONS', w / 2, h / 2, 78, '#ffd0ec', '#ff4fa3'); });
      const neonM = new THREE.MeshBasicMaterial({ map: neonT, transparent: true, color: new THREE.Color('#fff').multiplyScalar(2.2), side: THREE.DoubleSide }); neonM.userData.noBake = true;
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(24, 3.8), neonM), 0, 15, FRONT + 2.2)); g.neon = neonM;
      // a big fake skylight glow inside
      const inside = new THREE.PointLight('#ffcf8a', 40, 30, 1.6); inside.position.set(0, 6, FRONT - 2); g.add(inside);
    }
    // the roofline behind: HVAC boxes and a water tank, so the silhouette isn't a shoebox
    for (let i = 0; i < 8; i++) block(g, rnd(2, 4), rnd(1.2, 2.2), rnd(2, 3), toon('#8a8a90'), rnd(-60, 60), 9, FRONT - rnd(6, 22), 0, { outline: .02, solid: false });
    for (const x of [-100, 100]) block(g, 10, 10, 30, wallM, x * 1.0 + (x < 0 ? -4 : 4), 0, FRONT - 15, 0, { outline: .03 }); // walls the lot off at the ends

    // ---------- the plaza: fountain, holiday tree, benches, planters ----------
    {
      const rim = new THREE.Mesh(new Cyl(5, 5.3, .8, 28, 1, true), toon('#b8ac98')); rim.position.set(0, .4, -46); addOutline(rim, .03); g.add(rim);
      g.solid(null, Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [.4, .4, 1.4, V(Math.cos(a) * 5, .4, Math.sin(a) * 5), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)]; }), { pos: V(0, 0, -46), quat: new THREE.Quaternion() });
      const water = new THREE.Mesh(new THREE.CircleGeometry(4.9, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a5a7a', metalness: .5, roughness: .1, emissive: '#1a4a6a', emissiveIntensity: .6 })); water.position.set(0, .55, -46); g.add(water);
      const tier = new THREE.Mesh(new Cyl(1.6, .5, 1.8, 18), toon('#b8ac98')); tier.position.set(0, .9, -46); addOutline(tier, .02); g.add(tier);
      g.fountain = V(0, 1.9, -46);
      for (let i = 0; i < 6; i++) P.bench(g, Math.cos(i / 6 * Math.PI * 2 + .3) * 9, -46 + Math.sin(i / 6 * Math.PI * 2 + .3) * 7, -(i / 6 * Math.PI * 2 + .3) - Math.PI / 2);
      xmasTree(g, 16, -48, 3.2); xmasTree(g, -16, -48, 2.4);
      for (const x of [-26, 26]) for (const z of [-52, -42]) { block(g, 2.4, .8, 2.4, toon('#8a7a68'), x, 0, z, 0, { outline: .02 }); xmasTree(g, x, z, .8, false); }
      // a giant inflatable snowman, tethered and wobbling
      const sm = new THREE.Group(); sm.position.set(-38, 0, -46); const white = toon('#f4f4fa');
      sm.add(PO(new THREE.Mesh(new Ball(2.2, 16, 12), white), 0, 2.1, 0), PO(new THREE.Mesh(new Ball(1.6, 16, 12), white), 0, 5.2, 0), PO(new THREE.Mesh(new Ball(1.1, 16, 12), white), 0, 7.4, 0));
      sm.add(PO(new THREE.Mesh(new Cyl(.75, .75, 1.1, 14), toon('#111')), 0, 8.7, 0), PO(new THREE.Mesh(new Cyl(1.1, 1.1, .1, 14), toon('#111')), 0, 8.2, 0));
      sm.add(PO(new THREE.Mesh(new Cone(.18, .9, 8).rotateX(Math.PI / 2), toon('#ff7a1a')), 0, 7.4, 1.4));
      for (const s of [-1, 1]) sm.add(PO(new THREE.Mesh(new Ball(.12, 6, 4), toon('#111')), s * .35, 7.7, .98));
      sm.add(PO(new THREE.Mesh(new THREE.TorusGeometry(1.25, .25, 8, 20).rotateX(Math.PI / 2), toon('#c4161c')), 0, 6.5, 0));
      sm.traverse(o => o.isMesh && (o.castShadow = true)); g.snowman = sm;
      topple(g, sm, 1.8, 4.2, 1.8, { name: 'Inflatable snowman', points: 400, release: { mass: 30 }, onRelease() { g.say('Frosty has left the building.'); sfx.splash(sm.position); } });
    }

    // ---------- the lot: light poles in the islands, carts, corrals, parked cars ----------
    const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#d06a2a', '#9aa0a8'];
    for (const r of ROWS) {
      for (let x = -40; x <= 96; x += 34) P.lampPost(g, x, r, ((x + 40) / 34) % 2 ? 0 : Math.PI, 9);
      for (let k = 0; k < 54; k++) { const x = -54.6 + k * 2.8; if (x < -48 && r > 30) continue; if (Math.random() < .2) P.junkCar(g, x, r + (Math.random() < .5 ? -3 : 3.2), (Math.random() < .5 ? 0 : Math.PI) + rnd(-.06, .06), pick(cols)); }
    }
    for (const [x, z] of [[-20, -6], [30, 14], [70, -26], [10, 34], [58, 54]]) cartCorral(g, x, z, Math.PI / 2);
    for (let i = 0; i < 14; i++) shoppingCart(g, rnd(-50, 96), rnd(-36, 66), rnd(0, 6.3));
    for (let i = 0; i < 6; i++) P.trashCan(g, rnd(-50, 50), FRONT + 4.5);
    P.hydrant(g, -46, -38); P.hydrant(g, 46, -38); P.hydrant(g, 90, 40);
    dumpster(g, 96, -52, -Math.PI / 2, 'CRINKLE CUT COMMONS'); dumpster(g, -96, -36, Math.PI / 2, 'FRYER\'S DEPT STORE');
    for (let k = 0; k < 6; k++) P.cone(g, 34 + k * 3, -36);
    // a mall-security golf cart, abandoned mid-patrol
    { const gc = new THREE.Group(); gc.position.set(48, 0, -40); gc.rotation.y = .6;
      gc.add(PO(new THREE.Mesh(new Box(1.3, .7, 2.4), toon('#f4f4f0')), 0, .6, 0), PO(new THREE.Mesh(new Box(1.3, .08, 1.8), toon('#222')), 0, 2, -.2));
      for (const s of [-1, 1]) for (const z of [-.8, .6]) gc.add(PO(new THREE.Mesh(new Cyl(.04, .04, 1.2), chrome()), s * .6, 1.4, z));
      const st = paint(256, 64, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); words(c, 'MALL SECURITY', w / 2, h / 2, 26, '#1c2f55'); });
      for (const s of [-1, 1]) { const p = PO(new THREE.Mesh(new THREE.PlaneGeometry(2, .5), toon('#fff', { map: st })), s * .66, .65, 0); p.rotation.y = s * Math.PI / 2; gc.add(p); }
      const bar = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa020').multiplyScalar(3) }); bar.userData.noBake = true; gc.add(PO(new THREE.Mesh(new Box(.8, .12, .2), bar), 0, 2.1, -.2));
      gc.traverse(o => o.isMesh && (o.castShadow = true));
      topple(g, gc, .7, .9, 1.2, { name: 'Security cart', points: 250, release: { mass: 280 }, onRelease() { g.say('Mall security has been neutralized.'); } }); }

    // ---------- parking garage: two levels, a ramp up the east side, parapets, columns ----------
    {
      const gx = -76, gz = 26, W = 40, D = 46, conc = toon('#9a9690'), concDark = toon('#6a6660');
      const deck = block(g, W, .6, D, [conc, conc, toon('#5a5a60'), concDark, conc, conc], gx, DECK_Y - .6, gz, 0, { outline: .04 });
      for (let x = gx - W / 2 + 3; x <= gx + W / 2 - 3; x += 8.5) for (let z = gz - D / 2 + 3; z <= gz + D / 2 - 3; z += 10) block(g, .8, DECK_Y - .6, .8, concDark, x, 0, z, 0, { outline: .02 });
      // the ramp: from the lot, heading north up the east edge, onto the deck
      rampAt(g, gx + W / 2 + 4, 0, gz + D / 2 + 6, Math.PI, 30, 7.5, DECK_Y, toon('#7a7670'), { rails: toon('#f2c230') });
      // parapets with gaps at the ramp's top and a kicker on the west edge to jump off
      block(g, W, 1, .4, conc, gx, DECK_Y, gz - D / 2 + .2, 0, { outline: .02 });
      block(g, .4, 1, D, conc, gx - W / 2 + .2, DECK_Y, gz, 0, { outline: .02 });
      block(g, W - 8, 1, .4, conc, gx - 4, DECK_Y, gz + D / 2 - .2, 0, { outline: .02 });
      // east parapet, open where the landing at the ramp's top joins the deck (z 28-40)
      block(g, .4, 1, 25, conc, gx + W / 2 - .2, DECK_Y, gz - D / 2 + 12.5, 0, { outline: .02 });
      block(g, .4, 1, 9, conc, gx + W / 2 - .2, DECK_Y, gz + D / 2 - 4.5, 0, { outline: .02 });
      // the landing: a flat slab level with the deck where the ramp tops out, so you roll straight onto level 2 and turn
      // in. Its far (north) end is open: hold the throttle and you still sail off the top.
      { const lx = gx + W / 2 + 4, z1 = gz + D / 2 - 9 + .25, z0 = z1 - 12.2;
        block(g, 8, .6, z1 - z0, [conc, conc, toon('#5a5a60'), concDark, conc, conc], lx, DECK_Y - .6, (z0 + z1) / 2, 0, { outline: .04 });
        for (const z of [z0 + 1.5, z1 - 2]) block(g, .8, DECK_Y - .6, .8, concDark, lx + 3, 0, z, 0, { outline: .02 });
        // the ramp's yellow kerb carries on along the outer edge
        block(g, .35, .7, z1 - z0, toon('#f2c230'), lx + 3.75 - .18, DECK_Y, (z0 + z1) / 2, 0, { outline: .03 }); }
      const gs = paint(512, 128, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); words(c, 'PARKING · LEVEL 2', w / 2, h * .4, 44, '#fff'); c.font = '700 20px Rubik'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('CLEARANCE 7\'2" · NO LOITERING · NO JUMPING', w / 2, h * .8); });
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(8, 2), toon('#fff', { map: gs, side: THREE.DoubleSide })), gx + W / 2 + 4, DECK_Y + 3.2, gz + D / 2 + 22));
      // stuff on the top deck: cars, cones, a lamp or two, the best health pickup in the level
      for (let k = 0; k < 6; k++) if (Math.random() < .55) P.junkCar(g, gx - W / 2 + 4 + k * 5.5, gz - D / 2 + 4, 0, pick(cols));
      g.onDeck = []; for (const [x, z] of [[gx - 8, gz + 6], [gx + 6, gz - 4]]) { const c = P.crate(g, x, z, { y: DECK_Y }); }
      for (let k = 0; k < 4; k++) P.cone(g, gx - 10 + k * 5, gz + 12);
      // under the deck: dark, a couple of cars, a flickering tube light
      for (let k = 0; k < 4; k++) if (Math.random() < .6) P.junkCar(g, gx - 14 + k * 8, gz + 8, Math.PI / 2, pick(cols));
    }

    // ---------- Christmas-tree lot (east), with a trailer and string lights ----------
    {
      const lx = 82, lz = 58;
      for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) xmasTree(g, lx - 12 + k * 3.2 + rnd(-.4, .4), lz - 8 + i * 3.4, rnd(.9, 1.3), false);
      const sign = paint(512, 192, (c, w, h) => { c.fillStyle = '#f4ecd2'; c.fillRect(0, 0, w, h); words(c, 'TREES', w / 2, h * .3, 60, '#1e5a32', '#c4161c'); c.font = '900 40px "Permanent Marker", cursive'; c.fillStyle = '#c4161c'; c.textAlign = 'center'; c.fillText('$29 · CASH · NO REFUNDS', w / 2, h * .72); grime(c, w, h, 300, .2); });
      { // the lot's hand-painted sign on two 2x4s: plywood, so a truck goes straight through it in a shower of splinters
        const sg = new THREE.Group(); sg.position.set(lx - 2, 0, lz - 12.5); sg.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(5, 1.9), toon('#fff', { map: sign, side: THREE.DoubleSide })), 0, 2.8, 0));
        for (const s of [-1, 1]) sg.add(PO(new THREE.Mesh(new Box(.2, 3.75, .2), toon('#5a4030')), s * 2.2, 1.875, -.12));
        topple(g, sg, 2.5, 1.85, .15, { name: 'Tree lot sign', points: 40, mat: 'wood', tree: false, release: { mass: 40 } });
      }
      block(g, 7, 3, 2.6, [toon('#d8d0c0'), toon('#d8d0c0'), toon('#aaa'), toon('#333'), toon('#c4161c'), toon('#d8d0c0')], lx + 10, .4, lz + 6, 0, { outline: .03 }); // the trailer
      const bulbs = ['#ff3a3a', '#ffd84a', '#3aff7a', '#4aa8ff'].map(cc => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(cc).multiplyScalar(2.6) }); m.userData.noBake = true; return m; });
      const string = new THREE.Group(); g.add(string); (g.noBake || (g.noBake = [])).push(string);
      for (let k = 0; k < 40; k++) { const t = k / 39, x = lx - 14 + t * 28, y = 3.4 - Math.sin(t * Math.PI * 4) ** 2 * .6; string.add(PO(new THREE.Mesh(new Ball(.1, 5, 4), bulbs[k % 4]), x, y, lz - 10.5)); }
      // the string of lights hangs off three 2x4s: knock one out and the whole string comes down, popping as it goes
      let down = false;
      for (const x of [lx - 14, lx, lx + 14]) { const post = PO(new THREE.Mesh(new Box(.2, 3.6, .2), toon('#5a4030')), x, 1.8, lz - 10.5); g.add(post);
        P.snapOff(g, [post], { x, z: lz - 10.5, r: .35, name: 'Light pole', points: 20, mass: 8, onSnap(t, sp, dir) {
          if (down) return; down = true; string.visible = false;
          for (let k = 0; k < 8; k++) P.glassBurst(g, V(lx - 14 + k * 4, 3.2, lz - 10.5), 4, .3, dir);
        } }); }
    }

    // ---------- bus stop on the road, and the mall's pylon sign ----------
    {
      const bs = new THREE.Group(); bs.position.set(-30, 0, 76);
      const glass = new THREE.MeshStandardMaterial({ color: '#9ab8d0', transparent: true, opacity: .35, metalness: .3, roughness: .1 });
      bs.add(PO(new THREE.Mesh(new Box(5, 2.6, .06), glass), 0, 1.5, -.8), PO(new THREE.Mesh(new Box(5.4, .12, 2), toon('#3a3a40')), 0, 2.85, 0));
      for (const s of [-1, 1]) bs.add(PO(new THREE.Mesh(new Box(.06, 2.6, 1.6), glass), s * 2.5, 1.5, 0));
      const ad = paint(256, 384, (c, w, h) => { c.fillStyle = '#ffd84a'; c.fillRect(0, 0, w, h); words(c, 'FRY', w / 2, h * .2, 80, '#c4161c'); words(c, 'HARDER', w / 2, h * .42, 50, '#c4161c'); c.font = '700 20px Rubik'; c.fillStyle = '#1c2f55'; c.textAlign = 'center'; c.fillText('COUNTY DEMOLITION', w / 2, h * .7); c.fillText('DERBY · SAT 7PM', w / 2, h * .78); });
      bs.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.1), new THREE.MeshBasicMaterial({ map: ad, color: new THREE.Color('#fff').multiplyScalar(1.4) })), 2.45, 1.5, 0)); bs.children.at(-1).rotation.y = -Math.PI / 2;
      bs.add(PO(new THREE.Mesh(new Box(3, .1, .5), toon('#5a4030')), 0, .5, -.4));
      bs.traverse(o => o.isMesh && (o.castShadow = true));
      topple(g, bs, 2.5, 1.4, .9, { name: 'Bus shelter', points: 200, release: { mass: 160 }, onRelease() { P.glassBurst(g, bs.position.clone().setY(1.5), 24, 1); g.fx.sparks(bs.position.clone().setY(1.5), 10); } });
      // pylon: every store on one sign, half the slots blank
      const py = paint(256, 1024, (c, w, h) => { c.fillStyle = '#3a3238'; c.fillRect(0, 0, w, h); c.fillStyle = '#ff4fa3'; c.fillRect(0, 0, w, h * .16); words(c, 'CRINKLE', w / 2, h * .05, 40, '#fff'); words(c, 'CUT', w / 2, h * .1, 40, '#fff');
        ["FRYER'S", 'SPUDPLEX 8', 'SALT & BATTER', '', 'MALL-RAT REC.', 'PRETZEL LOGIC', '', 'SPACE MUTT', 'NOW LEASING!'].forEach((n, i) => { const y = h * (.2 + i * .085); c.fillStyle = n ? '#f4ecd2' : '#5a5258'; c.fillRect(14, y, w - 28, h * .07); if (n) { c.font = '900 26px Bungee, Impact'; c.fillStyle = '#1c2f55'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w / 2, y + h * .035); } }); });
      const pm = new THREE.MeshBasicMaterial({ map: py, color: new THREE.Color('#fff').multiplyScalar(1.2) });
      block(g, 4, 16, 1, [toon('#3a3238'), toon('#3a3238'), toon('#3a3238'), toon('#3a3238'), pm, pm], 30, 0, 72, 0, { outline: .05 });
    }

    boundsFence(g, g.bounds, '#666', [0]);
    precip(g, { n: 1800, speed: [22, 30], len: .55, color: '#9ab0d0', opacity: .35, wind: [-1.5, .8] });

    g.spawns = [{ pos: V(20, 0, 24), yaw: Math.PI }, { pos: V(80, 0, -20), yaw: -Math.PI / 2 }, { pos: V(-40, 0, -20), yaw: Math.PI / 2 }, { pos: V(40, 0, 70), yaw: Math.PI },
      { pos: V(-50, 0, 70), yaw: Math.PI / 2 }, { pos: V(90, 0, 44), yaw: -Math.PI / 2 }, { pos: V(0, 0, -30), yaw: Math.PI }, { pos: V(60, 0, 4), yaw: 0 }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-76, DECK_Y, 26) }, { kind: 'oil', pos: V(0, 0, -36) }, { kind: 'oil', pos: V(90, 0, 4) }, { kind: 'oil', pos: V(-30, 0, 66) },
      { kind: 'ammo', pos: V(40, 0, -16) }, { kind: 'ammo', pos: V(-20, 0, 24) }, { kind: 'ammo', pos: V(70, 0, 44) }, { kind: 'ammo', pos: V(10, 0, 64) }, { kind: 'ammo', pos: V(-50, 0, -30) }];
    cartStampede(g, shoppingCart, { x: 0, z: FRONT + 2 }); // doorbuster
  },
  update(g, dt) {
    followLight(g);
    // the fountain never stops
    if (g.fountain && Math.random() < .8) for (let i = 0; i < 2; i++) g.fx.emit('water', g.fountain.clone(), { vel: V(rnd(-1.4, 1.4), rnd(4, 5.5), rnd(-1.4, 1.4)), size: .22, grow: .6, life: 1.1 });
    // the neon buzzes and drops out now and then
    if (g.neon) g.neon.color.setScalar(Math.random() < .015 ? .4 : 2.2);
  },
};
