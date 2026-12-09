// Things worth driving to: jugs of fry oil (repairs) and restock crates (ammo + weapon meters).
// They hover over a glowing ring with a column of light so you can spot them across the map.
import * as THREE from 'three';
import { toon, paint, addOutline } from './kit.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
let looks;
function makeLooks() {
  const label = paint(512, 256, (g, w, h) => {
    g.fillStyle = '#fff6dc'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4161c'; g.fillRect(0, 0, w, h * .22); g.fillRect(0, h * .84, w, h * .16);
    g.font = '900 44px Bungee, Impact'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GOLDEN DROP', w / 2, h * .11);
    g.fillStyle = '#e8a020'; g.beginPath(); g.moveTo(w * .5, h * .3); g.quadraticCurveTo(w * .62, h * .5, w * .5, h * .7); g.quadraticCurveTo(w * .38, h * .5, w * .5, h * .3); g.fill();
    g.font = '700 30px Rubik, Arial'; g.fillStyle = '#3a2a10'; g.fillText('100% PURE FRY OIL', w / 2, h * .76);
    g.font = '700 22px Rubik, Arial'; g.fillStyle = '#fff'; g.fillText('35 L · NOT FOR SALADS', w / 2, h * .92);
  });
  const crate = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#8a5a30'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#7a4e28' : '#94623a'; g.fillRect(0, i * h / 5, w, h / 5 - 3); }
    g.strokeStyle = '#4a2a10'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14); g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.stroke();
    g.fillStyle = '#d8352a'; g.beginPath(); g.ellipse(w * .5, h * .45, 60, 22, -.5, 0, 7); g.fill(); g.fillStyle = '#2e8b3a'; g.fillRect(w * .66, h * .27, 22, 16);
    g.font = '900 38px Bungee, Impact'; g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.fillText('RESTOCK', w / 2, h * .82);
  });
  const beam = (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  return { label, crate, beamOil: beam('#ffcf40'), beamAmmo: beam('#ff5a3a') };
}

function oilJug() {
  const g = new THREE.Group(), L = looks;
  const plastic = new THREE.MeshStandardMaterial({ color: '#f2c033', roughness: .25, metalness: 0, transparent: true, opacity: .85, emissive: '#5a3a00', emissiveIntensity: .6 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(.9, 1.1, .6, 2, 2, 2), plastic); body.castShadow = true; addOutline(body, .02); g.add(body);
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(.84, .5), toon('#fff', { map: L.label })); lab.position.set(0, -.05, .305); g.add(lab);
  const lab2 = lab.clone(); lab2.rotation.y = Math.PI; lab2.position.z = -.305; g.add(lab2);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.13, .16, .2, 14), plastic); neck.position.set(.22, .65, 0); g.add(neck);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(.15, .15, .14, 14), toon('#c4161c')); cap.position.set(.22, .8, 0); addOutline(cap, .015); g.add(cap);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.2, .06, 8, 16, Math.PI), plastic); handle.position.set(-.18, .55, 0); g.add(handle);
  const oil = new THREE.Mesh(new THREE.BoxGeometry(.82, .7, .52), new THREE.MeshBasicMaterial({ color: '#ffb000', transparent: true, opacity: .4 })); oil.position.y = -.17; g.add(oil);
  return g;
}
function restockCrate() {
  const g = new THREE.Group();
  const c = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), toon('#fff', { map: looks.crate })); c.castShadow = true; addOutline(c, .02); g.add(c);
  for (let i = 0; i < 3; i++) { const sh = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .5, 8), toon(['#ffd23f', '#d8352a', '#7a3d1c'][i])); sh.position.set(-.25 + i * .25, .72, 0); sh.rotation.z = (i - 1) * .3; addOutline(sh, .012); g.add(sh); }
  return g;
}

export class Pickups {
  constructor(game, spots) {
    looks ??= makeLooks();
    this.game = game; this.list = [];
    for (const { kind, pos } of spots) {
      const root = new THREE.Group(); root.position.copy(pos); // y > 0 puts it on a roof
      const item = kind === 'oil' ? oilJug() : restockCrate(); item.position.y = 1.2; root.add(item);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(kind === 'oil' ? '#ffcf40' : '#ff5a3a').multiplyScalar(2.5), transparent: true, opacity: .8 }));
      ring.position.y = .04; root.add(ring);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, 1.1, 14, 16, 1, true), kind === 'oil' ? looks.beamOil : looks.beamAmmo); beam.position.y = 7; root.add(beam);
      game.S.add(root);
      this.list.push({ kind, pos: pos.clone(), root, item, ring, beam, active: true, t: 0, phase: Math.random() * 6 });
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
        p.active = false; p.root.visible = false; p.t = p.kind === 'oil' ? 22 : 15;
        if (p.kind === 'oil') { t.repair(35); if (f.isPlayer) g.say('Fry oil! Dents popped, parts tightened. +35'); }
        else { f.loadout.refill(1); f.loadout.sigCd = Math.min(f.loadout.sigCd, 2); if (f.isPlayer) g.say('Restocked. Every weapon topped up.'); }
        for (let k = 0; k < 16; k++) g.fx.emit(p.kind === 'oil' ? 'fire' : 'spark', p.pos.clone().add(V(0, 1.2, 0)), { vel: V((Math.random() - .5) * 6, Math.random() * 5, (Math.random() - .5) * 6), size: .3, grow: .5, life: .5 });
        if (f.isPlayer) sfx.pickup(p.kind); break;
      }
    }
  }
}
