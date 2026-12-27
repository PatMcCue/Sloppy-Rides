// The railyard's trackwork: one main line with a train on it, sidings that branch off through switches, buffer stops where they
// end, and gates in the fence that swing open when the train is due. All the track in the yard is three draws, however many bends.
import * as THREE from 'three';
import { Box, Cyl } from '../shape.js';
import { toon, paint, addOutline } from '../kit.js';
import { snapOff } from '../props.js';
import { sfx } from '../fx.js';
import { V, fenceMat } from './lkit.js';

const rnd = (a, b) => a + Math.random() * (b - a);
// A track is a start, a heading (0 = +x, positive turns toward +z) and a list of steps: a length to run straight, or [radius, degrees] to bend.
export function trackPath(x, z, deg, steps) {
  const pts = [[x, z]]; let a = deg * Math.PI / 180;
  for (const s of steps) {
    if (Array.isArray(s)) { const [r, d] = s, n = Math.ceil(Math.abs(d) / 5), da = d * Math.PI / 180 / n, ch = 2 * r * Math.sin(Math.abs(da) / 2); for (let i = 0; i < n; i++) { a += da / 2; x += Math.cos(a) * ch; z += Math.sin(a) * ch; a += da / 2; pts.push([x, z]); } }
    else { x += Math.cos(a) * s; z += Math.sin(a) * s; pts.push([x, z]); }
  }
  return pts;
}
export function layTracks(g, paths) {
  const bal = paint(256, 64, (c, w, h) => { c.fillStyle = '#6d665e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const t = 70 + Math.random() * 70; c.fillStyle = `rgb(${t},${t - 6},${t - 12})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } });
  bal.wrapS = bal.wrapT = THREE.RepeatWrapping;
  const strips = { bed: { p: [], n: [], u: [], i: [] }, rail: { p: [], n: [], u: [], i: [] } }, ties = [];
  // the outline of one rail or the bed, swept along the path: cross-section points are [sideways, up], left to right
  const sweep = (S, pts, dirs, along, prof) => { for (let k = 0; k < prof.length - 1; k++) {
    const [s0, y0] = prof[k], [s1, y1] = prof[k + 1], l = Math.hypot(s1 - s0, y1 - y0), ns = -(y1 - y0) / l, ny = (s1 - s0) / l, base = S.p.length / 3;
    pts.forEach(([x, z], i) => { const [dx, dz] = dirs[i]; for (const [s, y, v] of [[s0, y0, 0], [s1, y1, 1]]) { S.p.push(x - dz * s, y, z + dx * s); S.n.push(-dz * ns, ny, dx * ns); S.u.push(along[i] / 4, v); } if (i) { const o = base + i * 2; S.i.push(o - 2, o - 1, o, o - 1, o + 1, o); } }); } };
  paths.forEach((pts, t) => {
    const along = [0], dirs = []; for (let i = 1; i < pts.length; i++) along.push(along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); dirs.push([(b[0] - a[0]) / l, (b[1] - a[1]) / l]); });
    const y = .02 + t * .004; sweep(strips.bed, pts, dirs, along, [[-2.2, y], [2.2, y]]);
    for (const s of [-.72, .72]) sweep(strips.rail, pts, dirs, along, [[s - .045, .13], [s - .045, .27], [s + .045, .27], [s + .045, .13]]);
    for (let d = .4, i = 1; d < along.at(-1); d += .75) { while (along[i] < d) i++; const u = (d - along[i - 1]) / (along[i] - along[i - 1]), a = pts[i - 1], b = pts[i]; ties.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, Math.atan2(-(b[1] - a[1]), b[0] - a[0])]); }
  });
  const mesh = (S, mat) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(S.u, 2)); q.setIndex(S.i); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; g.add(m); return m; };
  mesh(strips.bed, toon('#fff', { map: bal })); mesh(strips.rail, new THREE.MeshStandardMaterial({ color: '#8a8580', metalness: .8, roughness: .35 }));
  const sl = new THREE.InstancedMesh(new Box(.28, .14, 2.7), toon('#4a3a2c'), ties.length), m4 = new THREE.Matrix4(); ties.forEach(([x, z, a], i) => { m4.makeRotationY(a + rnd(-.03, .03)); m4.setPosition(x, .07, z); sl.setMatrixAt(i, m4); }); sl.receiveShadow = true; g.add(sl);
}

// where a dirt road crosses: planks between and beside the rails, so it reads as a crossing
export function plankCrossing(g, x, z, w = 7) {
  const m = toon('#7a6248'); for (const [dz, d] of [[-1.45, 1.2], [0, 1.2], [1.45, 1.2]]) { const p = new THREE.Mesh(new Box(w, .24, d), m); p.position.set(x, .12, z + dz); p.receiveShadow = true; g.add(p); }
}
// the end of a siding: two raked posts, a cross timber and a red board
export function bufferStop(g, x, z, face) { // face: which way (along x) the cars come at it from
  const wood = toon('#4a3a2c'), red = toon('#fff', { map: paint(128, 32, (c, w, h) => { c.fillStyle = '#e8e4da'; c.fillRect(0, 0, w, h); c.fillStyle = '#b8261c'; for (let i = -1; i < 5; i += 2) { c.beginPath(); c.moveTo(i * 32, h); c.lineTo(i * 32 + 32, h); c.lineTo(i * 32 + 52, 0); c.lineTo(i * 32 + 20, 0); c.fill(); } }) });
  const add = (geo, mat, px, py, pz, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x + px * face, py, z + pz); m.rotation.z = rz * face; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  for (const s of [-.8, .8]) { add(new Box(.28, 1.7, .28), wood, 0, .85, s); add(new Box(.24, 2, .24), wood, -.65, .75, s, -.75); }
  addOutline(add(new Box(.3, .45, 2.5), red, .12, 1.25, 0), .02);
  g.solid(null, [[.5, .85, 1.25]], { pos: V(x - .3 * face, .85, z), quat: new THREE.Quaternion(), userData: { mat: 'pine' } });
}
// the lever that throws a switch, with its target
export function switchStand(g, x, z) {
  const post = new THREE.Mesh(new Cyl(.05, .07, 1.3, 6), toon('#2a2a2e')); post.position.set(x, .65, z);
  const flag = new THREE.Mesh(new Box(.05, .34, .5), toon('#c4161c')); flag.position.set(x, 1.35, z); for (const m of [post, flag]) { m.castShadow = true; g.add(m); }
  snapOff(g, [post, flag], { x, z, r: .5, mat: 'metal', name: 'Switch stand', points: 20 });
}

// A pair of chain-link leaves across the track. They stand open while `due()` says so. Trucks are kept in by the lot's edge, not by these
export function trainGate(g, x, z, tex, due, half = 3.6, signs = ['TRAINS', 'ONLY']) {
  const frame = toon('#8a8a8e'), out = Math.sign(x), leaves = [];
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(new Cyl(.12, .12, 4, 8), frame); post.position.set(x, 2, z + s * half); post.castShadow = true; g.add(post);
    const leaf = new THREE.Group(); leaf.position.set(x, 0, z + s * half);
    const t = tex.clone(); t.repeat.set(half / 3, 1); t.needsUpdate = true; const net = new THREE.Mesh(new THREE.PlaneGeometry(half, 3).rotateY(Math.PI / 2), fenceMat(t, '#bbb')); net.position.set(0, 1.75, -s * half / 2); leaf.add(net);
    for (const y of [.25, 3.25]) { const b = new THREE.Mesh(new Box(.08, .08, half - .1), frame); b.position.set(0, y, -s * half / 2); leaf.add(b); } const e = new THREE.Mesh(new Box(.08, 3, .08), frame); e.position.set(0, 1.75, -s * (half - .1)); leaf.add(e);
    const sign = new THREE.Mesh(new Box(.05, .7, 1.1), toon('#fff', { map: paint(128, 80, (c, w, h) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 5; c.strokeRect(5, 5, w - 10, h - 10); c.fillStyle = '#fff'; c.font = '900 30px Bungee, Impact, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(signs[s * out < 0 ? 0 : 1], w / 2, h / 2 + 2, w - 18); }) })); sign.position.set(0, 1.9, -s * half / 2); leaf.add(sign);
    g.add(leaf); leaves.push([leaf, s]);
  }
  (g.noBake ||= []).push(...leaves.map(l => l[0])); let k = 0;
  (g.tickers ||= []).push(dt => { const to = due() ? 1 : 0; if (k === to) return; if (k === 0 || k === 1) sfx.clank?.(V(x, 1.5, z)); k += Math.max(-dt / 2, Math.min(dt / 2, to - k)); const e = k * k * (3 - 2 * k); for (const [l, s] of leaves) l.rotation.y = -s * out * e * 1.75; });
}
