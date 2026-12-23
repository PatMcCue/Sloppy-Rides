// A shadow map without a picture. three draws the sun's shadow map into a target that has a colour picture beside its depth, though
// only the depth is ever read: 64 MB at High's 4096, cleared, painted and written out every frame. Once three has made the
// target, the colour half is taken off it and its memory given back. With nothing to paint, a graphics card also draws the depth
// faster (many skip the pixel shader altogether). Shadows come out the same to the last bit.
let off = false; const done = new WeakSet();
export function slimShadow(R, light) {
  const map = light?.shadow?.map; if (!map || off || done.has(map)) return;
  const P = R.properties.get(map), fb = P.__webglFramebuffer; if (!fb || fb.length !== undefined) return;
  done.add(map); const gl = R.getContext(), T = R.properties.get(map.texture).__webglTexture;
  const was = R.getRenderTarget(); R.setRenderTarget(map);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, null, 0); gl.drawBuffers([gl.NONE]);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { // a driver that insists on colour: put it back, and don't ask again
    off = true; gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
  } else gl.deleteTexture(T); // (three deletes it once more when the map goes: that does nothing)
  R.setRenderTarget(was);
}
