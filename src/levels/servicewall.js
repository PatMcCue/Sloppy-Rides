// The sides and backs of buildings, the part a painted shopfront forgets: steel doors, roller shutters, vents, meter
// boxes with their conduit, barred little windows, an exhaust fan with a greasy streak under it. All of it is shallow
// (nothing sticks out more than a few centimetres, so there is nothing to snag a truck on), shares one painted sheet and
// one material, and is welded into the level like everything else: a whole street's worth is a draw call or two.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, paint } from '../kit.js';

const S = 512, R = Math.random;
// [x, y, w, h] in the sheet, then real size in metres [w, h] and how high the bottom sits
const CELL = {
  door: { at: [0, 0, 116, 232], size: [1.15, 2.3], y: 0 },
  shutter: { at: [120, 0, 232, 232], size: [2.9, 2.9], y: 0 },
  window: { at: [356, 0, 152, 100], size: [1.5, 1], y: 2.5 },
  louver: { at: [356, 104, 112, 112], size: [.9, .9], y: 2.6 },
  meter: { at: [0, 236, 96, 276], size: [.75, 2.6], y: .7 },
  fan: { at: [100, 236, 128, 276], size: [1, 2.6], y: .5 },
  crate: { at: [232, 236, 276, 180], size: [3.4, 2.2], y: .6 },
};
let sheet = null;
function serviceMat() {
  if (sheet) return sheet;
  const t = paint(S, S, c => {
    const streak = (x, y, w, h, col, a) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x, y, w, h); };
    const bevel = (x, y, w, h, up = .35, dn = .4) => { c.fillStyle = `rgba(255,255,255,${up})`; c.fillRect(x, y, w, 3); c.fillRect(x, y, 3, h); c.fillStyle = `rgba(0,0,0,${dn})`; c.fillRect(x, y + h - 3, w, 3); c.fillRect(x + w - 3, y, 3, h); };
    { // a steel door in its frame: closer, wired glass, push bar, kick plate, years of boots
      const [x, y, w, h] = CELL.door.at; c.fillStyle = '#4c4f52'; c.fillRect(x, y, w, h); c.fillStyle = '#5f7276'; c.fillRect(x + 9, y + 9, w - 18, h - 9); bevel(x + 9, y + 9, w - 18, h - 9);
      c.fillStyle = '#1c2830'; c.fillRect(x + 62, y + 34, 30, 52); c.strokeStyle = 'rgba(190,205,210,.3)'; c.lineWidth = 1; for (let k = -6; k < 12; k++) { c.beginPath(); c.moveTo(x + 62, y + 34 + k * 9); c.lineTo(x + 92, y + 64 + k * 9); c.stroke(); } c.fillStyle = '#5f7276'; c.fillRect(x + 56, y + 87, 44, 16);
      c.fillStyle = '#b9bdbd'; c.fillRect(x + 20, y + 122, 74, 8); c.fillStyle = '#2a2c2e'; c.fillRect(x + 20, y + 130, 74, 3); c.fillStyle = '#8d9294'; c.fillRect(x + 14, y + 192, w - 28, 32); bevel(x + 14, y + 192, w - 28, 32, .3, .3); c.fillStyle = '#33373a'; c.fillRect(x + 22, y + 14, 46, 9);
      for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(20,16,12,${R() * .3})`; c.fillRect(x + 14 + R() * 84, y + 180 + R() * 46, 3 + R() * 12, 1 + R() * 2); } streak(x + 14, y + 130, 9, 60, '120,64,30', .4); streak(x + 88, y + 130, 7, 50, '120,64,30', .3);
    }
    { // a roller shutter: slats, guide rails, a dent somebody left, padlock
      const [x, y, w, h] = CELL.shutter.at; c.fillStyle = '#3c3e40'; c.fillRect(x, y, w, h); c.fillStyle = '#54585a'; c.fillRect(x, y, w, 26); bevel(x, y, w, 26);
      for (let k = 0, yy = y + 26; yy < y + h - 12; yy += 12, k++) { const g = c.createLinearGradient(0, yy, 0, yy + 12); g.addColorStop(0, '#a3a8a6'); g.addColorStop(.55, '#838987'); g.addColorStop(1, '#3f4443'); c.fillStyle = g; c.fillRect(x + 10, yy, w - 20, 12); }
      c.fillStyle = '#2c2e30'; c.fillRect(x + 10, y + h - 14, w - 20, 10); c.fillStyle = '#c9b25a'; c.fillRect(x + w / 2 - 6, y + h - 26, 12, 13);
      const g = c.createRadialGradient(x + 160, y + 170, 4, x + 160, y + 170, 46); g.addColorStop(0, 'rgba(0,0,0,.4)'); g.addColorStop(.6, 'rgba(0,0,0,.14)'); g.addColorStop(.75, 'rgba(255,255,255,.16)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + 110, y + 120, 100, 96);
      for (let i = 0; i < 16; i++) streak(x + 12 + R() * (w - 30), y + 30 + R() * 90, 2 + R() * 6, 40 + R() * 80, R() < .5 ? '110,60,28' : '20,20,20', .12 + R() * .25);
    }
    { // a small high window behind upright bars
      const [x, y, w, h] = CELL.window.at; c.fillStyle = '#8c8a82'; c.fillRect(x, y, w, h); bevel(x, y, w, h); const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#5a7280'); g.addColorStop(.5, '#22303a'); g.addColorStop(1, '#3a4c58'); c.fillStyle = g; c.fillRect(x + 10, y + 10, w - 20, h - 24);
      c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.moveTo(x + 30, y + h - 14); c.lineTo(x + 66, y + 10); c.lineTo(x + 92, y + 10); c.lineTo(x + 56, y + h - 14); c.fill(); for (let k = 0; k < 7; k++) { c.fillStyle = '#17191b'; c.fillRect(x + 17 + k * 19, y + 10, 5, h - 24); c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(x + 17 + k * 19, y + 10, 1, h - 24); } c.fillStyle = '#b0aca0'; c.fillRect(x, y + h - 14, w, 14); bevel(x, y + h - 14, w, 14);
    }
    { // a louvred vent
      const [x, y, w, h] = CELL.louver.at; c.fillStyle = '#6c7072'; c.fillRect(x, y, w, h); bevel(x, y, w, h); for (let yy = y + 12; yy < y + h - 12; yy += 11) { c.fillStyle = '#15171a'; c.fillRect(x + 11, yy, w - 22, 6); c.fillStyle = '#9ba0a0'; c.fillRect(x + 11, yy + 6, w - 22, 4); }
    }
    { // meter boxes and the conduit that feeds them, on a backing board
      const [x, y, w, h] = CELL.meter.at; c.fillStyle = '#5e5a52'; c.fillRect(x, y, w, h); bevel(x, y, w, h, .2, .4); c.fillStyle = '#9a9e9e'; c.fillRect(x + 20, y, 8, h); c.fillRect(x + 64, y, 6, 150); c.fillStyle = 'rgba(0,0,0,.4)'; c.fillRect(x + 28, y, 3, h); c.fillRect(x + 70, y, 2, 150);
      for (const [bx, by, bw, bh] of [[10, 66, 40, 62], [54, 104, 34, 50], [12, 164, 70, 84]]) { c.fillStyle = '#7d8587'; c.fillRect(x + bx, y + by, bw, bh); bevel(x + bx, y + by, bw, bh); }
      for (const [mx, my] of [[30, 86], [71, 124]]) { c.fillStyle = '#d8dcd8'; c.beginPath(); c.arc(x + mx, y + my, 12, 0, 7); c.fill(); c.fillStyle = '#2a2e30'; c.fillRect(x + mx - 8, y + my - 3, 16, 5); } c.fillStyle = '#d8b030'; c.fillRect(x + 38, y + 182, 18, 16); c.fillStyle = '#2a2c2e'; c.fillRect(x + 70, y + 204, 5, 14);
      streak(x + 14, y + 248, 60, 28, '90,50,24', .5);
    }
    { // the kitchen's exhaust fan, and what it has done to the wall under it
      const [x, y, w, h] = CELL.fan.at; c.fillStyle = '#74777a'; c.fillRect(x, y, w, h); c.fillStyle = '#5b5e60'; c.fillRect(x + 4, y + 4, w - 8, 120); bevel(x + 4, y + 4, w - 8, 120); c.fillStyle = '#121416'; c.beginPath(); c.arc(x + 64, y + 64, 50, 0, 7); c.fill();
      c.fillStyle = '#43474a'; for (let k = 0; k < 5; k++) { c.save(); c.translate(x + 64, y + 64); c.rotate(k * 1.257 + .3); c.beginPath(); c.moveTo(4, 0); c.quadraticCurveTo(28, -22, 46, -6); c.quadraticCurveTo(30, 8, 4, 6); c.fill(); c.restore(); } c.strokeStyle = '#a4a8a8'; c.lineWidth = 2; for (const r of [14, 26, 38, 50]) { c.beginPath(); c.arc(x + 64, y + 64, r, 0, 7); c.stroke(); }
      c.fillStyle = '#6a6862'; c.fillRect(x + 4, y + 128, w - 8, h - 132); for (let i = 0; i < 26; i++) streak(x + 10 + R() * (w - 30), y + 126, 3 + R() * 11, 50 + R() * 96, '28,18,8', .2 + R() * .3); c.fillStyle = 'rgba(0,0,0,.35)'; for (let yy = y + 150; yy < y + h; yy += 24) c.fillRect(x + 4, yy, w - 8, 2);
    }
    { // a boarded-over opening: weathered planks, nail heads, one board newer than the rest
      const [x, y, w, h] = CELL.crate.at; c.fillStyle = '#4a4038'; c.fillRect(x, y, w, h); for (let k = 0; k < 6; k++) { const yy = y + 6 + k * 28.5, b = 92 + R() * 44; c.fillStyle = k === 2 ? '#b08c5a' : `rgb(${b + 14},${b},${b * .8})`; c.fillRect(x + 5, yy, w - 10, 26); for (let i = 0; i < 14; i++) { c.fillStyle = `rgba(30,20,10,${.08 + R() * .18})`; c.fillRect(x + 5, yy + R() * 24, w - 10, 1 + R() * 1.5); } c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + 5, yy + 25, w - 10, 3); c.fillStyle = '#24201c'; for (const nx of [16, w / 2, w - 20]) { c.fillRect(x + nx, yy + 6, 3, 3); c.fillRect(x + nx, yy + 17, 3, 3); } }
    }
  });
  t.anisotropy = 4; sheet = toon('#fff', { map: t }); return sheet;
}
const u = (px) => px / S, v = (py) => 1 - py / S;
function piece(kind, x, y, k = 1) { // facing +z, back at z = 0
  const C = CELL[kind], [cx, cy, cw, ch] = C.at, w = C.size[0] * k, h = C.size[1] * k, dp = kind === 'meter' ? .13 : .07, g = new THREE.BoxGeometry(w, h, dp), uv = g.attributes.uv;
  for (let i = 0; i < 24; i++) { const f = Math.floor(i / 4), a = f === 4 ? uv.getX(i) : .02, b = f === 4 ? uv.getY(i) : .98; uv.setXY(i, u(cx + 1 + a * (cw - 2)), v(cy + 1 + (1 - b) * (ch - 2))); }
  g.translate(x, y + h / 2, dp / 2); return g;
}
/**
 * Dress a blank wall. The wall runs along local x from -len/2 to len/2 and faces local +z.
 * kinds: what may appear; every: metres between things; h: wall height (what doesn't fit is left out).
 */
export function serviceWall(parent, { x = 0, y = 0, z = 0, ry = 0, len, h, kinds = ['door', 'louver', 'window', 'meter', 'shutter', 'fan', 'window'], every = 3.6, margin = .8 }) {
  const n = Math.floor((len - margin * 2) / every); if (n < 1) return null;
  const parts = [], gap = (len - margin * 2) / n; let k = Math.floor(R() * kinds.length);
  for (let i = 0; i < n; i++, k++) {
    if (n > 3 && R() < .2) continue; const kind = kinds[k % kinds.length], C = CELL[kind]; let s = 1; if (C.size[0] > gap - .3) s = (gap - .3) / C.size[0]; if (s < .7 || C.y + C.size[1] * s > h - .25) continue;
    parts.push(piece(kind, -len / 2 + margin + (i + .5) * gap + (R() - .5) * Math.max(0, gap - C.size[0] * s) * .5, C.y, s));
  }
  if (!parts.length) return null;
  const m = new THREE.Mesh(mergeGeometries(parts), serviceMat()); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; parent.add(m); return m;
}
