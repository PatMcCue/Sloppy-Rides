// Hit feel: what you see when YOUR hits land. Drawn on one 2D canvas over the game, projected per split-screen view.
//  - damage pops: the points a hit earns rise off the spot you hit and pile up while you keep hitting the same truck
//    (+40, then +120, then +310), bigger and hotter the more it adds up. Only the player who dealt it sees it.
//  - a starburst flash on the dent itself, sized to the chunk. This canvas is over the game, so smoke and rain can't cover it.
//  - a hit you can't see (a mine behind you, a rocket round the corner) shows its number at the screen edge, with an arrow.
//  - prop points rise off the thing you smashed ("HOT DOG CART +50") instead of only appearing in the corner list.
//  - WRECKED stamps slam onto the truck you finished.
//  - air stamps: land a jump and a small ink stamp under the action says what you did (airtime.js); one per player at a time.
//  - speech bubbles: rivals' taunts pop out of their cabs (Pat's idea; `pops.bubbles = false` turns them off).
// game.js feeds it (onDamaged / addScore / wrecked / shout); app.js calls draw() once a frame after rendering.
import * as THREE from 'three';
import { dense, tr } from './i18n.js';

const V = new THREE.Vector3(), W = new THREE.Vector3();
const HOT = [[0, '#fff3c4', '#000'], [120, '#ffd23a', '#5a2a00'], [300, '#ff8a1e', '#4a1200'], [600, '#ff3b1f', '#2a0000'], [1000, '#ff2a6a', '#22000c']];
const AIR_INK = ['#bfe9ff', '#7fe0d0', '#ffd23a', '#ff9a4a']; // air stamps: hop, good, big, huge
const heat = n => { let c = HOT[0]; for (const h of HOT) if (n >= h[0]) c = h; return c; };

export const pops = {
  bubbles: typeof location === 'undefined' || !/[?&]nobubbles\b/.test(location.search), // ?nobubbles turns them off
  list: [], marks: [], // marks: a story match's targets (story.js), pointed at until they're dealt with
  cv: null, cx: null, shots: null, // shots: the match's Trails (game.js)
  mount(parent) {
    if (this.cv) return;
    const cv = this.cv = document.createElement('canvas'); cv.id = 'hitfx';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;display:block';
    parent.appendChild(cv); this.cx = cv.getContext('2d');
  },
  reset() { this.list.length = 0; this.marks = []; this.clear(); },
  clear() { if (this.cv && this.dirty) { this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.cv.width, this.cv.height); this.dirty = false; } },

  // the attacker (player index k) took `pts` points off `truck` at world point `at`
  // fresh: the hit itself (it gets the starburst), not something the truck ran into afterwards
  damage(truck, k, pts, at, now, fresh = true) {
    if (!(pts > 0)) return;
    const c = truck.center(), off = at ? at.clone().sub(c) : new THREE.Vector3(0, 1.2, 0); off.y = Math.max(off.y, .6);
    let p = this.list.find(q => q.kind === 'dmg' && q.truck === truck && q.k === k && now - q.last < .9);
    if (!p) { p = { kind: 'dmg', truck, k, off, total: 0, age: 0, last: now, bump: 0, life: 1.4 }; this.list.push(p); }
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
  // a landed jump: what you did, how long, what it paid (0 = no score kept). tier 0..3 sizes and colours it
  air(line, did, pts, tier, k, miss) { this.list = this.list.filter(q => !(q.kind === 'air' && q.k === k)); this.list.push({ kind: 'air', line, did, pts, tier, k, miss, age: 0, life: miss ? 2.4 : 1.7 + tier * .15, rot: (Math.random() < .5 ? -1 : 1) * (.04 + Math.random() * .03) }); },
  // a stamp for the Loyalty Card: inked on in the upper half, clear of the truck and the road
  earned(name, img, k) { const p = { kind: 'card', name, img, k, age: 0, life: 3.4, rot: -.09 }; const up = this.list.filter(q => q.kind === 'card' && q.k === k); if (up.length) p.age = -Math.max(...up.map(q => q.life - q.age)); this.list.push(p); }, // two at once take turns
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
    if (!this.list.length && !this.marks.length && !this.shots?.list.length && !views.some(v => v.aim || v.land)) return;
    const c = this.cx; this.dirty = true;
    for (const v of views) {
      const [rx, ry, rw, rh] = v.rect, u = Math.min(rw / 1000, rh / 560, 1.6) * Math.max(.62, Math.min(1, rh / 560)); // text size follows the view
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.save(); c.beginPath(); c.rect(rx, ry, rw, rh); c.clip();
      const cam = v.cam, cp = cam.position;
      const proj = w => { V.copy(w).project(cam); if (V.z > 1 || V.z < -1) return null; return [rx + (V.x + 1) / 2 * rw, ry + (1 - V.y) / 2 * rh, cp.distanceTo(w)]; };
      const fight = this.list.some(p => p.kind === 'dmg' && p.k === v.k && p.age < .7); // you're landing hits: prop points and taunts step back
      if (v.aim) { const s = proj(W.copy(v.aim.truck.center()).setY(v.aim.truck.center().y + .4)); if (s) this.bracket(c, s[0], s[1], u * Math.max(.55, Math.min(1.5, 16 / s[2])), v.aim); }
      if (v.land) this.target(c, proj, v.land, u);
      for (const m of this.marks) this.mark(c, m, proj, cam, rx, ry, rw, rh, u);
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
        if (p.kind === 'say' || (p.k !== undefined && p.k !== v.k)) continue;
        if (p.kind === 'dmg' || p.kind === 'burst') {
          const w = W.copy(p.truck.center()).add(p.off); let s = proj(w), off = null; if (!s || s[0] < rx + 20 * u || s[0] > rx + rw - 20 * u || s[1] < ry || s[1] > ry + rh) { if (p.kind === 'burst') continue; off = this.edge(w, cam, rx, ry, rw, rh); s = [off[0], off[1] + 18 * u, 18]; }
          if (p.kind === 'burst') { this.burst(c, s[0], s[1], p, u); continue; }
          const t = p.age, a = Math.min(1, (p.life - t) / .35), rise = off ? 0 : (t * 70 + 18) * u, n = Math.round(p.total), [, col, edge] = heat(n);
          const size = (30 + Math.min(26, Math.log2(1 + n / 25) * 6.5)) * u * (1 + p.bump * .55) * Math.max(.8, Math.min(1.2, 18 / s[2]));
          const label = '+' + n.toLocaleString(), y = room(s[0], s[1] - rise, size * .7 * label.length, size);
          this.text(c, label, s[0], y, size, col, edge, a, (p.bump * .12) * (n & 1 ? 1 : -1));
          if (off) this.arrow(c, s[0], y, size, off[2], col, a);
        } else if (p.kind === 'pts') {
          const s = proj(p.at); if (!s || s[2] > 90) continue;
          const t = p.age, a = Math.min(1, (p.life - t) / .4, t * 8) * (fight ? .6 : 1), dimmed = fight ? .75 : 1, sz = (22 + Math.min(20, p.pts / 12)) * dimmed * u * (1 + p.bump * .4) * Math.max(.75, Math.min(1.15, 20 / s[2]));
          const y = room(s[0], s[1] - (24 + t * 55) * u, sz * Math.max(4, p.what.length * .3), sz * 1.7) + sz * .35;
          this.text(c, `+${(p.pts * p.mult).toLocaleString()}${p.mult > 1 ? ` ×${p.mult}` : ''}`, s[0], y, sz, '#ffe36a', '#3a1d00', a, 0);
          this.text(c, (p.n > 1 ? `${p.n}× ` : '') + tr(p.what).toUpperCase(), s[0], y - sz * .95, sz * .5, '#fff8e8', '#000', a, 0, 'Rubik');
        } else if (p.kind === 'air') this.airStamp(c, p, rx + rw * .5, ry + rh * .72, u * (fight ? .68 : .8));
        else if (p.kind === 'card') { if (p.age >= 0) this.cardStamp(c, p, rx + rw * .5, ry + rh * .3, u * (v.rect[3] < innerHeight * .6 ? .8 : 1)); }
        else if (p.kind === 'stamp') {
          if (p.truck && !p.truck.disposed) p.at.lerp(p.truck.center(), .2);
          const s = proj(W.copy(p.at).setY(p.at.y + 1.5)); if (!s) continue;
          const t = p.age, slam = t < .14 ? 2.4 - t / .14 * 1.4 : 1 + Math.max(0, .08 - (t - .14)) * 2, a = Math.min(1, (p.life - t) / .4);
          const sz = 58 * u * slam; c.save(); c.translate(s[0], s[1] - 30 * u); c.rotate(-.09);
          this.text(c, tr(p.text), 0, 0, sz, p.color, '#3a0000', a, 0); if (p.sub) this.text(c, tr(p.sub), 0, sz * .78, sz * .36, '#fff8e8', '#000', a * Math.min(1, t * 4), 0, 'Rubik'); c.restore();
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
  // a story target: a bobbing pointer over it with its name, distance and (if it has one) health; at the rim with an arrow when it's out of view
  mark(c, m, proj, cam, rx, ry, rw, rh, u) {
    const at = m.at(), s = proj(W.copy(at)), seen = s && s[0] > rx + 40 * u && s[0] < rx + rw - 40 * u && s[1] > ry + 50 * u && s[1] < ry + rh - 60 * u, d = Math.round(cam.position.distanceTo(at)), col = '#ff7a2a';
    let x, y; if (seen) { x = s[0]; y = s[1] - (8 + 5 * Math.sin(performance.now() / 180)) * u; } else { const e = this.edge(W.copy(at), cam, rx, ry, rw, rh); x = e[0]; y = e[1]; this.arrow(c, x, y, 26 * u, e[2], col, .95); }
    c.save(); c.translate(x, y); c.globalAlpha = seen && d < 9 ? .45 : .95;
    if (seen) { c.beginPath(); c.moveTo(0, 0); c.lineTo(-13 * u, -17 * u); c.lineTo(13 * u, -17 * u); c.closePath(); c.lineWidth = 5 * u; c.lineJoin = 'round'; c.strokeStyle = '#000'; c.stroke(); c.fillStyle = col; c.fill(); }
    const hp = m.hp?.(); if (hp != null) { const w = 96 * u, h = 8 * u, by = (seen ? -32 : 14) * u; c.fillStyle = '#000c'; c.fillRect(-w / 2 - 2 * u, by - 2 * u, w + 4 * u, h + 4 * u); c.fillStyle = col; c.fillRect(-w / 2, by, w * Math.max(0, Math.min(1, hp)), h); }
    c.restore(); this.text(c, `${tr(m.label)} · ${d} m`, x, y + (seen ? hp != null ? -46 : -31 : 0) * u, 16 * u, '#fff8e8', '#000', seen && d < 9 ? .6 : 1, 0, 'Rubik'); this.dirty = true;
  },
  // where a lobbed shot (meatball, popper) will come down: a small faint crosshair, open in the middle (Pat: keep it subtle).
  // Once a rival is bracketed the shot goes to it, so the brackets do the job alone.
  target(c, proj, land, u) {
    if (land.lock) return; const s = proj(W.copy(land.at)); if (!s) return;
    const k = Math.max(.75, u), gap = 5 * k, len = 5 * k;
    c.save(); c.translate(s[0], s[1]); c.lineCap = 'round';
    for (const [w, col, a] of [[3.6, '#000', .4], [1.7, '#fff8e8', .8]]) {
      c.globalAlpha = a; c.lineWidth = w * k; c.strokeStyle = c.fillStyle = col; c.beginPath();
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x * gap, y * gap); c.lineTo(x * (gap + len), y * (gap + len)); }
      c.stroke(); c.beginPath(); c.arc(0, 0, w * .6 * k, 0, 7); c.fill();
    }
    c.restore(); this.dirty = true;
  },
  // a rubber stamp: worn double border, tilted, thumped down over your own back bumper: clear of the road ahead, the clock and the
  // small notes that show at 85% of the height ("Back in it" comes up after every roof landing)
  airStamp(c, p, x, y, u) {
    const t = p.age, a = Math.min(1, (p.life - t) / .35, t * 14) * .94, slam = t < .11 ? 1.55 - t / .11 * .55 : 1 + Math.max(0, .04 - (t - .11) * .5), col = p.miss ? '#ff8f7a' : AIR_INK[p.tier];
    const fs = (19 + p.tier * 2.5) * u, ss = Math.max(10, 11.5 * u), line = tr(p.line).toUpperCase(), did = tr(p.did), pts = p.pts ? `+${p.pts}` : '';
    c.save(); c.translate(x, y); c.rotate(p.rot); c.scale(slam, slam); c.globalAlpha = a; c.lineJoin = 'round'; c.textBaseline = 'middle'; c.textAlign = 'left';
    const f1 = `400 ${fs}px Bungee, sans-serif`, f2 = `700 ${ss}px Rubik, sans-serif`; c.font = f1; const wl = c.measureText(line).width, wp = pts ? c.measureText(pts).width + fs * .7 : 0; c.font = f2; const wd = c.measureText(did).width;
    const tw = wl + wp, w = Math.max(tw, wd) + fs * 1.5, h = fs * 1.25 + ss * 1.35 + fs * .55, r = fs * .35;
    c.fillStyle = '#140d18b8'; c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, r); c.fill();
    c.strokeStyle = col; c.lineWidth = Math.max(1.6, 2.6 * u); c.stroke();
    c.globalAlpha = a * .6; c.lineWidth = Math.max(1, 1.1 * u); const i = 4.5 * u; c.beginPath(); c.roundRect(-w / 2 + i, -h / 2 + i, w - i * 2, h - i * 2, r * .7); c.stroke(); c.globalAlpha = a;
    const y1 = -h / 2 + fs * .98; c.font = f1; c.fillStyle = col; c.fillText(line, -tw / 2, y1); if (pts) { c.fillStyle = '#fff8e8'; c.fillText(pts, tw / 2 - wp + fs * .7, y1); }
    c.font = f2; c.textAlign = 'center'; c.fillStyle = '#fff8e8'; c.fillText(did, 0, y1 + fs * .62 + ss * .62); c.restore();
  },
  cardStamp(c, p, x, y, u) {
    const t = p.age, a = Math.min(1, (p.life - t) / .4, t * 12), slam = t < .13 ? 2 - t / .13 : 1 + Math.max(0, .06 - (t - .13) * .5), r = 52 * u, ink = '#ffd23a', name = tr(p.name).toUpperCase();
    c.save(); c.translate(x, y); c.rotate(p.rot); c.scale(slam, slam); c.globalAlpha = a; c.textBaseline = 'middle'; c.textAlign = 'center';
    c.font = `700 ${11.5 * u}px Rubik, sans-serif`; const sub = tr('New stamp on your Loyalty Card'), ws = c.measureText(sub).width; c.font = `400 ${20 * u}px Bungee, sans-serif`; const w = Math.max(c.measureText(name).width, ws) + 28 * u;
    c.fillStyle = '#140d18d8'; c.beginPath(); c.arc(0, -14 * u, r, 0, 7); c.fill(); c.beginPath(); c.roundRect(-w / 2, 22 * u, w, 46 * u, 7 * u); c.fill();
    c.strokeStyle = ink; c.lineWidth = 3.2 * u; c.beginPath(); c.arc(0, -14 * u, r - 4 * u, 0, 7); c.stroke(); c.lineWidth = 1.2 * u; c.beginPath(); c.arc(0, -14 * u, r - 9 * u, 0, 7); c.stroke();
    if (p.img.complete && p.img.naturalWidth) c.drawImage(p.img, -27 * u, -43 * u, 54 * u, 54 * u);
    c.fillStyle = '#140d18f0'; c.beginPath(); c.roundRect(-w / 2, 22 * u, w, 46 * u, 7 * u); c.fill(); c.lineWidth = 2.4 * u; c.stroke();
    c.fillStyle = ink; c.fillText(name, 0, 39 * u); c.font = `700 ${11.5 * u}px Rubik, sans-serif`; c.fillStyle = '#fff8e8'; c.fillText(sub, 0, 57 * u); c.restore();
  },
  text(c, s, x, y, size, fill, edge, a, rot, face = 'Bungee') {
    if (a <= 0) return;
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.globalAlpha = Math.max(0, Math.min(1, a));
    c.font = `${face === 'Rubik' ? 800 : 400} ${Math.round(size)}px ${face}, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    c.lineWidth = Math.max(3, size * .2); c.strokeStyle = edge; c.strokeText(s, 0, size * .06); c.strokeText(s, 0, 0);
    c.fillStyle = fill; c.fillText(s, 0, 0); c.restore();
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
    const wide = dense(), words = ('“' + tr(p.line) + '”').split(wide ? /(?=[\u3041-\u3096\u30a1-\u30fa\u4e00-\u9fff])(?![ぁぃぅぇぉっゃゅょァィゥェォッャュョ])/ : ' '), lines = []; let ln = ''; // Chinese and Japanese have no spaces to break at: between any two characters will do, short of a small kana
    for (const w of words) { const tryL = ln ? ln + (wide ? '' : ' ') + w : w; if (c.measureText(tryL).width > maxW && ln) { lines.push(ln); ln = w; } else ln = tryL; } lines.push(ln);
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
