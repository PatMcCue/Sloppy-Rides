// Shared building blocks: cartoon materials, ink outlines, dentable panels, dents and scorch.
import * as THREE from 'three';
import { Box, twins, smoothNormals, spotKey } from './shape.js';
import { shrinkCanvas, LOWMEM } from './lowmem.js';

// 4-step cartoon shading ramp
const ramp = (() => {
  const d = new Uint8Array([70, 140, 205, 255]);
  const t = new THREE.DataTexture(d, 4, 1, THREE.RedFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
})();
export function toon(color, o = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, map: o.map || null, emissiveMap: o.emissiveMap || null,
    emissive: o.emissive || '#000', vertexColors: !!o.vc, side: o.side || THREE.FrontSide, alphaTest: o.alphaTest || 0 });
  if (o.leafy) m.userData.leafy = o.leafy; // boughs and hedges: sprays of leaves instead of flat paint (surface.js)
  return m;
}
let chromeMat;
export const chrome = () => chromeMat || (chromeMat = new THREE.MeshStandardMaterial({ color: '#e8ecf0', metalness: 1, roughness: .22 }));

// Phones: a respawned truck repaints every texture it has (livery, signs, plates, menu boards), a few dozen canvases a
// wreck, and a fight full of wrecks piled them up faster than the phone let go of the old ones (Pat's iPhone died a
// minute into a stormy Rally right after a run of blasts and wrecks). Inside paintCached(key, ...) the n-th paint()
// hands back the texture the last build under that key made, so every copy of a truck shares one set.
// Everywhere since 2026-12-23: painting and sending up a livery again was a third of what a respawn cost. Computers forget them when the match ends.
const PAINTED = new Map(); let scope = null;
export function forgetPaint() { if (!LOWMEM) PAINTED.clear(); }
export function paintCached(key, fn) {
  let list = PAINTED.get(key); if (!list) PAINTED.set(key, list = []);
  const prev = scope; scope = { list, i: 0 };
  try { return fn(); } finally { scope = prev; }
}
export function paint(w, h, fn) {
  if (scope) {
    const s = scope, k = s.i++, t = s.list[k]; if (t && t.userData.painted === w + 'x' + h) return t;
    scope = null; try { return (s.list[k] = paint(w, h, fn)); } finally { scope = s; }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  // phones: drawn full size, kept small (lowmem.js)
  const t = new THREE.CanvasTexture(shrinkCanvas(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.painted = w + 'x' + h; return t;
}

// Draw a physics body where it is *between* fixed 60 Hz steps (cannon fills interpolatedPosition when the world
// is stepped with a frame time). Copying body.position instead makes moving things stutter on any screen that
// isn't locked to exactly 60 fps: 120/144 Hz monitors see a step only every other frame, and frame-time jitter
// at 60 Hz gives 0-or-2-step frames. A body that was just teleported (respawn, tow, new debris) snaps instead.
export function syncBody(obj, b) {
  const ip = b.interpolatedPosition, p = b.position, dx = ip.x - p.x, dy = ip.y - p.y, dz = ip.z - p.z;
  if (dx * dx + dy * dy + dz * dz > 9) { obj.position.set(p.x, p.y, p.z); obj.quaternion.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w); return false; }
  obj.position.set(ip.x, ip.y, ip.z); const q = b.interpolatedQuaternion; obj.quaternion.set(q.x, q.y, q.z, q.w); return true;
}

// Ink outline: a slightly inflated back-face copy sharing the same geometry, so it dents along with the panel.
// It inflates along "smoothed" normals (averaged where faces meet) so corners don't split open.
const outlineMat = new THREE.MeshBasicMaterial({ color: '#0d0a08', side: THREE.BackSide });
// Never thinner than about one screen pixel: a fixed 2.5 cm line is a quarter of a pixel on a truck 60 m away, and
// sub-pixel lines break into dotted, crawling fragments that no anti-aliasing can join back up.
// outlinePx is the size of one pixel per metre of distance, kept current by the app as the view or resolution changes.
export const outlinePx = { value: .0016 };
outlineMat.onBeforeCompile = sh => {
  sh.uniforms.outlinePx = outlinePx;
  sh.vertexShader = 'attribute vec3 outlineNormal;\nuniform float outlinePx;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_BATCHING
      mat4 olMV = modelViewMatrix * batchingMatrix; // a batched truck piece (truckbatch.js): its own matrix is per instance
    #else
      mat4 olMV = modelViewMatrix;
    #endif
    float olDist = max(0.0, -(olMV * vec4(transformed, 1.0)).z), olScale = max(1e-4, length(olMV[0].xyz));
    transformed += outlineNormal * max(OUTLINE, olDist * outlinePx / olScale);`);
};
const outlineMats = {};
function outlineMaterial(w) {
  const k = w.toFixed(3); if (outlineMats[k]) return outlineMats[k];
  const m = outlineMat.clone(); m.onBeforeCompile = sh => outlineMat.onBeforeCompile(sh); m.defines = { OUTLINE: w.toFixed(4) }; m.customProgramCacheKey = () => 'ol' + k;
  return (outlineMats[k] = m);
}
export function addOutline(mesh, w = .025) {
  const g = mesh.geometry.userData.outlineGeo || mesh.geometry; if (!g.attributes.outlineNormal) {
    if (!g.attributes.normal) g.computeVertexNormals();
    // average the normals of every vertex at the same spot (to the millimetre). Keyed once per vertex, by number:
    // text keys were a third of a respawn's build time
    const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count, ids = new Map(), grp = new Int32Array(n), sum = [];
    for (let i = 0; i < n; i++) {
      const k = spotKey(Math.round(pos.getX(i) * 1000), Math.round(pos.getY(i) * 1000), Math.round(pos.getZ(i) * 1000));
      let id = ids.get(k); if (id === undefined) { id = sum.length; ids.set(k, id); sum.push(0, 0, 0); }
      grp[i] = id; sum[id] += nor.getX(i); sum[id + 1] += nor.getY(i); sum[id + 2] += nor.getZ(i);
    }
    const on = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const j = grp[i], x = sum[j], y = sum[j + 1], z = sum[j + 2], l = Math.hypot(x, y, z) || 1; on[i * 3] = x / l; on[i * 3 + 1] = y / l; on[i * 3 + 2] = z / l; }
    g.setAttribute('outlineNormal', new THREE.BufferAttribute(on, 3));
  }
  const o = new THREE.Mesh(g, outlineMaterial(w)); o.raycast = () => {}; o.userData.outline = true; o._leaf = true; mesh.add(o); return o;
}

// A box subdivided finely enough to dent, with per-vertex colour (for scorch) and a copy of its original shape.
// Panels get softer edges than trim: a food truck's body is all rolled seams and rounded corners.
// o.crown: the top bulges up this much in the middle (roofs and hoods are never flat); tall panels get a little by default
// o.slope: the top falls away this much toward the front (+z), like a hood running down to the grille
export function panelBox(w, h, d, [sx, sy, sz], mats, r = Math.min(.22, Math.min(w, h, d) * .15), o = {}) {
  const g = new Box(w, h, d, sx, sy, sz, { r });
  const crown = o.crown ?? (h >= 1 && w > 1 ? Math.min(.07, w * .03) : 0), slope = o.slope || 0;
  if (crown || slope) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ty = (y + h / 2) / h, top = ty ** 3;
      p.setY(i, y + crown * Math.max(0, 1 - (2 * x / w) ** 2) * top - slope * ((z + d / 2) / d) * ty);
    }
    g.computeVertexNormals(); g.computeBoundingSphere();
  }
  twins(g); smoothNormals(g);
  const n = g.attributes.position.count; g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  g.userData.orig = g.attributes.position.array.slice();
  const m = new THREE.Mesh(g, mats); m.castShadow = m.receiveShadow = true; addOutline(m); return m;
}

// Make any mesh dentable: give it vertex colours (for scorch) and remember its original shape.
export function deformable(mesh, outline = true) {
  const g = mesh.geometry;
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  g.userData.orig = g.attributes.position.array.slice(); if (g.userData.round) twins(g);
  const ms = Array.isArray(mesh.material) ? mesh.material : [mesh.material]; ms.forEach(m => { m.vertexColors = true; });
  mesh.castShadow = mesh.receiveShadow = true; if (outline) addOutline(mesh); return mesh;
}
// Dent/scorch a mesh from a world-space hit, whatever its rotation
const _iq = new THREE.Quaternion(), _lp = new THREE.Vector3(), _ld = new THREE.Vector3();
export function dentWorld(mesh, pW, dirW, radius, depth, crumple, maxDef = .5) {
  mesh.updateWorldMatrix(true, false); _lp.copy(pW); mesh.worldToLocal(_lp);
  mesh.getWorldQuaternion(_iq).invert(); _ld.copy(dirW).applyQuaternion(_iq).normalize();
  const s = mesh.getWorldScale(new THREE.Vector3()).x || 1;
  return dentPanel(mesh, _lp, _ld, radius / s, depth / s, crumple, maxDef / s, true);
}
export function scorchWorld(mesh, pW, radius, amount) {
  mesh.updateWorldMatrix(true, false); _lp.copy(pW); mesh.worldToLocal(_lp); scorchPanel(mesh, _lp, radius, amount, true);
}

// Deterministic noise from a position, so vertices that share a corner move together (no cracks at seams)
function hash(x, y, z) { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }

/*
 * Push a dent into a panel.
 *   p      impact point, in the truck's local space
 *   dir    direction the metal is pushed (into the truck), local space, unit length
 *   radius how wide the dent is; depth how far the centre moves
 *   crumple 0 = smooth dish (a ram), 1 = jagged crumpled metal (a rocket)
 * Returns the displacement at any point, so bolted-on parts can ride along with the dent.
 */
const _v = new THREE.Vector3(), _o = new THREE.Vector3();
export function dentPanel(mesh, p, dir, radius, depth, crumple = .5, maxDef = .55, local = false) {
  const g = mesh.geometry, pos = g.attributes.position, orig = g.userData.orig, bare = g.attributes.dentK; // bare: paint knocked off, scratches (paint.js, trucks on High)
  const lp = local ? _o.copy(p) : _o.copy(p).sub(mesh.position);
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (lp.distanceTo(g.boundingSphere.center) > g.boundingSphere.radius + radius) return false;
  let hit = false;
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i); const d = _v.distanceTo(lp); if (d >= radius) continue;
    const k = 1 - d / radius, f = k * k * (3 - 2 * k);
    const ox = orig[i * 3], oy = orig[i * 3 + 1], oz = orig[i * 3 + 2], n = hash(ox, oy, oz);
    const amt = depth * f * (1 + crumple * n * .8);
    _v.addScaledVector(dir, amt);
    _v.x += hash(oy, oz, ox) * crumple * depth * f * .35; _v.y += hash(oz, ox, oy) * crumple * depth * f * .35; _v.z += n * crumple * depth * f * .35;
    const dx = _v.x - ox, dy = _v.y - oy, dz = _v.z - oz, L = Math.hypot(dx, dy, dz);
    if (L > maxDef) { const s = maxDef / L; _v.set(ox + dx * s, oy + dy * s, oz + dz * s); }
    pos.setXYZ(i, _v.x, _v.y, _v.z); hit = true;
    if (bare) bare.setXY(i, Math.min(1, bare.getX(i) + depth * f * (1.5 + crumple)), Math.min(1, bare.getY(i) + f * (.12 + depth * 1.4)));
  }
  if (hit) { pos.needsUpdate = true; if (bare) bare.needsUpdate = true; g.computeVertexNormals(); smoothNormals(g); g.computeBoundingSphere(); }
  return hit;
}
export function dentFalloff(p, q, radius) { const d = p.distanceTo(q); if (d >= radius) return 0; const k = 1 - d / radius; return k * k * (3 - 2 * k); }

// Darken vertex colours around a point: soot and burnt paint. amount 1 = black.
export function scorchPanel(mesh, p, radius, amount, local = false) {
  const g = mesh.geometry, pos = g.attributes.position, col = g.attributes.color; if (!col) return;
  const lp = local ? _o.copy(p) : _o.copy(p).sub(mesh.position);
  for (let i = 0; i < pos.count; i++) {
    _v.fromBufferAttribute(pos, i); const d = _v.distanceTo(lp); if (d >= radius) continue;
    const k = 1 - d / radius, keep = 1 - amount * k * (0.75 + .25 * hash(_v.x * 3, _v.y * 3, _v.z * 3));
    col.setXYZ(i, col.getX(i) * keep, col.getY(i) * keep * .97, col.getZ(i) * keep * .94);
  }
  col.needsUpdate = true;
}
