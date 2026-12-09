// Draw-call diet. A level is built from thousands of little meshes (bolts, planks, window frames).
// Each one costs a draw call, twice when it casts a shadow, three times with an ink outline.
// These helpers weld meshes that share a look into one mesh, without changing what you see.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();
const hex = c => (c ? c.getHexString() : '-');

// Two materials that would draw identically get the same key, so meshes using either can be merged.
function matKey(m) {
  return [m.type, hex(m.color), hex(m.emissive), m.map?.uuid, m.emissiveMap?.uuid, m.gradientMap?.uuid, m.vertexColors, m.side,
    m.alphaTest, m.transparent, m.opacity, m.metalness, m.roughness, m.depthWrite, m.toneMapped, m.fog,
    m.defines?.OUTLINE, m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey() : ''].join('|');
}
const geoKey = g => Object.keys(g.attributes).sort().join(',') + (g.index ? '#i' : '#n') + (g.morphAttributes && Object.keys(g.morphAttributes).length ? 'morph' : '');

function mergeable(o) {
  return o.isMesh && !o.isInstancedMesh && !o.geometry.isInstancedBufferGeometry && !o.isSkinnedMesh && !Array.isArray(o.material) && o.visible && !o.userData.noBake
    && !o.geometry.userData.orig && !o.material.userData?.noBake;
}

// Merge every mergeable mesh under `root` into one mesh per look. Meshes in `keep` (and everything under them)
// stay as they are; so do dentable meshes and anything flagged userData.noBake.
// `byIdentity` merges only meshes sharing the very same material object (safe when code later recolours it).
export function bake(root, { keep = [], byIdentity = false, shadows = true } = {}) {
  const skip = new Set(keep), buckets = new Map();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const visit = o => {
    if (skip.has(o)) return;
    for (const c of [...o.children]) visit(c);
    if (o === root || !mergeable(o)) return;
    const outline = o.userData.outline;
    // an outline is a child of the mesh it outlines; it merges only when its owner does
    if (outline && o.parent && !o.parent.userData._baked) return;
    if (o.children.some(c => !c.userData.outline || !mergeable(c))) return; // something hangs off it: leave it alone
    const k = (byIdentity ? o.material.uuid : matKey(o.material)) + '/' + geoKey(o.geometry) + '/' + (o.castShadow && shadows) + o.receiveShadow + o.renderOrder;
    let b = buckets.get(k); if (!b) buckets.set(k, (b = { mat: o.material, cast: o.castShadow && shadows, recv: o.receiveShadow, order: o.renderOrder, list: [] }));
    b.list.push(o); o.userData._baked = true;
    // claim its outline children right away (they were visited first and skipped)
    for (const c of o.children) if (c.userData.outline && mergeable(c)) {
      const ck = matKey(c.material) + '/' + geoKey(c.geometry) + '/ol';
      let cb = buckets.get(ck); if (!cb) buckets.set(ck, (cb = { mat: c.material, cast: false, recv: false, order: c.renderOrder, list: [], outline: true }));
      cb.list.push(c);
    }
  };
  visit(root);
  let removed = 0, made = 0;
  for (const b of buckets.values()) {
    if (b.list.length < 2 && !b.outline) continue; // a single mesh gains nothing (outlines always merge: their owner may have)
    const geos = [];
    for (const o of b.list) {
      _m.multiplyMatrices(inv, o.matrixWorld);
      const g = o.geometry.clone(); g.applyMatrix4(_m);
      const on = g.attributes.outlineNormal;
      if (on) { _n.getNormalMatrix(_m); for (let i = 0; i < on.count; i++) { _v.fromBufferAttribute(on, i).applyMatrix3(_n).normalize(); on.setXYZ(i, _v.x, _v.y, _v.z); } }
      g.morphAttributes = {}; g.clearGroups(); geos.push(g);
    }
    const merged = mergeGeometries(geos, false); for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.order;
    if (b.outline) { mesh.userData.outline = true; mesh.raycast = () => {}; }
    mesh.userData.baked = b.list.length; b.done = true; root.add(mesh); made++;
  }
  for (const b of buckets.values()) {
    for (const o of b.list) {
      delete o.userData._baked;
      if (!b.done) continue;
      if (!b.outline) for (const c of [...o.children]) if (c.userData.outline) o.remove(c); // its outline went to the merged outline
      if (o.parent) { o.parent.remove(o); removed++; }
    }
  }
  prune(root);
  return { removed, made };
}
// Groups left empty after baking are just bookkeeping for the renderer: drop them.
function prune(o) { for (const c of [...o.children]) { prune(c); if (c.type === 'Group' && !c.children.length && !c.userData.keep) o.remove(c); } }
