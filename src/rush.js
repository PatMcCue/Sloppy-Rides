// The rush of a boost: how fast it feels, never how fast the truck goes (that's DRIVE and NITRO in truck.js).
// One number per player, `k`: 0 cruising, about 1 at full boost. It springs up when the nitrous lights (with a small
// overshoot, so you feel the shove) and eases off as the truck slows. Everything reads it: the chase camera and the cab widen
// their view, the chase camera also closes in so the truck stays big while the street stretches away, the wind below
// streams past, and on High the edges of the picture smear outwards (FinishPass). No camera shake in any of it.
import * as THREE from 'three';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches ? .3 : 1; // the player's system asks for less motion
export const RUSH = { chase: 17, cab: 10, closer: 4.2, lower: .7, aim: .3, blur: .038 }; // degrees wider (chase, cab), metres the camera closes in and drops, how much of it goes while lining up a shot, edge smear
const S = [0, 1, 2, 3].map(() => ({ k: 0, v: 0, t: null, on: false, used: false, cab: false, vel: new THREE.Vector3() }));
export const rushOf = k => S[k].k * calm;

/** Once a frame per player, before their camera. */
export function tickRush(k, t, dt, cab = false) {
  const s = S[k]; s.used = true; s.cab = cab;
  if (s.t !== t || t.dead) { if (s.t !== t) s.k = s.v = 0; s.t = t; s.on = false; }
  const sp = t.dead ? 0 : t.speed(), top = t.topSpeed || 22, on = t.boosting && !t.dead, c = x => Math.min(1, Math.max(0, x));
  const want = on ? .35 + .65 * c((sp - 6) / (top - 2)) : .5 * c((sp - top - 1) / 9); // tapering off while it coasts down from boost speed
  if (on && !s.on && dt > 0) s.v += 1.5; s.on = on;
  const w = on ? 8 : 3.5, z = on ? .7 : 1; // up quick with a little overshoot, down slow without one
  for (let left = Math.min(dt, .1); left > 0; left -= 1 / 60) { const h = Math.min(left, 1 / 60); s.v += ((want - s.k) * w * w - 2 * z * w * s.v) * h; s.k += s.v * h; }
  s.k = Math.max(0, Math.min(1.15, s.k)); const v = t.body.velocity; s.vel.set(v.x, v.y, v.z);
}
export function widen(cam, base, more) { const fov = base + more; if (Math.abs(cam.fov - fov) > .02) { cam.fov = fov; cam.updateProjectionMatrix(); } }
/** After every camera has moved. A view nobody drove this frame (fly-over, finale, a level's own shot) settles back to normal; `hold` = the game is stopped. */
export function rushFrame(cams, dt, hold) {
  S.forEach((s, k) => { if (!s.used && !hold && s.k > 0) { s.k = Math.max(0, s.k - dt * 2); s.v = 0; widen(cams[k], 60, RUSH.chase * rushOf(k)); } s.used = false; });
}
export const smear = k => S[k].cab ? 0 : Math.max(0, rushOf(k) - .15) * RUSH.blur; // from inside the cab the edges are your own dashboard

// Wind: specks that hang still in the world while you tear through them, each drawn stretched by the camera's own speed. All of it
// happens in the shader (one draw call, nothing per speck on the CPU, nothing uploaded). The specks repeat every BOX metres, so
// a few hundred cover the whole map. Two kinds: pale wind in the air, and grit skimming over the ground in the level's dust colour.
// The middle of the view, where you aim, stays clear.
const MAX = 420;
export class Wind {
  constructor(scene, game, cams) {
    const g = this.g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position);
    const a = new Float32Array(MAX * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = 0;
    const tod = game.atmo?.tod, lum = tod === 'night' ? .38 : tod === 'sunset' ? .8 : 1, air = new THREE.Color('#ffffff').lerp(scene.fog?.color || new THREE.Color('#ffffff'), .35).multiplyScalar(lum), grit = new THREE.Color(game.fx.tyre || '#cfc8bc').lerp(new THREE.Color('#ffffff'), .35).multiplyScalar(lum);
    const u = this.u = { vel: { value: new THREE.Vector3() }, k: { value: 0 }, gy: { value: 0 }, air: { value: air }, grit: { value: grit } };
    const m = new THREE.ShaderMaterial({ name: 'Wind', uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: `attribute vec4 iSeed; uniform vec3 vel; uniform float k, gy; varying vec2 vP; varying float vA, vG;
const vec3 BOX = vec3(46.0, 15.0, 46.0);
void main(){
  vP = position.xy * 2.0; vG = step(.6, iSeed.w); float r = fract(iSeed.w * 37.0);
  vec3 rel = (fract(iSeed.xyz - cameraPosition / BOX + .5) - .5) * BOX;
  if (vG > .5) rel.y = gy + .06 + iSeed.y * iSeed.y * 1.1 - cameraPosition.y;
  vec3 smearV = vel * mix(.034 + .03 * r, .02 + .016 * r, vG);
  vec4 mv = viewMatrix * vec4(cameraPosition + rel + smearV * position.y, 1.0), mid = viewMatrix * vec4(cameraPosition + rel, 1.0);
  vec3 s = cross((viewMatrix * vec4(smearV, 0.0)).xyz, mid.xyz); float L = length(s), z = -mid.z;
  if (L > 1e-5) mv.xyz += s / L * position.x * max(mix(.034, .06, vG) * (.6 + r), z * .0022); // never thinner than a pixel or so
  vec4 c = projectionMatrix * mid; float off = length(c.xy / max(c.w, .01) * vec2(1.0, .85) + vec2(0.0, .05));
  vA = k * smoothstep(1.5, 5.0, z) * (1.0 - smoothstep(13.0, 22.0, length(rel.xz))) * mix(smoothstep(.28, .75, off) * .85, smoothstep(.2, .5, off) * .8, vG);
  gl_Position = vA < .004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`,
      fragmentShader: `uniform vec3 air, grit; varying vec2 vP; varying float vA, vG;
void main(){ float e = (1.0 - vP.x * vP.x) * (1.0 - vP.y * vP.y); gl_FragColor = vec4(mix(air, grit, vG), vA * e);
  #include <colorspace_fragment>
}` });
    const M = this.mesh = new THREE.Mesh(g, m); M.name = 'wind'; M.frustumCulled = false; M.castShadow = false; M.renderOrder = 5; M.userData.noCull = true; M.visible = false; scene.add(M);
    // split screen: each view has its own speed, set as it's drawn
    M.onBeforeRender = (_r, _s, cam) => {
      const k = cams.indexOf(cam), s = S[k], t = s?.t; u.k.value = 0; m.uniformsNeedUpdate = true; if (!t) return;
      u.vel.value.copy(s.vel); u.k.value = Math.min(1, rushOf(k) * Math.min(1, Math.max(0, (s.vel.length() - 9) / 14))); u.gy.value = t.m.root.position.y + t.bottom - .35;
    };
  }
  /** n: how many specks this graphics level gets */
  tick(n) { this.g.instanceCount = Math.min(MAX, n); this.mesh.visible = n > 0 && S.some(s => s.k > .05); }
}
