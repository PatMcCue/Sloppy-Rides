// Road paint: stall lines, stripes and lettering on a lot, as one mesh of thin quads over one small sheet, instead of a
// picture the size of the whole lot that is nearly all empty (16 MB on the graphics card for a 2048 x 1536 one). Sharper
// up close too. Lines are worn: the paint is thin and flaked where the tyres go.
//   const G = groundPaint(g, y); G.line(x0, z0, x1, z1, width, '#fff', alpha); G.words('TEXT', x, z, height, yaw, '#fff', alpha); G.done();
import * as THREE from 'three';
import { paint } from '../kit.js';
import { words } from './lkit.js';

const W = 1024, STRIP = 32, ROW = 64;
export function groundPaint(g, y = .02) {
  const texts = [], P = [], U = [], C = [], N = [], I = [], col = new THREE.Color();
  const quad = (pts, u0, v0, u1, v1, color, a) => { const n = P.length / 3; for (const [x, z] of pts) { P.push(x, 0, z); N.push(0, 1, 0); col.set(color); C.push(col.r, col.g, col.b, a); } U.push(u0, v0, u1, v0, u1, v1, u0, v1); I.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  let s = 0; const kit = {
    line(x0, z0, x1, z1, w = .14, color = '#fff', a = .85) {
      const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L * w / 2, nz = (x1 - x0) / L * w / 2; s = (s * 7 + 13) % 97; // every line starts somewhere else along the worn strip
      for (let d = 0; d < L - .01; d += 12) { const e = Math.min(L, d + 12), at = t => [x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L], A = at(d), B = at(e), u = ((s + d) % 97) / 97 * .5; // 12 m to a half sheet
        quad([[A[0] + nx, A[1] + nz], [B[0] + nx, B[1] + nz], [B[0] - nx, B[1] - nz], [A[0] - nx, A[1] - nz]], u, 4 / STRIP, u + (e - d) / 12 * .5, 1 - 4 / STRIP, color, a); }
      return kit; },
    words(text, x, z, h, yaw = 0, color = '#fff', a = .8) { texts.push({ text, x, z, h, yaw, color, a }); return kit; },
    done() {
      const rows = texts.length, H = THREE.MathUtils.ceilPowerOfTwo(STRIP + rows * ROW), wide = [];
      const tex = paint(W, H, (c, w, hh) => {
        c.clearRect(0, 0, w, hh); c.fillStyle = '#fff'; c.fillRect(0, 0, w, STRIP); const kx = w / W, ky = hh / H;
        c.save(); c.scale(kx, ky); texts.forEach((t, k) => { words(c, t.text, W / 2, STRIP + (k + .5) * ROW, ROW * .72, '#fff'); });
        c.globalCompositeOperation = 'destination-out'; for (let i = 0; i < W * H / 60; i++) { c.fillStyle = `rgba(0,0,0,${Math.random() * .75})`; c.beginPath(); c.ellipse(Math.random() * W, Math.random() * H, .6 + Math.random() * 3.4, .5 + Math.random() * 1.6, Math.random() * 3, 0, 7); c.fill(); } c.restore();
      });
      const m2 = document.createElement('canvas').getContext('2d'); texts.forEach((t, k) => { m2.font = `900 ${ROW * .72}px Bungee, Impact`; wide.push(Math.min(W, m2.measureText(t.text).width * 1.15 + 24)); });
      const V = v => 1 - v / H; for (let i = 0; i < U.length; i += 2) U[i + 1] = V(U[i + 1] * STRIP); // lines live in the top strip
      texts.forEach((t, k) => { const hw = wide[k] / ROW * t.h / 2 / .72, hh = t.h / 2 / .72, c = Math.cos(t.yaw), sn = Math.sin(t.yaw), at = (a, b) => [t.x + a * c + b * sn, t.z - a * sn + b * c], y0 = STRIP + k * ROW;
        quad([at(-hw, hh), at(hw, hh), at(hw, -hh), at(-hw, -hh)], .5 - wide[k] / W / 2, V(y0 + ROW), .5 + wide[k] / W / 2, V(y0), t.color, t.a); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); geo.setIndex(I);
      tex.anisotropy = 8; const m = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.y = y; m.receiveShadow = true; g.add(m); return m;
    },
  };
  return kit;
}
