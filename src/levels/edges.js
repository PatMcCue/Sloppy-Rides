// Where each lot ends (Pat 2026-12-27: fences are "a little weird"): what a place like this would really have round it. Only to look at: nothing here is
// solid, and it all stands outside the line that turns trucks back (g.bounds), so there's nothing to climb or get stuck on.
// Everything along one side is one or two draws, so the sides behind the camera cost nothing.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon } from '../kit.js';

const mulberry = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const col = c => new THREE.Color(c);
const tinted = (geo, c, R, vary = .14) => { // one colour a piece, darker toward the ground, each face a shade of its own
  if (geo.index) geo = geo.toNonIndexed(); geo.deleteAttribute('uv'); geo.computeVertexNormals(); geo.computeBoundingBox();
  const p = geo.attributes.position, { min, max } = geo.boundingBox, a = new Float32Array(p.count * 3), k = col(c), t = 1 - vary / 2 + R() * vary;
  for (let i = 0; i < p.count; i++) { const q = t * (.62 + .38 * (p.getY(i) - min.y) / Math.max(.01, max.y - min.y)); a[i * 3] = k.r * q; a[i * 3 + 1] = k.g * q; a[i * 3 + 2] = k.b * q; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); return geo;
};

export function edgeKit(g, seed = 5) {
  const R = mulberry(seed), rnd = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)], B = g.bounds, bySide = [[], [], [], []], root = g.S.getObjectByName('backdrop'), // with the far scenery, so it's never welded into the lot (that would draw all four sides at once)
    yAt = (x, z) => (g.heightAt ? g.heightAt(x, z) : 0);
  const add = (geo, vc = true) => { const m = new THREE.Mesh(geo, toon('#fff', { vc })); m.material.side = THREE.DoubleSide; m.userData.backdrop = true; root.add(m); return m; };
  // a point `o` metres outside the lot's edge on side 0 north, 1 south, 2 west, 3 east, `d` metres along it
  const at = (side, d, o) => side === 0 ? [d, -B.z - o] : side === 1 ? [d, B.z + o] : side === 2 ? [-B.x - o, d] : [B.x + o, d];
  const half = side => (side < 2 ? B.x : B.z), yaw = side => (side < 2 ? 0 : Math.PI / 2);
  const kit = { R, rnd, pick, at, half, yaw, yAt, gaps: [], cur: 0, // cur: the side being dressed
    open: (side, d, pad = 0) => kit.gaps.some(q => q.side === side && Math.abs(d - q.at) < q.w / 2 + pad),
    put(geo, c, x, y, z, vary) { geo.translate(x, y, z); bySide[kit.cur].push(tinted(geo, c, R, vary)); },
    // a long low bank: earth, snow or rock. rows: [metres out, share of the height, colour]
    bank(sides, { h = 1.6, vary = .3, step = 3, from = 3.4, rows, jag = .5, flat = false }) {
      for (const side of sides) {
        const L = half(side) + from + 5, n = Math.ceil(2 * L / step), pos = [], cols = [], idx = [];
        let sway = 0; for (let i = 0; i <= n; i++) { const d = -L + 2 * L * i / n, near = kit.gaps.filter(q => q.side === side).reduce((m, q) => Math.min(m, Math.abs(d - q.at) - q.w / 2), 99), low = Math.min(1, Math.max(0, near / 5)); sway = sway * .6 + (R() - .5) * jag; const H = h * (1 - vary / 2 + R() * vary) * low;
          rows.forEach(([o, y, c], r) => { const [x, z] = at(side, d + (R() - .5) * step * .3, from + o + (r && r < rows.length - 1 ? sway + (R() - .5) * jag * .5 : 0)); pos.push(x, yAt(x, z) - .08 + y * H, z); const k = col(c).multiplyScalar(.9 + .2 * R()); cols.push(k.r, k.g, k.b); });
          if (i && near > 0) for (let r = 0; r < rows.length - 1; r++) { const a = (i - 1) * rows.length + r, b = a + rows.length; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
        let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx); geo.computeVertexNormals(); { const nn = geo.attributes.normal; let up = 0; for (let i = 0; i < nn.count; i++) up += nn.getY(i); if (up < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; geo.setIndex(idx); } } if (flat) geo = geo.toNonIndexed(); geo.computeVertexNormals(); add(geo);
      }
    },
    blob(x, z, r, c, { squash = .75, detail = 1, up = 0, rough = .35 } = {}) { const q = new THREE.IcosahedronGeometry(r, detail), p = q.attributes.position, S = R() * 9; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), f = 1 + rough * (Math.sin(X * 2.1 / r + S) * Math.sin(Y * 2.7 / r + S * 2) * Math.sin(Z * 2.3 / r + S * 3)); p.setXYZ(i, X * f, Y * f * squash, Z * f); } q.rotateY(R() * 6); kit.put(q, c, x, yAt(x, z) + up + r * squash * .55, z); },
    along(sides, every, fn, jitter = .4, pad = 1) { for (const s of sides) { kit.cur = s; for (let d = -half(s) - 4; d <= half(s) + 4; d += every) { const e = d + (R() - .5) * jitter * every; if (!kit.open(s, e, pad)) fn(s, e); } } },
    box(w, h, l, c, side, d, o, y, { tilt = 0, turn = 0 } = {}) { const q = new THREE.BoxGeometry(l, h, w); if (tilt) q.rotateZ(tilt); q.rotateY(yaw(side) + turn); const [x, z] = at(side, d, o); kit.put(q, c, x, yAt(x, z) + y, z, .1); },
    trunk(x, y, z, h) { kit.put(new THREE.CylinderGeometry(.1, .16, h, 6, 1, true).translate(0, h / 2, 0), '#6a4a34', x, y, z); },
    // the stretches of a side between its gaps
    runs(side) { const L = half(side) + 4.5, q = kit.gaps.filter(p => p.side === side).sort((a, b) => a.at - b.at), out = []; let a = -L; for (const p of q) { out.push([a, p.at - p.w / 2]); a = p.at + p.w / 2; } out.push([a, L]); return out.map(([m, n]) => [m, kit.reach && !kit.reach(side, n) ? g.edgeInfo.shore : n]).filter(([m, n]) => n - m > 1); },
    wall(sides, { h, w, c, cap, piers = 0 }) { for (const s of sides) { kit.cur = s; for (const [a, b] of kit.runs(s)) { const n = Math.max(1, Math.round((b - a) / 6)); for (let i = 0; i < n; i++) { const l = (b - a) / n, d = a + (i + .5) * l; kit.box(w, h, l, c, s, d, 4, h / 2); kit.box(w + .16, .12, l, cap, s, d, 4, h + .06); }
      if (piers) for (let i = 0, m = Math.max(1, Math.round((b - a) / piers)); i <= m; i++) { const d = a + (b - a) * i / m; kit.box(w + .3, h + .5, .8, c, s, d, 4, (h + .5) / 2); kit.box(w + .5, .16, 1, cap, s, d, 4, h + .58); } } } },
    hedge(sides, { h, w, colors, bloom = null }) { for (const s of sides) { kit.cur = s; for (const [a, b] of kit.runs(s)) for (let d = a + .8; d < b - .5; d += 1.7) { const [x, z] = at(s, d, 5.1 + R() * .15), q = new THREE.BoxGeometry(1.95, h * rnd(.94, 1.06), w, 3, 1, 1), p = q.attributes.position, u = R() * 9;
      for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), m = .1 * Math.sin(X * 5 + Y * 7 + Z * 9 + u); p.setXYZ(i, X + m, Y + m, Z + m * 1.2); } if (yaw(s)) q.rotateY(yaw(s)); kit.put(q, pick(colors), x, h / 2, z, .2);
      if (bloom && R() < .35) for (let i = 0; i < 4; i++) { const [X, Z] = at(s, d + rnd(-.9, .9), 5.1 - w / 2 - .05); kit.put(new THREE.IcosahedronGeometry(rnd(.12, .22), 0), pick(bloom), X, rnd(1.1, h), Z); } } } },
    done() { for (const parts of bySide) if (parts.length) add(mergeGeometries(parts)); },
  };
  return kit;
}

const LOOKS = {
  // plows have piled the winter up round the shore lot
  lake(k) { k.gaps = [{ side: 0, at: k.g.edgeInfo.plowed, w: 8 }];
    k.bank([0, 1, 2, 3], { h: 2.7, vary: .55, jag: 1.3, rows: [[0, 0, '#dfe9f4'], [.9, .5, '#e8f0f8'], [1.8, .92, '#f6fafd'], [3, 1, '#ffffff'], [4.6, .6, '#eef4fa'], [7.5, 0, '#e4edf6']] });
    k.along([0, 1, 2, 3], 8, (s, d) => { const [x, z] = k.at(s, d, k.rnd(4.6, 6)); k.blob(x, z, k.rnd(.7, 1.5), '#f2f7fc', { squash: .7, up: k.rnd(1, 1.8), rough: .7, detail: 0 }); });
    k.along([0, 1, 2, 3], 14, (s, d) => { k.box(.09, 4.2, .09, '#f0701c', s, d, 4.2, 2, { tilt: k.rnd(-.08, .08) }); k.box(.11, .3, .11, '#f6f2e6', s, d, 4.2, 3.6); }); }, // stakes, so the plow finds the edge
  // a mall's landscaping: a mown bank behind a kerb, shrubs in a row, saplings in fall colours
  mall(k) { k.gaps = [2, 3].map(side => ({ side, at: 80, w: 12.6 }));
    k.bank([1, 2, 3], { h: 1.5, vary: .16, jag: .4, rows: [[-.2, .1, '#b9b4a8'], [0, .12, '#b9b4a8'], [.15, .1, '#6f7a3e'], [2, .75, '#7d8a44'], [3.4, 1, '#869048'], [5, .8, '#8c9050'], [8, 0, '#94904e']] });
    k.along([1, 2, 3], 2.6, (s, d) => { if (Math.sin(d * .12 + s) < -.45) return; const [x, z] = k.at(s, d, k.rnd(5.8, 6.8)); k.blob(x, z, k.rnd(.75, 1.15), k.pick(['#3f5a2c', '#4a6a30', '#5a6e34', '#8a3a2a']), { up: 1.05 }); });
    k.along([1, 2, 3], 22, (s, d) => { const [x, z] = k.at(s, d, 7), h = k.rnd(4, 5.4); k.trunk(x, 1, z, h); for (let i = 0; i < 4; i++) k.blob(x + k.rnd(-.8, .8), z + k.rnd(-.8, .8), k.rnd(1, 1.5), k.pick(['#c8782a', '#b8902e', '#a8542a']), { up: h + k.rnd(-.6, .7), squash: .85 }); }); },
  // the forest closes the track in: a crooked split-rail fence, trunks that came down years ago, ferns
  rally(k) { k.gaps = [[0, -90], [1, 90]].map(([side, z]) => ({ side, at: k.g.edgeInfo.creek(z), w: 18 }));
    k.along([0, 1, 2, 3], 3.6, (s, d) => { const odd = Math.round(d / 3.6) % 2 !== 0, o = odd ? 4.3 : 3.6; k.box(.2, 1.7, .2, '#6e5138', s, d, o, .7, { tilt: k.rnd(-.07, .07) }); for (const y of [.55, 1.1]) if (k.R() > .1) k.box(.11, .17, 3.9, k.pick(['#7d6146', '#8a6c4e', '#6a5038']), s, d + 1.8, 3.95, y, { tilt: k.rnd(-.05, .05), turn: odd ? .19 : -.19 }); }, 0, 2);
    k.along([0, 1, 2, 3], 21, (s, d) => { const [x, z] = k.at(s, d, k.rnd(6, 7.5)), l = k.rnd(9, 15), r = k.rnd(.6, 1.05); k.put(new THREE.CylinderGeometry(r * .8, r, l, 9).rotateZ(Math.PI / 2).rotateY(k.yaw(s) + k.rnd(-.25, .25)), '#6e3f2a', x, k.yAt(x, z) + r * .6, z); for (let i = 0; i < 3; i++) k.blob(x + (s < 2 ? k.rnd(-l / 2, l / 2) : 0), z + (s < 2 ? 0 : k.rnd(-l / 2, l / 2)), k.rnd(.5, .8), '#5a7a34', { up: r * 1.2, squash: .35, detail: 0 }); }, .5, 7);
    k.along([0, 1, 2, 3], 3.4, (s, d) => { const [x, z] = k.at(s, d, k.rnd(4.8, 8)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + k.R(), q = new THREE.ConeGeometry(.22, k.rnd(1, 1.6), 3, 1, true).scale(1, 1, .3).translate(0, .6, 0).rotateZ(-k.rnd(.6, 1)).rotateY(a); k.put(q, k.pick(['#4c7a32', '#5a8a3a', '#3f6a2c']), x, k.yAt(x, z), z); } }, .8, 3); },
  // ledges of the same red rock, sagebrush, and a rancher's three strands of wire
  desert(k) { k.gaps = [2, 3].map(side => ({ side, at: k.g.edgeInfo.hwy, w: 14 }));
    k.bank([0, 2, 3], { h: 1.9, vary: .5, jag: 1.2, from: 5, flat: true, rows: [[0, 0, '#b0623a'], [.5, .55, '#a4502c'], [1.3, .6, '#c4764a'], [1.7, 1, '#b05a34'], [4.4, 1.04, '#cc8456'], [8, 0, '#c07a50']] });
    k.along([0, 2, 3], 9, (s, d) => { const [x, z] = k.at(s, d, k.rnd(5, 7)); k.blob(x, z, k.rnd(.7, 1.9), k.pick(['#b4603a', '#c47650', '#a2502e']), { squash: .8, detail: 0, rough: .5, up: k.rnd(-.2, .5) }); }, .8, 3);
    k.along([0, 2, 3], 4.2, (s, d) => { const [x, z] = k.at(s, d, k.rnd(4, 5)); k.blob(x, z, k.rnd(.35, .7), k.pick(['#8a9468', '#7c8a5e', '#9a9c70']), { squash: .8, detail: 0 }); }, .8, 2);
    k.along([0, 2, 3], 5, (s, d) => { k.box(.13, 1.6, .13, '#8a7458', s, d, 3.7, .75, { tilt: k.rnd(-.1, .1) }); for (const y of [.5, .9, 1.3]) k.box(.03, .03, 5, '#5a4e44', s, d + 2.5, 3.7, y); }, 0, 5); },
  // The yard's outer storage tracks run beside the main line, north and south, with old freight cars standing on them, and bend in to join it out
  // past both ends (horizons.js). Only ever along the main line: a track across the yard's ends would lead nowhere (Pat). The ends are spoil
  // banks gone to grass, with old ties stacked at their feet, and the main line running out through a cut between them.
  railyard(k) { k.gaps = [{ side: 1, at: 6, w: 13 }, ...[2, 3].flatMap(side => [{ side, at: -8, w: 9 }, { side, at: -80, w: 12 }, { side, at: 80, w: 12 }])];
    const o0 = k.g.edgeInfo.storage - k.g.bounds.z;
    for (const s of [0, 1]) { k.cur = s; for (let d = -k.half(s) - 6; d < k.half(s) + 6; d += .8) k.box(2.6, .1, .28, '#4a3a2c', s, d, o0, .15, { turn: k.rnd(-.04, .04) }); if (s) for (const o of [-1.45, 0, 1.45]) k.box(1.2, .2, 7, '#7a6248', s, 6, o0 + o, .22); // the street's crossing
      for (let d = -k.half(s) - 5; d < k.half(s) - 2;) { const l = k.pick([12.5, 12.5, 15]); if (!k.open(s, d + l / 2, l / 2 + .5)) { const r = k.R(), c = k.pick(['#7e3526', '#66402a', '#3a5a64', '#77682e', '#584038', '#46563e', '#8a5a2a']);
        if (r > .13) { const e = d + l / 2; for (const w of [-1, 1]) k.box(2, .6, 2.6, '#26221f', s, e + w * (l / 2 - 2), o0, .62); k.box(2.9, .3, l - .3, '#2e2925', s, e, o0, 1.05);
          if (r > .4) { k.box(3, 2.9, l - .6, c, s, e, o0, 2.65); k.box(3.1, .16, l - .5, '#55504a', s, e, o0, 4.15); for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) k.box(3.1, 2.8, .12, c, s, e + i * (l - 1) / 9, o0, 2.65); k.box(3.12, 2.5, 2.4, k.pick(['#4a3a30', '#8a7a62', '#5c4436']), s, e, o0, 2.55); }
          else { k.box(3, 1.4, l - .6, c, s, e, o0, 1.9); for (let i = -5; i <= 5; i++) k.box(3.14, 1.4, .14, c, s, e + i * (l - 1) / 11, o0, 1.9); for (let i = -2; i <= 2; i++) { const [x, z] = k.at(s, e + i * 2.3, o0); k.blob(x, z, 1.35, '#6a4a3a', { up: 1.85, squash: .5, detail: 0 }); } } } }
        d += l + .9; } }
    k.bank([2, 3], { h: 2.6, vary: .5, jag: 1.4, rows: [[0, 0, '#6e5a46'], [1.4, .55, '#7a6650'], [2.8, .95, '#8a7a4e'], [4.4, 1, '#94884e'], [7, .6, '#8c7e4c'], [11, 0, '#7a6652']] });
    k.along([2, 3], 3.2, (s, d) => { const [x, z] = k.at(s, d, k.rnd(5, 9)); k.blob(x, z, k.rnd(.5, 1.1), k.pick(['#6a7038', '#7a7a42', '#8a7e48', '#5a6632']), { up: 1.4, detail: 0 }); }, .9, 2);
    k.along([0, 1, 2, 3], 3.6, (s, d) => { const [x, z] = k.at(s, d, k.rnd(3, 3.8)); k.blob(x, z, k.rnd(.25, .5), k.pick(['#7a7a42', '#8a7e48', '#66703a']), { squash: 1, detail: 0 }); }, .9, 2);
    k.along([2, 3], 31, (s, d) => { for (let y = 0; y < 4; y++) for (let i = 0; i < (y > 2 ? 2 : 4); i++) k.box(.24, .2, 2.5, k.pick(['#4a3a2e', '#54402f', '#3e3228']), s, d + (y % 2 ? (i - 1.5) * .6 : 0), 3.4 + (y % 2 ? .4 : i * .32 - .1), .1 + y * .22, { turn: y % 2 ? Math.PI / 2 : 0 }); }, .5, 9); },
  // the harbour front: a low whitewashed wall with a hedge behind it, broken where the street goes out
  pier(k) { k.gaps = [2, 3].map(side => ({ side, at: -21, w: 19 })); k.reach = (s, d) => s === 0 || d < k.g.edgeInfo.shore;
    k.wall([0, 2, 3], { h: 1, w: .45, c: '#e6dcc6', cap: '#c8704a' }); k.hedge([0, 2, 3], { h: 2.1, w: 1.5, colors: ['#3f6a34', '#4a783a', '#365c2e'], bloom: ['#d8407a', '#e86a9a'] }); },
  // an overgrown hedgerow with a ditch in front of it, the farmer's corn just behind
  drivein(k) { k.gaps = [{ side: 1, at: k.g.edgeInfo.drive, w: 14 }];
    k.bank([1], { h: 1, vary: .4, jag: .8, rows: [[0, 0, '#4a3e30'], [1.2, .7, '#4e4a30'], [2.8, 1, '#4a5230'], [5, .5, '#46482e'], [7, 0, '#4a3e30']] });
    k.along([1], 1.9, (s, d) => { const [x, z] = k.at(s, d, k.rnd(5, 6.6)); k.blob(x, z, k.rnd(.8, 1.6), k.pick(['#33482a', '#3c5230', '#465a30', '#5a5a34']), { up: .7, squash: .9 }); }, .8, 1);
    k.along([1], .75, (s, d) => { for (const o of [9, 10.4, 11.8]) { const [x, z] = k.at(s, d + k.rnd(-.2, .2), o), h = k.rnd(1.9, 2.7); for (const t of [0, 1.3]) k.put(new THREE.ConeGeometry(.42, h, 3, 1, true).scale(1, 1, .18).rotateY(k.R() * 3 + t).translate(0, h / 2, 0), k.pick(['#6a7a3a', '#7a8440', '#8a8a48']), x, 0, z); } }, .3, 2); },
  // a school's front: a low brick wall, a clipped hedge, the gates where the buses go out
  school(k) { k.gaps = k.g.edgeInfo.gates;
    k.wall([0, 1, 2, 3], { h: .9, w: .5, c: '#8a4634', cap: '#c8c0ae', piers: 12 }); k.hedge([0, 1, 2, 3], { h: 1.9, w: 1.3, colors: ['#35502c', '#3c5a30', '#2e4626'] }); },
};
export function naturalEdge(g) { const f = LOOKS[g.level.id]; if (!f) return; const k = edgeKit(g); k.g = g; f(k); k.done(); }
