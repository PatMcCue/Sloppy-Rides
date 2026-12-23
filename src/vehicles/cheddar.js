// CHEDDAR'S: a big white step van with one enormous wedge of cheddar painted across its back half, a name in cut-out
// letters that were clearly cut out by a class of eight-year-olds, and red gingham round the skirts. On the roof, a
// grilled cheese the size of a sofa has been pulled in half and the cheese has not let go yet: it stretches and sags
// all day long. The hood is a chrome toaster. The sign off the back says stay melty. It is not a suggestion.
import * as THREE from 'three';
import { Box, Cyl, Ball } from '../shape.js';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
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
// the name, one cut-out letter at a time: none of them the same size, none of them straight
const CUTS = [['C', RED, -.08, 1.25], ['h', '#e2571c', .06, 1.05], ['e', '#f08a1c', -.1, .92], ['d', RED, .05, 1.12], ['d', GREEN, -.05, 1.02], ['a', '#e2571c', .1, .9], ['r', '#f08a1c', -.07, .96], ["'", RED, .1, 1], ['s', GREEN, .08, 1.05]];
function name(g, x, y, size) {
  g.save(); g.lineJoin = 'round'; g.textBaseline = 'alphabetic'; g.textAlign = 'center'; const F = k => `800 ${size * k}px Rubik, Arial, sans-serif`;
  let W = 0; for (const [c, , , k] of CUTS) { g.font = F(k); W += g.measureText(c).width + size * .05; }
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
      wedge(g, w * .6, h * .1, w * .4, h * .9, 1);
      name(g, w * .33, h * .37, 122); script(g, 'Gourmet Grilled Cheese', w * .32, h * .5, 38);
      script(g, 'cut on the diagonal. always.', w * .3, h * .59, 23, '#7a4a20');
      louvre(g, w * .4, h * .65, w * .14, h * .19);
    } else { // serving side: the window, the menu, a smaller wedge that got in the way
      wedge(g, 0, h * .3, w * .25, h * .7, -1);
      g.fillStyle = '#2b1d14'; g.fillRect(w * .3, h * .13, w * .4, h * .41); g.fillStyle = '#ffe2a0'; g.fillRect(w * .315, h * .15, w * .37, h * .035); // lit from inside
      g.fillStyle = '#54402c'; for (let k = 0; k < 4; k++) g.fillRect(w * (.33 + k * .09), h * .24, w * .07, h * .02); // shelves of bread
      for (let k = 0; k < 11; k++) { g.fillStyle = k % 3 ? TOAST : '#dba05a'; g.beginPath(); g.roundRect(w * (.33 + k * .032), h * .185, w * .024, h * .055, 5); g.fill(); }
      g.fillStyle = '#c8ccd2'; g.fillRect(w * .28, h * .54, w * .44, h * .04);
      menuBoard(g, w * .735, h * .09, w * .245, h * .62, { bg: '#2a2622', frame: WOOD, frameW: 12, title: 'MENU', titleSize: 32, titleColor: GOLD, titleStroke: null, ink: '#fff4dc', dots: '#8a7a60', itemSize: 17,
        items: [['The Classic', '$8'], ['Gold Rush', '$11'], ['Ham Melt', '$10'], ['Jalapeño Poppin\'', '$11'], ['Tomato Soup', '$4'], ['Crusts Off', 'NO']] });
      script(g, 'soup is for dunking', w * .5, h * .63, 26, RED, -.02); g.font = '700 15px Rubik, Arial'; g.fillStyle = NAVY; g.textAlign = 'center'; g.fillText('PLEASE FORM ONE (1) LINE. NO CUTTING.', w * .5, h * .71);
      name(g, w * .13, h * .2, 44);
    }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 122, RED);
  });
  const back = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 12); wedge(g, w * .02, h * .36, w * .6, h * .64, -1);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(w / 2 - 2, h * .05, 4, h * .8);
    name(g, w * .3, h * .2, 58); script(g, 'grilled cheese,', w * .27, h * .275, 25); script(g, 'gourmet about it', w * .29, h * .325, 25);
    g.fillStyle = GOLD; g.save(); g.translate(w * .77, h * .66); g.rotate(.06); g.beginPath(); g.roundRect(-96, -52, 192, 104, 14); g.fill(); g.strokeStyle = NAVY; g.lineWidth = 5; g.stroke();
    g.fillStyle = NAVY; g.font = '800 22px Rubik, Arial'; g.textAlign = 'center'; g.fillText('CAUTION', 0, -20); g.font = '700 15px Rubik, Arial'; g.fillText('FILLING IS HOT.', 0, 4); g.fillText('SO IS THE DRIVER\'S', 0, 23); g.fillText('TEMPER.', 0, 41); g.restore();
  });
  const front = paint(256, 256, (g, w, h) => paintJob(g, w, h, 15, 1));
  const roofT = paint(256, 512, (g, w, h) => { g.fillStyle = '#e6e2d8'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 46) g.fillRect(0, y, w, 3); });
  const box = panelBox(KW, KH, KL, [12, 12, 18], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#fff', { map: roofT, vc: true }),
    toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // ---------- the cab: as tall as the kitchen, its whole face leaning back ----------
  const CC = V(0, .66, 1.75), CL = 1.1, CH = 1.82, RAKE = .3, SILL = .4; // above the sill the front falls back .3 m per metre
  const lean = y => Math.max(0, y - SILL) * RAKE;
  const cabSide = s => paint(384, 512, (g, w, h) => { paintJob(g, w, h, 18 + s); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 134, RED);
    // the little quarter window ahead of the door
    const X = z => ux(z, CC.z, CL / 2, s) * w; g.fillStyle = '#14222c'; g.beginPath(); g.moveTo(X(2.21), h * .55); g.lineTo(X(2.19), h * .36); g.lineTo(X(2.08), h * .2); g.lineTo(X(2.06), h * .55); g.closePath(); g.fill(); });
  const cab = panelBox(2.1, CH, CL, [10, 10, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(WHITE, { vc: true }), toon('#1a1a1a', { vc: true }), toon(WHITE, { vc: true }), toon(WHITE, { vc: true })]);
  { const g = cab.geometry, p = g.attributes.position; // lean it (the front half of the box takes the rake, the back stays plumb against the kitchen)
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - lean(p.getY(i) + CC.y) * Math.max(0, (p.getZ(i) + CL / 2) / CL));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.userData.orig = p.array.slice(); }
  cab.position.copy(CC); v.panel(cab);
  // ---------- the hood is a toaster: chrome, two slots, two slices up ----------
  const hoodT = paint(256, 160, (g, w, h) => { const c = g.createLinearGradient(0, 0, 0, h); c.addColorStop(0, '#dfe5ea'); c.addColorStop(.3, '#8d98a3'); c.addColorStop(.5, '#59636e'); c.addColorStop(.56, '#cfd7de'); c.addColorStop(.8, '#8a95a0'); c.addColorStop(1, '#4e5761'); g.fillStyle = c; g.fillRect(0, 0, w, h); });
  const hoodTop = paint(256, 128, (g, w, h) => { g.fillStyle = '#a4aeb8'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9d2da'; g.fillRect(0, h * .72, w, h * .08); for (const x of [.27, .73]) { g.fillStyle = '#1a1210'; g.beginPath(); g.roundRect(w * (x - .19), h * .4, w * .38, h * .26, 8); g.fill(); g.fillStyle = '#ff6a20'; g.fillRect(w * (x - .16), h * .5, w * .32, 5); } });
  const hm = toon('#fff', { map: hoodT, vc: true }), hood = panelBox(1.94, .82, .82, [10, 5, 5], [hm, hm, toon('#fff', { map: hoodTop, vc: true }), toon('#1a1a1a', { vc: true }), hm, hm], .16, { slope: .1 });
  hood.position.set(0, -.04, 2.66); v.panel(hood);
  // bread: the slices in the toaster and the sandwich on the roof wear the same toasted face
  const toastT = paint(256, 256, (g, w, h) => {
    const c = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 170); c.addColorStop(0, '#e8b060'); c.addColorStop(.6, '#d08c3e'); c.addColorStop(1, '#8a4a1c'); g.fillStyle = c; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { g.fillStyle = ['#7a401860', '#f4cc8870', '#a4622c60'][i % 3]; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, 7); g.fill(); }
    g.strokeStyle = '#4a240ccc'; g.lineWidth = 13; g.lineCap = 'round'; for (let k = -3; k < 8; k++) { g.beginPath(); g.moveTo(k * 46 - 40, -10); g.lineTo(k * 46 + 90, h + 10); g.stroke(); } // grill marks
  });
  const crust = toon('#9a5a26'), face = toon('#fff', { map: toastT });
  const slice = (w, h, d) => { // a slice of bread standing up: square shoulders, a muffin top
    const s = new THREE.Shape(); s.moveTo(-w * .44, 0); s.lineTo(w * .44, 0); s.lineTo(w * .44, h * .55); s.bezierCurveTo(w * .62, h * .6, w * .58, h, w * .3, h); s.lineTo(-w * .3, h); s.bezierCurveTo(-w * .58, h, -w * .62, h * .6, -w * .44, h * .55); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 1, curveSegments: 6 }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h); g.translate(0, 0, -d / 2); return g; };
  const sg = slice(.62, .34, .07);
  for (const s of [1, -1]) part(s > 0 ? 'toastL' : 'toastR', s > 0 ? 'Left toast' : 'Right toast', om(sg, [face, crust], s * .45, .24, 2.64, .012), { hp: 6, mass: 2 });
  const lever = new THREE.Group(); lever.position.set(1.0, .1, 2.72); lever.add(om(new Box(.05, .3, .05), toon('#2a2a2a'), 0, 0, 0, 0), om(new Box(.1, .07, .16), toon('#151515'), .04, .08, 0, .01)); part('lever', 'Toaster lever', lever, { hp: 6, mass: 2 });
  // the grille: a griddle grate with the burners on behind it
  const grille = new THREE.Group(); grille.position.set(0, -.1, 3.08);
  const hot = new THREE.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff4a10', emissiveIntensity: 1.8 }); hot.userData.noBake = true;
  grille.add(om(new Box(1.16, .4, .05), toon('#201a18'), 0, 0, 0, .012), om(new Box(1.04, .05, .03), hot, 0, .07, .03, 0), om(new Box(1.04, .05, .03), hot, 0, -.08, .03, 0));
  for (let i = 0; i < 9; i++) grille.add(om(new Box(.045, .4, .06), toon('#3a3634'), -.52 + i * .13, 0, .06, 0));
  part('grille', 'Griddle grille', grille, { hp: 30, mass: 8 });

  // ---------- the hat: a grilled cheese pulled in half, still attached ----------
  const sw = new THREE.Group(); sw.position.set(0, 1.91, -.55); sw.scale.setScalar(.9);
  sw.add(om(new Box(.95, .1, 2.6), toon(WOOD), 0, 0, 0, .015)); // the cutting board it lives on
  for (const z of [-1.1, 1.1]) sw.add(om(new Box(.99, .11, .1), toon('#5e3a1c'), 0, 0, z, 0));
  const H = 1.42, D = .82; // the cut edge's height, and how deep the corner behind it is
  const half = (grow, thick, bevel) => { // half a sandwich seen from the side: the cut edge upright at z = 0, the corner pointing along +z
    const e = grow, s = new THREE.Shape(); s.moveTo(-e * .4, -e); s.lineTo(D * .5, H * .3 - e * 1.4); s.quadraticCurveTo(D + e * 1.6, H * .5, D * .5, H * .7 + e * 1.4); s.lineTo(-e * .4, H + e); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 }), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / H + .1, p.getY(i) / H);
    return g.translate(0, 0, -thick / 2).rotateY(-Math.PI / 2); }; // extruded along x, corner toward +z
  const breadG = half(0, .13, .045), cheeseG = half(.045, .1, .03), melt = toon(CHED), meltD = toon(RIND);
  const halves = [1, -1].map(s => { const h = new THREE.Group(); h.rotation.y = s > 0 ? 0 : Math.PI; h.position.y = .1;
    for (const x of [-.18, .18]) h.add(om(breadG, [face, crust], x, 0, 0, .015)); h.add(om(cheeseG, melt, 0, 0, 0, .01));
    for (const [y, z, l] of [[.18, .3, .2], [.34, .62, .3], [.12, .12, .14], [.5, .8, .16]]) h.add(om(new THREE.CapsuleGeometry(.05, l, 4, 8), y > .3 ? melt : meltD, 0, y - l * .3, z, .008)); // it has started to run
    sw.add(h); return h; });
  // the pull: ropes of cheese thin in the middle, one metre long and scaled to the gap
  const ropeG = new THREE.CylinderGeometry(1, 1, 1, 8, 12, true); { const p = ropeG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = .28 + .72 * (Math.abs(y) * 2) ** 2.2; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k + (y * y - .25) * 5); } ropeG.rotateX(Math.PI / 2); ropeG.computeVertexNormals(); } // and they sag
  const ropes = [[.2, .13, .07], [.34, .06, -.1], [.62, .16, 0], [.7, .05, .12], [1.0, .1, -.06], [1.28, .14, .03]].map(([y, r, x]) => { const m = om(ropeG, y % .4 > .2 ? melt : meltD, x, y + .1, 0, 0); m.userData.r = r; sw.add(m); return m; });
  const signs = []; // things that sway along
  const stretch = () => { const t = performance.now() * .001, gap = .52 + .2 * Math.sin(t * 1.5) + .06 * Math.sin(t * 4.1);
    halves[0].position.z = gap / 2; halves[1].position.z = -gap / 2; halves[0].rotation.x = gap * .12; halves[1].rotation.x = gap * .12;
    ropes.forEach((r, i) => { const thin = 1.25 - gap * .7, R = r.userData.r * thin; r.scale.set(R, R * (1 + .25 * Math.sin(t * 2 + i)), gap + .06); });
    for (const s of signs) s.rotation.x = Math.sin(t * 2.1) * .07; };
  stretch(); halves[0].children[0].onBeforeRender = stretch; // the bread draws itself (its picture is its own), so this runs every frame it's in view
  posts(sw, [[-.38, -1], [.38, -1], [-.38, 1], [.38, 1]], .14);
  part('sandwich', 'Giant grilled cheese', sw, { hp: 50, mass: 40, pivot: V(0, 1.84, -.55), swing: { axis: 'z', angle: .4 } });
  // the galvanised fan drum off the real thing, back corner of the roof
  const fan = new THREE.Group(); fan.position.set(.62, 2.02, -2.15); const galv = new THREE.MeshStandardMaterial({ color: '#c4cad0', metalness: .75, roughness: .38 });
  fan.add(om(new Cyl(.3, .3, .4, 24), galv, 0, 0, 0, .012), om(new Cyl(.35, .35, .05, 24), galv, 0, .19, 0, 0), om(new Cyl(.35, .37, .05, 24), galv, 0, -.17, 0, 0), om(new Cyl(.25, .25, .02, 20), toon('#23262a'), 0, .215, 0, 0));
  part('fan', 'Roof fan', fan, { hp: 20, mass: 12 });
  // ---------- the shop sign: a yellow board on two chains under a bent wooden arm, off the back corner ----------
  const hang = new THREE.Group(); hang.position.set(-.55, 1.9, -2.6); const wood = toon('#b8763a');
  hang.add(om(new Box(.09, .09, .95), wood, 0, 0, -.32, .01), om(new Box(.09, .42, .09), wood, 0, -.2, -.02, .01));
  { const c = new THREE.CatmullRomCurve3([V(0, -.36, -.04), V(0, -.22, -.12), V(0, -.09, -.28), V(0, -.04, -.5)]); hang.add(om(new THREE.TubeGeometry(c, 10, .035, 6), wood, 0, 0, 0, .008)); }
  hang.add(om(new Box(.98, .07, .07), wood, 0, 0, -.72, .01));
  const board = new THREE.Group(); board.position.set(0, -.04, -.72); signs.push(board); hang.add(board);
  const boardT = paint(384, 224, (g, w, h) => { g.fillStyle = GOLD; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6de'; g.beginPath(); g.ellipse(w / 2, h * .44, w * .4, h * .36, 0, 0, 7); g.fill(); g.strokeStyle = NAVY; g.lineWidth = 6; g.stroke();
    name(g, w / 2, h * .54, 62); script(g, 'stay melty', w / 2, h * .89, 32); g.lineWidth = 7; g.strokeRect(4, 4, w - 8, h - 8); });
  for (const x of [-.36, .36]) board.add(om(new Cyl(.012, .012, .2, 6), chrome(), x, -.1, 0, 0));
  { const y = toon(GOLD), f = toon('#fff', { map: boardT }); board.add(om(new Box(.96, .56, .05), [y, y, y, y, f, f], 0, -.47, 0, .012)); }
  part('shopSign', 'Hanging sign', hang, { hp: 14, mass: 8, pivot: V(-.55, 1.9, -2.6), swing: { axis: 'x', angle: .8 } });
  // ---------- the soup: a can as big as a keg, kept at a rolling boil. Do not shoot the soup ----------
  const can = new THREE.Group(); can.position.set(1.3, .2, -.72);
  const canT = paint(512, 256, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6e4'; g.fillRect(0, h * .5, w, h * .5); g.fillStyle = GOLD; g.fillRect(0, h * .47, w, h * .05);
    for (const x of [.25, .75]) { letter(g, 'TOMATO', w * x, h * .26, 40, '#fff6e4', null); letter(g, 'SOUP', w * x, h * .7, 50, RED, null); g.font = '700 14px Rubik, Arial'; g.fillStyle = NAVY; g.textAlign = 'center'; g.fillText('FOR DUNKING ONLY', w * x, h * .9); } });
  can.add(om(new Cyl(.2, .2, .56, 20, 1, true), toon('#fff', { map: canT })), om(new Cyl(.215, .215, .04, 20), chrome(), 0, .28, 0, 0), om(new Cyl(.215, .215, .04, 20), chrome(), 0, -.28, 0, 0), om(new Cyl(.18, .18, .02, 18), toon('#e0521c'), 0, .3, 0, 0));
  { const l = om(new Cyl(.018, .018, .5, 6), chrome(), .05, .46, .06, 0); l.rotation.set(.35, 0, -.25); can.add(l); }
  can.add(om(new Box(.1, .05, .34), toon('#4a4a4e'), -.14, -.32, 0, 0));
  part('propaneL', 'Soup can', can, { hp: 25, mass: 20, explosive: true });
  // ---------- the awning over the window, in the same picnic cloth ----------
  const awn = new THREE.Group(); awn.position.set(-1.09, 1.52, -.7);
  const awT = paint(256, 128, (g, w, h) => { gingham(g, 0, 0, w, h, 16); g.fillStyle = RED; for (let x = 0; x < w; x += 32) { g.beginPath(); g.arc(x + 16, h - 12, 16, 0, Math.PI); g.fill(); } });
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.75, .7), toon('#fff', { map: awT, side: THREE.DoubleSide })); cloth.rotation.set(-Math.PI / 2, 0, Math.PI / 2); cloth.rotateX(-.45); cloth.position.set(-.33, -.15, 0); cloth.castShadow = true; awn.add(cloth);
  for (const z of [-.82, .82]) awn.add(om(new Cyl(.02, .02, .75).rotateZ(Math.PI / 2 - .45), chrome(), -.33, -.16, z, 0));
  part('awning', 'Gingham awning', awn, { hp: 14, mass: 6, swing: { axis: 'z', angle: -.9 } });
  // five amber clearance lamps along the brow, and the wipers
  const brow = new THREE.Group(); brow.position.set(0, 1.62, 1.86); const amber = new THREE.MeshStandardMaterial({ color: '#ff9a2a', emissive: '#ff7a10', emissiveIntensity: 1.4 }); amber.userData.noBake = true;
  for (const x of [-.8, -.22, 0, .22, .8]) brow.add(om(new Ball(.055, 10, 8), amber, x, 0, 0, 0)); part('lamps', 'Clearance lamps', brow, { hp: 6, mass: 1 });

  const wsY = .92, wsZ = CC.z + CL / 2 - lean(wsY) + .015, tilt = -Math.atan(RAKE);
  windshield(v, .9, .82, V(.47, wsY, wsZ), tilt, 'windshieldL', 'Left windshield'); windshield(v, .9, .82, V(-.47, wsY, wsZ), tilt, 'windshieldR', 'Right windshield');
  const wip = new THREE.Group(); wip.position.set(0, wsY, wsZ + .035); wip.rotation.x = tilt;
  for (const x of [.3, -.62]) { const w = om(new Box(.025, .6, .02), toon('#151515'), x, .02, 0, 0); w.rotation.z = -.45; wip.add(w); } part('wipers', 'Wipers', wip, { hp: 5, mass: 1 });
  doors(v, { x: 1.075, y: .5, z: 1.64, len: .8, h: 1.3, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { decal: (g, w, h) => { wedge(g, w * .28, h * .58, w * .44, h * .2, 1); script(g, 'M. Cheddar, prop.', w / 2, h * .86, 21); } }) });
  bumpers(v, 3.16, -2.74, -.4, 2.16);
  headlights(v, .79, .08, 3.07, { spots, r: .15 });
  taillights(v, .96, .5, -2.68, .16, .32);
  mirrors(v, 1.1, .9, 2.02);
  plate(v, 'MELTED', -2.69, -.12, { ink: RED, state: 'TREASURE STATE' });
  flaps(v, 1.0, -.68, -2.3, (g, w, h) => wedge(g, w * .1, h * .3, w * .8, h * .4, 1));
  exhaust(v, -1.12, .3, -2.4, 1.0, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .46, .36, { style: 'steel', rim: '#f4f1e8' });
  const mounts = { roofA: { pos: V(.6, 1.8, 1.0) }, roofB: { pos: V(-.6, 1.8, 1.0) }, front: { pos: V(0, -.1, 3.28) }, rear: { pos: V(.35, 1.86, -2.4), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.82, -.7), fireAt: V(0, .25, 2.66),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.05, .8, .5, V(0, .56, 1.7)], [.97, .41, .41, V(0, -.04, 2.66)]], mass: 960, wheelRadius: .46 } };
}
