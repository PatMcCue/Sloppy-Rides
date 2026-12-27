// Nothing starts a match standing inside something else. Levels place their props by hand and by dice, and some ended up sunk into
// a platform, a hump or the next prop along. Once the level is built every loose or breakable thing that overlaps a neighbour is
// lifted onto it (a low step) or slid out sideways. What can't be freed within a couple of metres stays where it was put.
import { inside } from './bounds.js';
import * as CANNON from 'cannon-es';

const MEANT = /tent|corral|counter|rack|shelf|bed$|display/i; // things that hold other things, or are built into a wall
const TOL = .16, FAR = 2.2;
const name = b => b.userData?.breakable?.name || '';
const hulls = b => b.shapes.map((s, i) => {
  const c = s.convexPolyhedronRepresentation || s; if (!c.vertices) return null; const o = b.shapeOffsets[i], q = b.shapeOrientations[i];
  return { v: c.vertices.map(p => b.quaternion.vmult(q.vmult(p).vadd(o)).vadd(b.position)), n: c.faceNormals.map(p => b.quaternion.vmult(q.vmult(p))) };
}).filter(Boolean);
// how deep a sits in c, and the shortest level way out for a: { d, x, z, up } (null = clear). up = the lift that would clear it
function overlap(a, c) {
  let d = Infinity, side = null, sd = Infinity, up = 0;
  for (const n of [...a.n, ...c.n]) {
    let a0 = Infinity, a1 = -Infinity, c0 = Infinity, c1 = -Infinity;
    for (const p of a.v) { const k = p.dot(n); if (k < a0) a0 = k; if (k > a1) a1 = k; }
    for (const p of c.v) { const k = p.dot(n); if (k < c0) c0 = k; if (k > c1) c1 = k; }
    const l = a1 - c0, r = c1 - a0, o = Math.min(l, r); if (o <= 0) return null; if (o < d) d = o;
    const h = Math.hypot(n.x, n.z); if (h > .9 && o < sd) { sd = o; const s = (l < r ? -1 : 1) / h; side = [n.x * s, n.z * s]; }
  }
  let ay = Infinity, cy = -Infinity; for (const p of a.v) ay = Math.min(ay, p.y); for (const p of c.v) cy = Math.max(cy, p.y); up = cy - ay;
  return { d, up, x: side ? side[0] * sd : 0, z: side ? side[1] * sd : 0 };
}
const ray = new CANNON.RaycastResult(), A = new CANNON.Vec3(), B = new CANNON.Vec3();
function under(g, b) { // the height of whatever solid thing is under its middle
  const m = b.collisionFilterGroup; b.collisionFilterGroup = 0; ray.reset(); const x = (b.aabb.lowerBound.x + b.aabb.upperBound.x) / 2, z = (b.aabb.lowerBound.z + b.aabb.upperBound.z) / 2;
  g.W.raycastClosest(A.set(x, b.aabb.lowerBound.y + 1.25, z), B.set(x, b.aabb.lowerBound.y - .1, z), { collisionFilterMask: 1, skipBackfaces: true }, ray); b.collisionFilterGroup = m; return ray.hasHit && !ray.body.userData?.breakable && ray.body.type === CANNON.Body.STATIC ? ray.hitPointWorld.y : null;
}
export function vetProps(g) {
  const list = g.W.bodies.filter(b => !b.userData?.isFloor && !b.userData?.truck && !b.userData?.bump && b.collisionResponse !== false && !(b.collisionFilterGroup & (2 | 4 | 16)));
  for (const b of list) { b.aabbNeedsUpdate = true; b.updateAABB(); }
  const H = new Map(), hull = b => { let h = H.get(b); if (!h) H.set(b, h = hulls(b)); return h; };
  const worst = b => { // the neighbour it's deepest in
    let w = null; for (const o of list) {
      if (o === b || !o.aabb.overlaps(b.aabb) || MEANT.test(name(o))) continue;
      for (const x of hull(b)) for (const y of hull(o)) { const v = overlap(x, y); if (v && v.d > TOL && (!w || v.d > w.d)) { w = v; w.slope = !!o.userData?.ramp; } }
    } return w;
  };
  const place = (b, x, y, z) => { b.position.set(x, y, z); H.delete(b); b.aabbNeedsUpdate = true; b.updateAABB(); };
  const moved = []; // what went where, for tests
  for (const br of g.breakables) {
    const b = br.body, o = br.obj; if (!b?.world || br.broken || o.parent !== g.S || MEANT.test(br.name) || !(b.type === CANNON.Body.DYNAMIC || br.release)) continue;
    let w = worst(b); if (!w) continue;
    const { x, y, z } = b.position; let ok = false;
    const top = under(g, b), foot = b.aabb.lowerBound.y; // it can stand on what it's sunk into: a step, a deck, the side of a hump
    if (top != null && top > foot && top - foot < 1.2) { place(b, x, y + top - foot + .02, z); const n = worst(b); ok = !n || n.slope && n.d < .4; if (!ok) { place(b, x, y, z); w = worst(b); } }
    for (let i = 0; !ok && w && i < 6; i++) {
      const l = Math.hypot(w.x, w.z); if (!l) break; const k = (l + .06) / l, nx = b.position.x + w.x * k, nz = b.position.z + w.z * k;
      if (Math.hypot(nx - x, nz - z) > FAR || !inside(g.bounds, nx, nz)) break;
      const dy = g.heightAt(nx, nz) - g.heightAt(b.position.x, b.position.z); place(b, nx, b.position.y + dy, nz); w = worst(b); ok = !w;
    }
    if (!ok) { place(b, x, y, z); continue; }
    o.position.x += b.position.x - x; o.position.y += b.position.y - y; o.position.z += b.position.z - z; o.updateMatrixWorld(true);
    b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position); b.initPosition.copy(b.position);
    moved.push({ name: br.name, at: [b.position.x, b.position.y, b.position.z], by: [b.position.x - x, b.position.y - y, b.position.z - z] });
  }
  if (moved.length) g.W.broadphase.dirty = true;
  g.vetted = moved;
}
