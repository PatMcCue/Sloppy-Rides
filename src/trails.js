// Shot trails: a coloured ribbon behind every shot that matters, so you can follow your own rocket through a crowd.
// Yours are wide and bright; a rival's shot only gets a thin one when it's coming at a player. All of them are one mesh
// and one draw call, drawn after the smoke (it doesn't write depth) so smoke and rain can't hide them; walls still do.
import * as THREE from 'three';

// colour, width (m), seconds it hangs, { a: opacity, soft: no white-hot core and no dot on the shot }, by weapon id ('sig' = a signature move, 'sauce' = anything unlisted)
const LOOK = {
  fry: ['#ffd23a', .1, .13], rocket: ['#ff5a1e', .6, .9], mortar: ['#ffe27a', .5, 1], meatball: ['#c22a14', .3, .32, { a: .5, soft: true }], harpoon: ['#ffb020', .42, .7],
  shotgun: ['#ff4a1e', .16, .22], waffle: ['#ffc04a', .5, .6], popper: ['#8be04a', .5, .8], melt: ['#ffb52e', .16, .3, { a: .35, soft: true }], soup: ['#e8602a', .4, .5, { a: .5, soft: true }], wheel: ['#ffb52e', .3, .35, { a: .35, soft: true }], sig: ['#ffe9a0', .5, .6], sauce: ['#ffd23a', .26, .4],
};
export const shotColor = id => (LOOK[id] || LOOK.sauce)[0];
const MAX = 40, P = 14, COL = {};

export class Trails {
  constructor(scene) {
    this.list = []; const n = MAX * P * 2, g = this.g = new THREE.BufferGeometry(), dyn = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.pos = dyn('position', 3); this.dir = dyn('aDir', 3); this.col = dyn('aCol', 4); this.sw = dyn('aSW', 3); // side (-1, 1), width, hot core (0 or 1)
    const ix = new Uint16Array(MAX * (P - 1) * 6); this.ix = new THREE.BufferAttribute(ix, 1).setUsage(THREE.DynamicDrawUsage); g.setIndex(this.ix); g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `attribute vec3 aDir; attribute vec4 aCol; attribute vec3 aSW; varying vec4 vCol; varying float vS, vHot;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 d = (modelViewMatrix * vec4(aDir, 0.0)).xyz, s = cross(d, mv.xyz); float L = length(s);
  if (L > 1e-5) mv.xyz += s / L * aSW.x * max(aSW.y, -mv.z * .0045 * step(.001, aSW.y)); // never thinner than a few pixels, however far off
  vCol = aCol; vS = aSW.x; vHot = aSW.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vCol; varying float vS, vHot;
void main(){ float e = 1.0 - abs(vS), a = smoothstep(0.0, .45, e); vec3 c = mix(vCol.rgb * (1.0 + .25 * vHot), vec3(1.9, 1.75, 1.45), smoothstep(.55, 1.0, e) * .75 * vHot); // hot core, coloured edge
  gl_FragColor = vec4(c, vCol.a * a); if (gl_FragColor.a < .004) discard;
  #include <colorspace_fragment>
}` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; scene.add(this.mesh);
  }
  // follow an object for as long as it's in the scene (or `secs`). k: 1 = yours, less = thinner and fainter
  // who: the player (0-3) who fired it; hitfx.js marks the slow, heavy shots with a dot that shows through smoke
  follow(obj, id, k = 1, secs = 6, who = -1) {
    if (this.list.length >= MAX) { const i = this.list.findIndex(t => t.k < k || !t.obj); if (i < 0) return; this.list.splice(i, 1); }
    const [c, w, hang, o = {}] = LOOK[id] || LOOK.sauce; this.list.push({ obj, dot: who >= 0 && id !== 'fry' && id !== 'shotgun' && !o.soft ? c : null, who, c: COL[c] || (COL[c] = new THREE.Color(c)), w: w * (.45 + .55 * k), a: k * (o.a || 1), hot: o.soft ? 0 : 1, hang, left: secs, t: 0, pts: [] });
  }
  update(dt) {
    let v = 0, q = 0; const p = this.pos.array, d = this.dir.array, c = this.col.array, s = this.sw.array, ix = this.ix.array;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const T = this.list[i], L = T.pts; T.t += dt;
      if (T.obj && (!T.obj.parent || (T.left -= dt) <= 0)) { if (L.length) { const e = L[0], o = T.obj.position; if (Math.abs(o.x - e.x) + Math.abs(o.y - e.y) + Math.abs(o.z - e.z) < 4) { e.x = o.x; e.y = o.y; e.z = o.z; } } T.obj = null; } // let go: what's left fades where it is
      if (T.obj) {
        const o = T.obj.position, gap = T.hang / (P - 2);
        if (L.length < 2 || T.t - L[1].t >= gap) L.unshift({ x: o.x, y: o.y, z: o.z, t: T.t }); else { const h = L[0]; h.x = o.x; h.y = o.y; h.z = o.z; h.t = T.t; } // the head rides on the shot; a new joint every so often
        if (L.length > P) L.length = P;
      }
      while (L.length && T.t - L[L.length - 1].t > T.hang) L.pop();
      if (!L.length && !T.obj) { this.list.splice(i, 1); continue; }
      if (L.length < 2) continue;
      for (let j = 0; j < L.length; j++) {
        const h = L[j], a = L[Math.max(0, j - 1)], b = L[Math.min(L.length - 1, j + 1)], f = Math.max(0, 1 - (T.t - h.t) / T.hang);
        for (let e = -1; e < 2; e += 2, v++) {
          p[v * 3] = h.x; p[v * 3 + 1] = h.y; p[v * 3 + 2] = h.z; d[v * 3] = a.x - b.x; d[v * 3 + 1] = a.y - b.y; d[v * 3 + 2] = a.z - b.z;
          c[v * 4] = T.c.r; c[v * 4 + 1] = T.c.g; c[v * 4 + 2] = T.c.b; c[v * 4 + 3] = .95 * T.a * f; s[v * 3] = e; s[v * 3 + 1] = T.w * (.25 + .75 * f) * .5; s[v * 3 + 2] = T.hot;
        }
        if (j) { const n = v - 4; ix[q++] = n; ix[q++] = n + 1; ix[q++] = n + 2; ix[q++] = n + 2; ix[q++] = n + 1; ix[q++] = n + 3; }
      }
    }
    if (q || this.g.drawRange.count) for (const a of [this.pos, this.dir, this.col, this.sw, this.ix]) { a.clearUpdateRanges(); a.addUpdateRange(0, (a === this.ix ? q : v * a.itemSize)); a.needsUpdate = true; }
    this.g.setDrawRange(0, q);
  }
}
