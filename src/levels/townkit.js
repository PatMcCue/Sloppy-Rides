// Towns past the fence: every far building drawn one at a time (no two alike) into one merged mesh, on streets that
// wander like real ones (they follow the hills, bend, branch and end in cul-de-sacs) instead of a grid.
//
//   const T = townKit(B);                                   // B: a backdrop() kit
//   const roads = T.streets({ seeds, test });               // grow a street network from seed points
//   T.lots(roads, { style: 'coastal', mix: { house: 6, villa: 2 }, test });  // line the streets with buildings
//   T.lot(x, z, w, d, yaw)                                   // a parking lot with cars in it
//   T.done()                                                 // build the meshes (one body, one night-window glow)
//
// Building types: house (gable / hip / flat roofs, wings, garages, porches, chimneys), villa (two-storey stucco with a
// tile roof and sometimes a little tower), block (shops: parapet, awning, rooftop units), hotel (L or U of tile-roofed
// wings with balconies), apartments, garage (a parking structure), hall (a big brick institution: college, courthouse).
import * as THREE from 'three';

const TAU = Math.PI * 2;
const C = c => new THREE.Color(c);
const pick = (r, a) => a[Math.floor(r() * a.length)];

// ---------- palettes ----------
export const STYLES = {
  // Monterey: whitewash and sand stucco, terracotta tile, some grey shingle, flat roofs on the shops
  coastal: { walls: ['#f2ead8', '#efe2c6', '#e8d2b0', '#f6f2ea', '#d9c4a0', '#e6c8a8', '#c9d3c4', '#dcd6c8', '#e9dcc9', '#cbbfa8'],
    roofs: ['#b4553a', '#a84a34', '#c0664a', '#9a4a38', '#b86a4c'], shingle: ['#5a5048', '#6a5e52', '#4a4a4e', '#6e6a64'], flats: ['#cfc8bc', '#b8b4ac', '#a8a49c'],
    trims: ['#ffffff', '#f0ece4', '#5a6a72', '#3e4e5a'], awn: ['#2e5e7a', '#9a3a2a', '#2e6a4a', '#c8a050', '#3a3a44'], roofT: { hip: 5, gable: 2, flat: 2 }, two: .45, tile: .65 },
  // an American suburb: painted clapboard, asphalt shingle
  suburb: { walls: ['#e8dcc0', '#c8d8e0', '#e8c8a0', '#d0c0d8', '#f0e8d8', '#a8c0a0', '#c4b49a', '#9aaab8', '#e0e0d8', '#b8c8b0', '#f4f0e4', '#d8b890'],
    roofs: ['#4a4a52', '#5a4a3a', '#3a3a44', '#6a5a4a', '#2e4a5a', '#6a3a30', '#545a5e'], shingle: ['#4a4a52', '#5a4a3a'], flats: ['#8a8a8a', '#a0a0a0'],
    trims: ['#ffffff', '#f4f0e8', '#3a3a3a'], awn: ['#9a2a2a', '#2a4a7a', '#2a6a3a'], roofT: { gable: 6, hip: 3, flat: .3 }, two: .4, tile: 0 },
  // a western mountain town (Helena): red brick, cream stone, dark roofs; houses painted like the suburb
  western: { walls: ['#9a4e3a', '#a85a40', '#8a4434', '#b8664a', '#d8c8a8', '#c8b490', '#e0d4bc', '#7a5a4a', '#c08a60', '#e8dcc0', '#b8c0c4'],
    roofs: ['#3a3a40', '#4a3e36', '#5a4a3e', '#2e3438', '#6a3a30', '#4e5052'], shingle: ['#3a3a40'], flats: ['#6a6a6a', '#7a7470', '#8a8680'],
    trims: ['#f0e8d8', '#d8c8a8', '#3a3030'], awn: ['#7a2a24', '#2a3a5a', '#3a5a3a', '#c89a40'], roofT: { gable: 5, hip: 3, flat: 1.5 }, two: .5, tile: .1 },
  // a big city: limestone, brick, glass, dark steel; flat roofs
  city: { walls: ['#c8bca8', '#b8a890', '#8a96a6', '#6a7a8a', '#a88a70', '#9aa4ae', '#d8d0c0', '#7a5a4a', '#5a6a78', '#b0a090'], roofs: ['#4a4a50'], shingle: ['#4a4a50'], flats: ['#7a7a7a', '#8a8680'],
    trims: ['#e0d8c8', '#5a5a62', '#3a3a40'], awn: ['#2a3a5a', '#7a2a24', '#2a4a3a'], roofT: { flat: 1 }, two: .5, tile: 0, tall: 1.3 },
  // farm and prairie: white and red, tin roofs
  prairie: { walls: ['#f0ece0', '#e8e0cc', '#c8d0d4', '#d8c8a8', '#a8322a', '#e8dcc0'], roofs: ['#5a5a60', '#4a4a50', '#7a7a80', '#5a2a24'], shingle: ['#4a4a50'], flats: ['#8a8a8a'],
    trims: ['#ffffff'], awn: ['#9a2a2a'], roofT: { gable: 7, hip: 1 }, two: .35, tile: 0 },
};

// ---------- a geometry buffer that draws in a building's own frame ----------
// Faces wind themselves outward: each triangle is checked against a point inside the part it belongs to.
class Shell {
  constructor() { this.p = []; this.c = []; }
  at(X, Y, Z, yaw, s = 1) { this.X = X; this.Y = Y; this.Z = Z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); this.s = s; return this; }
  w([x, y, z]) { const s = this.s; x *= s; y *= s; z *= s; return [this.X + x * this.cs + z * this.sn, this.Y + y, this.Z - x * this.sn + z * this.cs]; }
  tri(a, b, c, col, ref) {
    if (ref) { // wind outward: normal must point away from ref
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, mx = (a[0] + b[0] + c[0]) / 3 - ref[0], my = (a[1] + b[1] + c[1]) / 3 - ref[1], mz = (a[2] + b[2] + c[2]) / 3 - ref[2];
      if (nx * mx + ny * my + nz * mz < 0) { const t = b; b = c; c = t; }
    }
    for (const q of [a, b, c]) { this.p.push(...this.w(q)); this.c.push(col.r, col.g, col.b); }
  }
  quad(a, b, c, d, col, ref) { this.tri(a, b, c, col, ref); this.tri(a, c, d, col, ref); }
  box(cx, y0, cz, w, h, d, col, top = col, ry = 0) {
    col = col.isColor ? col : C(col); top = top.isColor ? top : C(top);
    const hw = w / 2, hd = d / 2, y1 = y0 + h, cs = Math.cos(ry), sn = Math.sin(ry), P = (x, y, z) => [cx + x * cs + z * sn, y, cz - x * sn + z * cs], ref = [cx, y0 + h / 2, cz];
    const a = P(-hw, y0, hd), b = P(hw, y0, hd), c = P(hw, y0, -hd), dd = P(-hw, y0, -hd), A = P(-hw, y1, hd), B = P(hw, y1, hd), Cc = P(hw, y1, -hd), D = P(-hw, y1, -hd);
    this.quad(a, b, B, A, col, ref); this.quad(b, c, Cc, B, col, ref); this.quad(c, dd, D, Cc, col, ref); this.quad(dd, a, A, D, col, ref); this.quad(A, B, Cc, D, top, ref);
  }
  // a flat panel facing out of a box face: side 0..3 = +z, +x, -z, -x of a w x d box centred at cx, cz
  pane(cx, cz, w, d, side, along, y, pw, ph, col, out = .06) {
    const nx = [0, 1, 0, -1][side], nz = [1, 0, -1, 0][side], half = side % 2 ? w / 2 : d / 2, tx = -nz, tz = nx;
    const ox = cx + nx * (half + out) + tx * along, oz = cz + nz * (half + out) + tz * along, hx = tx * pw / 2, hz = tz * pw / 2;
    const a = [ox - hx, y, oz - hz], b = [ox + hx, y, oz + hz], c = [ox + hx, y + ph, oz + hz], e = [ox - hx, y + ph, oz - hz];
    this.quad(a, b, c, e, col.isColor ? col : C(col), [ox - nx, y + ph / 2, oz - nz]);
  }
  // roofs over a w x d footprint at height y. hip: four slopes (ridge along the long side); gable: two slopes and
  // two wall-coloured ends; pyramid: hip with no ridge; flat: a cornice cap
  roof(kind, cx, y, cz, w, d, rise, over, col, wall, ry = 0) {
    col = col.isColor ? col : C(col); wall = wall?.isColor ? wall : C(wall || col);
    const cs = Math.cos(ry), sn = Math.sin(ry), P = (x, yy, z) => [cx + x * cs + z * sn, yy, cz - x * sn + z * cs];
    const ex = w / 2 + over, ez = d / 2 + over, top = y + rise, ref = [cx, y - .05, cz], under = C(col).multiplyScalar(.55);
    if (kind === 'flat') { this.box(cx, y, cz, w + .5, .7, d + .5, wall.clone().multiplyScalar(.9), col, ry); return; }
    const e0 = P(-ex, y, ez), e1 = P(ex, y, ez), e2 = P(ex, y, -ez), e3 = P(-ex, y, -ez);
    this.quad(e0, e1, e2, e3, under, [cx, y + 1, cz]); // soffit, seen from below
    if (kind === 'gable') {
      const long = w >= d; // ridge along the long side
      if (long) {
        const r0 = P(-ex, top, 0), r1 = P(ex, top, 0); this.quad(e0, e1, r1, r0, col, ref); this.quad(e3, e2, r1, r0, col, ref);
        const g0 = [P(-w / 2, y, d / 2), P(-w / 2, y, -d / 2), P(-w / 2, top, 0)], g1 = [P(w / 2, y, d / 2), P(w / 2, y, -d / 2), P(w / 2, top, 0)];
        this.tri(...g0, wall, [cx, y + rise / 3, cz]); this.tri(...g1, wall, [cx, y + rise / 3, cz]);
      } else {
        const r0 = P(0, top, -ez), r1 = P(0, top, ez); this.quad(e0, e3, r0, r1, col, ref); this.quad(e1, e2, r0, r1, col, ref);
        const g0 = [P(-w / 2, y, d / 2), P(w / 2, y, d / 2), P(0, top, d / 2)], g1 = [P(-w / 2, y, -d / 2), P(w / 2, y, -d / 2), P(0, top, -d / 2)];
        this.tri(...g0, wall, [cx, y + rise / 3, cz]); this.tri(...g1, wall, [cx, y + rise / 3, cz]);
      }
      return;
    }
    const k = kind === 'pyramid' ? 0 : Math.abs(ex - ez);
    if (ex >= ez) { const r0 = P(-k, top, 0), r1 = P(k, top, 0); this.quad(e0, e1, r1, r0, col, ref); this.quad(e3, e2, r1, r0, col, ref); this.tri(e0, e3, r0, col, ref); this.tri(e1, e2, r1, col, ref); }
    else { const r0 = P(0, top, -k), r1 = P(0, top, k); this.quad(e0, e3, r0, r1, col, ref); this.quad(e1, e2, r0, r1, col, ref); this.tri(e0, e1, r1, col, ref); this.tri(e3, e2, r0, col, ref); }
  }
  // windows down one box's faces: floors x per-face panes (fewer on short faces), lit at random for the night
  windows(cx, cz, w, d, y0, floors, fh, r, { per = 3, lit = .45, pw = 1.2, ph = 1.3, sides = [0, 1, 2, 3], ry = 0, sill = .9 } = {}) {
    if (!this.glow) return;
    for (const side of sides) {
      const L = side % 2 ? d : w, band = floors > 8, n = band ? 1 : Math.max(1, Math.min(per, Math.floor(L / 3.2)));
      for (let f = 0; f < floors; f++) for (let k = 0; k < n; k++) {
        if (r() < .12) continue;
        const on = r() < lit, c = on ? (r() < .3 ? '#ffe9b8' : '#ffc870') : (r() < .5 ? '#28303e' : '#38404e');
        this.glow.paneR(cx, cz, w, d, side, -L / 2 + L * (k + .5) / n, y0 + f * fh + sill, band ? L * .86 : pw, ph, c, ry); // tall towers: a ribbon of glass a floor
      }
    }
  }
  paneR(cx, cz, w, d, side, along, y, pw, ph, col, ry) {
    if (!ry) return this.pane(cx, cz, w, d, side, along, y, pw, ph, col);
    // a rotated box: draw in its frame by nesting the transform
    const X = this.X, Z = this.Z, cs = this.cs, sn = this.sn;
    const wx = X + cx * cs + cz * sn, wz = Z - cx * sn + cz * cs, yaw = Math.atan2(sn, cs) + ry;
    this.at(wx, this.Y, wz, yaw, this.s); this.pane(0, 0, w, d, side, along, y, pw, ph, col); this.X = X; this.Z = Z; this.cs = cs; this.sn = sn;
  }
}

// ---------- the buildings ----------
// each type: (r, st) => { w, d, draw(S, y0) } with the front (+z) facing the street. y0 < 0: the foundation reaches
// down to the lowest ground under it on a slope.
const roofOf = (r, st) => { const t = st.roofT, tot = Object.values(t).reduce((a, b) => a + b, 0); let x = r() * tot; for (const k in t) { x -= t[k]; if (x <= 0) return k; } return 'gable'; };
const TYPES = {
  house(r, st) {
    const fl = r() < st.two ? 2 : 1, fh = 2.9, H = fl * fh, w = 8 + r() * 6, d = 7 + r() * 4, wall = C(pick(r, st.walls)), kind = roofOf(r, st);
    const roofC = C(kind === 'flat' ? pick(r, st.flats) : r() < st.tile ? pick(r, st.roofs) : pick(r, r() < .5 ? st.shingle : st.roofs)), trim = C(pick(r, st.trims));
    const wing = r() < .55 ? { w: 4 + r() * 4, d: 4.5 + r() * 5, fl: r() < .7 ? 1 : fl, s: r() < .5 ? -1 : 1, back: r() < .5 } : null;
    const garage = r() < .35 && !(wing && wing.s === 1) ? { w: 4 + r() * 3, d: 6 } : null;
    const W = w + (wing ? wing.w * 2 - 1 : 0) + (garage ? garage.w * 2 : 0), D = Math.max(d, wing ? wing.d + 1 : 0) + 1;
    return { w: W, d: D, draw(S, y0) {
      S.box(0, y0, 0, w, H - y0, d, wall); S.roof(kind, 0, H, 0, w, d, kind === 'flat' ? 0 : 1.6 + r() * 1.6, .5, roofC, wall);
      S.windows(0, 0, w, d, 0, fl, fh, r, { per: 3 });
      S.pane(0, 0, w, d, 0, (r() - .5) * w * .4, 0, 1.1, 2.1, '#4a3a30'); // the front door
      if (wing) { const wx = wing.s * (w / 2 + wing.w / 2 - .5), wz = wing.back ? -(d - wing.d) / 2 - 1 : (d - wing.d) / 2 + 1.2, wh = wing.fl * fh;
        S.box(wx, y0, wz, wing.w, wh - y0, wing.d, wall); S.roof(kind === 'flat' ? 'flat' : wing.d > wing.w ? 'gable' : kind, wx, wh, wz, wing.w, wing.d, 1.4 + r(), .4, roofC, wall); S.windows(wx, wz, wing.w, wing.d, 0, wing.fl, fh, r, { per: 2, sides: [0, wing.s > 0 ? 1 : 3] }); }
      if (garage) { const gx = -(w / 2 + garage.w / 2), gz = (d - garage.d) / 2 + .5;
        S.box(gx, y0, gz, garage.w, 2.6 - y0, garage.d, wall); S.roof(kind === 'flat' ? 'flat' : 'gable', gx, 2.6, gz, garage.w, garage.d, 1.1, .3, roofC, wall); S.pane(gx, gz, garage.w, garage.d, 0, 0, 0, garage.w * .75, 2.1, trim.clone().multiplyScalar(.9)); }
      if (r() < .4) S.box(0, 2.5, d / 2 + 1.1, w * (.4 + r() * .4), .22, 2.2, trim); // porch roof
      if (r() < .3 && kind !== 'flat') S.box(w * (r() < .5 ? .28 : -.28), H, 0, .9, 2.6 + r(), .9, r() < .5 ? '#8a4a3a' : '#7a7a7a'); // chimney
      if (kind === 'flat' && r() < .5) S.box((r() - .5) * w * .4, H + .7, (r() - .5) * d * .3, 1.6, .9, 1.4, '#b0b0b0');
    } };
  },
  villa(r, st) {
    const fh = 3.1, fl = r() < .75 ? 2 : 1, H = fl * fh, w = 11 + r() * 7, d = 9 + r() * 4, wall = C(pick(r, st.walls)), roofC = C(pick(r, st.roofs)), trim = C(pick(r, st.trims));
    const tower = r() < .25, wing = r() < .7 ? { w: 5 + r() * 4, d: 6 + r() * 5, s: r() < .5 ? -1 : 1 } : null;
    return { w: w + (wing ? wing.w * 2 : 0) + 1, d: d + 2, draw(S, y0) {
      S.box(0, y0, 0, w, H - y0, d, wall); S.roof('hip', 0, H, 0, w, d, 1.8 + r() * 1.2, .7, roofC);
      S.windows(0, 0, w, d, 0, fl, fh, r, { per: 4, pw: 1, ph: 1.6, sill: .6 });
      if (fl > 1 && r() < .6) S.box(0, fh - .1, d / 2 + .6, w * .6, .2, 1.2, trim); // a balcony
      if (wing) { const wx = wing.s * (w / 2 + wing.w / 2 - .3), wz = (d - wing.d) / 2 + (r() < .5 ? 1.5 : -1); S.box(wx, y0, wz, wing.w, fh - y0, wing.d, wall); S.roof('hip', wx, fh, wz, wing.w, wing.d, 1.3, .5, roofC); S.windows(wx, wz, wing.w, wing.d, 0, 1, fh, r, { per: 2, sides: [0, wing.s > 0 ? 1 : 3] }); }
      if (tower) { const tx = (r() - .5) * w * .5, tz = -d * .2; S.box(tx, H, tz, 4, 3.2, 4, wall); S.roof('pyramid', tx, H + 3.2, tz, 4, 4, 2.2, .5, roofC); S.windows(tx, tz, 4, 4, H, 1, 3.2, r, { per: 1, pw: .8, ph: 1.2, sill: .8 }); }
    } };
  },
  block(r, st) { // shops and offices: flat roofs, a parapet, an awning, storefront glass, rooftop units
    const fl = 1 + Math.floor(r() * 3 * (st.tall || 1)), fh = 3.8, H = fl * fh, w = 12 + r() * 18, d = 12 + r() * 10, wall = C(pick(r, st.walls)), tile = r() < st.tile * .5;
    const awn = C(pick(r, st.awn)), trim = C(pick(r, st.trims));
    return { w, d: d + 2, draw(S, y0) {
      S.box(0, y0, 0, w, H - y0, d, wall);
      if (tile) S.roof('hip', 0, H, 0, w, d, 2.4, .6, pick(r, st.roofs)); else { S.roof('flat', 0, H, 0, w, d, 0, 0, pick(r, st.flats), wall); for (let k = 0, n = 1 + Math.floor(r() * 3); k < n; k++) S.box((r() - .5) * w * .6, H + .7, (r() - .5) * d * .6, 1.5 + r() * 2.5, .9 + r() * .8, 1.5 + r() * 2, k ? '#9a9ea2' : '#b8bcc0'); }
      // storefront: a band of glass, an awning sloping over it, a sign band
      S.glow?.pane(0, 0, w, d, 0, 0, .3, w * .8, 2.4, r() < .7 ? '#ffd890' : '#38404e');
      const aw = w * .85, y = 3, ax = aw / 2; S.quad([-ax, y, d / 2 + 1.6], [ax, y, d / 2 + 1.6], [ax, y + .9, d / 2], [-ax, y + .9, d / 2], awn, [0, y - 1, d / 2 - 1]);
      S.quad([-ax, y + .9, d / 2], [ax, y + .9, d / 2], [ax, y, d / 2 + 1.6], [-ax, y, d / 2 + 1.6], awn.clone().multiplyScalar(.6), [0, y + 3, d / 2 + 3]);
      if (r() < .6) S.pane(0, 0, w, d, 0, 0, 3.4, w * .5, .8, trim);
      if (fl > 1) S.windows(0, 0, w, d, fh, fl - 1, fh, r, { per: 4, pw: 1.4, ph: 1.6 });
    } };
  },
  hotel(r, st) { // wings of rooms around a courtyard (L or U), tile roofs, balcony bands
    const fl = 3 + Math.floor(r() * 2), fh = 3.2, H = fl * fh, L = 34 + r() * 20, dd = 12 + r() * 2, wl = 18 + r() * 14, u = r() < .5, wall = C(pick(r, st.walls)), roofC = C(r() < st.tile ? pick(r, st.roofs) : pick(r, st.shingle)), trim = C(pick(r, st.trims));
    return { w: L + 2, d: wl + 2, draw(S, y0) {
      const z0 = wl / 2 - dd / 2; // the main wing along the street, side wing(s) running back
      const wings = [[0, z0, L, dd], [-L / 2 + dd / 2, -dd / 2, dd, wl - dd]]; if (u) wings.push([L / 2 - dd / 2, -dd / 2, dd, wl - dd]);
      for (const [x, z, w, d] of wings) {
        S.box(x, y0, z, w, H - y0, d, wall); S.roof('hip', x, H, z, w, d, 2.4, .7, roofC); S.windows(x, z, w, d, 0, fl, fh, r, { per: 6, pw: 1.3, ph: 1.6, lit: .55 });
        if (w > d) for (let f = 1; f < fl; f++) for (const s of [1, -1]) S.box(x, f * fh - .1, z + s * (d / 2 + .5), w * .92, .2, 1, trim);
      }
      if (r() < .5) { S.box(0, H, z0, 5, 3, 5, wall); S.roof('pyramid', 0, H + 3, z0, 5, 5, 2.6, .5, roofC); }
    } };
  },
  apartments(r, st) {
    const fl = 2 + Math.floor(r() * 2), fh = 3, H = fl * fh, w = 24 + r() * 16, d = 11 + r() * 3, wall = C(pick(r, st.walls)), kind = r() < .6 ? 'hip' : 'gable', roofC = C(r() < st.tile ? pick(r, st.roofs) : pick(r, st.shingle)), trim = C(pick(r, st.trims));
    return { w, d: d + 2, draw(S, y0) {
      S.box(0, y0, 0, w, H - y0, d, wall); S.roof(kind, 0, H, 0, w, d, 2.2, .6, roofC, wall); S.windows(0, 0, w, d, 0, fl, fh, r, { per: 6 });
      for (let f = 1; f < fl; f++) S.box(0, f * fh - .1, d / 2 + .5, w * .9, .2, 1, trim);
      S.box(w * (r() - .5) * .5, y0, d / 2 + 1.2, 3, H + .6 - y0, 2.4, wall.clone().multiplyScalar(.92)); // the stair tower
    } };
  },
  garage(r, st) { // a parking structure: open decks, cars on top
    const decks = 3 + Math.floor(r() * 2), dh = 3, w = 40 + r() * 20, d = 30 + r() * 10, slab = C('#c8c4bc'), dark = C('#3a3a40');
    return { w, d, cars: true, draw(S, y0) {
      S.box(0, y0, 0, w - 2, decks * dh - y0, d - 2, dark); for (let k = 0; k <= decks; k++) S.box(0, k * dh - .2, 0, w, k ? .9 : .5, d, slab, '#8a8a8e');
      S.box(w / 2 - 3, decks * dh, -d / 2 + 3, 5, 3.4, 5, slab); // the stair and lift head
      this.carTop = decks * dh + .7;
    } };
  },
  hall(r, st) { // a big institution: brick, three or four storeys, central bay with a hip-roofed tower, wings
    const fl = 3 + Math.floor(r() * 2), fh = 3.8, H = fl * fh, w = 50 + r() * 20, d = 16, wall = C(pick(r, st.halls || ['#a85a40', '#9a4e3a', '#b8664a', '#c8b490'])), roofC = C(pick(r, st.roofs));
    return { w: w + 2, d: d + 10, draw(S, y0) {
      S.box(0, y0, 0, w, H - y0, d, wall); S.roof('hip', 0, H, 0, w, d, 3.5, .6, roofC); S.windows(0, 0, w, d, 0, fl, fh, r, { per: 10, pw: 1.2, ph: 2 });
      S.box(0, y0, d / 2 + 2, 14, H + 2 - y0, 6, wall.clone().multiplyScalar(1.05)); S.roof('hip', 0, H + 2, d / 2 + 2, 14, 6, 2.5, .5, roofC); S.windows(0, d / 2 + 2, 14, 6, 0, fl, fh, r, { per: 3, pw: 1.2, ph: 2, sides: [0] });
      if (r() < .8) { S.box(0, H + 2, d / 2 + 1, 6, 6, 6, wall); S.roof('pyramid', 0, H + 8, d / 2 + 1, 6, 6, 5, .4, roofC); }
      for (const s of [-1, 1]) { S.box(s * (w / 2 - 6), y0, -d / 2 - 6, 12, H - fh - y0, 12, wall); S.roof('hip', s * (w / 2 - 6), H - fh, -d / 2 - 6, 12, 12, 2.4, .5, roofC); }
    } };
  },
  tower(r, st) { // a city building: a base, a shaft with setbacks, a cornice, rooftop gear
    const fl = 6 + Math.floor(r() * 14 * (st.tall || 1)), fh = 3.5, w = 16 + r() * 12, d = 16 + r() * 10, wall = C(pick(r, st.walls)), trim = C(pick(r, st.trims));
    return { w, d, draw(S, y0) {
      let H = 0, ww = w, dd = d; const steps = fl > 12 && r() < .7 ? 2 + Math.floor(r() * 2) : 1;
      for (let s = 0; s < steps; s++) {
        const f = s === steps - 1 ? fl - Math.floor(fl * s / steps) : Math.floor(fl / steps), h = f * fh;
        S.box(0, s ? H : y0, 0, ww, h + (s ? 0 : -y0), dd, wall); S.windows(0, 0, ww, dd, H, f, fh, r, { per: 5, pw: 1.6, ph: 1.8, lit: .55 });
        H += h; S.box(0, H, 0, ww + .6, .6, dd + .6, trim); ww *= .72 + r() * .12; dd *= .72 + r() * .12;
      }
      if (r() < .6) S.box((r() - .5) * ww * .5, H + .6, (r() - .5) * dd * .5, 3 + r() * 3, 2 + r() * 2, 3 + r() * 3, '#9a9ea2');
      if (r() < .4) S.roof('pyramid', 0, H + .6, 0, ww, dd, 3 + r() * 4, 0, pick(r, ['#4a6a6a', '#5a4a40', '#3a3a40']));
      S.box(0, y0, d / 2 + .8, w * .9, 4.4 - y0, 1.6, trim.clone().multiplyScalar(.8)); // the street-level canopy
    } };
  },
};

// ---------- the kit ----------
export function townKit(B) {
  const R = B.rnd, S = new Shell(), G = new Shell(); S.glow = G;
  const hb = new Map(), hs = new Map(), cell = 12, key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  const near = (map, x, z, r, f) => { const n = Math.ceil(r / cell); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = map.get(`${Math.floor(x / cell) + i},${Math.floor(z / cell) + j}`); if (a) for (const p of a) if (f(p)) return true; } return false; };
  const put = (map, x, z, v) => { const k = key(x, z); (map.get(k) || map.set(k, []).get(k)).push(v); };
  const roadAt = (x, z, r) => near(hs, x, z, r, p => Math.hypot(p[0] - x, p[1] - z) < r + p[2]);
  const bldAt = (x, z, r) => near(hb, x, z, r + 30, p => Math.hypot(p[0] - x, p[1] - z) < r + p[2]);
  const T = { buildings: 0, roads: [], cars: [], trees: [], S };
  // mark road ground so nothing is built on it: every few metres along the path, w/2 wide
  T.mark = (path, w) => { for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4)); for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; put(hs, x, z, [x, z, w / 2]); } } };
  T.keepOut = (x, z, r) => put(hb, x, z, [x, z, r]);

  // grow streets from seeds [x, z, heading]: each wanders (bending, following the contours on slopes), branches
  // now and then, and stops where it would run into another street, leave the town, or simply ends (a cul-de-sac)
  T.streets = ({ seeds, test, fill = 0, rect = null, n = 60, step = 14, len = [140, 420], turn = .22, branch = .07, gap = 44, contour = .7, w = 8 }) => {
    const out = [], queue = seeds.map(s => [...s, 0]), pts = new Map(), pk = (x, z) => `${Math.floor(x / gap)},${Math.floor(z / gap)}`;
    const addPt = (x, z, id, i) => { const k = pk(x, z); (pts.get(k) || pts.set(k, []).get(k)).push([x, z, id, i]); };
    const crowded = (x, z, id, i) => { const gx = Math.floor(x / gap), gz = Math.floor(z / gap);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of pts.get(`${gx + a},${gz + b}`) || []) if ((p[2] !== id || i - p[3] > 8) && Math.hypot(p[0] - x, p[1] - z) < gap * .8) return true; return false; };
    for (const r of T.roads) for (const [x, z] of r) addPt(x, z, -1, 0);
    // once the first streets have grown, new neighbourhoods start in the empty spaces between them
    let filled = 0;
    const refill = () => { for (let t = 0; t < 200 && filled < fill; t++) { const x = rect[0] + R() * (rect[2] - rect[0]), z = rect[1] + R() * (rect[3] - rect[1]); if (!test(x, z) || roadAt(x, z, 50) || bldAt(x, z, 10)) continue; filled++; queue.push([x, z, R() * TAU, 1]); return true; } return false; };
    while ((queue.length || (fill && refill())) && out.length < n) {
      let [x, z, h, depth] = queue.shift(); const id = out.length, path = [[x, z]], L = len[0] + R() * (len[1] - len[0]), wob = R() * 100;
      let joined = false;
      for (let i = 1; i * step < L; i++) {
        // follow the contour where it's steep: a street climbs gently or not at all
        const e = 3, gx = (B.at(x + e, z) - B.at(x - e, z)) / (2 * e), gz = (B.at(x, z + e) - B.at(x, z - e)) / (2 * e), sl = Math.hypot(gx, gz);
        if (sl > .02) { let ch = Math.atan2(gx, -gz); if (Math.cos(ch - h) < 0) ch += Math.PI; const k = Math.min(contour, sl * 4) * .35; h += Math.atan2(Math.sin(ch - h), Math.cos(ch - h)) * k; }
        h += (Math.sin(i * .37 + wob) * .6 + (R() - .5)) * turn;
        const nx = x + Math.cos(h) * step, nz = z + Math.sin(h) * step;
        if (!test(nx, nz) || (i > 1 && bldAt(nx, nz, 3))) break;
        if (i > 3 && crowded(nx, nz, id, i)) { if (R() < .5) { path.push([nx, nz]); joined = true; } break; }
        x = nx; z = nz; path.push([x, z]); addPt(x, z, id, i);
        if (depth < 6 && i > 3 && R() < branch) queue.push([x, z, h + (R() < .5 ? 1 : -1) * (1.35 + R() * .4), depth + 1]);
      }
      if (path.length > 2) { out.push(path); T.roads.push(path); T.mark(path, w); }
    }
    return out;
  };

  // line streets with buildings: lots on both sides, each building turned to face its street
  T.lots = (paths, { style = 'suburb', mix = { house: 1 }, test = () => true, setback = [3, 8], gap = [2, 7], w: roadW = 8, p = .9, max = 2000, trees = null, treeK = .5, lights = null, scale = [1, 1], sides = [-1, 1] }) => {
    const st = typeof style === 'string' ? STYLES[style] : style, types = Object.entries(mix), tot = types.reduce((a, [, v]) => a + v, 0);
    const choose = () => { let x = R() * tot; for (const [k, v] of types) { x -= v; if (x <= 0) return k; } return types[0][0]; };
    let made = 0;
    for (const path of paths) {
      const seg = []; let L = 0; for (let i = 0; i < path.length - 1; i++) { const [ax, az] = path[i], [bx, bz] = path[i + 1], l = Math.hypot(bx - ax, bz - az); if (l > .01) { seg.push([ax, az, (bx - ax) / l, (bz - az) / l, l, L]); L += l; } }
      const at = t => { let s = seg[0]; for (const q of seg) if (t >= q[5]) s = q; const u = t - s[5]; return [s[0] + s[2] * u, s[1] + s[3] * u, s[2], s[3]]; };
      for (const side of sides) {
        let t = 6 + R() * 10;
        while (t < L - 6 && made < max) {
          const type = choose(), plan = TYPES[type](R, st), sc = scale[0] + R() * (scale[1] - scale[0]), bw = plan.w * sc, bd = plan.d * sc;
          const [px, pz, tx, tz] = at(t + bw / 2), nx = -tz * side, nz = tx * side, sb = setback[0] + R() * (setback[1] - setback[0]);
          const cx = px + nx * (roadW / 2 + sb + bd / 2), cz = pz + nz * (roadW / 2 + sb + bd / 2), rad = Math.hypot(bw, bd) / 2 * .8;
          const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [cx + tx * a * bw / 2 + nx * b * bd / 2, cz + tz * a * bw / 2 + nz * b * bd / 2]);
          let ok = R() < p && test(cx, cz) && corners.every(([x, z]) => test(x, z)) && !bldAt(cx, cz, rad) && !corners.some(([x, z]) => roadAt(x, z, 1)) && !roadAt(cx, cz, Math.min(bw, bd) / 2);
          if (ok) {
            const yaw = Math.atan2(-nx, -nz), hs0 = corners.map(([x, z]) => B.at(x, z)), Y = B.at(cx, cz), lo = Math.min(...hs0, Y);
            S.at(cx, Y, cz, yaw, sc); G.at(cx, Y, cz, yaw, sc); plan.draw.call(plan, S, (lo - Y) / sc - .6);
            if (plan.cars) for (let k = 0; k < 14; k++) { const lx = (R() - .5) * bw * .8, lz = (R() - .5) * bd * .8; T.cars.push([cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw), yaw + (R() < .5 ? 0 : Math.PI / 2), 1, Y + plan.carTop * sc]); }
            put(hb, cx, cz, [cx, cz, rad]); made++; T.buildings++;
            if (trees && R() < treeK) { const bx = cx - nx * (bd / 2 + 3 + R() * 5) + tx * (R() - .5) * bw, bz = cz - nz * (bd / 2 + 3 + R() * 5) + tz * (R() - .5) * bw; if (test(bx, bz) && !roadAt(bx, bz, 2)) T.trees.push([bx, bz, R() * TAU, .8 + R() * .5]); }
            t += bw + gap[0] + R() * (gap[1] - gap[0]);
          } else t += 5 + R() * 5;
          // street trees in the verge
          if (trees && R() < treeK * .8) { const [qx, qz, ux, uz] = at(Math.min(L - 1, t)), vx = -uz * side, vz = ux * side, ex = qx + vx * (roadW / 2 + 1.5), ez = qz + vz * (roadW / 2 + 1.5); if (test(ex, ez) && !bldAt(ex, ez, 1)) T.trees.push([ex, ez, R() * TAU, .7 + R() * .5]); }
        }
      }
      if (lights) for (let t = 10; t < L; t += 38) { const [x, z, tx, tz] = at(t); lights.push([x - tz * (roadW / 2 + 1), z + tx * (roadW / 2 + 1), 6]); }
    }
    return made;
  };
  // one building of a type at a spot (a landmark, a hotel on the front), turned by yaw
  T.one = (type, x, z, yaw, { style = 'suburb', scale = 1, r = R, y = null } = {}) => {
    const st = typeof style === 'string' ? STYLES[style] : style, plan = TYPES[type](r, st), Y = y ?? B.at(x, z), c = Math.cos(yaw), s = Math.sin(yaw);
    const lo = y != null ? y + .6 * scale : Math.min(Y, ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => B.at(x + (a * plan.w * c + b * plan.d * s) * scale / 2, z + (-a * plan.w * s + b * plan.d * c) * scale / 2)));
    S.at(x, Y, z, yaw, scale); G.at(x, Y, z, yaw, scale); plan.draw.call(plan, S, (lo - Y) / scale - .6); put(hb, x, z, [x, z, Math.hypot(plan.w, plan.d) / 2 * scale * .8]); T.buildings++;
    if (plan.cars) for (let k = 0; k < 16; k++) { const lx = (R() - .5) * plan.w * .8, lz = (R() - .5) * plan.d * .8; T.cars.push([x + (lx * c + lz * s) * scale, z + (-lx * s + lz * c) * scale, yaw + (R() < .5 ? 0 : Math.PI / 2), 1, Y + plan.carTop * scale]); }
    return plan;
  };
  // fill an area with buildings scattered (not on streets): a campus, a resort, a waterfront
  T.scatter = (n, { rect, test = () => true, style = 'suburb', mix = { house: 1 }, yaw = null, scale = [1, 1] }) => {
    const st = typeof style === 'string' ? STYLES[style] : style, types = Object.entries(mix), tot = types.reduce((a, [, v]) => a + v, 0);
    let made = 0;
    for (let i = 0; i < n * 6 && made < n; i++) {
      const x = rect[0] + R() * (rect[2] - rect[0]), z = rect[1] + R() * (rect[3] - rect[1]); let q = R() * tot, type = types[0][0]; for (const [k, v] of types) { q -= v; if (q <= 0) { type = k; break; } }
      const plan = TYPES[type](R, st), sc = scale[0] + R() * (scale[1] - scale[0]), rad = Math.hypot(plan.w, plan.d) / 2 * sc * .85;
      if (!test(x, z) || bldAt(x, z, rad) || roadAt(x, z, rad * .8)) continue;
      const yw = yaw == null ? R() * TAU : typeof yaw === 'function' ? yaw(x, z) : yaw;
      const Y = B.at(x, z); S.at(x, Y, z, yw, sc); G.at(x, Y, z, yw, sc); plan.draw.call(plan, S, -1.5 / sc); put(hb, x, z, [x, z, rad]); made++; T.buildings++;
    }
    return made;
  };
  // a parking lot: asphalt, rows of parked cars (some spaces empty)
  T.lot = (x, z, w, d, yaw = 0, { fill = .7, color = '#5e5c60' } = {}) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b) => [x + a * c + b * s, z - a * s + b * c];
    B.roads([[P(-w / 2, 0), P(w / 2, 0)]], { w: d, color, step: 8, lift: .12, clip: false });
    for (let row = -d / 2 + 4; row < d / 2 - 2; row += 12) for (let a = -w / 2 + 2; a < w / 2 - 1; a += 2.8) if (R() < fill) { const [px, pz] = P(a, row + (R() - .5) * .4); T.cars.push([px, pz, yaw + Math.PI / 2 + (R() < .5 ? 0 : Math.PI), 1]); }
    put(hb, x, z, [x, z, Math.hypot(w, d) / 2 * .8]);
  };
  T.free = (x, z, r) => !bldAt(x, z, r) && !roadAt(x, z, r);
  T.onRoad = (x, z, r = 0) => roadAt(x, z, r);

  // build: one mesh for every building, one for their windows (lit at night), cars and trees instanced
  T.done = ({ tree = 'tree', treeVariants = 4 } = {}) => {
    const mk = (sh, mat) => {
      if (!sh.p.length) return null;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(sh.p, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(sh.c, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(sh.p.length / 3 * 2), 2)); geo.computeVertexNormals(); geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat); B.addQuiet(m); return m;
    };
    T.body = mk(S, B.toonVC()); T.glowMesh = mk(G, B.glowMat());
    const onLand = T.cars.filter(c => c.length < 5), onDeck = T.cars.filter(c => c.length === 5);
    if (onLand.length) B.place('car', onLand, { variants: 6, sink: 0, tint: .5 });
    if (onDeck.length) B.place('car', onDeck.map(([x, z, y, s, h]) => [x, z, y, s, h]), { variants: 3, sink: 0, tint: .5, absY: true });
    if (T.trees.length && tree) { const kinds = Array.isArray(tree) ? tree : [tree]; kinds.forEach((k, i) => B.place(k, T.trees.filter((_, j) => j % kinds.length === i), { variants: treeVariants })); }
    S.p = []; S.c = []; G.p = []; G.c = [];
  };
  return T;
}
