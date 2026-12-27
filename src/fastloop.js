// The per-frame housekeeping of three.js and cannon-es, done with less work. Nothing here changes what is drawn or how
// anything drives: each patch gives the same answer as the library code it stands in for, just without redoing sums whose
// inputs haven't changed. (A match keeps 3,000-5,000 scene objects and up to 530 bodies, and nearly all of them sit still.)
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

// ---------- 1. world matrices ----------
// three rebuilds every object's matrix every frame, and its world matrix from its parent's. Here an object remembers the
// position, rotation and scale its matrix was built from, and which version of its parent's world matrix it was multiplied
// with; if neither changed it is left alone. Versions come from one counter, so moving to another parent is noticed too.
const P = THREE.Object3D.prototype;
P._mx = NaN; P._my = 0; P._mz = 0; P._ma = 0; P._mb = 0; P._mc = 0; P._md = 0; P._mi = 0; P._mj = 0; P._mk = 0; // what the matrix was built from
P._wv = 0; P._pv = -1; // this world matrix's version, and the parent version it was made with
let version = 0;
const updateMatrix = P.updateMatrix;
P.updateMatrix = function () { // asked for by name: always rebuilt, as before
  const p = this.position, q = this.quaternion, s = this.scale;
  this._mx = p.x; this._my = p.y; this._mz = p.z; this._ma = q._x; this._mb = q._y; this._mc = q._z; this._md = q._w; this._mi = s.x; this._mj = s.y; this._mk = s.z;
  updateMatrix.call(this);
};
function local(o) {
  const p = o.position, q = o.quaternion, s = o.scale;
  if (o._mx !== p.x || o._my !== p.y || o._mz !== p.z || o._ma !== q._x || o._mb !== q._y || o._mc !== q._z || o._md !== q._w || o._mi !== s.x || o._mj !== s.y || o._mk !== s.z || o.pivot) { o.updateMatrix(); return true; }
  return false;
}
function world(o, force) { // true if the world matrix was rebuilt
  const pv = o.parent === null ? 0 : o.parent._wv;
  if (!force && !o.matrixWorldNeedsUpdate && o._pv === pv) return false;
  if (o.matrixWorldAutoUpdate === true) {
    if (o.parent === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
  }
  o._pv = pv; o._wv = ++version; o.matrixWorldNeedsUpdate = false; return true;
}
P.updateMatrixWorld = function (force) {
  if (this.matrixAutoUpdate) {
    if (!sweeping || force || !walk.lazy || this._calm < CALM) this._calm = local(this) ? 0 : this._calm + 1;
    else if (((walk.frame + this.id) & 3) === 0 && local(this)) this._calm = 0; // hasn't moved on its parent for a while: asked every fourth frame
  }
  force = world(this, force);
  const c = this.children; for (let i = 0, l = c.length; i < l; i++) { const k = c[i]; if (force || k._leaf === false || k._pv !== this._wv || k.matrixWorldNeedsUpdate) k.updateMatrixWorld(force); }
};
P._calm = 0; const CALM = 40; let sweeping = false; // frames since it last moved on its parent; true during updateScene
P._leaf = false; // true: sits exactly on its parent and never moves by itself (ink outlines, shadow stand-ins)

// The whole scene, once a frame. A prop far from every camera whose parts have all been still for a second is only looked into every fourth
// frame (its own position is still checked each time): 3 frames' delay before something 60 m away starts to swing. Things that follow
// their matrices (batches) skip it on the same frames: `_skip` holds the frame it was last passed over.
const FAR2 = 60 * 60, STILL = 60, REACH2 = 12 * 12;
export const walk = { frame: 0, skipped: 0, lazy: true }; // lazy: false looks at everything every frame (tests)
P._skip = -1; P._moved = -1; P._still = 0; P._spread = -1;
function spread(top) { // does everything in it hang together within a few metres? (a group at the origin says nothing about where its parts are)
  const e = top.matrixWorld.elements, x = e[12], y = e[13], z = e[14]; let far = 0;
  top.traverse(o => { const m = o.matrixWorld.elements; far = Math.max(far, (m[12] - x) ** 2 + (m[13] - y) ** 2 + (m[14] - z) ** 2); }); return far;
}
export function updateScene(S, cams) {
  const n = ++walk.frame, c = S.children; walk.skipped = 0;
  if (S.matrixAutoUpdate) local(S); if (world(S, false)) { for (let i = 0; i < c.length; i++) c[i].updateMatrixWorld(true); return; }
  sweeping = true;
  for (let i = 0, l = c.length; i < l; i++) {
    const t = c[i]; if (t._calm > CALM) t._calm = CALM - 1; // a top-level object is asked every time
    if (walk.lazy && t._still > STILL && ((i + n) & 3) !== 0 && t.children.length !== 0) {
      if (t.matrixAutoUpdate) local(t);
      if (!t.matrixWorldNeedsUpdate && t._pv === S._wv && t._spread <= REACH2) {
        const e = t.matrixWorld.elements; let far = true;
        for (let k = 0; k < cams.length; k++) { const p = cams[k].position; if ((p.x - e[12]) ** 2 + (p.y - e[13]) ** 2 + (p.z - e[14]) ** 2 < FAR2) { far = false; break; } }
        if (far) { t._skip = n; walk.skipped++; continue; }
      }
    }
    const v = version; t.updateMatrixWorld(false);
    if (version !== v) { t._still = 0; t._moved = n; } else if (++t._still === STILL) t._spread = t.children.length ? spread(t) : 0;
  }
  sweeping = false;
}
// Is it on show, counting everything it hangs from? 1 yes, 0 no, -1 it isn't in the scene. Worked out once a frame per parent, however many ask.
P._sf = -1; P._sv = 0;
export function seen(o, S) {
  if (o === S) return 1; if (o === null) return -1; if (o._sf === walk.frame) return o._sv;
  const up = seen(o.parent, S); o._sf = walk.frame; return (o._sv = up < 0 ? -1 : up && o.visible ? 1 : 0);
}
P.updateWorldMatrix = function (updateParents = false, updateChildren = false, force = false) {
  const p = this.parent; if (updateParents === true && p !== null) p.updateWorldMatrix(true, false);
  if (this.matrixAutoUpdate) local(this);
  world(this, force);
  if (updateChildren === true) { const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateWorldMatrix(false, true, force); }
};

// ---------- 2. draw order ----------
// three draws solid things in the order their materials were made, so it hops between shader programs all the time, and every
// hop sends the camera, the fog and all the lights again. Same solids, grouped by program. The ground goes after everything
// that stands on it, so its (expensive) shader only runs where you can see it; where one floor lies on another (a rink on the snow, a
// road on the dirt) the bigger one waits for the smaller (floors: groundGrain, detail.js). The far-off backdrop keeps three's own order:
// some of its lit windows lie flat in the walls, and there whoever is drawn last wins.
const _size = new THREE.Vector3();
function area(o, m) { // how much ground a floor covers; 0 = not a floor
  if (!m.userData.floor || o.userData.backdrop) return 0; if (o._area !== undefined) return o._area;
  const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const e = o.matrixWorld.elements; g.boundingBox.getSize(_size);
  const x = Math.abs(e[0]) * _size.x + Math.abs(e[4]) * _size.y + Math.abs(e[8]) * _size.z, z = Math.abs(e[2]) * _size.x + Math.abs(e[6]) * _size.y + Math.abs(e[10]) * _size.z;
  return (o._area = Math.max(1, x * z));
}
export function sortByProgram(R) {
  const key = m => { let k = m._pk; if (k === undefined || m._pkv !== m.version) { const p = R.properties.get(m).currentProgram; k = p ? p.id : 0; if (p) { m._pk = k; m._pkv = m.version; } } return k; };
  R.setOpaqueSort((a, b) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
    const A = a.material, B = b.material, fa = area(a.object, A), fb = area(b.object, B); if (fa !== fb) return fa - fb;
    if (A !== B) { const d = (a.object.userData.backdrop ? 9e5 : key(A)) - (b.object.userData.backdrop ? 9e5 : key(B)); return d || A.id - B.id; }
    if (a.materialVariant !== b.materialVariant) return a.materialVariant - b.materialVariant;
    return a.z !== b.z ? a.z - b.z : a.id - b.id;
  });
}

// See-through, two-sided things are drawn twice by three (back faces, then front), re-looking-up the shader both times. The
// second pass only matters when the near side has to cover the far side: not for light that adds up, nor for flat cards.
const FLAT = new Set(['PlaneGeometry', 'CircleGeometry', 'RingGeometry']);
export function singlePass(root) {
  const seen = new Map();
  root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m.transparent || m.side !== THREE.DoubleSide || m.forceSinglePass) continue;
      const ok = !m.depthWrite && m.blending === THREE.AdditiveBlending || FLAT.has(o.geometry.type) && !o.isInstancedMesh && !o.isBatchedMesh && !o.userData.baked;
      seen.set(m, (seen.get(m) ?? true) && ok); // a material shared with something solid-looking keeps both passes
    }
  });
  for (const [m, ok] of seen) if (ok) m.forceSinglePass = true;
}

// The shadow pass draws everything with one depth material, plain meshes, instanced ones and the batch alike, and three has to
// look its shader up again at each change of kind. One copy per kind settles that.
const depth = { batch: new THREE.MeshDepthMaterial(), inst: new THREE.MeshDepthMaterial(), tinted: new THREE.MeshDepthMaterial() };
export function ownDepth(root) {
  root.traverse(o => {
    if (!(o.isInstancedMesh || o.isBatchedMesh) || !o.castShadow || o.customDepthMaterial || Array.isArray(o.material) || o.material.alphaTest > 0 || o.material.displacementMap) return;
    o.customDepthMaterial = o.isBatchedMesh ? depth.batch : o.instanceColor ? depth.tinted : depth.inst;
  });
}

// A batch keeps where its pieces are in a texture, and three sends the whole of it whenever one of them moves. Here only the
// stretches of rows that moved go up. Anything else that changes the texture (a piece joining, a bigger texture) still sends it all:
// `at` is the version up to which every change is covered by the ranges. Each stretch is a call of its own, so a small texture, or one
// with movers in more than a couple of rows, goes up whole: one call, as before.
const ROWS = 2, SMALL = 2048; // numbers, not bytes
const rowsGo = new WeakMap();
export function putMatrix(mesh, id, m) {
  const t = mesh._matricesTexture, w = t.image.width * 4, start = id * 16, row = Math.floor(start / w); m.toArray(t.image.data, start);
  let U = rowsGo.get(t); if (!U) { rowsGo.set(t, (U = { at: -1, rows: new Map() })); t.onUpdate = () => { U.at = t.version; U.rows.clear(); }; }
  if (t.version !== U.at) { if (U.rows.size) { U.rows.clear(); t.clearUpdateRanges(); } t.needsUpdate = true; return; } // it all goes up anyway
  const r = U.rows.get(row);
  if (r) { const end = Math.max(r.start + r.count, start + 16); r.start = Math.min(r.start, start); r.count = end - r.start; }
  else if (U.rows.size >= ROWS || t.image.data.length <= SMALL) { U.rows.clear(); t.clearUpdateRanges(); t.needsUpdate = true; U.at = -1; return; }
  else { const n = { start, count: 16 }; U.rows.set(row, n); t.updateRanges.push(n); }
  t.needsUpdate = true; U.at = t.version;
}

// ---------- 3. physics: who might touch whom ----------
// cannon tests every pair of bodies, sleeping ones included, before it looks at where they are. Two bodies that are both
// asleep or fixed can never be a pair, so those only get compared with the ones that are awake.
// Pairs come out in the same order as before: the solver depends on it.
const awake = [];
CANNON.SAPBroadphase.prototype.collisionPairs = function (world, p1, p2) {
  if (this.dirty) { this.sortList(); this.dirty = false; } this._boxN = -1; // the list is sorted again, so the box array below is out of date
  const list = this.axisList, N = list.length, ax = this.axisIndex, STATIC = CANNON.Body.STATIC, SLEEPING = CANNON.Body.SLEEPING, check = CANNON.SAPBroadphase.checkBounds;
  awake.length = 0; for (let i = 0; i < N; i++) { const b = list[i]; if (!((b.type & STATIC) !== 0 || b.sleepState === SLEEPING)) awake.push(i); }
  const M = awake.length; let next = 0; // awake[next] = the first awake body after i
  for (let i = 0; i < N; i++) {
    while (next < M && awake[next] <= i) next++;
    const a = list[i], group = a.collisionFilterGroup, mask = a.collisionFilterMask, idle = (a.type & STATIC) !== 0 || a.sleepState === SLEEPING;
    for (let j = idle ? next : i + 1, end = idle ? M : N; j < end; j++) {
      const b = list[idle ? awake[j] : j];
      if ((group & b.collisionFilterMask) === 0 || (b.collisionFilterGroup & mask) === 0) continue;
      if (!check(a, b, ax)) break;
      this.intersectionTest(a, b, p1, p2);
    }
  }
};
// Every ray (four wheels a truck, bots looking ahead, cameras) first asks which bodies its box touches: some 30 times a step, of 200-400
// bodies. Their boxes are kept side by side in one array, so asking doesn't mean visiting every body. Same answer, in the same order.
// The array is rebuilt after each step's sort and when a body comes or goes; a box worked out again in between is written through.
const BP = CANNON.Body.prototype, SAP = CANNON.SAPBroadphase.prototype, updateAABB = BP.updateAABB; let stale = false; // some body has been moved and its box not yet worked out
Object.defineProperty(BP, 'aabbNeedsUpdate', { configurable: true, get() { return this._boxOld; }, set(v) { this._boxOld = v; if (v) stale = true; } });
BP._bi = -1; // its place in the array
function boxOut(b, i, B) { const l = b.aabb.lowerBound, u = b.aabb.upperBound, k = i * 6; B[k] = l.x; B[k + 1] = u.x; B[k + 2] = l.z; B[k + 3] = u.z; B[k + 4] = l.y; B[k + 5] = u.y; }
export function boxMoved(b) { const s = b.world?.broadphase; if (s?._boxes && b._bi >= 0 && s.axisList[b._bi] === b) boxOut(b, b._bi, s._boxes); } // call it after changing a body's `aabb` by hand
BP.updateAABB = function () { updateAABB.call(this); boxMoved(this); };
for (const k of ['addBody', 'removeBody']) { const f = CANNON.World.prototype[k]; CANNON.World.prototype[k] = function (b) { f.call(this, b); this.broadphase._boxN = -1; stale = true; }; }
SAP.aabbQuery = function (world, aabb, result = []) {
  const list = this.axisList, N = list.length;
  if (this.dirty) { this.sortList(); this.dirty = false; this._boxN = -1; }
  if (stale) { stale = false; for (let i = 0; i < N; i++) if (list[i]._boxOld) list[i].updateAABB(); }
  if (this._boxN !== N) { if (!(this._boxes?.length >= N * 6)) this._boxes = new Float64Array((N + 64) * 6); for (let i = 0; i < N; i++) { list[i]._bi = i; boxOut(list[i], i, this._boxes); } this._boxN = N; }
  const lo = aabb.lowerBound, hi = aabb.upperBound, x0 = lo.x, y0 = lo.y, z0 = lo.z, x1 = hi.x, y1 = hi.y, z1 = hi.z, B = this._boxes;
  for (let i = 0, k = 0; i < N; i++, k += 6) {
    // the same three "one end lies inside the other" tests as AABB.overlaps
    const lx = B[k], ux = B[k + 1]; if (!((lx <= x1 && x1 <= ux) || (x0 <= ux && ux <= x1))) continue;
    const lz = B[k + 2], uz = B[k + 3]; if (!((lz <= z1 && z1 <= uz) || (z0 <= uz && uz <= z1))) continue;
    const ly = B[k + 4], uy = B[k + 5]; if ((ly <= y1 && y1 <= uy) || (y0 <= uy && uy <= y1)) result.push(list[i]);
  }
  return result;
};
// The solver clears, reads and moves every body in the lot each step. Only those in a contact can change, and one step has a few dozen.
const inPlay = [], lambda = [], invC = [], Bs = []; let solves = 0; BP._solve = 0;
CANNON.GSSolver.prototype.solve = function (dt) {
  const E = this.equations, n = E.length, most = this.iterations, tol = this.tolerance * this.tolerance; if (!n) return 0;
  solves++; let m = 0, iter = 0;
  for (let i = 0; i < n; i++) for (let s = 0; s < 2; s++) { const b = s ? E[i].bj : E[i].bi; if (b._solve !== solves) { b._solve = solves; b.updateSolveMassProperties(); inPlay[m++] = b; } }
  for (let i = 0; i < n; i++) { const c = E[i]; lambda[i] = 0; Bs[i] = c.computeB(dt); invC[i] = 1 / c.computeC(); }
  for (let i = 0; i < m; i++) { inPlay[i].vlambda.set(0, 0, 0); inPlay[i].wlambda.set(0, 0, 0); }
  for (; iter !== most; iter++) {
    let tot = 0;
    for (let j = 0; j < n; j++) {
      const c = E[j], l = lambda[j]; let d = invC[j] * (Bs[j] - c.computeGWlambda() - c.eps * l);
      if (l + d < c.minForce) d = c.minForce - l; else if (l + d > c.maxForce) d = c.maxForce - l;
      lambda[j] += d; tot += d > 0 ? d : -d; c.addToWlambda(d);
    }
    if (tot * tot < tol) break;
  }
  for (let i = 0; i < m; i++) { const b = inPlay[i]; b.vlambda.vmul(b.linearFactor, b.vlambda); b.velocity.vadd(b.vlambda, b.velocity); b.wlambda.vmul(b.angularFactor, b.wlambda); b.angularVelocity.vadd(b.wlambda, b.angularVelocity); inPlay[i] = null; }
  for (let i = 0; i < n; i++) E[i].multiplier = lambda[i] * (1 / dt);
  return iter;
};
// terrain levels look up two triangles per square under every wheel; the library builds a text key each time
const H = CANNON.Heightfield.prototype;
H.getCacheConvexTrianglePillarKey = (xi, yi, upper) => (xi * 65536 + yi) * 2 + (upper ? 1 : 0);
// A box over bumpy ground: the library tries it against every column of ground within its bounding sphere, and works out in full,
// face by face, that most of them don't touch. A column whose own upright box doesn't meet the truck's can't touch it, so those
// are passed over. What's left is tried in the same order as before, so the contacts come out the same.
const _hq = new CANNON.Quaternion(), _hv = new CANNON.Vec3(), GAP = .02;
CANNON.Narrowphase.prototype.convexHeightfield = function (cs, hf, cp, hp, cq, hq, cb, hb, rsi, rsj, justTest) {
  const D = hf.data, w = hf.elementSize, NX = D.length - 1, NY = D[0].length - 1, V = cs.vertices, off = _hoff;
  // the convex shape's box, seen from the ground's own axes (z is up there)
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; hq.conjugate(_hq);
  for (let i = 0; i < V.length; i++) {
    cq.vmult(V[i], _hv); _hv.vadd(cp, _hv); _hv.vsub(hp, _hv); _hq.vmult(_hv, _hv); const { x, y, z } = _hv;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const i0 = Math.max(0, Math.floor((x0 - GAP) / w)), i1 = Math.min(NX - 1, Math.floor((x1 + GAP) / w)), j0 = Math.max(0, Math.floor((y0 - GAP) / w)), j1 = Math.min(NY - 1, Math.floor((y1 + GAP) / w));
  // dead level under the whole box (most of a campus lawn): the same few points of touch any flat lot's floor gives, instead of
  // cutting the box against every triangle it stands on. On Willamette's fine grid that was a sixth of all game logic.
  if (i1 >= i0 && j1 >= j0) {
    const h = D[i0][j0]; let level = true;
    for (let i = i0; level && i <= i1 + 1; i++) for (let j = j0; j <= j1 + 1; j++) if (D[i][j] !== h) { level = false; break; }
    if (level) {
      if (z0 > h) return false;
      _hv.set(0, 0, h); hq.vmult(_hv, _hv); _hv.vadd(hp, _hv); const py = _hv.y;
      if (cp.y > py - .5) { // (deeper than that it has gone through: the long way pushes it out)
        let n = 0;
        for (let i = 0; i < V.length; i++) {
          cq.vmult(V[i], _hoff); _hoff.vadd(cp, _hoff); if (_hoff.y > py) continue; if (justTest) return true;
          const r = this.createContactEquation(hb, cb, hf, cs, rsj, rsi);
          r.ni.set(0, 1, 0); r.ri.set(_hoff.x - hb.position.x, py - hb.position.y, _hoff.z - hb.position.z); _hoff.vsub(cb.position, r.rj);
          this.result.push(r); n++; if (!this.enableFrictionReduction) this.createFrictionEquationsFromContact(r, this.frictionResult);
        }
        if (this.enableFrictionReduction && n) this.createFrictionFromAverage(n);
        return false;
      }
    }
  }
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let up = 0; up < 2; up++) {
    const a = up ? D[i + 1][j + 1] : D[i][j], b = D[i + 1][j], c = D[i][j + 1]; if (Math.max(a, b, c) < z0 - GAP) continue; // it clears the top of this triangle
    hf.getConvexTrianglePillar(i, j, up === 1); CANNON.Transform.pointToWorldFrame(hp, hq, hf.pillarOffset, off);
    if (cp.distanceTo(off) >= hf.pillarConvex.boundingSphereRadius + cs.boundingSphereRadius) continue;
    if (this.convexConvex(cs, hf.pillarConvex, cp, off, cq, hq, cb, hb, null, null, justTest, HF_FACES, null) && justTest) return true;
  }
};
const _hoff = new CANNON.Vec3(), HF_FACES = [0];
