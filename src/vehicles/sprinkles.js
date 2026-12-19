// MISTER SPRINKLES: a pastel ice cream van with a dripping-icing paint job, a giant soft-serve on
// the roof and a chime speaker that plays one song, badly, forever. Light, quick, fragile.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from '../shape.js';
import { V, vehicle, livery, letter, arcText, menuBoard, arch, ux, toon, chrome, paint, addOutline, panelBox, om,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const PINK = '#f7a8c4', MINT = '#8fe3c8', CREAM = '#fff3dc', COCOA = '#5a3020', BERRY = '#d6336c';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: PINK, skirt: MINT, skirtAt: .78, seed, grime: .7, stripes: [[CREAM, .74, .04]],
    art: (g, w, h, r) => { // icing drips along the top edge
      g.fillStyle = CREAM; g.fillRect(0, 0, w, h * .07);
      for (let x = 0; x < w; x += 26 + r() * 30) { const dl = h * (.04 + r() * .14), dw = 10 + r() * 14; g.beginPath(); g.moveTo(x, h * .06); g.lineTo(x, h * .06 + dl); g.arc(x + dw / 2, h * .06 + dl, dw / 2, Math.PI, 0, true); g.lineTo(x + dw, h * .06); g.fill(); }
      for (let i = 0; i < 90; i++) { g.fillStyle = ['#ff5a7a', '#5ac8ff', '#ffe14a', '#7ae05a', '#fff'][i % 5]; g.save(); g.translate(r() * w, h * (.1 + r() * .6)); g.rotate(r() * 6); g.fillRect(-5, -1.5, 10, 3); g.restore(); }
    } });
}
const logo = (g, x, y, s) => {
  g.save(); g.translate(x, y);
  g.fillStyle = CREAM; g.beginPath(); g.arc(0, 0, 120 * s, 0, 7); g.fill(); g.lineWidth = 10 * s; g.strokeStyle = BERRY; g.stroke();
  // a little cone with a face
  g.fillStyle = '#e8a85a'; g.beginPath(); g.moveTo(-34 * s, 0); g.lineTo(34 * s, 0); g.lineTo(0, 80 * s); g.fill();
  g.strokeStyle = '#b87830'; g.lineWidth = 3 * s; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 14 * s - 20 * s, 0); g.lineTo(i * 14 * s + 20 * s, 60 * s); g.stroke(); }
  g.fillStyle = PINK; for (const [cx, cy, r] of [[0, -14, 40], [-20, -40, 28], [16, -50, 26], [0, -72, 18]]) { g.beginPath(); g.arc(cx * s, cy * s, r * s, 0, 7); g.fill(); }
  g.fillStyle = '#222'; g.beginPath(); g.arc(-12 * s, -20 * s, 5 * s, 0, 7); g.arc(12 * s, -20 * s, 5 * s, 0, 7); g.fill();
  g.strokeStyle = '#222'; g.lineWidth = 4 * s; g.beginPath(); g.arc(0, -10 * s, 14 * s, .2, Math.PI - .2); g.stroke(); // grin. slightly too wide.
  g.fillStyle = BERRY; g.beginPath(); g.arc(0, -92 * s, 9 * s, 0, 7); g.fill();
  g.restore();
};

export function buildSprinkles({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.02, WF = 2.05, WR = -1.75;
  // ---------- body: tall box with a lower cab nose ----------
  const KW = 2.2, KH = 2.0, KL = 3.6, KC = V(0, .55, -.7);
  const left = paint(1024, 560, (g, w, h) => {
    paintJob(g, w, h, 3);
    // the name sits in the clear middle of the box: the badge rides at the back end, well off the last S (Pat: it was covered)
    letter(g, 'Mister', w * .27, h * .2, 64, BERRY, CREAM, { font: '"Brush Script MT", "Segoe Script", cursive', weight: 700, rot: -.06 });
    g.font = '900 120px Bungee, Impact, "Arial Black", sans-serif'; const nw = g.measureText('SPRINKLES').width, ns = Math.min(108, 108 * w * .64 / nw);
    letter(g, 'SPRINKLES', w * .43, h * .38, ns, CREAM, BERRY, { shadow: 'rgba(90,48,32,.5)' });
    logo(g, w * .885, h * .3, .5);
    g.font = '700 28px Rubik, Arial'; g.fillStyle = COCOA; g.textAlign = 'center'; g.fillText('SOFT SERVE · SLUSH · NOVELTIES · REGRET', w * .43, h * .55);
    arch(g, ux(WR, KC.z, KL / 2, 1) * w, h, 130, BERRY);
  });
  const right = paint(1024, 560, (g, w, h) => {
    paintJob(g, w, h, 7);
    const cx = ux(-.6, KC.z, KL / 2, -1) * w, ww = 1.7 / KL * w, top = h * .16, bot = h * .56;
    g.fillStyle = BERRY; g.fillRect(cx - ww / 2 - 12, top - 12, ww + 24, bot - top + 24);
    g.fillStyle = '#d9f4ff'; g.fillRect(cx - ww / 2, top, ww, bot - top);
    g.fillStyle = '#b8e0f0'; for (let i = 0; i < 4; i++) g.fillRect(cx - ww / 2 + i * ww / 4, top, 3, bot - top);  // sliding glass
    for (let i = 0; i < 5; i++) { g.fillStyle = ['#ff5a7a', '#ffe14a', '#5ac8ff', '#7ae05a', '#c07aff'][i]; g.fillRect(cx - ww / 2 + 20 + i * 58, bot - 60, 40, 50); g.fillStyle = '#fff'; g.fillRect(cx - ww / 2 + 22 + i * 58, bot - 56, 36, 10); }
    menuBoard(g, 30, top - 10, cx - ww / 2 - 70, bot - top + 40, { bg: CREAM, frame: BERRY, title: 'TODAY', titleSize: 30, titleColor: BERRY, titleStroke: null, ink: COCOA, dots: '#d8a8b8', itemSize: 20,
      items: [['Rocket Pop', '$2.50'], ['Choco Cone', '$3'], ['Brain Freeze', '$4'], ['Banana Split', '$6'], ['Sprinkle Surprise', '???']] });
    letter(g, 'Mister SPRINKLES', cx + 30, bot + 50, 36, CREAM, BERRY, { shadow: 'rgba(90,48,32,.5)' }); // the serving side carries the name too
    letter(g, 'NO REFUNDS', cx + ww / 2 - 70, top + 26, 20, BERRY, CREAM, { rot: .08 }); // sticker on the glass
    logo(g, w * .86, h * .3, .55);
    arch(g, ux(WR, KC.z, KL / 2, -1) * w, h, 130, BERRY);
  });
  const glowR = paint(1024, 560, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); const cx = ux(-.6, KC.z, KL / 2, -1) * w, ww = 1.7 / KL * w; g.fillStyle = '#7aa8c0'; g.fillRect(cx - ww / 2, h * .16, ww, h * .4); });
  const back = paint(512, 460, (g, w, h) => {
    paintJob(g, w, h, 11);
    letter(g, 'CAUTION', w / 2, h * .26, 58, '#ffe14a', COCOA);
    g.font = '700 26px Rubik, Arial'; g.textAlign = 'center'; g.fillStyle = COCOA; g.fillText('WATCH FOR CHILDREN', w / 2, h * .42); g.fillText('(I\'M WATCHING TOO)', w / 2, h * .5);
    g.fillStyle = '#d9f4ff'; g.fillRect(w * .3, h * .57, w * .4, h * .14); g.strokeStyle = BERRY; g.lineWidth = 6; g.strokeRect(w * .3, h * .57, w * .4, h * .14);
  });
  const front = paint(512, 460, (g, w, h) => { paintJob(g, w, h, 13); logo(g, w / 2, h * .35, .9); });
  const roof = paint(512, 512, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? PINK : CREAM; g.fillRect(i * w / 8, 0, w / 8, h); } });
  const box = panelBox(KW, KH, KL, [12, 12, 20], [
    toon('#fff', { map: left, vc: true }), toon('#fff', { map: right, emissiveMap: glowR, emissive: '#ffffff', vc: true }),
    toon('#fff', { map: roof, vc: true }), toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]); box.position.copy(KC); v.panel(box);

  const CC = V(0, .2, 1.8), CL = 1.4, CH = 1.3;
  const cabLiv = (g, w, h, seed) => paintJob(g, w, h, seed);
  const cabSide = s => paint(384, 332, (g, w, h) => { paintJob(g, w, h, 17 + s); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 120, BERRY); });
  const cabFront = paint(512, 300, (g, w, h) => { paintJob(g, w, h, 19); g.fillStyle = '#0d1b24'; g.fillRect(w * .06, h * .1, w * .88, h * .42); });
  const cab = panelBox(2.16, CH, CL, [10, 8, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(CREAM, { vc: true }), toon('#1a1a1a', { vc: true }), toon('#fff', { map: cabFront, vc: true }), toon(PINK, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  const noseT = paint(256, 128, (g, w, h) => { paintJob(g, w, h, 23); g.fillStyle = '#222'; g.fillRect(w * .3, h * .35, w * .4, h * .35); for (let i = 0; i < 4; i++) { g.fillStyle = '#ccc'; g.fillRect(w * .31, h * (.38 + i * .08), w * .38, h * .03); } });
  const nose = panelBox(2.1, .7, .6, [10, 4, 4], toon('#fff', { map: noseT, vc: true }), undefined, { crown: .05, slope: .1 }); nose.position.set(0, -.1, 2.8); v.panel(nose);

  // ---------- parts ----------
  windshield(v, 1.95, .5, V(0, .56, 2.52), -.12);
  doors(v, { x: 1.105, y: .38, z: 1.55, len: .75, h: .85, tex: doorTex(cabLiv, { decal: (g, w, h, s) => logo(g, w * .5, h * .74, .38) }) });
  bumpers(v, 3.18, -2.62, -.35, 2.3);
  headlights(v, .78, .0, 3.12, { spots, r: .14 });
  taillights(v, .92, -.05, -2.52, .22, .22, true);
  mirrors(v, 1.08, .6, 2.35);
  plate(v, 'BRR 4U', -2.55, -.12, { ink: BERRY, state: 'SWEET STATE' });
  flaps(v, 1.02, -.7, -2.3, (g, w, h) => { g.fillStyle = PINK; g.beginPath(); g.arc(w / 2, h / 2, 20, 0, 7); g.fill(); });
  exhaust(v, -1.14, .6, -2.2, 1.2, 'Tailpipe stack');

  // giant soft-serve: the van's crown and its weakest point
  const cone = new THREE.Group(); cone.position.set(0, 2.25, -.9);
  const waffle = paint(256, 256, (g, w, h) => { g.fillStyle = '#e8a85a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b87830'; g.lineWidth = 5; for (let i = -h; i < w + h; i += 28) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke(); g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke(); } });
  cone.add(om(new Cone(.55, 1.4, 24).rotateX(Math.PI), toon('#fff', { map: waffle }), 0, 0, 0));
  const swirl = toon('#fff8ec');
  [[.62, .78], [.52, 1.08], [.4, 1.34], [.27, 1.56], [.14, 1.72]].forEach(([r, y], i) => { const t = om(new THREE.TorusGeometry(r, .2 - i * .025, 12, 28).rotateX(Math.PI / 2), i % 2 ? toon('#fbe0c8') : swirl, 0, y, 0, .015); t.rotation.z = i * .3; cone.add(t); });
  cone.add(om(new Ball(.16, 14, 12), toon(BERRY), 0, 1.92, 0));
  const stem = om(new Cyl(.015, .015, .25), toon('#3a7a2a'), .05, 2.1, 0, 0); stem.rotation.z = -.4; cone.add(stem);
  for (let i = 0; i < 40; i++) { const a = Math.random() * 7, y = .8 + Math.random() * .9, r = .62 - (y - .8) * .5; const sp = new THREE.Mesh(new Box(.03, .03, .1), toon(['#ff5a7a', '#5ac8ff', '#ffe14a', '#7ae05a'][i % 4])); sp.position.set(Math.cos(a) * r, y + .1, Math.sin(a) * r); sp.rotation.set(Math.random() * 3, Math.random() * 3, 0); cone.add(sp); }
  posts(cone, [[0, 0]], .7);
  part('cone', 'Giant soft-serve', cone, { hp: 60, mass: 50, pivot: V(0, 1.55, -.9), swing: { axis: 'x', angle: -.4 } });

  // chime speaker horn on the cab roof
  const horn = new THREE.Group(); horn.position.set(0, 1.0, 1.75);
  horn.add(om(new Box(.3, .2, .3), toon('#d8dde2'), 0, 0, 0));
  for (const s of [1, -1]) { const bell = om(new Cyl(.08, .24, .42, 16, 1, true).rotateZ(s * Math.PI / 2), toon('#e8ecf0', { side: THREE.DoubleSide }), s * .3, .08, 0, .012); horn.add(bell); }
  part('horn', 'Chime speaker', horn, { hp: 18, mass: 6 });
  // roof freezer vents and a cooler on the back
  const vent = new THREE.Group(); vent.position.set(.5, 1.6, -2.1);
  vent.add(om(new Box(.8, .3, .7), toon('#e8f4ff'))); for (let i = 0; i < 5; i++) vent.add(om(new Box(.78, .03, .04), chrome(), 0, .17, -.28 + i * .14, 0));
  part('freezer', 'Freezer unit', vent, { hp: 35, mass: 30 });
  const cooler = new THREE.Group(); cooler.position.set(-.55, .1, -2.75);
  cooler.add(om(new Box(.7, .5, .35), toon('#5ac8ff'))); cooler.add(om(new Box(.72, .1, .37), toon('#fff'), 0, .28, 0, .01));
  part('cooler', 'Cooler', cooler, { hp: 20, mass: 12 });
  // propane for the freezer: explosive like everyone's
  const tank = new THREE.Group(); tank.position.set(.6, .15, -2.78);
  tank.add(om(new THREE.CapsuleGeometry(.16, .35, 6, 14), toon('#f4f1ea'))); tank.add(om(new THREE.TorusGeometry(.165, .015, 6, 20).rotateX(Math.PI / 2), toon(BERRY), 0, 0, 0, 0));
  part('propaneL', 'Propane tank', tank, { hp: 25, mass: 20, explosive: true });
  // the order window awning (pink and cream scallops)
  const stripes = paint(128, 256, (g, w, h) => { for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? CREAM : PINK; g.fillRect(0, i * h / 9, w, h / 9 + 1); } g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-4, (i + .5) * h / 9, h / 20, 0, 7); g.fill(); } });
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(.7, 1.9).rotateX(-Math.PI / 2).translate(-.35, 0, 0), toon('#fff', { map: stripes, side: THREE.DoubleSide, alphaTest: .5 }));
  awn.position.set(-1.11, 1.45, -.6); awn.rotation.z = .4;
  part('awning', 'Awning', awn, { hp: 25, mass: 12, swing: { axis: 'z', angle: .95 } });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .45, .34, { style: 'white', rim: '#f4d0dc' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, 1.2, 0);
  const mounts = { roofA: { pos: V(0, 1.1, 2.15) }, roofB: { pos: V(-.45, 1.68, .55) }, front: { pos: V(0, -.1, 3.42) }, rear: { pos: V(-.4, 1.68, -2.15), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.55, -.7), fireAt: V(0, .3, 2.8),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.08, CH / 2, CL / 2, CC], [1.05, .35, .3, V(0, -.1, 2.8)]], mass: 820, wheelRadius: .45 } };
}
