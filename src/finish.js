// The last steps of every frame, in as few trips through graphics memory as the picture allows.
//
// The frame used to be copied whole after each step: scrub bad pixels, tone map, colour grade, screen, each time through a
// full-size half-float target that carried its own 4x anti-aliasing and depth. A phone's graphics chip pays for every one of
// those copies in memory traffic, whatever is on screen. Here the scene is always drawn into the same target (the only one with
// anti-aliasing and depth), and FinishPass does scrub + tone map + grade in one go on the way to the screen. The sums are
// the same ones in the same order. The separate scrub only runs when the glow or the lens water needs a clean picture first.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { PALETTE } from './palette.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
// one bad pixel (NaN/Inf) fed into the bloom blur smears across the whole screen and blacks it out: scrub them first
const SCRUB = 'vec4 scrub(vec4 c){ bool bad = false; for (int i = 0; i < 4; i++) { if (!(c[i] >= -1e4 && c[i] <= 1e4)) bad = true; } return bad ? vec4(0.0, 0.0, 0.0, 1.0) : min(c, vec4(64.0)); }\n';
export const CLEAN = { uniforms: { tDiffuse: { value: null } }, vertexShader: VS, fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv; ${SCRUB} void main(){ gl_FragColor = scrub(texture2D(tDiffuse, vUv)); }` };

/** Tone map (ACES), to sRGB, the painting palette, and the scrub when nothing before it has done that. */
export class FinishPass extends Pass {
  constructor(palette = true) {
    super();
    this.uniforms = { tDiffuse: { value: null }, k: { value: 1 }, toneMappingExposure: { value: 1 }, rush: { value: 0 }, aspect: { value: 1 } }; // rush: how far the edges smear outwards on a boost (rush.js), 0 = off
    const material = scrub => new THREE.ShaderMaterial({ name: 'Finish', uniforms: this.uniforms, defines: { ...(scrub && { SCRUB: '' }), ...(palette && { GRADE: '' }) }, toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float k, rush, aspect; varying vec2 vUv;
        #ifndef saturate
        #define saturate( a ) clamp( a, 0.0, 1.0 )
        #endif
        #include <tonemapping_pars_fragment>
        ${SCRUB}${PALETTE.grade}
        void main(){
          vec4 c = texture2D(tDiffuse, vUv);
          #ifdef SCRUB
            c = scrub(c);
          #endif
          if (rush > 0.0) { // eight looks back toward the point you're driving at; nothing near the middle moves
            vec2 d = vUv - vec2(.5, .54); float far = smoothstep(.36, .95, length(d * vec2(aspect, 1.0)));
            if (far > 0.0) {
              float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); vec3 sum = min(c.rgb, vec3(4.0));
              for (int i = 0; i < 8; i++) { vec4 s = texture2D(tDiffuse, vUv - d * (rush * far * 2.0 * (float(i) + j) / 8.0));
                #ifdef SCRUB
                  s = scrub(s);
                #endif
                sum += min(s.rgb, vec3(4.0)); }
              c.rgb = sum / 9.0;
            }
          }
          c = sRGBTransferOETF(vec4(ACESFilmicToneMapping(c.rgb), c.a));
          #ifdef GRADE
            c.rgb = grade(c.rgb, k);
          #endif
          gl_FragColor = c;
        }` });
    this.plain = material(false); this.scrubbing = material(true); this.quad = new FullScreenQuad(this.plain); this.scrub = false;
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tDiffuse.value = readBuffer.texture; this.uniforms.toneMappingExposure.value = renderer.toneMappingExposure;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.material = this.scrub ? this.scrubbing : this.plain; this.quad.render(renderer);
  }
  dispose() { this.plain.dispose(); this.scrubbing.dispose(); this.quad.dispose(); }
}

// Android only: three leaves this call off elsewhere (some desktop drivers handle it badly, and they gain nothing from it)
const TILED = /Android/.test(navigator.userAgent);
/** The scene, and then word to the graphics chip that nobody will read its depth (or the separate anti-aliasing samples, already blended by now): it needn't write them out to memory. */
export class ScenePass extends RenderPass {
  render(renderer, writeBuffer, readBuffer, ...a) {
    super.render(renderer, writeBuffer, readBuffer, ...a);
    if (TILED && !this.renderToScreen) { const gl = renderer.getContext(); gl.invalidateFramebuffer(gl.DRAW_FRAMEBUFFER, readBuffer.samples ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT] : [gl.DEPTH_STENCIL_ATTACHMENT]); }
  }
}

/** The chain: `scene` target (anti-aliased, with depth) -> scrub, glow, lens water when they're on -> finish. */
export class Chain extends EffectComposer {
  constructor(renderer, w, h) {
    super(renderer, new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false })); // the working copy: full-screen quads only
    this.sceneTarget = this.renderTarget2; Object.assign(this.sceneTarget, { depthBuffer: true, stencilBuffer: true, samples: 4, resolveDepthBuffer: false, resolveStencilBuffer: false }); // stencil: holes cut out of the lake ice
  }
  set samples(n) { const t = this.sceneTarget; if (t.samples !== n) { t.samples = n; t.dispose(); } }
  render(dt) {
    this.readBuffer = this.sceneTarget; this.writeBuffer = this.renderTarget1; // an odd number of steps used to swap the two every frame, so both had to be anti-aliased
    const first = this.glow.enabled || this.lens.enabled; this.clean.enabled = first; this.finish.scrub = !first;
    super.render(dt);
  }
}
