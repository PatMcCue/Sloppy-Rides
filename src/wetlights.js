// Neon, lamps and headlights on the ground (High's extras, rich.js): wet blacktop mirrors every sign and lamp near you as a
// long, broken streak, and a lit sign throws a little of its own colour on whatever it hangs over.
//
// No lights, no extra drawing, no second look at the scene. Each source is an upright rectangle (or a small ball) in a short
// uniform list, and the ground's shader (detail.js) works out for each of its own pixels where the mirrored ray lands on it. The list is
// refilled for each camera just before it draws: the few strongest sources from where that camera stands.
import * as THREE from 'three';
import { rich } from './rich.js';
import { solidAt } from './camguard.js';

const N = 14, LAMPS = 6; // slots, and how many of them trucks may take
const vec4s = () => Array.from({ length: N }, () => new THREE.Vector4());
// uSrcA: centre, half width | uSrcB: facing x, z, half height, kind (0 ball, 1 lit on one side, 2 on both) | uSrcC: colour, how much it spills
const U = { rich, uSrcN: { value: 0 }, uSrcA: { value: vec4s() }, uSrcB: { value: vec4s() }, uSrcC: { value: vec4s() }, uDamp: { value: 0 } };

// ---------- the shader's share (pasted into the ground's by detail.js) ----------
export const wetLights = {
  uniforms: U,
  pars: `
    uniform float rich; uniform int uSrcN; uniform vec4 uSrcA[${N}]; uniform vec4 uSrcB[${N}]; uniform vec4 uSrcC[${N}]; uniform float uDamp; varying vec3 vSrcW;
    // P: this bit of ground. wet: 0..1. rough: the spread of the mirror's slopes. bump: this pixel's own slope
    vec3 wetLights( vec3 P, vec3 albedo, float wet, float rough, vec2 bump ) {
      vec3 V = normalize( cameraPosition - P ), glow = vec3( 0.0 ); vec3 Rr = vec3( - V.x, max( V.y, 0.03 ), - V.z );
      float fres = wet * ( 0.13 + 0.87 * pow( 1.0 - clamp( V.y, 0.0, 1.0 ), 4.0 ) ), m2 = rough * rough;
      for ( int i = 0; i < ${N}; i ++ ) {
        if ( i >= uSrcN ) break;
        vec4 a = uSrcA[ i ], b = uSrcB[ i ], c = uSrcC[ i ]; vec3 L = a.xyz - P;
        vec2 n = b.w < 0.5 ? - normalize( L.xz + 1e-4 ) : b.xy; // a ball faces everyone
        float front = - dot( n, L.xz ); if ( b.w > 1.5 && front < 0.0 ) { n = - n; front = - front; }
        if ( front <= 0.0 ) continue; // behind the sign
        float d2 = dot( L, L );
        if ( c.a > 0.0 ) glow += albedo * c.rgb * ( c.a * a.w * b.z * front * max( L.y, 0.0 ) / ( d2 * d2 + 4.0 ) ); // light spilled on the ground
        float k = - dot( Rr.xz, n ); if ( wet < 0.02 || k < 0.02 ) continue;
        float t = front / k; vec3 q = Rr * t - L; // where the mirrored ray crosses the sign's plane, from its middle
        float u = dot( q.xz, vec2( - n.y, n.x ) ), wide = 2.0 * t * Rr.y, tall = 2.0 * t;
        float su = max( abs( u + bump.x * wide ) - a.w, 0.0 ) / wide, sv = max( abs( q.y + bump.y * tall ) - b.z, 0.0 ) / tall;
        float cover = a.w / ( a.w + rough * wide ) * b.z / ( b.z + rough * tall ); // a small lamp smeared over a rough road is fainter
        glow += c.rgb * ( ( c.a > 0.0 ? 2.8 : b.w < 0.5 ? 26.0 : 11.0 ) * fres * cover * // a lamp is far brighter than the white it is painted with
          exp( - ( su * su + sv * sv * 0.3 ) / m2 ) );
      }
      return glow;
    }`,
};

// ---------- finding what glows ----------
const v = new THREE.Vector3(), w = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M4 = new THREE.Matrix4();
const average = new WeakMap(); // texture -> small copy of its pixels
function pixels(tex) {
  if (average.has(tex)) return average.get(tex);
  let out = null; try { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(tex.image, 0, 0, 16, 16); out = x.getImageData(0, 0, 16, 16).data; } catch (e) { /* not a picture we can read */ }
  average.set(tex, out); return out;
}
const lin = c => (c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
// the average colour a texture shows between two uv corners (see-through parts count as dark)
function tint(tex, u0, v0, u1, v1, out) {
  const D = tex && pixels(tex); if (!D) return out.setRGB(1, 1, 1);
  const lo = (a, b) => Math.max(0, Math.min(15, Math.floor(Math.min(a, b) * 16))), hi = (a, b) => Math.max(0, Math.min(15, Math.ceil(Math.max(a, b) * 16) - 1));
  let r = 0, g = 0, b = 0, n = 0; const fl = tex.flipY !== false;
  for (let j = lo(v0, v1); j <= hi(v0, v1); j++) for (let i = lo(u0, u1); i <= hi(u0, u1); i++) { const k = ((fl ? 15 - j : j) * 16 + i) * 4, a = D[k + 3] / 255; const R = lin(D[k]) * a, G = lin(D[k + 1]) * a, B = lin(D[k + 2]) * a, l = .03 + Math.max(R, G, B); r += R * l; g += G * l; b += B * l; n += l; } // bright lettering counts for more than the board behind it
  return n ? out.setRGB(r / n, g / n, b / n) : out.setRGB(1, 1, 1);
}
const peak = c => Math.max(c.r, c.g, c.b);
// a material that shines: unlit and brighter than paint, or strongly emissive. Returns its live colour, or null
function glowOf(m) {
  if (!m || Array.isArray(m) || m.blending === THREE.AdditiveBlending || !m.visible) return null;
  if (m.isMeshBasicMaterial) return peak(m.color) >= (m.map ? 1.05 : 1.3) ? { color: m.color, map: m.map } : null;
  if (m.emissive && peak(m.emissive) * m.emissiveIntensity >= 1.5) return { color: m.emissive, map: m.emissiveMap, k: m };
  return null;
}
// Break a shining mesh into sources: one for a plain sign, one per CELL metres for long welded runs of them.
const CELL = 8;
function sourcesOf(o, G, out, skip, grp) { // grp: the part of the mesh this material covers
  const g = o.geometry, P = g.attributes.position, I = g.index, uv = g.attributes.uv, all = I ? I.count : P.count, first = grp ? grp.start / 3 : 0, tris = Math.min(grp ? grp.count : Infinity, all) / 3; if (!P || tris > 6000) return;
  const count = o.isInstancedMesh ? Math.min(o.count, 800) : 1, cells = new Map(); if (count * tris > 40000) return;
  for (let n = 0; n < count; n++) {
    M4.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(n, M4); M4.premultiply(o.matrixWorld); }
    for (let t = first; t < first + tris; t++) {
      const i = [0, 1, 2].map(k => I ? I.getX(t * 3 + k) : t * 3 + k);
      A.fromBufferAttribute(P, i[0]).applyMatrix4(M4); B.fromBufferAttribute(P, i[1]).applyMatrix4(M4); C.fromBufferAttribute(P, i[2]).applyMatrix4(M4);
      v.subVectors(B, A).cross(w.subVectors(C, A)); const area = v.length() / 2; if (area < 1e-6) continue; v.normalize();
      const cx = (A.x + B.x + C.x) / 3, cy = (A.y + B.y + C.y) / 3, cz = (A.z + B.z + C.z) / 3, key = tris <= 12 && count === 1 ? 0 : `${Math.floor(cx / CELL)},${Math.floor(cy / CELL)},${Math.floor(cz / CELL)}`;
      let c = cells.get(key); if (!c) cells.set(key, c = { area: 0, sum: new THREE.Vector3(), big: 0, n: new THREE.Vector3(), box: new THREE.Box3(), u0: 9, v0: 9, u1: -9, v1: -9 });
      c.area += area; c.sum.addScaledVector(v, area); if (area > c.big && Math.abs(v.y) < .7) { c.big = area; c.n.copy(v); }
      c.box.expandByPoint(A).expandByPoint(B).expandByPoint(C);
      if (uv) for (const k of i) { const x = uv.getX(k), y = uv.getY(k); c.u0 = Math.min(c.u0, x); c.u1 = Math.max(c.u1, x); c.v0 = Math.min(c.v0, y); c.v1 = Math.max(c.v1, y); }
    }
  }
  const inv = M4.copy(o.matrixWorld).invert().clone();
  for (const c of cells.values()) {
    const s = c.box.getSize(new THREE.Vector3()), at = c.box.getCenter(new THREE.Vector3()), big = Math.max(s.x, s.y, s.z);
    if (at.y > 40 || big > 70 || skip(at) || (s.y < .1 && big > 1 && at.y < 2)) continue; const tube = s.y < .16 && at.y > 2 && big < 4; // a strip light on a ceiling shines down like a lamp
    // the moon, road paint, pickup rings
    const ball = tube || big < .7 || c.big < c.area * .08 || !c.big, n = c.n.setY(0).normalize();
    const hw = ball ? tube ? .7 : Math.max(.28, Math.max(s.x, s.z) / 2) : Math.max(.1, (Math.abs(n.z) * s.x + Math.abs(n.x) * s.z) / 2), hh = Math.max(ball ? .22 : .1, s.y / 2);
    const col = tint(G.map, c.u0, c.v0, c.u1, c.v1, new THREE.Color()), grey = (col.r + col.g + col.b) / 3;
    if (G.map) for (const k of ['r', 'g', 'b']) col[k] = Math.max(0, grey + (col[k] - grey) * 2.1); // averaged over a whole sign, neon goes muddy: put its colour back
    if (peak(col) * peak(G.color) < .12) continue;
    const both = !ball && (G.both || c.sum.length() < c.area * .5);
    out.push({ o, m: G, at, local: at.clone().applyMatrix4(inv), n, hw, hh, col, kind: ball ? 0 : both ? 2 : 1, spill: ball ? 0 : 1, sees: [] });
  }
}

/** Every shining thing in the lot, as rectangles and balls (also what the baked light in sitemap.js starts from). */
export function findGlows(g) {
  const trucks = new Set(); for (const t of g.trucks) { trucks.add(t.m.root); for (const x of t.m.wheels) trucks.add(x.group); }
  const B0 = g.bounds, skip = p => Math.abs(p.x) > B0.x + 30 || Math.abs(p.z) > B0.z + 30, list = [];
  g.S.updateMatrixWorld(true);
  (function walk(o) { if (!o.visible || o.userData.backdrop || trucks.has(o)) return; if (o.isMesh && !o.userData.outline && !o.isBatchedMesh) { const M = o.material; for (const grp of Array.isArray(M) ? o.geometry.groups : [null]) { const m = grp ? M[grp.materialIndex] : M, G = glowOf(m); if (G) { G.both = m.side === THREE.DoubleSide; sourcesOf(o, G, list, skip, grp); } } } for (const c of o.children) walk(c); })(g.S);
  return list;
}
/** Once per match, after the level is built and welded: list what glows, and refill the shader's list before every view is drawn. */
export function setupWetLights(g) {
  U.uSrcN.value = 0; U.uDamp.value = 0;
  if (!rich.build) return;
  const night = g.atmo?.tod === 'night', rain = g.storm?.kind === 'rain'; if (!night && !rain) return;
  U.uDamp.value = night && !rain ? 1 : 0; // a clear night: the blacktop still has puddles standing in its low spots
  const list = g.glowList || findGlows(g); g.glowList = null;
  // a string of little bulbs is one soft line, not forty sources
  const small = list.filter(s => s.kind === 0), out = list.filter(s => s.kind); while (small.length) {
    const a = small.shift(), box = new THREE.Box3().setFromCenterAndSize(a.at, v.set(a.hw * 2, a.hh * 2, a.hw * 2)); let lit = a.hw * a.hh; const col = a.col.clone().multiply(a.m.color); let n = 1;
    for (let i = small.length - 1; i >= 0; i--) { const s = small[i]; if (s.at.distanceTo(a.at) > 3) continue; box.expandByPoint(s.at); lit += s.hw * s.hh; col.add(s.col.clone().multiply(s.m.color)); n++; small.splice(i, 1); }
    if (n > 1) { const s = box.getSize(new THREE.Vector3()); box.getCenter(a.at); a.local.copy(a.at).applyMatrix4(M4.copy(a.o.matrixWorld).invert()); a.hw = Math.max(a.hw, Math.hypot(s.x, s.z) / 4); a.hh = Math.max(a.hh, s.y / 2); a.dim = Math.min(1, Math.sqrt(lit / (a.hw * a.hh))); a.mix = col.multiplyScalar(1 / n); }
    out.push(a);
  }
  g.glows = out;
  const inScene = o => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === g.S) return true; } return false; };
  // is the way from the camera to the source clear of buildings? (the camera guard's height map: a few array lookups)
  const clear = (cam, p) => { const L = cam.distanceTo(p), n = Math.min(24, Math.ceil(L / 1.5)); for (let i = 1; i < n; i++) { const t = i / n * Math.max(0, 1 - 1.2 / L); if (solidAt(g, cam.x + (p.x - cam.x) * t, cam.y + (p.y - cam.y) * t, cam.z + (p.z - cam.z) * t, 0)) return false; } return true; };
  const lamps = new WeakMap(), pool = [], picks = [], cp = new THREE.Vector3(), cf = new THREE.Vector3();
  const lampsOf = t => { let k = lamps.get(t); if (!k) { const near = names => names.map(n => t.parts.find(p => p.name === n)).filter(Boolean); lamps.set(t, k = [['headL', 'headR'], ['tailL', 'tailR']].map((names, back) => near(names).map(pt => ({ pt, truck: t, back, at: new THREE.Vector3(), n: new THREE.Vector3(), hw: back ? .13 : .16, hh: back ? .16 : .15, kind: 1, spill: 0 })))); } return k; };
  let frame = 0;
  const fill = (cam, slot) => {
    cam.getWorldPosition(cp); cam.getWorldDirection(cf); pool.length = 0; frame++;
    for (let i = 0; i < out.length; i++) {
      const s = out[i]; if ((i + frame) % 20 === 0) { s.gone = !inScene(s.o); if (!s.gone) s.at.copy(s.local).applyMatrix4(s.o.matrixWorld); }
      if (s.gone) continue;
      const dx = s.at.x - cp.x, dz = s.at.z - cp.z, d = Math.hypot(dx, dz), size = Math.sqrt(s.hw * s.hh); if (d - s.hw > 90) continue;
      if (d > 12 + s.hw && dx * cf.x + dz * cf.z < 0) continue; // well behind the camera: its streak is too
      if (s.kind === 1 && s.n.x * dx + s.n.z * dz > 0) continue; // facing away
      pool.push([(.35 + size) * (1 - d / (90 + s.hw)) / (6 + Math.max(0, d - s.hw)), s]);
    }
    pool.sort((a, b) => b[0] - a[0]);
    picks.length = 0;
    // trucks: whichever end you're looking at, white in front and red behind
    const near = g.trucks.filter(t => !t.dead && !t.disposed && t.up().y > .4).map(t => [t.m.root.position.distanceTo(cp), t]).filter(a => a[0] < 80).sort((a, b) => a[0] - b[0]);
    for (const [d, t] of near) {
      if (picks.length >= LAMPS) break; const q = t.m.root.quaternion; v.set(0, 0, 1).applyQuaternion(q).setY(0).normalize(); const back = v.dot(w.subVectors(cp, t.m.root.position)) < 0 ? 1 : 0;
      for (const l of lampsOf(t)[back]) if (l.pt.state !== 'gone' && picks.length < LAMPS) { l.pt.root.getWorldPosition(l.at); l.n.copy(v).multiplyScalar(back ? -1 : 1); l.w = (1 - d / 80) * (l.pt.cracked ? .4 : 1); picks.push(l); }
    }
    const room = N - picks.length, cut = pool[room]?.[0] || 0; // sources fade out as they lose their place, so none blinks off
    for (let i = 0; i < Math.min(room, pool.length); i++) { const [k, s] = pool[i]; s.w = cut ? Math.min(1, (k / cut - 1) / .25) : 1; picks.push(s); }
    let n = 0;
    for (const s of picks) {
      let see = s.sees?.[slot] ?? 1; if (s.sees) { if ((n + frame) % 4 === 0 || s.sees[slot] === undefined) s.want = clear(cp, s.at) ? 1 : 0; see = s.sees[slot] = s.sees[slot] === undefined ? s.want : see + (s.want - see) * .12; }
      const k = s.w * see * (s.dim ?? 1); if (k < .01) continue;
      U.uSrcA.value[n].set(s.at.x, s.at.y, s.at.z, s.hw); U.uSrcB.value[n].set(s.n.x, s.n.z, s.hh, s.kind); const c = U.uSrcC.value[n];
      if (s.pt) c.set(...(s.back ? [5, .25, .12] : [9, 8, 6.2]), 0);
      else { const m = s.m, e = m.k ? m.k.emissiveIntensity : 1, a = s.mix; if (a) c.set(a.r, a.g, a.b, 0); else c.set(s.col.r * m.color.r * e, s.col.g * m.color.g * e, s.col.b * m.color.b * e, s.spill);
        if (m.map) { c.x *= 1.8; c.y *= 1.8; c.z *= 1.8; } // lit lettering: the picture's average is mostly dark board
       }
      c.x *= k; c.y *= k; c.z *= k; n++;
    }
    U.uSrcN.value = n;
  };
  const was = g.S.onBeforeRender;
  g.S.onBeforeRender = (R, S, cam, ...a) => { was?.call(g.S, R, S, cam, ...a); if (rich.value && cam.isPerspectiveCamera) fill(cam, Math.max(0, (g.cams || []).indexOf(cam))); };
  (g.cleanups || (g.cleanups = [])).push(() => { g.S.onBeforeRender = () => {}; g.glows = null; U.uSrcN.value = 0; U.uDamp.value = 0; });
}
