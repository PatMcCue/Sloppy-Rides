// Soft sun shadows (High's extras, rich.js): sharp where a thing touches the ground, wider the further the shadow falls
// from what casts it, the way a sun that isn't a pinprick does it. Same shadow map, no extra drawing.
//
// Nine spread-out taps settle every pixel that is all lit or all shade (the plain filter costs the same nine). Only pixels
// along an edge pay for the rest: how far off is the caster (asked by moving the test toward the sun), then a 24-tap disc of
// that width. The disc is fixed, not turned by per-pixel noise: without TAA that noise is a speckled, dotted rim (app.js).
import * as THREE from 'three';

// slope: metres of blur (half width) per metre between caster and ground. max: the distance where it stops widening, as a share
// of the shadow camera's depth (~200 m on every lot), so the shader needs one number per light: texels of blur per unit of
// that depth. It travels as the light's shadow radius, which the plain filter leaves at 1.
const SLOPE = .032, MAX = .055;
let ready = false;
/** Add the soft filter to three's shadow code. Call before any shader is built, after app.js has put its own filter in. */
export function softShadows() {
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k], from = 'shadow = 0.0;\n', to = 'shadow *= ( 1.0 / 9.0 );', inF = 'bool inFrustum = shadowCoord.x';
  const a = src.indexOf(from), b = src.indexOf(to, a), f = src.indexOf(inF);
  if (f < 0 || a < f || b < 0) { console.warn('soft shadows did not apply: the shadow filter changed'); return; }
  const at = 'shadowCoord.z + clamp( dot( sGrad, o ), - 0.012, 0.012 )';
  THREE.ShaderChunk[k] = src.slice(0, f)
    // the slope of the surface itself in shadow space, so a wide disc on ground lit by a low sun doesn't shade itself
    + `vec3 sDx = dFdx( shadowCoord.xyz ), sDy = dFdy( shadowCoord.xyz ); float sDet = sDx.x * sDy.y - sDx.y * sDy.x;
			vec2 sGrad = abs( sDet ) > 1e-14 ? vec2( sDy.y * sDx.z - sDx.y * sDy.z, sDx.x * sDy.z - sDy.x * sDx.z ) / sDet : vec2( 0.0 );
			` + src.slice(f, a + from.length)
    + `if ( shadowRadius > 8.0 ) {
					float sMax = shadowRadius * ${MAX};
					vec2 sW = sMax * texelSize, sR[ 9 ]; float sum = 0.0;
					sR[ 0 ] = vec2( 0.0 ); sR[ 1 ] = vec2( 0.46, 0.2 ); sR[ 2 ] = vec2( -0.2, 0.46 ); sR[ 3 ] = vec2( -0.46, -0.2 ); sR[ 4 ] = vec2( 0.2, -0.46 );
					sR[ 5 ] = vec2( 0.38, 0.92 ); sR[ 6 ] = vec2( -0.92, 0.38 ); sR[ 7 ] = vec2( -0.38, -0.92 ); sR[ 8 ] = vec2( 0.92, -0.38 );
					for ( int i = 0; i < 9; i ++ ) { vec2 o = sR[ i ] * sW; sum += texture( shadowMap, vec3( shadowCoord.xy + o, ${at} ) ); }
					shadow = sum / 9.0;
					float shade = 9.0 - sum;
					if ( shade > 0.01 && sum > 0.01 ) {
						float far = 0.0;
						for ( int i = 1; i < 9; i ++ ) { vec2 o = sR[ i ] * sW; float z = ${at};
							far += ( 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, z - ${MAX * .22} ) ) ) * 0.45 + ( 1.0 - texture( shadowMap, vec3( shadowCoord.xy + o, z - ${MAX * .6} ) ) ) * 0.55; }
						vec2 w = texelSize * mix( 1.6, sMax, clamp( far / shade, 0.0, 1.0 ) );
						float fine = 0.0;
						for ( int i = 0; i < 24; i ++ ) { vec2 o = vogelDiskSample( i, 24, 0.7 ) * w; fine += texture( shadowMap, vec3( shadowCoord.xy + o, ${at} ) ); }
						shadow = mix( shadow, fine / 24.0, smoothstep( 0.0, 0.4, min( shade, sum ) ) );
					}
				} else {
				` + src.slice(a + from.length, b + to.length) + '\n				}' + src.slice(b + to.length);
  ready = true;
}
/** Turn the soft edge on or off for the sun: one uniform, no shader is rebuilt. */
export function softenSun(L, on) {
  if (!L?.shadow) return; const c = L.shadow.camera;
  L.shadow.radius = on && ready ? SLOPE * (c.far - c.near) / ((c.right - c.left) / L.shadow.mapSize.x) : 1;
}
