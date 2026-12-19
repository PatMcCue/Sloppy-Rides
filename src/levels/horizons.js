// What each level looks like past its fence, built with the backdrop kit (backdrop.js) once the level is up.
// Vinegar Pier builds its own (its coastline also shapes the sea floor), and the Tater Dome is indoors.
import * as THREE from 'three';
import { backdrop, fbm } from './backdrop.js';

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
  const homes = town(B, { x0: -900, x1: 900, z0: -900, z1: 900, p: .55, test: (x, z) => Math.hypot(x, z) > 420 && Math.hypot(x, z) < 950 && Math.abs(z - 420) > 40 });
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
  B.place('snowpine', B.spots(1100, { rIn: 140, rOut: 1300, clear: 34, test: (x, z) => !bay(x, z) }), { variants: 4, sink: .5 });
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
  B.place('butte', [[-520, -420, .4, 1.3], [640, -560, 1, 1.6], [820, 300, 2, 1.1], [-760, 380, .7, 1.8], [-300, 760, 1.4, 1.2], [420, 900, .2, 2]], { variants: 2, sink: 0 });
  B.ridge({ r: 1350, h: 160, rough: .75, freq: 6, c: '#9a6a5a', top: '#b88a78', seed: 8 });
  B.ridge({ r: 1050, h: 70, rough: .5, freq: 9, c: '#b86a40', top: '#d08a58', seed: 12, a0: 3.6, a1: 5.8 });
}

// ---------- Mudlick Hollow: forested hills at sunset ----------
function rally(g, lv) {
  const B = backdrop(g, { seed: 17 }), h0 = g.heightAt, X = 180, Z = 150; reach(g, 420);
  const cx = x => Math.max(-X, Math.min(X, x)), cz = z => Math.max(-Z, Math.min(Z, z));
  const creek = (x, z) => Math.abs(x - (74 + Math.sin(z * .045) * 10));
  const tint = (x, z, d) => mix('#fff', '#9aa060', smooth(100, 500, d) * fbm(x / 160, z / 160, 2, 4));
  const tm = g.S.children.find(o => o.isMesh && o.userData.ground && o.geometry?.parameters?.width === 2 * X)?.material.clone(); if (tm) tm.vertexColors = true;
  B.land({ hole: [-X + 1, -Z + 1, X - 1, Z - 1], mat: tm || null, R: 2000, base: (x, z) => h0(cx(x), cz(z)), tint, uv: (x, z) => [(x + X) / (2 * X), (Z - z) / (2 * Z)],
    hills: (x, z, d) => smooth(0, 300, d) * (30 + 60 * fbm(x / 220, z / 220, 4, 2)) * smooth(6, 40, creek(x, z)) });
  // pines over every hillside past the fence, thick enough to read as forest
  const out = (x, z) => Math.abs(x) > g.bounds.x + 14 || Math.abs(z) > g.bounds.z + 14;
  B.place('pine', B.spots(1300, { rect: [-1100, -1100, 1100, 1100], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8, scale: [.9, 1.6] }), { variants: 4, sink: .6 });
  B.place('autumn', B.spots(140, { rect: [-700, -700, 700, 700], clear: -200, test: (x, z) => out(x, z) && creek(x, z) > 8 }), { variants: 2 });
  const farms = [[-330, 260, .4, 1], [380, -300, 2, 1], [-420, -260, 1, 1]]; B.place('farmhouse', farms, { variants: 1 }); B.place('barn', farms.map(([x, z, y]) => [x + 30, z + 10, y, 1]), { variants: 1 });
  B.lights(farms.map(([x, z]) => [x, z, 8]), { color: '#ffd8a0', size: 4 });
  B.ridge({ r: 1250, h: 230, rough: .6, freq: 5, c: '#4a5a4a', top: '#7a8070', snow: 200, seed: 5 });
}

export const HORIZONS = { railyard, school, drivein, mall, lake, desert, rally };
export function horizon(g) { const f = HORIZONS[g.level.id]; if (f) f(g, g.level); }
