// Lighter stand-ins for the shadow and outline passes.
//
// Every solid thing is drawn up to three times a frame: once for the picture, once into the sun's shadow map and
// once more as its ink outline (an inverted hull, kit.js addOutline). Rounded edges (shape.js), leaves (foliage.js)
// and building relief made the picture look modelled, but they also tripled the triangles in the two passes where
// nobody can see them: a shadow-map texel is a few centimetres across and an outline is a pixel or two wide.
//
// lighten(root) walks a built level or truck once and, for any mesh heavy enough to matter:
//  - shadows: the mesh stops casting, and a child copy made of a simplified version of its shape casts instead. The
//    copy lives on layer 1 only: the shadow cameras see layer 1 (enableShadowLayer), the game cameras never do, so it
//    costs nothing in the picture.
//  - outlines: the ink hull switches to a simplified shape (a smaller error, since its edge is on screen).
// The picture itself keeps every triangle. Simplified shapes come from meshoptimizer and are cached per geometry, so
// a shape shared by a hundred trees is simplified once.
import * as THREE from 'three';
import { MeshoptSimplifier as MS } from 'meshoptimizer';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let ready = false; MS.ready.then(() => { ready = true; }).catch(() => {});
export const SHADOW_LAYER = 1;
const MIN_TRIS = 160; // below this a stand-in saves less than it costs in bookkeeping
const cache = new WeakMap(); // geometry -> { shadow, outline }
export const lodStats = { meshes: 0, shadowIn: 0, shadowOut: 0, outlineIn: 0, outlineOut: 0, farIn: 0, farOut: 0, farFixed: 0, swaps: 0, ms: 0 };

const triCount = g => (g.index ? g.index.count : g.attributes.position?.count || 0) / 3;

// position-only copy welded at shared corners (UV and normal seams don't matter to a depth or hull pass), simplified
// to an absolute error in the geometry's own units
function simplified(g, err, ratio, sloppy = 0) {
  const P = g.attributes.position; if (!P || P.itemSize !== 3 || g.morphAttributes?.position) return null;
  const n = P.count, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  let idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
  const dr = g.drawRange; if (dr && (dr.start > 0 || dr.count < idx.length)) idx = idx.slice(dr.start, Math.min(idx.length, dr.start + dr.count));
  // weld: every vertex points at the first vertex at the same spot
  const remap = MS.generatePositionRemap(pos, 3); for (let i = 0; i < idx.length; i++) idx[i] = remap[idx[i]];
  const target = Math.max(12, Math.floor(idx.length * ratio / 3) * 3);
  let [out] = MS.simplify(idx, pos, 3, target, err, ['ErrorAbsolute', 'Prune']);
  // a crown covered in hundreds of separate leaves can't be simplified edge by edge: for a shadow, let the leaves
  // melt into the crown (sloppy = absolute error allowed, in the geometry's units)
  if (sloppy && out.length > idx.length * .5) {
    const ext = MS.getScale(pos, 3) || 1;
    const [o2] = MS.simplifySloppy(idx, pos, 3, null, Math.max(12, Math.floor(idx.length * .2 / 3) * 3), sloppy / ext);
    if (o2.length >= 12 && o2.length < out.length) out = o2;
  }
  if (out.length >= idx.length * .85) return null; // not worth a second copy
  const [compact, vc] = MS.compactMesh(out); // renumbers out in place; compact maps old vertex -> new
  return { idx: out, pos, compact, vc };
}

function build(g, err, ratio, sloppy) {
  const s = simplified(g, err, ratio, sloppy); if (!s) return null;
  // compactMesh renumbers indices in place and returns the old->new map; gather the surviving positions
  const [map, vc] = [s.compact, s.vc];
  const vp = new Float32Array(vc * 3);
  for (let old = 0; old < map.length; old++) { const nw = map[old]; if (nw !== 0xffffffff && nw < vc) { vp[nw * 3] = s.pos[old * 3]; vp[nw * 3 + 1] = s.pos[old * 3 + 1]; vp[nw * 3 + 2] = s.pos[old * 3 + 2]; } }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(vp, 3));
  out.setIndex(new THREE.BufferAttribute(vc > 65535 ? s.idx : Uint16Array.from(s.idx), 1));
  out.computeVertexNormals(); out.boundingSphere = g.boundingSphere?.clone() || null; out.boundingBox = g.boundingBox?.clone() || null;
  if (!out.boundingSphere) out.computeBoundingSphere();
  return out;
}


// Far copy for the picture itself: same look from across the arena, fewer triangles. Shading, paint (uv) and vertex
// colour are weighted so they survive; what goes is detail along flat runs (the long strips of a rounded edge) and
// curvature a few centimetres deep, which is under a pixel past FAR metres.
export const FAR = 34;
const FAR_ERR = .03;
function farGeometry(g, scale) {
  if (!g.attributes.normal || g.morphAttributes?.position || g.attributes.position.usage !== THREE.StaticDrawUsage) return null;
  for (const k in g.attributes) if (g.attributes[k].isInterleavedBufferAttribute) return null;
  const w = mergeVertices(g, 1e-5); // welds identical vertices (all attributes equal); keeps groups
  const P = w.attributes.position, N = w.attributes.normal, UV = w.attributes.uv, C = w.attributes.color, n = P.count;
  const pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = P.getX(i); pos[i * 3 + 1] = P.getY(i); pos[i * 3 + 2] = P.getZ(i); }
  const stride = 3 + (UV ? 2 : 0) + (C ? 3 : 0), at = new Float32Array(n * stride), wts = [.25, .25, .25];
  if (UV) wts.push(1.5, 1.5); if (C) wts.push(.6, .6, .6);
  for (let i = 0; i < n; i++) {
    let o = i * stride; at[o++] = N.getX(i); at[o++] = N.getY(i); at[o++] = N.getZ(i);
    if (UV) { at[o++] = UV.getX(i); at[o++] = UV.getY(i); }
    if (C) { at[o++] = C.getX(i); at[o++] = C.getY(i); at[o++] = C.getZ(i); }
  }
  const all = Uint32Array.from(w.index.array), groups = w.groups.length ? w.groups : [{ start: 0, count: all.length, materialIndex: 0 }];
  const parts = [], outGroups = []; let total = 0;
  for (const gr of groups) {
    const slice = all.slice(gr.start, Math.min(all.length, gr.start + gr.count)); if (!slice.length) continue;
    const [out] = MS.simplifyWithAttributes(slice, pos, 3, at, stride, wts, null, Math.max(3, Math.floor(slice.length * .1 / 3) * 3), FAR_ERR / scale, ['ErrorAbsolute']);
    parts.push(out); outGroups.push({ start: total, count: out.length, materialIndex: gr.materialIndex }); total += out.length;
  }
  if (total > all.length * .8) { w.dispose(); return null; }
  const idx = new Uint32Array(total); let o = 0; for (const p of parts) { idx.set(p, o); o += p.length; }
  const [map, vc] = MS.compactMesh(idx);
  const out = new THREE.BufferGeometry();
  for (const k in w.attributes) {
    const A = w.attributes[k], sz = A.itemSize, src = A.array, dst = new src.constructor(vc * sz);
    for (let i = 0; i < map.length; i++) { const j = map[i]; if (j < vc) for (let c = 0; c < sz; c++) dst[j * sz + c] = src[i * sz + c]; }
    out.setAttribute(k, new THREE.BufferAttribute(dst, sz, A.normalized));
  }
  out.setIndex(new THREE.BufferAttribute(vc > 65535 ? idx : Uint16Array.from(idx), 1));
  for (const gr of outGroups) out.addGroup(gr.start, gr.count, gr.materialIndex);
  out.boundingSphere = g.boundingSphere?.clone() || null; out.boundingBox = g.boundingBox?.clone() || null; if (!out.boundingSphere) out.computeBoundingSphere();
  out.userData = { ...g.userData, lodFar: true }; w.dispose();
  return out;
}
const farCache = new WeakMap();
function farFor(g, scale) {
  if (farCache.has(g)) return farCache.get(g);
  let f = null; try { f = farGeometry(g, scale); } catch (e) { f = null; }
  farCache.set(g, f); return f;
}

// scale of a mesh in the world, so a stand-in's error is measured in metres whatever the geometry's units
const _s = new THREE.Vector3();
const worldScale = o => { o.updateWorldMatrix(true, false); o.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), _s); return Math.max(1e-3, Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)); };

function forGeometry(g, scale) {
  let c = cache.get(g); if (c && c.scale <= scale * 1.5 && c.scale >= scale / 1.5) return c;
  c = { scale, shadow: null, outline: null };
  try {
    const crown = g.userData.outlineGeo; // foliage: the crown without its leaves (foliage.js)
    c.shadow = build(crown || g, .02 / scale, .02, .15 / scale) || crown || null; // 2 cm: well under a shadow-map texel
    c.outline = build(crown || g, .006 / scale, .02); // 6 mm: the hull's edge is on screen, so keep its silhouette honest
  } catch (e) { c.shadow = c.outline = null; }
  cache.set(g, c); return c;
}

// the ink hull's push-out direction: the averaged normal at each welded corner, as kit.js addOutline does
function withOutlineNormals(g) {
  if (g.attributes.outlineNormal) return g;
  g.setAttribute('outlineNormal', g.attributes.normal.clone()); // already welded and smooth
  return g;
}

export function enableShadowLayer(scene) {
  scene.traverse(o => { if (o.isLight && o.shadow?.camera) { o.shadow.camera.layers.enable(0); o.shadow.camera.layers.enable(SHADOW_LAYER); } });
}

// skipOutline: meshes whose hull must keep following the real shape (a truck's dentable panels)
// far: also give level meshes a far copy for the picture (not trucks: their panels dent). bounds: the arena's
// half-size, so an instanced forest that sits wholly outside the arena can use its far copy all the time.
export function lighten(root, { skipOutline = null, far = false, bounds = null } = {}) {
  if (!ready) return;
  const t0 = performance.now(), jobs = [], list = root.userData.lodList || (root.userData.lodList = []);
  root.traverse(o => { if (o.isMesh && !o.userData.lodProxy && !o.isSkinnedMesh) jobs.push(o); });
  for (const o of jobs) {
    const g = o.geometry; if (!g || triCount(g) < MIN_TRIS) continue;
    if (o.userData.outline) {
      const host = o.parent; if (host?.geometry?.userData.orig || (skipOutline && host && skipOutline.has(host))) continue; // a dentable hull must follow its dents
      if (o.userData.lodDone) continue; o.userData.lodDone = true;
      const c = forGeometry(g, worldScale(o)); if (!c.outline) continue;
      lodStats.outlineIn += triCount(g); lodStats.outlineOut += triCount(c.outline);
      o.geometry = withOutlineNormals(c.outline); continue;
    }
    if (far && !o.userData.lodFarDone && !o.isSkinnedMesh && !g.userData.orig && triCount(g) >= 300) { // orig: dentable (kit.js deformable)
      o.userData.lodFarDone = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (!mats.some(m => !m || m.type === 'ShaderMaterial' || m.type === 'RawShaderMaterial' || m.isPointsMaterial)) {
        const f = farFor(g, worldScale(o));
        if (f) {
          lodStats.farIn += triCount(g) * (o.isInstancedMesh ? o.count : 1); lodStats.farOut += triCount(f) * (o.isInstancedMesh ? o.count : 1);
          if (o.isInstancedMesh) { if (bounds && allOutside(o, bounds)) { o.geometry = f; lodStats.farFixed++; } }
          else list.push({ o, near: g, far: f, r: (g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere)).radius * worldScale(o) });
        }
      }
    }
    if (!o.castShadow || o.userData.lodDone) continue;
    const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat.transparent || mat.alphaTest > 0 || mat.alphaMap || mat.type === 'ShaderMaterial' || mat.type === 'RawShaderMaterial') continue;
    o.userData.lodDone = true;
    const c = forGeometry(g, worldScale(o)); if (!c.shadow) continue;
    let p;
    if (o.isInstancedMesh) {
      p = new THREE.InstancedMesh(c.shadow, mat, o.instanceMatrix.count);
      p.instanceMatrix = o.instanceMatrix; Object.defineProperty(p, 'count', { get: () => o.count, set: () => {} });
      p.frustumCulled = false;
    } else p = new THREE.Mesh(c.shadow, mat);
    if (o.customDepthMaterial) p.customDepthMaterial = o.customDepthMaterial;
    p.castShadow = true; p.receiveShadow = false; p.layers.set(SHADOW_LAYER); p.raycast = () => {};
    p.userData.lodProxy = true; p.userData.noBake = true; p.matrixAutoUpdate = false; // sits exactly on its host
    o.add(p); o.castShadow = false;
    lodStats.meshes++; lodStats.shadowIn += triCount(g) * (o.isInstancedMesh ? o.count : 1); lodStats.shadowOut += triCount(c.shadow) * (o.isInstancedMesh ? o.count : 1);
  }
  lodStats.ms += performance.now() - t0;
}

// every instance more than 30 m outside the arena: it is only ever seen from far away
const _m = new THREE.Matrix4(), _p = new THREE.Vector3();
function allOutside(im, B) {
  im.updateWorldMatrix(true, false);
  for (let i = 0; i < im.count; i++) {
    im.getMatrixAt(i, _m); _p.setFromMatrixPosition(_m).applyMatrix4(im.matrixWorld);
    const dx = Math.max(0, Math.abs(_p.x) - B.x), dz = Math.max(0, Math.abs(_p.z) - B.z);
    if (Math.hypot(dx, dz) < 30) return false;
  }
  return true;
}

// pick near or far copies by distance to the nearest camera (split screen: any camera close enough gets the near one)
const _w = new THREE.Vector3();
export function tickLod(root, cams) {
  const list = root.userData.lodList; if (!list?.length || !cams.length) return;
  for (const e of list) {
    const o = e.o; if (!o.parent) continue;
    _w.setFromMatrixPosition(o.matrixWorld); let d = Infinity;
    for (const c of cams) d = Math.min(d, c.position.distanceTo(_w));
    const far = o.geometry === e.far, want = d - e.r > (far ? FAR : FAR + 3) ? e.far : e.near; // a little hysteresis: no flicker on the line
    if (o.geometry !== want) { o.geometry = want; lodStats.swaps++; }
  }
}
