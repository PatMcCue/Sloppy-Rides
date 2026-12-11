// TWIN SPUD DRIVE-IN: a double-feature drive-in at midnight. Two giant screens actually playing
// cartoons, humped parking rows (whoop-de-doos), dozens of speaker posts that snap off, a snack shack
// with a projection booth throwing beams of light, a playground, a ticket booth with a marquee.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { fireworks } from './setpieces.js';
import { sky } from './sky.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, rampAt, decal, boundsFence, keyLight, followLight, wear } from './lkit.js';
import { building } from './buildings.js';
import { topple, picnicTable } from './school.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
// the two lots: each faces its own screen to the north
const LOTS = [{ x: -40, screen: 'A' }, { x: 40, screen: 'B' }];
const SCREEN_Z = -66, ROWS = [-44, -32, -20, -8, 4];

// ---------- the movies ----------
// Screen A: ATTACK OF THE 50 FT FRY. Screen B: intermission, with a dancing soda cup and a countdown.
function filmA(c, w, h, t) {
  const f = Math.floor(t * 8) / 8; // eight frames a second, like cheap animation
  const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#1a1030'); sky.addColorStop(1, '#6a3060'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  const scene = Math.floor(t / 6) % 3;
  if (scene === 0) { // title card
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    words(c, 'ATTACK OF THE', w / 2, h * .3, 34, '#ffd84a', '#c4161c');
    words(c, '50 FT FRY', w / 2, h * .55, 72 + Math.sin(f * 6) * 3, '#ffd84a', '#c4161c');
    c.font = 'italic 700 16px Georgia, serif'; c.fillStyle = '#eee'; c.textAlign = 'center'; c.fillText('HE CAME FROM THE DEEP FRYER. HE WANTS KETCHUP.', w / 2, h * .8);
  } else { // the fry stomps a little city
    c.fillStyle = '#20182a'; for (let i = 0; i < 14; i++) { const bh = 30 + ((i * 37) % 60), bx = i * w / 14; c.fillRect(bx, h - bh - 20, w / 14 - 4, bh + 20); c.fillStyle = '#ffd86a'; for (let k = 0; k < 4; k++) if ((i + k) % 3) c.fillRect(bx + 6 + (k % 2) * 12, h - bh - 10 + Math.floor(k / 2) * 14, 6, 6); c.fillStyle = '#20182a'; }
    const x = ((f * 26) % (w + 200)) - 100, bob = Math.abs(Math.sin(f * 4)) * 10;
    c.save(); c.translate(x, h - 150 - bob); c.rotate(Math.sin(f * 4) * .08);
    c.fillStyle = '#ffd24a'; c.strokeStyle = '#7a4a10'; c.lineWidth = 4; c.fillRect(-22, -40, 44, 160); c.strokeRect(-22, -40, 44, 160);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-9, 0, 9, 0, 7); c.arc(11, 0, 9, 0, 7); c.fill(); c.fillStyle = '#c4161c'; c.beginPath(); c.arc(-7, 2, 4, 0, 7); c.arc(13, 2, 4, 0, 7); c.fill();
    c.strokeStyle = '#7a1a10'; c.beginPath(); c.moveTo(-12, 26); c.lineTo(14, 22); c.stroke(); // angry mouth
    c.fillStyle = '#ffd24a'; c.save(); c.rotate(Math.sin(f * 8) * .6); c.fillRect(20, 10, 50, 12); c.restore(); // arm waving
    c.restore();
    if (scene === 2) { c.fillStyle = 'rgba(255,90,40,.5)'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc((i * 97 + f * 40) % w, h - 40 - (i * 23) % 40, 14 + (f * 10 + i * 5) % 18, 0, 7); c.fill(); } }
    c.font = '700 15px Georgia, serif'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(scene === 1 ? '"SOMEBODY GET THE SALT!"' : '"HE\'S HEADED FOR THE DINER!"', w / 2, h - 8);
  }
  // film grain and a scratch
  for (let i = 0; i < 80; i++) { c.fillStyle = `rgba(255,255,255,${Math.random() * .08})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  if (Math.random() < .4) { c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(Math.random() * w, 0, 1, h); }
}
function filmB(c, w, h, t) {
  const f = Math.floor(t * 8) / 8;
  c.fillStyle = '#1f4a8a'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#2a5aa0' : '#1f4a8a'; c.beginPath(); c.moveTo(w / 2, h * 1.2); const a0 = i / 12 * Math.PI * 2 + f * .3, a1 = a0 + Math.PI / 12; c.lineTo(w / 2 + Math.cos(a0) * w, h * 1.2 + Math.sin(a0) * w); c.lineTo(w / 2 + Math.cos(a1) * w, h * 1.2 + Math.sin(a1) * w); c.fill(); }
  words(c, 'INTERMISSION', w / 2, h * .16, 40, '#ffd84a', '#c4161c');
  // a soda cup doing a little dance
  const dx = Math.sin(f * 5) * 40, sq = 1 + Math.sin(f * 10) * .06;
  c.save(); c.translate(w * .3 + dx, h * .68); c.scale(1 / sq, sq);
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-36, -70); c.lineTo(36, -70); c.lineTo(26, 50); c.lineTo(-26, 50); c.fill();
  c.fillStyle = '#c4161c'; c.fillRect(-34, -40, 68, 22); c.fillStyle = '#ddd'; c.fillRect(-40, -80, 80, 12); c.fillStyle = '#c4161c'; c.fillRect(8, -120, 6, 44);
  c.fillStyle = '#111'; c.beginPath(); c.arc(-11, -2, 5, 0, 7); c.arc(11, -2, 5, 0, 7); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.arc(0, 10, 12, .2, Math.PI - .2); c.stroke();
  c.restore();
  // countdown that never quite gets there
  const left = 10 * 60 - (t * 7) % 600, mm = Math.floor(left / 60), ss = Math.floor(left % 60);
  c.fillStyle = '#111'; c.fillRect(w * .55, h * .38, w * .38, h * .42); c.strokeStyle = '#ffd84a'; c.lineWidth = 6; c.strokeRect(w * .55, h * .38, w * .38, h * .42);
  words(c, `${mm}:${String(ss).padStart(2, '0')}`, w * .74, h * .55, 52, '#ff5a3a', null, '"Courier New", monospace', 700);
  c.font = '700 14px Rubik, Arial'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('UNTIL SHOWTIME', w * .74, h * .74);
  c.font = '700 16px Rubik, Arial'; c.fillStyle = '#fff'; c.fillText('VISIT THE SNACK SHACK · DO NOT RAM THE SNACK SHACK', w / 2, h - 10);
}

function screen(g, x, which) {
  const grp = new THREE.Group(); grp.position.set(x, 0, SCREEN_Z); g.add(grp);
  const W = 40, H = 17, y0 = 4.5;
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 224; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25), fog: false }); mat.userData.noBake = true;
  const scr = PO(new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat), 0, y0 + H / 2, .3); grp.add(scr);
  const frame = toon('#d8d2c4'), steel = toon('#3a3a40');
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(W + 2, H + 2, .5), frame), 0, y0 + H / 2, 0));
  const backT = paint(512, 256, (c, w, h) => { c.fillStyle = '#c9c2b0'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 24) { c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x, 0, 2, h); } words(c, which === 'A' ? 'SCREEN ONE' : 'SCREEN TWO', w / 2, h / 2, 48, '#8a3a2a'); grime(c, w, h, 700, .2); });
  { const m = PO(new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), toon('#fff', { map: backT })), 0, y0 + H / 2, -.26); m.rotation.y = Math.PI; grp.add(m); }
  // scaffold legs and braces behind
  for (let k = 0; k <= 6; k++) {
    const lx = -W / 2 + k * W / 6;
    grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.4, y0 + H, .4), steel), lx, (y0 + H) / 2, -.6));
    { const m = PO(new THREE.Mesh(new THREE.BoxGeometry(.3, y0 + H, .3), steel), lx, (y0 + H) / 2 - 2, -3); m.rotation.x = -.2; grp.add(m); }
    g.solid(null, [[.3, (y0 + H) / 2, .3, V(lx, (y0 + H) / 2, -.6)], [.25, (y0 + H) / 2, .25, V(lx, (y0 + H) / 2 - 2, -3)]], { pos: grp.position, quat: grp.quaternion });
  }
  for (let y = 3; y < y0 + H; y += 4) grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(W, .15, .15), steel), 0, y, -.8));
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  return { cv, ctx: cv.getContext('2d'), tex, draw: which === 'A' ? filmA : filmB, mat, pos: V(x, y0 + H / 2, SCREEN_Z + .4) };
}

// a speaker post: the window speaker on a pole. Snaps off like a twig.
function speaker(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, 1.2, 6), toon('#6a6a70')), 0, .6, 0));
  for (const s of [-1, 1]) { const box = PO(new THREE.Mesh(new THREE.BoxGeometry(.32, .26, .12), toon('#8a9aa6')), s * .2, 1.2, 0); addOutline(box, .01); grp.add(box); grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, .02, 10).rotateX(Math.PI / 2), toon('#222')), s * .2, 1.2, s * .07)); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, .12, .7, .12, { name: 'Speaker post', points: 15, release: { mass: 18 }, onRelease() { sfx.clank(grp.position); } });
}

export const drivein = {
  id: 'drivein', puddles: { n: 12, rects: [[-85, -60, 85, 75]], size: [2, 3.5] }, name: 'Twin Spud Drive-In', place: 'Drive-in theater', surface: 'dirt',
  blurb: 'Midnight double feature. Two giant screens, humped parking rows to launch off, a hundred speaker posts to snap, and a snack shack you are asked very politely not to ram. At midnight the fireworks go up, and not all of them make it: red ring, move.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#0a0e22'); S.fog = new THREE.Fog('#141a36', 70, 260);
    sky(g, { top: '#01020a', top2: '#050a1e', mid: '#0e1430', bot: '#2a2448', ground: '#141a36', dir: V(.5, .62, .6), body: 'moon', bodySize: 40, stars: 2400,
      clouds: { n: 12, lit: '#3a4470', shade: '#10142a', rim: 'rgba(200,215,255,.6)', el: [.05, .3], opacity: .8 }, birds: 'bats' });
    g.add(new THREE.HemisphereLight('#8a9cff', '#2a2020', .9));
    keyLight(g, '#cfd8ff', 1.4, V(.4, 1, .3));
    g.bounds = { x: 92, z: 82 };
    // gravel lot
    const grav = paint(256, 256, (c, w, h) => { c.fillStyle = '#5a5248'; c.fillRect(0, 0, w, h); speckle(c, w, h, 9000, ['#6a6258', '#4a443c', '#7a7268', '#3e3830'], 2.5); });
    grav.wrapS = grav.wrapT = THREE.RepeatWrapping; grav.repeat.set(50, 50);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), toon('#fff', { map: grav })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    wear(g, 200, 180, { dark: '#1a1612', light: '#9a8e7e', patches: 80, tracks: 40, stains: 30, strength: 1.9 }); // cars parked here every Friday since 1956
    const grassT = paint(256, 256, (c, w, h) => { c.fillStyle = '#2a3a22'; c.fillRect(0, 0, w, h); speckle(c, w, h, 6000, ['#34462a', '#22301c', '#3a4e2e'], 2); }); grassT.wrapS = grassT.wrapT = THREE.RepeatWrapping; grassT.repeat.set(12, 4);
    decal(g, 190, 20, grassT, 0, SCREEN_Z - 6, 0, .015);

    // ---------- the screens, the movies, the light beams ----------
    g.screens = LOTS.map(L => screen(g, L.x, L.screen));
    // ---------- humped rows (whoop-de-doos) with speaker posts and parked cars ----------
    const hump = toon('#6a6258'), cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#d06a2a', '#5ac8c8'];
    for (const L of LOTS) for (const rz of ROWS) {
      rampAt(g, L.x, 0, rz + 1.6, Math.PI, 3.2, 34, .6, hump);   // up (heading north)
      rampAt(g, L.x, 0, rz - 1.6, 0, 3.2, 34, .6, hump);         // and down
      for (let k = 0; k < 8; k++) speaker(g, L.x - 15.4 + k * 4.4, rz + 3.6);
      for (let k = 0; k < 7; k++) if (Math.random() < .3) P.junkCar(g, L.x - 13.2 + k * 4.4, rz + 1.2, Math.PI + rnd(-.08, .08), pick(cols));
    }
    // ---------- snack shack + projection booth in the middle ----------
    {
      const shT = paint(1024, 256, (c, w, h) => {
        c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h * .14); c.fillRect(0, h * .9, w, h * .1);
        words(c, 'SNACK SHACK', w / 2, h * .32, 64, '#c4161c', '#ffd84a');
        const menu = [['Popcorn', '$3'], ['Hot Dog', '$3.50'], ['Chili Fries', '$5'], ['Pickle (Large)', '$2'], ['Soda (Bucket)', '$4'], ['Something Grey', '$1']];
        c.font = '700 22px Rubik, Arial'; menu.forEach(([n, p], i) => { const x = w * (.08 + (i % 3) * .3), y = h * (.58 + Math.floor(i / 3) * .15); c.fillStyle = '#1c2f55'; c.textAlign = 'left'; c.fillText(n, x, y); c.textAlign = 'right'; c.fillText(p, x + w * .24, y); });
        grime(c, w, h, 900, .15);
      });
      void shT; building(g, { x: 0, z: -26, w: 22, d: 10, floors: 0, gh: 4.2, wall: 'block', color: '#e8dcc0', trim: '#c4161c', roof: '#5a4a44', rooftop: false, cornice: false, shops: [{ name: 'SNACK SHACK', sub: 'HOT DOG $3.50 · CHILI FRIES $5 · SOMETHING GREY $1', col: '#c4161c', theme: 'diner', band: '#1c2f55' }, { name: 'POPCORN', sub: 'BUCKETS · BUTTER (ASK HOW MUCH)', col: '#ffd84a', theme: 'arcadeFood', band: '#c4161c' }] });
      // booth on the roof with two little windows, and a beam out of each toward its screen
      block(g, 7, 3, 5, toon('#c9b8a0'), 0, 4.2, -26, 0, { outline: .03, solid: false });
      const beamM = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: .08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); beamM.userData.noBake = true;
      g.beams = [];
      for (const sc of g.screens) {
        const from = V(Math.sign(sc.pos.x) * 3.5, 6, -28.4), to = sc.pos, len = from.distanceTo(to);
        const beam = new THREE.Mesh(new THREE.ConeGeometry(11, len, 20, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2), beamM.clone()); beam.material.userData.noBake = true;
        beam.position.copy(from); beam.lookAt(to); g.add(beam); g.beams.push(beam);
        const win = PO(new THREE.Mesh(new THREE.CircleGeometry(.35, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff').multiplyScalar(3) })), from.x, from.y, from.z + .05); win.material.userData.noBake = true; win.lookAt(to); g.add(win);
      }
      // giant fry on the roof: the drive-in's mascot sign
      const fry = new THREE.Group(); fry.position.set(-7.5, 4.2, -26);
      const box = PO(new THREE.Mesh(new THREE.BoxGeometry(2.4, 2, 1.4), toon('#c4161c')), 0, 1, 0); addOutline(box, .03); fry.add(box);
      for (let k = 0; k < 9; k++) { const s = PO(new THREE.Mesh(new THREE.BoxGeometry(.28, 2.4 + (k % 3) * .4, .28), toon('#ffd24a')), -1 + (k % 5) * .5, 2.6 + (k % 3) * .2, -.3 + Math.floor(k / 5) * .5); s.rotation.z = (k - 4) * .06; addOutline(s, .02); fry.add(s); }
      fry.traverse(m => m.isMesh && (m.castShadow = true)); g.add(fry);
      for (const [x, z] of [[-8, -18], [8, -18], [-11, -20]]) picnicTable(g, x, z, rnd(-.3, .3));
      for (const x of [-10, 10]) P.trashCan(g, x, -20);
      P.vendingMachine(g, 11.6, -24, -Math.PI / 2);
      P.propaneTank(g, -11.6, -29); P.propaneTank(g, -11.6, -30); P.oilDrum(g, 11.5, -30, { kind: 'oil' });
    }
    // ---------- ticket booth and marquee at the south entrance ----------
    {
      block(g, 3, 2.8, 3, [toon('#c4161c'), toon('#c4161c'), toon('#f4ecd2'), toon('#333'), toon('#c4161c'), toon('#c4161c')], 0, 0, 62, 0, { outline: .03 });
      const mq = paint(1024, 320, (c, w, h) => {
        c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4ecd2'; c.fillRect(w * .04, h * .36, w * .92, h * .58);
        words(c, 'TWIN SPUD DRIVE-IN', w / 2, h * .18, 64, '#ffd84a', '#c4161c');
        c.font = '900 34px "Courier New", monospace'; c.fillStyle = '#111'; c.textAlign = 'center';
        c.fillText('1: ATTACK OF THE 50 FT FRY', w / 2, h * .52); c.fillText('2: INTERMISSION (EXTENDED CUT)', w / 2, h * .68);
        c.font = '700 22px Rubik, Arial'; c.fillText('$5 A CARLOAD · TRUCKS PAY FOR THE DAMAGE', w / 2, h * .86);
      });
      const sign = PO(new THREE.Mesh(new THREE.BoxGeometry(14, 4.4, .4), [toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#fff', { map: mq }), toon('#fff', { map: mq })]), 12, 7, 66); addOutline(sign, .04); g.add(sign);
      const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe8a0').multiplyScalar(2.6) }); bulb.userData.noBake = true;
      for (let k = 0; k < 30; k++) g.add(PO(new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 4), bulb), 12 - 6.8 + k * .47, 9.3, 66.25));
      for (const s of [-1, 1]) block(g, .5, 5, .5, toon('#3a3a40'), 12 + s * 5.5, 0, 66, 0, { outline: .02 });
    }
    // ---------- playground under screen one ----------
    {
      const sw = new THREE.Group(); sw.position.set(-52, 0, -52); const pipe = toon('#c4161c');
      for (const s of [-1, 1]) for (const d of [-1, 1]) { const leg = PO(new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.2), pipe), s * 2.6 + d * .3, 1.5, d * .7); leg.rotation.x = -d * .22; sw.add(leg); }
      sw.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 5.6).rotateZ(Math.PI / 2), pipe), 0, 3.05, 0));
      for (const x of [-1.2, 0, 1.2]) { for (const s of [-.2, .2]) sw.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 2.2), toon('#aaa')), x + s, 1.95, 0)); sw.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.5, .05, .25), toon('#222')), x, .85, 0)); }
      sw.traverse(m => m.isMesh && (m.castShadow = true));
      topple(g, sw, 2.8, 1.5, .6, { name: 'Swing set', points: 120, release: { mass: 120 } });
      const sl = new THREE.Group(); sl.position.set(-36, 0, -52);
      { const m = PO(new THREE.Mesh(new THREE.BoxGeometry(.8, .06, 4), toon('#f2c230')), 0, 1.2, 0); m.rotation.x = .55; sl.add(m); }
      sl.add(PO(new THREE.Mesh(new THREE.BoxGeometry(1, 2.4, .1), toon('#2f6fb0')), 0, 1.2, -1.9));
      sl.traverse(m => m.isMesh && (m.castShadow = true));
      topple(g, sl, .5, 1.2, 1.8, { name: 'Slide', points: 80, release: { mass: 90 } });
    }
    // ---------- perimeter: a board fence, trees beyond, light poles ----------
    {
      const board = paint(256, 128, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = ['#5a4030', '#4e3828', '#634634'][(x / 16) % 3]; c.fillRect(x, 0, 15, h); } grime(c, w, h, 300, .2); });
      board.wrapS = THREE.RepeatWrapping;
      for (const [w, x, z, ry] of [[190, 0, -84, 0], [168, -94, 0, Math.PI / 2], [168, 94, 0, Math.PI / 2]]) { const t = board.clone(); t.repeat.set(w / 6, 1); t.needsUpdate = true; const f = PO(new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), toon('#fff', { map: t, side: THREE.DoubleSide })), x, 1.3, z); f.rotation.y = ry; g.add(f); }
      const trunk = toon('#3a2a1a'), crown = toon('#1a2e1e');
      for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r = 118 + Math.random() * 20, x = Math.cos(a) * r, z = Math.sin(a) * r * .9, s = rnd(1, 1.8);
        g.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.3 * s, .4 * s, 4 * s, 6), trunk), x, 2 * s, z)); g.add(PO(new THREE.Mesh(new THREE.ConeGeometry(3 * s, 9 * s, 7), crown), x, 7 * s, z)); }
      for (const [x, z] of [[-88, 40], [88, 40], [-88, -10], [88, -10], [-60, 55], [60, 55]]) P.lampPost(g, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, 7);
      boundsFence(g, g.bounds, '#777', [0, 2, 3]);
      for (let k = 0; k < 5; k++) P.cone(g, -6 + k * 3, 56);
      P.hydrant(g, 20, -18); P.hydrant(g, -70, 30);
      for (let i = 0; i < 3; i++) P.tireStack(g, 70 + i * 1.3, 50, 3);
    }
    g.spawns = [{ pos: V(-40, 0, 20), yaw: Math.PI }, { pos: V(40, 0, 20), yaw: Math.PI }, { pos: V(-70, 0, 45), yaw: Math.PI / 2 }, { pos: V(70, 0, 45), yaw: -Math.PI / 2 },
      { pos: V(0, 0, 40), yaw: Math.PI }, { pos: V(-80, 0, -30), yaw: Math.PI / 2 }, { pos: V(80, 0, -30), yaw: -Math.PI / 2 }, { pos: V(0, 0, -5), yaw: 0 }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.spawnOrder = [0, 1, 2, 3];
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, -14) }, { kind: 'oil', pos: V(-40, 0, -56) }, { kind: 'oil', pos: V(40, 0, -56) }, { kind: 'oil', pos: V(0, 0, 50) },
      { kind: 'ammo', pos: V(-40, 0, 14) }, { kind: 'ammo', pos: V(40, 0, 14) }, { kind: 'ammo', pos: V(-80, 0, 0) }, { kind: 'ammo', pos: V(80, 0, 0) }, { kind: 'ammo', pos: V(0, 0, 30) }];
    g.filmT = 0;
    fireworks(g, { x: 0, z: SCREEN_Z - 16, spread: 42 });
  },
  update(g, dt) {
    followLight(g);
    g.filmT += dt;
    if ((g.filmFrame = (g.filmFrame || 0) - dt) <= 0) { g.filmFrame = 1 / 8; for (const s of g.screens) { s.draw(s.ctx, s.cv.width, s.cv.height, g.filmT); s.tex.needsUpdate = true; } }
    const fl = .065 + Math.random() * .02; for (const b of g.beams) b.material.opacity = fl; // projector flicker
  },
};
