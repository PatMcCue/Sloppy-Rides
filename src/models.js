// Real 3D models (.glb) in the game. Everything is still built in code today; this is the path for swapping in
// modelled trucks and props one at a time without touching physics or the damage system. See MODELS.md.
//
//   initModels(renderer)        once, so compressed (KTX2/Basis) textures know what the GPU can take
//   loadModel(url)              → Promise<gltf>; cached, so ten trees from one file load it once
//   toonify(root, o)            swap the file's PBR materials for the game's cartoon shading + ink outlines
//   modelVehicle(gltf, o)       a .glb truck → the same {root, panels, parts, wheels, ...} the code-built trucks return
//   placeProp(gltf, at, o)      one copy of a prop (shares geometry and materials with every other copy)
//   scatter(gltf, list, o)      many copies as InstancedMeshes: one draw call per material, for forests and fences
//
// Graphics memory: geometry should be meshopt-compressed (gltfpack -cc, or gltf-transform meshopt) and textures
// KTX2 (gltfpack -tc), which stay compressed on the GPU: a 2048² KTX2 texture is ~4 MB of VRAM instead of ~22 MB.
// Draco isn't wired up: meshopt decodes faster, needs no extra download and compresses as well for these models.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { toon, addOutline, deformable } from './kit.js';
import { vehicle } from './vehicles/vkit.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let ktx2 = null;
export function initModels(renderer) {
  if (ktx2) return;
  ktx2 = new KTX2Loader().setTranscoderPath(import.meta.env.BASE_URL + 'basis/').detectSupport(renderer);
  loader.setKTX2Loader(ktx2);
}
const cache = new Map();
export function loadModel(url) {
  if (!cache.has(url)) cache.set(url, loader.loadAsync(url).catch(e => { cache.delete(url); throw e; }));
  return cache.get(url);
}
export const parseModel = buf => loader.parseAsync(buf, '');

// The file's materials become toon materials with the same colour, texture and glow, so a bought or generated
// model sits in the cartoon world instead of looking photographed into it. Glass and chrome stay shiny.
const toonCache = new WeakMap();
function toToon(m) {
  if (toonCache.has(m)) return toonCache.get(m);
  let t = m;
  const name = (m.name || '').toLowerCase();
  if (!/glass|chrome|mirror|metal_shiny|light/.test(name) && !m.transparent && (m.isMeshStandardMaterial || m.isMeshPhongMaterial || m.isMeshLambertMaterial)) {
    t = toon(m.color ? '#' + m.color.getHexString() : '#fff', { map: m.map, emissiveMap: m.emissiveMap, emissive: m.emissive ? '#' + m.emissive.getHexString() : '#000', vc: m.vertexColors, alphaTest: m.alphaTest, side: m.side });
    t.name = m.name; if (m.map) m.map.anisotropy = 8;
  }
  toonCache.set(m, t); return t;
}
// o.outline: ink line width in metres (0 = none); o.shadows: cast shadows
export function toonify(root, { outline = .02, shadows = true, keepMaterials = false } = {}) {
  const meshes = []; root.traverse(o => { if (o.isMesh && !o.userData.outline) meshes.push(o); });
  for (const o of meshes) {
    if (!keepMaterials) o.material = Array.isArray(o.material) ? o.material.map(toToon) : toToon(o.material);
    o.castShadow = shadows; o.receiveShadow = true;
    if (outline && !o.isSkinnedMesh) addOutline(o, outline);
  }
  return root;
}

// Dents move vertices by centimetres, so compressed (quantised) positions are unpacked to plain floats first.
function floatPositions(g) {
  for (const k of ['position', 'normal']) {
    const a = g.attributes[k]; if (!a || a.array instanceof Float32Array) continue;
    const f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); }
    g.setAttribute(k, new THREE.BufferAttribute(f, 3));
  }
  return g;
}

// ---------- trucks ----------
// Nodes are found by name (MODELS.md): panel_* dent, part_* rip off, glass_* shatter, wheel_FL/FR/RL/RR spin and
// steer, hubcap_* pop off, fx_fire / fx_exhaust / mount_* are empties marking places. Part settings come from the
// node's glTF extras (Blender custom properties): hp, mass, hinge ('x'|'y'|'z'), swing (radians), explosive.
const WHEELS = { FL: 0, FR: 1, RL: 2, RR: 3 };
export function modelVehicle(gltf, { scale = 1, mass = 1000, spots = true } = {}) {
  const src = gltf.scene.clone(true); src.scale.multiplyScalar(scale); src.updateMatrixWorld(true);
  toonify(src, { outline: 0 });
  const v = vehicle(), out = { mounts: {} }, byName = [];
  src.traverse(o => { if (o !== src) byName.push(o); });
  const local = o => { const p = new THREE.Vector3(); o.getWorldPosition(p); return p; };
  const detach = o => { const m = o.matrixWorld.clone(); o.parent.remove(o); m.decompose(o.position, o.quaternion, o.scale); return o; };
  const label = n => n.replace(/^(part|glass|panel)_/, '').replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  for (const o of byName) {
    const n = o.name || '', x = o.userData || {};
    if (/^wheel_(FL|FR|RL|RR)/.test(n)) {
      const at = local(o), g = new THREE.Group(); detach(o); o.position.set(0, 0, 0); g.add(o);
      let hub = null; o.traverse(c => { if (!hub && /^hubcap/.test(c.name)) hub = c; }); hub = hub || new THREE.Group();
      const box = new THREE.Box3().setFromObject(o), r = (box.max.y - box.min.y) / 2 || .45;
      toonify(o, { outline: .015, keepMaterials: true });
      v.root.add(g); v.wheels[WHEELS[n.slice(6, 8)]] = { group: g, pos: at, hubcap: hub, r };
    } else if (/^panel_/.test(n)) {
      // a panel with several materials arrives as a group of meshes: each one dents
      const ms = []; o.traverse(c => { if (c.isMesh) ms.push(c); });
      for (const m of ms) { detach(m); m.geometry = floatPositions(m.geometry.clone()); deformable(m); v.panel(m); }
      o.parent?.remove(o);
    } else if (/^(part|glass)_/.test(n)) {
      const at = local(o); detach(o); toonify(o, { outline: .02, keepMaterials: true });
      const axis = x.hinge || null;
      const p = v.part(n, x.label || label(n), o, { hp: x.hp ?? (n.startsWith('glass') ? 14 : 35), mass: x.mass ?? 8, pivot: at, glass: n.startsWith('glass'),
        explosive: !!x.explosive, swing: axis ? { axis, angle: x.swing ?? .8 } : null });
      if (/head/i.test(n) && spots) { const L = new THREE.SpotLight('#fff0cc', 18, 30, .45, .5, 1.2); L.position.set(0, 0, .1); L.target.position.set(0, -1.2, 10); o.add(L, L.target); v.lights.push(L); p.light = L; }
    } else if (/^fx_fire/.test(n)) out.fireAt = local(o);
    else if (/^fx_exhaust/.test(n)) out.exhaustTop = local(o);
    else if (/^fx_roof/.test(n)) out.roofAt = local(o);
    else if (/^mount_/.test(n)) out.mounts[n.slice(6)] = { pos: local(o), yaw: x.yaw || 0 };
  }
  // whatever is left (trim, decals, the roof prop if it isn't a part) rides along with the body
  for (const c of [...src.children]) { if (c.parent === src) { detach(c); toonify(c, { outline: .02, keepMaterials: true }); v.root.add(c); } }
  if (v.wheels.filter(Boolean).length !== 4) throw new Error('model needs wheel_FL, wheel_FR, wheel_RL and wheel_RR');
  // physics: one box around the panels (the code trucks use two or three; a model can add col_* boxes later)
  const box = new THREE.Box3(); v.panels.forEach(p => box.expandByObject(p)); if (box.isEmpty()) box.setFromObject(v.root);
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()).multiplyScalar(.5);
  const wr = Math.max(...v.wheels.map(w => w.r));
  return { ...v, fireAt: out.fireAt || new THREE.Vector3(0, c.y, box.max.z - .4), roofAt: out.roofAt || new THREE.Vector3(0, box.max.y, c.z), exhaustTop: out.exhaustTop,
    mounts: { roofA: { pos: new THREE.Vector3(.6, box.max.y, c.z + s.z * .4) }, roofB: { pos: new THREE.Vector3(-.6, box.max.y, c.z + s.z * .4) }, front: { pos: new THREE.Vector3(0, c.y - s.y * .3, box.max.z) }, rear: { pos: new THREE.Vector3(0, box.max.y, box.min.z + .3), yaw: Math.PI }, ...out.mounts },
    physics: { boxes: [[s.x, s.y, s.z, c]], mass, wheelRadius: wr } };
}

// ---------- props ----------
// One more copy of a prop. Geometry and materials are shared, so a hundred copies cost one copy of memory.
export function placeProp(gltf, at, { yaw = 0, scale = 1, outline = .02, shadows = true } = {}) {
  const o = gltf.scene.clone(true); o.position.copy(at); o.rotation.y = yaw; o.scale.setScalar(scale);
  if (!gltf.userData.toonified) { toonify(gltf.scene, { outline: 0, shadows }); gltf.userData.toonified = true; }
  o.traverse(m => { if (m.isMesh && outline && !m.userData.outline && !m.children.some(c => c.userData.outline)) addOutline(m, outline); });
  return o;
}
// Many copies in one go: each mesh of the model becomes one InstancedMesh. list = [{ at, yaw, scale }]
export function scatter(gltf, list, { shadows = true } = {}) {
  const g = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  if (!gltf.userData.toonified) { toonify(gltf.scene, { outline: 0, shadows }); gltf.userData.toonified = true; }
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(src => {
    if (!src.isMesh) return;
    const im = new THREE.InstancedMesh(src.geometry, src.material, list.length); im.castShadow = shadows; im.receiveShadow = true;
    list.forEach((p, i) => { Q.setFromAxisAngle(up, p.yaw || 0); S.setScalar(p.scale || 1); M.compose(p.at, Q, S).multiply(src.matrixWorld); im.setMatrixAt(i, M); });
    im.computeBoundingSphere(); g.add(im);
  });
  return g;
}
