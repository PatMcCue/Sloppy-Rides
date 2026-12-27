// WILLAMETTE U: a college campus in Salem, Oregon, on a bright spring afternoon after the rain, modeled on Willamette
// University (Pat's ask, 2026-12-13). Laid out from the university's campus map and photos:
//   State Street along the north edge, and across it the Oregon State Capitol on its mall of cherry trees: you can see it,
//     you can't get to it (a stone balustrade runs the length of the capitol grounds).
//   Adam's Rib Smoke House across State Street at the east end, by the tracks (1210 State St): smoker going all day.
//   The Mill Stream, a millrace off Mill Creek, wanders through the middle of campus in a W past Hatfield Library,
//     Jackson Plaza and Goudy Commons. Wade it (spray, drag), or take one of the bridges.
//   The railroad runs down 12th Street on the east side of campus, and freight trains really do come through. Kaneko
//     Commons, the newest dorm, sits across the tracks; students cross on the Sky Bridge (stairs only, the running joke).
//   Waller Hall (1867) faces State Street with its tower; Eaton Hall, Collins Science, Ford Hall, the Quad with Hatfield
//     Fountain and the Star Trees (a ring of sequoias), Putnam University Center, Smith Auditorium, Rogers Music,
//     Lausanne Hall, the Sparks Center and its field.
//   Salem Hospital across Mission Street to the south: there, never reachable.
// Ground is a heightfield at Y0 = 1 m so the stream can be a real channel below the lawn.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone, pineTier } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, chrome, paint, addOutline } from '../kit.js';
import * as P from '../props.js';
import { Breakable } from '../props.js';
import { sfx } from '../fx.js';
import { sky } from './sky.js';
import { V, rnd, pick, words, grime, speckle, keyLight, followLight, terrain, onGround, wear } from './lkit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { topple, picnicTable } from './school.js';
import { streamDunks } from '../gags.js';
import { SPRINGER, NIWA, pondDist, gardenPaint, springerGarden, japaneseGarden, updateKoi } from './gardens.js';
import { grassTex, lawnMacro, tree, parkLamp } from './park.js';
import { bush, crushable, groundY } from '../dressing.js';
import { waterMaterial, waterSheet, bedTexture } from '../waterkit.js';

const PI = Math.PI;
const smooth = (a, b, x) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const shadowAll = o => { o.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; }); return o; };

// ---------- where everything is (world x east, z south; north is -z) ----------
export const Y0 = 1, WY = Y0 - .48;              // the lawn, and the Mill Stream's surface
const RX = 60.5;                                  // the railroad's centreline (it runs north-south down 12th Street)
const STATE = { z: -80, w: 14 };                  // State Street
const TWELFTH = { x: 74.5, w: 10 };                 // 12th Street, east of the tracks
const CAP_WALL = -92.5;                              // the capitol grounds' balustrade, north side of State Street
const PLAZA = { x: 6.5, z: 21.5, r: 10 };             // Jackson Plaza
const QUAD = { x: 0, z: -32 };                    // the Quad, Hatfield Fountain in the middle
const STARS = { x: 28, z: -36.5 };                  // the Star Trees
const COURTS = { x0: 87, x1: 122, z0: 101, z1: 126 };
const FIELD = { x0: -80, x1: -24, z0: 84, z1: 122 }; // Sparks Field
const KAN = { x0: 87, x1: 123, z0: -42, z1: 42, wing: 12 }; // Kaneko Commons: a U open to the west
const SKY = { z: 55, w: 9, deck: Y0 + 6.6, x0: 54.2, x1: 83.4, f0: 20, f1: 115, side: .42 }; // the Sky Bridge: one straight line from a grass bank (its foot at f0, its top at x0) over the tracks and 12th Street to a bank by the lot (top x1, foot f1)
const LOT = { x0: 84, x1: 123, z0: 74, z1: 98 };  // Kaneko's parking lot
const WINTER = -175, MISSION = 145;                  // the streets along the west and south edges (moved out on 2026-12-27 to make room for the gardens)
const RIB = { x0: 82, x1: 106, z: -104.8 };          // Adam's Rib: the building's front wall, facing State Street
const ES = 1.72, GX0 = -95 * ES, GX1 = 80 * ES, GZ0 = -65 * ES, GZ1 = 80 * ES; // ES = the ground's grid

// The Mill Stream: control points, smoothed. It comes in from a culvert under 12th Street and leaves under Winter Street.
const STREAM = new THREE.CatmullRomCurve3([[53, -6], [39, 4], [26, -12], [11, 6], [-4, -10], [-19.5, 6], [-37, -8], [-56, 2], [-78, -6], [-101, 0], [-124, -4], [-151, 1]].map(([x, z]) => V(x, 0, z)), false, 'centripetal');
const SS = STREAM.getSpacedPoints(285).map(v => [v.x, v.z]);
const BED = 2.6, BANK = 6.3; // flat bed half-width, then the bank up to the lawn
function streamDist(x, z) {
  if (x > 61 || x < -159 || z < -24 || z > 18) return 99;
  // asked for every spark, tuft and tyre: each 4 m square remembers which stretches of the stream can be the nearest from inside it
  const ck = Math.floor(x / 4) * 1024 + Math.floor(z / 4); let near = NEAR.get(ck);
  if (!near) {
    const cx = Math.floor(x / 4) * 4 + 2, cz = Math.floor(z / 4) * 4 + 2, d = SS.slice(1).map((_, i) => Math.sqrt(segDist2(i, cx, cz))), lim = Math.min(...d) + 5.7; // twice the half-diagonal
    NEAR.set(ck, (near = d.flatMap((v, i) => v <= lim ? [i] : [])));
  }
  let m = 1e9; for (const i of near) m = Math.min(m, segDist2(i, x, z));
  return Math.sqrt(m);
}
const NEAR = new Map();
function segDist2(i, x, z) {
  const [ax, az] = SS[i], [bx, bz] = SS[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
  const ex = ax + dx * t - x, ez = az + dz * t - z; return ex * ex + ez * ez;
}
const CROSS = [[1, -15, 6, 21.5], [-36.5, -19.5, -43, 17], [-69, -32, -67, 15], [32.5, -26, 34.5, 19.5]]; // the walk or lane over each bridge, in BRIDGES order
const BRIDGES = [ // [near x, near z, deck width, kind]: Jackson Plaza's brick bridge, the library footbridge, the service bridge by Rogers
  [3, -2, 10, 'plaza'], [-28, -1, 5.6, 'foot'], [-67, -2, 8, 'service'], [32.5, -4, 5.6, 'foot'], // wide enough to hit at speed, not just line up for
].map(([x, z, w, kind], i) => { let best = 0, bd = 1e9; for (let k = 0; k <= 400; k++) { const p = STREAM.getPointAt(k / 400), dd = (p.x - x) ** 2 + (p.z - z) ** 2; if (dd < bd) { bd = dd; best = k / 400; } }
  const p = STREAM.getPointAt(best), t = STREAM.getTangentAt(best);
  // each bridge runs the way its walk or lane crosses (all roughly north-south), long enough to land on both lawns however skew the stream is there
  const [ax, az, bx_, bz] = CROSS[i], yaw = Math.atan2(bx_ - ax, bz - az), skew = Math.max(.55, Math.abs(Math.sin(yaw - Math.atan2(t.x, t.z))));
  return { x: p.x, z: p.z, yaw, w, kind, L: (BANK * 2 + .8) / skew + 2.4 + w * Math.sqrt(1 - skew * skew) / skew }; });
// The bed climbs to the lawn on a stone apron before each bridge and at both ends of the stream, so a truck wading along it always rolls up and out
// (Pat 2026-12-26: "such a pit to get out of"). 0 = filled to the lawn, 1 = the channel's full depth.
const APRON = 6, ENDS = [SS[0], SS[SS.length - 1]];
function fillAt(x, z) {
  let d = 1e9;
  for (const B of BRIDGES) { const c = Math.cos(B.yaw), s = Math.sin(B.yaw), dx = x - B.x, dz = z - B.z; d = Math.min(d, Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - B.w / 2), Math.max(0, Math.abs(dx * s + dz * c) - B.L / 2))); }
  for (const [ex, ez] of ENDS) d = Math.min(d, Math.hypot(x - ex, z - ez));
  return smooth(0, APRON, d);
}
// The banks up to the Sky Bridge are part of the lawn: rounded at the foot and the crown, with sides gentle enough to drive up or down anywhere.
function skyBank(x, z) {
  const { z: zc, w, deck, x0, x1, f0, f1 } = SKY; if (x <= f0 || x >= f1 || (x > x0 && x < x1)) return 0;
  const H = deck - Y0, west = x <= x0, L = (west ? x0 - f0 : f1 - x1) - .8, d = Math.min(L, west ? x - f0 : f1 - x), r = 7, k = H / (L - r);
  const top = d < r ? k * d * d / (2 * r) : d < L - r ? k * (d - r / 2) : H - k * (L - d) ** 2 / (2 * r); if (top <= 0) return 0;
  const h = top - Math.max(0, Math.abs(z - zc) - w / 2 - .4) * SKY.side, soft = Math.min(1.7, top * .5); // (soft: the crease at the foot rounded off, so no bumper digs in)
  return h <= -soft ? 0 : h >= soft ? h : (h + soft) ** 2 / (4 * soft);
}
function heightFn(x, z) {
  let h = Y0;
  const d = streamDist(x, z); if (d < BANK) h = Y0 + fillAt(x, z) * (-1.05 * (1 - smooth(BED, BANK, d)) + .08 * Math.sin(x * .7) * Math.sin(z * .9) * (d < BED ? 1 : 0));
  const r = Math.abs(x - RX); if (r < 3.8 && z > GZ0 - 2) h = Math.max(h, Y0 + .34 * (1 - smooth(1.7, 3.8, r))); // the ballast bed
  const pd = pondDist(x, z); if (pd < 0) h = Math.min(h, Y0 - .92 * smooth(0, 3.4, -pd)); // the Japanese garden's koi pond: the same water, a dish in the lawn
  const k = skyBank(x, z); return k > 0 ? Math.max(h, Y0 + k) : h; // (only where there is a bank: a plain max once filled the whole Mill Stream up to the lawn, 2026-12-26)
}
const isStream = (x, z) => (streamDist(x, z) < 4.6 && fillAt(x, z) > .46) || pondDist(x, z) < -1.7; // where there's water

// ---------- materials (rebuilt every match: the game disposes everything it drew) ----------
let MC = new Map();
const M = (k, make) => MC.get(k) || (MC.set(k, make()), MC.get(k));
const T = c => M('t' + c, () => toon(c));
const tiled = (k, draw, w = 256, h = 256) => M(k, () => { const t = paint(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; return toon('#fff', { map: t }); });
const glowM = (c, k = 2) => M('g' + c + k, () => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }); m.userData.noBake = true; return m; });
function brickDraw(base, mortar = 'rgba(232,222,204,.5)', dark = 0) {
  return (c, w, h) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h); const bh = 10.7, bw = 32;
    for (let y = 0, r = 0; y < h; y += bh, r++) for (let x = (r % 2) * -bw / 2; x < w; x += bw) { const k = Math.random(); c.fillStyle = k < .5 ? `rgba(0,0,0,${Math.random() * (.1 + dark)})` : `rgba(255,220,190,${Math.random() * .09})`; c.fillRect(x + 1, y + 1, bw - 2, bh - 2); }
    c.fillStyle = mortar; for (let y = 0; y < h; y += bh) c.fillRect(0, y, w, 1.6);
    for (let y = 0, r = 0; y < h; y += bh, r++) for (let x = (r % 2) * -bw / 2; x < w; x += bw) c.fillRect(x, y, 1.6, bh);
    grime(c, w, h, 600, .08);
  };
}
const BRICK = () => tiled('brick', brickDraw('#a4523a'));                 // Willamette's warm red brick
const OLDBRICK = () => tiled('oldbrick', brickDraw('#8a4232', 'rgba(210,196,176,.45)', .08)); // Waller Hall's 1860s brick, made from Quad clay
const BUFF = () => tiled('buff', brickDraw('#d8c4a0', 'rgba(250,244,230,.5)'));
const SLATE = () => tiled('slate', (c, w, h) => { c.fillStyle = '#4a4e56'; c.fillRect(0, 0, w, h); for (let y = 0, r = 0; y < h; y += 16, r++) for (let x = (r % 2) * -12; x < w; x += 24) { c.fillStyle = `rgba(${pick(['0,0,0', '120,130,150'])},${rnd(.05, .2)})`; c.fillRect(x + 1, y + 1, 22, 14); } c.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 2); });
const SEAM = (col) => tiled('seam' + col, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 16) { c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, 0, 2, h); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(x + 2, 0, 2, h); } grime(c, w, h, 200, .06); });
const STONE = () => T('#e4d8be'), WHITE = () => T('#f2eee4'), DARK = () => T('#33363c'), CONC = () => T('#c4beb2'), COPPER = () => T('#6aa58e');
function glassTex(kind) {
  return paint(64, 96, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, w, h);
    if (kind === 'lit') { g.addColorStop(0, '#ffe6a8'); g.addColorStop(1, '#f0b060'); } else { g.addColorStop(0, '#6a8aa4'); g.addColorStop(.45, '#2a3a4c'); g.addColorStop(1, '#3c5064'); }
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    if (kind === 'blinds') { c.fillStyle = '#ece4d0'; c.fillRect(0, 0, w, h * .55); c.fillStyle = 'rgba(0,0,0,.15)'; for (let y = 0; y < h * .55; y += 4) c.fillRect(0, y, w, 1.5); }
    if (kind === 'lit' && Math.random() < .6) { c.fillStyle = 'rgba(90,60,40,.45)'; c.fillRect(w * .5, h * .55, w * .3, h * .45); }
    if (kind !== 'lit') { c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.moveTo(w * .1, h); c.lineTo(w * .55, 0); c.lineTo(w * .75, 0); c.lineTo(w * .3, h); c.fill(); }
    c.fillStyle = '#f2eee4'; c.fillRect(w / 2 - 1.5, 0, 3, h); for (const y of [h / 3, h * 2 / 3]) c.fillRect(0, y - 1.5, w, 3); // muntins
  });
}
const GLASS = k => M('glass' + k, () => { const t = glassTex(k); return k === 'lit' ? toon('#fff', { map: t, emissiveMap: t, emissive: '#7a5a30' }) : toon('#fff', { map: t }); });
const glassPick = () => GLASS(Math.random() < .18 ? 'lit' : Math.random() < .3 ? 'blinds' : 'dark');
const CURTAIN = () => M('curtain', () => { const t = paint(128, 128, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8ab0c8'); g.addColorStop(1, '#3a5468'); c.fillStyle = g; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(0, h); c.lineTo(w * .6, 0); c.lineTo(w * .8, 0); c.lineTo(w * .2, h); c.fill(); c.fillStyle = '#4a4e54'; c.fillRect(0, 0, 4, h); c.fillRect(0, 0, w, 3); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return toon('#fff', { map: t }); });

// ---------- geometry helpers: pieces are positioned by baking the transform into a fresh geometry ----------
// planar UVs in metres (by the face's main axis) so one brick texture tiles the same on every wall it's on
function wuv(geo, s) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; if (!uv) return geo;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)), x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, x / s, z / s); else if (ax >= az) uv.setXY(i, z / s, y / s); else uv.setXY(i, x / s, y / s);
  }
  uv.needsUpdate = true; return geo;
}
const _o = new THREE.Object3D();
function put(grp, geo, mat, x = 0, y = 0, z = 0, { ry = 0, rx = 0, rz = 0, ol = 0, shadow = true, uv = 0 } = {}) {
  _o.position.set(x, y, z); _o.rotation.set(rx, ry, rz); _o.scale.set(1, 1, 1); _o.updateMatrix(); geo.applyMatrix4(_o.matrix);
  if (uv) wuv(geo, uv);
  const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = true; if (ol) addOutline(m, ol); grp.add(m); return m;
}
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cy = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
// a hipped roof over a w x d rectangle (plus overhang): flat top of fr of the size gives a mansard; fr 0 is a true hip
function hipGeo(w, d, h, ov = .5, fr = 0) {
  const W = w / 2 + ov, D = d / 2 + ov;
  let tx = fr ? W * fr : Math.max(0, W - D), tz = fr ? D * fr : Math.max(0, D - W);
  const b = [[-W, 0, D], [W, 0, D], [W, 0, -D], [-W, 0, -D]], t = [[-tx, h, tz], [tx, h, tz], [tx, h, -tz], [-tx, h, -tz]], pos = [];
  const tri = (a, c, e) => pos.push(...a, ...c, ...e);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(b[i], b[j], t[j]); tri(b[i], t[j], t[i]); }
  if (fr) { tri(t[0], t[1], t[2]); tri(t[0], t[2], t[3]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return geo;
}
// a gable roof with its ridge along x: two slopes; gable ends are left to the walls (see gableEnd)
function gableGeo(w, d, h, ov = .5) {
  const W = w / 2 + ov, D = d / 2 + ov, pos = [];
  const q = (a, b, c, e) => pos.push(...a, ...b, ...c, ...a, ...c, ...e);
  q([-W, 0, D], [W, 0, D], [W, h, 0], [-W, h, 0]); q([W, 0, -D], [-W, 0, -D], [-W, h, 0], [W, h, 0]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); return geo;
}
function gableEnd(d, h, t = .3) { const s = new THREE.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.lineTo(-d / 2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); return g; }
function archRing(r0, r1, t = .16) { const s = new THREE.Shape(); s.absarc(0, 0, r1, 0, PI, false); s.lineTo(-r0, 0); s.absarc(0, 0, r0, PI, 0, true); s.lineTo(r1, 0); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -t / 2); return g; }
const halfDisc = r => new THREE.CircleGeometry(r, 10, 0, PI);
// a carved stone name band
function namePlate(text, sub = '') {
  return M('plate' + text, () => toon('#fff', { map: paint(512, 96, (c, w, h) => { c.fillStyle = '#e8dcc2'; c.fillRect(0, 0, w, h); speckle(c, w, h, 1500, ['rgba(0,0,0,.06)', 'rgba(255,255,255,.1)'], 2);
    c.strokeStyle = 'rgba(80,60,40,.35)'; c.lineWidth = 3; c.strokeRect(6, 6, w - 12, h - 12);
    c.font = `600 ${sub ? 40 : 50}px Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,.6)'; c.fillText(text, w / 2 + 1, h * (sub ? .38 : .52) + 2); c.fillStyle = '#5a4630'; c.fillText(text, w / 2, h * (sub ? .38 : .52));
    if (sub) { c.font = 'italic 22px Georgia, serif'; c.fillText(sub, w / 2, h * .76); } }) }));
}

// ---------- the campus building kit ----------
// face frames of a w x d box: (x, z) is the middle of the face, ry turns local +z out of it, len is the face's width
const facesOf = (w, d) => ({ '+z': { x: 0, z: d / 2, ry: 0, len: w }, '-z': { x: 0, z: -d / 2, ry: PI, len: w }, '+x': { x: w / 2, z: 0, ry: PI / 2, len: d }, '-x': { x: -w / 2, z: 0, ry: -PI / 2, len: d } });
const at = (F, a, c) => [F.x + Math.cos(F.ry) * a + Math.sin(F.ry) * c, F.z - Math.sin(F.ry) * a + Math.cos(F.ry) * c];
// One window, set in the wall: a painted frame, glass with muntins, and per style a stone sill and lintel (sq), a
// round head with a stone hood and keystone (arch), or slim metal with a sunshade fin (tall)
function windowAt(grp, F, a, y, ww, wh, style = 'sq', glass = glassPick()) {
  const ry = F.ry, frame = style === 'tall' ? DARK() : WHITE();
  let [x, z] = at(F, a, 0); put(grp, bx(ww + .24, wh + .24, .16), frame, x, y, z, { ry, shadow: false });
  [x, z] = at(F, a, .085); put(grp, new THREE.PlaneGeometry(ww, wh), glass, x, y, z, { ry, shadow: false });
  if (style === 'arch') {
    [x, z] = at(F, a, 0); put(grp, archRing(ww / 2, ww / 2 + .12, .16), frame, x, y + wh / 2, z, { ry, shadow: false });
    [x, z] = at(F, a, .085); put(grp, halfDisc(ww / 2), glass, x, y + wh / 2, z, { ry, shadow: false });
    [x, z] = at(F, a, .06); put(grp, archRing(ww / 2 + .12, ww / 2 + .36, .22), STONE(), x, y + wh / 2, z, { ry });
    [x, z] = at(F, a, .1); put(grp, bx(.28, .42, .26), STONE(), x, y + wh / 2 + ww / 2 + .22, z, { ry });
    [x, z] = at(F, a, .13); put(grp, bx(ww + .5, .14, .34), STONE(), x, y - wh / 2 - .17, z, { ry });
  } else if (style === 'tall') {
    [x, z] = at(F, a, .32); put(grp, bx(ww + .4, .06, .7), DARK(), x, y + wh / 2 + .3, z, { ry });
  } else {
    [x, z] = at(F, a, .13); put(grp, bx(ww + .4, .14, .34), STONE(), x, y - wh / 2 - .17, z, { ry });
    [x, z] = at(F, a, .06); put(grp, bx(ww + .5, .34, .2), STONE(), x, y + wh / 2 + .3, z, { ry });
  }
}
function tower(grp, cx, cz, tw, base, th, roofH, wall, roofM) { // a square tower standing out of a roof: shaft, belfry, pyramid roof, a ball finial
  put(grp, new Box(tw, th, tw), wall, cx, base + th / 2, cz, { uv: 2.4, ol: .04 });
  put(grp, bx(tw + .5, .4, tw + .5), STONE(), cx, base + th - 3.2, cz, { ol: .02 });
  for (const F of Object.values(facesOf(tw, tw))) {
    const f = { ...F, x: cx + F.x, z: cz + F.z }; let [x, z] = at(f, 0, .02);
    put(grp, new THREE.PlaneGeometry(tw * .45, 1.7), DARK(), x, base + th - 1.7, z, { ry: f.ry, shadow: false });
    put(grp, halfDisc(tw * .225), DARK(), x, base + th - .85, z, { ry: f.ry, shadow: false });
    [x, z] = at(f, 0, .06); put(grp, archRing(tw * .225, tw * .225 + .25, .2), STONE(), x, base + th - .85, z, { ry: f.ry });
    for (let k = 0; k < 4; k++) { [x, z] = at(f, -tw * .19 + k * tw * .127, .05); put(grp, bx(.06, 1.6, .08), STONE(), x, base + th - 1.75, z, { ry: f.ry, shadow: false }); } // louvres
  }
  put(grp, bx(tw + .7, .45, tw + .7), STONE(), cx, base + th, cz, { ol: .02 });
  put(grp, hipGeo(tw, tw, roofH, .35), roofM, cx, base + th + .2, cz, { uv: 1.6, ol: .03 });
  put(grp, cy(.06, .06, 1.4, 6), T('#c8a040'), cx, base + th + roofH + .8, cz); put(grp, new THREE.SphereGeometry(.28, 12, 8), T('#d8b048'), cx, base + th + roofH + .4, cz, { ol: .02 });
}
// A campus hall: a brick (or buff, or stone) block with real windows on every side, plinth, string courses, cornice,
// a roof (hip, mansard, gable, vault or flat with parapet), optional quoins, chimneys, entry (portico, arch or glass),
// balconies and a carved name. Local +z is the front. Returns the group and its height to the eaves.
function hall(g, o) {
  const { x, z, yaw = 0, w, d, floors = 3, fh = 3.6, plinth = .7, win = 'sq', roof = 'hip', roofH = 3.2, entry = null, name = null, sub = '', quoins = false, chim = 0 } = o;
  const wall = o.wall || BRICK(), upper = o.upper || null, upperFrom = o.upperFrom ?? 99, roofM = o.roofM || SLATE();
  const cols = o.cols ?? Math.max(2, Math.round(w / 3.6)), sideCols = o.sideCols ?? Math.max(1, Math.round(d / 3.8));
  const grp = new THREE.Group(); grp.position.set(x, o.y ?? Y0, z); grp.rotation.y = yaw; g.add(grp);
  const H = plinth + floors * fh, lowH = upper ? plinth + upperFrom * fh : H, F = facesOf(w, d), solid = [[w / 2, H / 2 + .3, d / 2, V(0, H / 2 - .3, 0)]];
  put(grp, new Box(w, lowH, d), wall, 0, lowH / 2, 0, { uv: 2.4, ol: .04 });
  if (upper) put(grp, new Box(w, H - lowH, d), upper, 0, lowH + (H - lowH) / 2, 0, { uv: 2.4, ol: .04 });
  put(grp, bx(w + .3, plinth, d + .3), STONE(), 0, plinth / 2, 0, { ol: .02 });
  for (let f = 1; f < floors; f++) put(grp, bx(w + .16, .2, d + .16), upper && f === upperFrom ? STONE() : o.course || STONE(), 0, plinth + f * fh, 0, { shadow: false });
  if (roof !== 'flat') { put(grp, bx(w + .8, .45, d + .8), o.cornice || WHITE(), 0, H - .05, 0, { ol: .02 }); put(grp, bx(w + .5, .22, d + .5), o.cornice || WHITE(), 0, H - .38, 0, { shadow: false }); }
  // windows on every face, leaving room on the front for the entry
  const ew = entry ? (o.entryW ?? Math.min(w * .34, 8)) : 0;
  for (const [k, Fk] of Object.entries(F)) {
    if (o.blank?.includes(k)) continue;
    const n = k.endsWith('z') ? cols : sideCols, sp = Fk.len / n;
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const a = -Fk.len / 2 + (i + .5) * sp; if (k === '+z' && entry && Math.abs(a) < ew / 2 + .4 && f < (o.entryFloors ?? 1)) continue;
      const ww = Math.min(o.winW ?? 1.5, sp * .52), wh = fh * (win === 'tall' ? .66 : .5);
      windowAt(grp, Fk, a, plinth + f * fh + fh * .48, ww, wh - (win === 'arch' ? ww / 2 : 0), win);
    }
  }
  if (quoins) for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = plinth + .3, k = 0; y < H - .4; y += .62, k++) {
    const long = k % 2 ? .9 : .5; put(grp, bx(k % 2 ? long : .5, .52, k % 2 ? .5 : long), STONE(), sx * (w / 2 + .03) - sx * (k % 2 ? long / 2 - .25 : 0), y, sz * (d / 2 + .03) - sz * (k % 2 ? 0 : long / 2 - .25), { shadow: false });
  }
  // the roof
  if (roof === 'hip' || roof === 'mansard') put(grp, hipGeo(w, d, roofH, .6, roof === 'mansard' ? .62 : 0), roofM, 0, H + .15, 0, { uv: 2, ol: .03 });
  else if (roof === 'gable') { put(grp, gableGeo(w, d, roofH, .6), roofM, 0, H + .15, 0, { uv: 2, ol: .03 }); for (const s of [-1, 1]) put(grp, gableEnd(d, roofH, .3), upper || wall, s * (w / 2 - .15), H + .1, 0, { ry: PI / 2, uv: 2.4, ol: .02 }); }
  else if (roof === 'vault') {
    const vg = new THREE.CylinderGeometry(d / 2 + .3, d / 2 + .3, w + .6, 28, 1, true, 0, PI); vg.rotateZ(PI / 2); vg.scale(1, roofH / (d / 2 + .3), 1);
    put(grp, vg, roofM, 0, H + .1, 0, { uv: 2, ol: .03 });
    for (const s of [-1, 1]) { const e = new THREE.CircleGeometry(d / 2, 20, 0, PI); e.scale(1, roofH / (d / 2), 1); put(grp, e, upper || wall, s * w / 2, H + .1, 0, { ry: s * PI / 2, uv: 2.4 }); }
  } else { // flat: a parapet with a coping, and the rooftop plant
    for (const [Fk, L] of [[F['+z'], w], [F['-z'], w], [F['+x'], d], [F['-x'], d]]) { const [px, pz] = at(Fk, 0, -.15); put(grp, bx(L + .3, 1, .3), upper || wall, px, H + .5, pz, { ry: Fk.ry, uv: 2.4 }); put(grp, bx(L + .5, .14, .45), STONE(), px, H + 1.05, pz, { ry: Fk.ry, shadow: false }); }
    for (let i = 0; i < Math.max(1, Math.round(w * d / 220)); i++) { const ux = rnd(-w / 2 + 3, w / 2 - 3), uz = rnd(-d / 2 + 3, d / 2 - 3); put(grp, bx(2.4, 1.3, 1.8), T('#a8acb0'), ux, H + .65, uz, { ol: .02 }); put(grp, cy(.55, .55, .12, 14), T('#5a5e62'), ux, H + 1.36, uz); }
    if (o.penthouse) put(grp, bx(w * .3, 3, d * .4), T('#b8b4aa'), w * .15, H + 1.5, 0, { ol: .03 });
  }
  for (let i = 0; i < chim; i++) { const cx = (i / Math.max(1, chim - 1) - .5) * w * .7; put(grp, new Box(.9, 2.6, 1.3), wall, cx, H + roofH * .55, -d * .12, { uv: 2.4, ol: .03 }); put(grp, bx(1.1, .2, 1.5), STONE(), cx, H + roofH * .55 + 1.35, -d * .12); }
  // the entry, centred on the front
  const Ff = F['+z'];
  if (entry === 'portico') { // four columns, an entablature and a pediment, up three steps
    const pd = 2.4, colH = Math.min(fh * (o.entryFloors ?? 1.6), H - plinth - .8), top = plinth + colH;
    for (let k = 0; k < 4; k++) { const a = -ew / 2 + .5 + k * (ew - 1) / 3; let [cx, cz] = at(Ff, a, pd - .5); put(grp, cy(.3, .36, colH, 14), WHITE(), cx, plinth + colH / 2, cz, { ol: .02 }); put(grp, bx(.9, .3, .9), WHITE(), cx, top - .1, cz); put(grp, bx(.9, .3, .9), WHITE(), cx, plinth + .15, cz); }
    let [px, pz] = at(Ff, 0, pd / 2); put(grp, bx(ew + .5, .9, pd + .2), WHITE(), px, top + .4, pz, { ol: .03 });
    put(grp, gableEnd(ew + .8, 1.7, pd + .4), WHITE(), px, top + .85, pz, { ol: .03 });
    [px, pz] = at(Ff, 0, pd + .22); put(grp, gableEnd(ew - .6, 1.15, .1), T('#e8e0cc'), px, top + 1.05, pz);
    for (let s = 0; s < 3; s++) { const [sx, sz] = at(Ff, 0, pd + .3 + s * .4); put(grp, bx(ew + .6, plinth - s * .22, .45), STONE(), sx, (plinth - s * .22) / 2, sz, { shadow: false }); }
    [px, pz] = at(Ff, 0, .1); put(grp, new THREE.PlaneGeometry(2, 2.8), T('#4a2e22'), px, plinth + 1.4, pz, { ry: Ff.ry, shadow: false });
    if (name) { [px, pz] = at(Ff, 0, pd + .12); put(grp, new THREE.PlaneGeometry(ew * .8, ew * .8 * 96 / 512), namePlate(name, sub), px, top + .4, pz, { ry: Ff.ry, shadow: false }); }
    solid.push([ew / 2 + .3, H / 2, pd / 2 + .4, V(0, H / 2, d / 2 + pd / 2)]);
  } else if (entry === 'arch') { // a Romanesque stone arch round double doors
    const ah = Math.min(fh * 1.1, 4.6), aw = Math.min(ew, 4.4); let [px, pz] = at(Ff, 0, .3);
    put(grp, bx(aw + 1.6, ah + 1.4, .6), STONE(), px, plinth + (ah + 1.4) / 2 - .3, pz, { ry: Ff.ry, ol: .03 });
    [px, pz] = at(Ff, 0, .62); put(grp, new THREE.PlaneGeometry(aw - .4, ah - aw / 2), T('#4a2e22'), px, plinth + (ah - aw / 2) / 2, pz, { ry: Ff.ry, shadow: false });
    put(grp, halfDisc(aw / 2 - .2), GLASS('lit'), px, plinth + ah - aw / 2, pz, { ry: Ff.ry, shadow: false });
    [px, pz] = at(Ff, 0, .68); put(grp, archRing(aw / 2 - .2, aw / 2 + .25, .16), T('#cfc2a6'), px, plinth + ah - aw / 2, pz, { ry: Ff.ry });
    if (name) { [px, pz] = at(Ff, 0, .64); put(grp, new THREE.PlaneGeometry(aw + 1.2, (aw + 1.2) * 96 / 512), namePlate(name, sub), px, plinth + ah + .45, pz, { ry: Ff.ry, shadow: false }); }
    for (let s = 0; s < 3; s++) { const [sx, sz] = at(Ff, 0, .9 + s * .4); put(grp, bx(aw + 1.2, plinth - s * .22, .45), STONE(), sx, (plinth - s * .22) / 2, sz, { shadow: false }); }
  } else if (entry === 'glass') { // a glazed entrance box under a thin canopy
    const gh = Math.min(fh * (o.entryFloors ?? 1) - .2, H - 1); let [px, pz] = at(Ff, 0, .8);
    const gm = new THREE.BoxGeometry(ew, gh, 1.6); put(grp, gm, [DARK(), DARK(), T('#5a5e64'), DARK(), CURTAIN(), CURTAIN()], px, plinth * .3 + gh / 2, pz, { ry: Ff.ry, ol: .02 });
    wuv(gm, 3);
    [px, pz] = at(Ff, 0, 2.1); put(grp, bx(ew + 2, .18, 3.2), T('#5a5e64'), px, plinth * .3 + gh + .3, pz, { ry: Ff.ry, ol: .02 });
    if (name) { [px, pz] = at(Ff, 0, 1.62); put(grp, new THREE.PlaneGeometry(ew * .7, ew * .7 * 96 / 512), namePlate(name, sub), px, plinth * .3 + gh - .6, pz, { ry: Ff.ry, shadow: false }); }
    solid.push([ew / 2, gh / 2, .8, V(0, gh / 2, d / 2 + .8)]);
  } else if (name) { const [px, pz] = at(Ff, 0, .06); put(grp, new THREE.PlaneGeometry(6, 6 * 96 / 512), namePlate(name, sub), px, plinth + fh - .4, pz, { ry: Ff.ry, shadow: false }); }
  // balconies (Kaneko's courtyard faces): a slab, a glass panel and a rail per room, floors 2 up
  for (const k of o.balconies || []) {
    const Fk = F[k], n = k.endsWith('z') ? cols : sideCols, sp = Fk.len / n;
    for (let f = 1; f < floors; f++) for (let i = 0; i < n; i += 2) {
      const a = -Fk.len / 2 + (i + .5) * sp, y = plinth + f * fh + .05; let [px, pz] = at(Fk, a, .6);
      put(grp, bx(sp * .8, .16, 1.2), CONC(), px, y, pz, { ry: Fk.ry });
      [px, pz] = at(Fk, a, 1.18); put(grp, new THREE.PlaneGeometry(sp * .8, .9), M('balGlass', () => new THREE.MeshBasicMaterial({ color: '#b8d4e0', transparent: true, opacity: .35, depthWrite: false })), px, y + .55, pz, { ry: Fk.ry, shadow: false });
      put(grp, bx(sp * .8 + .05, .06, .08), DARK(), px, y + 1.02, pz, { ry: Fk.ry, shadow: false });
    }
  }
  grp.updateMatrixWorld(true);
  g.solid(null, [...solid, ...(o.extraSolid || [])], { pos: grp.position, quat: grp.quaternion });
  return { grp, H, F };
}

// ---------- the ground: lawn everywhere, and one big painted sheet mixed over it for everything else ----------
const WALKS = [ // brick walks: [width, points]
  [5, [[-45.5, -70], [-45.5, -63]]], [4, [[-4.5, -70], [-4.5, -52]]], [4, [[32.5, -70], [32.5, -50]]],
  [3.4, [[-26, -46.5], [QUAD.x, QUAD.z], [24, -49.5]]], [3.4, [[-24, -19.5], [QUAD.x, QUAD.z], [17.5, -24]]], [3.4, [[-43, -47.5], [-37, -34.5]]],
  [4, [[QUAD.x, QUAD.z], [1, -15], [BRIDGES[0].x, BRIDGES[0].z], [PLAZA.x, PLAZA.z]]],
  [4, [[PLAZA.x, PLAZA.z], [26, 29]]], [3.4, [[PLAZA.x, PLAZA.z], [-13, 32]]], [3.4, [[PLAZA.x, PLAZA.z], [17, 69]]], [3.4, [[28, 91], [28, 96]]],
  [3.4, [[-36.5, -19.5], [BRIDGES[1].x, BRIDGES[1].z], [-43, 17]]], [3.4, [[32.5, -26], [BRIDGES[3].x, BRIDGES[3].z], [34.5, 19.5]]],
  [3.6, [[-150, 49.5], [-67, 49.5], [-24, 60.5], [11, 60.5], [21, 55]]], [3.4, [[-93, -35.5], [-86, -20], [-69, -17]]], [3.4, [[-67, 15], [-92, 19]]],
  [7, [[20, SKY.z], [54, SKY.z]]], [7, [[83.6, SKY.z], [115, SKY.z]]], [3.4, [[-112, -71], [-112, -59]]],
];
const SERVICE = [[-71, -70], [-69, -32], [BRIDGES[2].x, BRIDGES[2].z], [-67, 15], [-71, 43]]; // the service lane: concrete, truck-wide
function campusSheet() {
  const W = 2240, ppm = W / (GX1 - GX0), H = Math.round((GZ1 - GZ0) * ppm), X = x => (x - GX0) * ppm, Z = z => (z - GZ0) * ppm;
  return paint(W, H, c => {
    c.clearRect(0, 0, W, H);
    const line = (pts, w, col, cap = 'round') => { c.strokeStyle = col; c.lineWidth = w * ppm; c.lineCap = cap; c.lineJoin = 'round'; c.beginPath(); pts.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.stroke(); };
    const rect = (x0, z0, x1, z1, col) => { c.fillStyle = col; c.fillRect(X(x0), Z(z0), (x1 - x0) * ppm, (z1 - z0) * ppm); };
    const grit = (n, cols, s = 2) => { c.save(); c.globalCompositeOperation = 'source-atop'; speckle(c, W, H, n, cols, s); c.restore(); };
    // lawn-scale colour: lush and tired patches (on the sheet as a soft wash)
    c.filter = 'blur(16px)'; for (let i = 0; i < 160; i++) { c.fillStyle = pick(['rgba(40,90,30,.22)', 'rgba(30,70,20,.2)', 'rgba(160,170,70,.16)', 'rgba(110,160,60,.18)']); c.beginPath(); c.ellipse(rnd(0, W), rnd(0, H), rnd(3, 12) * ppm, rnd(2, 8) * ppm, rnd(0, 3), 0, 7); c.fill(); } c.filter = 'none';
    // the Mill Stream: mossy edge, rip-rap banks, a stony bed (the water sits over it)
    line(SS, BANK * 2 + .8, 'rgba(70,96,46,.55)'); line(SS, BANK * 2 - 1, '#857d6c'); line(SS, BED * 2 + 1.2, '#5e5444'); line(SS, BED * 2 - 1, '#4e4636');
    { c.save(); c.beginPath(); c.lineWidth = BANK * 2 * ppm; c.strokeStyle = '#000'; SS.forEach(([x, z], i) => c[i ? 'lineTo' : 'moveTo'](X(x), Z(z))); c.restore(); }
    for (let i = 0; i < 2600; i++) { const [sx, sz] = pick(SS), a = rnd(0, 6.3), r = rnd(1.5, BANK + .2); c.fillStyle = pick(['#9a9484', '#6e6858', '#b0a898', '#5a5446', '#7a7666']); c.beginPath(); c.ellipse(X(sx + Math.cos(a) * r), Z(sz + Math.sin(a) * r), rnd(.15, .45) * ppm, rnd(.12, .35) * ppm, rnd(0, 3), 0, 7); c.fill(); }
    // the stone aprons at the bridges and the culverts: set cobbles, wet and mossy at the waterline, and an iron grate the stream goes in by
    { for (let i = 0; i < SS.length; i++) for (let k = 0; k < 26; k++) { const x = SS[i][0] + rnd(-BANK, BANK), z = SS[i][1] + rnd(-BANK, BANK), f = fillAt(x, z), d = streamDist(x, z); if (f > .8 || d > BANK - .3) continue;
        const wet = f > .4; c.fillStyle = pick(wet ? ['#5c6054', '#4c5248', '#666a5c'] : ['#a39c8c', '#8f8878', '#b4ad9c', '#7f796b']); c.beginPath(); c.ellipse(X(x), Z(z), rnd(.28, .5) * ppm, rnd(.2, .36) * ppm, rnd(0, 3), 0, 7); c.fill(); c.strokeStyle = 'rgba(40,36,28,.4)'; c.lineWidth = 1; c.stroke(); } }
    for (let i = 3; i < SS.length - 3; i++) { const [x, z] = SS[i], a = fillAt(x, z), b = fillAt(...SS[i - 1]); if ((a - .44) * (b - .44) > 0) continue; // where the water meets the stone
      c.save(); c.translate(X(x), Z(z)); c.rotate(Math.atan2(SS[i + 1][1] - SS[i - 1][1], SS[i + 1][0] - SS[i - 1][0])); c.fillStyle = '#8f8878'; c.fillRect(-.95 * ppm, -1.9 * ppm, 1.9 * ppm, 3.8 * ppm); c.fillStyle = '#15171a'; c.fillRect(-.7 * ppm, -1.65 * ppm, 1.4 * ppm, 3.3 * ppm); c.fillStyle = '#5c5f62'; for (let k = -1.5; k < 1.6; k += .42) c.fillRect(-.7 * ppm, k * ppm, 1.4 * ppm, .13 * ppm); c.restore(); }
    // the near edge of Mission Street's sidewalk (town() lays the rest, past the edge of the terrain) and the capitol's walks
    rect(GX0, MISSION - 10, GX1, GZ1, '#c4bfb4'); rect(-31, GZ0, -25, STATE.z - 9, '#d0cabc'); rect(-103, -103.5, 47, -98.5, '#d0cabc');
    // State Street: sidewalks, kerbs, four lanes, the double yellow, crosswalks
    rect(GX0, STATE.z - STATE.w / 2 - 3, GX1, STATE.z + STATE.w / 2 + 3, '#c4bfb4');
    rect(GX0, STATE.z - STATE.w / 2, GX1, STATE.z + STATE.w / 2, '#45464a');
    for (const z of [STATE.z - STATE.w / 2, STATE.z + STATE.w / 2]) rect(GX0, z - .15, GX1, z + .15, '#d8d4ca');
    rect(GX0, STATE.z - .32, GX1, STATE.z - .14, '#e8c040'); rect(GX0, STATE.z + .14, GX1, STATE.z + .32, '#e8c040');
    for (let x = GX0; x < GX1; x += 9) for (const z of [STATE.z - 3.5, STATE.z + 3.5]) rect(x, z - .08, x + 3, z + .08, 'rgba(240,240,232,.85)');
    for (const cx of [-45.5, -4.5, 32.5, -112]) for (let k = -6; k < 6; k += 1.2) rect(cx - 2.2, STATE.z + k, cx + 2.2, STATE.z + k + .6, 'rgba(244,244,236,.9)');
    // 12th Street and the railroad ballast beside it
    rect(TWELFTH.x - TWELFTH.w / 2 - 2.5, STATE.z + STATE.w / 2, TWELFTH.x + TWELFTH.w / 2 + 2.5, GZ1, '#c4bfb4');
    rect(TWELFTH.x - TWELFTH.w / 2, STATE.z + STATE.w / 2, TWELFTH.x + TWELFTH.w / 2, GZ1, '#45464a');
    rect(TWELFTH.x - .16, STATE.z + STATE.w / 2, TWELFTH.x + .16, GZ1, '#e8c040');
    rect(RX - 4.2, GZ0, RX + 4.2, GZ1, '#7a7268'); rect(RX - 2.6, GZ0, RX + 2.6, GZ1, '#8a8278');
    // the lots: Adam's Rib across State, Kaneko's out back
    rect(56, GZ0, GX1, STATE.z - STATE.w / 2 - 3, '#4c4d50'); for (let x = 84; x < 123; x += 3) rect(x, -103, x + .14, -98, 'rgba(240,240,232,.8)');
    rect(LOT.x0, LOT.z0, LOT.x1, LOT.z1, '#4a4b4e'); for (const z0 of [LOT.z0 + 1]) for (let x = LOT.x0 + 1; x < LOT.x1 - 1; x += 3) { rect(x, z0, x + .14, z0 + 5.5, 'rgba(240,240,232,.8)'); rect(x, z0 + 16.5, x + .14, z0 + 22, 'rgba(240,240,232,.8)'); }
    // Kaneko's courtyard: concrete pavers; Goudy's patio; the Sky Bridge landing
    rect(KAN.x0 - 2, KAN.z0 + KAN.wing, KAN.x1 - KAN.wing, KAN.z1 - KAN.wing, '#c8c0b2');
    c.strokeStyle = 'rgba(90,80,70,.35)'; c.lineWidth = 1; for (let x = KAN.x0 - 2; x < KAN.x1 - KAN.wing; x += 1.5) { c.beginPath(); c.moveTo(X(x), Z(KAN.z0 + KAN.wing)); c.lineTo(X(x), Z(KAN.z1 - KAN.wing)); c.stroke(); } for (let z = KAN.z0 + KAN.wing; z < KAN.z1 - KAN.wing; z += 1.5) { c.beginPath(); c.moveTo(X(KAN.x0 - 2), Z(z)); c.lineTo(X(KAN.x1 - KAN.wing), Z(z)); c.stroke(); }
    rect(-64.5, 11, -34.5, 20, '#b8ae9c');
    // Sparks Field: turf with the lines
    rect(FIELD.x0, FIELD.z0, FIELD.x1, FIELD.z1, '#3f7a2a'); for (let x = FIELD.x0; x < FIELD.x1; x += 6) rect(x, FIELD.z0, x + 3, FIELD.z1, 'rgba(255,255,255,.05)');
    c.strokeStyle = 'rgba(250,250,245,.85)'; c.lineWidth = .14 * ppm; c.strokeRect(X(FIELD.x0 + 1.5), Z(FIELD.z0 + 1.5), (FIELD.x1 - FIELD.x0 - 3) * ppm, (FIELD.z1 - FIELD.z0 - 3) * ppm);
    const fx = (FIELD.x0 + FIELD.x1) / 2, fz = (FIELD.z0 + FIELD.z1) / 2; c.beginPath(); c.moveTo(X(fx), Z(FIELD.z0 + 1.5)); c.lineTo(X(fx), Z(FIELD.z1 - 1.5)); c.stroke(); c.beginPath(); c.arc(X(fx), Z(fz), 5 * ppm, 0, 7); c.stroke();
    for (const s of [-1, 1]) c.strokeRect(X(s < 0 ? FIELD.x0 + 1.5 : FIELD.x1 - 9.5), Z(fz - 8), 8 * ppm, 16 * ppm);
    paintCourts(rect); gardenPaint(c, X, Z, ppm);
    // walks: a pale kerb, then brick laid in herringbone (speckled), with a worn line down the middle
    for (const [w, pts] of WALKS) line(pts, w + .5, '#cfc6b4');
    line(SERVICE, 6.4, '#cfc6b4'); line(SERVICE, 5.6, '#bab4a8');
    for (const [w, pts] of WALKS) line(pts, w, '#9c5a46');
    // Jackson Plaza: rings of brick round the clock tower; the Quad's fountain circle
    c.fillStyle = '#a2604a'; c.beginPath(); c.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.r * ppm, 0, 7); c.fill();
    c.strokeStyle = 'rgba(230,214,190,.55)'; c.lineWidth = .18 * ppm; for (let k = 1; k <= 4; k++) { c.beginPath(); c.arc(X(PLAZA.x), Z(PLAZA.z), PLAZA.r * ppm * k / 4.4, 0, 7); c.stroke(); }
    c.fillStyle = '#cfc6b4'; c.beginPath(); c.arc(X(QUAD.x), Z(QUAD.z), 7.2 * ppm, 0, 7); c.fill();
    grit(140000, ['rgba(0,0,0,.1)', 'rgba(255,255,255,.08)', 'rgba(90,60,40,.12)'], 2);
    // herringbone: short dark strokes on the brick
    c.save(); c.globalCompositeOperation = 'source-atop'; c.strokeStyle = 'rgba(60,30,20,.18)'; c.lineWidth = 1;
    for (const [w, pts] of WALKS) for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx_, bz] = pts[i + 1], L = Math.hypot(bx_ - ax, bz - az); for (let s = 0; s < L; s += .3) { const px = ax + (bx_ - ax) * s / L, pz = az + (bz - az) * s / L; for (let q = -w / 2; q < w / 2; q += .6) { const ox = -(bz - az) / L * q, oz = (bx_ - ax) / L * q; c.beginPath(); c.moveTo(X(px + ox), Z(pz + oz)); c.lineTo(X(px + ox) + 2, Z(pz + oz) + 2); c.stroke(); } } }
    c.restore();
    // names stencilled where students will step on them
    const stamp = (s, x, z, r = 0, col = 'rgba(255,248,230,.7)') => { c.save(); c.translate(X(x), Z(z)); c.rotate(r); words(c, s, 0, 0, 1.1 * ppm, col, null, 'Rubik, Arial', 800); c.restore(); };
    stamp('JACKSON PLAZA', PLAZA.x, PLAZA.z + 8); stamp('BEARCATS', fx, fz, 0, 'rgba(255,255,255,.35)'); stamp('XING', RX + 8.5, 20, PI / 2, 'rgba(255,255,255,.75)'); stamp('LOOK BOTH WAYS', TWELFTH.x - 2.5, 30, PI / 2, 'rgba(255,255,255,.7)');
    stamp('SLOW · STUDENTS', TWELFTH.x + 2.5, 0, -PI / 2, 'rgba(255,255,255,.7)'); stamp('NO PARKING · FIRE LANE', -69.5, -54, PI / 2, 'rgba(230,60,40,.7)');
    grime(c, W, H, 6000, .05);
  });
}
// A flat strip of street or walk round the campus, less whatever of it would lie under the terrain: there the ground's own sheet has it painted.
// (A centimetre under the lawn it won far off and lost up close, so the sidewalks turned to grass ahead of the truck: Pat 2026-12-27.)
function strip(g, x, z, w, d, y, m) {
  const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, a = Math.max(x0, GX0), b = Math.min(x1, GX1), c = Math.max(z0, GZ0), e = Math.min(z1, GZ1);
  const parts = a < b && c < e ? [[x0, z0, x1, c], [x0, e, x1, z1], [x0, c, a, e], [b, c, x1, e]] : [[x0, z0, x1, z1]];
  for (const [p, q, r, s] of parts) if (r - p > .01 && s - q > .01) { const o = new THREE.Mesh(new THREE.PlaneGeometry(r - p, s - q), m); o.rotation.x = -PI / 2; o.position.set((p + r) / 2, y, (q + s) / 2); o.receiveShadow = true; o.userData.ground = true; g.add(o); }
}
// the town round the campus: grass, the streets carrying on past the edge, houses on Winter Street
function town(g) {
  // a frame of grass round the terrain (not under it: the Mill Stream's channel dips below this level)
  for (const [x0, z0, x1, z1] of [[-700, -700, 700, GZ0], [-700, GZ1, 700, 700], [-700, GZ0, GX0, GZ1], [GX1, GZ0, 700, GZ1]]) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), T('#5f8a3a')); ground.rotation.x = -PI / 2; ground.position.set((x0 + x1) / 2, Y0 - .04, (z0 + z1) / 2); ground.receiveShadow = true; ground.userData.ground = true; g.add(ground);
  }
  // the streets beyond the lot are flat planes stacked over the grass: far from the camera, a centimetre between them
  // is below depth precision and they flicker, so each layer gets its own polygon offset (road over walk over grass)
  const off = (m, k) => { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -k; return m; };
  const asph = M('townAsph', () => off(toon('#47484c'), 4)), walkM = M('townWalk', () => off(toon('#c4bfb4'), 2)), ballast = M('ballast', () => off(toon('#7a7268'), 6));
  const road = (x, z, w, d, m = asph) => strip(g, x, z, w, d, Y0 - (m === walkM ? .03 : .01), m);
  // every street runs to the edge of this grass, and `campus` in horizons.js carries it on out of sight from there (Pat 2026-12-27: no road just stops)
  road(0, STATE.z, 1400, STATE.w); road(0, STATE.z, 1400, STATE.w + 6, walkM);                // State Street
  road(0, MISSION, 1400, 14); road(0, MISSION, 1400, 20, walkM);                                // Mission Street
  road(WINTER, 0, 12, 1400); road(WINTER, 0, 18, 1400, walkM);                              // Winter Street
  road(TWELFTH.x, -395, TWELFTH.w, 610); road(TWELFTH.x, 400, TWELFTH.w, 600);       // 12th, north and south
  road(RX, -400, 8.4, 600, ballast); road(RX, 400, 8.4, 600, ballast);
  // the paint down the middle carries on too
  const line = M('townLine', () => off(toon('#e8c040'), 8));
  for (const s of [-1, 1]) for (const cx of [(GX0 - 700) / 2, (GX1 + 700) / 2]) road(cx, STATE.z + s * .23, 700 - Math.abs(cx * 2) + 700, .18, line);
  for (const cz of [(GZ0 - 700) / 2, (GZ1 + 700) / 2]) road(TWELFTH.x, cz, .32, 1400 - Math.abs(cz * 2), line); road(0, MISSION, 1400, .3, line); road(WINTER, 0, .3, 1400, line);
  // old houses along Winter Street and 13th: porches, gables, a paint colour each
  const cols = ['#d8c8a0', '#8aa8b8', '#c8846a', '#e8e0cc', '#9ab48a', '#b8a0c0', '#e0b070'];
  const house = (x, z, yaw, col) => {
    const grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = yaw; g.add(grp);
    const wm = M('house' + col, () => toon(col)), w = rnd(8, 11), d = rnd(9, 12), h = rnd(5.5, 7);
    put(grp, bx(w, h, d), wm, 0, h / 2, 0, { ol: .03 }); put(grp, gableGeo(d, w, 3.2, .5), T('#5a4e4a'), 0, h, 0, { ry: PI / 2, ol: .03 });
    for (const s of [-1, 1]) put(grp, gableEnd(w, 3.2, .2), wm, 0, h, s * (d / 2 - .1));
    put(grp, bx(w * .9, .25, 2.4), T('#e8e4dc'), 0, 3, d / 2 + 1.2, { ol: .02 }); for (const s of [-1, 0, 1]) put(grp, cy(.1, .1, 3), T('#f0ece4'), s * w * .4, 1.5, d / 2 + 2.2);
    for (const [a, yy] of [[-w * .28, 1.6], [w * .28, 1.6], [-w * .28, 4.4], [w * .28, 4.4]]) put(grp, new THREE.PlaneGeometry(1.1, 1.5), glassPick(), a, yy, d / 2 + .02, { shadow: false });
  };
  for (let z = -60; z < 126; z += rnd(14, 18)) house(WINTER - 20 - rnd(0, 4), z, PI / 2, pick(cols));
  for (let x = -150; x < 150; x += rnd(15, 19)) if (x < -85 || x > 90) house(x, MISSION + 21 + rnd(0, 3), PI, pick(cols)); // Mission Street, either side of the hospital
  for (let z = -60; z < 100; z += rnd(14, 18)) house(150 + rnd(0, 6), z, -PI / 2, pick(cols)); // 13th Street, behind Kaneko
}

// ---------- across State Street: the Oregon State Capitol, seen over the balustrade of its grounds ----------
// White marble, 1938: a long low block with recessed vertical window slots, wings either side, and in the middle the
// fluted drum of the rotunda, crowned by the gilded Oregon Pioneer with his axe. You can't drive to it.
const MARBLE = () => tiled('marble', (c, w, h) => { c.fillStyle = '#ecebe4'; c.fillRect(0, 0, w, h); speckle(c, w, h, 3000, ['rgba(0,0,0,.04)', 'rgba(120,120,110,.05)'], 2); for (let y = 0; y < h; y += 32) { c.fillStyle = 'rgba(0,0,0,.06)'; c.fillRect(0, y, w, 1); } });
const SLOTS = () => tiled('capslots', (c, w, h) => { c.fillStyle = '#ecebe4'; c.fillRect(0, 0, w, h); speckle(c, w, h, 2000, ['rgba(0,0,0,.04)'], 2); for (let x = 10; x < w; x += 42) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a4a58'); g.addColorStop(1, '#5a6a78'); c.fillStyle = g; c.fillRect(x, 30, 20, h - 60); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(x - 3, 30, 3, h - 60); } }, 256, 256);
function capitol(g) {
  const grp = new THREE.Group(); grp.position.set(-28, Y0, -190); g.add(grp); // its south front (local +z) faces campus
  const mar = MARBLE(), slot = SLOTS(), gold = M('gold', () => toon('#e8c050', { emissive: '#5a3a08' }));
  const blockS = (w, h, d, x, zc, y0 = 0) => { put(grp, bx(w, h, d), [slot, slot, mar, mar, slot, slot], x, y0 + h / 2, zc, { uv: 9, ol: .05 }); put(grp, bx(w + .8, .8, d + .8), mar, x, y0 + h + .1, zc, { ol: .03 }); put(grp, bx(w + .4, 1.4, d + .4), mar, x, y0 + .7, zc); };
  blockS(46, 22, 34, 0, 0); for (const s of [-1, 1]) { blockS(38, 16, 26, s * 42, 2); blockS(12, 17, 30, s * 66, 2); }
  put(grp, bx(30, 2.2, 10), mar, 0, 1.1, 21, { ol: .03 }); for (let k = 0; k < 6; k++) put(grp, bx(24 - k * .6, .35, 1), mar, 0, .2 + k * .35, 26.5 - k * .9); // the terrace and steps
  put(grp, bx(22, 8, 22), mar, 0, 22 + 4, 0, { uv: 9, ol: .05 }); put(grp, bx(23, .8, 23), mar, 0, 30.2, 0);
  const drum = cy(9, 9, 18, 40); put(grp, drum, mar, 0, 30.6 + 9, 0, { uv: 6, ol: .05 });
  for (let k = 0; k < 28; k++) { const a = k / 28 * PI * 2; put(grp, bx(.7, 17.2, .7), M('flute', () => toon('#dddcd4')), Math.cos(a) * 9.15, 30.6 + 9, Math.sin(a) * 9.15, { ry: -a, shadow: false }); }
  put(grp, cy(9.6, 9.6, 1, 40), mar, 0, 48.9, 0, { ol: .03 }); put(grp, cy(5.5, 7.5, 2.4, 32), mar, 0, 50.6, 0, { ol: .03 }); put(grp, cy(2.6, 3.2, 2.2, 20), mar, 0, 52.9, 0, { ol: .03 });
  // the Pioneer: boots apart, coat, broad hat, axe on his shoulder, gilded
  const S = 54, pi = new THREE.Group(); pi.position.set(0, S, 0); grp.add(pi);
  for (const s of [-1, 1]) put(pi, cy(.32, .38, 2.6, 8), gold, s * .45, 1.3, 0);
  put(pi, cy(.75, .95, 2.4, 10), gold, 0, 3.4, 0, { ol: .03 }); put(pi, cy(.55, .75, .5, 10), gold, 0, 4.8, 0);
  put(pi, new THREE.SphereGeometry(.42, 10, 8), gold, 0, 5.4, 0); put(pi, cy(.8, .8, .1, 12), gold, 0, 5.75, 0); put(pi, cy(.38, .44, .45, 10), gold, 0, 5.98, 0);
  put(pi, cy(.2, .22, 2, 8), gold, .85, 4.2, 0, { rz: .5 }); put(pi, cy(.2, .22, 2, 8), gold, -.75, 3.6, .3, { rz: -.2 });
  put(pi, cy(.07, .07, 2.6, 6), gold, .7, 5.4, .1, { rz: -.6 }); put(pi, bx(.12, .7, .55), gold, 1.4, 6.3, .1, { rz: -.6 });
  const pim = []; pi.traverse(m => m.isMesh && pim.push(m)); pim.forEach(m => addOutline(m, .03));
  return grp;
}
// the capitol grounds behind their balustrade: lawn, walks and a long avenue of cherry trees in bloom
function capitolGrounds(g) {
  const wall = new THREE.Group(); g.add(wall); const stone = M('balus', () => toon('#d8d0bc')), x0 = GX0 - 8, x1 = 54, L = x1 - x0, cx = (x0 + x1) / 2;
  put(wall, bx(L, .55, .9), stone, cx, Y0 + .27, CAP_WALL, { ol: .03 }); put(wall, bx(L, .22, 1.05), stone, cx, Y0 + 1.25, CAP_WALL, { ol: .02 });
  for (let x = x0 + .4; x < x1; x += .55) put(wall, cy(.12, .16, .62, 6), stone, x, Y0 + .86, CAP_WALL, { shadow: false });
  for (let x = x0; x <= x1; x += 8) { put(wall, bx(1.1, 1.8, 1.1), stone, x, Y0 + .9, CAP_WALL, { ol: .03 }); put(wall, cy(.25, .3, .5, 10), stone, x, Y0 + 2, CAP_WALL); put(wall, new THREE.SphereGeometry(.32, 10, 8), stone, x, Y0 + 2.45, CAP_WALL); }
  g.solid(null, [[L / 2, 1.2, .55]], { pos: V(cx, Y0 + 1, CAP_WALL), quat: new THREE.Quaternion() });
  // the east end turns south along the railroad, so the lawn can't be reached by driving down the track bed
  const RL = 16, rz = CAP_WALL - RL / 2;
  put(wall, bx(.9, .55, RL), stone, x1, Y0 + .27, rz, { ol: .03 }); put(wall, bx(1.05, .22, RL), stone, x1, Y0 + 1.25, rz, { ol: .02 });
  for (let z = CAP_WALL - .5; z > CAP_WALL - RL; z -= .55) put(wall, cy(.12, .16, .62, 6), stone, x1, Y0 + .86, z, { shadow: false });
  for (let z = CAP_WALL - 8; z >= CAP_WALL - RL; z -= 8) { put(wall, bx(1.1, 1.8, 1.1), stone, x1, Y0 + .9, z, { ol: .03 }); put(wall, cy(.25, .3, .5, 10), stone, x1, Y0 + 2, z); put(wall, new THREE.SphereGeometry(.32, 10, 8), stone, x1, Y0 + 2.45, z); }
  g.solid(null, [[.55, 1.2, RL / 2]], { pos: V(x1, Y0 + 1, rz), quat: new THREE.Quaternion() });
  const sign = paint(512, 128, (c, w, h) => { c.fillStyle = '#2a3a2a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8c070'; c.lineWidth = 4; c.strokeRect(6, 6, w - 12, h - 12); words(c, 'OREGON STATE CAPITOL', w / 2, h * .38, 40, '#e8d088', null, 'Georgia, serif', 700); c.font = 'italic 22px Georgia'; c.fillStyle = '#e8e0c8'; c.textAlign = 'center'; c.fillText('Grounds closed to food trucks. Yes, all of them.', w / 2, h * .74); });
  put(wall, new THREE.PlaneGeometry(4, 1), toon('#fff', { map: sign }), -28, Y0 + 1.1, CAP_WALL + .46, { shadow: false });
  // hedge behind the balustrade, a walk, then the cherry avenue up to the building (instanced: these are scenery)
  const hedge = new THREE.Mesh(new Box(L, 1.4, 1.6), M('hedge', () => toon('#2f5a26'))); hedge.position.set(cx, Y0 + .7, CAP_WALL - 2.2); hedge.castShadow = true; addOutline(hedge, .02); g.add(hedge);
  const walkM = M('capwalk', () => toon('#d0cabc'));
  for (const [x, z, w, d] of [[-28, -140, 6, 100], [-28, -101, 150, 5]]) strip(g, x, z, w, d, Y0 - .01, walkM);
  const spots = []; for (let z = -104; z > -160; z -= 9) for (const s of [-1, 1]) for (const off of [8, 16]) spots.push([-28 + s * off, z]);
  for (let i = 0; i < 26; i++) { const x = rnd(-140, 40), z = rnd(-150, -100); if (Math.abs(x + 28) > 22) spots.push([x, z]); }
  const crown = new THREE.IcosahedronGeometry(2.6, 1), cp = crown.attributes.position, col = [];
  for (let i = 0; i < cp.count; i++) { const y = cp.getY(i), k = .75 + .3 * (y / 2.6); col.push(1 * k, .78 * k, .86 * k); cp.setXYZ(i, cp.getX(i) * (1 + .12 * Math.sin(i)), y * .8, cp.getZ(i) * (1 + .12 * Math.cos(i * 1.3))); }
  crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); crown.computeVertexNormals();
  const cm = new THREE.InstancedMesh(crown, toon('#fff', { vc: true, leafy: true }), spots.length), tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(.2, .3, 3, 6).translate(0, 1.5, 0), T('#4a3428'), spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  spots.forEach(([x, z], i) => { const s = rnd(.85, 1.2); q.setFromAxisAngle(V(0, 1, 0), rnd(0, 6.3)); m4.compose(p.set(x, Y0, z), q, sc.set(s, s, s)); tm.setMatrixAt(i, m4); m4.compose(p.set(x, Y0 + 3.6 * s, z), q, sc.set(s, s, s)); cm.setMatrixAt(i, m4); cm.setColorAt(i, new THREE.Color().setHSL(rnd(.92, .97), rnd(.45, .7), rnd(.82, .9))); });
  cm.castShadow = tm.castShadow = true; g.add(cm, tm); (g.noBake || (g.noBake = [])).push(cm, tm);
  capitol(g);
}

// ---------- across Mission Street: Salem Hospital ----------
// Glass-banded tower over a broad podium, a parking structure, the helipad on the roof, and the ER's red sign. No cross
// anywhere (Pat's rule: no religious symbols, and the red cross counts): the signs say EMERGENCY and show a blue H.
function hospital(g) {
  const grp = new THREE.Group(); grp.position.set(-20, Y0, MISSION + 59); grp.rotation.y = PI; g.add(grp);
  const band = M('hospBand', () => { const t = paint(256, 256, (c, w, h) => { c.fillStyle = '#e6e0d2'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 64) { const g2 = c.createLinearGradient(0, y, 0, y + 30); g2.addColorStop(0, '#5a7a92'); g2.addColorStop(1, '#2e4458'); c.fillStyle = g2; c.fillRect(0, y + 22, w, 30); c.fillStyle = 'rgba(255,255,255,.4)'; for (let x = 0; x < w; x += 32) c.fillRect(x, y + 22, 2, 30); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return toon('#fff', { map: t }); });
  const tw = (w, h, d, x, zc, y0 = 0) => { put(grp, bx(w, h, d), [band, band, T('#b8b4aa'), band, band, band], x, y0 + h / 2, zc, { uv: 8, ol: .05 }); put(grp, bx(w + .6, .6, d + .6), T('#d0cabc'), x, y0 + h + .3, zc); };
  tw(96, 10, 44, 0, 0); tw(52, 26, 28, -10, -4, 10); tw(30, 18, 24, 32, 6, 10); tw(16, 8, 16, -20, -4, 36.6);
  // the helipad
  const pad = paint(256, 256, (c, w, h) => { c.fillStyle = '#5a5e62'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f4f0e0'; c.lineWidth = 10; c.beginPath(); c.arc(w / 2, h / 2, w * .4, 0, 7); c.stroke(); words(c, 'H', w / 2, h / 2 + 6, 130, '#f4f0e0', null); });
  put(grp, cy(10, 10, .4, 24), [T('#5a5e62'), toon('#fff', { map: pad }), T('#5a5e62')], 2, 36.4, -4); put(grp, new THREE.CircleGeometry(8.5, 24), toon('#fff', { map: pad }), 2, 36.62, -4, { rx: -PI / 2, shadow: false });
  // signs: the name up top, EMERGENCY over the ambulance bay, a blue H
  const nameT = paint(1024, 128, (c, w, h) => { c.clearRect(0, 0, w, h); words(c, 'SALEM HOSPITAL', w / 2, h / 2, 92, '#2a5a8a', '#fff', 'Rubik, Arial', 800); });
  put(grp, new THREE.PlaneGeometry(30, 3.75), new THREE.MeshBasicMaterial({ map: nameT, transparent: true }), -10, 33.5, 10.05, { shadow: false });
  const er = paint(512, 96, (c, w, h) => { c.fillStyle = '#c41a1a'; c.fillRect(0, 0, w, h); words(c, 'EMERGENCY', w / 2, h / 2 + 2, 66, '#fff', null, 'Rubik, Arial', 900); });
  put(grp, bx(14, 2.6, .4), [T('#c41a1a'), T('#c41a1a'), T('#c41a1a'), T('#c41a1a'), new THREE.MeshBasicMaterial({ map: er, color: new THREE.Color('#fff').multiplyScalar(1.3) }), T('#c41a1a')], 24, 8, 22.3, { ol: .03 });
  put(grp, bx(22, .5, 8), T('#d8d4ca'), 24, 5, 26, { ol: .03 }); for (const s of [-1, 1]) put(grp, cy(.25, .25, 5), T('#d8d4ca'), 24 + s * 10, 2.5, 29.5);
  const hT = paint(128, 128, (c, w, h) => { c.fillStyle = '#1e56a0'; c.fillRect(0, 0, w, h); words(c, 'H', w / 2, h / 2 + 4, 96, '#fff', null); });
  put(grp, bx(3, 3, .3), [T('#1e56a0'), T('#1e56a0'), T('#1e56a0'), T('#1e56a0'), toon('#fff', { map: hT }), T('#1e56a0')], -48, 9, 22.4, { ol: .03 });
  for (let k = 0; k < 2; k++) { const amb = new THREE.Group(); amb.position.set(18 + k * 6, 0, 30); grp.add(amb); put(amb, bx(2.4, 2.6, 6), T('#f4f2ec'), 0, 1.7, 0, { ol: .03 }); put(amb, bx(2.42, .4, 6.02), T('#e8a020'), 0, 1.4, 0); put(amb, bx(2.2, .3, .6), glowM('#ff3020', 3), 0, 3.15, 2); }
  // the parking structure (west of the tower: on the east side it stood on the railroad), open decks with a stripe of cars
  const deck = M('pdeck', () => toon('#c8c2b6'));
  for (let f = 0; f < 4; f++) { put(grp, bx(36, .5, 30), deck, 72, f * 3.2 + .25, 4, { ol: .03 }); put(grp, bx(36.2, 1, .3), deck, 72, f * 3.2 + 1, 19, { shadow: false }); }
  for (let k = 0; k < 6; k++) put(grp, bx(.8, 13, .8), deck, 56 + k * 6.4, 6.5, 18.6);
}

// ---------- Adam's Rib Smoke House, across State Street by the tracks ----------
// A low smokehouse with a false front and a hand-painted sign, a porch roof, the narrow ramp, neon in the window, a
// menu board (St. Louis ribs, hush puppies, red potato salad), a black barrel smoker on its trailer that smokes all day,
// a woodpile of oak splits, picnic tables, and the tall pole sign with the pig.
function adamsRib(g) {
  const w = RIB.x1 - RIB.x0, d = 12, cx = (RIB.x0 + RIB.x1) / 2, grp = new THREE.Group(); grp.position.set(cx, Y0, RIB.z - d / 2); g.add(grp);
  const siding = tiled('ribSiding', (c, w2, h) => { c.fillStyle = '#6a1e18'; c.fillRect(0, 0, w2, h); for (let x = 0; x < w2; x += 21) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x, 0, 3, h); c.fillStyle = 'rgba(255,200,170,.08)'; c.fillRect(x + 3, 0, 4, h); } grime(c, w2, h, 900, .12); });
  put(grp, new Box(w, 4.4, d), siding, 0, 2.2, 0, { uv: 2.4, ol: .04 });
  put(grp, gableGeo(w, d, 2.2, .5), SEAM('#8a8c88'), 0, 4.4, 0, { uv: 2, ol: .03 });
  const front = paint(1024, 256, (c, w2, h) => {
    c.fillStyle = '#efe2c2'; c.fillRect(0, 0, w2, h); for (let y = 0; y < h; y += 22) { c.fillStyle = 'rgba(120,90,60,.16)'; c.fillRect(0, y, w2, 3); }
    c.fillStyle = '#7a1e16'; c.fillRect(0, 0, w2, 16); c.fillRect(0, h - 14, w2, 14);
    words(c, "ADAM'S RIB", w2 * .44, h * .38, 104, '#a8231a', '#3a0e08', 'Bungee, Impact', 900); words(c, 'SMOKE HOUSE', w2 * .44, h * .74, 54, '#2a1a12', null, 'Bungee, Impact', 900);
    // the pig, in profile, licking its lips
    const px = w2 * .86, py = h * .52; c.fillStyle = '#e88a8a'; c.beginPath(); c.ellipse(px, py, 70, 44, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(px + 66, py - 6, 30, 26, 0, 0, 7); c.fill();
    c.fillStyle = '#d06a6a'; c.beginPath(); c.ellipse(px + 92, py - 2, 12, 14, 0, 0, 7); c.fill(); c.fillStyle = '#3a1a1a'; c.fillRect(px + 88, py - 6, 3, 4); c.fillRect(px + 94, py - 6, 3, 4); c.beginPath(); c.arc(px + 66, py - 16, 4, 0, 7); c.fill();
    c.fillStyle = '#e88a8a'; for (const lx of [-40, -14, 22, 46]) c.fillRect(px + lx, py + 30, 12, 30); c.beginPath(); c.moveTo(px + 56, py - 26); c.lineTo(px + 50, py - 52); c.lineTo(px + 72, py - 30); c.fill();
    c.strokeStyle = '#e88a8a'; c.lineWidth = 5; c.beginPath(); c.moveTo(px - 70, py - 6); c.bezierCurveTo(px - 92, py - 30, px - 80, py + 10, px - 96, py - 8); c.stroke();
    grime(c, w2, h, 1400, .1);
  });
  const fm = toon('#fff', { map: front });
  put(grp, bx(w + .6, 3, .35), [T('#7a1e16'), T('#7a1e16'), T('#7a1e16'), T('#7a1e16'), fm, T('#7a1e16')], 0, 5.6, d / 2 + .1, { ol: .04 }); // the false front
  put(grp, bx(w + 1, .25, .55), T('#3a1410'), 0, 7.2, d / 2 + .1);
  put(grp, bx(w - 2, .2, 2.4), SEAM('#8a8c88'), 0, 3.6, d / 2 + 1.3, { rx: .18, ol: .02 }); // porch roof on brackets
  for (let k = -4; k <= 4; k++) put(grp, bx(.12, .9, .9), T('#3a1410'), k * (w - 3) / 8, 3.2, d / 2 + .5, { rx: -.6, shadow: false });
  for (const a of [-7.5, -3, 3, 7.5]) { put(grp, bx(2.8, 1.8, .12), WHITE(), a, 2, d / 2 + .02, { shadow: false }); put(grp, new THREE.PlaneGeometry(2.5, 1.5), GLASS(a > 0 ? 'lit' : 'dark'), a, 2, d / 2 + .09, { shadow: false }); }
  put(grp, new THREE.PlaneGeometry(1.4, 2.4), T('#2a1a12'), 0, 1.2, d / 2 + .03, { shadow: false });
  const neon = paint(256, 96, (c, w2, h) => { c.clearRect(0, 0, w2, h); c.shadowColor = '#ff3a4a'; c.shadowBlur = 14; words(c, 'OPEN', w2 / 2, h / 2, 64, '#ff5a6a', null, 'Rubik, Arial', 800); });
  put(grp, new THREE.PlaneGeometry(1.5, .56), new THREE.MeshBasicMaterial({ map: neon, transparent: true, color: new THREE.Color('#fff').multiplyScalar(2) }), 3, 2.2, d / 2 + .14, { shadow: false });
  const menu = paint(384, 512, (c, w2, h) => { c.fillStyle = '#1e2a20'; c.fillRect(0, 0, w2, h); c.strokeStyle = '#a07a40'; c.lineWidth = 10; c.strokeRect(5, 5, w2 - 10, h - 10); words(c, "TODAY'S SMOKE", w2 / 2, 44, 34, '#f4ecd2', null, 'Bungee, Impact');
    c.font = '600 22px Rubik, Arial'; c.textAlign = 'left'; c.fillStyle = '#f4ecd2';
    ['ST. LOUIS RIBS ........ dry rub', 'PULLED PORK ........ by the lb', 'BRISKET (till it\'s gone)', 'HUSH PUPPIES', 'RED POTATO SALAD', 'SLAW · FRIES · BEANS', '', 'SAUCES: SWEET, HOT,', '  "THE THESIS DEFENSE"', '', 'NO, WE DON\'T TAKE', 'BEARCAT BUCKS'].forEach((l, i) => c.fillText(l, 22, 96 + i * 34));
    c.font = 'italic 18px Georgia'; c.fillStyle = '#e8c070'; c.textAlign = 'center'; c.fillText('Closed Sundays. The smoker is not.', w2 / 2, h - 22); });
  put(grp, bx(1.5, 2, .12), [T('#3a2a1a'), T('#3a2a1a'), T('#3a2a1a'), T('#3a2a1a'), toon('#fff', { map: menu }), T('#3a2a1a')], -10.6, 1.9, d / 2 + .1, { shadow: false });
  // the narrow ramp up the west end (the reviews mention it)
  put(grp, bx(1.1, .12, 6), CONC(), -w / 2 - .7, .35, d / 2 - 3, { rx: .1, ol: .02 }); put(grp, bx(.05, .9, 6), DARK(), -w / 2 - 1.25, .9, d / 2 - 3, { rx: .1 });
  grp.updateMatrixWorld(true); g.solid(null, [[w / 2, 3.6, d / 2, V(0, 3.6, 0)]], { pos: grp.position, quat: grp.quaternion });
  smoker(g, 69, -98.5, PI / 2 + .1);
  firewoodStack(g, 76.5, -103, 0); firewoodStack(g, 78.6, -103, 0);
  for (const [x, z, yaw] of [[111, -99.5, 0], [117, -99.5, 0]]) onGround(g, () => picnicTable(g, x, z, yaw));
  // the pole sign at the corner, a pig on top of the board
  const sg = new THREE.Group(); sg.position.set(66.5, Y0, -93); const board = paint(512, 256, (c, w2, h) => { c.fillStyle = '#a8231a'; c.fillRect(0, 0, w2, h); c.strokeStyle = '#efe2c2'; c.lineWidth = 10; c.strokeRect(10, 10, w2 - 20, h - 20); words(c, "ADAM'S RIB", w2 / 2, h * .38, 72, '#efe2c2', '#3a0e08'); words(c, 'RIBS · BRISKET · PORK', w2 / 2, h * .7, 30, '#efe2c2', null, 'Rubik, Arial', 800); });
  const bm = toon('#fff', { map: board });
  put(sg, cy(.16, .2, 7.5, 10), DARK(), 0, 3.75, 0); put(sg, bx(4.2, 2.1, .3), [T('#7a1e16'), T('#7a1e16'), T('#7a1e16'), T('#7a1e16'), bm, bm], 0, 6.6, 0, { ry: .5, ol: .03 });
  const pig = new THREE.Group(); pig.position.set(0, 8.1, 0); pig.rotation.y = .5; sg.add(pig); const pink = T('#e88a8a');
  put(pig, new THREE.SphereGeometry(.7, 12, 9).scale(1.4, .9, .9), pink, 0, .2, 0, { ol: .03 }); put(pig, new THREE.SphereGeometry(.42, 10, 8), pink, 1, .35, 0); put(pig, cy(.18, .2, .2, 10), T('#d06a6a'), 1.42, .3, 0, { rz: PI / 2 }); for (const [lx, lz] of [[-.5, -.3], [-.5, .3], [.5, -.3], [.5, .3]]) put(pig, cy(.1, .1, .5, 6), pink, lx, -.4, lz);
  shadowAll(sg); topple(g, sg, .2, 3.6, .2, { name: 'Pole sign', points: 150, release: { mass: 160 }, onRelease() { g.say("Adam's Rib's pig is down. Nobody tell Adam."); } });
}
function firewoodStack(g, x, z, yaw) { // oak and hickory splits for the smoker, stacked between two posts; burst on contact
  const grp = new THREE.Group(); grp.position.set(x, Y0 + .55, z); grp.rotation.y = yaw; const bark = T('#5a3e28'), end = T('#c49a6a');
  for (let r = 0; r < 4; r++) for (let k = 0; k < 6 - (r % 2); k++) { const lx = -.85 + k * .34 + (r % 2) * .17; put(grp, cy(.15, .15, .9, 7), bark, lx, -.4 + r * .27, 0, { rx: PI / 2, shadow: true }); put(grp, new THREE.CircleGeometry(.13, 7), end, lx, -.4 + r * .27, .46, { shadow: false }); }
  for (const s of [-1, 1]) put(grp, bx(.1, 1.3, .1), T('#4a3a2a'), s * 1.05, 0, 0);
  const b = new CANNON.Body({ mass: 80, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.05, .55, .45))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 10, fragile: 2.5, name: 'Woodpile', mat: 'wood', points: 30, size: 1, onBreak() { g.S.remove(grp); g.W.removeBody(b); P.splinter(g, grp.position.clone(), 14, 'wood', .9, 1.2); } });
}
// a black barrel smoker on a little trailer: firebox, stack, warming box. It smokes the whole match. Ram it and it
// shoves (it's heavy); wreck it and the lid flies, ribs go everywhere, and a cloud of hickory smoke rolls out
function smoker(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, Y0 + 1.15, z); grp.rotation.y = yaw; const blk = M('smokerBlk', () => toon('#26262a')), rust = T('#5a3a28');
  put(grp, cy(.8, .8, 3.2, 18), blk, 0, .35, 0, { rz: PI / 2, ol: .03 }); put(grp, cy(.82, .82, .1, 18), rust, -1.0, .35, 0, { rz: PI / 2 }); put(grp, cy(.82, .82, .1, 18), rust, 1.0, .35, 0, { rz: PI / 2 });
  put(grp, bx(1.2, 1.2, 1.2), blk, 2.1, .2, 0, { ol: .03 }); put(grp, bx(.8, .5, .05), T('#8a2a14'), 2.1, .05, .62); // the firebox, its door glowing round the edges
  put(grp, cy(.18, .18, 2.2, 10), blk, -1.7, 1.6, 0, { ol: .02 }); put(grp, cy(.28, .2, .2, 10), blk, -1.7, 2.75, 0);
  put(grp, bx(3.6, .1, 1.5), DARK(), .3, -.55, 0); for (const s of [-1, 1]) put(grp, cy(.38, .38, .2, 14), T('#141414'), .3, -.75, s * .85, { rx: PI / 2 });
  put(grp, bx(1.6, .08, .08), DARK(), -2.7, -.55, 0); put(grp, bx(.12, .5, .12), DARK(), -3.4, -.85, 0);
  put(grp, cy(.06, .06, 2.4, 6), chrome(), 0, 1.25, .78, { rz: PI / 2 }); // the lid's handle bar
  const b = new CANNON.Body({ mass: 700, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(2.2, .95, .9)), new CANNON.Vec3(.2, -.1, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  const stack = () => grp.localToWorld(V(-1.7, 2.9, 0));
  g.smoker = { grp, stack, alive: true };
  return new Breakable(g, { obj: grp, body: b, hp: 220, name: 'BBQ smoker', mat: 'metal', points: 300, size: 2.2,
    onBreak() {
      g.smoker.alive = false; const at = grp.position.clone().add(V(0, 1, 0));
      for (let i = 0; i < 26; i++) g.fx.emit('smoke', at.clone().add(V(rnd(-1.5, 1.5), rnd(0, 1), rnd(-1, 1))), { vel: V(rnd(-2, 2), rnd(2, 5), rnd(-2, 2)), size: 1, grow: 4, life: 3, shade: .55 });
      for (let i = 0; i < 18; i++) g.fx.emit('dust', at.clone(), { vel: V(rnd(-6, 6), rnd(4, 10), rnd(-6, 6)), size: .28, grow: 0, life: rnd(1.2, 2), tint: pick(['#6a2a14', '#8a3a1a', '#4a1a0e']), grav: 9.8 }); // ribs
      g.fx.sparks(at, 30); sfx.boom(.5, at); g.say('SMOKED! The ribs are airborne.', 2.2);
    } });
}

// ---------- the railroad down 12th Street, its crossings, and the freight that comes through ----------
function railroad(g) {
  const z0 = -420, z1 = 420, top = Y0 + .34, far = 700; // the ties stop at 420 m, too fine to see from here; the rails go on
  const tie = new THREE.BoxGeometry(2.6, .18, .24), n = Math.floor((z1 - z0) / .62), ties = new THREE.InstancedMesh(tie, T('#4a3a2e'), n), m4 = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m4.makeRotationY(rnd(-.03, .03)); m4.setPosition(RX + rnd(-.04, .04), top + .05, z0 + i * .62); ties.setMatrixAt(i, m4); }
  ties.receiveShadow = true; g.add(ties); (g.noBake || (g.noBake = [])).push(ties);
  const steel = M('rail', () => new THREE.MeshStandardMaterial({ color: '#8a8680', metalness: .8, roughness: .35 }));
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(.1, .17, far * 2), steel); r.position.set(RX + s * .72, top + .23, 0); r.castShadow = true; g.add(r); const b = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, far * 2), steel); b.position.set(RX + s * .72, top + .16, 0); g.add(b); }
  // crossing panels where State Street and the Sparks walk, and the way to Kaneko's courtyard, go over
  for (const [cz, len] of [[STATE.z, STATE.w], [20, 6]]) { const p = new THREE.Mesh(new THREE.BoxGeometry(3.4, .12, len), CONC()); p.position.set(RX, top + .26, cz); p.receiveShadow = true; g.add(p); }
}
function crossing(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = yaw; g.add(grp);
  put(grp, cy(.09, .11, 4.4, 8), T('#e8e8e8'), 0, 2.2, 0, { ol: .02 });
  const buck = M('buck', () => toon('#fff', { side: THREE.DoubleSide, map: paint(256, 64, (c, w, h) => { c.fillStyle = '#f4f4ee'; c.fillRect(0, 0, w, h); c.strokeStyle = '#111'; c.lineWidth = 4; c.strokeRect(2, 2, w - 4, h - 4); words(c, 'RAILROAD', w / 2, h * .55, 34, '#111', null); }) }));
  for (const r of [.62, -.62]) put(grp, new THREE.PlaneGeometry(2.4, .48), buck, 0, 4.1, .12, { rz: r, shadow: false });
  put(grp, bx(1.5, .12, .12), DARK(), 0, 3.1, .1);
  const lamps = [-1, 1].map(s => { const l = new THREE.Mesh(new THREE.CircleGeometry(.2, 14), new THREE.MeshBasicMaterial({ color: '#3a0808' })); l.position.set(s * .62, 3.1, .21); grp.add(l); put(grp, cy(.24, .24, .22, 14, 1), DARK(), s * .62, 3.18, .2, { rx: PI / 2 }); return l; });
  put(grp, bx(.5, .7, .4), T('#d8d8d0'), 0, .35, 0, { ol: .02 });
  const b = g.solid(null, [[.15, 2.2, .15, V(0, 2.2, 0)]], { pos: grp.position, quat: grp.quaternion });
  new Breakable(g, { obj: grp, body: b, hp: 30, name: 'Crossing signal', points: 120, size: 2, release: { mass: 80 }, keep: lamps });
  (g.noBake || (g.noBake = [])).push(...lamps);
  return lamps;
}
// cars of the freight: a road switcher and boxcars of what the Willamette Valley actually grows
const FREIGHT = [['loco', 18], ['GRASS SEED', 15, '#6a7a3a', 'GRASS SEED CAPITAL OF THE WORLD'], ['HAZELNUTS', 15, '#8a5a32', "OREGON'S STATE NUT · HANDLE WITH NUTS"], ['tank', 14, '#2a2a2e', 'CORN SYRUP · NON-POTABLE · VERY POTABLE'],
  ['MARIONBERRIES', 15, '#4a2a5a', 'FRAGILE · DO NOT HUMP'], ['FROZEN FRIES', 15, '#e8e2d0', 'KEEP BELOW 0°F'], ['HOPS', 15, '#3a6a3a', 'FOR THE BREWERIES · DO NOT TASTE']];
function freightCar(g, [kind, len, col, line]) {
  const grp = new THREE.Group(); g.add(grp); const under = DARK();
  put(grp, bx(2.9, .5, len - .6), under, 0, 1.15, 0); for (const s of [-1, 1]) for (const a of [-.32, .32]) put(grp, cy(.45, .45, .25, 12), T('#1a1a1c'), s * .75, .55, a * len, { rz: PI / 2 });
  if (kind === 'loco') {
    const liv = paint(1024, 256, (c, w, h) => { c.fillStyle = '#1e3a6a'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8b020'; c.fillRect(0, h * .62, w, h * .1); c.fillStyle = '#f4f0e0'; c.fillRect(0, h * .72, w, h * .04); words(c, 'CASCADIA FREIGHT', w * .45, h * .36, 70, '#e8b020', '#0a1a3a'); words(c, '4215', w * .9, h * .36, 50, '#f4f0e0', null); grime(c, w, h, 700, .14); });
    const lm = toon('#fff', { map: liv });
    put(grp, bx(3, 3, len - 6), [lm, lm, T('#2a3a5a'), under, T('#1e3a6a'), T('#1e3a6a')], 0, 3, -2, { ol: .03 });
    put(grp, bx(3.1, 3.4, 3.4), T('#1e3a6a'), 0, 3.2, len / 2 - 4.2, { ol: .03 }); put(grp, bx(2.7, .9, .1), T('#18242c'), 0, 4.2, len / 2 - 2.45, { rx: -.15 });
    put(grp, bx(3, 1.5, 1.6), T('#e8b020'), 0, 2.3, len / 2 - 1.2, { ol: .03 }); put(grp, new THREE.CircleGeometry(.3, 14), glowM('#fff2c0', 5), 0, 3.4, len / 2 - 2.38, { shadow: false });
    for (const s of [-1, 1]) put(grp, new THREE.CircleGeometry(.15, 10), glowM('#fff2c0', 4), s * 1, 2.2, len / 2 - .38, { shadow: false });
    put(grp, bx(3, .7, .6), DARK(), 0, 1.1, len / 2 - .2, { rx: .5 }); put(grp, cy(.25, .3, .5, 10), DARK(), 0, 4.75, -3);
  } else if (kind === 'tank') {
    put(grp, cy(1.5, 1.5, len - 1.2, 20), M('tank' + col, () => toon(col)), 0, 3.1, 0, { rx: PI / 2, ol: .03 }); for (const s of [-1, 1]) put(grp, new THREE.SphereGeometry(1.5, 16, 8, 0, PI * 2, 0, PI / 2), M('tank' + col, () => toon(col)), 0, 3.1, s * (len / 2 - .6), { rx: s * PI / 2 });
    put(grp, cy(.5, .5, .5, 12), M('tank' + col, () => toon(col)), 0, 4.7, 0);
    const lab = paint(512, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); words(c, line, w / 2, h / 2, 22, '#f4f0e0', null, 'Rubik, Arial', 800); });
    for (const s of [-1, 1]) put(grp, new THREE.PlaneGeometry(8, 1), toon('#fff', { map: lab }), s * 1.52, 3.1, 0, { ry: s * PI / 2, shadow: false });
  } else {
    const side = paint(1024, 256, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 26) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, 0, 3, h); } const lt = new THREE.Color(col).getHSL({}).l > .5;
      words(c, kind, w * .5, h * .38, 72, lt ? '#a8231a' : '#f4ecd2', lt ? '#3a0e08' : null); words(c, line, w * .5, h * .66, 24, lt ? '#2a2a30' : '#f4ecd2', null, 'Rubik, Arial', 800);
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(w * .42, h * .08, w * .16, h * .84); grime(c, w, h, 800, .16); for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(${pick(['230,60,90', '60,160,230', '250,220,60', '255,255,255'])},.55)`; c.font = `900 ${rnd(26, 44)}px Impact`; c.save(); c.translate(rnd(0, w), rnd(h * .5, h)); c.rotate(rnd(-.3, .3)); c.fillText(pick(['CLASS OF 26', 'GO CATS', 'ZOOM', '♥ SALEM', 'TAGG']), 0, 0); c.restore(); } });
    const m = toon('#fff', { map: side }); put(grp, bx(3, 3.4, len - .6), [m, m, T('#5a5a5e'), under, M('end' + col, () => toon(col)), M('end' + col, () => toon(col))], 0, 3.1, 0, { ol: .03 });
  }
  return grp;
}
function setupTrain(g) {
  railroad(g);
  const lamps = [...crossing(g, RX - 4.6, STATE.z + 8.5, 0), ...crossing(g, RX + 4.6, STATE.z - 8.5, PI), ...crossing(g, RX - 4.4, 14, 0), ...crossing(g, RX + 4.4, 26, PI)];
  const cars = FREIGHT.map(f => freightCar(g, f)), lens = FREIGHT.map(f => f[1]), top = Y0 + .34;
  const bodies = cars.map((c, i) => { const b = new CANNON.Body({ type: CANNON.Body.KINEMATIC, mass: 0 }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.6, 2.3, lens[i] / 2))); b.position.set(RX, top + 2.6, -600); b.userData = { name: 'the 4:15 freight', train: true }; g.W.addBody(b); return b; });
  (g.noBake || (g.noBake = [])).push(...cars);
  const red = new THREE.Color('#ff2a1a').multiplyScalar(4), off = new THREE.Color('#3a0808'), SPEED = 15;
  const E = g.freight = { z: -600, dir: 1, run: false, next: rnd(30, 45), hit: new Set(), bellT: 0, rumbleT: 0, warned: false, horned: 0, length: lens.reduce((a, b) => a + b + 1, 0) };
  const place = () => { let o = 0; cars.forEach((c, i) => { const cz = E.z - E.dir * (o + lens[i] / 2); o += lens[i] + 1; c.position.set(RX, top, cz); c.rotation.y = E.dir > 0 ? 0 : PI; bodies[i].position.set(RX, top + 2.6, cz); bodies[i].velocity.set(0, 0, E.run ? E.dir * SPEED : 0); }); };
  place();
  // bots keep off the track only near the train itself (and the stretch it's about to cover), not the whole line for
  // the 45 s it takes to pass: a line-long no-go pinned trucks on the far side against the edge of town
  const prev = g.danger; g.danger = (x, z) => {
    if (prev && prev(x, z)) return true; if (!E.run || Math.abs(x - RX) > 4.8) return false;
    const tail = E.z - E.dir * E.length, a = Math.min(E.z, tail) - (E.dir < 0 ? 35 : 8), b = Math.max(E.z, tail) + (E.dir > 0 ? 35 : 8); return z > a && z < b;
  };
  (g.tickers || (g.tickers = [])).push(dt => {
    const me = g.truck?.center();
    if (!E.run) {
      E.next -= dt; const warn = E.next < 6, on = Math.floor(g.time * 2.4) % 2;
      lamps.forEach((l, i) => l.material.color.copy(warn && (i % 2 ? on : !on) ? red : off));
      if (warn) {
        if (!E.warned) { E.warned = true; g.say('Crossing bells on 12th Street: freight coming through'); }
        if ((E.bellT -= dt) <= 0) { E.bellT = .42; sfx.crossingBell(V(RX, 3, me ? Math.max(-80, Math.min(80, me.z)) : 0)); }
      }
      if (E.next <= 0) { E.run = true; E.z = -E.dir * 300; E.hit.clear(); E.horned = 0; }
    } else {
      E.z += E.dir * SPEED * dt; const tail = E.z - E.dir * E.length;
      lamps.forEach((l, i) => l.material.color.copy((Math.floor(g.time * 2.4) + i) % 2 ? red : off));
      // two long, a short, a long for each crossing, the way they do it on 12th Street at all hours
      if (E.horned < 2 && Math.abs(E.z - (E.horned ? 20 : STATE.z)) < 120 && Math.sign((E.horned ? 20 : STATE.z) - E.z) === E.dir) { const hz = E.z; E.horned++; sfx.trainHorn(V(RX, 4, hz)); g.after(1.4, () => sfx.trainHorn(V(RX, 4, E.z))); }
      if ((E.rumbleT -= dt) <= 0) { E.rumbleT = .3; if (me) { const at = V(RX, 1, Math.max(Math.min(E.z, tail), Math.min(Math.max(E.z, tail), me.z))); sfx.rumble(at); g.quake?.(at, .3, 30, 450); } }
      if (Math.random() < dt * 6) g.fx.emit('smoke', V(RX, top + 5.3, E.z - E.dir * 3), { vel: V(0, 3, -E.dir * 4), size: 1, grow: 3, life: 1.4, shade: .3, opacity: .5 });
      const lo = Math.min(E.z, tail) - 1.5, hi = Math.max(E.z, tail) + 1.5;
      for (const t of g.trucks) {
        if (t.dead || E.hit.has(t)) continue; const c = t.center();
        if (c.z > lo && c.z < hi && Math.abs(c.x - RX) < 3.1 && c.y < top + 5.6) {
          E.hit.add(t); const side = Math.sign(c.x - RX) || 1, dir = V(side * .7, .35, E.dir).normalize();
          t.hit(c.clone().add(V(0, 0, -E.dir * 1.2)), dir, 120, 1.4, 'ram', null); t.push(c, dir, 4800); g.stampEvent('freight', null, t); t.damage(55, 'Hit by the 4:15 freight');
          g.fx.sparks(c, 40); sfx.crunch(2, c); g.fx.shake = Math.max(g.fx.shake, t === g.truck ? 1 : .4); g.say(`${t.name} lost an argument with the 4:15 freight`);
        }
      }
      for (const br of g.breakables) { if (br.broken) continue; const c = br.center(); if (c.z > lo && c.z < hi && Math.abs(c.x - RX) < 2.8 && c.y < top + 5) br.hit(c, V(0, .3, E.dir), 9999, 1, 'ram', null); }
      if (Math.abs(tail) > 300 && Math.sign(tail) === E.dir) { E.run = false; E.dir = -E.dir; E.next = rnd(55, 85); E.warned = false; E.z = E.dir * -600; }
    }
    place();
  });
}

// ---------- the Sky Bridge over the tracks and 12th Street, to Kaneko ----------
// From Pat's photo of the real one, opened to the sky: a long straight walk between white crossed-steel frames, fence wire, dark red
// handrails, and grey diamonds in a pale floor. No turn anywhere: a grass bank up from the lawn (skyBank), straight over, a grass bank
// down by the lot. High enough for the freight to pass under. The frames turn trucks aside (slick, glance.js).
function skyBridge(g) {
  const { z, w, deck, x0, x1 } = SKY, H = deck - Y0, a = x0 - 1, b = x1 + 1, L = b - a, cx = (a + b) / 2, grp = new THREE.Group(), no = new THREE.Quaternion(); g.add(grp);
  const white = M('skySteel', () => toon('#f0efea')), red = M('skyRail', () => toon('#8a1f26'));
  const floor = tiled('skyFloor', (c, cw, h) => { c.fillStyle = '#d2ccbf'; c.fillRect(0, 0, cw, h); speckle(c, cw, h, 5000, ['rgba(90,84,74,.16)', 'rgba(255,255,255,.22)', 'rgba(140,120,96,.14)'], 2);
    c.fillStyle = '#a89f8f'; c.fillRect(0, 0, cw, 10); c.fillRect(0, h - 10, cw, 10); c.fillRect(0, 0, 10, h); // the border strips and a band across between diamonds
    c.fillStyle = '#85878a'; c.beginPath(); c.moveTo(cw * .1, h / 2); c.lineTo(cw * .52, h * .16); c.lineTo(cw * .94, h / 2); c.lineTo(cw * .52, h * .84); c.fill(); speckle(c, cw, h, 900, ['rgba(255,255,255,.12)', 'rgba(0,0,0,.08)'], 2); }, 512, 512);
  const n = Math.round(L / 7.3), top = new THREE.PlaneGeometry(L, w - .5); top.attributes.uv.array.forEach((v, i, A) => { if (i % 2 === 0) A[i] = v * n; }); // a diamond every 7 m, one across
  put(grp, top, floor, cx, deck + .03, z, { rx: -PI / 2 }).userData.ground = true;
  put(grp, bx(L - .1, .7, w), white, cx, deck - .33, z, { ol: .03 }); g.solid(null, [[L / 2, .3, w / 2]], { pos: V(cx, deck - .28, z), quat: no });
  // the frames: posts and big crossed diagonals between two chords, all one mesh; the handrails another; fence wire behind
  const steel = [], rails = [], bar = (list, x, y, zz, len, t, rz, d = t) => { const q = bx(len, t, d); q.rotateZ(rz); q.translate(x, y, zz); list.push(q); };
  const F = 2.7, bays = Math.round((x1 - x0) / 3.3), st = (x1 - x0) / bays, ang = Math.atan2(F, st), dl = Math.hypot(F, st);
  for (const s of [-1, 1]) {
    const zz = z + s * (w / 2 - .2);
    bar(steel, (x0 + x1) / 2, deck + F + .12, zz, x1 - x0 + .3, .26, 0, .3); bar(steel, (x0 + x1) / 2, deck + .16, zz, x1 - x0 + .3, .26, 0, .3);
    for (const x of [x0, x1]) bar(steel, x, deck + F / 2, zz, .3, F, 0, .3); // (a post at each end only: between them it's all diagonals, like the real one)
    for (let k = 0; k < bays; k++) for (const e of [-1, 1]) bar(steel, x0 + (k + .5) * st, deck + .14 + F / 2, zz + e * .05, dl, .24, e * ang, .16);
    for (const y of [.75, 1.1]) bar(rails, (x0 + x1) / 2, deck + y, zz - s * .24, x1 - x0, .07, 0);
    put(grp, new THREE.PlaneGeometry(x1 - x0, F), M('skyFence', () => { const t = paint(64, 64, (c) => { c.clearRect(0, 0, 64, 64); c.strokeStyle = '#e4e6e4'; c.lineWidth = 5; for (const [q, r] of [[0, 64], [64, 0]]) { c.beginPath(); c.moveTo(q, 0); c.lineTo(r, 64); c.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((x1 - x0) / .32, F / .32);
      return Object.assign(toon('#fff', { map: t }), { alphaTest: .4, side: THREE.DoubleSide }); }), (x0 + x1) / 2, deck + .14 + F / 2, zz + s * .12, { shadow: false }).userData.camThrough = true;
    g.solid(null, [[(x1 - x0) / 2, F / 2 + .1, .16]], { pos: V((x0 + x1) / 2, deck + F / 2 + .1, zz), quat: no, userData: { slick: true, mat: 'metal' } });
  }
  put(grp, mergeGeometries(steel), white, 0, 0, 0, { ol: .02 }).userData.camThrough = true; put(grp, mergeGeometries(rails), red, 0, 0, 0, { shadow: false }).userData.camThrough = true;
  // where each bank stops: a brick wall across it, its top sloping with the grass on both sides
  for (const x of [x0 - .1, x1 + .1]) {
    const run = H / SKY.side, half = w / 2 + .4 + run, sh = new THREE.Shape(); sh.moveTo(-half, 0); sh.lineTo(-w / 2 - .4, H - .02); sh.lineTo(w / 2 + .4, H - .02); sh.lineTo(half, 0);
    const wall = new THREE.ExtrudeGeometry(sh, { depth: 1.8, bevelEnabled: false }); wall.translate(0, 0, -.9); wall.rotateY(PI / 2);
    wall.attributes.uv.array.forEach((v, i, A) => { A[i] = v / 2.4; }); put(grp, wall, BRICK(), x, Y0, z, { ol: .03 });
    const parts = [[.9, H / 2 - .1, w / 2 + .4, 0, H / 2 - .1, 0]]; for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const d = (k + .5) * run / 6, h = H - d * SKY.side - .55; if (h > .3) parts.push([.9, h / 2, run / 12, 0, h / 2, s * (w / 2 + .4 + d)]); }
    for (const [hx, hy, hz, , py, pz] of parts) g.solid(null, [[hx, hy, hz]], { pos: V(x, Y0 + py, z + pz), quat: no, userData: { slick: true } });
  }
  put(grp, bx(.9, H - .9, 2.4), CONC(), RX + 5.5, Y0 + (H - .9) / 2, z, { ol: .03 }); put(grp, bx(1.3, .5, w - .6), CONC(), RX + 5.5, deck - .92, z, { ol: .02 }); // one pier, between the tracks and the street
  g.solid(null, [[.45, H / 2 - .3, 1.2]], { pos: V(RX + 5.5, Y0 + H / 2 - .3, z), quat: no, userData: { slick: true } });
  // rivals: which side of the tracks they're on or up on the bridge, and the way between (bot.js)
  const up = p => p.y > deck - .6 && p.x > a - 1 && p.x < b + 1 && Math.abs(p.z - z) < w / 2 + 1;
  g.floorOf = p => up(p) ? 'bridge' : p.x < RX ? 'west' : 'east'; g.aloft = up;
  // the banks are open ground, so rivals may join a route wherever they can see the next point; steps up of under 2.4 m, or they think they fell off (bot.js)
  const on = (x, zz = z) => V(x, g.heightAt(x, zz), zz), A = [on(16), on(33), on(41), on(50), V(x0 + 8, deck, z)], B = [on(119), on(105), on(97), on(88), V(x1 - 8, deck, z)], back = R => [...R].reverse();
  const wn = [on(48, 12), on(48, 32), on(46.5, 42), on(47.5, 49), ...A.slice(3)], ws = [on(-8, 83), on(14, 83), on(34, 84), on(48, 83), on(46.5, 68), on(47.5, 61), ...A.slice(3)]; // straight up the sides, from the lawns north and south of the bank
  const bs = [on(77, 8), on(77, 45), on(79, 84), on(97, 86), on(97, 70), on(94, 62), ...B.slice(3)]; // up 12th Street, under the bridge, and up from the lot
  g.routes = { 'west>bridge': [[on(2, 57), ...A], wn, ws], 'bridge>west': back(A), 'east>bridge': bs, 'bridge>east': back(B) };
}

// ---------- Kaneko Commons: the residential college across the tracks ----------
// A U of four-storey wings round a courtyard open to the west and the Sky Bridge: brick below, buff above, balconies on
// the courtyard (the rooms with balcony doors), standing-seam gables, and a corner tower with a copper cap.
function kaneko(g) {
  const { x0, x1, z0, z1, wing } = KAN, w = x1 - x0, seam = SEAM('#5e6c68');
  const common = { floors: 4, fh: 3.3, wall: BRICK(), upper: BUFF(), upperFrom: 1, win: 'sq', roof: 'gable', roofH: 3, roofM: seam, course: STONE(), winW: 1.3 };
  hall(g, { ...common, x: (x0 + x1) / 2, z: z0 + wing / 2, yaw: 0, w, d: wing, balconies: ['+z'] });
  hall(g, { ...common, x: (x0 + x1) / 2, z: z1 - wing / 2, yaw: PI, w, d: wing, balconies: ['+z'] });
  hall(g, { ...common, x: x1 - wing / 2, z: 0, yaw: -PI / 2, w: z1 - z0 - wing * 2, d: wing, entry: 'glass', entryW: 9, entryFloors: 2, name: 'KANEKO COMMONS', sub: 'RESIDENTIAL COLLEGE · 2006', balconies: [] });
  const tg = new THREE.Group(); tg.position.set(x0 + 3, Y0, z0 + 3); g.add(tg); const H = .7 + 4 * 3.3;
  tower(tg, 0, 0, 6.5, 0, H + 4.5, 4.2, BUFF(), COPPER());
  for (let f = 0; f < 4; f++) for (const F of [facesOf(6.5, 6.5)['-x'], facesOf(6.5, 6.5)['-z']]) windowAt(tg, F, 0, 2.3 + f * 3.3, 1.6, 2, 'tall');
  g.solid(null, [[3.25, (H + 4.5) / 2, 3.25]], { pos: V(x0 + 3, Y0 + (H + 4.5) / 2, z0 + 3), quat: new THREE.Quaternion() });
  // a stone monument at the courtyard mouth
  const mg = new THREE.Group(); mg.position.set(x0 - 1, Y0, -20); mg.rotation.y = -PI / 2; g.add(mg);
  put(mg, new Box(4.4, 1.2, .9), BRICK(), 0, .6, 0, { uv: 2.4, ol: .03 }); put(mg, new THREE.PlaneGeometry(3.8, 3.8 * 96 / 512), namePlate('KANEKO', 'quiet hours 10 pm · this means trucks'), 0, .7, .46, { shadow: false });
  topple(g, mg, 2.2, .6, .45, { name: 'Kaneko sign', mat: 'stone', points: 60, release: { mass: 180 } }); // bowls over: it stands in the courtyard's mouth
}

// ---------- Goudy Commons: the dining hall on the Mill Stream ----------
// Glass all round under a big butterfly roof on timber posts, so you can see everyone eating: long tables, the serving
// line, pendant lamps. A patio on the stream side with umbrella tables, and the day's board out front.
function goudy(g) {
  const x = -49.5, z = 28, w = 28, d = 16, h = 6.2, grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = PI; g.add(grp);
  const timber = M('timber', () => toon('#b47c4a')), glass = M('goudyGlass', () => new THREE.MeshStandardMaterial({ color: '#a8c8d8', roughness: .08, metalness: .25, transparent: true, opacity: .32, depthWrite: false }));
  put(grp, bx(w + .4, .5, d + .4), STONE(), 0, .25, 0, { ol: .02 });
  put(grp, new THREE.PlaneGeometry(w, d), T('#c8a878'), 0, .52, 0, { rx: -PI / 2, shadow: false }); // the floor
  for (const [Fk, L] of [['+z', w], ['-z', w], ['+x', d], ['-x', d]]) { const F = facesOf(w, d)[Fk]; let [px, pz] = at(F, 0, 0); put(grp, new THREE.PlaneGeometry(L, h - .5), glass, px, .5 + (h - .5) / 2, pz, { ry: F.ry, shadow: false });
    for (let k = 0; k <= Math.round(L / 2.4); k++) { [px, pz] = at(F, -L / 2 + k * L / Math.round(L / 2.4), .02); put(grp, bx(.1, h - .5, .14), DARK(), px, .5 + (h - .5) / 2, pz, { ry: F.ry, shadow: false }); }
    [px, pz] = at(F, 0, .02); put(grp, bx(L, .1, .14), DARK(), px, 2.9, pz, { ry: F.ry, shadow: false }); }
  // inside: tables, the serving counter, pendant lights
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) { const tx = -10 + k * 6.4, tz = -4.5 + r * 3.4; put(grp, bx(4.2, .1, 1.1), timber, tx, 1.3, tz); put(grp, bx(4, .74, .8), DARK(), tx, .9, tz, { shadow: false }); for (const s of [-1, 1]) put(grp, bx(4, .45, .4), T('#3a5a7a'), tx, .78, tz + s * .85, { shadow: false }); }
  put(grp, bx(18, 1.1, 1.2), T('#d8d4ca'), 0, 1.05, -d / 2 + 1.6); put(grp, bx(18, .7, .6), M('sneeze', () => new THREE.MeshBasicMaterial({ color: '#d8ecf4', transparent: true, opacity: .4, depthWrite: false })), 0, 1.95, -d / 2 + 1.4, { shadow: false });
  for (let k = 0; k < 8; k++) { put(grp, cy(.01, .01, 1.6, 4), DARK(), -10.5 + k * 3, h - .4, 0, { shadow: false }); put(grp, new THREE.SphereGeometry(.3, 10, 6, 0, PI * 2, 0, PI / 2), glowM('#ffe0a0', 1.6), -10.5 + k * 3, h - 1.2, 0, { rx: PI, shadow: false }); }
  // timber posts and the butterfly roof: two wings lifting to the eaves, a deep overhang
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) put(grp, cy(.2, .22, h + 1, 10), timber, -w / 2 + 1 + k * (w - 2) / 6, (h + 1) / 2, s * (d / 2 + .45), { ol: .02 });
  for (const s of [-1, 1]) { const rw = d / 2 + 3.4, ang = .14; put(grp, bx(w + 6, .45, rw), timber, 0, h + .5 + Math.sin(ang) * rw / 2, s * rw / 2, { rx: s * -ang, ol: .03 }); put(grp, bx(w + 6.1, .16, rw + .05), SEAM('#7a8288'), 0, h + .8 + Math.sin(ang) * rw / 2, s * rw / 2, { rx: s * -ang }); }
  const sign = paint(1024, 128, (c, w2, h2) => { c.clearRect(0, 0, w2, h2); words(c, 'GOUDY COMMONS', w2 / 2, h2 / 2, 80, '#f4ecd2', '#3a2a1a', 'Georgia, serif', 700); });
  put(grp, new THREE.PlaneGeometry(14, 1.75), new THREE.MeshBasicMaterial({ map: sign, transparent: true, depthWrite: false }), 0, h + 1.15, d / 2 + 3.42, { rx: -.14, shadow: false });
  grp.updateMatrixWorld(true); g.solid(null, [[w / 2 + .2, h / 2 + .5, d / 2 + .7, V(0, h / 2, 0)]], { pos: grp.position, quat: grp.quaternion });
  // the patio: umbrella tables and the board
  for (const [px, pz] of [[-59.5, 15], [-53.5, 13.5], [-47.5, 15], [-41.5, 13.5]]) cafeTable(g, px, pz, pick(['#8a1a20', '#e8b830', '#2a5a8a']));
  sandwichBoard(g, -50.5, 9.5, PI, ['TODAY AT GOUDY', 'Marionberry pancakes', 'Hazelnut everything', 'Mystery stir-fry (Tues.)', 'NO TRUCKS IN THE LINE']);
}
function cafeTable(g, x, z, col) { // a round patio table under an umbrella: light, punted out of the way
  const grp = new THREE.Group(); grp.position.set(x, Y0 + .4, z); const um = M('umb' + col, () => toon(col));
  put(grp, cy(.5, .5, .06, 14), T('#3a3a3e'), 0, .36, 0); put(grp, cy(.04, .04, 2.4, 6), T('#d8d4ca'), 0, .9, 0); put(grp, cy(.3, .32, .06, 10), T('#3a3a3e'), 0, -.37, 0);
  put(grp, new THREE.ConeGeometry(1.4, .6, 8), um, 0, 2.1, 0, { ol: .02 });
  const b = new CANNON.Body({ mass: 14, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(.5, .35, .8, 8)); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 25, name: 'Patio table', mat: 'metal', points: 15, size: .8 });
}
function sandwichBoard(g, x, z, yaw, lines) {
  const grp = new THREE.Group(); grp.position.set(x, Y0 + .55, z); grp.rotation.y = yaw;
  const t = paint(256, 384, (c, w, h) => { c.fillStyle = '#1e2a20'; c.fillRect(0, 0, w, h); c.strokeStyle = '#9a7a4a'; c.lineWidth = 12; c.strokeRect(6, 6, w - 12, h - 12); words(c, lines[0], w / 2, 46, 26, '#f4ecd2', null, 'Bungee, Impact'); c.font = '600 21px Rubik, Arial'; c.fillStyle = '#f0e8d0'; c.textAlign = 'center'; lines.slice(1).forEach((l, i) => { c.fillStyle = i === lines.length - 2 ? '#ffb040' : '#f0e8d0'; c.fillText(l, w / 2, 110 + i * 56); }); });
  const fm = toon('#fff', { map: t });
  for (const s of [-1, 1]) put(grp, bx(.7, 1.05, .04), [T('#5a4030'), T('#5a4030'), T('#5a4030'), T('#5a4030'), fm, fm], 0, 0, s * .16, { rx: s * .16 });
  const b = new CANNON.Body({ mass: 6, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.36, .52, .25))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 8, name: 'Sandwich board', mat: 'wood', points: 10, size: .5 });
}

// ---------- the halls ----------
function halls(g) {
  // Waller Hall, 1867: the oldest university building in use west of the Mississippi. Handmade brick from Quad clay,
  // round-headed windows under stone hoods, quoins, a hipped slate roof, and the tower in the middle.
  const wl = hall(g, { x: -45.5, z: -56, yaw: PI, w: 34, d: 15, floors: 3, fh: 4, win: 'arch', roof: 'hip', roofH: 4, wall: OLDBRICK(), quoins: true, chim: 2, entry: 'arch', entryW: 4.4, name: 'WALLER HALL', sub: 'UNIVERSITY HALL · 1867', cols: 9, sideCols: 4 });
  tower(wl.grp, 0, 0, 6, wl.H - 1, 9, 6, OLDBRICK(), SLATE());
  const clockT = paint(256, 256, (c, w, h) => { c.fillStyle = '#f4efe0'; c.beginPath(); c.arc(w / 2, h / 2, w * .46, 0, 7); c.fill(); c.strokeStyle = '#2a2420'; c.lineWidth = 8; c.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; c.lineWidth = k % 3 ? 4 : 9; c.beginPath(); c.moveTo(w / 2 + Math.sin(a) * w * .36, h / 2 - Math.cos(a) * h * .36); c.lineTo(w / 2 + Math.sin(a) * w * .42, h / 2 - Math.cos(a) * h * .42); c.stroke(); } });
  g.clocks = [];
  for (const F of Object.values(facesOf(6, 6))) { const [px, pz] = at(F, 0, .05); put(wl.grp, new THREE.CircleGeometry(1.25, 24), toon('#fff', { map: clockT }), px, wl.H + 3.6, pz, { ry: F.ry, shadow: false }); clockHands(g, wl.grp, F, px, wl.H + 3.6, pz, 1.25); }
  hall(g, { x: -4.5, z: -59, yaw: PI, w: 22, d: 13, floors: 3, fh: 3.8, win: 'sq', roof: 'flat', entry: 'arch', entryW: 4, name: 'EATON HALL', sub: '1909', cols: 6, sideCols: 3 });
  hall(g, { x: 32.5, z: -58.5, yaw: PI, w: 22, d: 14, floors: 3, fh: 3.8, win: 'tall', roof: 'flat', penthouse: true, entry: 'glass', entryW: 7, name: 'COLLINS SCIENCE CENTER', cols: 7, sideCols: 4 });
  const lib = hall(g, { x: -37, z: -28, yaw: 0, w: 24, d: 14, floors: 2, fh: 4.4, win: 'tall', roof: 'hip', roofH: 3.6, roofM: SEAM('#62766c'), entry: 'glass', entryW: 8, entryFloors: 2, name: 'MARK O. HATFIELD LIBRARY', cols: 7, sideCols: 4 });
  put(lib.grp, bx(7, 3, 7), [CURTAIN(), CURTAIN(), T('#5a5e64'), DARK(), CURTAIN(), CURTAIN()], 0, lib.H + 3.2, 0, { ol: .03 }); put(lib.grp, hipGeo(7, 7, 1.6, .4), SEAM('#62766c'), 0, lib.H + 4.8, 0, { uv: 2, ol: .03 }); // the reading-room lantern
  hall(g, { x: -104, z: -47.5, yaw: PI / 2, w: 20, d: 20, floors: 3, fh: 3.8, win: 'tall', roof: 'flat', entry: 'glass', entryW: 8, entryFloors: 3, name: 'FORD HALL', cols: 5, sideCols: 5 });
  hall(g, { x: 35, z: 30, yaw: -PI / 2, w: 22, d: 14, floors: 2, fh: 4.2, win: 'tall', roof: 'gable', roofH: 3.4, roofM: SEAM('#5a5e64'), entry: 'glass', entryW: 9, entryFloors: 2, name: 'PUTNAM UNIVERSITY CENTER', cols: 6, sideCols: 4 });
  hall(g, { x: -13, z: 45, yaw: PI, w: 18, d: 22, floors: 2, fh: 5, win: 'arch', roof: 'gable', roofH: 4, entry: 'portico', entryW: 9, entryFloors: 1.5, name: 'SMITH AUDITORIUM', cols: 3, sideCols: 5 });
  hall(g, { x: -93, z: 30, yaw: PI, w: 18, d: 16, floors: 2, fh: 4.2, win: 'sq', roof: 'hip', roofH: 3, roofM: COPPER(), entry: 'glass', entryW: 6, name: 'ROGERS MUSIC CENTER', cols: 5, sideCols: 4 });
  hall(g, { x: -104, z: 75.5, yaw: PI / 2, w: 26, d: 13, floors: 4, fh: 3.3, win: 'sq', roof: 'hip', roofH: 3.4, chim: 2, entry: 'portico', entryW: 7, entryFloors: 1.2, name: 'LAUSANNE HALL', sub: '1920', cols: 8, sideCols: 3 });
  hall(g, { x: 28, z: 108, yaw: PI, w: 32, d: 22, floors: 2, fh: 4.6, win: 'tall', roof: 'vault', roofH: 4.5, roofM: SEAM('#8a2a2a'), entry: 'glass', entryW: 10, entryFloors: 2, name: 'LESTLE J. SPARKS CENTER', sub: 'HOME OF THE BEARCATS', cols: 8, sideCols: 5 });
}
function clockHands(g, grp, F, x, y, z, r) { // real hands that keep (match) time
  const pivot = new THREE.Group(); pivot.position.set(x + Math.sin(F.ry) * .03, y, z + Math.cos(F.ry) * .03); pivot.rotation.y = F.ry; grp.add(pivot);
  const hour = new THREE.Mesh(new THREE.PlaneGeometry(.12, r * .55).translate(0, r * .22, 0), T('#1e1a18')), min = new THREE.Mesh(new THREE.PlaneGeometry(.08, r * .82).translate(0, r * .36, .005), T('#1e1a18'));
  pivot.add(hour, min); (g.noBake || (g.noBake = [])).push(pivot); g.clocks.push({ hour, min });
}

// ---------- Jackson Plaza, the Quad, the Star Trees ----------
function plazaAndQuad(g) {
  // the plaza's clock tower: a brick column with four faces and a copper cap
  const cg = new THREE.Group(); cg.position.set(PLAZA.x, Y0, PLAZA.z); g.add(cg);
  put(cg, new Box(1.8, 6.4, 1.8), BRICK(), 0, 3.2, 0, { uv: 2.4, ol: .03 }); put(cg, bx(2.3, .6, 2.3), STONE(), 0, .3, 0); put(cg, bx(2.2, 1.9, 2.2), STONE(), 0, 7.3, 0, { ol: .03 });
  put(cg, hipGeo(2.2, 2.2, 1.5, .3), COPPER(), 0, 8.3, 0, { ol: .02 });
  const face = M('plazaClock', () => toon('#fff', { map: paint(128, 128, (c, w, h) => { c.fillStyle = '#f4efe0'; c.fillRect(0, 0, w, h); c.strokeStyle = '#2a2420'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, w * .4, 0, 7); c.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; c.fillStyle = '#2a2420'; c.fillRect(w / 2 + Math.sin(a) * w * .33 - 2, h / 2 - Math.cos(a) * h * .33 - 2, 4, 4); } }) }));
  for (const F of Object.values(facesOf(2.2, 2.2))) { const [px, pz] = at(F, 0, .02); put(cg, new THREE.PlaneGeometry(1.6, 1.6), face, px, 7.3, pz, { ry: F.ry, shadow: false }); clockHands(g, cg, F, px, 7.3, pz, .7); }
  g.solid(null, [[.95, 4, .95]], { pos: V(PLAZA.x, Y0 + 4, PLAZA.z), quat: new THREE.Quaternion() });
  for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + .3; onGround(g, () => P.bench(g, PLAZA.x + Math.cos(a) * 7.2, PLAZA.z + Math.sin(a) * 7.2, -a - PI / 2)); }
  // Hatfield Fountain on the Quad: a round basin, a spray, wet stone
  const fg = new THREE.Group(); fg.position.set(QUAD.x, Y0, QUAD.z); g.add(fg);
  put(fg, cy(3.4, 3.6, .6, 32), STONE(), 0, .3, 0, { ol: .03 }); put(fg, cy(3.1, 3.1, .1, 32), M('fountWater', () => new THREE.MeshStandardMaterial({ color: '#5a8aa0', roughness: .05, metalness: .2 })), 0, .5, 0, { shadow: false });
  put(fg, cy(.5, .8, 1.4, 14), STONE(), 0, .9, 0, { ol: .02 }); put(fg, cy(1.2, .5, .3, 18), STONE(), 0, 1.7, 0, { ol: .02 });
  for (const a of [0, PI / 4]) g.solid(null, [[3.3, .7, 1.37]], { pos: V(QUAD.x, Y0 + .7, QUAD.z), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a) }), g.solid(null, [[1.37, .7, 3.3]], { pos: V(QUAD.x, Y0 + .7, QUAD.z), quat: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a) }); // round, and taller than it looks: a truck slides off the rim instead of climbing on
  g.fountain = V(QUAD.x, Y0 + 2, QUAD.z);
  // the Star Trees: a ring of giant sequoias (planted as seedlings over a century ago), trunks too thick to knock down
  const bark = M('redwood', () => toon('#7a3e26')), fol = M('sequoia', () => toon('#4c7448', { vc: true, leafy: 'pine' }));
  for (let k = 0; k < 5; k++) {
    const a = k / 5 * PI * 2 + .2, x = STARS.x + Math.cos(a) * 7.6, z = STARS.z + Math.sin(a) * 7.6, s = rnd(.9, 1.1), tg = new THREE.Group(); tg.position.set(x, Y0, z); tg.rotation.y = rnd(0, 6); g.add(tg);
    put(tg, cy(.55 * s, 1 * s, 22 * s, 12), bark, 0, 11 * s, 0, { ol: .03 }); put(tg, cy(1.2 * s, 1.5 * s, 1, 12), bark, 0, .5, 0);
    for (let t = 0; t < 7; t++) { const m = put(tg, pineTier((3.3 - t * .42) * s, 4.2 * s, undefined, { needles: .2 }), fol, 0, (8.5 + t * 2.7) * s, 0, { ol: .03 }); if (m?.isObject3D) m.rotation.y = t * 1.3; }
    g.solid(null, [[.8, 6, .8]], { pos: V(x, Y0 + 6, z), quat: new THREE.Quaternion() });
  }
  const pl = paint(512, 160, (c, w, h) => { c.fillStyle = '#3a4a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c8b070'; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12); words(c, 'THE STAR TREES', w / 2, 50, 40, '#e8d088', null, 'Georgia, serif', 700); c.font = 'italic 21px Georgia'; c.fillStyle = '#e8e0c8'; c.textAlign = 'center'; c.fillText('Please do not hug at more than 30 mph.', w / 2, 104); c.fillText('Class of 1942 (approximately)', w / 2, 132); });
  const plg = new THREE.Group(); plg.position.set(STARS.x, Y0, STARS.z); g.add(plg); put(plg, bx(1.1, .7, .5), STONE(), 0, .35, 0, { ol: .02 }); put(plg, new THREE.PlaneGeometry(1, .32), toon('#fff', { map: pl }), 0, .75, .1, { rx: -.6, shadow: false });
  P.snapOff(g, [plg], { x: STARS.x, z: STARS.z, r: .6, y: Y0, mat: 'stone', name: 'Plaque', points: 20, mass: 60, keep: .9 }); // a cast stone block, not bolted down
}

// ---------- the Mill Stream: water, bridges, the culverts it comes and goes by, and the ducks ----------
function millStream(g) {
  // the water (waterkit.js): one sheet at the waterline, hidden under the lawn everywhere but the channel. Clear and
  // knee-deep over the stones, running west, foam along the rip-rap, the halls and trees in it
  const depth = bedTexture({ bed: heightFn, y: WY, rect: [-162, -66, 64, 22], res: 512, max: 1.2 });
  const water = waterSheet(GX1 - GX0, GZ1 - GZ0, waterMaterial({ deep: '#1d3c34', shallow: '#5e7a5a', depth, scale: 1.5, strength: 1, flow: [-.7, 0], foam: .22, alpha: [.25, .9], clarity: 1.6 }));
  water.position.set((GX0 + GX1) / 2, WY, (GZ0 + GZ1) / 2); g.add(water); g.waterMesh = water;
  g.addWater({ mesh: water, y: WY, test: (x, z) => isStream(x, z) && heightFn(x, z) < WY, envAt: V(-4, WY + 2.5, -6) }); g.waterFlow = [-.7, 0];
  // bridges: decks at lawn level, so a truck drives straight across; the plaza bridge has stone parapets, the
  // footbridges have wooden rails that a truck goes straight through
  for (const B of BRIDGES) {
    const { yaw, L } = B, bg = new THREE.Group(); bg.position.set(B.x, Y0, B.z); bg.rotation.y = yaw; g.add(bg);
    const deckM = B.kind === 'plaza' ? tiled('bridgeBrick', brickDraw('#9c5a46', 'rgba(220,200,180,.4)')) : B.kind === 'service' ? CONC() : M('plank', () => toon('#8a6a48'));
    put(bg, new Box(L, .36, B.w), deckM, 0, -.12, 0, { uv: 2, ol: .03, ry: PI / 2 });
    // the ground under it is filled to the lawn (see fillAt), so there's no side of a culvert to run into and no squeezing in under the deck
    g.solid(null, [[B.w / 2, .2, L / 2]], { pos: V(B.x, Y0 - .14, B.z), quat: bg.quaternion });
    for (const s of [-1, 1]) {
      if (B.kind === 'foot') {
        for (let k = 0; k < 3; k++) { // three rail sections a side, each its own crushable
          const sec = new THREE.Group(), a = -L / 2 + L / 6 + k * L / 3; bg.add(sec);
          put(sec, bx(.12, .12, L / 3), M('rail', () => toon('#a8845a')), s * (B.w / 2 - .1), .95, a); for (let q = 0; q < 3; q++) put(sec, bx(.12, .95, .12), M('rail', () => toon('#a8845a')), s * (B.w / 2 - .1), .48, a - L / 6 + .3 + q * (L / 3 - .6) / 2, { shadow: false });
          (g.noBake || (g.noBake = [])).push(sec); bg.updateMatrixWorld(true); const wp = bg.localToWorld(V(s * (B.w / 2 - .1), 0, a));
          crushable(g, wp.x, wp.z, 1.6, (t, sp, dir) => { if (!sec.visible) return; sec.visible = false; P.splinter(g, wp.clone().setY(Y0 + .8), 10, 'wood', .8, 1); sfx.woodBurst?.(wp, Math.min(1.2, sp / 12)); }, { y: Y0, mat: 'wood' });
        }
      } else if (B.kind === 'service') { // a painted kerb, no wall: the old knee-high parapets caught every truck that came at the bridge at an angle
        put(bg, bx(.4, .12, L), T('#e8b830'), s * (B.w / 2 - .2), .1, 0, { shadow: false });
      } else {
        const ph = .9, pm = STONE();
        put(bg, bx(.5, ph, L), pm, s * (B.w / 2 + .1), ph / 2, 0, { ol: .03 }); put(bg, bx(.65, .14, L + .1), WHITE(), s * (B.w / 2 + .1), ph + .07, 0, { shadow: false });
        bg.updateMatrixWorld(true); g.solid(null, [[.25, .75, L / 2]], { pos: bg.localToWorld(V(s * (B.w / 2 + .1), .75, 0)), quat: bg.quaternion, userData: { slick: true } }); // taller than it looks: at its real height trucks climbed it at an angle and hung there
        for (const e of [-1, 1]) { const lp = bg.localToWorld(V(s * (B.w / 2 + .1), 0, e * (L / 2 - .3))); onGround(g, () => parkLamp(g, lp.x, lp.z)); }
      }
    }
  }
  // the ducks: mallards that paddle the stream and take off when a truck comes splashing through
  const body = M('duckBody', () => toon('#8a7a62')), head = M('duckHead', () => toon('#1e6a3a')), hen = M('duckHen', () => toon('#9a8466')), bill = M('bill', () => toon('#e8a020'));
  g.ducks = [];
  for (let i = 0; i < 7; i++) {
    const dg = new THREE.Group(), drake = i % 2 === 0; g.add(dg);
    put(dg, new THREE.SphereGeometry(.2, 10, 8).scale(1.5, .8, 1), drake ? body : hen, 0, .05, 0, { ol: .015 }); put(dg, new THREE.SphereGeometry(.11, 8, 6), drake ? head : hen, .26, .22, 0); put(dg, bx(.12, .03, .07), bill, .38, .2, 0, { shadow: false });
    if (drake) put(dg, cy(.08, .08, .03, 8), WHITE(), .2, .13, 0, { rz: PI / 2, shadow: false });
    const wings = [-1, 1].map(s => { const wg = new THREE.Mesh(new THREE.PlaneGeometry(.3, .5).translate(0, 0, s * .25), drake ? body : hen); wg.material.side = THREE.DoubleSide; wg.visible = false; wg.position.y = .1; dg.add(wg); return wg; });
    (g.noBake || (g.noBake = [])).push(dg);
    g.ducks.push({ dg, wings, u: rnd(.05, .95), sp: rnd(.0015, .003) * (Math.random() < .5 ? -1 : 1), off: rnd(-1.2, 1.2), fly: 0, from: null, to: null });
  }
}
function updateDucks(g, dt) {
  for (const d of g.ducks) {
    if (d.fly > 0) { // in the air: an arc to the new spot, wings going
      d.fly -= dt; const k = 1 - d.fly / 2.4, p = d.from.clone().lerp(d.to, k); p.y = WY + Math.sin(k * PI) * 6;
      d.dg.position.copy(p); d.dg.rotation.y = Math.atan2(-(d.to.z - d.from.z), d.to.x - d.from.x); for (const w of d.wings) { w.visible = true; w.rotation.x = Math.sin(g.time * 30) * .9 * (w === d.wings[0] ? 1 : -1); }
      if (d.fly <= 0) for (const w of d.wings) w.visible = false; continue;
    }
    d.u += d.sp * dt; if (d.u < .03 || d.u > .97) d.sp = -d.sp;
    const p = STREAM.getPointAt(THREE.MathUtils.clamp(d.u, 0, 1)), t = STREAM.getTangentAt(THREE.MathUtils.clamp(d.u, 0, 1));
    d.dg.position.set(p.x - t.z * d.off, WY + Math.sin(g.time * 2 + d.off * 5) * .02, p.z + t.x * d.off); d.dg.rotation.y = Math.atan2(-t.z * Math.sign(d.sp), t.x * Math.sign(d.sp));
    for (const tr of g.trucks) if (!tr.dead && tr.body.position.distanceTo(d.dg.position) < 10) {
      if (tr.fighter?.human) g.stampEvent('ducks', tr.fighter);
      d.fly = 2.4; d.from = d.dg.position.clone(); d.u = THREE.MathUtils.clamp(d.u + rnd(.12, .25) * (Math.random() < .5 ? -1 : 1), .05, .95); const q = STREAM.getPointAt(d.u); d.to = V(q.x, WY, q.z);
      sfx.squawk(d.from); for (let k = 0; k < 6; k++) g.fx.emit('water', d.from.clone(), { vel: V(rnd(-1, 1), rnd(1, 2.5), rnd(-1, 1)), size: .14, grow: .3, life: .5 }); break;
    }
  }
}

// ---------- props: everything that makes it a campus on a weekday ----------
const FOOT = [[-62.5, -64, -28.5, -48], [-15.5, -66, 6.5, -52], [21.5, -67.5, 43.5, -51.5], [-49, -35, -25, -19], [-114, -57.5, -94, -37.5], [26, 19, 42, 41], [-22, 31, -4, 56], [-102, 22, -84, 38],
  [-111, 62.5, -97, 88.5], [12, 97, 44, 119], [-64.5, 10, -34.5, 37], [87, -42, 123, -30], [87, 30, 123, 42], [111, -30, 123, 30], [17, 41, 57, 69], [80, 42, 118, 69], [55.5, -118, 65.5, 138], [65.5, -70, 82.5, 138], [-164, -90, 138, -70], [56, -118, 138, -90], [SPRINGER.x0, SPRINGER.z0, SPRINGER.x1, SPRINGER.z1], [NIWA.x0, NIWA.z0, NIWA.x1, NIWA.z1], [COURTS.x0, COURTS.z0, COURTS.x1, COURTS.z1]];
function free(x, z, r = 1, { lawn = false } = {}) {
  if (x < -150 || x > 125 || z < -103 || z > 126 || streamDist(x, z) < BANK + 1 + r) return false;
  if (FOOT.some(([a, b, c, d]) => x > a - r && x < c + r && z > b - r && z < d + r)) return false;
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + r || Math.hypot(x - QUAD.x, z - QUAD.z) < 4.5 + r || Math.hypot(x - STARS.x, z - STARS.z) < 10.6 + r) return false;
  if (lawn && (x > FIELD.x0 - r && x < FIELD.x1 + r && z > FIELD.z0 - r && z < FIELD.z1 + r)) return false;
  if (lawn && x > LOT.x0 - r && z > LOT.z0 - r && z < LOT.z1 + r) return false;
  if (lawn && x > KAN.x0 - 3 && x < KAN.x1 && z > KAN.z0 && z < KAN.z1) return false;
  if (lawn && (WALKS.some(([w, pts]) => nearLine(pts, x, z, w / 2 + r)) || nearLine(SERVICE, x, z, 3 + r))) return false;
  return true;
}
function nearLine(pts, x, z, r) { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx_, bz] = pts[i + 1], dx = bx_ - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); if ((ax + dx * t - x) ** 2 + (az + dz * t - z) ** 2 < r * r) return true; } return false; }
function alongWalks(every, off, fn) { // walk each brick walk, calling fn every `every` metres, `off` to alternating sides
  WALKS.forEach(([w, pts], wi) => { let carry = every * .5; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx_, bz] = pts[i + 1], L = Math.hypot(bx_ - ax, bz - az), nx = -(bz - az) / L, nz = (bx_ - ax) / L; for (let s = carry; s < L; s += every) { const k = Math.round(s / every + wi) % 2 ? 1 : -1, x = ax + (bx_ - ax) * s / L + nx * (w / 2 + off) * k, z = az + (bz - az) * s / L + nz * (w / 2 + off) * k; fn(x, z, Math.atan2(-nx * k, -nz * k)); carry = s + every - L; } } });
}
function bikeRack(g, x, z, yaw) { // a hoop rack with a few bikes locked to it: drive through and the bikes go flying
  const grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = yaw; g.add(grp); (g.noBake || (g.noBake = [])).push(grp);
  const steel = T('#5a5e64'), bikes = [];
  for (let k = 0; k < 5; k++) put(grp, new THREE.TorusGeometry(.4, .03, 6, 14, PI), steel, -1.6 + k * .8, 0, 0, { shadow: false });
  for (let k = 0; k < 4; k++) {
    const b = new THREE.Group(); b.position.set(-1.2 + k * .8, 0, 0); b.rotation.y = PI / 2 + rnd(-.1, .1); grp.add(b); const fr = M('bike' + k, () => toon(['#c4161c', '#2a6ab0', '#e8b020', '#2a8a4a'][k]));
    for (const s of [-1, 1]) put(b, new THREE.TorusGeometry(.33, .03, 6, 16), T('#1a1a1a'), s * .52, .35, 0, { shadow: false });
    put(b, bx(1.05, .05, .05), fr, 0, .55, 0, { rz: .15 }); put(b, bx(.05, .55, .05), fr, -.2, .5, 0, { rz: .3 }); put(b, bx(.05, .5, .05), fr, .38, .55, 0, { rz: -.3 }); put(b, bx(.24, .05, .1), T('#1a1a1a'), -.28, .8, 0); put(b, bx(.05, .05, .5), T('#3a3a3a'), .46, .84, 0);
    bikes.push(b);
  }
  crushable(g, x, z, 1.9, (t, sp, dir) => {
    for (const b of bikes) { if (!b.visible) continue; b.visible = false; const at = b.getWorldPosition(V(0, 0, 0)).add(V(0, .5, 0)); for (let i = 0; i < 5; i++) g.fx.emit('dust', at.clone(), { vel: V(dir.x * sp * .4 + rnd(-3, 3), rnd(3, 7), dir.z * sp * .4 + rnd(-3, 3)), size: .22, grow: 0, life: 1.4, tint: pick(['#1a1a1a', '#5a5e64', '#c4161c', '#2a6ab0']), grav: 9.8 }); g.fx.sparks(at, 4); }
    sfx.clank(V(x, Y0, z)); const f = g.fighters.find(ff => ff.truck === t); if (f?.human) g.addScore(25, 'Bike rack', V(x, Y0 + 1, z), f);
  }, { y: Y0, mat: 'metal' });
}
function adirondack(g, x, z, yaw, col) { // the Quad's chairs: light, they get punted
  const grp = new THREE.Group(); grp.position.set(x, Y0 + .45, z); grp.rotation.y = yaw; const m = M('adk' + col, () => toon(col));
  for (let k = 0; k < 4; k++) put(grp, bx(.14, .04, .7), m, -.25 + k * .17, -.05, .05);
  for (let k = 0; k < 5; k++) put(grp, bx(.12, .9, .03), m, -.28 + k * .14, .35, -.35, { rx: -.35 });
  for (const s of [-1, 1]) { put(grp, bx(.12, .04, .8), m, s * .38, .15, .05); put(grp, bx(.06, .5, .06), m, s * .38, -.15, .4); put(grp, bx(.06, .45, .06), m, s * .38, -.2, -.3); }
  const b = new CANNON.Body({ mass: 9, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.42, .45, .45))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 12, name: 'Adirondack chair', mat: 'wood', points: 10, size: .5, onBreak() { g.S.remove(grp); g.W.removeBody(b); P.splinter(g, grp.position.clone(), 8, 'wood', .7, .9); } });
}
function newsBox(g, x, z, yaw) { // THE COLLEGIAN: a red news box; burst it and the week's issue goes everywhere
  const grp = new THREE.Group(); grp.position.set(x, Y0 + .55, z); grp.rotation.y = yaw;
  const t = paint(128, 128, (c, w, h) => { c.fillStyle = '#a8231a'; c.fillRect(0, 0, w, h); words(c, 'THE', w / 2, 20, 14, '#fff', null, 'Georgia'); words(c, 'COLLEGIAN', w / 2, 40, 18, '#fff', null, 'Georgia'); c.fillStyle = '#e8e4d8'; c.fillRect(14, 58, w - 28, 54); c.fillStyle = '#2a2a2a'; c.font = '700 11px Georgia'; c.textAlign = 'center'; c.fillText('FOOD TRUCKS', w / 2, 76); c.fillText('ON THE QUAD:', w / 2, 90); c.fillText('"WHY," ASKS DEAN', w / 2, 104); });
  const m = toon('#fff', { map: t }); put(grp, bx(.5, 1.1, .45), [T('#a8231a'), T('#a8231a'), T('#8a1a14'), T('#a8231a'), m, T('#a8231a')], 0, 0, 0, { ol: .015 });
  const b = new CANNON.Body({ mass: 18, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.25, .55, .23))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b);
  return new Breakable(g, { obj: grp, body: b, hp: 6, fragile: 3, name: 'News box', mat: 'metal', points: 20, size: .5, onBreak() { const at = grp.position.clone(); g.S.remove(grp); g.W.removeBody(b); for (let i = 0; i < 26; i++) g.fx.emit('dust', at.clone().add(V(0, .4, 0)), { vel: V(rnd(-3, 3), rnd(2, 6), rnd(-3, 3)), size: .3, grow: .1, life: rnd(2, 3.5), tint: '#efebe0', grav: 1.2 }); sfx.cartBurst?.(at); } });
}
function goal(g, x, z, yaw) {
  const grp = new THREE.Group(); grp.position.set(x, Y0, z); grp.rotation.y = yaw; const wm = T('#f4f2ec'), net = M('net', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .25, side: THREE.DoubleSide, depthWrite: false }));
  for (const s of [-1, 1]) put(grp, cy(.06, .06, 2.4, 8), wm, s * 3.6, 1.2, 0); put(grp, cy(.06, .06, 7.3, 8), wm, 0, 2.4, 0, { rz: PI / 2 });
  put(grp, new THREE.PlaneGeometry(7.2, 2.4), net, 0, 1.2, -1.2, { shadow: false }); for (const s of [-1, 1]) put(grp, new THREE.PlaneGeometry(1.2, 2.4), net, s * 3.6, 1.2, -.6, { ry: PI / 2, shadow: false });
  shadowAll(grp); return topple(g, grp, 3.6, 1.2, .1, { name: 'Soccer goal', mat: 'metal', points: 80, release: { mass: 60 } });
}
function stringLights(g, a, b, n = 18, sag = 1.4) {
  const pts = []; for (let i = 0; i <= n; i++) { const k = i / n; pts.push(V(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(k * PI) * sag, a.z + (b.z - a.z) * k)); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), M('wire', () => new THREE.LineBasicMaterial({ color: '#2a2a2a' }))); g.add(line);
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(.09, 6, 4), glowM('#ffe2a0', 2.4), n - 1), m4 = new THREE.Matrix4();
  for (let i = 1; i < n; i++) { m4.makeTranslation(pts[i].x, pts[i].y - .12, pts[i].z); im.setMatrixAt(i - 1, m4); } g.add(im); (g.noBake || (g.noBake = [])).push(im, line);
}
function campusProps(g) {
  // lamps and benches along the walks; State Street gets tall street lights and hydrants
  const taken = [];
  const ok = (x, z, r) => free(x, z, r) && !taken.some(([tx, tz, tr]) => (tx - x) ** 2 + (tz - z) ** 2 < (tr + r) ** 2);
  alongWalks(19, .9, (x, z) => { if (ok(x, z, .5)) { onGround(g, () => parkLamp(g, x, z)); taken.push([x, z, 1.5]); } });
  alongWalks(28, 1.3, (x, z, yaw) => { if (ok(x, z, 1.2)) { onGround(g, () => P.bench(g, x, z, yaw)); taken.push([x, z, 2]); const tx = x + Math.cos(yaw) * 1.8, tz = z - Math.sin(yaw) * 1.8; if (ok(tx, tz, .4)) { onGround(g, () => P.trashCan(g, tx, tz)); taken.push([tx, tz, .8]); } } });
  for (let x = -152; x < 126; x += 26) for (const [zz, yaw] of [[STATE.z + STATE.w / 2 + 1.5, PI], [STATE.z - STATE.w / 2 - 1.5, 0]]) { if (Math.abs(x - RX) < 9) continue; onGround(g, () => P.lampPost(g, x + (yaw ? 0 : 12), zz, yaw, 7.5)); }
  for (const [x, z] of [[-65, STATE.z + 9], [15, STATE.z + 9], [95, STATE.z - 9], [TWELFTH.x + 6.5, 12], [-119, STATE.z + 9]]) onGround(g, () => P.hydrant(g, x, z));
  // the campus sign at the Waller Hall walk: brick piers, the name, the motto
  const sg = new THREE.Group(); sg.position.set(-54, Y0, STATE.z + STATE.w / 2 + 3.5); g.add(sg);
  put(sg, new Box(6, 1.1, .8), BRICK(), 0, .55, 0, { uv: 2.4, ol: .03 }); for (const s of [-1, 1]) put(sg, new Box(.9, 1.6, .9), BRICK(), s * 3.2, .8, 0, { uv: 2.4, ol: .03 });
  put(sg, new THREE.PlaneGeometry(5.2, 5.2 * 96 / 512), namePlate('WILLAMETTE UNIVERSITY', 'founded 1842 · non nobis solum nati sumus'), 0, .62, -.41, { ry: PI, shadow: false });
  topple(g, sg, 3.6, .8, .45, { name: 'Campus sign', mat: 'stone', points: 80, release: { mass: 240 } });
  // bike racks at the doors, chairs on the Quad, news boxes
  for (const [x, z, yaw] of [[-30, -17.5, 0], [23, 24, PI / 2], [-31.5, 16.5, 0], [-6, 29, 0], [-16, -69.4, 0], [47.5, -69.4, 0], [106, 12, PI / 2], [95, -24, 0], [17, 94.5, 0]]) if (streamDist(x, z) > BANK + 2) bikeRack(g, x, z, yaw);
  const cols = ['#c4161c', '#e8b830', '#2a6ab0', '#2a8a4a', '#f2eee4'];
  for (let i = 0; i < 9; i++) { const a = rnd(0, 6.3), r = rnd(8, 15), x = QUAD.x + Math.cos(a) * r, z = QUAD.z + Math.sin(a) * r; if (ok(x, z, .6)) { adirondack(g, x, z, Math.atan2(QUAD.x - x, QUAD.z - z) + PI, pick(cols)); taken.push([x, z, 1]); } }
  for (let i = 0; i < 7; i++) { const x = rnd(93, 107), z = rnd(-21, 21); adirondack(g, x, z, rnd(0, 6.3), pick(cols)); }
  for (const [x, z, yaw] of [[20, 32, -PI / 2], [-26.5, -17.5, 0], [-2, -69.5, 0], [TWELFTH.x - 6.2, -65, PI / 2]]) newsBox(g, x, z, yaw);
  // Kaneko's courtyard: string lights from wing to wing, a stone fire ring (cold), planters
  for (const x of [93, 100, 107]) stringLights(g, V(x, Y0 + 7.5, KAN.z0 + KAN.wing), V(x, Y0 + 7.5, KAN.z1 - KAN.wing), 22, 1.6);
  const ring = new THREE.Group(); ring.position.set(102, Y0, 0); g.add(ring); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; put(ring, new THREE.DodecahedronGeometry(.32, 0), T('#8a8478'), Math.cos(a) * 1.2, .2, Math.sin(a) * 1.2, { ry: a }); }
  P.snapOff(g, [...ring.children], { x: 102, z: 0, r: 1.4, y: Y0, mat: 'stone', name: 'Fire ring', points: 15, mass: 12, keep: .95 }); // the stones scatter like bowling pins
  sandwichBoard(g, 80, -94.5, PI + .3, ["ADAM'S RIB", 'RIBS ARE READY', 'BRISKET TILL 2', 'HUSH PUPPIES', 'TRUCKS PARK AROUND BACK']);
  // Sparks Field goals, the lots' cars
  goal(g, FIELD.x0 + 1.6, (FIELD.z0 + FIELD.z1) / 2, PI / 2); goal(g, FIELD.x1 - 1.6, (FIELD.z0 + FIELD.z1) / 2, -PI / 2);
  for (const [x, z, yaw, c] of [[109.5, 77.7, 0, '#c8c4bc'], [87.5, 77.7, 0, '#2a4a6a'], [116.5, 77.7, .05, '#8a1a20'], [89.5, 93.3, PI, '#e8e0cc'], [110.5, 93.3, PI, '#3a3a3e'], [97.5, -100.5, PI / 2 + 1.57, '#6a8aa0']]) onGround(g, () => P.junkCar(g, x, z, yaw, c));
  // shrubs along the building fronts (rhododendrons in bloom, mostly), and the hedge where campus meets Mission Street
  for (const [x0, z0, x1, z1] of FOOT.slice(0, 11)) for (const [ax, az, bx_, bz] of [[x0, z0 - 1.6, x1, z0 - 1.6], [x0, z1 + 1.6, x1, z1 + 1.6], [x0 - 1.6, z0, x0 - 1.6, z1], [x1 + 1.6, z0, x1 + 1.6, z1]]) {
    const L = Math.hypot(bx_ - ax, bz - az); for (let s = 2; s < L - 2; s += rnd(3.5, 6)) { const x = ax + (bx_ - ax) * s / L, z = az + (bz - az) * s / L; if (Math.random() < .55 && streamDist(x, z) > BANK + 1 && !WALKS.some(([w, pts]) => nearLine(pts, x, z, w / 2 + 1.2)) && !nearLine(SERVICE, x, z, 4) && Math.abs(z - STATE.z) > STATE.w / 2 + 3.2) bush(g, x, z, rnd(.8, 1.15), Math.random() < .6 ? 'rhodo' : 'green'); }
  }
  for (let x = -149; x < 54; x += rnd(2.4, 3.2)) if (Math.abs(x - 6.5) > 4) bush(g, x, 130 + rnd(-.3, .3), rnd(.9, 1.1), 'boxwood');
  // trees: big oaks and maples on the lawns, flowering cherries by the library and along State Street
  let n = 0;
  for (let i = 0; i < 3000 && n < 46; i++) {
    const x = rnd(-149, 122), z = rnd(-65, 126), s = rnd(.9, 1.3); if (!ok(x, z, 3 * s) || !free(x, z, 3 * s, { lawn: true })) continue;
    const cherry = (Math.abs(x + 37) < 22 && z > -50 && z < -13) || Math.random() < .12;
    onGround(g, () => tree(g, x, z, s, cherry ? pick(['#f0b0c8', '#f4c4d4', '#e898b8']) : pick(['#4f7a2e', '#5d8a34', '#6a9a3a', '#4a8a3a', '#3e6a2a']))); taken.push([x, z, 3.4 * s]); n++;
  }
  for (let x = -146; x < 54; x += 27) if (Math.abs(x + 54) > 6 && Math.abs(x + 45.5) > 5) onGround(g, () => tree(g, x, STATE.z + STATE.w / 2 + 3.6, rnd(.8, 1), pick(['#f0b0c8', '#f4c4d4'])));
}

// ---------- the tennis courts south of Kaneko's lot: two, painted on the ground, with nets that come down ----------
function paintCourts(rect) {
  rect(COURTS.x0, COURTS.z0, COURTS.x1, COURTS.z1, '#2f6a4a'); const wt = 'rgba(248,248,242,.92)';
  for (const cx of [96, 113]) { const z0 = 103, z1 = 124, zm = (z0 + z1) / 2; rect(cx - 5, z0, cx + 5, z1, '#2f5a86');
    for (const x of [-5, -3.8, 3.8, 5]) rect(cx + x - .07, z0, cx + x + .07, z1, wt); for (const z of [z0, z1]) rect(cx - 5, z - .07, cx + 5, z + .07, wt); for (const z of [zm - 5.6, zm + 5.6]) rect(cx - 3.8, z - .07, cx + 3.8, z + .07, wt); rect(cx - .07, zm - 5.6, cx + .07, zm + 5.6, wt); }
}
function courts(g) {
  const net = M('tennisNet', () => { const t = paint(32, 32, c => { c.clearRect(0, 0, 32, 32); c.strokeStyle = '#1c2024'; c.lineWidth = 5; c.strokeRect(0, 0, 32, 32); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return Object.assign(toon('#fff', { map: t }), { alphaTest: .4, side: THREE.DoubleSide }); });
  for (const cx of [96, 113]) for (const s of [-1, 1]) { // each half goes with its post
    const h = new THREE.Group(); h.position.set(cx + s * 2.75, Y0, 113.5); g.add(h);
    const q = new THREE.PlaneGeometry(5.5, .85); q.attributes.uv.array.forEach((v, i, A) => { A[i] = v * (i % 2 ? 5 : 30); }); put(h, q, net, 0, .5, 0, { shadow: false }); put(h, bx(5.5, .07, .03), WHITE(), 0, .95, 0, { shadow: false }); put(h, cy(.05, .05, 1.1, 8), DARK(), s * 2.75, .55, 0);
    P.snapOff(g, [h], { x: h.position.x, z: 113.5, r: 2.2, y: Y0, mat: 'metal', name: 'Tennis net', points: 15, mass: 12, keep: .97 });
  }
}

// ---------- the level ----------
export const campus = {
  id: 'campus', name: 'Willamette U', place: 'College campus · Salem, Oregon', surface: 'dirt', song: 'campus', grain: .5,
  blurb: "A bright spring afternoon in Salem. Brick halls, the Mill Stream winding through the middle (wade it, or take a bridge), Kaneko across the tracks, and the 4:15 freight that comes down 12th Street whether you're on the rails or not. Adam's Rib has the smoker going across State Street. The Capitol is right there. You can't get to it. Don't try.",
  build(g) {
    MC = new Map(); const S = g.S; g.noBake = g.noBake || [];
    S.background = new THREE.Color('#c8dcea'); S.fog = new THREE.Fog('#cfdde8', 150, 620);
    sky(g, { top: '#3a72c0', top2: '#6a9ed8', mid: '#b4d0e8', bot: '#eef0e8', ground: '#cfdde8', dir: V(.62, .5, .6), body: 'sun', bodySize: 44, bodyColor: '#fff4d8',
      glowInner: 'rgba(255,244,214,.9)', glowOuter: 'rgba(255,214,160,.28)', clouds: { n: 24, lit: '#ffffff', shade: '#a8b4c8', rim: 'rgba(255,250,235,.9)', el: [.06, .48], opacity: .95, drift: .005 }, birds: 'geese' });
    g.add(new THREE.HemisphereLight('#dce8ff', '#6a7a4a', 1.35));
    keyLight(g, '#fff0d4', 2.55, V(.62, .5, .6), 50);
    g.bounds = { x: 152, z: 127, x1: 127, z0: 101.5 }; // (bounds.js: west and south reach further). The north line runs just in front of Adam's Rib, so the edge run never pins a truck on its wall
    // the ground: a heightfield at Y0 with the stream's channel and the ballast bed, grass, and the painted sheet over it
    const grass = grassTex(); grass.wrapS = grass.wrapT = THREE.RepeatWrapping; grass.repeat.set((GX1 - GX0) / 6.5, (GZ1 - GZ0) / 6.5); grass.anisotropy = 8;
    const ter = terrain(g, { x0: GX0, x1: GX1, z0: GZ0, z1: GZ1, es: ES, h: heightFn, map: grass });
    g.siteWear = { dark: '#20261a', light: '#cfc8a4', patches: 110, tracks: 16, stains: 26, cracks: 40, strength: 1 }; // desire lines and mower ruts, oil on the lots (sitemap.js)
    ter.mesh.material.aoMap = lawnMacro(); ter.mesh.material.aoMapIntensity = 1; ter.mesh.material.needsUpdate = true;
    // the painted sheet is mixed into the lawn's own shader (detail.js paintOver): as a see-through copy of the terrain on top, most of the screen was lit twice
    const sheet = campusSheet(); sheet.anisotropy = 8; ter.mesh.material.userData.sheet = sheet; g.cleanups.push(() => sheet.dispose());
    g.isWater = (x, z) => isStream(x, z); streamDunks(g, g.isWater, WY);
    town(g); capitolGrounds(g); hospital(g); adamsRib(g); setupTrain(g); skyBridge(g); kaneko(g); halls(g); goudy(g); plazaAndQuad(g); millStream(g); courts(g); springerGarden(g); japaneseGarden(g); campusProps(g);

    // spawns all round campus (the game turns each toward open ground) and pickups
    g.spawns = [[-78, -30, PI / 2], [11, -41, -PI / 2], [-48.5, 103, PI / 2], [-71, 56, 0], [71.5, -54, PI], [101, 0, -PI / 2], [103, 83.5, -PI / 2], [-21, STATE.z, PI / 2], [6.5, 58, 0], [-43, 6.5, PI / 2], [47.5, -35, PI], [-117, 9, PI / 2]]
      .map(([x, z, yaw]) => ({ pos: V(x, Y0, z), yaw }));
    g.spawn = { pos: g.spawns[0].pos.clone().setY(Y0 + 1.4), yaw: g.spawns[0].yaw };
    const pk = (kind, x, z) => ({ kind, pos: V(x, g.heightAt(x, z), z) });
    g.pickupSpots = [pk('oil', -75, -30), pk('oil', 99, 4), { kind: 'foil', pos: V(RX + 4, SKY.deck, SKY.z) }, // foil armour up on the bridge
      pk('oil', 0, STATE.z), pk('oil', -48.5, 78), pk('ammo', 17.5, 13), pk('ammo', BRIDGES[2].x, BRIDGES[2].z), pk('ammo', 108, 83.5), pk('ammo', 73, -91),
      pk('ammo', 50, -32), pk('ammo', -9, 67), pk('ammo', -84, 5), pk('oil', 6.5, -71), pk('ammo', 24, 83), pk('java', NIWA.gx, NIWA.gz)];
  },
  update(g, dt) {
    followLight(g);
    // the clocks keep match time: an hour a minute
    const m = g.time / 60 * PI * 2; for (const c of g.clocks || []) { c.min.rotation.z = -m; c.hour.rotation.z = -m / 12 - 1.2; }
    if (g.fountain && Math.random() < .7) g.fx.emit('water', g.fountain.clone(), { vel: V(rnd(-1.4, 1.4), rnd(3, 4.5), rnd(-1.4, 1.4)), size: .2, grow: .5, life: 1.1 });
    if (g.smoker?.alive && Math.random() < dt * 9) g.fx.emit('smoke', g.smoker.stack(), { vel: V(rnd(-.3, .3) + .6, 1.8, rnd(-.3, .3)), size: .45, grow: 2.6, life: 3.4, shade: .62, opacity: .55 });
    updateDucks(g, dt); updateKoi(g, dt);
    // petals off the cherry trees, drifting
    if (Math.random() < dt * 2.5 && g.truck) { const p = g.truck.body.position; g.fx.emit('dust', V(p.x + rnd(-18, 18), Y0 + rnd(6, 9), p.z + rnd(-18, 18)), { vel: V(rnd(-.5, .5) + .5, -.7, rnd(-.5, .5)), size: .12, grow: .1, life: 7, tint: pick(['#f4c4d4', '#f0b0c8', '#fff0f4']), opacity: .9 }); }
    // the Mill Stream: spray and drag while you wade it
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, v = t.body.velocity; if (streamDist(p.x, p.z) > BANK + 1 && pondDist(p.x, p.z) > 0) continue;
      const sp = Math.hypot(v.x, v.z); let wet = 0;
      for (let i = 0; i < 4; i++) {
        const wi = t.vehicle.wheelInfos[i]; if (!wi) continue; const wp = wi.worldTransform.position; if (wp.y > WY + .2 || !isStream(wp.x, wp.z)) continue; wet++;
        if (sp > 2) { const n = Math.min(4, 1 + sp / 7) * (g.fx.budget < 2000 ? .5 : 1); for (let k = 0; k < n; k++) g.fx.emit('water', V(wp.x, WY, wp.z), { vel: V(-v.x * .3 + rnd(-2.5, 2.5), 2 + Math.random() * sp * .3, -v.z * .3 + rnd(-2.5, 2.5)), size: .3, grow: 1.4, life: .9 }); }
      }
      if (wet) {
        const k = Math.max(0, 1 - dt * .35 * wet); v.x *= k; v.z *= k; t.burnT = 0;
        if (sp > 3 && (!t.splashT || g.time - t.splashT > .35)) { t.splashT = g.time; sfx.splash(t.center()); }
        if (t === g.truck && sp > 7 && (!g.wetT || g.time - g.wetT > .5)) { g.wetT = g.time; g.wetScreen?.(t.center(), Math.min(1, sp / 20)); }
      }
    }
  },
};
