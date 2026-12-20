// Weather and time of day, laid over any level after it's built (the battle settings pick them).
//   timeOfDay: relights a lot as day, sunset or night: new sky, sun or moon, fog, ambient. Night puts headlights on
//              every truck (fake beams and pools of light for the rivals: real spotlights cost every shader a light)
//              and lowers the bloom bar so explosions glow for blocks.
//   storm:     dark overcast, sideways rain with splashes, wet shiny ground (one shared shader uniform), lightning
//              that flashes the whole sky and now and then strikes the lot (telegraphed, so it's fair), thunder,
//              gusts that lean on the trucks, water on the camera lens. The frozen lake gets a blizzard instead,
//              the desert a dust storm, and the Tater Dome (indoors) just hears it on the roof.
// Everything here is cheap: a few thousand line segments, a few hundred points, no new lights in a storm.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sky } from './levels/sky.js';
import { wetK, wetSky } from './detail.js';
import { weatherAudio } from './audio.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
// how each lot was built
export const NATIVE_TOD = { railyard: 'sunset', school: 'night', rally: 'sunset', pier: 'sunset', drivein: 'night', mall: 'night', lake: 'day', desert: 'day', camp: 'day', stadium: 'indoor', park: 'day', campus: 'day' };

const TOD = {
  day: { bg: '#a4c8ea', fog: '#cfdfec', hemi: ['#d8e8ff', 1.4], sun: ['#fff0d6', 2.6], elev: [.55, 1], env: .3,
    sky: { top: '#2f6ab8', top2: '#5a92d0', mid: '#a8cce8', bot: '#eae4d4', body: 'sun', bodySize: 44, bodyColor: '#fff6e0', glowInner: 'rgba(255,240,200,.85)', glowOuter: 'rgba(255,210,150,.25)',
      clouds: { n: 18, lit: '#ffffff', shade: '#c8d0e0', rim: null, el: [.08, .5], drift: .003 }, birds: 'crows' } },
  sunset: { bg: '#e8946e', fog: '#e8a080', hemi: ['#ffcfb0', 1.1], sun: ['#ffae70', 2.3], elev: [.16, .26], env: .26,
    sky: { top: '#2a2060', top2: '#5a3a80', mid: '#e8707a', bot: '#ffc488', body: 'sun', bodySize: 64, bodyColor: '#ffb070', glowInner: 'rgba(255,190,120,1)', glowOuter: 'rgba(255,110,90,.4)', stars: 150,
      clouds: { n: 24, lit: '#ffc0a0', shade: '#8a4a7a', rim: 'rgba(255,230,180,1)', el: [.04, .35] }, birds: 'geese' } },
  night: { bg: '#0b1126', fog: '#161e3a', hemi: ['#8ea2ff', .85], sun: ['#c8d4ff', 1.35], elev: [.45, .7], env: .16, bloom: .88,
    sky: { top: '#020512', top2: '#070e26', mid: '#152248', bot: '#2e2c50', body: 'moon', bodySize: 34, stars: 2000,
      clouds: { n: 12, lit: '#3a4470', shade: '#10142a', rim: 'rgba(200,215,255,.6)', el: [.05, .3], opacity: .8 }, birds: 'bats' } },
};

function topLights(S) { const hemi = [], dir = []; for (const o of S.children) { if (o.isHemisphereLight) hemi.push(o); else if (o.isDirectionalLight) dir.push(o); } return { hemi, dir }; }
function hideSky(S) { for (const o of S.children) if (o.name === 'sky') o.visible = false; }
// tilt the sun to the elevation this time of day wants, keeping its compass bearing
function aimSun(g, [lo, hi]) {
  const L = g.sun; if (!L) return;
  const d = (g.sunDir || L.position.clone().sub(L.target.position)).clone().normalize();
  let h = Math.hypot(d.x, d.z); if (h < .05) { d.set(-.8, d.y, -.4); h = Math.hypot(d.x, d.z); }
  const el = Math.min(hi, Math.max(lo, Math.asin(Math.min(1, Math.max(-1, d.y))))), c = Math.cos(el);
  const nd = V(d.x / h * c, Math.sin(el), d.z / h * c);
  if (g.sunDir) g.sunDir.copy(nd); else { const r = L.position.distanceTo(L.target.position) || 80; L.position.copy(L.target.position).addScaledVector(nd, r); }
  delete L.userData.off; // app.js fitSun caches the offset
}

export function applyAtmosphere(g, { tod = 'native', storm = false } = {}) {
  const id = g.level.id, native = NATIVE_TOD[id] || 'day', S = g.S;
  const eff = id === 'stadium' ? 'indoor' : tod === 'native' ? native : tod;
  g.atmo = { tod: eff, storm, bloom: 1 };
  if (eff !== native && TOD[eff]) timeOfDay(g, eff);
  else if (eff === 'night') g.atmo.bloom = TOD.night.bloom;
  if (eff === 'night') nightLights(g);
  if (storm) makeStorm(g, eff);
  return g.atmo;
}

function timeOfDay(g, which) {
  const P = TOD[which], S = g.S, { hemi, dir } = topLights(S);
  S.background = new THREE.Color(P.bg); if (S.fog) S.fog.color.set(P.fog);
  for (const h of hemi) { h.color.set(P.hemi[0]); h.groundColor.lerp(new THREE.Color(which === 'night' ? '#20202a' : '#6a6050'), .5); h.intensity = P.hemi[1]; }
  for (const L of dir) { if (L === g.sun) { L.color.set(P.sun[0]); L.intensity = P.sun[1]; } else L.intensity *= which === 'night' ? .4 : 1; }
  aimSun(g, P.elev);
  hideSky(S); sky(g, { ...P.sky, ground: P.fog, dir: g.sunDir || g.sun?.position.clone().normalize() || V(0, 1, 0) });
  g.envK = P.env; g.atmo.bloom = P.bloom || 1;
}

// ---------- night: headlights for everyone ----------
let beamTex = null, poolTex = null;
function grad(stops, radial) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = radial ? x.createRadialGradient(32, 32, 0, 32, 32, 32) : x.createLinearGradient(0, 0, 0, 64);
  for (const [o, col] of stops) gr.addColorStop(o, col); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function nightLights(g) {
  beamTex ??= grad([[0, 'rgba(255,240,200,.55)'], [.35, 'rgba(255,230,180,.18)'], [1, 'rgba(255,220,160,0)']]);
  poolTex ??= grad([[0, 'rgba(255,240,205,.9)'], [.45, 'rgba(255,230,185,.35)'], [1, 'rgba(255,220,170,0)']], true);
  const beamM = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: true });
  const poolM = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 });
  beamM.userData.noBake = poolM.userData.noBake = true;
  const beamG = new THREE.CylinderGeometry(.18, 1.6, 12, 12, 1, true).translate(0, -6, 0).rotateX(-Math.PI / 2 - .09); // a soft cone, tipped down a touch
  const poolG = new THREE.PlaneGeometry(7, 11).rotateX(-Math.PI / 2);
  const kit = new WeakMap();
  (g.tickers || (g.tickers = [])).push(() => {
    for (const f of g.fighters) {
      const t = f.truck; if (!t || f.human === 1) continue; // player 1 has the real spotlights
      let k = kit.get(t);
      if (!k) {
        const root = t.m.root, heads = ['headL', 'headR'].map(n => t.parts.find(p => p.name === n)).filter(Boolean); root.updateMatrixWorld(true);
        const beams = heads.map(pt => { const m = new THREE.Mesh(beamG, beamM); m.position.copy(root.worldToLocal(pt.root.getWorldPosition(V()))); m.renderOrder = 2; root.add(m); return { m, pt }; });
        const pool = new THREE.Mesh(poolG, poolM); pool.renderOrder = 1; g.S.add(pool);
        k = { beams, pool }; kit.set(t, k); t.onDispose = [...(t.onDispose || []), () => pool.parent?.remove(pool)];
      }
      const on = !t.dead && t.up().y > .4, lit = k.beams.filter(b => b.pt.state !== 'gone');
      for (const b of k.beams) b.m.visible = on && b.pt.state !== 'gone';
      k.pool.visible = on && lit.length > 0 && !t.disposed;
      if (k.pool.visible) { const r = t.m.root, f3 = V(0, 0, 1).applyQuaternion(r.quaternion).setY(0).normalize(), p = r.position; k.pool.position.set(p.x + f3.x * 9, g.heightAt(p.x + f3.x * 9, p.z + f3.z * 9) + .06, p.z + f3.z * 9); k.pool.rotation.y = Math.atan2(f3.x, f3.z); k.pool.material.opacity = lit.length / 2; }
    }
  });
}

// ---------- storm ----------
function makeStorm(g, tod) {
  const id = g.level.id, S = g.S, kind = id === 'stadium' ? 'indoor' : id === 'lake' ? 'snow' : id === 'desert' ? 'dust' : 'rain';
  const dark = tod === 'night', { hemi, dir } = topLights(S);
  const W = { kind, t: 0, gust: 0, gustT: rnd(4, 9), gustOn: 0, ang: Math.random() * Math.PI * 2, next: rnd(4, 9), flash: 0, flashT: 9, strike: null, lens: 0 };
  g.storm = W;
  if (kind !== 'indoor') {
    // overcast: everything dimmer and flatter, fog pulled in and greyed, a low dark sky
    const fogC = new THREE.Color(kind === 'dust' ? '#b8946a' : kind === 'snow' ? '#c4ccd8' : dark ? '#121722' : '#69737f');
    if (S.fog) { S.fog.color.lerp(fogC, .75); S.fog.near = Math.min(S.fog.near, kind === 'dust' ? 18 : 30); S.fog.far *= kind === 'dust' ? .4 : .62; }
    S.background = S.fog ? S.fog.color.clone() : fogC;
    for (const h of hemi) { h.intensity *= kind === 'snow' ? .85 : .66; h.color.lerp(new THREE.Color(kind === 'dust' ? '#e0c098' : '#a8b4c8'), .5); }
    for (const L of dir) L.intensity *= kind === 'snow' ? .55 : kind === 'dust' ? .5 : .32;
    hideSky(S);
    const top = kind === 'dust' ? '#7a5a3a' : dark ? '#05070c' : '#2e343e', mid = '#' + (S.fog?.color || fogC).getHexString();
    W.sky = sky(g, { top, top2: top, mid, bot: mid, ground: mid, dir: g.sunDir || V(0, 1, 0),
      clouds: { n: 46, lit: kind === 'dust' ? '#c8a070' : dark ? '#2a3040' : '#7a8290', shade: kind === 'dust' ? '#6a4a2a' : dark ? '#080a10' : '#30363e', rim: null, el: [.02, .45], opacity: .97, drift: .02 }, birds: null });
    W.skyMats = []; W.sky.traverse(o => { if (o.material) W.skyMats.push(o.material); });
  }
  W.hemi = hemi.map(h => [h, h.intensity]); W.bg = S.background.clone(); W.fog0 = S.fog?.color.clone();
  // falling stuff
  // one box of it round each player's camera; split screen shares the budget out
  const cams = g.cams || [g.cam], share = 1 / Math.sqrt(cams.length);
  W.fields = cams.flatMap(cam => kind === 'rain' ? [rainField(g, W, cam, dark ? '#7a8aa8' : '#b8c6d8', 3200 * share), splashes(g, cam, 380 * share)]
    : kind === 'snow' ? [rainField(g, W, cam, '#ffffff', 2600 * share, true)] : kind === 'dust' ? [rainField(g, W, cam, '#d8b888', 2200 * share, true)] : []);
  if (kind === 'rain') { wetK.value = .9; wetSky.value.set(dark ? '#303a50' : '#5e6a7a'); W.wetSky0 = wetSky.value.clone(); }
  g.cleanups.push(() => { wetK.value = 0; weatherAudio.stop(); });
  // bolts live in the sky group's space: built fresh each strike
  W.boltM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e8eeff').multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  W.boltM.userData.noBake = true;
  W.ringM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#9ab8ff').multiplyScalar(2.5), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  W.ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.6, 40).rotateX(-Math.PI / 2), W.ringM); W.ring.visible = false; S.add(W.ring);
  (g.noBake || (g.noBake = [])).push(W.ring);
  (g.tickers || (g.tickers = [])).push(dt => tickStorm(g, W, dt));
}

// rain streaks (or snow/dust flakes) in a box that follows the camera; the wind leans them
function rainField(g, W, cam, color, n, flakes = false) {
  n = Math.round(n);
  const drops = new Float32Array(n * 4); for (let i = 0; i < n; i++) drops.set([rnd(-38, 38), rnd(0, 30), rnd(-38, 38), rnd(.8, 1.2)], i * 4);
  const pos = new Float32Array(n * (flakes ? 3 : 6)), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = flakes ? new THREE.PointsMaterial({ color, size: W.kind === 'dust' ? .1 : .16, transparent: true, opacity: W.kind === 'dust' ? .55 : .9, depthWrite: false })
    : new THREE.LineBasicMaterial({ color, transparent: true, opacity: .42, depthWrite: false });
  const obj = flakes ? new THREE.Points(geo, mat) : new THREE.LineSegments(geo, mat); obj.frustumCulled = false; mat.userData.noBake = true; g.add(obj); (g.noBake || (g.noBake = [])).push(obj);
  const fall = W.kind === 'rain' ? 30 : W.kind === 'snow' ? 6 : 2.5;
  return { n, tick(dt) {
    const c = cam.position, s = W.windSpd, wx = Math.cos(W.ang) * s, wz = Math.sin(W.ang) * s;
    for (let i = 0; i < n; i++) {
      const o = i * 4; let x = drops[o] + wx * dt, y = drops[o + 1] - fall * drops[o + 3] * dt, z = drops[o + 2] + wz * dt;
      if (W.kind !== 'rain') { x += Math.sin(W.t * 2 + i) * dt * 1.5; y += Math.cos(W.t * 3 + i) * dt * (W.kind === 'dust' ? 2.2 : .4); }
      if (y < 0) { y += 30; x = rnd(-38, 38); z = rnd(-38, 38); } if (y > 30) y -= 30;
      if (x > 38) x -= 76; else if (x < -38) x += 76; if (z > 38) z -= 76; else if (z < -38) z += 76;
      drops[o] = x; drops[o + 1] = y; drops[o + 2] = z;
      const X = c.x + x, Y = c.y - 12 + y, Z = c.z + z;
      if (flakes) { pos[i * 3] = X; pos[i * 3 + 1] = Y; pos[i * 3 + 2] = Z; }
      else { const k = i * 6, sl = .045; pos[k] = X; pos[k + 1] = Y; pos[k + 2] = Z; pos[k + 3] = X - wx * sl; pos[k + 4] = Y + .95; pos[k + 5] = Z - wz * sl; }
    }
    geo.attributes.position.needsUpdate = true;
  } };
}
// little splash flecks popping on the ground round the camera
function splashes(g, cam, n) {
  n = Math.round(n); const pos = new Float32Array(n * 3), life = new Float32Array(n), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: '#dfe8f4', size: .12, transparent: true, opacity: .7, depthWrite: false }); mat.userData.noBake = true;
  const obj = new THREE.Points(geo, mat); obj.frustumCulled = false; g.add(obj); (g.noBake || (g.noBake = [])).push(obj);
  return { tick(dt) {
    const c = cam.position;
    for (let i = 0; i < n; i++) { if ((life[i] -= dt) > 0) continue; life[i] = rnd(.05, .14); const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 26, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; pos[i * 3] = x; pos[i * 3 + 1] = g.heightAt(x, z) + .05; pos[i * 3 + 2] = z; }
    geo.attributes.position.needsUpdate = true;
  } };
}

// a jagged bolt as a camera-facing ribbon, with a couple of forks
function boltMesh(W, from, to, camPos, width) {
  const pts = [from, to];
  for (let pass = 0; pass < 6; pass++) for (let i = pts.length - 1; i > 0; i--) {
    const a = pts[i - 1], b = pts[i], d = a.distanceTo(b), m = a.clone().lerp(b, .5); m.x += rnd(-.22, .22) * d; m.z += rnd(-.22, .22) * d; m.y += rnd(-.06, .06) * d; pts.splice(i, 0, m);
  }
  const strands = [pts];
  for (let f = 0; f < 2; f++) { const s = pts[Math.floor(rnd(.2, .6) * pts.length)], len = from.distanceTo(to) * rnd(.15, .3), br = [s.clone()]; let p = s.clone(); for (let i = 0; i < 10; i++) { p = p.clone().add(V(rnd(-.35, .35) * len / 5, -len / 10, rnd(-.35, .35) * len / 5)); br.push(p); } strands.push(br); }
  const verts = [];
  strands.forEach((st, si) => { const w = width * (si ? .5 : 1);
    for (let i = 1; i < st.length; i++) { const a = st[i - 1], b = st[i], seg = b.clone().sub(a), side = seg.clone().cross(camPos.clone().sub(a)).normalize().multiplyScalar(w / 2);
      const a1 = a.clone().add(side), a2 = a.clone().sub(side), b1 = b.clone().add(side), b2 = b.clone().sub(side); verts.push(...a1.toArray(), ...a2.toArray(), ...b1.toArray(), ...a2.toArray(), ...b2.toArray(), ...b1.toArray()); } });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  const m = new THREE.Mesh(geo, W.boltM); m.frustumCulled = false; m.renderOrder = -5; return m;
}
const FLASH = [[0, 1], [.05, .25], [.11, .95], [.18, .1], [.3, .7], [.42, .05], [.6, 0]];
function flashAt(t) { for (let i = 1; i < FLASH.length; i++) if (t < FLASH[i][0]) { const [t0, v0] = FLASH[i - 1], [t1, v1] = FLASH[i]; return v0 + (v1 - v0) * (t - t0) / (t1 - t0); } return 0; }

function strike(g, W) {
  const cam = g.cam.position, near = W.kind !== 'indoor' && W.kind !== 'snow' && Math.random() < .3 && g.fighters.length;
  if (near) { // pick a truck and aim near it: a ring crackles on the ground first, then the bolt lands there
    const live = g.fighters.filter(f => f.truck && !f.truck.dead), f = live[Math.floor(Math.random() * live.length)]; if (!f) return;
    const p = f.truck.center(), a = Math.random() * 6.283, r = Math.random() < .2 ? rnd(1, 4) : rnd(7, 16); p.x += Math.cos(a) * r; p.z += Math.sin(a) * r;
    const B = g.bounds; p.x = Math.max(-B.x, Math.min(B.x, p.x)); p.z = Math.max(-B.z, Math.min(B.z, p.z)); p.y = g.heightAt(p.x, p.z);
    W.strike = { p, t: 1.1 }; W.ring.position.set(p.x, p.y + .08, p.z); W.ring.visible = true;
    if (f.isPlayer) g.say('The air smells like pennies. MOVE.', 1.4, '#9ab8ff');
    return;
  }
  // a distant bolt somewhere around the lot
  const a = Math.random() * 6.283, d = rnd(150, 260), to = V(cam.x + Math.cos(a) * d, 0, cam.z + Math.sin(a) * d), from = to.clone().add(V(rnd(-40, 40), rnd(130, 170), rnd(-40, 40)));
  if (W.kind !== 'indoor') bolt(g, W, from, to, 3.2);
  W.flashT = 0; W.flashK = W.kind === 'indoor' ? .35 : rnd(.6, 1); setTimeout(() => weatherAudio.thunder(rnd(.2, .5)), d / 340 * 1000);
}
function bolt(g, W, from, to, width) {
  const m = boltMesh(W, from, to, g.cam.position, width); g.S.add(m);
  W.bolts = W.bolts || []; W.bolts.push({ m, t: .45 });
}
function land(g, W) {
  const p = W.strike.p; W.strike = null; W.ring.visible = false;
  bolt(g, W, p.clone().add(V(rnd(-20, 20), 150, rnd(-20, 20))), p.clone(), 1.6);
  W.flashT = 0; W.flashK = 1.3; weatherAudio.thunder(1);
  g.blastAt(p.clone().add(V(0, .4, 0)), .55);
  g.fx.light(p.clone().add(V(0, 3, 0)), 0xb8ccff, 8, .4, 40);
  for (let i = 0; i < 24; i++) g.fx.emit('spark', p.clone().add(V(0, .3, 0)), { vel: V(rnd(-9, 9), rnd(3, 12), rnd(-9, 9)), size: .25, grow: .2, life: .6 });
  // whatever's flammable close by catches
  for (const b of g.breakables) if (!b.broken && b.burn && !b.burning && b.center().distanceTo(p) < 6) { b.ignite(); break; }
  for (const f of g.fighters) if (f.human && f.truck && !f.truck.dead && f.truck.center().distanceTo(p) < 8) { g.rumble?.(1, 500, f.human - 1); g.say('ZAP! The sky picked you.', 2.2, '#9ab8ff'); }
}

function tickStorm(g, W, dt) {
  W.t += dt;
  // wind: a steady breeze with gusts that build, hold and let go
  if ((W.gustT -= dt) <= 0) { W.gustOn = W.gustOn ? 0 : 1; W.gustT = W.gustOn ? rnd(1.5, 3.5) : rnd(5, 12); if (W.gustOn) W.ang += rnd(-.5, .5); }
  W.gust += ((W.gustOn ? 1 : .15 + .1 * Math.sin(W.t * .7)) - W.gust) * Math.min(1, dt * (W.gustOn ? 1.2 : .6));
  W.windSpd = (W.kind === 'dust' ? 9 : W.kind === 'snow' ? 6 : 4) * (.4 + W.gust);
  weatherAudio.gust?.(W.gust);
  if (W.kind !== 'indoor') { const k = W.windSpd * .6; g.fx.wind.x = Math.cos(W.ang) * k; g.fx.wind.z = Math.sin(W.ang) * k; } // smoke and fire lean with the storm
  if (W.kind !== 'indoor' && !g.hold) {
    const push = (W.kind === 'dust' ? 2.4 : 1.6) * Math.max(0, W.gust - .35), fx = Math.cos(W.ang) * push, fz = Math.sin(W.ang) * push;
    if (push > 0) for (const t of g.trucks) if (!t.dead) { const b = t.body; b.applyForce(new CANNON.Vec3(fx * b.mass, 0, fz * b.mass)); }
    if (W.gustOn && W.gust > .8 && !W.saidGust) { W.saidGust = true; g.say(W.kind === 'dust' ? 'Sand in everything. Hold the wheel.' : 'Big gust. Hold on to your napkins.', 2); }
  }
  for (const f of W.fields) f.tick(dt);
  // lightning
  if (!g.hold || W.t > 2) if ((W.next -= dt) <= 0) { W.next = rnd(5, 13); strike(g, W); }
  if (W.strike) { W.strike.t -= dt; W.ringM.opacity = (.35 + .35 * Math.sin(W.t * 40)) * (1.2 - W.strike.t); W.ring.scale.setScalar(1 + (1.1 - W.strike.t) * .4);
    if (Math.random() < .5) g.fx.emit('spark', W.ring.position.clone().add(V(rnd(-2, 2), .2, rnd(-2, 2))), { vel: V(0, rnd(2, 5), 0), size: .15, grow: .1, life: .25 });
    if (W.strike.t <= 0) land(g, W); }
  for (let i = (W.bolts?.length || 0) - 1; i >= 0; i--) { const b = W.bolts[i]; b.t -= dt; b.m.visible = flashAt(.45 - b.t) > .2 || b.t > .38; if (b.t <= 0) { g.S.remove(b.m); b.m.geometry.dispose(); W.bolts.splice(i, 1); } }
  W.flashT += dt; const f = flashAt(W.flashT) * (W.flashK || 1);
  for (const [h, i0] of W.hemi) h.intensity = i0 * (1 + f * 2.2);
  if (W.skyMats) for (const m of W.skyMats) m.color?.setScalar(1 + f * 1.6);
  if (W.kind !== 'indoor') { g.S.background.copy(W.bg).lerp(new THREE.Color('#c8d2ff'), Math.min(.8, f * .55)); if (W.fog0) g.S.fog.color.copy(W.fog0).lerp(new THREE.Color('#9aa8d0'), Math.min(.6, f * .4)); }
  if (W.wetSky0) wetSky.value.copy(W.wetSky0).lerp(new THREE.Color('#c8d0e8'), Math.min(.5, f * .5));
  // rain on the lens, now and then, while the camera's out in it
  if (W.kind === 'rain' && g.wetScreen && !g.underwater?.()) { if ((W.lens -= dt) <= 0) { W.lens = rnd(.35, .9) / (1 + Math.max(0, g.truck?.speed?.() || 0) / 15); /* driving into it: more drops hit the glass */ for (const cam of g.cams || [g.cam]) g.wetScreen(cam.position.clone(), rnd(.14, .3)); } }
}
