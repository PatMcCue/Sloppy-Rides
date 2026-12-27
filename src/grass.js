// A carpet of grass blades (6-blade tufts) around each player: wherever the level painted grass, real blades stand up out of it out
// to ~36 m, swaying in the breeze, coloured from the paint under them, flattened where tyres have been.
//
// Cheap by construction: one InstancedMesh (one draw call, no shadow casting) of 5-blade tufts, filled from 4 m
// chunks. A chunk works out its tufts once (where the paint says grass, using the tyre-mark surface sampler) and keeps
// them as a ready-made block of matrices; when the player crosses into a new chunk the visible blocks are copied into
// the instance buffer. New chunks are worked out a few per frame, so nothing hitches. The carpet has no edge
// to see (Pat 2026-12-27: grass "popping up" ahead of the truck): every tuft has its own distance to start growing at (`thin`: all of
// them are up by a third of the way out, one in eight at the rim), grows slowly, and starts out in the plain colour of the paint under it.
import * as THREE from 'three';
import { toon } from './kit.js';

const IN = .4, RIM = .12; // up to IN of the way out every tuft stands; at the rim this share of them is left
const thin = d => d <= IN ? 1 : d >= 1 ? RIM : 1 - (1 - RIM) * (d - IN) / (1 - IN); // share of a chunk's tufts at d (0 = truck, 1 = rim)
const CH = 4, PER = 66; // chunk size (m) and tufts tried per chunk (~3.2 per m²)
// each chunk gets its own random stream (mulberry32 seeded from the chunk's grid cell), so a chunk always grows the
// same tufts when it comes back into reach. A plain arithmetic hash of (i, j, k) left the tufts in visible rows.
const seeded = (i, j) => { let a = Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function tuftGeometry() {
  const pos = [], col = [], N = 6;
  for (let b = 0; b < N; b++) {
    const a = b / N * Math.PI * 2 + (b % 2) * .4, lean = .1 + (b % 3) * .06, h = .17 + (b % 4) * .045, w = .03;
    const ca = Math.cos(a), sa = Math.sin(a), px = -sa * w, pz = ca * w, ox = ca * .04, oz = sa * .04;
    pos.push(ox - px, 0, oz - pz, ox + px, 0, oz + pz, ox + ca * lean, h, oz + sa * lean);
    col.push(.5, .5, .5, .5, .5, .5, 1.18, 1.18, 1.05);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); // lit like the ground under them
  return g;
}

export class GrassCarpet {
  constructor(g, sampler, quality = 1) {
    this.g = g; this.sampler = sampler;
    this.R = quality >= 1 ? 36 : 25; this.max = quality >= 1 ? 9000 : 4000;
    this.chunks = new Map(); this.queue = []; this.key = null; this.fill = 0; this.trampled = [];
    const mat = toon('#fff', { vc: true, side: THREE.DoubleSide });
    const U = this.U = { uTime: { value: 0 }, uR: { value: this.R }, uC: { value: [0, 1, 2, 3].map(() => new THREE.Vector2(1e5, 1e5)) }, uWind: { value: new THREE.Vector2(1, 0) } };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uR; uniform vec2 uC[4]; uniform vec2 uWind; attribute float rank;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 gI = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          float gD = min(min(distance(gI.xz, uC[0]), distance(gI.xz, uC[1])), min(distance(gI.xz, uC[2]), distance(gI.xz, uC[3])));
          float gCut = uR * (rank < ${RIM.toFixed(2)} ? 1.0 : ${IN.toFixed(2)} + ${(1 - IN).toFixed(2)} * (1.0 - rank) / ${(1 - RIM).toFixed(2)}); // where this tuft starts to grow
          float gF = 1.0 - smoothstep(gCut * 0.6, gCut, gD);
          vColor.rgb = mix(instanceColor, vColor.rgb, 0.15 + 0.85 * smoothstep(uR * 0.85, uR * 0.3, gD));
          transformed *= gF;
          float gS = sin(uTime * 2.3 + gI.x * 0.6 + gI.z * 0.45) + 0.5 * sin(uTime * 3.7 + gI.z * 1.3);
          transformed.xz += uWind * gS * position.y * 0.32;`);
    };
    mat.customProgramCacheKey = () => 'grasscarpet'; mat.userData.noBake = true; mat.userData.noWear = true;
    const im = this.mesh = new THREE.InstancedMesh(tuftGeometry(), mat, this.max);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.rank = new THREE.InstancedBufferAttribute(new Float32Array(this.max), 1).setUsage(THREE.DynamicDrawUsage); im.geometry.setAttribute('rank', this.rank);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = true; im.userData.camThrough = true; im.userData.noCull = true; im.name = 'grasscarpet';
    g.S.add(im);
  }
  // work out one chunk's tufts: try PER spots, keep the ones on painted grass, away from water, mud and roads
  build(ci, cj) {
    const g = this.g, S = this.sampler, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), E = new THREE.Euler(), c = new THREE.Color();
    const mats = [], cols = [], spots = [], B = g.bounds, rnd = seeded(ci, cj);
    for (let k = 0; k < PER; k++) {
      const x = (ci + rnd()) * CH, z = (cj + rnd()) * CH, r = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd();
      if (Math.abs(x) > B.x + 6 || Math.abs(z) > B.z + 6) continue;
      // lawns grow in thick and thin patches, not evenly: a soft wandering density decides who stays
      const n = .5 + .5 * Math.sin(x * .53 + 1.7 * Math.sin(z * .31)) * Math.sin(z * .47 + 1.3 * Math.sin(x * .27)); if (rnd() > .35 + .65 * n) continue;
      const h = g.heightAt(x, z), s = S.sample(x, z, h);
      if (s.kind !== 'grass') continue;
      if (g.waterAt?.(x, z) != null || g.isWater?.(x, z) || g.mudAt?.(x, z, 1.1)) continue;
      const sc = .6 + r * .5;
      M.compose(P.set(x, s.y ?? h, z), Q.setFromEuler(E.set((r2 - .5) * .3, r3 * 6.283, (r4 - .5) * .3)), Sc.set(sc, sc * (.8 + r2 * .6), sc));
      mats.push(...M.elements);
      c.setRGB(s.r, s.g, s.b).convertSRGBToLinear().multiplyScalar(.85 + r * .3); c.g *= .96 + r4 * .1; cols.push(c.r, c.g, c.b);
      spots.push(x, z);
    }
    const ch = { m: new Float32Array(mats), c: new Float32Array(cols), xz: spots, n: spots.length / 2 };
    const X = (ci + .5) * CH, Z = (cj + .5) * CH, H = CH / 2; for (const [tx, tz, tr] of this.trampled) if (Math.abs(tx - X) < H + tr && Math.abs(tz - Z) < H + tr) this.flatten(ch, tx, tz, tr);
    return ch;
  }
  flatten(ch, x, z, r) {
    let hit = false;
    for (let i = 0; i < ch.n; i++) {
      const dx = ch.xz[i * 2] - x, dz = ch.xz[i * 2 + 1] - z; if (dx * dx + dz * dz > r * r) continue;
      const fl = ch.flat || (ch.flat = new Set()); if (fl.has(i)) continue; fl.add(i); const o = i * 16;
      for (const k of [4, 5, 6]) ch.m[o + k] *= .2; // squash along the tuft's own up axis
      ch.c[i * 3] *= .62; ch.c[i * 3 + 1] *= .55; ch.c[i * 3 + 2] *= .5; hit = true;
    }
    return hit;
  }
  // tyres call this (via g.trample): flatten what's built, and remember it for chunks built later
  trample(x, z, r) {
    const ci = Math.floor(x / CH), cj = Math.floor(z / CH);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const dx = Math.max(0, Math.abs((i + .5) * CH - x) - CH / 2), dz = Math.max(0, Math.abs((j + .5) * CH - z) - CH / 2); if (dx * dx + dz * dz > r * r) continue; // out of the tyre's reach
      const ch = this.chunks.get(i * 8192 + j); if (ch && this.flatten(ch, x, z, r)) this.redraw(ch);
    }
    if (this.trampled.length < 4000) this.trampled.push([x, z, r]);
  }
  // a chunk that changed goes back into its place in the buffer, and only that stretch is sent
  redraw(ch) {
    if (ch.fill !== this.fill || !this.fill) return; // not in the picture: it's copied in when it is
    const im = this.mesh; im.instanceMatrix.array.set(ch.m.subarray(0, ch.up * 16), ch.at * 16); im.instanceColor.array.set(ch.c.subarray(0, ch.up * 3), ch.at * 3);
    im.instanceMatrix.addUpdateRange(ch.at * 16, ch.up * 16); im.instanceColor.addUpdateRange(ch.at * 3, ch.up * 3); im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
  }
  update(dt) {
    const g = this.g, U = this.U; U.uTime.value += dt;
    const w = g.fx?.wind; if (w) { const s = Math.hypot(w.x, w.z) || 1; U.uWind.value.set(w.x / s * Math.min(1.6, .5 + s * .4), w.z / s * Math.min(1.6, .5 + s * .4)); }
    const centres = (g.players || [g.player]).map(p => p?.truck?.body?.position).filter(Boolean);
    const R = this.R * (centres.length > 2 ? .7 : centres.length > 1 ? .82 : 1); U.uR.value = R;
    for (let k = 0; k < 4; k++) { const c = centres[k]; U.uC.value[k].set(c ? c.x : 1e5, c ? c.z : 1e5); }
    // which chunks are in reach: everything goes in afresh when a truck enters another square, in between new ones join at the end
    let key = ''; for (const c of centres) key += Math.floor(c.x / CH) + ',' + Math.floor(c.z / CH) + ';';
    const fresh = key !== this.key, want = [], seen = new Set();
    for (const c of centres) {
      const ci = Math.floor(c.x / CH), cj = Math.floor(c.z / CH), n = Math.ceil(R / CH);
      for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
        const dx = Math.max(0, Math.abs((i + .5) * CH - c.x) - CH / 2), dz = Math.max(0, Math.abs((j + .5) * CH - c.z) - CH / 2); let dd = dx * dx + dz * dz; if (dd > R * R) continue;
        const k = i * 8192 + j; if (seen.has(k)) continue; seen.add(k);
        if (centres.length > 1) for (const o of centres) dd = Math.min(dd, Math.max(0, Math.abs((i + .5) * CH - o.x) - CH / 2) ** 2 + Math.max(0, Math.abs((j + .5) * CH - o.z) - CH / 2) ** 2);
        if (!fresh) { const ch = this.chunks.get(k); if (ch && (!ch.n || ch.fill === this.fill)) continue; }
        want.push([k, i, j, dd]);
      }
    }
    // work out missing chunks, nearest first, a few a frame
    let built = 0; want.sort((a, b) => a[3] - b[3]);
    for (const [k, i, j] of want) { if (this.chunks.has(k)) continue; if (built >= 4) break; this.chunks.set(k, this.build(i, j)); built++; }
    if (fresh) { this.key = key; this.fill++; this.mesh.count = 0; }
    const im = this.mesh, A = im.instanceMatrix.array, C = im.instanceColor.array, K = this.rank.array, from = im.count; let n = from;
    for (const [k, , , dd] of want) { // a chunk's tufts are in random order, so its first few are an even sample. CH * 1.42 = how much closer it can get before the next fresh start
      const ch = this.chunks.get(k); if (!ch || !ch.n) continue; const up = Math.ceil(ch.n * thin((Math.sqrt(dd) - CH * 1.42) / R)); if (n + up > this.max) break;
      ch.fill = this.fill; ch.at = n; ch.up = up; A.set(up < ch.n ? ch.m.subarray(0, up * 16) : ch.m, n * 16); C.set(up < ch.n ? ch.c.subarray(0, up * 3) : ch.c, n * 3); for (let q = 0; q < up; q++) K[n + q] = q / ch.n; n += up;
    }
    if (n > from) {
      if (fresh) { im.instanceMatrix.clearUpdateRanges(); im.instanceColor.clearUpdateRanges(); this.rank.clearUpdateRanges(); }
      im.count = n; im.instanceMatrix.addUpdateRange(from * 16, (n - from) * 16); im.instanceColor.addUpdateRange(from * 3, (n - from) * 3); this.rank.addUpdateRange(from, n - from); im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = this.rank.needsUpdate = true;
    }
    if (this.chunks.size > 1200) for (const k of [...this.chunks.keys()].slice(0, 300)) if (!seen.has(k)) this.chunks.delete(k); // forget far chunks
  }
}
