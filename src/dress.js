// Per-level set dressing: what each place would actually have lying around, put where it would actually be.
// Runs after the level is built and before the quirks are placed (so they find room around all this).
import * as THREE from 'three';
import * as P from './props.js';
import * as D from './dressing.js';
import { onGround } from './levels/lkit.js';
import { picnicTable } from './levels/school.js';
import { tumbleweeds } from './tumbleweed.js';
import { seaside } from './seaside.js';
import { shrinkCanvas } from './lowmem.js';
import * as CAMP_L from './levels/camp.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
// a row of bushes from (x0, z0) to (x1, z1), every `step` metres, skipping any within `gap` of the points in `skip`
function hedge(g, x0, z0, x1, z1, step, kind, s = 1, skip = [], gap = 3) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n + rnd(-.3, .3), z = z0 + (z1 - z0) * i / n + rnd(-.3, .3); if (skip.some(([sx, sz]) => Math.hypot(sx - x, sz - z) < gap)) continue; D.bush(g, x, z, s * rnd(.85, 1.15), kind); }
}
// n bushes scattered in a ring band around (x, z)
function clumps(g, x, z, r0, r1, n, kind, s = 1) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), r = rnd(r0, r1); D.bush(g, x + Math.cos(a) * r, z + Math.sin(a) * r, s * rnd(.8, 1.3), kind); } }

// ---------- the campground in the pines at Mudlick Hollow ----------
// Pine Knot Campground: six sites round a loop, each with a fire ring and a tent (or a camper), chairs round the fire,
// coolers, site posts and lanterns; the camp host's firewood rack and bear locker by the gate; outhouses; a
// clothesline; a canoe someone hauled up from the creek. All of it gives way to a truck.
export const CAMP = { x: 15, z: -30, r: 20 };
function campground(g, cx, cz) {
  const at = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  const face = (x, z) => Math.atan2(cx - x, cz - z); // yaw that faces the middle
  // the gate: the routed sign, the host's firewood and the bear locker
  onGround(g, () => {
    D.woodSign(g, cx - 4, cz - 19.5, Math.PI, [['PINE KNOT CAMPGROUND', 30], ['SITES 1-6 · QUIET HOURS 10PM-6AM', 17], ['CAMP HOST: LORRAINE (SHE MEANS IT)', 15, '#ffd84a']], { w: 4.4, h: 1.6, name: 'Campground sign', points: 120 });
    D.woodSign(g, cx + 17.5, cz - 4, -Math.PI / 2, [['PLEASE', 26], ['DO NOT FEED THE BEARS', 18], ['OR THE FOOD TRUCKS', 15, '#ffd84a']], { w: 2.6, h: 1.3, name: 'Bear sign', points: 60 });
  });
  D.firewood(g, cx + 3.5, cz - 18, 0); D.bearBox(g, cx + 6.5, cz - 17.5, 0);
  D.woodBarrel(g, cx + 1, cz - 17.6, 'water'); D.woodBarrel(g, cx + 1.9, cz - 18.3, 'plain');
  D.outhouse(g, cx + 16, cz + 9, -Math.PI / 2); D.outhouse(g, cx + 16.2, cz + 11.2, -Math.PI / 2);
  D.campfire(g, cx, cz, { stump: true }); // the big communal ring in the middle
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .4; D.campChair(g, cx + Math.cos(a) * 2, cz + Math.sin(a) * 2, Math.atan2(-Math.cos(a), -Math.sin(a))); }
  const sites = [-2.2, -1.2, -.2, .8, 1.8, 2.8];
  sites.forEach((a, i) => {
    const n = i + 1, [tx, tz] = at(a, 13), [fx, fz] = at(a, 9.5), [px, pz] = at(a + .32, 8), yaw = face(tx, tz);
    if (n === 3) { // the retirees: a canned-ham camper, an awning, two chairs and a pickup that tows it
      D.camper(g, tx, tz, yaw + Math.PI / 2); onGround(g, () => P.junkCar(g, ...at(a + .42, 14.5), yaw + Math.PI / 2, '#6a8a4a'));
    } else D.tent(g, tx, tz, yaw, { style: n === 5 ? 'aframe' : 'dome', cols: n === 2 ? ['#e86a1a', '#3a3a40'] : undefined });
    D.campfire(g, fx, fz, { stump: false });
    for (const s of [-1, 1]) { const [cx2, cz2] = at(a + s * .14, 9.3); const c = D.campChair(g, cx2 + (fx - cx2) * .35, cz2 + (fz - cz2) * .35, face(cx2, cz2) + Math.PI + s * .5); void c; }
    D.cooler(g, ...at(a - .2, 11.2), yaw + .3);
    D.sitePost(g, px, pz, n); D.lanternPost(g, ...at(a - .3, 12));
    onGround(g, () => picnicTable(g, ...at(a + .35, 11.5), yaw + Math.PI / 2));
    if (n === 4) D.canoe(g, ...at(a + .25, 15.5), yaw + Math.PI / 2, '#c4161c');
    if (n === 6) { D.woodBarrel(g, ...at(a + .3, 14.6), 'cider'); D.cooler(g, ...at(a + .3, 13.5), yaw); }
  });
  { const [x0, z0] = at(.8 + .5, 15.5), [x1, z1] = at(.8 + .85, 15.5); D.clothesline(g, x0, z0, x1, z1); } // between sites 4 and 5
  clumps(g, cx, cz, 16.5, 19.5, 18, 'green', 1.1); clumps(g, cx, cz, 15, 19, 6, 'autumn', 1);
}

// ---------- the back of the gym: where everybody goes to say what they really think ----------
// Spray paint on the east wall (the side nobody watches): the headline, drips, tags, a caricature, and a grey
// rectangle where the janitor tried to roll over last week's version. Spray cans in the weeds below.
function gymGraffiti(g) {
  const tex = paintCanvas(1536, 512, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = 'rgba(150,140,120,.85)'; c.fillRect(w * .62, h * .1, w * .3, h * .5); // the janitor's buff-out patch
    c.font = '900 64px "Permanent Marker", cursive'; c.fillStyle = 'rgba(40,40,40,.25)'; c.fillText('TALLOWS', w * .66, h * .4); // ghost of the old one bleeding through
    const spray = (txt, x, y, size, col, rot = 0, outline = '#111') => {
      c.save(); c.translate(x, y); c.rotate(rot); c.font = `900 ${size}px "Permanent Marker", "Comic Sans MS", cursive`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineJoin = 'round'; c.lineWidth = size * .14; c.strokeStyle = outline; c.strokeText(txt, 0, 0); c.fillStyle = col; c.fillText(txt, 0, 0);
      const m = c.measureText(txt).width; c.fillStyle = col; // drips running down from the letters
      for (let i = 0; i < txt.length * 1.4; i++) { const dx = -m / 2 + Math.random() * m, len = 10 + Math.random() * size * .9; c.fillRect(dx, size * .25, 3 + Math.random() * 3, len); c.beginPath(); c.arc(dx + 2.5, size * .25 + len, 3.5, 0, 7); c.fill(); }
      c.restore();
    };
    spray('PRINCIPAL', w * .3, h * .3, 120, '#ff3a6e', -.06);
    spray('TALLOWS SUX', w * .36, h * .62, 150, '#ffd21a', -.04, '#2a1a4a');
    spray('!!!', w * .62, h * .55, 110, '#3ad0ff', .1);
    // the caricature: bald, a mustache, steam coming off his head
    c.save(); c.translate(w * .78, h * .36); c.strokeStyle = '#111'; c.lineWidth = 9; c.fillStyle = '#ffd8b0';
    c.beginPath(); c.ellipse(0, 0, 70, 84, 0, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-40, 30); c.quadraticCurveTo(0, 10, 40, 30); c.quadraticCurveTo(0, 45, -40, 30); c.fillStyle = '#4a2a1a'; c.fill(); c.stroke();
    c.fillStyle = '#111'; c.beginPath(); c.arc(-25, -10, 8, 0, 7); c.arc(25, -10, 8, 0, 7); c.fill();
    c.beginPath(); c.moveTo(-40, -32); c.lineTo(-10, -22); c.moveTo(40, -32); c.lineTo(10, -22); c.stroke(); // angry brows
    c.strokeStyle = '#ffffff'; c.lineWidth = 6; for (const sx of [-30, 0, 30]) { c.beginPath(); c.moveTo(sx, -95); c.quadraticCurveTo(sx + 14, -115, sx, -135); c.stroke(); }
    c.restore();
    spray('DETENTION 4 LIFE', w * .2, h * .88, 46, '#7aff5a', .03);
    spray('C.R. + J.T.', w * .62, h * .86, 40, '#ffffff', -.08, '#c4161c');
    spray('GO FRYCOOKS', w * .88, h * .82, 42, '#f2b632', .05, '#7a1d2e');
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(21, 7), new THREE.MeshToonMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.position.set(96.06, 3.6, -21.5); m.rotation.y = Math.PI / 2; m.renderOrder = 1; g.add(m);
  // the evidence: spray cans in the gravel by the wall, and a milk crate to stand on
  const cols = ['#ff3a6e', '#ffd21a', '#3ad0ff', '#7aff5a'];
  for (let i = 0; i < 5; i++) { const can = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .2, 10), new THREE.MeshToonMaterial({ color: cols[i % 4] })); can.position.set(97 + Math.random() * 1.5, .04, -26 + Math.random() * 9); can.rotation.set(Math.PI / 2, 0, Math.random() * 6); can.castShadow = true; g.add(can); }
}
function paintCanvas(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(shrinkCanvas(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// ---------- Tall Tale Lodge (the summer camp) ----------
// Huckleberry bushes along the cabin paths, rain barrels at the cabin corners, a bear locker by each cabin row,
// swimsuits and towels drying on clotheslines between cabins, lantern posts down the main path from the dock,
// camp chairs round the council ring and coolers on the beach. All of it gives way to a truck.
function summerCamp(g) {
  const { CABINS, MESS, GOATS, COUNCIL, shoreZ } = CAMP_L;
  for (const [, x, z, yaw] of CABINS) {
    const s = Math.sin(yaw), c = Math.cos(yaw); // the cabin's front faces (s, c)
    D.woodBarrel(g, x + c * 5.4 - s * 2.6, z - s * 5.4 - c * 2.6, 'water');
    clumps(g, x - s * 5, z - c * 5, 1, 4, 3, 'green'); // out back, where nobody mows
  }
  D.bearBox(g, -62.4, -2.7, .3); D.bearBox(g, 60, -30.8, -.4); D.bearBox(g, -84, -40.6, 1.2);
  D.clothesline(g, -57.6, -30.8, -67.2, -38.2); D.clothesline(g, 64.8, -23.5, 76.8, -26); D.clothesline(g, GOATS.x - 9, GOATS.z + 2, GOATS.x - 9, GOATS.z - 7);
  for (const [x, z] of [[-4.2, 22], [4.2, 22], [-4.2, 10], [4.2, 10], [-16.8, 4], [16.8, 4]]) D.lanternPost(g, x, z);
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + .9; D.campChair(g, COUNCIL.x + Math.cos(a) * 6.6, COUNCIL.z + Math.sin(a) * 6.6, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI); }
  for (const x of [44, 52]) D.cooler(g, x, shoreZ(x) - 4.5, rnd(0, 3));
  // huckleberry bushes along the lanes and round the edges of camp
  hedge(g, -103.2, -65, -103.2, 0, 4, 'green', 1.1, [[-105.6, -18.6]], 5); hedge(g, 110.4, -62.6, 110.4, 4, 4, 'green', 1.1);
  clumps(g, MESS.x - 18, MESS.z - 12, 2, 6, 5, 'green'); clumps(g, MESS.x + 18, MESS.z - 12, 2, 6, 5, 'green');
  clumps(g, -12, -77.2, 3, 9, 6, 'autumn'); clumps(g, 60, -89.4, 3, 9, 6, 'green'); clumps(g, -79.2, 4, 2, 6, 4, 'green');
}

const DRESS = {
  camp: summerCamp,
  rally(g) {
    campground(g, CAMP.x, CAMP.z);
    // the farm: cider barrels by the barn door, a hedge along the lane, bushes round the picnic ground
    for (let i = 0; i < 5; i++) D.woodBarrel(g, 41.6 + i * .85, 27.8 + (i % 2) * .8, i < 3 ? 'cider' : 'plain');
    hedge(g, 4, 48, 36, 48, 2.6, 'green', 1);
    clumps(g, -58, 22, 21, 25, 14, 'green', 1.1);
  },
  drivein(g) {
    // the snack shack's vending corner: a snack machine next to the Fry-Cola, and a popcorn wagon out front
    P.vendingMachine(g, 11.6, -27.6, -Math.PI / 2, 'snack'); P.vendingMachine(g, -11.6, -24, Math.PI / 2, 'snack');
    D.popcornCart(g, -5, -16.5, .15);
    // hedges along the ticket booth and under the marquee; shrubs along the back fence where the trees start
    hedge(g, -10, 58, -3, 58, 1.8, 'boxwood', .9); hedge(g, 3, 58, 10, 58, 1.8, 'boxwood', .9);
    hedge(g, -86, -80, 86, -80, 9, 'green', 1.3, [[-40, -80], [40, -80]], 12);
    hedge(g, -90, -70, -90, 60, 11, 'green', 1.2); hedge(g, 90, -70, 90, 60, 11, 'green', 1.2);
  },
  railyard(g) {
    // freight waiting on the depot platform: barrels of nails and pickles next to the luggage carts
    for (const [x, z, k] of [[-22.5, -5, 'nails'], [-21.6, -5.5, 'nails'], [-22, -4.2, 'pickles'], [-57.5, -5.2, 'whiskey'], [-58.3, -4.6, 'plain']]) D.woodBarrel(g, x, z, k);
    // the junkyard's rain barrels
    for (const [x, z] of [[78, 30], [78.9, 30.4]]) D.woodBarrel(g, x, z, 'water');
    // a few tumbleweeds blowing through the yard on the evening wind
    tumbleweeds(g, 7, { x0: -88, x1: 88, z0: -60, z1: 68 }, { wind: [1, -.12] });
    // scrub where nobody drives: along the fence, between the sidings, by the buffer stops
    for (const [x, z] of [[-70, 68], [-44, 70], [-22, 67], [26, 68], [44, 70], [-94, -30], [-92, -60], [-66, -40], [-40, -66], [10, -68], [52, -66], [80, -64], [90, -28], [70, -12], [-2, -26], [-30, -38], [58, -38], [-94, 20], [14, 40], [-24, 60]]) D.bush(g, x + rnd(-2, 2), z + rnd(-1.5, 1.5), rnd(.7, 1), pick(['sage', 'autumn']));
  },
  school(g) {
    gymGraffiti(g);
    // trimmed hedges along the front of the school, with a gap for the doors
    hedge(g, 44, -66, 93, -66, 2, 'boxwood', 1, [[68.5, -66]], 5);
    clumps(g, 52, -34, 2, 6, 5, 'boxwood', .9);
  },
  pier(g) {
    seaside(g, { shore: 30, waterY: -1.6, perches: [[-8.9, 1.2, 36], [-8.9, 1.2, 47], [8.9, 1.2, 52], [8.9, 1.2, 63], [-15, 1.2, 83.9], [6, 1.2, 83.9], [19, 1.2, 70.1], [-40, 1.2, 29.6], [44, 1.2, 29.6], [70, 1.2, 29.6], [-23.9, 1.2, 76]] });
    // bait barrels by the bait shack on the pier head; pickle and cider barrels outside the boardwalk shops
    for (const [x, z, k] of [[-12.6, 76.4, 'fish'], [-12.2, 77.4, 'fish'], [-19.8, 75.8, 'water']]) D.woodBarrel(g, x, z, k);
    for (const [x, z, k] of [[-70, 18, 'pickles'], [-69.2, 18.5, 'pickles'], [56, 18, 'cider']]) D.woodBarrel(g, x, z, k);
  },
  mall(g) {
    // boxwood along the storefronts (gaps at the doors), and a pair in each lot island at the light poles
    hedge(g, -60, FRONT_MALL + 2.6, -13, FRONT_MALL + 2.6, 3.2, 'boxwood', .9);
    hedge(g, 13, FRONT_MALL + 2.6, 60, FRONT_MALL + 2.6, 3.2, 'boxwood', .9);
  },
  lake(g) {
    // the lodge: a firewood rack on the porch end, bait barrels; snowy shrubs along the shore road
    D.firewood(g, 55, -65, -Math.PI / 2); D.woodBarrel(g, 26, -64.5, 'fish'); D.woodBarrel(g, 26.8, -65.2, 'fish');
    for (let x = -96; x < 100; x += rnd(10, 16)) if (Math.abs(x - 40) > 16 && Math.abs(x + 30) > 13) D.bush(g, x, -50 + rnd(-1.5, 1.5), rnd(.9, 1.3), 'snowy');
  },
  desert(g) {
    // the trading post's porch: water and whiskey barrels; sagebrush out in the open desert
    for (const [x, z, k] of [[-37, -32.5, 'water'], [-36.2, -32, 'whiskey'], [-17, -32.6, 'plain']]) D.woodBarrel(g, x, z, k);
    for (let i = 0, n = 0; i < 200 && n < 30; i++) { const x = rnd(-104, 104), z = rnd(-84, 84); if (Math.abs(z - 4) < 9 || (z < -4 && z > -58 && x > -98 && x < 84) || Math.abs(z - 52) < 10) continue; D.bush(g, x, z, rnd(.6, 1.1), 'sage'); n++; }
  },
};
const FRONT_MALL = -60;

export function dressLevel(g) { DRESS[g.level.id]?.(g); }
