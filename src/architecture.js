// Architecture: the 3D relief a real building has and a painted box doesn't. A facade texture can paint windows,
// but it can't make them sit back in the wall, or put a ledge under them that throws a shadow line, or give a tower
// a crown. dressTower() wraps a plain textured box in that relief, lined up with the windows its texture paints:
//   piers      vertical ribs between window columns (brick and stone) or slim mullion fins (glass curtain walls)
//   ledges     a string course every few floors and a heavier one over the ground floor
//   corners    quoins / corner piers standing proud of the wall
//   base       a dark, recessed-looking lobby band with a canopy over the street side
//   crown      cornice slab, parapet, and rooftop clutter (plant rooms, vents, AC units, an aerial)
// Everything is plain boxes merged into one mesh per material, so a tower costs a couple of draw calls and a
// thousand-odd triangles however much relief it has.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, addOutline } from './kit.js';

const MATS = {};
const mat = c => MATS[c] || (MATS[c] = toon(c));
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

class Kit {
  constructor() { this.parts = new Map(); }
  box(color, w, h, d, x, y, z, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); g.translate(x, y, z);
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    (this.parts.get(color) || this.parts.set(color, []).get(color)).push(g);
  }
  // one mesh per colour, outlined thinly
  build(parent, outline = .03) {
    for (const [c, list] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(list), mat(c)); m.castShadow = true; m.receiveShadow = true;
      m.userData.noRelief = true; if (outline) addOutline(m, outline); parent.add(m);
    }
  }
}

// mesh: the tower box (centred, size w × h × d). cols/rows: windows across one texture repeat and how many repeats,
// so the ribs land between painted windows. kind: 'glass' | 'brick' | 'lime' | 'dark' | anything (treated as masonry).
export function dressTower(mesh, { w, h, d, colsW, colsD, floors, kind = 'brick', wall = '#a8745a', trim = '#d8cdb4', base = true, crown = true, rnd = Math.random }) {
  const K = new Kit(), glass = kind === 'glass', y0 = -h / 2, fh = h / floors;
  const rib = glass ? shade(wall, .7) : shade(wall, 1.12), ledge = trim, dark = '#2a2a30';
  const ribD = glass ? .35 : .45, ribW = glass ? .18 : .5;
  // ribs on all four faces, between window columns
  for (const [len, n, depth, ax] of [[w, colsW, d, 'x'], [d, colsD, w, 'z']]) {
    for (let i = 1; i < n; i++) {
      if (!glass && n > 10 && i % 2) continue; // masonry: a pier every other column reads better than a cage
      const u = -len / 2 + len * i / n, hh = h - (base ? fh * 1.4 : 0), yc = y0 + (base ? fh * 1.4 : 0) + hh / 2;
      for (const s of [1, -1]) {
        if (ax === 'x') K.box(rib, ribW, hh, ribD, u, yc, s * (depth / 2 + ribD / 2));
        else K.box(rib, ribD, hh, ribW, s * (depth / 2 + ribD / 2), yc, u);
      }
    }
  }
  // corner piers
  const cp = glass ? .6 : 1.1;
  for (const sx of [1, -1]) for (const sz of [1, -1]) K.box(glass ? shade(wall, .6) : shade(wall, .92), cp, h, cp, sx * (w / 2 - cp / 2 + .25), 0, sz * (d / 2 - cp / 2 + .25));
  // string courses
  const every = glass ? 1 : floors > 20 ? 4 : 3;
  for (let f = every; f < floors; f += every) {
    const y = y0 + f * fh, t = glass ? .12 : .35, out = glass ? .25 : .5;
    K.box(glass ? shade(wall, .75) : ledge, w + out * 2, t, d + out * 2, 0, y, 0);
  }
  if (base) { // ground floor: a dark band set back, a heavy ledge over it, a canopy on the long side
    const bh = fh * 1.4;
    K.box(dark, w + .1, bh, d + .1, 0, y0 + bh / 2, 0);
    K.box(ledge, w + 1.4, .7, d + 1.4, 0, y0 + bh + .35, 0);
    K.box(shade(ledge, .7), w * .4, .25, 2.4, 0, y0 + bh * .75, d / 2 + 1.2);
    for (let i = 0; i < Math.max(2, Math.round(w / 6)); i++) K.box('#ffd890', 2.2, bh * .55, .1, -w / 2 + (i + .5) * w / Math.max(2, Math.round(w / 6)), y0 + bh * .42, d / 2 + .1); // lit lobby glass
  }
  if (crown) {
    const top = h / 2;
    K.box(ledge, w + 1.6, 1.1, d + 1.6, 0, top - .2, 0);                     // cornice
    K.box(shade(wall, .85), w + .3, 1.3, .35, 0, top + .9, d / 2); K.box(shade(wall, .85), w + .3, 1.3, .35, 0, top + .9, -d / 2); // parapet
    K.box(shade(wall, .85), .35, 1.3, d + .3, w / 2, top + .9, 0); K.box(shade(wall, .85), .35, 1.3, d + .3, -w / 2, top + .9, 0);
    // rooftop: a plant room, a few AC units and vents, maybe an aerial
    const pw = w * (.3 + rnd() * .2), pd = d * (.3 + rnd() * .2);
    K.box('#8a8a90', pw, 3.2, pd, (rnd() - .5) * (w - pw) * .6, top + 1.6, (rnd() - .5) * (d - pd) * .6);
    for (let i = 0; i < 3 + Math.floor(rnd() * 4); i++) K.box(pickC(rnd, ['#b8bcc0', '#9a9ea4', '#7a7e84']), 1.6, 1.1, 1.6, (rnd() - .5) * w * .7, top + .55, (rnd() - .5) * d * .7);
    if (rnd() < .5) { // a cell mast: panels hung off one side at staggered heights (no crossbar: it read as a cross on the skyline)
      const mx = w * .3, mz = -d * .25; K.box('#5a5a60', .25, 9, .25, mx, top + 4.5, mz);
      K.box('#d4d6da', .3, 1.3, .55, mx + .28, top + 7.2, mz); K.box('#d4d6da', .55, 1.3, .3, mx, top + 5.6, mz + .28); K.box('#c8323a', .3, .3, .3, mx, top + 9.1, mz);
    }
  }
  K.build(mesh);
  return mesh;
}
const pickC = (rnd, a) => a[Math.floor(rnd() * a.length)];

// For low walk-ups and shops: a cornice, window sills under each painted row, and a parapet.
export function dressLowBlock(mesh, { w, h, d, floors = 3, colsW = 6, colsD = 4, wall = '#9a5a44', trim = '#e8e0cc', faces = ['+z', '-z', '+x', '-x'] }) {
  const K = new Kit(), y0 = -h / 2, fh = h / floors;
  for (let f = 1; f <= floors; f++) {
    const y = y0 + (f - 1) * fh + fh * .26; // under each row of windows
    for (const face of faces) {
      const along = face.endsWith('z') ? w : d, n = face.endsWith('z') ? colsW : colsD, s = face[0] === '+' ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const u = -along / 2 + (i + .5) * along / n, sw = along / n * .55;
        if (face.endsWith('z')) { K.box(trim, sw, .14, .3, u, y, s * (d / 2 + .15)); K.box(trim, sw * 1.05, .2, .22, u, y + fh * .52, s * (d / 2 + .11)); }
        else { K.box(trim, .3, .14, sw, s * (w / 2 + .15), y, u); K.box(trim, .22, .2, sw * 1.05, s * (w / 2 + .11), y + fh * .52, u); }
      }
    }
  }
  K.box(trim, w + .8, .55, d + .8, 0, h / 2 - .1, 0);
  K.box(shade(wall, .85), w, .8, .25, 0, h / 2 + .5, d / 2 - .12); K.box(shade(wall, .85), w, .8, .25, 0, h / 2 + .5, -d / 2 + .12);
  K.build(mesh, .02);
  return mesh;
}

// For any plain box building with painted faces (shops, sheds, gyms, barns): the relief that sits around the paint
// rather than on it, so it never fights a painted window. A plinth at the foot, pilasters at the corners (and at
// any extra u positions given per face, 0..1 across it), a cornice and a low parapet, and a little roof clutter.
//   faces: which sides get pilasters at `pil` positions ('+z' is the front for most callers)
//   cornice/parapet/units: false to skip (pitched roofs want no parapet)
export function dressBlock(mesh, { w, h, d, wall = '#9a8a78', trim = '#e8e0cc', base = null, pil = [], faces = ['+z'], cornice = true, parapet = true, units = true, plinth = true, canopy = null, rnd = Math.random, outline = .025 }) {
  const K = new Kit(), y0 = -h / 2, top = h / 2, pc = shade(wall, .82), bc = base || shade(wall, .62);
  if (plinth) K.box(bc, w + .24, Math.min(.6, h * .08), d + .24, 0, y0 + Math.min(.3, h * .04), 0);
  const pw = Math.min(.6, Math.max(.3, Math.min(w, d) * .05));
  for (const sx of [1, -1]) for (const sz of [1, -1]) K.box(pc, pw, h, pw, sx * (w / 2 - pw / 2 + .12), 0, sz * (d / 2 - pw / 2 + .12));
  for (const face of faces) for (const u of pil) {
    const s = face[0] === '+' ? 1 : -1, along = face.endsWith('z') ? w : d, p = -along / 2 + u * along;
    if (face.endsWith('z')) K.box(pc, pw * .7, h, .2, p, 0, s * (d / 2 + .1)); else K.box(pc, .2, h, pw * .7, s * (w / 2 + .1), 0, p);
  }
  if (canopy) { // an entrance canopy on the +z face: { u0, u1, y (height above the foot), depth, color }
    const { u0, u1, y, depth = 2.5, color = trim } = canopy, cw = (u1 - u0) * w, cx = -w / 2 + (u0 + u1) / 2 * w;
    K.box(color, cw + .4, .45, depth, cx, y0 + y, d / 2 + depth / 2); K.box(shade(color, .7), cw + .5, .12, depth + .1, cx, y0 + y + .28, d / 2 + depth / 2);
    for (const sx of [-1, 1]) K.box('#c8ccd0', .18, y, .18, cx + sx * cw / 2, y0 + y / 2, d / 2 + depth - .2);
    K.box(pc, cw + .9, .6, .3, cx, y0 + y + .9, d / 2 + .15);
  }
  if (cornice) { K.box(trim, w + .7, .4, d + .7, 0, top - .25, 0); K.box(shade(trim, .8), w + .45, .18, d + .45, 0, top - .55, 0); }
  if (parapet) {
    const ph = .55, t = .22, c = shade(wall, .9);
    K.box(c, w + .3, ph, t, 0, top + ph / 2, d / 2 + .04); K.box(c, w + .3, ph, t, 0, top + ph / 2, -d / 2 - .04);
    K.box(c, t, ph, d + .3, w / 2 + .04, top + ph / 2, 0); K.box(c, t, ph, d + .3, -w / 2 - .04, top + ph / 2, 0);
    K.box(trim, w + .5, .1, .4, 0, top + ph + .05, d / 2 + .04); K.box(trim, w + .5, .1, .4, 0, top + ph + .05, -d / 2 - .04);
  }
  if (units && w * d > 50) for (let i = 0; i < Math.min(4, 1 + Math.floor(w * d / 120)); i++) {
    const uw = 1 + rnd() * 1.2; K.box(pickC(rnd, ['#b8bcc0', '#9a9ea4', '#a8a49a']), uw, .8 + rnd() * .5, uw * .8, (rnd() - .5) * (w - 3), top + .4, (rnd() - .5) * (d - 3));
  }
  K.build(mesh, outline);
  return mesh;
}
