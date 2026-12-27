// The lot's own shading, worked out once as the match loads and read back by the ground shader (detail.js) with a single
// texture lookup, so it costs the frame nothing. One small two-channel map laid over the whole lot from above:
//   R  how open the sky is here: the ground darkens toward the foot of buildings and big trees, and under canopies, the way
//      it does when less light can get in. Taken from the camera guard's solid map (camguard.js), so it fits every level.
//   G  wear: patches of darker and paler ground, tyre ruts, stains, cracks and wind drifts. This used to be a second see-through
//      sheet drawn and lit over the whole floor (lkit.js wear(), still used on Low); in here it needs no second pass.
//
// And a second, smaller map of the lot's own light: every sign, shopfront, screen and lamp throws its colour on the ground
// and on whatever stands or drives there, blocked by the buildings in between. Baked once, so forty lamps cost what one
// lookup does and no real lights are added. A lamp that gets knocked down takes its light with it.
import * as THREE from 'three';
import { findGlows } from './wetlights.js';
import { solidAt } from './camguard.js';

export const siteU = {
  siteMap: { value: null },
  siteRect: { value: new THREE.Vector4(0, 0, 0, 0) }, // x0, z0, 1/width, 1/depth
  siteDark: { value: new THREE.Color() }, siteLight: { value: new THREE.Color() },
  siteTop: { value: 1e6 }, // flat lots: nothing above about this height is ground (roofs share the ground's shader)
  siteDry: { value: new THREE.Vector4(1, 1, 0, 0) }, siteDryTop: { value: 0 }, // x0, z0, x1, z1 of ground under a roof (g.dryRect), and the roof's height
};
const GLOW_MAX = 3; // the brightest the 8-bit map can say; stored as a square root so dim light keeps its steps
export const glowU = { glowMap: { value: null }, glowRect: siteU.siteRect, glowK: { value: 0 } };
export const GLOW_PARS = 'uniform sampler2D glowMap; uniform vec4 glowRect; uniform float glowK;\n#define SITE_GLOW(p) (pow(texture2D(glowMap, ((p) - glowRect.xy) * glowRect.zw).rgb, vec3(2.0)) * glowK)\n';
export const SITE_PARS = 'uniform sampler2D siteMap; uniform vec4 siteRect; uniform vec3 siteDark; uniform vec3 siteLight; uniform float siteTop; uniform vec4 siteDry; uniform float siteDryTop; varying float vGrainY;';
export const SITE_FRAG = `
        if (siteRect.z > 0.0) {
          vec2 sM = texture2D(siteMap, (vGrainW - siteRect.xy) * siteRect.zw).rg; float sLow = 1.0 - smoothstep(siteTop, siteTop + 1.0, vGrainY), sW = (sM.g * 2.0 - 1.0) * sLow * gUp;
          diffuseColor.rgb = mix(diffuseColor.rgb, sW < 0.0 ? diffuseColor.rgb * siteDark : mix(diffuseColor.rgb, siteLight, 0.6), min(1.0, abs(sW)));
          diffuseColor.rgb *= mix(vec3(0.36, 0.36, 0.44), vec3(1.0), mix(1.0, sM.r, sLow));
        }`;

const blur = (src, nx, nz, r) => { // box blur both ways, twice: close enough to a soft round falloff
  let a = src, b = new Float32Array(nx * nz); const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < nz; j++) { let s = 0; const o = j * nx; for (let i = -r; i <= r; i++) s += a[o + Math.min(nx - 1, Math.max(0, i))]; for (let i = 0; i < nx; i++) { b[o + i] = s / n; s += a[o + Math.min(nx - 1, i + r + 1)] - a[o + Math.max(0, i - r)]; } }
    const c = a === src ? new Float32Array(nx * nz) : a;
    for (let i = 0; i < nx; i++) { let s = 0; for (let j = -r; j <= r; j++) s += b[Math.min(nz - 1, Math.max(0, j)) * nx + i]; for (let j = 0; j < nz; j++) { c[j * nx + i] = s / n; s += b[Math.min(nz - 1, j + r + 1) * nx + i] - b[Math.max(0, j - r) * nx + i]; } }
    a = c;
  }
  return a;
};

// Paint the wear in greys: mid grey = untouched, black = the level's dark tint, white = its light one.
export function wearStrokes(c, W, H, ppm, { patches = 70, tracks = 26, stains = 22, cracks = 0, drifts = 0, strength = 1, extra = null }) {
  const R = Math.random;
  // a soft blotch with a ragged outline: a dozen overlapping puffs strung along a wandering line, never a clean ellipse
  const puff = (x, y, r, col, a) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(.55, `rgba(${col},${a * .55})`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  for (let i = 0; i < patches; i++) {
    let x = R() * W, y = R() * H, a = R() * 6.3; const r = (2 + R() * 9) * ppm, col = R() < .6 ? '0,0,0' : '255,255,255', al = (.045 + R() * .06) * strength;
    for (let k = 0; k < 9; k++) { puff(x, y, r * (.45 + R() * .75), col, al); a += (R() - .5) * 1.8; x += Math.cos(a) * r * .55; y += Math.sin(a) * r * .55; }
  }
  if (drifts) { // long soft streaks all leaning the same way (wind)
    c.save(); c.rotate(-.35);
    for (let i = 0; i < drifts; i++) { const x = R() * W * 1.3 - W * .15, y = R() * H * 1.3, l = (10 + R() * 26) * ppm, t = (.7 + R() * 2.2) * ppm, n = 14, a = (.09 + R() * .1) * strength; for (let k = 0; k < n; k++) { const u = k / (n - 1); puff(x + u * l, y + Math.sin(u * 5 + i) * t * .5, t * (1 + 1.2 * Math.sin(u * 3.14)), '255,255,255', a * Math.sin(u * 3.14)); } }
    c.restore();
  }
  c.lineCap = 'round';
  for (let i = 0; i < tracks; i++) { // two parallel ruts, sweeping arcs and the odd donut; each rut fades in and out along its length
    const donut = R() < .25, cx = R() * W, cy = R() * H, rad = (donut ? 3 + R() * 3 : 14 + R() * 40) * ppm, a0 = R() * 6.3, sweep = donut ? 5 + R() * 4 : .6 + R() * 1.4, gap = 1.7 * ppm, al = (.13 + R() * .15) * strength, n = 10;
    c.strokeStyle = '#000'; c.lineWidth = Math.max(1, .3 * ppm);
    for (const off of [-gap / 2, gap / 2]) for (let k = 0; k < n; k++) { c.globalAlpha = al * Math.sin((k + .5) / n * 3.14); c.beginPath(); c.arc(cx, cy, Math.max(1, rad + off), a0 + sweep * k / n, a0 + sweep * (k + 1) / n); c.stroke(); }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < stains; i++) { // oil: a few drips run together, dark in the middle
    const x = R() * W, y = R() * H, r = (.3 + R() * .8) * ppm; for (let k = 0; k < 7; k++) puff(x + (R() - .5) * r * 3.4, y + (R() - .5) * r * 2.4, r * (.5 + R() * .8), '0,0,0', (.12 + R() * .15) * strength);
  }
  if (extra) extra(c, W, H, ppm); // a level's own marks: (0, 0) is the lot's north-west corner, W x H the whole lot
  c.strokeStyle = '#000'; c.lineWidth = Math.max(1, .06 * ppm); c.lineJoin = 'round';
  for (let i = 0; i < cracks; i++) {
    let x = R() * W, y = R() * H, a = R() * 6.3; c.globalAlpha = (.3 + R() * .25) * strength; c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 8 + R() * 10; k++) { a += (R() - .5) * 1.1; x += Math.cos(a) * ppm * (.6 + R()); y += Math.sin(a) * ppm * (.6 + R()); c.lineTo(x, y); if (R() < .15) { c.moveTo(x, y); a += (R() < .5 ? 1 : -1) * .9; } }
    c.stroke();
  }
  c.globalAlpha = 1;
}

// After the solid map is built. o = what the level asked wear() for, if it did; every other lot gets a light version.
export function buildSiteMap(g) {
  const o = g.siteWear || { patches: 90, tracks: 10, stains: 8, strength: .55 }, M = g.solidMap, ex = g.bounds.x + 12, ez = g.bounds.z + 12;
  const w = g.siteWear ? 1024 : 512, h = Math.max(4, Math.round(w * ez / ex / 4) * 4), ppm = w / (2 * ex);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); wearStrokes(c, w, h, ppm, o);
  const px = c.getImageData(0, 0, w, h).data, out = new Uint8Array(w * h * 2);
  // how much stands around each cell: tall things only (a parked car may leave, a shed won't)
  let near = null, far = null;
  if (M) {
    const n = M.nx * M.nz, H = new Float32Array(n), F = new Float32Array(n);
    for (let j = 0; j < M.nz; j++) for (let i = 0; i < M.nx; i++) {
      const k = j * M.nx + i, t = M.T[k]; if (!(t > -1e9)) continue; const x = -M.ex + (i + .5) * M.cell, z = M.ez - (j + .5) * M.cell, y = g.heightAt(x, z), up = t - y;
      if (up < 2.7) continue; const open = M.B[k] - y > 1.8; // a roof on posts, or a tree's crown: light still gets in from the sides
      H[k] = open ? .5 : 1; F[k] = Math.min(1, up / 9) * (open ? .6 : 1);
    }
    near = blur(H, M.nx, M.nz, Math.max(1, Math.round(1.1 / M.cell))); far = blur(F, M.nx, M.nz, Math.round(4 / M.cell));
  }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = -ex + (i + .5) / w * 2 * ex, z = -ez + (j + .5) / h * 2 * ez, k = j * w + i, edge = Math.min(1, Math.min(i, j, w - 1 - i, h - 1 - j) / (6 * ppm)); // fades out to nothing at the map's rim
    let ao = 0;
    if (M) { const a = (x + M.ex) / M.cell - .5, b = (M.ez - z) / M.cell - .5, i0 = Math.max(0, Math.min(M.nx - 2, a | 0)), j0 = Math.max(0, Math.min(M.nz - 2, b | 0)), u = a - i0, v = b - j0, q = j0 * M.nx + i0; // bilinear, or the blocks show
      const f = A => A[q] * (1 - u) * (1 - v) + A[q + 1] * u * (1 - v) + A[q + M.nx] * (1 - u) * v + A[q + M.nx + 1] * u * v; ao = Math.min(1, f(near) * .8 + f(far) * .7); }
    out[k * 2] = 255 * (1 - ao * edge); out[k * 2 + 1] = 128 + (px[k * 4] - 128) * edge;
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  siteU.siteMap.value?.dispose(); siteU.siteMap.value = t; siteU.siteRect.value.set(-ex, -ez, .5 / ex, .5 / ez); siteU.siteTop.value = g.terrain ? 1e6 : 1.2;
  if (g.dryRect) { siteU.siteDry.value.set(...g.dryRect.slice(0, 4)); siteU.siteDryTop.value = g.dryRect[4]; }
  siteU.siteDark.value.set(o.dark || '#000').lerp(new THREE.Color('#7a7470'), .45); siteU.siteLight.value.set(o.light || '#b8b2a4');
  (g.cleanups || (g.cleanups = [])).push(() => { siteU.siteDry.value.set(1, 1, 0, 0); siteU.siteDryTop.value = 0; siteU.siteRect.value.set(0, 0, 0, 0); if (siteU.siteMap.value === t) siteU.siteMap.value = null; t.dispose(); });
}

const _p = new THREE.Vector3();
export function bakeGlow(g) {
  const tod = g.atmo?.tod, k = { night: 1, sunset: .55, indoor: .8 }[tod] || 0; glowU.glowK.value = 0; if (!k) return;
  const list = (g.glowList = findGlows(g)), R = siteU.siteRect.value, x0 = R.x, z0 = R.y, W = 1 / R.z, D = 1 / R.w, w = 256, h = Math.max(4, Math.round(w * D / W / 4) * 4), cw = W / w, ch = D / h;
  const sum = new Float32Array(w * h * 3), flat = !g.terrain, moving = [], roots = new Set([...g.breakables.map(b => b.obj), ...g.dyn.map(d => d.obj)]);
  const loose = o => { for (; o && o !== g.S; o = o.parent) if (roots.has(o)) return o; return null; };
  // one source's light on every cell in reach: falls off with distance, faces the way it faces, stops at walls
  const throwLight = (s, keep) => {
    const area = 4 * s.hw * s.hh, e = s.m.k ? s.m.k.emissiveIntensity : 1, m = s.m.map ? 1.8 : 1, q = (s.kind ? .55 : 7) * area * e * m, r = s.col.r * s.m.color.r * q, gg = s.col.g * s.m.color.g * q, b = s.col.b * s.m.color.b * q, top = Math.max(r, gg, b); if (!(top > .02)) return;
    const y = s.at.y, reach = Math.min(area > 200 ? 75 : 34, Math.sqrt(top / .012)), i0 = Math.max(0, Math.floor((s.at.x - reach - x0) / cw)), i1 = Math.min(w - 1, Math.ceil((s.at.x + reach - x0) / cw)), j0 = Math.max(0, Math.floor((s.at.z - reach - z0) / ch)), j1 = Math.min(h - 1, Math.ceil((s.at.z + reach - z0) / ch));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + .5) * cw, z = z0 + (j + .5) * ch, gy = (flat ? 0 : g.heightAt(x, z)) + 1, dx = x - s.at.x, dy = gy - y, dz = z - s.at.z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2); if (d > reach) continue;
      let f = 1; if (s.kind) { f = (dx * s.n.x + dz * s.n.z) / d; if (s.kind === 2) f = Math.abs(f); if (f <= 0) continue; f = f * .75 + .25 * Math.min(1, f * 4); } else f = Math.min(1, .25 + Math.max(0, -dy) / d); // lamps shine down
      f *= (1 - d / reach) ** 2 / (d2 + 1.5 + area * .3); if (f * top < .004) continue;
      const n = Math.min(14, Math.ceil(d / 1.6)); let hit = false; for (let a = 1; a < n && !hit; a++) { const t = a / n; if (d * t > 1.6 && solidAt(g, s.at.x + dx * t, y + dy * t, s.at.z + dz * t, 0)) hit = true; } if (hit) continue;
      const o = (j * w + i) * 3; sum[o] += r * f; sum[o + 1] += gg * f; sum[o + 2] += b * f; if (keep) keep.push(o, r * f, gg * f, b * f);
    }
  };
  for (const s of list) { if (s.at.y > 26) continue; const o = loose(s.o); if (o) { const keep = []; throwLight(s, keep); if (keep.length) moving.push({ s, keep, at: s.at.clone() }); } else throwLight(s); }
  const out = new Uint8Array(w * h * 4), enc = v => { v = Math.max(0, v); v = v / (1 + v / 2); return Math.min(255, Math.sqrt(v / GLOW_MAX) * 255); } /* soft knee: right under a big sign is bright, not burnt out */;
  const pack = () => { for (let i = 0; i < w * h; i++) { out[i * 4] = enc(sum[i * 3]); out[i * 4 + 1] = enc(sum[i * 3 + 1]); out[i * 4 + 2] = enc(sum[i * 3 + 2]); out[i * 4 + 3] = 255; }
    // the light at a wall's face must reach the wall, whose own cell is dark: spread it a cell or two into the solid ones
    for (let pass = 0; pass < 2; pass++) { const src = out.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const o = (j * w + i) * 4; if (src[o] + src[o + 1] + src[o + 2] > 12) continue; for (let c = 0; c < 3; c++) out[o + c] = Math.max(src[o + c - 4], src[o + c + 4], src[o + c - w * 4], src[o + c + w * 4]) * .85; } } };
  pack();
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  glowU.glowMap.value = t; glowU.glowK.value = k * GLOW_MAX; g.glowBake = { w, h, sum, moving };
  if (moving.length) { // knocked over, shot out or carted off: its light goes too (looked at one a frame; a re-upload is 200 KB, once)
    let i = 0, dirty = false, wait = 0;
    (g.tickers || (g.tickers = [])).push(dt => {
      wait -= dt; if (moving.length) { i = (i + 1) % moving.length; const e = moving[i]; let o = e.s.o, on = true; for (; o && o !== g.S; o = o.parent) if (!o.visible) on = false; if (!o) on = false; if (on) on = _p.copy(e.s.local).applyMatrix4(e.s.o.matrixWorld).distanceToSquared(e.at) < 1; const c = e.s.m.color; if (on && Math.max(c.r, c.g, c.b) < .6) on = false;
        if (!on) { const K = e.keep; for (let n = 0; n < K.length; n += 4) { sum[K[n]] -= K[n + 1]; sum[K[n] + 1] -= K[n + 2]; sum[K[n] + 2] -= K[n + 3]; } moving.splice(i, 1); dirty = true; } }
      if (dirty && wait <= 0) { pack(); t.needsUpdate = true; dirty = false; wait = .5; }
    });
  }
  (g.cleanups || (g.cleanups = [])).push(() => { glowU.glowK.value = 0; glowU.glowMap.value = null; t.dispose(); });
}
