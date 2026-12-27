// Grimsby's Complaint Hotline: a satellite dish on a trailer, the thing to smash in a story match. It stands its ground (a
// ram dents it and stops you, it takes about ten good hits), has its own health bar (story.js marks), rivals who guard it
// (bot.js `guard`), and every CALL seconds it phones another rival in until it goes up.
// It goes on open ground near `near` on any lot. Built with the level, before the scenery is welded (Game constructor).
import { inside } from './bounds.js';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, paint, chrome } from './kit.js';
import { Box, Cyl, Ball } from './shape.js';
import { Breakable } from './props.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + Math.random() * (b - a);
const CALL = 28, HP = 460;

// the emptiest spot near [x, z]: furthest from any body, inside the map, on level ground, clear of the player's own start
function openSpot(g, [x0, z0]) {
  const boxes = []; for (const b of g.W.bodies) { if (b.userData?.isFloor || b === g.terrainBody) continue; b.updateAABB(); boxes.push(b.aabb); }
  const start = g.spawns?.[0]?.pos || g.spawn.pos; let best = [x0, z0], bs = -Infinity;
  for (let r = 0; r <= 36; r += 3) for (let k = 0; k < 16; k++) {
    const a = k / 16 * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r;
    if (!inside(g.bounds, x, z, 14) || g.isWater?.(x, z) || g.danger?.(x, z)) continue;
    const y = g.heightAt(x, z); let room = 14, tilt = 0;
    for (let q = 0; q < 8; q++) { const c = Math.cos(q * .785) * 5, s = Math.sin(q * .785) * 5; tilt = Math.max(tilt, Math.abs(g.heightAt(x + c, z + s) - y)); if (g.isWater?.(x + c, z + s)) tilt = 9; }
    for (const b of boxes) { if (b.upperBound.y < y + .2) continue; const dx = Math.max(b.lowerBound.x - x, 0, x - b.upperBound.x), dz = Math.max(b.lowerBound.z - z, 0, z - b.upperBound.z); room = Math.min(room, Math.hypot(dx, dz)); }
    const s = room - tilt * 5 - r * .12 - Math.max(0, 26 - Math.hypot(x - start.x, z - start.z)) * .8;
    if (s > bs) { bs = s; best = [x, z]; }
  }
  return best;
}
const signTex = () => paint(1024, 256, (c, w, h) => {
  c.fillStyle = '#e9ecef'; c.fillRect(0, 0, w, h); c.fillStyle = '#27407a'; c.fillRect(0, 0, w, 54); c.fillRect(0, h - 22, w, 22);
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '700 32px Rubik, sans-serif'; c.fillText('COUNTY DEPARTMENT OF HEALTH', w / 2, 39);
  c.fillStyle = '#b8211a'; c.font = '400 82px Bungee, sans-serif'; c.fillText('COMPLAINT HOTLINE', w / 2, 146);
  c.fillStyle = '#27407a'; c.font = '700 36px Rubik, sans-serif'; c.fillText('All calls are recorded. All calls are upheld.', w / 2, 206);
});

export class Dish {
  constructor(g, o) {
    this.g = g; const [x, z] = openSpot(g, o.near || [0, 0]), y = g.heightAt(x, z); this.pos = V(x, y + 1.5, z); this.top = V(x, y + 8.6, z); this.callT = CALL * .6; this.down = false;
    const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = Math.atan2(-x, -z) + .5;
    const white = toon('#dfe4e8'), grey = toon('#6b7480'), dark = toon('#23262b'), blue = toon('#27407a');
    const put = (geo, mat, px, py, pz, on = grp) => { const m = new THREE.Mesh(geo, mat); m.position.set(px, py, pz); m.castShadow = m.receiveShadow = true; on.add(m); return m; };
    // the trailer: a county office on wheels with the dish on its roof
    put(new Box(6.4, 1.9, 2.5), white, 0, 1.75, 0); put(new Box(6.6, .24, 2.7), blue, 0, .82, 0); put(new Box(6.6, .16, 2.7), blue, 0, 2.76, 0);
    for (const s of [-1, 1]) {
      const m = put(new THREE.PlaneGeometry(5.8, 1.45), new THREE.MeshStandardMaterial({ map: signTex(), roughness: .6 }), 0, 1.78, s * 1.262); if (s < 0) m.rotation.y = Math.PI;
      for (const wx of [-1.5, -.45]) { put(new Cyl(.46, .46, .3, 18).rotateX(Math.PI / 2), dark, wx, .46, s * 1.14); put(new Cyl(.2, .2, .32, 10).rotateX(Math.PI / 2), chrome(), wx, .46, s * 1.15); }
      for (const jx of [-2.9, 2.9]) { put(new Cyl(.06, .06, .8, 8), grey, jx, .4, s * 1.1); put(new Box(.4, .06, .4), grey, jx, .04, s * 1.1); }
    }
    put(new Box(1.5, .12, .16), grey, 3.9, .8, 0);
    const vent = put(new Box(1, .5, 1), grey, -2.3, 3.08, 0); vent.castShadow = true;
    put(new Cyl(.42, .6, .9, 14), grey, .5, 3.25, 0);
    // the head: turns slowly, looking for somebody to be disappointed in
    const head = this.head = new THREE.Group(); head.position.set(.5, 3.7, 0); grp.add(head);
    put(new Box(.5, 1.1, .7), grey, 0, .4, 0, head);
    const bowl = new THREE.Group(); bowl.position.set(0, 1.5, .3); bowl.rotation.x = -.62 + Math.PI / 2; head.add(bowl); // the bowl's open side is +y in its own frame
    const pts = []; for (let i = 0; i <= 12; i++) { const r = i / 12 * 2.9; pts.push(new THREE.Vector2(r + .001, r * r * .115)); }
    const skin = toon('#eef1f4'); skin.side = THREE.DoubleSide; const face = put(new THREE.LatheGeometry(pts, 40), skin, 0, 0, 0, bowl); face.castShadow = true;
    put(new THREE.TorusGeometry(2.9, .07, 8, 40).rotateX(Math.PI / 2), blue, 0, .967, 0, bowl);
    put(new Cyl(.8, .5, .3, 16), grey, 0, -.12, 0, bowl);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, from = V(Math.cos(a) * 2.5, .72, Math.sin(a) * 2.5), to = V(0, 2.3, 0), L = from.distanceTo(to), s = put(new Cyl(.035, .035, L, 6), grey, 0, 0, 0, bowl); s.position.copy(from).lerp(to, .5); s.quaternion.setFromUnitVectors(V(0, 1, 0), to.clone().sub(from).normalize()); }
    put(new Cyl(.2, .28, .45, 12), blue, 0, 2.3, 0, bowl);
    this.lamp = new THREE.MeshBasicMaterial({ color: '#ff2a1a' }); const bulb = put(new Ball(.16, 12, 8), this.lamp, 0, 2.62, 0, bowl); bulb.castShadow = false;
    g.S.add(grp); (g.noBake ||= []).push(head);
    const body = g.solid(null, [[3.25, 1.5, 1.35, V(0, 1.5, 0)], [.5, 1.6, .5, V(.5, 4.2, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'metal' } });
    this.grp = grp; this.body = body;
    this.br = new Breakable(g, { obj: grp, body, hp: HP * (g.rules.heat?.dish ?? 1), name: 'Complaint Hotline', mat: 'metal', points: 1000, toughness: 1.5, size: 2.5, explosive: 1.5, ramBlast: true, linger: 14, fireSize: 1.6, centerOff: V(0, 1.8, 0), keep: [head] });
    this.br.onHit = (sev, at) => { if (sev > .3) { g.fx.sparks(at, 14); this.shake = Math.min(.5, sev * .3); } };
    this.br.onBreak = () => this.fall();
    // its own guards are poor shots and worse drivers: what they do to it counts a fifth, or it was gone before you got there
    const hit = this.br.hit; this.br.hit = (at, dir, dmg, sev, cause) => {
      const by = cause === 'crash' ? g.trucks.reduce((a, t) => !a || t.center().distanceToSquared(at) < a.center().distanceToSquared(at) ? t : a, null) : g.act?.by;
      return hit.call(this.br, at, dir, by?.fighter && !by.fighter.human ? dmg * .2 : dmg, sev, cause);
    };
  }
  // the rivals who stay close to it, and the ones who wait for the call
  crew(guards, callers) {
    for (const f of guards) f.bot.guard = { pos: this.pos, r: 36 };
    this.waiting = callers; this.later = callers.slice(); // put away on the first update, once app.js has dressed every truck
  }
  fall() {
    const g = this.g; this.down = true; const p = this.head.getWorldPosition(V(0, 0, 0));
    g.after(.12, () => { // the dish comes off its post and goes for a roll
      g.S.attach(this.head); const b = new CANNON.Body({ mass: 160, material: g.mats.debris, angularDamping: .15 });
      b.addShape(new CANNON.Box(new CANNON.Vec3(1.9, 1.2, 1.4)), new CANNON.Vec3(0, 1.4, .4)); b.position.set(p.x, p.y + .3, p.z); b.quaternion.copy(this.head.quaternion);
      b.velocity.set(rnd(-5, 5), 11, rnd(-5, 5)); b.angularVelocity.set(rnd(-4, 4), rnd(-2, 2), rnd(-4, 4)); b.userData = { debris: true, ignoreDamage: true }; g.onDebris(this.head, b);
      this.lamp.color.set('#2a1210');
    });
    g.blastAt(this.pos.clone().setY(this.pos.y + 2), 1, this.br, null); sfx.collapse?.('metal', this.pos);
    g.say('The Complaint Hotline is no longer taking calls.', 4, '#ffc23a', 3);
  }
  update(dt) {
    if (this.later) { for (const f of this.later) this.g.setAside(f); this.later = null; }
    if (this.down) return; const g = this.g, t = g.time;
    this.shake = Math.max(0, (this.shake || 0) - dt); this.head.rotation.y = Math.sin(t * .35) * 1.4; this.head.rotation.z = Math.sin(t * 40) * this.shake * .12;
    const k = this.br.hp / this.br.max, ringing = this.waiting?.length && this.callT < 4;
    this.lamp.color.setRGB((Math.sin(t * (ringing ? 18 : 5)) > 0 ? 2.4 : .3), .08, .05);
    if (k < .5 && Math.random() < dt * (k < .25 ? 9 : 4)) g.fx.emit('smoke', this.head.getWorldPosition(V(0, 0, 0)), { vel: V(rnd(-.4, .4), 2, rnd(-.4, .4)), size: .7, grow: 2.4, life: 2.6, shade: .25 });
    if (k < .5 && Math.random() < dt * 3) g.fx.sparks(this.head.getWorldPosition(V(0, 0, 0)), 5);
    if (!this.waiting?.length || g.hold || g.over) return;
    if ((this.callT -= dt) <= 0) {
      const f = this.waiting.shift(); this.callT = CALL; f.away = false; f.fresh = true; f.respawnAt = g.time;
      sfx.ding?.(); g.say(`The Hotline called in ${f.char.truck}.`, 4, f.char.color, 3);
    }
  }
}
