// RED ROCK COUNTRY: the desert's own land (Pat, 2026-12-26, with photos of Arches National Park: "it needs to not just be
// plopped down in the level"). Three things that share one shape and one colour:
//   landHeight: the ground itself. Slickrock swells out of the red dirt along the south side, a wash has cut through it (the
//     jump), and a dry stream bed wanders across the north. Flat (0) wherever there's a road or a building.
//   the wall: tall rounded fins of sandstone standing on that rock, and an arch across the wash, worked out as one lump of
//     stone (a distance function, turned into a mesh by surface nets), so nothing is stuck onto anything else.
//   outcrop(): the same stone in smaller lumps, for the land outside the lot (horizons.js).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon } from '../kit.js';
import { V } from './lkit.js';
import { fbm, vnoise } from './backdrop.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bell = (x, c, w) => Math.max(0, 1 - ((x - c) / w) ** 2) ** 2;

// ---------- the ground ----------
export const WASH = { x: -6, rim: 6.25, mid: -67.5, lane: 5 }; // where the wash cuts the bench: its middle, half its width at the top; the jump's two sides
const ES = 2.5, X0 = WASH.x - WASH.rim - ES * 48, NX = 104, Z0 = -142.5, NZ = 102; // the rim falls exactly on grid points
const TOP = 6.4;
// how far the slickrock runs out toward the lot: long tongues you can drive up in the gaps between the buildings, steeper between
const tongue = x => 1.6 * bell(x, -43.5, 7) + 1.3 * bell(x, 16, 10) + bell(x, 62, 18); // never under a building: motel x < -49, trading post -38..-18, diner 22..46
export const streamZ = x => 52 + 4.5 * Math.sin(x / 21) + 2 * Math.sin(x / 8.5 + 1);
// a slope that's the same steepness most of the way: a truck that stops halfway up one can still pull away
const even = u => u <= 0 ? 0 : u >= 1 ? 1 : u < .2 ? u * u / .32 : u > .8 ? 1 - (1 - u) ** 2 / .32 : (u - .1) / .8;
export function landHeight(x, z) {
  let h = 0;
  if (z < -36) { // the bench under the wall
    const len = smooth(-100, -56, x) * smooth(90, 46, x), crest = -57.5 + 1.6 * Math.sin(x / 9) - 3.5 * smooth(-46, -54, x), tg = Math.min(1, tongue(x)), w = 5.5 + 12 * tg + 2.5 * smooth(13, 6, Math.abs(Math.abs(x - WASH.x) - WASH.rim - 2));
    const fs = smooth(crest + w, crest - .5, z), face = fs + (even((crest + w - z) / (w + .5)) - fs) * tg, a = Math.abs(x - WASH.x), s = Math.sign(x - WASH.x) || 1, d = a - WASH.rim;
    const calm = smooth(9, 26, d); // level by the wash, so every run at the jump is the same
    let t = TOP + calm * (fbm(x / 24, z / 24, 2, 5) - .45) * 2.4;
    if (d < 13) { const fade = smooth(-83, -77, z); // the rim: on the driver's right it's tilted up, on the left it's worn down (that's where you land)
      const side = (WASH.mid - z) * s, right = Math.exp(-(((side - 5) / 5) ** 4)), up = Math.max(0, 1 - Math.max(0, d) / 11); t += fade * (right * 2.9 * up ** 1.5 - (1 - right) * 1.7 * Math.max(0, 1 - Math.max(0, d) / 8));
    }
    h = t * len * face;
    // the wash: straight across the jump itself, wandering and opening out on its way into the lot and behind the arch
    // At its head it climbs out of the ground under the arch, so it's a way up as well as a way in.
    const out = Math.max(0, z + 59.5), bend = Math.sin(out / 5.5) * Math.min(3, out * .5), q = Math.abs(x - WASH.x - bend) - out * .5, lay = Math.min(6, out * .55) * (.6 + .8 * vnoise(x / 6, z / 6, 41)), head = Math.min(1, Math.max(0, -68 - z) / 15);
    const cut = smooth(WASH.rim - ES - .1, WASH.rim - .1 + lay, q), bed = Math.min(h, TOP * head + .4 * head * (fbm(x / 6, z / 6, 2, 9) - .5)); h = bed + (h - bed) * cut;
    if (z < -88) h = Math.max(h * smooth(-112, -96, z), 2.2 * smooth(-92, -112, z) * smooth(140, 90, Math.abs(x))); // sand banked up behind
  } else if (z > 24) {
    // the stream bed: low cut banks either side, higher here, broken down there, none by the old causeway
    const dz = Math.abs(z - streamZ(x)), hb = 1.75 * smooth(.34, .56, fbm(x / 17 + (z > streamZ(x) ? 40 : 0), 3, 2, 6)) * smooth(11, 17, Math.abs(x - 16)) * smooth(112, 96, Math.abs(x));
    h = hb * (dz < 6.5 ? smooth(3, 6.5, dz) : smooth(15.5, 7, dz));
    // two whalebacks of bare rock: a long easy back, a steep nose
    for (const [cx, cz, rx, rz, H, nose] of [[74, 67, 21, 12, 4.4, -1], [-72, 69, 19, 11, 3.6, 1]]) { const u = (x - cx) * nose, r = Math.hypot(u > 0 ? u / (rx * .5) : u / rx, (z - cz) / rz); h = Math.max(h, H * smooth(1, .25, r)); }
  }
  return h < .06 ? 0 : h;
}

// ---------- colour ----------
// Vertex colours are what the dirt's own picture gets multiplied by, so all of it stays one family. Low graphics has these alone.
export const DIRT = '#c1906e';
const rel = h => { const a = new THREE.Color(h), b = new THREE.Color(DIRT); return [a.r / b.r, a.g / b.g, a.b / b.b]; };
const PALE = rel('#d3a888'), SLICK = rel('#bd8262'), DEEP = rel('#965845');
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// Sandstone up close: thin beds that sweep and cross each other, joints, dark varnish run down the faces. All from the noise that's already loaded.
const BEDS = (P, Y, up) => `
          float sW = texture2D(NOISE, ${P} * 0.006).r - 0.5, sA = ${Y} * 0.55 + sW * 5.0 + (${P}.x * 0.05 + ${P}.y * 0.03);
          float sB = texture2D(NOISE, vec2(0.31 + sW * 0.05, sA * 0.045)).r - 0.5, sF = texture2D(NOISE, vec2(0.7 + ${P}.x * 0.0015, sA * 0.21)).r - 0.5;
          float sV = texture2D(NOISE, vec2((${P}.x * 0.8 + ${P}.y * 0.6) * 0.045, ${Y} * 0.004)).r - 0.5;
          vec3 sC = mix(vec3(1.0), vec3(1.13, 1.2, 1.26), smoothstep(0.02, 0.12, sB)) * (1.0 + sF * 0.55) * (1.0 + sW * 0.35);
          sC *= 1.0 - (1.0 - ${up}) * smoothstep(0.03, 0.16, sV) * vec3(0.3, 0.36, 0.36);`;
const slick = (() => { const c = new THREE.Color(DIRT); return { key: 'slickrock', pre: `float rN = texture2D(grainMap, vGrainW * 0.03).r - 0.5, rK = max(smoothstep(0.7, 1.5, vGrainY + rN * 3.0), 1.0 - gUp);
        `, skip: ' && rK < 0.999', frag: ` // rK: bare rock on the rises, dirt in the hollows
        {
          if (rK > 0.01) {${BEDS('vGrainW', 'vGrainY', 'gUp').replaceAll('NOISE', 'grainMap')}
          float rJ = gDist < 90.0 ? 1.0 - smoothstep(0.0, 0.05, abs(texture2D(grainMap, vGrainW * vec2(0.012, 0.02) + 0.2).r - 0.52)) : 0.0; // joints
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * sC * (1.0 - rJ * 0.07) * (1.0 + (gA - 0.5) * 0.35), rK); } }` }; })();
let _noise = null;
const noise = () => { if (_noise) return _noise; const S = 128, d = new Uint8Array(S * S), f = (x, y, q) => { const w = (a, b) => vnoise(((a % q) + q) % q, ((b % q) + q) % q, q), i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = t => t * t * (3 - 2 * t); return (w(i, j) * (1 - k(u)) + w(i + 1, j) * k(u)) * (1 - k(v)) + (w(i, j + 1) * (1 - k(u)) + w(i + 1, j + 1) * k(u)) * k(v); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { let t = 0, a = .5; for (const q of [4, 8, 16, 32]) { t += a * f(i / S * q, j / S * q, q); a *= .55; } d[j * S + i] = Math.max(0, Math.min(255, (t / 1.02 - .5) * 1.5 * 255 + 128)); }
  const t = new THREE.DataTexture(d, S, S, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (_noise = t); };
export function sandstone(far = false) { // for the wall and the boulders; far = the outcrops past the fence, without what only shows close up
  const m = toon(DIRT, { vc: true }); Object.assign(m.userData, { noWear: true, noRelief: true, noBake: true });
  m.onBeforeCompile = sh => { sh.uniforms.stoneMap = { value: noise() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStone; varying float vUp;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 stW = vec4(transformed, 1.0); vec3 stN = normal;
      #ifdef USE_INSTANCING
        stW = instanceMatrix * stW; stN = mat3(instanceMatrix) * stN;
      #endif
      vStone = (modelMatrix * stW).xyz; vUp = normalize(stN).y;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStone; varying float vUp; uniform sampler2D stoneMap;').replace('#include <color_fragment>', `#include <color_fragment>
      { float stU = smoothstep(0.45, 0.85, vUp);${BEDS('vStone.xz', 'vStone.y', 'stU').replaceAll('NOISE', 'stoneMap')}
${far ? 'float sG = 0.0;' : `float sG = texture2D(stoneMap, vec2((vStone.x + vStone.z) * 0.11, vStone.y * 0.16)).r - 0.5; float sD = length(vViewPosition); if (sD < 70.0) { float sK = 1.0 - smoothstep(30.0, 70.0, sD), sL = texture2D(stoneMap, vec2((vStone.x + vStone.z) * 0.02, vStone.y * 0.42 + sW * 0.4)).r - 0.5, sP = texture2D(stoneMap, vec2((vStone.x - vStone.z) * 0.33, vStone.y * 0.4 + vStone.z * 0.2)).r - 0.5; sC *= 1.0 + sK * ((1.0 - stU * 0.6) * sL * 0.55 + sP * 0.3); }`}
        diffuseColor.rgb *= sC * (1.0 + sG * 0.3); }`); };
  m.customProgramCacheKey = () => far ? 'sandstone-far' : 'sandstone'; return m;
}

// ---------- a lump of stone from a distance function ----------
const smin = (a, b, k) => { const h = Math.max(0, 1 - Math.abs(a - b) / k); return Math.min(a, b) - h * h * k * .25; };
const slab = (x, y, z, f) => { const c = f.c ?? 1, s = f.s ?? 0, dx = x - f.x, dz = z - f.z, u = (dx * c + dz * s) / f.a, w = (-dx * s + dz * c) / f.b, v = Math.max(0, y) / f.h, q = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v + w * w * w * w)); return (q - 1) * Math.min(f.a, f.b, f.h) * .9; };
const rod = (x, y, z, p, q) => { const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], t = Math.max(0, Math.min(1, ((x - p[0]) * ax + (y - p[1]) * ay + (z - p[2]) * az) / (ax * ax + ay * ay + az * az))); return Math.hypot(x - p[0] - ax * t, y - p[1] - ay * t, (z - p[2] - az * t) * .8) - (p[3] + (q[3] - p[3]) * t); };
// weathering: big soft swells, beds that stand proud or cut back, flutes down the faces
// the same noise as vnoise, out of a table: this one runs for every point in the rock, and sines were half a second of loading
const TAB = new Float32Array(128 * 128); for (let i = 0; i < TAB.length; i++) { const v = Math.sin((i >> 7) * 127.1 + (i & 127) * 311.7) * 43758.5453; TAB[i] = v - Math.floor(v); }
const tn = (x, z, s) => { x += s * 17; z += s * 5; const fi = Math.floor(x), fj = Math.floor(z), i = fi & 127, j = fj & 127, i1 = (fi + 1) & 127, j1 = (fj + 1) & 127; let u = x - fi, v = z - fj; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = TAB[i << 7 | j], b = TAB[i1 << 7 | j], c = TAB[i << 7 | j1], d = TAB[i1 << 7 | j1]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const tf = (x, z, s) => (tn(x, z, s) + .5 * tn(x * 2.03, z * 2.03, s + 13)) / 1.5;
const worn = (x, y, z, k = 1) => ((tf(x / 9 + 7, z / 9 + y / 14, 31) - .5) * 4.2 + (tn(y / 1.9 + tn(x / 30, z / 30, 3) * 3, 4.5, 8) - .5) * 1.3 + (tn(x / 3.4, z / 3.4 + y / 30, 12) - .5) * 1.5) * k;
function stone({ fins = [], arches = [], holes = [], rough = 1 }) {
  const rods = arches.map(A => { const P = []; for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12, c = Math.cos(t), s = Math.sin(t); P.push([A.x - c * A.a, A.y + s ** .8 * A.b, A.z + (A.dz || 0) * c, A.r * (1 + 1.1 * c * c * c * c)]); } return P; });
  return (x, y, z) => { let d = 1e9;
    for (const f of fins) if (Math.abs(x - f.x) < f.a + f.b + 7 && Math.abs(z - f.z) < f.a + f.b + 7) d = smin(d, slab(x, y, z, f), 5);
    for (const h of holes) { const q = Math.hypot((x - h.x) / h.a, (y - h.y) / h.b, (z - h.z) / (h.d || 99)); d = -smin(-d, (q - 1) * Math.min(h.a, h.b), 2); }
    for (const P of rods) for (let i = 1; i < P.length; i++) d = smin(d, rod(x, y, z, P[i - 1], P[i]), 3);
    return Math.abs(d) < 3.8 * rough ? d + worn(x, y, z, rough) : d; }; // further in or out than the wear reaches, the sign is all that counts
}
// surface nets: one point per cell the surface passes through, joined up. Rounder than cubes for the same count.
function nets(f, [x0, y0, z0], [x1, y1, z1], s, skin) {
  const nx = Math.ceil((x1 - x0) / s) + 1, ny = Math.ceil((y1 - y0) / s) + 1, nz = Math.ceil((z1 - z0) / s) + 1, D = new Float32Array(nx * ny * nz), id = (i, j, k) => (i * ny + j) * nz + k;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) D[id(i, j, k)] = f(x0 + i * s, y0 + j * s, z0 + k * s);
  const at = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < ny - 1; j++) for (let k = 0; k < nz - 1; k++) {
    let n = 0, X = 0, Y = 0, Z = 0; const edge = (a, b, c, d, e, g) => { const p = D[id(i + a, j + b, k + c)], q = D[id(i + d, j + e, k + g)]; if ((p < 0) === (q < 0)) return; const t = p / (p - q); X += a + (d - a) * t; Y += b + (e - b) * t; Z += c + (g - c) * t; n++; };
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { edge(0, a, b, 1, a, b); edge(a, 0, b, a, 1, b); edge(a, b, 0, a, b, 1); }
    if (n) { at[id(i, j, k)] = pos.length / 3; pos.push(x0 + (i + X / n) * s, y0 + (j + Y / n) * s, z0 + (k + Z / n) * s); } }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let i = 1; i < nx - 1; i++) for (let j = 1; j < ny - 1; j++) for (let k = 1; k < nz - 1; k++) { const o = D[id(i, j, k)] < 0;
    if (o !== D[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !o);
    if (o !== D[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !o);
    if (o !== D[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !o); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const N = geo.attributes.normal, col = new Float32Array(pos.length);
  for (let i = 0; i < N.count; i++) { const [r, g, b] = skin(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], N.getY(i)); col[i * 3] = r; col[i * 3 + 1] = g; col[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); return geo;
}
// sun-bleached on top, redder down the faces, deep red in the hollows and under the arch; dusty where it meets the ground
const skin = base => (x, y, z, up) => { const n = fbm(x / 13, z / 13 + y / 9, 2, 17), c = lerp3(lerp3(DEEP, SLICK, smooth(.2, .7, n + up * .2)), PALE, smooth(.35, .95, up) * .8 + (n - .5) * .3), k = (up < 0 ? 1 + up * .35 : 1) * (.93 + .14 * n), g = smooth(2.5, 0, y - base(x, z)); return lerp3(c.map(v => v * k), SLICK, g * .6); };

// ---------- the lot ----------
const FINS = [[-97, -87, 15, 7, 11, .15], [-76, -90, 17, 8, 18, -.1], [-54, -87, 14, 7.5, 15.5, .12], [-37, -89, 14, 8, 24, -.05], [-25, -84, 7.5, 6.5, 21, 0], [13, -84, 7.5, 6.5, 19, 0], [26, -89, 14, 8, 25, .08], [47, -88, 15, 8, 18, -.12], [67, -90, 14, 8, 21, .1], [87, -87, 14, 7, 12, -.2], [102, -83, 13, 8, 9, .6], [115, -70, 13, 8, 7, .95], [-108, -82, 13, 8, 9, -.6], [-120, -69, 13, 8, 7, -.95]]
  .map(([x, z, a, b, h, yaw]) => ({ x, z, a, b, h: h + 1, c: Math.cos(yaw), s: Math.sin(yaw) }));
const ARCH = { x: WASH.x, y: 6, z: -82.5, a: 17.5, b: 16.5, r: 2.5, dz: 1.2 };
export function redrock(g) {
  const nz1 = NZ + 1, grid = new Float32Array((NX + 1) * nz1); for (let i = 0; i <= NX; i++) for (let j = 0; j <= NZ; j++) grid[i * nz1 + j] = landHeight(X0 + i * ES, Z0 + j * ES);
  const X1 = X0 + NX * ES, Z1 = Z0 + NZ * ES, G = (i, j) => grid[i * nz1 + j];
  const at = (x, z) => { const fx = (x - X0) / ES, fz = (z - Z0) / ES; if (fx < 0 || fz < 0 || fx >= NX || fz >= NZ) return 0; const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; return G(i, j) * (1 - u) * (1 - v) + G(i + 1, j) * u * (1 - v) + G(i, j + 1) * (1 - u) * v + G(i + 1, j + 1) * u * v; };
  // what you see: only where it rises. The flat stays the lot's own floor, whose dirt runs on up the slope (same picture, same tiling)
  const pos = [], uv = [], col = [], idx = [], id = new Int32Array(grid.length).fill(-1), put = (i, j) => { const k = i * nz1 + j; if (id[k] >= 0) return id[k]; const x = X0 + i * ES, z = Z0 + j * ES, h = grid[k]; id[k] = pos.length / 3;
    const n = fbm(x / 11, z / 11, 2, 3), slope = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => Math.abs((grid[Math.max(0, Math.min(NX, i + a)) * nz1 + Math.max(0, Math.min(NZ, j + b))] ?? h) - h))) / ES, bare = smooth(.7, 2.2, h + (n - .5) * 3), c = lerp3([1, 1, 1], lerp3(lerp3(SLICK, PALE, smooth(.35, .7, n)), DEEP, smooth(.6, 1.6, slope) * .8), bare);
    pos.push(x, h ? h + .03 - .14 * smooth(.6, .1, h) : -.35, z); uv.push((x + 220) / 440, (220 - z) / 440); col.push(...c); return id[k]; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) { if (!(G(i, j) || G(i + 1, j) || G(i, j + 1) || G(i + 1, j + 1))) continue; const a = put(i, j), b = put(i, j + 1), c = put(i + 1, j + 1), d = put(i + 1, j); idx.push(a, b, d, b, c, d); } // split the way cannon splits its cells
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  { const N = geo.attributes.normal; for (let k = 0; k < N.count; k++) if (pos[k * 3 + 1] < 0) N.setXYZ(k, 0, 1, 0); } // the rim is lit like the flat it runs into
  const mesh = new THREE.Mesh(geo, toon('#fff', { map: g.dirt, vc: true })); mesh.name = 'slickrock'; mesh.castShadow = mesh.receiveShadow = true; mesh.userData.ground = true; mesh.material.userData.groundExtra = slick; g.add(mesh);
  // what you drive on. Flat ground belongs to the floor: there the field drops well below it, or a truck squeezed into the floor gets pushed out underneath.
  const data = []; for (let i = 0; i <= NX; i++) { const c = []; for (let j = NZ; j >= 0; j--) { let near = false; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (grid[Math.max(0, Math.min(NX, i + a)) * nz1 + Math.max(0, Math.min(NZ, j + b))]) near = true; c.push(near ? G(i, j) : -8); } data.push(c); }
  const rock = new CANNON.Material('slickrock'); g.W.addContactMaterial(new CANNON.ContactMaterial(rock, g.mats.chassis, { friction: .01, restitution: 0 })); // cannon caps friction 60 times too high (glance.js); tyres are raycasts and don't use it
  const hf = new CANNON.Heightfield(data, { elementSize: ES }), body = new CANNON.Body({ mass: 0, material: rock }); body.addShape(hf); body.quaternion.setFromEuler(-Math.PI / 2, 0, 0); body.position.set(X0, 0, Z1); body.collisionFilterGroup = 16; body.userData = { isFloor: true };
  g.W.addBody(body); g.heightAt = at; g.fx.heightAt = at; g.terrainBody = body; g.terrain = { grid, nx: NX, nz: NZ, es: ES, x0: X0, z0: Z0, z1: Z1, mesh, hf, body, at };

  // ---------- the wall and the arch ----------
  const f = stone({ fins: FINS, arches: [ARCH], holes: [{ x: -65, y: 11.5, z: -89, a: 4.6, b: 3.4 }, { x: 40, y: 8, z: -80, a: 9, b: 6.5, d: 5 }, { x: -88, y: 4, z: -81, a: 7, b: 5, d: 4 }] }); // a window, two alcoves
  const F = (x, y, z) => { let d = f(x, y, z); for (const [bx, bz, r] of BLOCKS) d = smin(d, Math.hypot((x - bx) / 1.25, (y - at(bx, bz) - r * .45) * 1.15, z - bz) - r + worn(x, y, z, .35), 1.5); return d; };
  const geoW = nets(F, [-131, -1.5, -101], [130, 29, -53], 1.9, skin(at)), rockM = sandstone(), GP = geoW.attributes.position;
  // in three lengths, so the part behind you isn't drawn
  for (let k = 0; k < 3; k++) { const o = new THREE.BufferGeometry(), I = geoW.index.array, at = new Map(), src = [], J = []; for (let i = 0; i < I.length; i += 3) { const x = (GP.getX(I[i]) + GP.getX(I[i + 1]) + GP.getX(I[i + 2])) / 3; if ((x < -42 ? 0 : x < 40 ? 1 : 2) !== k) continue; for (let c = 0; c < 3; c++) { const v = I[i + c]; if (!at.has(v)) { at.set(v, src.length); src.push(v); } J.push(at.get(v)); } }
    for (const n of ['position', 'normal', 'color']) { const A = geoW.attributes[n].array, B = new Float32Array(src.length * 3); src.forEach((v, i) => { B[i * 3] = A[v * 3]; B[i * 3 + 1] = A[v * 3 + 1]; B[i * 3 + 2] = A[v * 3 + 2]; }); o.setAttribute(n, new THREE.BufferAttribute(B, 3)); }
    o.setIndex(J); const wall = new THREE.Mesh(o, rockM); wall.name = 'sandstone'; wall.castShadow = wall.receiveShadow = true; g.add(wall); }
  // walls to hit: follow the stone's outline at bumper height and stand a slab behind every stretch of it
  const S = 1.25, ox = -128, oz = -99, mx = 204, mz = 38, W = new Float32Array((mx + 1) * (mz + 1)); for (let i = 0; i <= mx; i++) for (let j = 0; j <= mz; j++) { const x = ox + i * S, z = oz + j * S; W[i * (mz + 1) + j] = F(x, at(x, z) + 1.3, z); }
  const segs = []; for (let i = 0; i < mx; i++) for (let j = 0; j < mz; j++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = c.map(([a, b]) => W[a * (mz + 1) + b]), P = [];
    for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if ((a < 0) !== (b < 0)) { const t = a / (a - b), p = c[k], q = c[(k + 1) % 4]; P.push([`${Math.min(p[0], q[0])},${Math.min(p[1], q[1])},${p[0] === q[0] ? 1 : 0}`, ox + (p[0] + (q[0] - p[0]) * t) * S, oz + (p[1] + (q[1] - p[1]) * t) * S]); } }
    for (let k = 0; k + 1 < P.length; k += 2) segs.push([P[k], P[k + 1]]); }
  const by = new Map(); for (const s of segs) for (const p of s) (by.get(p[0]) || by.set(p[0], []).get(p[0])).push(s); const used = new Set(), lines = [];
  for (const s0 of segs) { if (used.has(s0)) continue; used.add(s0); const L = [s0[0], s0[1]]; for (const end of [1, 0]) for (;;) { const tip = end ? L[L.length - 1] : L[0], s = by.get(tip[0]).find(q => !used.has(q)); if (!s) break; used.add(s); const o = s[0][0] === tip[0] ? s[1] : s[0]; end ? L.push(o) : L.unshift(o); } lines.push(L.map(p => [p[1], p[2]])); }
  const thin = (P, e) => { if (P.length < 3) return P; const [a, b] = [P[0], P[P.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let m = 0, k = 0; for (let i = 1; i < P.length - 1; i++) { const d = l < .01 ? Math.hypot(P[i][0] - a[0], P[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - P[i][1]) - (a[0] - P[i][0]) * (b[1] - a[1])) / l; if (d > m) { m = d; k = i; } } return m > e ? [...thin(P.slice(0, k + 1), e).slice(0, -1), ...thin(P.slice(k), e)] : [a, b]; };
  let slabs = 0; const q = new THREE.Quaternion(), U = V(0, 1, 0);
  for (const L of lines) { const P = thin(L, .4); for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], l = Math.hypot(bx - ax, bz - az); if (l < .15) continue; const x = (ax + bx) / 2, z = (az + bz) / 2, y = at(x, z); if (z < -93) continue; let n = [(bz - az) / l, -(bx - ax) / l]; if (F(x + n[0] * .7, y + 1.3, z + n[1] * .7) > F(x - n[0] * .7, y + 1.3, z - n[1] * .7)) n = [-n[0], -n[1]]; // into the stone
    g.solid(null, [[l / 2 + .1, 6, .9]], { pos: V(x + n[0] * .9, y + 4, z + n[1] * .9), quat: q.setFromAxisAngle(U, -Math.atan2(bz - az, bx - ax)), userData: { mat: 'stone' } }); slabs++; } }
  for (let i = 3; i < 9; i++) { const t = Math.PI * (i + .5) / 12, a = Math.PI / 12 * ARCH.a; g.solid(null, [[a / 2, 1.9, 2.4]], { pos: V(ARCH.x - Math.cos(t) * ARCH.a, ARCH.y + Math.sin(t) ** .8 * ARCH.b, ARCH.z), quat: q.setFromEuler(new THREE.Euler(0, 0, Math.atan2(Math.cos(t) * ARCH.b, Math.sin(t) * ARCH.a))), userData: { mat: 'stone' } }); } // the span, for whatever gets shot at it
  g.rockStats = { land: idx.length / 3, wall: geoW.index.count / 3, slabs };

  // over the wash a truck flying straight keeps its nose about level and lands on its wheels; spins and flips from a hit are left be
  const fw = new CANNON.Vec3(), rt = new CANNON.Vec3(), rim = WASH.rim;
  (g.tickers || (g.tickers = [])).push(dt => { for (const t of g.trucks) { const b = t.body, p = b.position, v = b.velocity, a = Math.abs(p.x - WASH.x);
    // hung up by the belly on an edge, wheels turning: a shove the way it's trying to go
    if (Math.abs(t.throttle || 0) > .3 && !t.dead && v.x * v.x + v.z * v.z < 1.4 && p.z < -50 && t.up().y > .5) { if ((t.hungT = (t.hungT || 0) + dt) > .7) { t.hungT = 0; b.quaternion.vmult(fw.set(0, 0, 1), fw); const s = Math.sign(t.throttle), m = b.mass;
      let gx = at(p.x - 3, p.z) - at(p.x + 3, p.z), gz = at(p.x, p.z - 3) - at(p.x, p.z + 3); const gl = Math.hypot(gx, gz) || 1, k = Math.min(1, gl / 3) * 1.2 / gl; gx = fw.x * s + gx * k; gz = fw.z * s + gz * k; const l = Math.hypot(gx, gz) || 1; // and downhill
      b.applyImpulse(new CANNON.Vec3(gx / l * m * 6, m * 4.5, gz / l * m * 6)); } } else t.hungT = 0;
    if (a > rim + 40 || p.z > -54 || p.y < 3.5 || p.y < at(p.x, p.z) + 1.5 || t.contacts > 1 || t.dead || t.righting || t.time - (t.lastKnockT ?? -9) < .6 || Math.abs(v.x) < 9) continue;
    b.quaternion.vmult(fw.set(0, 0, 1), fw); if (fw.x * Math.sign(v.x) < .8 || t.up().y < .6) continue; b.quaternion.vmult(rt.set(1, 0, 0), rt);
    const now = b.angularVelocity.dot(rt), want = Math.max(-1.6, Math.min(1.6, (Math.asin(fw.y) - .05) * 5)), k = (want - now) * Math.min(1, dt * 9); b.angularVelocity.x += rt.x * k; b.angularVelocity.y += rt.y * k; b.angularVelocity.z += rt.z * k; } });
  // rivals: up the tongues of rock from the lot, flat out at the wash
  const M = WASH.mid, w = (x, z, fast) => Object.assign(V(x, at(x, z), z), fast ? { fast } : {}), L = d => WASH.x - rim - d, R = d => WASH.x + rim + d;
  g.floorOf = p => p.y > 4 && p.z < -52 && Math.abs(p.x - WASH.x) < 48 ? (p.x > WASH.x ? 2 : 1) : 0;
  g.routes = { '0>1': [[w(-45, -29), w(-46, -40, 1), w(-43, -62, 1), w(L(22), M)], [w(-104, -48), w(-94, -66, 1), w(-74, -68, 1), w(-54, M), w(L(22), M)]], '0>2': [[w(17, -30), w(16, -44, 1), w(18, -62, 1), w(R(26), M)], [w(96, -48), w(86, -64, 1), w(66, -68, 1), w(46, M), w(R(26), M)]],
    '1>2': [w(L(24), M + WASH.lane, 1), w(L(5), M + WASH.lane, 1), w(R(10), M + WASH.lane, 1)], '2>1': [w(R(24), M - WASH.lane, 1), w(R(5), M - WASH.lane, 1), w(L(10), M - WASH.lane, 1)] };
  g.onRock = (x, z, pad = 2) => at(x, z) > .03 || at(x + pad, z) > .03 || at(x - pad, z) > .03 || at(x, z + pad) > .03 || at(x, z - pad) > .03;
  return { prizes: [{ kind: 'ammo', pos: w(L(19), M) }, { kind: 'oil', pos: w(R(19), M) }] };
}
// blocks fallen off the wall, lying at its foot; the last four lie across the back, behind the arch
const BLOCKS = [[-60, -78.5, 2.4], [-33, -78, 1.8], [33, -78.5, 2.2], [58, -79, 2.8], [76, -78, 1.7], [-14, -92.5, 4], [-6.5, -93.5, 4.4], [1.5, -92.5, 4], [-10, -89.8, 2]];

// ---------- the same stone, further out ----------
export function outcrop(k, step = 3.5) { // k 0: a row of fins, 1: a fin with an arch at its end, 2: a cluster of domes, 3: a tall butte
  const o = [{ fins: [[-14, 0, 14, 6, 14, .1], [8, 3, 12, 6, 20, -.15], [24, -2, 8, 5, 9, .2]] }, { fins: [[-18, 0, 11, 6, 20, 0], [15, 0, 7, 6, 15, 0]], arches: [{ x: -1.5, y: 2, z: 0, a: 13, b: 13, r: 2.2 }] },
    { fins: [[-10, 4, 9, 9, 8, .3], [6, -4, 11, 10, 11, 0], [18, 6, 7, 7, 6, .4]] }, { fins: [[0, 0, 16, 11, 30, .1], [0, 0, 27, 21, 9, .1], [17, 2, 5, 5, 23, 0]] }][k];
  const d = stone({ ...o, fins: o.fins.map(([x, z, a, b, h, yaw]) => ({ x, z, a, b, h, c: Math.cos(yaw), s: Math.sin(yaw) })), rough: 1.1 });
  return nets((x, y, z) => d(x + k * 0, y, z), [-38, -3, -26], [38, 34, 26], step, skin(() => -3));
}
