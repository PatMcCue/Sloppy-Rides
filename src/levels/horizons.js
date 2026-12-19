// What each level looks like past its fence, built with the backdrop kit (backdrop.js) once the level is up.
// Vinegar Pier builds its own (its coastline also shapes the sea floor), and the Tater Dome is indoors.
import * as THREE from 'three';
import { backdrop, fbm, gridPlane } from './backdrop.js';
import { WY as CAMP_WY } from './camp.js';
import { bedTexture } from '../waterkit.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const C = c => new THREE.Color(c);
const mix = (a, b, t) => C(a).lerp(C(b), Math.min(1, Math.max(0, t)));
const TAU = Math.PI * 2;

// the level's floor: the biggest flat plane lying at ground level
function floorOf(g) {
  let best = null, area = 0;
  for (const o of g.S.children) {
    if (!o.isMesh || o.geometry?.type !== 'PlaneGeometry') continue; const p = o.geometry.parameters; if (p.width * p.height <= area || p.width < 250) continue;
    if (Math.abs(o.rotation.x + Math.PI / 2) > .01 || Math.abs(o.position.y) > .2) continue; best = o; area = p.width * p.height;
  }
  return best;
}
const holeOf = (m, inset = 0) => { const p = m.geometry.parameters, x = m.position.x, z = m.position.z; return [x - p.width / 2 + inset, z - p.height / 2 + inset, x + p.width / 2 - inset, z + p.height / 2 - inset]; };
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
function railyard(g) {
  const B = backdrop(g, { seed: 11 }), F = floorOf(g); reach(g, 360, 90);
  const tint = (x, z, d) => { const n = fbm(x / 140, z / 140, 3, 1), field = (Math.floor(x / 160) + Math.floor(z / 130)) & 1;
    if (d < 30) return C('#fff'); return mix('#fff', field ? '#ffe0a0' : '#d8e0a0', smooth(30, 160, d)).multiplyScalar((.85 + n * .3) * (1 + .5 * smooth(30, 160, d))); }; // wheat and stubble
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(500, 1400, d) * 40 * fbm(x / 300, z / 300, 3, 2), tint });
  // the rails carry on past the fence, a freight parked on the sidings
  const rails = [-64, -52, -32, -20, -8].map(z => [[-1900, z], [1900, z]]);
  B.roads(rails, { w: 3.2, color: '#4a3a34', lift: .08 });
  B.roads(rails.flatMap(([[ax, z], [bx]]) => [[[ax, z - .75], [bx, z - .75]], [[ax, z + .75], [bx, z + .75]]]), { w: .25, color: '#b0a8a0', lift: .2, step: 60 });
  const cars = []; for (const z of [-52, -32, -8]) for (const s of [-1, 1]) { let x = 130 + B.rnd() * 60; const n = 6 + Math.floor(B.rnd() * 14); for (let k = 0; k < n; k++, x += 16) cars.push([s * x, z, 0, 1]); }
  B.place('boxcar', cars.filter((_, i) => i % 3), { variants: 4, sink: 0 }); B.place('tank', cars.filter((_, i) => !(i % 3)), { variants: 1, sink: 0 });
  // the town's industrial side: grain elevators, warehouses, the two stacks (their smoke is the level's)
  B.place('elevator', [[-150, -170, 0, 1], [-260, -230, .2, 1.1], [300, -260, -.3, .9]], { variants: 1, sink: 0 });
  B.place('warehouse', B.spots(18, { rect: [-420, -330, 420, -110], clear: 30, yaw: () => (B.rnd() < .5 ? 0 : Math.PI / 2) }), { variants: 4 });
  for (const c of g.chimneys || []) B.place('stack', [[c.x, c.z, 0, c.y / 34]], { variants: 1, sink: 0 });
  // houses to the south, the water tower, farms beyond
  const homes = town(B, { x0: -500, x1: 500, z0: 110, z1: 420, p: .62, test: (x, z) => !(Math.abs(x) < 120 && z < 130) });
  B.place('house', homes, { variants: 6 }); B.roads(streetsOf({ x0: -520, x1: 520, z0: 100, z1: 430 }), { w: 8 });
  B.place('tree', B.spots(140, { rect: [-560, 90, 560, 460], clear: 25 }), { variants: 3 });
  B.place('watertower', [[210, 150, 0, 1.3]], { variants: 1, sink: 0 });
  const farms = B.spots(14, { rIn: 600, rOut: 1200, clear: 40 }); B.place('farmhouse', farms, { variants: 2 }); B.place('barn', farms.map(([x, z, y]) => [x + 40, z + 20, y, 1]), { variants: 1 });
  B.place('silo', farms.filter((_, i) => i % 2).map(([x, z, y]) => [x - 30, z + 34, y, 1]), { variants: 1 });
  B.place('tree', B.spots(200, { rIn: 450, rOut: 1300, clear: 40 }), { variants: 3 });
  // the highway north of the yard, low buttes far off
  const hwy = [[-2000, -400], [-600, -380], [0, -360], [600, -380], [2000, -420]]; B.roads([hwy], { w: 12 }); B.traffic(hwy, { n: 18, speed: 30 });
  B.ridge({ r: B.sight(.85), h: 60, rough: .3, freq: 5, c: '#7a5a5a', top: '#a07a70', seed: 4 });
  B.lights([...homes.filter(() => B.rnd() < .4).map(([x, z]) => [x + 3, z + 4, 4]), ...farms.map(([x, z]) => [x + 10, z, 7])], { color: '#ffc070', size: 3 });
}

// ---------- Fightin' Frycooks High: a small town on a Friday night ----------
function school(g) {
  const B = backdrop(g, { seed: 12 }), F = floorOf(g); reach(g, 340, 90);
  const tint = (x, z, d) => mix('#fff', (Math.floor(x / 150) + Math.floor(z / 140)) & 1 ? '#a8b070' : '#7a9a60', smooth(250, 500, d)).multiplyScalar(.9 + fbm(x / 120, z / 120, 3, 3) * .2);
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(300, 1200, d) * 60 * fbm(x / 260, z / 260, 3, 5), tint });
  // the neighbourhood all round the school, lit windows and street lamps, downtown to the north-east
  const keep = (x, z) => !(Math.abs(x) < 130 && Math.abs(z) < 105);
  const homes = town(B, { x0: -620, x1: 620, z0: -560, z1: 560, p: .66, test: (x, z) => keep(x, z) && Math.hypot(x, z) < 640 && !(x > 160 && z < -160 && x < 420 && z > -420) });
  B.place('house', homes, { variants: 7 });
  const streets = streetsOf({ x0: -660, x1: 660, z0: -600, z1: 600 }); B.roads(streets, { w: 8 });
  B.place('autumn', B.spots(160, { rOut: 700, clear: 22, test: keep }), { variants: 3 }); B.place('tree', B.spots(220, { rOut: 900, clear: 22, test: keep }), { variants: 3 });
  B.place('store', B.spots(8, { rect: [180, -400, 400, -180], clear: 20, yaw: 0 }), { variants: 3 });
  B.place('tower', B.spots(6, { rect: [220, -380, 380, -220], clear: 20, yaw: 0, scale: [.6, .8] }), { variants: 3 });
  const lamps = []; for (const [[ax, az], [bx, bz]] of streets) for (let t = 0; t <= 1; t += 40 / Math.hypot(bx - ax, bz - az)) { const x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (keep(x, z) && Math.hypot(x, z) < 700) lamps.push([x + 5, z + 5, 6]); }
  B.lights(lamps, { color: '#ffd890', size: 3.2 });
  B.lights(homes.filter(() => B.rnd() < .45).map(([x, z]) => [x + 4, z + 4, 3.5]), { color: '#ffc070', size: 2.4 });
  B.traffic([[-900, 300], [900, 300]], { n: 10, speed: 18 }); B.traffic([[-300, -900], [-300, 900]], { n: 8, speed: 18 });
  B.ridge({ r: B.sight(.8), h: 60, rough: .2, freq: 4, c: '#2a3a3a', top: '#3a4a4a', seed: 6 });
}

// ---------- Twin Spud Drive-In: farm country at midnight ----------
function drivein(g) {
  const B = backdrop(g, { seed: 13 }), F = floorOf(g); reach(g, 330, 80);
  const tint = (x, z, d) => { if (d < 20) return C('#fff'); const f = (Math.floor((x + 40) / 110) * 7 + Math.floor((z + 30) / 90) * 3) % 4, row = .85 + .15 * Math.sin(x * .9);
    return mix('#fff', ['#6a7a3a', '#8a7a4a', '#5a6a2a', '#9a8a5a'][f], smooth(20, 80, d)).multiplyScalar(f === 0 || f === 2 ? row * 1.3 : 1.1); };
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(250, 1100, d) * 50 * fbm(x / 240, z / 240, 3, 7), tint });
  // corn right up to the tree line, farms with yard lights, the county road and its traffic, the town glowing in the east
  const keep = (x, z) => Math.hypot(x, z * 1.1) > 150;
  B.place('corn', B.spots(260, { rOut: 420, clear: 50, test: keep, yaw: 0, scale: [1, 1.3] }), { variants: 3 });
  const farms = B.spots(16, { rIn: 220, rOut: 1100, clear: 50 }); B.place('farmhouse', farms, { variants: 2 });
  B.place('barn', farms.map(([x, z, y]) => [x + 36 * Math.cos(y), z - 36 * Math.sin(y), y, 1]), { variants: 1 });
  B.place('silo', farms.filter((_, i) => i % 3 === 0).map(([x, z, y]) => [x - 28, z + 30, y, 1]), { variants: 1 });
  B.place('hay', B.spots(120, { rIn: 180, rOut: 700, clear: 40 }), { variants: 1, sink: 0 });
  B.place('pine', B.spots(260, { rIn: 160, rOut: 900, clear: 40 }), { variants: 3 }); B.place('tree', B.spots(120, { rIn: 200, rOut: 900, clear: 40 }), { variants: 2 });
  B.lights(farms.map(([x, z]) => [x + 8, z + 8, 9]), { color: '#ffd8a0', size: 9 });
  B.lights(farms.map(([x, z]) => [x - 2, z, 3]), { color: '#ffc070', size: 2.5 });
  const road = [[-2000, 160], [-400, 150], [0, 145], [400, 150], [2000, 170]]; B.roads([road, [[260, -2000], [260, 150]]], { w: 8 }); B.traffic(road, { n: 8, speed: 22 });
  // the town over the hill: a cluster of lights and a water tower
  const twn = B.spots(90, { rect: [700, -500, 1100, -150], clear: 10 }); B.place('house', twn, { variants: 4 }); B.place('watertower', [[760, -260, 0, 1.4]], { variants: 1, sink: 0 });
  B.lights(twn.map(([x, z]) => [x, z, 5]), { color: '#ffcf80', size: 7 }); B.lights(Array.from({ length: 80 }, () => [650 + B.rnd() * 500, -600 + B.rnd() * 500, 8]), { color: '#fff0c0', size: 7 });
  // the radio mast on the ridge, its red light the brightest thing out there
  B.place('mast', [[-520, -380, 0, 1]], { variants: 1, sink: 0 }); B.lights([[-520, -380, 62], [-520, -380, 32]], { color: '#ff2a1a', size: 10 });
  B.ridge({ r: B.sight(.75), h: 55, rough: .25, freq: 5, c: '#1e2a3a', top: '#2a3648', seed: 2 });
}

// ---------- Crinkle Cut Commons: suburban sprawl at night ----------
function mall(g) {
  const B = backdrop(g, { seed: 14 }), F = floorOf(g); reach(g, 320, 80);
  const tint = (x, z, d) => d < 60 ? C('#fff') : mix('#a0a8a0', '#6a7a5a', fbm(x / 100, z / 100, 3, 4)).multiplyScalar(.7);
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(400, 1300, d) * 70 * fbm(x / 280, z / 280, 3, 8), tint });
  // the parking lot runs on into the neighbours' lots: big boxes, a few cars left overnight, lamp standards
  const keep = (x, z) => !(Math.abs(x) < 125 && Math.abs(z) < 105);
  B.place('store', [[-260, -160, 0, 1], [-140, -260, 0, 1], [40, -280, 0, 1.1], [240, -230, 0, 1], [320, -60, -Math.PI / 2, 1], [-320, 40, Math.PI / 2, 1], [300, 160, -Math.PI / 2, .9]], { variants: 4 });
  B.place('car', B.spots(70, { rOut: 360, clear: 14, test: keep, yaw: () => (B.rnd() < .5 ? 0 : Math.PI) }), { variants: 4, sink: 0 });
  const lamps = []; for (let x = -330; x <= 330; x += 60) for (let z = -300; z <= 300; z += 60) if (keep(x, z) && Math.hypot(x, z) < 360 && B.rnd() < .6) lamps.push([x + 6, z + 6, 9]);
  B.lights(lamps, { color: '#ffd8a0', size: 4 });
  // the interstate on a raised bed, both ways busy, then houses, the office park and the city's towers
  const hwy = [[-2000, 430], [-500, 420], [0, 415], [500, 420], [2000, 440]]; B.roads([hwy], { w: 22, color: '#3a3a40' }); B.traffic(hwy, { n: 34, speed: 34 });
  const ramp = [[0, 415], [60, 300], [80, 140]]; B.roads([ramp], { w: 9 });
  const homes = town(B, { x0: -900, x1: 900, z0: -900, z1: 900, p: .4, test: (x, z) => Math.hypot(x, z) > 440 && Math.hypot(x, z) < 820 && Math.abs(z - 420) > 40 });
  B.place('house', homes, { variants: 6 }); B.lights(homes.filter(() => B.rnd() < .5).map(([x, z]) => [x + 4, z + 4, 3.5]), { color: '#ffc070', size: 2.6 });
  B.place('tree', B.spots(260, { rIn: 380, rOut: 1000, clear: 30 }), { variants: 3 });
  B.place('tower', B.spots(9, { rect: [-600, -560, -400, -440], clear: 10, yaw: 0, scale: [.7, .9] }), { variants: 3 });
  const city = B.spots(40, { rect: [-200, -900, 500, -640], clear: 10, yaw: 0, scale: [1.3, 2.2] }); B.place('tower', city, { variants: 6 });
  B.lights(city.map(([x, z]) => [x, z, 90]), { color: '#ff4030', size: 4 }); // aircraft warning lights on top
  B.ridge({ r: B.sight(.8), h: 70, rough: .25, freq: 4, c: '#1a2028', top: '#283038', seed: 9, a0: -.5, a1: 3.8 });
}

// ---------- Lake Schmaltz: the north woods in winter ----------
function lake(g) {
  const B = backdrop(g, { seed: 15 }), F = floorOf(g); reach(g, 420, 90);
  const bay = (x, z) => ((x - 40) / 420) ** 2 + ((z + 520) / 260) ** 2 < 1; // the rest of the lake, frozen, off to the north
  const tint = (x, z, d) => bay(x, z) ? C('#c8dcec') : mix('#fff', '#e8eef4', smooth(40, 200, d));
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => bay(x, z) ? -.3 : smooth(150, 900, d) * 90 * fbm(x / 220, z / 220, 4, 3) * (1 - .8 * smooth(1.6, .9, ((x - 40) / 420) ** 2 + ((z + 520) / 260) ** 2)), tint });
  // snowy pine forest everywhere the lake isn't, ice shacks and a plowed road out on the bay, cabins in the trees
  B.place('snowpine', B.spots(800, { rIn: 140, rOut: 1100, clear: 34, test: (x, z) => !bay(x, z) }), { variants: 4, sink: .5 });
  B.place('shack', B.spots(40, { rect: [-300, -700, 400, -330], clear: 30, test: bay }), { variants: 4, sink: 0 });
  B.roads([[[-60, -150], [10, -330], [80, -520], [160, -700]]], { w: 6, color: '#a8b8c8', lift: .1 });
  const cabins = B.spots(18, { rIn: 220, rOut: 700, clear: 40, test: (x, z) => !bay(x, z) }); B.place('cabin', cabins, { variants: 2 });
  B.ridge({ r: 1250, h: 210, rough: .7, freq: 6, c: '#5a6a7a', top: '#8a98a8', snow: 90, seed: 3 });
  B.ridge({ r: 900, h: 90, rough: .4, freq: 8, c: '#2e4438', top: '#4a6050', snow: 70, seed: 5, a0: .4, a1: 2.8 });
}

// ---------- Fry Gulch: the open desert at noon ----------
function desert(g) {
  const B = backdrop(g, { seed: 16 }), F = floorOf(g); reach(g, 420, 100);
  const tint = (x, z, d) => mix('#fff', fbm(x / 200, z / 200, 3, 2) > .55 ? '#e0b08a' : '#f4e0c0', smooth(30, 300, d));
  B.land({ hole: holeOf(F, 2), plane: F, R: 2000, hills: (x, z, d) => smooth(300, 1000, d) * 30 * fbm(x / 200, z / 200, 3, 6), tint });
  // the highway runs on both ways to the horizon (the potato truck has to come from somewhere), a dirt road to a ranch
  const hwy = [[-2000, 4], [2000, 4]]; B.roads([hwy], { w: 11, color: '#3a3a40', lift: .05 }); B.traffic(hwy, { n: 6, speed: 30 });
  B.roads([[[-60, 230], [-80, 500], [-200, 900]]], { w: 6, color: '#c09868', lift: .05 });
  B.place('farmhouse', [[-200, 900, 1, 1]], { variants: 1 }); B.place('watertower', [[-240, 920, 0, 1]], { variants: 1, sink: 0 });
  B.place('scrub', B.spots(500, { rIn: 120, rOut: 900, clear: 20 }), { variants: 3, sink: 0 });
  B.place('redrock', B.spots(120, { rIn: 160, rOut: 1000, clear: 30, scale: [.6, 2.4] }), { variants: 3, sink: .8 });
  // buttes standing out on the flats, the far range blue with distance
  B.place('butte', [[-420, -330, .4, 1.3], [480, -420, 1, 1.6], [560, 240, 2, 1.1], [-560, 300, .7, 1.8], [-220, 520, 1.4, 1.2], [300, 600, .2, 1.6], [120, -560, .9, 1.2]], { variants: 2, sink: 0 });
  B.ridge({ r: B.sight(.85), h: 120, rough: .75, freq: 6, c: '#a8705a', top: '#c09080', seed: 8 });
}

// ---------- Mudlick Hollow: forested hills at sunset ----------
function rally(g, lv) {
  const B = backdrop(g, { seed: 17 }), h0 = g.heightAt, X = 180, Z = 150; reach(g, 420);
  const cx = x => Math.max(-X, Math.min(X, x)), cz = z => Math.max(-Z, Math.min(Z, z));
  const creek = (x, z) => Math.abs(x - (74 + Math.sin(z * .045) * 10));
  // the level's ground texture is a painted map of the hollow, so past it the land takes the plain grain in the same greens
  const tint = (x, z, d) => mix('#6a8a3a', '#8a9a50', smooth(100, 500, d) * fbm(x / 160, z / 160, 2, 4)).multiplyScalar(.9 + .25 * fbm(x / 60, z / 60, 2, 8));
  B.land({ hole: [-X + 1, -Z + 1, X - 1, Z - 1], R: 2000, base: (x, z) => h0(cx(x), cz(z)), tint,
    hills: (x, z, d) => smooth(0, 300, d) * (30 + 60 * fbm(x / 220, z / 220, 4, 2)) * smooth(6, 40, creek(x, z)) });
  // pines over every hillside past the fence, thick enough to read as forest
  const out = (x, z) => Math.abs(x) > g.bounds.x + 14 || Math.abs(z) > g.bounds.z + 14;
  B.place('pine', B.spots(1100, { rect: [-460, -420, 460, 420], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8, scale: [.9, 1.7] }), { variants: 4, sink: .6 });
  B.place('farpine', B.spots(1300, { rect: [-460, -420, 460, 420], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8, scale: [1.1, 1.8] }), { variants: 2, sink: .6 }); // thicker on the bowl's walls
  B.place('farpine', B.spots(900, { rect: [-1100, -1100, 1100, 1100], clear: -200, test: (x, z) => Math.abs(x) > 400 || Math.abs(z) > 380, scale: [1.2, 2] }), { variants: 2, sink: .6 });
  B.place('autumn', B.spots(140, { rect: [-700, -700, 700, 700], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8 }), { variants: 2 });
  const farms = [[-330, 260, .4, 1], [380, -300, 2, 1], [-420, -260, 1, 1]]; B.place('farmhouse', farms, { variants: 1 }); B.place('barn', farms.map(([x, z, y]) => [x + 30, z + 10, y, 1]), { variants: 1 });
  B.lights(farms.map(([x, z]) => [x, z, 8]), { color: '#ffd8a0', size: 4 });
  B.ridge({ r: 1250, h: 230, rough: .6, freq: 5, c: '#4a5a4a', top: '#7a8070', snow: 200, seed: 5 });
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
  const blocks = []; for (let x = -1000; x <= 1000; x += 70) for (let z = -1000; z <= 1000; z += 70) { const r = Math.max(Math.abs(x), Math.abs(z)); if (r < 440 || r > 1050 || B.rnd() < .3) continue; blocks.push([x + (B.rnd() - .5) * 20, z + (B.rnd() - .5) * 20, 0, (x > 0 && z < 0 ? 1.4 : .9) * (.8 + B.rnd() * .7)]); }
  B.place('tower', blocks, { variants: 8 });
  const streets = []; for (let k = -1050; k <= 1050; k += 140) streets.push([[k, -1050], [k, 1050]], [[-1050, k], [1050, k]]); B.roads(streets, { w: 12, color: '#3a3a3e', lift: .05 });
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
  B.land({ hole: [-698, -698, 698, 698], R: 2000, y: .9, tint: (x, z) => river(x, z) ? C('#4a6a86') : mix('#5f8a3a', '#7a9a4a', fbm(x / 200, z / 200, 3, 4)).multiplyScalar(1.15),
    hills: (x, z, d) => river(x, z) ? -.4 : (x < -900 ? smooth(-900, -1150, x) * 120 * fbm(x / 200, z / 200, 3, 2) : smooth(200, 1100, d) * 30 * fbm(x / 260, z / 260, 3, 4)) });
  // Salem's blocks fill the lawn round campus (clear of the capitol, the hospital and the streets the level lays)
  const busy = (x, z) => (Math.abs(x) < 240 && z > -320 && z < 280) || Math.abs(z + 74) < 16 || Math.abs(z - 111) < 16 || (Math.abs(x + 130) < 14 && Math.abs(z) < 350) || (Math.abs(x - 62) < 18 && z > -280 && z < 700) || river(x, z) || x < -860;
  const homes = town(B, { x0: -1100, x1: 1100, z0: -1100, z1: 1100, p: .62, test: (x, z) => !busy(x, z) && B.rnd() < 1 - .85 * smooth(450, 950, Math.hypot(x, z)) });
  B.place('house', homes, { variants: 7 });
  const segs = []; for (let x = -840; x <= 1100; x += 120) for (let z = -1100; z < 1100; z += 100) if (!busy(x, z + 50)) segs.push([[x, z], [x, z + 100]]);
  for (let z = -1100; z <= 1100; z += 100) for (let x = -840; x < 1100; x += 120) if (!busy(x + 60, z)) segs.push([[x, z], [x + 120, z]]);
  B.roads(segs, { w: 9, lift: .12, clip: false });
  B.place('tree', B.spots(450, { rIn: 200, rOut: 1300, clear: 10, test: (x, z) => !busy(x, z) || (x < -860 && !river(x, z)) }), { variants: 3 }); B.place('farpine', B.spots(300, { rIn: 760, rOut: 1500, clear: 10, test: (x, z) => !river(x, z) }), { variants: 2 });
  B.roads([[[-900, -1600], [-860, 0], [-880, 1600]]], { w: 1, color: '#4a6a86' }); // (the river itself is in the land's colours)
  B.ridge({ r: 1250, h: 90, rough: .3, freq: 5, c: '#4a6a3a', top: '#6a7a4a', seed: 14, a0: 2.2, a1: 4.1 }); // the Eola Hills
  B.ridge({ r: 1450, h: 160, rough: .6, freq: 8, c: '#4a5a6a', top: '#6a7888', snow: 140, seed: 15, a0: -1.2, a1: 1.2 }); // the Cascades
  B.hill({ x: 1500, z: -260, r: 220, h: 420, c: '#5a6a7a', top: '#8a96a4', snow: 210, seed: 6, y0: -10, rough: .2 }); // Mount Jefferson
}

export const HORIZONS = { railyard, school, drivein, mall, lake, desert, rally, camp, park, campus };
export function horizon(g) { const f = HORIZONS[g.level.id]; if (f) f(g, g.level); }
