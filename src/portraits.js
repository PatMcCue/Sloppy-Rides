// Permit photos: each driver's ID picture, drawn by hand in canvas 2D. Cartoon, flat colour with a heavy ink line,
// shot against the county office's sad blue backdrop. One small painter per driver on top of a shared face kit.
const INK = '#1b1420';
const cache = new Map();

export function portraitURL(id, w = 240, h = 300) {
  const key = id + w; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  drawPortrait(c.getContext('2d'), id, w, h);
  const url = c.toDataURL('image/png'); cache.set(key, url); return url;
}

// just the outline of them, on nothing: a driver whose story isn't open yet
export function silhouetteURL(id, w = 240, h = 300) {
  const key = id + w + 'shape'; if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), P = PEOPLE[id] || PEOPLE.jefe;
  x.save(); x.scale(w / 240, h / 300); x.lineJoin = 'round'; x.lineCap = 'round'; people(x, P); x.restore();
  x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0b0710'; x.fillRect(0, 0, w, h);
  const url = c.toDataURL('image/png'); cache.set(key, url); return url;
}

export function drawPortrait(x, id, W, H) {
  const P = PEOPLE[id] || PEOPLE.jefe;
  x.save(); x.scale(W / 240, H / 300); x.lineJoin = 'round'; x.lineCap = 'round';
  // backdrop: the county's blue, a height chart nobody asked for, a bad flash
  const bg = x.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, P.bg || '#8fa6b8'); bg.addColorStop(1, '#5d7286'); x.fillStyle = bg; x.fillRect(0, 0, 240, 300);
  x.strokeStyle = '#ffffff30'; x.lineWidth = 2; x.font = '700 11px "Courier Prime",monospace'; x.fillStyle = '#ffffff55';
  for (let y = 30, n = 7; y < 300; y += 38, n--) { x.beginPath(); x.moveTo(0, y); x.lineTo(240, y); x.stroke(); x.fillText(`${n}'`, 6, y - 4); }
  const fl = x.createRadialGradient(150, 90, 10, 150, 90, 170); fl.addColorStop(0, '#ffffff38'); fl.addColorStop(1, '#ffffff00'); x.fillStyle = fl; x.fillRect(0, 0, 240, 300);
  P.back?.(x); people(x, P);
  // a little grain and a stapled corner, so it reads as a photo on paper
  for (let i = 0; i < 900; i++) { x.fillStyle = Math.random() < .5 ? '#ffffff0c' : '#0000000e'; x.fillRect(Math.random() * 240, Math.random() * 300, 2, 2); }
  x.fillStyle = '#c9ccd2'; x.strokeStyle = INK; x.lineWidth = 2; x.beginPath(); x.rect(14, 10, 28, 6); x.fill(); x.stroke();
  x.restore();
}

function people(x, P) {
  if (P.pair) { // two people on one permit: the partner a step behind and to the side, then the operator
    x.save(); x.translate(56, 42); x.scale(.86, .86); person(x, P.pair); x.restore();
    x.save(); x.translate(-40, 4); person(x, P); x.restore();
  } else person(x, P);
}

function person(x, P) {
  // shoulders and clothes
  body(x, P);
  // neck and head
  shape(x, P.skin, () => { x.moveTo(102, 196); x.lineTo(100, 228); x.quadraticCurveTo(120, 240, 140, 228); x.lineTo(138, 196); });
  x.fillStyle = '#0002'; x.beginPath(); x.moveTo(102, 204); x.quadraticCurveTo(120, 218, 138, 204); x.lineTo(138, 198); x.lineTo(102, 198); x.fill();
  P.hairBack?.(x);
  ears(x, P);
  head(x, P);
  P.face?.(x);
  eyes(x, P);
  nose(x, P);
  mouth(x, P);
  P.hair?.(x);
  P.top?.(x);
}

// ---------- the kit ----------
function shape(x, fill, path, lw = 4) { x.beginPath(); path(); x.closePath(); x.fillStyle = fill; x.fill(); x.strokeStyle = INK; x.lineWidth = lw; x.stroke(); }
function ell(x, cx, cy, rx, ry, fill, lw = 4, rot = 0) { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2); if (fill) { x.fillStyle = fill; x.fill(); } if (lw) { x.strokeStyle = INK; x.lineWidth = lw; x.stroke(); } }
function line(x, pts, lw = 4, col = INK) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); }
function curve(x, a, b, c, d, e, f, lw = 4, col = INK) { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(c, d, e, f); x.strokeStyle = col; x.lineWidth = lw; x.stroke(); }
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };

function body(x, P) {
  const w = P.build || 1;
  shape(x, P.shirt, () => { x.moveTo(120 - 104 * w, 300); x.quadraticCurveTo(120 - 100 * w, 236, 120 - 40, 222); x.quadraticCurveTo(120, 238, 160, 222); x.quadraticCurveTo(120 + 100 * w, 236, 120 + 104 * w, 300); });
  P.clothes?.(x);
}
function head(x, P) {
  const { cx = 120, cy = 140, w = 50, h = 62, jaw = .82 } = P.head || {};
  shape(x, P.skin, () => {
    x.moveTo(cx - w, cy - 6);
    x.bezierCurveTo(cx - w, cy - h * 1.15, cx + w, cy - h * 1.15, cx + w, cy - 6);
    x.bezierCurveTo(cx + w, cy + h * .55, cx + w * jaw * .6, cy + h * .95, cx, cy + h);
    x.bezierCurveTo(cx - w * jaw * .6, cy + h * .95, cx - w, cy + h * .55, cx - w, cy - 6);
  });
  // cheeks catch the flash; the far side of the jaw is in shadow
  x.fillStyle = '#0000001a'; x.beginPath(); x.ellipse(cx + w * .62, cy + 18, w * .3, h * .55, 0, 0, Math.PI * 2); x.fill();
  if (P.blush) { x.fillStyle = P.blush; ell(x, cx - w * .55, cy + 22, 11, 6, P.blush, 0); ell(x, cx + w * .55, cy + 22, 11, 6, P.blush, 0); }
}
function ears(x, P) { const { cx = 120, cy = 140, w = 50 } = P.head || {}; ell(x, cx - w - 2, cy + 8, 9, 15, P.skin); ell(x, cx + w + 2, cy + 8, 9, 15, P.skin); P.earrings?.(x, cx - w - 2, cx + w + 2, cy + 24); }
function eyes(x, P) {
  const { cx = 120, cy = 140 } = P.head || {}, e = P.eyes || {}, sp = e.sp || 21, y = cy + (e.dy || 4);
  for (const s of [-1, 1]) {
    const ex = cx + s * sp;
    if (e.style === 'squint') { curve(x, ex - 10, y + 1, ex, y - 4 - (e.lift || 0), ex + 10, y + 1, 4.5); }
    else if (e.style === 'tired') { ell(x, ex, y, 10, 7, '#fff', 3.5); ell(x, ex + (e.look || 0), y + 1, 4.5, 4.5, INK, 0); x.fillStyle = P.skin; x.fillRect(ex - 12, y - 10, 24, 8); line(x, [ex - 11, y - 2, ex + 11, y - 2], 4); curve(x, ex - 8, y + 11, ex, y + 14, ex + 8, y + 11, 2.5, '#0005'); }
    else { ell(x, ex, y, e.rx || 10, e.ry || 11, '#fff', 3.5); ell(x, ex + (e.look || 0), y + 1, 5, 5.5, e.iris || INK, 0); ell(x, ex + (e.look || 0) + 2, y - 1.5, 1.6, 1.6, '#fff', 0); }
    // brows say most of it
    const b = e.brow || 0, t = (e.browT || 6) * (e.browW || 1);
    x.save(); x.translate(ex, y - (e.browY || 18)); x.rotate(s * b);
    x.beginPath(); x.moveTo(-13, 2); x.quadraticCurveTo(0, -5, 13, 2); x.lineWidth = t; x.strokeStyle = e.browCol || INK; x.stroke(); x.restore();
  }
  P.glasses?.(x, cx, y, sp);
}
function nose(x, P) {
  const { cx = 120, cy = 140 } = P.head || {}, n = P.nose || {}, y = cy + 24;
  if (n.style === 'big') { ell(x, cx + 2, y, 11, 9, shade(P.skin, .93), 3.5); }
  else if (n.style === 'hook') { x.beginPath(); x.moveTo(cx - 2, y - 22); x.quadraticCurveTo(cx + 12, y - 2, cx + 6, y + 4); x.quadraticCurveTo(cx, y + 6, cx - 4, y + 2); x.strokeStyle = INK; x.lineWidth = 3.5; x.stroke(); }
  else { x.beginPath(); x.moveTo(cx - 2, y - 16); x.quadraticCurveTo(cx - 9, y + 2, cx - 4, y + 4); x.quadraticCurveTo(cx + 2, y + 7, cx + 7, y + 3); x.strokeStyle = INK; x.lineWidth = 3.5; x.stroke(); }
  if (n.ring) ell(x, cx + 7, y + 3, 2.6, 2.6, '#f2d27a', 1.5);
}
function mouth(x, P) {
  const { cx = 120, cy = 140 } = P.head || {}, m = P.mouth || {}, y = cy + 42 + (m.dy || 0), w = m.w || 16;
  if (m.style === 'grin') { shape(x, '#5a1820', () => { x.moveTo(cx - w, y - 4); x.quadraticCurveTo(cx, y + 16, cx + w, y - 4); x.quadraticCurveTo(cx, y + 2, cx - w, y - 4); }, 3.5); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx - w + 3, y - 3); x.quadraticCurveTo(cx, y + 3, cx + w - 3, y - 3); x.lineTo(cx + w - 5, y + 1); x.quadraticCurveTo(cx, y + 5, cx - w + 5, y + 1); x.fill(); if (m.gap) { x.fillStyle = '#5a1820'; x.fillRect(cx - 2, y - 2, 4, 6); } if (m.guard) { x.fillStyle = m.guard; x.beginPath(); x.moveTo(cx - w + 4, y - 2); x.quadraticCurveTo(cx, y + 5, cx + w - 4, y - 2); x.lineTo(cx + w - 6, y + 3); x.quadraticCurveTo(cx, y + 8, cx - w + 6, y + 3); x.fill(); } }
  else if (m.style === 'frown') curve(x, cx - w, y + 4, cx, y - 6, cx + w, y + 4, 4);
  else if (m.style === 'smirk') curve(x, cx - w, y, cx + 2, y + 4, cx + w + 2, y - 7, 4);
  else if (m.style === 'tiny') curve(x, cx - 7, y, cx, y + 3, cx + 7, y, 3.5);
  else line(x, [cx - w, y, cx + w, y + (m.tilt || 0)], 4);
  m.extra?.(x, cx, y);
}

// ---------- the drivers ----------
const PEOPLE = {
  jefe: { // proud, stern, salsa-is-not-mild
    skin: '#b47a52', shirt: '#f4f1ea', build: 1.1, head: { w: 52, h: 60, jaw: .95 },
    eyes: { brow: -.22, browT: 8, browY: 17 }, nose: { style: 'big' }, mouth: { style: 'flat', w: 12, dy: 2 },
    clothes: x => { line(x, [120, 236, 120, 300], 3); for (const y of [252, 276]) { ell(x, 108, y, 3, 3, '#ddd', 2); ell(x, 132, y, 3, 3, '#ddd', 2); } shape(x, '#e8463a', () => { x.moveTo(90, 228); x.lineTo(120, 246); x.lineTo(150, 228); x.lineTo(150, 240); x.lineTo(120, 256); x.lineTo(90, 240); }, 3); },
    face: x => { // the mustache does the talking
      shape(x, '#1e1614', () => { x.moveTo(120, 170); x.bezierCurveTo(100, 166, 84, 172, 78, 190); x.bezierCurveTo(92, 182, 104, 182, 120, 180); x.bezierCurveTo(136, 182, 148, 182, 162, 190); x.bezierCurveTo(156, 172, 140, 166, 120, 170); }, 3);
    },
    hair: x => { shape(x, '#1e1614', () => { x.moveTo(70, 128); x.quadraticCurveTo(66, 82, 120, 76); x.quadraticCurveTo(174, 82, 170, 128); x.quadraticCurveTo(160, 100, 120, 98); x.quadraticCurveTo(80, 100, 70, 128); }); line(x, [70, 128, 70, 150], 6, '#1e1614'); line(x, [170, 128, 170, 150], 6, '#1e1614'); },
    top: x => { // green cap, gold bill, his name on it
      shape(x, '#1f9d55', () => { x.moveTo(66, 106); x.quadraticCurveTo(68, 58, 120, 56); x.quadraticCurveTo(172, 58, 174, 106); x.lineTo(66, 106); });
      shape(x, '#ffc928', () => { x.moveTo(62, 106); x.quadraticCurveTo(120, 96, 182, 106); x.quadraticCurveTo(190, 116, 176, 118); x.quadraticCurveTo(120, 108, 62, 116); });
      x.fillStyle = '#ffc928'; x.font = '400 17px Bungee,sans-serif'; x.textAlign = 'center'; x.fillText('EL JEFE', 120, 94); x.textAlign = 'left';
    },
  },
  sprinkles: { // ex rodeo clown, ice cream lady, cheerful in a slightly worrying way
    bg: '#a8b8c8', skin: '#f2cdb0', shirt: '#f7a8c4', head: { w: 48, h: 60 }, blush: '#ff7a9a66',
    eyes: { brow: .1, browT: 4, browY: 22, iris: '#3a7a68', rx: 11, ry: 12 }, nose: { style: 'big' }, mouth: { style: 'grin', w: 22, gap: true },
    face: x => { x.fillStyle = '#c47a5a'; for (const [a, b] of [[92, 158], [98, 164], [88, 166], [146, 158], [152, 165], [142, 166]]) { x.beginPath(); x.arc(a, b, 1.8, 0, 7); x.fill(); } ell(x, 122, 164, 9, 8, '#ff5a6acc', 0); },
    hairBack: x => { for (const [a, b, r] of [[70, 120, 22], [64, 150, 20], [72, 176, 17], [170, 120, 22], [176, 150, 20], [168, 176, 17]]) ell(x, a, b, r, r, '#d9c3cf'); },
    hair: x => { for (const [a, b, r] of [[82, 92, 20], [104, 80, 22], [130, 78, 22], [156, 90, 20], [70, 112, 16], [170, 112, 16]]) ell(x, a, b, r, r, '#d9c3cf'); },
    glasses: (x, cx, y, sp) => { for (const s of [-1, 1]) { x.save(); x.translate(cx + s * sp, y); x.scale(s, 1); x.beginPath(); x.moveTo(-16, -6); x.quadraticCurveTo(-4, -16, 18, -12); x.quadraticCurveTo(18, 10, 0, 12); x.quadraticCurveTo(-16, 10, -16, -6); x.strokeStyle = '#d4306c'; x.lineWidth = 5; x.stroke(); x.restore(); } line(x, [cx - 6, y - 4, cx + 6, y - 4], 4, '#d4306c'); },
    top: x => { // a paper soda-jerk cap, pinned at an angle
      shape(x, '#fff', () => { x.moveTo(88, 76); x.lineTo(160, 64); x.lineTo(162, 82); x.lineTo(90, 94); });
      x.fillStyle = '#8fe3c8'; x.fillRect(96, 80, 58, 5);
      x.fillStyle = '#d4306c'; x.font = '700 8px Rubik,sans-serif'; x.save(); x.translate(100, 89); x.rotate(-.17); x.fillText('MR. SPRINKLES', 0, 0); x.restore();
    },
    clothes: x => { for (let i = 0; i < 22; i++) { x.fillStyle = ['#fff', '#8fe3c8', '#ffd44a', '#6ac2ff'][i % 4]; x.save(); x.translate(30 + (i * 53) % 180, 250 + (i * 31) % 46); x.rotate(i); x.fillRect(-4, -1.5, 8, 3); x.restore(); } },
  },
  bill: { // forty words a year, thirty of them "low and slow"
    bg: '#9aa4a8', skin: '#d6977a', shirt: '#6e5a44', build: 1.2, head: { w: 54, h: 60, jaw: 1 },
    eyes: { style: 'squint', browT: 9, browY: 14, brow: -.08, browCol: '#e8e0d6' }, nose: { style: 'big' }, mouth: { style: 'flat', w: 0 },
    clothes: x => { shape(x, '#3b5f8a', () => { x.moveTo(70, 300); x.lineTo(78, 240); x.lineTo(96, 236); x.lineTo(98, 300); }, 3); shape(x, '#3b5f8a', () => { x.moveTo(170, 300); x.lineTo(162, 240); x.lineTo(144, 236); x.lineTo(142, 300); }, 3); ell(x, 87, 246, 4, 4, '#d8b04a', 2); ell(x, 153, 246, 4, 4, '#d8b04a', 2); },
    face: x => { // the beard has been growing since the brisket went on
      shape(x, '#eee8de', () => { x.moveTo(68, 150); x.quadraticCurveTo(70, 196, 92, 214); x.quadraticCurveTo(120, 246, 148, 214); x.quadraticCurveTo(170, 196, 172, 150); x.quadraticCurveTo(160, 178, 140, 176); x.quadraticCurveTo(120, 168, 100, 176); x.quadraticCurveTo(80, 178, 68, 150); });
      for (let i = 0; i < 9; i++) curve(x, 88 + i * 8, 192, 86 + i * 8, 210, 92 + i * 7, 222, 2, '#0002');
      line(x, [128, 184, 150, 176], 3, '#b08850'); // toothpick
    },
    top: x => { // a sweat-stained hat that has seen things
      shape(x, '#8a6a44', () => { x.moveTo(40, 110); x.quadraticCurveTo(120, 92, 200, 110); x.quadraticCurveTo(206, 124, 186, 120); x.quadraticCurveTo(120, 108, 54, 120); x.quadraticCurveTo(34, 124, 40, 110); });
      shape(x, '#9c7a50', () => { x.moveTo(72, 106); x.quadraticCurveTo(70, 60, 98, 62); x.quadraticCurveTo(120, 74, 142, 62); x.quadraticCurveTo(170, 60, 168, 106); });
      x.fillStyle = '#4a3420'; x.fillRect(72, 94, 96, 10); x.fillStyle = '#6a50303a'; x.beginPath(); x.ellipse(120, 84, 34, 9, 0, 0, 7); x.fill();
    },
    back: x => { for (let i = 0; i < 5; i++) { x.fillStyle = `rgba(230,230,230,${.18 - i * .03})`; x.beginPath(); x.arc(190 + i * 6, 120 - i * 26, 16 + i * 6, 0, 7); x.fill(); } },
  },
  glaze: { // roller derby jammer turned donut tycoon
    bg: '#9ab0c4', skin: '#6e4329', shirt: '#2bb3a8', head: { w: 48, h: 58 },
    eyes: { brow: -.12, browT: 5, browY: 18, look: 2 }, nose: {}, mouth: { style: 'grin', w: 20, guard: '#ff4f8bcc' },
    hairBack: x => { ell(x, 72, 92, 28, 28, '#1e1410'); ell(x, 168, 92, 28, 28, '#1e1410'); for (const [a, b] of [[60, 74], [80, 68], [158, 68], [180, 74]]) ell(x, a, b, 7, 7, '#2bb3a8', 0); },
    hair: x => { shape(x, '#1e1410', () => { x.moveTo(72, 120); x.quadraticCurveTo(74, 84, 120, 82); x.quadraticCurveTo(166, 84, 168, 120); x.quadraticCurveTo(150, 100, 120, 100); x.quadraticCurveTo(90, 100, 72, 120); }); },
    face: x => { x.save(); x.translate(152, 164); x.rotate(.3); x.fillStyle = '#ffd44a'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 4 : 9, a = i / 10 * Math.PI * 2; x.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } x.closePath(); x.fill(); x.strokeStyle = INK; x.lineWidth = 2; x.stroke(); x.restore(); },
    earrings: (x, l, r, y) => { for (const ex of [l, r]) { ell(x, ex, y + 8, 9, 9, '#d89a50', 3); ell(x, ex, y + 8, 3.5, 3.5, '#9ab0c4', 2); x.fillStyle = '#ff4f8b'; x.beginPath(); x.arc(ex, y + 8, 7, Math.PI * 1.1, Math.PI * 1.9); x.lineWidth = 3; x.strokeStyle = '#ff4f8b'; x.stroke(); } },
    clothes: x => { x.fillStyle = '#fff'; x.font = '400 22px Bungee,sans-serif'; x.textAlign = 'center'; x.fillText('HOLE', 120, 268); x.fillText('PUNCH', 120, 292); x.textAlign = 'left'; line(x, [60, 230, 76, 300], 6, '#ff4f8b'); line(x, [180, 230, 164, 300], 6, '#ff4f8b'); },
  },
  dill: { // fourth-generation pickler, great-grandmother's temper
    bg: '#a4b4a0', skin: '#f0d0b8', shirt: '#4f7a2a', head: { w: 48, h: 60, jaw: .9 }, blush: '#e8806a55',
    eyes: { brow: -.3, browT: 6, browY: 16, iris: '#4a6a8a' }, nose: { style: 'hook' }, mouth: { style: 'frown', w: 14 },
    hairBack: x => { shape(x, '#e8c870', () => { x.moveTo(72, 140); x.quadraticCurveTo(60, 200, 80, 232); x.lineTo(96, 228); x.quadraticCurveTo(80, 190, 86, 150); }); },
    hair: x => { for (let i = 0; i < 7; i++) ell(x, 74 + i * 15.5, 96 - Math.sin(i / 6 * Math.PI) * 10, 11, 8, '#e8c870', 3, (i - 3) * .3); },
    top: x => { // headscarf, knotted, with pickles on it
      shape(x, '#2e5a1e', () => { x.moveTo(66, 112); x.quadraticCurveTo(64, 60, 120, 58); x.quadraticCurveTo(176, 60, 174, 112); x.quadraticCurveTo(160, 92, 120, 90); x.quadraticCurveTo(80, 92, 66, 112); });
      for (const [a, b, r] of [[90, 78, .6], [118, 68, -.3], [146, 78, .4], [104, 88, -.8], [136, 88, .9]]) ell(x, a, b, 7, 3.5, '#b9c96a', 1.5, r);
      shape(x, '#2e5a1e', () => { x.moveTo(170, 102); x.lineTo(196, 92); x.lineTo(190, 112); }); shape(x, '#2e5a1e', () => { x.moveTo(170, 106); x.lineTo(194, 124); x.lineTo(176, 126); });
    },
    earrings: (x, l, r, y) => { for (const ex of [l, r]) ell(x, ex, y + 10, 8, 10, null, 3); },
    clothes: x => { shape(x, '#e8e0cc', () => { x.moveTo(86, 300); x.lineTo(92, 240); x.lineTo(148, 240); x.lineTo(154, 300); }, 3); x.fillStyle = '#4f7a2a'; x.font = '700 9px "Courier Prime",monospace'; x.textAlign = 'center'; x.fillText('BRZEZINSKI', 120, 262); x.fillText('& DAUGHTERS', 120, 276); x.fillText('EST. 1921', 120, 290); x.textAlign = 'left'; },
  },
  kernel: { // nineteen years on a bank mainframe; has tried turning it off and on again
    bg: '#8a9cae', skin: '#5e3a24', shirt: '#d42a2a', head: { w: 50, h: 60, jaw: .9 },
    eyes: { style: 'tired', look: 1, browT: 5, browY: 18, brow: .05 }, nose: { style: 'big' }, mouth: { style: 'flat', w: 12, tilt: 2 },
    face: x => { shape(x, '#bdb4ac', () => { x.moveTo(84, 178); x.quadraticCurveTo(88, 206, 120, 204); x.quadraticCurveTo(152, 206, 156, 178); x.quadraticCurveTo(140, 190, 120, 190); x.quadraticCurveTo(100, 190, 84, 178); }, 3); curve(x, 104, 174, 120, 168, 136, 174, 5, '#bdb4ac'); },
    hair: x => { shape(x, '#a8a098', () => { x.moveTo(72, 118); x.quadraticCurveTo(72, 80, 120, 80); x.quadraticCurveTo(168, 80, 168, 118); x.quadraticCurveTo(150, 98, 120, 98); x.quadraticCurveTo(90, 98, 72, 118); }, 3); },
    glasses: (x, cx, y, sp) => { for (const s of [-1, 1]) { x.strokeStyle = INK; x.lineWidth = 3.5; x.strokeRect(cx + s * sp - 15, y - 9, 30, 19); x.fillStyle = '#9ad8ff22'; x.fillRect(cx + s * sp - 15, y - 9, 30, 19); } line(x, [cx - 6, y - 2, cx + 6, y - 2], 3); },
    top: x => { // the headset never came off
      x.beginPath(); x.arc(120, 128, 62, Math.PI * 1.08, Math.PI * 1.92); x.strokeStyle = INK; x.lineWidth = 7; x.stroke(); x.strokeStyle = '#555'; x.lineWidth = 3; x.stroke();
      ell(x, 64, 148, 9, 15, '#333', 3); curve(x, 66, 162, 76, 194, 104, 192, 4); ell(x, 106, 192, 5, 4, '#333', 2);
    },
    clothes: x => { // polo collar, a lanyard, the badge
      shape(x, '#b81d18', () => { x.moveTo(94, 224); x.lineTo(120, 238); x.lineTo(104, 252); }, 3); shape(x, '#b81d18', () => { x.moveTo(146, 224); x.lineTo(120, 238); x.lineTo(136, 252); }, 3);
      line(x, [100, 230, 124, 272, 142, 230], 3, '#3a6ad8'); shape(x, '#fff', () => { x.rect(108, 266, 32, 30); }, 3);
      x.fillStyle = '#3a6ad8'; x.fillRect(110, 268, 28, 6); x.fillStyle = INK; x.font = '700 7px Rubik,sans-serif'; x.fillText('IT DEPT', 112, 284); x.fillText('#00019', 112, 292);
      x.fillStyle = '#ffd44a'; x.font = '400 11px Bungee,sans-serif'; x.fillText('KERNEL', 150, 290);
    },
  },
  wurst: { // thirty-one years at Engine Co. No. 9
    bg: '#a2a8b4', skin: '#e8a888', shirt: '#2a2e3a', build: 1.25, head: { w: 56, h: 60, jaw: 1 }, blush: '#e0605a55',
    eyes: { brow: .18, browT: 11, browY: 18, browCol: '#9a948c' }, nose: { style: 'big' }, mouth: { style: 'grin', w: 14, dy: 6 },
    face: x => { // a walrus mustache that has been entered in competitions
      shape(x, '#a49e96', () => { x.moveTo(120, 168); x.bezierCurveTo(98, 160, 70, 168, 60, 196); x.bezierCurveTo(78, 182, 96, 190, 120, 182); x.bezierCurveTo(144, 190, 162, 182, 180, 196); x.bezierCurveTo(170, 168, 142, 160, 120, 168); }, 3.5);
      curve(x, 60, 196, 52, 186, 58, 176, 4); curve(x, 180, 196, 188, 186, 182, 176, 4);
    },
    top: x => { // the old leather helmet, No. 9 shield
      shape(x, '#151515', () => { x.moveTo(34, 118); x.quadraticCurveTo(120, 102, 206, 118); x.quadraticCurveTo(214, 134, 186, 128); x.quadraticCurveTo(120, 118, 54, 128); x.quadraticCurveTo(26, 134, 34, 118); });
      shape(x, '#1e1e1e', () => { x.moveTo(62, 116); x.quadraticCurveTo(62, 50, 120, 48); x.quadraticCurveTo(178, 50, 178, 116); });
      for (const a of [84, 102, 138, 156]) curve(x, a, 112, a + (a - 120) * .1, 70, 120 + (a - 120) * .3, 52, 2.5, '#444');
      shape(x, '#e8b84a', () => { x.moveTo(104, 60); x.lineTo(136, 60); x.lineTo(140, 92); x.lineTo(120, 104); x.lineTo(100, 92); }, 3);
      x.fillStyle = '#b81d18'; x.font = '400 22px Bungee,sans-serif'; x.textAlign = 'center'; x.fillText('9', 120, 88); x.textAlign = 'left';
    },
    clothes: x => { line(x, [24, 274, 216, 274], 10, '#e8d84a'); line(x, [24, 274, 216, 274], 4, '#c8c8c8'); line(x, [96, 228, 98, 300], 4); line(x, [144, 228, 142, 300], 4); },
  },
  lobster: { // twenty-six years hauling traps; calls you "sternman"
    bg: '#8ea4b4', skin: '#c9906a', shirt: '#ffc928', head: { w: 48, h: 58, jaw: .85 },
    eyes: { style: 'squint', browT: 6, browY: 14, lift: 2, brow: -.1, browCol: '#6a6260' }, nose: { style: 'hook' }, mouth: { style: 'smirk', w: 14 },
    face: x => { line(x, [146, 150, 156, 172], 3, '#8a4a3a'); for (const d of [0, 6, 12]) curve(x, 160 + d * .3, 134 + d, 168, 138 + d, 172, 134 + d, 2, '#0004'); },
    hairBack: x => { shape(x, '#7a7470', () => { x.moveTo(70, 130); x.quadraticCurveTo(62, 190, 76, 214); x.lineTo(90, 206); x.quadraticCurveTo(80, 170, 84, 140); }); shape(x, '#7a7470', () => { x.moveTo(170, 130); x.quadraticCurveTo(178, 190, 164, 214); x.lineTo(150, 206); x.quadraticCurveTo(160, 170, 156, 140); }); line(x, [76, 160, 80, 200], 3, '#d8d0c8'); },
    top: x => { // sou'wester, brim turned down at the back
      shape(x, '#ffc928', () => { x.moveTo(52, 124); x.quadraticCurveTo(48, 60, 120, 56); x.quadraticCurveTo(192, 60, 188, 124); x.quadraticCurveTo(206, 140, 196, 148); x.quadraticCurveTo(170, 118, 120, 112); x.quadraticCurveTo(70, 118, 44, 148); x.quadraticCurveTo(34, 140, 52, 124); });
      curve(x, 64, 104, 120, 90, 176, 104, 3, '#c89a18'); line(x, [62, 128, 74, 200], 3, '#1c2f55'); line(x, [178, 128, 166, 200], 3, '#1c2f55');
    },
    clothes: x => { shape(x, '#1c2f55', () => { x.moveTo(86, 226); x.lineTo(120, 260); x.lineTo(154, 226); x.lineTo(154, 300); x.lineTo(86, 300); }, 3); for (let y = 262; y < 300; y += 8) line(x, [96, y, 144, y], 2, '#ffffff22'); ell(x, 76, 270, 4, 4, '#888', 2); ell(x, 164, 270, 4, 4, '#888', 2); },
  },
  curry: { // never on time, never late
    bg: '#98acbc', skin: '#a8693e', shirt: '#1a1a22', head: { w: 46, h: 58, jaw: .78 },
    eyes: { brow: -.2, browT: 5, browY: 17, look: -2, rx: 10, ry: 10 }, nose: { ring: true }, mouth: { style: 'smirk', w: 13 },
    hairBack: x => { shape(x, '#151015', () => { x.moveTo(156, 96); x.quadraticCurveTo(212, 90, 206, 150); x.quadraticCurveTo(200, 190, 214, 220); x.quadraticCurveTo(186, 200, 186, 150); x.quadraticCurveTo(186, 116, 160, 112); }); },
    hair: x => { shape(x, '#151015', () => { x.moveTo(72, 130); x.quadraticCurveTo(66, 80, 120, 78); x.quadraticCurveTo(172, 80, 168, 126); x.quadraticCurveTo(140, 96, 100, 104); x.quadraticCurveTo(82, 110, 72, 130); }); ell(x, 162, 96, 7, 5, '#ff8a1a', 2.5); },
    top: x => { // driving goggles pushed up, tinted lime
      x.beginPath(); x.moveTo(70, 104); x.quadraticCurveTo(120, 88, 170, 104); x.strokeStyle = INK; x.lineWidth = 9; x.stroke(); x.strokeStyle = '#ff8a1a'; x.lineWidth = 4; x.stroke();
      for (const s of [-1, 1]) { ell(x, 120 + s * 20, 96, 17, 12, '#9ad62a', 4); ell(x, 120 + s * 20 - 5, 92, 5, 3, '#ffffff99', 0); }
    },
    clothes: x => { // race suit, sponsor patches
      shape(x, '#9ad62a', () => { x.moveTo(96, 226); x.lineTo(120, 246); x.lineTo(144, 226); x.lineTo(150, 236); x.lineTo(120, 260); x.lineTo(90, 236); }, 3);
      shape(x, '#ff8a1a', () => { x.rect(54, 256, 40, 18); }, 2.5); x.fillStyle = INK; x.font = '700 8px Rubik,sans-serif'; x.fillText('TIFFIN', 59, 268);
      shape(x, '#fff', () => { x.rect(146, 256, 44, 18); }, 2.5); x.fillStyle = '#d42a2a'; x.font = '700 8px Rubik,sans-serif'; x.fillText('660cc', 154, 268);
    },
  },
  brunch: { // forty years as the town's funeral director; calls every wreck a lovely service
    bg: '#9098a4', skin: '#d8d0c8', shirt: '#141218', head: { w: 42, h: 70, jaw: .7, cy: 146 },
    eyes: { style: 'tired', browT: 4, browY: 20, brow: .1, sp: 18 }, nose: { style: 'hook' }, mouth: { style: 'tiny', dy: 8 },
    face: x => { line(x, [106, 186, 134, 186], 3); ell(x, 92, 170, 6, 10, '#0000000c', 0); ell(x, 148, 170, 6, 10, '#0000000c', 0); },
    hair: x => { shape(x, '#2a2830', () => { x.moveTo(78, 140); x.quadraticCurveTo(78, 100, 120, 98); x.quadraticCurveTo(162, 100, 162, 140); x.quadraticCurveTo(150, 116, 120, 114); x.quadraticCurveTo(90, 116, 78, 140); }, 3); },
    top: x => { // a top hat with a gold band
      shape(x, '#141218', () => { x.moveTo(50, 104); x.quadraticCurveTo(120, 92, 190, 104); x.quadraticCurveTo(196, 114, 180, 114); x.quadraticCurveTo(120, 106, 60, 114); x.quadraticCurveTo(44, 114, 50, 104); });
      shape(x, '#141218', () => { x.moveTo(80, 104); x.lineTo(76, 22); x.quadraticCurveTo(120, 14, 164, 22); x.lineTo(160, 104); });
      x.fillStyle = '#d8b04a'; x.fillRect(79, 82, 82, 10);
    },
    clothes: x => { // a black suit, white shirt, and a little gold waffle on the lapel
      shape(x, '#f4f0ea', () => { x.moveTo(104, 224); x.lineTo(120, 270); x.lineTo(136, 224); }, 3); shape(x, '#141218', () => { x.moveTo(112, 238); x.lineTo(120, 246); x.lineTo(128, 238); x.lineTo(124, 290); x.lineTo(116, 290); }, 2.5);
      shape(x, '#d8b04a', () => { x.rect(146, 252, 18, 18); }, 2.5); for (const d of [6, 12]) { line(x, [146 + d, 252, 146 + d, 270], 1.5); line(x, [146, 252 + d, 164, 252 + d], 1.5); }
    },
  },
  inspector: { // has closed four hundred and twelve trucks; gives himself a C
    bg: '#a4acb4', skin: '#ecd2bc', shirt: '#f2f2ee', head: { w: 50, h: 62, jaw: .85 },
    eyes: { brow: -.26, browT: 5, browY: 15, rx: 8, ry: 8 }, nose: {}, mouth: { style: 'frown', w: 12, dy: 2 },
    hair: x => { shape(x, '#7a6a5a', () => { x.moveTo(70, 134); x.quadraticCurveTo(66, 106, 84, 100); x.quadraticCurveTo(130, 86, 170, 104); x.quadraticCurveTo(140, 98, 96, 112); x.quadraticCurveTo(80, 118, 74, 134); }, 3); line(x, [166, 112, 170, 138], 7, '#7a6a5a'); },
    glasses: (x, cx, y, sp) => { for (const s of [-1, 1]) { x.strokeStyle = INK; x.lineWidth = 6; x.strokeRect(cx + s * sp - 16, y - 11, 32, 22); x.fillStyle = '#ffffff30'; x.fillRect(cx + s * sp - 13, y - 9, 10, 6); } line(x, [cx - 6, y - 4, cx + 6, y - 4], 5); },
    clothes: x => { shape(x, '#3a4a6a', () => { x.moveTo(114, 236); x.lineTo(126, 236); x.lineTo(130, 290); x.lineTo(120, 300); x.lineTo(110, 290); }, 3); line(x, [100, 228, 120, 240, 140, 228], 3);
      shape(x, '#b08a5a', () => { x.rect(150, 246, 52, 60); }, 3); x.fillStyle = '#ddd'; x.fillRect(166, 242, 20, 8); x.fillStyle = '#fff'; x.fillRect(156, 256, 40, 44); x.fillStyle = '#c4161c'; x.font = '400 26px Bungee,sans-serif'; x.fillText('C', 164, 290); },
  },
};
PEOPLE.greekish = { // a wheat farmer's kid turned god of garlic sauce; the beard came first
  bg: '#a8b4c0', skin: '#eab89c', shirt: '#1c1a20', build: 1.3, head: { w: 54, h: 60, jaw: 1 }, blush: '#e0786a55',
  eyes: { style: 'squint', lift: 3, brow: .12, browT: 7, browY: 19, browCol: '#8a8278', sp: 22 }, nose: { style: 'big' }, mouth: { style: 'grin', w: 13, dy: 2 },
  face: x => { // the beard: big, grey, salt-and-pepper, comes down to the collar
    shape(x, '#bdb8b0', () => { x.moveTo(66, 146); x.quadraticCurveTo(64, 206, 92, 230); x.quadraticCurveTo(120, 256, 148, 230); x.quadraticCurveTo(176, 206, 174, 146); x.quadraticCurveTo(166, 172, 146, 174); x.quadraticCurveTo(134, 166, 120, 168); x.quadraticCurveTo(106, 166, 94, 174); x.quadraticCurveTo(74, 172, 66, 146); });
    for (let i = 0; i < 26; i++) { const a = 84 + (i * 37) % 72, b = 184 + (i * 23) % 36; line(x, [a, b, a + 2, b + 9], 2, i % 3 ? '#8a847c' : '#f4f0ea'); }
    shape(x, '#a8a29a', () => { x.moveTo(120, 170); x.bezierCurveTo(104, 164, 90, 170, 88, 184); x.bezierCurveTo(100, 178, 110, 180, 120, 178); x.bezierCurveTo(130, 180, 140, 178, 152, 184); x.bezierCurveTo(150, 170, 136, 164, 120, 170); }, 3);
    shape(x, '#5a1820', () => { x.moveTo(108, 190); x.quadraticCurveTo(120, 202, 132, 190); x.quadraticCurveTo(120, 194, 108, 190); }, 3); // the grin, peeking out of the beard
  },
  glasses: (x, cx, y, sp) => { for (const s of [-1, 1]) { ell(x, cx + s * sp, y, 17, 13, '#6a9ad866', 4.5); ell(x, cx + s * sp - 6, y - 4, 4, 2.5, '#ffffff88', 0); } line(x, [cx - 5, y - 2, cx + 5, y - 2], 4); line(x, [cx - sp - 17, y - 2, cx - 52, y - 4], 4); line(x, [cx + sp + 17, y - 2, cx + 52, y - 4], 4); },
  top: x => { // the brown hat, short brim, worn every day since Detroit
    shape(x, '#6a4428', () => { x.moveTo(50, 110); x.quadraticCurveTo(120, 94, 190, 110); x.quadraticCurveTo(198, 122, 180, 122); x.quadraticCurveTo(120, 110, 60, 122); x.quadraticCurveTo(42, 122, 50, 110); });
    shape(x, '#7a5232', () => { x.moveTo(72, 108); x.quadraticCurveTo(68, 58, 100, 56); x.quadraticCurveTo(120, 66, 140, 56); x.quadraticCurveTo(172, 58, 168, 108); });
    x.fillStyle = '#3a2416'; x.fillRect(72, 94, 96, 11); x.fillStyle = '#ffc81e'; x.beginPath(); x.moveTo(152, 92); x.lineTo(146, 100); x.lineTo(150, 100); x.lineTo(147, 108); x.lineTo(155, 98); x.lineTo(151, 98); x.closePath(); x.fill();
  },
  clothes: x => { // black tee, a watch, a little purple-and-yellow thunderbolt over the heart
    shape(x, '#2a2630', () => { x.moveTo(100, 226); x.quadraticCurveTo(120, 240, 140, 226); x.quadraticCurveTo(120, 248, 100, 226); }, 3);
    x.save(); x.translate(158, 262); x.fillStyle = '#ffc81e'; x.strokeStyle = '#55288a'; x.lineWidth = 3; x.beginPath(); x.moveTo(4, -16); x.lineTo(-8, 2); x.lineTo(0, 2); x.lineTo(-5, 18); x.lineTo(9, -3); x.lineTo(1, -3); x.lineTo(7, -16); x.closePath(); x.stroke(); x.fill(); x.restore();
    x.fillStyle = '#ffc81e'; x.font = '400 10px Bungee,sans-serif'; x.textAlign = 'center'; x.fillText('-ISH', 158, 292); x.textAlign = 'left';
  },
};
PEOPLE.habana = { // he drives; he has been told which way to turn since 1998
  bg: '#a4b4c4', skin: '#5a3624', shirt: '#1a1a1e', build: 1.15, head: { w: 50, h: 60, jaw: .92 },
  eyes: { style: 'squint', lift: 4, brow: .14, browT: 6, browY: 18 }, nose: { style: 'big' }, mouth: { style: 'grin', w: 22, dy: 2 },
  hairBack: x => { // long braided locs over both shoulders
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const bx = 120 + s * (40 + k * 9); for (let j = 0; j < 9; j++) ell(x, bx + s * j * 1.5, 140 + j * 14, 6, 8, j % 2 ? '#2a1c16' : '#1a1210', 2); }
  },
  face: x => { shape(x, '#1a1210', () => { x.moveTo(98, 196); x.quadraticCurveTo(120, 214, 142, 196); x.quadraticCurveTo(120, 204, 98, 196); }, 2); },
  top: x => { // a flat-brimmed black hat, the one in every photo from the window
    shape(x, '#141216', () => { x.moveTo(48, 112); x.quadraticCurveTo(120, 96, 192, 112); x.quadraticCurveTo(200, 126, 180, 124); x.quadraticCurveTo(120, 112, 60, 124); x.quadraticCurveTo(40, 126, 48, 112); });
    shape(x, '#1c1a1e', () => { x.moveTo(72, 110); x.quadraticCurveTo(70, 60, 100, 58); x.quadraticCurveTo(120, 68, 140, 58); x.quadraticCurveTo(170, 60, 168, 110); });
    x.fillStyle = '#c8202a'; x.fillRect(72, 96, 96, 9); x.fillStyle = '#e8b84a'; x.fillRect(150, 96, 6, 9);
  },
  clothes: x => { // black work jacket, the yellow zipper pulls, a red apron string
    line(x, [120, 232, 120, 300], 4); for (const yy of [250, 270]) { x.fillStyle = '#ffd23a'; x.fillRect(110, yy, 5, 12); x.fillRect(126, yy, 5, 12); }
    line(x, [60, 252, 112, 238], 4, '#c8202a');
  },
  pair: { // she navigates; she has been right about the turn since 1998
    skin: '#7a4a2c', shirt: '#d8822a', head: { w: 46, h: 58, jaw: .8 }, blush: '#d8604a44',
    eyes: { style: 'squint', lift: 4, brow: .16, browT: 5, browY: 18 }, nose: {}, mouth: { style: 'grin', w: 20 },
    earrings: (x, l, r, y) => { for (const ex of [l, r]) ell(x, ex, y + 10, 9, 11, null, 3); x.strokeStyle = '#e8b84a'; x.lineWidth = 2; for (const ex of [l, r]) { x.beginPath(); x.ellipse(ex, y + 10, 9, 11, 0, 0, 7); x.stroke(); } },
    top: x => { // a headwrap in rust, gold and teal, knotted high
      shape(x, '#a8542a', () => { x.moveTo(70, 126); x.quadraticCurveTo(62, 66, 120, 62); x.quadraticCurveTo(178, 66, 170, 126); x.quadraticCurveTo(150, 100, 120, 100); x.quadraticCurveTo(90, 100, 70, 126); });
      for (const [a, b, c] of [[86, 92, '#e8b84a'], [108, 78, '#2a8a8a'], [134, 80, '#e8b84a'], [154, 96, '#2a8a8a'], [120, 92, '#f4e2c0'], [98, 104, '#2a8a8a']]) ell(x, a, b, 6, 4, c, 1.5, a * .1);
      for (const [a, b, r] of [[108, 52, 15], [132, 50, 16], [120, 40, 13]]) ell(x, a, b, r, r * .8, '#b8622e', 3);
      for (const [a, b] of [[104, 50], [128, 46], [122, 36]]) ell(x, a, b, 4, 3, '#e8b84a', 1.5);
    },
    clothes: x => { // the caramel puffer jacket, quilted
      for (const yy of [248, 268, 288]) curve(x, 40, yy, 120, yy + 8, 200, yy, 3, '#9a5a1a');
      line(x, [120, 232, 120, 300], 3); shape(x, '#2a2026', () => { x.moveTo(104, 224); x.lineTo(120, 244); x.lineTo(136, 224); }, 2.5);
    },
  },
};
PEOPLE.cheddar = { // twenty-six years on the serving line; has seen you try to skip the vegetables
  bg: '#a0b0bc', skin: '#efc3a4', shirt: '#f4f1e8', build: 1.08, head: { w: 50, h: 58, jaw: .95 }, blush: '#e8705a55',
  eyes: { brow: -.24, browT: 5, browY: 21, browCol: '#8a6a5a', iris: '#3a6a5a', rx: 9, ry: 8, dy: 6 }, nose: {}, mouth: { style: 'smirk', w: 13 },
  hairBack: x => { shape(x, '#c8b4dc', () => { x.moveTo(62, 146); x.bezierCurveTo(34, 96, 52, 18, 120, 16); x.bezierCurveTo(188, 18, 206, 96, 178, 146); x.quadraticCurveTo(150, 120, 120, 120); x.quadraticCurveTo(90, 120, 62, 146); }); }, // the beehive, rinsed lavender
  hair: x => { // swept up off the forehead, and the hairnet over all of it
    shape(x, '#c8b4dc', () => { x.moveTo(68, 134); x.quadraticCurveTo(66, 98, 92, 92); x.quadraticCurveTo(124, 84, 150, 94); x.quadraticCurveTo(174, 102, 172, 134); x.quadraticCurveTo(160, 108, 132, 106); x.quadraticCurveTo(92, 104, 68, 134); }, 3.5);
    curve(x, 74, 84, 92, 46, 132, 34, 3, '#a890c4'); curve(x, 96, 92, 118, 58, 156, 50, 3, '#a890c4'); curve(x, 134, 90, 158, 78, 176, 88, 3, '#a890c4');
    x.save(); x.beginPath(); x.moveTo(64, 140); x.bezierCurveTo(36, 96, 52, 18, 120, 16); x.bezierCurveTo(188, 18, 204, 96, 176, 140); x.quadraticCurveTo(160, 104, 120, 100); x.quadraticCurveTo(80, 104, 64, 140); x.clip();
    x.strokeStyle = '#4a344088'; x.lineWidth = 1.3; for (let k = -14; k < 26; k++) { x.beginPath(); x.moveTo(k * 13, 0); x.lineTo(k * 13 + 150, 150); x.stroke(); x.beginPath(); x.moveTo(k * 13 + 60, 0); x.lineTo(k * 13 - 90, 150); x.stroke(); } x.restore();
    curve(x, 64, 140, 78, 100, 120, 100, 3, '#4a3440'); curve(x, 120, 100, 162, 100, 176, 140, 3, '#4a3440');
  },
  glasses: (x, cx, y, sp) => { // half-moons, low on the nose, on a bead chain: she looks over them, at you
    for (const s of [-1, 1]) { x.beginPath(); x.arc(cx + s * sp, y + 8, 15, .05, Math.PI - .05); x.closePath(); x.fillStyle = '#ffffff44'; x.fill(); x.strokeStyle = '#b8261c'; x.lineWidth = 4; x.stroke(); } line(x, [cx - 7, y + 10, cx + 7, y + 10], 3.5, '#b8261c');
    for (const s of [-1, 1]) for (let k = 0; k < 9; k++) { x.fillStyle = k % 2 ? '#ffb52e' : '#fff4dc'; x.beginPath(); x.arc(cx + s * (sp + 17 + 12 * Math.sin(k / 8 * 2.2)), y + 12 + k * 9, 2.6, 0, 7); x.fill(); }
  },
  earrings: (x, l, r, y) => { for (const ex of [l, r]) { shape(x, '#ffb52e', () => { x.moveTo(ex - 8, y + 14); x.lineTo(ex + 9, y + 14); x.lineTo(ex - 8, y + 1); }, 2.5); ell(x, ex - 3, y + 10, 2, 2, '#c97410', 0); } }, // little wedges
  clothes: x => { // whites, a gingham collar, an apron with her name on a tag
    for (const s of [-1, 1]) { shape(x, '#fbf6ee', () => { x.moveTo(120, 240); x.lineTo(120 + s * 34, 222); x.lineTo(120 + s * 44, 244); x.lineTo(120 + s * 16, 262); }, 3); x.fillStyle = '#d2321e99'; for (const [a, b] of [[14, 240], [26, 232], [22, 246], [34, 238]]) x.fillRect(120 + s * a - 3, b - 3, 6, 6); }
    shape(x, '#e07a14', () => { x.moveTo(82, 300); x.lineTo(86, 262); x.quadraticCurveTo(120, 274, 154, 262); x.lineTo(158, 300); }, 3);
    shape(x, '#fff', () => { x.rect(162, 258, 44, 20); }, 2.5); x.fillStyle = '#2a3a63'; x.font = '700 8px Rubik,sans-serif'; x.fillText('MARLENE', 165, 271);
  },
};
export const HAS_PORTRAIT = id => !!PEOPLE[id];
