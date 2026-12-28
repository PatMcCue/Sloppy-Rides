// One water for every level: the ocean off Vinegar Pier, the camp lake, the rally creek, the ice holes on Lake
// Schmaltz, the Central Spork fountain. A lit, see-through surface (MeshStandardMaterial underneath, so fog, sun
// glints, shadows and tone mapping all come for free) with its look patched in before it compiles:
//   - wavelets: three scrolling samples of one tileable wave normal map at different scales and headings, so the
//     surface never repeats visibly; the ocean adds a slow swell that really moves the vertices
//   - reflections: the level's own sky, trees and buildings, captured once at match start into a small cube map
//     (captureWaterEnv), seen through a Fresnel term, so water goes mirror-like at a glance and clear looking down.
//     No planar mirror: that would draw the whole scene a second time every frame.
//   - depth: a small baked map of how deep the water is (bedTexture). Shallows are clear and show the bottom,
//     deep water goes dark and opaque, and a lapping foam line runs wherever water meets land or a piling
//   - ripples: up to two dozen expanding rings (wakes behind trucks, splashes, things landing, the fountain) worked
//     out in the shader from one small uniform array, so they cost no extra draws. Rain adds a field of tiny rings.
// waterTick() runs every frame from game.update: wakes, entry splashes, bobbing, floating debris.
import * as THREE from 'three';
import { wetK } from './detail.js';
import { sfx } from './fx.js';
import { touch } from './touch.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
// same default as app.js: phones start on Low unless they've saved a choice
const gfx = () => { const d = touch.on ? 'low' : 'high'; try { return JSON.parse(localStorage.getItem('fryhard.settings'))?.gfx || d; } catch (e) { return d; } };

// ---------- shared state: one clock and one ring pool for every water material in the match ----------
export const NRIP_MAX = 24;
const W = { time: { value: 0 }, rip: { value: Array.from({ length: NRIP_MAX }, () => new THREE.Vector4(0, 0, 0, 0)) }, ripN: { value: 0 }, next: 0 };
const nrip = () => ({ high: 24, medium: 14, low: 6 }[gfx()] ?? 24);

// ---------- the wave normal map: a few dozen random waves with whole-number wave counts, so it tiles ----------
let _waves = null;
export function waveTex() {
  if (_waves) return _waves;
  const N = 256, TAU = Math.PI * 2, waves = [];
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 56; i++) {
    const a = r() * TAU, m = 2 + Math.pow(r(), 1.6) * 26; // more short waves than long ones, but the long ones carry the height
    const kx = Math.round(Math.cos(a) * m), ky = Math.round(Math.sin(a) * m); if (!kx && !ky) continue;
    waves.push([kx, ky, Math.pow(Math.hypot(kx, ky), -1.5), r() * TAU]);
  }
  const d = new Uint8Array(N * N * 4), hs = new Float32Array(N * N); let hMin = 1e9, hMax = -1e9;
  const gx = new Float32Array(N * N), gy = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let h = 0, dx = 0, dy = 0;
    for (const [kx, ky, A, ph] of waves) { const t = TAU * (kx * x + ky * y) / N + ph; h += A * Math.sin(t); const c = A * Math.cos(t) * TAU / N; dx += c * kx; dy += c * ky; }
    const i = y * N + x; hs[i] = h; gx[i] = dx; gy[i] = dy; hMin = Math.min(hMin, h); hMax = Math.max(hMax, h);
  }
  const S = 12; // slope scale: the map's mean slope is about .5; the shader scales it down to taste
  for (let i = 0; i < N * N; i++) {
    const nx = -gx[i] * S, ny = -gy[i] * S, l = Math.hypot(nx, ny, 1);
    d[i * 4] = (nx / l * .5 + .5) * 255; d[i * 4 + 1] = (ny / l * .5 + .5) * 255; d[i * 4 + 2] = (1 / l * .5 + .5) * 255;
    d[i * 4 + 3] = (hs[i] - hMin) / (hMax - hMin) * 255; // the height, for breaking up foam
  }
  _waves = new THREE.DataTexture(d, N, N); _waves.wrapS = _waves.wrapT = THREE.RepeatWrapping; _waves.magFilter = THREE.LinearFilter;
  _waves.minFilter = THREE.LinearMipmapLinearFilter; _waves.generateMipmaps = true; _waves.anisotropy = 8; _waves.needsUpdate = true;
  return _waves;
}

// ---------- the depth map: how far down the bottom is, plus extra foam (pilings, rocks) ----------
// bed(x, z) gives the height of the bottom; anything at or above `y` is land. rect = [x0, z0, x1, z1]. max = deepest
// depth worth telling apart (stored as sqrt so the shallows, where it matters, get the precision). foam: [[x, z, r]].
export function bedTexture({ bed, y, rect, res = 256, max = 8, foam = [] }) {
  const [x0, z0, x1, z1] = rect, w = res, h = Math.max(8, Math.round(res * (z1 - z0) / (x1 - x0)));
  const d = new Uint8Array(w * h * 4);
  let fx0 = 1e9, fz0 = 1e9, fx1 = -1e9, fz1 = -1e9; for (const [fx, fz, fr] of foam) { fx0 = Math.min(fx0, fx - fr); fz0 = Math.min(fz0, fz - fr); fx1 = Math.max(fx1, fx + fr); fz1 = Math.max(fz1, fz + fr); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + (i + .5) / w * (x1 - x0), z = z0 + (j + .5) / h * (z1 - z0), dep = Math.max(0, Math.min(max, (typeof y === 'function' ? y(x, z) : y) - bed(x, z)));
    let f = 0; if (x > fx0 && x < fx1 && z > fz0 && z < fz1) for (const [fx, fz, fr] of foam) { const q = Math.hypot(x - fx, z - fz) / fr; if (q < 1) f = Math.max(f, (1 - q) ** 1.5); }
    const k = (j * w + i) * 4; d[k] = Math.sqrt(dep / max) * 255; d[k + 1] = f * 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  return { tex: t, rect, max };
}

// three's reflection lookup, with rays that a wavelet tips below the horizon folded back up: the capture below the
// waterline is only seabed and the underside of things, and water never shows those in its reflection
let _env = null;
const ENV_CHUNK = () => _env || (_env = THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
  'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );',
  'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix ); reflectVec.y = max(abs(reflectVec.y), 0.03);')
  .replaceAll('return envMapColor.rgb * envMapIntensity;', 'return min(envMapColor.rgb, vec3(0.95)) * envMapIntensity;')); // no blinding hot spots

// ---------- a calm lake: the far shore upside down in the water ----------
// o.mirror = { box: [x0, z0, x1, z1] of the shores, at: where the lake is photographed from, tree: colour }. The lake is captured
// once into a sharp cube (captureWaterEnv) in place of the blurred reflection map other water reads. A cube alone only holds good at
// the spot it was taken from, so a ray is followed to the shore line (the box) and looked up from there: trees stand on their own
// reflections from anywhere on the beach. Bands of breeze ruffle it: there the water shows pale sky instead. Phones and Low
// have no capture and get a tree line worked out from noise.
const MIRROR_ENV = () => THREE.ShaderChunk.envmap_physical_pars_fragment.replace('textureLod( envMap, envMapRotation * reflectVec, roughnessToMip( roughness ) )', 'vec4(0.0)').replace('textureLod( envMap, envMapRotation * worldNormal, ENVMAP_MAX_LOD )', 'vec4(0.5)'); // MIRROR_LIGHT does this part
const MIRROR_LIGHT = `{
          vec3 mV = normalize(cameraPosition - vWPos); vec2 mp = vWPos.xz;
          float mD = length(cameraPosition - vWPos);
          float br = texture2D(uWave, mp * vec2(0.0014, 0.008) + vec2(uTime * 0.0006, uTime * 0.0011)).a;
          float ruff = max(smoothstep(0.5, 0.62, br) * smoothstep(6.0, 30.0, mD), uRain * 0.7);
          vec3 mR = reflect(-mV, normalize(vec3(wN.x * 0.6, 1.0, wN.z))); mR.y = max(abs(mR.y), 0.012) + ruff * 0.22; mR = normalize(mR);
          vec2 mT = (mix(uMirBox.xy, uMirBox.zw, step(0.0, mR.xz)) - mp) / (mR.xz + sign(mR.xz) * 1e-4); float mL = max(4.0, min(mT.x, mT.y)); vec3 hit = vWPos + mR * mL;
          vec3 mC;
          if (uMirrorOn > 0.5) mC = textureLod(uMirror, hit - uMirAt, ruff * 2.5).rgb;
          else {
            vec3 sk = vec3(0.6, 0.72, 0.8);
            #ifdef USE_FOG
              sk = fogColor;
            #endif
            float along = hit.x + hit.z, up = (hit.y - vWPos.y) / (36.0 + 9.0 * sin(along * 0.023) + 4.0 * sin(along * 0.11 + 1.0) + 7.0 * abs(sin(along * 0.31)));
            mC = mix(uMirTree * (0.25 + 1.1 * dot(sk, vec3(0.3, 0.5, 0.2))), sk, smoothstep(0.85, 1.1, up));
          }
          #ifdef USE_FOG
            mC = mix(mC, fogColor, smoothstep(0.16, 0.55, mR.y) * 0.62 + ruff * 0.2); // the haze over the lake: overhead sky comes back silver
          #endif
          float mY = dot(mC, vec3(0.25, 0.6, 0.15)); mC = min(mix(mC, mY * vec3(0.96, 1.01, 1.06), 0.62) * 1.06, vec3(0.92)); // silver, not swimming-pool blue
          float mF = 0.03 + 0.95 * pow(1.0 - saturate(mV.y), 2.4); mF *= 1.0 - wFoam;
          outgoingLight = mix(outgoingLight, mC, mF); diffuseColor.a = mix(diffuseColor.a, 1.0, mF);
        }`;

// ---------- the material ----------
// o: deep / shallow colours, alpha [shallow, deep], depth (from bedTexture) or constDepth, scale (wave size, 1 = lake),
// strength (wave steepness), flow [x, z] in m/s, foam (shore foam width in metres), swell (ocean swell height, m),
// clarity (how fast colour goes from shallow to deep, per metre)
export function waterMaterial(o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: o.deep || '#0f3d4c', roughness: o.roughness ?? .05, metalness: 0, transparent: true, opacity: 1, depthWrite: false, envMapIntensity: o.env ?? 1 });
  m.userData.noBake = true; m.userData.noRelief = true; m.userData.noWear = true; m.userData.water = true;
  const dep = o.depth, N = nrip(), swell = o.swell ? 1 : 0, mir = o.mirror;
  const U = m.userData.u = {
    uWave: { value: waveTex() }, uBed: { value: dep?.tex || null }, uBedRect: { value: new THREE.Vector4(...(dep?.rect || [0, 0, 1, 1])) },
    uBedMax: { value: dep ? dep.max : 0 }, uConstDepth: { value: o.constDepth ?? 6 }, uShallow: { value: new THREE.Color(o.shallow || '#3f8a86') },
    uAlpha: { value: new THREE.Vector2(...(o.alpha || [.25, .93])) }, uScale: { value: o.scale ?? 1 }, uStr: { value: o.strength ?? 1 },
    uFlow: { value: new THREE.Vector2(...(o.flow || [0, 0])) }, uFoamW: { value: o.foam ?? .9 }, uSwell: { value: o.swell || 0 }, uClarity: { value: o.clarity ?? .35 },
    uTime: W.time, uRip: W.rip, uRipN: W.ripN, uRain: wetK,
    ...(mir ? { uMirror: { value: null }, uMirrorOn: { value: 0 }, uMirBox: { value: new THREE.Vector4(...mir.box) }, uMirAt: { value: mir.at.clone() }, uMirTree: { value: new THREE.Color(mir.tree) } } : {}),
  };
  if (mir) m.userData.mirror = mir;
  m.customProgramCacheKey = () => `water${N}_${dep ? 1 : 0}_${swell}_${mir ? 1 : 0}`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.defines = { ...(sh.defines || {}), NRIP: N, ...(dep ? { WATER_BED: 1 } : {}), ...(swell ? { WATER_SWELL: 1 } : {}) };
    const swellFn = `
      uniform float uTime; uniform float uSwell;
      // three long, slow swells from out at sea; returns height in x, slope in yz
      vec3 swellAt(vec2 p) {
        vec3 r = vec3(0.0);
        vec2 D[3]; D[0] = normalize(vec2(-0.2, -1.0)); D[1] = normalize(vec2(0.5, -1.0)); D[2] = normalize(vec2(-0.7, -0.6));
        float K[3]; K[0] = 0.21; K[1] = 0.33; K[2] = 0.52;
        float A[3]; A[0] = 1.0; A[1] = 0.55; A[2] = 0.3;
        for (int i = 0; i < 3; i++) { float ph = dot(D[i], p) * K[i] + uTime * sqrt(9.8 * K[i]); r.x += A[i] * sin(ph); r.yz += A[i] * K[i] * cos(ph) * D[i]; }
        return r * uSwell;
      }`;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;' + (swell ? swellFn : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (swell ? 'transformed.y += swellAt((modelMatrix * vec4(transformed, 1.0)).xz).x;' : ''))
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <envmap_physical_pars_fragment>', mir ? MIRROR_ENV() : ENV_CHUNK())
      .replace('#include <common>', `#include <common>
      varying vec3 vWPos;
      ${swell ? swellFn : 'uniform float uTime;'}
      uniform sampler2D uWave; uniform sampler2D uBed; uniform vec4 uBedRect; uniform float uBedMax; uniform float uConstDepth;
      uniform vec3 uShallow; uniform vec2 uAlpha; uniform float uScale; uniform float uStr; uniform vec2 uFlow; uniform float uFoamW;
      uniform float uClarity; uniform vec4 uRip[${NRIP_MAX}]; uniform int uRipN; uniform float uRain;
      ${mir ? 'uniform samplerCube uMirror; uniform float uMirrorOn; uniform vec4 uMirBox; uniform vec3 uMirAt; uniform vec3 uMirTree;' : ''}
      vec3 wN; float wFoam; float wDepth; float wFade;
      float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void waterCalc() {
        vec2 p = vWPos.xz${mir ? ' * vec2(0.42, 1.0)' : ''}; float t = uTime; // (a calm lake's ripples lie in long lines along the shore)
        float dist = length(cameraPosition - vWPos); wFade = 1.0 / (1.0 + dist * 0.025);
        // wavelets: three scales, three headings, drifting with the flow
        vec2 fl = uFlow * t;
        vec4 a = texture2D(uWave, (p - fl) * 0.085 * uScale + vec2(t * 0.011, t * 0.007));
        vec4 b = texture2D(uWave, mat2(0.8, -0.6, 0.6, 0.8) * (p - fl * 1.2) * 0.21 * uScale - vec2(t * 0.019, -t * 0.013));
        vec4 c = texture2D(uWave, mat2(-0.5, 0.87, -0.87, -0.5) * (p - fl * 0.8) * 0.034 * uScale + vec2(t * 0.004, t * 0.006));
        vec2 g = (a.xy * 2.0 - 1.0) * 0.55 + (b.xy * 2.0 - 1.0) * 0.4 * (0.4 + 0.6 * wFade) + (c.xy * 2.0 - 1.0) * ${mir ? '0.3' : '0.7'};
        g *= 0.3 * uStr * (0.45 + 0.55 * wFade); // real wind ripples: a mean slope of about .15
        ${swell ? 'g -= swellAt(p).yz * 1.4;' : ''}
        // rings: wakes, splashes, things landing
        float rf = 0.0; p = vWPos.xz;
        for (int i = 0; i < NRIP; i++) {
          if (i >= uRipN) break; // only as far as the last live ring: with calm water the loop costs nothing
          vec4 r = uRip[i]; if (r.w <= 0.0) continue;
          vec2 d = p - r.xy; float L = length(d) + 1e-3; float front = r.z * 2.3; float x = L - front;
          if (x > 1.8 || x < -front - 0.5) continue;
          float wid = 0.5 + r.z * 0.45, amp = r.w * exp(-r.z * 1.2);
          float env = exp(-x * x / (wid * wid)) * amp;
          g += d / L * cos(x * 6.5) * env * 0.8;
          rf += (amp * exp(-r.z * 1.6) * (1.0 - smoothstep(-0.6, 0.4, x)) * 0.9 + env * 0.25 * exp(-r.z * 2.0)) * smoothstep(0.45, 0.9, r.w); // only real churn (wakes, splashes) foams
        }
        // rain: a field of tiny rings, two staggered layers
        if (uRain > 0.01 && dist < 45.0) {
          for (int k = 0; k < 2; k++) {
            vec2 q = p * 1.4 + float(k) * 0.37; vec2 cell = floor(q); vec2 f = fract(q) - 0.5;
            float h = wHash(cell + float(k) * 7.1); vec2 off = vec2(h, fract(h * 17.3)) - 0.5;
            float ph = fract(t * 1.3 + h * 5.0); vec2 dd = f - off * 0.5; float L = length(dd) + 1e-3, x = L - ph * 0.5;
            g += dd / L * sin(x * 60.0) * exp(-x * x * 300.0) * (1.0 - ph) * uRain * 0.3 * (1.0 - dist / 45.0);
          }
        }
        wN = normalize(vec3(g.x, 1.0, g.y)); // g is minus the slope
        // depth and foam
        float edge = 0.0; wDepth = uConstDepth;
        #ifdef WATER_BED
          vec2 bu = (p - uBedRect.xy) / (uBedRect.zw - uBedRect.xy);
          if (bu.x > 0.0 && bu.x < 1.0 && bu.y > 0.0 && bu.y < 1.0) { vec4 bt = texture2D(uBed, bu); wDepth = bt.r * bt.r * uBedMax; edge = bt.g; }
          else wDepth = uBedMax; // past the map: open water
        #endif
        float brk = a.w * 0.6 + b.w * 0.4; // wave height breaks foam into lace
        float lap = 0.55 + 0.45 * sin(wDepth / max(uFoamW, 0.01) * 6.0 - t * 1.7 + c.w * 4.0); // lines that wash in and out
        float shore = (1.0 - smoothstep(0.0, uFoamW, wDepth)) * lap${mir ? ' * 0.2' : ''};
        wFoam = clamp((shore + edge * (0.7 + 0.3 * sin(t * 2.0 + c.w * 6.0)) + rf) * smoothstep(0.25, 0.6, brk + (shore + rf) * 0.35), 0.0, 1.0);
      }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        waterCalc();
        float wk = 1.0 - exp(-wDepth * uClarity);
        diffuseColor.rgb = mix(uShallow, diffuseColor.rgb, wk);
        diffuseColor.a *= mix(uAlpha.x, uAlpha.y, 1.0 - exp(-wDepth * 0.9));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.94), wFoam * 0.9);
        diffuseColor.a = max(diffuseColor.a, wFoam * 0.92);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = max(roughnessFactor, 0.07 * (1.0 - wFade)); // far away, soften the glints so they don't sparkle into noise
        roughnessFactor = mix(roughnessFactor, 0.75, wFoam);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mat3(viewMatrix) * wN);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.directSpecular = min(reflectedLight.directSpecular * 0.6, vec3(2.5)); // sun glitter, not a welding arc`)
      .replace('#include <opaque_fragment>', `
        { float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0); diffuseColor.a = mix(diffuseColor.a, 1.0, fr * (1.0 - wFoam)); }
        ${mir ? MIRROR_LIGHT : ''}
        #include <opaque_fragment>`);
  };
  return m;
}

// a flat sheet, already lying down (so its y is world up, which the swell needs), seg = metres per cell
export function waterSheet(w, d, mat, seg = 0) {
  const geo = new THREE.PlaneGeometry(w, d, seg ? Math.max(1, Math.round(w / seg)) : 1, seg ? Math.max(1, Math.round(d / seg)) : 1).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat); m.userData.noBake = true; m.userData.water = true; m.receiveShadow = true; m.renderOrder = 1;
  return m;
}

// ---------- the registry: where the water is ----------
// g.addWater({ mesh, y, test(x, z) -> inside?, envAt: Vector3, splashy: false }) — y is the surface height there.
export function initWater(g) {
  W.time.value = 0; for (const r of W.rip.value) r.set(0, 0, 0, 0); W.ripN.value = 0; W.next = 0;
  g.waters = [];
  g.addWater = w => { g.waters.push(w); if (w.mesh) { w.mesh.userData.water = true; (g.noBake || (g.noBake = [])).push(w.mesh); } return w; };
  g.waterAt = (x, z) => { for (const w of g.waters) if (w.test(x, z)) return typeof w.y === 'function' ? w.y(x, z) : w.y; return null; };
  // scenery rings (boats, swimmers, the fountain) only count near a camera, and only take the first few slots, so the
  // shader's ring loop stays short when nothing's happening close by
  g.ripple = (x, z, amp = .6, soft = false) => { if (soft && !(g.cams || [g.cam]).some(c => c && (c.position.x - x) ** 2 + (c.position.z - z) ** 2 < 2500)) return; ripple(x, z, amp, soft); };
  g.splash = (pos, power = 1, o) => splash(g, pos, power, o);
}

// add a ring; the oldest (or a finished) slot gives way. soft rings (scenery: boats, swimmers) only take a free slot.
export function ripple(x, z, amp = .6, soft = false) {
  const R = W.rip.value, n = nrip(); let k = -1;
  for (let i = 0; i < (soft ? Math.min(n, 8) : n); i++) if (R[i].w <= 0) { k = i; break; }
  if (k < 0) { if (soft) return; let old = -1; for (let i = 0; i < n; i++) if (R[i].z > old) { old = R[i].z; k = i; } }
  R[k].set(x, z, 0, Math.min(2, amp)); W.ripN.value = Math.max(W.ripN.value, k + 1);
}

// a proper splash: a crown thrown out and up, a column for big ones, mist, a ring, and the lens gets wet up close
export function splash(g, pos, power = 1, { sound = true, ring = true } = {}) {
  const y = g.waterAt?.(pos.x, pos.z) ?? pos.y, at = V(pos.x, y + .05, pos.z), P = Math.min(2.5, power), busy = g.fx.budget != null && g.fx.budget < 2000 ? .5 : 1;
  const n = Math.round((8 + 46 * P) * busy);
  for (let k = 0; k < n; k++) { // the crown: a ring of water thrown outward
    const a = Math.random() * Math.PI * 2, s = rnd(1.5, 4.5) * (.6 + P * .5);
    g.fx.emit('water', at.clone().add(V(Math.cos(a) * .4 * P, 0, Math.sin(a) * .4 * P)), { vel: V(Math.cos(a) * s, rnd(3, 7) * (.5 + P * .45), Math.sin(a) * s), size: .22 + .2 * P, grow: 1.2 + .5 * P, life: .8 + .35 * P });
  }
  if (P > .7) for (let k = 0; k < Math.round(14 * P * busy); k++) g.fx.emit('water', at.clone().add(V(rnd(-.3, .3), 0, rnd(-.3, .3))), { vel: V(rnd(-.8, .8), rnd(7, 13) * Math.min(1.4, P), rnd(-.8, .8)), size: .35 + .2 * P, grow: 1.6, life: 1.3 }); // the column
  for (let k = 0; k < Math.round(3 + 4 * P); k++) g.fx.emit('mist', at.clone().add(V(rnd(-1, 1) * P, .3, rnd(-1, 1) * P)), { vel: V(rnd(-1.5, 1.5), rnd(.5, 1.5), rnd(-1.5, 1.5)), size: .8 + P * .5, grow: 2.5, life: 1.1 });
  if (ring) { ripple(at.x, at.z, .7 + P * .6); if (P > .8) g.timers?.push({ t: g.time + .25, fn: () => ripple(at.x + rnd(-.5, .5), at.z + rnd(-.5, .5), .5 + P * .3) }); }
  if (sound) sfx.splash(at);
  for (const cam of g.cams || [g.cam]) { const d = cam.position.distanceTo(at); if (d < 6 + P * 3) g.wetScreen?.(at, Math.min(1, P * (1 - d / (6 + P * 3)) * 1.4)); }
}

// ---------- reflections: the level itself, once, into a small cube map ----------
// Set up at match start (before shaders compile) with the cube cleared to the sky colour, so the water's shader is
// built with its final reflection map and never recompiles. The real capture is then drawn ONE FACE PER FRAME by
// tickWaterEnv once the intro's shaders are ready: six full-scene renders in a single frame (and compiling every
// shader synchronously to do it) is what crashed iPhones. Phones and Low graphics skip the capture entirely.
export function captureWaterEnv(g, R) {
  const mats = []; g.S.traverse(o => { if (o.isMesh && o.material?.userData?.water) mats.push(o); });
  if (!mats.length) return null;
  if (gfx() === 'low' || touch.on) return null; // phones: keep the stock reflections; the capture isn't worth the memory there
  const at = g.waters.find(w => w.envAt)?.envAt || mats[0].getWorldPosition(V()).add(V(0, 2, 0));
  const lake = mats.find(o => o.material.userData.mirror);
  if (lake) { // the sharp one (see MIRROR_LIGHT). Nothing nearer than the far side of the dock belongs on the far shore
    const M = lake.material.userData.mirror, J = cubeShot(g, R, M.at, gfx() === 'medium' ? 256 : 512, true, { near: 12, blur: false }), u = lake.material.userData.u;
    J.mats = mats; J.ready = () => { u.uMirror.value = J.rt.texture; u.uMirrorOn.value = 1; }; g._envJob = J;
    (g.cleanups || (g.cleanups = [])).push(() => { u.uMirror.value = null; u.uMirrorOn.value = 0; J.rt.dispose(); }); return J.rt.texture;
  }
  const size = gfx() === 'medium' ? 64 : 128;
  const J = cubeShot(g, R, at, size); J.mats = mats; const env = J.target.texture;
  for (const o of mats) { o.material.envMap = env; o.material.needsUpdate = true; }
  g.waterEnv = env; g._envJob = J;
  (g.cleanups || (g.cleanups = [])).push(() => { if (g._envJob === J) { J.rt.dispose(); J.pm.dispose(); } J.target.dispose(); }); // the target, not its texture: disposing only that kept 3 MB a match
  return env;
}
// a photograph of the level from one spot: the cube it is drawn into and the blurred reflection map made from it, both
// cleared to the sky's colour for now. mips: the cube itself will be sampled too (truck paint, paint.js)
export function cubeShot(g, R, at, size, mips = false, { near = .5, blur = true } = {}) { // blur: false = the cube only
  // 8-bit sRGB on purpose: reflections are clamped below white anyway, and a half-float capture can hold an Inf (the
  // sun's disc, a hot emissive) that the blur behind rough foam smears into NaN, which shows up as black holes
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter });
  const cc = new THREE.CubeCamera(near, blur ? 700 : 1600, rt); cc.position.copy(at); cc.updateMatrixWorld(true);
  const sky = (g.S.fog?.color || g.S.background?.isColor && g.S.background || new THREE.Color('#9ab8d0')).clone();
  const prevRT = R.getRenderTarget(), prevC = R.getClearColor(new THREE.Color()), prevA = R.getClearAlpha();
  R.setClearColor(sky, 1); for (let i = 0; i < 6; i++) { R.setRenderTarget(rt, i); R.clear(); } R.setRenderTarget(prevRT); R.setClearColor(prevC, prevA);
  if (!blur) return { rt, cc, mats: [], face: 0, wait: 2 };
  const pm = new THREE.PMREMGenerator(R), target = pm.fromCubemap(rt.texture);
  return { rt, cc, pm, target, mats: [], face: 0, wait: 2 };
}
// one cube face per call; then the blur into the reflection map (same render target, so no shader changes)
export function tickWaterEnv(g, R) {
  const J = g._envJob; if (J && shootFace(g, R, J)) { if (J.ready) J.ready(); else { J.rt.dispose(); J.pm.dispose(); } g._envJob = null; }
}
// draws the shot's next face, leaving out the trucks and `skip`; true once the last is in and the blurred copy is made (or it failed)
export function shootFace(g, R, J, skip = []) {
  let done = false; if (J.wait-- > 0) return done; J.wait = 1; // every other frame, so the extra work never lands on two frames running
  const hidden = [], hide = o => { if (o && o.visible) { o.visible = false; hidden.push(o); } };
  for (const o of J.mats) hide(o); for (const o of skip) hide(o);
  for (const t of g.trucks) { hide(t.m?.root); for (const w of t.m?.wheels || []) hide(w.group); }
  // the sun's glow (the sun light makes its own glint), stars, particles, and glowing additive things like the pickup
  // beams: up close to the capture point one of those fills half the horizon
  g.S.traverse(o => { const m = o.material; if (o.isSprite || o.isPoints || (m && !Array.isArray(m) && m.blending === THREE.AdditiveBlending)) hide(o); });
  const shadowsWere = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; // no fresh shadows for the reflection
  const prevRT = R.getRenderTarget(), xr = R.xr.enabled; R.xr.enabled = false;
  try {
    if (J.face < 6) { if (J.cc.coordinateSystem !== R.coordinateSystem) { J.cc.coordinateSystem = R.coordinateSystem; J.cc.updateCoordinateSystem(); }
      R.setRenderTarget(J.rt, J.face); R.render(g.S, J.cc.children[J.face]); J.face++; }
    else { J.pm?.fromCubemap(J.rt.texture, J.target); done = true; }
  } catch (e) { console.warn('reflection', e); done = true; }
  finally { R.setRenderTarget(prevRT); R.xr.enabled = xr; R.shadowMap.autoUpdate = shadowsWere; for (const o of hidden) o.visible = true; }
  return done;
}

// If a device can't build the water shader, swap in plain see-through water instead of leaving a broken surface.
export function waterFallback(g, R) {
  const bad = new Set();
  g.S.traverse(o => { const m = o.material; if (!o.isMesh || !m?.userData?.water || bad.has(m)) return; const pr = R.properties.get(m).currentProgram; if (pr && pr.diagnostics && pr.diagnostics.runnable === false) bad.add(m); });
  if (!bad.size) return 0;
  g.S.traverse(o => { if (o.isMesh && bad.has(o.material)) { const m = o.material; o.material = new THREE.MeshStandardMaterial({ color: m.color, roughness: .1, metalness: .1, transparent: true, opacity: .85, depthWrite: false }); o.material.userData.water = true; } });
  console.warn('water shader failed; using plain water'); return bad.size;
}

// ---------- every frame ----------
export function waterTick(g, dt) {
  W.time.value += dt;
  let last = 0; W.rip.value.forEach((r, i) => { if (r.w > 0 && (r.z += dt) > 3.2) r.w = 0; if (r.w > 0) last = i + 1; }); W.ripN.value = last;
  if (!g.waters?.length) return;
  for (const t of g.trucks) { if (t.body) wade(g, t, dt); }
  for (const w of g.wrecks || []) if (w.truck?.body) wade(g, w.truck, dt);
  floaters(g, dt);
}

// trucks in water: a wake behind anything moving, a splash going in, and a gentle bob once it's floating
function wade(g, t, dt) {
  const p = t.body.position, v = t.body.velocity, wy = g.waterAt(p.x, p.z);
  if (wy == null || p.y > wy + 1.6) { t._wIn = false; return; }
  const sp = Math.hypot(v.x, v.z), S = t._ws || (t._ws = { next: 0, ph: Math.random() * 6 });
  if (!t._wIn) { t._wIn = true; t.feel?.(Math.min(.7, .15 + (-v.y + sp * .3) * .05), .3, 300, 1.2); if (v.y < -3.5 || sp > 9) splash(g, V(p.x, wy, p.z), Math.min(2.2, (-v.y + sp * .25) / 7), { sound: false }); }
  if ((S.next -= dt) <= 0) {
    const f = Math.atan2(v.x, v.z), back = sp > .5 ? 1.6 : 0;
    ripple(p.x - Math.sin(f) * back, p.z - Math.cos(f) * back, sp > 1 ? Math.min(1.1, .3 + sp / 14) : .25);
    S.next = sp > 1 ? Math.max(.09, .32 - sp * .012) : rnd(.6, 1.2); // faster = closer rings, which read as a V wake
  }
  // floating: the chassis is in the water, not standing on the bottom. Bob on the swell and drift with the current.
  if (p.y < wy + .1) {
    const sink = Math.min(1, (wy + .1 - p.y) / 1.2), k = dt * sink;
    v.y += Math.sin(g.time * 2.1 + S.ph) * 2.2 * k;
    t.body.angularVelocity.x += Math.sin(g.time * 1.7 + S.ph) * .5 * k; t.body.angularVelocity.z += Math.cos(g.time * 1.3 + S.ph) * .5 * k;
    const fl = g.waterFlow; if (fl) { v.x += fl[0] * k; v.z += fl[1] * k; }
  }
}

// small debris that lands in water floats a while, bobbing, before it gets waterlogged and goes under
function floaters(g, dt) {
  for (const d of g.debris) {
    const b = d.body, p = b.position, wy = g.waterAt(p.x, p.z); if (wy == null) { d.wet = 0; continue; }
    if (p.y > wy + .6) continue;
    if (!d.wet) { d.wet = g.time; if (b.velocity.y < -4) splash(g, V(p.x, wy, p.z), Math.min(.8, b.mass / 60 + .25), { sound: false }); else ripple(p.x, p.z, .45); }
    if (g.time - d.wet > 25) continue; // waterlogged: let it sink
    const sub = Math.min(1.5, Math.max(0, (wy + .05 - p.y) / .35));
    if (sub <= 0) continue;
    b.wakeUp?.();
    b.velocity.y += (20 * 1.25 * sub - b.velocity.y * 2.5) * dt + Math.sin(g.time * 2.4 + p.x) * .6 * dt;
    b.velocity.x *= 1 - dt * .8; b.velocity.z *= 1 - dt * .8; b.angularVelocity.scale(1 - dt * 1.2, b.angularVelocity);
    const fl = g.waterFlow; if (fl) { b.velocity.x += fl[0] * dt; b.velocity.z += fl[1] * dt; }
    if (Math.random() < dt * .6) ripple(p.x, p.z, .25);
  }
}
