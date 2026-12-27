// Where a road leaves a lot: it runs on past the edge (horizons.js lays the far part) and is closed to traffic for the derby, the
// way a town shuts a street for a fair: a row of striped barricades and a sign. Nothing here is solid and nothing stands inside
// the lot's edge, which is what turns trucks back, so there is nothing to get stuck on. Two draws per closed road.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, paint } from '../kit.js';

const box = (w, h, d, c, x, y, z, rx = 0) => {
  const q = new THREE.BoxGeometry(w, h, d); if (rx) q.rotateX(rx); q.translate(x, y, z);
  const n = q.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(a, i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q;
};
// x, z: the middle of the road; yaw: 0 = the road runs along z, PI / 2 = along x; w: how wide a road
export function roadClosed(g, x, z, yaw, w, sign = ['ROAD CLOSED', 'FOOD TRUCK DISAGREEMENT']) {
  const parts = [], n = Math.max(2, Math.round(w / 3)), L = w / n - .35;
  for (let k = 0; k < n; k++) {
    const cx = (k + .5 - n / 2) * w / n, off = (k % 2 ? .25 : -.2);
    for (const s of [-1, 1]) { parts.push(box(.09, 1.65, .09, '#e8e6de', cx + s * (L / 2 - .2), .82, off), box(.12, .07, 1.3, '#8a8a8e', cx + s * (L / 2 - .2), .05, off)); }
    for (const y of [.55, 1, 1.45]) { const m = Math.round(L / .4); for (let i = 0; i < m; i++) parts.push(box(L / m + .001, .24, .05, i % 2 ? '#f4f1e8' : '#e0561e', cx - L / 2 + (i + .5) * L / m, y, off)); }
    parts.push(box(.2, .2, .1, '#ffb020', cx - L / 2 + .15, 1.72, off));
  }
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const m = new THREE.Mesh(mergeGeometries(parts), toon('#fff', { vc: true })); m.castShadow = true; grp.add(m);
  if (sign) {
    const t = paint(512, 192, (c, W, H) => { c.fillStyle = '#e86a1c'; c.fillRect(0, 0, W, H); c.strokeStyle = '#1a1410'; c.lineWidth = 8; c.strokeRect(10, 10, W - 20, H - 20); c.fillStyle = '#1a1410'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '900 62px Rubik, Arial'; c.fillText(sign[0], W / 2, H * .4, W - 50); c.font = '700 27px Rubik, Arial'; c.fillText(sign[1], W / 2, H * .72, W - 50); });
    // read from both sides: two faces back to back, neither one mirrored
    const f = [0, Math.PI].map(r => new THREE.PlaneGeometry(3.4, 1.27).translate(0, 0, .05).rotateY(r)), b = new THREE.Mesh(mergeGeometries(f), toon('#fff', { map: t })); b.position.set(0, 2.45, 0); grp.add(b);
  }
  g.add(grp); return grp;
}
