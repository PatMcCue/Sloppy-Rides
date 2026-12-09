// LAKE SCHMALTZ: the annual ice-fishing derby on a frozen lake, midday, snowing. The ice is slick:
// everything slides. Ice shacks to splinter, a hockey rink with nets, a pressure ridge to launch off,
// the church fish-fry tent on the shore with its propane, the Walleye Lodge, snowmobiles, pines.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { sky, precip } from './sky.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, decal, boundsFence, keyLight, followLight } from './lkit.js';
import { topple, picnicTable } from './school.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const LAKE = { x: 0, z: 10, rx: 92, rz: 62 }; // the frozen part, an ellipse
const onIce = (x, z) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 1;

const SHACKS = [ // name on the door, wall colour, roof colour
  ['THE OFFICE', '#c4161c', '#3a3a40'], ['NO BITES', '#2f6fb0', '#e8e0cc'], ['REEL LIFE', '#e8a020', '#3a2a20'], ['DAD\'S', '#2a8a4a', '#5a3a2a'],
  ['FISH HOUSE 7', '#7a3a8a', '#3a3a40'], ['GONE FISHIN', '#f4ecd2', '#c4161c'], ['WALLEYE WORLD', '#1c2f55', '#e8a020'], ['BAIT & SWITCH', '#d06a2a', '#3a3a40'],
];
function shack(g, x, z, yaw, [name, wall, roof]) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(256, 256, (c, w, h) => { c.fillStyle = wall; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, y, w, 2); }
    c.fillStyle = '#2a2420'; c.fillRect(w * .32, h * .3, w * .36, h * .7); c.fillStyle = '#f4ecd2'; c.fillRect(w * .26, h * .1, w * .48, h * .14);
    c.font = '900 22px "Permanent Marker", cursive'; c.fillStyle = '#1c1c1c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h * .17); grime(c, w, h, 200, .15); });
  const side = toon(wall), body = PO(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 3), [side, side, side, side, toon('#fff', { map: t }), side]), 0, 1.25, 0); addOutline(body, .03);
  const r = PO(new THREE.Mesh(new THREE.CylinderGeometry(.01, 2.1, 1, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 1.3), toon(roof)), 0, 2.85, 0); addOutline(r, .03);
  const snowCap = PO(new THREE.Mesh(new THREE.CylinderGeometry(.01, 1.95, .5, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 1.3), toon('#f4f8ff')), 0, 3.12, 0);
  const pipe = PO(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 1.4, 8), chrome()), .7, 3.3, -.8);
  const skids = [-.9, .9].map(s => PO(new THREE.Mesh(new THREE.BoxGeometry(.15, .15, 3.4), toon('#5a4030')), s, .08, 0));
  grp.add(body, r, snowCap, pipe, ...skids); grp.traverse(o => o.isMesh && (o.castShadow = true));
  g.smokers.push(grp.localToWorld ? { grp, off: V(.7, 4, -.8) } : null);
  return topple(g, grp, 1.2, 1.3, 1.5, { name: 'Ice shack', points: 150, release: { mass: 220 }, onRelease() { sfx.crunch(1, grp.position); g.say(`Somebody flattened ${name}.`); } });
}
function snowmobile(g, x, z, yaw, col) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.9, .5, 2.2), toon(col)), 0, .55, 0), PO(new THREE.Mesh(new THREE.BoxGeometry(.7, .25, 1), toon('#1c1c1c')), 0, .9, -.4));
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.8, .45, .2), new THREE.MeshStandardMaterial({ color: '#9ab8d0', transparent: true, opacity: .5 })), 0, 1.05, .5));
  for (const s of [-1, 1]) { const ski = PO(new THREE.Mesh(new THREE.BoxGeometry(.12, .06, 1.2), chrome()), s * .5, .08, .9); grp.add(ski); }
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.6, .3, 1.2), toon('#2a2a2a')), 0, .2, -.6));
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  return topple(g, grp, .45, .5, 1.1, { name: 'Snowmobile', points: 120, release: { mass: 180 } });
}
function pine(g, x, z, s) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const green = toon('#1e4a32'), snow = toon('#f0f4fa');
  grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.2 * s, .3 * s, 2 * s, 6), toon('#4a3020')), 0, s, 0));
  for (let k = 0; k < 3; k++) { grp.add(PO(new THREE.Mesh(new THREE.ConeGeometry((2 - k * .5) * s, 2.4 * s, 8), green), 0, (2.2 + k * 1.5) * s, 0)); grp.add(PO(new THREE.Mesh(new THREE.ConeGeometry((1.4 - k * .4) * s, 1 * s, 8), snow), 0, (2.9 + k * 1.5) * s, 0)); }
  grp.traverse(o => o.isMesh && (o.castShadow = true)); return grp;
}

export const lake = {
  id: 'lake', bloom: 1.7, name: 'Lake Schmaltz', place: 'Frozen lake', surface: 'dirt', song: 'lake',
  puddles: null,
  blurb: 'The ice-fishing derby, at noon, in a snowstorm. The ice is slick, so everything slides. Splinter the fish shacks, jump the pressure ridge, score on the hockey rink, and stay away from the fish-fry propane.',
  build(g) {
    const S = g.S; g.smokers = [];
    S.background = new THREE.Color('#c8d4e4'); S.fog = new THREE.Fog('#d0dae8', 50, 230);
    sky(g, { top: '#7a90b0', top2: '#9aaccc', mid: '#c8d4e4', bot: '#dde4ee', ground: '#d0dae8', dir: V(.2, .55, -.8), body: 'sun', bodySize: 34, bodyColor: '#f4f0e8', glowInner: 'rgba(255,255,250,.6)', glowOuter: 'rgba(220,230,255,.2)',
      clouds: { n: 44, lit: '#f4f6fa', shade: '#a8b4c8', rim: null, el: [.03, .5], opacity: .95, drift: .006 }, birds: 'crows' });
    g.add(new THREE.HemisphereLight('#dfe8ff', '#8a9ab0', 1.5));
    keyLight(g, '#fff6e8', 1.4, V(.2, .55, -.8), 50);
    g.bounds = { x: 112, z: 86 };

    // ---------- snow everywhere, the lake's ice on top: blue-white, scratched, with snow drifts ----------
    const snowT = paint(256, 256, (c, w, h) => { c.fillStyle = '#eef2f8'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#ffffff', '#dfe6f0', '#e8eef6'], 3); });
    snowT.wrapS = snowT.wrapT = THREE.RepeatWrapping; snowT.repeat.set(60, 60);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), toon('#fff', { map: snowT })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    const iceT = paint(2048, 1400, (c, w, h) => {
      const g2 = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w / 2); g2.addColorStop(0, '#9cc4dc'); g2.addColorStop(.8, '#b8d6e8'); g2.addColorStop(1, '#dbe8f2'); c.fillStyle = g2; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; for (let i = 0; i < 260; i++) { c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 4; k++) c.lineTo(x += rnd(-60, 60), y += rnd(-30, 30)); c.stroke(); } // skate scratches
      c.strokeStyle = 'rgba(40,80,110,.35)'; c.lineWidth = 1.5; for (let i = 0; i < 40; i++) { c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 8; k++) c.lineTo(x += rnd(-40, 40), y += rnd(-40, 40)); c.stroke(); } // cracks
      for (let i = 0; i < 70; i++) { c.fillStyle = 'rgba(250,252,255,.6)'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(20, 90), rnd(8, 30), rnd(0, 3), 0, 7); c.fill(); } // drifts
      for (let i = 0; i < 26; i++) { const x = rnd(w * .15, w * .85), y = rnd(h * .15, h * .85); c.fillStyle = '#16303e'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.strokeStyle = '#e8f2fa'; c.lineWidth = 3; c.stroke(); } // auger holes
      c.save(); c.translate(w * .5, h * .78); words(c, 'SCHMALTZ LAKE ICE DERBY · 41ST ANNUAL', 0, 0, 34, 'rgba(196,22,28,.55)'); c.restore();
    });
    const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: iceT, roughness: .34, metalness: .05, envMapIntensity: .8 }));
    ice.scale.set(LAKE.rx, 1, LAKE.rz); ice.position.set(LAKE.x, .015, LAKE.z); ice.receiveShadow = true; g.add(ice);
    // the shoreline: a low ring of plowed snowbank with gaps so you can get on and off
    const bank = toon('#f4f8ff');
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (i % 5 === 0) continue; const x = LAKE.x + Math.cos(a) * (LAKE.rx + 3), z = LAKE.z + Math.sin(a) * (LAKE.rz + 3);
      const m = PO(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), bank), x, 0, z); m.scale.set(6.5, 1.2, 2.2); m.rotation.y = -a + Math.PI / 2; m.receiveShadow = true; g.add(m);
      g.solid(null, [[5.5, .6, 1.6, V(0, .6, 0)]], { pos: m.position, quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), -a + Math.PI / 2) }); }

    // ---------- on the ice: shacks in a loose village, the rink, the pressure ridge, snowmobiles ----------
    const spots = [[-50, -8], [-40, 14], [-58, 26], [-28, -22], [36, 30], [52, 8], [62, 30], [44, -20], [-12, 44], [16, 46], [-70, 0], [70, 14]];
    spots.forEach(([x, z], i) => shack(g, x, z, rnd(-.6, .6) + (i % 2) * Math.PI / 2, SHACKS[i % SHACKS.length]));
    const sledCols = ['#c4161c', '#e8a020', '#2f6fb0', '#2a8a4a', '#1c1c1c'];
    for (let i = 0; i < 7; i++) { const [x, z] = pick(spots); snowmobile(g, x + rnd(-5, 5), z + rnd(3, 6), rnd(0, 6.3), pick(sledCols)); }
    for (const [x, z] of spots) if (Math.random() < .6) { P.bench(g, x + 2.4, z + rnd(-1, 1), Math.PI / 2); }
    for (let i = 0; i < 10; i++) { const [x, z] = pick(spots); P.oilDrum(g, x + rnd(-4, 4), z + rnd(-4, 4), { kind: Math.random() < .3 ? 'oil' : 'water' }); }
    // hockey rink: boards (low walls), two nets you can shove around, a center-ice logo
    {
      const rx = 6, rz = -6, W = 30, D = 15, board = toon('#f4f4f0'), cap = toon('#c4161c');
      for (const [w, d, x, z] of [[W, .3, rx, rz - D / 2], [W, .3, rx, rz + D / 2], [.3, D - 6, rx - W / 2, rz], [.3, D - 6, rx + W / 2, rz]]) { block(g, w, 1.1, d, board, x, 0, z, 0, { outline: .02 }); block(g, w + .1, .1, d + .1, cap, x, 1.1, z, 0, { outline: 0, solid: false }); }
      const rinkT = paint(1024, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(196,22,28,.75)'; c.fillRect(w / 2 - 4, 0, 8, h); c.fillStyle = 'rgba(31,111,176,.7)'; c.fillRect(w * .33, 0, 8, h); c.fillRect(w * .66, 0, 8, h);
        c.strokeStyle = 'rgba(31,111,176,.8)'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, 70, 0, 7); c.stroke(); words(c, 'SCHMALTZ', w / 2, h / 2 - 12, 34, 'rgba(196,22,28,.8)'); words(c, 'PICKEREL', w / 2, h / 2 + 22, 24, 'rgba(31,111,176,.8)');
        c.fillStyle = 'rgba(196,22,28,.6)'; c.fillRect(w * .06, 0, 5, h); c.fillRect(w * .94, 0, 5, h); });
      decal(g, W, D, rinkT, rx, rz, 0, .03, { transparent: true });
      for (const s of [-1, 1]) { const net = new THREE.Group(); net.position.set(rx + s * 12, 0, rz); net.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        const red = toon('#c4161c'); net.add(PO(new THREE.Mesh(new THREE.BoxGeometry(1.8, .08, .08), red), 0, 1.2, 0)); for (const x of [-.9, .9]) net.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.08, 1.2, .08), red), x, .6, 0));
        net.add(PO(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1), new THREE.MeshBasicMaterial({ color: '#fff', wireframe: true, transparent: true, opacity: .6 })), 0, .6, -.5));
        topple(g, net, .9, .6, .5, { name: 'Hockey net', points: 200, release: { mass: 40 }, onRelease() { g.say('He shoots, he... is a food truck.'); } }); }
    }
    // the pressure ridge: a buckled seam of ice slabs across the lake, with two clean launch ramps
    {
      const slab = new THREE.MeshStandardMaterial({ color: '#a8d0e8', roughness: .38, metalness: .05, transparent: true, opacity: .9 });
      for (let i = 0; i < 18; i++) { const x = -20 + i * 2.4, z = 26 + Math.sin(i * .9) * 2; if (i === 4 || i === 12) continue;
        const m = PO(new THREE.Mesh(new THREE.BoxGeometry(2.2, rnd(.8, 1.8), rnd(.5, 1)), slab), x, .4, z); m.rotation.set(rnd(-.5, .5), rnd(-.4, .4), rnd(-.3, .3)); addOutline(m, .02); g.add(m);
        g.solid(m, [[1.1, .5, .4]]); }
      for (const x of [-10.4, 8.8]) { rampAt(g, x, 0, 22, 0, 4, 3.6, 1.3, slab); rampAt(g, x, 0, 30.5, Math.PI, 4, 3.6, 1.3, slab); }
    }
    // a skating oval of cones, a "THIN ICE" warning nobody heeds, kids' sled jump
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; P.cone(g, -30 + Math.cos(a) * 9, 34 + Math.sin(a) * 5); }
    { const sg = paint(256, 160, (c, w, h) => { c.fillStyle = '#ffd84a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); words(c, 'THIN ICE', w / 2, h * .38, 44, '#111'); c.font = '700 20px Rubik'; c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText('(PROBABLY FINE)', w / 2, h * .75); });
      const grp = new THREE.Group(); grp.position.set(30, 0, 52); grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), toon('#fff', { map: sg, side: THREE.DoubleSide })), 0, 1.6, 0), PO(new THREE.Mesh(new THREE.BoxGeometry(.1, 1.2, .1), toon('#5a4030')), 0, .6, 0));
      topple(g, grp, .3, .8, .1, { name: 'Thin ice sign', points: 50, release: { mass: 12 } }); }

    // ---------- the shore (south): fish-fry tent, the Walleye Lodge, a parking lot of pickups ----------
    {
      // church fish fry: a striped tent, long tables, fryers, propane bottles lined up like bowling pins
      const tx = -30, tz = -64;
      const stripe = paint(256, 64, (c, w, h) => { for (let x = 0; x < w; x += 32) { c.fillStyle = (x / 32) % 2 ? '#f4f4f0' : '#2f6fb0'; c.fillRect(x, 0, 32, h); } });
      stripe.wrapS = THREE.RepeatWrapping; stripe.repeat.set(4, 1);
      const roof = PO(new THREE.Mesh(new THREE.ConeGeometry(11, 3, 4, 1, true).rotateY(Math.PI / 4).scale(1.4, 1, .8), toon('#fff', { map: stripe, side: THREE.DoubleSide })), tx, 5, tz); addOutline(roof, .03); g.add(roof);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(g, .2, 3.5, .2, toon('#ddd'), tx + sx * 10, 0, tz + sz * 5.5, 0, { outline: 0 });
      const ban = paint(1024, 160, (c, w, h) => { c.fillStyle = '#f4ecd2'; c.fillRect(0, 0, w, h); words(c, 'ST. OLAF\'S FRIDAY FISH FRY', w / 2, h * .38, 58, '#1c2f55', '#ffd84a'); c.font = '700 26px Rubik'; c.fillStyle = '#c4161c'; c.textAlign = 'center'; c.fillText('ALL YOU CAN EAT $12 · LUTEFISK BY REQUEST ONLY · PLEASE DO NOT RAM THE TENT', w / 2, h * .82); });
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(16, 2.5), toon('#fff', { map: ban, side: THREE.DoubleSide })), tx, 4.3, tz + 5.6));
      for (const z of [-2, 2]) for (const x of [-5, 0, 5]) picnicTable(g, tx + x, tz + z, Math.PI / 2);
      for (const x of [-7, -5.6, -4.2]) block(g, 1.1, 1, 1.1, chrome(), tx + x, 0, tz - 4.2, 0, { outline: .02 }); // fryers
      for (let k = 0; k < 6; k++) P.propaneTank(g, tx + 6 + (k % 3) * .8, tz - 4 + Math.floor(k / 3) * .8);
      // the lodge: log walls, a deer-antler sign, a porch
      const logT = paint(512, 256, (c, w, h) => { for (let y = 0; y < h; y += 20) { c.fillStyle = ['#7a4a2a', '#6a3e22', '#83542e'][(y / 20) % 3]; c.fillRect(0, y, w, 19); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, y + 18, w, 2); }
        for (let i = 0; i < 4; i++) { c.fillStyle = '#ffd88a'; c.fillRect(w * (.1 + i * .22), h * .35, w * .1, h * .25); c.strokeStyle = '#3a2412'; c.lineWidth = 4; c.strokeRect(w * (.1 + i * .22), h * .35, w * .1, h * .25); } grime(c, w, h, 400, .15); });
      block(g, 24, 7, 12, [toon('#7a4a2a'), toon('#7a4a2a'), toon('#f0f4fa'), toon('#333'), toon('#fff', { map: logT }), toon('#7a4a2a')], 40, 0, -72, 0, { outline: .05 });
      const roofL = PO(new THREE.Mesh(new THREE.CylinderGeometry(.01, 9.5, 4, 4, 1).rotateY(Math.PI / 4).scale(1.8, 1, .95), toon('#f0f4fa')), 40, 9, -72); addOutline(roofL, .04); g.add(roofL);
      const ls = paint(1024, 200, (c, w, h) => { c.fillStyle = '#3a2412'; c.fillRect(0, 0, w, h); words(c, 'THE WALLEYE LODGE', w / 2, h * .42, 70, '#f4ecd2'); c.font = '700 26px Rubik'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('BAIT · BEER · BROASTED CHICKEN · WEIGH-IN HERE', w / 2, h * .82); });
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(14, 2.7), toon('#fff', { map: ls })), 40, 8.2, -65.9));
      // derby leaderboard
      const lb = paint(512, 384, (c, w, h) => { c.fillStyle = '#1e4a32'; c.fillRect(0, 0, w, h); words(c, 'DERBY LEADERS', w / 2, 40, 34, '#ffd84a'); c.font = '700 26px "Courier New", monospace'; c.fillStyle = '#f4ecd2'; c.textAlign = 'left';
        [['1. B. LINDQVIST', '7.2 LB'], ['2. "BIG" ARNE', '6.9 LB'], ['3. FATHER TIM', '6.1 LB'], ['4. A BOOT', '4.0 LB'], ['5. FOOD TRUCK?', '---']].forEach(([n, wgt], i) => { c.fillText(n, 24, 110 + i * 52); c.textAlign = 'right'; c.fillText(wgt, w - 24, 110 + i * 52); c.textAlign = 'left'; }); });
      const lbm = new THREE.Group(); lbm.position.set(20, 0, -60); lbm.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(4, 3), toon('#fff', { map: lb, side: THREE.DoubleSide })), 0, 2.6, 0)); for (const s of [-1, 1]) lbm.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.15, 4, .15), toon('#5a4030')), s * 1.8, 2, -.05));
      lbm.traverse(o => o.isMesh && (o.castShadow = true)); topple(g, lbm, 2, 1.8, .2, { name: 'Derby leaderboard', points: 180, release: { mass: 60 } });
      // pickups parked on the shore, a plow pile, a snowman
      const cols = ['#c4161c', '#2f6fb0', '#3a3a3a', '#6a8a4a', '#c9b05a', '#e8e0cc'];
      for (let k = 0; k < 9; k++) if (Math.random() < .7) P.junkCar(g, 60 + k * 4.2, -60, Math.PI + rnd(-.1, .1), pick(cols));
      for (let k = 0; k < 6; k++) P.lampPost(g, -80 + k * 30, -54, Math.PI, 7);
      P.hydrant(g, 10, -58); P.hydrant(g, 70, -50);
      for (let i = 0; i < 4; i++) P.trashCan(g, tx + 12 + i * 2, tz + 6);
      { const sm = new THREE.Group(); sm.position.set(-6, 0, -56); const wh = toon('#f8faff'); sm.add(PO(new THREE.Mesh(new THREE.SphereGeometry(.9, 12, 10), wh), 0, .8, 0), PO(new THREE.Mesh(new THREE.SphereGeometry(.65, 12, 10), wh), 0, 2, 0), PO(new THREE.Mesh(new THREE.SphereGeometry(.45, 12, 10), wh), 0, 2.9, 0), PO(new THREE.Mesh(new THREE.ConeGeometry(.08, .5, 6).rotateX(Math.PI / 2), toon('#ff7a1a')), 0, 2.9, .6));
        sm.traverse(o => o.isMesh && (o.castShadow = true)); topple(g, sm, .7, 1.5, .7, { name: 'Snowman', points: 75, release: { mass: 30 }, onRelease() { for (let i = 0; i < 20; i++) g.fx.emit('dust', sm.position.clone().setY(1.5), { vel: V(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), size: .5, grow: 2, life: 1.2, tint: '#ffffff' }); } }); }
    }
    // ---------- pines all round; snow falling ----------
    for (let i = 0; i < 90; i++) { const a = Math.random() * Math.PI * 2, r = rnd(1.12, 1.6), x = Math.cos(a) * 118 * r * .85, z = Math.sin(a) * 92 * r * .85; if (z < -40 && Math.abs(x) < 90 && r < 1.25) continue; g.add(pine(g, x, z, rnd(1.2, 2.4))); }
    for (let i = 0; i < 12; i++) { const x = rnd(-100, 100), z = rnd(76, 84); const p = pine(g, x, z, rnd(.9, 1.4)); g.add(p); }
    boundsFence(g, g.bounds, '#8a8a90', [1]);
    precip(g, { n: 1600, speed: [2.2, 3.6], color: '#ffffff', opacity: .9, wind: [1.2, .4], flutter: .8, flakes: true });

    g.spawns = [{ pos: V(0, 0, -40), yaw: 0 }, { pos: V(-60, 0, 10), yaw: Math.PI / 2 }, { pos: V(60, 0, -4), yaw: -Math.PI / 2 }, { pos: V(0, 0, 56), yaw: Math.PI },
      { pos: V(-80, 0, -44), yaw: Math.PI / 2 }, { pos: V(84, 0, -40), yaw: -Math.PI / 2 }, { pos: V(-30, 0, 4), yaw: 0 }, { pos: V(30, 0, 14), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.spawnOrder = [0, 1, 2, 3];
    g.pickupSpots = [{ kind: 'oil', pos: V(-30, 0, -56) }, { kind: 'oil', pos: V(6, 0, -6) }, { kind: 'oil', pos: V(-1, 0, 36) }, { kind: 'oil', pos: V(70, 0, 30) },
      { kind: 'ammo', pos: V(-50, 0, 2) }, { kind: 'ammo', pos: V(52, 0, 20) }, { kind: 'ammo', pos: V(40, 0, -56) }, { kind: 'ammo', pos: V(-70, 0, 30) }, { kind: 'ammo', pos: V(20, 0, 60) }];
  },
  update(g, dt) {
    followLight(g);
    for (const t of g.trucks) { const p = t.body.position; t.onIce = onIce(p.x, p.z); }
    // ice-shack stovepipes smoke; trucks on the ice throw up a little snow spray when they slide
    if (Math.random() < .25) { const s = pick(g.smokers); if (s) g.fx.emit('smoke', s.grp.localToWorld(s.off.clone()), { vel: V(rnd(.3, .8), 1.4, rnd(-.2, .2)), size: .6, grow: 2.5, life: 3, shade: .7 }); }
    for (const t of g.trucks) if (t.onIce && !t.dead) { const v = t.body.velocity, sp = Math.hypot(v.x, v.z), side = Math.abs(t.speed()) < sp * .85; if (sp > 6 && side && Math.random() < .6) g.fx.emit('dust', V(t.body.position.x, .3, t.body.position.z), { vel: V(-v.x * .2 + rnd(-1, 1), 1.2, -v.z * .2 + rnd(-1, 1)), size: .6, grow: 2.4, life: .9, tint: '#ffffff' }); }
  },
};
