// Street vendor carts: the stainless-steel kind that parks at every park gate in a big city, with a striped
// umbrella, a steam table, a push bar and two big spoked wheels. Central Spork has four (hot dogs, roasted nuts,
// pretzels, soft serve). A truck doesn't stop for one: the cart bursts (`fragile`), the truck keeps nearly all its
// speed, and the stock goes everywhere: hot dogs, nuts and the little paper cones they come in, pretzels, wafer
// cones, napkins, soda cans, and the ketchup and mustard bottles, which squirt as they tumble and leave splats.
//
// Cheap on purpose: the flying food is one pooled sim (Spill) with a fixed-cap InstancedMesh per kind, oldest
// recycled, no physics bodies; everything lies where it lands for a few seconds and shrinks away like the debris.
// Only the umbrella and the lids are real debris bodies. The pools are made when the level builds, so no shader
// compiles mid-match.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Box, Cyl, Ball, Cone } from './shape.js';
import { toon, chrome, paint, addOutline } from './kit.js';
import { Breakable } from './props.js';
import { groundY } from './dressing.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const TX = {};
const tex = (k, w, h, fn) => TX[k] || (TX[k] = paint(w, h, fn));
const shadowAll = o => o.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; });
function words(c, text, x, y, size, color, stroke, font = 'Bungee, Impact, sans-serif') {
  c.font = `900 ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (stroke) { c.lineWidth = size * .14; c.strokeStyle = stroke; c.lineJoin = 'round'; c.strokeText(text, x, y); }
  c.fillStyle = color; c.fillText(text, x, y);
}
const grime = (c, w, h, n = 300, a = .14) => { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(40,30,20,${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1 + Math.random() * 3); } };

// ---------- materials ----------
// brushed stainless: fine vertical streaks, a darker band where hands and knees have been, a few drip stains
const steelTex = () => tex('steel', 256, 256, (c, w, h) => {
  c.fillStyle = '#c4c8cc'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${Math.random() < .5 ? '255,255,255' : '70,75,80'},${Math.random() * .12})`; c.fillRect(Math.random() * w, 0, 1, h); }
  const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.75, 'rgba(60,50,40,.05)'); gr.addColorStop(1, 'rgba(60,50,40,.28)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 7; i++) { const x = Math.random() * w, y = Math.random() * h * .5; c.fillStyle = 'rgba(120,80,40,.12)'; c.fillRect(x, y, 2 + Math.random() * 2, 20 + Math.random() * 60); }
  grime(c, w, h, 160, .1);
});
let STEEL, DARK;
const steel = () => STEEL || (STEEL = new THREE.MeshStandardMaterial({ color: '#e8ecf0', map: steelTex(), metalness: .65, roughness: .38 }));
const darkSteel = () => DARK || (DARK = new THREE.MeshStandardMaterial({ color: '#6a6e72', metalness: .6, roughness: .5 }));

// each cart's look and stock
const CARTS = {
  dog: { name: "FRANK'S FRANKS", sub: 'ALL BEEF · ALL DAY · NO QUESTIONS', body: '#c4161c', trim: '#ffd21a', umb: ['#ffd21a', '#c4161c'], label: 'Hot dog cart',
    menu: [['HOT DOG', '3.00'], ['W/ KRAUT', '3.50'], ['W/ ONIONS', '3.50'], ['KNISH', '3.00'], ['SODA', '2.00'], ['WATER', '1.50']], foot: 'WE ARE NOT A BANK',
    says: ['Frank is going to be so upset.', 'Hot dogs! Get your hot dogs! Off the ground!', 'Relish the moment.', 'That was all beef. Now it is all lawn.'] },
  nuts: { name: "SAL'S HOT NUTS", sub: 'HONEY ROASTED · WHILE U WAIT', body: '#7a3a1a', trim: '#f0c050', umb: ['#2a6a3a', '#f4ecd8'], label: 'Nut cart',
    menu: [['CASHEWS', '5.00'], ['ALMONDS', '5.00'], ['PECANS', '5.00'], ['PEANUTS', '3.00'], ['COCONUT', '4.00'], ['SQUIRRELS', 'x2']], foot: 'SQUIRRELS PAY DOUBLE',
    says: ['The squirrels have been waiting years for this.', 'You went nuts.', 'Honey roasted. Truck toasted.', 'Sal had that cart since 1988.'] },
  pretzel: { name: 'KNOT YOUR AVERAGE', sub: 'SOFT PRETZELS · SALT EXTRA', body: '#8a5a2a', trim: '#f4e0a0', umb: ['#1c2f55', '#f4ecd8'], label: 'Pretzel cart',
    menu: [['PRETZEL', '4.00'], ['W/ CHEESE', '5.00'], ['TWO', '7.00'], ['MUSTARD', 'FREE'], ['SALT', '0.25'], ['SODA', '2.00']], foot: 'TWISTED SINCE 1974',
    says: ['That one was knot your average hit.', 'Twisted.', 'Pretzels everywhere. Salt in the wound.'] },
  scoop: { name: 'SCOOP DE VILLE', sub: 'SOFT SERVE · HARD TIMES', body: '#2f6fb0', trim: '#ff9ad8', umb: ['#ff7ad0', '#f4ecd8'], label: 'Ice cream cart',
    menu: [['CONE', '3.00'], ['DIP', '3.50'], ['SPRINKLES', '0.50'], ['SUNDAE', '5.00'], ['FLOAT', '4.00'], ['BRAIN FREEZE', 'FREE']], foot: 'NO SAMPLES. NO.',
    says: ['Brain freeze.', 'Soft serve, hard landing.', 'That is a lot of sprinkles.'] },
};

// ---------- the flying food ----------
function hotdogGeo() { // bun, frank and a zigzag of mustard, merged with vertex colours: one draw call for all of them
  const col = (g, c) => { const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = k.r; a[i * 3 + 1] = k.g; a[i * 3 + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const strip = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g; };
  const bun = [-1, 1].map(s => col(strip(new THREE.SphereGeometry(1, 10, 6).scale(.13, .045, .04).translate(0, .01, s * .032)), '#d89a50'));
  const frank = col(strip(new THREE.CapsuleGeometry(.03, .26, 3, 8).rotateZ(Math.PI / 2).translate(0, .035, 0)), '#a8402a');
  const pts = []; for (let i = 0; i <= 12; i++) pts.push(V(-.12 + i * .02, .066, (i % 2 ? 1 : -1) * .014));
  const must = col(strip(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, .006, 4)), '#f0c020');
  return mergeGeometries([...bun, frank, must]);
}
function coneGeo() { // a paper cone, lying on its side along x, open end at +x
  return new THREE.ConeGeometry(.055, .17, 9, 1, true).rotateZ(Math.PI / 2);
}
function napkinGeo() { // a square of paper with a crease down the middle
  const g = new THREE.PlaneGeometry(.24, .24, 2, 2).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, Math.abs(p.getX(i)) < .01 ? .02 : Math.abs(p.getZ(i)) > .1 ? .008 : 0);
  g.computeVertexNormals(); return g;
}
function bottleGeo() { // a squeeze bottle lying along x: body, shoulder, nozzle
  return mergeGeometries([new THREE.CylinderGeometry(.04, .045, .17, 10).rotateZ(Math.PI / 2), new THREE.ConeGeometry(.04, .07, 10).rotateZ(-Math.PI / 2).translate(.12, 0, 0), new THREE.CylinderGeometry(.006, .01, .05, 6).rotateZ(-Math.PI / 2).translate(.17, 0, 0)].map(g => { g = g.toNonIndexed(); g.deleteAttribute('uv'); return g; }));
}
const coneTex = () => tex('nutCone', 128, 64, (c, w, h) => { c.fillStyle = '#f4ecdc'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4161c'; for (let i = 0; i < 6; i++) c.fillRect(i * w / 6, 0, w / 24, h); c.fillStyle = '#7a3a1a'; c.fillRect(0, 0, w, h * .14); grime(c, w, h, 40, .12); });
const waferTex = () => tex('wafer', 64, 64, (c, w, h) => { c.fillStyle = '#d8a050'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a87030'; c.lineWidth = 2; for (let i = -h; i < w + h; i += 9) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i, h); c.lineTo(i + h, 0); c.stroke(); } });

const KINDS = {
  dog: { cap: 60, k: 1.4, geo: hotdogGeo, mat: () => toon('#fff', { vc: true }), y: .03, roll: false },
  nut: { cap: 220, k: 1.25, geo: () => new THREE.IcosahedronGeometry(.032, 0).scale(1.35, .75, 1), mat: () => toon('#fff'), y: .02, roll: true, tint: ['#a8692e', '#c48a48', '#8a5428', '#d8b078', '#6a3a1c'] },
  cone: { cap: 48, k: 1.3, geo: coneGeo, mat: () => toon('#fff', { map: coneTex(), side: THREE.DoubleSide }), y: .05, roll: true },
  wafer: { cap: 24, k: 1.3, geo: () => new THREE.ConeGeometry(.05, .16, 8).rotateZ(Math.PI / 2), mat: () => toon('#fff', { map: waferTex() }), y: .05, roll: true },
  pretzel: { cap: 24, k: 1.3, geo: () => { const g = new THREE.TorusGeometry(.075, .026, 5, 12); g.rotateX(Math.PI / 2); return g; }, mat: () => toon('#9a5a22'), y: .026, roll: false },
  napkin: { cap: 90, geo: napkinGeo, mat: () => toon('#f8f6f0', { side: THREE.DoubleSide }), y: .01, roll: false, paper: true },
  bottle: { cap: 12, k: 1.3, geo: bottleGeo, mat: () => toon('#fff'), y: .045, roll: true },
  can: { cap: 24, k: 1.3, geo: () => new THREE.CylinderGeometry(.033, .033, .12, 10).rotateZ(Math.PI / 2), mat: () => toon('#fff'), y: .033, roll: true, tint: ['#c4161c', '#2f6fb0', '#2f8a4a', '#e8b020', '#f4f4f0'] },
};
const SPLATS = 70;
function splatTex() {
  return tex('condSplat', 128, 128, (c) => {
    const blob = (cx, cy, r, a) => { c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); for (let k = 0; k <= 22; k++) { const t = k / 22 * Math.PI * 2, rr = r * (.75 + .25 * Math.sin(t * 3 + r) * Math.cos(t * 5 - r)); c.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr); } c.fill(); };
    blob(64, 64, 34, .9); blob(60, 60, 14, .5);
    for (let i = 0; i < 8; i++) { const a = Math.random() * 7, d = 36 + Math.random() * 18; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + Math.random() * 5, .9); }
    c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + 50, 64 + rnd(-14, 14)); c.stroke(); // the streak where it squirted
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const PARK = new THREE.Matrix4().makeTranslation(0, -200, 0);

export class Spill {
  constructor(g) {
    this.g = g; this.k = {}; this.splats = []; this.si = 0;
    for (const [name, d] of Object.entries(KINDS)) {
      const geo = d.geo(); if (d.k) geo.scale(d.k, d.k, d.k); // a touch bigger than life so they read at chase-cam distance
      const m = new THREE.InstancedMesh(geo, d.mat(), d.cap);
      for (let i = 0; i < d.cap; i++) m.setColorAt(i, _c.set('#fff'));
      this.prep(m); m.castShadow = true; this.k[name] = { d, m, items: [], ci: 0 };
    }
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(SPLATS), 1).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iAlpha', this.alpha);
    const sm = new THREE.MeshBasicMaterial({ map: splatTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    sm.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iAlpha; varying float vAlpha;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = iAlpha;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
    };
    this.sm = new THREE.InstancedMesh(pg, sm, SPLATS); this.sm.renderOrder = 1; for (let i = 0; i < SPLATS; i++) this.sm.setColorAt(i, _c.set('#fff'));
    this.prep(this.sm);
    (g.tickers || (g.tickers = [])).push(dt => this.update(dt));
  }
  // live from the start (one instance parked far below the floor) so the shaders compile with the level, not mid-match
  prep(m) { m.count = 1; m.setMatrixAt(0, PARK); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData.noBake = true; m.userData.camThrough = true; this.g.S.add(m); }
  get n() { let n = 0; for (const k of Object.values(this.k)) n += k.items.length; return n; }
  // throw one: kind from KINDS, from a world position, at a velocity. o.tint colours it, o.squirt = a condiment colour it sprays while airborne
  spawn(kind, from, vel, o = {}) {
    const K = this.k[kind]; if (!K) return;
    const it = { x: from.x, y: from.y, z: from.z, vx: vel.x, vy: vel.y, vz: vel.z, rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), sx: rnd(-12, 12), sy: rnd(-8, 8), sz: rnd(-12, 12),
      age: 0, life: rnd(6, 9) * (o.life || 1), down: false, ph: rnd(0, 6), squirt: o.squirt, sq: 0, s: o.scale || 1, bounced: 0 };
    if (K.d.paper) { it.sx *= .4; it.sz *= .4; }
    if (K.items.length >= K.d.cap) K.items.shift(); K.items.push(it);
    const tint = o.tint || (K.d.tint ? pick(K.d.tint) : null); it.col = tint ? (TC[tint] || (TC[tint] = new THREE.Color(tint))) : WHITE;
    return it;
  }
  splat(x, z, size, color, life = 9) {
    if (this.g.isWater?.(x, z)) return;
    const s = { x, y: groundY(this.g, x, z) + .03 + (this.si % 9) * .002, z, size, yaw: Math.random() * 7, age: 0, life, col: TC[color] || (TC[color] = new THREE.Color(color)) };
    if (this.splats.length < SPLATS) this.splats.push(s); else this.splats[this.si % SPLATS] = s;
    this.si++;
  }
  update(dt) {
    const g = this.g, fx = g.fx;
    for (const K of Object.values(this.k)) {
      const d = K.d, L = K.items; if (!L.length && K.m.count === 1) continue;
      for (let i = L.length - 1; i >= 0; i--) {
        const it = L[i]; it.age += dt; if (it.age >= it.life) { L.splice(i, 1); continue; }
        if (it.down) continue;
        if (d.paper) { // napkins: catch the air, drift and flutter down
          const dr = Math.max(0, 1 - 2.4 * dt); it.vx *= dr; it.vz *= dr; it.vy = Math.max(it.vy - 4 * dt, -1.6);
          it.vx += Math.sin(it.age * 5 + it.ph) * 5 * dt; it.vz += Math.cos(it.age * 4 + it.ph) * 5 * dt;
          it.rx = Math.sin(it.age * 6 + it.ph) * .9; it.rz = Math.cos(it.age * 5 + it.ph) * .9; it.ry += it.sy * dt;
        } else {
          it.vy -= 15 * dt; const dr = Math.max(0, 1 - .4 * dt); it.vx *= dr; it.vz *= dr;
          it.rx += it.sx * dt; it.ry += it.sy * dt; it.rz += it.sz * dt;
        }
        it.x += it.vx * dt; it.y += it.vy * dt; it.z += it.vz * dt;
        // a squeeze bottle squirts as it tumbles: a stream of drops out of the nozzle, a splat where it lands
        if (it.squirt && it.sq < .9) { it.sq += dt; if (Math.random() < .8) fx.emit('sauce', _p.set(it.x, it.y, it.z), { vel: _s.set(it.vx * .4 + rnd(-2, 2), it.vy * .3 + rnd(0, 2.5), it.vz * .4 + rnd(-2, 2)), size: rnd(.07, .13), grow: .2, life: rnd(.5, .8), tint: it.squirt }); }
        const gy = g.heightAt(it.x, it.z) + d.y * (d.k || 1) * it.s; // the cheap height map, not a raycast: hundreds of these fly at once
        if (it.y < gy) {
          it.y = gy;
          if (!d.paper && it.vy < -3 && it.bounced < 2) { it.bounced++; it.vy = -it.vy * .3; it.vx *= .6; it.vz *= .6; it.sx *= .5; it.sz *= .5; continue; }
          it.down = true; it.rz = 0; if (!d.roll) it.rx = 0; else it.rx = it.rx % 6.283;
          if (d.paper) { it.rx = 0; it.rz = 0; }
          if (it.squirt) this.splat(it.x, it.z, rnd(.5, .8), it.squirt);
          if (g.isWater?.(it.x, it.z)) it.life = Math.min(it.life, it.age + .5);
        }
      }
      let n = 0; const m = K.m;
      for (const it of L) {
        const k = Math.min(1, (it.life - it.age) / 1.2) * it.s;
        _q.setFromEuler(_e.set(it.rx, it.ry, it.rz)); _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(k, k, k)); m.setMatrixAt(n, _m); m.setColorAt(n, it.col); n++;
      }
      if (!n) { m.setMatrixAt(0, PARK); n = 1; }
      m.count = n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // splats: spread as they land, soak in over their last couple of seconds
    if (!this.splats.length) return;
    let si = 0; const A = this.alpha.array;
    for (const s of this.splats) {
      s.age += dt; const left = s.life - s.age; if (left <= 0) continue;
      const grow = Math.min(1, .3 + s.age * 5);
      _q.setFromEuler(_e.set(0, s.yaw, 0)); _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.size * grow, 1, s.size * grow)); this.sm.setMatrixAt(si, _m); this.sm.setColorAt(si, s.col);
      A[si++] = Math.min(1, left / 2) * .9;
    }
    if (!si) { this.splats.length = 0; this.si = 0; this.sm.setMatrixAt(0, PARK); A[0] = 0; si = 1; }
    this.sm.count = si; this.sm.instanceMatrix.needsUpdate = true; this.alpha.needsUpdate = true; if (this.sm.instanceColor) this.sm.instanceColor.needsUpdate = true;
  }
}
const TC = {}, WHITE = new THREE.Color('#fff');
const KETCHUP = '#b8180e', MUSTARD = '#e8b414', HONEY = '#c8841c';

// ---------- the cart ----------
function sideTex(C) { // the long sides: a coloured panel with the name, the tag line, rivets and road grime
  return tex('cartSide' + C.name, 512, 256, (c, w, h) => {
    c.fillStyle = '#c8ccd0'; c.fillRect(0, 0, w, h);
    c.fillStyle = C.body; c.beginPath(); c.roundRect(14, 22, w - 28, h - 56, 18); c.fill();
    c.strokeStyle = C.trim; c.lineWidth = 6; c.beginPath(); c.roundRect(24, 32, w - 48, h - 76, 12); c.stroke();
    words(c, C.name, w / 2, h * .36, C.name.length > 14 ? 46 : 54, '#fff', '#1a1a1a');
    c.font = '700 22px Rubik, Arial'; c.fillStyle = C.trim; c.textAlign = 'center'; c.fillText(C.sub, w / 2, h * .62);
    c.fillStyle = '#9aa0a6'; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc(10 + i * (w - 20) / 15, 10, 3, 0, 7); c.fill(); c.beginPath(); c.arc(10 + i * (w - 20) / 15, h - 12, 3, 0, 7); c.fill(); }
    c.fillStyle = '#f4f0e4'; c.fillRect(w - 118, h - 52, 96, 30); c.fillStyle = '#1a1a1a'; c.font = '700 13px Rubik, Arial'; c.fillText('DOH PERMIT #' + (1000 + Math.random() * 8999 | 0), w - 70, h - 33);
    grime(c, w, h, 500, .12);
    const gr = c.createLinearGradient(0, h * .6, 0, h); gr.addColorStop(0, 'rgba(70,55,40,0)'); gr.addColorStop(1, 'rgba(70,55,40,.35)'); c.fillStyle = gr; c.fillRect(0, h * .6, w, h * .4);
  });
}
function menuTex(C) { // the price board on the end, hand-lettered on a whiteboard
  return tex('cartMenu' + C.name, 256, 256, (c, w, h) => {
    c.fillStyle = '#f6f4ee'; c.fillRect(0, 0, w, h); c.strokeStyle = C.body; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10);
    words(c, 'MENU', w / 2, 30, 28, C.body);
    c.font = '700 21px "Comic Sans MS", Rubik, Arial'; C.menu.forEach(([a, b], i) => { const y = 66 + i * 28; c.fillStyle = '#1a1a1a'; c.textAlign = 'left'; c.fillText(a, 20, y); c.textAlign = 'right'; c.fillStyle = '#c4161c'; c.fillText(b, w - 20, y); c.strokeStyle = 'rgba(0,0,0,.15)'; c.lineWidth = 1; c.beginPath(); c.moveTo(20, y + 8); c.lineTo(w - 20, y + 8); c.stroke(); });
    c.font = 'italic 700 14px Georgia'; c.fillStyle = '#555'; c.textAlign = 'center'; c.fillText(C.foot, w / 2, h - 18);
    grime(c, w, h, 120, .1);
  });
}
function umbTex(C) { // eight panels, alternating, with a sun-faded edge
  return tex('cartUmb' + C.name, 256, 64, (c, w, h) => {
    for (let k = 0; k < 8; k++) { c.fillStyle = C.umb[k % 2]; c.fillRect(k * w / 8, 0, w / 8 + 1, h); }
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,.18)'); gr.addColorStop(1, 'rgba(60,40,20,.12)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); grime(c, w, h, 60, .08);
  });
}
function wheel(grp, x, y, z, r) { // a big spoked cart wheel: rubber tyre, steel rim, hub and twelve spokes
  const w = new THREE.Group(); w.position.set(x, y, z);
  w.add(new THREE.Mesh(new THREE.TorusGeometry(r, .045, 8, 22), toon('#2a2a2a')));
  const rim = new THREE.MeshStandardMaterial({ color: '#a8acb0', metalness: .5, roughness: .45 }); // satin, not mirror: chrome spokes bloomed into a white disc
  w.add(new THREE.Mesh(new THREE.TorusGeometry(r - .045, .014, 5, 22), rim));
  w.add(new THREE.Mesh(new Cyl(.05, .05, .08, 10).rotateX(Math.PI / 2), darkSteel()));
  const sp = new Box(.012, (r - .05) * 2, .012); for (let k = 0; k < 6; k++) { const s = new THREE.Mesh(sp, rim); s.rotation.z = k * Math.PI / 6; w.add(s); }
  grp.add(w);
}

export function vendorCart(g, x, z, yaw, kind) {
  const C = CARTS[kind], gy = groundY(g, x, z);
  if (!g.spill) g.spill = new Spill(g);
  const grp = new THREE.Group(); grp.position.set(x, gy, z); grp.rotation.y = yaw;
  const L = 1.9, D = .82, H = .78, Y0 = .32; // body length (x), depth (z), height, bottom clearance
  const st = steel(), side = toon('#fff', { map: sideTex(C) }), menu = toon('#fff', { map: menuTex(C) });
  // the body: rounded stainless box with the painted panels on the long sides, a darker kick plate, a drip rail on top
  const body = new THREE.Mesh(new Box(L, H, D, 1, 1, 1, { r: .05 }), [st, st, st, st, side, side]); body.position.y = Y0 + H / 2; addOutline(body, .015); grp.add(body);
  grp.add(PO(new THREE.Mesh(new Box(L + .02, .07, D + .02), darkSteel()), 0, Y0 + .035, 0));
  grp.add(PO(new THREE.Mesh(new Box(L + .08, .04, D + .08, 1, 1, 1, { r: .015 }), st), 0, Y0 + H + .02, 0));
  // menu board bolted to the street end, and a little sign rack on the push end
  grp.add(PO(new THREE.Mesh(new Box(.02, .55, .6), [menu, menu, st, st, st, st]), -L / 2 - .02, Y0 + H * .55, 0));
  // undercarriage: chassis rails, an axle with two big wheels at the push end, a kickstand leg at the street end, a shelf with a propane tank
  for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(L * .9, .05, .05), darkSteel()), 0, Y0 - .03, s * .3));
  grp.add(PO(new THREE.Mesh(new Cyl(.025, .025, D + .14, 8).rotateX(Math.PI / 2), darkSteel()), .5, .34, 0));
  for (const s of [-1, 1]) wheel(grp, .5, .34, s * (D / 2 + .08), .32);
  grp.add(PO(new THREE.Mesh(new Cyl(.03, .02, Y0, 8), darkSteel()), -.75, Y0 / 2, 0), PO(new THREE.Mesh(new Cyl(.07, .07, .02, 10), toon('#222')), -.75, .01, 0));
  const tank = new THREE.Group(); tank.position.set(-.3, .2, 0);
  tank.add(new THREE.Mesh(new Cyl(.13, .13, .26, 14), toon('#e8e4dc')), PO(new THREE.Mesh(new Ball(.13, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), toon('#e8e4dc')), 0, .13, 0), PO(new THREE.Mesh(new Cyl(.04, .05, .07, 8), chrome()), 0, .27, 0));
  grp.add(tank);
  // push bar and the corner posts that hold the canopy frame
  const bar = new THREE.Mesh(new THREE.TorusGeometry(.32, .022, 6, 16, Math.PI).rotateY(Math.PI / 2).rotateX(Math.PI / 2), chrome()); bar.position.set(L / 2 + .02, Y0 + H * .7, 0); bar.rotation.z = -.5; grp.add(bar);
  const top = Y0 + H + .04;
  const keep = [], loose = []; // loose: hidden stock on the counter, gone when the cart bursts
  // the umbrella: chrome pole through the counter, eight striped panels, a scalloped valance and a ball on top
  const umb = new THREE.Group(); umb.position.set(.1, top, 0); umb.rotation.z = rnd(-.06, .06); umb.rotation.x = rnd(-.06, .06);
  umb.add(PO(new THREE.Mesh(new Cyl(.022, .022, 2.05, 8), chrome()), 0, 1.02, 0));
  const ut = umbTex(C), canopy = new THREE.Mesh(new Cone(1.35, .5, 8, 1, true), toon('#fff', { map: ut, side: THREE.DoubleSide })); canopy.position.y = 2.1; umb.add(canopy);
  const val = new THREE.Mesh(new Cyl(1.35, 1.35, .14, 8, 1, true), toon('#fff', { map: ut, side: THREE.DoubleSide })); val.position.y = 1.78; umb.add(val);
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + Math.PI / 8, rib = new THREE.Mesh(new Cyl(.008, .008, 1.42, 4), chrome()); rib.position.set(Math.cos(a) * .66, 2.1, Math.sin(a) * .66); rib.rotation.set(0, -a, Math.PI / 2 - .36); rib.rotation.order = 'YZX'; umb.add(rib); }
  umb.add(PO(new THREE.Mesh(new Ball(.05, 10, 8), chrome()), 0, 2.37, 0));
  grp.add(umb); keep.push(umb);
  // the counter: what makes each cart that cart
  const lids = [];
  if (kind === 'dog') {
    for (const lx of [-.55, -.05]) { const lid = new THREE.Mesh(new Box(.46, .06, .58, 1, 1, 1, { r: .02 }), st); lid.position.set(lx, top + .03, -.05); lid.add(PO(new THREE.Mesh(new Cyl(.015, .015, .2, 6).rotateZ(Math.PI / 2), toon('#1a1a1a')), 0, .05, .2)); grp.add(lid); lids.push(lid); keep.push(lid); }
    for (const [bx, c] of [[.45, '#c4161c'], [.55, '#e8b414']]) { const b = new THREE.Group(); b.position.set(bx, top, .28); b.add(PO(new THREE.Mesh(new Cyl(.04, .045, .17, 10), toon(c)), 0, .085, 0), PO(new THREE.Mesh(new Cone(.04, .06, 10), toon(c)), 0, .2, 0), PO(new THREE.Mesh(new Cyl(.006, .01, .05, 6), toon(c)), 0, .25, 0)); grp.add(b); loose.push(b); }
    const disp = new THREE.Group(); disp.position.set(.75, top, .25); disp.add(PO(new THREE.Mesh(new Box(.14, .16, .12, 1, 1, 1, { r: .01 }), chrome()), 0, .08, 0), PO(new THREE.Mesh(new Box(.1, .02, .04), toon('#f8f6f0')), 0, .17, .02)); grp.add(disp); loose.push(disp); // napkins
    const kraut = new THREE.Mesh(new Box(.3, .05, .2, 1, 1, 1, { r: .01 }), st); kraut.position.set(.55, top + .025, -.18); grp.add(kraut); kraut.add(PO(new THREE.Mesh(new Box(.26, .02, .16), toon('#e8dc9a')), 0, .03, 0)); loose.push(kraut);
    const cooler = new THREE.Mesh(new Box(.5, .3, .6, 1, 1, 1, { r: .03 }), toon('#2f6fb0')); cooler.position.set(.2, .2, 0); grp.add(cooler); // the drinks, under the counter
  } else if (kind === 'nuts') {
    // the roaster: a copper kettle under a glass hood, nuts heaped in the pan, sugar smoke
    const pan = new THREE.Mesh(new Cyl(.3, .26, .1, 18), new THREE.MeshStandardMaterial({ color: '#c87a40', metalness: .8, roughness: .3 })); pan.position.set(-.35, top + .05, 0); grp.add(pan);
    const heap = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.032, 0).scale(1.35, .75, 1), toon('#fff'), 90);
    for (let i = 0; i < 90; i++) { const a = Math.random() * 7, r = Math.sqrt(Math.random()) * .26; _m.compose(_p.set(-.35 + Math.cos(a) * r, top + .1 + (.26 - r) * .25 + rnd(0, .03), Math.sin(a) * r), _q.setFromEuler(_e.set(rnd(0, 6), rnd(0, 6), 0)), _s.set(1, 1, 1)); heap.setMatrixAt(i, _m); heap.setColorAt(i, _c.set(pick(KINDS.nut.tint))); }
    grp.add(heap); loose.push(heap); keep.push(heap);
    const glassM = new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .2, roughness: .05 }); glassM.userData.noBake = true;
    const hood = new THREE.Mesh(new Ball(.34, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), glassM); hood.position.set(-.35, top + .1, 0); grp.add(hood); loose.push(hood); keep.push(hood);
    const knob = new THREE.Mesh(new Ball(.035, 8, 6), toon('#1a1a1a')); knob.position.set(-.35, top + .45, 0); grp.add(knob); loose.push(knob); keep.push(knob);
    // paper cones stacked in a wire rack, and a honey jar
    for (let i = 0; i < 6; i++) { const cn = new THREE.Mesh(new Cone(.055, .17, 9, 1, true), toon('#fff', { map: coneTex(), side: THREE.DoubleSide })); cn.rotation.x = Math.PI; cn.position.set(.25 + (i % 3) * .13, top + .12, (i < 3 ? -.12 : .12)); grp.add(cn); loose.push(cn); }
    grp.add(PO(new THREE.Mesh(new Box(.42, .02, .36), chrome()), .38, top + .1, 0));
    const jar = new THREE.Group(); jar.position.set(.72, top, -.2); jar.add(PO(new THREE.Mesh(new Cyl(.06, .06, .14, 10), new THREE.MeshStandardMaterial({ color: HONEY, transparent: true, opacity: .85, roughness: .2 })), 0, .07, 0), PO(new THREE.Mesh(new Cyl(.062, .062, .03, 10), toon('#e8b414')), 0, .155, 0)); jar.children[0].material.userData.noBake = true; grp.add(jar); loose.push(jar);
    // a sandwich-board sign standing on the counter
    const sb = tex('hotNuts', 256, 128, (c, w, h) => { c.fillStyle = '#7a3a1a'; c.fillRect(0, 0, w, h); words(c, 'HOT NUTS', w / 2, h * .42, 44, '#ffd21a', '#3a1a0a'); c.font = '700 16px Rubik'; c.fillStyle = '#f4ecd8'; c.textAlign = 'center'; c.fillText('the smell is free', w / 2, h * .8); grime(c, w, h, 80, .12); });
    const board = new THREE.Mesh(new Box(.5, .25, .02), [st, st, st, st, toon('#fff', { map: sb }), toon('#fff', { map: sb })]); board.position.set(.4, top + .32, 0); board.rotation.y = Math.PI / 2; grp.add(board);
  } else if (kind === 'pretzel') {
    const glassM = new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .2, roughness: .05 }); glassM.userData.noBake = true;
    const cs = new THREE.Mesh(new Box(.9, .5, .55, 1, 1, 1, { r: .02 }), glassM); cs.position.set(-.3, top + .25, 0); grp.add(cs); loose.push(cs); keep.push(cs);
    for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(new THREE.TorusGeometry(.075, .026, 5, 12), toon('#9a5a22')); p.position.set(-.62 + (i % 4) * .21, top + .15 + (i < 4 ? 0 : .2), 0); grp.add(p); loose.push(p); }
    const b = new THREE.Group(); b.position.set(.5, top, .25); b.add(PO(new THREE.Mesh(new Cyl(.04, .045, .17, 10), toon(MUSTARD)), 0, .085, 0), PO(new THREE.Mesh(new Cone(.04, .06, 10), toon(MUSTARD)), 0, .2, 0)); grp.add(b); loose.push(b);
  } else { // soft serve: a machine with two chrome spouts, a stack of wafer cones, a sprinkles shaker
    const mach = new THREE.Mesh(new Box(.5, .55, .45, 1, 1, 1, { r: .04 }), toon('#f4f0e8')); mach.position.set(-.4, top + .28, 0); grp.add(mach);
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.03, .02, .12, 8), chrome()), -.4 + s * .12, top + .1, .25));
    for (let i = 0; i < 5; i++) { const w = new THREE.Mesh(new Cone(.05, .16, 8), toon('#fff', { map: waferTex() })); w.rotation.x = Math.PI; w.position.set(.4, top + .1 + i * .035, 0); grp.add(w); loose.push(w); }
    const sw = new THREE.Mesh(new Ball(.09, 10, 8), toon('#ffb0d8')); sw.scale.y = 1.3; sw.position.set(.15, top + .22, .2); grp.add(sw); loose.push(sw);
  }
  for (const o of loose) if (!keep.includes(o)) keep.push(o); // kept out of the bake so they can vanish
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 70, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(L / 2, (Y0 + H) / 2, D / 2 + .05)), new CANNON.Vec3(0, (Y0 + H) / 2, 0));
  b.position.set(x, gy, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  const cart = { grp, kind, alive: true, steamT: rnd(0, .3) };
  (g.carts || (g.carts = [])).push(cart);
  if (!g.cartTick) { g.cartTick = true; g.tickers.push(dt => cartTick(g, dt)); }
  return new Breakable(g, { obj: grp, body: b, keep, hp: 20, fragile: 1.6, name: C.label, mat: 'metal', points: 150, size: 1, centerOff: V(0, top, 0),
    onBreak(br) {
      cart.alive = false;
      grp.updateMatrixWorld();
      const hit = br.fragileV || br.fragileBy?.velocity, hs = hit ? Math.hypot(hit.x, hit.z) : 0, dir = hs > .5 ? V(hit.x / hs, 0, hit.z / hs) : V(rnd(-1, 1), 0, rnd(-1, 1)).normalize();
      // the truck goes on through with nearly all its speed: the cart was a speed bump, not a wall
      const tb = br.fragileBy; if (tb && hit) { tb.velocity.x = hit.x * .9; tb.velocity.z = hit.z * .9; }
      // the cart itself gets punted off the truck's nose, tumbling, and stops catching trucks
      b.wakeUp(); b.collisionFilterMask &= ~4; b.velocity.set(dir.x * (2 + hs * .55), 2.5 + hs * .08, dir.z * (2 + hs * .55));
      const tip = rnd(7.5, 9) * (Math.random() < .5 ? 1 : -1), roll = rnd(-2, 2); b.angularVelocity.set(dir.z * tip + dir.x * roll, rnd(-2, 2), -dir.x * tip + dir.z * roll); // over it goes: it lands on its side or its back, not on its wheels
      const c = grp.localToWorld(V(0, top + .15, 0)), sp = Math.min(1.6, .6 + hs / 18);
      // what was on the counter comes off with everything else
      for (const o of loose) o.visible = false;
      const fly = (o, mass, half) => { const wp = o.getWorldPosition(V(0, 0, 0)), wq = o.getWorldQuaternion(new THREE.Quaternion()); o.parent.remove(o); o.position.copy(wp); o.quaternion.copy(wq);
        const db = new CANNON.Body({ mass, material: g.mats.debris, linearDamping: .3, angularDamping: .2 }); db.addShape(new CANNON.Box(half)); db.position.copy(wp); db.quaternion.copy(wq);
        db.velocity.set(dir.x * hs * .5 + rnd(-2, 2), rnd(5, 8), dir.z * hs * .5 + rnd(-2, 2)); db.angularVelocity.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)); db.userData = { ignoreDamage: true }; g.add(o); g.onDebris(o, db); };
      fly(umb, 8, new CANNON.Vec3(.5, .4, .5)); for (const l of lids) fly(l, 2, new CANNON.Vec3(.23, .03, .29));
      // and the stock: a fountain of it, thrown forward the way the truck was going
      const S = g.spill, throwV = (up = 1, spread = 1) => V(dir.x * hs * .45 * spread + rnd(-3.5, 3.5) * spread, rnd(4, 8.5) * up * sp, dir.z * hs * .45 * spread + rnd(-3.5, 3.5) * spread);
      const at = () => c.clone().add(V(rnd(-.5, .5), rnd(0, .2), rnd(-.3, .3)));
      const nap = kind === 'dog' ? 22 : 12; for (let i = 0; i < nap; i++) S.spawn('napkin', at().add(V(0, .3, 0)), throwV(1.1, .7));
      if (kind === 'dog') {
        for (let i = 0; i < 16; i++) S.spawn('dog', at(), throwV());
        for (let i = 0; i < 8; i++) S.spawn('can', at().setY(gy + .4), throwV(.7, .8));
        S.spawn('bottle', at(), throwV(1.2), { tint: KETCHUP, squirt: KETCHUP }); S.spawn('bottle', at(), throwV(1.2), { tint: MUSTARD, squirt: MUSTARD });
        for (let i = 0; i < 46; i++) g.fx.emit('sauce', at(), { vel: throwV(.8, .9), size: rnd(.08, .16), grow: .25, life: rnd(.6, 1), tint: i % 2 ? KETCHUP : MUSTARD });
        for (let i = 0; i < 7; i++) { const a = Math.random() * 7, r = rnd(.5, 2.5); S.splat(c.x + dir.x * r * 1.4 + Math.cos(a) * r * .6, c.z + dir.z * r * 1.4 + Math.sin(a) * r * .6, rnd(.5, 1), i % 2 ? KETCHUP : MUSTARD); }
        for (let i = 0; i < 14; i++) g.fx.emit('steam', at(), { vel: V(rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1)), size: .4, grow: 1.4, life: 1.2 });
      } else if (kind === 'nuts') {
        for (let i = 0; i < 110; i++) S.spawn('nut', at(), throwV(rnd(.6, 1.1), 1.1));
        for (let i = 0; i < 14; i++) S.spawn('cone', at(), throwV(1, .8));
        for (let i = 0; i < 3; i++) { const a = Math.random() * 7, r = rnd(.4, 1.6); S.splat(c.x + dir.x * r + Math.cos(a) * r * .5, c.z + dir.z * r + Math.sin(a) * r * .5, rnd(.4, .7), HONEY); }
        for (let i = 0; i < 18; i++) g.fx.emit('dust', at(), { vel: V(rnd(-2, 2), rnd(1, 3), rnd(-2, 2)), size: .3, grow: 1.1, life: 1.4, tint: '#d8b080' }); // a cloud of cinnamon sugar
      } else if (kind === 'pretzel') {
        for (let i = 0; i < 12; i++) S.spawn('pretzel', at(), throwV());
        S.spawn('bottle', at(), throwV(1.2), { tint: MUSTARD, squirt: MUSTARD });
        for (let i = 0; i < 4; i++) S.splat(c.x + dir.x * rnd(.5, 2.5) + rnd(-.6, .6), c.z + dir.z * rnd(.5, 2.5) + rnd(-.6, .6), rnd(.4, .8), MUSTARD);
        for (let i = 0; i < 30; i++) g.fx.emit('dust', at(), { vel: throwV(.6), size: .05, grow: .02, life: rnd(.8, 1.3), tint: '#ffffff', grav: 9 }); // salt
      } else {
        for (let i = 0; i < 12; i++) S.spawn('wafer', at(), throwV());
        for (let i = 0; i < 6; i++) S.splat(c.x + dir.x * rnd(.5, 2.5) + rnd(-.8, .8), c.z + dir.z * rnd(.5, 2.5) + rnd(-.8, .8), rnd(.5, 1), pick(['#f8f0e0', '#ffb0d8', '#6a3a1c']));
        for (let i = 0; i < 40; i++) g.fx.emit('dust', at(), { vel: throwV(.7), size: .05, grow: .02, life: rnd(.8, 1.3), tint: pick(['#ff4a8a', '#ffd21a', '#4ac0ff', '#7aff6a']), grav: 9 }); // sprinkles
      }
      g.fx.sparks?.(c, 6);
      sfx.cartBurst?.(c, sp);
      const f = tb && g.fighters?.find(f => f.truck?.body === tb); if (f?.human && Math.random() < .7) g.say(pick(C.says));
    } });
}
// while a cart is standing: steam off the hot dog water, sugar smoke off the nut roaster
function cartTick(g, dt) {
  for (const c of g.carts) {
    if (!c.alive || c.kind === 'pretzel' || c.kind === 'scoop') continue;
    if ((c.steamT -= dt) > 0) continue; c.steamT = rnd(.18, .32);
    const p = c.grp.localToWorld(_p.set(c.kind === 'dog' ? -.3 : -.35, 1.3, 0));
    g.fx.emit(c.kind === 'dog' ? 'steam' : 'smoke', p, c.kind === 'dog' ? { vel: _s.set(rnd(-.2, .2), rnd(.5, .9), rnd(-.2, .2)), size: .18, grow: .7, life: 1.4, opacity: .25 } : { vel: _s.set(rnd(-.2, .2), rnd(.4, .7), rnd(-.2, .2)), size: .15, grow: .6, life: 1.6, shade: .6, rise: .6 });
  }
}
