// Behind the gym (Pat 2026-12-26): where the kids who skip class spend the day. A dead couch, milk crates round a cooler, a boombox,
// a tipped trash can nobody has picked up, a plywood skate ramp and a dartboard with the principal on it. Everything is loose and light.
// Keep it harmless: snacks, soda, detention slips. Nothing to drink, smoke or worry a parent.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Box, Cyl } from '../shape.js';
import { toon, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { campChair, cooler } from '../dressing.js';
import { V, rnd, pick, words, grime, rampAt } from './lkit.js';
import { surf } from './mats.js';

function loose(g, grp, x, y, z, yaw, half, mass, o) {
  grp.traverse(m => { if (m.isMesh) m.castShadow = true; }); grp.position.set(x, y, z); grp.rotation.y = yaw;
  const b = new CANNON.Body({ mass, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(...half))); b.position.set(x, y, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, ...o });
}
function couch(g, x, z, yaw) {
  const plaid = paint(128, 128, (c, w, h) => { c.fillStyle = '#7a5a3a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(60,80,50,.55)'; c.fillRect(i * 32 + 4, 0, 10, h); c.fillRect(0, i * 32 + 4, w, 10); c.fillStyle = 'rgba(220,170,90,.5)'; c.fillRect(i * 32 + 22, 0, 3, h); c.fillRect(0, i * 32 + 22, w, 3); } grime(c, w, h, 300, .35); });
  const m = toon('#fff', { map: plaid }), grp = new THREE.Group(), add = (w, h, d, px, py, pz, rx = 0, mm = m) => { const q = new THREE.Mesh(new Box(w, h, d), mm); q.position.set(px, py, pz); q.rotation.x = rx; addOutline(q, .015); grp.add(q); };
  add(2.2, .3, .9, 0, -.2, 0); add(2.2, .7, .25, 0, .2, -.38, -.12); for (const s of [-1, 1]) add(.28, .55, .95, s * 1.1, .02, 0);
  add(.98, .16, .7, -.5, .03, .06); add(.98, .16, .7, .52, .06, .1, .1); add(.5, .02, .3, .2, .16, .1, .05, toon('#c8c8c4')); // the grey patch is duct tape
  return loose(g, grp, x, .45, z, yaw, [1.2, .45, .5], 45, { hp: 40, name: 'Couch', mat: 'cloth', points: 40, size: 1.2 });
}
function milkCrate(g, x, z, yaw, col) {
  const grp = new THREE.Group(), m = toon(col), b = new THREE.Mesh(new Box(.42, .36, .42), m); addOutline(b, .012); grp.add(b);
  for (const y of [-.08, .06]) { const s = new THREE.Mesh(new Box(.43, .05, .43), toon('#22242a')); s.position.y = y; grp.add(s); }
  return loose(g, grp, x, .18, z, yaw, [.21, .18, .21], 4, { hp: 10, name: 'Milk crate', mat: 'plastic', points: 10, size: .4 });
}
function boombox(g, x, z, yaw) {
  const t = paint(256, 128, (c, w, h) => { c.fillStyle = '#26282e'; c.fillRect(0, 0, w, h); for (const cx of [54, 202]) { c.fillStyle = '#0c0c0e'; c.beginPath(); c.arc(cx, 72, 40, 0, 7); c.fill(); c.strokeStyle = '#a8acb2'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#50545c'; c.beginPath(); c.arc(cx, 72, 13, 0, 7); c.fill(); } c.fillStyle = '#c8b890'; c.fillRect(100, 52, 56, 38); c.fillStyle = '#ff5a3a'; c.fillRect(104, 16, 48, 14); });
  const side = toon('#26282e'), grp = new THREE.Group(), b = new THREE.Mesh(new Box(.8, .42, .24), [side, side, side, side, toon('#fff', { map: t }), side]); addOutline(b, .012); grp.add(b);
  const h = new THREE.Mesh(new Box(.6, .04, .04), toon('#a8acb2')); h.position.y = .3; grp.add(h);
  return loose(g, grp, x, .22, z, yaw, [.4, .21, .12], 6, { hp: 8, name: 'Boombox', mat: 'plastic', points: 60, size: .5, onBreak() { g.fx.sparks(grp.position.clone(), 14); } });
}
function skateboard(g, x, z, yaw) {
  const grp = new THREE.Group(), d = new THREE.Mesh(new Box(.24, .03, .85), toon('#c4161c')); grp.add(d); // wheels up, the way they always land
  for (const pz of [-.28, .28]) for (const px of [-.09, .09]) { const w = new THREE.Mesh(new Cyl(.035, .035, .04, 8).rotateZ(Math.PI / 2), toon('#f4ecd8')); w.position.set(px, .06, pz); grp.add(w); }
  return loose(g, grp, x, .05, z, yaw, [.12, .05, .42], 3, { hp: 8, name: 'Skateboard', mat: 'wood', points: 20, size: .4 });
}
// x: the wall's face; everything sits on its east side, from z0 to z1
export function hangout(g, x, z0, z1) {
  const mid = (z0 + z1) / 2, len = z1 - z0;
  // worn dirt where the grass gave up, and the trash that never made it into the can: one flat sheet
  const flat = paint(512, 1024, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const px = w / 2 + (rnd(-1, 1) + rnd(-1, 1)) * w * .2, py = h / 2 + (rnd(-1, 1) + rnd(-1, 1)) * h * .22, r = rnd(20, 70), gr = c.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(98,80,54,.3)'); gr.addColorStop(1, 'rgba(98,80,54,0)'); c.fillStyle = gr; c.fillRect(px - r, py - r, r * 2, r * 2); }
    const bit = (cx, cy, s) => { for (let i = 0; i < 34; i++) { const a = rnd(0, 7), d = Math.pow(Math.random(), .7) * s; c.save(); c.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d); c.rotate(rnd(0, 7)); const k = i % 6;
      if (k === 0) { c.fillStyle = '#c8a070'; c.fillRect(-17, -17, 34, 34); c.strokeStyle = '#8a6438'; c.strokeRect(-17, -17, 34, 34); c.fillStyle = 'rgba(200,60,30,.5)'; c.beginPath(); c.arc(0, 0, 11, 0, 7); c.fill(); } // pizza box
      else if (k === 1) { c.fillStyle = pick(['#c4161c', '#2f6fb0', '#e8b020', '#3a9a5a']); c.fillRect(-4, -8, 8, 16); c.fillStyle = '#d8dce0'; c.fillRect(-4, -8, 8, 3); }
      else if (k === 2) { c.fillStyle = '#f0a0a8'; c.fillRect(-8, -11, 16, 22); c.fillStyle = 'rgba(80,20,30,.7)'; for (let q = 0; q < 4; q++) c.fillRect(-6, -8 + q * 5, 12, 1.5); } // detention slips are pink
      else if (k === 3) { c.fillStyle = pick(['#ff8a1a', '#c4161c', '#3ab0d8']); c.fillRect(-8, -6, 16, 12); c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(-6, -3, 12, 4); }
      else { c.fillStyle = pick(['#f4f0e4', '#e4e0d0']); c.beginPath(); c.arc(0, 0, rnd(4, 9), 0, 7); c.fill(); } c.restore(); } };
    bit(w * .52, h * .27, 150); bit(w * .4, h * .66, 170);
  });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(8, len).rotateX(-Math.PI / 2), new THREE.MeshToonMaterial({ map: flat, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); fm.position.set(x + 4.2, .02, mid); fm.receiveShadow = true; g.add(fm);
  // the can on its side, the lid gone rolling, and one still standing (full)
  { const c = P.trashCan(g, x + 4.6, z0 + 4.4), q = new CANNON.Quaternion(); q.setFromEuler(Math.PI / 2, 0, .7); c.body.quaternion.copy(q); c.body.position.y = .36; c.body.sleep(); }
  P.trashCan(g, x + 1.2, z0 + 1.4);
  couch(g, x + 1.1, mid - .5, Math.PI / 2); cooler(g, x + 3, mid - .4, .3, '#2f6fb0'); boombox(g, x + .7, mid + 1.7, Math.PI / 2 - .15);
  [[2.7, 1.5, .4, '#2f6fb0'], [3.9, .8, 1.1, '#c4161c'], [3.6, -1.6, .2, '#e8a020'], [.6, 3, 0, '#3a8a4a']].forEach(([dx, dz, y, c]) => milkCrate(g, x + dx, mid + dz, y, c));
  campChair(g, x + 2.6, mid - 2.4, .9, '#3a3a40'); P.tireStack(g, x + 1, z1 - 1.6, 3); skateboard(g, x + 5, mid + 2.8, .8);
  // the skate ramp, a slope each way: a bump for a truck coming round the back
  for (const [dz, yaw] of [[-3, Math.PI], [-6.2, 0]]) rampAt(g, x + 6.5, 0, z1 + dz, yaw, 3.2, 3, .5, surf('boards'), { sides: toon('#8a6a44') });
  // on the wall: the principal's yearbook photo with darts in it, and the sign everyone ignores
  const wall = (w, h, y, z, t) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon('#fff', { map: t, })); m.position.set(x + .09, y, z); m.rotation.y = Math.PI / 2; g.add(m); };
  wall(1, 1.2, 1.9, mid + 3, paint(160, 192, (c, w, h) => { c.fillStyle = '#e8e0cc'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a94a8'; c.fillRect(12, 12, w - 24, 136); c.fillStyle = '#3a3a48'; c.beginPath(); c.ellipse(80, 150, 48, 30, 0, Math.PI, 0); c.fill(); c.fillStyle = '#ffd8b0'; c.beginPath(); c.ellipse(80, 84, 30, 38, 0, 0, 7); c.fill();
    c.fillStyle = '#4a2a1a'; c.fillRect(58, 96, 44, 9); c.fillStyle = '#111'; c.fillRect(64, 74, 7, 7); c.fillRect(90, 74, 7, 7); words(c, 'MR. TALLOWS', 80, 170, 17, '#3a2a20', null, 'Rubik, Arial', 800);
    c.strokeStyle = 'rgba(196,22,28,.8)'; c.lineWidth = 3; for (const r of [22, 46]) { c.beginPath(); c.arc(80, 84, r, 0, 7); c.stroke(); } for (const [a, b] of [[84, 58], [60, 106], [112, 92]]) { c.fillStyle = '#ffd21a'; c.fillRect(a - 3, b - 3, 7, 7); c.fillStyle = '#111'; c.fillRect(a - 1, b, 3, 12); } }));
  wall(1.7, 1, 2.6, z0 + 2.4, paint(256, 150, (c, w, h) => { c.fillStyle = '#f4f0e4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7a1d2e'; c.lineWidth = 6; c.strokeRect(5, 5, w - 10, h - 10); words(c, 'NO LOITERING', w / 2, 52, 28, '#7a1d2e', null, 'Rubik, Arial', 900); words(c, 'THIS MEANS YOU, KYLE', w / 2, 96, 17, '#333', null, 'Rubik, Arial', 800); grime(c, w, h, 260, .3); }));
  // one tired security light over the couch, so there's something to see at night
  const box = new THREE.Mesh(new Box(.3, .35, .5), toon('#3a3d42')); box.position.set(x + .2, 5.2, mid); g.add(box);
  const lamp = new THREE.Mesh(new Box(.12, .2, .42), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(2.4) })); lamp.position.set(x + .4, 5.1, mid); g.add(lamp);
}
