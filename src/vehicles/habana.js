// HABANA 406: the front half of a 1952 sky-blue sedan, whitewalls, chrome teeth and all, welded to a cherry-red
// kitchen with a painted Malecón sunset down both sides. On the roof, the only lighthouse in Montana, beam turning,
// warning everyone about something nobody has identified. A bunch of plantains swings off the back ladder, a pair
// of dominoes hangs from the mirror, and the horn plays the first four notes of a song they argue about.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox, addOutline,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const RED = '#c8202a', DEEP = '#8a1018', SKY = '#5aa8e0', CAR = '#3d8ad8', CREAM = '#fff4de', GOLD = '#e8b84a', INK = '#16141a', PALM = '#2a7a3a';

function kitchenJob(g, w, h, seed) {
  livery(g, w, h, { base: RED, seed, grime: .5, art: (g, w, h) => {
    // red and white chevrons along the skirt, like a fresh-painted kerb
    g.fillStyle = CREAM; g.fillRect(0, h * .86, w, h * .14);
    g.fillStyle = RED; for (let x = -40; x < w; x += 40) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 20, h); g.lineTo(x + 40, h * .86); g.lineTo(x + 20, h * .86); g.fill(); }
    g.fillStyle = '#d8dce2'; g.fillRect(0, h * .84, w, h * .02); // the diamond-plate edge, roughly
  } });
}
function carJob(g, w, h, seed) { livery(g, w, h, { base: CAR, seed, grime: .45, stripes: [['#e8ecf0', .52, .03]] }); }
// the side mural: a sunset over the sea wall, palms, a lighthouse, the old town
function mural(g, x, y, w, h, flip) {
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, 18); g.clip();
  const sk = g.createLinearGradient(0, y, 0, y + h); sk.addColorStop(0, '#ff9a4a'); sk.addColorStop(.45, '#ffd27a'); sk.addColorStop(.62, '#7ac8e8'); sk.addColorStop(1, '#1f6aa8'); g.fillStyle = sk; g.fillRect(x, y, w, h);
  g.fillStyle = '#fff2b0'; g.beginPath(); g.arc(x + w * (flip ? .3 : .7), y + h * .5, h * .16, 0, 7); g.fill(); // the sun going down
  g.fillStyle = '#f2a65a'; for (let i = 0; i < 9; i++) { const bx = x + w * (.05 + i * .1), bh = h * (.1 + ((i * 37) % 9) / 50); g.fillRect(bx, y + h * .56 - bh, w * .085, bh); } // old town
  g.fillStyle = '#e88a6a'; for (let i = 0; i < 9; i += 2) g.fillRect(x + w * (.05 + i * .1), y + h * .5, w * .085, h * .06);
  g.fillStyle = '#c8b8a0'; g.fillRect(x, y + h * .6, w, h * .05); // the sea wall
  g.strokeStyle = '#ffffff88'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const yy = y + h * (.72 + i * .05); g.beginPath(); for (let xx = x; xx < x + w; xx += 24) g.lineTo(xx, yy + Math.sin(xx * .05 + i) * 3); g.stroke(); }
  // the lighthouse on its rock
  const lx = x + w * (flip ? .82 : .14);
  g.fillStyle = '#6a5a4a'; g.beginPath(); g.moveTo(lx - 50, y + h * .66); g.lineTo(lx + 50, y + h * .66); g.lineTo(lx + 30, y + h * .54); g.lineTo(lx - 30, y + h * .54); g.fill();
  g.fillStyle = '#f2ede2'; g.beginPath(); g.moveTo(lx - 18, y + h * .55); g.lineTo(lx + 18, y + h * .55); g.lineTo(lx + 11, y + h * .14); g.lineTo(lx - 11, y + h * .14); g.fill();
  g.fillStyle = '#ffe680'; g.fillRect(lx - 12, y + h * .07, 24, h * .07); g.fillStyle = INK; g.fillRect(lx - 15, y + h * .05, 30, 5);
  g.fillStyle = '#ffe68088'; g.beginPath(); g.moveTo(lx, y + h * .1); g.lineTo(lx + (flip ? -1 : 1) * w * .4, y); g.lineTo(lx + (flip ? -1 : 1) * w * .4, y + h * .22); g.fill();
  // palms
  const palm = (px, s) => { g.strokeStyle = '#5a3a22'; g.lineWidth = 8 * s; g.beginPath(); g.moveTo(px, y + h * .64); g.quadraticCurveTo(px + 14 * s, y + h * .4, px + 4 * s, y + h * .22); g.stroke();
    g.fillStyle = PALM; for (let k = 0; k < 7; k++) { g.save(); g.translate(px + 4 * s, y + h * .22); g.rotate(k / 7 * Math.PI * 2); g.beginPath(); g.ellipse(26 * s, 0, 28 * s, 7 * s, .3, 0, 7); g.fill(); g.restore(); } };
  palm(x + w * (flip ? .1 : .9), 1.1); palm(x + w * (flip ? .2 : .8), .8);
  g.restore(); g.strokeStyle = CREAM; g.lineWidth = 8; g.beginPath(); g.roundRect(x, y, w, h, 18); g.stroke();
}
// the name board: gold Deco lettering on black, a star on top, a little "406" in a shield
function nameBoard(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = INK; g.beginPath(); g.roundRect(-190, -62, 380, 124, 14); g.fill(); g.strokeStyle = GOLD; g.lineWidth = 7; g.stroke(); g.lineWidth = 2; g.beginPath(); g.roundRect(-178, -50, 356, 100, 8); g.stroke();
  letter(g, 'HABANA', 0, -8, 76, GOLD, null, { font: 'Georgia, serif', weight: 900, shadow: '#000' });
  g.fillStyle = GOLD; g.font = '700 22px Rubik, Arial'; g.textAlign = 'center'; g.fillText('· 4 0 6 ·', 0, 38);
  g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 22, a = i / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(Math.cos(a) * r, -76 + Math.sin(a) * r); } g.closePath(); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
  g.restore();
}

export function buildHabana({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.0, WF = 2.2, WR = -1.75;
  // ---------- the kitchen: tall red box behind the cab ----------
  const KW = 2.14, KH = 1.95, KL = 3.3, KC = V(0, .74, -1.0);
  const side = s => paint(1024, 512, (g, w, h) => {
    kitchenJob(g, w, h, s > 0 ? 5 : 9);
    if (s > 0) { mural(g, w * .03, h * .06, w * .94, h * .74, false); nameBoard(g, w * .5, h * .34, 1.15); g.font = 'italic 700 26px Georgia'; g.fillStyle = CREAM; g.textAlign = 'center'; g.fillText('Cuban kitchen · Big Sky country', w * .5, h * .62); }
    else { // serving side: the window, a chalkboard, and the mural squeezed around them
      mural(g, w * .03, h * .06, w * .94, h * .74, true);
      g.fillStyle = '#2a2026'; g.fillRect(w * .36, h * .1, w * .4, h * .42); g.fillStyle = '#ffe9b0'; g.fillRect(w * .375, h * .12, w * .37, h * .03);
      g.fillStyle = '#c8ccd2'; g.fillRect(w * .34, h * .52, w * .44, h * .04);
      menuBoard(g, w * .05, h * .1, w * .27, h * .62, { bg: '#1e2a22', frame: '#7a5232', frameW: 12, title: 'HOY', titleSize: 30, titleColor: GOLD, titleStroke: null, ink: CREAM, dots: '#6a7a6a', itemSize: 17, font: '"Courier New", monospace',
        items: [['Ropa Vieja', '$14'], ['Lechón Asado', '$15'], ['Cubano', '$13'], ['Mariquitas', '$5'], ['Café Cubano', '$3']] });
      nameBoard(g, w * .88, h * .3, .4);
    }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 118, DEEP);
  });
  const back = paint(512, 512, (g, w, h) => {
    kitchenJob(g, w, h, 12);
    nameBoard(g, w / 2, h * .2, .9);
    letter(g, 'THE ONLY LIGHTHOUSE', w / 2, h * .42, 30, CREAM, INK); letter(g, 'IN MONTANA', w / 2, h * .5, 40, GOLD, INK);
    g.font = '600 17px Rubik, Arial'; g.fillStyle = CREAM; g.textAlign = 'center'; g.fillText('we don\'t know what it warns you about either', w / 2, h * .58);
    letter(g, 'HECHO CON CARIÑO', w / 2, h * .7, 28, CREAM, null, { font: 'Georgia, serif' });
  });
  const roofT = paint(256, 512, (g, w, h) => { g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h); });
  const box = panelBox(KW, KH, KL, [12, 12, 16], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#fff', { map: roofT, vc: true }),
    toon('#1a1a1a', { vc: true }), toon(RED, { vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // ---------- the sedan: a low blue body from the kitchen to the bumper, a white roof, a long round hood ----------
  const LC = V(0, .05, 1.85), LW = 2.0, LH = .78, LL = 2.4;
  const lowSide = s => paint(768, 256, (g, w, h) => { carJob(g, w, h, 3 + s); g.fillStyle = '#e8ecf0'; g.font = 'italic 900 34px Georgia'; g.textAlign = 'center'; g.fillText('Habana', ux(2.3, LC.z, LL / 2, s) * w, h * .38);
    arch(g, ux(WF, LC.z, LL / 2, s) * w, h * 1.05, 120, '#1a3a6a'); });
  const lowFront = paint(256, 128, (g, w, h) => { carJob(g, w, h, 7); });
  const low = panelBox(LW, LH, LL, [10, 6, 12], [toon('#fff', { map: lowSide(1), vc: true }), toon('#fff', { map: lowSide(-1), vc: true }), toon(CAR, { vc: true }), toon(INK, { vc: true }), toon('#fff', { map: lowFront, vc: true }), toon(CAR, { vc: true })]);
  low.position.copy(LC); v.panel(low);
  // the cabin: white roof, glass all round
  const CC = V(0, .82, 1.15), CW = 1.86, CH = .78, CL = 1.1;
  const glassSide = s => paint(384, 256, (g, w, h) => { g.fillStyle = '#f4f0e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#16222c'; g.beginPath(); g.roundRect(w * .06, h * .14, w * .88, h * .74, 30); g.fill(); g.fillStyle = '#f4f0e6'; g.fillRect(w * .48, h * .14, w * .04, h * .74); });
  const cabin = panelBox(CW, CH, CL, [8, 6, 8], [toon('#fff', { map: glassSide(1), vc: true }), toon('#fff', { map: glassSide(-1), vc: true }), toon('#f4f0e6', { vc: true }), toon(INK, { vc: true }), toon('#16222c', { vc: true }), toon('#f4f0e6', { vc: true })], .2);
  cabin.position.copy(CC); v.panel(cabin);
  // the hood: a long rounded bonnet with a chrome spear down the middle and a jet-age ornament
  const hood = om(new Cyl(.5, .5, 1.5, 20, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1.85, .6, 1), toon(CAR), 0, .42, 2.4, .02);
  part('hood', 'Hood', hood, { hp: 45, mass: 25, pivot: V(0, .5, 1.65), swing: { axis: 'x', angle: -.9 } });
  const orn = new THREE.Group(); orn.position.set(0, .7, 3.0);
  orn.add(om(new Cone(.05, .36, 8).rotateX(Math.PI / 2), chrome(), 0, 0, 0, 0), om(new Box(.24, .015, .1), chrome(), 0, -.01, -.08, 0), om(new Box(.02, .6, .02).rotateX(Math.PI / 2), chrome(), 0, -.02, -.5, 0));
  part('ornament', 'Hood ornament', orn, { hp: 4, mass: 1 });
  // round front fenders bulging past the body, the classic shape
  for (const s of [1, -1]) {
    const f = om(new Ball(.5, 18, 12).scale(.55, .62, 1.6), toon(CAR), s * .86, .14, 2.3, .02);
    part(s > 0 ? 'fenderL' : 'fenderR', s > 0 ? 'Left front fender' : 'Right front fender', f, { hp: 30, mass: 12, swing: { axis: 'y', angle: s * .4 } });
  }
  // the grin: a wide chrome grille with nine big teeth, and the bumper with its bullet overriders
  const grille = new THREE.Group(); grille.position.set(0, .0, 3.08);
  grille.add(om(new Box(1.5, .34, .06), toon(INK), 0, 0, 0, .012), om(new Box(1.56, .05, .08), chrome(), 0, .19, .01, 0), om(new Box(1.56, .05, .08), chrome(), 0, -.19, .01, 0));
  for (let i = -4; i <= 4; i++) grille.add(om(new Ball(.07, 10, 8).scale(.8, 1.8, 1), chrome(), i * .16, -.06, .06, 0));
  part('grille', 'Toothy grille', grille, { hp: 30, mass: 8 });
  // whitewall fender skirts over the rear kitchen wheels, in cream
  for (const s of [1, -1]) { const sk = om(new Box(.06, .5, 1.0), toon(CREAM), s * 1.1, -.18, WR, .015); part(s > 0 ? 'skirtL' : 'skirtR', s > 0 ? 'Left fender skirt' : 'Right fender skirt', sk, { hp: 12, mass: 5 }); }

  // ---------- the hat: a striped lighthouse with a turning beam ----------
  const lh = new THREE.Group(); lh.position.set(0, 1.72, -1.6);
  const tower = new THREE.Group();
  for (let k = 0; k < 4; k++) tower.add(om(new Cyl(.36 - k * .05 - .05, .36 - k * .05, .34, 18), toon(k % 2 ? RED : CREAM), 0, .17 + k * .34, 0, .012));
  tower.add(om(new Cyl(.3, .3, .05, 18), toon(INK), 0, 1.38, 0, .01)); // the gallery deck
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; tower.add(om(new Box(.02, .14, .02), toon(INK), Math.cos(a) * .28, 1.46, Math.sin(a) * .28, 0)); }
  const lamp = new THREE.MeshStandardMaterial({ color: '#fff2a0', emissive: '#ffd84a', emissiveIntensity: 3 }); lamp.userData.noBake = true;
  tower.add(new THREE.Mesh(new Cyl(.15, .15, .28, 14), lamp).translateY(1.55));
  tower.add(om(new Cone(.24, .26, 14), toon(INK), 0, 1.82, 0, .01), om(new Ball(.04, 8, 6), toon(GOLD), 0, 1.97, 0, 0));
  const beamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe890'), transparent: true, opacity: .06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); beamMat.userData.noBake = true;
  const beam = new THREE.Group(); beam.position.y = 1.55;
  for (const d of [1, -1]) { const b = new THREE.Mesh(new THREE.ConeGeometry(.32, 3.2, 16, 1, true).translate(0, -1.6, 0).rotateZ(d * Math.PI / 2), beamMat); b.userData.noHit = true; beam.add(b); }
  tower.add(beam); lh.add(tower);
  const turn = tower.children[0]; turn.onBeforeRender = () => { beam.rotation.y = performance.now() * .0018; };
  // a little brass plaque on the base
  const plT = paint(256, 64, (g, w, h) => { g.fillStyle = GOLD; g.fillRect(0, 0, w, h); letter(g, 'EST. 406', w / 2, h / 2, 30, INK, null, { font: 'Georgia, serif' }); });
  lh.add(om(new Box(.5, .14, .03), [toon(GOLD), toon(GOLD), toon(GOLD), toon(GOLD), toon('#fff', { map: plT }), toon(GOLD)], 0, .3, .36, .01));
  posts(lh, [[-.3, -.3], [.3, -.3], [-.3, .3], [.3, .3]], .1);
  part('lighthouse', 'Lighthouse', lh, { hp: 45, mass: 35, pivot: V(0, 1.72, -1.6), swing: { axis: 'z', angle: .45 } });
  beam.traverse(o => { o.castShadow = false; });
  // a roof sign over the cab: the name board in 3D, lit from below
  const sg = new THREE.Group(); sg.position.set(0, 1.72, -.05);
  const sgT = paint(512, 192, (g, w, h) => { g.fillStyle = INK; g.fillRect(0, 0, w, h); nameBoard(g, w / 2, h * .58, 1.1); });
  sg.add(om(new Box(1.6, .5, .08), [toon(INK), toon(INK), toon(INK), toon(INK), toon('#fff', { map: sgT }), toon('#fff', { map: sgT })], 0, .33, 0, .02));
  posts(sg, [[-.6, 0], [.6, 0]], .1, toon('#555'));
  part('sign', 'Roof sign', sg, { hp: 12, mass: 6, pivot: V(0, 1.72, -.05), swing: { axis: 'x', angle: .7 } });
  // a bunch of plantains swinging off the back ladder, green going yellow
  const pl = new THREE.Group(); pl.position.set(-.75, 1.1, -2.72);
  pl.add(om(new Cyl(.04, .05, .4, 8), toon('#5a4a2a'), 0, .15, 0, 0));
  for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, b = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .34, 4, 8), toon(k % 3 ? '#8ab03a' : '#e8c83a')); b.position.set(Math.cos(a) * .1, -.15, Math.sin(a) * .1); b.rotation.set(Math.sin(a) * .5, 0, Math.cos(a) * -.5); b.castShadow = true; addOutline(b, .012); pl.add(b); }
  part('plantains', 'Plantains', pl, { hp: 8, mass: 3, pivot: V(-.75, 1.4, -2.72), swing: { axis: 'x', angle: .9 } });
  // a ladder up the back to the lighthouse, of course
  const lad = new THREE.Group(); lad.position.set(.6, .9, -2.7);
  for (const x of [-.18, .18]) lad.add(om(new Box(.04, 1.9, .04), chrome(), x, 0, 0, 0));
  for (let k = 0; k < 6; k++) lad.add(om(new Box(.36, .03, .03), chrome(), 0, -.8 + k * .32, 0, 0));
  part('ladder', 'Ladder', lad, { hp: 16, mass: 8, pivot: V(.6, -.05, -2.7), swing: { axis: 'x', angle: -.7 } });
  // the propane, painted like a café pot
  const tank = new THREE.Group(); tank.position.set(1.14, .18, -2.1);
  tank.add(om(new Cyl(.2, .2, .7, 16).rotateX(Math.PI / 2), toon('#d8dce2')), om(new Box(.24, .1, .44), toon(RED), 0, .2, 0, 0));
  part('propaneL', 'Propane tank', tank, { hp: 25, mass: 20, explosive: true });
  // dominoes on the mirror
  const dom = new THREE.Group(); dom.position.set(0, 1.0, 1.55);
  const domT = paint(64, 128, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); g.fillStyle = INK; g.fillRect(4, h / 2 - 2, w - 8, 4); for (const [a, b] of [[20, 20], [44, 44], [32, 32], [20, 84], [44, 84], [20, 108], [44, 108]]) { g.beginPath(); g.arc(a, b, 5, 0, 7); g.fill(); } });
  for (const d of [-1, 1]) dom.add(om(new Box(.07, .14, .02), [toon(CREAM), toon(CREAM), toon(CREAM), toon(CREAM), toon('#fff', { map: domT }), toon('#fff', { map: domT })], d * .05, -.12 - (d > 0 ? .04 : 0), 0, .006));
  part('dominoes', 'Dominoes', dom, { hp: 3, mass: .5, swing: { axis: 'x', angle: 1 } });

  windshield(v, 1.74, .55, V(0, .88, 1.72), -.42);
  doors(v, { x: 1.0, y: .32, z: 1.15, len: 1.0, h: 1.0, tex: doorTex((g, w, h, s) => carJob(g, w, h, s), { glassH: .4 }) });
  bumpers(v, 3.2, -2.75, -.3, 2.1, chrome(), .28);
  for (const s of [1, -1]) { const ov = om(new Cone(.09, .28, 12).rotateX(Math.PI / 2), chrome(), s * .5, -.26, 3.42, 0); part(s > 0 ? 'bulletL' : 'bulletR', 'Bumper bullet', ov, { hp: 6, mass: 2 }); }
  headlights(v, .86, .22, 3.0, { spots, r: .14 });
  taillights(v, .95, .45, -2.67, .16, .4);
  mirrors(v, 1.02, .66, 1.6);
  plate(v, 'MI AMOR', -2.68, -.12, { ink: RED, state: 'TREASURE STATE' });
  flaps(v, 1.0, -.68, -2.3, (g, w, h) => { g.fillStyle = GOLD; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 8 : 18, a = i / 10 * Math.PI * 2 - Math.PI / 2; g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); } g.fill(); });
  exhaust(v, -1.08, -.2, -2.4, .6, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .44, .32, { style: 'white', rim: CAR });
  const mounts = { roofA: { pos: V(.55, 1.72, .8) }, roofB: { pos: V(-.55, 1.72, .8) }, front: { pos: V(0, -.1, 3.4) }, rear: { pos: V(0, 1.8, -2.5), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.75, -1.0), fireAt: V(0, .3, 2.4),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [LW / 2, LH / 2, LL / 2, LC], [CW / 2, CH / 2, CL / 2, CC]], mass: 860, wheelRadius: .44 } };
}
