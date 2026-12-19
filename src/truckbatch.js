// Rival trucks in a few draw calls. A truck is ~100 meshes (about 30 parts that can swing, hang loose or fly off,
// each its own little tree, plus wheels and ink outlines), so four trucks were 300-400 draw calls a frame: a third
// of everything the game drew, and the main cost on Windows laptops and phones.
//
// TruckBatch puts the pieces of every rival truck into a handful of BatchedMeshes, one per look (material type, map,
// shading options), with each piece's own colour as a per-instance colour. Every frame each instance follows its piece's
// world matrix and visibility, so doors swing, parts hang and fly off and wheels turn exactly as before. The original
// meshes stay where they are (rays, damage and code that holds them all keep working); they just move to a layer the
// cameras don't draw (BATCH_LAYER), and every raycaster is taught to see that layer.
//
// A piece leaves the batch (and draws itself again) when its look changes in a way an instance can't carry: its
// material is swapped or its glow changes (a cracked light), it turns transparent or gets mud. It tries to rejoin about
// a second later, under its new look. Dented panels stay in: their new shape is copied into the batch. A piece with
// several materials joins as one instance per material. A piece whose layers someone else changes (the cab view hides
// what's by the driver's head from that player's camera) leaves too, and comes back when its layers are plain again.
import * as THREE from 'three';

export const BATCH_LAYER = 29;
export const batchStats = { hosts: 0, batches: 0, left: 0 };

// rays must still hit the real pieces
for (const k of ['intersectObject', 'intersectObjects']) {
  const f = THREE.Raycaster.prototype[k];
  THREE.Raycaster.prototype[k] = function (...a) { this.layers.enable(BATCH_LAYER); return f.apply(this, a); };
}

const LIT = new Set(['MeshToonMaterial', 'MeshStandardMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshPhysicalMaterial']);
const hex = c => (c ? c.getHexString() : '-');
const id = t => t?.uuid || '-';
const PROTO_OBC = THREE.Material.prototype.onBeforeCompile;

// the attributes a material reads (BatchedMesh needs every geometry in a batch to carry the same set)
function needs(m) {
  const a = ['position'];
  if (LIT.has(m.type)) a.push('normal');
  if (m.map || m.emissiveMap || m.alphaMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.bumpMap) a.push('uv');
  if (m.vertexColors) a.push('color');
  if (m.defines?.OUTLINE) a.push('outlineNormal');
  return a;
}
// what an instance can't vary: everything about the material except its colour
function lookKey(m) {
  return [m.type, id(m.map), id(m.emissiveMap), id(m.gradientMap), id(m.envMap), id(m.normalMap), id(m.roughnessMap), id(m.metalnessMap), id(m.alphaMap), id(m.aoMap),
    hex(m.emissive), m.emissiveIntensity, m.vertexColors, m.side, m.alphaTest, m.opacity, m.metalness, m.roughness, m.envMapIntensity, m.flatShading, m.fog, m.toneMapped,
    m.depthWrite, m.depthTest, m.polygonOffset, m.polygonOffsetFactor, m.wireframe, !!m.userData?.wear, m.normalScale?.x, m.bumpScale].join('|');
}
// a material we can rebuild for a batch: stock three, or worn by surface.js (we wear the copy the same way)
const rebuildable = m => m.onBeforeCompile === PROTO_OBC || (m.userData?.wear && !m.userData?.grain);
// changes that send a piece back to drawing itself (cheap numbers, compared every frame)
function state(m) {
  const e = m.emissive, mud = m.userData?.mudU?.value;
  return (e ? e.r * 3.1 + e.g * 5.3 + e.b * 7.7 + m.emissiveIntensity * 11 : 0) + (m.transparent ? 100 : 0) + m.opacity * 1000 + (m.visible ? 0 : 1e4)
    + (m.map ? m.map.id * 1e5 : 0) + (m.emissiveMap ? m.emissiveMap.id * 1e7 : 0) + (mud && mud.x > .001 ? 1e9 : 0);
}

// attribute versions: a dent or scorch mark bumps them
const vers = g => (g.attributes.position?.version || 0) + (g.attributes.color?.version || 0) * 1e6 + (g.attributes.normal?.version || 0) * 1e3;
function strip(g, list, grp) {
  for (const a of list) if (!g.attributes[a] || g.attributes[a].isInterleavedBufferAttribute) return null;
  if (g.morphAttributes?.position?.length) return null;
  const d = new THREE.BufferGeometry();
  for (const a of list) d.setAttribute(a, g.attributes[a]);
  const P = g.attributes.position, dr = grp || g.drawRange, n = g.index ? g.index.count : P.count, s = Math.max(0, dr.start), e = Math.min(n, dr.start + dr.count);
  if (g.index) d.setIndex(s === 0 && e === n ? g.index : new THREE.BufferAttribute(g.index.array.slice(s, e), 1));
  else { const ix = new Uint32Array(e - s); for (let i = 0; i < ix.length; i++) ix[i] = s + i; d.setIndex(new THREE.BufferAttribute(ix, 1)); }
  return d;
}

export class TruckBatch {
  constructor(scene, { wear } = {}) {
    this.scene = scene; this.wear = wear; this.batches = new Map(); this.hosts = new Map(); this.geoCache = new WeakMap(); this.roots = new Set(); this.waitFor = [];
  }
  // a look's batch: its own material (white, so the instance colour is the colour) or, for a material many pieces share
  // already (ink outlines), that very material
  batchFor(m, list, recv, shared) {
    const key = (shared ? 'id:' + m.uuid : lookKey(m)) + '#' + list.join(',') + '#' + recv;
    let B = this.batches.get(key); if (B) return B;
    let mat = m;
    if (!shared) {
      mat = m.clone(); mat.userData = {}; mat.color?.set('#ffffff'); mat.onBeforeCompile = PROTO_OBC; mat.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey;
      if (m.userData?.wear) this.wear?.(mat);
      mat.userData.batch = true;
    }
    const mesh = new THREE.BatchedMesh(64, 16384, 32768, mat);
    mesh.castShadow = false; mesh.receiveShadow = recv; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.perObjectFrustumCulled = true;
    mesh.userData.noBake = true; mesh.userData.noCull = true; mesh.userData.noWear = true; mesh.userData.truckBatch = true; mesh.raycast = () => {};
    B = { key, mesh, mat, own: !shared, geos: new Map(), uses: new Map(), verts: 0, idx: 0, holes: 0 };
    this.batches.set(key, B); this.scene.add(mesh); batchStats.batches = this.batches.size;
    return B;
  }
  geoFor(B, g, list, grp) {
    const ck = list.join(',') + (grp ? '@' + grp.start + '+' + grp.count : '');
    let d = this.geoCache.get(g)?.[ck];
    if (d === undefined) { d = strip(g, list, grp); const c = this.geoCache.get(g) || {}; c[ck] = d; this.geoCache.set(g, c); }
    if (!d) return -1;
    let gid = B.geos.get(d); if (gid !== undefined) return gid;
    const nv = d.attributes.position.count, ni = d.index.count, M = B.mesh;
    let mv = M._maxVertexCount ?? M.maxVertexCount, mi = M._maxIndexCount ?? M.maxIndexCount;
    if ((B.verts + nv > mv || B.idx + ni > mi) && B.holes) { M.optimize(); B.verts = M._nextVertexStart; B.idx = M._nextIndexStart; B.holes = 0; }
    if (B.verts + nv > mv || B.idx + ni > mi) M.setGeometrySize(Math.max(mv * 2, B.verts + nv), Math.max(mi * 2, B.idx + ni));
    try { gid = M.addGeometry(d); } catch (e) { return -1; }
    B.geos.set(d, gid); B.verts += nv; B.idx += ni; this.lastGeo = d; return gid;
  }
  /** Batch a truck: its body tree and its wheels. */
  adopt(truck) {
    const roots = [truck.m.root, ...truck.m.wheels.map(w => w.group)];
    for (const r of roots) { this.roots.add(r); r.traverse(o => this.join(o)); }
    batchStats.hosts = this.hosts.size;
  }
  join(o) {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || this.hosts.has(o) || o.userData.lodProxy || o.userData.noBatch || o.layers.mask !== 1) return false;
    const g = o.geometry, multi = Array.isArray(o.material), mats = multi ? o.material : [o.material];
    const parts = multi ? g.groups.filter(x => mats[x.materialIndex]).map(x => ({ m: mats[x.materialIndex], grp: x })) : [{ m: o.material, grp: null }];
    if (!parts.length || (multi && !g.index)) return false;
    for (const { m } of parts) {
      if (m.transparent || m.blending !== THREE.NormalBlending || !m.visible || m.userData?.mudU?.value?.x > .001) return false; // see-through or muddy: stays itself
      if (!m.defines?.OUTLINE && !rebuildable(m)) return false;
    }
    const dent = !!g.userData.orig, ents = [];
    for (const { m, grp } of parts) {
      const shared = !!m.defines?.OUTLINE, list = needs(m), B = this.batchFor(m, list, o.receiveShadow, shared);
      this.lastGeo = null; const gid = dent ? this.dentGeo(B, g, list, grp) : this.geoFor(B, g, list, grp);
      if (gid < 0) { for (const e of ents) this.drop(e); return false; }
      const M = B.mesh; if (M.instanceCount + 1 > M.maxInstanceCount) M.setInstanceCount(M.maxInstanceCount * 2);
      const iid = M.addInstance(gid); B.uses.set(gid, (B.uses.get(gid) || 0) + 1);
      ents.push({ B, iid, gid, mat: m, st: state(m), col: new THREE.Color(NaN, NaN, NaN), grp, list, d: dent ? this.lastGeo : null });
    }
    const h = { o, ents, g, mat: o.material, ver: dent ? vers(g) : 0, dent, m: new Float32Array(16).fill(NaN), vis: null, mask: o.layers.mask };
    o.layers.mask = 1 << BATCH_LAYER; this.hosts.set(o, h); return true;
  }
  // a dentable panel gets its own slot (never shared), so its new shape can be written over the old one
  dentGeo(B, g, list, grp) {
    const d = strip(g, list, grp); if (!d) return -1;
    const nv = d.attributes.position.count, ni = d.index.count, M = B.mesh;
    let mv = M._maxVertexCount ?? M.maxVertexCount, mi = M._maxIndexCount ?? M.maxIndexCount;
    if (B.verts + nv > mv || B.idx + ni > mi) M.setGeometrySize(Math.max(mv * 2, B.verts + nv), Math.max(mi * 2, B.idx + ni));
    let gid; try { gid = M.addGeometry(d); } catch (e) { return -1; }
    B.geos.set(d, gid); B.verts += nv; B.idx += ni; this.lastGeo = d; return gid;
  }
  drop(e) {
    const B = e.B; B.mesh.deleteInstance(e.iid);
    const n = B.uses.get(e.gid) - 1;
    if (n > 0) B.uses.set(e.gid, n);
    else { B.uses.delete(e.gid); for (const [d, gid] of B.geos) if (gid === e.gid) { B.geos.delete(d); break; } B.mesh.deleteGeometry(e.gid); B.holes++; }
    if (!B.uses.size && !this.disposing) { // last piece of that look gone (a towed wreck's livery): the batch goes too
      this.batches.delete(B.key); this.scene.remove(B.mesh); B.mesh.dispose(); if (B.own) B.mat.dispose(); batchStats.batches = this.batches.size;
    }
  }
  leave(h, why) {
    for (const e of h.ents) this.drop(e);
    this.hosts.delete(h.o); if (h.o.layers.mask === 1 << BATCH_LAYER) h.o.layers.mask = h.mask;
    if (why === 'look' || why === 'geo') { batchStats.left++; this.waitFor.push({ o: h.o, t: 0 }); } // may come back once it looks batchable again
  }
  /** Once a frame, after the trucks have moved and before drawing. */
  tick(dt = 0) {
    const S = this.scene;
    for (const r of this.roots) { if (r.parent) r.updateMatrixWorld(); else this.roots.delete(r); }
    for (const h of this.hosts.values()) {
      const o = h.o; let p = o, vis = true; while (p && p !== S) { if (!p.visible) vis = false; p = p.parent; }
      if (p !== S) { this.leave(h, 'gone'); continue; }
      if (o.layers.mask !== 1 << BATCH_LAYER) { this.leave(h, 'look'); continue; } // someone else moved it between layers (the cab view hiding what's by your head): it draws itself
      if (o.material !== h.mat || h.ents.some(e => state(e.mat) !== e.st)) { this.leave(h, 'look'); continue; }
      if (o.geometry !== h.g) { // the far/near copy swap (lod.js): point the instance at the other shape
        const e = h.ents[0], gid = h.ents.length === 1 && !h.dent ? this.geoFor(e.B, o.geometry, e.list) : -1;
        if (gid < 0) { this.leave(h, 'geo'); continue; }
        e.B.mesh.setGeometryIdAt(e.iid, gid); e.B.uses.set(gid, (e.B.uses.get(gid) || 0) + 1); e.B.uses.set(e.gid, e.B.uses.get(e.gid) - 1); e.gid = gid; h.g = o.geometry;
      }
      if (h.dent) { const v = vers(o.geometry); if (v !== h.ver) { h.ver = v; for (const e of h.ents) e.B.mesh.setGeometryAt(e.gid, e.d); } } // dented or scorched: copy the new shape in
      if (vis !== h.vis) { for (const e of h.ents) e.B.mesh.setVisibleAt(e.iid, vis); h.vis = vis; }
      if (!vis) continue;
      for (const e of h.ents) if (e.B.own) { const c = e.mat.color; if (!c.equals(e.col)) { e.col.copy(c); e.B.mesh.setColorAt(e.iid, c); } }
      const w = o.matrixWorld.elements; let same = true;
      for (let i = 0; i < 16; i++) if (w[i] !== h.m[i]) { same = false; break; }
      if (!same) { h.m.set(w); for (const e of h.ents) e.B.mesh.setMatrixAt(e.iid, o.matrixWorld); }
    }
    // pieces that left: try them again every second or so
    if (this.waitFor.length) {
      let w = 0;
      for (const q of this.waitFor) {
        let top = q.o; while (top.parent) top = top.parent; if (top !== S) continue;
        q.t += dt; if (q.t > 1 && !this.join(q.o)) { q.t = 0; this.waitFor[w++] = q; } else if (q.t <= 1) this.waitFor[w++] = q;
      }
      this.waitFor.length = w;
    }
    batchStats.hosts = this.hosts.size;
  }
  dispose() {
    this.disposing = true; for (const h of [...this.hosts.values()]) this.leave(h, 'dispose'); this.disposing = false;
    for (const B of this.batches.values()) { this.scene.remove(B.mesh); B.mesh.dispose(); if (B.own) B.mat.dispose(); }
    this.batches.clear(); this.hosts.clear(); this.roots.clear(); this.waitFor.length = 0; batchStats.batches = 0;
  }
}
