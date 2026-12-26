// FIGHTIN' FRYCOOKS HIGH: Friday night, homecoming's been cancelled, the stadium lights are on anyway.
// A football field ringed by a running track, bleachers you can drive up, a three-level school
// (cafeteria roof, main roof, gym roof), a courtyard, the student lot, and the auto shop. The roofs are a loop (Pat 2026-12-26):
// up by the cafeteria ramps or the long ramp from the lot, off by the courtyard kicker or the big jump off the gym.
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
import { V, rnd, pick, words, grime, speckle, skyDome, block, rampAt, rampMouth, levelOut, facade, boundsFence, groundPlane, decal, keyLight, followLight } from './lkit.js';
import { building } from './buildings.js';
import { fieldGoals } from '../gags.js';

const MAROON = '#7a1d2e', GOLD = '#f2b632', CREAM = '#f4ecd8';
const GYM = { x: 67.5, x1: 73, jump: -10 }; // the flat strip along the gym roof's west side: its middle, where the vault starts, the edge you leave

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
  id: 'school', puddles: { n: 16, rects: [[12, 8, 104, 80], [10, -82, 106, -70], [30, -50, 100, -36]] }, name: "Fightin' Frycooks High", place: 'High school', surface: 'asphalt',
  blurb: "Friday night lights, no game. Drive the running track, launch off the bleachers, climb the cafeteria roof to the main roof, jump off the gym, and knock Spuddy the mascot off his pedestal. When the field sprinklers kick on, the turf turns into a slip-n-slide.",
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#101a34'); S.fog = new THREE.Fog('#1a2444', 80, 280);
    sky(g, { top: '#030718', top2: '#08112c', mid: '#18264e', bot: '#3a3458', ground: '#1a2444', dir: V(-.45, .55, .7), body: 'moon', bodySize: 30, stars: 1800,
      clouds: { n: 18, lit: '#5a6a9a', shade: '#1c2444', rim: 'rgba(210,225,255,.7)', el: [.05, .4], opacity: .9 }, birds: 'bats' });
    g.add(new THREE.HemisphereLight('#9fb4ff', '#2a3a20', 1.05));
    keyLight(g, '#fff2dc', 2.1, V(-.35, 1, .45));
    const moon = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff8e0').multiplyScalar(1.6), fog: false })); moon.position.set(140, 150, -250); moon.lookAt(0, 0, 0); g.add(moon);

    // ground: mown grass everywhere, asphalt for the lot, the bus loop and the kitchen yard
    groundPlane(g, 420, paint(512, 512, (c, w, h) => { c.fillStyle = '#41662c'; c.fillRect(0, 0, w, h); // a school lawn: mown one way, clover and bare spots, never one flat green
      for (let i = 0; i < 40; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(30, 120), col = pick(['104,128,52', '36,66,26', '132,130,70', '64,104,44']); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { const gr = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, q); gr.addColorStop(0, `rgba(${col},.4)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x + dx - q, y + dy - q, q * 2, q * 2); } }
      for (let i = 0; i < 16000; i++) { c.fillStyle = pick(['rgba(94,134,60,.55)', 'rgba(40,68,28,.55)', 'rgba(122,146,72,.45)', 'rgba(56,90,38,.6)']); c.fillRect(rnd(0, w), rnd(0, h), 1.4, rnd(2, 6)); } }), 42);
    g.siteWear = { dark: '#20240f', light: '#8c8a5c', patches: 130, tracks: 26, stains: 26, cracks: 40, strength: 1.15 }; // Medium and High only (sitemap.js)
    const asph = paint(256, 256, (c, w, h) => { c.fillStyle = '#2f2f35'; c.fillRect(0, 0, w, h); speckle(c, w, h, 5000, ['#3a3a40', '#26262b', '#44444a'], 2); for (let i = 0; i < 6; i++) { c.strokeStyle = 'rgba(15,15,18,.7)'; c.lineWidth = 1.5; c.beginPath(); let x = rnd(0, w), y = rnd(0, h); c.moveTo(x, y); for (let k = 0; k < 8; k++) { x += rnd(-20, 20); y += rnd(-20, 20); c.lineTo(x, y); } c.stroke(); } });
    asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.repeat.set(12, 10);
    const lot = new THREE.Mesh(new THREE.PlaneGeometry(96, 76), toon('#fff', { map: asph })); lot.rotation.x = -Math.PI / 2; lot.position.set(58, .012, 44); lot.receiveShadow = true; g.add(lot);
    { // stalls and lettering on the student lot (x 10..106, z 6..82)
      const G = groundPaint(g), X = x => 10 + x, Z = z => 6 + z;
      for (const row of [12, 30, 48, 66]) { for (let k = 0; k <= 30; k++) { const x = X(4 + k * 2.9); G.line(x, Z(row - 6), x, Z(row - .5)); G.line(x, Z(row + .5), x, Z(row + 6)); } G.line(X(4), Z(row), X(91), Z(row)); }
      for (let k = 0; k < 12; k++) G.line(X(10 + k * 7), Z(76), X(13.5 + k * 7), Z(76), .25, '#f2c230');
      G.words('STUDENT PARKING · SPEED LIMIT 5', X(48), Z(39), 2.2, Math.PI / 2, '#fff', .75).words('SENIORS', X(20), Z(3), 2, 0, '#f2c230', .9).words('FACULTY ONLY', X(80), Z(3), 2, 0, '#f2c230', .9).done();
    }
    for (const [w, d, x, z] of [[100, 16, 58, -76], [30, 40, 26, -60], [10, 60, 4, 20], [54, 10, -32, 36]]) { const t = asph.clone(); t.repeat.set(w / 8, d / 8); t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), toon('#fff', { map: t })); m.rotation.x = -Math.PI / 2; m.position.set(x, .011, z); m.receiveShadow = true; g.add(m); }

    g.bounds = { x: 108, z: 84 };
    g.spawns = [{ pos: V(-50, 0, 10), yaw: Math.PI / 2 }, { pos: V(58, 0, 40), yaw: -Math.PI / 2 }, { pos: V(-50, 0, -30), yaw: -Math.PI / 2 }, { pos: V(30, 0, -60), yaw: Math.PI },
      { pos: V(-60, 0, 55), yaw: Math.PI / 2 }, { pos: V(84, 0, 60), yaw: Math.PI }, { pos: V(52, 0, -24), yaw: 0 }, { pos: V(4, 0, 10), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-50, 0, -10) }, { kind: 'oil', pos: V(60, 9, -50) }, { kind: 'oil', pos: V(80, 0, 26) }, { kind: 'oil', pos: V(-40, 0, 60) },
      { kind: 'ammo', pos: V(-88, 0, -10) }, { kind: 'ammo', pos: V(28, 4.5, -26) }, { kind: 'java', pos: V(GYM.x, 11, -24) }, { kind: 'ammo', pos: V(56, 0, -20) }, { kind: 'ammo', pos: V(30, 0, 60) }, { kind: 'ammo', pos: V(50, 0, -76) }];

    // ===== STADIUM =====
    const stad = new THREE.Mesh(new THREE.PlaneGeometry(ST.x1 - ST.x0, ST.z1 - ST.z0), toon('#fff', { map: stadiumTex() }));
    stad.rotation.x = -Math.PI / 2; stad.position.set((ST.x0 + ST.x1) / 2, .015, (ST.z0 + ST.z1) / 2); stad.receiveShadow = true; g.add(stad);
    bleachers(g, -50, 21, 0, 44, 10, "HOME OF THE FIGHTIN' FRYCOOKS");
    bleachers(g, -50, -39.5, Math.PI, 30, 6, 'VISITORS · PLEASE BEHAVE');
    // press box on stilts behind the home stands
    const pbT = facade(16, 3, { floors: 1, base: '#7a1d2e', block: true, lit: .9, trim: '#f2b632', sign: 'PRESS', signCol: '#f2b632' });
    const pb = block(g, 16, 3, 4, [toon(MAROON), toon(MAROON), toon('#555'), toon('#333'), toon('#fff', { map: pbT }), toon('#fff', { map: pbT })], -50, 6.2, 28.5);
    for (const px of [-57, -43]) block(g, .4, 6.2, .4, toon('#4a4f56'), px, 0, 29.5, 0, { outline: 0 });
    for (const [x, z, f] of [[-92, 19, Math.PI * .85], [-8, 19, -Math.PI * .85], [-92, -42, Math.PI * .15], [-8, -42, -Math.PI * .15]]) lightTower(g, x, z, f + Math.PI);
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
    const brick = '#8f4a36', trimC = '#e8dcc0';
    // cafeteria (one storey, roof at 4.5)
    const roofT = paint(256, 256, (c, w, h) => { c.fillStyle = '#5d5a58'; c.fillRect(0, 0, w, h); speckle(c, w, h, 4000, ['#6a6764', '#4e4b49', '#777'], 2); for (let i = 0; i < w; i += 32) { c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(i, 0, 2, h); } });
    roofT.wrapS = roofT.wrapT = THREE.RepeatWrapping; roofT.repeat.set(4, 4);
    const roofM = toon('#fff', { map: roofT });
    building(g, { x: 28.5, z: -32, w: 27, d: 20, floors: 0, gh: 4.5, wall: 'brick', color: brick, trim: trimC, roof: '#5d5a58', parapet: false, rooftop: false, cornice: false, backWindows: true, backGround: true, shops: [{ name: 'CAFETERIA', sub: 'TODAY: MYSTERY TACOS · TATER TOTS', col: GOLD, theme: 'diner', band: MAROON }, { name: 'LUNCH LINE', sub: 'NO CUTTING · NO RAMMING', col: '#fff', theme: 'arcadeFood', band: MAROON }] });
    // main classroom block (two storeys, roof at 9)
    const rooms = [['ROOM 101', 'MR. PATEL · CHEMISTRY', 'classroom'], ['ROOM 102', 'MS. OKAFOR · HISTORY', 'classroom'], ['MAIN OFFICE', 'ALL VISITORS SIGN IN', 'office'], ['ROOM 103', 'COACH BURKE · HEALTH', 'classroom'], ['ROOM 104', 'MRS. LINDQVIST · ENGLISH', 'classroom'], ['LIBRARY', 'SHHH · LATE FEES APPLY', 'records']];
    building(g, { x: 68.5, z: -49.5, yaw: Math.PI, w: 53, d: 29, floors: 1, gh: 5.2, fh: 3.8, wall: 'brick', color: brick, trim: trimC, roof: '#5d5a58', parapet: false, rooftop: false, backWindows: true, lit: .4, shops: rooms.map(([name, sub, theme]) => ({ name, sub, theme, col: GOLD, band: MAROON, awning: false })) });
    { const st = paint(1024, 128, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); words(c, "FIGHTIN' FRYCOOKS HIGH SCHOOL", w / 2, h / 2, 54, GOLD, '#fff'); });
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.2), toon('#fff', { map: st })); sp.position.set(68.5, 7.2, -49.5 - 14.5 - .25); sp.rotation.y = Math.PI; g.add(sp); }
    // gym: tall, with a barrel-vault roof and a mural
    const gymN = paint(1024, 384, (c, w, h) => {
      c.fillStyle = '#c9b48a'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 14) { c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(0, y, w, 1); }
      c.fillStyle = MAROON; c.fillRect(0, h * .2, w, h * .42); words(c, "HOME OF THE FIGHTIN' FRYCOOKS", w / 2, h * .33, 46, GOLD, '#fff');
      words(c, 'STATE SEMI-FINALISTS 2009 · 2011 · ALMOST 2016', w / 2, h * .52, 22, '#fff', null, 'Rubik, Arial', 800);
      c.fillStyle = '#2a2420'; c.fillRect(w * .44, h * .7, w * .12, h * .3); words(c, 'GYM', w / 2, h * .66, 26, MAROON); grime(c, w, h, 900, .12);
    });
    const gymE = facade(23, 11, { floors: 1, base: '#c9b48a', block: true, win: false });
    const gymB = block(g, 34, 11, 23, [toon('#fff', { map: gymE }), toon('#fff', { map: gymE }), roofM, toon('#333'), toon('#fff', { map: gymN }), toon('#fff', { map: gymE })], 79, 0, -21.5);
    dressBlock(gymB, { w: 34, h: 11, d: 23, wall: '#c9b48a', trim: '#e8dcc0', parapet: false, units: false, faces: ['+x', '-x', '-z'], pil: [.2, .4, .6, .8] });
    for (const q of [-1, 1]) serviceWall(g, { x: 79 + q * 17, z: -21.5, ry: q * Math.PI / 2, len: 21, h: 10, every: 4 });
    // the link corridor: fills the slot between the gym and the classrooms (too narrow for a truck), its top level with the main roof
    block(g, 33, 9, 2, [toon('#c9b48a'), toon('#c9b48a'), roofM, toon('#333'), toon('#c9b48a'), toon('#c9b48a')], 78.5, 0, -34, 0, { outline: 0 });
    { // barrel-vault roof: an arc of a big cylinder lying along x, with arched end walls. It stops short of the west end, where the roof
      // is flat: that strip is the run-up for the big jump. Solid, so nobody falls through it.
      const R = 20, half = .6, y0 = 11 - R * Math.cos(half), vm = toon('#7a8088', { side: THREE.DoubleSide }), W = 96 - GYM.x1, cx = (96 + GYM.x1) / 2;
      const vault = new THREE.Mesh(new Cyl(R, R, W, 28, 1, true, Math.PI / 2 - half, half * 2).rotateZ(Math.PI / 2), vm);
      vault.position.set(cx, y0, -21.5); vault.castShadow = true; g.add(vault);
      const sh = new THREE.Shape(); sh.moveTo(-R * Math.sin(half), 11 - y0); for (let k = 0; k <= 16; k++) { const a = -half + k / 16 * half * 2; sh.lineTo(R * Math.sin(a), R * Math.cos(a)); }
      for (const ex of [GYM.x1, 96]) { const end = new THREE.Mesh(new THREE.ShapeGeometry(sh), toon('#c9b48a', { side: THREE.DoubleSide })); end.rotation.y = Math.PI / 2; end.position.set(ex, y0, -21.5); g.add(end); }
      const N = 7, v = [], faces = [[], []]; for (const e of [0, 1]) for (let k = 0; k < N; k++) { const a = -half + k / (N - 1) * half * 2; v.push([(e ? 1 : -1) * W / 2, R * (Math.cos(a) - Math.cos(half)) - 1, R * Math.sin(a)]); faces[e].push(e * N + k); }
      for (let k = 0; k < N; k++) { const n = (k + 1) % N; faces.push([k, n, N + n, N + k]); } g.convex(v, faces, V(cx, 12, -21.5), new THREE.Quaternion(), {});
    }
    // the west way up: ground -> cafeteria roof -> main roof
    const rampM = surf('concrete', .25, .25), chev = paint(256, 512, (c, w, h) => { c.fillStyle = '#5a5650'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { c.fillStyle = '#f2c230'; c.beginPath(); c.moveTo(20, y + 50); c.lineTo(w / 2, y + 10); c.lineTo(w - 20, y + 50); c.lineTo(w - 50, y + 50); c.lineTo(w / 2, y + 28); c.lineTo(50, y + 50); c.fill(); } speckle(c, w, h, 5000, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.12)'], 3); for (const x of [.3, .7]) { const gr = c.createLinearGradient((x - .12) * w, 0, (x + .12) * w, 0); gr.addColorStop(0, 'rgba(12,10,10,0)'); gr.addColorStop(.5, 'rgba(12,10,10,.5)'); gr.addColorStop(1, 'rgba(12,10,10,0)'); c.fillStyle = gr; c.fillRect((x - .12) * w, 0, .24 * w, h); } words(c, 'NO STUDENT', w / 2, h * .45, 30, '#fff'); words(c, 'VEHICLES', w / 2, h * .55, 30, '#fff'); });
    const uphill = t => { t.center.set(.5, .5); t.rotation = Math.PI; return t; }; uphill(chev); // a ramp's top face runs its picture downhill: turned round, the arrows point up and the words read as you climb
    rampAt(g, 7, 0, -30, Math.PI / 2, 16, 10, 4.5, toon('#fff', { map: chev }), { sides: rampM }); rampMouth(g, 7, 0, -30, Math.PI / 2, 16, 10, 4.5, { run: 9, out: 2, mat: roofM, side: rampM, rails: toon('#f2c230') });
    rampAt(g, 33, 4.5, -38.5, Math.PI / 2, 18, 7, 4.5, toon('#fff', { map: chev }), { sides: rampM }); rampMouth(g, 33, 4.5, -38.5, Math.PI / 2, 18, 7, 4.5, { run: 11, out: 2.5, left: false, mat: roofM, side: rampM, rails: toon('#f2c230') });
    { // the north way up: one long ramp from the student lot, along the cafeteria wall, straight onto the main roof
      const L = 34, W = 8, H = 9, x = 42.1 + W / 2, z = -35 + L / 2;
      const long = paint(256, 1024, (c, w, h) => { c.fillStyle = '#5a5650'; c.fillRect(0, 0, w, h); speckle(c, w, h, 9000, ['rgba(255,255,255,.07)', 'rgba(0,0,0,.12)'], 3);
        for (let y = 40; y < h; y += 150) { c.strokeStyle = '#f2c230'; c.lineWidth = 16; c.beginPath(); c.moveTo(48, y + 44); c.lineTo(w / 2, y); c.lineTo(w - 48, y + 44); c.stroke(); }
        for (const q of [.3, .7]) { const gr = c.createLinearGradient((q - .12) * w, 0, (q + .12) * w, 0); gr.addColorStop(0, 'rgba(12,10,10,0)'); gr.addColorStop(.5, 'rgba(12,10,10,.45)'); gr.addColorStop(1, 'rgba(12,10,10,0)'); c.fillStyle = gr; c.fillRect((q - .12) * w, 0, .24 * w, h); }
        words(c, 'ROOF', w / 2, h * .86, 52, '#fff'); words(c, 'PARKING', w / 2, h * .915, 44, '#fff'); });
      rampAt(g, x, 0, z, Math.PI, L, W, H, toon('#fff', { map: uphill(long) }), { sides: rampM });
      rampMouth(g, x, 0, z, Math.PI, L, W, H, { run: 12, mat: roofM, side: rampM, rails: toon('#f2c230') });
      const mural = paint(512, 128, (c, w, h) => { c.fillStyle = MAROON; c.fillRect(0, 0, w, h); c.strokeStyle = GOLD; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); words(c, 'ROOF PARKING', w / 2, h * .4, 48, GOLD, '#fff'); words(c, 'SENIORS ONLY · PERMIT REQUIRED · NO JUMPING', w / 2, h * .76, 16, '#fff', null, 'Rubik, Arial', 800); });
      const mm = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), toon('#fff', { map: mural })); mm.position.set(x + W / 2 + .02, 2.6, -26.5); mm.rotation.y = Math.PI / 2; g.add(mm);
    }
    { // up onto the gym, and off the end of it: 12 m down into the student lot
      rampAt(g, GYM.x, 9, -39, 0, 12, 9, 2, toon('#fff', { map: chev }), { sides: rampM }); rampMouth(g, GYM.x, 9, -39, 0, 12, 9, 2, { run: 6, out: 1.4, mat: roofM, side: rampM, rails: toon('#f2c230') });
      const K = { len: 7, w: 9, h: 1.1 }; rampAt(g, GYM.x, 11, GYM.jump - K.len / 2, 0, K.len, K.w, K.h, toon('#fff', { map: chev }), { sides: rampM });
      const lip = paint(512, 64, (c, w, h) => { c.fillStyle = GOLD; c.fillRect(0, 0, w, h); for (let k = -1; k < 12; k++) { c.fillStyle = '#1c1a18'; c.beginPath(); c.moveTo(k * 50, h); c.lineTo(k * 50 + 25, h); c.lineTo(k * 50 + 25 + h, 0); c.lineTo(k * 50 + h, 0); c.fill(); } });
      const lm = new THREE.Mesh(new Box(K.w, K.h, .12), toon('#fff', { map: lip })); lm.position.set(GYM.x, 11 + K.h / 2 - .02, GYM.jump + .04); g.add(lm);
    }
    levelOut(g, [{ x0: 58, x1: 77, z0: -11, z1: 60, y: 2 }, { x0: 50, x1: 62, z0: -36, z1: 6, y: 2 }]); // under the gym jump and the courtyard kicker
    // roof parapets (open where the ramps arrive and at the jumps)
    const para = toon('#a86048');
    for (const [w, d, x, z] of [[53, .5, 68.5, -63.8], [.5, 29, 94.8, -49.5], [.5, 20, 42.2, -54], [2.6, .5, 51.6, -35.2], [1.6, .5, 61.2, -35.2]]) block(g, w, .9, d, para, x, 9, z, 0, { outline: .02 });
    for (const [w, d, x, z] of [[27, .5, 28.5, -22.2], [.5, 2.5, 15.2, -23.4], [.5, 7, 15.2, -38.6], [9, .5, 19.5, -41.8]]) block(g, w, .8, d, para, x, 4.5, z, 0, { outline: .02 });
    block(g, .5, .9, 23, para, 62.3, 11, -21.5, 0, { outline: .02 }); // and along the gym's west edge
    rampAt(g, 56.5, 9, -37.6, 0, 5, 6.5, 1.1, toon('#fff', { map: chev })); // the senior-prank kicker: off the roof, into the courtyard
    // how rivals get between floors: 0 ground, 1 cafeteria roof, 2 main roof, 3 gym roof. Two ways to the same place: they take the nearer one.
    // Each way up starts with a point off to either side, for whoever comes from behind the ramp, and the last
    // point on the flat is well back from the foot, so they're straight by the time they reach it.
    g.floorOf = p => p.y > 10.4 && p.x > 61.5 && p.z > -34 && p.z < -9 ? 3 : p.y > 7.2 && p.x > 38 && p.z < -33 ? 2 : p.y > 3.4 && p.x > 14 && p.x < 42 && p.z < -21 && p.z > -43 ? 1 : 0;
    const up1 = [V(-12, 0, -46), V(-12, 0, -14), V(-16, 0, -30), V(6, 2.2, -30), V(17, 4.5, -31)], up2 = [V(22, 4.5, -35), V(27, 4.5, -38.5), V(36, 6.8, -38.5), V(47, 9, -38.5)], down2 = [V(67, 9, -49), V(56.5, 9, -46), V(56.5, 0, -24)], down1 = [V(18, 4.5, -30), V(-4, 0, -30)];
    const north = [V(59, 0, 6), V(33, 0, 6), V(46.1, 0, 14), V(46.1, 2.4, -10), V(46.1, 5, -20), V(46.1, 9, -39)], up3 = [V(80, 9, -45), V(62, 9, -57), V(GYM.x, 11, -29)], down3 = [V(GYM.x, 11, -28), V(GYM.x, 0, 16)], back3 = [V(GYM.x, 11, -30), V(GYM.x, 9, -49)];
    g.routes = { '0>1': up1, '0>2': [[...up1, ...up2], north], '0>3': [[...up1, ...up2, ...up3], [...north, ...up3]], '1>2': up2, '1>3': [...up2, ...up3], '2>3': up3, '2>0': [down2, [...up3, ...down3]], '2>1': down2, '1>0': down1, '3>0': down3, '3>1': down3, '3>2': back3 };
    // things on the roofs
    for (const [x, z] of [[58, -61.5], [70, -61.5], [92.5, -47], [89, -61.5], [92.5, -55]]) hvac(g, x, 9, z);
    for (let k = 0; k < 4; k++) skylight(g, 52, -42 - k * 5.5);
    for (let r = 0; r < 3; r++) { const sp = new THREE.Mesh(new Box(10, .1, 2.2), new THREE.MeshStandardMaterial({ color: '#1c2a4a', metalness: .6, roughness: .25 })); sp.position.set(86, 9.7, -51 - r * 4); sp.rotation.x = -.35; sp.castShadow = true; g.add(sp); g.solid(null, [[5, .7, 1.1]], { pos: V(86, 9.7, -51 - r * 4), quat: new THREE.Quaternion() }); } // solid to 1.4 m: at the panel's own height a truck rode up and hung on it
    { const car = P.junkCar(g, 90, -38, .4, '#c4161c', { type: 'sedan' }); car.body.position.y += 9; car.name = "The principal's car"; car.points = 600;
      const ban = paint(512, 96, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); words(c, 'SENIOR PRANK ’25', w / 2, h / 2, 46, MAROON); }); const bm = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), toon('#fff', { map: ban, side: THREE.DoubleSide })); bm.position.set(68, 8.4, -64.4); bm.rotation.y = Math.PI; g.add(bm); }
    for (let i = 0; i < 4; i++) P.crate(g, 22 + i * 1.3, -26, { kind: 'sauce', size: 1 }); // stashed on the cafeteria roof
    for (const c of g.breakables.slice(-4)) { c.body.position.y += 4.5; }
    // courtyard between the wings
    mascot(g, 53, -22, Math.PI * .1); flagpole(g, 58, -14);
    for (const [x, z, y] of [[36, -8, .3], [32, -14, -.2], [28, -8, 1.2]]) picnicTable(g, x, z, y);
    for (const [x, z] of [[60, -32]]) { const pl = block(g, 2.4, .7, 2.4, toon('#9a948a'), x, 0, z, 0, { outline: .02, solid: false }); g.solid(null, [[1.2, 1.2, 1.2]], { pos: V(x, 1.2, z), quat: pl.quaternion }); /* taller than the planter: at its real height a bumper rode up on it and the truck hung there */ const tr = new THREE.Mesh(crownGeo(1.6, '#3a6a2c', x), toon('#fff', { vc: true })); tr.position.set(x, 3, z); tr.castShadow = true; addOutline(tr, .03); g.add(tr); const tk = new THREE.Mesh(new Cyl(.15, .2, 2), toon('#5a3a22')); tk.position.set(x, 1.6, z); g.add(tk); }
    bikeRack(g, 40, -14, 0); P.vendingMachine(g, 51.6, -34, 0); P.trashCan(g, 53, -34); P.trashCan(g, 61, -20);
    // kitchen yard behind the cafeteria: dumpsters, used fry oil, propane cage, tot pallets
    dumpster(g, 20, -46, 0); dumpster(g, 26, -46.5, .1, 'FRYCOOK RECYCLING');
    for (let i = 0; i < 6; i++) P.oilDrum(g, 32 + (i % 3) * .95, -47 - Math.floor(i / 3) * .95, { kind: 'oil' });
    for (let i = 0; i < 4; i++) P.propaneTank(g, 37 + i * .8, -46.5);
    for (let i = 0; i < 4; i++) P.pallet(g, rnd(16, 38), rnd(-58, -50));
    for (let i = 0; i < 6; i++) P.crate(g, rnd(16, 38), rnd(-62, -52), { size: pick([.9, 1.1]) });
    P.hydrant(g, 14, -48);
    // bus loop in front (south)
    schoolBus(g, 46, -74, Math.PI / 2, 12); schoolBus(g, 64, -75, Math.PI / 2 + .05, 7); schoolBus(g, 84, -73.5, -Math.PI / 2, 31);
    marquee(g, 30, -70, Math.PI); P.hydrant(g, 100, -70);
    for (let k = 0; k < 5; k++) P.lampPost(g, 40 + k * 14, -67, Math.PI);

    // ===== STUDENT LOT (north-east) =====
    const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#3a3a3a', '#6a8a4a', '#c9b05a', '#7a5a8a', '#d06a2a', '#9aa0a8'];
    for (const row of [12, 30, 48, 66]) for (let k = 0; k < 30; k++) if (Math.random() < .24 && !(row < 40 && Math.abs(13.5 + k * 2.9 - GYM.x) < 5) && !(row === 12 && Math.abs(13.5 + k * 2.9 - 46.1) < 6)) P.junkCar(g, 13.5 + k * 2.9, row + /* (the landing strip below the gym jump and the run-up to the ramp stay clear) */ (Math.random() < .5 ? -3 : 3.5), (Math.random() < .5 ? 0 : Math.PI) + rnd(-.06, .06), pick(cols));
    for (const row of [21, 39, 57]) for (let k = 0; k < 4; k++) P.lampPost(g, row === 21 && k === 2 ? 80 : 20 + k * 24, row, k % 2 ? 0 : Math.PI, 7.5);
    for (const row of [21, 39, 57]) { const sb = block(g, 6, .25, .6, toon('#f2c230'), 60, 0, row, 0, { outline: .015 }); } // speed bumps
    portable(g, 92, 76, Math.PI, 7); portable(g, 76, 76, Math.PI, 8);
    hoop(g, 100, 6, -Math.PI / 2); hoop(g, 100, 18, -Math.PI / 2);
    dumpster(g, 104, 40, Math.PI / 2, 'FRYCOOK HIGH');
    P.hydrant(g, 9, 26); P.hydrant(g, 9, 60);
    for (let i = 0; i < 6; i++) P.trashCan(g, rnd(14, 100), pick([21, 39, 57]) + 1.2);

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

    boundsFence(g, g.bounds, '#9aa');
    // the town past the fence is in horizons.js
    // a water tower on the horizon with the town's name on it
    const wt = paint(512, 128, (c, w, h) => { c.fillStyle = '#c8ccd2'; c.fillRect(0, 0, w, h); words(c, 'MUDLICK', w / 2, h / 2, 64, MAROON); });
    const tank = new THREE.Mesh(new Cyl(9, 9, 8, 24), new THREE.MeshBasicMaterial({ map: wt })); tank.position.set(-170, 34, 140); g.add(tank);
    sprinklers(g, { x0: ST.cx - 28, x1: ST.cx + 28, z0: ST.cz - 14, z1: ST.cz + 14 }); // Friday night: the field's on a timer
  },
  update(g, dt) { followLight(g); },
};
