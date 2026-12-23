// CHEDDAR'S: a big white step van with one enormous wedge of cheddar painted across its back half, a name in cut-out
// letters that were clearly cut out by a class of eight-year-olds, and red gingham round the skirts. On the roof, a
// grilled cheese the size of a sofa has been pulled in half and the cheese has not let go yet: it stretches and sags
// all day long. The hood is a chrome toaster. The sign off the back says stay melty. It is not a suggestion.
import * as THREE from 'three';
import { Box, Cyl, Ball } from '../shape.js';
import { pantryMat, halfGeo, pullRope, sliceGeo, drip, slab, merge } from '../cheesekit.js';
import { V, vehicle, seeded, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const WHITE = '#f4f1e8', CHED = '#ffb52e', RIND = '#e8871a', RED = '#d2321e', GOLD = '#f7b52a', NAVY = '#2a3a63', GREEN = '#5d8f2c', INK = '#1d1714', TOAST = '#c9803a', WOOD = '#8a5a30';

// red and white picnic cloth
function gingham(g, x, y, w, h, s) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#fbf6ee'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(208,40,28,.55)';
  for (let i = 0; i * s < w; i += 2) g.fillRect(x + i * s, y, s, h);
  for (let j = 0; j * s < h; j += 2) g.fillRect(x, y + j * s, w, s);
  g.restore();
}
function paintJob(g, w, h, seed, skirt = .86) {
  livery(g, w, h, { base: WHITE, seed, grime: .6, art: (g, w, h) => { if (skirt < 1) { gingham(g, 0, h * skirt, w, h * (1 - skirt), h * .035); g.fillStyle = RED; g.fillRect(0, h * (skirt - .014), w, h * .014); } } });
}
// melted cheddar running down off the roofline, with a lit edge and a shadow under it
function melt(g, w, reach, step, seed) {
  const r = seeded(seed), pts = []; for (let x = -step; x < w + step; x += step * (.75 + r() * .5)) pts.push([x, reach * (.4 + .6 * r() ** 1.6), step * (.2 + r() * .12)]);
  const run = (dx, dy, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(-step * 2, -10); for (const [x, y, k] of pts) { g.lineTo(x - k * 1.9 + dx, reach * .17 + dy); g.quadraticCurveTo(x - k + dx, reach * .19 + dy, x - k + dx, reach * .32 + dy); g.lineTo(x - k + dx, y + dy); g.arc(x + dx, y + dy, k, Math.PI, 0, true); g.lineTo(x + k + dx, reach * .32 + dy); g.quadraticCurveTo(x + k + dx, reach * .19 + dy, x + k * 1.9 + dx, reach * .17 + dy); } g.lineTo(w + step * 2, -10); g.closePath(); g.fill(); };
  run(4, 7, 'rgba(70,35,10,.3)'); run(0, 0, '#e8901c'); run(-2, -4, CHED); g.lineCap = 'round'; g.strokeStyle = '#ffe9a6'; for (const [x, y, k] of pts) { g.lineWidth = k * .34; g.beginPath(); g.moveTo(x - k * .45, reach * .22); g.lineTo(x - k * .45, y - k * .2); g.stroke(); }
}
// the wedge: a lit face, a shaded face, a top, and a lot of holes. s = 1 leans its thin end toward the left
function wedge(g, x, y, w, h, s) {
  g.save(); g.translate(x + w / 2, y); g.scale(s, 1); g.translate(-w / 2, 0);
  const P = (c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i] * w, p[i + 1] * h); g.closePath(); g.fill(); };
  P('#ffd766', 0, .3, .42, 0, 1, .06, 1, .34, .3, .46); P('#f4a51e', 0, .3, .3, .46, .34, 1, .06, 1); P(CHED, .3, .46, 1, .34, 1, 1, .34, 1);
  const hole = (a, b, r, dark, lite, sq = .8) => { g.fillStyle = dark; g.beginPath(); g.ellipse(a * w, b * h, r * w, r * w * sq, -.12, 0, 7); g.fill(); g.fillStyle = lite; g.beginPath(); g.ellipse((a + r * .16) * w, b * h + r * w * .2, r * w * .74, r * w * .6 * sq, -.12, 0, 7); g.fill(); };
  for (const [a, b, r] of [[.5, .58, .075], [.76, .5, .05], [.9, .66, .07], [.62, .8, .055], [.82, .88, .085], [.45, .9, .045], [.7, .67, .03], [.94, .46, .025], [.55, .71, .022]]) hole(a, b, r, '#c9741080', '#e08c1c');
  for (const [a, b, r] of [[.17, .55, .035], [.24, .76, .045], [.12, .82, .03]]) hole(a, b, r, '#a85c0c80', '#cf7d14', 1.2);
  for (const [a, b, r] of [[.42, .16, .05], [.66, .14, .035], [.8, .24, .045], [.24, .3, .03]]) hole(a, b, r, '#d9942080', '#f0b438', .45);
  g.strokeStyle = '#fff2b8'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * .02, h * .31); g.lineTo(w * .3, h * .46); g.lineTo(w * .99, h * .34); g.stroke();
  g.restore();
}
// what you see through the serving window. lit = only the light in there, for the glow
const WIN = [.3, .15, .4, .4];
function kitchen(g, x, y, w, h, lit) {
  g.save(); if (!lit) { g.fillStyle = '#8f989f'; g.fillRect(x - 9, y - 9, w + 18, h + 18); g.fillStyle = '#d9dfe3'; g.fillRect(x - 9, y - 9, w + 18, 4); }
  g.beginPath(); g.rect(x, y, w, h); g.clip(); const c = g.createLinearGradient(0, y, 0, y + h); c.addColorStop(0, lit ? '#a06a26' : '#ffdf94'); c.addColorStop(.6, lit ? '#6e4212' : '#e9b05c'); c.addColorStop(1, lit ? '#3a1e06' : '#a8682c'); g.fillStyle = c; g.fillRect(x, y, w, h);
  g.strokeStyle = lit ? '#00000030' : '#a86c2c55'; g.lineWidth = 1.5; for (let i = 1; i < 14; i++) { g.beginPath(); g.moveTo(x + i * w / 14, y); g.lineTo(x + i * w / 14, y + h); g.stroke(); } for (let i = 1; i < 7; i++) { g.beginPath(); g.moveTo(x, y + i * h / 7); g.lineTo(x + w, y + i * h / 7); g.stroke(); } // tiles
  const k = lit ? .3 : 1, C = (r, gr, b) => `rgb(${r * k},${gr * k},${b * k})`, X = f => x + f * w, Y = f => y + f * h;
  g.fillStyle = C(110, 66, 32); g.fillRect(X(0), Y(.36), w * .62, h * .035); // the bread shelf
  for (let i = 0; i < 9; i++) { const bx = X(.02 + i * .066); g.fillStyle = C(150, 86, 36); g.beginPath(); g.roundRect(bx, Y(.17), w * .056, h * .19, [9, 9, 2, 2]); g.fill(); g.fillStyle = i % 3 ? C(226, 164, 88) : C(246, 206, 140); g.beginPath(); g.roundRect(bx + 3, Y(.2), w * .056 - 6, h * .16, [7, 7, 1, 1]); g.fill(); }
  g.strokeStyle = C(120, 124, 130); g.lineWidth = 3; g.beginPath(); g.moveTo(X(.66), Y(.12)); g.lineTo(X(.98), Y(.12)); g.stroke(); // ladles on a rail
  for (const f of [.7, .79, .88]) { g.strokeStyle = C(214, 220, 226); g.lineWidth = 3; g.beginPath(); g.moveTo(X(f), Y(.12)); g.lineTo(X(f), Y(.4)); g.stroke(); g.fillStyle = C(190, 197, 204); g.beginPath(); g.arc(X(f), Y(.42), w * .026, 0, Math.PI); g.fill(); }
  g.fillStyle = C(72, 74, 80); g.fillRect(X(0), Y(.72), w, h * .3); g.fillStyle = C(150, 156, 164); g.fillRect(X(0), Y(.7), w, h * .04); // the griddle, four on
  for (let i = 0; i < 4; i++) { const sx = X(.06 + i * .135); g.fillStyle = C(255, 190, 60); g.fillRect(sx - 2, Y(.655), w * .1 + 4, h * .035); g.fillStyle = C(214, 146, 66); g.fillRect(sx, Y(.61), w * .1, h * .05); g.fillStyle = C(96, 46, 16); for (let q = 0; q < 3; q++) g.fillRect(sx + w * (.012 + q * .03), Y(.61), 5, h * .05); g.fillStyle = C(214, 146, 66); g.fillRect(sx, Y(.685), w * .1, h * .02); }
  g.fillStyle = C(196, 203, 210); g.beginPath(); g.roundRect(X(.68), Y(.5), w * .24, h * .22, 5); g.fill(); g.fillStyle = C(226, 86, 32); g.beginPath(); g.ellipse(X(.8), Y(.5), w * .115, h * .035, 0, 0, 7); g.fill(); g.fillStyle = C(130, 136, 144); g.fillRect(X(.65), Y(.56), w * .03, h * .03); g.fillRect(X(.92), Y(.56), w * .03, h * .03); // the soup pot
  for (const [a, b] of [[.74, .42], [.82, .36], [.88, .44]]) { g.fillStyle = 'rgba(255,248,232,' + (lit ? .06 : .3) + ')'; g.beginPath(); g.ellipse(X(a), Y(b), w * .03, h * .08, .3, 0, 7); g.fill(); }
  for (const f of [.22, .5]) { const l = g.createRadialGradient(X(f), Y(0), 2, X(f), Y(.05), w * .2); l.addColorStop(0, lit ? '#ffd890' : '#fff6d8'); l.addColorStop(1, '#ffd89000'); g.fillStyle = l; g.fillRect(x, y, w, h * .6); }
  g.restore();
}
// the name, one cut-out letter at a time: none of them the same size, none of them straight
const CUTS = [['C', RED, -.08, 1.25], ['h', '#e2571c', .06, 1.05], ['e', '#f08a1c', -.1, .92], ['d', RED, .05, 1.12], ['d', GREEN, -.05, 1.02], ['a', '#e2571c', .1, .9], ['r', '#f08a1c', -.07, .96], ["'", RED, .1, 1], ['s', GREEN, .08, 1.05]];
function name(g, x, y, size, room = 1e9) { // room: the widest it may be, so it never runs round a corner of the truck
  g.save(); g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; const F = k => `800 ${size * k}px Rubik, Arial, sans-serif`;
  const wide = () => CUTS.reduce((W, [c, , , k]) => { g.font = F(k); return W + g.measureText(c).width + size * .05; }, size * .2);
  let W = wide(); if (W > room) { size *= room / W; W = wide(); } W -= size * .2;
  let cx = x - W / 2;
  CUTS.forEach(([c, col, rot, k], i) => {
    g.font = F(k); const cw = g.measureText(c).width + size * .05; g.save(); g.translate(cx + cw / 2, y + (i % 2 ? -1 : 1) * size * .035); g.rotate(rot);
    g.fillStyle = 'rgba(40,20,10,.28)'; g.fillText(c, size * .05, size * .06);
    g.lineWidth = size * .15; g.strokeStyle = INK; g.strokeText(c, 0, 0); g.lineWidth = size * .06; g.strokeStyle = '#fff4d8'; g.strokeText(c, 0, 0);
    g.fillStyle = col; g.fillText(c, 0, 0); g.save(); g.globalAlpha = .55; g.beginPath(); g.rect(-cw, -size * k * .28, cw * 2, size); g.clip(); g.fillStyle = GOLD; g.fillText(c, 0, 0); g.restore(); // dipped in cheese to the waist
    g.restore(); cx += cw;
  });
  g.restore();
}
const script = (g, t, x, y, s, col = NAVY, rot = 0) => letter(g, t, x, y, s, col, null, { font: '"Permanent Marker", cursive', weight: 400, rot });
// the fan vent on the street side, painted on like the real louvres
function louvre(g, x, y, w, h) { g.fillStyle = '#dcd8cc'; g.fillRect(x, y, w, h); g.strokeStyle = '#8a867c'; g.lineWidth = 4; g.strokeRect(x, y, w, h); g.fillStyle = '#9a968a'; for (let k = 0; k < 9; k++) g.fillRect(x + w * .14, y + h * (.12 + k * .088), w * .72, h * .035); }

export function buildCheddar({ spots = true } = {}) {
  const v = vehicle(), { part } = v;
  const WX = 1.03, WF = 1.82, WR = -1.75;
  // ---------- the box ----------
  const KW = 2.16, KH = 2.06, KL = 3.95, KC = V(0, .78, -.7);
  const side = s => paint(1024, 512, (g, w, h) => {
    paintJob(g, w, h, s > 0 ? 5 : 9);
    if (s > 0) { // street side: the name up front, the wedge taking up everything behind it
      wedge(g, w * .6, h * .12, w * .4, h * .88, 1); melt(g, w, h * .2, 52, 31);
      name(g, w * .335, h * .42, 122, w * .5); script(g, 'Gourmet Grilled Cheese', w * .32, h * .53, 38);
      script(g, 'cut on the diagonal. always.', w * .3, h * .61, 23, '#7a4a20');
      louvre(g, w * .4, h * .65, w * .14, h * .19);
    } else { // serving side: the window, the menu, a smaller wedge that got in the way
      wedge(g, 0, h * .3, w * .25, h * .7, -1); melt(g, w, h * .11, 46, 47); kitchen(g, w * WIN[0], h * WIN[1], w * WIN[2], h * WIN[3], false);
      menuBoard(g, w * .735, h * .09, w * .245, h * .62, { bg: '#2a2622', frame: WOOD, frameW: 12, title: 'MENU', titleSize: 32, titleColor: GOLD, titleStroke: null, ink: '#fff4dc', dots: '#8a7a60', itemSize: 17,
        items: [['The Classic', '$8'], ['Gold Rush', '$11'], ['Ham Melt', '$10'], ['Jalapeño Poppin\'', '$11'], ['Tomato Soup', '$4'], ['Crusts Off', 'NO']] });
      script(g, 'soup is for dunking', w * .49, h * .69, 26, RED, -.02); g.font = '700 15px Rubik, Arial'; g.fillStyle = NAVY; g.textAlign = 'center'; g.fillText('PLEASE FORM ONE (1) LINE. NO CUTTING.', w * .49, h * .755);
      name(g, w * .145, h * .25, 40, w * .165);
    }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 122, RED);
  });
  const glowT = paint(512, 256, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); kitchen(g, w * WIN[0], h * WIN[1], w * WIN[2], h * WIN[3], true); }); // only the window is lit
  const back = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 12); melt(g, w, h * .12, 40, 77); wedge(g, w * .02, h * .4, w * .6, h * .6, -1);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(w / 2 - 2, h * .05, 4, h * .8);
    /* the shop sign hangs in front of the top half and carries the name */
    g.fillStyle = GOLD; g.save(); g.translate(w * .7, h * .68); g.rotate(.06); g.beginPath(); g.roundRect(-96, -52, 192, 104, 14); g.fill(); g.strokeStyle = NAVY; g.lineWidth = 5; g.stroke();
    g.fillStyle = NAVY; g.font = '800 22px Rubik, Arial'; g.textAlign = 'center'; g.fillText('CAUTION', 0, -20); g.font = '700 15px Rubik, Arial'; g.fillText('FILLING IS HOT.', 0, 4); g.fillText('SO IS THE DRIVER\'S', 0, 23); g.fillText('TEMPER.', 0, 41); g.restore();
  });
  const front = paint(256, 256, (g, w, h) => { paintJob(g, w, h, 15, 1); melt(g, w, h * .14, 26, 13); });
  const roofT = paint(256, 512, (g, w, h) => { g.fillStyle = '#e6e2d8'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 46) g.fillRect(0, y, w, 3); });
  const box = panelBox(KW, KH, KL, [12, 12, 18], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), emissiveMap: glowT, emissive: '#ffffff', vc: true }), toon('#fff', { map: roofT, vc: true }),
    toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // ---------- the cab: as tall as the kitchen, its whole face leaning back ----------
  const CC = V(0, .66, 1.75), CL = 1.1, CH = 1.82, RAKE = .3, SILL = .4; // above the sill the front falls back .3 m per metre
  const lean = y => Math.max(0, y - SILL) * RAKE;
  const cabSide = s => paint(384, 512, (g, w, h) => { paintJob(g, w, h, 18 + s); g.fillStyle = CHED; g.fillRect(0, h * .62, w, h * .05); g.fillStyle = RED; g.fillRect(0, h * .672, w, h * .014); melt(g, w, h * .1, 34, 60 + s); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 134, RED);
    // the little quarter window ahead of the door
    const X = z => ux(z, CC.z, CL / 2, s) * w; g.fillStyle = '#14222c'; g.beginPath(); g.moveTo(X(2.21), h * .55); g.lineTo(X(2.19), h * .36); g.lineTo(X(2.08), h * .2); g.lineTo(X(2.06), h * .55); g.closePath(); g.fill(); });
  const cabFront = paint(512, 448, (g, w, h) => { paintJob(g, w, h, 25, 1); melt(g, w, h * .1, 38, 91); });
  const cab = panelBox(2.1, CH, CL, [10, 10, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(WHITE, { vc: true }), toon('#1a1a1a', { vc: true }), toon('#fff', { map: cabFront, vc: true }), toon(WHITE, { vc: true })]);
  { const g = cab.geometry, p = g.attributes.position; // lean it (the front half of the box takes the rake, the back stays plumb against the kitchen)
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - lean(p.getY(i) + CC.y) * Math.max(0, (p.getZ(i) + CL / 2) / CL));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.orig = p.array.slice(); }
  cab.position.copy(CC); v.panel(cab);
  // ---------- the hood is a toaster: chrome, two slots, two slices up ----------
  const steel = new THREE.MeshStandardMaterial({ color: '#d3dae0', metalness: 1, roughness: .27, vertexColors: true }), hood = panelBox(1.94, .82, .82, [12, 6, 6], steel, .2, { slope: .1 });
  hood.position.set(0, -.04, 2.66); v.panel(hood);
  const hot = new THREE.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff4a10', emissiveIntensity: 1.8 }); hot.userData.noBake = true;
  const slots = new THREE.Group(); slots.position.set(0, .36, 2.64); // two slots with a pressed rim, the elements lit down inside; a cheddar mascot on the nose
  for (const s of [1, -1]) slots.add(om(new Box(.78, .05, .27), chrome(), s * .45, 0, 0, .01), om(new Box(.68, .03, .17), toon('#120c0a'), s * .45, .018, 0, 0), om(new Box(.62, .012, .025), hot, s * .45, .034, .062, 0), om(new Box(.62, .012, .025), hot, s * .45, .034, -.062, 0));
  part('slots', 'Toaster slots', slots, { hp: 14, mass: 4 });
  const trim = new THREE.Group(); trim.position.set(0, .12, 2.68); for (const s of [1, -1]) for (const y of [0, -.1]) trim.add(om(new Box(.03, .035, .62), toon(RED), s * .985, y, 0, 0)); // red speed lines down the flanks, a browning dial on the left
  { const d = om(new Cyl(.09, .09, .04, 20).rotateZ(Math.PI / 2), toon('#1c1a1a'), 1.0, -.2, -.12, .008), k = om(new Box(.03, .13, .03), toon(GOLD), .03, 0, 0, 0); k.rotation.x = .6; d.add(k); trim.add(d); } part('trim', 'Toaster trim', trim, { hp: 8, mass: 2 });
  // bread: the slices in the toaster and the sandwich on the roof wear the same toasted face
  const food = pantryMat(), sg = sliceGeo(.6, .42, .075);
  for (const s of [1, -1]) part(s > 0 ? 'toastL' : 'toastR', s > 0 ? 'Left toast' : 'Right toast', om(sg, food, s * .45, .24, 2.64, .012), { hp: 6, mass: 2 });
  const lever = new THREE.Group(); lever.position.set(1.0, .1, 2.72); lever.add(om(new Box(.05, .3, .05), toon('#2a2a2a'), 0, 0, 0, 0), om(new Box(.1, .07, .16), toon('#151515'), .04, .08, 0, .01)); part('lever', 'Toaster lever', lever, { hp: 6, mass: 2 });
  // the grille: a griddle grate with the burners on behind it
  const grille = new THREE.Group(); grille.position.set(0, -.1, 3.08);
  grille.add(om(new Box(1.16, .4, .05), toon('#201a18'), 0, 0, 0, .012), om(new Box(1.04, .05, .03), hot, 0, .07, .03, 0), om(new Box(1.04, .05, .03), hot, 0, -.08, .03, 0));
  for (let i = 0; i < 9; i++) grille.add(om(new Box(.045, .4, .06), toon('#3a3634'), -.52 + i * .13, 0, .06, 0));
  grille.add(om(new Box(1.26, .05, .08), chrome(), 0, .22, 0, 0), om(new Box(1.26, .05, .08), chrome(), 0, -.22, 0, 0)); for (const s of [1, -1]) grille.add(om(new Box(.05, .48, .08), chrome(), s * .61, 0, 0, 0));
  part('grille', 'Griddle grille', grille, { hp: 30, mass: 8 });

  // ---------- the hat: a grilled cheese pulled in half, still attached ----------
  const sw = new THREE.Group(); sw.position.set(0, 1.91, -.55); sw.scale.setScalar(.9);
  sw.add(om(merge([slab(new Box(1.5, .1, 2.35), 'wood'), ...[-.95, .95].map(z => slab(new Box(1.56, .12, .11), 'crust').translate(0, 0, z)), slab(new Box(.34, .08, .5), 'wood').translate(0, 0, 1.38)]), food, 0, 0, 0, .015)); // the cutting board it lives on, handle and all
  const H = 1.48, show = new THREE.Group(); show.rotation.y = .72; show.position.y = .1; sw.add(show); // turned a little, so the pull shows from the front corner, the side and the chase camera
  const stood = halfGeo('-x').rotateZ(Math.PI / 2).scale(H, H, H).translate(0, H / 2, 0); // cut edges up, corners out
  const halves = [1, -1].map(s => { const h = new THREE.Group(); h.rotation.y = s > 0 ? 0 : Math.PI; h.add(om(stood, food, 0, 0, 0, .015)); show.add(h); return h; });
  const ropeG = pullRope().rotateY(Math.PI / 2); // one metre along z, scaled to the gap
  const ropes = [[.3, .2, .03], [.82, .3, 0], [1.2, .15, -.04]].map(([y, r, x]) => { const m = om(ropeG, food, x, y, 0, 0); m.userData.r = r; show.add(m); return m; });
  const signs = []; // things that sway along
  const stretch = () => { const t = performance.now() * .001, gap = .66 + .2 * Math.sin(t * 1.5) + .06 * Math.sin(t * 4.1);
    halves[0].position.z = gap / 2; halves[1].position.z = -gap / 2; halves[0].rotation.x = gap * .1; halves[1].rotation.x = gap * .1;
    ropes.forEach((r, i) => { const thin = 1.3 - gap * .6, R = r.userData.r * thin; r.scale.set(R, R * (1 + .25 * Math.sin(t * 2 + i)), gap + .06); });
    for (const s of signs) s.rotation.x = Math.sin(t * 2.1) * .07; };
  stretch(); halves[0].children[0].onBeforeRender = stretch; // the bread draws itself (its picture is its own), so this runs every frame it's in view
  posts(sw, [[-.6, -.95], [.6, -.95], [-.6, .95], [.6, .95]], .14);
  part('sandwich', 'Giant grilled cheese', sw, { hp: 50, mass: 40, pivot: V(0, 1.84, -.55), swing: { axis: 'z', angle: .4 } });
  // the galvanised fan drum off the real thing, back corner of the roof
  const fan = new THREE.Group(); fan.position.set(.62, 2.02, -2.15); const galv = new THREE.MeshStandardMaterial({ color: '#c4cad0', metalness: .75, roughness: .38 });
  fan.add(om(new Cyl(.3, .3, .4, 24), galv, 0, 0, 0, .012), om(new Cyl(.35, .35, .05, 24), galv, 0, .19, 0, 0), om(new Cyl(.35, .37, .05, 24), galv, 0, -.17, 0, 0), om(new Cyl(.25, .25, .02, 20), toon('#23262a'), 0, .215, 0, 0));
  part('fan', 'Roof fan', fan, { hp: 20, mass: 12 });
  // ---------- the shop sign: a yellow board on two chains under a wooden bracket, centred on the back: it's the name you read when you drive behind her ----------
  const hang = new THREE.Group(); hang.position.set(0, 1.9, -2.6); const wood = toon('#b8763a');
  for (const s of [-1, 1]) { hang.add(om(new Box(.08, .08, .82), wood, s * .45, 0, -.33, .01), om(new Box(.08, .42, .08), wood, s * .45, -.2, .02, .01)); // two brackets with bent braces, a rail between their ends
    const c = new THREE.CatmullRomCurve3([V(0, -.36, 0), V(0, -.22, -.1), V(0, -.09, -.26), V(0, -.04, -.46)]); hang.add(om(new THREE.TubeGeometry(c, 8, .033, 6), wood, s * .45, 0, 0, .008)); }
  hang.add(om(new Box(.98, .08, .08), wood, 0, 0, -.76, .01));
  const board = new THREE.Group(); board.position.set(0, -.04, -.76); signs.push(board); hang.add(board);
  const boardT = paint(384, 224, (g, w, h) => { g.fillStyle = GOLD; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6de'; g.beginPath(); g.ellipse(w / 2, h * .44, w * .4, h * .36, 0, 0, 7); g.fill(); g.strokeStyle = NAVY; g.lineWidth = 6; g.stroke();
    name(g, w / 2, h * .55, 80, w * .76); script(g, 'stay melty', w / 2, h * .89, 32); g.lineWidth = 7; g.strokeRect(4, 4, w - 8, h - 8); });
  for (const x of [-.36, .36]) board.add(om(new Cyl(.012, .012, .2, 6), chrome(), x, -.1, 0, 0));
  { const y = toon(GOLD), f = toon('#fff', { map: boardT }); board.add(om(new Box(.96, .56, .05), [y, y, y, y, f, f], 0, -.47, 0, .012)); }
  part('shopSign', 'Hanging sign', hang, { hp: 14, mass: 8, pivot: V(0, 1.9, -2.6), swing: { axis: 'x', angle: .8 } });
  // ---------- the soup: a can as big as a keg, kept at a rolling boil. Do not shoot the soup ----------
  const can = new THREE.Group(); can.position.set(1.3, .2, -.84);
  const canT = paint(512, 256, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6e4'; g.fillRect(0, h * .5, w, h * .5); g.fillStyle = GOLD; g.fillRect(0, h * .47, w, h * .05);
    for (const x of [.25, .75]) { letter(g, 'TOMATO', w * x, h * .26, 40, '#fff6e4', null); letter(g, 'SOUP', w * x, h * .7, 50, RED, null); g.font = '700 14px Rubik, Arial'; g.fillStyle = NAVY; g.textAlign = 'center'; g.fillText('FOR DUNKING ONLY', w * x, h * .9); } });
  can.add(om(new Cyl(.2, .2, .56, 20, 1, true), toon('#fff', { map: canT })), om(new Cyl(.215, .215, .04, 20), chrome(), 0, .28, 0, 0), om(new Cyl(.215, .215, .04, 20), chrome(), 0, -.28, 0, 0), om(new Cyl(.18, .18, .02, 18), toon('#e0521c'), 0, .3, 0, 0));
  { const l = om(new Cyl(.018, .018, .3, 6), chrome(), .04, .4, .04, 0); l.rotation.set(.35, 0, -.25); can.add(l); }
  can.add(om(new Box(.1, .05, .34), toon('#4a4a4e'), -.14, -.32, 0, 0));
  part('propaneL', 'Soup can', can, { hp: 25, mass: 20, explosive: true });
  // ---------- the counter: a steel shelf with an order up, soup for dunking, sauces, a bell and a tip jar ----------
  const counter = new THREE.Group(); counter.position.set(-1.27, .69, -.7); counter.add(om(new Box(.4, .05, 1.75), chrome(), 0, 0, 0, .01)); for (const z of [-.72, .72]) { const b = om(new Box(.3, .03, .03), chrome(), .03, -.12, z, 0); b.rotation.z = -.6; counter.add(b); }
  { const S = .3, plate = new THREE.CylinderGeometry(.19, .13, .025, 22), L = [slab(plate, 'steel').translate(-.02, .04, -.02), halfGeo('-y', false).scale(S, S, S).rotateY(1.2).translate(.02, .1, .0), halfGeo('-y', false).scale(S, S, S).rotateY(-1.7).translate(-.06, .14, -.05)];
    for (const z of [.3, .46]) L.push(slab(new THREE.CylinderGeometry(.07, .05, .1, 16), z > .4 ? 'label' : 'steel').translate(-.04, .075, z), slab(new THREE.CylinderGeometry(.06, .06, .01, 16), 'soup').translate(-.04, .127, z)); counter.add(om(merge(L), food, 0, 0, 0, .006)); }
  for (const [c, z] of [[RED, -.62], [GOLD, -.52], [GREEN, -.42]]) counter.add(om(new Cyl(.035, .042, .17, 12), toon(c), .04, .11, z, .006), om(new Cyl(.006, .022, .07, 8), toon(c), .04, .23, z, 0));
  counter.add(om(new Box(.14, .15, .1), chrome(), .04, .1, -.27, .006), om(new Box(.1, .05, .06), toon('#fffaf0'), .04, .18, -.27, 0)); // napkins
  { const bell = om(new THREE.SphereGeometry(.055, 16, 8, 0, 7, 0, Math.PI / 2), chrome(), -.1, .04, .62, .005); bell.add(om(new Cyl(.01, .01, .03, 6), toon('#222'), 0, .065, 0, 0)); counter.add(bell, om(new Cyl(.05, .05, .13, 14), new THREE.MeshStandardMaterial({ color: '#a8d0c8', roughness: .1, metalness: .3 }), .06, .09, .72, 0), om(new Cyl(.045, .045, .06, 10), toon('#7a9a4a'), .06, .13, .72, 0)); }
  part('counter', 'Counter', counter, { hp: 30, mass: 10, pivot: V(-1.09, .69, -.7), swing: { axis: 'z', angle: .5 } });
  // ---------- the awning over the window, in the same picnic cloth ----------
  const awn = new THREE.Group(); awn.position.set(-1.09, 1.52, -.7);
  const awT = paint(256, 128, (g, w, h) => { gingham(g, 0, 0, w, h, 16); g.fillStyle = RED; for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, h - 12, 16, 0, Math.PI); g.fill(); } });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.75, .7), toon('#fff', { map: awT, side: THREE.DoubleSide })); cloth.rotation.set(-Math.PI / 2, 0, Math.PI / 2); cloth.rotateX(-.45); cloth.position.set(-.33, -.15, 0); cloth.castShadow = true; awn.add(cloth);
  for (const z of [-.82, .82]) awn.add(om(new Cyl(.02, .02, .75).rotateZ(Math.PI / 2 - .45), chrome(), -.33, -.16, z, 0));
  part('awning', 'Gingham awning', awn, { hp: 14, mass: 6, swing: { axis: 'z', angle: -.9 } });
  // five amber clearance lamps along the brow, and the wipers
  const brow = new THREE.Group(); brow.position.set(0, 1.62, 1.86); const amber = new THREE.MeshStandardMaterial({ color: '#ff9a2a', emissive: '#ff7a10', emissiveIntensity: 1.4 }); amber.userData.noBake = true;
  for (const x of [-.8, -.22, 0, .22, .8]) brow.add(om(new Ball(.055, 10, 8), amber, x, 0, 0, 0)); part('lamps', 'Clearance lamps', brow, { hp: 6, mass: 1 });

  { const r = seeded(83), L = []; for (let z = -2.5; z < 1.1; z += .24 + r() * .2) L.push(drip(.1 + r() * .2, .035 + r() * .02).translate(KW / 2 - .015, KC.y + KH / 2 - .09 - r() * .04, z)); // some of it is thick enough to stand proud
    part('drips', 'Cheese drips', om(merge(L), food, 0, 0, 0, .008), { hp: 24, mass: 3, pivot: V(0, 1.75, -.7) }); }
  const wsY = .92, wsZ = CC.z + CL / 2 - lean(wsY) + .015, tilt = -Math.atan(RAKE);
  windshield(v, .9, .82, V(.47, wsY, wsZ), tilt, 'windshieldL', 'Left windshield'); windshield(v, .9, .82, V(-.47, wsY, wsZ), tilt, 'windshieldR', 'Right windshield');
  const wip = new THREE.Group(); wip.position.set(0, wsY, wsZ + .035); wip.rotation.x = tilt;
  for (const x of [.3, -.62]) { const w = om(new Box(.025, .6, .02), toon('#151515'), x, .02, 0, 0); w.rotation.z = -.45; wip.add(w); } part('wipers', 'Wipers', wip, { hp: 5, mass: 1 });
  doors(v, { x: 1.075, y: .5, z: 1.64, len: .8, h: 1.3, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s)) });
  bumpers(v, 3.16, -2.74, -.4, 2.16);
  headlights(v, .79, .08, 3.07, { spots, r: .15 });
  taillights(v, .96, .5, -2.68, .16, .32);
  mirrors(v, 1.1, .9, 2.02);
  plate(v, 'MELTED', -2.69, -.12, { ink: RED, state: 'TREASURE STATE' });
  flaps(v, 1.0, -.68, -2.3, (g, w, h) => wedge(g, w * .1, h * .3, w * .8, h * .4, 1));
  exhaust(v, -1.12, .3, -2.4, 1.0, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .46, .36, { style: 'white', rim: '#f0a42a' });
  const mounts = { roofA: { pos: V(.6, 1.8, 1.0) }, roofB: { pos: V(-.6, 1.8, 1.0) }, front: { pos: V(0, -.1, 3.28) }, rear: { pos: V(.35, 1.86, -2.4), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.82, -.7), fireAt: V(0, .25, 2.66),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.05, .8, .5, V(0, .56, 1.7)], [.97, .41, .41, V(0, -.04, 2.66)]], mass: 960, wheelRadius: .46 } };
}
