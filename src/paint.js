// Truck close-ups (the High setting's extras rung, rich.js): paint and chrome that mirror the lot around them, scratches with
// depth, and dents that crack the paint down to primer and bare steel.
//
// Where it all hangs:
//  - dressTruck() marks a truck's sheet metal (the dentable, vertex-coloured toon panels) before surface.js wears it, and gives its
//    shapes one more attribute, `dentK`: x = paint knocked off by a dent, y = scratched. kit.js dentPanel() fills it in as hits land.
//  - surface.js splices PAINT_* below into the wear shader of marked materials. No extra passes, lights or draw calls; everything sits
//    behind `richK > 0.5` and a distance check, so the rung below pays for a branch and trucks across the lot pay for nothing.
//  - the reflection is the lot, photographed once from the player's spawn as the match starts (a face at a time, waterkit.js) and never
//    again. Paint reads the cube itself; chrome, steel and glass get the blurred copy in place of the stock studio one, which
//    costs them the same single lookup as before and needs no new shader (same size, 256).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { rich } from './rich.js';
import { cubeShot, shootFace } from './waterkit.js';
import { chrome } from './kit.js';

const SIZE = 256; // the stock environment map's size: a different one would mean another build of every metal shader
const paintEnv = { value: null }; let garage = null;

// Scratches, tiling once a metre and a bit, long side along u. R = hairlines, G = gouges (0 at the lip, 1 at the bottom), B = how worn the
// panel has to be before that line shows, A = the ragged pattern paint flakes off in.
let tex = null;
function scratchTex() {
  if (tex) return tex;
  const S = 512, N = S * S, R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N).fill(1), A = new Float32Array(N);
  let seed = 4177; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const line = (to, len, half, lean, deep) => {
    const x0 = rnd() * S, y0 = rnd() * S, bend = (rnd() - .5) * len * .1, rank = rnd(), wob = rnd() * 6;
    for (let i = 0; i <= len; i++) {
      const u = i / len, h = half * Math.min(1, u * 9, (1 - u) * 3.5) * (.75 + .25 * Math.sin(u * 40 + wob)), y = y0 + lean * i + bend * u * u;
      for (let j = Math.floor(y - h - 4); j <= y + h + 4; j++) { // the rank reaches past the line's edge, or blending with its neighbours would eat the line away
        const v = Math.max(0, Math.min(1, (h + 1.2 - Math.abs(j - y)) / (h + 1.2))) * deep, k = (((j % S) + S) % S) * S + (Math.floor(x0 + i) % S);
        if (v > to[k]) to[k] = v; if (v > 0 || B[k] === 1) B[k] = rank;
      }
    }
  };
  for (let i = 0; i < 260; i++) line(R, 30 + rnd() * 190, .5 + rnd() * .4, (rnd() - .5) * .7, .4 + rnd() * .6);
  for (let i = 0; i < 34; i++) { const lean = (rnd() - .5) * .5; line(G, 70 + rnd() * 230, 1.8 + rnd() * 3.4, lean, 1); }
  // flakes: distance between the nearest two of a scatter of points, at two sizes, gives torn plates with sharp corners
  for (const [cells, amp] of [[9, .62], [23, .38]]) {
    const px = [], c = S / cells; for (let i = 0; i < cells * cells; i++) px.push(rnd(), rnd(), rnd());
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const cx = Math.floor(x / c), cy = Math.floor(y / c); let best = 9, id = 0;
      for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
        const q = (((cy + j + cells) % cells) * cells + (cx + i + cells) % cells) * 3, d = Math.hypot(cx + i + px[q] - x / c, cy + j + px[q + 1] - y / c);
        if (d < best) { best = d; id = px[q + 2]; }
      }
      A[y * S + x] += amp * (id * .75 + Math.max(0, 1 - best) * .25);
    }
  }
  const d = new Uint8Array(N * 4); for (let k = 0; k < N; k++) { d[k * 4] = R[k] * 255; d[k * 4 + 1] = G[k] * 255; d[k * 4 + 2] = B[k] * 255; d[k * 4 + 3] = Math.min(1, A[k]) * 255; }
  tex = new THREE.DataTexture(d, S, S); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

export function paintUniforms(sh) { sh.uniforms.richK = rich; sh.uniforms.paintEnv = paintEnv; sh.uniforms.scratchMap = { value: scratchTex() }; }
export const PAINT_VERT = 'attribute vec2 dentK; varying vec2 vDentK;';
export const PAINT_PARS = `varying vec2 vDentK; uniform float richK; uniform samplerCube paintEnv; uniform sampler2D scratchMap;`;
// after the grime, before the mud: what's left of the paint. pNear fades it all out with distance; pBare = bare steel, pH = height of the surface
export const PAINT_COLOR = `
        float pNear = richK > 0.5 ? 1.0 - smoothstep(32.0, 46.0, length(vViewPosition)) : 0.0, pBare = 0.0, pGloss = 1.0 - wDirt * 0.7;
        if (pNear > 0.0 && vDentK.x + vDentK.y > 0.01) {
          vec3 pq = vWearP * 0.8, px = dFdx(pq), py = dFdy(pq); // lines run along the truck; the face picks the plane, so one lookup does
          bool pSide = wW.x > 0.5, pTop = !pSide && wW.y > 0.5; vec2 pU = pSide ? pq.zy : pTop ? pq.zx : pq.xy, pUx = pSide ? px.zy : pTop ? px.zx : px.xy, pUy = pSide ? py.zy : pTop ? py.zx : py.xy;
          vec4 pT = textureGrad(scratchMap, pU, pUx, pUy), pT2 = textureGrad(scratchMap, pU + vec2(0.0, 0.004), pUx, pUy); // and one 5 mm up, for the lit and shaded lips
          float pShow = smoothstep(pT.b - 0.08, pT.b + 0.08, vDentK.y * 1.25), pHair = pT.r * pShow, pCut = pT.g * pShow;
          float pFl = vDentK.x + (pT.a - 0.5) * 0.75 - 0.42, pW = max(0.02, fwidth(vDentK.x) + length(vec2(dFdx(pT.a), dFdy(pT.a))) * 0.4); // how far past flaking this spot is, and a pixel's worth of that
          float pPrimer = max(smoothstep(-pW, pW, pFl), smoothstep(0.08, 0.35, pCut)) * pNear;
          pBare = max(smoothstep(-pW, pW, pFl - 0.08), smoothstep(0.3, 0.7, pCut)) * pNear;
          float pLip = ((pT.g - pT2.g) * pShow + clamp(pT.a - pT2.a, -0.3, 0.3) * 1.6 * smoothstep(-0.05, 0.0, pFl) * (1.0 - smoothstep(0.1, 0.2, pFl))) * pNear;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.7 + 0.16, pHair * 0.6 * pNear);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.33, 0.3), pPrimer);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.345, 0.35) * (0.6 + 0.5 * wC + 0.45 * pT.r), pBare);
          diffuseColor.rgb *= clamp(1.0 + pLip * 1.3, 0.25, 1.8);
          pGloss *= 1.0 - max(pPrimer, pHair * 0.5);
        }`;
export const PAINT_LIGHT = `
      if (pNear > 0.0) {
        vec3 pV = normalize(vViewPosition), pR = inverseTransformDirection(reflect(-pV, normal), viewMatrix);
        float pF = pow(1.0 - clamp(dot(normal, pV), 0.0, 1.0), 4.0), pSoot = smoothstep(0.1, 0.7, vColor.g);
        vec3 pE = textureLod(paintEnv, pR, 1.0 + length(vViewPosition) * 0.05 + pBare * 4.0).rgb;
        float pK = pGloss * pSoot * pNear;
        outgoingLight = outgoingLight * (1.0 - 0.45 * pF * pK) + pE * (0.09 + 0.6 * pF) * pK;           // clear coat over the paint
        outgoingLight = mix(outgoingLight, outgoingLight * 0.75 + dot(pE, vec3(0.3, 0.5, 0.2)) * vec3(0.3, 0.3, 0.295) * (0.35 + 0.65 * pSoot), pBare); // steel
        #if NUM_DIR_LIGHTS > 0
          float pLit = smoothstep(0.35, 0.8, dot(reflectedLight.directDiffuse, vec3(1.0)) * PI / (dot(diffuseColor.rgb * directionalLights[0].color, vec3(1.0)) + 1e-3)); // in the sun, not in shade
          float pS = max(dot(normal, normalize(pV + directionalLights[0].direction)), 0.0);
          outgoingLight += directionalLights[0].color * pLit * pNear * pSoot * (pow(pS, 260.0) * 0.8 * pGloss + pow(pS, 28.0) * 0.1 * pBare);
        #endif
      }`;

// Mark a truck's sheet metal and point its metal and glass at the lot. Before sharpen() wears it and before it's batched.
export function dressTruck(roots, env = null) {
  for (const r of roots) r.traverse(o => {
    if (!o.isMesh || o.userData.outline || o.userData.lodProxy) return;
    let painted = false;
    for (const m of [].concat(o.material)) {
      if (m.isMeshToonMaterial && m.vertexColors && !m.transparent && !m.userData.wear) m.userData.paint = true;
      if (m.userData.paint) painted = true;
      if (env) mirror(m, env);
    }
    const g = o.geometry; if (painted && !g.attributes.dentK) g.setAttribute('dentK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  });
}
function mirror(m, env) { if (m.isMeshStandardMaterial && !m.transparent && m.metalness >= .5) { m.envMap = env; m.envMapIntensity = .9; } }

// the lot's photograph: set up (in the sky's colour) as the match is built, so shaders are made with the final maps
export function capturePaintEnv(g, R) {
  const p = g.player.truck.body.position, J = cubeShot(g, R, new THREE.Vector3(p.x, p.y + 2.2, p.z), SIZE, true);
  g.paintEnv = J.target.texture; g._paintJob = J; mirror(chrome(), g.paintEnv);
  (g.cleanups || (g.cleanups = [])).push(() => {
    J.pm.dispose(); J.target.dispose(); J.rt.dispose(); g._paintJob = null; paintEnv.value = garage;
    const c = chrome(); c.envMap = null; c.envMapIntensity = 1; // shared with the garage
  });
}
export function tickPaintEnv(g, R) {
  const J = g._paintJob; if (!J || g._envJob) return; // the water's own shots go first
  if (shootFace(g, R, J, [...g.truckBatch.drawn()])) { J.pm.dispose(); g._paintJob = null; paintEnv.value = J.rt.texture; } // only now: a cube can't be read while it's being drawn
}
// the menus: the studio the stock environment is made of
export function garageEnv(R) {
  if (garage) return;
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const room = new RoomEnvironment(), tone = R.toneMapping; R.toneMapping = THREE.NoToneMapping; new THREE.CubeCamera(.1, 100, rt).update(R, room); R.toneMapping = tone; room.dispose();
  garage = paintEnv.value = rt.texture;
}
