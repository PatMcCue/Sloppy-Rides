// The railyard's container stacks: a drive you climb instead of a wall you go round (Pat 2026-12-26: "more verticality", then
// "make it more natural"). Somebody has leaned sheets of plywood on a stack two high and three wide, with a stack one high
// and three wide under the sheets to hold them up. Up the plywood, over the gap to the next stack (the prize is there) and off its end back into
// the yard. You drive on bare container roofs; every edge is open, so you can bail out anywhere (ledge.js tips off whoever gets hung up).
//
//   plywood  /[ A 2 high ]  gap  [ B 2 high + prize ] >>> off the end
//        /[1 high]
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, paint, addOutline } from '../kit.js';
import { V, words, grime } from './lkit.js';
import { ledges } from '../ledge.js';

const L = 6.1, W = 2.4, H = 2.6; // one container
const A0 = -45, A1 = A0 + 2 * L, GAP = 4.9, B0 = A1 + GAP, B1 = B0 + 2 * L, Z0 = 20, Z1 = Z0 + 3 * W, LANE = Z0 + 1.5 * W;
const PROP = 2.4, RUN = 2 * (PROP + L), FOOT = A0 - RUN; // the low stack stands a little off the high one, so sheets resting on both their edges lie at a slope trucks can climb
export const STACKS = {
  clear: { x0: FOOT - 14, x1: B1 + 14, z0: Z0 - 1, z1: Z1 + 1 }, // keep loose props out of here: the stacks, the run-up and where you land
  prize: V(B0 + 8.4, 2 * H, LANE), lane: LANE, gap: [A1, B0], end: B1, foot: FOOT,
};

const _f = new CANNON.Vec3(), _n = new CANNON.Vec3();
const LINES = [['#b3221f', 'SLOPPY LINES'], ['#2f6fb0', 'PAN-PACIFIC NOODLE'], ['#1f8a50', 'EL JEFE IMPORTS'], ['#d3992a', 'GRUBCO'], ['#6a4a8a', 'GLAZE & CO']];
const S = 1024, RH = 160; // the sheet: a row per shipping line (long side, then doors), roofs and sheets of plywood below
const CELL = { side: k => [0, k * RH, 640, RH], door: k => [650, k * RH, 252, RH], roof: [0, 812, 500, 200], ply: k => [512 + (k % 2) * 254, 812 + (k >> 1) * 104, 250, 100], timber: [912, 0, 48, 800], dark: [970, 10, 40, 780] };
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
    for (let k = 0; k < 4; k++) { // plywood that has been out in the weather: long wavy grain, knots and patches, a stamp, screw heads, tyre marks up the middle, edges gone grey
      [x, y, w, h] = CELL.ply(k); c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); c.fillStyle = ['#dcbd8a', '#cdb084', '#bba888', '#e2c592'][k]; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 34; i++) { const y0 = Math.random() * h, a = 1 + Math.random() * 5, f = Math.random() * 6; c.strokeStyle = `rgba(120,84,48,${.06 + Math.random() * .14})`; c.lineWidth = .6 + Math.random() * 1.6; c.beginPath(); for (let u = 0; u <= w; u += 14) c.lineTo(u, y0 + Math.sin(u * .022 + f) * a); c.stroke(); }
      for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(74,40,18,.55)'; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 3 + Math.random() * 3, 2 + Math.random() * 1.5, 0, 0, 7); c.fill(); } c.fillStyle = 'rgba(214,172,112,.8)'; c.beginPath(); c.ellipse(40 + Math.random() * 160, 20 + Math.random() * 60, 10, 5, 0, 0, 7); c.fill();
      if (k % 2) { c.globalAlpha = .5; words(c, 'CDX 3/4 EXT', w * .3, h * .3, 13, '#7a2018'); c.globalAlpha = 1; }
      for (const m of [.28, .72]) { const g = c.createLinearGradient(0, h * (m - .16), 0, h * (m + .16)); g.addColorStop(0, 'rgba(30,22,16,0)'); g.addColorStop(.5, 'rgba(30,22,16,.3)'); g.addColorStop(1, 'rgba(30,22,16,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
      c.fillStyle = '#4a4540'; for (let u = 8; u < w; u += 47) for (const v of [6, h - 8]) c.fillRect(u, v, 2.4, 2.4); c.strokeStyle = 'rgba(60,44,32,.6)'; c.lineWidth = 4; c.strokeRect(0, 0, w, h); grime(c, w, h, 160, .18); c.restore();
    }
    [x, y, w, h] = CELL.timber; c.fillStyle = '#8a6a44'; c.fillRect(x, y, w, h); for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(48,28,14,${.08 + Math.random() * .2})`; c.fillRect(x + Math.random() * w, y, 1 + Math.random() * 2, h); }
    [x, y, w, h] = CELL.dark; c.fillStyle = '#1a1512'; c.fillRect(x, y, w, h);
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
  const beam = (p, q, w, h) => { // a timber from p to q (its top middle line), lying in the x-y plane
    const at = (e, k, y) => V(e.x, e.y + y, e.z + k * w / 2); if (p.x > q.x) [p, q] = [q, p];
    quad([at(p, 1, -h), at(q, 1, -h), at(q, 1, 0), at(p, 1, 0)], CELL.timber, 1); quad([at(q, -1, -h), at(p, -1, -h), at(p, -1, 0), at(q, -1, 0)], CELL.timber, 1); quad([at(p, -1, -h), at(p, 1, -h), at(p, 1, 0), at(p, -1, 0)], CELL.timber); };
  const R = (a, b) => a + Math.random() * (b - a);
  // Sheets of plywood on timbers, sloping up along x from (x0, y0) to (x1, y1): three courses of 8 x 4 sheets side by side, each course's foot lying
  // on the one below, none of them quite square. Solid right down to what it stands on; the dark underneath is set back from the edge
  const plywood = (x0, x1, y0, y1) => {
    const run = x1 - x0, rise = y1 - y0, len = Math.hypot(run, rise), ux = run / len, uy = rise / len, at = (d, z, o = 0) => V(x0 + ux * d - uy * o, y0 + uy * d + ux * o, z);
    const rows = Math.max(1, Math.round(len / 2.3)), step = len / rows, cw = (Z1 - Z0) / 6;
    for (let r = rows - 1; r >= 0; r--) for (let c = 0; c < 6; c++) {
      const j = rows > 1 ? 1 : .3, d0 = r * step + (r ? R(-.16, .1) * j : 0), d1 = (r + 1) * step + R(.02, .16) * j, zc = Z0 + (c + .5) * cw, t = R(-.03, .03) * j, hz = cw / 2 - .012, lo = .055 + (r % 2) * .004, up = lo - .03 + R(0, .012), k = Math.floor(R(0, 4)), T = .03;
      const p = [at(d0, zc + hz - t, lo), at(d1, zc + hz + t, up), at(d1, zc - hz + t, up), at(d0, zc - hz - t, lo)], q = p.map(v => V(v.x + uy * T, v.y - ux * T, v.z));
      quad(p, CELL.ply(k), Math.random() < .5 ? 0 : 2); quad([q[0], q[1], p[1], p[0]], CELL.timber, 1); quad([q[2], q[3], p[3], p[2]], CELL.timber, 1); quad([q[3], q[0], p[0], p[3]], CELL.timber, 1); quad([q[1], q[2], p[2], p[1]], CELL.timber, 1);
    }
    for (let i = 0; i < 4; i++) { const z = Z0 + .12 + i * (Z1 - Z0 - .24) / 3; beam(at(.25, z), at(len - .02, z), .1, Math.min(.2, rise * .4)); }
    for (const [z, f] of [[Z0 + .45, -1], [Z1 - .45, 1]]) { const p = [V(x0 + .4, y0, z), V(x1, y0, z), at(len, z, -.03), V(x0 + .4, y0 + rise * .4 / run, z)]; quad(f > 0 ? p : [p[1], p[0], p[3], p[2]], CELL.dark); }
    quad([V(x1, y0, Z1 - .45), V(x1, y0, Z0 + .45), V(x1, y1 - .02, Z0 + .45), V(x1, y1 - .02, Z1 - .45)], CELL.dark);
    const hl = run / 2, hw = (Z1 - Z0) / 2;
    g.convex([[-hw, 0, -hl], [hw, 0, -hl], [hw, 0, hl], [-hw, 0, hl], [hw, rise, hl], [-hw, rise, hl]], [[0, 1, 2, 3], [3, 2, 4, 5], [0, 5, 4, 1], [0, 3, 5], [1, 4, 2]], V((x0 + x1) / 2, y0, LANE), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI / 2), { ramp: true, mat: 'pine' }).material = steel;
  };
  const pallets = (x, z, y, n) => { for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) beam(V(x - .6, y + .15 * (i + 1), z - .5 + k * .5), V(x + .6, y + .15 * (i + 1), z - .5 + k * .5), .16, .12); };

  // the low stack that props the sheets up, the two high ones, and the plywood
  stack(A0 - PROP - L, A0 - PROP, Z0, Z1); stack(A0, A1, Z0, Z1); stack(A0, A1, Z0, Z1, H); stack(B0, B1, Z0, Z1); stack(B0, B1, Z0, Z1, H);
  wall(A0, A1, Z0, Z1, 2 * H); wall(B0, B1, Z0, Z1, 2 * H);
  plywood(FOOT, A0, 0, 2 * H);
  // the lips you jump from: more sheets, propped on pallets. The first one steepens in two goes, so no nose digs in
  const T = 2 * H; plywood(A1 - 5, A1 - 2.6, T, T + .3); wall(A1 - 2.6, A1, Z0, Z1, .3, T); plywood(A1 - 2.6, A1, T + .3, T + .95); plywood(B1 - 3, B1, T, T + .5);
  for (const z of [Z0 + .7, LANE, Z1 - .7]) { pallets(A1 - .62, z, T, 5); pallets(B1 - .62, z, T, 2); }
  for (const [z, f] of [[Z0 + .45, -1], [Z1 - .45, 1]]) { const p = [V(A1 - 2.6, T, z), V(A1, T, z), V(A1, T + .3, z), V(A1 - 2.6, T + .3, z)]; quad(f > 0 ? p : [p[1], p[0], p[3], p[2]], CELL.dark); }
  // timber cribs under the lower half of the sheets
  for (const [x, n] of [[FOOT + 3.2, 5], [FOOT + 6.2, 11]]) for (const z of [Z0 + .5, Z1 - .5]) for (let i = 0; i < n; i++) beam(V(x - .5, .16 * (i + 1), z), V(x + .5, .16 * (i + 1), z), i % 2 ? .3 : .7, .15);
  ledges(g);
  // short of the gap: a truck stood on its nose between the two stacks is tipped out the open side instead of hanging there
  // and in the air off a lip a slow truck's nose is held up, or it lands standing on its bumper
  g.tickers.push(dt => { for (const t of g.trucks) { const b = t.body, p = b.position;
    if (!t.dead && p.x > B0 - .6 && p.x < B0 + 2.8 && p.y > T + .2 && p.y < T + 1.1 && p.z > Z0 && p.z < Z1 && b.velocity.x > 4 && b.velocity.y < 2) b.velocity.y = 2; // front wheels made it: the back ones are lifted over the edge
    if (t.dead || t.contacts || p.y < 2 || p.x < A1 - 2 || p.x > B1 + 9 || p.z < Z0 - 1 || p.z > Z1 + 1 || p.x > B0 && p.x < B1 - 2 || b.velocity.x < 5) continue;
    b.quaternion.vmult(_n.set(0, 0, 1), _f); const lo = p.x < B0 ? .12 : -.08; if (_f.x < .5 || _f.y > lo) continue; const w = b.angularVelocity, k = Math.min(1, dt * 7); w.z += ((lo - _f.y) * 3.2 - w.z) * k; } });
  g.tickers.push(dt => { for (const t of g.trucks) { const b = t.body, p = b.position; if (t.dead || p.x < A1 || p.x > B0 || p.z < Z0 || p.z > Z1 || b.velocity.length() > 3 || p.y < 1.5 && Math.abs(b.quaternion.vmult(_n.set(0, 0, 1), _f).x) < .6) { t.gapT = 0; continue; }
    if ((t.gapT = (t.gapT || 0) + dt) < .5) continue; t.gapT = 0; b.wakeUp(); b.velocity.set(0, 1.5, p.z > LANE - 1.5 ? 9 : -9); } });

  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
  const tex = sheet(); tex.anisotropy = 8; const m = new THREE.Mesh(geo, toon('#fff', { map: tex })); m.castShadow = m.receiveShadow = true; m.name = 'containers'; addOutline(m, .035); g.add(m);

  // how rivals get about up here (bot.js): 0 ground, 1 the plywood and stack A, 2 stack B. Coming down needs no route, they just
  // drive off at whoever they're after. At the careful speed they keep on a route (11 m/s) every truck still clears the gap.
  g.floorOf = p => p.z < Z0 - .6 || p.z > Z1 + .6 || p.y < T - .4 ? 0 : p.x > B0 - 1.5 && p.x < B1 + 1 ? 2 : p.x > A0 - 1 && p.x < A1 + 1 ? 1 : 0;
  // `mid` = the run-up and the ramp: driven in order, never a place to join (they'd head for the foot straight through the stacks)
  const mid = v => Object.assign(v, { mid: true }), up = [V(-73, 0, -1), V(-66, 0, 41), V(-78, 0, 42), V(-87, 0, 33), mid(V(FOOT - 13, 0, LANE)), mid(V(FOOT + 3, .9, LANE)), mid(V(A0 - 8, 2.8, LANE)), mid(V(A0 - 3, 4.3, LANE)), V(A0 + 3, T, LANE)], over = [V(A1 - 3, T, LANE), V(B0 + 6, T, LANE)];
  g.routes = { '0>1': up, '0>2': [...up, ...over], '1>2': over };
  return m;
}
