// HOT PLATE MESA: a red rock table along the desert's south side, split by a canyon you jump (Pat, 2026-12-26: more height
// in the levels). A long ramp climbs each end, so it's a way through in both directions, never a dead end. At the canyon each
// side has two lanes: the right-hand one kicks up off the edge, the left-hand one is the flat landing for whoever's coming
// the other way. Cruising speed clears it; a boost flies most of the far table. Short of that you drop to the canyon floor,
// which opens straight back into the lot. The north side is a plain cliff edge: drive off it whenever you like.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { toon, paint } from '../kit.js';
import { V, words, grime } from './lkit.js';
import { fbm } from './backdrop.js';
import { surf } from './mats.js';

// d = metres back from the canyon's edge. The road's height at d, crest and foot eased so nobody bounces off the top.
export const MESA = { x: -6, gap: 13.5, z0: -84, z1: -62, h: 7 }; // canyon centre, its width, the cliff behind the road, the open edge
const ROAD = [[0, 7], [27, 7], [31, 6.65], [36, 5.6], [52, 1.1], [58, 0]], END = 58;
const KICK = [[0, 2.9], [4, 1.5], [7.5, .58], [11, 0]], KW = 4, KS = .4; // the kicker on top: half width, how far its sides lean out per metre
const LAND = [[0, -1.7], [8, 0]], BROW = [1.3, 1.5]; // the landing lane dips toward the canyon to catch a nose that comes in low, and under its edge the rock is worn round (out, down)
const LEAN = .12; // cliffs lean out a little at the foot
const MID = (MESA.z0 + MESA.z1) / 2;
const lane = s => MID - s * 5.4; // side s launches on its driver's right
const along = (P, d) => { for (let i = 1; i < P.length; i++) if (d <= P[i][0]) { const [a, p] = P[i - 1], [b, q] = P[i]; return p + (q - p) * (d - a) / (b - a); } return 0; };
const topOf = (s, d, z) => { if ((z - MID) * s > .01) return along(ROAD, d) + along(LAND, d); const k = along(KICK, d), out = Math.abs(z - lane(s)) - KW; return along(ROAD, d) + (out <= 0 ? k : Math.max(0, Math.min(k, k - out / KS))); };
const rimOf = d => 2.8 + along(ROAD, d) * .95 + 5.5 * Math.max(0, 1 - d / 52); // the higher rock behind the road

// Rock colours, as what the mesh's own sand colour has to be multiplied by. Low graphics has these alone; the shader below adds the fine stripes.
const SAND = '#d8a883', tone = h => { const a = new THREE.Color(h), b = new THREE.Color(SAND); return [a.r / b.r, a.g / b.g, a.b / b.b]; };
const RED = tone('#b4694a'), RUST = tone('#9c5238'), TAN = tone('#cf9468'), CREAM = tone('#ecd2b0'), TRACK = tone('#d9a680');
const BEDS = [[0, RUST], [1.4, RED], [3.2, TAN], [4.3, RED], [5.8, CREAM], [6.7, RED], [8.6, TAN], [9.6, RUST], [11.4, CREAM], [12.4, RED]];
const waver = (x, z) => (fbm(x / 26, z / 26, 2, 4) - .5) * 1.4;
function bed(x, y, z, c) { const h = y + waver(x, z); let i = 0; while (i < BEDS.length - 1 && BEDS[i + 1][0] < h) i++;
  const b = BEDS[i][1], k = .88 + .24 * fbm(x / 5, z / 5 + y / 3, 2, 9); c.push(b[0] * k, b[1] * k, b[2] * k); }
const ROCK = { key: 'mesa', frag: `
        if (gUp < 0.9) { float mP = vGrainW.x * 0.8 + vGrainW.y * 0.6; // cliffs: level beds red and cream, runnels down them, from the noise that's already loaded
          float mW = texture2D(grainMap, vec2(mP * 0.011, 0.3)).r, mB = texture2D(grainMap, vec2(mP * 0.004, vGrainY * 0.075 + mW * 0.05)).r - 0.5, mF = texture2D(grainMap, vec2(mP * 0.007, vGrainY * 0.31)).r - 0.5, mV = texture2D(grainMap, vec2(mP * 0.11, vGrainY * 0.014)).r - 0.5;
          vec3 mC = mix(vec3(1.0, 0.9, 0.84), vec3(1.25, 1.5, 1.7), smoothstep(0.03, 0.13, mB)) * max(0.4, 1.0 + mF * 1.1 + mV * 0.9);
          diffuseColor.rgb *= mix(mC, vec3(1.0), gUp); }` };

export function mesa(g) {
  const M = MESA, pos = [], col = [], Q0 = new THREE.Quaternion(), W = s => d => M.x + s * (M.gap / 2 + d);
  const tri = (a, b, c, shade) => { for (const p of [a, b, c]) { pos.push(...p); shade ? shade(...p, col) : bed(...p, col); } };
  // a sheet of rock between two edges, facing n: rows of ledges in and out by up to a third of a metre
  const wall = (at, n, flip, rows = 8) => { const grid = []; for (let i = 0; i <= n; i++) { const r = []; for (let j = 0; j <= rows; j++) r.push(at(i / n, j / rows)); grid.push(r); }
    for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) { const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1]; if (flip) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); } } };
  const rough = (x, y, z, k) => k <= 0 || k >= 1 ? 0 : (fbm((x + z) / 9, y / .9, 2, 21) - .5) * 1 + (fbm((x + z) / 2.6, y / 6, 2, 22) - .5) * .7;
  const soil = (x, y, z, c) => { const n = fbm(x / 9, z / 9, 2, 3), rut = Math.max(0, 1 - Math.min(Math.abs(Math.abs(z - lane(1)) - .95), Math.abs(Math.abs(z - lane(-1)) - .95)) / .7) * .14, k = .92 + n * .2 - rut; c.push(TRACK[0] * k, TRACK[1] * k, TRACK[2] * k); };

  // cannon caps friction 60 times too high (glance.js): a nose that touched down first stopped the whole truck dead on the
  // landing. This rock is its own material with the number that means what it says; tyres are raycasts and don't use it.
  const rock = new CANNON.Material('mesa'); g.W.addContactMaterial(new CANNON.ContactMaterial(rock, g.mats.chassis, { friction: .006, restitution: 0 }));
  for (const s of [1, -1]) { // east table, west table
    // placed by its middle: cannon tells inside from outside by the body's position, and one hung off a far corner fires trucks across the map
    const X = W(s), box = (v, faces, u) => { const m = V(0, 0, 0); for (const p of v) m.add(V(...p)); m.divideScalar(v.length); g.convex(v.map(([x, y, z]) => [x - m.x, y - m.y, z - m.z]), faces, m, Q0, u).material = rock; }, F = () => [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    // ---------- what you drive on: one convex piece per stretch of road, one per stretch of kicker ----------
    // Every piece reaches the ground by itself, so there are no seams halfway up a cliff to push a truck two ways at once.
    const prism = (sec, za, zb, lean) => { const n = sec.length, v = [...sec.map(([d, y]) => [X(d), y, za]), ...sec.map(([d, y]) => [X(d), y, zb + (lean ? (M.h - y) * LEAN : 0)])], fs = [sec.map((_, i) => i), sec.map((_, i) => n + i)];
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; fs.push([i, j, n + j, n + i]); } box(v, fs, { ramp: true, mat: 'stone' }); };
    { const h = M.h, e = h + LAND[0][1], go = [[0, -.5], [0, h], [8, h], [8, -.5]], land = [[-BROW[0], -.5], [-BROW[0], e - BROW[1]], [0, e], [8, h], [8, -.5]]; // by the canyon: the lane you leave from, the lane you land on
      if (s > 0) { prism(go, M.z0 - .5, MID); prism(land, MID, M.z1, true); } else { prism(land, M.z0 - .5, MID); prism(go, MID, M.z1, true); } }
    for (let i = 1; i < ROAD.length; i++) { const [a0, p] = ROAD[i - 1], a = a0 || 8, [b, q] = ROAD[i], y = Math.max(q, .02);
      box([[X(a), -.5, M.z0 - .5], [X(b), -.5, M.z0 - .5], [X(b), -.5, M.z1 + (y + .5) * LEAN], [X(a), -.5, M.z1 + (p + .5) * LEAN], [X(a), p, M.z0 - .5], [X(b), y, M.z0 - .5], [X(b), y, M.z1], [X(a), p, M.z1]], F(), { ramp: true, mat: 'stone' }); }
    for (let i = 1; i < KICK.length; i++) { const [a, p] = KICK[i - 1], [b, q] = KICK[i], y = Math.max(q, .02), c = lane(s), A = KW + p * KS, B = KW + y * KS, h = M.h;
      const v = []; for (const [d, w, up] of [[a, A, h + p], [b, B, h + y]]) for (const [z, t] of [[c - w, -.5], [c - w, h], [c - KW, up], [c + KW, up], [c + w, h], [c + w, -.5]]) v.push([X(d), t, z]);
      box(v, [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11], ...[0, 1, 2, 3, 4, 5].map(k => [k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k])], { ramp: true, mat: 'stone' }); }
    for (const [a, b] of [[0, 30], [30, END]]) { const p = rimOf(a), q = rimOf(b); // the rock behind
      box([[X(a), -.5, M.z0 - 16], [X(b), -.5, M.z0 - 16], [X(b), -.5, M.z0], [X(a), -.5, M.z0], [X(a), p, M.z0 - 16], [X(b), q, M.z0 - 16], [X(b), q, M.z0], [X(a), p, M.z0]], F(), { mat: 'stone' }); }
    // ---------- what you see ----------
    const c = lane(s), zs = [M.z0, -82, -80, -78, -76, -74, -72, -70, -68, -66, -64, MID, MID + .02, M.z1, c - KW, c + KW, c - KW - 1.16, c + KW + 1.16].sort((a, b) => a - b), ds = [0, 2, 4, 5.8, 7.5, 8, 9.5, 11, 14, 17, 20, 23.5, 27, 29, 31, 33.5, 36, 40, 44, 48, 52, 55, END];
    for (let i = 1; i < ds.length; i++) for (let j = 1; j < zs.length; j++) { const p = (d, z) => [X(d), topOf(s, d, z) + (d === END ? .01 : .02), z], a = p(ds[i - 1], zs[j - 1]), b = p(ds[i], zs[j - 1]), e = p(ds[i], zs[j]), f = p(ds[i - 1], zs[j]);
      if (s > 0) { tri(a, f, e, soil); tri(a, e, b, soil); } else { tri(a, e, f, soil); tri(a, b, e, soil); } }
    wall((u, k) => { const d = u * END, h = topOf(s, d, M.z1), y = -.3 + (h + .32) * k, x = X(d); return [x, y, M.z1 + (h - y) * LEAN + rough(x, y, 0, k) * Math.min(1, h / 3, d / 3)]; }, 48, s < 0, 10); // the open cliff
    for (const [za, zb] of [[M.z0, MID], [MID, M.z1]]) { const low = ((za + zb) / 2 - MID) * s > 0, zi = z => z === MID ? MID + (low ? s : -s) * .02 : z; // the canyon face, a lane at a time
      wall((u, k) => { const z = za + (zb - za) * u, h = topOf(s, 0, zi(z)), y = -.3 + (h + .32) * k, z2 = z === M.z1 ? z + (h - y) * LEAN : z, out = low ? BROW[0] * Math.min(1, (h - y) / BROW[1]) : 0; return [X(-out) - s * (u && u < 1 ? Math.max(-.1, rough(0, y, z, k)) * .8 : 0), y, z2]; }, 22, s < 0, 12);
      if (low) for (const z of [za, zb]) wall((u, k) => { const h = topOf(s, 0, zi(z)), y = -.3 + (h + .32) * k; return [X(-u * BROW[0] * Math.min(1, (h - y) / BROW[1])), y, z === M.z1 ? z + (h - y) * LEAN : z]; }, 1, (s > 0) === (z === zb), 12); } // the worn edge sticks out: its two ends
    const lip = d => rimOf(d) + (fbm(d / 6 + s * 9, 1.5, 3, 12) - .5) * Math.min(6, 2 + (END - d) / 8), back = d => 2.5 + 2 * fbm(d / 7, s * 3, 2, 5);
    wall((u, k) => { const d = u * END, b = along(ROAD, d) - .1, y = b + (lip(d) - b) * k; return [X(d), y, M.z0 - .15 - k * .9 - Math.max(0, rough(X(d), y, 7, k)) * 1.4]; }, 44, s < 0, 10); // the rock behind the road, its ragged top, its two ends
    wall((u, k) => { const d = u * END; return [X(d), lip(d) + (k ? back(d) * k - 6 * Math.max(0, k - .5) : 0), M.z0 - 1.05 - k * 16]; }, 44, s < 0, 3);
    for (const d of [0, END]) wall((u, k) => { const z = M.z0 - .15 - u * 17, t = lip(d) + (u ? back(d) * u - 6 * Math.max(0, u - .5) : 0); return [X(d), -.3 + (t + .3) * k, z - (u === 0 ? k * .9 : 0)]; }, 6, (s > 0) === (d === 0), 6);
  }
  // the kicks are decked with boards so you can tell from the foot of the ramp which lane jumps
  const deck = [], uv = [], bd = KICK.map(([d]) => d).concat(1, 2.5, 5.7, 9).sort((a, b) => a - b); for (const s of [1, -1]) for (let i = 1; i < bd.length; i++) { const p = (d, z) => [[W(s)(d), topOf(s, d, z) + .07, z], [(z - lane(s)) / 4, d / 4]], c = lane(s), a = p(bd[i - 1], c - KW), b = p(bd[i], c - KW), e = p(bd[i], c + KW), f = p(bd[i - 1], c + KW);
    for (const q of s > 0 ? [a, f, e, a, e, b] : [a, e, f, a, b, e]) { deck.push(...q[0]); uv.push(...q[1]); } }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(deck, 3)); dg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); dg.computeVertexNormals(); const dm = new THREE.Mesh(dg, surf('boards')); dm.receiveShadow = true; g.add(dm);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, toon(SAND, { vc: true })); m.name = 'mesa'; m.castShadow = m.receiveShadow = true; m.userData.ground = true; m.material.userData.groundExtra = ROCK; g.add(m);

  // over the canyon a truck flying straight across keeps its nose about level, so it lands on its wheels (a long one comes down on the far ramp, nose down to match): the front end
  // drops off the kick first, and left alone it came down nose first. Spins, flips from a hit and slow tumbles are left be.
  const f = new CANNON.Vec3(), w = new CANNON.Vec3();
  (g.tickers || (g.tickers = [])).push(dt => { for (const t of g.trucks) {
    const b = t.body, p = b.position, v = b.velocity; if (Math.abs(p.x - M.x) > M.gap / 2 + 46 || p.z > M.z1 + 2 || p.y < 3.5 || p.y < along(ROAD, Math.max(0, Math.abs(p.x - M.x) - M.gap / 2)) + 1.6 || t.contacts > 1 || t.dead || t.righting || t.time - (t.lastKnockT ?? -9) < .6 || Math.abs(v.x) < 9) continue;
    b.quaternion.vmult(f.set(0, 0, 1), f); if (f.x * Math.sign(v.x) < .8 || t.up().y < .6) continue;
    b.quaternion.vmult(w.set(1, 0, 0), w); const now = b.angularVelocity.dot(w), want = Math.max(-1.6, Math.min(1.6, (Math.asin(f.y) - ((p.x - M.x) * v.x > 0 && Math.abs(p.x - M.x) > M.gap / 2 + 20 ? -.14 : .05)) * 5)), k = (want - now) * Math.min(1, dt * 9); // + about the truck's left = nose down
    b.angularVelocity.x += w.x * k; b.angularVelocity.y += w.y * k; b.angularVelocity.z += w.z * k;
  } });

  // rivals: how to get up there from the ground, and that the canyon wants a run at it (`fast`: bot.js keeps its foot down)
  const E = W(1), L = W(-1), at = (x, y, z, fast) => Object.assign(V(x, y, z), fast ? { fast } : {}), mid = MID;
  g.floorOf = p => p.y > 4.5 && p.z < M.z1 + 1 && Math.abs(p.x - M.x) < M.gap / 2 + 40 ? (p.x > M.x ? 2 : 1) : 0;
  // each way up starts in a clear lane between the buildings: past the motel's end, past the diner's
  const upW = [at(-45, 0, -14), at(-45, 0, -53), at(L(END + 6), 0, -57), at(L(END + 5), 0, mid), at(L(44), along(ROAD, 44), mid), at(L(24), M.h, mid)], upE = [at(57, 0, -14), at(57, 0, -45), at(E(END + 8), 0, -57), at(E(END + 5), 0, mid), at(E(44), along(ROAD, 44), mid), at(E(24), M.h, mid)];
  g.routes = { '0>1': upW, '0>2': upE, '1>2': [at(L(24), M.h, lane(-1), 1), at(L(5), M.h, lane(-1), 1), at(E(10), M.h, lane(-1), 1)], '2>1': [at(E(24), M.h, lane(1), 1), at(E(5), M.h, lane(1), 1), at(L(10), M.h, lane(1), 1)] }; // no way down listed: they drive straight at you, off the edge
  g.onMesa = (x, z, pad = 3) => z < M.z1 + pad && Math.abs(x - M.x) < M.gap / 2 + END + pad;
  return { prizes: [{ kind: 'ammo', pos: V(L(20), M.h, mid) }, { kind: 'oil', pos: V(E(20), M.h, mid) }], feet: [[L(END + 1), 1], [E(END + 1), -1]] };
}
// the boards at the foot of each ramp (desert.js stands them up)
export const mesaSign = () => paint(512, 256, (c, w, h) => { c.fillStyle = '#7a3a22'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ffd84a'; c.lineWidth = 8; c.strokeRect(12, 12, w - 24, h - 24);
  words(c, 'HOT PLATE MESA', w / 2, h * .3, 46, '#ffd84a'); words(c, 'CANYON JUMP', w / 2, h * .56, 40, '#fff'); c.font = '700 24px Rubik, Arial'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('NEXT ROAD: 45 FEET THAT WAY', w / 2, h * .82); grime(c, w, h, 400, .18); });
