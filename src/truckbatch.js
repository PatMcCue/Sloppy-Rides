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
//
// A look that only one or two pieces share (a painted livery panel, a licence plate) gets no batch: those pieces draw
// themselves. A batch of one costs more than the piece it replaces (its own vertex and matrix textures to upload every
// frame, and it is drawn even with the truck behind the camera), and six trucks had over a hundred of them. A piece with
// several materials splits up: the common ones go to their batches and a stand-in mesh draws each one that's its alone.
import * as THREE from 'three';
import { touch, tree } from './bare.js';
import { seen, putMatrix, walk as walked } from './fastloop.js';
import { Sheets, readSheet, LAYER } from './sheets.js';

export const BATCH_LAYER = 29;
const MIN_SHARE = 3; // pieces that must share a look before it gets a batch
// The same class batches the level's own loose pieces (props: benches, lamps, carts, trees' parts...), as `props: true`. Those
// mostly stand still; the ones that never do (pickups turning, the carousel, a windmill) only send their own rows (putMatrix).
const STRIKES = 4, MAX_VERTS = 30000; // times a prop may leave before it's left alone; bigger pieces aren't worth copying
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
  if (m.userData?.paint) a.push('dentK');
  return a;
}
// what an instance can't vary: everything about the material except its colour
function lookKey(m, sheet) { // sheet: its pictures lie in there (sheets.js), and which ones they are is something an instance can carry
  return [m.type, sheet ? sheet.id : id(m.map), sheet ? '' : id(m.emissiveMap), id(m.gradientMap), id(m.envMap), id(m.normalMap), id(m.roughnessMap), id(m.metalnessMap), id(m.alphaMap), id(m.aoMap), sheet ? '' : id(m.bumpMap), id(m.lightMap),
    hex(m.emissive), m.emissiveIntensity, m.vertexColors, m.side, m.alphaTest, m.opacity, m.metalness, m.roughness, m.envMapIntensity, m.flatShading, m.fog, m.toneMapped,
    m.depthWrite, m.depthTest, m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits, m.wireframe, !!m.userData?.wear, m.userData?.paint || 0, m.userData?.leafy, m.normalScale?.x, m.bumpScale].join('|');
}
// a material we can rebuild for a batch: stock three, or worn by surface.js (we wear the copy the same way)
const rebuildable = m => m.onBeforeCompile === PROTO_OBC || (m.userData?.wear && !m.userData?.grain);
// changes that send a piece back to drawing itself (cheap numbers, compared every frame)
function state(m, seats) { // seats: mud is looked up per truck (mud.js), so getting muddy changes nothing here
  const e = m.emissive, mud = seats && m.userData?.mudU?.seat ? null : m.userData?.mudU?.value;
  return (e ? e.r * 3.1 + e.g * 5.3 + e.b * 7.7 + m.emissiveIntensity * 11 : 0) + (m.transparent ? 100 : 0) + m.opacity * 1000 + (m.visible ? 0 : 1e4)
    + (m.map ? (m.map.id + m.map.source.version * 1e3) * 1e5 : 0) + (m.emissiveMap ? m.emissiveMap.id * 1e7 : 0) + (mud && mud.x > .001 ? 1e9 : 0);
}

// attribute versions: a dent or scorch mark bumps them
const vers = g => (g.attributes.position?.version || 0) + (g.attributes.color?.version || 0) * 1e6 + (g.attributes.normal?.version || 0) * 1e3;
// pack: for a copy inside a batch, only the corners this part uses. One side of a painted box used to bring the whole box's along.
function strip(g, list, grp, pack = false) {
  for (const a of list) if (!g.attributes[a] || g.attributes[a].isInterleavedBufferAttribute) return null;
  if (g.morphAttributes?.position?.length) return null;
  const d = new THREE.BufferGeometry();
  for (const a of list) d.setAttribute(a, g.attributes[a]);
  const P = g.attributes.position, dr = grp || g.drawRange, n = g.index ? g.index.count : P.count, s = Math.max(0, dr.start), e = Math.min(n, dr.start + dr.count);
  if (g.index) d.setIndex(s === 0 && e === n ? g.index : new THREE.BufferAttribute(g.index.array.slice(s, e), 1));
  else { const ix = new Uint32Array(e - s); for (let i = 0; i < ix.length; i++) ix[i] = s + i; d.setIndex(new THREE.BufferAttribute(ix, 1)); }
  if (pack && grp) {
    const ix = d.index.array, at = new Int32Array(P.count).fill(-1), from = [], to = new Uint32Array(ix.length); for (let i = 0; i < ix.length; i++) { const v = ix[i]; if (at[v] < 0) { at[v] = from.length; from.push(v); } to[i] = at[v]; }
    if (from.length < P.count * .95) {
      d.setIndex(new THREE.BufferAttribute(to, 1)); d.userData.from = from;
      for (const a of list) { const A = g.attributes[a]; d.setAttribute(a, new THREE.BufferAttribute(new A.array.constructor(from.length * A.itemSize), A.itemSize, A.normalized)); }
      fresh(d, g);
    }
  }
  return d;
}
// a packed part's own corners, as its shape has them now (after a dent)
function fresh(d, g) {
  const from = d.userData.from; if (from) for (const k in d.attributes) { const s = g.attributes[k].array, t = d.attributes[k].array, n = d.attributes[k].itemSize; for (let i = 0, w = 0; i < from.length; i++) for (let j = 0, v = from[i] * n; j < n; j++) t[w++] = s[v + j]; }
  return d;
}

// Which pieces of a batch are in view, worked out as each camera draws it. Same test as three's own, but the list goes up to
// the graphics card only when it's different from the last one (three sends it every frame, for every batch).
const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), _s = new THREE.Sphere();
function pick(renderer, scene, camera, geometry) {
  _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld); _fr.setFromProjectionMatrix(_pv, camera.coordinateSystem, camera.reversedDepth);
  const info = this._instanceInfo, geos = this._geometryInfo, starts = this._multiDrawStarts, counts = this._multiDrawCounts, tex = this._indirectTexture, ids = tex.image.data, sph = this._balls, bytes = geometry.index.array.BYTES_PER_ELEMENT;
  let n = 0, changed = this._sent !== tex;
  for (let i = 0; i < info.length; i++) {
    const I = info[i]; if (!I.visible || !I.active) continue;
    const k = i * 4; _s.center.set(sph[k], sph[k + 1], sph[k + 2]); _s.radius = sph[k + 3]; if (!_fr.intersectsSphere(_s)) continue;
    const G = geos[I.geometryIndex]; starts[n] = G.start * bytes; counts[n] = G.count; if (ids[n] !== i) { ids[n] = i; changed = true; } n++;
  }
  if (changed) { tex.needsUpdate = true; this._sent = tex; }
  this._multiDrawCount = n; this._visibilityChanged = false;
}

// the box and ball round one of a batch's shapes, as BatchedMesh works them out (after every dent), straight from the numbers
function round(geo, G) {
  const A = geo.attributes.position.array, I = geo.index.array, s = G.start, e = s + G.count; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, r = 0;
  for (let i = s; i < e; i++) { const k = I[i] * 3, x = A[k], y = A[k + 1], z = A[k + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const cx = (x0 + x1) * .5, cy = (y0 + y1) * .5, cz = (z0 + z1) * .5; for (let i = s; i < e; i++) { const k = I[i] * 3, x = cx - A[k], y = cy - A[k + 1], z = cz - A[k + 2]; r = Math.max(r, x * x + y * y + z * z); }
  G.boundingBox = new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.sqrt(r));
}
// where a piece is, as a ball in the world: kept beside the batch so that `pick` needn't work it out again every frame
function ball(e, o) {
  const M = e.B.mesh, k = e.iid * 4, b = M._balls, G = M._geometryInfo[e.gid]; if (G.boundingSphere === null) round(M.geometry, G); _s.copy(G.boundingSphere); _s.applyMatrix4(o.matrixWorld);
  b[k] = _s.center.x; b[k + 1] = _s.center.y; b[k + 2] = _s.center.z; b[k + 3] = o.frustumCulled ? _s.radius : Infinity;
}
// what kind of numbers an attribute holds: every piece in a batch has to match
const kind = (g, list) => list.map(a => { const A = g.attributes[a]; return A ? A.array?.constructor.name + A.itemSize + (A.normalized ? 'n' : '') : '-'; }).join(',');
const _white = new THREE.Color('#fff'), NO_HOOK = THREE.Object3D.prototype.onBeforeRender;

export class TruckBatch {
  constructor(scene, { wear, props = false, goo = null, mud = null, renderer = null } = {}) {
    this.sheets = renderer && new Sheets(renderer);
    this.scene = scene; this.turn = 0; this.wear = wear; this.goo = goo; this.mud = mud; this.props = props; this.watch = new Map(); this.strikes = new WeakMap(); this.dents = new WeakMap(); this.batches = new Map(); this.hosts = new Map(); this.geoCache = new WeakMap(); this.roots = new Set(); this.waitFor = [];
    this.bodies = new Map(); // a truck's body -> the truck: `goo(truck)` gives the tile its stuck-on food is on (goo.js), carried in the alpha of each piece's colour
    this.solo = new Map(); this.looks = new Map(); this.soloT = 0; // pieces drawing themselves for want of company: piece -> its material, look -> its pieces
  }
  // a look's batch: its own material (white, so the instance colour is the colour) or, for a material many pieces share
  // already (ink outlines), that very material
  keyFor(m, list, recv, sheet) { return (m.defines?.OUTLINE ? 'id:' + m.uuid : lookKey(m, sheet)) + '#' + list.join(',') + '#' + recv; }
  batchFor(m, list, recv, shared, key, sheet) {
    let B = this.batches.get(key); if (B) return B;
    let mat = m;
    if (!shared) {
      mat = m.clone(); mat.userData = m.userData?.paint ? { paint: m.userData.paint } : m.userData?.leafy ? { leafy: m.userData.leafy } : {}; mat.color?.set('#ffffff'); mat.onBeforeCompile = PROTO_OBC; mat.customProgramCacheKey = THREE.Material.prototype.customProgramCacheKey;
      if (this.mud && m.userData?.wear) mat.userData.mudT = this.mud;
      if (m.userData?.wear) this.wear?.(mat);
      if (sheet) readSheet(mat, sheet);
      mat.userData.batch = true;
    } else { // the outline ink, as a copy: one material on both batched and plain meshes made three look its shader up again at every hop between them
      mat = m.clone(); mat.defines = { ...m.defines }; mat.onBeforeCompile = m.onBeforeCompile; mat.customProgramCacheKey = m.customProgramCacheKey;
    }
    const mesh = new THREE.BatchedMesh(64, 2048, 6144, mat); // grows as pieces join; adoptLevel trims it to fit
    mesh.castShadow = false; mesh.receiveShadow = recv; mesh.frustumCulled = false; mesh.sortObjects = false; mesh.perObjectFrustumCulled = true;
    mesh.userData.noBake = true; mesh.userData.noCull = true; mesh.userData.noWear = true; mesh.userData.truckBatch = true; mesh.raycast = () => {}; mesh.onBeforeRender = pick; mesh._balls = [];
    B = { key, mesh, mat, tint: !shared, geos: new Map(), uses: new Map(), verts: 0, idx: 0, holes: 0, n: 0 };
    this.batches.set(key, B); this.scene.add(mesh);
    return B;
  }
  geoFor(B, g, list, grp) {
    const ck = list.join(',') + (grp ? '@' + grp.start + '+' + grp.count : '');
    let d = this.geoCache.get(g)?.[ck];
    if (d === undefined) { d = strip(g, list, grp, true); const c = this.geoCache.get(g) || {}; c[ck] = d; this.geoCache.set(g, c); }
    if (!d) return -1;
    let gid = B.geos.get(d); if (gid !== undefined) return gid;
    const nv = d.attributes.position.count, ni = d.index.count, M = B.mesh;
    let mv = M._maxVertexCount ?? M.maxVertexCount, mi = M._maxIndexCount ?? M.maxIndexCount;
    if ((B.verts + nv > mv || B.idx + ni > mi) && B.holes) { M.optimize(); B.verts = M._nextVertexStart; B.idx = M._nextIndexStart; B.holes = 0; }
    if (this.settled && (B.verts + nv > mv || B.idx + ni > mi)) return -1;
    if (B.verts + nv > mv || B.idx + ni > mi) M.setGeometrySize(Math.max(mv * 2, B.verts + nv), Math.max(mi * 2, B.idx + ni));
    try { gid = M.addGeometry(d); } catch (e) { return -1; }
    B.geos.set(d, gid); B.verts += nv; B.idx += ni; this.lastGeo = d; return gid;
  }
  /** Before anything joins: put the pictures these things wear side by side (sheets.js). */
  layOut(roots, skip = null) {
    if (!this.sheets) return; const mats = new Set();
    const walk = o => {
      if (skip && (skip.has(o) || o.userData.backdrop) || o.userData.truckBatch) return;
      if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && !o.userData.lodProxy && !o.userData.noBatch && !o.userData.outline && !(this.props && (o.castShadow || o.renderOrder || o.onBeforeRender !== NO_HOOK || !(o.geometry.attributes.position?.count <= MAX_VERTS))))
        for (const m of [].concat(o.material)) if (m && !m.transparent && !m.wireframe && m.visible && m.blending === THREE.NormalBlending && rebuildable(m) && !(this.props && (m.stencilWrite || !m.colorWrite || m.isMeshPhysicalMaterial || m.alphaTest > 0))) mats.add(m);
      for (const c of o.children) walk(c);
    };
    for (const r of roots) walk(r);
    try { this.sheets.plan(mats); } catch (e) { console.warn('sheets', e); this.sheets.dispose(); this.sheets = null; }
  }
  /** Batch a truck: its body tree and its wheels. */
  adopt(truck) {
    if (this.goo) this.bodies.set(truck.m.root, truck);
    const roots = [truck.m.root, ...truck.m.wheels.map(w => w.group)];
    for (const r of roots) { this.roots.add(r); r.traverse(o => this.join(o)); }
  }
  /** Batch everything in the level that qualifies, except what's under `skip`. far: the lighter copies lod.js will swap in, added now so the batch needn't grow mid-fight. */
  adoptLevel(skip, far = []) {
    const S = this.scene, walk = o => { if (skip.has(o) || o.userData.backdrop || o.userData.truckBatch) return; if (o !== S) this.join(o); for (const c of [...o.children]) walk(c); };
    this.layOut([S], skip); walk(S); this.tick(0);
    for (const e of far) { const h = this.hosts.get(e.o); if (h && !h.dent) this.swap(h, e.far, true); }
    // cut to size, with some room for pieces that come back under another look. From here on nothing grows and no batch is
    // born: that meant sending megabytes in the middle of a fight, a hitch on phones. What doesn't fit draws itself.
    for (const B of this.batches.values()) B.mesh.setGeometrySize(Math.ceil(B.verts * 1.1) + 256, Math.ceil(B.idx * 1.1) + 768);
    this.settled = true;
  }
  join(o) {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || this.hosts.has(o) || o.userData.lodProxy || o.userData.noBatch || o.layers.mask !== 1) return false;
    if (this.props && (o.castShadow || o.renderOrder || o.onBeforeRender !== NO_HOOK || o.geometry.isInstancedBufferGeometry || !(o.geometry.attributes.position?.count <= MAX_VERTS) || (this.strikes.get(o) || 0) >= STRIKES)) return true; // (true: nothing to wait for)
    const g = o.geometry, multi = Array.isArray(o.material), mats = multi ? o.material : [o.material];
    const parts = multi ? g.groups.filter(x => mats[x.materialIndex]).map(x => ({ m: mats[x.materialIndex], grp: x })) : [{ m: o.material, grp: null }];
    if (!parts.length || (multi && !g.index)) return false;
    for (const { m } of parts) {
      if (m.transparent || m.wireframe || m.blending !== THREE.NormalBlending || !m.visible || m.userData?.mudU?.value?.x > .001 && !(this.mud && m.userData.mudU.seat && m.userData.wear)) return false; // see-through or muddy: stays itself (wireframes too: three draws lines from another index list, a batch's offsets don't fit it)
      if (!m.defines?.OUTLINE && !rebuildable(m)) return false;
      if (this.props && (m.stencilWrite || !m.colorWrite || m.isMeshPhysicalMaterial || m.alphaTest > 0)) return true;
    }
    if (o.matrixWorld.determinant() < 0) return true; // mirrored: a batch can't turn single pieces inside out
    for (const p of parts) { p.list = needs(p.m); p.on = p.m.defines?.OUTLINE ? null : this.sheets?.find(p.m); p.key = this.keyFor(p.m, p.list, o.receiveShadow, p.on?.sheet) + '#' + kind(g, p.list); }
    if (!this.company(o, parts)) return true; // settled: it draws itself
    if (!g.boundingSphere) g.computeBoundingSphere();
    const dent = !!g.userData.orig, ents = [];
    for (const { m, grp, list, key, own, on } of parts) {
      if (own) { const d = strip(g, list, grp); if (!d) { for (const e of ents) this.drop(e); return false; } ents.push({ lone: this.standIn(o, g, d, m), shapes: new Map([[g, d]]), w: this.watched(m), list, kind: kind(g, list) }); continue; }
      const shared = !!m.defines?.OUTLINE, B = this.batchFor(m, list, o.receiveShadow, shared, key, on?.sheet);
      this.lastGeo = null; const gid = dent ? this.dentGeo(B, g, list, grp) : this.geoFor(B, g, list, grp);
      if (gid < 0) { for (const e of ents) this.drop(e); return !!this.settled; } // (settled and full: it stays itself)
      const M = B.mesh; if (M.instanceCount + 1 > M.maxInstanceCount) M.setInstanceCount(M.maxInstanceCount * 2);
      const iid = M.addInstance(gid); B.uses.set(gid, (B.uses.get(gid) || 0) + 1);
      ents.push({ B, iid, gid, layer: on ? on.layer : 0, w: this.watched(m), cv: -1, list, kind: kind(g, list), d: dent ? this.lastGeo : null }); B.n++; M.visible = true;
    }
    const h = { o, ents, g, mat: o.material, ver: vers(g), dent, goo: this.gooOf(o), wv: -1, top: null, moves0: -1, vis: null, mask: o.layers.mask };
    o.layers.mask = 1 << BATCH_LAYER; this.hosts.set(o, h); o.updateWorldMatrix(true, false); this.place(h); return true;
  }
  // Point a piece at another shape of itself (its lighter far copy, or back): every part, each at its own stretch of the new
  // shape's index list. False = it can't be done and nothing was changed. ready: only load the shapes, don't show them yet
  swap(h, g, ready = false) {
    const mats = Array.isArray(h.mat) ? h.mat : null, grps = mats ? g.groups.filter(x => mats[x.materialIndex]) : null, E = h.ents;
    if (grps ? grps.length !== E.length || !g.index || grps.some((x, i) => mats[x.materialIndex] !== E[i].w.m) : E.length !== 1) return false;
    for (const e of E) if (kind(g, e.list) !== e.kind) return false;
    const to = E.map((e, i) => {
      if (!e.lone) return this.geoFor(e.B, g, e.list, grps && grps[i]);
      let d = e.shapes.get(g); if (!d && (d = strip(g, e.list, grps && grps[i]))) { if (!g.boundingSphere) g.computeBoundingSphere(); d.boundingSphere = g.boundingSphere; e.shapes.set(g, d); } return d || -1;
    });
    if (to.includes(-1)) return false; if (ready) return true;
    E.forEach((e, i) => {
      if (e.lone) { e.lone.geometry = to[i]; return; }
      const gid = to[i], U = e.B.uses; e.B.mesh.setGeometryIdAt(e.iid, gid); U.set(gid, (U.get(gid) || 0) + 1); U.set(e.gid, U.get(e.gid) - 1); e.gid = gid; ball(e, h.o);
    });
    return true;
  }
  // a material in use here: its look and colour are read once a frame, however many pieces wear it
  watched(m) {
    let w = this.watch.get(m); if (!w) this.watch.set(m, (w = { m, st: state(m, this.mud), bad: false, seat: m.userData?.mudU?.seat || 0, col: new THREE.Color().copy(m.color || _white), cv: 0, n: 0 })); w.n++; return w;
  }
  gooOf(o) { if (!this.goo) return 0; let p = o; while (p.parent && p.parent !== this.scene) p = p.parent; const t = this.bodies.get(p); return t ? this.goo(t) : 0; }
  tint(h, e) { e.cv = e.w.cv; const M = e.B.mesh, mudT = e.B.mat.userData.mudT; M.setColorAt(e.iid, e.w.col); const D = M._colorsTexture.image.data, k = e.iid * 4; if (mudT) for (let i = 0; i < 3; i++) if (D[k + i] < 1e-5) D[k + i] = 1e-5; /* the mud shader divides by it */ D[k + 3] = 1 + (e.B.mat.userData.gooU ? h.goo : 0) + (mudT ? 16 * e.w.seat : 0) + LAYER * e.layer; }
  // put a piece's instances where it is, in its colour
  place(h) {
    const o = h.o; h.wv = o._wv;
    for (const e of h.ents) {
      if (e.lone) { e.lone.matrixWorld.copy(o.matrixWorld); continue; }
      putMatrix(e.B.mesh, e.iid, o.matrixWorld); ball(e, o); if (e.B.tint && e.cv !== e.w.cv) this.tint(h, e);
    }
  }
  // Is any of this piece's looks common enough for a batch? Looks that aren't get noted down (`own`: that part draws
  // alone), and the piece that makes up the number brings the others in.
  company(o, parts) {
    let any = false; const ripe = [];
    for (const p of parts) {
      if (this.batches.has(p.key)) { any = true; continue; }
      if (this.settled) { p.own = true; continue; }
      let l = this.looks.get(p.key); if (!l) this.looks.set(p.key, (l = new Set())); l.add(o);
      const n = p.on ? l.size + parts.filter(q => q.key === p.key).length - 1 : l.size; // two sides of one box can keep each other company on a sheet
      if (n >= (p.on ? 2 : MIN_SHARE)) { if (!ripe.includes(l)) ripe.push(l); any = true; } else p.own = true;
    }
    if (!any) { this.solo.set(o, o.material); return false; }
    this.solo.delete(o);
    for (const l of ripe) for (const p of l) if (p !== o) this.waitFor.push({ o: p, t: 2 }); // they join on the next tick
    for (const l of ripe) l.clear();
    return true;
  }
  standIn(o, g, d, m) {
    d.boundingSphere = g.boundingSphere; const s = new THREE.Mesh(d, m); s.matrixAutoUpdate = s.matrixWorldAutoUpdate = false; s.receiveShadow = o.receiveShadow; s.renderOrder = o.renderOrder; s.raycast = () => {};
    s.userData.noBake = s.userData.noCull = s.userData.noWear = s.userData.truckBatch = true; s.matrixWorld.copy(o.matrixWorld); this.scene.add(s); return s;
  }
  forget(o) { this.solo.delete(o); for (const [k, l] of this.looks) if (l.delete(o) && !l.size) this.looks.delete(k); }
  // every second: pieces that were towed away are let go, and one that was repainted (charred, scrapped) is looked at again
  checkSolo() {
    for (const [k, l] of this.looks) { for (const o of l) { let top = o; while (top.parent) top = top.parent; if (top !== this.scene) l.delete(o); } if (!l.size) this.looks.delete(k); }
    for (const [o, m] of this.solo) {
      let top = o; while (top.parent) top = top.parent;
      if (top !== this.scene) this.forget(o); else if (o.material !== m) { this.forget(o); this.waitFor.push({ o, t: 2 }); }
    }
  }
  // a dentable panel gets its own slot (never shared), so its new shape can be written over the old one
  dentGeo(B, g, list, grp) {
    const ck = B.key + (grp ? '@' + grp.start + '+' + grp.count : ''), had = this.props && this.dents.get(g)?.[ck];
    if (had) { B.mesh.setGeometryAt(had.gid, fresh(had.d, g)); this.lastGeo = had.d; return had.gid; } // back after a while on its own: the same slot, in its new shape
    const d = strip(g, list, grp, true); if (!d) return -1;
    const nv = d.attributes.position.count, ni = d.index.count, M = B.mesh;
    let mv = M._maxVertexCount ?? M.maxVertexCount, mi = M._maxIndexCount ?? M.maxIndexCount;
    if (this.settled && (B.verts + nv > mv || B.idx + ni > mi)) return -1;
    if (B.verts + nv > mv || B.idx + ni > mi) M.setGeometrySize(Math.max(mv * 2, B.verts + nv), Math.max(mi * 2, B.idx + ni));
    let gid; try { gid = M.addGeometry(d); } catch (e) { return -1; }
    if (this.props) { const c = this.dents.get(g) || {}; c[ck] = { d, gid }; this.dents.set(g, c); }
    B.geos.set(d, gid); B.verts += nv; B.idx += ni; this.lastGeo = d; return gid;
  }
  drop(e) {
    if (e.w && --e.w.n <= 0) this.watch.delete(e.w.m);
    if (e.lone) { this.scene.remove(e.lone); for (const d of e.shapes.values()) d.dispose(); return; }
    const B = e.B; B.mesh.deleteInstance(e.iid); B.mesh.visible = --B.n > 0;
    const n = B.uses.get(e.gid) - 1;
    if (n > 0 || this.props) B.uses.set(e.gid, n); // a level's shapes stay put: most pieces that leave come back
    else { B.uses.delete(e.gid); for (const [d, gid] of B.geos) if (gid === e.gid) { B.geos.delete(d); break; } B.mesh.deleteGeometry(e.gid); B.holes++; }
    if (!B.uses.size && !this.disposing) { // last piece of that look gone (a towed wreck's livery): the batch goes too
      this.batches.delete(B.key); this.scene.remove(B.mesh); B.mesh.dispose(); B.mat.dispose();
    }
  }
  leave(h, why, wait = 0) {
    for (const e of h.ents) this.drop(e);
    this.hosts.delete(h.o); if (h.o.layers.mask === 1 << BATCH_LAYER) { h.o.layers.mask = h.mask; touch(h.o); }
    if (why === 'look' || why === 'geo') { batchStats.left++; this.strikes.set(h.o, (this.strikes.get(h.o) || 0) + 1); this.waitFor.push({ o: h.o, t: -wait }); } // may come back once it looks batchable again
  }
  /** Everything this batch puts on screen (paint.js leaves the trucks out of the reflection shot). */
  *drawn() { for (const B of this.batches.values()) yield B.mesh; for (const h of this.hosts.values()) for (const e of h.ents) if (e.lone) yield e.lone; }
  /** Once a frame, after the trucks have moved and before drawing. */
  tick(dt = 0) {
    const S = this.scene, ON = 1 << BATCH_LAYER;
    for (const r of this.roots) if (!r.parent) { this.roots.delete(r); this.bodies.delete(r); }
    let sick = false, tinted = false; let turn = this.turn = (this.turn + 1) & 3, i = 0; // looks and shapes are checked in turns, a quarter a frame; things that dent, every frame
    for (const w of this.watch.values()) { if ((i++ & 3) === turn) { w.bad = state(w.m, this.mud) !== w.st; if (this.mud) { const s = w.m.userData.mudU?.seat || 0; if (s !== w.seat) { w.seat = s; w.cv++; tinted = true; } } } if (w.bad) sick = true; const c = w.m.color; if (c && !c.equals(w.col)) { w.col.copy(c); w.cv++; tinted = true; } }
    for (const h of this.hosts.values()) {
      i++; const o = h.o; if (h.moves0 !== tree.moves) { h.moves0 = tree.moves; h.top = null; } if (h.top !== null && h.top._skip === walked.frame && !tinted) continue; // far off and still: looked at every fourth frame, like its matrices (fastloop.js)
      const up = seen(o.parent, S); if (up < 0) { this.leave(h, 'gone'); continue; }
      const vis = up > 0 && o.visible && !o.userData.far; if (h.top === null) { let p = o; while (p !== null && p.parent !== S) p = p.parent; if (p === null) { this.leave(h, 'gone'); continue; } h.top = p; } // (taken out since `seen` looked, earlier this frame)
      if (vis === h.vis && h.top._moved !== walked.frame && !sick && !tinted && !h.dent && (i & 3) !== turn) continue; // sat still, looks the same
      const g = o.geometry;
      if (o.layers.mask !== ON || o.material !== h.mat) { this.leave(h, 'look'); continue; } // moved between layers by someone else (the cab view hiding what's by your head) or repainted: it draws itself
      if (sick) { let bad = false; for (const e of h.ents) if (e.w.bad) bad = true; if (bad) { this.leave(h, 'look'); continue; } }
      const v = h.dent || g !== h.g || (i & 3) === turn ? vers(g) : h.ver;
      if (g !== h.g) { // the far/near copy swap (lod.js): point the instance at the other shape
        if (h.dent || !this.swap(h, g)) { this.leave(h, 'geo'); continue; }
        h.g = g; h.ver = v;
      } else if (v !== h.ver) {
        if (!h.dent) { this.strikes.set(o, STRIKES); this.geoCache.delete(g); this.leave(h, 'geo'); continue; } // something animates its shape (a flag): not for a batch
        h.ver = v; for (const e of h.ents) if (!e.lone) { e.B.mesh.setGeometryAt(e.gid, fresh(e.d, g)); ball(e, o); } // dented or scorched: copy the new shape in
      }
      if (vis !== h.vis) { for (const e of h.ents) if (e.lone) e.lone.visible = vis; else e.B.mesh.setVisibleAt(e.iid, vis); h.vis = vis; }
      if (this.goo) { const t = this.bodies.get(h.top), n = t ? this.goo(t) : 0; if (n !== h.goo) { h.goo = n; for (const e of h.ents) if (e.B?.tint) this.tint(h, e); } }
      if (!vis) continue;
      if (o._wv !== h.wv) this.place(h);
      else for (const e of h.ents) if (e.cv !== e.w.cv && e.B?.tint) this.tint(h, e);
    }
    if ((this.soloT += dt) > 1) { this.soloT = 0; this.checkSolo(); }
    // pieces that left: try them again every second or so
    if (this.waitFor.length) {
      let w = 0;
      const again = this.waitFor; this.waitFor = [];
      for (const q of again) {
        let top = q.o; while (top.parent) top = top.parent; if (top !== S) continue;
        q.t += dt; if (this.hosts.has(q.o)) { const h = this.hosts.get(q.o); if (!h.ents.some(e => e.lone)) continue; this.leave(h); } // one of its parts has found company
        if (q.t > 1 && !this.join(q.o)) { q.t = 0; again[w++] = q; } else if (q.t <= 1) again[w++] = q;
      }
      again.length = w; this.waitFor = again.concat(this.waitFor);
    }
  }
  dispose() {
    this.disposing = true; for (const h of [...this.hosts.values()]) this.leave(h, 'dispose'); this.disposing = false;
    for (const B of this.batches.values()) { this.scene.remove(B.mesh); B.mesh.dispose(); B.mat.dispose(); }
    this.sheets?.dispose(); this.batches.clear(); this.hosts.clear(); this.roots.clear(); this.bodies.clear(); this.solo.clear(); this.looks.clear(); this.waitFor.length = 0; this.watch.clear();
  }
}
