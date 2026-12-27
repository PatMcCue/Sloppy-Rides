// A long-nose highway tractor and its trailer: hood, arched fenders, sleeper, stacks, fuel tanks, duals, landing gear, lock rods.
// Drawn cheaply: everything painted is one mesh coloured by its vertices, plus the chrome, the lettered sides, the lamps and one
// instanced wheel. The nose points down +z, the ground is y = 0, and the group's origin is where the old box rig had it.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Box, shapeQ, tyreGeometry } from './shape.js';
import { toon, chrome, addOutline } from './kit.js';

const HALF = Math.PI / 2, INK = '#17181a', GLASS = '#1a2630', ALLOY = '#c4c9ce';
const at = (geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { if (rx) geo.rotateX(rx); if (ry) geo.rotateY(ry); if (rz) geo.rotateZ(rz); return geo.translate(x, y, z); };
const plain = geo => { const g = geo.index ? geo.toNonIndexed() : geo; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.morphAttributes = {}; g.clearGroups(); return g; };
const dye = (geo, hex) => { const c = new THREE.Color(hex), g = plain(geo), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const bx = (w, h, d, r = Math.min(.04, Math.min(w, h, d) * .3)) => Math.min(w, h, d) < .13 && Math.max(w, h, d) < 5 && r < .05 ? new THREE.BoxGeometry(w, h, d) : new Box(w, h, d, 1, 1, 1, { r }); // a chamfer on a thin strip is nine times the triangles and never seen
class Cyl extends THREE.CylinderGeometry { constructor(a, b, h, n = 12) { super(a, b, h, Math.max(6, Math.round(n * .8 * Math.min(1, shapeQ.sides)))); } } // (shape.js's own is made for close-ups)
// a side view [z, y, corner radius] pushed out to a width, its edges rolled over
function slab(pts, w, bevel = .06) {
  const s = new THREE.Shape(), n = pts.length, P = i => new THREE.Vector2(pts[(i + n) % n][0], pts[(i + n) % n][1]);
  for (let i = 0; i < n; i++) { const p = P(i), r = pts[i][2] || 0, a = P(i - 1).sub(p), b = P(i + 1).sub(p), k = q => p.clone().add(q.clone().setLength(Math.min(r, q.length() * .48)));
    const A = k(a), B = k(b); if (i) s.lineTo(A.x, A.y); else s.moveTo(A.x, A.y); if (r) s.quadraticCurveTo(p.x, p.y, B.x, B.y); }
  return push(s, w, bevel);
}
function push(shape, w, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(.002, w - bevel * 2), curveSegments: 5, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 });
  return g.translate(0, 0, -Math.max(.002, w - bevel * 2) / 2).rotateY(-HALF);
}

export const RIG_WHEEL = .52;
let WHEEL = null;
function wheelGeo() { // the outer side faces +x
  if (WHEEL) return WHEEL; const R = RIG_WHEEL, g = [dye(tyreGeometry(R, .3, 16), '#151515')];
  g.push(dye(at(new Cyl(R * .62, R * .62, .1, 24), .105, 0, 0, 0, 0, HALF), ALLOY), dye(at(new Cyl(R * .52, R * .52, .02, 22), .155, 0, 0, 0, 0, HALF), '#8f959b'), dye(at(new Cyl(.1, .13, .12, 14), .19, 0, 0, 0, 0, -HALF), ALLOY));
  for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; g.push(dye(at(new THREE.CylinderGeometry(.02, .02, .05, 4), .175, Math.cos(a) * .19, Math.sin(a) * .19, 0, 0, HALF), '#e8ecee')); if (k % 2) g.push(dye(at(new THREE.CylinderGeometry(.042, .042, .012, 6), .164, Math.cos(a) * .255, Math.sin(a) * .255, 0, 0, HALF), INK)); }
  return (WHEEL = mergeGeometries(g));
}
const Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), P0 = new THREE.Vector3(), XA = new THREE.Vector3(1, 0, 0), YA = new THREE.Vector3(0, 1, 0);
// turn an instanced set of wheels: spots = [x, y, z], those on the left side face the other way
export function turnWheels(mesh, spots, a) {
  spots.forEach(([x, y, z], i) => mesh.setMatrixAt(i, M.compose(P0.set(x, y, z), Q.setFromAxisAngle(XA, a).multiply(x < 0 ? Q2.setFromAxisAngle(YA, Math.PI) : Q2.identity()), ONE)));
  mesh.instanceMatrix.needsUpdate = true;
}

// o: paint, stripe, box (the trailer's own colour), side (a painted 4:1 texture), length of the trailer, lit (lamps on)
export function bigRig({ paint: col, stripe = '#f0e8d4', box = '#e4dfd2', side, length: LT = 14, lit = true }) {
  const grp = new THREE.Group(), shell = [], bits = [], shine = [], lamps = [];
  const body = (g, c, ...p) => shell.push(dye(at(g, ...p), c)), bit = (g, c, ...p) => bits.push(dye(at(g, ...p), c)), chr = (g, ...p) => shine.push(plain(at(g, ...p)));
  const lamp = (g, c, ...p) => (lit ? lamps : bits).push(dye(at(g, ...p), c)), rod = (r, l, seg = 10) => new Cyl(r, r, l, seg);
  const F = 4.5, B = F - LT;

  // ----- the tractor -----
  body(slab([[6.3, .95], [8.16, .95, .06], [8.16, 2.08, .1], [7.74, 2.98, .16], [6.3, 3.1]], 2.3, .07), col); // cab
  body(slab([[4.96, .95, .06], [6.42, .95], [6.42, 3.1], [6.95, 3.16, .06], [6.25, 3.78, .4], [4.96, 3.86, .1]], 2.36, .09), col); // sleeper, its roof fairing running out over the cab
  { const h = slab([[8.02, 1.02], [9.92, 1.02, .08], [10.02, 1.3, .1], [9.98, 1.9, .24], [8.02, 2.16]], 1.42, .15), p = h.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1.12 - .2 * (p.getZ(i) - 8.02) / 2)); h.computeVertexNormals(); body(h, col); } // the hood narrows to the nose
  for (const s of [-1, 1]) {
    const a = new THREE.Shape(); a.absarc(9.12, .54, .84, -.12, Math.PI + .1, false); a.absarc(9.12, .54, .66, Math.PI + .1, -.12, true); body(push(a, .56, .05), col, s * .93); // a fender arched over the front wheel
    bit(bx(.3, .06, .66), INK, s * .95, .82, 8.0); // the step at its heel
    // doors: windows, shut lines, handle, a stripe down the side
    const w = new THREE.Shape([[6.78, 2.1], [8.0, 2.1], [7.66, 2.82], [6.78, 2.86]].map(p => new THREE.Vector2(...p))); bit(push(w, .02, 0), GLASS, s * 1.155);
    const g = new THREE.Shape([[6.95, 2.12], [7.2, 2.12], [7.5, 2.8], [7.25, 2.82]].map(p => new THREE.Vector2(...p))); bit(push(g, .02, 0), '#3f5768', s * 1.162); bit(bx(.03, .74, .035, .005), INK, s * 1.158, 2.47, 7.55);
    for (const [y, z, h, d] of [[2, 6.68, 1.95, .018], [1.55, 8.07, 1.1, .018], [1.03, 7.37, .018, 1.4], [2.95, 7.2, .018, 1.05]]) bit(bx(.012, h, d, 0), INK, s * 1.151, y, z);
    bit(bx(.012, .13, 1.6, 0), stripe, s * 1.153, 1.52, 7.33); bit(bx(.012, .05, 1.6, 0), stripe, s * 1.153, 1.37, 7.33); bit(bx(.012, .13, 1.3, 0), stripe, s * 1.182, 1.52, 5.68); bit(bx(.012, .05, 1.3, 0), stripe, s * 1.182, 1.37, 5.68);
    chr(bx(.05, .04, .2), s * 1.19, 1.9, 6.86); chr(rod(.018, .9), s * 1.22, 1.95, 6.55); // handle, grab rail
    bit(bx(.02, .4, .46, .01), GLASS, s * 1.184, 2.62, 5.6); chr(bx(.014, .46, .52, .01), s * 1.18, 2.62, 5.6); // the bunk's window
    // hood vents, air cleaner, mirrors, stacks, tank, steps
    for (let k = 0; k < 4; k++) bit(bx(.02, .035, .5, .005), INK, s * .775, 1.62 + k * .08, 8.5, 0, s * -.07);
    chr(new Cyl(.17, .17, .66, 20), s * .97, 1.93, 8.36); chr(new Cyl(.12, .17, .09, 20), s * .97, 2.31, 8.36); bit(new Cyl(.175, .175, .05, 20), INK, s * .97, 1.75, 8.36);
    chr(bx(.2, .58, .07, .03), s * 1.46, 2.42, 7.98); bit(bx(.16, .52, .02, .01), '#5d7484', s * 1.46, 2.42, 7.94); for (const y of [2.2, 2.62]) bit(rod(.014, .34, 6), INK, s * 1.3, y, 7.98, 0, 0, HALF); chr(new Cyl(.09, .09, .03, 14), s * 1.46, 2.0, 7.98, HALF);
    chr(rod(.085, 2.9, 16), s * 1.06, 2.75, 4.78); chr(new Cyl(.13, .13, 1.7, 18), s * 1.06, 2.35, 4.78); for (let k = 0; k < 7; k++) bit(bx(.05, .11, .27, .01), '#4a4e52', s * 1.06, 1.68 + k * .22, 4.78); chr(rod(.085, .34, 16), s * 1.06, 4.27, 4.69, -.6);
    bit(new Cyl(.33, .33, 1.4, 26), ALLOY, s * .92, .72, 5.75, HALF); for (const z of [5.3, 6.2]) bit(new Cyl(.34, .34, .06, 24), INK, s * .92, .72, z, HALF); bit(bx(.3, .03, .9), '#8f959b', s * 1.0, 1.05, 5.75);
    bit(bx(.42, .5, .95, .04), '#2a2c2e', s * .92, .7, 7.12); for (const y of [.52, .82]) chr(bx(.16, .035, .72), s * 1.16, y, 7.12);
    // the face: lamps, fogs, hooks, turn signals
    chr(bx(.42, .25, .18, .03), s * .88, 1.17, 9.98); for (const k of [-.095, .095]) lamp(bx(.16, .17, .04, .01), '#fff2c0', s * .88 + k, 1.17, 10.07); lamp(bx(.05, .12, .1, .01), '#ffa020', s * 1.12, 1.17, 9.98);
    lamp(bx(.2, .1, .03), '#fff2c0', s * .72, .62, 10.325); bit(bx(.07, .1, .1), INK, s * .34, .5, 10.3); lamp(bx(.03, .06, .1, .01), '#ffa020', s * 1.23, 1.75, 8.0);
    for (let k = 0; k < 3; k++) if (k || s > 0) lamp(bx(.09, .06, .08, .02), '#ffa020', s * k * .46, 3.08, 7.62); // five cab lights
    chr(rod(.035, .62, 10), s * .3, 3.2, 7.28, HALF); chr(new Cyl(.1, .035, .16, 14), s * .3, 3.2, 7.66, HALF); // air horns
    // windshield, split down the middle, a glint across it, a wiper
    bit(bx(.98, .78, .03, .01), GLASS, s * .52, 2.54, 7.975, -.437); bit(bx(.16, .76, .01, 0), '#3f5768', s * .52 - .1, 2.545, 7.99, -.437, 0, 0); bit(bx(.012, .5, .02, 0), INK, s * .5, 2.4, 8.055, -.437, 0, 0);
    // drive wheels' quarter fenders and flaps
    bit(bx(.62, .62, .03, .01), INK, s * .95, .62, 1.32); chr(bx(.62, .05, .035, .01), s * .95, .34, 1.32);
  }
  body(bx(2.28, .07, .36, .03), col, 0, 3.02, 7.86, .35); // visor
  chr(bx(1.12, .94, .07, .06), 0, 1.5, 10.02, -.03); bit(bx(1.0, .82, .03, .03), '#101112', 0, 1.5, 10.055, -.03); for (let k = -5; k <= 5; k++) chr(bx(.022, .8, .03, .005), k * .088, 1.5, 10.075, -.03);
  chr(bx(.045, .04, 1.7, .01), 0, 2.09, 9.0, .115); chr(new Cyl(.01, .05, .16, 8), 0, 2.03, 9.93); // hood strip and ornament
  chr(bx(2.44, .4, .16, .07), 0, .62, 10.24); bit(bx(.5, .16, .02, .01), '#f2f0e6', 0, .62, 10.33);
  for (const s of [-1, 1]) bit(bx(.12, .26, 9.2, .01), INK, s * .42, .84, 5.4); bit(new Cyl(.5, .5, .08, 18), '#3a3c3e', 0, .96, 2.75); bit(bx(1.7, .04, .7), '#6c7176', 0, 1.0, 4.5); bit(bx(1.5, .4, 1.6), INK, 0, .8, 9);
  for (const [k, c] of [[-.22, '#b81c1c'], [0, '#1c1c1c'], [.22, '#2460b0']]) bit(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[k, 2.0, 4.98], [k * 1.5, 1.45, 4.82], [k * 1.2, 1.5, 4.62], [k, 1.75, 4.48]].map(p => new THREE.Vector3(...p))), 6, .022, 4), c); // air lines

  // ----- the trailer -----
  const zc = (F + B) / 2; body(bx(2.56, 3.6, LT, .06), box, 0, 2.75, zc);
  bit(bx(1.8, 1.35, .34, .08), '#e8e6e0', 0, 3.62, 4.66); bit(bx(1.5, .7, .03, .02), '#26282a', 0, 3.7, 4.84); // the chiller on its nose
  for (const s of [-1, 1]) {
    for (const [y, h] of [[4.49, .12], [1.0, .16]]) bit(bx(.05, h, LT - .04, .01), '#b4b9bd', s * 1.292, y, zc); for (const z of [F - .06, B + .06]) bit(bx(.05, 3.5, .12, .01), '#b4b9bd', s * 1.292, 2.75, z);
    for (let z = B + .5; z < F; z += 2.6) lamp(bx(.02, .05, .1, .005), z < B + 1 ? '#ff2a1a' : '#ffa020', s * 1.32, 4.49, z);
    bit(bx(.04, .5, LT - 8.3, .01), '#9a9fa3', s * 1.18, .7, (B + 4.1 + .3) / 2 + .15); // skirt
    bit(bx(.1, .62, .1, .01), '#5a5e62', s * .72, .68, .72); bit(bx(.3, .05, .3, .01), '#5a5e62', s * .72, .36, .72); bit(bx(.1, .2, 3.4, .01), '#33363a', s * .5, .82, B + 2.1);
    bit(bx(.58, .62, .03, .01), INK, s * .95, .62, B + .42);
    // back doors: two leaves, lock rods, hinges, tape, lamps
    bit(bx(1.17, 3.2, .04, .02), '#d2cdc0', s * .605, 2.72, B - .02); for (const x of [.28, .92]) { chr(rod(.02, 3.1, 8), s * x, 2.72, B - .07); for (const y of [1.3, 2.7, 4.1]) bit(bx(.1, .06, .05, .01), '#7a7f84', s * x, y, B - .06); chr(bx(.26, .035, .03, .01), s * (x - .1), 2.0, B - .08); }
    for (const y of [1.45, 2.3, 3.2, 4.05]) bit(bx(.09, .12, .05, .01), '#7a7f84', s * 1.2, y, B - .03);
    for (let k = 0; k < 4; k++) bit(bx(.28, .06, .02, 0), k % 2 ? '#f4f4f0' : '#c4161c', s * (.16 + k * .28), 1.22, B - .045);
    for (const x of [.98, .78]) lamp(new Cyl(.065, .065, .04, 12), '#ff2a1a', s * x, .98, B - .03, HALF); bit(bx(.08, .5, .08, .01), INK, s * .6, .72, B + .08);
  }
  bit(bx(.05, 3.2, .05, 0), INK, 0, 2.72, B - .02); for (const x of [-.3, 0, .3]) lamp(bx(.1, .05, .04, .01), '#ff2a1a', x, 4.47, B - .03);
  bit(bx(2.3, .1, .1, .01), '#c4161c', 0, .5, B + .06); for (const x of [-.8, 0, .8]) bit(bx(.4, .104, .104, .01), '#f4f4f0', x, .5, B + .06); // the bar that keeps cars out from under it

  // ----- wheels -----
  const axles = [9.12, 3.35, 2.1, B + 2.75, B + 1.5], spots = axles.flatMap(z => [-1, 1].map(s => [s * 1.02, RIG_WHEEL, z]));
  for (const z of axles) { bit(rod(.09, 1.9, 10), INK, 0, RIG_WHEEL, z, 0, 0, HALF); if (z !== 9.12) for (const s of [-1, 1]) bit(new Cyl(RIG_WHEEL * .98, RIG_WHEEL * .98, .27, 20), '#151515', s * .7, RIG_WHEEL, z, 0, 0, HALF); }
  // a parked rig's wheels go in with the rest: one draw less
  if (!lit) for (const [x, y, z] of spots) bits.push(at(wheelGeo().clone(), x, y, z, 0, x < 0 ? Math.PI : 0));
  const wheels = lit && new THREE.InstancedMesh(wheelGeo().clone(), toon('#fff', { vc: true }), spots.length); if (wheels) { turnWheels(wheels, spots, 0); wheels.computeBoundingSphere(); grp.add(wheels); }

  const vc = toon('#fff', { vc: true }), S = new THREE.Mesh(mergeGeometries(shell), vc); addOutline(S, .03); grp.add(S);
  const D = new THREE.Mesh(mergeGeometries(bits), vc); grp.add(D, new THREE.Mesh(mergeGeometries(shine), chrome()));
  const faces = [-1, 1].map(s => at(new THREE.PlaneGeometry(LT - .16, 3.34), s * 1.29, 2.74, zc, 0, s * HALF)); grp.add(new THREE.Mesh(mergeGeometries(faces), toon('#fff', { map: side })));
  grp.traverse(o => { if (o.isMesh && !o.userData.outline) { o.castShadow = o === S || o === wheels || o === D && !lit; o.receiveShadow = true; } }); // (the trim's shadow falls inside the body's)
  if (lit) grp.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.4, 3.4), vertexColors: true })));
  if (wheels) grp.userData.roll = a => turnWheels(wheels, spots, a);
  return grp;
}

// seams, rivets and road dirt over a trailer's painted side
export function trailerSkin(c, w, h, dirt = 1) {
  for (let x = 0, n = 26; x <= n; x++) { const X = x / n * w; c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(X, 0, 1.5, h); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(X + 1.5, 0, 1, h); c.fillStyle = 'rgba(0,0,0,.22)'; for (let y = 5; y < h; y += 11) c.fillRect(X - 3, y, 1.4, 1.4); }
  for (let x = 0; x < w; x += 44) { c.fillStyle = '#c4161c'; c.fillRect(x, h - 8, 22, 6); c.fillStyle = '#f6f6f2'; c.fillRect(x + 22, h - 8, 22, 6); } // reflective tape
  const g = c.createLinearGradient(0, h * .55, 0, h); g.addColorStop(0, 'rgba(120,84,54,0)'); g.addColorStop(1, `rgba(120,84,54,${.42 * dirt})`); c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 60 * dirt; i++) { const x = Math.random() * w, l = 20 + Math.random() * 80; c.fillStyle = `rgba(60,44,30,${Math.random() * .1})`; c.fillRect(x, 0, 1 + Math.random() * 3, l); } // streaks from the roof rail
}
