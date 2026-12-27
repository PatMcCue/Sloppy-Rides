// TWIN SPUD DRIVE-IN: a double-feature drive-in at midnight. Two giant screens actually playing
// cartoon B-movies, humped parking rows (whoop-de-doos), dozens of speaker posts that snap off, a snack shack
// with a projection booth throwing beams of light, a playground, a ticket booth with a marquee.
import * as THREE from 'three';
import { plantTree } from '../trees.js';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { fireworks } from './setpieces.js';
import { sky } from './sky.js';
import { roadClosed } from './wayout.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, rampAt, swell, decal, keyLight, followLight, wear } from './lkit.js';
import { building } from './buildings.js';
import { bulbs } from './bulbs.js';
import { reel } from './reels.js';
import { topple, picnicTable } from './school.js';
import { movieGoers } from '../gags2.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
// the two lots: each faces its own screen to the north
const LOTS = [{ x: -40, screen: 'A' }, { x: 40, screen: 'B' }];
const SCREEN_Z = -66, ROWS = [-44, -32, -20, -8, 4], HUMP = .3; // HUMP = height of a parking hump, m (Pat 2026-12-26: .6 was "just too bumpy")

// ---------- the movies ----------
// Both screens run the projector from reels.js: shuffled original B-movie features with title cards and a leader
// between reels; every few reels the intermission below (a dancing soda cup and a countdown) comes on instead.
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
  grp.add(PO(new THREE.Mesh(new Box(W + 2, H + 2, .5), frame), 0, y0 + H / 2, 0));
  const backT = paint(512, 256, (c, w, h) => { c.fillStyle = '#c9c2b0'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 24) { c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(x, 0, 2, h); } words(c, which === 'A' ? 'SCREEN ONE' : 'SCREEN TWO', w / 2, h / 2, 48, '#8a3a2a'); grime(c, w, h, 700, .2); });
  { const m = PO(new THREE.Mesh(new THREE.PlaneGeometry(W + 2, H + 2), toon('#fff', { map: backT })), 0, y0 + H / 2, -.26); m.rotation.y = Math.PI; grp.add(m); }
  // scaffold legs and braces behind
  for (let k = 0; k <= 3; k++) { // four, not seven: a truck cuts under the screen between them
    const lx = -W / 2 + k * W / 3;
    grp.add(PO(new THREE.Mesh(new Box(.4, y0 + H, .4), steel), lx, (y0 + H) / 2, -.6));
    { const m = PO(new THREE.Mesh(new Box(.3, y0 + H, .3), steel), lx, (y0 + H) / 2 - 2, -3); m.rotation.x = -.2; grp.add(m); }
    g.solid(null, [[.3, (y0 + H) / 2, .3, V(lx, (y0 + H) / 2, -.6)], [.25, (y0 + H) / 2, .25, V(lx, (y0 + H) / 2 - 2, -3)]], { pos: grp.position, quat: grp.quaternion });
  }
  for (let y = 3; y < y0 + H; y += 4) grp.add(PO(new THREE.Mesh(new Box(W, .15, .15), steel), 0, y, -.8));
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  return { cv, ctx: cv.getContext('2d'), tex, draw: reel({ skip: which === 'A' ? 0 : 4, intermission: filmB, every: which === 'A' ? 5 : 4 }), mat, pos: V(x, y0 + H / 2, SCREEN_Z + .4) };
}

// a speaker post: the window speaker on a pole. Snaps off like a twig.
function speaker(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  grp.add(PO(new THREE.Mesh(new Cyl(.05, .06, 1.2, 6), toon('#6a6a70')), 0, .6, 0));
  for (const s of [-1, 1]) { const box = PO(new THREE.Mesh(new Box(.32, .26, .12), toon('#8a9aa6')), s * .2, 1.2, 0); addOutline(box, .01); grp.add(box); grp.add(PO(new THREE.Mesh(new Cyl(.08, .08, .02, 10).rotateX(Math.PI / 2), toon('#222')), s * .2, 1.2, s * .07)); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, .12, .7, .12, { name: 'Speaker post', points: 15, release: { mass: 18 }, onRelease() { sfx.clank(grp.position); } });
}

export const DRIVE_X = 0; // the drive in from the county road, past the ticket booth
export const drivein = {
  id: 'drivein', puddles: { n: 12, rects: [[-85, -60, 85, 75]], size: [2, 3.5] }, name: 'Twin Spud Drive-In', place: 'Drive-in theater', surface: 'dirt',
  blurb: 'Midnight double feature. Two giant screens, humped parking rows to launch off, a hundred speaker posts to snap, and a snack shack you are asked very politely not to ram. At midnight the fireworks go up, and not all of them make it: red ring, move.',
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#0a0e22'); S.fog = new THREE.Fog('#141a36', 70, 260);
    sky(g, { top: '#01020a', top2: '#050a1e', mid: '#0e1430', bot: '#2a2448', ground: '#141a36', dir: V(.5, .62, .6), body: 'moon', bodySize: 40, stars: 2400,
      clouds: { n: 12, lit: '#3a4470', shade: '#10142a', rim: 'rgba(200,215,255,.6)', el: [.05, .3], opacity: .8 }, birds: 'bats' });
    g.add(new THREE.HemisphereLight('#93a4ff', '#3a2c26', 1.15));
    keyLight(g, '#cfd8ff', 1.8, V(.4, 1, .3));
    g.bounds = { x: 92, z: 82 };
    // gravel lot
    const grav = paint(512, 512, (c, w, h) => { c.fillStyle = '#6a6054'; c.fillRect(0, 0, w, h); // crushed stone: thousands of little lit pebbles over dirt that shows through in patches
      for (let i = 0; i < 22; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(40, 110), col = pick(['70,58,44', '132,122,106', '92,78,60']); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const gr = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); gr.addColorStop(0, `rgba(${col},.45)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
      for (let i = 0; i < 5200; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(1, 3.4), v = rnd(78, 168); c.fillStyle = 'rgba(16,12,10,.5)'; c.beginPath(); c.ellipse(x + 1, y + 1.4, q, q * .8, 0, 0, 7); c.fill(); c.fillStyle = `rgb(${v + 6},${v},${v - 12})`; c.beginPath(); c.ellipse(x, y, q, q * .75, rnd(0, 3), 0, 7); c.fill(); } });
    grav.wrapS = grav.wrapT = THREE.RepeatWrapping; grav.repeat.set(230 / 7, 210 / 7); // the fields start just past the trees (horizons.js)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(230, 210), toon('#fff', { map: grav })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    wear(g, 200, 180, { dark: '#1a1612', light: '#9a8e7e', patches: 80, tracks: 40, stains: 30, strength: 1.9, extra(c, W, H, ppm) { // lanes packed pale by seventy summers of tyres, and an oil spot in every parking space
      const X = x => W / 2 + x * ppm, Z = z => H / 2 + z * ppm; for (const L of LOTS) for (const rz of ROWS) {
        for (const o of [-6.6, -5.1]) for (let x = -19; x < 19; x += 1.1) { const q = rnd(.7, 1.3) * ppm, px = X(L.x + x), pz = Z(rz + o + Math.sin(x * .3 + rz) * .25), gr = c.createRadialGradient(px, pz, 0, px, pz, q); gr.addColorStop(0, 'rgba(255,255,255,.42)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(px - q, pz - q, q * 2, q * 2); }
        for (let k = 0; k < 7; k++) { const q = rnd(.5, 1.2) * ppm, px = X(L.x - 13.2 + k * 4.4 + rnd(-.4, .4)), pz = Z(rz + 2.6 + rnd(-.5, .5)), gr = c.createRadialGradient(px, pz, 0, px, pz, q); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gr; c.fillRect(px - q, pz - q, q * 2, q * 2); } }
      for (const o of [-1.1, 1.1]) for (let z = 46; z < 90; z += 1.1) { const q = rnd(1.4, 2.2) * ppm, px = X(DRIVE_X + o * 1.6 + Math.sin(z * .2) * .3), pz = Z(z), gr = c.createRadialGradient(px, pz, 0, px, pz, q); gr.addColorStop(0, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(px - q, pz - q, q * 2, q * 2); } // the way in from the road
    } }); // cars parked here every Friday since 1956
    const grassT = paint(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#2f4226'; c.fillRect(0, 0, w, h * .8); // the picnic strip under the screens, worn away in bites along the edge where cars turn
      for (let i = 0; i < 420; i++) { const x = rnd(0, w), q = rnd(3, 12); c.beginPath(); c.ellipse(x, h * .8 + rnd(-4, 9), q, q * rnd(.4, .9), 0, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-atop'; speckle(c, w, h, 9000, ['#3b5030', '#26361f', '#45593a', '#54603a'], 2); for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(110,98,74,.3)'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(6, 26), rnd(3, 9), 0, 0, 7); c.fill(); } c.globalCompositeOperation = 'source-over'; });
    decal(g, 190, 20, grassT, 0, SCREEN_Z - 6, 0, .015).material.alphaTest = .5;

    // ---------- the screens, the movies, the light beams ----------
    g.screens = LOTS.map(L => screen(g, L.x, L.screen));
    // ---------- humped rows (whoop-de-doos) with speaker posts and parked cars ----------
    const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#d06a2a', '#5ac8c8'];
    const watching = []; // the cars with somebody in them
    for (const L of LOTS) for (const rz of ROWS) {
      rampAt(g, L.x, 0, rz + 1.6, Math.PI, 3.2, 34, HUMP, null);   // up (heading north)
      rampAt(g, L.x, 0, rz - 1.6, 0, 3.2, 34, HUMP, null);         // and down
      swell(g, L.x, rz, 0, { w: 33.4, d: 0, h: HUMP, front: 3.2, back: 3.2, ends: .5, soil: ground });
      for (let k = 0; k < 8; k++) speaker(g, L.x - 15.4 + k * 4.4, rz + 3.6);
      for (let k = 0; k < 7; k++) if (Math.random() < .2) watching.push(P.junkCar(g, L.x - 13.2 + k * 4.4, rz + 1.2, Math.PI + rnd(-.08, .08), pick(cols)));
    }
    movieGoers(g, watching);
    for (const sc of g.screens) sc.draw(sc.ctx, sc.cv.width, sc.cv.height, 0); // so the screens already count as light when the lot's glow is worked out
    // ---------- strings of warm bulbs: swagged along the top of the fence and round both screens (one draw for the lot) ----------
    {
      const B = bulbs(g), M = new THREE.Matrix4(), z0 = SCREEN_Z + .45; for (const x of [-93.7, 93.7]) B.swag(x, -83, x, 83, 3.5, 9, .75); B.swag(-93, -83.7, 93, -83.7, 3.5, 9, .75);
      for (const L of LOTS) { const a = L.x - 20.6, b = L.x + 20.6; for (const y of [4.1, 22.1]) B.line([a, y, z0], [b, y, z0]); for (const x of [a, b]) B.line([x, 5.2, z0], [x, 21, z0]); } B.done();
      const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.05, .06, 3.6, 5), toon('#4a3828'), 62), ps = []; for (let z = -83; z <= 83; z += 9) ps.push([-93.75, z], [93.75, z]); for (let x = -93; x <= 93 && ps.length < 62; x += 9) ps.push([x, -83.75]);
      ps.slice(0, 62).forEach(([x, z], i) => posts.setMatrixAt(i, M.makeTranslation(x, 1.8, z))); posts.count = Math.min(62, ps.length); posts.computeBoundingSphere(); posts.userData.noBake = true; g.add(posts); // against the fence, out past the lot's edge
    }
    // ---------- snack shack + projection booth in the middle ----------
    {
      building(g, { x: 0, z: -26, w: 22, d: 10, floors: 0, gh: 4.2, wall: 'block', color: '#e8dcc0', trim: '#c4161c', roof: '#5a4a44', rooftop: false, cornice: false, shops: [{ name: 'SNACK SHACK', sub: 'HOT DOG $3.50 · CHILI FRIES $5 · SOMETHING GREY $1', col: '#c4161c', theme: 'diner', band: '#1c2f55' }, { name: 'POPCORN', sub: 'BUCKETS · BUTTER (ASK HOW MUCH)', col: '#ffd84a', theme: 'arcadeFood', band: '#c4161c' }] });
      // booth on the roof with two little windows, and a beam out of each toward its screen
      block(g, 7, 3, 5, toon('#c9b8a0'), 0, 4.2, -26, 0, { outline: .03, solid: false });
      const beamM = new THREE.MeshBasicMaterial({ color: '#cfe0ff', transparent: true, opacity: .08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }); beamM.userData.noBake = true;
      g.beams = [];
      for (const sc of g.screens) {
        const from = V(Math.sign(sc.pos.x) * 3.5, 6, -28.4), to = sc.pos, len = from.distanceTo(to);
        const beam = new THREE.Mesh(new Cone(11, len, 20, 1, true).translate(0, -len / 2, 0).rotateX(-Math.PI / 2), beamM.clone()); beam.material.userData.noBake = true;
        beam.position.copy(from); beam.lookAt(to); g.add(beam); g.beams.push(beam);
        const win = PO(new THREE.Mesh(new THREE.CircleGeometry(.35, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff').multiplyScalar(3) })), from.x, from.y, from.z + .05); win.material.userData.noBake = true; win.lookAt(to); g.add(win);
      }
      // giant fry on the roof: the drive-in's mascot sign
      const fry = new THREE.Group(); fry.position.set(-7.5, 4.2, -26);
      const box = PO(new THREE.Mesh(new Box(2.4, 2, 1.4), toon('#c4161c')), 0, 1, 0); addOutline(box, .03); fry.add(box);
      for (let k = 0; k < 9; k++) { const s = PO(new THREE.Mesh(new Box(.28, 2.4 + (k % 3) * .4, .28), toon('#ffd24a')), -1 + (k % 5) * .5, 2.6 + (k % 3) * .2, -.3 + Math.floor(k / 5) * .5); s.rotation.z = (k - 4) * .06; addOutline(s, .02); fry.add(s); }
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
      const sign = PO(new THREE.Mesh(new Box(14, 4.4, .4), [toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#1c2f55'), toon('#fff', { map: mq }), toon('#fff', { map: mq })]), 12, 7, 66); addOutline(sign, .04); g.add(sign);
      const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe8a0').multiplyScalar(2.6) }); bulb.userData.noBake = true;
      for (let k = 0; k < 30; k++) g.add(PO(new THREE.Mesh(new Ball(.09, 6, 4), bulb), 12 - 6.8 + k * .47, 9.3, 66.25));
      for (const s of [-1, 1]) block(g, .5, 5, .5, toon('#3a3a40'), 12 + s * 5.5, 0, 66, 0, { outline: .02 });
    }
    // ---------- playground under screen one ----------
    {
      const sw = new THREE.Group(); sw.position.set(-52, 0, -52); const pipe = toon('#c4161c');
      for (const s of [-1, 1]) for (const d of [-1, 1]) { const leg = PO(new THREE.Mesh(new Cyl(.06, .06, 3.2), pipe), s * 2.6 + d * .3, 1.5, d * .7); leg.rotation.x = -d * .22; sw.add(leg); }
      sw.add(PO(new THREE.Mesh(new Cyl(.07, .07, 5.6).rotateZ(Math.PI / 2), pipe), 0, 3.05, 0));
      for (const x of [-1.2, 0, 1.2]) { for (const s of [-.2, .2]) sw.add(PO(new THREE.Mesh(new Cyl(.01, .01, 2.2), toon('#aaa')), x + s, 1.95, 0)); sw.add(PO(new THREE.Mesh(new Box(.5, .05, .25), toon('#222')), x, .85, 0)); }
      sw.traverse(m => m.isMesh && (m.castShadow = true));
      topple(g, sw, 2.8, 1.5, .6, { name: 'Swing set', points: 120, release: { mass: 120 } });
      const sl = new THREE.Group(); sl.position.set(-36, 0, -52);
      { const m = PO(new THREE.Mesh(new Box(.8, .06, 4), toon('#f2c230')), 0, 1.2, 0); m.rotation.x = .55; sl.add(m); }
      sl.add(PO(new THREE.Mesh(new Box(1, 2.4, .1), toon('#2f6fb0')), 0, 1.2, -1.9));
      sl.traverse(m => m.isMesh && (m.castShadow = true));
      topple(g, sl, .5, 1.2, 1.8, { name: 'Slide', points: 80, release: { mass: 90 } });
    }
    // ---------- perimeter: a board fence, trees beyond, light poles ----------
    {
      const board = paint(256, 128, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = ['#5a4030', '#4e3828', '#634634'][(x / 16) % 3]; c.fillRect(x, 0, 15, h); } grime(c, w, h, 300, .2); });
      board.wrapS = THREE.RepeatWrapping;
      for (const [w, x, z, ry] of [[190, 0, -84, 0], [168, -94, 0, Math.PI / 2], [168, 94, 0, Math.PI / 2]]) { const t = board.clone(); t.repeat.set(w / 6, 1); t.needsUpdate = true; const f = PO(new THREE.Mesh(new THREE.PlaneGeometry(w, 2.6), toon('#fff', { map: t, side: THREE.DoubleSide })), x, 1.3, z); f.rotation.y = ry; g.add(f); }
      const trunk = toon('#3a2a1a'), crown = toon('#1a2e1e', { vc: true, leafy: 'pine' });
      for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r = 118 + Math.random() * 20, x = Math.cos(a) * r, z = Math.sin(a) * r * .9, s = rnd(1, 1.8); if (z > 0 && Math.abs(x - DRIVE_X) < 14) continue; // the way in
        g.add(PO(new THREE.Mesh(new Cyl(.3 * s, .4 * s, 4 * s, 6), trunk), x, 2 * s, z)); g.add(PO(new THREE.Mesh(pineTier(3 * s, 9 * s), crown), x, 7 * s, z)); }
      for (const [x, z] of [[-88, 40], [88, 40], [-88, -10], [88, -10], [-60, 55], [60, 55]]) P.lampPost(g, x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2, 7);
      for (const [x, z, k] of [[-89, -72, 'maple.gold'], [89.5, -73, 'oak.dusk'], [-89.5, 26, 'oak.dusk'], [89, 22, 'maple.gold'], [-88, 72, 'cottonwood'], [88, 72, 'maple.gold']]) plantTree(g, k, x, z, rnd(.95, 1.15), 0, { name: 'Shade tree', points: 60 }); // in the fence corners
      roadClosed(g, DRIVE_X, g.bounds.z + 4, 0, 12.4, ['LOT FULL', 'TWO SCREENS · ONE GRUDGE']);
      for (let k = 0; k < 5; k++) P.cone(g, -6 + k * 3, 56);
      P.hydrant(g, 20, -18); P.hydrant(g, -70, 30);
      for (let i = 0; i < 3; i++) P.tireStack(g, 70 + i * 1.3, 50, 3);
    }
    g.spawns = [{ pos: V(-40, 0, 20), yaw: Math.PI }, { pos: V(40, 0, 20), yaw: Math.PI }, { pos: V(-70, 0, 45), yaw: Math.PI / 2 }, { pos: V(70, 0, 45), yaw: -Math.PI / 2 },
      { pos: V(0, 0, 40), yaw: Math.PI }, { pos: V(-80, 0, -30), yaw: Math.PI / 2 }, { pos: V(80, 0, -30), yaw: -Math.PI / 2 }, { pos: V(0, 0, -5), yaw: 0 }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, -14) }, { kind: 'oil', pos: V(-40, 0, -56) }, { kind: 'oil', pos: V(40, 0, -56) }, { kind: 'oil', pos: V(0, 0, 50) },
      { kind: 'ammo', pos: V(-40, 0, 14) }, { kind: 'ammo', pos: V(40, 0, 14) }, { kind: 'ammo', pos: V(-80, 0, 0) }, { kind: 'ammo', pos: V(80, 0, 0) }, { kind: 'ammo', pos: V(0, 0, 30) }];
    g.filmT = 0;
    fireworks(g, { x: 0, z: SCREEN_Z - 16, spread: 42 });
  },
  plants(g, P) { // the fence rows nobody has mown since the double feature started (plants.js)
    const on = null, at = P.edge(5, [0, 2, 3]); P.drift(['goldenrod', 'queenanne', 'aster'], 44, 5, 2.2, { at, on, s: 1.1 }); P.drift('sunflower', 12, 4, 1.8, { at: P.edge(3, [2, 3]), on }); P.drift(['thistle', 'milkweed'], 14, 3, 2, { at, on });
  },
  update(g, dt) {
    followLight(g);
    g.filmT += dt;
    if ((g.filmFrame = (g.filmFrame || 0) - dt) <= 0) { g.filmFrame = 1 / 8; for (const s of g.screens) { s.draw(s.ctx, s.cv.width, s.cv.height, g.filmT); s.tex.needsUpdate = true; } }
    const fl = .065 + Math.random() * .02; for (const b of g.beams) b.material.opacity = fl; // projector flicker
  },
};
