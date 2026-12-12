// Water that moves: the body of a hydrant jet. Particles alone read as a spray of dots; real high-pressure water has a
// glassy core you can see through, streaked lengthwise, that breaks up into a ragged crown where it runs out of push.
// The column and the crown are open meshes with a scrolling streak texture; game.js adds the droplets, mist and puddle.
import * as THREE from 'three';

let STREAK = null;
function streakCanvas() {
  if (STREAK) return STREAK;
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 70; i++) { // long bright streaks of different widths, broken up along their length
    const px = Math.random() * 128, w = .8 + Math.random() * 3.5, a = .25 + Math.random() * .6;
    let y = Math.random() * 256;
    while (y < 512) { const len = 20 + Math.random() * 90; const gr = x.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.fillRect(px, y % 256, w, len); if (y % 256 + len > 256) x.fillRect(px, y % 256 - 256, w, len); y += len + Math.random() * 40; }
  }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * .5})`; x.beginPath(); x.arc(Math.random() * 128, Math.random() * 256, .6 + Math.random() * 1.6, 0, 7); x.fill(); } // beads
  return (STREAK = c);
}
function streakTex(rx, ry) { const t = new THREE.CanvasTexture(streakCanvas()); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; return t; }

// a unit-height column (scale.y = height) with a crown on top; each geyser gets its own textures so they scroll apart
export function geyserMesh() {
  const grp = new THREE.Group(); grp.userData.noBake = true;
  const tex = streakTex(2, 1.4), tex2 = streakTex(3, 1);
  const colMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#dcefff').multiplyScalar(1.15), map: tex, transparent: true, opacity: .6, depthWrite: false, side: THREE.DoubleSide });
  // the core: narrow at the break, swelling as it climbs and loses pressure
  const prof = []; for (let k = 0; k <= 10; k++) { const y = k / 10; prof.push(new THREE.Vector2(.15 + .4 * y * y + .04 * Math.sin(y * 9), y)); }
  const col = new THREE.Mesh(new THREE.LatheGeometry(prof, 14), colMat); grp.add(col);
  const inner = new THREE.Mesh(new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p.x * .55, p.y)), 10), colMat); col.add(inner); // a brighter core inside
  // the crown: water fanning out and over, like an umbrella with ragged edges
  const crownMat = colMat.clone(); crownMat.map = tex2; crownMat.opacity = .5;
  const cp = []; for (let k = 0; k <= 12; k++) { const a = k / 12; cp.push(new THREE.Vector2(.3 + a * 1.9, .25 + Math.sin(a * Math.PI * .85) * 1.1 - a * a * 1.3)); }
  const crown = new THREE.Mesh(new THREE.LatheGeometry(cp, 18), crownMat); grp.add(crown);
  for (const m of [col, inner, crown]) { m.renderOrder = 3; m.frustumCulled = false; }
  colMat.userData.noBake = crownMat.userData.noBake = true;
  grp.userData = { noBake: true, col, crown, colMat, crownMat, tex, tex2 };
  return grp;
}

// The Soda Geyser's stream: a fat brown jet of cola, unit length along +z (scale.z = length), streaked and foamy,
// swelling as it runs out of push. A pale foam core inside so it reads as fizz, not mud.
export function colaJetMesh() {
  const grp = new THREE.Group(); grp.userData.noBake = true;
  const tex = streakTex(2, 2), tex2 = streakTex(3, 2.5);
  const body = new THREE.MeshBasicMaterial({ color: '#5c2a0c', transparent: true, opacity: .62, depthWrite: false, side: THREE.DoubleSide }); // the cola itself
  const mat = new THREE.MeshBasicMaterial({ color: '#e0a060', map: tex, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide }); // light catching the streaks
  const foam = new THREE.MeshBasicMaterial({ color: '#fff4dc', map: tex2, transparent: true, opacity: .9, depthWrite: false, side: THREE.DoubleSide });
  const prof = []; for (let k = 0; k <= 12; k++) { const y = k / 12; prof.push(new THREE.Vector2(.26 + 1.1 * y * y + .06 * Math.sin(y * 11), y)); }
  const lathe = (sc, seg) => new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p.x * sc, p.y)), seg).rotateX(Math.PI / 2);
  const outer = new THREE.Mesh(lathe(1, 16), body), skin = new THREE.Mesh(lathe(1.02, 16), mat), core = new THREE.Mesh(lathe(.45, 10), foam);
  for (const m of [outer, skin, core]) { m.renderOrder = 3; m.frustumCulled = false; grp.add(m); }
  body.userData.noBake = mat.userData.noBake = foam.userData.noBake = true;
  grp.userData = { noBake: true, body, mat, foam, tex, tex2 };
  return grp;
}
