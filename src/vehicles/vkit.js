// Shared pieces for building a truck in code: paint jobs, sign lettering, and the standard set of
// breakable parts (glass, doors, bumpers, lights, mirrors, plates, flaps, wheels, exhaust).
// Each truck file builds its own body and personality on top of these.
// Conventions: +z is forward, +x is the driver's left, y up, metres. Wheels hang at y = -.25.
import * as THREE from 'three';
import { Box, Cyl, tyreGeometry, twins } from '../shape.js';
import { bake } from '../bake.js';
import { toon, chrome, paint, addOutline, panelBox } from '../kit.js';

export { toon, chrome, paint, addOutline, panelBox };
// trim that bends where it's hit (truck.js dent): it keeps its first shape to be hammered back to
export function bendable(m) { const g = m.geometry; g.userData.orig = g.attributes.position.array.slice(); twins(g); return m; }
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

// seeded random so every truck's grime is the same every time
export function seeded(seed) { let s = (seed * 9973) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// Paint job: base colour, optional skirt and stripes, then road grime, chips, rust and scratches.
export function livery(g, w, h, o) {
  const r = seeded(o.seed || 1);
  g.fillStyle = o.base; g.fillRect(0, 0, w, h);
  if (o.skirt) { g.fillStyle = o.skirt; g.fillRect(0, h * (o.skirtAt || .8), w, h); }
  for (const [c, y, t] of o.stripes || []) { g.fillStyle = c; g.fillRect(0, h * y, w, h * t); }
  o.art?.(g, w, h, r);
  const grime = o.grime ?? 1;
  for (let i = 0; i < 700 * grime; i++) { const y = h * (1 - r() ** 2.2); g.fillStyle = `rgba(30,25,15,${(.05 + r() * .12 * (y / h)) * Math.min(1, grime)})`; g.fillRect(r() * w, y, 1 + r() * 4, 1 + r() * 3); }
  for (let i = 0; i < 14 * grime; i++) { g.fillStyle = `rgba(${120 + r() * 40},${60 + r() * 20},20,.5)`; g.beginPath(); g.arc(r() * w, h * (.3 + r() * .7), 1.5 + r() * 4, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
  for (let i = 0; i < 10 * grime; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + r() * 60, y + (r() - .5) * 8); g.stroke(); }
}
// Lettering with a fat outline, like hand-painted sign work
export function letter(g, text, x, y, size, fill, stroke, o = {}) {
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
  g.font = `${o.weight || 900} ${size}px ${o.font || 'Bungee, Impact, "Arial Black", sans-serif'}`; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
  if (o.shadow) { g.fillStyle = o.shadow; g.fillText(text, size * .06, size * .08); }
  if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * (o.sw || .14); g.strokeStyle = stroke; g.strokeText(text, 0, 0); }
  g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
}
// Text along an arc (for round logos)
export function arcText(g, text, cx, cy, rad, size, fill, stroke, start = -Math.PI / 2, font) {
  g.save(); g.font = `900 ${size}px ${font || 'Bungee, Impact, sans-serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = [...text].reduce((a, ch) => a + g.measureText(ch).width, 0); let a = start - total / rad / 2;
  for (const ch of text) { const cw = g.measureText(ch).width; a += cw / rad / 2; g.save(); g.translate(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); g.rotate(a + Math.PI / 2);
    if (stroke) { g.lineWidth = size * .16; g.strokeStyle = stroke; g.lineJoin = 'round'; g.strokeText(ch, 0, 0); } g.fillStyle = fill; g.fillText(ch, 0, 0); g.restore(); a += cw / rad / 2; }
  g.restore();
}
// A menu board: title, items with dotted leaders and prices
export function menuBoard(g, x, y, w, h, o) {
  g.save(); g.fillStyle = o.bg; g.fillRect(x, y, w, h); g.strokeStyle = o.frame; g.lineWidth = o.frameW || 8; g.strokeRect(x, y, w, h);
  letter(g, o.title, x + w / 2, y + o.titleSize * .8, o.titleSize, o.titleColor, o.titleStroke);
  const lh = (h - o.titleSize * 1.6) / o.items.length, face = o.font || 'Rubik, Arial, sans-serif'; let fs = Math.min(lh * .55, o.itemSize || 28);
  g.font = `700 ${fs}px ${face}`; const wide = Math.max(...o.items.map(([a, b]) => g.measureText(a).width + g.measureText(b).width)); fs *= Math.min(1, (w - 44) / wide); // a narrow board: smaller letters, or the prices print over the names
  o.items.forEach(([name, price], i) => {
    const yy = y + o.titleSize * 1.6 + lh * (i + .5);
    g.font = `700 ${fs}px ${face}`; g.textBaseline = 'middle'; g.fillStyle = o.ink;
    g.textAlign = 'left'; g.fillText(name, x + 18, yy); g.textAlign = 'right'; g.fillText(price, x + w - 18, yy);
    const nw = g.measureText(name).width, pw = g.measureText(price).width; g.fillStyle = o.dots || o.ink;
    for (let dx = x + 26 + nw; dx < x + w - 26 - pw; dx += 9) g.fillRect(dx, yy + fs * .3, 2.5, 2.5);
  });
  g.restore();
}
// Dark wheel-arch cut-out painted on a side panel. u = 0..1 along the panel.
export function arch(g, x, h, r, rim = '#111') { g.fillStyle = '#0d0d0d'; g.beginPath(); g.arc(x, h, r, Math.PI, 0); g.fill(); g.strokeStyle = rim; g.lineWidth = 6; g.stroke(); }
// u coordinate of a z position on a box side. side +1 = +x face, -1 = -x face.
export const ux = (z, cz, half, side) => side > 0 ? (half - (z - cz)) / (2 * half) : ((z - cz) + half) / (2 * half);

export function vehicle() {
  const root = new THREE.Group(), panels = [], parts = [], wheels = [], lights = [];
  // part(): a named breakable piece, hung on a pivot so it can swing loose before it rips off
  const part = (name, label, obj, o) => {
    const piv = new THREE.Group(); piv.name = name;
    const pivotAt = o.pivot || obj.position.clone();
    piv.position.copy(pivotAt); obj.position.sub(pivotAt); piv.add(obj); root.add(piv);
    obj.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; });
    const p = { name, label, root: piv, hp: o.hp, max: o.hp, mass: o.mass || 5, anchor: (o.anchor || pivotAt).clone(), base: piv.position.clone(),
      loose: 0, swing: o.swing || null, glass: o.glass, light: o.light, explosive: o.explosive, state: 'ok' };
    parts.push(p); return p;
  };
  const panel = m => { root.add(m); panels.push(m); return m; };
  return { root, panels, parts, wheels, lights, part, panel };
}

const glassMat = () => new THREE.MeshStandardMaterial({ color: '#1b3a4b', roughness: .05, metalness: .6, envMapIntensity: 1.4 });
export function windshield(v, w, h, pos, tilt = -.08, name = 'windshield', label = 'Windshield') {
  const ws = new THREE.Mesh(new Box(w, h, .04), glassMat()); ws.position.copy(pos); ws.rotation.x = tilt;
  return v.part(name, label, ws, { hp: 22, mass: 8, glass: true });
}
export function rearWindow(v, w, h, pos) {
  const m = new THREE.Mesh(new Box(w, h, .04), glassMat()); m.position.copy(pos);
  return v.part('rearGlass', 'Rear window', m, { hp: 16, mass: 5, glass: true });
}
// Cab doors that swing open on the front hinge, then tear off. tex(side) paints each door.
// The door is cut from the cab side it sits in (Pat 2026-12-14: "make things realistic"): its paint is the same
// stretch of livery as the cab around it, so stripes, lettering and art carry straight across the seam and go with
// the door when it opens, like real decals. Then the truck's own door decal, glass and handle go on top.
function cabUnder(v, x, y, z) {
  let best = null, bd = 1e9;
  for (const p of v.panels) {
    const ms = p.material; if (!Array.isArray(ms) || p.rotation.x || p.rotation.y || p.rotation.z) continue;
    p.geometry.computeBoundingBox(); const b = p.geometry.boundingBox, c = p.position;
    const hw = (b.max.x - b.min.x) / 2, hh = (b.max.y - b.min.y) / 2, hd = (b.max.z - b.min.z) / 2;
    if (Math.abs(z - c.z) > hd || Math.abs(y - c.y) > hh || Math.abs(Math.abs(x) - hw - c.x * Math.sign(x)) > .2) continue;
    const d = Math.abs(z - c.z) / hd + Math.abs(y - c.y) / hh; if (d < bd) { bd = d; best = { p, c, hw, hh, hd }; }
  }
  return best;
}
export function doors(v, { x, y, z, len, h, tex }) {
  const cab = cabUnder(v, x, y, z);
  for (const s of [1, -1]) {
    let base = null;
    const img = cab?.p.material[s > 0 ? 0 : 1]?.map?.image;
    if (img?.width) { // the door's rectangle on the cab side's canvas (box UVs: +x face runs along -z, -x face along +z; v from the bottom)
      const { c, hh, hd } = cab, u = zz => s > 0 ? (hd - (zz - c.z)) / (2 * hd) : (zz - c.z + hd) / (2 * hd);
      const ua = u(z + len / 2 * (s > 0 ? 1 : -1)), ub = u(z - len / 2 * (s > 0 ? 1 : -1));
      const vt = 1 - (y + h / 2 - (c.y - hh)) / (2 * hh), vb = 1 - (y - h / 2 - (c.y - hh)) / (2 * hh);
      base = { img, sx: ua * img.width, sy: vt * img.height, sw: (ub - ua) * img.width, sh: (vb - vt) * img.height };
    }
    const door = panelBox(.05, h, len, [1, 6, 6], toon('#fff', { map: tex(s, base), vc: true }));
    door.position.set(s * x, y, z); if (s < 0) door.rotation.y = Math.PI;
    door.add(doorInside(len, h, tex.glassH ?? .42, s));
    v.part(s > 0 ? 'doorL' : 'doorR', s > 0 ? 'Left door' : 'Right door', door, { hp: 45, mass: 22, pivot: V(s * x, y, z + len / 2), swing: { axis: 'y', angle: -s * 1.1 } });
  }
}
// The inside of a cab door, seen when a hit leaves it swinging (Pat 2026-12-14: "especially if we get to see the inside
// of the door with some good detail"). A painted door card (window frame, stitched vinyl, map pocket, speaker grille,
// a sticker or two) plus a real armrest, pull handle, chrome release lever and window crank. Built per door, on the
// door's inner face (local -x on both sides, since the right-hand door is turned round).
const CARD_COLS = [['#9a8068', '#76604c'], ['#7a808c', '#5a606a'], ['#a8443c', '#80322c'], ['#5a8a72', '#426a56'], ['#c4ac84', '#9a8462']]; // tan, grey, oxblood, green, cream vinyl
const STICKERS = ['NO SMOKING\n(EXCEPT THE GRILL)', 'HONK IF\nHUNGRY', 'CASH ONLY', 'THIS DOOR\nSTICKS', 'SPEED LIMIT\nIS A SUGGESTION'];
function doorInside(len, h, glassH, s) {
  const [vinyl, dark] = CARD_COLS[Math.floor(Math.random() * CARD_COLS.length)], rear = s > 0 ? 0 : 1; // canvas side the latch is on
  const map = paint(256, 272, (g, w, H) => {
    const gy = H * glassH;
    g.fillStyle = '#0d1b24'; g.fillRect(0, 0, w, gy); // the window, from inside
    g.fillStyle = 'rgba(160,200,230,.18)'; g.beginPath(); g.moveTo(w * .15, 0); g.lineTo(w * .35, 0); g.lineTo(w * .1, gy); g.lineTo(0, gy); g.fill(); // a streak of reflection
    g.fillStyle = '#1a1a1a'; g.fillRect(0, gy - 6, w, 12); g.fillStyle = '#888'; g.fillRect(0, gy - 2, w, 3); // the window seal and its chrome strip
    g.fillStyle = vinyl; g.fillRect(0, gy + 6, w, H - gy - 6);
    for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.06)'; g.fillRect(Math.random() * w, gy + 6 + Math.random() * (H - gy), 2, 2); } // vinyl grain
    const px = w * .07, py = gy + 18, pw = w * .86, ph = (H - gy) * .5; // the stitched centre panel
    g.fillStyle = dark; g.fillRect(px, py, pw, ph);
    for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(px, py + (k + .5) * ph / 6, pw, 2); } // pleats
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(230,220,200,.45)'; g.lineWidth = 1.5; g.strokeRect(px + 4, py + 4, pw - 8, ph - 8); g.setLineDash([]);
    const sx = rear ? w * .27 : w * .73, sy = H * .84; // speaker grille, front-low
    g.fillStyle = '#151515'; g.beginPath(); g.arc(sx, sy, 24, 0, 7); g.fill(); g.fillStyle = '#3a3a3a';
    for (let a = 0; a < 6; a += .7) for (let r = 5; r < 22; r += 6) { g.beginPath(); g.arc(sx + Math.cos(a + r) * r, sy + Math.sin(a + r) * r, 1.6, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(rear ? w * .45 : w * .05, H * .78, w * .5, H * .17); g.fillStyle = dark; g.fillRect(rear ? w * .45 : w * .05, H * .78, w * .5, 5); // map pocket, a parking ticket in it
    g.fillStyle = '#f2e7a0'; g.save(); g.translate(rear ? w * .62 : w * .22, H * .79); g.rotate(-.15); g.fillRect(0, -10, 34, 14); g.restore();
    const st = STICKERS[Math.floor(Math.random() * STICKERS.length)].split('\n'); // a sticker on the lower card
    g.save(); g.translate(rear ? w * .7 : w * .3, gy + 30 + ph); g.rotate(rear ? .06 : -.06); g.fillStyle = '#f4efe2'; g.fillRect(-44, -8, 88, 12 + st.length * 12);
    g.fillStyle = '#c41a1a'; g.font = '700 10px Rubik, Arial'; g.textAlign = 'center'; st.forEach((l, i) => g.fillText(l, 0, 6 + i * 12)); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, H - 4);
  });
  const grp = new THREE.Group();
  const card = new THREE.Mesh(new THREE.PlaneGeometry(len * .98, h * .98), toon('#fff', { map }));
  card.rotation.y = -Math.PI / 2; card.position.x = -.027; grp.add(card);
  const Y = f => h / 2 - f * h, Z = f => (f - .5) * len * (rear ? -1 : 1); // canvas fractions to door-local y/z (rear edge = canvas 0 for the left door)
  const trim = toon(dark), metal = chrome(), armY = Y(glassH + (1 - glassH) * .5);
  const arm = new THREE.Mesh(new Box(.07, .06, len * .55), trim); arm.position.set(-.06, armY, Z(.55)); grp.add(arm); // armrest
  const pull = new THREE.Mesh(new Box(.03, .035, len * .2), toon('#1a1a1a')); pull.position.set(-.1, armY + .05, Z(.58)); grp.add(pull); // pull strap/grip
  const lever = new THREE.Mesh(new Box(.02, .025, .09), metal); lever.position.set(-.04, Y(glassH + .08), Z(.1)); grp.add(lever); // chrome release lever at the latch end
  const crank = new THREE.Group(); crank.position.set(-.04, armY - .09, Z(.62));
  crank.add(new THREE.Mesh(new Cyl(.02, .02, .03, 10).rotateZ(Math.PI / 2), metal));
  const crArm = new THREE.Mesh(new Box(.015, .1, .02), metal); crArm.position.set(-.02, -.04, 0); crank.add(crArm);
  const knob = new THREE.Mesh(new Cyl(.016, .016, .04, 8).rotateZ(Math.PI / 2), toon('#222')); knob.position.set(-.04, -.085, 0); crank.add(knob);
  crank.rotation.x = Math.random() * 6; grp.add(crank); // window crank, left wherever it was last wound
  const lock = new THREE.Mesh(new Cyl(.01, .008, .05, 8), metal); lock.position.set(-.035, Y(glassH) + .03, Z(.12)); grp.add(lock); // door-lock button on the sill
  grp.traverse(o => { if (o.isMesh) { o.castShadow = false; o.userData.noOutline = true; } });
  return grp;
}
export function doorTex(liveryFn, o = {}) {
  const f = (s, base) => paint(256, 272, (g, w, h) => {
    if (base) { liveryFn(g, w, h, 29 + s); g.drawImage(base.img, base.sx, base.sy, base.sw, base.sh, 0, 0, w, h); } // the cab's own paint under the door
    else liveryFn(g, w, h, 29 + s); g.fillStyle = '#0d1b24'; g.fillRect(w * .08, h * .06, w * .84, h * (o.glassH || .42));
    if (o.decal) o.decal(g, w, h, s);
    g.strokeStyle = o.seam || 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#ccc'; g.fillRect(s > 0 ? w * .7 : w * .1, h * .55, w * .2, h * .04);
  });
  f.glassH = o.glassH || .42; return f;
}
export function bumpers(v, zF, zR, y, w, mat = chrome(), depth = .24) {
  for (const [nm, lb, z] of [['bumperF', 'Front bumper', zF], ['bumperR', 'Rear bumper', zR]]) {
    const b = new THREE.Mesh(new Box(w, .22, depth, 9, 1, 1), mat); b.position.set(0, y, z); bendable(b); addOutline(b);
    v.part(nm, lb, b, { hp: 45, mass: 25, pivot: V(w / 2 - .1, y, z), swing: { axis: 'z', angle: .45 } });
  }
}
// A sealed-beam lamp: a domed lens sitting in a chrome bucket with a fat bezel round it (square: a rounded slab lens)
export function lamp(r, square, lensMat) {
  const ring = new THREE.Group();
  let lens;
  if (square) {
    lens = new THREE.Mesh(new Box(r * 2.2, r * 1.4, .07), lensMat);
    ring.add(new THREE.Mesh(new Box(r * 2.55, r * 1.75, .1), chrome())); ring.position.z = -.03;
  } else {
    lens = new THREE.Mesh(new THREE.SphereGeometry(r * 1.25, 28, 10, 0, Math.PI * 2, 0, .9).translate(0, -r * 1.25 * Math.cos(.9), 0).rotateX(Math.PI / 2), lensMat);
    const bucket = new THREE.Mesh(new Cyl(r * 1.08, r * .9, .14, 24, 1, true).rotateX(Math.PI / 2), chrome()); bucket.position.z = -.07;
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(r * 1.04, .032, 10, 28), chrome());
    ring.add(bucket, bezel);
  }
  return { lens, ring };
}
// What the glass looks like lit (Pat's note, 2026-12-20: headlights should look like real ones). A round sealed beam
// is a fluted lens over a chrome reflector: a white-hot core, rings of prisms, faint spokes. A square lamp is a grid
// of little prism blocks with the hot spot in the middle. One texture each, shared by every truck.
let lensTex = null, slabTex = null;
function lensTexture(square) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), W = 128, H = 128;
  const img = x.createImageData(W, H), D = img.data;
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    let r, ring, cell;
    if (square) { const u = px / W - .5, v = py / H - .5; r = Math.hypot(u * 1.2, v * 1.9) * 2; cell = (Math.abs(Math.sin(u * Math.PI * 14)) < .12 || Math.abs(Math.sin(v * Math.PI * 8)) < .12) ? .78 : 1; ring = 1; }
    else { r = Math.min(1, (py / H) / .29); ring = Math.abs(Math.sin(r * Math.PI * 6)) < .14 ? .72 : 1; cell = Math.abs(Math.sin(px / W * Math.PI * 40)) < .1 ? .85 : 1; } // rows: centre → rim; columns: around
    const hot = Math.exp(-r * r * 9), body = .55 + .45 * (1 - r), k = Math.min(1, (hot * 1.4 + body * .6) * ring * cell), o = (py * W + px) * 4;
    D[o] = 255 * k; D[o + 1] = (238 + 17 * hot) * k; D[o + 2] = (196 + 59 * hot) * k; D[o + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// Headlights: real spotlights that go dark when smashed (spots: false for rivals, to keep it fast)
export function headlights(v, x, y, z, { spots = true, r = .15, square = false } = {}) {
  for (const s of [1, -1]) {
    const h = new THREE.Group(); h.position.set(s * x, y, z);
    const tex = square ? (slabTex ??= lensTexture(true)) : (lensTex ??= lensTexture(false));
    const lensMat = new THREE.MeshStandardMaterial({ color: '#fff7d6', map: tex, emissive: '#fff0c0', emissiveMap: tex, emissiveIntensity: 3.2, roughness: .08, metalness: .2 });
    const { lens, ring } = lamp(r, square, lensMat); h.add(lens, ring);
    let L = null; if (spots) { L = new THREE.SpotLight('#fff0cc', 18, 30, .45, .5, 1.2); L.position.set(0, 0, .1); L.target.position.set(0, -1.2, 10); h.add(L, L.target); v.lights.push(L); }
    v.part(s > 0 ? 'headL' : 'headR', s > 0 ? 'Left headlight' : 'Right headlight', h, { hp: 12, mass: 3, glass: true, light: L });
  }
}
export function taillights(v, x, y, z, w = .26, h = .36, round = false) {
  for (const s of [1, -1]) {
    const m = new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff1a1a', emissiveIntensity: 2 });
    const t = new THREE.Mesh(round ? new Cyl(w / 2, w / 2, .05, 16).rotateX(Math.PI / 2) : new Box(w, h, .05), m);
    t.position.set(s * x, y, z);
    v.part(s > 0 ? 'tailL' : 'tailR', s > 0 ? 'Left taillight' : 'Right taillight', t, { hp: 10, mass: 2, glass: true });
  }
}
export function mirrors(v, x, y, z) {
  for (const s of [1, -1]) {
    const m = new THREE.Group(); m.position.set(s * x, y, z);
    const arm = new THREE.Mesh(new Cyl(.025, .025, .32).rotateZ(Math.PI / 2), chrome()); arm.position.x = s * .16;
    const glass = new THREE.Mesh(new Box(.06, .32, .2), toon('#111')); glass.position.x = s * .34; m.add(arm, glass);
    v.part(s > 0 ? 'mirrorL' : 'mirrorR', s > 0 ? 'Left mirror' : 'Right mirror', m, { hp: 10, mass: 4 });
  }
}
export function plate(v, text, z, y, { ink = '#1b3a8a', bg = '#f6f1e2', state = '' } = {}) {
  const t = paint(256, 128, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.font = '900 58px "Arial Black", Impact, sans-serif'; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 8);
    if (state) { g.font = '700 18px Rubik, Arial, sans-serif'; g.fillText(state, w / 2, 22); }
  });
  const gray = toon('#ccc'), p = new THREE.Mesh(new Box(.5, .25, .02), [gray, gray, gray, gray, toon('#fff', { map: t }), gray]);
  p.rotation.y = Math.PI; p.position.set(0, y, z);
  v.part('plate', 'License plate', p, { hp: 8, mass: 1, pivot: V(0, y + .1, z), swing: { axis: 'x', angle: .6 } });
}
export function flaps(v, x, y, z, art) {
  for (const s of [1, -1]) {
    const t = paint(64, 96, (g, w, h) => { g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); art?.(g, w, h); });
    const f = new THREE.Mesh(new Box(.04, .42, .38), toon('#fff', { map: t })); f.position.set(s * x, y, z);
    v.part(s > 0 ? 'flapL' : 'flapR', s > 0 ? 'Left mud flap' : 'Right mud flap', f, { hp: 8, mass: 2 });
  }
}
export function exhaust(v, x, y, z, len = 1.7, label = 'Exhaust stack') {
  const ex = new THREE.Group(); ex.position.set(x, y, z);
  ex.add(new THREE.Mesh(new Cyl(.08, .08, len, 14), chrome()));
  const cap = new THREE.Mesh(new Cyl(.11, .09, .14, 14), toon('#222')); cap.position.y = len / 2 + .03; ex.add(cap);
  const p = v.part('exhaust', label, ex, { hp: 30, mass: 10, pivot: V(x, y - len / 2, z), swing: { axis: 'z', angle: -.6 * Math.sign(x || 1) } });
  p.smokeAt = V(0, len, 0); return p;
}
// Wheels: tyre with tread blocks, rim, hubcap (pops off first). style: 'steel' | 'mag' | 'white' | 'spoke'
// Rubber fender flares: a fat, rounded lip arching over each wheel, standing proud of the body side. Breaks the slab
// side of the truck and makes the wheels look tucked into the body instead of stuck on. Rip off like any trim.
const flareMat = toon('#26262a');
export function fenders(v, list, r = .47, wdt = .38, { color } = {}) {
  const mat = color ? toon(color) : flareMat;
  list.forEach(([x, z], i) => {
    const s = Math.sign(x), R = r + .13, geo = new THREE.TorusGeometry(R, .065, 10, 28, Math.PI * .8).rotateZ(Math.PI * .1).rotateY(Math.PI / 2).scale(3.2, 1, 1);
    const f = new THREE.Mesh(geo, mat); f.position.set(x + s * .05, -.25, z); f.castShadow = true; addOutline(f, .015);
    const nm = (z > 0 ? 'F' : 'R') + (s > 0 ? 'L' : 'R');
    v.part('flare' + nm, `${z > 0 ? 'Front' : 'Rear'} ${s > 0 ? 'left' : 'right'} fender flare`, f, { hp: 18, mass: 4, pivot: V(x + s * .05, -.25 + R, z - R * .9), swing: { axis: 'x', angle: .5 } });
  });
}
export function wheelSet(v, list, r = .47, wdt = .38, { rim = '#8d939a', style = 'steel', tire = '#1c1c1c', flares = true } = {}) {
  const tireMat = toon(tire), rimMat = toon(rim);
  if (flares) fenders(v, list, r, wdt);
  for (const [x, z] of list) {
    const g = new THREE.Group(); v.root.add(g); const sx = Math.sign(x);
    const t = new THREE.Mesh(tyreGeometry(r, wdt), tireMat); t.castShadow = true; addOutline(t, .015); g.add(t);
    const n = Math.round(r * 30);
    for (let k = 0; k < n; k++) { const tb = new THREE.Mesh(new Box(wdt * .78, .05, .12 * r / .47), tireMat); const a = k / n * Math.PI * 2; tb.position.set(0, Math.cos(a) * r, Math.sin(a) * r); tb.rotation.x = a; g.add(tb); }
    if (style === 'white') { const wall = new THREE.Mesh(new THREE.TorusGeometry(r * .7, r * .1, 6, 24).rotateY(Math.PI / 2), toon('#f4efe4')); wall.position.x = sx * (wdt / 2 + .005); g.add(wall); }
    g.add(new THREE.Mesh(new Cyl(r * .58, r * .58, wdt + .02, 20).rotateZ(Math.PI / 2), rimMat));
    const hc = new THREE.Group(); hc.position.x = sx * (wdt / 2 + .02);
    if (style === 'mag' || style === 'spoke') {
      const disc = new THREE.Mesh(new Cyl(r * .5, r * .46, .04, 20).rotateZ(Math.PI / 2), chrome()); hc.add(disc);
      const sp = style === 'spoke' ? 10 : 5;
      for (let k = 0; k < sp; k++) { const s = new THREE.Mesh(new Box(.03, r * .9, style === 'spoke' ? .03 : .08), toon(style === 'spoke' ? '#c8ccd0' : '#2a2a2a')); s.rotation.x = k / sp * Math.PI; s.position.x = sx * .025; hc.add(s); }
    } else {
      hc.add(new THREE.Mesh(new Cyl(r * .47, r * .43, .04, 20).rotateZ(Math.PI / 2), chrome()));
      for (let k = 0; k < 5; k++) { const nut = new THREE.Mesh(new Cyl(.025, .025, .04, 6).rotateZ(Math.PI / 2), toon('#555')); const a = k / 5 * Math.PI * 2; nut.position.set(sx * .02, Math.cos(a) * r * .26, Math.sin(a) * r * .26); hc.add(nut); }
    }
    const hub = new THREE.Group(); hub.add(hc); g.add(hub);
    bake(hc); bake(g, { keep: [hub] }); // treads, nuts and spokes become one mesh each
    v.wheels.push({ group: g, pos: V(x, -.25, z), hubcap: hub, r });
  }
}
// Roof-mounted thing on posts (the signature "hat" every truck wears)
export function posts(group, pts, h, mat = chrome()) { for (const [x, z] of pts) { const p = new THREE.Mesh(new Cyl(.05, .05, h), mat); p.position.set(x, -h / 2, z); group.add(p); } }
// An outlined mesh, quick
export function om(geo, mat, x = 0, y = 0, z = 0, ow = .02) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; if (ow) addOutline(m, ow); return m; }
