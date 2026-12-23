// The last steps of every frame, in as few trips through graphics memory as the picture allows.
//
// The frame used to be copied whole after each step: scrub bad pixels, add the glow, bend it through the water on the lens, tone map,
// colour grade, each time through a full-size half-float picture. A graphics chip pays for every one of those copies in memory
// traffic, whatever is on screen. Here the scene is always drawn into one target (the only one with anti-aliasing and depth), the glow
// is worked out beside it at half size and below, and FinishPass does everything else in one go on the way to the screen:
// scrub, + glow, lens water, tone map, grade. The sums are the same ones in the same order. Full-size half-float copies: none.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { PALETTE } from './palette.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// one bad pixel (NaN/Inf) fed into the bloom blur smears across the whole screen and blacks it out: scrub them first
const SCRUB = 'vec4 scrub(vec4 c){ bool bad = false; for (int i = 0; i < 4; i++) { if (!(c[i] >= -1e4 && c[i] <= 1e4)) bad = true; } return bad ? vec4(0.0, 0.0, 0.0, 1.0) : min(c, vec4(64.0)); }\n';

/** The glow: three's, minus its two full-size steps. It reads the scene itself (scrubbing as it goes) and leaves adding the result to FinishPass. */
export class GlowPass extends UnrealBloomPass {
  constructor(size, strength, radius, threshold) {
    super(size, strength, radius, threshold);
    this.materialHighPassFilter.dispose(); // the bright parts, each pixel the mean of the four it covers, as filtering a scrubbed copy gave
    this.materialHighPassFilter = new THREE.ShaderMaterial({ name: 'Bright', uniforms: this.highPassUniforms, depthTest: false, depthWrite: false, vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float luminosityThreshold, smoothWidth; varying vec2 vUv; ${SCRUB}
        void main(){
          ivec2 last = textureSize(tDiffuse, 0) - 1; vec2 p = vUv * vec2(last + 1) - 0.5, f = fract(p); ivec2 a = ivec2(floor(p)), b = min(a + 1, last); a = max(a, ivec2(0));
          vec4 t = mix(mix(scrub(texelFetch(tDiffuse, a, 0)), scrub(texelFetch(tDiffuse, ivec2(b.x, a.y), 0)), f.x), mix(scrub(texelFetch(tDiffuse, ivec2(a.x, b.y), 0)), scrub(texelFetch(tDiffuse, b, 0)), f.x), f.y);
          gl_FragColor = t * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luminance(t.rgb));
        }` });
    this.renderTargetsVertical[0].dispose(); this.renderTargetsVertical[0] = this.renderTargetBright; // the bright parts are done with once the first blur has read them
    this.compositeMaterial.uniforms.blurTexture1.value = this.renderTargetBright.texture;
    this.blendMaterial.dispose(); this.blendMaterial = null; // (see render)
  }
  get texture() { return this.renderTargetsHorizontal[0].texture; }
  dispose() { this.blendMaterial = this._basic; super.dispose(); }
  render(renderer, writeBuffer, readBuffer) {
    const Q = this._fsQuad, auto = renderer.autoClear, draw = (m, to) => { Q.material = m; renderer.setRenderTarget(to); Q.render(renderer); };
    renderer.getClearColor(this._oldClearColor); const alpha = renderer.getClearAlpha(); renderer.setClearColor(this.clearColor, 0); renderer.autoClear = true; // (cleared first: a chip that works in tiles then needn't read the old contents back)
    this.highPassUniforms.tDiffuse.value = readBuffer.texture; this.highPassUniforms.luminosityThreshold.value = this.threshold; draw(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], h = this.renderTargetsHorizontal[i], v = this.renderTargetsVertical[i];
      m.uniforms.colorTexture.value = from.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionX; draw(m, h);
      m.uniforms.colorTexture.value = h.texture; m.uniforms.direction.value = UnrealBloomPass.BlurDirectionY; draw(m, v); from = v;
    }
    const c = this.compositeMaterial.uniforms; c.bloomStrength.value = this.strength; c.bloomRadius.value = this.radius; c.bloomTintColors.value = this.bloomTintColors; draw(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    renderer.setClearColor(this._oldClearColor, alpha); renderer.autoClear = auto;
  }
}

/**
 * Scrub, glow, water on the lens, tone map (ACES), to sRGB, the painting palette. `lens`: { enabled, uniforms, glsl } where glsl is a
 * function `vec4 lens()` that reads the picture through `pic(uv)`.
 */
export class FinishPass extends Pass {
  constructor(palette = true, glow = null, lens = null) {
    super(); this.glow = glow; this.lens = lens;
    this.uniforms = { tDiffuse: { value: null }, tGlow: { value: null }, k: { value: 1 }, toneMappingExposure: { value: 1 }, ...lens?.uniforms };
    const material = (G, W) => new THREE.ShaderMaterial({ name: 'Finish', uniforms: this.uniforms, defines: { ...(G && { GLOW: '' }), ...(W && { LENS: '' }), ...(palette && { GRADE: '' }) }, toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse, tGlow; uniform float k; varying vec2 vUv;
        #ifndef saturate
        #define saturate( a ) clamp( a, 0.0, 1.0 )
        #endif
        #include <tonemapping_pars_fragment>
        ${SCRUB}${PALETTE.grade}
        #ifdef GLOW
        vec4 pic(vec2 p){ return scrub(texture2D(tDiffuse, p)) + texture2D(tGlow, p); }
        #else
        vec4 pic(vec2 p){ return scrub(texture2D(tDiffuse, p)); }
        #endif
        #ifdef LENS
        ${lens?.glsl || ''}
        #endif
        void main(){
          #ifdef LENS
            vec4 c = lens();
          #else
            vec4 c = pic(vUv);
          #endif
          c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c.rgb), c.a));
          #ifdef GRADE
            c.rgb = grade(c.rgb, k);
          #endif
          gl_FragColor = c;
        }` });
    this.kinds = [material(0, 0), material(1, 0), material(0, 1), material(1, 1)]; this.quad = new FullScreenQuad(this.kinds[0]);
  }
  render(renderer, writeBuffer, readBuffer) {
    const G = !!this.glow?.enabled, W = !!this.lens?.enabled;
    this.uniforms.tDiffuse.value = readBuffer.texture; this.uniforms.tGlow.value = G ? this.glow.texture : null; this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.material = this.kinds[G + 2 * W]; this.quad.render(renderer);
  }
  /** Build the shaders for the first splash on the lens now, not mid-match. */
  warm(renderer) { const m = this.quad.material; renderer.setRenderTarget(null); for (const k of this.kinds) { this.quad.material = k; renderer.compile(this.quad._mesh, this.quad.camera || CAM); } this.quad.material = m; }
  dispose() { for (const m of this.kinds) m.dispose(); this.quad.dispose(); }
}
const CAM = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// Chips that draw in tiles (phones, Apple's own): nobody will read the scene's depth, nor its separate anti-aliasing samples once they're
// blended, so they needn't be written out to memory. The word has to come before the blend, which is what ends the drawing: three
// says it afterwards, and only on Quest headsets. (Firefox on a Mac talks to an older driver: left alone.)
const TILED = /Android|iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && !/Firefox/.test(navigator.userAgent));
let resolving = null; // the GL context, while the scene is being drawn
function forgetDepth(gl) {
  const blit = gl.blitFramebuffer;
  gl.blitFramebuffer = function (...a) {
    if (resolving !== gl) return blit.apply(gl, a);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.DEPTH_STENCIL_ATTACHMENT]); blit.apply(gl, a); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]);
  };
  gl._forgets = true;
}
export class ScenePass extends RenderPass {
  render(renderer, writeBuffer, readBuffer, ...a) {
    if (!TILED || this.renderToScreen) { super.render(renderer, writeBuffer, readBuffer, ...a); return; }
    const gl = renderer.getContext(); if (!gl._forgets) forgetDepth(gl);
    resolving = readBuffer.samples ? gl : null; try { super.render(renderer, writeBuffer, readBuffer, ...a); } finally { resolving = null; }
    if (!readBuffer.samples) gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, [gl.DEPTH_STENCIL_ATTACHMENT]);
  }
}

// With anti-aliasing on, the scene is drawn into its own multi-sample buffers and blended into the plain target, which three gives a depth
// buffer as well. Nothing ever draws there, so that depth (20 MB on a Retina screen) goes back to the card.
const spared = new WeakSet();
function spareDepth(R, t) {
  if (!t.samples) return; const P = R.properties.get(t), rb = P.__webglDepthbuffer; if (!rb || rb.length !== undefined || !P.__webglMultisampledFramebuffer || spared.has(rb)) return;
  spared.add(rb); const gl = R.getContext(); R.state.bindFramebuffer(gl.FRAMEBUFFER, P.__webglFramebuffer);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(rb);
  R.state.bindFramebuffer(gl.FRAMEBUFFER, null);
}
/** The chain: `scene` target (anti-aliased, with depth) -> glow, when it's on -> finish. */
export class Chain extends EffectComposer {
  constructor(renderer, w, h) {
    super(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })); // (the composer's spare: nothing draws into it, so it never gets any memory)
    this.sceneTarget = this.renderTarget2; Object.assign(this.sceneTarget, { depthBuffer: true, stencilBuffer: true, samples: 4, resolveDepthBuffer: false, resolveStencilBuffer: false }); // stencil: holes cut out of the lake ice
  }
  set samples(n) { const t = this.sceneTarget; if (t.samples !== n) { t.samples = n; t.dispose(); } }
  render(dt) { this.readBuffer = this.sceneTarget; this.writeBuffer = this.renderTarget1; super.render(dt); spareDepth(this.renderer, this.sceneTarget); }
}
