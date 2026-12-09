// Particles, explosions, scorch marks and synthesised sound.
// Cartoon world, gritty explosions: fire glows (bloom picks it up), smoke is dark and heavy.
import * as THREE from 'three';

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
const TEX = {
  glow: softTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]),
  puff: puffTex(),
  scorch: softTex([[0, 'rgba(10,8,6,.95)'], [.45, 'rgba(20,14,10,.75)'], [.8, 'rgba(30,20,12,.25)'], [1, 'rgba(0,0,0,0)']]),
};

// All particles of one blend mode draw in ONE call: an instanced quad that faces the camera in the
// vertex shader. No per-particle objects, no per-particle materials, nothing allocated per puff.
const VS = `
attribute vec3 iPos; attribute vec2 iSR; attribute vec4 iCol;
varying vec2 vUv; varying vec4 vCol; varying float vDepth;
void main(){
  vUv = uv; vCol = iCol;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  float c = cos(iSR.y), s = sin(iSR.y);
  vec2 p = position.xy * iSR.x;
  mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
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
    g.setAttribute('iPos', this.pos); g.setAttribute('iSR', this.sr); g.setAttribute('iCol', this.col); g.instanceCount = 0;
    this.u = { map: { value: tex }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1e5 }, fogFar: { value: 2e5 }, additive: { value: additive ? 1 : 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 3 : 2; this.g = g; scene.add(this.mesh);
  }
}
const KIND = { // colour at birth, colour at death, gravity, drag, opacity, fades like smoke
  fire: [1.6, 1.1, .45, .8, .15, .02, -3, 2.5, 1, 0, 1], flash: [3, 2.6, 1.8, 1.4, .5, .1, 0, 0, 1, 0, 1], spark: [3, 2.2, 1, 1.5, .4, .05, 14, .4, 1, 0, 1],
  dust: [.42, .38, .33, .3, .28, .25, -.3, 2, .55, 1, 0], water: [.8, .95, 1.25, .55, .75, .95, 16, .25, .75, 0, 0], mist: [.75, .85, .95, .6, .7, .8, 1, 1.5, .3, 1, 0],
  steam: [.9, .9, .92, .6, .6, .65, -2.5, 1, .35, 1, 0], smoke: [0, 0, 0, 0, 0, 0, -1.6, 1.2, .85, 1, 0],
};
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e = new THREE.Euler(), _s3 = new THREE.Vector3(), _p3 = new THREE.Vector3();

export class FX {
  constructor(scene, floorY = 0) {
    this.scene = scene; this.floorY = floorY; this.parts = []; this.shake = 0;
    this.glow = new Layer(scene, TEX.glow, true, 3000); this.puff = new Layer(scene, TEX.puff, false, 2500);
    // shrapnel and glass: two instanced meshes, a few hundred pieces each
    this.chunks = []; const cg = new THREE.TetrahedronGeometry(.12);
    this.rock = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: .9 }), 400);
    this.ice = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: .1, metalness: .3, transparent: true, opacity: .8 }), 300);
    for (const m of [this.rock, this.ice]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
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
  }
  get n() { return this.parts.length + this.chunks.length; }
  // kind: fire | smoke | spark | flash | dust | steam | water | mist
  emit(kind, pos, o = {}) {
    const additive = kind === 'fire' || kind === 'spark' || kind === 'flash', L = additive ? this.glow : this.puff;
    if (this.parts.length > 5200) return null;
    const k = KIND[kind] || KIND.smoke, v = o.vel;
    const p = { L, kind, x: pos.x, y: pos.y, z: pos.z, vx: v ? v.x : 0, vy: v ? v.y : 0, vz: v ? v.z : 0, age: 0, life: o.life ?? 1, s0: o.size ?? 1, s1: o.grow ?? (o.size ?? 1),
      rot: Math.random() * 6, spin: (Math.random() - .5) * 1.5, k, op: o.opacity ?? k[8], grav: k[6], drag: k[7], soft: k[9], bounce: kind === 'spark', splash: kind === 'water' };
    if (kind === 'smoke') { const d = o.shade ?? .12; p.c = [d * 1.4, d * 1.2, d, d, d, d]; p.grav = -(o.rise ?? 1.6); }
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
    _q4.setFromEuler(_e.set(0, Math.random() * 6, 0)); _m4.compose(_p3.set(pos.x, this.floorY + .012, pos.z), _q4, _s3.set(size, 1, size));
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
  sparks(pos, n = 8, dir) {
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      d.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize(); if (dir) d.addScaledVector(dir, 1.2).normalize();
      this.emit('spark', pos, { vel: d.multiplyScalar(5 + Math.random() * 8), size: .18, grow: .04, life: .25 + Math.random() * .45 });
    }
  }
  update(dt) {
    const fy = this.floorY, fog = this.scene.fog;
    for (const L of [this.glow, this.puff]) { L.n = 0; if (fog) { L.u.fogColor.value.copy(fog.color); L.u.fogNear.value = fog.near; L.u.fogFar.value = fog.far; } }
    const parts = this.parts; let w = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.age += dt; const t = p.age / p.life;
      if (t >= 1) continue;
      p.vy -= p.grav * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.splash && p.y < fy + .1) { p.age = p.life; if (Math.random() < .25) this.emit('mist', _p3.set(p.x, fy + .3, p.z), { vel: _s3.set((Math.random() - .5) * 3, .5, (Math.random() - .5) * 3), size: .8, grow: 2.5, life: .8 }); continue; }
      if (p.bounce && p.y < fy + .05) { p.y = fy + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      parts[w++] = p;
      const L = p.L; if (L.n >= L.cap) continue; const j = L.n++;
      const sz = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) ** 2); p.rot += p.spin * dt;
      const c = p.c, m = Math.min(1, t * 1.4), fadeIn = Math.min(1, p.age / .08);
      L.pos.array[j * 3] = p.x; L.pos.array[j * 3 + 1] = p.y; L.pos.array[j * 3 + 2] = p.z;
      L.sr.array[j * 2] = sz; L.sr.array[j * 2 + 1] = p.rot;
      L.col.array[j * 4] = c[0] + (c[3] - c[0]) * m; L.col.array[j * 4 + 1] = c[1] + (c[4] - c[1]) * m; L.col.array[j * 4 + 2] = c[2] + (c[5] - c[2]) * m;
      L.col.array[j * 4 + 3] = p.op * fadeIn * (p.soft ? (1 - t) ** 1.3 : 1 - t);
    }
    parts.length = w;
    for (const L of [this.glow, this.puff]) { L.g.instanceCount = L.n; for (const a of [L.pos, L.sr, L.col]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, L.n * a.itemSize); } }
    // chunks
    const ch = this.chunks; let cw = 0, nr = 0, ni = 0;
    for (let i = 0; i < ch.length; i++) {
      const p = ch[i]; p.age += dt; if (p.age >= p.life) continue;
      p.vy -= 14 * dt; const dr = Math.max(0, 1 - .3 * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < fy + .05) { p.y = fy + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      const moving = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz > .5; if (moving) { p.rx += p.sx * dt; p.ry += p.sy * dt; }
      ch[cw++] = p;
      const idx = p.M === this.rock ? nr++ : ni++; if (idx >= p.M.instanceMatrix.count) continue;
      const fade = Math.min(1, (p.life - p.age) * 2);
      _q4.setFromEuler(_e.set(p.rx, p.ry, 0)); _m4.compose(_p3.set(p.x, p.y, p.z), _q4, _s3.setScalar(p.s * fade)); p.M.setMatrixAt(idx, _m4);
    }
    ch.length = cw; this.rock.count = Math.min(nr, 400); this.ice.count = Math.min(ni, 300);
    this.rock.instanceMatrix.needsUpdate = true; this.ice.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) { if (!r.m.visible) continue; r.age += dt; const t = r.age / r.life; if (t >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(1 + t * r.size); r.m.material.opacity = .7 * (1 - t); }
    for (const L of this.lights) { if (L.age >= L.life) continue; L.age += dt; L.l.intensity = L.age >= L.life ? 0 : L.i0 * Math.max(0, 1 - L.age / L.life) ** 2; }
    this.shake *= Math.pow(.015, dt);
  }
}

// ---------- sound: everything is synthesised, no audio files ----------
let AC, NB;
export function unlockAudio() {
  try {
    if (!AC) {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NB.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (AC.state === 'suspended') AC.resume();
  } catch (e) { /* no audio available */ }
}
const ok = () => AC && AC.state === 'running';
function tone(type, f0, f1, dur, vol, t0 = 0) {
  const t = AC.currentTime + t0, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol, f0, f1, type = 'lowpass', q = 1, t0 = 0) {
  const t = AC.currentTime + t0, s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = NB; s.playbackRate.value = .7 + Math.random() * .6; fl.type = type; fl.Q.value = q;
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(fl).connect(g).connect(AC.destination); s.start(t, Math.random()); s.stop(t + dur);
}
export const sfx = {
  boom(p = 1) { if (!ok()) return; noise(1.4 * Math.min(p, 2), .6, 1200, 40); tone('sine', 80, 25, .8, .5); noise(.25, .3, 5000, 800, 'highpass'); },
  crunch(s = 1) { if (!ok()) return; const v = Math.min(1, s); noise(.35, .45 * v, 2200, 300, 'bandpass', 2); tone('square', 110, 45, .2, .12 * v); noise(.5, .15 * v, 6000, 2000, 'highpass', 1, .05); },
  clank() { if (!ok()) return; const f = 500 + Math.random() * 900; tone('triangle', f, f * .97, .25, .08); tone('square', f * 2.7, f * 2.6, .08, .03); },
  glass() { if (!ok()) return; for (let i = 0; i < 6; i++) tone('sine', 2500 + Math.random() * 3000, 2000, .15, .04, i * .025); noise(.3, .15, 8000, 4000, 'highpass'); },
  whoosh() { if (!ok()) return; tone('sawtooth', 160, 700, .35, .05); noise(.5, .15, 3000, 500); },
  thud(s = 1) { if (!ok()) return; noise(.25, .35 * Math.min(1, s), 400, 60); tone('sine', 70, 40, .2, .3 * Math.min(1, s)); },
  scrape() { if (!ok()) return; noise(.12, .08, 3500, 2500, 'bandpass', 4); },
  horn() { if (!ok()) return; tone('square', 233, 233, .4, .05); tone('square', 294, 294, .4, .05); },
  splash() { if (!ok()) return; noise(.6, .25, 2500, 900, 'bandpass', .8); },
  hiss() { if (!ok()) return; noise(.4, .06, 6000, 5000, 'highpass'); },
  click() { if (!ok()) return; tone('square', 900, 600, .04, .05); },
};
let eng;
export function engineSound(speed, on) {
  if (!ok()) return;
  if (!eng) {
    const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0;
    o.connect(f); o2.connect(f); f.connect(g).connect(AC.destination); o.start(); o2.start(); eng = { o, o2, g };
  }
  const f = 36 + Math.min(speed, 30) * 3.2;
  eng.o.frequency.value = f; eng.o2.frequency.value = f * .5 + 1.5;
  eng.g.gain.value = on ? .02 + Math.min(speed, 30) * .0012 : 0;
}
