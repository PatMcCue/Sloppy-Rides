// The armoury: 17 weapons, two slots per truck. Ammo weapons fire shots and need ammo pickups;
// gear weapons (saw, ram, flamethrower...) run off a meter that drains with use and refills from pickups.
import * as THREE from 'three';
import { Box, Cyl, Ball, Cone } from './shape.js';
import * as CANNON from 'cannon-es';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, chrome, addOutline } from './kit.js';
import { bake } from './bake.js';
import { sfx } from './fx.js';
import { SawVoice, audioReady } from './audio.js';
import { colaJetMesh } from './water.js';
import { noodleMat, splatMat } from './sauce.js';
import { pantryMat, halfGeo, pullRope, wheelGeometry, pailGeometry, strapGeometry, drip, slab, merge } from './cheesekit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const bratGeo = new THREE.CapsuleGeometry(.4, 2.6, 6, 12).rotateX(Math.PI / 2), bratMat = toon('#9a4a2a');
const barrelGeo = new Cyl(.3, .3, .8, 12), barrelMat = toon('#7a5230');
const glowM = c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(4) });
const o = m => { m.castShadow = true; addOutline(m, .015); return m; };
const box = (w, h, d, c) => o(new THREE.Mesh(new Box(w, h, d), typeof c === 'string' ? toon(c) : c));
const tube = (r, l, c, x = 0, y = 0, z = 0) => { const m = o(new THREE.Mesh(new Cyl(r, r, l, 12).rotateX(Math.PI / 2), typeof c === 'string' ? toon(c) : c)); m.position.set(x, y, z); return m; };

// where on a truck each weapon bolts on: 'roof' (two spots), 'front', 'rear'
export const WEAPONS = [
  { id: 'fry', name: 'Fry Cannon', kind: 'ammo', max: 300, start: 300, pickup: 120, hold: true, cd: .08, where: 'roof', blurb: 'Twin-barrel spud gun. Hold to spray crinkle-cuts.',
    build() { const g = new THREE.Group(); g.add(box(.5, .3, .6, '#d8352a')); for (const s of [-.12, .12]) g.add(tube(.07, .9, chrome(), s, .05, .55)); const basket = box(.4, .25, .3, '#ffd23f'); basket.position.set(0, .28, -.1); g.add(basket); return g; } },
  { id: 'rocket', name: 'Hot Sauce Rockets', kind: 'ammo', max: 10, start: 6, pickup: 3, cd: .4, where: 'roof', blurb: 'Homing chili rockets. Big boom, small aim required.',
    build() { const g = new THREE.Group(); g.add(box(.7, .45, .9, '#2a2a2a')); for (let i = 0; i < 4; i++) { const t = tube(.09, .2, glowM('#ff5a2a'), -.17 + (i % 2) * .34, -.1 + Math.floor(i / 2) * .2, .46); g.add(t); } return g; } },
  { id: 'mine', name: 'Grease Mines', kind: 'ammo', max: 6, start: 4, pickup: 2, cd: .4, where: 'rear', blurb: 'Drop a pan of hot grease. Anything heavy rolls over it: boom.',
    build() { const g = new THREE.Group(); g.add(box(.9, .45, .5, '#5a4a2a')); const s = box(.6, .06, .3, '#222'); s.position.set(0, -.25, -.1); g.add(s); return g; } },
  { id: 'mortar', name: 'Popcorn Mortar', kind: 'ammo', max: 8, start: 5, pickup: 2, cd: 1, where: 'roof', blurb: 'Lobs a shell that bursts into popping kernels. Hits things behind cover.',
    build() { const g = new THREE.Group(); g.add(box(.5, .2, .5, '#c4161c')); const t = tube(.17, .8, '#f4efe4', 0, .35, .1); t.rotation.x = -.9; g.add(t); return g; } },
  { id: 'meatball', name: 'Meatball Launcher', kind: 'ammo', max: 16, start: 10, pickup: 5, cd: .3, where: 'roof', blurb: 'Heavy bouncing meatballs. Real physics, real dents.',
    build() { const g = new THREE.Group(); const h = o(new THREE.Mesh(new Ball(.32, 12, 10), toon('#7a3d1c'))); h.position.y = .25; g.add(h, tube(.13, .8, chrome(), 0, .05, .4)); return g; } },
  { id: 'harpoon', name: 'Corn Dog Harpoon', kind: 'ammo', max: 6, start: 4, pickup: 2, cd: 1.2, where: 'front', blurb: 'Skewers whatever it hits and drags it along behind you.',
    build() { const g = new THREE.Group(); g.add(box(.3, .3, .5, '#3a3a3a')); const d = tube(.07, 1, '#c98a3a', 0, .05, .6); g.add(d); const tip = o(new THREE.Mesh(new Cone(.09, .25, 8).rotateX(Math.PI / 2), chrome())); tip.position.set(0, .05, 1.2); g.add(tip); return g; } },
  { id: 'waffle', name: 'Waffle Discs', kind: 'ammo', max: 20, start: 12, pickup: 6, cd: .35, where: 'roof', blurb: 'Waffles flung flat and fast. They bounce off walls and keep going.',
    build() { const g = new THREE.Group(); g.add(box(.8, .16, .8, '#2a2a2e')); for (let i = 0; i < 4; i++) { const w = o(new THREE.Mesh(waffleGeo, foodMat)); w.position.set(0, .16 + i * .15, 0); w.rotation.y = i * .4; w.scale.setScalar(.75); g.add(w); } const arm = box(.14, .14, .7, '#8a8f96'); arm.position.set(.34, .2, .4); g.add(arm); return g; } },
  { id: 'popper', name: 'Jalapeño Poppers', kind: 'ammo', max: 10, start: 6, pickup: 3, cd: .7, where: 'roof', blurb: 'Lobs a stuffed pepper. It bounces twice, then bursts into flaming cheese.',
    build() { const g = new THREE.Group(); g.add(box(.6, .3, .6, '#3f7a2a')); const t = tube(.24, .8, chrome(), 0, .3, .25); t.rotation.x = -.45; g.add(t); const p = o(new THREE.Mesh(popperGeo, foodMat)); p.position.set(0, .48, .62); p.rotation.x = -.45; p.scale.setScalar(.8); g.add(p); return g; } },
  { id: 'shotgun', name: 'Chili Shotgun', kind: 'ammo', max: 24, start: 14, pickup: 6, cd: .7, where: 'front', blurb: 'Nine chili peppers at once. Brutal up close, useless far away.',
    build() { const g = new THREE.Group(); for (const s of [-.14, .14]) g.add(tube(.1, .9, '#2a2a2a', s, 0, .3)); const st = box(.55, .22, .3, '#7a4a2a'); st.position.z = -.15; g.add(st); return g; } },
  { id: 'flame', name: 'Flame Grill', kind: 'meter', max: 100, start: 100, pickup: 45, hold: true, drain: 22, where: 'front', blurb: 'A propane grill with a nozzle. Sets things on fire. Fuel meter.',
    build() { const g = new THREE.Group(); const grill = box(.7, .35, .4, '#1d1d22'); g.add(grill); for (let i = 0; i < 4; i++) { const b = box(.68, .02, .02, chrome()); b.position.set(0, .18, -.15 + i * .1); g.add(b); } g.add(tube(.08, .5, chrome(), 0, 0, .4)); const pilot = new THREE.Mesh(new Ball(.05), glowM('#4aa0ff')); pilot.position.set(0, 0, .67); g.add(pilot); return g; } },
  { id: 'freeze', name: 'Freezer Ray', kind: 'meter', max: 100, start: 100, pickup: 45, hold: true, drain: 25, where: 'roof', blurb: 'An ice-cream freezer that shoots its cold. Shatters what it freezes. Charge meter.',
    build() { const g = new THREE.Group(); g.add(box(.6, .45, .5, '#e8f4ff')); const frost = box(.64, .06, .54, '#f6fcff'); frost.position.y = .25; g.add(frost); for (let k = 0; k < 6; k++) { const ic = o(new THREE.Mesh(new Cone(.03, .1 + (k * 37 % 5) * .025, 5).rotateX(Math.PI), toon('#d4f2ff'))); ic.position.set(-.25 + k * .1, -.27, .26); g.add(ic); } const dish = o(new THREE.Mesh(new Cone(.28, .3, 16, 1, true).rotateX(-Math.PI / 2), toon('#7fd6ff', { side: THREE.DoubleSide }))); dish.position.set(0, .1, .4); g.add(dish); const c = new THREE.Mesh(new Ball(.07), glowM('#7fd6ff')); c.position.set(0, .1, .42); g.add(c); return g; } },
  { id: 'soda', name: 'Soda Geyser', kind: 'meter', max: 100, start: 100, pickup: 50, cd: 1.1, cost: 34, where: 'roof', blurb: 'Shakes a two-ton Fry-Cola, pops the cap and hoses whatever is in front of you clear across the lot. Soaked trucks skid.',
    build() { const g = new THREE.Group(); const b = o(new THREE.Mesh(new Cyl(.28, .28, 1, 14).rotateX(Math.PI / 2), toon('#c4161c'))); g.add(b); const neck = o(new THREE.Mesh(new Cyl(.1, .28, .35, 14).rotateX(Math.PI / 2), toon('#c4161c'))); neck.position.z = .65; g.add(neck); const lab = box(.58, .2, .5, '#fff'); g.add(lab); return g; } },
  { id: 'melt', name: 'Cheese Pull', kind: 'ammo', max: 14, start: 8, pickup: 4, cd: .75, where: 'roof', blurb: 'A grilled cheese that pulls apart in the air. The halves whirl round a rope of hot cheddar and wrap up whoever they catch: half speed, no boost.',
    build() { // a spring-loaded cutting board, one sandwich drawn back on it and already stringing
      const g = new THREE.Group(), L = [slab(new Box(.72, .12, .95), 'wood'), slab(new Box(.78, .05, .1), 'crust').translate(0, .07, -.36), slab(new Box(.78, .05, .1), 'crust').translate(0, .07, .36)];
      for (const s of [-1, 1]) L.push(sandGeo.clone().scale(.78, .78, .78).rotateY(s * Math.PI / 2).translate(s * .13, .28, .05));
      L.push(pullGeo.clone().scale(.34, .09, .12).translate(0, .3, .05), pullGeo.clone().scale(.34, .06, .08).translate(0, .28, .28), drip(.2, .035).translate(.2, .02, .48), drip(.13, .03).translate(-.12, .02, .48));
      g.add(o(new THREE.Mesh(merge(L), pantryMat())));
      for (const s of [-1, 1]) { const arm = tube(.03, .95, chrome(), s * .42, .1, .08); g.add(arm); const c = new THREE.CatmullRomCurve3(Array.from({ length: 49 }, (_, k) => V(Math.cos(k * .8) * .06, Math.sin(k * .8) * .06, -.36 + k * .012))), sp = new THREE.Mesh(new THREE.TubeGeometry(c, 60, .013, 4), toon('#d2321e')); sp.position.set(s * .42, .1, .02); g.add(sp); const claw = box(.05, .26, .09, chrome()); claw.position.set(s * .42, .2, .5); claw.rotation.x = -.3; g.add(claw); }
      bake(g); return g; } },
  { id: 'soup', name: 'Soup of the Day', kind: 'ammo', max: 8, start: 5, pickup: 2, cd: .95, where: 'roof', blurb: 'Lobs a bucket of boiling tomato soup. It scalds whoever it lands on, then the puddle keeps simmering for anyone who drives in.',
    build() { // a pail on a lit burner, with a ladle cocked over it like a catapult
      const g = new THREE.Group(); g.add(box(.7, .1, .7, '#2f2b2a')); const ring = new THREE.Mesh(new THREE.TorusGeometry(.22, .022, 6, 24).rotateX(Math.PI / 2), glowM('#4aa0ff')); ring.position.y = .075; g.add(ring);
      for (const s of [-1, 1]) for (const z of [-.2, .2]) { const leg = box(.05, .1, .05, '#1c1a1a'); leg.position.set(s * .2, .1, z); g.add(leg); }
      const L = [soupGeo.clone().scale(.92, .92, .92).translate(0, .38, 0)]; // the ladle: a wooden handle, a steel bowl, today's soup in it
      const bowl = new THREE.LatheGeometry([[0, -.13], [.09, -.115], [.16, -.05], [.185, .03], [.17, .035], [.14, -.03], [0, -.06]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
      L.push(slab(new Cyl(.026, .032, 1.0, 10).rotateX(1.2), 'wood').translate(.3, .72, .2), slab(bowl, 'steel').translate(.3, .9, .72), slab(new THREE.CylinderGeometry(.155, .15, .02, 18), 'soup').translate(.3, .915, .72));
      g.add(o(new THREE.Mesh(merge(L), pantryMat())));
      for (const s of [-1, 1]) { const st = box(.05, .62, .07, chrome()); st.position.set(.3 + s * .07, .36, -.02); g.add(st); } const pin = tube(.03, .24, '#d2321e'); pin.rotation.set(0, Math.PI / 2, 0); pin.position.set(.3, .67, -.02); g.add(pin);
      bake(g); return g; } },
  { id: 'press', name: 'Panini Press', kind: 'meter', max: 100, start: 100, pickup: 50, cd: 1.5, cost: 22, where: 'front', blurb: 'A red-hot sandwich press bolted to the bumper. Snap it shut on a tailgate: it bites, holds on, sizzles, then spits them out with grill marks.',
    build() { // a diner sandwich press: ribbed iron, hot elements between the ribs, a domed steel lid, last customer still dripping
      const g = new THREE.Group(), iron = toon('#34302e'), glow = glowM('#ff4a12'); glow.color.multiplyScalar(.32);
      const plate = r => { const p = new THREE.Group(), b = box(1.72, .13, 1.08, iron); b.position.z = .52; p.add(b); for (let i = 0; i < 9; i++) { const x = -.72 + i * .18, k = new THREE.Mesh(new Box(.085, .09, .98), iron); k.position.set(x, r * .09, .52); k.castShadow = true; p.add(k); if (i < 8) { const e = new THREE.Mesh(new Box(.05, .03, .94), glow); e.position.set(x + .09, r * .068, .52); p.add(e); } } return p; };
      const low = plate(1); low.position.y = -.12; g.add(low); const under = box(1.6, .12, .96, chrome()); under.position.set(0, -.11, .5); low.add(under);
      const jaw = plate(-1); jaw.name = 'jaw'; jaw.position.y = .12; jaw.rotation.x = -.5;
      const lid = o(new THREE.Mesh(new Cyl(.62, .62, 1.62, 28, 1, false, -.92, 1.84).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).scale(1, .55, 1).translate(0, -.14, .52), chrome())); jaw.add(lid);
      const L = [slab(new Box(.62, .03, .3), 'badge').rotateX(.02).translate(0, .225, .5)]; for (const [x, l, k] of [[-.62, .2, .045], [-.4, .11, .035], [.1, .16, .04], [.55, .24, .05]]) L.push(drip(l, k).translate(x, -.04, 1.05));
      jaw.add(o(new THREE.Mesh(merge(L), pantryMat())));
      const h = tube(.055, 1.0, '#d2321e'); h.rotation.set(0, Math.PI / 2, 0); h.position.set(0, .2, 1.2); jaw.add(h); for (const s of [-.42, .42]) { const st = box(.07, .07, .3, chrome()); st.position.set(s, .13, 1.1); st.rotation.x = -.35; jaw.add(st); const kn = o(new THREE.Mesh(new Ball(.075, 12, 10), toon('#1c1a1a'))); kn.position.set(s * 1.24, .2, 1.2); jaw.add(kn); } g.add(jaw);
      const hinge = tube(.09, 1.8, chrome()); hinge.rotation.set(0, Math.PI / 2, 0); g.add(hinge); for (const s of [-1, 1]) { const cap = tube(.12, .1, '#d2321e'); cap.rotation.set(0, Math.PI / 2, 0); cap.position.x = s * .88; g.add(cap); const on = new THREE.Mesh(new Ball(.035), glowM('#ff3a1a')); on.position.set(s * .7, -.12, 1.08); g.add(on); }
      bake(jaw); bake(g, { keep: [jaw] }); return g; } },
  { id: 'saw', name: 'Tortilla Saw', kind: 'meter', max: 100, start: 100, pickup: 50, hold: true, drain: 6, where: 'front', blurb: 'A spinning steel comal on the bumper. Hold to spin; carves anything it touches. Blade meter.',
    build() { const g = new THREE.Group(); const arm = box(.2, .2, .5, '#2a2a2a'); g.add(arm); const blade = o(new THREE.Mesh(new Cyl(.62, .62, .05, 24), new THREE.MeshStandardMaterial({ color: '#c8ccd0', metalness: .9, roughness: .3 }))); blade.position.set(0, .05, .55); blade.name = 'spin'; for (let i = 0; i < 12; i++) { const t = box(.12, .05, .06, '#e8e8e8'); const a = i / 12 * Math.PI * 2; t.position.set(Math.cos(a) * .64, 0, Math.sin(a) * .64); t.rotation.y = -a; blade.add(t); } g.add(blade); return g; } },
  { id: 'ram', name: 'Rotisserie Ram', kind: 'meter', max: 100, start: 100, pickup: 50, cd: 1.5, cost: 25, where: 'front', blurb: 'A spit-roast spike plow. Doubles ram damage, shields your nose. Tap to charge forward.',
    build() { const g = new THREE.Group(); const plate = box(2.2, .55, .15, '#3a3a3a'); g.add(plate); for (let i = 0; i < 5; i++) { const s = o(new THREE.Mesh(new Cone(.09, .55, 8).rotateX(Math.PI / 2), chrome())); s.position.set(-.9 + i * .45, 0, .32); g.add(s); } const spit = tube(.05, 2.3, '#8a5a2a'); spit.rotation.set(0, Math.PI / 2, 0); spit.position.set(0, .35, 0); g.add(spit); return g; } },
];
export const weaponById = id => WEAPONS.find(w => w.id === id);
// trigger feel per weapon: [strong motor, weak motor, ms, fade curve]; hold: a buzz for as long as it fires
const KICK = {
  fry: [.04, .3, 55], rocket: [.3, .45, 200], mine: [.22, .12, 160], mortar: [.55, .28, 240, 1.4], meatball: [.45, .3, 170],
  harpoon: [.28, .5, 160], shotgun: [.7, .65, 210, 1.5], soda: [.25, .45, 260, 1], ram: [.8, .5, 380, 1.1],
  waffle: [.2, .4, 110], popper: [.45, .3, 190], melt: [.3, .4, 160], soup: [.45, .25, 200], press: [.7, .5, 240, 1.3],
  flame: Object.assign([.05, .28], { hold: true }), freeze: Object.assign([0, .2], { hold: true }),
};

// Bolt the chosen weapons onto a built truck model. Returns the mounted groups (slot order).
export function mountWeapons(model, ids, spots) {
  const used = new Set(), out = ids.map(() => null);
  // things that only work touching the other truck (the saw, the spike plow) claim the bumper first; a nozzle or a
  // barrel that has to give it up goes on the roof. (Flame Grill + Rotisserie Ram used to put the spikes on the roof.)
  const FRONT_FIRST = { saw: 0, ram: 0, press: 0 }, order = ids.map((id, i) => i).sort((a, b) => (FRONT_FIRST[ids[a]] ?? 1) - (FRONT_FIRST[ids[b]] ?? 1));
  for (const i of order) {
    const id = ids[i], w = weaponById(id); if (!w) continue;
    const pref = w.where === 'roof' ? ['roofA', 'roofB', 'front', 'rear'] : w.where === 'front' ? ['front', 'roofA', 'roofB'] : ['rear', 'roofB', 'roofA'];
    const spot = pref.find(s => !used.has(s) && spots[s]); used.add(spot);
    const g = w.build(); g.position.copy(spots[spot].pos); if (spots[spot].yaw) g.rotation.y = spots[spot].yaw;
    g.userData.weapon = id; g.userData.spot = spot; model.root.add(g); out[i] = g;
  }
  return out;
}

const fryGeo = new Box(.13, .13, .62), fryMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd23f').multiplyScalar(1.6) });
const pepGeo = new Cone(.12, .45, 6).rotateX(Math.PI / 2), pepMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff4a2a').multiplyScalar(1.5) });
const rocketParts = (() => { const g = new THREE.Group(); g.add(tube(.11, .9, '#d8352a')); const n = new THREE.Mesh(new Cone(.11, .3, 10).rotateX(Math.PI / 2), toon('#2e8b3a')); n.position.z = .6; g.add(n); const gl = new THREE.Mesh(new Ball(.12, 8, 8), glowM('#ffb040')); gl.position.z = -.5; g.add(gl); return g; })();
const shellGeo = new Ball(.22, 10, 8), shellMat = toon('#f4efe4'), kernelGeo = new THREE.DodecahedronGeometry(.12), kernelMat = toon('#fff6c8');
const ballGeo = new Ball(.3, 14, 10), ballMat = toon('#7a3d1c'), dogGeo = new THREE.CapsuleGeometry(.08, .7, 4, 8).rotateX(Math.PI / 2), dogMat = toon('#c98a3a');
const mineGeo = new Cyl(.38, .44, .14, 16), mineMat = toon('#2a2418'), ledGeo = new Ball(.06), ledMat = glowM('#ff2020');
const _r = new THREE.Raycaster(), _d = new THREE.Vector3();
let ropeGeo = null, ropeMat = null;
// Waffle Discs and Jalapeño Poppers: one vertex-coloured mesh each
const paintGeo = (geo, color, at) => { const g = geo.index ? geo.toNonIndexed() : geo; g.deleteAttribute('uv'); if (at) g.translate(...at); const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const foodMat = toon('#ffffff', { vc: true });
const waffleGeo = (() => { // a round waffle: toasted rim, raised ridges on both faces, a pat of butter
  const R = .55, L = [paintGeo(new THREE.CylinderGeometry(R, R, .08, 28), '#c98a3c'), paintGeo(new THREE.TorusGeometry(R, .06, 6, 28).rotateX(Math.PI / 2), '#a8642a')];
  for (let i = -2; i <= 2; i++) { const x = i * .19, l = 2 * Math.sqrt(R * R - x * x) - .04; L.push(paintGeo(new THREE.BoxGeometry(.05, .15, l), '#e6b055', [x, 0, 0]), paintGeo(new THREE.BoxGeometry(l, .15, .05), '#e6b055', [0, 0, x])); }
  L.push(paintGeo(new THREE.BoxGeometry(.2, .07, .2), '#ffe98a', [.04, .1, .03])); return mergeGeometries(L);
})();
const popperGeo = (() => { // half a jalapeño, stuffed, points forward: green pepper, molten cheese on top, a stem behind
  const L = [paintGeo(new THREE.SphereGeometry(.3, 14, 10).scale(1, .85, 1.9), '#3f8a2c'), paintGeo(new THREE.SphereGeometry(.25, 12, 8).scale(1, .6, 1.75), '#ffb52e', [0, .17, .02]), paintGeo(new THREE.CylinderGeometry(.04, .07, .26, 7).rotateX(Math.PI / 2), '#7a9a3a', [0, 0, -.66])];
  for (let i = 0; i < 9; i++) L.push(paintGeo(new THREE.IcosahedronGeometry(.06), '#d9963c', [Math.sin(i * 2.4) * .22, -.06 + Math.cos(i * 3.1) * .13, -.42 + i * .1])); // breading
  return mergeGeometries(L);
})();
// Cheddar's, all cut from one painted sheet (cheesekit.js): half a grilled cheese (corner forward, cut edge at the back),
// the pull between two of them, the straps on a truck that's been caught, a pail of soup, and the whole wheel
const sandGeo = halfGeo(), pullGeo = pullRope(), strapGeo = strapGeometry(), soupGeo = pailGeometry(), WHEEL_R = 1.45, WHEEL_W = 1.05, wheelGeo = wheelGeometry(WHEEL_R, WHEEL_W);
// what the soup leaves: a glossy orange puddle with croutons, basil and a swirl of cream
let _soupMat = null;
function soupMat() {
  if (_soupMat) return _soupMat;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.scale(2, 2);
  const blob = (r, col) => { x.fillStyle = col; x.beginPath(); for (let k = 0; k <= 60; k++) { const a = k / 60 * Math.PI * 2, rr = r * (.9 + .07 * Math.sin(a * 5 + 1) + .05 * Math.sin(a * 9)); x.lineTo(128 + Math.cos(a) * rr, 128 + Math.sin(a) * rr); } x.fill(); };
  blob(122, 'rgba(168,44,12,.9)'); blob(112, 'rgba(216,78,28,.97)'); { const s = x.createRadialGradient(118, 116, 8, 128, 128, 108); s.addColorStop(0, 'rgba(255,138,66,.95)'); s.addColorStop(.6, 'rgba(236,98,40,.75)'); s.addColorStop(1, 'rgba(216,78,28,0)'); blob(108, s); }
  x.lineCap = 'round'; for (const [a, b, r, w] of [[3.5, 4.5, 101, 4], [4.7, 4.95, 101, 4], [.5, 1.1, 96, 3]]) { x.strokeStyle = 'rgba(255,226,190,.8)'; x.lineWidth = w; x.beginPath(); x.arc(128, 128, r, a, b); x.stroke(); } // the wet edge catching the light
  x.strokeStyle = 'rgba(255,238,206,.85)'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); for (let k = 0; k < 90; k++) { const a = k * .13, r = 8 + k * .75; x.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } x.stroke();
  for (let i = 0; i < 9; i++) { x.save(); x.translate(128 + Math.cos(i * 2.4) * (34 + i * 7), 128 + Math.sin(i * 2.4) * (34 + i * 7)); x.rotate(i); x.fillStyle = 'rgba(110,30,6,.5)'; x.fillRect(-7, -6, 21, 21); x.fillStyle = '#8a4a18'; x.fillRect(-9, -9, 20, 20); x.fillStyle = '#e8b464'; x.fillRect(-10, -10, 18, 18); x.fillStyle = '#6b3410'; x.fillRect(-10, -5, 18, 2.5); x.fillRect(-10, 1, 18, 2.5); x.restore(); }
  for (let i = 0; i < 7; i++) { x.fillStyle = '#3a7a2c'; x.beginPath(); x.ellipse(128 + Math.cos(i * 1.7 + 1) * (28 + i * 10), 128 + Math.sin(i * 1.7 + 1) * (28 + i * 10), 10, 5, i, 0, 7); x.fill(); x.strokeStyle = '#9ad070'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(128 + Math.cos(i * 1.7 + 1) * (28 + i * 10) - Math.cos(i) * 8, 128 + Math.sin(i * 1.7 + 1) * (28 + i * 10) - Math.sin(i) * 8); x.lineTo(128 + Math.cos(i * 1.7 + 1) * (28 + i * 10) + Math.cos(i) * 8, 128 + Math.sin(i * 1.7 + 1) * (28 + i * 10) + Math.sin(i) * 8); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return (_soupMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: .42, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const puddleGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
// The lobbed weapons: how fast they leave, how much lift, and (popper) how it hops. Shared by the shot itself and by
// Loadout.landing(), which works out where it will come down for the aiming target. World gravity is 20.
const LOB = { meatball: { sp: 50, up: 5 }, popper: { sp: 25, up: 7, hops: 2 }, soup: { sp: 27, up: 7 } }, LOB_G = 20;
const hop = (v, n) => { v.addScaledVector(n, -1.55 * v.dot(n)); v.x *= .5; v.z *= .5; }; // a popper's bounce: lively up, slow along
const _ray = new CANNON.RaycastResult(), _a = new CANNON.Vec3(), _b = new CANNON.Vec3();
// the first wall, rock or trunk between two points (props are found by Game.castRay, floors and terrain by heightAt)
function wallBetween(g, from, to) {
  _ray.reset(); g.W.raycastClosest(_a.set(from.x, from.y, from.z), _b.set(to.x, to.y, to.z), { collisionFilterMask: 1, skipBackfaces: true }, _ray);
  if (!_ray.hasHit || _ray.body.mass !== 0 || _ray.body.userData?.breakable) return null;
  return { p: V().copy(_ray.hitPointWorld), n: V().copy(_ray.hitNormalWorld), mat: _ray.body.userData?.mat };
}
const floorAt = (g, x, z) => Math.max(g.heightAt(x, z), g.waterAt?.(x, z) ?? -Infinity);
// one of everything that can appear mid-match, so its shader is compiled before the first shot
export function warmupGroup() {
  const g = new THREE.Group(), add = (geo, mat) => g.add(new THREE.Mesh(geo, mat));
  add(fryGeo, fryMat); add(pepGeo, pepMat); g.add(rocketParts.clone()); add(shellGeo, shellMat); add(kernelGeo, kernelMat); add(ballGeo, ballMat); add(dogGeo, dogMat); add(mineGeo, mineMat); add(ledGeo, ledMat); add(waffleGeo, foodMat); add(popperGeo, foodMat); add(sandGeo, pantryMat()); add(puddleGeo, soupMat());
  for (const [geo, mat] of [[new THREE.CapsuleGeometry(.02, .5, 2, 4), noodleMat], [new THREE.PlaneGeometry(1, 1), splatMat()]]) { const im = new THREE.InstancedMesh(geo, mat, 1); im.setMatrixAt(0, new THREE.Matrix4()); g.add(im); } g.add(colaJetMesh());
  add(new THREE.IcosahedronGeometry(.45, 1), glowM('#bff0ff')); add(new Cyl(.08, .08, 1, 8, 1, true), glowM('#9ae6ff'));
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V(0, 1, 0)]), new THREE.LineBasicMaterial({ color: '#c98a3a' })));
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true;
  const cracked = new THREE.Mesh(new Box(1, 1, .1), new THREE.MeshStandardMaterial({ color: '#1b3a4b', roughness: .05, metalness: .6, emissiveMap: t, emissive: '#fff' })); cracked.castShadow = true; g.add(cracked);
  g.add(new THREE.Mesh(cracked.geometry, new THREE.MeshStandardMaterial({ color: '#fff7d6', map: t, emissiveMap: t, emissive: '#fff', roughness: .08, metalness: .2 }))); // a cracked headlight
  g.traverse(o => { if (o.isMesh) o.castShadow = o.material !== _soupMat; });
  return g;
}

const tip = (bc, f) => bc.clone().addScaledVector(f, .62);
const WOOD = ['#d9b47c', '#c89a5e', '#e8cf9c', '#b8864c'], BARK = ['#5a3a22', '#4a2e1a', '#6e4a2c'], LEAF = ['#3f6e2e', '#4b7a34', '#5a8a3a', '#355f28', '#6a9a40'],
  NEEDLE = ['#2a4a2a', '#2f5230', '#3a5e30', '#5a6e2a'], PLAST = ['#f2f2ee', '#c4161c', '#2a6ab0', '#e8b020', '#2a8a4a'], CLOTH = ['#e8e0cc', '#c4161c', '#2f6fb0', '#e8b020', '#7a8a3a'],
  STONE = ['#8a8680', '#a29c92', '#6e6a64'], SHAV = ['#c8ccd0', '#9aa0a6', '#e0d0b0'], HAY = ['#d8c070', '#c8a850', '#e8d890'];
const pick = a => a[Math.random() * a.length | 0];
let slatMat = null, slatGeo = null;
// what comes out of the cut, by material. Rates are per second at full bite, thinned when the particle budget is low.
function sawSpray(g, B, dt, tv, L) {
  const { at, mat, k, f, side } = B, fx = g.fx, q = ((fx.budget || 5200) < 2000 ? .5 : 1) * k * dt, up = V(0, 1, 0);
  const n = r => { const x = r * q; return (x | 0) + (Math.random() < x % 1 ? 1 : 0); };
  // the blade's front edge runs toward one side of the truck: most of what it cuts leaves that way, kicked up and back
  // (a quarter of it comes off the other side of the blade, so it reads from the chase camera whichever way you turn)
  const spray = (sp, spread = .4, lift = .5) => side.clone().multiplyScalar(Math.random() < .25 ? -.8 : 1).addScaledVector(f, -.55).addScaledVector(up, lift + .35).add(V(rnd(-spread, spread), rnd(-spread * .5, spread), rnd(-spread, spread))).normalize().multiplyScalar(sp).addScaledVector(tv, .8);
  const T = (L.sawT || (L.sawT = {})), every = (key, gap) => { if ((T[key] || 0) > g.time) return false; T[key] = g.time + gap * rnd(.7, 1.3); return true; };
  const chips = (cols, r, o = {}) => { for (let j = n(r); j--;) fx.chip(at, spray(rnd(o.lo ?? 4, o.hi ?? 9), o.spread ?? .45, o.lift ?? .6), pick(cols), o); };
  const dust = (tint, r, size = .35) => { for (let j = n(r); j--;) fx.emit('dust', at.clone().add(V(rnd(-.15, .15), rnd(-.1, .15), rnd(-.15, .15))), { vel: spray(rnd(1.5, 3.5), .6, .4), size, grow: size * 3.5, life: rnd(.7, 1.3), tint, opacity: .5, grav: .3 }); };
  const sparks = (r, hot = 1) => { // streaks, stretched along the way they fly
    for (let j = n(r); j--;) {
      const v = spray(rnd(9, 22) * hot, .4, .6), life = rnd(.3, .8) * hot, sz = rnd(.12, .2) * (.7 + hot * .3);
      fx.emit('spark', at, { vel: v, size: sz, grow: sz * .45, life, streak: .06 * hot, opacity: 1 });
    }
  };
  const slat = (len, col) => { // a real splinter, a physics stick that clatters away
    if ((g.debris?.length || 0) > 120) return; slatGeo = slatGeo || new Box(.08, .035, 1); slatMat = slatMat || toon('#c89a5e');
    const m = new THREE.Mesh(slatGeo, slatMat); m.scale.z = len; m.position.copy(at); m.rotation.set(rnd(0, 3), rnd(0, 3), rnd(0, 3)); m.castShadow = true;
    const b = new CANNON.Body({ mass: 1.5, material: g.mats.debris }); b.addShape(new CANNON.Box(new CANNON.Vec3(.04, .02, len * .45)));
    b.position.set(at.x, at.y, at.z); b.quaternion.set(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w); const v = spray(rnd(5, 9), .5, .9);
    b.velocity.set(v.x, v.y, v.z); b.angularVelocity.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14)); b.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, b);
  };
  switch (mat) {
    case 'metal': // a rooster tail of sparks, white-hot at the cut, shavings, a wisp of hot smoke, and it lights up what's around it
      sparks(260); chips(SHAV, 16, { needle: true, size: .5, lo: 3, hi: 7, life: 2 });
      if (Math.random() < .7) fx.emit('flash', at, { size: rnd(.7, 1.1), grow: .3, life: .06, opacity: .9 });
      if (every('light', .09)) fx.light(at, 0xffa040, 12 * k, .16, 9);
      if (Math.random() < q * 5) fx.emit('smoke', at, { vel: V(0, 1.2, 0), size: .3, grow: 1.4, life: 1.2, shade: .35, rise: 1 });
      if (every('clang', .32)) sfx.metalHit(.32 + k * .2, at, { against: 'metal', glance: 1, heavy: .4, key: 'mh-saw' });
      if (every('ping', .11)) sfx.hitMat('metal', at);
      break;
    case 'wood': // chips and sawdust out of the cut; every so often a whole splinter cracks off
      chips(WOOD, 100, { lo: 3, hi: 8, size: 1.5 }); chips(WOOD, 24, { needle: true, size: 1.4 }); dust('#dcc394', 30, .4);
      if (every('slat', .5)) slat(rnd(.4, .9)); if (every('crack', .28)) sfx.impact('wood', rnd(.5, .9), at);
      break;
    case 'tree': case 'pine': { // bark and blond chips from the trunk, and the crown shakes loose needles or leaves from overhead
      chips(BARK, 45, { lo: 3, hi: 7, size: 1.5 }); chips(WOOD, 60, { lo: 3, hi: 8, size: 1.4 }); dust('#d4b888', 22, .4);
      const crown = at.clone().add(V(0, rnd(2, 4.5), 0));
      for (let j = n(mat === 'pine' ? 70 : 45); j--;) fx.chip(crown.clone().add(V(rnd(-1.6, 1.6), rnd(-.6, .6), rnd(-1.6, 1.6))), V(rnd(-1, 1), rnd(-1, .5), rnd(-1, 1)), pick(mat === 'pine' ? NEEDLE : LEAF), mat === 'pine' ? { needle: true, flutter: .7, size: 1.3, life: 6 } : { flutter: 1, size: 1.3, life: 6 });
      if (every('slat', .7)) slat(rnd(.3, .6)); if (every('crack', .4)) sfx.impact('wood', rnd(.5, .8), at);
      if (every('tree', .7)) sfx.treeHit(at, .45, .8); if (every('rustle', .45)) sfx.rustle(crown, .6);
      break;
    }
    case 'leaves': // a hedge trimmer from hell: shredded leaves and twigs
      chips(LEAF, 150, { flutter: 1, size: 1.4, lo: 3, hi: 8, life: 5 }); chips(['#5a3a22', '#6e4a2c'], 20, { needle: true, size: 1.2 }); dust('#5a7a3a', 12, .25);
      if (every('rustle', .22)) sfx.rustle(at, .9);
      break;
    case 'stone': // concrete or rock: a grey cloud, grit, chips and a few short orange sparks
      dust(pick(['#a8a29a', '#b4ac9e']), 40, .5); sparks(50, .6); chips(STONE, 26, { lo: 3, hi: 7, size: 1.2 });
      for (let j = n(3); j--;) fx.chunk(at.clone(), spray(rnd(3, 7), .5, .7));
      if (every('grit', .13)) sfx.hitMat('stone', at); if (every('crack', .5)) sfx.impact('stone', .5, at);
      break;
    case 'plastic': chips(PLAST, 60, { lo: 3, hi: 8, size: 1.3 }); dust('#e8e4dc', 10, .25); if (every('tock', .18)) sfx.hitMat('plastic', at); break;
    case 'glass': for (let j = n(16); j--;) fx.chunk(at.clone(), spray(rnd(3, 7), .5, .7), true); sparks(20, .5); if (every('glass', .2)) sfx.hitMat('glass', at); break;
    case 'hay': chips(HAY, 60, { needle: true, flutter: .6, size: 1.4, life: 5 }); dust('#d8c890', 20); if (every('rustle', .3)) sfx.rustle(at, .6); break;
    case 'cloth': chips(CLOTH, 50, { flutter: 1, size: 1.5, life: 5 }); if (every('rustle', .35)) sfx.rustle(at, .4); break;
    case 'snow': for (let j = n(30); j--;) fx.emit('mist', at, { vel: spray(rnd(2, 5), .6, .6), size: .4, grow: 1.4, life: 1, tint: '#ffffff', opacity: .7 }); chips(['#ffffff', '#eef6ff'], 30, { flutter: .5, size: .6 }); break;
    case 'soft': { // a saguaro gives green pulp; a gull gives feathers
      const gull = /gull/i.test(B.what?.name || '');
      chips(gull ? ['#ffffff', '#e8e8e8', '#9aa0a6'] : ['#5a8a3a', '#7aa04a', '#c8d890'], 50, gull ? { flutter: 1, size: .8, life: 6 } : { size: .8 });
      if (!gull) for (let j = n(20); j--;) fx.emit('water', at, { vel: spray(rnd(3, 6), .5, .6), size: .14, grow: .3, life: .6, tint: '#7aa04a' });
      if (every('thunk', .3)) sfx.impact('soft', .5, at); break;
    }
    default: sparks(40); dust('#9a948a', 10);
  }
}

const AIMED = { fry: 1, shotgun: 1, harpoon: 1, freeze: 1, meatball: 1, flame: 1, waffle: 1, melt: 1 };
export class Loadout {
  constructor(game, truck, ids, character) {
    Object.assign(this, { game, truck, character });
    this.slots = ids.map(id => { const w = weaponById(id); return { w, ammo: w.start, cd: 0, on: false }; });
    this.mounts = mountWeapons(truck.m, ids, truck.m.mounts);
    for (const g of this.mounts) g?.traverse(o => { if (o.isMesh && !o.userData.outline) { o.userData.truck = truck; truck.rayMeshes.push(o); } });
    this.sigCd = 0; this.sigMax = character.sig.cd || 12; this.prev = {}; this.ropes = []; this.jets = []; this.bites = []; this.vapAcc = 0;
    this.ramSlot = this.slots.find(s => s.w.id === 'ram');
    truck.ram = this.ramSlot; // the truck asks this when it takes a hit on the nose
    // the spikes stick out past the bumper: give them a collider, so the spike tips touch first (not the grille behind them)
    const ri = this.slots.indexOf(this.ramSlot), rm = this.mounts[ri];
    if (rm && rm.userData.spot === 'front' && truck.body) {
      const tip = rm.position.z + .6, back = rm.position.z - .1, hz = (tip - back) / 2;
      const B = truck.body, I = B.inertia.clone(), iI = B.invInertia.clone(); // same handling as without it: keep the old inertia
      B.addShape(new CANNON.Box(new CANNON.Vec3(1.05, .22, hz)), new CANNON.Vec3(0, rm.position.y + .05, back + hz));
      B.inertia.copy(I); B.invInertia.copy(iI); B.updateInertiaWorld(true); truck._noseZ = Math.max(truck.noseZ, tip);
    }
  }
  nose(off = 3.9, up = .35) { return this.truck.m.root.localToWorld(V(0, up, off)); }
  fwd() { return V(0, 0, 1).applyQuaternion(this.truck.m.root.quaternion); }
  mountPos(i) { const m = this.mounts[i]; return m ? m.getWorldPosition(V(0, 0, 0)) : this.nose(); }
  refill(frac = 1) { for (const s of this.slots) s.ammo = Math.min(s.w.max, s.ammo + Math.ceil(s.w.pickup * frac)); }

  update(dt, inp) {
    const t = this.truck; this.sigCd -= dt;
    const keys = ['fire1', 'fire2']; this.sawBite = null;
    this.slots.forEach((s, i) => {
      s.cd -= dt; const held = inp[keys[i]] && !t.dead, tap = held && !this.prev[keys[i]];
      s.on = false;
      if (!held) return;
      if ((t.jammed || 0) > this.game.time) { if (tap && t.isPlayer) sfx.denied(); return; } // cited: weapons closed for inspection
      if (s.w.kind === 'meter' && s.w.hold) { if (s.ammo > 0) { s.on = true; s.ammo = Math.max(0, s.ammo - s.w.drain * dt); this.use(s, i, dt); } else if (tap) sfx.click(); return; }
      if ((s.w.hold ? held : tap) && s.cd <= 0) {
        const cost = s.w.cost || 1; if (s.ammo < cost) { if (tap) sfx.click(); return; }
        s.ammo -= cost; s.cd = s.w.cd; this.use(s, i, dt);
      }
    });
    if (inp.special && !this.prev.special && this.sigCd <= 0 && !t.dead && !this.noSig) { const n0 = this.game.shots.length; this.game.focus(t, null, 'sig'); this.character.sig.fn(this); for (let k = n0; k < this.game.shots.length; k++) this.trail(this.game.shots[k], 'sig'); this.game.focus(t, null); this.sigCd = this.sigFree > 0 ? (this.sigFree--, 1) : this.sigMax; t.feel?.(.5, .55, 280, 1.4); }
    this.prev = { ...inp };
    // spinning saw blade animation
    this.sawTick(dt);
    this.slots.forEach((s, i) => { const m = this.mounts[i]?.getObjectByName('spin'); if (m) m.rotation.y += dt * (s.on ? 40 : 0); if (s.w.id === 'freeze' && this.mounts[i] && !t.dead) this.vapor(i, dt, s.on); });
    this.tickRopes(dt); this.tickJets(dt); this.tickPress(dt);
  }

  use(s, i, dt) {
    const g = this.game, n0 = g.shots.length, d0 = g.dyn.length; g.focus(this.truck, null, s.w.id);
    this.fire(s, i, dt);
    for (let k = n0; k < g.shots.length; k++) this.trail(g.shots[k], s.w.id);
    if (s.w.id === 'meatball' && g.dyn.length > d0) { const d = g.dyn[g.dyn.length - 1]; this.trail({ m: d.obj }, 'meatball', 1.6); if (this.truck.fighter?.human) this.muzzle(d.obj.position, this.fwd(), .6); }
    if (s.w.id === 'mine' && g.mines.length) g.mines[g.mines.length - 1].w = 'mine';
    g.focus(this.truck, null);
  }
  // a ribbon behind the shot: bright for a player's, thin for one coming at a player, none for rivals' own scraps
  trail(sh, id, secs) { const g = this.game, own = this.truck.fighter?.human; sh.w = id; if (sh.tr) return; sh.tr = true; if (own || (g.fx.dim === 1 && id !== 'fry')) g.trails?.follow(sh.m, id, own ? 1 : .4, secs, own ? own - 1 : -1); }
  fire(s, i, dt) {
    const g = this.game, f0 = this.fwd(), from = this.mountPos(i).add(f0.clone().multiplyScalar(.8));
    // aim help: guns on a tall roof fired dead level and sailed over a low truck up close. With a rival in the brackets
    // (Game.aimOf: a narrow cone ahead), straight-shooting weapons point at its middle instead.
    let f = f0;
    if (AIMED[s.w.id]) { const tg = g.aimOf?.({ truck: this.truck, loadout: this }); if (tg) { const d = tg.truck.center().sub(from).normalize(); if (d.dot(f0) > .9) f = d; } }
    switch (s.w.id) {
      case 'fry': { const d = f.clone(); d.x += rnd(-.02, .02); d.y += rnd(-.01, .02); d.normalize(); this.shot(fryGeo, fryMat, from, d, 70, { life: .8, dmg: 5, trail: 'spark', trailK: .5 }); this.muzzle(from, f, .7); sfx.gun(from); break; }
      case 'rocket': this.rocket(from, f); break;
      case 'mine': this.mine(); break;
      case 'mortar': { const d = f.clone().setY(.75).normalize(); this.shot(shellGeo, shellMat, from.add(V(0, .4, 0)), d, 24, { life: 4, grav: 20, onHit: at => this.popcorn(at) }); this.muzzle(from, f, 1); sfx.thud(.6, from); sfx.launch(from); break; }
      case 'meatball': { const m = new THREE.Mesh(ballGeo, ballMat); m.castShadow = true; m.position.copy(from); const b = new CANNON.Body({ mass: 45, material: g.mats.debris }); b.addShape(new CANNON.Sphere(.3)); b.position.copy(from); const v = this.lob('meatball', from, f0); b.velocity.set(v.x, v.y, v.z); b.userData = { ignoreDamage: false, mass: 400, by: this.truck }; const dball = g.dynamic(m, b, { life: 6 }); sfx.thud(.4);
        if (g.sauce) { g.sauce.track(dball); const nn = 2 + (Math.random() < .5); for (let k = 0; k < nn; k++) g.sauce.fling(from, v.clone().multiplyScalar(rnd(.45, .8)).add(V(rnd(-2.5, 2.5), rnd(0, 3), rnd(-2.5, 2.5)))); }
        for (let k = 0; k < 7; k++) g.fx.emit('sauce', from.clone(), { vel: v.clone().multiplyScalar(rnd(.3, .7)).add(V(rnd(-2, 2), rnd(0, 2.5), rnd(-2, 2))), size: rnd(.12, .22), grow: .3, life: rnd(.4, .7) });
        break; }
      case 'waffle': this.waffle(from, f); break;
      case 'popper': this.popper(from, f0); break;
      case 'melt': this.cheesePull(from, f); break;
      case 'soup': this.soup(from, f0); break;
      case 'press': this.press(i, f0); break;
      case 'harpoon': this.shot(dogGeo, dogMat, from, f === f0 ? f.clone().setY(.03).normalize() : f.clone(), 60, { life: 1, dmg: 15, onHit: (at, d, hit) => this.skewer(hit, at, d) }); this.muzzle(from, f, .6); sfx.whoosh(from); sfx.gun(from); break;
      case 'shotgun': for (let k = 0; k < 9; k++) { const d = f.clone().applyAxisAngle(V(0, 1, 0), rnd(-.14, .14)); d.y += rnd(-.03, .05); this.shot(pepGeo, pepMat, from, d.normalize(), 70, { life: .35, dmg: 7, push: 140, trail: k % 3 ? null : 'fire', trailK: .6 }); } this.muzzle(from, f, 1.4); sfx.boom(.25, from); sfx.gun(from); this.game.fx.shake = Math.max(this.game.fx.shake, .15); break;
      case 'flame': {
        for (let k = 0; k < 4; k++) g.fx.emit('fire', from.clone(), { vel: f.clone().multiplyScalar(rnd(17, 24)).add(V(rnd(-2.3, 2.3), rnd(-.5, 1.8), rnd(-2.3, 2.3))).add(V().copy(this.truck.body.velocity)), size: .48, grow: 2.7, life: .5 });
        this.cone(from, f, 10.8, .36, br => { br.hit(br.center(), f, 45 * dt, .1, 'fire', this.truck); if (br.burn && !br.burning) br.ignite(); });
        if (Math.random() < dt * 8) sfx.flame(from); break;
      }
      case 'freeze': {
        const hit = g.castRay(from, f, 30, this.truck), end = hit ? hit.point : from.clone().addScaledVector(f, 30);
        if (!this.beam) { this.beam = new THREE.Mesh(new Cyl(.17, .17, 1, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5), glowM('#9ae6ff')); g.S.add(this.beam); }
        this.beam.visible = true; this.beamT = .05; this.beam.position.copy(from); this.beam.lookAt(end); this.beam.scale.set(1, 1, from.distanceTo(end));
        if (Math.random() < dt * 7) sfx.zap(from);
        if (Math.random() < .6) g.fx.emit('mist', end.clone(), { vel: V(rnd(-1, 1), 1, rnd(-1, 1)), size: .5, grow: 1.5, life: .6 });
        const lite = (g.fx.budget || 5200) < 2000, puffs = dt * 60 * (lite ? 2 : 5);
        for (let q = 0; q < puffs; q++) g.fx.emit('mist', from.clone().lerp(end, Math.random()), { vel: V(rnd(-.8, .8), rnd(-1.2, .3), rnd(-.8, .8)), size: rnd(.25, .45), grow: rnd(1.1, 1.9), life: rnd(.6, 1.2), tint: '#e6f7ff', opacity: .7, grav: 1.4 }); // dry-ice vapour boiling off the beam and sinking
        if (hit && Math.random() < .5) g.fx.emit('flash', end.clone(), { size: .9, grow: .5, life: .06, tint: '#bff0ff', opacity: .8 });
        const tr = hit?.object.userData.truck; if (tr) { tr.hit(end, f, 30 * dt, 0, 'freeze', this.truck); tr.frozen = Math.max(tr.frozen, .5); this.frostbite(tr, end, f, dt, lite); if (Math.random() < .5) g.fx.emit('mist', tr.center().add(V(rnd(-1.2, 1.2), 1.8, rnd(-1.2, 1.2))), { vel: V(rnd(-.5, .5), rnd(1, 2.2), rnd(-.5, .5)), size: .5, grow: 1.6, life: .9, tint: '#dff6ff', opacity: .8 }); } // frost steams off the roof of whoever you're freezing
        const br = hit?.object.userData.breakable; if (br) { br.hit(end, f, 30 * dt, .05, 'freeze'); br.frozen = (br.frozen || 0) + dt; if (br.frozen > 1.2 && !br.broken) { br.hp -= 25; br.frozen = 0; sfx.glass(); for (let k = 0; k < 8; k++) g.fx.chunk(end.clone(), V(rnd(-3, 3), rnd(2, 5), rnd(-3, 3)), true); if (br.hp <= 0) br.smash(); } }
        break;
      }
      case 'soda': this.jets.push({ i, t: 0, hits: new Set() }); sfx.fizz(from); break;
      case 'saw': {
        const tip = this.mountPos(i).add(f.clone().multiplyScalar(.6)); let near = null;
        this.cone(tip, f, 2.6, .2, br => { br.hit(tip, f, 70 * dt, .25, 'crash', this.truck); br.push(tip, f, 30); s.ammo = Math.max(0, s.ammo - 14 * dt); near = br; });
        this.sawFind(i, f, near, s, dt);
        break;
      }
      case 'ram': { const b = this.truck.body; sfx.launch(from); sfx.flame(from); b.applyImpulse(new CANNON.Vec3(f.x * 9000, 600, f.z * 9000)); for (let k = 0; k < 10; k++) g.fx.emit('fire', this.truck.m.root.localToWorld(V(rnd(-1, 1), 0, -3.2)), { vel: f.clone().multiplyScalar(-8), size: .5, grow: 1, life: .3 }); sfx.whoosh(); break; }
    }
    this.kick(s.w.id); s.firedT = g.time;
  }
  // how a lobbed weapon leaves the truck: onto the rival in the brackets (leading it), else straight ahead
  lob(id, from, f, tg = this.game.aimOf?.({ truck: this.truck, loadout: this })) {
    const L = LOB[id], tv = this.truck.body.velocity;
    if (!tg) return f.clone().multiplyScalar(L.sp).add(V(tv.x, L.up + tv.y, tv.z));
    const c = tg.truck.center(), o = tg.truck.body.velocity, sp = L.sp + Math.max(0, tv.x * f.x + tv.z * f.z); let T = 0, at = c;
    for (let i = 0; i < 3; i++) { T = Math.max(.12, Math.hypot(at.x - from.x, at.z - from.z) / sp); at = c.clone().add(V(o.x * T * .9, 0, o.z * T * .9)); }
    return at.sub(from).multiplyScalar(1 / T).add(V(0, LOB_G * T / 2, 0));
  }
  // where a lobbed weapon would come down if fired now, for the aiming target hitfx.js draws: { at, lock } or null
  landing(tg) {
    const g = this.game, t = this.truck, i = this.slots.findIndex(s => LOB[s.w.id]), s = this.slots[i];
    if (!s || s.ammo < 1 || t.dead || g.over || (t.jammed || 0) > g.time) return null;
    if (tg) { const c = tg.truck.center(); return { at: c.setY(Math.min(c.y, floorAt(g, c.x, c.z) + .1)), lock: true }; }
    if (this._land && g.time - this._landT < .05 && g.time >= this._landT) return this._land; // 20 times a second is plenty
    const f = this.fwd(), p = this.mountPos(i).addScaledVector(f, .8), v = this.lob(s.w.id, p, f, null), n = V(); let hops = LOB[s.w.id].hops || 0, at = null;
    for (let k = 0; k < 80 && !at; k++) {
      const q = p.clone().addScaledVector(v, .04); q.y -= LOB_G * .0008; v.y -= LOB_G * .04;
      const w = wallBetween(g, p, q), gy = floorAt(g, q.x, q.z);
      if (w || q.y < gy + .25) { if (w) { q.copy(w.p).addScaledVector(w.n, .1); n.copy(w.n); } else { q.y = gy + .3; n.set(0, 1, 0); } if (hops-- > 0) hop(v, n); else at = q; }
      p.copy(q);
    }
    this._landT = g.time; const e = at || p; e.y = Math.min(e.y, floorAt(g, e.x, e.z) + .1); return (this._land = { at: e, lock: false });
  }
  waffle(from, f) { // a thrown disc: settles to bumper height, skims the ground, and glances off walls
    const g = this.game, by = this.truck, tv = by.body.velocity, m = new THREE.Mesh(waffleGeo, foodMat); m.castShadow = true; m.position.copy(from); g.S.add(m);
    const v = f.clone().setY(0).normalize().multiplyScalar(48 + Math.max(0, tv.x * f.x + tv.z * f.z) * .6); v.y = f.y * 48; let life = 2.4, skips = 4;
    const crumble = (at, n = 12) => { for (let k = 0; k < n; k++) g.fx.emit('sauce', at.clone(), { vel: V(rnd(-4, 4), rnd(1, 5), rnd(-4, 4)), size: rnd(.12, .26), grow: .12, life: rnd(.5, .9), tint: k % 3 ? '#d99a45' : '#ffe08a' }); };
    sfx.whoosh(from); sfx.launch(from); this.muzzle(from, f, .5);
    g.shots.push({ m, by, step: dt => {
      const p = m.position; if ((life -= dt) <= 0) { crumble(p, 6); return false; }
      m.rotation.y += dt * 26; m.rotation.z = Math.sin(life * 9) * .08;
      const want = floorAt(g, p.x, p.z) + 1; v.y += (Math.max(-14, Math.min(14, (want - p.y) * 7)) - v.y) * Math.min(1, dt * 9);
      const len = v.length() * dt, dir = v.clone().normalize(), hit = g.castRay(p, dir, len + .5, by), wall = wallBetween(g, p, p.clone().addScaledVector(dir, len + .5));
      if (hit && (!wall || hit.distance <= wall.p.distanceTo(p))) {
        const at = hit.point.clone(), tr = hit.object.userData.truck, br = tr || hit.object.userData.breakable;
        if (br) { br.hit(at, dir, 34, .5, 'gun', by); br.push(at, dir, tr ? 1400 : 260); }
        crumble(at); sfx.thud(.5, at); if (tr) { sfx.hitMat('metal', at); g.shotLanded(by, 'waffle', at, dir, true, tr); } g.fx.sparks(at, 5, dir.clone().negate());
        if (!br || tr || !br.broken) return false;
        v.multiplyScalar(.85); p.addScaledVector(dir, len); return true; // sliced clean through a light prop
      }
      if (wall) {
        if (wall.n.y > .5) { p.addScaledVector(dir, len); p.y = Math.max(p.y, wall.p.y + .6); return true; } // a ramp or a deck: ride up it
        if (skips-- <= 0) { crumble(wall.p); return false; }
        const n = wall.n.setY(0).normalize(); v.addScaledVector(n, -2 * v.dot(n)).multiplyScalar(.92); p.copy(wall.p).addScaledVector(n, .6);
        // off the wall it leans toward a rival if one is roughly that way, so bank shots pay off
        const h = v.clone().setY(0).normalize(); let best = null, bd = .82;
        for (const t of g.trucks) { if (t === by || t.dead || t.ghost > 0) continue; const to = t.center().sub(p).setY(0); if (to.length() > 45) continue; const d = to.normalize().dot(h); if (d > bd) { bd = d; best = to; } }
        if (best) { const sp = Math.hypot(v.x, v.z), d = h.lerp(best, .6).normalize(); v.x = d.x * sp; v.z = d.z * sp; }
        crumble(wall.p, 4); g.fx.sparks(wall.p, 6, n); sfx.hitMat(wall.mat === 'pine' ? 'wood' : wall.mat || 'stone', wall.p); return true;
      }
      p.addScaledVector(v, dt); return true;
    } });
  }
  popper(from, f) { // a stuffed jalapeño: hops twice, or goes off on the first truck it meets, and throws burning cheese
    const g = this.game, by = this.truck, m = new THREE.Mesh(popperGeo, foodMat); m.castShadow = true; m.position.copy(from); g.S.add(m);
    const v = this.lob('popper', from, f), up = V(0, 1, 0); let hops = LOB.popper.hops, life = 4; const spin = rnd(5, 8);
    sfx.thud(.5, from); sfx.launch(from); this.muzzle(from, f, .9);
    const burst = at => {
      g.blastAt(at, .5, null, by); sfx.flame(at);
      for (let k = 0; k < 26; k++) { const a = Math.random() * 6.3, s = rnd(4, 9), d = V(Math.cos(a) * s, rnd(3, 8), Math.sin(a) * s); g.fx.emit(k % 3 ? 'sauce' : 'fire', at.clone().add(V(0, .3, 0)), k % 3 ? { vel: d, size: rnd(.25, .5), grow: .3, life: rnd(.7, 1.1), tint: '#ffb52e' } : { vel: d.multiplyScalar(.7), size: .5, grow: 1.4, life: .55 }); }
      if (!g.level.noGroundFire) for (let k = 0; k < 1 && g.fires.length < 18; k++) { const a = Math.random() * 6.3, x = at.x + Math.cos(a) * 2, z = at.z + Math.sin(a) * 2, y = g.groundAt(x, z, at.y + 1); if (y != null && Math.abs(y - at.y) < 3 && g.waterAt?.(x, z) == null) g.addFire(V(x, y + .05, z), .7, 3); }
      for (const t of g.trucks) if (t !== by && !t.dead && !(t.ghost > 0) && t.center().distanceTo(at) < 4.2) t.ignite(); // cheese sticks
    };
    g.shots.push({ m, by, step: dt => {
      const p = m.position; if ((life -= dt) <= 0) { burst(p.clone()); return false; }
      v.y -= LOB_G * dt; m.rotation.x += dt * spin; m.rotation.y += dt * 2;
      if (Math.random() < dt * 40) g.fx.emit('fire', p.clone(), { size: .3, grow: .1, life: .2 });
      const len = v.length() * dt, dir = v.clone().normalize(), hit = g.castRay(p, dir, len + .35, by), q = p.clone().addScaledVector(v, dt);
      if (hit?.object.userData.truck) { burst(hit.point.clone().addScaledVector(dir, -.2)); return false; }
      const wall = !hit && wallBetween(g, p, p.clone().addScaledVector(dir, len + .3)), gy = floorAt(g, q.x, q.z), n = hit ? dir.clone().negate().setY(.4).normalize() : wall ? wall.n : up;
      if (!hit && !wall && q.y > gy + .25) { p.copy(q); return true; }
      if (hit) { p.copy(hit.point).addScaledVector(dir, -.4); hit.object.userData.breakable?.hit(hit.point, dir, 20, .4, 'gun', by); } else if (wall) p.copy(wall.p).addScaledVector(n, .35); else p.set(q.x, gy + .3, q.z);
      if (hops-- <= 0) { burst(p.clone()); return false; }
      hop(v, n); sfx.thud(.35, p); for (let k = 0; k < 5; k++) g.fx.emit('sauce', p.clone(), { vel: V(rnd(-2, 2), rnd(1, 3), rnd(-2, 2)), size: .18, grow: .1, life: .5, tint: '#ffb52e' });
      return true;
    } });
  }
  // ---- Cheddar's kitchen ----
  cheesePull(from, f) { // a bola: two halves of a sandwich whirl apart on a rope of cheese, and whatever the rope catches gets wrapped
    const g = this.game, by = this.truck, tv = by.body.velocity, m = new THREE.Group(), halves = [-1, 1].map(s => { const h = new THREE.Mesh(sandGeo, pantryMat()); h.castShadow = true; h.rotation.y = s * Math.PI / 2; h.scale.setScalar(1.45); m.add(h); return h; }), rope = new THREE.Mesh(pullGeo, pantryMat()); m.add(rope);
    m.position.copy(from); m.rotation.y = Math.atan2(f.x, f.z); g.S.add(m);
    const v = f.clone().multiplyScalar(44 + Math.max(0, tv.x * f.x + tv.z * f.z) * .6), side = V(f.z, 0, -f.x).normalize(); let t = 0;
    const open = k => { const w = .2 + 1.6 * k; halves[0].position.x = -w; halves[1].position.x = w; const r = .3 - .13 * k; rope.scale.set(w * 2, r, r); return w; };
    const bits = (at, n) => { for (let k = 0; k < n; k++) g.fx.emit('sauce', at.clone(), { vel: V(rnd(-5, 5), rnd(1, 6), rnd(-5, 5)), size: rnd(.14, .34), grow: .14, life: rnd(.5, .9), tint: k % 3 ? '#ffb52e' : '#c98a4a' }); };
    open(0); sfx.whoosh(from); sfx.thud(.35, from); this.muzzle(from, f, .5);
    g.shots.push({ m, by, step: dt => {
      const p = m.position; if ((t += dt) > 1.35) { bits(p, 8); return false; }
      const w = open(Math.min(1, t * 5)); m.rotation.y += dt * 17; rope.position.y = Math.sin(t * 30) * .05; v.y -= 3 * dt;
      const len = v.length() * dt, dir = v.clone().normalize(); let hit = null;
      for (const o of [0, w, -w]) { const q = o ? p.clone().addScaledVector(side, o) : p, h = g.castRay(q, dir, len + .5, by); if (h && (!hit || h.object.userData.truck && !hit.object.userData.truck)) hit = h; if (hit?.object.userData.truck) break; } // as wide as the rope is long
      const tr = hit?.object.userData.truck, br = hit?.object.userData.breakable;
      if (tr) { bits(hit.point, 18); this.wrap(tr, hit.point.clone(), dir, 2.6); return false; }
      if (br) { br.hit(hit.point, dir, 30, .4, 'gun', by); br.push(hit.point, dir, 220); bits(hit.point, 8); if (!br.broken) { sfx.thud(.4, hit.point); return false; } }
      const wall = wallBetween(g, p, p.clone().addScaledVector(dir, len + .4)); if (wall || p.y < floorAt(g, p.x, p.z) + .1) { bits(p, 12); sfx.thud(.4, p); return false; }
      p.addScaledVector(v, dt); return true;
    } });
  }
  wrap(tr, at, dir, sec) { // the rope goes round them, the bread slaps on, and they wade through it for a while
    const g = this.game, by = this.truck; tr.hit(at, dir, 46, .4, 'gun', by); tr.push(at, dir, 900); tr.cheese(sec); g.shotLanded(by, 'melt', at, dir, true, tr);
    sfx.thud(.7, at); sfx.splash(at); sfx.hitMat('metal', at);
    if (by.isPlayer) g.say(`${tr.name} is stuck in cheese`); else if (tr.isPlayer) g.say('Stuck in cheese. Keep your foot down!', 2.2, '#ffb52e', 3);
    if (tr.dead) return; const root = tr.m.root, stuck = new THREE.Group(), l = root.worldToLocal(at.clone()); // half a sandwich stays on the roof until it lets go
    const h = new THREE.Mesh(sandGeo, pantryMat()); h.castShadow = true; h.scale.setScalar(1.25); stuck.add(h); const top = tr.m.roofAt?.y ?? 1.5; stuck.position.set(Math.max(-.6, Math.min(.6, l.x)), top + .16, Math.max(-1.6, Math.min(1.6, l.z))); stuck.rotation.set(.1, rnd(0, 6), .12);
    const wrap = new THREE.Mesh(strapGeo, pantryMat()); wrap.castShadow = true; wrap.position.set(0, top + .02, Math.max(-1.2, Math.min(.2, l.z))); root.add(stuck, wrap); g.after(sec, () => { const p = stuck.getWorldPosition(V()); root.remove(stuck, wrap); if (!tr.dead) for (let k = 0; k < 8; k++) g.fx.emit('sauce', p.clone(), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .25, grow: .1, life: .7, tint: k % 2 ? '#ffb52e' : '#c98a4a' }); });
  }
  soup(from, f) { // a bucket of soup, lobbed: it goes everywhere, and what's left on the ground stays hot
    const g = this.game, by = this.truck, m = new THREE.Mesh(soupGeo, pantryMat()); m.castShadow = true; m.position.copy(from); g.S.add(m); const v = this.lob('soup', from, f); let life = 4;
    sfx.thud(.5, from); sfx.whoosh(from); this.muzzle(from, f, .5);
    const slop = (at, n, sp) => { for (let k = 0; k < n; k++) { const a = Math.random() * 6.3, s = rnd(.4, 1) * sp; g.fx.emit(k % 4 ? 'sauce' : 'mist', at.clone().add(V(0, .3, 0)), k % 4 ? { vel: V(Math.cos(a) * s, rnd(2, 8), Math.sin(a) * s), size: rnd(.2, .48), grow: .3, life: rnd(.6, 1.1), tint: k % 3 ? '#e8602a' : '#f08a4a' } : { vel: V(Math.cos(a) * s * .3, rnd(1.5, 3.5), Math.sin(a) * s * .3), size: .6, grow: 2.2, life: 1.4, opacity: .5, tint: '#fff2e6' }); } };
    const land = at => {
      slop(at, (g.fx.budget || 5200) < 2000 ? 18 : 40, 8); sfx.splash(at); sfx.pop(at); sfx.thud(.6, at); g.fx.shake = Math.max(g.fx.shake, .1); g.goo?.blast(by, 'soup', at, 1);
      for (const br of g.hittables(by).slice()) { const c = br.center(), d = Math.max(0, c.distanceTo(at) - br.size * .6); if (d > 3.6) continue; const k = 1 - d / 5, dir = c.clone().sub(at).setY(.3).normalize(); br.hit(at.clone().lerp(c, .6), dir, (br.isTruck ? 78 : 45) * k, .35 * k, 'soup', by); br.push(c, dir, (br.isTruck ? 1300 : 220) * k); }
      const fl = floorAt(g, at.x, at.z), y = g.groundAt(at.x, at.z, at.y + .6) ?? (at.y - fl < 4 ? fl : null); if (y == null || g.waterAt?.(at.x, at.z) != null) return;
      const mat = soupMat().clone(), pud = new THREE.Mesh(puddleGeo, mat), R = 3.7, T = 6; pud.receiveShadow = true; pud.renderOrder = 2; pud.position.set(at.x, y + .07, at.z); pud.rotation.y = rnd(0, 6); pud.scale.setScalar(.3); g.S.add(pud); let t = 0, tick = .3;
      g.shots.push({ m: pud, by, w: 'soup', tr: true, step: dt => {
        t += dt; pud.scale.setScalar(R * Math.min(1, .25 + t * 3.5)); mat.opacity = Math.min(1, (T - t) / 1.4); if (t > T) { mat.dispose(); return false; }
        if (Math.random() < dt * 9) { const a = rnd(0, 6.3), r = R * Math.sqrt(Math.random()) * .9, p = V(at.x + Math.cos(a) * r, y + .15, at.z + Math.sin(a) * r); g.fx.emit('mist', p, { vel: V(0, rnd(.8, 1.8), 0), size: .5, grow: 1.6, life: 1.3, opacity: .35, tint: '#fff2e6', grav: -.3 }); if (Math.random() < .5) g.fx.emit('sauce', p, { vel: V(rnd(-.6, .6), rnd(1.5, 3), rnd(-.6, .6)), size: .16, grow: .08, life: .5, tint: '#f08a4a' }); } // on the simmer
        if ((tick -= dt) <= 0) { tick = .3; for (const o of g.trucks) { const b = o.body.position; if (o === by || o.dead || o.ghost > 0 || Math.hypot(b.x - at.x, b.z - at.z) > R + .8 || Math.abs(b.y - y) > 2.4) continue; o.dot = true; o.hit(o.center().setY(y + .4), V(0, 1, 0), 7, 0, 'soup', by); o.dot = false; slop(V(b.x, y, b.z), 4, 4); } }
        return true;
      } });
    };
    g.shots.push({ m, by, step: dt => {
      const p = m.position; if ((life -= dt) <= 0) return false;
      v.y -= LOB_G * dt; m.rotation.x += dt * 4; m.rotation.z += dt * 2.5; if (Math.random() < dt * 45) g.fx.emit('sauce', p.clone(), { vel: V(v.x * .3 + rnd(-1, 1), rnd(0, 2), v.z * .3 + rnd(-1, 1)), size: rnd(.12, .24), grow: .1, life: .5, tint: '#e8602a' });
      const len = v.length() * dt, dir = v.clone().normalize(), hit = g.castRay(p, dir, len + .3, by), wall = !hit && wallBetween(g, p, p.clone().addScaledVector(dir, len + .3)), q = p.clone().addScaledVector(v, dt);
      if (hit) land(hit.point.clone().addScaledVector(dir, -.2)); else if (wall) land(wall.p.addScaledVector(wall.n, .3)); else if (q.y < floorAt(g, q.x, q.z) + .2) land(q.setY(floorAt(g, q.x, q.z) + .1)); else { p.copy(q); return true; }
      return false;
    } });
  }
  press(i, f) { // open wide and lunge a little: tickPress does the rest
    const b = this.truck.body; b.wakeUp(); b.applyImpulse(new CANNON.Vec3(f.x * b.mass * 3.2, 0, f.z * b.mass * 3.2)); sfx.whoosh(this.mountPos(i)); this.bites.push({ i, t: 0 });
  }
  // The Panini Press: opens (0.14 s), snaps shut, holds whoever is in it for 0.75 s while they cook, then spits them out
  tickPress(dt) {
    const g = this.game, me = this.truck, OPEN = .14, HOLD = .75;
    for (let n = this.bites.length - 1; n >= 0; n--) {
      const B = this.bites[n], m = this.mounts[B.i], jaw = m?.getObjectByName('jaw'), T = B.on; B.t += dt; if (!jaw || me.dead) { this.bites.splice(n, 1); continue; }
      const f = this.fwd(), at = m.localToWorld(V(0, .1, .9));
      if (B.t < OPEN) { jaw.rotation.x = -.5 - .75 * B.t / OPEN; continue; }
      if (!B.shut) {
        B.shut = true; jaw.rotation.x = 0; sfx.clank(at); g.fx.sparks(at, 8, f.clone().negate());
        let bd = 2.5; for (const t of g.trucks) { if (t === me || t.dead || t.ghost > 0) continue; const to = t.center().sub(at), d = to.length() - 2.2; if (d < bd && to.setY(0).normalize().dot(f) > .25) { bd = d; B.on = t; } }
        if (B.on) { const t = B.on, c = t.center(), p = at.clone().lerp(c, .25); t.hit(p, f, 38, .6, 'crush', me); sfx.crunch(1.2, p); sfx.flame(p); g.goo?.hit(me, 'press', t, p, f); t.cheese(.9); this.kick('press'); g.fx.shake = Math.max(g.fx.shake, .22); if (me.isPlayer) g.say(`${t.name} got pressed`); else if (t.isPlayer) g.say('PRESSED. Extra crispy.', 2.2, '#ffb52e', 3);
          for (let k = 0; k < 16; k++) g.fx.emit(k % 2 ? 'sauce' : 'fire', p.clone(), { vel: V(rnd(-5, 5), rnd(1, 5), rnd(-5, 5)), size: k % 2 ? .3 : .45, grow: k % 2 ? .1 : 1, life: .5, ...(k % 2 && { tint: '#ffb52e' }) }); }
        else this.cone(at, f, 1.6, .1, br => { if (br.isTruck) return; br.hit(at, f, 95, .7, 'crash', me); br.push(at, f, 260); });
        continue;
      }
      const k = (B.t - OPEN) / HOLD;
      if (T && !T.dead && k < 1 && T.center().distanceTo(at) < 5.5) { // held: it goes where you go, smoking
        const a = me.body.velocity, b = T.body.velocity, q = Math.min(1, dt * 9); T.body.wakeUp(); b.x += (a.x - b.x) * q; b.z += (a.z - b.z) * q; jaw.rotation.x = Math.sin(B.t * 60) * .03;
        for (let n = dt * 40; n > Math.random(); n--) g.fx.emit('smoke', at.clone().add(V(rnd(-.8, .8), rnd(0, .5), rnd(-.4, .4))), { vel: V(rnd(-.5, .5), rnd(1.5, 3), rnd(-.5, .5)).addScaledVector(a, .6), size: .35, grow: 1.7, life: 1, shade: .6, opacity: .5 });
        if ((B.sz = (B.sz || 0) - dt) <= 0) { B.sz = .22; T.dot = true; T.hit(at.clone().lerp(T.center(), .3), f, 8, 0, 'fire', me); T.dot = false; g.fx.sparks(at, 4, f.clone().negate()); }
        continue;
      }
      if (T && !B.out) { B.out = true; if (!T.dead && k >= 1) { T.push(at, f.clone().setY(.3).normalize(), 3600); T.hit(at.clone().lerp(T.center(), .3), f, 12, .3, 'crush', me); sfx.pop(at); sfx.thud(.8, at); } }
      jaw.rotation.x = Math.max(-.5, jaw.rotation.x - dt * 2.5); if (jaw.rotation.x <= -.5) this.bites.splice(n, 1); // eases back open
    }
  }
  bigCheese() { // a whole wheel of cheddar, off the roof and down the road. It bends toward the nearest rival, rolls through what it can and bounces off what it can't
    const g = this.game, me = this.truck, f = this.fwd().setY(0).normalize(), tv = me.body.velocity, R = WHEEL_R, m = new THREE.Group(), w = new THREE.Mesh(wheelGeo, pantryMat()); w.castShadow = true; m.add(w); m.position.copy(me.m.root.localToWorld(V(0, 3.6, 1.2))); g.S.add(m);
    const h = f.clone(); let sp = 25 + Math.max(0, tv.x * f.x + tv.z * f.z) * .8, vy = 3.5, t = 0, bounces = 3, drip = 0, down = false; const hits = new Map(), T = 4.8;
    sfx.launch(m.position); sfx.thud(.8, m.position);
    const spray = (at, n, s = 6) => { for (let k = 0; k < n; k++) g.fx.emit('sauce', at.clone(), { vel: V(rnd(-s, s), rnd(1, s), rnd(-s, s)), size: rnd(.18, .5), grow: .15, life: rnd(.6, 1.1), tint: k % 3 ? '#ffb52e' : '#e08a1c' }); };
    const end = at => { spray(at, 44, 9); sfx.splash(at); sfx.thud(1, at); g.fx.shake = Math.max(g.fx.shake, .2); g.goo?.burst(at, 'cheese', 4.5, 1.2, me); for (const o of g.trucks) if (o !== me && !o.dead && o.center().distanceTo(at) < 5) o.cheese(2); };
    g.shots.push({ m, by: me, step: dt => {
      const p = m.position; if ((t += dt) > T) { end(p.clone()); return false; }
      let best = null, bs = 1e9; for (const o of g.trucks) { if (o === me || o.dead || o.ghost > 0 || (hits.get(o) ?? -9) > t - 1.6) continue; const to = o.center().sub(p).setY(0), d = to.length(); if (d > 48) continue; const dot = to.normalize().dot(h); if (dot > .2 && d * (1.6 - dot) < bs) { bs = d * (1.6 - dot); best = to; } }
      if (best) { const a = Math.atan2(best.x, best.z) - Math.atan2(h.x, h.z), b = Math.atan2(Math.sin(a), Math.cos(a)), turn = Math.sign(b) * Math.min(Math.abs(b), dt * 1.5); h.applyAxisAngle(V(0, 1, 0), turn); m.rotation.z += (-turn / dt * .16 - m.rotation.z) * Math.min(1, dt * 6); } else m.rotation.z *= 1 - Math.min(1, dt * 4); // it leans into the turn
      const step = sp * dt, wall = wallBetween(g, p, p.clone().addScaledVector(h, step + R * .8));
      if (wall && wall.n.y < .5) { const n = wall.n.setY(0).normalize(); if (bounces-- <= 0) { end(wall.p); return false; } h.addScaledVector(n, -2 * h.dot(n)).normalize(); sp *= .9; vy = 4; spray(wall.p, 12); sfx.thud(1, wall.p); g.fx.shake = Math.max(g.fx.shake, .1); }
      else p.addScaledVector(h, step);
      vy -= 22 * dt; p.y += vy * dt; const gy = Math.max(g.groundAt(p.x, p.z, p.y) ?? -1e9, floorAt(g, p.x, p.z));
      if (p.y < gy + R) { p.y = gy + R; if (vy < -6) { sfx.thud(1, p); sfx.crunch(.5, p); spray(V(p.x, gy + .2, p.z), 10); g.quake?.(p, .4, 18); vy *= -.28; } else vy = 0; down = true; } else if (vy === 0) down = false;
      m.rotation.order = 'YXZ'; m.rotation.y = Math.atan2(h.x, h.z); w.rotation.x += step / R;
      if (down && (drip -= dt) <= 0) { drip = .03; g.fx.emit('sauce', V(p.x + rnd(-.4, .4), gy + .2, p.z + rnd(-.4, .4)), { vel: V(rnd(-2, 2), rnd(1, 3.5), rnd(-2, 2)), size: rnd(.16, .34), grow: .1, life: .7, tint: '#ffb52e' }); g.fx.emit('dust', V(p.x, gy + .2, p.z), { vel: V(rnd(-1, 1), .8, rnd(-1, 1)), size: .5, grow: 2, life: .7, opacity: .35 }); }
      for (const br of g.hittables(me).slice()) {
        const c = br.center(), dx = c.x - p.x, dz = c.z - p.z; if (Math.hypot(dx, dz) > (br.isTruck ? 2.9 : 1 + Math.min(1.6, br.size)) || Math.abs(c.y - p.y) > 2.4) continue;
        if ((hits.get(br) ?? -9) > t - 1.2) continue; hits.set(br, t); const at = p.clone().lerp(c, .55), away = h.clone().setY(.35).normalize();
        if (br.isTruck) { br.hit(at, h, 105, .9, 'ram', me); br.push(at, away, 4600); br.cheese(3); g.goo?.hit(me, 'sig', br, at, h); spray(at, 26, 8); sfx.crunch(1.4, at); sfx.thud(1, at); g.fx.shake = Math.max(g.fx.shake, .25); sp *= .85; vy = 3; if (me.isPlayer) g.say(`${br.name} met the Big Cheese`); else if (br.isTruck && br.isPlayer) g.say('Hit by a wheel of cheese. It happens.', 2.2, '#ffb52e', 3); }
        else { br.hit(at, h, 130, .8, 'crash', me); br.push(at, away, 420); if (!br.broken) sp *= .97; }
      }
      return true;
    } });
    this.trail(g.shots[g.shots.length - 1], 'wheel');
  }
  // what pulling the trigger feels like on a player's pad (rumble.js): [strong, weak, ms] for a shot, or a buzz held
  // while a hose-type weapon runs. The saw bites harder when it's in something.
  kick(id) {
    const t = this.truck; if (!t.feel) return;
    if (id === 'saw') return t.feelHold(this.sawBite ? .3 : .06, this.sawBite ? .75 : .3);
    const k = KICK[id]; if (!k) return;
    if (k.hold) t.feelHold(k[0], k[1] * (.8 + Math.random() * .2)); else t.feel(k[0], k[1], k[2], k[3] || 1.8);
  }
  // ---- the Tortilla Saw: find what the teeth are in, then make it look and sound like it ----
  // What the blade is touching: a truck or a prop (the hittables, by ray), else the welded scenery (walls, trunks,
  // boulders, by physics ray), plus any bush, tent or washing line it is ploughing through. Sets this.sawBite.
  sawFind(i, f, near, s, dt) {
    const g = this.game, me = this.truck, m = this.mounts[i]; if (!m) return;
    const bc = m.localToWorld(V(0, .05, .55)), side = V(0, 1, 0).cross(f), o = bc.clone().addScaledVector(f, -.5);
    let at = null, mat = null, k = 0, what = null;
    for (const off of [0, .42, -.42]) {
      const hit = g.castRay(off ? o.clone().addScaledVector(side, off) : o, f, 2.2, me); if (!hit) continue;
      const ud = hit.object.userData; what = ud.truck || ud.breakable; if (!what) continue;
      at = hit.point.clone(); k = Math.max(.35, Math.min(1, 1.25 - Math.max(0, hit.distance - .5) / 1.7)); break;
    }
    if (!at && near) { const c = near.isTruck ? near.center() : (near._c || near.center()), d = c.clone().sub(tip(bc, f)); at = bc.clone().addScaledVector(f, .62).addScaledVector(d.setY(0).normalize(), .2); what = near; k = .5; }
    if (what) mat = what.isTruck ? 'metal' : what.tree ? (/pine|christmas|spruce|fir\b/i.test(what.name) ? 'pine' : 'tree') : (what.mat || 'metal');
    if (!at) { // the level itself: a brick wall, a pine trunk, a boulder
      const r = this._sawRay || (this._sawRay = new CANNON.RaycastResult()), A = new CANNON.Vec3(o.x, o.y, o.z), B = new CANNON.Vec3(o.x + f.x * 2, o.y + f.y * 2, o.z + f.z * 2);
      r.reset(); g.W.raycastClosest(A, B, { collisionFilterMask: 1, skipBackfaces: true }, r);
      if (r.hasHit && r.body.mass === 0 && !r.body.userData?.breakable && !r.body.userData?.ramp) {
        at = V(r.hitPointWorld.x, r.hitPointWorld.y, r.hitPointWorld.z); mat = r.body.userData?.mat || 'stone'; k = Math.max(.4, Math.min(1, 1.2 - r.distance / 2));
        s.ammo = Math.max(0, s.ammo - 10 * dt); // concrete eats blades
        if (mat !== 'stone' && mat !== 'metal') me.body.velocity.x *= 1 - dt * 2, me.body.velocity.z *= 1 - dt * 2; // the teeth bite and hold you
      }
    }
    // brush, tents, laundry: the blade trims what it reaches (and the bush, tent or line reacts as if driven through)
    for (const c of g.crushables || []) {
      if (c.done || !c.mat) continue; const dx = c.x - bc.x, dz = c.z - bc.z, rr = c.r + .7;
      if (dx * dx + dz * dz > rr * rr || bc.y < c.y - .3 || bc.y > c.y + (c.tall || 1.8)) continue;
      if (!at) { at = V(bc.x + f.x * .6, Math.max(bc.y, c.y + .3), bc.z + f.z * .6); mat = c.mat; k = .8; }
      c.sawT = c.sawT || 0; if (g.time > c.sawT && c.mat !== 'stone') { c.sawT = g.time + .45; c.fn(me, 6, f.clone()); }
    }
    if (at) this.sawBite = { at, mat, k, f, side, bc, what };
  }
  // the show: sparks, chips, dust and needles out of the cut, the grind voice, and the odd crack, clang or rustle on top
  sawTick(dt) {
    const g = this.game, me = this.truck, si = this.slots.findIndex(s => s.w.id === 'saw'); if (si < 0) return;
    const s = this.slots[si], B = this.sawBite, m = this.mounts[si];
    if (audioReady() && (!this.sawVoice || !this.sawVoice.alive)) { this.sawVoice = new SawVoice(); (g.extraEngines || (g.extraEngines = [])).push(this.sawVoice); }
    const bc = m ? m.localToWorld(V(0, .05, .55)) : me.center();
    this.sawVoice?.update(dt, B ? B.at : bc, s.on && !me.dead, B?.mat === 'pine' ? 'tree' : B?.mat, B ? B.k : 0);
    if (!B || !s.on) { this.sawGrind = 0; return; }
    this.sawGrind = (this.sawGrind || 0) + dt;
    sawSpray(g, B, dt, me.body.velocity, this);
  }
  // what the freezer does to a truck it stays on: ice builds up, then cracks off in a chunk of real damage every 0.8 s,
  // while cold fog rolls out from under it along the ground
  frostbite(tr, at, f, dt, lite) {
    const g = this.game, c = tr.center(), gy = g.heightAt(c.x, c.z);
    for (let n = dt * (lite ? 14 : 42); n > 0; n--) { if (n < 1 && Math.random() > n) break; const a = Math.random() * 6.3, d = V(Math.cos(a), 0, Math.sin(a)); g.fx.emit('mist', V(c.x + d.x * 2, gy + rnd(.2, .8), c.z + d.z * 2), { vel: d.multiplyScalar(rnd(1.6, 4)).setY(rnd(0, .4)), size: rnd(.7, 1.1), grow: rnd(2.4, 3.8), life: rnd(1.1, 1.8), tint: '#f2fbff', opacity: .75, grav: .2 });
      if (n % 2 < 1) g.fx.emit('mist', V(c.x + d.x * .4, c.y + rnd(.8, 1.9), c.z + d.z * .4), { vel: V(rnd(-.8, .8), rnd(1.4, 3), rnd(-.8, .8)), size: rnd(.5, .8), grow: rnd(1.8, 2.8), life: rnd(.8, 1.4), tint: '#f2fbff', opacity: .7, grav: -.4 }); } // and boils off the roof, where you can see it over your own cab
    if (this.frostOn !== tr || g.time - (this.frostAt ?? -9) > .6) { this.frostOn = tr; this.frostT = 0; }
    this.frostAt = g.time; if ((this.frostT += dt) < .8) return;
    this.frostT = 0; tr.hit(at, f, 24, .4, 'freeze', this.truck); sfx.glass(at);
    for (let k = 0; k < (lite ? 6 : 14); k++) g.fx.chunk(at.clone(), V(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)), true);
    for (let k = 0; k < (lite ? 4 : 10); k++) g.fx.emit('mist', at.clone(), { vel: V(rnd(-3, 3), rnd(0, 2.5), rnd(-3, 3)), size: .6, grow: 2.2, life: rnd(.8, 1.3), tint: '#dff6ff', opacity: .7 });
  }
  // Cold air pours off the freezer chest: a slow sheet of fog that spills over the rim and sinks, heavier while it fires
  vapor(i, dt, on) {
    const g = this.game, m = this.mounts[i], tv = this.truck.body.velocity;
    this.vapAcc += dt * (on ? 80 : 30) * ((g.fx.budget || 5200) < 2000 ? .5 : 1);
    while (this.vapAcc >= 1) {
      this.vapAcc--;
      const side = Math.random() * 4 | 0, u = rnd(-1, 1), lx = side < 2 ? (side ? .31 : -.31) : u * .31, lz = side < 2 ? u * .26 : (side === 2 ? .26 : -.26);
      const p = m.localToWorld(V(lx, .24, lz)), out = V(lx, 0, lz).normalize().transformDirection(m.matrixWorld);
      g.fx.emit('mist', p, { vel: out.multiplyScalar(rnd(.25, .7)).add(V(0, rnd(-.5, -.1), 0)).addScaledVector(tv, .8), size: rnd(.24, .42), grow: rnd(1.5, 2.6), life: rnd(1.4, 2.4), opacity: on ? .55 : .42, grav: 1.6 });
      if (on && Math.random() < .5) { const d = m.localToWorld(V(rnd(-.2, .2), .1 + rnd(-.2, .2), .5)); g.fx.emit('mist', d, { vel: V(0, rnd(-.6, -.2), 0).addScaledVector(tv, .8), size: .14, grow: .8, life: .8, opacity: .35, grav: 1.4 }); } // curling off the dish lip
    }
  }
  // The Soda Geyser, in three beats you can read from across the map: the bottle shakes and foams (0.35 s), the cap
  // pops off, then a fat brown jet hoses forward for 0.7 s, shoving and soaking (no grip) whatever it touches.
  tickJets(dt) {
    const g = this.game, me = this.truck, SHAKE = .35, RUN = .7, R = 18;
    for (let j = this.jets.length - 1; j >= 0; j--) {
      const J = this.jets[j], m = this.mounts[J.i]; J.t += dt;
      if (!m || me.dead || J.t > SHAKE + RUN) { if (m) m.rotation.z = 0; if (J.mesh) J.mesh.visible = false; if (J.cap) { g.S.remove(J.cap); } this.jets.splice(j, 1); continue; }
      const f = this.fwd(), nose = m.localToWorld(V(0, 0, .85)), tv = me.body.velocity;
      if (J.t < SHAKE) { // the shake: rattle the bottle, foam bubbling from the neck
        m.rotation.z = Math.sin(J.t * 70) * .12 * (J.t / SHAKE);
        if (Math.random() < .7) g.fx.emit('mist', nose, { vel: V(rnd(-.6, .6), rnd(.4, 1.4), rnd(-.6, .6)).addScaledVector(tv, .9), size: .14, grow: .5, life: .5, tint: '#f6e6c4', opacity: .7, grav: 4 });
        continue;
      }
      m.rotation.z = 0;
      if (!J.popped) { // POP: the cap flies off, a gush of foam, then the roar
        J.popped = true; sfx.pop(nose); sfx.sodaJet(nose); g.fx.shake = Math.max(g.fx.shake, .12);
        J.cap = new THREE.Mesh(new Cyl(.12, .12, .07, 10), toon('#d8b020')); J.cap.position.copy(nose); g.S.add(J.cap); J.capV = f.clone().multiplyScalar(6).add(V(rnd(-2, 2), 9, rnd(-2, 2))).addScaledVector(tv, .8);
        for (let k = 0; k < 14; k++) g.fx.emit('mist', nose, { vel: V(rnd(-2, 2), rnd(1, 4), rnd(-2, 2)).addScaledVector(tv, .8), size: .3, grow: 1.2, life: .7, tint: '#f6e6c4', opacity: .8, grav: 6 });
        me.body.applyImpulse(new CANNON.Vec3(-f.x * 2500, 0, -f.z * 2500));
      }
      if (J.cap) { J.capV.y -= 20 * dt; J.cap.position.addScaledVector(J.capV, dt); J.cap.rotation.x += dt * 20; J.cap.rotation.y += dt * 13; if (J.cap.position.y < g.heightAt(J.cap.position.x, J.cap.position.z)) { g.S.remove(J.cap); J.cap = null; } }
      const k = J.t - SHAKE, surge = Math.min(1, k * 8) * Math.min(1, (RUN - k) * 5); // ramps in, sputters out
      const hit = g.castRay(nose, f, R, me), len = Math.max(1, (hit ? hit.distance : R) * Math.min(1, .25 + k * 6)), end = nose.clone().addScaledVector(f, len);
      // the stream
      if (!this.jetMesh) { this.jetMesh = colaJetMesh(); g.S.add(this.jetMesh); }
      const jm = this.jetMesh; J.mesh = jm; jm.visible = true; jm.position.copy(nose); jm.lookAt(end); jm.scale.set(.6 + .4 * surge, .6 + .4 * surge, len);
      jm.userData.body.opacity = .62 * surge; jm.userData.mat.opacity = .9 * surge; jm.userData.foam.opacity = .9 * surge; jm.userData.tex.offset.y = -g.time * 4; jm.userData.tex2.offset.y = -g.time * 6.5;
      // droplets along it and a foamy splash where it lands
      for (let q = 0; q < 8; q++) { const a = Math.random(); g.fx.emit('water', nose.clone().addScaledVector(f, len * a), { vel: f.clone().multiplyScalar(rnd(6, 14)).add(V(rnd(-2, 2), rnd(0, 3), rnd(-2, 2))).addScaledVector(tv, .6), size: .26, grow: .7, life: .6, tint: '#6a300e' }); }
      for (let q = 0; q < 5; q++) g.fx.emit('mist', end, { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .45, grow: 1.8, life: .8, tint: '#f2dfb8', opacity: .75, grav: 3 });
      if (Math.random() < dt * 6) g.wetScreen?.(end, .9);
      // everything in the stream gets shoved along it and soaked
      for (const t of g.trucks) {
        if (t === me || t.dead) continue; const c = t.center(), to = c.clone().sub(nose), along = to.dot(f); if (along < 0 || along > len + 4.5) continue;
        const off = to.addScaledVector(f, -along).length(); if (off > 2.6 + along * .06) continue;
        const fall = (1 - along / (R + 3)) * surge, v = t.body.velocity, pushed = v.x * f.x + v.z * f.z; t.body.wakeUp();
        if (pushed < 15) { const add = Math.min(15 - pushed, 55 * fall * dt); v.x += f.x * add; v.z += f.z * add; }
        v.y = Math.max(v.y, 1.2 * fall); t.slipT = Math.max(t.slipT || 0, .9); t.hit(c, f, 9 * fall * dt, .05, 'crash', me);
        if (Math.random() < .6) g.fx.emit('water', t.center().add(V(rnd(-1, 1), 1.6, rnd(-1, 1))), { vel: V(rnd(-3, 3), rnd(4, 8), rnd(-3, 3)), size: .35, grow: .8, life: .8, tint: '#6a300e' }); // cola fountains up off the roof: readable over your own cab
        if (g.goo && (J.goo = (J.goo || 0) + dt) > .07) { J.goo = 0; g.goo.splash(t, c.add(V(rnd(-1.6, 1.6), rnd(-.3, 1.3), rnd(-1.6, 1.6))), f, 'cola', .7); } // soaked, and it stays sticky
        if (!J.hits.has(t)) { J.hits.add(t); sfx.splash(c); if (me.isPlayer) g.say(`${t.name} got fizzed`); else if (t.isPlayer) g.say('FIZZED. No grip!'); }
      }
      for (const d of [...g.dyn, ...g.debris]) {
        const b = d.body; if (b.type !== CANNON.Body.DYNAMIC) continue; const to = V(b.position.x - nose.x, b.position.y - nose.y, b.position.z - nose.z), along = to.dot(f);
        if (along < 0 || along > len + 1.5 || to.addScaledVector(f, -along).length() > 2) continue;
        b.wakeUp(); const imp = b.mass * 30 * surge * dt; b.applyImpulse(new CANNON.Vec3(f.x * imp, imp * .4, f.z * imp));
      }
      this.cone(nose, f, len + .5, .9, br => br.hit(br.center(), f, 12 * dt, .3, 'crash', me));
    }
  }
  targets() { return this.game.rayTargets(this.truck); }
  // ---- signature moves that need more than one line ----
  freezeBall() {
    const from = this.nose(2.4, 1.2), m = new THREE.Mesh(new THREE.IcosahedronGeometry(.45, 1), glowM('#bff0ff')); m.position.copy(from); this.game.S.add(m);
    this.game.shots.push({ m, by: this.truck, v: this.fwd().setY(.03).normalize().multiplyScalar(42), life: 2.5, home: true, quiet: true, trail: 'mist',
      onHit: (at, dir, hit) => {
        const g = this.game, t = hit?.object.userData.truck, br = hit?.object.userData.breakable;
        for (let k = 0; k < 30; k++) g.fx.emit('mist', at.clone(), { vel: V(rnd(-4, 4), rnd(0, 4), rnd(-4, 4)), size: .7, grow: 2, life: 1.2 });
        for (let k = 0; k < 14; k++) g.fx.chunk(at.clone(), V(rnd(-4, 4), rnd(2, 6), rnd(-4, 4)), true);
        sfx.glass(at); sfx.zap(at);
        if (t) { t.frozen = 3; t.hit(at, dir, 30, .3, 'freeze', this.truck); g.say(`${t.name} is frozen solid`); }
        if (br) { br.hit(at, dir, 80, .5, 'freeze'); }
      } });
    sfx.zap(from); if (this.truck === this.game.truck) sfx.chime();
  }
  brineBomb() { // a barrel of brine lobbed out the back: it bursts into a slick, and whoever's in the splash gets a hit
    const g = this.game, from = this.truck.m.root.localToWorld(V(0, 1.6, -3)), dir = this.fwd().negate();
    const m = new THREE.Mesh(barrelGeo, barrelMat); m.position.copy(from); g.S.add(m); sfx.launch(from);
    g.shots.push({ m, by: this.truck, v: dir.multiplyScalar(14).add(V(0, 7, 0)).add(V().copy(this.truck.body.velocity).multiplyScalar(.5)), life: 2, grav: 20, spin: 6, quiet: true,
      onHit: at => burst(at), onEnd: at => burst(at) });
    const burst = at => {
      g.slick(at, 7.5, 11); sfx.splash(at); sfx.thud(.5, at); g.fx.shake = Math.max(g.fx.shake, .15);
      for (let k = 0; k < 40; k++) g.fx.emit('water', at.clone().add(V(0, .4, 0)), { vel: V(rnd(-6, 6), rnd(3, 9), rnd(-6, 6)), size: .4, grow: 1.2, life: 1.1, tint: '#a8c060' });
      for (let k = 0; k < 8; k++) g.fx.chunk(at.clone().add(V(0, .4, 0)), V(rnd(-5, 5), rnd(3, 7), rnd(-5, 5)));
      for (const br of g.hittables(this.truck)) { const c = br.center(), d = c.distanceTo(at); if (d < 4 + br.size) br.hit(c, c.clone().sub(at).setY(.4).normalize(), 22 * (1 - d / 8), .3, 'brine', this.truck); }
    };
  }
  wienerTakesAll() { // the spare bratwurst, fired like a battering ram: big hit, big shove
    const g = this.game, from = this.nose(3.2, 1.0), f = this.fwd().setY(.02).normalize();
    const m = new THREE.Group(); m.add(new THREE.Mesh(bratGeo, bratMat)); const mz = new THREE.Mesh(new THREE.TorusGeometry(.2, .05, 6, 12, Math.PI), toon('#e8b020')); mz.position.y = .42; m.add(mz);
    m.position.copy(from); m.lookAt(from.clone().add(f)); g.S.add(m); sfx.launch(from); sfx.horn(from);
    g.shots.push({ m, by: this.truck, v: f.multiplyScalar(36).add(V().copy(this.truck.body.velocity).multiplyScalar(.4)), life: 2.2, home: true, trail: 'smoke',
      onHit: (at, dir, hit) => { g.blastAt(at, 1.25, null, this.truck); const t = hit?.object.userData.truck; if (t) { t.push(at, dir.clone().setY(.4).normalize(), 5200); t.hit(at, dir, 30, .9, 'ram', this.truck); } },
      onEnd: at => g.blastAt(at, .8, null, this.truck) });
  }
  pinchAndPull() { // a giant claw on a line: it grabs the first truck it hits and reels it in, with a squeeze for good measure
    const g = this.game, me = this.truck, from = this.nose(3, 1.1), f = this.fwd().setY(.03).normalize();
    const m = new THREE.Group(), red = toon('#d8361e');
    const palm = new THREE.Mesh(new Ball(.45, 12, 8).scale(1, .7, 1.4), red); m.add(palm);
    for (const s of [-1, 1]) { const j = new THREE.Mesh(new Cone(.22, 1.1, 8).rotateX(Math.PI / 2), red); j.position.set(s * .2, 0, .8); j.rotation.y = -s * .25; m.add(j); }
    m.position.copy(from); m.lookAt(from.clone().add(f)); g.S.add(m); sfx.launch(from);
    const line = new THREE.Mesh(new Cyl(.03, .03, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5), toon('#e8d8a0')); g.S.add(line);
    const tie = () => { const a = me.m.root.localToWorld(V(0, 1.1, 2.6)); line.position.copy(a); line.lookAt(m.position); line.scale.set(1, 1, Math.max(.1, a.distanceTo(m.position))); };
    const done = () => { g.S.remove(line); };
    g.shots.push({ m, by: me, v: f.multiplyScalar(40).add(V().copy(me.body.velocity).multiplyScalar(.4)), life: 1.1, home: true, quiet: true, tick: tie,
      onHit: (at, dir, hit) => {
        const t = hit?.object.userData.truck; sfx.clank(at); g.fx.sparks(at, 14);
        if (!t) return done();
        t.hit(at, dir, 16, .6, 'ram', me); g.say(`${me.name} has ${t.name} by the bumper`);
        // reel in: a few hard tugs toward her, then let go
        for (let k = 0; k < 6; k++) g.after(.1 * k, () => { if (t.dead || me.dead) return; const to = me.center().sub(t.center()), d = to.length(); if (d < 4) return; to.setY(0).normalize(); const v = t.body.velocity, toward = v.x * to.x + v.z * to.z, add = Math.max(0, Math.min(5, 12 - toward)); t.body.wakeUp(); v.x += to.x * add; v.z += to.z * add; v.y = Math.max(v.y, 1.1); line.position.copy(me.m.root.localToWorld(V(0, 1.1, 2.6))); line.lookAt(t.center()); line.scale.set(1, 1, d); });
        g.after(.7, () => { if (!t.dead) { t.hit(t.center(), V(0, 1, 0), 14, .5, 'ram', me); sfx.crunch(1, t.center()); } done(); });
      },
      onEnd: () => done() });
  }
  ghostPepper() { // two and a half seconds of fire breath: a long cone that sets everything in front of her alight
    const g = this.game, me = this.truck;
    for (let k = 0; k < 25; k++) g.after(.1 * k, () => {
      if (me.dead) return; const from = this.nose(3, .9), f = this.fwd();
      for (let i = 0; i < 9; i++) g.fx.emit('fire', from.clone(), { vel: f.clone().multiplyScalar(rnd(22, 30)).add(V(rnd(-3, 3), rnd(-.5, 3), rnd(-3, 3))).add(V().copy(me.body.velocity)), size: .7, grow: 3.4, life: .6 });
      if (k % 3 === 0) g.fx.emit('smoke', from.clone().addScaledVector(f, 12).setY(2), { vel: V(0, 3, 0), size: 1.4, grow: 4, life: 2, shade: .1 });
      this.cone(from, f, 16, .55, br => { br.hit(br.center(), f, 9, .15, 'fire', me); if (br.burn && !br.burning) br.ignite(); });
      for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().sub(from), dist = d.length(); if (dist < 16 && d.normalize().dot(f) > .8) { t.ignite(); t.burnT = Math.max(t.burnT, 4); t.hit(t.center(), f, 3.5, .1, 'fire', me); } }
      if (k % 4 === 0) sfx.flame(from);
    });
    g.fx.shake = Math.max(g.fx.shake, .2);
  }
  waffleIron() { // a cast-iron waffle iron lobbed at whoever's ahead: it lands, slams shut, and pins them for a moment
    const g = this.game, me = this.truck, from = this.truck.m.root.localToWorld(V(0, 2.2, 1));
    let tgt = null, best = 1e9; const f = this.fwd();
    for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().sub(me.center()), dist = d.length(); if (dist < 45 && d.normalize().dot(f) > .5 && dist < best) { best = dist; tgt = t; } }
    const aim = tgt ? tgt.center().add(V().copy(tgt.body.velocity).multiplyScalar(.6)) : me.center().addScaledVector(f, 22);
    const T = 1.1, grav = 22, v = aim.clone().sub(from).multiplyScalar(1 / T); v.y = (aim.y - from.y) / T + grav * T / 2;
    const m = new THREE.Group(), iron = toon('#2a2a2e');
    const plate = new THREE.Mesh(new Cyl(1.5, 1.5, .35, 24), iron); m.add(plate);
    const lid = new THREE.Mesh(new Cyl(1.5, 1.5, .35, 24), iron); lid.position.set(0, .5, -1.2); lid.rotation.x = -1; m.add(lid);
    const h = new THREE.Mesh(new Box(.25, .2, 1.6), toon('#5a3a22')); h.position.set(0, 0, 2.1); m.add(h);
    m.position.copy(from); g.S.add(m); sfx.launch(from);
    const land = at => {
      g.blastAt(at, .7, null, me, me); sfx.clank(at); sfx.crunch(1.4, at); g.fx.shake = Math.max(g.fx.shake, .35);
      for (let k = 0; k < 26; k++) g.fx.emit('fire', at.clone().add(V(0, .4, 0)), { vel: V(rnd(-5, 5), rnd(1, 4), rnd(-5, 5)), size: .5, grow: 1.4, life: .5, tint: '#e8a020' }); // syrup-hot sparks
      for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().distanceTo(at); if (d < 4.5) { t.frozen = Math.max(t.frozen, 1.6); t.hit(at, V(0, -1, 0), 26 * (1 - d / 9), .9, 'crush', me); g.say(`${t.name} got waffled`); } }
    };
    g.shots.push({ m, by: me, v, life: 2.5, grav, spin: 0, quiet: true, onHit: at => land(at), onEnd: at => land(at) });
  }
  zeusBolt() { // Greekish: calls down the thunder. Three bolts walk onto the nearest rival; whatever's struck sizzles and jams
    const g = this.game, me = this.truck, f = this.fwd();
    let tgt = null, best = 1e9;
    for (const t of g.trucks) { if (t === me || t.dead || t.ghost > 0) continue; const d = t.center().sub(me.center()), dist = d.length(); const score = dist * (d.normalize().dot(f) > .3 ? 1 : 1.8); if (dist < 55 && score < best) { best = score; tgt = t; } }
    const glow = this.boltGlow || (this.boltGlow = glowM('#cfe6ff')), core = this.boltCore || (this.boltCore = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 6, 6) }));
    const strike = k => {
      if (me.dead) return;
      const base = tgt && !tgt.dead ? tgt.center().add(V().copy(tgt.body.velocity).multiplyScalar(.12)) : me.center().addScaledVector(f, 18 + k * 5);
      const at = k ? base.add(V(rnd(-2.5, 2.5), 0, rnd(-2.5, 2.5))) : base; at.y = Math.max(g.heightAt(at.x, at.z), at.y - 1.2);
      // a jagged bolt out of a clear sky, with a couple of forks
      const bolt = new THREE.Group(), seg = (a, b, r) => { const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true), r > .09 ? glow : core); m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); bolt.add(m); };
      let p = at.clone().add(V(rnd(-4, 4), 36, rnd(-4, 4)));
      for (let i = 0; i < 9; i++) { const u = (i + 1) / 9, q = p.clone().lerp(at, 1 / (9 - i)).add(i < 8 ? V(rnd(-1.6, 1.6), 0, rnd(-1.6, 1.6)) : V()); seg(p, q, .16); seg(p, q, .06);
        if (i === 3 || i === 6) { const fk = q.clone().add(V(rnd(-5, 5), -rnd(3, 6), rnd(-5, 5))); seg(q, fk, .07); } p = q; if (u >= 1) break; }
      g.S.add(bolt); g.after(.09, () => { bolt.visible = false; }); g.after(.14, () => { bolt.visible = true; }); g.after(.26, () => { g.S.remove(bolt); bolt.traverse(o => o.geometry?.dispose()); });
      sfx.thunder(at); g.fx.shake = Math.max(g.fx.shake, .3);
      for (let i = 0; i < 22; i++) g.fx.emit('spark', at.clone().add(V(0, .3, 0)), { vel: V(rnd(-9, 9), rnd(2, 8), rnd(-9, 9)), size: .4, life: .5, tint: '#bfe0ff' });
      for (let i = 0; i < 6; i++) g.fx.emit('smoke', at.clone(), { vel: V(rnd(-1, 1), rnd(1, 3), rnd(-1, 1)), size: 1, grow: 2.5, life: 1.4, shade: .25 });
      g.blastAt(at, .55, null, me, me);
      for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().distanceTo(at); if (d < 4.2) { t.hit(at, V(0, -1, 0), 22 * (1 - d / 8.4), .5, 'blast', me); t.jammed = Math.max(t.jammed || 0, g.time + 1.6); if (k === 0) g.say(t.isPlayer ? 'Struck by lightning. Your weapons are fried.' : `${t.name} got Zeus Fried`); } }
      for (const br of g.hittables(me)) { if (br.isTruck) continue; const c = br.center(), d = c.distanceTo(at); if (d < 3 + br.size) { br.hit(c, V(0, -1, 0), 40, .5, 'blast', me); if (br.burn && !br.burning) br.ignite(); } }
    };
    for (let k = 0; k < 3; k++) g.after(.08 + k * .32, () => strike(k));
  }
  plantainStorm() { // Habana 406: two fans of razor-crisp plantain chips, flung like throwing stars
    const g = this.game, me = this.truck, chipGeo = this.chipGeo || (this.chipGeo = new Cyl(.36, .36, .05, 14)), chipMat = [toon('#f2c83a'), toon('#e8b02a'), toon('#ffd860')];
    const volley = (k) => {
      if (me.dead) return; const f = this.fwd().setY(.02).normalize(), from = this.nose(2.8, 1.1);
      for (let i = 0; i < 9; i++) {
        const a = (i - 4) * .075 + (k ? .037 : 0), dir = f.clone().applyAxisAngle(V(0, 1, 0), a);
        const m = new THREE.Mesh(chipGeo, chipMat[i % 3]); m.position.copy(from).addScaledVector(dir, .3); m.rotation.set(rnd(-.4, .4), 0, rnd(-.3, .3)); g.S.add(m);
        const s = { m, by: me, v: dir.multiplyScalar(rnd(40, 46)).add(V().copy(me.body.velocity).multiplyScalar(.5)), life: 1.1, dmg: 18, push: 140, quiet: true, tick: dt => { m.rotation.y += dt * 30; } };
        g.shots.push(s);
      }
      sfx.whoosh(); sfx.launch(from);
    };
    volley(0); g.after(.28, () => volley(1));
  }
  citation() { // the Inspector's stamp: lobbed at whoever's ahead, lands face-down, and whatever's under it is CLOSED
    const g = this.game, me = this.truck, from = me.m.root.localToWorld(V(0, 2.4, 1.5));
    let tgt = null, best = 1e9; const f = this.fwd();
    for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().sub(me.center()), dist = d.length(); if (dist < 50 && d.normalize().dot(f) > .4 && dist < best) { best = dist; tgt = t; } }
    const aim = tgt ? tgt.center().add(V().copy(tgt.body.velocity).multiplyScalar(.7)) : me.center().addScaledVector(f, 24);
    const T = 1.15, grav = 22, v = aim.clone().sub(from).multiplyScalar(1 / T); v.y = (aim.y - from.y) / T + grav * T / 2;
    const m = new THREE.Group(), wood = toon('#8a5a34');
    m.add(new THREE.Mesh(new Box(2.2, .5, 1.6), wood)); const pad = new THREE.Mesh(new Box(2.3, .16, 1.7), toon('#b8261c')); pad.position.y = -.32; m.add(pad);
    const h = new THREE.Mesh(new Cyl(.18, .22, .9, 10), wood); h.position.y = .7; m.add(h); const knob = new THREE.Mesh(new Ball(.34, 12, 10), wood); knob.position.y = 1.25; m.add(knob);
    m.position.copy(from); g.S.add(m); sfx.launch(from);
    const land = at => {
      g.blastAt(at, .55, null, me, me); sfx.crunch(1.6, at); sfx.thud(1, at); g.fx.shake = Math.max(g.fx.shake, .4);
      for (let k = 0; k < 20; k++) g.fx.emit('spark', at.clone().add(V(0, .3, 0)), { vel: V(rnd(-7, 7), rnd(1, 4), rnd(-7, 7)), size: .4, life: .6, tint: '#ff3a2a' });
      // the CLOSED stamp left on the ground
      const tex = this.closedTex || (this.closedTex = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#c4161c'; x.lineWidth = 16; x.strokeRect(14, 14, 484, 228); x.font = '900 130px Bungee, Impact, sans-serif'; x.fillStyle = '#c4161c'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('CLOSED', 256, 134); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })());
      const dec = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: .85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      dec.rotation.set(-Math.PI / 2, 0, Math.random() * .6 - .3); dec.position.set(at.x, g.heightAt(at.x, at.z) + .04, at.z); g.S.add(dec); g.after(12, () => { g.S.remove(dec); dec.geometry.dispose(); dec.material.dispose(); });
      for (const t of g.trucks) { if (t === me || t.dead) continue; const d = t.center().distanceTo(at); if (d < 5) { t.jammed = g.time + 4.5; t.hit(at, V(0, -1, 0), 30 * (1 - d / 10), 1, 'crush', me); g.say(t.isPlayer ? 'CITED. Your weapons are closed for inspection.' : `${t.name} got CLOSED`); } }
    };
    g.shots.push({ m, by: me, v, life: 2.6, grav, spin: 0, quiet: true, onHit: at => land(at), onEnd: at => land(at) });
  }
  kernelPanic() { // the popper overheats: a dozen kernels the size of beach balls rain down all around
    const g = this.game, by = this.truck, c0 = by.center();
    for (let k = 0; k < 12; k++) g.after(.12 * k, () => {
      if (by.dead) return; const c = by.center(), a = k * 2.4 + Math.random(), r = 5 + Math.random() * 9, at = V(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r); at.y = g.heightAt(at.x, at.z) + .3;
      this.popcorn(at);
    });
    g.fx.emit('smoke', c0.clone().add(V(0, 2.5, 0)), { vel: V(0, 4, 0), size: 1.4, grow: 4, life: 2.5, shade: .9 });
  }
  smokeRing() {
    const g = this.game, c = this.truck.center(), R = 10;
    for (let k = 0; k < 90; k++) { const a = k / 90 * Math.PI * 2, d = V(Math.cos(a), 0, Math.sin(a)); g.fx.emit('fire', c.clone().addScaledVector(d, 2).setY(.4), { vel: d.clone().multiplyScalar(rnd(12, 16)).setY(rnd(.5, 2)), size: .9, grow: 1.5, life: .6 }); }
    for (let k = 0; k < 30; k++) { const a = Math.random() * 7; g.fx.emit('smoke', c.clone().add(V(Math.cos(a) * 3, .5, Math.sin(a) * 3)), { vel: V(Math.cos(a) * 6, 2, Math.sin(a) * 6), size: 1.4, grow: 5, life: 3, shade: .12 }); }
    g.fx.ring?.(c.clone().setY(.15), R); sfx.boom(.6, c); sfx.flame(c); g.fx.shake = Math.max(g.fx.shake, .3);
    for (const br of g.hittables(this.truck)) {
      const bc = br.center(), d = bc.distanceTo(c); if (d > R + br.size) continue;
      const k = Math.max(.2, 1 - d / R), dir = bc.clone().sub(c).setY(.3).normalize();
      br.hit(bc, dir, 40 * k, .4 * k, 'fire', this.truck); if (br.burn || br.isTruck) br.ignite?.(); br.push(bc, dir, (br.isTruck ? 4000 : 300) * k);
    }
  }
  cone(from, f, range, minDot, fn) {
    for (const br of this.game.hittables(this.truck)) { if (br.broken) continue; const c = br.center(), to = c.clone().sub(from), d = to.length() - br.size; if (d > range) continue; if (minDot > -1 && to.normalize().dot(f) < minDot) continue; fn(br); }
  }
  // a flash and a puff where the shot leaves, big enough to read past a roof sign from the chase camera
  muzzle(from, f, k = 1) {
    const fx = this.game.fx, at = from.clone().addScaledVector(f, .4); if (this.truck.fighter?.human) k *= 1.35; // your own shots leave with a bigger flash
    fx.emit('flash', at, { size: .8 * k, grow: .6 * k, life: .07, opacity: .95 });
    if (Math.random() < .5 || k > .9) fx.emit('smoke', at, { vel: f.clone().multiplyScalar(2).add(V(0, .8, 0)), size: .25 * k, grow: 1.1 * k, life: .5, shade: .75, opacity: .4 });
  }
  shot(geo, mat, from, dir, speed, opt) {
    const m = new THREE.Mesh(geo, mat); m.position.copy(from); m.lookAt(from.clone().add(dir)); this.game.S.add(m);
    this.game.shots.push({ m, by: this.truck, v: dir.clone().multiplyScalar(speed).add(V().copy(this.truck.body.velocity).multiplyScalar(.5)), ...opt });
  }
  rocket(from, f, power = 1) { sfx.launch(from); const m = rocketParts.clone(); m.position.copy(from); m.lookAt(from.clone().add(f)); this.game.S.add(m); this.game.shots.push({ m, by: this.truck, v: f.clone().setY(.02).normalize().multiplyScalar(38), life: 3, home: true, onHit: at => this.game.blastAt(at, power, null, this.truck) }); sfx.whoosh(); }
  mine() {
    const p = this.truck.m.root.localToWorld(V(0, 0, -3.8)); p.y = this.game.heightAt(p.x, p.z) + .08; const m = new THREE.Group(); m.add(new THREE.Mesh(mineGeo, mineMat)); const led = new THREE.Mesh(ledGeo, ledMat); led.position.y = .09; m.add(led);
    m.position.copy(p); this.game.S.add(m); this.game.mines.push({ m, led, pos: p, arm: 1.5, t: Infinity, power: 1.4, by: this.truck }); sfx.thud(.4, p); sfx.clank(p);
  }
  popcorn(at) {
    const g = this.game, by = this.truck; g.blastAt(at, .7, null, by);
    for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + rnd(-.5, .5), d = V(Math.cos(a), rnd(1, 1.5), Math.sin(a)).normalize(); this.shot(kernelGeo, kernelMat, at.clone().add(V(0, .4, 0)), d, rnd(6, 10), { life: rnd(.6, 1.1), grav: 18, onHit: p => g.blastAt(p, .45, null, by), onEnd: p => g.blastAt(p, .45, null, by) }); }
  }
  skewer(hit, at, dir) {
    const tr = hit?.object.userData.truck;
    if (tr && tr !== this.truck && !tr.dead) { // a rival on the line: it comes with you for a bit (it used to only catch props)
      tr.hit(at, dir || this.fwd(), 15, .3, 'gun', this.truck); sfx.clank(at); this.game.fx.sparks(at, 8, (dir || this.fwd()).clone().negate());
      const c = new CANNON.DistanceConstraint(this.truck.body, tr.body, Math.max(5, this.truck.body.position.distanceTo(tr.body.position) * .8), 9000);
      this.game.W.addConstraint(c);
      const line = new THREE.Mesh(ropeGeo || (ropeGeo = new Cyl(.045, .045, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, .5)), ropeMat || (ropeMat = toon('#e0a040'))); this.game.S.add(line); // a real cord you can see from the chase cam
      this.ropes.push({ c, br: tr, line, t: 2.5 }); if (this.truck.isPlayer) this.game.say(`Skewered: ${tr.name}`);
      return;
    }
    const br = hit?.object.userData.breakable; if (!br || !br.body || br.body.type !== CANNON.Body.DYNAMIC) return;
    if (br.lastHit !== undefined) br.lastHit = { by: this.truck, t: br.time };
    const c = new CANNON.DistanceConstraint(this.truck.body, br.body, Math.max(4, this.truck.body.position.distanceTo(br.body.position) * .8), 4000);
    this.game.W.addConstraint(c);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(), V()]), new THREE.LineBasicMaterial({ color: '#c98a3a' })); this.game.S.add(line);
    this.ropes.push({ c, br, line, t: 4 }); this.game.say(`Skewered: ${br.name}`);
  }
  tickRopes(dt) {
    for (let i = this.ropes.length - 1; i >= 0; i--) {
      const r = this.ropes[i]; r.t -= dt;
      const a = this.truck.m.root.localToWorld(V(0, .3, 3.6)), bp = V().copy(r.br.body.position);
      if (r.line.isMesh) { r.line.position.copy(a); r.line.lookAt(bp); r.line.scale.z = a.distanceTo(bp); } else r.line.geometry.setFromPoints([a, bp]);
      if (r.t <= 0 || r.br.broken || r.br.dead || this.truck.dead) { this.game.W.removeConstraint(r.c); this.game.S.remove(r.line); this.ropes.splice(i, 1); }
    }
    if (this.beam && (this.beamT -= dt) <= 0) this.beam.visible = false;
  }
}
const BOOMS = { rocket: 1, mortar: 1 }; // these end in an explosion: no need for a splat on top
// Shots and mines are shared by everyone, so the game steps them once per frame.
export function updateShots(g, dt) {
  const shots = g.shots; if (!shots.length) return;
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i]; g.focus(s.by, s.m.position, s.w); if (!s.tr) s.by.fighter?.loadout?.trail(s, s.w || s.by.using || 'sig');
    if (s.step) { if (!s.step(dt)) { g.S.remove(s.m); shots.splice(i, 1); } continue; } // flies itself (waffles, poppers)
    s.life -= dt; s.tick?.(dt);
    if (s.grav) s.v.y -= s.grav * dt;
    if (s.home) { // homing: rival trucks first, then anything breakable in front
      let best = null, bd = 60; const dir = s.v.clone().normalize();
      for (const t of g.trucks) { if (t === s.by || t.dead || t.ghost > 0) continue; const c = t.center(), to = c.clone().sub(s.m.position), d = to.length(); if (d < bd && to.normalize().dot(dir) > .6) { bd = d; best = c; } }
      if (!best) { bd = 40; for (const b of g.breakables) { if (b.broken) continue; const c = b.center(), to = c.clone().sub(s.m.position), d = to.length(); if (d < bd && to.normalize().dot(dir) > .85) { bd = d; best = c; } } }
      if (best) { const sp = s.v.length(); s.v.lerp(best.clone().sub(s.m.position).normalize().multiplyScalar(sp), Math.min(1, dt * 2.6)).setLength(sp); }
      if (!s.quiet) {
        if (Math.random() < .9) g.fx.emit('smoke', s.m.position.clone(), { vel: V(rnd(-.2, .2), .4, rnd(-.2, .2)), size: .3, grow: 1.5, life: 1.2, shade: .5, opacity: .55 });
        g.fx.emit('fire', s.m.position.clone().addScaledVector(s.v.clone().normalize(), -.55), { size: .4, grow: .1, life: .07 });
      }
    }
    if (s.trail) { const k = s.trailK || 1; g.fx.emit(s.trail, s.m.position.clone(), s.trail === 'spark' ? { vel: s.v.clone().multiplyScalar(.05), size: .18 * k, grow: .1, life: .12, streak: .04, opacity: 1 } : { size: .25 * k, grow: k, life: .4 * k }); }
    if (s.home || s.grav) s.m.lookAt(s.m.position.clone().add(s.v));
    const step = s.v.length() * dt;
    const hit = g.castRay(s.m.position, _d.copy(s.v).normalize(), step + .2, s.by), gy = g.heightAt(s.m.position.x, s.m.position.z), ground = s.m.position.y + s.v.y * dt < gy + .05;
    if (hit || ground || s.life <= 0) {
      const at = hit ? hit.point.clone() : s.m.position.clone().setY(Math.max(gy + .1, s.m.position.y)), dir = s.v.clone().normalize();
      g.S.remove(s.m); shots.splice(i, 1);
      if (!hit && !ground) { s.onEnd?.(at); continue; }
      if (!(s.w in BOOMS)) g.shotLanded(s.by, s.w, at, dir, !!hit?.object.userData.truck, hit?.object.userData.truck);
      if (s.onHit) { s.onHit(at.addScaledVector(dir, -.2), dir, hit); continue; }
      const br = hit?.object.userData.breakable || hit?.object.userData.truck;
      if (br) { br.hit(at, dir, s.dmg || 5, .25, 'gun', s.by); if (br.isTruck && Math.random() < .45) sfx.hitMat('metal', at); br.push(at, dir, s.push || 60); }
      g.fx.sparks(at, 3, dir.clone().negate());
      continue;
    }
    s.m.position.addScaledVector(s.v, dt);
  }
}
export function updateMines(g, dt) {
  for (let i = g.mines.length - 1; i >= 0; i--) {
    const m = g.mines[i]; m.arm -= dt;
    m.led.visible = m.arm > 0 ? Math.sin(g.time * 30) > 0 : Math.sin(g.time * 6) > .3;
    if (m.arm <= 0 && m.t === Infinity) {
      const P = new CANNON.Vec3(m.pos.x, m.pos.y + .42, m.pos.z);
      for (const d of [...g.dyn, ...g.trucks]) { const b = d.body; if (d.ghost > 0 || d.dead) continue; if (b.type === CANNON.Body.DYNAMIC && b.mass > 50 && b.position.distanceTo(P) < 2.6) { m.t = .12; sfx.click(); break; } }
    }
    if ((m.t -= dt) <= 0) { g.S.remove(m.m); g.mines.splice(i, 1); g.focus(m.by, m.pos, 'mine'); g.blastAt(m.pos.clone().setY(m.pos.y + .32), m.power, null, m.by); }
  }
}
