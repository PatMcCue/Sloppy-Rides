// Shader work that changes nothing on screen, left out. Patches to three's own GLSL, applied before any shader is built.
//
//  - Lights that are off. The pool of explosion, fire and headlight lights never leaves the scene (adding a light rebuilds every
//    shader), so every lit pixel worked out seven lamps, a ramp lookup each, for lights that are dark nearly all the time or
//    out of reach. A light with no colour, or further away than it shines, adds exactly nothing: now it's skipped.
//  - The plain shadow edge. Nine neighbouring taps of a filtered shadow map only ever mix 16 texels, and the card can blend
//    those in four lookups placed between them. Same weights, same edge.
import * as THREE from 'three';

function patch(chunk, pairs) {
  let s = THREE.ShaderChunk[chunk];
  for (const [from, to] of pairs) { if (!s.includes(from)) { console.warn(`shader diet: ${chunk} changed, left as it is`); return; } s = s.replace(from, () => to); }
  THREE.ShaderChunk[chunk] = s;
}
const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
export function skipDarkLights() {
  let s = THREE.ShaderChunk.lights_fragment_begin;
  // each loop's body, up to its one call that lights the pixel
  const wrap = (get, on) => { const a = s.indexOf(get), b = s.indexOf(DIRECT, a); if (a < 0 || b < 0) { console.warn('shader diet: lights changed, left as they are'); return; } s = s.slice(0, a) + on + ' {\n' + s.slice(a, b) + 'if ( directLight.visible ) ' + DIRECT + '\n}\n' + s.slice(b + DIRECT.length); };
  wrap('getPointLightInfo( pointLight, geometryPosition, directLight );', 'if ( pointLight.color != vec3( 0.0 ) && ( pointLight.distance <= 0.0 || distance( pointLight.position, geometryPosition ) < pointLight.distance ) )');
  wrap('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'if ( spotLight.color != vec3( 0.0 ) && ( spotLight.distance <= 0.0 || distance( spotLight.position, geometryPosition ) < spotLight.distance ) )');
  THREE.ShaderChunk.lights_fragment_begin = s;
  // the cartoon ramp has one mip level: asked for by name, the lookup may sit inside a branch on every driver
  patch('gradientmap_pars_fragment', [['texture2D( gradientMap, coord ).r', 'textureLod( gradientMap, coord, 0.0 ).r']]);
}
/** The body of the plain 3x3 filter, in four lookups (for app.js's shadow patch). Expects shadowCoord, shadowMapSize, shadowMap. */
export const TENT4 = `shadow = 0.0;
				vec2 sP = shadowCoord.xy * shadowMapSize - 0.5, sI = floor( sP ), sF = sP - sI, sA = 2.0 - sF, sB = 1.0 + sF;
				vec2 sLo = ( sI - 0.5 + 1.0 / sA ) * texelSize, sHi = ( sI + 1.5 + sF / sB ) * texelSize;
				shadow += texture( shadowMap, vec3( sLo, shadowCoord.z ) ) * sA.x * sA.y + texture( shadowMap, vec3( sHi.x, sLo.y, shadowCoord.z ) ) * sB.x * sA.y;
				shadow += texture( shadowMap, vec3( sLo.x, sHi.y, shadowCoord.z ) ) * sA.x * sB.y + texture( shadowMap, vec3( sHi, shadowCoord.z ) ) * sB.x * sB.y;
				shadow *= ( 1.0 / 9.0 );`;
