// KERNEL PANIC: a 1956 bread van, round-nosed and red-and-white striped like a popcorn box,
// with a glass popper cabinet on the roof that has not stopped popping since the owner quit IT.
// Fender skirts, whitewalls, a marquee arrow full of bulbs. Medium everything, loud about it.
import * as THREE from 'three';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const RED = '#d42a2a', WHITE = '#fbf6ea', BUTTER = '#ffd44a', NAVY = '#1c2a4a', TERM = '#39ff7a';

function paintJob(g, w, h, seed, stripes = true) {
  livery(g, w, h, { base: WHITE, seed, grime: .8,
    art: (g, w, h) => {
      if (stripes) for (let x = 0; x < w; x += 64) { g.fillStyle = RED; g.fillRect(x, h * .08, 32, h * .66); } // popcorn-box stripes
      g.fillStyle = RED; g.fillRect(0, 0, w, h * .08); g.fillStyle = NAVY; g.fillRect(0, h * .74, w, h); g.fillStyle = BUTTER; g.fillRect(0, h * .74, w, h * .025);
    } });
}
// the logo: a popcorn kernel with a blue-screen face
const logo = (g, x, y, s) => {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = WHITE; g.beginPath(); g.arc(0, 0, 118, 0, 7); g.fill(); g.lineWidth = 12; g.strokeStyle = RED; g.stroke();
  g.fillStyle = '#fff8dc'; for (const [cx, cy, r] of [[-40, -20, 44], [30, -34, 48], [0, 20, 52], [44, 22, 36], [-46, 30, 34]]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); }
  g.strokeStyle = '#d8c48a'; g.lineWidth = 3; for (const [cx, cy, r] of [[-40, -20, 44], [30, -34, 48], [0, 20, 52]]) { g.beginPath(); g.arc(cx, cy, r, 3.6, 5.4); g.stroke(); }
  g.fillStyle = '#1d4fd8'; g.fillRect(-42, -10, 84, 52); g.fillStyle = '#fff'; g.font = '900 34px Rubik, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(':(', 0, 14);
  g.restore();
};

export function buildKernel({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.0, WF = 1.75, WR = -1.75;
  // ---------- body: the box, a short cab, and a rounded hood ----------
  const KW = 2.1, KH = 1.95, KL = 3.8, KC = V(0, .72, -.65);
  const side = s => paint(1024, 512, (g, w, h) => {
    paintJob(g, w, h, s > 0 ? 3 : 7);
    g.fillStyle = 'rgba(251,246,234,.92)'; g.beginPath(); g.roundRect(w * .06, h * .14, w * .66, h * .4, 40); g.fill(); g.strokeStyle = RED; g.lineWidth = 8; g.stroke();
    letter(g, 'KERNEL', w * .39, h * .26, 92, RED, NAVY, { sw: .1 });
    letter(g, 'PANIC', w * .39, h * .44, 104, BUTTER, NAVY, { rot: -.04, shadow: 'rgba(28,42,74,.5)' });
    logo(g, w * .86, h * .32, .72);
    g.font = '800 24px Rubik, Arial'; g.textAlign = 'center'; g.fillStyle = WHITE; g.fillText('GOURMET POPCORN · EST. Y2K · NO REFUNDS ON BUGS', w * .45, h * .84);
    if (s < 0) { // serving side: a terminal-green menu like an old CRT
      menuBoard(g, w * .53, h * .1, w * .25, h * .58, { bg: '#0a120c', frame: '#555', frameW: 12, title: '> MENU_', titleSize: 22, titleColor: TERM, titleStroke: null, ink: TERM, dots: '#1d6a34', itemSize: 17, font: '"Courier New", monospace',
        items: [['BUTTER.EXE', '$4'], ['KETTLE', '$5'], ['CHEDDAR', '$5'], ['BLUE SCREEN', '$6'], ['CTRL+ALT+SALT', '$4']] });
    }
    arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 120, NAVY);
  });
  const back = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 9, false);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(w / 2 - 2, h * .1, 4, h * .64);
    letter(g, 'HAVE YOU TRIED', w / 2, h * .22, 38, NAVY, null); letter(g, 'TURNING IT', w / 2, h * .32, 44, RED, null); letter(g, 'OFF AND ON AGAIN?', w / 2, h * .42, 34, NAVY, null);
    g.fillStyle = BUTTER; g.fillRect(w * .1, h * .52, w * .8, h * .09); g.font = '800 22px Rubik, Arial'; g.fillStyle = NAVY; g.textAlign = 'center'; g.fillText("IT'S NOT A BUG, IT'S A FEATURE", w / 2, h * .575);
  });
  const front = paint(512, 512, (g, w, h) => { paintJob(g, w, h, 13, false); logo(g, w / 2, h * .38, 1); });
  const roof = paint(256, 512, (g, w, h) => { for (let x = 0; x < w; x += 32) { g.fillStyle = (x / 32) % 2 ? WHITE : RED; g.fillRect(x, 0, 32, h); } });
  const box = panelBox(KW, KH, KL, [12, 12, 18], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#fff', { map: roof, vc: true }),
    toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  const CC = V(0, .32, 1.75), CL = 1.0, CH = 1.25;
  const cabSide = s => paint(384, 320, (g, w, h) => { paintJob(g, w, h, 17 + s, false); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 130, NAVY); });
  const cab = panelBox(2.0, CH, CL, [10, 8, 8], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(WHITE, { vc: true }), toon('#1a1a1a', { vc: true }), toon(WHITE, { vc: true }), toon(WHITE, { vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  const hoodT = paint(256, 128, (g, w, h) => { paintJob(g, w, h, 23, false); g.fillStyle = RED; g.fillRect(w * .45, 0, w * .1, h); });
  const hood = panelBox(1.9, .8, .75, [10, 5, 5], toon('#fff', { map: hoodT, vc: true })); hood.position.set(0, -.08, 2.62); v.panel(hood);
  // the rounded '50s nose: half a fat cylinder across the front
  const snout = om(new THREE.CylinderGeometry(.42, .42, 1.88, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), toon(WHITE), 0, -.08, 2.99, .02);
  part('nose', 'Nose cone', snout, { hp: 50, mass: 25 });
  // chrome grin: a wide grille with vertical teeth
  const grille = new THREE.Group(); grille.position.set(0, -.18, 3.36);
  grille.add(om(new THREE.TorusGeometry(.55, .05, 6, 20, Math.PI).rotateZ(Math.PI), chrome(), 0, .2, 0, 0));
  for (let i = -5; i <= 5; i++) grille.add(om(new THREE.BoxGeometry(.04, .26 - Math.abs(i) * .015, .04), chrome(), i * .09, .02, 0, 0));
  part('grille', 'Grille', grille, { hp: 30, mass: 8 });
  // fender skirts over the rear wheels (pop off first)
  for (const s of [1, -1]) { const sk = om(new THREE.BoxGeometry(.06, .5, 1.05), toon(NAVY), s * 1.08, -.18, WR, .015); part(s > 0 ? 'skirtL' : 'skirtR', s > 0 ? 'Left fender skirt' : 'Right fender skirt', sk, { hp: 12, mass: 5 }); }

  windshield(v, 1.8, .55, V(0, .72, 2.27), -.3);
  doors(v, { x: 1.025, y: .3, z: 1.75, len: .9, h: 1.05, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s, false), { decal: (g, w, h) => logo(g, w / 2, h * .72, .34) }) });
  bumpers(v, 3.44, -2.65, -.38, 2.1);
  headlights(v, .78, .08, 3.0, { spots, r: .15 });
  taillights(v, .95, .4, -2.57, .18, .18, true);
  mirrors(v, 1.04, .62, 2.1);
  plate(v, '404', -2.58, -.12, { ink: RED, state: 'NOT FOUND' });
  flaps(v, .98, -.68, -2.3, (g, w, h) => { g.fillStyle = BUTTER; g.font = '900 34px Rubik'; g.textAlign = 'center'; g.fillText(':(', w / 2, h / 2 + 10); });
  exhaust(v, -1.08, .3, -2.3, 1.0, 'Tailpipe');

  // ---------- the popper: glass cabinet, copper kettle, an avalanche of popcorn ----------
  const pop = new THREE.Group(); pop.position.set(0, 2.45, -.95);
  const glass = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: .28, roughness: .05, metalness: .2, depthWrite: false });
  glass.userData.noBake = true;
  pop.add(om(new THREE.BoxGeometry(1.5, .12, 1.4), toon(RED), 0, -.68, 0, .015));
  pop.add(om(new THREE.BoxGeometry(1.56, .2, 1.46), toon(RED), 0, .7, 0, .015));
  const crown = paint(512, 128, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); letter(g, 'FRESH · HOT · POPPED', w / 2, h / 2, 40, BUTTER, NAVY); });
  pop.add(om(new THREE.BoxGeometry(1.6, .3, .05), toon('#fff', { map: crown }), 0, .95, .74, .01)); pop.add(om(new THREE.BoxGeometry(1.6, .3, .05), toon('#fff', { map: crown }), 0, .95, -.74, .01));
  for (const [x, z] of [[-.72, -.67], [.72, -.67], [-.72, .67], [.72, .67]]) pop.add(om(new THREE.BoxGeometry(.06, 1.3, .06), toon(RED), x, 0, z, 0));
  const pane = new THREE.Mesh(new THREE.BoxGeometry(1.44, 1.28, 1.34), glass); pop.add(pane);
  const kettle = om(new THREE.CylinderGeometry(.28, .22, .3, 16), chrome(), .25, .35, 0, .015); pop.add(kettle);
  pop.add(om(new THREE.CylinderGeometry(.02, .02, .5), chrome(), .25, .6, 0, 0));
  const kern = [toon('#fff8dc'), toon('#ffeeb0'), toon('#fff3c4')], geo = new THREE.DodecahedronGeometry(.07);
  for (let i = 0; i < 160; i++) { const x = (Math.random() - .5) * 1.3, z = (Math.random() - .5) * 1.25, y = -.6 + Math.random() ** 2 * .7 + (.55 - Math.hypot(x, z) * .5) * .4; const k = new THREE.Mesh(geo, kern[i % 3]); k.position.set(x, y, z); k.rotation.set(i, i * 2, 0); k.scale.setScalar(.7 + Math.random() * .7); pop.add(k); }
  for (let i = 0; i < 40; i++) { const a = Math.random() * 7, r = .2 + Math.random() * .5; const k = new THREE.Mesh(geo, kern[i % 3]); k.position.set(Math.cos(a) * r, 1.06 + Math.random() * .18, Math.sin(a) * r); k.scale.setScalar(1 + Math.random() * .5); pop.add(k); } // overflowing the top
  posts(pop, [[-.6, -.55], [.6, -.55], [-.6, .55], [.6, .55]], .45);
  part('popper', 'Popcorn cabinet', pop, { hp: 55, mass: 45, glass: false, pivot: V(0, 1.7, -.95), swing: { axis: 'z', angle: .4 } });
  // marquee arrow with chaser bulbs, pointing at the serving hatch
  const arrow = new THREE.Group(); arrow.position.set(-1.07, .32, -.95); arrow.scale.setScalar(.8);
  const sh = new THREE.Shape(); sh.moveTo(-.9, .18); sh.lineTo(.5, .18); sh.lineTo(.5, .38); sh.lineTo(.95, 0); sh.lineTo(.5, -.38); sh.lineTo(.5, -.18); sh.lineTo(-.9, -.18);
  const arT = paint(256, 128, (g, w, h) => { g.fillStyle = BUTTER; g.fillRect(0, 0, w, h); letter(g, 'POPCORN', w * .42, h / 2, 40, RED, null); });
  arT.repeat.set(-1 / 1.85, -1 / .76); arT.offset.set(.95 / 1.85, .38 / .76); // flipped so it reads right from outside
  const am = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .06, bevelEnabled: false }), toon('#fff', { map: arT })); am.rotation.y = -Math.PI / 2; arrow.add(am);
  const bulbM = new THREE.MeshStandardMaterial({ color: '#fff3c0', emissive: '#ffd060', emissiveIntensity: 2.4 }); bulbM.userData.noBake = true;
  for (let i = 0; i < 9; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), bulbM); b.position.set(-.07, i % 2 ? .24 : -.24, -.8 + Math.floor(i / 2) * .32); arrow.add(b); }
  part('arrow', 'Marquee arrow', arrow, { hp: 18, mass: 8, swing: { axis: 'x', angle: .8 } });
  // butter tank: the good stuff, and also extremely flammable
  const tank = new THREE.Group(); tank.position.set(1.12, .15, -2.0);
  tank.add(om(new THREE.CylinderGeometry(.2, .2, .7, 16).rotateX(Math.PI / 2), toon(BUTTER))); tank.add(om(new THREE.BoxGeometry(.3, .12, .5), toon('#fff'), 0, .2, 0, 0));
  part('propaneL', 'Butter tank', tank, { hp: 25, mass: 20, explosive: true });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .44, .34, { style: 'white', rim: RED });
  const mounts = { roofA: { pos: V(.62, 1.72, .9) }, roofB: { pos: V(-.62, 1.72, .9) }, front: { pos: V(0, -.1, 3.5) }, rear: { pos: V(0, 1.72, -2.3), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.7, -.65), fireAt: V(0, .25, 2.7),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.0, CH / 2, CL / 2, CC], [.95, .4, .55, V(0, -.08, 2.8)]], mass: 900, wheelRadius: .44 } };
}
