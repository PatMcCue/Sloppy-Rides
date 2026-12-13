// Particles, explosions, scorch marks and synthesised sound.
// Cartoon world, gritty explosions: fire glows (bloom picks it up), smoke is dark and heavy.
import * as THREE from 'three';
import { sfx } from './audio.js';

function softTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Lumpy smoke puff: several overlapping blobs so it doesn't read as a perfect circle
function puffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2, r = i ? 26 : 0, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r, s = i ? 30 : 44;
    const gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A flame tongue: hot white-yellow core, ragged licking edge, pointed top. Rotated a little per particle so a fire flickers.
function flameTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(2.5px)';
  for (const [w, top, a] of [[46, 8, .5], [32, 26, .75], [18, 48, 1]]) { // outer lick, body, hot core
    const j = () => (Math.random() - .5) * 10;
    g.beginPath(); g.moveTo(64, 122);
    g.bezierCurveTo(64 - w * 1.25, 118, 64 - w + j(), 72, 64 - w * .35 + j(), top + 34);
    g.quadraticCurveTo(64 - 4 + j(), top + 10, 64 + j() * .6, top);
    g.quadraticCurveTo(64 + 6 + j(), top + 14, 64 + w * .4 + j(), top + 36);
    g.bezierCurveTo(64 + w + j(), 74, 64 + w * 1.25, 118, 64, 122); g.closePath();
    const gr = g.createLinearGradient(0, 122, 0, top); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.55, `rgba(255,255,255,${a * .8})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TEX = {
  flame: flameTex(),
  glow: softTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]),
  puff: puffTex(),
  scorch: softTex([[0, 'rgba(10,8,6,.95)'], [.45, 'rgba(20,14,10,.75)'], [.8, 'rgba(30,20,12,.25)'], [1, 'rgba(0,0,0,0)']]),
};

// All particles of one blend mode draw in ONE call: an instanced quad that faces the camera in the
// vertex shader. No per-particle objects, no per-particle materials, nothing allocated per puff.
const VS = `
attribute vec3 iPos; attribute vec2 iSR; attribute vec4 iCol; attribute vec3 iVel;
varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main(){
  vUv = uv; vCol = iCol;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 sv = (modelViewMatrix * vec4(iVel, 0.0)).xy; float L = length(sv);
  if (L > 0.0005) { // a streak: the quad stretched along the way it's flying (sparks)
    vec2 d = sv / L, n = vec2(d.y, -d.x); // (n, d) keeps the quad's winding, so it isn't culled as a back face
    mv.xy += n * position.x * iSR.x + d * position.y * (iSR.x + L) - d * L * 0.5;
  } else {
    float c = cos(iSR.y), s = sin(iSR.y);
    vec2 p = position.xy * iSR.x;
    mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, additive;
varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main(){
  vec4 t = texture2D(map, vUv);
  vec4 c = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
  float f = smoothstep(fogNear, fogFar, vDepth);
  if (additive > .5) c.a *= 1.0 - f; else c.rgb = mix(c.rgb, fogColor, f);
  if (c.a < .003) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;
class Layer {
  constructor(scene, tex, additive, cap) {
    this.cap = cap; this.n = 0;
    const g = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.sr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.vel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iVel', this.vel);
    g.setAttribute('iPos', this.pos); g.setAttribute('iSR', this.sr); g.setAttribute('iCol', this.col); g.instanceCount = 0;
    this.u = { map: { value: tex }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1e5 }, fogFar: { value: 2e5 }, additive: { value: additive ? 1 : 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2; this.g = g; scene.add(this.mesh);
  }
}
const KIND = { // colour at birth, colour at death, gravity, drag, opacity, fades like smoke
  fire: [1.6, 1.1, .45, .8, .15, .02, -3, 2.5, 1, 0, 1], flash: [3, 2.6, 1.8, 1.4, .5, .1, 0, 0, 1, 0, 1], spark: [3, 2.2, 1, 1.5, .4, .05, 14, .4, 1, 0, 1],
  dust: [.42, .38, .33, .3, .28, .25, -.3, 2, .55, 1, 0], water: [.8, .95, 1.25, .55, .75, .95, 16, .25, .75, 0, 0], mist: [.75, .85, .95, .6, .7, .8, 1, 1.5, .3, 1, 0],
  steam: [.9, .9, .92, .6, .6, .65, -2.5, 1, .35, 1, 0],
  mud: [.3, .21, .13, .24, .17, .1, 15, .3, .95, 0, 0], // thrown off tyres in a mud pit: falls like water, but brown and solid
  sauce: [.5, .07, .035, .32, .045, .025, 15, .35, .95, 0, 0], // marinara spatter: falls like water, no mist when it lands
  // tongue: a licking flame (white-yellow at the root, deep red as it climbs); ember: a glowing fleck that drifts up on the heat
  tongue: [2.2, 1.5, .55, 1.3, .32, .06, -4, 2, 1, 0, 1], ember: [2.4, 1.2, .35, 1.4, .25, .05, -2.2, .7, 1, 0, 1], smoke: [0, 0, 0, 0, 0, 0, -1.6, 1.2, .85, 1, 0],
};
const TINTS = {};
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e = new THREE.Euler(), _s3 = new THREE.Vector3(), _p3 = new THREE.Vector3();

export class FX {
  constructor(scene, floorY = 0) {
    this.scene = scene; this.floorY = floorY; this.parts = []; this.shake = 0;
    this.glow = new Layer(scene, TEX.glow, true, 3000); this.puff = new Layer(scene, TEX.puff, false, 2500); this.flame = new Layer(scene, TEX.flame, true, 2500); this.layers = [this.glow, this.puff, this.flame];
    // shrapnel and glass: two instanced meshes, a few hundred pieces each
    this.chunks = []; const cg = new THREE.TetrahedronGeometry(.12);
    this.rock = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: .9 }), 400);
    this.ice = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: .1, metalness: .3, transparent: true, opacity: .8 }), 300);
    for (const m of [this.rock, this.ice]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    // chips: whatever the saw (or anything else) carves off, each piece its own colour. Flakes are flat (wood chips,
    // leaves, paint, plastic, feathers); needles are thin slivers (pine needles, twigs, straw, metal shavings).
    // Light ones (leaves, needles, feathers) flutter down; chips fall like gravel. Both lie on the ground a while.
    this.bits = [];
    const fm = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
    this.flakes = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .018, .1), fm, 520);
    this.needles = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, .02, .2), fm, 360);
    for (const m of [this.flakes, this.needles]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3).setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    // scorch marks: one instanced mesh, oldest recycled
    this.decalMax = 60; this.decalN = 0;
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.decalMax);
    this.decals.count = 0; this.decals.frustumCulled = false; this.decals.renderOrder = 1; scene.add(this.decals);
    // shockwave rings: a small fixed pool
    const rg = new THREE.RingGeometry(.8, 1, 48).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); return { m, age: 1, life: 1, size: 1 }; });
    // flash lights: a FIXED pool that never leaves the scene. Adding or removing a light makes
    // three.js recompile every material, which was the big stutter on every explosion.
    this.lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff9a40, 0, 30, 1.4); l.position.set(0, -50, 0); scene.add(l); return { l, i0: 0, age: 1, life: 1 }; });
    // fires light up what's around them: two pooled lights (made now, so no shader rebuilds mid-match) go to the fires nearest the camera
    this.fireLights = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xff7a2a, 0, 16, 1.6); l.position.set(0, -50, 0); scene.add(l); return l; });
    this.fires = []; this.camPos = null;
  }
  get n() { return this.parts.length + this.chunks.length + this.bits.length; }
  // one carved-off piece. o: { needle, size, life, flutter (0 falls like a stone, 1 drifts like a leaf), metal }
  chip(pos, vel, color, o = {}) {
    const list = this.bits; if (list.length > 860) return;
    const c = TINTS[color] || (TINTS[color] = new THREE.Color(color)), fl = o.flutter ?? 0;
    list.push({ M: o.needle ? this.needles : this.flakes, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, age: 0, life: (o.life ?? 3.5) * (.8 + Math.random() * .4),
      s: (o.size ?? 1) * (.6 + Math.random() * .8), r: c.r, g: c.g, b: c.b, fl, ph: Math.random() * 6, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      sx: (Math.random() - .5) * 30, sy: (Math.random() - .5) * 30, rest: false });
  }
  // kind: fire | smoke | spark | flash | dust | steam | water | mist
  emit(kind, pos, o = {}) {
    const additive = kind === 'fire' || kind === 'spark' || kind === 'flash' || kind === 'ember' || kind === 'tongue', L = kind === 'tongue' ? this.flame : additive ? this.glow : this.puff;
    const n = this.parts.length, cap = this.budget || 5200; if (n > cap || (n > cap * .6 && kind === 'smoke' && Math.random() < (n / cap - .6) * 2.5)) return null; // thin the smoke before hitting the cap
    const k = KIND[kind] || KIND.smoke, v = o.vel;
    const p = { L, kind, x: pos.x, y: pos.y, z: pos.z, vx: v ? v.x : 0, vy: v ? v.y : 0, vz: v ? v.z : 0, age: 0, life: o.life ?? 1, s0: o.size ?? 1, s1: o.grow ?? (o.size ?? 1),
      rot: kind === 'tongue' ? (Math.random() - .5) * .5 : Math.random() * 6, spin: kind === 'tongue' ? (Math.random() - .5) * .8 : (Math.random() - .5) * 1.5, k, op: o.opacity ?? k[8], grav: k[6], drag: k[7], soft: k[9], bounce: kind === 'spark', splash: kind === 'water' || kind === 'mud' || kind === 'sauce', st: o.streak || 0 };
    if (o.grav != null) p.grav = o.grav; // leaves, popcorn: things that fall rather than drift
    if (o.tint) { const c = TINTS[o.tint] || (TINTS[o.tint] = new THREE.Color(o.tint)); p.c = [c.r * 1.1, c.g * 1.1, c.b * 1.1, c.r * .85, c.g * .85, c.b * .85]; }
    else if (kind === 'smoke') { const d = o.shade ?? .12; p.c = [d * 1.4, d * 1.2, d, d, d, d]; p.grav = -(o.rise ?? 1.6); }
    else p.c = k;
    this.parts.push(p); return p;
  }
  chunk(pos, vel, glass) {
    const M = glass ? this.ice : this.rock, list = this.chunks;
    if (list.length > 650) return;
    list.push({ M, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, age: 0, life: 3 + Math.random() * 2, s: glass ? .5 + Math.random() * .7 : .6 + Math.random() * 1.4,
      rx: Math.random() * 6, ry: Math.random() * 6, sx: Math.random() * 12, sy: Math.random() * 12 });
  }
  light(pos, color, intensity, life, dist = 30) {
    let best = this.lights[0]; for (const L of this.lights) if (L.l.intensity < best.l.intensity) best = L;
    best.l.position.copy(pos); best.l.color.set(color); best.l.distance = dist; best.i0 = intensity; best.age = 0; best.life = life; best.l.intensity = intensity;
  }
  scorch(pos, size) {
    const i = this.decalN++ % this.decalMax; this.decals.count = Math.min(this.decalMax, this.decalN);
    _q4.setFromEuler(_e.set(0, Math.random() * 6, 0)); _m4.compose(_p3.set(pos.x, (this.heightAt ? this.heightAt(pos.x, pos.z) + .08 : this.floorY + .012), pos.z), _q4, _s3.set(size, 1, size));
    this.decals.setMatrixAt(i, _m4); this.decals.instanceMatrix.needsUpdate = true;
  }
  ring(pos, size) {
    let r = this.rings[0]; for (const x of this.rings) if (x.age / x.life > r.age / r.life) r = x;
    r.age = 0; r.life = .45; r.size = size; r.m.visible = true; r.m.position.set(pos.x, Math.max(this.floorY + .05, pos.y - .5), pos.z);
  }
  // The big one. power ~1 = rocket, 1.6 = mine, 2.5 = truck totaled
  explode(pos, power = 1, camPos) {
    const P = power, R = () => (Math.random() - .5), d = new THREE.Vector3();
    this.emit('flash', pos, { size: 5 * P, grow: 9 * P, life: .18 });
    this.light(pos, 0xff9a40, 400 * P, .6, 30 * P);
    for (let i = 0; i < 26 * P; i++) { d.set(R(), Math.random() * .8 + .1, R()).normalize(); _p3.copy(pos).addScaledVector(d, .3); this.emit('fire', _p3, { vel: d.multiplyScalar((4 + Math.random() * 7) * Math.sqrt(P)), size: 1.2 * P, grow: (2.5 + Math.random() * 1.5) * P, life: .45 + Math.random() * .45 }); }
    for (let i = 0; i < 22 * P; i++) { d.set(R(), Math.random() * .9 + .2, R()).normalize(); _p3.copy(pos).addScaledVector(d, .5); this.emit('smoke', _p3, { vel: d.multiplyScalar(2 + Math.random() * 4), size: 1.5 * P, grow: (4 + Math.random() * 3) * P, life: 2.5 + Math.random() * 2.5, shade: .06 + Math.random() * .1 }); }
    for (let i = 0; i < 40 * P; i++) { d.set(R(), Math.random() * .9, R()).normalize(); this.emit('spark', pos, { vel: d.multiplyScalar(10 + Math.random() * 16), size: .25, grow: .05, life: .5 + Math.random() * .8 }); }
    for (let i = 0; i < 14 * P; i++) { d.set(R(), Math.random() * .8 + .3, R()).normalize(); this.chunk(pos, d.multiplyScalar(7 + Math.random() * 10)); }
    this.ring(pos, 7 * P);
    if (pos.y - this.floorY < 2.5) this.scorch(pos, 3.5 * P);
    if (camPos) this.shake = Math.max(this.shake, P * .9 * Math.max(0, 1 - camPos.distanceTo(pos) / 45));
    sfx.boom(power, pos);
  }
// a fire that keeps burning, per frame: licking tongues, a hot glow at the base, embers riding the heat, and a smoke
  // column whose colour says what's burning (wood: grey-brown, plastic and fuel: black, hay: pale)
  fireAt(pos, big = 1, dt = 1 / 60, smoke = .1, spread = .5) {
    const r = (a) => (Math.random() - .5) * a;
    if (this.fires.length < 40) this.fires.push(pos.x, pos.y, pos.z, big);
    const n = dt * 34 * big; for (let i = 0; i < n || Math.random() < n - i; i++) _p3.set(pos.x + r(spread * 2 * big), pos.y + Math.random() * .2, pos.z + r(spread * 2 * big)), this.emit('tongue', _p3, { vel: _s3.set(r(.6), 1.8 + big * 1.2 + Math.random() * 1.5, r(.6)), size: (.55 + Math.random() * .45) * big, grow: .25 * big, life: .45 + Math.random() * .35 });
    if (Math.random() < dt * 14 * big) this.emit('fire', _p3.set(pos.x + r(spread * big), pos.y + .2, pos.z + r(spread * big)), { vel: _s3.set(0, 1, 0), size: 1.4 * big, grow: .8 * big, life: .3, opacity: .55 });
    if (Math.random() < dt * 5 * big) this.emit('ember', _p3.set(pos.x + r(spread * big), pos.y + .5 * big, pos.z + r(spread * big)), { vel: _s3.set(r(1.6), 2 + Math.random() * 3, r(1.6)), size: .12, grow: .04, life: 1.2 + Math.random() * 1.4 });
    if (Math.random() < dt * 9 * big) this.emit('smoke', _p3.set(pos.x + r(spread * big), pos.y + 1.2 * big + .6, pos.z + r(spread * big)), { vel: _s3.set(r(.7), 2.2 + big * .6, r(.7)), size: .9 * big, grow: 4.5 * big, life: 4 + big, shade: smoke, rise: 1.2 });
  }
  sparks(pos, n = 8, dir) {
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      d.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize(); if (dir) d.addScaledVector(dir, 1.2).normalize();
      this.emit('spark', pos, { vel: d.multiplyScalar(5 + Math.random() * 8), size: .1, grow: .05, life: .25 + Math.random() * .45, streak: .03 });
    }
  }
  updateFireLights() {
    const F = this.fires, c = this.camPos, best = [-1, -1], bd = [1e9, 1e9];
    if (c) for (let i = 0; i < F.length; i += 4) {
      const d = (F[i] - c.x) ** 2 + (F[i + 2] - c.z) ** 2 - F[i + 3] * 60;
      if (d < bd[0]) { bd[1] = bd[0]; best[1] = best[0]; bd[0] = d; best[0] = i; } else if (d < bd[1]) { bd[1] = d; best[1] = i; }
    }
    const t = performance.now() / 1000;
    this.fireLights.forEach((l, k) => {
      const i = best[k]; if (i < 0) { l.intensity = 0; l.position.y = -50; return; }
      l.position.set(F[i], F[i + 1] + .9 + F[i + 3] * .4, F[i + 2]);
      l.intensity = (14 + F[i + 3] * 10) * (.8 + .12 * Math.sin(t * 17 + k * 3) + .08 * Math.sin(t * 41 + k));
      l.distance = 10 + F[i + 3] * 5;
    });
    F.length = 0;
  }
  update(dt) {
    this.updateFireLights();
    const fy = this.floorY, fog = this.scene.fog, HA = this.heightAt;
    for (const L of this.layers) { L.n = 0; if (fog) { L.u.fogColor.value.copy(fog.color); L.u.fogNear.value = fog.near; L.u.fogFar.value = fog.far; } }
    const parts = this.parts; let w = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.age += dt; const t = p.age / p.life;
      if (t >= 1) continue;
      p.vy -= p.grav * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.splash && p.y < (HA ? HA(p.x, p.z) : fy) + .1) { p.age = p.life; if (p.kind === 'water' && Math.random() < .25) this.emit('mist', _p3.set(p.x, p.y + .2, p.z), { vel: _s3.set((Math.random() - .5) * 3, .5, (Math.random() - .5) * 3), size: .8, grow: 2.5, life: .8 }); continue; }
      if (p.bounce && p.y < (HA ? HA(p.x, p.z) : fy) + .05) { p.y = (HA ? HA(p.x, p.z) : fy) + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      parts[w++] = p;
      const L = p.L; if (L.n >= L.cap) continue; const j = L.n++;
      const sz = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) ** 2); p.rot += p.spin * dt;
      const c = p.c, m = Math.min(1, t * 1.4), fadeIn = Math.min(1, p.age / .08);
      L.pos.array[j * 3] = p.x; L.pos.array[j * 3 + 1] = p.y; L.pos.array[j * 3 + 2] = p.z;
      L.sr.array[j * 2] = sz; L.sr.array[j * 2 + 1] = p.rot;
      L.vel.array[j * 3] = p.vx * p.st; L.vel.array[j * 3 + 1] = p.vy * p.st; L.vel.array[j * 3 + 2] = p.vz * p.st;
      L.col.array[j * 4] = c[0] + (c[3] - c[0]) * m; L.col.array[j * 4 + 1] = c[1] + (c[4] - c[1]) * m; L.col.array[j * 4 + 2] = c[2] + (c[5] - c[2]) * m;
      L.col.array[j * 4 + 3] = p.op * fadeIn * (p.soft ? (1 - t) ** 1.3 : 1 - t);
    }
    parts.length = w;
    for (const L of this.layers) { L.g.instanceCount = L.n; for (const a of [L.pos, L.sr, L.col, L.vel]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, L.n * a.itemSize); } }
    // chunks
    const ch = this.chunks; let cw = 0, nr = 0, ni = 0;
    for (let i = 0; i < ch.length; i++) {
      const p = ch[i]; p.age += dt; if (p.age >= p.life) continue;
      p.vy -= 14 * dt; const dr = Math.max(0, 1 - .3 * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = HA ? HA(p.x, p.z) : fy; if (p.y < gy + .05) { p.y = gy + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      const moving = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz > .5; if (moving) { p.rx += p.sx * dt; p.ry += p.sy * dt; }
      ch[cw++] = p;
      const idx = p.M === this.rock ? nr++ : ni++; if (idx >= p.M.instanceMatrix.count) continue;
      const fade = Math.min(1, (p.life - p.age) * 2);
      _q4.setFromEuler(_e.set(p.rx, p.ry, 0)); _m4.compose(_p3.set(p.x, p.y, p.z), _q4, _s3.setScalar(p.s * fade)); p.M.setMatrixAt(idx, _m4);
    }
    ch.length = cw; this.rock.count = Math.min(nr, 400); this.ice.count = Math.min(ni, 300);
    // chips: chips arc and bounce; leaves and needles hit terminal velocity fast and sway on the way down
    const bt = this.bits; let bw = 0, nf = 0, nn = 0;
    for (let i = 0; i < bt.length; i++) {
      const p = bt[i]; p.age += dt; if (p.age >= p.life) continue; bt[bw++] = p;
      if (!p.rest) {
        const dr = Math.max(0, 1 - (.4 + p.fl * 4.5) * dt); p.vy -= (14 - p.fl * 6) * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr;
        if (p.fl) { p.ph += dt * 5; p.vx += Math.cos(p.ph) * p.fl * 3 * dt; p.vz += Math.sin(p.ph * .8) * p.fl * 3 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.sx * dt * (1 - p.fl * .6); p.ry += p.sy * dt;
        const gy = (HA ? HA(p.x, p.z) : fy) + .02;
        if (p.y < gy) { p.y = gy; if (p.fl > .3 || Math.abs(p.vy) < 1.5) { p.rest = true; p.rx = Math.PI * (Math.random() < .5 ? 0 : 1) + (Math.random() - .5) * .3; p.rz = (Math.random() - .5) * .3; } else { p.vy *= -.3; p.vx *= .5; p.vz *= .5; } }
      }
      const M = p.M, idx = M === this.flakes ? nf++ : nn++; if (idx >= M.instanceMatrix.count) continue;
      const fade = Math.min(1, (p.life - p.age) * 1.5);
      _q4.setFromEuler(_e.set(p.rx, p.ry, p.rest ? p.rz : 0)); _m4.compose(_p3.set(p.x, p.y, p.z), _q4, _s3.setScalar(p.s * fade)); M.setMatrixAt(idx, _m4);
      M.instanceColor.array[idx * 3] = p.r; M.instanceColor.array[idx * 3 + 1] = p.g; M.instanceColor.array[idx * 3 + 2] = p.b;
    }
    bt.length = bw; this.flakes.count = Math.min(nf, this.flakes.instanceMatrix.count); this.needles.count = Math.min(nn, this.needles.instanceMatrix.count);
    for (const M of [this.flakes, this.needles]) if (M.count || M._was) { M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; M._was = M.count; }
    this.rock.instanceMatrix.needsUpdate = true; this.ice.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) { if (!r.m.visible) continue; r.age += dt; const t = r.age / r.life; if (t >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(1 + t * r.size); r.m.material.opacity = .7 * (1 - t); }
    for (const L of this.lights) { if (L.age >= L.life) continue; L.age += dt; L.l.intensity = L.age >= L.life ? 0 : L.i0 * Math.max(0, 1 - L.age / L.life) ** 2; }
    this.shake *= Math.pow(.015, dt);
  }
}

// sound lives in audio.js; re-exported here so older imports keep working
export { sfx, unlockAudio, engineSound } from './audio.js';
