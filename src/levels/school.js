// FIGHTIN' FRYCOOKS HIGH: Friday night, homecoming's been cancelled, the stadium lights are on anyway.
// A football field ringed by a running track, bleachers you can drive up, the student lot, the auto shop, and one big school round a
// courtyard (Pat 2026-12-26): low wings at 5.6 m, the classroom wing at 9, the gym at 11. The way up is the ground itself (two grass
// banks) and the sloped metal roofs between levels; the way off is any edge you like: the roofs have no walls.
import { dressBlock } from '../architecture.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import { crownGeo } from '../foliage.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline, panelBox, deformable } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { sprinklers } from './setpieces.js';
import { sky } from './sky.js';
import { groundPaint } from './groundpaint.js';
import { serviceWall } from './servicewall.js';
import { surf } from './mats.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, rampAt, bank, levelOut, facade, groundPlane, decal, keyLight, followLight } from './lkit.js';
import { building, windowRow } from './buildings.js';
import { hangout } from './hangout.js';
import { ledges } from '../ledge.js';
import { fieldGoals } from '../gags.js';

const MAROON = '#7a1d2e', GOLD = '#f2b632', CREAM = '#f4ecd8';
const L1 = 5.6, L2 = 9, L3 = 11; // the three roofs: low wings, classrooms, gym
const JUMP = { x: 72, z: -8 };   // where the seniors put their ramp: the gym's north edge, over the lawn and into the lot

const BUS = [[104, -103], [102.5, -92], [94, -81], [80, -76.5], [60, -76], [40, -76.5], [29, -82], [24.5, -92], [23.5, -103]];

// ---------- the stadium floor: grass, track, field, all painted on one sheet ----------
const ST = { x0: -104, x1: 4, z0: -36, z1: 16, cx: -50, cz: -10, half: 28, rin: 17, rout: 24 };
function stadiumTex() {
  const ppm = 18, W = (ST.x1 - ST.x0) * ppm, H = (ST.z1 - ST.z0) * ppm, X = x => (x - ST.x0) * ppm, Z = z => (z - ST.z0) * ppm;
  return paint(W, H, (c) => {
    c.fillStyle = '#3d6b2c'; c.fillRect(0, 0, W, H); speckle(c, W, H, 30000, ['#4a7a34', '#355f26', '#56863c'], 2);
    const oval = (r) => { c.beginPath(); c.moveTo(X(ST.cx - ST.half), Z(ST.cz - r)); c.lineTo(X(ST.cx + ST.half), Z(ST.cz - r)); c.arc(X(ST.cx + ST.half), Z(ST.cz), r * ppm, -Math.PI / 2, Math.PI / 2); c.lineTo(X(ST.cx - ST.half), Z(ST.cz + r)); c.arc(X(ST.cx - ST.half), Z(ST.cz), r * ppm, Math.PI / 2, Math.PI * 1.5); c.closePath(); };
    oval(ST.rout); c.fillStyle = '#a8432e'; c.fill(); speckle(c, W, H, 0, []);
    c.save(); oval(ST.rout); c.clip(); speckle(c, W, H, 26000, ['#b84f38', '#963a28', '#c25a42'], 1.5); c.restore();
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; for (let k = 0; k <= 6; k++) { oval(ST.rin + k * (ST.rout - ST.rin) / 6); c.stroke(); }
    oval(ST.rin); c.fillStyle = '#3f7a2e'; c.fill();
    // the field: mowing stripes, end zones, yard lines and numbers
    const fx0 = ST.cx - 28, fx1 = ST.cx + 28, fz0 = ST.cz - 14, fz1 = ST.cz + 14;
    for (let k = 0; k < 12; k++) { c.fillStyle = k % 2 ? '#3a7a2a' : '#448a32'; c.fillRect(X(fx0 + 5 + k * 46 / 12), Z(fz0), 46 / 12 * ppm + 1, 28 * ppm); }
    for (const [ex, flip] of [[fx0, 1], [fx1 - 5, -1]]) {
      c.fillStyle = MAROON; c.fillRect(X(ex), Z(fz0), 5 * ppm, 28 * ppm);
      c.save(); c.translate(X(ex + 2.5), Z(ST.cz)); c.rotate(flip * -Math.PI / 2); words(c, 'FRYCOOKS', 0, 0, 3.4 * ppm, GOLD, '#fff'); c.restore();
    }
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(X(fx0), Z(fz0), 56 * ppm, 28 * ppm);
    for (let yd = 0; yd <= 100; yd += 5) { const x = X(fx0 + 5 + yd * .46); c.lineWidth = yd % 50 ? 2 : 4; c.beginPath(); c.moveTo(x, Z(fz0)); c.lineTo(x, Z(fz1)); c.stroke(); for (let h = 0; h < 5; h++) { const xx = X(fx0 + 5 + (yd + h) * .46); c.fillStyle = '#fff'; c.fillRect(xx, Z(ST.cz - 3), 1.5, 6); c.fillRect(xx, Z(ST.cz + 3), 1.5, 6); } }
    for (let yd = 10; yd < 100; yd += 10) { const n = String(yd <= 50 ? yd : 100 - yd); for (const [z, r] of [[fz0 + 4, Math.PI], [fz1 - 4, 0]]) { c.save(); c.translate(X(fx0 + 5 + yd * .46), Z(z)); c.rotate(r); words(c, n, 0, 0, 2 * ppm, 'rgba(255,255,255,.9)', null, 'Rubik, Arial', 800); c.restore(); } }
    // a season's worth of games: chewed-up turf between the hashes and in front of each goal, line paint scuffed off with it
    const soft = (x, z, r, col, al) => { const q = r * ppm, gr = c.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), q); gr.addColorStop(0, `rgba(${col},${al})`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(X(x) - q, Z(z) - q, q * 2, q * 2); };
    for (let i = 0; i < 420; i++) { const x = ST.cx + rnd(-23, 23), z = ST.cz + (rnd(-1, 1) + rnd(-1, 1) + rnd(-1, 1)) * 2.6; soft(x, z, rnd(.3, 1.5), pick(['116,92,54', '92,84,44', '134,112,66']), rnd(.1, .34)); }
    for (const s of [-1, 1]) for (let i = 0; i < 60; i++) soft(ST.cx + s * (23 + rnd(-3, 3)), ST.cz + rnd(-3, 3), rnd(.4, 1.4), '112,88,52', rnd(.1, .3));
    for (let i = 0; i < 3600; i++) { c.fillStyle = pick(['rgba(70,50,28,.4)', 'rgba(120,150,66,.4)', 'rgba(30,58,20,.4)']); c.fillRect(X(rnd(fx0, fx1)), Z(rnd(fz0, fz1)), 1.6, rnd(2, 5)); }
    // midfield: Spuddy the fighting french fry, spatula raised
    c.save(); c.translate(X(ST.cx), Z(ST.cz)); c.fillStyle = MAROON; c.beginPath(); c.arc(0, 0, 4.4 * ppm, 0, 7); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 6; c.stroke();
    c.fillStyle = GOLD; c.fillRect(-.7 * ppm, -2.8 * ppm, 1.4 * ppm, 5 * ppm); c.fillStyle = '#fff'; c.beginPath(); c.arc(-.25 * ppm, -1.6 * ppm, 6, 0, 7); c.arc(.3 * ppm, -1.6 * ppm, 6, 0, 7); c.fill();
    c.fillStyle = '#222'; c.fillRect(1 * ppm, -3 * ppm, 4, 3.4 * ppm); c.fillStyle = '#c8ccd0'; c.fillRect(.6 * ppm, -3.8 * ppm, 1.2 * ppm, .9 * ppm);
    words(c, 'FF', 0, 3.2 * ppm, 1.4 * ppm, '#fff', MAROON); c.restore();
    grime(c, W, H, 4000, .08);
  });
}

// ---------- props unique to the school ----------
function schoolBus(g, x, z, yaw, n) {
  const side = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#f2b51c'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1a1a'; c.fillRect(0, h * .62, w, 6); c.fillRect(0, h * .72, w, 4); c.fillRect(0, h * .9, w, h * .1);
    for (let k = 0; k < 9; k++) { const x0 = 70 + k * 100; c.fillStyle = '#1a1a1a'; c.fillRect(x0 - 4, h * .1 - 4, 86, h * .36 + 8); c.fillStyle = k % 3 ? '#2c3e50' : '#3b5266'; c.fillRect(x0, h * .1, 78, h * .36); c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(x0 + 6, h * .12, 10, h * .3); }
    words(c, 'FRYCOOK UNIFIED SCHOOL DISTRICT', w / 2, h * .54, 30, '#1a1a1a', null, 'Rubik, Arial', 800);
    words(c, `No. ${n}`, w * .9, h * .8, 26, '#1a1a1a', null, 'Rubik, Arial', 800);
    c.fillStyle = '#c4161c'; c.fillRect(w * .04, h * .66, 40, 40); words(c, 'STOP', w * .04 + 20, h * .66 + 20, 12, '#fff');
    grime(c, w, h, 900, .18);
  });
  const front = paint(256, 256, (c, w, h) => { c.fillStyle = '#f2b51c'; c.fillRect(0, 0, w, h); c.fillStyle = '#2c3e50'; c.fillRect(20, 30, w - 40, 100); c.fillStyle = '#111'; c.fillRect(w / 2 - 2, 30, 4, 100); words(c, 'SCHOOL BUS', w / 2, 16, 22, '#111'); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(40, 180, 16, 0, 7); c.arc(w - 40, 180, 16, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(70, 160, w - 140, 50); for (let i = 0; i < 6; i++) { c.fillStyle = '#555'; c.fillRect(76, 166 + i * 7, w - 152, 3); } grime(c, w, h, 200); });
  const top = toon('#f2b51c'), sm = toon('#fff', { map: side }), fm = toon('#fff', { map: front });
  const grp = new THREE.Group(); grp.position.set(x, 1.55, z); grp.rotation.y = yaw; g.add(grp);
  const body = panelBox(2.5, 2.4, 10, [4, 6, 18], [sm, sm, top, top, fm, top]); body.position.y = .25; grp.add(body);
  for (const [wx, wz] of [[-1.15, 3.4], [1.15, 3.4], [-1.15, -3], [1.15, -3]]) { const w = new THREE.Mesh(new Cyl(.55, .55, .4, 16).rotateZ(Math.PI / 2), toon('#151515')); w.position.set(wx, -1, wz); grp.add(w); }
  const bump = new THREE.Mesh(new Box(2.6, .3, .2), toon('#1a1a1a')); bump.position.set(0, -.85, 5.1); grp.add(bump);
  const arm = new THREE.Mesh(new Box(.05, .55, .55), toon('#c4161c')); arm.position.set(-1.3, .4, 3.6); grp.add(arm);
  const b = new CANNON.Body({ mass: 7000, material: g.mats.prop, angularDamping: .4 }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.25, 1.3, 5)), new CANNON.Vec3(0, .1, 0));
  b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [body], hp: 420, name: 'School bus', points: 500, size: 3.5, burn: true, explosive: 1.1, linger: 30, fireSize: 1.8, fireOff: V(0, 1.2, 3), toughness: 2, dentScale: 1.3 });
}
export function dumpster(g, x, z, yaw, label = 'FRYCOOK FOOD SERVICE') {
  const t = paint(256, 128, (c, w, h) => { c.fillStyle = '#2f6b3a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(i * 32, 0, 4, h); } words(c, label, w / 2, h * .4, 14, '#fff', null, 'Rubik, Arial', 800); words(c, 'NO GREASE · NO TIRES · NO MASCOTS', w / 2, h * .62, 9, '#ffd84a', null, 'Rubik, Arial', 700); grime(c, w, h, 500, .3); });
  const grp = new THREE.Group(); grp.position.set(x, .75, z); grp.rotation.y = yaw;
  const box = deformable(new THREE.Mesh(new Box(3, 1.5, 1.8, 8, 4, 5), toon('#fff', { map: t, vc: true }))); grp.add(box);
  const lid = new THREE.Mesh(new Box(3.05, .08, 1.9), toon('#1a1a1a')); lid.position.set(0, .8, 0); lid.rotation.x = -.12; grp.add(lid);
  const b = new CANNON.Body({ mass: 600, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.5, .75, .9))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [box], hp: 1e9, name: 'Dumpster', size: 1.6, dentScale: 1.3 });
}
export function picnicTable(g, x, z, yaw) {
  const wood = toon('#9a6a3e'), grp = new THREE.Group(); grp.position.set(x, .4, z); grp.rotation.y = yaw;
  for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new Box(2, .06, .2), wood); p.position.set(0, .38, -.33 + i * .22); grp.add(p); }
  for (const s of [-1, 1]) { const seat = new THREE.Mesh(new Box(2, .06, .28), wood); seat.position.set(0, .05, s * .72); grp.add(seat);
    for (const lx of [-.75, .75]) { const leg = new THREE.Mesh(new Box(.08, .9, .08), wood); leg.position.set(lx, -.05, s * .35); leg.rotation.x = s * .45; grp.add(leg); } }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 60, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1, .35, .85))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 30, name: 'Picnic table', points: 25, size: 1 });
}
function hurdle(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); const bar = new THREE.Mesh(new Box(1.2, .14, .03), toon('#fff')); bar.position.y = .45;
  const stripe = new THREE.Mesh(new Box(.4, .145, .035), toon('#111')); stripe.position.y = .45; grp.add(bar, stripe);
  for (const s of [-1, 1]) { const leg = new THREE.Mesh(new Box(.04, .9, .04), toon('#888')); leg.position.set(s * .58, 0, 0); const foot = new THREE.Mesh(new Box(.05, .04, .6), toon('#888')); foot.position.set(s * .58, -.43, -.2); grp.add(leg, foot); }
  grp.rotation.y = yaw; grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 6, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, .45, .3))); b.position.set(x, .45, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
}
function dummy(g, x, z) {
  const grp = new THREE.Group(); const pad = new THREE.Mesh(new Cyl(.32, .32, 1.6, 14), toon(MAROON)); pad.position.y = .2; addOutline(pad, .015);
  const band = new THREE.Mesh(new Cyl(.33, .33, .2, 14), toon(GOLD)); band.position.y = .6; const base = new THREE.Mesh(new Cyl(.42, .45, .2, 14), toon('#222')); base.position.y = -.68; grp.add(pad, band, base);
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 25, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.33, .44, 1.8, 10)); b.position.set(x, .9, z); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Tackling dummy', points: 15, size: .6 });
}
function cooler(g, x, z) {
  const t = paint(128, 128, (c, w, h) => { c.fillStyle = '#ff7a1a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, h * .35, w, h * .3); words(c, 'FRY-ADE', w / 2, h * .5, 20, '#ff7a1a'); });
  const grp = new THREE.Group(); grp.position.set(x, .95, z);
  const can = new THREE.Mesh(new Cyl(.35, .32, .8, 18), toon('#fff', { map: t })); can.castShadow = true; addOutline(can, .015);
  const lid = new THREE.Mesh(new Cyl(.37, .37, .1, 18), toon('#fff')); lid.position.y = .45; const table = new THREE.Mesh(new Box(1, .5, .6), toon('#556')); table.position.y = -.65; grp.add(can, lid, table);
  const b = new CANNON.Body({ mass: 30, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.5, .7, .35))); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 8, name: 'Fry-Ade cooler', points: 60, size: .6,
    onBreak() { g.geyser(grp.position.clone().setY(.2), 3, '#c8661a'); for (let i = 0; i < 30; i++) g.fx.emit('water', grp.position.clone(), { vel: V(rnd(-4, 4), rnd(2, 7), rnd(-4, 4)), size: .35, grow: 1, life: 1, tint: '#ff9a3a' }); g.say('Fry-Ade shower!'); } });
}
// tall things that topple when rammed: a static collider that lets go (see Breakable.letGo)
// A pyramid skylight on the main roof. Pat's note (2026-12-20): trucks got hung up on them; they should shatter
// under you and leave a hole a tyre just bumps over. The glass is a trigger, not a wall: any truck touching it
// bursts it (shards, tinkle), and what's left is the metal curb round a dark hole, a 10 cm static lip to roll over.
function skylight(g, x, z) {
  const y = 9, grp = new THREE.Group(); grp.position.set(x, y, z); g.add(grp);
  const glassM = g._skyGlass || (g._skyGlass = new THREE.MeshStandardMaterial({ color: '#8ab4d8', metalness: .3, roughness: .1, transparent: true, opacity: .8 }));
  const frameM = g._skyFrame || (g._skyFrame = toon('#8a8f96'));
  const pyr = new THREE.Mesh(new Cone(1.6, 1, 4), glassM); pyr.rotation.y = Math.PI / 4; pyr.position.y = .5 + .1; grp.add(pyr);
  // the curb it sits on, and the room below seen through the hole once it's gone
  for (const [w, d, px, pz] of [[2.4, .14, 0, 1.13], [2.4, .14, 0, -1.13], [.14, 2.1, 1.13, 0], [.14, 2.1, -1.13, 0]]) { const c = new THREE.Mesh(new Box(w, .12, d), frameM); c.position.set(px, .06, pz); c.castShadow = true; grp.add(c); }
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2), g._skyHole || (g._skyHole = new THREE.MeshBasicMaterial({ color: '#1a1612' }))); hole.position.y = .02; hole.visible = false; grp.add(hole);
  g.solid(null, [[1.2, .06, 1.2]], { pos: V(x, y + .06, z), quat: new THREE.Quaternion(), userData: { mat: 'metal' } }); // the lip: a little bump
  const pb = new CANNON.Body({ mass: 0 }); pb.addShape(new CANNON.Box(new CANNON.Vec3(1.1, .5, 1.1))); pb.position.set(x, y + .6, z); pb.collisionResponse = false; g.W.addBody(pb);
  (g.noBake || (g.noBake = [])).push(pyr, hole);
  const br = new Breakable(g, { obj: grp, body: pb, hp: 4, name: 'Skylight', mat: 'glass', points: 80, size: 1.1, keep: [grp] });
  br.noBlob = true;
  br.onBreak = () => {
    const at = V(x, y + .6, z); g.W.removeBody(pb); pyr.visible = false; hole.visible = true; sfx.glass(at); sfx.glass(at.clone().add(V(.8, 0, 0)));
    for (let i = 0; i < 40; i++) g.fx.chip(V(x + rnd(-1, 1), y + rnd(.2, .9), z + rnd(-1, 1)), V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), pick(['#cfe4f0', '#9ac0d8', '#e8f4fa']), { size: rnd(.6, 1.1), life: rnd(1.5, 3) });
    for (let i = 0; i < 10; i++) g.fx.emit('spark', at.clone().add(V(rnd(-1, 1), rnd(-.3, .3), rnd(-1, 1))), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .1, grow: .02, life: .35 });
  };
  pb.addEventListener('collide', e => { if (e.body.collisionFilterGroup === 4 && !br.broken) queueMicrotask(() => br.smash()); });
  return br;
}
export function topple(g, grp, hx, hy, hz, o) {
  g.add(grp); const b = g.solid(null, [[hx, hy, hz, V(0, hy, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 999, size: .5, centerOff: V(0, 1, 0), ...o });
}
function goalpost(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const y = toon('#ffd21a');
  const post = new THREE.Mesh(new Cyl(.12, .12, 3, 10), y); post.position.y = 1.5;
  const cross = new THREE.Mesh(new Cyl(.08, .08, 5.6, 10).rotateX(Math.PI / 2), y); cross.position.y = 3;
  const pad = new THREE.Mesh(new Cyl(.3, .3, 1.8, 12), toon(MAROON)); pad.position.y = .9; grp.add(post, cross, pad);
  for (const s of [-1, 1]) { const u = new THREE.Mesh(new Cyl(.06, .06, 6, 8), y); u.position.set(0, 6, s * 2.8); grp.add(u); const fl = new THREE.Mesh(new THREE.PlaneGeometry(.3, .6), new THREE.MeshBasicMaterial({ color: '#ff3a1a', side: THREE.DoubleSide })); fl.position.set(.16, 8.7, s * 2.8); grp.add(fl); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, .35, 1.6, .35, { name: 'Goal post', points: 300, release: { mass: 160 }, onRelease() { g.say('THE GOAL POSTS ARE COMING DOWN!'); sfx.crunch(1.2, grp.position); } });
}
function flagpole(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const pole = new THREE.Mesh(new Cyl(.06, .1, 12, 10), chrome()); pole.position.y = 6; const ball = new THREE.Mesh(new Ball(.15, 10, 8), toon(GOLD)); ball.position.y = 12.1;
  const flag = paint(256, 160, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); c.fillStyle = GOLD; c.fillRect(0, 0, w, 16); c.fillRect(0, h - 16, w, 16); words(c, 'FRYCOOKS', w / 2, h / 2, 40, GOLD, '#fff'); });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5, 8, 1), new THREE.MeshToonMaterial({ map: flag, side: THREE.DoubleSide })); fm.position.set(0, 11, 1.25); fm.rotation.y = Math.PI / 2; fm.userData.noBake = true;
  const p = fm.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2) * .15);
  const base = new THREE.Mesh(new Cyl(.6, .7, .4, 16), toon('#9a948a')); base.position.y = .2; grp.add(pole, ball, fm, base);
  return topple(g, grp, .15, 6, .15, { name: 'Flagpole', points: 120, release: { mass: 80 } });
}
function mascot(g, x, z, yaw) { // Spuddy: twelve feet of fiberglass french fry
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const face = paint(256, 512, (c, w, h) => {
    c.fillStyle = '#f5c542'; c.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) { c.fillStyle = 'rgba(200,120,30,.25)'; c.fillRect(rnd(0, w), rnd(0, h), rnd(3, 12), rnd(2, 6)); }
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(w * .32, h * .3, 34, 44, 0, 0, 7); c.ellipse(w * .7, h * .3, 34, 44, 0, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(w * .36, h * .32, 16, 0, 7); c.arc(w * .66, h * .32, 16, 0, 7); c.fill();
    c.strokeStyle = '#111'; c.lineWidth = 10; c.beginPath(); c.moveTo(w * .15, h * .2); c.lineTo(w * .45, h * .24); c.moveTo(w * .85, h * .2); c.lineTo(w * .57, h * .24); c.stroke(); // angry brows
    c.fillStyle = '#5a1010'; c.beginPath(); c.ellipse(w * .5, h * .45, 50, 26, 0, 0, Math.PI); c.fill(); c.fillStyle = '#fff'; c.fillRect(w * .4, h * .45, 50, 10);
    c.fillStyle = MAROON; c.fillRect(0, h * .72, w, h * .28); words(c, '#1', w / 2, h * .85, 70, GOLD, '#fff');
  });
  const fryM = toon('#fff', { map: face }), plain = toon('#f5c542');
  const body = new THREE.Mesh(new Box(1.6, 6, 1.6), [plain, plain, plain, plain, fryM, plain]); body.position.y = 4.4; body.castShadow = true; addOutline(body, .05);
  const hat = new THREE.Mesh(new Cyl(1, .9, 1.4, 16), toon('#fff')); hat.position.y = 8.1; const puff = new THREE.Mesh(new Ball(1.15, 16, 10), toon('#fff')); puff.position.y = 9; puff.scale.y = .6;
  const arm = new THREE.Mesh(new Box(.35, 2.2, .35), plain); arm.position.set(1.1, 6.6, 0); arm.rotation.z = -.5;
  const spat = new THREE.Mesh(new Box(.9, 1.2, .08), chrome()); spat.position.set(1.9, 8.1, 0); spat.rotation.z = -.3;
  const ped = new THREE.Mesh(new Box(2.6, 1.4, 2.6), toon('#9a948a')); ped.position.y = .7;
  const plaque = paint(512, 128, (c, w, h) => { c.fillStyle = '#6a5a3a'; c.fillRect(0, 0, w, h); words(c, 'SPUDDY', w / 2, h * .38, 44, GOLD); words(c, 'CLASS OF ’04 · DO NOT CLIMB', w / 2, h * .76, 20, '#e8d8a8', null, 'Rubik, Arial', 700); });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(2, .5), toon('#fff', { map: plaque })); pl.position.set(0, .8, 1.31);
  grp.add(body, hat, puff, arm, spat, ped, pl); grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, 1.3, 4.6, 1.3, { name: 'Spuddy the mascot', points: 1000, release: { mass: 900 }, onRelease() { g.say('SPUDDY HAS FALLEN. There will be an assembly about this.'); } });
}
function marquee(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const sign = paint(1024, 384, (c, w, h) => {
    c.fillStyle = MAROON; c.fillRect(0, 0, w, h * .34); words(c, "FIGHTIN' FRYCOOKS HIGH", w / 2, h * .17, 62, GOLD, '#fff');
    c.fillStyle = '#f8f4e8'; c.fillRect(0, h * .34, w, h * .66); c.fillStyle = '#ddd5c0'; for (let y = h * .34; y < h; y += 42) c.fillRect(0, y, w, 2);
    const lines = ['HOMECOMING CANCELLED', 'DUE TO FOOD TRUCKS', 'NO DONUTS IN THE LOT'];
    lines.forEach((t, i) => words(c, t, w / 2, h * .44 + i * h * .19, 46, '#111', null, 'Rubik, Arial', 800));
  });
  const brick = facade(6, 2, { floors: 1, win: false, base: '#8a4a3a' });
  const board = new THREE.Mesh(new Box(6, 2.3, .3), [toon('#333'), toon('#333'), toon('#333'), toon('#333'), toon('#fff', { map: sign }), toon('#fff', { map: sign })]); board.position.y = 2.9; addOutline(board, .03);
  const base = new THREE.Mesh(new Box(6.4, 1.6, .7), toon('#fff', { map: brick })); base.position.y = .8; addOutline(base, .03);
  grp.add(board, base); grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, 3.2, 2, .4, { name: 'School marquee', points: 250, release: { mass: 700 } });
}
function hvac(g, x, y, z) {
  const t = paint(256, 128, (c, w, h) => { c.fillStyle = '#b8bcbe'; c.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(20 + i * 11, 20, 4, h - 40); } words(c, 'COOL-O-MATIC', w / 2, 12, 12, '#333', null, 'Rubik, Arial', 800); grime(c, w, h, 300, .25); });
  const grp = new THREE.Group(); grp.position.set(x, y + .8, z);
  const box = deformable(new THREE.Mesh(new Box(2.4, 1.6, 1.6, 6, 4, 4), toon('#fff', { map: t, vc: true }))); grp.add(box);
  const fan = new THREE.Mesh(new Cyl(.55, .55, .1, 16), toon('#444')); fan.position.y = .85; fan.name = 'spin'; grp.add(fan);
  const b = new CANNON.Body({ mass: 300, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.2, .8, .8))); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [box], hp: 90, name: 'HVAC unit', points: 80, size: 1.2, keep: [fan], onBreak() { g.fx.sparks(grp.position.clone().add(V(0, 1, 0)), 30); g.fx.emit('steam', grp.position.clone().add(V(0, 1, 0)), { vel: V(0, 3, 0), size: 1, grow: 3, life: 2 }); } });
}
function hoop(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const pole = new THREE.Mesh(new Cyl(.1, .12, 3.4, 10), toon('#2b4a6b')); pole.position.y = 1.7;
  const bb = paint(256, 160, (c, w, h) => { c.fillStyle = '#f8f8f4'; c.fillRect(0, 0, w, h); c.strokeStyle = MAROON; c.lineWidth = 8; c.strokeRect(6, 6, w - 12, h - 12); c.strokeRect(w * .35, h * .45, w * .3, h * .4); });
  const board = new THREE.Mesh(new Box(1.8, 1.1, .06), toon('#fff', { map: bb })); board.position.set(0, 3.6, .3);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.23, .02, 6, 18).rotateX(Math.PI / 2), toon('#ff5a1a')); rim.position.set(0, 3.15, .6); grp.add(pole, board, rim); grp.traverse(m => m.isMesh && (m.castShadow = true));
  return topple(g, grp, .15, 1.7, .15, { name: 'Basketball hoop', points: 90, release: { mass: 90 } });
}
function bikeRack(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, .4, z); grp.rotation.y = yaw; const m = toon('#3a6ab0');
  for (let i = 0; i < 6; i++) { const u = new THREE.Mesh(new THREE.TorusGeometry(.35, .03, 6, 12, Math.PI), m); u.position.set(-1.25 + i * .5, 0, 0); grp.add(u); }
  const rail = new THREE.Mesh(new Box(3, .05, .05), m); rail.position.y = -.38; grp.add(rail);
  for (let i = 0; i < 3; i++) { // forgotten bikes
    const bike = new THREE.Group(); bike.position.set(-1 + i * 1.1, 0, .25); const col = toon(pick(['#c4161c', '#2f6fb0', '#57e08a', '#ffd84a']));
    for (const s of [-.45, .45]) { const w = new THREE.Mesh(new THREE.TorusGeometry(.3, .03, 6, 16).rotateY(Math.PI / 2), toon('#111')); w.position.set(0, -.08, s); bike.add(w); }
    const f = new THREE.Mesh(new Box(.04, .04, .9), col); f.position.y = .15; bike.add(f); grp.add(bike);
  }
  const b = new CANNON.Body({ mass: 40, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.5, .4, .4))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Bike rack', points: 30, size: 1 });
}
function lightTower(g, x, z, face) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp); const steel = toon('#8a8f96');
  const pole = new THREE.Mesh(new Cyl(.35, .6, 24, 10), steel); pole.position.y = 12; pole.castShadow = true; grp.add(pole);
  const bank = new THREE.Group(); bank.position.y = 24; bank.rotation.y = face; grp.add(bank);
  const frame = new THREE.Mesh(new Box(6, 3.2, .4), toon('#3a3d42')); bank.add(frame);
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff4d8').multiplyScalar(4) });
  for (let r = 0; r < 3; r++) for (let k = 0; k < 6; k++) { const l = new THREE.Mesh(new THREE.CircleGeometry(.38, 12), lamp); l.position.set(-2.5 + k, -1 + r, .21); bank.add(l); }
  bank.rotation.x = .3; g.solid(null, [[.6, 12, .6, V(0, 12, 0)]], { pos: grp.position, quat: grp.quaternion });
}
function bleachers(g, x, z, yaw, len, rows, label) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; g.add(grp);
  const rise = .55, run = 1.1, alu = toon('#c8ccd2'), dark = toon('#4a4f56'), H = rows * rise, D = rows * run;
  for (let i = 0; i < rows; i++) {
    const seat = new THREE.Mesh(new Box(len, .08, .5), alu); seat.position.set(0, (i + 1) * rise, -D / 2 + i * run + .5); seat.castShadow = true; grp.add(seat);
    const foot = new THREE.Mesh(new Box(len, .05, .5), dark); foot.position.set(0, i * rise + .3, -D / 2 + i * run + .05); grp.add(foot);
  }
  for (let k = 0; k <= len / 4; k++) { const st = new THREE.Mesh(new Box(.12, H, .12), dark); st.position.set(-len / 2 + k * 4, H / 2, D / 2); grp.add(st); }
  // the back rail and the team banner on it
  const ban = paint(1024, 96, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); words(c, label, w / 2, h / 2, 54, GOLD, '#fff'); });
  const rail = new THREE.Mesh(new Box(len, 1.1, .1), [dark, dark, dark, dark, toon('#fff', { map: ban }), toon('#fff', { map: ban })]); rail.position.set(0, H + .55, D / 2 + .05); grp.add(rail);
  // drive up it: one ramp under all the seats
  const w = grp.localToWorld(V(0, 0, 0)); rampAt(g, w.x, 0, w.z, yaw, D, len, H, dark, { sides: dark });
  g.solid(null, [[len / 2, .55, .1, V(0, H + .55, D / 2 + .05)]], { pos: grp.position, quat: grp.quaternion });
  return { H, D };
}
function portable(g, x, z, yaw, n) {
  const face = facade(12, 3.2, { floors: 1, base: '#c9c2a8', block: true, lit: .5, trim: '#7a6a4a', door: 6, sign: `PORTABLE ${n}`, signCol: '#5a4a2a' });
  const m = block(g, 12, 3.2, 7, [toon('#c9c2a8'), toon('#c9c2a8'), toon('#8a8478'), toon('#555'), toon('#fff', { map: face }), toon('#fff', { map: face })], x, .5, z, yaw);
  dressBlock(m, { w: 12, h: 3.2, d: 7, wall: '#c9c2a8', trim: '#7a6a4a', plinth: false, parapet: false, units: false });
  for (const q of [-1, 1]) serviceWall(g, { x: x + Math.cos(yaw) * 6 * q, y: .5, z: z - Math.sin(yaw) * 6 * q, ry: yaw + q * Math.PI / 2, len: 7, h: 3.2, every: 2.6, kinds: ['louver', 'meter', 'fan'] });
  const skirt = new THREE.Mesh(new Box(12, .5, 7), toon('#6a6458')); skirt.position.set(x, .25, z); skirt.rotation.y = yaw; g.add(skirt);
  return m;
}

export const school = {
  id: 'school', puddles: { n: 16, rects: [[12, 26, 104, 80], [10, -82, 106, -70], [40, -40, 60, -4]] }, name: "Fightin' Frycooks High", place: 'High school', surface: 'asphalt',
  blurb: "Friday night lights, no game. Drive the running track, launch off the bleachers, drive up the grass banks onto the roof, jump off the gym, and knock Spuddy the mascot off his pedestal. When the field sprinklers kick on, the turf turns into a slip-n-slide.",
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#101a34'); S.fog = new THREE.Fog('#1a2444', 80, 280);
    sky(g, { top: '#030718', top2: '#08112c', mid: '#18264e', bot: '#3a3458', ground: '#1a2444', dir: V(-.45, .55, .7), body: 'moon', bodySize: 30, stars: 1800,
      clouds: { n: 18, lit: '#5a6a9a', shade: '#1c2444', rim: 'rgba(210,225,255,.7)', el: [.05, .4], opacity: .9 }, birds: 'bats' });
    g.add(new THREE.HemisphereLight('#9fb4ff', '#2a3a20', 1.05));
    keyLight(g, '#fff2dc', 2.1, V(-.35, 1, .45));
    const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff8e0').multiplyScalar(1.6), fog: false })); moon.position.set(140, 150, -250); moon.lookAt(0, 0, 0); g.add(moon);

    // ground: mown grass everywhere, asphalt for the lot, the bus loop and the kitchen yard
    const lawn = groundPlane(g, 420, paint(512, 512, (c, w, h) => { c.fillStyle = '#41662c'; c.fillRect(0, 0, w, h); // a school lawn: mown one way, clover and bare spots, never one flat green
      for (let i = 0; i < 40; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(30, 120), col = pick(['104,128,52', '36,66,26', '132,130,70', '64,104,44']); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const gr = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); gr.addColorStop(0, `rgba(${col},.4)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
      for (let i = 0; i < 16000; i++) { c.fillStyle = pick(['rgba(94,134,60,.55)', 'rgba(40,68,28,.55)', 'rgba(122,146,72,.45)', 'rgba(56,90,38,.6)']); c.fillRect(rnd(0, w), rnd(0, h), 1.4, rnd(2, 6)); } }), 42);
    g.siteWear = { dark: '#20240f', light: '#8c8a5c', patches: 130, tracks: 26, stains: 26, cracks: 40, strength: 1.15 }; // Medium and High only (sitemap.js)
    const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#2f2f35'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#3a3a40', '#26262b', '#44444a'], 2); for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(15,15,18,.7)'; c.lineWidth = 1.5; c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rnd(-20, 20); y += rnd(-20, 20); c.lineTo(x, y); } c.stroke(); } });
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; 
    // flat sheets of one paving: the tiling is laid into the geometry, so they share a material and are drawn in one go
    const sheets = (mat, list, tile, y) => { for (const [w, d, x, z] of list) { const q = new THREE.PlaneGeometry(w, d), u = q.attributes.uv; for (let k = 0; k < u.count; k++) u.setXY(k, u.getX(k) * w / tile, u.getY(k) * d / tile); const m = new THREE.Mesh(q, mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; g.add(m); } };
    asph.repeat.set(1, 1); const blacktop = toon('#fff', { map: asph });
    sheets(blacktop, [[69, 58, 71.5, 53], [26.5, 50, 23.75, 57]], 8, .012); // the student lot; the lawn's bank takes its corner
    { // stalls and lettering on the student lot (x 10..106, z 24..82): thin white paint, nothing shouting
      const G = groundPaint(g), W = '#e8e4d8';
      for (const row of [36, 54, 72]) { const n = row === 72 ? 18 : 30; for (let k = 0; k <= n; k++) { const x = 14 + k * 2.9; if (row === 36 && x < 37) continue; G.line(x, row - 6, x, row - .5, .12, W, .6); G.line(x, row + .5, x, row + 6, .12, W, .6); } G.line(row === 36 ? 37.2 : 14, row, 14 + n * 2.9, row, .12, W, .6); }
      G.words('STUDENT PARKING', 58, 45, 1.8, 0, W, .5).words('FACULTY ONLY', 90, 27, 1.4, 0, W, .5).done();
    }
    sheets(blacktop, [[12, 60, 4, 20], [54, 10, -32, 36], [20, 21, 94, 11]], 8, .011);

    // the bus loop: in off Maple Street, past the front doors, back out to Maple Street. The gates are shut, so a truck stops at the fence;
    // the street itself is horizons.js's. A curved strip of blacktop with a pale kerb line under it.
    const strip = (pts, w, m, y) => { const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => V(x, 0, z)), false, 'catmullrom', .5), L = c.getLength(), n = Math.ceil(L / 1.6), pos = [], uv = [], idx = [];
      for (let i = 0; i <= n; i++) { const p = c.getPointAt(i / n), t = c.getTangentAt(i / n); for (const q of [-1, 1]) { pos.push(p.x - t.z * q * w / 2, 0, p.z + t.x * q * w / 2); uv.push(q * w / 16 + .5, i / n * L / 8); } if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const q = new THREE.Mesh(geo, m); q.position.y = y; q.receiveShadow = true; g.add(q); };
    { const road = blacktop, kerb = toon('#8c877c');
      for (const [w, m, y] of [[14.8, kerb, .007], [14, road, .012]]) strip(BUS, w, m, y);
      for (const [w, m, y] of [[10.8, kerb, .007], [10, road, .013]]) strip([[58, 80], [58, 90], [59, 104]], w, m, y); }

    g.bounds = { x: 108, z: 84 };
    g.spawns = [{ pos: V(-50, 0, 10), yaw: Math.PI / 2 }, { pos: V(58, 0, 45), yaw: -Math.PI / 2 }, { pos: V(-50, 0, -30), yaw: -Math.PI / 2 }, { pos: V(20, 0, -77), yaw: Math.PI / 2 },
      { pos: V(-60, 0, 55), yaw: Math.PI / 2 }, { pos: V(84, 0, 63), yaw: Math.PI }, { pos: V(50, 0, -20), yaw: -Math.PI / 2 }, { pos: V(4, 0, 10), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-50, 0, -10) }, { kind: 'oil', pos: V(60, L2, -54) }, { kind: 'oil', pos: V(84, 0, 27) }, { kind: 'oil', pos: V(-40, 0, 60) },
      { kind: 'ammo', pos: V(-88, 0, -10) }, { kind: 'ammo', pos: V(25, L1, 1) }, { kind: 'java', pos: V(80, L3, -20) }, { kind: 'ammo', pos: V(49, 0, -25) }, { kind: 'ammo', pos: V(30, 0, 63) }, { kind: 'ammo', pos: V(50, 0, -76) }];

    // ===== STADIUM =====
    const stad = new THREE.Mesh(new THREE.PlaneGeometry(ST.x1 - ST.x0, ST.z1 - ST.z0), toon('#fff', { map: stadiumTex() }));
    stad.rotation.x = -Math.PI / 2; stad.position.set((ST.x0 + ST.x1) / 2, .015, (ST.z0 + ST.z1) / 2); stad.receiveShadow = true; g.add(stad);
    bleachers(g, -50, 21, 0, 44, 10, "HOME OF THE FIGHTIN' FRYCOOKS");
    bleachers(g, -50, -39.5, Math.PI, 30, 6, 'VISITORS · PLEASE BEHAVE');
    // press box on stilts behind the home stands
    const pbT = facade(16, 3, { floors: 1, base: '#7a1d2e', block: true, lit: .9, trim: '#f2b632', sign: 'PRESS', signCol: '#f2b632' });
    const pb = block(g, 16, 3, 4, [toon(MAROON), toon(MAROON), toon('#555'), toon('#333'), toon('#fff', { map: pbT }), toon('#fff', { map: pbT })], -50, 6.2, 28.5);
    for (const px of [-57, -43]) block(g, .4, 6.2, .4, toon('#4a4f56'), px, 0, 29.5, 0, { outline: 0 });
    for (const [x, z, f] of [[-92, 19, Math.PI * .85], [-8, 19, -Math.PI * .85], [-92, -42, Math.PI * .15], [-24, -43, -Math.PI * .1]]) lightTower(g, x, z, f + Math.PI);
    const posts = [{ br: goalpost(g, -78, -10), x: -78, z: -10, from: 1 }, { br: goalpost(g, -22, -10), x: -22, z: -10, from: -1 }];
    // scoreboard at the west end
    let home = 21; const board = (c, w, h) => {
      c.fillStyle = '#121418'; c.fillRect(0, 0, w, h); c.fillStyle = MAROON; c.fillRect(0, 0, w, 110); words(c, 'FRYCOOKS FIELD', w / 2, 58, 64, GOLD, '#fff');
      const dig = (t, x, y, s, col) => { c.font = `700 ${s}px "Courier Prime", monospace`; c.textAlign = 'center'; c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 18; c.fillText(t, x, y); c.shadowBlur = 0; };
      words(c, 'HOME', w * .22, 160, 40, '#fff'); words(c, 'GUEST', w * .78, 160, 40, '#fff'); dig(String(home), w * .22, 290, 130, '#ff3a2a'); dig('00', w * .78, 290, 130, '#ff3a2a');
      words(c, 'QTR', w * .5, 160, 30, '#fff'); dig('4', w * .5, 250, 90, '#ffd84a'); dig('0:00', w * .5, 360, 70, '#ffd84a');
      c.fillStyle = '#e8e0cc'; c.fillRect(0, h - 170, w, 170); words(c, 'FRY-COLA', w * .3, h - 85, 70, '#c4161c'); words(c, 'Mudlick Feed & Tire', w * .72, h - 85, 40, '#2a4a2a', null, 'Rubik, Arial', 800);
    };
    const sb = paint(1024, 640, board);
    const sbm = block(g, .6, 7, 12, [toon('#fff', { map: sb }), toon('#fff', { map: sb }), toon('#222'), toon('#222'), toon('#222'), toon('#222')], -107, 4, -10);
    for (const pz of [-14, -6]) block(g, .4, 4, .4, toon('#4a4f56'), -107, 0, pz, 0, { outline: 0 });
    const repaint = () => { const x = sb.image.getContext('2d'), k = sb.image.width / 1024; x.save(); x.setTransform(k, 0, 0, k, 0, 0); board(x, 1024, 640); x.restore(); sb.needsUpdate = true; sb.userData.scored = home !== 21; };
    if (sb.userData.scored) repaint(); // textures are kept between matches: wipe last game's score
    // a kicker ramp before each set of posts; a truck through the uprights is worth three, and the board counts it
    fieldGoals(g, posts, toon('#8a6238'), toon(MAROON), n => { home = (home + n) % 100; repaint(); });
    // the field: dummies, a sled, coolers on the sideline, benches, hurdles on the track, a ball cart
    for (let i = 0; i < 6; i++) dummy(g, -60 + (i % 3) * 3, -14 + Math.floor(i / 3) * 4);
    const sled = new THREE.Group(); sled.position.set(-44, .5, -4); { const base = new THREE.Mesh(new Box(5, .2, 1.4), toon('#333')); sled.add(base); for (let k = 0; k < 4; k++) { const pad = new THREE.Mesh(new Box(.9, 1.4, .5), toon(k % 2 ? MAROON : GOLD)); pad.position.set(-1.8 + k * 1.2, .8, .6); addOutline(pad, .015); sled.add(pad); } sled.traverse(m => m.isMesh && (m.castShadow = true)); }
    { const b = new CANNON.Body({ mass: 380, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(2.5, .8, .7)), new CANNON.Vec3(0, .6, 0)); b.position.copy(sled.position); b.allowSleep = true; g.dynamic(sled, b); new Breakable(g, { obj: sled, body: b, hp: 1e9, name: 'Blocking sled', points: 40, size: 1.5 }); }
    for (const [x, z] of [[-56, 5.6], [-44, 5.6], [-50, -25.6]]) cooler(g, x, z);
    for (let k = 0; k < 4; k++) { P.bench(g, -62 + k * 5, 5.8, Math.PI); P.bench(g, -58 + k * 5, -25.8, 0); }
    for (let k = 0; k < 7; k++) for (const lane of [0, 2]) hurdle(g, -70 + k * 7, 8.2 + lane * 1.15);
    for (let k = 0; k < 6; k++) hurdle(g, -66 + k * 8, -29.5);
    for (let i = 0; i < 6; i++) P.cone(g, -77 + i * .6, 4.4);
    P.trashCan(g, -74, 14); P.trashCan(g, -26, 14); P.trashCan(g, -40, -34); P.vendingMachine(g, -84, 14, Math.PI); P.vendingMachine(g, -16, 14, Math.PI);
    // concession stand ("the Fry Shack") under the home stands' east end
    const shackT = paint(512, 256, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); c.fillStyle = '#2a1a12'; c.fillRect(w * .1, h * .35, w * .8, h * .45); c.fillStyle = '#ffe7a8'; c.fillRect(w * .12, h * .38, w * .76, h * .4); words(c, 'THE FRY SHACK', w / 2, h * .17, 44, GOLD, '#fff');
      c.font = '700 18px "Courier Prime", monospace'; c.fillStyle = '#3a1a10'; c.textAlign = 'left'; ['NACHOS ....... 3', 'HOT DOG ...... 2', 'FRIES (DUH) .. 2', 'FRY-ADE ...... 1'].forEach((t, i) => c.fillText(t, w * .18, h * .48 + i * 22)); });
    dressBlock(block(g, 8, 3.2, 4, [toon(MAROON), toon(MAROON), toon('#555'), toon('#555'), toon(MAROON), toon('#fff', { map: shackT })], -18, 0, 21), { w: 8, h: 3.2, d: 4, wall: MAROON, trim: '#e8e0cc', units: false });
    for (let i = 0; i < 3; i++) P.propaneTank(g, -13.6, 20 + i * .8);

    // ===== SCHOOL =====
    // One building round a courtyard (x 36..62, z -44..-6): classrooms along the bus loop, a long low west wing with a drive-through under
    // it, the cafeteria on the north side, the gym on the east. Two wide ways out (Pat: "too easy to get stuck in"): 12 m onto the lawn
    // between cafeteria and gym, 14 m through the west wing. Keep the middle of it empty.
    const brick = '#8f4a36', trimC = '#e8dcc0', tan = '#c9b48a';
    const roofT = paint(256, 256, (c, w, h) => { c.fillStyle = '#5d5a58'; c.fillRect(0, 0, w, h); speckle(c, w, h, 4000, ['#6a6764', '#4e4b49', '#777'], 2); for (let i = 0; i < w; i += 64) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(i, 0, 2, h); } });
    roofT.wrapS = roofT.wrapT = THREE.RepeatWrapping; roofT.repeat.set(4, 4);
    const roofM = toon('#fff', { map: roofT }), roofC = '#5d5a58', conc = surf('concrete', .25, .25), wallM = toon(brick);
    // walks: concrete where feet go, round the courtyard, out to the lawn and through the breezeway
    { const pave = paint(256, 256, (c, w, h) => { c.fillStyle = '#8c877c'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#9a958a', '#7c776c', '#88847a'], 2); c.fillStyle = 'rgba(40,36,30,.4)'; c.fillRect(0, 0, w, 3); c.fillRect(0, 0, 3, h); }); pave.wrapS = pave.wrapT = THREE.RepeatWrapping;
      sheets(toon('#fff', { map: pave }), [[26, 38, 49, -25], [12, 30, 56, 9], [26, 14, 23, -20], [14, 4, 43, 12], [82, 4, 55, -66]], 3, .013); }
    // the classroom wing: two storeys, seven bays onto the bus loop
    const rooms = [['ROOM 101', 'MR. PATEL · CHEMISTRY', 'classroom'], ['ROOM 102', 'MS. OKAFOR · HISTORY', 'classroom'], ['MAIN OFFICE', 'ALL VISITORS SIGN IN', 'office'], ['ROOM 103', 'COACH BURKE · HEALTH', 'classroom'], ['ROOM 104', 'MRS. LINDQVIST · ENGLISH', 'classroom'], ['LIBRARY', 'SHHH · LATE FEES APPLY', 'records']];
    building(g, { x: 55, z: -54, yaw: Math.PI, w: 82, d: 20, floors: 1, gh: 5.2, fh: 3.8, wall: 'brick', color: brick, trim: trimC, roof: roofC, parapet: false, rooftop: false, backWindows: true, backGround: true, winSpacing: 4, lit: .4, shops: rooms.map(([name, sub, theme]) => ({ name, sub, theme, col: GOLD, band: MAROON, awning: false })) });
    { const st = paint(1024, 128, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); words(c, "FIGHTIN' FRYCOOKS HIGH SCHOOL", w / 2, h / 2, 54, GOLD, '#fff'); });
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.2), toon('#fff', { map: st })); sp.position.set(55, 7.1, -64.3); sp.rotation.y = Math.PI; g.add(sp); }
    // the west wing: low, with the breezeway through it (z -27..-13, 5 m of headroom) from the stadium side to the courtyard
    const plain = (x, z, w, d, h = L1) => building(g, { x, z, w, d, floors: 0, gh: h, wall: 'brick', color: brick, trim: trimC, roof: roofC, parapet: false, rooftop: false, cornice: false, service: false });
    plain(25, -35.5, 22, 17); plain(25, -1.5, 22, 23);
    { const s = block(g, 22, .55, 14, [wallM, wallM, roofM, toon('#6a665e'), wallM, wallM], 25, L1 - .55, -20, 0, { outline: 0 }); s.material[0] = s.material[1] = toon(trimC);
      const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff0cc').multiplyScalar(1.6) }); for (const lx of [18, 25, 32]) { const l = new THREE.Mesh(new Box(2.4, .08, .3), lampM); l.position.set(lx, L1 - .6, -20); g.add(l); }
      for (const x of [13.9, 36.1]) { const t = paint(512, 64, (c, w, h) => { c.fillStyle = trimC; c.fillRect(0, 0, w, h); words(c, x < 20 ? 'COURTYARD' : 'STADIUM', w / 2, h / 2, 38, MAROON); }), m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .55), toon('#fff', { map: t })); m.position.set(x, L1 - .275, -20); m.rotation.y = x < 20 ? -Math.PI / 2 : Math.PI / 2; g.add(m); } }
    // the cafeteria: glass onto the lawn
    building(g, { x: 43, z: 2, w: 14, d: 16, floors: 0, gh: L1, wall: 'brick', color: brick, trim: trimC, roof: roofC, parapet: false, rooftop: false, cornice: false, shops: [{ name: 'CAFETERIA', sub: 'TODAY: MYSTERY TACOS · TATER TOTS', col: GOLD, theme: 'diner', band: MAROON, awning: false }, { name: 'LUNCH LINE', sub: 'NO CUTTING · NO RAMMING', col: '#d8d2c4', theme: 'arcadeFood', band: MAROON, awning: false }] });
    // classroom windows along the wings' plain walls: [x, z, facing, length]
    for (const [x, z, ry, len] of [[13.98, -35.5, -Math.PI / 2, 15], [36.02, -35.5, Math.PI / 2, 15], [36.02, -9.5, Math.PI / 2, 5], [13.98, -8, -Math.PI / 2, 9]]) { const q = new THREE.Group(); q.position.set(x, 0, z); q.rotation.y = ry; g.add(q); windowRow(q, len, 2.5, { trim: trimC, every: 3.4 }); }
    serviceWall(g, { x: 14, z: 4, ry: -Math.PI / 2, len: 11, h: 4.6, every: 3.4 });
    // the gym: tan block with the mural on its north face, one long flat roof
    const gymN = paint(1024, 384, (c, w, h) => {
      c.fillStyle = tan; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(0, y, w, 1); }
      c.fillStyle = MAROON; c.fillRect(0, h * .2, w, h * .42); words(c, "HOME OF THE FIGHTIN' FRYCOOKS", w / 2, h * .33, 46, GOLD, '#fff');
      words(c, 'STATE SEMI-FINALISTS 2009 · 2011 · ALMOST 2016', w / 2, h * .52, 22, '#fff', null, 'Rubik, Arial', 800);
      c.fillStyle = '#2a2420'; c.fillRect(w * .44, h * .7, w * .12, h * .3); words(c, 'GYM', w / 2, h * .66, 26, MAROON); grime(c, w, h, 900, .12);
    });
    const gymE = facade(26, 11, { floors: 1, base: tan, block: true, win: false }), gymM = toon('#fff', { map: gymE });
    const gymB = block(g, 34, L3, 26, [gymM, gymM, roofM, toon('#333'), toon('#fff', { map: gymN }), gymM], 79, 0, -21);
    dressBlock(gymB, { w: 34, h: L3, d: 26, wall: tan, trim: trimC, parapet: false, units: false, faces: ['+x', '-x'], pil: [.2, .4, .6, .8] });
    serviceWall(g, { x: 62, z: -21, ry: -Math.PI / 2, len: 24, h: 10, every: 4 });
    block(g, 34, L2, 10, [gymM, gymM, roofM, toon('#333'), gymM, gymM], 79, 0, -39, 0, { outline: 0 }); // the locker rooms, between the gym and the classrooms
    // sloped metal roofs the full width of the wing join one level to the next: that's the way across, and they look like roofs
    const seam = paint(256, 256, (c, w, h) => { c.fillStyle = '#69717a'; c.fillRect(0, 0, w, h); for (let k = 0; k < 4; k++) { c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(k * 64, 0, 3, h); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(k * 64 + 3, 0, 4, h); } speckle(c, w, h, 1600, ['rgba(255,255,255,.05)', 'rgba(60,40,20,.12)'], 3); });
    seam.wrapS = seam.wrapT = THREE.RepeatWrapping; const metal = (w, l) => { const t = seam.clone(); t.repeat.set(w / 3, l / 3); t.needsUpdate = true; return toon('#fff', { map: t }); };
    rampAt(g, 25, L1, -37, Math.PI, 14, 22, L2 - L1, metal(22, 14), { sides: wallM });
    rampAt(g, 79, L2, -39, 0, 10, 34, L3 - L2, metal(34, 10), { sides: toon(tan) });
    // and up from the ground, two grass banks: the lawn runs up to the low roof on the lot side, and up to the classrooms' west end
    bank(g, 22, 10.5, Math.PI, { w: 12, d: 1, h: L1, front: 21, back: 1, ends: 11, soil: lawn, slip: true });
    bank(g, 14.5, -54, Math.PI / 2, { w: 11, d: 1, h: L2, front: 30, back: 1, ends: 16, soil: lawn, slip: true });
    // roof edges: a low strip of coping, only for looks. Nothing up here stops a truck: drive off wherever you like.
    { const cop = toon('#cfc6b0'); for (const [x0, z0, x1, z1, y] of [[14, -64, 96, -64, L2], [96, -64, 96, -44, L2], [14, -64, 14, -62.5, L2], [14, -45.5, 14, -44, L2], [36, -44, 62, -44, L2], [14, -30, 14, 10, L1], [36, -30, 36, -6, L1], [36, -6, 50, -6, L1], [50, -6, 50, 10, L1], [31, 10, 50, 10, L1], [14, 10, 15, 10, L1], [62, -34, 62, -8, L3], [96, -34, 96, -8, L3], [62, -8, 96, -8, L3]]) {
        const w = Math.abs(x1 - x0), d = Math.abs(z1 - z0), m = new THREE.Mesh(new Box(w + .5, .28, d + .5), cop); m.position.set((x0 + x1) / 2, y - .02, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); } }
    levelOut(g, [{ x0: 2, x1: 108, z0: -84, z1: 50, y: 2 }]); ledges(g); // off any edge you land on your wheels, and nobody stays hung on one
    { // the seniors' plywood: one off the gym into the lot, one off the classrooms over the courtyard. Chalk, not road paint.
      const ply = paint(256, 256, (c, w, h) => { c.fillStyle = '#a98a5e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = pick(['rgba(120,90,50,.2)', 'rgba(210,180,130,.18)', 'rgba(80,60,40,.14)']); c.fillRect(rnd(0, w), rnd(0, h), 2, rnd(10, 70)); } c.fillStyle = 'rgba(40,28,16,.6)'; c.fillRect(w / 2 - 1, 0, 2, h);
        for (const q of [.28, .72]) { const gr = c.createLinearGradient((q - .1) * w, 0, (q + .1) * w, 0); gr.addColorStop(0, 'rgba(20,16,12,0)'); gr.addColorStop(.5, 'rgba(20,16,12,.35)'); gr.addColorStop(1, 'rgba(20,16,12,0)'); c.fillStyle = gr; c.fillRect((q - .1) * w, 0, .2 * w, h); }
        c.strokeStyle = 'rgba(240,236,224,.3)'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2, h * .3); c.lineTo(w / 2, h * .72); c.moveTo(w * .4, h * .6); c.lineTo(w / 2, h * .73); c.lineTo(w * .6, h * .6); c.stroke(); });
      const pm = toon('#fff', { map: ply }), side = surf('boards');
      rampAt(g, JUMP.x, L3, JUMP.z - 3.5, 0, 7, 8, 1, pm, { sides: side }); rampAt(g, 49, L2, -46.5, 0, 5, 6.5, 1, pm, { sides: side });
      for (const [x, y, z, w] of [[JUMP.x, L3, JUMP.z, 8], [49, L2, -44, 6.5]]) { const b = new THREE.Mesh(new Box(w, .98, .1), side); b.position.set(x, y + .48, z); g.add(b); } }
    // how rivals get between floors: 0 ground, 1 low wings, 2 classrooms, 3 gym. Two ways to the same place: they take the nearer one.
    // Each way up starts with a point off to either side, for whoever comes from behind the bank, and the last point on the flat is
    // well back from the foot; on a slope no step climbs more than 2.4 m, or a rival thinks it fell off and starts again.
    g.floorOf = p => p.y > 10.4 && p.x > 61 && p.x < 97 && p.z > -37 && p.z < -7 ? 3 : p.y > 7.4 && p.x > 12 && p.x < 97 && p.z < -33 && p.z > -65 ? 2 : p.y > 4.6 && p.x > 13 && p.x < 51 && p.z > -42 && p.z < 11 ? 1 : 0;
    const west = [V(49, 0, -20), V(4, 0, -20), V(24, 0, -78), V(4, 0, -78), V(-26, 0, -77), V(-24, 0, -30), V(-31, 0, -54), V(-14, .6, -54), V(-8, 2.4, -54), V(-1, 4.5, -54), V(6, 6.6, -54), V(14, 9, -54), V(26, 9, -54)], north = [V(50, 0, -25), V(60, 0, -69), V(102, 0, -70), V(102, 0, -2), V(56, 0, -3), V(56, 0, 15), V(44, 0, 27), V(32, 0, 40), V(1, 0, 42), V(22, 0, 47), V(22, .3, 30), V(22, 2.1, 23.2), V(22, 4.1, 15.8), V(22, L1, 9), V(24, L1, 0)];
    const up2 = [V(25, L1, -16), V(25, L1, -29), V(25, 7.3, -37), V(25, 9, -45), V(27, 9, -54)], up3 = [V(79, 9, -55), V(79, 9, -45), V(79, L3, -33), V(79, L3, -24)];
    const down1 = [V(43, L1, 1), V(57, 0, 1), V(57, 0, 18)], down2 = [V(56, 9, -54), V(56, 9, -45), V(56, 0, -26)], down3 = [V(JUMP.x, L3, -24), V(JUMP.x, 0, 20)], back3 = [V(79, L3, -30), V(79, 9, -50)];
    g.routes = { '0>1': north, '0>2': [west, [...north, ...up2]], '0>3': [[...west, ...up3], [...north, ...up2, ...up3]], '1>2': up2, '1>3': [...up2, ...up3], '2>3': up3, '2>0': down2, '2>1': [V(25, 9, -54), V(25, 9, -46), V(25, L1, -28)], '1>0': down1, '3>0': down3, '3>1': down3, '3>2': back3 };
    // things on the roofs, kept to the edges and corners so there's always a clear run
    for (const [x, y, z] of [[34, L1, -14.5], [16, L1, 8.4], [66, L2, -62.3], [93.5, L2, -62], [94, L3, -21], [93, L3, -10.5]]) hvac(g, x, y, z);
    for (let k = 0; k < 4; k++) skylight(g, 31 + k * 7, -60.5);
    for (const x of [74, 85]) { const sp = new THREE.Mesh(new Box(9, .1, 2.2), new THREE.MeshStandardMaterial({ color: '#1c2a4a', metalness: .6, roughness: .25 })); sp.position.set(x, L2 + .7, -62.3); sp.rotation.x = -.35; sp.castShadow = true; g.add(sp); g.solid(null, [[4.5, .7, 1.1]], { pos: V(x, L2 + .7, -62.3), quat: new THREE.Quaternion() }); } // solid to 1.4 m: at the panel's own height a truck rode up and hung on it
    { const car = P.junkCar(g, 92, -48, .4, '#c4161c', { type: 'sedan' }); car.body.position.y += L2; car.name = "The principal's car"; car.points = 600;
      const ban = paint(512, 96, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); words(c, 'SENIOR PRANK ’25', w / 2, h / 2, 46, MAROON); }); const bm = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), toon('#fff', { map: ban, side: THREE.DoubleSide })); bm.position.set(88, 8.2, -64.4); bm.rotation.y = Math.PI; g.add(bm); }
    for (let i = 0; i < 4; i++) P.crate(g, 38 + i * 1.3, -4, { kind: 'sauce', size: 1 }); // stashed on the cafeteria roof
    for (const c of g.breakables.slice(-4)) { c.body.position.y += L1; }
    // the courtyard: lunch tables, one tree in the corner, a machine by the door; the middle is where the plywood ramp lands you
    for (const [x, z, y] of [[44.6, -8, -.1], [48, -8.1, .15]]) picnicTable(g, x, z, y);
    // brick planters cut the courtyard's three corners off at 45 degrees: a truck that runs into one slides along it and out again
    { const top = toon('#4a3a28'), bw = toon('#fff', { map: facade(6, 1.3, { floors: 1, win: false, base: brick }) });
      for (const [x, z, sx, sz, r, tree] of [[36.05, -43.95, 1, 1, 5.5, 1], [61.95, -43.95, -1, 1, 5.5, 0], [36.05, -6.05, 1, -1, 5, 0]]) { const H = 1.3, a = V(x + sx * r, 0, z), b = V(x, 0, z + sz * r), c = V(x, 0, z), [p, q] = sx * sz > 0 ? [b, a] : [a, b]; // p, q: seen from the yard, left to right
        const pos = [], uv = []; pos.push(p.x, 0, p.z, q.x, 0, q.z, q.x, H, q.z, p.x, 0, p.z, q.x, H, q.z, p.x, H, p.z); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
        const face = new THREE.BufferGeometry(); face.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); face.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); face.computeVertexNormals(); const f = new THREE.Mesh(face, bw); f.receiveShadow = true; g.add(f);
        const soil = new THREE.BufferGeometry(); soil.setAttribute('position', new THREE.Float32BufferAttribute([p.x, H - .06, p.z, q.x, H - .06, q.z, c.x, H - .06, c.z], 3)); soil.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2)); soil.computeVertexNormals(); g.add(new THREE.Mesh(soil, top));
        const cap = new THREE.Mesh(new Box(r * Math.SQRT2, .12, .3), toon(trimC)); cap.position.set((p.x + q.x) / 2 - sx * .08, H, (p.z + q.z) / 2 - sz * .08); cap.rotation.y = Math.atan2(-(q.z - p.z), q.x - p.x); g.add(cap);
        const w = r / Math.SQRT2 / 2, body = g.solid(null, [[r * Math.SQRT2 / 2, 1, w / 2]], { pos: V(x + sx * (r / 2 - w * .3535), 1, z + sz * (r / 2 - w * .3535)), quat: cap.quaternion.clone() }); (body.userData ||= {}).slick = true;
        if (tree) { const tr = new THREE.Mesh(crownGeo(1.7, '#3a6a2c', 38), toon('#fff', { vc: true })); tr.position.set(x + sx * 1.6, 3.7, z + sz * 1.6); tr.castShadow = true; addOutline(tr, .03); g.add(tr); const tk = new THREE.Mesh(new Cyl(.15, .2, 2.2), toon('#5a3a22')); tk.position.set(x + sx * 1.6, 2.2, z + sz * 1.6); g.add(tk); }
        for (const [u, v, k] of [[2.6, .9, .7], [.9, 2.6, .75], [1.7, 1.5, .8]]) if (!tree || k !== .8) { const m = new THREE.Mesh(crownGeo(k, '#4a7030', u * 7 + r), toon('#fff', { vc: true })); m.position.set(x + sx * u, H + k * .5, z + sz * v); m.scale.y = .8; m.castShadow = true; g.add(m); } } }
    P.vendingMachine(g, 47, -42.9, 0); P.trashCan(g, 49, -42.8); P.trashCan(g, 54.6, -42.8);
    // the front lawn: Spuddy, the flag, bikes by the gym doors
    mascot(g, 45, 18, Math.PI * .06); flagpole(g, 40.6, 15); bikeRack(g, 65, -6.6, 0); P.trashCan(g, 48.6, 12);
    // kitchen deliveries down the west wall: dumpsters, used fry oil, propane cage, pallets
    dumpster(g, 11.6, -10.6, Math.PI / 2); dumpster(g, 11.6, -6.6, Math.PI / 2 + .08, 'FRYCOOK RECYCLING');
    for (let i = 0; i < 6; i++) P.oilDrum(g, 11 + (i % 2) * .95, -4 + Math.floor(i / 2) * .95, { kind: 'oil' });
    for (let i = 0; i < 4; i++) P.propaneTank(g, 12.6, -1 + i * .8);
    for (let i = 0; i < 3; i++) P.pallet(g, rnd(7, 10), rnd(-11, 0));
    for (let i = 0; i < 5; i++) P.crate(g, rnd(6, 10), rnd(-12, 1), { size: pick([.9, 1.1]) });
    P.hydrant(g, 9.4, -31);
    hangout(g, 96, -30, -13); // behind the gym
    // bus loop in front (south)
    for (const [x, z, y, n] of [[45, -80.9, 0, 12], [56.2, -80.6, .03, 7], [67.6, -80.9, 0, 31]]) schoolBus(g, x, z, -Math.PI / 2 + y, n); // nose to tail along the outer kerb, so the lane past the doors stays wide open
    marquee(g, 30, -70, Math.PI); P.hydrant(g, 105, -76);
    for (let k = 0; k < 5; k++) P.lampPost(g, 40 + k * 14, -68.6, Math.PI);

    // ===== STUDENT LOT (north-east) =====
    const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#d06a2a', '#9aa0a8'];
    for (const row of [36, 54, 72]) for (let k = 0; k < (row === 72 ? 18 : 30); k++) { const x = 15.45 + k * 2.9; // the landing strip below the gym and the run-up to the bank stay clear
      if (Math.random() < .26 && !(row === 36 && (Math.abs(x - JUMP.x) < 6 || x < 38))) P.junkCar(g, x, row + (Math.random() < .5 ? -3 : 3.2), (Math.random() < .5 ? 0 : Math.PI) + rnd(-.06, .06), pick(cols)); }
    for (const [x, z] of [[40, 26], [92, 27], [36, 45], [60, 45], [92, 45], [20, 63], [44, 63], [68, 63], [92, 63]]) P.lampPost(g, x, z, x % 8 ? 0 : Math.PI, 7.5);
    for (const row of [45, 63]) block(g, 6, .25, .6, toon('#a89a68'), 56, 0, row, 0, { outline: .015 }); // speed bumps, the paint long gone
    portable(g, 92, 76, Math.PI, 7); portable(g, 76, 76, Math.PI, 8);
    hoop(g, 103, 5, -Math.PI / 2); hoop(g, 85.5, 5, Math.PI / 2); // a half-hearted court beside the gym
    dumpster(g, 104, 40, Math.PI / 2, 'FRYCOOK HIGH');
    P.hydrant(g, 9, 28); P.hydrant(g, 9, 60);
    for (let i = 0; i < 6; i++) P.trashCan(g, rnd(26, 100), pick([45, 63]) + 1.4);

    // ===== AUTO SHOP & DRIVER'S ED (north-west) =====
    building(g, { x: -60, z: 68, yaw: Math.PI, w: 30, d: 12, floors: 0, gh: 6, wall: 'block', color: '#9aa0a6', trim: MAROON, roof: '#5a5f66', shops: [1, 2, 3].map(k => ({ name: `BAY ${k}`, sub: k === 2 ? 'AUTO SHOP · MR. DELGADO' : pick(['OIL CHANGES $9 (STUDENT LABOR)', 'NO HORSEPLAY', 'DRIVERS ED: CONES AT OWN RISK']), col: GOLD, theme: 'garage', band: MAROON, awning: false })), antenna: false });
    for (const [x, z, y, c] of [[-70, 56, .2, '#3a3a3a'], [-56, 55, -.1, '#6a8a4a'], [-46, 57, 1.4, '#c9b05a']]) P.junkCar(g, x, z, y, c);
    for (const [x, z, n] of [[-80, 60, 4], [-79, 61.2, 3], [-40, 62, 5], [-38.8, 62, 2]]) P.tireStack(g, x, z, n);
    for (let i = 0; i < 6; i++) P.oilDrum(g, -84 + (i % 2) * .95, 66 + Math.floor(i / 2) * .95, { kind: pick(['oil', 'fuel']) });
    // driver's ed slalom, with a sign nobody reads
    for (let k = 0; k < 12; k++) P.cone(g, -90 + k * 6, 40 + (k % 2 ? 2.5 : -2.5));
    const de = paint(256, 160, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(4, 4, w - 8, h - 8); words(c, "DRIVER'S ED", w / 2, h * .32, 30, '#111'); words(c, 'COURSE CLOSED', w / 2, h * .62, 24, '#c4161c', null, 'Rubik, Arial', 800); words(c, '(FOREVER)', w / 2, h * .82, 16, '#111', null, 'Rubik, Arial', 700); });
    { const grp = new THREE.Group(); grp.position.set(-96, 0, 34); const pole = new THREE.Mesh(new Cyl(.06, .06, 2.6), toon('#888')); pole.position.y = 1.3; const s = new THREE.Mesh(new Box(1.6, 1, .05), toon('#fff', { map: de })); s.position.y = 2.6; grp.add(pole, s); topple(g, grp, .1, 1.3, .1, { name: "Driver's ed sign", points: 40, release: { mass: 20 } }); }
    for (let i = 0; i < 10; i++) P.crate(g, rnd(-95, -20), rnd(30, 78), { size: pick([.9, 1.1, 1.3]) });
    for (let i = 0; i < 4; i++) P.crate(g, -28 + i * 1.2, 76, { kind: 'soda', size: 1 });

    // gaps where the bus loop and the lot's drive go out to the street, shut with pipe gates past the line trucks stop at
    const gaps = [{ side: 0, at: 103, w: 12 }, { side: 0, at: 24.8, w: 15 }, { side: 1, at: 58, w: 11 }]; g.edgeInfo = { gates: gaps }; // the wall and hedge between them: edges.js
    { const pipe = toon('#c8ccd0'), post = toon('#5a5e64'), sign = paint(256, 96, (c, w, h) => { c.fillStyle = '#f4f0e4'; c.fillRect(0, 0, w, h); c.strokeStyle = MAROON; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); words(c, 'BUSES ONLY', w / 2, h * .38, 32, MAROON); words(c, 'GATE CLOSED DURING FOOD FIGHTS', w / 2, h * .72, 12, '#333', null, 'Rubik, Arial', 800); });
      for (const { side, at, w } of gaps) { const z = (g.bounds.z + 4) * (side ? 1 : -1), hw = w / 2;
        for (const s of [-1, 1]) { const x = at + s * hw, p = new THREE.Mesh(new Cyl(.14, .14, 2.4, 8), post); p.position.set(x, 1.2, z); g.add(p);
          for (const y of [.45, .85, 1.25]) { const b = new THREE.Mesh(new Box(hw - .3, .07, .07), pipe); b.position.set(at + s * (hw / 2), y, z); g.add(b); }
          for (const q of [.15, hw - .15]) { const b = new THREE.Mesh(new Box(.07, .87, .07), pipe); b.position.set(at + s * q, .85, z); g.add(b); } }
        if (!side) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .98), toon('#fff', { map: sign, side: THREE.DoubleSide })); q.position.set(at, 1.05, z + .08); g.add(q); } } }
    // the town past the fence is in horizons.js
    // a water tower on the horizon with the town's name on it
    const wt = paint(512, 128, (c, w, h) => { c.fillStyle = '#c8ccd2'; c.fillRect(0, 0, w, h); words(c, 'MUDLICK', w / 2, h / 2, 64, MAROON); });
    const tank = new THREE.Mesh(new Cyl(9, 9, 8, 24), new THREE.MeshBasicMaterial({ map: wt })); tank.position.set(-170, 34, 140); g.add(tank);
    sprinklers(g, { x0: ST.cx - 28, x1: ST.cx + 28, z0: ST.cz - 14, z1: ST.cz + 14 }); // Friday night: the field's on a timer
  },
  update(g, dt) { followLight(g); },
};
