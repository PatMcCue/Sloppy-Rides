// Surface wear for everything that isn't ground: walls, props, trucks, signs.
// The world is drawn in code with flat colours, which up close reads as plastic. This multiplies a little
// grime into every lit material: three sizes of the ground's grain texture, projected from all three axes
// (triplanar, so no UVs are needed and nothing stretches), in the mesh's own space so the pattern rides along
// with a moving truck instead of swimming across it. It only changes the colour, so the cartoon ramp and the
// ink outlines are untouched.
import * as THREE from 'three';
import { grain } from './detail.js';

const LIT = new Set(['MeshToonMaterial', 'MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);
export const surfaceK = { value: .42 };

export function wear(mat) {
  if (!LIT.has(mat.type) || mat.transparent || mat.userData.grain || mat.userData.wear || mat.userData.noWear) return false;
  if (mat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return false; // someone else already customised it
  mat.userData.wear = true; const t = grain();
  mat.onBeforeCompile = sh => {
    sh.uniforms.wearMap = { value: t }; sh.uniforms.wearK = surfaceK;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWearP; varying vec3 vWearN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWearP = transformed; vWearN = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWearP; varying vec3 vWearN; uniform sampler2D wearMap; uniform float wearK;
      float wearTri(vec3 p, vec3 w) { return texture2D(wearMap, p.yz).r * w.x + texture2D(wearMap, p.xz).r * w.y + texture2D(wearMap, p.xy).r * w.z; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wW = pow(abs(normalize(vWearN)), vec3(4.0)); wW /= (wW.x + wW.y + wW.z + 1e-5);
        float wA = wearTri(vWearP * 0.85, wW), wB = wearTri(vWearP * 0.19 + 0.37, wW), wC = wearTri(vWearP * 2.9 + 0.71, wW);
        diffuseColor.rgb *= 1.0 + wearK * ((wA - 0.5) * 0.6 + (wB - 0.5) * 0.75 + (wC - 0.5) * 0.4);`);
  };
  mat.customProgramCacheKey = () => 'wear'; mat.needsUpdate = true; return true;
}
