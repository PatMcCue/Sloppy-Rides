// Surface wear for everything that isn't ground: walls, props, trucks, signs.
// The world is drawn in code with flat colours, which up close reads as plastic. This multiplies a little
// grime into every lit material: three sizes of the ground's grain texture, projected from all three axes
// (triplanar, so no UVs are needed and nothing stretches), in the mesh's own space so the pattern rides along
// with a moving truck instead of swimming across it. It only changes the colour, so the cartoon ramp and the
// ink outlines are untouched.
import * as THREE from 'three';
import { grain, wetK, wetSky } from './detail.js';
import { glowU, GLOW_PARS } from './sitemap.js';
import { gooU, GOO_VERT, GOO_FRAG } from './goo.js';
import { paintUniforms, PAINT_VERT, PAINT_VIEW, PAINT_PARS, PAINT_COLOR, PAINT_LIGHT, LITE_PARS, LITE_COLOR, CHAR } from './paint.js';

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

export function wear(mat) {
  if (!LIT.has(mat.type) || mat.transparent || mat.userData.grain || mat.userData.wear || mat.userData.noWear) return false;
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false; // someone else already customised it
  mat.userData.wear = true; const t = grain(), T = mat.userData.paint, P = T === true, leafy = !!mat.userData.leafy; // T: a truck's sheet metal (paint.js): it folds, tears and chars. P: the whole close-up treatment, High only
  const goo = mat.userData.goo; if (goo) mat.userData.gooU = { value: 0 }; const slot = mat.userData.gooU; // goo: this one belongs to a truck, so food can stick to it (goo.js)
  const mudU = mat.userData.mudU = { value: new THREE.Vector3() };
  mat.onBeforeCompile = sh => {
    sh.uniforms.wearMap = { value: t }; sh.uniforms.wearK = surfaceK; sh.uniforms.dirtK = dirtK; sh.uniforms.wetK = wetK; sh.uniforms.wetSky = wetSky; sh.uniforms.mudU = mudU; Object.assign(sh.uniforms, glowU); if (P) paintUniforms(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp; varying vec2 vWearXZ;' + (T ? PAINT_VERT : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (T ? 'vDentK = dentK;\n' : '') + '#ifdef USE_BATCHING\nmat4 wearM = modelMatrix * batchingMatrix;\n#else\nmat4 wearM = modelMatrix;\n#endif\nvWearP = transformed; vWearN = objectNormal; vec3 wearW = (wearM * vec4(transformed, 1.0)).xyz; vWearY = wearW.y; vWearXZ = wearW.xz; vWearUp = abs(normalize(mat3(wearM) * objectNormal).y);' + (T ? '\n' + PAINT_VIEW : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp; varying vec2 vWearXZ; uniform sampler2D wearMap; uniform float wearK; uniform float dirtK; uniform float wetK; uniform vec3 wetSky; uniform vec3 mudU; ${P ? PAINT_PARS : T ? LITE_PARS : ''}
      ${GLOW_PARS}
      vec3 wearX, wearD; // how fast vWearP changes across the screen (wearD: down it)
      ${WEAR_TRI}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wW = pow(abs(normalize(vWearN)), vec3(4.0)); wW /= (wW.x + wW.y + wW.z + 1e-5);
        // scenery's big size is stretched down the walls: rain streaks and faded bands instead of blotches (a truck keeps the blotches)
        wearX = dFdx(vWearP); wearD = dFdy(vWearP); float wFar = length(vViewPosition); const vec3 kB = ${goo ? 'vec3(0.19)' : 'vec3(0.42, 0.035, 0.42)'};
        float wA = wearTri(vWearP * 0.85, wW, vec3(0.85)), wB = wearTri(vWearP * kB + 0.37, wW, kB), wC = wFar < 60.0 ? mix(wearTri(vWearP * 2.9 + 0.71, wW, vec3(2.9)), 0.5, smoothstep(40.0, 60.0, wFar)) : 0.5; // the finest grain is less than a pixel out there
        diffuseColor.rgb *= 1.0 + wearK * ((wA - 0.5) * 0.6 + (wB - 0.5) * 0.75 + (wC - 0.5) * 0.4);${leafy ? `
        { float lf = smoothstep(0.42, 0.6, wC * 0.6 + wA * 0.4 + (wB - 0.5) * 0.2); // sprays of leaves: lit tips, dark gaps between (the same lookups, so it's free)
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.52, 0.6, 0.62), vec3(1.5, 1.42, 1.1), lf), 0.45 + 0.55 * smoothstep(5.0, 16.0, wFar)); } // softer right up against the camera, where the leaves would blur into blotches` : ''}
        float wDirt = dirtK * (1.0 - smoothstep(0.02, 0.95 + (wB - 0.5) * 0.6, vWearY)) * (1.0 - smoothstep(0.55, 0.9, vWearUp)) * step(-0.3, vWearY);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.44, 0.36), wDirt * (0.55 + 0.45 * wA));${P ? PAINT_COLOR : T ? LITE_COLOR : ''}
        if (mudU.x > 0.001) { // caked mud: climbs the body from the wheels up as it builds, flecks higher, fresh mud dark, dry mud pale and crusty
          float mH = vWearY - mudU.y, mN = wearTri(vWearP * 1.7 + 0.13, wW, vec3(1.7)) * 0.6 + wC * 0.4, reach = 0.7 + 1.4 * mudU.x;
          float mBand = 1.0 - smoothstep(reach * 0.6, reach, mH + (mN - 0.5) * 0.9);
          float mFleck = smoothstep(0.66 - 0.14 * mudU.x, 0.72 - 0.14 * mudU.x, wearTri(vWearP * 3.7 + 0.5, wW, vec3(3.7))) * (1.0 - smoothstep(reach * 0.8, reach * 2.2, mH));
          float mAmt = clamp(max(mBand * (0.8 + 0.2 * smoothstep(0.1, 0.4, mN)), mFleck), 0.0, 1.0) * smoothstep(0.0, 0.2, mudU.x);
          vec3 mCol = mix(vec3(0.3, 0.2, 0.1), vec3(0.11, 0.06, 0.028), mudU.z) * (0.8 + 0.4 * wA); // linear: pale dry crust to dark wet brown
          diffuseColor.rgb = mix(diffuseColor.rgb, mCol, mAmt);${P ? ' pGloss *= 1.0 - mAmt; pBare *= 1.0 - mAmt;' : ''}
        }`)
      .replace('#include <opaque_fragment>', `${P ? PAINT_LIGHT : ''}
      if (glowK > 0.0) outgoingLight += diffuseColor.rgb * SITE_GLOW(vWearXZ) * (1.0 - 0.8 * smoothstep(2.0, 9.0, vWearY)) * 0.8; // signs and lamps nearby (sitemap.js)
      if (wetK > 0.0) { // rain: dark, shiny, and the sky reflected at a glance (a toon ramp has no specular of its own)
        vec3 wUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float wU = clamp(dot(normal, wUp), 0.0, 1.0);
        float wF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight = outgoingLight * (1.0 - 0.3 * wetK * wU) + wetSky * wetK * wU * (0.05 + 0.8 * wF) * 0.6; }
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
  mat.customProgramCacheKey = () => (P ? 'wear-paint' : T ? 'wear-tear' : 'wear') + (leafy ? ' leaf' : '') + (goo ? ' goo' : ''); mat.needsUpdate = true; return true;
}
