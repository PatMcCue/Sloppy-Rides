// The sky: a gradient dome, a sun or a moon where the level's light really comes from, twinkling stars,
// drifting cartoon clouds tinted for the hour, and now and then a flock of something crossing overhead.
// Everything but the birds rides along with the camera, so it reads as infinitely far away.
import * as THREE from 'three';
import { Box, Ball } from '../shape.js';
import { paint } from '../kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const R = 1900, K = R / 360; // dome radius: inside the camera's far plane (2200), behind the land and hills that run to the horizon (backdrop.js); K scales sizes picked for the old 360 m dome

function dome(o) {
  const t = paint(8, 512, (c, w, h) => {
    const gr = c.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, o.top); gr.addColorStop(.38, o.top2 || o.top);
    // the horizon melts into the haze: the land past the fence fades into the fog colour (o.ground), so the sky's
    // last few degrees do too, and there's no line where the world stops
    if (o.ground && o.haze !== false) { gr.addColorStop(.455, o.mid); gr.addColorStop(.5, o.ground); }
    else { gr.addColorStop(.5, o.mid); gr.addColorStop(.62, o.bot); }
    gr.addColorStop(1, o.ground || o.bot);
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new Ball(R, 40, 20), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, fog: false, depthWrite: false }));
  m.renderOrder = 50; return m; // last of the solid things: it only fills what nothing else covered
}

function glowTex(inner, outer) {
  return paint(256, 256, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, inner); g.addColorStop(.25, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
}
function sprite(tex, color, additive = false, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, fog: false, depthWrite: false, transparent: true, opacity, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
  s.material.userData.noBake = true; return s;
}

function moonTex() {
  return paint(256, 256, (c, w, h) => {
    const r = w * .46; c.save(); c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.clip();
    const g = c.createRadialGradient(w * .42, h * .4, r * .1, w / 2, h / 2, r); g.addColorStop(0, '#fffbea'); g.addColorStop(1, '#d8d2bc'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // maria and craters: soft grey blotches, a few rimmed pits
    for (const [x, y, rr] of [[.38, .36, .16], [.58, .3, .1], [.55, .55, .14], [.36, .62, .08], [.7, .64, .07]]) { c.fillStyle = 'rgba(150,145,130,.38)'; c.beginPath(); c.ellipse(w * x, h * y, w * rr, w * rr * .8, x * 4, 0, 7); c.fill(); }
    for (let i = 0; i < 16; i++) { const x = rnd(.2, .8) * w, y = rnd(.2, .8) * h, rr = rnd(3, 10); c.fillStyle = 'rgba(120,115,100,.35)'; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,240,.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x - 1, y - 1, rr, 3.6, 5.6); c.stroke(); }
    c.restore(); c.strokeStyle = 'rgba(40,40,60,.5)'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, r, 0, 7); c.stroke(); // a cartoon ink line
  });
}
function sunTex() {
  return paint(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * .46); g.addColorStop(0, '#fff'); g.addColorStop(.75, '#fff6d8'); g.addColorStop(.95, '#ffe0a0'); g.addColorStop(1, 'rgba(255,220,150,0)');
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w * .46, 0, 7); c.fill();
  });
}

// cartoon clouds: piled-up puffs, a lit top, a shaded belly and a thin ink line, painted in the hour's colors
function cloudTex(lit, shade, rim, seed) {
  return paint(512, 256, (c, w, h) => {
    const puffs = []; const n = 7 + (seed % 4);
    for (let i = 0; i < n; i++) { const u = i / (n - 1); puffs.push([w * (.12 + u * .76) + rnd(-12, 12), h * (.62 - Math.sin(u * Math.PI) * rnd(.18, .3)), rnd(34, 62) * (1 - Math.abs(u - .5) * .6)]); }
    // a scalloped belly instead of a flat base, so a cloud half off the top of the screen still reads as a cloud
    const base = []; for (let k = 0; k < 9; k++) { const u = k / 8; base.push([w * (.16 + u * .68), h * (.66 + Math.sin(k * 2.3 + seed) * .03), 20 + Math.sin(u * Math.PI) * 14 + ((k * 7 + seed) % 5) * 2]); }
    const blob = (dx, dy, grow) => { c.beginPath(); for (const [x, y, r] of [...puffs, ...base]) { c.moveTo(x + dx + r + grow, y + dy); c.arc(x + dx, y + dy, r + grow, 0, 7); } };
    c.fillStyle = 'rgba(20,16,40,.35)'; blob(0, 0, 3); c.fill();          // ink line
    c.fillStyle = shade; blob(0, 0, 0); c.fill();                           // belly
    c.save(); blob(0, 0, 0); c.clip();
    if (rim) { c.fillStyle = rim; blob(-3, -9, -2); c.fill(); }             // a bright edge where the light catches
    c.fillStyle = lit; blob(-6, -14, -4); c.fill();                         // lit tops
    c.restore();
  });
}

// birds: a little body and two wings that flap; silhouettes against the sky
const WING = new THREE.PlaneGeometry(.9, .32).translate(.45, 0, 0).rotateX(-Math.PI / 2);
const BODY = new Box(.18, .14, .6);
function bird(color, scale) {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }); mat.userData.noBake = true;
  const b = new THREE.Group(), w1 = new THREE.Mesh(WING, mat), w2 = new THREE.Mesh(WING, mat); w2.scale.x = -1;
  b.add(new THREE.Mesh(BODY, mat), w1, w2); b.scale.setScalar(scale); return { b, w1, w2 };
}
const FLOCKS = {
  crows: { color: '#1a1420', scale: 1.1, n: [3, 7], speed: [10, 13], flap: 9, form: 'loose', alt: [24, 42] },
  geese: { color: '#2a2622', scale: 1.5, n: [5, 11], speed: [12, 15], flap: 6, form: 'vee', alt: [34, 55] },
  bats: { color: '#0c0a14', scale: .8, n: [4, 9], speed: [8, 12], flap: 22, form: 'bats', alt: [14, 30] },
  gulls: { color: '#f4f0e8', scale: 1.3, n: [2, 5], speed: [8, 11], flap: 5, form: 'loose', alt: [20, 36] },
  pigeons: { color: '#6a6a78', scale: .75, n: [6, 14], speed: [9, 12], flap: 12, form: 'loose', alt: [12, 26] },
};

export function sky(g, o) {
  const grp = new THREE.Group(); grp.name = 'sky'; g.add(grp); (g.noBake || (g.noBake = [])).push(grp);
  grp.add(dome(o));
  const dir = (g.skyDir = (o.dir || g.sunDir || V(0, 1, 0)).clone().normalize());

  // stars, in three sets that twinkle out of step
  const starSets = [];
  if (o.stars) for (let s = 0; s < 3; s++) {
    const pos = [];
    for (let i = 0; i < o.stars / 3; i++) { const u = Math.random() * Math.PI * 2, el = Math.asin(Math.pow(Math.random(), .6)) ; if (el < .08) continue; pos.push(Math.cos(u) * Math.cos(el) * R * .97, Math.sin(el) * R * .97, Math.sin(u) * Math.cos(el) * R * .97); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: '#fffbe8', size: [1.4, 2, 2.8][s], sizeAttenuation: false, fog: false, transparent: true, depthWrite: false });
    const pts = new THREE.Points(geo, m); pts.renderOrder = -9; grp.add(pts); starSets.push(m);
  }

  // the sun or the moon, with a glow; sized so it reads, not to scale
  if (o.body) {
    const at = dir.clone().multiplyScalar(R * .9);
    const isMoon = o.body === 'moon', size = o.bodySize || (isMoon ? 34 : 46);
    const glow = sprite(glowTex(o.glowInner || (isMoon ? 'rgba(200,210,255,.45)' : 'rgba(255,230,170,.9)'), o.glowOuter || (isMoon ? 'rgba(120,140,220,.12)' : 'rgba(255,150,80,.35)')), '#fff', true);
    glow.scale.setScalar(size * K * (isMoon ? 5 : 7)); glow.position.copy(at); glow.renderOrder = -8;
    const disc = sprite(isMoon ? moonTex() : sunTex(), new THREE.Color(o.bodyColor || '#fff').multiplyScalar(isMoon ? 1.25 : 2.6));
    disc.scale.setScalar(size * K); disc.position.copy(at); disc.renderOrder = -7;
    grp.add(glow, disc);
  }

  // clouds: a ring of billboards at several heights that drifts slowly around
  const clouds = new THREE.Group(); grp.add(clouds);
  if (o.clouds) {
    const C = o.clouds, texs = [0, 1, 2, 3].map(i => cloudTex(C.lit, C.shade, C.rim, i));
    for (let i = 0; i < C.n; i++) {
      const a = Math.random() * Math.PI * 2, el = rnd(C.el?.[0] ?? .05, C.el?.[1] ?? .42), d = R * rnd(.72, .88);
      const s = sprite(texs[i % 4], '#fff', false, C.opacity ?? 1); const w = rnd(70, 140) * K * (1 - el * .6);
      s.scale.set(w, w * .5, 1); s.position.set(Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d); s.renderOrder = -6 + (el < .15 ? -1 : 0);
      clouds.add(s);
    }
  }

  // flocks
  const kind = FLOCKS[o.birds], flocks = []; let nextFlock = rnd(3, 9);
  function launch() {
    const B = g.bounds || { x: 90, z: 80 }, n = Math.round(rnd(...kind.n)), a = Math.random() * Math.PI * 2, span = Math.max(B.x, B.z) * 1.7;
    const from = V(Math.cos(a) * span, rnd(...kind.alt), Math.sin(a) * span), to = V(-from.x + rnd(-40, 40), from.y + rnd(-6, 6), -from.z + rnd(-40, 40));
    const v = to.clone().sub(from).normalize().multiplyScalar(rnd(...kind.speed)), right = V(-v.z, 0, v.x).normalize(), back = v.clone().normalize().negate();
    const birds = [];
    for (let i = 0; i < n; i++) {
      const bd = bird(kind.color, kind.scale * rnd(.85, 1.15)); g.add(bd.b);
      let off;
      if (kind.form === 'vee') { const side = i % 2 ? 1 : -1, k = Math.ceil(i / 2); off = right.clone().multiplyScalar(side * k * 2.6).addScaledVector(back, k * 2.4); }
      else off = V(rnd(-6, 6), rnd(-2.5, 2.5), rnd(-6, 6));
      birds.push({ ...bd, off, ph: Math.random() * 7, glide: 0 });
    }
    flocks.push({ pos: from, v, birds, life: span * 2.4 / v.length() });
  }

  let t = 0;
  (g.tickers || (g.tickers = [])).push(dt => {
    t += dt; const cp = g.cam.position; grp.position.set(cp.x, cp.y, cp.z);
    clouds.rotation.y += dt * (o.clouds?.drift ?? .004);
    starSets.forEach((m, i) => { m.opacity = .55 + .45 * Math.sin(t * (1.3 + i * .9) + i * 2); });
    if (kind && (nextFlock -= dt) <= 0) { if (flocks.length < 2) launch(); nextFlock = rnd(14, 32); }
    for (let f = flocks.length - 1; f >= 0; f--) {
      const F = flocks[f]; F.pos.addScaledVector(F.v, dt); F.life -= dt; const yaw = Math.atan2(F.v.x, F.v.z);
      for (const b of F.birds) {
        let p = F.pos.clone().add(b.off);
        if (kind.form === 'bats') p.add(V(Math.sin(t * 3.1 + b.ph) * 3, Math.sin(t * 4.3 + b.ph * 2) * 1.6, Math.cos(t * 2.7 + b.ph) * 3)); // bats never fly straight
        else p.y += Math.sin(t * .8 + b.ph) * .5;
        b.b.position.copy(p); b.b.rotation.set(0, yaw, kind.form === 'bats' ? Math.sin(t * 5 + b.ph) * .5 : 0);
        // flap, with a glide now and then for the big birds
        if (kind.form !== 'bats' && Math.sin(t * .6 + b.ph) > .55) b.glide = Math.min(1, b.glide + dt * 3); else b.glide = Math.max(0, b.glide - dt * 3);
        const fl = Math.sin(t * kind.flap + b.ph) * .7 * (1 - b.glide) + .08; b.w1.rotation.z = fl; b.w2.rotation.z = -fl;
      }
      if (F.life <= 0) { for (const b of F.birds) { b.b.parent?.remove(b.b); b.w1.material.dispose(); } flocks.splice(f, 1); }
    }
  });
  return grp;
}

// rain or snow: streaks (or flakes) falling in a box around the camera, wrapping as they land
export function precip(g, { n = 1500, speed = [22, 30], len = .55, color = '#9ab0d0', opacity = .35, wind = [0, 0], flutter = 0, flakes = false } = {}) {
  const drops = []; for (let i = 0; i < n; i++) drops.push([rnd(-40, 40), rnd(0, 30), rnd(-40, 40), rnd(...speed), Math.random() * 7]);
  let obj, pos;
  if (flakes) {
    pos = new Float32Array(n * 3); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    obj = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: .16, transparent: true, opacity, depthWrite: false }));
  } else {
    pos = new Float32Array(n * 6); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  }
  obj.material.userData.noBake = true; obj.frustumCulled = false; g.add(obj); (g.noBake || (g.noBake = [])).push(obj);
  let t = 0;
  (g.tickers || (g.tickers = [])).push(dt => {
    t += dt; const c = g.cam.position, [wx, wz] = wind;
    for (let i = 0; i < n; i++) {
      const d = drops[i]; d[1] -= d[3] * dt; d[0] += (wx + Math.sin(t * 1.3 + d[4]) * flutter) * dt; d[2] += (wz + Math.cos(t * 1.1 + d[4]) * flutter) * dt;
      if (d[1] < 0) { d[1] += 30; d[0] = rnd(-40, 40); d[2] = rnd(-40, 40); }
      const x = c.x + d[0], y = c.y - 12 + d[1], z = c.z + d[2];
      if (flakes) { const o = i * 3; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; }
      else { const o = i * 6; pos[o] = x; pos[o + 1] = y; pos[o + 2] = z; pos[o + 3] = x + wx * .03; pos[o + 4] = y + len; pos[o + 5] = z + wz * .03; }
    }
    obj.geometry.attributes.position.needsUpdate = true;
  });
  return obj;
}
