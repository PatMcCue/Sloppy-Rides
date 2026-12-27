// A still picture of things that will never move again: every mesh under the given roots, copied into as few meshes as their looks
// allow. The menu's food truck court used to draw nine whole trucks piece by piece (3,600 draw calls with the shadows and ink
// outlines, several times what a match needs), so laptops fell behind on the title screen of all places and the quality ladder
// blurred it. Unlike bake.js this leaves the originals alone (the garage turns the same trucks), and pieces that differ only in
// colour share a mesh: the colour moves into the vertices.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), id = t => t?.uuid || '-';
const usesMap = m => !!(m.map || m.emissiveMap || m.alphaMap || m.bumpMap || m.normalMap || m.roughnessMap || m.metalnessMap);
const plain = c => c.r <= 1 && c.g <= 1 && c.b <= 1; // lamps are brighter than white: their colour stays on the material, vertex colours stop at 1
// `sheet` = a truck's own bodywork (vertex-coloured toon panels): paint.js reads soot from its vertex colours, so its paint stays on the material
const lookOf = (m, sheet) => [m.type, id(m.map), id(m.emissiveMap), id(m.alphaMap), id(m.gradientMap), id(m.bumpMap), m.side, m.alphaTest, m.transparent, m.opacity, m.metalness, m.roughness, m.depthWrite, m.blending, m.toneMapped, m.fog,
  m.flatShading, m.emissive?.getHexString(), m.emissiveIntensity, m.polygonOffsetFactor, m.userData.leafy, m.userData.noWear, sheet || !plain(m.color) ? `${m.color.r},${m.color.g},${m.color.b}` : '', sheet].join('|');

export function weld(roots) {
  const buckets = new Map(), out = new THREE.Group();
  const add = (o, m, start, count) => {
    const g = o.geometry, ink = !!m.defines?.OUTLINE, sheet = !!(m.isMeshToonMaterial && m.vertexColors && !m.transparent && g.userData.orig);
    const k = (ink ? 'ink' + m.uuid : lookOf(m, sheet)) + (ink ? '' : `|${o.castShadow}${o.receiveShadow}`) + '|' + o.renderOrder;
    let b = buckets.get(k); if (!b) buckets.set(k, (b = { m, ink, sheet, uv: !ink && usesMap(m), cast: !ink && o.castShadow, recv: !ink && o.receiveShadow, order: o.renderOrder, list: [], verts: 0, idx: 0 }));
    // only the corners this stretch of faces uses, each once
    const I = g.index, seen = new Map(), idx = new Uint32Array(count); for (let i = 0; i < count; i++) { const v = I ? I.getX(start + i) : start + i; let n = seen.get(v); if (n === undefined) { n = seen.size; seen.set(v, n); } idx[i] = n; }
    b.list.push({ g, m, mat: o.matrixWorld.clone(), from: [...seen.keys()], idx }); b.verts += seen.size; b.idx += count;
  };
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverseVisible(o => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.noWeld) return;
      const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count;
      if (Array.isArray(o.material)) { for (const p of g.groups) { const m = o.material[p.materialIndex]; if (m?.visible) add(o, m, p.start, Math.min(p.count, n - p.start)); } } else if (o.material.visible) add(o, o.material, 0, n);
    });
  }
  for (const b of buckets.values()) {
    const P = new Float32Array(b.verts * 3), N = new Int8Array(b.verts * 4), C = b.ink ? null : new Uint16Array(b.verts * 4), U = b.uv ? new Float32Array(b.verts * 2) : null, X = new (b.verts > 65535 ? Uint32Array : Uint16Array)(b.idx);
    let v = 0, x = 0;
    for (const { g, m, mat, from, idx } of b.list) {
      const A = g.attributes, nor = b.ink ? A.outlineNormal : A.normal, col = !b.ink && m.vertexColors && A.color, k = b.sheet || b.ink || !plain(m.color) ? null : m.color, flip = mat.determinant() < 0; _n.getNormalMatrix(mat);
      for (let i = 0; i < idx.length; i += 3) { X[x++] = v + idx[i]; X[x++] = v + idx[i + (flip ? 2 : 1)]; X[x++] = v + idx[i + (flip ? 1 : 2)]; }
      for (const j of from) {
        _v.fromBufferAttribute(A.position, j).applyMatrix4(mat).toArray(P, v * 3);
        if (nor) { _v.fromBufferAttribute(nor, j).applyMatrix3(_n).normalize(); N[v * 4] = _v.x * 127; N[v * 4 + 1] = _v.y * 127; N[v * 4 + 2] = _v.z * 127; }
        if (C) { C[v * 4] = 65535 * Math.min(1, (col ? col.getX(j) : 1) * (k ? k.r : 1)); C[v * 4 + 1] = 65535 * Math.min(1, (col ? col.getY(j) : 1) * (k ? k.g : 1)); C[v * 4 + 2] = 65535 * Math.min(1, (col ? col.getZ(j) : 1) * (k ? k.b : 1)); C[v * 4 + 3] = 65535; }
        if (U && A.uv) { U[v * 2] = A.uv.getX(j); U[v * 2 + 1] = A.uv.getY(j); }
        v++;
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute(b.ink ? 'outlineNormal' : 'normal', new THREE.BufferAttribute(N, 4, true)); geo.setIndex(new THREE.BufferAttribute(X, 1));
    if (C) geo.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); if (U) geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    let m = b.m; if (!b.ink) { m = b.m.clone(); m.userData = { leafy: b.m.userData.leafy, noWear: b.m.userData.noWear, sheet: b.sheet }; m.vertexColors = true; if (!b.sheet && plain(b.m.color)) m.color.set('#fff'); }
    const mesh = new THREE.Mesh(geo, m); mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.renderOrder = b.order; if (b.ink) { mesh.userData.outline = true; mesh._leaf = true; } mesh.raycast = () => {}; mesh.matrixAutoUpdate = false; out.add(mesh);
  }
  return out;
}
