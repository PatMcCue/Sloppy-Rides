// LAKE SCHMALTZ: the annual ice-fishing derby on a frozen lake, midday, snowing. The ice is slick:
// everything slides. Ice shacks to splinter, a hockey rink with nets, a pressure ridge to launch off,
// the church fish-fry tent on the shore with its propane, the Walleye Lodge, snowmobiles, pines.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { sfx } from '../fx.js';
import { sky, precip } from './sky.js';
import { roadClosed } from './wayout.js';
import { V, rnd, pick, words, grime, speckle, block, rampAt, bank as hump, decal, keyLight, followLight } from './lkit.js';
import { building } from './buildings.js';
import { waterMaterial } from '../waterkit.js';
import { topple, picnicTable } from './school.js';
import { snowBanks } from './snowbank.js';
import { blob } from '../blobs.js';
import { crushable } from '../dressing.js';
import { iceMachine } from '../gags2.js';

// Ice with something in it. White fractures lie on the surface; darker ones and strings of trapped bubbles sit deeper, slid
// along by the angle you look from, so the sheet has a thickness as you drive over it. Wind has left snow lying in ragged
// tongues, matt where the ice around it shines.
const ICE = { key: 'ice', frag: `
        { vec3 iV = normalize(cameraPosition - vec3(vGrainW.x, 0.0, vGrainW.y)); vec2 iP = iV.xz / max(iV.y, 0.22); float iN = 1.0 - smoothstep(25.0, 110.0, length(vViewPosition));
          float c1 = 1.0 - smoothstep(0.0, 0.055, texture2D(detailMap, vGrainW * vec2(0.043, 0.05)).r), c2 = 1.0 - smoothstep(0.0, 0.2, texture2D(detailMap, (vGrainW + iP * 0.55) * 0.027 + 0.31).r);
          vec4 iD = texture2D(detailMap, (vGrainW + iP * 0.9) * 0.16 + 0.6); float iB = smoothstep(0.72, 0.95, iD.g) * smoothstep(0.46, 0.56, iD.a);
          diffuseColor.rgb *= 1.0 - c2 * 0.34 * (0.35 + 0.65 * iN); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.95, 1.0), clamp(c1 * 0.75 + iB * 0.5 * iN, 0.0, 0.85));
          iSnow = smoothstep(0.525, 0.585, texture2D(grainMap, vGrainW * vec2(0.011, 0.024) + 0.13).r + (gA - 0.5) * 0.22 + (gB - 0.5) * 0.35);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.88, 0.92, 0.98) * (0.93 + gA * 0.14), iSnow * 0.92); }`, frag2: '\n roughnessFactor = mix(roughnessFactor, 0.95, iSnow);' };
const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const LAKE = { x: 0, z: 10, rx: 92, rz: 62 }; // the frozen part, an ellipse
const onIce = (x, z) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((z - LAKE.z) / LAKE.rz) ** 2 < 1;
// A hole's life, counted down in h.t: open water, then ice races in from the rim (FREEZE seconds; what's still open keeps
// shrinking and stops swallowing trucks two thirds of the way), then a frosty patch that bears weight and fades (SCAR).
const HOLES = 7, SCAR = 6, FREEZE = 2.6, HOLE_LIFE = 3.4 + FREEZE + SCAR;
const openK = h => h.t >= SCAR + FREEZE ? 1 : Math.max(0, (h.t - SCAR) / FREEZE); // 1 = open water, 0 = frozen over
const swallows = h => openK(h) > .35;
const OPEN = new THREE.Color('#0b2230'), SLUSH = new THREE.Color('#8aa4b8');
// Holes come out ragged: a handful of broken-ice outlines (blobs.js: punched-out 'blast' holes and long 'split' ones)
// made once per page, each with its own surface, column, light shaft and cracked-rim decal cut to that outline.
// The outline sits at about .9 of the hole's radius, like the old round one; the same numbers decide where you go through.
const HOLE_K = .9;
let _shapes = null;
function holeShapes() {
  if (_shapes) return _shapes;
  _shapes = [];
  for (let n = 0; n < 8; n++) {
    const sh = blob(n % 3 === 2 ? 'split' : 'blast'), pts = sh.ring(HOLE_K);
    const flat = (sign) => { const S = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, sign * z))); return new THREE.ShapeGeometry(S); };
    const surf = flat(-1).rotateX(-Math.PI / 2), under = flat(1).rotateX(Math.PI / 2); // (x, z) in the ground plane, facing up / down
    const bend = (geo, k0, k1, y0, y1) => { const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), r = Math.hypot(x, z); if (r < 1e-5) continue; const t = (y - y0) / (y1 - y0), k = (k0 + (k1 - k0) * t) * sh.at(Math.atan2(z, x)) * HOLE_K / r; P.setXYZ(i, x * k, y, z * k); } geo.computeVertexNormals(); return geo; };
    const K = deepKit();
    _shapes.push({ sh, surf, under,
      well: bend(new THREE.CylinderGeometry(1, 1, 14, 48, 1, true).translate(0, -7, 0), 1.06, 1, 0, -14), // a touch wider than the hole at the top so no ice edge shows
      cap: bend(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).translate(0, -14, 0), 1, 1, 0, 1),
      shaft: bend(new THREE.CylinderGeometry(1, 1, 13, 40, 1, true).translate(0, -6.5, 0), 1.05, 2.9, 0, -13),
      rim: crackTex(sh), frost: frostTex(sh, surf), K });
  }
  return _shapes;
}
// is (x, z) inside hole h's outline, shrunk by k (k = 1: the edge of the open water)?
const inHole = (h, x, z, k = 1) => { const dx = x - h.x, dz = z - h.z, c = Math.cos(h.yaw), s = Math.sin(h.yaw), u = (dx * c - dz * s) / h.r, v = (dx * s + dz * c) / h.r; return u * u + v * v < (h.shp.sh.at(Math.atan2(v, u)) * HOLE_K * k) ** 2; };
const RIM_GEO = new THREE.PlaneGeometry(5.2, 5.2).rotateX(-Math.PI / 2), SLAB_GEO = new Box(.42, .07, .3), SLAB_MAT = toon('#a8cce4');
// ---------- open water: what's under a hole ----------
// the surface of a hole: dark, glassy, rippling (waterkit.js). Each hole has its own so it can skin over on its own.
const holeWater = () => { const m = waterMaterial({ deep: OPEN, constDepth: 8, alpha: [1, 1], scale: 1.4, strength: .7, env: .8 }); m.opacity = .7; return m; };
const holeRim = S => new THREE.MeshBasicMaterial({ map: S.rim, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const holeSkin = S => new THREE.MeshStandardMaterial({ map: S.frost.look, alphaMap: S.frost.time, alphaTest: .99, roughness: .25, metalness: .05, emissive: '#9fe0ff', emissiveIntensity: 0, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
// a vertical gradient (v = 0 at the bottom, 1 at the top) used for the shaft of water under a hole and the light shafts
const vgrad = (stops) => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 256, 0, 0); stops.forEach(([o, col]) => gr.addColorStop(o, col)); x.fillStyle = gr; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
let _deep = null;
function deepKit() { // shared by every hole; built once per page
  if (_deep) return _deep;
  const wellTex = vgrad([[0, '#01070a'], [.55, '#06222c'], [.9, '#1a5566'], [1, '#2f7486']]);
  const shaftTex = vgrad([[0, '#000'], [.7, '#444'], [1, '#fff']]);
  return (_deep = {
    wellMat: new THREE.MeshBasicMaterial({ map: wellTex, side: THREE.BackSide, fog: false }),
    capMat: new THREE.MeshBasicMaterial({ color: '#01070a', fog: false }),
    shaftMat: new THREE.MeshBasicMaterial({ color: '#9fe0f0', alphaMap: shaftTex, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    glowMat: new THREE.MeshBasicMaterial({ color: '#cdf2fb', fog: false }), // the hole seen from below: daylight
    maskMat: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }),
    chunkGeo: new THREE.DodecahedronGeometry(.16, 0), chunkMat: toon('#e4f2fb'),
  });
}
// the ice and the snow under it are not drawn where a hole's mask has marked the screen, so you can see down into the water
const holeCut = m => { Object.assign(m, { stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.KeepStencilOp, stencilFail: THREE.KeepStencilOp, stencilZFail: THREE.KeepStencilOp }); m.userData.noBake = true; return m; };

// How the ice grows across one outline: brightness = how early a spot freezes (white at the rim, black in the middle),
// broken up into crystal needles and feathers. The skin draws it with a falling alphaTest, so the needles race inward.
function frostTex(sh, surf) {
  const W = 256, M = 2.8, off = rnd(0, 6), tri = v => Math.abs((v - Math.floor(v)) * 2 - 1);
  const time = paint(W, W, c => {
    const im = c.createImageData(W, W), D = im.data;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
      const x = (i / W - .5) * M, z = (j / W - .5) * M, a = Math.atan2(z, x), r = Math.hypot(x, z) / (sh.at(a) * HOLE_K), t = a / 6.2832, n = Math.round(9 + Math.sin(off) * 2);
      const big = tri(t * n + .16 * Math.sin(r * 5 + off)), small = tri(t * n * 4 + r * 2.4 + .2 * Math.sin(a * 5 + off)), vein = tri(r * 13 - big * 4.5);
      const f = r * .74 + big * big * .26 + small * .1 + vein * .05 - .1, k = (j * W + i) * 4;
      D[k] = D[k + 1] = D[k + 2] = 255 * Math.min(.995, Math.max(.012, f)); D[k + 3] = 255;
    }
    c.putImageData(im, 0, 0);
  });
  time.colorSpace = THREE.NoColorSpace;
  const look = paint(W, W, c => { // blue-white ice with white feathering
    c.fillStyle = '#b9dcec'; c.fillRect(0, 0, W, W); const pts = sh.ring(HOLE_K), px = v => (v / M + .5) * W;
    for (let i = 0; i < 90; i++) { const [ox, oz] = pick(pts), k = rnd(.75, 1.02); let x = px(ox * k), y = px(oz * k), a = Math.atan2(-oz, -ox) + rnd(-.5, .5); c.lineWidth = rnd(.6, 2); c.strokeStyle = `rgba(255,255,255,${rnd(.35, .9)})`;
      for (let d = 0, n = rnd(5, 13); d < n; d++) { const X = x + Math.cos(a) * 7, Y = y + Math.sin(a) * 7; c.beginPath(); c.moveTo(x, y); c.lineTo(X, Y); for (const s of [-1, 1]) { c.moveTo(X, Y); c.lineTo(X + Math.cos(a + s * 1.05) * 6, Y + Math.sin(a + s * 1.05) * 6); } c.stroke(); x = X; y = Y; a += rnd(-.12, .12); } }
  });
  const geo = surf.clone(), P = geo.attributes.position, uv = new Float32Array(P.count * 2); // the hole's own outline, a hair bigger, with the pictures laid flat over it
  for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / M + .5; uv[i * 2 + 1] = .5 - P.getZ(i) / M; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.scale(1.03, 1, 1.03);
  return { time, look, geo };
}
function crackTex(sh) { // the broken edge round one outline: churned white ice hugging it, cracks running out from its corners
  const W = 512, M = 5.2, px = v => (v / M + .5) * W, pts = sh.ring(HOLE_K);
  return paint(W, W, (c) => {
    c.clearRect(0, 0, W, W);
    const path = (k) => { c.beginPath(); pts.forEach(([x, z], i) => i ? c.lineTo(px(x * k), px(z * k)) : c.moveTo(px(x * k), px(z * k))); c.closePath(); };
    c.save(); c.beginPath(); c.rect(0, 0, W, W); pts.slice().reverse().forEach(([x, z], i) => i ? c.lineTo(px(x * .97), px(z * .97)) : c.moveTo(px(x * .97), px(z * .97))); c.closePath(); c.clip('evenodd'); // nothing over the water
    c.lineJoin = 'round'; for (const [w, a] of [[30, .18], [18, .35], [9, .7], [4, .95]]) { path(1); c.strokeStyle = `rgba(232,245,255,${a})`; c.lineWidth = w; c.stroke(); } // churned white ice right at the edge
    path(1); c.strokeStyle = 'rgba(14,40,60,.55)'; c.lineWidth = 2; c.stroke(); // wet dark lip
    for (let i = 0; i < 30; i++) { // cracks: from the outline, outwards, wandering; more from the spiky bits
      const k = Math.floor(Math.random() * pts.length), [ox, oz] = pts[k], spike = sh.R[k] > 1.15, r0 = Math.hypot(ox, oz);
      if (!spike && Math.random() < .35) continue;
      let a = Math.atan2(oz, ox) + rnd(-.3, .3), x = px(ox), y = px(oz);
      c.strokeStyle = i % 3 ? 'rgba(14,40,60,.85)' : 'rgba(255,255,255,.9)'; c.lineWidth = i % 3 ? rnd(2.5, 4.5) : 2.5; c.beginPath(); c.moveTo(x, y);
      const len = rnd(.12, .32) * W * (spike ? 1.4 : 1); for (let d = 0; d < len; d += 12) { a += rnd(-.25, .25); x += Math.cos(a) * 12; y += Math.sin(a) * 12; c.lineTo(x, y); if (Math.random() < .06) { const b = a + rnd(.5, 1) * (Math.random() < .5 ? -1 : 1); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * 26, y + Math.sin(b) * 26); c.moveTo(x, y); } }
      c.stroke(); void r0;
    }
    c.restore();
  });
}

const SHACKS = [ // name on the door, wall colour, roof colour
  ['THE OFFICE', '#c4161c', '#3a3a40'], ['NO BITES', '#2f6fb0', '#e8e0cc'], ['REEL LIFE', '#e8a020', '#3a2a20'], ['DAD\'S', '#2a8a4a', '#5a3a2a'],
  ['FISH HOUSE 7', '#7a3a8a', '#3a3a40'], ['GONE FISHIN', '#f4ecd2', '#c4161c'], ['WALLEYE WORLD', '#1c2f55', '#e8a020'], ['BAIT & SWITCH', '#d06a2a', '#3a3a40'],
];
let _plank = null; // sun-bleached boards in greys, tinted by each shack's own paint: a little window, nail lines, snow stuck along the bottom
const plankTex = () => _plank || (_plank = paint(256, 256, (c, w, h) => {
  for (let x = 0; x < w; x += 22) { const v = 196 + rnd(-26, 40); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 22, h); for (let i = 0; i < 9; i++) { c.fillStyle = `rgba(0,0,0,${rnd(.04, .13)})`; c.fillRect(x + rnd(1, 18), rnd(0, h * .6), 1.5, rnd(40, 130)); } c.fillStyle = 'rgba(0,0,0,.42)'; c.fillRect(x, 0, 2.5, h); }
  for (const y of [34, 200]) for (let x = 6; x < w; x += 22) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x, y, 3, 3); c.fillRect(x + 9, y, 3, 3); }
  c.fillStyle = '#f2eee2'; c.fillRect(84, 62, 88, 74); const gr = c.createLinearGradient(92, 70, 164, 128); gr.addColorStop(0, '#6d8ca4'); gr.addColorStop(.5, '#25323e'); gr.addColorStop(1, '#4b6478'); c.fillStyle = gr; c.fillRect(92, 70, 72, 58); c.fillStyle = '#fbfdff'; c.beginPath(); c.moveTo(80, 140); c.quadraticCurveTo(128, 124, 176, 140); c.lineTo(176, 146); c.lineTo(80, 146); c.fill();
  for (let i = 0; i < 60; i++) { const x = rnd(0, w), q = rnd(8, 26); c.fillStyle = 'rgba(250,252,255,.55)'; c.beginPath(); c.ellipse(x, h, q, q * rnd(.5, 1.3), 0, 0, 7); c.fill(); }
}));
function shack(g, x, z, yaw, [name, wall, roof]) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(256, 256, (c, w, h) => { c.fillStyle = wall; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(0, y, w, 2); }
    c.fillStyle = '#2a2420'; c.fillRect(w * .32, h * .3, w * .36, h * .7); c.fillStyle = '#f4ecd2'; c.fillRect(w * .26, h * .1, w * .48, h * .14);
    c.font = '900 22px "Permanent Marker", cursive'; c.fillStyle = '#1c1c1c'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h * .17); grime(c, w, h, 200, .15); });
  const side = toon(wall, { map: plankTex() }), body = PO(new THREE.Mesh(new Box(2.4, 2.2, 3), [side, side, side, side, toon('#fff', { map: t }), side]), 0, 1.25, 0); addOutline(body, .03);
  const r = PO(new THREE.Mesh(new Cyl(.01, 2.1, 1, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 1.3), toon(roof)), 0, 2.85, 0); addOutline(r, .03);
  const snowCap = PO(new THREE.Mesh(new Cyl(.01, 1.95, .5, 4, 1).rotateY(Math.PI / 4).scale(1.05, 1, 1.3), toon('#f4f8ff')), 0, 3.12, 0);
  const pipe = PO(new THREE.Mesh(new Cyl(.08, .08, 1.4, 8), chrome()), .7, 3.3, -.8);
  const drift = PO(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 5, 0, 6.2832, 0, Math.PI / 2).scale(1.9, .34, 2.2), toon('#eef3fa')), .25, 0, -.2); // snow blown up round the sills
  const skids = [-.9, .9].map(s => PO(new THREE.Mesh(new Box(.15, .15, 3.4), toon('#5a4030')), s, .08, 0));
  grp.add(body, r, snowCap, pipe, drift, ...skids); grp.traverse(o => o.isMesh && (o.castShadow = true));
  g.smokers.push(grp.localToWorld ? { grp, off: V(.7, 4, -.8) } : null);
  return topple(g, grp, 1.2, 1.3, 1.5, { name: 'Ice shack', points: 150, release: { mass: 220 }, onRelease() { sfx.crunch(1, grp.position); g.say(`Somebody flattened ${name}.`); } });
}
function snowmobile(g, x, z, yaw, col) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  grp.add(PO(new THREE.Mesh(new Box(.9, .5, 2.2), toon(col)), 0, .55, 0), PO(new THREE.Mesh(new Box(.7, .25, 1), toon('#1c1c1c')), 0, .9, -.4));
  grp.add(PO(new THREE.Mesh(new Box(.8, .45, .2), new THREE.MeshStandardMaterial({ color: '#9ab8d0', transparent: true, opacity: .5 })), 0, 1.05, .5));
  for (const s of [-1, 1]) { const ski = PO(new THREE.Mesh(new Box(.12, .06, 1.2), chrome()), s * .5, .08, .9); grp.add(ski); }
  grp.add(PO(new THREE.Mesh(new Box(.6, .3, 1.2), toon('#2a2a2a')), 0, .2, -.6));
  grp.traverse(o => o.isMesh && (o.castShadow = true));
  return topple(g, grp, .45, .5, 1.1, { name: 'Snowmobile', points: 120, release: { mass: 180 } });
}
function pine(g, x, z, s, nd = 1) { // nd: needle density (the far shore ring gets a light dusting)
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const green = toon('#1e4a32', { vc: true, leafy: 'pine' }), snow = toon('#f0f4fa', { vc: true });
  grp.add(PO(new THREE.Mesh(new Cyl(.2 * s, .3 * s, 2 * s, 6), toon('#4a3020')), 0, s, 0));
  for (let k = 0; k < 3; k++) { grp.add(PO(new THREE.Mesh(pineTier((2 - k * .5) * s, 2.4 * s, undefined, { needles: nd }), green), 0, (2.2 + k * 1.5) * s, 0)); grp.add(PO(new THREE.Mesh(pineTier((1.4 - k * .4) * s, 1 * s, undefined, { needles: 0 }), snow), 0, (2.9 + k * 1.5) * s, 0)); }
  grp.traverse(o => o.isMesh && (o.castShadow = true)); return grp;
}

// the plowed road in from town, past the lodge to where the pickups park, and the ice road that leaves it for the shacks out on the bay (laid by horizons.js)
export const PLOWED = [[[56, -51], [56, -70], [57, -90], [66, -128], [112, -164], [200, -184], [330, -178], [520, -214], [800, -230], [1200, -300]], [[66, -128], [44, -200], [14, -330], [80, -520], [160, -700]]];
export const lake = {
  id: 'lake', bloom: 1.7, name: 'Lake Schmaltz', place: 'Frozen lake', surface: 'dirt', song: 'lake',
  puddles: null,
  blurb: 'The ice-fishing derby, at noon, in a snowstorm. The ice is slick, so everything slides. Explosions blow holes in it: drive into open water and you go through. Splinter the fish shacks, jump the pressure ridge, and stay away from the fish-fry propane.',
  build(g) {
    const S = g.S; g.smokers = [];
    S.background = new THREE.Color('#c8d4e4'); S.fog = new THREE.Fog('#c3d5ea', 95, 350);
    sky(g, { top: '#3f74bc', top2: '#6f9fd6', mid: '#b4cfea', bot: '#e2ebf4', ground: '#d0dae8', dir: V(.2, .55, -.8), body: 'sun', bodySize: 34, bodyColor: '#f4f0e8', glowInner: 'rgba(255,255,250,.6)', glowOuter: 'rgba(220,230,255,.2)',
      clouds: { n: 44, lit: '#f4f6fa', shade: '#a8b4c8', rim: null, el: [.03, .5], opacity: .95, drift: .006 }, birds: 'crows' });
    g.add(new THREE.HemisphereLight('#cfe0ff', '#8fa6c4', 1.3));
    keyLight(g, '#fff0d4', 2.1, V(.2, .55, -.8), 50);
    g.bounds = { x: 112, z: 86 };
    g.addWater({ y: .02, test: (x, z) => g.holes.some(h => swallows(h) && inHole(h, x, z, .92 * openK(h))), envAt: V(0, 3, 0) });
    { const w = new THREE.Mesh(holeShapes()[0].surf, holeWater()); w.position.y = -500; g.add(w); } // so the hole water's shader is built (and gets the reflections) before the match, not at the first hole
    { // the rest of a hole, and one fish of each kind: their shaders are built behind the loading card too (app.js adds g.warmups to its warm-up group)
      const K = deepKit(), S = holeShapes()[0], blend = holeSkin(S), plane = m => { const o = new THREE.Mesh(RIM_GEO, m); o.receiveShadow = true; return o; }; blend.transparent = true;
      g._fish = { list: FISH.map((_, k) => ({ m: fishModel(k), k })), t: 0, fresh: true }; for (const f of g._fish.list) f.m.visible = false;
      g.warmups = [K.wellMat, K.capMat, K.shaftMat, K.glowMat, K.maskMat, K.chunkMat, holeRim(S), holeSkin(S), blend].map(plane).concat(g._fish.list.map(f => f.m));
    }
    { // the broken ice in and around every hole: one draw each for the floating bits, the slabs and the slabs' ink, however many holes are open (writeBits)
      const ink = addOutline(new THREE.Mesh(SLAB_GEO, SLAB_MAT), .02), inst = (geo, m, n) => { const I = new THREE.InstancedMesh(geo, m, n); I.count = 0; I.frustumCulled = false; I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.raycast = () => {}; return I; };
      g.iceBits = { chunk: inst(deepKit().chunkGeo, deepKit().chunkMat, HOLES * 7), slab: inst(SLAB_GEO, SLAB_MAT, HOLES * 10), ink: inst(ink.geometry, ink.material, HOLES * 10) }; g.warmups.push(...Object.values(g.iceBits));
      g.cleanups.push(() => Object.values(g.iceBits).forEach(I => I.dispose()));
    }
    g.holes = []; g.danger = (x, z) => g.holes.some(h => swallows(h) && Math.hypot(h.x - x, h.z - z) < h.r * h.shp.sh.max * HOLE_K + 1.5); // rivals steer round open water

    // ---------- snow everywhere, the lake's ice on top: blue-white, scratched, with snow drifts ----------
    const snowT = paint(256, 256, (c, w, h) => { c.fillStyle = '#e9eff7'; c.fillRect(0, 0, w, h); // wind-packed: long low ridges, blue in the hollows
      for (let i = 0; i < 46; i++) { const x = rnd(0, w), y = rnd(0, h), l = rnd(24, 70), b = rnd(-7, 7), t = rnd(3, 9); for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) for (const [o, col] of [[t * .7, 'rgba(150,176,212,.17)'], [0, 'rgba(255,255,255,.4)']]) { c.strokeStyle = col; c.lineWidth = t; c.lineCap = 'round'; c.beginPath(); c.moveTo(x + dx - l, y + dy + o); c.quadraticCurveTo(x + dx, y + dy + b + o, x + dx + l, y + dy + o); c.stroke(); } }
      speckle(c, w, h, 3500, ['#ffffff', '#dce5f0', '#f4f8fc'], 2); });
    snowT.wrapS = snowT.wrapT = THREE.RepeatWrapping; snowT.repeat.set(44, 44);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), toon('#fff', { map: snowT })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; holeCut(ground.material); g.add(ground);
    // The ice itself: the map only holds what's big (deep blue out in the middle, milky thin stuff at the edge, a few cloudy
    // pans, the anglers' holes). The cracks, trapped bubbles and blown snow come from the ground shader's own texture (ICE below).
    const iceT = paint(1024, 700, (c, w, h) => {
      const g2 = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w / 2); g2.addColorStop(0, '#5fa3c8'); g2.addColorStop(.55, '#83bbd8'); g2.addColorStop(.86, '#a9d0e4'); g2.addColorStop(1, '#dbe8f2'); c.fillStyle = g2; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const x = rnd(0, w), y = rnd(0, h), q = rnd(26, 120), col = pick(['206,232,244', '64,128,166', '150,205,224']), gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${col},.3)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); }
      for (let i = 0; i < 26; i++) { const x = rnd(w * .15, w * .85), y = rnd(h * .15, h * .85); c.fillStyle = '#16303e'; c.beginPath(); c.arc(x, y, 3.5, 0, 7); c.fill(); c.strokeStyle = '#e8f2fa'; c.lineWidth = 1.8; c.stroke(); } // auger holes
    });
    const ice = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: iceT, roughness: .34, metalness: .05, envMapIntensity: .8 }));
    ice.scale.set(LAKE.rx, 1, LAKE.rz); ice.position.set(LAKE.x, .015, LAKE.z); ice.receiveShadow = true; holeCut(ice.material); ice.material.userData.groundExtra = ICE; g.add(ice);
    decal(g, 62, 4.6, paint(1024, 76, (c, w, h) => { c.clearRect(0, 0, w, h); words(c, 'SCHMALTZ LAKE ICE DERBY · 41ST ANNUAL', w / 2, h / 2, 42, 'rgba(196,22,28,.6)'); }), LAKE.x, LAKE.z + LAKE.rz * .56, 0, .03, { transparent: true });
    // ---------- under the ice: only ever seen through a hole or when your truck goes down ----------
    // the underside of the ice (faces down, so from above it's invisible), the lake bed, and a murk bubble that hides
    // the sky and the far shore while the camera is underwater
    const under = new THREE.Mesh(new THREE.CircleGeometry(1, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f6878' }));
    under.scale.set(LAKE.rx, 1, LAKE.rz); under.position.set(LAKE.x, -.08, LAKE.z); g.add(under);
    const bedT = paint(256, 256, (c, w, h) => { c.fillStyle = '#2a3a30'; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['#1c2a22', '#38483a', '#4a5a44', '#203026'], 4); });
    bedT.wrapS = bedT.wrapT = THREE.RepeatWrapping; bedT.repeat.set(30, 20);
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: bedT })); bed.scale.set(LAKE.rx, 1, LAKE.rz); bed.position.set(LAKE.x, -13, LAKE.z); g.add(bed);
    for (let i = 0; i < 90; i++) { const a = rnd(0, 6.3), rr = Math.sqrt(Math.random()) * .9; const weed = PO(new THREE.Mesh(new THREE.ConeGeometry(rnd(.08, .2), rnd(1, 3.4), 4), new THREE.MeshBasicMaterial({ color: pick(['#2f4a2a', '#3c5a2c', '#263d24']) })), LAKE.x + Math.cos(a) * rr * LAKE.rx, -12.4, LAKE.z + Math.sin(a) * rr * LAKE.rz); weed.rotation.z = rnd(-.3, .3); weed.position.y = -13 + weed.geometry.parameters.height / 2; g.add(weed); } // lake weed
    const murk = new THREE.Mesh(new THREE.SphereGeometry(34, 24, 12), new THREE.MeshBasicMaterial({ color: '#0b2d36', side: THREE.BackSide, fog: false })); murk.visible = false; g.add(murk);
    // The murk is the lake's own fog, turned dark and close. A second fog object (it was a FogExp2) makes three.js ask for every
    // material's shader again: 72 of them were built in the frame the camera went under. 0 to 18 m follows the old curve.
    const UW = { murk: new THREE.Color('#0b2d36'), bg: new THREE.Color('#0b2d36'), on: false, saved: null, yaw: 0, a: 0 };
    const setUnder = on => {
      UW.on = on;
      const F = g.S.fog;
      if (on) { UW.saved = [F.color.clone(), F.near, F.far, g.S.background]; F.color.copy(UW.murk); F.near = 0; F.far = 18; g.S.background = UW.bg; } else if (UW.saved) { F.color.copy(UW.saved[0]); F.near = UW.saved[1]; F.far = UW.saved[2]; g.S.background = UW.saved[3]; UW.saved = null; }
      murk.visible = on; if (g._snow) g._snow.visible = !on; for (const h of g.holes) { h.deep.visible = !on; h.shaft.visible = on; }
    };
    // when your own truck goes through, the camera follows it down: murky green-blue, daylight pouring through the hole,
    // bubbles streaming up past the cab, the lake bed coming up out of the dark
    g.camOverride = (cam, t, dt) => {
      const s = t.sunk;
      if (!s || s.d < 1.4) { if (UW.on) setUnder(false); return false; }
      const h = s.hole, R = h.r + 3.4, p = t.m.root.position;
      if (!UW.on) { setUnder(true); UW.yaw = Math.atan2(cam.position.z - h.z, cam.position.x - h.x) + .6; UW.a = 0; cam.position.set(h.x + Math.cos(UW.yaw) * R, -1.3, h.z + Math.sin(UW.yaw) * R); }
      UW.a += dt * .22; murk.position.set(h.x, -6, h.z);
      const want = V(h.x + Math.cos(UW.yaw + UW.a) * R, Math.min(-1.3, p.y + 1.8), h.z + Math.sin(UW.yaw + UW.a) * R);
      cam.position.lerp(want, 1 - Math.exp(-dt * 2.5)); cam.lookAt(p.x, p.y + .4, p.z); return true;
    };
    g.underwater = () => UW.on; g.uwCenter = () => murk.position;
    // bubbles: one instanced mesh for every bubble in the lake
    const BUB = 220, bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: .6, depthWrite: false }), BUB);
    bubbles.frustumCulled = false; bubbles.count = 0; g.add(bubbles); g.bubbles = { mesh: bubbles, list: [] };
    // the shoreline: a ring of plowed snowbank with gaps so you can get on and off. Powder, not walls (snowbank.js):
    // crash into one and it bursts and keeps a truck-shaped dent, and you back straight out
    const banks = [];
    for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2; if (i % 5 === 0) continue;
      banks.push({ x: LAKE.x + Math.cos(a) * (LAKE.rx + 3.4), z: LAKE.z + Math.sin(a) * (LAKE.rz + 3.4), yaw: -a + Math.PI / 2, L: 6.6, D: 2.5, H: rnd(1.6, 1.95) }); }
    g.bankTick = snowBanks(g, banks);

    // ---------- on the ice: shacks in a loose village, the rink, the pressure ridge, snowmobiles ----------
    const spots = [[-50, -8], [-40, 14], [-58, 26], [-28, -22], [36, 30], [52, 8], [62, 30], [44, -20], [-12, 44], [16, 46], [-70, 0], [70, 14]];
    spots.forEach(([x, z], i) => shack(g, x, z, rnd(-.6, .6) + (i % 2) * Math.PI / 2, SHACKS[i % SHACKS.length]));
    const sledCols = ['#c4161c', '#e8a020', '#2f6fb0', '#2a8a4a', '#1c1c1c'];
    for (let i = 0; i < 7; i++) { const [x, z] = pick(spots); snowmobile(g, x + rnd(-5, 5), z + rnd(3, 6), rnd(0, 6.3), pick(sledCols)); }
    for (const [x, z] of spots) if (Math.random() < .6) { P.bench(g, x + 2.4, z + rnd(-1, 1), Math.PI / 2); }
    for (let i = 0; i < 10; i++) { const [x, z] = pick(spots); P.oilDrum(g, x + rnd(-4, 4), z + rnd(-4, 4), { kind: Math.random() < .3 ? 'oil' : 'water' }); }
    // hockey rink: boards (low walls), two nets you can shove around, a center-ice logo
    {
      const rx = 6, rz = -6, W = 30, D = 15, board = toon('#f4f4f0'), cap = toon('#c4161c');
      for (const [w, d, x, z] of [[W, .3, rx, rz - D / 2], [W, .3, rx, rz + D / 2], [.3, D - 6, rx - W / 2, rz], [.3, D - 6, rx + W / 2, rz]]) { // in sections that knock flat when a truck hits them: as one welded wall this was the stickiest thing on the lake
        const long = w > d, len = long ? w : d, n = Math.round(len / 5);
        for (let k = 0; k < n; k++) { const L = len / n, o = -len / 2 + L * (k + .5), sec = new THREE.Group(), wall = new THREE.Mesh(new Box(long ? L - .04 : w, 1.1, long ? d : L - .04), board); addOutline(wall, .02); sec.position.set(x + (long ? o : 0), 0, z + (long ? 0 : o));
          sec.add(PO(wall, 0, .55, 0), PO(new THREE.Mesh(new Box(long ? L : w + .1, .1, long ? d + .1 : L), cap), 0, 1.15, 0));
          topple(g, sec, long ? L / 2 - .05 : .15, .55, long ? .15 : L / 2 - .05, { name: 'Rink boards', points: 20, mat: 'wood', release: { mass: 45 } }); } }
      const rinkT = paint(1024, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(196,22,28,.75)'; c.fillRect(w / 2 - 4, 0, 8, h); c.fillStyle = 'rgba(31,111,176,.7)'; c.fillRect(w * .33, 0, 8, h); c.fillRect(w * .66, 0, 8, h);
        c.strokeStyle = 'rgba(31,111,176,.8)'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, 70, 0, 7); c.stroke(); words(c, 'SCHMALTZ', w / 2, h / 2 - 12, 34, 'rgba(196,22,28,.8)'); words(c, 'PICKEREL', w / 2, h / 2 + 22, 24, 'rgba(31,111,176,.8)');
        c.fillStyle = 'rgba(196,22,28,.6)'; c.fillRect(w * .06, 0, 5, h); c.fillRect(w * .94, 0, 5, h); });
      decal(g, W, D, rinkT, rx, rz, 0, .03, { transparent: true });
      for (const s of [-1, 1]) { const net = new THREE.Group(); net.position.set(rx + s * 12, 0, rz); net.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
        const red = toon('#c4161c'); net.add(PO(new THREE.Mesh(new Box(1.8, .08, .08), red), 0, 1.2, 0)); for (const x of [-.9, .9]) net.add(PO(new THREE.Mesh(new Box(.08, 1.2, .08), red), x, .6, 0));
        net.add(PO(new THREE.Mesh(new Box(1.8, 1.2, 1), new THREE.MeshBasicMaterial({ color: '#fff', wireframe: true, transparent: true, opacity: .6 })), 0, .6, -.5));
        topple(g, net, .9, .6, .5, { name: 'Hockey net', points: 200, release: { mass: 40 }, onRelease() { g.say('He shoots, he... is a food truck.'); } }); }
      iceMachine(g, rx, rz, W, D);
    }
    // the pressure ridge: a buckled seam of ice slabs across the lake, with two clean launch ramps
    {
      const slab = new THREE.MeshStandardMaterial({ color: '#a8d0e8', roughness: .38, metalness: .05, transparent: true, opacity: .9 });
      for (let i = 0; i < 18; i++) { const x = -20 + i * 2.4, z = 26 + Math.sin(i * .9) * 2; if (![0, 1, 2, 6, 7, 15, 16, 17].includes(i)) continue; // three clumps, with truck-wide leads of open ice between them and a clear lane each side of the ramps (a slab hard against a ramp made a corner trucks jammed in)
        const m = PO(new THREE.Mesh(new Box(2.2, rnd(.8, 1.8), rnd(.5, 1)), slab), x, .4, z); m.rotation.set(rnd(-.5, .5), rnd(-.4, .4), rnd(-.3, .3)); addOutline(m, .02); g.add(m);
        (g.noBake || (g.noBake = [])).push(m); crushable(g, x, z, 1.3, t => { m.visible = false; t.body.velocity.x *= .93; t.body.velocity.z *= .93; const at = V(x, .8, z); P.glassBurst(g, at, 16, .7); for (let k = 0; k < 10; k++) g.fx.emit('dust', at.clone(), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .5, grow: 1.6, life: .9, tint: '#e4f2fa' }); }, { min: 2, mat: 'stone' }); } // buckled ice breaks when a truck hits it (welded down, every slab was a wall nobody saw coming)
      // each launch is a tabletop: up, a flat top over the ridge, down. Two bare ramps left a 4.5 m slot between their
      // high ends, walled by slabs, that swallowed any truck which came up short
      const rampIce = new THREE.MeshStandardMaterial({ color: '#9ccbe6', roughness: .3, metalness: .05 }), rampSide = new THREE.MeshStandardMaterial({ color: '#7fb2d4', roughness: .35 }); // packed, opaque: see-through ice made the ramps vanish
      for (const x of [-10.4, 8.8]) hump(g, x, 26.25, 0, { w: 3.6, d: 4.5, h: 1.3, front: 4, back: 4, ends: 2.4, mat: rampIce, sideMat: rampSide }); // sloped sides too: no wall to scrape along
    }
    // a skating oval of cones, a "THIN ICE" warning nobody heeds, kids' sled jump
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; P.cone(g, -30 + Math.cos(a) * 9, 34 + Math.sin(a) * 5); }
    { const sg = paint(256, 160, (c, w, h) => { c.fillStyle = '#ffd84a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 8; c.strokeRect(4, 4, w - 8, h - 8); words(c, 'THIN ICE', w / 2, h * .38, 44, '#111'); c.font = '700 20px Rubik'; c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText('(PROBABLY FINE)', w / 2, h * .75); });
      const grp = new THREE.Group(); grp.position.set(30, 0, 52); grp.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), toon('#fff', { map: sg, side: THREE.DoubleSide })), 0, 1.6, 0), PO(new THREE.Mesh(new Box(.1, 1.2, .1), toon('#5a4030')), 0, .6, 0));
      topple(g, grp, .3, .8, .1, { name: 'Thin ice sign', points: 50, mat: 'wood', release: { mass: 12 } }); }

    // ---------- the shore (south): fish-fry tent, the Walleye Lodge, a parking lot of pickups ----------
    {
      // church fish fry: a striped tent, long tables, fryers, propane bottles lined up like bowling pins
      const tx = -30, tz = -64;
      const stripe = paint(256, 64, (c, w, h) => { for (let x = 0; x < w; x += 32) { c.fillStyle = (x / 32) % 2 ? '#f4f4f0' : '#2f6fb0'; c.fillRect(x, 0, 32, h); } });
      stripe.wrapS = THREE.RepeatWrapping; stripe.repeat.set(4, 1);
      const roof = PO(new THREE.Mesh(new Cone(11, 3, 4, 1, true).rotateY(Math.PI / 4).scale(1.4, 1, .8), toon('#fff', { map: stripe, side: THREE.DoubleSide })), tx, 5, tz); addOutline(roof, .03); g.add(roof);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) block(g, .2, 3.5, .2, toon('#ddd'), tx + sx * 10, 0, tz + sz * 5.5, 0, { outline: 0 });
      const ban = paint(1024, 160, (c, w, h) => { c.fillStyle = '#f4ecd2'; c.fillRect(0, 0, w, h); words(c, 'ST. OLAF\'S FRIDAY FISH FRY', w / 2, h * .38, 58, '#1c2f55', '#ffd84a'); c.font = '700 26px Rubik'; c.fillStyle = '#c4161c'; c.textAlign = 'center'; c.fillText('ALL YOU CAN EAT $12 · LUTEFISK BY REQUEST ONLY · PLEASE DO NOT RAM THE TENT', w / 2, h * .82); });
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(16, 2.5), toon('#fff', { map: ban, side: THREE.DoubleSide })), tx, 4.3, tz + 5.6));
      for (const z of [-2, 2]) for (const x of [-5, 0, 5]) picnicTable(g, tx + x, tz + z, Math.PI / 2);
      for (const x of [-7, -5.6, -4.2]) { // the fryers: steel boxes on legs, full of hot oil. Hit one and it goes over in a sizzling wave
        const grp = new THREE.Group(); grp.position.set(tx + x, .5, tz - 4.2); const st = chrome();
        const tub = PO(new THREE.Mesh(new Box(1.1, .55, 1.1), st), 0, .22, 0); addOutline(tub, .02); grp.add(tub);
        grp.add(PO(new THREE.Mesh(new Box(.95, .02, .95), toon('#c89a30')), 0, .5, 0)); // the oil
        for (const [lx, lz] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) grp.add(PO(new THREE.Mesh(new Cyl(.03, .03, .5, 5), st), lx, -.25, lz));
        const basket = PO(new THREE.Mesh(new Box(.4, .2, .5), toon('#5a5a60')), .2, .58, 0); grp.add(basket);
        const b = new CANNON.Body({ mass: 90, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.55, .5, .55))); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b);
        new P.Breakable(g, { obj: grp, body: b, keep: [basket], hp: 1e9, name: 'Fryer', mat: 'metal', points: 60, size: .8,
          onHit(sev, at, dir) { if (grp.userData.spilt || sev < .4) return; grp.userData.spilt = true; const c = grp.position.clone().add(V(0, .6, 0));
            for (let i = 0; i < 40; i++) g.fx.emit('water', c.clone(), { vel: V(dir.x * 4 + rnd(-3, 3), rnd(1, 4), dir.z * 4 + rnd(-3, 3)), size: .3, grow: .7, life: 1, tint: '#e0b040' });
            for (let i = 0; i < 10; i++) g.fx.emit('smoke', c.clone(), { vel: V(rnd(-1, 1), rnd(1, 2), rnd(-1, 1)), size: .5, grow: 2, life: 1.6, shade: .8 });
            sfx.hiss?.(c); sfx.splash?.(c, .6);
            const t = g.trucks.find(t => t.body.position.distanceTo(b.position) < 4); if (t && Math.random() < .4) t.ignite?.(); } });
      }
      for (let k = 0; k < 6; k++) P.propaneTank(g, tx + 6 + (k % 3) * .8, tz - 4 + Math.floor(k / 3) * .8);
      // the lodge: log walls, a deer-antler sign, a porch
      building(g, { x: 40, z: -72, w: 24, d: 12, floors: 1, gh: 4.4, fh: 2.6, wall: 'log', color: '#7a4a2a', trim: '#3a2412', roof: '#f0f4fa', parapet: false, cornice: false, rooftop: false, lit: .7, sideWindows: true, shops: [{ name: 'BAIT & TACKLE', sub: 'LEECHES · MINNOWS · WAXIES', col: '#ffd84a', theme: 'bait', band: '#3a2412' }, { name: 'FISH FRY', sub: 'FRIDAYS · BROASTED CHICKEN', col: '#f4ecd2', theme: 'diner', band: '#3a2412' }] });
      const roofL = PO(new THREE.Mesh(new Cyl(.01, 9.5, 4, 4, 1).rotateY(Math.PI / 4).scale(1.8, 1, .95), toon('#f0f4fa')), 40, 9, -72); addOutline(roofL, .04); g.add(roofL);
      const ls = paint(1024, 200, (c, w, h) => { c.fillStyle = '#3a2412'; c.fillRect(0, 0, w, h); words(c, 'THE WALLEYE LODGE', w / 2, h * .42, 70, '#f4ecd2'); c.font = '700 26px Rubik'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('BAIT · BEER · BROASTED CHICKEN · WEIGH-IN HERE', w / 2, h * .82); });
      g.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(14, 2.7), toon('#fff', { map: ls })), 40, 8.2, -65.9));
      // derby leaderboard
      const lb = paint(512, 384, (c, w, h) => { c.fillStyle = '#1e4a32'; c.fillRect(0, 0, w, h); words(c, 'DERBY LEADERS', w / 2, 40, 34, '#ffd84a'); c.font = '700 26px "Courier New", monospace'; c.fillStyle = '#f4ecd2'; c.textAlign = 'left';
        [['1. B. LINDQVIST', '7.2 LB'], ['2. "BIG" ARNE', '6.9 LB'], ['3. FATHER TIM', '6.1 LB'], ['4. A BOOT', '4.0 LB'], ['5. FOOD TRUCK?', '---']].forEach(([n, wgt], i) => { c.fillText(n, 24, 110 + i * 52); c.textAlign = 'right'; c.fillText(wgt, w - 24, 110 + i * 52); c.textAlign = 'left'; }); });
      const lbm = new THREE.Group(); lbm.position.set(20, 0, -60); lbm.add(PO(new THREE.Mesh(new THREE.PlaneGeometry(4, 3), toon('#fff', { map: lb, side: THREE.DoubleSide })), 0, 2.6, 0)); for (const s of [-1, 1]) lbm.add(PO(new THREE.Mesh(new Box(.15, 4, .15), toon('#5a4030')), s * 1.8, 2, -.05));
      lbm.traverse(o => o.isMesh && (o.castShadow = true)); topple(g, lbm, 2, 1.8, .2, { name: 'Derby leaderboard', points: 180, release: { mass: 60 } });
      // pickups parked on the shore, a plow pile, a snowman
      const cols = ['#c4161c', '#2f6fb0', '#3a3a3a', '#6a8a4a', '#c9b05a', '#e8e0cc'];
      for (let k = 0; k < 9; k++) if (Math.random() < .7) P.junkCar(g, 60 + k * 4.2, -60, Math.PI + rnd(-.1, .1), pick(cols), { mix: { pickup: 6, suv: 4, wagon: 1 } });
      for (let k = 0; k < 6; k++) P.lampPost(g, -80 + k * 30, -54, Math.PI, 7);
      P.hydrant(g, 10, -58); P.hydrant(g, 70, -50);
      for (let i = 0; i < 4; i++) P.trashCan(g, tx + 12 + i * 2, tz + 6);
      { const sm = new THREE.Group(); sm.position.set(-6, 0, -56); const wh = toon('#f8faff'); sm.add(PO(new THREE.Mesh(new Ball(.9, 12, 10), wh), 0, .8, 0), PO(new THREE.Mesh(new Ball(.65, 12, 10), wh), 0, 2, 0), PO(new THREE.Mesh(new Ball(.45, 12, 10), wh), 0, 2.9, 0), PO(new THREE.Mesh(new Cone(.08, .5, 6).rotateX(Math.PI / 2), toon('#ff7a1a')), 0, 2.9, .6));
        sm.traverse(o => o.isMesh && (o.castShadow = true)); topple(g, sm, .7, 1.5, .7, { name: 'Snowman', points: 75, release: { mass: 30 }, onRelease() { for (let i = 0; i < 20; i++) g.fx.emit('dust', sm.position.clone().setY(1.5), { vel: V(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), size: .5, grow: 2, life: 1.2, tint: '#ffffff' }); } }); }
    }
    // ---------- pines all round; snow falling ----------
    for (let i = 0; i < 90; i++) { const a = Math.random() * Math.PI * 2, r = rnd(1.12, 1.6), x = Math.cos(a) * 118 * r * .85, z = Math.sin(a) * 92 * r * .85; if (z < -40 && Math.abs(x) < 90 && r < 1.25) continue; if (Math.abs(x) < g.bounds.x + 2 && Math.abs(z) < g.bounds.z + 2) continue; if (z < -80 && Math.abs(x - 62) < 14) continue; /* the road in */ g.add(pine(g, x, z, rnd(1.2, 2.4), .3)); } // all of them past the fence
    for (let i = 0; i < 7; i++) { const x = -96 + i * 32 + rnd(-6, 6), z = rnd(81, 84); const s = rnd(.9, 1.4), p = pine(g, x, z, s); g.add(p); g.solid(null, [[.22 * s, s, .22 * s, V(0, s, 0)]], { pos: p.position, quat: p.quaternion, userData: { mat: 'pine' } }); } // inside the fence: solid trunks
    roadClosed(g, PLOWED[0][2][0], -g.bounds.z - 4, 0, 7.4, ['ROAD CLOSED', 'ICE DERBY · PARK ON THE SHORE']);
    precip(g, { n: 1600, speed: [2.2, 3.6], color: '#ffffff', opacity: .9, wind: [1.2, .4], flutter: .8, flakes: true }); g._snow = g.noBake[g.noBake.length - 1];

    g.spawns = [{ pos: V(0, 0, -40), yaw: 0 }, { pos: V(-60, 0, 10), yaw: Math.PI / 2 }, { pos: V(60, 0, -4), yaw: -Math.PI / 2 }, { pos: V(0, 0, 56), yaw: Math.PI },
      { pos: V(-80, 0, -44), yaw: Math.PI / 2 }, { pos: V(84, 0, -40), yaw: -Math.PI / 2 }, { pos: V(-30, 0, 4), yaw: 0 }, { pos: V(30, 0, 14), yaw: Math.PI }];
    g.spawn = { pos: g.spawns[0].pos.clone().setY(1.4), yaw: g.spawns[0].yaw };
    g.pickupSpots = [{ kind: 'oil', pos: V(-30, 0, -56) }, { kind: 'oil', pos: V(6, 0, -6) }, { kind: 'oil', pos: V(-1, 0, 36) }, { kind: 'oil', pos: V(70, 0, 30) },
      { kind: 'ammo', pos: V(-50, 0, 2) }, { kind: 'ammo', pos: V(52, 0, 20) }, { kind: 'ammo', pos: V(40, 0, -56) }, { kind: 'ammo', pos: V(-70, 0, 30) }, { kind: 'ammo', pos: V(20, 0, 60) }];
  },
  // an explosion on the ice blows a hole in it: open black water with a cracked rim, which freezes over again within a few seconds
  onBlast(g, p, power) {
    if (!onIce(p.x, p.z) || p.y > 3 || power < .45) return;
    const r = Math.min(4.6, 1.6 + power * 1.7);
    if (g.holes.some(h => Math.hypot(h.x - p.x, h.z - p.z) < h.r * h.shp.sh.at(Math.atan2(p.z - h.z, p.x - h.x) + h.yaw) + r * .5)) { const h = g.holes.find(h => Math.hypot(h.x - p.x, h.z - p.z) < h.r * h.shp.sh.at(Math.atan2(p.z - h.z, p.x - h.x) + h.yaw) + r * .5); h.t = HOLE_LIFE; thaw(g, h); h.r = Math.min(6, h.r + .6); h.grp.scale.setScalar(h.r); h.deep.scale.set(h.r, 1, h.r); h.shaft.scale.set(h.r, 1, h.r); return; } // widen it
    if (g.holes.length >= HOLES) { const o = g.holes.shift(); o.grp.removeFromParent(); o.deep.removeFromParent(); o.shaft.removeFromParent(); }
    const K = deepKit(), S = pick(holeShapes()), yaw = rnd(0, 6.3);
    const grp = new THREE.Group(); grp.position.set(p.x, 0, p.z); grp.rotation.y = yaw; grp.scale.setScalar(r); g.add(grp);
    // the surface: dark, glassy, rippling water you can see a little way down into
    const water = new THREE.Mesh(S.surf, holeWater()); if (g.waterEnv) water.material.envMap = g.waterEnv; water.position.y = .02; grp.add(water);
    const mask = new THREE.Mesh(S.surf, K.maskMat); mask.position.y = .05; mask.renderOrder = -10; grp.add(mask); // cuts the ice out of the picture here
    const glow = new THREE.Mesh(S.under, K.glowMat); glow.position.y = -.1; grp.add(glow); // from below: the daylight hole
    // the water column under the hole (seen from above), and the light shaft (seen from below); not scaled in y with the hole
    const deep = new THREE.Group(); deep.position.set(p.x, 0, p.z); deep.rotation.y = yaw; deep.scale.set(r, 1, r); deep.add(new THREE.Mesh(S.well, K.wellMat), new THREE.Mesh(S.cap, K.capMat)); g.add(deep);
    const shaft = new THREE.Mesh(S.shaft, K.shaftMat); shaft.position.set(p.x, -.1, p.z); shaft.rotation.y = yaw; shaft.scale.set(r, 1, r); shaft.visible = !!g.underwater?.(); deep.visible = !shaft.visible; g.add(shaft);
    const bits = new THREE.Group(); bits.position.copy(grp.position); bits.rotation.copy(grp.rotation); // the loose ice: only places, drawn by g.iceBits
    // floating brash ice bobbing in the hole
    const chunks = []; for (let k = 0; k < 7; k++) { const a = rnd(0, 6.3), rr = rnd(.15, .75) * S.sh.at(a) * HOLE_K, c = PO(new THREE.Object3D(), Math.cos(a) * rr, .04, Math.sin(a) * rr); c.scale.set(rnd(.6, 1.4), .45, rnd(.6, 1.4)).multiplyScalar(1 / Math.max(1, r * .6)); c.rotation.y = rnd(0, 6); c.userData.ph = rnd(0, 6); bits.add(c); chunks.push(c); }
    const rim = new THREE.Mesh(RIM_GEO, holeRim(S)); rim.position.y = .035; grp.add(rim);
    // the skin that freezes over it, waiting
    const skin = new THREE.Mesh(S.frost.geo, holeSkin(S)); skin.position.y = .042; skin.receiveShadow = true; skin.visible = false; grp.add(skin);
    // broken slabs tipped up around the edge
    const slabs = [];
    for (let k = 0, n = Math.floor(rnd(6, 11)); k < n; k++) { const a = rnd(0, Math.PI * 2), e = S.sh.at(a) * HOLE_K * rnd(1.02, 1.4), s = PO(new THREE.Object3D(), Math.cos(a) * e, .06, Math.sin(a) * e); s.rotation.set(0, -a, 0); s.rotateZ(rnd(.35, .8)); s.scale.set(rnd(.5, 1.6), rnd(.8, 1.3), rnd(.5, 1.5)); bits.add(s); slabs.push(s); } // broken slabs tipped up round the edge
    const at = V(p.x, .2, p.z); sfx.splash(at); sfx.crunch(1.2, at); g.wetScreen?.(at, .9); g.ripple(p.x, p.z, 1.4); g.timers.push({ t: g.time + .4, fn: () => g.ripple(p.x, p.z, .9) });
    for (let k = 0; k < 40; k++) g.fx.emit('water', at.clone().add(V(rnd(-r, r) * .5, 0, rnd(-r, r) * .5)), { vel: V(rnd(-4, 4), rnd(5, 13), rnd(-4, 4)), size: .45, grow: 1.4, life: 1.3 });
    for (let k = 0; k < 14; k++) g.fx.emit('smoke', at.clone(), { vel: V(rnd(-7, 7), rnd(3, 8), rnd(-7, 7)), size: .5, grow: 1.6, life: 1, shade: 1, opacity: .8 });
    g.holes.push({ x: p.x, z: p.z, r, yaw, shp: S, t: HOLE_LIFE, grp, water, deep, shaft, chunks, skin, slabs, rim, mask, bits });
  },
  update(g, dt) {
    followLight(g);
    g.bankTick?.(dt);
    // holes: skin over (the water goes grey, then the hole is gone); anything that drives into open water goes through
    for (let i = g.holes.length - 1; i >= 0; i--) {
      const h = g.holes[i]; h.t -= dt;
      for (const c of h.chunks) { c.position.y = .04 + Math.sin(g.time * 1.7 + c.userData.ph) * .015; c.rotation.z = Math.sin(g.time * 1.3 + c.userData.ph) * .12; }
      const k = openK(h);
      if (k === 1) { if (Math.random() < dt * 7) { const a = rnd(0, 6.3), r = rnd(0, h.r * .8); g.fx.emit('smoke', V(h.x + Math.cos(a) * r, .3, h.z + Math.sin(a) * r), { vel: V(rnd(-.3, .3), rnd(1, 2), rnd(-.3, .3)), size: .8, grow: 3, life: 2.4, shade: 1, opacity: .4 }); } } // open water steams in the cold
      else if (k > 0) freezing(g, h, k, dt);
      else {
        if (!h.shut) { h.shut = true; h.skin.material.alphaTest = .004; h.flash = 1; const at = V(h.x, .1, h.z); sfx.iceLock(at, .9); for (const c of h.chunks) c.visible = false; for (let n = 0; n < 16; n++) { const a = rnd(0, 6.3), r = rnd(0, h.r * .9); g.fx.emit('dust', V(h.x + Math.cos(a) * r, .15, h.z + Math.sin(a) * r), { vel: V(Math.cos(a) * 1.5, rnd(.6, 1.6), Math.sin(a) * 1.5), size: .4, grow: 1.8, life: .9, tint: '#ffffff' }); } }
        h.flash = Math.max(0, h.flash - dt * 2.2); h.skin.material.emissiveIntensity = h.flash * .7;
        const f = Math.min(1, h.t / 2.5); if (f < 1) { h.mask.visible = h.water.visible = h.deep.visible = false; h.skin.material.transparent = true; h.skin.material.opacity = f; h.rim.material.opacity = f; } // the scar blends back into the lake
        for (const s of h.slabs) s.position.y = .06 - (1 - Math.min(1, h.t / SCAR)) * .55; // the tipped slabs settle back in
      }
      if (h.t <= 0) { if ([...g.trucks, ...g.wrecks.map(w => w.truck)].some(t => t.sunk?.hole === h && t.sunk.d < 11)) { h.t = .5; continue; } h.grp.removeFromParent(); h.deep.removeFromParent(); h.shaft.removeFromParent(); g.holes.splice(i, 1); }
    }
    writeBits(g);
    for (const w of g.wrecks) if (w.truck.sunk) sink(g, w.truck, dt); // its driver is back in a new truck; the old one keeps going down
    for (const t of g.trucks) {
      if (t.sunk) { sink(g, t, dt); continue; }
      if (t.dunk) { dunk(g, t, dt); continue; }
      if (t.ghost > 0 || t.dryT > g.time) continue;
      const c = t.body.position, h = g.holes.find(h => swallows(h) && inHole(h, c.x, c.z, .84 * openK(h)));
      if (!h || c.y > 2.5) continue;
      // through the ice: a splash, and the truck drops in. One that still runs heaves itself back out (dunk); a wreck goes under
      const at = V(c.x, .2, c.z); sfx.splash(at); sfx.thud(.8, at); g.wetScreen?.(at, 1); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? .6 : .15);
      g.splash(at, 2.2, { sound: false });
      t.burnT = 0;
      if (t.dead) { goUnder(t, h); h.t = Math.max(h.t, SCAR + FREEZE + 2); } else startDunk(g, t, h);
    }
    for (const t of g.trucks) { const p = t.body.position; t.onIce = onIce(p.x, p.z); }
    updateBubbles(g, dt); updateFish(g, dt);
    // ice-shack stovepipes smoke; trucks on the ice throw up a little snow spray when they slide
    if (Math.random() < .25) { const s = pick(g.smokers); if (s) g.fx.emit('smoke', s.grp.localToWorld(s.off.clone()), { vel: V(rnd(.3, .8), 1.4, rnd(-.2, .2)), size: .6, grow: 2.5, life: 3, shade: .7 }); }
    for (const t of g.trucks) if (t.onIce && !t.dead) { const v = t.body.velocity, sp = Math.hypot(v.x, v.z), side = Math.abs(t.speed()) < sp * .85; if (sp > 6 && side && Math.random() < .6) g.fx.emit('dust', V(t.body.position.x, .3, t.body.position.z), { vel: V(-v.x * .2 + rnd(-1, 1), 1.2, -v.z * .2 + rnd(-1, 1)), size: .6, grow: 2.4, life: .9, tint: '#ffffff' }); }
  },
};

// where every hole's loose ice is now
function writeBits(g) {
  const { chunk, slab, ink } = g.iceBits; let c = 0, s = 0;
  for (const h of g.holes) {
    h.bits.scale.copy(h.grp.scale); h.bits.updateMatrixWorld(true);
    for (const o of h.chunks) if (o.visible) chunk.setMatrixAt(c++, o.matrixWorld);
    for (const o of h.slabs) { slab.setMatrixAt(s, o.matrixWorld); ink.setMatrixAt(s++, o.matrixWorld); }
  }
  for (const [I, n] of [[chunk, c], [slab, s], [ink, s]]) { if (n && !I.parent) g.add(I); if (I.visible !== n > 0) I.visible = n > 0; I.count = n; if (n) I.instanceMatrix.needsUpdate = true; }
}

// the ice closing: needles grow in from the rim, glinting along the front, the loose chunks get caught, cold mist rolls off
function freezing(g, h, k, dt) {
  const M = h.skin.material, p = 1 - k;
  if (!h.skin.visible) { h.skin.visible = true; sfx.freeze(V(h.x, .1, h.z)); }
  M.alphaTest = Math.max(.004, .99 - p * .986); M.emissiveIntensity = .1 + .22 * Math.sin(p * Math.PI);
  h.water.material.color.lerpColors(SLUSH, OPEN, k); h.water.material.roughness = .06 + p * .5;
  for (const c of h.chunks) { c.rotation.z *= k; c.position.y = Math.min(c.position.y, .03 + k * .02); }
  for (let n = Math.floor(dt * 26 + Math.random()); n > 0; n--) { // glints and mist along the front
    const a = rnd(0, 6.3), r = h.r * h.shp.sh.at(a) * HOLE_K * Math.max(.05, k + rnd(-.12, .12)), at = V(h.x + Math.cos(a - h.yaw) * r, .12, h.z + Math.sin(a - h.yaw) * r);
    g.fx.emit(n % 3 ? 'dust' : 'smoke', at, { vel: V(-Math.cos(a - h.yaw) * .8, rnd(.2, .9), -Math.sin(a - h.yaw) * .8), size: n % 3 ? .18 : .5, grow: n % 3 ? .8 : 2, life: n % 3 ? .5 : 1.3, ...(n % 3 ? { tint: '#e6f8ff' } : { shade: 1, opacity: .3 }) });
  }
}
// blown open again: undo whatever had frozen
function thaw(g, h) {
  const M = h.skin.material; h.shut = false; h.skin.visible = false; M.alphaTest = .99; M.transparent = false; M.opacity = 1; h.rim.material.opacity = 1; h.water.material.color.copy(OPEN); h.water.material.roughness = .06;
  h.mask.visible = h.water.visible = true; h.deep.visible = !g.underwater?.(); for (const c of h.chunks) c.visible = true; for (const s of h.slabs) s.position.y = .06;
}
// A live truck in a hole (Pat 2026-12-28: "still just too easy to kill yourself ... any time you drive in a hole"): it drops in to
// the windshield, the water puts out any fire and costs a little health (never the last of it), then it bobs up and lunges
// out over the rim the way it was going. About a second and a half, and the water by itself never wrecks anybody.
const DUNK = { hurt: 8, deep: -.9, down: .5, up: .4, apex: 2.3, clear: 3.2, dry: 1.5 };
function startDunk(g, t, h) {
  const b = t.body, v = b.velocity, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), sp = Math.hypot(v.x, v.z);
  const [dx, dz] = sp > 2.5 ? [v.x, v.z] : [f.x, f.z];
  t.dunk = { t: 0, hole: h, hold: h.t, dir: wayOut(g, t, h, Math.atan2(dx, dz)), yaw: Math.atan2(f.x, f.z), world: t.vehicle.world, out: 0 };
  t.righting = null; t.soakT = 1; if (t.mud) t.mud *= .3; b.collisionFilterMask = 4; t.vehicle.world = { rayTest() {} }; b.wakeUp();
  v.set(v.x * .3, Math.min(v.y, -4), v.z * .3);
  t.damage(Math.min(DUNK.hurt, (t.integrity - 1) / 2), 'Went through the ice'); // half of what's left at most: armour and difficulty can't turn it into a wreck
  t.feel?.(.8, .8, 350, 1.4); g.stampEvent('icebath', null, t);
  if (t.fighter?.human) g.say('Through the ice. Bracing!', 2.4, undefined, 3);
}
// how far a truck has to get from the middle of hole h, heading `a`, to stand on ice again
const rimAt = (h, a) => h.r * h.shp.sh.at(Math.atan2(Math.cos(a), Math.sin(a)) + h.yaw) * HOLE_K + DUNK.clear;
// the heading nearest to `a` that lands on ice: not in another hole, and nothing solid in the way
const _ray = new CANNON.RaycastResult(), _A = new CANNON.Vec3(), _B = new CANNON.Vec3();
function wayOut(g, t, h, a) {
  for (const o of [0, .4, -.4, .8, -.8, 1.3, -1.3, 1.9, -1.9, 2.5, -2.5, Math.PI]) {
    const d = rimAt(h, a + o), sx = Math.sin(a + o), sz = Math.cos(a + o), x = h.x + sx * d, z = h.z + sz * d;
    if (g.holes.some(q => q !== h && openK(q) > 0 && Math.hypot(q.x - x, q.z - z) < q.r * q.shp.sh.max * HOLE_K + 1)) continue;
    _ray.reset(); g.W.raycastClosest(_A.set(h.x, 1.2, h.z), _B.set(x + sx * 3, 1.2, z + sz * 3), { collisionFilterMask: 1, skipBackfaces: true }, _ray);
    if (!_ray.hasHit) return a + o;
  }
  return a;
}
function endDunk(g, t) { const d = t.dunk; t.dunk = null; t.vehicle.world = d.world; if (!(t.ghost > 0)) t.body.collisionFilterMask = -1; t.dryT = g.time + DUNK.dry; }
function dunk(g, t, dt) {
  const d = t.dunk, h = d.hole, b = t.body, p = b.position, v = b.velocity; d.t += dt;
  if (t.dead && !d.out) { endDunk(g, t); goUnder(t, h); h.t = Math.max(h.t, SCAR + FREEZE + 2); return; } // finished off while it was in there
  if (t.ghost > 0 || t.dead) return endDunk(g, t); // towed out, or wrecked on its way through the air
  t.upsideT = t.beachedT = 0; if (t.fighter) t.fighter.stuckT = 0; // nobody needs a tow
  { // level, along its own heading, nose down going in and up coming out
    const pitch = d.out ? -.16 : d.t < DUNK.down ? .3 : -.1, k = 1 - Math.exp(-dt * 7), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, d.yaw, 0, 'YXZ'));
    q.copy(new THREE.Quaternion(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).slerp(q, k)); b.quaternion.set(q.x, q.y, q.z, q.w); b.angularVelocity.scale(1 - k, b.angularVelocity);
  }
  if (!d.out) {
    h.t = Math.max(h.t, d.hold); // the ice waits for it
    const k = 1 - Math.exp(-dt * 9), sink = d.t < DUNK.down, y = sink ? DUNK.deep : -.2, lift = -g.W.gravity.y * dt;
    v.y += (Math.max(-6, Math.min(4, (y - p.y) * 6)) - v.y) * k + lift; v.x += ((h.x - p.x) * .8 - v.x) * k; v.z += ((h.z - p.z) * .8 - v.z) * k;
    const at = V(p.x, .05, p.z);
    if (Math.random() < dt * 40) g.fx.emit('water', at.clone().add(V(rnd(-2, 2), 0, rnd(-2, 2))), { vel: V(rnd(-.8, .8), rnd(1.5, 4), rnd(-.8, .8)), size: .22, grow: 1, life: .5 });
    if (Math.random() < dt * 18) g.fx.emit('smoke', at.setY(.5).add(V(rnd(-1, 1), 0, rnd(-1, 1))), { vel: V(rnd(-.4, .4), rnd(1.2, 2.6), rnd(-.4, .4)), size: .7, grow: 2.6, life: 1.6, shade: 1, opacity: .4 }); // steam off the hot engine
    if (d.t < DUNK.down + DUNK.up) return;
    // out: thrown just far enough to come down on the ice past the rim
    const G = -g.W.gravity.y, up = Math.sqrt(2 * G * (DUNK.apex - p.y)), T = up / G + Math.sqrt(2 * (DUNK.apex - 1.25) / G), R = rimAt(h, d.dir), x = h.x + Math.sin(d.dir) * R - p.x, z = h.z + Math.cos(d.dir) * R - p.z;
    v.set(x / T, up, z / T); d.out = d.t; g.splash(V(p.x, .2, p.z), 1.6); t.feel?.(.6, .4, 220, 1.5); return;
  }
  if (b.collisionFilterMask === 4 && (p.y > 1.5 || v.y < 0)) { b.collisionFilterMask = -1; t.vehicle.world = d.world; } // over the ice: solid again, wheels feel for it
  if (Math.random() < dt * 30) g.fx.emit('water', V(p.x + rnd(-1, 1), p.y - .6, p.z + rnd(-1.6, 1.6)), { vel: V(v.x * .3, rnd(-1, .5), v.z * .3), size: .16, grow: .8, life: .5 }); // dripping
  if (v.y < 1 && t.contacts >= 2 || d.t - d.out > 1.6) endDunk(g, t);
}
// The moment a wreck goes through: from here on it only touches other trucks (not the ice, the lake floor or loose junk), and
// its wheels stop feeling for ground, so two trucks in one hole jostle and stack instead of sinking through each other.
function goUnder(t, h) {
  const b = t.body, v = b.velocity; t.sunk = { d: 0, t: 0, y0: b.position.y, hole: h }; t.righting = null;
  b.collisionFilterMask = 4; t.vehicle.world = { rayTest() {} }; b.wakeUp();
  v.set(v.x * .2, -2, v.z * .2); // the water takes most of its speed
  b.angularVelocity.set(rnd(-.4, .4), 0, rnd(-.6, .6));
}
// Going down: the truck noses over and sinks, fast at first then slowing as it fills, drifting to the middle of the hole
// so it doesn't clip the ice. The surface boils with air and the hot engine throws up steam; bubbles stream off it all
// the way down.
function sink(g, t, dt) {
  const s = t.sunk, h = s.hole, b = t.body, V0 = b.velocity, k = 1 - Math.exp(-dt * 6), lift = -g.W.gravity.y * dt; s.t += dt; s.d = Math.max(s.d, s.y0 - b.position.y);
  // steered by speed, not moved by hand, so another truck in the way can hold it up or push it aside
  const down = s.d < 11 ? Math.max(.7, 3 - s.t * .55) : 0;
  V0.x += ((h.x - b.position.x) * (down ? 1.2 : 0) - V0.x) * k; V0.z += ((h.z - b.position.z) * (down ? 1.2 : 0) - V0.z) * k; V0.y += (-down - V0.y) * k + lift;
  if (s.d < 2.5) h.t = Math.max(h.t, SCAR + FREEZE + .2); // held up near the top by the one below: the ice waits for it
  if (down) {
    if (s.t < .2) { const f = b.quaternion.vmult(new CANNON.Vec3(1, 0, 0)); b.angularVelocity.set(f.x * rnd(.5, .8), rnd(-.3, .3), f.z * rnd(.5, .8)); } // nose down
    else b.angularVelocity.scale(1 - Math.min(1, dt * .6), b.angularVelocity);
  } else b.angularVelocity.set(0, 0, 0);
  const p = b.position, at = V(p.x, .05, p.z), rate = s.t < 4 ? 1 : Math.max(0, 1 - (s.t - 4) / 6);
  const B = g.bubbles; if (B && rate > 0) for (let n = Math.floor(70 * dt * rate + Math.random()); n > 0; n--) B.list.length < 600 && B.list.push({ x: p.x + rnd(-1.1, 1.1), y: p.y + rnd(-.4, 1), z: p.z + rnd(-1.6, 1.6), v: rnd(.4, 1), s: rnd(.04, .16), ph: rnd(0, 6) });
  if (s.t < 5 && Math.random() < dt * 40 * rate) g.fx.emit('water', at.clone().add(V(rnd(-h.r, h.r) * .5, 0, rnd(-h.r, h.r) * .5)), { vel: V(rnd(-.6, .6), rnd(1, 3.5), rnd(-.6, .6)), size: .22, grow: 1, life: .5 }); // boiling surface
  if (s.t < 6 && Math.random() < dt * 14 * rate) g.fx.emit('smoke', at.clone().add(V(rnd(-1, 1), .2, rnd(-1, 1))), { vel: V(rnd(-.4, .4), rnd(1.2, 2.6), rnd(-.4, .4)), size: 1, grow: 3.4, life: 3, shade: 1, opacity: .55 }); // steam off the hot engine
}
// bubbles rise, wobble, speed up as they go, and pop at the surface (a little splash) or flatten out under the ice
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bp = new THREE.Vector3(), _bs = new THREE.Vector3();
function updateBubbles(g, dt) {
  const B = g.bubbles; if (!B) return; const L = B.list;
  if (Math.random() < dt * 3) for (const h of g.holes) if (openK(h) === 1) L.push({ x: h.x + rnd(-h.r, h.r) * .5, y: -3, z: h.z + rnd(-h.r, h.r) * .5, v: 1, s: rnd(.03, .07), ph: rnd(0, 6) }); // the odd burp from below
  let n = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const b = L[i]; b.v = Math.min(3.2, b.v + dt * 2.2); b.y += b.v * dt; b.ph += dt * 7;
    if (b.y > -.06) { if (g.holes.some(h => inHole(h, b.x, b.z)) && Math.random() < .3) g.fx.emit('water', V(b.x, .06, b.z), { vel: V(rnd(-.3, .3), rnd(.8, 1.8), rnd(-.3, .3)), size: .14, grow: 1, life: .35 }); L.splice(i, 1); continue; }
    if (n >= B.mesh.instanceMatrix.count) continue;
    _bp.set(b.x + Math.sin(b.ph) * .06, b.y, b.z + Math.cos(b.ph * .8) * .06); _bs.set(b.s * 1.15, b.s * .85, b.s * 1.15);
    B.mesh.setMatrixAt(n++, _bm.compose(_bp, _bq, _bs));
  }
  B.mesh.count = n; B.mesh.instanceMatrix.needsUpdate = true;
}

// ---------- fish: what swims past when you're down there ----------
// Five Minnesota regulars, built from a few shapes each. Only around while the camera is underwater: a handful at a
// time drift across the view at different depths and speeds, tails flicking, and wander off into the murk.
const FISH = [
  { name: 'walleye', len: .7, body: '#9a8a4a', belly: '#e8e0c0', fin: '#6a5a2a', eye: '#f0f0d0', glow: true, h: .17, stripes: '#5a4a20' }, // big glassy eyes
  { name: 'yellow perch', len: .35, body: '#d8b83a', belly: '#f4ecc0', fin: '#e86a2a', h: .14, bars: '#3a4a20' }, // dark bars, orange fins
  { name: 'northern pike', len: 1.0, body: '#4a6a3a', belly: '#e0e4c8', fin: '#8a5a2a', h: .12, spots: '#d8e0a0', snout: true }, // long, spotted, duck-bill jaw
  { name: 'bluegill', len: .25, body: '#4a6a8a', belly: '#e8a040', fin: '#3a4a5a', h: .2, deep: true, ear: '#101820' }, // round, orange chest, black ear flap
  { name: 'catfish', len: .8, body: '#4a4440', belly: '#c8c0b0', fin: '#3a3430', h: .15, whiskers: true, flat: true }, // whiskers, hugs the bottom
];
function fishModel(k) {
  const F = FISH[k], g = new THREE.Group(), L = F.len, H = F.h * (F.deep ? 1.9 : 1), W = H * (F.flat ? .9 : .55);
  const body = new THREE.Mesh(new THREE.SphereGeometry(.5, 14, 10), toon(F.body)); body.scale.set(L, H, W); g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(.5, 12, 8, 0, Math.PI * 2, Math.PI * .55, Math.PI * .45), toon(F.belly)); belly.scale.set(L * .96, H * 1.02, W * 1.04); g.add(belly);
  const mark = F.stripes || F.bars; if (mark) for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(L * .05, H * .8, W * 1.02), toon(mark)); b.position.set(-L * .25 + i * L * .12, H * .08, 0); g.add(b); }
  if (F.spots) for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(.02, 5, 4), toon(F.spots)); s.position.set(-L * .35 + (i % 5) * L * .15, H * (i < 5 ? .12 : -.05), W * .5 * (i % 2 ? 1 : -1)); g.add(s); }
  if (F.ear) for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.025, 6, 4), toon(F.ear)); e.position.set(L * .22, H * .05, s * W * .5); g.add(e); }
  const finM = toon(F.fin, { side: THREE.DoubleSide });
  const tail = new THREE.Group(); tail.position.x = -L * .48; g.add(tail);
  { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(-L * .28, H * .55); sh.quadraticCurveTo(-L * .2, 0, -L * .28, -H * .55); sh.lineTo(0, 0); tail.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), finM)); }
  { const sh = new THREE.Shape(); sh.moveTo(L * .2, 0); sh.lineTo(L * .05, H * .5); sh.lineTo(-L * .2, H * .35); sh.lineTo(-L * .25, 0); const d = new THREE.Mesh(new THREE.ShapeGeometry(sh), finM); d.position.y = H * .4; g.add(d); } // dorsal
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(F.glow ? .045 : .03, 8, 6), new THREE.MeshBasicMaterial({ color: F.glow ? '#f4f0c0' : '#111' })); e.position.set(L * .36, H * .12, s * W * .42); g.add(e);
    if (F.glow) { const p = new THREE.Mesh(new THREE.SphereGeometry(.022, 6, 4), new THREE.MeshBasicMaterial({ color: '#111' })); p.position.set(L * .38, H * .12, s * W * .46); g.add(p); } }
  if (F.snout) { const sn = new THREE.Mesh(new THREE.SphereGeometry(.5, 10, 6), toon(F.body)); sn.scale.set(L * .3, H * .35, W * .6); sn.position.x = L * .5; g.add(sn); }
  if (F.whiskers) for (const s of [-1, 1]) for (const y of [0, -1]) { const wsk = new THREE.Mesh(new THREE.CylinderGeometry(.006, .004, .28, 4), toon('#2a2420')); wsk.rotation.z = Math.PI / 2 + .5 + y * .4; wsk.rotation.y = s * .5; wsk.position.set(L * .5, -H * .1 + y * .04, s * W * .25); g.add(wsk); }
  g.userData = { tail, F };
  return g;
}
function updateFish(g, dt) {
  const on = g.underwater?.(); let S = g._fish;
  if (!on) { if (S) { for (const f of S.list) f.m.visible = false; S.t = 0; S.fresh = true; } return; }
  if (!S) S = g._fish = { list: [], t: 0, fresh: true };
  const c = g.cam.position, fw = new THREE.Vector3(); g.cam.getWorldDirection(fw); const pitch = fw.y / Math.max(.2, Math.hypot(fw.x, fw.z)); fw.y = 0; fw.normalize(); const rt = new THREE.Vector3(-fw.z, 0, fw.x);
  S.t -= dt;
  if (S.t <= 0 && S.list.filter(f => f.m.visible).length < 6) { // the occasional fish (or a little school of perch), crossing in front of you
    S.t = .8 + Math.random() * 1.8;
    const k = S.force ?? Math.floor(Math.random() * FISH.length), n = k === 1 ? 3 + Math.floor(Math.random() * 3) : 1, dir = Math.random() < .5 ? 1 : -1;
    const dist = Math.random() < .7 ? 1.6 + Math.random() * 2 : 6 + Math.random() * 4, y = c.y + pitch * dist + (Math.random() - .5) * 1.4 - (FISH[k].flat ? .6 : 0), sp = (FISH[k].len > .6 ? .9 : 1.5) * (.8 + Math.random() * .5);
    const edge = dist * Math.tan(THREE.MathUtils.degToRad(g.cam.fov / 2)) * g.cam.aspect + FISH[k].len, start = S.fresh ? edge * (Math.random() * 1.2 - .6) : edge; S.fresh = false; // just off the side of the screen (the first of a dive is already in view)
    for (let i = 0; i < n; i++) {
      let f = S.list.find(q => !q.m.visible && q.k === k); if (!f) { f = { m: fishModel(k), k }; S.list.push(f); }
      if (!f.m.parent) g.add(f.m);
      // mostly between you and the truck, some out in the murk beyond; never above the ice or through the lake bed
      f.p = c.clone().addScaledVector(fw, dist + (Math.random() - .5) * .8).addScaledVector(rt, -dir * (start + i * .5 + Math.random() * .4)); f.p.y = Math.max(-12.6, Math.min(-.6, y + (Math.random() - .5) * .5));
      f.v = rt.clone().multiplyScalar(dir * sp).addScaledVector(fw, (Math.random() - .5) * .3); f.life = (start + edge + 2) / sp; f.ph = Math.random() * 6; f.m.visible = true;
    }
  }
  for (const f of S.list) {
    if (!f.m.visible) continue;
    f.life -= dt; if (f.life <= 0) { f.m.visible = false; continue; }
    f.ph += dt * (6 + f.v.length() * 4); f.p.addScaledVector(f.v, dt);
    f.m.position.set(f.p.x, f.p.y + Math.sin(f.ph * .3) * .12, f.p.z); f.m.rotation.set(0, Math.atan2(-f.v.z, f.v.x), Math.sin(f.ph * .5) * .05); // nose along the direction of travel
    f.m.userData.tail.rotation.y = Math.sin(f.ph) * .45;
  }
}
