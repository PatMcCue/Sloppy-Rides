// Hit feel: what you see when YOUR hits land. Drawn on one 2D canvas over the game, projected per split-screen view.
//  - damage pops: the points a hit earns rise off the spot you hit and pile up while you keep hitting the same truck
//    (+40, then +120, then +310), bigger and hotter the more it adds up. Only the player who dealt it sees it.
//  - a starburst flash on the dent itself, sized to the chunk, and the hit truck's whole outline lights up: this canvas is
//    over the game, so smoke and rain can't cover either. Under the number, what hit it (MEATBALL, RAM...).
//  - a hit you can't see (a mine behind you, a rocket round the corner) shows its number at the screen edge, with an arrow.
//  - prop points rise off the thing you smashed ("HOT DOG CART +50") instead of only appearing in the corner list.
//  - WRECKED stamps slam onto the truck you finished.
//  - speech bubbles: rivals' taunts pop out of their cabs (Pat's idea; `pops.bubbles = false` turns them off).
// game.js feeds it (onDamaged / addScore / wrecked / shout); app.js calls draw() once a frame after rendering.
import * as THREE from 'three';

const V = new THREE.Vector3(), W = new THREE.Vector3();
const HOT = [[0, '#fff3c4', '#000'], [120, '#ffd23a', '#5a2a00'], [300, '#ff8a1e', '#4a1200'], [600, '#ff3b1f', '#2a0000'], [1000, '#ff2a6a', '#22000c']];
const heat = n => { let c = HOT[0]; for (const h of HOT) if (n >= h[0]) c = h; return c; };

// the word under the number, by weapon id (a signature move brings its own name)
const TAG = { fry: 'FRIES', rocket: 'ROCKET', mine: 'MINE', mortar: 'POPCORN', meatball: 'MEATBALL', harpoon: 'CORN DOG', shotgun: 'CHILI', flame: 'FLAME', freeze: 'FREEZE', soda: 'SODA', saw: 'SAW', ram: 'RAM', crash: 'RAM', propane: 'PROPANE', waffle: 'WAFFLE', popper: 'POPPER' };
// the 8 corners of each of a truck's collision boxes: their hull on screen is a good likeness of a food truck
const corners = t => t._corners || (t._corners = t.m.physics.boxes.flatMap(([x, y, z, c]) => [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(c.x + (i & 1 ? x : -x), c.y + (i & 2 ? y : -y), c.z + (i & 4 ? z : -z)))));
const hull = P => { // convex hull (monotone chain)
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const H = [], turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let pass = 0, base = 0; pass < 2; pass++) { for (const p of P) { while (H.length >= base + 2 && turn(H[H.length - 2], H[H.length - 1], p) <= 0) H.pop(); H.push(p); } H.pop(); base = H.length; P.reverse(); } return H;
};
export const pops = {
  bubbles: typeof location === 'undefined' || !/[?&]nobubbles\b/.test(location.search), // ?nobubbles turns them off
  list: [],
  cv: null, cx: null, shots: null, // shots: the match's Trails (game.js)
  mount(parent) {
    if (this.cv) return;
    const cv = this.cv = document.createElement('canvas'); cv.id = 'hitfx';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:block';
    parent.appendChild(cv); this.cx = cv.getContext('2d');
  },
  reset() { this.list.length = 0; this.clear(); },
  clear() { if (this.cv && this.dirty) { this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false; } },

  // the attacker (player index k) took `pts` points off `truck` at world point `at`
  // fresh: the hit itself (it lights the truck up), not something the truck ran into afterwards
  damage(truck, k, pts, at, now, fresh = true, tag = '') {
    if (!(pts > 0)) return;
    const c = truck.center(), off = at ? at.clone().sub(c) : new THREE.Vector3(0, 1.2, 0); off.y = Math.max(off.y, .6);
    let p = this.list.find(q => q.kind === 'dmg' && q.truck === truck && q.k === k && now - q.last < .9);
    if (!p) { p = { kind: 'dmg', truck, k, off, total: 0, age: 0, last: now, bump: 0, life: 1.4 }; this.list.push(p); }
    if (tag) p.tag = TAG[tag] || tag;
    if (fresh) { const s = Math.min(1, .25 + pts / 110), m = this.list.find(q => q.kind === 'lit' && q.truck === truck && q.k === k); if (m) { m.s = Math.max(m.s * (1 - m.age / m.life), s); m.age = 0; } else this.list.push({ kind: 'lit', truck, k, s, age: 0, life: .34 }); }
    const chunk = pts; p.total += chunk; p.last = now; p.age = Math.min(p.age, .25); p.off.lerp(off, .5);
    if (chunk >= 11 && fresh) { p.bump = Math.min(1, .35 + chunk / 250); this.list.push({ kind: 'burst', truck, k, off: off.clone(), age: 0, life: .28, s: Math.min(1, .3 + chunk / 150) }); }
  },
  // points for smashing something, risen from where it happened (k: whose view; undefined = everyone)
  points(what, pts, at, k, mult = 1) {
    if (!at) return;
    const near = this.list.find(q => q.kind === 'pts' && q.k === k && q.what === what && q.age < .5 && q.at.distanceTo(at) < 4); // a fence run: one pop that counts up
    if (near) { near.pts += pts; near.n++; near.age = 0; near.bump = .6; near.mult = mult; return; }
    this.list.push({ kind: 'pts', what, pts, n: 1, mult, at: at.clone(), k, age: 0, life: 1.6, bump: .8 });
    const mine = this.list.filter(q => q.kind === 'pts' && q.k === k); if (mine.length > 4) this.list.splice(this.list.indexOf(mine[0]), 1); // smashing through a market: the last few, not a wall of numbers
  },
  stamp(text, sub, truck, k, color = '#ffd23a') { this.list = this.list.filter(q => !(q.kind === 'dmg' && q.truck === truck && q.k === k)); this.list.push({ kind: 'stamp', text, sub, truck, at: truck.center().clone(), k, color, age: 0, life: 2 }); },
  bubble(truck, who, line, color) {
    if (!this.bubbles) return;
    const old = this.list.findIndex(q => q.kind === 'say' && q.truck === truck); if (old >= 0) this.list.splice(old, 1);
    const says = this.list.filter(q => q.kind === 'say'); if (says.length >= 2) this.list.splice(this.list.indexOf(says[0]), 1);
    const p = { kind: 'say', truck, who, line, color, age: 0, life: 3.2, seen: false }; this.list.push(p); return p;
  },
  update(dt) {
    for (const p of this.list) { p.age += dt; if (p.bump) p.bump = Math.max(0, p.bump - dt * 5); }
    this.list = this.list.filter(p => p.age < p.life && !(p.truck && p.kind === 'say' && p.truck.dead));
  },

  // views: [{ cam, rect: [x, y, w, h] (CSS px from the top-left), k }]
  draw(views, dpr = 1) {
    const cv = this.cv; if (!cv) return;
    const Wpx = Math.round(innerWidth * dpr), Hpx = Math.round(innerHeight * dpr);
    if (cv.width !== Wpx || cv.height !== Hpx) { cv.width = Wpx; cv.height = Hpx; } else this.clear();
    if (!this.list.length && !this.shots?.list.length && !views.some(v => v.aim || v.land)) return;
    const c = this.cx; this.dirty = true;
    for (const v of views) {
      const [rx, ry, rw, rh] = v.rect, u = Math.min(rw / 1000, rh / 560, 1.6) * Math.max(.62, Math.min(1, rh / 560)); // text size follows the view
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.save(); c.beginPath(); c.rect(rx, ry, rw, rh); c.clip();
      const cam = v.cam, cp = cam.position;
      const proj = w => { V.copy(w).project(cam); if (V.z > 1 || V.z < -1) return null; return [rx + (V.x + 1) / 2 * rw, ry + (1 - V.y) / 2 * rh, cp.distanceTo(w)]; };
      const fight = this.list.some(p => p.kind === 'dmg' && p.k === v.k && p.age < .7); // you're landing hits: prop points and taunts step back
      for (const p of this.list) if (p.kind === 'lit' && p.k === v.k) this.lit(c, p, proj, u, rw * rh);
      if (v.aim) { const s = proj(W.copy(v.aim.truck.center()).setY(v.aim.truck.center().y + .4)); if (s) this.bracket(c, s[0], s[1], u * Math.max(.55, Math.min(1.5, 16 / s[2])), v.aim); }
      if (v.land) this.target(c, proj, v.land, u);
      // bubbles first so numbers sit on top of them
      for (const p of this.list) {
        if (p.kind !== 'say' || (v.k !== undefined && p.truck.fighter?.human === v.k + 1)) continue;
        const s = proj(W.copy(p.truck.center()).setY(p.truck.center().y + 3.4)); if (!s || s[2] > 75 || s[0] < rx || s[0] > rx + rw || s[1] < ry + 40 || s[1] > ry + rh) continue;
        p.seen = true; // somebody can read it over the truck: the corner list leaves it out
        this.say(c, p, s[0], s[1], u * Math.max(.7, Math.min(1.05, 26 / s[2])) * (fight ? .8 : 1), fight ? .55 : 1);
      }
      for (const T of this.shots?.list || []) { // your shot in flight: a dot in its colour, over smoke, rain and roofs, so you can follow it all the way in
        if (!T.obj || !T.dot || T.who !== v.k) continue; const s = proj(T.obj.position); if (!s || s[2] < 4) continue; const r = Math.max(4.5, Math.min(11, 130 / s[2])) * u;
        c.globalAlpha = .95; c.beginPath(); c.arc(s[0], s[1], r + 2.5 * u, 0, 7); c.fillStyle = '#000'; c.fill(); c.beginPath(); c.arc(s[0], s[1], r, 0, 7); c.fillStyle = T.dot; c.fill(); c.beginPath(); c.arc(s[0], s[1], r * .5, 0, 7); c.fillStyle = '#fffbe8'; c.fill(); c.globalAlpha = 1;
      }
      const boxes = []; // numbers that land on the same spot stack upward instead of printing over each other
      const room = (x, y, w, h) => { for (let i = 0; i < 6; i++) { const hit = boxes.find(b => Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + h) / 2); if (!hit) break; y = hit[1] - (hit[3] + h) / 2 - 2; } boxes.push([x, y, w, h]); return y; };
      for (const p of this.list) if (p.kind === 'stamp' && p.k === v.k) { const q = proj(W.copy(p.at).setY(p.at.y + 1.5)); if (q) boxes.push([q[0], q[1] - 15 * u, 380 * u, 100 * u]); } // numbers climb over a WRECKED stamp, not through it
      for (const p of this.list) {
        if (p.kind === 'say' || p.kind === 'lit' || (p.k !== undefined && p.k !== v.k)) continue;
        if (p.kind === 'dmg' || p.kind === 'burst') {
          const w = W.copy(p.truck.center()).add(p.off); let s = proj(w), off = null; if (!s || s[0] < rx + 20 * u || s[0] > rx + rw - 20 * u || s[1] < ry || s[1] > ry + rh) { if (p.kind === 'burst') continue; off = this.edge(w, cam, rx, ry, rw, rh); s = [off[0], off[1] + 18 * u, 18]; }
          if (p.kind === 'burst') { this.burst(c, s[0], s[1], p, u); continue; }
          const t = p.age, a = Math.min(1, (p.life - t) / .35), rise = off ? 0 : (t * 70 + 18) * u, n = Math.round(p.total), [, col, edge] = heat(n);
          const size = (30 + Math.min(26, Math.log2(1 + n / 25) * 6.5)) * u * (1 + p.bump * .55) * Math.max(.8, Math.min(1.2, 18 / s[2]));
          const label = '+' + n.toLocaleString(), th = p.tag ? size * .3 : 0, y = room(s[0], s[1] - rise + th, size * .7 * label.length, size + th * 2) - th; // the number and its word move as one
          this.text(c, label, s[0], y, size, col, edge, a, (p.bump * .12) * (n & 1 ? 1 : -1));
          if (p.tag) { this.text(c, p.tag, s[0], y + size * .78, size * .42, '#ffffff', edge, a, 0, 'Rubik'); }
          if (off) this.arrow(c, s[0], y, size, off[2], col, a);
        } else if (p.kind === 'pts') {
          const s = proj(p.at); if (!s || s[2] > 90) continue;
          const t = p.age, a = Math.min(1, (p.life - t) / .4, t * 8) * (fight ? .6 : 1), dimmed = fight ? .75 : 1, sz = (22 + Math.min(20, p.pts / 12)) * dimmed * u * (1 + p.bump * .4) * Math.max(.75, Math.min(1.15, 20 / s[2]));
          const y = room(s[0], s[1] - (24 + t * 55) * u, sz * Math.max(4, p.what.length * .3), sz * 1.7) + sz * .35;
          this.text(c, `+${(p.pts * p.mult).toLocaleString()}${p.mult > 1 ? ` ×${p.mult}` : ''}`, s[0], y, sz, '#ffe36a', '#3a1d00', a, 0);
          this.text(c, (p.n > 1 ? `${p.n}× ` : '') + p.what.toUpperCase(), s[0], y - sz * .95, sz * .5, '#fff8e8', '#000', a, 0, 'Rubik');
        } else if (p.kind === 'stamp') {
          if (p.truck && !p.truck.disposed) p.at.lerp(p.truck.center(), .2);
          const s = proj(W.copy(p.at).setY(p.at.y + 1.5)); if (!s) continue;
          const t = p.age, slam = t < .14 ? 2.4 - t / .14 * 1.4 : 1 + Math.max(0, .08 - (t - .14)) * 2, a = Math.min(1, (p.life - t) / .4);
          const sz = 58 * u * slam; c.save(); c.translate(s[0], s[1] - 30 * u); c.rotate(-.09);
          this.text(c, p.text, 0, 0, sz, p.color, '#3a0000', a, 0); if (p.sub) this.text(c, p.sub, 0, sz * .78, sz * .36, '#fff8e8', '#000', a * Math.min(1, t * 4), 0, 'Rubik'); c.restore();
        }
      }
      c.restore();
    }
  },
  // the rival your guns point at: four corner brackets that pinch in when you line up, red while your shots land
  bracket(c, x, y, k, aim) {
    const r = (46 + 8 * Math.sin(performance.now() / 160)) * k * (1.25 - aim.dot * .35), L = 12 * k, hot = aim.hit;
    c.save(); c.translate(x, y); c.lineWidth = 6 * Math.max(.7, k); c.lineCap = 'round'; c.strokeStyle = '#000a'; c.globalAlpha = .9;
    for (const pass of [0, 1]) {
      if (pass) { c.lineWidth = 3.4 * Math.max(.7, k); c.strokeStyle = hot ? '#ff5a3a' : '#ffd23a'; }
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.beginPath(); c.moveTo(sx * r, sy * (r - L)); c.lineTo(sx * r, sy * r); c.lineTo(sx * (r - L), sy * r); c.stroke(); }
    }
    c.restore(); this.dirty = true;
  },
  // the aiming target for lobbed weapons: a ring lying on the ground where the shot will come down, orange once it's locked on a rival
  target(c, proj, land, u) {
    const mid = proj(W.copy(land.at)); if (!mid) return;
    const r = land.lock ? 2.6 + mid[2] * .02 : 1.7 + mid[2] * .03, ax = mid[0], ay = mid[1] - (9 + 3 * Math.sin(performance.now() / 160)) * u, ring = k => { c.beginPath(); for (let i = 0; i <= 28; i++) { const a = i / 28 * Math.PI * 2, s = proj(W.set(land.at.x + Math.cos(a) * r * k, land.at.y, land.at.z + Math.sin(a) * r * k)); if (!s) return false; if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]); } return true; };
    c.save(); c.lineJoin = 'round'; c.globalAlpha = .9;
    for (const [w, col] of [[6.5, '#000a'], [3.4, land.lock ? '#ff7a2a' : '#fff3c4']]) { c.lineWidth = w * Math.max(.6, u); c.strokeStyle = c.fillStyle = col; if (ring(1)) c.stroke(); if (!land.lock) { c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - 9 * u, ay - 14 * u); c.lineTo(ax + 9 * u, ay - 14 * u); c.closePath(); c.stroke(); c.fill(); } } // the arrow keeps it readable far off, where the ring is nearly edge-on
    c.restore(); this.dirty = true;
  },
  text(c, s, x, y, size, fill, edge, a, rot, face = 'Bungee') {
    if (a <= 0) return;
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.globalAlpha = Math.max(0, Math.min(1, a));
    c.font = `${face === 'Rubik' ? 800 : 400} ${Math.round(size)}px ${face}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = Math.max(3, size * .2); c.strokeStyle = edge; c.strokeText(s, 0, size * .06); c.strokeText(s, 0, 0);
    c.fillStyle = fill; c.fillText(s, 0, 0); c.restore();
  },
  // the truck you just hit lights up: its silhouette in white, edged in the heat of the hit
  lit(c, p, proj, u, area) {
    const pts = [], m = p.truck.m.root.matrixWorld; for (const q of corners(p.truck)) { const s = proj(W.copy(q).applyMatrix4(m)); if (!s) return; pts.push(s); }
    const H = hull(pts), a = (1 - p.age / p.life) * (.45 + .55 * p.s); if (H.length < 3) return;
    let A = 0; for (let i = 0; i < H.length; i++) { const b = H[(i + 1) % H.length]; A += H[i][0] * b[1] - b[0] * H[i][1]; }
    const big = Math.max(.3, 1 - Math.abs(A) / 2 / area * 3); // nose to nose it would be half the screen: the fill backs off, the edge stays
    c.save(); c.lineJoin = 'round'; c.beginPath(); H.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath();
    c.globalAlpha = a * .42 * big; c.fillStyle = '#fff3d0'; c.fill();
    c.globalAlpha = a * .55; c.strokeStyle = '#000'; c.lineWidth = (5 + 4 * p.s) * u; c.stroke(); c.globalAlpha = a; c.strokeStyle = p.s > .75 ? '#ff7a2a' : '#fff7d8'; c.lineWidth = (2.5 + 3 * p.s) * u; c.stroke(); c.restore();
  },
  // where on the rim of the view something off-screen lies: [x, y, angle]
  edge(w, cam, rx, ry, rw, rh) { V.copy(w).applyMatrix4(cam.matrixWorldInverse); const a = Math.atan2(V.z > 0 ? Math.max(.35, -V.y) : -V.y, V.x); return [rx + rw / 2 + Math.cos(a) * rw * .36, ry + rh / 2 + Math.sin(a) * rh * .2, a]; }, // inside the HUD's corner boxes
  arrow(c, x, y, s, ang, col, a) { c.save(); c.translate(x + Math.cos(ang) * s * 2.1, y + Math.sin(ang) * s * 1.5); c.rotate(ang); c.globalAlpha = Math.max(0, a); c.beginPath(); c.moveTo(s * .45, 0); c.lineTo(-s * .25, -s * .42); c.lineTo(-s * .25, s * .42); c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#000'; c.lineWidth = s * .16; c.stroke(); c.fillStyle = col; c.fill(); c.restore(); },
  burst(c, x, y, p, u) { // a white-hot starburst on the dent
    const t = p.age / p.life, r0 = (6 + 10 * t) * u, r1 = (14 + 46 * p.s) * u * (.5 + t * .7);
    c.save(); c.globalAlpha = 1 - t; c.strokeStyle = '#fff7d8'; c.lineCap = 'round'; c.lineWidth = Math.max(2, 5 * u * (1 - t));
    c.beginPath(); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + p.s * 3; c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); } c.stroke();
    c.fillStyle = '#ffffff'; c.globalAlpha = (1 - t) * .7; c.beginPath(); c.arc(x, y, r0 * 1.1, 0, 7); c.fill(); c.restore();
  },
  say(c, p, x, y, u, dim = 1) { // a comic bubble: name tab in the driver's colour, the line in the bubble, a tail down to the cab
    const t = p.age, pop = t < .12 ? .6 + t / .12 * .5 : t < .2 ? 1.1 - (t - .12) / .08 * .1 : 1, a = Math.min(1, (p.life - t) / .35) * dim;
    const fs = Math.round(15 * u), pad = 9 * u, maxW = 250 * u;
    c.save(); c.globalAlpha = a; c.font = `700 ${fs}px Rubik, sans-serif`;
    const words = ('“' + p.line + '”').split(' '), lines = []; let ln = '';
    for (const w of words) { const tryL = ln ? ln + ' ' + w : w; if (c.measureText(tryL).width > maxW && ln) { lines.push(ln); ln = w; } else ln = tryL; } lines.push(ln);
    const bw = Math.max(...lines.map(l => c.measureText(l).width)) + pad * 2, bh = lines.length * fs * 1.22 + pad * 2;
    c.translate(x, y); c.scale(pop, pop); const bx = -bw / 2, by = -bh - 14 * u;
    c.beginPath(); c.roundRect(bx, by, bw, bh, 12 * u); c.moveTo(-8 * u, by + bh - 1); c.lineTo(0, -2 * u); c.lineTo(9 * u, by + bh - 1);
    c.fillStyle = '#fffaf0'; c.strokeStyle = '#140d18'; c.lineWidth = 3 * u; c.lineJoin = 'round'; c.stroke(); c.fill();
    c.fillStyle = '#1b1320'; c.textAlign = 'center'; c.textBaseline = 'top'; lines.forEach((l, i) => c.fillText(l, 0, by + pad + i * fs * 1.22));
    if (p.who) { // the name tab
      c.font = `400 ${Math.round(fs * .78)}px Bungee, sans-serif`; const nw = c.measureText(p.who).width + 12 * u, nh = fs * 1.15;
      c.fillStyle = p.color || '#ffd23a'; c.beginPath(); c.roundRect(bx + 6 * u, by - nh * .6, nw, nh, 5 * u); c.fill(); c.lineWidth = 2 * u; c.stroke();
      c.fillStyle = '#140d18'; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(p.who, bx + 12 * u, by - nh * .6 + nh / 2 + 1);
    }
    c.restore();
  },
};
