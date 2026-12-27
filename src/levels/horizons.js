// What each level looks like past its fence, built with the backdrop kit (backdrop.js) once the level is up.
// Vinegar Pier builds its own (its coastline also shapes the sea floor), and the Tater Dome is indoors.
import { sandstone, outcrop } from './redrock.js';
import { roadZ, HWY_W, HWY_Z } from './highway.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { backdrop, fbm, gridPlane, HEADFRAME } from './backdrop.js';
import { townKit, STYLES } from './townkit.js';
import { paint, toon } from '../kit.js';
import { WY as CAMP_WY } from './camp.js';
import { bedTexture } from '../waterkit.js';
import { butteAt, bearing, spot } from './butte-land.js';
import { creekX } from './rally.js';
import { DRIVE_X } from './drivein.js';
import { naturalEdge } from './edges.js';
import { PLOWED } from './lake.js';
import { AVE_X, AVE_Z } from './park.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = c => new THREE.Color(c);
const mix = (a, b, t) => C(a).lerp(C(b), Math.min(1, Math.max(0, t)));
const TAU = Math.PI * 2;

// the level's floor: the biggest flat plane lying at ground level
function floorOf(g) {
  let best = null, area = 0;
  for (const o of g.S.children) {
    if (!o.isMesh || o.geometry?.type !== 'PlaneGeometry') continue; const p = o.geometry.parameters; if (p.width * p.height <= area || p.width < 200) continue;
    if (Math.abs(o.rotation.x + Math.PI / 2) > .01 || Math.abs(o.position.y) > .2) continue; best = o; area = p.width * p.height;
  }
  return best;
}
const holeOf = (m, inset = 0) => { const p = m.geometry.parameters, x = m.position.x, z = m.position.z; return [x - p.width / 2 + inset, z - p.height / 2 + inset, x + p.width / 2 - inset, z + p.height / 2 - inset]; };
// a two-lane blacktop with a worn broken yellow line and pale edges, for the roads that pass near a lot (60 m to a copy)
const blacktop = () => { const t = paint(512, 64, (c, w, h) => { c.fillStyle = '#4c4a4e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const v = 62 + Math.random() * 34; c.fillStyle = `rgb(${v},${v - 2},${v + 2})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = '#c8a030'; for (let x = 0; x < w; x += 64) c.fillRect(x, h / 2 - 1.5, 34, 3); c.fillStyle = 'rgba(230,226,214,.8)'; c.fillRect(0, 3, w, 2); c.fillRect(0, h - 5, w, 2); }); t.wrapS = THREE.RepeatWrapping; return t; };
// see further: the far fog goes out so the new horizon shows (the palette pass stretches it again in app.js)
const reach = (g, far, near = null) => { if (g.S.fog) { g.S.fog.far = Math.max(g.S.fog.far, far); if (near) g.S.fog.near = near; } };
// a street grid of houses: every `bx` by `bz` m, skipping streets, with a test for where the town is
function town(B, { x0, x1, z0, z1, bx = 24, bz = 20, sx = 120, sz = 100, p = .7, test = () => true, yaw = 0 }) {
  const out = [];
  for (let x = x0; x <= x1; x += bx) for (let z = z0; z <= z1; z += bz) {
    if (Math.abs(x % sx) < 12 || Math.abs(z % sz) < 10 || !test(x, z) || B.rnd() > p) continue;
    out.push([x + (B.rnd() - .5) * 4, z + (B.rnd() - .5) * 3, yaw + ((Math.round(z / bz) & 1) ? 0 : Math.PI) + (B.rnd() - .5) * .1, .85 + B.rnd() * .25]);
  }
  return out;
}
const streetsOf = ({ x0, x1, z0, z1, sx = 120, sz = 100, test = null }) => {
  const s = [];
  for (let x = Math.ceil(x0 / sx) * sx; x <= x1; x += sx) s.push([[x, z0], [x, z1]]);
  for (let z = Math.ceil(z0 / sz) * sz; z <= z1; z += sz) s.push([[x0, z], [x1, z]]);
  return test ? s.filter(test) : s;
};

// ---------- Sloppy Junction: a prairie rail town at dusk ----------
// The yard's tracks run on east and west to the horizon with freight parked on the sidings; the town's grain
// elevators and warehouses crowd the north side, houses and a water tower to the south, wheat and farms beyond,
// a highway with its evening traffic, low buttes far off in the purple haze.
const STORAGE_Z = 78.5;
function railyard(g) {
  // Sloppy Junction sits in a Montana valley town like Helena: the yard on the flat by the tracks, the town climbing
  // south toward a forested mountain with a pale limestone cliff near the top, a wooden fire lookout on a knoll over
  // the brick downtown, a college on its hill, gold grass and green trees, the far ranges blue and purple in the dusk.
  const B = backdrop(g, { seed: 11 }), F = floorOf(g), T = townKit(B); reach(g, 520, 110);
  const MH = [-430, 560], knoll = [150, 330], college = [330, 250];
  const mount = (x, z) => { const k = Math.max(0, 1 - Math.hypot((x - MH[0]) / 460, (z - MH[1]) / 330)), n = .85 + .3 * fbm(x / 110, z / 110, 3, 7);
    // long forested shoulders, then a steep pale cliff band and a rounded top, highest toward the north-east face
    const t = k < .62 ? Math.pow(k / .62, 1.5) * .62 : k < .74 ? .62 + (k - .62) / .12 * .3 : .92 + Math.sqrt(Math.min(1, (k - .74) / .26)) * .08;
    return 190 * t * n; }; // a shoulder, then the cliff band to the summit
  const bump = (x, z, [cx, cz], r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));
  const hills = (x, z, d) => smooth(30, 260, d) * (mount(x, z) + 40 * fbm(x / 240, z / 240, 3, 2) * smooth(150, 600, z) + bump(x, z, knoll, 60, 26) + bump(x, z, college, 70, 18))
    + smooth(500, 1300, d) * 60 * fbm(x / 300, z / 300, 3, 3);
  const forest = (x, z, y) => fbm(x / 70, z / 70, 3, 4) > .56 - y / 380 - (z > MH[1] ? .1 : 0);
  const tint = (x, z, d) => {
    const y = hills(x, z, d), n = fbm(x / 140, z / 140, 3, 1), k = smooth(30, 160, d), m = mount(x, z);
    let c;
    if (m > 112 && m < 182 && fbm(x / 40, z / 40, 2, 9) > .3) c = mix('#c8c0ae', '#a8a090', n);                       // the limestone cliffs
    else if (y > 25 && forest(x, z, y)) c = mix('#24321f', '#34442a', n);                                    // dark forest
    else if (y > 12) c = mix('#b89a62', '#9a8a58', n);                                                       // dry grass on the slopes
    else c = mix('#c8a868', '#7c9a52', smooth(.45, .6, fbm(x / 90, z / 90, 2, 5)));                           // gold grass, green yards and fields
    return C('#7a6652').lerp(c, k);                                                                          // the yard's own dirt at the fence
  };
  B.land({ hole: holeOf(F, 2), R: 2000, hills, tint, cell: 12, grow: 1.06 });
  // the main line carries on both ways to the horizon; out past the yard a passing siding leaves it, with freights waiting on it
  const rails = [[[-1900, -8], [1900, -8]], ...[-1, 1].map(s => [[s * 135, -8], [s * 165, -20], [s * 1900, -20]])];
  const yard = [-1, 1].map(e => { const p = []; for (const s of [-1, 1]) for (let i = 0; i <= 12; i++) { const q = s < 0 ? 1 - i / 12 : i / 12; p.push([s * (112 + q * 150), -8 + (e * STORAGE_Z + 8) * (1 - smooth(0, 1, q))]); } return p; }); // the storage tracks either side of the yard, bending in to the main line
  B.roads(yard, { w: 4, color: '#5c5048', lift: .1, clip: false, step: 8 }); B.roads(yard.flatMap(r => [-.72, .72].map(o => r.map(([x, z]) => [x, z + o]))), { w: .12, color: '#a89e96', lift: .29, clip: false, step: 8 }); for (const r of yard) T.mark(r, 5);
  B.roads(rails, { w: 3.2, color: '#4a3a34', lift: .08 });
  B.roads(rails.flatMap(r => [-.75, .75].map(o => r.map(([x, z]) => [x, z + o]))), { w: .25, color: '#b0a8a0', lift: .2, step: 60 });
  for (const r of rails) T.mark(r, 6);
  const cars = []; for (const z of [-20]) for (const s of [-1, 1]) for (let x = 185 + B.rnd() * 40, t = 0; t < 3; t++, x += 60) { const n = 6 + Math.floor(B.rnd() * 14); for (let k = 0; k < n; k++, x += 16) cars.push([s * x, z, 0, 1]); }
  B.place('boxcar', cars.filter((_, i) => i % 3), { variants: 4, sink: 0 }); B.place('tank', cars.filter((_, i) => !(i % 3)), { variants: 1, sink: 0 });
  // the industrial side north of the tracks: grain elevators, warehouses, the two stacks (their smoke is the level's)
  B.place('elevator', [[-150, -170, 0, 1], [-260, -230, .2, 1.1], [300, -260, -.3, .9]], { variants: 1, sink: 0 });
  for (const [x, z, y] of [[-150, -170, 0], [-260, -230, .2], [300, -260, -.3]]) T.keepOut(x + 15, z, 30);
  B.place('warehouse', B.spots(14, { rect: [-420, -330, 420, -110], clear: 30, yaw: () => (B.rnd() < .5 ? 0 : Math.PI / 2), test: (x, z) => T.free(x, z, 24) }), { variants: 4 });
  for (const c of g.chimneys || []) B.place('stack', [[c.x, c.z, 0, c.y / 34]], { variants: 1, sink: 0 });
  // the highway north of the yard
  const hwy = [[-2000, -400], [-600, -380], [0, -360], [600, -380], [2000, -420]]; B.roads([hwy], { w: 12 }); B.traffic(hwy, { n: 18, speed: 30 }); T.roads.push(hwy); T.mark(hwy, 14);
  // the town: the gulch main street winding up toward the mountain, brick blocks along it, then houses on streets
  // that wander up the slopes, trees everywhere
  const gulch = [[6, 108], [8, 150], [-30, 210], [-70, 260], [-120, 300], [-160, 350], [-220, 400]];
  const avenue = [[-1500, 60], [-1000, 110], [-740, 128], [-500, 120], [-250, 118], [0, 112], [250, 118], [520, 130], [800, 160], [1100, 170], [1700, 120]]; // the yard's dirt road comes out onto it
  for (const p of [gulch, avenue]) { T.roads.push(p); T.mark(p, 10); } B.roads([gulch, avenue], { w: 10, clip: false }); B.traffic(avenue, { n: 8, speed: 14 });
  const notYard = (x, z) => z > 100 || z < -120;
  T.lots([gulch], { style: { ...STYLES.western, tall: 1.4 }, mix: { block: 6, apartments: 1 }, setback: [.5, 2], gap: [0, 2], w: 10, p: 1, test: notYard, trees: true, treeK: .2 });
  T.one('hall', college[0], college[1] + 20, Math.PI, { style: 'western', scale: 1.1 });
  const inTown = (x, z) => { const y = hills(x, z, 999); return z > 100 && z < 900 && Math.abs(x) < 900 && y < 60 && mount(x, z) < 30 && Math.hypot(x - knoll[0], z - knoll[1]) > 50 && Math.hypot(x - college[0], z - college[1]) > 70; };
  const seeds = []; for (let i = 1; i < gulch.length; i++) for (const s of [-1, 1]) { const [ax, az] = gulch[i - 1], [bx, bz] = gulch[i]; seeds.push([(ax + bx) / 2, (az + bz) / 2, Math.atan2(bz - az, bx - ax) + s * Math.PI / 2]); }
  for (let i = 1; i < avenue.length; i++) { const [ax, az] = avenue[i - 1], [bx, bz] = avenue[i]; seeds.push([(ax + bx) / 2, (az + bz) / 2, Math.atan2(bz - az, bx - ax) + Math.PI / 2]); }
  const streets = T.streets({ seeds, test: inTown, n: 120, step: 14, len: [120, 360], gap: 44, branch: .14, fill: 40, rect: [-800, 110, 800, 800] });
  B.roads(streets, { w: 8 });
  const lamps = [];
  T.lots([avenue], { style: 'western', mix: { block: 3, house: 2, apartments: 1 }, w: 10, p: .8, test: (x, z) => z > 100 && inTown(x, z), trees: true, treeK: .5, lights: lamps, sides: [1] });
  T.lots(streets, { style: 'western', mix: { house: 8, apartments: .6, block: .4 }, test: inTown, p: .8, trees: true, treeK: .7, lights: lamps, max: 650 });
  B.lights(lamps, { color: '#ffc880', size: 2.8 });
  // the fire lookout on its knoll, a water tower, the college lit up
  B.place('firetower', [[knoll[0], knoll[1], .4, 1]], { variants: 1, sink: 0 });
  B.place('watertower', [[520, 210, 0, 1.2]], { variants: 1, sink: 0 });
  // the mountain's forest and the trees of the valley
  const pines = B.spots(1100, { rect: [MH[0] - 480, MH[1] - 360, MH[0] + 480, MH[1] + 360], clear: 30, test: (x, z) => { const y = hills(x, z, 999); return y > 20 && forest(x, z, y) && !(mount(x, z) > 112 && mount(x, z) < 182) && T.free(x, z, 3); }, scale: [1, 1.6] });
  pines.push(...B.spots(400, { rIn: 300, rOut: 1100, clear: 30, test: (x, z) => { const y = hills(x, z, 999); return y > 20 && forest(x, z, y) && T.free(x, z, 3); }, scale: [.9, 1.4] }));
  B.place('ponderosa', pines, { variants: 4 });
  B.place('rock', B.spots(160, { rect: [MH[0] - 480, MH[1] - 360, MH[0] + 480, MH[1] + 360], clear: -1, test: (x, z) => { const m = mount(x, z); return m > 120 && m < 178 && fbm(x / 40, z / 40, 2, 9) > .3; }, scale: [1.5, 3.2] }), { variants: 3, sink: 1.2, tint: .25 }); // limestone crags
  B.place('ponderosa', B.spots(120, { rIn: 150, rOut: 900, clear: 30, test: (x, z) => { const y = hills(x, z, 999); return y > 10 && !forest(x, z, y) && T.free(x, z, 3); } }), { variants: 3 });
  B.place('oak', B.spots(260, { rect: [-800, 100, 800, 800], clear: 20, test: (x, z) => inTown(x, z) && T.free(x, z, 4) }), { variants: 4 });
  T.done({ tree: ['oak', 'autumn', 'oak', 'ponderosa', 'tree'], treeVariants: 3 });
  // farms out on the flats to the east and west
  const farms = B.spots(10, { rIn: 600, rOut: 1200, clear: 40, test: (x, z) => z < 100 || Math.abs(x) > 700 }); B.place('farmhouse', farms, { variants: 2 }); B.place('barn', farms.map(([x, z, y]) => [x + 40, z + 20, y, 1]), { variants: 1 });
  // the far ranges: the Big Belts and the Sleeping Giant to the north and east, the Elkhorns behind the mountain
  B.ridge({ r: B.sight(.92), h: 150, rough: .5, freq: 5, a0: Math.PI * .95, a1: Math.PI * 2.15, c: '#2e3a34', top: '#8a8070', rock: '#6a6470', tree: 90, seed: 4, real: true, seg: 160 });
  B.ridge({ r: B.sight(.95), h: 120, rough: .45, freq: 4, a0: Math.PI * .1, a1: Math.PI * .9, c: '#2a3a2c', top: '#6a6a62', rock: '#5a5a5e', tree: 100, seed: 6, real: true, seg: 120 });
  B.lights(farms.map(([x, z]) => [x + 10, z, 7]), { color: '#ffc070', size: 3 });
}

// Mudlick's town park, west of the school between the stadium fence and Maple Street: you can see it from the stands, you can't get to it.
// A pond, a playground, a bandstand, benches and lamps along a winding path, big trees round the edge. One mesh, nothing solid.
function townPark(B, T, lamps) {
  const box = (w, h, d, c, x, y, z, ry = 0) => { const q = new THREE.BoxGeometry(w, h, d); q.rotateY(ry); q.translate(x, y + h / 2, z); return [q, c]; };
  const rod = (ax, ay, az, bx, by, bz, r, c) => { const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz), q = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 5); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); const m = a.add(b).multiplyScalar(.5); q.translate(m.x, m.y, m.z); return [q, c]; };
  const pad = (x, z, rx, rz, y, c, wob = 0) => { const q = new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), p = q.attributes.position; for (let i = 1; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + wob * (Math.sin(a * 2 + 1) + .6 * Math.sin(a * 3)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } q.scale(rx, 1, rz); q.translate(x, y, z); return [q, c]; };
  const path = pts => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(40).map(p => [p.x, p.z]);
  const walks = [path([[-168, -109], [-160, -84], [-136, -66], [-128, -36], [-136, -8], [-130, 22], [-146, 52], [-160, 78], [-164, 104]]), path([[-229, 6], [-205, 2], [-182, 10], [-160, 4], [-136, -8]])];
  B.roads(walks, { w: 3, color: '#a89c84', lift: .12, clip: false, step: 4 });
  const near = (x, z) => walks.some(w => w.some(([a, b]) => Math.hypot(a - x, b - z) < 4));
  B.placeCustom('mudlickpark', () => {
    const P = [], wood = '#8a6238', steel = '#9aa4ae', red = '#c4402a', blue = '#2f6fb0', gold = '#e8b83a';
    P.push(pad(-172, -44, 27, 19, .1, '#8f8a62', .09), pad(-172, -44, 25, 17, .14, '#35566e', .09), pad(-176, -48, 13, 8, .16, '#456a84', .1)); // the pond, with a pale patch where the sky's in it
    for (const [x, z] of [[-160, -40], [-164, -36], [-181, -52]]) { P.push(box(.7, .3, .4, '#e8e4d8', x, .16, z, x)); P.push(box(.2, .4, .2, '#2f6a3a', x + .35 * Math.cos(x), .3, z - .35 * Math.sin(x))); } // ducks
    P.push(box(2.4, .3, 9, wood, -150, .5, -50, 1.2)); // a fishing pier
    // the playground: wood chips, a swing set, a slide off a little tower, a climbing dome, a seesaw
    P.push(pad(-150, 30, 15, 13, .11, '#a08258', .05));
    for (const x of [-159, -151]) for (const s of [-1, 1]) P.push(rod(x, 0, 38 + s * 1.5, x, 3.4, 38, .09, blue)); P.push(rod(-159, 3.4, 38, -151, 3.4, 38, .09, blue));
    for (const x of [-157.4, -155, -152.6]) { for (const s of [-.3, .3]) P.push(rod(x + s, 3.4, 38, x + s, .7, 38.2, .03, steel)); P.push(box(.7, .08, .3, '#22242a', x, .62, 38.2)); }
    for (const a of [-1, 1]) for (const b of [-1, 1]) P.push(rod(-144 + a, 0, 28 + b, -144 + a, 4, 28 + b, .1, red)); P.push(box(2.4, .15, 2.4, wood, -144, 2, 28)); { const q = new THREE.ConeGeometry(2.1, 1.4, 4); q.rotateY(Math.PI / 4); q.translate(-144, 4.7, 28); P.push([q, gold]); }
    P.push(rod(-145.2, 2.1, 28, -149.4, .3, 28, .42, gold)); for (let k = 0; k < 5; k++) P.push(rod(-142.6, .3 + k * .4, 27.4, -142.6, .3 + k * .4, 28.6, .05, steel));
    { const q = new THREE.IcosahedronGeometry(2.6, 1), e = q.attributes.position, seen = new Set(); for (let i = 0; i < e.count; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const u = [e.getX(i + a), e.getY(i + a), e.getZ(i + a)], v = [e.getX(i + b), e.getY(i + b), e.getZ(i + b)], k = [u, v].map(w => w.map(n => n.toFixed(1)).join()).sort().join('|'); if (seen.has(k) || u[1] < -.2 || v[1] < -.2) continue; seen.add(k); P.push(rod(-157 + u[0], u[1], 25 + u[2], -157 + v[0], v[1], 25 + v[2], .05, red)); } }
    P.push(rod(-150, .5, 20.5, -146, 1.1, 21.5, .1, blue), rod(-148, 0, 21, -148, .8, 21, .16, steel));
    // the bandstand
    { const x = -190, z = 32, n = 8, c = new THREE.CylinderGeometry(5, 5.2, .7, n); c.translate(x, .35, z); P.push([c, '#b8b0a0']); const r = new THREE.ConeGeometry(6, 2.6, n); r.translate(x, 5.4, z); P.push([r, '#3a5a4a']); const cu = new THREE.CylinderGeometry(.9, .9, .9, n); cu.translate(x, 6.9, z); P.push([cu, '#e8e0d0']);
      for (let k = 0; k < n; k++) { const a = (k + .5) / n * TAU, X = x + Math.sin(a) * 4.5, Z = z + Math.cos(a) * 4.5; P.push(rod(X, .7, Z, X, 4.2, Z, .11, '#e8e0d0')); if (k) { const a1 = (k - .5) / n * TAU; P.push(rod(X, 1.7, Z, x + Math.sin(a1) * 4.5, 1.7, z + Math.cos(a1) * 4.5, .06, '#e8e0d0')); } } }
    // picnic shelter tables and benches along the path
    for (const [x, z, y] of [[-134, -52, .4], [-130, -30, 1.3], [-139, 6, 1.8], [-134, 14, 1.4], [-178, 13, .2]]) { P.push(box(2, .1, .5, wood, x, .5, z, y), box(2, .5, .1, wood, x - Math.sin(y) * .3, .7, z - Math.cos(y) * .3, y), box(1.7, .5, .3, '#3a3a3e', x, 0, z, y)); }
    for (const [x, z] of [[-196, -8], [-190, -14], [-203, -18]]) P.push(box(2.2, .1, 1, wood, x, .8, z), box(2.2, .1, .4, wood, x, .45, z - 1), box(2.2, .1, .4, wood, x, .45, z + 1), box(.2, .8, 1.6, '#5a4a3a', x, 0, z));
    for (const w of walks) for (let i = 3; i < w.length; i += 8) { const [x, z] = w[i]; P.push(rod(x + 2.2, 0, z, x + 2.2, 4, z, .08, '#2a3a34'), box(.5, .6, .5, '#ffe7b0', x + 2.2, 4, z)); lamps.push([x + 2.2, z, 4.3]); }
    return P;
  }, [[0, 0, 0, 1]], 1);
  // the park's name, turned to the stands
  const sign = paint(512, 128, (c, w, h) => { c.fillStyle = '#4a3424'; c.fillRect(0, 0, w, h); c.strokeStyle = '#d8b868'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#f0dca0'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 46px Rubik, Arial'; c.fillText('MUDLICK PARK', w / 2, h * .4); c.font = '700 20px Rubik, Arial'; c.fillText('NO FOOD TRUCKS ON THE GRASS. WE MEAN IT.', w / 2, h * .76); });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.75), new THREE.MeshLambertMaterial({ map: sign, side: THREE.DoubleSide })); m.position.set(-121, 1.9, 18); m.rotation.y = Math.PI / 2; B.addQuiet(m);
  // trees round the edge and in clumps, never on the path, the pond or the playground
  for (let k = 0, n = 0; k < 400 && n < 62; k++) { const x = -219 + B.rnd() * 98, z = -96 + B.rnd() * 188, edge = x < -200 || Math.abs(z) > 66; if (near(x, z) || Math.hypot((x + 172) / 32, (z + 44) / 24) < 1 || Math.hypot(x + 150, z - 30) < 19 || Math.hypot(x + 190, z - 32) < 11 || (x > -128 && z > 8 && z < 28) || (!edge && B.rnd() < .72) || T.trees.some(q => Math.hypot(q[0] - x, q[1] - z) < 6)) continue; T.trees.push([x, z, B.rnd() * TAU, .8 + B.rnd() * .5]); n++; }
}

// ---------- Fightin' Frycooks High: a small town on a Friday night ----------
function school(g) {
  const B = backdrop(g, { seed: 12 }), F = floorOf(g); reach(g, 340, 90);
  const tint = (x, z, d) => mix('#fff', (Math.floor(x / 150) + Math.floor(z / 140)) & 1 ? '#a8b070' : '#7a9a60', smooth(250, 500, d)).multiplyScalar(.9 + fbm(x / 120, z / 120, 3, 3) * .2);
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(300, 1200, d) * 60 * fbm(x / 260, z / 260, 3, 5), tint });
  // The neighbourhood starts right across the fence (Pat 2026-12-26: "tighter to the school"): Maple Street runs round the school and the
  // town park in one bending loop, the school's bus loop and lot drive open onto it (school.js), houses face it from the far side, and
  // the back streets wander off it. The floor reaches 210 m out, so roads here lie on it: clip: false.
  const ring = new THREE.CatmullRomCurve3([[-229, -88], [-190, -113], [-130, -108], [-60, -103], [24, -103], [104, -103], [131, -90], [134, -58], [128, -20], [127, 25], [132, 68], [123, 97], [98, 105], [58, 104], [0, 107], [-60, 104], [-130, 109], [-196, 101], [-223, 64], [-232, 10], [-226, -45]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true).getSpacedPoints(104).map(p => [p.x, p.z]);
  const inside = (x, z) => { let k = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[i], [bx, bz] = ring[j]; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) k = !k; } return k; };
  const keep = (x, z) => !inside(x, z), side = (path, o) => path.map(([x, z], i) => { const [ax, az] = path[Math.max(0, i - 1)], [bx, bz] = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(bx - ax, bz - az) || 1; return [x - (bz - az) / l * o, z + (bx - ax) / l * o]; });
  const T = townKit(B), lamps = [], art1 = [], art2 = [], flat = { clip: false, step: 10 }; for (let t = -900; t <= 900; t += 45) { art1.push([t, 300 + Math.sin(t / 260) * 40]); art2.push([-300 + Math.sin(t / 300) * 50, t]); }
  const main = [[131, -92], [165, -106], [200, -122], [260, -200], [300, -280], [330, -380], [350, -480]];
  for (const [p, w] of [[art1, 10], [art2, 10], [ring, 9], [main, 10]]) { T.roads.push(p); T.mark(p, w); }
  townPark(B, T, lamps);
  T.lots([main], { style: 'suburb', mix: { block: 6, apartments: 1 }, setback: [1, 3], gap: [0, 3], w: 10, p: 1, test: (x, z) => keep(x, z) && x > 190, trees: true, treeK: .3, lights: lamps });
  T.one('tower', 300, -330, .4, { style: 'city', scale: .8 }); T.one('tower', 360, -420, .3, { style: 'city', scale: .7 });
  const seeds = []; for (const [p, d] of [[ring, 9], [art1, 2], [art2, 2]]) for (let i = 4; i < p.length - 1; i += d) { const [ax, az] = p[i - 1], [bx, bz] = p[i], h = Math.atan2(bz - az, bx - ax); for (const q of [-1, 1]) seeds.push([bx, bz, h + q * Math.PI / 2]); }
  const inTown = (x, z) => keep(x, z) && Math.hypot(x, z) < 620;
  const streets = T.streets({ seeds, test: inTown, n: 130, step: 14, len: [100, 320], gap: 46, turn: .3, branch: .16, fill: 30, rect: [-620, -620, 620, 620] });
  T.lots([ring], { style: 'suburb', test: keep, p: 1, setback: [6, 10], gap: [3, 9], w: 9, trees: true, treeK: .55, lights: lamps });
  T.lots([...streets, art1, art2], { style: 'suburb', mix: { house: 10, apartments: .4 }, test: inTown, p: .86, trees: true, treeK: .6, lights: lamps, max: 780 });
  B.roads([side(ring, 6.2), side(ring, -6.2)], { w: 1.6, color: '#7d7a72', lift: .13, ...flat }); // sidewalks
  { const [m, ...more] = [B.roads(streets, { w: 8, lift: .15, ...flat }), B.roads([ring], { w: 9, lift: .17, ...flat }), B.roads([art1, art2, main], { w: 10, lift: .19, ...flat })]; m.geometry = mergeGeometries([m, ...more].map(q => q.geometry)); for (const q of more) { q.removeFromParent(); q.geometry.dispose(); q.material.dispose(); } } // all the blacktop in one draw
  const kerbside = []; for (let i = 2; i < ring.length - 1; i += 1 + Math.floor(B.rnd() * 7)) { const [ax, az] = ring[i], [bx, bz] = ring[i + 1], l = Math.hypot(bx - ax, bz - az), o = 3.4; kerbside.push([ax + (bz - az) / l * o, az - (bx - ax) / l * o, Math.atan2(-(bz - az), bx - ax), 1]); } // parked along the kerb
  B.place('car', kerbside, { variants: 3, sink: 0, tint: .5 });
  T.done({ tree: ['autumn', 'oak', 'tree', 'autumn'], treeVariants: 3 });
  B.place('autumn', B.spots(130, { rOut: 800, clear: 22, test: (x, z) => keep(x, z) && T.free(x, z, 4) }), { variants: 3 }); B.place('tree', B.spots(180, { rOut: 900, clear: 22, test: (x, z) => keep(x, z) && T.free(x, z, 4) }), { variants: 3 });
  B.lights(lamps, { color: '#ffd890', size: 3.2 });
  B.traffic(art1, { n: 10, speed: 18 }); B.traffic(ring.concat([ring[0]]), { n: 4, speed: 8 });
  B.ridge({ r: B.sight(.8), h: 60, rough: .2, freq: 4, c: '#2a3a3a', top: '#3a4a4a', seed: 6 });
}

// ---------- Twin Spud Drive-In: farm country at midnight ----------
function drivein(g) {
  const B = backdrop(g, { seed: 13 }), F = floorOf(g); reach(g, 330, 80);
  const tint = (x, z, d) => { if (d < 20) return C('#fff'); const f = (Math.floor((x + 40) / 110) * 7 + Math.floor((z + 30) / 90) * 3) % 4, row = .85 + .15 * Math.sin(x * .9);
    return mix('#fff', ['#6a7a3a', '#8a7a4a', '#5a6a2a', '#9a8a5a'][f], smooth(20, 80, d)).multiplyScalar(f === 0 || f === 2 ? row * 1.3 : 1.1); };
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(340, 1190, d) * 50 * fbm(x / 240, z / 240, 3, 7), tint });
  // corn right up to the tree line, farms with yard lights, the county road and its traffic, the town glowing in the east
  const road = [[-2000, 170], [-900, 128], [-400, 150], [-120, 146], [0, 145], [120, 145], [400, 150], [900, 176], [2000, 170]], side = [[260, -2000], [240, -700], [260, -300], [260, 146]];
  const offRoad = (x, z, r) => !(Math.abs(z - 147) < r && Math.abs(x) < 460) && !(Math.abs(x - 255) < r + 6 && z < 150) && !(Math.abs(x - DRIVE_X) < r && z > 0 && z < 150), keep = (x, z) => Math.hypot(x, z * 1.1) > 150 && offRoad(x, z, 13);
  B.place('corn', B.spots(260, { rOut: 330, clear: 30, test: keep, yaw: 0, scale: [1, 1.3] }), { variants: 3 });
  const farms = B.spots(16, { rIn: 220, rOut: 1100, clear: 100, test: (x, z) => offRoad(x, z, 50) }); B.place('farmhouse', farms, { variants: 2 });
  B.place('barn', farms.map(([x, z, y]) => [x + 36 * Math.cos(y), z - 36 * Math.sin(y), y, 1]), { variants: 1 });
  B.place('silo', farms.filter((_, i) => i % 3 === 0).map(([x, z, y]) => [x - 28, z + 30, y, 1]), { variants: 1 });
  B.place('hay', B.spots(120, { rIn: 180, rOut: 700, clear: 40, test: (x, z) => offRoad(x, z, 8) }), { variants: 1, sink: 0 });
  B.place('pine', B.spots(260, { rIn: 160, rOut: 900, clear: 40, test: (x, z) => offRoad(x, z, 9) }), { variants: 3 }); B.place('tree', B.spots(120, { rIn: 200, rOut: 900, clear: 40, test: (x, z) => offRoad(x, z, 9) }), { variants: 2 });
  B.lights(farms.map(([x, z]) => [x + 8, z + 8, 9]), { color: '#ffd8a0', size: 9 });
  B.lights(farms.map(([x, z]) => [x - 2, z, 3]), { color: '#ffc070', size: 2.5 });
  B.roads([side, road], { w: 8, color: '#fff', map: blacktop(), clip: false, lift: .12 }); B.roads([[[DRIVE_X, 84], [DRIVE_X, 142]]], { w: (x, z) => 11 + 9 * smooth(128, 142, z), color: '#6e6456', clip: false, step: 4, lift: .1 }); B.traffic(road, { n: 8, speed: 22 });
  // the town over the hill: a cluster of lights and a water tower
  const T = townKit(B), mainSt = [[650, -150], [760, -230], [880, -300], [1000, -340], [1120, -360]]; T.roads.push(mainSt); T.mark(mainSt, 10); B.roads([mainSt], { w: 10 });
  T.lots([mainSt], { style: 'prairie', mix: { block: 5, house: 2 }, setback: [1, 3], w: 10, p: 1, trees: true, treeK: .3 });
  const ts = T.streets({ seeds: mainSt.slice(1).flatMap(([x, z]) => [[x, z, Math.PI / 2 + .6], [x, z, -Math.PI / 2 + .6]]), test: (x, z) => x > 620 && x < 1250 && z > -650 && z < -40, n: 30, len: [100, 260], gap: 40, branch: .15, fill: 8, rect: [650, -600, 1200, -80] });
  B.roads(ts, { w: 7 }); T.lots(ts, { style: 'prairie', mix: { house: 8, apartments: .3 }, test: (x, z) => x > 620 && z < -40, p: .85, trees: true, treeK: .6 });
  T.done({ tree: ['tree', 'oak'] }); const twn = []; T.roads.forEach(p => p.forEach(([x, z]) => { if (x > 620 && B.rnd() < .5) twn.push([x, z]); }));
  B.place('watertower', [[760, -300, 0, 1.4]], { variants: 1, sink: 0 });
  B.lights(twn.map(([x, z]) => [x, z, 5]), { color: '#ffcf80', size: 7 }); B.lights(Array.from({ length: 80 }, () => [650 + B.rnd() * 500, -600 + B.rnd() * 500, 8]), { color: '#fff0c0', size: 7 });
  // the radio mast on the ridge, its red light the brightest thing out there
  B.place('mast', [[-520, -380, 0, 1]], { variants: 1, sink: 0 }); B.lights([[-520, -380, 62], [-520, -380, 32]], { color: '#ff2a1a', size: 10 });
  B.ridge({ r: B.sight(.75), h: 55, rough: .25, freq: 5, c: '#1e2a3a', top: '#2a3648', seed: 2 });
}

// ---------- Crinkle Cut Commons: Butte, Montana ----------
// Pat, 2026-12-27: "accurately": the Berkeley Pit, the mountains on each side of town, the headframes, uptown. The mall stands where Butte's
// does, on the Flat, and the hills come from real ground heights (butte-land.js). Going round from the north-west: Big Butte with
// its letter, uptown climbing the hill with the headframes over it (each on its own bearing, red lights at night), the pit due
// north, the working pit at the foot of the East Ridge, the granite ridge itself, the Highlands with snow on them to the south.
// (No statue on the ridge and no steeples: Pat's rule, no religious symbols.)
function mall(g) {
  const B = backdrop(g, { seed: 14 }), F = floorOf(g), T = townKit(B); reach(g, 640, 300);
  // the pits: ovals cut in benches, low on the town side, the far wall standing up behind
  const PITS = [{ x: 62, z: -418, rx: 158, rz: 104, k0: .4, floor: 1, lo: 40, hi: 112, n: 7, seed: 3, wet: true }, { x: 306, z: -372, rx: 88, rz: 58, k0: .3, floor: 16, lo: 44, hi: 112, n: 5, seed: 8 }];
  const kOf = (p, x, z) => Math.hypot((x - p.x) / p.rx, (z - p.z) / p.rz) / (.93 + .14 * fbm(Math.atan2(z - p.z, x - p.x) * 1.3 + 9, p.seed, 2, p.seed));
  const rim = (p, z) => p.lo + (p.hi - p.lo) * smooth(p.rz * .75, -p.rz * .8, z - p.z);
  const step = (p, k) => { const q = Math.min(1, Math.max(0, (k - p.k0) / (1 - p.k0))) * p.n, f = Math.min(p.n - 1, Math.floor(q)); return (f + smooth(.55, .95, q - f)) / p.n; }; // tread, face, tread, face
  const pitAt = (p, x, z) => p.floor + (rim(p, z) - p.floor) * step(p, kOf(p, x, z));
  const BB = spot(-52, 462), cone = (x, z) => 118 * Math.pow(Math.max(0, 1 - Math.hypot(x - BB[0], z - BB[1]) / 190), 1.05) * (.94 + .12 * fbm(x / 50, z / 50, 3, 5));
  const real = (x, z) => butteAt(x, z) * (.94 + .12 * fbm(x / 60, z / 60, 3, 2)) + 3 * fbm(x / 30, z / 30, 2, 4);
  const hills = (x, z, d) => {
    let h = Math.max(real(x, z), cone(x, z)); const r = Math.hypot(x, z);
    for (const p of PITS) {
      const k = kOf(p, x, z), away = Math.abs(bearing(x, z) - bearing(p.x, p.z)) / (Math.asin(p.rx / Math.hypot(p.x, p.z)) * 57.3);
      if (z > p.z && r < Math.hypot(p.x, p.z)) { const w = smooth(1.5, 1, away); h += (p.lo * smooth(-185, p.z + p.rz * .98, z) - h) * w; } // the hill climbs through town to the pit's near rim, which hides its lower half from the lot
      if (k < 1.5) h = rim(p, z) + (h - rim(p, z)) * smooth(1, 1.5, k); if (k < 1) h = pitAt(p, x, z) - 30 * smooth(1.01, .9, k); // the pit's own mesh lies over this
    }
    return h * smooth(20, 110, d);
  };
  const forest = (x, z, y) => { const b = bearing(x, z), east = b > 14 && b < 140, high = Math.abs(b) > 142; return (east ? y > 48 : high ? y > 58 : b < -100 ? y > 96 : false) && fbm(b / 3.4 + 40, y / 17, 3, 4) > (east ? .4 : .36) + (y > 128 ? .09 : 0); }; // measured across the face of the slope, not on the map: a steep side would smear into stripes
  const dOut = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - 208), Math.max(0, Math.abs(z) - 208)); // the hills start this far out; the grass starts at the kerb
  const tint = (x, z, d) => {
    const y = hills(x, z, dOut(x, z)), n = fbm(x / 70, z / 70, 3, 4), b = bearing(x, z), far = Math.hypot(x, z); let c;
    if (Math.abs(b) > 142 && y > 92 + 24 * n) c = mix('#e8eef4', '#c8d0da', n);                                   // the Highlands: snow down to the trees
    else if (forest(x, z, y)) c = mix('#22301f', '#36452c', n);                                                 // lodgepole and fir
    else if (b > 14 && b < 140 && y > 62) c = mix('#a39a8c', '#8a8274', n);                                      // the East Ridge's pale granite
    else c = mix('#b49a62', '#8c8052', smooth(.35, .65, n));                                                    // bunchgrass and sage
    if (b > -48 && b < -8 && y > 40 && far < 560 && fbm(x / 40, z / 40, 3, 9) > .58) c = mix('#8e6c4e', '#a68a68', n);  // old mine yards on the hill
    for (const p of PITS) { const k = kOf(p, x, z); if (k < 1.3) c = c.lerp(C('#a89880'), smooth(1.3, 1, k)); }
    return C(n > .5 ? '#8e8a54' : '#7c8050').lerp(c, smooth(0, 90, d)); // verges get watered now and then
  };
  B.land({ late: true, hole: holeOf(F, 2), R: 2000, hills: (x, z) => hills(x, z, dOut(x, z)), tint, cell: 13, grow: 1.034, mat: B.rockyVC() });
  for (const p of PITS) { // each pit drawn ring by ring, so the benches have edges
    const pos = [], cols = [], idx = [], N = 84, ks = []; for (let i = 0; i < p.n; i++) for (const f of [0, .55, .95]) ks.push(p.k0 + (1 - p.k0) * (i + f) / p.n); ks.unshift(.05); ks.push(1.06, 1.12);
    const wall = ['#8e8a84', '#a89880', '#b49a74', '#9a8a78', '#a8805c', '#b8a88c', '#98948c'];
    const ring = (k, drop, face, i) => { for (let a = 0; a <= N; a++) { const t = a / N * TAU, w = .93 + .14 * fbm((t > Math.PI ? t - TAU : t) * 1.3 + 9, p.seed, 2, p.seed), x = p.x + Math.cos(t) * p.rx * k * w, z = p.z + Math.sin(t) * p.rz * k * w, n = fbm(Math.cos(t) * 5 + i, Math.sin(t) * 5, 3, p.seed);
      pos.push(x, (k >= 1 ? rim(p, z) : pitAt(p, x, z)) - drop, z); const c = mix(wall[i % 7], n > .5 ? (p.wet ? '#a07a5a' : '#96785e') : '#7e7a76', smooth(.06, .22, Math.abs(n - .5))).multiplyScalar(face ? .78 : 1.16); cols.push(c.r, c.g, c.b); } };
    // every strip has its own two rows of points, so a tread and the face above it don't blur into each other
    for (let q = 0; q < ks.length - 1; q++) { const face = q > 0 && (q - 1) % 3 === 1, i = Math.floor(Math.max(0, q - 1) / 3), base = pos.length / 3; ring(ks[q], 0, face, i); ring(ks[q + 1], q === ks.length - 2 ? 12 : 0, face, i); for (let a = 0; a < N; a++) { const A = base + a, D = A + N + 1; idx.push(A, A + 1, D, A + 1, D + 1, D); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, B.rockyVC()); m.material.side = THREE.DoubleSide; B.addQuiet(m);
    if (p.wet) { const w = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), toon('#74472f')); w.scale.set(p.rx * p.k0 * 1.12, 1, p.rz * p.k0 * 1.12); w.position.set(p.x, p.floor + 1.2, p.z); B.addQuiet(w); } // the lake in it, the colour of rust
    // haul trucks going round the benches of the far wall, shovels and parked trucks working the faces
    const on = (i, deg) => { const t = deg * Math.PI / 180, k = p.k0 + (1 - p.k0) * (i + .3) / p.n, w = .93 + .14 * fbm(t * 1.3 + 9, p.seed, 2, p.seed); return [p.x + Math.cos(t) * p.rx * k * w, p.z + Math.sin(t) * p.rz * k * w]; };
    const flat = (x, z) => pitAt(p, x, z);
    for (const i of p.wet ? [3, 5] : [2, 3]) B.traffic(Array.from({ length: 15 }, (_, q) => on(i, -165 + q * 10.7)), { n: p.wet ? 3 : 4, speed: 7, h: .3, kind: 'haultruck', scale: 1.15, at: flat });
    for (const [i, d, kind] of p.wet ? [[4, -60, 'shovel'], [2, -120, 'shovel'], [4, -70, 'haultruck']] : [[1, -80, 'shovel'], [2, -50, 'shovel'], [1, -92, 'haultruck'], [3, -115, 'shovel']]) { const [x, z] = on(i, d); B.place(kind, [[x, z, kind === 'shovel' ? 1.2 : .1, 1.3, flat(x, z)]], { variants: 1, absY: true, sink: 0 }); }
  }
  // the Flat: big boxes with their lots, Harrison Avenue, the interstate
  const keep = (x, z) => !(Math.abs(x) < 125 && Math.abs(z) < 105), noPit = (x, z) => PITS.every(p => kOf(p, x, z) > 1.2);
  const boxes = [[-215, -80, Math.PI / 2, 1], [235, -75, -Math.PI / 2, 1], [255, 28, -Math.PI / 2, 1], [-250, 60, Math.PI / 2, 1], [250, 190, -Math.PI / 2, .9], [-200, 200, Math.PI / 2, .9]];
  B.place('store', boxes, { variants: 4 }); for (const [x, z] of boxes) T.keepOut(x, z, 40);
  for (const [x, z, w, d] of [[-179, -80, 30, 60], [-208, 60, 38, 60], [196, -75, 38, 60], [215, 28, 40, 54], [206, 190, 44, 60], [-168, 200, 26, 60]]) T.lot(x, z, w, d, 0, { fill: .3, color: '#4c4c52' }); // each store's own lot, a few cars left in it
  const lamps = []; for (let x = -330; x <= 330; x += 60) for (let z = -90; z <= 300; z += 60) if (keep(x, z) && Math.hypot(x, z) < 350 && B.rnd() < .6) lamps.push([x + 6, z + 6, 9]);
  B.lights(lamps, { color: '#ffd8a0', size: 4 });
  const hwy = [[-1100, 90], [-780, 20], [-560, -60], [-430, -90], [-300, -135], [-170, -165], [0, -172], [170, -160], [270, -128], [312, -60], [318, 60], [290, 200], [262, 330], [255, 420], [250, 580], [268, 780], [300, 1000]]; B.roads([hwy], { w: 14, color: '#4a4a4e', step: 9, clip: false, over: true }); B.traffic(hwy, { n: 22, speed: 34 }); // I-90 runs between the Flat and the hill
  const harrison = [[-120, 1000], [-138, 700], [-146, 460], [-146, 205], [-146, 0], [-150, -120], [-165, -200], [-184, -260], [-186, -300], [-186, -345], [-186, -390], [-188, -430], [-196, -470]]; // Harrison, then Main Street up the hill
  // the road past the mall: west it meets Harrison, east it bends round and joins the interstate
  const frontage = [[[-109, 80], [-146, 80]], [[109, 80], [205, 80], [240, 82], [266, 92], [284, 116], [294, 150], [294, 186]]];
  B.roads(frontage, { w: 12, color: '#fff', map: g.streetTex, per: 220, step: 6, clip: false, lift: .08, over: true }); for (const p of frontage) T.mark(p, 14);
  B.roads([harrison], { w: 10, step: 9, clip: false, over: true }); B.traffic(harrison, { n: 14, speed: 14 }); for (const [p, w] of [[hwy, 24], [harrison, 11]]) { T.roads.push(p); T.mark(p, w); }
  // uptown: brick blocks shoulder to shoulder on the streets that cross the hill, and the buildings that make its skyline
  const homes = [], cross = [-292, -326, -360, -394, -428].map((z, i) => [[-296 - i * 6, z + 6], [-240, z + 2], [-186, z], [-120, z - 2], [-72 + i * 3, z - 4]]);
  for (const p of cross) { T.roads.push(p); T.mark(p, 8); } B.roads(cross, { w: 8 });
  const S = T.S, high = (x, z, w, d, fl, wall, base, { roof = null, rise = 5, trim = '#d8ccb4', top = 1 } = {}) => { // a tall one: stone base, brick shaft, a heavy cornice
    const y = B.at(x, z), H = fl * 3.7; for (const q of [S, S.glow]) q.at(x, y, z, 0, 1); S.box(0, -14, 0, w + .5, 14 + 7.4, d + .5, base); S.box(0, 7.4, 0, w, H - 7.4, d, wall); S.windows(0, 0, w, d, 0, fl, 3.7, B.rnd, { per: Math.round(w / 3.4), pw: 1.3, ph: 1.9, lit: .5 });
    S.box(0, H - 3.9, 0, w + .5, .5, d + .5, trim); S.box(0, H, 0, w + 1.6, 1.1, d + 1.6, trim); if (roof) S.roof('hip', 0, H + 1.1, 0, w - 1, d - 1, rise, 0, roof, wall); else S.box(w * .2, H + 1.1, 0, 4, 2.6, 4, wall); T.keepOut(x, z, Math.hypot(w, d) / 2); T.buildings++; };
  high(-201, -340, 17, 17, 8, '#8a6050', '#a8a49c');                                                            // the Metals Bank, Park and Main
  high(-171, -374, 11, 16, 8, '#7c4e42', '#c8b490');                                                            // the Hirbour, tall and thin
  high(-134, -374, 20, 16, 9, '#b08a68', '#cbbfa8', { roof: '#5f8a76', rise: 6 });                                // the Finlen, its copper roof gone green
  high(-212, -408, 34, 18, 6, '#96705a', '#b8a88c');                                                            // the Hennessy
  high(-262, -408, 34, 20, 4, '#d8c8a4', '#c8bca4', { trim: '#e8dcc4' });                                        // the county courthouse, pale brick and stone
  high(-154, -340, 14, 14, 3, '#84544a', '#b0a08a'); high(-154, -340, 5, 5, 8, '#84544a', '#b0a08a', { roof: '#4a4a4e', rise: 5 }); // old City Hall and its clock tower
  const brick = { ...STYLES.western, tall: 1.5, tile: 0, halls: ['#8a6050', '#7c4e42'], walls: ['#87584a', '#785044', '#946854', '#6a4a40', '#a08068', '#c4b698', '#7e5a4c', '#8a7a6c'] };
  T.lots(cross, { style: brick, mix: { block: 8, apartments: .6 }, setback: [.5, 1.5], gap: [0, 1.5], w: 8, p: .97, lights: homes, max: 150 });
  // the East Side: streets of brick and miners' houses on the slope below the pits, right up to the near rim
  const below = [[-122, 250, -204], [-126, 270, -236], [-128, 290, -268], [-66, 300, -299]].map(([a, b, z]) => Array.from({ length: 7 }, (_, i) => [a + (b - a) * i / 6, z + 3 * Math.sin(i * 1.7 + z)])), up = [-62, 22, 104, 190].map(x => [[x, -202], [x + 2, -236], [x, -268], [x + 1, -298]]);
  for (const p of [...below, ...up]) { T.roads.push(p); T.mark(p, 6); } B.roads([...below, ...up], { w: 6 });
  for (const mix of [{ house: 7, block: 4, apartments: .8 }, { house: 1 }, { house: 1 }]) T.lots(below, { style: { ...brick, walls: [...brick.walls, '#d8d0bc', '#b8bcae', '#c4b088', '#a8b0b4'] }, mix, test: (x, z) => PITS.every(p => kOf(p, x, z) > 1.06), setback: [.5, 1.5], gap: [0, 2], scale: [.72, .85], w: 6, p: 1, trees: true, treeK: .1, lights: homes, max: 320 }); // more passes fill the gaps between
  for (const [b, r, y, s] of [[-43, 372, .7, .5], [-47.5, 352, .8, .42]]) { const [x, z] = spot(b, r); T.one('hall', x, z, y, { style: brick, scale: s }); } // the mining college under Big Butte
  // the headframes, each on its real bearing from the Flat: [bearing, distance, turn, scale]
  const frames = [[-41, 446, .3, 1.15], [-31, 466, -.3, 1.05], [-26, 470, -.3, 1.05], [-19.5, 482, .4, 1.3], [-16, 492, .1, 1.2], [-12, 470, -.6, 1.05], [-14.5, 372, .8, 1], [-60, 318, .5, .9], [-71, 400, -.4, .95], [-4, 520, .2, 1.05], [5, 530, -.5, 1.05], [-9.5, 430, 1, 1.1]]
    .map(([b, r, y, s]) => [...spot(b, r), y, s]); // Anselmo, Original, Steward, Mountain Con, Bell Diamond, Lexington, Belmont, Travona, Orphan Girl, Badger State, Granite Mountain, Kelley
  B.place('headframe', frames, { variants: 3, sink: 0, tint: .06 }); for (const [x, z] of frames) T.keepOut(x, z, 14);
  B.lights(frames.flatMap(([x, z, y, s]) => HEADFRAME.map(([a, h, b]) => { const X = x + (a * Math.cos(y) + b * Math.sin(y)) * s, Z = z + (b * Math.cos(y) - a * Math.sin(y)) * s; return [X, Z, h * s + B.at(x, z) - B.at(X, Z)]; })), { color: '#ff2a18', size: 5 });
  { // the letter on Big Butte, white stone facing the Flat, lit after dark
    // laid out as the eye sees it from the lot (degrees across, degrees up), then dropped onto the slope, so it reads straight
    const mid = bearing(...BB), on = (a, e) => { const t = (mid + a) * Math.PI / 180, sx = Math.sin(t), sz = -Math.cos(t), k = Math.tan(e * Math.PI / 180); for (let r = 240; r < 470; r += 1.5) if (hills(sx * r, sz * r, 999) > 5 + k * r) return [sx * r, sz * r]; return [sx * 462, sz * 462]; };
    const M = [[-1.35, 9.5], [-1.1, 12], [0, 10.4], [1.1, 12], [1.35, 9.5]], path = M.slice(1).map((q, i) => Array.from({ length: 5 }, (_, k) => on(M[i][0] + (q[0] - M[i][0]) * k / 4, M[i][1] + (q[1] - M[i][1]) * k / 4)));
    B.roads(path, { w: 2.8, color: '#f2eee2', step: 3, lift: 1.4 }); B.lights(path.flatMap(l => l.slice(0, 4).map(([x, z]) => [x, z, 2])), { color: '#fff4d8', size: 3 });
  }
  // miners' houses round uptown, neighbourhoods across the Flat
  const steep = (x, z) => Math.hypot(hills(x + 6, z, 999) - hills(x - 6, z, 999), hills(x, z + 6, 999) - hills(x, z - 6, 999)) / 12;
  const inSub = (x, z) => { const r = Math.hypot(x, z), b = bearing(x, z); return keep(x, z) && noPit(x, z) && r < 640 && steep(x, z) < .75 && (z > -120 ? r > 300 && hills(x, z, 999) < 30 : z < -195 && b > -62 && b < -6 && r < 480 && cone(x, z) < 12); };
  const seeds = []; for (let a = -.3; a < Math.PI + .3; a += TAU / 16) seeds.push([Math.cos(a) * 350, Math.sin(a) * 350, a + (B.rnd() - .5) * .6]); for (const [b, r] of [[-46, 320], [-40, 300], [-24, 275], [-15, 330], [-12, 420], [-20, 440], [-50, 360], [-36, 290], [-30, 262], [-43, 425], [-33, 480], [-8, 330], [-22, 470]]) seeds.push([...spot(b, r), B.rnd() * TAU]);
  const streets = T.streets({ seeds, test: inSub, n: 130, len: [80, 280], gap: 38, branch: .18, fill: 50, rect: [-600, -460, 640, 640] });
  B.roads(streets, { w: 7 }); T.lots(streets, { style: 'western', mix: { house: 10, apartments: .4, block: .3 }, test: inSub, p: .85, trees: true, treeK: .2, lights: homes, max: 620 });
  T.done({ tree: ['autumn', 'oak'] }); B.lights(homes, { color: '#ffc880', size: 3 });
  B.place('ponderosa', B.spots(620, { rIn: 330, rOut: 760, clear: 30, test: (x, z) => noPit(x, z) && T.free(x, z, 4) && forest(x, z, hills(x, z, 999)), scale: [.7, 1.1] }), { variants: 3 });
}

// ---------- Lake Schmaltz: the north woods in winter ----------
function lake(g) {
  const B = backdrop(g, { seed: 15 }), F = floorOf(g); reach(g, 420, 90);
  const bay = (x, z) => ((x - 40) / 420) ** 2 + ((z + 520) / 260) ** 2 < 1; // the rest of the lake, frozen, off to the north
  const tint = (x, z, d) => bay(x, z) ? C('#c8dcec') : mix('#fff', '#e8eef4', smooth(40, 200, d));
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => bay(x, z) ? -.3 : smooth(150, 900, d) * 90 * fbm(x / 220, z / 220, 4, 3) * (1 - .8 * smooth(1.6, .9, ((x - 40) / 420) ** 2 + ((z + 520) / 260) ** 2)), tint });
  // snowy pine forest everywhere the lake isn't, ice shacks and a plowed road out on the bay, cabins in the trees
  const offRoad = (x, z, r) => PLOWED.every(p => p.every(([a, b], i) => { if (!i) return true; const [c, d] = p[i - 1], ux = a - c, uz = b - d, t = Math.min(1, Math.max(0, ((x - c) * ux + (z - d) * uz) / (ux * ux + uz * uz))); return Math.hypot(x - c - ux * t, z - d - uz * t) > r; }));
  B.place('snowpine', B.spots(800, { rIn: 140, rOut: 1100, clear: 34, test: (x, z) => !bay(x, z) && offRoad(x, z, 8) }), { variants: 4, sink: .5 });
  B.place('shack', B.spots(40, { rect: [-300, -700, 400, -330], clear: 30, test: (x, z) => bay(x, z) && offRoad(x, z, 8) }), { variants: 4, sink: 0 });
  // the plowed road in from town, and the one that leaves it for the shacks out on the ice: packed snow and grit between the plow's banks
  const packed = paint(256, 64, (c, w, h) => { c.fillStyle = '#c2ccd6'; c.fillRect(0, 0, w, h); for (const [y, q] of [[.27, 9], [.73, 9]]) { c.fillStyle = 'rgba(120,122,126,.5)'; c.fillRect(0, h * y - q / 2, w, q); } for (let i = 0; i < 900; i++) { c.fillStyle = Math.random() < .5 ? 'rgba(96,90,84,.35)' : 'rgba(240,246,252,.6)'; c.fillRect(Math.random() * w, Math.random() * h, 3, 1.5); } }); packed.wrapS = THREE.RepeatWrapping;
  B.roads(PLOWED, { w: 7, color: '#fff', map: packed, per: 16, lift: .1, clip: false, step: 8 }); B.berms(PLOWED.map(p => p.filter(([, z]) => z < -90)), { at: 3.4, w: 2.6, h: .9, color: '#eef3f9' });
  const cabins = B.spots(18, { rIn: 220, rOut: 700, clear: 40, test: (x, z) => !bay(x, z) && offRoad(x, z, 14) }); B.place('cabin', cabins, { variants: 2 });
  B.ridge({ r: 1250, h: 210, rough: .7, freq: 6, c: '#5a6a7a', top: '#8a98a8', snow: 90, seed: 3 });
  B.ridge({ r: 900, h: 90, rough: .4, freq: 8, c: '#2e4438', top: '#4a6050', snow: 70, seed: 5, a0: .4, a1: 2.8 });
}

// ---------- Fry Gulch: the open desert at noon ----------
function desert(g) {
  // Valley of Fire on one side, Red Rock on the other: red sandstone domes and fins swirled with cream close in, a
  // winding two-lane road threading between them, yucca, Joshua trees and creosote on the red flats, and far off a
  // great escarpment, grey talus below, red bands and pale cream cliffs above, jagged against the blue.
  const B = backdrop(g, { seed: 16 }), F = floorOf(g); reach(g, 470, 110);
  const tint = (x, z, d) => { const n = fbm(x / 160, z / 160, 3, 2), m = fbm(x / 40, z / 40, 2, 7);
    const c = n > .55 ? mix('#d0907a', '#c07c66', m) : n > .4 ? mix('#e0b09a', '#d09a82', m) : mix('#f2dccb', '#e6c8b2', m); // red sand, orange, pale caliche
    return mix('#fff', c.getStyle(), smooth(20, 160, d)).multiplyScalar(1 + .2 * smooth(20, 160, d)); };
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(250, 900, d) * 45 * fbm(x / 220, z / 220, 3, 6), tint });
  // the highway carries on from the floor's edge, winding off between the rocks both ways (highway.js drives on it)
  const road = []; for (let x = -1900; x <= 1900; x += 30) road.push([x, roadZ(x)]);
  const run = s => { const p = []; for (let x = 219; x < 1900; x += 8) p.push([s * x, roadZ(s * x)]); return s < 0 ? p.reverse() : p; };
  B.roads([run(-1), run(1)], { w: HWY_W, color: '#fff', map: g.hwyTex, per: 60, lift: .06, step: 8, clip: false }); g.landAt = B.at;
  const nearRoad = (x, z, r) => { for (const [px, pz] of road) if (Math.abs(px - x) < r + 30 && Math.hypot(px - x, pz - z) < r) return true; return false; };
  // a dirt road to the ranch
  B.roads([[[-60, 230], [-90, 420], [-60, 620], [-200, 900]]], { w: 6, color: '#c08860', lift: .05 });
  B.place('farmhouse', [[-200, 900, 1, 1]], { variants: 1 }); B.place('watertower', [[-240, 920, 0, 1]], { variants: 1, sink: 0 });
  // the sandstone: clusters of domes and fins, thickest in a band around the valley, a few standing alone
  const rocks = B.spots(110, { rIn: 170, rOut: 800, clear: 40, test: (x, z) => !nearRoad(x, z, 22) && fbm(x / 160, z / 160, 2, 11) > .42 && !(z < 0 && Math.abs(x + 6) < 30 - z * .12), /* sky through the arch */ scale: [1.2, 3.2] });
  const land = (x, z) => B.at(x, z), stone = sandstone(true), QU = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), MX = new THREE.Matrix4(), PV = new THREE.Vector3(), SV = new THREE.Vector3();
  // close in, the wall's own neighbours: placed by hand so the lot sits in a bowl of the same rock. [kind, x, z, yaw, size]
  const near = [[0, -150, -96, .2, 1.3], [2, -148, -38, 1.1, 1.2], [3, -196, -150, .5, 1.5], [0, 158, -92, -.3, 1.4], [2, 146, -34, 2, 1.1], [3, 214, -120, 1.2, 1.7], [1, 186, 74, 1.1, 1.5], [2, 150, 98, .4, 1.2], [0, 96, 138, .15, 1.2], [2, 30, 150, 1.9, 1.1], [1, -62, 156, -.1, 1.4], [3, -150, 150, .8, 1.3], [2, -158, 60, .3, 1.2], [0, -78, -152, .1, 1.7], [3, 70, -176, 2.2, 1.5]];
  const all = [...near, ...rocks.map(([x, z, yaw, sc], i) => [i % 7 === 3 ? 3 : i % 4 === 1 ? 1 : i % 2 ? 0 : 2, x, z, yaw, sc * .9])];
  // One mesh per sixth of the compass, the far ones coarser, drawn after the lot that hides most of them, and without the sides nobody can ever see: facing away from every spot a camera can be, or in the ground.
  const shapes = [0, 1, 2, 3].map(k => outcrop(k)), rough = [0, 1, 2, 3].map(k => outcrop(k, 5.2)), cams = []; for (const x of [-150, 150]) for (const y of [-1, 90]) for (const z of [-150, 150]) cams.push([x, y, z]);
  const parts = Array.from({ length: 6 }, () => ({ pos: [], nor: [], col: [], idx: [] })), NM = new THREE.Matrix3(), TV = new THREE.Vector3();
  for (const [k, x, z, yaw, sc] of all) { const o = (Math.hypot(x, z) > 320 ? rough : shapes)[k], a = o.attributes, I = o.index.array, W = new Float32Array(a.position.count * 3), at = new Int32Array(a.position.count).fill(-1), P = parts[Math.floor((Math.atan2(z, x) / (2 * Math.PI) + 1) * 6 + .5) % 6];
    MX.compose(PV.set(x, land(x, z) - .4 * sc, z), QU.setFromAxisAngle(UP, yaw), SV.setScalar(sc)); NM.getNormalMatrix(MX); for (let i = 0; i < a.position.count; i++) TV.fromBufferAttribute(a.position, i).applyMatrix4(MX).toArray(W, i * 3);
    for (let i = 0; i < I.length; i += 3) { const [A, B2, C2] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], ax = W[A], ay = W[A + 1], az = W[A + 2], ux = W[B2] - ax, uy = W[B2 + 1] - ay, uz = W[B2 + 2] - az, vx = W[C2] - ax, vy = W[C2 + 1] - ay, vz = W[C2 + 2] - az, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (!cams.some(c => nx * (c[0] - ax) + ny * (c[1] - ay) + nz * (c[2] - az) > 0) || [A, B2, C2].every(q => W[q + 1] < land(W[q], W[q + 2]) - .8)) continue;
      for (const v of [I[i], I[i + 1], I[i + 2]]) { if (at[v] < 0) { at[v] = P.pos.length / 3; P.pos.push(W[v * 3], W[v * 3 + 1], W[v * 3 + 2]); TV.fromBufferAttribute(a.normal, v).applyMatrix3(NM).normalize(); P.nor.push(TV.x, TV.y, TV.z); P.col.push(a.color.getX(v), a.color.getY(v), a.color.getZ(v)); } P.idx.push(at[v]); } } }
  for (const o of [...shapes, ...rough]) o.dispose();
  for (const P of parts) { if (!P.idx.length) continue; const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P.pos, 3)); o.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(P.nor, v => Math.round(v * 127)), 3, true)); o.setAttribute('color', new THREE.Float32BufferAttribute(P.col, 3)); o.setIndex(P.idx); o.computeBoundingSphere(); B.addQuiet(new THREE.Mesh(o, stone)).renderOrder = 44; }
  B.place('redrock', B.spots(160, { rIn: 140, rOut: 900, clear: 30, test: (x, z) => !nearRoad(x, z, 10), scale: [.5, 1.8] }), { variants: 3, sink: .8 });
  // plants: creosote and scrub everywhere, yucca and Joshua trees in stands
  const within = R => ([x, z]) => Math.hypot(x, z) < R; // further out a bush is less than a pixel
  B.place('scrub', B.spots(700, { rIn: 115, rOut: 900, clear: 14, test: (x, z) => !nearRoad(x, z, 7) }).filter(within(560)), { variants: 4, sink: 0 });
  B.place('yucca', B.spots(380, { rIn: 115, rOut: 700, clear: 14, test: (x, z) => !nearRoad(x, z, 7) && fbm(x / 90, z / 90, 2, 13) > .45 }).filter(within(500)), { variants: 4, sink: 0 });
  B.place('joshua', B.spots(140, { rIn: 130, rOut: 800, clear: 20, test: (x, z) => !nearRoad(x, z, 8) && fbm(x / 120, z / 120, 2, 14) > .5 }), { variants: 5, sink: 0, scale: [.9, 1.5] });
  // buttes out on the flats, and the escarpment closing the horizon: talus, red bands, cream cliffs, jagged crest
  B.place('butte', [[480, -420, 1, 1.6], [-560, 300, .7, 1.8], [300, 600, .2, 1.6]], { variants: 2, sink: 0 });
  // tables of red rock on skirts of their own rubble, near ones and far ones, with sky between them
  const strata = [[0, '#b07a5e'], [.2, '#a86c52'], [.3, '#8e4c38'], [.34, '#a55c44'], [.6, '#b0664a'], [.78, '#a25a44'], [.88, '#c08a68'], [.95, '#cfa27e']];
  B.ridge({ r: B.sight(.62), h: 118, w: 210, rough: .12, freq: 2.6, a0: Math.PI * 1.02, a1: Math.PI * 1.98, strata, cliff: true, mesa: .5, seed: 8, seg: 260 });
  B.ridge({ r: B.sight(.9), h: 170, w: 330, rough: .12, freq: 3.4, strata: strata.map(([t, c]) => [t, mix(c, '#b88a78', .25).getStyle()]), cliff: true, mesa: .49, seed: 21, seg: 280 });
}

// ---------- Mudlick Hollow: forested hills at sunset ----------
function rally(g, lv) {
  // Mudlick Hollow sits in old-growth redwoods: past the fence the giants stand close, red-brown columns rising out
  // of ferns and fallen logs on a floor of red duff, their crowns far overhead; campsites with tents and picnic tables
  // in the clearings, a cabin or two, and the forest going on over the hills into the haze.
  const B = backdrop(g, { seed: 17 }), h0 = g.heightAt, X = 180, Z = 150; reach(g, 420);
  const cx = x => Math.max(-X, Math.min(X, x)), cz = z => Math.max(-Z, Math.min(Z, z));
  const creek = (x, z) => Math.abs(x - (74 + Math.sin(z * .045) * 10));
  const tint = (x, z, d) => { const n = fbm(x / 50, z / 50, 2, 8), m = fbm(x / 140, z / 140, 2, 4);
    return mix('#664632', '#4e6a30', smooth(.4, .6, n) * .8).lerp(C('#56402e'), smooth(.55, .7, m) * .5).lerp(C('#56402e'), 1 - smooth(0, 90, d)).multiplyScalar(.95 + .2 * n); }; // the hollow's own green at the edge // red duff, fern beds, mossy glades
  B.land({ hole: [-X + 1, -Z + 1, X - 1, Z - 1], R: 2000, base: (x, z) => { const c = cz(z); return Math.abs(z) > Z ? h0(cx(x + (creekX(c) - creekX(z)) * smooth(200, 80, Math.abs(x - 74))), c) : h0(cx(x), c); }, /* past the end the valley winds on with the creek */ tint,
    hills: (x, z, d) => smooth(0, 300, d) * (30 + 60 * fbm(x / 220, z / 220, 4, 2)) * smooth(6, 40, creek(x, z)) });
  const out = (x, z) => Math.abs(x) > g.bounds.x + 12 || Math.abs(z) > g.bounds.z + 12;
  // campsites in clearings just past the fence: tents, tables, fire rings
  const camps = [[-150, -40], [150, 60], [-40, 112], [60, -108], [-150, 90]];
  const clear = (x, z) => camps.every(([a, b]) => Math.hypot(x - a, z - b) > 16);
  B.place('tent', camps.flatMap(([x, z]) => [[x - 4, z, B.rnd() * TAU, 1], [x + 5, z + 3, B.rnd() * TAU, 1]]), { variants: 5, sink: 0 });
  B.place('cabin', [[-175, 40, .3, .9], [170, -20, -1.2, .9]], { variants: 1, sink: 0 });
  // the giants: close and thick around the bowl, a mix of ages, the far hills a sea of their crowns
  B.place('redwood', B.spots(650, { rect: [-520, -460, 520, 460], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 9 && clear(x, z), scale: [.8, 1.25] }), { variants: 5, sink: .8, foot: 3 });
  B.place('farpine', B.spots(900, { rect: [-1100, -1100, 1100, 1100], clear: -200, test: (x, z) => Math.abs(x) > 480 || Math.abs(z) > 430, scale: [1.8, 2.6] }), { variants: 2, sink: .6, tint: .3 }); // the far forest: crowns only
  B.place('pine', B.spots(300, { rect: [-460, -420, 460, 420], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8 && clear(x, z), scale: [.6, 1.1] }), { variants: 3, sink: .6 }); // young firs in the understory
  B.place('fern', B.spots(900, { rect: [-340, -300, 340, 300], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 4 && clear(x, z), scale: [.8, 1.5] }), { variants: 4, sink: .1 });
  B.place('log', B.spots(90, { rect: [-380, -340, 380, 340], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8 && clear(x, z) }), { variants: 4, sink: .4 });
  B.place('bush', B.spots(260, { rect: [-380, -340, 380, 340], clear: -200, test: (x, z) => out(x, z) && clear(x, z) }), { variants: 3, sink: .2 });
  B.lights(camps.map(([x, z]) => [x + 1.5, z + 3.4, .8]), { color: '#ff9a40', size: 2.4 }); // campfires at dusk
  B.ridge({ r: 1250, h: 230, rough: .6, freq: 5, c: '#3a4a3a', top: '#5a6a5a', seed: 5 });
}

// ---------- Tall Tale Lodge: Montana lake country ----------
// The lake runs on past camp to a far shore under forested hills, the valley walls carry the forest round,
// and a range of snow-capped peaks stands behind the Big One's mountain.
function camp(g) {
  const B = backdrop(g, { seed: 18 }), h0 = g.heightAt, X0 = -200, X1 = 200, Z0 = -440, Z1 = 220; reach(g, 1000);
  const cx = x => Math.max(X0, Math.min(X1, x)), cz = z => Math.max(Z0, Math.min(Z1, z));
  // the land carries on as camp's edges leave it: where the lake runs off the edge it carries on as a bay that
  // shelves up to a shore a few hundred metres out; everywhere else the valley walls rise into forested hills
  const dOut = (x, z) => Math.hypot(Math.max(X0 - x, 0, x - X1), Math.max(Z0 - z, 0, z - Z1));
  const base = (x, z) => { const e = h0(cx(x), cz(z)); return e < CAMP_WY ? Math.min(CAMP_WY + 1, e + Math.max(0, dOut(x, z) - 40) * .03) : e; };
  const landK = (x, z) => smooth(CAMP_WY - .2, CAMP_WY + 1.5, base(x, z));
  B.land({ hole: [X0 + 1, Z0 + 1, X1 - 1, Z1 - 1], R: 2000, base, cell: 14, grow: 1.08,
    hills: (x, z, d) => landK(x, z) * smooth(0, 400, d) * (20 + 70 * fbm(x / 180, z / 180, 4, 3)),
    tint: (x, z, d) => base(x, z) < CAMP_WY ? C('#b8a880') : mix('#4e7a3a', '#3e6a36', smooth(0, 300, d)).multiplyScalar(.8 + .4 * fbm(x / 90, z / 90, 3, 6)) }); // forest floor
  // the lake to the horizon (the old sheet stopped in a square): coarse cells, no swell on a lake
  if (g.waterMesh) { g.waterMesh.geometry.dispose(); g.waterMesh.geometry = gridPlane([-450, -200, 450, 500], 60, 1600, 1.15); g.waterMesh.position.set(0, CAMP_WY, 0); }
  // ...and its depth map over the whole new lake, not just camp's end: past the old map the water read as open deep water,
  // a hard line where the colour changed. Shallows, foam and the bed now follow the far shores too.
  const U = g.waterMesh?.material.userData.u;
  if (U?.uBed.value) { const d = bedTexture({ bed: (x, z) => B.at(x, z), y: CAMP_WY, rect: [-760, -200, 760, 1000], res: 768, max: 10 }); U.uBed.value.dispose(); U.uBed.value = d.tex; U.uBedRect.value.set(...d.rect); U.uBedMax.value = d.max; }
  const dry = (x, z) => B.at(x, z) > CAMP_WY + 1 && (x < X0 - 4 || x > X1 + 4 || z < Z0 - 4 || z > Z1 + 4);
  B.place('pine', B.spots(900, { rect: [-600, -700, 600, 800], clear: -400, test: dry, scale: [1.3, 2.3] }), { variants: 3, sink: .6 });
  B.place('farpine', B.spots(1500, { rect: [-900, -900, 900, 1100], clear: -400, test: (x, z) => dry(x, z) && (Math.abs(x) > 380 || z < -560 || z > 600), scale: [1.4, 2.4] }), { variants: 2, sink: .6 });
  B.place('farpine', B.spots(700, { rect: [-1400, -1400, 1400, 1500], clear: -400, test: (x, z) => dry(x, z) && (Math.abs(x) > 800 || z < -800 || z > 1000), scale: [2, 3] }), { variants: 3, sink: .6 });
  B.place('cabin', B.spots(8, { rect: [-600, -300, 600, 600], clear: -400, test: (x, z) => dry(x, z) && B.at(x, z) < CAMP_WY + 12 }), { variants: 2 });
  // the range (Pat's reference: the Missions over a Montana marsh): dark forest up to a ragged tree line, grey rock,
  // snow on the jagged tops and down the gullies; forested foothills in front, all of it close enough to read clearly
  B.ridge({ r: 1050, h: 420, w: 850, rough: .6, freq: 4.5, c: '#17352a', top: '#7a7c80', rock: '#4a4e56', tree: 190, snow: 235, seed: 21, real: true, seg: 220 });
  B.ridge({ r: 760, h: 170, w: 380, rough: .35, freq: 5, c: '#183628', top: '#2e4a36', rock: '#2a4032', tree: 400, seed: 22, real: true, a0: .25, a1: 2.9 });
}

// ---------- Central Spork: the city goes on ----------
function park(g) {
  const B = backdrop(g, { seed: 19 }), F = floorOf(g); reach(g, 520);
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, tint: (x, z, d) => mix('#fff', '#c0c4c8', smooth(100, 600, d)), hills: (x, z, d) => smooth(500, 1300, d) * 80 * fbm(x / 300, z / 300, 3, 9) });
  // block after block of towers, taller toward downtown in the north-east, then the river and the hills
  // (the streets are the park's own four avenues carried on, and more like them every 140 m; two towers between each pair)
  const lines = a => [a, a + 140, a + 280, a + 420, a + 560, a + 700, a + 840].flatMap(v => [-v, v]), rows = a => { const s = lines(a).sort((p, q) => p - q); return s.slice(1).flatMap((v, i) => { const u = s[i], n = Math.round((v - u) / 66); return Array.from({ length: n }, (_, k) => u + 10 + (v - u - 20) * (k + .5) / n); }); };
  const blocks = []; for (const x of rows(AVE_X)) for (const z of rows(AVE_Z)) { const r = Math.max(Math.abs(x), Math.abs(z)); if (r < 440 || r > 1050 || B.rnd() < .3) continue; blocks.push([x + (B.rnd() - .5) * 6, z + (B.rnd() - .5) * 6, 0, (x > 0 && z < 0 ? 1.4 : .9) * (.8 + B.rnd() * .7)]); }
  const T = townKit(B); for (const [x, z, , sc] of blocks) T.one('tower', x, z, 0, { style: 'city', scale: Math.min(1.8, sc * 1.1) }); T.done({ tree: null });
  const streets = [...lines(AVE_X).map(k => [[k, -1050], [k, 1050]]), ...lines(AVE_Z).map(k => [[-1050, k], [1050, k]])]; B.roads(streets, { w: 16, color: '#3a3a3e', lift: .05 });
  B.place('tree', B.spots(200, { rIn: 420, rOut: 1050, clear: 20 }), { variants: 3 });
  B.lights(blocks.filter(() => B.rnd() < .4).map(([x, z, , s]) => [x, z, 40 * s + 30]), { color: '#ff4030', size: 4 });
  B.ridge({ r: B.sight(.9), h: 110, rough: .3, freq: 4, c: '#6a7a6a', top: '#8a9a88', seed: 7 });
}

// ---------- Willamette U: Salem and the valley ----------
// Houses and trees all round, the Willamette River out west with the Eola Hills behind it, and the Cascades
// to the east, Mount Jefferson white above the rest.
function campus(g) {
  const B = backdrop(g, { seed: 20 }); reach(g, 640);
  const river = (x, z) => Math.abs(x - (-820 + Math.sin(z / 260) * 60)) < 55;
  B.land({ late: true, hole: [-698, -698, 698, 698], R: 2000, y: .9, tint: (x, z) => river(x, z) ? C('#4a6a86') : mix('#5f8a3a', '#7a9a4a', fbm(x / 200, z / 200, 3, 4)).multiplyScalar(1.15),
    hills: (x, z, d) => river(x, z) ? -.4 : (x < -900 ? smooth(-900, -1150, x) * 120 * fbm(x / 200, z / 200, 3, 2) : smooth(200, 1100, d) * 30 * fbm(x / 260, z / 260, 3, 4)) });
  // Salem's blocks fill the lawn round campus (clear of the capitol, the hospital and the streets the level lays)
  const wet = (x, z) => river(x, z) || x < -860, busy = (x, z) => (Math.abs(x) < 240 && z > -320 && z < 306) || Math.abs(z + 80) < 24 || Math.abs(z - 145) < 18 || Math.abs(x + 175) < 16 || Math.abs(x - 67) < 18 || wet(x, z);
  // the grid closes in a ring round campus and crosses the long streets instead of stopping short of them
  const inner = (x, z) => Math.abs(x) < 239 && Math.abs(z) < 299, noNS = (x, z) => inner(x, z) || wet(x, z), noEW = (x, z) => inner(x, z) || Math.abs(z + 80) < 24 || wet(x, z);
  // downtown Salem keeps its grid close in (it really is one); past it the neighbourhoods' streets wander
  const T = townKit(B), segs = [], lamps = [];
  for (let x = -840; x <= 600; x += 120) for (let z = -600; z < 600; z += 100) if (!noNS(x, z + 50)) segs.push([[x, z], [x, z + 100]]);
  for (let z = -600; z <= 600; z += 100) for (let x = -840; x < 600; x += 120) if (!noEW(x + 60, z)) segs.push([[x, z], [x + 120, z]]);
  for (const p of segs) { T.roads.push(p); T.mark(p, 10); }
  B.roads(segs, { w: 9, lift: .12, clip: false });
  // State, Mission, Winter, 12th and the railroad, on from the edge of the level's own strips until the haze has them
  const on = (a, b) => [-1, 1].map(s => [[a(s * 694), b(s * 694)], [a(s * 1500), b(s * 1500)]]), I = t => t, K = k => () => k, street = { color: '#47484c', lift: .12, clip: false };
  for (const [w, paths, o] of [[15, on(I, K(-79.9)), {}], [14, on(I, K(145)), {}], [12, on(K(-175), I), {}], [10, on(K(74.5), I), {}], [8.4, on(K(60.5), I), { color: '#7a7268' }]]) B.roads(paths, { ...street, w, ...o });
  const near = (x, z) => !busy(x, z) && Math.max(Math.abs(x), Math.abs(z)) < 620;
  T.lots(segs, { style: 'western', mix: { house: 6, block: 2, apartments: 1.5 }, test: near, p: .85, w: 9, trees: true, treeK: .6, lights: lamps, max: 700 });
  T.scatter(260, { rect: [-840, -600, 600, 600], test: (x, z) => near(x, z) && !T.onRoad(x, z, 12), style: 'western', mix: { house: 6, apartments: 1 }, yaw: () => Math.round(B.rnd() * 4) * Math.PI / 2 }); // back lots and alleys
  for (const [x, z] of B.spots(500, { rect: [-840, -600, 600, 600], clear: -1, test: (x, z) => near(x, z) && T.free(x, z, 4) })) T.trees.push([x, z, B.rnd() * TAU, .8 + B.rnd() * .5]);
  const far = (x, z) => !busy(x, z) && Math.max(Math.abs(x), Math.abs(z)) > 600 && Math.hypot(x, z) < 1150;
  const seeds = []; for (const p of segs) { const [[ax, az], [bx, bz]] = p; if (Math.max(Math.abs(bx), Math.abs(bz)) >= 590) seeds.push([bx, bz, Math.atan2(bz, bx) + (B.rnd() - .5)]); }
  const streets = T.streets({ seeds, test: far, n: 110, len: [100, 300], gap: 44, branch: .16, fill: 20, rect: [-1150, -1150, 1150, 1150] });
  B.roads(streets, { w: 8, clip: false }); T.lots(streets, { style: 'suburb', mix: { house: 10, apartments: .4 }, test: far, p: .75, trees: true, treeK: .6, lights: lamps, max: 500 });
  T.done({ tree: ['oak', 'tree', 'oak'] }); B.lights(lamps, { color: '#ffd890', size: 3 });
  B.place('tree', B.spots(450, { rIn: 200, rOut: 1300, clear: 10, test: (x, z) => !busy(x, z) || (x < -860 && !river(x, z)) }), { variants: 3 }); B.place('farpine', B.spots(300, { rIn: 760, rOut: 1500, clear: 10, test: (x, z) => !river(x, z) }), { variants: 2 });
  B.roads([[[-900, -1600], [-860, 0], [-880, 1600]]], { w: 1, color: '#4a6a86' }); // (the river itself is in the land's colours)
  B.ridge({ r: 1250, h: 90, rough: .3, freq: 5, c: '#4a6a3a', top: '#6a7a4a', seed: 14, a0: 2.2, a1: 4.1 }); // the Eola Hills
  B.ridge({ r: 1450, h: 160, rough: .6, freq: 8, c: '#4a5a6a', top: '#6a7888', snow: 140, seed: 15, a0: -1.2, a1: 1.2 }); // the Cascades
  B.hill({ x: 1500, z: -260, r: 220, h: 420, c: '#5a6a7a', top: '#8a96a4', snow: 210, seed: 6, y0: -10, rough: .2 }); // Mount Jefferson
}

export const HORIZONS = { railyard, school, drivein, mall, lake, desert, rally, camp, park, campus };
export function horizon(g) {
  const f = HORIZONS[g.level.id]; if (f) f(g, g.level);
  g.edgeInfo = { creek: creekX, hwy: HWY_Z, plowed: PLOWED[0][2][0], drive: DRIVE_X, storage: STORAGE_Z, ...g.edgeInfo }; naturalEdge(g);
}
