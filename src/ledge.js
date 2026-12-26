// Trucks hung up on the edge of something high (a deck, a roof, a stack of containers): two wheels over nothing, belly on the
// edge, engine howling. After half a second of that they get a hop: off the edge, or back onto the deck if only one corner is over.
// A level with drops asks for it once with ledges(g). It costs nothing unless a truck is nearly standing still with a wheel in the air or tipped over an edge.
import * as CANNON from 'cannon-es';

export const LEDGE = { wait: .5, drop: 1.1, push: 4, lift: 2.4 }; // seconds hung, how far down counts as "over nothing", the hop
const p = new CANNON.Vec3(), q = new CANNON.Vec3();
export function ledges(g) {
  if (g.ledged) return; g.ledged = true;
  (g.tickers ||= []).push(dt => {
    for (const t of g.trucks) {
      const b = t.body, v = b.velocity;
      if (t.dead || t.righting || t.contacts >= 4 && t.up().y > .85 || v.x * v.x + v.y * v.y + v.z * v.z > 5 || b.position.y < 1.5) { t.hungT = 0; continue; }
      if ((t.hungT = (t.hungT || 0) + dt) < LEDGE.wait) continue; t.hungT = 0;
      const e = t._foot || (t._foot = t.m.physics.boxes.reduce((m, [hx, , hz, c]) => ({ x: Math.max(m.x, Math.abs(c.x) + hx), z: Math.max(m.z, Math.abs(c.z) + hz) }), { x: 0, z: 0 }));
      const c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, k]) => { b.quaternion.vmult(p.set(e.x * .85 * i, 0, e.z * .8 * k), q); return { x: q.x, z: q.z, y: g.groundAt(b.position.x + q.x, b.position.z + q.z, b.position.y + 1) ?? -99 }; });
      const top = Math.max(...c.map(o => o.y)), low = c.filter(o => top - o.y > LEDGE.drop); if (!low.length || low.length === 4) continue;
      let x = 0, z = 0; for (const o of low) { x += o.x; z += o.z; } const l = Math.hypot(x, z) || 1, s = low.length === 1 ? -1 : 1; // which way is off
      b.wakeUp(); v.x = x / l * LEDGE.push * s; v.z = z / l * LEDGE.push * s; v.y = LEDGE.lift; b.angularVelocity.scale(.3, b.angularVelocity);
    }
  });
}
