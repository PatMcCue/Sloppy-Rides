// The railyard's container stacks: a drive you climb instead of a wall you go round (Pat 2026-12-26: "more verticality").
// West along the road and up a ramp onto the first tier, swing round, up a second ramp, over the gap between two high stacks
// (the prize is on the far one) and off its end back into the yard. A guard rail leads you round the turn; every other edge is
// open, so you can bail out anywhere (ledge.js tips off whoever gets hung up), and what's between the parts is either filled in or a proper truck's width.
//
//      z 17.8  ############ ramp 2 >>>  [ A high ]  gap  [ B high + prize ] >>> off the end
//              # first    # filled in
//      z 44    #   tier   # <<< ramp 1 (from the road)
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, paint, addOutline } from '../kit.js';
import { V, words, grime } from './lkit.js';
import { ledges } from '../ledge.js';

const L = 6.1, W = 2.4, H = 2.6; // one container
const X0 = -87.6, Z0 = 17.8, GAP = 5.6;
const X = i => X0 + i * L, Z = i => Z0 + i * W;
const A1 = X(6), B0 = A1 + GAP, B1 = B0 + 2 * L, LANE = Z(1.5), RAMP = Z(9.4), TOP = Z(11); // the ramp is wide and its far side is the line to take: a truck needs a good 18 m to come about
export const STACKS = {
  clear: { x0: X0 - 1, x1: B1 + 1, z0: Z0 - 1, z1: TOP + 1 }, // keep loose props out of here
  prize: V(B0 + 8.4, 2 * H, LANE), lane: LANE, gap: [A1, B0], end: B1,
};

const LINES = [['#b3221f', 'SLOPPY LINES'], ['#2f6fb0', 'PAN-PACIFIC NOODLE'], ['#1f8a50', 'EL JEFE IMPORTS'], ['#d3992a', 'GRUBCO'], ['#6a4a8a', 'GLAZE & CO']];
const S = 1024, RH = 160; // the sheet: a row per shipping line (long side, then doors), roofs and deck plate below
const CELL = { side: k => [0, k * RH, 640, RH], door: k => [650, k * RH, 252, RH], roof: [0, 812, 500, 200], plate: [512, 812, 200, 200], chev: [724, 812, 200, 200], tape: [912, 0, 100, 800], steel: [936, 812, 80, 200] };
function sheet() {
  return paint(S, S, c => {
    const wash = (x, y, w, h, n) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y);
      for (let i = 0; i < n; i++) { const px = Math.random() * w, g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(86,44,18,.4)'); g.addColorStop(1, 'rgba(86,44,18,0)'); c.fillStyle = g; c.fillRect(px, 0, 1 + Math.random() * 4, h * (.2 + Math.random() * .7)); }
      for (let i = 0; i < n / 2; i++) { c.fillStyle = `rgba(${105 + Math.random() * 45},${48 + Math.random() * 22},18,${.2 + Math.random() * .35})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() < .6 ? h - Math.random() * 18 : Math.random() * h, 2 + Math.random() * 12, 1 + Math.random() * 4, 0, 0, 7); c.fill(); }
      grime(c, w, h, n * 6, .2); c.restore(); };
    const castings = (x, y, w, h) => { c.fillStyle = 'rgba(20,18,18,.5)'; c.fillRect(x, y, w, 6); c.fillRect(x, y + h - 9, w, 9); for (const cx of [x, x + w - 14]) { c.fillRect(cx + (cx === x ? 10 : 0), y, 4, h); for (const cy of [y, y + h - 14]) { c.fillStyle = '#3a3836'; c.fillRect(cx, cy, 14, 14); c.fillStyle = '#0c0b0b'; c.fillRect(cx + 4, cy + 4, 6, 6); } c.fillStyle = 'rgba(20,18,18,.5)'; } };
    const ribs = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { const s = w / n, a = x + i * s, g = c.createLinearGradient(a, 0, a + s, 0); g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(.3, 'rgba(255,255,255,.1)'); g.addColorStop(.42, 'rgba(0,0,0,.34)'); g.addColorStop(.72, 'rgba(0,0,0,.26)'); g.addColorStop(.86, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,.14)'); c.fillStyle = g; c.fillRect(a, y, s + .5, h); } };
    LINES.forEach(([col, name], k) => {
      let [x, y, w, h] = CELL.side(k); c.fillStyle = col; c.fillRect(x, y, w, h); ribs(x, y, w, h, 30);
      words(c, name, x + w / 2, y + h * .43, name.length > 14 ? 42 : 52, 'rgba(255,255,255,.88)');
      c.font = '700 13px Rubik, Arial'; c.textAlign = 'left'; c.fillStyle = 'rgba(255,255,255,.75)'; c.fillText(`SRFU 4480${k}7 ${k}`, x + w - 150, y + 24); c.fillText('MAX GROSS 30,480 KG', x + 24, y + h - 24); wash(x, y, w, h, 60); castings(x, y, w, h);
      [x, y, w, h] = CELL.door(k); c.fillStyle = col; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 5; i++) c.fillRect(x + 8, y + 16 + i * 28, w - 16, 9);
      c.fillStyle = 'rgba(10,8,8,.7)'; c.fillRect(x + w / 2 - 2, y, 4, h); for (const u of [.14, .37, .63, .86]) { c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x + w * u + 2, y + 4, 5, h - 8); c.fillStyle = '#c9c6be'; c.fillRect(x + w * u - 2, y + 4, 5, h - 8); c.fillStyle = '#6e6a64'; c.fillRect(x + w * u - 6, y + h * .6, 22, 6); }
      wash(x, y, w, h, 24); castings(x, y, w, h);
    });
    let [x, y, w, h] = CELL.roof; c.fillStyle = '#6f6a62'; c.fillRect(x, y, w, h); ribs(x, y, w, h, 22); // scuffed grey roofs: what colour there was went with the tyres
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(24,20,18,${.06 + Math.random() * .12})`; c.fillRect(x, y + Math.random() * h, w, 4 + Math.random() * 12); } wash(x, y, w, h, 50); castings(x, y, w, h);
    const plate = (x, y, w, h, base) => { c.fillStyle = base; c.fillRect(x, y, w, h); for (let r = 0; r < 20; r++) for (let q = 0; q < 20; q++) { c.save(); c.translate(x + (q + .5) * w / 20, y + (r + .5) * h / 20); c.rotate((r + q) % 2 ? .8 : -.8); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(-3, -1.2, 6, 1.6); c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(-3, .5, 6, 1.2); c.restore(); } };
    [x, y, w, h] = CELL.plate; plate(x, y, w, h, '#77736c'); wash(x, y, w, h, 14);
    [x, y, w, h] = CELL.chev; plate(x, y, w, h, '#5d5a56'); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.lineWidth = 26; c.strokeStyle = 'rgba(244,190,40,.92)'; for (const d of [60, 160]) { c.beginPath(); c.moveTo(x + 18, y + d + 44); c.lineTo(x + w / 2, y + d - 18); c.lineTo(x + w - 18, y + d + 44); c.stroke(); } c.restore(); wash(x, y, w, h, 10);
    [x, y, w, h] = CELL.tape; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.fillStyle = '#f0b91e'; c.fillRect(x, y, w, h); c.fillStyle = '#1b1a1a'; for (let d = -100; d < h; d += 80) { c.beginPath(); c.moveTo(x, y + d); c.lineTo(x + w, y + d + 60); c.lineTo(x + w, y + d + 100); c.lineTo(x, y + d + 40); c.fill(); } c.restore();
    [x, y, w, h] = CELL.steel; c.fillStyle = '#4c4a4a'; c.fillRect(x, y, w, h); wash(x, y, w, h, 8);
  });
}

// Everything is one mesh over one sheet: quads given by their four corners (seen from outside, bottom left first, anticlockwise)
export function containerStacks(g) {
  const P = [], N = [], U = [], I = [], a = V(0, 0, 0), b = V(0, 0, 0), n = V(0, 0, 0);
  const quad = (pts, [x, y, w, h], turn = 0) => {
    const k = P.length / 3; n.crossVectors(a.subVectors(pts[1], pts[0]), b.subVectors(pts[2], pts[0])).normalize();
    const uv = [[x + 1, y + h - 1], [x + w - 1, y + h - 1], [x + w - 1, y + 1], [x + 1, y + 1]];
    pts.forEach((p, i) => { P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z); const [u, v] = uv[(i + turn) % 4]; U.push(u / S, 1 - v / S); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const IN = .035; let last = -1;
  const can = (x0, y0, z0) => { // one container, a finger's width in from its neighbours
    let k; do k = Math.floor(Math.random() * LINES.length); while (k === last); last = k;
    const x1 = x0 + L - IN, z1 = z0 + W - IN, y1 = y0 + H; x0 += IN; z0 += IN;
    quad([V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)], CELL.side(k)); quad([V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0)], CELL.side(k));
    quad([V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1)], CELL.door(k)); quad([V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0)], CELL.door(k));
    quad([V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0)], CELL.roof);
  };
  const stack = (x0, x1, z0, z1, y = 0) => { for (let x = x0; x < x1 - .1; x += L) for (let z = z0; z < z1 - .1; z += W) can(x, y, z); };
  // bare steel: cannon's friction is far too strong on anything resting on a flat top, so a nose or belly touching down up here
  // stopped a truck dead. Tyres are rays and don't use this
  const steel = new CANNON.Material('steel deck'); g.W.addContactMaterial(new CANNON.ContactMaterial(steel, g.mats.chassis, { friction: .006, restitution: .05 }));
  const wall = (x0, x1, z0, z1, h, y = 0) => g.solid(null, [[(x1 - x0) / 2, h / 2, (z1 - z0) / 2]], { pos: V((x0 + x1) / 2, y + h / 2, (z0 + z1) / 2), quat: new THREE.Quaternion(), material: steel, userData: { mat: 'metal' } });
  // a steel ramp along x from (x0, y0) up to (x1, y0 + h): plate with chevrons, taped edges, solid right down to what it stands on
  const ramp = (x0, x1, z0, z1, y0, h, cells) => {
    const up = Math.sign(x1 - x0), at = (t, z, o = 0) => V(x0 + (x1 - x0) * t, y0 + h * t + o, z), q = (p, cell, turn) => quad(up > 0 ? p : [p[1], p[0], p[3], p[2]], cell, turn);
    cells.forEach((cell, i) => { const t0 = i / cells.length, t1 = (i + 1) / cells.length; q([at(t0, z1), at(t1, z1), at(t1, z0), at(t0, z0)], cell, up > 0 ? 3 : 1); });
    for (const [z, s] of [[z0, 1], [z1, -1]]) { const w = .32 * s; q(s > 0 ? [at(0, z + w, .015), at(1, z + w, .015), at(1, z, .015), at(0, z, .015)] : [at(0, z, .015), at(1, z, .015), at(1, z + w, .015), at(0, z + w, .015)], CELL.tape, 1); }
    const foot = z => V(x1, y0, z); q([at(0, z1), foot(z1), at(1, z1), at(1, z1)], CELL.steel); q([foot(z0), at(0, z0), at(0, z0), at(1, z0)], CELL.steel);
    quad(up > 0 ? [foot(z1), foot(z0), at(1, z0), at(1, z1)] : [foot(z0), foot(z1), at(1, z1), at(1, z0)], CELL.steel);
    const hl = Math.abs(x1 - x0) / 2, hw = (z1 - z0) / 2;
    g.convex([[-hw, 0, -hl], [hw, 0, -hl], [hw, 0, hl], [-hw, 0, hl], [hw, h, hl], [-hw, h, hl]], [[0, 1, 2, 3], [3, 2, 4, 5], [0, 5, 4, 1], [0, 3, 5], [1, 4, 2]], V((x0 + x1) / 2, y0, (z0 + z1) / 2), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), up * Math.PI / 2), { ramp: true, mat: 'metal' }).material = steel;
  };
  const tape = (x0, z0, x1, z1, y) => { // hazard tape flat on a deck; the strip runs along the longer side
    const long = Math.abs(z1 - z0) > Math.abs(x1 - x0); quad([V(x0, y + .02, z1), V(x1, y + .02, z1), V(x1, y + .02, z0), V(x0, y + .02, z0)], CELL.tape, long ? 0 : 1); };

  // first tier: the turning floor, the infill beside the ramp, the footing of the high lane
  stack(X(0), X(3), Z(0), TOP); stack(X(3), X(5), Z(3), Z(5)); stack(X(3), X(6), Z(0), Z(3)); stack(B0, B1, Z(0), Z(3));
  wall(X(0), X(3), Z(0), TOP, H); wall(X(3), X(5), Z(3), Z(5), H); wall(X(3), X(4), Z(0), Z(3), H);
  ramp(X(5), X(3), Z(5), TOP, 0, H, [CELL.chev, CELL.chev]);
  const kick = (x, len, h, y = 0) => { if (y) block(x, len, y); ramp(x, x + len, Z(0), Z(3), 2 * H + y, h, [CELL.chev]); }; // the lips you jump from: the first one steepens in two goes, so no nose digs in
  const block = (x, len, y) => { wall(x, x + len, Z(0), Z(3), y, 2 * H); for (const [z, f] of [[Z(3), 1], [Z(0), -1]]) { const p = [V(x, 2 * H, z), V(x + len, 2 * H, z), V(x + len, 2 * H + y, z), V(x, 2 * H + y, z)]; quad(f > 0 ? p : [p[1], p[0], p[3], p[2]], CELL.steel); } quad([V(x + len, 2 * H, Z(3)), V(x + len, 2 * H, Z(0)), V(x + len, 2 * H + y, Z(0)), V(x + len, 2 * H + y, Z(3))], CELL.steel); };
  // second tier: ramp 2, stack A with its kicker, stack B
  stack(X(4), X(6), Z(0), Z(3), H); stack(B0, B1, Z(0), Z(3), H);
  wall(X(4), A1, Z(0), Z(3), 2 * H); wall(B0, B1, Z(0), Z(3), 2 * H);
  ramp(X(2), X(4), Z(0), Z(3), H, H, [CELL.chev, CELL.plate, CELL.plate, CELL.chev]);
  kick(A1 - 5, 2.4, .3); kick(A1 - 2.6, 2.6, .65, .3); kick(B1 - 3, 3, .5);
  // the guard rail round the outside of the turn: tall enough that a bumper slides along it (glance.js) and cut across the corner
  const rail = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, nx = -uz * .14, nz = ux * .14, at = (d, s, y) => V(x0 + ux * d + nx * s, H + y, z0 + uz * d + nz * s);
    const slab = (a, e, y0, y1, k, cell, turn) => { quad([at(a, k, y0), at(e, k, y0), at(e, k, y1), at(a, k, y1)], cell, turn); quad([at(e, -k, y0), at(a, -k, y0), at(a, -k, y1), at(e, -k, y1)], cell, turn); quad([at(a, k, y1), at(e, k, y1), at(e, -k, y1), at(a, -k, y1)], cell, turn); quad([at(e, k, y0), at(e, -k, y0), at(e, -k, y1), at(e, k, y1)], cell); quad([at(a, -k, y0), at(a, k, y0), at(a, k, y1), at(a, -k, y1)], cell); };
    slab(0, len, .55, 1, 1, CELL.tape, 1); slab(0, len, 1.12, 1.3, .7, CELL.steel); for (let i = 0, n = Math.ceil(len / 2.4); i <= n; i++) { const d = Math.max(.1, Math.min(len - .1, len * i / n)); slab(d - .09, d + .09, 0, 1.3, .6, CELL.steel); }
    g.solid(null, [[len / 2, .7, .14]], { pos: V((x0 + x1) / 2, H + .7, (z0 + z1) / 2), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.atan2(-uz, ux)), userData: { mat: 'metal' } });
  };
  rail(X(0) + .2, Z(9), X(0) + .2, Z(3)); rail(X(0) + .2, Z(3), X(1) + 1, Z(0) + .2); rail(X(1) + 1, Z(0) + .2, X(2) + 2, Z(0) + .2);
  ledges(g);
  // tape along the drops you'd rather see coming
  for (const [x0, x1] of [[X(4), A1 - 5], [B0, B1 - 3]]) for (const z of [Z(0), Z(3) - .32]) tape(x0, z, x1, z + .32, 2 * H);
  tape(B0, Z(0) + .32, B0 + .32, Z(3) - .32, 2 * H); tape(X(0), TOP - .32, X(3), TOP, H);

  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const tex = sheet(); tex.anisotropy = 8; const m = new THREE.Mesh(geo, toon('#fff', { map: tex })); m.castShadow = m.receiveShadow = true; m.name = 'containers'; addOutline(m, .035); g.add(m);

  // how rivals get about up here (bot.js): 0 ground, 1 first tier, 2 stack A and the ramp to it, 3 stack B. Coming down needs no
  // route, they just drive off at whoever they're after. At the careful speed they keep on a route (11 m/s) every truck still clears the gap.
  const inLane = p => p.z > Z(0) - .6 && p.z < Z(3) + .6;
  g.floorOf = p => p.x < X(0) - 1 || p.x > B1 + 1 || p.z < Z(0) - 1 || p.z > TOP + 1 ? 0 : inLane(p) && p.y > 2 * H - .4 ? (p.x > A1 + 1 ? 3 : 2) : p.y > H + .1 && p.x < X(5) ? 1 : 0;
  const up1 = [V(X(5) + 13, 0, RAMP), V(X(5) + 3, 0, RAMP), V(X(4), 1.7, RAMP), V(X(3) - 2, H, RAMP)], up2 = [V(-75.5, H, RAMP), V(-82.1, H, 37.4), V(-84.6, H, 31), V(-82, H, 24.6), V(X(2) - 1, H, LANE + .3), V(X(3), 1.5 * H, LANE), V(X(4) + 1, 2 * H, LANE)], over = [V(A1 - 3, 2 * H, LANE), V(B0 + 6, 2 * H, LANE)];
  g.routeDrop = 1.3; // fallen off the ramp: go round to its foot again
  g.routes = { '0>1': up1, '0>2': [...up1, ...up2], '0>3': [...up1, ...up2, ...over], '1>2': up2, '1>3': [...up2, ...over], '2>3': over };
  return m;
}
