// Little helpers every level uses: painting signs, blocks you can crash into, ramps at any height, skies, fences.
import * as THREE from 'three';
import { Box, Cyl, Ball } from '../shape.js';
import * as CANNON from 'cannon-es';
import { toon, paint, addOutline } from '../kit.js';
import { surf } from './mats.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const rnd = (a, b) => a + Math.random() * (b - a);
export const pick = a => a[Math.floor(Math.random() * a.length)];
export function words(c, text, x, y, size, fill, stroke, font = 'Bungee, Impact, sans-serif', weight = 900) {
  c.font = `${weight} ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = size * .16; c.strokeStyle = stroke; c.strokeText(text, x, y); }
  c.fillStyle = fill; c.fillText(text, x, y);
}
export function grime(c, w, h, n = 400, a = .15) { for (let i = 0; i < n; i++) { c.fillStyle = `rgba(35,25,15,${Math.random() * a})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 6, 1 + Math.random() * 3); } }
export function speckle(c, w, h, n, cols, s = 2) { for (let i = 0; i < n; i++) { c.fillStyle = pick(cols); c.fillRect(Math.random() * w, Math.random() * h, s * Math.random() + .5, s * Math.random() + .5); } }
export function skyDome(top, mid, bot, stars = 0) {
  const t = paint(256, 512, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(.55, mid); gr.addColorStop(.75, bot); gr.addColorStop(1, bot); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < stars; i++) { const y = Math.random() * h * .5; c.fillStyle = `rgba(255,255,240,${Math.random() * .8 * (1 - y / h / .5)})`; c.fillRect(Math.random() * w, y, 1, 1); }
  });
  const m = new THREE.Mesh(new Ball(380, 32, 16), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false })); m.renderOrder = -1; return m;
}
// Building-sized walls that are only a flat colour get boards of that colour. The boards are sized in the geometry, not the
// texture, so every face of one colour still shares one material and the wall costs no extra draw.
const BOARDS = new Map();
function clad(geo, mats, w, h, d) {
  const list = Array.isArray(mats) ? [...mats] : null; if (!list) return mats; const uv = geo.attributes.uv;
  for (const gr of geo.groups) { const k = gr.materialIndex, m = list[k]; if (k === 2 || k === 3 || !m?.isMeshToonMaterial || m.map || m.vertexColors || m.transparent) continue;
    const c = m.color.getHexString(); if (!BOARDS.has(c)) { const b = toon('#fff', { map: surf('siding').map }); b.color.copy(m.color).multiplyScalar(1.45); BOARDS.set(c, b); } list[k] = BOARDS.get(c);
    const L = (k < 2 ? d : w) / 2.6, seen = new Set(); for (let i = gr.start; i < gr.start + gr.count; i++) { const v = geo.index ? geo.index.getX(i) : i; if (seen.has(v)) continue; seen.add(v); uv.setXY(v, uv.getX(v) * L, uv.getY(v) * h / 2.6); } }
  return list;
}
// A solid block: mesh + static collider. mats can be one material or the usual six-face array.
export function block(g, w, h, d, mats, x, y, z, yaw = 0, { outline = .04, shadow = true, solid = true } = {}) {
  const geo = new Box(w, h, d); if (h >= 2.6 && Math.max(w, d) >= 6) mats = clad(geo, mats, w, h, d);
  const m = new THREE.Mesh(geo, mats); m.position.set(x, y + h / 2, z); m.rotation.y = yaw;
  m.castShadow = shadow; m.receiveShadow = true; if (outline) addOutline(m, outline); g.add(m);
  if (solid) g.solid(m, [[w / 2, h / 2, d / 2]]); return m;
}
// A wedge you can drive up, starting at height y0: rises along local +z by h over len
// mat null: solid but not drawn (swell() draws a hump of the floor's own ground over it)
export function rampAt(g, x, y0, z, yaw, len, wid, h, mat, { sides = null, rails = null } = {}) {
  const ang = Math.atan2(h, len), L = Math.hypot(len, h), t = .5;
  const grp = new THREE.Group(); grp.position.set(x, y0, z); grp.rotation.y = yaw; g.add(grp);
  const m = mat ? new THREE.Mesh(new Box(wid, t, L), mat) : new THREE.Object3D(); if (mat) { m.castShadow = m.receiveShadow = true; addOutline(m, .03); }
  m.rotation.x = -ang; m.position.set(0, h / 2 - t / 2 * Math.cos(ang), 0); grp.add(m);
  if (sides) { // filled sides so it reads as a structure, not a floating plank
    const sh = new THREE.Shape(); sh.moveTo(-len / 2, 0); sh.lineTo(len / 2, 0); sh.lineTo(len / 2, h); sh.lineTo(-len / 2, 0);
    const geo = new THREE.ShapeGeometry(sh), sm2 = sides.clone(); sm2.side = THREE.DoubleSide;
    for (const s of [-1, 1]) { const sm = new THREE.Mesh(geo, sm2); sm.rotation.y = -Math.PI / 2; sm.position.x = s * (wid / 2 - .02); grp.add(sm); }
  }
  grp.updateMatrixWorld(true); const wp = m.getWorldPosition(new THREE.Vector3()), wq = m.getWorldQuaternion(new THREE.Quaternion());
  g.solid(null, [[wid / 2, t / 2, L / 2]], { pos: wp, quat: wq, userData: { ramp: true } }); g.wedge(grp, len, wid, h);
  if (rails) for (const s of [-1, 1]) { // kerbs along both edges so nobody drives off the side
    const r = new THREE.Mesh(new Box(.35, .7, L), rails); r.castShadow = true; addOutline(r, .03);
    r.rotation.x = -ang; r.position.set(s * (wid / 2 - .18), h / 2 + .3, 0); grp.add(r);
    grp.updateMatrixWorld(true); g.solid(null, [[.18, .35, L / 2]], { pos: r.getWorldPosition(new THREE.Vector3()), quat: r.getWorldQuaternion(new THREE.Quaternion()), userData: { ramp: true } });
  }
  return grp;
}
// Bodywork slides along this instead of gripping it (cannon's friction is far too strong on something you lean on)
export function slick(g) {
  if (!g.mats.slick) { g.mats.slick = new CANNON.Material('slick'); g.W.addContactMaterial(new CANNON.ContactMaterial(g.mats.chassis, g.mats.slick, { friction: .006, restitution: .05 })); }
  return g.mats.slick;
}
// The mouth of a railed ramp: the bottom `run` metres widen by `out` on each side, with the kerbs opening like a funnel, so a truck
// that comes in off-centre is guided on. (A straight kerb's blunt end stops it dead.) x, y0, z, yaw, len, wid and h are the ramp's own,
// built with rails: null; this adds its kerbs all the way up. left / right: which sides flare (false = straight from the foot).
export function rampMouth(g, x, y0, z, yaw, len, wid, h, { run = 12, out = 2.2, mat, side = mat, rails, left = true, right = true }) {
  const k = h / len, z0 = -len / 2, z1 = z0 + run, y1 = run * k, ang = Math.atan2(h, len), rot = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw), at = V(x, y0, z), world = p => p.applyQuaternion(rot).add(at);
  for (const [s, open] of [[-1, right], [1, left]]) { // seen going up, local +x is on the left
    const a = s * wid / 2, b = s * (wid / 2 + out), kerb = (from, to) => { // a rail from one point on the slope to another
      const d = to.clone().sub(from), L = d.length(), up = V(0, Math.cos(ang), -Math.sin(ang)), m = new THREE.Matrix4(), f = d.clone().normalize(), r = up.clone().cross(f).normalize(); m.makeBasis(r, f.clone().cross(r), f);
      const q = new THREE.Quaternion().setFromRotationMatrix(m).premultiply(rot), c = world(from.clone().add(to).multiplyScalar(.5).addScaledVector(up, .3)), me = new THREE.Mesh(new Box(.35, .7, L), rails); me.position.copy(c); me.quaternion.copy(q); me.castShadow = true; addOutline(me, .03); g.add(me);
      g.solid(null, [[.18, .6, L / 2, V(0, .25, 0)]], { pos: c, quat: q, material: slick(g), userData: { ramp: true } }); }; // a little taller than it looks and slippery, so nobody climbs it
    const edge = a - s * .18;
    if (!open) { kerb(V(edge, k * .8, z0 + .8), V(edge, h, len / 2)); continue; }
    kerb(V(edge, y1, z1), V(edge, h, len / 2)); kerb(V(b - s * .18, k * .8, z0 + .8), V(edge, y1, z1));
    const c = a - s * 2, m = [(b + c) / 2, y1 * .3, z0 + run * .6], v = [[c, 0, z0], [b, 0, z0], [a, 0, z1], [c, 0, z1], [a, y1, z1], [c, y1, z1]].map(p => p.map((q, i) => q - m[i])); // no three corners of a face in a line: cannon takes a face's normal from its first three
    g.convex(v, [[0, 1, 2, 3], [0, 1, 4, 5], [3, 2, 4, 5], [1, 2, 4], [0, 3, 5]], world(V(...m)), rot);
    const geo = new THREE.BufferGeometry(), P = s > 0 ? [a, 0, z0, a, y1, z1, b, 0, z0, b, 0, z0, a, y1, z1, a, 0, z1] : [a, 0, z0, b, 0, z0, a, y1, z1, b, 0, z0, a, 0, z1, a, y1, z1]; // the sliver of slope outside the ramp, and the wall under its edge
    const uv = []; for (let i = 0; i < 9; i += 3) uv.push(P[i] / 4, P[i + 2] / 4); for (let i = 9; i < 18; i += 3) uv.push(P[i + 2] / 4, P[i + 1] / 4);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.addGroup(0, 3, 0); geo.addGroup(3, 3, 1); geo.computeVertexNormals();
    const me = new THREE.Mesh(geo, [mat, side]); me.position.copy(at); me.quaternion.copy(rot); me.receiveShadow = true; g.add(me);
  }
}
// Off a high roof a truck has over a second to tip nose-first into the ground, and there it stops. Inside `zone` (x0, x1, z0, z1, y =
// the lowest height it works at) one that drove off is eased level as it falls, so it lands on its wheels and keeps rolling.
// One that's tumbling (a blast, a boosted flip) is left to it.
export function levelOut(g, zones) {
  const up = V(0, 1, 0), u = V(), ax = V(), w = V();
  (g.tickers || (g.tickers = [])).push(dt => {
    for (const t of g.trucks) {
      const b = t.body, p = b.position; if (t.dead || t.contacts || p.y < 2 || t.righting || t.time - (t.lastKnockT ?? -9) < 1 || !zones.some(q => p.x > q.x0 && p.x < q.x1 && p.z > q.z0 && p.z < q.z1 && p.y > q.y)) continue;
      u.copy(up).applyQuaternion(b.quaternion); w.set(b.angularVelocity.x, 0, b.angularVelocity.z); if (u.y < .3 || w.lengthSq() > 9) continue;
      ax.crossVectors(u, up).multiplyScalar(9).addScaledVector(w, -4.5); b.angularVelocity.x += ax.x * dt; b.angularVelocity.z += ax.z * dt;
      if (b.velocity.y < -15) b.velocity.y = -15; // and set down a little softer: a jump like that is worth doing twice
    }
  });
}
// A bank you can drive over from any side: a flat top (w x d, height h) with a launch slope `front` m long on local -z,
// a slope `back` m long on +z, and sloped ends `ends` m long, so there is no wall anywhere to pin a truck against.
// One convex solid, mesh and collider built from the same corners.
// soil: the level's flat floor mesh. The hump is then drawn as a rounded swell of that same ground, one skin with the floor
// (same material, texture running straight on, no outline), a few centimetres proud at the foot so there's no seam.
export function bank(g, x, z, yaw, { w, d, h, front, back, ends, mat, sideMat = mat, soil = null }) {
  const X = w / 2 + ends, v = [[-X, 0, -d / 2 - front], [X, 0, -d / 2 - front], [X, 0, d / 2 + back], [-X, 0, d / 2 + back],
    [-w / 2, h, -d / 2], [w / 2, h, -d / 2], [w / 2, h, d / 2], [-w / 2, h, d / 2]];
  const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]];
  g.convex(v, faces, V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw));
  if (soil) return swell(g, x, z, yaw, { w, d, h, front, back, ends, soil });
  const pos = [], geo = new THREE.BufferGeometry();
  faces.forEach((f, i) => { if (i === 0) return; const n0 = pos.length / 3; for (let k = 1; k < f.length - 1; k++) for (const j of [f[0], f[k], f[k + 1]]) pos.push(...v[j]); geo.addGroup(n0, pos.length / 3 - n0, i >= 4 ? 1 : 0); });
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(pos[i] / 4, pos[i + 2] / 4); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); // a textured one gets 4 m tiles, laid from above
  const m = new THREE.Mesh(geo, [mat, sideMat]); m.position.set(x, 0, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true;
  addOutline(m, .03); g.add(m); return m;
}
export function swell(g, x, z, yaw, { w, d, h, front, back, ends, soil }) {
  const X = w / 2 + ends + 1.2, Z0 = -d / 2 - front - 1.2, Z1 = d / 2 + back + 1.2, nx = 22, nz = 18, gp = soil.geometry.parameters, c = Math.cos(yaw), s = Math.sin(yaw);
  const pos = [], uv = [], idx = [], smin = (a, b, k) => { const t = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - t * t * k * .25; }, kr = Math.min(.35, h * .2);
  const at = (px, pz) => { const f = smin(smin((px + X - 1.2) / ends, (X - 1.2 - px) / ends, .25), smin((pz - Z0 - 1.2) / front, (Z1 - 1.2 - pz) / back, .25), .25) * h, up = smin(f, h, kr) + .03; // the hull's own planes, corners rounded off
    const e = up + .35; return e <= 0 ? -.04 : up > .2 ? up : Math.max(-.04, -.04 + .24 * Math.pow(Math.max(0, (up + .2) / .4), 1.6)); }; // and the foot running out into the floor
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const px = -X + 2 * X * i / nx, pz = Z0 + (Z1 - Z0) * j / nz, wx = x + px * c + pz * s, wz = z - px * s + pz * c, edge = i === 0 || j === 0 || i === nx || j === nz;
    pos.push(wx, edge ? -.05 : at(px, pz), wz); uv.push((wx - soil.position.x) / gp.width + .5, -(wz - soil.position.z) / gp.height + .5);
    if (i && j) { const a = j * (nx + 1) + i, b = a - 1, e = a - nx - 1, f = e - 1; idx.push(f, b, e, b, a, e); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, soil.material); m.receiveShadow = m.castShadow = true; g.add(m); return m;
}
// Something low that stays put and that you roll over: a rock, a fallen log. Only the wheels feel it (they climb the
// slope and the truck hops over it like a speed bump); the chassis passes above it, so there is nothing for a bumper to
// ride up on and no way to end up perched with the wheels in the air. Keep h to .5 or less (that's the room under a
// truck) and sink or flatten the model to match. A dome of radius r, or with `len` a ridge that long on local x.
export const BUMP = 64; // its own collision group: bots, cameras and shots ignore it, loose junk still lands on it
export function bump(g, x, z, { r, h, len = 0, yaw = 0, mat = 'stone' }) {
  let b;
  if (len) {
    const X = len / 2, Z = r, T = .16, v = [[-X - r, 0, -Z], [X + r, 0, -Z], [X + r, 0, Z], [-X - r, 0, Z], [-X, h, -T], [X, h, -T], [X, h, T], [-X, h, T]];
    b = g.convex(v, [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]], V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), yaw));
  } else {
    const R = (r * r + h * h) / (2 * h); // the cap of a big buried ball
    b = new CANNON.Body({ mass: 0, material: g.mats.ground }); b.addShape(new CANNON.Sphere(R)); b.position.set(x, h - R, z); g.W.addBody(b);
  }
  b.collisionFilterGroup = BUMP; b.collisionFilterMask = ~4; b.userData = { mat, bump: true }; return b;
}
// Paint a building face: brick or block, rows of windows (some lit), optional sign band.
export function facade(wm, hm, { floors = 2, base = '#9a5a44', mortar = 'rgba(40,20,15,.35)', block = false, win = true, lit = .35, trim = '#e8e0cc', sign = null, signCol = '#c4161c', banner = null, door = null, ppm = 24 } = {}) {
  const w = Math.min(2048, Math.round(wm * ppm)), h = Math.min(1024, Math.round(hm * ppm)), sx = w / wm, sy = h / hm;
  return paint(w, h, (c) => {
    c.fillStyle = base; c.fillRect(0, 0, w, h);
    if (block) { c.strokeStyle = mortar; c.lineWidth = 1; for (let y = 0; y < h; y += sy * .4) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); for (let x = (y / (sy * .4)) % 2 ? 0 : sx * .4; x < w; x += sx * .8) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + sy * .4); c.stroke(); } } }
    else { c.fillStyle = mortar; for (let y = 0; y < h; y += sy * .2) { c.fillRect(0, y, w, 1); for (let x = ((y / (sy * .2)) % 2) * sx * .25; x < w; x += sx * .5) c.fillRect(x, y, 1, sy * .2); } speckle(c, w, h, w * h / 60, ['rgba(255,255,255,.05)', 'rgba(0,0,0,.08)'], 3); }
    const fh = hm / floors;
    if (win) for (let f = 0; f < floors; f++) {
      const y0 = h - (f + 1) * fh * sy + fh * sy * .28, wh = fh * sy * .45;
      c.fillStyle = trim; c.fillRect(0, y0 + wh + 4, w, sy * .12); // sill band
      for (let x = sx * 1.2; x < w - sx * 2; x += sx * 3.2) {
        if (door && f === 0 && Math.abs(x / sx - door) < 3) continue;
        const L = Math.random() < lit; c.fillStyle = trim; c.fillRect(x - 3, y0 - 3, sx * 2.2 + 6, wh + 6);
        const gr = c.createLinearGradient(0, y0, 0, y0 + wh); gr.addColorStop(0, L ? '#ffe7a8' : '#2a3a4a'); gr.addColorStop(1, L ? '#f0b860' : '#1a2430'); c.fillStyle = gr; c.fillRect(x, y0, sx * 2.2, wh);
        c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x + sx * 1.1 - 1, y0, 2, wh); c.fillRect(x, y0 + wh * .45, sx * 2.2, 2);
        if (L && Math.random() < .3) { c.fillStyle = 'rgba(60,40,30,.6)'; c.fillRect(x + sx * .3, y0 + wh * .55, sx * .5, wh * .45); } // someone's in there
        if (!L && Math.random() < .25) { c.fillStyle = pick(['#ffd84a', '#ff4fa3', '#57e08a', '#7fd6ff']); c.fillRect(x + sx * .2, y0 + wh * .2, sx * .5, sx * .5); } // art taped to the glass
      }
    }
    if (door) { const dx = door * sx; c.fillStyle = '#2a2420'; c.fillRect(dx - sx * 2, h - fh * sy * .8, sx * 4, fh * sy * .8); c.fillStyle = '#5a6a78'; c.fillRect(dx - sx * 1.8, h - fh * sy * .75, sx * 1.7, fh * sy * .72); c.fillRect(dx + sx * .1, h - fh * sy * .75, sx * 1.7, fh * sy * .72); c.fillStyle = trim; c.fillRect(dx - sx * 2.4, h - fh * sy * .86, sx * 4.8, sy * .2); }
    if (sign) { c.fillStyle = 'rgba(0,0,0,.25)'; words(c, sign, w / 2 + 4, sy * .9 + 4, sy * 1.1, 'rgba(0,0,0,.3)'); words(c, sign, w / 2, sy * .9, sy * 1.1, signCol, '#fff'); }
    if (banner) { const [txt, col] = banner, bx = w * .15, bw = sx * 3; for (let k = 0; k < 2; k++) { const x = k ? w - bx - bw : bx; c.fillStyle = col; c.fillRect(x, sy * 1.8, bw, h * .5); c.save(); c.translate(x + bw / 2, sy * 1.8 + h * .25); c.rotate(-Math.PI / 2); words(c, txt, 0, 0, bw * .55, '#fff'); c.restore(); } }
    grime(c, w, h, w * h / 300, .12);
  });
}
// Chain-link is drawn blended, not cut out: the wires are thinner than a pixel past a few metres, and an alpha cut-out
// turns them into a dotted, swimming moire. Blended, the mipmaps fade the mesh into an even grey haze like a real fence.
export const fenceMat = (map, color) => new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
// Simple chain-link fence along the level's bounds
export function boundsFence(g, B, col = '#bbb', skip = []) {
  const fenceT = paint(128, 128, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = 'rgba(190,190,195,.9)'; c.lineWidth = 2; for (let i = -h; i < w; i += 12) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke(); c.beginPath(); c.moveTo(i + h, 0); c.lineTo(i, h); c.stroke(); } });
  fenceT.wrapS = THREE.RepeatWrapping; const postM = toon('#777');
  for (const [side, [w, x, z, ry]] of [[2 * B.x + 8, 0, -B.z - 4, 0], [2 * B.x + 8, 0, B.z + 4, 0], [2 * B.z + 8, -B.x - 4, 0, Math.PI / 2], [2 * B.z + 8, B.x + 4, 0, Math.PI / 2]].entries()) {
    if (skip.includes(side)) continue;
    const t = fenceT.clone(); t.repeat.set(w / 3, 1); t.needsUpdate = true;
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, 3.2), fenceMat(t, col)); f.position.set(x, 1.6, z); f.rotation.y = ry; g.add(f);
    for (let k = 0; k <= w / 6; k++) { const p = new THREE.Mesh(new Cyl(.06, .06, 3.6, 6), postM); const d = -w / 2 + k * 6; p.position.set(x + (ry ? 0 : d), 1.8, z + (ry ? d : 0)); g.add(p); }
  }
}
export function groundPlane(g, size, tex, repeat, color = '#fff') {
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, repeat);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), toon(color, { map: tex })); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.userData.ground = true; g.add(m); return m;
}
// A flat painted decal on the ground (lot lines, track lanes, logos)
export function decal(g, w, d, tex, x, z, yaw = 0, y = .02, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: tex, transparent: !!opts.transparent, alphaTest: opts.transparent ? .05 : 0, depthWrite: !opts.transparent, gradientMap: null, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.set(-Math.PI / 2, 0, yaw); m.position.set(x, y, z); m.receiveShadow = true; g.add(m); return m;
}
// A sun or moon light that follows the player so shadows stay sharp wherever you drive
export function keyLight(g, color, intensity, dir, span = 45) {
  const L = (g.sun = new THREE.DirectionalLight(color, intensity)); L.castShadow = true; g.sunDir = dir.clone().normalize();
  Object.assign(L.shadow.camera, { left: -span, right: span, top: span, bottom: -span, far: 220 }); L.shadow.mapSize.set(2048, 2048); L.shadow.bias = -.0004; L.shadow.normalBias = .03;
  g.add(L); g.add(L.target); return L;
}
export function followLight(g) { const p = g.truck.body.position, d = g.sunDir; g.sun.position.set(p.x + d.x * 70, d.y * 70, p.z + d.z * 70); g.sun.target.position.set(p.x, 0, p.z); }

// ---------- terrain ----------
// Rolling ground: one visual mesh and one physics heightfield sampled from the same height function h(x, z).
// Sets g.heightAt(x, z) (fast bilinear lookup) for spawns, pickups, the camera and particles.
export function terrain(g, { x0, x1, z0, z1, es = 4, h, map, color = '#fff', steep = null }) {
  const nx = Math.round((x1 - x0) / es), nz = Math.round((z1 - z0) / es), grid = new Float32Array((nx + 1) * (nz + 1));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) grid[i * (nz + 1) + j] = Math.max(.02, h(x0 + i * es, z0 + j * es));
  const at = (x, z) => {
    const fx = THREE.MathUtils.clamp((x - x0) / es, 0, nx - 1e-4), fz = THREE.MathUtils.clamp((z - z0) / es, 0, nz - 1e-4), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = grid[i * (nz + 1) + j], b = grid[(i + 1) * (nz + 1) + j], c = grid[i * (nz + 1) + j + 1], d = grid[(i + 1) * (nz + 1) + j + 1];
    return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
  };
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = geo.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, at(p.getX(k), p.getZ(k)));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, toon(color, { map })); mesh.receiveShadow = true; mesh.userData.ground = true; if (steep) mesh.material.userData.groundExtra = steep; g.add(mesh);
  // physics: Heightfield data[i][j] at local (i*es, j*es); the body is turned so local +z is up and local +y is world -z
  const data = []; for (let i = 0; i <= nx; i++) { const col = []; for (let j = 0; j <= nz; j++) col.push(grid[i * (nz + 1) + (nz - j)]); data.push(col); }
  const hf = new CANNON.Heightfield(data, { elementSize: es });
  const body = new CANNON.Body({ mass: 0, material: g.mats.ground }); body.addShape(hf);
  body.quaternion.setFromEuler(-Math.PI / 2, 0, 0); body.position.set(x0, 0, z1); body.collisionFilterGroup = 16; body.userData = { isFloor: true }; // 16: terrain (see Truck.update, Game.settleDebris)
  g.W.addBody(body); g.heightAt = at; g.fx.heightAt = at; g.terrainBody = body;
  g.terrain = { grid, nx, nz, es, x0, z0, z1, mesh, hf, body, at }; // mud.js dents it where a bog sits
  return { mesh, body, at };
}
// Steep ground on a terrain level: rock in tilted beds with runnels down it, ferns and moss on the ledges, in place of the
// flat floor picture stretched up the hill. Shader only (detail.js groundExtra), and only the steep pixels pay for it.
export const slopes = (key, rock, moss) => { const c = h => { const q = new THREE.Color(h); return `vec3(${q.r.toFixed(3)}, ${q.g.toFixed(3)}, ${q.b.toFixed(3)})`; }; return { key: 'slope-' + key, frag: `
        if (gUp < 0.97) { float sP = vGrainW.x * 0.8 + vGrainW.y * 0.6;
          float sB = texture2D(grainMap, vec2(sP * 0.004, vGrainY * 0.045 + sP * 0.006)).r - 0.5, sV = texture2D(grainMap, vec2(sP * 0.05, vGrainY * 0.009)).r - 0.5, sM = texture2D(grainMap, vGrainW * 0.017 + 0.6).r - 0.5;
          vec3 sR = ${c(rock)} * max(0.35, 1.0 + sB * 2.2 + sV * 1.8 + (gA - 0.5) * 0.7), sG = ${c(moss)} * max(0.4, 1.0 + (gA - 0.5) * 1.6 + (gC - 0.5) * 0.9 + sM);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(sR, sG, smoothstep(-0.08, 0.1, sM + sB * 0.9 + (gA - 0.5) * 0.35)), (1.0 - gUp) * 0.92); }` }; };
// Build things, then sit everything that was just added on the ground
export function onGround(g, fn) {
  const S = g.S, n0 = S.children.length, b0 = g.W.bodies.length; fn();
  const h = g.heightAt;
  for (const b of g.W.bodies.slice(b0)) if (b !== g.terrainBody) b.position.y += h(b.position.x, b.position.z);
  for (const o of S.children.slice(n0)) o.position.y += h(o.position.x, o.position.z);
}

// ---------- ground wear ----------
// Fine speckle tiles well up close but reads as one flat colour from across the lot. This lays one big
// transparent sheet over the floor with the large-scale story: patches of darker and lighter ground,
// donuts and tire tracks, oil stains, cracks (hard surfaces) or drifts (sand, snow). One draw call.
export function wear(g, w, d, { x = 0, z = 0, y = .01, dark = '#000', light = '#fff', patches = 70, tracks = 26, stains = 22, cracks = 0, drifts = 0, strength = 1, res = 1024, extra = null } = {}) {
  if (g.gq > .5) { g.siteWear = { dark, light, patches, tracks, stains, cracks, drifts, strength, extra }; return null; } // Medium and High: part of the ground's own shading (sitemap.js), not another layer to draw
  const R = Math.random, ppm = res / Math.max(w, d); // pixels per metre
  const tex = paint(res, Math.round(res * d / Math.max(w, d)), (c, W, H) => {
    c.clearRect(0, 0, W, H);
    const blob = (x, y, r, col, a) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, col); gr.addColorStop(1, 'transparent'); c.globalAlpha = a * strength; c.fillStyle = gr; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
    for (let i = 0; i < patches; i++) blob(R() * W, R() * H, (4 + R() * 18) * ppm, R() < .6 ? dark : light, .1 + R() * .16);
    // drifts: long soft streaks all leaning the same way (wind)
    c.save(); c.rotate(-.35);
    for (let i = 0; i < drifts; i++) { const x = R() * W * 1.3 - W * .15, y = R() * H * 1.3, l = (10 + R() * 30) * ppm, t = (1 + R() * 3) * ppm, gr = c.createLinearGradient(0, y - t, 0, y + t); gr.addColorStop(0, 'transparent'); gr.addColorStop(.5, light); gr.addColorStop(1, 'transparent'); c.globalAlpha = (.18 + R() * .2) * strength; c.fillStyle = gr; c.fillRect(x, y - t, l, t * 2); }
    c.restore();
    // tire tracks: two parallel ruts, sweeping arcs and the odd donut
    c.lineCap = 'round';
    for (let i = 0; i < tracks; i++) {
      const donut = R() < .25, cx = R() * W, cy = R() * H, rad = (donut ? 3 + R() * 3 : 14 + R() * 40) * ppm, a0 = R() * 6.3, sweep = donut ? 5 + R() * 4 : .6 + R() * 1.4, gap = 1.7 * ppm;
      c.globalAlpha = (.14 + R() * .14) * strength; c.strokeStyle = dark; c.lineWidth = Math.max(1, .32 * ppm);
      for (const off of [-gap / 2, gap / 2]) { c.beginPath(); c.arc(cx, cy, rad + off, a0, a0 + sweep); c.stroke(); }
    }
    // oil stains: a dark heart with a ragged edge
    for (let i = 0; i < stains; i++) {
      const x = R() * W, y = R() * H, r = (.6 + R() * 1.8) * ppm;
      c.globalAlpha = (.3 + R() * .25) * strength; c.fillStyle = dark; c.beginPath();
      for (let k = 0; k <= 12; k++) { const t = k / 12 * Math.PI * 2, rr = r * (.7 + R() * .5); c.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr * .8); }
      c.fill(); blob(x, y, r * 2.2, dark, .2);
    }
    // cracks: branching hairlines
    c.lineWidth = Math.max(1, .06 * ppm);
    for (let i = 0; i < cracks; i++) {
      let x = R() * W, y = R() * H, a = R() * 6.3; c.globalAlpha = (.35 + R() * .25) * strength; c.strokeStyle = dark; c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 8 + R() * 10; k++) { a += (R() - .5) * 1.1; x += Math.cos(a) * ppm * (.6 + R()); y += Math.sin(a) * ppm * (.6 + R()); c.lineTo(x, y); if (R() < .15) { c.moveTo(x, y); a += (R() < .5 ? 1 : -1) * .9; } }
      c.stroke();
    }
    c.globalAlpha = 1;
  });
  tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshToonMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; m.renderOrder = -1; g.add(m); return m;
}
