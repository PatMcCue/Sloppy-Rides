// GREEKISH: a sunshine-yellow step van with purple lettering, a striped awning over the window and, on the roof,
// a gyro cone the size of a water heater turning slowly in front of its own glowing broiler. Greek-key trim,
// two plaster columns bolted to the back corners, a tzatziki tank that should not be shot at, and the word
// "-ish" doing a great deal of work on every surface. Heavy, warm, smells incredible from two blocks away.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const YEL = '#ffc81e', PURP = '#55288a', WHITE = '#fbf7ee', AEGEAN = '#1f5fb0', OLIVE = '#6f7f2a', MEAT = '#8a4a26';

// the Greek key (meander) border: one continuous squared spiral, repeated
function meander(g, y, h, w, col) {
  const u = h / 5; g.strokeStyle = col; g.lineWidth = u * .9; g.lineCap = 'square'; g.beginPath();
  for (let x = 0; x < w; x += u * 6) {
    g.moveTo(x, y + h); g.lineTo(x, y); g.lineTo(x + u * 4, y); g.lineTo(x + u * 4, y + u * 3); g.lineTo(x + u * 2, y + u * 3); g.lineTo(x + u * 2, y + u * 1.6);
    g.moveTo(x, y + h); g.lineTo(x + u * 6, y + h);
  }
  g.stroke();
}
function paintJob(g, w, h, seed, trim = true) {
  livery(g, w, h, { base: YEL, seed, grime: .55, art: (g, w, h) => {
    if (!trim) return;
    g.fillStyle = PURP; g.fillRect(0, h * .8, w, h * .2); meander(g, h * .835, h * .11, w, YEL);
    g.fillStyle = WHITE; g.fillRect(0, h * .785, w, h * .012);
  } });
}
// a lightning bolt, the house mascot; the truck is ruled by a god of thunder and garlic
function bolt(g, x, y, s, fill = WHITE, stroke = PURP) {
  g.save(); g.translate(x, y); g.scale(s, s); g.beginPath();
  g.moveTo(10, -60); g.lineTo(-24, 6); g.lineTo(-2, 6); g.lineTo(-16, 60); g.lineTo(26, -10); g.lineTo(4, -10); g.lineTo(18, -60); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = stroke; g.stroke(); g.fillStyle = fill; g.fill(); g.restore();
}
// laurel sprigs either side of a word
function laurel(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.fillStyle = col;
  for (const d of [-1, 1]) for (let k = 0; k < 6; k++) { g.save(); g.translate(d * (20 + k * 9) * s, (10 - k * 5 + k * k * .9) * s); g.rotate(d * (.9 - k * .25)); g.beginPath(); g.ellipse(0, 0, 9 * s, 4 * s, 0, 0, 7); g.fill(); g.restore(); }
  g.restore();
}

export function buildGreekish({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.02, WF = 1.8, WR = -1.8;
  // ---------- the box ----------
  const KW = 2.14, KH = 2.0, KL = 3.9, KC = V(0, .76, -.7);
  const side = s => paint(1024, 512, (g, w, h) => {
    paintJob(g, w, h, s > 0 ? 4 : 8);
    if (s > 0) { // street side: the name, big, and the thunderbolt
      letter(g, 'GREEKISH', w * .44, h * .27, 138, PURP, WHITE, { sw: .12, shadow: 'rgba(60,20,90,.35)' });
      bolt(g, w * .9, h * .3, 1.35);
      g.fillStyle = PURP; g.fillRect(w * .08, h * .47, w * .72, h * .085);
      g.font = '800 30px Rubik, Arial'; g.fillStyle = WHITE; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SHAWARMA · GYROS · FALAFEL · FRIES', w * .44, h * .513);
      letter(g, 'Mythically delicious.', w * .44, h * .63, 34, AEGEAN, null, { font: 'Georgia, serif', weight: 700 });
      g.font = 'italic 600 19px Georgia'; g.fillStyle = PURP; g.fillText('(authentic-ish)', w * .44, h * .7);
    } else { // serving side: the window, a menu, the -ish disclaimer
      g.fillStyle = '#2a2236'; g.fillRect(w * .32, h * .12, w * .42, h * .42); // the service window, dark inside
      g.fillStyle = '#ffe9b0'; g.fillRect(w * .335, h * .14, w * .39, h * .03); // strip light
      g.fillStyle = '#c8ccd2'; g.fillRect(w * .3, h * .54, w * .46, h * .04); // stainless shelf
      menuBoard(g, w * .05, h * .1, w * .24, h * .58, { bg: WHITE, frame: PURP, frameW: 10, title: 'MENU', titleSize: 30, titleColor: PURP, titleStroke: null, ink: '#2a1a40', dots: '#b8a8d0', itemSize: 17,
        items: [['Greek Gyro', '$12'], ['Lebanese Shawarma', '$12'], ['Falafel', '$10'], ['Zeus Fries', '$8'], ['+ meat on fries', '$1']] });
      letter(g, 'GREEKISH', w * .87, h * .22, 46, PURP, WHITE, { rot: -.05 }); bolt(g, w * .87, h * .44, .7);
      g.font = '700 15px Rubik, Arial'; g.fillStyle = PURP; g.textAlign = 'center';
      g.fillText('ORDER HERE', w * .53, h * .62); g.font = 'italic 600 14px Georgia'; g.fillText('Garlic sauce is not optional. We asked.', w * .53, h * .68);
    }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 122, PURP);
  });
  const back = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 11);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(w / 2 - 2, h * .06, 4, h * .72);
    letter(g, 'OPA!', w / 2, h * .17, 84, PURP, WHITE);
    letter(g, 'HONK IF YOU\'RE', w / 2, h * .33, 32, AEGEAN, null); letter(g, 'HUNGRY-ISH', w / 2, h * .41, 44, PURP, null);
    g.fillStyle = WHITE; g.fillRect(w * .1, h * .5, w * .8, h * .14); g.strokeStyle = PURP; g.lineWidth = 4; g.strokeRect(w * .1, h * .5, w * .8, h * .14);
    g.font = '800 19px Rubik, Arial'; g.fillStyle = PURP; g.textAlign = 'center'; g.fillText('CAUTION: GARLIC SAUCE ON BOARD', w / 2, h * .555); g.font = '600 15px Rubik, Arial'; g.fillText('keep back 200 ft · or come closer, honestly', w / 2, h * .605);
    laurel(g, w / 2, h * .7, 1.2, OLIVE);
  });
  const front = paint(512, 512, (g, w, h) => { paintJob(g, w, h, 13); bolt(g, w / 2, h * .35, 1.4); letter(g, 'GREEKISH', w / 2, h * .66, 62, PURP, WHITE); });
  const roofT = paint(256, 512, (g, w, h) => { g.fillStyle = '#e8e2d4'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.08)'; for (let y = 0; y < h; y += 40) g.fillRect(0, y, w, 3); });
  const box = panelBox(KW, KH, KL, [12, 12, 18], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#fff', { map: roofT, vc: true }),
    toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // ---------- the cab and a stubby hood ----------
  const CC = V(0, .36, 1.75), CL = 1.0, CH = 1.32;
  const cabSide = s => paint(384, 320, (g, w, h) => { paintJob(g, w, h, 17 + s); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 130, PURP); });
  const cab = panelBox(2.04, CH, CL, [10, 8, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(YEL, { vc: true }), toon('#1a1a1a', { vc: true }), toon(YEL, { vc: true }), toon(YEL, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  const hoodT = paint(256, 160, (g, w, h) => { paintJob(g, w, h, 23, false); g.fillStyle = PURP; g.fillRect(0, h * .72, w, h * .28); meander(g, h * .76, h * .18, w, YEL); bolt(g, w / 2, h * .36, .45); });
  const hood = panelBox(1.96, .78, .72, [10, 5, 5], toon('#fff', { map: hoodT, vc: true })); hood.position.set(0, -.06, 2.6); v.panel(hood);
  // a plain chrome grille with a little laurel badge
  const grille = new THREE.Group(); grille.position.set(0, -.12, 2.97);
  grille.add(om(new Box(1.2, .36, .05), toon('#2a2a2e'), 0, 0, 0, .012));
  for (let i = 0; i < 5; i++) grille.add(om(new Box(1.16, .03, .03), chrome(), 0, -.14 + i * .07, .03, 0));
  const badgeT = paint(128, 128, (g, w, h) => { g.fillStyle = PURP; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); laurel(g, 64, 70, 1, YEL); bolt(g, 64, 60, .5, YEL, YEL); });
  grille.add(om(new Cyl(.13, .13, .03, 18).rotateX(Math.PI / 2), [toon(PURP), toon('#fff', { map: badgeT }), toon(PURP)], 0, .3, .02, .01));
  part('grille', 'Grille', grille, { hp: 30, mass: 8 });

  // ---------- the hat: a gyro cone on a vertical spit, turning in front of a glowing broiler ----------
  const gy = new THREE.Group(); gy.position.set(0, 2.08, -.75); gy.scale.setScalar(.82);
  const steel = new THREE.MeshStandardMaterial({ color: '#d4d8de', metalness: .85, roughness: .3 });
  gy.add(om(new Box(1.6, .12, 1.3), steel, 0, 0, 0, .015)); // drip tray
  // the broiler: a curved stainless back with three glowing elements
  const broil = new THREE.Group(); broil.position.set(0, .95, .05); broil.rotation.y = Math.PI / 2; // shell to the side, so the chase camera sees past it
  broil.add(om(new Cyl(.72, .72, 1.5, 20, 1, true, -Math.PI * .4, Math.PI * .8).rotateY(Math.PI), new THREE.MeshStandardMaterial({ color: '#c8ccd2', metalness: .8, roughness: .35, side: THREE.DoubleSide }), 0, 0, 0, .01));
  const hot = new THREE.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff5a10', emissiveIntensity: 2.2 }); hot.userData.noBake = true;
  for (const a of [-.45, 0, .45]) broil.add(om(new Box(.07, 1.3, .05), hot, Math.sin(a) * .62, 0, -Math.cos(a) * .62 + .08, 0));
  gy.add(broil);
  // the cone itself: wider at the top, ridged, crisp at the edges
  const meatT = paint(256, 256, (g, w, h) => {
    g.fillStyle = MEAT; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 9) { g.fillStyle = y % 18 ? '#a65e30' : '#6a3416'; g.fillRect(0, y, w, 4 + (y * 7) % 3); }
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < .5 ? '#3a1a08aa' : '#c8844a88'; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 2); }
  });
  const spin = new THREE.Group(); spin.position.set(0, .06, .05);
  const cone = om(new Cyl(.5, .3, 1.35, 16, 6), toon('#fff', { map: meatT }), 0, .76, 0, .015); spin.add(cone);
  spin.add(om(new Cyl(.035, .035, 1.9, 8), chrome(), 0, .95, 0, 0), om(new Ball(.09, 10, 8), chrome(), 0, 1.92, 0, 0));
  spin.add(om(new Cyl(.42, .42, .05, 16), steel, 0, 1.47, 0, 0)); // the top plate that holds it all together
  gy.add(spin);
  cone.onBeforeRender = () => { spin.rotation.y = performance.now() * .0011; }; // always turning, even mid-crash
  // a little sign on the tray: SLICED TO ORDER
  const signT = paint(256, 64, (g, w, h) => { g.fillStyle = PURP; g.fillRect(0, 0, w, h); letter(g, 'SLICED TO ORDER', w / 2, h / 2, 26, YEL, null); });
  gy.add(om(new Box(.9, .22, .04), [toon(PURP), toon(PURP), toon(PURP), toon(PURP), toon('#fff', { map: signT }), toon(PURP)], 0, .18, .66, .01));
  posts(gy, [[-.65, -.5], [.65, -.5], [-.65, .5], [.65, .5]], .12);
  part('gyro', 'Gyro spit', gy, { hp: 50, mass: 40, pivot: V(0, 2.0, -.75), swing: { axis: 'z', angle: .4 } });
  // ---------- the awning over the serving window, blue and white like a taverna ----------
  const awn = new THREE.Group(); awn.position.set(-1.08, 1.5, -.55);
  const awT = paint(256, 128, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? WHITE : AEGEAN; g.fillRect(x, 0, 32, h); } for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? WHITE : AEGEAN; g.beginPath(); g.arc(x + 16, h - 10, 16, 0, Math.PI); g.fill(); } });
  const sheetM = new THREE.Mesh(new THREE.PlaneGeometry(1.7, .7), toon('#fff', { map: awT, side: THREE.DoubleSide })); sheetM.rotation.set(-Math.PI / 2, 0, Math.PI / 2); sheetM.rotateX(-.45); sheetM.position.set(-.33, -.15, 0); sheetM.castShadow = true; awn.add(sheetM);
  for (const z of [-.8, .8]) awn.add(om(new Cyl(.02, .02, .75).rotateZ(Math.PI / 2 - .45), chrome(), -.33, -.16, z, 0));
  part('awning', 'Taverna awning', awn, { hp: 14, mass: 6, swing: { axis: 'z', angle: -.9 } });
  // ---------- two plaster columns on the back corners, purely for dignity ----------
  for (const s of [1, -1]) {
    const col = new THREE.Group(); col.position.set(s * 1.1, .7, -2.62);
    const marble = toon('#f2eee4');
    col.add(om(new Cyl(.11, .12, 1.7, 14), marble, 0, 0, 0, .012));
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; col.add(om(new Box(.02, 1.6, .02), toon('#d8d2c4'), Math.cos(a) * .115, 0, Math.sin(a) * .115, 0)); } // fluting
    col.add(om(new Box(.3, .08, .3), marble, 0, .88, 0, .01), om(new Box(.28, .08, .28), marble, 0, -.88, 0, .01));
    for (const d of [-1, 1]) col.add(om(new Cyl(.05, .05, .3, 10).rotateX(Math.PI / 2), marble, d * .13, .8, 0, 0)); // ionic scrolls, roughly
    part(s > 0 ? 'columnL' : 'columnR', s > 0 ? 'Left column' : 'Right column', col, { hp: 18, mass: 10, pivot: V(s * 1.1, -.15, -2.62), swing: { axis: 'x', angle: -.8 } });
  }
  // ---------- the tzatziki tank: a giant squeeze bottle, and yes, it is pressurised ----------
  const tank = new THREE.Group(); tank.position.set(1.14, .18, -2.0);
  tank.add(om(new Cyl(.21, .21, .72, 16).rotateX(Math.PI / 2), toon('#f4f6f0')));
  tank.add(om(new Cone(.12, .26, 12).rotateX(Math.PI / 2), toon('#f4f6f0'), 0, 0, .48, .01), om(new Cyl(.03, .03, .12, 8).rotateX(Math.PI / 2), toon(OLIVE), 0, 0, .66, 0));
  const tzT = paint(256, 64, (g, w, h) => { g.fillStyle = '#e8eedc'; g.fillRect(0, 0, w, h); letter(g, 'TZATZIKI', w / 2, h / 2, 30, OLIVE, null); });
  tank.add(om(new Cyl(.215, .215, .3, 16, 1, true).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), toon('#fff', { map: tzT, side: THREE.DoubleSide }), 0, 0, 0, 0));
  part('propaneL', 'Tzatziki tank', tank, { hp: 25, mass: 20, explosive: true });
  // a string of evil-eye charms across the windshield header, for luck on the road
  const charms = new THREE.Group(); charms.position.set(0, 1.08, 2.27);
  for (let k = 0; k < 7; k++) { const x = -.8 + k * (1.6 / 6), y = -Math.sin(k / 6 * Math.PI) * .08; charms.add(om(new Cyl(.055, .055, .02, 14).rotateX(Math.PI / 2), toon(AEGEAN), x, y, 0, 0), om(new Cyl(.03, .03, .022, 12).rotateX(Math.PI / 2), toon(WHITE), x, y, .002, 0), om(new Cyl(.014, .014, .024, 8).rotateX(Math.PI / 2), toon('#101820'), x, y, .004, 0)); }
  part('charms', 'Evil-eye charms', charms, { hp: 5, mass: 1, swing: { axis: 'x', angle: .6 } });

  windshield(v, 1.84, .58, V(0, .76, 2.27), -.28);
  doors(v, { x: 1.045, y: .34, z: 1.75, len: .9, h: 1.08, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { decal: (g, w, h) => bolt(g, w / 2, h * .66, .55) }) });
  bumpers(v, 3.06, -2.72, -.38, 2.14);
  headlights(v, .78, .1, 2.97, { spots, r: .15 });
  taillights(v, .95, .4, -2.66, .18, .3);
  mirrors(v, 1.06, .66, 2.1);
  plate(v, 'OPA ISH', -2.67, -.12, { ink: PURP, state: 'BIG SKY-ISH' });
  flaps(v, 1.0, -.68, -2.35, (g, w, h) => { bolt(g, w / 2, h / 2, .5, YEL, YEL); });
  exhaust(v, -1.1, .3, -2.35, 1.0, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .46, .36, { style: 'steel', rim: WHITE });
  const mounts = { roofA: { pos: V(.62, 1.74, 1.0) }, roofB: { pos: V(-.62, 1.74, 1.0) }, front: { pos: V(0, -.1, 3.15) }, rear: { pos: V(0, 1.8, -2.4), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.8, -.7), fireAt: V(0, .25, 2.6),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.02, CH / 2, CL / 2, CC], [.98, .4, .4, V(0, -.06, 2.6)]], mass: 980, wheelRadius: .46 } };
}
