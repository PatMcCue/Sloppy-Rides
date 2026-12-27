// CRINKLE CUT COMMONS: a dying 1980s shopping mall on a rainy December night. Half the stores are
// closing, the fountain still runs, the holiday tree is up anyway. A huge wet parking lot with light
// poles to knock down and carts to send flying, a three-level parking garage to drive up, a
// Christmas-tree lot, an inflatable snowman, a bus stop, and rain.
import { dressBlock } from '../architecture.js';
import * as THREE from 'three';
import { plantTree } from '../trees.js';
import { bed } from '../plants.js';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { cartStampede } from './setpieces.js';
import { sky, precip } from './sky.js';
import { groundPaint } from './groundpaint.js';
import { roadClosed } from './wayout.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, bump, decal, keyLight, followLight, wear } from './lkit.js';
import { topple, dumpster } from './school.js';
import { building } from './buildings.js';
import { crushable } from '../dressing.js';
import { mallGuard } from '../gags2.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const FRONT = -60;            // the mall's storefront line (z)
const FLOOR = 6.2;            // parking garage, floor to floor: level 2 at 6.2 m, the open roof (level 3) at 12.4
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
  const green = toon('#1e5a32', { vc: true, leafy: 'pine' });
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
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(240 / 8.4, 216 / 8.4); // the lot's own blacktop; past it, grass (horizons.js)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 216), new THREE.MeshStandardMaterial({ map: asph, roughness: .55, metalness: .25, envMapIntensity: .8 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    wear(g, 226, 194, { dark: '#000', light: '#5a5a66', patches: 70, tracks: 22, stains: 60, cracks: 140, strength: 1.4 }); // oil under every space, frost heave cracks
    const ROWS = [-26, -6, 14, 34, 54];
    { // stalls: x -60..100, z -40..70
      const G = groundPaint(g); for (const r of ROWS) { for (let x = r === 34 ? -19.6 : r < 40 && r > -20 ? -42 : -56; x <= 96; x += 2.8) { G.line(x, r - 5.5, x, r - .5, .2, '#f0f0e6', .8); G.line(x, r + .5, x, r + 5.5, .2, '#f0f0e6', .8); } G.line(r === 34 ? -19.6 : r < 40 && r > -20 ? -42 : -56, r, 96, r, .3, '#f2c230', .85); }
      G.words('FIRE LANE · NO PARKING · NO DERBIES', 20, -36, 2, 0, '#e8604c', .6); for (const [x, z] of [[-40, 4], [60, 24], [20, 44]]) G.words('→', x, z, 4, 0, '#fff', .7); G.done();
    }
    const road = paint(1024, 128, (c, w, h) => { c.fillStyle = '#2a2a30'; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['#34343a', '#202024'], 2); c.fillStyle = '#f2c230'; for (let x = 0; x < w; x += 40) c.fillRect(x, h / 2 - 2, 24, 4); c.fillStyle = '#ddd'; c.fillRect(0, 4, w, 3); c.fillRect(0, h - 7, w, 3); });
    decal(g, 220, 12, road, 0, 80, 0, .018); g.streetTex = road.clone(); g.streetTex.wrapS = THREE.RepeatWrapping; g.streetTex.needsUpdate = true; // runs on past both ends (horizons.js)
    for (const s of [-1, 1]) roadClosed(g, s * (g.bounds.x + 4), 80, Math.PI / 2, 12);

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
      g.solid(null, Array.from({ length: 12 }, (_, i) => { const a = i / 12 * Math.PI * 2; return [.4, .6, 1.4, V(Math.cos(a) * 5, .6, Math.sin(a) * 5) /* taller than the rim, so a bumper can't ride up and hang on it */, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)]; }), { pos: V(0, 0, -46), quat: new THREE.Quaternion() });
      const poolT = paint(256, 256, (c, w, h) => { // tiled bottom, a net of light over it, darker toward the rim, small change
        c.fillStyle = '#2f7f96'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(12,50,66,.55)'; c.lineWidth = 1; for (let k = 0; k < w; k += 9) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k, h); c.moveTo(0, k); c.lineTo(w, k); c.stroke(); }
        c.strokeStyle = 'rgba(214,250,250,.38)'; for (let i = 0; i < 90; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(7, 17); c.lineWidth = rnd(.8, 2.2); c.beginPath(); for (let k = 0; k <= 7; k++) { const a = k / 7 * 6.283, r = q * (.75 + .25 * Math.sin(k * 2.4 + i)); c[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.stroke(); }
        for (let i = 0; i < 70; i++) { c.fillStyle = pick(['#d8a848', '#c87840', '#dfe4e4']); c.beginPath(); c.arc(rnd(30, w - 30), rnd(30, h - 30), 1.6, 0, 7); c.fill(); }
        const e = c.createRadialGradient(w / 2, h / 2, w * .24, w / 2, h / 2, w * .5); e.addColorStop(0, 'rgba(6,24,40,0)'); e.addColorStop(1, 'rgba(6,24,40,.75)'); c.fillStyle = e; c.fillRect(0, 0, w, h); });
      const water = new THREE.Mesh(new THREE.CircleGeometry(4.9, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2a5a7a', metalness: .5, roughness: .1, emissive: '#6a96a8', emissiveIntensity: .5, emissiveMap: poolT })); water.position.set(0, .55, -46); g.add(water);
      const tier = new THREE.Mesh(new Cyl(1.6, .5, 1.8, 18), toon('#b8ac98')); tier.position.set(0, .9, -46); addOutline(tier, .02); g.add(tier);
      g.fountain = V(0, 1.9, -46);
      for (let i = 0; i < 6; i++) P.bench(g, Math.cos(i / 6 * Math.PI * 2 + .3) * 9, -46 + Math.sin(i / 6 * Math.PI * 2 + .3) * 7, -(i / 6 * Math.PI * 2 + .3) - Math.PI / 2);
      xmasTree(g, 16, -48, 3.2); xmasTree(g, -16, -48, 2.4);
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
      for (let x = -40; x <= 96; x += 34) if (x > -40 || r !== 34) P.lampPost(g, x, r, ((x + 40) / 34) % 2 ? 0 : Math.PI, 9);
      for (let k = 0; k < 54; k++) { const x = -54.6 + k * 2.8; if (r > 0 && x < -18 && (r < 40 || x < -48 || x > -31) || r === -6 && x < -39) continue; /* clear of the garage and its way in */ if (Math.random() < .13) P.junkCar(g, x, r + (Math.random() < .5 ? -3 : 3.2), (Math.random() < .5 ? 0 : Math.PI) + rnd(-.06, .06), pick(cols)); }
    }
    for (const [x, z] of [[-20, -6], [30, 14], [70, -26], [10, 34], [58, 54]]) cartCorral(g, x, z, Math.PI / 2);
    for (let i = 0; i < 9; i++) shoppingCart(g, rnd(-50, 96), rnd(-36, 66), rnd(0, 6.3));
    for (let i = 0; i < 6; i++) P.trashCan(g, rnd(-50, 50), FRONT + 4.5);
    P.hydrant(g, -46, -38); P.hydrant(g, 46, -38); P.hydrant(g, 90, 40);
    dumpster(g, 96, -52, -Math.PI / 2, 'CRINKLE CUT COMMONS'); dumpster(g, -96, -36, Math.PI / 2, 'FRYER\'S DEPT STORE');
    for (let k = 0; k < 6; k++) P.cone(g, 34 + k * 3, -36);
    // mall security, on patrol in a golf cart
    { const gc = new THREE.Group(); gc.position.set(48, 0, -40); gc.rotation.y = .6;
      gc.add(PO(new THREE.Mesh(new Box(1.3, .7, 2.4), toon('#f4f4f0')), 0, .6, 0), PO(new THREE.Mesh(new Box(1.3, .08, 1.8), toon('#222')), 0, 2, -.2));
      for (const s of [-1, 1]) for (const z of [-.8, .6]) gc.add(PO(new THREE.Mesh(new Cyl(.04, .04, 1.2), chrome()), s * .6, 1.4, z));
      const st = paint(256, 64, (c, w, h) => { c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); words(c, 'MALL SECURITY', w / 2, h / 2, 26, '#1c2f55'); });
      for (const s of [-1, 1]) { const p = PO(new THREE.Mesh(new THREE.PlaneGeometry(2, .5), toon('#fff', { map: st })), s * .66, .65, 0); p.rotation.y = s * Math.PI / 2; gc.add(p); }
      const bar = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa020').multiplyScalar(3) }); bar.userData.noBake = true; gc.add(PO(new THREE.Mesh(new Box(.8, .12, .2), bar), 0, 2.1, -.2));
      gc.traverse(o => o.isMesh && (o.castShadow = true));
mallGuard(g, gc, bar); }

    // ---------- parking garage: ground, level 2 and an open roof, both ramps inside the building ----------
    // The way up, seen from the lot: past the ticket booth, up along the near side going away, round the far corner, across, round the
    // next one, and back up along the other side to the roof. Curved walls lead you round the corners. Everywhere else the edges
    // are low concrete kerbs a truck climbs over and drops off (Pat, 2026-12-26: nothing sticking out, no loud yellow).
    {
      const gx = -74, gz = 13, W = 48, D = 52, L2 = FLOOR, ROOF = FLOOR * 2, x0 = gx - W / 2, x1 = gx + W / 2, z0 = gz - D / 2, z1 = gz + D / 2, stained = (w, h, base, more) => paint(w, h, (c) => { c.fillStyle = base; c.fillRect(0, 0, w, h); speckle(c, w, h, w * 14, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.09)', 'rgba(60,40,24,.07)'], 3); more(c, w, h); grime(c, w, h, 400, .14); });
      // board-formed concrete: pour lines, tie holes, water that's been running down from the deck for forty years
      const concT = stained(256, 128, '#a5a199', (c, w, h) => { c.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 2); for (let x = 0; x < w; x += 64) { c.fillRect(x, 0, 2, h); for (let y = 16; y < h; y += 32) { c.beginPath(); c.arc(x + 14, y, 2.5, 0, 7); c.arc(x + 50, y, 2.5, 0, 7); c.fill(); } } for (let i = 0; i < 26; i++) { const x = rnd(0, w), g2 = c.createLinearGradient(0, 0, 0, h * rnd(.4, 1)); g2.addColorStop(0, 'rgba(46,36,28,.4)'); g2.addColorStop(1, 'rgba(46,36,28,0)'); c.fillStyle = g2; c.fillRect(x, 0, rnd(2, 9), h); } });
      concT.wrapS = concT.wrapT = THREE.RepeatWrapping; concT.repeat.set(8, 1); const conc = toon('#fff', { map: concT });
      // the underside of the deck: a grid of beams with the shade painted into the coffers, pipes and conduit slung below
      const under = toon('#fff', { map: stained(512, 512, '#5f5b55', (c, w, h) => { const n = 8, q = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = i * q + 7, y = j * q + 7, g2 = c.createRadialGradient(x + q / 2 - 7, y + q / 2 - 7, 4, x + q / 2 - 7, y + q / 2 - 7, q * .62); g2.addColorStop(0, '#6e6a62'); g2.addColorStop(1, '#26231f'); c.fillStyle = g2; c.fillRect(x, y, q - 14, q - 14); c.fillStyle = 'rgba(255,240,215,.16)'; c.fillRect(x - 3, y - 3, q - 8, 2); } for (const x of [150, 162, 402]) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + 4, 0, 6, h); c.fillStyle = x === 402 ? '#a03a2a' : '#8d9294'; c.fillRect(x, 0, 6, h); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x + 1, 0, 1.5, h); } }) });
      const post = toon('#fff', { map: stained(64, 256, '#8d8981', (c, w, h) => { c.fillStyle = 'rgba(40,36,32,.3)'; c.fillRect(0, h * .8, w, h * .2); c.strokeStyle = 'rgba(30,26,22,.6)'; c.lineWidth = 1.5; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(rnd(0, w), h * rnd(.74, 1)); c.lineTo(rnd(0, w), h * rnd(.74, 1)); c.stroke(); } }) });
      const topM = toon('#5a5a60');
      // ramp 1: ground to level 2 along the south side, heading west. ramp 2: level 2 to the roof along the north side, heading east.
      // Each lies in a slot in the floor above, longer than the ramp at the low end so the chase camera isn't squeezed under the edge
      const LEN = 26, R1 = { x0: x1 - LEN, x1, z0: z1 - 8, z1: z1 - .8 }, R2 = { x0: x0 + 1, x1: x1 - 10, z0: z0 + .8, z1: z0 + 8 }, zr1 = (R1.z0 + R1.z1) / 2, zr2 = (R2.z0 + R2.z1) / 2, wid = 7.2;
      const slab = (top, hole) => { // a floor with a slot in it, drawn as one mesh; as many boxes to drive on as it takes
        const X = [x0, hole.x0, hole.x1, x1].filter((v, i, a) => !i || v > a[i - 1]), Z = [z0, hole.z0, hole.z1, z1], yb = top - .6, F = [[], [], []], u = x => (x - x0) / W, v = z => 1 - (z - z0) / D; // sides, top, underside
        const there = (i, k) => X[i] !== undefined && X[i + 1] !== undefined && k >= 0 && k < 3 && !(X[i] >= hole.x0 && X[i] < hole.x1 && k === 1), boxes = [];
        const wall = (ax, az, bx, bz, n) => F[0].push([[ax, yb, az, 0, 0], [bx, yb, bz, 1, 0], [bx, top, bz, 1, 1], [ax, top, az, 0, 1], n]);
        for (let i = 0; i < X.length - 1; i++) for (let k = 0; k < 3; k++) { if (!there(i, k)) continue; const [a, c, d, e] = [X[i], X[i + 1], Z[k], Z[k + 1]];
          F[1].push([[a, top, e, u(a), v(e)], [c, top, e, u(c), v(e)], [c, top, d, u(c), v(d)], [a, top, d, u(a), v(d)], [0, 1, 0]]); F[2].push([[a, yb, d, u(a), v(d)], [c, yb, d, u(c), v(d)], [c, yb, e, u(c), v(e)], [a, yb, e, u(a), v(e)], [0, -1, 0]]);
          if (!there(i, k + 1)) wall(a, e, c, e, [0, 0, 1]); if (!there(i, k - 1)) wall(c, d, a, d, [0, 0, -1]); if (!there(i + 1, k)) wall(c, e, c, d, [1, 0, 0]); if (!there(i - 1, k)) wall(a, d, a, e, [-1, 0, 0]);
          if (k === 1) boxes.push([a, c, d, e]); }
        boxes.push([x0, x1, z0, hole.z0], [x0, x1, hole.z1, z1]);
        const pos = [], nor = [], uv = [], idx = [], geo = new THREE.BufferGeometry(); let n = 0;
        F.forEach((faces, m) => { const from = idx.length; for (const f of faces) { for (const p of f.slice(0, 4)) { pos.push(p[0] - gx, p[1] - top, p[2] - gz); uv.push(p[3], p[4]); nor.push(...f[4]); } idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; } geo.addGroup(from, idx.length - from, m); });
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
        const m = PO(new THREE.Mesh(geo, [conc, topM, under]), gx, top, gz); m.castShadow = m.receiveShadow = true; addOutline(m, .04);
        g.solid(m, boxes.map(([a, c, d, e]) => [(c - a) / 2, .3, (e - d) / 2, V((a + c) / 2 - gx, -.3, (d + e) / 2 - gz)]));
      };
      slab(L2, R1); slab(ROOF, R2);
      // columns: truck-wide lanes between them, none where the ramps run or the corners turn
      const PX = [x0 + .5, x0 + 12, gx + 6, x1 - .5], PZ = [z0 + .4, z0 + 8.6, z0 + 20.2, z1 - 20.2, z1 - 8.6, z1 - .4];
      PX.forEach((x, i) => PZ.forEach((z, k) => { block(g, .8, L2 - .6, .8, post, x, 0, z, 0, { outline: .02 });
        if (!(i === 1 && (k === 1 || k === 4))) block(g, .8, FLOOR - .6, .8, post, x, L2, z, 0, { outline: .02 }); }));
      { // strip lights along the drive aisles, a few dead; their light on the floor, the posts and the beams is baked (sitemap.js)
        const tube = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe9c4').multiplyScalar(2) }), dead = toon('#8a8a86');
        for (const y of [L2, ROOF]) [-17, -3, 14].forEach((x, i) => [-13, 0, 13].forEach((z, k) => { const off = (i === 1 && k === 2) || (i === 2 && k === 0); g.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.18, .08, 2.6), off ? dead : tube), gx + x, y - .72, gz + z)); }));
      }
      const rampM = toon('#7a7670');
      rampAt(g, x1 - LEN / 2, 0, zr1, -Math.PI / 2, LEN, wid, L2, rampM, { sides: conc, rails: conc });
      rampAt(g, R2.x1 - LEN / 2, L2, zr2, Math.PI / 2, LEN, wid, FLOOR, rampM, { sides: conc, rails: conc });
      for (const [x, y, z, ry] of [[R1.x0 - .02, 0, zr1, -Math.PI / 2], [R2.x1 + .02, L2, zr2, Math.PI / 2]]) { const m = PO(new THREE.Mesh(new THREE.PlaneGeometry(wid, FLOOR - .6), conc), x, y + (FLOOR - .6) / 2, z); m.rotation.y = ry; g.add(m); } // the back, under the high end
      { // the corners: a quarter-round concrete wall, tall enough to lean a truck on, that turns you onto or off a ramp
        const RAD = 10, H = 1.25, T = .3, N = 9;
        const turn = (cx, cz, a0, y) => {
          const sh = new THREE.Shape(); sh.absarc(0, 0, RAD, a0, a0 + Math.PI / 2, false); sh.absarc(0, 0, RAD - T, a0 + Math.PI / 2, a0, true);
          const m = PO(new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false, curveSegments: 14 }).rotateX(Math.PI / 2), conc), cx, y + H, cz); m.castShadow = m.receiveShadow = true; addOutline(m, .02); g.add(m);
          const L = RAD * Math.PI / 2 / N; g.solid(null, Array.from({ length: N }, (_, i) => { const a = a0 + (i + .5) / N * Math.PI / 2, r = RAD + .1; return [.4, H / 2, L / 2 + .06, V(Math.cos(a) * r, H / 2, Math.sin(a) * r), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a)]; }), { pos: V(cx, y, cz), quat: new THREE.Quaternion() });
        };
        turn(x0 + RAD, z1 - RAD, Math.PI / 2, L2); turn(x0 + RAD, z0 + RAD, Math.PI, L2); turn(x1 - RAD, z0 + RAD, -Math.PI / 2, ROOF);
        block(g, R1.x0 - x0 - RAD, H, T, conc, (R1.x0 + x0 + RAD) / 2, L2, z1 - T / 2, 0, { outline: .02 }); // from the top of ramp 1 to the first corner
      }
      // the edges: knee-high kerbs all round. Only wheels feel them (lkit.js bump), so a truck rolls over and off the building
      const edge = (ax, az, bx, bz, y) => { const l = Math.hypot(bx - ax, bz - az), x = (ax + bx) / 2, z = (az + bz) / 2, along = Math.abs(bx - ax) > .1; block(g, along ? l : .3, .5, along ? .3 : l, conc, x, y, z, 0, { outline: .02, solid: false }); bump(g, x, z, { len: Math.max(.1, l - 1.8), r: .9, h: .5, y, yaw: along ? 0 : Math.PI / 2 }); };
      for (const y of [L2, ROOF]) {
        const l2 = y === L2; edge(l2 ? x0 + 10 : x0, z0 + .15, l2 ? x1 : x1 - 10, z0 + .15, y); // north
        edge(l2 ? R1.x0 : x0, z1 - .15, x1, z1 - .15, y); // south
        edge(x0 + .15, l2 ? z0 + 10 : z0, x0 + .15, l2 ? z1 - 10 : z1, y); edge(x1 - .15, l2 ? z0 : z0 + 10, x1 - .15, l2 ? R1.z0 : z1, y); // west, east
      }
      edge(R1.x0, R1.z0 - .15, x1, R1.z0 - .15, L2); edge(R2.x0, R2.z1 + .15, R2.x1, R2.z1 + .15, ROOF); edge(R2.x0 - .15, R2.z0, R2.x0 - .15, R2.z1, ROOF); // round the slots
      { // the way in: a ticket booth and a red arm across the lane, both there to be driven through
        const red = toon('#c4161c'), white = toon('#efe9dc'), arm = new THREE.Group(); arm.position.set(x1 + 5, 1.05, zr1); arm.add(new THREE.Mesh(new Box(.1, .22, 6.4), red)); for (const z of [-2.4, -.8, .8, 2.4]) arm.add(PO(new THREE.Mesh(new Box(.11, .23, .5), white), 0, 0, z)); arm.traverse(o => o.isMesh && (o.castShadow = true)); g.add(arm);
        const bk = new THREE.Group(); bk.position.set(x1 + 5, 0, zr1 + 4.5);
        const wallB = toon('#d8d0bc'), glass = new THREE.MeshStandardMaterial({ color: '#8fb0c4', transparent: true, opacity: .45, metalness: .3, roughness: .1 }), lit = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe2b0').multiplyScalar(1.6) });
        bk.add(PO(new THREE.Mesh(new Box(1.9, 1.1, 1.9), wallB), 0, .55, 0), PO(new THREE.Mesh(new Box(1.8, 1.1, 1.8), glass), 0, 1.65, 0), PO(new THREE.Mesh(new Box(2.4, .22, 2.4), toon('#4a4e55')), 0, 2.35, 0), PO(new THREE.Mesh(new Box(1.95, .1, 1.95), toon('#6a6458')), 0, 1.12, 0), PO(new THREE.Mesh(new Box(1, .06, .3), lit), 0, 2.2, 0));
        for (const x of [-1, 1]) for (const z of [-1, 1]) bk.add(PO(new THREE.Mesh(new Box(.12, 1.15, .12), wallB), x * .88, 1.68, z * .88));
        bk.add(PO(new THREE.Mesh(new Box(.5, .5, .4), toon('#3a3a40')), .3, 1.35, .3), PO(new THREE.Mesh(new Cyl(.17, .17, .5, 10), toon('#7a5a3a')), -.4, 1.3, .2)); // the till and a stool nobody's on
        const tk = paint(256, 64, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); words(c, 'TICKETS', w / 2, h / 2, 34, '#fff'); grime(c, w, h, 120, .15); }), tkm = toon('#fff', { map: tk });
        { const m = PO(new THREE.Mesh(new THREE.PlaneGeometry(1.6, .4), tkm), .98, .75, 0); m.rotation.y = Math.PI / 2; bk.add(m); }
        bk.traverse(o => o.isMesh && (o.castShadow = o.material !== glass));
        topple(g, bk, .95, 1.2, .95, { name: 'Ticket booth', points: 150, release: { mass: 90 }, onRelease() { const at = V(bk.position.x, 1.5, bk.position.z); P.glassBurst(g, at, 26, .8); P.splinter(g, at, 5, wallB, 1, .8); sfx.woodBurst?.(at, 1); g.fx.sparks(at, 8); } });
        arm.add(PO(new THREE.Mesh(new Box(.4, 1.25, .4), toon('#5a5e66')), 0, -.42, 3.05)); // the box it hangs from
        const off = P.snapOff(g, [arm], { x: 1e4, z: 1e4, y: 0, name: 'Parking gate', points: 60, mass: 10 }).fn; let down = false; // several touch points across the lane, one arm
        for (const z of [-2.2, 0, 2.2]) crushable(g, x1 + 5, zr1 + z, 1.1, (t, sp, dir) => { if (!down) { down = true; off(t, sp, dir); } }, { y: 0, min: 1.5 });
      }
      const gs = paint(512, 96, (c, w, h) => { c.fillStyle = '#3d4148'; c.fillRect(0, 0, w, h); words(c, 'PARKING', w / 2, h / 2, 60, '#e8e4d8'); grime(c, w, h, 200, .15); });
      { const m = PO(new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), toon('#fff', { map: gs })), x1 + .06, ROOF - .3, zr1); m.rotation.y = Math.PI / 2; g.add(m); }
      // up on the roof: a few cars, crates, cones, and the best health pickup in the level. The rest are parked downstairs
      const car = (x, y, z, yaw) => { const c = P.junkCar(g, x, z, yaw, pick(cols)); c.obj.position.y += y; c.body.position.y += y; };
      for (let k = 0; k < 6; k++) if (Math.random() < .55) { if (k % 2) car(x0 + 8 + k * 6, ROOF, z1 - 4, 0); else car(gx - 8 + k * 5.6, 0, gz - 7, 0); }
      for (const [x, z] of [[gx - 4, gz + 6], [gx + 6, gz - 4]]) P.crate(g, x, z, { y: ROOF });
      for (let k = 0; k < 4; k++) P.cone(g, gx - 4 + k * 4, gz + 12, ROOF);
      if (Math.random() < .6) car(gx - 6, 0, gz + 6, Math.PI / 2); if (Math.random() < .6) car(gx + 12, L2, gz + 5, Math.PI / 2);
      // cameras: rooms you drive through count as open above level 2, or above the first ramp (camguard.js); the floors and walls
      // themselves still stop them. Under a roof the chase camera tucks in close and low (g.indoors, app.js)
      g.openAbove = [{ x0, x1, z0, z1, y: (x, z) => x > R1.x0 && z > R1.z0 ? Math.max(0, L2 * (x1 - x) / LEN) : L2 }];
      g.indoors = p => p.x > x0 && p.x < x1 + 1 && p.z > z0 && p.z < z1 && p.y < ROOF - 1.5;
      // where the rain can't reach (weather.js, sky.js): everywhere under the roof but the slot over ramp 2, open down to the ramp
      g.dry = (x, y, z) => x > x0 && x < x1 && z > z0 && z < z1 && y < (z > R2.z0 && z < R2.z1 && x > R2.x0 && x < R2.x1 ? L2 + Math.max(0, x - R2.x1 + LEN) * FLOOR / LEN : ROOF);
      g.dryRect = [x0, z0, x1, z1, ROOF];
      // how rivals get between floors: 0 ground, 1 level 2, 2 roof, 3 on ramp 2, 4 on ramp 1, 5 the ground south of the building
      // (ramp 1 is in the way there). Down is the quick way, off the east side. mid = part of a run-up or a ramp: not a place to join at
      const mid = (x, y, z) => Object.assign(V(x, y, z), { mid: true });
      g.floorOf = p => {
        if (p.x > R1.x0 && p.x < x1 && p.z > R1.z0 && p.z < z1 && p.y > 1.9 && p.y < L2 + 1.5) return 4;
        if (p.x < x0 - .5 || p.x > x1 + .5 || p.z < z0 - .5 || p.z > z1 + .5 || p.y < L2 - .8) return p.x < x1 + 2 && p.z > z1 ? 5 : 0;
        return p.x > R2.x1 - LEN + 6 && p.x < R2.x1 && p.z < R2.z1 && p.y > L2 + 1.6 ? 3 : p.y > ROOF - .8 ? 2 : 1;
      };
      const foot2 = R2.x1 - LEN, in1 = [mid(x1 - LEN / 2, L2 / 2, zr1), mid(R1.x0 - 5, L2, zr1), mid(x0 + 5.5, L2, z1 - 13)], gate = [mid(x1 + 5, 0, zr1), ...in1], wide = (x, z, r, y = 0) => Object.assign(mid(x, y, z), { r }), join = (x, y, z) => Object.assign(V(x, y, z), { r: 7 }); // wide = passing within r will do: the swing round to the booth
      const up1 = [join(x1 + 26, 0, zr1 - 23), wide(x1 + 26, zr1 - 12, 6), wide(x1 + 22, zr1 - 4, 5), wide(x1 + 14, zr1 - .4, 4.5), ...gate], south = [join(x1 + 26, 0, zr1 + 23), wide(x1 + 26, zr1 + 12, 6), wide(x1 + 22, zr1 + 4, 5), wide(x1 + 14, zr1 + .4, 4.5), ...gate];
      const in2 = [mid(R2.x1 - LEN / 2, L2 * 1.5, zr2), mid(R2.x1 + 3, ROOF, zr2 + 1)], up2 = [join(x0 + 7, L2, gz), wide(x0 + 6, z0 + 11, 4, L2), wide(x0 + 9, zr2 + .8, 3.6, L2), ...in2];
      const off = y => [V(gx + 12, y, gz - 9), V(x1 - 2, y, gz - 9), mid(x1 + 12, 0, gz - 9)], out2 = [mid(foot2 - 1, L2, zr2 + .5), mid(x0 + 6, L2, z0 + 13)], down2 = [V(x1 - 6, ROOF, z0 + 16), mid(x1 - 7, ROOF, zr2 + 2), mid(R2.x1 - LEN / 2, L2 * 1.5, zr2), ...out2];
      g.routes = { '0>1': up1, '0>2': up1, '0>3': up1, '0>4': up1, '5>1': south, '5>2': south, '5>3': south, '5>4': south, '4>0': in1, '4>1': in1, '4>2': in1, '4>3': in1, '1>2': up2, '1>3': up2, '3>2': in2, '3>1': out2, '3>0': out2, '3>4': out2,
        '1>0': off(L2), '1>4': [V(x0 + 6, L2, z1 - 14), mid(R1.x0 - 5, L2, zr1), mid(x1 - LEN / 2, L2 / 2, zr1)], '2>0': off(ROOF), '2>4': off(ROOF), '2>1': down2, '2>3': down2 };
      for (const k of [1, 2, 3, 4]) g.routes[k + '>5'] = g.routes[k + '>0'];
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

    // mulch along the east fence and across the road, and the county's street trees, bare for the winter
    bed(g, [[101.6, -34], [101.6, 42]], 3.6); bed(g, [[-60, 87], [-4, 87]], 2.6); bed(g, [[22, 87], [98, 87]], 2.6);
    for (const [x, z] of [[102.2, -28], [102.2, -13], [102.2, 3], [102.2, 19], [102.2, 35], [-52, 87.4], [-34, 87.4], [-14, 87.4], [32, 87.4], [52, 87.4], [72, 87.4]]) plantTree(g, 'bare', x, z, rnd(.9, 1.15), 0, { name: 'Street tree', points: 60, mass: 260, box: .25 });
    precip(g, { n: 1800, speed: [22, 30], len: .55, color: '#9ab0d0', opacity: .35, wind: [-1.5, .8] });

    g.spawns = [{ pos: V(20, 0, 24), yaw: Math.PI }, { pos: V(80, 0, -20), yaw: -Math.PI / 2 }, { pos: V(-40, 0, -20), yaw: Math.PI / 2 }, { pos: V(40, 0, 70), yaw: Math.PI },
      { pos: V(-50, 0, 70), yaw: Math.PI / 2 }, { pos: V(90, 0, 44), yaw: -Math.PI / 2 }, { pos: V(0, 0, -30), yaw: Math.PI }, { pos: V(60, 0, 4), yaw: 0 }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-76, FLOOR * 2, 16) }, { kind: 'oil', pos: V(0, 0, -36) }, { kind: 'oil', pos: V(90, 0, 4) }, { kind: 'oil', pos: V(-30, 0, 66) },
      { kind: 'ammo', pos: V(40, 0, -16) }, { kind: 'ammo', pos: V(-20, 0, 24) }, { kind: 'ammo', pos: V(70, 0, 44) }, { kind: 'ammo', pos: V(10, 0, 64) }, { kind: 'ammo', pos: V(-50, 0, -30) }];
    cartStampede(g, shoppingCart, { x: 0, z: FRONT + 2 }); // doorbuster
  },
  plants(g, P) { // red dogwood, winterberry and dry grasses in the mulch: what a landscaper plants for December (plants.js)
    const kinds = ['dogwood', 'feathergrass', 'winterberry', 'feathergrass']; let i = 0;
    for (let z = -33; z < 42; z += 1.5) P.put(kinds[(i++ / 4 | 0) % 4], 101.4 + rnd(-.9, .9), z, rnd(1, 1.25)); for (const [a, b] of [[-59, -5], [23, 97]]) for (let x = a; x < b; x += 1.6) P.put(kinds[(i++ / 4 | 0) % 4], x, 87 + rnd(-.5, .5), rnd(.95, 1.2));
  },
  update(g, dt) {
    followLight(g);
    // the fountain never stops
    if (g.fountain && Math.random() < .8) for (let i = 0; i < 2; i++) g.fx.emit('water', g.fountain.clone(), { vel: V(rnd(-1.4, 1.4), rnd(4, 5.5), rnd(-1.4, 1.4)), size: .22, grow: .6, life: 1.1 });
    // the neon buzzes and drops out now and then
    if (g.neon) g.neon.color.setScalar(Math.random() < .015 ? .4 : 2.2);
  },
};
