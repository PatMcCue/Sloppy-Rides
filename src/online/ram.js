// Two trucks, two computers, one crash.
//
// Each computer is the boss of its own truck, so your own steering never waits for the internet. The other truck is shown where it
// should be by now: the last thing they sent, carried forward by however old it is. Both screens then see a ram at nearly the same
// moment, and each works out the bump itself, at once.
// - Just after a crash, what arrives is still from before it. That is ignored until news from after the crash gets here; until then
//   this computer's own physics says where the other truck flies.
// - Now and then only one screen sees the hit (somebody swerved at the last moment). It tells the other, which then takes the bump late.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const NET = {
  maxAhead: 280,  // ms: never guess further ahead than this
  pull: 9,        // per second: how fast the other truck is brought to where it should be
  jump: 7,        // m: further off than this, it's put there
  after: 60,      // ms after a crash before their news counts as "from after it"
  ease: 350,      // ms over which it's trusted again
  longest: 900,   // ms: ...and no waiting longer than this
  episode: 400,   // ms apart before touching again counts as a new crash
  same: 350,      // ms: their crash and mine this close together are the same one
  hold: 90,       // ms to wait for my own screen to see it before taking the bump late
  least: 1.5,     // m/s: smaller bumps aren't worth telling
};
const N = 22, V3 = v => new THREE.Vector3(v.x, v.y, v.z);
const _q = new THREE.Quaternion(), _t = new THREE.Quaternion(), _d = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const rotY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c }; };
const F = { DEAD: 1, BOOST: 2, BRAKE: 4, STILL: 8, GHOST: 16 };

export class Ram {
  constructor(game, link) {
    this.g = game; this.link = link; this.me = game.fighters[0]; this.them = game.fighters[1]; this.last = null; this.seq = 0; this.seen = -1;
    this.inp = { throttle: 0, steer: 0, brake: false, boost: false }; this.sent = 0; this.lives = null;
    this.ep = null; this.eps = []; this.touchAt = -1e9; this.late = []; this.stats = { rams: 0, agreed: 0, missed: 0, off: 0, offMax: 0, snaps: 0 };
    game.fragLimit = game.timeLimit = 1e9; game.timeK = () => 1; // no slow motion or hit-stop: the two clocks have to run alike
    this.them.bot = { think: () => { this.them.stuckT = 0; return this.inp; } };
    const spawn = game.spawnFighter; game.spawnFighter = (f, first) => { spawn.call(game, f, first); this.dress(f); };
    for (const f of [this.me, this.them]) this.dress(f);
    game.W.addEventListener('postStep', () => this.step());
  }
  dress(f) {
    const t = f.truck; t.dmgScale = () => 1; if (f !== this.them) return;
    // only their computer knows how hurt they are; here a hit shows its number at once, and never wrecks them by itself
    t.damage = n => {
      if (t.dead || t.ghost > 0) return; const mine = t.lastHit?.by === this.me.truck && t.time - t.lastHit.t < .1; if (!mine) return;
      const lost = Math.min(n * (t.armor || 1), t.integrity - 1); if (this.ep) this.ep.lost += lost; if (lost > 0) { t.integrity -= lost; t.hurtT = t.time; t.onDamaged?.(lost); }
    };
    t.canLoseWheel = () => t.dead; t.unstick = t.nudge = () => {};
  }

  // ---------- mine, out ----------
  send(now, still = false) {
    const t = this.me.truck, b = t.body, i = this.g.lastInput || {}, buf = new ArrayBuffer(8 + N * 4), D = new Float64Array(buf, 0, 1), A = new Float32Array(buf, 8);
    D[0] = now; const p = b.position, q = b.quaternion, v = b.velocity, w = b.angularVelocity; if (still && !this.stillFrom) this.stillFrom = now; if (!still) this.stillFrom = 0;
    A.set([++this.seq, p.x, p.y, p.z, q.x, q.y, q.z, q.w, still ? 0 : v.x, still ? 0 : v.y, still ? 0 : v.z, still ? 0 : w.x, still ? 0 : w.y, still ? 0 : w.z, still ? 0 : i.throttle || 0, still ? 0 : i.steer || 0,
      (t.dead ? F.DEAD : 0) | (t.boosting && !still ? F.BOOST : 0) | (i.brake ? F.BRAKE : 0) | (still ? F.STILL : 0) | (t.ghost > 0 ? F.GHOST : 0), t.integrity, this.me.deaths, this.me.kills, t.contacts, 0]);
    this.link.send(buf); this.sent = now;
  }
  // ---------- theirs, in ----------
  state(buf) {
    if (buf.byteLength !== 8 + N * 4) return; const at = new Float64Array(buf, 0, 1)[0], A = new Float32Array(buf, 8); if (!Number.isFinite(at) || !A.every(Number.isFinite) || A[0] <= this.seen) return; this.seen = A[0];
    this.last = { at, p: { x: A[1], y: A[2], z: A[3] }, q: { x: A[4], y: A[5], z: A[6], w: A[7] }, v: { x: A[8], y: A[9], z: A[10] }, w: { x: A[11], y: A[12], z: A[13] }, fl: A[16], hp: A[17], deaths: A[18], ground: A[20] >= 2 };
    Object.assign(this.inp, { throttle: A[14], steer: A[15], brake: !!(A[16] & F.BRAKE), boost: !!(A[16] & F.BOOST) });
  }
  /** Where their truck should be at `now`, from the last thing they sent. */
  ahead(now) {
    const s = this.last, age = Math.max(0, Math.min(NET.maxAhead, now - this.link.mine(s.at))) / 1000, turn = s.ground ? s.w.y * age : 0, v = rotY(s.v, turn / 2);
    _t.set(s.q.x, s.q.y, s.q.z, s.q.w); if (turn) _t.premultiply(_d.setFromAxisAngle(UP, turn));
    return { x: s.p.x + v.x * age, y: s.p.y + (s.ground ? 0 : s.v.y * age - 10 * age * age), z: s.p.z + v.z * age, v: rotY(s.v, turn), w: s.w, q: _t };
  }
  before(dt, now) {
    const g = this.g, f = this.them, t = f.truck, b = t.body, s = this.last; if (f.respawnAt) f.respawnAt = Infinity; // they come back when they say so
    this.late = this.late.filter(h => { if (this.match(h)) return false; if (now - h.got < NET.hold) return true; this.bump(h); return false; });
    if (!s) return; t.nitro = 100; t.dry = false;
    const dead = !!(s.fl & F.DEAD);
    if (this.lives == null) this.lives = s.deaths;
    if (dead && !t.dead) { t.lastHit = { by: this.me.truck, t: t.time }; t.integrity = 0; this.lives = s.deaths; t.totaled(); t.onTotaled(t, this.me.truck, 'Rammed'); return; }
    if (!dead && t.dead) { f.deaths = s.deaths; g.spawnFighter(f); this.put(s); return; }
    if (dead) return; f.deaths = s.deaths;
    if (s.hp < t.integrity || now - this.touchAt > 700) t.integrity = Math.max(1, s.hp);
    if (g.hold) { this.put(s); return; }
    const a = this.ahead(now), dx = a.x - b.position.x, dy = a.y - b.position.y, dz = a.z - b.position.z, off = Math.hypot(dx, dz);
    // after a crash: my own physics until there's news from after it, then ease back to theirs
    const hit = this.ep?.at ?? -1e9, fresh = this.link.mine(s.at) - hit; let k = 1;
    if (now - hit < NET.longest) k = fresh < NET.after ? 0 : Math.min(1, (fresh - NET.after) / NET.ease);
    if (now - this.touchAt < 100) k = Math.min(k, .35); // still leaning on each other: a light hand, or they'd shove like a wall
    if (off > NET.jump && k > .5) { this.stats.snaps++; this.put({ ...s, p: a, q: _t.clone(), v: a.v }); return; }
    if (k > .99) { this.stats.off += (off - this.stats.off) * .02; this.stats.offMax = Math.max(this.stats.offMax * .999, off); }
    if (k <= 0) return; b.wakeUp(); const P = NET.pull, cap = Math.min(1, 14 / (off * P + 1e-6)), mix = (have, want) => have + (want - have) * k;
    b.velocity.x = mix(b.velocity.x, a.v.x + dx * P * cap); b.velocity.z = mix(b.velocity.z, a.v.z + dz * P * cap);
    if (!s.ground || Math.abs(dy) > .35) b.velocity.y = mix(b.velocity.y, a.v.y + dy * P);
    _q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w).invert().premultiply(_t); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w);
    const w = b.angularVelocity; w.x = mix(w.x, a.w.x + _q.x * 2 * P); w.y = mix(w.y, a.w.y + _q.y * 2 * P); w.z = mix(w.z, a.w.z + _q.z * 2 * P);
  }
  put(s) {
    const b = this.them.truck.body; b.wakeUp(); for (const p of [b.position, b.previousPosition, b.interpolatedPosition]) p.set(s.p.x, s.p.y, s.p.z);
    for (const q of [b.quaternion, b.previousQuaternion, b.interpolatedQuaternion]) q.set(s.q.x, s.q.y, s.q.z, s.q.w); b.velocity.set(s.v.x, s.v.y, s.v.z); b.angularVelocity.set(s.w.x, s.w.y, s.w.z);
  }
  // ---------- crashes ----------
  step() { // after every physics step
    const A = this.me.truck.body, B = this.them.truck.body, now = performance.now(); let c = null;
    if (!this.me.truck.dead && !this.them.truck.dead) for (const k of this.g.W.contacts) if (k.bi === A && k.bj === B || k.bi === B && k.bj === A) { c = k; break; }
    if (c) {
      if (now - this.touchAt > NET.episode) {
        const mine = c.bi === A, r = mine ? c.ri : c.rj, s = mine ? 1 : -1, was = this.pre || V3(B.velocity);
        this.ep = { at: now, end: now, v0: was, lost: 0, p: new THREE.Vector3(A.position.x + r.x, A.position.y + r.y, A.position.z + r.z), n: new THREE.Vector3(c.ni.x * s, 0, c.ni.z * s).normalize(), left: 3, told: false };
        this.eps.push(this.ep); if (this.eps.length > 8) this.eps.shift();
      }
      this.touchAt = this.ep.end = now;
    }
    const e = this.ep; if (e && !e.told && --e.left <= 0) this.tell(e);
    this.pre = V3(B.velocity);
  }
  tell(e) {
    e.told = true; const v = this.them.truck.body.velocity, dv = [v.x - e.v0.x, v.z - e.v0.z], k = Math.hypot(...dv); if (k < NET.least) return; this.stats.rams++;
    this.link.send({ k: 'ram', at: e.at, dv, lost: e.lost, p: e.p.toArray(), n: e.n.toArray() }, true);
  }
  match(h) { const e = this.eps.find(e => h.at > e.at - NET.same && h.at < e.end + NET.same); if (!e) return false; this.stats.agreed++; /* my screen had us touching around then */ return true; }
  heard(d) {
    const nums = [d.at, d.lost, ...[].concat(d.dv, d.p, d.n)]; if (nums.length !== 10 || !nums.every(Number.isFinite)) return;
    const h = { at: this.link.mine(d.at), got: performance.now(), dv: d.dv, lost: Math.max(0, Math.min(60, d.lost)), p: new THREE.Vector3(...d.p), n: new THREE.Vector3(...d.n) }; if (!this.match(h)) this.late.push(h);
  }
  bump(h) { // they hit me, and my screen never showed it
    this.stats.missed++; const t = this.me.truck, b = t.body; if (t.dead || t.ghost > 0) return; const k = Math.min(1, 14 / (Math.hypot(...h.dv) + 1e-6));
    b.wakeUp(); b.velocity.x += h.dv[0] * k; b.velocity.z += h.dv[1] * k; t.lastHit = { by: this.them.truck, t: t.time };
    const at = t.center().addScaledVector(h.n, -1.2).setY(h.p.y); if (h.lost > .3) t.impact(at, h.n.clone(), Math.min(2.4, h.lost / 5), 'ram');
    this.ep = { at: performance.now(), v0: V3(this.them.truck.body.velocity), lost: 0, told: true, end: 0 };
  }
}
