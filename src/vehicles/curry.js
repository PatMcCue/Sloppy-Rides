// CURRY UP!: a tiny cab-over kei truck, lime and saffron, painted every inch like a highway goods truck:
// HORN OK PLEASE on the tailgate, eyes on the nose, marigolds along the roof, strings of chillies, and a
// five-high steel tiffin tower lashed to the bed. Fastest thing in the lot. Folds like a samosa.
import * as THREE from 'three';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const LIME = '#9ad62a', SAFF = '#ff8a1a', PINK = '#ff3a8a', TEAL = '#1aa8a0', BLACK = '#1c1c1c', CREAM = '#fff4dc';
function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: LIME, seed, grime: .5, stripes: [[SAFF, .55, .1], [PINK, .66, .03], [TEAL, .71, .02]] });
  // truck-art borders: scallops and dots along the saffron band
  g.fillStyle = PINK; for (let x = 0; x < w; x += 28) { g.beginPath(); g.arc(x + 14, h * .55, 10, Math.PI, 0); g.fill(); }
  g.fillStyle = CREAM; for (let x = 8; x < w; x += 28) { g.beginPath(); g.arc(x, h * .6, 3.5, 0, 7); g.fill(); }
}
const eye = (g, x, y, s) => { g.fillStyle = CREAM; g.beginPath(); g.ellipse(x, y, 30 * s, 18 * s, 0, 0, 7); g.fill(); g.fillStyle = TEAL; g.beginPath(); g.arc(x, y, 12 * s, 0, 7); g.fill(); g.fillStyle = BLACK; g.beginPath(); g.arc(x, y, 5 * s, 0, 7); g.fill(); g.strokeStyle = BLACK; g.lineWidth = 3 * s; g.beginPath(); g.ellipse(x, y, 30 * s, 18 * s, 0, 0, 7); g.stroke(); };

export function buildCurry({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = .74, WF = 1.45, WR = -1.15;
  // ---------- cab-over cab: flat nose, big windshield ----------
  const CC = V(0, .55, 1.45), CW = 1.6, CH = 1.55, CL = 1.25;
  const cabSide = s => paint(512, 384, (g, w, h) => { paintJob(g, w, h, 2 + s); letter(g, 'CURRY UP!', w / 2, h * .3, 56, SAFF, BLACK); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 130, BLACK); });
  const cabFront = paint(512, 384, (g, w, h) => {
    paintJob(g, w, h, 6); g.fillStyle = '#0d1b24'; g.fillRect(w * .04, h * .06, w * .92, h * .4);
    eye(g, w * .22, h * .62, 1.1); eye(g, w * .78, h * .62, 1.1); // the truck is watching you
    letter(g, 'SLOW DOWN', w / 2, h * .62, 26, PINK, BLACK); letter(g, '(NO)', w / 2, h * .74, 18, BLACK, null);
  });
  const cab = panelBox(CW, CH, CL, [10, 10, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(LIME, { vc: true }), toon(BLACK, { vc: true }), toon('#fff', { map: cabFront, vc: true }), toon(SAFF, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  // ---------- the bed: drop sides painted with the menu and the slogan ----------
  const KC = V(0, .05, -.5), KW = 1.62, KH = .62, KL = 2.62;
  const side = s => paint(1024, 256, (g, w, h) => {
    paintJob(g, w, h, 10 + s);
    if (s > 0) { menuBoard(g, w * .05, h * .08, w * .55, h * .5, { bg: '#2a1440', frame: SAFF, frameW: 6, title: 'MENU', titleSize: 22, titleColor: SAFF, titleStroke: null, ink: CREAM, dots: '#7a5a9a', itemSize: 15,
      items: [['Butter Chicken', '$11'], ['Vindaloo (sign waiver)', '$12'], ['Samosa x3', '$5'], ['Mango Lassi', '$4']] }); letter(g, 'FAST', w * .8, h * .3, 60, PINK, BLACK); }
    else { letter(g, 'SPICE', w * .3, h * .3, 70, PINK, BLACK); letter(g, 'IS NOT A FLAVOUR', w * .3, h * .5, 26, BLACK, null); letter(g, 'IT IS A WARNING', w * .75, h * .4, 30, TEAL, BLACK); }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h * 1.4, 170, BLACK);
  });
  const tail = paint(512, 256, (g, w, h) => { paintJob(g, w, h, 21); letter(g, 'HORN', w * .25, h * .3, 46, PINK, BLACK); letter(g, 'OK', w * .5, h * .3, 46, TEAL, BLACK); letter(g, 'PLEASE', w * .78, h * .3, 40, SAFF, BLACK); letter(g, 'USE DIPPER AT NIGHT', w / 2, h * .52, 22, BLACK, null); });
  const box = panelBox(KW, KH, KL, [10, 6, 14], [toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#7a6a5a', { vc: true }), toon(BLACK, { vc: true }), toon(LIME, { vc: true }), toon('#fff', { map: tail, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // ---------- tiffin tower: five steel canisters, a carry handle, a lid knob ----------
  const tif = new THREE.Group(); tif.position.set(0, .4, -.7);
  const steel = new THREE.MeshStandardMaterial({ color: '#d8dce2', metalness: .9, roughness: .25 });
  for (let k = 0; k < 5; k++) { tif.add(om(new THREE.CylinderGeometry(.52, .5, .34, 22), steel, 0, .17 + k * .36, 0, .015)); tif.add(om(new THREE.TorusGeometry(.52, .025, 6, 22).rotateX(Math.PI / 2), steel, 0, .34 + k * .36, 0, 0)); }
  for (const s of [-1, 1]) tif.add(om(new THREE.BoxGeometry(.05, 2.1, .08), steel, s * .58, 1.0, 0, .01));
  tif.add(om(new THREE.TorusGeometry(.58, .045, 6, 20, Math.PI), steel, 0, 2.05, 0, .01), om(new THREE.SphereGeometry(.09, 10, 8), steel, 0, 1.92, 0, 0));
  part('tiffin', 'Tiffin tower', tif, { hp: 30, mass: 25, pivot: V(0, .4, -1.2), swing: { axis: 'x', angle: -.35 } });
  // a pressure cooker next to it, whistle and all
  const pc = new THREE.Group(); pc.position.set(.55, .4, -1.75);
  pc.add(om(new THREE.CylinderGeometry(.24, .24, .4, 16), steel, 0, .2, 0, .01), om(new THREE.BoxGeometry(.55, .06, .1), toon(BLACK), .2, .42, 0, 0), om(new THREE.CylinderGeometry(.04, .05, .14, 8), toon(BLACK), 0, .5, 0, 0));
  part('cooker', 'Pressure cooker', pc, { hp: 12, mass: 8, explosive: true });
  // marigold garland along the cab roof, chilli strings off the mirrors
  const gar = new THREE.Group(); gar.position.set(0, 1.35, 1.45);
  const mg = [toon(SAFF), toon('#ffc21a')];
  for (let k = 0; k < 22; k++) { const t = k / 21, x = -.78 + t * 1.56, y = -Math.sin(t * Math.PI) * .18; gar.add(om(new THREE.SphereGeometry(.07, 7, 5), mg[k % 2], x, y, .64, 0)); }
  for (let k = 0; k < 12; k++) { const t = k / 11; gar.add(om(new THREE.SphereGeometry(.065, 7, 5), mg[(k + 1) % 2], -.8, -t * .7, .55 - t * .1, 0), om(new THREE.SphereGeometry(.065, 7, 5), mg[k % 2], .8, -t * .7, .55 - t * .1, 0)); }
  part('marigolds', 'Marigold garland', gar, { hp: 6, mass: 1, swing: { axis: 'z', angle: .5 } });
  const chil = new THREE.Group(); chil.position.set(0, .9, 2.2);
  for (const s of [-1, 1]) for (let k = 0; k < 6; k++) chil.add(om(new THREE.ConeGeometry(.04, .2, 5).rotateX(Math.PI), toon(k === 3 ? '#2a8a2a' : '#d81a1a'), s * .95, -k * .13, 0, 0)); // seven chillies and a lime, for luck
  part('chillies', 'Chilli strings', chil, { hp: 5, mass: 1, swing: { axis: 'x', angle: .9 } });
  // the roof sign
  const sg = new THREE.Group(); sg.position.set(0, 1.42, 1.25);
  const st = paint(512, 160, (g, w, h) => { g.fillStyle = '#2a1440'; g.fillRect(0, 0, w, h); g.fillStyle = SAFF; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10); letter(g, 'CURRY UP!', w / 2, h * .45, 66, SAFF, PINK); letter(g, 'WE ARE ALREADY LATE', w / 2, h * .8, 20, CREAM, null); });
  sg.add(om(new THREE.BoxGeometry(1.5, .45, .08), [toon('#2a1440'), toon('#2a1440'), toon('#2a1440'), toon('#2a1440'), toon('#fff', { map: st }), toon('#fff', { map: st })], 0, .32, 0, .02));
  posts(sg, [[-.6, 0], [.6, 0]], .12, toon('#555'));
  part('sign', 'Roof sign', sg, { hp: 12, mass: 6, pivot: V(0, 1.42, 1.25), swing: { axis: 'x', angle: .7 } });

  windshield(v, 1.46, .6, V(0, 1.02, 2.09), -.05);
  doors(v, { x: .81, y: .5, z: 1.45, len: .8, h: 1.15, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .4, decal: (g, w, h) => eye(g, w / 2, h * .74, .9) }) });
  bumpers(v, 2.15, -2.0, -.25, 1.7, chrome(), .2);
  headlights(v, .55, .05, 2.09, { spots, r: .15 });
  taillights(v, .7, .05, -1.97, .16, .2, true);
  mirrors(v, .9, .95, 1.95);
  plate(v, 'HRRY UP', -1.99, -.1, { ink: PINK, state: 'SPICE STATE' });
  flaps(v, .72, -.45, -1.55, (g, w, h) => { g.fillStyle = SAFF; g.fillRect(0, h * .2, w, h * .12); g.fillStyle = PINK; g.fillRect(0, h * .4, w, h * .12); });
  exhaust(v, .8, .1, -1.6, .7, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .38, .3, { style: 'steel', rim: SAFF });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, .7, 0);
  const mounts = { roofA: { pos: V(.45, 1.36, 1.0) }, roofB: { pos: V(-.45, 1.36, 1.0) }, front: { pos: V(0, -.1, 2.25) }, rear: { pos: V(0, .45, -2.05), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.4, 1.2), fireAt: V(0, .3, 2.0),
    physics: { boxes: [[CW / 2, CH / 2, CL / 2, CC], [KW / 2, KH / 2, KL / 2, KC]], mass: 700, wheelRadius: .38 } };
}
