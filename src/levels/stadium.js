// THE TATER DOME: a county indoor arena dressed for Monster Mash Sunday. A dirt floor hauled in by the truckload,
// a row of busted school buses to jump, dirt tabletops and whoops, a car-crush line, barrels everywhere, two real
// monster trucks parked in the pits (Big Dill and the Gravy Train), eight thousand fans who stand up for a big
// crash and do the wave when they're bored, a center-hung scoreboard, pyro on the wall, and a fire crew that runs
// out with extinguishers whenever somebody gets totaled.
import * as THREE from 'three';
import { Box, Cyl, Ball, tyreGeometry, shapeQ } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { mudPit, findMudSpot } from '../mud.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, bank, decal, keyLight, followLight, wear, fenceMat } from './lkit.js';
import { topple } from './school.js';
import { crowdGift } from '../gags2.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
// the floor: a rounded rectangle, A x B half-size with corners of radius R. Everything else is laid out from it.
const A = 72, B = 44, R = 16, ROOF = 50; // floor half-length/half-width, corner radius (widened 2026-12-12: Pat found the old 120x72 floor cramped)
const GOLD = '#ffd84a';

// One lap of the outline: [x, z, nx, nz, u] every `step` metres (u = metres along the lap). Offsetting a point by d
// along its normal gives the same lap pushed out by d, so rows of seats line up quad for quad.
function lap(step = 1.5) {
  const pts = [], sA = A - R, sB = B - R;
  const line = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i < n; i++) { const t = i / n; pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, nx, nz]); } };
  const arc = (cx, cz, a0) => { const n = Math.max(3, Math.round(R * Math.PI / 2 / step)); for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI / 2; pts.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R, Math.cos(a), Math.sin(a)]); } };
  line(A, -sB, A, sB, 1, 0); arc(sA, sB, 0); line(sA, B, -sA, B, 0, 1); arc(-sA, sB, Math.PI / 2);
  line(-A, sB, -A, -sB, -1, 0); arc(-sA, -sB, Math.PI); line(-sA, -B, sA, -B, 0, -1); arc(sA, -sB, Math.PI * 1.5);
  let u = 0; pts.forEach((p, i) => { p[4] = u; const q = pts[(i + 1) % pts.length]; u += Math.hypot(q[0] - p[0], q[1] - p[1]); }); pts.total = u;
  return pts;
}
// a band around the lap from (d0, y0) to (d1, y1): a riser when d0 = d1, a tread when y0 = y1. Colour per quad.
function ribbon(pts, d0, d1, y0, y1, { col = null, uScale = 1, flip = false } = {}) {
  const pos = [], uv = [], cs = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], u0 = p[4] / uScale, u1 = (i + 1 === n ? pts.total : q[4]) / uScale;
    const a0 = [p[0] + p[2] * d0, y0, p[1] + p[3] * d0], a1 = [p[0] + p[2] * d1, y1, p[1] + p[3] * d1], b0 = [q[0] + q[2] * d0, y0, q[1] + q[3] * d0], b1 = [q[0] + q[2] * d1, y1, q[1] + q[3] * d1];
    const tri = flip ? [a0, b0, a1, a1, b0, b1] : [a0, a1, b0, a1, b1, b0], tuv = flip ? [[u0, 0], [u1, 0], [u0, 1], [u0, 1], [u1, 0], [u1, 1]] : [[u0, 0], [u0, 1], [u1, 0], [u0, 1], [u1, 1], [u1, 0]];
    for (const v of tri) pos.push(...v); for (const t of tuv) uv.push(...t);
    if (col) { const c = col(i, p); for (let k = 0; k < 6; k++) cs.push(c.r, c.g, c.b); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (col) geo.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3));
  geo.computeVertexNormals(); return geo;
}

// ---------- the stands ----------
// Lower bowl, a ribbon board, upper deck, suites, back wall. Rows are [d (out from the wall), y (seat height), tread, rise].
const ROWS = (() => {
  const r = []; for (let k = 0; k < 18; k++) r.push({ d: 2.2 + k * .95, y: 3 + k * .5, t: .95, h: k ? .5 : 3, deck: 0 });
  for (let j = 0; j < 14; j++) r.push({ d: 19.6 + j * .9, y: 15.4 + j * .62, t: .9, h: j ? .62 : 3.9, deck: 1 });
  return r;
})();
const AISLE = 6; // every sixth quad of a row is the stairs
function stands(g, pts) {
  const seatCols = [new THREE.Color('#a8242a'), new THREE.Color('#1f3f7a'), new THREE.Color('#c89a22')], conc = new THREE.Color('#6a6660'), dark = new THREE.Color('#2a2628');
  const sec = i => Math.floor(i / AISLE), seat = (deck, i) => seatCols[deck ? (sec(i) % 5 === 2 ? 2 : 1) : (sec(i) % 7 === 3 ? 2 : 0)];
  const m = toon('#fff', { vc: true }); m.userData.noWear = true;
  for (const r of ROWS) {
    g.add(new THREE.Mesh(ribbon(pts, r.d, r.d + r.t, r.y, r.y, { flip: true, col: (i) => (i % AISLE === 0 ? conc : seat(r.deck, i).clone().multiplyScalar(.75 + (r.d % 2) * .12)) }), m)); // treads (seats)
    g.add(new THREE.Mesh(ribbon(pts, r.d, r.d, r.y - r.h, r.y, { col: (i) => (i % AISLE === 0 ? conc : dark), flip: true }), m)); // risers
  }
  // the suites: a band of lit windows behind the top of the lower bowl, under the upper deck
  const lastLo = ROWS[17], suiteT = paint(1024, 64, (c, w, h) => { c.fillStyle = '#16141a'; c.fillRect(0, 0, w, h); for (let x = 4; x < w; x += 32) { const lit = Math.random() < .75; c.fillStyle = lit ? pick(['#ffe2a0', '#ffd080', '#c8e0ff']) : '#2a2a34'; c.fillRect(x, 10, 26, 44); if (lit && Math.random() < .5) { c.fillStyle = 'rgba(40,30,30,.7)'; c.fillRect(x + 6, 30, 8, 24); } } });
  suiteT.wrapS = THREE.RepeatWrapping;
  const sm = new THREE.MeshBasicMaterial({ map: suiteT, side: THREE.DoubleSide }); sm.userData.noBake = true;
  g.add(new THREE.Mesh(ribbon(pts, lastLo.d + 1.2, lastLo.d + 1.2, lastLo.y, lastLo.y + 2.4, { uScale: 32, flip: true }), sm));
  // back wall and roof
  const top = ROWS[ROWS.length - 1], backT = paint(512, 512, (c, w, h) => { c.fillStyle = '#1a181e'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(0, y, w, 3); } grime(c, w, h, 600, .2); });
  backT.wrapS = backT.wrapT = THREE.RepeatWrapping; backT.repeat.set(1, 3);
  g.add(new THREE.Mesh(ribbon(pts, top.d + top.t, top.d + top.t, 0, ROOF, { uScale: 40, flip: true }), toon('#fff', { map: backT })));
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(2 * (A + top.d + 4), 2 * (B + top.d + 4)), toon('#100e14')); roof.rotation.x = Math.PI / 2; roof.position.y = ROOF; g.add(roof);
  // concourse floor under it all, and the front fascia of the lower bowl painted with a band
  const conT = paint(256, 256, (c, w, h) => { c.fillStyle = '#4a4844'; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['#545250', '#403e3a'], 2); });
  conT.wrapS = conT.wrapT = THREE.RepeatWrapping; conT.repeat.set(30, 20);
  const conc2 = new THREE.Mesh(new THREE.PlaneGeometry(2 * (A + 40), 2 * (B + 40)), toon('#fff', { map: conT })); conc2.rotation.x = -Math.PI / 2; conc2.position.y = -.02; conc2.receiveShadow = true; g.add(conc2);
}

// ---------- the crowd: thousands of fans as one instanced mesh, animated on the GPU ----------
// Each fan is a seated figure; vertex colour red says which part it is (shirt, skin, pants, hair) and green marks the arms.
// The shader stands them up, bounces them and throws their arms up from three numbers: hype, the wave, the time.
const CROWD = { uTime: { value: 0 }, uHype: { value: 0 }, uWave: { value: -9 }, uWaveOn: { value: 0 } };
function fanGeometry() {
  const parts = [];
  const put = (geo, part, arm, x, y, z) => { geo = geo.index ? geo.toNonIndexed() : geo; geo.translate(x, y, z); const n = geo.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = part / 3; c[i * 3 + 1] = arm; } geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); geo.deleteAttribute('uv'); parts.push(geo); };
  put(new THREE.BoxGeometry(.42, .52, .26), 0, 0, 0, .62, 0);           // torso
  put(new THREE.BoxGeometry(.36, .15, .46), 2, 0, 0, .3, .17);          // thighs, seated
  put(new THREE.BoxGeometry(.3, .32, .14), 2, 0, 0, .15, .38);          // shins
  for (const s of [-1, 1]) put(new THREE.BoxGeometry(.11, .5, .11), 0, 1, s * .27, .62, 0); // arms hang from the shoulder (y .86)
  const head = new THREE.IcosahedronGeometry(.13, 0); head.translate(0, 1.04, 0);
  // hair: the top of the head
  const p = head.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const yy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3; for (let k = 0; k < 3; k++) c[(i + k) * 3] = (yy > 1.07 ? 3 : 1) / 3; }
  head.setAttribute('color', new THREE.BufferAttribute(c, 3)); head.deleteAttribute('uv'); parts.push(head);
  const pos = [], col = []; for (const gq of parts) { pos.push(...gq.attributes.position.array); col.push(...gq.attributes.color.array); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
function crowdMaterial() {
  const m = toon('#fff', { vc: true }); m.userData.noWear = true; m.userData.noBake = true;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, CROWD);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime, uHype, uWave, uWaveOn; attribute vec2 iA; attribute vec3 iShirt, iSkin, iPants, iHair;`)
      .replace('#include <begin_vertex>', `
      float ph = iA.x, part = floor(color.r * 3. + .5), armF = color.g;
      float dw = abs(atan(sin(iA.y - uWave), cos(iA.y - uWave)));
      float wave = uWaveOn * smoothstep(.32, .0, dw);
      float eager = fract(ph * 7.31), stand = clamp(max(smoothstep(.25 + eager * .4, .55 + eager * .4, uHype), wave), 0., 1.);
      float armUp = clamp(max(wave, uHype * step(.3, fract(ph * 5.77)) * 1.4), 0., 1.);
      vec3 transformed = position;
      if (armF > .5) { transformed.y = mix(transformed.y, 1.72 - transformed.y, armUp); transformed.x *= 1. + armUp * .35; transformed.x += sign(transformed.x) * armUp * .07 * sin(uTime * 9. + ph * 20.); }
      if (part > 1.5 && part < 2.5) { float zz = transformed.z; transformed.z = mix(zz, zz * .25, stand); transformed.y = mix(transformed.y, transformed.y - zz * .9, stand); }
      else transformed.y += stand * .36;
      transformed.y += uHype * abs(sin(uTime * (5. + fract(ph * 3.1) * 3.) + ph * 6.28)) * .1 * stand + sin(uTime * .7 + ph * 9.) * .012;
      transformed.x += sin(uTime * (1.3 + eager) + ph * 4.) * .03 * (1. - stand);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
      { float pt = floor(color.r * 3. + .5); vColor.rgb = pt < .5 ? iShirt : pt < 1.5 ? iSkin : pt < 2.5 ? iPants : iHair; }`);
  };
  m.customProgramCacheKey = () => 'fans';
  return m;
}
function crowd(g, pts) {
  const SHIRT = ['#d84a3a', '#2f6fb0', '#3a8a4a', '#e8b83a', '#7a4ab0', '#f2f0ea', '#222428', '#e87aa8', '#2bb3a8', '#ff8a2a', '#c8202a', '#1f3f7a', '#5a8a2a', '#f2f2f2', '#8a6a4a'];
  const SKIN = ['#f2d0b6', '#e2b08a', '#c88a5e', '#a4683e', '#7a4a2a', '#5a341e', '#f6dcc8', '#b87a52'], PANTS = ['#2a3a5a', '#1e1e22', '#6a5a44', '#3a4a3a', '#4a5a7a', '#2a2a2a'];
  const HAIR = ['#1a1210', '#3a2418', '#6a4424', '#a8743a', '#d8b46a', '#8a8a8a', '#e8e4dc', '#b8442a', '#c41a1a', '#1f4a8a', '#e8b83a'];
  const fill = (shapeQ.name === 'low' ? .28 : shapeQ.name === 'medium' ? .42 : .55) * 358 / pts.total, seats = []; // same head count as the old, smaller bowl
  for (const r of ROWS) for (let i = 0; i < pts.length; i++) {
    if (i % AISLE === 0) continue; const p = pts[i], q = pts[(i + 1) % pts.length];
    const busy = fill * (r.deck ? .82 : 1) * (Math.abs(p[2]) > .9 || Math.abs(p[3]) > .9 ? 1 : .85); // corners and the upper deck sell last
    for (const t of [.25, .75]) if (Math.random() < busy) {
      const x0 = p[0] + p[2] * (r.d + .45), z0 = p[1] + p[3] * (r.d + .45), x1 = q[0] + q[2] * (r.d + .45), z1 = q[1] + q[3] * (r.d + .45);
      seats.push({ x: x0 + (x1 - x0) * t, y: r.y, z: z0 + (z1 - z0) * t, yaw: Math.atan2(-p[2], -p[3]) });
    }
  }
  const n = seats.length, geo = fanGeometry();
  const iA = new Float32Array(n * 2), cols = { iShirt: SHIRT, iSkin: SKIN, iPants: PANTS, iHair: HAIR }, arr = {};
  for (const k of Object.keys(cols)) arr[k] = new Float32Array(n * 3);
  const im = new THREE.InstancedMesh(geo, crowdMaterial(), n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), S = V(1, 1, 1), c = new THREE.Color();
  seats.forEach((s, i) => {
    const sc = rnd(.88, 1.1); S.set(sc * rnd(.9, 1.15), sc, sc); Q.setFromAxisAngle(Y, s.yaw + rnd(-.15, .15)); M.compose(V(s.x, s.y, s.z), Q, S); im.setMatrixAt(i, M);
    iA[i * 2] = Math.random(); iA[i * 2 + 1] = Math.atan2(s.z, s.x);
    for (const [k, list] of Object.entries(cols)) { c.set(pick(list)).multiplyScalar(rnd(.8, 1.05)); arr[k][i * 3] = c.r; arr[k][i * 3 + 1] = c.g; arr[k][i * 3 + 2] = c.b; }
    // a block of home fans in team colours behind each monster truck's pit
    if (Math.abs(s.x) > A + 2 && Math.random() < .5) { c.set(s.x < 0 ? '#4a9a2a' : '#8a5a24'); arr.iShirt[i * 3] = c.r; arr.iShirt[i * 3 + 1] = c.g; arr.iShirt[i * 3 + 2] = c.b; }
  });
  im.geometry.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 2));
  for (const k of Object.keys(cols)) im.geometry.setAttribute(k, new THREE.InstancedBufferAttribute(arr[k], 3));
  im.castShadow = false; im.receiveShadow = false; im.frustumCulled = false; g.add(im); (g.noBake || (g.noBake = [])).push(im);
  // signs held up over the heads: one instanced card, a few dozen messages in one texture
  const MSG = [['CRUSH IT!', '#c41a1a', '#fff'], ['BIG DILL #1', '#4a9a2a', '#fff'], ['ALL ABOARD THE GRAVY TRAIN', '#8a5a24', GOLD], ['MOM I\'M ON THE JUMBOTRON', '#fff', '#1f3f7a'], ['WE WANT WRECKS', '#111', GOLD], ['SLOPPY!', GOLD, '#c41a1a'],
    ['SAY CHEESE (STEAK)', '#fff', '#c41a1a'], ['HONK IF YOU\'RE HUNGRY', '#1f3f7a', '#fff'], ['MORE FIRE', '#ff6a1a', '#111'], ['I CAME FOR THE NACHOS', '#fff', '#2a8a4a'], ['DENT HIM!', '#e87aa8', '#111'], ['10/10 WOULD CRASH', '#111', '#fff']];
  const sT = paint(512, 384, (cx, w, h) => { MSG.forEach(([t, bg, fg], k) => { const x = (k % 4) * 128, y = Math.floor(k / 4) * 128; cx.fillStyle = bg; cx.fillRect(x + 4, y + 30, 120, 68); cx.strokeStyle = '#111'; cx.lineWidth = 3; cx.strokeRect(x + 4, y + 30, 120, 68);
    const lines = t.length > 12 ? (() => { const wds = t.split(' '), mid = Math.ceil(wds.length / 2); return [wds.slice(0, mid).join(' '), wds.slice(mid).join(' ')]; })() : [t];
    lines.forEach((ln, j) => { cx.font = `900 ${Math.min(22, 200 / ln.length)}px "Permanent Marker", Impact`; cx.fillStyle = fg; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(ln, x + 64, y + 64 + (j - (lines.length - 1) / 2) * 22); }); }); });
  const ns = Math.min(140, Math.floor(n / 40)), sg = new THREE.PlaneGeometry(1.1, .62); sg.translate(0, 1.55, .15);
  const sOff = new Float32Array(ns * 2), signM = new THREE.MeshBasicMaterial({ map: sT, side: THREE.DoubleSide }); signM.userData.noBake = true;
  signM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 iOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vMapUv * vec2(.25, 1./3.) + iOff;'); };
  signM.customProgramCacheKey = () => 'fansigns';
  const signs = new THREE.InstancedMesh(sg, signM, ns), who = [];
  for (let k = 0; k < ns; k++) { const i = Math.floor(Math.random() * n), s = seats[i]; who.push({ s, ph: Math.random() * 6 }); const m = k % MSG.length; sOff[k * 2] = (m % 4) * .25; sOff[k * 2 + 1] = 1 - (Math.floor(m / 4) + 1) / 3; }
  signs.geometry.setAttribute('iOff', new THREE.InstancedBufferAttribute(sOff, 2)); signs.frustumCulled = false; g.add(signs); g.noBake.push(signs);
  return { im, seats, signs, who };
}

// ---------- props built here ----------
// a school bus that has had a long career under monster trucks: roof caved in, glass gone, tyres flat
function bus(g, x, z, yaw, k) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const side = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#f2b81a'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.fillRect(0, h * .56, w, 8); c.fillRect(0, h * .7, w, 8);
    for (let i = 0; i < 9; i++) { const x0 = 70 + i * 100; c.fillStyle = '#1a1e22'; c.fillRect(x0, 22, 84, 90); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5;
      if (Math.random() < .6) for (let j = 0; j < 6; j++) { c.beginPath(); const sx = x0 + rnd(10, 74), sy = rnd(30, 100); c.moveTo(sx, sy); for (let q = 0; q < 3; q++) c.lineTo(sx + rnd(-30, 30), sy + rnd(-30, 30)); c.stroke(); } }
    words(c, 'SPUD COUNTY SCHOOLS', w / 2, h * .63, 34, '#111'); c.font = '700 22px Rubik, Arial'; c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText('BUS ' + (40 + k) + ' · RETIRED · STILL GETTING JUMPED', w / 2, h * .9);
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${rnd(60, 110)},${rnd(30, 50)},20,${rnd(.3, .7)})`; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(6, 30), rnd(4, 14), rnd(0, 3), 0, 7); c.fill(); } // rust and dirt
    grime(c, w, h, 1500, .35); for (let i = 0; i < 8; i++) { c.fillStyle = '#4a3a2a'; c.fillRect(rnd(0, w), h - rnd(10, 60), rnd(20, 90), 70); } // mud splashed up the skirt
  });
  const sm = toon('#fff', { map: side }), yel = toon('#e8ac18'), body = new THREE.Mesh(new Box(2.5, 2.25, 10, 4, 4, 14), [sm, sm, yel, toon('#2a2a2a'), yel, yel]);
  // crush it: the roof sags in the middle and the sides bow out a bit, different every bus
  const p = body.geometry.attributes.position, sag = rnd(.25, .5), off = rnd(-2, 2);
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), zz = p.getZ(i); if (y > .5) { const k2 = Math.max(0, 1 - Math.abs(zz - off) / 5.5); p.setY(i, y - sag * k2 * (y / 1.12) - Math.random() * .04); p.setX(i, p.getX(i) * (1 + k2 * .05)); } }
  body.geometry.computeVertexNormals(); body.position.y = 1.5; addOutline(body, .03); body.castShadow = true; grp.add(body);
  const hood = PO(new THREE.Mesh(new Box(2.2, 1.1, 1.5), yel), 0, .95, 5.7); hood.rotation.x = rnd(-.15, .05); addOutline(hood, .03); grp.add(hood);
  grp.add(PO(new THREE.Mesh(new Box(2.1, .3, .2), toon('#222')), 0, .5, 6.5));
  for (const [wx, wz] of [[-1.1, 4.2], [1.1, 4.2], [-1.1, -2.6], [1.1, -2.6], [-1.1, -3.8], [1.1, -3.8]]) { const w = PO(new THREE.Mesh(new Cyl(.5, .5, .32, 14).rotateZ(Math.PI / 2), toon('#161616')), wx, .38, wz); w.scale.y = .72; grp.add(w); } // flat tyres
  g.add(grp); grp.traverse(o => o.isMesh && (o.castShadow = true));
  g.solid(null, [[1.25, 1.25, 5, V(0, 1.25, 0)], [1.1, .6, .75, V(0, .9, 5.7)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
}
// The parked monster trucks: 66-inch tyres, chrome shocks, a tube chassis and a body with a lot of personality.
function monster(g, x, z, yaw, kind) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; g.add(grp);
  const rubber = toon('#1a1a1a'), TR = 1.05, AX = 1.95, TW = 1.6;
  const tyre = tyreGeometry(TR, .95), lug = new Box(.98, .12, .26);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * TW, TR, sz * AX); grp.add(w);
    const t = new THREE.Mesh(tyre, rubber); addOutline(t, .03); w.add(t);
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2, l = new THREE.Mesh(lug, rubber); l.position.set(0, Math.cos(a) * (TR - .02), Math.sin(a) * (TR - .02)); l.rotation.x = -a; l.rotation.y = (k % 2 ? .35 : -.35); w.add(l); } // chevron tread
    w.add(PO(new THREE.Mesh(new Cyl(.42, .42, .99, 18).rotateZ(Math.PI / 2), chrome()), 0, 0, 0));
    for (const dz of [-.35, .35]) { const s = PO(new THREE.Mesh(new Cyl(.09, .09, 1.6, 10), chrome()), sx * (TW - .55), TR + .95, sz * AX + dz); s.rotation.z = sx * .35; grp.add(s); // two shocks a corner
      const sp = PO(new THREE.Mesh(new THREE.TorusGeometry(.14, .035, 6, 12).rotateX(Math.PI / 2), toon(kind === 'dill' ? '#ffd84a' : '#c41a1a')), sx * (TW - .55), TR + .7, sz * AX + dz); grp.add(sp); }
  }
  for (const sz of [-1, 1]) { grp.add(PO(new THREE.Mesh(new Cyl(.16, .16, 2.9, 12).rotateZ(Math.PI / 2), toon('#3a3a3e')), 0, TR, sz * AX)); grp.add(PO(new THREE.Mesh(new Ball(.42, 12, 8), toon('#3a3a3e')), 0, TR, sz * AX)); } // axles and diff pumpkins
  for (const sx of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.08, .08, 5.2, 8).rotateX(Math.PI / 2), toon('#d8d8d8')), sx * .6, TR + 1, 0)); // chassis rails
  const lift = TR + 1.9; // where the body sits
  if (kind === 'dill') {
    // BIG DILL: a pickle the size of a pickup, warts and all, grinning through the windshield
    const skin = paint(512, 256, (c, w, h) => { c.fillStyle = '#4a8a2a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { c.fillStyle = Math.random() < .5 ? '#5aa034' : '#3a7a22'; c.beginPath(); c.ellipse(rnd(0, w), rnd(0, h), rnd(3, 12), rnd(2, 6), 0, 0, 7); c.fill(); }
      for (let i = 0; i < 8; i++) { c.strokeStyle = 'rgba(30,60,20,.35)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, h * (i + .5) / 8); c.bezierCurveTo(w * .3, h * (i + .3) / 8, w * .6, h * (i + .7) / 8, w, h * (i + .5) / 8); c.stroke(); }
      words(c, 'BIG DILL', w * .5, h * .5, 64, '#ffd84a', '#1a3a10'); });
    const pickle = PO(new THREE.Mesh(new THREE.CapsuleGeometry(1.35, 3.4, 10, 20).rotateX(Math.PI / 2), toon('#fff', { map: skin })), 0, lift + .2, 0); pickle.scale.x = 1.1; addOutline(pickle, .05); grp.add(pickle);
    for (let i = 0; i < 26; i++) { const a = rnd(-1.6, 1.6), zz = rnd(-2.2, 2.2), wart = PO(new THREE.Mesh(new Ball(rnd(.08, .15), 8, 6), toon('#5aa034')), Math.sin(a) * 1.46, lift + .2 + Math.cos(a) * 1.33, zz); grp.add(wart); }
    for (const s of [-1, 1]) { const eye = PO(new THREE.Mesh(new Ball(.36, 14, 10), toon('#ffffff')), s * .55, lift + 1.1, 2.15); addOutline(eye, .02); grp.add(eye); grp.add(PO(new THREE.Mesh(new Ball(.16, 10, 8), toon('#111')), s * .55, lift + 1.12, 2.47)); }
    const grin = PO(new THREE.Mesh(new THREE.TorusGeometry(.6, .07, 6, 18, Math.PI), toon('#1a3a10')), 0, lift + .25, 2.5); grin.rotation.z = Math.PI; grp.add(grin);
    grp.add(PO(new THREE.Mesh(new Box(1.6, .7, .1), new THREE.MeshStandardMaterial({ color: '#1a2a38', metalness: .6, roughness: .15 })), 0, lift + .65, 2.62)); // the windshield, under the grin
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Cyl(.06, .06, 2.6, 8), toon('#ffd84a')), s * .9, lift + 1.4, -.3)); // roll cage hoops poking out
  } else {
    // THE GRAVY TRAIN: a little steam locomotive on monster legs, with a gravy boat for a smokestack
    const black = toon('#1c1a1e'), brass = toon('#d8a838'), boilerT = paint(512, 256, (c, w, h) => { c.fillStyle = '#7a3a1a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { c.fillStyle = '#d8a838'; c.fillRect(i * w / 6, 0, 6, h); } words(c, 'GRAVY TRAIN', w / 2, h / 2, 56, '#ffd84a', '#3a1a08'); grime(c, w, h, 400, .2); });
    const boiler = PO(new THREE.Mesh(new Cyl(1.15, 1.15, 3.6, 22).rotateX(Math.PI / 2), toon('#fff', { map: boilerT })), 0, lift + .2, .7); addOutline(boiler, .05); grp.add(boiler);
    const face = PO(new THREE.Mesh(new Cyl(1.2, 1.2, .2, 22).rotateX(Math.PI / 2), black), 0, lift + .2, 2.55); grp.add(face);
    grp.add(PO(new THREE.Mesh(new Ball(.32, 12, 10), toon('#fff6c8', { emissive: '#ffd890' })), 0, lift + .5, 2.7)); // headlamp
    const cab = PO(new THREE.Mesh(new Box(2.5, 2.1, 1.7), toon('#7a3a1a')), 0, lift + .6, -1.9); addOutline(cab, .04); grp.add(cab);
    grp.add(PO(new THREE.Mesh(new Box(2.8, .2, 2), black), 0, lift + 1.75, -1.9));
    for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.05, .7, .8), new THREE.MeshStandardMaterial({ color: '#1a2a38', metalness: .6, roughness: .15 })), s * 1.26, lift + 1, -1.9));
    // the stack: a gravy boat, steaming
    const boat = PO(new THREE.Mesh(new THREE.LatheGeometry([V(0, 0, 0), V(.3, 0, 0), V(.55, .45, 0), V(.62, .6, 0)].map(v => new THREE.Vector2(v.x, v.y)), 16), toon('#f4f0e8', { side: THREE.DoubleSide })), 0, lift + 1.3, 1.5); boat.scale.z = 1.5; grp.add(boat);
    grp.add(PO(new THREE.Mesh(new Cyl(.5, .5, .1, 16), toon('#8a5a24')), 0, lift + 1.84, 1.5));
    grp.add(PO(new THREE.Mesh(new Cyl(.16, .2, .8, 10), brass), 0, lift + 1.4, .1)); // steam dome
    for (let k = -3; k <= 3; k++) { const bar = PO(new THREE.Mesh(new Box(.1, .1, 1.5), toon('#c41a1a')), k * .32, TR + .55, 3.05 - Math.abs(k) * .12); bar.rotation.set(.75, -k * .12, 0); grp.add(bar); } // cowcatcher: a V of red bars
    grp.add(PO(new THREE.Mesh(new Box(2.3, .14, .14), toon('#c41a1a')), 0, TR + .95, 2.75));
    g.gravySteam = grp.localToWorld(V(0, lift + 2, 1.5));
  }
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  g.solid(null, [[1.5, 1.1, 2.9, V(0, lift + .3, 0)], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => [.5, TR, TR, V(sx * TW, TR, sz * AX)])], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
  // a nameplate stand and a velvet rope that nobody respects
  const plate = paint(256, 128, (c, w, h) => { c.fillStyle = '#111'; c.fillRect(0, 0, w, h); words(c, kind === 'dill' ? 'BIG DILL' : 'GRAVY TRAIN', w / 2, h * .36, 34, kind === 'dill' ? '#7ad84a' : GOLD); c.font = '700 15px Rubik'; c.fillStyle = '#fff'; c.textAlign = 'center'; c.fillText(kind === 'dill' ? 'DRIVER: GHERKIN GARY · 1,500 HP' : 'DRIVER: CONDUCTOR CARL · ALL ABOARD', w / 2, h * .7); c.fillText('PLEASE DO NOT RAM THE EXHIBIT', w / 2, h * .88); });
  const st = new THREE.Group(); st.position.copy(grp.localToWorld(V(2.6, 0, 3.6))); st.rotation.y = yaw;
  st.add(PO(new THREE.Mesh(new Cyl(.05, .05, 1.1, 8), chrome()), 0, .55, 0), PO(new THREE.Mesh(new Box(.9, .45, .04), toon('#fff', { map: plate })), 0, 1.2, 0));
  st.traverse(o => o.isMesh && (o.castShadow = true));
  topple(g, st, .1, .6, .1, { name: 'Exhibit sign', points: 40, release: { mass: 12 } });
}
// a pit tent: pop-up canopy in team colours. It folds up when you hit it, like it would.
function pitTent(g, x, z, yaw, col, label) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(512, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 32) { c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.moveTo(i, h); c.lineTo(i + 16, h * .55); c.lineTo(i + 32, h); c.fill(); } words(c, label, w / 2, h * .38, 26, '#fff'); });
  grp.add(PO(new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.1, 4, 1, true).rotateY(Math.PI / 4), toon(col, { side: THREE.DoubleSide })), 0, 3.15, 0));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, v = PO(new THREE.Mesh(new THREE.PlaneGeometry(4.6, .45), toon('#fff', { map: t, side: THREE.DoubleSide })), Math.sin(a) * 2.3, 2.38, Math.cos(a) * 2.3); v.rotation.y = a; grp.add(v); }
  for (const [px, pz] of [[-2.25, -2.25], [2.25, -2.25], [-2.25, 2.25], [2.25, 2.25]]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, 2.6, 8), toon('#ccc')), px, 1.3, pz));
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  topple(g, grp, 2.2, 1.3, 2.2, { name: 'Pit tent', points: 120, release: { mass: 30 }, onRelease() { sfx.crunch(.4, grp.position); } });
  // under it: a rolling tool chest, a generator, jerry cans, spare tyres
  P.crate(g, x + rnd(-1, 1), z + rnd(-1, 1), { kind: 'fragile', size: .9 }); P.crate(g, x + rnd(-1.5, 1.5), z + rnd(-1.5, 1.5), { kind: 'soda', size: .8 });
  P.oilDrum(g, x + 1.4, z - 1.2, { kind: 'oil' });
}

// ---------- the fire crew ----------
// Four doors, one in each corner. When a truck is totaled, three people in red come out of the nearest one at a dead
// sprint, surround the wreck, empty their extinguishers into it until the fire's out, give the crowd a thumbs up and
// jog back. Anything coming at them fast and they dive out of the way (and get back up, a little dustier).
function crewman(i) {
  const suit = toon(i % 3 === 2 ? '#b81818' : '#d42a1a'), refl = toon('#e8ff7a', { emissive: '#4a5a10' }), skin = toon(['#f2d0b6', '#c88a5e', '#7a4a2a', '#e2b08a'][i % 4]), hat = toon('#ffd21a');
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const hip = .92;
  const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .11, hip, 0); const l = new THREE.Mesh(new THREE.CapsuleGeometry(.08, .62, 3, 8), suit); l.position.y = -.42; g.add(l); const st = PO(new THREE.Mesh(new Box(.18, .05, .05), refl), 0, -.6, .06); g.add(st); const f = PO(new THREE.Mesh(new Box(.12, .09, .25), toon('#111')), 0, -.86, .05); g.add(f); body.add(g); return g; });
  const torso = PO(new THREE.Mesh(new THREE.CapsuleGeometry(.2, .36, 4, 10), suit), 0, hip + .32, 0); torso.scale.z = .75; addOutline(torso, .015); body.add(torso);
  for (const y of [hip + .2, hip + .45]) { const band = PO(new THREE.Mesh(new Cyl(.205, .205, .06, 14), refl), 0, y, 0); band.scale.z = .78; body.add(band); }
  const arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * .27, hip + .56, 0); const a = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .46, 3, 8), suit); a.position.y = -.27; g.add(a); g.add(PO(new THREE.Mesh(new Ball(.06, 8, 6), toon('#222')), 0, -.55, 0)); body.add(g); return g; });
  const head = new THREE.Group(); head.position.y = hip + .8; body.add(head);
  head.add(new THREE.Mesh(new Ball(.15, 12, 10), skin)); const helm = PO(new THREE.Mesh(new Ball(.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hat), 0, .03, 0); head.add(helm);
  head.add(PO(new THREE.Mesh(new Cyl(.24, .24, .02, 16), hat), 0, .04, -.04));
  for (const s of [-1, 1]) head.add(PO(new THREE.Mesh(new Ball(.02, 6, 4), toon('#111')), s * .055, .0, .14));
  // the extinguisher: carried in the right hand, nozzle in the left
  const ext = new THREE.Group(); ext.position.set(.05, hip + .1, .3); body.add(ext);
  ext.add(PO(new THREE.Mesh(new Cyl(.1, .1, .55, 12), toon('#d41a1a')), 0, 0, 0), PO(new THREE.Mesh(new Cyl(.04, .05, .1, 8), toon('#222')), 0, .32, 0));
  const nozzle = PO(new THREE.Mesh(new Cyl(.04, .07, .2, 8).rotateX(Math.PI / 2), toon('#222')), -.1, .25, .22); ext.add(nozzle);
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return { root, body, legs, arms, head, ext, nozzle };
}
const DOORS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ x: sx * (A - R + R * Math.SQRT1_2 + 1.6), z: sz * (B - R + R * Math.SQRT1_2 + 1.6), sx, sz }));
function setupCrew(g) {
  const C = g.crew = { men: [], jobs: [] };
  for (let i = 0; i < 6; i++) { const m = crewman(i); m.root.visible = false; g.add(m.root); C.men.push({ ...m, busy: false, state: 'off', t: 0, walk: rnd(0, 6), yaw: 0 }); }
  g.noBake.push(...C.men.map(m => m.root));
}
function dispatch(g, truck) {
  const C = g.crew, c = truck.center(), free = C.men.filter(m => !m.busy).slice(0, 3); if (free.length < 2) return false;
  const door = DOORS.reduce((a, d) => (Math.hypot(d.x - c.x, d.z - c.z) < Math.hypot(a.x - c.x, a.z - c.z) ? d : a));
  const job = { truck, door, men: free, spray: 0, done: false, t: 0 }; C.jobs.push(job); door.beacon = 6; door.open = 1;
  const base = Math.atan2(door.x - c.x, door.z - c.z);
  free.forEach((m, k) => {
    m.busy = true; m.job = job; m.state = 'wait'; m.t = .9 + k * .45; m.root.visible = true;
    m.root.position.set(door.x + door.sx * 3 + rnd(-.4, .4), 0, door.z + door.sz * 3 + rnd(-.4, .4)); // back in the tunnel
    m.slot = base + (k - (free.length - 1) / 2) * 1.1; m.root.rotation.set(0, 0, 0);
  });
  return true;
}
function updateCrew(g, dt) {
  const C = g.crew; if (!C) return;
  for (const m of C.men) {
    if (m.state === 'off') continue;
    const job = m.job, t = job.truck, gone = !t.m?.root?.parent, pos = m.root.position;
    const goTo = (tx, tz, speed) => { const dx = tx - pos.x, dz = tz - pos.z, d = Math.hypot(dx, dz); if (d < .25) return true; const s = Math.min(speed, d * 4); pos.x += dx / d * s * dt; pos.z += dz / d * s * dt; turn(m, Math.atan2(dx, dz), dt * 10); m.walk += dt * s * 2.2; run(m, speed > 4 ? 1 : .6); return false; };
    // something big coming? dive
    if (m.state !== 'dive' && m.state !== 'wait' && m.state !== 'down') for (const tr of g.trucks) {
      if (tr.dead || tr === t) continue; const v = tr.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < 5) continue; const c = tr.center(), dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz);
      if (d < 7 && (dx * v.x + dz * v.z) / (d * sp) > .55) { const side = Math.sign(dx * v.z - dz * v.x) || 1; m.dive = { vx: v.z / sp * side * 6, vz: -v.x / sp * side * 6, t: 0, was: m.state }; m.state = 'dive'; if (Math.random() < .5) g.stadium?.announce('dive'); break; }
    }
    if (m.state === 'wait') { if ((m.t -= dt) <= 0) m.state = 'out'; pose(m, 0); continue; }
    if (m.state === 'dive') { const D = m.dive; D.t += dt; if (D.t < .45) { pos.x += D.vx * dt; pos.z += D.vz * dt; m.body.rotation.x = Math.min(1.45, D.t * 5); m.body.position.y = Math.sin(D.t / .45 * Math.PI) * .5; } else if (D.t < 1.3) { m.body.position.y = 0; m.body.rotation.x = 1.45; if (Math.random() < dt * 8) g.fx.emit('dust', pos.clone().setY(.2), { vel: V(rnd(-1, 1), .8, rnd(-1, 1)), size: .4, grow: 1.6, life: .8, tint: '#8a6a4a' }); } else { m.body.rotation.x *= .8; if (D.t > 1.6) { m.body.rotation.x = 0; m.state = D.was === 'spray' ? 'out' : D.was; } } continue; }
    if (gone && m.state !== 'home') m.state = 'home';
    if (m.state === 'out') { const c = t.center(), tx = c.x + Math.sin(m.slot) * 3, tz = c.z + Math.cos(m.slot) * 3; if (goTo(tx, tz, 8)) { m.state = 'spray'; m.t = 3.6; } }
    else if (m.state === 'spray') {
      const c = t.center(); turn(m, Math.atan2(c.x - pos.x, c.z - pos.z), dt * 8); pose(m, 1);
      const noz = m.nozzle.getWorldPosition(V(0, 0, 0)), dir = c.clone().add(V(0, .6, 0)).sub(noz).normalize();
      for (let k = 0; k < 3; k++) g.fx.emit('mist', noz, { vel: dir.clone().multiplyScalar(rnd(7, 11)).add(V(rnd(-.8, .8), rnd(-.3, .8), rnd(-.8, .8))), size: .25, grow: 2.2, life: .7, tint: '#f4f6f8', opacity: .55 });
      if (Math.random() < dt * 2) sfx.spray(noz, 1);
      job.spray += dt; if (job.spray > 2.5 && !t.doused) { t.doused = true; for (let i = g.fires.length - 1; i >= 0; i--) if (g.fires[i].pos.distanceTo(c) < 6) g.fires.splice(i, 1); g.stadium?.cheer(.35); }
      if ((m.t -= dt) <= 0 && t.doused) { m.state = 'proud'; m.t = 1.2; }
    }
    else if (m.state === 'proud') { pose(m, 2); m.arms[0].rotation.x = -2.8 + Math.sin(g.time * 12) * .2; if ((m.t -= dt) <= 0) m.state = 'home'; }
    else if (m.state === 'home') { const d = job.door; if (goTo(d.x + d.sx * 3, d.z + d.sz * 3, 5)) { m.state = 'off'; m.busy = false; m.root.visible = false; } }
  }
  C.jobs = C.jobs.filter(j => j.men.some(m => m.job === j && m.state !== 'off'));
}
const turn = (m, want, k) => { let d = want - m.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); m.yaw += d * Math.min(1, k); m.root.rotation.y = m.yaw; };
function run(m, k) { const sw = Math.sin(m.walk) * .8 * k; m.legs[0].rotation.x = sw; m.legs[1].rotation.x = -sw; m.arms[0].rotation.x = -sw * .9; m.arms[1].rotation.x = -.9; m.body.position.y = Math.abs(Math.cos(m.walk)) * .06 * k; m.body.rotation.x = .15 * k; m.ext.rotation.x = 0; }
function pose(m, kind) { // 0 ready, 1 spraying, 2 thumbs up
  for (const l of m.legs) l.rotation.x *= .7; m.body.position.y = 0;
  if (kind === 1) { m.legs[0].rotation.x = .35; m.legs[1].rotation.x = -.2; m.arms[0].rotation.x = -1.3; m.arms[1].rotation.x = -1.1; m.body.rotation.x = .2; m.ext.rotation.x = -.3 + Math.sin(m.walk += .3) * .04; }
  else { m.arms[0].rotation.x = kind === 2 ? -2.8 : 0; m.arms[1].rotation.x = -.8; m.body.rotation.x = 0; m.ext.rotation.x = 0; }
}

// ---------- what the crowd and the announcer react to ----------
const LINES = {
  crash: ['OHHHHH! Somebody call their mother!', 'That one is gonna leave a mark on the dirt AND the soul!', 'Folks, THAT is why we sell earplugs!', 'Section 112 felt that one in their fillings!', 'The physics department is CRYING right now!', 'Somebody check if that truck still has a menu!'],
  air: ['BIG AIR! BIG, BIG AIR!', 'Look at the HANG TIME on that lunch wagon!', 'Somebody file a flight plan!', 'That truck has frequent flyer miles now!'],
  wreck: ['TOTALED! Fire crew, you\'re up!', 'That truck is now a FOOD SALAD!', 'Get the extinguishers, boys!', 'Another one bites the GRAVY!', 'Put it on the scoreboard! And then put it OUT!'],
  roof: ['It\'s on its ROOF! The crowd is ON ITS FEET!', 'Wheels up! WHEELS UP!'],
  wave: ['The crowd\'s doing the wave. Somebody WRECK something!', 'Wave\'s going around, folks. Don\'t make them do it twice.'],
  boom: ['KA-BOOM! That\'s coming out of somebody\'s deposit!', 'Fire marshal says that\'s FINE. Fire marshal is WRONG!'],
  dive: ['Crew member DOWN! He\'s okay! He\'s okay!', 'Watch the crew, ya maniacs!', 'Dive! DIVE! Great form, Doug!'],
  toast: ['Somebody drove THROUGH the pyro! Medium rare!', 'That\'s not a car wash, buddy!', 'Flame-broiled! Just like the menu says!', 'The pyro guy did NOT plan for that!', 'Ooh, crispy edges!'],
  gauntlet: ['FIRE IN THE HOLE!', 'Light \'em UP, Gary!', 'Pyro budget: GONE. Worth it!'],
  out: ['Fire\'s out! Give it up for the Dome Safety Crew!', 'Extinguished! The crew gets a raise! (They do not.)'],
};
function hypeSystem(g, fans) {
  const H = g.stadium = { hype: 0, show: 0, lastLine: -9, calm: 0, wave: -9, waveT: 0, track: new WeakMap(), banner: { text: 'MONSTER MASH', sub: 'SUNDAY! SUNDAY! SUNDAY!', t: 0, col: GOLD }, wrecks: 0, pyroQ: [] };
  H.announce = (kind, force) => { if (!force && g.time - H.lastLine < 5) return; H.lastLine = g.time; g.feed.unshift({ who: 'Announcer', s: pick(LINES[kind]), t: 3.2, color: GOLD }); g.feed.length = Math.min(g.feed.length, 5); };
  H.cheer = k => { sfx.cheer(k); };
  H.flashBoard = (text, sub, col = GOLD, t = 3) => { H.banner = { text, sub, t, col }; };
  H.bump = (k, at, kind) => {
    H.hype = Math.min(1, Math.max(H.hype, k) + k * .25); H.calm = 0; H.waveT = 0; CROWD.uWaveOn.value = 0;
    if (kind === 'ooh') { sfx.ooh(k); return; }
    sfx.cheer(k);
    if (at) H.focus = { p: at.clone(), t: 2.5 };
    if (k > .7) for (let i = 0; i < 2; i++) H.pyroQ.push({ t: g.time + i * .25, i: nearestPyro(g, at) + i });
  };
  crowdGift(g, H, A, B); return H;
}
function nearestPyro(g, at) { if (!at) return Math.floor(Math.random() * g.pyros.length); let best = 0, bd = Infinity; g.pyros.forEach((p, i) => { const d = p.distanceTo(at); if (d < bd) { bd = d; best = i; } }); return best; }

export const stadium = {
  id: 'stadium', name: 'The Tater Dome', place: 'Indoor arena', surface: 'dirt', song: 'stadium', grain: .5,
  puddles: { n: 8, rects: [[-58, -34, 58, 34]], size: [2, 3.5] },
  blurb: 'Monster Mash Sunday at the county arena. Jump the bus row, fly the tabletops, crush the car line, dodge the pyro and make eight thousand fans scream. Get totaled and the Dome Safety Crew runs out to hose you down. Try not to run them over.',
  mudPits(g) { // Monster Mash Sunday's mud bog between the bus jump and the east tabletop, and a smaller hole the water truck overdid on the west side
    const a = findMudSpot(g, [[28, -14], [28, 14], [-28, -14]], 7, 4.6, 3); if (a) mudPit(g, a[0], a[1], 7, 4.6, 0);
    const b = findMudSpot(g, [[-28, 14], [-28, -14], [28, 14]], 5, 3.6, 3); if (b) mudPit(g, b[0], b[1], 5, 3.6);
  },
  build(g) {
    const S = g.S; g.noBake = g.noBake || [];
    S.background = new THREE.Color('#07060a'); S.fog = new THREE.Fog('#16121c', 80, 200);
    g.add(new THREE.HemisphereLight('#d8dcff', '#4a3424', 1.15));
    keyLight(g, '#fff4e4', 2.6, V(.1, 1, .16), 50);
    g.bounds = { x: A - 1, z: B - 1 };
    const pts = lap();

    // ---------- the floor: hauled-in dirt, packed, rutted, with a few mud holes ----------
    const dirt = paint(512, 512, (c, w, h) => { c.fillStyle = '#6b4a30'; c.fillRect(0, 0, w, h); const wrap = f => { for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) { c.save(); c.translate(dx, dy); f(); c.restore(); } };
      for (let i = 0; i < 26; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(40, 130), col = pick(['44,28,16', '142,104,68', '92,58,34']); wrap(() => { const gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${col},.42)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); }); }
      speckle(c, w, h, 15000, ['#7a5636', '#5a3e28', '#84603e', '#4e3622', '#8a6a4a'], 2);
      for (let i = 0; i < 460; i++) { const x = rnd(6, w - 6), y = rnd(6, h - 6), q = rnd(1, 3.6), a = rnd(0, 3); c.fillStyle = 'rgba(26,15,8,.42)'; c.beginPath(); c.ellipse(x + 1, y + 1.6, q, q * .7, a, 0, 7); c.fill(); c.fillStyle = pick(['#7f5c3b', '#725034', '#8a6744']); c.beginPath(); c.ellipse(x, y, q * .9, q * .6, a, 0, 7); c.fill(); } }); // hauled-in loam: damp, dry, clods the size of a fist
    dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping; dirt.repeat.set(17, 12);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(2 * A + 6, 2 * B + 6), toon('#fff', { map: dirt })); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; g.add(fl);
    wear(g, 2 * A, 2 * B, { dark: '#2a1a10', light: '#a8845a', patches: 110, tracks: 60, stains: 14, strength: 1.7, extra(c, W, H, ppm) { // the racing line round the infield, run in dark and tacky, with ruts off the bus jump and a pale dusty rim
      const X = x => W / 2 + x * ppm, Z = z => H / 2 + z * ppm; c.lineCap = 'round';
      for (let k = 0; k < 46; k++) { const o = rnd(-5, 5), a = rnd(0, 6.3); c.strokeStyle = `rgba(0,0,0,${rnd(.05, .13)})`; c.lineWidth = rnd(.3, 1.1) * ppm; c.beginPath(); c.ellipse(X(rnd(-.6, .6)), Z(0), (A - 16 + o) * ppm, (B - 13 + o * .7) * ppm, 0, a, a + rnd(.7, 2.4)); c.stroke(); }
      for (let k = 0; k < 26; k++) { const z = rnd(-4.6, 4.6), s = pick([-1, 1]); c.strokeStyle = `rgba(0,0,0,${rnd(.08, .2)})`; c.lineWidth = rnd(.3, .8) * ppm; c.beginPath(); c.moveTo(X(s * 17), Z(z)); c.quadraticCurveTo(X(s * 27), Z(z + rnd(-1, 1)), X(s * 36), Z(z * .8)); c.stroke(); }
      for (let k = 0; k < 90; k++) { const a = rnd(0, 6.3), x = X(Math.cos(a) * (A - 3)), y = Z(Math.sin(a) * (B - 3)), q = rnd(2, 6) * ppm, gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); }
    } }); // donuts, ruts, the morning practice laps

    // ---------- the wall: concrete with sponsor boards, a catch fence above, four crew doors ----------
    const ads = [['TATER HAUL FREIGHT', 'WE DO NOT BRAKE', '#f4efe2', '#8a1a14'], ["MOM'S SKILLET", 'PIE 24 HRS', '#c4161c', '#fff'], ['FRY GULCH FUEL', 'LAST GAS 140 MI', '#ffd84a', '#c4161c'], ['PICKLE PETE\'S BAIL BONDS', 'WE\'LL GET YOU OUT OF A JAM (OR BRINE)', '#2a6a2a', '#fff'],
      ['LARD-O-MATIC', 'NOW 40% MORE LARD', '#fff', '#c4161c'], ['SLAW & ORDER', 'ATTORNEYS AT SLAW', '#1c2f55', '#ffd84a'], ['EARPLUGS $9', 'YOU WILL WANT THEM', '#111', '#ff6a1a'], ['CRINKLE CUT COMMONS', 'CLOSING SALE · EVERYTHING', '#ff4fa3', '#fff'], ['SPUDSON FREIGHT', 'HOW\'S MY DRIVING?', '#eeeae0', '#1c2f55'], ['COLD BEER $14', 'WARM BEER $13', '#2f6fb0', '#fff']];
    const adT = paint(2048, 128, (c, w, h) => { const bw = w / ads.length; ads.forEach(([a, b, bg, fg], i) => { const x = i * bw; c.fillStyle = bg; c.fillRect(x, 0, bw, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(x + bw - 3, 0, 3, h); words(c, a, x + bw / 2, h * .38, Math.min(40, bw * 1.5 / a.length), fg); c.font = '700 15px Rubik, Arial'; c.fillStyle = fg; c.textAlign = 'center'; c.fillText(b, x + bw / 2, h * .78); }); grime(c, w, h, 2200, .22); });
    adT.wrapS = THREE.RepeatWrapping;
    const doorAt = i => { const p = pts[i]; return DOORS.some(d => Math.hypot(p[0] + p[2] - d.x, p[1] + p[3] - d.z) < 3.4); };
    const wallPts = pts; const wallM = toon('#fff', { map: adT }), capM = toon('#b8b4ac');
    // build the wall in runs between the doors so the doors are real gaps
    const wallGeo = (d0, d1, y0, y1, flip, uScale) => { const geo = ribbon(wallPts, d0, d1, y0, y1, { uScale, flip }); const keep = []; const pos = geo.attributes.position.array, uv = geo.attributes.uv.array, nrm = geo.attributes.normal.array, P2 = [], U2 = [], N2 = [];
      for (let i = 0; i < wallPts.length; i++) { if (doorAt(i)) continue; keep.push(i); for (let k = 0; k < 6; k++) { const j = i * 6 + k; P2.push(pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]); U2.push(uv[j * 2], uv[j * 2 + 1]); N2.push(nrm[j * 3], nrm[j * 3 + 1], nrm[j * 3 + 2]); } }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); return o; };
    const adMesh = new THREE.Mesh(wallGeo(0, 0, 0, 1.5, true, pts.total / ads.length / 2.2), wallM); adMesh.receiveShadow = true; g.add(adMesh);
    g.add(new THREE.Mesh(wallGeo(0, .6, 1.5, 1.5, true, 1), capM));
    g.add(new THREE.Mesh(wallGeo(.6, .6, 0, 1.5, false, 1), toon('#8a8680')));
    // the catch fence: clear panels on posts, there to stop a truck that gets ideas about section 104
    const netT = paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(30,30,34,.75)'; c.lineWidth = 2; for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } });
    netT.wrapS = netT.wrapT = THREE.RepeatWrapping; netT.repeat.set(1, 3);
    const net = new THREE.Mesh(wallGeo(.3, .3, 1.5, 6.5, false, 2), fenceMat(netT, '#9a9aa0')); net.renderOrder = 2; g.add(net);
    const postM = toon('#3a3a40');
    for (let i = 0; i < pts.length; i += 3) { if (doorAt(i)) continue; const p = pts[i]; g.add(PO(new THREE.Mesh(new Cyl(.07, .07, 5.2, 8), postM), p[0] + p[2] * .3, 4, p[1] + p[3] * .3)); }
    // colliders: a tall invisible wall along each segment (a truck can fly; it can't leave)
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length], ax = p[0] + p[2] * .5, az = p[1] + p[3] * .5, bx = q[0] + q[2] * .5, bz = q[1] + q[3] * .5, L = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(bx - ax, bz - az), quat = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw);
      g.solid(null, [[.5, 5, L / 2 + .25]], { pos: V((ax + bx) / 2, 5, (az + bz) / 2), quat });
    }
    // the doors: a steel gate (swings open for the crew), a dark tunnel, an amber beacon, CREW ONLY
    g.doors = DOORS.map(d => {
      const yaw = Math.atan2(-d.sx, -d.sz), grp = new THREE.Group(); grp.position.set(d.x, 0, d.z); grp.rotation.y = yaw; g.add(grp);
      const tun = toon('#0c0a0e'); grp.add(PO(new THREE.Mesh(new Box(6, 3.4, 8), tun), 0, 1.7, -4.6));
      for (const s of [-1, 1]) grp.add(PO(new THREE.Mesh(new Box(.5, 3.6, .7), toon('#8a8680')), s * 3.1, 1.8, -.4));
      const signT = paint(512, 96, (c, w, h) => { c.fillStyle = '#c41a1a'; c.fillRect(0, 0, w, h); words(c, 'CREW ONLY · FIRE SAFETY', w / 2, h / 2, 34, '#fff'); });
      grp.add(PO(new THREE.Mesh(new Box(6.6, .7, .3), [toon('#c41a1a'), toon('#c41a1a'), toon('#c41a1a'), toon('#c41a1a'), toon('#fff', { map: signT }), toon('#c41a1a')]), 0, 3.85, -.4));
      const beaconM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffa020').multiplyScalar(.3) }); beaconM.userData.noBake = true;
      const beacon = PO(new THREE.Mesh(new Ball(.22, 10, 8), beaconM), 0, 4.5, -.4); grp.add(beacon);
      const leaves = [-1, 1].map(s => { const h = new THREE.Group(); h.position.set(s * 2.9, 0, -.2); grp.add(h); const bars = toon('#5a5a62'); for (let k = 0; k < 7; k++) h.add(PO(new THREE.Mesh(new Cyl(.04, .04, 2.6, 6), bars), -s * (.2 + k * .38), 1.4, 0)); h.add(PO(new THREE.Mesh(new Box(2.8, .1, .1), bars), -s * 1.4, 2.65, 0), PO(new THREE.Mesh(new Box(2.8, .1, .1), bars), -s * 1.4, .2, 0)); return h; });
      g.noBake.push(...leaves, beacon);
      g.solid(null, [[3, 5, .4]], { pos: grp.localToWorld(V(0, 5, -.2)), quat: grp.quaternion }); // the gate stops trucks; people slip through
      return Object.assign(d, { leaves, beaconM, open: 0, beacon: 0, swing: 0 });
    });

    stands(g, pts);
    const fans = g.fans = crowd(g, pts);

    // ---------- the ribbon board around the front of the upper deck ----------
    const rb = ROWS[18], rbT = paint(2048, 64, (c, w, h) => { c.fillStyle = '#05040a'; c.fillRect(0, 0, w, h);
      const msgs = [['TATER DOME', GOLD], ['MONSTER MASH SUNDAY', '#ff4a2a'], ['MAKE SOME NOISE!', '#4ad8ff'], ['PLEASE DO NOT FEED THE MONSTER TRUCKS', '#fff'], ['GO BIG DILL!', '#7ad84a'], ['ALL ABOARD THE GRAVY TRAIN', '#d8a838']];
      let x = 20; for (const [m, col] of msgs) { c.font = '900 40px Bungee, Impact'; c.fillStyle = col; c.textBaseline = 'middle'; c.fillText(m, x, h / 2 + 2); x += c.measureText(m).width + 60; c.fillStyle = '#c41a1a'; c.fillRect(x - 38, h / 2 - 6, 12, 12); } });
    rbT.wrapS = THREE.RepeatWrapping;
    const rbM = new THREE.MeshBasicMaterial({ map: rbT, color: new THREE.Color(1.6, 1.6, 1.6), fog: false }); rbM.userData.noBake = true; g.ribbonTex = rbT;
    g.add(new THREE.Mesh(ribbon(pts, rb.d - .05, rb.d - .05, rb.y - 3.7, rb.y - 2.5, { uScale: 70, flip: true }), rbM));

    // ---------- the roof: trusses, light banks, banners, the center-hung scoreboard ----------
    const steel = toon('#2a2a30'), beam = new Box(1, 1, 1);
    const truss = new THREE.InstancedMesh(beam, steel, 64); let ti = 0; const M = new THREE.Matrix4();
    for (let x = -A; x <= A; x += 15) { M.compose(V(x, ROOF - 3, 0), new THREE.Quaternion(), V(.8, 1.6, 2 * B + 50)); truss.setMatrixAt(ti++, M); }
    for (let z = -B; z <= B; z += 18) { M.compose(V(0, ROOF - 4.2, z), new THREE.Quaternion(), V(2 * A + 50, .6, .6)); truss.setMatrixAt(ti++, M); }
    truss.count = ti; g.add(truss); g.noBake.push(truss);
    // light banks: rows of hot white cans either side, and a ring of them over the floor
    const can = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e0').multiplyScalar(6), fog: false }); can.userData.noBake = true;
    const cans = new THREE.InstancedMesh(new Cyl(.35, .45, .5, 10), can, 120); let ci = 0;
    for (let k = 0; k < 40; k++) { const a = k / 40 * Math.PI * 2; M.compose(V(Math.cos(a) * 53, ROOF - 5, Math.sin(a) * 32), new THREE.Quaternion(), V(1, 1, 1)); cans.setMatrixAt(ci++, M); }
    for (const x of [-36, -12, 12, 36]) for (const z of [-37, 37]) for (let k = 0; k < 6; k++) { M.compose(V(x + (k % 3) * 1.1, ROOF - 4.5, z + Math.floor(k / 3) * 1.1), new THREE.Quaternion(), V(1, 1, 1)); cans.setMatrixAt(ci++, M); }
    cans.count = ci; g.add(cans); g.noBake.push(cans);
    // banners: the Dome's hall of flame
    const BAN = [['1987', 'COUNTY DEMO DERBY CHAMPS', '#1f3f7a'], ['HALL OF FLAME', 'GRAVY TRAIN · 3X CHAMPION', '#8a5a24'], ['RETIRED', 'BIG DILL\'S FIRST BODY · RIP', '#2a6a2a'], ['1994', 'LONGEST FIRE · 41 MIN', '#c41a1a'], ['RECORD', 'MOST BUSES JUMPED: 11', '#5a2a7a'], ['NO SMOKING', '(EXCEPT THE TRUCKS)', '#222']];
    BAN.forEach(([a, b, col], i) => { const t = paint(256, 384, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.beginPath(); c.moveTo(0, h); c.lineTo(w / 2, h * .86); c.lineTo(w, h); c.fillStyle = '#07060a'; c.fill(); words(c, a, w / 2, h * .3, a.length > 6 ? 30 : 56, GOLD); c.font = '700 20px Rubik'; c.fillStyle = '#fff'; c.textAlign = 'center'; const wds = b.split(' · '); wds.forEach((s, j) => c.fillText(s, w / 2, h * .55 + j * 26)); c.strokeStyle = GOLD; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h * .8); });
      const x = -A + 15 + i * 21.5, z = (i % 2 ? -1 : 1) * (B + 8), m = PO(new THREE.Mesh(new THREE.PlaneGeometry(4, 6), toon('#fff', { map: t, side: THREE.DoubleSide })), x, ROOF - 9, z); g.add(m); });
    // the scoreboard
    const jb = this.jumbo = makeJumbo(g);
    void jb;

    // ---------- light: beams from the roof, pools on the dirt ----------
    const beamT = paint(16, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.6, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,.9)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    const poolT = paint(128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.6, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    g.beams = ['#ff4fa3', '#4ad8ff', '#ffd84a', '#7aff8a'].map((col, k) => {
      const src = V(Math.cos(k * 1.57 + .7) * 48, ROOF - 5, Math.sin(k * 1.57 + .7) * 29);
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(3.2, .5, 1, 18, 1, true).translate(0, -.5, 0), new THREE.MeshBasicMaterial({ map: beamT, color: col, transparent: true, opacity: .12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolT, color: col, transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
      cone.position.copy(src); g.add(cone, pool); g.noBake.push(cone, pool); cone.renderOrder = 3;
      return { src, cone, pool, ph: k * 1.7, aim: V(0, 0, 0) };
    });

    // ---------- the show: bus row, tabletops, whoops, car crush ----------
    const plate = paint(256, 256, (c, w, h) => { c.fillStyle = '#8a8c90'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 32) for (let x = (y / 32 % 2) * 16; x < w; x += 32) { c.fillStyle = '#b0b2b6'; c.save(); c.translate(x, y); c.rotate(.6); c.fillRect(-9, -2.5, 18, 5); c.restore(); } grime(c, w, h, 900, .3); });
    plate.wrapS = plate.wrapT = THREE.RepeatWrapping; plate.repeat.set(3, 3);
    const steelR = toon('#fff', { map: plate }), dirtM = toon('#6e4c30'), dirtSide = toon('#5a3e28');
    // the bus row: five buses side by side across the middle, a steel ramp each end. Come up short and you land on them.
    for (let k = 0; k < 5; k++) bus(g, -5.4 + k * 2.7, 0, k % 2 ? Math.PI : 0, k);
    rampAt(g, -12.4, 0, 0, Math.PI / 2, 10, 11, 2.5, steelR, { sides: toon('#4a4a50') }); rampAt(g, 12.4, 0, 0, -Math.PI / 2, 10, 11, 2.5, steelR, { sides: toon('#4a4a50') });
    g.solid(null, [[7.4, .1, 5.5]], { pos: V(0, 2.42, 0), quat: new THREE.Quaternion() }); // a smooth top over the crushed roofs so landings aren't a cheese grater
    // the buses are dug into a dirt berm down both sides, ramp toe to ramp toe (Pat 2026-12-14: kept getting stuck here).
    // Before, a truck that came off a ramp edge or a bus roof high-centred on a 2.5 m plank edge or dropped into the slot
    // between bus noses and ramp sides. Now every side of the jump is a slope you roll down. One convex solid per side.
    for (const s of [-1, 1]) {
      const v = [[-17.4, 0, s * 5.5], [17.4, 0, s * 5.5], [-7.4, 2.44, s * 5.5], [7.4, 2.44, s * 5.5], [-7.4, 0, s * 10.5], [7.4, 0, s * 10.5]];
      const faces = [[0, 1, 5, 4], [0, 2, 3, 1], [2, 3, 5, 4], [0, 4, 2], [1, 3, 5]];
      g.convex(v, faces.map(f => [...f]), V(0, 0, 0), new THREE.Quaternion());
      const pos = []; faces.forEach((f, i) => { if (i < 2) return; for (let k = 1; k < f.length - 1; k++) for (const j of [f[0], f[k], f[k + 1]]) pos.push(...v[j]); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
      { const p = geo.attributes.position.array, uv = []; for (let i = 0; i < p.length; i += 3) uv.push(p[i] / (2 * A + 6) + .5, -p[i + 2] / (2 * B + 6) + .5); // the floor's own dirt, running straight up the slope
        for (let i = 0; i < p.length; i += 9) if ((p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]) < 0) { for (let k = 0; k < 3; k++) [p[i + 3 + k], p[i + 6 + k]] = [p[i + 6 + k], p[i + 3 + k]]; const u = uv.splice(i / 9 * 6 + 2, 2); uv.splice(i / 9 * 6 + 4, 0, ...u); }
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.computeVertexNormals(); }
      const berm = new THREE.Mesh(geo, fl.material); berm.castShadow = berm.receiveShadow = true; g.add(berm);
      for (let k = 0; k < 7; k++) { const tire = new THREE.Mesh(new THREE.TorusGeometry(.42, .17, 8, 16), toon('#1c1c1e')); tire.rotation.set(Math.PI / 2 + rnd(-.5, .5), 0, rnd(0, 3)); tire.position.set(-6 + k * 2 + rnd(-.4, .4), 2.1 - .12, s * (6.3 + rnd(0, .4))); tire.position.y = 2.44 - (Math.abs(tire.position.z) - 5.5) * .49 + .05; g.add(tire); } // old tyres half-buried along the crest
    }
    // two dirt tabletops at the ends, in line with the bus jump (Pat 2026-12-14: they used to sit side-on, so a bus jump
    // landed you straight into a 2 m dirt wall). Now: a flat-out bus jump (30 m/s) touches down ~26 m out, gets 8 m of
    // floor to settle, then a long gentle run-up, a short top, a back slope, and 17 m to turn before the end wall.
    // Sloped ends all round, so cross traffic rolls over a shoulder instead of a wall.
    for (const sx of [-1, 1]) {
      const x = sx * 46; bank(g, x, 0, sx * Math.PI / 2, { w: 10, d: 4, h: 2, front: 10, back: 7, ends: 5, mat: dirtM, sideMat: dirtSide, soil: fl });
      for (const sz of [-1, 1]) { const fl2 = new THREE.Group(); fl2.position.set(x + sx * 1.8, 2, sz * 4.7); fl2.add(PO(new THREE.Mesh(new Cyl(.04, .04, 2, 6), toon('#ddd')), 0, 1, 0)); const ft = paint(64, 48, (c, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { c.fillStyle = (i + j) % 2 ? '#111' : '#fff'; c.fillRect(i * 8, j * 8, 8, 8); } }); fl2.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(.8, .6), toon('#fff', { map: ft, side: THREE.DoubleSide })), .4, 1.7, 0)); g.add(fl2); }
    }
    // whoops: a set of dirt rollers down the south straight
    // (rounded humps with sloped ends: the old sharp 0.9 m peaks beached slow trucks, and the 2 m slots between them trapped anyone crossing)
    for (let k = 0; k < 6; k++) bank(g, -20 + k * 8, 32, Math.PI / 2, { w: 12, d: 1, h: .7, front: 2.2, back: 2.2, ends: 2, mat: dirtM, sideMat: dirtSide, soil: fl });
    // the car crush: six junkers nose to tail across the north straight, a little dirt kicker each side
    const cols = ['#c4161c', '#2f6fb0', '#e8e0cc', '#6a8a4a', '#c9b05a', '#d06a2a', '#5ac8c8', '#7a4ab0'];
    for (let k = 0; k < 6; k++) P.junkCar(g, -5 + k * 2, -32, rnd(-.04, .04), pick(cols), { junk: true, mix: { sedan: 4, hatch: 3, wagon: 2, compact: 3, coupe: 2 } }); // narrow ones: they sit 2 m apart
    for (const sx of [-1, 1]) bank(g, sx * 8.2, -32, -sx * Math.PI / 2, { w: 10, d: .6, h: 1.1, front: 4, back: 1.4, ends: 3, mat: dirtM, sideMat: dirtSide, soil: fl });

    // ---------- barrels: pyramids by the bus ramps, a slalom on each straight ----------
    const pyramid = (x, z) => { let k = 0; for (const [n, y] of [[3, 0], [2, 1.2], [1, 2.4]]) for (let i = 0; i < n; i++) { const d = P.oilDrum(g, x + (i - (n - 1) / 2) * .9, z, { kind: ['fuel', 'oil', 'water'][k++ % 3] }); d.body.position.y += y; d.obj.position.y += y; } };
    pyramid(-24, -11); pyramid(24, 11); pyramid(-24, 11); pyramid(24, -11);
    for (let k = 0; k < 5; k++) { P.oilDrum(g, 22 + k * 7, -38, { kind: k % 2 ? 'water' : 'fuel' }); P.oilDrum(g, -26 - k * 7, 38, { kind: k % 2 ? 'water' : 'oil' }); }
    for (let k = 0; k < 4; k++) { P.tireStack(g, -64.5 - k * 1.3, -7, 3); P.tireStack(g, 64.5 + k * 1.3, 7, 3); }

    // ---------- the pits: two real monster trucks on display, their tents and tools ----------
    monster(g, -61, 18, Math.PI * .62, 'dill'); pitTent(g, -62, 31, .3, '#3a8a2a', 'TEAM BIG DILL');
    monster(g, 61, -18, -Math.PI * .38, 'gravy'); pitTent(g, 62, -31, .3, '#8a5a24', 'GRAVY TRAIN RACING');
    for (const [x, z] of [[-55, 11], [-54, 16], [-54, 21], [55, -11], [54, -16], [54, -21]]) P.cone(g, x, z);

    // ---------- pyro: eight flame cannons on the wall cap ----------
    g.pyros = []; const pyroM = toon('#2a2a30');
    for (const [x, z] of [[-36, -B], [0, -B], [36, -B], [-36, B], [0, B], [36, B], [-A, 0], [A, 0]]) { const n = V(Math.sign(x) * (Math.abs(x) === A ? 1 : 0), 0, Math.sign(z)); const px = x + n.x * .3, pz = z + n.z * .3;
      g.add(PO(new THREE.Mesh(new Cyl(.35, .45, .8, 12), pyroM), px, 1.9, pz)); g.add(PO(new THREE.Mesh(new Cyl(.22, .22, .1, 12), toon('#ff6a1a')), px, 2.32, pz)); g.pyros.push(V(px, 2.4, pz)); }

    floorCannons(g);

    setupCrew(g);
    hypeSystem(g, fans);

    g.spawns = [{ pos: V(0, 0, -19) }, { pos: V(0, 0, 19) }, { pos: V(-31, 0, -22) }, { pos: V(31, 0, 22) }, { pos: V(-31, 0, 24) }, { pos: V(31, 0, -24) }, { pos: V(-62, 0, 0) }, { pos: V(62, 0, 0) },
      { pos: V(-38, 0, -36) }, { pos: V(38, 0, 36) }];
    for (const s of g.spawns) s.yaw = Math.atan2(-s.pos.x, -s.pos.z);
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(0, 0, 0), gift: true }, { kind: 'ammo', pos: V(0, 0, 0), gift: true }, { kind: 'oil', pos: V(0, 2.6, 0) }, { kind: 'oil', pos: V(-46, 2.2, 0) }, { kind: 'oil', pos: V(46, 2.2, 0) }, { kind: 'oil', pos: V(0, 0, 39) },
      { kind: 'ammo', pos: V(-23, 0, 0) }, { kind: 'ammo', pos: V(23, 0, 0) }, { kind: 'ammo', pos: V(0, 0, -23) }, { kind: 'ammo', pos: V(-55, 0, -29) }, { kind: 'ammo', pos: V(55, 0, 29) }, { kind: 'ammo', pos: V(0, 0, 23) }];
  },

  onWreck(g, truck, f, killer) {
    const H = g.stadium; if (!H) return; H.wrecks++;
    const c = truck.center();
    H.bump(1, c, 'wreck'); sfx.arenaHorn(); H.announce('wreck', true);
    H.flashBoard('WRECKED!', `${f.char.truck.toUpperCase()}${killer && killer !== f ? ' · BY ' + killer.char.truck.toUpperCase() : ' · SELF-SERVE'}`, '#ff4a2a', 4);
    for (let i = 0; i < g.pyros.length; i++) H.pyroQ.push({ t: g.time + .3 + i * .12, i });
    g.after(1.2, () => { if (!truck.doused) dispatch(g, truck); });
  },
  onBlast(g, p, power) { const H = g.stadium; if (!H || power < .95) return; H.bump(Math.min(1, .45 + power * .25), p, 'boom'); if (Math.random() < .5) H.announce('boom'); },

  update(g, dt) {
    followLight(g);
    const H = g.stadium; if (!H) return;
    CROWD.uTime.value = g.time;
    // ----- watch every truck for something worth screaming about -----
    for (const t of g.trucks) {
      if (t.dead) continue; const v = t.body.velocity, st = H.track.get(t) || { v: V(v.x, v.y, v.z), air: 0, roof: 0, last: -9, check: Math.random() * .1, high: false };
      const dv = Math.hypot(v.x - st.v.x, v.y - st.v.y, v.z - st.v.z); st.v.set(v.x, v.y, v.z);
      if ((st.check -= dt) <= 0) { st.check = .1; const c = t.center(), gy = g.groundAt(c.x, c.z, c.y) ?? 0; st.high = c.y - gy > 1.9; }
      if (st.high) { st.air += dt; if (st.air > .9 && !st.oohed) { st.oohed = true; H.bump(.35, null, 'ooh'); } }
      else { if (st.air > 1.1) { H.bump(Math.min(1, .35 + st.air * .3), t.center(), 'air'); H.announce('air'); H.flashBoard('BIG AIR!', `${t.name.toUpperCase()} · ${st.air.toFixed(1)} SEC`, '#4ad8ff', 2.5); } st.air = 0; st.oohed = false; }
      if (dv > 11 && g.time - st.last > 1.5) { st.last = g.time; const k = Math.min(1, (dv - 9) / 14); H.bump(.3 + k * .6, t.center(), 'crash'); if (k > .35) { H.announce('crash'); H.flashBoard(pick(['OHHHH!', 'CRUNCH!', 'DID YOU SEE THAT?!', 'BRUTAL!']), t.name.toUpperCase(), '#ff4a2a', 2); } }
      if (t.up().y < -.3) { st.roof += dt; if (st.roof > .4 && !st.roofed) { st.roofed = true; H.bump(.6, t.center(), 'roof'); H.announce('roof'); } } else { st.roof = 0; st.roofed = false; }
      H.track.set(t, st);
    }
    // ----- the crowd: hype decays, and if it stays quiet long enough, here comes the wave -----
    H.hype = Math.max(0, H.hype - dt * .12); H.show += (H.hype - H.show) * Math.min(1, dt * 4); H.lift = Math.max(0, (H.lift || 0) - dt * .15); CROWD.uHype.value = Math.max(H.show, H.lift);
    H.calm = H.hype < .12 ? H.calm + dt : 0;
    if (H.calm > 14 && H.waveT <= 0) { H.waveT = 11; H.wave = Math.random() * 6.3; H.announce('wave', true); H.flashBoard('DO THE WAVE!', 'SECTION BY SECTION', '#7aff8a', 4); }
    if (H.waveT > 0) { H.waveT -= dt; H.wave += dt * 1.25; CROWD.uWave.value = Math.atan2(Math.sin(H.wave), Math.cos(H.wave)); CROWD.uWaveOn.value = Math.min(1, H.waveT, 11 - H.waveT); if (H.waveT <= 0) { CROWD.uWaveOn.value = 0; H.calm = 0; } }
    // signs go up when the crowd does
    { const fans = g.fans, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = V(0, 1, 0), S = V(1, 1, 1);
      fans.who.forEach((w, k) => { const up = Math.min(1, H.show * 1.6) * (.5 + .5 * Math.sin(g.time * 2 + w.ph)) + .25; Q.setFromAxisAngle(Y, w.s.yaw); S.setScalar(up > .3 ? 1 : 0.001); M.compose(V(w.s.x, w.s.y + up * .5 + Math.abs(Math.sin(g.time * 6 + w.ph)) * .15 * H.show, w.s.z), Q, S); fans.signs.setMatrixAt(k, M); });
      fans.signs.instanceMatrix.needsUpdate = true; }
    // camera flashes in the stands
    if (Math.random() < dt * (2 + H.show * 30)) { const s = pick(g.fans.seats); g.fx.emit('flash', V(s.x, s.y + 1.2, s.z), { size: .5, grow: .2, life: .07 }); }
    // ----- pyro -----
    for (let i = H.pyroQ.length - 1; i >= 0; i--) { const q = H.pyroQ[i]; if (g.time < q.t) continue; H.pyroQ.splice(i, 1); const p = g.pyros[q.i % g.pyros.length]; sfx.pyro(p); g.fx.light(p.clone().setY(5), 0xff8a30, 6, .6, 30); H.flames = H.flames || []; H.flames.push({ p, t: .7 }); }
    if (H.flames) for (let i = H.flames.length - 1; i >= 0; i--) { const f = H.flames[i]; f.t -= dt; if (f.t <= 0) { H.flames.splice(i, 1); continue; } for (let k = 0; k < 4; k++) g.fx.emit('fire', f.p.clone().add(V(rnd(-.2, .2), 0, rnd(-.2, .2))), { vel: V(rnd(-.8, .8), rnd(13, 18), rnd(-.8, .8)), size: 1.1, grow: 2, life: .6 }); }
    updateCannons(g, dt, H);
    // ----- the crew and their doors -----
    updateCrew(g, dt);
    for (const d of g.doors) { d.beacon = Math.max(0, d.beacon - dt); d.open = Math.max(0, d.open - dt * .12); const busy = g.crew.men.some(m => m.state !== 'off' && m.job?.door === d); d.swing += ((busy ? 1.4 : 0) - d.swing) * Math.min(1, dt * 3);
      d.leaves[0].rotation.y = -d.swing; d.leaves[1].rotation.y = d.swing; d.beaconM.color.setStyle('#ffa020').multiplyScalar(d.beacon > 0 && (g.time * 4 | 0) % 2 ? 5 : .3); }
    // ----- beams sweep the floor, then snap to whatever just happened -----
    if (H.focus) { H.focus.t -= dt; if (H.focus.t <= 0) H.focus = null; }
    for (const b of g.beams) {
      const tgt = H.focus ? H.focus.p.clone().add(V(Math.sin(g.time * 3 + b.ph) * 2, 0, Math.cos(g.time * 3 + b.ph) * 2)) : V(Math.sin(g.time * .23 + b.ph) * 50, 0, Math.sin(g.time * .31 + b.ph * 2) * 29);
      b.aim.lerp(tgt.setY(0), Math.min(1, dt * (H.focus ? 4 : 1)));
      const d = b.aim.clone().sub(b.src), L = d.length(); b.cone.quaternion.setFromUnitVectors(V(0, -1, 0), d.clone().normalize()); b.cone.scale.set(1, L, 1); b.pool.position.set(b.aim.x, .06, b.aim.z);
      b.cone.material.opacity = .08 + H.show * .08;
    }
    g.ribbonTex.offset.x = (g.time * .04) % 1;
    if (g.gravySteam && Math.random() < dt * 4) g.fx.emit('steam', g.gravySteam, { vel: V(rnd(-.3, .3), 1.8, rnd(-.3, .3)), size: .4, grow: 1.8, life: 1.6 });
    // ----- the scoreboard -----
    H.banner.t -= dt; if (H.banner.t <= 0 && H.banner.text !== 'MONSTER MASH') H.banner = { text: H.show > .5 ? 'MAKE SOME NOISE!' : 'MONSTER MASH', sub: H.show > .5 ? 'LOUDER!!' : 'SUNDAY! SUNDAY! SUNDAY!', t: 4, col: H.show > .5 ? '#4ad8ff' : GOLD };
    this.jumbo.draw(g, H, dt);
  },
};

// ---------- the Gauntlet: floor flame cannons down both long sides ----------
// Four squat pyro boxes inside the wall on each straight. Every so often the pyro guy (Gary) runs a pattern: a chase
// down one side and back up the other, the two sides answering each other, a pair at a time, or, rarely, all eight at
// once. Each cannon blinks its lamp and hisses a pilot flame for a beat before it goes, so you can see it coming;
// drive through the column anyway and you get scorched, popped up and shoved back onto the floor (and the crowd loves it).
// Cheap: three instanced meshes, pooled particles, one pooled flash light per burst, no new lights.
const CX = [-48, -17, 17, 48], CZ = B - 2.2, ARM = 1.1, BURN = 1.0;
function floorCannons(g) {
  const pts = []; for (const sz of [-1, 1]) for (const x of CX) pts.push(V(x, 0, sz * CZ));
  const hazard = paint(128, 64, (c, w, h) => { c.fillStyle = '#e8b81a'; c.fillRect(0, 0, w, h); c.fillStyle = '#16141a'; for (let x = -h; x < w + h; x += 24) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 12, h); c.lineTo(x + 12 + h, 0); c.lineTo(x + h, 0); c.fill(); } grime(c, w, h, 160, .3); });
  const base = new THREE.InstancedMesh(new Box(1.5, .55, 1.5), toon('#fff', { map: hazard }), 8), nozzle = new THREE.InstancedMesh(new Cyl(.26, .36, .7, 12), toon('#3a3a42'), 8);
  const lampM = new THREE.MeshBasicMaterial({ color: '#fff' }); lampM.userData.noBake = true;
  const lamp = new THREE.InstancedMesh(new Cyl(.3, .3, .08, 12), lampM, 8), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S1 = V(1, 1, 1), dim = new THREE.Color('#3a1206');
  pts.forEach((p, i) => {
    M.compose(V(p.x, .275, p.z), Q, S1); base.setMatrixAt(i, M); M.compose(V(p.x, .9, p.z), Q, S1); nozzle.setMatrixAt(i, M); M.compose(V(p.x, 1.27, p.z), Q, S1); lamp.setMatrixAt(i, M); lamp.setColorAt(i, dim);
    g.solid(null, [[.75, .65, .75]], { pos: V(p.x, .65, p.z), quat: Q }); // up to the nozzle's lip: a base-high one hung trucks by the belly
  });
  for (const m of [base, nozzle, lamp]) { m.castShadow = m === base; g.add(m); g.noBake.push(m); }
  g.cannons = { lamp, guns: pts.map(p => ({ p, mouth: V(p.x, 1.3, p.z), st: 0, t: 0, hit: new WeakSet() })), next: 9 + Math.random() * 4, shows: 0 };
}
// a pattern: a list of [delay, gun index]. Indices 0-3 are the north side west to east, 4-7 the south side.
const PATTERNS = [
  () => [0, 1, 2, 3, 7, 6, 5, 4].map((i, k) => [k * .28, i]), // the chase: down one side, back up the other
  () => [0, 4, 1, 5, 2, 6, 3, 7].map((i, k) => [Math.floor(k / 2) * .4, i]), // both sides marching together
  () => [[0, 0], [0, 3], [.7, 5], [.7, 6], [1.4, 1], [1.4, 2], [2.1, 4], [2.1, 7]], // call and answer across the floor
  () => [[0, 1], [0, 2], [.9, 5], [.9, 6]], // the middle four
];
function updateCannons(g, dt, H) {
  const C = g.cannons; if (!C) return; const lamp = C.lamp;
  if ((C.next -= dt) <= 0) {
    C.shows++; const finale = C.shows % 5 === 0, seq = finale ? [0, 1, 2, 3, 4, 5, 6, 7].map(i => [0, i]) : PATTERNS[Math.floor(Math.random() * PATTERNS.length)]();
    for (const [d, i] of seq) { const gun = C.guns[i]; if (gun.st === 0) { gun.st = 1; gun.t = -d - ARM; } }
    C.next = (finale ? 16 : 10) + Math.random() * 7;
    C.cheerAt = g.time + ARM + .2; C.cheerK = finale ? 1 : .6;
    if (finale) { H.flashBoard('FIRE IN THE HOLE!', 'ALL EIGHT CANNONS', '#ff6a1a', 3); H.announce('gauntlet', true); } else if (Math.random() < .3) H.announce('gauntlet');
  }
  if (C.cheerAt && g.time >= C.cheerAt) { C.cheerAt = 0; H.cheer(C.cheerK); H.lift = Math.max(H.lift || 0, C.cheerK * .8); H.hype = Math.max(H.hype, .1); }
  const blink = (g.time * 9 | 0) % 2, col = new THREE.Color(); let lit = false;
  C.guns.forEach((gun, i) => {
    if (gun.st === 0) return;
    const was = gun.t; gun.t += dt;
    if (gun.t < -ARM) return; // still waiting its turn
    if (gun.t < 0) { // armed: lamp blinks red, the pilot hisses
      if (was < -ARM) sfx.pyroArm?.(gun.p);
      col.set(blink ? '#ff2a10' : '#3a1206').multiplyScalar(blink ? 3 : 1); lamp.setColorAt(i, col); lit = true;
      if (Math.random() < dt * 30) g.fx.emit('tongue', gun.mouth, { vel: V(rnd(-.3, .3), 2.2, rnd(-.3, .3)), size: .35, grow: .1, life: .3 });
      return;
    }
    if (was < 0) { sfx.pyro(gun.mouth); g.fx.light(V(gun.p.x, 4, gun.p.z - Math.sign(gun.p.z) * 2), 0xff8a30, 7, .7, 26); gun.hit = new WeakSet(); }
    if (gun.t < BURN) { // the column: fire roaring straight up, a little fat at the base
      col.set('#ffb040').multiplyScalar(4); lamp.setColorAt(i, col); lit = true;
      const up = 1 - gun.t * .25, n = dt * 110; for (let k = 0; k < n || Math.random() < n - k; k++) { const q = g.fx.emit('fire', gun.mouth, { vel: V(rnd(-.7, .7), rnd(15, 20) * up, rnd(-.7, .7)), size: .8, grow: 2.6, life: .6, opacity: .5, tint: '#ff7a1a' }); if (q) q.drag = .8; }
      const m = dt * 60; for (let k = 0; k < m || Math.random() < m - k; k++) { const q = g.fx.emit('tongue', gun.mouth, { vel: V(rnd(-.5, .5), rnd(10, 16) * up, rnd(-.5, .5)), size: 1.1, grow: 1.6, life: .5, opacity: .7 }); if (q) q.drag = 1; }
      if (Math.random() < dt * 8) g.fx.emit('ember', gun.mouth, { vel: V(rnd(-2, 2), rnd(6, 10), rnd(-2, 2)), size: .14, grow: .04, life: 1.4 });
      for (const t of g.trucks) { // drove into it: scorched, popped up, shoved back toward the middle
        if (t.dead) continue; const c = t.body.position, dx = c.x - gun.p.x, dz = c.z - gun.p.z;
        if (dx * dx + dz * dz > 2.4 * 2.4 || c.y > 9) continue;
        t.damage(dt * 14, 'Pyro');
        if (!gun.hit.has(t)) { gun.hit.add(t); t.knock(V(dx * .3, 0, -Math.sign(gun.p.z)), 3.2, 1.2); t.body.velocity.y = Math.max(t.body.velocity.y, 3.5); if (Math.random() < .25) t.ignite();
          if (t.fighter?.human) g.stampEvent('toasted', t.fighter); H.bump(.55, t.center(), 'toast'); H.announce('toast', true); H.flashBoard('TOASTED!', t.name.toUpperCase(), '#ff6a1a', 2.2); }
      }
      return;
    }
    gun.st = 0; lamp.setColorAt(i, col.set('#3a1206')); lit = true; // cooled down
    for (let k = 0; k < 3; k++) g.fx.emit('smoke', gun.mouth, { vel: V(rnd(-.4, .4), 2, rnd(-.4, .4)), size: .6, grow: 2.4, life: 1.6, shade: .2 });
  });
  if (lit) lamp.instanceColor.needsUpdate = true;
}

// The center-hung scoreboard: four screens and two LED rings, showing whatever the announcer is yelling about,
// the noise meter, the wreck count, and Spuddy the potato dancing when nothing's happening.
function makeJumbo(g) {
  const grp = new THREE.Group(); grp.position.set(0, 26, 0); g.add(grp);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 288; const ctx = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const scr = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.4, 1.4, 1.4), fog: false }); scr.userData.noBake = true;
  const W = 11, Hh = 6.2, black = toon('#111114');
  grp.add(PO(new THREE.Mesh(new Box(W + .4, Hh + .4, W + .4), black), 0, 0, 0));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, m = new THREE.Mesh(new THREE.PlaneGeometry(W, Hh), scr); m.position.set(Math.sin(a) * (W / 2 + .21), 0, Math.cos(a) * (W / 2 + .21)); m.rotation.y = a; grp.add(m); }
  const ringCv = document.createElement('canvas'); ringCv.width = 1024; ringCv.height = 32; const rc = ringCv.getContext('2d'), ringT = new THREE.CanvasTexture(ringCv); ringT.colorSpace = THREE.SRGBColorSpace; ringT.wrapS = THREE.RepeatWrapping;
  const ringM = new THREE.MeshBasicMaterial({ map: ringT, color: new THREE.Color(1.5, 1.5, 1.5), fog: false, side: THREE.DoubleSide }); ringM.userData.noBake = true;
  for (const y of [-Hh / 2 - 1.1, Hh / 2 + .8]) { grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(W * .62, W * .62, 1, 36, 1, true), ringM), 0, y, 0)); grp.add(PO(new THREE.Mesh(new Cyl(W * .62, W * .62, .2, 36), black), 0, y + (y < 0 ? -.6 : .6), 0)); }
  for (const [x, z] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) grp.add(PO(new THREE.Mesh(new Cyl(.05, .05, ROOF - 26, 6), toon('#222')), x, (ROOF - 26) / 2, z));
  g.noBake.push(grp);
  let acc = 1, last = '';
  const spud = (x, y, s, t) => { // Spuddy, the Dome's mascot, doing a little dance
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 6) * .15); ctx.scale(s, s);
    ctx.fillStyle = '#c8955a'; ctx.beginPath(); ctx.ellipse(0, 0, 40, 54, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#5a3a1a'; for (const [ex, ey] of [[-20, 24], [18, 30], [24, -36]]) { ctx.beginPath(); ctx.arc(ex, ey, 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#fff'; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.arc(s2 * 14, -12, 9, 0, 7); ctx.fill(); } ctx.fillStyle = '#111'; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.arc(s2 * 14 + Math.sin(t * 3) * 3, -11, 4, 0, 7); ctx.fill(); }
    ctx.strokeStyle = '#111'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 8, 14, .2, Math.PI - .2); ctx.stroke();
    ctx.strokeStyle = '#5a3a1a'; ctx.lineWidth = 6; const arm = Math.sin(t * 6) * .8; for (const s2 of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s2 * 38, 4); ctx.lineTo(s2 * 62, -20 - s2 * arm * 20); ctx.stroke(); }
    ctx.fillStyle = '#c41a1a'; ctx.fillRect(-26, -66, 52, 14); ctx.fillRect(-16, -84, 32, 20); // his little cap
    ctx.restore();
  };
  return {
    draw(g2, H, dt) {
      acc += dt; if (acc < 1 / 8) return; acc = 0; const w = 512, h = 288, t = g2.time;
      ctx.fillStyle = '#05040a'; ctx.fillRect(0, 0, w, h);
      const b = H.banner, big = b.text !== 'MONSTER MASH';
      if (big) { const pulse = 1 + Math.sin(t * 12) * .04; ctx.save(); ctx.translate(w / 2, h * .38); ctx.scale(pulse, pulse); words(ctx, b.text, 0, 0, Math.min(84, 900 / b.text.length), b.col, '#000'); ctx.restore(); ctx.font = '700 22px Rubik, Arial'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(b.sub, w / 2, h * .62); }
      else { words(ctx, 'TATER DOME', w / 2, h * .17, 44, GOLD, '#7a1a10'); spud(w * .5, h * .55, .95, t); ctx.font = '900 18px Bungee, Impact'; ctx.fillStyle = '#ff6a3a'; ctx.textAlign = 'center'; ctx.fillText(b.sub, w / 2, h * .86); }
      // the noise meter down the right side, wrecks down the left
      const lv = H.show; for (let i = 0; i < 12; i++) { ctx.fillStyle = i / 12 < lv ? (i > 9 ? '#ff2a1a' : i > 6 ? '#ffd84a' : '#4ae04a') : '#1c1a22'; ctx.fillRect(w - 34, h - 26 - i * 20, 22, 16); }
      ctx.save(); ctx.translate(w - 44, h / 2); ctx.rotate(-Math.PI / 2); ctx.font = '900 13px Rubik'; ctx.fillStyle = '#aaa'; ctx.textAlign = 'center'; ctx.fillText('NOISE-O-METER', 0, 0); ctx.restore();
      ctx.font = '900 13px Rubik'; ctx.fillStyle = '#aaa'; ctx.textAlign = 'left'; ctx.fillText('WRECKS', 12, h - 40); words(ctx, String(H.wrecks), 40, h - 18, 30, '#ff4a2a');
      tex.needsUpdate = true;
      // LED ring: the leader board, scrolling
      const lead = [...g2.fighters].sort((a, c) => c.kills - a.kills).slice(0, 4).map(f => `${f.char.truck.toUpperCase()} ${f.kills}`).join('   ·   ');
      if (lead !== last) { last = lead; rc.fillStyle = '#05040a'; rc.fillRect(0, 0, 1024, 32); rc.font = '900 22px Bungee, Impact'; rc.fillStyle = '#ffd84a'; rc.textBaseline = 'middle'; rc.fillText('LEADERS:  ' + lead + '   ·   TATER DOME   ·   ', 8, 17); ringT.needsUpdate = true; }
      ringT.offset.x = (t * .03) % 1;
    },
  };
}
