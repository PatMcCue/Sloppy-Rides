// Relief: painted surfaces get real surface depth. Every facade, wall, lawn and path in the game is a picture painted
// in code, which is why buildings read flat: the light never changes across a window or a brick. This turns each
// painted texture into a bump map (dark lines = grooves: mortar, window reveals, siding gaps, planks, ruts) so the
// sun picks out the relief, and the shading moves as you drive past. One bump map per painted texture, at half size
// or less, cached and shared, so graphics memory stays modest. Off on Low.
import * as THREE from 'three';

const cache = new Map();
// strength 0..1; dark pixels sink, bright ones stand proud. A small blur rounds every edge so it shades like a bevel.
function bumpFor(tex) {
  const img = tex.image; if (!img || !(img.width >= 64) || !img.getContext) return null;
  if (cache.has(img)) return cache.get(img);
  const s = Math.min(1, 512 / Math.max(img.width, img.height)), w = Math.max(16, Math.round(img.width * s)), h = Math.max(16, Math.round(img.height * s));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  g.filter = 'grayscale(1) contrast(1.6) blur(0.6px)'; g.drawImage(img, 0, 0, w, h); g.filter = 'none';
  const t = new THREE.CanvasTexture(c); t.wrapS = tex.wrapS; t.wrapT = tex.wrapT; t.repeat.copy(tex.repeat); t.offset.copy(tex.offset); t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 4; cache.set(img, t); return t;
}
export function relief(scene, { strength = 1, skip = o => !!o.userData.truck } = {}) {
  if (!strength) return 0;
  let n = 0; const done = new Set();
  scene.traverse(o => {
    if (!o.isMesh || o.userData.outline || o.isInstancedMesh || skip(o)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!m || done.has(m) || m.bumpMap || m.normalMap || m.userData.noRelief || !(m.isMeshToonMaterial || m.isMeshStandardMaterial || m.isMeshLambertMaterial) || !m.map || m.transparent) continue;
      done.add(m); const b = bumpFor(m.map); if (!b) continue;
      // a texture repeated with its own repeat/offset needs its bump to follow: share only when they match
      let bb = b; if (!b.repeat.equals(m.map.repeat) || !b.offset.equals(m.map.offset)) { bb = b.clone(); bb.repeat.copy(m.map.repeat); bb.offset.copy(m.map.offset); bb.needsUpdate = true; }
      m.bumpMap = bb; m.bumpScale = 2.2 * strength; m.needsUpdate = true; n++;
    }
  });
  return n;
}
