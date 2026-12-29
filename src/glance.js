// Trucks against scenery: clip a wall, a corner or a post at an angle and you slide along it; only a square hit stops you.
//
// cannon-es caps friction as if its limit were an impulse, so it grips 60 times harder than the number on the material
// says: until Dec 2026 a 20 degree brush against any wall took a truck from 15 m/s to nothing in one step and held it
// there at full throttle. For a truck's side against anything that isn't another truck (and isn't under it) the cap is
// worked out here instead, as a real one: a share of how hard it hit, plus a light steady scrape.
import * as CANNON from 'cannon-es';

export const GLANCE = {
  bite: .12,    // speed lost along the wall, as a share of the speed into it
  scrape: 1.5,  // m/s² lost while it keeps rubbing
  square: .87,  // how squarely the speed goes in (1 = head on) before it counts as a crash and stops you (60 degrees)
  turn: 3.2,    // rad/s, how fast the nose is brought round to run along the wall
  hop: 4.2,     // m/s, how fast a truck that caught a corner with the edge of its nose is moved clear of it
  hopKeep: .8,  // the speed it has left once it's past
  flat: .5,     // a contact whose normal is steeper than this is something the truck stands on, not something it clips
};
const TRUCK = 4, make = CANNON.Narrowphase.prototype.createFrictionEquationsFromContact;
CANNON.Narrowphase.prototype.createFrictionEquationsFromContact = function (c, out) {
  const made = make.call(this, c, out); if (!made) return made;
  const a = c.bi, b = c.bj, ta = a.collisionFilterGroup === TRUCK; if (ta === (b.collisionFilterGroup === TRUCK) || Math.abs(c.ni.y) > GLANCE.flat) return made;
  const t = ta ? a : b, pre = t.preHit ||= { step: -1, x: 0, z: 0 };
  if (pre.step !== this.world.stepnumber) { pre.step = this.world.stepnumber; pre.x = t.velocity.x; pre.z = t.velocity.z; } // the speed going in: the solver hasn't touched it yet
  const into = Math.abs(c.ni.x * (a.velocity.x - b.velocity.x) + c.ni.z * (a.velocity.z - b.velocity.z));
  const cap = t.mass * (GLANCE.bite * into + GLANCE.scrape * this.world.dt) * .5; // two points of touch as a rule
  for (let i = out.length - 2; i < out.length; i++) { out[i].minForce = -cap; out[i].maxForce = cap; }
  return made;
};

const ray = new CANNON.RaycastResult(), A = new CANNON.Vec3(), B = new CANNON.Vec3(), F = new CANNON.Vec3();
const fixed = b => { const br = b.userData?.breakable; return (b.type === CANNON.Body.STATIC || b.mass >= 1000) && !b.userData?.truck && !(br && (br.release || br.fragile)); }; // things that don't give way
const foot = t => t._foot || (t._foot = t.m.physics.boxes.reduce((e, [hx, , hz, c]) => ({ x: Math.max(e.x, Math.abs(c.x) + hx), z: Math.max(e.z, Math.abs(c.z) + hz) }), { x: 0, z: 0 }));

// After every physics step: trucks touching something solid carry on along it instead of digging in (Game's postStep).
export function glideTrucks(g) {
  const W = g.W, step = W.stepnumber - 1, dt = W.dt || 1 / 60;
  for (const t of g.trucks) {
    const b = t.body, pre = b.preHit; if (t.dead || t.sunk || t.dunk || t.righting || t.ghost > 0) { t.hop = null; continue; }
    if (t.hop) { stepHop(g, t, dt); continue; }
    if (!pre || pre.step !== step || t.up().y < .7) continue;
    // the contact it's going into hardest
    let best = null, most = -Infinity;
    for (const c of W.contacts) {
      const mine = c.bi === b; if (!mine && c.bj !== b || !fixed(mine ? c.bj : c.bi) || Math.abs(c.ni.y) > GLANCE.flat) continue;
      const s = mine ? -1 : 1, l = Math.hypot(c.ni.x, c.ni.z), nx = c.ni.x * s / l, nz = c.ni.z * s / l, into = -(pre.x * nx + pre.z * nz); // n points out of the wall
      if (into > most) { most = into; best = { c, mine, nx, nz, other: mine ? c.bj : c.bi }; }
    }
    if (!best) continue;
    const { nx, nz } = best, sp = Math.hypot(pre.x, pre.z), th = t.throttle || 0;
    b.quaternion.vmult(F.set(0, 0, 1), F); const fl = Math.hypot(F.x, F.z) || 1, way = sp > 1.5 ? Math.sign(pre.x * F.x + pre.z * F.z) || 1 : Math.sign(th) || 1, fx = F.x / fl * way, fz = F.z / fl * way;
    const dx = sp > 1.5 ? pre.x / sp : fx, dz = sp > 1.5 ? pre.z / sp : fz, square = -(dx * nx + dz * nz); // the way it's going, or trying to go
    if (square < .02 || sp <= 1.5 && Math.abs(th) < .2) continue; // moving off it already, or just parked against it
    const slick = best.other.userData?.slick; // a face built to turn trucks aside: no such thing as a crash into it
    if (square > GLANCE.square && !slick) { startHop(g, t, best, fx, fz, sp); continue; }
    let tx = dx + nx * square, tz = dz + nz * square; if (Math.hypot(tx, tz) < .08) { tx = -nz; tz = nx; } const tl = Math.hypot(tx, tz); // dead square on: either way will do tx /= tl; tz /= tl; // along the wall
    const along = pre.x * tx + pre.z * tz, want = slick ? Math.max(along, sp * .8, Math.abs(th) > .2 ? 4 : 0) : Math.max(0, along - GLANCE.bite * Math.max(0, most)), have = b.velocity.x * tx + b.velocity.z * tz;
    if (have < want) { b.velocity.x += tx * (want - have); b.velocity.z += tz * (want - have); }
    // bring the nose round, a touch past parallel so the throttle leads away from the wall
    const gx = tx + nx * .06, gz = tz + nz * .06, d = Math.atan2(fz * gx - fx * gz, fx * gx + fz * gz);
    if (fx * nx + fz * nz < .04) b.angularVelocity.y = Math.max(-GLANCE.turn, Math.min(GLANCE.turn, d * 9));
    b.wakeUp();
  }
}
// The nose met a corner or a post: cannon sees a flat bumper and stops it dead whatever the angle. Look down the middle of the
// truck instead. A face there that slants away is one to slide along; open road there means only the edge of the nose is caught,
// so step aside and carry on. Anything else is a proper crash.
function look(g, t, fx, fz, l, reach) { // l = metres to the left of the middle
  const p = t.body.position, x = p.x + fz * l, z = p.z - fx * l; ray.reset();
  g.W.raycastClosest(A.set(x, p.y, z), B.set(x + fx * reach, p.y, z + fz * reach), { collisionFilterMask: 1, skipBackfaces: true }, ray); return ray.hasHit;
}
function startHop(g, t, { other }, fx, fz, sp) {
  const b = t.body, e = foot(t), rx = fz, rz = -fx, reach = e.z + 2.2; let lo = Infinity, hi = -Infinity; // r = to the left of the way it's heading
  for (const k of g.W.contacts) {
    const m = k.bi === b; if (!m && k.bj !== b || (m ? k.bj : k.bi) !== other) continue;
    const r = m ? k.ri : k.rj, l = r.x * rx + r.z * rz; lo = Math.min(lo, l); hi = Math.max(hi, l);
  }
  let ox = fx, oz = fz, side = lo + hi > 0 ? 1 : -1, keep = GLANCE.hopKeep; // side it's caught on; (ox, oz) = the way out
  if (look(g, t, fx, fz, 0, reach)) {
    const n = ray.hitNormalWorld, l = Math.hypot(n.x, n.z); if (ray.body !== other || l < .8) return;
    const nx = n.x / l, nz = n.z / l, sq = -(fx * nx + fz * nz); if (sq > GLANCE.square || sq < .02) return;
    ox = fx + nx * sq; oz = fz + nz * sq; const k = Math.hypot(ox, oz); ox /= k; oz /= k; side = ox * rx + oz * rz > 0 ? -1 : 1; keep = k * .95;
  } else {
    const inner = side > 0 ? lo : -hi; if (inner < e.x * .15) return;
    for (const l of [-e.x * .5, -e.x, inner - 2 * e.x - .1]) if (look(g, t, fx, fz, l * side, reach)) return; // is the road open there, and is there room to step into?
  }
  t.hop = { x: -rx * side, z: -rz * side, ox, oz, v: sp * keep, other, t: 0, clear: 0 };
}
function stepHop(g, t, dt) {
  const h = t.hop, b = t.body, s = Math.max(GLANCE.hop, h.v * .5) * dt; b.wakeUp();
  const touching = g.W.contacts.some(c => c.bi === b && c.bj === h.other || c.bj === b && c.bi === h.other);
  // boxed in, or something else is in the way of the step: let it be a crash
  const blocked = g.W.contacts.some(c => { const m = c.bi === b, o = m ? c.bj : c.bi; return (m || c.bj === b) && o !== h.other && fixed(o) && Math.abs(c.ni.y) < GLANCE.flat && (c.ni.x * h.x + c.ni.z * h.z) * (m ? 1 : -1) > .3; });
  if ((h.t += dt) > .45 || blocked) { t.hop = null; return; }
  b.quaternion.vmult(F.set(0, 0, 1), F); const way = F.x * h.ox + F.z * h.oz < 0 ? -1 : 1, d = Math.atan2(F.z * way * h.ox - F.x * way * h.oz, F.x * way * h.ox + F.z * way * h.oz);
  b.angularVelocity.y = Math.max(-GLANCE.turn, Math.min(GLANCE.turn, d * 9));
  if (touching) { b.position.x += h.x * s; b.position.z += h.z * s; h.clear = 0; return; }
  if (++h.clear < 2) return;
  const v = b.velocity.x * h.ox + b.velocity.z * h.oz; if (v < h.v) { b.velocity.x += h.ox * (h.v - v); b.velocity.z += h.oz * (h.v - v); }
  t.hop = null;
}
