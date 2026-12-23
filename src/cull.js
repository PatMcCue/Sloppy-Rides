// Small-detail draw distance. Every piece of a truck or a loose prop (a bolt, a door handle, a sticker, the lid of
// a cooler) is its own draw call, and each costs the CPU about as much as a whole building. Past a certain distance
// they shrink to a dot of a pixel or two, so we stop drawing them: a piece is skipped once it would cover less than
// MESH_PX pixels of radius on a 1080-line screen, its ink outline below OUTLINE_PX. The measure is fixed to 1080
// lines, not the real canvas, so what you see doesn't change when the adaptive resolution steps down.
//
// Skipped pieces are taken off every camera layer rather than hidden: game code owns `visible` (smashed parts,
// doors, flashes), and a far-off speck that a ray can't hit is no loss. The original layers come back as soon as
// the piece is close enough again, or leaves the level.
import * as THREE from 'three';
import { BATCH_LAYER } from './truckbatch.js';
import { touch } from './bare.js';

const MESH_PX = 3, OUTLINE_PX = 6, REF_LINES = 1080, MAX_R = .8, HYST = 1.15;
const _w = new THREE.Vector3(), IN_BATCH = 1 << BATCH_LAYER;
// a piece drawn by a batch (truckbatch.js) keeps its layer; the batch reads `far` instead
const hide = e => { const o = e.o; if ((e.batch = o.layers.mask === IN_BATCH)) o.userData.far = true; else { e.mask = o.layers.mask; o.layers.mask = 0; } e.off = true; };
const show = e => { if (e.batch) e.o.userData.far = false; else { e.o.layers.mask = e.mask; touch(e.o); } e.off = false; };
export const cullStats = { list: 0, culled: 0, on: true, scale: 1 }; // on: false draws everything (A/B tests); scale: the bottom quality rungs drop pieces from further in

function wants(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.baked || o.userData.noCull) return false;
  const m = o.material; if (!m || Array.isArray(m) || m.transparent || m.blending !== THREE.NormalBlending) return false; // glows, smoke and beams stay
  return true;
}
// world-space radius of a mesh's own geometry (not its children)
function radius(o) {
  const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = g.boundingSphere; if (!s || !isFinite(s.radius)) return Infinity;
  o.updateWorldMatrix(true, false); return s.radius * o.matrixWorld.getMaxScaleOnAxis();
}

/** Register every small piece under `root` (the level at match start, or a truck that was just built). */
export function addCull(scene, root) {
  const list = scene.userData.cullList || (scene.userData.cullList = []);
  root.traverse(o => {
    if (o.userData._cull || !wants(o)) return;
    // an outline hull is measured by the piece it outlines (its parent), and allowed a wider margin
    const ol = !!o.userData.outline, r = radius(ol && o.parent?.isMesh ? o.parent : o);
    if (!(r < MAX_R)) return;
    o.userData._cull = true; list.push({ o, r, px: ol ? OUTLINE_PX : MESH_PX, mask: 0, off: false });
  });
  cullStats.list = list.length;
}

let turn = 0;
/** Once a frame, after the cameras have moved. */
export function tickCull(scene, cams) {
  const list = scene.userData.cullList; if (!list?.length || !cams.length) return;
  if (!cullStats.on) { for (const e of list) if (e.off) show(e); cullStats.culled = 0; return; }
  // pixels per metre of radius at one metre away, on a 1080-line screen (the widest field of view wins)
  let k = 0; for (const c of cams) k = Math.max(k, REF_LINES / 2 / Math.tan((c.fov || 60) * Math.PI / 360));
  let w = 0, culled = 0, i = turn = (turn + 1) & 3; if (cullStats.all) i = -1; // a quarter of the list each frame: nobody sees a 3 px piece go three frames later
  for (const e of list) {
    if (i >= 0 && (i++ & 3) !== 0) { list[w++] = e; if (e.off) culled++; continue; }
    const o = e.o; let top = o; while (top.parent) top = top.parent;
    if (top !== scene) { if (e.off) show(e); delete o.userData._cull; continue; } // gone: give it back as it was
    list[w++] = e;
    _w.setFromMatrixPosition(o.matrixWorld); let d = Infinity;
    for (const c of cams) d = Math.min(d, c.position.distanceToSquared(_w));
    const px = e.r * k / Math.max(.1, Math.sqrt(d)) / cullStats.scale;
    if (e.off && e.batch && o.layers.mask !== IN_BATCH) show(e); // it left its batch meanwhile
    if (!e.off && px < e.px) hide(e);
    else if (e.off && px > e.px * HYST) show(e);
    if (e.off) culled++;
  }
  list.length = w; cullStats.list = w; cullStats.culled = culled;
}

/** Put everything back (end of match, or before a capture that should see the whole level). */
export function uncullAll(scene) {
  for (const e of scene.userData.cullList || []) { if (e.off) show(e); delete e.o.userData._cull; }
  scene.userData.cullList = [];
}
