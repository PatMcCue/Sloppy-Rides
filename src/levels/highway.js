// Fry Gulch's highway: one road from beyond sight in the west to beyond sight in the east, and what drives on it.
// roadZ(x) is its centre line: dead straight past the truck stop, then winding off between the red rocks both ways.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { sfx } from '../audio.js';
import { toon, paint } from '../kit.js';
import { bigRig, trailerSkin, turnWheels, RIG_WHEEL } from '../bigrig.js';
import { parkedCar } from '../cars.js';
import { V, rnd, words, speckle, decal } from './lkit.js';
import { trainGate } from './rails.js';

export const HWY_Z = 4, HWY_W = 12, HWY_END = 660; // traffic turns round out where the haze has it
export const roadZ = x => { const a = Math.max(0, Math.abs(x) - 250); return HWY_Z + Math.sin(a / 140) * a * .18 + Math.sin(a / 61) * a * .03; };
const slope = x => (roadZ(x + 2) - roadZ(x - 2)) / 4;

export function highway(g) {
  const tex = paint(1024, 128, (c, w, h) => { c.fillStyle = '#3a3634'; c.fillRect(0, 0, w, h); speckle(c, w, h, 4000, ['#46423e', '#2e2a28', '#504a44'], 2); c.fillStyle = '#e8b020'; for (let x = 0; x < w; x += 64) { c.fillRect(x, h / 2 - 5, 40, 3); c.fillRect(x, h / 2 + 2, 40, 3); } c.fillStyle = '#ddd'; c.fillRect(0, 8, w, 3); c.fillRect(0, h - 11, w, 3);
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(20,16,14,.5)'; c.fillRect(rnd(0, w - 120), rnd(20, h - 20), rnd(30, 120), rnd(2, 5)); } }); // tar snakes
  tex.wrapS = THREE.RepeatWrapping; const near = tex.clone(); near.repeat.set(440 / 60, 1); near.needsUpdate = true; decal(g, 440, HWY_W, near, 0, HWY_Z, 0, .02); g.hwyTex = tex; // 440 = the floor; horizons.js carries on from its edge
}

// ---------- the potato hauler: does not slow down for anybody ----------
// Comes through every 40-60 s, alternating direction. You hear its air horn a few seconds out and see its lights; anything in its
// lane gets flattened. Rivals get out of the way, and so do the cars.
const RIG_SPEED = 30;
export function setupRig(g) {
  const side = paint(1024, 256, (c, w, h) => {
    c.fillStyle = '#f4efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#8a5a2a'; c.fillRect(0, h * .84, w, h * .16);
    // a cartoon potato in sunglasses, the hauler's mascot
    c.save(); c.translate(w * .16, h * .46); c.fillStyle = '#c8955a'; c.beginPath(); c.ellipse(0, 0, 70, 52, -.2, 0, 7); c.fill(); c.strokeStyle = '#5a3a1a'; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#111'; c.fillRect(-46, -20, 40, 18); c.fillRect(6, -24, 40, 18); c.fillRect(-8, -16, 16, 5); c.fillStyle = '#5a3a1a'; for (const [x, y] of [[-30, 20], [22, 26], [40, 6]]) { c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); } c.restore();
    words(c, 'TATER HAUL', w * .6, h * .36, 84, '#8a1a14', '#3a0a08'); c.font = '700 28px Rubik, Arial'; c.fillStyle = '#3a2a1a'; c.textAlign = 'center'; c.fillText('42,000 LBS OF RUSSETS · WE DO NOT BRAKE FOR FRIES', w * .6, h * .62);
    trailerSkin(c, w, h);
  });
  const grp = bigRig({ paint: '#2a5a8a', side, length: 14 }); g.add(grp);
  const bodies = [3.8, 2.6].map(hl => { const b = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 }); b.addShape(new CANNON.Box(new CANNON.Vec3(hl, 1.8, 1.3))); b.userData = { name: 'Tater Haul' }; g.W.addBody(b); return b; });
  g.noBake = (g.noBake || []).concat([grp]);
  const R = g.rig = { x: -HWY_END, dir: 1, run: false, next: 8, hit: new Set(), horned: 0, rumbleT: 0 };
  const lane = (x = R.x) => roadZ(x) + R.dir * 2.6; // keep right
  const ground = x => Math.abs(x) > 215 ? g.landAt?.(x, roadZ(x)) ?? 0 : 0;
  const place = () => {
    const f = R.x + R.dir * 9, r = R.x - R.dir * 7, yf = ground(f), yr = ground(r), zf = lane(f), zr = lane(r), k = 7 / 16;
    grp.position.set(R.x, yr + (yf - yr) * k, zr + (zf - zr) * k); grp.rotation.set(-Math.atan2(yf - yr, 16), Math.atan2(f - r, zf - zr), 0, 'YXZ');
    grp.userData.roll(R.x * R.dir / RIG_WHEEL % (Math.PI * 2)); grp.visible = R.run;
    bodies[0].position.set(R.x - R.dir * 2.5, 2.6, lane()); bodies[1].position.set(R.x + R.dir * 7.6, 2.2, lane());
    for (const b of bodies) b.velocity.set(R.run ? R.dir * RIG_SPEED : 0, 0, 0);
  };
  place(); grp.visible = true; // (the first frames draw it, so nothing is left to build when it sets off)
  const prev = g.danger; g.danger = (x, z) => (prev && prev(x, z)) || (R.run && Math.abs(z - lane()) < 4.5 && (x - R.x) * R.dir > -12 && (x - R.x) * R.dir < 90);
  (g.tickers ||= []).push(dt => {
    if (!R.run) { if ((R.next -= dt) <= 0) { R.run = true; R.x = -R.dir * HWY_END; R.hit.clear(); R.horned = 0; place(); } return; }
    R.x += R.dir * RIG_SPEED * dt; place(); if (Math.abs(R.x) < 190) near(dt);
    if (R.x * R.dir > HWY_END) { R.run = false; R.dir = -R.dir; R.next = 12 + Math.random() * 22; R.x = -R.dir * HWY_END; place(); }
  });
  function near(dt) {
    const me = g.truck?.center(), head = V(R.x + R.dir * 10, 2, lane());
    if (me) { const ahead = (me.x - R.x) * R.dir; if (ahead > 0 && ahead < 120 && R.horned < 2 && Math.abs(me.z - HWY_Z) < 40 && (R.horned === 0 || ahead < 60)) { if (!R.horned) g.say('Big rig coming down the highway', 2.5); R.horned++; sfx.trainHorn(head); } }
    if ((R.rumbleT -= dt) <= 0) { R.rumbleT = .35; if (me && me.distanceTo(head) < 90) { sfx.rumble(head); g.quake?.(head, .3, 30, 500); } }
    if (Math.random() < dt * 10) g.fx.emit('smoke', V(R.x - R.dir * 9, .4, lane() + rnd(-1.2, 1.2)), { vel: V(-R.dir * 8, rnd(1, 3), rnd(-2, 2)), size: .7, grow: 3, life: 1.4, shade: .9, tint: '#e8cc98', opacity: .5 });
    const lo = Math.min(R.x - R.dir * 10, R.x + R.dir * 10.5) - .5, hi = Math.max(R.x - R.dir * 10, R.x + R.dir * 10.5) + .5;
    for (const t of g.trucks) {
      if (t.dead || R.hit.has(t)) continue; const c = t.center();
      if (c.x > lo && c.x < hi && Math.abs(c.z - lane()) < 2.9 && c.y < 5) {
        R.hit.add(t); const side = Math.sign(c.z - lane()) || 1, dir = V(R.dir, .45, side * .7).normalize();
        t.hit(c.clone().add(V(-R.dir, 0, 0)), dir, 110, 1.3, 'ram', null); t.push(c, dir, 4200); g.stampEvent('hauler', null, t); t.damage(48, 'Flattened by a potato truck');
        g.fx.sparks(c, 30); sfx.crunch(1.8, c); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? .9 : .3); g.say(`${t.name} got Tater Hauled`);
      }
    }
  }
}

// ---------- cars passing through ----------
// The same cars as the parked ones, wheels turning. They stop and honk for whoever is in the road, pull round after a while, and
// take to the shoulder when the hauler comes up behind. Hit one and it's a wreck like any other: it stays where it ends up.
const Y0 = .62, CRUISE = 19;
export function passingCars(g, kinds = ['wagon', 'pickup', 'yacht']) {
  const cars = kinds.map((type, i) => {
    const dir = i % 2 ? -1 : 1, x = [-330, 150, -590][i % 3], br = parkedCar(g, x, roadZ(x) + dir * 2.6, dir * Math.PI / 2, ['#c8b89a', '#8a1a1a', '#5a7a8a'][i % 3], { type, rolling: true, keepColor: true }), b = br.body;
    b.allowSleep = false; b.wakeUp(); b.collisionFilterMask = ~(2 | 16); br.carType = null; br.obj.traverse(o => { if (o.isMesh && !br.deform.includes(o) && !o.isInstancedMesh) o.castShadow = false; }); // (not a parked car: nobody checks its spot)
    return { br, b, dir, v: CRUISE, off: 0, wait: 0, honk: 0, cmd: new CANNON.Vec3(), roll: 0, go: false, gone: false, w: br.obj.userData.wheels };
  });
  g.passing = cars; let lamps = null; const M = new THREE.Matrix4(), T = new THREE.Matrix4(), FLIP = new THREE.Matrix4().makeRotationY(Math.PI), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  { const geo = new THREE.CircleGeometry(.13, 12); lamps = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#fff' }), cars.length * 4); lamps.frustumCulled = false; const W = new THREE.Color(5, 4.6, 3.6), RD = new THREE.Color(3, .3, .2); for (let i = 0; i < lamps.count; i++) { lamps.setColorAt(i, i % 4 < 2 ? W : RD); lamps.setMatrixAt(i, NONE); } g.add(lamps); }
  const letGo = c => { c.gone = true; c.b.collisionFilterMask = -1; c.b.allowSleep = true; };
  (g.tickers ||= []).push(dt => {
    const rig = g.rig, dark = g.atmo && (g.atmo.tod !== 'day' || g.atmo.storm); lamps.visible = !!dark;
    cars.forEach((c, i) => {
      const { b, br, dir } = c;
      if (!c.gone && (br.broken || br.burning || br.hp < br.max - 12 || (c.go && Math.hypot(b.velocity.x - c.cmd.x, b.velocity.z - c.cmd.z) > 1.3))) letGo(c);
      if (c.gone) { if (dark) for (let k = 0; k < 4; k++) lamps.setMatrixAt(i * 4 + k, NONE); lamps.instanceMatrix.needsUpdate = true; return; }
      let x = b.position.x; const z = b.position.z;
      if (x * dir > HWY_END) { x = -dir * HWY_END; b.position.x = b.previousPosition.x = b.interpolatedPosition.x = x; b.position.z = b.previousPosition.z = b.interpolatedPosition.z = roadZ(x) + dir * 2.6; c.off = 0; }
      // who's in the way: trucks, wrecks, the car in front
      let want = CRUISE; const see = (p, len) => { const a = (p.x - x) * dir - len; if (a > -len && a < 38 && Math.abs(p.z - z) < 2.5) want = Math.min(want, Math.max(0, (a - 6) * .9)); };
      if (Math.abs(x) < 170) { for (const t of g.trucks) see(t.body.position, 3); for (const t of g.wrecks || []) if (t.body) see(t.body.position, 3); }
      for (const o of cars) if (o !== c) see(o.b.position, 4.5);
      const behind = rig?.run && rig.dir === dir ? (x - rig.x) * dir : -99, aside = behind > -14 && behind < 120; if (aside) want = Math.min(want, 11);
      if (want < 1.5) { c.wait += dt; if (c.wait > .8 && (c.honk -= dt) < 0) { c.honk = rnd(2.2, 4); sfx.honk(V(x, 1, z), 'glaze'); } } else c.wait = Math.max(0, c.wait - dt * .5);
      const out = aside || c.wait > 2.6 || (c.off > 1 && c.wait > 0) ? 5 : 0; if (out && c.wait > 2.6) want = Math.max(want, c.off > 3 ? 4 : 1.7); // creeps round
      c.off += Math.max(-3 * dt, Math.min(3.4 * dt, out - c.off)); c.v += Math.max(-20 * dt, Math.min(5 * dt, want - c.v));
      const tz = roadZ(x) + dir * (2.6 + c.off), vz = slope(x) * dir * c.v + Math.max(-3.5, Math.min(3.5, (tz - z) * 3)) * Math.min(1, c.v / 1.5), far = Math.abs(x) > 215, y = far ? g.landAt?.(x, z) ?? 0 : 0;
      b.position.y = y + Y0; const pitch = far ? -Math.atan2((g.landAt?.(x + dir * 2, z) ?? 0) - (g.landAt?.(x - dir * 2, z) ?? 0), 4) : 0;
      if (c.v > .3) c.yaw = Math.atan2(dir * Math.max(c.v, 5), vz); E.set(pitch, c.yaw ?? dir * Math.PI / 2, 0, 'YXZ'); QQ.setFromEuler(E); b.quaternion.set(QQ.x, QQ.y, QQ.z, QQ.w); b.angularVelocity.setZero(); b.velocity.set(dir * c.v, 0, vz); c.cmd.copy(b.velocity); c.go = true;
      if (c.w && Math.abs(x) < 330) turnWheels(c.w.mesh, c.w.at, (c.roll = (c.roll + c.v * dt / c.w.r) % (Math.PI * 2)));
      if (dark) { M.compose(br.obj.position, br.obj.quaternion, S1); const h = c.w.half; for (let k = 0; k < 4; k++) { T.makeTranslation(k % 2 ? .62 : -.62, .12, (k < 2 ? 1 : -1) * (h + .1)); if (k > 1) T.multiply(FLIP); lamps.setMatrixAt(i * 4 + k, T.premultiply(M)); } lamps.instanceMatrix.needsUpdate = true; }
    });
  });
}
const E = new THREE.Euler(), QQ = new THREE.Quaternion(), S1 = new THREE.Vector3(1, 1, 1);

// where the fence crosses the road: a pair of gates that swing out for whatever is passing through
export function roadGates(g, x) {
  const net = paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(190,190,195,.9)'; c.lineWidth = 2; for (let i = -h; i < w; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); } }); net.wrapS = THREE.RepeatWrapping;
  for (const s of [-1, 1]) { const X = s * x; trainGate(g, X, HWY_Z, net, () => { const R = g.rig, q = (p, dir, far) => { const a = (X - p) * dir; return a > -14 && a < far; }; return (R?.run && q(R.x, R.dir, 90)) || !!g.passing?.some(c => !c.gone && q(c.b.position.x, c.dir, 52)); }, 6.3, ['NO FOOD', 'TRUCKS']); }
}
