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
  if (o._mx !== p.x || o._my !== p.y || o._mz !== p.z || o._ma !== q._x || o._mb !== q._y || o._mc !== q._z || o._md !== q._w || o._mi !== s.x || o._mj !== s.y || o._mk !== s.z || o.pivot) o.updateMatrix();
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
  if (this.matrixAutoUpdate) local(this);
  force = world(this, force);
  const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateMatrixWorld(force);
};
P.updateWorldMatrix = function (updateParents = false, updateChildren = false, force = false) {
  const p = this.parent; if (updateParents === true && p !== null) p.updateWorldMatrix(true, false);
  if (this.matrixAutoUpdate) local(this);
  world(this, force);
  if (updateChildren === true) { const c = this.children; for (let i = 0, l = c.length; i < l; i++) c[i].updateWorldMatrix(false, true, force); }
};

// ---------- 2. draw order ----------
// three draws solid things in the order their materials were made, so it hops between shader programs all the time, and every
// hop sends the camera, the fog and all the lights again. Same solids, grouped by program. The ground goes after everything
// that stands on it, so its (expensive) shader only runs where you can see it. The far-off backdrop keeps three's own order:
// some of its lit windows lie flat in the walls, and there whoever is drawn last wins.
export function sortByProgram(R) {
  const key = m => { let k = m._pk; if (k === undefined || m._pkv !== m.version) { const p = R.properties.get(m).currentProgram; k = p ? p.id + (m.userData.grain ? 1e6 : 0) : 0; if (p) { m._pk = k; m._pkv = m.version; } } return k; };
  R.setOpaqueSort((a, b) => {
    if (a.groupOrder !== b.groupOrder) return a.groupOrder - b.groupOrder;
    if (a.renderOrder !== b.renderOrder) return a.renderOrder - b.renderOrder;
    const A = a.material, B = b.material;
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

// ---------- 3. physics: who might touch whom ----------
// cannon tests every pair of bodies, sleeping ones included, before it looks at where they are. Two bodies that are both
// asleep or fixed can never be a pair, so those only get compared with the ones that are awake.
// Pairs come out in the same order as before: the solver depends on it.
const awake = [];
CANNON.SAPBroadphase.prototype.collisionPairs = function (world, p1, p2) {
  if (this.dirty) { this.sortList(); this.dirty = false; }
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
// every ray (four wheels a truck, bots looking ahead, cameras) first asks which bodies its box touches
CANNON.SAPBroadphase.prototype.aabbQuery = function (world, aabb, result = []) {
  if (this.dirty) { this.sortList(); this.dirty = false; }
  const list = this.axisList, lo = aabb.lowerBound, hi = aabb.upperBound, x0 = lo.x, y0 = lo.y, z0 = lo.z, x1 = hi.x, y1 = hi.y, z1 = hi.z;
  for (let i = 0, N = list.length; i < N; i++) {
    const b = list[i]; if (b.aabbNeedsUpdate) b.updateAABB();
    const l = b.aabb.lowerBound, u = b.aabb.upperBound;
    // the same three "one end lies inside the other" tests as AABB.overlaps
    if (!((l.x <= x1 && x1 <= u.x) || (x0 <= u.x && u.x <= x1))) continue;
    if (!((l.z <= z1 && z1 <= u.z) || (z0 <= u.z && u.z <= z1))) continue;
    if ((l.y <= y1 && y1 <= u.y) || (y0 <= u.y && u.y <= y1)) result.push(b);
  }
  return result;
};
// terrain levels look up two triangles per square under every wheel; the library builds a text key each time
const H = CANNON.Heightfield.prototype;
H.getCacheConvexTrianglePillarKey = (xi, yi, upper) => (xi * 65536 + yi) * 2 + (upper ? 1 : 0);
