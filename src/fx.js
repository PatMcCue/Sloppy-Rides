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

export class FX {
  constructor(scene, floorY = 0) {
    this.scene = scene; this.floorY = floorY; this.parts = []; this.pool = []; this.lights = []; this.decals = [];
    this.shake = 0;
    this.chunkGeo = new THREE.TetrahedronGeometry(.12);
    this.chunkMat = new THREE.MeshStandardMaterial({ color: 0x2a2522, roughness: .9 });
    this.glassMat = new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: .1, metalness: .3, transparent: true, opacity: .8 });
    this.ringGeo = new THREE.RingGeometry(.8, 1, 48); this.ringGeo.rotateX(-Math.PI / 2);
  }
  sprite(tex, blending) {
    let s = this.pool.find(p => !p.visible && p.material.map === tex && p.material.blending === blending);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending, transparent: true, depthWrite: false, fog: true }));
      this.pool.push(s); this.scene.add(s);
    }
    s.visible = true; return s;
  }
  // kind: 'fire' | 'smoke' | 'spark' | 'flash' | 'dust' | 'steam'
  emit(kind, pos, o = {}) {
    const add = kind === 'fire' || kind === 'spark' || kind === 'flash';
    const s = this.sprite(add ? TEX.glow : TEX.puff, add ? THREE.AdditiveBlending : THREE.NormalBlending);
    s.position.copy(pos);
    const v = o.vel ? o.vel.clone() : new THREE.Vector3();
    const p = { s, kind, v, age: 0, life: o.life ?? 1, size0: o.size ?? 1, size1: o.grow ?? (o.size ?? 1), rot: Math.random() * 6, spin: (Math.random() - .5) * 1.5 };
    s.material.rotation = p.rot;
    if (kind === 'fire') { p.c0 = new THREE.Color(1.6, 1.1, .45); p.c1 = new THREE.Color(.8, .15, .02); p.grav = -3; p.drag = 2.5; }
    if (kind === 'flash') { p.c0 = new THREE.Color(3, 2.6, 1.8); p.c1 = new THREE.Color(1.4, .5, .1); p.grav = 0; p.drag = 0; }
    if (kind === 'spark') { p.c0 = new THREE.Color(3, 2.2, 1); p.c1 = new THREE.Color(1.5, .4, .05); p.grav = 14; p.drag = .4; p.bounce = true; }
    if (kind === 'smoke') { const d = o.shade ?? .12; p.c0 = new THREE.Color(d * 1.4, d * 1.2, d); p.c1 = new THREE.Color(d, d, d); p.grav = -(o.rise ?? 1.6); p.drag = 1.2; p.op = o.opacity ?? .85; }
    if (kind === 'dust') { p.c0 = new THREE.Color(.42, .38, .33); p.c1 = new THREE.Color(.3, .28, .25); p.grav = -.3; p.drag = 2; p.op = .55; }
    if (kind === 'water') { p.c0 = new THREE.Color(.8, .95, 1.25); p.c1 = new THREE.Color(.55, .75, .95); p.grav = 16; p.drag = .25; p.op = .75; p.splash = true; }
    if (kind === 'mist') { p.c0 = new THREE.Color(.75, .85, .95); p.c1 = new THREE.Color(.6, .7, .8); p.grav = 1; p.drag = 1.5; p.op = .3; }
    if (kind === 'steam') { p.c0 = new THREE.Color(.9, .9, .92); p.c1 = new THREE.Color(.6, .6, .65); p.grav = -2.5; p.drag = 1; p.op = .35; }
    this.parts.push(p); return p;
  }
  // Physical chunks (shrapnel, glass) that tumble and bounce on the floor
  chunk(pos, vel, glass) {
    const m = new THREE.Mesh(this.chunkGeo, glass ? this.glassMat : this.chunkMat);
    m.position.copy(pos); m.scale.setScalar(glass ? .5 + Math.random() * .7 : .6 + Math.random() * 1.4); m.castShadow = true;
    this.scene.add(m);
    this.parts.push({ mesh: m, v: vel, age: 0, life: 3 + Math.random() * 2, grav: 14, drag: .3, bounce: true, spinV: new THREE.Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12) });
  }
  light(pos, color, intensity, life, dist = 30) {
    const l = new THREE.PointLight(color, intensity, dist, 1.4); l.position.copy(pos); this.scene.add(l);
    this.lights.push({ l, i0: intensity, age: 0, life });
  }
  scorch(pos, size) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - this.decals.length * .01 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6; m.position.set(pos.x, this.floorY + .01, pos.z);
    this.scene.add(m); this.decals.push(m);
    if (this.decals.length > 40) { const d = this.decals.shift(); this.scene.remove(d); d.geometry.dispose(); d.material.dispose(); }
  }
  ring(pos, size) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.position.set(pos.x, Math.max(this.floorY + .05, pos.y - .5), pos.z); this.scene.add(m);
    this.parts.push({ mesh: m, ring: true, age: 0, life: .45, size });
  }
  // The big one. power ~1 = rocket, 1.6 = mine, 2.5 = truck totaled
  explode(pos, power = 1, camPos) {
    const P = power, R = () => (Math.random() - .5);
    this.emit('flash', pos, { size: 5 * P, grow: 9 * P, life: .18 });
    this.light(pos, 0xff9a40, 400 * P, .6, 30 * P);
    for (let i = 0; i < 26 * P; i++) {
      const d = new THREE.Vector3(R(), Math.random() * .8 + .1, R()).normalize();
      this.emit('fire', pos.clone().addScaledVector(d, .3), { vel: d.multiplyScalar((4 + Math.random() * 7) * Math.sqrt(P)), size: 1.2 * P, grow: (2.5 + Math.random() * 1.5) * P, life: .45 + Math.random() * .45 });
    }
    for (let i = 0; i < 22 * P; i++) {
      const d = new THREE.Vector3(R(), Math.random() * .9 + .2, R()).normalize();
      this.emit('smoke', pos.clone().addScaledVector(d, .5), { vel: d.multiplyScalar(2 + Math.random() * 4), size: 1.5 * P, grow: (4 + Math.random() * 3) * P, life: 2.5 + Math.random() * 2.5, shade: .06 + Math.random() * .1 });
    }
    for (let i = 0; i < 40 * P; i++) {
      const d = new THREE.Vector3(R(), Math.random() * .9, R()).normalize();
      this.emit('spark', pos.clone(), { vel: d.multiplyScalar(10 + Math.random() * 16), size: .25, grow: .05, life: .5 + Math.random() * .8 });
    }
    for (let i = 0; i < 14 * P; i++) {
      const d = new THREE.Vector3(R(), Math.random() * .8 + .3, R()).normalize();
      this.chunk(pos.clone(), d.multiplyScalar(7 + Math.random() * 10));
    }
    this.ring(pos, 7 * P);
    if (pos.y - this.floorY < 2.5) this.scorch(pos, 3.5 * P);
    if (camPos) this.shake = Math.max(this.shake, P * .9 * Math.max(0, 1 - camPos.distanceTo(pos) / 45));
    sfx.boom(power);
  }
  sparks(pos, n = 8, dir) {
    for (let i = 0; i < n; i++) {
      const d = new THREE.Vector3(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize();
      if (dir) d.addScaledVector(dir, 1.2).normalize();
      this.emit('spark', pos.clone(), { vel: d.multiplyScalar(5 + Math.random() * 8), size: .18, grow: .04, life: .25 + Math.random() * .45 });
    }
  }
  update(dt) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i]; p.age += dt; const t = p.age / p.life;
      if (t >= 1) {
        if (p.s) p.s.visible = false;
        if (p.mesh) { this.scene.remove(p.mesh); if (p.ring) p.mesh.material.dispose(); }
        this.parts.splice(i, 1); continue;
      }
      if (p.ring) { p.mesh.scale.setScalar(1 + t * p.size); p.mesh.material.opacity = .7 * (1 - t); continue; }
      p.v.y -= (p.grav || 0) * dt; p.v.multiplyScalar(Math.max(0, 1 - (p.drag || 0) * dt));
      const o = p.s || p.mesh; o.position.addScaledVector(p.v, dt);
      if (p.splash && o.position.y < this.floorY + .1) { p.age = p.life; if (Math.random() < .25) this.emit('mist', o.position.clone().setY(this.floorY + .3), { vel: new THREE.Vector3((Math.random() - .5) * 3, .5, (Math.random() - .5) * 3), size: .8, grow: 2.5, life: .8 }); }
      if (p.bounce && o.position.y < this.floorY + .05) { o.position.y = this.floorY + .05; p.v.y *= -.35; p.v.x *= .6; p.v.z *= .6; }
      if (p.mesh) { p.mesh.rotation.x += p.spinV.x * dt * (p.v.lengthSq() > .5 ? 1 : 0); p.mesh.rotation.y += p.spinV.y * dt * (p.v.lengthSq() > .5 ? 1 : 0); continue; }
      const sz = p.size0 + (p.size1 - p.size0) * (1 - (1 - t) ** 2);
      p.s.scale.setScalar(sz); p.rot += p.spin * dt; p.s.material.rotation = p.rot;
      p.s.material.color.copy(p.c0).lerp(p.c1, Math.min(1, t * 1.4));
      const fadeIn = Math.min(1, p.age / .08);
      p.s.material.opacity = (p.op ?? 1) * fadeIn * (p.kind === 'smoke' || p.kind === 'dust' || p.kind === 'steam' || p.kind === 'mist' ? (1 - t) ** 1.3 : (1 - t));
    }
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const L = this.lights[i]; L.age += dt; L.l.intensity = L.i0 * Math.max(0, 1 - L.age / L.life) ** 2;
      if (L.age >= L.life) { this.scene.remove(L.l); L.l.dispose(); this.lights.splice(i, 1); }
    }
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
