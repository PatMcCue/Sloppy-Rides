// Strings of warm bulbs: one instanced draw for every bulb in the lot, however many strings there are. The light they throw on
// the ground and the walls near them is baked with everything else that shines (sitemap.js).
//   const B = bulbs(g); B.swag(ax, az, bx, bz, y, span, sag); B.line([x, y, z], [x, y, z]); B.done();
import * as THREE from 'three';

export function bulbs(g, { color = '#ffcf78', power = 2.4, r = .1, every = 1.15 } = {}) {
  const at = [], kit = {
    // from post to post, `span` apart, hanging down `sag` in the middle of each span
    swag(ax, az, bx, bz, y, span, sag) { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / every)); for (let k = 0; k <= n; k++) { const u = k / n, q = (u * L / span) % 1; at.push([ax + (bx - ax) * u, y - sag * 4 * q * (1 - q), az + (bz - az) * u]); } return kit; },
    line(a, b) { const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / every)); for (let k = 0; k <= n; k++) at.push(a.map((v, i) => v + (b[i] - v) * k / n)); return kit; },
    ring(x, y, z, R) { const n = Math.round(6.2832 * R / every); for (let k = 0; k < n; k++) { const a = k / n * 6.2832; at.push([x + Math.cos(a) * R, y, z + Math.sin(a) * R]); } return kit; },
    done() {
      const m = new THREE.InstancedMesh(new THREE.OctahedronGeometry(r, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }), at.length), M = new THREE.Matrix4();
      at.forEach(([x, y, z], i) => m.setMatrixAt(i, M.makeTranslation(x, y, z))); m.computeBoundingSphere(); m.userData.noBake = m.material.userData.noBake = true; m.userData.camThrough = true; g.add(m); return m;
    },
  };
  return kit;
}
