// Shots, beams and aim help ask what they hit triangle by triangle (Game.castRay). three reads every corner into vectors and calls four
// functions a triangle, nearly always to learn that it was missed. Here the misses are worked out in place, with the very same sums in the
// same order as Ray.intersectTriangle, and only a hit builds the full answer, the way three does. Same hits, same numbers.
import * as THREE from 'three';

const plain = A => A && !A.isInterleavedBufferAttribute && A.itemSize === 3 && !A.normalized && A.array instanceof Float32Array;
const full = THREE.Mesh.prototype._computeIntersections, corner = THREE.Mesh.prototype.getVertexPosition;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _p = new THREE.Vector3(), _w = new THREE.Vector3();

function answer(o, m, rc, ray, g, a, b, c, face, group, out) { // a triangle that was hit: what three's checkGeometryIntersection makes of it
  const P = g.attributes.position; _a.fromBufferAttribute(P, a); _b.fromBufferAttribute(P, b); _c.fromBufferAttribute(P, c);
  if ((m.side === THREE.BackSide ? ray.intersectTriangle(_c, _b, _a, true, _p) : ray.intersectTriangle(_a, _b, _c, m.side === THREE.FrontSide, _p)) === null) return;
  _w.copy(_p).applyMatrix4(o.matrixWorld); const distance = rc.ray.origin.distanceTo(_w); if (distance < rc.near || distance > rc.far) return;
  const T = THREE.Triangle, { uv, uv1, normal } = g.attributes, bary = new THREE.Vector3(), hit = { distance, point: _w.clone(), object: o }; T.getBarycoord(_p, _a, _b, _c, bary);
  if (uv) hit.uv = T.getInterpolatedAttribute(uv, a, b, c, bary, new THREE.Vector2());
  if (uv1) hit.uv1 = T.getInterpolatedAttribute(uv1, a, b, c, bary, new THREE.Vector2());
  if (normal) { hit.normal = T.getInterpolatedAttribute(normal, a, b, c, bary, new THREE.Vector3()); if (hit.normal.dot(ray.direction) > 0) hit.normal.multiplyScalar(-1); }
  hit.face = { a, b, c, normal: new THREE.Vector3(), materialIndex: group }; T.getNormal(_a, _b, _c, hit.face.normal); hit.barycoord = bary; hit.faceIndex = face; out.push(hit);
}
function sweep(o, m, rc, ray, g, from, to, group, out) {
  const A = g.attributes.position.array, I = g.index ? g.index.array : null, O = ray.origin, D = ray.direction, ox = O.x, oy = O.y, oz = O.z, dx = D.x, dy = D.y, dz = D.z;
  // the ray's longest direction, and the two others in the order that keeps the triangle's winding
  const adx = Math.abs(dx), ady = Math.abs(dy), adz = Math.abs(dz); let kx, ky, kz;
  if (adx >= ady && adx >= adz) { kz = 0; if (dx >= 0) { kx = 1; ky = 2; } else { kx = 2; ky = 1; } }
  else if (ady >= adz) { kz = 1; if (dy >= 0) { kx = 2; ky = 0; } else { kx = 0; ky = 2; } }
  else { kz = 2; if (dz >= 0) { kx = 0; ky = 1; } else { kx = 1; ky = 0; } }
  const d = [dx, dy, dz], q = [ox, oy, oz], dkz = d[kz]; if (dkz === 0) return;
  const sx = d[kx] / dkz, sy = d[ky] / dkz, qx = q[kx], qy = q[ky], qz = q[kz], two = m.side === THREE.DoubleSide, back = m.side === THREE.BackSide;
  for (let i = from; i < to; i += 3) {
    const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2, a3 = (back ? c : a) * 3, b3 = b * 3, c3 = (back ? a : c) * 3;
    const akz = A[a3 + kz] - qz, bkz = A[b3 + kz] - qz, ckz = A[c3 + kz] - qz;
    const ax = A[a3 + kx] - qx - sx * akz, ay = A[a3 + ky] - qy - sy * akz, bx = A[b3 + kx] - qx - sx * bkz, by = A[b3 + ky] - qy - sy * bkz, cx = A[c3 + kx] - qx - sx * ckz, cy = A[c3 + ky] - qy - sy * ckz;
    const u = cx * by - cy * bx, v = ax * cy - ay * cx, w = bx * ay - by * ax;
    if (two ? (u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0) : u < 0 || v < 0 || w < 0) continue; // missed
    answer(o, m, rc, ray, g, a, b, c, Math.floor(i / 3), group, out);
  }
}
THREE.Mesh.prototype._computeIntersections = function (rc, out, ray) {
  const g = this.geometry, m = this.material, P = g.attributes.position;
  if (!plain(P) || g.morphAttributes.position || this.getVertexPosition !== corner) return full.call(this, rc, out, ray);
  const n = g.index ? g.index.count : P.count, dr = g.drawRange;
  if (Array.isArray(m)) { for (const k of g.groups) sweep(this, m[k.materialIndex], rc, ray, g, Math.max(k.start, dr.start), Math.min(n, k.start + k.count, dr.start + dr.count), k.materialIndex, out); }
  else sweep(this, m, rc, ray, g, Math.max(0, dr.start), Math.min(n, dr.start + dr.count), 0, out);
};
