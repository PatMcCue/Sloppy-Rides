// Rival drivers. Not clever, but stubborn: pick a target, drive at it, shoot what fits the range,
// go get fry oil when hurt, back up and turn when stuck, and never drive off the map.
import { inside } from './bounds.js';
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _rr = new CANNON.RaycastResult();
// how far, and how well lined up, each weapon wants to be before it fires
const AIM = {
  fry: { max: 38, cone: .18 }, rocket: { max: 55, cone: .7 }, mortar: { min: 12, max: 34, cone: .2 }, meatball: { max: 38, cone: .15 }, waffle: { max: 40, cone: .14 }, popper: { min: 8, max: 34, cone: .2 }, melt: { max: 32, cone: .16 }, soup: { min: 6, max: 34, cone: .2 }, press: { max: 7, cone: .35 },
  harpoon: { max: 24, cone: .12 }, shotgun: { max: 11, cone: .3 }, flame: { max: 10, cone: .5 }, freeze: { max: 26, cone: .12 },
  soda: { max: 16, cone: .2 }, saw: { max: 5, cone: .6 }, ram: { min: 5, max: 14, cone: .15 }, mine: { max: 16, behind: true },
};

export class Bot {
  constructor(game, f) {
    this.g = game; this.f = f; this.target = null; this.goal = V(0, 0, 0); this.retarget = 0; this.stuck = 0; this.reverse = 0; this.toggle = false;
    this.skill = .45 + Math.random() * .3; this.whiskT = Math.random() * .15; this.avoid = 0; this.stucks = 0; this.lastStuck = -99; this.camp = 6; this.campAt = null; this.escapeT = 0; this.wander = V(0, 0, 0); this.out = { throttle: 0, steer: 0, brake: false, fire1: false, fire2: false, special: false, boost: false }; this.boosting = false;
  }
  // the most open direction from here (8 rays), for getting out of corners
  openest(me, t) {
    const g = this.g, from = new CANNON.Vec3(me.x, me.y + .4, me.z), fwd = V(0, 0, 1).applyQuaternion(t.m.root.quaternion).setY(0).normalize();
    let best = null, bestD = -1;
    for (let k = 0; k < 8; k++) {
      const d = fwd.clone().applyAxisAngle(V(0, 1, 0), k / 8 * Math.PI * 2 + Math.random() * .3), to = new CANNON.Vec3(me.x + d.x * 30, me.y + .4, me.z + d.z * 30);
      _rr.reset(); g.W.raycastClosest(from, to, { collisionFilterMask: 1, skipBackfaces: true }, _rr);
      const free = (_rr.hasHit && !(_rr.body.userData?.ramp && _rr.hitNormalWorld.y > .3) ? _rr.distance : 30) + (k === 4 ? 3 : 0) + Math.random() * 2; // slight preference for straight back
      if (free > bestD) { bestD = free; best = d; }
    }
    return me.clone().addScaledVector(best, Math.max(8, bestD - 3));
  }
  // nothing solid at bumper height between me and a waypoint
  sees(me, w) {
    _rr.reset(); this.g.W.raycastClosest(new CANNON.Vec3(me.x, me.y - .3, me.z), new CANNON.Vec3(w.x, w.y + .5, w.z), { collisionFilterMask: 1, skipBackfaces: true }, _rr);
    return !_rr.hasHit || !!_rr.body.userData?.isFloor || _rr.body.type !== CANNON.Body.STATIC || !!_rr.body.userData?.breakable?.release;
  }
  think(dt) {
    const o = this.out, t = this.f.truck, L = this.f.loadout, g = this.g;
    o.fire1 = o.fire2 = o.special = o.brake = o.boost = false;
    if (t.dead || g.over) { o.throttle = 0; o.steer = 0; o.brake = true; return o; }
    const me = t.center();
    // last resort: hardly moved in 6 s while trying to drive -> hop clear (a cartoon bounce beats sitting there all match)
    if ((this.camp -= dt) <= 0 || this.campAt == null) {
      if (this.campAt && me.distanceTo(this.campAt) < 2.5 && !t.dead) { const b = t.body; b.wakeUp(); b.velocity.y += 6; b.velocity.x += (Math.random() - .5) * 6; b.velocity.z += (Math.random() - .5) * 6; b.angularVelocity.set(0, (Math.random() - .5) * 3, 0); this.escape = this.openest(me, t); this.escapeT = 3; this.routeKey = null; }
      this.campAt = me.clone(); this.camp = 6;
    }
    // ---- choose who to chase ----
    if ((this.retarget -= dt) <= 0 || !this.target || this.target.dead || this.target.ghost > 0) {
      this.retarget = 1.5 + Math.random();
      let best = null, bs = Infinity;
      for (const ot of g.trucks) {
        if (ot === t || ot.dead || ot.ghost > 0) continue; // fresh respawns get their grace period
        if (this.crewed && ot.fighter?.bot?.crewed) continue; // the Hotline's people don't fight each other (dish.js)
        if (this.guard && ot.center().distanceTo(this.guard.pos) > this.guard.r) continue; // guards let you go once you leave
        let d = ot.center().distanceTo(me); if (ot.isPlayer) d *= this.f.char.boss || this.wanted ? .4 : this.bait ? .05 : g.rules.starter ? 2 : g.rules.heat?.chase ?? .9; // the Inspector came for you specifically; in starter matches the bait wants you and the rest mostly fight each other
        // no dog-piling: once two rivals are already on a player, the rest would rather fight someone else
        if (ot.isPlayer && !this.f.char.boss && !this.wanted && g.fighters.filter(f => f.bot && f !== this.f && f.bot.target === ot).length >= (g.rules.heat?.gang ?? 2)) d *= 2.5;
        if (t.lastHit?.by === ot && t.time - t.lastHit.t < 6) d *= .5; // grudges
        if (d < bs) { bs = d; best = ot; }
      }
      this.target = best;
    }
    // ---- where to drive ----
    let goal = null, mode = 'hunt', route2 = null, lined = false; // route2: the waypoint after this one
    if (t.integrity < 38 && !this.bait) { const p = g.pickups.nearest('oil', me); if (p && p.pos.distanceTo(me) < 70) { goal = p.pos; mode = 'heal'; } }
    if (!goal && t.wheelLost?.some(Boolean)) { const p = g.pickups.nearest('spare', me); if (p && p.pos.distanceTo(me) < 90) { goal = p.pos; mode = 'heal'; } }
    if (!goal) for (const k of ['java', 'foil']) { const p = g.pickups.nearest(k, me); if (p && p.pos.distanceTo(me) < 28) { goal = p.pos; mode = 'restock'; break; } }
    if (!goal && L.slots.every(s => s.ammo < (s.w.cost || 1) * (s.w.kind === 'meter' ? 10 : 1))) { const p = g.pickups.nearest('ammo', me); if (p) { goal = p.pos; mode = 'restock'; } }
    const tgt = this.target, tc = tgt?.center();
    if (!goal && tgt) { goal = tc.clone().addScaledVector(V().copy(tgt.body.velocity), .4); } // lead them a little
    if (!goal && this.guard) { const a = g.time * .35 + this.f.index * 2.6, G = this.guard; goal = V(G.pos.x + Math.cos(a) * 17, 0, G.pos.z + Math.sin(a) * 17); mode = 'wander'; } // on patrol round what they're guarding
    if (!goal) { if (me.distanceTo(this.wander) < 8 || this.wander.lengthSq() === 0) this.wander.set((Math.random() - .5) * g.bounds.x * 1.4, 0, (Math.random() - .5) * g.bounds.z * 1.4); goal = this.wander; mode = 'wander'; }
    // multi-storey levels: if they're on another floor, follow the level's route (ramps) to get there
    if (g.floorOf && goal && mode !== 'wander') {
      const mf = g.floorOf(me), gf = g.floorOf(goal);
      if (mf !== gf) {
        const key = mf + '>' + gf, low = w => w.y < me.y + .5, foot = r => { let w = null; for (const q of r) if (low(q)) w = q; else if (w) break; return w ? Math.hypot(w.x - me.x, w.z - me.z) : 1e9; };
        let route = g.routes?.[key]; if (Array.isArray(route?.[0])) route = this.routeKey === key ? this.route : route.reduce((a, b) => foot(b) < foot(a) ? b : a); // several ways there: the nearer one, and stick to it
        if (route) {
          // a route with mid points brings its own run-ups: joined at the nearest open point and followed in order, no short cuts by eye (the mall's garage)
          lined = route.some(q => q.mid); const w = route[this.routeI], u = route[this.routeI - 1], look = !lined && this.routeKey === key && (this.lookT = (this.lookT || 0) - dt) <= 0; if (look) this.lookT = .5;
          const beside = look && u && w.y > me.y + .5 && Math.abs((w.z - u.z) * (me.x - u.x) - (w.x - u.x) * (me.z - u.z)) > 4.6 * Math.hypot(w.x - u.x, w.z - u.z) && !this.sees(me, w);
          const fresh = this.routeKey !== key || w.y - me.y > 2.6 || beside || (look && low(w) && !w.mid && !this.sees(me, w)) || w.mid && (Math.hypot(w.x - me.x, w.z - me.z) > 24 || t.time - this.routeT > 9); // new route, fell off, or missed the ramp and ended up next to it
          if (fresh || (look && low(w) && !w.mid)) { // (re)join at the furthest point along that we can drive straight to, so nobody leans on the side of a ramp
            this.routeKey = key; this.route = route; if (fresh) this.routeT = t.time; let bi = 0, bd = Infinity, far = -1;
            route.forEach((w, i) => { const d = Math.hypot(w.x - me.x, w.z - me.z); if (!low(w) || (w.mid && !route[0].mid)) return; /* mid: part of a run-up or on a ramp, never a place to join */ if (d < bd) { bd = d; bi = i; } if (!lined && (fresh || i > this.routeI) && this.sees(me, w)) far = i; });
            if (far >= 0) this.routeI = far; else if (fresh) this.routeI = bi;
          }
          const near = w => Math.hypot(w.x - me.x, w.z - me.z) < (w.r || (w.mid ? 3.2 : lined ? 3.8 : 5)) && Math.abs(w.y + .9 - me.y) < 2.5;
          while (this.routeI < route.length - 1 && near(route[this.routeI])) { this.routeI++; this.routeT = t.time; }
          goal = route[this.routeI]; route2 = route[this.routeI + 1]; mode = 'route';
          const q = route[this.routeI - 1]; if (q && !goal.mid && goal.y > q.y + 1) { // up a ramp: get onto its centre line first, then along it, instead of cutting the corner into its side
            const L = Math.hypot(goal.x - q.x, goal.z - q.z), a = ((me.x - q.x) * (goal.x - q.x) + (me.z - q.z) * (goal.z - q.z)) / L; goal = q.clone().lerp(goal, Math.max(0, Math.min(1, (a + 8) / L)));
          }
        }
      } else this.routeKey = null;
    }
    // escaping: after getting stuck twice in a row, drive somewhere else for a bit
    if (this.escapeT > 0 && mode !== 'route') { this.escapeT -= dt; goal = this.escape; mode = 'escape'; } else if (mode === 'route') this.escapeT = 0;
    // stay off the edge of the map
    const B = g.bounds; if (mode !== 'route' && !inside(B, me.x, me.z, 8)) goal = V(0, 0, 0); // (a ramp's foot can be close to it)
    const loc = t.m.root.worldToLocal(goal.clone().setY(me.y)), ang = Math.atan2(loc.x, loc.z), dist = Math.hypot(loc.x, loc.z);
    const sp = t.speed();
    // whiskers: two short rays ahead; walls and buildings push the steering away
    if ((this.whiskT -= dt) <= 0) {
      this.whiskT = .15; this.avoid = 0;
      const f = V(0, 0, 1).applyQuaternion(t.m.root.quaternion).setY(0).normalize(), from = me.clone().add(V(0, .4, 0)), reach = 6 + Math.min(10, Math.abs(sp) * .5);
      for (const s of [-1, 1]) {
        const d = f.clone().applyAxisAngle(V(0, 1, 0), s * .38), to = from.clone().addScaledVector(d, reach);
        _rr.reset(); g.W.raycastClosest(new CANNON.Vec3(from.x, from.y, from.z), new CANNON.Vec3(to.x, to.y, to.z), { collisionFilterMask: 1, skipBackfaces: true }, _rr);
        const hb = _rr.body; if (_rr.hasHit && !hb.userData?.isFloor && !(hb.userData?.ramp && _rr.hitNormalWorld.y > .3) && !hb.userData?.breakable?.release && (hb.type === CANNON.Body.STATIC || hb.mass > 300) && hb !== tgt?.body) this.avoid -= s * (1 - _rr.distance / reach);
      }
    }
    // levels with drops (the pier): look ahead, and turn away from open water before it's too late
    let hazard = 0;
    if (g.danger && !g.aloft?.(me)) {
      const f = V(0, 0, 1).applyQuaternion(t.m.root.quaternion).setY(0).normalize(), look = 5 + Math.min(14, Math.abs(sp) * .7), Y = V(0, 1, 0);
      const bad = (d, k = look) => g.danger(me.x + d.x * k, me.z + d.z * k);
      if (bad(f) || bad(f, look * .5)) {
        const dl = bad(f.clone().applyAxisAngle(Y, .8)), dr = bad(f.clone().applyAxisAngle(Y, -.8));
        hazard = dl && !dr ? -1 : dr && !dl ? 1 : (this.hazardDir || 1); this.hazardDir = hazard;
        if (bad(f, 3.5) && Math.abs(sp) < 6) hazard *= 2; // right at the edge: back away
      }
    }
    // ---- unstick: pushing but not moving means reverse and turn ----
    // grinding against another truck for a while (Game.unglue is already easing you apart): stop leaning on it, back off a
    // little, then come round for a proper hit. Keeping full lock into someone's flank just pins you both.
    if (this.reverse <= 0 && t.touching && t.time - (t.touchT ?? -9) < .1 && (this.grind = (this.grind || 0) + dt) > .7) {
      const loc2 = t.m.root.worldToLocal(t.touching.center().setY(me.y)); this.grind = 0;
      this.reverse = .7 + Math.random() * .4; this.revSteer = (Math.sign(loc2.x) || 1) * .3; // nearly straight back, the tail easing away from them (Game.unglue does the rest)
    } else if (!(t.touching && t.time - (t.touchT ?? -9) < .1)) this.grind = Math.max(0, (this.grind || 0) - dt);
    if (this.reverse > 0) { this.reverse -= dt; o.throttle = -1; o.steer = -this.revSteer; }
    else {
      o.throttle = 1; o.steer = Math.max(-1, Math.min(1, ang * (mode === 'route' ? 1.4 : 2.2) + (mode === 'route' ? this.avoid * .5 : this.avoid) * 1.6));
      if (Math.abs(ang) > 2.3 && dist < 18 && mode === 'hunt') { o.throttle = -.8; o.steer = -Math.sign(ang); } // target behind: back round
      if (goal.mid && !goal.r && Math.abs(loc.x) * 14 > dist * dist && Math.abs(sp) < 9 && t.time - (this.lastBack ?? -9) > 2.2) { this.lastBack = t.time; this.reverse = 1.1; this.revSteer = Math.sign(ang) || 1; } // a ramp's mouth inside the turning circle: back up and line up again
      if (Math.abs(ang) > 1 && Math.abs(sp) > 14) o.brake = true;                                                // slow for corners
      if (mode === 'route') { const slow = goal.mid && goal.y < me.y || route2?.mid && dist < 14; o.throttle = sp > (slow ? 6.5 : Math.abs(ang) > .5 && !lined ? 7 : 11) ? 0 : Math.abs(ang) > .5 ? .7 : .85; if (slow && sp > 9) o.brake = true; if (Math.abs(ang) > 1.2 && sp > 5) o.brake = true; // ramps and roofs: careful
        if (goal.fast && Math.abs(ang) < .5) { o.throttle = 1; o.brake = false; o.boost = Math.abs(ang) < .15 && t.nitro > 15; } } // a waypoint marked `fast` is a jump: it takes a run-up
      if (Math.abs(sp) < 1.2 && o.throttle > 0) { if ((this.stuck += dt) > 1.1) { this.reverse = 1 + Math.random() * .6; this.revSteer = (Math.sign(ang) || 1) * (this.stucks % 2 ? -1 : 1); this.stuck = 0; this.stucks = (t.time - this.lastStuck < 7 ? this.stucks : 0) + 1; this.lastStuck = t.time; if (this.stucks >= 2) { this.escape = this.openest(me, t); this.escapeT = 3.5; this.stucks = 0; if (mode === 'route') this.routeKey = null; } } } else this.stuck = Math.max(0, this.stuck - dt);
    }
    if (hazard) {
      if (Math.abs(hazard) > 1) { o.throttle = -1; o.steer = -Math.sign(hazard); o.brake = false; }
      else { o.steer = hazard; o.throttle = sp > 7 ? 0 : .6; o.brake = sp > 10; }
    }
    // ---- boost: light it when lined up on a long straight run at someone (a ram), or to get to oil or out of trouble ----
    if (!hazard && this.reverse <= 0 && o.throttle > .5 && !o.brake && mode !== 'route' && mode !== 'restock') {
      const lined = Math.abs(ang) < .14 + (1 - this.skill) * .12;
      if (this.boosting) { if (Math.abs(ang) > .4 || t.dry || (mode === 'hunt' && dist < 2.5)) this.boosting = false; }
      else if (lined && t.nitro > 60 - this.skill * 25 && Math.random() < dt * (.8 + this.skill * 3)) {
        if (mode === 'hunt') this.boosting = dist > 6 && dist < 34 && Math.abs(sp) > 4;
        else if (mode === 'heal' || mode === 'escape') this.boosting = dist > 14;
        else this.boosting = Math.random() < .25; // wandering: the odd burst for the fun of it
      }
      o.boost = this.boosting;
    } else this.boosting = false;
    if (t.frozen > 0) return o;
    // ---- weapons ----
    if (tgt && mode !== 'restock' && !this.bait) { // the starter bait only drives at you: it's there to be wrecked
      const tl = t.m.root.worldToLocal(tc.clone()), ta = Math.atan2(tl.x, tl.z), td = Math.hypot(tl.x, tl.z);
      this.toggle = !this.toggle;
      L.slots.forEach((s, i) => {
        const a = AIM[s.w.id]; if (!a || s.ammo <= 0) return;
        const ok = mode === 'route' ? false : a.behind ? Math.abs(ta) > 2.6 && td < a.max : td < a.max && td > (a.min || 0) && Math.abs(ta) < a.cone + (1 - this.skill) * .15;
        if (!ok || Math.random() > this.skill) return;
        const press = s.w.hold || s.w.kind === 'meter' && s.w.hold ? true : this.toggle;
        if (i === 0) o.fire1 = press; else o.fire2 = press;
      });
      if (L.sigCd <= 0 && Math.random() < dt * 1.5) {
        const id = this.f.char.id;
        if ((id === 'glaze' && t.integrity < 55) || (id === 'bill' && td < 9) || ((id === 'jefe' || id === 'sprinkles') && td < 40 && Math.abs(ta) < .25) || (id === 'dill' && td < 22 && Math.abs(ta) > 2.4) || (id === 'kernel' && td < 13) || (id === 'wurst' && td < 32 && Math.abs(ta) < .18) || (id === 'lobster' && td < 26 && Math.abs(ta) < .22) || (id === 'curry' && td < 13 && Math.abs(ta) < .35) || (id === 'brunch' && td < 34 && Math.abs(ta) < .4) || (id === 'inspector' && td < 36 && Math.abs(ta) < .35) || (id === 'greekish' && td < 45) || (id === 'habana' && td < 24 && Math.abs(ta) < .3) || (id === 'cheddar' && td < 38 && Math.abs(ta) < .5)) o.special = true;
      }
    }
    return o;
  }
}
