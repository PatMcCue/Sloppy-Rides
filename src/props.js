// The prop kit: everything in a level that dents, flies, burns, sprays or blows up.
// Each factory builds the look, the physics body and a Breakable that knows how it reacts.
import * as THREE from 'three';
import { rich } from './rich.js';
import { paintUniforms } from './paint.js';
import { Box, Cyl, Ball, Cone } from './shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline, deformable, dentWorld, dentTogether, scorchWorld, panelBox } from './kit.js';
import { sfx } from './fx.js';
import { bake } from './bake.js';
import { crushable } from './dressing.js'; // (a cycle, but only used at run time)
import { parkedCar } from './cars.js'; // (same)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TX = {}; // textures are made once and shared
const tex = (k, w, h, fn) => TX[k] || (TX[k] = paint(w, h, fn));
const rnd = (a, b) => a + Math.random() * (b - a);
function stencil(g, text, x, y, size, color, font = 'Bungee, Impact, sans-serif') {
  g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y);
}
function grime(g, w, h, n = 300, a = .12) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * a})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 1 + Math.random() * 3); } }
function rust(g, w, h, n = 30) { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${120 + Math.random() * 50},${55 + Math.random() * 20},20,${.2 + Math.random() * .4})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 14, 2 + Math.random() * 6, Math.random() * 3, 0, 7); g.fill(); } }

// what a thing is made of decides how it sounds when hit and whether it burns
const MAT_RX = [
  [/hay|bale|dummy/i, 'hay'],
  [/tent/i, 'cloth'],
  [/snowman$/i, 'snow'], [/inflatable/i, 'plastic'],
  [/cooler|hockey net|porta|bumper car|trash can|spuddy|mascot/i, 'plastic'],
  [/vending|coin viewer|bus shelter/i, 'glass'],
  [/gull|crab|saguaro/i, 'soft'],
  [/barrier|jersey|statue/i, 'stone'],
  [/pallet|bench|picnic|fence|phone pole|ice shack|crate|leaderboard|carousel|railing|pine|christmas tree|salty/i, 'wood'],
];
export function matFor(name) { for (const [rx, m] of MAT_RX) if (rx.test(name)) return m; return 'metal'; }
const FLAM = { wood: 26, hay: 13, plastic: 15, cloth: 10 };
const CHAR = new THREE.Color('#17120e');
const FIERY = { fire: 1, blast: 1, gun: 1, ram: 1 }; // causes that can set a damaged car alight ('ram' is a train, not a truck)
const SMOKE = { wood: .1, hay: .16, plastic: .03, cloth: .08, metal: .05 };

const LIGHT = 32; // game.js LIGHT: props a truck shoves aside
// Move a knocked-loose body's centre of mass from its foot to the middle of its shapes (the picture is offset to match,
// d.off in game.js). Returns its half sizes and heading.
function settleCentre(g, b) {
  let lo = 1e9, hi = -1e9, hx = 0, hz = 0;
  b.shapes.forEach((s, i) => { const h = s.halfExtents, o = b.shapeOffsets[i]; if (!h) return; lo = Math.min(lo, o.y - h.y); hi = Math.max(hi, o.y + h.y); hx = Math.max(hx, Math.abs(o.x) + h.x); hz = Math.max(hz, Math.abs(o.z) + h.z); });
  if (hi < lo) return null;
  const mid = (lo + hi) / 2, d = g.dyn.find(d => d.body === b), f = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)); if (!d) return null;
  for (const o of b.shapeOffsets) o.y -= mid;
  b.position.vadd(b.quaternion.vmult(new CANNON.Vec3(0, mid, 0)), b.position); b.previousPosition.copy(b.position); b.interpolatedPosition.copy(b.position);
  d.off = (d.off || 0) + mid; b.updateBoundingRadius(); b.updateMassProperties(); b.aabbNeedsUpdate = true;
  return { h: (hi - lo) / 2, hx, hz, yaw: Math.atan2(f.x, f.z) };
}
export class Breakable {
  constructor(game, o) {
    Object.assign(this, { game, hp: 100, points: 0, deform: [], explosive: 0, burn: false, size: 1, dentScale: 1, name: 'Thing', toughness: 1 }, o);
    bake(this.obj, { keep: o.keep || [] }); // fewer draw calls; parts that come off are kept whole
    this.max = this.hp; this.broken = false; this.burning = false; this.cool = new Map(); this.mass = o.body?.mass || o.release?.mass || 0;
    this.mat = o.mat || matFor(this.name); this.tree = o.tree ?? /\btree\b|pine/i.test(this.name); this.flammable = !this.explosive && (o.flammable ?? (FLAM[this.mat] != null)); this.heat = 0; this.char = 0;
    if (this.flammable) this.burn = true;
    // a wooden sign (a board with painted words on posts) splinters apart when a truck hits it at speed instead of tipping
    if (this.splinters == null) { // signs and boards only: a board-sized face with a painted map (baked planes lose their type, so go by size)
      let face = false; this.obj.traverse(m => { if (!m.isMesh || !m.material) return; const mm = Array.isArray(m.material) ? m.material : [m.material]; if (mm.some(x => x.map)) face = true; });
      this.splinters = !!this.release && this.mat === 'wood' && !this.tree && face && /sign|board|menu/i.test(this.name);
    }
    this.rayMeshes = []; this.obj.traverse(m => { if (m.isMesh && !m.userData.outline) { m.userData.breakable = this; this.rayMeshes.push(m); } });
    if (this.body) { this.body.userData = { ...(this.body.userData || {}), breakable: this }; this.body.addEventListener('collide', e => this.onCollide(e)); }
    game.breakables.push(this);
    // how far from center() the thing reaches, for cheap "could this ray hit it" checks
    const bb = new THREE.Box3().setFromObject(this.obj), bc = bb.getCenter(V(0, 0, 0)); this.radius = bb.getSize(V(0, 0, 0)).length() / 2 + bc.distanceTo(this.center());
  }
  center() { return this.obj.localToWorld((this.centerOff || V(0, 0, 0)).clone()); }
  push(at, dir, imp) {
    const b = this.body; if (!b || b.type !== CANNON.Body.DYNAMIC) return;
    b.wakeUp(); b.applyImpulse(new CANNON.Vec3(dir.x * imp, dir.y * imp + imp * .2, dir.z * imp), new CANNON.Vec3(at.x - b.position.x, at.y - b.position.y, at.z - b.position.z));
  }
  onCollide(e) {
    const other = e.body, c = e.contact, now = this.game.time;
    const v = Math.abs(c.getImpactVelocityAlongNormal());
    // a thin post (a drive-in speaker, a mailbox) goes over at a touch: even a crawling truck doesn't notice it. (One that's only
    // leaned on: pressed, below)
    if (this.release && this.release.mass <= 60 && this.body.type === CANNON.Body.STATIC && v > .4 && v <= 3 && other.collisionFilterGroup === 4) { this.letGo(other, { v: other.velocity.clone(), w: other.angularVelocity.clone() }); return; }
    // fragile things (barrels, coolers, carts, hydrants) burst the moment a truck hits them instead of stopping it
    if (this.fragile && !this.broken && other.collisionFilterGroup === 4 && Math.max(v, Math.hypot(other.velocity.x, other.velocity.z)) > this.fragile) {
      this.fragileBy = other; this.fragileV = other.velocity.clone(); this.hp = 0; // fragileV: the truck's speed going in, before the solver took any off
      queueMicrotask(() => this.smash()); return;
    }
    // a truck ramming a parked car: the car takes the hit and gets shoved aside, the truck keeps most of its speed
    // (Game.settleRams fixes the velocities up after the solver has run). Pinned against a wall it gives way: pressed, below
    if (this.ram && !this.broken && other.collisionFilterGroup === 4 && other.userData?.truck && v > 2) {
      const hs = Math.hypot(other.velocity.x, other.velocity.z), k = 'r' + other.id;
      // pinned: the car is jammed against a wall or the next car and the truck is just leaning on it. After half a
      // second it gives way: tips up and rolls off over the side, and the truck drives on
      if (hs > 4 && (this.cool.get(k) || 0) <= now) { this.cool.set(k, now + .1); this.game.rams?.push({ br: this, tb: other, v: other.velocity.clone(), w: other.angularVelocity.clone(), hs }); }
    }
    if (v < 2.5) return;
    // a truck that's on fire hands it on to whatever it hits
    const ot = other.userData?.truck; if (ot && ot.burnT > 0 && !this.burning && !this.burntOut && (this.flammable || (this.burn && this.explosive))) { this.heat = 99; queueMicrotask(() => this.ignite()); }
    if (other.userData?.isFloor && v < 7) return;
    if ((this.cool.get(other.id) || 0) > now) return; this.cool.set(other.id, now + .15);
    const om = other.userData?.mass ?? other.mass;
    const massF = om === 0 ? .5 : Math.min(2, om / Math.max(30, this.mass || 400));
    const sev = Math.min(2.5, (v - 2.5) / 6 * Math.min(1.5, massF));
    const isI = c.bi === this.body, n = new THREE.Vector3(c.ni.x, c.ni.y, c.ni.z), dir = isI ? n.negate() : n;
    const b = isI ? c.bi : c.bj, r = isI ? c.ri : c.rj, at = V(b.position.x + r.x, b.position.y + r.y, b.position.z + r.z);
    this.hit(at, dir, sev * 30 / this.toughness, sev, 'crash');
    if (this.release && this.body.type === CANNON.Body.STATIC && v > 3 && (om > 150 || om === 0)) this.letGo(other, other.collisionFilterGroup === 4 ? { v: other.velocity.clone(), w: other.angularVelocity.clone() } : null);
  }
  // A truck is leaning on it, throttle on, going nowhere (Game.pressProps, every step: cannon's 'collide' only fires on first
  // touch, so counting those left a truck parked against a post for good). After a moment a post or a sign goes over, and a
  // car jammed against a wall or the next car tips up and rolls off over the side.
  pressed(tb, dt) {
    const now = this.game.time; this.pressAcc = now - (this.pressLast ?? -9) < .15 ? (this.pressAcc || 0) + dt : 0; this.pressLast = now;
    if (this.release && this.body.type === CANNON.Body.STATIC) { if (this.pressAcc > .18) { this.pressAcc = 0; this.letGo(tb); } }
    else if (this.ram && !this.broken && this.pressAcc > .5) { this.pressAcc = 0; this.game.rams?.push({ br: this, tb, pinned: true }); }
  }
  hit(at, dir, dmg, sev, cause) {
    const ds = this.dentScale, r = Math.min(1.6, .45 + sev * .5) * ds, d = Math.min(.45, .06 + sev * .22) * ds;
    if (sev > .05) for (const m of this.deform) dentWorld(m, at, dir, r, d, cause === 'blast' ? 1 : .6);
    if (cause !== 'fire' && cause !== 'gun') this.onHit?.(sev, at, dir, cause);
    if (cause === 'gun') { if (Math.random() < .5) sfx.hitMat(this.mat, at); }
    else if (cause !== 'fire' && cause !== 'blast' && sev > .2) {
      if (this.mat === 'metal' && this.deform.length) { if (sev > .3) sfx.metalHit(Math.min(1.3, sev * .6), at, { against: 'metal', heavy: Math.min(2, (this.mass || 200) / 300), key: 'mh-prop' }); }
      else if (this.tree) sfx.treeHit(at, Math.min(1.2, sev * .7), Math.max(.5, Math.min(1.3, (this.mass || 300) / 300)));
      else sfx.impact(this.mat, Math.min(1.2, sev * .7), at);
    }
    // heat: flamethrowers and blasts set flammable things alight, and they stay lit
    if (this.flammable && !this.burning && !this.burntOut) {
      if (at && !this.heatFrom) this.heatFrom = at.clone?.() || null;
      if (cause === 'fire') this.heat += dmg * .4 + .6;
      else if (cause === 'blast' && Math.random() < .35 + sev * .4) this.heat = 99;
      if (this.heat > 5) this.ignite();
    }
    if (this.broken) return;
    this.hp -= dmg; this.lastCause = cause;
    // a beaten-up car or drum only catches when fire is involved: flames, a blast, a hail of bullets, a train. A plain
    // ram dents it and breaks the glass but doesn't light it (Pat: "it would be damaged but not on fire").
    // Flammable things (wood, hay, cloth) never light from damage at all, only from heat (above).
    if (this.burn && this.explosive && !this.burning && this.hp < this.max * .5 && (FIERY[cause] || this.ramBlast)) this.ignite();
    if (this.hp <= 0) queueMicrotask(() => this.smash());
  }
  letGo(other, pre = null) {
    queueMicrotask(() => {
      const b = this.body; if (b.type !== CANNON.Body.STATIC) return;
      if (this.splinters && pre && Math.hypot(pre.v.x, pre.v.z) > 5.5) { // fast enough to go through it: it bursts into planks
        other.velocity.set(pre.v.x * .9, Math.min(pre.v.y, other.velocity.y), pre.v.z * .9); other.angularVelocity.copy(pre.w);
        return shatterWood(this.game, this, pre.v);
      }
      // the post was a wall for the frame it got hit in, which stopped the truck dead. Hand back most of the speed
      // the truck had going in: it ploughs on through, the post goes over in front of it.
      const keep = this.release.keep ?? 1 - Math.min(.15, this.release.mass / 800); // a speaker post hardly costs you anything
      if (pre) { other.velocity.set(pre.v.x * keep, Math.min(pre.v.y, other.velocity.y), pre.v.z * keep); other.angularVelocity.copy(pre.w); }
      if (this.fall) { this.score(); return this.fall(other, pre); } // it has its own way of coming down (chain-link)
      b.type = CANNON.Body.DYNAMIC; b.mass = this.release.mass; b.updateMassProperties(); b.wakeUp();
      if (this.game.terrainBody && b.mass >= 200) this.game.heavyProps?.push(b); // on hills: keep it out of the ground (Game.settleHeavy)
      const ov = pre?.v || other?.velocity;
      // Its weight is halfway up it, not down at its foot: with the centre at ground level a wide thing (a snowmobile, a
      // goal, a kiosk) sat back down on its base and stood there while the truck drove through it.
      const S = this.ownCentre ? null : settleCentre(this.game, b);
      // tip it over the way the truck was going (a 140 kg pole a truck is still leaning on would otherwise pin it)
      const hs = ov ? Math.hypot(ov.x, ov.z) : 0;
      let k = Math.min(3.2, 1.2 + hs * .12), up = 1.5;
      if (S && hs > .5) { // room to turn: its leading bottom edge must not dig straight into the ground and stop it dead
        const c = Math.cos(S.yaw), s = Math.sin(S.yaw), a = Math.abs((ov.x * c - ov.z * s) / hs) * S.hx + Math.abs((ov.x * s + ov.z * c) / hs) * S.hz;
        k = Math.min(k, 3.6 / Math.max(.5, a)); up = Math.min(4.6, Math.max(1.5, a * k + .6)); b.position.y += .05;
      }
      // light ones fly on ahead of the bumper; heavy ones are left behind, thrown off to whichever side of the nose they were on, so the truck
      // isn't driving through them all the way down
      const go = b.mass <= 100 ? 1.2 : .6 * Math.min(1, 1100 / (600 + b.mass)), off = hs > .5 && other ? Math.sign((b.position.x - other.position.x) * ov.z - (b.position.z - other.position.z) * ov.x) || 1 : 0, sv = off * Math.min(6, 1.5 + hs * .3) / (hs || 1);
      if (ov) b.velocity.set(ov.x * go + ov.z * sv, up, ov.z * go - ov.x * sv); else b.velocity.set(0, 1, 0);
      if (hs > .5) { b.angularVelocity.set(ov.z / hs * k + rnd(-.3, .3), rnd(-.5, .5), -ov.x / hs * k + rnd(-.3, .3)); }
      else b.angularVelocity.set(rnd(-2, 2), 0, rnd(-2, 2));
      // once it's going over it stops catching trucks: no riding along on a bumper, no getting wedged on one lying
      // in the road. The wheels still roll over it (their rays see it) for a little bump.
      if (other?.collisionFilterGroup === 4) b.collisionFilterMask &= ~4;
      else this.game.after ? this.game.after(.4, () => { b.collisionFilterMask &= ~4; }) : (b.collisionFilterMask &= ~4);
      if (S && b.mass <= 600) this.game.after?.(S.h < 1.1 ? .4 : .9, () => { if (b.world && !this.burntOut && !this.game.punts.includes(b)) this.game.punts.push(b); }); // what's lying in the road stays soft (nothing to wedge on), but gets kicked out of the way (Game.puntProps)
      if (S && S.h < 1.1 && b.mass <= 300) this.solidAgain(1.4); // low things aren't ghosts for good: the next truck knocks them on
      this.onRelease?.(this); this.score();
    });
  }
  score() { if (this.points && !this.scored) { this.scored = true; this.game.addScore(this.points, this.name, this.center()); } }
  // a knocked-loose low prop goes back to being hittable, as a light prop trucks shove aside, once no truck is on top of it
  solidAgain(sec) {
    this.game.after?.(sec, () => {
      const b = this.body; if (!b.world || this.burntOut) return;
      if (this.game.trucks.some(t => t.body.position.distanceTo(b.position) < 4.5)) return this.solidAgain(.5);
      b.collisionFilterGroup = LIGHT; b.collisionFilterMask |= 4; if (!this.game.punts.includes(b)) this.game.punts.push(b);
    });
  }
  ignite() {
    if (this.burning || this.burntOut) return;
    this.burning = true; this.lit = true; this.burnT0 = this.burnT = this.explosive ? rnd(2.2, 4) : this.flammable ? (this.burnTime || FLAM[this.mat] || 14) * rnd(.85, 1.15) : (this.burnTime || 14);
    this.spreadT = rnd(1, 2); this.charMats(); sfx.hiss(this.center()); sfx.flame(this.center());
  }
  // give this thing its own copy of its materials so it can blacken without blackening every other bench in the level
  charMats() {
    if (this.charList) return; this.charList = [];
    this.obj.traverse(m => {
      if (!m.isMesh || m.userData.outline || !m.material?.color) return;
      m.material = m.material.clone(); this.charList.push({ m: m.material, c0: m.material.color.clone(), e: !!m.material.emissive });
    });
  }
  setChar(k, glow) {
    this.char = k;
    for (const it of this.charList || []) { it.m.color.copy(it.c0).lerp(CHAR, k); if (it.e) it.m.emissive.setRGB(glow * .9, glow * .32, glow * .06); }
  }
  scorch(p, r, a) { for (const m of this.deform) scorchWorld(m, p, r, a); }
  smash() {
    if (this.broken) return; this.broken = true; this.hp = 0;
    if (this.points && !this.scored) { this.scored = true; this.game.addScore(this.points, this.name, this.center()); }
    const c = this.center();
    // something explosive only goes up if fire got to it (or it's the kind that does: a red fuel drum, propane).
    // Rammed to bits it just dies: onDud (a car breaks its glass and steams).
    if (this.explosive && !(this.lit || this.ramBlast || FIERY[this.lastCause])) { this.explosive = 0; this.onDud?.(this); }
    if (this.explosive) {
      this.scorch(c, 4, .9); if (this.deform.length && this.linger) this.gutted(c);
      this.game.blastAt(c, this.explosive, this);
      if (this.linger) { this.burning = true; this.explosive = 0; this.burnT = this.linger; } else this.burning = false;
    }
    this.onBreak?.(this);
  }
  // what a fuel fire leaves of a car: roof down, sides blown out of true, everything the colour of soot
  gutted(c) {
    const up = V(0, 1, 0).applyQuaternion(this.obj.getWorldQuaternion(new THREE.Quaternion())), R = this.radius;
    dentTogether(() => { for (const m of this.deform) {
      dentWorld(m, c.clone().addScaledVector(up, .65), up.clone().negate(), 1.3, .34, 1);
      for (let i = 0; i < 4; i++) { const d = V(rnd(-1, 1), rnd(-.1, .3), rnd(-1, 1)).normalize(); dentWorld(m, c.clone().addScaledVector(d, R * .55), d.clone().negate(), rnd(.7, 1), rnd(.14, .26), 1); }
    } });
    this.charMats(); this.setChar(.86, 0);
  }
  update(dt) {
    if (this.smolderT > 0) return this.smolder(dt);
    if (!this.burning) return;
    const g = this.game, fx = g.fx;
    const big = (this.fireSize || Math.max(.7, Math.min(2.2, this.radius * .55))) * (this.flammable ? .6 + .6 * Math.min(1, (this.burnT0 - this.burnT) / 4) : 1);
    let top = this.center().add(this.fireOff || V(0, this.flammable ? this.radius * .25 : .6, 0));
    const run = this.flammable && this.burnRun();
    if (run) top = this.crawl(run, big, dt); // a long thing (a fence section, a bench) burns from one end to the other
    else fx.fireAt(top, big, dt, SMOKE[this.mat] ?? .06, this.flammable ? .35 + this.radius * .12 : .3);
    if (Math.random() < dt * 1.2) sfx.crackle(top, big);
    if (this.explosive && this.deform.length) this.setChar(Math.max(this.char, .5 * (1 - this.burnT / this.burnT0)), 0); // the paint cooks while it burns
    if (this.flammable) {
      const k = 1 - this.burnT / this.burnT0; this.setChar(Math.min(1, k * 1.4), (.25 + .25 * Math.sin(g.time * 9 + this.radius * 7)) * Math.min(1, k * 3));
      this.hp -= dt * this.max / this.burnT0 * .6;
      // fire spreads to anything flammable close by
      if ((this.spreadT -= dt) <= 0 && (g.burningN || 0) < 16) {
        this.spreadT = rnd(.8, 1.6); const r = 2.2 + this.radius * .6;
        for (const b of g.breakables) {
          if (b === this || !b.flammable || b.burning || b.burntOut || b.broken) continue;
          const d = b.center().distanceTo(top); if (d > r + b.radius * .5) continue;
          b.heat += 2.2 * (1 - d / (r + b.radius)) + .4; if (b.heat > 5) { b.heatFrom = top.clone(); b.ignite(); }
        }
      }
    }
    for (const t of g.trucks) { if (!t.dead && t.center().distanceTo(top) < 1.6 + big) { t.damage(dt * 6, 'Fire'); if (Math.random() < dt) t.ignite(); } }
    if ((this.burnT -= dt) <= 0) {
      this.burning = false;
      if (this.explosive) this.smash(); else if (this.flammable) this.burnDown();
      else if (this.charList) this.setChar(this.char, 0);
    }
  }
  // Pat's note (2026-12-20): a row of fence sections all burning as one even ball each "looks like a computer told each
  // piece to be on fire". A long flammable thing now catches at the end nearest whatever lit it and the fire crawls
  // along it: flames along the burnt stretch, tallest just behind the front, dying back to embers where it started,
  // each lick a little different. Fire spreads on from the front, so a fence line burns along like a fuse.
  burnRun() {
    if (this._run !== undefined) return this._run;
    const o = this.obj, q = o.quaternion.clone(); o.quaternion.identity(); o.updateMatrixWorld(true);
    const box = new THREE.Box3(); o.traverse(m => { if (m.isMesh && !m.userData.outline) box.expandByObject(m); });
    o.quaternion.copy(q); o.updateMatrixWorld(true);
    if (box.isEmpty()) return (this._run = null);
    const sz = box.getSize(V(0, 0, 0)), alongX = sz.x >= sz.z, L = Math.max(sz.x, sz.z), w = Math.min(sz.x, sz.z);
    if (L < 2.4 || L < w * 2) return (this._run = null);
    const mid = o.worldToLocal(box.getCenter(V(0, 0, 0)));
    return (this._run = { L, axis: alongX ? V(1, 0, 0) : V(0, 0, 1), mid, y: sz.y * .45, seed: Math.random() * 10, n: Math.max(2, Math.min(5, Math.ceil(L / 1.1))) });
  }
  crawl(run, big, dt) {
    const g = this.game, fx = g.fx, o = this.obj, ax = run.axis.clone().applyQuaternion(o.quaternion);
    const c = o.localToWorld(run.mid.clone()); c.y += run.y;
    if (run.dir == null) { const from = this.heatFrom; run.dir = from ? (from.clone().sub(c).dot(ax) > 0 ? -1 : 1) : (Math.random() < .5 ? 1 : -1); } // start at the end nearest the heat
    const age = this.burnT0 - this.burnT, speed = run.L / Math.max(2, this.burnT0 * .45), front = Math.min(run.L, age * speed);
    const life = Math.max(3, this.burnT0 * .6), smoke = SMOKE[this.mat] ?? .06;
    let lead = null;
    for (let i = 0; i < run.n; i++) {
      const s = (i + .5) / run.n * run.L; if (s > front) break; // not reached yet
      const t = (front - s) / speed + (front >= run.L ? age - run.L / speed : 0), k = t < 1.5 ? t / 1.5 : t > life ? Math.max(0, 1 - (t - life) / 3) : 1; // grows in, burns, dies back
      const flick = .75 + .35 * Math.sin(g.time * (3 + i) + run.seed + i * 2.3) * Math.sin(g.time * 1.7 + i);
      const size = big * .62 * k * flick; if (size < .08) { if (Math.random() < dt * 2) fx.emit('ember', c.clone().addScaledVector(ax, run.dir * (s - run.L / 2)), { vel: V(rnd(-.4, .4), rnd(1, 2), rnd(-.4, .4)), size: .1, grow: .03, life: 1.2 }); continue; }
      const p = c.clone().addScaledVector(ax, run.dir * (s - run.L / 2) + rnd(-.15, .15));
      fx.fireAt(p, size, dt, smoke, .25 + size * .15); lead = p;
    }
    // the flame front itself: a fresh lick right where it's catching
    if (front < run.L) { const p = c.clone().addScaledVector(ax, run.dir * (front - run.L / 2)); fx.fireAt(p, big * .35 * (.7 + Math.random() * .5), dt, smoke, .2); lead = p; }
    return lead || c;
  }
  // it's done: what's left caves in, goes black and smoulders for a while
  burnDown() {
    const g = this.game; this.burntOut = true; this.setChar(1, .35);
    if (!this.broken) { this.broken = true; this.hp = 0; if (this.points && !this.scored) { this.scored = true; g.addScore(this.points, this.name + ' (burned down)', this.center()); } this.onBreak?.(this); }
    if (this.body) {
      g.W.removeBody(this.body); const i = g.dyn.findIndex(d => d.body === this.body); if (i >= 0) g.dyn.splice(i, 1);
    }
    sfx.collapse(this.mat, this.center());
    const c = this.center(); g.fx.fireAt(c, 1.6, .25, .1, .6);
    for (let i = 0; i < 10; i++) g.fx.emit('ember', c.clone().add(V(rnd(-.5, .5), rnd(0, 1), rnd(-.5, .5))), { vel: V(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)), size: .14, grow: .04, life: rnd(1, 2) });
    this.sy0 = this.obj.scale.y; this.y0 = this.obj.position.y; this.fallT = 0; this.smolderT = 22 + rnd(0, 8);
  }
  smolder(dt) {
    const fx = this.game.fx;
    if (this.fallT < 1.3) {
      this.fallT += dt; const k = Math.min(1, this.fallT / 1.3), e = k * k;
      this.obj.scale.y = this.sy0 * (1 - .72 * e); this.obj.position.y = this.y0 - this.radius * .35 * e;
      this.obj.rotation.z += dt * .15 * (1 - k);
    }
    this.smolderT -= dt; const k = Math.min(1, this.smolderT / 10), c = this.center();
    this.setChar(1, (.1 + .12 * Math.sin(this.game.time * 3 + this.radius)) * k);
    if (Math.random() < dt * 4 * (.3 + k)) fx.emit('smoke', c.clone().add(V(rnd(-.4, .4) * this.radius, .3, rnd(-.4, .4) * this.radius)), { vel: V(rnd(-.3, .3), 1.4, rnd(-.3, .3)), size: .5, grow: 2.6, life: 3.5, shade: .22 });
    if (k > .3 && Math.random() < dt * 1.5) fx.emit('ember', c.clone().add(V(rnd(-.5, .5) * this.radius, .2, rnd(-.5, .5) * this.radius)), { vel: V(rnd(-.5, .5), rnd(1, 2.5), rnd(-.5, .5)), size: .09, grow: .02, life: 1.2 });
    if (k > .5 && Math.random() < dt * .8) fx.emit('tongue', c.clone().add(V(rnd(-.3, .3) * this.radius, 0, rnd(-.3, .3) * this.radius)), { vel: V(0, 1.2, 0), size: .45, grow: .1, life: .5 });
  }
}

// ---------- small stuff ----------
export function oilDrum(g, x, z, o = {}) {
  const kind = o.kind || (Math.random() < .6 ? 'fuel' : 'oil');
  const label = { fuel: ['#b4261d', 'FLAMMABLE', '#ffd84a'], oil: ['#e0a72a', 'MOTOR OIL', '#2a1a10'], water: ['#2f6fb0', 'NON-POTABLE', '#fff'] }[kind];
  const t = tex('drum' + kind, 128, 192, (c, w, h) => {
    c.fillStyle = label[0]; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, h * .3, w, 5); c.fillRect(0, h * .7, w, 5);
    c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(w * .1, h * .4, w * .8, h * .2); stencil(c, label[1], w / 2, h * .5, 16, label[0] === '#e0a72a' ? '#2a1a10' : label[0]);
    if (kind === 'fuel') { c.fillStyle = label[2]; c.beginPath(); c.moveTo(w / 2, h * .1); c.lineTo(w / 2 + 16, h * .24); c.lineTo(w / 2 - 16, h * .24); c.fill(); }
    rust(c, w, h, 14); grime(c, w, h, 200);
  });
  const grp = new THREE.Group(); grp.position.set(x, .6, z);
  const body = deformable(new THREE.Mesh(new Cyl(.42, .42, 1.2, 18, 6), toon('#fff', { map: t, vc: true })), true);
  grp.add(body);
  for (const y of [-.58, .58]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.42, .03, 6, 18).rotateX(Math.PI / 2), toon('#333')); r.position.y = y; grp.add(r); }
  const b = new CANNON.Body({ mass: 60, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.42, .42, 1.2, 12)); b.position.set(x, .6, z); b.allowSleep = true;
  g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, deform: [body], hp: 45, name: kind === 'water' ? 'Water drum' : 'Oil drum', points: 50, size: .7,
    burn: kind !== 'water', explosive: kind === 'fuel' ? 1 : kind === 'oil' ? .8 : 0, ramBlast: kind === 'fuel', fireOff: V(0, .7, 0) });
}
export function propaneTank(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, .75, z);
  const t = tex('propane', 128, 128, (c, w, h) => { c.fillStyle = '#f2efe8'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8352a'; c.fillRect(0, h * .42, w, h * .16); stencil(c, 'PROPANE', w / 2, h * .5, 16, '#fff'); grime(c, w, h, 150); });
  const body = deformable(new THREE.Mesh(new THREE.CapsuleGeometry(.32, .8, 6, 16), toon('#fff', { map: t, vc: true })));
  const collar = new THREE.Mesh(new Cyl(.18, .22, .22, 14, 1, true), chrome()); collar.position.y = .78;
  const valve = new THREE.Mesh(new Cyl(.05, .05, .12), toon('#b08d2a')); valve.position.y = .78; grp.add(body, collar, valve);
  const b = new CANNON.Body({ mass: 35, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.32, .32, 1.44, 10)); b.position.set(x, .75, z);
  g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, deform: [body], hp: 32, name: 'Propane tank', points: 75, size: .8, burn: true, explosive: 1.25, ramBlast: true, fireOff: V(0, .9, 0) });
}
export function hydrant(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); g.add(grp);
  const red = toon('#d6312a'), top = new THREE.Group();
  const base = new THREE.Mesh(new Cyl(.24, .26, .12, 14), red); base.position.y = .06;
  const barrel = new THREE.Mesh(new Cyl(.17, .17, .55, 14), red); barrel.position.y = .4; addOutline(barrel, .015);
  const dome = new THREE.Mesh(new Ball(.19, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), red); dome.position.y = .67;
  const nut = new THREE.Mesh(new Cyl(.05, .05, .08, 5), chrome()); nut.position.y = .88;
  for (const s of [-1, 1]) { const nz = new THREE.Mesh(new Cyl(.07, .07, .16, 10).rotateZ(Math.PI / 2), red); nz.position.set(s * .2, .45, 0); const cap = new THREE.Mesh(new Cyl(.08, .08, .04, 6).rotateZ(Math.PI / 2), chrome()); cap.position.set(s * .29, .45, 0); top.add(nz, cap); }
  const front = new THREE.Mesh(new Cyl(.1, .1, .14, 12).rotateX(Math.PI / 2), red); front.position.set(0, .42, .2); top.add(barrel, dome, nut, front);
  grp.add(base, top); grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = g.solid(null, [[.22, .45, .22]], { pos: V(x, .45, z), quat: new THREE.Quaternion() });
  b.collisionResponse = false; // a hydrant doesn't stop a truck: it snaps off at the flange
  return new Breakable(g, { obj: grp, body: b, keep: [top], hp: 14, fragile: .8, name: 'Fire hydrant', points: 100, size: .5, centerOff: V(0, .4, 0),
    onBreak(br) {
      g.W.removeBody(b);
      // the top half flies off in the direction it was hit and the main lets go
      const by = br.fragileBy?.velocity, gy = grp.position.y;
      grp.remove(top); top.position.set(x, gy + .2, z); const tb = new CANNON.Body({ mass: 25, material: g.mats.debris });
      tb.addShape(new CANNON.Box(new CANNON.Vec3(.25, .3, .25)), new CANNON.Vec3(0, .45, 0)); tb.position.set(x, gy + .2, z);
      tb.velocity.set((by?.x || 0) * .5 + rnd(-2, 2), 9, (by?.z || 0) * .5 + rnd(-2, 2)); tb.angularVelocity.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); g.onDebris(top, tb);
      // a jagged flange and a stub of pipe where it broke
      const stub = new THREE.Mesh(new Cyl(.13, .15, .16, 12, 1, true), toon('#5a5a5a', { side: THREE.DoubleSide })); stub.position.y = .2; grp.add(stub);
      const fl = new THREE.Mesh(new Cyl(.2, .2, .04, 10), toon('#8a2a24')); fl.position.y = .13; grp.add(fl);
      g.fx.sparks(V(x, gy + .3, z), 10); sfx.clank(V(x, gy + .3, z));
      g.geyser(V(x, gy + .25, z), 28); g.say('Hydrant popped! Drive into the spray.');
    } });
}
const plankGeo = new Box(.12, .05, 1);
// a pane, a lamp lens or a globe letting go: glass shards spray out and tinkle down, with the shatter sound
export function glassBurst(g, at, n = 14, big = 1, dir) {
  for (let i = 0; i < n; i++) g.fx.chunk(at.clone().add(V(rnd(-.2, .2), rnd(-.1, .2), rnd(-.2, .2))), V(rnd(-3, 3) + (dir?.x || 0) * 3, rnd(.5, 4), rnd(-3, 3) + (dir?.z || 0) * 3), true);
  for (let i = 0; i < 4; i++) g.fx.emit('spark', at.clone(), { vel: V(rnd(-2, 2), rnd(0, 3), rnd(-2, 2)), size: .12, life: .25 });
  (sfx.shatter || sfx.glass)(at, big);
}
export function splinter(g, at, n, mat, len = 1.1, sz = 1) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(new Box(.14 * sz, .05 * sz, len * rnd(.5, 1)), mat); m.position.copy(at).add(V(rnd(-.4, .4), rnd(0, .6), rnd(-.4, .4))); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3));
    const b = new CANNON.Body({ mass: 3, material: g.mats.debris }); b.addShape(new CANNON.Box(new CANNON.Vec3(.07 * sz, .03 * sz, len * .3)));
    b.position.set(m.position.x, m.position.y, m.position.z); b.quaternion.set(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w);
    b.velocity.set(rnd(-6, 6), rnd(3, 8), rnd(-6, 6)); b.angularVelocity.set(rnd(-10, 10), rnd(-10, 10), rnd(-10, 10)); b.userData = { ignoreDamage: true };
    g.add(m); g.onDebris(m, b);
  }
  for (let i = 0; i < 8; i++) g.fx.emit('dust', at.clone(), { vel: V(rnd(-3, 3), rnd(1, 3), rnd(-3, 3)), size: .6, grow: 2, life: 1 });
  sfx.crunch(.5, at);
}
const crateKinds = {
  plain: { word: 'SR&F', give: null }, sauce: { word: 'HOT SAUCE', give: 'ammo' }, soda: { word: 'FRY-COLA', give: 'health' }, fragile: { word: 'FRAGILE', give: null },
};
export function crate(g, x, z, o = {}) {
  const k = o.kind || (Math.random() < .25 ? 'sauce' : Math.random() < .2 ? 'soda' : Math.random() < .5 ? 'fragile' : 'plain'), s = o.size || 1.1, y = o.y || 0;
  const t = tex('crate' + k, 128, 128, (c, w, h) => {
    c.fillStyle = '#b98a4e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(90,55,25,${rnd(.15, .35)})`; c.fillRect(0, i * w / 6, w, 2); }
    c.strokeStyle = '#6e4a22'; c.lineWidth = 10; c.strokeRect(5, 5, w - 10, h - 10); c.beginPath(); c.moveTo(8, 8); c.lineTo(w - 8, h - 8); c.stroke();
    stencil(c, crateKinds[k].word, w / 2, h / 2, k === 'sauce' || k === 'soda' ? 18 : 22, k === 'sauce' ? '#c0281c' : k === 'soda' ? '#1f6fb0' : 'rgba(30,20,10,.75)'); grime(c, w, h, 120);
  });
  const m = new THREE.Mesh(new Box(s, s, s), toon('#fff', { map: t })); m.castShadow = m.receiveShadow = true; addOutline(m, .02);
  m.position.set(x, y + s / 2, z); m.rotation.y = o.yaw ?? rnd(-.3, .3);
  const b = new CANNON.Body({ mass: 30 * s * s * s, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(s / 2, s / 2, s / 2)));
  b.position.set(x, y + s / 2, z); b.quaternion.setFromEuler(0, m.rotation.y, 0); b.allowSleep = true; const d = g.dynamic(m, b); b.sleep();
  return new Breakable(g, { obj: m, body: b, hp: 26 * s, name: k === 'sauce' ? 'Hot sauce crate' : k === 'soda' ? 'Soda crate' : 'Crate', points: 25, size: s * .7,
    onBreak() {
      g.S.remove(m); g.W.removeBody(b); g.dyn.splice(g.dyn.indexOf(d), 1);
      splinter(g, m.position, 7, toon('#b98a4e'), s); sfx.crunch(.6, m.position);
      const f = g.nearestFighter(m.position);
      if (f && crateKinds[k].give === 'ammo') { f.loadout.refill(.5); if (f.isPlayer) g.say('Hot sauce crate! Half a restock', 2.2, undefined, 3); }
      if (f && crateKinds[k].give === 'health') { f.truck.repair(12); if (f.isPlayer) g.say('Fry-Cola! +12', 2.2, undefined, 3); }
    } });
}
export function pallet(g, x, z, y = 0) {
  const grp = new THREE.Group(); grp.position.set(x, y + .08, z); grp.rotation.y = rnd(0, 3); const wood = toon('#a9814b');
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new Box(1.2, .03, .16), wood); p.position.set(0, .06, -.5 + i * .25); grp.add(p); }
  for (const zz of [-.5, 0, .5]) { const r = new THREE.Mesh(new Box(1.2, .1, .1), wood); r.position.z = zz; grp.add(r); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 15, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, .08, .6))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, grp.rotation.y, 0); g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 12, name: 'Pallet', points: 10, size: .7, onBreak() { g.S.remove(grp); g.W.removeBody(b); g.dyn = g.dyn.filter(d => d.body !== b); splinter(g, grp.position, 5, wood, 1.2, .9); } });
}
export function trashCan(g, x, z) {
  const t = tex('trash', 128, 128, (c, w, h) => { c.fillStyle = '#7d8a7f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) { c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(i * 13, 0, 4, h); } stencil(c, 'SLOPPY JCT', w / 2, h * .45, 14, '#f4efe4'); grime(c, w, h, 200, .2); });
  const grp = new THREE.Group(); grp.position.set(x, .5, z);
  const can = deformable(new THREE.Mesh(new Cyl(.34, .3, 1, 16, 5), toon('#fff', { map: t, vc: true })));
  const lid = new THREE.Mesh(new Cyl(.37, .37, .08, 16), toon('#6b766d')); lid.position.y = .54; const handle = new THREE.Mesh(new THREE.TorusGeometry(.08, .02, 6, 12, Math.PI), toon('#444')); handle.position.y = .58; lid.add(handle);
  grp.add(can, lid);
  const b = new CANNON.Body({ mass: 15, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.34, .3, 1, 10)); b.position.set(x, .5, z); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, deform: [can], keep: [lid], hp: 30, name: 'Trash can', points: 10, size: .5, toughness: .6,
    onBreak() { // lid pops off and garbage goes everywhere
      grp.remove(lid); lid.position.copy(grp.position).add(V(0, .6, 0)); const lb = new CANNON.Body({ mass: 2, material: g.mats.debris }); lb.addShape(new CANNON.Cylinder(.37, .37, .08, 8)); lb.position.copy(lid.position);
      lb.velocity.set(rnd(-4, 4), 7, rnd(-4, 4)); lb.angularVelocity.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)); lb.userData = { ignoreDamage: true }; g.add(lid); g.onDebris(lid, lb);
      for (let i = 0; i < 6; i++) g.fx.chunk(grp.position.clone().add(V(0, .5, 0)), V(rnd(-4, 4), rnd(3, 7), rnd(-4, 4)));
    } });
}
export function cone(g, x, z, y = 0) {
  const grp = new THREE.Group(); const c = new THREE.Mesh(new Cone(.22, .7, 16), toon('#ff6a1a')); c.position.y = .05; addOutline(c, .015);
  const band = new THREE.Mesh(new Cyl(.12, .15, .12, 16), toon('#f4efe4')); band.position.y = .05; const base = new THREE.Mesh(new Box(.5, .06, .5), toon('#222')); base.position.y = -.3;
  grp.add(c, band, base); grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 3, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.1, .24, .66, 8)); b.position.set(x, y + .34, z); b.allowSleep = true; g.dynamic(grp, b);
}
export function tireStack(g, x, z, n = 3) {
  const tm = toon('#1c1c1c'), geo = new THREE.TorusGeometry(.34, .16, 8, 18).rotateX(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, tm); m.castShadow = true; addOutline(m, .012);
    const b = new CANNON.Body({ mass: 10, material: g.mats.debris }); b.addShape(new CANNON.Cylinder(.5, .5, .32, 10)); b.position.set(x + rnd(-.05, .05), .16 + i * .33, z + rnd(-.05, .05)); b.allowSleep = true;
    g.dynamic(m, b); b.sleep();
  }
}
export function bench(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, .45, z); grp.rotation.y = yaw; const wood = toon('#9c6b3c'), iron = toon('#2b2b2b');
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new Box(2, .05, .14), wood); s.position.set(0, 0, -.18 + i * .18); grp.add(s); }
  for (let i = 0; i < 2; i++) { const s = new THREE.Mesh(new Box(2, .14, .04), wood); s.position.set(0, .3 + i * .18, -.3); s.rotation.x = -.15; grp.add(s); }
  for (const lx of [-.85, .85]) { const l = new THREE.Mesh(new Box(.06, .9, .6), iron); l.position.set(lx, -.05, -.05); grp.add(l); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 45, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1, .45, .35)), new CANNON.Vec3(0, 0, -.05)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 40, name: 'Bench', points: 20, size: 1, onBreak() { g.S.remove(grp); g.W.removeBody(b); g.dyn = g.dyn.filter(d => d.body !== b); splinter(g, grp.position, 5, wood, 2); } });
}
export function luggageCart(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, .45, z); grp.rotation.y = yaw;
  const deck = new THREE.Mesh(new Box(1.6, .1, 3), toon('#4a5560')); grp.add(deck);
  for (const [wx, wz] of [[-.7, -1.2], [.7, -1.2], [-.7, 1.2], [.7, 1.2]]) { const w = new THREE.Mesh(new Cyl(.22, .22, .12, 12).rotateZ(Math.PI / 2), toon('#111')); w.position.set(wx, -.22, wz); grp.add(w); }
  const bar = new THREE.Mesh(new THREE.TorusGeometry(.5, .03, 6, 12, Math.PI), chrome()); bar.position.set(0, .05, 1.5); grp.add(bar);
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 70, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.8, .2, 1.5))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); g.dynamic(grp, b);
  const colors = ['#d8352a', '#2f6fb0', '#e0a72a', '#57a05a', '#8c5cff', '#444'];
  for (let i = 0; i < 5; i++) { // suitcases with travel stickers
    const sw = rnd(.5, .8), sh = rnd(.25, .4), sd = rnd(.7, 1), col = colors[i % colors.length];
    const st = tex('case' + i, 64, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let k = 0; k < 3; k++) { c.fillStyle = ['#fff6e6', '#ffc928', '#7fd6ff'][k]; c.beginPath(); c.arc(rnd(10, 54), rnd(10, 54), rnd(5, 10), 0, 7); c.fill(); } c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, h / 2 - 2, w, 4); });
    const m = new THREE.Mesh(new Box(sw, sh, sd), toon('#fff', { map: st })); m.castShadow = true; addOutline(m, .012);
    const off = new THREE.Vector3(rnd(-.4, .4), .1 + sh / 2 + Math.floor(i / 2) * .4, -.9 + (i % 3) * .9).applyAxisAngle(V(0, 1, 0), yaw);
    const sb = new CANNON.Body({ mass: 12, material: g.mats.debris }); sb.addShape(new CANNON.Box(new CANNON.Vec3(sw / 2, sh / 2, sd / 2))); sb.position.set(x + off.x, .45 + off.y, z + off.z); sb.quaternion.setFromEuler(0, yaw + rnd(-.3, .3), 0); sb.allowSleep = true;
    g.dynamic(m, sb);
  }
}
// kind: 'cola' (Fry-Cola), 'snack' (the Munch-O-Mat: chips and candy on spirals behind glass)
export function vendingMachine(g, x, z, yaw = 0, kind = 'cola') {
  if (kind === 'snack') return snackMachine(g, x, z, yaw);
  const front = tex('vend', 256, 512, (c, w, h) => {
    c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.save(); c.translate(w * .5, h * .25); c.rotate(-.12); stencil(c, 'FRY-COLA', 0, 0, 46, '#fff'); c.restore();
    c.font = 'italic 700 20px Rubik, Arial'; c.textAlign = 'center'; c.fillStyle = '#ffd84a'; c.fillText('ice cold · extra fizzy', w / 2, h * .34);
    c.fillStyle = '#1a1a22'; c.fillRect(w * .08, h * .42, w * .6, h * .44);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { c.fillStyle = ['#c4161c', '#ffd84a', '#2f6fb0', '#57a05a'][(r + k) % 4]; c.fillRect(w * .11 + k * 36, h * .45 + r * 54, 26, 40); c.fillStyle = '#fff'; c.fillRect(w * .11 + k * 36, h * .45 + r * 54 + 42, 26, 6); }
    c.fillStyle = '#333'; c.fillRect(w * .72, h * .44, w * .2, h * .3); c.fillStyle = '#ccc'; for (let i = 0; i < 9; i++) c.fillRect(w * .74 + (i % 3) * 16, h * .47 + Math.floor(i / 3) * 18, 12, 12);
    c.fillStyle = '#111'; c.fillRect(w * .1, h * .9, w * .55, h * .06); grime(c, w, h, 250);
  });
  const glow = tex('vendGlow', 256, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#9aa'; c.fillRect(w * .08, h * .42, w * .6, h * .44); c.fillStyle = '#633'; c.fillRect(0, h * .1, w, h * .22); });
  const grp = new THREE.Group(); grp.position.set(x, 1.0, z); grp.rotation.y = yaw;
  const red = toon('#b3141a', { vc: true }), fm = toon('#fff', { map: front, emissiveMap: glow, emissive: '#ffffff', vc: true }); fm.userData.noBake = true;
  const box = deformable(new THREE.Mesh(new Box(1.1, 2, .9, 4, 8, 4), [red, red, red, red, fm, red]));
  grp.add(box);
  const b = new CANNON.Body({ mass: 230, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.55, 1, .45))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [box], hp: 90, name: 'Vending machine', points: 120, size: 1.1,
    onBreak() {
      fm.emissive.set('#000'); g.fx.sparks(grp.position.clone().add(V(0, .5, 0)), 20); sfx.crunch(1, grp.position); glassBurst(g, grp.localToWorld(V(0, .1, .5)), 10, .7);
      const cg = new Cyl(.06, .06, .2, 8);
      for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(cg, toon(['#c4161c', '#ffd84a', '#2f6fb0'][i % 3])); m.position.copy(grp.position).add(V(rnd(-.3, .3), rnd(-.5, .5), .5)); const cb = new CANNON.Body({ mass: .4, material: g.mats.debris }); cb.addShape(new CANNON.Cylinder(.06, .06, .2, 6)); cb.position.copy(m.position); cb.velocity.set(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)); cb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, cb); }
    } });
}
function snackMachine(g, x, z, yaw) {
  const bags = ['#e8b020', '#c4161c', '#2f8a4a', '#2f6fb0', '#8a3ac4', '#ff7a1a', '#f4ecd2'];
  const front = tex('vendSnack', 256, 512, (c, w, h) => {
    c.fillStyle = '#1f4a8a'; c.fillRect(0, 0, w, h); stencil(c, 'MUNCH-O-MAT', w / 2, h * .07, 30, '#ffd84a');
    c.fillStyle = '#0e1622'; c.fillRect(w * .06, h * .13, w * .64, h * .72); // the window
    for (let r = 0; r < 5; r++) for (let k = 0; k < 4; k++) { // a bag on a spiral in every slot
      const bx = w * .09 + k * 39, by = h * .16 + r * 72, col = bags[(r * 4 + k * 3) % bags.length];
      c.strokeStyle = '#8a929a'; c.lineWidth = 2; for (let s = 0; s < 4; s++) { c.beginPath(); c.ellipse(bx + 16, by + 58, 15, 4, 0, 0, Math.PI); c.stroke(); }
      c.fillStyle = col; c.beginPath(); c.moveTo(bx + 4, by + 8); c.lineTo(bx + 30, by + 6); c.lineTo(bx + 32, by + 52); c.lineTo(bx + 2, by + 54); c.fill();
      c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(bx + 8, by + 22, 18, 10);
      c.fillStyle = '#ffd84a'; c.font = '700 10px Rubik, Arial'; c.textAlign = 'center'; c.fillText(String.fromCharCode(65 + r) + (k + 1), bx + 16, by + 66);
    }
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(w * .1, h * .13); c.lineTo(w * .3, h * .13); c.lineTo(w * .12, h * .85); c.lineTo(w * .06, h * .85); c.fill(); // glare
    c.fillStyle = '#222'; c.fillRect(w * .74, h * .16, w * .2, h * .34); c.fillStyle = '#4af07a'; c.fillRect(w * .76, h * .18, w * .16, h * .05); c.fillStyle = '#111'; c.font = '700 13px "Courier New"'; c.textAlign = 'center'; c.fillText('$1.25', w * .84, h * .21);
    c.fillStyle = '#bbb'; for (let i = 0; i < 12; i++) c.fillRect(w * .76 + (i % 3) * 15, h * .26 + Math.floor(i / 3) * 18, 11, 12);
    c.fillStyle = '#ffd84a'; c.font = '900 12px Rubik'; c.fillText('EXACT', w * .84, h * .56); c.fillText('CHANGE', w * .84, h * .59); c.fillText('(LOL)', w * .84, h * .62);
    c.fillStyle = '#111'; c.fillRect(w * .08, h * .88, w * .6, h * .08); grime(c, w, h, 250);
  });
  const glow = tex('vendSnackGlow', 256, 512, (c, w, h) => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a8a9a'; c.fillRect(w * .06, h * .13, w * .64, h * .72); c.fillStyle = '#6a5a1a'; c.fillRect(0, 0, w, h * .12); });
  const grp = new THREE.Group(); grp.position.set(x, 1.0, z); grp.rotation.y = yaw;
  const blue = toon('#1f4a8a', { vc: true }), fm = toon('#fff', { map: front, emissiveMap: glow, emissive: '#ffffff', vc: true }); fm.userData.noBake = true;
  const box = deformable(new THREE.Mesh(new Box(1.1, 2, .9, 4, 8, 4), [blue, blue, blue, blue, fm, blue])); grp.add(box);
  const b = new CANNON.Body({ mass: 230, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.55, 1, .45))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [box], hp: 90, name: 'Snack machine', points: 120, size: 1.1,
    onBreak() {
      fm.emissive.set('#000'); g.fx.sparks(grp.position.clone().add(V(0, .5, 0)), 16); sfx.crunch(1, grp.position); glassBurst(g, grp.localToWorld(V(-.1, .2, .5)), 16, .8);
      const bg = new Box(.3, .4, .08);
      for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(bg, toon(bags[i % bags.length])); m.position.copy(grp.localToWorld(V(rnd(-.4, .2), rnd(-.4, .6), .55))); const cb = new CANNON.Body({ mass: .3, material: g.mats.debris, linearDamping: .4 }); cb.addShape(new CANNON.Box(new CANNON.Vec3(.15, .2, .04))); cb.position.copy(m.position); cb.velocity.set(rnd(-3, 3), rnd(2, 5), rnd(-3, 3)); cb.angularVelocity.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)); cb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, cb); }
      if (Math.random() < .5) g.say('B4 finally dropped.');
    } });
}
export function lampPost(g, x, z, yaw = 0, h = 7) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; g.add(grp);
  const pole = new THREE.Mesh(new Cyl(.09, .14, h, 10), toon('#3d3a40')); pole.position.y = h / 2; pole.castShadow = true;
  const arm = new THREE.Mesh(new Box(.08, .08, 1.4), toon('#3d3a40')); arm.position.set(0, h - .1, .6);
  const head = new THREE.Mesh(new Box(.4, .14, .6), toon('#2b2b2b')); head.position.set(0, h - .15, 1.25);
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd9a0').multiplyScalar(3) }); bulbMat.userData.noBake = true;
  const bulb = new THREE.Mesh(new Box(.3, .04, .45), bulbMat); bulb.position.set(0, h - .24, 1.25); grp.add(pole, arm, head, bulb);
  // a cheap pool of light on the ground (no real light: a level has dozens of these)
  const pool = new THREE.Mesh(POOL_GEO, poolMat()); const off = V(0, 0, 1.25).applyAxisAngle(V(0, 1, 0), yaw);
  pool.position.set(x + off.x, (g.heightAt?.(x + off.x, z + off.z) ?? 0) + .04, z + off.z); pool.scale.setScalar(h * .75); pool.renderOrder = 1; g.add(pool);
  const b = g.solid(null, [[.15, h / 2, .15, V(0, h / 2, 0)]], { pos: grp.position, quat: grp.quaternion });
  g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 999, name: 'Street light', points: 40, size: .4, centerOff: V(0, 1, 0), release: { mass: 140 },
    onRelease() {
      g.fx.sparks(grp.position.clone().add(V(0, h, 0)), 25); sfx.clank(grp.position);
      // the lamp head comes down with the pole and its lens bursts when it hits the ground
      let shattered = false; const smashHead = () => { if (shattered) return; shattered = true; grp.updateMatrixWorld(); const at = grp.localToWorld(V(0, h - .2, 1.25)); at.y = Math.max(at.y, (g.heightAt?.(at.x, at.z) ?? 0) + .3); bulb.visible = false; pool.visible = false; glassBurst(g, at, 22, 1); };
      const watch = () => { grp.updateMatrixWorld(); const at = grp.localToWorld(V(0, h - .2, 1.25)); if (at.y < (g.heightAt?.(at.x, at.z) ?? 0) + 1.2) smashHead(); else if (!shattered) g.after?.(.05, watch); };
      g.after?.(.15, watch); g.after?.(2.5, smashHead);
      // it flickers a few times on the way down, then it's dark
      let n = 0; const fl = () => { const on = n % 2 === 0 && n < 5 && bulb.visible; bulbMat.color.set(on ? '#ffd9a0' : '#222'); if (on) bulbMat.color.multiplyScalar(3); pool.visible = on; if (n === 2) g.fx.sparks(grp.position.clone().add(V(0, h * .8, 0)), 12); if (++n < 6) g.after?.(.07 + Math.random() * .12, fl); };
      fl();
    } });
}
const POOL_GEO = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2);
let POOL_MAT = null;
function poolMat() {
  if (POOL_MAT) return POOL_MAT;
  const t = paint(128, 128, (c, w, h) => { const gr = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); gr.addColorStop(0, 'rgba(255,214,150,.55)'); gr.addColorStop(.5, 'rgba(255,190,120,.2)'); gr.addColorStop(1, 'rgba(255,180,110,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h); });
  POOL_MAT = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 }); POOL_MAT.userData.noBake = true;
  return POOL_MAT;
}

// Puddles: standing water with a ragged edge, a damp dark margin on the ground around it, and the sky in it: the lot's own
// horizon-to-zenith colours, broken by a slow ripple, with the sun or moon as a glint. On High the reflection is the lot
// itself (the picture paint.js takes for truck bodywork). They throw a rooster tail off every tire that hits them.
const PUD_TEX = [], PUD = { pudT: { value: 0 } };
function puddleTex(seed) {
  return PUD_TEX[seed % 4] || (PUD_TEX[seed % 4] = paint(128, 128, (c, w, h) => { // a soft height map: the shader cuts the waterline and the damp margin out of it
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'lighter';
    const spot = (x, y, r, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.5, `rgba(255,255,255,${a * .6})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };
    spot(w / 2, h / 2, w * .46, .62); let a = seed * 1.7;
    for (let i = 0; i < 16; i++) { a += 2.4 + rnd(-.4, .4); const d = w * rnd(.1, .27), r = w * rnd(.07, .2); spot(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d * .85, r, rnd(.2, .42)); }
    c.globalCompositeOperation = 'source-over'; for (let i = 0; i < 26; i++) { const b = rnd(0, 6.3), d = w * rnd(.2, .42), r = rnd(4, 11), g = c.createRadialGradient(w / 2 + Math.cos(b) * d, h / 2 + Math.sin(b) * d, 0, w / 2 + Math.cos(b) * d, h / 2 + Math.sin(b) * d, r); g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }
  }));
}
function puddleMat(g, seed, silt) { // silt: brown water (a colour), which hides more of the sky
  const look = g.skyLook || {}, col = c => new THREE.Color(c), rip = { value: 0 }, lot = { value: 0 }, U = { pudSilt: { value: new THREE.Vector4(.012, .012, .014, 1) }, pudMap: { value: puddleTex(seed) }, pudRip: rip, pudLot: lot, pudUp: { value: col(look.top2 || '#4a5a70') }, pudLow: { value: col(look.mid || '#8a98a8') }, pudSun: { value: new THREE.Vector3(0, 1, 0) }, pudSunC: { value: col(look.bodyColor || '#ffffff').multiplyScalar(look.body === 'moon' ? .8 : look.body ? 2 : 0) } };
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }); m.userData.noBake = m.userData.noWear = true; const real = !!rich.build;
  if (silt) { const q = col(silt); U.pudSilt.value.set(q.r, q.g, q.b, .55); }
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, PUD); if (real) paintUniforms(sh);
    sh.vertexShader = 'varying vec2 vPud; varying vec3 vPudW;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPud = uv; vPudW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = `varying vec2 vPud; varying vec3 vPudW; uniform sampler2D pudMap; uniform vec4 pudSilt; uniform float pudRip, pudLot, pudT; uniform vec3 pudUp, pudLow, pudSun, pudSunC; ${real ? 'uniform samplerCube paintEnv;' : ''}\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `
      float pH = texture2D(pudMap, vPud).r + (sin(vPudW.x * 5.1 + sin(vPudW.z * 3.7) * 1.6) + sin(vPudW.z * 6.3 + vPudW.x * 2.1)) * 0.018, pW = max(fwidth(pH), 0.012);
      float pIn = smoothstep(0.42 - pW, 0.42 + pW, pH), pDamp = smoothstep(0.12, 0.42, pH);
      vec3 pV = normalize(cameraPosition - vPudW);
      float pA = 0.006 + pudRip * 0.05; vec2 pN = pA * vec2(sin(vPudW.x * 3.1 + vPudW.z * 1.3 + pudT * 1.7) + sin(vPudW.x * 7.3 - vPudW.z * 5.1 + pudT * 2.9), cos(vPudW.z * 3.7 - vPudW.x * 1.9 + pudT * 1.9) + sin(vPudW.z * 8.1 + vPudW.x * 4.3 - pudT * 2.3));
      vec3 pR = reflect(-pV, normalize(vec3(pN.x, 1.0, pN.y))); pR.y = max(pR.y, 0.02);
      vec3 pS = mix(pudLow, pudUp, smoothstep(0.02, 0.5, pR.y));
      ${real ? 'if (pudLot > 0.5) pS = mix(pS, textureLod(paintEnv, pR, 1.0).rgb, 0.8);' : ''}
      float pF = pudSilt.a * (0.12 + 0.88 * pow(1.0 - max(pV.y, 0.0), 3.0));
      vec3 pC = mix(pudSilt.rgb, pS, pF) + pudSunC * smoothstep(0.9985, 0.9996, dot(pR, pudSun)) + vec3(0.05) * smoothstep(0.05, 0.0, abs(pH - 0.45)) * pF;
      outgoingLight = mix(vec3(0.006, 0.006, 0.008), pC, pIn); diffuseColor.a = mix(0.42 * pDamp, 0.86 + 0.1 * pF, pIn);
      if (diffuseColor.a < 0.01) discard;
      #include <opaque_fragment>`).replace('#include <fog_fragment>', '#include <fog_fragment>');
  };
  m.defines = { USE_UV: '' }; m.customProgramCacheKey = () => 'puddle' + real; m.userData.tick = p => { rip.value = p.rip; PUD.pudT.value = g.time % 1000; lot.value = real && g.paintEnv && !g._paintJob ? 1 : 0; if (g.skyDir) U.pudSun.value.copy(g.skyDir); const L = g.skyLook; if (L && L !== look) { U.pudUp.value.set(L.top2 || L.top); U.pudLow.value.set(L.mid); } };
  return m;
}
export function puddle(g, x, z, rx = 3, rz = rx * .7, yaw = rnd(0, 3), silt = null) {
  const mat = puddleMat(g, Math.floor(rnd(0, 4)), silt);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(rx * 2.3, rz * 2.3).rotateX(-Math.PI / 2), mat); m.rotation.y = yaw;
  m.position.set(x, (g.heightAt?.(x, z) ?? 0) + .03, z); m.renderOrder = 2; g.add(m); const p = { x, z, rx: rx * .8, rz: rz * .8, r0: rx, vol: 0, full: 0, c: Math.cos(yaw), s: Math.sin(yaw), m, rip: 0 };
  m.onBeforeRender = () => mat.userData.tick(p); (g.puddles || (g.puddles = [])).push(p);
  return m;
}

// Water running into a puddle spreads it: `vol` more square metres (of radius squared), so it creeps out ever slower the wider it
// gets. It stops at `max` metres, or where the ground falls away or climbs. Only the mesh's scale changes: nothing is built.
export function soakPuddle(g, p, vol, max = 6.5) {
  if (p.full || p.r0 >= max) return;
  p.vol += vol; let f = Math.sqrt(1 + p.vol / (p.r0 * p.r0)); if (p.r0 * f >= max) { f = max / p.r0; p.full = 1; }
  const f0 = p.m.scale.x, x = p.rx / f0 * f, z = p.rz / f0 * f;
  if (g.heightAt && f > (p.look || 1) * 1.04) { // a flat sheet can't follow a slope: look at the ground just outside the rim now and then
    p.look = f; const h = p.m.position.y - .03;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, u = Math.cos(a) * x * 1.1, v = Math.sin(a) * z * 1.1; if (Math.abs(g.heightAt(p.x + u * p.c + v * p.s, p.z - u * p.s + v * p.c) - h) > .25) { p.full = 1; return; } }
  }
  p.m.scale.set(f, 1, f); p.rx = x; p.rz = z;
}
// what a burst main needs drawn, for the loading card's warm-up: lots without puddles used to build this shader mid-match
export const puddleWarm = g => new THREE.Mesh(new THREE.PlaneGeometry(.1, .1), puddleMat(g, 0, null));

// drop n puddles at random in the given rects [x0, z0, x1, z1], never under or against anything solid
const _ray = new CANNON.RaycastResult();
export function scatterPuddles(g, n, rects, size = [2, 4.5]) {
  const clear = (x, z) => { _ray.reset(); g.W.raycastClosest(new CANNON.Vec3(x, 30, z), new CANNON.Vec3(x, -2, z), { collisionFilterMask: 1, skipBackfaces: true }, _ray); return !_ray.hasHit || _ray.hitPointWorld.y < .2; };
  let made = 0;
  for (let tries = 0; made < n && tries < n * 30; tries++) {
    const r = rects[(Math.random() * rects.length) | 0], x = rnd(r[0], r[2]), z = rnd(r[1], r[3]), rx = rnd(size[0], size[1]), rz = rx * rnd(.5, .85);
    if (g.inPuddle && g.puddles && g.inPuddle(x, z)) continue;
    if (![[0, 0], [rx, 0], [-rx, 0], [0, rx], [0, -rx]].every(([dx, dz]) => clear(x + dx, z + dz))) continue;
    if (g.heightAt) { const h0 = g.heightAt(x, z); if ([[rx, 0], [-rx, 0], [0, rz], [0, -rz]].some(([dx, dz]) => Math.abs(g.heightAt(x + dx, z + dz) - h0) > .25)) continue; }
    puddle(g, x, z, rx, rz); made++;
  }
  return made;
}

export function signalMast(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; g.add(grp);
  const pole = new THREE.Mesh(new Cyl(.08, .1, 5, 8), toon('#ddd')); pole.position.y = 2.5;
  const box = new THREE.Mesh(new Box(.5, 1.1, .35), toon('#111')); box.position.set(0, 4.6, 0); addOutline(box, .015);
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2a2a').multiplyScalar(4), userData: { noBake: true } }), grn = new THREE.MeshBasicMaterial({ color: new THREE.Color('#2aff6a').multiplyScalar(.6) });
  const l1 = new THREE.Mesh(new THREE.CircleGeometry(.13, 14), red); l1.position.set(0, 4.85, .18); const l2 = new THREE.Mesh(new THREE.CircleGeometry(.13, 14), grn); l2.position.set(0, 4.4, .18);
  const hood = new THREE.Mesh(new Cyl(.16, .16, .2, 12, 1, true, 0, Math.PI).rotateX(Math.PI / 2), toon('#111')); hood.position.set(0, 4.92, .28);
  grp.add(pole, box, l1, l2, hood); grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = g.solid(null, [[.15, 2.5, .15, V(0, 2.5, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 999, name: 'Rail signal', points: 40, size: .4, centerOff: V(0, 1, 0), release: { mass: 90 }, onRelease() { red.color.set('#300'); g.fx.sparks(grp.position.clone().add(V(0, 4.6, 0)), 15); } });
}

// ---------- big stuff ----------
// A parked car: a dozen real body styles live in cars.js. `o` may name a type ('sedan', 'suv', 'pickup'...),
// a mix, or junk: true (older cars, old dents). Kept under its old name so every level's call still works.
export function junkCar(g, x, z, yaw = 0, color, o = {}) { return parkedCar(g, x, z, yaw, color, { keepColor: true, ...o }); }
export function container(g, x, y, z, yaw, color, label, heavy) {
  const t = tex('cont' + color + label, 512, 256, (c, w, h) => {
    c.fillStyle = color; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.08)'; c.fillRect(i * w / 40, 0, w / 80, h); }
    stencil(c, label, w / 2, h * .42, 54, 'rgba(255,255,255,.88)'); c.font = '700 16px Rubik, Arial'; c.fillStyle = 'rgba(255,255,255,.7)'; c.textAlign = 'left'; c.fillText('SRFU 448' + Math.floor(rnd(100, 999)) + ' · MAX GROSS 30,480 KG', 18, h - 22);
    rust(c, w, h, 40); grime(c, w, h, 400);
  });
  const m = panelBox(2.4, 2.6, 6.1, [5, 6, 14], toon('#fff', { map: t, vc: true }));
  m.position.set(x, y + 1.3, z); m.rotation.y = yaw; g.add(m);
  let b;
  if (heavy) b = g.solid(m, [[1.2, 1.3, 3.05]]);
  else { b = new CANNON.Body({ mass: 2400, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.2, 1.3, 3.05))); b.position.copy(m.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(m, b); b.sleep(); }
  return new Breakable(g, { obj: m, body: b, deform: [m], hp: 1e9, name: 'Container', size: 3.2, dentScale: 1.2 });
}

// ---------- splintering wood ----------
// A wooden sign a truck goes through at speed: the painted board breaks into slats (each keeps its slice of the
// lettering), the posts snap in two, splinters and sawdust fly the way the truck was going.
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export function shatterWood(g, br, vel = { x: 0, y: 0, z: 0 }) {
  if (br.shattered) return; br.shattered = br.broken = true; br.hp = 0; br.burning = false;
  const obj = br.obj; obj.updateMatrixWorld(true);
  const push = V(vel.x, 0, vel.z), sp = push.length(), dir = sp > .1 ? push.clone().divideScalar(sp) : V(0, 0, 1), c = br.center();
  let woodM = null;
  const piece = (geo, mat, lp, m, hx, hy, hz, mass, k = 1) => { // lp: position in m's local space
    const pm = new THREE.Mesh(geo, mat); m.matrixWorld.decompose(_p, _q, _s); pm.position.copy(lp).applyMatrix4(m.matrixWorld); pm.quaternion.copy(_q);
    pm.rotateX(rnd(-.15, .15)); pm.rotateZ(rnd(-.2, .2));
    const b = new CANNON.Body({ mass, material: g.mats.debris, linearDamping: .05, angularDamping: .1 }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    b.position.set(pm.position.x, pm.position.y, pm.position.z); b.quaternion.set(pm.quaternion.x, pm.quaternion.y, pm.quaternion.z, pm.quaternion.w);
    const side = V(-dir.z, 0, dir.x).multiplyScalar(rnd(-2.5, 2.5));
    b.velocity.set(push.x * rnd(.55, .95) * k + side.x, rnd(2.5, 5.5) + sp * .12, push.z * rnd(.55, .95) * k + side.z);
    b.angularVelocity.set(rnd(-9, 9), rnd(-6, 6), rnd(-9, 9)); b.userData = { ignoreDamage: true }; g.add(pm); g.onDebris(pm, b);
  };
  const meshes = []; obj.traverse(m => { if (m.isMesh && !m.userData.outline && m.visible) meshes.push(m); });
  for (const m of meshes) {
    const geo = m.geometry; if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox, sz = bb.getSize(V(0, 0, 0)), ct = bb.getCenter(V(0, 0, 0)), mats = Array.isArray(m.material) ? m.material : [m.material];
    if (!woodM) woodM = mats.find(x => !x.map && x.color) || null;
    const plank = mats.length >= 6 && mats.some(x => x.map), poster = mats.length === 1 && mats[0].map && sz.z < .05 && sz.x > .5 && sz.y > .3;
    if (plank || poster) { // the board: slats with their slice of the words
      const n = Math.max(2, Math.min(4, Math.round(sz.x / .75))), w = sz.x / n, front = plank ? mats[4] : mats[0], back = plank ? mats[5] : mats[0], edge = plank ? mats[0] : (woodM || toon('#6a4a2a'));
      if (poster) sz.z = .06;
      for (let i = 0; i < n; i++) {
        const slice = (mt, off) => { if (!mt.map) return mt; const t = mt.map.clone(); t.repeat.set(1 / n, 1); t.offset.set(off, 0); t.needsUpdate = true; const nm = mt.clone(); nm.map = t; return nm; };
        const sm = [edge, edge, edge, edge, slice(front, i / n), slice(back, 1 - (i + 1) / n)];
        piece(new Box(w * rnd(.82, .97), sz.y * rnd(.85, 1), sz.z), sm, V(bb.min.x + (i + .5) * w, ct.y + rnd(-.05, .05), ct.z), m, w * .45, sz.y * .45, sz.z / 2, 5);
      }
    } else if (sz.y > Math.max(sz.x, sz.z) * 1.5 && sz.y > .6) { // posts (one mesh may hold both after the bake): snap each in two
      const t = Math.min(.2, Math.min(sz.x, sz.z)), xs = sz.x > .6 ? [bb.min.x + t / 2, bb.max.x - t / 2] : [ct.x], zz = sz.x > .6 ? ct.z : ct.z;
      for (const x of xs) for (const h of [.25, .72]) piece(new Box(t, sz.y * .46, t), mats[0], V(x, bb.min.y + sz.y * h, zz), m, t / 2, sz.y * .22, t / 2, 4, .7);
    } else if (Math.max(sz.x, sz.y, sz.z) > .25) splinter(g, m.localToWorld(ct.clone()), 2, mats[0], Math.min(1, Math.max(sz.x, sz.z)), .8);
  }
  splinter(g, c, 5, woodM || toon('#6a4a2a'), .8, .7);
  for (let i = 0; i < 10; i++) g.fx.emit('dust', c.clone().add(V(rnd(-.5, .5), rnd(-.3, .5), rnd(-.5, .5))), { vel: V(dir.x * sp * .25 + rnd(-2, 2), rnd(.5, 2.5), dir.z * sp * .25 + rnd(-2, 2)), size: .5, grow: 1.6, life: 1, tint: '#b8946a' });
  obj.parent?.remove(obj); if (br.body?.world) g.W.removeBody(br.body); g.dyn = g.dyn.filter(d => d.obj !== obj);
  sfx.woodBurst?.(c, 1.1);
  if (br.points && !br.scored) { br.scored = true; g.addScore(br.points, br.name, c); }
  br.onRelease?.(br); br.onBreak?.(br);
}

// ---------- snap-off scenery ----------
// For decoration that has no body of its own (porch posts, a log teepee in a fire ring, a chopping stump, a fence
// rail): a truck overlapping it at speed knocks the listed meshes loose as debris, flying the way it was going.
// Nothing stops the truck. `parts` are meshes (or groups) already in the scene; they are kept out of the bake.
export function snapOff(g, parts, { x, z, r = .8, y, min = 3, mat = 'wood', name, points = 0, mass = 4, keep = .97, onSnap } = {}) {
  parts = parts.filter(Boolean); (g.noBake || (g.noBake = [])).push(...parts);
  return crushable(g, x, z, r, (t, sp, dir) => {
    const tb = t.body; tb.velocity.x *= keep; tb.velocity.z *= keep;
    let at = null;
    for (const o of parts) {
      o.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(o); if (box.isEmpty()) continue;
      const sz = box.getSize(V(0, 0, 0)), wp = o.getWorldPosition(V(0, 0, 0)), wq = o.getWorldQuaternion(new THREE.Quaternion());
      const bc = box.getCenter(V(0, 0, 0)); at = at || bc.clone();
      o.parent?.remove(o); o.position.copy(wp); o.quaternion.copy(wq);
      const holder = new THREE.Group(); holder.position.copy(bc); g.add(holder); o.position.sub(bc); holder.add(o); // spin about its middle
      const b = new CANNON.Body({ mass, material: g.mats.debris, linearDamping: .05 }); b.addShape(new CANNON.Box(new CANNON.Vec3(Math.max(.05, sz.x / 2 * .8), Math.max(.05, sz.y / 2 * .8), Math.max(.05, sz.z / 2 * .8))));
      b.position.set(bc.x, bc.y + .05, bc.z);
      const side = V(-dir.z, 0, dir.x).multiplyScalar(rnd(-2, 2));
      b.velocity.set(dir.x * sp * rnd(.5, .85) + side.x, rnd(2, 5) + sp * .1, dir.z * sp * rnd(.5, .85) + side.z);
      b.angularVelocity.set(rnd(-8, 8), rnd(-5, 5), rnd(-8, 8)); b.userData = { ignoreDamage: true }; g.onDebris(holder, b);
    }
    at = at || V(x, (y ?? 0) + .5, z);
    if (mat === 'wood') { splinter(g, at, 2, toon('#6a4a2a'), .7, .6); sfx.woodBurst?.(at, .7); }
    else if (mat === 'metal') { sfx.metalHit?.(.7, at, { against: 'metal', heavy: .4, key: 'mh-snap' }); g.fx.sparks?.(at, 10); }
    else sfx.impact?.(mat, .8, at);
    const f = g.fighters?.find(f => f.truck === t && f.human); if (points && f) g.addScore(points, name || 'Smashed', at, f);
    onSnap?.(t, sp, dir);
  }, { y, min, mat });
}
