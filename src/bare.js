// Objects nobody draws. Nine in ten of a level's 4,600 scene objects are never drawn as themselves: the batches (truckbatch.js, lod.js)
// draw them, or they only hold others together. three still walked every one of them twice a frame, once for the picture and once for
// the shadow map (and again per player in split screen). For the moment of drawing, a branch with nothing in it to draw is
// taken off the tree, and put back straight after: `parent` stays as it was, so code that looks upward never notices.
//
// Which branches those are is remembered per top-level object. Whoever changes an object's layers calls `touch(o)`; adding a
// child does so by itself, and every branch is looked at afresh twice a second in case something slipped past.
import * as THREE from 'three';

const HOSTED = 1 << 29; // truckbatch.js BATCH_LAYER: drawn by a batch
const P = THREE.Object3D.prototype, EMPTY = Object.freeze([]);
P._bare = null; // top-level objects: the largest branches under (or at) it with nothing to draw; null = not known
P._nil = false; // top-level objects: nothing in it at all

export function touch(o) { while (o.parent !== null && o.parent.parent !== null) o = o.parent; o._bare = null; }
export const tree = { moves: 0 }; // goes up whenever something already in use is hung somewhere else: a bumper torn off its truck
for (const k of ['add', 'attach']) { const f = P[k]; P[k] = function (...a) { for (const o of a) if (o?._wv) tree.moves++; const r = f.apply(this, a); for (const o of a) if (o?.isObject3D) o._bare = null; if (this.parent !== null) touch(this); else this._bare = null; return r; }; }

// could a camera or the shadow map ever draw this one? (hidden for now counts as yes: `visible` may change at any time)
const drawable = o => (o.isMesh || o.isLight || o.isSprite || o.isPoints || o.isLine || o.isLOD) && (o.isLight || (o.layers.mask & ~HOSTED) !== 0) && !(o.castShadow === false && o.userData.lodProxy === true);
function walk(o, out) { // true: nothing to draw from here down
  const c = o.children, at = out.length; let nil = !drawable(o);
  for (let i = 0; i < c.length; i++) { if (!walk(c[i], out)) nil = false; else if (c[i].children.length) out.push(c[i]); }
  if (nil) out.length = at; return nil;
}
const took = [], kept = []; let turn = 0, S = null, all = null;
export const bareStats = { on: true, tops: 0, drawn: 0 };
/** Just before drawing. Always pair with leafOn(). */
export function leafOff(scene) {
  if (!bareStats.on || S) return;
  S = scene; all = scene.children; turn = (turn + 1) % 30; let n = 0;
  for (let i = 0; i < all.length; i++) {
    const t = all[i];
    if (t._bare === null || (i % 30) === turn) { const out = t._bare || []; out.length = 0; t._nil = walk(t, out); t._bare = out; }
    if (t._nil) continue;
    kept[n++] = t; const b = t._bare; for (let j = 0; j < b.length; j++) { took.push(b[j], b[j].children); b[j].children = EMPTY; }
  }
  kept.length = n; scene.children = kept; bareStats.tops = all.length; bareStats.drawn = n;
}
export function leafOn() {
  if (!S) return; S.children = all; for (let i = took.length - 2; i >= 0; i -= 2) took[i].children = took[i + 1]; took.length = 0; kept.length = 0; S = all = null;
}
