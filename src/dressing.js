// Set dressing: the small, specific things that make a place read as a place, and that react the way their
// material would when a food truck goes through them. Nothing here should stop a truck dead:
//   wood (barrels, firewood, outhouses) bursts into staves and splinters      -> Breakable with `fragile`
//   leaves and cloth (bushes, tents, laundry) get driven over and stay mangled -> crushable(): no collider at all
//   light plastic and aluminium (chairs, coolers, canoes) gets punted         -> light dynamic bodies
// Heavy things (a camper, a bear locker) are dynamic and dent, but give way.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Box, Cyl, Ball, Cone } from './shape.js';
import { withLeaves } from './foliage.js';
import { toon, chrome, paint, addOutline, deformable } from './kit.js';
import { Breakable, splinter, glassBurst } from './props.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const PO = (m, x, y, z) => { m.position.set(x, y, z); return m; };
const TX = {};
const tex = (k, w, h, fn) => TX[k] || (TX[k] = paint(w, h, fn));
function words(c, text, x, y, size, color, font = 'Bungee, Impact, sans-serif') { c.font = `900 ${size}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(text, x, y); }
function grain(c, w, h, base, lines = 40, dark = 'rgba(60,35,15,.3)') {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let i = 0; i < lines; i++) { c.strokeStyle = dark; c.lineWidth = rnd(.5, 1.6); c.beginPath(); const y = rnd(0, h); c.moveTo(0, y); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * .05 + i) * 2); c.stroke(); }
}
const shadowAll = o => o.traverse(m => { if (m.isMesh && !m.userData.outline) m.castShadow = true; });
const human = (g, t) => g.fighters?.find(f => f.truck === t && f.human);
const score = (g, t, pts, what, at) => { const f = human(g, t); if (f) g.addScore(pts, what, at, f); };
// the surface under (x, z): terrain, a pier deck or a platform (anything solid within a few metres of the ground)
export const groundY = (g, x, z) => { const h = g.heightAt?.(x, z) ?? 0, y = g.groundAt?.(x, z, h + 3.5); return y == null || y < h - .5 ? h : y; };
const noBake = (g, o) => (g.noBake || (g.noBake = [])).push(o);

// ---------- crushables: things you drive through rather than into ----------
// fn(truck, speed, dir) runs when a moving truck's footprint overlaps the circle. Checked once a frame for all of them.
export function crushable(g, x, z, r, fn, o = {}) {
  const list = g.crushables || (g.crushables = []);
  if (!g.crushTick) { g.crushTick = true; (g.tickers || (g.tickers = [])).push(dt => crushTick(g, dt)); }
  const c = { x, z, y: o.y ?? groundY(g, x, z), r, fn, min: o.min ?? 2.2, once: o.once ?? true, cool: new Map(), done: false, update: o.update, mat: o.mat, tall: o.tall }; // mat: what the saw throws when it cuts in
  list.push(c); return c;
}
function crushTick(g, dt) {
  for (const c of g.crushables) {
    if (c.update) c.update(dt);
    if (c.done) continue;
    const y = c.y, rr = (c.r + 1.5) ** 2;
    for (const t of g.trucks) {
      if (t.dead) continue; const p = t.body.position, dx = p.x - c.x, dz = p.z - c.z;
      if (dx * dx + dz * dz > rr || Math.abs(p.y - y - 1) > 2.6) continue;
      const v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < c.min) continue;
      if ((c.cool.get(t) || 0) > g.time) continue; c.cool.set(t, g.time + .8);
      c.fn(t, sp, V(v.x / sp, 0, v.z / sp)); if (c.once) { c.done = true; break; }
    }
  }
}

// ---------- bushes ----------
// A lumpy clump of leaf balls welded into one mesh, shaded darker underneath. Drive over it and it squashes flat,
// tilts the way you went, throws leaves, and only half recovers: you can see where everyone has been.
const BUSH = {
  green: { cols: ['#3f6e2e', '#4b7a34', '#355f28', '#5a8a3a'], under: '#1e3a18', leaf: '#4a7a30' },
  autumn: { cols: ['#6a7a2a', '#8a6a24', '#4b6a2a', '#9a5a20'], under: '#2a2a14', leaf: '#8a6a24' },
  sage: { cols: ['#8a9a7a', '#7a8a6a', '#9aa88a', '#6a7a5a'], under: '#3a4030', leaf: '#8a9a7a' }, // desert sagebrush
  snowy: { cols: ['#2e5a36', '#386a40', '#284e30', '#f4f8ff'], under: '#1a2e1e', leaf: '#ffffff' },
  boxwood: { cols: ['#2f5a26', '#365f2a', '#2a5022', '#3a6a2e'], under: '#14280e', leaf: '#3a6a2e' }, // clipped hedges in a planter
  rhodo: { cols: ['#2f5a26', '#c8508e', '#3a6a2e', '#d878aa', '#2a5022', '#b84a7a'], under: '#14280e', leaf: '#d878aa' }, // an Oregon rhododendron in bloom
};
const BUSH_GEO = {};
function bushGeo(kind, seed) {
  const key = kind + seed; if (BUSH_GEO[key]) return BUSH_GEO[key];
  const P = BUSH[kind], parts = [], n = kind === 'boxwood' ? 3 : 5 + (seed % 3), col = new THREE.Color(), under = new THREE.Color(P.under);
  for (let i = 0; i < n; i++) {
    const r = kind === 'boxwood' ? .55 : rnd(.38, .62), a = i / n * 6.28 + rnd(-.4, .4), d = i ? rnd(.25, .55) : 0;
    let geo = new THREE.IcosahedronGeometry(r, 2); geo.deleteAttribute('normal'); geo.deleteAttribute('uv'); geo = mergeVertices(geo);
    const pos = geo.attributes.position, cs = new Float32Array(pos.count * 3), base = new THREE.Color(P.cols[(i + seed) % P.cols.length]);
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, cy = r * (kind === 'boxwood' ? .9 : .75) + (i ? 0 : .15);
    for (let k = 0; k < pos.count; k++) {
      let x = pos.getX(k), y = pos.getY(k), z = pos.getZ(k); const l = Math.hypot(x, y, z) || 1;
      const bump = kind === 'boxwood' ? 1 + .04 * Math.sin(x * 19 + z * 13) : 1 + .16 * Math.sin(x * 11 + y * 7 + seed) * Math.sin(z * 9 - y * 5 + i) + rnd(-.05, .05); // leafy lumps
      x = x / l * r * bump; y = y / l * r * bump * (kind === 'boxwood' ? .85 : .9); z = z / l * r * bump;
      pos.setXYZ(k, x + cx, y + cy, z + cz);
      const sh = THREE.MathUtils.clamp((y + cy) / (r * 1.8), 0, 1); // darker in the shade underneath
      col.copy(under).lerp(base, .35 + .65 * sh); if (kind === 'snowy' && y > r * .45) col.set('#f4f8ff');
      cs[k * 3] = col.r; cs[k * 3 + 1] = col.g; cs[k * 3 + 2] = col.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cs, 3)); geo.computeVertexNormals(); parts.push(geo);
  }
  const crown = mergeGeometries(parts);
  // clipped boxwood: dense small leaves; wild bushes: bigger, looser ones; sage: grey-green slivers
  const L = { boxwood: [260, .11, .25], sage: [200, .13, .3], snowy: [180, .15, .5] }[kind] || [240, .16, .45];
  return (BUSH_GEO[key] = withLeaves(crown, { count: L[0], size: L[1], up: L[2], kind: kind === 'sage' ? 'needle' : 'leaf', seed: seed * 31 + kind.length }));
}
const BUSH_MAT = {};
export function bush(g, x, z, s = 1, kind = 'green') {
  if (groundY(g, x, z) > (g.heightAt?.(x, z) ?? 0) + 1.5) return null; // that's a cabin roof, not a flower bed
  const m = new THREE.Mesh(bushGeo(kind, Math.floor(rnd(0, 4))), BUSH_MAT[kind] || (BUSH_MAT[kind] = toon('#fff', { vc: true })));
  const root = new THREE.Group(); root.position.set(x, groundY(g, x, z), z); root.rotation.y = rnd(0, 6.3); root.scale.setScalar(s * rnd(.85, 1.15));
  m.castShadow = true; m.receiveShadow = true; addOutline(m, .02); root.add(m); g.add(root); noBake(g, root);
  const st = { flat: 0, want: 0, tilt: V(0, 0, 0), wantTilt: V(0, 0, 0) }, P = BUSH[kind];
  const c = crushable(g, x, z, .9 * s, (t, sp, dir) => {
    const first = st.want < .5;
    st.want = Math.min(1, st.want + .75); st.wantTilt.set(dir.z * .5, 0, -dir.x * .5); // lean away from the truck
    const at = V(x, root.position.y + .6 * s, z);
    for (let i = 0; i < 14; i++) g.fx.emit('dust', at.clone().add(V(rnd(-.5, .5), rnd(0, .4), rnd(-.5, .5))), { vel: V(dir.x * sp * .25 + rnd(-2, 2), rnd(1.5, 4), dir.z * sp * .25 + rnd(-2, 2)), size: .16, grow: .05, life: rnd(.8, 1.6), tint: P.leaf, grav: 3 });
    if (kind === 'snowy') for (let i = 0; i < 10; i++) g.fx.emit('dust', at.clone(), { vel: V(rnd(-3, 3), rnd(1, 3), rnd(-3, 3)), size: .5, grow: 1.5, life: 1, tint: '#ffffff' });
    sfx.rustle?.(at, Math.min(1.2, sp / 12));
    if (first) score(g, t, 5, 'Hedge trimmed', at);
  }, { once: false, min: 1.5, mat: kind === 'snowy' ? 'snow' : 'leaves', update(dt) {
    if (st.want > 0) st.want = Math.max(.55, st.want - dt * .02); // springs back a little, never all the way
    st.flat += (st.want - st.flat) * Math.min(1, dt * (st.want > st.flat ? 14 : 1.2));
    st.tilt.lerp(st.wantTilt, Math.min(1, dt * 10));
    if (st.flat > .002) { m.scale.set(1 + st.flat * .35, 1 - st.flat * .68, 1 + st.flat * .35); m.rotation.set(st.tilt.x * st.flat, 0, st.tilt.z * st.flat); }
  } });
  return { root, c };
}

// ---------- wooden barrels ----------
// Staves bulge at the middle and are held by three iron hoops. A truck goes straight through one: staves and
// hoops fly, and whatever was in it comes out (rain water, pickles, cider apples, nails).
const BARREL = {
  plain: { band: null, word: '', wood: '#8a5a32' },
  water: { band: '#2f6fb0', word: 'RAIN WATER', wood: '#7a5230', spill: 'water' },
  pickles: { band: '#2f8a4a', word: "DILL BROS.", wood: '#8a5a32', spill: 'pickles' },
  cider: { band: '#c4161c', word: 'MUDLICK CIDER', wood: '#8a5a32', spill: 'apples' },
  nails: { band: '#3a3a40', word: 'NAILS · 10D', wood: '#7a5634', spill: 'nails' },
  whiskey: { band: '#2a1a10', word: 'XXX', wood: '#6a4026', spill: 'water' },
  fish: { band: '#3a6a8a', word: 'BAIT · NOT FOOD', wood: '#7a6048', spill: 'fish' },
};
const STAVE = new Box(.16, 1, .05);
export function woodBarrel(g, x, z, kind = 'plain', o = {}) {
  const K = BARREL[kind] || BARREL.plain, H = o.h || 1.05, R = o.r || .38;
  const t = tex('barrel' + kind, 256, 128, (c, w, h) => {
    grain(c, w, h, K.wood, 30); for (let i = 0; i < 14; i++) { c.fillStyle = 'rgba(30,15,5,.55)'; c.fillRect(i * w / 14, 0, 2, h); c.fillStyle = `rgba(255,220,170,${rnd(0, .08)})`; c.fillRect(i * w / 14 + 2, 0, w / 14 - 2, h); }
    if (K.word) { c.save(); c.globalAlpha = .85; words(c, K.word, w * .25, h / 2, K.word.length > 9 ? 13 : 17, K.band === '#2a1a10' ? '#f4ecd2' : '#1c1410', 'Bungee, Impact'); c.restore(); }
  });
  const prof = []; for (let k = 0; k <= 10; k++) { const y = k / 10; prof.push(new THREE.Vector2(R * (1 + .13 * Math.sin(Math.PI * y)), (y - .5) * H)); }
  const grp = new THREE.Group(); grp.position.set(x, H / 2 + (o.y ?? groundY(g, x, z)), z); grp.rotation.y = rnd(0, 6.3);
  const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 22), toon('#fff', { map: t })); addOutline(body, .015); grp.add(body);
  const lid = new THREE.Mesh(new Cyl(R * .98, R * .98, .03, 22), toon(K.wood)); lid.position.y = H / 2 - .04; grp.add(lid);
  const iron = toon('#2e2a28');
  for (const y of [-.38, 0, .38]) { const rr = R * (1 + .13 * Math.sin(Math.PI * (y / H + .5))) + .012; const hoop = new THREE.Mesh(new THREE.TorusGeometry(rr, .022, 4, 24).rotateX(Math.PI / 2), iron); hoop.position.y = y * H; grp.add(hoop); }
  if (K.band) { const band = new THREE.Mesh(new Cyl(R * 1.135, R * 1.135, .1, 22, 1, true), toon(K.band)); band.position.y = .2 * H; grp.add(band); }
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 40, material: g.mats.prop }); b.addShape(new CANNON.Cylinder(R, R, H, 10)); b.position.copy(grp.position); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, hp: 14, fragile: 2.2, name: 'Wooden barrel', mat: 'wood', points: 25, size: .7,
    onBreak(br) {
      const c = grp.position.clone(), by = br.fragileBy?.velocity, push = by ? V(by.x, 0, by.z).multiplyScalar(.35) : V(0, 0, 0);
      g.S.remove(grp); g.W.removeBody(b); g.dyn = g.dyn.filter(d => d.body !== b);
      const wm = toon('#fff', { map: t });
      for (let i = 0; i < 9; i++) { // the staves
        const a = i / 9 * 6.28, m = new THREE.Mesh(STAVE, wm); m.scale.y = H; m.position.copy(c).add(V(Math.cos(a) * R, rnd(-.2, .2), Math.sin(a) * R)); m.rotation.set(rnd(-.5, .5), -a, rnd(-.5, .5));
        const sb = new CANNON.Body({ mass: 2, material: g.mats.debris }); sb.addShape(new CANNON.Box(new CANNON.Vec3(.08, H * .45, .025))); sb.position.copy(m.position); sb.quaternion.copy(m.quaternion);
        sb.velocity.set(Math.cos(a) * rnd(2, 5) + push.x, rnd(3, 7), Math.sin(a) * rnd(2, 5) + push.z); sb.angularVelocity.set(rnd(-12, 12), rnd(-12, 12), rnd(-12, 12)); sb.userData = { ignoreDamage: true };
        g.add(m); g.onDebris(m, sb);
      }
      for (let i = 0; i < 2; i++) { // a hoop or two rolls away
        const m = new THREE.Mesh(new THREE.TorusGeometry(R * 1.05, .025, 4, 18), iron); m.position.copy(c).add(V(0, rnd(-.2, .3), 0));
        const hb = new CANNON.Body({ mass: 3, material: g.mats.debris }); hb.addShape(new CANNON.Cylinder(R, R, .05, 8), new CANNON.Vec3(), new CANNON.Quaternion().setFromEuler(Math.PI / 2, 0, 0)); hb.position.copy(m.position);
        hb.velocity.set(push.x * 1.4 + rnd(-2, 2), rnd(2, 4), push.z * 1.4 + rnd(-2, 2)); hb.angularVelocity.set(rnd(-6, 6), rnd(-3, 3), rnd(-6, 6)); hb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, hb);
      }
      splinter(g, c, 3, toon(K.wood), .5, .6);
      for (let i = 0; i < 6; i++) g.fx.emit('dust', c.clone(), { vel: V(rnd(-3, 3), rnd(1, 3), rnd(-3, 3)), size: .5, grow: 1.6, life: .9, tint: '#a08060' });
      spill(g, c, K.spill, push);
      sfx.woodBurst?.(c, 1);
    } });
}
function spill(g, c, what, push) {
  if (what === 'water') for (let i = 0; i < 40; i++) g.fx.emit('water', c.clone().add(V(rnd(-.3, .3), rnd(-.3, .3), rnd(-.3, .3))), { vel: V(rnd(-4, 4) + push.x, rnd(1, 5), rnd(-4, 4) + push.z), size: .3, grow: .8, life: 1 });
  const bits = { pickles: ['#5a8a2a', new Cyl(.07, .07, .26, 8), 10], apples: ['#c4161c', new Ball(.11, 10, 8), 12], nails: ['#9aa0a8', new Cyl(.012, .012, .2, 4), 20], fish: ['#9ab0c0', new Ball(.09, 8, 6), 8] }[what];
  if (!bits) return;
  if (what === 'pickles' || what === 'fish') for (let i = 0; i < 24; i++) g.fx.emit('water', c.clone(), { vel: V(rnd(-3, 3) + push.x, rnd(1, 4), rnd(-3, 3) + push.z), size: .25, grow: .6, life: .8, tint: '#c8d890' });
  const [col, geo, n] = bits, mat = toon(col);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat); if (what === 'fish') m.scale.set(.6, .5, 1.6);
    m.position.copy(c).add(V(rnd(-.3, .3), rnd(-.2, .4), rnd(-.3, .3)));
    const pb = new CANNON.Body({ mass: .3, material: g.mats.bouncy || g.mats.debris, linearDamping: .1 }); pb.addShape(new CANNON.Sphere(.09)); pb.position.copy(m.position);
    pb.velocity.set(rnd(-4, 4) + push.x, rnd(2, 6), rnd(-4, 4) + push.z); pb.collisionFilterGroup = 8; pb.collisionFilterMask = 1 | 2 | 16;
    g.W.addBody(pb); g.S.add(m); g.dynamic(m, pb, { life: rnd(8, 14) });
  }
}

// ---------- tents ----------
// Dome tents (two arched poles, a fly with a zipped door) and old canvas A-frames. Drive through and the poles snap,
// the whole thing folds flat, and whatever was inside (a sleeping bag, a pillow) gets launched.
const TENT_COLS = [['#e86a1a', '#3a3a40'], ['#2f8a4a', '#d8d0b8'], ['#2f6fb0', '#e8e0cc'], ['#c4161c', '#f4ecd2'], ['#e8b020', '#3a3a40'], ['#7a3a8a', '#e8e0cc']];
export function tent(g, x, z, yaw = 0, o = {}) {
  const [main, trim] = o.cols || pick(TENT_COLS), aframe = o.style === 'aframe', s = o.s || 1;
  const root = new THREE.Group(); root.position.set(x, groundY(g, x, z), z); root.rotation.y = yaw; g.add(root); noBake(g, root);
  const body = new THREE.Group(); root.add(body); const mats = [];
  if (aframe) { // canvas ridge tent: a triangular prism, guy ropes, a flap tied back
    const canvas = tex('canvas' + main, 128, 128, (c, w, h) => { c.fillStyle = '#c8b890'; c.fillRect(0, 0, w, h); for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(90,70,40,${rnd(0, .12)})`; c.fillRect(rnd(0, w), rnd(0, h), 2, 1); } c.fillStyle = 'rgba(90,60,30,.25)'; c.beginPath(); c.ellipse(w * .7, h * .8, 20, 12, 0, 0, 7); c.fill(); });
    const tm = toon('#fff', { map: canvas, side: THREE.DoubleSide }); mats.push(tm);
    const prism = new THREE.Mesh(new Cyl(1.25 * s, 1.25 * s, 2.6 * s, 3, 1, true).rotateX(Math.PI / 2).rotateZ(Math.PI), tm); prism.position.y = .62 * s; prism.scale.y = 1.25; addOutline(prism, .02); body.add(prism);
    const back = new THREE.Mesh(new THREE.CircleGeometry(1.25 * s, 3).rotateZ(Math.PI / 2), tm); back.position.set(0, .62 * s, -1.3 * s); back.scale.y = 1.25; body.add(back);
    const door = new THREE.Mesh(new THREE.CircleGeometry(1.1 * s, 3).rotateZ(Math.PI / 2), toon('#2a2420')); door.position.set(0, .55 * s, 1.31 * s); door.scale.set(.6, 1.1, 1); body.add(door);
    const ridge = new THREE.Mesh(new Cyl(.03, .03, 3 * s, 6).rotateX(Math.PI / 2), toon('#6a4a2a')); ridge.position.y = 1.86 * s; body.add(ridge);
    for (const zz of [-1.4, 1.4]) { const pole = new THREE.Mesh(new Cyl(.03, .03, 1.9 * s, 6), toon('#6a4a2a')); pole.position.set(0, .95 * s, zz * s); body.add(pole); }
  } else { // modern dome
    const fly = toon(main, { side: THREE.DoubleSide }), mesh = toon(trim); mats.push(fly);
    const dome = new THREE.Mesh(new Ball(1.3 * s, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), fly); dome.scale.set(1, .85, 1.15); addOutline(dome, .02); body.add(dome);
    const door = new THREE.Mesh(new Ball(1.31 * s, 12, 6, -.55, 1.1, .35, 1.2), toon('#22252a', { side: THREE.DoubleSide })); door.scale.set(1, .85, 1.15); body.add(door);
    const zip = new THREE.Mesh(new Ball(1.315 * s, 4, 8, -.02, .04, .2, 1.37), toon(trim)); zip.scale.set(1, .85, 1.15); body.add(zip);
    for (const a of [Math.PI / 4, -Math.PI / 4]) { const p = new THREE.Mesh(new THREE.TorusGeometry(1.32 * s, .018, 4, 24, Math.PI), toon('#c8ccd2')); p.rotation.set(0, a, 0); p.scale.set(1, .85, 1.15); body.add(p); }
    const vest = new THREE.Mesh(new Ball(.5 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mesh); vest.position.y = .95 * s; vest.scale.set(1.3, .45, 1.3); body.add(vest); // rain fly cap
  }
  // stakes and guy lines
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const st = new THREE.Mesh(new Cyl(.015, .015, .25, 4), toon('#9aa0a8')); st.position.set(sx * 1.5 * s, .1, sz * 1.5 * s); root.add(st);
    const line = new THREE.Mesh(new Cyl(.006, .006, 1.2 * s, 3), toon('#e8e0cc')); line.position.set(sx * 1.15 * s, .45 * s, sz * 1.15 * s); line.lookAt(root.localToWorld(V(0, 1.2 * s, 0))); line.rotateX(Math.PI / 2); root.add(line); }
  shadowAll(root);
  const st = { k: 0, dir: V(0, 0, 0), on: false };
  crushable(g, x, z, 1.25 * s, (t, sp, dir) => {
    st.on = true; st.dir.copy(dir); const at = V(x, root.position.y + .6, z);
    sfx.impact?.('cloth', .8, at); sfx.crunch?.(.35, at); score(g, t, 60, aframe ? 'Pup tent pancaked' : 'Tent flattened', at);
    // the sleeping bag inside goes for a ride
    const bagCol = pick(['#2f6fb0', '#c4161c', '#e8b020', '#2f8a4a']), bag = new THREE.Mesh(new THREE.CapsuleGeometry(.22, 1.3, 4, 10).rotateX(Math.PI / 2), toon(bagCol)); bag.position.copy(at);
    const bb = new CANNON.Body({ mass: 4, material: g.mats.debris, linearDamping: .2 }); bb.addShape(new CANNON.Box(new CANNON.Vec3(.22, .2, .8))); bb.position.copy(at);
    bb.velocity.set(dir.x * sp * .7 + rnd(-1, 1), rnd(5, 8), dir.z * sp * .7 + rnd(-1, 1)); bb.angularVelocity.set(rnd(-5, 5), rnd(-5, 5), rnd(-5, 5)); bb.userData = { ignoreDamage: true }; g.add(bag); g.onDebris(bag, bb);
    if (Math.random() < .3 && human(g, t)) g.say(pick(['Somebody was napping in that.', 'Check-out time is 11.', 'That one had a rainfly. Had.']));
  }, { mat: 'cloth', update(dt) {
    if (!st.on || st.k >= 1) return; st.k = Math.min(1, st.k + dt * 4);
    const e = 1 - (1 - st.k) ** 3; body.scale.set(1 + e * .25, 1 - e * .85, 1 + e * .15);
    const local = st.dir.clone().applyAxisAngle(V(0, 1, 0), -root.rotation.y); body.rotation.set(local.z * e * .25, 0, -local.x * e * .25);
  } });
  return root;
}

// ---------- campfire ----------
// A ring of stones, a teepee of logs, a fire that's always going. Drive through it: the logs scatter, sparks go up,
// you might catch, and it smoulders afterwards.
const STONE = new THREE.DodecahedronGeometry(.22, 0);
export function campfire(g, x, z, o = {}) {
  const y = groundY(g, x, z), grp = new THREE.Group(); grp.position.set(x, y, z); g.add(grp);
  const stoneM = toon('#7a7670'), sootM = toon('#2a2622');
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28, s = new THREE.Mesh(STONE, i % 3 ? stoneM : sootM); s.position.set(Math.cos(a) * .75, .1, Math.sin(a) * .75); s.scale.set(rnd(.9, 1.3), rnd(.6, .9), rnd(.9, 1.2)); s.rotation.set(rnd(0, 3), rnd(0, 3), 0); grp.add(s); }
  const ash = new THREE.Mesh(new THREE.CircleGeometry(.62, 16).rotateX(-Math.PI / 2), toon('#3a3430')); ash.position.y = .03; grp.add(ash);
  const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff7a2a').multiplyScalar(2.2) }); glowM.userData.noBake = true;
  const coals = new THREE.Mesh(new THREE.CircleGeometry(.34, 12).rotateX(-Math.PI / 2), glowM); coals.position.y = .05; grp.add(coals);
  const logM = toon('#5a3a22'), logs = [];
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28, l = new THREE.Mesh(new Cyl(.07, .08, .9, 7), logM); l.position.set(Math.cos(a) * .18, .35, Math.sin(a) * .18); l.rotation.set(Math.sin(a) * .45, 0, -Math.cos(a) * .45); grp.add(l); logs.push(l); }
  if (o.stump !== false) { const stump = new THREE.Mesh(new Cyl(.3, .34, .45, 12), toon('#7a5434')); stump.position.set(1.4, .22, .4); grp.add(stump); }
  shadowAll(grp); noBake(g, grp);
  const st = { lit: o.lit !== false, smoulder: 0, fireT: 0 };
  const top = V(x, y + .45, z);
  crushable(g, x, z, .8, (t, sp, dir) => {
    for (const l of logs) { // the logs go flying, still burning
      grp.remove(l); const m = l.clone(); m.position.copy(top).add(V(rnd(-.2, .2), 0, rnd(-.2, .2)));
      const lb = new CANNON.Body({ mass: 6, material: g.mats.debris }); lb.addShape(new CANNON.Box(new CANNON.Vec3(.07, .45, .07))); lb.position.copy(m.position);
      lb.velocity.set(dir.x * sp * .4 + rnd(-3, 3), rnd(3, 6), dir.z * sp * .4 + rnd(-3, 3)); lb.angularVelocity.set(rnd(-8, 8), rnd(-8, 8), rnd(-8, 8)); lb.userData = { ignoreDamage: true };
      g.add(m); g.onDebris(m, lb); m.material = logM.clone(); m.material.emissive = new THREE.Color('#7a2a08');
    }
    for (let i = 0; i < 40; i++) g.fx.emit('ember', top.clone(), { vel: V(dir.x * 3 + rnd(-3, 3), rnd(2, 7), dir.z * 3 + rnd(-3, 3)), size: .12, grow: .03, life: rnd(.8, 1.8) });
    for (let i = 0; i < 8; i++) g.fx.emit('smoke', top.clone(), { vel: V(rnd(-1, 1), rnd(1, 2), rnd(-1, 1)), size: .6, grow: 2.5, life: 2.5, shade: .3 });
    sfx.crackle?.(top, 1.2); sfx.woodBurst?.(top, .6);
    if (st.lit && Math.random() < .35) t.ignite?.();
    st.lit = false; st.smoulder = 25; glowM.color.set('#ff5a1a').multiplyScalar(.9); score(g, t, 40, 'Campfire kicked', top);
  }, { mat: 'wood', update(dt) {
    if (st.lit) { if ((st.fireT -= dt) <= 0) { st.fireT = 1 / 30; g.fx.fireAt(top, .5, 1 / 30, .07, .22); } if (Math.random() < dt * .8) g.fx.emit('ember', top.clone().add(V(0, .4, 0)), { vel: V(rnd(-.3, .3), rnd(1.5, 2.5), rnd(-.3, .3)), size: .07, grow: .01, life: 1.4 }); }
    else if (st.smoulder > 0) { st.smoulder -= dt; if (Math.random() < dt * 3) g.fx.emit('smoke', top.clone(), { vel: V(rnd(-.2, .2), 1.2, rnd(-.2, .2)), size: .4, grow: 2, life: 3, shade: .45 }); if (st.smoulder <= 0) glowM.color.set('#3a2a22'); }
  } });
  return grp;
}

// ---------- light things that get punted ----------
// folding camp chair: aluminium legs, a striped seat, a cup holder (with a cup)
export function campChair(g, x, z, yaw = 0, col = pick(['#2f6fb0', '#c4161c', '#2f8a4a', '#e8b020', '#3a3a40'])) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + .45, z); grp.rotation.y = yaw;
  const alu = toon('#b8bcc4'), seat = toon(col, { side: THREE.DoubleSide });
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new Cyl(.015, .015, .95, 5), alu); l.position.set(sx * .26, -.05, sz * .2); l.rotation.set(sz * .35, 0, sx * .12); grp.add(l); }
  const s = new THREE.Mesh(new THREE.PlaneGeometry(.55, .45, 4, 1).rotateX(-Math.PI / 2), seat); s.position.y = .02; { const p = s.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -Math.cos(p.getX(i) / .275 * Math.PI / 2) * .06); s.geometry.computeVertexNormals(); } grp.add(s);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(.55, .5), seat); back.position.set(0, .3, -.24); back.rotation.x = -.2; grp.add(back);
  for (const sx of [-1, 1]) { const arm = new THREE.Mesh(new Cyl(.018, .018, .45, 5).rotateX(Math.PI / 2), alu); arm.position.set(sx * .29, .18, 0); grp.add(arm); }
  const cup = new THREE.Mesh(new Cyl(.04, .035, .12, 8), toon(pick(['#c4161c', '#2f6fb0', '#f4ecd2']))); cup.position.set(.32, .22, .15); grp.add(cup);
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 4, material: g.mats.debris, linearDamping: .15, angularDamping: .2 }); b.addShape(new CANNON.Box(new CANNON.Vec3(.3, .45, .25)), new CANNON.Vec3(0, -.05, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true;
  g.dynamic(grp, b); b.sleep();
  return grp;
}
// a two-tone cooler: dynamic, and a truck pops it: the lid flips off, ice and cans go everywhere
export function cooler(g, x, z, yaw = 0, col = pick(['#c4161c', '#2f6fb0', '#2f8a4a'])) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + .25, z); grp.rotation.y = yaw;
  const lbl = tex('cooler' + col, 128, 64, (c, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f4f0'; c.fillRect(0, h * .72, w, h * .28); words(c, 'ARCTIC-ISH', w / 2, h * .38, 16, '#f4f4f0'); });
  const box = new THREE.Mesh(new Box(.8, .42, .45), [toon(col), toon(col), toon('#f4f4f0'), toon(col), toon('#fff', { map: lbl }), toon('#fff', { map: lbl })]); addOutline(box, .012); grp.add(box);
  const lid = new THREE.Mesh(new Box(.82, .09, .47), toon('#f4f4f0')); lid.position.y = .25; grp.add(lid);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(.12, .015, 4, 10, Math.PI), toon('#222')); handle.position.set(0, .3, 0); lid.add(handle); handle.position.y = .05;
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 14, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.41, .26, .24))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, keep: [lid], hp: 10, fragile: 2.5, name: 'Cooler', mat: 'plastic', points: 20, size: .5,
    onBreak(br) {
      const c = grp.position.clone(), by = br.fragileBy?.velocity || { x: 0, z: 0 };
      grp.remove(lid); lid.position.copy(c).add(V(0, .4, 0)); const lb = new CANNON.Body({ mass: 1.5, material: g.mats.debris }); lb.addShape(new CANNON.Box(new CANNON.Vec3(.41, .05, .24))); lb.position.copy(lid.position);
      lb.velocity.set(by.x * .4 + rnd(-2, 2), rnd(5, 8), by.z * .4 + rnd(-2, 2)); lb.angularVelocity.set(rnd(-10, 10), rnd(-10, 10), rnd(-10, 10)); lb.userData = { ignoreDamage: true }; g.add(lid); g.onDebris(lid, lb);
      for (let i = 0; i < 10; i++) g.fx.chunk(c.clone().add(V(0, .3, 0)), V(rnd(-3, 3) + by.x * .2, rnd(2, 5), rnd(-3, 3) + by.z * .2), true); // ice
      const cg = new Cyl(.04, .04, .12, 8);
      for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(cg, toon(pick(['#c4161c', '#e8e8f0', '#2f6fb0', '#e8b020']))); m.position.copy(c).add(V(rnd(-.2, .2), .3, rnd(-.1, .1))); const cb = new CANNON.Body({ mass: .35, material: g.mats.debris }); cb.addShape(new CANNON.Cylinder(.04, .04, .12, 6)); cb.position.copy(m.position); cb.velocity.set(by.x * .3 + rnd(-3, 3), rnd(3, 6), by.z * .3 + rnd(-3, 3)); cb.angularVelocity.set(rnd(-10, 10), rnd(-10, 10), rnd(-10, 10)); cb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, cb); }
      sfx.impact?.('plastic', .9, c);
    } });
}
// an aluminium canoe, upside down on the grass (hull up), paddles leaning on it
export function canoe(g, x, z, yaw = 0, col = pick(['#c4161c', '#2f8a4a', '#b8bcc4', '#e8b020'])) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + .02, z); grp.rotation.y = yaw;
  const hull = new THREE.Mesh(new Ball(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon(col, { side: THREE.DoubleSide })); hull.scale.set(.45, .36, 2.4); addOutline(hull, .015); grp.add(hull);
  const gun = new THREE.Mesh(new THREE.TorusGeometry(1, .02, 4, 32).rotateX(Math.PI / 2), toon('#6a4a2a')); gun.scale.set(.45, 1, 2.4); gun.position.y = .01; grp.add(gun);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new Box(.05, .05, 1.5), toon('#9a6a3e')); p.position.set(s * .62, .12, s * .3); p.rotation.y = s * .15; grp.add(p); const bl = new THREE.Mesh(new Box(.18, .03, .45), toon('#9a6a3e')); bl.position.set(s * .62, .12, s * .3 + .9); grp.add(bl); }
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 35, material: g.mats.prop, angularDamping: .3 }); b.addShape(new CANNON.Box(new CANNON.Vec3(.45, .18, 2.3)), new CANNON.Vec3(0, .18, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [], hp: 1e9, name: 'Canoe', mat: 'metal', points: 30, size: 1 });
}
// a rack of split firewood under a little roof with an honor-system coffee can. Bursts into logs.
export function firewood(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z), z); grp.rotation.y = yaw;
  const end = tex('logEnd', 64, 64, (c, w, h) => { c.fillStyle = '#c8a070'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(120,80,40,.6)'; for (let r = 3; r < 32; r += 4) { c.beginPath(); c.arc(w / 2 + 3, h / 2 + 2, r, 0, 7); c.stroke(); } c.fillStyle = '#5a3a22'; c.fillRect(0, 0, w, 4); });
  const bark = toon('#5a3a22'), endM = toon('#fff', { map: end }), logGeo = new Cyl(.1, .11, .9, 7, 1, false, 0, Math.PI * 1.5).rotateX(Math.PI / 2);
  for (let r = 0; r < 4; r++) for (let k = 0; k < 7; k++) { const l = new THREE.Mesh(logGeo, [bark, endM, endM]); l.position.set(-.66 + k * .22 + (r % 2) * .1, .12 + r * .2, 0); l.rotation.z = rnd(0, 6.3); grp.add(l); }
  const wood = toon('#6a4a2a');
  for (const sx of [-.85, .85]) { const p = new THREE.Mesh(new Box(.08, 1.3, .08), wood); p.position.set(sx, .65, -.45); grp.add(p); const p2 = p.clone(); p2.position.z = .45; grp.add(p2); }
  const roof = new THREE.Mesh(new Box(2, .05, 1.2), toon('#5a5f66')); roof.position.y = 1.32; roof.rotation.x = .12; grp.add(roof);
  const sg = tex('firewoodSign', 256, 128, (c, w, h) => { grain(c, w, h, '#d8c8a0', 20); words(c, 'FIREWOOD $5', w / 2, h * .38, 30, '#5a2a12', '"Permanent Marker", cursive'); words(c, 'honor system · Lorraine is watching', w / 2, h * .75, 15, '#5a2a12', '"Permanent Marker", cursive'); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(.9, .45), toon('#fff', { map: sg, side: THREE.DoubleSide })); sign.position.set(0, 1.05, .5); grp.add(sign);
  const can = new THREE.Mesh(new Cyl(.08, .08, .18, 10), chrome()); can.position.set(.7, .92, .4); grp.add(can);
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 0, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.9, .7, .5)), new CANNON.Vec3(0, .7, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0);
  b.collisionResponse = false; g.W.addBody(b); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 20, fragile: 1.5, name: 'Firewood rack', mat: 'wood', points: 40, size: 1, centerOff: V(0, .6, 0),
    onBreak(br) {
      const c = grp.position.clone().add(V(0, .6, 0)), by = br.fragileBy?.velocity || { x: 0, z: 0 };
      g.S.remove(grp); g.W.removeBody(b);
      for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(logGeo, [bark, endM, endM]); m.position.copy(c).add(V(rnd(-.7, .7), rnd(-.3, .4), rnd(-.3, .3))); const lb = new CANNON.Body({ mass: 4, material: g.mats.debris }); lb.addShape(new CANNON.Box(new CANNON.Vec3(.1, .1, .45))); lb.position.copy(m.position); lb.velocity.set(by.x * .4 + rnd(-3, 3), rnd(2, 6), by.z * .4 + rnd(-3, 3)); lb.angularVelocity.set(rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)); lb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, lb); }
      splinter(g, c, 4, wood, 1.2, .8); sfx.woodBurst?.(c, 1.1);
    } });
}
// the outhouse: board-and-batten, a crescent moon in the door. Wood: it bursts. Someone might have been in it.
export function outhouse(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z), z); grp.rotation.y = yaw;
  const boards = tex('outhouse', 128, 256, (c, w, h) => { grain(c, w, h, '#8a6a48', 30); for (let x2 = 0; x2 < w; x2 += 16) { c.fillStyle = 'rgba(30,20,10,.4)'; c.fillRect(x2, 0, 3, h); } });
  const door = tex('outhouseDoor', 128, 256, (c, w, h) => { grain(c, w, h, '#7a5a3a', 30); c.fillStyle = '#1a120a'; c.beginPath(); c.arc(w / 2, h * .16, 14, 0, 7); c.fill(); c.fillStyle = '#7a5a3a'; c.beginPath(); c.arc(w / 2 + 7, h * .15, 13, 0, 7); c.fill();
    c.fillStyle = '#3a2a1a'; c.fillRect(w * .1, h * .3, w * .8, 6); c.fillRect(w * .1, h * .7, w * .8, 6); c.save(); c.translate(w / 2, h / 2); c.rotate(-.75); c.fillRect(-w * .45, -3, w * .9, 6); c.restore();
    words(c, 'OCCUPIED', w / 2, h * .9, 14, '#c4161c'); });
  const wm = toon('#fff', { map: boards }), dm = toon('#fff', { map: door });
  const box = new THREE.Mesh(new Box(1.2, 2.2, 1.2), [wm, wm, wm, wm, dm, wm]); box.position.y = 1.1; addOutline(box, .02); grp.add(box);
  const roof = new THREE.Mesh(new Box(1.45, .08, 1.5), toon('#4a3a2a')); roof.position.y = 2.28; roof.rotation.x = -.18; grp.add(roof);
  const vent = new THREE.Mesh(new Cyl(.06, .06, .5, 8), toon('#5a5f66')); vent.position.set(.35, 2.5, -.3); grp.add(vent);
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 0, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.6, 1.1, .6)), new CANNON.Vec3(0, 1.1, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0);
  b.collisionResponse = false; g.W.addBody(b); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 30, fragile: 3, name: 'Outhouse', mat: 'wood', points: 150, size: 1.2, centerOff: V(0, 1, 0),
    onBreak(br) {
      const c = grp.position.clone().add(V(0, 1.1, 0)), by = br.fragileBy?.velocity || { x: 0, z: 0 };
      g.S.remove(grp); g.W.removeBody(b); splinter(g, c, 9, toon('#8a6a48'), 2, 1.2);
      // the door, still on its own, cartwheels off
      const dmesh = new THREE.Mesh(new Box(.9, 1.9, .06), [toon('#7a5a3a'), toon('#7a5a3a'), toon('#7a5a3a'), toon('#7a5a3a'), dm, dm]); dmesh.position.copy(c);
      const db = new CANNON.Body({ mass: 8, material: g.mats.debris }); db.addShape(new CANNON.Box(new CANNON.Vec3(.45, .95, .03))); db.position.copy(c); db.velocity.set(by.x * .5 + rnd(-2, 2), rnd(5, 8), by.z * .5 + rnd(-2, 2)); db.angularVelocity.set(rnd(-6, 6), rnd(-6, 6), rnd(-6, 6)); db.userData = { ignoreDamage: true }; g.add(dmesh); g.onDebris(dmesh, db);
      // the roll of paper, unspooling as it goes
      const roll = new THREE.Mesh(new Cyl(.07, .07, .12, 10).rotateZ(Math.PI / 2), toon('#f8f8f0')); roll.position.copy(c); const rb = new CANNON.Body({ mass: .2, material: g.mats.debris }); rb.addShape(new CANNON.Sphere(.08)); rb.position.copy(c); rb.velocity.set(rnd(-4, 4), rnd(6, 9), rnd(-4, 4)); rb.userData = { ignoreDamage: true }; g.add(roll); g.onDebris(roll, rb);
      for (let i = 0; i < 12; i++) g.fx.emit('dust', c.clone(), { vel: V(rnd(-3, 3), rnd(1, 4), rnd(-3, 3)), size: .6, grow: 2, life: 1.2, tint: '#9a8060' });
      sfx.woodBurst?.(c, 1.3);
      const f = br.fragileBy && g.fighters?.find(f => f.truck?.body === br.fragileBy); if (f?.human) g.say(pick(['Somebody was in there.', 'It said OCCUPIED.', 'Nobody saw anything.']));
    } });
}
// a vintage "canned ham" camper: rounded two-tone body, a striped awning, a dent-able shell. Heavy, but it rolls.
export function camper(g, x, z, yaw = 0, col = pick(['#5ac8c8', '#e8a020', '#d0504a', '#7ab060'])) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + 1.35, z); grp.rotation.y = yaw;
  const side = tex('camper' + col, 512, 256, (c, w, h) => {
    c.fillStyle = '#f4ecd8'; c.fillRect(0, 0, w, h); c.fillStyle = col; c.fillRect(0, h * .55, w, h * .45); c.fillStyle = '#c8ccd2'; c.fillRect(0, h * .52, w, h * .05);
    c.fillStyle = '#1e2a34'; c.fillRect(w * .1, h * .22, w * .22, h * .22); c.fillRect(w * .62, h * .22, w * .26, h * .22); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(w * .12, h * .24, w * .05, h * .18);
    c.fillStyle = '#f4ecd8'; c.fillRect(w * .4, h * .18, w * .14, h * .75); c.strokeStyle = '#8a8a8a'; c.lineWidth = 3; c.strokeRect(w * .4, h * .18, w * .14, h * .75); c.fillStyle = '#1e2a34'; c.beginPath(); c.arc(w * .47, h * .33, 12, 0, 7); c.fill();
    words(c, 'Shasta-ish', w * .22, h * .72, 28, '#f4ecd8', '"Permanent Marker", cursive');
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(120,80,40,${rnd(0, .15)})`; c.fillRect(rnd(0, w), rnd(h * .5, h), rnd(2, 8), rnd(1, 3)); }
  });
  const sm = toon('#fff', { map: side, vc: true }), cm = toon('#f4ecd8', { vc: true });
  const shell = deformable(new THREE.Mesh(new Box(2.1, 2.1, 4.2, 4, 4, 8, { r: .55 }), [sm, sm, cm, toon('#3a3a3a', { vc: true }), cm, cm])); // the paint wraps over the rounded ends
  grp.add(shell);
  const tongue = new THREE.Mesh(new Box(.12, .12, 1.4), toon('#3a3a3a')); tongue.position.set(0, -.95, 2.7); grp.add(tongue);
  const jack = new THREE.Mesh(new Cyl(.05, .05, .5, 6), chrome()); jack.position.set(0, -1.15, 3.2); grp.add(jack);
  const gas = new THREE.Mesh(new Cyl(.18, .18, .55, 10), toon('#f4f4f0')); gas.position.set(0, -.6, 2.3); grp.add(gas);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new Cyl(.36, .36, .2, 16).rotateZ(Math.PI / 2), toon('#151515')); w.position.set(s * .98, -1.0, -.2); grp.add(w); const hub = new THREE.Mesh(new Cyl(.16, .16, .22, 12).rotateZ(Math.PI / 2), chrome()); hub.position.copy(w.position); grp.add(hub); }
  // striped awning out the door side
  const aw = tex('awning', 256, 64, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#f4ecd8' : col; c.fillRect(i * w / 8, 0, w / 8, h); } });
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6), toon('#fff', { map: aw, side: THREE.DoubleSide })); awn.position.set(1.85, .55, .3); awn.rotation.set(0, Math.PI / 2, 0); awn.rotateX(-1.25); grp.add(awn);
  for (const zz of [-.85, 1.45]) { const pole = new THREE.Mesh(new Cyl(.025, .025, 1.95, 5), chrome()); pole.position.set(2.5, -.4, zz); grp.add(pole); }
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 1100, material: g.mats.prop, angularDamping: .3 }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.05, 1.05, 2.1))); b.addShape(new CANNON.Box(new CANNON.Vec3(.1, .1, .7)), new CANNON.Vec3(0, -.95, 2.7));
  b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [shell], hp: 1e9, name: 'Camper', mat: 'metal', points: 200, size: 2, dentScale: 1.1 });
}
// bear-proof food locker: steel, heavy, and very much latched
export function bearBox(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + .55, z); grp.rotation.y = yaw;
  const t = tex('bearbox', 256, 128, (c, w, h) => { c.fillStyle = '#4a5a3a'; c.fillRect(0, 0, w, h); for (let x2 = 0; x2 < w; x2 += 10) { c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(x2, 0, 2, h); } c.fillStyle = '#f4ecd2'; c.fillRect(w * .08, h * .18, w * .84, h * .5); words(c, 'BEAR-RESISTANT', w / 2, h * .32, 20, '#3a2a1a'); words(c, 'LATCH IT. SERIOUSLY.', w / 2, h * .54, 14, '#c4161c'); for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(120,70,30,.3)'; c.fillRect(rnd(0, w), rnd(0, h), 3, 2); } });
  const gm = toon('#4a5a3a', { vc: true }), box = deformable(new THREE.Mesh(new Box(1.4, 1.1, .8, 4, 3, 2), [gm, gm, gm, gm, toon('#fff', { map: t, vc: true }), gm])); grp.add(box);
  for (const zz of [-.1, .1]) { const claw = new THREE.Mesh(new Box(.02, .4, .01), toon('#2a2a2a')); claw.position.set(.4 + zz, .1, .41); claw.rotation.z = .3; grp.add(claw); } // somebody tried
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 420, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.7, .55, .4))); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, deform: [box], hp: 1e9, name: 'Bear locker', mat: 'metal', points: 30, size: 1 });
}
// shepherd's-hook lantern post at a site; knocked flat, its glass globe pops
export function lanternPost(g, x, z) {
  const grp = new THREE.Group(); const y = groundY(g, x, z); grp.position.set(x, y, z); g.add(grp); noBake(g, grp);
  const iron = toon('#2a2a2e'), post = new THREE.Mesh(new Cyl(.03, .035, 1.9, 6), iron); post.position.y = .95; grp.add(post);
  const hook = new THREE.Mesh(new THREE.TorusGeometry(.18, .025, 4, 10, Math.PI), iron); hook.position.set(.18, 1.9, 0); grp.add(hook);
  const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd890').multiplyScalar(2.4) }); lm.userData.noBake = true;
  const lan = new THREE.Group(); lan.position.set(.36, 1.62, 0); grp.add(lan);
  lan.add(PO(new THREE.Mesh(new Cyl(.07, .07, .16, 10), lm), 0, 0, 0), PO(new THREE.Mesh(new Cone(.1, .08, 8), iron), 0, .12, 0), PO(new THREE.Mesh(new Cyl(.08, .08, .02, 8), iron), 0, -.09, 0));
  shadowAll(grp);
  let k = 0, on = false, dir = V(1, 0, 0);
  crushable(g, x, z, .4, (t, sp, d) => {
    on = true; dir.copy(d); lm.color.set('#332'); glassBurst(g, V(x + .36, y + 1.6, z), 8, .5, d); score(g, t, 15, 'Lantern', grp.position);
  }, { min: 1.5, mat: 'metal', update(dt) { if (!on || k >= 1) return; k = Math.min(1, k + dt * 2.5); const e = k * k; grp.rotation.set(dir.z * e * 1.45, 0, -dir.x * e * 1.45); } });
  return grp;
}
// a clothesline strung between two T-posts with the week's laundry on it. Drive through: the line snaps, laundry flies.
export function clothesline(g, x0, z0, x1, z1) {
  const y0 = groundY(g, x0, z0), y1 = groundY(g, x1, z1), len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0);
  const root = new THREE.Group(); root.position.set(x0, y0, z0); root.rotation.y = yaw; g.add(root); noBake(g, root);
  const wood = toon('#7a5a3a');
  for (const zz of [0, len]) { const p = new THREE.Mesh(new Box(.1, 2.1, .1), wood); p.position.set(0, 1.05 + (zz ? y1 - y0 : 0), zz); root.add(p); const t = new THREE.Mesh(new Box(.9, .08, .08), wood); t.position.set(0, 2.0 + (zz ? y1 - y0 : 0), zz); root.add(t); }
  const line = new THREE.Mesh(new Cyl(.008, .008, len, 3).rotateX(Math.PI / 2), toon('#e8e0cc')); line.position.set(.35, 1.95 + (y1 - y0) / 2, len / 2); root.add(line);
  const items = [], kinds = [['#f4f4f0', .5, .6], ['#2f6fb0', .55, .7], ['#c4161c', .35, .5], ['#e8b020', .25, .3], ['#f4c8d8', .3, .25], ['#2f8a4a', .6, .55], ['#f4f4f0', .15, .35], ['#3a3a40', .4, .8]];
  for (let i = 0, zz = .6; zz < len - .5; i++) { const [c, w, h] = kinds[i % kinds.length]; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), toon(c, { side: THREE.DoubleSide })); m.position.set(.35, 1.93 - h / 2 + (y1 - y0) * zz / len, zz + w / 2); m.rotation.y = Math.PI / 2; root.add(m); items.push(m); zz += w + rnd(.15, .4); }
  shadowAll(root);
  let t0 = 0;
  crushable(g, (x0 + x1) / 2, (z0 + z1) / 2, len / 2, (t, sp, dir) => {
    root.remove(line); score(g, t, 40, 'Laundry day', V(x0, y0 + 2, z0));
    for (const m of items) { const wp = m.getWorldPosition(V(0, 0, 0)), wq = m.getWorldQuaternion(new THREE.Quaternion()); root.remove(m); m.position.copy(wp); m.quaternion.copy(wq);
      const lb = new CANNON.Body({ mass: .4, material: g.mats.debris, linearDamping: .6, angularDamping: .3 }); lb.addShape(new CANNON.Box(new CANNON.Vec3(.2, .2, .02))); lb.position.copy(wp); lb.quaternion.copy(wq);
      lb.velocity.set(dir.x * sp * .6 + rnd(-2, 2), rnd(3, 7), dir.z * sp * .6 + rnd(-2, 2)); lb.angularVelocity.set(rnd(-4, 4), rnd(-4, 4), rnd(-4, 4)); lb.userData = { ignoreDamage: true }; g.add(m); g.onDebris(m, lb); }
    sfx.rustle?.(V(x0, y0 + 2, z0), .8); t0 = 1;
  }, { mat: 'cloth' });
  return root;
}
// a wooden routed sign on two posts; knocked over like any other sign post
export function woodSign(g, x, z, yaw, lines, o = {}) {
  const w = o.w || 3.4, h = o.h || 1.4, grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = yaw;
  const t = paint(512, Math.round(512 * h / w), (c, W, H) => { grain(c, W, H, o.board || '#7a4a2a', 26); c.strokeStyle = 'rgba(30,15,5,.6)'; c.lineWidth = 8; c.strokeRect(8, 8, W - 16, H - 16);
    lines.forEach(([txt, size, col], i) => words(c, txt, W / 2, H * (lines.length === 1 ? .5 : .24 + i * (.62 / (lines.length - 1))), size, col || '#f4e4b8', i ? 'Rubik, Arial' : 'Bungee, Impact')); });
  const board = new THREE.Mesh(new Box(w, h, .12), [toon('#5a3a22'), toon('#5a3a22'), toon('#5a3a22'), toon('#5a3a22'), toon('#fff', { map: t }), toon('#fff', { map: t })]); board.position.y = 1 + h / 2; addOutline(board, .02); grp.add(board);
  for (const s of [-1, 1]) { const p = new THREE.Mesh(new Box(.16, 1.2 + h, .16), toon('#5a3a22')); p.position.set(s * (w / 2 - .25), (1.2 + h) / 2, -.12); grp.add(p); }
  shadowAll(grp); g.add(grp);
  const b = g.solid(null, [[w / 2, .6 + h / 2, .12, V(0, .6 + h / 2, 0)]], { pos: grp.position, quat: grp.quaternion }); g.dyn.push({ obj: grp, body: b });
  return new Breakable(g, { obj: grp, body: b, hp: 999, name: o.name || 'Sign', mat: 'wood', points: o.points || 40, size: 1, centerOff: V(0, 1, 0), release: { mass: 60 } });
}
// a numbered site post (the little brown kind with a reflector): just tips over
export function sitePost(g, x, z, n) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z), z); g.add(grp); noBake(g, grp);
  const t = tex('site' + n, 64, 128, (c, w, h) => { grain(c, w, h, '#6a4a2a', 10); words(c, String(n), w / 2, h * .3, 34, '#f4e4b8'); c.fillStyle = '#ffb020'; c.beginPath(); c.arc(w / 2, h * .7, 8, 0, 7); c.fill(); });
  const p = new THREE.Mesh(new Box(.2, 1, .2), [toon('#6a4a2a'), toon('#6a4a2a'), toon('#5a3a22'), toon('#5a3a22'), toon('#fff', { map: t }), toon('#fff', { map: t })]); p.position.y = .5; grp.add(p); shadowAll(grp);
  let k = 0, on = false; const dir = V(0, 0, 0);
  crushable(g, x, z, .25, (t2, sp, d) => { on = true; dir.copy(d); sfx.thunk?.(grp.position, .5); }, { min: 1.5, update(dt) { if (!on || k >= 1) return; k = Math.min(1, k + dt * 4); grp.rotation.set(dir.z * k * 1.4, 0, -dir.x * k * 1.4); } });
  return grp;
}

// ---------- the drive-in's snack stand: a popcorn wagon ----------
// red-and-white candy-striped wagon with a glass case of popcorn and a kettle. Glass and wood: it doesn't stop you.
export function popcornCart(g, x, z, yaw = 0) {
  const grp = new THREE.Group(); grp.position.set(x, groundY(g, x, z) + .95, z); grp.rotation.y = yaw;
  const sideT = tex('popSide', 256, 128, (c, w, h) => { c.fillStyle = '#c4161c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd84a'; c.fillRect(0, h * .1, w, 4); c.fillRect(0, h * .86, w, 4); words(c, 'POPCORN', w / 2, h * .42, 40, '#fff'); c.font = 'italic 700 16px Georgia'; c.fillStyle = '#ffd84a'; c.textAlign = 'center'; c.fillText('fresh popped · 25¢ · butter extra', w / 2, h * .7); });
  const stripes = tex('popStripe', 256, 64, (c, w, h) => { for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#fff' : '#c4161c'; c.fillRect(i * w / 12, 0, w / 12, h); } for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? '#c4161c' : '#fff'; c.beginPath(); c.arc(i * w / 12 + w / 24, h, w / 24, Math.PI, 0); c.fill(); } });
  const red = toon('#c4161c'), side = toon('#fff', { map: sideT });
  const base = new THREE.Mesh(new Box(1.9, .9, 1.1), [side, side, red, red, side, side]); addOutline(base, .02); grp.add(base);
  const glassM = new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .22, roughness: .05 }); glassM.userData.noBake = true;
  const case_ = new THREE.Mesh(new Box(1.6, .9, .9, 1, 1, 1, { r: .02 }), glassM); case_.position.y = .9; grp.add(case_);
  const frame = toon('#ffd84a'); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(new Box(.05, .9, .05), frame); p.position.set(sx * .8, .9, sz * .45); grp.add(p); }
  // popcorn heaped in the case: an instanced pile of little puffs
  const puff = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.045, 0), toon('#fff6d0'), 220), mx = new THREE.Matrix4();
  for (let i = 0; i < 220; i++) { const px = rnd(-.75, .75), pz = rnd(-.4, .4), heap = .32 * (1 - Math.abs(px) / .9) * (1 - Math.abs(pz) / .5); mx.makeRotationFromEuler(new THREE.Euler(rnd(0, 3), rnd(0, 3), 0)).setPosition(px, .47 + rnd(0, heap), pz); puff.setMatrixAt(i, mx); puff.setColorAt(i, new THREE.Color(Math.random() < .2 ? '#ffe08a' : '#fff8e0')); }
  grp.add(puff);
  const kettle = new THREE.Mesh(new Ball(.22, 12, 8), chrome()); kettle.position.set(-.35, 1.15, 0); grp.add(kettle); const kl = new THREE.Mesh(new Cyl(.05, .05, .55, 6), chrome()); kl.position.set(-.35, 1.4, 0); grp.add(kl);
  const roof = new THREE.Mesh(new Cyl(.01, 1.3, .55, 4, 1).rotateY(Math.PI / 4).scale(1.3, 1, .85), toon('#fff', { map: stripes })); roof.position.y = 1.65; addOutline(roof, .02); grp.add(roof);
  const ball = new THREE.Mesh(new Ball(.09, 10, 8), toon('#ffd84a')); ball.position.y = 1.97; grp.add(ball);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.TorusGeometry(.42, .05, 6, 18), toon('#2a2a2a')); w.position.set(s * .55, -.48, .6); grp.add(w); for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new Box(.02, .82, .02), toon('#ffd84a')); sp.position.copy(w.position); sp.rotation.z = k * Math.PI / 4; grp.add(sp); } }
  const handle = new THREE.Mesh(new Cyl(.03, .03, 1.2, 6).rotateZ(Math.PI / 2), frame); handle.position.set(0, -.1, -.7); grp.add(handle);
  shadowAll(grp);
  const b = new CANNON.Body({ mass: 110, material: g.mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.95, .95, .55)), new CANNON.Vec3(0, .1, 0)); b.position.copy(grp.position); b.quaternion.setFromEuler(0, yaw, 0); b.allowSleep = true; g.dynamic(grp, b); b.sleep();
  return new Breakable(g, { obj: grp, body: b, keep: [puff], hp: 25, fragile: 3, name: 'Popcorn wagon', mat: 'glass', points: 150, size: 1.2,
    onBreak(br) {
      grp.updateMatrixWorld(); const c = grp.localToWorld(V(0, .9, 0)), by = br.fragileBy?.velocity || { x: 0, z: 0 };
      glassBurst(g, c, 26, 1, V(by.x, 0, by.z).normalize()); case_.visible = false; puff.visible = false;
      for (let i = 0; i < 90; i++) g.fx.emit('dust', c.clone().add(V(rnd(-.6, .6), rnd(-.2, .3), rnd(-.3, .3))), { vel: V(by.x * .3 + rnd(-4, 4), rnd(2, 7), by.z * .3 + rnd(-4, 4)), size: .1, grow: .02, life: rnd(1, 2), tint: '#fff2c8', grav: 8 }); // a blizzard of popcorn
      if (Math.random() < .5) g.say(pick(['Butter extra.', 'Free refills!', 'Snack bar is now closed.']));
    } });
}
