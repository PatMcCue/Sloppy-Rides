// SLOPPY JUNCTION: a rail yard at dusk, laid out the way a real one works. The main line runs past the depot platform and out
// through a gate at each end of the yard. A ladder of switches at the west end leads off it to three sidings of spare cars, and a spur at the east end
// goes round behind the depot to the containers. Dirt roads join the places trucks load and unload: the gate on the street, the loading
// dock, the container stacks, the depot, the scrapyard, and over the tracks to the sidings.
//
//   z -58  . . . service road . . . . . . . . . .       z -44, -32, -20  the sidings (switches at the west end)
//   z  -8  === main line, gates at both ends ===        z  14  the container spur
//   z  34  . . . the yard road . . . . . . . . .        x  30  the crossing;  x 6, z 76  the street gate
import * as THREE from 'three';
import { plantTree } from '../trees.js';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline, panelBox, deformable } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { sky } from './sky.js';
import { wear, fenceMat } from './lkit.js';
import { crushable } from '../dressing.js';
import { serviceWall } from './servicewall.js';
import { surf } from './mats.js';
import { magnetCrane } from '../gags2.js';
import { containerStacks, STACKS } from './stacks.js';
import { trackPath, layTracks, plankCrossing, bufferStop, switchStand, trainGate } from './rails.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function words(c, text, x, y, size, fill, stroke, font = 'Bungee, Impact, sans-serif') {
  c.font = `900 ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * .16; c.strokeStyle = stroke; c.strokeText(text, x, y); }
  c.fillStyle = fill; c.fillText(text, x, y);
}
function grime(c, w, h, n = 400, a = .15) { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(35,25,15,${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1 + Math.random() * 3); } }
function rust(c, w, h, n) { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(${110 + Math.random() * 50},${50 + Math.random() * 25},18,${.2 + Math.random() * .4})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 20, 2 + Math.random() * 8, Math.random() * 3, 0, 7); c.fill(); } }
function streaks(c, w, h, n = 40) { for (let i = 0; i < n; i++) { const x = Math.random() * w; const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(90,50,20,.35)'); g.addColorStop(1, 'rgba(90,50,20,0)'); c.fillStyle = g; c.fillRect(x, 0, 2 + Math.random() * 4, h * (.3 + Math.random() * .6)); } }

// ---------- rolling stock ----------
const TAGS = ['SLOPPY', 'SLOPPY RIDES', 'JEFE', 'GLAZE', 'BRISKET', 'HONK', 'SAUCE BOSS', 'NO PARKING', 'EAT ME', 'SPRINKLES'];
const TAG_COLORS = [['#ff4fa3', '#2a0a3a'], ['#57e08a', '#0b2a16'], ['#ffc928', '#5a1a0a'], ['#7fd6ff', '#0a1a3a'], ['#ff6a1a', '#2a0a0a'], ['#ffffff', '#c4161c']];
function boxcarSide(base, i) {
  return paint(1024, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 22; k++) { c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(k * w / 22, 0, 3, h); } // ribs
    c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(w * .4, h * .06, w * .2, h * .88); c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(w * .4, h * .06, 4, h * .88); // sliding door
    c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 22px Rubik, Arial'; c.textAlign = 'left';
    c.fillText(`SRFX ${40000 + i * 137}`, 30, 40); c.font = '600 13px Rubik, Arial'; c.fillText('CAPY 154000  LD LMT 177400', 30, 62); c.fillText('LT WT 52600  NEW 3-98', 30, 78);
    c.textAlign = 'right'; c.font = '700 26px Bungee, Impact'; c.fillText('SLOPPY & FRY', w - 30, 44);
    rust(c, w, h, 25); streaks(c, w, h, 50); grime(c, w, h, 600, .2);
    // graffiti, low enough that someone standing on the ballast could reach it
    for (let k = 0; k < 2; k++) {
      const [f, s] = pick(TAG_COLORS), x = k ? w * .78 : w * .2, y = h * (.55 + Math.random() * .15);
      c.save(); c.translate(x, y); c.rotate(rnd(-.12, .08)); words(c, pick(TAGS), 0, 0, rnd(52, 74), f, s); c.restore();
      c.fillStyle = f; for (let d = 0; d < 6; d++) c.fillRect(x + rnd(-120, 120), y + 20, 3, rnd(10, 40)); // drips
    }
  });
}
function bogie(parent, z) {
  const g = new THREE.Group(); g.position.set(0, .45, z);
  const frame = new THREE.Mesh(new Box(2.4, .35, 2.4), toon('#262426')); g.add(frame);
  for (const dz of [-.8, .8]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new Cyl(.42, .42, .12, 14).rotateZ(Math.PI / 2), toon('#3a3634')); w.position.set(s * .72, -.02, dz); g.add(w); }
  parent.add(g);
}
function car(g, x, z, len, build) { // a car on the tracks along world x
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = Math.PI / 2; g.add(grp);
  bogie(grp, -len / 2 + 2); bogie(grp, len / 2 - 2);
  const coupler = new THREE.Mesh(new Box(.3, .3, len + .8), toon('#222')); coupler.position.y = .95; grp.add(coupler);
  build(grp); grp.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return grp;
}
function boxcar(g, x, z, i) {
  const base = pick(['#8a3324', '#6e3b22', '#2f5560', '#7a6a2a', '#5a2d2d', '#3c4a3a']);
  let body;
  const grp = car(g, x, z, 13, grp => {
    const side = boxcarSide(base, i), end = paint(128, 128, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); grime(c, w, h, 100); rust(c, w, h, 6); });
    const m = toon('#fff', { map: side, vc: true }), m2 = toon('#fff', { map: side, vc: true }), e = toon('#fff', { map: end, vc: true }), roof = toon('#555049', { vc: true });
    body = panelBox(3, 3.2, 13, [6, 8, 26], [m, m2, roof, roof, e, e]); body.position.y = 2.9; grp.add(body);
    const walk = new THREE.Mesh(new Box(.6, .06, 13), toon('#2a2a2a')); walk.position.y = 4.55; grp.add(walk);
    for (const s of [-1, 1]) { const lad = new THREE.Mesh(new Box(.05, 2.6, .5), toon('#ddd')); lad.position.set(s * 1.53, 2.6, 6.2); grp.add(lad); }
  });
  const b = g.solid(null, [[1.5, 2.25, 6.6, V(0, 2.25, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
  new P.Breakable(g, { obj: grp, body: b, deform: [body], hp: 1e9, name: 'Boxcar', size: 6, dentScale: 1.3 });
}
function tanker(g, x, z) {
  let tank;
  const grp = car(g, x, z, 13, grp => {
    const t = paint(1024, 256, (c, w, h) => {
      c.fillStyle = '#1d1d22'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8e4da'; c.fillRect(0, h * .16, w, h * .1);
      words(c, 'SLOPPY & FRY CHEMICAL', w * .5, h * .42, 40, '#e8e4da');
      c.save(); c.translate(w * .82, h * .5); c.rotate(Math.PI / 4); c.fillStyle = '#d8352a'; c.fillRect(-34, -34, 68, 68); c.restore(); words(c, '1203', w * .82, h * .5, 22, '#fff');
      c.font = '600 14px Rubik'; c.fillStyle = '#ccc'; c.textAlign = 'left'; c.fillText('GASOLINE · DOT-111 · DO NOT HUMP', 30, h * .7);
      streaks(c, w, h, 30); grime(c, w, h, 500, .25);
    });
    const geo = new Cyl(1.5, 1.5, 11, 26, 18, true).rotateX(Math.PI / 2).rotateZ(Math.PI / 2);
    tank = deformable(new THREE.Mesh(geo, toon('#fff', { map: t, side: THREE.DoubleSide, vc: true }))); tank.position.y = 2.8; grp.add(tank);
    for (const s of [-1, 1]) { const cap = new THREE.Mesh(new Ball(1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#1d1d22')); cap.rotation.x = s * Math.PI / 2; cap.scale.y = .45; cap.position.set(0, 2.8, s * 5.5); grp.add(cap); }
    const dome = new THREE.Mesh(new Cyl(.6, .6, .5, 16), toon('#2a2a30')); dome.position.y = 4.45; grp.add(dome);
    const walk = new THREE.Mesh(new Box(1.6, .06, 2.2), toon('#555')); walk.position.y = 4.32; grp.add(walk);
    const sill = new THREE.Mesh(new Box(1, .5, 12.5), toon('#222')); sill.position.y = 1.2; grp.add(sill);
  });
  const b = g.solid(null, [[1.5, 2.2, 6.6, V(0, 2.2, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
  new P.Breakable(g, { obj: grp, body: b, deform: [tank], hp: 240, name: 'Gasoline tanker', points: 600, size: 6, explosive: 2.4, ramBlast: true, burn: true, linger: 45, fireSize: 2.4, fireOff: V(0, 4, 0), centerOff: V(0, 2.8, 0) });
}
function flatcar(g, x, z, load) {
  const grp = car(g, x, z, 13, grp => {
    const deck = new THREE.Mesh(new Box(3, .35, 13), toon('#6b5a44')); deck.position.y = 1.25; grp.add(deck);
    const side = new THREE.Mesh(new Box(3.1, .3, 13.1), toon('#3a3a3a')); side.position.y = 1.0; grp.add(side);
    if (load) for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const st = new THREE.Mesh(new Box(.12, 1.2, .12), toon('#4a3a2a')); st.position.set(s * 1.45, 2, -5 + i * 2.5); grp.add(st); }
  });
  g.solid(null, [[1.5, .71, 6.5, V(0, .71, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
  if (load === 'pipes') {
    const pm = toon('#7d8a92'), geo = new Cyl(.36, .36, 11, 16, 1, true).rotateZ(Math.PI / 2);
    const rows = [[-.78, 0], [0, 0], [.78, 0], [-.39, .68], [.39, .68], [0, 1.36]];
    for (const [pz, py] of rows) {
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: '#8a9298', metalness: .7, roughness: .45, side: THREE.DoubleSide })); m.castShadow = true;
      const b = new CANNON.Body({ mass: 140, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.36, .36, 11, 10), new CANNON.Vec3(), new CANNON.Quaternion().setFromEuler(0, 0, Math.PI / 2));
      b.position.set(x, 1.8 + py, z + pz); b.allowSleep = true; g.dynamic(m, b); b.sleep();
    }
  }
  if (load === 'lumber') {
    const lt = paint(256, 64, (c, w, h) => { c.fillStyle = '#d9b47a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(120,80,40,.4)'; c.fillRect(0, i * 8, w, 1); } c.fillStyle = '#2a5aa0'; for (const x0 of [40, 128, 216]) c.fillRect(x0, 0, 8, h); words(c, 'SR&F LUMBER', w / 2, h / 2, 14, 'rgba(60,30,10,.7)'); });
    for (const [pz, py] of [[-.7, 0], [.7, 0], [0, .9]]) {
      const m = new THREE.Mesh(new Box(5.5, .85, 1.3), toon('#fff', { map: lt })); m.castShadow = true; addOutline(m, .02);
      for (const px of [-3, 3]) {
        const mm = m.clone(); const b = new CANNON.Body({ mass: 260, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(2.75, .425, .65)));
        b.position.set(x + px, 1.85 + py, z + pz); b.allowSleep = true; g.dynamic(mm, b); b.sleep();
      }
    }
  }
  return grp;
}
function hopper(g, x, z) {
  const grp = car(g, x, z, 11, grp => {
    const t = paint(512, 192, (c, w, h) => { c.fillStyle = '#4a4a50'; c.fillRect(0, 0, w, h); for (let k = 0; k < 12; k++) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(k * w / 12, 0, 4, h); } words(c, 'SLOPPY COAL CO.', w / 2, h * .35, 34, '#e8e4da'); streaks(c, w, h, 40); grime(c, w, h, 300, .3); });
    const body = new THREE.Mesh(new Box(3, 2.6, 11), toon('#fff', { map: t })); body.position.y = 2.9; grp.add(body); addOutline(body, .03);
    const coal = new THREE.Mesh(new Cyl(1.3, 1.45, 10.6, 8, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), toon('#151517')); coal.position.y = 4.15; coal.scale.y = .35; grp.add(coal);
    for (const s of [-1, 1]) { const chute = new THREE.Mesh(new Cone(.9, 1, 4), toon('#3a3a40')); chute.rotation.x = Math.PI; chute.position.set(0, 1.4, s * 2.5); grp.add(chute); }
  });
  g.solid(null, [[1.5, 2.15, 5.6, V(0, 2.15, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
}
function locomotive(g, x, z) {
  let hood;
  const grp = car(g, x, z, 18, grp => {
    const liv = paint(1024, 256, (c, w, h) => {
      c.fillStyle = '#ffc928'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, h * .62, w, h * .16); c.fillStyle = '#1d1d22'; c.fillRect(0, h * .82, w, h * .18);
      words(c, 'SLOPPY & FRY', w * .5, h * .38, 70, '#c4161c', '#5a0a0a');
      for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(w * .08 + k * 30, h * .1, 18, 40); } // radiator louvres
      streaks(c, w, h, 30); grime(c, w, h, 400, .18);
    });
    const cabT = paint(256, 256, (c, w, h) => {
      c.fillStyle = '#ffc928'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, h * .62, w, h * .16);
      c.fillStyle = '#18242c'; c.fillRect(w * .12, h * .12, w * .32, h * .3); c.fillRect(w * .56, h * .12, w * .32, h * .3); words(c, '1999', w / 2, h * .52, 46, '#1d1d22'); grime(c, w, h, 150);
    });
    const glow = paint(256, 256, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a5a20'; c.fillRect(w * .12, h * .12, w * .32, h * .3); c.fillRect(w * .56, h * .12, w * .32, h * .3); });
    const lm = toon('#fff', { map: liv, vc: true });
    hood = panelBox(2.5, 2.8, 11, [6, 7, 22], [lm, lm, toon('#ffc928', { vc: true }), toon('#222', { vc: true }), lm, lm]); hood.position.set(0, 2.7, -2.5); grp.add(hood);
    const cm = toon('#fff', { map: cabT, emissiveMap: glow, emissive: '#ffffff' });
    const cab = new THREE.Mesh(new Box(3.1, 3.4, 3.2), [cm, cm, toon('#c4161c'), toon('#222'), cm, cm]); cab.position.set(0, 3, 4.6); addOutline(cab, .03); grp.add(cab);
    const nose = new THREE.Mesh(new Box(2.6, 1.8, 2), toon('#ffc928')); nose.position.set(0, 2.2, 7.2); addOutline(nose, .03); grp.add(nose);
    const deck = new THREE.Mesh(new Box(3.2, .3, 18), toon('#1d1d22')); deck.position.y = 1.2; grp.add(deck);
    const head = new THREE.Mesh(new THREE.CircleGeometry(.22, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(5) })); head.position.set(0, 2.85, 8.21); grp.add(head);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.14, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(4) })); d.position.set(s * 1, 1.6, 8.21); grp.add(d); }
    for (const s of [-1, 1]) { const rail = new THREE.Mesh(new Cyl(.03, .03, 17).rotateX(Math.PI / 2), chrome()); rail.position.set(s * 1.55, 2.2, 0); grp.add(rail); }
    for (const zz of [-6, -3]) { const st = new THREE.Mesh(new Cyl(.22, .25, .6, 12), toon('#222')); st.position.set(0, 4.35, zz); grp.add(st); }
    const horn = new THREE.Mesh(new Cone(.12, .5, 10).rotateX(-Math.PI / 2), chrome()); horn.position.set(.4, 4.85, 4.6); grp.add(horn);
  });
  const b = g.solid(null, [[1.6, 2.4, 9, V(0, 2.4, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
  new P.Breakable(g, { obj: grp, body: b, deform: [hood], hp: 1e9, name: 'Locomotive', size: 8, dentScale: 1.2 });
  return grp;
}

// ---------- the through express ----------
// Every minute or so a train comes through on the main line and does not stop. The gates swing open, crossing lights and a bell
// give seven seconds' warning. Anything on the rails when it arrives gets wrecked; rivals know to get clear.
const EXPRESS_Z = -8, EXPRESS_SPEED = 28, FENCE_X = 99;
function expressLoco(g) {
  const grp = car(g, 0, EXPRESS_Z, 17, grp => {
    const liv = paint(1024, 256, (c, w, h) => {
      c.fillStyle = '#c8ccd2'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h * .6; y += 6) { c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, y, w, 2); } // fluted stainless
      c.fillStyle = '#c4161c'; c.fillRect(0, h * .6, w, h * .14); c.fillStyle = '#ffc928'; c.fillRect(0, h * .74, w, h * .05); c.fillStyle = '#1d1d22'; c.fillRect(0, h * .82, w, h);
      words(c, 'FRY EXPRESS', w * .42, h * .36, 64, '#c4161c', '#5a0a0a'); words(c, 'NO STOPS · NO REFUNDS', w * .42, h * .68, 22, '#fff', null);
      grime(c, w, h, 300, .12); streaks(c, w, h, 14);
    });
    const lm = toon('#fff', { map: liv });
    const body = new THREE.Mesh(new Box(3, 3.4, 13), [lm, lm, toon('#b8bcc4'), toon('#222'), lm, lm]); body.position.set(0, 3, -1.5); addOutline(body, .03); grp.add(body);
    // the bulldog nose: a stack of boxes stepping down, with the headlight and the stripes wrapping round
    const nose = new THREE.Mesh(new Box(3, 2.4, 2.4), toon('#c4161c')); nose.position.set(0, 2.5, 6.2); addOutline(nose, .03); grp.add(nose);
    const snout = new THREE.Mesh(new Box(2.8, 1.4, 1.2), toon('#ffc928')); snout.position.set(0, 1.9, 7.9); addOutline(snout, .03); grp.add(snout);
    const wind = new THREE.Mesh(new Box(2.6, .9, .1), toon('#18242c')); wind.position.set(0, 4.1, 5.06); wind.rotation.x = -.3; grp.add(wind);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(.32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(6) })); lamp.position.set(0, 2.9, 7.42); grp.add(lamp);
    for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(5) })); d.position.set(s * 1, 1.9, 8.51); grp.add(d); }
    const plow = new THREE.Mesh(new Box(3, .7, .6), toon('#2a2a2e')); plow.position.set(0, .9, 8.4); plow.rotation.x = .5; grp.add(plow);
    const horn = new THREE.Mesh(new Cone(.14, .6, 10).rotateX(-Math.PI / 2), chrome()); horn.position.set(.5, 4.95, 3); grp.add(horn);
    const stack = new THREE.Mesh(new Cyl(.25, .3, .5, 10), toon('#222')); stack.position.set(0, 4.9, -5); grp.add(stack);
  });
  return grp;
}
function expressReefer(g, i) {
  const cut = ['CRINKLE CUT', 'SHOESTRING', 'STEAK FRIES'][i % 3], col = ['#f4f2ea', '#e8e2d0', '#f0ece4'][i % 3];
  return car(g, 0, EXPRESS_Z, 14, grp => {
    const side = paint(1024, 256, (c, w, h) => {
      c.fillStyle = col; c.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 28) { c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(x, 0, 3, h); } // ribbed panels
      c.fillStyle = '#c4161c'; c.fillRect(0, h * .08, w, h * .06);
      words(c, cut, w * .5, h * .38, 62, '#c4161c', '#5a0a0a'); words(c, 'FROZEN · KEEP BELOW 0°F · DO NOT THAW IN TRANSIT', w * .5, h * .62, 22, '#2a2a30', null);
      c.fillStyle = '#5a6a7a'; c.fillRect(w * .44, h * .7, w * .12, h * .24); // the refrigeration unit grille
      for (let k = 0; k < 6; k++) { c.fillStyle = '#2a3440'; c.fillRect(w * .45, h * .72 + k * 9, w * .1, 4); }
      grime(c, w, h, 500, .14); streaks(c, w, h, 18);
    });
    const m = toon('#fff', { map: side }), roof = toon('#d8d4cc');
    const body = new THREE.Mesh(new Box(3, 3.2, 13.4), [m, m, roof, toon('#222'), toon(col), toon(col)]); body.position.y = 2.9; addOutline(body, .03); grp.add(body);
    const unit = new THREE.Mesh(new Box(2.2, .7, 1.4), toon('#7a8a9a')); unit.position.set(0, 4.85, 5.4); addOutline(unit, .02); grp.add(unit);
  });
}
function crossing(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp);
  const pole = new THREE.Mesh(new Cyl(.09, .1, 4.4, 8), toon('#e8e8e8')); pole.position.y = 2.2; addOutline(pole, .02); grp.add(pole);
  const buck = paint(256, 64, (c, w, h) => { c.fillStyle = '#f4f4ee'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4); words(c, 'RAILROAD', w / 2, h * .55, 34, '#111', null); });
  const bm = toon('#fff', { map: buck, side: THREE.DoubleSide });
  for (const r of [.7, -.7]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .5), bm); b.position.set(0, 4.1, .12); b.rotation.z = r; grp.add(b); }
  const bar = new THREE.Mesh(new Box(1.5, .12, .12), toon('#222')); bar.position.set(0, 3.1, .1); grp.add(bar);
  const lamps = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CircleGeometry(.2, 14), new THREE.MeshBasicMaterial({ color: '#3a0808' })); l.position.set(s * .62, 3.1, .2); grp.add(l);
    const hood = new THREE.Mesh(new Cyl(.24, .24, .2, 14, 1, true, 0, Math.PI).rotateX(Math.PI / 2), toon('#111', { side: THREE.DoubleSide })); hood.position.set(s * .62, 3.15, .25); grp.add(hood); return l; });
  const b = g.solid(null, [[.15, 2.2, .15, V(0, 2.2, 0)]], { pos: grp.position, quat: grp.quaternion });
  new P.Breakable(g, { obj: grp, body: b, hp: 30, name: 'Crossing signal', points: 120, size: 2, release: { mass: 80 } });
  g.noBake = (g.noBake || []).concat(lamps);
  return lamps;
}
function setupExpress(g, fenceT) {
  const cars = [expressLoco(g), expressReefer(g, 0), expressReefer(g, 1), expressReefer(g, 2)], lens = [17, 14, 14, 14];
  const bodies = cars.map((c, i) => {
    const b = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 }); b.addShape(new CANNON.Box(new CANNON.Vec3(lens[i] / 2, 2.4, 1.6)));
    b.position.set(-400, 2.4, EXPRESS_Z); b.userData = { name: 'The Fry Express', train: true }; g.W.addBody(b); return b;
  });
  g.noBake = (g.noBake || []).concat(cars);
  const lamps = [...crossing(g, 25.4, EXPRESS_Z + 3.6), ...crossing(g, 34.6, EXPRESS_Z - 3.6)];
  const red = new THREE.Color('#ff2a1a').multiplyScalar(4), off = new THREE.Color('#3a0808');
  const E = g.express = { x: -400, dir: 1, run: false, next: 30, hitT: new Map(), bellT: 0, rumbleT: 0, warned: false, horned: false, length: lens.reduce((a, b) => a + b + 1, 0) };
  const place = () => {
    let off0 = 0;
    cars.forEach((c, i) => {
      const cx = E.x - E.dir * (off0 + lens[i] / 2); off0 += lens[i] + 1;
      c.position.x = cx; c.rotation.y = E.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      bodies[i].position.set(cx, 2.4, EXPRESS_Z); bodies[i].velocity.set(E.run ? E.dir * EXPRESS_SPEED : 0, 0, 0);
    });
  };
  place();
  // the gates open as the bells start and close behind the last car
  const due = () => E.run ? Math.abs(E.x - E.dir * E.length) < FENCE_X + 6 || Math.sign(E.x - E.dir * E.length) !== E.dir : E.next < 7;
  for (const x of [-FENCE_X, FENCE_X]) trainGate(g, x, EXPRESS_Z, fenceT, due);
  // rivals read this like open water on the pier: don't be on the rails when it's coming
  const prev = g.danger; g.danger = (x, z) => (prev && prev(x, z)) || ((E.run || E.next < 1.5) && Math.abs(z - EXPRESS_Z) < 4.5 && (x - E.x) * E.dir > -E.length - 6 && (!E.run || (x - E.x) * E.dir < 110));
  g.tickers = g.tickers || [];
  g.tickers.push(dt => {
    const me = g.truck?.center();
    if (!E.run) {
      E.next -= dt;
      const warn = E.next < 7, on = warn && Math.floor(g.time * 2.4) % 2;
      lamps.forEach((l, i) => l.material.color.copy(warn && (i % 2 ? on : !on) ? red : off));
      if (warn) {
        if (!E.warned) { E.warned = true; g.say('Crossing bells: the Fry Express is coming through on the main line'); }
        if ((E.bellT -= dt) <= 0) { E.bellT = .42; sfx.crossingBell(V(me ? Math.max(-60, Math.min(60, me.x)) : 0, 3, EXPRESS_Z + 3.4)); }
      }
      if (E.next <= 0) { E.run = true; E.x = -E.dir * 230; E.hitT.clear(); E.horned = false; }
    } else {
      E.x += E.dir * EXPRESS_SPEED * dt;
      const head = V(E.x, 3, EXPRESS_Z), tail = E.x - E.dir * E.length;
      lamps.forEach((l, i) => l.material.color.copy((Math.floor(g.time * 2.4) + i) % 2 ? red : off));
      if (me && !E.horned && Math.abs(me.x - E.x) < 110 && Math.sign(me.x - E.x) === E.dir) { E.horned = true; sfx.trainHorn(head); g.after(.9, () => sfx.trainHorn(V(E.x, 3, EXPRESS_Z))); }
      if ((E.rumbleT -= dt) <= 0) { E.rumbleT = .3; if (me) { const at = V(Math.max(Math.min(E.x, tail), Math.min(Math.max(E.x, tail), me.x)), 1, EXPRESS_Z); sfx.rumble(at); g.quake?.(at, .3, 30, 450); } }
      if (Math.random() < dt * 8) g.fx.emit('smoke', V(E.x - E.dir * 5, 5.2, EXPRESS_Z), { vel: V(-E.dir * 6, 3, 0), size: 1.2, grow: 4, life: 1.6, shade: .25, opacity: .6 });
      // anything on the rails between head and tail gets wrecked, once per pass
      const lo = Math.min(E.x, tail) - 1.5, hi = Math.max(E.x, tail) + 1.5;
      for (const t of g.trucks) {
        if (t.dead || E.hitT.has(t)) continue; const c = t.center();
        if (c.x > lo && c.x < hi && Math.abs(c.z - EXPRESS_Z) < 2.9 && c.y < 6) {
          E.hitT.set(t, true); const side = Math.sign(c.z - EXPRESS_Z) || 1, dir = V(E.dir, .35, side * .6).normalize();
          t.hit(c.clone().add(V(-E.dir * 1.2, 0, 0)), dir, 140, 1.6, 'ram', null);
          t.push(c, dir, 5200); g.stampEvent('express', null, t); t.damage(70, 'Hit by the Fry Express');
          g.fx.sparks(c, 40); sfx.crunch(2, c); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? 1 : .4);
          if (t !== g.truck || true) g.say(`${t.name} met the Fry Express`);
        }
      }
      for (const br of g.breakables) { if (br.broken) continue; const c = br.center(); if (c.x > lo && c.x < hi && Math.abs(c.z - EXPRESS_Z) < 2.2) br.hit(c, V(E.dir, .3, 0), 9999, 1, 'ram', null); }
      if (Math.abs(tail) > 235 && Math.sign(tail) === E.dir) { E.run = false; E.dir = -E.dir; E.next = 48 + Math.random() * 24; E.warned = false; E.x = E.dir * -400; }
    }
    place();
  });
}

// ---------- buildings ----------
function brickTex() {
  return paint(512, 512, (c, w, h) => {
    c.fillStyle = '#8f8070'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 32; r++) for (let k = 0; k < 9; k++) {
      const x = k * 64 - (r % 2) * 32, y = r * 16, t = Math.random();
      c.fillStyle = `rgb(${140 + t * 40},${55 + t * 20},${40 + t * 15})`; c.fillRect(x + 2, y + 2, 60, 12);
    }
    grime(c, w, h, 500, .15);
  });
}
function depot(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp);
  const brick = brickTex(); brick.wrapS = brick.wrapT = THREE.RepeatWrapping; brick.repeat.set(4, 2);
  const front = paint(2048, 512, (c, w, h) => {
    c.fillStyle = '#9a5a44'; c.fillRect(0, 0, w, h);
    for (let r = 0; r < 64; r++) for (let k = 0; k < 64; k++) { const t = Math.random(); c.fillStyle = `rgb(${135 + t * 40},${58 + t * 20},${42 + t * 15})`; c.fillRect(k * 34 - (r % 2) * 17 + 1, r * 9 + 1, 32, 7); }
    // arched windows and doors facing the platform
    for (let k = 0; k < 9; k++) {
      const cx = w * (.08 + k * .105), door = k === 4;
      c.fillStyle = '#c9b48a'; c.fillRect(cx - 52, door ? h * .3 : h * .22, 104, door ? h * .7 : h * .5); c.beginPath(); c.arc(cx, door ? h * .3 : h * .22, 52, Math.PI, 0); c.fill();
      c.fillStyle = door ? '#4a2a1a' : '#ffd98a'; c.fillRect(cx - 42, door ? h * .32 : h * .24, 84, door ? h * .68 : h * .44); c.beginPath(); c.arc(cx, door ? h * .32 : h * .24, 42, Math.PI, 0); c.fill();
      if (!door) { c.fillStyle = '#4a3a2a'; c.fillRect(cx - 3, h * .14, 6, h * .54); c.fillRect(cx - 42, h * .42, 84, 5); }
    }
    c.fillStyle = '#e8dcc0'; c.fillRect(0, h * .8, w, 10);
    // posters between windows
    [['SLOPPY RIDES', 'TONITE · 9PM', '#c4161c'], ['EL JEFE', 'TACOS 2 FOR $5', '#1f9d55'], ['TRAIN DELAYED', 'AGAIN', '#2f6fb0']].forEach(([a, b2, col], i) => {
      const px = w * (.135 + i * .31); c.fillStyle = '#f4ecd8'; c.fillRect(px, h * .5, 90, 120); c.fillStyle = col; c.fillRect(px + 6, h * .5 + 6, 78, 60);
      words(c, a, px + 45, h * .5 + 36, a.length > 8 ? 12 : 17, '#fff'); c.font = '700 11px Rubik'; c.fillStyle = '#222'; c.textAlign = 'center'; c.fillText(b2, px + 45, h * .5 + 90);
    });
    grime(c, w, h, 1500, .12);
  });
  const glow = paint(1024, 256, (c, w, h) => { c.scale(.5, .5); w *= 2; h *= 2; c.fillStyle = '#000'; c.fillRect(0, 0, w, h); for (let k = 0; k < 9; k++) { if (k === 4) continue; const cx = w * (.08 + k * .105); c.fillStyle = '#a07a3a'; c.fillRect(cx - 42, h * .24, 84, h * .44); c.beginPath(); c.arc(cx, h * .24, 42, Math.PI, 0); c.fill(); } });
  const fm = toon('#fff', { map: front, emissiveMap: glow, emissive: '#ffffff' }), bm = toon('#fff', { map: brick });
  const hall = new THREE.Mesh(new Box(34, 9, 11), [bm, bm, toon('#3a3238'), bm, bm, fm]); hall.position.set(0, 4.5, 0); grp.add(hall); addOutline(hall, .05);
  serviceWall(grp, { z: 5.5, len: 34, h: 9, every: 4.4 }); for (const s of [-1, 1]) serviceWall(grp, { x: s * 17, ry: s * Math.PI / 2, len: 11, h: 9, every: 3.6, kinds: ['window', 'door', 'meter'] });
  // gabled slate roof
  const roofT = paint(256, 256, (c, w, h) => { c.fillStyle = '#3a3a48'; c.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let k = 0; k < 9; k++) { c.fillStyle = `rgba(${20 + Math.random() * 30},${20 + Math.random() * 30},${35 + Math.random() * 30},.9)`; c.fillRect(k * 32 - (r % 2) * 16, r * 16, 30, 14); } });
  roofT.wrapS = roofT.wrapT = THREE.RepeatWrapping; roofT.repeat.set(6, 2);
  const shape = new THREE.Shape([new THREE.Vector2(-6.2, 0), new THREE.Vector2(6.2, 0), new THREE.Vector2(0, 4)]);
  const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 35, bevelEnabled: false }).translate(0, 0, -17.5).rotateY(Math.PI / 2), toon('#fff', { map: roofT })); roof.position.y = 9; grp.add(roof); addOutline(roof, .05);
  // clock tower
  const tower = new THREE.Mesh(new Box(5, 9, 5), bm); tower.position.set(0, 13.5, 0); grp.add(tower); addOutline(tower, .04);
  const clockT = paint(256, 256, (c, w, h) => {
    c.fillStyle = '#f6efd8'; c.beginPath(); c.arc(128, 128, 120, 0, 7); c.fill(); c.strokeStyle = '#2a1a10'; c.lineWidth = 8; c.stroke();
    c.font = '700 26px Georgia, serif'; c.fillStyle = '#2a1a10'; c.textAlign = 'center'; c.textBaseline = 'middle';
    ['XII', 'III', 'VI', 'IX'].forEach((n, i) => { const a = i * Math.PI / 2 - Math.PI / 2; c.fillText(n, 128 + Math.cos(a) * 92, 128 + Math.sin(a) * 92); });
    c.lineWidth = 9; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + 55, 128 - 20); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 - 12, 128 - 85); c.stroke();
  });
  for (const s of [-1, 1]) { const cf = new THREE.Mesh(new THREE.CircleGeometry(1.7, 32), new THREE.MeshBasicMaterial({ map: clockT, color: new THREE.Color(1.4, 1.3, 1.1) })); cf.position.set(0, 15, s * 2.52); if (s < 0) cf.rotation.y = Math.PI; grp.add(cf); }
  const spire = new THREE.Mesh(new Cone(3.8, 5, 4).rotateY(Math.PI / 4), toon('#2f5a4a')); spire.position.y = 20.5; grp.add(spire); addOutline(spire, .04);
  const vane = new THREE.Mesh(new Box(.06, 1.6, .06), toon('#222')); vane.position.y = 23.6; grp.add(vane);
  // big sign facing the tracks
  const signT = paint(1024, 160, (c, w, h) => { c.fillStyle = '#1f3a2e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d9b45a'; c.lineWidth = 8; c.strokeRect(8, 8, w - 16, h - 16); words(c, 'SLOPPY JUNCTION', w / 2, h * .45, 72, '#f2d58a'); c.font = '600 20px Georgia, serif'; c.fillStyle = '#d9b45a'; c.textAlign = 'center'; c.fillText('EST. 1911  ·  ELEV. 1,204 FT', w / 2, h * .82); });
  const sign = new THREE.Mesh(new Box(14, 2.2, .3), [toon('#1f3a2e'), toon('#1f3a2e'), toon('#1f3a2e'), toon('#1f3a2e'), toon('#1f3a2e'), toon('#fff', { map: signT })]);
  sign.position.set(0, 7.4, -5.7); sign.rotation.y = Math.PI; grp.add(sign);
  grp.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  g.solid(null, [[17, 4.5, 5.5, V(0, 4.5, 0)], [2.5, 9, 2.5, V(0, 9, 0)]], { pos: grp.position, quat: grp.quaternion });
  // platform and canopy along the tracks side (-z)
  const plat = new THREE.Mesh(new Box(46, .35, 6), toon('#a8a090')); plat.position.set(x, .175, z - 9); plat.receiveShadow = true; g.add(plat);
  const edge = new THREE.Mesh(new Box(46, .02, .4), toon('#ffd23f')); edge.position.set(x, .36, z - 11.8); g.add(edge);
  g.solid(null, [[23, .175, 3]], { pos: plat.position, quat: new THREE.Quaternion() });
  for (const s of [-1, 1]) g.ramp(x + s * 25.5, z - 9, s > 0 ? -Math.PI / 2 : Math.PI / 2, 3, 6, .35, toon('#a8a090'));
  const canopy = new THREE.Mesh(new Box(40, .25, 5), toon('#2f5a4a')); canopy.position.set(x, 4.2, z - 9); canopy.rotation.x = -.06; canopy.castShadow = true; g.add(canopy); addOutline(canopy, .04);
  for (let k = 0; k < 7; k++) { const px = x - 18 + k * 6; const post = new THREE.Mesh(new Cyl(.12, .12, 4.1, 8), toon('#2f5a4a')); post.position.set(px, 2.2, z - 9); post.castShadow = true; g.add(post); g.solid(null, [[.15, 2.1, .15]], { pos: post.position, quat: new THREE.Quaternion() }); }
}
function waterTower(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp);
  const legM = toon('#5a4a3a');
  for (const [lx, lz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { const l = new THREE.Mesh(new Cyl(.25, .3, 12, 8), legM); l.position.set(lx, 6, lz); grp.add(l); g.solid(null, [[.3, 6, .3]], { pos: V(x + lx, 6, z + lz), quat: new THREE.Quaternion() }); }
  for (let y of [4, 8]) for (const [a, b] of [[[-3, -3], [3, -3]], [[3, -3], [3, 3]], [[3, 3], [-3, 3]], [[-3, 3], [-3, -3]]]) {
    const m = new THREE.Mesh(new Box(.12, .12, 6), legM); m.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); m.lookAt(grp.position.clone().add(V(b[0], y, b[1]))); m.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); grp.add(m);
  }
  const tankT = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#c9c2b0'; c.fillRect(0, 0, w, h); for (let k = 0; k < 24; k++) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(k * w / 24, 0, 3, h); }
    for (const x0 of [w * .25, w * .75]) { words(c, 'SLOPPY', x0, h * .4, 70, '#c4161c', '#fff'); words(c, 'JCT', x0, h * .7, 50, '#1f3a2e'); }
    streaks(c, w, h, 60); rust(c, w, h, 30);
  });
  const tank = new THREE.Mesh(new Cyl(4.2, 4.2, 5.5, 32), toon('#fff', { map: tankT })); tank.position.y = 14.8; grp.add(tank); addOutline(tank, .05);
  const cap = new THREE.Mesh(new Cone(4.6, 2.6, 32), toon('#5a5048')); cap.position.y = 18.85; grp.add(cap); addOutline(cap, .04);
  const ball = new THREE.Mesh(new Ball(.35, 12, 12), toon('#c4161c')); ball.position.y = 20.3; grp.add(ball);
  const spout = new THREE.Mesh(new Cyl(.25, .25, 4).rotateZ(Math.PI / 2.5), toon('#3a3a3a')); spout.position.set(4.6, 11.5, 0); grp.add(spout);
  const lad = new THREE.Mesh(new Box(.5, 12, .06), toon('#888')); lad.position.set(-3.4, 6, -3.4); grp.add(lad);
  grp.traverse(m => { if (m.isMesh) m.castShadow = true; });
}
function mound(g, x, z, yaw, w, h, top, mat, junk) {
  const d = V(Math.sin(yaw), 0, Math.cos(yaw)), len = h * 3.2;
  g.ramp(x - d.x * (top / 2 + len / 2), z - d.z * (top / 2 + len / 2), yaw, len, w, h, mat);
  g.ramp(x + d.x * (top / 2 + len / 2), z + d.z * (top / 2 + len / 2), yaw + Math.PI, len, w, h, mat);
  const t = new THREE.Mesh(new Box(w, .4, top), mat); t.position.set(x, h - .2, z); t.rotation.y = yaw; t.castShadow = t.receiveShadow = true; g.add(t);
  g.solid(t, [[w / 2, .2, top / 2]]);
  // clutter piled on the sides so it reads as a heap, not a ramp. Each piece is loose: drive through and it's kicked
  // away (tyres bounce, drums and panels clang, rocks clatter). One instanced mesh per shape keeps it cheap.
  const shapes = junk ? [[new Box(1, .4, 1.3), [.5, .2, .65]], [new Cyl(.4, .4, .3, 10), [.4, .15, .4]], [new THREE.TorusGeometry(.35, .12, 6, 12), [.45, .45, .12]]] : [[new THREE.DodecahedronGeometry(.8), [.55, .55, .55]]];
  const cols = ['#5a4a3a', '#3a4a55', '#7a3a2a', '#444444', '#8a7a5a', '#1c1c1c'].map(c => new THREE.Color(c));
  const pieces = [];
  for (let i = 0; i < (junk ? 40 : 18); i++) {
    const sz = rnd(.4, 1.4), k = Math.floor(Math.random() * shapes.length);
    const side = Math.random() < .5 ? -1 : 1, along = rnd(-1, 1) * (top / 2 + len * .9);
    const px = x + d.z * side * (w / 2 + rnd(-.2, .8)) + d.x * along, pz = z - d.x * side * (w / 2 + rnd(-.2, .8)) + d.z * along;
    const hy = Math.max(.2, h * (1 - Math.max(0, Math.abs(along) - top / 2) / len)) * rnd(.4, 1);
    pieces.push({ k, sz, pos: V(px, hy * .6, pz), rot: new THREE.Euler(rnd(0, 3), rnd(0, 3), rnd(0, 3)), col: junk ? pick(cols) : null });
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();
  const ims = shapes.map(([geo], k) => { const list = pieces.filter(p => p.k === k); const im = new THREE.InstancedMesh(geo, junk ? toon('#fff') : mat, Math.max(1, list.length)); im.count = list.length;
    list.forEach((p, i) => { p.i = i; M4.compose(p.pos, Q.setFromEuler(p.rot), V(p.sz, p.sz, p.sz)); im.setMatrixAt(i, M4); if (p.col) im.setColorAt(i, p.col); });
    im.castShadow = im.receiveShadow = true; g.add(im); return im; });
  for (const p of pieces) crushable(g, p.pos.x, p.pos.z, Math.max(.35, p.sz * .5), (t, sp, dir) => {
    const im = ims[p.k]; M4.makeScale(0, 0, 0); im.setMatrixAt(p.i, M4); im.instanceMatrix.needsUpdate = true;
    const [geo, he] = shapes[p.k], m = new THREE.Mesh(geo, junk ? toon('#' + p.col.getHexString()) : mat); m.scale.setScalar(p.sz); m.position.copy(p.pos); m.rotation.copy(p.rot);
    const b = new CANNON.Body({ mass: junk ? 6 * p.sz : 20 * p.sz, material: g.mats.debris }); b.addShape(new CANNON.Box(new CANNON.Vec3(he[0] * p.sz, he[1] * p.sz, he[2] * p.sz)));
    b.position.copy(p.pos); b.quaternion.copy(m.quaternion); b.velocity.set(dir.x * sp * rnd(.4, .8) + rnd(-2, 2), rnd(2, 5), dir.z * sp * rnd(.4, .8) + rnd(-2, 2)); b.angularVelocity.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); b.userData = { ignoreDamage: true };
    g.onDebris(m, b);
    if (!junk) sfx.impact('stone', .7, p.pos); else if (p.k === 2) sfx.impact('rubber', .8, p.pos); else sfx.metalHit(.5 + p.sz * .3, p.pos, { against: 'metal', heavy: .3, key: 'mh-junk' });
  }, { min: 2.5 });
}
function skyDome(top, mid, bot) {
  const t = paint(4, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(.55, mid); gr.addColorStop(.75, bot); gr.addColorStop(1, bot); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  const m = new THREE.Mesh(new Ball(380, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -1; return m;
}

// The yard's roads: nobody ever paved them. Two pale wheel tracks pressed hard, a darker rough middle, ragged shoulders. Painted into
// the lot's wear map (sitemap.js), so they cost nothing to draw.
const ROADS = [
  [[6, 80], [6, 56], [5, 42], [-4, 34], [-14, 33]], [[6, 54], [8, 42], [16, 34], [28, 32]], // in from the street
  [[-58, 38], [-40, 34], [-14, 33], [10, 32], [30, 32], [48, 36], [64, 39.5], [82, 40]], // stacks to scrapyard, past everything
  [[-40, 34], [-54, 37], [-66, 41], [-78, 41.5], [-86.5, 33], [-79, 24.4], [-64, 23.6]], // round to the foot of the plywood
  [[-64, 40], [-76, 45], [-77, 53], [-66, 57]], // the loading dock
  [[24, 32], [30, 22], [30, 0], [30, -46], [24, -56], [8, -58], [-50, -58], [-74, -54]], // over the crossing to the sidings
  [[30, 12], [18, 4], [0, -2], [-14, -3]], // the depot platform
];
function dirtRoads(c, W, H, ppm) {
  const at = ([x, z]) => [W / 2 + x * ppm, H / 2 + z * ppm]; c.lineCap = 'round'; c.lineJoin = 'round';
  const line = (pts, off, w, style) => { c.strokeStyle = style; c.lineWidth = w * ppm; c.beginPath(); // a smooth curve through the points, `off` metres to one side
    const P = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', .3).getSpacedPoints(60);
    P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(60, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, [x, y] = at([p.x - (b.z - a.z) / l * off, p.z + (b.x - a.x) / l * off]); c[i ? 'lineTo' : 'moveTo'](x, y); }); c.stroke(); };
  for (const r of ROADS) for (const [w, a] of [[8.6, .12], [7.2, .18], [6, .2]]) line(r, 0, w, `rgba(255,255,255,${a})`);
  for (const r of ROADS) { for (const s of [-1.05, 1.05]) { line(r, s, .8, 'rgba(255,255,255,.4)'); line(r, s + .45 * Math.sign(s), .22, 'rgba(0,0,0,.4)'); line(r, s - .45 * Math.sign(s), .2, 'rgba(0,0,0,.34)'); } line(r, 0, .9, 'rgba(0,0,0,.18)'); }
}

export const railyard = {
  id: 'railyard', puddles: { n: 14, rects: [[-10, 29, 60, 36], [-60, 40, 60, 70], [-14, -2, 60, 12], [-70, -64, 85, -50]] }, name: 'Sloppy Junction', place: 'Rail yard',
  blurb: 'Dusk at the switching yard. Thread the gaps between boxcars, drive up the plywood and jump the containers, wreck the depot platform, and do not hit the gasoline tanker. Or do.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#3a2440'); S.fog = new THREE.Fog('#6e5272', 70, 260);
    sky(g, { top: '#1a1236', top2: '#3a2456', mid: '#c8664e', bot: '#f8b45c', ground: '#6e5272', dir: V(-.97, .1, .19), body: 'sun', bodySize: 60, bodyColor: '#ffc890', glowInner: 'rgba(255,200,140,.95)', glowOuter: 'rgba(255,120,90,.35)', stars: 300,
      clouds: { n: 26, lit: '#ffb45a', shade: '#5e3a52', rim: 'rgba(255,220,170,.9)', el: [.04, .3] }, birds: 'crows' });
    // low sun from the west, sky light from the purple dusk
    S.add(new THREE.HemisphereLight('#b49cff', '#7a4a30', 1.15));
    const sun = (g.sun = new THREE.DirectionalLight('#ffb46e', 2.3)); sun.position.set(-60, 40, 20); sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 200 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
    S.add(sun, sun.target);

    // ground: packed dirt and gravel
    const dirt = paint(512, 512, (c, w, h) => { c.fillStyle = '#6b5a48'; c.fillRect(0, 0, w, h); for (let i = 0; i < 12000; i++) { const t = 70 + Math.random() * 60; c.fillStyle = `rgba(${t + 20},${t},${t - 20},.6)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
    dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping; dirt.repeat.set(26, 21);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 210), toon('#fff', { map: dirt })); // the yard's dirt; the valley's grass (horizons.js) carries on past it
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; S.add(ground);
    wear(g, 210, 170, { dark: '#2a1e14', light: '#b8a080', patches: 90, tracks: 24, stains: 40, strength: 1.7, extra: dirtRoads }); // years of switch engines and spilled diesel, and the roads they've worn

    g.bounds = { x: 95, z: 72 };
    g.spawn = { pos: V(-5, 1.4, 30), yaw: Math.PI / 2 };
    g.spawns = [{ pos: V(-5, 0, 30), yaw: Math.PI / 2 }, { pos: V(42, 0, 30), yaw: -Math.PI / 2 }, { pos: V(10, 0, 8), yaw: Math.PI }, { pos: V(-30, 0, 62), yaw: Math.PI },
      { pos: V(30, 0, 62), yaw: Math.PI }, { pos: V(-80, 0, 2), yaw: Math.PI / 2 }, { pos: V(84, 0, -56), yaw: -Math.PI / 2 }, { pos: V(-60, 0, -56), yaw: Math.PI / 2 }];
    g.pickupSpots = [{ kind: 'oil', pos: V(16, 0, 32) }, { kind: 'oil', pos: V(-75, 0, 8) }, { kind: 'oil', pos: V(60, 0, -14) }, { kind: 'oil', pos: V(0, 0, 64) },
      { kind: 'ammo', pos: V(6, 0, 23) }, { kind: 'ammo', pos: V(34, 0, 57) }, { kind: 'ammo', pos: V(72, 0, 46) }, { kind: 'ammo', pos: V(-22, 0, -54) }, { kind: 'ammo', pos: V(0, 0, -14) }, { kind: 'special', pos: STACKS.prize.clone() }];

    // the tracks: the main line, then the ladder off its west end (each siding leaves the one before it), then the container spur off its east end
    const D = 38, R = 14, bend = 2 * R * (1 - Math.cos(D * Math.PI / 180)), sin = Math.sin(D * Math.PI / 180), cos = Math.cos(D * Math.PI / 180), W0 = -92;
    const across = dz => (dz - bend) / sin, reach = dz => 2 * R * sin + across(dz) * cos; // the slanted run that shifts a track dz sideways, and how far along that takes it
    const END = 85, sidings = [-20, -32, -44].map(z => { const dz = EXPRESS_Z - z; return { z, x: W0 + reach(dz), path: trackPath(W0, EXPRESS_Z, 0, [[R, -D], across(dz), [R, D], END - W0 - reach(dz)]) }; });
    const SPUR = 14, spurX = 45, spurW = -91, spur = trackPath(spurX, EXPRESS_Z, 180, [[R, -D], across(SPUR - EXPRESS_Z), [R, D], spurX - reach(SPUR - EXPRESS_Z) - spurW]);
    layTracks(g, [[[-250, EXPRESS_Z], [250, EXPRESS_Z]], ...sidings.map(s => s.path), spur]);
    for (const s of sidings) bufferStop(g, END + .6, s.z, -1); bufferStop(g, spurW - .6, SPUR, 1);
    switchStand(g, W0 + 1, EXPRESS_Z + 2.6); switchStand(g, spurX - 1, EXPRESS_Z - 2.6); for (const s of sidings.slice(0, 2)) switchStand(g, s.x - R * sin - 1, s.z + 5.4);
    for (const z of [EXPRESS_Z, ...sidings.map(s => s.z)]) plankCrossing(g, 30, z);
    // the spare cars. Gaps between them are truck-wide or shut, never in between, and every siding keeps the crossing clear
    locomotive(g, -43.6, -32); boxcar(g, -21.4, -32, 2); tanker(g, -2, -32); boxcar(g, 12, -32, 3); boxcar(g, 44, -32, 4); tanker(g, 64, -32);
    flatcar(g, -52, -20, 'pipes'); flatcar(g, -32, -20, 'lumber');
    flatcar(g, 0, -20); flatcar(g, 13.6, -20);
    g.solid(null, [[.4, .71, 1.4, V(0, .71, 0)]], { pos: V(6.8, 0, -20), quat: new THREE.Quaternion() }); // bridge between the two flatcars
    g.ramp(-10.5, -20, Math.PI / 2, 8, 3, 1.42, surf('boards', 1, 3));
    boxcar(g, 48, -20, 5); hopper(g, 68, -20);
    boxcar(g, -20, -44, 7); boxcar(g, 6, -44, 6); tanker(g, 46, -44); locomotive(g, 71, -44).rotation.y = -Math.PI / 2;
    for (const [x, z] of [[-20, -14], [23, -26], [37, -14], [-74, -26], [80, -14]]) P.signalMast(g, x, z, rnd(0, 6));

    // depot and platform
    depot(g, -40, 6);
    for (let k = 0; k < 5; k++) P.bench(g, -58 + k * 8, -1.2, Math.PI);
    P.luggageCart(g, -26, -4, .2); P.luggageCart(g, -54, -5, -.3);
    P.vendingMachine(g, -24.5, -1.1, Math.PI); P.vendingMachine(g, -60, 0, Math.PI);
    for (const x of [-48, -34, -14]) P.trashCan(g, x, -.2);
    P.hydrant(g, -19, 9); P.hydrant(g, 14, 22); P.hydrant(g, 46, 42);
    for (let i = 0; i < 2; i++) P.propaneTank(g, -15 + i * .8, 9);
    // water tower, and lamps along the yard road
    waterTower(g, 20, 46);
    for (const [x, z, ry] of [[-2, 39.5, Math.PI], [40, 27, 0], [56, 45, Math.PI], [-30, 40, Math.PI], [-52, 41, Math.PI], [-92.5, 40, Math.PI / 2], [12, 60, -Math.PI / 2], [0, 68, Math.PI / 2], [36, -52, Math.PI], [-10, -64, 0], [-44, -64, 0]]) P.lampPost(g, x, z, ry);

    // junkyard (east): scrap mounds, wrecked cars, tires, barrels
    const scrap = paint(512, 512, (c, w, h) => { // trodden-down scrap, seen from above: torn sheet, pipe, bar, springs and washers, each lying in its own shadow; tiles without a seam
      c.fillStyle = '#4a3a2c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = pick(['rgba(20,12,8,.35)', 'rgba(150,104,64,.3)', 'rgba(110,56,26,.35)']); c.fillRect(rnd(0, w), rnd(0, h), rnd(1, 5), rnd(1, 4)); }
      const RUST = ['#7a3e22', '#8c4a26', '#5e3220', '#6b5a48', '#54504c', '#73706a', '#3c4852', '#87683e'];
      for (let i = 0; i < 330; i++) { const x = rnd(0, w), y = rnd(0, h), a = rnd(0, 6.28), k = i < 120 ? 0 : Math.random(), q = i < 120 ? rnd(26, 58) : rnd(12, 34), col = pick(RUST), r2 = Math.random();
        const piece = off => { c.beginPath(); if (k < .4) { c.moveTo(-q / 2, -q * .3); c.lineTo(q * (.2 + r2 * .3), -q * .34); c.lineTo(q / 2, q * .1); c.lineTo(q * r2 * .3, q * .32); c.lineTo(-q * .46, q * .24); c.closePath(); } else if (k < .75) c.rect(-q * .8, -2.4, q * 1.6, 4.8); else if (k < .9) { c.arc(0, 0, q * .32, 0, 6.29); c.arc(0, 0, q * .17, 0, 6.29, true); } else c.rect(-q * .3, -q * .2, q * .6, q * .4); };
        for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { if (x + dx < -60 || x + dx > w + 60 || y + dy < -60 || y + dy > h + 60) continue;
          c.save(); c.translate(x + dx + 2.5, y + dy + 4); c.rotate(a); c.fillStyle = 'rgba(12,7,5,.55)'; piece(); c.fill(); c.restore();
          c.save(); c.translate(x + dx, y + dy); c.rotate(a); c.fillStyle = col; piece(); c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,214,170,.28)'; c.stroke(); if (k < .4) { c.fillStyle = 'rgba(0,0,0,.2)'; for (let n = -2; n < 3; n++) c.fillRect(n * q * .13, -q * .22, 1.6, q * .42); } c.restore(); } } });
    const scrapM = toon('#fff', { map: scrap });
    mound(g, 70, 20, 0, 9, 2.6, 4, scrapM, true); mound(g, 62, 52, Math.PI / 2, 8, 3.4, 3, scrapM, true);
    const carCols = ['#5a7d9a', '#9a5a4a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#3a3a3a', '#a8a8a0'];
    [[56, 8, .3], [82, 10, 1.4], [84, 34, -.4], [52, 30, 2.2], [76, 62, .8], [46, 58, -1.1], [88, 52, 2.8]].forEach(([x, z, y], i) => P.junkCar(g, x, z, y, carCols[i], { junk: true }));
    for (const [x, z, n] of [[60, 45.4, 4], [61.2, 45.8, 3], [86, 22, 5], [48, 44, 2], [90, 64, 4]]) P.tireStack(g, x, z, n);
    for (let i = 0; i < 7; i++) P.oilDrum(g, rnd(46, 90), rnd(2, 66), { kind: pick(['fuel', 'oil', 'oil', 'water']) });
    // crusher: a big static machine to bump into
    const crT = (w, seams) => toon('#fff', { map: paint(512, 256, (c, W, H) => { // the crusher's hide: plate steel in tired yellow, hazard stripes at the mouth, hydraulic lines, rust wherever cars have scraped it
      c.fillStyle = '#d0a21e'; c.fillRect(0, 0, W, H); for (let k = 0; k < seams; k++) { const x = k * W / seams; c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, 0, 4, H); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x + 4, 0, 2, H); for (let y = 14; y < H; y += 24) { c.fillStyle = 'rgba(40,24,8,.55)'; c.fillRect(x + 10, y, 4, 4); } }
      c.fillStyle = '#1d1c1c'; c.fillRect(0, H * .8, W, H * .2); c.fillStyle = '#e8b820'; for (let k = -1; k < W / 40; k++) { c.beginPath(); c.moveTo(k * 40, H); c.lineTo(k * 40 + 20, H); c.lineTo(k * 40 + 20 + 40, H * .8); c.lineTo(k * 40 + 40, H * .8); c.fill(); }
      c.fillStyle = '#33353a'; c.fillRect(W * .08, H * .2, W * .22, H * .34); for (let y = H * .23; y < H * .52; y += 9) { c.fillStyle = '#101114'; c.fillRect(W * .095, y, W * .19, 5); } c.fillStyle = '#2a2c30'; for (const x of [.56, .6, .64]) c.fillRect(W * x, 0, 7, H * .8); c.fillStyle = '#c0c4c6'; c.fillRect(W * .74, H * .08, W * .05, H * .72); c.fillStyle = 'rgba(255,255,255,.5)'; c.fillRect(W * .75, H * .08, W * .01, H * .72);
      rust(c, W, H, 34); streaks(c, W, H, 40); grime(c, W, H, 700, .25); }) }), crS = crT(9, 6), crF = crT(6, 4);
    const cr = new THREE.Mesh(new Box(6, 4, 9), [crS, crS, surf('plate', 2, 3, '#c9a020'), toon('#222'), crF, crF]); cr.position.set(88, 2, 40); cr.userData.noBake = true; cr.castShadow = true; addOutline(cr, .04); S.add(cr); g.solid(cr, [[3, 2, 4.5]]);
    magnetCrane(g, { x: 93.2, z: 40, crusher: V(88, 0, 40) });

    // container stacks (west): a climb with a gap to jump and a prize on top (stacks.js)
    containerStacks(g); const K = STACKS.clear, off = (x, z) => x > K.x0 && x < K.x1 && z > K.z0 && z < K.z1; // nothing loose starts inside them
    const spot = (x0, x1, z0, z1) => { let x, z; do { x = rnd(x0, x1); z = rnd(z0, z1); } while (off(x, z)); return [x, z]; };
    P.container(g, -82, 0, 60, .1, '#1f9d55', 'EL JEFE IMPORTS', true); P.container(g, -82, 2.6, 60.2, .04, '#e0a72a', 'GRUBCO', true);
    P.container(g, -38, 0, 48, .4, '#c4161c', 'SLOPPY LINES', false); P.container(g, -64, 0, 6, -.2, '#2f6fb0', 'PAN-PACIFIC NOODLE', false);
    // loading dock with a ramp, to launch off
    const dock = new THREE.Mesh(new Box(12, 1.6, 8), [surf('concrete', 2, .5), surf('concrete', 2, .5), surf('concrete', 3, 2), surf('concrete', 3, 2), surf('concrete', 3, .5), surf('concrete', 3, .5)]); dock.position.set(-54, .8, 57); dock.castShadow = dock.receiveShadow = true; addOutline(dock, .04); S.add(dock); g.solid(dock, [[6, .8, 4]]);
    g.ramp(-63, 57, Math.PI / 2, 6, 5, 1.6, surf('boards', 1, 2));

    // gravel piles in the middle of the yard
    const grav = surf('stone', 1, 1.6, '#b9ab98');
    mound(g, -12, 52, Math.PI / 2, 10, 3, 2, grav, false);

    // scatter: crates (some full of hot sauce or soda), pallets, cones, drums, propane cage
    for (let i = 0; i < 11; i++) P.crate(g, ...spot(-70, 40, -2, 64), { size: pick([.9, 1.1, 1.3]) });
    for (let i = 0; i < 6; i++) P.crate(g, -57 + i * 1.2, 51, { kind: 'sauce', size: 1 });
    for (let i = 0; i < 5; i++) P.pallet(g, ...spot(-80, 60, 0, 64));
    for (let i = 0; i < 10; i++) P.cone(g, 38 + (i % 5) * 2.4, 14 + Math.floor(i / 5) * 6);
    for (let i = 0; i < 6; i++) P.oilDrum(g, -10 + (i % 3) * .9, 7 + Math.floor(i / 3) * .9, { kind: 'fuel' });
    for (let i = 0; i < 5; i++) P.trashCan(g, ...spot(-70, 70, 20, 40));

    // no fence: storage tracks, cars and spoil banks close the yard in (edges.js). Chain-link only at the gates, one for the train at each end and the
    // street's at the south (locked: it's after hours), with a short wing either side running into the banks
    const fenceT = paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(190,190,195,.9)'; c.lineWidth = 2; for (let i = -h; i < w; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); } });
    fenceT.wrapS = THREE.RepeatWrapping;
    const B = g.bounds, FZ = B.z + 4, postM = toon('#777'), HOLE = 3.6;
    const run = (x0, z0, x1, z1) => { const w = Math.hypot(x1 - x0, z1 - z0), ry = z0 === z1 ? 0 : Math.PI / 2, t = fenceT.clone(); t.repeat.set(w / 3, 1); t.needsUpdate = true;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), fenceMat(t, '#bbb')); f.position.set((x0 + x1) / 2, 1.6, (z0 + z1) / 2); f.rotation.y = ry; S.add(f);
      for (let k = 0, n = Math.ceil(w / 6); k <= n; k++) { const p = new THREE.Mesh(new Cyl(.06, .06, 3.6, 6), postM); p.position.set(x0 + (x1 - x0) * k / n, 1.8, z0 + (z1 - z0) * k / n); S.add(p); } };
    run(-1, FZ, 6 - 4.2, FZ); run(6 + 4.2, FZ, 13, FZ);
    for (const x of [-FENCE_X, FENCE_X]) { run(x, EXPRESS_Z - HOLE - 3.4, x, EXPRESS_Z - HOLE); run(x, EXPRESS_Z + HOLE, x, EXPRESS_Z + HOLE + 3.4); }
    setupExpress(g, fenceT);
    { const t = paint(64, 256, (c, w, h) => { c.fillStyle = '#7d6a54'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1800; i++) { const v = 90 + Math.random() * 60; c.fillStyle = `rgba(${v + 20},${v},${v - 20},.5)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = 'rgba(40,28,18,.4)'; for (const u of [.24, .42, .58, .76]) c.fillRect(w * u, 0, 3, h); }); // the same road going on to the street
      const r = new THREE.Mesh(new THREE.PlaneGeometry(7, 34), toon('#fff', { map: t })); r.rotation.x = -Math.PI / 2; r.position.set(6, .015, FZ + 13); r.receiveShadow = true; S.add(r); }
    { const m = toon('#8a8a8e'), bar = (w, h, x, y) => { const b = new THREE.Mesh(new Box(w, h, .1), m); b.position.set(x, y, FZ); S.add(b); }; for (const x of [1.9, 5.9, 6.1, 10.1]) bar(.12, 3.6, x, 1.8); for (const x of [3.9, 8.1]) for (const y of [.3, 3.4]) bar(3.9, .1, x, y); // two leaves, chained
      const f = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 3.2), fenceMat((() => { const t = fenceT.clone(); t.repeat.set(2.8, 1); t.needsUpdate = true; return t; })(), '#bbb')); f.position.set(6, 1.8, FZ); S.add(f);
      const sg = new THREE.Mesh(new Box(3, 1, .08), toon('#fff', { map: paint(256, 86, (c, w, h) => { c.fillStyle = '#f2ead2'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c4161c'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); words(c, 'SLOPPY & FRY', w / 2, h * .36, 28, '#c4161c'); words(c, 'YARD CLOSED AT DUSK', w / 2, h * .7, 15, '#2a1a10'); }) })); sg.position.set(3.9, 1.9, FZ - .08); S.add(sg); }
    // cottonwoods and box elders that got away from somebody, up against the fence
    for (const [x, z, k] of [[-93, 67, 'cottonwood'], [-62, 71, 'maple.gold'], [40, 71, 'cottonwood'], [47, 72, 'maple.gold'], [90, 67, 'cottonwood'], [92, -62, 'cottonwood'], [58, -71, 'maple.gold'], [-30, -71, 'cottonwood'], [-93, -66, 'maple.gold']])
      plantTree(g, k, x, z, rnd(.85, 1.1), 0, { name: k === 'cottonwood' ? 'Cottonwood tree' : 'Box elder tree', points: 60 });
    // the town past the fence (grain elevators, warehouses, the stacks, farms) is in horizons.js; the stacks smoke from here
    g.chimneys = [V(120, 34, -150), V(150, 40, -120)];
  },
  // weeds with ambitions: everywhere the trucks and the trains leave alone (plants.js)
  plants(g, P) {
    const road = (x, z) => ROADS.some(r => r.some(([a, b], i) => { if (!i) return false; const [c, d] = r[i - 1], ux = a - c, uz = b - d, t = Math.max(0, Math.min(1, ((x - c) * ux + (z - d) * uz) / (ux * ux + uz * uz))); return Math.hypot(x - c - ux * t, z - d - uz * t) < 4.6; }));
    const ok = (x, z) => !road(x, z) && [EXPRESS_Z, -20, -32, -44].every(k => Math.abs(z - k) > 2);
    P.drift('goldenrod', 22, 5, 2.6, { ok, s: 1.1 }); P.drift('mullein', 14, 3, 3, { ok, s: 1.15 }); P.drift('thistle', 16, 4, 2.6, { ok, s: 1.1 }); P.drift('milkweed', 12, 4, 2.4, { ok, s: 1.1 }); P.drift('aster', 14, 4, 2.4, { ok });
    P.drift('sunflower', 12, 4, 2, { ok, at: P.edge(5) }); P.drift('cattail', 8, 6, 1.8, { ok, at: P.edge(6, [1, 2]) });
  },
  update(g, dt) {
    const p = g.truck.body.position;
    g.sun.position.set(p.x - 60, 40, p.z + 20); g.sun.target.position.set(p.x, 0, p.z);
    for (const c of g.chimneys) if (Math.random() < dt * 3) g.fx.emit('smoke', c.clone().add(V(0, 1, 0)), { vel: V(2, 3, 0), size: 4, grow: 14, life: 9, shade: .32, opacity: .5 });
  },
};
