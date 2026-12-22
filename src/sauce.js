// Meatball mess. Every meatball leaves the launcher with a few strands of spaghetti and a spatter of marinara, and
// wherever it rolls it paints a sauce trail on the ground. Trail splats and noodles fade out as the meatball does.
// Two instanced meshes with fixed caps (oldest recycled), so a meatball barrage costs two draw calls and no new GPU memory.
import * as THREE from 'three';
import { toon } from './kit.js';

const NOODLES = 48, STRANDS = 3, RIDERS = 16, SPLATS = 160; // loose noodles, strands streaming off each ball, balls that get them
const rnd = (a, b) => a + Math.random() * (b - a);

// one limp strand of spaghetti: a thin tube along a lazy S, about 0.9 m long
const noodleGeo = (() => {
  const pts = []; for (let i = 0; i <= 10; i++) { const u = i / 10; pts.push(new THREE.Vector3((u - .5) * .9, Math.sin(u * 9) * .04, Math.sin(u * 6.3) * .1)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, .022, 5);
})();
export const noodleMat = toon('#f0cf78');

// a sauce splat: a lumpy red blob, darker where it pools at the rim, a few flecks and a basil leaf now and then
let _tex = null;
function splatTex() {
  if (_tex) return _tex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const blob = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, rr = r * (.78 + .22 * Math.sin(a * 3 + r) * Math.cos(a * 5 - r)); x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } x.fill(); };
  blob(64, 64, 44, 'rgba(140,22,12,.92)');
  blob(62, 66, 36, 'rgba(200,40,20,.95)');
  blob(58, 60, 18, 'rgba(232,78,40,.9)'); // a wet highlight
  for (let i = 0; i < 9; i++) { const a = Math.random() * 7, d = 46 + Math.random() * 14; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 3 + Math.random() * 5, 'rgba(150,24,12,.9)'); } // flecks
  for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(240,200,120,.55)'; x.fillRect(40 + Math.random() * 48, 40 + Math.random() * 48, 3, 2); } // onion bits
  x.fillStyle = 'rgba(46,110,40,.9)'; x.beginPath(); x.ellipse(74, 56, 7, 3.5, .6, 0, 7); x.fill(); // basil
  _tex = new THREE.CanvasTexture(c); _tex.colorSpace = THREE.SRGBColorSpace; return _tex;
}
// unlit, with a per-instance alpha so each splat fades on its own
export function splatMat() {
  const m = new THREE.MeshBasicMaterial({ map: splatTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float iAlpha; varying float vAlpha;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = iAlpha;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vAlpha;');
  };
  return m;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _x = new THREE.Vector3(1, 0, 0), _d = new THREE.Vector3(), _w = new THREE.Quaternion();

export class Sauce {
  constructor(g) {
    this.g = g; this.noodles = []; this.splats = []; this.si = 0; this.balls = [];
    this.nm = new THREE.InstancedMesh(noodleGeo, noodleMat, NOODLES + STRANDS * RIDERS);
    const pg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(SPLATS), 1).setUsage(THREE.DynamicDrawUsage); pg.setAttribute('iAlpha', this.alpha);
    this.sm = new THREE.InstancedMesh(pg, splatMat(), SPLATS); this.sm.renderOrder = 1;
    for (const m of [this.nm, this.sm]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.userData.noBake = true; g.S.add(m); }
  }
  ground(x, z) { return this.g.heightAt(x, z); }
  splat(x, z, size, life) {
    if (this.g.isWater?.(x, z)) return;
    const s = { x, y: this.ground(x, z) + .05 + (this.si % 7) * .002, z, size, yaw: Math.random() * 7, age: 0, life };
    if (this.splats.length < SPLATS) this.splats.push(s); else this.splats[this.si % SPLATS] = s;
    this.si++;
  }
  fling(from, vel) {
    const n = { x: from.x, y: from.y, z: from.z, vx: vel.x, vy: vel.y, vz: vel.z, rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), sx: rnd(-9, 9), sy: rnd(-9, 9), sz: rnd(-9, 9), age: 0, life: rnd(4.5, 6), down: false };
    if (this.noodles.length >= NOODLES) this.noodles.shift(); this.noodles.push(n);
  }
  track(d) { this.balls.push({ d, lx: d.body.position.x, lz: d.body.position.z, run: 0, landed: false, pv: d.body.velocity.clone() }); }

  update(dt) {
    const g = this.g;
    // meatballs: paint the trail, spatter on hard hits, shrink away at the end instead of popping
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const B = this.balls[i], d = B.d, b = d.body;
      if (!b.world) { this.balls.splice(i, 1); continue; }
      const p = b.position, v = b.velocity, gy = this.ground(p.x, p.z), low = p.y - gy < .55, left = Math.max(0, d.life ?? 6);
      const jolt = Math.hypot(v.x - B.pv.x, v.y - B.pv.y, v.z - B.pv.z); B.pv.copy(v);
      if (jolt > 9) { // smacked into something: sauce flies
        for (let k = 0; k < 6; k++) g.fx.emit('sauce', _p.set(p.x, p.y + .15, p.z), { vel: _s.set(rnd(-3, 3), rnd(1.5, 4.5), rnd(-3, 3)), size: rnd(.12, .22), grow: .3, life: rnd(.5, .8) });
        if (low) this.splat(p.x, p.z, rnd(1, 1.4), left + .8);
        if (!B.shed) { B.shed = true; for (let k = 0; k < 2; k++) this.fling(p, _s.set(v.x * .3 + rnd(-3, 3), rnd(2, 5), v.z * .3 + rnd(-3, 3))); } // the first smack knocks a couple of noodles loose
      }
      if (low) {
        if (!B.landed) { B.landed = true; this.splat(p.x, p.z, rnd(1.1, 1.5), left + .8); B.lx = p.x; B.lz = p.z; }
        const step = Math.hypot(p.x - B.lx, p.z - B.lz);
        if (step > .7) { B.run += step; const wet = Math.max(.3, 1 - B.run / 45); this.splat(p.x, p.z, rnd(.75, 1.05) * wet, left + .8); B.lx = p.x; B.lz = p.z; }
      } else { B.lx = p.x; B.lz = p.z; }
      if (left < .5) d.obj.scale.setScalar(Math.max(.05, left / .5));
    }
    // noodles: tumble through the air, land flat and lie there
    const N = this.noodles; let ni = 0;
    for (let i = N.length - 1; i >= 0; i--) {
      const n = N[i]; n.age += dt; if (n.age >= n.life) { N.splice(i, 1); continue; }
      if (!n.down) {
        n.vy -= 16 * dt; const dr = Math.max(0, 1 - .6 * dt); n.vx *= dr; n.vz *= dr; n.x += n.vx * dt; n.y += n.vy * dt; n.z += n.vz * dt;
        n.rx += n.sx * dt; n.ry += n.sy * dt; n.rz += n.sz * dt;
        const gy = this.ground(n.x, n.z); if (n.y < gy + .04) { n.y = gy + .04; n.down = true; n.rx = 0; n.rz = 0; if (g.isWater?.(n.x, n.z)) n.life = Math.min(n.life, n.age + .4); }
      }
    }
    for (const n of N) {
      const k = Math.min(1, (n.life - n.age) / 1.2);
      _q.setFromEuler(_e.set(n.rx, n.ry, n.rz)); _m.compose(_p.set(n.x, n.y, n.z), _q, _s.set(k, k, k)); this.nm.setMatrixAt(ni++, _m);
    }
    // and a few strands stream off the back of every moving ball, so it reads as spaghetti and meatball all the way out
    for (const B of this.balls.slice(-RIDERS)) {
      const b = B.d.body, v = b.velocity, sp = v.length(), k = Math.min(1, Math.max(0, (sp - 3) / 8)) * B.d.obj.scale.x; if (k < .05) continue;
      B.wag = (B.wag ?? rnd(0, 6)) + dt * 22; _d.set(-v.x / sp, -v.y / sp, -v.z / sp);
      for (let j = 0; j < STRANDS; j++) {
        const a = j / STRANDS * 6.28 + B.wag * .25, w = B.wag + j * 2.1, L = k * (1.15 + .2 * j);
        _q.setFromUnitVectors(_x, _d).multiply(_w.setFromEuler(_e.set(a, Math.sin(w) * .22, Math.cos(w * .8) * .22)));
        _p.set(.22 + .45 * L, Math.cos(a) * .15, Math.sin(a) * .15).applyQuaternion(_q).add(B.d.obj.position); // the drawn ball: the body runs up to a step ahead of it
        _m.compose(_p, _q, _s.set(L, k * 1.6, k * 1.6)); this.nm.setMatrixAt(ni++, _m);
      }
    }
    this.nm.count = ni; if (ni) this.nm.instanceMatrix.needsUpdate = true;
    // splats: soak in over their last second and a half
    let si = 0; const A = this.alpha.array;
    for (const s of this.splats) {
      s.age += dt; const left = s.life - s.age; if (left <= 0) continue;
      const grow = Math.min(1, .35 + s.age * 6); // they spread as they land
      _q.setFromEuler(_e.set(0, s.yaw, 0)); _m.compose(_p.set(s.x, s.y, s.z), _q, _s.set(s.size * grow, 1, s.size * grow)); this.sm.setMatrixAt(si, _m);
      A[si++] = Math.min(1, left / 1.5) * .92;
    }
    this.sm.count = si; if (si) this.sm.instanceMatrix.needsUpdate = this.alpha.needsUpdate = true;
    if (this.splats.length && si === 0) { this.splats.length = 0; this.si = 0; }
  }
}
