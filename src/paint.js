// Experimental painterly look (art-style test, not wired into the menus): two screen passes that turn the
// rendered frame into something like a loose oil painting. Pass 1 is an oriented Kuwahara filter: every pixel
// takes the calmest of eight wedge-shaped neighbourhoods, stretched along the local edge direction, so flat areas
// turn into blobs of paint and edges stay crisp. Pass 2 lays brush-stroke texture along that same direction,
// draws loose dark contour lines, pushes the palette (cobalt skies, warm light, violet shadows) and adds canvas weave.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const COMMON = `
  float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
  // local stroke direction from a 5x5 structure tensor at 2 px spacing (returns the tangent, i.e. along the edge)
  vec3 orient(sampler2D t, vec2 uv, vec2 px){
    float s[25];
    for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) s[j * 5 + i] = L(texture2D(t, uv + vec2(float(i - 2), float(j - 2)) * px * 2.).rgb);
    float xx = 0., yy = 0., xy = 0.;
    for (int j = 1; j < 4; j++) for (int i = 1; i < 4; i++) {
      float gx = s[j * 5 + i + 1] - s[j * 5 + i - 1], gy = s[(j + 1) * 5 + i] - s[(j - 1) * 5 + i];
      xx += gx * gx; yy += gy * gy; xy += gx * gy;
    }
    float d = sqrt(max((xx - yy) * (xx - yy) + 4. * xy * xy, 0.));
    float l1 = .5 * (xx + yy + d), l2 = .5 * (xx + yy - d);
    vec2 v = vec2(l1 - xx, -xy); // eigenvector of the smaller eigenvalue = along the edge
    v = length(v) > 1e-6 ? normalize(v) : vec2(1., 0.);
    float aniso = (l1 + l2) > 1e-6 ? (l1 - l2) / (l1 + l2) : 0.;
    return vec3(v, aniso * smoothstep(.01, .06, sqrt(l1))); // weak gradients (grain, noise) don't count as an edge
  }`;

export const PAINT_KUWA = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1280, 720) }, rad: { value: 5 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float rad; varying vec2 vUv;
    ${COMMON}
    void main(){
      vec2 px = 1. / res;
      vec3 o = orient(tDiffuse, vUv, px);
      vec2 t = o.xy, n = vec2(-t.y, t.x);
      float a = 1. + 1.6 * o.z;                 // stretch along the edge where there is one
      vec3 m[8]; vec3 q[8]; float w[8];
      for (int k = 0; k < 8; k++) { m[k] = vec3(0.); q[k] = vec3(0.); w[k] = 0.; }
      for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) {
        vec2 d = vec2(float(i), float(j)) / 5.;
        float r2 = dot(d, d); if (r2 > 1. || r2 < 1e-4) continue;
        vec2 off = (t * d.x * a + n * d.y / a) * rad * px;
        vec3 c = texture2D(tDiffuse, vUv + off).rgb;
        float ang = atan(d.y, d.x); int s = int(mod(floor((ang + 3.14159265) / 0.78539816), 8.));
        float wt = 1. - .5 * r2;
        for (int k = 0; k < 8; k++) if (k == s) { m[k] += c * wt; q[k] += c * c * wt; w[k] += wt; }
      }
      vec3 c0 = texture2D(tDiffuse, vUv).rgb; vec3 acc = vec3(0.); float tw = 0.;
      for (int k = 0; k < 8; k++) {
        vec3 c = (m[k] + c0) / (w[k] + 1.); vec3 v = abs((q[k] + c0 * c0) / (w[k] + 1.) - c * c);
        float s = v.r + v.g + v.b;
        float wt = 1. / (1. + pow(s * 600., 4.)); // calm sectors win (Papari-style weighting)
        acc += c * wt; tw += wt;
      }
      gl_FragColor = vec4(acc / tw, 1.);
    }`,
};

export const PAINT_FINISH = {
  uniforms: { tDiffuse: { value: null }, res: { value: new THREE.Vector2(1280, 720) }, pan: { value: new THREE.Vector2() }, rad: { value: 5 }, ink: { value: .45 }, seed: { value: 0 }, stroke: { value: 1. }, satK: { value: 1.35 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 res; uniform float rad, ink, seed, stroke, satK; uniform vec2 pan; varying vec2 vUv;
    ${COMMON}
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    vec3 sat(vec3 c, float k){ float l = L(c); return mix(vec3(l), c, k); }
    void main(){
      vec2 px = 1. / res, P = vUv * res + pan; // pan: the strokes turn with the camera, so they stick to the view
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      // brush dabs: the frame is re-laid as overlapping stroke-shaped dabs. Every tile of a jittered grid (two
      // staggered layers) owns one dab: a ragged ellipse turned along a slow flow field, filled with the colour
      // found at its centre plus a little value / temperature wander, painted in random order. A pixel looks at
      // the dabs of the 3x3 tiles round it and shows the topmost one that covers it.
      float lum = L(c);
      float T = rad * 5.2 * stroke;
      vec3 dab = c; float best = -1., rimK = 0., got = 0.; vec2 bestL = vec2(0.), bestId = vec2(0.);
      for (int k = 0; k < 2; k++) {
        vec2 lo = vec2(float(k) * .5, float(k) * .5);
        vec2 base = floor(P / T + lo);
        for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
          vec2 id = base + vec2(float(dx), float(dy)) + float(k) * 101.;
          float r1 = h21(id + seed), r2 = h21(id * 1.31 + 3.3), r3 = h21(id.yx + 11.), pr = h21(id + 77.7);
          vec2 ctr = (base + vec2(float(dx), float(dy)) + .5 + (vec2(r1, r2) - .5) * .7 - lo) * T;
          float fa = (vn(ctr / (T * 7.) + seed) - .5) * 2.4 + (r3 - .5) * .5;
          vec2 d = vec2(cos(fa), sin(fa)), n2 = vec2(-d.y, d.x);
          vec2 lp = vec2(dot(P - ctr, d), dot(P - ctr, n2)) / T;
          float len = .85 + .45 * r2, wid = .3 + .16 * r3;
          lp.y += sin(lp.x * 2.2 + r1 * 6.) * .06;              // a slight bend in the stroke
          float e = pow(abs(lp.x) / len, 3.) + pow(abs(lp.y) / wid, 2.) + (vn(vec2(lp.x * 14., r1 * 9.)) - .5) * .3;
          if (e < 1. && pr > best) { best = pr; rimK = e; bestL = lp; bestId = id;
            vec3 cc = texture2D(tDiffuse, (ctr - pan) / res).rgb; // the half-res filtered frame is already smooth: one tap
            cc = mix(cc, c, smoothstep(.015, .055, length(cc - c))); // don't drag colour across an object's edge
            dab = cc; got = 1.; }
        }
      }
      if (got > 0.) {
        float lc = L(dab), r3 = h21(bestId.yx + 11.);
        vec3 jit = (vec3(h21(bestId + 1.7), h21(bestId + 2.9), h21(bestId + 4.3)) - .5) * .06 + (r3 - .5) * .12;
        dab *= 1. + jit;
        dab += (h21(bestId + 8.8) - .5) * vec3(.05, .012, -.04) * (.3 + lc) * (1. - .6 * smoothstep(.55, .9, lc)); // warm/cool wander between dabs
        dab *= 1. + (vn(vec2(bestL.x * 3., bestL.y * 26.) + bestId) - .5) * .16; // bristle grooves along the stroke
        dab *= mix(1., .92, smoothstep(.6, 1., rimK));                       // paint piles up at the rim
        c = dab;
      }
      vec2 R = bestL * T;
      // impasto: a faint lit ridge along each stroke's upper edge
      float bx = vn(bestL * vec2(3., 22.) + bestId) - vn(bestL * vec2(3., 22.) + bestId + vec2(0., .5));
      c += bx * .12 * stroke * smoothstep(.05, .5, lum);
      // loose contour lines: luminance edges of the painted image, drawn in a dark ultramarine, broken up by the brush
      float e = 0.;
      { float l1 = L(texture2D(tDiffuse, vUv + vec2(px.x, 0) * 2.).rgb), l2 = L(texture2D(tDiffuse, vUv - vec2(px.x, 0) * 2.).rgb);
        float l3 = L(texture2D(tDiffuse, vUv + vec2(0, px.y) * 2.).rgb), l4 = L(texture2D(tDiffuse, vUv - vec2(0, px.y) * 2.).rgb);
        e = length(vec2(l1 - l2, l3 - l4)); }
      float line = smoothstep(.16, .42, e) * smoothstep(.25, .6, vn(vec2(P.x / 30., P.y / 3.) + 5.)) * ink;
      c = mix(c, vec3(.07, .06, .16) + c * .25, line);
      // palette: richer colour, violet-blue shadows, warm creamy lights, cobalt pushed in blues
      c = sat(c, satK);
      float sh = 1. - smoothstep(.05, .45, lum), hi = smoothstep(.55, .95, lum);
      c = mix(c, c * vec3(.78, .82, 1.18) + vec3(.01, .0, .04), sh * .6);
      c = mix(c, c * vec3(1.06, 1.02, .9) + vec3(.03, .02, 0.), hi * .5);
      float blue = smoothstep(.05, .3, c.b - max(c.r, c.g)); c = mix(c, c * vec3(.75, .9, 1.12), blue * .5);
      // canvas weave
      float wv = (sin(P.x * 1.9) * sin(P.y * 1.9)) * .5 + .5;
      c *= .975 + .05 * wv * (.6 + .4 * h21(floor(P / 2.)));
      gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
    }`,
};

// The two passes as one composer pass. The Kuwahara filter (the expensive part) runs at half resolution into its own
// target; the brush pass reads that and draws at full resolution with ~25 texture reads a pixel.
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3();
export class PaintPass extends Pass {
  constructor(cam) {
    super(); this.cam = cam; this.needsSwap = true; this.prev = null;
    this.kMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(PAINT_KUWA.uniforms), vertexShader: PAINT_KUWA.vertexShader, fragmentShader: PAINT_KUWA.fragmentShader, depthTest: false, depthWrite: false });
    this.fMat = new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(PAINT_FINISH.uniforms), vertexShader: PAINT_FINISH.vertexShader, fragmentShader: PAINT_FINISH.fragmentShader, depthTest: false, depthWrite: false });
    this.kQuad = new FullScreenQuad(this.kMat); this.fQuad = new FullScreenQuad(this.fMat);
    this.rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.fMat.uniforms.tDiffuse.value = this.rt.texture;
  }
  setSize(w, h) {
    const hw = Math.max(2, Math.round(w / 2)), hh = Math.max(2, Math.round(h / 2));
    this.rt.setSize(hw, hh);
    this.kMat.uniforms.res.value.set(hw, hh); this.kMat.uniforms.rad.value = Math.max(2, hh / 150);
    this.fMat.uniforms.res.value.set(w, h); this.fMat.uniforms.rad.value = Math.max(2.5, h / 150);
  }
  track() { // turn camera rotation since last frame into a pan of the stroke pattern (small-angle, in pixels)
    const c = this.cam; if (!c) return; c.getWorldDirection(_f);
    if (this.prev) {
      _r.setFromMatrixColumn(c.matrixWorld, 0); _u.setFromMatrixColumn(c.matrixWorld, 1);
      const H = this.fMat.uniforms.res.value.y, foc = (H / 2) / Math.tan(THREE.MathUtils.degToRad(c.fov) / 2);
      const dx = this.prev.dot(_r), dy = this.prev.dot(_u), pan = this.fMat.uniforms.pan.value;
      if (Math.abs(dx) < .5 && Math.abs(dy) < .5) { pan.x -= dx * foc; pan.y -= dy * foc; }
      pan.x %= 100000; pan.y %= 100000;
    } else this.prev = new THREE.Vector3();
    this.prev.copy(_f);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.track();
    this.kMat.uniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.rt); this.kQuad.render(renderer);
    if (this.renderToScreen) renderer.setRenderTarget(null); else { renderer.setRenderTarget(writeBuffer); if (this.clear) renderer.clear(); }
    this.fQuad.render(renderer);
  }
  dispose() { this.rt.dispose(); this.kMat.dispose(); this.fMat.dispose(); this.kQuad.dispose(); this.fQuad.dispose(); }
}

// Palette-only take on the paintings (detail kept): one full-resolution colour grade, one texture read a pixel.
// Mild S-curve, vibrance, violet-blue shadows, warm creamy lights, blues pushed to cobalt, greens to emerald.
export const PALETTE = {
  uniforms: { tDiffuse: { value: null }, k: { value: 1 } },
  vertexShader: VS,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float k; varying vec2 vUv;
    float L(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
    void main(){
      vec4 src = texture2D(tDiffuse, vUv); vec3 c = src.rgb, c0 = c;
      c = mix(c, c * c * (3. - 2. * c), .22);                                  // gentle S-curve
      float l = L(c), mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
      c = mix(vec3(l), c, 1.18 + .35 * (1. - (mx - mn)));                      // vibrance: dull colours gain most
      float sh = 1. - smoothstep(.0, .5, l), hi = smoothstep(.5, 1., l);
      c = mix(c, c * vec3(.8, .84, 1.18) + vec3(.02, .0, .055), sh * .7);     // shadows go violet-blue
      c = mix(c, c * vec3(1.05, 1.01, .9) + vec3(.025, .015, .0), hi * .5);    // lights go warm cream
      float blue = smoothstep(.02, .22, c.b - max(c.r, c.g));
      c = mix(c, vec3(c.r * .55, c.g * .78, min(1., c.b * 1.08)), blue * .65); // sky blue -> cobalt
      float green = smoothstep(.02, .18, c.g - max(c.r, c.b));
      c.r *= 1. - green * .14; c.b += green * .07 * c.g;                       // grass -> emerald
      gl_FragColor = vec4(mix(c0, clamp(c, 0., 1.), k), src.a);
    }`,
};
