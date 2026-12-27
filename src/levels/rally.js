// MUDLICK HOLLOW: a dirt rally stage through rolling farm country at golden hour.
// The loop has crest jumps, a creek ford that sprays everyone, a kicker by the start, hay chicanes,
// a picnic ground with a pavilion and the Bait & Ice, a farm with a barn and a windmill, and old-growth redwoods.
import { dressBlock } from '../architecture.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline, deformable } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { mudPit, findMudSpot } from '../mud.js';
import { cropDuster } from './setpieces.js';
import { waterMaterial, bedTexture } from '../waterkit.js';
import { sky } from './sky.js';
import { surf, roofUV } from './mats.js';
import { plantTree } from '../trees.js';
import { V, rnd, pick, words, grime, speckle, skyDome, block, rampAt, bump, facade, keyLight, followLight, terrain, slopes, onGround } from './lkit.js';
import { picnicTable, topple } from './school.js';
import { maybeScavenger } from '../critters.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { campfire } from '../dressing.js';
import { beehives } from '../gags2.js';

// ---------- the course ----------
const LOOP = [[-92, -48], [-40, -70], [20, -66], [70, -56], [100, -22], [96, 26], [66, 58], [16, 66], [-22, 44], [-56, 62], [-96, 46], [-108, 0]];
const curve = new THREE.CatmullRomCurve3(LOOP.map(([x, z]) => V(x, 0, z)), true, 'centripetal');
const SAMPLES = curve.getSpacedPoints(400);
const TRACK_W = 13;
function trackDist(x, z) { let best = 1e9, bi = 0; for (let i = 0; i < SAMPLES.length; i++) { const p = SAMPLES[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } } return [Math.sqrt(best), bi]; }
const at = t => curve.getPointAt(((t % 1) + 1) % 1);
const tangent = t => curve.getTangentAt(((t % 1) + 1) % 1);
const CRESTS = [.12, .36, .55, .8].map(t => ({ p: at(t), h: 2.4 }));
const PICNIC = V(-58, 0, 22), START = at(.02), FARM = V(40, 0, 20), CREEK_T = .29, CAMP = V(15, 0, -30); // CAMP: Pine Knot Campground (dressed in dress.js)
export const creekX = z => 74 + Math.sin(z * .045) * 10; // the creek wanders north-south through the east side
// the water stands a hand's depth over the bed all the way along (it used to be one flat level: dry in places, a deep hole in others)
const END = 148, inZ = z => Math.max(-END, Math.min(END, z)); // past the end of the terrain the bed runs on level (horizons.js bends the land to match)
const creekY = z => Math.max(.02, heightFn(creekX(inZ(z)), inZ(z))) + .42;
const bedAt = (x, z) => heightFn(x + creekX(inZ(z)) - creekX(z), inZ(z));
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// ---------- the ridge road ----------
// A dirt track off the west road that climbs through the redwoods, runs along a ridge 7 m over the fight and comes down
// onto the road by the south bend: a shortcut across the loop. Two kicked-up lips leave it on the way: one into the campground,
// one onto the picnic lawn. All of it is the terrain itself (nothing to draw, no ledge to hang on), and the
// flanks are gentle enough to drive up, so nobody down below is ever cut off from it.
const RIDGE = [[-105, -17], [-90, -20], [-74, -23], [-58, -25], [-43, -25], [-31, -16], [-24, -2], [-21, 12], [-21, 26], [-22, 40]];
const ridgeCurve = new THREE.CatmullRomCurve3(RIDGE.map(([x, z]) => V(x, 0, z)), false, 'centripetal');
const RIDGE_PTS = ridgeCurve.getSpacedPoints(110), RIDGE_LEN = ridgeCurve.getLength(), RIDGE_W = 5, RIDGE_TOP = 9; // W: half the flat top
const LIPS = [ // from (x, z) out to the edge; `kick` = how much it curls up there; `soft` = metres before the edge where it starts to round off; `run` = the open landing ground kept free of trees beyond it
  { x: -45, z: -25, to: [-25, -26.5], run: 30, kick: .9 }, // over the drop into Pine Knot Campground
  { x: -26, z: -8, to: [-35, 7], run: 24, kick: .3, soft: 5 },      // down onto the picnic lawn
].map(l => { const dx = l.to[0] - l.x, dz = l.to[1] - l.z, L = Math.hypot(dx, dz); return { ...l, dx: dx / L, dz: dz / L, L, yaw: Math.atan2(dx, dz) }; });
const OVERLOOK = { x: -19, z: -12.5, r: 4.5 }; // a flat pull-out at the top, over the campground and the farm: one picnic table, one fire ring (Pat 2026-12-26)
// metres outside it; it runs back to the run-up of the camp jump as one level shoulder, so there's no notch between the two to drop a wheel in
const offOverlook = (x, z) => { const bx = -8, bz = -9, px = x - OVERLOOK.x, pz = z - OVERLOOK.z, t = THREE.MathUtils.clamp((px * bx + pz * bz) / (bx * bx + bz * bz), 0, 1); return Math.hypot(px - bx * t, pz - bz * t) - OVERLOOK.r; };
const ridgeY = s => { const m = Math.min(s / 46, (RIDGE_LEN - s) / 38); return THREE.MathUtils.lerp(2.2, RIDGE_TOP, smooth(.06, 1, m)); };
function ridgeDist(x, z) { let best = 1e9, bi = 0; for (let i = 0; i < RIDGE_PTS.length; i++) { const p = RIDGE_PTS[i], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bi = i; } } return [Math.sqrt(best), bi / (RIDGE_PTS.length - 1) * RIDGE_LEN]; }
const lipAt = (l, x, z) => { const px = x - l.x, pz = z - l.z; return [px * l.dx + pz * l.dz, Math.abs(px * l.dz - pz * l.dx)]; }; // [along, across]
// metres from the drivable top (0 on it), and whether a landing strip is underfoot: what keeps trees, ferns and logs out of the way
function offRidge(x, z) {
  if (x > 14 || z > 60 || z < -60) return 99;
  let d = ridgeDist(x, z)[0] - RIDGE_W;
  for (const l of LIPS) { const [u, v] = lipAt(l, x, z); if (u > -2 && u < l.L + l.run) d = Math.min(d, v - 6.5); }
  return Math.max(0, Math.min(d, offOverlook(x, z)));
}
const topDist = (x, z) => Math.max(0, Math.min(ridgeDist(x, z)[0] - RIDGE_W, offOverlook(x, z) + 1.5, ...LIPS.map(l => { const [u, v] = lipAt(l, x, z); return u < 0 ? 99 : Math.hypot(Math.max(0, v - 4.5), Math.max(0, u - l.L + (l.soft || 0))); }))); // metres from the drivable top
function ridgeHeight(x, z, h) {
  if (x > 24 || z > 74 || z < -64) return h;
  const [d, s] = ridgeDist(x, z), y = ridgeY(s), foot = (top, k) => 2 + Math.max(0, top - h) * k; // foot: how far out the flank runs
  // a rounded shoulder, then an even slope, then a soft foot
  const flank = t => { t = Math.min(1, Math.max(0, t)); return 1 - (t * .55 + smooth(0, 1, t) * .45); };
  let out = d < RIDGE_W ? y : THREE.MathUtils.lerp(h, y, flank((d - RIDGE_W) / foot(y, 1.9)));
  out = Math.max(out, THREE.MathUtils.lerp(h, RIDGE_TOP, flank((offOverlook(x, z)) / foot(RIDGE_TOP, 1.9))));
  for (const l of LIPS) { const [u, v] = lipAt(l, x, z); if (u < 0) continue;
    const top = RIDGE_TOP + l.kick * smooth(l.L - 11, l.L, u) ** 1.5, e = Math.hypot(Math.max(0, v - 4.5) / foot(top, 1.7), Math.max(0, u - l.L) / 12);
    out = Math.max(out, THREE.MathUtils.lerp(h, top, flank(e))); }
  return out;
}
// where the redwoods stand: the woods inside the fence, and everything past it
const woods = (x, z) => (x > -20 && z < -10 && x < 60) || (x < -70 && z < 30 && z > -30) || (z > 70) || (x > 90 && z > -10) || Math.abs(x) > 116 || Math.abs(z) > 84;
// Where the ridge's flanks run out into the rolling fields they leave dips, and a truck's nose digs into anything sharper than
// it can pitch over (the terrain grid is 4 m): round the flanks and feet off by averaging with the ground a few metres round about.
function heightFn(x, z) {
  const h = rawHeight(x, z); if (x > 22 || z > 60 || z < -56) return h;
  const d = topDist(x, z), w = smooth(0, 3, d) * (1 - smooth(20, 28, d)); if (w <= 0) return h;
  let sum = h * 2; for (let k = 0; k < 8; k++) { const r = k % 2 ? 5.5 : 3.5, a = k * Math.PI / 4; sum += rawHeight(x + Math.cos(a) * r, z + Math.sin(a) * r); }
  return THREE.MathUtils.lerp(h, sum / 10, w);
}
function rawHeight(x, z) {
  let h = 1.6 + 2.6 * Math.sin(x * .038 + 1.3) * Math.sin(z * .046 + .4) + 1.5 * Math.sin(x * .085 + z * .031) + .8 * Math.sin(z * .12 - x * .05);
  const [d] = trackDist(x, z);
  h = THREE.MathUtils.lerp(1.6 + (h - 1.6) * .45, h, smooth(TRACK_W * .5, TRACK_W * 1.6, d)); // the track is gentler than the fields
  for (const c of CRESTS) { const dd = Math.hypot(x - c.p.x, z - c.p.z); h += c.h * Math.exp(-((dd / 6.5) ** 2)); }
  for (const [c, r] of [[PICNIC, 24], [START, 16], [FARM, 26], [CAMP, 22]]) { const dd = Math.hypot(x - c.x, z - c.z); h = THREE.MathUtils.lerp(1.6, h, smooth(r * .7, r * 1.3, dd)); }
  // the creek: a wide shallow ford, not a trench. The rolling fields calm down as they near it (their bumps used to
  // stand a 3 m bank right at the water's edge) and the bed is a broad dip a truck can climb out of from a standstill.
  // The terrain grid is 4 m, so anything narrower than ~12 m turns into a V that a truck's nose digs into.
  const cx = Math.abs(x - creekX(z)); h = THREE.MathUtils.lerp(1.4 + (h - 1.6) * .3, h, smooth(10, 26, cx)); h -= 1.05 * Math.exp(-((cx / 6.5) ** 2));
  h = ridgeHeight(x, z, h);
  const edge = Math.max(Math.abs(x) - 118, Math.abs(z) - 86, 0); h += (edge * edge * .02 + edge * .5) * (Math.abs(z) > 86 ? smooth(9, 40 + edge, Math.abs(x - creekX(z))) : 1); // hills close in past the fence, but for the gap the creek runs out through
  return h;
}

function groundTex() {
  const x0 = -180, x1 = 180, z0 = -150, z1 = 150, ppm = 5.6, W = 2016, H = 1680, X = x => (x - x0) * ppm, Z = z => (z - z0) * ppm;
  return paint(W, H, (c) => {
    // the redwood floor: red-brown duff (needles, bark, cones) with moss and fern beds; the open fields stay meadow
    c.fillStyle = '#56402e'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 320; i++) { c.fillStyle = pick(['rgba(120,80,54,.4)', 'rgba(70,48,32,.45)', 'rgba(100,66,44,.35)', 'rgba(66,84,42,.35)', 'rgba(130,96,66,.25)']); c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(20, 120), rnd(14, 70), rnd(0, 3), 0, 7); c.fill(); }
    speckle(c, W, H, 50000, ['#6a4a34', '#4a3424', '#7a563c', '#465428', '#86644a', '#36261a'], 2);
    // meadow: soft blobs of grass wherever the woods open up (farm fields, picnic lawn, the start straight)
    for (let x = x0; x < x1; x += 3) for (let z = z0; z < z1; z += 3) { if (woods(x + rnd(-6, 6), z + rnd(-6, 6))) continue;
      c.fillStyle = pick(['rgba(106,138,58,.55)', 'rgba(122,150,64,.5)', 'rgba(90,120,48,.55)', 'rgba(140,146,72,.45)']); c.beginPath(); c.ellipse(X(x + rnd(-1, 1)), Z(z + rnd(-1, 1)), rnd(2.2, 3.6) * ppm, rnd(1.8, 3) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    for (let i = 0; i < 26000; i++) { const x = rnd(x0, x1), z = rnd(z0, z1); if (woods(x, z)) continue; c.fillStyle = pick(['#7a9a44', '#5a7a30', '#8aa050', '#4f6e2a', '#a0a060']); c.fillRect(X(x), Z(z), 2, 2); }
    // moss and fern beds under the giants, sun flecks where the canopy breaks
    for (let i = 0; i < 4200; i++) { const x = rnd(x0, x1), z = rnd(z0, z1); if (!woods(x, z)) continue; c.fillStyle = pick(['rgba(62,90,38,.5)', 'rgba(78,104,44,.45)', 'rgba(50,72,32,.55)', 'rgba(70,64,36,.4)']); c.beginPath(); c.ellipse(X(x), Z(z), rnd(.8, 3.4) * ppm, rnd(.6, 2.4) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    for (let i = 0; i < 500; i++) { const x = rnd(x0, x1), z = rnd(z0, z1); if (!woods(x, z)) continue; c.fillStyle = 'rgba(230,170,90,.16)'; c.beginPath(); c.ellipse(X(x), Z(z), rnd(.8, 3) * ppm, rnd(.6, 2) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    // plowed field rows by the farm
    c.save(); c.translate(X(10), Z(40)); c.rotate(.3); for (let k = 0; k < 40; k++) { c.fillStyle = k % 2 ? '#6a4a2a' : '#7a5834'; c.fillRect(-60 * ppm, (-20 + k) * ppm, 50 * ppm, ppm * .9); } c.restore();
    // the dirt road: a wide band with worn ruts and gravel
    const path = (w, col) => { c.strokeStyle = col; c.lineWidth = w * ppm; c.lineCap = c.lineJoin = 'round'; c.beginPath(); SAMPLES.forEach((p, i) => i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))); c.closePath(); c.stroke(); };
    // built up from thousands of soft dabs, denser toward the middle, so the edge crumbles into the grass instead of being drawn with a ruler
    const dab = (x, y, q, col, a) => { const gr = c.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(.6, `rgba(${col},${a * .7})`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(x - q, y - q, q * 2, q * 2); };
    path(TRACK_W - 4, 'rgba(150,118,78,.9)');
    for (let i = 0; i < 5200; i++) { const p = SAMPLES[i % SAMPLES.length], o = rnd(-1, 1), w = Math.sign(o) * Math.abs(o) ** .8 * (TRACK_W * .5 + rnd(0, 1.6)), q2 = SAMPLES[(i + 1) % SAMPLES.length], dx = q2.x - p.x, dz = q2.z - p.z, l = Math.hypot(dx, dz) || 1; dab(X(p.x - dz / l * w + rnd(-.8, .8)), Z(p.z + dx / l * w + rnd(-.8, .8)), rnd(.7, 2.3) * ppm, pick(['154,122,82', '168,136,92', '138,106,70', '178,146,102']), rnd(.25, .6)); }
    for (const off of [-3, -1.6, 1.6, 3]) { c.strokeStyle = 'rgba(80,60,35,.45)'; c.lineWidth = .7 * ppm; c.beginPath(); SAMPLES.forEach((p, i) => { const t = SAMPLES[(i + 1) % SAMPLES.length], dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l * off, nz = dx / l * off; i ? c.lineTo(X(p.x + nx), Z(p.z + nz)) : c.moveTo(X(p.x + nx), Z(p.z + nz)); }); c.closePath(); c.stroke(); }
    c.save(); c.beginPath(); SAMPLES.forEach((p, i) => i ? c.lineTo(X(p.x), Z(p.z)) : c.moveTo(X(p.x), Z(p.z))); c.closePath(); c.lineWidth = TRACK_W * ppm; c.strokeStyle = '#000'; c.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 9000; i++) { const p = SAMPLES[(Math.random() * SAMPLES.length) | 0]; c.fillStyle = pick(['rgba(206,176,130,.4)', 'rgba(110,80,50,.35)', 'rgba(186,154,112,.4)', 'rgba(96,68,42,.35)']); c.fillRect(X(p.x + rnd(-6, 6)), Z(p.z + rnd(-6, 6)), rnd(.8, 1.6), rnd(.8, 1.6)); }
    c.restore();
    // grass and duff over the ridge's flanks, so the plowed rows stop at its foot
    for (let i = 0; i < 2600; i++) { const x = rnd(-100, 0), z = rnd(-50, 46), d = topDist(x, z); if (d > 11 || trackDist(x, z)[0] < TRACK_W * .62) continue;
      c.fillStyle = pick(woods(x, z) ? ['rgba(86,64,46,.6)', 'rgba(62,90,38,.5)', 'rgba(78,104,44,.45)'] : ['rgba(106,138,58,.6)', 'rgba(122,150,64,.55)', 'rgba(90,120,48,.6)', 'rgba(130,112,66,.45)']); c.beginPath(); c.ellipse(X(x), Z(z), rnd(1, 2.6) * ppm, rnd(.8, 2) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    // the ridge road: narrower, packed harder, two ruts, and the lips worn pale where everybody leaves the ground
    for (const pts of [RIDGE_PTS, ...LIPS.map(l => Array.from({ length: 14 }, (_, i) => V(l.x + l.dx * l.L * i / 13, 0, l.z + l.dz * l.L * i / 13)))]) {
      const line = off => { c.beginPath(); pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, x = X(p.x - (b.z - a.z) / l * off), y = Z(p.z + (b.x - a.x) / l * off); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
      c.lineCap = c.lineJoin = 'round'; c.lineWidth = 5.4 * ppm; c.strokeStyle = 'rgba(150,118,78,.85)'; line(0);
      for (let i = 0; i < pts.length * 16; i++) { const p = pick(pts), o = rnd(-1, 1), a = rnd(0, 6.3), q = Math.sign(o) * Math.abs(o) ** .8 * 4.4; dab(X(p.x + Math.cos(a) * q), Z(p.z + Math.sin(a) * q), rnd(.7, 2) * ppm, pick(['154,122,82', '172,140,96', '138,106,70', '184,152,108']), rnd(.25, .55)); }
      c.lineWidth = .7 * ppm; c.strokeStyle = 'rgba(80,60,35,.45)'; for (const off of [-1.3, 1.3]) line(off);
    }
    for (let i = 0; i < 170; i++) { const a = rnd(0, 6.3), q = Math.sqrt(Math.random()) * 4.6; dab(X(OVERLOOK.x - .8 + Math.cos(a) * q), Z(OVERLOOK.z + Math.sin(a) * q), rnd(.7, 1.8) * ppm, pick(['154,122,82', '138,106,70', '120,92,60', '172,140,96']), rnd(.25, .5)); } // the overlook, trodden bare
    // puddles on the road
    for (let i = 0; i < 14; i++) { const p = SAMPLES[(Math.random() * SAMPLES.length) | 0]; const x = X(p.x + rnd(-3, 3)), y = Z(p.z + rnd(-3, 3)); for (let k = 0; k < 5; k++) dab(x + rnd(-8, 8), y + rnd(-6, 6), rnd(5, 13), '64,50,36', .5); }
    // creek bed: wet mud and stones
    c.strokeStyle = '#5a4a30'; c.lineWidth = 10 * ppm; c.beginPath(); for (let z = z0; z <= z1; z += 4) { z === z0 ? c.moveTo(X(creekX(z)), Z(z)) : c.lineTo(X(creekX(z)), Z(z)); } c.stroke();
    c.strokeStyle = '#4a5a50'; c.lineWidth = 5 * ppm; c.stroke();
    // picnic ground: mown lawn and a gravel lot
    c.fillStyle = 'rgba(120,160,70,.55)'; c.beginPath(); c.arc(X(PICNIC.x), Z(PICNIC.z), 20 * ppm, 0, 7); c.fill();
    c.fillStyle = '#9a9488'; c.fillRect(X(PICNIC.x - 6), Z(PICNIC.z + 10), 26 * ppm, 10 * ppm); speckle(c, W, H, 0, []);
    // the campground: a needle-strewn clearing, a gravel loop past the sites, a lane in from the stage road
    c.fillStyle = 'rgba(120,96,60,.45)'; c.beginPath(); c.arc(X(CAMP.x), Z(CAMP.z), 19 * ppm, 0, 7); c.fill();
    for (let i = 0; i < 2500; i++) { const a = rnd(0, 6.3), r = Math.sqrt(Math.random()) * 19; c.fillStyle = pick(['#8a5a30', '#6a4a28', '#a07040', '#5a6a30']); c.fillRect(X(CAMP.x + Math.cos(a) * r), Z(CAMP.z + Math.sin(a) * r), 3, 1.5); } // pine needles
    c.strokeStyle = 'rgba(150,135,110,.85)'; c.lineWidth = 3.6 * ppm; c.beginPath(); c.arc(X(CAMP.x), Z(CAMP.z), 6.2 * ppm, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(X(CAMP.x - 4), Z(CAMP.z - 6)); c.lineTo(X(CAMP.x - 4), Z(CAMP.z - 21)); c.quadraticCurveTo(X(CAMP.x - 4), Z(CAMP.z - 32), X(CAMP.x - 8), Z(-62)); c.stroke();
    for (const a of [-2.2, -1.2, -.2, .8, 1.8, 2.8]) { c.fillStyle = 'rgba(140,110,75,.8)'; c.beginPath(); c.ellipse(X(CAMP.x + Math.cos(a) * 11.5), Z(CAMP.z + Math.sin(a) * 11.5), 3.6 * ppm, 3.6 * ppm, 0, 0, 7); c.fill(); } // tent pads
    // farmyard dirt
    c.fillStyle = 'rgba(140,110,70,.8)'; c.beginPath(); c.ellipse(X(FARM.x), Z(FARM.z), 22 * ppm, 16 * ppm, 0, 0, 7); c.fill();
  });
}

// sword ferns under the giants: one merged mesh of arching fronds, knee-high (trucks plough through them like grass)
function ferns(g) {
  const geos = [], h = g.heightAt, fr = new THREE.PlaneGeometry(.22, 1, 1, 3); fr.translate(0, .5, 0);
  { const p = fr.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 - y * .8)); p.setZ(i, y * y * .55); } } // taper + arch
  for (let i = 0, n = 0; i < 4000 && n < 520; i++) { const x = rnd(-114, 114), z = rnd(-84, 84); if (!woods(x, z)) continue; const [d] = trackDist(x, z);
    if (d < TRACK_W * .9 || Math.hypot(x - CAMP.x, z - CAMP.z) < 20 || Math.abs(x - creekX(z)) < 5 || Math.hypot(x - START.x, z - START.z) < 18 || offRidge(x, z) < 1) continue;
    const s = rnd(.65, 1.05), k = 7 + (Math.random() * 4 | 0), y = h(x, z);
    for (let j = 0; j < k; j++) { const f = fr.clone(), a = j / k * 6.3 + rnd(-.2, .2);
      f.rotateX(-rnd(.25, .6)); f.scale(s, s * rnd(.8, 1.1), s); f.rotateY(a); f.translate(x, y - .05, z); geos.push(f); }
    n++; }
  if (!geos.length) return; const geo = mergeGeometries(geos); geos.forEach(f => f.dispose());
  const col = new Float32Array(geo.attributes.position.count * 3), cA = new THREE.Color('#2e5222'), cB = new THREE.Color('#5e8a34'), tmp = new THREE.Color();
  for (let i = 0; i < geo.attributes.position.count; i++) { const t = THREE.MathUtils.clamp((geo.attributes.position.getY(i) - h(geo.attributes.position.getX(i), geo.attributes.position.getZ(i))) / .6, 0, 1); tmp.copy(cA).lerp(cB, t); col.set([tmp.r, tmp.g, tmp.b], i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(geo, toon('#fff', { vc: true, side: THREE.DoubleSide })); m.receiveShadow = true; m.userData.ground = true; m.userData.noWear = true; g.add(m);
}
// golden light slanting through the canopy: a few soft additive shafts along the sun's direction
function sunbeams(g) {
  const tex = paint(32, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,220,150,0)'); gr.addColorStop(.35, 'rgba(255,220,150,.9)'); gr.addColorStop(1, 'rgba(255,220,150,0)'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    const sx = c.createLinearGradient(0, 0, w, 0); sx.addColorStop(0, 'rgba(0,0,0,1)'); sx.addColorStop(.5, 'rgba(0,0,0,0)'); sx.addColorStop(1, 'rgba(0,0,0,1)'); c.globalCompositeOperation = 'destination-out'; c.fillStyle = sx; c.fillRect(0, 0, w, h); });
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const dir = V(-.8, .55, -.35).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  for (let i = 0, n = 0; i < 300 && n < 16; i++) { const x = rnd(-110, 110), z = rnd(-80, 80); if (!woods(x, z)) continue;
    const L = rnd(22, 34), m = new THREE.Mesh(new THREE.PlaneGeometry(rnd(2, 4.5), L), mat); m.quaternion.copy(q);
    m.rotateY(rnd(0, 6.3)); m.position.set(x, g.heightAt(x, z), z).addScaledVector(dir, L * .42); m.userData.camThrough = true; m.renderOrder = 5; g.add(m); n++; }
}
// ---------- props ----------
// Pat's note (2026-12-20): bales should look frayed, wear orange twine, and shed a little hay when hit.
// One painted texture (straw grain, cut ends, twine lines) shared by every bale; loose straws stick out of the
// edges as one merged mesh per bale; two orange twine loops wrap round it. A knock sprays straw needles.
const HAY = ['#d8b25a', '#e8c878', '#c09040', '#f0d690', '#b08838'];
function hayTex(g) {
  if (g._hayTex) return g._hayTex;
  g._hayTex = paint(256, 128, (c, w, h) => { c.fillStyle = '#d4ad58'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) { c.strokeStyle = pick(['#c09040', '#e8c878', '#a87a30', '#f2da98', '#8a6a2a']); c.globalAlpha = rnd(.4, 1); c.lineWidth = rnd(.6, 1.6); c.beginPath(); const x0 = rnd(0, w), y0 = rnd(0, h), a = rnd(-.5, .5); c.moveTo(x0, y0); c.lineTo(x0 + Math.cos(a) * rnd(4, 14), y0 + Math.sin(a) * rnd(1, 5)); c.stroke(); }
    c.globalAlpha = 1; for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(90,60,20,.25)'; c.fillRect(rnd(0, w), rnd(0, h), rnd(2, 6), rnd(1, 3)); } // shadowy gaps between flakes
    for (const tx of [.3, .7]) { c.fillStyle = 'rgba(60,40,10,.35)'; c.fillRect(w * tx - 3, 0, 9, h); c.fillStyle = '#e8641a'; c.fillRect(w * tx, 0, 3, h); c.fillStyle = '#ff9a4a'; c.fillRect(w * tx, 0, 1, h); } });
  return g._hayTex;
}
function hayStraws(n, hx, hy, hz) { // loose straws poking out of the faces and edges
  const parts = [];
  for (let i = 0; i < n; i++) {
    const L = rnd(.12, .32), geo = new THREE.BoxGeometry(.012, .012, L); geo.translate(0, 0, L / 2);
    const face = Math.floor(rnd(0, 6)), p = V(rnd(-hx, hx), rnd(-hy, hy), rnd(-hz, hz)), n3 = V(0, 0, 0);
    if (face === 0) { p.x = hx; n3.x = 1; } else if (face === 1) { p.x = -hx; n3.x = -1; } else if (face === 2) { p.y = hy; n3.y = 1; } else if (face === 3) { p.y = -hy * .6; n3.x = rnd(-1, 1); n3.y = -.2; } else if (face === 4) { p.z = hz; n3.z = 1; } else { p.z = -hz; n3.z = -1; }
    n3.add(V(rnd(-.7, .7), rnd(-.3, .6), rnd(-.7, .7))).normalize();
    const m = new THREE.Matrix4().lookAt(V(0, 0, 0), n3, Math.abs(n3.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)); m.setPosition(p); geo.applyMatrix4(m);
    const col = new THREE.Color(pick(HAY)), cnt = geo.attributes.position.count, arr = new Float32Array(cnt * 3); for (let k = 0; k < cnt; k++) col.toArray(arr, k * 3); geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(geo);
  }
  return mergeGeometries(parts);
}
function hayBale(g, x, z, yaw = 0, y0 = 0) {
  const grp = new THREE.Group();
  // a little lumpy, not a perfect box: corners pulled in, faces bulged
  const geo = new Box(1.4, .7, .8, 6, 3, 3), pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const px = pa.getX(i), py = pa.getY(i), pz = pa.getZ(i), cx = Math.abs(px) / .7, cy = Math.abs(py) / .35, cz = Math.abs(pz) / .4;
    const k = 1 - .05 * cx * cy * cz + .025 * Math.sin(px * 9 + pz * 7); pa.setXYZ(i, px * (1 + rnd(-.01, .02)) * k, py * k, pz * k); }
  geo.computeVertexNormals();
  const m = deformable(new THREE.Mesh(geo, toon('#fff', { map: hayTex(g), vc: true }))); m.castShadow = true; grp.add(m);
  const straws = new THREE.Mesh(hayStraws(26, .7, .35, .4), g._strawMat || (g._strawMat = toon('#fff', { vc: true }))); grp.add(straws);
  const twine = g._twineMat || (g._twineMat = toon('#e8641a'));
  for (const tx of [-.28, .28]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 4, 4, Math.PI * 2).rotateY(Math.PI / 2).rotateX(Math.PI / 4), twine); loop.scale.set(1, .37 * 1.415, .42 * 1.415); loop.position.x = tx; grp.add(loop); }
  grp.rotation.y = yaw;
  const b = new CANNON.Body({ mass: 45, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.7, .35, .4))); b.position.set(x, .36 + y0, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  const spray = (at, n, sp) => { for (let i = 0; i < n; i++) g.fx.chip(at, V(rnd(-sp, sp), rnd(1, 2.5) + sp * .4, rnd(-sp, sp)), pick(HAY), { needle: true, flutter: 1.4, size: rnd(.7, 1.2), life: rnd(2, 4) }); };
  let last = -9;
  return new Breakable(g, { obj: grp, body: b, deform: [m], hp: 30, name: 'Hay bale', points: 15, size: .8, burn: true, burnTime: 18, mat: 'hay',
    onHit(sev, at) { if (g.time - last < .2) return; last = g.time; spray(at || grp.position, Math.min(22, 5 + sev * 12), 1.5 + sev * 2); g.fx.emit('dust', at || grp.position, { vel: V(0, 1, 0), size: .4, grow: 1.2, life: 1, tint: '#e0c070' }); },
    onBreak() { spray(grp.position.clone().add(V(0, .4, 0)), 40, 3.5); for (let i = 0; i < 24; i++) g.fx.emit('dust', grp.position.clone().add(V(0, .4, 0)), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .5, grow: 1.5, life: 1.4, tint: '#e0c070' }); } });
}
function roundBale(g, x, z, yaw = 0) {
  const t = paint(256, 64, (c, w, h) => { c.fillStyle = '#c8a050'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.strokeStyle = pick(['#b08838', '#e0c070', '#987028']); c.beginPath(); const x0 = rnd(0, w), y0 = rnd(0, h); c.moveTo(x0, y0); c.lineTo(x0 + rnd(-10, 10), y0 + rnd(-1, 1)); c.stroke(); } });
  const end = paint(128, 128, (c, w, h) => { c.fillStyle = '#c8a050'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,80,30,.6)'; for (let r = 4; r < 64; r += 5) { c.beginPath(); c.arc(64, 64, r, 0, 7); c.stroke(); } });
  const grp = new THREE.Group(); const em = toon('#fff', { map: end }), sm = toon('#fff', { map: t });
  const m = new THREE.Mesh(new Cyl(.8, .8, 1.3, 20).rotateZ(Math.PI / 2), [sm, em, em]); m.castShadow = true; addOutline(m, .02); grp.add(m); grp.rotation.y = yaw;
  const b = new CANNON.Body({ mass: 220, material: g.mats.prop, angularDamping: .1 }); b.addShape(new CANNON.Cylinder(.8, .8, 1.3, 12), new CANNON.Vec3(), new CANNON.Quaternion().setFromEuler(0, 0, Math.PI / 2)); b.position.set(x, .8, z); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Round bale', points: 30, size: 1.2, burn: true, burnTime: 25, fireSize: 1.3 });
}
function pine(g, x, z, s = 1, breakable = true) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const dark = toon(pick(['#2a4626', '#30502c', '#26401f']), { vc: true, leafy: 'pine' }), trunkM = toon('#7a3e26');
  const trunk = new THREE.Mesh(new Cyl(.18 * s, .28 * s, 3 * s, 7), trunkM); trunk.position.y = 1.5 * s; grp.add(trunk);
  for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(pineTier((2.2 - k * .55) * s, 2.6 * s), dark); c.position.y = (2.8 + k * 1.5) * s; c.rotation.y = rnd(0, 3); c.castShadow = true; addOutline(c, .03); grp.add(c); }
  trunk.castShadow = true;
  if (!breakable) { g.add(grp); g.solid(null, [[.22 * s, 1.5 * s, .22 * s, V(0, 1.5 * s, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'pine' } }); return grp; } // deep-forest trunk: welded scenery, but solid
  return topple(g, grp, .3 * s, 2.5 * s, .3 * s, { name: 'Pine tree', points: 60, release: { mass: 300 * s }, onRelease() { sfx.treeFall(grp.position, Math.min(1.3, s)); for (let i = 0; i < 16; i++) g.fx.emit('dust', grp.position.clone().add(V(0, 4 * s, 0)), { vel: V(rnd(-2, 2), rnd(-1, 1), rnd(-2, 2)), size: .5, grow: 1, life: 1.5, tint: '#4a6a30' }); } });
}
// what else grows in a redwood wood: red alder down by the creek, bigleaf maple in the open, vine maple under the giants
function understorey(g, x, z) {
  const wet = Math.abs(x - creekX(z)) < 26, kind = wet ? pick(['alder', 'alder', 'bigleaf']) : woods(x, z) ? pick(['jmaple.vine', 'jmaple.vine', 'alder', 'bigleaf']) : pick(['bigleaf', 'bigleaf', 'alder']);
  return plantTree(g, kind, x, z, rnd(.85, 1.2), 0, { name: { alder: 'Alder', bigleaf: 'Bigleaf maple' }[kind] || 'Vine maple', points: 60, mass: 300, box: .3 });
}
// an old-growth redwood: a fluted red-brown column with a flared foot, bare for half its height, then a narrow
// crown of drooping sprays. Welded scenery with a solid trunk (the saw throws pine chips).
function barkTex(g) {
  if (g._bark) return g._bark;
  const t = paint(64, 256, (c, w, h) => { c.fillStyle = '#8a4a2c'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) { const x = rnd(0, w), ww = rnd(1, 4); c.fillStyle = pick(['#5e2e1a', '#a45c36', '#6e3820', '#b06a40', '#4a2414']); c.fillRect(x, 0, ww, h); }
    for (let i = 0; i < 200; i++) { c.fillStyle = pick(['rgba(40,20,10,.4)', 'rgba(190,120,80,.3)']); c.fillRect(rnd(0, w), rnd(0, h), rnd(1, 3), rnd(6, 30)); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return (g._bark = t);
}
function redwood(g, x, z, s = 1) {
  const grp = new THREE.Group(); grp.position.set(x, -.3, z); grp.rotation.y = rnd(0, 6.3);
  const H = rnd(22, 30) * s, r0 = rnd(.75, 1) * s, bark = toon('#fff', { map: barkTex(g) });
  const tg = new THREE.CylinderGeometry(r0 * .38, r0, H, 11, 6, true), pa = tg.attributes.position;
  for (let i = 0; i < pa.count; i++) { const px = pa.getX(i), py = pa.getY(i), pz = pa.getZ(i), a = Math.atan2(pz, px), t = (py + H / 2) / H;
    const k = 1 + .09 * Math.sin(a * 7) + .55 * Math.exp(-t * 18) * (1 + .3 * Math.sin(a * 3)); pa.setX(i, px * k); pa.setZ(i, pz * k); } // flutes, buttress flare
  tg.computeVertexNormals(); const trunk = new THREE.Mesh(tg, bark); trunk.position.y = H / 2; trunk.castShadow = true; grp.add(trunk);
  const greens = ['#2c4624', '#35522a', '#283f20', '#3a5a2e'], c0 = H * rnd(.42, .55);
  for (let k = 0, y = c0; y < H + 1.5 * s; k++, y += rnd(2.2, 3.2) * s) { const t = (y - c0) / (H - c0), r = (2.8 - 2.1 * t) * s * rnd(.75, 1.2);
    const tier = new THREE.Mesh(pineTier(Math.max(.7 * s, r), 1.9 * s), toon(pick(greens), { vc: true, leafy: 'pine' })); tier.position.set(rnd(-.4, .4) * s, y, rnd(-.4, .4) * s); tier.rotation.y = rnd(0, 3); tier.castShadow = true; grp.add(tier); }
  g.add(grp); g.solid(null, [[r0 * .85, 3, r0 * .85, V(0, 3, 0)]], { pos: grp.position, quat: grp.quaternion, userData: { mat: 'pine' } });
  return grp;
}
// a fallen giant, half sunk in the needles: mossy on top, a root plate at one end. Low enough to bump over from any side
// (it used to be knee-high and solid, and hung trucks up by the belly); the root plate breaks off if you clip it.
function fallenLog(g, x, z, yaw, s = 1) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw; const L = rnd(7, 11) * s, r = rnd(.45, .65) * s, h = Math.min(.48, r), cy = h - r; // h: how much of it shows
  const log = new THREE.Mesh(new Cyl(r * .85, r, L, 10).rotateZ(Math.PI / 2), toon('#fff', { map: barkTex(g) })); log.position.y = cy; log.castShadow = true; grp.add(log);
  const moss = new THREE.Mesh(new Cyl(r * 1.02, r * 1.04, L * .8, 10, 1, true, -.9, 1.8).rotateZ(Math.PI / 2), toon('#4e6e30')); moss.position.y = cy; grp.add(moss);
  const root = new THREE.Mesh(new THREE.CylinderGeometry(r * 2.2, r * 1.6, .5, 9).rotateZ(Math.PI / 2), toon('#5a3a26')); root.position.set(L / 2, r * .6, 0); root.castShadow = true; grp.add(root);
  g.add(grp); bump(g, x, z, { len: L, r: r + .7, h, yaw, mat: 'pine' });
  P.snapOff(g, [root], { x: x + Math.cos(yaw) * L / 2, z: z - Math.sin(yaw) * L / 2, r: r * 1.6, name: 'Root plate', points: 15, mass: 25, keep: .93 });
}
function splitRail(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, .55, z); grp.rotation.y = yaw; const wood = toon('#8a6a48');
  for (const y of [-.1, .3]) { const r = new THREE.Mesh(new Box(3.6, .14, .12), wood); r.position.y = y; r.rotation.z = rnd(-.03, .03); grp.add(r); }
  for (const px of [-1.75, 1.75]) { const p = new THREE.Mesh(new Box(.16, 1.2, .16), wood); p.position.x = px; grp.add(p); }
  grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 30, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.8, .55, .12))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Fence', points: 10, size: 1 });
}
function portaJohn(g, x, z, yaw, n) {
  const t = paint(128, 256, (c, w, h) => { c.fillStyle = pick(['#2f6fb0', '#2f8a4a', '#d8d4c8']); c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(10, 20, w - 20, 40); words(c, 'MUDLICK', w / 2, 32, 16, '#2a2a2a'); words(c, 'SANITATION', w / 2, 50, 11, '#2a2a2a', null, 'Rubik, Arial', 800); c.fillStyle = '#c4161c'; c.fillRect(w * .65, h * .5, 22, 10); words(c, n % 3 ? 'VACANT' : 'OCCUPIED', w * .5, h * .9, 12, '#fff', null, 'Rubik, Arial', 800); grime(c, w, h, 300, .2); });
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const box = new THREE.Mesh(new Box(1.2, 2.3, 1.2), [toon('#ddd'), toon('#ddd'), toon('#eee'), toon('#ddd'), toon('#fff', { map: t }), toon('#ddd')]); box.position.y = 1.15; addOutline(box, .02); box.castShadow = true;
  const roof = new THREE.Mesh(new Cyl(.7, .7, .2, 16), toon('#eee')); roof.position.y = 2.4; grp.add(box, roof);
  const b = new CANNON.Body({ mass: 90, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, 1.15, .6)), new CANNON.Vec3(0, 1.15, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Porta-john', points: n % 3 ? 40 : 250, size: 1, centerOff: V(0, 1, 0) });
}
function grill(g, x, z) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); const blk = toon('#222');
  const bowl = new THREE.Mesh(new Ball(.4, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), blk); bowl.position.y = 1; const lid = new THREE.Mesh(new Ball(.4, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), blk); lid.position.y = 1.02;
  for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new Cyl(.025, .025, 1), toon('#555')); const a = k / 3 * Math.PI * 2; l.position.set(Math.cos(a) * .25, .5, Math.sin(a) * .25); l.rotation.set(Math.sin(a) * .25, 0, -Math.cos(a) * .25); grp.add(l); }
  grp.add(bowl, lid);
  const b = new CANNON.Body({ mass: 18, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.4, .7, .4)), new CANNON.Vec3(0, .7, 0)); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 20, name: 'Grill', points: 30, size: .6, burn: true, burnTime: 8, fireOff: V(0, 1.1, 0), centerOff: V(0, .7, 0) });
}
function chevronSign(g, x, z, yaw, left) {
  const t = paint(256, 128, (c, w, h) => { c.fillStyle = '#ffd21a'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; for (let k = 0; k < 3; k++) { const x0 = 30 + k * 70; c.beginPath(); if (left) { c.moveTo(x0 + 50, 14); c.lineTo(x0, h / 2); c.lineTo(x0 + 50, h - 14); c.lineTo(x0 + 70, h - 14); c.lineTo(x0 + 22, h / 2); c.lineTo(x0 + 70, 14); } else { c.moveTo(x0, 14); c.lineTo(x0 + 50, h / 2); c.lineTo(x0, h - 14); c.lineTo(x0 + 20, h - 14); c.lineTo(x0 + 70, h / 2); c.lineTo(x0 + 20, 14); } c.fill(); } });
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const board = new THREE.Mesh(new Box(2, 1, .06), [toon('#333'), toon('#333'), toon('#333'), toon('#333'), toon('#fff', { map: t }), toon('#444')]); board.position.y = 1.3;
  for (const px of [-.8, .8]) { const p = new THREE.Mesh(new Box(.1, 1.3, .1), toon('#7a5a3a')); p.position.set(px, .65, -.05); grp.add(p); }
  grp.add(board); grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 15, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1, .9, .1)), new CANNON.Vec3(0, .9, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Corner sign', points: 20, size: .8, centerOff: V(0, 1, 0), mat: 'wood', fragile: 5, onBreak: br => P.shatterWood(g, br, br.fragileV) }); // a slow nudge shoves it; at speed it splinters
}
// The ridge road's signs, all painted on one sheet: which quarter of it a board shows is in its corners' uv
const RIDGE_SIGNS = [['RIDGE ROAD', 'NOT ON THE MAP. NOT ON PURPOSE.'], ['RIDGE ROAD', 'LAST CHANCE FOR FLAT GROUND'], ['CAMP: ONE SECOND', 'KNOCK BEFORE LANDING'], ['PICNIC AREA', 'DELIVERIES FROM ABOVE ONLY']];
function ridgeSign(g, x, z, yaw, n) {
  const t = g._ridgeSigns ??= paint(1024, 512, (c, w, h) => RIDGE_SIGNS.forEach(([a, b], i) => { const x0 = (i % 2) * w / 2, y0 = (i >> 1) * h / 2; c.fillStyle = '#5a3a22'; c.fillRect(x0, y0, w / 2, h / 2); c.strokeStyle = '#e8d8a8'; c.lineWidth = 8; c.strokeRect(x0 + 14, y0 + 14, w / 2 - 28, h / 2 - 28);
    words(c, a, x0 + w / 4, y0 + h * .2, 42, '#ffe9b0'); words(c, b, x0 + w / 4, y0 + h * .36, 22, '#f4e4b8', null, 'Rubik, Arial', 800); }));
  const M = g._ridgeSignMats ??= { face: toon('#fff', { map: t }), wood: toon('#6a4a2e') };
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const face = new THREE.PlaneGeometry(2.4, 1.2), uv = face.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, (uv.getX(i) + n % 2) / 2, (uv.getY(i) + 1 - (n >> 1)) / 2);
  const f = new THREE.Mesh(face, M.face); f.position.set(0, 1.7, .045); const board = new THREE.Mesh(new Box(2.44, 1.24, .08), M.wood); board.position.y = 1.7; board.castShadow = true; grp.add(f, board);
  for (const px of [-.9, .9]) { const p = new THREE.Mesh(new Box(.12, 1.6, .12), M.wood); p.position.set(px, .7, -.06); p.castShadow = true; grp.add(p); }
  const b = new CANNON.Body({ mass: 15, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.2, 1.15, .1)), new CANNON.Vec3(0, 1.15, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Trail sign', points: 20, size: .8, centerOff: V(0, 1.2, 0), mat: 'wood', fragile: 5, onBreak: br => P.shatterWood(g, br, br.fragileV) });
}
function canopy(g, x, z, yaw, col, label) {
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(512, 96, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); words(c, label, w / 2, h / 2, 40, '#fff', 'rgba(0,0,0,.4)'); for (let k = 0; k < 12; k++) { c.fillStyle = '#fff'; c.beginPath(); c.arc(k * 44 + 22, h, 22, Math.PI, 0); c.fill(); } });
  const top = new THREE.Mesh(new Cone(2.4, .9, 4, 1, true), toon(col, { side: THREE.DoubleSide })); top.rotation.y = Math.PI / 4; top.position.y = 2.7;
  const val = new THREE.Mesh(new Box(3.4, .35, 3.4), [0, 1, 2, 3, 4, 5].map(i => i === 2 || i === 3 ? toon(col) : toon('#fff', { map: t }))); val.position.y = 2.2;
  for (const [px, pz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) { const l = new THREE.Mesh(new Cyl(.04, .04, 2.2), chrome()); l.position.set(px, 1.1, pz); grp.add(l); }
  const table = new THREE.Mesh(new Box(2, .06, .8), toon('#f4f0e6')); table.position.y = .8; grp.add(top, val, table); grp.traverse(m => m.isMesh && (m.castShadow = true));
  const b = new CANNON.Body({ mass: 40, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.7, .2, 1.7)), new CANNON.Vec3(0, 2.3, 0)); b.addShape(new CANNON.Box(new CANNON.Vec3(1, .4, .4)), new CANNON.Vec3(0, .5, 0));
  b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 1e9, name: 'Pop-up tent', points: 50, size: 1.6, centerOff: V(0, 1.5, 0) });
}
// Pat's note (2026-12-20): the windmill should go over "in a clumsy way". It stands until a truck rams a leg, then:
// a slow lean, a leg buckles with a lurch and a twist, the rotor races in the wind, and it only really goes once the top
// weight takes over (gravity torque about the foot, the body's origin), landing in a cloud of dust with a groan
function windmillTopple(g, wm) {
  const br = topple(g, wm, 1, 6, 1, { name: 'Windmill', points: 400, mat: 'metal', ownCentre: true, release: { mass: 700 }, centerOff: V(0, 4, 0), onRelease() {
    const b = br.body; b.velocity.scale(.3, b.velocity); b.angularVelocity.scale(.35, b.angularVelocity); b.angularDamping = .1; b.linearDamping = .05;
    // the weight is up top: move the body's centre to half height (it was at the foot, where nothing tips it)
    const lift = b.quaternion.vmult(new CANNON.Vec3(0, 6, 0)); b.position.vadd(lift, b.position); b.shapeOffsets[0].set(0, 0, 0); b.updateMassProperties(); b.aabbNeedsUpdate = true;
    for (const c of wm.children) c.position.y -= 6; br.centerOff = V(0, -2, 0);
    sfx.crunch(1.1, wm.position); g.windmillSpin = 5;
    let t = 0, lurched = false, landed = false; const u = new CANNON.Vec3(), up = new CANNON.Vec3(0, 1, 0);
    (g.tickers || (g.tickers = [])).push(dt => {
      if (landed) { g.windmillSpin *= Math.pow(.6, dt); return; }
      t += dt; b.quaternion.vmult(up, u); const tilt = Math.acos(Math.min(1, u.y)); b.wakeUp();
      if (tilt < .3) { b.angularVelocity.x += u.z * dt * 1.2; b.angularVelocity.z -= u.x * dt * 1.2; } // creaks over slowly until a leg goes
      if (!lurched && tilt > .3) { lurched = true; // a leg folds: it drops a little and swings round on what's left
        b.velocity.y -= 1.5; b.angularVelocity.y += rnd(-1.2, 1.2); b.angularVelocity.x *= .5; b.angularVelocity.z *= .5;
        sfx.crunch(1.3, wm.position); g.fx.sparks(V(b.position.x, b.position.y + .5, b.position.z), 18); g.windmillSpin = 9; }
      if (tilt > 1.25 || t > 8) { landed = true; sfx.treeFall(wm.position, 1.3); g.quake?.(V(b.position.x, 0, b.position.z), .5, 30);
        const base = V(b.position.x - u.x * 6, 0, b.position.z - u.z * 6), tip = V(base.x + u.x * 12, 1, base.z + u.z * 12);
        for (let i = 0; i < 30; i++) { const s = rnd(0, 1), at = V(base.x + u.x * 12 * s, .5, base.z + u.z * 12 * s); g.fx.emit('dust', at, { vel: V(rnd(-2, 2), rnd(1, 4), rnd(-2, 2)), size: .8, grow: 2, life: 2.2, tint: '#b89a70' }); }
        g.fx.sparks(tip, 20); }
    });
  } });
  return br;
}
function fuelTank(g, x, z) { // farm diesel tank up on a stand: the farm's own bomb
  const t = paint(256, 128, (c, w, h) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); words(c, 'FARM DIESEL', w / 2, h * .4, 30, '#fff'); words(c, 'NO SMOKING · NO FOOD TRUCKS', w / 2, h * .7, 14, '#ffd84a', null, 'Rubik, Arial', 800); grime(c, w, h, 400, .25); });
  const grp = new THREE.Group(); grp.position.set(x, 0, z);
  const tank = deformable(new THREE.Mesh(new Cyl(.9, .9, 3, 18, 4).rotateZ(Math.PI / 2), toon('#fff', { map: t, vc: true }))); tank.position.y = 2.4; grp.add(tank);
  for (const [px, pz] of [[-1.1, -.6], [1.1, -.6], [-1.1, .6], [1.1, .6]]) { const l = new THREE.Mesh(new Box(.12, 1.6, .12), toon('#555')); l.position.set(px, .8, pz); grp.add(l); }
  const hose = new THREE.Mesh(new THREE.TorusGeometry(.3, .04, 6, 16), toon('#111')); hose.position.set(1.5, 1.2, 0); grp.add(hose);
  return topple(g, grp, 1.5, 1.6, .9, { deform: [tank], hp: 60, name: 'Farm diesel tank', points: 300, burn: true, explosive: 1.6, ramBlast: true, fireOff: V(0, 2.6, 0), centerOff: V(0, 2.2, 0), release: { mass: 900 } });
}

export const rally = {
  id: 'rally', name: 'Mudlick Hollow', place: 'Rally course', surface: 'dirt',
  onWreck(g, truck) { maybeScavenger(g, truck, .1); }, // one wreck in ten, a grizzly, a wolf or a fox comes out of the pines for a look
  blurb: 'A dirt rally stage through redwood country at golden hour. Crest jumps, a creek ford, hay chicanes, a picnic ground, a barn, a windmill and a forest full of trees that fall over. Watch for the crop duster: when red rings show up, it’s about to drop fertilizer on them.',
  mudPits(g) { // three bogs on the course where the low ground never dries out, and the hog wallow behind the farm
    let made = 0;
    for (const t of [.44, .6, .84, .68, .95]) { if (made >= 3) break; const p = at(t), d = tangent(t), rx = rnd(5, 6.5), s = findMudSpot(g, [[p.x, p.z]], rx, rx * .62, 3); if (s) { mudPit(g, s[0], s[1], rx, rx * .62, Math.atan2(d.x, d.z) + Math.PI / 2); made++; } }
    const s = findMudSpot(g, [[FARM.x + 12, FARM.z + 14], [FARM.x - 14, FARM.z + 16], [FARM.x + 16, FARM.z - 12]], 4.5, 3.4, 4); if (s) mudPit(g, s[0], s[1], 4.5, 3.4);
  },
  build(g) {
    const S = g.S;
    S.background = new THREE.Color('#e8b878'); S.fog = new THREE.Fog('#d6b889', 70, 320); // warm forest haze
    sky(g, { top: '#3a6ab8', top2: '#6a9ad0', mid: '#e8b880', bot: '#f6d4a0', ground: '#e8c090', dir: V(-.85, .33, -.37), body: 'sun', bodySize: 52, bodyColor: '#ffe2b0',
      clouds: { n: 30, lit: '#fff4e0', shade: '#d89a80', rim: 'rgba(255,240,210,1)', el: [.05, .5] }, birds: 'geese' });
    g.add(new THREE.HemisphereLight('#c4d8e8', '#7a4a30', .95));
    keyLight(g, '#ffc890', 2.4, V(-.8, .55, -.35), 50);

    const gt = groundTex();
    terrain(g, { x0: -180, x1: 180, z0: -150, z1: 150, es: 4, h: heightFn, map: gt, steep: slopes('rally', '#8a7058', '#4d6428') });
    g.bounds = { x: 118, z: 86 };
    // the solver's friction on a resting contact is some 60 times too strong, so a belly brushing the edge of a lip held the
    // truck there: this level's dirt lets bodywork slide (tyres don't use it, and props keep the grip they had)
    const dirt = new CANNON.Material('dirt'), cms = g.W.contactmaterials.filter(c => c.materials.includes(g.mats.ground));
    for (const c of cms) { const o = c.materials.find(m => m !== g.mats.ground) || g.mats.ground; g.W.addContactMaterial(new CANNON.ContactMaterial(dirt, o, { friction: o === g.mats.chassis ? .02 : c.friction, restitution: c.restitution, contactEquationStiffness: c.contactEquationStiffness, contactEquationRelaxation: c.contactEquationRelaxation })); }
    g.terrainBody.material = dirt;

    // water in the creek, plus a wooden bridge to cut across
    // (waterkit.js: clear over the stones, flowing south to north, foam where it runs shallow over the bed)
    const cDepth = bedTexture({ bed: bedAt, y: (x, z) => creekY(z), rect: [56, -282, 94, 282], res: 96, max: 2.5 });
    const water = new THREE.Mesh(new THREE.PlaneGeometry(15, 560, 3, 140).rotateX(-Math.PI / 2), waterMaterial({ deep: '#1e4a4a', shallow: '#6a8a6a', depth: cDepth, scale: 1.6, strength: 1.2, flow: [0, .9], foam: .3, alpha: [.2, .9], clarity: .9 }));
    { const p = water.geometry.attributes.position; for (let i = 0; i < p.count; i++) { p.setX(i, p.getX(i) + creekX(p.getZ(i))); p.setY(i, creekY(p.getZ(i))); } water.geometry.computeVertexNormals(); } water.renderOrder = 1; g.add(water);
    g.creek = { y: creekY }; g.waterFlow = [0, .9];
    g.addWater({ mesh: water, y: (x, z) => creekY(z), test: (x, z) => Math.abs(x - creekX(z)) < 7 && heightFn(x, z) < creekY(z), envAt: V(creekX(0), 2.5, 0) });

    // real puddles on the flatter stretches of road: brown water, a rooster tail off every tire
    for (let i = 0, made = 0; i < 80 && made < 12; i++) {
      const k = (Math.random() * SAMPLES.length) | 0, p = SAMPLES[k], q = SAMPLES[(k + 2) % SAMPLES.length], yaw = Math.atan2(q.x - p.x, q.z - p.z) + Math.PI / 2;
      const x = p.x + rnd(-2.5, 2.5), z = p.z + rnd(-2.5, 2.5), rx = rnd(2, 3.4), h0 = g.heightAt(x, z);
      if ([[rx, 0], [-rx, 0], [0, rx], [0, -rx]].some(([dx, dz]) => Math.abs(g.heightAt(x + dx, z + dz) - h0) > .2)) continue;
      if (g.puddles && g.inPuddle(x, z)) continue;
      P.puddle(g, x, z, rx, rx * .6, yaw, '#5a4128'); made++;
    }
    // spawns and pickups follow the course
    g.spawns = [.035, .14, .27, .4, .52, .64, .77, .9].map(t => { const p = at(t), d = tangent(t); return { pos: p, yaw: Math.atan2(d.x, d.z) }; });
    g.spawn = { pos: g.spawns[0].pos.clone().setY(2), yaw: g.spawns[0].yaw };
    const pk = (kind, x, z) => ({ kind, pos: V(x, g.heightAt(x, z), z) });
    g.pickupSpots = [pk('oil', PICNIC.x + 6, PICNIC.z), pk('oil', FARM.x - 12, FARM.z - 4), pk('oil', at(.47).x, at(.47).z), pk('oil', at(.95).x, at(.95).z),
      pk('ammo', at(.2).x, at(.2).z), pk('ammo', -22, 4), pk('java', LIPS[0].to[0] - 9, LIPS[0].to[1] + .7), // up on the ridge: ammo at the top, espresso on the run-up to the big lip
      pk('ammo', 50, -20), pk('ammo', -90, 70)];

    campfire(g, OVERLOOK.x + .4, OVERLOOK.z + 1.7, { stump: false }); // (finds its own height) the logs scatter, and the stones are a bump under the wheels:
    bump(g, OVERLOOK.x + .4, OVERLOOK.z + 1.7, { r: 1.1, h: .22 }).position.y += g.heightAt(OVERLOOK.x + .4, OVERLOOK.z + 1.7);
    beehives(g, FARM.x + 12, FARM.z + 18, 0); // (finds its own height)
    onGround(g, () => {
      // ===== START / FINISH =====
      const s0 = at(.02), d0 = tangent(.02), yaw0 = Math.atan2(d0.x, d0.z);
      const gantry = new THREE.Group(); gantry.position.copy(s0); gantry.rotation.y = yaw0; g.add(gantry); gantry.updateMatrixWorld();
      const banner = paint(1024, 192, (c, w, h) => { for (let k = 0; k < 32; k++) for (let r = 0; r < 2; r++) { c.fillStyle = (k + r) % 2 ? '#111' : '#fff'; c.fillRect(k * 32, r * 20, 32, 20); c.fillRect(k * 32, h - 40 + r * 20, 32, 20); } c.fillStyle = '#c4161c'; c.fillRect(0, 40, w, h - 80); words(c, 'MUDLICK HOLLOW RALLY', w / 2, 82, 60, '#ffd21a', '#111'); words(c, 'STAGE 4 · SPONSORED BY MUDLICK FEED & TIRE', w / 2, 128, 24, '#fff', null, 'Rubik, Arial', 800); });
      const bn = new THREE.Mesh(new Box(17, 2.4, .2), [toon('#333'), toon('#333'), toon('#333'), toon('#333'), toon('#fff', { map: banner }), toon('#fff', { map: banner })]); bn.position.y = 6.4; addOutline(bn, .03); gantry.add(bn);
      for (const s of [-1, 1]) { const tw = new THREE.Mesh(new Box(.6, 7.6, .6), toon('#c8ccd2')); tw.position.set(s * 8.2, 3.8, 0); addOutline(tw, .02); gantry.add(tw); g.solid(null, [[.3, 3.8, .3]], { pos: gantry.localToWorld(V(s * 8.2, 3.8, 0)).setY(3.8), quat: new THREE.Quaternion() }); }
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const p = s0.clone().add(V(d0.z * s * (8 + k * 1.2), 0, -d0.x * s * (8 + k * 1.2))); P.tireStack(g, p.x, p.z, 3); }
      // kicker ramp just after the start; a story stop that's about jumping sets four more out round the loop (story.js `air`)
      const jumpy = g.rules.story?.goals.some(o => o.kind === 'air'); g.jumps = [];
      for (const t of jumpy ? [.06, .225, .445, .6, .87] : [.06]) { const p = at(t), d = tangent(t); rampAt(g, p.x, 0, p.z, Math.atan2(d.x, d.z), 7, 6, 1.6, surf('boards', 1, 2), { sides: toon('#6a4a2a') }); g.jumps.push({ x: p.x, z: p.z, dir: d }); }
      // ===== hay chicanes and tyre walls on the corners =====
      for (const t of [.17, .5, .72]) { const p = at(t), d = tangent(t), n = V(d.z, 0, -d.x); for (let k = -1; k <= 1; k++) { const side = k * 4.2; hayBale(g, p.x + n.x * side + d.x * k * 3, p.z + n.z * side + d.z * k * 3, Math.atan2(d.x, d.z) + Math.PI / 2); hayBale(g, p.x + n.x * side + d.x * k * 3, p.z + n.z * side + d.z * k * 3, Math.atan2(d.x, d.z) + Math.PI / 2 + .08, .72); } }
      for (let i = 0; i < LOOP.length; i++) {
        const t = i / LOOP.length + .005, p = at(t), d = tangent(t), d2 = tangent(t + .03), turn = d.x * d2.z - d.z * d2.x, n = V(d.z, 0, -d.x).multiplyScalar(turn > 0 ? 1 : -1);
        for (let k = -2; k <= 2; k++) { const q = p.clone().addScaledVector(n, TRACK_W * .62).addScaledVector(d, k * 1.4); P.tireStack(g, q.x, q.z, 2); }
        const sp = p.clone().addScaledVector(n, TRACK_W * .62 + 2).addScaledVector(d, -9); chevronSign(g, sp.x, sp.z, Math.atan2(-n.x, -n.z), turn < 0);
      }
      // ===== THE RIDGE ROAD ===== (the ground is in heightFn; these are the signs at both ends and by the lips)
      for (const [x, z, yaw, n] of [[-97, -26, -1.9, 0], [-15, 34, .25, 1]]) ridgeSign(g, x, z, yaw, n);
      LIPS.forEach((l, i) => ridgeSign(g, l.to[0] - l.dx * 3 + l.dz * 4.6, l.to[1] - l.dz * 3 - l.dx * 4.6, l.yaw + Math.PI, 2 + i));
      picnicTable(g, OVERLOOK.x + .2, OVERLOOK.z - 1.9, .15);
      // ===== PICNIC GROUND =====
      const pv = new THREE.Group(); pv.position.copy(PICNIC); g.add(pv); const woodM = toon('#7a5434'), roofM = surf('shakes', 4, 1.5, '#5f8496');
      for (let i = 0; i < 6; i++) { const px = -6 + (i % 3) * 6, pz = i < 3 ? -3.5 : 3.5; const post = new THREE.Mesh(new Box(.35, 3.2, .35), woodM); post.position.set(px, 1.6, pz); post.castShadow = true; pv.add(post); g.solid(null, [[.18, 1.6, .18]], { pos: V(PICNIC.x + px, 1.6, PICNIC.z + pz), quat: new THREE.Quaternion() }); }
      for (const s of [-1, 1]) { const r = new THREE.Mesh(new Box(15, .2, 5.2), roofM); r.position.set(0, 3.8, s * 2.3); r.rotation.x = s * .38; r.castShadow = true; addOutline(r, .03); pv.add(r); }
      const ps = paint(512, 96, (c, w, h) => { c.fillStyle = '#5a3a22'; c.fillRect(0, 0, w, h); words(c, 'MUDLICK HOLLOW PICNIC GROUND', w / 2, h * .42, 30, '#f4e4b8'); words(c, 'EST. 1961 · NO ENGINES PAST THIS POINT', w / 2, h * .78, 16, '#f4e4b8', null, 'Rubik, Arial', 700); });
      const sign = new THREE.Mesh(new Box(5, 1, .12), toon('#fff', { map: ps })); sign.position.set(0, 4.6, 4.7); pv.add(sign);
      for (let i = 0; i < 6; i++) picnicTable(g, PICNIC.x - 5 + (i % 3) * 5, PICNIC.z + (i < 3 ? -1.4 : 1.4), rnd(-.1, .1));
      for (let i = 0; i < 4; i++) picnicTable(g, PICNIC.x + rnd(-16, 16), PICNIC.z + rnd(-16, -8), rnd(0, 3));
      for (const [dx, dz] of [[-10, 6], [9, -9], [12, 8]]) grill(g, PICNIC.x + dx, PICNIC.z + dz);
      for (let i = 0; i < 4; i++) P.trashCan(g, PICNIC.x + rnd(-14, 14), PICNIC.z + rnd(-12, 12));
      for (let i = 0; i < 4; i++) portaJohn(g, PICNIC.x - 18 + i * 1.5, PICNIC.z - 14, Math.PI / 2, i);
      // the Bait & Ice: a shack, a cooler of nightcrawlers, propane out back
      const bait = paint(1024, 256, (c, w, h) => { c.fillStyle = '#6a8a9a'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 24) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, 0, 3, h); } c.fillStyle = '#f4ecd8'; c.fillRect(w * .05, h * .08, w * .9, h * .34); words(c, 'BAIT · ICE · PROPANE · BOILED PEANUTS', w / 2, h * .25, 44, '#c4161c'); c.fillStyle = '#2a2420'; c.fillRect(w * .42, h * .5, w * .16, h * .5); c.fillStyle = '#ffe7a8'; c.fillRect(w * .1, h * .55, w * .22, h * .25); c.fillRect(w * .68, h * .55, w * .22, h * .25); words(c, 'OPEN', w * .21, h * .68, 30, '#c4161c'); words(c, 'LIVE WORMS', w * .79, h * .68, 26, '#2a4a2a'); grime(c, w, h, 1200, .2); });
      dressBlock(block(g, 12, 4, 6, [toon('#6a8a9a'), toon('#6a8a9a'), toon('#5a3a2a'), toon('#333'), toon('#fff', { map: bait }), toon('#6a8a9a')], PICNIC.x + 4, 0, PICNIC.z + 26, 0), { w: 12, h: 4, d: 6, wall: '#6a8a9a', trim: '#e8e0cc' });
      for (let i = 0; i < 5; i++) P.propaneTank(g, PICNIC.x - 3 + i * .8, PICNIC.z + 22.5);
      P.vendingMachine(g, PICNIC.x + 11, PICNIC.z + 23, 0); P.hydrant(g, PICNIC.x + 14, PICNIC.z + 19);
      for (const [dx, dz, y, c] of [[14, 14, .2, '#6a8a4a'], [-2, 15, -.1, '#9aa0a8']]) P.junkCar(g, PICNIC.x + dx, PICNIC.z + dz, y, c, { mix: { suv: 3, wagon: 2, minivan: 2, woody: 1 } }); // campers' cars
      // ===== FARM =====
      const barnF = paint(1024, 640, (c, w, h) => { c.fillStyle = '#9a2a20'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 18) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x, 0, 3, h); } c.strokeStyle = '#f4ecd8'; c.lineWidth = 14; c.strokeRect(w * .3, h * .4, w * .4, h * .6); c.beginPath(); c.moveTo(w * .3, h * .4); c.lineTo(w * .7, h); c.moveTo(w * .7, h * .4); c.lineTo(w * .3, h); c.stroke(); words(c, 'MUDLICK FEED & TIRE', w / 2, h * .2, 64, '#f4ecd8'); words(c, 'SINCE 1948 · WE FIX FLATS', w / 2, h * .31, 30, '#f4ecd8', null, 'Rubik, Arial', 800); grime(c, w, h, 2000, .2); });
      const barnS = paint(512, 256, (c, w, h) => { c.fillStyle = '#9a2a20'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 18) { c.fillStyle = 'rgba(0,0,0,.14)'; c.fillRect(x, 0, 3, h); } grime(c, w, h, 800, .2); });
      const bm = toon('#fff', { map: barnS });
      dressBlock(block(g, 14, 7, 20, [bm, bm, toon('#333'), toon('#333'), toon('#fff', { map: barnF }), bm], FARM.x + 8, 0, FARM.z - 4), { w: 14, h: 7, d: 20, wall: '#f0e8d8', trim: '#f0e8d8', base: '#6a6a6a', cornice: false, parapet: false, units: false, faces: ['+x', '-x'], pil: [.25, .5, .75] });
      { // a gambrel roof: boarded ends under a shell of shakes with a deep overhang
        const line = (k, e) => [[-7 - e, -.35 * e], [-5.1 * k, 3.1 * k], [0, 5 * k], [5.1 * k, 3.1 * k], [7 + e, -.35 * e]], at0 = m => { m.position.set(FARM.x + 8, 7, FARM.z - 4); g.add(m); };
        const ends = new THREE.Shape(); line(1, 0).forEach(([x, y], n) => ends[n ? 'lineTo' : 'moveTo'](x, y)); at0(new THREE.Mesh(new THREE.ExtrudeGeometry(ends, { depth: 19.9, bevelEnabled: false }).translate(0, 0, -9.95), surf('siding', .3, .3, '#b23a2c')));
        const sh = new THREE.Shape(); line(1.06, .7).forEach(([x, y], n) => sh[n ? 'lineTo' : 'moveTo'](x, y)); line(1.005, .62).reverse().forEach(([x, y]) => sh.lineTo(x, y - .06));
        const r = new THREE.Mesh(roofUV(new THREE.ExtrudeGeometry(sh, { depth: 21.4, bevelEnabled: false }).translate(0, 0, -10.7), 'z'), surf('shakes', 1, 1, '#7d7f86')); r.castShadow = true; addOutline(r, .04); at0(r); }
      const silo = new THREE.Mesh(new Cyl(3, 3, 16, 20), surf('iron', 5, 4, '#dfe3e6')); silo.position.set(FARM.x + 20, 8, FARM.z - 10); silo.castShadow = true; addOutline(silo, .04); g.add(silo); g.solid(silo, [[2.6, 8, 2.6]]);
      const dome = new THREE.Mesh(new Ball(3.05, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), toon('#d0d4d8')); dome.position.set(FARM.x + 20, 16, FARM.z - 10); g.add(dome);
      // windmill (its blades turn in update)
      { const wm = new THREE.Group(); wm.position.set(FARM.x - 14, 0, FARM.z - 16); const st = toon('#8a8f96');
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const leg = new THREE.Mesh(new Cyl(.07, .07, 12.4), st); leg.position.set(a * .9, 6, b * .9); leg.rotation.set(-b * .08, 0, a * .08); wm.add(leg); }
        const head = new THREE.Group(); head.position.y = 12.4; head.userData.noBake = true; wm.add(head); const hub = new THREE.Mesh(new Cyl(.25, .25, .4).rotateX(Math.PI / 2), st); head.add(hub);
        const rotor = new THREE.Group(); rotor.userData.noBake = true; head.add(rotor); for (let k = 0; k < 16; k++) { const bl = new THREE.Mesh(new Box(.3, 2.2, .03), toon('#c8ccd2')); bl.userData.noBake = true; const a = k / 16 * Math.PI * 2; bl.position.set(Math.sin(a) * 1.3, Math.cos(a) * 1.3, .25); bl.rotation.z = -a; bl.rotation.y = .4; rotor.add(bl); }
        const tail = new THREE.Mesh(new Box(.05, 1.2, 2), toon('#c4161c')); tail.position.z = -2; head.add(tail); g.windmill = rotor; g.windmillSpin = 1.6;
        windmillTopple(g, wm); }
      fuelTank(g, FARM.x - 4, FARM.z + 10);
      for (const [dx, dz] of [[-20, 4], [-24, 10], [-18, 14], [-28, -2], [-12, 22], [-30, 18]]) roundBale(g, FARM.x + dx, FARM.z + dz, rnd(0, 3));
      for (let i = 0; i < 8; i++) hayBale(g, FARM.x + 2 + (i % 4) * 1.5, FARM.z + 12 + Math.floor(i / 4) * .9, 0);
      for (let i = 0; i < 6; i++) P.oilDrum(g, FARM.x + 16 + (i % 3) * .95, FARM.z + 8 + Math.floor(i / 3) * .95, { kind: pick(['oil', 'fuel', 'water']) });
      P.junkCar(g, FARM.x + 2, FARM.z - 20, 1.2, '#2f5a8a', { type: 'pickup', junk: true }); P.junkCar(g, FARM.x + 24, FARM.z + 4, 2.6, '#8a6a3a', { junk: true });
      for (const [x, z, n] of [[FARM.x + 14, FARM.z + 14, 4], [FARM.x + 15.2, FARM.z + 14, 3]]) P.tireStack(g, x, z, n);
      for (let k = 0; k < 9; k++) splitRail(g, FARM.x - 34 + k * 3.7, FARM.z + 26, 0);
      for (let k = 0; k < 6; k++) splitRail(g, FARM.x - 36, FARM.z + 23 - k * 3.7, Math.PI / 2);
      // mailbox and a sign about cows
      { const grp = new THREE.Group(); grp.position.set(at(.66).x + 9, 0, at(.66).z + 4); const pst = new THREE.Mesh(new Box(.1, 1.1, .1), toon('#6a4a2a')); pst.position.y = .55; const box = new THREE.Mesh(new Cyl(.2, .2, .55, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), toon('#2a4a7a')); box.position.y = 1.15; grp.add(pst, box); topple(g, grp, .1, .6, .1, { name: 'Mailbox', points: 50, release: { mass: 8 }, onRelease() { for (let i = 0; i < 10; i++) g.fx.emit('dust', grp.position.clone().add(V(0, 1.2, 0)), { vel: V(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)), size: .25, grow: 0, life: 3, tint: '#f4f0e6' }); g.say('Federal offense. Probably.'); } }); }
      // ===== THE FOREST =====
      // trees near the road can be knocked down; the deep forest is scenery (welded into a few meshes)
      // solid trunks keep room for a truck between them: the woods are somewhere to weave through, not a fence
      let placed = 0, loose = 0; const trunks = [], room = (x, z, r) => trunks.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > r * r);
      for (let i = 0; i < 1400 && placed < 250; i++) {
        const x = rnd(-112, 112), z = rnd(-84, 84), [d] = trackDist(x, z);
        if (d < TRACK_W * .75 || Math.hypot(x - PICNIC.x, z - PICNIC.z) < 28 || Math.hypot(x - FARM.x, z - FARM.z) < 40 || Math.hypot(x - CAMP.x, z - CAMP.z) < 21 || Math.abs(x - creekX(z)) < 10 || Math.hypot(x - START.x, z - START.z) < 22) continue;
        const rd = offRidge(x, z); if (rd < 4.5 || Math.hypot(x - OVERLOOK.x - 4, z - OVERLOOK.z) < 13) continue; // (and a clear view from the overlook)
        const forest = (x > -20 && z < -10 && x < 60) || (x < -70 && z < 30 && z > -30) || (z > 70) || (x > 90 && z > -10); // where the woods are
        if (!forest && Math.random() > (rd < 26 ? .3 : .12)) continue; // a thicker belt of young trees below the ridge: up there you look over their tops
        const giant = forest && d > TRACK_W * 1.25 && rd > 6 && Math.random() < .8, falls = !giant && (rd < 20 || d < TRACK_W * 2.2 || placed % 2 === 0);
        if (!falls) { if (!room(x, z, 8.5)) continue; trunks.push([x, z]); }
        else if (++loose > 122) continue; // each one that can fall is drawn and simulated by itself: no more of them than before the ridge
        if (giant) redwood(g, x, z, rnd(.8, 1.25)); // the giants
        else if (falls && Math.random() < .62) understorey(g, x, z); else pine(g, x, z, rnd(.8, 1.4), falls); // young redwoods: every one near the course falls, and half the rest
        placed++;
      }
      for (let i = 0, n = 0; i < 600 && n < 7; i++) { const x = rnd(-112, 112), z = rnd(-82, 82), [d] = trackDist(x, z);
        if (!woods(x, z) || d < TRACK_W * 1.4 || Math.hypot(x - CAMP.x, z - CAMP.z) < 24 || Math.abs(x - creekX(z)) < 11 || Math.hypot(x - START.x, z - START.z) < 22 || !room(x, z, 7) || offRidge(x, z) < 8) continue;
        fallenLog(g, x, z, rnd(0, 6.3), rnd(.8, 1.2)); n++; }
      for (let i = 0; i < 11; i++) { const t = Math.random(), p = at(t), d = tangent(t), n = V(d.z, 0, -d.x), s = (Math.random() < .5 ? 1 : -1) * rnd(TRACK_W * .7, TRACK_W * 1.2); P.crate(g, p.x + n.x * s, p.z + n.z * s, { size: pick([.9, 1.1]), kind: pick(['plain', 'plain', 'sauce', 'soda']) }); }
      for (let i = 0; i < 5; i++) canopy(g, at(.02).x + rnd(-14, 14) + 18, at(.02).z + rnd(4, 16), rnd(0, 3), pick(['#c4161c', '#2f6fb0', '#1f9d55', '#e0a72a']), pick(['MUDLICK FEED & TIRE', 'TIMING', 'MARSHALS', 'FRY-COLA', 'MEDIC (MAYBE)']));
    });
    ferns(g); sunbeams(g);
    // the forest and hills past the fence: horizons.js
    cropDuster(g);
  },
  // flowers by the road, big wet leaves by the creek, sorrel under the giants, poppies out in the sun (plants.js)
  plants(g, P) {
    const off = (x, z) => trackDist(x, z)[0] > TRACK_W * .55, deep = (x, z) => woods(x, z) && off(x, z), open = (x, z) => !woods(x, z) && off(x, z), bank = () => { const z = rnd(-84, 84); return [creekX(z) + (Math.random() < .5 ? -1 : 1) * rnd(4.5, 9), z]; };
    P.drift('sorrel', 26, 7, 3, { ok: deep, s: 1.1 }); P.drift('foxglove', 20, 4, 2.6, { ok: off, s: 1.1 }); P.drift('skunkcabbage', 14, 4, 2.4, { at: bank, s: 1.1 }); P.drift('horsetail', 14, 6, 2.4, { at: bank, s: 1.15 });
    P.drift('parsnip', 12, 4, 3, { ok: off }); P.drift('poppy', 16, 9, 3.5, { ok: open, s: 1.15 }); P.drift('lupine', 10, 6, 3, { ok: open });
  },
  update(g, dt) {
    followLight(g);
    if (g.windmill) g.windmill.rotation.z += dt * (g.windmillSpin ?? 1.6);
    // dust behind every truck on the dirt, and spray in the creek
    for (const t of g.trucks) {
      if (!t.dead && t.contacts === 0) for (const l of LIPS) { // off a ridge lip a truck pitches nose down all the way: ease it level, over the drop only, so it lands on its wheels
        const p = t.body.position, [u, w] = lipAt(l, p.x, p.z); if (u < l.L - 1 || u > l.L + 28 || w > 9 || p.y - g.heightAt(p.x, p.z) < 1.4) continue;
        const b = t.body, up = b.quaternion.vmult(new CANNON.Vec3(0, 1, 0)), k = Math.pow(.2, dt); if (up.y < .3) continue; // (already going over: let it)
        b.angularVelocity.x = b.angularVelocity.x * k - up.z * dt * 9; b.angularVelocity.z = b.angularVelocity.z * k + up.x * dt * 9; }
      if (t.dead) continue; const v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < 6) continue;
      const p = t.body.position, gy = g.heightAt(p.x, p.z); if (p.y - gy > 2.2) continue; // airborne
      const inCreek = Math.abs(p.x - creekX(p.z)) < 4.2;
      if (Math.random() < dt * sp * (inCreek ? 3 : 1.1)) {
        const back = t.m.root.localToWorld(V(rnd(-1, 1), -.6, -2.4));
        if (inCreek) { for (let k = 0; k < 3; k++) g.fx.emit('water', back.clone(), { vel: V(rnd(-4, 4) - v.x * .2, rnd(3, 7), rnd(-4, 4) - v.z * .2), size: .4, grow: 1.4, life: 1 }); if (t === g.truck && Math.random() < dt * 8) sfx.splash(back); }
        else g.fx.emit('dust', back, { vel: V(-v.x * .12 + rnd(-1, 1), rnd(.5, 1.8), -v.z * .12 + rnd(-1, 1)), size: .9, grow: 3.5, life: 1.8, tint: '#c8a070' });
      }
    }
  },
};
