// The world past the fence. Nobody can drive there, but everybody looks at it: the land runs on to the horizon
// instead of stopping in a square, hills and mountains stand in the haze, farms, towns, forests and roads fill the
// miles between, and the haze where it all fades out is the same colour as the sky behind it.
//
// Everything here is built for the far distance and priced like it: one mesh per layer, instanced scenery, vertex
// colours instead of textures, no shadows, no outlines, no colliders, invisible to raycasts and the camera guard.
// Windows and street lights come on at night (they read g.atmo once the match's time of day is known).
//
//   const B = backdrop(g);                         // a kit bound to this level
//   B.land({ hole, plane, hills, tint });          // ground from the level's edge to the horizon
//   B.ridge({ r, h, ... });                        // a ring (or arc) of hills or mountains
//   B.place('pine', spots);  B.spots(...)          // instanced far scenery
//   B.lights(points), B.traffic(path)              // night lights, cars on a far road
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, paint } from '../kit.js';
import { grain as noise } from '../detail.js';

// ---------- seeded randomness and smooth noise (the same hills every match) ----------
export function rng(seed = 1) { let a = seed * 2654435761 >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash2 = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
export function vnoise(x, z, s = 0) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
  return a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
}
export function fbm(x, z, oct = 4, s = 0) { let t = 0, amp = .5, f = 1, n = 0; for (let k = 0; k < oct; k++) { t += vnoise(x * f, z * f, s + k * 13) * amp; n += amp; amp *= .5; f *= 2.03; } return t / n; }
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const col = c => new THREE.Color(c);
const TAU = Math.PI * 2;

// scenery that's only ever looked at: no shadows, no rays, no camera guard, not baked or LOD'd, fixed in place
function quiet(m) {
  m.castShadow = false; m.receiveShadow = false; m.raycast = () => {}; m.matrixAutoUpdate = false; m.updateMatrix();
  Object.assign(m.userData, { noBake: true, camThrough: true, ground: true, lodDone: true, lodFarDone: true, backdrop: true });
  const ms = Array.isArray(m.material) ? m.material : [m.material];
  for (const x of ms) if (x) Object.assign(x.userData, { noWear: true, noRelief: true, noBake: true });
  return m;
}
const farToon = (o = {}) => { const m = toon('#fff', { vc: true }); m.flatShading = !!o.flat; return m; };

// Mountains with a surface instead of flat facets: the ground's own noise map laid over them at mountain scale, mottled on the
// slopes, and on anything steep drawn out into rock beds with darker gullies running down through them. Two or three
// lookups in a texture that's already loaded, only on the pixels a hill covers.
function rocky(m, beds = 1) {
  m.userData.rocky = true;
  m.onBeforeCompile = sh => {
    sh.uniforms.hillMap = { value: noise() }; sh.uniforms.hillBeds = { value: beds };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHill;').replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 hillW = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        hillW = instanceMatrix * hillW;
      #endif
      vHill = (modelMatrix * hillW).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHill; uniform sampler2D hillMap; uniform float hillBeds;').replace('#include <color_fragment>', `#include <color_fragment>
      vec3 hN = normalize(cross(dFdx(vHill), dFdy(vHill))); float hS = smoothstep(0.25, 0.75, 1.0 - abs(hN.y)); vec2 hP = vec2(vHill.x + vHill.z * 0.6, vHill.z - vHill.x * 0.6);
      float hA = texture2D(hillMap, vHill.xz * 0.0065).r - 0.5, hC = texture2D(hillMap, vHill.xz * 0.034 + 0.3).r - 0.5;
      float hB = texture2D(hillMap, vec2(hP.x * 0.0016 + hP.y * 0.0011, vHill.y * 0.026)).r - 0.5, hG = texture2D(hillMap, vec2(hP.x * 0.019 + hP.y * 0.007, vHill.y * 0.0022)).r - 0.5;
      diffuseColor.rgb *= max(0.45, 1.0 + hA * 1.1 + hC * 0.7 * (1.0 - hS * 0.5) + hS * hillBeds * (hB * 1.7 + hG * 1.3));`);
  };
  m.customProgramCacheKey = () => 'rocky'; return m;
}

// ---------- geometry kit: low-poly parts painted with vertex colours, merged into one geometry per kind ----------
function paintGeo(geo, c) {
  geo = geo.index ? geo.toNonIndexed() : geo; const n = geo.attributes.position.count, cc = col(c), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return geo;
}
const P = (geo, c, x = 0, y = 0, z = 0, ry = 0) => { geo.rotateY(ry); geo.translate(x, y, z); return paintGeo(geo, c); };
const box = (w, h, d, c, x = 0, y = 0, z = 0, ry = 0) => P(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, ry);
const cyl = (r0, r1, h, c, x = 0, y = 0, z = 0, n = 8) => P(new THREE.CylinderGeometry(r0, r1, h, n), c, x, y + h / 2, z);
const trunk = (r0, r1, h, c, x = 0, y = 0, z = 0) => P(new THREE.CylinderGeometry(r0, r1, h, 4, 1, true), c, x, y + h / 2, z); // open-ended: 8 triangles
const cone = (r, h, c, x = 0, y = 0, z = 0, n = 7) => P(new THREE.ConeGeometry(r, h, n), c, x, y + h / 2, z);
// a far tree's crown: still 20 triangles, but smooth-shaded (round, not faceted), a lumpy outline, a flattened belly,
// and painted light on top, dark underneath, the way an illustrator would block it in
const blob = (r, c, x, y, z, sy = 1) => {
  const g = new THREE.IcosahedronGeometry(r, 0), p = g.attributes.position, nrm = g.attributes.normal, base = col(c), a = new Float32Array(p.count * 3), cc = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    let px = p.getX(i), py = p.getY(i), pz = p.getZ(i); const l = Math.hypot(px, py, pz) || 1; nrm.setXYZ(i, px / l, py / l, pz / l);
    const k = 1 + .12 * Math.sin(px * 1.7 + pz * 1.3); px *= k; pz *= k; py = Math.max(py * sy, -r * .45 * sy); p.setXYZ(i, px, py, pz);
    cc.copy(base).multiplyScalar(.68 + .5 * (py / (r * sy) * .5 + .5)); a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b;
  }
  g.translate(x, y, z); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.count * 2), 2)); return g;
};
// a gable roof: a triangular prism along x, w wide (x), d deep (z), rising h
function gable(w, d, h, c, y = 0, x = 0, z = 0) {
  const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return P(g, c, x, y, z);
}
const merge = parts => { const g = mergeGeometries(parts, false); g.computeBoundingSphere(); return g; };
// window glass on a box face: a grid of small quads, lit (warm) or not (dim) at random, for the night glow mesh
function windows(w, h, d, { floors, per, y0 = 0, x = 0, z = 0, lit = .5, ww = .5, wh = .45, r }) {
  const parts = [], fh = (h - y0) / floors;
  for (const [ry, L, half] of [[0, w, d / 2], [Math.PI, w, d / 2], [Math.PI / 2, d, w / 2], [-Math.PI / 2, d, w / 2]]) {
    // at most three panes a floor a face (one band a floor on tall towers): from afar that reads as a row of windows
    const n = floors > 8 ? 1 : Math.max(1, Math.min(3, Math.round(per * L / Math.max(w, d)))), sp = L / n, nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
    for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
      const q = new THREE.PlaneGeometry(sp * (n === 1 ? ww : Math.min(.9, ww * 1.6)), fh * wh); q.rotateY(ry);
      const a = -L / 2 + sp * (k + .5), on = r() < lit, c = on ? (r() < .25 ? '#ffe9b8' : '#ffc870') : (r() < .5 ? '#2a3448' : '#3a4458');
      q.translate(x + nx * (half + .06) + tx * a, y0 + fh * (f + .55), z + nz * (half + .06) + tz * a);
      parts.push(paintGeo(q, c));
    }
  }
  return parts.length ? merge(parts) : null;
}

// ---------- the catalogue of far scenery ----------
// each kind: { body: geometry (vertex coloured), glow?: geometry (windows/lamps: unlit, on at night) }
const KINDS = {};
function kind(name, fn) { KINDS[name] = fn; }
kind('pine', (r) => ({ body: merge([trunk(.35, .5, 3, '#5a3e2a'), cone(3.4, 6, '#2c5a34', 0, 2.2, 0, 6), cone(2.7, 5, '#326840', 0, 5.4, 0, 5), cone(1.8, 4.4, '#3a7448', 0, 8.4, 0, 5)]) }));
// the same tree for the far hillsides, where a trunk is never seen: two cones
kind('farpine', (r) => ({ body: merge([cone(3.2, 8, '#2c5a34', 0, 0, 0, 5), cone(2.2, 6, '#3a7046', 0, 5.4, 0, 5)]) }));
kind('snowpine', (r) => ({ body: merge([cyl(.35, .5, 3, '#5a3e2a'), cone(3.4, 6, '#2c4a3a', 0, 2.2), cone(2.9, 2, '#eef4fa', 0, 6.2), cone(2.7, 5, '#335646', 0, 5.4), cone(1.9, 1.8, '#f4f8fc', 0, 8.8), cone(1.8, 4.4, '#3a604e', 0, 8.4)]) }));
kind('tree', (r) => ({ body: merge([trunk(.35, .55, 3.6, '#5e4430'), blob(3.2, '#4e7a32', 0, 5.2, 0, .85), blob(2.5, '#5c8a3a', 1.2, 6.6, .4, .8)]) }));
kind('autumn', (r) => ({ body: merge([cyl(.35, .55, 3.4, '#5e4430', 0, 0, 0, 5), blob(3.2, '#c06a2a', 0, 5.2, 0, .85), blob(2.4, '#d89a3a', 1.4, 6.6, .6, .8), blob(2.2, '#a84a24', -1.3, 6, -.8, .8)]) }));
// a palm: a leaning, ringed trunk and a crown of drooping fronds
kind('palm', (r) => { const parts = [], lean = .5 + r() * .8; for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(.32 - i * .025, .36 - i * .025, 1.8, 6); g.translate(i * .18 * lean, i * 1.75 + .9, 0); parts.push(paintGeo(g, i % 2 ? '#8a6a48' : '#7a5c3e')); }
  const top = [6 * .18 * lean, 10.4, 0]; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r() * .3, f = new THREE.ConeGeometry(.7, 5, 3); f.scale(1, 1, .25); f.translate(0, 2.5, 0); f.rotateZ(-1.9); f.rotateY(a); f.translate(...top); parts.push(paintGeo(f, k % 2 ? '#3a7a3a' : '#4a8a40')); }
  parts.push(blob(.6, '#6a5030', top[0], top[1], 0, .8)); return { body: merge(parts) }; });
// a Monterey cypress: a leaning trunk and flat, wind-sheared layers of dark foliage
kind('cypress', (r) => { const lean = (r() - .5) * 1.2, parts = [trunk(.4, .6, 5, '#5a4636')];
  for (let k = 0; k < 3; k++) { const g = new THREE.IcosahedronGeometry(2.6 + r() * 1.4, 0); g.scale(1.5, .38, 1.1); parts.push(P(g, k % 2 ? '#2e4a30' : '#36563a', lean * k * .9 + (r() - .5) * 2, 4.6 + k * 1.1 + r() * .4, (r() - .5) * 2)); }
  return { body: merge(parts) }; });
// an Italian cypress: a dark green column
kind('italcypress', (r) => { const g = new THREE.IcosahedronGeometry(1, 0); g.scale(1.3, 5.5, 1.3); return { body: merge([trunk(.2, .3, 1.5, '#5a4636'), P(g, '#2a4a2e', 0, 6, 0)]) }; });
// a broadleaf tree with a rounder, fuller crown in a few greens
kind('oak', (r) => { const gs = ['#4a7030', '#557a34', '#3e6428', '#62843c', '#4c6a36'], a = gs[Math.floor(r() * 5)], b = gs[Math.floor(r() * 5)];
  return { body: merge([trunk(.4, .6, 3.8, '#5e4430'), blob(3.6, a, 0, 5.6, 0, .8), blob(2.8, b, 1.6 * (r() < .5 ? 1 : -1), 6.6, .8, .75)]) }; });
// a ponderosa pine: tall bare trunk, a ragged open crown up top (the Montana hills)
kind('ponderosa', (r) => ({ body: merge([trunk(.35, .55, 9, '#6a4a34'), cone(2.8, 5, '#2e4a2c', 0, 6, 0, 6), cone(2.2, 4.4, '#36522f', .3, 9, .2, 5), cone(1.4, 3.4, '#3c5a34', 0, 12, 0, 5)]) }));
// a yucca: a short shaggy trunk and a burst of stiff blades
kind('yucca', (r) => { const parts = [trunk(.18, .25, 1 + r(), '#7a6a50')]; const t = parts.length; const top = 1.1 + r() * .8;
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + r() * .4, e = .3 + r() * .9, f = new THREE.ConeGeometry(.12, 1.6, 3); f.translate(0, .8, 0); f.rotateZ(-e); f.rotateY(a); f.translate(0, top, 0); parts.push(paintGeo(f, k % 2 ? '#6a7a3a' : '#7e8a48')); }
  return { body: merge(parts) }; });
// a Joshua tree: a forked trunk, each arm ending in a spiky tuft
kind('joshua', (r) => { const parts = [trunk(.3, .4, 3, '#6a5a44')];
  for (let k = 0; k < 3 + Math.floor(r() * 2); k++) { const a = r() * TAU, e = .5 + r() * .5, L = 1.6 + r() * 1.4, g = new THREE.CylinderGeometry(.16, .22, L, 4, 1, true); g.translate(0, L / 2, 0); g.rotateZ(-e); g.rotateY(a); g.translate(0, 2.8, 0); parts.push(paintGeo(g, '#6a5a44'));
    const tx = Math.sin(e) * L * Math.cos(a), ty = 2.8 + Math.cos(e) * L, tz = -Math.sin(e) * L * Math.sin(a), b = new THREE.IcosahedronGeometry(.55, 0); b.scale(1, 1.3, 1); parts.push(P(b, '#5e7038', tx, ty, tz)); }
  return { body: merge(parts) }; });
// a Valley-of-Fire sandstone outcrop: lumpy domes and fins, red with cream swirls of cross-bedding, eroded into holes
kind('sandstone', (r) => { const parts = [], n = 2 + Math.floor(r() * 4), s0 = r() * 100, cc = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const rad = 4 + r() * 7, g0 = new THREE.IcosahedronGeometry(rad, 1); g0.deleteAttribute('normal'); g0.deleteAttribute('uv'); const g = mergeVertices(g0), p = g.attributes.position, cx = (r() - .5) * 16, cz = (r() - .5) * 12, sy = .5 + r() * .55, sx = .8 + r() * .7;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), m = .7 + .55 * fbm(x * .22 + s0 + k * 7, z * .22 + y * .18, 3, 3); p.setXYZ(i, x * m * sx, Math.max(-rad * .3, y) * m * sy, z * m); }
    g.translate(cx, rad * sy * .5, cz); const ng = g, q = ng.attributes.position, cols = new Float32Array(q.count * 3);
    for (let i = 0; i < q.count; i++) { const y = q.getY(i), x = q.getX(i), z = q.getZ(i);
      // cross-bedding: bands that swirl with height and wander across the rock, cream where they bleach out
      const band = Math.sin(y * .75 + Math.sin(x * .3 + z * .22 + s0) * 1.8 + fbm(x * .1, z * .1, 2, 5) * 3), pale = fbm(x * .16 + s0, z * .16 + y * .1, 2, 4);
      const t = (band + 1) / 2 + (pale - .5) * .3;
      cc.set(t < .18 ? '#a83a24' : t < .4 ? '#cc5630' : t < .56 ? '#e27c46' : t < .7 ? '#f0d4b0' : t < .8 ? '#e8a07a' : '#f4e4cc').multiplyScalar(.92 + .16 * fbm(x * .5, y * .5 + z * .3, 1, 6));
      cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b; }
    ng.setAttribute('color', new THREE.BufferAttribute(cols, 3)); ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.count * 2), 2)); ng.computeVertexNormals(); parts.push(ng);
  }
  return { body: merge(parts) }; });
// a coast redwood: a straight, fluted red-brown column with a flared foot, bare for half its height, then a narrow
// ragged crown of dark green tiers
kind('redwood', (r) => { const H = 40 + r() * 24, bark = ['#6e3a26', '#7a4430', '#5e3222'][Math.floor(r() * 3)], parts = [];
  { const g = new THREE.CylinderGeometry(1.7, 3.4, 6, 7, 1, true); g.translate(0, 3, 0); parts.push(paintGeo(g, bark)); }
  { const g = new THREE.CylinderGeometry(.7, 1.7, H, 7, 1, true); g.translate(0, 6 + H / 2, 0); parts.push(paintGeo(g, bark)); }
  // a narrow crown of drooping sprays from two-fifths of the way up to the top, wider low down
  for (let k = 0; k < 10; k++) { const u = k / 9, y = 6 + H * (.42 + u * .58), rr = (5.8 - u * 3.6) * (.8 + r() * .45), a = k * 2.4 + r(), o = (1 - u) * (2 + r() * 2), b = new THREE.OctahedronGeometry(rr, 0); b.scale(1, .5, 1); b.rotateY(r());
    parts.push(P(b, ['#2a4626', '#33532c', '#3a5e30', '#24402a'][k % 4], Math.cos(a) * o, y, Math.sin(a) * o)); }
  return { body: merge(parts) }; });
// sword ferns: a fountain of long fronds on the forest floor
kind('fern', (r) => { const parts = []; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + r() * .4, f = new THREE.ConeGeometry(.28, 2.2, 3); f.scale(1, 1, .2); f.translate(0, 1.1, 0); f.rotateZ(-.9 - r() * .5); f.rotateY(a); parts.push(paintGeo(f, k % 2 ? '#3e7a2e' : '#4e8a36')); } return { body: merge(parts) }; });
// a fallen log, moss on its back
kind('log', (r) => { const L = 10 + r() * 14, g = new THREE.CylinderGeometry(.9, 1.2, L, 7); g.rotateZ(Math.PI / 2); g.translate(0, .9, 0); const m = new THREE.CylinderGeometry(.5, .6, L * .8, 5, 1, true, -.8, 1.6); m.rotateZ(Math.PI / 2); m.translate(0, 1.5, 0);
  return { body: merge([paintGeo(g, '#6a4430'), paintGeo(m, '#5a7a34')]) }; });
// a dome tent and a picnic table: a campsite
kind('tent', (r) => { const c = ['#e8902a', '#2a6ab0', '#e8e4d8', '#3a8a4a', '#c8402a'][Math.floor(r() * 5)], g = new THREE.SphereGeometry(1.7, 7, 3, 0, TAU, 0, Math.PI / 2); g.scale(1.2, .85, 1);
  return { body: merge([P(g, c), box(1.4, .08, 2.6, '#4a4a50', 0, .01, 0), box(3.4, .1, 1, '#7a5a3a', 4, .78, 0), box(3.4, .08, .4, '#7a5a3a', 4, .45, .8), box(3.4, .08, .4, '#7a5a3a', 4, .45, -.8), box(.15, .78, 1.4, '#5a4030', 2.8, 0, 0), box(.15, .78, 1.4, '#5a4030', 5.2, 0, 0), cyl(.6, .6, .4, '#5a5a5a', 1.5, 0, 3.4, 8)]) }; });
kind('bush', (r) => ({ body: merge([blob(1.6, '#4a6a30', 0, .8, 0, .7), blob(1.2, '#567a36', 1, .9, .4, .7)]) }));
kind('scrub', (r) => ({ body: merge([blob(1.1, '#8a8a52', 0, .5, 0, .6), blob(.8, '#9a9a60', .7, .5, .3, .6)]) }));
kind('rock', (r) => { const g = new THREE.DodecahedronGeometry(3, 0); g.scale(1.3, .7, 1); return { body: merge([P(g, '#9a8878', 0, 1.2, 0)]) }; });
kind('redrock', (r) => { const g = new THREE.DodecahedronGeometry(3, 0); g.scale(1.3, .8, 1); return { body: merge([P(g, '#b8683c', 0, 1.4, 0)]) }; });
// a butte: a stepped table of red rock with a pale band, the desert's postcard shape
kind('butte', (r) => ({ body: merge([cyl(30, 36, 8, '#b45e36', 0, -2, 0, 9), cyl(24, 29, 22, '#c4703e', 0, 6, 0, 9), cyl(23, 24, 4, '#e0a070', 0, 28, 0, 9), cyl(21, 23, 6, '#c8783e', 0, 32, 0, 9)]) }));
kind('house', (r) => {
  const w = 10 + r() * 4, d = 8 + r() * 2, h = 3.2 + (r() < .3 ? 2.8 : 0), wall = ['#e8dcc0', '#c8d8e0', '#e8c8a0', '#d0c0d8', '#f0e8d8', '#a8c0a0'][Math.floor(r() * 6)], roof = ['#6a3a30', '#3a3a44', '#5a4a3a', '#2e4a5a'][Math.floor(r() * 4)];
  const body = merge([box(w, h, d, wall), gable(w + .8, d + 1, 2.6, roof, h), box(.9, 2.4, .9, '#7a4a3a', w * .25, h + .6, d * .15), box(4.4, 2.6, 6, wall, w / 2 + 2, 0, d / 2 - 3)]);
  return { body, glow: windows(w, h, d, { floors: h > 4 ? 2 : 1, per: 3, lit: .45, ww: .35, wh: .45, r }) };
});
kind('farmhouse', (r) => {
  const body = merge([box(12, 6, 9, '#f0ece0'), gable(13, 10, 3.6, '#5a2a24', 6), box(12.4, .3, 3, '#c8c0b0', 0, 2.6, 5.8), box(1, 3, 1, '#8a4a3a', 3, 6.6, 0)]);
  return { body, glow: windows(12, 6, 9, { floors: 2, per: 3, lit: .5, ww: .3, wh: .45, r }) };
});
kind('barn', (r) => ({ body: merge([box(16, 7, 11, '#a8322a'), gable(17, 12, 5, '#4a4a50', 7), box(5, 5.5, .2, '#f0e8e0', 0, 0, 5.6), box(4.4, 4.9, .22, '#8a2420', 0, .3, 5.62), cyl(3, 3, 14, '#c8ccd0', 11, 0, 0, 10), P(new THREE.SphereGeometry(3, 10, 5, 0, TAU, 0, Math.PI / 2), '#9aa2aa', 11, 14, 0)]) }));
kind('silo', (r) => ({ body: merge([cyl(3, 3, 16, '#c8ccd0', 0, 0, 0, 10), P(new THREE.SphereGeometry(3, 10, 5, 0, TAU, 0, Math.PI / 2), '#9aa2aa', 0, 16, 0), cyl(3, 3, 13, '#b8bcc0', 6.4, 0, 0, 10), P(new THREE.ConeGeometry(3.1, 2, 10), '#8a9298', 6.4, 14, 0)]) }));
// a grain elevator: the prairie skyscraper, a tall headhouse beside a row of bins
kind('elevator', (r) => ({ body: merge([box(8, 34, 10, '#d8cfc0'), gable(9, 11, 4, '#8a8a8a', 34), ...[0, 1, 2, 3].map(i => cyl(3.4, 3.4, 26, '#c8c0b2', 9 + i * 6.8, 0, 0, 12)), box(28, 3, 7.4, '#bcb4a6', 19, 26, 0)]) }));
kind('warehouse', (r) => {
  const w = 30 + r() * 20, d = 18 + r() * 8, h = 8 + r() * 4, c = ['#8a8f96', '#9a8a7a', '#7a8a8a', '#a89880'][Math.floor(r() * 4)];
  const body = merge([box(w, h, d, c), box(w + .6, .8, d + .6, '#5a5a60', 0, h), ...[-.3, 0, .3].map(k => box(4, 5, .3, '#4a4a50', w * k, 0, d / 2 + .1)), box(3, 2.4, 3, '#a0a4a8', w * .3, h + .8, 0)]);
  return { body, glow: windows(w, h, d, { floors: 1, per: 6, lit: .35, ww: .25, wh: .25, y0: h * .55, r }) };
});
kind('stack', (r) => ({ body: merge([cyl(1.6, 2.6, 34, '#7a6a68', 0, 0, 0, 10), cyl(1.8, 1.8, 1.4, '#a03028', 0, 28, 0, 10), cyl(1.7, 1.7, 1.2, '#e8e0d8', 0, 30, 0, 10)]) }));
// a water tower: tank and cap on four straight legs, no bracing
// a wooden fire lookout: four leaning timber legs tied by flat rings (no diagonal bracing), a cab with a gallery and a
// pyramid roof
kind('firetower', (r) => { const parts = [], H = 22, wood = '#6a4a30';
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const g = new THREE.CylinderGeometry(.28, .36, H + .4, 5); g.rotateX(sz * .1); g.rotateZ(-sx * .1); g.translate(sx * 2.4, H / 2, sz * 2.4); parts.push(paintGeo(g, wood)); }
  for (const y of [5, 10, 15, 19.5]) { const w = 2 * (3.5 - y / H * 2.2) + .4; for (const [x, z, ry] of [[0, w / 2, 0], [0, -w / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, Math.PI / 2]]) parts.push(box(w, .25, .25, '#7a5a3a', x, y, z, ry)); }
  parts.push(box(6.4, .35, 6.4, wood, 0, H, 0), box(4.2, 1.2, 4.2, '#7a5a3a', 0, H + .35, 0), box(4, 1.6, 4, '#2a2420', 0, H + 1.55, 0), box(4.4, .3, 4.4, '#7a5a3a', 0, H + 3.1, 0));
  for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) parts.push(box(.15, 1.1, .15, wood, x, H + .35, z));
  parts.push(P(new THREE.ConeGeometry(3.4, 2.2, 4).rotateY(Math.PI / 4), '#4a3a30', 0, H + 4.5, 0), cyl(.08, .08, 1.6, '#8a8a8a', 0, H + 5.6, 0, 4));
  return { body: merge(parts) }; });
kind('watertower', (r) => ({ body: merge([...[[-3, -3], [3, -3], [-3, 3], [3, 3]].map(([x, z]) => cyl(.35, .45, 22, '#8a9098', x, 0, z, 6)), cyl(6.5, 6.5, 7, '#c8ccd4', 0, 22, 0, 14), cone(6.8, 3, '#9aa0a8', 0, 29, 0, 14), cyl(.3, .3, 22, '#7a8088', 0, 0, 0, 6)]) }));
// a mine headframe, like the ones that stand over Butte: a tall steel tower on four leaning legs, two long back legs braced toward
// the engine house, and the big sheave wheels on top. HEADFRAME = points along its steel, for the red lights they carry at night
const HF = { H: 40, legs: [[-3.4, -3.4, -1.6, -1.6], [3.4, -3.4, 1.6, -1.6], [-3.4, 3.4, -1.6, 1.6], [3.4, 3.4, 1.6, 1.6]], back: [[-5, 22, -1.8, 1.6], [5, 22, 1.8, 1.6]] };
export const HEADFRAME = [...HF.legs, ...HF.back].flatMap(([x0, z0, x1, z1], i) => Array.from({ length: i > 3 ? 7 : 5 }, (_, k, u = (k + .6) / (i > 3 ? 7 : 5)) => [x0 + (x1 - x0) * u, HF.H * u * (i > 3 ? .92 : 1), z0 + (z1 - z0) * u]));
kind('headframe', (r) => {
  const { H, legs, back } = HF, iron = ['#2e2c30', '#3a3234', '#34302c'][Math.floor(r() * 3)], parts = [], up = new THREE.Vector3(0, 1, 0);
  const beam = (a, b, w) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), g = new THREE.BoxGeometry(w, l, w); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); parts.push(paintGeo(g, iron)); };
  for (const [x0, z0, x1, z1] of legs) beam([x0, -1, z0], [x1, H, z1], .75);
  for (const [x0, z0, x1, z1] of back) beam([x0, -1, z0], [x1, H * .92, z1], .95);
  const at = u => 3.4 - 1.8 * u; for (let k = 0; k < 6; k++) { const u = k / 6, v = (k + 1) / 6, a = at(u), b = at(v), y = H * u, Y = H * v; for (const s of [-1, 1]) { beam([-b, Y, s * b], [b, Y, s * b], .4); beam([s * b, Y, -b], [s * b, Y, b], .4); beam([(k % 2 ? 1 : -1) * a, y, s * a], [(k % 2 ? -1 : 1) * b, Y, s * b], .35); } }
  for (const u of [.3, .62]) beam([-5 + 3.2 * u, H * .92 * u, 22 - 20.4 * u], [5 - 3.2 * u, H * .92 * u, 22 - 20.4 * u], .45);
  parts.push(box(6, .5, 6, iron, 0, H, 0)); for (const x of [-1.2, 1.2]) { const g = new THREE.TorusGeometry(2.5, .28, 4, 14); g.rotateY(Math.PI / 2); g.translate(x, H + 2.6, 0); parts.push(paintGeo(g, '#4a4440')); for (const a of [0, Math.PI / 3, -Math.PI / 3]) beam([x, H + 2.6 - 2.4 * Math.cos(a), -2.4 * Math.sin(a)], [x, H + 2.6 + 2.4 * Math.cos(a), 2.4 * Math.sin(a)], .16); }
  parts.push(box(13, 7, 9, '#86685a', 0, 0, 31), gable(14, 10, 3, '#4a4448', 7, 0, 31), box(7, 5, 6, '#7a7470', -8, 0, -2)); // the engine house and a shed
  return { body: merge(parts) }; });
// the open pit's machines, big enough to read from town: a haul truck (nose +x) and an electric shovel
kind('haultruck', () => { const y = '#e0a020', k = '#2a2a2e', parts = [box(9, 1.4, 5, k, 0, 1.8, 0), box(3, 2.6, 6, y, 4, 2.6, 0), box(2, 1.6, 2.4, '#3a4450', 4.2, 5.2, -1.6), box(8.4, .6, 6.6, y, -1.6, 4, 0), box(7.4, 2.4, .5, y, -1.6, 4.4, 3.1), box(7.4, 2.4, .5, y, -1.6, 4.4, -3.1), box(3.4, .5, 6.4, y, 4, 6.9, 0), box(6.6, 2, 5.6, '#8a7a66', -1.8, 4.6, 0)];
  for (const x of [3.6, -3]) for (const s of [-1, 1]) { const g = new THREE.CylinderGeometry(1.7, 1.7, 1.5, 9); g.rotateX(Math.PI / 2); g.translate(x, 1.7, s * 2.6); parts.push(paintGeo(g, '#1c1c1e')); } return { body: merge(parts) }; });
kind('shovel', () => { const parts = [box(8, 1.8, 7, '#2a2a2e'), box(10, 6, 7.4, '#a8a294', -1, 2, 0), box(3, 2.4, 2.4, '#e8e0d0', 3, 8, 2)]; const arm = (len, a, x, y, w, c) => { const g = new THREE.BoxGeometry(len, w, w); g.translate(len / 2, 0, 0); g.rotateZ(a); g.translate(x, y, 0); parts.push(paintGeo(g, c)); };
  arm(17, .8, 3, 4, 1.1, '#c8482c'); arm(9, -.25, 7, 8.5, .8, '#3a3a40'); parts.push(box(3.2, 3, 3.6, '#3a3a40', 16.4, 4.6, 0)); return { body: merge(parts) }; });
// a city block tower: a plinth, a shaft of floors and something on the roof
kind('tower', (r) => {
  const w = 14 + r() * 10, d = 14 + r() * 10, floors = 6 + Math.floor(r() * 12), h = floors * 3.6, c = ['#b8b0a4', '#8a96a6', '#c4b8a0', '#9aa0a8', '#a88a70', '#7a8a9a'][Math.floor(r() * 6)];
  const parts = [box(w + 1, 4, d + 1, '#6a6a70'), box(w, h, d, c, 0, 4), box(w + .6, 1, d + .6, '#5a5a62', 0, h + 4)];
  if (r() < .5) parts.push(box(w * .5, 4, d * .5, c, 0, h + 5)); else parts.push(box(4, 3, 4, '#8a8e94', w * .2, h + 5, -d * .2), cyl(.15, .15, 9, '#6a6e74', -w * .25, h + 5, d * .25, 4));
  return { body: merge(parts), glow: windows(w, h, d, { floors, per: Math.round(w / 3.2), y0: 4, lit: .55, ww: .55, wh: .5, r }) };
});
kind('store', (r) => {
  const w = 40 + r() * 30, d = 30, h = 9 + r() * 3, c = ['#c8b8a0', '#a8b0b8', '#d0c0a8'][Math.floor(r() * 3)], band = ['#c4161c', '#1a5aa8', '#e8a020', '#2a8a4a'][Math.floor(r() * 4)];
  return { body: merge([box(w, h, d, c), box(w + .4, 2.2, d + .4, band, 0, h - 2.6), box(w * .3, 1, 4, '#5a5a60', 0, h - 4.5, d / 2 + 2)]), glow: windows(w, h, d, { floors: 1, per: 8, lit: .7, ww: .6, wh: .35, y0: 0, r }) };
});
// a radio mast: one tapering lattice-free pole with guy wires, no crossbars
kind('mast', (r) => ({ body: merge([cyl(.5, 1.4, 62, '#c84a3a', 0, 0, 0, 4), ...[0, 1, 2].map(i => { const a = i / 3 * TAU, g = new THREE.CylinderGeometry(.06, .06, 52, 3); g.rotateZ(.62); g.rotateY(a); g.translate(Math.cos(a) * 15, 22, -Math.sin(a) * 15); return paintGeo(g, '#8a8a8a'); })]) }));
kind('car', (r) => { const c = ['#c42a2a', '#2a5aa8', '#e8e0d0', '#2a2a30', '#8a8a90', '#3a7a4a', '#d8a020'][Math.floor(r() * 7)]; return { body: merge([box(4.4, .9, 1.9, c, 0, .35), box(2.4, .7, 1.7, c, -.2, 1.25), box(2.2, .5, 1.75, '#2a3440', -.2, 1.3)]) }; });
kind('boxcar', (r) => { const c = ['#8a3a2a', '#6a4a3a', '#3a5a6a', '#a88a3a', '#5a6a3a'][Math.floor(r() * 5)]; return { body: merge([box(15, 3.6, 3, c, 0, 1.1), box(15.4, .2, 3.2, '#3a3a3a', 0, 4.7), box(14, .8, 2, '#2a2a2a', 0, .3)]) }; });
kind('tank', (r) => ({ body: merge([cyl(1.5, 1.5, 13, '#e0e0e0', 0, 0, 0, 10).rotateZ(Math.PI / 2).translate(6.5, 2.6, 0), box(14, .7, 2, '#2a2a2a', 0, .3)]) }));
kind('shack', (r) => { const c = ['#c84a2a', '#2a6aa8', '#e8c040', '#3a8a5a', '#8a4aa0'][Math.floor(r() * 5)]; return { body: merge([box(3, 2.4, 3.4, c), gable(3.4, 3.8, 1, '#4a4a50', 2.4), box(.3, .8, .3, '#7a7a80', .8, 3, .6)]) }; });
kind('cabin', (r) => ({ body: merge([box(9, 3.6, 7, '#7a5236'), gable(10, 8, 3, '#3e4a3a', 3.6), box(1, 3, 1, '#6a6a6a', 3, 3.6, 0)]), glow: windows(9, 3.6, 7, { floors: 1, per: 2, lit: .6, ww: .3, wh: .45, r }) }));
kind('corn', (r) => { const parts = []; for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) parts.push(cone(.5, 2.6 + r() * .5, (i + j) % 2 ? '#7a8a3a' : '#8a9a48', i * 1.6 - 4, 0, j * 1.6 - 1.6, 4)); return { body: merge(parts) }; });
kind('hay', (r) => ({ body: merge([P(new THREE.CylinderGeometry(.9, .9, 1.4, 10).rotateZ(Math.PI / 2), '#d8b860', 0, .9, 0)]) }));
kind('boat', (r) => ({ body: merge([box(7, 1.4, 2.6, '#f0f0f0', 0, 0), box(2.4, 1.4, 2, '#e0e4e8', -.6, 1.4), cyl(.08, .08, 8, '#d0d0d0', 1, 1.4, 0, 4), P(new THREE.ConeGeometry(2, 7, 3).scale(.15, 1, 1), '#fff8f0', 1.5, 5.4, 0)]) }));
kind('ship', (r) => ({ body: merge([box(80, 7, 12, '#2a3a5a'), box(80.4, 1.2, 12.2, '#a8322a', 0, 0), box(12, 10, 11, '#e8e8e8', -30, 7), box(6, 4, 6, '#d0d0d0', -30, 17), ...[0, 1, 2, 3, 4, 5].map(i => box(9, 3 + (i * 7 % 4), 10, ['#c84a2a', '#2a6aa8', '#e8a030', '#3a8a5a', '#8a8a90'][i % 5], -16 + i * 9.5, 7))]), glow: windows(12, 10, 11, { floors: 3, per: 4, lit: .7, ww: .4, wh: .35, x: -30, y0: 7, r }) }));
kind('lighthouse', (r) => ({ body: merge([cyl(4, 5, 4, '#9a9a9a'), cyl(2.4, 3.4, 20, '#f4f0e8', 0, 4), cyl(2.42, 3.1, 3, '#c4282a', 0, 9), cyl(2.42, 2.75, 3, '#c4282a', 0, 16), cyl(2.8, 2.8, .6, '#3a3a3a', 0, 24), cyl(1.6, 1.6, 2.6, '#ffe8a0', 0, 24.6), cone(2.2, 2, '#c4282a', 0, 27.2)]) }));

// grid lines along one axis: every `cell` metres across a0..a1, then wider and wider out to +-rad
export function gridAxis(a0, a1, cell, rad, grow = 1.13) {
  const xs = [], n = Math.max(1, Math.round((a1 - a0) / cell)); for (let i = 0; i <= n; i++) xs.push(a0 + (a1 - a0) * i / n);
  let s = cell, p = a0; while (p > -rad) { s *= grow; p -= s; xs.unshift(Math.max(p, -rad)); }
  s = cell; p = a1; while (p < rad) { s *= grow; p += s; xs.push(Math.min(p, rad)); }
  return xs;
}
// a flat sheet lying down (y up): fine cells over the rect, coarser and coarser out to +-rad. For water that must reach
// the horizon but only needs its swell vertices up close.
export function gridPlane([x0, z0, x1, z1], cell, rad, grow = 1.13) {
  const xs = gridAxis(x0, x1, cell, rad, grow), zs = gridAxis(z0, z1, cell, rad, grow), nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), idx = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const k = i * nz + j; pos[k * 3] = xs[i]; pos[k * 3 + 2] = zs[j]; uv[k * 2] = xs[i] / 8; uv[k * 2 + 1] = -zs[j] / 8; }
  for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) { const a = i * nz + j, b = (i + 1) * nz + j; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nx * nz * 3).map((v, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(idx); geo.computeBoundingSphere();
  return geo;
}
// speckled near-white grain for land with no texture of its own: vertex colours give the colour, this gives it grit
let _grain = null;
const grain = () => _grain || (_grain = (() => { const t = paint(256, 256, (c, w, h) => { c.fillStyle = '#e8e8e8'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 200 + Math.floor(Math.random() * 55); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2.5, 1 + Math.random() * 2.5); }
  for (let i = 0; i < 40; i++) { const gr = c.createRadialGradient(0, 0, 0, 0, 0, 30); gr.addColorStop(0, 'rgba(0,0,0,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(Math.random() * w, Math.random() * h); c.fillStyle = gr; c.fillRect(-30, -30, 60, 60); c.restore(); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })());

// ---------- the kit ----------
export function backdrop(g, { seed = 7 } = {}) {
  const root = new THREE.Group(); root.name = 'backdrop'; g.add(root); (g.noBake || (g.noBake = [])).push(root);
  const glows = [], pts = [], night = { done: false };
  const R = rng(seed);
  let landAt = () => 0, meshAt = () => 0, hole = [-1e9, -1e9, -1e9, -1e9];
  const kit = { root, rnd: R, at: (x, z) => landAt(x, z) };
  // how far the haze lets you see (after the palette pass stretches the fog, app.js): place hills at a fraction of it
  kit.addQuiet = m => { quiet(m); root.add(m); return m; };
  kit.toonVC = () => farToon(); kit.rockyVC = () => rocky(farToon());
  kit.glowMat = () => { const gm = new THREE.MeshBasicMaterial({ vertexColors: true }); glows.push(gm); return gm; };
  kit.sight = (k = .8) => (g.S.fog ? g.S.fog.far * 1.6 : 1200) * k;

  // ground from the hole (the level's own floor) out to the horizon. plane: the level's ground mesh, whose material
  // and texture tiling carry on seamlessly; hills(x, z, d) rises with d = metres outside the hole; tint(x, z, d) -> colour
  kit.land = ({ hole: H, plane = null, mat = null, R: rad = 1500, y = -.06, base = () => 0, hills = () => 0, tint = null, cell = 16, grow = 1.13, uv = null, late = false }) => {
    hole = H; const [x0, z0, x1, z1] = H;
    const xs = gridAxis(x0, x1, cell, rad, grow), zs = gridAxis(z0, z1, cell, rad, grow), nx = xs.length, nz = zs.length;
    const dOut = (x, z) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    const hAt = (x, z) => { const d = dOut(x, z); return base(x, z) + hills(x, z, d); };
    // texture coordinates: carry on the level floor's own tiling when there is one
    let uvAt = uv || (!plane && !mat ? (x, z) => [x / 9, -z / 9] : null);
    if (!uvAt && plane) {
      const gp = plane.geometry.parameters, bb = (plane.geometry.computeBoundingBox(), plane.geometry.boundingBox), c = new THREE.Vector3(); bb.getCenter(c);
      plane.updateMatrixWorld(true); const flat = Math.abs(bb.max.y - bb.min.y) < Math.abs(bb.max.z - bb.min.z); // rotated in the geometry already, or by the mesh
      const cw = flat ? c.clone().applyMatrix4(plane.matrixWorld) : new THREE.Vector3(c.x, 0, -c.y).applyMatrix4(new THREE.Matrix4().makeTranslation(plane.position.x, plane.position.y, plane.position.z));
      uvAt = (x, z) => [(x - cw.x) / gp.width + .5, (-(z - cw.z)) / gp.height + .5];
    }
    const pos = new Float32Array(nx * nz * 3), uvs = new Float32Array(nx * nz * 2), cols = new Float32Array(nx * nz * 3), idx = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const k = i * nz + j, x = xs[i], z = zs[j]; pos[k * 3] = x; pos[k * 3 + 1] = y + hAt(x, z); pos[k * 3 + 2] = z;
      if (uvAt) { const [u, v] = uvAt(x, z); uvs[k * 2] = u; uvs[k * 2 + 1] = v; }
      const t = tint ? tint(x, z, dOut(x, z)) : null; const c = t ? (t.isColor ? t : col(t)) : { r: 1, g: 1, b: 1 }; cols[k * 3] = c.r; cols[k * 3 + 1] = c.g; cols[k * 3 + 2] = c.b;
    }
    const pad = 3; // overlap the level floor a little, a few cm lower, so there's never a crack
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nz - 1; j++) {
      if (xs[i] >= x0 + pad && xs[i + 1] <= x1 - pad && zs[j] >= z0 + pad && zs[j + 1] <= z1 - pad) continue;
      const a = i * nz + j, b = (i + 1) * nz + j, c = i * nz + j + 1, d = (i + 1) * nz + j + 1; idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2)); geo.setAttribute('color', new THREE.BufferAttribute(cols, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    let m2 = mat;
    if (!m2) { m2 = plane ? plane.material.clone() : toon('#fff', { map: grain() }); m2.vertexColors = true; if (plane) { m2.stencilWrite = false; m2.stencilFunc = THREE.AlwaysStencilFunc; } }
    m2.depthFunc = THREE.LessDepth; const m = quiet(new THREE.Mesh(geo, m2)); m.renderOrder = late ? 45 : -2; root.add(m); // late: after everything that stands on it, before the sky. Pays where walls hide most of it (mall, campus: 8-13% of a frame); elsewhere it's better first, as it hides the buried feet of hills and woods. On a tie with a road or the lot's own floor, they stay
    landAt = (x, z) => y + hAt(x, z); kit.landMesh = m;
    const cellOf = (a, v) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const q = (lo + hi + 1) >> 1; if (a[q] <= v) lo = q; else hi = q - 1; } return lo; };
    meshAt = (x, z) => { // the same land, but the height its triangles really have
      const i = cellOf(xs, x), j = cellOf(zs, z), u = Math.min(1, Math.max(0, (x - xs[i]) / (xs[i + 1] - xs[i]))), v = Math.min(1, Math.max(0, (z - zs[j]) / (zs[j + 1] - zs[j]))), h = (a, b) => pos[((i + a) * nz + j + b) * 3 + 1];
      return u + v < 1 ? h(0, 0) + u * (h(1, 0) - h(0, 0)) + v * (h(0, 1) - h(0, 0)) : h(1, 1) + (1 - u) * (h(0, 1) - h(1, 1)) + (1 - v) * (h(1, 0) - h(1, 1));
    };
    return m;
  };

  // a ring (or an arc a0..a1, radians, 0 = +x, turning toward +z) of hills or mountains, centred on cx, cz.
  // h: crest height, w: how far the slopes spread, rough: 0 smooth downs .. 1 jagged peaks, snow: height of the snow line
  kit.ridge = ({ r = 700, rz = null, h = 80, w = null, a0 = 0, a1 = TAU, seg = 180, seed: s = 1, rough = .5, freq = 7, c = '#5a7a4a', top = '#8a9a7a', snow = null, snowC = '#f2f6fa', cx = 0, cz = 0, y0 = -6, taper = .12, tree = null, rock = '#6c6e72', real = false, strata = null, cliff = false, mesa = 0 }) => {
    // real: a mountain range with a tree line: dense dark forest up the lower slopes, bare grey rock above, snow on the
    // peaks reaching down the gullies; more rows across the slope so spurs and gullies break up the faces
    // cliff: a desert escarpment, a skirt of talus then sheer faces to a jagged crest; strata: [[height 0..1, colour], ...]
    // bands of rock up the face, wavering along the range
    const full = Math.abs(a1 - a0) >= TAU - 1e-3, W = w || h * 2.2, rows = cliff
      ? [[-1, 0], [-.78, .1], [-.6, .2], [-.48, .27], [-.44, .45], [-.38, .62], [-.3, .74], [-.24, .86], [-.14, .93], [-.06, .97], [0, 1], [.25, .8], [1, 0]]
      : real
      ? [[-1, 0], [-.8, .16], [-.62, .32], [-.46, .48], [-.32, .63], [-.19, .77], [-.08, .9], [0, 1], [.2, .78], [.5, .45], [1, 0]]
      : [[-1, 0], [-.55, .42], [-.18, .86], [0, 1], [.3, .7], [1, 0]];
    const CR = col(rock);
    const crest = [], pos = [], cols = [], idx = [], C0 = col(c), C1 = col(top), CS = snow != null ? col(snowC) : null, tmp = new THREE.Color();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, a = a0 + (a1 - a0) * u, ph = full ? u : u * (a1 - a0) / TAU;
      // peaks: sharpened noise around the ring (sampled on a circle so a full ring has no seam)
      const nx = Math.cos(ph * TAU) * freq, nz = Math.sin(ph * TAU) * freq;
      let n = fbm(nx + 50, nz + 50, 5, s), rid = 1 - Math.abs(fbm(nx * 1.7 + 9, nz * 1.7 + 9, 4, s + 3) * 2 - 1);
      let k = (.35 + .65 * (n * (1 - rough) + rid * rough)) ** 1.3;
      if (mesa) k = Math.max(.1 + .12 * n, smooth(mesa, mesa + .06, n) * (.78 + .22 * smooth(.35, .65, fbm(nx * .6, nz * .6, 2, s + 21)) + .05 * hash2(i, 1, s))); // flat-topped tables with gaps between, on low footslopes
      if (!full) k *= smooth(0, taper, u) * smooth(1, 1 - taper, u);
      crest.push([a, h * k, (fbm(nx * 2, nz * 2, 2, s + 7) - .5) * W * .5]);
    }
    for (let i = 0; i <= seg; i++) {
      const [a, H, off] = crest[i], ca = Math.cos(a), sa = Math.sin(a);
      for (const [f, hf] of rows) {
        const jag = (hash2(i, f * 10, s) - .5) * H * (real || cliff ? .05 : .12) * rough;
        const gully = (real || cliff) && hf > 0 && hf < 1 ? (fbm(i * .35, f * 3, 2, s + 11) - .5) * W * .35 : 0; // spurs and gullies down the face
        const rr = r + off + gully + f * W * (.6 + .4 * hf), yy = y0 + (H - y0) * hf + (hf > 0 && hf < 1 ? jag : 0), rzz = rz ? rz / r : 1;
        pos.push(cx + ca * rr, yy, cz + sa * rr * rzz);
        if (strata) {
          const n = fbm(i * .13, yy * .02, 3, s + 5), q = yy / Math.max(1, H) + (n - .5) * .16 + (gully ? gully / W * .4 : 0); let c0 = strata[0][1];
          for (const [t, c] of strata) if (q >= t) c0 = c; tmp.set(c0).multiplyScalar(.86 + .28 * hash2(i, f * 7, s));
        } else if (real) {
          const n = fbm(i * .21, f * 2 + 3, 3, s + 5), tl = (tree ?? h * .45) + (n - .5) * h * .25; // a ragged tree line
          if (yy < tl) tmp.copy(C0).multiplyScalar(.8 + .45 * n); else tmp.copy(CR).lerp(C1, n).multiplyScalar(.85 + .3 * hash2(i, f * 7, s));
          if (CS && yy > snow + (gully > 0 ? -1 : 1) * Math.abs(gully) * .6 + (n - .5) * h * .2) tmp.copy(CS).multiplyScalar(.92 + .08 * n);
        } else {
          const t = Math.max(0, yy) / Math.max(1, h); tmp.copy(C0).lerp(C1, Math.min(1, t * 1.25));
          if (CS && yy > snow + jag * 2) tmp.copy(CS);
        }
        cols.push(tmp.r, tmp.g, tmp.b);
      }
    }
    const nr = rows.length;
    for (let i = 0; i < seg; i++) for (let j = 0; j < nr - 1; j++) { const a = i * nr + j, b = (i + 1) * nr + j; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx);
    geo.computeVertexNormals(); if (full) { const N = geo.attributes.normal; for (let j = 0; j < nr; j++) { const a = j, b = seg * nr + j, v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); } } // the ring closes without a crease
    const mat = rocky(real || cliff || strata ? new THREE.MeshLambertMaterial({ vertexColors: true }) : farToon(), real || cliff ? 1 : .5);
    const m = quiet(new THREE.Mesh(geo, mat)); m.material.side = THREE.DoubleSide; root.add(m); return m;
  };

  // roads: ribbons laid over the land along polylines [[x, z], ...], resampled every `step` m so they follow the hills.
  // All the paths in one call share one mesh.
  kit.roads = (paths, { w = 8, color = '#4a464c', step = 18, lift = .2, clip = true, map = null, per = 60, over = false } = {}) => { // map: a painted road, one copy every `per` metres; w: metres, or (x, z) => metres; over: lie on the land as it's drawn (its cells are coarse), so a road on a slope never dips under it
    const pos = [], idx = [], uv = [], wide = typeof w === 'function' ? w : () => w, W = typeof w === 'function' ? 10 : w;
    for (const path of paths) {
      const all = []; for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); for (let k = 0; k < n; k++) all.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
      all.push(path[path.length - 1]);
      // never across the level itself: the path is cut into runs that stay outside the hole
      const [x0, z0, x1, z1] = hole, inside = ([x, z]) => clip && x > x0 - W && x < x1 + W && z > z0 - W && z < z1 + W, runs = [[]];
      for (const p of all) { if (inside(p)) { if (runs[runs.length - 1].length) runs.push([]); } else runs[runs.length - 1].push(p); }
      for (const pts of runs) { if (pts.length < 2) continue;
      const base = pos.length / 3; let run = 0;
      pts.forEach(([x, z], i) => {
        const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)], dx = nx - px, dz = nz - pz, l = Math.hypot(dx, dz) || 1, ww = wide(x, z), ox = -dz / l * ww / 2, oz = dx / l * ww / 2;
        if (map) run += i ? Math.hypot(x - px, z - pz) : 0;
        for (const s of [-1, 1]) { const X = x + ox * s, Z = z + oz * s; let y = landAt(X, Z); if (over) { y = -1e9; for (const o of [0, .5, 1]) for (const e of [-.5, -.25, 0, .25, .5]) y = Math.max(y, meshAt(x + ox * s * o + dx / l * step * e, z + oz * s * o + dz / l * step * e)); } pos.push(X, y + lift, Z); uv.push(run / per, s > 0 ? 1 : 0); }
        if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); if (map) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const m = toon(color, { map }); m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
    const mesh = quiet(new THREE.Mesh(geo, m)); mesh.renderOrder = -1; root.add(mesh); return mesh;
  };

  // low banks along both sides of a road: snow a plow threw up, a ditch's spoil. at: metres from the middle to the inner foot
  kit.berms = (paths, { at = 4, w = 2.5, h = .8, color = '#eef3f9', step = 6 } = {}) => {
    const pos = [], idx = [];
    for (const path of paths) for (const s of [-1, 1]) { const pts = []; for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / step); for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); } pts.push(path[path.length - 1]);
      const base = pos.length / 3;
      pts.forEach(([x, z], i) => { const [px, pz] = pts[Math.max(0, i - 1)], [nx, nz] = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(nx - px, nz - pz) || 1, ox = -(nz - pz) / l * s, oz = (nx - px) / l * s, H = h * (i && i < pts.length - 1 ? .7 + .6 * R() : 0), W = w * (.85 + .3 * R());
        for (const [o, y] of [[at, -.1], [at + W * .4, H], [at + W, -.1]]) { const X = x + ox * o, Z = z + oz * o; pos.push(X, landAt(X, Z) + .06 + y, Z); }
        if (i) for (const q of [0, 1]) { const a = base + (i - 1) * 3 + q; s > 0 ? idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3) : idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } });
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const m = toon(color); m.side = THREE.DoubleSide; const mesh = quiet(new THREE.Mesh(geo, m)); root.add(mesh); return mesh;
  };

  // a single hill or island: a lumpy dome of radius r, peak h, at x, z (sits on the land, or rises out of the sea)
  kit.hill = ({ x, z, r = 60, h = 25, c = '#5a7a4a', top = '#7a8a5a', shore = null, shoreY = 0, snow = null, snowC = '#f4f8fc', seed: s = 3, y0 = -8, ex = 1, rings = 7, seg = 28, rough = .35 }) => {
    const pos = [], cols = [], idx = [], C0 = col(c), C1 = col(top), CS = shore ? col(shore) : null, tmp = new THREE.Color();
    for (let i = 0; i <= rings; i++) for (let j = 0; j < seg; j++) {
      const u = i / rings, a = j / seg * TAU, n = fbm(Math.cos(a) * 2 + s, Math.sin(a) * 2 + s, 3, s), rr = r * u * (.75 + .5 * n) * (i === rings ? 1.08 : 1);
      const k = i === rings ? 0 : Math.pow(1 - u * u, 1.4) * (1 - rough / 2 + rough * fbm(Math.cos(a) * 3 * u + 9, Math.sin(a) * 3 * u + 9, 3, s + 1));
      const yy = i === rings ? y0 : y0 + (h - y0) * k; pos.push(x + Math.cos(a) * rr * ex, yy, z + Math.sin(a) * rr);
      tmp.copy(C0).lerp(C1, Math.min(1, Math.max(0, yy) / h * 1.3)); if (CS && yy < shoreY + 2.5) tmp.copy(CS); if (snow != null && yy > snow) tmp.set(snowC); cols.push(tmp.r, tmp.g, tmp.b);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * seg + j, b = i * seg + (j + 1) % seg; idx.push(a, b, a + seg, b, b + seg, a + seg); }
    let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = quiet(new THREE.Mesh(geo, rocky(farToon(), .5))); m.material.side = THREE.DoubleSide; root.add(m); return m;
  };

  // spots for scenery: n random points in the annulus rIn..rOut (or a rect) that keep clear of the hole by `clear` m
  kit.spots = (n, { rIn = 0, rOut = 600, rect = null, clear = 12, test = null, yaw = null, scale = [.8, 1.25], cx = 0, cz = 0, tries = 30 } = {}) => {
    const out = [], [x0, z0, x1, z1] = hole;
    for (let i = 0; i < n; i++) for (let t = 0; t < tries; t++) {
      let x, z; if (rect) { x = rect[0] + R() * (rect[2] - rect[0]); z = rect[1] + R() * (rect[3] - rect[1]); } else { const a = R() * TAU, d = Math.sqrt(rIn * rIn + R() * (rOut * rOut - rIn * rIn)); x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d; }
      if (x > x0 - clear && x < x1 + clear && z > z0 - clear && z < z1 + clear) continue;
      if (test && !test(x, z)) continue;
      out.push([x, z, yaw == null ? R() * TAU : typeof yaw === 'function' ? yaw(x, z) : yaw, scale[0] + R() * (scale[1] - scale[0])]); break;
    }
    return out;
  };
  // rows of things along a line (fields of corn, cars in a lot, trains on a siding), jittered
  kit.row = (x0, z0, x1, z1, n, { jitter = 0, yaw = null, scale = [1, 1] } = {}) => {
    const out = [], yw = yaw ?? Math.atan2(-(z1 - z0), x1 - x0);
    for (let i = 0; i < n; i++) { const u = n > 1 ? i / (n - 1) : .5; out.push([x0 + (x1 - x0) * u + (R() - .5) * jitter, z0 + (z1 - z0) * u + (R() - .5) * jitter, yw, scale[0] + R() * (scale[1] - scale[0])]); }
    return out;
  };

  // instance a kind at spots [[x, z, yaw, scale], ...]. Several variants of each kind keep it from looking stamped.
  const groundAt = (x, z) => (g.heightAt && x > hole[0] && x < hole[2] && z > hole[1] && z < hole[3] ? g.heightAt(x, z) : meshAt(x, z)); // the lot's own ground reaches past its fence on the terrain levels
  kit.place = (name, spots, { variants = 3, y = 0, tint = .12, sink = .3, absY = false, foot = 0 } = {}) => { // foot: how wide it stands; on a slope it goes down to the lowest ground under that
    if (!spots.length) return;
    const vs = []; for (let v = 0; v < variants; v++) vs.push(KINDS[name](R));
    const by = vs.map(() => []); spots.forEach((s, i) => by[i % vs.length].push(s));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), Pp = new THREE.Vector3(), C = new THREE.Color();
    vs.forEach((v, k) => {
      const list = by[k]; if (!list.length) return;
      const mk = (geo, mat) => {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, z, yaw, sc, ay], i) => { Pp.set(x, (absY ? ay ?? 0 : foot ? Math.min(...[0, 1, 2, 3, 4, 5, 6, 7].map(q => groundAt(x + Math.cos(q * .785) * foot * sc, z + Math.sin(q * .785) * foot * sc))) : landAt(x, z)) + y - sink * sc, z); Q.setFromAxisAngle(Y, yaw); S.setScalar(sc); M.compose(Pp, Q, S); im.setMatrixAt(i, M); if (mat.vertexColors && tint) { const t = 1 - tint / 2 + R() * tint; im.setColorAt(i, C.setRGB(t, t, t)); } });
        im.computeBoundingSphere(); quiet(im); im.matrixAutoUpdate = false; root.add(im); return im;
      };
      const bm = farToon({ flat: v.flat }); mk(v.body, /sandstone|rock|butte/.test(name) ? rocky(bm) : bm);
      if (v.glow) { const gm = new THREE.MeshBasicMaterial({ vertexColors: true }); glows.push(gm); mk(v.glow, gm); }
    });
  };

  // instance a one-off kind made from [[geometry, colour], ...] parts (a level's own boats, say)
  kit.placeCustom = (name, fn, spots, variants = 3, o = {}) => { if (!KINDS[name]) kind(name, r => ({ body: merge(fn(r).map(([geo, c]) => paintGeo(geo, c))) })); kit.place(name, spots, { variants, sink: 0, absY: true, ...o }); };

  // points of light (street lamps, farm yard lights, a town over the hill): glowing dots, on at night and dusk
  let dotTex = null;
  kit.lights = (list, { color = '#ffd890', size = 2.2, day = false } = {}) => {
    if (!list.length) return;
    dotTex = dotTex || paint(64, 64, (c, w, h) => { const gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(255,255,255,.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
    const p = []; for (const [x, z, h = 6] of list) p.push(x, landAt(x, z) + h, z);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ map: dotTex, color: new THREE.Color(color).multiplyScalar(1.6), size, sizeAttenuation: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    m.userData.noBake = true; const o = quiet(new THREE.Points(geo, m)); o.userData.day = day; root.add(o); pts.push(o); return o;
  };

  // cars on a far road: pairs of headlights one way, tail lights the other. path: [[x, z], ...]; at day they're dots of colour
  kit.traffic = (path, { n = 10, speed = 24, h = 1, kind: what = 'car', scale = 1, at = (x, z) => landAt(x, z) } = {}) => {
    const segs = []; let L = 0; for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az); segs.push([ax, az, (bx - ax) / l, (bz - az) / l, l, L]); L += l; }
    const cars = []; for (let i = 0; i < n; i++) cars.push({ d: R() * L, dir: i % 2 ? 1 : -1, v: speed * (.8 + R() * .4) });
    const mk = (dir, color, size) => { const k = cars.filter(c => c.dir === dir).length; return k ? kit.lights(Array.from({ length: k * 2 }, () => [0, 0, 0]), { color, size, day: true }) : null; };
    const head = mk(1, '#fff4dc', 2.6), tail = mk(-1, '#ff3a2a', 2);
    for (const o of [head, tail]) if (o) { o.frustumCulled = false; o.userData.day = false; }
    const body = new THREE.InstancedMesh(KINDS[what](R).body, farToon(), n); quiet(body); body.frustumCulled = false; root.add(body);
    for (let i = 0; i < n; i++) body.setColorAt(i, what === 'car' ? new THREE.Color().setHSL(R(), .2 + R() * .5, .35 + R() * .4) : new THREE.Color('#fff'));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), S1 = new THREE.Vector3(scale, scale, scale), Pp = new THREE.Vector3();
    (g.tickers || (g.tickers = [])).push(dt => {
      let hi = 0, ti = 0; const hp = head?.geometry.attributes.position, tp = tail?.geometry.attributes.position;
      for (const c of cars) {
        c.d = ((c.d + c.v * c.dir * dt) % L + L) % L; let s = segs[0]; for (const q of segs) if (c.d >= q[5]) s = q;
        const u = c.d - s[5], side = c.dir * 3.2, px = s[0] + s[2] * u - s[3] * side, pz = s[1] + s[3] * u + s[2] * side, y = at(px, pz) + h;
        const arr = c.dir > 0 ? hp : tp, k = c.dir > 0 ? hi++ : ti++;
        const fx = px + s[2] * c.dir * 2.3, fz = pz + s[3] * c.dir * 2.3; // lights at the nose (head) or the tail
        if (arr) { arr.setXYZ(k * 2, fx - s[3] * .75, y, fz + s[2] * .75); arr.setXYZ(k * 2 + 1, fx + s[3] * .75, y, fz - s[2] * .75); }
        Pp.set(px, y - h, pz); Q.setFromAxisAngle(Y, Math.atan2(-s[3] * c.dir, s[2] * c.dir)); M.compose(Pp, Q, S1); body.setMatrixAt(cars.indexOf(c), M);
      }
      if (hp) hp.needsUpdate = true; if (tp) tp.needsUpdate = true; body.instanceMatrix.needsUpdate = true;
    });
  };

  // windows and lamps follow the time of day, once the match knows it (weather.js sets g.atmo after the level builds)
  (g.tickers || (g.tickers = [])).push(() => {
    if (night.done || !g.atmo) return; night.done = true;
    const tod = g.atmo.tod, k = { night: 1, indoor: 1, sunset: .6, day: 0 }[tod] ?? 0, storm = g.atmo.storm;
    // lit windows shine through the haze at night (a far town is mostly its lights); by day they're glass, and fog like the walls
    for (const m of glows) { m.color.copy(k > 0 ? new THREE.Color('#fff').multiplyScalar(.55 + k * .9) : new THREE.Color('#7a8696')); m.fog = k < .5; m.needsUpdate = true; }
    for (const o of pts) o.visible = o.userData.day || k > .3 || storm;
  });
  return kit;
}
