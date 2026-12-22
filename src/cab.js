// First-person cab view: you sit behind your own windshield. Toggled per player (D-pad right, V on the keyboard).
//
// Every truck already has a part named 'windshield' (vkit.windshield or its own, El Jefe's), so the seat is found
// from the glass: a little behind it, at its height, shifted toward the driver's side (+x is the driver's left).
// Your own truck's meshes that would sit between your eye and the glass (the cab box seen from inside, ink hulls
// round you, the dark glass pane itself) are moved off the layer your camera draws, so the other players in split
// screen still see your whole truck. Drawn only for you: a cab interior (dash, pillars, header, wheel, gauges,
// mirror with fuzzy dice), wipers, and a glass layer that cracks a little more with every bit of damage you take.
//
// Layers: camera k draws layer 0 plus CAB + k. A mesh hidden from player k gets every CAB layer but CAB + k (and
// no 0), so the other cameras still draw it. The cockpit for player k lives on CAB + k only. Shadow cameras get
// every CAB layer, so a hidden cab still throws its shadow.
import * as THREE from 'three';
import { Box, Cyl } from './shape.js';
import { toon } from './kit.js';
import { BATCH_LAYER } from './truckbatch.js';
import { gooPane } from './goo.js';

export const CAB = 20;
const SWEEP = 2.35; // how far the wipers swing, radians
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rigs = [];          // per player: the cockpit built round their current truck
export const cabOn = [false, false, false, false]; // per player: in the cab?

export function cabLayers(cams) { cams.forEach((c, k) => c.layers.enable(CAB + k)); }
export function cabShadowLayers(scene) { scene.traverse(o => { if (o.isLight && o.shadow?.camera) for (let k = 0; k < 4; k++) o.shadow.camera.layers.enable(CAB + k); }); }

// ---------- where the glass is ----------
function glassOf(t) {
  const root = t.m.root, panes = t.parts.filter(p => /^windshield/.test(p.name)); if (!panes.length) return null;
  const box = new THREE.Box3(), tmp = new THREE.Box3(); let tilt = 0;
  root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert();
  for (const p of panes) {
    const glass = p.mesh || (p.mesh = p.root.children.find(o => o.isMesh)); if (!glass) continue;
    tilt = glass.rotation.x; glass.geometry.computeBoundingBox();
    const g = glass.geometry.boundingBox, c = p.base.clone(), w = g.max.x - g.min.x, h = g.max.y - g.min.y;
    tmp.setFromCenterAndSize(c, V(w, h, .01)); box.union(tmp);
  }
  if (box.isEmpty()) return null;
  const c = box.getCenter(V(0, 0, 0)), s = box.getSize(V(0, 0, 0));
  return { c, w: s.x, h: s.y, tilt, panes, two: panes.length > 1, inv };
}

// The seat, and the glass you look through. Sized by what you can see, not by the truck: at the real size the
// pillars, roof and dash ate half the screen (a player: "could hardly see anything", 2026-12-22). So you sit high and close,
// and the opening is laid out in angles from the eye: road from VIEW.down below level, sky to VIEW.up, the
// driver's pillar just inside a 16:9 screen and the far one just outside it.
const VIEW = { dist: .85, up: 31, down: 30, near: 49, far: 57, fov: 76 }, tan = d => Math.tan(d * Math.PI / 180);
function seatOf(real) {
  const tilt = Math.max(-.5, Math.min(0, real.tilt)), d = VIEW.dist, cosT = Math.cos(tilt), sinT = Math.sin(-tilt);
  const foot = real.c.z + Math.sin(-real.tilt) * real.h / 2; // the bottom edge of the real glass
  const eye = V(real.c.x + real.w * .14, real.c.y + real.h * .3 + .08, foot - d);
  const h = (tan(VIEW.up) + tan(VIEW.down)) * d / (cosT + tan(VIEW.up) * sinT); // up the leaning glass from the dash line to the header line
  const l = tan(VIEW.near) * d, r = tan(VIEW.far) * d;
  const c = V(eye.x + (l - r) / 2, eye.y - tan(VIEW.down) * d + cosT * h / 2, foot - sinT * h / 2);
  return { eye, foot, G: { ...real, c, w: l + r, h, tilt } };
}

// ---------- the cracks ----------
// Twelve ways glass breaks, mildest first. Each stage of damage adds the next one somewhere new on the glass.
// All in canvas pixels; s is a size scale (about the glass height).
function line(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke(); }
function ink(g, pts, w = 1) { // a crack: a dark hairline with a bright edge where it catches the light
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = 'rgba(18,24,30,.6)'; g.lineWidth = 3 * w; line(g, pts);
  g.strokeStyle = 'rgba(244,250,255,.95)'; g.lineWidth = 1.4 * w; line(g, pts.map(([x, y]) => [x + .7, y - .7]));
}
function jag(r, x, y, a, len, steps, wob = .5) { const pts = [[x, y]]; for (let i = 0; i < steps; i++) { a += (r() - .5) * wob; x += Math.cos(a) * len / steps; y += Math.sin(a) * len / steps; pts.push([x, y]); } return pts; }
function rays(g, r, x, y, n, l0, l1, w = 1) { const ends = []; for (let i = 0; i < n; i++) { const a = (i + r() * .7) / n * 6.283, p = jag(r, x, y, a, l0 + r() * (l1 - l0), 5 + (r() * 4 | 0), .35); ink(g, p, w); ends.push(p); } return ends; }
function crater(g, x, y, R) { // crushed glass at the point of impact: milky, with a hard dark rim
  const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(235,240,245,.9)'); q.addColorStop(.6, 'rgba(210,220,228,.55)'); q.addColorStop(1, 'rgba(210,220,228,0)');
  g.fillStyle = q; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill();
  g.strokeStyle = 'rgba(20,26,32,.6)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, R * .45, 0, 6.283); g.stroke();
}
const CRACKS = [
  // 1 stone chip: a pit and a few short legs
  (g, r, x, y, s) => { crater(g, x, y, s * .03); rays(g, r, x, y, 5 + (r() * 3 | 0), s * .03, s * .09, .8); },
  // 2 bullseye: a cone knocked out of the outer layer, rings round it
  (g, r, x, y, s) => { crater(g, x, y, s * .09); for (const k of [.06, .1]) ink(g, Array.from({ length: 17 }, (_, i) => { const a = i / 16 * 6.283; return [x + Math.cos(a) * s * k * (.9 + r() * .2), y + Math.sin(a) * s * k * (.9 + r() * .2)]; }), .8); },
  // 3 star break: long legs out of a small pit
  (g, r, x, y, s) => { crater(g, x, y, s * .04); rays(g, r, x, y, 7 + (r() * 5 | 0), s * .12, s * .32); },
  // 4 stress crack: one long wandering line off the edge of the glass, with a few twigs
  (g, r, x, y, s, W, H) => { const fromL = x < W / 2, p = jag(r, fromL ? 0 : W, y, fromL ? -.1 + r() * .2 : Math.PI + r() * .2 - .1, W * (.45 + r() * .3), 26, .45); ink(g, p, 1.1);
    for (let i = 0; i < 4; i++) { const q = p[4 + (r() * (p.length - 6) | 0)]; ink(g, jag(r, q[0], q[1], r() * 6.28, s * (.05 + r() * .12), 5, .6), .8); } },
  // 5 combination break: bullseye with a star round it
  (g, r, x, y, s) => { crater(g, x, y, s * .1); rays(g, r, x, y, 9 + (r() * 4 | 0), s * .14, s * .4); },
  // 6 edge crack: out of a corner in a fan
  (g, r, x, y, s, W, H) => { const cx = r() < .5 ? 0 : W, cy = r() < .5 ? 0 : H, a0 = Math.atan2(H / 2 - cy, W / 2 - cx);
    for (let i = 0; i < 3; i++) { const p = jag(r, cx, cy, a0 + (r() - .5) * .9, s * (.5 + r() * .5), 18, .4); ink(g, p, 1.1); const q = p[6 + (r() * 8 | 0)]; ink(g, jag(r, q[0], q[1], a0 + (r() - .5) * 2, s * .2, 7, .5), .8); } },
  // 7 floater: a crack in the middle that doesn't reach anything
  (g, r, x, y, s) => { const a = (r() - .5) * .8; ink(g, jag(r, x - Math.cos(a) * s * .4, y - Math.sin(a) * s * .4, a, s * .8, 20, .5)); },
  // 8 half moon: an arc with the inside crazed
  (g, r, x, y, s) => { const a0 = r() * 6.28, R = s * .14, arc = Array.from({ length: 13 }, (_, i) => { const a = a0 + i / 12 * Math.PI; return [x + Math.cos(a) * R, y + Math.sin(a) * R]; }); ink(g, arc, 1.2); crater(g, x, y, s * .05);
    for (let i = 0; i < 6; i++) { const a = a0 + (i + .5) / 6 * Math.PI; ink(g, jag(r, x, y, a, R, 4, .3), .7); } },
  // 9 spiderweb: legs, and rings of short sagging links between them
  (g, r, x, y, s) => { crater(g, x, y, s * .08); const legs = rays(g, r, x, y, 12 + (r() * 5 | 0), s * .35, s * .55);
    for (let ring = 1; ring <= 4; ring++) for (let i = 0; i < legs.length; i++) { const A = legs[i], B = legs[(i + 1) % legs.length], ia = Math.min(A.length - 1, ring * 2 - (r() < .5 ? 1 : 0)), ib = Math.min(B.length - 1, ring * 2 - (r() < .5 ? 1 : 0)); if (r() < .2) continue;
      const a = A[ia], b = B[ib], m = [(a[0] + b[0]) / 2 + (x - (a[0] + b[0]) / 2) * .12, (a[1] + b[1]) / 2 + (y - (a[1] + b[1]) / 2) * .12]; ink(g, [a, m, b], .75); } },
  // 10 sandblast: a spray of pits from gravel and shrapnel
  (g, r, x, y, s) => { for (let i = 0; i < 22; i++) { const a = r() * 6.28, d = s * .35 * Math.sqrt(r()), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; crater(g, px, py, s * (.008 + r() * .018)); if (r() < .5) rays(g, r, px, py, 3, s * .01, s * .04, .6); } },
  // 11 crush zone: the glass gone milky and crazed in a patch, held together by the laminate
  (g, r, x, y, s) => { const R = s * .3, q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(225,232,238,.65)'); q.addColorStop(1, 'rgba(225,232,238,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fill();
    for (let i = 0; i < 70; i++) { const a = r() * 6.28, d = R * Math.sqrt(r()), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d; ink(g, jag(r, px, py, r() * 6.28, s * (.03 + r() * .05), 3, 1.2), .6); }
    rays(g, r, x, y, 8, s * .3, s * .6); },
  // 12 punched through: a hole you can see the road through, the laminate torn round it
  (g, r, x, y, s) => { CRACKS[10](g, r, x, y, s); const R = s * .09, pts = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 6.283; return [x + Math.cos(a) * R * (.6 + r() * .6), y + Math.sin(a) * R * (.6 + r() * .6)]; });
    g.save(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(...pts[0]); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.fill(); g.restore();
    g.strokeStyle = 'rgba(30,34,38,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(...pts[0]); pts.forEach(p => g.lineTo(...p)); g.closePath(); g.stroke(); },
];
export const CRACK_KINDS = CRACKS.length;

function seeded(seed) { let s = (Math.floor(seed * 9973) % 2147483647) || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

// the glass layer: faint dust and wiper arcs, a permit sticker, then cracks as the truck takes damage
function glassLayer(G, char, seed) {
  const W = 1024, H = Math.max(192, Math.min(512, Math.round(W * G.h / G.w)));
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const L = { c, g, tex, W, H, stage: 0, seed, spots: [], r: seeded(seed) };
  L.clean = () => {
    g.clearRect(0, 0, W, H);
    const d = g.createLinearGradient(0, H, 0, H * .55); d.addColorStop(0, 'rgba(120,105,80,.22)'); d.addColorStop(1, 'rgba(120,105,80,0)'); g.fillStyle = d; g.fillRect(0, 0, W, H); // road film along the bottom
    g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.75)'; // where the wipers keep it clean
    for (const wp of wipersOf(G)) { const px = (.5 - wp.x / G.w) * W, py = H; g.beginPath(); g.moveTo(px, py); g.ellipse(px, py, wp.len / G.w * W, wp.len / G.h * H, 0, -SWEEP, 0); g.closePath(); g.fill(); }
    g.restore();
    // the county's vendor permit, low in the driver's-side corner
    const sw = Math.min(W * .06, H * .3), sx = sw * .35, sy = H - sw * 1.15;
    g.fillStyle = 'rgba(250,246,230,.92)'; g.fillRect(sx, sy, sw, sw * .8); g.fillStyle = char.color || '#c33'; g.fillRect(sx, sy, sw, sw * .2);
    g.fillStyle = '#222'; g.font = `900 ${sw * .13}px Rubik, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('MOBILE FOOD', sx + sw / 2, sy + sw * .33); g.fillText('VENDOR', sx + sw / 2, sy + sw * .46);
    g.font = `700 ${sw * .1}px Rubik, Arial, sans-serif`; g.fillText(`PERMIT ${1000 + (seed * 7919 % 8999 | 0)}`, sx + sw / 2, sy + sw * .6);
    g.font = `900 ${sw * .16}px Rubik, Arial, sans-serif`; g.fillStyle = char.color || '#c33'; g.fillText('2026', sx + sw / 2, sy + sw * .72);
    tex.needsUpdate = true;
  };
  // up to stage n: one more break per stage, mildest first, each somewhere new (keeping clear of the others)
  L.to = n => {
    n = Math.min(CRACKS.length, n); if (n <= L.stage) return false;
    for (; L.stage < n; L.stage++) {
      const r = L.r; let x = 0, y = 0;
      for (let tries = 0; tries < 12; tries++) { x = W * (.12 + r() * .76); y = H * (.15 + r() * .7); if (L.spots.every(([a, b]) => Math.hypot(a - x, b - y) > H * .45)) break; }
      L.spots.push([x, y]); CRACKS[L.stage](g, r, x, y, H * 1.1, W, H);
    }
    tex.needsUpdate = true; return true;
  };
  L.shatter = () => { // gone: only a ragged rim left in the frame, crazed white
    if (L.gone) return; L.gone = true; const r = L.r;
    g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(220,228,235,.7)';
    g.beginPath(); g.rect(0, 0, W, H);
    const n = 40, pts = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, rx = W * (.42 + r() * .07), ry = H * (.36 + r() * .1); return [W / 2 + Math.cos(a) * rx, H / 2 + Math.sin(a) * ry]; });
    g.moveTo(...pts[0]); for (let i = n - 1; i >= 0; i--) g.lineTo(...pts[i]); g.closePath(); g.fill('evenodd');
    for (let i = 0; i < 60; i++) { const p = pts[r() * n | 0]; ink(g, jag(r, p[0], p[1], Math.atan2(p[1] - H / 2, p[0] - W / 2), H * (.05 + r() * .12), 4, .8), .7); }
    tex.needsUpdate = true;
  };
  L.clean(); return L;
}

// where the wipers sit, in glass coordinates (x across, metres from the middle; they pivot on the bottom edge)
function wipersOf(G) {
  const h = G.h;
  if (G.two) return G.panes.map(p => { const pw = G.w / 2; return { x: p.base.x - G.c.x + pw * .22, len: Math.min(h * .92, pw * .55) }; });
  return [{ x: G.w * .18, len: Math.min(h * .92, G.w * .42) }, { x: -G.w * .25, len: Math.min(h * .92, G.w * .42) }];
}

// The pane, thinner in front of the driver: cracks and dust stay bold round the edges but never hide the road.
function paneGeo(w, h, off = 0) {
  const g = new THREE.PlaneGeometry(w, h, 16, 8), p = g.attributes.position, a = new Float32Array(p.count * 4).fill(1);
  for (let i = 0; i < p.count; i++) { const d = Math.hypot((p.getX(i) - off) / (w * .38), (p.getY(i) + h * .06) / (h * .42)); a[i * 4 + 3] = .32 + .68 * THREE.MathUtils.smoothstep(d, .35, 1.15); } // the pane is turned to face you, so its x runs the other way
  g.setAttribute('color', new THREE.BufferAttribute(a, 4)); return g;
}

// ---------- the cockpit ----------
function build(t, k, char) {
  const real = glassOf(t); if (!real) return null;
  const { eye, foot, G } = seatOf(real), root = t.m.root, back = G.c.z - eye.z;
  const grp = new THREE.Group(); grp.name = 'cab' + k; grp.matrixAutoUpdate = false;
  const L = CAB + k, add = (m, parent = grp) => { parent.add(m); return m; };
  const trim = toon(char.trim || '#2b2724'), body = toon(char.color || '#888'), dash = toon('#2a2622'), black = toon('#141414');
  // the glass frame: everything on the glass lives in its plane
  const frame = add(new THREE.Group()); frame.position.copy(G.c); frame.rotation.x = G.tilt;
  const fw = G.w / 2, fh = G.h / 2, pw = .045;
  for (const s of [-1, 1]) { const p = add(new THREE.Mesh(new Box(pw, G.h + pw * 2, .08), body), frame); p.position.set(s * (fw + pw * .35), 0, -.05); } // A-pillars
  add(new THREE.Mesh(new Box(G.w + pw * 2.6, pw * 1.3, .1), body), frame).position.set(0, fh + pw * .5, -.05); // header
  if (G.two) add(new THREE.Mesh(new Box(.025, G.h, .04), body), frame).position.set(real.c.x - G.c.x, 0, -.02); // split windshield's middle bar
  // the glass layer: dust, sticker, cracks
  const glass = glassLayer(G, char, (t.seed ||= Math.random() * 1e6));
  const pane = add(new THREE.Mesh(paneGeo(G.w, G.h, G.c.x - eye.x), new THREE.MeshBasicMaterial({ map: glass.tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: true })), frame);
  pane.position.z = -.03; pane.rotation.y = Math.PI; pane.renderOrder = 5;
  // food stuck to the outside of the glass (goo.js): what lies on the truck's real windshield, stretched over this opening
  const gp = paneGeo(G.w, G.h, eye.x - G.c.x), gpos = gp.attributes.position, onF = new Float32Array(gpos.count * 3); // (not turned round: its x is the truck's)
  const goo = add(new THREE.Mesh(gp, gooPane()), frame); goo.position.z = .02; goo.renderOrder = 4; goo.visible = false;
  const toReal = (x, y) => [real.c.x + x / G.w * real.w, real.c.y + y / G.h * real.h];
  // wipers, parked along the bottom
  const wipers = wipersOf(G).map(wp => { const piv = add(new THREE.Group(), frame); piv.position.set(wp.x, -fh + .03, .03);
    const arm = add(new THREE.Mesh(new Box(wp.len, .022, .02), black), piv); arm.position.x = -wp.len / 2; // points toward the passenger side (-x) when parked
    const blade = add(new THREE.Mesh(new Box(wp.len * .9, .012, .03), black), piv); blade.position.set(-wp.len * .5, .015, .01); return { piv, len: wp.len, a: 0 }; });
  // dashboard: a slab from the bottom of the glass back toward you, the top tucked just under the glass
  const gb = V(0, -fh, 0).applyAxisAngle(V(1, 0, 0), G.tilt).add(G.c); // bottom edge of the glass, truck space
  const dz = Math.max(.35, gb.z - (eye.z + .3)), dTop = gb.y - .015;
  const slab = add(new THREE.Mesh(new Box(G.w + .2, .16, dz + .1), dash)); slab.position.set(G.c.x, dTop - .08, gb.z - dz / 2 + .03);
  const lip = add(new THREE.Mesh(new Box(G.w + .2, .34, .08), dash)); lip.position.set(G.c.x, dTop - .25, gb.z - dz - .02); // the face toward you
  // gauges in front of the driver: a speedometer and a check-engine light that comes on when the truck is hurting
  const gTex = document.createElement('canvas'); gTex.width = 256; gTex.height = 128; const gg = gTex.getContext('2d');
  const gaugeTex = new THREE.CanvasTexture(gTex); gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const drawGauge = warn => { gg.fillStyle = '#16130f'; gg.fillRect(0, 0, 256, 128);
    gg.strokeStyle = '#e9e1c8'; gg.fillStyle = '#e9e1c8'; gg.lineWidth = 3; gg.beginPath(); gg.arc(92, 74, 52, Math.PI * .8, Math.PI * 2.2); gg.stroke();
    gg.font = '700 13px Rubik, Arial'; gg.textAlign = 'center'; gg.textBaseline = 'middle';
    for (let i = 0; i <= 8; i++) { const a = Math.PI * (.8 + i / 8 * 1.4); gg.fillText(String(i * 10), 92 + Math.cos(a) * 38, 74 + Math.sin(a) * 38); }
    gg.font = '700 10px Rubik, Arial'; gg.fillText('MPH', 92, 100);
    gg.fillStyle = warn ? '#ff9a1a' : '#3a2a12'; gg.font = '900 13px Rubik, Arial'; gg.fillText('CHECK', 200, 56); gg.fillText('ENGINE', 200, 72);
    gg.fillStyle = '#9fd8a0'; gg.font = '700 11px Rubik, Arial'; gg.fillText((char.truck || '').toUpperCase().slice(0, 18), 128, 118); gaugeTex.needsUpdate = true; };
  drawGauge(false);
  const cluster = add(new THREE.Mesh(new THREE.PlaneGeometry(.34, .17), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: true })));
  cluster.position.set(eye.x, dTop - .1, gb.z - dz - .065); cluster.rotation.y = Math.PI; cluster.rotation.x = .15;
  const needle = add(new THREE.Mesh(new Box(.055, .006, .004), toon('#ff5a2a')), cluster); needle.position.set(.034, .012, -.004); needle.geometry.translate(.026, 0, 0);
  const hood = add(new THREE.Mesh(new Box(.4, .05, .14), dash)); hood.position.set(eye.x, dTop + .02, gb.z - dz - .02); // the cluster's little brow
  // steering wheel: a rim and two low spokes on a column, turning with the front wheels
  const col = add(new THREE.Group()); col.position.set(eye.x, eye.y - .47, eye.z + .5); col.rotation.x = .5; // low: only the top of the rim shows over the dash
  const wheel = add(new THREE.Group(), col); wheel.rotation.y = Math.PI;
  add(new THREE.Mesh(new THREE.TorusGeometry(.19, .016, 8, 32), black), wheel);
  for (const s of [-1, 1]) { const sp = add(new THREE.Mesh(new Box(.17, .03, .02), black), wheel); sp.position.set(s * .08, -.06, 0); sp.rotation.z = s * .6; }
  add(new THREE.Mesh(new Cyl(.045, .05, .04, 16), toon(char.color || '#888')), wheel).rotation.x = Math.PI / 2;
  add(new THREE.Mesh(new Cyl(.035, .045, .5, 10), black), col).position.set(0, 0, .25), col.children.at(-1).rotation.x = Math.PI / 2;
  // rear-view mirror off the header, fuzzy dice hanging from it
  const mir = add(new THREE.Group(), frame); mir.position.set(eye.x - G.c.x - .52, fh - .03, -.1); // off to the passenger side, clear of the road
  add(new THREE.Mesh(new Box(.2, .06, .03), black), mir);
  add(new THREE.Mesh(new Box(.18, .045, .005), new THREE.MeshBasicMaterial({ color: '#7d8a92' })), mir).position.z = -.017;
  const dice = add(new THREE.Group(), mir); dice.position.set(.06, -.04, -.04);
  const dieM = toon(char.accent || '#fff');
  for (const [x, l] of [[-.02, .05], [.025, .08]]) { const s = add(new THREE.Mesh(new Box(.003, l, .003), black), dice); s.position.set(x, -l / 2, 0); const d = add(new THREE.Mesh(new Box(.032, .032, .032), dieM), dice); d.position.set(x, -l - .016, 0); d.rotation.set(.4, .7, .2); }
  // the headliner: a roof over your head, so nothing on top of the truck shows through from inside
  const top = V(0, fh, 0).applyAxisAngle(V(1, 0, 0), G.tilt).add(G.c), roofL = back + .9;
  add(new THREE.Mesh(new Box(G.w + .3, .05, roofL), trim)).position.set(G.c.x, top.y + .08, top.z - roofL / 2 + .05); // high enough that it doesn't sit in the view
  // window sills and door tops either side, so the cab has sides when you look out
  for (const s of [-1, 1]) { const sill = add(new THREE.Mesh(new Box(.08, .1, Math.max(.6, back + .4)), body)); sill.position.set(G.c.x + s * (fw + .1), gb.y - .02, gb.z - Math.max(.6, back + .4) / 2);
    const card = add(new THREE.Mesh(new Box(.03, .5, Math.max(.6, back + .4)), trim)); card.position.set(G.c.x + s * (fw + .08), gb.y - .32, gb.z - Math.max(.6, back + .4) / 2); }
  grp.traverse(o => { o.layers.set(L); if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.raycast = () => {}; o.userData.noWear = true; } });
  // hide what's between the eye and the glass, from this player's camera only
  const topY = top.y, topZ = top.z, hidden = [], inv = G.inv, box = new THREE.Box3(), ray = new THREE.Ray(), hit = V(0, 0, 0);
  const targets = [[0, 0], [-.42, -.4], [.42, -.4], [-.42, .4], [.42, .4], [0, -.45]].map(([u, v]) => V(u * G.w, v * G.h, 0).applyAxisAngle(V(1, 0, 0), G.tilt).add(G.c));
  const lamps = new Set();
  root.traverse(o => {
    if (!o.isMesh || (o.layers.mask !== 1 && o.layers.mask !== 1 << BATCH_LAYER)) return; // drawn by itself or by the truck batch (truckbatch.js lets go of a piece whose layers change)
    const m = o.material, glow = m?.isMeshBasicMaterial && m.color.r + m.color.g + m.color.b > 1.5;
    let hide = G.panes.some(p => { let q = o; while (q) { if (q === p.root) return true; q = q.parent; } return false; });
    if (!hide) {
      o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox).applyMatrix4(inv.clone().multiply(o.matrixWorld)); box.expandByScalar(o.userData.outline ? .06 : .03);
      if (box.containsPoint(eye)) hide = true;
      else if (glow && box.distanceToPoint(eye) < 1.1) hide = true; // a lamp's glow right by your head (roof spots): from behind it would only bloom over the view
      else if (box.min.y > Math.min(topY - .05, eye.y + .06) && box.max.z > eye.z - .6 && box.min.z < topZ + .8) hide = true; // on the roof over your head: lamps there bloomed through the headliner
      else if (box.max.z > eye.z - .3 && box.max.z < foot + .6 && box.max.y > gb.y) hide = true; // beside or just ahead of you: door mirrors, awning fringe, dashboard trinkets
      else for (const p of targets) { ray.origin.copy(eye); ray.direction.copy(p).sub(eye); const len = ray.direction.length(); ray.direction.normalize(); if (ray.intersectBox(box, hit) && hit.distanceTo(eye) < len - .06) { hide = true; break; } }
    }
    if (hide) { hidden.push(o); o.layers.mask = (0xf << CAB) & ~(1 << L); if (glow && o.parent !== root) lamps.add(o.parent); }
  });
  for (const lamp of lamps) lamp.traverse(o => { if (o.isMesh && (o.layers.mask === 1 || o.layers.mask === 1 << BATCH_LAYER)) { hidden.push(o); o.layers.mask = (0xf << CAB) & ~(1 << L); } }); // and the housing it sits in
  return { t, k, G, eye, grp, glass, goo, onF, toReal, real, wipers, wheel, needle, dice, drawGauge, warn: false, hidden, q: root.quaternion.clone(), swing: 0, swingV: 0, lastV: null, wipeT: -1 };
}

function drop(k, scene) {
  const r = rigs[k]; if (!r) return; rigs[k] = null;
  for (const o of r.hidden) o.layers.mask = 1;
  r.grp.parent?.remove(r.grp);
  r.grp.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); } });
}
export function cabOff(k) { drop(k); }
export function cabReset() { for (let k = 0; k < 4; k++) drop(k); }
export const cabRig = k => rigs[k];
export function cabFrame() { for (let k = 0; k < 4; k++) { const r = rigs[k]; if (r && !r.used) drop(k); else if (r) r.used = false; } }

// one frame of the cab camera for player k; false when the chase camera should take this frame
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _y = new THREE.Quaternion();
export function cabCam(game, k, cam, dt, inp, shake = 0) {
  const f = game.players[k], t = f?.truck;
  if (!cabOn[k] || !t || t.dead) { if (rigs[k]) drop(k); return false; }
  let r = rigs[k];
  if (r && r.t !== t) { drop(k); r = null; }
  if (!r) { r = rigs[k] = build(t, k, f.char); if (!r) return false; game.S.add(r.grp); }
  r.used = true;
  const root = t.m.root; root.updateWorldMatrix(true, false);
  for (const o of r.hidden) if (o.layers.mask !== 1 && !isUnder(o, root)) o.layers.mask = 1; // knocked loose and flying: everyone sees it again
  // the cockpit rides the truck exactly; the head lags a touch behind the truck's pitching and rolling
  r.grp.matrix.copy(root.matrixWorld); r.grp.matrixWorldNeedsUpdate = true;
  r.q.slerp(root.quaternion, 1 - Math.exp(-dt * 16)); if (r.q.angleTo(root.quaternion) > .5) r.q.copy(root.quaternion);
  const s = r.look ||= { yaw: 0, pitch: 0 };
  s.yaw += ((inp?.camX || 0) * -2.3 - s.yaw) * Math.min(1, dt * 7); s.pitch += ((inp?.camY || 0) * -.45 - s.pitch) * Math.min(1, dt * 7);
  _e.set(s.pitch - .06, Math.PI + s.yaw, 0, 'YXZ'); _y.setFromEuler(_e);
  cam.quaternion.copy(r.q).multiply(_y);
  cam.position.copy(r.eye).applyMatrix4(root.matrixWorld);
  if (shake) cam.position.add(V((Math.random() - .5) * shake, (Math.random() - .5) * shake, (Math.random() - .5) * shake).multiplyScalar(.25));
  const fov = VIEW.fov + (t.boosting ? 8 : 0); if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * (t.boosting ? 5 : 2.5)); cam.updateProjectionMatrix(); }
  // the dash: wheel turns, needle reads speed, the check-engine light comes on below 40%, dice swing with the corners
  r.wheel.rotation.z = (t.steer || 0) * 3.2;
  r.needle.rotation.z = -(Math.PI * .8 + Math.min(1, Math.abs(t.speed()) * 2.237 / 80) * Math.PI * 1.4) + Math.PI;
  const warn = t.integrity < 40; if (warn !== r.warn) { r.warn = warn; r.drawGauge(warn); }
  const vel = t.body.velocity, side = V(1, 0, 0).applyQuaternion(root.quaternion), lat = vel.x * side.x + vel.y * side.y + vel.z * side.z;
  if (r.lastV != null && dt > 0) { const acc = (lat - r.lastV) / dt; r.swingV += (-acc * .012 - r.swing * 30 - r.swingV * 2.2) * dt; r.swing = Math.max(-.9, Math.min(.9, r.swing + r.swingV * dt)); } r.lastV = lat;
  r.dice.rotation.z = r.swing;
  // glass: one more break each time the damage crosses the next mark; gone is gone
  const ws = r.G.panes, gone = ws.every(p => p.state === 'gone'), wsd = Math.max(...ws.map(p => 1 - Math.max(0, p.hp) / p.max));
  if (gone) r.glass.shatter();
  else r.glass.to(Math.floor(Math.max(1 - t.integrity / 100, wsd * .9) * 13.5));
  return true;
}
const isUnder = (o, root) => { for (let q = o.parent; q; q = q.parent) if (q === root) return true; return false; };

// The windshield's outline on screen (0..1 uv, counter-clockwise), for masking the lens water to the glass.
// Null when the glass is gone or you're looking away from it.
const _c = [V(0, 0, 0), V(0, 0, 0), V(0, 0, 0), V(0, 0, 0)];
export function cabGlassQuad(k, cam) {
  const r = rigs[k]; if (!r || r.glass.gone) return null;
  const G = r.G, m = r.grp.matrix, fw = V(0, 0, -1).applyQuaternion(cam.quaternion);
  const out = [];
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => {
    const p = _c[i].set(u * G.w / 2, v * G.h / 2, 0).applyAxisAngle(V(1, 0, 0), G.tilt).add(G.c).applyMatrix4(m);
    if (p.clone().sub(cam.position).dot(fw) < .05) return;
    p.project(cam); out.push([p.x * .5 + .5, p.y * .5 + .5]);
  });
  if (out.length < 4) return null;
  let a = 0; for (let i = 0; i < 4; i++) { const [x0, y0] = out[i], [x1, y1] = out[(i + 1) % 4]; a += x0 * y1 - x1 * y0; }
  return a < 0 ? out.reverse() : out;
}

// Wipers: sweep while the glass is wet (or it's raining), park when it's dry. Returns each blade's sweep this
// frame in world space ([pivot, tipBefore, tipNow]), so the lens can be wiped clean along it.
export function cabWipers(k, dt, wet) {
  const r = rigs[k]; if (!r) return null;
  if (wet && r.wipeT < 0) r.wipeT = 0;
  if (r.wipeT < 0) return null;
  const before = r.wipers.map(w => w.a);
  r.wipeT += dt / 1.15; // one sweep up and back
  if (r.wipeT >= 1 && !wet) r.wipeT = -1; else r.wipeT %= 1;
  const ph = r.wipeT < 0 ? 0 : r.wipeT, a = (1 - Math.cos(ph * Math.PI * 2)) / 2 * SWEEP;
  const out = [];
  r.wipers.forEach((w, i) => {
    w.a = a; w.piv.rotation.z = -a;
    const piv = w.piv.getWorldPosition(V(0, 0, 0)); w.piv.updateWorldMatrix(true, false);
    const tipAt = ang => { const save = w.piv.rotation.z; w.piv.rotation.z = -ang; w.piv.updateMatrixWorld(); const p = V(-w.len, 0, 0).applyMatrix4(w.piv.matrixWorld); w.piv.rotation.z = save; w.piv.updateMatrixWorld(); return p; };
    out.push([piv, tipAt(before[i]), tipAt(a), V(-w.len * .1, 0, 0).applyMatrix4(w.piv.matrixWorld)]);
  });
  return out;
}

// Stuck-on food seen from inside: show this truck's tile on the glass, and let the blades clear it. Cheese and sauce take a few
// sweeps and leave a smear at the edges, but you can always see to drive again. True while there's something to wipe.
export function cabGoo(k, game, dt) {
  const r = rigs[k], goo = game.goo; if (!r || !goo) return false;
  const S = r.t.goo, m = r.goo.material.uniforms; r.goo.visible = !!S && !r.glass.gone; if (!r.goo.visible) { r.gooOn = false; return false; }
  if (r.tile !== S) { r.tile = S; const p = r.goo.geometry.attributes.position, c = r.goo.geometry.attributes.color; for (let i = 0; i < p.count; i++) { const [x, y] = r.toReal(p.getX(i), p.getY(i)); r.onF.set([x - S.o[0], y - S.o[1], .4 + .6 * c.getW(i)], i * 3); } r.goo.geometry.setAttribute('onFront', new THREE.BufferAttribute(r.onF, 3)); r.goo.geometry.attributes.onFront.needsUpdate = true; }
  m.layer.value = S.i; m.light.value = { night: .3, sunset: .7 }[game.atmo?.tod] ?? 1;
  if ((r.gooT = (r.gooT || 0) - dt) <= 0) { r.gooT = .4; const { c, w, h } = r.real; r.gooOn = goo.onGlass(r.t, [c.x - w / 2, c.y - h / 2, c.x + w / 2, c.y + h / 2]); }
  r.wipers.forEach(w => { const was = w.was ?? w.a; w.was = w.a; if (Math.abs(w.a - was) < .01) return; const x = w.piv.position.x, y = w.piv.position.y, tip = a => r.toReal(x - Math.cos(a) * w.len, y + Math.sin(a) * w.len); goo.wipe(r.t, [r.toReal(x, y), tip(was), tip(w.a)], .55); });
  return r.gooOn;
}

// a throwaway cockpit for the shader warm-up, so the first press of the view button doesn't stall on compiling
export function cabWarm() {
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = c.height = 4; const tx = new THREE.CanvasTexture(c);
  const gp = new THREE.PlaneGeometry(.1, .1); gp.setAttribute('onFront', new THREE.BufferAttribute(new Float32Array(12), 3)); g.add(new THREE.Mesh(gp, gooPane()));
  g.add(new THREE.Mesh(new Box(.1, .1, .1), toon('#888')), new THREE.Mesh(paneGeo(.1, .1), new THREE.MeshBasicMaterial({ map: tx, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide })),
    new THREE.Mesh(new THREE.PlaneGeometry(.1, .1), new THREE.MeshBasicMaterial({ map: tx })), new THREE.Mesh(new Box(.1, .1, .1), new THREE.MeshBasicMaterial({ color: '#777' })));
  return g;
}
