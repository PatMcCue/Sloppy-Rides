// Surface wear for everything that isn't ground: walls, props, trucks, signs.
// The world is drawn in code with flat colours, which up close reads as plastic. This multiplies a little
// grime into every lit material: three sizes of the ground's grain texture, projected from all three axes
// (triplanar, so no UVs are needed and nothing stretches), in the mesh's own space so the pattern rides along
// with a moving truck instead of swimming across it. It only changes the colour, so the cartoon ramp and the
// ink outlines are untouched.
import * as THREE from 'three';
import { grain, wetK, wetSky } from './detail.js';

const LIT = new Set(['MeshToonMaterial', 'MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
export const surfaceK = { value: .42 };
// Road grime and shade at the foot of things: walls, crates, tyres and truck skirts get darker and browner in the
// last metre above the ground, which also reads as ambient occlusion (the light that can't get in under and
// around objects). Only on sides, not tops, so road paint and decals lying on the ground stay clean. Measured
// from world y = 0, so levels with hills turn it off (dirtK = 0).
export const dirtK = { value: 1 };

export function wear(mat) {
  if (!LIT.has(mat.type) || mat.transparent || mat.userData.grain || mat.userData.wear || mat.userData.noWear) return false;
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false; // someone else already customised it
  mat.userData.wear = true; const t = grain();
  mat.onBeforeCompile = sh => {
    sh.uniforms.wearMap = { value: t }; sh.uniforms.wearK = surfaceK; sh.uniforms.dirtK = dirtK; sh.uniforms.wetK = wetK; sh.uniforms.wetSky = wetSky;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWearP = transformed; vWearN = objectNormal; vWearY = (modelMatrix * vec4(transformed, 1.0)).y; vWearUp = abs(normalize(mat3(modelMatrix) * objectNormal).y);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWearP; varying vec3 vWearN; varying float vWearY; varying float vWearUp; uniform sampler2D wearMap; uniform float wearK; uniform float dirtK; uniform float wetK; uniform vec3 wetSky;
      float wearTri(vec3 p, vec3 w) { return texture2D(wearMap, p.yz).r * w.x + texture2D(wearMap, p.xz).r * w.y + texture2D(wearMap, p.xy).r * w.z; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wW = pow(abs(normalize(vWearN)), vec3(4.0)); wW /= (wW.x + wW.y + wW.z + 1e-5);
        float wA = wearTri(vWearP * 0.85, wW), wB = wearTri(vWearP * 0.19 + 0.37, wW), wC = wearTri(vWearP * 2.9 + 0.71, wW);
        diffuseColor.rgb *= 1.0 + wearK * ((wA - 0.5) * 0.6 + (wB - 0.5) * 0.75 + (wC - 0.5) * 0.4);
        float wDirt = dirtK * (1.0 - smoothstep(0.02, 0.95 + (wB - 0.5) * 0.6, vWearY)) * (1.0 - smoothstep(0.55, 0.9, vWearUp)) * step(-0.3, vWearY);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.44, 0.36), wDirt * (0.55 + 0.45 * wA));`)
      .replace('#include <opaque_fragment>', `
      if (wetK > 0.0) { // rain: dark, shiny, and the sky reflected at a glance (a toon ramp has no specular of its own)
        vec3 wUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float wU = clamp(dot(normal, wUp), 0.0, 1.0);
        float wF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
        outgoingLight = outgoingLight * (1.0 - 0.3 * wetK * wU) + wetSky * wetK * wU * (0.05 + 0.8 * wF) * 0.6; }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'wear'; mat.needsUpdate = true; return true;
}
