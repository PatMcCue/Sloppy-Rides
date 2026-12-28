// Surface wear for everything that isn't ground: walls, props, trucks, signs.
// The world is drawn in code with flat colours, which up close reads as plastic. This multiplies a little
// grime into every lit material: three sizes of the ground's grain texture, projected from all three axes
// (triplanar, so no UVs are needed and nothing stretches), in the mesh's own space so the pattern rides along
// with a moving truck instead of swimming across it. It only changes the colour, so the cartoon ramp and the
// ink outlines are untouched.
import * as THREE from 'three';
import { grain, wetK, wetSky } from './detail.js';
import { siteU, glowU, GLOW_PARS } from './sitemap.js';
import { gooU, GOO_VERT, GOO_FRAG } from './goo.js';
import { paintUniforms, PAINT_VERT, PAINT_VIEW, SOOT, PAINT_PARS, PAINT_COLOR, PAINT_LIGHT, LITE_PARS, LITE_COLOR, CHAR } from './paint.js';

const LIT = new Set(['MeshToonMaterial', 'MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
export const surfaceK = { value: .42 };
// Road grime and shade at the foot of things: walls, crates, tyres and truck skirts get darker and browner in the
// last metre above the ground, which also reads as ambient occlusion (the light that can't get in under and
// around objects). Only on sides, not tops, so road paint and decals lying on the ground stay clean. Measured
// from world y = 0, so levels with hills turn it off (dirtK = 0).
export const dirtK = { value: 1 };

// Mud caked on a truck (mud.js): every worn material gets its own uniform (amount 0..1, ground y, wetness 0..1), made
// here before the shader compiles (three never re-runs onBeforeCompile for a material it has already built).

// Tree crowns, bushes and pine boughs get their own copy of whatever plain material they were built with, marked leafy.
// They're known by geometry.userData.outlineGeo (foliage.js withLeaves). Runs before the level is welded.
export function leafy(root) {
  const twin = new Map(); root.traverse(m => {
    if (!m.isMesh || Array.isArray(m.material) || !m.geometry?.userData.outlineGeo || m.material.userData.leafy || !LIT.has(m.material.type)) return;
    let t = twin.get(m.material); if (!t) { twin.set(m.material, t = m.material.clone()); t.userData.leafy = true; } m.material = t;
  });
}

// Grain from three sides, blended by which way the surface faces. Most surfaces face one way (a wall, a roof, a crate), so the sides that
// would count for under 1% aren't looked up; mid-grey stands in for them. Windows' shader compiler can only skip a lookup if it's
// told the texture's rate of change (textureGrad); elsewhere the plain lookup is the quicker one.
const side = (ax, w) => `if (w.${w} > 0.01) s += (${/Windows/.test(navigator.userAgent) ? `textureGrad(wearMap, p.${ax}, wearX.${ax} * k.${ax}, wearD.${ax} * k.${ax})` : `texture2D(wearMap, p.${ax})`}.r - 0.5) * w.${w};`;
const WEAR_TRI = `float wearTri(vec3 p, vec3 w, vec3 k) { float s = 0.5; ${side('yz', 'x')} ${side('xz', 'y')} ${side('xy', 'z')} return s; }`;

// What a leafy surface looks up in place of the grain: leaves lying over one another, each with a lit side, a midrib and a shadow under it, or
// (leafy: 'pine') sprays of needles. One channel, tiles without a seam, made on first use and shared by every tree in the game.
const LEAVES = {};
function leaves(kind) {
  if (LEAVES[kind]) return LEAVES[kind]; const S = 512, R = (a, b) => a + Math.random() * (b - a), cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#2e2e2e'; c.fillRect(0, 0, S, S); const pine = kind === 'pine', n = pine ? 520 : 760;
  for (let i = 0; i < n; i++) { const x = R(0, S), y = R(0, S), a = pine ? 1.57 + R(-.7, .7) : R(0, 6.28), L = pine ? R(34, 60) : R(19, 31), v = 70 + 130 * i / n + R(-34, 44); // later ones lie on top and catch more light
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -64 || x + dx > S + 64 || y + dy < -64 || y + dy > S + 64) continue; c.save(); c.translate(x + dx, y + dy); c.rotate(a);
      if (pine) { c.lineCap = 'round'; for (let k = 0; k < 9; k++) { const at = -L / 2 + k * L / 9, s = k % 2 ? 1 : -1, l = L * .3 * (1 - k / 13); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 3.4; c.beginPath(); c.moveTo(at, 2); c.lineTo(at + l, 2 + s * l * .8); c.stroke(); const g = v + (k % 3) * 14; c.strokeStyle = `rgb(${g},${g},${g})`; c.lineWidth = 2.2; c.beginPath(); c.moveTo(at, 0); c.lineTo(at + l, s * l * .8); c.stroke(); } }
      else { const leaf = o => { c.beginPath(); c.moveTo(-L, o); c.quadraticCurveTo(-L * .1, o - L * .72, L, o); c.quadraticCurveTo(-L * .1, o + L * .72, -L, o); c.fill(); };
        c.fillStyle = 'rgba(0,0,0,.42)'; leaf(3); c.fillStyle = `rgb(${v},${v},${v})`; leaf(0); c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.moveTo(-L, 0); c.quadraticCurveTo(-L * .1, -L * .72, L, 0); c.fill(); c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-L, 0); c.lineTo(L * .9, 0); c.stroke(); }
      c.restore(); } }
  const px = c.getImageData(0, 0, S, S).data, d = new Uint8Array(S * S); let m = 0; for (let i = 0; i < d.length; i++) m += px[i * 4]; m = 132 - m / d.length; for (let i = 0; i < d.length; i++) d[i] = Math.max(0, Math.min(255, px[i * 4] + m)); // middling on the whole, so the paint keeps its own brightness
  const t = new THREE.DataTexture(d, S, S, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return (LEAVES[kind] = t);
}

export function wear(mat) {
  if (!LIT.has(mat.type) || mat.transparent || mat.userData.grain || mat.userData.wear || mat.userData.noWear) return false;
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false; // someone else already customised it
  mat.userData.wear = true; const t = mat.userData.leafy ? leaves(mat.userData.leafy) : grain(), T = mat.userData.paint, P = T === true, leafy = mat.userData.leafy; // T: a truck's sheet metal (paint.js): it folds, tears and chars. P: the whole close-up treatment, High only
  const goo = mat.userData.goo; if (goo) mat.userData.gooU = { value: 0 }; const slot = mat.userData.gooU; // goo: this one belongs to a truck, so food can stick to it (goo.js)
  const mudU = mat.userData.mudU = { value: new THREE.Vector3() }, mudT = mat.userData.mudT; // mudT: a truck batch on a lot with mud: each piece's truck is in its colour's alpha, 16 a truck (mud.js)
  mat.onBeforeCompile = sh => {
    sh.uniforms.wearMap = { value: t }; sh.uniforms.wearK = surfaceK; sh.uniforms.dirtK = dirtK; sh.uniforms.wetK = wetK; sh.uniforms.wetSky = wetSky; sh.uniforms.mudU = mudU; if (mudT) sh.uniforms.mudT = mudT; Object.assign(sh.uniforms, glowU); sh.uniforms.siteDry = siteU.siteDry; sh.uniforms.siteDryTop = siteU.siteDryTop; if (P) paintUniforms(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp; varying vec2 vWearXZ;' + (mudT ? `uniform vec3 mudT[${mudT.value.length}]; flat varying vec3 vMud;${mat.vertexColors ? ' flat varying vec3 vMudI;' : ''}` : '') + (T ? PAINT_VERT : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (mudT ? `vMud = vec3(0.0);${mat.vertexColors ? ' vMudI = vec3(1.0);' : ''}\n#ifdef USE_BATCHING_COLOR\n{ float mS = floor((vColor.a - 0.5) / 16.0); vMud = mudT[int(mS + 0.5)];${mat.vertexColors ? ' vMudI = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;' : ''} vColor.a = ${goo ? 'vColor.a - mS * 16.0' : '1.0'}; }\n#endif\n` : '') + (T ? 'vDentK = dentK;' + SOOT : '') + '#ifdef USE_BATCHING\nmat4 wearM = modelMatrix * batchingMatrix;\n#else\nmat4 wearM = modelMatrix;\n#endif\nvWearP = transformed; vWearN = objectNormal; vec3 wearW = (wearM * vec4(transformed, 1.0)).xyz; vWearY = wearW.y; vWearXZ = wearW.xz; vWearUp = abs(normalize(mat3(wearM) * objectNormal).y);' + (T ? '\n' + PAINT_VIEW : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp; varying vec2 vWearXZ; uniform sampler2D wearMap; uniform float wearK; uniform float dirtK; uniform float wetK; uniform vec3 wetSky; ${mudT ? `flat varying vec3 vMud;${mat.vertexColors ? ' flat varying vec3 vMudI;\n#define MUD_INK vMudI' : '\n#define MUD_INK vColor.rgb'}\n#define mudU vMud\n` : 'uniform vec3 mudU;'} ${P ? PAINT_PARS : T ? LITE_PARS : ''}
      ${GLOW_PARS}uniform vec4 siteDry; uniform float siteDryTop;
      vec3 wearX, wearD; // how fast vWearP changes across the screen (wearD: down it)
      ${WEAR_TRI}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wW = pow(abs(normalize(vWearN)), vec3(4.0)); wW /= (wW.x + wW.y + wW.z + 1e-5);
        // scenery's big size is stretched down the walls: rain streaks and faded bands instead of blotches (a truck keeps the blotches)
        wearX = dFdx(vWearP); wearD = dFdy(vWearP); float wFar = length(vViewPosition); const vec3 kB = ${goo || leafy ? 'vec3(0.19)' : 'vec3(0.42, 0.035, 0.42)'};
        const float kA = ${leafy ? '0.6' : '0.85'}; float wA = wearTri(vWearP * kA, wW, vec3(kA)), wB = wearTri(vWearP * kB + 0.37, wW, kB), wC = ${leafy ? '0.5' : 'wFar < 60.0 ? mix(wearTri(vWearP * 2.9 + 0.71, wW, vec3(2.9)), 0.5, smoothstep(40.0, 60.0, wFar)) : 0.5'}; // the finest grain is less than a pixel out there
        diffuseColor.rgb *= 1.0 + wearK * ((wA - 0.5) * 0.6 + (wB - 0.5) * 0.75 + (wC - 0.5) * 0.4);${leafy ? `
        diffuseColor.rgb *= mix(vec3(0.4, 0.5, 0.56), vec3(1.5, 1.42, 1.08), clamp(wA * 1.15 - 0.1 + (wB - 0.5) * 0.3, 0.0, 1.0)); // the leaves themselves: dark gaps, lit tips (leaves(); one lookup fewer than a wall)` : ''}
        float wDirt = dirtK * (1.0 - smoothstep(0.02, 0.95 + (wB - 0.5) * 0.6, vWearY)) * (1.0 - smoothstep(0.55, 0.9, vWearUp)) * step(-0.3, vWearY);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.44, 0.36), wDirt * (0.55 + 0.45 * wA));${P ? PAINT_COLOR : T ? LITE_COLOR : ''}
        if (mudU.x > 0.001) { // caked mud: climbs the body from the wheels up as it builds, flecks higher, fresh mud dark, dry mud pale and crusty
          float mH = vWearY - mudU.y, mN = wearTri(vWearP * 1.7 + 0.13, wW, vec3(1.7)) * 0.6 + wC * 0.4, reach = 0.7 + 1.4 * mudU.x;
          float mBand = 1.0 - smoothstep(reach * 0.6, reach, mH + (mN - 0.5) * 0.9);
          float mFleck = smoothstep(0.66 - 0.14 * mudU.x, 0.72 - 0.14 * mudU.x, wearTri(vWearP * 3.7 + 0.5, wW, vec3(3.7))) * (1.0 - smoothstep(reach * 0.8, reach * 2.2, mH));
          float mAmt = clamp(max(mBand * (0.8 + 0.2 * smoothstep(0.1, 0.4, mN)), mFleck), 0.0, 1.0) * smoothstep(0.0, 0.2, mudU.x);
          vec3 mCol = mix(vec3(0.3, 0.2, 0.1), vec3(0.11, 0.06, 0.028), mudU.z) * (0.8 + 0.4 * wA); // linear: pale dry crust to dark wet brown${mudT ? '\n          mCol /= max(MUD_INK, vec3(1e-5)); // a batched piece is multiplied by its own colour further down: the mud mustn\'t be' : ''}
          diffuseColor.rgb = mix(diffuseColor.rgb, mCol, mAmt);${P ? ' pGloss *= 1.0 - mAmt; pBare *= 1.0 - mAmt;' : ''}
        }`)
      .replace('#include <opaque_fragment>', `${P ? PAINT_LIGHT : ''}
      if (glowK > 0.0) outgoingLight += diffuseColor.rgb * SITE_GLOW(vWearXZ) * (1.0 - 0.8 * smoothstep(2.0, 9.0, vWearY)) * 0.8; // signs and lamps nearby (sitemap.js)
      if (wetK > 0.0) { // rain: dark, shiny, and the sky reflected at a glance (a toon ramp has no specular of its own)
        vec3 wUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float wU = clamp(dot(normal, wUp), 0.0, 1.0);
        float wF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        float wK = wetK; if (vWearY < siteDryTop - 0.5) { vec2 dIn = min(vWearXZ - siteDry.xy, siteDry.zw - vWearXZ); wK *= 1.0 - 0.9 * smoothstep(0.0, 3.0, min(dIn.x, dIn.y)); } // under a roof (g.dryRect)
        outgoingLight = outgoingLight * (1.0 - 0.3 * wK * wU) + wetSky * wK * wU * (0.05 + 0.8 * wF) * 0.6; }
      #include <opaque_fragment>`);
    if (T) sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + CHAR);
    if (goo) {
      sh.uniforms.gooMap = gooU.map; sh.uniforms.gooM = gooU.m; sh.uniforms.gooRich = gooU.rich; sh.uniforms.gooSlot = slot;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + GOO_VERT.pars).replace(/(vWearP = transformed;[^\n]*)/, '$1' + GOO_VERT.main);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + GOO_FRAG.pars);
      for (const [at, code] of [['color_fragment', 'colour'], ['normal_fragment_maps', 'normal'], ['emissivemap_fragment', 'glow'], ['roughnessmap_fragment', 'rough'], ['metalnessmap_fragment', 'metal']]) sh.fragmentShader = sh.fragmentShader.replace(`#include <${at}>`, `#include <${at}>\n` + GOO_FRAG[code] + (P && code === 'colour' ? '\n    pGloss *= 1.0 - gooA; pBare *= 1.0 - gooA;' : '')); // food hides the clear coat and the bare steel
      sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', GOO_FRAG.shine + '\n#include <opaque_fragment>');
    }
  };
  mat.customProgramCacheKey = () => (P ? 'wear-paint' : T ? 'wear-tear' : 'wear') + (leafy ? ' leaf' : '') + (goo ? ' goo' : '') + (mudT ? ' mudT' : ''); mat.needsUpdate = true; return true;
}
