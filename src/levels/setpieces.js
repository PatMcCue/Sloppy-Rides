// One signature event per level, each on its own timer:
//  school  - the football field's sprinklers kick on and turn the turf into a slip-n-slide
//  rally   - a crop duster buzzes the stage and drops sacks of fertilizer (which, famously, explode)
//  mall    - Black Friday doorbuster: the doors fly open and a stampede of runaway carts pours out
//  drivein - the midnight fireworks show, with misfires landing on the lot
//  pier    - the harbor fireboat parks off the pier and hoses trucks toward the edge
// They all follow the same pattern: a state machine in g.tickers, telegraphing first (message, sound,
// red target rings on the ground), and g.danger extended while they're live so rivals steer clear.
import * as THREE from 'three';
import { toon, paint, addOutline } from '../kit.js';
import { sfx } from '../fx.js';
import { Engine, audioReady } from '../audio.js';
import { V, rnd, pick, words, grime } from './lkit.js';

const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const tick = (g, fn) => { (g.tickers || (g.tickers = [])).push(fn); };
const keep = (g, o) => { g.noBake = (g.noBake || []).concat([o]); };
const addDanger = (g, fn) => { const prev = g.danger; g.danger = (x, z) => (prev && prev(x, z)) || fn(x, z); };
const alive = g => g.trucks.filter(t => !t.dead);
// pick who the event goes after: usually the player (it's their show), otherwise whoever's around
const victim = (g, pPlayer = .55) => { const a = alive(g); if (!a.length) return null; return g.truck && !g.truck.dead && Math.random() < pPlayer ? g.truck : pick(a); };

// ---------- red target rings: "something is about to land here" ----------
const RING_GEO = new THREE.RingGeometry(.86, 1, 40).rotateX(-Math.PI / 2), DISC_GEO = new THREE.CircleGeometry(.86, 40).rotateX(-Math.PI / 2);
function rings(g, n) {
  const pool = []; (g.radarRings || (g.radarRings = [])).push(pool); // the HUD radar shows these too
  for (let i = 0; i < n; i++) {
    const grp = new THREE.Group(), ringM = new THREE.MeshBasicMaterial({ color: '#ff2a14', transparent: true, opacity: .9, depthWrite: false, fog: false }),
      discM = new THREE.MeshBasicMaterial({ color: '#ff3a1a', transparent: true, opacity: .18, depthWrite: false, fog: false });
    const ring = new THREE.Mesh(RING_GEO, ringM), disc = new THREE.Mesh(DISC_GEO, discM), pip = new THREE.Mesh(RING_GEO, ringM);
    pip.scale.setScalar(.25); grp.add(ring, disc, pip); grp.renderOrder = 3; grp.visible = false; g.add(grp); keep(g, grp);
    pool.push({ grp, ring, disc, ringM, discM, on: false, t: 0, r: 4, p: V(0, 0, 0) });
  }
  return {
    pool,
    show(p, r) { const k = pool.find(q => !q.on) || pool[0]; k.on = true; k.t = 0; k.r = r; k.p.copy(p); k.grp.position.set(p.x, g.heightAt(p.x, p.z) + .12, p.z); k.grp.scale.setScalar(r); k.grp.visible = true; return k; },
    hide(k) { k.on = false; k.grp.visible = false; },
    update(dt) { for (const k of pool) if (k.on) { k.t += dt; const pulse = .5 + .5 * Math.sin(k.t * 14); k.ringM.opacity = .55 + .45 * pulse; k.discM.opacity = .12 + .14 * pulse; k.disc.scale.setScalar(.3 + .7 * ((k.t * 1.4) % 1)); } },
    near(x, z, pad = 1.5) { return pool.some(k => k.on && (k.p.x - x) ** 2 + (k.p.z - z) ** 2 < (k.r + pad) ** 2); },
  };
}

// ============================================================================================
// SCHOOL: the football field sprinklers. Eight pop-up heads, a slick of standing water, no grip.
// ============================================================================================
export function sprinklers(g, F) { // F = { x0, x1, z0, z1 } the field
  const cx = (F.x0 + F.x1) / 2, cz = (F.z0 + F.z1) / 2, w = F.x1 - F.x0, d = F.z1 - F.z0;
  const heads = [];
  const bodyM = toon('#1c1e20'), capM = toon('#c89a3a'), nozM = toon('#8a6a2a');
  for (const fx of [.12, .37, .63, .88]) for (const fz of [.25, .75]) {
    const grp = new THREE.Group(), x = F.x0 + w * fx, z = F.z0 + d * fz;
    const can = PO(new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .7, 10), bodyM), 0, .35, 0);
    const cap = PO(new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .08, 10), capM), 0, .72, 0);
    const arm = new THREE.Group(); arm.position.y = .76; const noz = PO(new THREE.Mesh(new THREE.CylinderGeometry(.04, .05, .5, 6).rotateZ(Math.PI / 2 - .5), nozM), .2, .1, 0); arm.add(noz);
    const pad = PO(new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .02, 12), toon('#2a4a1e')), 0, .02, 0);
    grp.add(can, cap, arm); grp.position.set(x, -.75, z); g.add(grp); g.add(PO(pad, x, 0, z)); keep(g, grp); keep(g, pad);
    heads.push({ grp, arm, x, z, a: rnd(0, 6.28), dir: Math.random() < .5 ? 1 : -1, tickT: 0, sweep: [rnd(0, 6.28), 0] });
  }
  heads.forEach(h => { h.sweep[1] = h.sweep[0] + rnd(2.4, 4.2); h.a = h.sweep[0]; });
  // the standing water: a glossy sheet over the turf, invisible when dry
  const wetM = new THREE.MeshPhongMaterial({ color: '#1a3a2a', specular: '#cfe6ff', shininess: 160, transparent: true, opacity: 0, depthWrite: false });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, d), wetM); sheet.rotation.x = -Math.PI / 2; sheet.position.set(cx, .035, cz); sheet.visible = false; g.add(sheet); keep(g, sheet);
  const S = g.sprinklers = { state: 'off', t: 22, wet: 0, hiss: 0 };
  const onField = (x, z, pad = 0) => x > F.x0 - pad && x < F.x1 + pad && z > F.z0 - pad && z < F.z1 + pad;
  tick(g, dt => {
    S.t -= dt;
    if (S.state === 'off' && S.t <= 0) { S.state = 'warn'; S.t = 2.6; if (g.truck && onField(g.truck.center().x, g.truck.center().z, 30)) g.say('Sprinklers! The field’s about to get slick', 2.5); sfx.hiss(V(cx, 0, cz)); }
    else if (S.state === 'warn' && S.t <= 0) { S.state = 'on'; S.t = rnd(13, 17); }
    else if (S.state === 'on' && S.t <= 0) { S.state = 'off'; S.t = rnd(32, 46); }
    const up = S.state !== 'off';
    S.wet = S.state === 'on' ? Math.min(1, S.wet + dt / 2.5) : Math.max(0, S.wet - dt / 14);
    wetM.opacity = S.wet * .3; sheet.visible = S.wet > .01;
    const me = g.truck?.center();
    for (const h of heads) {
      h.grp.position.y += ((up ? 0 : -.75) - h.grp.position.y) * Math.min(1, dt * 5);
      if (S.state !== 'on') continue;
      // impact sprinkler: sweep one way in steps, snap back
      if ((h.tickT -= dt) <= 0) { h.tickT = .11; h.a += .16 * h.dir; if (h.a > h.sweep[1] || h.a < h.sweep[0]) h.dir = -h.dir; }
      h.arm.rotation.y = -h.a;
      for (let n = 0; n < 3; n++) if (Math.random() < dt * 30) {
        const s = rnd(6, 12), a = h.a + rnd(-.07, .07);
        g.fx.emit('water', V(h.x, .95, h.z), { vel: V(Math.cos(a) * s, rnd(3.6, 5.6), Math.sin(a) * s), size: rnd(.3, .55), grow: 1.1, life: 1.2 });
      }
      if (Math.random() < dt * 4) g.fx.emit('mist', V(h.x + Math.cos(h.a) * 4, .8, h.z + Math.sin(h.a) * 4), { vel: V(0, .4, 0), size: 1.4, grow: 3, life: 1.6, opacity: .22 });
    }
    if (S.state === 'on' && me && (S.hiss -= dt) <= 0) { S.hiss = .45; let best = heads[0], bd = 1e9; for (const h of heads) { const dd = (h.x - me.x) ** 2 + (h.z - me.z) ** 2; if (dd < bd) { bd = dd; best = h; } } sfx.hiss(V(best.x, 1, best.z)); }
    if (S.wet > .15) for (const t of g.trucks) {
      if (t.dead) continue; const c = t.center(); if (!onField(c.x, c.z) || c.y > 2.5) continue;
      t.slipT = Math.max(t.slipT || 0, .12 + S.wet * .1);
      const v = t.body.velocity, sp = Math.hypot(v.x, v.z);
      if (sp > 5 && Math.random() < dt * 16 * S.wet) g.fx.emit('water', V(c.x + rnd(-1, 1), .3, c.z + rnd(-1, 1)), { vel: V(-v.x * .25 + rnd(-2, 2), rnd(2, 4), -v.z * .25 + rnd(-2, 2)), size: .35, grow: .9, life: .7 });
    }
  });
}

// ============================================================================================
// RALLY: the Dust-O-Matic crop duster. A yellow biplane that comes in low over the stage and lays
// a line of fertilizer sacks. Ammonium nitrate: the farmer's friend, the food truck's enemy.
// ============================================================================================
function planeModel() {
  const grp = new THREE.Group(), body = new THREE.Group(); grp.add(body); grp.rotation.order = 'YXZ';
  const yel = toon('#f2c21a'), red = toon('#c42a1c'), dark = toon('#2a2622'), metal = toon('#9aa0a6'), cream = toon('#f4ead2');
  const side = paint(512, 96, (c, w, h) => { c.fillStyle = '#f2c21a'; c.fillRect(0, 0, w, h); c.fillStyle = '#c42a1c'; c.fillRect(0, h - 18, w, 10); words(c, 'DUST-O-MATIC', w * .55, h * .42, 46, '#2a2622'); words(c, 'MUDLICK AG SERVICE · EST 1961', w * .55, h * .78, 14, '#5a3a12'); grime(c, w, h, 140, .12); });
  const wingT = paint(512, 96, (c, w, h) => { c.fillStyle = '#f2c21a'; c.fillRect(0, 0, w, h); c.fillStyle = '#c42a1c'; for (const x of [0, w - 40]) c.fillRect(x, 0, 40, h); words(c, 'N4H-77', w / 2, h / 2, 54, '#2a2622'); grime(c, w, h, 160, .12); });
  const sideM = toon('#fff', { map: side });
  const fus = new THREE.Mesh(new THREE.CylinderGeometry(.42, .62, 6.2, 10).rotateX(Math.PI / 2), [sideM, yel, yel]); fus.position.z = -.2; body.add(fus);
  const cowl = PO(new THREE.Mesh(new THREE.CylinderGeometry(.72, .66, 1.1, 12).rotateX(Math.PI / 2), dark), 0, 0, 3.2); body.add(cowl);
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .4, 6).rotateX(Math.PI / 2), metal), Math.cos(a) * .55, Math.sin(a) * .55, 3.78)); } // radial cylinders
  const prop = new THREE.Group(); prop.position.z = 3.95; prop.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, .22, .05), dark), PO(new THREE.Mesh(new THREE.ConeGeometry(.22, .4, 8).rotateX(Math.PI / 2), red), 0, 0, .1)); body.add(prop);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), new THREE.MeshBasicMaterial({ color: '#222', transparent: true, opacity: .16, depthWrite: false })); disc.position.z = 3.98; body.add(disc);
  const wingM = [yel, yel, toon('#fff', { map: wingT }), yel, yel, yel];
  const upper = PO(new THREE.Mesh(new THREE.BoxGeometry(10.4, .12, 1.5), wingM), 0, 1.35, 1.1), lower = PO(new THREE.Mesh(new THREE.BoxGeometry(9.4, .12, 1.4), yel), 0, -.35, 1.2);
  body.add(upper, lower);
  for (const s of [-1, 1]) for (const dz of [.6, 1.6]) body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1.7, 5), dark), s * 3.6, .5, dz));
  for (const s of [-1, 1]) body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.1, 5).rotateZ(s * .5), dark), s * .55, .85, 1.6)); // cabane struts
  body.add(PO(new THREE.Mesh(new THREE.BoxGeometry(3.6, .1, 1), yel), 0, .1, -3.1), PO(new THREE.Mesh(new THREE.BoxGeometry(.1, 1.5, 1.2), red), 0, .8, -3.2));
  body.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.8, .5, 1), cream), 0, .55, -.2)); // the open cockpit coaming
  const pilot = PO(new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), toon('#6a4a2a')), 0, .85, -.4); body.add(pilot);
  body.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.5, .08, .2), toon('#3a5a6a')), 0, .92, -.18)); // goggles
  body.add(PO(new THREE.Mesh(new THREE.BoxGeometry(1, .9, 1.3), toon('#d8d0c0')), 0, .5, 1.3)); // the hopper
  for (const s of [-1, 1]) { body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 1.2, 5).rotateZ(s * .35), dark), s * .9, -.9, 1.8)); body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.32, .32, .16, 12).rotateZ(Math.PI / 2), dark), s * 1.1, -1.45, 1.8)); }
  body.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 8.6, 5).rotateZ(Math.PI / 2), metal), 0, -.5, .45)); // spray boom
  const ms = []; body.traverse(m => m.isMesh && m !== disc && ms.push(m)); for (const m of ms) { m.castShadow = true; if (m !== pilot) addOutline(m, .03); }
  return { grp, body, prop };
}
function sackModel() {
  const t = paint(128, 128, (c, w, h) => { c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); words(c, 'FEED', w / 2, 30, 26, '#2a6a2a'); words(c, '& SEED', w / 2, 56, 18, '#2a6a2a'); words(c, '34-0-0', w / 2, 90, 24, '#c42a1c'); grime(c, w, h, 60, .15); });
  const m = new THREE.Mesh(new THREE.BoxGeometry(.7, .35, 1.1), toon('#fff', { map: t })); m.castShadow = true; return m;
}
export function cropDuster(g) {
  const { grp, body, prop } = planeModel(); grp.visible = false; g.add(grp); keep(g, grp);
  const R = rings(g, 6), sacks = [];
  for (let i = 0; i < 6; i++) { const m = sackModel(); m.visible = false; g.add(m); keep(g, m); sacks.push({ m, on: false }); }
  const C = g.duster = { state: 'off', t: 26, s: 0, dir: V(1, 0, 0), tgt: V(0, 0, 0), y0: 0, drops: [], speed: 42, eng: null, dustT: 0 };
  addDanger(g, (x, z) => R.near(x, z, 2));
  const at = s => C.tgt.clone().addScaledVector(C.dir, s);
  const height = s => C.y0 + 11 + 22 * smooth(30, 150, Math.abs(s));
  tick(g, dt => {
    R.update(dt);
    // sacks falling
    for (const k of sacks) if (k.on) {
      k.t += dt; const u = Math.min(1, k.t / k.T), p = k.from.clone().lerp(k.to, u); p.y = k.from.y + (k.to.y - k.from.y) * u * u;
      k.m.position.copy(p); k.m.rotation.x += dt * k.spin; k.m.rotation.z += dt * k.spin * .6;
      if (u >= 1) {
        k.on = false; k.m.visible = false; R.hide(k.ring);
        g.blastAt(k.to.clone().setY(k.to.y + .4), .85, null, null);
        for (let i = 0; i < 10; i++) g.fx.emit('dust', k.to.clone().add(V(rnd(-1, 1), .5, rnd(-1, 1))), { vel: V(rnd(-5, 5), rnd(2, 6), rnd(-5, 5)), size: 1.6, grow: 5, life: 2.4, tint: '#cdbf98', opacity: .7 });
      }
    }
    if (C.state === 'off') { if ((C.t -= dt) <= 0) {
      const v = victim(g); if (!v) { C.t = 5; return; }
      const c = v.center(), a = rnd(0, Math.PI * 2); C.dir.set(Math.cos(a), 0, Math.sin(a));
      const lead = v.body.velocity; C.tgt.set(c.x + lead.x * 1.2, 0, c.z + lead.z * 1.2); C.y0 = g.heightAt(C.tgt.x, C.tgt.z);
      C.s = -190; C.state = 'run'; grp.visible = true; C.drops = [];
      for (let k = -2; k <= 2; k++) { const p = at(k * 7.5); p.y = g.heightAt(p.x, p.z); C.drops.push({ s: k * 7.5, p, ring: R.show(p, 4.2), done: false }); }
      g.say(v === g.truck ? 'Crop duster coming in low. On YOU.' : 'Crop duster coming in low', 2.6);
      if (!C.eng && audioReady()) { C.eng = new Engine('radial', { spatial: true, level: 1.3 }); (g.extraEngines || (g.extraEngines = [])).push(C.eng); }
    } return; }
    // the run
    C.s += C.speed * dt;
    const p = at(C.s); p.y = height(C.s); const dy = (height(C.s + 1) - height(C.s - 1)) / 2;
    grp.position.copy(p); grp.rotation.y = Math.atan2(C.dir.x, C.dir.z); body.rotation.x = -Math.atan(dy) * .9; body.rotation.z = Math.sin(C.s * .02) * .12 + (C.s > 40 ? -smooth(40, 120, C.s) * .5 : 0);
    prop.rotation.z += dt * 60;
    C.eng?.update(dt, C.speed, 1, p, true);
    // dusting run: a fan of crop dust off the boom while low
    if (Math.abs(C.s) < 70 && Math.random() < dt * 30) g.fx.emit('dust', p.clone().add(V(rnd(-4, 4), -.8, 0)).addScaledVector(C.dir, -1.5), { vel: V(rnd(-1.5, 1.5), -rnd(1, 3), rnd(-1.5, 1.5)).addScaledVector(C.dir, 6), size: 1.2, grow: 5, life: 2.6, tint: '#cfe0a0', opacity: .35 });
    for (const d of C.drops) if (!d.done && C.s > d.s - 13) {
      d.done = true; const k = sacks.find(q => !q.on); if (!k) continue;
      Object.assign(k, { on: true, t: 0, T: 1.25, from: p.clone().add(V(0, -1, 0)), to: d.p.clone(), spin: rnd(3, 7), ring: d.ring }); k.m.visible = true; sfx.whoosh(p);
    }
    if (C.s > 200) { C.state = 'off'; C.t = rnd(34, 52); grp.visible = false; C.eng?.update(dt, 0, 0, p, false); }
  });
}

// ============================================================================================
// MALL: Black Friday doorbuster. The PA chimes, the doors fly open, and a herd of carts comes out
// at a dead run, like the shoppers were pushing them and then let go.
// ============================================================================================
export function cartStampede(g, makeCart, { x = 0, z = -60, n = 16 } = {}) {
  const pool = [];
  for (let i = 0; i < n; i++) { // parked out of sight until the doors open
    const br = makeCart(g, -230 + i * 2.2, -230, 0); br.body.sleep();
    br.obj.traverse(m => { if (m.isMesh && m.geometry.boundingSphere && m.geometry.boundingSphere.radius < .2) m.castShadow = false; });
    pool.push({ br, b: br.body, cool: new Map(), live: 0 });
  }
  // a doorbuster banner over the doors, lit when it's on
  const banT = paint(512, 96, (c, w, h) => { c.fillStyle = '#d41a1a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd21a'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); words(c, 'DOORBUSTER · 5AM', w / 2, h / 2, 44, '#ffd21a', '#5a0a0a'); });
  const banM = toon('#fff', { map: banT, emissive: '#ff3a2a', emissiveIntensity: 0 });
  const ban = PO(new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), banM), x, 7.6, z + .6); g.add(ban); keep(g, ban);
  const M = g.stampede = { state: 'off', t: 30, spawned: 0, spawnT: 0, flash: 0 };
  addDanger(g, (px, pz) => M.state === 'run' && Math.abs(px - x) < 16 && pz > z && pz < z + 55);
  tick(g, dt => {
    M.t -= dt; M.flash += dt;
    banM.emissiveIntensity = M.state === 'off' ? .15 : .7 + .6 * Math.sin(M.flash * 12);
    if (M.state === 'off' && M.t <= 0) { M.state = 'warn'; M.t = 3; g.say('DOORBUSTER! Mall doors opening in 3…', 2.8); sfx.paChime(V(x, 4, z + 2)); }
    else if (M.state === 'warn' && M.t <= 0) { M.state = 'run'; M.t = 9; M.spawned = 0; M.spawnT = 0; sfx.crunch(1.2, V(x, 2, z + 1)); g.fx.shake = Math.max(g.fx.shake, .15); }
    else if (M.state === 'run' && M.t <= 0) { M.state = 'off'; M.t = rnd(45, 65); }
    if (M.state === 'run' && M.spawned < pool.length && (M.spawnT -= dt) <= 0) {
      M.spawnT = .16; const c = pool[M.spawned++], b = c.b;
      const side = M.spawned % 2 ? 1 : -1; // fan out either side of whatever's in front of the doors (at Crinkle Cut, the fountain)
      b.wakeUp(); b.position.set(x + side * rnd(2.5, 9), .7, z + 2.5); b.quaternion.setFromEuler(0, rnd(-.4, .4), 0);
      b.velocity.set(side * rnd(4, 9), rnd(.5, 2), rnd(13, 18)); b.angularVelocity.set(0, rnd(-2, 2), 0); c.live = 6; c.cool.clear();
      sfx.clank(b.position); for (let i = 0; i < 3; i++) g.fx.emit('spark', V(x + rnd(-4, 4), rnd(3, 6), z + 1.5), { vel: V(rnd(-4, 4), rnd(2, 6), rnd(2, 6)), size: .3, life: 1, tint: pick(['#ffd21a', '#ff3a2a', '#ffffff']) });
    }
    // carts at full tilt hurt: a hundred pounds of steel at 40 mph
    for (const c of pool) {
      if (c.live <= 0) continue; c.live -= dt; const b = c.b, v = b.velocity, sp = Math.hypot(v.x, v.z); if (sp < 6) continue;
      for (const t of g.trucks) {
        if (t.dead || (c.cool.get(t) || 0) > g.time) continue; const tc = t.center();
        if ((tc.x - b.position.x) ** 2 + (tc.z - b.position.z) ** 2 > 6.2 || Math.abs(tc.y - b.position.y) > 2.2) continue;
        c.cool.set(t, g.time + 1); const dir = V(v.x, 0, v.z).normalize(), at = V(b.position.x, b.position.y + .4, b.position.z);
        t.hit(at, dir, 14, .55, 'ram', null); t.push(at, dir, 220); sfx.crunch(.7, at); g.fx.sparks(at, 8);
        v.x *= -.4; v.z *= -.4; v.y = 4; b.angularVelocity.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6));
      }
    }
  });
}

// ============================================================================================
// DRIVE-IN: the midnight fireworks. Shells go up from behind the screens and bloom over the lot;
// some don't make it up, and you'll see a red ring where one's coming down.
// ============================================================================================
const SHELL_COLS = [['#ff3a2a', '#ffd21a'], ['#3ac8ff', '#ffffff'], ['#a8ff3a', '#ffe08a'], ['#ff5ad8', '#ffffff'], ['#ffd21a', '#ff8a1a'], ['#ffffff', '#8ad8ff']];
export function fireworks(g, { x = 0, z = -82, spread = 40 } = {}) {
  const R = rings(g, 5), shells = [];
  const emberM = new THREE.MeshBasicMaterial({ color: '#ffe8b0', fog: false });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(.28, 8, 6), emberM); m.visible = false; g.add(m); keep(g, m); shells.push({ m, on: false }); }
  const F = g.fireworks = { state: 'off', t: 18, left: 0, gap: 0, duds: 0, warned: false };
  addDanger(g, (px, pz) => R.near(px, pz, 2));
  const burst = (p, cols, big = 1) => {
    const n = Math.round(70 * big);
    for (let i = 0; i < n; i++) {
      const d = V(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), s = rnd(13, 17) * big;
      const q = g.fx.emit('spark', p, { vel: d.multiplyScalar(s), size: 1.9, grow: .5, life: rnd(1.6, 2.3), tint: cols[i % 2] });
      if (q) { q.grav = 2.6; q.drag = 1.5; q.bounce = false; }
    }
    g.fx.emit('flash', p, { size: 10 * big, grow: 18 * big, life: .3, tint: cols[0] });
    g.fx.light(p, new THREE.Color(cols[0]).getHex(), 900 * big, .7, 140);
    sfx.firework(p);
  };
  tick(g, dt => {
    R.update(dt);
    for (const s of shells) if (s.on) {
      s.t += dt; const u = Math.min(1, s.t / s.T), p = s.from.clone().lerp(s.to, u);
      p.y = s.from.y + (s.to.y - s.from.y) * u + 4 * s.apex * u * (1 - u);
      s.m.position.copy(p);
      if (Math.random() < dt * 40) { const q = g.fx.emit('spark', p, { vel: V(rnd(-1, 1), rnd(-2, 0), rnd(-1, 1)), size: .35, life: .6, tint: s.dud ? '#ff6a1a' : '#ffe0a0' }); if (q) q.bounce = false; }
      if (s.dud && !s.whistled && u > .45) { s.whistled = true; sfx.whistle(p); }
      if (u >= 1) {
        s.on = false; s.m.visible = false;
        if (!s.dud) burst(p, s.cols, s.big);
        else { R.hide(s.ring); g.blastAt(p.clone().setY(s.to.y + .4), .9, null, null); burst(p.clone().setY(s.to.y + 1.2), s.cols, .45); }
      }
    }
    if (F.state === 'off') { if ((F.t -= dt) <= 0) { F.state = 'show'; F.left = Math.round(rnd(9, 12)); F.gap = 0; F.duds = 0; F.warned = false; g.say('Midnight fireworks! Watch the sky… and the ground', 2.8); } return; }
    if ((F.gap -= dt) > 0) return;
    F.gap = rnd(.6, 1.4);
    const s = shells.find(q => !q.on); if (!s) return;
    const from = V(x + rnd(-spread, spread), 0, z + rnd(-4, 4));
    const wantDud = F.duds < 3 && (F.left <= 3 - F.duds || Math.random() < .3), v = wantDud ? victim(g, .5) : null;
    if (v) {
      const c = v.center(), lead = v.body.velocity, to = V(c.x + lead.x * 1.6 + rnd(-4, 4), 0, c.z + lead.z * 1.6 + rnd(-4, 4)); to.y = g.heightAt(to.x, to.z);
      Object.assign(s, { on: true, t: 0, T: 3.2, from, to, apex: 26, dud: true, cols: pick(SHELL_COLS), whistled: false, ring: R.show(to, 4.8) });
      F.duds++; if (!F.warned) { F.warned = true; g.say('Misfire! Heads up!', 2); }
    } else {
      const to = V(from.x * .6 + rnd(-20, 20), rnd(22, 34), z + rnd(25, 60)); // over the lot, low enough to fill the windshield
      Object.assign(s, { on: true, t: 0, T: rnd(1.7, 2.3), from, to, apex: 3, dud: false, cols: pick(SHELL_COLS), big: rnd(.8, 1.3) });
    }
    s.m.visible = true; s.m.position.copy(from); sfx.mortar(from);
    if (--F.left <= 0) { F.state = 'off'; F.t = rnd(38, 55); }
  });
}

// ============================================================================================
// PIER: Port Fryday's fireboat. Cruises the harbor doing its little fountain salute, then parks off
// the side of the pier and sweeps a water cannon down the deck, which is exactly as bad as it sounds.
// ============================================================================================
function boatModel() {
  const grp = new THREE.Group(), red = toon('#c8261e'), white = toon('#f2efe6'), black = toon('#1c1c1e'), brass = toon('#c8a040');
  const hullT = paint(1024, 96, (c, w, h) => { c.fillStyle = '#c8261e'; c.fillRect(0, 0, w, h); c.fillStyle = '#f2efe6'; c.fillRect(0, 0, w, 10); c.fillStyle = '#1c1c1e'; c.fillRect(0, h - 16, w, 16); words(c, 'PORT FRYDAY FIRE DEPT  ·  FIREBOAT No. 2  “THE DOUSER”', w / 2, h * .48, 34, '#f2efe6', '#5a0a0a'); grime(c, w, h, 200, .12); });
  const hullM = toon('#fff', { map: hullT });
  const hull = PO(new THREE.Mesh(new THREE.BoxGeometry(15, 2.2, 5.2), [red, red, red, black, hullM, hullM]), 0, 1.1, 0); grp.add(hull);
  // hull is built along x; the side textures sit on the ±z faces
  const bow = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 2.2, 3, 1, false, 0, Math.PI).rotateY(-Math.PI / 2), red); bow.scale.set(1.2, 1, 1); bow.position.set(7.5, 1.1, 0); grp.add(bow);
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(6, 2.4, 3.8), white), -1, 3.4, 0));
  const glass = toon('#2a3a48', { emissive: '#ffd890', emissiveIntensity: .35 });
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.9, .6, .05), glass), -3.2 + i * 1.5, 3.7, s * 1.93));
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 3.2), white), -.6, 5.5, 0), PO(new THREE.Mesh(new THREE.BoxGeometry(.05, .8, 2.6), glass), .92, 5.6, 0));
  grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 4, 6), black), -1.4, 8, 0));
  const lightR = toon('#ff2a1a', { emissive: '#ff2a1a', emissiveIntensity: 0 }), lightB = toon('#2a5aff', { emissive: '#2a5aff', emissiveIntensity: 0 });
  grp.add(PO(new THREE.Mesh(new THREE.BoxGeometry(.4, .3, .3), lightR), -1.4, 9.9, -.25), PO(new THREE.Mesh(new THREE.BoxGeometry(.4, .3, .3), lightB), -1.4, 9.9, .25));
  // the monitors: a big one up top that does the work, two little ones that do the salute
  const turret = new THREE.Group(); turret.position.set(-.6, 6.6, 0); grp.add(turret);
  turret.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.3, .4, .5, 10), brass), 0, 0, 0));
  const barrel = new THREE.Group(); barrel.position.y = .3; turret.add(barrel);
  barrel.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.14, .22, 1.8, 10).rotateX(Math.PI / 2), brass), 0, 0, .9));
  const small = [];
  for (const sx of [4.6, -6.2]) { const m = PO(new THREE.Mesh(new THREE.CylinderGeometry(.1, .16, .9, 8), brass), sx, 2.7, 0); m.rotation.z = sx > 0 ? -.5 : .5; grp.add(m); small.push(m); }
  grp.add(PO(new THREE.Mesh(new THREE.TorusGeometry(.5, .12, 6, 14), toon('#ff8a1a')), 1.6, 3.2, 1.95)); // life ring
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) grp.add(PO(new THREE.Mesh(new THREE.CylinderGeometry(.25, .25, .5, 8).rotateX(Math.PI / 2), black), -6 + i * 2.4, 1.2, s * 2.72)); // tire fenders
  const ms = []; grp.traverse(m => m.isMesh && ms.push(m)); for (const m of ms) { m.castShadow = true; m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere.radius > .6) addOutline(m, .04); }
  return { grp, turret, barrel, small, lightR, lightB };
}
export function fireboat(g, { shore = 30, waterY = -1.6, onDeck }) {
  const B = boatModel(); g.add(B.grp); keep(g, B.grp);
  const F = g.fireboat = { state: 'cruise', t: 24, pos: V(60, waterY, 120), head: Math.PI, wp: 0, side: 1, sweep: 0, sweepDir: 1, tgt: V(0, 0, 50), sndT: 0, salT: 0, blink: 0 };
  const WPS = [V(70, 0, 125), V(-70, 0, 125), V(-60, 0, 100), V(60, 0, 100)];
  const station = () => V(F.side * 37, 0, 54);
  addDanger(g, (x, z) => F.state === 'spray' && (x - F.tgt.x) ** 2 + (z - F.tgt.z) ** 2 < 49);
  const steer = (goal, dt, speed) => {
    const dx = goal.x - F.pos.x, dz = goal.z - F.pos.z, dist = Math.hypot(dx, dz); if (dist < 3) return true;
    const want = Math.atan2(dz, dx); let dh = want - F.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); F.head += Math.max(-dt * .8, Math.min(dt * .8, dh));
    const sp = speed * Math.max(.2, Math.cos(dh)) * Math.min(1, .3 + dist / 14); // ease in, so it never orbits the spot
    F.pos.x += Math.cos(F.head) * sp * dt; F.pos.z += Math.sin(F.head) * sp * dt; return false;
  };
  const nozzle = () => B.barrel.localToWorld(V(0, 0, 1.8));
  tick(g, dt => {
    F.t -= dt; F.blink += dt;
    if (F.state === 'cruise') {
      if (steer(WPS[F.wp], dt, 7)) F.wp = (F.wp + 1) % WPS.length;
      if (F.t <= 0) { F.state = 'approach'; F.side = F.pos.x >= 0 ? 1 : -1; }
    } else if (F.state === 'approach') {
      if (steer(station(), dt, 9)) { F.state = 'warn'; F.t = 3; sfx.horn(F.pos); g.say('The fireboat’s lining up its water cannon. Hang on.', 2.8); F.sweepDir = Math.random() < .5 ? 1 : -1; F.sweep = F.sweepDir > 0 ? shore + 4 : 80; }
    } else if (F.state === 'warn') {
      let dh = (F.side > 0 ? Math.PI / 2 : -Math.PI / 2) - F.head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); F.head += dh * Math.min(1, dt * 2); // broadside to the pier
      if (F.t <= 0) { F.state = 'spray'; F.t = 9; }
    } else if (F.state === 'spray') {
      F.sweep += F.sweepDir * dt * 5.2;
      if (F.t <= 0 || F.sweep > 82 || F.sweep < shore + 2) { F.state = 'leave'; F.t = 0; }
    } else if (F.state === 'leave') {
      if (steer(V(F.side * 70, 0, 112), dt, 8)) { F.state = 'cruise'; F.t = rnd(36, 52); F.wp = F.side > 0 ? 0 : 1; }
    }
    // float
    const bob = Math.sin(g.time * 1.3) * .18;
    B.grp.position.set(F.pos.x, waterY - .9 + bob, F.pos.z); B.grp.rotation.set(Math.sin(g.time * .9) * .03, -F.head, Math.sin(g.time * 1.1) * .025);
    const flash = F.state === 'warn' || F.state === 'spray' || F.state === 'approach'; const on = Math.sin(F.blink * 14) > 0;
    B.lightR.emissiveIntensity = flash && on ? 3 : 0; B.lightB.emissiveIntensity = flash && !on ? 3 : 0;
    // aim the big monitor
    const spraying = F.state === 'spray';
    const deckX = F.sweep > 70 ? F.side * 10 : F.side * 3;
    F.tgt.set(deckX + Math.sin(g.time * 2.3) * 2.5, 0, spraying || F.state === 'warn' ? F.sweep : F.pos.z);
    if (spraying || F.state === 'warn') { B.grp.updateMatrixWorld(true); const tw = B.turret.getWorldPosition(V(0, 0, 0)); B.turret.lookAt(F.tgt.x, tw.y, F.tgt.z); B.barrel.rotation.x = -.3; }
    if (spraying) {
      const from = nozzle(), T = .8, d = F.tgt.clone().sub(from);
      for (let i = 0; i < 6; i++) {
        const j = V(rnd(-.6, .6), rnd(-.3, .3), rnd(-.6, .6)), vel = V((d.x + j.x) / T * 1.12, (d.y + 8 * T * T) / T * 1.08 + j.y, (d.z + j.z) / T * 1.12);
        g.fx.emit('water', from.clone().add(V(rnd(-.1, .1), rnd(-.1, .1), rnd(-.1, .1))), { vel, size: rnd(.35, .6), grow: 1.4, life: .95 });
      }
      if (Math.random() < dt * 12) g.fx.emit('mist', F.tgt.clone().add(V(rnd(-2, 2), .8, rnd(-2, 2))), { vel: V(rnd(-1, 1), 1.5, rnd(-1, 1)), size: 2, grow: 5, life: 1.4, opacity: .35 });
      if (Math.random() < dt * 20) g.fx.emit('water', F.tgt.clone().add(V(rnd(-2, 2), .3, rnd(-2, 2))), { vel: V(rnd(-4, 4) - F.side * 4, rnd(3, 6), rnd(-4, 4)), size: .4, grow: .8, life: .8 });
      if ((F.sndT -= dt) <= 0) { F.sndT = .35; sfx.hiss(F.tgt); if (Math.random() < .5) sfx.splash(F.tgt); }
      // the shove: hard sideways, toward the far rail, and no grip while it's on you
      for (const t of g.trucks) {
        if (t.dead) continue; const c = t.center(); if (c.y < -.6 || !onDeck(c.x, c.z)) continue;
        const dd = (c.x - F.tgt.x) ** 2 + (c.z - F.tgt.z) ** 2; if (dd > 30) continue;
        const k = 1 - Math.sqrt(dd) / 5.5, m = t.body.mass;
        t.body.wakeUp(); t.body.velocity.x += -F.side * 34 * k * dt; t.body.velocity.z += rnd(-1, 1) * 2 * dt;
        t.slipT = Math.max(t.slipT || 0, .5);
        if (t === g.truck && Math.random() < dt * 3) g.fx.shake = Math.max(g.fx.shake, .12);
        if (m && Math.random() < dt * 2) t.hit(c.clone().add(V(F.side * 1.2, .6, 0)), V(-F.side, 0, 0), 3, .15, 'crash', null);
      }
      for (const br of g.breakables) { if (br.broken || !br.body) continue; const c = br.center(); if ((c.x - F.tgt.x) ** 2 + (c.z - F.tgt.z) ** 2 < 25) br.push(c, V(-F.side, .3, 0), (br.mass || 20) * 6 * dt); }
    } else if (F.state === 'cruise' && (F.salT -= dt) <= 0) {
      // the fountain salute: both little monitors arcing water into the air
      F.salT = .03;
      for (const m of B.small) { const p = m.localToWorld(V(0, .5, 0)), up = m.localToWorld(V(0, 2, 0)).sub(p).normalize(); g.fx.emit('water', p, { vel: up.multiplyScalar(rnd(13, 16)).add(V(rnd(-1, 1), 0, rnd(-1, 1))), size: .35, grow: 1, life: 1.6 }); }
    }
    // wake
    if (F.state !== 'warn' && F.state !== 'spray' && Math.random() < dt * 10) { const back = V(F.pos.x - Math.cos(F.head) * 8, waterY + .1, F.pos.z - Math.sin(F.head) * 8); g.fx.emit('mist', back.add(V(rnd(-1.5, 1.5), 0, rnd(-1.5, 1.5))), { vel: V(0, .5, 0), size: 1.5, grow: 4, life: 2, opacity: .45 }); }
  });
}
