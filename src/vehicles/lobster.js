// BIG CLAW LOBSTER CO.: a navy flatbed hauling Captain Mags' old lobster boat, SECOND CHANCE, which is
// now the kitchen. Traps stacked on the stern, buoys hung off the rails, and a fiberglass lobster the
// size of a sofa bolted to the cab roof, claws up.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import { deformable } from '../kit.js';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const NAVY = '#1c2f55', RED = '#d8361e', CREAM = '#f4ecd8', YEL = '#f2c230', BLACK = '#1c1c1c';
function paintJob(g, w, h, seed) { livery(g, w, h, { base: NAVY, seed, grime: .8, stripes: [[RED, .62, .05], [CREAM, .69, .015]] }); }
const logo = (g, x, y, s) => { // a lobster in a life ring
  g.save(); g.translate(x, y); g.scale(s, s);
  g.lineWidth = 16; g.strokeStyle = CREAM; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.stroke(); g.strokeStyle = RED; g.setLineDash([24, 24]); g.stroke(); g.setLineDash([]);
  g.fillStyle = RED; g.beginPath(); g.ellipse(0, 6, 14, 30, 0, 0, 7); g.fill();
  for (const sd of [-1, 1]) { g.beginPath(); g.ellipse(sd * 22, -26, 10, 16, sd * .5, 0, 7); g.fill(); g.strokeStyle = RED; g.lineWidth = 5; g.beginPath(); g.moveTo(sd * 6, -18); g.lineTo(sd * 18, -14); g.stroke(); }
  g.restore();
};

export function buildLobster({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.02, WF = 2.1, WR = -1.7;
  // ---------- cab ----------
  const CC = V(0, .62, 2.15), CW = 2.2, CH = 1.7, CL = 1.8;
  const cabSide = s => paint(512, 384, (g, w, h) => { paintJob(g, w, h, 4 + s); logo(g, w * .5, h * .38, .9); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 115, BLACK); });
  const cabFront = paint(512, 384, (g, w, h) => {
    paintJob(g, w, h, 8); g.fillStyle = '#0d1b24'; g.fillRect(w * .06, h * .08, w * .88, h * .36);
    g.fillStyle = '#c8ccd0'; g.fillRect(w * .22, h * .56, w * .56, h * .28); for (let i = 0; i < 9; i++) { g.fillStyle = '#2a2a30'; g.fillRect(w * .24 + i * w * .06, h * .58, w * .03, h * .24); }
    letter(g, 'BIG CLAW', w / 2, h * .5, 34, CREAM, BLACK);
  });
  const cab = panelBox(CW, CH, CL, [12, 10, 10], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(NAVY, { vc: true }), toon(BLACK, { vc: true }), toon('#fff', { map: cabFront, vc: true }), toon(NAVY, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  // ---------- flatbed: planks, stake rails ----------
  const KC = V(0, -.08, -1.15), KW = 2.3, KH = .36, KL = 4.3;
  const deckT = paint(256, 512, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = ['#8a6a4a', '#7a5a3a', '#94734f'][(x / 32) % 3]; g.fillRect(x, 0, 31, h); g.fillStyle = '#3a2a1a'; g.fillRect(x + 30, 0, 2, h); } for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(30,20,10,.25)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 12); } });
  const bedSide = s => paint(1024, 96, (g, w, h) => { paintJob(g, w, h, 12 + s); letter(g, 'BIG CLAW LOBSTER CO. · EST. 1987 · BAR HARBOR-ISH', w / 2, h * .5, 30, CREAM, null); arch(g, ux(WR, KC.z, KL / 2, s) * w, h * 3.5, 330, BLACK); });
  const bed = panelBox(KW, KH, KL, [12, 4, 20], [toon('#fff', { map: bedSide(1), vc: true }), toon('#fff', { map: bedSide(-1), vc: true }), toon('#fff', { map: deckT, vc: true }), toon(BLACK, { vc: true }), toon(NAVY, { vc: true }), toon(NAVY, { vc: true })]);
  bed.position.copy(KC); v.panel(bed);
  const rails = new THREE.Group(); rails.position.set(0, .1, -1.15);
  for (const s of [-1, 1]) { rails.add(om(new Box(.06, .06, 4.2), toon('#8a6a4a'), s * 1.12, .55, 0, .01)); for (let k = 0; k < 6; k++) rails.add(om(new Box(.08, .6, .08), toon('#6a4a2a'), s * 1.12, .28, -1.9 + k * .76, .01)); }
  part('rails', 'Stake rails', rails, { hp: 22, mass: 18 });
  // ---------- the boat: SECOND CHANCE, white hull, red bottom, a little wheelhouse ----------
  const boat = new THREE.Group(); boat.position.set(0, .34, -1.25);
  const hullShape = new THREE.Shape(); hullShape.moveTo(-.85, -1.75); hullShape.lineTo(.85, -1.75); hullShape.lineTo(.92, .6); hullShape.quadraticCurveTo(.8, 1.5, 0, 2); hullShape.quadraticCurveTo(-.8, 1.5, -.92, .6); hullShape.closePath();
  // the hull is sheet metal like the rest: its long sides are cut into short lengths, so it can fold and tear
  const rim = hullShape.getPoints(6), cut = []; rim.forEach((a, i) => { const b = rim[(i + 1) % rim.length], n = Math.max(1, Math.round(a.distanceTo(b) / .32)); for (let k = 0; k < n; k++) cut.push(a.clone().lerp(b, k / n)); });
  const hullGeo = mergeVertices(new THREE.ExtrudeGeometry(new THREE.Shape(cut), { depth: .95, steps: 4, bevelEnabled: false })).rotateX(Math.PI / 2).translate(0, .95, 0);
  const tin = (geo, mat, x, y, z, line = true) => { const m = deformable(new THREE.Mesh(geo, mat), line); m.position.set(x, y, z); return m; };
  const hullT = paint(512, 128, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, h * .7, w, h * .3); g.fillStyle = '#1c2f55'; g.fillRect(0, h * .62, w, h * .05); for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(120,90,60,.18)'; g.fillRect(Math.random() * w, Math.random() * h * .6, 2, 10 + Math.random() * 20); } });
  hullT.wrapS = THREE.RepeatWrapping; hullT.repeat.set(.25, 1);
  boat.add(tin(hullGeo, toon('#fff', { map: hullT }), 0, 0, 0));
  const transom = paint(512, 192, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h); letter(g, 'SECOND CHANCE', w / 2, h * .38, 50, NAVY, null, { font: 'Georgia, serif' }); g.font = 'italic 700 26px Georgia'; g.fillStyle = RED; g.textAlign = 'center'; g.fillText('Stonington, ME', w / 2, h * .72); });
  boat.add(tin(new THREE.PlaneGeometry(1.66, .62, 6, 3), toon('#fff', { map: transom }), 0, .55, -1.765, false)).children.at(-1).rotation.y = Math.PI;
  const menuSide = s => paint(512, 256, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h);
    menuBoard(g, w * .08, h * .06, w * .84, h * .8, { bg: '#1c2f55', frame: CREAM, frameW: 6, title: 'FROM THE BOAT', titleSize: 26, titleColor: YEL, titleStroke: null, ink: CREAM, dots: '#6a7aa0', itemSize: 18,
      items: [['Lobster Roll', '$28'], ['Chowda (Cup)', '$9'], ['Butter (Cup)', '$2'], ['Steamers', 'MKT'], ['Captain\'s Mood', 'POOR']] }); });
  for (const s of [-1, 1]) { const m = tin(new THREE.PlaneGeometry(1.5, .75, 6, 4), toon('#fff', { map: menuSide(s), side: THREE.DoubleSide }), s * .95, .55, -.2, false); m.rotation.y = s * Math.PI / 2 + s * .02; boat.add(m); }
  const wh = new THREE.Group(); wh.position.set(0, .95, .45);
  const whT = paint(256, 128, (g, w, h) => { g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, w, h); for (let i = 0; i < 3; i++) { g.fillStyle = '#1a2a38'; g.fillRect(16 + i * 80, 20, 64, 54); } g.fillStyle = RED; g.fillRect(0, h - 18, w, 18); });
  wh.add(tin(new Box(1.2, .95, 1, 5, 4, 5), [toon('#fff', { map: whT }), toon('#fff', { map: whT }), toon(CREAM), toon(CREAM), toon('#fff', { map: whT }), toon('#fff', { map: whT })], 0, .47, 0));
  wh.add(om(new Box(1.35, .08, 1.2), toon(NAVY), 0, 1, 0, .015));
  wh.add(om(new Cyl(.02, .012, 1.3, 6), toon('#ddd'), .4, 1.65, -.2, 0), om(new Ball(.07, 8, 6), toon('#c8323a'), .4, 2.3, -.2, 0)); // whip antenna (a crossbar here read as a cross)
  boat.add(wh);
  part('boat', 'Lobster boat', boat, { hp: 90, mass: 60, pivot: V(0, .35, -3.2), swing: { axis: 'x', angle: -.25 } });
  // ---------- traps on the stern and buoys off the rails ----------
  const traps = new THREE.Group(); traps.position.set(0, 1.3, -2.6);
  const wire = new THREE.MeshBasicMaterial({ color: '#3a7a4a', wireframe: true });
  for (const [x, y, z] of [[-.4, 0, 0], [.4, 0, 0], [0, .5, .05]]) { traps.add(om(new Box(.75, .45, .6), wire, x, y, z, 0)); traps.add(om(new Box(.7, .04, .55), toon('#5a4030'), x, y - .2, z, 0)); }
  part('traps', 'Lobster traps', traps, { hp: 18, mass: 12 });
  const buoyT = paint(64, 128, (g, w, h) => { for (let y = 0; y < h; y += 32) { g.fillStyle = (y / 32) % 2 ? RED : YEL; g.fillRect(0, y, w, 32); } });
  for (const s of [-1, 1]) {
    const b = new THREE.Group(); b.position.set(s * 1.2, .55, -1.2);
    for (let k = 0; k < 3; k++) { const bb = om(new THREE.CapsuleGeometry(.11, .28, 4, 10), toon('#fff', { map: buoyT }), 0, -.05 - (k % 2) * .08, -.8 + k * .8, .01); b.add(bb); }
    part(s > 0 ? 'buoysR' : 'buoysL', s > 0 ? 'Right buoys' : 'Left buoys', b, { hp: 10, mass: 4, swing: { axis: 'x', angle: .8 } });
  }
  // ---------- the fiberglass lobster on the cab roof ----------
  const lob = new THREE.Group(); lob.position.set(0, 1.62, 2.05);
  const shell = toon(RED), shellD = toon('#a8261a');
  lob.add(om(new THREE.CapsuleGeometry(.32, .8, 6, 14).rotateX(Math.PI / 2), shell, 0, .3, .1, .03));
  for (let k = 0; k < 4; k++) lob.add(om(new Ball(.3 - k * .045, 12, 8).scale(1, .55, .8), k % 2 ? shell : shellD, 0, .28 - k * .02, -.55 - k * .26, .02)); // tail segments
  lob.add(om(new Cone(.32, .3, 5).rotateX(-Math.PI / 2).scale(1.2, .4, 1), shell, 0, .24, -1.6, .02)); // tail fan
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * .28, .4, .55); arm.rotation.set(-.7, s * .35, 0);
    arm.add(om(new Cyl(.07, .09, .6, 8), shell, 0, .3, 0, .015));
    const claw = om(new Ball(.24, 12, 10).scale(.8, 1.6, .6), shell, 0, .8, 0, .02); arm.add(claw);
    arm.add(om(new Cone(.09, .4, 6), shellD, s * .1, 1.15, 0, .01), om(new Cone(.07, .34, 6), shellD, -s * .1, 1.1, 0, .01));
    lob.add(arm);
    lob.add(om(new Cyl(.012, .012, 1.3, 4).rotateX(-1.1).translate(0, .4, .5), shellD, s * .1, .45, .45, 0)); // antennae
    lob.add(om(new Ball(.06, 8, 6), toon(BLACK), s * .12, .58, .55, 0));
  }
  posts(lob, [[-.2, -.3], [.2, -.3], [-.2, .4], [.2, .4]], .25, toon('#555'));
  part('lobster', 'Fiberglass lobster', lob, { hp: 40, mass: 30, pivot: V(0, 1.62, 1.3), swing: { axis: 'x', angle: -.4 } });

  windshield(v, 1.98, .62, V(0, 1.15, 3.06), -.08);
  doors(v, { x: 1.105, y: .55, z: 2.25, len: .9, h: 1.2, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .34, decal: (g, w, h) => logo(g, w / 2, h * .7, .45) }) });
  bumpers(v, 3.15, -3.35, -.3, 2.4, chrome(), .28);
  headlights(v, .78, .1, 3.07, { spots, r: .15 });
  taillights(v, 1.08, -.05, -3.36, .2, .25, true);
  mirrors(v, 1.25, 1.05, 2.85);
  plate(v, 'LBSTR 1', -3.38, -.15, { ink: NAVY, state: 'VACATIONLAND' });
  flaps(v, 1.0, -.6, -2.5, (g, w, h) => { g.fillStyle = RED; g.beginPath(); g.ellipse(w / 2, h / 2, w * .2, h * .3, 0, 0, 7); g.fill(); });
  exhaust(v, 1.2, 1.15, 1.2, 1.5, 'Exhaust stack');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .48, .4, { style: 'steel', rim: CREAM });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, 1.5, 0);
  const mounts = { roofA: { pos: V(.75, 1.48, 2.6) }, roofB: { pos: V(-.75, 1.48, 2.6) }, front: { pos: V(0, -.1, 3.4) }, rear: { pos: V(0, .5, -3.3), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.5, 2), fireAt: V(0, .3, 2.8),
    physics: { boxes: [[CW / 2, CH / 2, CL / 2, CC], [KW / 2, .75, KL / 2, V(0, .4, -1.15)]], mass: 1200, wheelRadius: .48 } };
}
