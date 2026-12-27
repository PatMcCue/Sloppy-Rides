// Detail pass, run once per level after it's built:
//  - groundGrain: a fine world-space grain multiplied into every big ground surface, so up close it reads as dirt/asphalt, not paint
//  - scatter: thousands of tiny instanced bits (weeds, pebbles, litter, leaves...) chosen per level, a handful of draw calls in all
//  - contact shadows: a soft dark patch under every prop and truck so nothing looks like it's hovering
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './kit.js';
import { rich } from './rich.js';
import { wetLights } from './wetlights.js';
import { siteU, SITE_PARS, SITE_FRAG, glowU, GLOW_PARS } from './sitemap.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];

// ---------------- ground grain ----------------
let grainTex = null;
// wet weather: 0 dry .. 1 soaked, and the colour of the sky the wet ground reflects. Read by the ground and wear shaders.
export const wetK = { value: 0 }, wetSky = { value: new THREE.Color('#7a8698') };
export function grain() {
  if (grainTex) return grainTex;
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  // value noise-ish: blotches at several sizes, then fine grit, all tileable by drawing wrapped copies
  const blot = (n, r0, r1, a) => { for (let i = 0; i < n; i++) { const x = Math.random() * S, y = Math.random() * S, r = rnd(r0, r1), v = Math.random() < .5 ? 0 : 255; g.fillStyle = `rgba(${v},${v},${v},${a * Math.random()})`; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } };
  blot(60, 20, 50, .12); blot(260, 5, 14, .14); blot(1400, 1, 3.5, .2);
  for (let i = 0; i < 9000; i++) { const v = Math.random() < .5 ? 30 : 230; g.fillStyle = `rgba(${v},${v},${v},${Math.random() * .22})`; g.fillRect(Math.random() * S, Math.random() * S, 1, 1); }
  grainTex = new THREE.CanvasTexture(c); grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping; grainTex.anisotropy = 8; return grainTex;
}
// ---------------- ground detail ----------------
// A second tiling map that gives each kind of ground its own close-up texture, picked per pixel from the colour the
// level painted there: hairline cracks and stone aggregate on blacktop and concrete, a fine mat of blades on grass,
// pebbles and damp patches on dirt, glints in snow. One RGBA texture, made once at boot (see bootSteps):
//   R: crack network (distance to the nearest Voronoi cell edge)   G: aggregate / pebbles (height)
//   B: grass blades (bright = lit blade tips)                       A: sparkle seeds + soft mottling
let detailTex = null;
export function groundDetail() {
  if (detailTex) return detailTex;
  const S = 512, N = S * S, R = new Float32Array(N), G = new Float32Array(N).fill(.5), Bc = new Float32Array(N).fill(.5), A = new Float32Array(N);
  const wrap = i => (i % S + S) % S;
  // R: cracks. Jittered points on a wrapping 9x9 grid; per pixel, the gap between the nearest two (F2 - F1) is small along cell edges.
  const C = 9, cs = S / C, pts = []; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) pts.push([(i + .15 + Math.random() * .7) * cs, (j + .15 + Math.random() * .7) * cs]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const ci = Math.floor(x / cs), cj = Math.floor(y / cs); let f1 = 1e9, f2 = 1e9;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = ci + di, jj = cj + dj, p = pts[((jj % C + C) % C) * C + ((ii % C + C) % C)], px = p[0] + Math.floor(ii / C) * S, py = p[1] + Math.floor(jj / C) * S;
      const d = Math.hypot(px - x, py - y); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
    }
    R[y * S + x] = Math.min(1, (f2 - f1) / 14);
  }
  // only some edges are real cracks: fade the network out in big patches so it reads as old patched blacktop, not a grid
  const patch = (x, y) => .5 + .5 * Math.sin(x / S * 6.283 * 2 + Math.sin(y / S * 6.283) * 1.3) * Math.sin(y / S * 6.283 * 3 + 1.1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = y * S + x; if (patch(x, y) < .45) R[k] = 1; }
  // G: aggregate. Hundreds of small stones (soft domes) plus fine grit
  for (let n = 0; n < 2600; n++) {
    const cx = Math.random() * S, cy = Math.random() * S, r = 1 + Math.random() * Math.random() * 4.5, h = (Math.random() < .7 ? 1 : -1) * (.25 + Math.random() * .3);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) { const d = Math.hypot(x - cx, y - cy) / r; if (d < 1) { const k = wrap(y) * S + wrap(x); G[k] += h * (1 - d * d) ; } }
  }
  for (let k = 0; k < N; k++) G[k] += (Math.random() - .5) * .12;
  // B: grass. Short strokes in every direction, lit tips over dark roots
  for (let n = 0; n < 26000; n++) {
    const x0 = Math.random() * S, y0 = Math.random() * S, a = Math.random() * 6.283, len = 2 + Math.random() * 5, v = Math.random() < .55 ? .3 + Math.random() * .25 : -(.15 + Math.random() * .2);
    for (let t = 0; t < len; t++) { const k = wrap(Math.round(y0 + Math.sin(a) * t)) * S + wrap(Math.round(x0 + Math.cos(a) * t)); Bc[k] += v * (t / len) * .5; }
  }
  // A: sparkle seeds (a few pixels at 1) over soft mottling (0..0.8)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) A[y * S + x] = .4 + .2 * Math.sin(x / S * 6.283 * 3 + Math.sin(y / S * 6.283 * 2) * 2) * Math.sin(y / S * 6.283 * 4 + Math.sin(x / S * 6.283 * 3));
  for (let n = 0; n < 900; n++) A[Math.floor(Math.random() * N)] = 1;
  const d = new Uint8Array(N * 4), c8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < N; k++) { d[k * 4] = c8(R[k]); d[k * 4 + 1] = c8(G[k]); d[k * 4 + 2] = c8(Bc[k]); d[k * 4 + 3] = c8(A[k]); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return (detailTex = t);
}
export const detailOn = { value: 1 }; // 0 on Low graphics

// A picture of the whole lot (see-through where the floor's own tile shows), mixed over the floor's tile inside its shader:
// `material.userData.sheet` = the texture, laid out on the mesh's own uv. Needs an aoMap at repeat 1 for that uv.
function paintOver(sh, sheet) {
  sh.uniforms.sheetMap = { value: sheet };
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sheetMap; float sheetA = 0.0;')
    .replace('#include <map_fragment>', '#include <map_fragment>\n{ vec4 sP = texture2D(sheetMap, vAoMapUv); sheetA = sP.a; diffuseColor.rgb = mix(diffuseColor.rgb, sP.rgb, sheetA); }')
    .replace('#include <aomap_fragment>', 'vec3 sInd = reflectedLight.indirectDiffuse;\n#include <aomap_fragment>\nreflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, sInd, sheetA);'); // the lawn's light and shade stays off the paths
}
function patchGrain(mat, strength) {
  if (mat.userData.grain) return; mat.userData.grain = true;
  const X = mat.userData.groundExtra, t = grain(), glow = !!rich.build; // groundExtra: a level's own few lines for its floor (the lake's ice), { key, frag, frag2; pre + skip = lines before the detail and a test (' && ...') that leaves it out where frag paints over it anyway } // High only: signs and headlights on the wet ground (wetlights.js); other presets never compile it
  mat.onBeforeCompile = sh => {
    if (mat.userData.sheet) paintOver(sh, mat.userData.sheet);
    Object.assign(sh.uniforms, siteU, glowU); if (glow) Object.assign(sh.uniforms, wetLights.uniforms);
    sh.uniforms.grainMap = { value: t }; sh.uniforms.grainK = { value: strength }; sh.uniforms.wetK = wetK; sh.uniforms.wetSky = wetSky; sh.uniforms.detailMap = { value: groundDetail() }; sh.uniforms.detailOn = detailOn;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrainW; varying float vGrainY;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrainW = (modelMatrix * vec4(transformed, 1.0)).xz; vGrainY = (modelMatrix * vec4(transformed, 1.0)).y;' + (glow ? '\nvSrcW = (modelMatrix * vec4(transformed, 1.0)).xyz;' : ''));
    if (glow) sh.vertexShader = 'varying vec3 vSrcW;\n' + sh.vertexShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat gSpark = 0.0; float iSnow = 0.0;\nvarying vec2 vGrainW; uniform sampler2D grainMap; uniform float grainK; uniform float wetK; uniform vec3 wetSky; uniform sampler2D detailMap; uniform float detailOn;' + SITE_PARS + GLOW_PARS + (glow ? 'float gHard = 0.0; float gSoft = 0.0; vec2 gBump = vec2(0.0);' + wetLights.pars : ''))
      .replace('#include <map_fragment>', `#include <map_fragment>
        float gUp = smoothstep(0.55, 0.85, dot(normalize(vNormal), normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
        float gA = texture2D(grainMap, vGrainW * 0.31).r, gB = texture2D(grainMap, vGrainW * 0.047 + 0.37).r, gDist = length(vViewPosition), gC = gDist < 60.0 ? mix(texture2D(grainMap, vGrainW * 1.7).r, 0.5, smoothstep(40.0, 60.0, gDist)) : 0.5;
        diffuseColor.rgb *= 1.0 + gUp * grainK * ((gA - 0.5) * 0.85 + (gB - 0.5) * 0.7 + (gC - 0.5) * 0.55);
        ${X?.pre || ''}if (detailOn > 0.5 && gUp > 0.0 && gDist < 140.0${X?.skip || ''}) { // far ground is a few pixels a metre: nothing to add there
          // what kind of ground this pixel is, from the colour the level painted (linear rgb)
          vec3 gc = diffuseColor.rgb; float gMx = max(max(gc.r, gc.g), gc.b), gMn = min(min(gc.r, gc.g), gc.b), gSat = (gMx - gMn) / (gMx + 1e-4);
          float wSnow = smoothstep(0.38, 0.6, gMx) * (1.0 - smoothstep(0.1, 0.22, gSat));
          float wGrass = smoothstep(0.18, 0.4, gSat) * smoothstep(0.0, 0.04, gc.g - max(gc.r, gc.b) * 0.92) * (1.0 - wSnow);
          float wHard = (1.0 - smoothstep(0.12, 0.26, gSat)) * (1.0 - wSnow);
          float wDirt = clamp(1.0 - wGrass - wSnow - wHard, 0.0, 1.0);
          float fNear = 1.0 - smoothstep(18.0, 60.0, gDist), fMid = 1.0 - smoothstep(40.0, 140.0, gDist);
          vec4 dB = texture2D(detailMap, vGrainW * 0.6 + 0.37), dC = fNear > 0.0 ? texture2D(detailMap, vGrainW * 2.1 + 0.71) : vec4(0.5); // the finest layer is gone by 60 m
          float crack = wHard > 0.02 ? (1.0 - smoothstep(0.0, 0.09, texture2D(detailMap, vGrainW * 0.085).r)) * fMid : 0.0, // only blacktop pays for the crack lookup
                agg = (dC.g - 0.5) * fNear + (dB.g - 0.5) * 0.6 * fMid;
          float gM = 1.0;
          gM *= 1.0 + wHard * (agg * 0.4 - crack * 0.5);                                    // stone aggregate, hairline cracks
          gM *= 1.0 + wGrass * ((dC.b - 0.5) * 0.9 * fNear + (dB.b - 0.5) * 0.55 * fMid);       // a mat of blades
          gM *= 1.0 + wDirt * (agg * 0.6 + (gB - 0.5) * 0.5 * fMid);                        // pebbles, damp patches
          gM *= 1.0 + wSnow * ((dB.a - 0.4) * 0.12 * fMid);                                     // wind-packed drifts
          ${glow ? 'gHard = max(wHard, (1.0 - smoothstep(0.06, 0.14, gMx)) * (1.0 - wGrass)) * gUp; gSoft = wGrass; gBump = vec2(dB.g - 0.5 + (dC.g - 0.5) * 0.4, dB.a - 0.4 + (dC.b - 0.5) * 0.4) * fNear;' : ''}
          diffuseColor.rgb *= mix(1.0, gM, gUp);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.08, 1.1, 0.8), wGrass * clamp(dC.b - 0.55, 0.0, 1.0) * 1.6 * fNear); // sunlit tips go yellow-green
          gSpark = wSnow * step(0.985, dC.a) * fNear;                                           // snow glints, added after lighting
        }${SITE_FRAG}${X ? X.frag : ''}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (X?.frag2 || ''))
      .replace('#include <opaque_fragment>', `
      float wetHere = wetK, wPud = smoothstep(0.52, 0.64, gB); // how wet this bit is; the low spots where water stands
      ${glow ? 'if (rich > 0.5) wetHere = max(wetHere, uDamp * smoothstep(0.1, 0.5, gHard) * (0.7 + 0.25 * smoothstep(0.545, 0.59, gB + gBump.x * 0.02)));' : ''}
      if (wetHere > 0.0 && vGrainY < siteDryTop - 0.5) { vec2 dIn = min(vGrainW - siteDry.xy, siteDry.zw - vGrainW); wetHere *= 1.0 - 0.9 * smoothstep(0.0, 3.0, min(dIn.x, dIn.y)); } // under a roof: only what blows in at the edges
      if (wetHere > 0.0) { // rain: dark, shiny, and the sky reflected at a glance (a toon ramp has no specular of its own)
        vec3 wUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float wU = clamp(dot(normal, wUp), 0.0, 1.0);
        float wF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight = outgoingLight * (1.0 - 0.3 * wetHere * wU) + wetSky * wetHere * wU * (0.05 + 0.8 * wF) * (0.45 + 0.75 * wPud); }
      ${glow ? `if (rich > 0.5 && uSrcN > 0 && gDist < 120.0) outgoingLight += gUp * wetLights(vSrcW, diffuseColor.rgb, wetHere * (1.0 - 0.95 * gSoft) * mix(0.55, 1.0, wPud), mix(0.15, 0.04, wPud * wetHere), gBump * mix(0.12, 0.02, wPud));` : ''}
      if (glowK > 0.0) outgoingLight += diffuseColor.rgb * SITE_GLOW(vGrainW) * 0.8 * (1.0 - smoothstep(siteTop + 1.5, siteTop + 3.0, vGrainY)); // not up on a deck over the lamps
      outgoingLight += vec3(0.9, 0.95, 1.0) * gSpark * 0.8;
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'grain5' + strength + glow + (X?.key || '') + (mat.userData.sheet ? 'sheet' : ''); mat.needsUpdate = true;
}
export function groundGrain(g, strength = .55) { // strength 0 (Low graphics): only notes which meshes are the ground, so they're drawn last (fastloop.js)
  g.detailOn = detailOn; // test hook: 0 turns the per-surface detail off for A/B shots
  const box = new THREE.Box3(), size = new THREE.Vector3(); g.S.updateMatrixWorld(true);
  g.S.traverse(m => {
    if (!m.isMesh || !m.receiveShadow || m.isInstancedMesh || !m.material || Array.isArray(m.material) || m.material.transparent) return;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld).getSize(size);
    // the floor, fields and lots: anything big and flat, plus the terrain (whose hills past the fence made it too tall
    // for the flat test, so the rally and camp ground never got grain at all)
    const big = size.x > 40 && size.z > 40 && size.y < Math.max(size.x, size.z) * .25, lot = Math.min(size.x, size.z) > (rich.build ? 6 : 10) && size.y < .6; // High: narrow roads too, or they'd be the one dry thing in the rain
    if (big || lot || m === g.terrain?.mesh || m.userData.ground) { if (m.material.onBeforeCompile && !m.material.userData.grain && String(m.material.onBeforeCompile).length > 30) return; if (strength > 0) patchGrain(m.material, strength); else if (m.material.userData.sheet) { const mat = m.material; mat.onBeforeCompile = sh => paintOver(sh, mat.userData.sheet); mat.customProgramCacheKey = () => 'sheet'; mat.needsUpdate = true; } m.material.userData.floor = true; m.material.depthFunc = THREE.LessDepth; } // drawn smallest first; far off, where a road and the dirt under it are as good as level, what's there already stays
  });
}

// ---------------- scatter ----------------
const C = (...a) => a.map(h => new THREE.Color(h));
function blades(n = 6, h = .32, w = .05) { // a tuft: thin tapering blades fanned out, dark at the root
  const pos = [], col = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rnd(-.3, .3), lean = rnd(.1, .45), hh = h * rnd(.6, 1.2), ca = Math.cos(a), sa = Math.sin(a);
    // each blade bends: straight-ish at the root, curling over toward the tip (two segments and a point)
    const bx = ca * .03, bz = sa * .03, mx = ca * (.03 + lean * hh * .3), mz = sa * (.03 + lean * hh * .3), tx = ca * (.03 + lean * hh), tz = sa * (.03 + lean * hh), px = -sa * w / 2, pz = ca * w / 2, my = hh * .55, ty = hh * (1 - lean * .35);
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, mx + px * .7, my, mz + pz * .7,
      bx - px, 0, bz - pz, mx + px * .7, my, mz + pz * .7, mx - px * .7, my, mz - pz * .7,
      mx - px * .7, my, mz - pz * .7, mx + px * .7, my, mz + pz * .7, tx, ty, tz);
    col.push(.4, .4, .4, .4, .4, .4, .75, .75, .75, .4, .4, .4, .75, .75, .75, .75, .75, .75, .75, .75, .75, .75, .75, .75, 1.05, 1.05, 1.05);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  return geo;
}
const vc = (geo, v = 1) => { const n = geo.attributes.position.count; geo.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n * 3).fill(v), 3)); if (geo.index) geo = geo.toNonIndexed(); return geo; };
const at = (geo, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s)));
const strip = g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
const merge = list => mergeGeometries(list.map(strip));

const KIND = {
  weeds: { geo: () => blades(12, .4, .05), cols: C('#7a8a3a', '#8a9a48', '#9a8a4a', '#6a7a30'), side: true, n: 1, s: [.7, 1.5] },
  grass: { geo: () => blades(16, .3, .04), cols: C('#5a9a3a', '#6aaa42', '#4a8a30', '#7ab04a'), side: true, n: 1, s: [.8, 1.4] },
  drygrass: { geo: () => blades(13, .32, .035), cols: C('#c8a860', '#b89a58', '#d8b870', '#a88a48'), side: true, n: 1, s: [.7, 1.4] },
  pebbles: { geo: () => merge([0, 1, 2, 3].map(() => at(vc(new THREE.IcosahedronGeometry(rnd(.04, .09), 0), rnd(.8, 1)), rnd(-.25, .25), .02, rnd(-.25, .25), rnd(0, 3), rnd(0, 3), 0))), cols: C('#8a8478', '#6e6a62', '#a09a8c', '#7a6a58'), n: 1, s: [.7, 1.6], flat: .6 },
  rocks: { geo: () => vc(new THREE.IcosahedronGeometry(.28, 0)), cols: C('#9a7a5a', '#8a6a4a', '#aa8a68', '#7a6050'), n: 1, s: [.5, 1.8], flat: .55, sink: .08 },
  litter: { geo: () => merge([
    at(vc(new THREE.CylinderGeometry(.035, .035, .12, 8), .95), 0, .035, 0, 0, 0, Math.PI / 2),                                  // a can on its side
    at(vc(new THREE.PlaneGeometry(.16, .2), 1), .25, .006, .1, -Math.PI / 2, rnd(0, 3), 0),                                           // a receipt
    at(vc(new THREE.CylinderGeometry(.05, .035, .14, 8), 1), -.2, .05, -.12, 0, 0, Math.PI / 2 - .2),                                // a cup
  ]), cols: C('#d23a2a', '#f4f0e8', '#3a7ad0', '#e8c23a', '#ffffff'), n: 1, s: [.8, 1.2] },
  fries: { geo: () => merge([at(vc(new THREE.BoxGeometry(.1, .1, .06), 1), 0, .05, 0), ...[0, 1, 2, 3, 4].map(i => at(vc(new THREE.BoxGeometry(.015, .11, .015), 1.6), -.03 + i * .015, .11, 0, 0, 0, rnd(-.3, .3))), ...[0, 1, 2].map(() => at(vc(new THREE.BoxGeometry(.014, .014, .09), 1.6), rnd(-.2, .2), .007, rnd(-.2, .2), 0, rnd(0, 3), 0))]), cols: C('#d62a1e', '#e8302a'), n: 1, s: [.9, 1.3] },
  leaves: { geo: () => merge([0, 1, 2, 3, 4].map(() => at(vc(new THREE.CircleGeometry(.06, 4), rnd(.7, 1)), rnd(-.3, .3), .008, rnd(-.3, .3), -Math.PI / 2 + rnd(-.3, .3), rnd(0, 6), 0))), cols: C('#c86a2a', '#d8a02a', '#8a4a20', '#a8782a'), side: true, n: 1, s: [.8, 1.6] },
  flowers: { geo: () => merge([blades(5, .22, .035), ...[0, 1, 2].map(() => at(vc(new THREE.IcosahedronGeometry(.035, 0), 1.4), rnd(-.06, .06), rnd(.2, .28), rnd(-.06, .06)))]), cols: C('#e8d84a', '#f4f0f8', '#d86ab0', '#8a6ad8'), side: true, n: 1, s: [.8, 1.3] },
  snow: { geo: () => vc(new THREE.SphereGeometry(.3, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2)), cols: C('#f4f8ff', '#e8eef8', '#dce4f0'), n: 1, s: [.5, 2.2], flat: .45 },
  sage: { geo: () => merge([0, 1, 2, 3, 4].map(() => at(vc(new THREE.IcosahedronGeometry(rnd(.14, .22), 0), rnd(.7, 1.1)), rnd(-.16, .16), rnd(.1, .22), rnd(-.16, .16)))), cols: C('#8a9a7a', '#7a8a6a', '#9aa880', '#a8a078'), n: 1, s: [.8, 1.8] },
  popcorn: { geo: () => merge([0, 1, 2, 3, 4, 5].map(() => at(vc(new THREE.IcosahedronGeometry(.025, 0), 1), rnd(-.2, .2), .02, rnd(-.2, .2)))), cols: C('#fff8e0', '#f8e8b0'), n: 1, s: [.8, 1.6] },
  shells: { geo: () => merge([0, 1, 2].map(() => at(vc(new THREE.SphereGeometry(.045, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2), 1), rnd(-.2, .2), 0, rnd(-.2, .2), 0, rnd(0, 3), 0, 1))), cols: C('#f4e8d8', '#e8c8b0', '#f8f0e8', '#d8b8a0'), n: 1, s: [.8, 1.6], flat: .5 },
  spikes: { geo: () => merge([0, 1, 2].map(() => at(vc(new THREE.BoxGeometry(.03, .03, .16), .8), rnd(-.25, .25), .015, rnd(-.25, .25), 0, rnd(0, 3), 0))), cols: C('#5a4a40', '#6a4a30', '#4a4440'), n: 1, s: [.9, 1.2] },
};
// how many clusters of each per level, and how tight they bunch
const PLAN = {
  railyard: [['weeds', 260, 4], ['pebbles', 420, 3], ['spikes', 120, 1], ['litter', 90, 1], ['drygrass', 120, 3]],
  school: [['grass', 360, 5], ['litter', 140, 1], ['leaves', 160, 3], ['fries', 30, 1], ['pebbles', 140, 2]],
  rally: [['grass', 520, 6], ['drygrass', 220, 4], ['flowers', 180, 4], ['pebbles', 260, 3], ['rocks', 70, 2], ['leaves', 120, 3]],
  pier: [['shells', 220, 3], ['litter', 120, 1], ['drygrass', 140, 4], ['fries', 40, 1], ['pebbles', 160, 2]],
  drivein: [['weeds', 240, 4], ['popcorn', 160, 2], ['litter', 150, 1], ['pebbles', 260, 3], ['drygrass', 120, 3]],
  mall: [['litter', 280, 1], ['leaves', 200, 3], ['weeds', 120, 2], ['fries', 50, 1], ['pebbles', 120, 2]],
  lake: [['snow', 360, 4], ['pebbles', 120, 2], ['drygrass', 120, 3], ['litter', 40, 1]],
  camp: [['grass', 460, 5], ['flowers', 160, 4], ['pebbles', 200, 3], ['leaves', 90, 3], ['drygrass', 120, 3]],
  stadium: [['pebbles', 420, 3], ['litter', 90, 1], ['popcorn', 90, 2], ['rocks', 50, 2]],
  campus: [['grass', 420, 5], ['flowers', 160, 4], ['leaves', 80, 3], ['litter', 90, 1], ['pebbles', 120, 2]],
  park: [['grass', 420, 5], ['leaves', 360, 4], ['flowers', 110, 4], ['litter', 110, 1], ['pebbles', 90, 2]],
  desert: [['sage', 200, 2], ['rocks', 220, 3], ['pebbles', 380, 3], ['drygrass', 200, 3], ['litter', 70, 1]],
};

// what each growing thing will grow on, and how readily (weeds do find the cracks)
const NEEDS = {
  grass: { grass: 1, dirt: .35 }, flowers: { grass: 1, dirt: .15 }, weeds: { grass: 1, dirt: 1, sand: 1, hard: .22 }, drygrass: { grass: 1, dirt: 1, sand: 1, hard: .12, snow: .5 }, sage: { dirt: 1, sand: 1, grass: 1, hard: .1 },
};
export function scatter(g, quality = 1) {
  const plan = PLAN[g.level.id]; if (!plan) return;
  const B = g.bounds, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sv = new THREE.Vector3();
  const near = g.pickupSpots.length ? g.pickupSpots : null;
  // where we'll check against props so bits don't poke through them
  const props = g.breakables.map(b => { const c = b.center(); return [c.x, c.z, Math.min(b.radius, 3) * .7]; });
  const tufts = new Map(); g.trample = (x, z, r) => trample(tufts, x, z, r);
  for (let [kind, clusters, spread] of plan) {
    const K = KIND[kind], geo = K.geo(), grassy = kind === 'grass' && quality > .5 ? .9 : /grass|weeds/.test(kind) ? 1.6 : 1; clusters = Math.round(clusters * grassy); // fuller lawns and verges (lawn grass is thinner where grass.js lays its carpet of blades near each player)
    const n = Math.round(clusters * quality * (spread > 1 ? spread * .8 : 1));
    const mat = toon('#fff', { vc: true, side: K.side ? THREE.DoubleSide : THREE.FrontSide });
    const im = new THREE.InstancedMesh(geo, mat, n); im.receiveShadow = true; im.castShadow = false; im.frustumCulled = false;
    let k = 0;
    for (let c = 0; c < clusters * quality && k < n; c++) {
      let cx, cz;
      if (near && Math.random() < .55) { const p = pick(near), a = rnd(0, 6.28), d = rnd(4, 40); cx = p.x + Math.cos(a) * d; cz = p.z + Math.sin(a) * d; }
      else { cx = rnd(-B.x, B.x); cz = rnd(-B.z, B.z); }
      const per = spread > 1 ? Math.max(1, Math.round(rnd(.5, 1.5) * spread)) : 1;
      for (let i = 0; i < per && k < n; i++) {
        const x = cx + (per > 1 ? rnd(-1, 1) * spread * .5 : 0), z = cz + (per > 1 ? rnd(-1, 1) * spread * .5 : 0);
        if (Math.abs(x) > B.x + 8 || Math.abs(z) > B.z + 8) continue;
        if (props.some(([px, pz, r]) => (px - x) ** 2 + (pz - z) ** 2 < r * r)) continue;
        if (g.isWater?.(x, z)) continue; // nothing growing out of the lake
        if (g.mudAt?.(x, z, 1.15)) continue; // nor out of the middle of a bog
        const h = g.heightAt(x, z), y = g.groundAt(x, z, h + 1.5);
        if (y == null || Math.abs(y - h) > .3) continue;
        if (NEEDS[kind] && g.surface) { const on = g.surface.sample(x, z, y).kind; if (!(NEEDS[kind][on] > Math.random())) continue; } // no lawn on the paving, no blossom on the blacktop
        const s = rnd(K.s[0], K.s[1]);
        Q.setFromEuler(E.set(K.side ? rnd(-.1, .1) : 0, rnd(0, 6.28), K.side ? rnd(-.1, .1) : 0));
        M.compose(P.set(x, y - (K.sink || 0) * s, z), Q, Sv.set(s, s * (K.flat || 1), s)); im.setMatrixAt(k, M);
        if (TRAMPLE[kind]) { const key = Math.floor(x / TC) * 4096 + Math.floor(z / TC), cell = tufts.get(key); const e = [im, k, x, z, TRAMPLE[kind]]; if (cell) cell.push(e); else tufts.set(key, [e]); }
        im.setColorAt(k, pick(K.cols).clone().multiplyScalar(rnd(.85, 1.1))); k++;
      }
    }
    im.count = k; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    if (k) { g.S.add(im); (g.noBake || (g.noBake = [])).push(im); }
  }
}

// ---------------- trampling ----------------
// A tyre rolling over grass, weeds or flowers flattens them into the rut (squashed, laid over, darkened as if muddied);
// snow lumps get packed down. Each tuft goes down once and stays down. The scatter is bucketed into TC-metre cells
// so a wheel only looks at the few tufts around it.
const TC = 1.5, TRAMPLE = { grass: 'blade', weeds: 'blade', drygrass: 'blade', flowers: 'blade', snow: 'lump', sage: 'bush' };
const _tm = new THREE.Matrix4(), _tp = new THREE.Vector3(), _tq = new THREE.Quaternion(), _ts = new THREE.Vector3(), _tc = new THREE.Color(), _te = new THREE.Euler(), _tq2 = new THREE.Quaternion();
const MUD = new THREE.Color('#4a3a24');
function trample(tufts, x, z, r) {
  const cx = Math.floor(x / TC), cz = Math.floor(z / TC);
  for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
    const cell = tufts.get(i * 4096 + j); if (!cell) continue;
    for (let n = cell.length - 1; n >= 0; n--) {
      const [im, k, tx, tz, how] = cell[n]; if ((tx - x) ** 2 + (tz - z) ** 2 > r * r) continue;
      cell[n] = cell[cell.length - 1]; cell.pop(); // down for good
      im.getMatrixAt(k, _tm); _tm.decompose(_tp, _tq, _ts);
      if (how === 'lump') _ts.set(_ts.x * 1.25, _ts.y * .28, _ts.z * 1.25);
      else { _ts.set(_ts.x * 1.15, _ts.y * (how === 'bush' ? .45 : .22), _ts.z * 1.15); _tq.multiply(_tq2.setFromEuler(_te.set(rnd(-.5, .5), 0, rnd(-.5, .5)))); }
      im.setMatrixAt(k, _tm.compose(_tp, _tq, _ts));
      if (im.instanceColor) { im.getColorAt(k, _tc); if (how === 'lump') _tc.multiplyScalar(.86); else _tc.lerp(MUD, .45).multiplyScalar(.8); im.setColorAt(k, _tc); im.instanceColor.addUpdateRange(k * 3, 3); im.instanceColor.needsUpdate = true; }
      im.instanceMatrix.addUpdateRange(k * 16, 16); im.instanceMatrix.needsUpdate = true;
    }
  }
}

// ---------------- contact shadows ----------------
let blobTex = null;
function blob() {
  if (blobTex) return blobTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(.45, 'rgba(0,0,0,.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S); blobTex = new THREE.CanvasTexture(c); return blobTex;
}
export function contactShadows(g) {
  const items = [], TS = 8;
  for (const b of g.breakables) { if (b.radius > 9 || b.noBlob) continue; items.push({ b, r: Math.min(3.2, b.radius * .9 + .2) }); }
  if (g.quirks) for (const q of g.quirks) if (q.pos) items.push({ q, r: { castle: 4.6, mattress: 3, striker: 1.2, cow: 1.4, tubeMan: .9, gumball: .7, pitcher: 1 }[q.kind] || 1 });
  const mat = new THREE.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, color: '#000', opacity: 1 });
  mat.color.set('#fff'); // the texture carries the darkness
  const im = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, items.length + TS); im.frustumCulled = false; im.renderOrder = 1;
  g.S.add(im); (g.noBake || (g.noBake = [])).push(im);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sv = new THREE.Vector3();
  const ground = new Map();
  const place = (i, x, z, yRef, r, k) => {
    let gy = ground.get(i); if (gy == null || Math.abs(gy.x - x) + Math.abs(gy.z - z) > .5) { const y = g.groundAt(x, z, yRef + .5); gy = { x, z, y }; ground.set(i, gy); }
    if (gy.y == null || k <= .02) { M.makeScale(0, 0, 0); im.setMatrixAt(i, M); return; }
    const lift = Math.max(0, yRef - gy.y), f = Math.max(0, 1 - lift / 4) * k, s = r * 2 * (.55 + .45 * f) * (1 + lift * .1);
    if (f < .05) M.makeScale(0, 0, 0); else M.compose(P.set(x, gy.y + .03, z), Q.identity(), Sv.set(s, 1, s)); im.setMatrixAt(i, M);
  };
  let tick = 0;
  const update = () => {
    tick++;
    items.forEach((it, i) => {
      if (it.q) { const p = it.q.at || it.q.pos; place(i, p.x, p.z, p.y, it.r, 1); return; }
      const b = it.b; if (b.burntOut) { place(i, 0, 0, 0, 0, 0); return; }
      const moving = b.body && b.body.type === 1; // dynamic
      if (!moving && tick > 2 && !b.broken) return; // static things only need placing once
      const c = b.center(); place(i, c.x, c.z, c.y - b.radius * .5, it.r, b.broken && !moving ? .5 : 1);
    });
    // trucks come and go (respawns, wrecks), so they get a few slots filled fresh each frame
    const ts = [...g.trucks, ...g.wrecks.map(w => w.truck)];
    for (let k = 0; k < TS; k++) { const i = items.length + k, t = ts[k]; if (!t || !t.body) { M.makeScale(0, 0, 0); im.setMatrixAt(i, M); continue; } ground.delete(i); const p = t.body.position; place(i, p.x, p.z, p.y - .8, 2.5, t.dead ? .7 : 1); }
    im.instanceMatrix.needsUpdate = true;
  };
  update(); update(); update();
  (g.tickers || (g.tickers = [])).push(update);
}
