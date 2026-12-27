// Shared building blocks: cartoon materials, ink outlines, dentable panels, dents and scorch.
import * as THREE from 'three';
import { Box, twins, smoothNormals, spotKey } from './shape.js';
import { shrinkCanvas } from './lowmem.js';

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

// A respawned truck used to repaint every texture it has (livery, signs, plates, menu boards), a few dozen canvases a
// wreck, and a fight full of wrecks piled them up faster than the phone let go of the old ones (Pat's iPhone died a
// minute into a stormy Rally right after a run of blasts and wrecks). Inside paintCached(key, ...) the n-th paint()
// hands back the texture the last build under that key made, so every copy of a truck shares one set: the garage's, the one in
// the match, its wreck and the one that respawns. (Phones only at first; on computers each respawn cost ~200 ms and up to 20 MB of
// graphics memory until the old set was swept up.) Not before the lettering fonts are in, or the fallback would stick.
const PAINTED = new Map(); let scope = null, fontsIn = false;
export function paintCached(key, fn) {
  if (!(fontsIn ||= document.fonts.check('400 40px Bungee'))) return fn();
  let list = PAINTED.get(key); if (!list) PAINTED.set(key, list = []);
  const prev = scope; scope = { list, i: 0 };
  try { return fn(); } finally { scope = prev; }
}
// a match has begun: trucks that aren't in it leave the graphics card (their canvases stay, three sends them again when they're next drawn)
export function paintRest(inUse) { for (const [k, list] of PAINTED) if (!inUse.has(k)) for (const t of list) t?.dispose(); }
// Lettering too long for its board is drawn smaller, about the point it was placed at, instead of losing letters off the ends
// (Pat 2026-12-27: "many of the signs on buildings have letters cut off"). Slanted words may bleed off (graffiti), and so may
// anything more than twice too long: that's a ticker running on. `c.bleed = true` = leave it alone.
function keepIn(c) {
  for (const k of ['fillText', 'strokeText']) { const draw = CanvasRenderingContext2D.prototype[k];
    c[k] = function (t, x, y, mw) {
      const T = this.getTransform(), W = this.canvas.width, m = !this.bleed && T.a > 0 && Math.abs(T.b) < .02 && this.measureText(t), q = mw && m && m.width > mw ? mw / m.width : 1;
      if (m) { const X = T.a * x + T.c * y + T.e, L = m.actualBoundingBoxLeft * T.a * q, R = m.actualBoundingBoxRight * T.a * q, pad = W * .03;
        if (X - L < 0 || X + R > W) { const f = Math.min(1, L > 0 ? (X - pad) / L : 1, R > 0 ? (W - pad - X) / R : 1); if (f > .5) { this.save(); this.translate(x, y); this.scale(f, f); draw.call(this, t, 0, 0, ...(mw ? [mw] : [])); this.restore(); return; } } }
      return mw ? draw.call(this, t, x, y, mw) : draw.call(this, t, x, y);
    }; }
  return c;
}
export function paint(w, h, fn) {
  if (scope) {
    const s = scope, k = s.i++, t = s.list[k]; if (t && t.userData.painted === w + 'x' + h) return t;
    scope = null; try { return (s.list[k] = paint(w, h, fn)); } finally { scope = s; }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(keepIn(c.getContext('2d')), w, h);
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
    #elif defined(USE_INSTANCING)
      mat4 olMV = modelViewMatrix * instanceMatrix;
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
// a wave of straight creases: 1 on a ridge, -1 in a valley, flat metal between them
const pleat = x => { x -= Math.floor(x); return 1 - 4 * Math.abs(x - .5); };

/*
 * Push a dent into a panel.
 *   p      impact point, in the truck's local space
 *   dir    direction the metal is pushed (into the truck), local space, unit length
 *   radius how wide the dent is; depth how far the centre moves
 *   crumple 0 = smooth dish (a ram), 1 = jagged crumpled metal (a rocket)
 * Sheet metal doesn't turn to gravel, it folds: the dish is broken into flat facets by a few straight creases that cross at the
 * hit, and the metal that was pushed out of the way stands up as a lip round the edge. Valleys darken (vertex colour), so a
 * dent still reads from across the lot and on every graphics setting. Where the skin has been pushed further than it can
 * stretch it tears (dentK.z, paint.js draws the hole). Returns whether anything moved.
 */
const _v = new THREE.Vector3(), _o = new THREE.Vector3(), LIP = 1.3;
export function dentPanel(mesh, p, dir, radius, depth, crumple = .5, maxDef = .55, local = false, chip = 0) { // chip: extra paint knocked off (a slug barely bends the panel, but it leaves its mark)
  const g = mesh.geometry, pos = g.attributes.position, orig = g.userData.orig, col = g.attributes.color, bare = g.attributes.dentK; // bare: paint knocked off, scratched, torn (paint.js, trucks)
  const lp = local ? _o.copy(p) : _o.copy(p).sub(mesh.position), far = radius * LIP;
  if (!g.boundingSphere) g.computeBoundingSphere();
  if (!(lp.distanceTo(g.boundingSphere.center) <= g.boundingSphere.radius + far) || !isFinite(dir.x + dir.y + dir.z + depth + radius)) return false; // written so that a hit without a proper place or strength (NaN) can't take the whole panel with it
  // this hit's creases: two families of straight folds, their lean and spacing dealt from where it landed
  const a = hash(lp.x, lp.y, lp.z) * 3.1, b = a + 1.1 + hash(lp.z, lp.x, lp.y) * .5, w = 1 / Math.max(.42, radius * .62), ca = Math.cos(a) * w, sa = Math.sin(a) * w, cb = Math.cos(b) * w * 1.35, sb = Math.sin(b) * w * 1.35;
  const P = pos.array, D = maxDef; let hit = false;
  for (let i = 0, k3 = 0; i < pos.count; i++, k3 += 3) {
    const vx = P[k3], vy = P[k3 + 1], vz = P[k3 + 2], rx = vx - lp.x, ry = vy - lp.y, rz = vz - lp.z, d = Math.sqrt(rx * rx + ry * ry + rz * rz); if (d >= far) continue;
    const ox = orig[k3], oy = orig[k3 + 1], oz = orig[k3 + 2], n = hash(ox, oy, oz), k = Math.max(0, 1 - d / radius), f = k * k * (3 - 2 * k);
    // creases run through original positions, along the truck (x + z) and up it, so they carry on round a corner
    const u = ox - lp.x + oz - lp.z, h = oy - lp.y, fold = pleat(u * ca + h * sa + .5) * .6 + pleat(u * sb - h * cb + .3) * .4, lip = d > radius * .55 ? Math.sin(Math.PI * (d / radius - .55) / (LIP - .55)) : 0;
    const amt = depth * (f * (1 + crumple * (fold * .75 + n * .18)) - Math.max(0, lip) * .16 * (.4 + crumple) * (1 + fold)), side = crumple * depth * f * .3;
    let x = vx + dir.x * amt + fold * side * .5, y = vy + dir.y * amt - fold * side * .6 + n * side * .25, z = vz + dir.z * amt + fold * side * .5;
    const dx = x - ox, dy = y - oy, dz = z - oz, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (L > D) { const s = D / L; x = ox + dx * s; y = oy + dy * s; z = oz + dz * s; }
    P[k3] = x; P[k3 + 1] = y; P[k3 + 2] = z; hit = true;
    if (f <= 0) continue;
    if (col) { const s = 1 - Math.min(.5, depth * f * (.55 - fold * .75 * (.4 + crumple))); if (s < 1) { const C = col.array; for (let c = 0; c < 3; c++) C[k3 + c] = Math.max(.3, C[k3 + c] * s); } }
    if (bare) {
      const B = bare.array, ridge = Math.max(0, fold), L1 = Math.min(1, L / D);
      B[k3] = Math.min(1, B[k3] + depth * f * (.35 + crumple * .5 + ridge * 1.6) + chip * f); if (chip && B[k3] > .75) B[k3 + 2] = Math.min(1, B[k3 + 2] + chip * f * .4); B[k3 + 1] = Math.min(1, B[k3 + 1] + f * (.12 + depth * 1.4));
      if (L1 > .62) B[k3 + 2] = Math.min(1, B[k3 + 2] + f * depth * (.5 + crumple) * (L1 - .5) * 3 * (1 - fold * .5)); // stretched too far: it splits
    }
  }
  if (hit) { pos.needsUpdate = true; if (col) col.needsUpdate = true; if (bare) bare.needsUpdate = true; if (several) several.add(g); else reshape(g); }
  return hit;
}
const reshape = g => { g.computeVertexNormals(); smoothNormals(g); g.computeBoundingSphere(); };
// many dents at once (a truck being wrecked): the normals are worked out once at the end instead of after every one
let several = null;
export function dentTogether(fn) { if (several) return fn(); several = new Set(); try { fn(); } finally { const s = several; several = null; for (const g of s) reshape(g); } }
export function dentFalloff(p, q, radius) { const d = p.distanceTo(q); if (d >= radius) return 0; const k = 1 - d / radius; return k * k * (3 - 2 * k); }

// Burn a whole panel: black where the fire sat (low and in the middle), ash grey further out, a few licks of paint left. a: 1 = nothing spared
export function charPanel(mesh, a = 1) {
  const g = mesh.geometry, o = g.userData.orig, col = g.attributes.color; if (!col) return; const C = col.array;
  for (let i = 0; i < C.length; i += 3) {
    const x = o[i] + mesh.position.x, y = o[i + 1] + mesh.position.y, z = o[i + 2] + mesh.position.z;
    const n = Math.sin(x * 2.3 + z * 1.7) * .5 + Math.sin(z * 3.1 - y * 2.9 + 1.3) * .3 + Math.sin(y * 5.3 + x * 4.1 + z * .9) * .2; // broad patches, not speckle
    const keep = 1 - a * (n > .62 ? .78 - (n - .62) * .9 : .86 + n * .07), s = Math.min(C[i], 1) * Math.max(.05, keep);
    C[i] = s; C[i + 1] = s * .96; C[i + 2] = s * .92;
  }
  col.needsUpdate = true;
}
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
