// El Jefe, built from code. This is a stand-in for a real 3D model: anything that returns the
// same shape ({root, panels, parts, wheels, lights, fireAt}) can replace it, including a .glb
// loaded with GLTFLoader whose nodes follow the naming in MODELS.md.
import * as THREE from 'three';
import { bake } from '../bake.js';
import { toon, chrome, paint, addOutline, panelBox } from '../kit.js';
import { menuBoard } from './vkit.js';

const GREEN = '#1f9d55', DARK = '#13703b', MUSTARD = '#ffc928', RED = '#d8352a';

// Body paint shared by every side: green, darker skirt, mustard stripe, red pinstripe, road grime.
function livery(g, w, h, seed = 1) {
  g.fillStyle = GREEN; g.fillRect(0, 0, w, h);
  g.fillStyle = DARK; g.fillRect(0, h * .8, w, h * .2);
  g.fillStyle = MUSTARD; g.fillRect(0, h * .6, w, h * .07);
  g.fillStyle = RED; g.fillRect(0, h * .69, w, h * .015);
  let s = seed * 9973; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 700; i++) { // grime gets heavier toward the bottom
    const y = h * (1 - rnd() ** 2.2), a = .05 + rnd() * .12 * (y / h);
    g.fillStyle = `rgba(30,25,15,${a})`; g.fillRect(rnd() * w, y, 1 + rnd() * 4, 1 + rnd() * 3);
  }
  for (let i = 0; i < 14; i++) { // chipped paint and little rust spots
    g.fillStyle = `rgba(${120 + rnd() * 40},${60 + rnd() * 20},20,.55)`;
    g.beginPath(); g.arc(rnd() * w, h * (.3 + rnd() * .7), 1.5 + rnd() * 4, 0, 7); g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
  for (let i = 0; i < 10; i++) { const x = rnd() * w, y = rnd() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 20 + rnd() * 60, y + (rnd() - .5) * 8); g.stroke(); }
}
function arch(g, x, h, r) { g.fillStyle = '#0d0d0d'; g.beginPath(); g.arc(x, h, r, Math.PI, 0); g.fill(); g.strokeStyle = '#0a3d20'; g.lineWidth = 6; g.stroke(); }
function sign(g, text, x, y, size, fill, stroke) {
  g.font = `900 ${size}px Bungee, Impact, "Arial Black", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = size * .14; g.strokeStyle = stroke; g.strokeText(text, x, y); g.fillStyle = fill; g.fillText(text, x, y);
}

export function buildElJefe({ spots = true } = {}) {
  const root = new THREE.Group(), panels = [], parts = [], wheels = [], lights = [];
  // Wheel positions (also used by physics). +z is forward, -x is the right-hand (serving) side.
  const WX = 1.06, WF = 2.25, WR = -1.85;
  const ux = (z, cz, half, side) => side > 0 ? (half - (z - cz)) / (2 * half) : ((z - cz) + half) / (2 * half);

  // ---------- kitchen box: one deformable panel with a different painted face per side ----------
  const KW = 2.3, KH = 1.9, KL = 3.9, KC = new THREE.Vector3(0, .5, -.75);
  const left = paint(1024, 500, (g, w, h) => {      // +x side: the logo
    livery(g, w, h, 3);
    sign(g, 'EL JEFE', w * .5, h * .3, 150, MUSTARD, '#6b1a10');
    g.font = '700 34px Rubik, Arial, sans-serif'; g.fillStyle = '#fff6e6'; g.fillText('TACOS  ·  BURRITOS  ·  ¡QUE PIQUE!', w * .5, h * .5);
    g.save(); g.translate(w * .14, h * .3); g.rotate(-.5); g.fillStyle = RED; g.beginPath(); g.ellipse(0, 0, 70, 22, 0, 0, 7); g.fill(); g.fillStyle = '#2b7a2b'; g.fillRect(62, -8, 26, 16); g.restore();
    arch(g, ux(WR, KC.z, KL / 2, 1) * w, h, 140);
  });
  const right = paint(1024, 500, (g, w, h) => {     // -x side: serving window
    livery(g, w, h, 7);
    const cx = ux(-.5, KC.z, KL / 2, -1) * w, ww = 2.0 / KL * w, top = (1.45 - 1.15) / KH * h, bot = (1.45 - .25) / KH * h;
    g.fillStyle = '#222'; g.fillRect(cx - ww / 2 - 10, top - 10, ww + 20, bot - top + 20);
    g.fillStyle = '#ffd98a'; g.fillRect(cx - ww / 2, top, ww, bot - top);
    g.fillStyle = '#8a5a2b'; for (let i = 0; i < 3; i++) g.fillRect(cx - ww / 2, top + 40 + i * 55, ww, 8);           // shelves
    g.fillStyle = '#c0392b'; for (let i = 0; i < 7; i++) g.fillRect(cx - ww / 2 + 30 + i * 60, top + 12, 26, 30);     // sauce bottles
    g.fillStyle = '#fff'; for (let i = 0; i < 6; i++) g.fillRect(cx - ww / 2 + 40 + i * 75, top + 150, 40, 50);       // order tickets
    g.font = '700 30px Rubik, Arial, sans-serif'; g.fillStyle = '#fff6e6'; g.textAlign = 'center'; g.fillText('ORDER HERE  ↑', cx, bot + 40);
    menuBoard(g, cx + ww / 2 + 40, top - 6, w - (cx + ww / 2 + 40) - 30, bot - top + 12, { bg: '#1d1a17', frame: MUSTARD, title: 'MENÚ', titleSize: 34, titleColor: MUSTARD, titleStroke: '#6b1a10', ink: '#fff6e6', dots: '#8a7a60', itemSize: 21,
      items: [['Al Pastor', '$3'], ['Carne Asada', '$3.5'], ['Lengua', '$4'], ['Burrito "Jefe"', '$11'], ['Elote', '$5'], ['Horchata', '$3']] });
    g.save(); g.translate(cx - ww / 2 - 120, top + 70); g.rotate(-.12); g.fillStyle = '#fff6e6'; g.fillRect(-70, -55, 140, 110); g.fillStyle = RED; g.font = '900 26px Bungee, Impact'; g.fillText('CASH', 0, -22); g.fillText('ONLY', 0, 8); g.font = '600 15px Rubik, Arial'; g.fillStyle = '#333'; g.fillText('no checks, no', 0, 34); g.fillText('excuses', 0, 50); g.restore();
    arch(g, ux(WR, KC.z, KL / 2, -1) * w, h, 140);
  });
  const glowR = paint(1024, 500, (g, w, h) => {     // emissive map: only the lit window glows
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    const cx = ux(-.5, KC.z, KL / 2, -1) * w, ww = 2.0 / KL * w, top = (1.45 - 1.15) / KH * h, bot = (1.45 - .25) / KH * h;
    g.fillStyle = '#b07a30'; g.fillRect(cx - ww / 2, top, ww, bot - top);
  });
  const back = paint(512, 420, (g, w, h) => {
    livery(g, w, h, 11);
    g.strokeStyle = '#0c4a26'; g.lineWidth = 5; g.strokeRect(w * .12, h * .08, w * .76, h * .85); g.beginPath(); g.moveTo(w / 2, h * .08); g.lineTo(w / 2, h * .93); g.stroke();
    sign(g, 'HONK IF', w / 2, h * .25, 52, '#fff6e6', '#0c4a26'); sign(g, 'HUNGRY', w / 2, h * .42, 64, MUSTARD, '#6b1a10');
    g.fillStyle = '#fff6e6'; g.fillRect(w * .58, h * .56, w * .26, h * .2); g.fillStyle = '#13703b'; g.font = '700 16px Rubik, Arial'; g.textAlign = 'center';
    g.fillText('HOW\'S MY', w * .71, h * .61); g.fillText('DRIVING?', w * .71, h * .66); g.font = '900 15px Rubik, Arial'; g.fillText('1-800-TACOS', w * .71, h * .72);
  });
  const front = paint(512, 420, (g, w, h) => { livery(g, w, h, 13); });
  const roofMat = toon('#9aa0a6', { vc: true });
  const kitchen = panelBox(KW, KH, KL, [12, 12, 20], [
    toon('#fff', { map: left, vc: true }), toon('#fff', { map: right, emissiveMap: glowR, emissive: '#ffffff', vc: true }),
    roofMat, toon('#1a1a1a', { vc: true }), toon('#fff', { map: front, vc: true }), toon('#fff', { map: back, vc: true })]);
  kitchen.position.copy(KC); root.add(kitchen); panels.push(kitchen);

  // ---------- cab and hood ----------
  const CC = new THREE.Vector3(0, .2, 1.95), CL = 1.5, CH = 1.3;
  const cabSide = s => paint(384, 332, (g, w, h) => { livery(g, w, h, 17 + s); arch(g, ux(WF, CC.z, CL / 2, s) * w, h, 140 * 384 / 1024 * KL / CL * .55); });
  const cabFront = paint(512, 300, (g, w, h) => { livery(g, w, h, 19); g.fillStyle = '#0d1b24'; g.fillRect(w * .06, h * .08, w * .88, h * .45); });
  const cab = panelBox(2.26, CH, CL, [10, 8, 8], [
    toon('#fff', { map: cabSide(1), vc: true }), toon('#fff', { map: cabSide(-1), vc: true }), toon(GREEN, { vc: true }), toon('#1a1a1a', { vc: true }),
    toon('#fff', { map: cabFront, vc: true }), toon(GREEN, { vc: true })]);
  cab.position.copy(CC); root.add(cab); panels.push(cab);
  const hoodTex = paint(256, 128, (g, w, h) => livery(g, w, h, 23));
  const hood = panelBox(2.2, .75, .75, [10, 4, 4], toon('#fff', { map: hoodTex, vc: true }));
  hood.position.set(0, -.075, 3.075); root.add(hood); panels.push(hood);

  // ---------- breakable parts ----------
  // part(): name, mesh/group, where it attaches, hp, mass, extra behaviour
  const part = (name, label, obj, o) => {
    const piv = new THREE.Group(); piv.name = name;
    const pivotAt = o.pivot || obj.position.clone();
    piv.position.copy(pivotAt); obj.position.sub(pivotAt); piv.add(obj); root.add(piv);
    const p = { name, label, root: piv, hp: o.hp, max: o.hp, mass: o.mass || 5, anchor: (o.anchor || pivotAt).clone(), base: piv.position.clone(),
      loose: 0, swing: o.swing || null, glass: o.glass, light: o.light, explosive: o.explosive, wheel: o.wheel, state: 'ok', zone: o.zone || 1 };
    parts.push(p); return p;
  };
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1b3a4b', roughness: .05, metalness: .6, envMapIntensity: 1.4 });

  // windshield (cracks, then shatters)
  const ws = new THREE.Mesh(new THREE.BoxGeometry(2.0, .5, .04), glassMat.clone()); ws.position.set(0, .58, 2.715); ws.rotation.x = -.08;
  part('windshield', 'Windshield', ws, { hp: 22, mass: 8, glass: true });

  // cab doors: swing open on their front hinge before they rip off
  for (const s of [1, -1]) {
    const dt = paint(256, 272, (g, w, h) => {
      livery(g, w, h, 29 + s); g.fillStyle = '#0d1b24'; g.fillRect(w * .08, h * .06, w * .84, h * .42);
      g.strokeStyle = '#0c4a26'; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4); g.fillStyle = '#ccc'; g.fillRect(w * .1, h * .55, w * .2, h * .04);
    });
    const door = panelBox(.05, .85, .8, [1, 6, 6], toon('#fff', { map: dt, vc: true }));
    door.position.set(s * 1.155, .4, 1.62); if (s < 0) door.rotation.y = Math.PI;
    addOutline(door);
    part(s > 0 ? 'doorL' : 'doorR', s > 0 ? 'Left door' : 'Right door', door, { hp: 45, mass: 22, pivot: new THREE.Vector3(s * 1.155, .4, 2.02), swing: { axis: 'y', angle: -s * 1.1 } });
  }

  // bumpers: hang off one end when loose
  for (const [nm, lb, z] of [['bumperF', 'Front bumper', 3.5], ['bumperR', 'Rear bumper', -2.8]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, .22, .24), chrome()); b.position.set(0, -.35, z); b.castShadow = true; addOutline(b);
    part(nm, lb, b, { hp: 45, mass: 25, pivot: new THREE.Vector3(1.1, -.35, z), swing: { axis: 'z', angle: .45 } });
  }
  // grill with chrome bars
  const grill = new THREE.Group(); grill.position.set(0, -.04, 3.46);
  grill.add(new THREE.Mesh(new THREE.BoxGeometry(1.15, .46, .04), toon('#111')));
  for (let i = 0; i < 5; i++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, .035, .05), chrome()); bar.position.y = -.18 + i * .09; grill.add(bar); }
  part('grill', 'Grill', grill, { hp: 35, mass: 12 });

  // headlights: real spotlights that go dark when smashed
  for (const s of [1, -1]) {
    const h = new THREE.Group(); h.position.set(s * .82, .05, 3.46);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .06, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fff7d6', emissive: '#fff0c0', emissiveIntensity: 3 }));
    const ringM = new THREE.Mesh(new THREE.TorusGeometry(.16, .025, 8, 20), chrome()); h.add(lens, ringM);
    let L = null; if (spots) { L = new THREE.SpotLight('#fff0cc', 18, 30, .45, .5, 1.2); L.position.set(0, 0, .1); L.target.position.set(0, -1.2, 10); h.add(L, L.target); lights.push(L); }
    part(s > 0 ? 'headL' : 'headR', s > 0 ? 'Left headlight' : 'Right headlight', h, { hp: 12, mass: 3, glass: true, light: L });
  }
  // taillights
  for (const s of [1, -1]) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(.26, .36, .05), new THREE.MeshStandardMaterial({ color: '#ff2a2a', emissive: '#ff1a1a', emissiveIntensity: 2 }));
    t.position.set(s * .95, -.1, -2.73);
    part(s > 0 ? 'tailL' : 'tailR', s > 0 ? 'Left taillight' : 'Right taillight', t, { hp: 10, mass: 2, glass: true });
  }
  // side mirrors
  for (const s of [1, -1]) {
    const m = new THREE.Group(); m.position.set(s * 1.13, .62, 2.55);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .32).rotateZ(Math.PI / 2), chrome()); arm.position.x = s * .16;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(.06, .32, .2), toon('#111')); glass.position.x = s * .34; m.add(arm, glass);
    part(s > 0 ? 'mirrorL' : 'mirrorR', s > 0 ? 'Left mirror' : 'Right mirror', m, { hp: 10, mass: 4 });
  }

  // serving side: awning (flaps down when loose) and counter with sauce bottles
  // stripes run across the truck; the scalloped edge is the outer (u=0) edge
  const stripes = paint(128, 256, (g, w, h) => {
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#fff6e6' : RED; g.fillRect(0, i * h / 9, w, h / 9 + 1); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-4, (i + .5) * h / 9, h / 20, 0, 7); g.fill(); }
  });
  const awnGeo = new THREE.PlaneGeometry(.8, 2.3).rotateX(-Math.PI / 2).translate(-.4, 0, 0);
  const awn = new THREE.Mesh(awnGeo, toon('#fff', { map: stripes, side: THREE.DoubleSide, alphaTest: .5 }));
  awn.position.set(-1.16, 1.28, -.5); awn.rotation.z = .35; awn.castShadow = true;
  part('awning', 'Awning', awn, { hp: 25, mass: 15, swing: { axis: 'z', angle: .95 } });
  const counter = new THREE.Group(); counter.position.set(-1.31, .26, -.5);
  counter.add(new THREE.Mesh(new THREE.BoxGeometry(.32, .05, 2.0), chrome()));
  [['#c0392b', -.6], ['#2e8b3a', -.45], ['#c0392b', .5], ['#f39c12', .65]].forEach(([c, z]) => {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(.04, .045, .2, 10), toon(c)); b.position.set(0, .12, z); counter.add(b);
  });
  const napkin = new THREE.Mesh(new THREE.BoxGeometry(.14, .16, .1), chrome()); napkin.position.set(0, .1, 0); counter.add(napkin);
  part('counter', 'Counter', counter, { hp: 30, mass: 10, pivot: new THREE.Vector3(-1.16, .26, -.5), swing: { axis: 'z', angle: .5 } });

  // THE TACO. Big, heavy, the best thing to knock off.
  const taco = new THREE.Group(); taco.position.set(0, 2.32, -.75);
  const shellTex = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#f2b84b'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(${150 + Math.random() * 40},${90 + Math.random() * 30},20,${.25 + Math.random() * .4})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 5, 0, 7); g.fill(); }
  });
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(.78, .78, 2.5, 28, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), toon('#fff', { map: shellTex, side: THREE.DoubleSide }));
  shell.castShadow = true; taco.add(shell);
  const meat = new THREE.Mesh(new THREE.CylinderGeometry(.6, .6, 2.3, 20, 1, false, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), toon('#7a3d1c')); meat.position.y = .12; taco.add(meat);
  const lettuce = toon('#57c13b'), tomato = toon('#e8392b'), cheese = toon('#ffd84a');
  for (let i = 0; i < 26; i++) {
    const z = -1.15 + i * .092, l = new THREE.Mesh(new THREE.IcosahedronGeometry(.16 + Math.random() * .06, 0), lettuce); l.position.set((Math.random() - .5) * 1.05, .12 + Math.random() * .1, z); taco.add(l);
    if (i % 3 === 0) { const t = new THREE.Mesh(new THREE.BoxGeometry(.18, .08, .18), tomato); t.position.set((Math.random() - .5) * .8, .24, z); t.rotation.y = Math.random(); taco.add(t); }
    if (i % 2 === 0) { const c = new THREE.Mesh(new THREE.BoxGeometry(.04, .04, .3), cheese); c.position.set((Math.random() - .5) * .9, .26, z); c.rotation.y = Math.random() * 3; taco.add(c); }
  }
  for (const z of [-.9, .9]) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .5), chrome()); post.position.set(0, -.72, z); taco.add(post); }
  part('taco', 'Giant taco', taco, { hp: 70, mass: 70, pivot: new THREE.Vector3(0, 1.45, -.75), swing: { axis: 'x', angle: .35 } });

  // exhaust stack (puffs smoke), roof A/C unit, rear propane tanks (they explode), ladder, plate, mud flaps
  const ex = new THREE.Group(); ex.position.set(1.22, 1.05, 1.05);
  ex.add(new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 1.7, 14), chrome()));
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.11, .09, .14, 14), toon('#222')); cap.position.y = .88; ex.add(cap);
  const exP = part('exhaust', 'Exhaust stack', ex, { hp: 30, mass: 10, pivot: new THREE.Vector3(1.2, .2, 1.05), swing: { axis: 'z', angle: -.6 } });
  const ac = new THREE.Group(); ac.position.set(.45, 1.63, -2.05);
  const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.0, .35, .8), toon('#d8dde2')); acBox.castShadow = true; addOutline(acBox); ac.add(acBox);
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(.28, .28, .04, 20), toon('#333')); fan.position.y = .18; ac.add(fan);
  part('ac', 'Roof A/C', ac, { hp: 35, mass: 30 });
  for (const s of [1, -1]) {
    const tank = new THREE.Group(); tank.position.set(s * .62, .2, -2.92);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(.17, .4, 6, 14), toon('#f4f1ea')); body.castShadow = true; addOutline(body); tank.add(body);
    const valve = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .1), chrome()); valve.position.y = .4; tank.add(valve);
    const band = new THREE.Mesh(new THREE.TorusGeometry(.175, .015, 6, 20).rotateX(Math.PI / 2), toon(RED)); tank.add(band);
    part(s > 0 ? 'propaneL' : 'propaneR', s > 0 ? 'Left propane tank' : 'Right propane tank', tank, { hp: 25, mass: 20, explosive: true });
  }
  const lad = new THREE.Group(); lad.position.set(0, .55, -2.76);
  for (const x of [-.2, .2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 1.8), chrome()); r.position.x = x; lad.add(r); }
  for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .4).rotateZ(Math.PI / 2), chrome()); r.position.y = -.75 + i * .3; lad.add(r); }
  part('ladder', 'Ladder', lad, { hp: 20, mass: 8, pivot: new THREE.Vector3(.2, 1.45, -2.76), swing: { axis: 'z', angle: .5 } });
  const plateTex = paint(256, 128, (g, w, h) => {
    g.fillStyle = '#f6f1e2'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b3a8a'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.font = '900 64px "Arial Black", Impact, sans-serif'; g.fillStyle = '#1b3a8a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JEFE 01', w / 2, h / 2 + 6);
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(.5, .25, .02), [toon('#ccc'), toon('#ccc'), toon('#ccc'), toon('#ccc'), toon('#fff', { map: plateTex }), toon('#ccc')]);
  plate.rotation.y = Math.PI; plate.position.set(0, -.12, -2.92);
  part('plate', 'License plate', plate, { hp: 8, mass: 1, pivot: new THREE.Vector3(0, -.02, -2.92), swing: { axis: 'x', angle: .6 } });
  for (const s of [1, -1]) {
    const flapTex = paint(64, 96, (g, w, h) => { g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.beginPath(); g.ellipse(w / 2, h / 2, 12, 30, .3, 0, 7); g.fill(); });
    const flap = new THREE.Mesh(new THREE.BoxGeometry(.04, .42, .38), toon('#fff', { map: flapTex })); flap.position.set(s * 1.06, -.7, -2.45);
    part(s > 0 ? 'flapL' : 'flapR', s > 0 ? 'Left mud flap' : 'Right mud flap', flap, { hp: 8, mass: 2 });
  }

  // ---------- wheels (positioned by the physics each frame) ----------
  const tireMat = toon('#1c1c1c'), rimMat = toon('#8d939a');
  [[WX, WF], [-WX, WF], [WX, WR], [-WX, WR]].forEach(([x, z], i) => {
    const g = new THREE.Group(); root.add(g);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(.47, .47, .38, 28).rotateZ(Math.PI / 2), tireMat); tire.castShadow = true; addOutline(tire, .015); g.add(tire);
    for (let k = 0; k < 14; k++) { // chunky tread blocks
      const tb = new THREE.Mesh(new THREE.BoxGeometry(.36, .05, .12), tireMat); const a = k / 14 * Math.PI * 2;
      tb.position.set(0, Math.cos(a) * .47, Math.sin(a) * .47); tb.rotation.x = a; g.add(tb);
    }
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.27, .27, .4, 20).rotateZ(Math.PI / 2), rimMat); g.add(rim);
    const hc = new THREE.Mesh(new THREE.CylinderGeometry(.22, .2, .04, 20).rotateZ(Math.PI / 2), chrome()); hc.position.x = Math.sign(x) * .21;
    for (let k = 0; k < 5; k++) { const nut = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .04, 6).rotateZ(Math.PI / 2), toon('#555')); const a = k / 5 * Math.PI * 2; nut.position.set(Math.sign(x) * .02, Math.cos(a) * .12, Math.sin(a) * .12); hc.add(nut); }
    const hub = new THREE.Group(); hub.add(hc); g.add(hub);
    bake(hub); bake(g, { keep: [hub] });
    wheels.push({ group: g, pos: new THREE.Vector3(x, -.25, z), hubcap: hub, r: .47 });
  });

  exP.smokeAt = new THREE.Vector3(0, 1.8, 0);
  const mounts = { roofA: { pos: new THREE.Vector3(0, .98, 1.95) }, roofB: { pos: new THREE.Vector3(-.2, 1.66, .85) }, front: { pos: new THREE.Vector3(0, -.1, 3.78) }, rear: { pos: new THREE.Vector3(-.45, 1.66, -2.35), yaw: Math.PI } };
  return { root, panels, parts, wheels, lights, mounts, roofAt: new THREE.Vector3(0, 1.45, -.75), fireAt: new THREE.Vector3(0, .35, 3.1), exhaustTop: new THREE.Vector3(1.22, 2.0, 1.05),
    physics: { boxes: [[KW / 2, KH / 2, KL / 2, KC], [1.13, CH / 2, CL / 2, CC], [1.1, .375, .375, new THREE.Vector3(0, -.075, 3.075)]], mass: 950, wheelRadius: .47 } };
}
