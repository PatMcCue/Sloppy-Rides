// THE HEALTH INSPECTOR: the tournament's final boss. A county-white step van with an armored push bar,
// a rubber stamp the size of a hay bale bolted to the front ("CLOSED"), a clipboard on the roof with this
// week's letter grade, a meat-thermometer antenna, and a violations board where the menu should be.
// He is not here to eat.
import * as THREE from 'three';
import { V, vehicle, livery, letter, arcText, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const WHITE = '#efede4', NAVY = '#1d2f5a', GOLD = '#d8b04a', RED = '#c42a1c', BLACK = '#1a1a1c', AMBER = '#ffb020';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: WHITE, seed, grime: .55, stripes: [[NAVY, .7, .09], [GOLD, .8, .015]] });
}
// the county seal: a gold ring, a fork and a knife crossed under a magnifying glass
const seal = (g, x, y, s) => {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = GOLD; g.beginPath(); g.arc(0, 0, 70, 0, 7); g.fill(); g.fillStyle = NAVY; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill();
  arcText(g, 'COUNTY · DEPT · OF · HEALTH', 0, 0, 47, 13, GOLD, null, -Math.PI / 2, 'Rubik, Arial');
  g.strokeStyle = WHITE; g.lineWidth = 6; g.beginPath(); g.moveTo(-22, 24); g.lineTo(18, -18); g.moveTo(22, 24); g.lineTo(-18, -18); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.arc(4, -6, 14, 0, 7); g.stroke(); g.beginPath(); g.moveTo(14, 4); g.lineTo(26, 16); g.stroke();
  g.restore();
};

export function buildInspector({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.12, WF = 2.05, WR = -1.9;
  // ---------- the step-van body, one tall box with a sloped nose ----------
  const KC = V(0, .78, -.35), KW = 2.44, KH = 2.3, KL = 5.6;
  const side = s => paint(1024, 448, (g, w, h) => {
    paintJob(g, w, h, 21 + s);
    seal(g, w * (s > 0 ? .2 : .8), h * .34, .95);
    const tx = s > 0 ? .58 : .42;
    letter(g, 'MOBILE INSPECTION', w * tx, h * .2, 46, NAVY, null, { font: 'Rubik, Arial', weight: 800 });
    letter(g, 'UNIT 1', w * tx, h * .38, 64, NAVY, GOLD, { sw: .06 });
    g.font = 'italic 700 24px Georgia, serif'; g.fillStyle = '#4a5468'; g.textAlign = 'center'; g.fillText('“We’ll be the judge of that.”', w * tx, h * .53);
    if (s < 0) menuBoard(g, w * .03, h * .08, w * .22, h * .5, { bg: '#f6f1e2', frame: NAVY, frameW: 7, title: 'VIOLATIONS', titleSize: 22, titleColor: RED, titleStroke: null, ink: BLACK, dots: '#999', itemSize: 15,
      items: [['No Hairnet', '$500'], ['Temp. Log', '$750'], ['Expired Permit', '$1,200'], ['Fun', '$2,000'], ['Rodent', 'CLOSED']] });
    else { g.fillStyle = 'rgba(29,47,90,.08)'; for (let k = 0; k < 6; k++) g.fillRect(w * .78, h * (.1 + k * .08), w * .18, 3); }
    for (const [x, c] of [[.04, RED], [.96, RED]]) { g.fillStyle = c; g.fillRect(w * x - 6, h * .7, 12, h * .09); }
    arch(g, ux(WF, KC.z, KL / 2, s) * w, h, 118, BLACK); arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 118, BLACK);
  });
  const front = paint(512, 448, (g, w, h) => {
    paintJob(g, w, h, 29); g.fillStyle = '#0d1b24'; g.fillRect(w * .06, h * .06, w * .88, h * .34);
    g.fillStyle = '#26282c'; g.fillRect(w * .2, h * .56, w * .6, h * .2); for (let i = 0; i < 6; i++) { g.fillStyle = '#c8ccd0'; g.fillRect(w * .21, h * (.58 + i * .03), w * .58, h * .012); }
    letter(g, 'HEALTH', w / 2, h * .48, 40, NAVY, null);
  });
  const back = paint(512, 448, (g, w, h) => {
    paintJob(g, w, h, 33); g.fillStyle = '#d8d4c8'; g.fillRect(w * .08, h * .06, w * .84, h * .56); g.fillStyle = '#b8b4a8'; g.fillRect(w * .49, h * .06, w * .02, h * .56);
    letter(g, 'THIS VEHICLE', w / 2, h * .16, 30, NAVY, null); letter(g, 'STOPS AT ALL', w / 2, h * .28, 30, NAVY, null); letter(g, 'FOOD TRUCKS', w / 2, h * .42, 40, RED, null);
    g.font = '700 18px Rubik, Arial'; g.fillStyle = '#4a5468'; g.textAlign = 'center'; g.fillText('How’s my inspecting? Don’t call.', w / 2, h * .56);
    for (let k = 0; k < 10; k++) { g.fillStyle = k % 2 ? AMBER : BLACK; g.beginPath(); g.moveTo(k * w / 10, h * .9); g.lineTo((k + 1) * w / 10, h * .9); g.lineTo(k * w / 10 + 30, h); g.lineTo(k * w / 10 - 10, h); g.fill(); }
  });
  const box = panelBox(KW, KH, KL, [12, 12, 22], [toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon(WHITE, { vc: true }), toon(BLACK, { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // armor plates bolted along the flanks, because a man who closes food trucks for a living has enemies
  const plateM = toon('#7a7e86');
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const p = new THREE.Group(); p.position.set(s * 1.25, .05, -1.9 + k * 1.55);
    p.add(om(new THREE.BoxGeometry(.06, .55, 1.35), plateM, 0, 0, 0, .015));
    for (const [dy, dz] of [[-.2, -.55], [.2, -.55], [-.2, .55], [.2, .55]]) p.add(om(new THREE.SphereGeometry(.035, 6, 4), chrome(), s * .04, dy, dz, 0));
    part(`armor${s > 0 ? 'R' : 'L'}${k}`, `Armor plate ${s > 0 ? 'R' : 'L'}${k + 1}`, p, { hp: 40, mass: 30, swing: { axis: 'z', angle: s * .6 }, pivot: V(s * 1.25, .33, -1.9 + k * 1.55) });
  }

  windshield(v, 2.2, .8, V(0, 1.45, 2.38), -.12);
  doors(v, { x: 1.23, y: .75, z: 1.7, len: .9, h: 1.6, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .36, decal: (g, w, h) => seal(g, w / 2, h * .66, .45) }) });
  bumpers(v, 2.55, -3.2, -.2, 2.5, toon('#3a3c40'), .4);
  headlights(v, .86, .18, 2.46, { spots, r: .15, square: true });
  taillights(v, 1.1, .3, -3.16, .22, .34);
  mirrors(v, 1.36, 1.2, 2.2);
  plate(v, 'GRADE C', -3.18, -.05, { ink: NAVY, state: 'COUNTY · OFFICIAL USE' });
  flaps(v, 1.08, -.55, -2.7, (g, w, h) => { letter(g, 'C', w / 2, h * .45, 60, NAVY, null); });
  exhaust(v, -1.28, 1.6, -2.6, 1.6, 'Exhaust stack');

  // ---------- the stamp: a giant rubber stamp on the push bar. CLOSED, backwards, as stamps are ----------
  const stamp = new THREE.Group(); stamp.position.set(0, .2, 3.05);
  const wood = toon('#8a5a34'), rubber = toon('#b8261c');
  stamp.add(om(new THREE.BoxGeometry(2.2, .9, .3), wood, 0, 0, 0, .025));
  const face = paint(512, 192, (g, w, h) => { g.fillStyle = '#b8261c'; g.fillRect(0, 0, w, h); g.save(); g.translate(w, 0); g.scale(-1, 1); letter(g, 'CLOSED', w / 2, h / 2, 120, '#6a0e08', null); g.restore(); });
  stamp.add(om(new THREE.BoxGeometry(2.3, 1, .14), [rubber, rubber, rubber, rubber, toon('#fff', { map: face }), rubber], 0, 0, .2, .02));
  stamp.add(om(new THREE.CylinderGeometry(.16, .2, .7, 10).rotateX(Math.PI / 2), wood, 0, .1, -.45, .02)); // the handle, pointing at the van
  stamp.add(om(new THREE.SphereGeometry(.3, 12, 10), wood, 0, .1, -.85, .02));
  for (const x of [-.8, .8]) stamp.add(om(new THREE.BoxGeometry(.12, .12, .7), toon('#3a3c40'), x, -.25, -.4, .015));
  part('stamp', 'Giant rubber stamp', stamp, { hp: 90, mass: 60, pivot: V(0, .2, 2.7), swing: { axis: 'x', angle: .35 } });

  // ---------- roof: light bar (amber and county blue), the clipboard, the thermometer antenna ----------
  const bar = new THREE.Group(); bar.position.set(0, 2.02, 1.7);
  bar.add(om(new THREE.BoxGeometry(2, .14, .32), toon('#222')));
  const la = new THREE.MeshStandardMaterial({ color: AMBER, emissive: '#ff9a00', emissiveIntensity: 2.4 }), lb = new THREE.MeshStandardMaterial({ color: '#3a6aff', emissive: '#2a5aff', emissiveIntensity: 2.6 });
  for (let k = 0; k < 6; k++) bar.add(om(new THREE.BoxGeometry(.28, .16, .28), k % 2 ? la : lb, -.8 + k * .32, .1, 0, 0));
  part('lightbar', 'Light bar', bar, { hp: 14, mass: 6, glass: true });
  const clip = new THREE.Group(); clip.position.set(0, 2.05, -.6);
  const sheet = paint(384, 512, (g, w, h) => {
    g.fillStyle = '#a8743a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fbf8ee'; g.fillRect(w * .08, h * .1, w * .84, h * .84);
    g.fillStyle = '#c8ccd0'; g.fillRect(w * .3, h * .02, w * .4, h * .1);
    letter(g, 'FOOD SAFETY', w / 2, h * .2, 30, NAVY, null, { font: 'Rubik, Arial', weight: 800 }); letter(g, 'GRADE', w / 2, h * .28, 26, NAVY, null, { font: 'Rubik, Arial', weight: 800 });
    g.strokeStyle = NAVY; g.lineWidth = 10; g.beginPath(); g.arc(w / 2, h * .56, w * .27, 0, 7); g.stroke();
    letter(g, 'C', w / 2, h * .57, 190, NAVY, null);
    g.font = '600 20px Rubik, Arial'; g.fillStyle = '#6a7080'; g.textAlign = 'center'; g.fillText('(this is his own grade)', w / 2, h * .87);
  });
  clip.add(om(new THREE.BoxGeometry(1.5, 2, .08), [toon('#a8743a'), toon('#a8743a'), toon('#a8743a'), toon('#a8743a'), toon('#fff', { map: sheet }), toon('#fff', { map: sheet })], 0, 1.05, 0, .03));
  clip.rotation.y = Math.PI / 2;
  posts(clip, [[0, -.4], [0, .4]], .3, toon('#555'));
  part('clipboard', 'Clipboard sign', clip, { hp: 30, mass: 12, pivot: V(0, 2.05, -.6), swing: { axis: 'z', angle: .5 } });
  // meat thermometer as a radio antenna
  const therm = new THREE.Group(); therm.position.set(-.9, 2.05, -2.3);
  therm.add(om(new THREE.CylinderGeometry(.03, .015, 2.2, 6), chrome(), 0, 1.1, 0, 0));
  const dial = paint(128, 128, (g, w, h) => { g.fillStyle = '#f4f1ea'; g.beginPath(); g.arc(w / 2, h / 2, 60, 0, 7); g.fill(); g.strokeStyle = '#333'; g.lineWidth = 4; g.stroke(); g.fillStyle = RED; g.fillRect(w * .2, h * .46, w * .45, 8); letter(g, '165°', w / 2, h * .72, 20, '#333', null, { font: 'Rubik, Arial', weight: 700 }); });
  therm.add(om(new THREE.CylinderGeometry(.24, .24, .08, 18).rotateX(Math.PI / 2), [chrome(), toon('#fff', { map: dial }), toon('#fff', { map: dial })], 0, 2.3, 0, .015));
  part('therm', 'Thermometer antenna', therm, { hp: 10, mass: 3, swing: { axis: 'x', angle: .8 } });
  // a rack of traffic cones on the back, for closing things
  const cones = new THREE.Group(); cones.position.set(.7, 2.05, -2.6);
  const coneM = toon('#ff6a1a');
  for (let k = 0; k < 3; k++) { cones.add(om(new THREE.ConeGeometry(.22, .6, 10), coneM, -k * .4, .3, 0, .015)); cones.add(om(new THREE.CylinderGeometry(.21, .21, .08, 10), toon('#f4f1ea'), -k * .4, .28, 0, 0)); }
  part('cones', 'Cone rack', cones, { hp: 12, mass: 6 });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .55, .44, { style: 'steel', rim: '#c8ccd0' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, 1.6, 0);
  const mounts = { roofA: { pos: V(.7, 2.05, .8) }, roofB: { pos: V(-.7, 2.05, .8) }, front: { pos: V(0, -.1, 3.3) }, rear: { pos: V(0, 1.6, -3.2), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 2, -.5), fireAt: V(0, .4, 2.2),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC]], mass: 1900, wheelRadius: .55 } };
}
