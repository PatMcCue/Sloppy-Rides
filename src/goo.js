// Food that sticks. Sauce, cola, cheese and syrup land on a truck, hang there in thick glossy blobs, slide down its
// sides, drip off the skirts and stay until rain, a creek or a burst hydrant washes them off.
//
// How it works: each messy truck gets one 512x256 tile in a texture array, its body unfolded into five faces (left, right,
// roof, front, back) at 36 pixels a metre. A pixel is the food's colour and how thick it lies. Hits paint into it here on the
// CPU (small soft dabs that add up), and only the rectangle that changed goes to the graphics card. The truck's own
// materials (surface.js, in the variant marked `userData.goo`) look themselves up in it by where they are on the truck,
// cut the thickness at a level so that dabs merge like liquid, and raise and gloss it on the top graphics rung (rich.js).
// A clean truck has no tile and skips all of it. Because the tile belongs to the truck and not to a material, every
// piece stays in its batch (truckbatch.js carries the tile number in the alpha of the piece's colour).
//
//   game.goo.splash(truck, atWorld, dirWorld, 'sauce', power)   one hit
//   game.goo.burst(atWorld, 'cheese', radius, power, except)    everyone near something that burst
// High: blobs run, stretch into drips off the skirts and fall. Medium: the same stains, already run, standing still.
// Low (phones): none, and `game.goo` is null.
import * as THREE from 'three';
import { rich } from './rich.js';

export const W = 512, H = 256, PX = 36, SLOTS = 12;
// colour, thickest it gets, how fast it runs, how much one hit leaves, how long a string it hangs in (m)
export const FOOD = {
  sauce:   ['#b82a0c', 1, .8, 1, .16],
  salsa:   ['#c23a10', .9, 1, 1, .12],
  verde:   ['#5c8a1e', .9, 1, 1, .12],
  cola:    ['#3b1705', .55, 2.2, .7, .06],
  cheese:  ['#ffac1c', 1, .32, 1.15, .42],
  syrup:   ['#9a4a0c', .8, .55, 1, .34],
  soup:    ['#d8481a', .7, 1.6, .9, .1],
  mustard: ['#e2b007', 1, .35, .9, .2],
  ketchup: ['#c0140a', .9, .5, .6, .14],
  butter:  ['#ffdc78', .7, .7, .7, .1],
};
// what a weapon leaves on whoever it hits; signature moves go by driver
const SHOT = { meatball: ['sauce', 1], waffle: ['syrup', .75], harpoon: ['mustard', .7], fry: ['ketchup', .16], shotgun: ['salsa', .14], melt: ['cheese', 1.2], press: ['cheese', .9] };
const BLAST = { rocket: ['salsa', .9], popper: ['cheese', 1.3], mortar: ['butter', .6], soup: ['soup', 1.3] };
const SIG = { jefe: ['verde', 1], brunch: ['syrup', 1.4], wurst: ['mustard', 1.4], kernel: ['butter', .6], cheddar: ['cheese', 1.6] };

export const gooU = { map: { value: null }, m: { value: Array.from({ length: SLOTS }, () => new THREE.Matrix4()) }, rich };

// faces: [x0, y0, w, h, axis across, axis up, facing axis, facing sign]; axes 0 x, 1 y, 2 z
const F = [[0, 0, 256, 128, 2, 1, 0, 1], [0, 128, 256, 128, 2, 1, 0, -1], [256, 0, 256, 128, 2, 0, 1, 1], [256, 128, 128, 128, 0, 1, 2, 1], [384, 128, 128, 128, 0, 1, 2, -1]];
const LEFT = 0, RIGHT = 1, TOP = 2, FRONT = 3, BACK = 4;
const rnd = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), _box = new THREE.Box2(), _at = new THREE.Vector3();
const INK = {}; for (const [k, f] of Object.entries(FOOD)) { const h = parseInt(f[0].slice(1), 16); INK[k] = [h >> 16, h >> 8 & 255, h & 255]; }
const NOISE = Float32Array.from({ length: 1021 }, () => .45 + Math.random() * 1.1);

// ---------- the shader's half (surface.js puts these in) ----------
export const GOO_VERT = {
  pars: `
    uniform mat4 gooM[${SLOTS}]; uniform float gooSlot; varying vec3 vGooP; varying vec3 vGooN; varying float vGooS;`,
  // after the piece's matrix (wearM) is known. A batched piece carries its tile in its colour's alpha (1 = none, 2 = the first)
  main: `
    #ifdef USE_BATCHING_COLOR
    vGooS = floor(vColor.a - 0.5); vColor.a = 1.0;
    #else
    vGooS = gooSlot;
    #endif
    vGooP = vec3(0.0); vGooN = vec3(0.0, 1.0, 0.0);
    if (vGooS > 0.5) { mat4 gm = gooM[int(vGooS + 0.5) - 1] * wearM; vGooP = (gm * vec4(transformed, 1.0)).xyz; vGooN = mat3(gm) * objectNormal; }`,
};
const TAP = `
    vec4 gooTap(sampler2DArray map, vec2 p, vec4 r, float layer) { // p in metres on a face, r = the face's rectangle on the tile
      vec2 q = p * ${PX}.0; if (q.x < 0.5 || q.y < 0.5 || q.x > r.z - 0.5 || q.y > r.w - 0.5) return vec4(0.0);
      return textureLod(map, vec3((r.xy + q) / vec2(${W}.0, ${H}.0), layer), 0.0); }
    vec4 gooFine(sampler2DArray map, vec2 p, vec4 r, float layer) { // the same, smoothed over 4x4 pixels (four reads), so blobs stay round up close
      vec2 q = p * ${PX}.0 - 0.5, i = floor(q), f = q - i, f2 = f * f, f3 = f2 * f, a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, d = f3 / 6.0, c = 1.0 - a - b - d;
      vec2 s0 = a + b, s1 = c + d, h0 = (i - 0.5 + b / s0) / ${PX}.0, h1 = (i + 1.5 + d / s1) / ${PX}.0;
      vec4 A = gooTap(map, h0, r, layer), B = gooTap(map, vec2(h1.x, h0.y), r, layer), C = gooTap(map, vec2(h0.x, h1.y), r, layer), D = gooTap(map, h1, r, layer);
      vec4 w = vec4(s0.x * s0.y, s1.x * s0.y, s0.x * s1.y, s1.x * s1.y); float t = A.a * w.x + B.a * w.y + C.a * w.z + D.a * w.w;
      return vec4((A.rgb * A.a * w.x + B.rgb * B.a * w.y + C.rgb * C.a * w.z + D.rgb * D.a * w.w) / max(t, 0.001), t); }`;
const R = i => `vec4(${F[i].slice(0, 4).map(n => n + '.0').join(', ')})`;
export const GOO_FRAG = {
  pars: `
    precision highp sampler2DArray; uniform sampler2DArray gooMap; uniform float gooRich; varying vec3 vGooP; varying vec3 vGooN; varying float vGooS;${TAP}`,
  // after <color_fragment>: gooA = how much of the paint is hidden, gooT = how thick
  colour: `
    float gooA = 0.0, gooT = 0.0; vec3 gooG = vec3(0.0); // gooG: which way it slopes, on the truck
    #define GOO(p, r) (gooRich > 0.5 ? gooFine(gooMap, p, r, gL) : gooTap(gooMap, p, r, gL))
    if (vGooS > 0.5) {
      vec3 gN = normalize(vGooN), gW = pow(abs(gN), vec3(5.0)); gW /= gW.x + gW.y + gW.z; gW *= step(0.06, gW); if (gN.y < 0.0) gW.y = 0.0;
      float gL = floor(vGooS + 0.5) - 1.0, gH = 0.0; vec4 gT; vec3 gC = vec3(0.0);
      if (gW.x > 0.0) { gT = GOO(vGooP.zy, gN.x > 0.0 ? ${R(LEFT)} : ${R(RIGHT)}); gC += gT.rgb * gT.a * gW.x; gH += gT.a * gW.x; }
      if (gW.y > 0.0) { gT = GOO(vGooP.zx, ${R(TOP)}); gC += gT.rgb * gT.a * gW.y; gH += gT.a * gW.y; }
      if (gW.z > 0.0) { gT = GOO(vGooP.xy, gN.z > 0.0 ? ${R(FRONT)} : ${R(BACK)}); gC += gT.rgb * gT.a * gW.z; gH += gT.a * gW.z; }
      if (gH > 0.02) {
        gC /= gH; gC *= gC; // stored brighter than it is (roughly sRGB), to keep the dark foods smooth
        float gE = max(0.035, fwidth(gH) * 0.7), gK = gH + (wC - 0.5) * 0.1;
        float body = smoothstep(0.3 - gE, 0.3 + gE, gK), film = smoothstep(0.08, 0.3, gK) * 0.3; // the blob, and the thin smear round it
        gooT = body * clamp((gH - 0.25) * 1.5, 0.0, 1.0); gooA = max(body * (0.8 + 0.18 * gooT), film);
        diffuseColor.rgb = mix(diffuseColor.rgb, gC * (1.12 - 0.3 * gooT), gooA);
        if (gooRich > 0.5) {
          vec2 gP = gW.y > 0.5 ? vGooP.zx : gW.x > 0.5 ? vGooP.zy : vGooP.xy; vec4 gR = gW.y > 0.5 ? ${R(TOP)} : gW.x > 0.5 ? (gN.x > 0.0 ? ${R(LEFT)} : ${R(RIGHT)}) : gN.z > 0.0 ? ${R(FRONT)} : ${R(BACK)}; const vec2 gO = vec2(1.0 / ${PX}.0, 0.0);
          vec2 gD = vec2(gooTap(gooMap, gP + gO, gR, gL).a - gooTap(gooMap, gP - gO, gR, gL).a, gooTap(gooMap, gP + gO.yx, gR, gL).a - gooTap(gooMap, gP - gO.yx, gR, gL).a) * ${PX / 2}.0 * body;
          gooG = gW.y > 0.5 ? vec3(gD.y, 0.0, gD.x) : gW.x > 0.5 ? vec3(0.0, gD.y, gD.x) : vec3(gD, 0.0);
        }
      }
    }`,
  // after <normal_fragment_maps>: thick food stands up off the panel
  normal: `
    if (gooRich > 0.5 && vGooS > 0.5) {
      vec3 gPx = dFdx(vViewPosition), gPy = dFdy(vViewPosition); vec2 gDh = vec2(dot(gooG, dFdx(vGooP)), dot(gooG, dFdy(vGooP))) * 0.07;
      vec3 gR1 = cross(gPy, normal), gR2 = cross(normal, gPx); float gDet = dot(gPx, gR1) * (gl_FrontFacing ? 1.0 : -1.0);
      vec3 gGr = sign(gDet) * (gDh.x * gR1 + gDh.y * gR2); normal = normalize(mix(normal, normalize(abs(gDet) * normal + gGr), 0.85));
    }`,
  rough: 'roughnessFactor = mix(roughnessFactor, 0.42, gooA);',
  metal: 'metalnessFactor *= 1.0 - gooA;',
  glow: 'totalEmissiveRadiance *= 1.0 - 0.85 * gooA;', // cheese over a headlamp dims it
  // before <opaque_fragment>: the wet shine (a toon ramp has none of its own)
  shine: `
    if (gooRich > 0.5 && gooA > 0.02) {
      vec3 gV = normalize(vViewPosition); float gF = pow(1.0 - clamp(dot(normal, gV), 0.0, 1.0), 3.0);
      vec3 gS = vec3(0.0);
      #if NUM_DIR_LIGHTS > 0
      gS = directLight.color * (pow(clamp(dot(normal, normalize(directLight.direction + gV)), 0.0, 1.0), 90.0) * 0.55 + 0.05 * gF);
      #endif
      outgoingLight += gS * smoothstep(0.25, 0.7, gooA);
    }`,
};

// the inside of the windshield, for the cab view: the same food, seen through the glass (cab.js). uv = metres on the front face
export function gooPane() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { gooMap: gooU.map, layer: { value: -1 }, light: { value: 1 } },
    vertexShader: 'attribute vec3 onFront; varying vec3 vF; void main() { vF = onFront; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray gooMap; uniform float layer; uniform float light; varying vec3 vF;${TAP}
      void main() {
        vec4 t = gooTap(gooMap, vF.xy, ${R(FRONT)}, max(layer, 0.0)); if (layer < 0.0 || t.a < 0.03) discard; float e = max(0.03, fwidth(t.a));
        float body = smoothstep(0.3 - e, 0.3 + e, t.a), film = smoothstep(0.06, 0.3, t.a) * 0.35, thick = clamp((t.a - 0.25) * 1.5, 0.0, 1.0);
        gl_FragColor = vec4(t.rgb * t.rgb * light * (1.05 - 0.5 * thick), max(body * (0.82 + 0.15 * thick), film) * vF.z); // daylight comes through where it's thin
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
}

// ---------- the painting half ----------
export class Goo {
  // drip: blobs run and fall (High); otherwise they're painted already run and stand still
  constructor(g, { drip = true } = {}) {
    this.g = g; this.drip = drip; this.data = new Uint8Array(W * H * 4 * SLOTS); this.slots = []; this.tick = 0;
    const T = this.tex = new THREE.DataArrayTexture(this.data, W, H, SLOTS); T.format = THREE.RGBAFormat; T.minFilter = T.magFilter = THREE.LinearFilter; T.generateMipmaps = false; T.unpackAlignment = 4; T.needsUpdate = true;
    gooU.map.value = T;
    for (let i = 0; i < SLOTS; i++) { const px = this.data.subarray(i * W * H * 4, (i + 1) * W * H * 4), src = new THREE.DataTexture(px, W, H); this.slots.push({ i, px, src, t: null, run: [], full: [0, 0, 0, 0, 0], dirty: F.map(() => null), wash: 0, low: 0, v: null, g: [0, -1, 0] }); }
    // strings hanging off the skirts, one draw for all of them
    const pts = []; for (let k = 0; k <= 10; k++) { const u = k / 10; pts.push(new THREE.Vector2(k === 0 ? 0 : .28 + .72 * Math.exp(-(((u - .2) / .16) ** 2)) + .5 * u ** 6, u - 1)); } pts[1].x *= .8; // a bead at the bottom, a neck, a foot where it holds on
    this.hang = []; const im = this.im = new THREE.InstancedMesh(new THREE.LatheGeometry(pts, 8), new THREE.MeshStandardMaterial({ color: '#fff', roughness: .25, metalness: 0 }), 48);
    im.setColorAt(0, _c.set('#fff')); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0; im.castShadow = false; im.userData.noBake = im.userData.noWear = im.userData.noCull = true; im.raycast = () => {};
    if (drip) g.S.add(im);
  }
  dispose() { this.tex.dispose(); if (gooU.map.value === this.tex) gooU.map.value = null; this.im.geometry.dispose(); this.im.material.dispose(); this.im.dispose(); }
  slotOf(t) { return t.goo && t.goo.t === t ? t.goo.i + 1 : 0; }

  // a truck's tile, made when the first food lands on it
  tile(t) {
    if (t.goo?.t === t) return t.goo;
    let S = this.slots.find(s => !s.t) || this.slots.find(s => s.t.dead) || null; if (!S) return null;
    if (S.t) this.drop(S);
    S.t = t; t.goo = S; const bx = t.m.physics.boxes, lo = [0, 1, 2].map(a => Math.min(...bx.map(([x, y, z, c]) => (a ? a === 1 ? c.y : c.z : c.x) - [x, y, z][a]))), hi = [0, 1, 2].map(a => Math.max(...bx.map(([x, y, z, c]) => (a ? a === 1 ? c.y : c.z : c.x) + [x, y, z][a])));
    S.o = [(lo[0] + hi[0]) / 2 - 64 / PX, lo[1] - .35, (lo[2] + hi[2]) / 2 - 128 / PX]; // the tile's corner, on the truck
    S.boxes = bx.map(([x, y, z, c]) => [c.x - x - S.o[0], c.x + x - S.o[0], c.y - y - S.o[1], c.y + y - S.o[1], c.z - z - S.o[2], c.z + z - S.o[2]]); S.lo = lo.map((v, a) => v - S.o[a]); S.hi = hi.map((v, a) => v - S.o[a]);
    this.owns(S, S.i + 1); return S;
  }
  drop(S) { const t = S.t; if (!t) return; this.owns(S, 0); if (t.goo === S) t.goo = null; S.t = null; S.run.length = 0; S.v = null; S.px.fill(0); for (let f = 0; f < 5; f++) { if (S.full[f]) this.mark(S, f, 0, 0, F[f][2], F[f][3]); S.full[f] = 0; } this.hang = this.hang.filter(h => h.S !== S); }
  // pieces that draw themselves read the tile number from their own material
  owns(S, n) {
    const mats = new Map(); for (const t of [...this.g.trucks, ...this.g.wrecks.map(w => w.truck)]) t.m?.root?.traverse(o => { for (const m of [].concat(o.material || [])) if (m.userData.gooU) mats.set(m, mats.has(m) && mats.get(m) !== t ? null : t); });
    for (const [m, t] of mats) if (t === S.t) m.userData.gooU.value = n; // (one shared by several trucks, like the chrome, stays clean)
  }
  // how high and low the body is at z, and how wide
  span(S, z) { let lo = 9, hi = -9, x0 = 9, x1 = -9; for (const b of S.boxes) if (z >= b[4] - .05 && z <= b[5] + .05) { lo = Math.min(lo, b[2]); hi = Math.max(hi, b[3]); x0 = Math.min(x0, b[0]); x1 = Math.max(x1, b[1]); } return hi < 0 ? null : { lo, hi, x0, x1 }; }
  mark(S, f, x0, y0, x1, y1) { const d = S.dirty[f]; if (d) { d[0] = Math.min(d[0], x0); d[1] = Math.min(d[1], y0); d[2] = Math.max(d[2], x1); d[3] = Math.max(d[3], y1); } else S.dirty[f] = [x0, y0, x1, y1]; }

  // one soft mound of food, r pixels across, on face f at (u, v) metres
  dab(S, f, u, v, r, a, food) {
    const [X, Y, w, h] = F[f], cx = u * PX, cy = v * PX, e = r + 1.5, x0 = Math.max(0, Math.floor(cx - e)), x1 = Math.min(w, Math.ceil(cx + e) + 1), y0 = Math.max(0, Math.floor(cy - e)), y1 = Math.min(h, Math.ceil(cy + e) + 1); if (x0 >= x1 || y0 >= y1) return;
    const c = INK[food], cap = FOOD[food][1] * 255, px = S.px, r2 = r * r, e2 = e * e; S.full[f] = 1;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const dx = x + .5 - cx, dy = y + .5 - cy, d = dx * dx + dy * dy; if (d > e2) continue;
      const i = ((Y + y) * W + X + x) * 4, was = px[i + 3]; let add = 0; if (d < r2) { const k = 1 - d / r2; add = a * 255 * k * (2 - k); }
      const k = was < 3 ? 1 : Math.min(1, add * 1.6 / (was + add + 1)); // what lands last shows most
      px[i] += (c[0] - px[i]) * k; px[i + 1] += (c[1] - px[i + 1]) * k; px[i + 2] += (c[2] - px[i + 2]) * k;
      if (add && was < cap) px[i + 3] = Math.min(cap, was + add);
    }
    this.mark(S, f, x0, y0, x1, y1);
  }
  splash(t, at, dir, food, power = 1) {
    if (!t || t.ghost > 0 || !t.m?.root?.parent) return; const S = this.tile(t); if (!S) return;
    const r = t.m.root; _q.copy(r.quaternion).invert(); const p = _v.copy(at).sub(r.position).applyQuaternion(_q), d = _d.copy(dir).applyQuaternion(_q).normalize();
    const P = [0, 1, 2].map(a => clamp(p.getComponent(a) - S.o[a], S.lo[a], S.hi[a])), D = [d.x, d.y, d.z], amt = FOOD[food][3], sp = this.span(S, P[2]), R = .33 * Math.sqrt(power) * amt;
    // which faces it can land on: the ones it flew at, and the roof when it hit near the top
    const faces = []; for (let f = 0; f < 5; f++) { let w = Math.max(0, -D[F[f][6]] * F[f][7]); if (f === TOP && sp && P[1] > sp.hi - R) w = Math.max(w, .45); if (w > .28) faces.push([f, w]); }
    if (!faces.length) faces.push([TOP, 1]);
    const uv = (f, j) => [P[F[f][4]] + (Math.random() - .5) * j, P[F[f][5]] + (Math.random() - .5) * j];
    for (const [f, w] of faces) {
      const rr = R * (.45 + .55 * w) * PX;
      for (let i = 0, n = 3 + power * 3; i < n; i++) { const [u, v] = uv(f, R * 1.3); this.dab(S, f, u, v, rr * rnd(.35, .75), .75, food); }
      // spatter: teardrops thrown outward, smaller the further they flew
      for (let i = 0, n = (8 + 22 * power) * w; i < n; i++) {
        const a = Math.random() * 6.283, l = R * (.8 + Math.random() ** 1.6 * 3), q = Math.max(1.5, rr * rnd(.08, .24) * (1.3 - l / R / 4.5)), [u, v] = uv(f, 0), cu = u + Math.cos(a) * l, cv = v + Math.sin(a) * l;
        this.dab(S, f, cu, cv, q, .8, food); this.dab(S, f, cu - Math.cos(a) * q * 1.2 / PX, cv - Math.sin(a) * q * 1.2 / PX, q * .6, .6, food);
        if (q > 2.6 && Math.random() < .35) this.runner(S, f, cu, cv, q * .8, food);
      }
      for (let i = 0, n = Math.round(1 + power * 3.2 * w); i < n; i++) { const [u, v] = uv(f, R * 1.5); this.runner(S, f, u, v, 1.5 + rr * (.08 + .3 * Math.random() ** 1.7), food); } // the heavy part lets go and runs
    }
  }
  burst(at, food, radius, power = 1, except) {
    for (const t of [...this.g.trucks]) { if (t === except || t.dead) continue; const c = t.center(), d = c.distanceTo(at); if (d > radius + 2) continue; const k = Math.min(1, 1.25 - d / (radius + 2)); _at.copy(c).sub(at).normalize(); this.splash(t, _s.copy(at).lerp(c, .5), _at, food, power * k); }
  }
  runner(S, f, u, v, m, food) {
    if (this.drip) { if (S.run.length > 34) S.run.shift(); S.run.push({ f, u, v, m, food, wait: rnd(.1, 1.6), stall: 0, side: 0, loss: rnd(.45, 1.5), ...(Math.random() < .4 && { loss: rnd(.1, .4), quick: 2.4, wait: rnd(0, .5), m: m + .5 }) }); return; }
    if (f === TOP) return; const L = rnd(.1, .3) + m * .045, n = Math.ceil(L * PX / (m * .5)); for (let i = 1; i <= n; i++) this.dab(S, f, u + Math.sin(i * .5 + m) * .008, v - L * i / n, m * (i === n ? 1 : .55), .5, food);
  }
  // what the game's hits leave behind
  hit(by, id, truck, at, dir) { const k = id === 'sig' ? SIG[by?.fighter?.char.id] : SHOT[id]; if (k && truck && !(id === 'fry' && Math.random() < .5)) this.splash(truck, at, dir, k[0], k[1]); }
  blast(by, id, at, power) { const k = id === 'sig' ? SIG[by?.fighter?.char.id] : BLAST[id]; if (k) this.burst(at, k[0], 3.2 + power, k[1], null); }

  // ---------- every frame ----------
  update(dt) {
    const g = this.g; this.tick++;
    for (const S of this.slots) {
      const t = S.t; if (!t) continue; if (!t.m.root.parent) { this.drop(S); continue; }
      const r = t.m.root, b = t.body.velocity; _q.copy(r.quaternion).invert();
      if (S.run.length && dt) { // which way is down, on this truck, right now: gravity, less its own acceleration (sauce slides back when you floor it)
        const v = S.v || (S.v = new THREE.Vector3(b.x, b.y, b.z)), k = Math.min(1, dt * 6), a = S.a || (S.a = new THREE.Vector3()); _s.set((b.x - v.x) / dt, 0, (b.z - v.z) / dt).clampLength(0, 25); a.lerp(_s, k); v.set(b.x, b.y, b.z);
        const wind = Math.hypot(b.x, b.z); _d.set(-a.x / 9.8 - b.x * wind * .0011, -1, -a.z / 9.8 - b.z * wind * .0011).applyQuaternion(_q); this.runTick(S, _d, dt);
      } else if (S.v) S.v.set(b.x, b.y, b.z);
      this.rinse(S, dt);
    }
    if (this.drip) this.hangTick(dt);
  }
  runTick(S, G, dt) {
    const L = S.run; dt = Math.min(dt, .05);
    for (let i = L.length - 1; i >= 0; i--) {
      const q = L[i]; if ((q.wait -= dt) > 0) continue;
      const k = FOOD[q.food][2]; if (q.stall > 0) { q.stall -= dt; continue; } if (Math.random() < dt * 1.1) q.stall = rnd(.05, .7) / Math.sqrt(k); // catches, then lets go
      const [, , , , au, av] = F[q.f], ga = [G.x, G.y, G.z]; let gu = ga[au], gv = ga[av]; if (q.f === TOP) { if (Math.hypot(gu, gv) < .1) { q.wait = .2; if ((q.idle = (q.idle || 0) + .2) > 12) L.splice(i, 1); continue; } gu *= 1.4; gv *= 1.4; }
      const sp = (Math.max(0, q.m - 1) * .5) ** 1.25 * .16 * k * (q.quick || 1) * (.7 + Math.random() * .6); // heavier runs faster
      q.side += (Math.random() - .5) * dt * 3 - q.side * dt * 3; const du = (gu + q.side) * sp * dt, dv = gv * sp * dt, len = Math.hypot(du, dv);
      q.go = (q.go || 0) + len; const u0 = q.u, v0 = q.v; q.u += du; q.v += dv; q.m -= len * q.loss;
      if (q.go * PX > .8) { q.go = 0; this.dab(S, q.f, u0, v0, q.m * .62 + .4, .34, q.food); this.dab(S, q.f, q.u, q.v, q.m, .3, q.food); } // a trail thinner than the bead at its head
      if (q.m < 1.2) { L.splice(i, 1); continue; } // too little left to move
      this.corner(S, q, L, i);
    }
  }
  // round the edges of the body: off the roof, round a corner, off the bottom
  corner(S, q, L, i) {
    if (q.f === TOP) {
      const s = this.span(S, q.u), was = q.roof ?? s?.hi; q.roof = s?.hi;
      if (!s || (was != null && s.hi < was - .3)) { const fwd = q.u > (S.lo[2] + S.hi[2]) / 2; q.f = fwd ? FRONT : BACK; q.u = q.v; q.v = was ?? S.hi[1]; return; }
      if (q.v > s.x1 || q.v < s.x0) { q.f = q.v > s.x1 ? LEFT : RIGHT; q.v = s.hi; }
      return;
    }
    const side = q.f === LEFT || q.f === RIGHT;
    if (side && (q.u > S.hi[2] || q.u < S.lo[2])) { const x = q.f === LEFT ? S.hi[0] : S.lo[0]; q.f = q.u > S.hi[2] ? FRONT : BACK; q.u = x; return; }
    if (!side && (q.u > S.hi[0] || q.u < S.lo[0])) { const z = q.f === FRONT ? S.hi[2] : S.lo[2]; q.f = q.u > S.hi[0] ? LEFT : RIGHT; q.u = z; return; }
    const z = side ? q.u : q.f === FRONT ? S.hi[2] : S.lo[2], s = this.span(S, z), lo = s ? s.lo : S.lo[1];
    if (q.v < lo) { L.splice(i, 1); this.string(S, q, side ? (q.f === LEFT ? s?.x1 ?? S.hi[0] : s?.x0 ?? S.lo[0]) : q.u, lo, z); }
    else if (q.v > (s ? s.hi : S.hi[1]) + .4) L.splice(i, 1);
  }
  string(S, q, x, y, z) { if (this.hang.length >= 48) this.hang.shift(); this.hang.push({ S, x: x + S.o[0], y: y + S.o[1] + .03, z: z + S.o[2], r: clamp(q.m / PX * .42, .014, .05), food: q.food, L: FOOD[q.food][4] * rnd(.7, 1.3), age: 0, life: rnd(.9, 1.6) / Math.sqrt(FOOD[q.food][2]), n: Math.round(rnd(1, 1 + q.m * .5)) }); }
  hangTick(dt) {
    let n = 0; const im = this.im, H_ = this.hang;
    for (let i = H_.length - 1; i >= 0; i--) {
      const h = H_[i], t = h.S.t, r = t?.m.root; if (!r) { H_.splice(i, 1); continue; } h.age += dt;
      _at.set(h.x, h.y, h.z).applyQuaternion(r.quaternion).add(r.position); const u = h.age / h.life, len = h.L * (.12 + .88 * u * u), v = t.body.velocity;
      _d.set(v.x * .035, 1, v.z * .035).normalize(); // it trails behind a moving truck
      if (u >= 1) { // lets go: a drop falls, a stub stays and grows again while there's more
        this.g.fx.emit('sauce', _at.addScaledVector(_d, -len), { vel: _s.set(v.x * .8, -.5, v.z * .8), size: h.r * 3.4, grow: h.r * 2.4, life: .5, tint: FOOD[h.food][0] });
        if (--h.n <= 0) { H_.splice(i, 1); continue; } h.age = h.life * .3; continue;
      }
      _q.setFromUnitVectors(_s.set(0, 1, 0), _d); const w = h.r * (1.1 - .35 * u); im.setMatrixAt(n, _m.compose(_at, _q, _s.set(w, len, w))); im.setColorAt(n++, _c.set(FOOD[h.food][0]));
    }
    im.count = n; im.visible = n > 0; if (n) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
  }
  // rain rinses all of it, slowly; a creek or a lake whatever is under water, and higher up the faster you hit it; a hydrant everything at once
  rinse(S, dt) {
    const g = this.g, t = S.t, p = t.body.position, sp = Math.hypot(t.body.velocity.x, t.body.velocity.z); let rate = g.storm?.kind === 'rain' && !g.dry?.(p.x, p.y, p.z) ? .035 : 0, top = 99;
    const wy = t.sunk || t.dunk || t.wet ? p.y + 1 : g.waterAt?.(p.x, p.z), under = wy != null ? wy - p.y - S.o[1] + .25 : -1;
    if (under > .1) { rate = Math.max(rate, .7); top = g.storm?.kind === 'rain' && under < .2 ? 99 : under + Math.min(2.4, Math.max(0, sp - 2) * .3); /* the faster through it, the higher it throws the water */ }
    else if (g.puddles && sp > 4 && g.inPuddle(p.x, p.z)) { rate = Math.max(rate, .5); top = 1; }
    if (t.soakT > 0) { t.soakT -= dt; rate = 1.2; top = 99; } // hit by a water balloon
    for (const y of g.geysers || []) { const q = y.pos || y.p; if (q && Math.hypot(q.x - p.x, q.z - p.z) < 3.4) { rate = 1.2; top = 99; } }
    if ((S.chk = (S.chk || 0) + dt) > 2) { S.chk = 0; let n = 0, k = 0; for (let i = 3; i < S.px.length; i += 4 * 61) { n++; if (S.px[i] > 80) k++; } S.cover = k / n; if (!S.run.length && !S.px.some((v, i) => (i & 3) === 3 && v > 8)) return this.drop(S); }
    if (S.cover > .4) rate = Math.max(rate, .012); // caked all over: the oldest slowly flakes off, so the paint job is never lost for good
    if (!rate) return; S.wash += rate * dt * 255; if (S.wash < 5) return; const off = S.wash; S.wash = 0;
    if (S.run.length && rate > .1) S.run = S.run.filter(q => q.f !== TOP && q.v > top);
    for (let f = 0; f < 5; f++) { if (!S.full[f]) continue; const [X, Y, w, h] = F[f], rows = f === TOP ? (top > S.hi[1] ? h : 0) : Math.min(h, Math.max(0, Math.ceil(top * PX))); if (!rows) continue;
      let left = 0; for (let y = 0; y < rows; y++) { let i = ((Y + y) * W + X) * 4 + 3; for (let x = 0; x < w; x++, i += 4) { const v = S.px[i]; if (!v) continue; const n = v - off * NOISE[(x * 7 + y * 3) % 1021]; S.px[i] = n > 0 ? n : 0; if (n > 0) left = 1; } }
      if (!left && rows === h) S.full[f] = 0; this.mark(S, f, 0, 0, w, rows); }
  }
  // the cab's wipers: thin what's in the way, in truck space (metres on the front face)
  wipe(t, pts, k) {
    const S = t.goo; if (S?.t !== t || !S.full[FRONT]) return; const [X, Y, w, h] = F[FRONT], q = pts.map(p => [(p[0] - S.o[0]) * PX, (p[1] - S.o[1]) * PX]);
    const x0 = clamp(Math.floor(Math.min(...q.map(p => p[0]))), 0, w), x1 = clamp(Math.ceil(Math.max(...q.map(p => p[0]))), 0, w), y0 = clamp(Math.floor(Math.min(...q.map(p => p[1]))), 0, h), y1 = clamp(Math.ceil(Math.max(...q.map(p => p[1]))), 0, h); if (x0 >= x1 || y0 >= y1) return;
    const [a, b, c] = q, s = (p, r, x, y) => (r[0] - p[0]) * (y - p[1]) - (r[1] - p[1]) * (x - p[0]);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const A = s(a, b, x, y), B = s(b, c, x, y), C = s(c, a, x, y); if ((A < 0 || B < 0 || C < 0) && (A > 0 || B > 0 || C > 0)) continue; const i = ((Y + y) * W + X + x) * 4 + 3; const v = S.px[i]; if (v > 30) S.px[i] = Math.max(30, v * k); }
    S.run = S.run.filter(r => r.f !== FRONT || r.u * PX < x0 || r.u * PX > x1 || r.v * PX < y0 || r.v * PX > y1); this.mark(S, FRONT, x0, y0, x1, y1);
  }
  // is there enough on this stretch of the front (truck metres: x0, y0, x1, y1) to call for the wipers?
  onGlass(t, r) {
    const S = t.goo; if (S?.t !== t || !S.full[FRONT]) return false; const [X, Y, w, h] = F[FRONT], x0 = clamp(Math.round((r[0] - S.o[0]) * PX), 0, w), x1 = clamp(Math.round((r[2] - S.o[0]) * PX), 0, w), y0 = clamp(Math.round((r[1] - S.o[1]) * PX), 0, h), y1 = clamp(Math.round((r[3] - S.o[1]) * PX), 0, h);
    let n = 0; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) if (S.px[((Y + y) * W + X + x) * 4 + 3] > 75) n++; return n * 4 > (x1 - x0) * (y1 - y0) * .015;
  }
  // before drawing: where each messy truck is, and what changed on it
  flush(R) {
    for (const S of this.slots) {
      if (S.t) { const r = S.t.m.root; gooU.m.value[S.i].compose(r.position, r.quaternion, _s.set(1, 1, 1)).multiply(_m.makeTranslation(S.o[0], S.o[1], S.o[2])).invert(); }
      if ((this.tick + S.i) % 2) continue; // half the trucks each frame
      for (let f = 0; f < 5; f++) { const d = S.dirty[f]; if (!d) continue; S.dirty[f] = null; const [X, Y] = F[f]; _box.min.set(X + d[0], Y + d[1]); _box.max.set(X + d[2], Y + d[3]); R.copyTextureToTexture(S.src, this.tex, _box, _at.set(_box.min.x, _box.min.y, S.i)); }
    }
  }
}
