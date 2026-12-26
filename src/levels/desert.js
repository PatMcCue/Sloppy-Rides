// FRY GULCH: a two-lane-highway truck stop in the desert at high noon. Gas pumps under a canopy (they
// go up like you'd hope), Mom's Skillet diner, the Sleep-Eezy Motor Court, the World's Largest Corn Dog,
// a dry wash with banks to jump, a red rock mesa with a canyon to jump (mesa.js), saguaros that topple, tumbleweeds that roll, dust devils that shove.
import * as THREE from 'three';
import { Box, Cyl, Ball } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import { surf } from './mats.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { sky } from './sky.js';
import { tumbleweeds } from '../tumbleweed.js';
import { crushable } from '../dressing.js';
import { maybeScavenger } from '../critters.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, bank, bump, decal, boundsFence, keyLight, followLight, wear } from './lkit.js';
import { building } from './buildings.js';
import { shopFireworks } from '../gags.js';
import { topple, picnicTable, dumpster } from './school.js';
import { mesa, mesaSign } from './mesa.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const HWY_Z = 4; // the highway runs east-west through the middle

function saguaro(g, x, z, s) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rnd(0, 6.3); const m = toon('#4a8a4a');
  const trunk = PO(new THREE.Mesh(new Cyl(.4 * s, .45 * s, 5 * s, 10), m), 0, 2.5 * s, 0); addOutline(trunk, .03); grp.add(trunk);
  grp.add(PO(new THREE.Mesh(new Ball(.4 * s, 10, 6), m), 0, 5 * s, 0));
  for (const [side, h, up] of [[1, 2.2, 1.6], [-1, 2.8, 1.2]]) { if (Math.random() < .2) continue;
    const arm = PO(new THREE.Mesh(new Cyl(.28 * s, .28 * s, 1.2 * s, 8).rotateZ(Math.PI / 2), m), side * .9 * s, h * s, 0); addOutline(arm, .02);
    const upr = PO(new THREE.Mesh(new Cyl(.28 * s, .28 * s, up * s, 8), m), side * 1.45 * s, (h + up / 2) * s, 0); addOutline(upr, .02);
    grp.add(arm, upr, PO(new THREE.Mesh(new Ball(.28 * s, 8, 6), m), side * 1.45 * s, (h + up) * s, 0)); }
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  return topple(g, grp, .45 * s, 2.5 * s, .45 * s, { name: 'Saguaro', points: 90, release: { mass: 120 * s }, onRelease() { sfx.crunch(.6, grp.position); } });
}
// tumbleweeds: light, round, and they roll with the wind until something hits them
function tumbleweed(g, x, z) {
  const s = rnd(.6, 1.1), m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 1), new THREE.MeshToonMaterial({ color: '#a8865a', wireframe: true }));
  m.position.set(x, s, z); m.castShadow = true; const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(s * .7, 0), new THREE.MeshToonMaterial({ color: '#8a6a40', wireframe: true })); m.add(inner);
  const b = new CANNON.Body({ mass: 3, material: g.mats.debris, linearDamping: .2, angularDamping: .2 }); b.addShape(new CANNON.Sphere(s)); b.position.set(x, s, z);
  g.dynamic(m, b); g.tumbleweeds.push({ b, s });
}

// ---------- through traffic: a potato hauler that does not slow down for anybody ----------
// Comes down the highway every 40-60 s, alternating lane and direction. You hear its air horn a few seconds out and see its
// lights; anything in its lane gets flattened. Rivals get out of the way.
const RIG_SPEED = 30;
function rigModel(g) {
  const grp = new THREE.Group(); g.add(grp);
  const side = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#f4efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a5a2a'; c.fillRect(0, h * .84, w, h * .16);
    // a cartoon potato in sunglasses, the hauler's mascot
    c.save(); c.translate(w * .16, h * .46); c.fillStyle = '#c8955a'; c.beginPath(); c.ellipse(0, 0, 70, 52, -.2, 0, 7); c.fill(); c.strokeStyle = '#5a3a1a'; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#111'; c.fillRect(-46, -20, 40, 18); c.fillRect(6, -24, 40, 18); c.fillRect(-8, -16, 16, 5); c.fillStyle = '#5a3a1a'; for (const [x, y] of [[-30, 20], [22, 26], [40, 6]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); } c.restore();
    words(c, 'TATER HAUL', w * .6, h * .36, 84, '#8a1a14', '#3a0a08'); c.font = '700 28px Rubik, Arial'; c.fillStyle = '#3a2a1a'; c.textAlign = 'center'; c.fillText('42,000 LBS OF RUSSETS · WE DO NOT BRAKE FOR FRIES', w * .6, h * .62);
    grime(c, w, h, 600, .12);
  });
  const sm = toon('#fff', { map: side });
  const trailer = new THREE.Mesh(new Box(2.6, 3.6, 14), [sm, sm, toon('#e4dfd2'), toon('#333'), toon('#e4dfd2'), toon('#d8d2c4')]); trailer.position.set(0, 2.75, -2.5); addOutline(trailer, .03); grp.add(trailer);
  const cab = new THREE.Mesh(new Box(2.6, 3, 3.4), toon('#2a5a8a')); cab.position.set(0, 2.3, 6.6); addOutline(cab, .03); grp.add(cab);
  const hood = new THREE.Mesh(new Box(2.4, 1.6, 2), toon('#2a5a8a')); hood.position.set(0, 1.6, 9.1); addOutline(hood, .03); grp.add(hood);
  const grille = new THREE.Mesh(new Box(1.8, 1.3, .1), chrome()); grille.position.set(0, 1.65, 10.12); grp.add(grille);
  const glass = new THREE.Mesh(new Box(2.3, 1, .1), new THREE.MeshStandardMaterial({ color: '#1a2a38', metalness: .7, roughness: .1 })); glass.position.set(0, 3.15, 8.32); glass.rotation.x = -.15; grp.add(glass);
  for (const s of [-1, 1]) {
    const stack = new THREE.Mesh(new Cyl(.14, .14, 3.2, 10), chrome()); stack.position.set(s * 1.4, 3.6, 5.2); grp.add(stack);
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(.2, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2c0').multiplyScalar(5) })); lamp.position.set(s * .85, 1.6, 10.18); grp.add(lamp);
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new Ball(.07, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa020').multiplyScalar(3) })); m.position.set(s * (.4 + k * .25), 4.05, 8.3); grp.add(m); } // cab marker lights
  }
  for (const z of [-8, -6.6, 5.6, 9]) for (const s of [-1, 1]) { const w = new THREE.Mesh(new Cyl(.6, .6, .45, 14).rotateZ(Math.PI / 2), toon('#1c1c1c')); w.position.set(s * 1.15, .6, z); grp.add(w); }
  grp.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return grp;
}
function setupRig(g) {
  const grp = rigModel(g);
  const bodies = [3.8, 2.6].map(hl => { const b = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 }); b.addShape(new CANNON.Box(new CANNON.Vec3(hl, 1.8, 1.3))); b.userData = { name: 'Tater Haul' }; g.W.addBody(b); return b; });
  g.noBake = (g.noBake || []).concat([grp]);
  const R = g.rig = { x: -400, dir: 1, run: false, next: 24, hit: new Set(), horned: 0, rumbleT: 0 };
  const lane = () => HWY_Z - R.dir * 2.6; // keep right
  const place = () => {
    grp.position.set(R.x, 0, lane()); grp.rotation.y = R.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    bodies[0].position.set(R.x - R.dir * 2.5, 2.6, lane()); bodies[1].position.set(R.x + R.dir * 7.6, 2.2, lane());
    for (const b of bodies) b.velocity.set(R.run ? R.dir * RIG_SPEED : 0, 0, 0);
  };
  place();
  const prev = g.danger; g.danger = (x, z) => (prev && prev(x, z)) || (R.run && Math.abs(z - lane()) < 4.5 && (x - R.x) * R.dir > -12 && (x - R.x) * R.dir < 90);
  g.tickers = g.tickers || [];
  g.tickers.push(dt => {
    if (!R.run) { if ((R.next -= dt) <= 0) { R.run = true; R.x = -R.dir * 240; R.hit.clear(); R.horned = 0; } place(); return; }
    R.x += R.dir * RIG_SPEED * dt; place();
    const me = g.truck?.center(), head = V(R.x + R.dir * 10, 2, lane());
    if (me) { const ahead = (me.x - R.x) * R.dir; if (ahead > 0 && ahead < 120 && R.horned < 2 && Math.abs(me.z - HWY_Z) < 40 && (R.horned === 0 || ahead < 60)) { if (!R.horned) g.say('Big rig coming down the highway', 2.5); R.horned++; sfx.trainHorn(head); } }
    if ((R.rumbleT -= dt) <= 0) { R.rumbleT = .35; if (me && me.distanceTo(head) < 90) { sfx.rumble(head); g.quake?.(head, .3, 30, 500); } }
    if (Math.random() < dt * 10) g.fx.emit('smoke', V(R.x - R.dir * 9, .4, lane() + rnd(-1.2, 1.2)), { vel: V(-R.dir * 8, rnd(1, 3), rnd(-2, 2)), size: .7, grow: 3, life: 1.4, shade: .9, tint: '#e8cc98', opacity: .5 });
    const lo = Math.min(R.x - R.dir * 10, R.x + R.dir * 10.5) - .5, hi = Math.max(R.x - R.dir * 10, R.x + R.dir * 10.5) + .5;
    for (const t of g.trucks) {
      if (t.dead || R.hit.has(t)) continue; const c = t.center();
      if (c.x > lo && c.x < hi && Math.abs(c.z - lane()) < 2.9 && c.y < 5) {
        R.hit.add(t); const side = Math.sign(c.z - lane()) || 1, dir = V(R.dir, .45, side * .7).normalize();
        t.hit(c.clone().add(V(-R.dir, 0, 0)), dir, 110, 1.3, 'ram', null); t.push(c, dir, 4200); g.stampEvent('hauler', null, t); t.damage(48, 'Flattened by a potato truck');
        g.fx.sparks(c, 30); sfx.crunch(1.8, c); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? .9 : .3); g.say(`${t.name} got Tater Hauled`);
      }
    }
    if (Math.abs(R.x) > 245 && Math.sign(R.x) === R.dir) { R.run = false; R.dir = -R.dir; R.next = 38 + Math.random() * 22; R.x = 400; place(); }
  });
}

export const desert = {
  onBlast(g, p, power, by) { g.shopFire?.blast(p, power, by); },
  onWreck(g, truck) { maybeScavenger(g, truck, .2, ['vulture']); }, // one wreck in five, the buzzards come down
  id: 'desert', name: 'Fry Gulch', place: 'Desert truck stop', surface: 'dirt', song: 'desert',
  puddles: null,
  blurb: 'High noon at a truck stop in the middle of nowhere. Blow up the gas pumps, jump the dry wash and the canyon, topple the saguaros, ride out the dust devils, and stay off the highway when the potato truck comes through. It does not brake.',
  build(g) {
    const S = g.S; g.tumbleweeds = []; g.devils = [];
    S.background = new THREE.Color('#9ac8f0'); S.fog = new THREE.Fog('#f0d8b0', 90, 330);
    sky(g, { top: '#2a6ad0', top2: '#4a8ae0', mid: '#9ac8f0', bot: '#f0dcb8', ground: '#f0d8b0', dir: V(.25, 1, .3), body: 'sun', bodySize: 40, bodyColor: '#fff8e0',
      clouds: { n: 10, lit: '#ffffff', shade: '#d8e0f0', rim: null, el: [.2, .6], drift: .002 }, birds: 'crows' });
    g.add(new THREE.HemisphereLight('#cfe4ff', '#c08a5a', 1.3));
    keyLight(g, '#fff4dc', 2.8, V(.25, 1, .3), 50);
    g.bounds = { x: 110, z: 88 };

    // ---------- sand, the highway, the lot, the wash ----------
    const sand = paint(512, 512, (c, w, h) => { c.fillStyle = '#d3aa76'; c.fillRect(0, 0, w, h);
      const wrap = f => { for (const x of [-w, 0, w]) for (const y of [-h, 0, h]) { c.save(); c.translate(x, y); f(); c.restore(); } };
      for (let i = 0; i < 26; i++) { const x = rnd(0, w), y = rnd(0, h), r = rnd(50, 130), col = pick(['196,138,88', '232,204,150', '204,150,98', '224,186,130']); wrap(() => { const q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${col},.4)`); q.addColorStop(1, `rgba(${col},0)`); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }); }
      // wind ripples: short curved crests, lit on one side, only where the sand lies deep
      for (let p = 0; p < 7; p++) { const px = rnd(0, w), py = rnd(0, h); for (let k = 0; k < 9; k++) { const y = py + (k - 4) * 11, l = rnd(30, 70) * Math.sin((k + 1) / 10 * 3.14), x = px + rnd(-10, 10), b = rnd(-8, 8); wrap(() => { for (const [o, col] of [[0, 'rgba(120,76,40,.16)'], [3, 'rgba(255,238,200,.2)']]) { c.strokeStyle = col; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - l, y + o); c.quadraticCurveTo(x, y + o + b, x + l, y + o); c.stroke(); } }); } }
      speckle(c, w, h, 12000, ['#e4c08a', '#c09464', '#d2a872', '#b0804f', '#ecd0a0'], 2); });
    sand.wrapS = sand.wrapT = THREE.RepeatWrapping; sand.repeat.set(30, 30);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), toon('#fff', { map: sand })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; g.add(ground);
    wear(g, 240, 196, { dark: '#8a6440', light: '#fff2d8', patches: 70, tracks: 30, stains: 10, drifts: 70, strength: 1.9, extra(c, W, H, ppm) { // the wash's gravel bed: a wandering damp stripe, not a painted strip
      for (let x = 0; x < W; x += ppm * 1.4) { const y = H / 2 + (52 + Math.sin(x / ppm * .09) * 1.1) * ppm, r = ppm * rnd(2.2, 3.6), q = c.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = q; c.fillRect(x - r, y - r, r * 2, r * 2); }
    } }); // hardpan, wind drifts, ruts from the big rigs
    const hwy = paint(1024, 128, (c, w, h) => { c.fillStyle = '#3a3634'; c.fillRect(0, 0, w, h); speckle(c, w, h, 4000, ['#46423e', '#2e2a28', '#504a44'], 2); c.fillStyle = '#e8b020'; for (let x = 0; x < w; x += 48) { c.fillRect(x, h / 2 - 5, 30, 3); c.fillRect(x, h / 2 + 2, 30, 3); } c.fillStyle = '#ddd'; c.fillRect(0, 8, w, 3); c.fillRect(0, h - 11, w, 3);
      for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(20,16,14,.5)'; c.fillRect(rnd(0, w), rnd(20, h - 20), rnd(30, 120), rnd(2, 5)); } }); // tar snakes
    hwy.wrapS = THREE.RepeatWrapping; hwy.repeat.set(4, 1); decal(g, 240, 12, hwy, 0, HWY_Z, 0, .02); setupRig(g);
    const lotT = paint(512, 512, (c, w, h) => { c.fillStyle = '#5a524a'; c.fillRect(0, 0, w, h); speckle(c, w, h, 9000, ['#6a6258', '#4a443c', '#7a7268'], 2); for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(20,14,10,.45)'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(10, 40), rnd(6, 20), rnd(0, 3), 0, 7); c.fill(); } }); // oil stains
    decal(g, 110, 46, lotT, -10, -24, 0, .015);
    // the dry wash: a sunken sandy channel north of the road, with banks you launch off
    const washZ = 52;
    // The banks come in short lengths with lanes between them, lined up so a lane runs straight through both rows.
    // Each length is one solid hump: a 5 m launch face outside, a 3 m flat top, a 4 m slope down into the wash and
    // sloped ends. A truck that lands in the channel, comes at a bank slowly or from the side, can always drive out.
    // (They used to be 26 m wide wedges 2 m apart, hollow underneath, with a 1.6 m wall facing the wash.)
    for (const x of [-96, -74, -52, -30, -8, 40, 62, 84]) for (const s of [-1, 1]) bank(g, x, washZ + s * 7.5, s < 0 ? 0 : Math.PI, { w: 10, d: 3, h: 1.6, front: 5, back: 4, ends: 3.5, soil: ground });
    // where the old road crosses the wash: a concrete causeway with sloped edges all round, so a truck that comes at
    // it from the channel climbs on instead of jamming against a slab (it was a slab on stilts with a slot under it)
    bank(g, 16, washZ, 0, { w: 10, d: 14, h: 1.7, front: 6, back: 6, ends: 3, mat: surf('concrete', 1, 1, '#d2c6b4'), sideMat: surf('concrete', 1, 1, '#a89c8c') });
    for (const s of [-1, 1]) for (const z of [-6, 6]) { const p = PO(new THREE.Mesh(new Cyl(.08, .08, 1.1, 6), toon('#e8e0cc')), 16 + s * 5.2, 2.25, washZ + z); p.castShadow = true; g.add(p); g.add(PO(new THREE.Mesh(new Box(.18, .12, .04), toon('#ff6a2a')), 16 + s * 5.2, 2.7, washZ + z)); } // reflector posts at the corners

    // ---------- Hot Plate Mesa along the south side, and a board at the foot of each ramp ----------
    const table = mesa(g), board = toon('#fff', { map: mesaSign() });
    for (const [x, s] of table.feet) { const grp = new THREE.Group(); grp.position.set(x, 0, -57.5); grp.rotation.y = -s * .6;
      for (const px of [-1.9, 1.9]) grp.add(PO(new THREE.Mesh(new Cyl(.1, .12, 4.2, 8), toon('#6a5040')), px, 2.1, 0));
      const wood = toon('#6a5040'), face = PO(new THREE.Mesh(new Box(5, 2.5, .14), [wood, wood, wood, wood, board, board]), 0, 3.4, .1); addOutline(face, .02); grp.add(face); grp.traverse(o => o.isMesh && (o.castShadow = true));
      topple(g, grp, 2, 2.3, .15, { name: 'Mesa sign', points: 60, release: { mass: 60 } }); }

    // ---------- the gas station: canopy, four pumps (explosive), the store ----------
    {
      const cx = -28, cz = -22;
      const can = block(g, 24, 1.2, 12, [toon('#c4161c'), toon('#c4161c'), toon('#eee'), toon('#f4f0e8'), toon('#c4161c'), toon('#c4161c')], cx, 5, cz, 0, { outline: .04, solid: false });
      const canT = paint(1024, 64, (c, w, h) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd84a'; c.fillRect(0, h - 10, w, 6); words(c, 'FRY GULCH FUEL · LAST GAS 140 MILES · DIESEL · ICE · JERKY', w / 2, h * .42, 30, '#fff'); });
      for (const s of [-1, 1]) g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(24, 1.2), toon('#fff', { map: canT, side: THREE.DoubleSide })), cx, 5.6, cz + s * 6.02));
      for (const x of [-9, 9]) for (const z of [-3, 3]) block(g, .5, 5, .5, toon('#e8e0cc'), cx + x, 0, cz + z, 0, { outline: .02 });
      const under = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff8e8').multiplyScalar(1.5) }); under.userData.noBake = true;
      for (const x of [-6, 0, 6]) g.add(PO(new THREE.Mesh(new Box(2, .05, .6), under), cx + x, 4.96, cz));
      for (const x of [-6, -2, 2, 6]) {
        const grp = new THREE.Group(); grp.position.set(cx + x, 0, cz);
        const face = paint(128, 256, (c, w, h) => { c.fillStyle = '#f4f0e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, 40); words(c, 'GAS', w / 2, 20, 22, '#fff'); c.fillStyle = '#111'; c.fillRect(14, 56, w - 28, 40); c.font = '700 22px "Courier New"'; c.fillStyle = '#ff5a3a'; c.textAlign = 'center'; c.fillText('$9.99', w / 2, 84);
          c.font = '700 13px Rubik'; c.fillStyle = '#333'; c.fillText('REG · PLUS · LARD', w / 2, 120); c.fillStyle = '#e8b020'; for (let k = 0; k < 3; k++) c.fillRect(20 + k * 32, 136, 24, 24); grime(c, w, h, 200, .15); });
        grp.add(PO(new THREE.Mesh(new Box(.9, 1.9, .6), [toon('#c4161c'), toon('#c4161c'), toon('#c4161c'), toon('#333'), toon('#fff', { map: face }), toon('#fff', { map: face })]), 0, 1.15, 0));
        grp.add(PO(new THREE.Mesh(new Box(1.2, .2, .9), toon('#8a8480')), 0, .1, 0), PO(new THREE.Mesh(new THREE.TorusGeometry(.25, .04, 6, 12, Math.PI), toon('#111')), .5, 1, 0));
        grp.traverse(o => o.isMesh && (o.castShadow = true)); g.add(grp);
        const b = g.solid(null, [[.45, 1, .3, V(0, 1, 0)]], { pos: grp.position, quat: grp.quaternion });
        new Breakable(g, { obj: grp, body: b, hp: 40, name: 'Gas pump', points: 300, size: .6, explosive: 1.6, ramBlast: true, burn: true, centerOff: V(0, 1, 0), release: { mass: 250 } }); // shears off its island (and, this being the movies, goes up)
      }
      // the store: a stucco box, a "COLD BEER" neon, ice chest, propane cage
      building(g, { x: cx, z: cz - 16, w: 18, d: 10, floors: 0, gh: 5, wall: 'stucco', color: '#e8d8b8', trim: '#c4161c', roof: '#8a7a60', shops: [{ name: 'TRADING POST', sub: 'COLD BEER · JERKY · FIREWORKS', col: '#c4161c', theme: 'trading', band: '#3a2a20' }, { name: '& MART', sub: 'RATTLESNAKE EGGS INSIDE*  (*rocks)', col: '#ff5a3a', theme: 'bait', band: '#3a2a20' }], antenna: true });
      shopFireworks(g, { x: cx, z: cz - 16, w: 18, d: 10, h: 5 });
      P.vendingMachine(g, cx + 10, cz - 13, 0); for (let k = 0; k < 4; k++) P.propaneTank(g, cx - 10 + k * .8, cz - 11.6);
      for (let k = 0; k < 3; k++) P.oilDrum(g, cx + 12, cz - 18 + k * .9, { kind: 'oil' });
      dumpster(g, cx - 12, cz - 20, Math.PI / 2, 'FRY GULCH FUEL');
    }
    // ---------- Mom's Skillet: a chrome diner with a giant frying pan on the roof ----------
    {
      const dx = 34, dz = -28;
      building(g, { x: dx, z: dz, w: 22, d: 9, floors: 0, gh: 5, wall: 'siding', color: '#c8ccd4', trim: '#c4161c', roof: '#6a6e74', shops: [{ name: "MOM'S SKILLET", sub: 'BREAKFAST ALL DAY · PIE ALL NIGHT', col: '#c4161c', theme: 'diner', band: '#1c2f55' }, { name: 'PIE COUNTER', sub: 'ASK ABOUT TODAY\'S PIE', col: '#5ac8c8', theme: 'diner', band: '#1c2f55' }], rooftop: false });
      const pan = new THREE.Group(); pan.position.set(dx, 5, dz);
      const disc = PO(new THREE.Mesh(new Cyl(4, 3.6, .7, 28), toon('#2a2a2e')), 0, .5, 0); addOutline(disc, .04); pan.add(disc);
      pan.add(PO(new THREE.Mesh(new Box(5, .4, .7), toon('#2a2a2e')), 6, .7, 0));
      for (const [x, z, c] of [[-1.2, -.6, '#ffd84a'], [1.2, .8, '#ffd84a']]) { pan.add(PO(new THREE.Mesh(new Cyl(1.1, 1.1, .1, 18), toon('#f8f8f0')), x, .9, z)); pan.add(PO(new THREE.Mesh(new Ball(.45, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(c)), x, .92, z)); } // two eggs, sunny side up
      pan.traverse(o => o.isMesh && (o.castShadow = true)); g.add(pan);
      const ms = paint(1024, 192, (c, w, h) => { c.clearRect(0, 0, w, h); c.shadowColor = '#ff4fa3'; c.shadowBlur = 16; words(c, "MOM'S SKILLET", w / 2, h * .38, 88, '#ffd0ec', '#ff4fa3'); c.shadowColor = '#5ac8ff'; c.font = '900 30px Bungee, Impact'; c.fillStyle = '#c8f0ff'; c.textAlign = 'center'; c.fillText('EAT HERE · GET GAS · PIE 24 HRS', w / 2, h * .82); });
      const nm = new THREE.MeshBasicMaterial({ map: ms, transparent: true, color: new THREE.Color('#fff').multiplyScalar(1.6), side: THREE.DoubleSide }); nm.userData.noBake = true;
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), nm), dx, 7.4, dz + 4.6));
      for (const [x, z] of [[dx - 8, dz + 8], [dx, dz + 8.5], [dx + 8, dz + 8]]) picnicTable(g, x, z, 0);
      for (let i = 0; i < 3; i++) P.trashCan(g, dx - 12 + i * 2, dz + 5.5);
    }
    // ---------- the Sleep-Eezy Motor Court: an L of rooms, a dry pool, the arrow sign ----------
    {
      const mx = -70, mz = -40;
      const rooms = (a, n) => Array.from({ length: n }, (_, i) => ({ name: 'ROOM ' + (a + i), sub: pick(['HBO!', 'COLOR TV', 'MAGIC FINGERS', 'NO PETS', 'ICE MACHINE BROKE', 'AIR COOLED']), col: ['#5ac8c8', '#ff7a5a', '#ffd84a', '#7aa0e0'][i % 4], theme: 'motel', band: '#1c2f55', awning: false }));
      building(g, { x: mx, z: mz, w: 40, d: 8, floors: 0, gh: 4.2, wall: 'stucco', color: '#f0e0c8', trim: '#ff7a5a', roof: '#c8a888', shops: rooms(1, 6), rooftop: true, antenna: false });
      building(g, { x: mx - 24, z: mz + 7, yaw: Math.PI / 2, w: 22, d: 8, floors: 0, gh: 4.2, wall: 'stucco', color: '#f0e0c8', trim: '#ff7a5a', roof: '#c8a888', shops: rooms(7, 3), antenna: false });
      // the pool: dry, cracked, a skate-bowl you can drop into
      const pool = paint(512, 256, (c, w, h) => { c.fillStyle = '#7ac8d8'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(30,60,80,.5)'; c.lineWidth = 2; for (let i = 0; i < 20; i++) { c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 5; k++) c.lineTo(x += rnd(-30, 30), y += rnd(-30, 30)); c.stroke(); } c.fillStyle = '#ffd84a'; c.font = '900 30px Bungee'; c.textAlign = 'center'; c.fillText('NO LIFEGUARD', w / 2, h * .2); c.fillText('NO WATER', w / 2, h * .85); });
      decal(g, 16, 8, pool, mx + 2, mz + 12, 0, .02);
      for (const s of [-1, 1]) { rampAt(g, mx + 2 + s * 10.5, 0, mz + 12, s > 0 ? -Math.PI / 2 : Math.PI / 2, 3, 8, 1, toon('#e8f4f8')); }
      for (let k = 0; k < 4; k++) P.bench(g, mx - 6 + k * 4, mz + 18, Math.PI);
      // the sign: a tall pole, a pink arrow, "VACANCY" that flickers
      const sg = paint(512, 512, (c, w, h) => { c.fillStyle = '#1c2f55'; c.fillRect(0, 0, w, h * .62); words(c, 'SLEEP', w / 2, h * .12, 70, '#ffd84a'); words(c, 'EEZY', w / 2, h * .28, 70, '#ff7a5a'); c.font = '700 26px Rubik'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText('MOTOR COURT', w / 2, h * .4); c.fillText('COLOR TV · AIR COOLED', w / 2, h * .48); c.fillText('TRUCKERS WELCOME', w / 2, h * .56);
        c.fillStyle = '#ff4fa3'; c.beginPath(); c.moveTo(w * .1, h * .7); c.lineTo(w * .75, h * .7); c.lineTo(w * .75, h * .64); c.lineTo(w * .95, h * .78); c.lineTo(w * .75, h * .92); c.lineTo(w * .75, h * .86); c.lineTo(w * .1, h * .86); c.fill(); words(c, 'VACANCY', w * .44, h * .78, 40, '#fff'); });
      const sgM = new THREE.MeshBasicMaterial({ map: sg, transparent: true, side: THREE.DoubleSide, color: new THREE.Color('#fff').multiplyScalar(1.3) }); sgM.userData.noBake = true; g.vacancy = sgM;
      const sign = new THREE.Group(); sign.position.set(mx + 22, 0, mz + 20);
      sign.add(PO(new THREE.Mesh(new Cyl(.25, .3, 10, 10), toon('#8a8480')), 0, 5, 0), PO(new THREE.Mesh(new THREE.PlaneGeometry(6, 6), sgM), 0, 11, .3));
      sign.traverse(o => o.isMesh && (o.castShadow = true));
      topple(g, sign, .4, 5, .4, { name: 'Motel sign', points: 350, release: { mass: 200 }, onRelease() { g.say('NO VACANCY.'); } });
      const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#6a8a4a', '#c9b05a', '#d06a2a', '#5ac8c8'];
      for (let k = 0; k < 8; k++) if (Math.random() < .6) P.junkCar(g, mx - 16 + k * 4.6, mz + 6, rnd(-.06, .06), pick(cols));
    }
    // ---------- the World's Largest Corn Dog, east of the diner ----------
    {
      const cd = new THREE.Group(); cd.position.set(72, 0, -30);
      const stick = PO(new THREE.Mesh(new Cyl(.35, .35, 6, 10), toon('#e8d0a0')), 0, 3, 0); addOutline(stick, .03);
      const dog = PO(new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 7, 8, 16), toon('#d89030')), 0, 11, 0); addOutline(dog, .05);
      cd.add(stick, dog);
      for (let k = 0; k < 6; k++) { const m = PO(new THREE.Mesh(new THREE.TorusGeometry(1.78, .14, 6, 20, Math.PI * .9), toon('#e8b020')), 0, 8.4 + k * 1.1, 0); m.rotation.set(Math.PI / 2, 0, k * 1.2); cd.add(m); } // mustard zigzag
      const base = paint(512, 256, (c, w, h) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); words(c, "WORLD'S LARGEST", w / 2, h * .3, 42, '#ffd84a'); words(c, 'CORN DOG', w / 2, h * .62, 58, '#fff'); c.font = '700 18px Rubik'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('(DO NOT LICK) · EST. 1958', w / 2, h * .88); });
      cd.add(PO(new THREE.Mesh(new Box(5, 2.4, 3), [toon('#c4161c'), toon('#c4161c'), toon('#c4161c'), toon('#333'), toon('#fff', { map: base }), toon('#fff', { map: base })]), 0, 1.2, 0));
      cd.traverse(o => o.isMesh && (o.castShadow = true));
      topple(g, cd, 2.5, 6, 1.5, { name: "World's Largest Corn Dog", points: 1000, release: { mass: 600 }, onRelease() { g.say("THE WORLD'S LARGEST CORN DOG HAS FALLEN."); sfx.crunch(1.5, cd.position); } });
    }
    // ---------- the road's furniture: a big rig parked on the shoulder, billboards, phone poles ----------
    {
      const rig = new THREE.Group(); rig.position.set(-62, 0, HWY_Z + 11); rig.rotation.y = Math.PI / 2;
      const tr = paint(1024, 256, (c, w, h) => { c.fillStyle = '#eeeae0'; c.fillRect(0, 0, w, h); words(c, 'SPUDSON FREIGHT', w / 2, h * .38, 80, '#1c2f55'); c.font = '700 30px Rubik'; c.fillStyle = '#c4161c'; c.textAlign = 'center'; c.fillText('42,000 LBS OF FROZEN CRINKLE CUT · HOW\'S MY DRIVING?', w / 2, h * .75); grime(c, w, h, 900, .15); });
      rig.add(PO(new THREE.Mesh(new Box(2.6, 3.4, 13), [toon('#fff', { map: tr }), toon('#fff', { map: tr }), toon('#ddd'), toon('#333'), toon('#ddd'), toon('#ddd')]), 0, 2.6, 0));
      rig.add(PO(new THREE.Mesh(new Box(2.6, 3, 3.6), toon('#c4161c')), 0, 2.2, 8.6), PO(new THREE.Mesh(new Box(2.3, 1.1, .1), new THREE.MeshStandardMaterial({ color: '#1a2a38', metalness: .7, roughness: .1 })), 0, 3.1, 10.42));
      for (const z of [-5, -3.6, 4, 9]) for (const s of [-1, 1]) rig.add(PO(new THREE.Mesh(new Cyl(.55, .55, .4, 14).rotateZ(Math.PI / 2), toon('#1c1c1c')), s * 1.2, .55, z));
      rig.traverse(o => o.isMesh && (o.castShadow = true)); g.add(rig);
      g.solid(null, [[1.3, 1.7, 6.5, V(0, 2.6, 0)], [1.3, 1.5, 1.8, V(0, 2.2, 8.6)]], { pos: rig.position, quat: rig.quaternion, userData: { mat: 'metal' } });
      const backM = toon('#fff', { map: paint(256, 128, (c, w, h) => { c.fillStyle = '#8f877c'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 32) { const v = 126 + rnd(-14, 14); c.fillStyle = `rgb(${v + 12},${v + 4},${v - 8})`; c.fillRect(x + 1, 0, 30, h); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x, 0, 2, h); } for (const y of [18, 60, 102]) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, y + 9, w, 4); c.fillStyle = '#6a5442'; c.fillRect(0, y, w, 10); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, y, w, 2); } grime(c, w, h, 260, .2); }) }); // the back of a hoarding: boards and stringers
      const bills = [['PIE', 'NEXT EXIT · MOM\'S SKILLET', '#ffd84a', '#c4161c'], ['SEE THE CORN DOG', 'YOU WILL NOT BE DISAPPOINTED', '#c4161c', '#fff'], ['REPENT', 'AND TRY THE CHILI', '#1c2f55', '#fff']];
      bills.forEach(([a, b2, bg, fg], i) => { const t = paint(512, 256, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); words(c, a, w / 2, h * .4, a.length > 6 ? 48 : 96, fg); c.font = '700 24px Rubik'; c.fillStyle = fg; c.textAlign = 'center'; c.fillText(b2, w / 2, h * .82); grime(c, w, h, 600, .2); });
        const x = -80 + i * 70, z = HWY_Z + (i % 2 ? -24 : 22); const bb = PO(new THREE.Mesh(new Box(10, 5, .3), [toon('#ddd'), toon('#ddd'), toon('#ddd'), toon('#ddd'), toon('#fff', { map: t }), backM]), x, 7, z); bb.rotation.y = i % 2 ? 0 : Math.PI; addOutline(bb, .03); g.add(bb);
        for (const s of [-3.5, 3.5]) block(g, .3, 5, .3, toon('#6a5040'), x + s, 0, z, 0, { outline: .01 }); });
      for (let x = -104; x <= 104; x += 26) { const grp = new THREE.Group(); grp.position.set(x, 0, HWY_Z - 9); grp.add(PO(new THREE.Mesh(new Cyl(.16, .2, 9, 8), toon('#6a5040')), 0, 4.5, 0), PO(new THREE.Mesh(new Cyl(.26, .26, .8, 10), toon('#8a8f90')), .42, 7.3, 0), ...[8.7, 8.1, 7.5].map(y => PO(new THREE.Mesh(new Cyl(.07, .1, .22, 6), toon('#5a8a86')), -.24, y, 0))); grp.traverse(o => o.isMesh && (o.castShadow = true)); topple(g, grp, .2, 4.5, .2, { name: 'Phone pole', points: 40, release: { mass: 110 } }); }
      for (let k = 0; k < 6; k++) P.cone(g, -40 + k * 3, HWY_Z - 3.5);
      P.hydrant(g, -14, -6); P.hydrant(g, 50, -12);
      for (let i = 0; i < 6; i++) P.tireStack(g, 92 + (i % 3) * 1.3, 30 + Math.floor(i / 3) * 1.3, 3);
    }
    // ---------- the desert: saguaros, rocks, a cattle skull, mesas on the horizon ----------
    for (let i = 0; i < 46; i++) { const x = rnd(-104, 104), z = rnd(-84, 84); if (Math.abs(z - HWY_Z) < 10 || (z < -6 && z > -56 && x > -96 && x < 80) || Math.abs(z - washZ) < 9 || g.onMesa(x, z, 9)) continue; saguaro(g, x, z, rnd(.8, 1.3)); }
    // rocks: low and flat enough to roll over like a speed bump, with a crunch and a puff of dust (Pat 2026-12-23: the
    // old knee-high solid ones caught trucks by the belly). None on the highway or in the wash and its banks.
    for (let i = 0; i < 42; i++) {
      const rr = rnd(.5, 1.6), h = .2 + rr * .18, x = rnd(-104, 104), z = rnd(20, 84); if (Math.abs(z - HWY_Z) < 10 || Math.abs(z - washZ) < 15) continue;
      const r = PO(new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), toon(pick(['#a8704a', '#8a5a3a', '#b88a5a']))), x, 0, z); r.rotation.y = rnd(0, 6.3); r.scale.set(1.1, h / rr / .93, 1.1); r.castShadow = true; g.add(r);
      bump(g, x, z, { r: rr * 1.25, h });
      crushable(g, x, z, rr * .8, (t, sp) => {
        const at = V(x, h, z); for (let k = 0; k < 8; k++) g.fx.emit('dust', at.clone(), { vel: V(rnd(-2, 2), rnd(.5, 2), rnd(-2, 2)), size: .6, grow: 1.8, life: 1, tint: '#c8a070' });
        sfx.impact?.('stone', Math.min(1, .2 + rr * .3 + sp * .02), at); t.feel?.(.25 + rr * .2, .4, 110); if (sp > 8) g.fx.sparks?.(at, 4);
      }, { once: false, min: 3, mat: 'stone', tall: h });
    }
    // (the far mesas are the backdrop's now: horizons.js desert)
    tumbleweeds(g, 14, { x0: -104, x1: 104, z0: -82, z1: 82 }, { wind: [1, .22] }); // tumbleweed.js: twig tangles on a gusty westerly
    boundsFence(g, g.bounds, '#9a8a7a');

    g.spawns = [{ pos: V(0, 0, 14), yaw: Math.PI }, { pos: V(-60, 0, 30), yaw: Math.PI / 2 }, { pos: V(70, 0, 20), yaw: -Math.PI / 2 }, { pos: V(10, 0, -54), yaw: 0 },
      { pos: V(-90, 0, -10), yaw: Math.PI / 2 }, { pos: V(90, 0, -50), yaw: -Math.PI / 2 }, { pos: V(40, 0, 70), yaw: Math.PI }, { pos: V(-40, 0, 72), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-28, 0, -8) }, { kind: 'oil', pos: V(34, 0, -16) }, { kind: 'oil', pos: V(16, 1.7, 52) }, { kind: 'oil', pos: V(-70, 0, -24) },
      { kind: 'ammo', pos: V(72, 0, -18) }, { kind: 'ammo', pos: V(-60, 0, 52) }, { kind: 'ammo', pos: V(60, 0, 60) }, { kind: 'ammo', pos: V(-100, 0, 20) }, { kind: 'ammo', pos: V(0, 0, -6) }, ...table.prizes];
    g.nextDevil = 8;
  },
  update(g, dt) {
    followLight(g);
    // a steady westerly: tumbleweeds roll along with it and wrap round when they reach the fence
    for (const t of g.tumbleweeds) { const b = t.b; b.wakeUp(); b.applyForce(new CANNON.Vec3(18, 0, 4)); if (b.position.y < t.s + .05 && Math.random() < .02) b.velocity.y += 3;
      if (b.position.x > 108) { b.position.set(-106, t.s + 1, rnd(-80, 80)); b.velocity.set(0, 0, 0); } }
    // dust devils: a spinning column of dust that wanders across the lot and shoves whatever it touches
    if ((g.nextDevil -= dt) <= 0 && g.devils.length < 2) { g.nextDevil = rnd(18, 35); const z = rnd(-60, 60); g.devils.push({ p: V(-100, 0, z), v: V(rnd(5, 8), 0, rnd(-2, 2)), t: 0 }); g.say('Dust devil!'); }
    for (let i = g.devils.length - 1; i >= 0; i--) {
      const d = g.devils[i]; d.t += dt; d.p.addScaledVector(d.v, dt); d.v.z += Math.sin(d.t * .7) * dt * 2;
      for (let k = 0; k < 5; k++) { const h = rnd(0, 14), a = d.t * 6 + rnd(0, 6.3), r = .6 + h * .22; g.fx.emit('dust', V(d.p.x + Math.cos(a) * r, h, d.p.z + Math.sin(a) * r), { vel: V(-Math.sin(a) * 6, 2.5, Math.cos(a) * 6), size: .9, grow: 2.5, life: 1.1, tint: '#d8b07a' }); }
      for (const t of g.trucks) { if (t.dead) continue; const p = t.body.position, dx = p.x - d.p.x, dz = p.z - d.p.z, dd = Math.hypot(dx, dz); if (dd < 5.5) { if (dd < 2.5 && t.fighter?.human) g.stampEvent('devil', t.fighter); const k = 1 - dd / 5.5, m = t.body.mass * dt; t.body.applyImpulse(new CANNON.Vec3((-dz / dd * 24 - dx / dd * 6) * k * m, 13 * k * m, (dx / dd * 24 - dz / dd * 6) * k * m)); t.body.angularVelocity.y += 4 * k * dt; } }
      if (d.p.x > 110) g.devils.splice(i, 1);
    }
    if (g.vacancy) g.vacancy.color.setScalar(Math.random() < .02 ? .5 : 1.3);
  },
};
