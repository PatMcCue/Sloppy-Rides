// GLAZE DAZE DONUTS: a lifted, two-tone '60s split-window bus on big mag wheels, a giant strawberry
// donut on the roof rack, and a HOT NOW neon sign that never, ever turns off. Balanced, bouncy.
import * as THREE from 'three';
import { V, vehicle, livery, letter, arcText, menuBoard, arch, ux, toon, chrome, paint, addOutline, panelBox, om,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const TEAL = '#2bb3a8', CREAM = '#fbefd5', HOT = '#ff4f8b', CHOC = '#4a2a1a', SUN = '#ffb020';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: CREAM, seed, grime: .9,
    art: (g, w, h, r) => { // two-tone: teal lower body with a swooping cream belt line
      g.fillStyle = TEAL; g.beginPath(); g.moveTo(0, h * .52); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (.52 + Math.sin(x / w * Math.PI * 2) * .015)); g.lineTo(w, h); g.lineTo(0, h); g.fill();
      g.fillStyle = HOT; g.fillRect(0, h * .5, w, h * .025);
      g.fillStyle = TEAL; g.fillRect(0, 0, w, h * .05);
    } });
}
function donutLogo(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = '#d89a50'; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.arc(0, 0, 34, 0, 7, true); g.fill('evenodd');
  g.fillStyle = HOT; g.beginPath(); for (let a = 0; a <= 7; a += .25) { const r = 88 + Math.sin(a * 5) * 8; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.arc(0, 0, 40, 0, 7, true); g.fill('evenodd');
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 50 + (i * 37 % 34); g.save(); g.translate(Math.cos(a) * r, Math.sin(a) * r); g.rotate(a * 3); g.fillStyle = ['#fff', '#5ac8ff', SUN, '#7ae05a'][i % 4]; g.fillRect(-7, -2.5, 14, 5); g.restore(); }
  g.restore();
}

export function buildGlaze({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.08, WF = 2.15, WR = -1.95;
  // ---------- body: one long box, windows painted along the top, rounded nose added separately ----------
  const KW = 2.2, KH = 1.75, KL = 4.6, KC = V(0, .62, -.1);
  const windows = (g, w, h, n, from, to) => { for (let i = 0; i < n; i++) { const x0 = w * (from + (to - from) * i / n) + 8, ww = w * (to - from) / n - 16; g.fillStyle = '#0d1b24'; g.beginPath(); g.roundRect(x0, h * .1, ww, h * .3, 14); g.fill(); g.fillStyle = 'rgba(255,255,255,.15)'; g.fillRect(x0 + 8, h * .13, ww * .25, h * .22); } };
  const left = paint(1024, 400, (g, w, h) => {
    paintJob(g, w, h, 3); windows(g, w, h, 5, .03, .78);
    letter(g, 'GLAZE DAZE', w * .42, h * .66, 92, SUN, CHOC, { shadow: HOT });
    g.font = '700 26px Rubik, Arial'; g.fillStyle = CREAM; g.textAlign = 'center'; g.fillText('DONUTS · COFFEE · BAD DECISIONS', w * .42, h * .84);
    donutLogo(g, w * .89, h * .35, .9);
    arch(g, ux(WR, KC.z, KL / 2, 1) * w, h, 100, CHOC); arch(g, ux(WF, KC.z, KL / 2, 1) * w, h, 100, CHOC);
  });
  const right = paint(1024, 400, (g, w, h) => {
    paintJob(g, w, h, 7); windows(g, w, h, 2, .03, .3); windows(g, w, h, 1, .78, .97);
    const x0 = w * .32, x1 = w * .76; // the serving hatch
    g.fillStyle = CHOC; g.fillRect(x0 - 8, h * .08, x1 - x0 + 16, h * .42); g.fillStyle = '#ffe8b8'; g.fillRect(x0, h * .1, x1 - x0, h * .38);
    for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) { const cx = x0 + 30 + i * (x1 - x0 - 60) / 8, cy = h * (.22 + r * .15); g.fillStyle = '#d89a50'; g.beginPath(); g.arc(cx, cy, 17, 0, 7); g.fill(); g.fillStyle = [HOT, CHOC, '#fff', SUN][(i + r) % 4]; g.beginPath(); g.arc(cx, cy - 2, 14, 0, 7); g.fill(); g.fillStyle = '#ffe8b8'; g.beginPath(); g.arc(cx, cy, 5, 0, 7); g.fill(); }
    menuBoard(g, x0, h * .53, x1 - x0, h * .4, { bg: CHOC, frame: SUN, frameW: 6, title: 'FRESH-ISH', titleSize: 24, titleColor: SUN, titleStroke: null, ink: CREAM, dots: '#9a7050', itemSize: 17,
      items: [['Glazed', '$1.75'], ['Maple Bacon Bar', '$3.25'], ['Boston Cream', '$2.50'], ['Apple Fritter', '$3'], ['Dozen, Mixed', '$15']] });
    arch(g, ux(WR, KC.z, KL / 2, -1) * w, h, 100, CHOC); arch(g, ux(WF, KC.z, KL / 2, -1) * w, h, 100, CHOC);
  });
  const glowR = paint(1024, 400, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#8a6a40'; g.fillRect(w * .32, h * .1, w * .44, h * .38); });
  const front = paint(512, 400, (g, w, h) => {
    paintJob(g, w, h, 11);
    g.fillStyle = '#0d1b24'; for (const s of [-1, 1]) { g.beginPath(); g.roundRect(w / 2 + (s < 0 ? -w * .44 : w * .02), h * .08, w * .42, h * .32, 18); g.fill(); } // split windshield art (glass part sits over it)
    g.fillStyle = TEAL; g.beginPath(); g.moveTo(w * .1, h * .45); g.lineTo(w / 2, h * .9); g.lineTo(w * .9, h * .45); g.lineTo(w * .78, h * .45); g.lineTo(w / 2, h * .74); g.lineTo(w * .22, h * .45); g.fill(); // the big V
    donutLogo(g, w / 2, h * .58, .42);
  });
  const back = paint(512, 400, (g, w, h) => {
    paintJob(g, w, h, 13);
    g.fillStyle = '#0d1b24'; g.beginPath(); g.roundRect(w * .25, h * .1, w * .5, h * .25, 14); g.fill();
    for (let i = 0; i < 6; i++) { g.fillStyle = '#2a2a2a'; g.fillRect(w * .3, h * (.42 + i * .03), w * .4, h * .015); } // engine louvres
    letter(g, 'BRAKES FOR', w / 2, h * .66, 36, CREAM, CHOC); letter(g, 'SPRINKLES', w / 2, h * .78, 42, HOT, CHOC);
  });
  const roofT = paint(512, 512, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) { g.fillStyle = 'rgba(0,0,0,.07)'; g.fillRect(0, i * h / 10, w, 4); } });
  const box = panelBox(KW, KH, KL, [12, 10, 24], [toon('#fff', { map: left, vc: true }), toon('#fff', { map: right, emissiveMap: glowR, emissive: '#ffffff', vc: true }), toon('#fff', { map: roofT, vc: true }), toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  // rounded nose cap
  const noseT = paint(256, 128, (g, w, h) => { g.fillStyle = TEAL; g.fillRect(0, 0, w, h); g.fillStyle = HOT; g.fillRect(0, h * .2, w, h * .08); });
  const nose = panelBox(2.1, .62, .42, [10, 4, 3], toon('#fff', { map: noseT, vc: true })); nose.position.set(0, .0, 2.36); v.panel(nose);

  // ---------- parts ----------
  windshield(v, .9, .5, V(.48, 1.05, 2.18), -.05, 'windshieldL', 'Left windshield');
  windshield(v, .9, .5, V(-.48, 1.05, 2.18), -.05, 'windshield', 'Right windshield');
  doors(v, { x: 1.105, y: .55, z: 1.45, len: .8, h: 1.1, tex: doorTex((g, w, h, sd) => paintJob(g, w, h, sd), { glassH: .32, decal: (g, w, h) => donutLogo(g, w / 2, h * .72, .34) }) });
  bumpers(v, 2.62, -2.48, -.3, 2.35, toon(CREAM));
  headlights(v, .72, .25, 2.4, { spots, r: .15 });
  taillights(v, .95, .05, -2.43, .16, .34);
  mirrors(v, 1.1, .85, 1.9);
  plate(v, 'DOH NUT', -2.42, -.1, { ink: CHOC, state: 'GLAZED STATE' });
  flaps(v, 1.08, -.72, -2.55, (g, w, h) => donutLogo(g, w / 2, h / 2, .22));
  exhaust(v, -.6, -.35, -2.6, .5, 'Tailpipe');
  // HOT NOW neon sign: glass, glows, breaks
  const neon = new THREE.Group(); neon.position.set(-1.12, 1.15, .95);
  const neonT = paint(256, 96, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.shadowColor = '#ff2050'; g.shadowBlur = 16; letter(g, 'HOT NOW', w / 2, h / 2, 46, '#ff8ab0', null, { font: '"Arial Rounded MT Bold", Rubik, sans-serif', weight: 700 }); });
  const sign = new THREE.Mesh(new THREE.BoxGeometry(.04, .34, .9), [new THREE.MeshBasicMaterial({ map: neonT, color: new THREE.Color(2.2, 2.2, 2.2) }), toon('#111'), toon('#111'), toon('#111'), toon('#111'), toon('#111')]);
  sign.rotation.y = Math.PI; neon.add(sign);
  part('neon', 'HOT NOW sign', neon, { hp: 10, mass: 4, glass: true });
  // roof rack with stacked pink donut boxes and THE DONUT
  const rack = new THREE.Group(); rack.position.set(0, 1.55, -.9);
  for (const x of [-.95, .95]) rack.add(om(new THREE.BoxGeometry(.05, .05, 2.6), chrome(), x, 0, 0, 0));
  for (let i = 0; i < 5; i++) rack.add(om(new THREE.BoxGeometry(1.95, .04, .04), chrome(), 0, 0, -1.2 + i * .6, 0));
  const boxT = paint(256, 128, (g, w, h) => { g.fillStyle = '#ffd6e4'; g.fillRect(0, 0, w, h); g.strokeStyle = HOT; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); letter(g, 'GLAZE DAZE', w / 2, h / 2, 30, HOT, null); });
  for (const [x, z, y] of [[.55, -.85, .14], [.55, -.85, .4], [-.5, .85, .14]]) rack.add(om(new THREE.BoxGeometry(.7, .26, .7), toon('#fff', { map: boxT }), x, y, z, .012));
  part('rack', 'Roof rack', rack, { hp: 35, mass: 30 });
  const donut = new THREE.Group(); donut.position.set(-.1, 2.55, -.35); donut.rotation.y = Math.PI / 2;
  donut.add(om(new THREE.TorusGeometry(.72, .34, 16, 32), toon('#d89a50'), 0, 0, 0, .02));
  const icing = new THREE.Mesh(new THREE.TorusGeometry(.72, .35, 14, 32, Math.PI * 2).scale(1, 1, .6), toon(HOT)); icing.position.z = .1; donut.add(icing);
  for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2 + i, r = .72 + Math.sin(i * 3.7) * .24; const s = new THREE.Mesh(new THREE.BoxGeometry(.04, .14, .04), toon(['#fff', '#5ac8ff', SUN, '#7ae05a'][i % 4])); s.position.set(Math.cos(a) * r, Math.sin(a) * r, .33); s.rotation.z = i * 1.3; donut.add(s); }
  posts(donut, [[-.4, 0], [.4, 0]], .7, toon('#555'));
  part('donut', 'Giant donut', donut, { hp: 60, mass: 55, pivot: V(-.1, 1.6, -.35), swing: { axis: 'z', angle: .4 } });
  // spare tyre on the back and a surfboard-sized coffee stirrer on the side (because why not)
  const spare = new THREE.Group(); spare.position.set(0, .7, -2.55);
  spare.add(om(new THREE.CylinderGeometry(.42, .42, .26, 22).rotateX(Math.PI / 2), toon('#1c1c1c'))); spare.add(om(new THREE.CylinderGeometry(.24, .24, .28, 16).rotateX(Math.PI / 2), toon(TEAL), 0, 0, 0, 0));
  part('spare', 'Spare tyre', spare, { hp: 30, mass: 20 });
  const tank = new THREE.Group(); tank.position.set(.7, -.25, -2.15);
  tank.add(om(new THREE.CapsuleGeometry(.15, .35, 6, 14).rotateX(Math.PI / 2), toon('#f4f1ea')));
  part('propaneL', 'Fryer propane', tank, { hp: 25, mass: 20, explosive: true });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .56, .44, { style: 'mag', rim: '#2a2a2a' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, .3, 0);
  const mounts = { roofA: { pos: V(.55, 1.65, 1.35) }, roofB: { pos: V(-.55, 1.65, 1.35) }, front: { pos: V(0, -.05, 2.82) }, rear: { pos: V(.55, 1.68, -2.0), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.5, -.1), fireAt: V(0, .5, -2.0),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.05, .31, .21, V(0, 0, 2.36)]], mass: 1020, wheelRadius: .56 } };
}
