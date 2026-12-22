// The first thirty seconds (Pat, 2026-12-22: "do #1"). Only in a new player's warm-up match (rules.starter): you start at
// the head of a clear run with an espresso right in front of you, a rival driving slowly across it (hold a straight line and
// you just miss: Pat, "a little TOO easy" when it was parked, you have to feel you did it) and a second one parked a little further on. The cup lights the boost by itself, the first solid ram wrecks the rival whatever its health,
// time slows while it barrel-rolls off ahead of you and lunch goes everywhere, and the espresso is topped up for the
// second rival. PostHog, Dec 2026: 7 of 8 players left without finishing a match, most inside a minute.
// Miss it, or drive off, and after a few seconds everyone fights as usual (the first rival still goes in one ram).
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Box, Cyl } from './shape.js';
import { toon } from './kit.js';

// Clear runs [x, z, heading, side the first rival crosses to], about 75 m long and 9 m wide, near the middle of the lot: found by trying every spot and
// heading with clutter() on three differently seeded builds. Checked again at match start, since loose props move about.
const RUNS = {
  railyard: [[50, 5, 4.451, -1], [-18, -15, 1.309, 1], [34, -39, 4.712, 1], [-30, -39, 1.571, 1]],
  school: [[37, 1, 4.712, 1], [-35, 1, 1.571, 1], [-11, -35, 0.262, 1], [9, 33, 3.403, 1]],
  rally: [[79, 31, 3.403, -1], [63, -33, 0.262, 1], [83, 15, 5.498, -1], [75, 7, 3.403, 1]],
  pier: [[-35, 17, 2.094, 1], [-27, -19, 1.047, 1], [21, -27, 5.498, -1], [37, 17, 4.189, -1]],
  drivein: [[-27, 27, 2.356, 1], [29, 27, 3.927, 1], [21, -21, 5.498, 1], [-19, -21, 0.785, 1]],
  mall: [[-31, -15, 1.571, 1], [53, -15, 4.712, 1], [-11, 5, 1.571, 1], [-23, 25, 1.571, 1]],
  lake: [[41, -61, 1.047, 1], [105, -25, 4.189, 1], [-103, -29, 2.094, 1], [-47, -73, 5.498, 1]], // on the shore: out on the lake the blast would open the ice under you
  desert: [[35, 5, 4.712, 1], [-37, 5, 1.571, 1], [19, -35, 5.498, 1], [-29, 13, 2.356, -1]],
};
export const hasRun = id => !!RUNS[id];
const CUP = 16, FIRST = 41, SECOND = 66, ASIDE = 2; // metres down the run
const GIVE_UP = 12;   // seconds of play before the rivals stop waiting for you
const PARKED = { throttle: 0, steer: 0, brake: true, fire1: false, fire2: false, special: false, boost: false };
const FROM = -3, TO = 6.5, AMBLE = 4; // the first rival's path across the run: metres to the near side, to the far side, m/s
const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);

// What stands on a run. Infinity = something solid (or water, or the edge) is in the way, otherwise how many light props
// a truck would just shove aside. Rays along it find walls; posts and other thin things slip between rays, so anything
// small is checked by its own box.
// Two boxes: the run itself, and the first rival's path out to one side of it.
function clutter(g, run) { const w = run[3]; return stands(g, run, -4, SECOND + 6, -4.5, 4.5) + stands(g, run, FIRST - 4.5, FIRST + 4.5, w > 0 ? FROM - 4 : -TO - 4, w > 0 ? TO + 4 : 4 - FROM); }
function stands(g, [x, z, yaw], D0, D1, O0, O1) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw), wet = g.danger || g.isWater, r = new CANNON.RaycastResult(), a = new CANNON.Vec3(), b = new CANNON.Vec3(); let soft = 0;
  const at = (v, d, o, h) => { const px = x + dx * d + dz * o, pz = z + dz * d - dx * o; v.set(px, g.heightAt(px, pz) + h, pz); };
  for (let d = D0; d < D1; d += 6) for (let o = O0; o <= O1; o += 1.5) {
    at(b, d + 6, o, 0); if (Math.abs(b.x) > g.bounds.x - 2 || Math.abs(b.z) > g.bounds.z - 2 || wet?.(b.x, b.z)) return Infinity;
    for (const h of [.7, 1.7]) { at(a, d, o, h); at(b, d + 6, o, h); r.reset(); g.W.raycastClosest(a, b, { collisionFilterMask: 1, skipBackfaces: true }, r); if (r.hasHit) return Infinity; }
  }
  for (const body of g.W.bodies) {
    const u = body.userData; if (!body.collisionResponse || u?.isFloor || body === g.terrainBody || !(body.collisionFilterGroup & 33)) continue;
    for (let k = 0; k < body.shapes.length; k++) {
      body.quaternion.vmult(body.shapeOffsets[k], b); b.vadd(body.position, b); body.shapes[k].calculateWorldAABB(b, body.quaternion.mult(body.shapeOrientations[k]), a, r.hitPointWorld);
      const lo = a, hi = r.hitPointWorld, ex = (hi.x - lo.x) / 2, ez = (hi.z - lo.z) / 2; if (!(ex < 2 && ez < 2)) continue;
      const cx = (hi.x + lo.x) / 2 - x, cz = (hi.z + lo.z) / 2 - z, d = cx * dx + cz * dz, o = cx * dz - cz * dx, pad = Math.max(ex, ez), gy = g.heightAt(cx + x, cz + z);
      if (d < D0 - pad || d > D1 + pad || o < O0 + .8 - pad || o > O1 - .8 + pad || hi.y < gy + .35 || lo.y > gy + 3) continue;
      if (body.collisionFilterGroup === 32 && body.mass < 200) soft++; else return Infinity;
    }
  }
  return soft;
}

export class Opener {
  // null when the lot has no clear run (then the warm-up is what it was: one weak rival that comes for you)
  static plan(g) {
    if (!g.rules.starter || g.players.length !== 1 || g.fighters.length < 2) return null;
    let best = null, bs = Infinity;
    for (const run of RUNS[g.level.id] || []) { const s = clutter(g, run); if (s < bs) { bs = s; best = run; } if (!s) break; }
    return best && new Opener(g, best);
  }
  constructor(g, [x, z, yaw, way]) {
    this.way = this.go = way; // which side the first rival is headed for, and which way it's rolling now
    this.g = g; this.yaw = yaw; this.dir = V(Math.sin(yaw), 0, Math.cos(yaw)); this.side = V(this.dir.z, 0, -this.dir.x); this.from = V(x, 0, z);
    this.me = g.player; [this.first, this.second] = g.fighters.filter(f => !f.isPlayer); this.live = true; this.hurt = 0;
    this.spots = new Map([[this.me, this.spot(0, 0, yaw)], [this.first, this.spot(FIRST, FROM * way, yaw + way * Math.PI / 2)]]);
    if (this.second) this.spots.set(this.second, this.spot(SECOND, ASIDE, yaw - Math.PI / 2));
    g.stat.opener = 'none';
  }
  at(d, o) { return this.from.clone().addScaledVector(this.dir, d).addScaledVector(this.side, o); }
  spot(d, o, yaw) { return { pos: this.at(d, o), yaw }; }
  // the other rivals start somewhere else entirely
  clearOf(sp) { const v = sp.pos.clone().sub(this.from), d = v.dot(this.dir); return d < -12 || d > SECOND + 14 || Math.abs(v.dot(this.side)) > 14; }

  // once every truck is built
  start() {
    const g = this.g, t = this.first.truck, cup = this.at(CUP, 0); cup.y = g.heightAt(cup.x, cup.z);
    this.cup = g.pickups.put('java', cup, { once: true, reach: 4.5, only: this.me, got: () => { this.me.kick = 1.8; } });
    for (const f of g.fighters) if (!f.isPlayer) f.script = () => PARKED;
    this.first.script = () => this.amble(); t.integrity = 45; t.armor = Math.min(t.armor || 1, 1);
    const scale = t.dmgScale; t.dmgScale = by => by?.isPlayer ? scale(by) : 0; // nobody else gets to finish it
    t.onRammed = by => { if (by.isPlayer && !t.dead && by.prevV.length() > 5) this.pop(by, 'ram'); }; // your speed going in, not the contact's: a spike sliding under the sill counts
    const hurt = t.onDamaged; t.onDamaged = lost => { hurt(lost); if (t.integrity > 0 && !this.popped && !t.dot && t.lastHit?.by?.isPlayer && (this.hurt += lost) > 10) { const by = t.lastHit.by; g.after(0, () => { if (!t.dead) this.pop(by, 'shot'); }); } }; // after(0): not from inside the hit that did it
    this.lunch = new Lunch(g);
  }
  // the first rival drives slowly across your path and back again, always at the same easy pace: it never helps you and never dodges
  amble() {
    const t = this.first.truck; if (!t || t.dead) return PARKED;
    const o = t.center().sub(this.from).dot(this.side) * this.way; // + = towards the far side
    if (o > TO - 1) this.go = -this.way; else if (o < FROM + 1) this.go = this.way;
    const v = (t.body.velocity.x * this.side.x + t.body.velocity.z * this.side.z) * this.way, want = AMBLE * this.go * this.way;
    return { ...PARKED, brake: false, throttle: Math.max(-1, Math.min(1, (want - v) * .5)) };
  }
  // the payoff. May run inside a physics step, so the throw itself waits for the step to finish.
  pop(by, how) {
    if (this.popped) return; this.popped = true;
    const g = this.g, t = this.first.truck, me = by, v0 = me.prevV.clone().setY(0);
    const dir = how === 'ram' && v0.length() > 3 ? v0.clone().normalize() : t.center().sub(me.center()).setY(0).normalize(), pace = how === 'ram' ? Math.max(12, v0.length()) : 8;
    t.lastHit = { by: me, t: t.time }; t.blastK = how === 'ram' ? 1 : 2.5; t.damage(999, 'Rammed'); // totaled() blows it up and throws every part; wrecked() scores it
    g.stat.opener = how; g.slowMo?.(1.7, .2);
    g.after(0, () => {
      // off to the side the second rival isn't on, ahead of you, rolling away: it lands clear of your line
      const b = t.body, s = dir.clone().cross(V(0, 1, 0)); if (s.dot(this.side) > 0) s.negate();
      const roll = V(0, 1, 0).cross(dir).multiplyScalar(6.5);
      b.wakeUp(); b.collisionResponse = false; g.after(.22, () => { b.collisionResponse = true; }); // clear of your bumper before it can touch anything again
      b.velocity.set(dir.x * pace * 1.05 + s.x * 5.5, 12.5, dir.z * pace * 1.05 + s.z * 5.5); b.angularVelocity.set(roll.x, rnd(-1.5, 1.5), roll.z);
      if (how === 'ram' && !me.dead) { // and you go straight on through instead of stopping dead against it
        const m = me.body, k = Math.max(0, v0.length() * .9 - (m.velocity.x * dir.x + m.velocity.z * dir.z)); m.velocity.x += dir.x * k; m.velocity.z += dir.z * k; m.velocity.y = Math.min(m.velocity.y, 1); m.angularVelocity.scale(.2, m.angularVelocity);
      }
      if (how === 'ram') this.fall = t; // the full-size blast waits until it comes down in front of you: at the bumper you'd drive through it and see nothing else
      this.lunch.burst(t.center(), dir.clone().multiplyScalar(pace * .6));
    });
    me.boost = Math.max(me.boost, 5); this.me.kick = 0;
    this.release(3.5);
  }
  // back to an ordinary warm-up: the second rival waits a moment longer for you (or until it's hit), then comes at you
  release(wait) {
    if (!this.live) return; this.live = false; const g = this.g, next = this.popped ? this.second : this.first;
    for (const f of g.fighters) if (f !== next || !wait) f.script = null;
    if (next) { g.bait = next; next.bot.bait = true; next.bot.skill = .3; if (next !== this.first) { next.truck.integrity = Math.min(next.truck.integrity, 45); next.truck.armor = Math.min(next.truck.armor || 1, 1); }
      if (wait) { const until = g.time + wait, t = next.truck, hp = t.integrity; next.script = () => { if (g.time > until || t.integrity < hp || t.dead) next.script = null; return PARKED; }; } }
  }
  update(dt) {
    this.lunch.update(dt);
    if (this.fall) { const b = this.fall.body, c = this.fall.center(); if (b.velocity.y < 0 && c.y - this.g.heightAt(c.x, c.z) < 1.9) { this.fall = null; this.g.fx.explode(c, 1.7, this.g.cam.position); } }
    if (!this.live || this.g.hold) return;
    const me = this.me.truck, past = me.center().sub(this.from).dot(this.dir) > FIRST + 9;
    if (me.dead || past || this.g.live > GIVE_UP) { this.g.stat.opener = 'missed'; this.release(0); }
  }
}

// ---------- lunch ----------
// What was on the menu: burgers, hot dogs, tacos and tomato slices, tumbling out of the wreck and bouncing down the road.
// Four instanced meshes made with the match (so nothing compiles mid-fight), drawn only while there's food in the air.
const EACH = 14;
function paintGeo(geo, col, x = 0, y = 0, z = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone(), n = g.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g.translate(x, y, z);
}
let _menu;
const menu = () => _menu ??= [
  [paintGeo(new Cyl(.3, .3, .12, 14), '#d89040', 0, -.14), paintGeo(new Cyl(.33, .33, .1, 14), '#5a2f1a', 0, -.03), paintGeo(new Cyl(.36, .34, .04, 14), '#5fae3a', 0, .04), paintGeo(new Box(.5, .03, .5), '#ffc02e', 0, .075), paintGeo(new THREE.SphereGeometry(.31, 14, 6, 0, 6.3, 0, 1.57).scale(1, .75, 1), '#e09a48', 0, .09)],
  [paintGeo(new THREE.CapsuleGeometry(.15, .6, 4, 10).rotateZ(Math.PI / 2), '#e0a050', 0, -.05), paintGeo(new THREE.CapsuleGeometry(.09, .8, 4, 10).rotateZ(Math.PI / 2), '#b8402a', 0, .08), paintGeo(new Box(.7, .03, .05), '#ffd23a', 0, .18)],
  [paintGeo(new THREE.CylinderGeometry(.36, .36, .2, 14, 1, false, 0, Math.PI).rotateX(Math.PI / 2), '#f0c050'), paintGeo(new Box(.6, .1, .13), '#5fae3a', 0, .02), paintGeo(new Box(.46, .09, .15), '#c4301c', 0, .07)],
  [paintGeo(new Cyl(.26, .26, .07, 16), '#d8321e'), paintGeo(new Cyl(.2, .2, .08, 16), '#f0705a')],
].map(l => mergeGeometries(l));
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
class Lunch {
  constructor(g) {
    this.g = g; this.bits = []; const mat = toon('#fff', { vc: true });
    this.sets = menu().map(geo => { const m = new THREE.InstancedMesh(geo.clone(), mat, EACH); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); g.S.add(m); return m; });
  }
  burst(c, vel) {
    for (let k = 0; k < this.sets.length; k++) for (let i = 0; i < EACH; i++) { const a = rnd(0, 6.283), s = rnd(2, 9);
      this.bits.push({ k, x: c.x + rnd(-1, 1), y: c.y + rnd(.3, 1.6), z: c.z + rnd(-1, 1), vx: vel.x * rnd(.4, 1.2) + Math.cos(a) * s, vy: rnd(5, 14), vz: vel.z * rnd(.4, 1.2) + Math.sin(a) * s, rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), sx: rnd(-11, 11), sz: rnd(-11, 11), age: 0, life: rnd(6, 9), size: rnd(.85, 1.35) }); }
    for (let i = 0; i < 14; i++) this.g.sauce?.fling(c, V(vel.x * .7 + rnd(-6, 6), rnd(5, 12), vel.z * .7 + rnd(-6, 6)));
    for (let i = 0; i < 9; i++) this.g.sauce?.splat(c.x + rnd(-5, 5), c.z + rnd(-5, 5), rnd(1, 2.4), 12);
  }
  update(dt) {
    if (!this.bits.length) return; const g = this.g, n = this.sets.map(() => 0);
    this.bits = this.bits.filter(b => (b.age += dt) < b.life);
    for (const b of this.bits) {
      b.vy -= 20 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; const gy = g.heightAt(b.x, b.z) + .16;
      if (b.y < gy) { b.y = gy; if (b.vy < -2) { b.vy *= -.4; b.vx *= .7; b.vz *= .7; b.sx *= .6; b.sz *= .6; } else { const k = Math.max(0, 1 - 5 * dt); b.vy = 0; b.vx *= k; b.vz *= k; b.sx *= k; b.sz *= k; } }
      b.rx += b.sx * dt; b.rz += b.sz * dt; const s = b.size * Math.min(1, (b.life - b.age) * 2);
      this.sets[b.k].setMatrixAt(n[b.k]++, _m.compose(_p.set(b.x, b.y, b.z), _q.setFromEuler(_e.set(b.rx, b.ry, b.rz)), _s.setScalar(s)));
    }
    this.sets.forEach((m, k) => { m.count = n[k]; m.instanceMatrix.needsUpdate = true; });
  }
}
export const _test = { RUNS, clutter }; // for finding runs on a new or changed lot
