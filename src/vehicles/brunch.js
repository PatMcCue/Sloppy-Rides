// THE LAST BRUNCH: a 1974 landau hearse turned waffle truck by a retired funeral director. Gloss black,
// gold-leaf script, chrome landau bars, lace in the back windows, a wreath on the grille, a candelabra on
// the dash, and on the roof a waffle the size of a coffin lid with a butter pat and a syrup drip.
import * as THREE from 'three';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const BLK = '#141218', GOLD = '#d8b04a', PLUM = '#4a1a3a', CREAM = '#f4ecd8', WAF = '#d8962a', SYRUP = '#7a3a0a';
function paintJob(g, w, h, seed) { livery(g, w, h, { base: BLK, seed, grime: .35, stripes: [[GOLD, .64, .012], [GOLD, .67, .004]] }); }
const lace = (g, x, y, w, h) => { // lace curtains: scallops and little holes
  g.fillStyle = '#1a1820'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(240,236,226,.85)';
  for (const sx of [x, x + w / 2]) { g.beginPath(); g.moveTo(sx, y); g.lineTo(sx + w / 2, y); g.lineTo(sx + w / 2, y + h * .2); for (let k = 0; k <= 8; k++) g.quadraticCurveTo(sx + w / 2 - (k + .5) * w / 16, y + h * (.6 + (k % 2) * .25), sx + w / 2 - (k + 1) * w / 16, y + h * .6); g.lineTo(sx, y); g.fill(); }
  g.fillStyle = '#1a1820'; for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(x + Math.random() * w, y + Math.random() * h * .5, 2, 0, 7); g.fill(); }
};
const landau = (g, x, y, s, flip) => { g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.strokeStyle = '#e8e8ec'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(-60, 30); g.bezierCurveTo(-20, 30, -30, -30, 20, -30); g.bezierCurveTo(50, -30, 50, 0, 70, 0); g.stroke(); g.restore(); };

export function buildBrunch({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = .98, WF = 2.05, WR = -1.85;
  // ---------- lower body: one long low slab, hood to tail ----------
  const LC = V(0, .22, 0), LW = 2.06, LH = .82, LL = 6.0;
  const lowSide = s => paint(1024, 192, (g, w, h) => { paintJob(g, w, h, 3 + s); const lx = ux(-.75, LC.z, LL / 2, s) * w; letter(g, 'The Last Brunch', lx, h * .42, 54, GOLD, null, { font: 'Georgia, serif', weight: 900, shadow: 'rgba(0,0,0,.6)' });
    g.font = 'italic 700 20px Georgia'; g.fillStyle = GOLD; g.textAlign = 'center'; g.fillText('Brunch is dead. Long live brunch.', lx, h * .74);
    arch(g, ux(WF, LC.z, LL / 2, s) * w, h, 90, '#333'); arch(g, ux(WR, LC.z, LL / 2, s) * w, h, 90, '#333'); });
  const nose = paint(512, 192, (g, w, h) => { paintJob(g, w, h, 7); g.fillStyle = '#d8dce2'; g.fillRect(w * .18, h * .1, w * .64, h * .62); for (let i = 0; i < 12; i++) { g.fillStyle = '#2a2a30'; g.fillRect(w * .2 + i * w * .05, h * .14, w * .025, h * .54); } });
  const tailT = paint(512, 192, (g, w, h) => { paintJob(g, w, h, 9); letter(g, "SERVING 'TIL THE END", w / 2, h * .4, 34, GOLD, null, { font: 'Georgia, serif' }); });
  const low = panelBox(LW, LH, LL, [10, 6, 26], [toon('#fff', { map: lowSide(1), vc: true }), toon('#fff', { map: lowSide(-1), vc: true }), toon(BLK, { vc: true }), toon(BLK, { vc: true }), toon('#fff', { map: nose, vc: true }), toon('#fff', { map: tailT, vc: true })]);
  low.position.copy(LC); v.panel(low);
  // ---------- the long greenhouse: driver's glass up front, lace and landau bars at the back ----------
  const UC = V(0, 1.03, -.55), UW = 1.84, UH = .8, UL = 4.3;
  const upSide = s => paint(1024, 192, (g, w, h) => { g.fillStyle = BLK; g.fillRect(0, 0, w, h);
    const fx = s > 0 ? w * .72 : w * .02; g.fillStyle = '#16222c'; g.fillRect(fx, h * .1, w * .26, h * .78); // the front door glass
    lace(g, s > 0 ? w * .38 : w * .3, h * .12, w * .3, h * .74); // the back windows, lace drawn
    landau(g, s > 0 ? w * .18 : w * .82, h * .5, 1, s < 0); // the S-bar on the blind quarter
  });
  const upBack = paint(512, 192, (g, w, h) => { g.fillStyle = BLK; g.fillRect(0, 0, w, h); lace(g, w * .15, h * .1, w * .7, h * .78); });
  const upFront = paint(512, 192, (g, w, h) => { g.fillStyle = '#16222c'; g.fillRect(0, 0, w, h); });
  const up = panelBox(UW, UH, UL, [10, 6, 20], [toon('#fff', { map: upSide(1), vc: true }), toon('#fff', { map: upSide(-1), vc: true }), toon('#221e26', { vc: true }), toon(BLK, { vc: true }), toon('#fff', { map: upFront, vc: true }), toon('#fff', { map: upBack, vc: true })]);
  up.position.copy(UC); v.panel(up);
  // the menu, gold on black, on a sandwich board strapped to the back door
  const mb = new THREE.Group(); mb.position.set(0, .3, -3.05);
  const mt = paint(512, 384, (g, w, h) => { menuBoard(g, 0, 0, w, h, { bg: '#1a1416', frame: GOLD, frameW: 10, title: 'TODAY\'S SERVICE', titleSize: 30, titleColor: GOLD, titleStroke: null, ink: CREAM, dots: '#6a5a4a', itemSize: 22,
    items: [['Belgian Waffle', '$9'], ['Chicken & Waffles', '$13'], ['The Mourning After', '$8'], ['Eternal Rest (Mimosa)', '$7'], ['Final Wishes', 'ASK']] }); });
  mb.add(om(new THREE.PlaneGeometry(1.2, .9), toon('#fff', { map: mt }), 0, 0, -.02, 0)); mb.children[0].rotation.y = Math.PI;
  part('menu', 'Sandwich board', mb, { hp: 8, mass: 4, swing: { axis: 'x', angle: .7 } });
  // ---------- the waffle on the roof ----------
  const wf = new THREE.Group(); wf.position.set(0, 1.45, -.9);
  const grid = paint(256, 256, (g, w, h) => { g.fillStyle = WAF; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) for (let k = 0; k < 6; k++) { g.fillStyle = '#a8681a'; g.fillRect(8 + i * 41, 8 + k * 41, 32, 32); g.fillStyle = 'rgba(255,220,150,.35)'; g.fillRect(8 + i * 41, 8 + k * 41, 32, 6); } g.fillStyle = 'rgba(122,58,10,.75)'; g.beginPath(); g.ellipse(w * .55, h * .5, 80, 60, .5, 0, 7); g.fill(); }); // syrup pooled in the middle
  wf.add(om(new THREE.BoxGeometry(1.7, .28, 1.7), [toon(WAF), toon(WAF), toon('#fff', { map: grid }), toon(WAF), toon(WAF), toon(WAF)], 0, .16, 0, .03));
  wf.add(om(new THREE.BoxGeometry(.34, .14, .28), toon('#ffe89a'), .15, .37, .05, .015)); // butter pat
  const drip = []; for (let k = 0; k <= 10; k++) drip.push(V(.86, .3 - k * .06, -.3 + Math.sin(k) * .04));
  wf.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(drip), 20, .05, 6), toon(SYRUP)));
  wf.add(om(new THREE.SphereGeometry(.08, 8, 6), toon(SYRUP), .86, -.32, -.3, 0));
  posts(wf, [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]], .1, chrome());
  part('waffle', 'Giant waffle', wf, { hp: 30, mass: 18, pivot: V(0, 1.45, -1.8), swing: { axis: 'x', angle: -.3 } });
  // ---------- the wreath on the grille, the hood ornament, the candelabra on the dash ----------
  const wr = new THREE.Group(); wr.position.set(0, .3, 3.04);
  wr.add(om(new THREE.TorusGeometry(.3, .08, 8, 18), toon('#2a5a2a'), 0, 0, 0, .01));
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; wr.add(om(new THREE.SphereGeometry(.05, 6, 4), toon(k % 2 ? '#f4ecd8' : '#c41a3a'), Math.cos(a) * .3, Math.sin(a) * .3, .06, 0)); }
  wr.add(om(new THREE.BoxGeometry(.18, .3, .02), toon(PLUM), 0, -.36, .02, 0)); // ribbon
  part('wreath', 'Wreath', wr, { hp: 6, mass: 2, swing: { axis: 'x', angle: .6 } });
  const orn = new THREE.Group(); orn.position.set(0, .66, 2.7);
  orn.add(om(new THREE.ConeGeometry(.06, .2, 6), chrome(), 0, .1, 0, 0), om(new THREE.TorusGeometry(.08, .02, 6, 12), chrome(), 0, .25, 0, 0));
  part('ornament', 'Hood ornament', orn, { hp: 4, mass: 1 });
  const cand = new THREE.Group(); cand.position.set(-.4, 1.0, 1.3);
  const brass = new THREE.MeshStandardMaterial({ color: GOLD, metalness: .9, roughness: .3 }), flame = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb84a').multiplyScalar(3) });
  cand.add(om(new THREE.CylinderGeometry(.02, .06, .3, 8), brass, 0, .15, 0, 0), om(new THREE.BoxGeometry(.4, .02, .02), brass, 0, .3, 0, 0));
  for (const x of [-.2, 0, .2]) cand.add(om(new THREE.CylinderGeometry(.02, .02, .14, 6), toon(CREAM), x, .38, 0, 0), om(new THREE.SphereGeometry(.025, 6, 4), flame, x, .47, 0, 0));
  part('candelabra', 'Candelabra', cand, { hp: 5, mass: 2 });

  windshield(v, 1.74, .58, V(0, 1.06, 1.68), -.22);
  doors(v, { x: 1.04, y: .45, z: 1.0, len: .95, h: 1.1, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .42, decal: (g, w, h) => { g.font = 'italic 900 26px Georgia'; g.fillStyle = GOLD; g.textAlign = 'center'; g.fillText('M. Graves & Sons', w / 2, h * .78); } }) });
  bumpers(v, 3.1, -3.1, -.12, 2.2, chrome(), .26);
  headlights(v, .72, .2, 3.02, { spots, r: .14, square: true });
  taillights(v, .9, .3, -3.02, .14, .4);
  mirrors(v, 1.12, .95, 1.6);
  plate(v, 'RIP BRNCH', -3.04, .0, { ink: PLUM, state: 'EST. 1974' });
  flaps(v, .98, -.42, -2.4, (g, w, h) => { g.fillStyle = GOLD; g.font = '900 40px Georgia'; g.textAlign = 'center'; g.fillText('†', w / 2, h * .5); });
  exhaust(v, .8, -.2, -2.9, .6, 'Tailpipe');
  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .44, .34, { style: 'steel', rim: '#e8e8ec' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, .6, 0);
  const mounts = { roofA: { pos: V(.6, 1.45, .6) }, roofB: { pos: V(-.6, 1.45, .6) }, front: { pos: V(0, -.05, 3.25) }, rear: { pos: V(0, .65, -3.15), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.45, -.9), fireAt: V(0, .3, 2.9),
    physics: { boxes: [[LW / 2, LH / 2, LL / 2, LC], [UW / 2, UH / 2, UL / 2, UC]], mass: 1050, wheelRadius: .44 } };
}
