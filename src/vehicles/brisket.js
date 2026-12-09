// BRISKET BILL'S: a rust-red '79 crew-cab with a black offset smoker welded to the flatbed, a steer
// skull on the grille and a cord of hickory on the rack. Heavy, slow, built like a bank vault.
import * as THREE from 'three';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, addOutline, panelBox, om,
  windshield, rearWindow, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, wheelSet } from './vkit.js';

const RUST = '#a8432a', DEEP = '#6e2616', CREAM = '#f1e2c0', SOOT = '#1e1b19', GOLD = '#e8b54a';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: RUST, skirt: DEEP, skirtAt: .75, seed, grime: 1.6, stripes: [[CREAM, .62, .05], [GOLD, .69, .015]],
    art: (g, w, h, r) => { // sun-baked, flaking paint and patch primer
      for (let i = 0; i < 6; i++) { g.fillStyle = `rgba(150,150,140,${.25 + r() * .2})`; g.beginPath(); g.ellipse(r() * w, h * (.2 + r() * .6), 10 + r() * 30, 6 + r() * 14, r() * 3, 0, 7); g.fill(); }
      for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(60,25,10,${r() * .25})`; g.fillRect(r() * w, r() * h, 2 + r() * 6, 1 + r() * 2); }
    } });
}
// steer-skull and crossed-cleavers crest
function crest(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.strokeStyle = '#d8d0c0'; g.lineWidth = 16; g.lineCap = 'round';
  for (const k of [1, -1]) { g.save(); g.rotate(k * .7); g.beginPath(); g.moveTo(0, -90); g.lineTo(0, 70); g.stroke(); g.fillStyle = '#d8d0c0'; g.fillRect(-28, -100, 56, 50); g.restore(); }
  g.fillStyle = CREAM; g.beginPath(); g.moveTo(-40, -30); g.quadraticCurveTo(0, -60, 40, -30); g.lineTo(26, 40); g.quadraticCurveTo(0, 62, -26, 40); g.closePath(); g.fill();
  g.strokeStyle = CREAM; g.lineWidth = 12; g.beginPath(); g.moveTo(-36, -30); g.quadraticCurveTo(-90, -40, -100, -90); g.moveTo(36, -30); g.quadraticCurveTo(90, -40, 100, -90); g.stroke();
  g.fillStyle = SOOT; g.beginPath(); g.ellipse(-16, -8, 10, 13, .3, 0, 7); g.ellipse(16, -8, 10, 13, -.3, 0, 7); g.fill(); g.fillRect(-10, 30, 6, 10); g.fillRect(4, 30, 6, 10);
  g.restore();
}

export function buildBrisket({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.12, WF = 2.5, WR = -1.9;
  // ---------- cab, long hood, flatbed ----------
  const CC = V(0, .3, 1.15), CL = 2.0, CH = 1.45;
  const cabSide = s => paint(512, 360, (g, w, h) => {
    paintJob(g, w, h, 3 + s); g.fillStyle = '#0d1b24'; g.fillRect(w * .08, h * .06, w * .84, h * .36);
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * .5, h * .04); g.lineTo(w * .5, h * .96); g.stroke(); // crew-cab door seam
    letter(g, "BRISKET BILL'S", w * .5, h * .56, 44, CREAM, SOOT, { rot: -.03 });
    g.font = '700 italic 22px Georgia, serif'; g.fillStyle = GOLD; g.textAlign = 'center'; g.fillText('smoked since \'79', w * .5, h * .68);
  });
  const cabBack = paint(512, 360, (g, w, h) => { paintJob(g, w, h, 9); });
  const cab = panelBox(2.24, CH, CL, [10, 8, 10], [toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(RUST, { vc: true }), toon('#1a1a1a', { vc: true }), toon('#fff', { map: cabBack, vc: true }), toon('#fff', { map: cabBack, vc: true })]);
  cab.position.copy(CC); v.panel(cab);
  const hoodT = paint(512, 256, (g, w, h) => { paintJob(g, w, h, 21); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(w * .49, 0, w * .02, h); });
  const hoodSide = s => paint(512, 256, (g, w, h) => { paintJob(g, w, h, 25 + s); arch(g, ux(WF, 2.85, .85, s) * w, h, 110, DEEP); g.fillStyle = '#c8ccd0'; for (let i = 0; i < 4; i++) g.fillRect(w * (.15 + i * .06), h * .3, w * .03, h * .25); });
  const hood = panelBox(2.2, .85, 1.7, [10, 4, 8], [toon('#fff', { map: hoodSide(1), vc: true }), toon('#fff', { map: hoodSide(-1), vc: true }), toon('#fff', { map: hoodT, vc: true }), toon('#1a1a1a', { vc: true }), toon(RUST, { vc: true }), toon(RUST, { vc: true })]);
  hood.position.set(0, -.02, 3.0); v.panel(hood);
  const bedSide = s => paint(1024, 160, (g, w, h) => {
    paintJob(g, w, h, 31 + s); arch(g, ux(WR, -1.55, 1.65, s) * w, h, 115, DEEP);
    g.font = '900 40px Bungee, Impact'; g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('LOW · & · SLOW', w * (s > 0 ? .3 : .7), h * .42);
  });
  const bedBack = paint(512, 160, (g, w, h) => { paintJob(g, w, h, 37); g.font = '900 34px Bungee, Impact'; g.fillStyle = CREAM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('IF YOU CAN SMELL THIS', w / 2, h * .32); g.fillStyle = GOLD; g.fillText('YOU\'RE TOO CLOSE', w / 2, h * .62); });
  const deckT = paint(512, 512, (g, w, h) => { g.fillStyle = '#5a3a22'; g.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#6a4628' : '#563620'; g.fillRect(i * w / 12, 0, w / 12 - 3, h); } for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(20,10,0,${Math.random() * .3})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 10 + Math.random() * 30); } });
  const bed = panelBox(2.36, .6, 3.3, [10, 3, 14], [toon('#fff', { map: bedSide(1), vc: true }), toon('#fff', { map: bedSide(-1), vc: true }), toon('#fff', { map: deckT, vc: true }), toon('#1a1a1a', { vc: true }), toon(RUST, { vc: true }), toon('#fff', { map: bedBack, vc: true })]);
  bed.position.set(0, -.15, -1.55); v.panel(bed);

  // ---------- standard parts ----------
  windshield(v, 2.0, .5, V(0, .78, 2.17), -.2);
  rearWindow(v, 1.6, .4, V(0, .78, .13));
  doors(v, { x: 1.135, y: .42, z: 1.5, len: .9, h: .9, tex: doorTex((g, w, h, sd) => paintJob(g, w, h, sd), { glassH: .38, decal: (g, w, h) => crest(g, w * .5, h * .72, .45) }) });
  bumpers(v, 3.95, -3.3, -.38, 2.45, toon('#2a2724'), .3);
  headlights(v, .78, .1, 3.86, { spots, r: .16 });
  taillights(v, 1.0, -.15, -3.22, .3, .22);
  mirrors(v, 1.16, .74, 2.0);
  plate(v, 'LOWNSLO', -3.22, -.08, { ink: '#5a1a10', state: 'LONE PIT STATE' });
  flaps(v, 1.12, -.72, -2.55, (g, w, h) => { g.fillStyle = '#d8d0c0'; g.font = '900 30px Impact'; g.textAlign = 'center'; g.fillText('BBQ', w / 2, h / 2 + 10); });

  // grille with a steer skull bolted to it (the skull is its own part)
  const grille = new THREE.Group(); grille.position.set(0, .02, 3.86);
  grille.add(om(new THREE.BoxGeometry(1.25, .55, .05), toon('#141414'), 0, 0, 0, 0));
  for (let i = 0; i < 6; i++) grille.add(om(new THREE.BoxGeometry(.05, .5, .06), chrome(), -.55 + i * .22, 0, .01, 0));
  part('grill', 'Grille', grille, { hp: 40, mass: 14 });
  const skull = new THREE.Group(); skull.position.set(0, .42, 3.95);
  const bone = toon('#e8e0cc');
  skull.add(om(new THREE.SphereGeometry(.17, 12, 10).scale(1, 1.3, .7), bone));
  for (const s of [1, -1]) { const h = om(new THREE.CylinderGeometry(.03, .065, .75, 8).rotateZ(s * 1.25), bone, s * .4, .12, 0, .012); skull.add(h); const tip = om(new THREE.ConeGeometry(.03, .2, 8).rotateZ(s * .2), toon('#3a2a1a'), s * .76, .3, 0, 0); skull.add(tip); }
  for (const s of [1, -1]) skull.add(om(new THREE.SphereGeometry(.04), toon('#111'), s * .07, .04, .1, 0));
  part('skull', 'Steer skull', skull, { hp: 20, mass: 8 });
  // bull bar
  const bar = new THREE.Group(); bar.position.set(0, -.1, 4.15);
  for (const x of [-.65, .65]) bar.add(om(new THREE.CylinderGeometry(.05, .05, .9), toon('#2a2724'), x, .15, 0, .01));
  bar.add(om(new THREE.CylinderGeometry(.05, .05, 1.5).rotateZ(Math.PI / 2), toon('#2a2724'), 0, .55, 0, .01));
  part('bullbar', 'Bull bar', bar, { hp: 60, mass: 30, pivot: V(.65, -.1, 4.15), swing: { axis: 'z', angle: .4 } });

  // ---------- the smoker: barrel, firebox, chimney, wood rack ----------
  const iron = new THREE.MeshStandardMaterial({ color: '#1f1d1c', metalness: .6, roughness: .55 });
  const smoker = new THREE.Group(); smoker.position.set(0, .82, -1.4);
  smoker.add(om(new THREE.CylinderGeometry(.62, .62, 2.3, 24).rotateX(Math.PI / 2), iron, 0, 0, 0, .025));
  for (const z of [-1.15, 1.15]) { const c = om(new THREE.CircleGeometry(.62, 24), iron, 0, 0, z, 0); c.rotation.y = z > 0 ? 0 : Math.PI; smoker.add(c); }
  const lid = om(new THREE.CylinderGeometry(.64, .64, 1.9, 24, 1, true, -Math.PI / 2 - .9, 1.8).rotateX(Math.PI / 2), iron, 0, .01, 0, .02); smoker.add(lid);
  for (const z of [-.6, .6]) smoker.add(om(new THREE.TorusGeometry(.64, .03, 6, 24), toon('#2c2a28'), 0, 0, z, 0));
  smoker.add(om(new THREE.CylinderGeometry(.03, .03, 1.4).rotateX(Math.PI / 2), chrome(), 0, .72, 0, 0)); // lid handle
  for (const z of [-.6, .6]) smoker.add(om(new THREE.CylinderGeometry(.025, .025, .14), chrome(), 0, .66, z, 0));
  const gauge = om(new THREE.CylinderGeometry(.09, .09, .04, 16).rotateZ(Math.PI / 2), toon('#f4efe4'), .63, .15, .5, .01); smoker.add(gauge);
  for (const z of [-.6, .6]) smoker.add(om(new THREE.BoxGeometry(1, .35, .12), iron, 0, -.6, z, 0)); // cradle
  part('smoker', 'Smoker barrel', smoker, { hp: 110, mass: 160, pivot: V(0, .2, -1.4), swing: { axis: 'z', angle: .3 } });
  const firebox = new THREE.Group(); firebox.position.set(0, .7, -2.85);
  firebox.add(om(new THREE.BoxGeometry(1.05, .9, .75), iron));
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(.6, .18), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff6a20').multiplyScalar(3) })); glow.position.set(0, -.22, -.38); glow.rotation.y = Math.PI; firebox.add(glow);
  for (let i = 0; i < 4; i++) firebox.add(om(new THREE.BoxGeometry(.04, .2, .02), iron, -.22 + i * .15, -.22, -.39, 0));
  part('firebox', 'Firebox', firebox, { hp: 70, mass: 90, explosive: true });
  const stack = new THREE.Group(); stack.position.set(.38, 1.7, -.35);
  stack.add(om(new THREE.CylinderGeometry(.13, .13, 1.9, 16), iron, 0, .5, 0, .015));
  stack.add(om(new THREE.ConeGeometry(.28, .2, 16), iron, 0, 1.55, 0, .015));
  const sp = part('exhaust', 'Smokestack', stack, { hp: 45, mass: 25, pivot: V(.38, 1.35, -.35), swing: { axis: 'z', angle: -.7 } });
  sp.smokeAt = V(0, 1.45, 0); sp.heavySmoke = true;
  const rack = new THREE.Group(); rack.position.set(.88, .26, -1.5);
  const bark = toon('#5a3a22'), cut = toon('#d8b07a');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) {
    const log = om(new THREE.CylinderGeometry(.11, .12, 1.8, 7).rotateX(Math.PI / 2), bark, -.11 + i * .22 + (r % 2) * .06, r * .2, 0, .012); log.rotation.z = r + i; rack.add(log);
    for (const s of [1, -1]) { const c = om(new THREE.CircleGeometry(.1, 7), cut, log.position.x, log.position.y, s * .901, 0); c.rotation.y = s > 0 ? 0 : Math.PI; rack.add(c); }
  }
  part('wood', 'Hickory rack', rack, { hp: 30, mass: 45 });
  // a chalkboard menu on an A-frame, chained to the bed
  const board = new THREE.Group(); board.position.set(-1.05, .78, -2.2);
  const chalk = paint(512, 640, (g, w, h) => {
    menuBoard(g, 8, 8, w - 16, h - 16, { bg: '#22302a', frame: '#8a6a40', frameW: 14, title: 'PIT MENU', titleSize: 52, titleColor: '#f4efe4', titleStroke: null, ink: '#e8e4d8', dots: '#6a7a70', itemSize: 32, font: '"Comic Sans MS", "Chalkboard SE", Rubik, sans-serif',
      items: [['Brisket /lb', '$24'], ['Burnt Ends', '$14'], ['Hot Link', '$6'], ['Pulled Pork Sammy', '$10'], ['Banana Puddin\'', '$5'], ['Sweet Tea', '$2'], ['Sauce', 'NO.']] });
  });
  board.add(om(new THREE.BoxGeometry(.04, 1.0, .8), [toon('#fff', { map: chalk }), toon('#5a3a22'), toon('#5a3a22'), toon('#5a3a22'), toon('#5a3a22'), toon('#5a3a22')], 0, 0, 0, .012));
  part('menu', 'Chalkboard menu', board, { hp: 15, mass: 8, pivot: V(-1.05, .3, -2.2), swing: { axis: 'z', angle: -.8 } });
  // roof lights and an air horn
  const lb = new THREE.Group(); lb.position.set(0, 1.08, 1.2);
  lb.add(om(new THREE.BoxGeometry(1.7, .1, .14), toon('#2a2724')));
  for (const x of [-.6, -.2, .2, .6]) lb.add(om(new THREE.CylinderGeometry(.1, .1, .14, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fff3c0', emissive: '#ffd070', emissiveIntensity: 2 }), x, .12, .03, .012));
  part('lightbar', 'Roof lights', lb, { hp: 18, mass: 10 });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .5, .42, { style: 'steel', rim: '#d8d0c0' });
  const mounts = { roofA: { pos: V(0, 1.22, 1.55) }, roofB: { pos: V(-.55, 1.55, -2.05) }, front: { pos: V(0, -.05, 4.32) }, rear: { pos: V(.55, .22, -3.0), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 1.03, 1.15), fireAt: V(0, .45, 3.0),
    physics: { boxes: [[1.12, CH / 2, CL / 2, CC], [1.1, .42, .85, V(0, -.02, 3.0)], [1.18, .3, 1.65, V(0, -.15, -1.55)], [.62, .62, 1.15, V(0, .82, -1.4)]], mass: 1250, wheelRadius: .5 } };
}
