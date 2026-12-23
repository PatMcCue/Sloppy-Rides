// Buildings with real depth: framed windows with sills and AC units, cornices and parapets, awnings, blade signs,
// fire escapes, drainpipes, rooftop junk. Ground-floor shopfronts can be crash-ins: breakable glass with a shallow,
// themed room behind it (arcade cabinets, washers, diner booths...) that a truck can plough into and reverse straight
// back out of: the floor is level with the street, there's no lip, and the room is wider and deeper than any truck.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { words, grime, speckle } from './lkit.js';
import { serviceWall } from './servicewall.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const M = new Map(); // shared materials so the baker can merge everything that matches
const mat = (key, make) => M.get(key) || (M.set(key, make()), M.get(key));
const T = (c, o) => mat('t' + c + JSON.stringify(o || {}), () => toon(c, o));
const basic = c => mat('b' + c, () => new THREE.MeshBasicMaterial({ color: new THREE.Color(c) }));

// ---------------- wall surfaces ----------------
const WALL = {
  brick: (base) => paint(256, 256, (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h); const bh = 16, bw = 42;
    for (let y = 0, r = 0; y < h; y += bh, r++) for (let x = (r % 2) * -bw / 2; x < w; x += bw) {
      const k = Math.random(); c.fillStyle = `rgba(${k < .5 ? 0 : 255},${k < .5 ? 0 : 230},${k < .5 ? 0 : 200},${Math.random() * .12})`; c.fillRect(x + 1, y + 1, bw - 2, bh - 2);
    }
    c.fillStyle = 'rgba(230,220,200,.35)'; for (let y = 0; y < h; y += bh) c.fillRect(0, y, w, 2);
    for (let y = 0, r = 0; y < h; y += bh, r++) for (let x = (r % 2) * -bw / 2; x < w; x += bw) c.fillRect(x, y, 2, bh);
    grime(c, w, h, 900, .1);
  }),
  stucco: (base) => paint(256, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); speckle(c, w, h, 6000, ['rgba(255,255,255,.08)', 'rgba(0,0,0,.08)', 'rgba(120,100,80,.06)'], 2); for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(90,70,50,.06)'; c.fillRect(Math.random() * w, 0, 6 + Math.random() * 14, h); } }),
  block: (base) => paint(256, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.07)'], 2); c.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0, r = 0; y < h; y += 32, r++) { c.fillRect(0, y, w, 2); for (let x = (r % 2) * 32; x < w; x += 64) c.fillRect(x, y, 2, 32); } }),
  log: (base) => paint(256, 256, (c, w, h) => { for (let y = 0; y < h; y += 20) { const g = c.createLinearGradient(0, y, 0, y + 20); g.addColorStop(0, 'rgba(255,220,180,.15)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); c.fillStyle = base; c.fillRect(0, y, w, 20); c.fillStyle = g; c.fillRect(0, y, w, 20); for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(60,30,10,.4)'; c.beginPath(); c.ellipse(Math.random() * w, y + 10, 4, 3, 0, 0, 7); c.fill(); } } grime(c, w, h, 300, .1); }),
  siding: (base) => paint(128, 256, (c, w, h) => { c.fillStyle = base; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { const g = c.createLinearGradient(0, y, 0, y + 16); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); c.fillStyle = g; c.fillRect(0, y, w, 16); } grime(c, w, h, 300, .08); }),
};
function wallMat(style, base, w, h) {
  return mat(`wall-${style}-${base}-${Math.round(w)}-${Math.round(h)}`, () => {
    const t = mat(`wt-${style}-${base}`, () => WALL[style](base)).clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 4.5, h / 4.5); t.needsUpdate = true;
    return toon('#fff', { map: t });
  });
}

// ---------------- little geometry helpers ----------------
function box(grp, w, h, d, m, x, y, z, { ol = .02, shadow = true, ry = 0, rx = 0, rz = 0 } = {}) {
  const b = new THREE.Mesh(new Box(w, h, d), m); b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.castShadow = shadow; b.receiveShadow = true; if (ol) addOutline(b, ol); grp.add(b); return b;
}
function plane(grp, w, h, m, x, y, z, ry = 0, rx = 0) { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); p.position.set(x, y, z); p.rotation.set(rx, ry, 0); p.receiveShadow = true; grp.add(p); return p; }
function cyl(grp, r, h, m, x, y, z, seg = 10) { const c = new THREE.Mesh(new Cyl(r, r, h, seg), m); c.position.set(x, y, z); c.castShadow = true; grp.add(c); return c; }

// ---------------- windows on the upper floors ----------------
const winTex = {
  dark: () => paint(64, 96, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#3a4a5c'); g.addColorStop(.5, '#1c2632'); g.addColorStop(1, '#2a3644'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.moveTo(w * .1, h); c.lineTo(w * .5, 0); c.lineTo(w * .7, 0); c.lineTo(w * .3, h); c.fill(); }),
  lit: () => paint(64, 96, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#ffe8b0'); g.addColorStop(1, '#f0a860'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(90,60,40,.5)'; c.fillRect(w * .55, h * .5, w * .3, h * .5); }),
  blinds: () => paint(64, 96, (c, w, h) => { c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < h * .7; y += 5) c.fillRect(0, y, w, 2); c.fillStyle = '#ffd890'; c.fillRect(0, h * .7, w, h * .3); }),
  curtains: () => paint(64, 96, (c, w, h) => { c.fillStyle = '#ffdca0'; c.fillRect(0, 0, w, h); const col = pick(['#c84a4a', '#4a7ac8', '#6aa84a', '#d8a84a', '#9a5ac8']); c.fillStyle = col; c.fillRect(0, 0, w * .3, h); c.fillRect(w * .7, 0, w * .3, h); c.fillStyle = 'rgba(0,0,0,.2)'; for (let x = 4; x < w * .3; x += 6) { c.fillRect(x, 0, 2, h); c.fillRect(w - x, 0, 2, h); } }),
  boarded: () => paint(64, 96, (c, w, h) => { c.fillStyle = '#1a1a1a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { c.save(); c.translate(w / 2, 12 + i * 24); c.rotate(rnd(-.2, .2)); c.fillStyle = pick(['#9a7a50', '#8a6a44', '#a88a5a']); c.fillRect(-w * .6, -8, w * 1.2, 16); c.fillStyle = '#555'; c.fillRect(-w * .5, -2, 3, 3); c.fillRect(w * .45, -2, 3, 3); c.restore(); } }),
};
function winMat(kind) {
  return mat('win-' + kind, () => {
    const t = winTex[kind](); const lit = kind === 'lit' || kind === 'curtains' || kind === 'blinds';
    const m = lit ? new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color('#fff').multiplyScalar(kind === 'lit' ? 1.25 : 1.05) }) : toon('#fff', { map: t });
    m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -2; return m; // 2-3 cm off the wall: across the park that's too close to call, so the wall used to flicker through
  });
}
function window_(grp, x, y, zf, ww, wh, o) {
  const trim = T(o.trim), kind = Math.random() < (o.boarded || 0) ? 'boarded' : Math.random() < (o.lit ?? .35) ? pick(['lit', 'lit', 'blinds', 'curtains']) : 'dark';
  plane(grp, ww, wh, winMat(kind), x, y, zf + .02);
  box(grp, ww + .24, .14, .12, trim, x, y + wh / 2 + .07, zf + .06, { ol: 0, shadow: false });                        // head
  box(grp, ww + .36, .12, .3, trim, x, y - wh / 2 - .06, zf + .14, { ol: .012 });                                     // sill
  box(grp, .12, wh, .1, trim, x - ww / 2 - .06, y, zf + .05, { ol: 0, shadow: false }); box(grp, .12, wh, .1, trim, x + ww / 2 + .06, y, zf + .05, { ol: 0, shadow: false });
  box(grp, .06, wh, .05, trim, x, y, zf + .045, { ol: 0, shadow: false }); box(grp, ww, .06, .05, trim, x, y + wh * .1, zf + .045, { ol: 0, shadow: false }); // muntins
  const r = Math.random();
  if (r < .16) { // a window AC unit, dripping
    box(grp, ww * .55, .42, .55, T('#d8d4c8'), x, y - wh / 2 + .2, zf + .3, { ol: .015 });
    box(grp, ww * .5, .3, .02, T('#8a8a84'), x, y - wh / 2 + .22, zf + .58, { ol: 0, shadow: false });
  } else if (r < .3) { // a flower box
    box(grp, ww + .2, .26, .32, T('#6a4a2a'), x, y - wh / 2 - .25, zf + .3, { ol: .012 });
    for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(new THREE.IcosahedronGeometry(.13, 0), T(pick(['#d83a5a', '#f4d03a', '#e8e8f0', '#c84ad8', '#4a9a3a']))); f.position.set(x - ww / 2 + .2 + k * (ww - .4) / 4, y - wh / 2 - .05, zf + .32); grp.add(f); }
  } else if (r < .36) { // a little satellite dish bolted under the window
    const d = new THREE.Mesh(new Ball(.28, 10, 6, 0, Math.PI * 2, 0, 1.1), T('#e8e8e8', { side: THREE.DoubleSide })); d.position.set(x + ww / 2 + .35, y - .2, zf + .3); d.rotation.x = Math.PI / 2 + .4; grp.add(d);
  }
}

// ---------------- shop interiors (the bit you crash into) ----------------
const FLOOR = {
  checker: (a = '#f0ece0', b = '#c8302a') => paint(128, 128, (c, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { c.fillStyle = (x + y) % 2 ? a : b; c.fillRect(x * 16, y * 16, 16, 16); } grime(c, w, h, 300, .12); }),
  carpet: (a = '#2a2a6a') => paint(128, 128, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); speckle(c, w, h, 900, ['#ff4fa3', '#3ae0ff', '#ffe84a', '#7aff5a'], 3); }),
  lino: (a = '#d8d0b8') => paint(128, 128, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < w; i += 32) { c.fillRect(i, 0, 1, h); c.fillRect(0, i, w, 1); } speckle(c, w, h, 600, ['rgba(0,0,0,.08)', 'rgba(255,255,255,.1)'], 2); }),
  wood: (a = '#a8784a') => paint(128, 128, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 12) { c.fillStyle = `rgba(0,0,0,${.05 + Math.random() * .12})`; c.fillRect(0, y, w, 12); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, y, w, 1); c.fillRect(Math.random() * w, y, 1, 12); } }),
  concrete: (a = '#8a8884') => paint(128, 128, (c, w, h) => { c.fillStyle = a; c.fillRect(0, 0, w, h); speckle(c, w, h, 1500, ['rgba(0,0,0,.1)', 'rgba(255,255,255,.08)'], 2); c.strokeStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(0, h * .3); c.lineTo(w * .4, h * .5); c.lineTo(w, h * .45); c.stroke(); }),
};
// what's painted on the back wall of each kind of shop
function backWall(theme, shop) {
  return paint(512, 256, (c, w, h) => {
    const col = shop.col || '#c4161c';
    c.fillStyle = theme.wall || '#e8e0cc'; c.fillRect(0, 0, w, h);
    if (theme.back) theme.back(c, w, h, col, shop);
    grime(c, w, h, 600, .1);
  });
}
const shelvesArt = (cols) => (c, w, h) => { c.fillStyle = '#6a4a30'; for (let r = 0; r < 4; r++) { const y = 30 + r * 52; c.fillRect(20, y + 40, w - 40, 6); for (let x = 24; x < w - 30; x += 10 + Math.random() * 8) { c.fillStyle = pick(cols); const hh = 18 + Math.random() * 20; c.fillRect(x, y + 40 - hh, 7 + Math.random() * 5, hh); } c.fillStyle = '#6a4a30'; } };
// what's painted on each kind of shop's window
const GLASS = {
  arcade: ['TOKENS 4/$1', 'HIGH SCORE: KEV', 'NO FIGHTING'], laundry: ['WASH $2.75', 'DRY 25¢/8 MIN', 'NOT RESPONSIBLE'],
  diner: ['PIE OF THE DAY', 'BOTTOMLESS COFFEE', 'NOW HIRING'], records: ['VINYL · TAPES', 'WE BUY USED', 'NO DUBSTEP'],
  shoes: ['BOGO 1/2 OFF', 'WIDE SIZES', 'CLEARANCE'], electronics: ['WE FIX PHONES', 'VCR REPAIR', 'CABLES CABLES'],
  candles: ['SMELL ME', 'FALL SCENTS', 'NO LIT CANDLES'], portraits: ['SAY CHEESE', 'PET PHOTOS', 'LASER BACKDROPS'],
  arcadeFood: ['BUTTER ON REQUEST', 'REFILLS 50¢', 'NOW POPPING'], santa: ['SANTA IS IN', 'SANTA IS OUT', 'NO PULLING BEARD'],
  classroom: ['ROOM 104', 'QUIET PLEASE', 'TESTING TODAY'], office: ['SIGN IN', 'ALL VISITORS', 'NO HATS'],
  garage: ['OIL $19.99', 'NO HORSEPLAY', 'WE FIX IT'], depot: ['TICKETS', 'NO LOITERING', 'NEXT TRAIN: ?'],
  trading: ['TURQUOISE', 'ROCKS & JERKY', 'GAS INSIDE'], motel: ['VACANCY', 'COLOR TV', 'ICE MACHINE BROKEN'],
  bait: ['NIGHTCRAWLERS', 'ICE', 'LICENSES'],
};
const THEMES = {
  arcade: { floor: () => FLOOR.carpet(), wall: '#1a1430', back: (c, w, h) => { for (let i = 0; i < 6; i++) { c.fillStyle = pick(['#ff4fa3', '#3ae0ff', '#ffe84a']); c.font = '900 26px Bungee, Impact'; c.textAlign = 'center'; c.fillText(pick(['HI SCORE', 'INSERT COIN', '1UP', 'PRESS START', 'GAME OVER']), 60 + Math.random() * (w - 120), 30 + Math.random() * (h - 60)); } }, props: ['cabinet', 'cabinet', 'cabinet', 'cabinet'] },
  laundry: { floor: () => FLOOR.lino('#e0e8e8'), wall: '#bfe0e0', back: (c, w, h) => { words(c, 'NO DYEING IN MACHINES', w / 2, 40, 26, '#2a6a8a'); c.fillStyle = '#fff'; for (let x = 30; x < w - 40; x += 70) { c.fillRect(x, 90, 56, 70); c.fillStyle = '#555'; c.beginPath(); c.arc(x + 28, 130, 20, 0, 7); c.fill(); c.fillStyle = '#fff'; } }, props: ['washer', 'washer', 'washer', 'washer', 'basket'] },
  diner: { floor: () => FLOOR.checker(), wall: '#f4e8d0', back: (c, w, h, col) => { c.fillStyle = col; c.fillRect(0, h * .5, w, 10); c.fillStyle = '#222'; c.fillRect(w * .2, 30, w * .6, 70); c.fillStyle = '#fff'; c.font = '700 14px "Courier Prime", monospace'; ['BURGER ..... 4.50', 'FRIES ....... 1.99', 'PIE (ASK) ... ?'].forEach((t, i) => c.fillText(t, w * .23, 52 + i * 18)); }, props: ['booth', 'booth', 'stool', 'stool', 'stool'] },
  records: { floor: () => FLOOR.wood(), wall: '#2a2a2a', back: (c, w, h) => { for (let i = 0; i < 14; i++) { c.fillStyle = pick(['#e8a020', '#c84a4a', '#4a8ac8', '#e8e0cc', '#3a9a6a']); c.fillRect(20 + (i % 7) * 70, 20 + Math.floor(i / 7) * 80, 60, 60); c.fillStyle = '#111'; c.beginPath(); c.arc(50 + (i % 7) * 70, 50 + Math.floor(i / 7) * 80, 14, 0, 7); c.fill(); } }, props: ['crate', 'crate', 'rack', 'rack'] },
  shoes: { floor: () => FLOOR.carpet('#5a2a4a'), wall: '#f0e0e8', back: shelvesArt(['#fff', '#d8a84a', '#3a3a3a', '#c84a4a', '#7a3a8a']), props: ['rack', 'rack', 'bench', 'boxes'] },
  electronics: { floor: () => FLOOR.lino('#c8ccd0'), wall: '#dde4e8', back: (c, w, h) => { for (let i = 0; i < 8; i++) { const x = 20 + (i % 4) * 122, y = 20 + Math.floor(i / 4) * 110; c.fillStyle = '#222'; c.fillRect(x, y, 108, 80); c.fillStyle = pick(['#3a8ac8', '#8ac83a', '#c83a8a', '#ddd']); c.fillRect(x + 6, y + 6, 96, 68); } }, props: ['tvstand', 'tvstand', 'shelf', 'boxes'] },
  candles: { floor: () => FLOOR.wood('#8a5a3a'), wall: '#f4d8d8', back: shelvesArt(['#ffd8e8', '#ffe8a8', '#d8f0ff', '#e8d8ff', '#fff']), props: ['table', 'table', 'shelf'] },
  portraits: { floor: () => FLOOR.carpet('#3a5a6a'), wall: '#5ac8c8', back: (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); g.addColorStop(0, '#9ad8f0'); g.addColorStop(1, '#2a5a8a'); c.fillStyle = g; c.fillRect(w * .25, 0, w * .5, h); }, props: ['tripod', 'stool', 'plant'] },
  arcadeFood: { floor: () => FLOOR.checker('#fff', '#2a2a2a'), wall: '#ffe8a8', back: (c, w, h, col, shop) => { words(c, shop.name || 'EAT', w / 2, 50, 36, col, '#fff'); c.fillStyle = '#c8a060'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(70 + i * 90, 150, 28, 0, 7); c.fill(); } }, props: ['counter', 'stool', 'stool', 'table'] },
  santa: { floor: () => FLOOR.carpet('#8a1a1a'), wall: '#e8f0f8', back: (c, w, h) => { c.fillStyle = '#fff'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 0, 7); c.fill(); } words(c, 'BACK IN 15', w / 2, h / 2, 40, '#c4161c', '#fff'); }, props: ['throne', 'presents', 'presents', 'plant'] },
  lease: { floor: () => FLOOR.concrete(), wall: '#9a9890', back: (c, w, h) => { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(w * .1, h * .2, w * .15, h * .5); c.fillRect(w * .6, h * .3, w * .2, h * .3); words(c, 'SPACE AVAILABLE', w / 2, h * .15, 22, '#5a5a5a'); }, dark: true, props: ['ladder', 'paint', 'boxes'] },
  classroom: { floor: () => FLOOR.lino('#c8c0a8'), wall: '#e8e0b8', back: (c, w, h) => { c.fillStyle = '#2a4a3a'; c.fillRect(w * .1, 30, w * .8, 120); c.strokeStyle = '#a07a4a'; c.lineWidth = 8; c.strokeRect(w * .1, 30, w * .8, 120); c.fillStyle = '#e8f0e8'; c.font = '28px "Permanent Marker", cursive'; c.fillText(pick(['2 + 2 = FRY', 'POP QUIZ FRIDAY', 'NO RAMMING IN THE HALLS', 'E = MC FRIES']), w * .18, 100); }, props: ['desk', 'desk', 'desk', 'desk'] },
  office: { floor: () => FLOOR.carpet('#4a4a52'), wall: '#d8d4c8', back: (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(w * .3, 40, w * .4, 80); c.strokeStyle = '#c84a4a'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * .32, 100); c.lineTo(w * .45, 70); c.lineTo(w * .55, 90); c.lineTo(w * .68, 50); c.stroke(); }, props: ['desk', 'filing', 'cooler', 'plant'] },
  garage: { floor: () => FLOOR.concrete('#6a6864'), wall: '#8a8a80', back: (c, w, h) => { c.fillStyle = '#5a5a5a'; c.fillRect(20, 40, w - 40, 120); for (let i = 0; i < 18; i++) { c.fillStyle = pick(['#c84a2a', '#e8c23a', '#3a6aa8', '#888']); c.fillRect(30 + Math.random() * (w - 80), 50 + Math.random() * 90, 10, 30); } }, props: ['tires', 'barrel', 'shelf', 'boxes'] },
  depot: { floor: () => FLOOR.checker('#d8d0c0', '#3a4a3a'), wall: '#d8c8a8', back: (c, w, h) => { c.fillStyle = '#2a2a2a'; c.fillRect(w * .2, 20, w * .6, 90); c.fillStyle = '#f8c84a'; c.font = '700 16px "Courier Prime", monospace'; ['ARRIVALS', 'FRY EXPRESS ... LATE', 'CRINKLE LTD .. LATE', 'GRAVY 8:15 .... ??'].forEach((t, i) => c.fillText(t, w * .23, 42 + i * 20)); }, props: ['bench', 'bench', 'plant', 'boxes'] },
  trading: { floor: () => FLOOR.wood('#9a6a40'), wall: '#e8d8b8', back: (c, w, h) => { shelvesArt(['#c84a2a', '#e8c23a', '#8a5a3a', '#3a6aa8', '#fff'])(c, w, h); c.fillStyle = '#3a2a20'; c.font = '900 22px "Permanent Marker", cursive'; c.textAlign = 'center'; c.fillText('JERKY · FIREWORKS · SNOW GLOBES (DESERT)', w / 2, 24); }, props: ['shelf', 'cooler', 'boxes', 'barrel'] },
  motel: { floor: () => FLOOR.carpet('#6a3a2a'), wall: '#e8d8a8', back: (c, w, h) => { c.fillStyle = '#c87a4a'; c.fillRect(w * .3, 30, w * .4, 70); c.fillStyle = '#e8c898'; c.fillRect(w * .32, 34, w * .36, 62); c.fillStyle = '#5a8ab0'; c.fillRect(w * .34, 40, w * .32, 40); c.fillStyle = '#d8a050'; c.fillRect(w * .34, 62, w * .32, 18); }, props: ['bed', 'tvstand'] },
  messhall: { floor: () => FLOOR.wood('#8a6440'), wall: '#e8d8b8', back: (c, w, h) => { c.fillStyle = '#9aa0a4'; c.fillRect(w * .05, h * .55, w * .9, 16); for (let i = 0; i < 4; i++) { c.fillStyle = ['#e8251a', '#ff9a1a', '#7ad04a', '#8a4ad8'][i]; c.fillRect(w * (.12 + i * .2), h * .3, w * .08, h * .25); c.fillStyle = '#fff'; c.fillRect(w * (.12 + i * .2) + 4, h * .3 + 4, w * .08 - 8, 10); } words(c, 'BUG JUICE · ALL FLAVOURS TASTE THE SAME', w / 2, 30, 20, '#3a2412'); c.fillStyle = '#6a4428'; for (let i = 0; i < 6; i++) { c.save(); c.translate(w * (.1 + i * .16), h * .14); c.rotate(-.1 + i * .04); c.fillRect(-26, -6, 52, 12); c.restore(); } }, props: ['table', 'bench', 'bench', 'barrel'] },
  canteen: { floor: () => FLOOR.wood('#9a6a40'), wall: '#f4e8c8', back: (c, w, h) => { shelvesArt(['#e8251a', '#ffd21a', '#7ad04a', '#2a7ad0', '#ff7aa8', '#fff'])(c, w, h); c.fillStyle = '#3a2412'; c.font = '900 22px "Permanent Marker", cursive'; c.textAlign = 'center'; c.fillText('CANTEEN: 2 CANDY BARS A DAY. PER CAMPER. YES, YOU.', w / 2, 24); }, props: ['counter', 'shelf', 'boxes', 'cooler'] },
  bait: { floor: () => FLOOR.wood('#7a5a3a'), wall: '#a8c0b0', back: (c, w, h) => { words(c, 'LIVE BAIT · COLD BEER', w / 2, 40, 28, '#2a4a8a', '#fff'); c.fillStyle = '#ddd'; c.fillRect(w * .1, 80, w * .35, 150); c.fillRect(w * .55, 80, w * .35, 150); }, props: ['cooler', 'cooler', 'shelf', 'barrel'] },
};

// interior props: dynamic breakables that go flying when a truck comes through
function iprop(g, kind, wx, wy, wz, yaw) {
  const grp = new THREE.Group(); let hw = .4, hh = .5, hd = .4, mass = 40, name = 'Furniture', m = 'wood';
  const add = (w, h, d, c, x, y, z, o) => box(grp, w, h, d, typeof c === 'string' ? T(c) : c, x, y, z, o);
  switch (kind) {
    case 'cabinet': { hw = .45; hh = .95; hd = .45; mass = 120; name = 'Arcade cabinet'; m = 'metal'; const col = pick(['#2a2a6a', '#6a1a2a', '#1a4a2a', '#3a3a3a']);
      add(.9, 1.9, .9, col, 0, 0, 0); add(.7, .5, .05, basic(pick(['#3ae0ff', '#ff4fa3', '#7aff5a', '#ffe84a'])), 0, .35, .46, { ol: 0 }); add(.9, .25, .3, '#222', 0, -.15, .55);
      add(.85, .28, .05, basic(pick(['#ffd84a', '#ff8a3a'])), 0, .8, .44, { ol: 0 }); break; }
    case 'washer': { hw = .4; hh = .48; hd = .4; mass = 110; name = 'Washing machine'; m = 'metal'; add(.8, .96, .8, '#f4f4f0', 0, 0, 0); const d = new THREE.Mesh(new Cyl(.24, .24, .06, 18).rotateX(Math.PI / 2), T('#6a8aa0')); d.position.set(0, -.05, .42); grp.add(d); add(.8, .12, .1, '#c8c8c4', 0, .42, .36); break; }
    case 'basket': { hw = .3; hh = .25; hd = .25; mass = 6; name = 'Laundry basket'; m = 'plastic'; add(.6, .5, .5, pick(['#4a8ad8', '#e85a8a']), 0, 0, 0); add(.5, .15, .4, '#fff', 0, .3, 0, { ol: 0 }); break; }
    case 'booth': { hw = 1; hh = .55; hd = .9; mass = 90; name = 'Diner booth'; add(1.6, .08, .8, '#e8e8e8', 0, .2, 0); add(.1, .75, .1, '#bbb', 0, -.2, 0); add(1.8, .5, .45, '#c4161c', 0, -.3, -.75); add(1.8, .9, .2, '#c4161c', 0, .1, -.95); add(1.8, .5, .45, '#c4161c', 0, -.3, .75); break; }
    case 'stool': { hw = .25; hh = .45; hd = .25; mass = 12; name = 'Stool'; m = 'metal'; cyl(grp, .25, .12, T('#c4161c'), 0, .4, 0, 12); cyl(grp, .05, .8, chrome(), 0, 0, 0, 6); cyl(grp, .22, .04, chrome(), 0, -.42, 0, 12); break; }
    case 'crate': { hw = .35; hh = .25; hd = .35; mass = 14; name = 'Record crate'; add(.7, .5, .7, '#a87a4a', 0, 0, 0); for (let i = 0; i < 6; i++) add(.62, .42, .02, pick(['#e8a020', '#c84a4a', '#4a8ac8', '#222', '#e8e0cc']), 0, .1, -.25 + i * .1, { ol: 0, rx: .3 }); break; }
    case 'rack': { hw = .6; hh = .7; hd = .25; mass = 30; name = 'Display rack'; m = 'metal'; add(1.2, .05, .5, '#888', 0, -.68, 0); for (const y of [-.2, .3]) add(1.2, .04, .5, '#aaa', 0, y, 0, { ol: 0 }); add(.05, 1.4, .05, '#666', -.58, 0, 0, { ol: 0 }); add(.05, 1.4, .05, '#666', .58, 0, 0, { ol: 0 }); for (let i = 0; i < 4; i++) add(.22, .14, .3, pick(['#fff', '#222', '#c84a4a', '#d8a84a']), -.4 + i * .27, -.1, 0, { ol: 0 }); break; }
    case 'bench': { hw = .9; hh = .3; hd = .3; mass = 30; name = 'Bench'; add(1.8, .1, .55, '#8a5a30', 0, .1, 0); add(.1, .4, .5, '#333', -.75, -.15, 0); add(.1, .4, .5, '#333', .75, -.15, 0); break; }
    case 'boxes': { hw = .5; hh = .4; hd = .4; mass = 15; name = 'Boxes'; add(.6, .45, .5, '#c8a070', -.15, -.17, 0); add(.5, .4, .45, '#b89060', .2, -.2, .05, { ry: .3 }); add(.4, .35, .35, '#d8b080', 0, .22, 0, { ry: -.2 }); break; }
    case 'tvstand': { hw = .6; hh = .6; hd = .3; mass = 40; name = 'TV display'; m = 'glass'; add(1.2, .5, .5, '#3a3a3a', 0, -.35, 0); add(.9, .65, .5, '#222', 0, .25, 0); add(.78, .52, .02, basic(pick(['#4a9ad8', '#9ad84a', '#d84a9a'])), 0, .25, .26, { ol: 0 }); break; }
    case 'shelf': { hw = .8; hh = .9; hd = .25; mass = 50; name = 'Shelf'; add(1.6, 1.8, .45, '#8a6a4a', 0, 0, 0); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) add(.18, .22, .3, pick(['#c84a4a', '#4a8ac8', '#e8c23a', '#fff', '#6aa84a']), -.6 + i * .24, -.5 + r * .55, .1, { ol: 0 }); break; }
    case 'table': { hw = .6; hh = .4; hd = .6; mass = 25; name = 'Table'; add(1.2, .08, 1.2, '#a87a4a', 0, .35, 0); add(.1, .7, .1, '#5a3a20', 0, 0, 0); for (let i = 0; i < 5; i++) cyl(grp, .06, rnd(.1, .25), T(pick(['#ffd8e8', '#ffe8a8', '#fff'])), rnd(-.4, .4), .5, rnd(-.4, .4), 8); break; }
    case 'tripod': { hw = .4; hh = .8; hd = .4; mass = 8; name = 'Camera tripod'; m = 'metal'; for (let k = 0; k < 3; k++) add(.04, 1.5, .04, '#333', Math.cos(k * 2.1) * .25, -.05, Math.sin(k * 2.1) * .25, { ol: 0, rz: Math.cos(k * 2.1) * .2, rx: -Math.sin(k * 2.1) * .2 }); add(.3, .25, .2, '#222', 0, .75, 0); break; }
    case 'plant': { hw = .3; hh = .6; hd = .3; mass = 10; name = 'Potted plant'; m = 'soft'; cyl(grp, .25, .4, T('#b8683a'), 0, -.4, 0, 10); for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.IcosahedronGeometry(.22, 0), T('#3a8a3a')); l.position.set(rnd(-.2, .2), rnd(0, .5), rnd(-.2, .2)); grp.add(l); } break; }
    case 'counter': { hw = 1.4; hh = .55; hd = .4; mass = 140; name = 'Counter'; add(2.8, 1.1, .8, '#c4161c', 0, 0, 0); add(2.9, .08, .9, '#e8e8e8', 0, .58, 0); add(.4, .35, .3, '#ddd', -.8, .8, 0); break; }
    case 'throne': { hw = .6; hh = .9; hd = .5; mass = 50; name = "Santa's throne"; add(1.2, .6, 1, '#c4161c', 0, -.6, 0); add(1.2, 1.6, .25, '#c4161c', 0, .1, -.45); add(1.3, .15, .3, '#e8c23a', 0, .9, -.45); break; }
    case 'presents': { hw = .5; hh = .35; hd = .5; mass = 8; name = 'Presents'; m = 'soft'; for (let i = 0; i < 3; i++) { const s = rnd(.3, .5); add(s, s, s, pick(['#c4161c', '#2a8a3a', '#e8c23a', '#3a6ad8']), rnd(-.25, .25), -.35 + s / 2 + i * .15, rnd(-.25, .25), { ry: rnd(0, 1) }); } break; }
    case 'ladder': { hw = .3; hh = 1.1; hd = .5; mass = 12; name = 'Ladder'; m = 'metal'; add(.05, 2.2, .05, '#c8c8c8', -.25, 0, 0, { ol: 0, rx: .2 }); add(.05, 2.2, .05, '#c8c8c8', .25, 0, 0, { ol: 0, rx: .2 }); for (let i = 0; i < 6; i++) add(.5, .04, .04, '#c8c8c8', 0, -.9 + i * .36, -.18 + i * .07, { ol: 0 }); break; }
    case 'paint': { hw = .4; hh = .2; hd = .4; mass = 8; name = 'Paint cans'; m = 'metal'; for (let i = 0; i < 4; i++) cyl(grp, .14, .3, T(pick(['#e8e0cc', '#c84a4a', '#4a8ac8'])), rnd(-.25, .25), -.05, rnd(-.25, .25), 10); break; }
    case 'desk': { hw = .6; hh = .4; hd = .4; mass = 22; name = 'Desk'; add(1.1, .06, .65, '#c8a070', 0, .35, 0); add(.06, .7, .6, '#666', -.5, 0, 0, { ol: 0 }); add(.06, .7, .6, '#666', .5, 0, 0, { ol: 0 }); add(.45, .05, .45, '#3a6aa8', 0, -.05, .55); break; }
    case 'filing': { hw = .3; hh = .7; hd = .35; mass = 45; name = 'Filing cabinet'; m = 'metal'; add(.6, 1.4, .7, '#7a8288', 0, 0, 0); for (let i = 0; i < 4; i++) add(.5, .02, .02, '#bbb', 0, -.5 + i * .33, .36, { ol: 0 }); break; }
    case 'cooler': { hw = .45; hh = .9; hd = .4; mass = 80; name = 'Drinks cooler'; m = 'glass'; add(.9, 1.8, .8, '#e8e8e8', 0, 0, 0); add(.75, 1.4, .02, basic('#bfe8ff'), 0, .05, .41, { ol: 0 }); for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) add(.1, .25, .1, pick(['#c4161c', '#2a8a3a', '#e8c23a', '#3a6ad8']), -.28 + i * .14, -.45 + r * .45, .3, { ol: 0 }); break; }
    case 'tires': { hw = .45; hh = .45; hd = .45; mass = 40; name = 'Tire stack'; m = 'rubber'; for (let i = 0; i < 3; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(.32, .14, 8, 14).rotateX(Math.PI / 2), T('#1a1a1a')); t.position.y = -.3 + i * .28; grp.add(t); } break; }
    case 'bed': { hw = 1; hh = .35; hd = 1.2; mass = 70; name = 'Motel bed'; m = 'cloth'; add(2, .5, 2.4, '#8a6a4a', 0, -.1, 0); add(1.9, .2, 2.2, pick(['#e8c860', '#c87a9a', '#7aa0c8']), 0, .25, .05); add(1.6, .2, .4, '#fff', 0, .35, -.9); add(2, .9, .12, '#6a4a30', 0, .15, -1.2); break; }
    case 'barrel': { hw = .35; hh = .5; hd = .35; mass = 50; name = 'Barrel'; m = 'metal'; cyl(grp, .35, 1, T(pick(['#2a5a9a', '#c84a2a', '#3a7a3a'])), 0, 0, 0, 14); break; }
    default: return;
  }
  grp.position.set(wx, wy + hh, wz); grp.rotation.y = yaw;
  const body = new CANNON.Body({ mass, material: g.mats.prop }); body.addShape(new CANNON.Box(new CANNON.Vec3(hw, hh, hd))); body.position.set(wx, wy + hh, wz); body.quaternion.setFromEuler(0, yaw, 0); body.allowSleep = true;
  g.dynamic(grp, body);
  return new Breakable(g, { obj: grp, body, hp: 30 + mass * .3, name, mat: m, points: 20, size: Math.max(hw, hd) });
}

// ---------------- the building ----------------
/**
 * building(g, {x, z, yaw, w, d, floors, gh, fh, wall, color, trim, roof, shops, crash, ...})
 * Local frame: the front faces local +z. shops: [{name, sub, col, theme, state}] one per ground-floor bay.
 */
export function building(g, o) {
  const { x, z, yaw = 0, w, d, floors = 2, fh = 3.4, wall = 'brick', color = '#9a5a44', trim = '#e8e0cc', shops = [], crash = true } = o;
  const gh = o.gh ?? (shops.length ? 5.2 : 3.6), H = gh + floors * fh, y0 = o.y ?? g.heightAt(x, z);
  const grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = yaw; g.add(grp);
  const F = d / 2, wm = wallMat(wall, color, w, H), wmSide = wallMat(wall, color, d, H), trimM = T(trim), roofM = T(o.roof || '#4a4448');
  const solid = []; // physics boxes in local space
  const sbox = (hx, hy, hz, cx, cy, cz) => solid.push([hx, hy, hz, V(cx, cy, cz)]);

  // ---------- ground floor ----------
  const n = shops.length, pil = .8, endW = .9;
  const bayW = n ? (w - endW * 2 - pil * (n - 1)) / n : 0, bd = Math.min(7.5, d - 3);
  if (n && crash) {
    // back of the ground floor, end walls and the pillars between bays are solid; the bays are open behind glass
    box(grp, w, gh, d - bd, wm, 0, gh / 2, -bd / 2, { ol: 0 }); sbox(w / 2, gh / 2, (d - bd) / 2, 0, gh / 2, -bd / 2);
    for (const s of [-1, 1]) { box(grp, endW, gh, bd, wm, s * (w / 2 - endW / 2), gh / 2, F - bd / 2, { ol: .03 }); sbox(endW / 2, gh / 2, bd / 2, s * (w / 2 - endW / 2), gh / 2, F - bd / 2); }
    for (let i = 1; i < n; i++) { const px = -w / 2 + endW + i * bayW + (i - .5) * pil; box(grp, pil, gh, bd, wm, px, gh / 2, F - bd / 2, { ol: .03 }); sbox(pil / 2, gh / 2, bd / 2, px, gh / 2, F - bd / 2); }
    // a one-storey block: the roof carries on over the bays (it used to stop at the back room, so the school cafeteria's
    // roof had a hole over the lunch line that trucks dropped a wheel into and got stuck: Pat's note, 2026-12-20)
    if (!floors) { box(grp, w, .04, bd, [wmSide, wmSide, roofM, roofM, wm, wm], 0, gh - .02, F - bd / 2, { ol: 0 }); sbox(w / 2, .15, bd / 2, 0, gh - .15, F - bd / 2); }
  } else { box(grp, w, gh, d, [wmSide, wmSide, roofM, roofM, wm, wm], 0, gh / 2, 0, { ol: .04 }); sbox(w / 2, gh / 2, d / 2, 0, gh / 2, 0); }

  // ---------- upper floors ----------
  if (floors > 0) {
    box(grp, w, floors * fh, d, [wmSide, wmSide, roofM, roofM, wm, wm], 0, gh + floors * fh / 2, 0, { ol: .05 }); sbox(w / 2, floors * fh / 2, d / 2, 0, gh + floors * fh / 2, 0);
    // a string course between floors and a cornice on top: the shadows these cast are most of what makes a facade read as real
    box(grp, w + .3, .22, .3, trimM, 0, gh + .05, F + .1, { ol: .015 });
    for (let f = 1; f < floors; f++) box(grp, w + .1, .12, .16, trimM, 0, gh + f * fh, F + .05, { ol: 0 });
    const nw = Math.max(1, Math.floor((w - 2) / (o.winSpacing || 3.2))), sp = (w - 2) / nw;
    const row = (tg, zf) => { for (let f = 0; f < floors; f++) for (let i = 0; i < nw; i++) window_(tg, -w / 2 + 1 + sp * (i + .5), gh + f * fh + fh * .52, zf, Math.min(1.6, sp * .55), fh * .52, { trim, lit: o.lit, boarded: o.boarded }); };
    row(grp, F);
    if (o.backWindows) { const bg = new THREE.Group(); bg.rotation.y = Math.PI; grp.add(bg); row(bg, F); if (o.backGround) for (let i = 0; i < nw; i++) window_(bg, -w / 2 + 1 + sp * (i + .5), gh * .5, F, Math.min(1.6, sp * .55), gh * .45, { trim, lit: o.lit }); }
    // side windows, fewer
    for (const s of [-1, 1]) if (o.sideWindows !== false) {
      const ns = Math.max(1, Math.floor((d - 3) / 4.5)), ssp = (d - 3) / ns;
      for (let f = 0; f < floors; f++) for (let i = 0; i < ns; i++) {
        const sg = new THREE.Group(); sg.position.set(s * w / 2, 0, -d / 2 + 1.5 + ssp * (i + .5)); sg.rotation.y = s * Math.PI / 2; grp.add(sg);
        window_(sg, 0, gh + f * fh + fh * .52, 0, 1.3, fh * .5, { trim, lit: o.lit, boarded: o.boarded });
      }
    }
  }
  // ---------- roof: parapet, cap, and the junk that lives up there ----------
  const cap = (len, px, pz, ry) => box(grp, len, .7, .35, wm, px, H + .35, pz, { ry, ol: .02 });
  if (o.parapet !== false) { cap(w, 0, F - .17, 0); cap(w, 0, -F + .17, 0); cap(d, -w / 2 + .17, 0, Math.PI / 2); cap(d, w / 2 - .17, 0, Math.PI / 2); box(grp, w + .5, .2, .55, trimM, 0, H + .78, F - .1, { ol: .015 }); }
  if (o.cornice !== false) { box(grp, w + .8, .35, .7, trimM, 0, H - .1, F + .2, { ol: .02 }); for (let i = 0; i < Math.floor(w / 1.2); i++) box(grp, .18, .25, .4, trimM, -w / 2 + .6 + i * 1.2, H - .4, F + .1, { ol: 0, shadow: false }); }
  if (o.rooftop !== false) {
    for (let i = 0; i < Math.max(1, Math.round(w * d / 260)); i++) { const hx = rnd(-w / 2 + 2, w / 2 - 3), hz = rnd(-F + 2, F - 3); box(grp, 2.2, 1.2, 1.6, T('#a8aaa8'), hx, H + .6, hz, { ol: .02 }); cyl(grp, .5, .1, T('#555'), hx, H + 1.25, hz, 14); box(grp, .3, .3, 2, T('#888'), hx + 1.2, H + .3, hz, { ol: 0 }); }
    for (let i = 0; i < 3; i++) cyl(grp, .12, rnd(.5, 1.2), T('#8a8a8a'), rnd(-w / 2 + 1, w / 2 - 1), H + .5, rnd(-F + 1, F - 1), 8);
    if (o.tank) { // a wooden water tank on stilts
      const tx = o.tank === true ? w / 2 - 3 : o.tank, tz = -F + 3.5;
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(grp, .18, 3, .18, T('#5a4030'), tx + a * 1.1, H + 1.5, tz + b * 1.1, { ol: 0 });
      const barrel = cyl(grp, 1.7, 2.8, T('#8a6a48'), tx, H + 4.4, tz, 16); addOutline(barrel, .03);
      for (const yy of [-.9, 0, .9]) cyl(grp, 1.74, .1, T('#3a3a3a'), tx, H + 4.4 + yy, tz, 16);
      const top = new THREE.Mesh(new Cone(1.85, 1.1, 16), T('#5a4a3a')); top.position.set(tx, H + 6.35, tz); top.castShadow = true; grp.add(top);
    }
    if (o.antenna !== false && Math.random() < .7) { const ax = rnd(-w / 2 + 1, w / 2 - 1), az = rnd(-F + 1, 0); box(grp, .08, .9, .08, T('#888'), ax, H + .45, az, { ol: 0 }); // a satellite dish (the old fishbone aerial read as a cross)
      const dish = cyl(grp, .48, .07, T('#d8d8d4'), ax, H + 1.05, az + .12, 14); dish.rotation.x = 1.05; box(grp, .04, .04, .4, T('#888'), ax, H + 1.1, az + .3, { ol: 0, rx: -.5 }); }
  }
  // ---------- drainpipes, a fire escape, a ghost sign on the side ----------
  for (const s of [-1, 1]) { cyl(grp, .09, H, T('#6a6a68'), s * (w / 2 - .3), H / 2, F + .1, 8); box(grp, .3, .3, .3, T('#6a6a68'), s * (w / 2 - .3), H - .1, F + .1, { ol: 0 }); }
  if (o.service !== false) { // doors, shutters, vents and meters on the sides and the back
    serviceWall(grp, { z: -F, ry: Math.PI, len: w, h: gh, every: 4.2 });
    for (const s of [-1, 1]) serviceWall(grp, { x: s * w / 2, ry: s * Math.PI / 2, len: d, h: gh, every: 3.4, kinds: ['meter', 'door', 'louver', 'window', 'fan'] });
  }
  if (o.fireEscape != null && floors > 0) {
    const ex = o.fireEscape, m = T('#2a2a2c');
    for (let f = 0; f < floors; f++) {
      const py = gh + f * fh + .1; box(grp, 3.4, .08, 1.3, m, ex, py, F + .7, { ol: 0 });
      box(grp, 3.4, .05, .05, m, ex, py + 1, F + 1.33, { ol: 0 }); for (let k = 0; k < 9; k++) box(grp, .03, 1, .03, m, ex - 1.65 + k * .41, py + .5, F + 1.33, { ol: 0, shadow: false });
      if (f < floors - 1) box(grp, .7, .06, Math.hypot(fh, 2.6), m, ex + (f % 2 ? -.9 : .9), py + fh / 2, F + .75, { ol: 0, rx: 0, ry: Math.PI / 2, rz: (f % 2 ? 1 : -1) * Math.atan2(fh, 2.6) });
    }
    box(grp, .5, 2.2, .05, m, ex + 1.3, gh - 1.2, F + 1.3, { ol: 0 }); // the drop ladder, pulled up
  }
  if (o.ghost) { // a faded painted ad on the side wall
    const t = paint(512, 256, (c, ww, hh) => { c.globalAlpha = .55; words(c, o.ghost[0], ww / 2, hh * .4, 64, o.ghost[2] || '#f4ecd8'); c.font = '700 30px Rubik, Arial'; c.textAlign = 'center'; c.fillStyle = o.ghost[2] || '#f4ecd8'; c.fillText(o.ghost[1] || '', ww / 2, hh * .72); c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * .6})`; c.fillRect(Math.random() * ww, Math.random() * hh, 3 + Math.random() * 10, 2 + Math.random() * 5); } });
    const m = new THREE.MeshToonMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    plane(grp, Math.min(d - 2, 14), Math.min(H - gh, 7), m, (o.ghostSide || 1) * (w / 2 + .02), gh + (H - gh) / 2, 0, (o.ghostSide || 1) * Math.PI / 2);
  }

  // ---------- the shopfronts ----------
  for (let i = 0; i < n; i++) {
    const shop = shops[i], th = THEMES[shop.state === 'lease' ? 'lease' : shop.theme] || THEMES.office, cx = -w / 2 + endW + bayW / 2 + i * (bayW + pil);
    const dead = shop.state === 'lease' || th.dark;
    // sign band over the bay
    const st = paint(512, 96, (c, ww, hh) => { c.fillStyle = shop.band || '#2a2428'; c.fillRect(0, 0, ww, hh); words(c, shop.name || '', ww / 2, hh * .44, Math.min(54, 900 / Math.max(6, (shop.name || '').length)), dead ? '#5a5258' : shop.col || '#ffd84a', dead ? null : '#fff'); c.font = '700 16px Rubik, Arial'; c.fillStyle = dead ? '#5a5258' : '#f4ecd2'; c.textAlign = 'center'; c.fillText(shop.sub || '', ww / 2, hh * .84); grime(c, ww, hh, 200, .15); });
    const signM = dead ? toon('#fff', { map: st }) : new THREE.MeshBasicMaterial({ map: st, color: new THREE.Color('#fff').multiplyScalar(1.1) });
    box(grp, bayW + pil, 1.15, .3, [trimM, trimM, trimM, trimM, signM, trimM], cx, gh - .58, F + .15, { ol: .02 });
    if (!crash) { plane(grp, bayW, gh - 1.4, winMat(dead ? 'boarded' : 'lit'), cx, (gh - 1.2) / 2, F + .03); continue; }
    // awning: a striped slope over the window
    if (shop.awning !== false && !dead) {
      const at = mat('awn' + shop.col, () => toon('#fff', { map: paint(64, 16, (c, ww, hh) => { for (let k = 0; k < 8; k++) { c.fillStyle = k % 2 ? '#f4ecd8' : (shop.col || '#c4161c'); c.fillRect(k * 8, 0, 8, hh); } }) }));
      box(grp, bayW + .2, .08, 1.6, at, cx, gh + .45, F + .8, { rx: .35, ol: .015 });
      box(grp, bayW + .2, .35, .04, at, cx, gh + .03, F + 1.55, { ol: 0, shadow: false });
    }
    // the room behind the glass: floor, back wall, ceiling with light panels, side walls
    const fl = mat('fl' + (shop.theme || 'x') + (dead ? 'd' : ''), () => { const t = th.floor(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(bayW / 3, bd / 3); return toon('#fff', { map: t }); });
    plane(grp, bayW, bd, fl, cx, .03, F - bd / 2, 0, -Math.PI / 2);
    const bw = backWall(th, shop), bwM = dead ? toon('#888', { map: bw }) : toon('#fff', { map: bw, emissiveMap: bw, emissive: '#5a4a3a' });
    plane(grp, bayW, gh - .1, bwM, cx, (gh - .1) / 2, F - bd + .02);
    const sideM = T(dead ? '#6a6a66' : (th.wall || '#e8e0cc'));
    plane(grp, bd, gh - .1, sideM, cx - bayW / 2 + .02, (gh - .1) / 2, F - bd / 2, Math.PI / 2); plane(grp, bd, gh - .1, sideM, cx + bayW / 2 - .02, (gh - .1) / 2, F - bd / 2, -Math.PI / 2);
    plane(grp, bayW, bd, T('#d8d4c8'), cx, gh - .05, F - bd / 2, 0, Math.PI / 2);
    if (!dead) for (let k = 0; k < 2; k++) box(grp, bayW * .3, .05, 1, basic('#fff4d8'), cx + (k ? 1 : -1) * bayW * .22, gh - .1, F - bd / 2, { ol: 0, shadow: false });
    // props inside (they fly out when you come through)
    const list = th.props || [];
    list.forEach((k, j) => {
      const px = cx + (list.length > 1 ? (j / (list.length - 1) - .5) * (bayW - 2) : 0), pz = F - bd + 1.2 + (j % 2) * 1.6;
      const wp = grp.localToWorld(V(px, 0, pz)); iprop(g, k, wp.x, y0, wp.z, yaw + (j % 2 ? 0 : rnd(-.2, .2)));
    });
    // the glass, which breaks
    const pane = new THREE.Group(), gw = bayW, ghh = gh - 1.2;
    const glassM = mat('glass', () => new THREE.MeshStandardMaterial({ color: '#9ac0d8', transparent: true, opacity: .32, roughness: .05, metalness: .4, depthWrite: false }));
    const p = plane(pane, gw, ghh, glassM, 0, 0, 0); p.renderOrder = 2;
    // door frame and mullions in the glass, and something painted on it
    for (const xx of [-gw / 2, -gw * .12, gw * .12, gw / 2]) box(pane, .1, ghh, .1, T('#8a8890'), xx, 0, 0, { ol: 0, shadow: false });
    box(pane, gw, .12, .12, T('#8a8890'), 0, -ghh / 2 + .05, 0, { ol: 0, shadow: false });
    const lett = paint(256, 128, (c, ww, hh) => { c.clearRect(0, 0, ww, hh); if (dead) { c.fillStyle = '#f4ecd2'; c.fillRect(30, 30, 196, 60); words(c, 'FOR LEASE', ww / 2, 60, 26, '#c4161c'); } else { words(c, shop.state === 'closing' ? 'EVERYTHING MUST GO' : (shop.glass || pick(GLASS[shop.theme] || ['OPEN', 'COME IN', 'HOURS: 9-9'])), ww / 2, 40, 22, shop.state === 'closing' ? '#c4161c' : '#fff', shop.state === 'closing' ? '#ffd84a' : shop.col); } });
    const lm = new THREE.MeshBasicMaterial({ map: lett, transparent: true, depthWrite: false }); const lp = plane(pane, gw * .55, gw * .27, lm, gw * .2, ghh * .1, .03); lp.renderOrder = 3;
    pane.position.set(cx, ghh / 2, F - .05); grp.add(pane); grp.updateMatrixWorld(true);
    const wpos = pane.getWorldPosition(V(0, 0, 0)), wq = pane.getWorldQuaternion(new THREE.Quaternion());
    const pb = new CANNON.Body({ mass: 0 }); pb.addShape(new CANNON.Box(new CANNON.Vec3(gw / 2, ghh / 2, .08))); pb.position.set(wpos.x, wpos.y, wpos.z); pb.quaternion.set(wq.x, wq.y, wq.z, wq.w); g.W.addBody(pb);
    (g.noBake || (g.noBake = [])).push(pane);
    const br = new Breakable(g, { obj: pane, body: pb, hp: 6, name: 'Shop window', mat: 'glass', points: 60, size: gw / 2, keep: [pane] });
    br.noBlob = true; br.onBreak = () => shatter(g, br, pane, pb, gw, ghh);
    // the glass never stops a truck: any truck touching it goes straight through, and it shatters around them
    pb.collisionResponse = false;
    pb.addEventListener('collide', e => { if (e.body.collisionFilterGroup === 4 && !br.broken) { const t = e.body.userData?.truck; queueMicrotask(() => br.smash()); if (t) t.damage?.(1.5, 'Glass'); } });
  }
  // one physics body for all of the building's solid parts
  grp.updateMatrixWorld(true);
  g.solid(null, solid.map(([hx, hy, hz, off]) => [hx, hy, hz, off]), { pos: grp.position, quat: grp.quaternion });
  return grp;
}

const shardGeo = new THREE.BufferGeometry(); shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .3, 0, 0, .1, .4, 0], 3)); shardGeo.computeVertexNormals();
function shatter(g, br, pane, body, gw, gh) {
  const at = pane.getWorldPosition(V(0, 0, 0)); g.W.removeBody(body); pane.visible = false; sfx.glass(at); sfx.glass(at.clone().add(V(1, 0, 0)));
  const q = pane.getWorldQuaternion(new THREE.Quaternion()), n = V(0, 0, -1).applyQuaternion(q), side = V(1, 0, 0).applyQuaternion(q);
  const m = mat('shard', () => new THREE.MeshStandardMaterial({ color: '#cfe4f0', roughness: .05, metalness: .6, side: THREE.DoubleSide, transparent: true, opacity: .7 }));
  for (let i = 0; i < 22; i++) {
    const s = new THREE.Mesh(shardGeo, m); s.scale.setScalar(rnd(.5, 1.4));
    const b = new CANNON.Body({ mass: .5, linearDamping: .2 }); b.addShape(new CANNON.Box(new CANNON.Vec3(.12, .02, .12)));
    const p = at.clone().addScaledVector(side, rnd(-gw / 2, gw / 2)).add(V(0, rnd(-gh / 2, gh / 2), 0)); b.position.set(p.x, p.y, p.z);
    const v = n.clone().multiplyScalar(rnd(1, 4)).add(V(rnd(-1, 1), rnd(0, 2), rnd(-1, 1))); b.velocity.set(v.x, v.y, v.z); b.angularVelocity.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9));
    b.collisionFilterGroup = 8; b.collisionFilterMask = 1 | 2 | 16; g.W.addBody(b); g.S.add(s); g.dynamic(s, b, { life: rnd(3, 6) });
  }
  for (let i = 0; i < 12; i++) g.fx.emit('spark', at.clone().addScaledVector(side, rnd(-gw / 2, gw / 2)).add(V(0, rnd(-1, 1), 0)), { vel: n.clone().multiplyScalar(4).add(V(rnd(-2, 2), rnd(0, 3), rnd(-2, 2))), size: .12, grow: .02, life: .4 });
}
