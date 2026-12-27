// Keeping cameras out of the scenery. A camera inside a building or a hill sees the inside of the ink-outline
// hulls (black back faces), so the screen goes dark. Every gameplay camera (chase, death cam, finale orbit) asks
// camGuard where it may stand: it walks the line from what it's looking at to where it wants to be and pulls in
// in front of terrain and solid static colliders, with a little room to spare for the near plane.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const ray = new CANNON.RaycastResult(), A = new CANNON.Vec3(), B = new CANNON.Vec3();
const side = new THREE.Vector3(), upv = new THREE.Vector3(), d = new THREE.Vector3();
// a static collider big enough to matter: walls, buildings, rocks; lamp posts and saplings don't yank the camera
const blocks = b => b && b.type === CANNON.Body.STATIC && b.collisionResponse !== false && !(b.boundingRadius < 1.6) && !b.userData?.camThrough;

// from: the point the camera looks at (keep it clear of the target's own collider). want: where it would like to be.
// Writes the safe spot into out (and returns it). room: how far it stays off a hit surface.
export function camGuard(g, from, want, out = new THREE.Vector3(), room = .7) {
  out.copy(want);
  const H = g.heightAt, clr = 1.1;
  // terrain: walk the line and lift the far end so the whole line stays above the ground, then a little ring around the
  // camera itself so the near plane doesn't dip into a hillside beside it
  for (let i = 1; i <= 10; i++) {
    const k = i / 10, x = from.x + (out.x - from.x) * k, z = from.z + (out.z - from.z) * k, y = from.y + (out.y - from.y) * k, h = H(x, z) + clr;
    if (y < h) out.y += (h - y) / k;
  }
  let ring = H(out.x, out.z); for (let a = 0; a < 6; a++) ring = Math.max(ring, H(out.x + Math.cos(a * 1.047) * 1.4, out.z + Math.sin(a * 1.047) * 1.4));
  out.y = Math.max(out.y, ring + clr);
  // solid things: a fat ray (centre plus four offsets) from the target to the camera; stop short of the nearest hit
  d.subVectors(out, from); const L = d.length(); if (L < .01) return out; d.divideScalar(L);
  side.set(-d.z, 0, d.x); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); upv.crossVectors(side, d).normalize();
  let best = L;
  for (let r = 0; r < 5; r++) {
    const ox = r === 0 ? 0 : (r === 1 ? .55 : r === 2 ? -.55 : 0), oy = r === 3 ? .45 : r === 4 ? -.45 : 0;
    A.set(from.x + side.x * ox + upv.x * oy, from.y + side.y * ox + upv.y * oy, from.z + side.z * ox + upv.z * oy);
    B.set(A.x + d.x * L, A.y + d.y * L, A.z + d.z * L); ray.reset();
    g.W.raycastClosest(A, B, { collisionFilterMask: 1 | 2 | 16, skipBackfaces: true }, ray);
    if (ray.hasHit && (blocks(ray.body) || ray.body === g.terrainBody)) best = Math.min(best, ray.distance);
  }
  if (best < L) out.copy(from).addScaledVector(d, Math.max(.8, best - room));
  // scenery with no collider (tree canopies, backdrop buildings, rocks past the fence): looking through a tree is fine,
  // standing inside one isn't. If the camera's spot is in something, hop up over it when that's a short hop, otherwise
  // slide in toward the target until it's out in the open
  if (g.solidMap && solidAt(g, out.x, out.y, out.z, 1)) {
    const top = topAt(g, out.x, out.z) + 1.4;
    if (top - out.y < 5 && !solidAt(g, out.x, top, out.z, 1)) out.y = top;
    else {
      d.subVectors(from, out); const l2 = d.length(); d.divideScalar(l2 || 1);
      for (let t = .35; t < l2 - .8; t += .35) if (!solidAt(g, out.x + d.x * t, out.y + d.y * t, out.z + d.z * t, 1)) { out.addScaledVector(d, Math.min(l2 - .8, t + .3)); break; }
    }
  }
  return out;
}

// test hook: is this point inside scenery? Casts six rays and counts back faces hit first (outlines included).
export function camInside(g, p, far = 60) {
  const rc = new THREE.Raycaster(); rc.far = far; let back = 0;
  const list = []; g.S.traverse(o => { if (!o.isMesh || !o.visible || o.isInstancedMesh || o.userData.truck) return; const m = o.material; if (Array.isArray(m) || m.transparent || m.opacity < 1) return; o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() > 300) return; list.push(o); });
  const saved = list.map(o => o.material.side), saveRc = list.map(o => o.raycast);
  list.forEach(o => { o.material.side = THREE.DoubleSide; if (o.userData.outline) o.raycast = THREE.Mesh.prototype.raycast; });
  const hits = [];
  for (const dir of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    rc.set(p, new THREE.Vector3(...dir)); const h = rc.intersectObjects(list, false)[0];
    if (h && h.face) { const n = h.face.normal.clone().transformDirection(h.object.matrixWorld); if (n.dot(rc.ray.direction) > 0) { back++; hits.push(h.object.name || h.object.geometry.type || '?'); } }
  }
  list.forEach((o, i) => { o.material.side = saved[i]; o.raycast = saveRc[i]; });
  const ground = p.y < g.heightAt(p.x, p.z) + .1;
  return { inside: back >= 5 || ground, back, ground, hits };
}

// ---------- the solid map ----------
// Lots of scenery has no collider (backdrop buildings, tree canopies, awnings, rocks past the fence), so the physics
// ray alone still let the camera into things. At match start the level is drawn twice from straight above and
// straight below into a small height map: per cell, the lowest and highest solid surface. A point between them
// counts as inside. The map is opened (eroded) by a cell or two so lamp posts, poles and thin fences don't yank the camera.
const SOLID_VS = `varying float vy;
void main() {
  vec4 wp = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp; vy = wp.y; gl_Position = projectionMatrix * viewMatrix * wp;
}`;
// height packed into RGB 8-bit: 24 bits over [-64, 192) m
const SOLID_FS = `varying float vy;
void main() { float h = clamp((vy + 64.0) / 256.0, 0.0, 0.99999); vec3 e = fract(h * vec3(1.0, 255.0, 65025.0)); e.xy -= e.yz / 255.0; gl_FragColor = vec4(e, 1.0); }`;
export function buildSolidMap(g, R, { margin = 40, maxRes = 1024 } = {}) {
  const B = g.bounds, ex = B.x + margin, ez = B.z + margin, cell = Math.max(.4, 2 * Math.max(ex, ez) / maxRes);
  const nx = Math.ceil(2 * ex / cell), nz = Math.ceil(2 * ez / cell);
  const rt = new THREE.WebGLRenderTarget(nx, nz, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({ vertexShader: SOLID_VS, fragmentShader: SOLID_FS, side: THREE.DoubleSide });
  // hide what isn't scenery: trucks, flat ground and decals, see-through stuff, particles, the sky
  const hidden = [], trucks = new Set(g.trucks.map(t => t.m.root)), bb = new THREE.Box3(), sz = new THREE.Vector3();
  g.S.updateMatrixWorld(true);
  g.S.traverse(o => {
    if (!o.visible) return;
    let hide = trucks.has(o) || o.isPoints || o.isLine || o.isSprite || o.isBatchedMesh || o.userData.ground || o.userData.camThrough;
    if (!hide && o.isMesh) {
      const m = o.material;
      if (Array.isArray(m) ? m.some(x => x.transparent) : (m.transparent || m.opacity < 1 || m.depthWrite === false || m.colorWrite === false)) hide = true;
      else if (o.isInstancedMesh) { o.computeBoundingBox(); bb.copy(o.boundingBox).applyMatrix4(o.matrixWorld).getSize(sz); if (sz.y < .35) hide = true; } // grass and clutter
      else { o.geometry.boundingBox || o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getSize(sz); if (sz.y < .35 || sz.x > 400 || sz.z > 400) hide = true; }
    }
    if (hide) { o.visible = false; hidden.push(o); }
  });
  const cam = new THREE.OrthographicCamera(-ex, ex, ez, -ez, .1, 600); cam.layers.set(0);
  const buf = new Uint8Array(nx * nz * 4), read = () => { R.readRenderTargetPixels(rt, 0, 0, nx, nz, buf); const h = new Float32Array(nx * nz); for (let i = 0; i < nx * nz; i++) { const r = buf[i * 4], gg = buf[i * 4 + 1], b = buf[i * 4 + 2]; h[i] = buf[i * 4 + 3] > 127 ? (r / 255 + gg / 65025 + b / 16581375) * 256 - 64 : NaN; } return h; };
  const prev = { o: g.S.overrideMaterial, bg: g.S.background, fog: g.S.fog, rt: R.getRenderTarget(), cc: R.getClearColor(new THREE.Color()), ca: R.getClearAlpha(), as: R.autoClear };
  g.S.overrideMaterial = mat; g.S.background = null; g.S.fog = null; R.setClearColor(0, 0); R.autoClear = true; R.setRenderTarget(rt);
  // from above: the nearest surface is the top. Image row 0 is the bottom of the view (+z with up = -z)
  cam.position.set(0, 300, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); R.render(g.S, cam); const top = read();
  cam.position.set(0, -300, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); R.render(g.S, cam); const bot = read();
  R.setRenderTarget(prev.rt); R.setClearColor(prev.cc, prev.ca); R.autoClear = prev.as; g.S.overrideMaterial = prev.o; g.S.background = prev.bg; g.S.fog = prev.fog;
  for (const o of hidden) o.visible = true;
  rt.dispose(); mat.dispose();
  // pixel (i, j): from above, x runs left to right, image row j=0 is z = +ez; from below the picture is mirrored in x
  const T = new Float32Array(nx * nz), Bo = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; T[k] = top[k]; Bo[k] = bot[j * nx + (nx - 1 - i)]; }
  // open the map: keep a cell solid only if its neighbourhood is (kills poles, posts, wires, single trees' trunks)
  const er = Math.max(1, Math.round(.6 / cell)), T2 = new Float32Array(nx * nz), B2 = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let t = Infinity, b = -Infinity;
    for (let dj = -er; dj <= er && t > -Infinity; dj++) for (let di = -er; di <= er; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const k = jj * nx + ii, tv = T[k], bv = Bo[k]; if (tv !== tv || bv !== bv) { t = -Infinity; break; } t = Math.min(t, tv); b = Math.max(b, bv); }
    T2[j * nx + i] = t; B2[j * nx + i] = b;
  }
  // ...then grow what's left back out (an "opening"), so tree crowns and roofs keep their real size and peaks
  const T3 = new Float32Array(nx * nz).fill(-Infinity), B3 = new Float32Array(nx * nz).fill(Infinity);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (!(T2[j * nx + i] > -1e9)) continue;
    for (let dj = -er; dj <= er; dj++) for (let di = -er; di <= er; di++) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue; const k = jj * nx + ii; if (!(T[k] > -1e9)) continue; T3[k] = Math.max(T3[k], T[k]); B3[k] = Math.min(B3[k], Bo[k]); }
  }
  // floors you can drive between (the mall's garage): one lowest and one highest surface can't describe a room, so a level says
  // above which height such a building counts as open; its slabs and walls still stop the camera through their colliders
  for (const o of g.openAbove || []) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = (i + .5) * cell - ex, z = ez - (j + .5) * cell; if (x > o.x0 - cell && x < o.x1 + cell && z > o.z0 - cell && z < o.z1 + cell) T3[j * nx + i] = Math.min(T3[j * nx + i], typeof o.y === 'function' ? o.y(x, z) : o.y); }
  g.solidMap = { ex, ez, cell, nx, nz, T: T3, B: B3 };
  return g.solidMap;
}
// highest solid surface in the cell under (x, z) (-Infinity where there's nothing)
export function topAt(g, x, z) {
  const M = g.solidMap; if (!M) return -Infinity;
  const i = Math.floor((x + M.ex) / M.cell), j = Math.floor((M.ez - z) / M.cell);
  if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return -Infinity;
  const t = M.T[j * M.nx + i]; return t > -1e9 ? t : -Infinity;
}
// is (x, y, z) inside solid scenery, give or take pad metres
export function solidAt(g, x, y, z, pad = .5) {
  const M = g.solidMap; if (!M) return false;
  const i = Math.floor((x + M.ex) / M.cell), j = Math.floor((M.ez - z) / M.cell);
  if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) return false;
  const k = j * M.nx + i, t = M.T[k]; if (!(t > -1e9)) return false;
  return y < t + pad && y > M.B[k] - pad;
}
