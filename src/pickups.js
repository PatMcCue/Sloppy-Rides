// Things worth driving to: jugs of fry oil (repairs) and restock crates (ammo + weapon meters).
// They hover over a glowing ring with a column of light so you can spot them across the map.
import * as THREE from 'three';
import { Box, Cyl, Ball } from './shape.js';
import { toon, paint, addOutline } from './kit.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let looks;
function makeLooks() {
  const label = paint(256, 160, (g, w, h) => { // the hang tag on the jug's grip
    g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4161c'; g.fillRect(0, 0, w, h * .3);
    g.font = '900 30px Bungee, Impact'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GOLDEN DROP', w / 2, h * .16);
    g.fillStyle = '#e8a020'; g.beginPath(); g.moveTo(w * .14, h * .4); g.quadraticCurveTo(w * .22, h * .56, w * .14, h * .72); g.quadraticCurveTo(w * .06, h * .56, w * .14, h * .4); g.fill();
    g.font = '700 22px Rubik, Arial'; g.fillStyle = '#3a2a10'; g.fillText('PURE FRY OIL', w * .58, h * .5);
    g.font = '700 17px Rubik, Arial'; g.fillText('35 L · NOT FOR SALADS', w * .58, h * .7);
  });
  const crate = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#8a5a30'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#7a4e28' : '#94623a'; g.fillRect(0, i * h / 5, w, h / 5 - 3); }
    g.strokeStyle = '#4a2a10'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
    g.fillStyle = '#d8352a'; g.beginPath(); g.ellipse(w * .5, h * .45, 60, 22, -.5, 0, 7); g.fill(); g.fillStyle = '#2e8b3a'; g.fillRect(w * .66, h * .27, 22, 16);
    g.font = '900 38px Bungee, Impact'; g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.fillText('RESTOCK', w / 2, h * .82);
  });
  const beam = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const cup = paint(512, 256, (g, w, h) => {
    g.fillStyle = '#f4ecd8'; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2214'; g.fillRect(0, h * .3, w, h * .44);
    g.font = '900 52px Bungee, Impact'; g.fillStyle = '#ffcf40'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('JOLT JAVA', w / 2, h * .45);
    g.font = '700 26px Rubik, Arial'; g.fillStyle = '#f4ecd8'; g.fillText('QUAD SHOT · NO LID REFUNDS', w / 2, h * .64);
    g.font = '700 24px Rubik, Arial'; g.fillStyle = '#c4161c'; g.fillText('CAUTION: CONTENTS ARE VERY', w / 2, h * .14); g.fillText('', w / 2, h * .2); g.fillText('FAST', w / 2, h * .88);
  });
  const foilBox = paint(512, 128, (g, w, h) => {
    g.fillStyle = '#1c4aa8'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8eef6'; g.fillRect(0, h * .72, w, h * .28);
    g.font = '900 52px Bungee, Impact'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOIL-TUFF', w / 2, h * .38);
    g.font = '700 22px Rubik, Arial'; g.fillStyle = '#1c4aa8'; g.fillText('HEAVY DUTY · 75 SQ FT · ARMOR GRADE', w / 2, h * .86);
  });
  const tag = paint(256, 128, (g, w, h) => { g.fillStyle = '#f4ecd2'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4161c'; g.font = '900 44px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.fillText('SPARE', w / 2, 58); g.fillStyle = '#333'; g.font = '700 22px Rubik, Arial'; g.fillText('lug nuts incl.', w / 2, 100); });
  return { label, crate, cup, foilBox, tag, beamSpare: beam('#7aff8a'), beamOil: beam('#ffcf40'), beamAmmo: beam('#ff5a3a'), beamJava: beam('#e8883a'), beamFoil: beam('#bcd8ff'), beamSpecial: beam('#ff6ad0') };
}

// The fry oil: a 35 L cube jug like the real ones behind every fryer. Thin milky HDPE you can see through, golden oil
// up to the shoulder, a clear headspace above it, a moulded grip with finger bumps and a ribbed screw cap.
// The oil tints whatever is behind it (a multiply pass, so the lot, sky or a truck shows through gold) and adds a
// little lit colour of its own on top; draw order inside the jug is back wall, tint, oil, headspace, front wall.
// No outline on the see-through parts: an inverted-hull outline would show black through the oil.
function jugSlab(w, d, h, r, bev) { // rounded-rectangle block, bevelled top and bottom, base at y = 0
  const s = new THREE.Shape(), x = w / 2 - bev - r, z = d / 2 - bev - r;
  s.moveTo(-x, -z - r); s.lineTo(x, -z - r); s.quadraticCurveTo(x + r, -z - r, x + r, -z); s.lineTo(x + r, z); s.quadraticCurveTo(x + r, z + r, x, z + r);
  s.lineTo(-x, z + r); s.quadraticCurveTo(-x - r, z + r, -x - r, z); s.lineTo(-x - r, -z); s.quadraticCurveTo(-x - r, -z - r, -x, -z - r);
  const geo = new THREE.ExtrudeGeometry(s, { depth: h - bev * 2, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 4, curveSegments: 6 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, bev, 0); geo.computeVertexNormals(); return geo;
}
let jugMats;
function oilJug() {
  const g = new THREE.Group(), W = .78, D = .6, H = 1.12, FILL = .76, Y0 = -.62;
  const M = jugMats ??= {
    wallBack: new THREE.MeshStandardMaterial({ color: '#f4efe2', roughness: .45, transparent: true, opacity: .2, side: THREE.BackSide, depthWrite: false }),
    tint: new THREE.MeshBasicMaterial({ color: '#f29a00', transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, fog: false }),
    oil: new THREE.MeshStandardMaterial({ color: '#eaa800', roughness: .3, transparent: true, opacity: .66, depthWrite: false, emissive: '#7a4a00', emissiveIntensity: .4 }),
    head: new THREE.MeshStandardMaterial({ color: '#fbf8ef', roughness: .5, transparent: true, opacity: .5, depthWrite: false }),
    wall: new THREE.MeshStandardMaterial({ color: '#fbf7ea', roughness: .22, transparent: true, opacity: .16, depthWrite: false }),
    grip: new THREE.MeshStandardMaterial({ color: '#f6f2e6', roughness: .5 }),
    cap: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .55 }),
  };
  const add = (geo, mat, order, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.renderOrder = order; g.add(m); return m; };
  const shell = jugSlab(W, D, H, .08, .09);
  add(shell, M.wallBack, 0, 0, Y0);
  const oilH = (H - .06) * FILL, oilGeo = jugSlab(W - .05, D - .05, oilH, .07, .06);
  add(oilGeo, M.tint, 1, 0, Y0 + .03).castShadow = true;
  add(oilGeo, M.oil, 2, 0, Y0 + .03);
  add(jugSlab(W - .05, D - .05, H - .06 - oilH + .02, .07, .06), M.head, 3, 0, Y0 + .03 + oilH - .02);
  add(shell, M.wall, 4, 0, Y0);
  g.renderOrder = 2; // sorted as one with the other see-through things, children keep their own order
  // the moulded top: a raised deck across the back with the carry grip, finger bumps under the bar
  // the top of a real jug is thicker moulded plastic: a thin opaque milky lid the grip and neck grow out of
  const crown = add(jugSlab(W + .006, D + .006, .11, .08, .05), M.grip, 0, 0, Y0 + H - .11); crown.castShadow = true; addOutline(crown, .012);
  const top = Y0 + H, gx = -.1, gz = -.13, grip = (geo, x, y, z) => { const m = add(geo, M.grip, 0, x, y, z); m.castShadow = true; addOutline(m, .01); return m; };
  grip(new Box(.6, .08, .22), gx, top - .02, gz);
  for (const sx of [-1, 1]) grip(new Box(.08, .24, .1), gx + sx * .25, top + .1, gz);
  grip(new Box(.58, .07, .1), gx, top + .23, gz);
  for (let i = 0; i < 3; i++) add(new Ball(.03, 10, 8), M.grip, 0, gx + (i - 1) * .11, top + .19, gz);
  // ribbed screw cap on a short neck, front corner
  const cx = .23, cz = .15;
  add(new Cyl(.12, .15, .14, 20), M.grip, 0, cx, top + .01, cz);
  add(new THREE.TorusGeometry(.13, .018, 6, 20).rotateX(Math.PI / 2), M.cap, 0, cx, top + .09, cz);
  const cap = add(new Cyl(.15, .15, .14, 24), M.cap, 0, cx, top + .17, cz); addOutline(cap, .012);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; const rib = add(new THREE.BoxGeometry(.025, .12, .02), M.cap, 0, cx + Math.cos(a) * .15, top + .17, cz + Math.sin(a) * .15); rib.rotation.y = -a; }
  // a paper hang tag on the grip so it still says what it is (the jug itself stays clear)
  const tag = add(new THREE.PlaneGeometry(.3, .19), toon('#fff', { map: looks.label, side: THREE.DoubleSide }), 0, gx - .14, top + .07, gz + .07);
  tag.rotation.set(0, 0, .1); // hangs off the front of the bar on a string
  add(new THREE.BoxGeometry(.008, .08, .008), M.cap, 0, gx - .13, top + .19, gz + .065);
  return g;
}
function spareTire() { // a fat tire on a steel rim with a paper tag zip-tied to it, and the lug wrench
  const g = new THREE.Group(), rubber = toon('#1e1e20'), steel = new THREE.MeshStandardMaterial({ color: '#b8bcc2', metalness: .8, roughness: .35 });
  const tire = new THREE.Mesh(new THREE.TorusGeometry(.48, .2, 12, 28), rubber); tire.castShadow = true; addOutline(tire, .02); g.add(tire);
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, tr = new THREE.Mesh(new Box(.08, .1, .42), rubber); tr.position.set(Math.cos(a) * .66, Math.sin(a) * .66, 0); tr.rotation.z = a; g.add(tr); }
  const rim = new THREE.Mesh(new Cyl(.34, .34, .3, 20).rotateX(Math.PI / 2), steel); g.add(rim);
  const hub = new THREE.Mesh(new Cyl(.12, .12, .36, 12).rotateX(Math.PI / 2), toon('#555')); g.add(hub);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, n = new THREE.Mesh(new Cyl(.03, .03, .4, 6).rotateX(Math.PI / 2), toon('#ddd')); n.position.set(Math.cos(a) * .2, Math.sin(a) * .2, 0); g.add(n); }
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(.5, .25), toon('#fff', { map: looks.tag, side: THREE.DoubleSide })); tag.position.set(.5, -.62, .12); tag.rotation.z = .3; g.add(tag);
  const wr = new THREE.Mesh(new Box(.9, .06, .06), steel); wr.position.set(0, .05, .2); wr.rotation.z = .5; g.add(wr);
  return g;
}
function coffeeCup() { // a quad espresso the size of a fire hydrant
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new Cyl(.45, .32, 1.1, 20, 1, true), toon('#fff', { map: looks.cup, side: THREE.DoubleSide })); cup.castShadow = true; addOutline(cup, .02); g.add(cup);
  const sleeve = new THREE.Mesh(new Cyl(.43, .38, .34, 20, 1, true), toon('#8a5a30')); sleeve.position.y = -.05; g.add(sleeve);
  const lid = new THREE.Mesh(new Cyl(.5, .48, .12, 20), toon('#2a1c14')); lid.position.y = .6; addOutline(lid, .015); g.add(lid);
  const bump = new THREE.Mesh(new Cyl(.34, .44, .12, 20), toon('#2a1c14')); bump.position.y = .7; g.add(bump);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.TorusGeometry(.12 + i * .03, .025, 6, 12, Math.PI), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .5 })); s.position.set(.08 * (i - 1), .95 + i * .18, 0); s.rotation.z = i * .7; g.add(s); } // steam curls
  return g;
}
function foilRoll() { // a roll of heavy-duty foil, half-unrolled
  const g = new THREE.Group(), silver = new THREE.MeshStandardMaterial({ color: '#e4e8ee', metalness: 1, roughness: .28 });
  const box = new THREE.Mesh(new Box(1.5, .32, .32), [toon('#1c4aa8'), toon('#1c4aa8'), toon('#fff', { map: looks.foilBox }), toon('#1c4aa8'), toon('#fff', { map: looks.foilBox }), toon('#fff', { map: looks.foilBox })]); box.castShadow = true; addOutline(box, .02); g.add(box);
  const roll = new THREE.Mesh(new Cyl(.13, .13, 1.4, 16).rotateZ(Math.PI / 2), silver); roll.position.y = .22; g.add(roll);
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1.4, .9, 8, 6), new THREE.MeshStandardMaterial({ color: '#e4e8ee', metalness: 1, roughness: .3, side: THREE.DoubleSide }));
  const pa = sheet.geometry.attributes.position; for (let i = 0; i < pa.count; i++) pa.setZ(i, (Math.random() - .5) * .06 + Math.sin(pa.getY(i) * 4) * .06); sheet.geometry.computeVertexNormals();
  sheet.position.set(0, -.25, .35); sheet.rotation.x = -.9; g.add(sheet);
  return g;
}
// the foil wrap itself: a crinkled silver shell around the truck while the shield lasts
export function foilShell(t) {
  const grp = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#b8c0cc', metalness: .9, roughness: .42, transparent: true, opacity: .4, depthWrite: false });
  for (const [hx, hy, hz, c] of t.m.physics.boxes) {
    const geo = new Box(hx * 2 + .35, hy * 2 + .35, hz * 2 + .35, 8, 5, 12), pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) { const k = .045; pa.setXYZ(i, pa.getX(i) + (Math.random() - .5) * k, pa.getY(i) + (Math.random() - .5) * k, pa.getZ(i) + (Math.random() - .5) * k); }
    geo.computeVertexNormals(); const b = new THREE.Mesh(geo, m); b.position.copy(c); grp.add(b);
  }
  grp.userData.mat = m; return grp;
}
function cloche() { // the chef's special: a silver dome on a tray, for the hard-to-reach spots. Three specials in a row
  const g = new THREE.Group(), silver = new THREE.MeshStandardMaterial({ color: '#f0ecdf', metalness: 1, roughness: .2 }), gold = new THREE.MeshStandardMaterial({ color: '#ffc83a', metalness: .9, roughness: .28 });
  const add = (geo, m, y) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; addOutline(o, .02); g.add(o); };
  add(new Cyl(.86, .7, .1, 28), gold, -.32); add(new Ball(.66, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), silver, -.26); add(new THREE.TorusGeometry(.67, .045, 8, 28).rotateX(Math.PI / 2), gold, -.24); add(new Ball(.1, 12, 10), gold, .5);
  return g;
}
function restockCrate() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new Box(1, 1, 1), toon('#fff', { map: looks.crate })); c.castShadow = true; addOutline(c, .02); g.add(c);
  for (let i = 0; i < 3; i++) { const sh = new THREE.Mesh(new Cyl(.07, .07, .5, 8), toon(['#ffd23f', '#d8352a', '#7a3d1c'][i])); sh.position.set(-.25 + i * .25, .72, 0); sh.rotation.z = (i - 1) * .3; addOutline(sh, .012); g.add(sh); }
  return g;
}

export class Pickups {
  constructor(game, spots) {
    looks ??= makeLooks();
    this.game = game; this.list = [];
    // two of the restock crates each match become power-ups: a quad espresso (speed) and a roll of foil (shield)
    spots = spots.map(s => ({ ...s })); const am = spots.filter(s => s.kind === 'ammo' && !s.gift).sort(() => Math.random() - .5);
    if (am.length >= 3) { am[0].kind = 'java'; am[1].kind = 'foil'; }
    if (am.length >= 4) am[2].kind = 'spare'; // just the one, and it takes a while to come back
    if (game.rules?.weapons === 'ram') for (const s of spots) if (s.kind === 'ammo') s.kind = 'oil'; else if (s.kind === 'special') s.kind = 'java'; // nothing to restock in a ramming match: fry oil instead
    for (const { kind, pos, gift } of spots) { // gift: not lying there from the start; something on the lot hands it out (the stadium's crowd)
      const root = new THREE.Group(); root.position.copy(pos); // y > 0 puts it on a roof
      const item = kind === 'oil' ? oilJug() : kind === 'java' ? coffeeCup() : kind === 'foil' ? foilRoll() : kind === 'spare' ? spareTire() : kind === 'special' ? cloche() : restockCrate(); item.position.y = 1.2; root.add(item);
      const RC = { oil: '#ffcf40', ammo: '#ff5a3a', java: '#e8883a', foil: '#bcd8ff', spare: '#7aff8a', special: '#ff6ad0' };
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(RC[kind]).multiplyScalar(2.5), transparent: true, opacity: .8 }));
      ring.position.y = .04; root.add(ring);
      const beam = new THREE.Mesh(new Cyl(.5, 1.1, 14, 16, 1, true), ({ oil: looks.beamOil, ammo: looks.beamAmmo, java: looks.beamJava, foil: looks.beamFoil, spare: looks.beamSpare, special: looks.beamSpecial })[kind]); beam.position.y = 7; root.add(beam);
      game.S.add(root);
      root.visible = !gift; this.list.push({ kind, pos: pos.clone(), root, item, ring, beam, gift, active: !gift, t: gift ? Infinity : 0, phase: Math.random() * 6 });
    }
  }
  nearest(kind, from) { let best = null, bd = Infinity; for (const p of this.list) if (p.active && p.kind === kind) { const d = p.pos.distanceTo(from); if (d < bd) { bd = d; best = p; } } return best; }
  update(dt) {
    const g = this.game;
    for (const p of this.list) {
      if (!p.active) { if ((p.t -= dt) <= 0) { p.active = true; p.root.visible = true; } continue; }
      p.item.rotation.y += dt * 1.4; p.item.position.y = 1.2 + Math.sin(g.time * 2.5 + p.phase) * .18; p.ring.rotation.y -= dt;
      for (const f of g.fighters) {
        const t = f.truck; if (!t || t.dead) continue;
        const b = t.body.position, dx = b.x - p.pos.x, dz = b.z - p.pos.z;
        if (dx * dx + dz * dz > 7 || b.y - p.pos.y > 4 || b.y < p.pos.y - .5) continue;
        p.active = false; p.root.visible = false; p.t = p.gift ? Infinity : { oil: 22, ammo: 15, java: 26, foil: 30, spare: 55, special: 40 }[p.kind]; p.onTake?.(f);
        if (p.kind === 'oil') { t.repair(35); if (f.isPlayer) g.say('Fry oil! Dents popped, parts tightened. +35', 2.2, undefined, 3); }
        else if (p.kind === 'java') { t.boost = Math.max(t.boost, 5); if (f.isPlayer) g.say('Quad espresso. You can hear colors. Boost is bottomless for 5 seconds.', 2.2, undefined, 3); else g.shout?.(t, 'Caffeinated!'); }
        else if (p.kind === 'spare') { const n = t.fitSpare(); if (f.isPlayer) g.say(n ? `Spare tire! ${n > 1 ? n + ' wheels' : 'Wheel'} back on, +20` : 'Spare tire: wheels tightened, +20', 2.2, undefined, 3); }
        else if (p.kind === 'special') { f.loadout.refill(1); f.loadout.sigCd = 0; f.loadout.sigFree = 2; if (f.isPlayer) g.say(`${f.char.sig.name} ×3: three specials, no waiting.`, 2.6, undefined, 3); }
        else if (p.kind === 'foil') { t.wrapFoil(9, foilShell(t)); if (f.isPlayer) g.say('Wrapped in foil: three-quarters off all damage for 9 seconds.', 2.2, undefined, 3); }
        else { f.loadout.refill(1); f.loadout.sigCd = Math.min(f.loadout.sigCd, 2); if (f.isPlayer) g.say('Restocked. Every weapon topped up.', 2.2, undefined, 3); }
        for (let k = 0; k < 16; k++) g.fx.emit(p.kind === 'oil' || p.kind === 'java' ? 'fire' : 'spark', p.pos.clone().add(V(0, 1.2, 0)), { vel: V((Math.random() - .5) * 6, Math.random() * 5, (Math.random() - .5) * 6), size: .3, grow: .5, life: .5 });
        if (f.isPlayer) sfx.pickup(p.kind === 'oil' ? 'oil' : 'ammo'); t.feel?.(.08, .35, 110, 1); break;
      }
    }
  }
}
