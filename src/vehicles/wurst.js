// WURST CASE SCENARIO: a 1974 pumper truck bought at county auction by the volunteer firefighter
// who used to drive it. Gold-leaf lettering, chrome bell, a light bar, a ladder on the roof, and on the
// ladder a bratwurst the size of a canoe. The hose reel now dispenses mustard. Heavy, long, mean.
import * as THREE from 'three';
import { V, vehicle, livery, letter, arcText, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const RED = '#b81d18', GOLD = '#e8b84a', WHITE = '#f4efe4', BLACK = '#1c1c1c', MUSTARD = '#e8b020';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: RED, seed, grime: .9, stripes: [[WHITE, .6, .05], [GOLD, .665, .012], [GOLD, .585, .012]] });
}
// a Maltese-cross style badge, with a sausage across it
const badge = (g, x, y, s) => {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = GOLD; for (let k = 0; k < 4; k++) { g.save(); g.rotate(k * Math.PI / 2); g.beginPath(); g.moveTo(-26, -30); g.lineTo(26, -30); g.lineTo(46, -100); g.lineTo(-46, -100); g.fill(); g.restore(); }
  g.beginPath(); g.arc(0, 0, 52, 0, 7); g.fill(); g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 44, 0, 7); g.fill();
  arcText(g, 'ENGINE CO. 9', 0, 0, 33, 13, GOLD, null, -Math.PI / 2, 'Rubik, Arial');
  g.fillStyle = '#9a4a2a'; g.beginPath(); g.ellipse(0, 6, 34, 11, -.2, 0, 7); g.fill(); g.strokeStyle = MUSTARD; g.lineWidth = 3; g.beginPath(); for (let x = -26; x <= 26; x += 4) g.lineTo(x, 4 + Math.sin(x * .5) * 3 - x * .2); g.stroke();
  g.restore();
};

export function buildWurst({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.08, WF = 2.2, WR = -1.75;
  // ---------- cab (crew cab, cab-forward) and the compartment body behind it ----------
  const CC = V(0, .58, 2.15), CW = 2.34, CH = 1.75, CL = 1.9;
  const cabSide = s => paint(512, 384, (g, w, h) => { paintJob(g, w, h, 3 + s); badge(g, w * .5, h * .42, .55); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 120, BLACK); });
  const cabFront = paint(512, 384, (g, w, h) => {
    paintJob(g, w, h, 9); g.fillStyle = '#0d1b24'; g.fillRect(w * .05, h * .08, w * .9, h * .36);
    g.fillStyle = '#222'; g.fillRect(w * .26, h * .58, w * .48, h * .26); for (let i = 0; i < 7; i++) { g.fillStyle = '#c8ccd0'; g.fillRect(w * .27, h * (.6 + i * .033), w * .46, h * .014); }
    letter(g, 'WURST', w / 2, h * .5, 40, GOLD, BLACK);
  });
  const cab = panelBox(CW, CH, CL, [12, 10, 10], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(WHITE, { vc: true }), toon(BLACK, { vc: true }), toon('#fff', { map: cabFront, vc: true }), toon(RED, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  const KC = V(0, .5, -1.0), KW = 2.34, KH = 1.6, KL = 4.4;
  const side = s => paint(1024, 384, (g, w, h) => {
    paintJob(g, w, h, 11 + s);
    // roll-up compartment doors
    for (let k = 0; k < 4; k++) { const x0 = w * (.03 + k * .245), ww = w * .22; g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x0 - 3, h * .06, ww + 6, h * .5); g.fillStyle = '#c8ccd0'; g.fillRect(x0, h * .08, ww, h * .46); for (let y = h * .1; y < h * .54; y += 10) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x0, y, ww, 2); } }
    letter(g, 'WURST CASE', w * .38, h * .18, 64, GOLD, BLACK, { font: 'Georgia, serif', weight: 900, shadow: 'rgba(0,0,0,.4)' });
    letter(g, 'SCENARIO', w * .38, h * .38, 70, GOLD, BLACK, { font: 'Georgia, serif', weight: 900, shadow: 'rgba(0,0,0,.4)' });
    if (s < 0) menuBoard(g, w * .72, h * .07, w * .25, h * .48, { bg: '#1c1c1c', frame: GOLD, frameW: 8, title: 'GRILL', titleSize: 26, titleColor: MUSTARD, titleStroke: null, ink: WHITE, dots: '#666', itemSize: 17,
      items: [['Bratwurst', '$7'], ['Currywurst', '$8'], ['Knackwurst', '$7'], ['Pretzel (Head-Size)', '$9'], ['Fire Sale', 'ALL OF IT']] });
    else { g.font = 'italic 700 22px Georgia, serif'; g.fillStyle = GOLD; g.textAlign = 'center'; g.fillText('Engine Co. No. 9 · Retired 2011 · Unretired 2012', w * .84, h * .3); }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 120, BLACK);
  });
  const back = paint(512, 384, (g, w, h) => {
    paintJob(g, w, h, 17); g.fillStyle = '#c8ccd0'; g.fillRect(w * .1, h * .08, w * .8, h * .44);
    letter(g, 'KEEP BACK 500 FT', w / 2, h * .18, 34, RED, null); letter(g, 'HOT LINKS', w / 2, h * .34, 46, BLACK, MUSTARD);
    for (let k = 0; k < 10; k++) { g.fillStyle = k % 2 ? '#e8b020' : '#1c1c1c'; g.beginPath(); g.moveTo(k * w / 10, h * .9); g.lineTo((k + 1) * w / 10, h * .9); g.lineTo(k * w / 10 + 30, h); g.lineTo(k * w / 10 - 10, h); g.fill(); } // chevrons
  });
  const box = panelBox(KW, KH, KL, [12, 10, 20], [toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#5a5a60', { vc: true }), toon(BLACK, { vc: true }), toon(RED, { vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);

  windshield(v, 2.1, .62, V(0, 1.18, 3.11), -.06);
  doors(v, { x: 1.185, y: .55, z: 2.45, len: .8, h: 1.25, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .34, decal: (g, w, h) => badge(g, w / 2, h * .68, .3) }) });
  bumpers(v, 3.3, -3.28, -.3, 2.5, chrome(), .32);
  headlights(v, .82, .08, 3.12, { spots, r: .16 });
  taillights(v, 1.05, .25, -3.22, .22, .3);
  mirrors(v, 1.3, 1.1, 2.9);
  plate(v, 'ENG 9', -3.24, -.1, { ink: RED, state: 'MUNICIPAL (FORMER)' });
  flaps(v, 1.05, -.6, -2.6, (g, w, h) => { g.fillStyle = GOLD; g.fillRect(w * .2, h * .3, w * .6, h * .1); });
  exhaust(v, 1.25, 1.2, 1.0, 1.6, 'Grill stack');

  // light bar: red and white, really lights up
  const bar = new THREE.Group(); bar.position.set(0, 1.5, 2.6);
  bar.add(om(new THREE.BoxGeometry(1.9, .14, .3), toon('#222')));
  const lr = new THREE.MeshStandardMaterial({ color: '#ff2a1a', emissive: '#ff1a0a', emissiveIntensity: 2.6 }), lw = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#fff4e0', emissiveIntensity: 2 });
  for (let k = 0; k < 6; k++) bar.add(om(new THREE.BoxGeometry(.28, .16, .26), k === 2 || k === 3 ? lw : lr, -.75 + k * .3, .1, 0, 0));
  part('lightbar', 'Light bar', bar, { hp: 14, mass: 6, glass: true });
  // brass bell on the front
  const bell = new THREE.Group(); bell.position.set(.7, .6, 3.2);
  const brass = new THREE.MeshStandardMaterial({ color: '#d8a83a', metalness: .9, roughness: .3 });
  bell.add(om(new THREE.CylinderGeometry(.08, .2, .28, 16, 1, true), brass, 0, 0, 0, .01)); bell.add(om(new THREE.TorusGeometry(.2, .02, 6, 16).rotateX(Math.PI / 2), brass, 0, -.14, 0, 0));
  bell.add(om(new THREE.BoxGeometry(.05, .3, .05), brass, 0, .2, 0, 0));
  part('bell', 'Brass bell', bell, { hp: 10, mass: 6, swing: { axis: 'x', angle: .9 } });
  // ladder along the roof, with the bratwurst strapped to it
  const rack = new THREE.Group(); rack.position.set(0, 1.45, -.9);
  const al = toon('#c8ccd0');
  for (const s of [-.5, .5]) rack.add(om(new THREE.BoxGeometry(.08, .1, 5.2), al, s, 0, 0, .01));
  for (let k = 0; k < 13; k++) rack.add(om(new THREE.BoxGeometry(1, .05, .05), al, 0, 0, -2.4 + k * .4, 0));
  const skin = paint(512, 128, (g, w, h) => { g.fillStyle = '#9a4a2a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(60,20,10,${.3 + Math.random() * .3})`; g.lineWidth = 3 + Math.random() * 3; const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 30, h); g.stroke(); } for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,200,150,.18)'; g.fillRect(Math.random() * w, Math.random() * h, 8, 2); } });
  const brat = om(new THREE.CapsuleGeometry(.48, 3.6, 8, 18).rotateX(Math.PI / 2), toon('#fff', { map: skin }), 0, .55, 0, .03); rack.add(brat);
  // a mustard zigzag along the top
  const zz = []; for (let k = 0; k <= 24; k++) zz.push(V(Math.sin(k * 1.3) * .22, 1.02, -1.9 + k * .16));
  rack.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zz), 80, .05, 6), toon(MUSTARD)));
  for (const z of [-1.3, 1.3]) rack.add(om(new THREE.TorusGeometry(.52, .04, 6, 20).rotateY(Math.PI / 2), toon(BLACK), 0, .55, z, 0)); // straps
  posts(rack, [[-.5, -2.2], [.5, -2.2], [-.5, 2.2], [.5, 2.2]], .35, toon('#555'));
  part('brat', 'Giant bratwurst', rack, { hp: 70, mass: 70, pivot: V(0, 1.1, -.9), swing: { axis: 'x', angle: -.3 } });
  // hose reel (mustard now) on the side
  const reel = new THREE.Group(); reel.position.set(-1.22, .55, -2.4);
  reel.add(om(new THREE.CylinderGeometry(.42, .42, .08, 20).rotateZ(Math.PI / 2), toon('#c8ccd0'), .1, 0, 0, .01)); reel.add(om(new THREE.CylinderGeometry(.42, .42, .08, 20).rotateZ(Math.PI / 2), toon('#c8ccd0'), -.2, 0, 0, .01));
  reel.add(om(new THREE.CylinderGeometry(.34, .34, .26, 20).rotateZ(Math.PI / 2), toon(MUSTARD), -.05, 0, 0, .01));
  part('reel', 'Mustard reel', reel, { hp: 20, mass: 14 });
  // propane for the grill
  const tank = new THREE.Group(); tank.position.set(1.24, .05, -2.5);
  tank.add(om(new THREE.CapsuleGeometry(.18, .5, 6, 14).rotateX(Math.PI / 2), toon('#f4f1ea'))); tank.add(om(new THREE.TorusGeometry(.19, .02, 6, 20), toon(RED), 0, 0, .2, 0));
  part('propaneL', 'Propane tank', tank, { hp: 25, mass: 20, explosive: true });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .5, .4, { style: 'steel', rim: '#e8e2cc' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, 1.6, 0);
  const mounts = { roofA: { pos: V(.7, 1.48, 2.2) }, roofB: { pos: V(-.7, 1.48, 2.2) }, front: { pos: V(0, -.1, 3.5) }, rear: { pos: V(0, 1.32, -3.0), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.4, -1), fireAt: V(0, .3, 2.8),
    physics: { boxes: [[CW / 2, CH / 2, CL / 2, CC], [KW / 2, KH / 2, KL / 2, KC]], mass: 1250, wheelRadius: .5 } };
}
