// Quirks: the silly interactive stuff dotted around each level.
// Tube men flail and deflate, bouncy castles launch you, the strongman bell measures your ram,
// gumball machines spill, cows wander (and tip), pitching machines throw baseballs at you.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from './shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, addOutline } from './kit.js';
import { Breakable } from './props.js';
import { sfx } from './fx.js';
import { shrinkCanvas } from './lowmem.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const TEX = new Map();
function tex(key, w, h, draw) {
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(shrinkCanvas(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; TEX.set(key, t); return t;
}
function label(g, text, x, y, size, color, font = 'Bungee, Impact, sans-serif') { g.font = `900 ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, x, y); }
const out = (m, w = .03) => { m.castShadow = true; addOutline(m, w); return m; };
const fighterOf = (g, t) => g.fighters.find(f => f.truck === t);
const score = (g, t, pts, what, at) => { const f = fighterOf(g, t); if (f?.human) g.addScore(pts, what, at, f); };

// Which quirks each level gets, and where. Each one belongs somewhere for a reason; nothing is dropped at random.
// [kind, how many, x, z, search radius]: a spot is found near (x, z) on open, flat ground away from props, pickups
// and spawns. If there isn't room, it's left out rather than put somewhere it doesn't belong.
const PLAN = {
  // the junkyard is where old mattresses go to die; the depot platform has a gumball machine by the benches
  railyard: [['mattress', 1, 70, 42, 14], ['gumball', 1, -46, -3, 5]],
  // a JUGS-style pitching machine on each end of the practice field; the cancelled homecoming fair's strongman bell in the student lot
  school: [['pitcher', 1, -86, -10, 6], ['pitcher', 1, -14, -10, 6], ['striker', 1, 52, 30, 10]],
  // cows in the pasture inside the split-rail fence by the farm
  rally: [['cow', 4, 20, 37, 9]],
  // boardwalk midway: the strongman bell by the bumper cars, gumball machines outside the shops
  pier: [['striker', 1, 30, 22, 8], ['gumball', 1, -36, 23, 6], ['gumball', 1, 48, 23, 6]],
  // the dying mall: a tube man out front of each store with a closing-down sale, gumball machines by the entrance doors
  mall: [['tubeMan', 1, -46, -51, 6], ['tubeMan', 1, 26, -51, 6], ['gumball', 1, -7, -55, 4], ['gumball', 1, 7, -55, 4]], // Sole Proprietor and Candle Barn are closing
  // the drive-in: gumball machines by the snack shack door. No cows, no bounce house, no tube men.
  drivein: [['gumball', 2, 0, -19, 5]],
  // the ice-fishing derby: a gumball machine on the Walleye Lodge porch, nothing silly out on the ice
  lake: [['gumball', 1, 33, -63, 5]],
  // summer camp: nothing from the quirk box (Pat, 2026-12-12: the bounce house belongs only at the park)
  camp: [],
  // the truck stop: tube men selling the gas station's GRAND RE-OPENING to the highway, open-range cattle out past
  // the road, a pile of motel mattresses dumped behind the Sleep-Eezy
  desert: [['tubeMan', 2, -28, -9, 9], ['cow', 3, 50, 72, 14], ['mattress', 1, -62, -54, 8]],
  // a birthday party on the Great Lawn, bounce house and all. The ONLY bounce house in the game (Pat's call).
  park: [['castle', 1, 0, -64, 10]],
  // the campus: nothing from the quirk box; it has its own (bike racks, the Quad's chairs, the freight)
  campus: [],
};

export function placeQuirks(g) {
  const plan = PLAN[g.level.id]; if (!plan) return;
  g.quirks = []; const taken = [], before = new Set(g.S.children);
  for (const [kind, n, ax, az, ar] of plan) for (let i = 0; i < n; i++) {
    const r = { castle: 4.5, mattress: 3.5, striker: 3, pitcher: 3, cow: 3, tubeMan: 1.8, gumball: 1.2 }[kind];
    const s = findSpot(g, r, taken, ax, az, ar); if (!s) continue;
    taken.push({ ...s, r, kind });
    const q = BUILD[kind](g, s.x, s.y, s.z, s.yaw); if (q) { q.kind = kind; q.pos = V(s.x, s.y, s.z); g.quirks.push(q); }
  }
  // animated bits must not be merged into the static scene
  (g.noBake || (g.noBake = [])).push(...g.S.children.filter(c => !before.has(c)));
  if (!g.quirks.length) return;
  (g.tickers || (g.tickers = [])).push(dt => { for (const q of g.quirks) q.update?.(dt); });
}

// nearest free spot to (ax, az) within ar metres; spirals out so things sit where they were meant to
export function findSpot(g, r, taken, ax, az, ar) {
  const static_ = g.W.bodies.filter(b => b.type === CANNON.Body.STATIC && !b.userData?.isFloor && b !== g.terrainBody && b.collisionResponse !== false);
  const avoid = [...(g.spawns || [g.spawn]).map(s => [s.pos.x, s.pos.z, 6]), ...g.pickupSpots.map(p => [p.pos ? p.pos.x : p.x, p.pos ? p.pos.z : p.z, 3])];
  for (let tries = 0; tries < 260; tries++) {
    const d = tries ? Math.sqrt(tries / 260) * ar : 0, a = tries * 2.4 + Math.random() * .5, x = ax + Math.cos(a) * d, z = az + Math.sin(a) * d;
    if (g.isWater?.(x, z) || g.isWater?.(x + r, z) || g.isWater?.(x - r, z) || g.isWater?.(x, z + r) || g.isWater?.(x, z - r)) continue;
    const h = g.heightAt(x, z), y = g.groundAt(x, z, h + 2.5);
    if (y == null || Math.abs(y - h) > .4) continue;
    if (Math.abs(g.heightAt(x + r, z) - h) > .6 || Math.abs(g.heightAt(x - r, z) - h) > .6 || Math.abs(g.heightAt(x, z + r) - h) > .6 || Math.abs(g.heightAt(x, z - r) - h) > .6) continue;
    if (taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r + (t.kind === 'cow' ? 1 : 2.5))) continue;
    if (avoid.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + r)) continue;
    if (g.breakables.some(b => { const c = b.center(); return Math.hypot(c.x - x, c.z - z) < r + Math.min(b.radius, 4) * .7 + .3; })) continue;
    if (static_.some(b => b.aabb.lowerBound.x < x + r + .5 && b.aabb.upperBound.x > x - r - .5 && b.aabb.lowerBound.z < z + r + .5 && b.aabb.upperBound.z > z - r - .5 && b.aabb.upperBound.y > y + .15 && b.aabb.lowerBound.y < y + 4)) continue;
    return { x, y, z, yaw: Math.atan2(ax - x, az - z) || Math.random() * 6.28 };
  }
  return null;
}

// trucks moving through a circle, with a per-truck cooldown
function* trucksIn(g, x, z, r, y, h = 3) {
  for (const t of g.trucks) { if (t.dead) continue; const p = t.body.position; if ((p.x - x) ** 2 + (p.z - z) ** 2 < r * r && Math.abs(p.y - y - 1) < h) yield t; }
}

// ---------------- the wacky waving inflatable tube guy ----------------
function tubeMan(g, x, y, z) {
  const col = pick([['#ff3b2f', '#ffd23a'], ['#28c76f', '#fff04a'], ['#2f7bff', '#ff4fb4'], ['#ff8a1c', '#3be0ff'], ['#c54bff', '#a8ff3b']]);
  const root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = rnd(0, 6.28); g.S.add(root);
  // the blower: a squat box fan with a grille and a sign
  const word = { mall: 'SALE!', desert: 'GAS!' }[g.level.id] || 'WOW!';
  const sign = tex('tubesign' + col[0] + word, 128, 64, (c, w, h) => { c.fillStyle = col[1]; c.fillRect(0, 0, w, h); label(c, word, w / 2, h / 2 + 2, 30, '#111'); });
  const fan = out(new THREE.Mesh(new Cyl(.55, .62, .55, 18), toon('#3a3a40'))); fan.position.y = .28; root.add(fan);
  const grille = new THREE.Mesh(new Cyl(.5, .5, .02, 18), toon('#888')); grille.position.y = .56; root.add(grille);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), toon('#fff', { map: sign })); plate.position.set(0, .28, .63); root.add(plate);
  // the body: stacked segments, each a child of the last so the wave travels up
  const mat = toon(col[0]), mat2 = toon(col[1]), segs = []; let parent = root, py = .56;
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Group(); s.position.y = i ? .5 : py; parent.add(s);
    const rr = .24 - i * .006, m = out(new THREE.Mesh(new Cyl(rr, rr + .01, .52, 12), i % 3 === 2 ? mat2 : mat), .02); m.position.y = .25; s.add(m);
    segs.push(s); parent = s;
  }
  // face on the top segment
  const face = tex('tubeface', 128, 128, (c, w, h) => {
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(40, 50, 18, 24, 0, 0, 7); c.ellipse(88, 50, 18, 24, 0, 0, 7); c.fill();
    c.fillStyle = '#111'; c.beginPath(); c.arc(44, 56, 9, 0, 7); c.arc(84, 54, 9, 0, 7); c.fill();
    c.strokeStyle = '#111'; c.lineWidth = 7; c.beginPath(); c.arc(64, 78, 26, .2, Math.PI - .2); c.stroke();
  });
  const fm = new THREE.Mesh(new THREE.PlaneGeometry(.42, .42), toon('#fff', { map: face, alphaTest: .5 })); fm.material.transparent = false;
  fm.position.set(0, .3, .235); segs[8].add(fm);
  // hair tuft
  for (let k = 0; k < 5; k++) { const h = new THREE.Mesh(new Cone(.06, .35, 5), mat2); h.position.set(rnd(-.12, .12), .58, rnd(-.12, .12)); h.rotation.set(rnd(-.6, .6), 0, rnd(-.6, .6)); segs[8].add(h); }
  // arms: two noodles off segment 6
  const arms = [-1, 1].map(sd => {
    const a = []; let p = segs[6];
    for (let i = 0; i < 4; i++) { const s = new THREE.Group(); if (!i) { s.position.set(sd * .2, .35, 0); s.rotation.z = -sd * 1.3; } else s.position.y = .36; p.add(s); const m = new THREE.Mesh(new Cyl(.09, .1, .38, 8), mat); m.position.y = .18; s.add(m); a.push(s); p = s; }
    return a;
  });
  let t = rnd(0, 9), air = 1, downT = 0, scored = false;
  return {
    update(dt) {
      t += dt;
      if (downT > 0) { downT -= dt; air = Math.max(0, air - dt * 2.2); if (downT <= 0) { sfx.inflate?.(root.position); scored = false; } }
      else air = Math.min(1, air + dt * .9);
      const fl = air, droop = 1 - air;
      segs.forEach((s, i) => {
        const w = Math.sin(t * 5.2 - i * .75) * .2 + Math.sin(t * 2.3 - i * .4) * .14;
        s.rotation.z = w * fl + droop * (i ? .32 : 1.25); s.rotation.x = Math.sin(t * 3.7 - i * .9) * .12 * fl + droop * (i % 2 ? .2 : -.1);
        s.scale.set(1 + droop * .25, .35 + .65 * air + (i ? 0 : 0), 1 + droop * .25);
      });
      arms.forEach((a, k) => a.forEach((s, i) => { if (i) s.rotation.z = Math.sin(t * 7 + i + k * 2) * .7 * fl + droop * .9; else s.rotation.x = Math.sin(t * 4 + k) * .5 * fl; }));
      if (downT <= 0 && air > .7) for (const tr of trucksIn(g, root.position.x, root.position.z, 1.9, y)) {
        if (Math.abs(tr.speed()) < 2.5) continue;
        downT = 14; sfx.deflate?.(root.position); g.fx.emit('dust', root.position.clone().setY(y + .5), { vel: V(0, 2, 0), size: 1, grow: 3, life: .8 });
        if (!scored) { scored = true; score(g, tr, 150, 'Tube guy deflated', root.position); }
        break;
      }
    },
  };
}

// ---------------- bouncy castle / mattress pile: a launch pad ----------------
function bouncer(g, x, y, z, kind) {
  const root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = rnd(0, 6.28); g.S.add(root);
  const squish = new THREE.Group(); root.add(squish); let R;
  if (kind === 'castle') {
    R = 3.4;
    const stripes = tex('castle', 256, 128, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#ffd93a' : '#ff3a6e'; c.fillRect(i * w / 8, 0, w / 8, h); } c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, 0, w, h * .12); });
    const banner = tex('castlesign', 512, 96, (c, w, h) => { c.fillStyle = '#2a7fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(6, 6, w - 12, h - 12); label(c, 'BOUNCE HOUSE · NO SHOES · NO TRUCKS', w / 2, h / 2 + 3, 30, '#fff'); });
    const floor = out(new THREE.Mesh(new Box(6, .7, 6, 6, 1, 6), toon('#2a7fff'))); floor.position.y = .35; squish.add(floor);
    for (const [px, pz] of [[-2.7, -2.7], [2.7, -2.7], [-2.7, 2.7], [2.7, 2.7]]) {
      const tw = out(new THREE.Mesh(new Cyl(.55, .6, 3.2, 14), toon('#fff', { map: stripes }))); tw.position.set(px, 1.9, pz); squish.add(tw);
      const cap = out(new THREE.Mesh(new Cone(.75, 1, 14), toon('#ff3a6e'))); cap.position.set(px, 4, pz); squish.add(cap);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(.5, .3), toon('#ffd93a', { side: THREE.DoubleSide })); fl.position.set(px + .25, 4.7, pz); squish.add(fl);
    }
    for (const [px, pz, ry] of [[0, -2.75, 0], [-2.75, 0, Math.PI / 2], [2.75, 0, Math.PI / 2]]) { const w = out(new THREE.Mesh(new Box(4.6, 1.6, .35), toon('#fff', { map: stripes }))); w.position.set(px, 1.5, pz); w.rotation.y = ry; squish.add(w); }
    const ban = new THREE.Mesh(new THREE.PlaneGeometry(4.4, .8), toon('#fff', { map: banner })); ban.position.set(0, 2.7, -2.56); squish.add(ban);
    // the open front has a ramp so you can drive in
    const ramp = out(new THREE.Mesh(new Box(3, .35, 2.2), toon('#ff3a6e'))); ramp.position.set(0, .15, 3.6); ramp.rotation.x = .18; squish.add(ramp);
    // the blower and its hose
    const bl = out(new THREE.Mesh(new Box(.7, .6, .9), toon('#d24a2a'))); bl.position.set(3.6, .3, -1); root.add(bl);
    const hose = new THREE.Mesh(new Cyl(.18, .18, 1.2, 10).rotateZ(Math.PI / 2), toon('#333')); hose.position.set(3.1, .4, -1); root.add(hose);
  } else {
    // a slumped pile of old mattresses behind the depot: springs poking out, stains, a sign someone spray-painted
    R = 2.8;
    const tick = tex('mattress', 256, 128, (c, w, h) => {
      c.fillStyle = '#e8e0cc'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,110,150,.5)'; c.lineWidth = 2;
      for (let i = 0; i < w; i += 18) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 30, h); c.stroke(); }
      for (let i = 0; i < 5; i++) { c.fillStyle = `rgba(${120 + Math.random() * 60},${90 + Math.random() * 40},40,${.15 + Math.random() * .25})`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 30, 6 + Math.random() * 18, Math.random() * 3, 0, 7); c.fill(); }
      c.fillStyle = '#7a6aa0'; c.fillRect(0, 0, w, 6); c.fillRect(0, h - 6, w, 6);
    });
    for (let i = 0; i < 5; i++) {
      const m = out(new THREE.Mesh(new Box(3.6, .42, 2.4, 4, 1, 3), toon(pick(['#fff', '#f4ecd8', '#eadff0']), { map: tick })));
      m.position.set(rnd(-.4, .4), .21 + i * .42, rnd(-.4, .4)); m.rotation.set(rnd(-.05, .05), rnd(-.5, .5), rnd(-.05, .05)); squish.add(m);
    }
    for (let i = 0; i < 6; i++) { const sp = new THREE.Mesh(new THREE.TorusGeometry(.08, .015, 4, 8, Math.PI * 3), chrome()); sp.position.set(rnd(-1.4, 1.4), 2.15, rnd(-.9, .9)); sp.rotation.x = Math.PI / 2; squish.add(sp); }
    const s = tex('mattsign', 256, 96, (c, w, h) => { c.fillStyle = '#5a3a2a'; c.fillRect(0, 0, w, h); label(c, 'FREE', w / 2, h / 2 - 12, 34, '#f4f0e0', '"Permanent Marker", "Comic Sans MS", cursive'); label(c, '(do not jump)', w / 2, h / 2 + 22, 20, '#ffd84a', '"Permanent Marker", "Comic Sans MS", cursive'); });
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .45), toon('#fff', { map: s })); sg.position.set(0, 1.1, 1.62); squish.add(sg);
    const post = new THREE.Mesh(new Box(.08, 1.1, .08), toon('#4a3020')); post.position.set(0, .55, 1.6); squish.add(post);
  }
  let sq = 0; const cool = new Map();
  return {
    update(dt) {
      sq = Math.max(0, sq - dt * 3); const k = Math.sin(sq * Math.PI) * sq;
      squish.scale.set(1 + k * .12, 1 - k * .3, 1 + k * .12);
      for (const tr of trucksIn(g, x, z, R, y, 3.5)) {
        if ((cool.get(tr) || 0) > g.time || tr.body.velocity.y > 3) continue;
        cool.set(tr, g.time + 1.4); sq = 1;
        const v = tr.body.velocity, sp = Math.hypot(v.x, v.z);
        v.y = 11 + Math.min(6, sp * .25); tr.body.angularVelocity.set(rnd(-.8, .8), rnd(-1.5, 1.5), rnd(-.8, .8)); tr.body.wakeUp();
        sfx.boing?.(tr.center(), kind === 'castle' ? 1 : .7);
        if (!tr._bounced) { tr._bounced = true; score(g, tr, 50, kind === 'castle' ? 'BOING!' : 'Mattress launch', tr.center()); }
      }
    },
  };
}

// ---------------- the high striker: ram the pad, see how high the puck goes ----------------
function striker(g, x, y, z) {
  const root = new THREE.Group(); root.position.set(x, y, z); root.rotation.y = rnd(0, 6.28); g.S.add(root);
  const scale = tex('striker', 128, 1024, (c, w, h) => {
    c.fillStyle = '#f4ead0'; c.fillRect(0, 0, w, h);
    const marks = ['HERO', 'STRONGMAN', 'BRUISER', 'NOT BAD', 'MEH', 'TOASTER', 'PICKLE', 'WIMP'];
    marks.forEach((m, i) => { const yy = 40 + i * (h - 80) / (marks.length - 1); c.fillStyle = ['#d62a1e', '#ff7a1a', '#ffc21a', '#3ab04a', '#2a8ae0', '#7a5ad0', '#4a8a2a', '#888'][i]; c.fillRect(8, yy - 46, w - 16, 92); label(c, m, w / 2, yy, m.length > 7 ? 15 : 20, '#fff'); });
  });
  const tower = out(new THREE.Mesh(new Box(.5, 6, .25), toon('#fff', { map: scale }))); tower.position.set(0, 3.4, 0); root.add(tower);
  const rail = new THREE.Mesh(new Cyl(.03, .03, 6, 6), chrome()); rail.position.set(0, 3.4, .2); root.add(rail);
  const bell = out(new THREE.Mesh(new Ball(.32, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), chrome())); bell.position.set(0, 6.7, .1); root.add(bell);
  const bulbs = []; for (let i = 0; i < 10; i++) { const b = new THREE.Mesh(new Ball(.05, 6, 4), new THREE.MeshBasicMaterial({ color: '#553' })); b.position.set(i % 2 ? .3 : -.3, .6 + i * .6, .05); root.add(b); bulbs.push(b); }
  const puck = out(new THREE.Mesh(new Box(.22, .18, .14), toon('#d62a1e'))); puck.position.set(0, .7, .22); root.add(puck);
  const base = out(new THREE.Mesh(new Box(1.4, .4, 1.2), toon('#7a2a1a'))); base.position.y = .2; root.add(base);
  const pad = out(new THREE.Mesh(new Cyl(.42, .5, .25, 14), toon('#222'))); pad.position.set(0, .5, .1); root.add(pad);
  const top = tex('strikertop', 256, 96, (c, w, h) => { c.fillStyle = '#d62a1e'; c.fillRect(0, 0, w, h); label(c, 'TEST YOUR', w / 2, 28, 24, '#ffd84a'); label(c, 'RAM', w / 2, 66, 34, '#fff'); });
  const sg = out(new THREE.Mesh(new Box(1.4, .55, .1), toon('#fff', { map: top }))); sg.position.set(0, 7.3, 0); root.add(sg);
  const body = new CANNON.Body({ mass: 0 }); body.addShape(new CANNON.Box(new CANNON.Vec3(.35, 3.6, .2)), new CANNON.Vec3(0, 3.6, 0)); body.position.set(x, y, z); body.quaternion.setFromEuler(0, root.rotation.y, 0); g.W.addBody(body);
  let h = 0, peak = 0, rise = 0, cool = 0, blink = 0;
  const fwd = V(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
  const padAt = root.position.clone().addScaledVector(fwd, 1.1);
  return {
    update(dt) {
      cool -= dt; blink = Math.max(0, blink - dt);
      if (rise > 0) { h += (peak - h) * Math.min(1, dt * 9); rise -= dt; if (rise <= 0 && peak >= .97) { sfx.ding?.(bell.getWorldPosition(V(0, 0, 0))); blink = 3; } }
      else h = Math.max(0, h - dt * .9);
      puck.position.y = .7 + h * 5.8;
      bulbs.forEach((b, i) => b.material.color.set(blink > 0 ? ((i + Math.floor(blink * 12)) % 2 ? '#ffe84a' : '#ff3a2a') : (i / 10 < h ? '#ffd84a' : '#443')));
      if (cool > 0) return;
      for (const tr of trucksIn(g, x, z, 4.4, y)) {
        const v = tr.body.velocity, bp = tr.body.position, sp = Math.hypot(v.x, v.z); if (sp < 4 || (x - bp.x) * v.x + (z - bp.z) * v.z <= 0) continue; // must be heading at it
        cool = 2.5; peak = Math.min(1, (sp - 4) / 15); rise = .6; sfx.thunk?.(padAt, .6 + peak * .6);
        const rank = ['WIMP', 'PICKLE', 'TOASTER', 'MEH', 'NOT BAD', 'BRUISER', 'STRONGMAN', 'HERO'][Math.min(7, Math.floor(peak * 7.99))];
        const f = fighterOf(g, tr); if (f?.human) { if (peak >= .97) score(g, tr, 400, 'RANG THE BELL', padAt); else g.say(`Test your ram: ${rank}`); }
        break;
      }
    },
  };
}

// ---------------- gumball machine: smash it and it spills a few dozen bouncing gumballs ----------------
function gumball(g, x, y, z) {
  const grp = new THREE.Group(); grp.position.set(x, y, z); grp.rotation.y = rnd(0, 6.28);
  const plate = tex('gumplate', 128, 64, (c, w, h) => { c.fillStyle = '#d62a1e'; c.fillRect(0, 0, w, h); label(c, '25¢', w / 2, h / 2 + 2, 30, '#fff'); });
  const stand = new THREE.Mesh(new Cyl(.1, .14, 1, 10), chrome()); stand.position.y = .5; grp.add(stand);
  const foot = new THREE.Mesh(new Cyl(.4, .45, .08, 16), toon('#b01a12')); foot.position.y = .04; grp.add(foot);
  const box = out(new THREE.Mesh(new Box(.6, .55, .6), toon('#d62a1e'))); box.position.y = 1.27; grp.add(box);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(.36, .18), toon('#fff', { map: plate })); pl.position.set(0, 1.35, .305); grp.add(pl);
  const knob = new THREE.Mesh(new Cyl(.09, .09, .08, 12).rotateX(Math.PI / 2), chrome()); knob.position.set(0, 1.15, .33); grp.add(knob);
  const globe = new THREE.Mesh(new Ball(.48, 20, 14), new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .28, roughness: .05, metalness: 0 })); globe.position.y = 1.98; grp.add(globe);
  const cols = ['#ff3a3a', '#ffd23a', '#3ad06a', '#3a8aff', '#ff6ad0', '#ffffff', '#ff8a1a'];
  const balls = new THREE.InstancedMesh(new Ball(.075, 8, 6), toon('#fff'), 60);
  for (let i = 0; i < 60; i++) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * .38, yy = rnd(-.4, .25); balls.setMatrixAt(i, new THREE.Matrix4().setPosition(Math.cos(a) * r, 1.98 + yy, Math.sin(a) * r)); balls.setColorAt(i, new THREE.Color(pick(cols))); }
  grp.add(balls);
  const cap = new THREE.Mesh(new Ball(.16, 12, 8, 0, 6.3, 0, 1.6), toon('#d62a1e')); cap.position.y = 2.42; grp.add(cap);
  const body = new CANNON.Body({ mass: 0, material: g.mats.prop }); body.addShape(new CANNON.Cylinder(.4, .4, 2.5, 10)); body.position.set(x, y + 1.25, z); g.W.addBody(body);
  g.S.add(grp); g.dynamic(grp, body); grp.position.y = y + 1.25; for (const c of grp.children) c.position.y -= 1.25;
  const br = new Breakable(g, { obj: grp, body, hp: 18, name: 'Gumball machine', mat: 'glass', points: 120, size: .6, release: { mass: 60 }, keep: [balls, globe] });
  br.onBreak = () => {
    globe.visible = false; balls.visible = false; sfx.glass(br.center()); sfx.gumballs?.(br.center());
    const c = br.center(), geo = new Ball(.09, 8, 6);
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(geo, toon(pick(cols))); const b = new CANNON.Body({ mass: .4, material: g.mats.bouncy || g.mats.prop, linearDamping: .05 });
      b.addShape(new CANNON.Sphere(.09)); b.position.set(c.x + rnd(-.3, .3), c.y + .7 + rnd(-.2, .3), c.z + rnd(-.3, .3)); b.velocity.set(rnd(-4, 4), rnd(2, 6), rnd(-4, 4));
      b.collisionFilterGroup = 8; b.collisionFilterMask = 1 | 2 | 16; // they bounce on the ground but don't fight with trucks
      g.W.addBody(b); g.S.add(m); g.dynamic(m, b, { life: rnd(10, 16) });
    }
  };
  return { update() {} };
}

// ---------------- cows: wander, graze, moo, and tip over if you clip them ----------------
function cow(g, x, y, z) {
  const hide = tex('cowhide', 256, 128, (c, w, h) => {
    c.fillStyle = '#f4f0e8'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { c.fillStyle = '#1e1a18'; c.beginPath(); const cx = Math.random() * w, cy = Math.random() * h; for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28, r = 12 + Math.random() * 18; c.lineTo(cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r); } c.fill(); }
  });
  const brown = Math.random() < .35, hm = toon(brown ? '#8a5a3a' : '#fff', { map: brown ? null : hide });
  const root = new THREE.Group(); root.position.set(x, y, z); g.S.add(root);
  const tip = new THREE.Group(); root.add(tip);
  const torso = out(new THREE.Mesh(new Box(.85, .8, 1.7, 2, 2, 3), hm)); torso.position.y = 1.15; tip.add(torso);
  const head = new THREE.Group(); head.position.set(0, 1.35, .95); tip.add(head);
  const skull = out(new THREE.Mesh(new Box(.5, .5, .55), hm)); skull.position.z = .2; head.add(skull);
  const snout = out(new THREE.Mesh(new Box(.52, .3, .25), toon('#e8a8a0'))); snout.position.set(0, -.12, .5); head.add(snout);
  for (const s of [-1, 1]) {
    const nostril = new THREE.Mesh(new Ball(.035, 6, 4), toon('#5a2a2a')); nostril.position.set(s * .1, -.1, .63); head.add(nostril);
    const eye = new THREE.Mesh(new Ball(.06, 8, 6), toon('#111')); eye.position.set(s * .25, .08, .32); head.add(eye);
    const horn = new THREE.Mesh(new Cone(.05, .22, 6), toon('#e8dcc0')); horn.position.set(s * .2, .32, .05); horn.rotation.z = -s * .5; head.add(horn);
    const ear = new THREE.Mesh(new Box(.22, .06, .12), hm); ear.position.set(s * .33, .15, .05); ear.rotation.z = s * .3; head.add(ear);
  }
  const bell = new THREE.Mesh(new Cyl(.05, .09, .14, 8), toon('#c8a030')); bell.position.set(0, -.36, .1); head.add(bell);
  const legs = [];
  for (const [lx, lz] of [[-.3, .6], [.3, .6], [-.3, -.6], [.3, -.6]]) { const l = new THREE.Group(); l.position.set(lx, .78, lz); tip.add(l); const m = new THREE.Mesh(new Box(.18, .78, .18), hm); m.position.y = -.39; l.add(m); const hoof = new THREE.Mesh(new Box(.2, .1, .2), toon('#222')); hoof.position.y = -.74; l.add(hoof); legs.push(l); }
  const udder = new THREE.Mesh(new Ball(.17, 8, 6), toon('#f0a8a8')); udder.position.set(0, .72, -.35); tip.add(udder);
  const tail = new THREE.Group(); tail.position.set(0, 1.45, -.86); tip.add(tail); const tm = new THREE.Mesh(new Cyl(.025, .025, .7, 5), hm); tm.position.y = -.35; tail.add(tm);
  const tuft = new THREE.Mesh(new Ball(.07, 6, 4), toon('#222')); tuft.position.y = -.72; tail.add(tuft);
  const home = V(x, y, z); let goal = null, state = 'graze', st = rnd(1, 4), t = rnd(0, 9), yaw = rnd(0, 6.28), tipped = 0, mooT = rnd(4, 14), fallDir = 1;
  return {
    get at() { return root.position; },
    update(dt) {
      t += dt;
      if (tipped > 0) {
        tipped -= dt; const k = tipped > 7 ? Math.min(1, (9 - tipped) * 3) : tipped < 1.2 ? tipped / 1.2 : 1;
        tip.rotation.z = fallDir * k * Math.PI / 2; tip.position.y = k * .45; legs.forEach((l, i) => l.rotation.x = Math.sin(t * 14 + i) * .5 * (tipped > 5 ? 1 : .2));
        if (tipped <= 0) { tip.rotation.z = 0; tip.position.y = 0; }
        return;
      }
      // wander: graze a while, pick a nearby spot, amble there
      if ((st -= dt) <= 0) {
        if (state === 'graze') { state = 'walk'; for (let k = 0; k < 8; k++) { const gx = home.x + rnd(-9, 9), gz = home.z + rnd(-9, 9); if (Math.abs(g.heightAt(gx, gz) - home.y) < 1.5) { goal = V(gx, 0, gz); break; } } st = 12; }
        else { state = 'graze'; st = rnd(3, 8); }
      }
      const p = root.position;
      if (state === 'walk' && goal) {
        const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
        if (d < .5) { state = 'graze'; st = rnd(3, 8); }
        else { const want = Math.atan2(dx, dz); let dy = want - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += Math.sign(dy) * Math.min(Math.abs(dy), dt * 1.2); p.x += Math.sin(yaw) * dt * .9; p.z += Math.cos(yaw) * dt * .9; p.y = g.heightAt(p.x, p.z) || home.y; }
        legs.forEach((l, i) => l.rotation.x = Math.sin(t * 5 + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * .35);
        head.rotation.x = Math.sin(t * 2.5) * .05;
      } else { legs.forEach(l => l.rotation.x *= .9); head.rotation.x = .55 + Math.sin(t * 3) * .08; }
      root.rotation.y = yaw; tail.rotation.z = Math.sin(t * 2.2) * .4; tail.rotation.x = .2;
      if ((mooT -= dt) <= 0) { mooT = rnd(8, 22); sfx.moo?.(p.clone().setY(p.y + 1.4)); head.rotation.x = -.3; }
      for (const tr of trucksIn(g, p.x, p.z, 1.9, p.y)) {
        if (Math.abs(tr.speed()) < 3) continue;
        const v = tr.body.velocity; fallDir = Math.sign((v.x * Math.cos(yaw) - v.z * Math.sin(yaw)) || 1);
        tipped = 9; sfx.moo?.(p.clone().setY(p.y + 1), true); sfx.impact('soft', .8, p);
        score(g, tr, 100, 'Cow tipped', p); break;
      }
    },
  };
}

// ---------------- the pitching machine: lobs baseballs at the nearest truck ----------------
function pitcher(g, x, y, z) {
  const grp = new THREE.Group(); grp.position.set(x, y + .9, z);
  const legs = new THREE.Mesh(new Cyl(.05, .05, 1.8, 6), toon('#555'));
  for (const [lx, lz] of [[-.4, -.4], [.4, -.4], [0, .5]]) { const l = legs.clone(); l.position.set(lx, -.45, lz); l.rotation.set(lz * -.4, 0, lx * .5); grp.add(l); }
  const head = new THREE.Group(); grp.add(head);
  const plate = tex('pitchplate', 256, 64, (c, w, h) => { c.fillStyle = '#1a3a7a'; c.fillRect(0, 0, w, h); label(c, 'PITCH-O-MATIC', w / 2, h / 2 + 2, 26, '#ffd84a'); });
  const housing = out(new THREE.Mesh(new Box(.9, .5, .9), toon('#ffd23a'))); housing.position.y = .45; head.add(housing);
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(.8, .2), toon('#fff', { map: plate })); pl.position.set(0, .45, .455); head.add(pl);
  const wheels = [-1, 1].map(s => { const w = out(new THREE.Mesh(new Cyl(.32, .32, .12, 18), toon('#222'))); w.position.set(s * .2, .8, .1); head.add(w); return w; });
  const chute = new THREE.Mesh(new Cyl(.1, .1, .7, 10).rotateX(Math.PI / 2), chrome()); chute.position.set(0, .8, .55); head.add(chute);
  const hopper = out(new THREE.Mesh(new Cyl(.4, .2, .5, 12), toon('#888'))); hopper.position.set(0, 1.25, -.25); head.add(hopper);
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new Ball(.07, 8, 6), toon('#f4f0e8')); b.position.set(rnd(-.25, .25), 1.48, -.25 + rnd(-.25, .25)); head.add(b); }
  const body = new CANNON.Body({ mass: 0, material: g.mats.prop }); body.addShape(new CANNON.Box(new CANNON.Vec3(.5, .9, .5))); body.position.set(x, y + .9, z); g.W.addBody(body);
  g.S.add(grp); g.dynamic(grp, body);
  const br = new Breakable(g, { obj: grp, body, hp: 70, name: 'Pitching machine', mat: 'metal', points: 150, size: .9, release: { mass: 120 }, keep: [head] });
  const balls = [], geo = new Ball(.12, 10, 8), bm = toon('#f6f2ea'); let cd = rnd(1, 3), spin = 0;
  return {
    update(dt) {
      spin += dt * (br.broken ? 2 : 30); wheels.forEach((w, i) => w.rotation.y = i ? spin : -spin);
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]; b.v.y -= 9.8 * dt; b.m.position.addScaledVector(b.v, dt); b.life -= dt;
        if (!b.hit) for (const t of g.trucks) { if (t.dead) continue; if (t.center().distanceTo(b.m.position) < 1.7) { b.hit = true; t.hit(b.m.position.clone(), b.v.clone().normalize(), 4, .25, 'gun', null); t.push?.(b.m.position, b.v.clone().normalize(), 900); sfx.thunk?.(b.m.position, .5); b.v.multiplyScalar(-.3); b.v.y = 4; if (fighterOf(g, t)?.human && Math.random() < .5) g.say(pick(['Steee-rike!', 'Beaned by the pitching machine', 'Fastball, low and inside'])); break; } }
        const gy = g.heightAt(b.m.position.x, b.m.position.z); if (b.m.position.y < gy + .12) { b.m.position.y = gy + .12; b.v.y = Math.abs(b.v.y) * .45; b.v.x *= .7; b.v.z *= .7; }
        if (b.life <= 0) { g.S.remove(b.m); balls.splice(i, 1); }
      }
      if (br.broken || br.burning) return;
      if ((cd -= dt) > 0) return;
      const at = grp.position; let best = null, bd = 34;
      for (const t of g.trucks) { if (t.dead || t.ghost > 0) continue; const d = t.center().distanceTo(at); if (d < bd && d > 5) { bd = d; best = t; } }
      if (!best) { cd = 1; return; }
      cd = rnd(1.8, 3.2);
      const tgt = best.center().addScaledVector(best.body.velocity, bd / 34), dx = tgt.x - at.x, dz = tgt.z - at.z, d = Math.hypot(dx, dz);
      head.rotation.y = Math.atan2(dx, dz);
      const sp = 34, tt = d / sp, from = at.clone().add(V(Math.sin(head.rotation.y) * .8, .8, Math.cos(head.rotation.y) * .8));
      const m = new THREE.Mesh(geo, bm); m.position.copy(from); g.S.add(m);
      balls.push({ m, v: V(dx / tt, (tgt.y - from.y) / tt + 4.9 * tt, dz / tt), life: 3 });
      sfx.pitch?.(from);
    },
  };
}

const BUILD = { tubeMan, castle: (g, x, y, z) => bouncer(g, x, y, z, 'castle'), mattress: (g, x, y, z) => bouncer(g, x, y, z, 'mattress'), striker, gumball, cow, pitcher };
