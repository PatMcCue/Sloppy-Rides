// Particles, explosions, scorch marks and synthesised sound.
// Cartoon world, gritty explosions: fire glows (bloom picks it up), smoke is dark and heavy.
import * as THREE from 'three';
import { sfx } from './audio.js';
import { trims, SQUARE } from './fxtrim.js';

function softTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// A flame tongue: hot white-yellow core, ragged licking edge, pointed top. Rotated a little per particle so a fire flickers.
function drawFlame(g) {
  g.filter = 'blur(2.5px)';
  for (const [w, top, a] of [[46, 8, .5], [32, 26, .75], [18, 48, 1]]) { // outer lick, body, hot core
    const j = () => (Math.random() - .5) * 10;
    g.beginPath(); g.moveTo(64, 122);
    g.bezierCurveTo(64 - w * 1.25, 118, 64 - w + j(), 72, 64 - w * .35 + j(), top + 34);
    g.quadraticCurveTo(64 - 4 + j(), top + 10, 64 + j() * .6, top);
    g.quadraticCurveTo(64 + 6 + j(), top + 14, 64 + w * .4 + j(), top + 36);
    g.bezierCurveTo(64 + w + j(), 74, 64 + w * 1.25, 118, 64, 122); g.closePath();
    const gr = g.createLinearGradient(0, 122, 0, top); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(.55, `rgba(255,255,255,${a * .8})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fill();
  }
}
// Billowing smoke, after Pat's burnout reference: dense cauliflower lobes with crisp-ish edges, not soft circles.
// A 2x2 atlas of four different puffs. RG = the puff's surface normal (so the sun lights its tops and leaves the
// underside dark), B = self-shadow (lower lobes sit in the shade of the ones above), A = density.
function billowAtlas() {
  const S = 128, N = 256, px = new Uint8Array(N * N * 4);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let v = 0; v < 4; v++) {
    const ox = (v & 1) * S, oy = (v >> 1) * S, d = new Float32Array(S * S), blobs = [[64, 68, 26 + rnd() * 6]];
    for (let i = 0; i < 12; i++) { const a = rnd() * 6.283, r = 12 + rnd() * 22; blobs.push([64 + Math.cos(a) * r, 66 + Math.sin(a) * r * .8, 13 + rnd() * 11 - r * .12]); }
    for (let i = 0; i < 34; i++) { const a = rnd() * 6.283, r = 24 + rnd() * 24; blobs.push([64 + Math.cos(a) * r, 66 + Math.sin(a) * r * .8, 3.5 + rnd() * 7]); }
    for (const [bx, by, br] of blobs) {
      const r2 = br * br;
      for (let y = Math.max(0, by - br | 0); y < Math.min(S, by + br + 1); y++) for (let x = Math.max(0, bx - br | 0); x < Math.min(S, bx + br + 1); x++) {
        const q = 1 - ((x - bx) ** 2 + (y - by) ** 2) / r2; if (q > 0) d[y * S + x] += Math.sqrt(q) * (.55 + br * .02);
      }
    }
    // a little grain so the edges fray into wisps
    for (let i = 0; i < S * S; i++) { const x = i % S, y = i / S | 0, e = Math.hypot(x - 64, y - 64) / 62; d[i] = Math.max(0, d[i] * (.85 + rnd() * .3) * Math.max(0, 1 - e ** 6)); }
    const H = (x, y) => d[Math.min(S - 1, Math.max(0, y)) * S + Math.min(S - 1, Math.max(0, x))];
    const col = new Float32Array(S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const h = Math.min(1.4, H(x, y)), a = Math.min(1, Math.max(0, (h - .06) / .5));
      let nx = -(Math.min(1.4, H(x + 2, y)) - Math.min(1.4, H(x - 2, y))) * 1.6 + (x - 64) / 64 * .7;
      let ny = (Math.min(1.4, H(x, y + 2)) - Math.min(1.4, H(x, y - 2))) * 1.6 - (y - 64) / 64 * .7; // canvas y runs down; normal y is up
      const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
      col[x] += h * .045; const sh = .4 + .6 * Math.exp(-col[x]);
      const o = ((oy + S - 1 - y) * N + ox + x) * 4; // rows bottom-up: texture v runs up the screen
      px[o] = (nx * .5 + .5) * 255; px[o + 1] = (ny * .5 + .5) * 255; px[o + 2] = sh * 255; px[o + 3] = a * a * (3 - 2 * a) * 255;
    }
  }
  const t = new THREE.DataTexture(px, N, N, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
// four flame tongues in a 2x2 atlas (each its own lean and fork), so a fire isn't the same sprite over and over
function flameAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let v = 0; v < 4; v++) { g.save(); g.beginPath(); g.rect((v & 1) * 128, (v >> 1) * 128, 128, 128); g.clip(); g.translate((v & 1) * 128, (v >> 1) * 128); drawFlame(g); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const TEX = {
  flame: flameAtlas(),
  billow: billowAtlas(),
  glow: softTex([[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.8)'], [1, 'rgba(255,255,255,0)']]),
  scorch: softTex([[0, 'rgba(10,8,6,.95)'], [.45, 'rgba(20,14,10,.75)'], [.8, 'rgba(30,20,12,.25)'], [1, 'rgba(0,0,0,0)']]),
};

// the outline of every picture in a sheet, so that nobody pays for its empty corners (fxtrim.js)
const canvasAlpha = t => { const c = t.image, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; return (x, y) => d[((c.height - 1 - y) * c.width + x) * 4 + 3] / 255; };
TEX.billow.trim = trims((x, y) => TEX.billow.image.data[(y * 256 + x) * 4 + 3] / 255, 256, 2);
TEX.flame.trim = trims(canvasAlpha(TEX.flame), 256, 2, .14); TEX.glow.trim = trims(canvasAlpha(TEX.glow), 64, 1);

// All particles of one layer draw in ONE call: an instanced quad that faces the camera in the vertex shader.
// No per-particle objects, no per-particle materials, nothing allocated per puff.
// Layer modes: 0 plain sprite, 1 lit smoke (billow atlas, lit by the level's sun and sky, frays as it thins out),
// 2 flame tongue (atlas, heat shimmer licks the edges), 3 fireball (billow atlas read as heat: white core, orange rim).
const VS = `
attribute vec3 iPos; attribute vec4 iSR; attribute vec4 iCol; attribute vec3 iVel;
uniform float mode, atlas; uniform vec3 sunW; uniform vec4 trim[16]; uniform vec2 pxK;
varying vec2 vUv, vLoc, vCS; varying vec4 vCol; varying float vDepth, vErode, vNear; varying vec4 vSun;
void main(){
  // the corner: on the picture's own outline, or on the plain square once it's so small that the blurrier mip levels spill over the outline
  vec4 mid = modelViewMatrix * vec4(iPos, 1.0);
  float big = iSR.x * pxK.x / max(.05, pxK.y > .5 ? 1.0 : -mid.z);
  vec4 pair = trim[int(iSR.z) * 4 + gl_VertexID / 2]; vec2 corner = mix(position.xy, (gl_VertexID & 1) == 0 ? pair.xy : pair.zw, smoothstep(48.0, 96.0, big)), uv = corner + .5;
  vSun.xyz = normalize((viewMatrix * vec4(sunW, 0.0)).xyz); vSun.w = pow(max(0.0, -vSun.z), 3.0) * .9;
  vLoc = uv; vCol = iCol; vErode = iSR.w; vCS = vec2(1.0, 0.0);
  vUv = atlas > .5 ? (uv + vec2(mod(iSR.z, 2.0), floor(iSR.z * .5))) * .5 : uv;
  vec4 mv = mid;
  vec2 sv = (modelViewMatrix * vec4(iVel, 0.0)).xy; float L = length(sv);
  if (L > 0.0005) { // a streak: the quad stretched along the way it's flying (sparks)
    vec2 d = sv / L, n = vec2(d.y, -d.x); // (n, d) keeps the quad's winding, so it isn't culled as a back face
    mv.xy += n * corner.x * iSR.x + d * corner.y * (iSR.x + L) - d * L * 0.5;
  } else {
    float c = cos(iSR.y), s = sin(iSR.y); vCS = vec2(c, s);
    vec2 p = corner * iSR.x; if (mode == 2.0) p.y = p.y * 1.5 + iSR.x * .2; // flames stand taller than they're wide
    mv.xy += vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  // big puffs lean toward the camera, so the ground (or a truck) doesn't slice a straight edge through them
  if (mode > .5 && mode != 2.0) mv.z = min(mv.z + iSR.x * .4, -.35);
  vDepth = -mv.z;
  // a cloud bigger than its distance would fill the screen: it thins out instead, so a truck going up beside you doesn't blind you.
  // One that has thinned to nothing isn't drawn at all (screen-filling puffs are the dearest thing here)
  vNear = mode == 3.0 ? smoothstep(.6 + iSR.x * .45, 2.0 + iSR.x * 2.0, vDepth) : mode == 1.0 ? smoothstep(.5, 2.8 + iSR.x * .55, vDepth) : mode == 2.0 ? smoothstep(.5, 1.6 + iSR.x * 1.1, vDepth) : 1.0;
  if (vNear < .02) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  gl_Position = projectionMatrix * mv;
}`;
const FS = `
uniform sampler2D map; uniform vec3 fogColor, sunC, ambC; uniform float fogNear, fogFar, additive, mode, occ, time;
varying vec2 vUv, vLoc, vCS; varying vec4 vCol; varying float vDepth, vErode, vNear; varying vec4 vSun;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  vec2 uv = vUv;
  float lick = 0.0; if (mode == 2.0) { lick = vnoise(vec2(vLoc.x * 5.0 + vErode * 37.0, vLoc.y * 3.5 - time * 6.0)); uv.x += (lick - .5) * .14 * vLoc.y; }
  vec4 t = texture2D(map, uv), c;
  if (t.a * 1.2 <= vErode) discard; // nothing here (any more)
  if (mode == 1.0) {
    vec2 rq = vLoc * 2.0 - 1.0; float old = min(1.0, vErode * 1.8), a = clamp((t.a * mix(1.0, .45 + t.b * .75, old) - vErode) / (1.0 - vErode), 0.0, 1.0);
    a *= 1.0 - old * smoothstep(.1, .95, dot(rq, rq)); // an old puff goes soft and patchy: its hard outline read as a paper cut-out hanging in the sky
    vec2 n2 = t.rg * 2.0 - 1.0; n2 = vec2(vCS.x * n2.x - vCS.y * n2.y, vCS.y * n2.x + vCS.x * n2.y);
    vec3 N = vec3(n2, sqrt(max(0.0, 1.0 - dot(n2, n2))));
    float w = clamp((dot(N, vSun.xyz) + .4) / 1.4, 0.0, 1.0), back = vSun.w * (1.0 - a); // thin edges glow when you look toward the sun
    c = vec4(vCol.rgb * (ambC * (.6 + .4 * t.b) + sunC * (w * t.b + back)), vCol.a * a);
    c.a *= vNear; // a puff right on the lens fades rather than fogging the whole screen
  } else if (mode == 3.0) {
    float fz = vnoise(vLoc * 7.0 + vErode * 2.0 + vCol.a), a = smoothstep(vErode, min(1.0, vErode + .5), t.a - (1.0 - t.a) * fz * .35), h = a * (t.b * 1.35 - .15) * (.72 + .5 * fz) - vErode * .8; // crisp-edged lobes: a thin fringe of orange over blue sky reads pink
    vec3 fc = vCol.rgb * mix(mix(vec3(.3, .07, .02), vec3(.85, .42, .16), smoothstep(.1, .45, h)), vec3(1.15, .95, .6), smoothstep(.55, 1.0, h)); // folds between lobes stay dark red, so the ball has a shape
    float cool = smoothstep(.16, .5, vErode + (.5 - h) * .22); // it dies as soot with fire still showing in the cracks, not as a ball of red
    c = vec4(mix(fc, vec3(.035, .03, .028) * (.5 + t.b), cool * .92), vCol.a * a);
    c.a *= vNear;
  } else if (mode == 2.0) {
    c = vec4(vCol.rgb * mix(vec3(1.0, .42, .14), vec3(1.2, 1.1, .85), smoothstep(.5, 1.0, t.a)), vCol.a * t.a * smoothstep(.02, .3, vLoc.y) * (1.0 - smoothstep(.35, .8, lick + vLoc.y * .55 - .35) * .85) * vNear); // open at the root, torn at the tip
  } else c = vec4(vCol.rgb * t.rgb, vCol.a * t.a);
  float f = smoothstep(fogNear, fogFar, vDepth);
  if (additive > .5) c.a *= 1.0 - f; else c.rgb = mix(c.rgb, fogColor, f);
  if (c.a < .003) discard;
  gl_FragColor = c;
  #include <colorspace_fragment>
  // fire layers: light adds (bloom picks it up), and a share of the alpha blocks what's behind, so flames read as
  // solid orange in daylight instead of washing out to a pale glow
  if (additive > .5) gl_FragColor = vec4(gl_FragColor.rgb * c.a, c.a * occ);
}`;
const SHARED = { time: { value: 0 }, sunW: { value: new THREE.Vector3(.4, .8, .3) }, sunC: { value: new THREE.Color(.75, .72, .66) }, ambC: { value: new THREE.Color(.55, .58, .62) } };
const _vp = new THREE.Vector4();
class Layer {
  constructor(scene, tex, additive, cap, mode = 0, occ = 0) {
    this.cap = cap; this.n = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SQUARE, 3)); g.setIndex([0, 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 0, 0, 2, 4, 4, 6, 0]);
    this.pos = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.sr = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); // size, spin, atlas cell, erosion
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.vel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('iVel', this.vel);
    g.setAttribute('iPos', this.pos); g.setAttribute('iSR', this.sr); g.setAttribute('iCol', this.col); g.instanceCount = 0;
    this.u = { ...SHARED, map: { value: tex }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1e5 }, fogFar: { value: 2e5 }, additive: { value: additive ? 1 : 0 },
      mode: { value: mode }, occ: { value: occ }, atlas: { value: mode ? 1 : 0 }, trim: { value: tex.trim }, pxK: { value: new THREE.Vector2(1e4, 0) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      ...(additive ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : { blending: THREE.NormalBlending }) });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; const px = this.u.pxK.value; this.mesh.onBeforeRender = (R, S, cam) => { const v = R.getCurrentViewport(_vp), P = cam.projectionMatrix.elements, k = P[5] * v.w / 2; if (px.x !== k) { px.set(k, P[15]); m.uniformsNeedUpdate = true; } }; this.mesh.renderOrder = additive ? 3 : 2; this.g = g; scene.add(this.mesh);
  }
}
const KIND = { // colour at birth, colour at death, gravity, drag, opacity, fades like smoke
  fire: [3, 2.1, .85, .85, .17, .03, -3, 2.5, 1, 0, 1], flash: [3, 2.6, 1.8, 1.4, .5, .1, 0, 0, 1, 0, 1], spark: [3, 2.2, 1, 1.5, .4, .05, 14, .4, 1, 0, 1],
  dust: [.42, .38, .33, .3, .28, .25, -.3, 2, .55, 1, 0], water: [.8, .95, 1.25, .55, .75, .95, 16, .25, .75, 0, 0], mist: [.75, .85, .95, .6, .7, .8, 1, 1.5, .3, 1, 0],
  steam: [.9, .9, .92, .6, .6, .65, -2.5, 1, .35, 1, 0],
  mud: [.3, .21, .13, .24, .17, .1, 15, .3, .95, 0, 0], // thrown off tyres in a mud pit: falls like water, but brown and solid
  sauce: [.5, .07, .035, .32, .045, .025, 15, .35, .95, 0, 0], // marinara spatter: falls like water, no mist when it lands
  // tongue: a licking flame (white-yellow at the root, deep red as it climbs); ember: a glowing fleck that drifts up on the heat
  tongue: [1.8, 1, .32, 1.1, .26, .05, -4, 2, 1, 0, 1],
  // fireball: the rolling heart of an explosion. Thrown out hard, brakes fast, billows and climbs, cools from white to deep red
  fireball: [2.3, 1.45, .62, .5, .1, .03, -3, 3.4, 1, 0, 1], ember: [2.4, 1.2, .35, 1.4, .25, .05, -2.2, .7, 1, 0, 1], smoke: [0, 0, 0, 0, 0, 0, -1.6, 1.2, .85, 1, 0],
};
const TINTS = {};
const _c3 = new THREE.Color(), _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e = new THREE.Euler(), _s3 = new THREE.Vector3(), _p3 = new THREE.Vector3();

// a torn scrap of sheet metal: a jagged strip, bent twice, edges at odd angles
function shardGeo() {
  const g = new THREE.BufferGeometry(), a = [[-.17, .02, -.07], [-.14, .05, .09], [-.03, -.02, -.1], [-.05, 0, .07], [.08, .01, -.05], [.06, .03, .11], [.19, .09, .01]], f = [0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6], p = [];
  for (const i of f) p.push(...a[i]); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
// safety glass breaks into small chunky crumbs, not triangles
function crumbGeo() { const g = new THREE.BoxGeometry(.12, .035, .09), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + p.getZ(i) * .45); g.computeVertexNormals(); return g; }

export class FX {
  constructor(scene, floorY = 0) {
    this.scene = scene; this.floorY = floorY; this.parts = []; this.shake = 0; this.dim = 1; // dim < 1 while two rivals' own fight is drawn (Game.focus): thinner, shorter smoke and fewer sparks, so yours stands out
    this.glow = new Layer(scene, TEX.glow, true, 3000); this.puff = new Layer(scene, TEX.billow, false, 2500, 1);
    this.flame = new Layer(scene, TEX.flame, true, 2500, 2, .45); this.blaze = new Layer(scene, TEX.billow, true, 1500, 3, .97);
    this.layers = [this.glow, this.puff, this.blaze, this.flame];
    // the breeze smoke leans on (m/s). The storm sets its own; otherwise a light one from a random side each match
    const wa = Math.random() * 6.283, ws = .7 + Math.random() * .9; this.wind = { x: Math.cos(wa) * ws, z: Math.sin(wa) * ws }; this.lightT = 0;
    // shrapnel and glass: two instanced meshes, a few hundred pieces each
    this.chunks = [];
    this.rock = new THREE.InstancedMesh(shardGeo(), new THREE.MeshStandardMaterial({ roughness: .6, metalness: .25, side: THREE.DoubleSide }), 400); // torn sheet metal, each piece its own colour (soot unless told)
    this.rock.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.ice = new THREE.InstancedMesh(crumbGeo(), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, roughness: .1, metalness: .3, transparent: true, opacity: .8 }), 300);
    for (const m of [this.rock, this.ice]) { m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    // chips: whatever the saw (or anything else) carves off, each piece its own colour. Flakes are flat (wood chips,
    // leaves, paint, plastic, feathers); needles are thin slivers (pine needles, twigs, straw, metal shavings).
    // Light ones (leaves, needles, feathers) flutter down; chips fall like gravel. Both lie on the ground a while.
    this.bits = [];
    const fm = new THREE.MeshStandardMaterial({ roughness: .85, side: THREE.DoubleSide });
    this.flakes = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, .018, .1), fm, 520);
    this.needles = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, .02, .2), fm, 360);
    for (const m of [this.flakes, this.needles]) { m.count = 0; m.frustumCulled = false; m.castShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3).setUsage(THREE.DynamicDrawUsage); scene.add(m); }
    // scorch marks: one instanced mesh, oldest recycled
    this.decalMax = 60; this.decalN = 0;
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: TEX.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), this.decalMax);
    this.decals.count = 0; this.decals.frustumCulled = false; this.decals.renderOrder = 1; scene.add(this.decals);
    // shockwave rings: a small fixed pool
    const rg = new THREE.RingGeometry(.92, 1, 48).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffe0b0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; scene.add(m); return { m, age: 1, life: 1, size: 1 }; });
    // flash lights: a FIXED pool that never leaves the scene. Adding or removing a light makes
    // three.js recompile every material, which was the big stutter on every explosion.
    this.lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff9a40, 0, 30, 1.4); l.position.set(0, -50, 0); scene.add(l); return { l, i0: 0, age: 1, life: 1 }; });
    // fires light up what's around them: two pooled lights (made now, so no shader rebuilds mid-match) go to the fires nearest the camera
    this.fireLights = Array.from({ length: 2 }, () => { const l = new THREE.PointLight(0xff7a2a, 0, 16, 1.6); l.position.set(0, -50, 0); scene.add(l); return l; });
    this.fires = []; this.camPos = null;
  }
  get n() { return this.parts.length + this.chunks.length + this.bits.length; }
  // one carved-off piece. o: { needle, size, life, flutter (0 falls like a stone, 1 drifts like a leaf), metal }
  chip(pos, vel, color, o = {}) {
    const list = this.bits; if (list.length > 860) return;
    const c = TINTS[color] || (TINTS[color] = new THREE.Color(color)), fl = o.flutter ?? 0;
    list.push({ M: o.needle ? this.needles : this.flakes, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, age: 0, life: (o.life ?? 3.5) * (.8 + Math.random() * .4),
      s: (o.size ?? 1) * (.6 + Math.random() * .8), r: c.r, g: c.g, b: c.b, fl, ph: Math.random() * 6, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6,
      sx: (Math.random() - .5) * 30, sy: (Math.random() - .5) * 30, rest: false });
  }
  // kind: fire | smoke | spark | flash | dust | steam | water | mist
  emit(kind, pos, o = {}) {
    const D = this.dim; if (D < 1 && Math.random() > .4 + D * .5) return null;
    const L = kind === 'tongue' ? this.flame : kind === 'fire' || kind === 'fireball' ? this.blaze : kind === 'spark' || kind === 'flash' || kind === 'ember' ? this.glow : this.puff;
    const n = this.parts.length, cap = this.budget || 5200; if (n > cap || (n > cap * .6 && kind === 'smoke' && Math.random() < (n / cap - .6) * 2.5)) return null; // thin the smoke before hitting the cap
    const k = KIND[kind] || KIND.smoke, v = o.vel;
    const p = { L, kind, x: pos.x, y: pos.y, z: pos.z, vx: v ? v.x : 0, vy: v ? v.y : 0, vz: v ? v.z : 0, age: -(o.delay || 0), life: o.life ?? 1, cell: Math.random() * 4 | 0, ph: Math.random() * 6.3,
      erode: L === this.blaze || (L === this.puff && k[9]) ? .55 : 0, s0: o.size ?? 1, s1: o.grow ?? (o.size ?? 1),
      rot: kind === 'tongue' ? (Math.random() - .5) * .5 : Math.random() * 6, spin: kind === 'tongue' ? (Math.random() - .5) * .8 : (Math.random() - .5) * 1.5, k, op: o.opacity ?? k[8], grav: k[6], drag: k[7], soft: k[9], bounce: kind === 'spark', splash: kind === 'water' || kind === 'mud' || kind === 'sauce', st: o.streak || 0 };
    if (o.grav != null) p.grav = o.grav; // leaves, popcorn: things that fall rather than drift
    if (o.tint) { const c = TINTS[o.tint] || (TINTS[o.tint] = new THREE.Color(o.tint)); p.c = [c.r * 1.1, c.g * 1.1, c.b * 1.1, c.r * .85, c.g * .85, c.b * .85]; }
    else if (kind === 'smoke') { const d = o.shade ?? .12; p.c = [d * 1.4, d * 1.2, d, d, d, d]; p.grav = -(o.rise ?? 1.6); }
    else p.c = k;
    if (D < 1) { if (p.soft) { p.op *= .4 + D * .5; p.life *= .4 + D * .5; } else if (kind === 'flash') { p.op *= D; p.s0 *= .8; p.s1 *= .8; } }
    if (p.soft) { const gy = this.heightAt ? this.heightAt(p.x, p.z) : this.floorY; p.gy = p.y - gy < 3 && p.y - gy > -.5 ? gy : -1e4; } // the ground it was born on
    this.parts.push(p); return p;
  }
  chunk(pos, vel, glass, trail, color, size = 1) { // trail: a burning bit that smokes as it flies; color, size: torn metal in a truck's own paint
    const M = glass ? this.ice : this.rock, list = this.chunks;
    if (list.length > 650) return;
    const c = TINTS[color || '#2a2522'] || (TINTS[color || '#2a2522'] = new THREE.Color(color || '#2a2522'));
    list.push({ M, r: c.r, g: c.g, b: c.b, x: pos.x, y: pos.y, z: pos.z, vx: vel.x, vy: vel.y, vz: vel.z, age: 0, life: 3 + Math.random() * 2, s: size * (glass ? .35 + Math.random() * .75 : .6 + Math.random() * 1.4),
      rx: Math.random() * 6, ry: Math.random() * 6, sx: Math.random() * 12, sy: Math.random() * 12, trail: trail ? 1.1 + Math.random() * .6 : 0 });
  }
  light(pos, color, intensity, life, dist = 30) {
    intensity *= this.dim;
    // close to the ground it lights everything around it at point-blank range: capped by its height, and shared with flashes already going off
    // beside it, or a firework going off low (or three blasts in a row) blanked the whole screen
    const h = Math.max(1.5, pos.y - (this.heightAt ? this.heightAt(pos.x, pos.z) : this.floorY)); let by = 1;
    for (const L of this.lights) if (L.l.intensity > 1 && L.l.position.distanceToSquared(pos) < 144) by += .5 * L.l.intensity / (L.i0 || 1);
    intensity = Math.min(intensity, 32 * h ** 1.4, 60 * Math.max(.8, this.panelGap?.(pos) ?? 9) ** 1.4) / by;
    let best = this.lights[0]; for (const L of this.lights) if (L.l.intensity < best.l.intensity) best = L;
    best.l.position.copy(pos); best.l.color.set(color); best.l.distance = dist; best.i0 = intensity; best.age = 0; best.life = life; best.l.intensity = intensity;
  }
  scorch(pos, size) {
    const i = this.decalN++ % this.decalMax; this.decals.count = Math.min(this.decalMax, this.decalN);
    _q4.setFromEuler(_e.set(0, Math.random() * 6, 0)); _m4.compose(_p3.set(pos.x, (this.heightAt ? this.heightAt(pos.x, pos.z) + .08 : this.floorY + .012), pos.z), _q4, _s3.set(size, 1, size));
    this.decals.setMatrixAt(i, _m4); this.decals.instanceMatrix.needsUpdate = true;
  }
  ring(pos, size) {
    let r = this.rings[0]; for (const x of this.rings) if (x.age / x.life > r.age / r.life) r = x;
    r.age = 0; r.life = .45; r.size = size; r.m.visible = true; r.m.position.set(pos.x, Math.max(this.floorY + .05, pos.y - .5), pos.z);
  }
  // The big one. power ~1 = rocket, 1.6 = mine, 2.5 = truck totaled.
  // Built like a real fuel blast: a white flash, a fireball of rolling lobes that brakes hard and climbs while it cools
  // from white to deep red, each lobe handing over to a black puff that keeps billowing up into a leaning column,
  // a skirt of dust shoved out along the ground, streaking sparks, and burning junk that trails smoke as it arcs.
  explode(pos, power = 1, camPos) {
    const P = power, sq = Math.sqrt(P), R = () => (Math.random() - .5), d = new THREE.Vector3(), busy = (this.budget || 5200) < 2000 ? .55 : 1;
    const gy = this.heightAt ? this.heightAt(pos.x, pos.z) : this.floorY, low = pos.y - gy < 2.5;
    this.emit('flash', pos, { size: 3 * P, grow: 5 * P, life: .1, opacity: .55 }); // a blink, not a white screen: you have to see who you hit
    this.light(_p3.set(pos.x, pos.y + 1.6 + .8 * P, pos.z), 0xff9a40, 105 * P, .6, 26 * P); // from up in the fireball: right on a panel it burned that panel white
    for (let i = 0; i < 18 * P * busy; i++) {
      d.set(R(), Math.random() * .75 + (low ? .25 : -.2), R()).normalize(); _p3.copy(pos).addScaledVector(d, .35 * sq);
      const sp = (5 + Math.random() * 9) * sq, life = .55 + Math.random() * .55;
      this.emit('fireball', _p3, { vel: _s3.copy(d).multiplyScalar(sp), size: (.9 + Math.random() * .6) * P, grow: (2.6 + Math.random() * 1.6) * P, life });
      // the soot this lobe turns into: same path, born as the fire cools, rolls up and lingers
      this.emit('smoke', _p3, { vel: _s3.copy(d).multiplyScalar(sp * .28).setY(d.y * sp * .3 + 1.5), size: 1.3 * P, grow: (4.5 + Math.random() * 3) * P, life: 2.8 + Math.random() * 2 * sq, shade: .05 + Math.random() * .06, rise: 1.3 + Math.random() * .9, delay: life * .45 });
    }
    // the column: a few slow, fat puffs that keep climbing after the rest has thinned out
    for (let i = 0; i < 5 * P * busy; i++) this.emit('smoke', _p3.set(pos.x + R() * 1.5 * sq, pos.y + .6 + i * .3, pos.z + R() * 1.5 * sq), { vel: _s3.set(R() * .8, 2.2 + Math.random() * 1.6, R() * .8), size: 1.8 * P, grow: (6 + Math.random() * 3) * P, life: 7 + Math.random() * 4, shade: .06 + Math.random() * .05, rise: 1.1, delay: .2 + i * .1 });
    // dust and grit shoved out along the ground
    if (low) for (let i = 0; i < 12 * P * busy; i++) { const a = Math.random() * 6.283; d.set(Math.cos(a), 0, Math.sin(a)); this.emit('dust', _p3.set(pos.x + d.x * .8 * sq, gy + .3, pos.z + d.z * .8 * sq), { vel: _s3.copy(d).multiplyScalar((7 + Math.random() * 6) * sq).setY(.6 + Math.random()), size: .8 * P, grow: (3 + Math.random() * 2) * P, life: 1.4 + Math.random() * 1.2, tint: '#776b5e', opacity: .7 }); }
    for (let i = 0; i < 34 * P * busy; i++) { d.set(R(), Math.random() * .9, R()).normalize(); this.emit('spark', pos, { vel: d.multiplyScalar(10 + Math.random() * 18), size: .14, grow: .04, life: .5 + Math.random() * .8, streak: .035 }); }
    for (let i = 0; i < 14 * P; i++) { d.set(R(), Math.random() * .8 + .3, R()).normalize(); this.chunk(pos, d.multiplyScalar(7 + Math.random() * 10), false, i < 4 * P * busy); }
    this.ring(pos, 7 * P);
    if (low) this.scorch(pos, 3.5 * P);
    if (camPos) this.shake = Math.max(this.shake, this.dim * P * .9 * Math.max(0, 1 - camPos.distanceTo(pos) / 45));
    sfx.boom(power, pos);
  }
  // a fire that keeps burning, per frame. After Pat's dumpster-fire reference: orange tongues that lick and fork out of
  // the source, a hot glow at the base, embers riding the heat, and a fat smoke column rolling off the flame tips that
  // the breeze leans over. The smoke's shade says what's burning (wood: grey-brown, plastic and fuel: black, hay: pale)
  fireAt(pos, big = 1, dt = 1 / 60, smoke = .1, spread = .5) {
    const r = (a) => (Math.random() - .5) * a, W = this.wind;
    if (this.fires.length < 40) this.fires.push(pos.x, pos.y, pos.z, big);
    const n = dt * 30 * big; for (let i = 0; i < n || Math.random() < n - i; i++) _p3.set(pos.x + r(spread * 2 * big), pos.y + Math.random() * .2, pos.z + r(spread * 2 * big)), this.emit('tongue', _p3, { vel: _s3.set(r(.6) + W.x * .4, 1.8 + big * 1.2 + Math.random() * 1.5, r(.6) + W.z * .4), size: (.75 + Math.random() * .6) * big, grow: .35 * big, life: .45 + Math.random() * .35 });
    if (Math.random() < dt * 8 * big) this.emit('fire', _p3.set(pos.x + r(spread * big), pos.y + .2 * big, pos.z + r(spread * big)), { vel: _s3.set(W.x * .3, 1.2, W.z * .3), size: .9 * big, grow: .6 * big, life: .4, opacity: .3 });
    if (Math.random() < dt * 5 * big) this.emit('ember', _p3.set(pos.x + r(spread * big), pos.y + .5 * big, pos.z + r(spread * big)), { vel: _s3.set(r(1.6) + W.x, 2 + Math.random() * 3, r(1.6) + W.z), size: .12, grow: .04, life: 1.2 + Math.random() * 1.4 });
    if (Math.random() < dt * 8 * big) this.emit('smoke', _p3.set(pos.x + r(spread * big), pos.y + 1.1 * big + .5, pos.z + r(spread * big)), { vel: _s3.set(r(.7) + W.x * .5, 2 + big * .7, r(.7) + W.z * .5), size: .9 * big, grow: 4.5 * big, life: 4.5 + big * 1.5, shade: smoke, rise: 1.2, delay: .05 });
  }
  sparks(pos, n = 8, dir) {
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      d.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).normalize(); if (dir) d.addScaledVector(dir, 1.2).normalize();
      this.emit('spark', pos, { vel: d.multiplyScalar(5 + Math.random() * 8), size: .1, grow: .05, life: .25 + Math.random() * .45, streak: .03 });
    }
  }
  // the smoke is lit by the level's own sun and sky (sunset smoke goes warm, night smoke goes dark blue)
  readLights() {
    let sun = null, hemi = null;
    for (const o of this.scene.children) { if (o.isDirectionalLight && (!sun || (o.castShadow && !sun.castShadow))) sun = o; else if (o.isHemisphereLight && !hemi) hemi = o; }
    if (sun) { SHARED.sunW.value.copy(sun.position).sub(sun.target.position).normalize(); SHARED.sunC.value.copy(sun.color).multiplyScalar(Math.min(1.1, sun.intensity * .3)); }
    if (hemi) SHARED.ambC.value.copy(hemi.color).multiplyScalar(.7).add(_c3.copy(hemi.groundColor).multiplyScalar(.3)).multiplyScalar(Math.min(.8, hemi.intensity * .42));
  }
  updateFireLights() {
    const F = this.fires, c = this.camPos, best = [-1, -1], bd = [1e9, 1e9];
    if (c) for (let i = 0; i < F.length; i += 4) {
      const d = (F[i] - c.x) ** 2 + (F[i + 2] - c.z) ** 2 - F[i + 3] * 60;
      if (d < bd[0]) { bd[1] = bd[0]; best[1] = best[0]; bd[0] = d; best[0] = i; } else if (d < bd[1]) { bd[1] = d; best[1] = i; }
    }
    const t = performance.now() / 1000;
    this.fireLights.forEach((l, k) => {
      const i = best[k]; if (i < 0) { l.intensity = 0; l.position.y = -50; return; }
      l.position.set(F[i], F[i + 1] + .9 + F[i + 3] * .4, F[i + 2]);
      l.intensity = (14 + F[i + 3] * 10) * (.8 + .12 * Math.sin(t * 17 + k * 3) + .08 * Math.sin(t * 41 + k));
      const gap = this.panelGap?.(l.position) ?? 9; if (gap < 3) l.intensity = Math.min(l.intensity, 14 * Math.max(.6, gap) ** 1.6); // right against a truck it burned the paint out to plain yellow and hid the dents
      l.distance = 10 + F[i + 3] * 5;
    });
    F.length = 0;
  }
  update(dt) {
    this.updateFireLights();
    const fy = this.floorY, fog = this.scene.fog, HA = this.heightAt, WX = this.wind.x, WZ = this.wind.z;
    SHARED.time.value = (SHARED.time.value + dt) % 1000;
    if ((this.lightT -= dt) <= 0) { this.lightT = .5; this.readLights(); }
    for (const L of this.layers) { L.n = 0; if (fog) { L.u.fogColor.value.copy(fog.color); L.u.fogNear.value = fog.near; L.u.fogFar.value = fog.far; } }
    const parts = this.parts; let w = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.age += dt;
      if (p.age < 0) { p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const dr = Math.max(0, 1 - 3 * dt); p.vx *= dr; p.vz *= dr; parts[w++] = p; continue; } // not born yet (an explosion's soot waits for its fire)
      const t = p.age / p.life;
      if (t >= 1) continue;
      if (p.soft && p.grav < 0) { // rising smoke and dust lean with the breeze and curl a little as they go
        const wk = Math.min(1, p.age * .6) * dt, sw = .35 * dt * (1 + p.s1 * .15);
        p.x += WX * wk + Math.sin(p.ph + p.age * 1.7) * sw; p.z += WZ * wk + Math.cos(p.ph * 1.3 + p.age * 1.4) * sw;
      }
      p.vy -= p.grav * dt; const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.splash && p.y < (HA ? HA(p.x, p.z) : fy) + .1) { p.age = p.life; if (p.kind === 'water' && Math.random() < .25) this.emit('mist', _p3.set(p.x, p.y + .2, p.z), { vel: _s3.set((Math.random() - .5) * 3, .5, (Math.random() - .5) * 3), size: .8, grow: 2.5, life: .8 }); continue; }
      if (p.bounce && p.y < (HA ? HA(p.x, p.z) : fy) + .05) { p.y = (HA ? HA(p.x, p.z) : fy) + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      parts[w++] = p;
      const L = p.L; if (L.n >= L.cap) continue; const j = L.n++;
      const sz = p.s0 + (p.s1 - p.s0) * (1 - (1 - t) ** 2); p.rot += p.spin * dt;
      const c = p.c, m = Math.min(1, t * 1.4), fadeIn = Math.min(1, p.age / .08);
      const lift = p.soft ? p.gy + sz * .32 : -1e4; // a puff growing near the ground sits on it, or the ground slices it off in a straight line
      L.pos.array[j * 3] = p.x; L.pos.array[j * 3 + 1] = p.y > lift ? p.y : lift; L.pos.array[j * 3 + 2] = p.z;
      L.sr.array[j * 4] = sz; L.sr.array[j * 4 + 1] = p.rot; L.sr.array[j * 4 + 2] = p.cell; L.sr.array[j * 4 + 3] = p.erode * t;
      L.vel.array[j * 3] = p.vx * p.st; L.vel.array[j * 3 + 1] = p.vy * p.st; L.vel.array[j * 3 + 2] = p.vz * p.st;
      L.col.array[j * 4] = c[0] + (c[3] - c[0]) * m; L.col.array[j * 4 + 1] = c[1] + (c[4] - c[1]) * m; L.col.array[j * 4 + 2] = c[2] + (c[5] - c[2]) * m;
      L.col.array[j * 4 + 3] = p.op * fadeIn * (p.soft ? (1 - t) ** 1.3 : p.kind === 'fireball' ? Math.min(1, (1 - t) * 2.4) : 1 - t); // a fireball goes out by breaking up, not by turning to pink glass
    }
    parts.length = w;
    for (const L of this.layers) { L.g.instanceCount = L.n; if (L.n) for (const a of [L.pos, L.sr, L.col, L.vel]) { a.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, L.n * a.itemSize); } }
    // chunks
    const ch = this.chunks; let cw = 0, nr = 0, ni = 0;
    for (let i = 0; i < ch.length; i++) {
      const p = ch[i]; p.age += dt; if (p.age >= p.life) continue;
      p.vy -= 14 * dt; const dr = Math.max(0, 1 - .3 * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = HA ? HA(p.x, p.z) : fy; if (p.y < gy + .05) { p.y = gy + .05; p.vy *= -.35; p.vx *= .6; p.vz *= .6; }
      const moving = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz > .5; if (moving) { p.rx += p.sx * dt; p.ry += p.sy * dt; }
      if (p.trail && p.age < p.trail && moving) {
        if (Math.random() < dt * 40) this.emit('smoke', _p3.set(p.x, p.y, p.z), { vel: _s3.set(0, .6, 0), size: .35, grow: 1.6 + p.age, life: 1.6 + Math.random(), shade: .06, rise: .8 });
        if (Math.random() < dt * 30) this.emit('fire', _p3.set(p.x, p.y, p.z), { size: .5, grow: .2, life: .18 });
      }
      ch[cw++] = p;
      const idx = p.M === this.rock ? nr++ : ni++; if (idx >= p.M.instanceMatrix.count) continue;
      const fade = Math.min(1, (p.life - p.age) * 2);
      _q4.setFromEuler(_e.set(p.rx, p.ry, 0)); _m4.compose(_p3.set(p.x, p.y, p.z), _q4, _s3.setScalar(p.s * fade)); p.M.setMatrixAt(idx, _m4);
      if (p.M === this.rock) { const C = p.M.instanceColor.array; C[idx * 3] = p.r; C[idx * 3 + 1] = p.g; C[idx * 3 + 2] = p.b; }
    }
    ch.length = cw; this.rock.count = Math.min(nr, 400); this.ice.count = Math.min(ni, 300);
    // chips: chips arc and bounce; leaves and needles hit terminal velocity fast and sway on the way down
    const bt = this.bits; let bw = 0, nf = 0, nn = 0;
    for (let i = 0; i < bt.length; i++) {
      const p = bt[i]; p.age += dt; if (p.age >= p.life) continue; bt[bw++] = p;
      if (!p.rest) {
        const dr = Math.max(0, 1 - (.4 + p.fl * 4.5) * dt); p.vy -= (14 - p.fl * 6) * dt; p.vx *= dr; p.vy *= dr; p.vz *= dr;
        if (p.fl) { p.ph += dt * 5; p.vx += Math.cos(p.ph) * p.fl * 3 * dt; p.vz += Math.sin(p.ph * .8) * p.fl * 3 * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.sx * dt * (1 - p.fl * .6); p.ry += p.sy * dt;
        const gy = (HA ? HA(p.x, p.z) : fy) + .02;
        if (p.y < gy) { p.y = gy; if (p.fl > .3 || Math.abs(p.vy) < 1.5) { p.rest = true; p.rx = Math.PI * (Math.random() < .5 ? 0 : 1) + (Math.random() - .5) * .3; p.rz = (Math.random() - .5) * .3; } else { p.vy *= -.3; p.vx *= .5; p.vz *= .5; } }
      }
      const M = p.M, idx = M === this.flakes ? nf++ : nn++; if (idx >= M.instanceMatrix.count) continue;
      const fade = Math.min(1, (p.life - p.age) * 1.5);
      _q4.setFromEuler(_e.set(p.rx, p.ry, p.rest ? p.rz : 0)); _m4.compose(_p3.set(p.x, p.y, p.z), _q4, _s3.setScalar(p.s * fade)); M.setMatrixAt(idx, _m4);
      M.instanceColor.array[idx * 3] = p.r; M.instanceColor.array[idx * 3 + 1] = p.g; M.instanceColor.array[idx * 3 + 2] = p.b;
    }
    bt.length = bw; this.flakes.count = Math.min(nf, this.flakes.instanceMatrix.count); this.needles.count = Math.min(nn, this.needles.instanceMatrix.count);
    for (const M of [this.flakes, this.needles]) if (M.count || M._was) { M.instanceMatrix.needsUpdate = true; M.instanceColor.needsUpdate = true; M._was = M.count; }
    for (const M of [this.rock, this.ice]) if (M.count) { M.instanceMatrix.clearUpdateRanges(); M.instanceMatrix.addUpdateRange(0, M.count * 16); M.instanceMatrix.needsUpdate = true; const C = M.instanceColor; if (C) { C.clearUpdateRanges(); C.addUpdateRange(0, M.count * 3); C.needsUpdate = true; } } // only what's in use goes up (a range of 0 would send the lot)
    for (const r of this.rings) { if (!r.m.visible) continue; r.age += dt; const t = r.age / r.life; if (t >= 1) { r.m.visible = false; continue; } r.m.scale.setScalar(1 + t * r.size); r.m.material.opacity = .45 * (1 - t) ** 2; }
    for (const L of this.lights) { if (L.age >= L.life) continue; L.age += dt; L.l.intensity = L.age >= L.life ? 0 : L.i0 * Math.max(0, 1 - L.age / L.life) ** 2; }
    this.shake *= Math.pow(.015, dt);
  }
}

// sound lives in audio.js; re-exported here so older imports keep working
export { sfx, unlockAudio, engineSound } from './audio.js';
