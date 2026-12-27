// Tyre marks and torn-up ground.
//
// Every wheel that slides, locks, spins or (on soft ground) just rolls leaves a strip of quads behind it: black rubber
// on blacktop and concrete, dark gouged ruts on dirt, torn turf on grass, packed grey-blue tread in snow. All of them,
// for every truck, are one InstancedMesh (one draw call): a ring buffer whose oldest marks fade out as new ones are laid.
//
// What's under a tyre is read off the level's own painted ground: `surfaceSampler` (built before the level is welded)
// finds the big ground meshes, works out how each one's texture maps to world x/z, and keeps a small copy of the
// pixels. A wheel asks for the colour under it and gets back a kind (hard / grass / dirt / sand / snow) and that colour,
// so a rut on the rally's red-brown duff is darker red-brown and one in a sandy lot is darker sand. Tread marks
// conform to the terrain (the exact triangle the ground mesh draws there, not the physics approximation).
import * as THREE from 'three';
import { toon } from './kit.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const STEP = .42; // metres per mark segment: one tread period, so the pattern never stretches

// ---------------- what's under the tyre ----------------
function imageOf(tex, cache) {
  if (!tex?.image) return null; if (cache.has(tex)) return cache.get(tex);
  let out = null;
  try {
    const im = tex.image, iw = im.width || im.videoWidth, ih = im.height || im.videoHeight;
    if (iw && ih) {
      const k = Math.min(1, 384 / Math.max(iw, ih)), w = Math.max(1, Math.round(iw * k)), h = Math.max(1, Math.round(ih * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
      if (im.data && !im.getContext) out = null; // a DataTexture: not painted ground
      else { x.drawImage(im, 0, 0, w, h); out = { w, h, d: x.getImageData(0, 0, w, h).data }; }
    }
  } catch (e) { out = null; }
  if (out) { // the texture's average, for points the uv fit can't place
    let r = 0, g = 0, b = 0; const n = out.w * out.h; for (let i = 0; i < n; i++) { r += out.d[i * 4]; g += out.d[i * 4 + 1]; b += out.d[i * 4 + 2]; }
    out.avg = [r / n / 255, g / n / 255, b / n / 255];
  }
  cache.set(tex, out); return out;
}
// least-squares fit of u and v as affine functions of world x, z over the mesh's vertices. null if the texture isn't laid flat
function fitUV(mesh) {
  const g = mesh.geometry, P = g.attributes.position, U = g.attributes.uv; if (!P || !U) return null;
  const n = P.count, step = Math.max(1, Math.floor(n / 400)), v = new THREE.Vector3();
  let sxx = 0, sxz = 0, szz = 0, sx = 0, sz = 0, sn = 0, sux = 0, suz = 0, su = 0, svx = 0, svz = 0, sv = 0; const pts = [];
  for (let i = 0; i < n; i += step) {
    v.fromBufferAttribute(P, i).applyMatrix4(mesh.matrixWorld); const u = U.getX(i), w = U.getY(i);
    pts.push([v.x, v.z, u, w]); sxx += v.x * v.x; sxz += v.x * v.z; szz += v.z * v.z; sx += v.x; sz += v.z; sn++;
    sux += u * v.x; suz += u * v.z; su += u; svx += w * v.x; svz += w * v.z; sv += w;
  }
  const M = new THREE.Matrix3().set(sxx, sxz, sx, sxz, szz, sz, sx, sz, sn); if (Math.abs(M.determinant()) < 1e-6) return null;
  const I = M.clone().invert(), a = new THREE.Vector3(sux, suz, su).applyMatrix3(I), b = new THREE.Vector3(svx, svz, sv).applyMatrix3(I);
  for (const [x, z, u, w] of pts) if (Math.abs(a.x * x + a.y * z + a.z - u) > .01 || Math.abs(b.x * x + b.y * z + b.z - w) > .01) return null;
  return [a.x, a.y, a.z, b.x, b.y, b.z];
}
const _c = new THREE.Color(), _ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0), 0, 2.5);
function classify(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), s = mx > 0 ? (mx - mn) / mx : 0;
  if (mx > .7 && s < .16) return 'snow';
  if (s < .2 || mx < .12 || s > .66) return 'hard'; // greys, and saturated paint or rubber (a running track) that no soil comes close to
  let h = 0; const d = mx - mn || 1;
  if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  h *= 60; if (h < 0) h += 360;
  if (h >= 62 && h <= 170) return 'grass';
  if (h >= 8 && h < 62) return mx > .6 && s < .55 ? 'sand' : 'dirt';
  return 'hard';
}
export function surfaceSampler(g) {
  const cache = new Map(), list = [], veils = [], box = new THREE.Box3(), size = new THREE.Vector3(), T = g.terrain;
  g.S.updateMatrixWorld(true);
  g.S.traverse(m => {
    if (!m.isMesh || m.isInstancedMesh || !m.receiveShadow || !m.material || Array.isArray(m.material) || m.userData.water || m.userData.backdrop) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld); box.getSize(size);
    if (m.material.transparent) { // a big see-through sheet over the lawn with the paths, plazas and streets painted on it (campus, park): what it paints wins
      if (m.material.map && size.x * size.z > 2000) { const img = imageOf(m.material.map, cache), uv = img && fitUV(m); if (uv) veils.push({ img, uv, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, y: T && m.geometry === T.mesh.geometry ? null : box.max.y }); } return; }
    const terrain = T && m === T.mesh; if (!terrain && (Math.max(size.x, size.z) < 3 || Math.min(size.x, size.z) < .6 || size.y > .8)) return; // paths and kerbs count too
    const mat = m.material, img = imageOf(mat.map, cache), uv = img ? fitUV(m) : null;
    if (mat.userData.sheet) { const im = imageOf(mat.userData.sheet, cache); if (im && uv) veils.push({ img: im, uv, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, y: null }); } // painted into the ground's own shader (campus)
    if (mat.map) mat.map.updateMatrix();
    list.push({ m, terrain, x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z, y: box.max.y, img, uv, tm: mat.map ? mat.map.matrix.clone() : null, flipY: mat.map?.flipY !== false,
      tris: (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3,
      rep: mat.map ? mat.map.wrapS === THREE.RepeatWrapping : false, col: mat.color.clone().convertLinearToSRGB(), area: size.x * size.z });
  });
  list.sort((a, b) => a.area - b.area); // smaller meshes (roads, lots) win over the floor they sit on
  const surface = level => level.surface === 'asphalt' || level.surface === 'concrete' ? 'hard' : level.surface === 'snow' || level.surface === 'ice' ? 'snow' : 'dirt';
  const fallback = { kind: g.level?.id === 'lake' ? 'snow' : 'hard', r: .4, g: .4, b: .4 };
  const out = { kind: 'hard', r: 0, g: 0, b: 0 }, uvv = new THREE.Vector3();
  // exact height of the ground mesh where three draws it (PlaneGeometry splits each cell from (i, j+1) to (i+1, j))
  const terrainY = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - T.x0) / T.es, 0, T.nx - 1e-4), fz = THREE.MathUtils.clamp((z - T.z0) / T.es, 0, T.nz - 1e-4), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, G = T.grid, N = T.nz + 1;
    const a = G[i * N + j], b = G[i * N + j + 1], c = G[(i + 1) * N + j + 1], d = G[(i + 1) * N + j];
    return u + v < 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
  };
  const sample = (x, z, y) => {
    let best = null;
    for (const s of list) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const sy = s.terrain ? terrainY(x, z) : s.y; if (Math.abs(sy - y) > .45) continue;
      // a path or lot that runs at an angle fills only part of its box: check the point is really on it
      if (!s.terrain && s.tris < 3000 && (s.x1 - s.x0) * (s.z1 - s.z0) < 40000) { _ray.ray.origin.set(x, s.y + 1, z); if (!_ray.intersectObject(s.m, false).length) continue; }
      best = s; out.y = sy; break;
    }
    if (!best) { Object.assign(out, fallback); out.y = y; out.kind = g.level ? (g.terrain ? surface(g.level) : fallback.kind) : 'hard'; return out; }
    let r = best.col.r, gg = best.col.g, b = best.col.b;
    if (best.img) {
      const I = best.img;
      if (best.uv) {
        const q = best.uv; uvv.set(q[0] * x + q[1] * z + q[2], q[3] * x + q[4] * z + q[5], 1); if (best.tm) uvv.applyMatrix3(best.tm);
        let u = uvv.x, v = uvv.y; if (best.rep) { u -= Math.floor(u); v -= Math.floor(v); } else { u = Math.min(1, Math.max(0, u)); v = Math.min(1, Math.max(0, v)); }
        const px = Math.min(I.w - 1, u * I.w | 0), py = Math.min(I.h - 1, (best.flipY ? 1 - v : v) * I.h | 0), k = (py * I.w + px) * 4;
        r *= I.d[k] / 255; gg *= I.d[k + 1] / 255; b *= I.d[k + 2] / 255;
      } else { r *= I.avg[0]; gg *= I.avg[1]; b *= I.avg[2]; }
    }
    for (const s of veils) {
      if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1 || (s.y != null && Math.abs(s.y - out.y) > .3)) continue;
      const q = s.uv, I = s.img, u = q[0] * x + q[1] * z + q[2], v = 1 - (q[3] * x + q[4] * z + q[5]); if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const k = ((v * I.h | 0) * I.w + (u * I.w | 0)) * 4, a = I.d[k + 3] / 255; r += (I.d[k] / 255 - r) * a; gg += (I.d[k + 1] / 255 - gg) * a; b += (I.d[k + 2] / 255 - b) * a;
    }
    out.r = r; out.g = gg; out.b = b; out.kind = classify(r, gg, b);
    if (g.level?.id === 'lake' && out.kind === 'hard' && r + gg + b > 1.5) out.kind = 'snow'; // blue-grey ice still takes a print
    return out;
  };
  return { sample, list };
}

// ---------------- the marks ----------------
let markTex = null;
export function markTexture() {
  if (markTex) return markTex;
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.clearRect(0, 0, W, H);
  // left half: a rubber smear. Soft edges, a few darker streaks running along it where the tread blocks were
  const hw = W / 2;
  for (let i = 0; i < hw; i++) {
    const t = i / (hw - 1), edge = Math.min(1, Math.min(t, 1 - t) / .18), streak = .72 + .28 * Math.abs(Math.sin(t * 23 + Math.sin(t * 7) * 2));
    x.fillStyle = `rgba(255,255,255,${(edge * edge * (3 - 2 * edge) * streak).toFixed(3)})`; x.fillRect(i, 0, 1, H);
  }
  // right half: a tread print. Chevron blocks two per period, a pressed-down groove between, crisp-ish edges
  const id = x.getImageData(hw, 0, hw, H), d = id.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < hw; i++) {
    const u = i / (hw - 1), v = j / H, a = Math.abs(u - .5) * 2, edge = Math.min(1, (1 - a) / .14);
    const ph = (v * 2 + a * .55) % 1, block = ph < .55 ? 1 : .55, rib = Math.abs(u - .5) < .05 ? .7 : 1;
    const al = Math.max(0, edge) * (.55 + .45 * block) * rib, k = (j * hw + i) * 4;
    d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(255 * Math.min(1, al));
  }
  x.putImageData(id, hw, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapT = THREE.RepeatWrapping; return (markTex = t);
}

const SOIL = new THREE.Color('#3a2818');
const KINDS = { // rolling: how strong a mark plain rolling leaves (0 = only when sliding); dark: how much darker than the ground
  hard: { rolling: 0, width: .85 }, grass: { rolling: .2, width: 1.05 }, dirt: { rolling: .26, width: 1.1 }, sand: { rolling: .3, width: 1.15 }, snow: { rolling: .45, width: 1.15 },
};

export class TyreMarks {
  constructor(g, sampler, quality = 1) {
    this.g = g; this.sampler = sampler;
    this.max = Math.round(quality >= 1 ? 8000 : quality > .5 ? 4500 : 2000); this.n = 0; this.particles = quality > .5;
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = toon('#fff', { map: markTexture() }); mat.transparent = true; mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -3;
    const head = this.head = { value: 0 }, maxU = { value: this.max };
    mat.onBeforeCompile = sh => {
      sh.uniforms.uHead = head; sh.uniforms.uMax = maxU;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 iMark; varying float vMarkA; uniform float uHead; uniform float uMax;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = vMapUv.x * 0.5 + iMark.y * 0.5;\nfloat mAge = (uHead - iMark.z) / uMax; vMarkA = iMark.x * (1.0 - smoothstep(0.8, 1.0, mAge));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMarkA;')
        .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= vMarkA;');
    };
    mat.customProgramCacheKey = () => 'tyremarks'; mat.userData.noBake = true; mat.userData.noWear = true;
    const im = this.mesh = new THREE.InstancedMesh(geo, mat, this.max);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.mark = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iMark', this.mark);
    im.count = 0; im.frustumCulled = false; im.receiveShadow = true; im.castShadow = false; im.renderOrder = 1; im.userData.camThrough = true; im.userData.noCull = true; im.name = 'tyremarks';
    g.S.add(im);
    this.lo = Infinity; this.hi = -1;
    this.M = new THREE.Matrix4(); this.X = new THREE.Vector3(); this.Y = new THREE.Vector3(); this.Z = new THREE.Vector3(); this.P = new THREE.Vector3();
  }
  // one segment from a to b (world), lying on normal n
  lay(a, b, n, width, color, alpha, tread) {
    const i = this.n % this.max, len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); if (len < .05) return;
    const { M, X, Y, Z, P } = this;
    Y.copy(n); Z.set(b.x - a.x, b.y - a.y, b.z - a.z).multiplyScalar(1 / len); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z).normalize();
    P.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).addScaledVector(Y, .025);
    M.makeBasis(X.multiplyScalar(width), Y, Z.multiplyScalar(len + .04)); M.setPosition(P);
    this.mesh.setMatrixAt(i, M); this.mesh.instanceColor.setXYZ(i, color.r, color.g, color.b); this.mark.setXYZ(i, Math.min(1, alpha), tread ? 1 : 0, this.n);
    this.n++; this.mesh.count = Math.min(this.n, this.max); this.head.value = this.n;
    if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i;
  }
  flush() {
    if (this.hi < 0) return;
    const lo = this.lo, n = this.hi - lo + 1, im = this.mesh;
    for (const [attr, w] of [[im.instanceMatrix, 16], [im.instanceColor, 3], [this.mark, 3]]) { attr.clearUpdateRanges(); attr.addUpdateRange(lo * w, n * w); attr.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1;
  }
  update(dt) {
    const g = this.g, fx = g.fx, busy = (fx.budget || 5200) < 2000;
    for (const t of g.trucks) {
      if (!t.body || !t.vehicle) continue;
      const S = t._marks || (t._marks = [0, 1, 2, 3].map(() => ({ on: false, a: new THREE.Vector3(), acc: 0 })));
      if (t.dead) { for (const s of S) s.on = false; continue; }
      const b = t.body, q = b.quaternion, vel = b.velocity, sp = Math.hypot(vel.x, vel.z);
      const fwd = q.vmult(F), fwdSp = fwd.x * vel.x + fwd.z * vel.z, braking = (t.throttle || 0) * fwdSp < -2 && Math.abs(fwdSp) > 5, burn = (t.spinT || 0) > .35;
      // wet and muddy prints: out of the creek, a puddle or a bog, the tyres print their tread on whatever comes next,
      // fading over the next stretch of road
      const pr = t._prints || (t._prints = { wet: 0, mud: 0, x: b.position.x, z: b.position.z }), moved = Math.min(5, Math.hypot(b.position.x - pr.x, b.position.z - pr.z)); pr.x = b.position.x; pr.z = b.position.z;
      if (g.waterAt?.(pr.x, pr.z) != null || (g.puddles && g.inPuddle(pr.x, pr.z))) pr.wet = 1; else pr.wet = Math.max(0, pr.wet - moved / 18);
      pr.mud = (t.mud || 0) > .15 ? Math.max(pr.mud - moved / 40, Math.min(1, (t.mudWet || 0) * 1.2)) : Math.max(0, pr.mud - moved / 40);
      for (let i = 0; i < 4; i++) {
        const s = S[i], wi = t.vehicle.wheelInfos[i];
        if (t.wheelLost?.[i]) { this.scrape(t, i, s, sp); continue; }
        if (!t.grounded?.[i] || (wi.raycastResult.body && wi.raycastResult.body.type === 1 && wi.raycastResult.body.mass > 0)) { s.on = false; continue; }
        const hp = wi.raycastResult.hitPointWorld, hn = wi.raycastResult.hitNormalWorld;
        // slide across the tyre: the contact's velocity against the wheel's own sideways axis (fronts steer)
        const st = i < 2 ? (t.steer || 0) : 0, cs = Math.cos(st), sn = Math.sin(st), fx_ = fwd.x * cs + fwd.z * sn, fz_ = -fwd.x * sn + fwd.z * cs;
        const lat = Math.abs(vel.x * fz_ - vel.z * fx_) - Math.abs(b.angularVelocity.y) * .4;
        let slip = Math.max(0, Math.min(1, (lat - 1.1) / 3.6));
        // cornering loads the tyres: hard turns at speed scrub a mark even before the truck really slides (Pat: more in turns, less straight)
        const corner = Math.min(1, Math.abs(b.angularVelocity.y) * sp / 13); if (i >= 2 || Math.abs(t.steer || 0) > .25) slip = Math.max(slip, (corner - .15) * .85);
        if (t.drifting && i >= 2) slip = Math.max(slip, .85);
        if (burn && i >= 2) slip = 1;
        if (braking) slip = Math.max(slip, Math.min(1, (Math.abs(fwdSp) - 5) / 8) * .8);
        if (wi.skidInfo < .85) slip = Math.max(slip, (1 - wi.skidInfo) * 1.2);
        const surf = this.sampler.sample(hp.x, hp.z, hp.y), K = KINDS[surf.kind] || KINDS.hard;
        const print = Math.max(pr.wet * .75, pr.mud), front = i < 2 && Math.abs(t.steer || 0) < .25; // driving straight the fronts' prints lie under the rears'
        const roll = front ? 0 : Math.max(K.rolling, print) * Math.min(1, sp / 4), str = Math.max(roll, slip);
        if (str < .12 || (sp < .6 && !burn)) { s.on = false; continue; }
        const y = Math.max(hp.y, surf.y ?? hp.y);
        if (!s.on) { s.on = true; s.a.set(hp.x, y, hp.z); continue; }
        const dx = hp.x - s.a.x, dz = hp.z - s.a.z, d = Math.hypot(dx, dz);
        if (d > 3) { s.a.set(hp.x, y, hp.z); continue; } // teleported, respawned, landed a jump
        if (d < STEP && !(burn && i >= 2)) continue;
        // a burnout in one spot keeps darkening the same patch
        const end = d < STEP ? s.a.clone().set(hp.x + fwd.x * .2, y, hp.z + fwd.z * .2) : _b.set(hp.x, y, hp.z);
        const col = _col, width = Math.min(.6, Math.max(.32, wi.radius * .75)) * K.width;
        let alpha, tread = surf.kind !== 'hard';
        if (surf.kind === 'hard' && print > .05 && slip < .35) { // a wet or muddy tread print
          if (pr.mud >= pr.wet * .75) col.setRGB(.11, .07, .035); else { _c.setRGB(surf.r, surf.g, surf.b).convertSRGBToLinear(); col.copy(_c).multiplyScalar(.42); }
          alpha = .2 + print * .5; tread = true;
        } else if (surf.kind === 'hard') { col.setRGB(.045, .04, .038); alpha = .25 + slip * .55; }
        else {
          _c.setRGB(surf.r, surf.g, surf.b).convertSRGBToLinear();
          if (surf.kind === 'grass') col.copy(_c).lerp(SOIL, .6 + slip * .25).multiplyScalar(.85);
          else if (surf.kind === 'snow') col.copy(_c).multiply(_snow).multiplyScalar(.82 - slip * .12);
          else col.copy(_c).multiplyScalar(surf.kind === 'sand' ? .62 - slip * .1 : .5 - slip * .12);
          alpha = .2 + roll * .45 + slip * .6; if (slip > .5 && surf.kind !== 'snow') tread = false; // a wheelspin smears the tread out
        }
        _n.set(hn.x, hn.y, hn.z); if (_n.y < .3) _n.set(0, 1, 0);
        this.lay(s.a, end, _n, width, col, alpha, tread);
        s.a.copy(end);
        // torn-up ground: turf, clods and powder thrown off a tyre that's digging in
        if (this.particles && surf.kind !== 'hard' && (slip > .3 || (sp > 9 && Math.random() < .25)) && !busy) this.kick(surf, hp, vel, fwd, slip, sp);
        if (surf.kind !== 'hard' && g.trample) g.trample(hp.x, hp.z, width * .9);
      }
    }
    this.flush();
  }
  // a wheel that's come off: the bare axle drags a bright scratch through blacktop, a gouge through soft ground
  scrape(t, i, s, sp) {
    const st = s.sc || (s.sc = { on: false, a: new THREE.Vector3() });
    if (t.contacts < 2 || sp < 1.2 || t.up().y < .5) { st.on = false; return; }
    const w = t.m.wheels[i]; if (!w) return;
    const at = t.m.root.localToWorld(_b.copy(w.pos).setY(-.55)), gy = this.g.heightAt(at.x, at.z), surf = this.sampler.sample(at.x, at.z, gy), y = surf.y ?? gy;
    if (at.y - y > .5) { st.on = false; return; }
    if (!st.on) { st.on = true; st.a.set(at.x, y, at.z); return; }
    const d = Math.hypot(at.x - st.a.x, at.z - st.a.z); if (d > 3) { st.a.set(at.x, y, at.z); return; } if (d < STEP) return;
    const end = _e.set(at.x, y, at.z);
    if (surf.kind === 'hard') { _col.setRGB(.62, .6, .56); this.lay(st.a, end, _up, .09, _col, .6, false); }
    else { _c.setRGB(surf.r, surf.g, surf.b).convertSRGBToLinear(); _col.copy(_c).multiplyScalar(.4); this.lay(st.a, end, _up, .2, _col, .8, false); }
    st.a.copy(end);
  }
  kick(surf, hp, vel, fwd, slip, sp) {
    const fx = this.g.fx, back = V(-vel.x * .25 - fwd.x * (2 + slip * 3), 0, -vel.z * .25 - fwd.z * (2 + slip * 3));
    const at = V(hp.x, hp.y + .08, hp.z), n = 1 + (slip > .6 ? 1 : 0);
    if (surf.kind === 'grass') {
      for (let k = 0; k < n; k++) fx.chip(at, V(back.x + rnd(-1.5, 1.5), rnd(2, 4 + slip * 3), back.z + rnd(-1.5, 1.5)), Math.random() < .55 ? pick(TURF) : pick(SOILS), { size: rnd(.5, .9), flutter: .35, life: 3 });
    } else if (surf.kind === 'snow') {
      fx.emit('dust', at, { vel: V(back.x + rnd(-1, 1), rnd(1.5, 3.5), back.z + rnd(-1, 1)), size: .35, grow: 1.6, life: .9, tint: '#f2f6fc', opacity: .55 });
      if (Math.random() < .5) fx.chip(at, V(back.x + rnd(-1, 1), rnd(2, 4), back.z + rnd(-1, 1)), '#eef3fa', { size: rnd(.6, 1), life: 2 });
    } else {
      const c = '#' + _c.setRGB(surf.r * .7, surf.g * .7, surf.b * .7).getHexString();
      for (let k = 0; k < n; k++) fx.chip(at, V(back.x + rnd(-1.5, 1.5), rnd(2, 4.5 + slip * 2), back.z + rnd(-1.5, 1.5)), c, { size: rnd(.5, 1), life: 2.5 });
    }
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); } // the print texture is shared by every match
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = a => a[Math.floor(Math.random() * a.length)];
const TURF = ['#4f7a2c', '#5e8a34', '#6a9a3a', '#3f6424'], SOILS = ['#3e2a1a', '#4a3420', '#2e2014'];
const F = { x: 0, y: 0, z: 1 }; // cannon's vmult takes anything with x, y, z
const _b = new THREE.Vector3(), _e = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3(), _col = new THREE.Color(), _snow = new THREE.Color(.84, .87, .93);
