// Leaves and needles. A bush or a tree crown built from lumpy balls reads as a green blob, however round the balls are;
// what makes it read as a plant is the edge breaking up into hundreds of separate little leaves that catch the light.
// withLeaves() scatters small folded leaf (or needle) shapes over a crown's surface and welds them into the same
// geometry, so everything already built around these meshes keeps working unchanged: crushed bushes still squash,
// instanced forests still instance, toppled trees still fall. The ink outline is drawn round the crown only
// (geometry.userData.outlineGeo, see kit.js addOutline), never round every leaf, which would turn trees into ink blots.
//
// Counts scale with the graphics preset (shape.js shapeQ): High = full, Medium = half, Low = none.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shapeQ, setNeedleHook } from './shape.js';

const LEAFQ = { high: 1, medium: .5, low: 0 };
export const leafAmount = () => LEAFQ[shapeQ.name] ?? 1;

// o.count: leaves at High; o.size: leaf length in metres; o.kind: 'leaf' (broad, folded) | 'needle' (long, thin tufts)
// o.up: 0..1, how much leaves crowd the sunny top; o.droop: tilt toward the ground (needles on a fir hang down)
// o.tint: [min, max] brightness of a leaf against the colour under it; o.seed: same seed, same plant
export function leafScatter(base, o = {}) {
  const count = Math.round((o.count ?? 200) * leafAmount()); if (!count) return null;
  let s = ((o.seed ?? 7) * 9301 + 49297) % 233280; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const g = base.index ? base.toNonIndexed() : base, pos = g.attributes.position, col = g.attributes.color;
  if (!g.attributes.normal) g.computeVertexNormals();
  const nor = g.attributes.normal, tris = pos.count / 3, cdf = new Float32Array(tris);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fn = new THREE.Vector3();
  const bb = (g.boundingBox || (g.computeBoundingBox(), g.boundingBox)), y0 = bb.min.y, yh = Math.max(1e-3, bb.max.y - bb.min.y), up = o.up ?? .5;
  let total = 0;
  for (let t = 0; t < tris; t++) {
    a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
    fn.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const area = fn.length() / 2; fn.normalize();
    // faces looking up and out get more leaves; the shaded underside gets a few
    const h = ((a.y + b.y + c.y) / 3 - y0) / yh, w = area * (1 - up + up * (.25 + .75 * h)) * (fn.y < -.5 ? .3 : 1);
    total += w; cdf[t] = total;
  }
  const kind = o.kind || 'leaf', L = o.size ?? .16, W = L * (kind === 'needle' ? .16 : .55), droop = o.droop ?? (kind === 'needle' ? .55 : .15);
  const [t0, t1] = o.tint || [.7, 1.3];
  const fa = new THREE.Vector3(), fb = new THREE.Vector3(), lnA = new THREE.Vector3(), lnB = new THREE.Vector3();
  const P = new Float32Array(count * 12 * 3), N = new Float32Array(count * 12 * 3), C = new Float32Array(count * 12 * 3);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), tip = new THREE.Vector3(), m1 = new THREE.Vector3(), m2 = new THREE.Vector3(), ridge = new THREE.Vector3(), cc = new THREE.Color();
  let k = 0;
  const put = (v, nn, clr) => { P[k] = v.x; P[k + 1] = v.y; P[k + 2] = v.z; N[k] = nn.x; N[k + 1] = nn.y; N[k + 2] = nn.z; C[k] = clr.r; C[k + 1] = clr.g; C[k + 2] = clr.b; k += 3; };
  for (let i = 0; i < count; i++) {
    // pick a face by weight (binary search), then a point on it
    const r = rnd() * total; let lo = 0, hi = tris - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (cdf[mid] < r) lo = mid + 1; else hi = mid; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const t = lo * 3; a.fromBufferAttribute(pos, t); b.fromBufferAttribute(pos, t + 1); c.fromBufferAttribute(pos, t + 2);
    p.copy(a).multiplyScalar(1 - u - v).addScaledVector(b, u).addScaledVector(c, v);
    n.fromBufferAttribute(nor, t).multiplyScalar(1 - u - v).addScaledVector(e1.fromBufferAttribute(nor, t + 1), u).addScaledVector(e2.fromBufferAttribute(nor, t + 2), v).normalize();
    if (col) cc.setRGB(col.getX(t) * (1 - u - v) + col.getX(t + 1) * u + col.getX(t + 2) * v, col.getY(t) * (1 - u - v) + col.getY(t + 1) * u + col.getY(t + 2) * v, col.getZ(t) * (1 - u - v) + col.getZ(t + 1) * u + col.getZ(t + 2) * v);
    else cc.setRGB(1, 1, 1);
    const bright = t0 + (t1 - t0) * rnd() * (.6 + .4 * Math.max(0, n.y)); cc.multiplyScalar(bright);
    // the leaf points out of the surface, tipped sideways at random and sagging under its own weight
    d.set(rnd() - .5, rnd() - .5, rnd() - .5).multiplyScalar(1.3).add(n); d.y -= droop; d.normalize();
    side.crossVectors(d, n); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const len = L * (.7 + rnd() * .6), wid = W * (.7 + rnd() * .6);
    p.addScaledVector(n, -len * .1); // root it just inside the crown so no leaf floats
    tip.copy(p).addScaledVector(d, len);
    m1.copy(p).addScaledVector(d, len * .45).addScaledVector(side, wid / 2);
    m2.copy(p).addScaledVector(d, len * .45).addScaledVector(side, -wid / 2);
    ridge.copy(p).addScaledVector(d, len * .45).addScaledVector(n, wid * .22); // a fold down the middle: it reads as a leaf, not a card
    // front (two faces meeting at the fold), then the same leaf again facing the other way
    // each half-leaf is lit half by the crown's shape and half by its own tilt: the bush still shades as one form,
    // but every leaf catches the light a little differently, which is what makes it read as leaves
    lnA.crossVectors(fa.subVectors(ridge, p), fb.subVectors(m1, p)).normalize(); if (lnA.dot(n) < 0) lnA.negate(); lnA.add(n).normalize();
    lnB.crossVectors(fa.subVectors(m2, p), fb.subVectors(ridge, p)).normalize(); if (lnB.dot(n) < 0) lnB.negate(); lnB.add(n).normalize();
    put(p, lnA, cc); put(ridge, lnA, cc); put(m1, lnA, cc);
    put(ridge, lnA, cc); put(tip, lnA, cc); put(m1, lnA, cc);
    put(p, lnB, cc); put(m2, lnB, cc); put(ridge, lnB, cc);
    put(ridge, lnB, cc); put(m2, lnB, cc); put(tip, lnB, cc);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(P.subarray(0, k), 3));
  out.setAttribute('normal', new THREE.BufferAttribute(N.subarray(0, k), 3));
  out.setAttribute('color', new THREE.BufferAttribute(C.subarray(0, k), 3));
  return out;
}

// base + its leaves as one geometry; the outline still follows the base alone
export function withLeaves(base, o = {}) {
  const leaves = leafScatter(base, o); if (!leaves) return base;
  let b = base.index ? base.toNonIndexed() : base.clone();
  if (!b.attributes.normal) b.computeVertexNormals();
  if (!b.attributes.color) b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.attributes.position.count * 3).fill(1), 3));
  for (const k of Object.keys(b.attributes)) if (!['position', 'normal', 'color'].includes(k)) b.deleteAttribute(k);
  const outlineGeo = b.clone();
  const m = mergeGeometries([b, leaves]); m.userData.outlineGeo = outlineGeo; m.computeBoundingSphere(); m.computeBoundingBox();
  return m;
}

setNeedleHook(withLeaves);

// A leafy round crown for a small tree (planters, yards): a few lumpy balls, darker underneath, covered in leaves.
// Centred at its middle; r is the overall radius.
export function crownGeo(r, color = '#3f6e2e', seed = 1) {
  let s = (seed * 9301 + 49297) % 233280; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const parts = [], base = new THREE.Color(color), dark = base.clone().multiplyScalar(.45);
  for (let i = 0; i < 5; i++) {
    const rr = r * (i ? .5 + rnd() * .2 : .7), a = i / 4 * 6.28 + rnd(), d = i ? r * .45 : 0;
    const geo = new THREE.IcosahedronGeometry(rr, 2); geo.deleteAttribute('uv'); geo.translate(Math.cos(a) * d, i ? (rnd() - .3) * r * .5 : 0, Math.sin(a) * d);
    const p = geo.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), bump = 1 + .1 * Math.sin(x * 9 / r + y * 5 / r + seed) * Math.cos(z * 7 / r - i); p.setXYZ(k, x * bump, y * bump, z * bump);
      c.copy(dark).lerp(base, Math.min(1, Math.max(0, (y / r + 1) / 1.6))); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(geo);
  }
  const m = mergeGeometries(parts); m.computeVertexNormals();
  return withLeaves(m, { count: Math.round(260 * r * r), size: .14 + r * .06, up: .55, seed });
}
