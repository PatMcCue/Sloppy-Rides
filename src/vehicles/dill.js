// THE BIG DILL: a 1970s step van that has been hauling brine barrels out of Buffalo since before
// anyone can remember, with a nine-foot fiberglass pickle bolted to the roof. Heavy, slow to turn,
// sloshes when it brakes. Everything about it smells like garlic.
import * as THREE from 'three';
import { V, vehicle, livery, letter, menuBoard, arch, ux, toon, chrome, paint, om, panelBox,
  windshield, doors, doorTex, bumpers, headlights, taillights, mirrors, plate, flaps, exhaust, wheelSet, posts } from './vkit.js';

const DILL = '#4f7a2a', BRINE = '#b9c96a', CREAM = '#f4ecd2', OAK = '#7a5230', RED = '#b8312f', INK = '#1f2a14';

function paintJob(g, w, h, seed) {
  livery(g, w, h, { base: CREAM, skirt: DILL, skirtAt: .74, seed, grime: 1.1, stripes: [[RED, .7, .035], [DILL, .05, .06]],
    art: (g, w, h, r) => { // faint pattern of dill sprigs, like old wallpaper
      g.strokeStyle = 'rgba(79,122,42,.13)'; g.lineWidth = 2;
      for (let i = 0; i < 40; i++) { const x = r() * w, y = h * (.14 + r() * .5); g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 26);
        for (let k = 0; k < 6; k++) { const a = -Math.PI / 2 + (k - 2.5) * .35; g.moveTo(x, y - 26); g.lineTo(x + Math.cos(a) * 14, y - 26 + Math.sin(a) * 14); } g.stroke(); }
    } });
}
// round crest: a pickle in a barrel, "SINCE 1931"
const crest = (g, x, y, s) => {
  g.save(); g.translate(x, y);
  g.fillStyle = CREAM; g.beginPath(); g.arc(0, 0, 110 * s, 0, 7); g.fill(); g.lineWidth = 10 * s; g.strokeStyle = DILL; g.stroke();
  g.lineWidth = 3 * s; g.strokeStyle = RED; g.beginPath(); g.arc(0, 0, 96 * s, 0, 7); g.stroke();
  g.fillStyle = OAK; g.fillRect(-46 * s, 4 * s, 92 * s, 64 * s); g.fillStyle = '#4a3018'; for (const yy of [14, 52]) g.fillRect(-48 * s, yy * s, 96 * s, 6 * s);
  g.fillStyle = DILL; g.beginPath(); g.ellipse(0, -22 * s, 22 * s, 52 * s, .25, 0, 7); g.fill();
  g.fillStyle = '#6f9a3a'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((Math.sin(i * 2.4) * 12 + 4) * s, (-60 + i * 9) * s, 3.5 * s, 0, 7); g.fill(); }
  g.fillStyle = '#fff'; g.beginPath(); g.arc(-4 * s, -40 * s, 7 * s, 0, 7); g.arc(12 * s, -36 * s, 7 * s, 0, 7); g.fill();
  g.fillStyle = '#111'; g.beginPath(); g.arc(-2 * s, -39 * s, 3 * s, 0, 7); g.arc(14 * s, -35 * s, 3 * s, 0, 7); g.fill();
  g.font = `900 ${20 * s}px Rubik, Arial`; g.textAlign = 'center'; g.fillStyle = RED; g.fillText('SINCE 1931', 0, 88 * s);
  g.restore();
};

export function buildDill({ spots = true } = {}) {
  const v = vehicle(), { root, part } = v;
  const WX = 1.06, WF = 1.55, WR = -1.95;
  // ---------- body: one tall box, step-van style, flat front ----------
  const KW = 2.3, KH = 2.4, KL = 4.8, KC = V(0, .85, -.4);
  const side = s => paint(1024, 512, (g, w, h) => {
    paintJob(g, w, h, s > 0 ? 3 : 5);
    letter(g, 'THE BIG', w * .3, h * .2, 54, RED, CREAM, { rot: -.03 });
    letter(g, 'DILL', w * .42, h * .4, 150, DILL, CREAM, { shadow: 'rgba(31,42,20,.45)', sw: .1 });
    g.font = 'italic 700 26px Georgia, serif'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText('Brzezinski Family Brine · Buffalo, N.Y.', w * .42, h * .56);
    crest(g, w * .82, h * .32, .82);
    if (s < 0) { // serving side: hatch and chalk menu
      const cx = ux(-1.1, KC.z, KL / 2, -1) * w, ww = 1.5 / KL * w;
      g.fillStyle = '#2a2a2a'; g.fillRect(cx - ww / 2 - 10, h * .06, ww + 20, h * .02);
      menuBoard(g, w * .58, h * .08, w * .38, h * .55, { bg: '#22301c', frame: OAK, frameW: 12, title: 'BRINED TODAY', titleSize: 26, titleColor: BRINE, titleStroke: null, ink: '#efe9d8', dots: '#7a8a5a', itemSize: 21, font: '"Comic Sans MS", "Chalkboard SE", Rubik, Arial',
        items: [['Full Sour', '$2'], ['Half Sour', '$2'], ['Fried Spears', '$6'], ['Pickled Egg (1)', '$1.50'], ['Brine, gallon', '$9'], ['Pickle-Back (21+)', '$5']] });
      letter(g, 'ASK ABOUT THE GARLIC', w * .77, h * .7, 22, CREAM, INK, { font: 'Rubik, Arial', weight: 800 });
    }
    arch(g, ux(WF, KC.z, KL / 2, s) * w, h, 120, INK); arch(g, ux(WR, KC.z, KL / 2, s) * w, h, 120, INK);
  });
  const back = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 9);
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(w / 2 - 2, h * .14, 4, h * .62); // roll-up door seam
    for (let y = h * .14; y < h * .76; y += 22) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(w * .06, y, w * .88, 3); }
    letter(g, 'HONK IF YOU', w / 2, h * .25, 34, INK, CREAM); letter(g, 'LOVE BRINE', w / 2, h * .34, 46, DILL, CREAM);
    g.fillStyle = '#fff'; g.fillRect(w * .12, h * .5, w * .76, h * .1); g.font = '800 22px Rubik, Arial'; g.fillStyle = RED; g.textAlign = 'center'; g.fillText('THIS VEHICLE BRAKES FOR CUCUMBERS', w / 2, h * .565);
  });
  const front = paint(512, 512, (g, w, h) => {
    paintJob(g, w, h, 13);
    g.fillStyle = '#0d1b24'; g.fillRect(w * .05, h * .12, w * .9, h * .34); // windshield band (glass part sits over it)
    letter(g, 'BIG DILL', w / 2, h * .06, 44, DILL, CREAM);
    g.fillStyle = '#222'; g.fillRect(w * .28, h * .58, w * .44, h * .18); for (let i = 0; i < 6; i++) { g.fillStyle = '#9aa0a6'; g.fillRect(w * .29, h * (.6 + i * .026), w * .42, h * .012); }
  });
  const roof = paint(256, 512, (g, w, h) => { g.fillStyle = '#d8d0b8'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 24) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(0, y, w, 3); } });
  const box = panelBox(KW, KH, KL, [12, 12, 22], [
    toon('#fff', { map: side(1), vc: true }), toon('#fff', { map: side(-1), vc: true }), toon('#fff', { map: roof, vc: true }),
    toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  box.position.copy(KC); v.panel(box);
  const noseT = paint(256, 128, (g, w, h) => { paintJob(g, w, h, 21); g.fillStyle = '#1c1c1c'; g.fillRect(w * .25, h * .25, w * .5, h * .5); for (let i = 0; i < 5; i++) { g.fillStyle = '#b8bcc0'; g.fillRect(w * .26, h * (.28 + i * .09), w * .48, h * .04); } });
  const nose = panelBox(2.2, .8, .5, [10, 4, 4], toon('#fff', { map: noseT, vc: true })); nose.position.set(0, -.05, 2.08); v.panel(nose);

  // ---------- standard parts ----------
  windshield(v, 2.0, .82, V(0, 1.42, 2.04), -.04);
  doors(v, { x: 1.165, y: .62, z: 1.35, len: .8, h: 1.3, tex: doorTex((g, w, h, s) => paintJob(g, w, h, s), { glassH: .36, decal: (g, w, h) => { g.font = '700 20px Rubik, Arial'; g.fillStyle = INK; g.textAlign = 'center'; g.fillText('NO RIDERS', w / 2, h * .62); g.fillText('(EXCEPT GARLIC)', w / 2, h * .7); } }) });
  bumpers(v, 2.42, -2.88, -.38, 2.36, toon('#2a2a2a'), .3);
  headlights(v, .82, .18, 2.36, { spots, r: .16 });
  taillights(v, 1.0, .1, -2.83, .2, .5);
  mirrors(v, 1.2, 1.2, 1.85);
  plate(v, 'BRINE 1', -2.82, -.15, { ink: DILL, state: 'EMPIRE STATE' });
  flaps(v, 1.05, -.66, -2.55, (g, w, h) => { g.fillStyle = DILL; g.beginPath(); g.ellipse(w / 2, h / 2, 10, 26, 0, 0, 7); g.fill(); });
  exhaust(v, -1.2, .7, -2.0, 1.8, 'Smokestack');

  // ---------- the pickle: nine feet of fiberglass, warts and all ----------
  const pk = new THREE.Group(); pk.position.set(0, 2.82, -.6);
  const skin = paint(512, 256, (g, w, h) => {
    g.fillStyle = DILL; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? 'rgba(130,170,70,.35)' : 'rgba(30,60,20,.25)'; g.fillRect(0, i * h / 14, w, h / 28); } // ridges
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(150,190,90,.5)' : 'rgba(40,70,25,.4)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 4, 0, 7); g.fill(); }
  });
  const body = om(new THREE.CapsuleGeometry(.62, 2.6, 8, 20).rotateX(Math.PI / 2), toon('#fff', { map: skin }), 0, 0, 0, .025); body.scale.set(1, .92, 1); pk.add(body);
  body.rotation.y = .03; // not quite straight. no pickle is.
  const wart = toon('#6f9a3a');
  for (let i = 0; i < 46; i++) { const z = -1.5 + Math.random() * 3, a = Math.random() * Math.PI * 2, rr = .6 * (Math.abs(z) > 1.25 ? Math.cos((Math.abs(z) - 1.25) * 2.2) : 1); pk.add(om(new THREE.SphereGeometry(.06 + Math.random() * .04, 6, 5), wart, Math.cos(a) * rr, Math.sin(a) * rr * .92, z, 0)); }
  // face at the front end: googly eyes, a grin, one raised eyebrow
  for (const s of [1, -1]) {
    const eye = om(new THREE.SphereGeometry(.2, 14, 10), toon('#fff'), s * .26, .32, 1.62, .015); eye.scale.z = .5; pk.add(eye);
    pk.add(om(new THREE.SphereGeometry(.09, 10, 8), toon('#111'), s * .26 + .04, .3, 1.73, 0));
    const brow = om(new THREE.BoxGeometry(.24, .05, .05), toon(INK), s * .26, .56 + (s > 0 ? .06 : 0), 1.6, 0); brow.rotation.z = s * (s > 0 ? -.3 : .1); pk.add(brow);
  }
  const grin = new THREE.Mesh(new THREE.TorusGeometry(.2, .03, 6, 16, Math.PI), toon(INK)); grin.position.set(0, .05, 1.82); grin.rotation.set(-.3, 0, Math.PI); pk.add(grin);
  // a fork stuck in its back, for scale
  const fork = new THREE.Group(); fork.position.set(.1, .5, -1); fork.rotation.set(-.5, 0, .25);
  fork.add(om(new THREE.BoxGeometry(.12, 1.2, .04), chrome(), 0, .6, 0, .01)); for (const x of [-.12, -.04, .04, .12]) fork.add(om(new THREE.BoxGeometry(.03, .4, .03), chrome(), x, 1.38, 0, 0));
  fork.add(om(new THREE.BoxGeometry(.34, .06, .04), chrome(), 0, 1.2, 0, 0)); pk.add(fork);
  posts(pk, [[-.4, -1.2], [.4, -1.2], [-.4, 1.0], [.4, 1.0]], .55);
  part('pickle', 'Giant pickle', pk, { hp: 80, mass: 90, pivot: V(0, 2.2, -.6), swing: { axis: 'x', angle: .35 } });

  // ---------- brine barrels on the rear rack, and a garlic braid ----------
  const rack = new THREE.Group(); rack.position.set(0, -.05, -3.2);
  rack.add(om(new THREE.BoxGeometry(2.1, .08, .7), toon('#3a3a3a'), 0, 0, 0, .01));
  const stave = paint(256, 128, (g, w, h) => { g.fillStyle = OAK; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 22) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x, 0, 2, h); } g.fillStyle = '#2a2a2a'; g.fillRect(0, h * .15, w, 8); g.fillRect(0, h * .8, w, 8); letter(g, 'DILL', w / 2, h * .5, 34, CREAM, null); });
  for (const x of [-.62, .62]) { const b = om(new THREE.CylinderGeometry(.3, .3, .8, 16), toon('#fff', { map: stave }), x, .45, 0); rack.add(b); }
  part('barrels', 'Brine barrels', rack, { hp: 40, mass: 70 });
  const braid = new THREE.Group(); braid.position.set(1.17, 1.6, -1.6);
  for (let i = 0; i < 7; i++) braid.add(om(new THREE.SphereGeometry(.09, 8, 6), toon('#f2ead8'), 0, -i * .14, Math.sin(i) * .03, .01));
  braid.add(om(new THREE.CylinderGeometry(.015, .015, 1.1), toon('#c9b07a'), 0, -.45, 0, 0));
  part('garlic', 'Garlic braid', braid, { hp: 6, mass: 1, pivot: V(1.17, 1.65, -1.6), swing: { axis: 'z', angle: -.7 } });
  // serving hatch awning (green and cream)
  const stripes = paint(128, 256, (g, w, h) => { for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? CREAM : DILL; g.fillRect(0, i * h / 10, w, h / 10 + 1); } });
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(.75, 1.7).rotateX(-Math.PI / 2).translate(-.37, 0, 0), toon('#fff', { map: stripes, side: THREE.DoubleSide }));
  awn.position.set(-1.16, 2.02, 1.05); awn.rotation.z = .35;
  part('awning', 'Awning', awn, { hp: 25, mass: 12, swing: { axis: 'z', angle: .95 } });
  // propane for the fryer: explosive, as tradition demands
  const tank = new THREE.Group(); tank.position.set(1.22, .2, -1.9);
  tank.add(om(new THREE.CapsuleGeometry(.17, .4, 6, 14).rotateX(Math.PI / 2), toon('#f4f1ea'))); tank.add(om(new THREE.TorusGeometry(.18, .02, 6, 20), toon(RED), 0, 0, .15, 0));
  part('propaneL', 'Propane tank', tank, { hp: 25, mass: 20, explosive: true });

  wheelSet(v, [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]], .48, .38, { style: 'steel', rim: '#e8e2cc' });
  v.parts.find(p => p.name === 'exhaust').smokeAt = V(0, 1.8, 0);
  const mounts = { roofA: { pos: V(.72, 2.08, 1.45) }, roofB: { pos: V(-.72, 2.08, 1.45) }, front: { pos: V(0, -.05, 2.6) }, rear: { pos: V(0, 2.08, -2.55), yaw: Math.PI } };
  return { ...v, mounts, roofAt: V(0, 2.05, -.4), fireAt: V(0, .3, 2.1),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.1, .4, .25, V(0, -.05, 2.08)]], mass: 1150, wheelRadius: .48 } };
}
