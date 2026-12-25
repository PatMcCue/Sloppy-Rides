// A drivable, breakable truck: physics body + raycast wheels + dents + parts that loosen and fly off.
import * as THREE from 'three';
import { Box, Cyl, memo, smoothNormals } from './shape.js';
import { lighten } from './lod.js';
import { bake } from './bake.js';
import * as CANNON from 'cannon-es';
import { dentPanel, dentTogether, toon, dentFalloff, scorchPanel, charPanel, paint, paintCached, dentWorld, syncBody } from './kit.js';
import { sfx } from './fx.js';
const _sq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _wp = new THREE.Vector3();

const V3 = (v) => new THREE.Vector3(v.x, v.y, v.z);
const C3 = (v) => new CANNON.Vec3(v.x, v.y, v.z);
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

// The bit nobody sees until the truck is on its roof: frame rails, crossmembers, axles, a driveshaft,
// a dented fuel tank, a muffler and a tailpipe, built from where the wheels and the body actually are.
const UB = { frame: new THREE.MeshLambertMaterial({ color: 0x1d1d20 }), rust: new THREE.MeshLambertMaterial({ color: 0x5a3220 }),
  steel: new THREE.MeshLambertMaterial({ color: 0x6a6a70 }), tank: new THREE.MeshLambertMaterial({ color: 0x2c2f2a }) };
function underbody(m) {
  const ws = m.wheels.map(w => w.pos); if (ws.length < 4) return;
  const zs = ws.map(p => p.z), front = Math.max(...zs), rear = Math.min(...zs), trackX = Math.max(...ws.map(p => Math.abs(p.x)));
  const bottom = Math.min(...m.physics.boxes.map(([, hy, , c]) => c.y - hy));
  const axleY = ws[0].y - .32, railY = Math.max(axleY + .12, bottom - .08), r = m.physics.wheelRadius;
  const g = new THREE.Group(); g.name = 'underbody';
  const bx = (w, h, d, mat, x, y, z) => { const o = new THREE.Mesh(new Box(w, h, d), mat); o.position.set(x, y, z); o.castShadow = false; g.add(o); return o; };
  const cyl = (rad, len, mat, x, y, z, axis) => { const o = new THREE.Mesh(new Cyl(rad, rad, len, 8), mat); o.position.set(x, y, z);
    if (axis === 'x') o.rotation.z = Math.PI / 2; else if (axis === 'z') o.rotation.x = Math.PI / 2; g.add(o); return o; };
  const len = front - rear + 1.6, mid = (front + rear) / 2, rx = Math.min(.55, trackX * .5);
  for (const sx of [-1, 1]) bx(.14, .2, len, UB.frame, sx * rx, railY, mid);
  for (let z = rear - .5; z <= front + .6; z += len / 5) bx(rx * 2 + .1, .1, .12, Math.random() < .3 ? UB.rust : UB.frame, 0, railY, z);
  for (const z of [front, rear]) { cyl(.07, trackX * 2 - .3, UB.steel, 0, axleY, z, 'x'); cyl(.16, .3, UB.frame, 0, axleY, z, 'x'); }
  // leaf springs on the rear
  for (const sx of [-1, 1]) { bx(.09, .06, 1.1, UB.steel, sx * (rx + .05), axleY + .1, rear); bx(.09, .05, .8, UB.steel, sx * (rx + .05), axleY + .05, rear); }
  cyl(.05, front - rear - .6, UB.steel, 0, (axleY + railY) / 2, mid, 'z');
  bx(.55, .5, .9, UB.frame, 0, railY + .05, front - .1);                  // the engine's oil pan and bellhousing
  const tk = bx(.42, .34, .9, UB.tank, -rx - .32, railY - .05, mid + .2);   // fuel tank, slung on straps, dented
  tk.rotation.z = .04; bx(.44, .03, .05, UB.steel, -rx - .32, railY + .1, mid); bx(.44, .03, .05, UB.steel, -rx - .32, railY + .1, mid + .4);
  cyl(.13, .7, UB.rust, rx + .15, railY - .05, mid - .3, 'z');             // muffler
  cyl(.035, Math.abs(rear - mid) + 1.1, UB.steel, rx + .15, railY - .05, (mid - .3 + rear - 1) / 2 - .2, 'z');
  g.traverse(o => o.isMesh && (o.userData.noOutline = true));
  m.root.add(g);
}

// cracked glass: a few star patterns shared by every truck (each crack used to paint and upload a texture of its own)
const STARS = [];
const star = () => STARS[STARS.length < 4 ? STARS.length : Math.random() * 4 | 0] || (STARS.push(paint(256, 128, (g, w, h) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 1.5;
  const cx = w * (.3 + Math.random() * .4), cy = h * (.3 + Math.random() * .4);
  for (let i = 0; i < 14; i++) { let x = cx, y = cy, a = Math.random() * 7; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { a += (Math.random() - .5) * .8; x += Math.cos(a) * 18; y += Math.sin(a) * 18; g.lineTo(x, y); } g.stroke(); }
  for (let r = 8; r < 40; r += 12) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); }
})), STARS.at(-1));
// what's left of trim that went through the fire: one look for all of it
let burnt = null; export const BURNT = () => (burnt ||= toon('#1b1613'));
const SHADES = {}, SHADE = c => SHADES[c] || (SHADES[c] = '#' + new THREE.Color(c).multiplyScalar(.55).getHexString()); // the same paint with soot on it
const rv = s => (Math.random() - .5) * s;

const WHP = 160; // wheel toughness
// Boost: every truck carries a little nitrous. A full tank is about three seconds of shove; it starts refilling a
// moment after you let go and takes about twelve seconds to fill from empty. Run it dry and it has to refill to a
// quarter before it lights again, so it comes in bursts, not a constant hum. Java (the espresso pickup) tops it up.
// Handling (Pat 2026-12-22, after a reviewer found the trucks too fast and twitchy to aim). `top` is a stock engine's
// cruising speed in m/s: before this nothing capped it, and a truck was past 30 after three seconds of open road.
export const DRIVE = {
  top: 22, java: 1.25, reverse: 13,       // cruise, x this on Jolt Java, flat out backwards
  bleed: 5,                               // m/s² a truck sheds while it's over its cruise (a boost running out)
  lock: .55, lockMin: .1, lockAt: 13,     // steering angle standing still, the least it narrows to, the speed that halves the difference
  turnIn: 8, turnInFast: 4.5, unwind: 11, // how quickly the wheels answer: at low speed, at speed, and back to straight
  settle: 5,                              // how firmly the nose stops swinging once you let go of the stick
  grip: 2.9, slide: .34,                  // tyre grip, and the share of it the rear keeps under the handbrake
};
export const NITRO = { drain: 33, refill: 8.5, delay: 1.1, relight: 25, minStart: 12, thrust: 13, topSpeed: 36 };

// Everything about a truck that can be made before it's needed, a step at a time. A wrecked driver comes back 4.5 seconds later, and
// building the new truck in that one frame froze the picture (some 200 ms on a budget laptop, a few dropped frames on a Mac): game.js takes one
// step every so often while the driver waits. `pass` = the surface treatment the match gives its trucks (app.js), done here so there's little left to do.
export function* truckKit(build, spots = false, pass = null) {
  let m; memo.on = true; try { m = paintCached(build, () => build({ spots })); } finally { memo.on = false; } // copies of a truck share its painted textures (kit.js)
  yield; underbody(m);
  // weld each breakable part (and the bolted-on trim) into as few meshes as possible: same look, far fewer draw calls
  const half = m.parts.length >> 1; m.parts.forEach((pt, i) => { if (i < half) bake(pt.root); });
  yield; m.parts.forEach((pt, i) => { if (i >= half) bake(pt.root); });
  yield; bake(m.root, { keep: [...m.parts.map(p => p.root), ...m.wheels.map(w => w.group), ...m.panels] });
  yield; lighten(m.root, { skipOutline: new Set(m.panels) }); // lighter shadow/outline stand-ins; dentable panels keep true hulls
  if (pass) { yield; pass(m); }
  return m;
}
const finish = kit => { let r; do r = kit.next(); while (!r.done); return r.value; };

export class Truck {
  constructor({ scene, world, fx, build, mats, onDebris, spawn = new THREE.Vector3(0, 1.6, 0), spots = true, name = 'Truck', engine = 1, grip = 1, kit = null }) { // kit: a truckKit already under way, or what it made
    Object.assign(this, { scene, world, fx, onDebris, mats, name, engine, grip });
    const m = (this.m = !kit ? finish(truckKit(build, spots)) : kit.root ? kit : finish(kit));
    this.boost = 0; this.nitro = 100; this.boosting = false; this.boostedAt = -9; this.nitroWait = 0; this.dry = false; this.frozen = 0; this.ghost = 0; this.burnT = 0; this.lastHit = null; this.upsideT = 0; this.size = 2.4; this.burn = true;
    this.rayMeshes = []; m.root.traverse(o => { if (o.isMesh && !o.userData.outline && !o.userData.noHit) { o.userData.truck = this; this.rayMeshes.push(o); } });
    scene.add(m.root);
    this.parts = m.parts; this.panels = m.panels; this.integrity = 100; this.dead = false; this.time = 0;
    this.pending = []; this.cool = new Map(); this.prevV = new THREE.Vector3(); this.log = [];

    // ---- physics body: a few boxes roughly matching the body shape ----
    const body = (this.body = new CANNON.Body({ mass: m.physics.mass, material: mats.chassis, angularDamping: .35, linearDamping: .04 }));
    for (const [hx, hy, hz, c] of m.physics.boxes) body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), C3(c));
    body.position.copy(C3(spawn)); body.userData = { truck: this, mass: m.physics.mass };
    body.collisionFilterGroup = 4;

    const v = (this.vehicle = new CANNON.RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 }));
    m.wheels.forEach(w => {
      scene.attach(w.group);
      v.addWheel({ radius: m.physics.wheelRadius, directionLocal: new CANNON.Vec3(0, -1, 0), suspensionStiffness: 38, suspensionRestLength: .38,
        frictionSlip: DRIVE.grip * grip, dampingRelaxation: 2.4, dampingCompression: 4.4, maxSuspensionForce: 1.4e5, rollInfluence: .04,
        axleLocal: new CANNON.Vec3(-1, 0, 0), chassisConnectionPointLocal: C3(w.pos), maxSuspensionTravel: .4,
        customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: true });
    });
    v.addToWorld(world);
    // the wheels feel the ground, kerbs, ramps and heavy things, but not loose junk (debris 8, light props 32): a real
    // wheel crushes or flicks a trash can, it doesn't climb it and perch the truck on top
    v.world = Object.create(world, { rayTest: { value: (from, to, res) => world.raycastClosest(from, to, { skipBackfaces: true, collisionFilterMask: ~(8 | 32) }, res) } });
    // a short wheelbase turns in much quicker for the same steering angle: rein the little trucks in part of the way
    const wz = m.wheels.map(w => w.pos.z); this.reach = Math.min(1, ((Math.max(...wz) - Math.min(...wz)) / 3.6) ** .6);
    this.wheelHp = m.wheels.map(() => WHP); this.wheelLost = m.wheels.map(() => false); this.wheelBodies = [];
    this.wheelDefaults = v.wheelInfos.map(w => ({ radius: w.radius, rest: w.suspensionRestLength, travel: w.maxSuspensionTravel, slip: w.frictionSlip }));
    // hubcaps are parts too: they pop off first
    m.wheels.forEach((w, i) => this.parts.push({ name: 'hub' + i, label: `Hubcap ${['FL', 'FR', 'RL', 'RR'][i]}`, root: w.hubcap, hp: 10, max: 10, mass: 2,
      anchor: w.pos.clone().add(new THREE.Vector3(0, -.35, 0)), noShift: true, state: 'ok', loose: 0 }));
    // soft: a part's own bendable sheet metal (doors, bumpers), dented along with the body
    this.parts.forEach(p => { p.phase = Math.random() * 6; p.rot = p.root.rotation.clone(); p.root.traverse(o => { if (o.isMesh && !o.userData.outline && o.geometry.userData.orig) (p.soft ||= []).push(o); }); if (p.soft) { p.reach = Math.max(1.4, new THREE.Box3().setFromObject(p.root).getSize(new THREE.Vector3()).length() * .55); } });

    body.addEventListener('collide', e => this.onCollide(e));
    this.sync();
  }

  // ---------- driving ----------
  drive(throttle, steer, brake, dt, boost = false) {
    if (this.dead) throttle = steer = 0;
    this.boostTick(boost, dt);
    this.throttle = throttle; this.handbrake = !!brake;
    if (this.frozen > 0) { throttle *= .15; steer *= .3; }
    if (this.cheesed > 0) { throttle *= .5; steer *= .7; const sp = this.speed(), b = this.body; if (Math.abs(sp) > 9 && this.contacts >= 2) { const k = 1 - Math.min(.9, dt * 1.6); b.velocity.x *= k; b.velocity.z *= k; } } // wading through it, never stopped
    const v = this.vehicle, sp = this.speed();
    // cruising speed: the launch keeps its full shove, the pull fades out as the truck nears its top speed, and only
    // the nitrous goes past it. Over the top (a boost just ended) it eases back down instead of coasting at boost speed.
    const D = DRIVE, top = this.topSpeed = D.top * this.engine ** .7 * (this.boost > 0 ? D.java : 1), lim = throttle < 0 ? D.reverse : top;
    const cruise = sp * throttle > 0 ? Math.max(0, 1 - (Math.abs(sp) / lim) ** 3) : 1;
    if (sp > top && !this.boosting && this.contacts >= 3) { const b = this.body, k = 1 - Math.min(sp - top, D.bleed * dt) / sp; b.velocity.x *= k; b.velocity.z *= k; }
    const force = 3800 * this.engine * cruise * (this.boost > 0 ? 1.8 : 1) * throttle * (sp * throttle < 0 ? 1.6 : 1) * (this.m.physics.mass / 950);
    const nLost = this.wheelLost.filter(Boolean).length, limp = nLost ? 1.15 : 1; // enough to keep moving, not enough to make up the drag
    if (!nLost) { for (const i of [2, 3]) v.applyEngineForce(-force, i); for (const i of [0, 1]) v.applyEngineForce(-force * .35, i); }
    else { // a wheel down: the drive goes to whichever wheels are still on the ground (the truck sits on three, often lifting a fourth)
      const on = v.wheelInfos.map((w, i) => !this.wheelLost[i] && w.suspensionForce > 0), n = on.filter(Boolean).length || 1;
      v.wheelInfos.forEach((_, i) => v.applyEngineForce(on[i] ? -force * 2.7 * limp / n : 0, i));
    }
    // steering narrows and slows with speed, so a nudge at full pelt lines up a shot instead of throwing the nose past it
    const pace = Math.min(1, Math.abs(sp) / top), drift = brake && Math.abs(sp) > 7 && !this.dead;
    const maxSteer = this.reach * (drift ? D.lock - Math.min(.3, Math.abs(sp) * .012) : D.lockMin + (D.lock - D.lockMin) / (1 + (sp / D.lockAt) ** 2)); // the handbrake gives you the full lock back to throw it round
    const want = steer * maxSteer, was = this.steer || 0, ease = Math.abs(want) < Math.abs(was) || want * was < 0;
    this.steer = was + (want - was) * Math.min(1, dt * (ease ? D.unwind : drift ? D.turnIn : D.turnIn + (D.turnInFast - D.turnIn) * pace));
    v.setSteeringValue(this.steer, 0); v.setSteeringValue(this.steer, 1);
    // handbrake at speed is a drift: the back end lets go (rear grip drops, the fronts ease off a touch), steering
    // swings the tail round, throttle powers you through it. Let go and the rear grips back up over a moment.
    // At low speed it's still just a brake.
    this.drifting = drift; this.rearGrip = drift ? D.slide + (1 - this.reach) * .8 : Math.min(1, (this.rearGrip ?? 1) + dt * 2.4);
    for (let i = 0; i < 4; i++) v.setBrake(drift ? (i >= 2 ? 1.5 : 0) : brake ? 60 : (throttle === 0 ? 4 : 0), i);
    // let go of the stick and the nose settles where it points (not mid-drift, in the air or just after a hit)
    if (!drift && !this.dead && Math.abs(steer) < .1 && Math.abs(sp) > 5 && this.contacts >= 3 && this.rearGrip > .8 && this.time - (this.lastKnockT ?? -9) > .5 && !nLost) this.body.angularVelocity.y *= 1 - Math.min(1, dt * D.settle);
    if (drift && Math.abs(steer) > .2) { const b = this.body, w = b.angularVelocity.y, spin = steer * 1.7; if (Math.abs(w) < Math.abs(spin) || w * spin < 0) b.angularVelocity.y += (spin - w) * Math.min(1, dt * 3); }
  }
  // ---------- boost ----------
  boostTick(want, dt) {
    const N = NITRO, java = this.boost > 0;
    if (this.dead || this.frozen > 0 || this.cheesed > 0 || this.righting || this.up().y < .3) want = false;
    if (this.dry && this.nitro >= N.relight) this.dry = false;
    if (want && (this.dry || (!this.boosting && this.nitro < N.minStart))) { if (!this.boosting && !this.dry) this.boostDenied = this.time; want = false; }
    if (want && !this.boosting) { sfx.whoosh(this.center()); this.boostStart = this.time; this.feel?.(.35, .55, 260, 1.2); }
    this.boosting = want;
    if (want) {
      this.boostedAt = this.time; this.nitroWait = N.delay;
      if (!java) { this.nitro = Math.max(0, this.nitro - N.drain * dt); if (this.nitro <= 0) { this.dry = true; this.boosting = false; } }
      // the shove: straight out of the tailpipe, along the nose (up a ramp, or level in the air), fading out near top speed
      const b = this.body, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), sp = f.dot(b.velocity);
      const k = Math.max(0, Math.min(1, (N.topSpeed - sp) / 10)) * (this.wheelLost.some(Boolean) ? .8 : 1);
      const F = b.mass * N.thrust * k * (this.engine || 1); b.applyForce(new CANNON.Vec3(f.x * F, f.y * F, f.z * F)); // through the centre: cannon's point is relative, and the world position here spun trucks round
    } else if ((this.nitroWait -= dt) <= 0 || java) this.nitro = Math.min(100, this.nitro + N.refill * (java ? 6 : 1) * dt);
  }
  // stuck in molten cheese (Cheddar's weapons): half the pull, no boost, long gluey strings off the wheels, for `sec` seconds
  cheese(sec) { if (this.dead || this.ghost > 0) return; this.cheesed = Math.max(this.cheesed || 0, this.shieldT > 0 ? sec * .4 : sec); this.feel?.(.35, .2, 260, 1.2); }
  cheeseDrip(dt) {
    if (Math.random() > dt * ((this.fx.budget || 5200) < 2000 ? 12 : 30)) return; const i = Math.random() * 4 | 0, w = this.m.wheels[i], v = this.body.velocity, s = Math.random() < .5;
    const at = s && w ? this.m.root.localToWorld(w.pos.clone().add(new THREE.Vector3(0, -.2, 0))) : this.m.root.localToWorld(new THREE.Vector3(Math.random() < .5 ? 1.1 : -1.1, Math.random() * 1.2, (Math.random() - .5) * 4));
    this.fx.emit('sauce', at, { vel: new THREE.Vector3(v.x * .3 + (Math.random() - .5), s ? 2 + Math.random() * 2 : 0, v.z * .3 + (Math.random() - .5)), size: .14 + Math.random() * .2, grow: .08, life: .6, tint: Math.random() < .7 ? '#ffb52e' : '#ffd36a' });
  }
  get boostHot() { return this.time - this.boostedAt < .3; } // boosting now or a blink ago: rams land harder
  speed() { const q = this.body.quaternion, f = q.vmult(new CANNON.Vec3(0, 0, 1)); return f.dot(this.body.velocity); }
  up() { return this.body.quaternion.vmult(new CANNON.Vec3(0, 1, 0)); }
  // stuck (wedged on a post, pinned against a wall, high-centred on a kerb): put the truck back where it was last
  // driving freely a couple of seconds ago, upright, with a moment of passing through things
  unstick() {
    // somewhere it drove a couple of seconds ago, that nobody else is standing on now
    const tr = this.trail || [], free = c => !this.world.bodies.some(o => o !== this.body && (o.userData?.truck || o.userData?.car) && Math.abs(o.position.y - c.p.y) < 3 && Math.hypot(o.position.x - c.p.x, o.position.z - c.p.z) < 5.2);
    let at = Math.max(0, tr.length - 4); while (at > 0 && !free(tr[at])) at--; const spot = tr[at] && free(tr[at]) ? tr[at] : null;
    if (!spot || spot.p.distanceTo(V3(this.body.position)) < 1.5) { this.flip(); const b = this.body, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); b.velocity.set(-f.x * 5, 5, -f.z * 5); return; }
    const b = this.body; b.position.set(spot.p.x, spot.p.y + .6, spot.p.z); b.quaternion.set(spot.q.x, spot.q.y, spot.q.z, spot.q.w);
    b.velocity.setZero(); b.angularVelocity.setZero(); this.trail = tr.slice(0, at);
    this.ghostFor(1.5); this.upsideT = 0;
  }
  // stuck against something while trying to drive: hop back off it a touch and swing the nose toward the open side,
  // so a bit of throttle and steering gets you going again (the 4 s tow is still there if this isn't enough)
  nudge(gear, side) {
    const b = this.body, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), g = gear || 1; b.wakeUp();
    b.velocity.x -= f.x * g * 3; b.velocity.z -= f.z * g * 3; b.velocity.y = Math.max(b.velocity.y, 1.1);
    b.angularVelocity.y = side * 2.6;
  }
  selfRight() {
    const b = this.body, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); let yaw = Math.atan2(f.x, f.z);
    if (Math.abs(f.y) > .9) { const u = b.quaternion.vmult(new CANNON.Vec3(0, 1, 0)); yaw = Math.atan2(-u.x, -u.z); } // nose-down: use the roof
    const to = new CANNON.Quaternion(); to.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    this.righting = { t: 0, dur: .6, from: b.quaternion.clone(), to };
    b.velocity.set(b.velocity.x * .3, 6.5, b.velocity.z * .3); b.angularVelocity.setZero(); this.ghostFor(1); this.upsideT = 0;
    const c = this.center(); sfx.thud?.(.6, c);
    for (let i = 0; i < 8; i++) this.fx.emit('dust', c.clone().setY(c.y - .8).add(new THREE.Vector3((Math.random() - .5) * 3, 0, (Math.random() - .5) * 4)), { vel: new THREE.Vector3((Math.random() - .5) * 4, 1, (Math.random() - .5) * 4), size: 1, grow: 3, life: 1 });
  }
  stepRighting(dt) {
    const r = this.righting, b = this.body; r.t += dt; const k = Math.min(1, r.t / r.dur), e = k * k * (3 - 2 * k);
    const q = new THREE.Quaternion(r.from.x, r.from.y, r.from.z, r.from.w).slerp(new THREE.Quaternion(r.to.x, r.to.y, r.to.z, r.to.w), e);
    b.quaternion.set(q.x, q.y, q.z, q.w); b.angularVelocity.setZero();
    if (k >= 1 || this.dead) this.righting = null;
  }
  flip() { // put it back on its wheels
    this.righting = null;
    const b = this.body, f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), yaw = Math.atan2(f.x, f.z);
    b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw); b.position.y += 1.5; b.velocity.setZero(); b.angularVelocity.setZero();
    this.ghostFor(1.2); this.upsideT = 0;
  }
  // is it standing in something it only passes through while it's a ghost?
  inProp() { const b = this.body; b.updateAABB(); return !!this.clash && this.world.bodies.some(o => o.collisionFilterGroup === 32 && (o.collisionFilterMask & 4) !== 0 && o.aabb.overlaps(b.aabb) && this.clash(o)); }
  // a few seconds where loose debris passes through you (respawns and flips), so junk can't turtle you
  ghostFor(t) { this.ghost = Math.max(this.ghost, t); this.body.collisionFilterMask = 1 | 2 | 4 | 16; }
  // ---------- the same interface props have, so weapons can treat trucks and props alike ----------
  get broken() { return this.dead; }
  center() { return V3(this.body.position); }
  push(at, dir, imp) { const m = this.body.mass; this.knock(dir, Math.min(5, imp * 2 / m), Math.min(4.6, imp / m * .9), at); }
  // weapon knockback, tuned for staying in the fight: a shove sideways, a little lift, and a roll around the truck's long
  // axis. Ordinary hits lurch you onto two wheels and the stabiliser settles you back; the biggest (a mine under you, the
  // sausage ram) tip you onto your side, and after a beat the truck hops back onto its wheels. Never a launch or a tumble.
  knock(dir, dv, tilt = 0, at = null) {
    const b = this.body; b.wakeUp();
    const recent = this.time - (this.lastKnockT ?? -9) < .35; this.lastKnockT = this.time;
    if (recent) { const pd = this.lastKnock[0], pt = this.lastKnock[1]; this.lastKnock = [Math.max(pd, dv), Math.max(pt, tilt)]; dv = Math.max(dv * .35, dv - pd); tilt = Math.max(tilt * .3, tilt - pt); } // volleys don't stack: only what's bigger than the last hit lands in full
    else this.lastKnock = [dv, tilt];
    const h = new THREE.Vector3(dir.x, 0, dir.z); if (h.lengthSq() < 1e-4) h.set(1, 0, 0); h.normalize();
    b.velocity.x += h.x * dv; b.velocity.z += h.z * dv; b.velocity.y = Math.max(b.velocity.y, Math.min(2.5, dv * .35) + Math.max(0, tilt - 3.5) * 1.4); // a big roll needs the wheels unloaded
    if (tilt > 0) {
      const fwd = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), right = b.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
      const side = h.x * right.x + h.z * right.z; // hit from the left rolls you toward the right
      b.angularVelocity.x += fwd.x * -side * tilt; b.angularVelocity.y += fwd.y * -side * tilt; b.angularVelocity.z += fwd.z * -side * tilt;
    }
    const av = b.angularVelocity, L = av.length(), cap = Math.max(3.2, Math.min(5.2, tilt)); if (L > cap) av.scale(cap / L, av);
  }
  ignite() { if (!this.dead) this.burnT = Math.max(this.burnT, 3); }
  scorchW(pW, r, a) { this.scorch(this.world2local(pW), r, a); }
  hit(at, dir, dmg, sev, cause, by) {
    if (this.dead || this.ghost > 0) return;
    if (by && by !== this) this.lastHit = { by, t: this.time };
    if (this.shieldT > 0) { sev *= .35; dmg *= .4; } // the foil takes it
    this.hitAt = at.clone(); this.hitAtT = this.time; // where the damage pop rises from (hitfx.js)
    const p = this.world2local(at), d = this.dir2local(dir);
    if (sev > .05) this.dent(p, d, .35 + sev * .6, Math.min(.35, .04 + sev * .18), cause === 'blast' ? 1 : .5, cause === 'gun' && dmg < 10 ? .42 : 0); // fries and peppers chip paint; a waffle or a corn dog dents
    if (cause === 'gun' && Math.random() < .6) this.shed(at, dir, 2, 0);
    this.hitParts(p, .8 + sev, dmg * 1.6, dir);
    this.damage(dmg * .22, cause === 'fire' ? 'Burned' : 'Shot');
    if (cause === 'fire') this.feelHold?.(.08, .32); else if (cause === 'freeze') this.feelHold?.(0, .18); // being cooked or frozen: a buzz while it lasts
    else this.feel?.(Math.min(.9, .12 + sev * .5 + dmg * .012), Math.min(1, .3 + sev * .4 + dmg * .01), 80 + sev * 140, 2); // a slug: a sharp tap
    if (sev > .1 && Math.random() < .5) this.fx.sparks(at, 2 + sev * 6, dir.clone().negate());
  }
  world2local(p) { this.m.root.updateMatrixWorld(); return this.m.root.worldToLocal(p.clone()); }
  dir2local(d) { return d.clone().applyQuaternion(_q.copy(this.m.root.quaternion).invert()).normalize(); }

  // ---------- collisions → dents ----------
  onCollide(e) {
    const c = e.contact, other = e.body, now = this.time;
    if (other.userData?.ignoreDamage || other.collisionResponse === false || this.ghost > 0) return; // things you drive straight through (hydrants, outhouses) don't hurt
    const vel = Math.abs(c.getImpactVelocityAlongNormal());
    // a post, sign or tree that gives way (Breakable.release) is static until it's hit: weigh it as what it is, not a wall
    const brk = other.userData?.breakable, om = brk?.release && other.mass === 0 ? brk.release.mass : other.userData?.mass ?? other.mass, massF = om === 0 ? 1 : Math.min(1, om / 700);
    let sev = Math.min(2, Math.max(0, vel - 3) * massF / 7);
    if (sev < .06 || (this.cool.get(other.id) || 0) > now) return;
    this.cool.set(other.id, now + .15);
    const isI = c.bi === this.body;
    const n = V3(c.ni), dirW = isI ? n.negate() : n;
    const pW = isI ? V3(c.bi.position).add(V3(c.ri)) : V3(c.bj.position).add(V3(c.rj));
    const ot = other.userData?.truck, thrower = other.userData?.by;
    if (thrower && thrower !== this) this.lastHit = { by: thrower, t: this.time }; // whoever fired it gets the credit
    if (ot) {
      if (ot.ghost > 0) return;
      this.lastHit = { by: ot, t: this.time };
      const myZ = this.world2local(pW).z, theirZ = ot.world2local(pW).z;
      if (this.truckHitScale) sev = Math.min(2.4, sev * this.truckHitScale); // ramming-only matches: bumpers are the weapons
      // who rammed whom: the truck that brought the speed into the crash takes much less of it, the one it hit takes more,
      // and a nose into someone's door is the best place to be (a streamer: "ramming people doesn't hurt them, it hurts me")
      const toOt = dirW.clone().negate(), mine = Math.max(0, V3(this.body.velocity).dot(toOt)), theirs = Math.max(0, -V3(other.velocity).dot(toOt));
      let share = mine / (mine + theirs + .5), rk = 1.3 - .9 * share;
      const myNose = myZ > this.noseZ - 1.2, theirNose = theirZ > ot.noseZ - 1.2;
      if (myNose && !theirNose) rk *= .8; else if (theirNose && !myNose) rk *= 1.1;
      sev *= rk; this.ramShare = share;
      if (ot.ram?.ammo > 0 && theirZ > ot.noseZ - 1) sev *= 1.8;                                   // their spike plow
      if (this.ram?.ammo > 0 && myZ > this.noseZ - 1) { sev *= .35; this.ram.ammo = Math.max(0, this.ram.ammo - 8); } // mine takes it
      // boost rams: their nose, lit up, into me hits much harder and shoves me along; my own boosted nose takes less of it
      if (ot.boostHot && theirZ > ot.noseZ - 1.4) {
        sev = Math.min(2.6, sev * 1.7 + .25);
        const f = ot.m.root.getWorldDirection(new THREE.Vector3()).setY(0).normalize(), dv = Math.min(6, 2 + Math.max(0, ot.speed()) * .12);
        this.pending.push({ t: 0, fn: () => !this.dead && this.knock(f, dv, .6, pW) });
        if (!this.boostRamCd || this.time > this.boostRamCd) { this.boostRamCd = this.time + .8; ot.onBoostRam?.(this, sev); }
      }
      if (this.boostHot && myZ > this.noseZ - 1.4) sev *= .6;
    }
    // what it sounds like: your panels are steel whatever you hit; another truck or a metal prop rings too
    let snd = null;
    if (!other.userData?.isFloor) {
      const rel = V3(this.body.velocity).sub(V3(other.velocity)), vn = Math.abs(rel.dot(n)), vt = rel.addScaledVector(n, -rel.dot(n)).length();
      const br = other.userData?.breakable, mat = ot ? 'truck' : br ? (br.mat === 'metal' ? 'metal' : br.tree ? 'tree' : br.mat) : other.userData?.mat === 'pine' ? 'tree' : other.userData?.mat || 'wall';
      if (mat === 'tree' && !br && sev > .25) sfx.treeHit(pW, Math.min(1.2, sev * .7), 1); // a plain trunk collider: thud and shiver like a tree
      else if (mat === 'stone' && !br && sev > .25) sfx.impact('stone', Math.min(1.2, sev * .7), pW); // a boulder: crunch of rock under the clang
      const glance = Math.min(1, vt / (vt + vn + 2)), heavy = om === 0 ? 2 : Math.min(2, om / 400);
      const soft = { soft: 0, hay: 0, rubber: 0, tree: .3, plastic: .5, wood: .6, glass: .6, ice: .6 }[mat];
      if (soft === undefined) snd = { s: sev, opt: { against: mat === 'truck' || mat === 'metal' ? mat : 'wall', glance, heavy, key: ot ? 'mh-truck' : 'mh-' + this.body.id } };
      else if (soft > 0 && sev > .5) snd = { s: sev * soft, opt: { against: 'wall', glance, heavy: .6, key: 'mh-' + this.body.id } };
      else snd = false;
    }
    const aside = ot && this.focus && !this.feel && !ot.feel; if (aside) this.focus(ot, pW); // two rivals bumping into each other: quieter, fewer sparks
    this.impact(pW, dirW, sev, other.userData?.isFloor ? 'ground' : 'ram', snd);
    if (aside) this.focus();
    if (thrower && thrower !== this) this.onShotHit?.('meatball', pW, dirW, thrower);
  }
  impact(pW, dirW, sev, kind, snd = null) {
    this.hitAt = pW.clone(); this.hitAtT = this.time;
    const p = this.world2local(pW), dir = this.dir2local(dirW);
    const radius = Math.min(1.9, .8 + sev * .6), depth = Math.min(.6, .1 + sev * .3);
    this.dent(p, dir, radius, depth, kind === 'ground' ? .9 : .65);
    if (kind === 'ground') this.scorch(p, .9, .35); // scraped paint
    this.hitParts(p, radius + .8, sev * 42, dirW);
    this.hitWheels(p, radius + .4, sev * 30);
    this.damage(sev * (kind === 'ground' ? 6 : 5), kind === 'ground' ? 'Hit the ground' : 'Rammed');
    if (this.feel && sev > .1) { const g = kind === 'ground'; this.feel(Math.min(1, sev * (g ? .35 : .55) + .06), Math.min(1, sev * .5 + .12), 110 + Math.min(2, sev) * 140, 1.7); } // a crunch, sized to the hit; a scrape on the ground is more grit than thump
    this.fx.sparks(pW, 6 + sev * 12, dirW.clone().negate()); if (sev > .3 && kind !== 'ground') this.shed(pW, dirW, 2 + sev * 7, .8);
    if (sev > .5 && kind !== 'ground') this.smash(pW, dirW, Math.min(1.6, sev));
    if (kind === 'ground') for (let i = 0; i < 4; i++) this.fx.emit('dust', pW, { vel: new THREE.Vector3((Math.random() - .5) * 4, 1, (Math.random() - .5) * 4), size: 1, grow: 3, life: 1.2 });
    // the camera shakes for your own crashes, and for others' only when they happen close to it: two rivals
    // colliding across the map used to rattle every player's view
    const near = this.feel ? 1 : this.camPos ? Math.max(0, 1 - this.camPos.distanceTo(pW) / 30) : 0;
    if (near > 0) this.fx.shake = Math.max(this.fx.shake, Math.min(.6, sev * .35) * near);
    if (snd) sfx.metalHit(snd.s, this.center(), snd.opt); else if (snd === null) sfx.crunch(sev, this.center());
  }
  // a hard ram, seen from the chase camera: sparks fan out sideways from between the two trucks, with a blink of light and the
  // road dirt shaken off both of them. Once per crash, however many contacts it has
  smash(pW, dirW, k) {
    if (this.time - (this.smashT ?? -9) < .3) return; this.smashT = this.time;
    const F = this.fx, side = new THREE.Vector3(-dirW.z, 0, dirW.x).normalize(), v = this.body.velocity, d = new THREE.Vector3(), n = 20 + 20 * k;
    F.emit('flash', pW, { size: 1 + k * .8, grow: 2 + k * 1.6, life: .09, opacity: .5 });
    for (let i = 0; i < n; i++) {
      const s = (i & 1 ? 1 : -1) * (5 + Math.random() * 13 * k);
      F.emit('spark', pW, { vel: d.set(side.x * s + dirW.x * rv(6) + v.x * .5, 1 + Math.random() * 7 * k, side.z * s + dirW.z * rv(6) + v.z * .5), size: .2, grow: .05, life: .35 + Math.random() * .55, streak: .045 });
    }
    for (let i = 0; i < 4 + 4 * k; i++) {
      const s = (i & 1 ? 1 : -1) * (2 + Math.random() * 5);
      F.emit('dust', _p.set(pW.x + side.x * s * .15, pW.y - .5, pW.z + side.z * s * .15), { vel: d.set(side.x * s + v.x * .4, .8 + Math.random() * 1.5, side.z * s + v.z * .4), size: .5, grow: 1.8 + k, life: .7 + Math.random() * .5, opacity: .42 });
    }
  }
  // Rockets, mines, exploding propane
  blast(pW, power, radius = 6, by, volley = false) {
    const c = V3(this.body.position), dist = c.distanceTo(pW); if (dist > radius + 3) return;
    if (by && by !== this && !this.dead) this.lastHit = { by, t: this.time }; // after the range check: a blast across the map used to claim whatever hurt this truck next
    const fall = Math.max(0, 1 - dist / (radius + 3));
    const push = c.clone().sub(pW).normalize(); push.y = Math.max(push.y, .45); push.normalize();
    if (this.ghost > 0) return;
    this.hitAt = c.clone().addScaledVector(push, -1.3); this.hitAtT = this.time;
    const kick = power * fall; this.knock(push, Math.min(6, 4.2 * kick), kick > 1 ? 4.3 + (kick - 1) * 2 : kick > .65 ? 2.4 + kick * 1.1 : kick * 1.5); // past 1: onto your side
    // find the nearest point on the body to dent: cast from the blast toward the truck
    const p = this.closestSurface(pW), dir = this.dir2local(c.clone().sub(pW).normalize()), bend = !volley || this.time - (this.bentT ?? -9) > .15; if (bend) this.bentT = this.time;
    if (bend) this.dent(p, dir, .7 + power * .45, Math.min(.6, .26 * power * (.4 + fall)), 1);
    if (bend) this.scorch(p, 1.2 + power * .8, .85 * Math.min(1, fall + .3));
    this.hitParts(p, 1.5 + power * .9, 55 * power * (.3 + fall), push);
    this.hitWheels(p, 1.4 + power * .6, 60 * power * (.3 + fall));
    // several blasts in the same instant (a rocket volley, a chain reaction) hurt less than the sum
    const stack = this.time - (this.lastBlastT ?? -9) < .25 ? .45 : 1; this.lastBlastT = this.time;
    this.damage(12 * power * (.25 + fall) * stack, power > 1.3 ? 'Mine' : 'Explosion');
    this.feel?.(Math.min(1, .45 + kick * .5), Math.min(1, .35 + kick * .4), 320 + Math.min(1.5, kick) * 360, 1.3);
  }
  closestSurface(pW) {
    const ray = new THREE.Raycaster(pW, V3(this.body.position).sub(pW).normalize(), 0, 20);
    const hit = ray.intersectObjects(this.panels, false)[0];
    return this.world2local(hit ? hit.point : V3(this.body.position));
  }

  dent(p, dir, radius, depth, crumple, chip = 0) {
    for (const m of this.panels) dentPanel(m, p, dir, radius, depth, crumple, undefined, false, chip);
    let pW = null, dW;
    for (const pt of this.parts) { // bolted-on parts move with the metal under them
      if (pt.state === 'gone' || pt.noShift) continue;
      if (pt.soft && pt.anchor.distanceTo(p) < radius + pt.reach) { // and bend themselves
        if (!pW) { this.m.root.updateWorldMatrix(true, false); pW = this.m.root.localToWorld(p.clone()); dW = dir.clone().applyQuaternion(this.m.root.quaternion); }
        for (const m of pt.soft) dentWorld(m, pW, dW, radius * .8, depth * .9, crumple, .34);
      }
      const f = dentFalloff(pt.anchor, p, radius * 1.15); if (!f) continue;
      pt.root.position.addScaledVector(dir, depth * f * .85); pt.anchor.addScaledVector(dir, depth * f * .85);
    }
  }
  // paint knocked off and scraps of trim, in the truck's own colours
  shed(at, dirW, n, big = 1) {
    const c = this.fighter?.char, cols = [c?.color || '#9aa0a6', c?.color || '#9aa0a6', c?.accent || '#d8d8d8', '#8d9196'], v = this.body.velocity;
    if ((this.fx.budget || 5200) < 2000) n *= .5; if (this.fx.dim < 1) n *= .5;
    for (let i = 0; i < n; i++) this.fx.chip(at, _p.set(v.x * .5 - dirW.x * (2 + Math.random() * 4) + rv(5), 1.5 + Math.random() * 4, v.z * .5 - dirW.z * (2 + Math.random() * 4) + rv(5)), cols[i & 3], { size: .5 + Math.random() * .5, flutter: Math.random() < .5 ? .25 : 0, life: 2.6 });
    for (let i = 0; i < n * .3 * big; i++) this.fx.chunk(at, _p.set(v.x * .5 - dirW.x * (2 + Math.random() * 4) + rv(6), 2 + Math.random() * 4 * big, v.z * .5 - dirW.z * (2 + Math.random() * 4) + rv(6)), false, false, i % 3 ? SHADE(cols[(i * 3) & 3]) : '#4a4744', big);
  }
  scorch(p, r, a) { for (const m of this.panels) scorchPanel(m, p, r, a); }

  hitParts(p, radius, dmg, pushW) {
    for (const pt of this.parts) {
      if (pt.state === 'gone') continue;
      const d = pt.anchor.distanceTo(p); if (d >= radius) continue;
      const dealt = dmg * (1 - d / radius) * (.7 + Math.random() * .6);
      pt.hp -= dealt;
      if (pt.hp <= 0) this.detach(pt, pushW, dealt);
      else if (pt.glass && pt.hp < pt.max * .65 && !pt.cracked) this.crack(pt, p);
      else if (pt.hp < pt.max * .6 && pt.swing) { const was = pt.loose; pt.loose = Math.min(1, 1.25 - pt.hp / pt.max); if (!was) { pt.state = 'loose'; sfx.clank(this.center()); } }
      else if (pt.hp < pt.max * .6) { pt.state = 'loose'; if (!pt.noShift && !pt.glass) { const r = pt.root.rotation; r.x = pt.rot.x + rv(.36); r.z = pt.rot.z + rv(.36); } } // knocked crooked on what's left of its bolts
    }
  }
  hitWheels(p, radius, dmg) {
    this.m.wheels.forEach((w, i) => {
      if (this.wheelLost[i]) return;
      const d = w.pos.clone().setY(-.6).distanceTo(p); if (d >= radius) return;
      this.wheelHit(i, dmg * (1 - d / radius));
    });
  }
  crack(pt, p) {
    pt.cracked = true; pt.state = 'cracked'; sfx.glass(this.center());
    const tex = star();
    pt.root.traverse(o => { if (o.isMesh && o.material?.isMeshStandardMaterial && o.material.metalness < 1 && !o.userData.outline) { o.material = o.material.clone(); o.material.emissiveMap = tex; o.material.emissive.set('#ffffff'); o.material.emissiveIntensity = pt.light ? 1 : .5; } });
    if (pt.light) pt.light.intensity *= .35;
  }

  detach(pt, pushW, force = 20) {
    if (pt.state === 'gone') return; pt.state = 'gone'; pt.hp = 0;
    const obj = pt.root; obj.updateWorldMatrix(true, true);
    obj.getWorldPosition(_p);
    if (pt.light) pt.light.intensity = 0; // never remove a light: that recompiles every shader
    if (pt.glass) { // glass shatters instead of flying off whole
      for (let i = 0; i < (pt.name === 'windshield' ? 44 : 14); i++)
        this.fx.chunk(_p.clone().add(new THREE.Vector3((Math.random() - .5) * (pt.name === 'windshield' ? 1.8 : .3), (Math.random() - .5) * .3, 0)), pushW.clone().multiplyScalar(2 + Math.random() * 3).add(new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 3, (Math.random() - .5) * 3)), true);
      obj.parent.remove(obj); sfx.glass(_p); this.note(`${pt.label} shattered`); return;
    }
    // compute the part's own bounding box, in its own frame, for its physics shape
    const inv = obj.matrixWorld.clone().invert(), box = new THREE.Box3(), tmp = new THREE.Box3();
    obj.traverse(o => { if (o.isMesh && !o.userData.outline) { o.geometry.computeBoundingBox(); tmp.copy(o.geometry.boundingBox).applyMatrix4(inv.clone().multiply(o.matrixWorld)); box.union(tmp); } });
    const size = box.getSize(new THREE.Vector3()).max(new THREE.Vector3(.08, .08, .08)), ctr = box.getCenter(new THREE.Vector3());
    obj.getWorldQuaternion(_q); obj.getWorldScale(_s);
    this.scene.attach(obj);
    const b = new CANNON.Body({ mass: pt.mass, material: this.mats.debris, angularDamping: .2, linearDamping: .05 });
    b.addShape(new CANNON.Box(C3(size.multiplyScalar(.5))), C3(ctr));
    b.position.copy(C3(obj.position)); b.quaternion.copy(obj.quaternion);
    // inherit the truck's motion at that point, then add the hit
    const r = C3(_p.clone().sub(V3(this.body.position))), vel = this.body.velocity.vadd(this.body.angularVelocity.cross(r));
    const kick = Math.min(14, 2.5 + force / Math.sqrt(pt.mass) * .9);
    const out = pushW.clone().add(new THREE.Vector3((Math.random() - .5) * .8, .6 + Math.random() * .6, (Math.random() - .5) * .8)).normalize();
    b.velocity.copy(vel.vadd(C3(out.multiplyScalar(kick))));
    b.angularVelocity.set((Math.random() - .5) * 10, (Math.random() - .5) * 10, (Math.random() - .5) * 10);
    b.userData = { debris: true, ignoreDamage: pt.mass < 40 };
    this.onDebris(obj, b, pt);
    // it starts inside the truck it came off: let it clear the bodywork before trucks can touch it (else it jams under the nose)
    b.collisionFilterMask &= ~4; this.pending.push({ t: .4, fn: () => { b.collisionFilterMask |= 4; } });
    sfx.clank(_p); this.note(`${pt.label} ripped off`);
    if (pt.explosive) this.pending.push({ t: .35 + Math.random() * .3, fn: () => this.onPropane?.(V3(b.position)) });
  }
  // a wheel only comes off a truck that's already badly beaten up, and one at a time until it's nearly done;
  // before that, a wheel at zero just wobbles. Losing one isn't the end: the truck limps, and a spare goes on.
  canLoseWheel() {
    if (this.dead) return true;
    const lost = this.wheelLost.filter(Boolean).length;
    return this.integrity < 40 && (lost === 0 || this.integrity < 15);
  }
  wheelHit(i, dmg) {
    this.wheelHp[i] -= dmg;
    if (this.wheelHp[i] <= 0) { if (this.canLoseWheel()) this.loseWheel(i); else this.wheelHp[i] = 1; }
  }
  loseWheel(i) {
    if (this.wheelLost[i]) return; this.wheelLost[i] = true;
    const w = this.m.wheels[i], hub = this.parts.find(p => p.name === 'hub' + i);
    if (hub && hub.state !== 'gone') hub.state = 'gone';
    const wi = this.vehicle.wheelInfos[i];
    wi.radius = .27; wi.suspensionRestLength = .1; wi.maxSuspensionTravel = .08; wi.frictionSlip = .7; // the corner drops onto the bare axle (high enough that the body itself doesn't plough the ground)
    const g = w.group, b = new CANNON.Body({ mass: 35, material: this.mats.debris, angularDamping: .1 });
    const q = new CANNON.Quaternion(); q.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), -Math.PI / 2);
    const wr = w.r || .47; b.addShape(new CANNON.Cylinder(wr, wr, .38, 14), new CANNON.Vec3(), q);
    b.position.copy(C3(g.position)); b.quaternion.copy(g.quaternion);
    const side = this.body.quaternion.vmult(new CANNON.Vec3(Math.sign(w.pos.x), 0, 0));
    b.velocity.copy(this.body.velocity.vadd(side.scale(4)).vadd(new CANNON.Vec3(0, 3, 0)));
    b.userData = { debris: true, ignoreDamage: true };
    this.onDebris(g, b, { label: 'Wheel' }); this.wheelBodies[i] = b;
    this.fx.sparks(V3(g.position), 20); sfx.crunch(1, V3(g.position)); this.feel?.(1, .7, 450, 1.5); this.note(`${['Front-left', 'Front-right', 'Rear-left', 'Rear-right'][i]} wheel came off`);
  }
  wrapFoil(sec, shell) { this.unwrapFoil(); this.shieldT = sec; this.foil = shell; this.m.root.add(shell); }
  unwrapFoil() { if (this.foil) { this.foil.parent?.remove(this.foil); this.foil.traverse(o => o.geometry?.dispose()); this.foil.userData.mat?.dispose(); this.foil = null; } this.shieldT = 0; }
  damage(n, why) {
    if (this.dead || this.ghost > 0) return; if (this.shieldT > 0) n *= .25;
    if (this.dmgScale && this.lastHit && this.time - this.lastHit.t < .1) n *= this.dmgScale(this.lastHit.by);
    const was = this.integrity; this.integrity = Math.max(0, this.integrity - n * (this.armor || 1)); if (this.onDamaged && was > this.integrity) this.onDamaged(was - this.integrity);
    this.hurtT = this.time;
    if (this.integrity <= 0) { this.totaled(why); this.onTotaled?.(this, this.lastHit && this.time - this.lastHit.t < 8 ? this.lastHit.by : null, why); }
  }
  // Fry oil: pull dents back out, wash off soot, tighten loose parts, put a lost wheel back on
  repair(amount = 35) {
    if (this.dead) return;
    this.integrity = Math.min(100, this.integrity + amount);
    const k = Math.min(1, amount / 60);
    for (const m of this.panels) this.hammer(m, k);
    for (const pt of this.parts) {
      if (pt.state === 'gone') continue;
      pt.hp = Math.min(pt.max, pt.hp + pt.max * k); pt.loose = Math.max(0, pt.loose - k * 1.5);
      if (!pt.cracked && pt.hp > pt.max * .6) pt.state = 'ok';
      if (pt.swing && !pt.loose) pt.root.rotation[pt.swing.axis] *= .2;
      if (pt.base) { pt.root.position.lerp(pt.base, k); pt.anchor.lerp(pt.base, k); }
      if (!pt.swing && !pt.noShift) { const r = pt.root.rotation; r.x += (pt.rot.x - r.x) * k; r.z += (pt.rot.z - r.z) * k; }
      for (const m of pt.soft || []) this.hammer(m, k);
    }
    this.wheelHp = this.wheelHp.map(h => Math.min(WHP, h + WHP * k));
  }
  // one piece of sheet metal, part of the way back to new
  hammer(m, k) {
    const g = m.geometry, pos = g.attributes.position, o = g.userData.orig, col = g.attributes.color, bare = g.attributes.dentK;
    for (let i = 0; i < pos.array.length; i++) pos.array[i] += (o[i] - pos.array[i]) * k;
    if (col) for (let i = 0; i < col.array.length; i++) col.array[i] += (1 - col.array[i]) * k;
    if (bare) { for (let i = 0; i < bare.array.length; i++) bare.array[i] *= 1 - k; bare.needsUpdate = true; } // resprayed
    pos.needsUpdate = true; if (col) col.needsUpdate = true; g.computeVertexNormals(); smoothNormals(g); g.computeBoundingSphere();
  }
  // the spare-tire pickup: every missing wheel goes back on, the rest are tightened, and a bit of health
  fitSpare() {
    if (this.dead) return 0; let n = 0;
    this.wheelLost.forEach((l, i) => { if (l) { this.restoreWheel(i, 'Spare wheel bolted on'); n++; } });
    this.wheelHp = this.wheelHp.map(() => WHP); this.integrity = Math.min(100, this.integrity + 20); return n;
  }
  restoreWheel(i, msg = 'Wheel bolted back on') {
    const w = this.m.wheels[i], d = this.wheelDefaults[i], wi = this.vehicle.wheelInfos[i];
    const b = this.wheelBodies[i]; if (b) this.onDebrisGone?.(b, w.group);
    this.scene.add(w.group); wi.radius = d.radius; wi.suspensionRestLength = d.rest; wi.maxSuspensionTravel = d.travel; wi.frictionSlip = d.slip;
    this.wheelLost[i] = false; this.wheelHp[i] = WHP; this.note(msg);
  }
  totaled() {
    this.dead = true; this.note('TOTALED');
    const c = V3(this.body.position);
    this.fx.explode(c.clone().add(new THREE.Vector3(0, 1, 0)), 2.5, this.camPos);
    this.body.applyImpulse(new CANNON.Vec3((Math.random() - .5) * 4000, 16000, (Math.random() - .5) * 4000), new CANNON.Vec3((Math.random() - .5) * 1.5, 0, (Math.random() - .5) * 2));
    this.burnT = 0; this.boost = 0; this.frozen = 0; this.cheesed = 0;
    // burnt out: the roof caves in, the sides buckle and split, the paint cooks off, and fire shows through the holes for a while
    dentTogether(() => {
      const roof = (this.m.roofAt || new THREE.Vector3(0, 1.45, -.75)).clone(); this.dent(roof, new THREE.Vector3(rv(.4), -1, rv(.4)).normalize(), 2.3, .5, .8);
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Vector3((i & 1 ? 1 : -1) * 1.15, Math.random() * 1.5 - .2, (Math.random() - .5) * 5.5);
        this.dent(p, new THREE.Vector3(-p.x, rv(.5), rv(.8)).normalize(), 1.1 + Math.random() * .5, .42, 1);
      }
    });
    this.char(1); this.ember(1);
    this.pending.push({ t: 5, fn: () => this.ember(.45) }, { t: 11, fn: () => this.ember(0) });
    // Part of the trim is blown clear, part stays hanging off the shell, and the small stuff goes to scraps. (Every piece used to
    // become a loose body of its own, thirty at a time.)
    for (const pt of [...this.parts]) {
      if (pt.state === 'gone') continue;
      const out = this.m.root.localToWorld(pt.anchor.clone()).sub(c).normalize();
      if (!pt.glass && !pt.explosive && pt.swing && pt.mass < 60 && Math.random() < .5) { pt.loose = 1; pt.state = 'loose'; this.blacken(pt.root); continue; }
      if (!pt.glass && !pt.explosive && pt.mass <= 4 && Math.random() < .6) { this.scrap(pt, out); continue; }
      if (!pt.glass && Math.random() < .5) this.blacken(pt.root);
      this.detach(pt, out, 120);
    }
    this.shed(c.clone().setY(c.y + .8), new THREE.Vector3(0, 0, 0), 22, 1.5);
    for (const wi of this.vehicle.wheelInfos) { wi.suspensionRestLength = Math.min(wi.suspensionRestLength, .2); wi.maxSuspensionTravel = .12; } // springs gone: it squats on its axles
    this.m.wheels.forEach((_, i) => Math.random() < .5 && this.loseWheel(i));
  }
  // soot over everything, thinner in patches
  char(a) { for (const m of this.panels) charPanel(m, a); for (const pt of this.parts) if (pt.state !== 'gone') for (const m of pt.soft || []) charPanel(m, a); }
  // the glow inside the holes (dentK.z past 1, paint.js)
  ember(k) {
    for (const m of this.panels) { const a = m.geometry.attributes.dentK; if (!a) continue; const A = a.array; let any = false; for (let i = 2; i < A.length; i += 3) if (A[i] > .3) { A[i] = 1 + k; any = true; } if (any) a.needsUpdate = true; }
  }
  blacken(root) { const b = BURNT(); root.traverse(o => { if (o.isMesh && !o.userData.outline && !o.geometry.userData.orig) o.material = Array.isArray(o.material) ? o.material.map(() => b) : b; }); }
  // a small part that doesn't survive: gone, in a couple of scraps
  scrap(pt, out) { pt.state = 'gone'; pt.hp = 0; pt.root.getWorldPosition(_p); const at = _p.clone(); pt.root.parent?.remove(pt.root); for (let i = 0; i < 2; i++) this.fx.chunk(at, _p.copy(out).multiplyScalar(4 + Math.random() * 5).add(new THREE.Vector3(rv(4), 3 + Math.random() * 4, rv(4))), false, i === 0 && Math.random() < .3, '#3a3430'); }
  note(s) { if (this.dead && s !== 'TOTALED') return; this.log.unshift({ s, t: this.time }); this.log.length = Math.min(this.log.length, 6); }

  // ---------- per frame ----------
  sync() {
    // drawn at the interpolated pose (see syncBody); wheels are placed relative to the chassis so they ride along
    const r = this.m.root, b = this.body; syncBody(r, b);
    // read ground contact before updateWheelTransform, which clears cannon's flag
    this.contacts = this.vehicle.wheelInfos.reduce((n, w, i) => n + (w.isInContact && !this.wheelLost[i] ? 1 : 0), 0);
    const gr = this.grounded || (this.grounded = [false, false, false, false]); this.vehicle.wheelInfos.forEach((w, i) => { gr[i] = w.isInContact && !this.wheelLost[i]; }); // kept for tyre marks and puddle spray, which run after the flag is gone
    const inv = _sq.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).invert();
    this.m.wheels.forEach((w, i) => {
      if (this.wheelLost[i]) return;
      this.vehicle.updateWheelTransform(i); const t = this.vehicle.wheelInfos[i].worldTransform;
      // wheel pose in chassis space, then back out through the drawn (interpolated) chassis pose
      _wp.set(t.position.x - b.position.x, t.position.y - b.position.y, t.position.z - b.position.z).applyQuaternion(inv).applyQuaternion(r.quaternion).add(r.position);
      _wq.set(t.quaternion.x, t.quaternion.y, t.quaternion.z, t.quaternion.w).premultiply(inv).premultiply(r.quaternion);
      w.group.position.copy(_wp); w.group.quaternion.copy(_wq);
    });
  }
  update(dt) {
    this.time += dt; this.sync();
    const b = this.body, vel = V3(b.velocity), sp = Math.abs(this.speed());
    // breadcrumbs: where the truck was moving freely, for unstick()
    if ((this.trailT = (this.trailT || 0) - dt) <= 0 && !this.dead && sp > 4 && this.up().y > .85 && !(this.heightAt && b.position.y < this.heightAt(b.position.x, b.position.z) + .3)) { this.trailT = .5; (this.trail ||= []).push({ p: V3(b.position), q: b.quaternion.clone() }); if (this.trail.length > 14) this.trail.shift(); }
    this.boost = Math.max(0, this.boost - dt); this.frozen = Math.max(0, this.frozen - dt);
    if (this.cheesed > 0) { this.cheesed = Math.max(0, this.cheesed - dt); this.cheeseDrip(dt); }
    if (this.foil) { this.shieldT -= dt; const m = this.foil.userData.mat; m.opacity = this.shieldT < 2 ? (Math.sin(this.shieldT * 20) > 0 ? .4 : .12) : .4; if (this.shieldT <= 0 || this.dead) this.unwrapFoil(); }
    // brine slick: wheels lose most of their grip while it lasts (lost wheels keep their own setting)
    // and ice (set by the level each frame): about three quarters of the grip: a little loose, but it goes where you point it
    const slippy = (this.slipT = Math.max(0, (this.slipT || 0) - dt)) > 0, grip = slippy ? .2 : this.onIce ? .72 : 1;
    const rg = this.rearGrip ?? 1, gk = grip * 100 + rg;
    if (gk !== (this.lastGrip ?? 101)) { this.lastGrip = gk; this.vehicle.wheelInfos.forEach((wi, i) => { if (!this.wheelLost[i]) wi.frictionSlip = this.wheelDefaults[i].slip * grip * (i >= 2 ? rg : .85 + .15 * Math.min(1, (rg - DRIVE.slide) / (1 - DRIVE.slide))); }); }
    // drifts hold an angle instead of spinning out: past ~45 degrees of slide (65 off the handbrake) the yaw that would
    // widen it is reined in, and while you slide your momentum bends toward the nose so a drift carries speed
    if (!this.dead && this.contacts >= 3) { const hv = Math.hypot(vel.x, vel.z); if (hv > 5) {
      const f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); let sl = Math.atan2(f.x, f.z) - Math.atan2(vel.x, vel.z); sl = Math.atan2(Math.sin(sl), Math.cos(sl)); // nose ahead of travel, + = left
      const a = Math.abs(sl), lim = this.drifting ? .8 : 1.15, w = b.angularVelocity.y;
      if (a > lim && a < 2.4 && w * sl > 0) b.angularVelocity.y = w * (1 - Math.min(.9, dt * (this.drifting ? 14 : 6)));
      if (a > .25 && a < 1.6 && this.throttle > 0) { const turn = Math.sign(sl) * Math.min(a, dt * 1.3), c = Math.cos(turn), s = Math.sin(turn); const vx = vel.x * c + vel.z * s, vz = -vel.x * s + vel.z * c; vel.x = vx; vel.z = vz; }
    } }
    if (this.ghost > 0 && (this.ghost -= dt) <= 0) {
      // solid again, but not while it's standing in a parked car or a prop: that would wedge the two together
      if ((this.ghostMore = (this.ghostMore || 0) + dt) < 2.5 && this.inProp()) this.ghost = .01; else { this.ghost = 0; this.ghostMore = 0; b.collisionFilterMask = -1; }
    }
    // beached: upright, wheels in the air, going nowhere (high-centred on a car or a kerb): wriggle free
    if (!this.dead && (this.contacts <= 1 || (this.contacts <= 2 && Math.abs(this.throttle || 0) > .3)) && this.up().y > .7 && vel.length() < 1.5) {
      if ((this.beachedT = (this.beachedT || 0) + dt) > .8) {
        this.beachedT = 0; const f = new CANNON.Vec3(0, 0, 1); this.body.quaternion.vmult(f, f); const s = (this.throttle || 1) >= 0 ? 1 : -1;
        this.body.applyImpulse(new CANNON.Vec3(f.x * s * this.body.mass * 3, this.body.mass * 4.5, f.z * s * this.body.mass * 3));
        this.body.angularVelocity.y += (Math.random() - .5) * 2;
      }
    } else this.beachedT = 0;
    // On rolling terrain the wheels (raycasts) do the work; testing the chassis against the terrain mesh is costly,
    // so it only collides with it when it's about to touch down or is rolled over.
    // The ground check looks at the whole footprint and where the truck will be by the next frame: testing only the
    // centre let a truck that hit a hillside nose-first (or flipped into one) get its body inside the slope before the
    // check switched on, and the heightfield then pushed it out the underside.
    if (this.heightAt) {
      const p = b.position, H = this.heightAt, base = this.ghost > 0 ? (1 | 2 | 4 | 16) : -1, la = Math.max(.12, dt * 3);
      this._bottom ??= Math.min(...this.m.physics.boxes.map(([, hy, , c]) => c.y - hy));
      const f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), r = b.quaternion.vmult(new CANNON.Vec3(1, 0, 0)), ax = p.x + b.velocity.x * la, az = p.z + b.velocity.z * la;
      let gy = H(p.x, p.z);
      for (const [fx, rx] of [[2.6, 1.2], [2.6, -1.2], [-2.6, 1.2], [-2.6, -1.2]]) gy = Math.max(gy, H(p.x + f.x * fx + r.x * rx, p.z + f.z * fx + r.z * rx), H(ax + f.x * fx + r.x * rx, az + f.z * fx + r.z * rx));
      const need = this.dead || this.up().y < .8 || p.y + this._bottom - gy < .9 || p.y + b.velocity.y * la + this._bottom - gy < .9;
      b.collisionFilterMask = need ? base : (base & ~16);
      // safety net: the body's centre is under the ground, so it went through. Put it back where it was last driving
      // freely (or straight up out of the hill), the right way up, moving a little
      const g0 = H(p.x, p.z);
      if (p.y < g0 - .35) {
        const last = this.trail?.findLast(c => c.p.y > H(c.p.x, c.p.z) + .3), ok = last && Math.hypot(last.p.x - p.x, last.p.z - p.z) < 30;
        if (ok) { b.position.set(last.p.x, Math.max(last.p.y, H(last.p.x, last.p.z) + 1.2), last.p.z); b.quaternion.copy(last.q); }
        else { b.position.y = g0 + 1.6; const y = Math.atan2(f.x, f.z); b.quaternion.setFromEuler(0, y, 0); }
        b.previousPosition?.copy(b.position); b.interpolatedPosition?.copy(b.position); b.previousQuaternion?.copy(b.quaternion); b.interpolatedQuaternion?.copy(b.quaternion); b.velocity.set(b.velocity.x * .2, 0, b.velocity.z * .2); b.angularVelocity.set(0, 0, 0);
        b.collisionFilterMask = base; this.rescued = (this.rescued || 0) + 1; this.sync();
      }
    }
    if (this.ghost > 0) { // keep it the right way up while it drops in
      const u = this.up(); b.angularVelocity.x *= .9; b.angularVelocity.z *= .9;
      if (u.y < .9) { const ax = u.cross(new CANNON.Vec3(0, 1, 0)); b.angularVelocity.vadd(ax.scale(dt * 30), b.angularVelocity); }
    }
    // stuck on its back or side and not moving: put it back on its wheels after a moment
    // stabiliser: tipped up on two wheels (but not past the point of no return), settle back down
    if (!this.dead && !this.righting && this.contacts >= 1 && this.contacts <= 3) { const u = this.up(); if (u.y > .25 && u.y < .985) {
      const ax = new CANNON.Vec3(-u.z, 0, u.x), k = (1 - u.y) * 9 * dt; // axis = up × worldUp
      b.angularVelocity.x += ax.x * k; b.angularVelocity.z += ax.z * k; b.angularVelocity.x *= 1 - 1.5 * dt; b.angularVelocity.z *= 1 - 1.5 * dt; } }
    // anti-roll bar: hard cornering leans you but doesn't roll you over. Leaves weapon hits alone (a big one is
    // meant to tip you) and ignores the first 8 degrees so banked ground and two-wheel lurches still read
    if (!this.dead && !this.righting && this.contacts >= 1 && this.time - (this.lastKnockT ?? -9) > .9 && !this.wheelLost.some(Boolean)) { // a missing corner sits low: leave that lean be
      const fw = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), rt = b.quaternion.vmult(new CANNON.Vec3(1, 0, 0));
      const roll = Math.asin(Math.max(-1, Math.min(1, rt.y))), ex = Math.sign(roll) * Math.max(0, Math.abs(roll) - .14);
      if (ex && Math.abs(roll) < 1.1) { const w = b.angularVelocity.dot(fw), outw = w * Math.sign(roll) > 0 ? 1 : 0, dw = -(ex * 22 + w * (1 + 5 * outw)) * dt; // +w about the nose raises the right side
        b.angularVelocity.x += fw.x * dw; b.angularVelocity.y += fw.y * dw; b.angularVelocity.z += fw.z * dw; }
    }
    // landed on its side or roof: after a beat it hops and rolls itself back onto its wheels (R still does it instantly)
    if (this.righting) this.stepRighting(dt);
    else if (!this.dead && this.up().y < .5 && b.velocity.length() < 6) { if ((this.upsideT += dt) > .6) this.selfRight(); } else this.upsideT = 0;
    if (this.burnT > 0 && !this.dead) {
      this.burnT -= dt; this.dot = true; this.damage(dt * 5, 'Burned'); this.dot = false; // still burning: a slow tick, no hit confirm
      const at = this.m.root.localToWorld(new THREE.Vector3((Math.random() - .5) * 1.8, 1, (Math.random() - .5) * 3));
      if (Math.random() < dt * 26) this.fx.emit('tongue', at, { vel: new THREE.Vector3(0, 2.5, 0), size: .7, grow: .25, life: .4 + Math.random() * .2 });
      if (Math.random() < dt * 4) this.fx.emit('smoke', at.setY(at.y + .8), { vel: new THREE.Vector3(0, 1.8, 0), size: .5, grow: 2.6, life: 2.4, shade: .07 });
    }
    if (this.frozen > 0 && Math.random() < dt * 12) this.fx.emit('mist', this.m.root.localToWorld(new THREE.Vector3((Math.random() - .5) * 2, Math.random() * 1.5, (Math.random() - .5) * 4)), { vel: new THREE.Vector3(0, .5, 0), size: .5, grow: 1, life: .8 });
    // hard landings on the wheels: suspension bottoms out, roof flexes, things shake loose
    const dv = vel.clone().sub(this.prevV);
    if (this.prevV.y < -7.5 && dv.y > 6 && this.up().y > .6) {
      const sev = (-this.prevV.y - 6) / 5;
      this.dent((this.m.roofAt || new THREE.Vector3(0, 1.45, -.75)).clone(), new THREE.Vector3(0, -1, 0), 2.4, Math.min(.18, .05 * sev), .2);
      this.hitParts(new THREE.Vector3(0, .5, 0), 99, sev * 6, new THREE.Vector3(0, 1, 0));
      this.wheelHp.forEach((_, i) => this.wheelHit(i, sev * 8 * Math.random()));
      this.damage(sev * 5, 'Hard landing'); sfx.thud(sev, this.center()); this.feel?.(Math.min(1, .35 + sev * .35), Math.min(.8, .2 + sev * .2), 200 + Math.min(2, sev) * 100, 2); this.fx.shake = Math.max(this.fx.shake, .3 * sev);
      const gp = V3(b.position).setY(.05);
      for (let i = 0; i < 10; i++) this.fx.emit('dust', gp.clone().add(new THREE.Vector3((Math.random() - .5) * 4, 0, (Math.random() - .5) * 6)), { vel: new THREE.Vector3((Math.random() - .5) * 6, .5, (Math.random() - .5) * 6), size: 1.2, grow: 4, life: 1.4 });
    }
    this.prevV.copy(vel);
    // loose parts wobble with the truck's motion, hinged ones sag open
    const jolt = Math.min(1, dv.length() * .25 + sp * .02);
    for (const pt of this.parts) {
      if (pt.state === 'gone' || !pt.loose || !pt.swing) continue;
      const tgt = pt.swing.angle * Math.min(1, pt.loose * 1.2) + Math.sin(this.time * 11 + pt.phase) * .18 * pt.loose * jolt;
      const ax = pt.swing.axis; pt.root.rotation[ax] += (tgt - pt.root.rotation[ax]) * Math.min(1, dt * 7);
      if (pt.loose > .55 && pt.mass >= 25 && pt.name.startsWith('bumper') && sp > 5 && this.contacts >= 2 && Math.random() < dt * 22) { const e = pt.root.children[0]; if (e) this.fx.sparks(pt.root.localToWorld(e.position.clone().multiplyScalar(2)), 3, vel.clone().normalize().negate().setY(.5)); } // its low end drags on the road
      if (pt.loose > .5 && !this.dead && Math.random() < dt * sp * .01 * pt.loose) { pt.hp -= 3; if (pt.hp <= 0) this.detach(pt, vel.clone().normalize().negate(), 10); }
    }
    // smoke and fire get worse as the truck dies. Past ~70% health: thin pale wisps off the engine (coolant and oil on
    // hot metal); under 45%: thick grey smoke rolling off the hood; under 25%: black and the engine's alight; a wreck
    // burns properly (lights its surroundings) under a black column the breeze leans over
    const r = this.m.root, I = this.integrity;
    if (this.dead || I < 72) {
      const at = r.localToWorld(this.m.fireAt.clone()), vx = this.body.velocity.x * .5, vz = this.body.velocity.z * .5, heavy = I < 45 && !this.doused;
      if (Math.random() < dt * (I < 25 ? 16 : heavy ? 11 : 5)) this.fx.emit(heavy ? 'smoke' : 'steam', at, { vel: new THREE.Vector3(vx + (Math.random() - .5), 1.6 + Math.random(), vz + (Math.random() - .5)),
        size: heavy ? .55 : .35, grow: I < 25 ? 4.4 : heavy ? 3.4 : 1.8, life: I < 25 ? 3.6 : heavy ? 2.8 : 1.8, shade: I < 25 ? .09 : .18 + Math.random() * .07, rise: 1.3, opacity: heavy ? .9 : .45 });
      if ((I < 25 && !this.dead) && !this.doused) {
        if (Math.random() < dt * 22) this.fx.emit('tongue', at.clone().add(new THREE.Vector3((Math.random() - .5) * .7, -.1, (Math.random() - .5) * .7)), { vel: new THREE.Vector3(vx * .8, 2.2 + Math.random(), vz * .8), size: .55 + Math.random() * .3, grow: .2, life: .35 + Math.random() * .2 });
        if (Math.random() < dt * 6) this.fx.emit('fire', at, { vel: new THREE.Vector3(vx, 1.2, vz), size: .7, grow: .5, life: .3, opacity: .6 });
      }
      if (this.dead && !this.doused) { // (doused: a fire crew put it out; see the Tater Dome)
        const top = r.localToWorld(new THREE.Vector3((Math.random() - .5) * .6, 1.2, -.6 + (Math.random() - .5) * 1.6));
        this.fx.fireAt(top, 1.25, dt, .045, .75);
        if (Math.random() < dt * 3) this.fx.emit('smoke', top.setY(top.y + 2.4), { vel: new THREE.Vector3((Math.random() - .5) * .6, 2.6, (Math.random() - .5) * .6), size: 1.6, grow: 7, life: 7 + Math.random() * 3, shade: .05, rise: 1.2 });
      }
    }
    // what the seat feels while it lasts (players only): the boost's hum, a fire under the hood
    if (this.feelHold && !this.dead) {
      if (this.boosting) this.feelHold(.08, .24 + Math.random() * .08);
      if (this.burnT > 0) this.feelHold(.04, .12);
    }
    // boost: twin tongues of flame out of the back bumper, a white-hot nozzle and a little smoke
    if (this.boosting && !this.dead) {
      const back = new THREE.Vector3(0, 0, -1).applyQuaternion(r.quaternion), rz = this._rearZ ??= Math.min(...this.m.physics.boxes.map(([, , hz, c]) => c.z - hz));
      for (const sx of [-.45, .45]) {
        const at = r.localToWorld(new THREE.Vector3(sx, .35, rz - .15)), jit = () => (Math.random() - .5) * 1.2;
        // two tongues per frame, one a half-frame back, so the trail has no gaps at speed
        for (const lag of [0, .5]) this.fx.emit('tongue', lag ? at.clone().addScaledVector(V3(this.body.velocity), -dt * lag) : at, { vel: back.clone().multiplyScalar(9 + Math.random() * 4).add(V3(this.body.velocity).multiplyScalar(.85)).add(new THREE.Vector3(jit(), jit() * .4, jit())), size: .85, grow: .25, life: .2 + Math.random() * .1 });
        this.fx.emit('flash', at, { vel: V3(this.body.velocity), size: .7 + Math.random() * .3, grow: .2, life: .06 }); // the bright nozzle
      }
      if (Math.random() < dt * 12) this.fx.emit('smoke', r.localToWorld(new THREE.Vector3(0, .5, rz - 1)), { vel: back.clone().multiplyScalar(3), size: .4, grow: 2.2, life: .9, shade: .25, opacity: .35 });
    }
    // ...and dirt torn up by the tyres, thrown low and out to the sides so it streams past the camera, not into it (High only: it's a lot of particles)
    if (this.boosting && !this.dead && this.contacts >= 2 && sp > 12 && (this.fx.budget || 5200) > 4500) for (const i of [2, 3]) {
      if (!this.grounded?.[i] || Math.random() > dt * 26) continue;
      const wp = this.vehicle.wheelInfos[i].worldTransform.position, out = new THREE.Vector3(i === 2 ? 1 : -1, 0, 0).applyQuaternion(r.quaternion); if (out.x * (wp.x - r.position.x) + out.z * (wp.z - r.position.z) < 0) out.negate();
      this.fx.emit('dust', new THREE.Vector3(wp.x + out.x * .4, wp.y - .3, wp.z + out.z * .4), { vel: out.multiplyScalar(3 + Math.random() * 3).add(new THREE.Vector3(vel.x * .3, .7 + Math.random() * .8, vel.z * .3)), size: .5, grow: 2.4 + Math.random(), life: .7 + Math.random() * .4, tint: this.fx.tyre === '#b49a78' ? '#e6cfa6' : this.fx.tyre || '#d6d0c6', opacity: .4 });
    }
    // tyre smoke (Pat's burnout reference): a drift or a standing burnout pours thick white smoke off the rear tyres
    // that rolls out low along the ground, piles up and hangs there. On dirt and snow it's dust and powder instead.
    if (!this.dead && this.contacts >= 2) {
      const fwd = this.speed(), slide = Math.abs(Math.hypot(vel.x, vel.z) - Math.abs(fwd));
      this.spinT = Math.abs(this.throttle || 0) > .7 && Math.abs(fwd) < 2.5 && !this.handbrake ? (this.spinT || 0) + dt : 0; // floored but going nowhere (pinned, wedged): a burnout
      const burn = this.spinT > .35;
      const k = this.drifting ? 1 : burn ? 1.2 : slide > 3.5 ? Math.min(1, (slide - 3.5) * .25) : 0;
      if (k > 0) {
        const tint = this.fx.tyre, rate = dt * 14 * k * ((this.fx.budget || 5200) < 2000 ? .5 : 1);
        for (const i of [2, 3]) {
          const wi = this.vehicle.wheelInfos[i]; if (!this.grounded?.[i] || this.wheelLost[i] || Math.random() > rate) continue;
          const wp = wi.worldTransform.position;
          this.fx.emit('smoke', new THREE.Vector3(wp.x, wp.y - .25, wp.z), { vel: new THREE.Vector3(-vel.x * .12 + (Math.random() - .5) * 2.4, .4 + Math.random() * .8, -vel.z * .12 + (Math.random() - .5) * 2.4),
            size: .6, grow: tint ? 3 : 4 + Math.random() * 1.5, life: tint ? 1.8 : 2.2 + Math.random() * 1.1, shade: tint ? .5 : .62 + Math.random() * .08, tint, rise: .3, opacity: tint ? .55 : .8 });
        }
      }
    }
    // exhaust puffs while driving
    const ex = this.exhaustPart ??= this.parts.find(p => p.name === 'exhaust') || false;
    if (ex && !this.dead && ex.state !== 'gone' && Math.random() < dt * (ex.heavySmoke ? 14 : 4 + sp)) this.fx.emit('smoke', ex.root.localToWorld((ex.smokeAt || new THREE.Vector3(0, 1.8, 0)).clone()), { vel: new THREE.Vector3(0, ex.heavySmoke ? 2.2 : 1.5, 0), size: ex.heavySmoke ? .45 : .25, grow: ex.heavySmoke ? 2.6 : 1.4, life: ex.heavySmoke ? 2.4 : 1.2, shade: ex.heavySmoke ? .18 : .3, opacity: .45 });
    // axles dragging on the ground throw sparks
    this.m.wheels.forEach((w, i) => {
      if (!this.wheelLost[i] || this.dead) return;
      const at = r.localToWorld(w.pos.clone().setY(-.55));
      if (this.contacts < 2 || this.up().y < .5) return; // airborne or on its side: nothing to drag on
      // the bare axle digs in: drag at that corner (slower, and it pulls the truck toward that side)
      const lv = this.body.getVelocityAtWorldPoint(new CANNON.Vec3(at.x, at.y, at.z), new CANNON.Vec3());
      const k = this.m.physics.mass * .35, c = this.body.position; // most of it slows the truck, some of it tugs at the corner (steerable)
      this.body.applyForce(new CANNON.Vec3(-lv.x * k * .25, 0, -lv.z * k * .25), new CANNON.Vec3(at.x - c.x, at.y - c.y, at.z - c.z)); this.body.applyForce(new CANNON.Vec3(-lv.x * k * .75, 0, -lv.z * k * .75)); // cannon's point is relative to the centre
      if (sp > 1.5) {
        if (Math.random() < dt * (20 + sp * 6)) this.fx.sparks(at.clone().setY(at.y - .1), 3 + (sp > 8 ? 3 : 0), vel.clone().normalize().negate().add(new THREE.Vector3(0, .6, 0)));
        if ((this.scrapeT = (this.scrapeT || 0) - dt) <= 0) { this.scrapeT = .22 + Math.random() * .15; sfx.scrape(at); }
        this.feelHold?.(Math.min(.32, .06 + sp * .01), Math.min(.6, .18 + sp * .014) * (.6 + Math.random() * .4)); // steel on the road: a gritty buzz that grows with speed
      }
    });
    for (let i = this.pending.length - 1; i >= 0; i--) { const e = this.pending[i]; if ((e.t -= dt) <= 0) { this.pending.splice(i, 1); e.fn(); } }
  }
  get bottom() { return this._bottom ??= Math.min(...this.m.physics.boxes.map(([, hy, , c]) => c.y - hy)); }
  get noseZ() { return this._noseZ ??= Math.max(...this.m.physics.boxes.map(([, , hz, c]) => c.z + hz)); }
  dispose() {
    this.lastHit = null; // live trucks point at their last attacker: without this every towed wreck kept the one before it alive, a chain through the whole match
    this.vehicle.removeFromWorld(this.world);
    this.scene.remove(this.m.root); this.m.wheels.forEach((w, i) => !this.wheelLost[i] && this.scene.remove(w.group));
  }
}
