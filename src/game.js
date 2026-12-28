// One match on one level: scene, physics, props, every truck in it, weapons, pickups, explosions, score.
import { edges, inside } from './bounds.js';
import { leafy } from './surface.js';
import { LOWMEM } from './lowmem.js';
import * as THREE from 'three';
import { Box } from './shape.js';
import { placeQuirks } from './quirks.js';
import { dressLevel } from './dress.js';
import { vetCars } from './cars.js';
import { groundGrain, scatter, contactShadows } from './detail.js';
import { surfaceSampler, TyreMarks } from './tyremarks.js';
import { growPlants } from './plants.js';
import { GrassCarpet } from './grass.js';
import { bake } from './bake.js';
import { syncBody } from './kit.js';
import { heard, Engine, tyres, music, audioReady, engineSamplesReady, engineSamplesLoading, engineStart } from './audio.js';
import * as CANNON from 'cannon-es';
import { boxMoved } from './fastloop.js';
import { FX, sfx } from './fx.js';
import { Truck, truckKit } from './truck.js';
import { Loadout, updateShots, updateMines } from './weapons.js';
import { Pickups } from './pickups.js';
import { Bot } from './bot.js';
import { scatterPuddles, puddle, soakPuddle, puddleWarm } from './props.js';
import { initWater, waterTick } from './waterkit.js';
import { geyserMesh } from './water.js';
import { updateMud } from './mud.js';
import { horizon } from './levels/horizons.js';
import { Sauce } from './sauce.js';
import { rumble } from './rumble.js';
import { airTick } from './airtime.js';
import { glideTrucks } from './glance.js';
import { vetProps } from './vetprops.js'; // how a truck slides off scenery
import { pops } from './hitfx.js';
import { Trails, shotColor } from './trails.js';
import { StoryRun } from './story.js';
import { Dish } from './dish.js';

// Small things (bolts, cans, trim, lettering) cost a shadow-map draw each but their shadows are a few pixels:
// only meshes bigger than about a basketball cast. Baked meshes are left alone (they're one call either way).
const _s = new THREE.Vector3(); const _gap = new THREE.Vector3(), _gapQ = new THREE.Quaternion();
export function trimShadows(root, minR = .42) {
  let n = 0;
  root.traverse(o => {
    if (!o.isMesh || !o.castShadow || o.userData.baked) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    o.getWorldScale(_s);
    if (g.boundingSphere.radius * Math.max(_s.x, _s.y, _s.z) < minR) { o.castShadow = false; n++; }
  });
  return n;
}
// A prop made of many pieces casts from its two biggest; the rest of its shadow is lost in theirs.
// Outlines on pieces smaller than a fist are a pixel wide anyway, so those go too.
function slimProp(obj) {
  const casters = [];
  obj.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o.getWorldScale(_s);
    const r = g.boundingSphere.radius * Math.max(_s.x, _s.y, _s.z);
    if (o.userData.outline && r < .1) o.visible = false;
    else if (o.castShadow && !o.userData.outline) casters.push([r, o]);
  });
  casters.sort((a, b) => b[0] - a[0]).slice(2).forEach(([, o]) => { o.castShadow = false; });
}

let _slickTex = null;
function slickTex() { // brine: a green sheen with floating pickle slices and dill fronds
  if (_slickTex) return _slickTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, 'rgba(150,180,70,.75)'); gr.addColorStop(.75, 'rgba(120,160,60,.6)'); gr.addColorStop(1, 'rgba(120,160,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18; i++) { const a = Math.random() * 7, r = Math.random() * 90, x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    g.fillStyle = '#4f7a2a'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = '#b9c96a'; g.beginPath(); g.arc(x, y, 6.5, 0, 7); g.fill(); g.fillStyle = '#e8e2b0'; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.6) * 3, y + Math.sin(k * 1.6) * 3, 1.2, 0, 7); g.fill(); } }
  g.strokeStyle = 'rgba(60,100,30,.8)'; g.lineWidth = 1.5; for (let i = 0; i < 12; i++) { const x = 40 + Math.random() * 176, y = 40 + Math.random() * 176; g.beginPath(); for (let k = 0; k < 8; k++) { g.moveTo(x, y + k * 3); g.lineTo(x + (k % 2 ? 7 : -7), y + k * 3 - 4); } g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 30; i++) { g.beginPath(); g.ellipse(30 + Math.random() * 196, 30 + Math.random() * 196, 6, 2, Math.random() * 3, 0, 7); g.fill(); }
  _slickTex = new THREE.CanvasTexture(c); _slickTex.colorSpace = THREE.SRGBColorSpace; return _slickTex;
}
const DEBRIS = 8; // collision group for anything that fell off something
const _off = new THREE.Vector3();
export const LIGHT = 32; // collision group for light props a truck shoves aside (see squeezeProps)

const HOLD = { throttle: 0, steer: 0, brake: true, fire1: false, fire2: false, special: false, flip: false, nav: {} };
// what a rival yells after boosting into you
const BOOST_LINES = ['Coming through, hot!', 'Nitrous and nacho cheese!', 'Order up, express lane!', 'Sorry! Not sorry!', 'Beep beep, comin\' in!', 'That\'s a rush order.', 'Fast food, baby!'];
// Free drive's rivals: parked where they spawned, engines idling, never firing
const PARKED_OUT = { throttle: 0, steer: 0, brake: true, fire1: false, fire2: false, special: false, boost: false };
const PARKED = { think: () => PARKED_OUT };

const _cv = new CANNON.Vec3();
export class Game {
  constructor({ level, player, player2 = null, players = null, rivals = [], camera, fragLimit = 5, timeLimit = 300, skillBoost = 0, rules = {} }) {
    this.skillBoost = skillBoost; this.rules = rules; this.cleanups = [];
    this.live = 0; this.stat = { dealt: 0, taken: 0, hit1: null, wreck1: null, died1: null }; // player one's fight, for the play stats (metrics match_end)
    if (rules.fragLimit) fragLimit = rules.fragLimit; if (rules.timeLimit) timeLimit = rules.timeLimit;
    if (rules.free) { fragLimit = Infinity; timeLimit = Infinity; } // Free drive: no clock, no score to reach
    this.level = level; this.cam = camera; this.fragLimit = fragLimit; this.timeLimit = timeLimit;
    const S = (this.S = new THREE.Scene());
    const W = (this.W = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) }));
    W.broadphase = new CANNON.SAPBroadphase(W); W.allowSleep = true; W.solver.iterations = 10;
    // cannon's default contact bookkeeping is a triangle of n*(n-1)/2 flags that it wipes before every physics step: with
    // a level's thousand-odd bodies that wipe alone was the biggest single cost of the game's logic (14% of a frame's
    // JavaScript, three times a frame). This one remembers only the pairs that actually touched, keyed by body id.
    W.collisionMatrix = new CANNON.ObjectCollisionMatrix(); W.collisionMatrixPrevious = new CANNON.ObjectCollisionMatrix();
    const mats = (this.mats = { ground: new CANNON.Material('ground'), chassis: new CANNON.Material('chassis'), debris: new CANNON.Material('debris'), prop: new CANNON.Material('prop') });
    W.defaultContactMaterial.friction = .4;
    W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.chassis, { friction: .25, restitution: .05 }));
    W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.debris, { friction: .55, restitution: .3 }));
    W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.prop, { friction: .5, restitution: .15 }));
    W.addContactMaterial(new CANNON.ContactMaterial(mats.chassis, mats.chassis, { friction: .06, restitution: .2 })); // trucks pressed together slide past each other instead of gripping (Pat 2026-12-19: they stuck side by side)
    W.addContactMaterial(new CANNON.ContactMaterial(mats.chassis, mats.prop, { friction: .12, restitution: .1 })); // a truck's belly slides off loose junk rather than gripping it
    const floor = (this.floor = new CANNON.Body({ mass: 0, material: mats.ground })); floor.addShape(new CANNON.Plane());
    floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0); floor.collisionFilterGroup = 2; floor.userData = { isFloor: true }; W.addBody(floor);

    this.fx = new FX(S, 0); this.fx.panelGap = p => this.panelGap(p); this.trails = pops.shots = new Trails(S); // ribbons behind shots (trails.js)
    this.dyn = []; this.debris = []; this.breakables = []; this.mines = []; this.shots = []; this.geysers = []; this.wrecks = []; this.slicks = []; this.timers = []; this.fires = [];
    this.time = 0; this.feed = []; this.combo = { n: 0, t: 0 }; this.over = false;
    this.heightAt = () => 0; // flat unless a level brings terrain
    this.bounds = { x: 80, z: 60 }; this.spawn = { pos: new THREE.Vector3(0, 1.4, 0), yaw: 0 }; this.spawns = null; this.pickupSpots = [];
    const pre = new Set(S.children);
    initWater(this); // levels register their water with this.addWater (waterkit.js)
    const gq = (this.gq = (() => { try { return { high: 1, medium: .7, low: .35 }[JSON.parse(localStorage.getItem('fryhard.settings'))?.gfx] ?? 1; } catch (e) { return 1; } })());
    level.build(this); horizon(this); dressLevel(this); placeQuirks(this); level.mudPits?.(this); // mud last, so it finds ground nothing else took
    if (rules.story?.dish) this.dish = new Dish(this, rules.story.dish); // a story stop's thing to smash
    vetCars(this); // parked cars that ended up inside a ramp, a rock or each other move over or go
    vetProps(this); // and so do props standing in a wall, a step or each other (vetprops.js)
    if (!this.puddles) { this.pudWarm = puddleWarm(this); (this.warmups || (this.warmups = [])).push(this.pudWarm); }
    if (level.puddles) scatterPuddles(this, level.puddles.n, level.puddles.rects, level.puddles.size);
    groundGrain(this, gq > .5 ? level.grain ?? .55 : 0);
    try { this.surface = surfaceSampler(this); } catch (e) { console.warn('surface sampler', e); this.surface = null; } // what's under each tyre (read before the scenery is welded)
    scatter(this, gq);
    growPlants(this, gq); // the lot's own wild plants (plants.js)
    // what a spinning tyre throws up here: rubber smoke on blacktop, dust on dirt, powder on the lake
    this.fx.tyre = level.id === 'lake' ? '#eef3f8' : level.surface === 'asphalt' ? null : '#b49a78';
    if (level.id === 'stadium') { this.fx.wind.x *= .2; this.fx.wind.z *= .2; } // indoors: only the air handlers stir it
    leafy(S); // crowns and bushes get the leafy shading (surface.js)
    globalThis.__fh?.preBake?.(this); // test hook: look at the level before its scenery is welded together
    // weld the level's fixed scenery into a few big meshes (props and anything that moves stay separate)
    const bs = bake(S, { keep: [...pre, ...this.breakables.map(b => b.obj), ...this.dyn.map(d => d.obj), ...(this.noBake || [])] });
    this.bakeStats = bs; S.updateMatrixWorld(true); this.shadowTrim = trimShadows(S); for (const b of this.breakables) slimProp(b.obj); for (const d of this.dyn) if (d.obj) slimProp(d.obj);
    this.pickups = new Pickups(this, this.pickupSpots);
    this.sauce = new Sauce(this); // meatball noodles and sauce trails (made after the bake so it stays live)
    if (this.surface) this.marks = new TyreMarks(this, this.surface, gq); // skid marks, ruts and torn turf: one draw call for the lot
    if (this.surface && gq > .5) { this.grass = new GrassCarpet(this, this.surface, gq); const tr = this.trample; this.trample = (x, z, r) => { tr?.(x, z, r); this.grass.trample(x, z, r); }; } // blades standing up out of painted grass near each player
    for (const b of W.bodies) if (b.type === CANNON.Body.DYNAMIC && b.allowSleep) b.sleep(); // props wait to be hit
    // on rolling terrain, light props use the cheap ground check too (heavy ones keep real terrain collision)
    this.liteProps = this.terrainBody ? W.bodies.filter(b => b.type === CANNON.Body.DYNAMIC && b.mass < 200) : [];
    for (const b of this.liteProps) b.collisionFilterMask = ~16;
    // heavy ones (parked cars, released poles) do collide with the heightfield, but a box corner can push through it on a
    // slope and the car sits half sunk (Pat's note, 2026-12-20): settleHeavy lifts any corner it finds under the ground
    this.heavyProps = this.terrainBody ? W.bodies.filter(b => b.type === CANNON.Body.DYNAMIC && b.mass >= 200 && !b.userData?.truck && b.collisionFilterGroup !== 4) : [];
    // light props (drums, crates, benches, picnic tables, split-rail fence: under 200 kg) are things a truck shoves,
    // smashes or rolls over, never something it perches on. They get their own group: the wheels' rays don't climb
    // them, and one that ends up under the chassis is squeezed out the side (squeezeProps). Heavy stuff (junk cars,
    // round bales, containers) stays a real obstacle.
    for (const b of W.bodies) if (b.type === CANNON.Body.DYNAMIC && b.mass > 0 && b.mass < 200 && b.collisionFilterGroup === 1) b.collisionFilterGroup = LIGHT;
    // parked cars too: the chassis still hits them square (Breakable.ram shoves them aside), but the wheels never
    // drive up onto a hood and leave the truck perched there
    for (const b of W.bodies) if (b.userData?.car && b.collisionFilterGroup === 1) b.collisionFilterGroup = LIGHT;
    this.rams = [];
    // low light props (an upturned canoe, a kayak, a cooler) sit under a truck's belly line: the chassis would sail
    // over them and the wheels' rays ignore them, so they'd be ghosts. puntProps kicks them away instead.
    this.punts = W.bodies.filter(b => b.collisionFilterGroup === LIGHT && !b.userData?.car);
    W.addEventListener('postStep', () => { this.squeezeProps(); this.settleRams(); this.puntProps(); this.unglue(); this.pressProps(); glideTrucks(this); });

    this.vetSpawns(); // every spawn faces open ground, not a wall a truck length away
    players = players || [player, ...(player2 ? [player2] : [])]; const humans = players.length;
    this.fighters = [...players, ...rivals].map((f, i) => ({ ...f, human: i < humans ? i + 1 : 0, isPlayer: i < humans, kills: 0, deaths: 0, score: 0, truck: null, loadout: null, respawnAt: null, index: i }));
    this.players = this.fighters.slice(0, humans); this.player = this.fighters[0]; this.player2 = this.players[1] || null;
    // the player's headlights: one fixed pair that follows whatever truck you're in (see FX.lights for why)
    this.heads = [0, 1].map(() => { const L = new THREE.SpotLight('#ffe9c8', 0, 36, .5, .9, 1.2); S.add(L, L.target); return L; }); // soft-edged: the shaped low-beam pool on the road comes from weather.js
    for (const f of this.fighters) { this.spawnFighter(f, true); if (!f.isPlayer && this.rules.free) f.bot = PARKED; else if (!f.isPlayer) { f.bot = new Bot(this, f); f.bot.skill = Math.max(.3, Math.min(.97, f.bot.skill + this.skillBoost)); f.bot.wanted = !!this.rules.story?.goals.some(o => o.kind === 'wreck' && o.id === f.char.id); } } // a story's named rival comes looking for you
    // Starter matches (a new player's first few, rules.starter): one rival, the "bait", rolls in already beaten up and
    // comes straight for you, so your first wreck lands in the first half minute. 85% of new players closed the tab in
    // the middle of their first match and 14 of the 16 who finished one lost it (PostHog, Dec 2026).
    // A story stop marked `bait` keeps sending that rival back in the same state, so the second wreck is there to be had too.
    if (this.rules.starter || this.rules.story?.bait) {
      const bait = this.fighters.find(f => !f.isPlayer && f.bot && !f.char.boss);
      if (bait) { this.bait = bait; bait.bot.bait = true; bait.bot.skill = .3; this.softenBait(bait.truck); }
    }
    if (this.rules.story) {
      this.story = new StoryRun(this, this.rules.story);
      if (this.dish) { const R = this.fighters.filter(f => f.bot), n = R.length - (this.rules.story.callers || 0); for (const f of R) f.bot.crewed = true; this.dish.crew(R.slice(0, n), R.slice(n)); }
    }
    contactShadows(this);
  }
  softenBait(t) { t.integrity = 45; t.armor = Math.min(t.armor || 1, 1); }
  // a rival who isn't here yet (dish.js): the truck is built with the rest, so its shaders are ready, then leaves until it's called
  setAside(f) { f.away = true; f.truck.dead = true; f.truck.dispose(); f.engine?.stop(); f.engine = null; }
  // A phone that can't keep up (lighter.js): `light` = less scrap, smoke and wreckage lying about, `keepRivals` = how many rivals may stay.
  // Never the one a story is about, a Hotline stop's crew, the weak one, the Inspector, or (mid-match) whichever rival leads the board
  tooMany() { return this.fighters.filter(f => !f.isPlayer && !f.leaving).length - this.keepRivals; }
  canGo(f) { return !f.isPlayer && !f.leaving && f !== this.bait && !f.char.boss && !f.bot?.wanted && !this.dish; }
  // before the match has begun, behind the fade
  sendHome() { const n = this.tooMany(); if (n > 0) for (const f of this.fighters.filter(f => this.canGo(f)).slice(-n)) { f.truck.dead = true; f.truck.dispose(); this.leave(f); } }
  leave(f) { f.engine?.stop(); f.engine = null; f.kit = null; f.respawnAt = null; this.fighters = this.fighters.filter(x => x !== f); }
  get truck() { return this.player.truck; }
  get weapons() { return this.player.loadout; }
  get trucks() { return this.fighters.filter(f => !f.away).map(f => f.truck).filter(Boolean); }
  get score() { return this.player.score; }

  // ---------- building helpers used by levels and props ----------
  add(obj) { this.S.add(obj); return obj; }
  // static collider made of boxes: [[hx,hy,hz, offsetVec3?, quat?], ...], placed at obj's transform
  solid(obj, boxes, opts = {}) {
    if (obj && !obj.parent) this.S.add(obj);
    const b = new CANNON.Body({ mass: 0, material: opts.material || this.mats.ground });
    for (const [hx, hy, hz, off, q] of boxes) b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), off ? new CANNON.Vec3(off.x, off.y, off.z) : undefined, q ? new CANNON.Quaternion(q.x, q.y, q.z, q.w) : undefined);
    const p = opts.pos || obj.position, q = opts.quat || obj.quaternion;
    b.position.set(p.x, p.y, p.z); b.quaternion.set(q.x, q.y, q.z, q.w); b.userData = { ...(opts.userData || {}) };
    this.W.addBody(b); return b;
  }
  // a wedge you can drive up: length along local +z rising to height h at the far end
  ramp(x, z, yaw, len, wid, h, mat) {
    const ang = Math.atan2(h, len), L = Math.hypot(len, h), t = .4;
    const m = new THREE.Mesh(new Box(wid, t, L), mat); m.castShadow = m.receiveShadow = true;
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; this.S.add(g);
    m.rotation.x = -ang; m.position.set(0, h / 2 - t / 2 * Math.cos(ang), 0); g.add(m);
    g.updateMatrixWorld(); const wp = m.getWorldPosition(new THREE.Vector3()), wq = m.getWorldQuaternion(new THREE.Quaternion());
    this.solid(null, [[wid / 2, t / 2, L / 2]], { pos: wp, quat: wq, userData: { ramp: true } }); this.wedge(g, len, wid, h); return g;
  }
  // The solid underneath a ramp plank. Without it a ramp is a tilted board over a hollow: drop off the high end, or
  // come at it from behind or the side, and the truck slides into the wedge-shaped cave under it and jams there.
  // Its top sits a hair under the plank so the plank stays the surface wheels drive on; its back and sides are walls
  // (normal.y 0), so bots still read them as solid and only the slope as open.
  wedge(grp, len, wid, h) {
    grp.updateMatrixWorld(true);
    const hw = wid / 2, hl = len / 2, top = Math.max(.05, h - .08);
    const v = [[-hw, 0, -hl], [hw, 0, -hl], [hw, 0, hl], [-hw, 0, hl], [hw, top, hl], [-hw, top, hl]];
    const p = new THREE.Vector3(), q = new THREE.Quaternion(); grp.getWorldPosition(p); grp.getWorldQuaternion(q);
    return this.convex(v, [[0, 1, 2, 3], [3, 2, 4, 5], [0, 5, 4, 1], [0, 3, 5], [1, 4, 2]], p, q);
  }
  // A static convex solid from [x, y, z] vertices and faces (index lists). Each face's winding is fixed in place so its
  // normal points out of the solid (cannon needs that), so callers can build a matching mesh from the same faces.
  convex(verts, faces, pos, quat, userData = { ramp: true }) {
    const v = verts.map(([x, y, z]) => new CANNON.Vec3(x, y, z)), c = new CANNON.Vec3();
    for (const p of v) c.vadd(p, c); c.scale(1 / v.length, c);
    for (const f of faces) { const a = v[f[0]], n = v[f[1]].vsub(a).cross(v[f[2]].vsub(a)); if (n.dot(a.vsub(c)) < 0) f.reverse(); }
    const b = new CANNON.Body({ mass: 0, material: this.mats.ground });
    b.addShape(new CANNON.ConvexPolyhedron({ vertices: v, faces }));
    b.position.set(pos.x, pos.y, pos.z); b.quaternion.set(quat.x, quat.y, quat.z, quat.w); b.userData = { ...userData };
    this.W.addBody(b); return b;
  }
  dynamic(obj, body, extra = {}) {
    if (!obj.parent) this.S.add(obj); this.W.addBody(body);
    const d = { obj, body, ...extra }; this.dyn.push(d); return d;
  }
  onDebris = (obj, body) => {
    if (!obj.parent) this.S.add(obj); body.collisionFilterGroup = DEBRIS; this.W.addBody(body);
    body.allowSleep = true; body.sleepSpeedLimit = .7; body.sleepTimeLimit = .35; // settle fast: resting junk costs nothing
    if (this.terrainBody) body.collisionFilterMask = ~16; // on hills, junk uses the cheap ground check in settleDebris
    // pieces with a shadow stand-in (lod.js) already cast through the one shadow batch: switched on again here, each loose part drew its shadow twice more
    obj.traverse(o => { if (o.isMesh && !o.userData.outline && !o.userData.lodDone && !o.userData.lodProxy) o.castShadow = true; });
    this.debris.push({ obj, body, born: this.time });
    const max = this.light ? 40 : this.terrainBody ? 70 : 110; while (this.debris.length > max) this.removeDebris(this.debris[0]);
  };
  // Loose junk on rolling terrain: a height-map check instead of a full collision test against the terrain mesh
  settleDebris() {
    const one = (b) => {
      if (b.sleepState === 2 || b.type !== CANNON.Body.DYNAMIC) return;
      if (b.aabbNeedsUpdate) b.updateAABB();
      const p = b.position, gy = this.heightAt(p.x, p.z), pen = gy - b.aabb.lowerBound.y;
      if (pen <= 0) return;
      p.y += pen; b.aabb.lowerBound.y += pen; b.aabb.upperBound.y += pen; boxMoved(b); const v = b.velocity;
      if (v.y < 0) v.y = v.y < -2.5 ? -v.y * .25 : 0;
      v.x *= .9; v.z *= .9; b.angularVelocity.scale(.88, b.angularVelocity);
    };
    for (const d of this.debris) one(d.body);
    for (const b of this.liteProps) one(b);
    for (const b of this.heavyProps) this.settleHeavy(b);
  }
  settleHeavy(b) {
    if (b.sleepState === 2 || b.type !== CANNON.Body.DYNAMIC || !b.world) return;
    let pen = 0; const q = b.quaternion, p = b.position;
    for (let i = 0; i < b.shapes.length; i++) {
      const s = b.shapes[i]; if (!s.halfExtents) continue; const h = s.halfExtents, o = b.shapeOffsets[i];
      for (let c = 0; c < 8; c++) {
        _cv.set(o.x + (c & 1 ? h.x : -h.x), o.y + (c & 2 ? h.y : -h.y), o.z + (c & 4 ? h.z : -h.z)); q.vmult(_cv, _cv);
        const x = p.x + _cv.x, y = p.y + _cv.y, z = p.z + _cv.z, d = this.heightAt(x, z) - y; if (d > pen) pen = d;
      }
    }
    if (pen < .06) return;
    p.y += pen - .03; b.aabbNeedsUpdate = true; const v = b.velocity; if (v.y < 0) v.y = 0; // up out of the ground; the contacts take it from there
  }
  removeDebris(d) { const i = this.debris.indexOf(d); if (i >= 0) this.debris.splice(i, 1); this.S.remove(d.obj); this.W.removeBody(d.body); }
  onDebrisGone = (body) => { const d = this.debris.find(x => x.body === body); if (d) this.debris.splice(this.debris.indexOf(d), 1); if (body.world) this.W.removeBody(body); };

  // ---------- fighters ----------
  // How far a truck could drive from (x, z) heading `yaw` before it meets something: a wall or heavy prop (static
  // scenery, group 1), a slope too steep to climb, a drop with no ground under it, deep water or the map edge.
  // Steps along the ground so rolling terrain isn't mistaken for a wall. Capped at `max` metres.
  clearance(x, z, yaw, max = 40) {
    const dx = Math.sin(yaw), dz = Math.cos(yaw), r = this._ray || (this._ray = new CANNON.RaycastResult()), B = this.bounds, step = 4;
    const from = new CANNON.Vec3(), to = new CANNON.Vec3(), opt = { collisionFilterMask: 1, skipBackfaces: true }, down = { collisionFilterMask: 1 | 2 | 16, skipBackfaces: true };
    const wet = this.danger || this.isWater;
    let px = x, pz = z, ph = this.heightAt(x, z);
    for (let d = step; d <= max; d += step) {
      const qx = x + dx * d, qz = z + dz * d, qh = this.heightAt(qx, qz);
      if (!inside(B, qx, qz, 2)) return d - step;
      if (qh - ph > step * .55) return d - step; // a bank too steep to drive up
      if (wet && wet(qx, qz)) return d - step;
      from.set(px, ph + 1.1, pz); to.set(qx, qh + 1.1, qz); r.reset();
      this.W.raycastClosest(from, to, opt, r); if (r.hasHit) return d - step + r.distance;
      from.set(qx, qh + 3, qz); to.set(qx, qh - 3, qz); r.reset();
      this.W.raycastClosest(from, to, down, r); if (!r.hasHit) return d - step; // nothing to land on: the pier edge, a pit
      px = qx; pz = qz; ph = qh;
    }
    return max;
  }
  // Room right around a spot: the shortest clearance in eight directions, out to 6 m.
  elbowRoom(x, z) { let m = 6; for (let k = 0; k < 8; k++) m = Math.min(m, this.clearance(x, z, k / 8 * Math.PI * 2, 6)); return m; }
  // Run once after the level is built: each spawn keeps roughly the heading the level gave it, but turns toward open
  // ground when that heading meets a building or wall within ~28 m, and slides a few metres if it's boxed in.
  vetSpawns() {
    const list = this.spawns; if (!list?.length) return;
    const want = 28, wet = this.danger || this.isWater;
    const best = (x, z, yaw0) => {
      let by = yaw0, bs = -Infinity, bc = 0;
      for (let k = 0; k < 24; k++) {
        const yaw = yaw0 + k / 24 * Math.PI * 2, dev = Math.abs(Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0)));
        const c = this.clearance(x, z, yaw, 44), side = Math.min(this.clearance(x, z, yaw - .35, 30), this.clearance(x, z, yaw + .35, 30));
        const s = Math.min(c, want + 8) + Math.min(side, 22) * .4 - dev * 4; // open ahead, a bit of width, and close to what the level meant
        if (s > bs) { bs = s; by = yaw; bc = c; }
      }
      return { yaw: by, clear: bc, score: bs };
    };
    for (const sp of list) {
      const y0 = sp.yaw; let pick = { ...best(sp.pos.x, sp.pos.z, y0), x: sp.pos.x, z: sp.pos.z };
      if (pick.clear < want || this.elbowRoom(sp.pos.x, sp.pos.z) < 3.5) { // try stepping back and to the sides
        for (const [ox, oz] of [[0, -5], [4, -4], [-4, -4], [5, 0], [-5, 0], [0, -9], [7, -7], [-7, -7], [0, 5]]) {
          const c = Math.cos(y0), s = Math.sin(y0), x = sp.pos.x + ox * c + oz * s, z = sp.pos.z - ox * s + oz * c;
          if (!inside(this.bounds, x, z, 4) || (wet && wet(x, z)) || this.elbowRoom(x, z) < 3.5) continue;
          const b = best(x, z, y0); if (b.score > pick.score + 3) pick = { ...b, x, z };
        }
      }
      sp.from = { x: sp.pos.x, z: sp.pos.z, yaw: y0, clear: this.clearance(sp.pos.x, sp.pos.z, y0, 44) }; // kept for tests
      sp.pos.x = pick.x; sp.pos.z = pick.z; sp.yaw = pick.yaw; sp.clear = pick.clear;
    }
  }
  // Spawns are random. At the start every truck gets a different spot, spread out; a respawn picks at random among the
  // spots with nobody close by (never right next to the truck that just wrecked you), skipping ones littered with junk.
  spawnPoint(f, initial) {
    const list = this.spawns || [this.spawn];
    if (list.length === 1) return list[0];
    const live = this.trucks.filter(t => t !== f.truck && !t.dead), taken = this._taken || (this._taken = []);
    const near = sp => {
      let n = Infinity; for (const t of live) n = Math.min(n, Math.hypot(t.body.position.x - sp.pos.x, t.body.position.z - sp.pos.z));
      if (initial) for (const q of taken) n = Math.min(n, q.pos.distanceTo(sp.pos));
      return n;
    };
    const junk = sp => { let j = 0; for (const d of this.debris) if (Math.hypot(d.body.position.x - sp.pos.x, d.body.position.z - sp.pos.z) < 7) j++; return j; };
    const scored = list.filter(sp => !(initial && taken.includes(sp)) && sp !== f.lastSpawn).map(sp => ({ sp, n: near(sp), j: junk(sp) }));
    if (!scored.length || Math.max(...scored.map(o => o.n)) < 10) return this.besideSpawn(list, live, taken); // more trucks than spots
    const far = initial ? 26 : 32, ok = scored.filter(o => o.n >= far && o.j < 3);
    // nothing roomy enough: take one of the three emptiest, still at random
    const pool = ok.length ? ok : scored.sort((a, b) => (b.n - b.j * 4) - (a.n - a.j * 4)).slice(0, 3);
    const sp = pool[Math.floor(Math.random() * pool.length)].sp;
    if (initial) taken.push(sp);
    f.lastSpawn = sp; // never the same spot twice running
    return sp;
  }
  // a crowded match (eleven trucks, ten spots): park alongside the emptiest spot, a couple of lane widths over
  besideSpawn(list, live, taken) {
    let best = null, bn = -1;
    for (const sp of list) for (const off of [9, -9, 18, -18]) {
      const c = Math.cos(sp.yaw), s = Math.sin(sp.yaw), x = sp.pos.x + off * c, z = sp.pos.z - off * s;
      if (!inside(this.bounds, x, z, 4) || this.elbowRoom(x, z) < 3) continue;
      let n = Infinity; for (const t of live) n = Math.min(n, Math.hypot(t.body.position.x - x, t.body.position.z - z));
      for (const q of taken) n = Math.min(n, Math.hypot(q.pos.x - x, q.pos.z - z));
      if (n > bn) { bn = n; best = { pos: new THREE.Vector3(x, sp.pos.y, z), yaw: sp.yaw }; }
    }
    best = best || list[Math.floor(Math.random() * list.length)]; taken.push(best); return best;
  }
  spawnFighter(f, initial = false) {
    if (f.fresh) { f.fresh = false; f.truck = null; } // called in: the truck it had was put away, not wrecked
    if (f.truck) { this.wrecks.push({ truck: f.truck, t: this.light ? 8 : 18 }); f.truck.isPlayer = false; } // the old wreck stays where it died for a while, smoking
    const sp = this.spawnPoint(f, initial);
    // clear any loose junk from the landing spot so it can't flip the truck
    for (const d of [...this.debris]) if (Math.hypot(d.body.position.x - sp.pos.x, d.body.position.z - sp.pos.z) < 6) this.removeDebris(d);
    const c = f.char;
    const t = new Truck({ scene: this.S, world: this.W, fx: this.fx, build: c.build, mats: this.mats, onDebris: this.onDebris, spawn: sp.pos.clone().setY(this.heightAt(sp.pos.x, sp.pos.z) + (initial ? 1.4 : 3.2)),
      spots: false, name: c.truck, engine: c.engine, grip: c.grip, kit: f.kit?.made || f.kit?.steps }); f.kit = null;
    t.clash = b => !!this.inTruck(b, t); t.armor = c.armor; t.isPlayer = f.isPlayer; t.fighter = f; t.isTruck = true;
    if (this.rules.free && f.isPlayer) t.damage = function () { this.hurtT = this.time; }; // Free drive: dents and lost parts still happen, the truck never wrecks
    // home-cooking: rivals hit you a bit softer than they hit each other and your hits land a bit harder, so a 1-on-3
    // free-for-all is winnable. Fades out as difficulty (skillBoost: easy -.18, hard +.15, late tournament rounds) rises.
    // Pat 2026-12-19: "make the game 20% easier to win" -> rivals' hits on you went from x.8 to x.64 (20% softer).
    const sb = this.skillBoost || 0, toHuman = this.rules.starter ? .35 : Math.min(this.rules.fair?.you ?? 1, Math.max(this.rules.story ? .3 : .45, Math.min(1, .64 + sb))), toBot = this.rules.fair?.hits ?? Math.max(1, Math.min(1.3, 1.2 - sb * .5));
    const botBot = this.rules.starter || this.rules.story ? .45 : this.rules.fair?.them ?? 1; // starter matches: rivals rarely wreck each other, so they don't race you to the wreck target
    t.dmgScale = by => !by?.isTruck || by === t ? 1 : t.isPlayer && !by.isPlayer ? toHuman : !t.isPlayer && by.isPlayer ? toBot : !t.isPlayer && !by.isPlayer ? botBot : 1;
    if (this.rules.weapons === 'ram') t.truckHitScale = 1.5;
    // every dent you put in someone counts, in every mode and for bots too (10 points per point of damage, so wrecking a
    // fresh truck by hand is worth about 1,000 on top of the 1,000 wreck bonus). A truck that fought shows a score; only
    // one that never landed a hit shows 0. Wrecks-mode standings still go by wrecks first, score only breaks ties.
    t.onDamaged = lost => { const by = t.lastHit && t.time - t.lastHit.t < 3 ? t.lastHit.by?.fighter : null; if (f === this.player) this.stat.taken += lost; if (by && by !== f) { by.score += Math.round(lost * 10); if (by.human) this.story?.dealt(t, lost); if (by.human) this.dealt(by, t, lost, t.dot, t.time - t.lastHit.t < .35); } };
    t.focus = (by, at) => this.focus(by, at); t.onShotHit = (id, at, dir, by) => this.shotLanded(by, id, at, dir, true, t);
    t.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), sp.yaw); t.sync();
    t.onPropane = p => this.blastAt(p, .9, null, t.lastHit?.by);
    t.onDebrisGone = this.onDebrisGone; t.camPos = this.cam.position; if (this.terrainBody) t.heightAt = this.heightAt;
    t.onTotaled = (victim, killer, why) => this.wrecked(f, killer?.fighter, why);
    if (f.human) { const k = f.human - 1; t.feel = (s, w, ms, c, d) => rumble.hit(k, s, w, ms, c, d); t.feelHold = (s, w) => rumble.hold(k, s, w); } // this player's pad (rumble.js)
    t.onBoostRam = (victim, sev) => { // a boosted nose into someone: points for players, a word from the bots
      this.fx.shake = Math.max(this.fx.shake, .5); this.fx.light(victim.center().add(new THREE.Vector3(0, 1, 0)), 0xffa040, 4, .25, 18);
      if (f.human) { if (this.story) this.story.rams++; this.addScore(Math.round(40 + sev * 40), 'BOOST RAM', null, f); t.feel?.(.9, .7, 320, 1.4); }
      else if (victim.isPlayer && Math.random() < .5) this.shout(t, BOOST_LINES[Math.floor(Math.random() * BOOST_LINES.length)]);
    };
    if (!initial) { t.ghostFor(3); this.fx.emit('flash', sp.pos.clone().setY(2), { size: 3, grow: 2, life: .3 }); }
    f.truck = t; f.loadout = new Loadout(this, t, this.rules.weapons === 'ram' ? [] : f.loadoutIds, c); f.loadout.noSig = this.rules.weapons === 'ram'; f.respawnAt = null; t.m.root.updateMatrixWorld(true); trimShadows(t.m.root, .3);
    if (!initial) this.onTruckBuilt?.(t); // the same surface pass the level got at match start (app.js sharpen)
  }
  wrecked(f, killer, why) {
    f.deaths++; f.respawnAt = this.time + 4.5; f.kit = { steps: truckKit(f.char.build, false, this.kitPass), made: null, at: this.time + 1.2 }; // the next truck gets built bit by bit meanwhile
    if (this.keepRivals && !this.rules.lives && this.tooMany() > 0 && this.canGo(f) && f !== this.standings().find(x => !x.isPlayer)) { f.leaving = true; f.kit = null; } // one rival too many for this phone: this one stays wrecked
    this.story?.onWreck(f, killer);
    if (f === this.player) this.stat.died1 ??= Math.round(this.live); else if (killer === this.player) this.stat.wreck1 ??= Math.round(this.live);
    if (f === this.bait && !this.rules.story?.bait) { this.bait = null; f.bot.bait = false; } // once wrecked it comes back as an ordinary (easy) rival
    if (f.truck) sfx.wreck(f.truck.center());
    if (f.truck) this.level.onWreck?.(this, f.truck, f, killer); // levels react: forest scavengers, desert vultures, the Dome's crowd
    const name = f.char.truck;
    if (killer && killer !== f) {
      killer.kills++; killer.score += 1000; if (killer.human) this.stampEvent('wreck', killer, f.truck, { why });
      this.say(`${killer.char.truck} wrecked ${name}`, 3.5, killer.char.color, killer.human || f.human ? 3 : 2);
      if (Math.random() < .6) this.shout(killer.truck, killer.char.taunts[Math.floor(Math.random() * killer.char.taunts.length)]);
      if (killer.isPlayer) { this.addScore(0, 'WRECKED ' + name.toUpperCase(), null, killer); if (killer.human) { const k = killer.human - 1; if (f.truck) pops.stamp('WRECKED!', `+1,000 · ${name}`, f.truck, k); if (this.players.length === 1) this.slowT = .9; rumble.hit(k, .5, .8, 140, 1, 120); rumble.hit(k, .7, 1, 220, 1.3, 330); } } // ba-BUMP: you got one
      if (killer.kills >= this.fragLimit + ((this.rules.starter || this.rules.story) && !killer.isPlayer ? 2 : !killer.isPlayer && this.rules.fair?.extra || 0) && !this.rules.lives) { /* starter matches and stories: a rival needs two more than you */ this.end(killer); if (f.truck) { this.over.pos = f.truck.center().clone(); this.over.victim = f; } } // the finishing blow gets a slow-motion replay angle
    } else { f.score = Math.max(0, f.score - 250); this.say(`${name} wrecked itself`, 3, f.char.color, f.human ? 3 : 2); }
    if (f.human) rumble.hit(f.human - 1, 1, .8, 1100, .9); // your truck goes up: a long shudder
    // last truck standing: out of lives means out of the match
    if (this.rules.lives && f.deaths >= this.rules.lives && !this.over) {
      f.out = true; f.respawnAt = null; f.kit = null; this.say(`${name} is OUT`, 4, f.char.color);
      const left = this.fighters.filter(x => !x.out);
      if (left.length <= 1 || !left.some(x => x.human)) { this.end(left.length === 1 ? left[0] : this.leader()); if (f.truck) { this.over.pos = f.truck.center().clone(); this.over.victim = f; } }
    }
  }
  livesLeft(f) { return Math.max(0, (this.rules.lives || 0) - f.deaths); }
  // who's ahead, by whatever this match is won on
  leader() { return this.standings()[0]; }
  standings() {
    const by = this.rules.win === 'points' ? (a, b) => b.score - a.score || b.kills - a.kills
      : this.rules.lives ? (a, b) => (a.out - b.out) || this.livesLeft(b) - this.livesLeft(a) || b.kills - a.kills || b.score - a.score
      : (a, b) => b.kills - a.kills || b.score - a.score;
    return [...this.fighters].sort(by);
  }
  end(winner) { if (this.over) return; this.over = { winner, at: this.time }; }

  // ---------- explosions hit everything ----------
  // the ground shaking near something big (a blast, a passing train): every player close enough feels it, less with distance
  quake(at, s, range, ms = 400) {
    for (const f of this.players) { const t = f.truck; if (!t || t.dead) continue; const d = t.body.position.distanceTo(at); if (d < range) { const k = 1 - d / range; rumble.hit(f.human - 1, s * k * k, s * .6 * k, ms, 1.4); } }
  }
  blastAt(p, power, src, by, spare) {
    const was = this.act, using = by?.using; if (by) { this.focus(by, p, using); this.goo?.blast(by, was?.w || using, p, power); } // a rival's blast on another rival is turned down; near you it isn't
    if (this.truck && p.distanceTo(this.truck.center()) < 45) this.heat = 1;
    // Phones died right after a dozen blasts inside half a second (8 of the first 10 iPhone/iPad crash notes, Dec 2026). There, from
    // the fourth in a row on, a blast hurts, shoves and looks as always, but reshapes a truck's metal only every .15 s
    let volley = false; if (LOWMEM) { this.volley = (this.volley || []).filter(t => this.time - t < .5); volley = this.volley.push(this.time) > 3; }
    this.fx.explode(p, power, this.cam.position);
    this.level.onBlast?.(this, p, power, by); // levels can react: the lake's ice breaks
    { const wy = this.waterAt?.(p.x, p.z); if (wy != null && p.y < wy + 2.5) this.splash(p, 1 + power, { sound: false }); } // a blast on the water throws up a column
    for (const t of this.trucks) if (t !== spare) t.blast(p, power, 6, by, volley);
    for (const w of this.wrecks) w.truck.blast(p, power, 6, undefined, volley);
    const R = 8 * power, P = new CANNON.Vec3(p.x, p.y, p.z);
    for (const d of [...this.dyn, ...this.debris]) {
      const b = d.body; if (b.type !== CANNON.Body.DYNAMIC) continue;
      const dist = b.position.distanceTo(P); if (dist > R) continue;
      const dir = b.position.vsub(P); dir.normalize(); dir.y = Math.max(dir.y, .5);
      b.wakeUp(); b.applyImpulse(dir.scale(b.mass * 15 * power * (1 - dist / R)));
      b.angularVelocity.set((Math.random() - .5) * 8, (Math.random() - .5) * 8, (Math.random() - .5) * 8);
    }
    for (const br of this.breakables) {
      if (br.broken || br === src) continue;
      const c = br.center(), dist = c.distanceTo(p); if (dist > R + br.size) continue;
      const f = Math.max(0, 1 - Math.max(0, dist - br.size) / R);
      br.hit(p.clone().lerp(c, .5), c.clone().sub(p).normalize(), 70 * power * f, power * f * 1.5, 'blast');
      br.scorch(p, 1.5 + power, .8 * f);
    }
    for (const m of this.mines) if (m.pos.distanceTo(p) < 4 * power) m.t = Math.min(m.t, .15);
    // big blasts splash burning fuel around: little ground fires that keep going for a while
    if (power >= .6 && this.fires.length < 18 && !this.level.noGroundFire) {
      const n = power >= 1.2 ? 3 : power >= .9 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = i ? 1.5 + Math.random() * 2.5 * power : Math.random() * 1.2;
        const x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d, y = this.groundAt(x, z, p.y + 1);
        if (y == null || Math.abs(y - p.y) > 3) continue;
        this.addFire(new THREE.Vector3(x, y + .05, z), .6 + Math.random() * .5 * power, 6 + Math.random() * 6 * power);
      }
    }
    this.quake(P, Math.min(1, power * .8), 26, 380); // a near miss still shakes the seat (a direct hit adds its own in Truck.blast)
    if (by) this.focus(was?.by, was ? p : null, was?.w);
  }
  // everything a weapon can hurt, minus the one shooting
  // built once per frame (per shooter) and reused by every weapon and shot that frame
  hittables(except) {
    if (this._hT !== this.time) {
      this._hT = this.time; this._hMap = new Map();
      this._hBase = []; for (const b of this.breakables) if (!b.broken) { b._c = b.center(); this._hBase.push(b); }
      for (const t of this.trucks) t._c = t.center();
    }
    let a = this._hMap.get(except);
    if (!a) { a = this._hBase.slice(); for (const t of this.trucks) if (t !== except && !t.dead && !(t.ghost > 0)) a.push(t); this._hMap.set(except, a); }
    return a;
  }
  // first thing a ray hits, testing only things whose bounding sphere is near the ray
  castRay(o, d, far, except) {
    const meshes = this._rm || (this._rm = []); meshes.length = 0;
    for (const h of this.hittables(except)) {
      const c = h._c, vx = c.x - o.x, vy = c.y - o.y, vz = c.z - o.z; let t = vx * d.x + vy * d.y + vz * d.z; t = Math.max(0, Math.min(far, t));
      const dx = vx - d.x * t, dy = vy - d.y * t, dz = vz - d.z * t, r = (h.isTruck ? 3.8 : h.radius) + .3;
      if (dx * dx + dy * dy + dz * dz > r * r) continue;
      for (const m of h.rayMeshes) meshes.push(m);
    }
    if (!meshes.length) return null;
    const rc = this._rc || (this._rc = new THREE.Raycaster()); rc.set(o, d); rc.far = far;
    return rc.intersectObjects(meshes, false)[0] || null;
  }
  rayTargets(except) {
    if (this._rtT !== this.time) { this._rtT = this.time; const a = (this._rt = []); for (const b of this.breakables) if (!b.broken) for (const m of b.rayMeshes) a.push(m); for (const t of this.trucks) if (!t.dead) for (const m of t.rayMeshes) a.push(m); }
    return except ? this._rt.filter(m => m.userData.truck !== except) : this._rt;
  }
  nearestFighter(p) { let best = null, bd = Infinity; for (const f of this.fighters) if (f.truck && !f.truck.dead) { const d = f.truck.center().distanceTo(p); if (d < bd) { bd = d; best = f; } } return best; }

  addScore(pts, what, at, who) {
    who = who || (at ? this.nearestFighter(at) : this.player); if (!who?.human) { if (who && this.rules.win === 'points') who.score += pts; return; } // only your own wreckage counts (in split screen, whoever's closest)
    this.stamps?.smash(what, who);
    this.combo.n = this.combo.t > 0 ? this.combo.n + 1 : 1; this.combo.t = 3;
    const mult = Math.min(5, this.combo.n), total = pts * mult;
    who.score += total;
    if (pts && at) { pops.points(what, pts, at, who.human - 1, mult); return; } // it rises off the thing you smashed (hitfx.js), so the corner list stays for news
    if (!pts) return; // a wreck: the stamp on the truck and the news line already say it
    this.say(`${this.player2 ? `P${who.human} ` : ''}${what} +${total}${mult > 1 ? ` (${mult}× combo)` : ''}`, 2.6, undefined, 3);
  }
  // something worth a stamp happened (stamps.js). With no fighter named, it's whichever player hit the victim last.
  stampEvent(name, f, victim, data = {}) {
    if (!f && victim) { const h = victim.lastHit; if (h && victim.time - h.t < 8) f = h.by?.fighter; }
    if (!f?.human || (victim && (victim.fighter === f || this.rules.free))) return; // Free drive's parked rivals are no challenge
    this.stamps?.event(name, f, data);
  }
  // a player's hit landed: the points rise off the dent now; the sound, the pad and the camera punch go out once a frame
  // for everything that landed in it (a fry-cannon burst is one confirm, not twelve)
  // fresh: this damage is the hit itself. Whatever else a truck runs into in the next 3 s still scores for you, but only
  // a real hit shows the starburst and plays the hit sound.
  dealt(by, victim, lost, dot, fresh = true) {
    if (by === this.player) { this.stat.dealt += lost; this.stat.hit1 ??= Math.round(this.live); }
    const k = by.human - 1, at = victim.hitAt && victim.time - (victim.hitAtT ?? -9) < .15 ? victim.hitAt : null;
    pops.damage(victim, k, lost * 10, at, this.time, fresh && !dot);
    const h = this.hits || (this.hits = [0, 1, 2, 3].map(() => ({ acc: 0, cd: 0, chain: 0, lastT: -9, punch: 0 }))); if (!dot && fresh) h[k].acc += lost; h[k].at = at || victim.center();
  }
  // Whose fight is being simulated right now: set around everything a truck fires, so its sounds, sparks and smoke come out
  // at the right level. Yours and anything aimed at (or going off near) a player: full. Two rivals at it: turned down.
  // focus(by, at, weapon id) ... focus() to clear.
  focus(by, at, w = null) {
    if (this.act) this.act.by.using = null; this.act = by ? { by, w } : null;
    const f = by?.fighter; let k = 1; if (by) by.using = w;
    if (f && !f.human && !f.bot?.target?.fighter?.human) { k = .5; const p = at || by.body.position; for (const h of this.players) if (h.truck && Math.hypot(h.truck.body.position.x - p.x, h.truck.body.position.z - p.z) < 12) { k = 1; break; } }
    this.fx.dim = heard.k = k; heard.own = !!f?.human; heard.at = f && !f.human ? (at || by.body.position) : null;
  }
  // a shot met something: a flash and spray in that weapon's colour where it landed, so a hit and a miss look different
  // how far a point is from the nearest truck's bodywork (a plain box around each)
  panelGap(p) {
    let best = 99;
    for (const list of [this.trucks, this.wrecks]) for (const o of list) {
      const t = o.truck || o, b = t.body?.position; if (!b || (b.x - p.x) ** 2 + (b.z - p.z) ** 2 > 36) continue;
      const l = _gap.set(p.x - b.x, p.y - b.y, p.z - b.z).applyQuaternion(_gapQ.copy(t.body.quaternion).invert()); best = Math.min(best, Math.hypot(Math.max(0, Math.abs(l.x) - 1.2), Math.max(0, Math.abs(l.y - .5) - 1.4), Math.max(0, Math.abs(l.z) - 2.9)));
    }
    return best;
  }
  shotLanded(by, id, at, dir, hit, truck) {
    if (hit) this.goo?.hit(by, id, truck, at, dir); // some of it stays on (goo.js)
    if (!by?.fighter?.human) return; const fx = this.fx, c = shotColor(id), light = id === 'fry', big = id === 'waffle' || id === 'harpoon' || id === 'melt' ? 1.5 : 1, q = (fx.budget || 5200) < 2000 ? .5 : 1, v = () => (Math.random() - .5), back = dir.clone().negate();
    if (hit) {
      fx.emit('flash', at, { size: light ? .9 : 1.9 * big, grow: light ? .5 : 3, life: light ? .07 : .13, opacity: .95, tint: c });
      if (!light) for (let i = 0; i < 12 * big * q; i++) fx.emit('spark', at, { vel: new THREE.Vector3(v() * 16 * big, Math.random() * 9 * big + 1, v() * 16 * big).addScaledVector(back, 5 * big), size: .2 * big, grow: .06, life: .3 + Math.random() * .4, streak: .05 });
    }
    if (!light || Math.random() < .4) for (let i = 0; i < (light ? 2 : hit ? 9 : 5) * q; i++) fx.emit('sauce', at, { vel: new THREE.Vector3(v() * 8, 2 + Math.random() * 4, v() * 8).addScaledVector(back, 2.5), size: .14 + Math.random() * .16, grow: .12, life: .5 + Math.random() * .4, tint: c }); // bits of lunch
    if (!hit && !light) for (let i = 0; i < 3 * q; i++) fx.emit('dust', at, { vel: new THREE.Vector3(v() * 3, 1.2, v() * 3), size: .5, grow: 1.8, life: .7, opacity: .5 });
  }
  // Which rival a player's guns are lined up on (hitfx.js draws brackets on it): the nearest one inside a narrow cone
  // ahead, within gun range. Nothing in ramming-only matches or with no weapons.
  aimOf(f) {
    const t = f?.truck; if (!t || t.dead || !f.loadout?.slots.length || this.rules.weapons === 'ram' || this.over) return null;
    const c = t.center(), fw = t.m.root.getWorldDirection(new THREE.Vector3()).setY(0).normalize(); let best = null, bs = Infinity;
    for (const o of this.trucks) {
      if (o === t || o.dead || o.ghost > 0) continue;
      const to = o.center().sub(c), d = to.length(); if (d > 55 || d < 2) continue;
      const dot = to.setY(0).normalize().dot(fw); if (dot < .94) continue;
      const sc = d * (2 - dot); if (sc < bs) { bs = sc; best = { truck: o, dot, d }; }
    }
    if (best) best.hit = best.truck.lastHit?.by === t && best.truck.time - best.truck.lastHit.t < .3 && best.truck.hurtT && best.truck.time - best.truck.hurtT < .3;
    return best;
  }
  hitFeel(dt) {
    if (!this.hits) return;
    this.hits.forEach((h, k) => {
      h.cd -= dt; h.punch = Math.max(0, h.punch - dt * 6);
      if (h.acc < 1.2 || h.cd > 0) { if (this.time - h.lastT > 1.2) h.acc = Math.min(h.acc, 1.1); return; }
      const a = h.acc; h.acc = 0; h.cd = .07; h.chain = this.time - h.lastT < 1 ? Math.min(8, h.chain + 1) : 0; h.lastT = this.time;
      const v = Math.min(1, .25 + a / 14);
      sfx.confirm?.(v, h.chain, h.at);
      rumble.hit(k, Math.min(1, .2 + a / 18), Math.min(1, .35 + a / 12), 60 + Math.min(160, a * 12), 1.6);
      h.punch = Math.max(h.punch, Math.min(1, .25 + a / 12));
      if (a >= 7 && this.players.length === 1 && !this.over) this.stopT = Math.max(this.stopT || 0, Math.min(.085, .03 + a * .004)); // a big one: the world catches for a beat
    });
  }
  // game speed this frame (app.js frame): hit-stop freezes, wreck slow-motion eases back in
  timeK(raw) {
    if (this.over) { this.stopT = this.slowT = 0; return 1; } // the finale has its own slow-motion
    if (this.stopT > 0) { this.stopT -= raw; return .05; }
    if (this.slowT > 0) { this.slowT -= raw; const k = 1 - Math.max(0, this.slowT) / .9; return .3 + .7 * k * k; }
    return 1;
  }
  punch(k) { return this.hits?.[k]?.punch || 0; }
  // rank picks who gets the few lines the HUD has (feedLines in app.js): 3 = it happened to you, 2 = news (coloured), 1 = jokes and scenery
  say(s, t = 2.2, color, rank = color ? 2 : 1) { this.feed.unshift({ s, t, color, rank }); this.feed.length = Math.min(this.feed.length, 8); }
  shout(truck, line) { const f = truck?.fighter; if (!f) return; const who = f.char.driver.replace(/.*"(.*)".*/, '$1'); if (pops.bubbles) { if (!truck.dead) pops.bubble(truck, who, line, f.char.color); return; } this.feed.unshift({ who, s: line, t: 3, color: f.char.color, rank: 1 }); this.feed.length = Math.min(this.feed.length, 8); } // taunts live over the truck; only ?nobubbles lists them

  // Free drive: put a player's truck down at a spot (a note's "Drive there", or back where you were after a reload)
  placeTruck(f, pos, yaw = 0) {
    const t = f.truck; if (!t || t.dead) return; const b = t.body;
    b.position.set(pos[0], Math.max(pos[1], this.heightAt(pos[0], pos[2])) + 1.2, pos[2]);
    b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw); b.velocity.setZero(); b.angularVelocity.setZero(); b.wakeUp();
    t.trail = []; t.ghostFor(1.2); t.upsideT = 0; t.sync(); f.stuckT = 0;
  }
  // ---------- frame ----------
  update(dt, input, inputs = []) { // inputs[k]: player k+1's controls in split screen (player 1 uses input)
    this.time += dt;
    if (this.hold) { this.timeLimit += dt; input = { ...HOLD, substeps: input.substeps }; } else this.live += dt; // the intro: engines idle, nobody moves, the clock waits (live = seconds of actual fighting)
    for (const f of this.fighters) {
      if (f.away) continue; const t = f.truck, inp = this.hold ? input : f.human > 1 ? (inputs[f.human - 1] || HOLD) : f.human ? input : f.bot.think(dt);
      t.drive(inp.throttle, inp.steer, inp.brake, dt, !!inp.boost);
      // stuck detection: trying to drive and going nowhere. Players get a hint, then the flip button tows them free; anyone still stuck after 4 s gets towed automatically
      if (!t.dead && !this.hold && Math.abs(inp.throttle) > .3 && Math.abs(t.speed()) < 1.2) f.stuckT = (f.stuckT || 0) + dt; else f.stuckT = Math.max(0, (f.stuckT || 0) - dt * 3);
      if (!t.dead && !this.hold && f.stuckT > .8 && t.up().y > .8 && this.time - (f.nudgeT || -9) > 1.5) { f.nudgeT = this.time; const side = this.openSide(t, Math.sign(inp.throttle)); if (side) t.nudge(Math.sign(inp.throttle), side); }
      if (f.human && inp.flip && !f.prevFlip && !t.dead && (t.up().y < .5 || Math.abs(t.speed()) < 1)) { if (t.up().y < .5) t.flip(); else t.unstick(); f.stuckT = 0; }
      else if (f.stuckT > 4) { t.unstick(); f.stuckT = 0; if (f.human) this.say('Wedged. Towed you back a few feet.', 2.2, undefined, 3); }
      this.focus(t, null); f.loadout.update(dt, inp); this.focus();
      if (f.human) f.prevFlip = inp.flip;
    }
    this.W.step(1 / 60, dt, input.substeps || 4);
    for (const t of this.trucks) t.update(dt);
    for (const f of this.fighters) if (!f.away) airTick(this, f, dt); // jumps: points and a stamp on landing (airtime.js)
    this.updateHeadlights();
    this.updateSound(dt);
    for (let i = this.wrecks.length - 1; i >= 0; i--) { const w = this.wrecks[i]; w.truck.drive(0, 0, true, dt); w.truck.update(dt); if ((w.t -= dt) <= 0) { w.truck.dispose(); this.wrecks.splice(i, 1); } }
    for (let i = this.dyn.length - 1; i >= 0; i--) {
      const d = this.dyn[i]; if (d.body.type === CANNON.Body.STATIC) continue;
      syncBody(d.obj, d.body); if (d.off) d.obj.position.sub(_off.set(0, d.off, 0).applyQuaternion(d.obj.quaternion)); // off: centre of mass above the model's foot
      if (d.life != null && (d.life -= dt) <= 0) { this.S.remove(d.obj); this.W.removeBody(d.body); this.dyn.splice(i, 1); }
    }
    if (this.terrainBody) this.settleDebris();
    for (const d of this.debris) syncBody(d.obj, d.body);
    updateShots(this, dt); updateMines(this, dt); this.focus(); this.trails.update(dt);
    let nb = 0; for (const b of this.breakables) { b.update(dt); if (b.burning) nb++; } this.burningN = nb + this.fires.length;
    this.updateFires(dt); this.fx.camPos = this.cam.position; waterTick(this, dt);
    this.pickups.update(dt);
    this.updateGeysers(dt); this.updateSlicks(dt); this.sauce?.update(dt); this.goo?.update(dt); this.marks?.update(dt); this.grass?.update(dt); if (this.puddles) this.updatePuddles(dt); if (this.mud) updateMud(this, dt);
    for (let i = this.timers.length - 1; i >= 0; i--) if (this.time >= this.timers[i].t) { const f = this.timers[i].fn; this.timers.splice(i, 1); f(); }
    this.fx.update(dt);
    if ((this.combo.t -= dt) < 0) this.combo.t = 0;
    this.hitFeel(dt); pops.update(dt);
    for (const f of this.feed) f.t -= dt; this.feed = this.feed.filter(f => f.t > 0);
    this.dish?.update(dt); this.story?.tick(dt);
    let busy = false; for (const f of this.fighters) if (f.kit && !f.kit.made && this.time >= f.kit.at && !busy && !this.over) { busy = true; const r = f.kit.steps.next(); if (r.done) f.kit.made = r.value; else f.kit.at = this.time + .3; }
    for (const f of this.fighters) { if (f.away) continue; this.boundary(f, dt); if (f.respawnAt && this.time >= f.respawnAt && !this.over) { if (f.leaving) { this.wrecks.push({ truck: f.truck, t: 8 }); this.leave(f); continue; } this.spawnFighter(f); if (f === this.bait) this.softenBait(f.truck); } }
    if (!this.over && this.time >= this.timeLimit) { const L = this.story ? this.story.timeUp() : this.leader(), me = this.player; this.end((this.rules.starter || this.rules.fair) && !this.story?.goals.length && !this.rules.lives && this.rules.win !== 'points' && me.kills >= L.kills ? me : L); } // a starter match, or any fair one (battle.js), tied on wrecks goes to you
    if (this.tickers) for (const f of this.tickers) f(dt);
    this.level.update?.(this, dt);
  }
  // Slow machines (Low graphics, or a match that starts on the bottom quality rungs): every point or spot light in the scene
  // is looped over by every lit pixel and re-sent with every shader switch, even at zero brightness. Keep one explosion
  // flash, drop the two fire glows, and the player's headlight spots unless it's night. Called before the first frame
  // is drawn, so no shader is built twice.
  liteLights(tod) {
    const off = L => { L.parent?.remove(L); if (L.target) L.target.parent?.remove(L.target); };
    if (tod !== 'night') this.heads.forEach(off);
    this.fx.lights.slice(1).forEach(L => off(L.l)); this.fx.lights.length = 1;
    this.fx.fireLights.forEach(off);
    this.lite = true;
  }
  updateHeadlights() {
    const t = this.truck, m = t.m.root;
    ['headL', 'headR'].forEach((n, i) => {
      const L = this.heads[i], pt = t.parts.find(p => p.name === n);
      // tipped over, the beams point at the sky and shade garbage into the bloom: switch them off
      if (!pt || pt.state === 'gone' || t.dead || t.up().y < .35) { L.intensity = 0; return; }
      pt.root.getWorldPosition(L.position); L.target.position.copy(m.localToWorld(L.target.position.set(pt.root.position.x * 1.4, -1.6, 14)));
      L.intensity = pt.cracked ? 5 : 12;
    });
  }
  // the edge of the map: no wall to stall against and no spin-around. Drift past it and you get bumped back in and
  // eased round to run along the edge (leaning a little inward), so you keep your speed and steer away on your own.
  boundary(f, dt = 1 / 60) {
    const t = f.truck; if (t.dead) return;
    const b = t.body, B = edges(this.bounds), p = b.position, v = b.velocity;
    const nx = p.x > B.e ? -1 : p.x < B.w ? 1 : 0, nz = p.z > B.s ? -1 : p.z < B.n ? 1 : 0; // inward normal
    if (!nx && !nz) return;
    const nl = Math.hypot(nx, nz), Nx = nx / nl, Nz = nz / nl;
    // no further out than a couple of metres past the line
    p.x = Math.max(B.w - 2, Math.min(B.e + 2, p.x)); p.z = Math.max(B.n - 2, Math.min(B.s + 2, p.z));
    // the outward part of your speed turns into a small bounce back in; the rest you keep
    // the edge-run direction: whichever way along the edge you were heading (head-on: toward the middle of the map)
    const fw = b.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), fx = fw.x, fz = fw.z;
    let tx = -Nz, tz = Nx; const along = tx * fx + tz * fz; if (along < -.15 || (Math.abs(along) <= .15 && tx * -p.x + tz * -p.z < 0)) { tx = -tx; tz = -tz; }
    const vn = v.x * Nx + v.z * Nz;
    if (vn < 2) { // outward speed: half of it carries on along the edge, and you get a small bounce back in
      const out = Math.max(0, -vn), k = Math.min(2 - vn, 30 * dt + out); v.x += Nx * k + tx * out * .5; v.z += Nz * k + tz * out * .5;
    }
    // turn the nose toward the edge-run direction, angled in
    if (fx * Nx + fz * Nz < .35 && t.up().y > .7) {
      const gx = tx + Nx * .6, gz = tz + Nz * .6, want = Math.atan2(gx, gz), have = Math.atan2(fx, fz);
      let d = want - have; d = Math.atan2(Math.sin(d), Math.cos(d));
      b.wakeUp(); b.angularVelocity.y = Math.max(-2.6, Math.min(2.6, d * 5));
    }
    if (f.isPlayer && (!f.edgeT || this.time - f.edgeT > 6)) { f.edgeT = this.time; this.say('Edge of town. Back in the fight.', 1.6, undefined, 3); }
  }
  // which way is clearer, left (-1) or right (+1) of where the truck is trying to go; 0 if nothing is in the way
  openSide(t, gear = 1) {
    const b = t.body, r = this._or || (this._or = new CANNON.RaycastResult()), from = new CANNON.Vec3(b.position.x, b.position.y - .15, b.position.z);
    const fw = b.quaternion.vmult(new CANNON.Vec3(0, 0, gear || 1)), free = s => {
      const a = s * .75, c = Math.cos(a), sn = Math.sin(a), dx = fw.x * c + fw.z * sn, dz = -fw.x * sn + fw.z * c; r.reset();
      this.W.raycastClosest(from, new CANNON.Vec3(from.x + dx * 9, from.y, from.z + dz * 9), { collisionFilterMask: 1 | 2 | 4 | 16, skipBackfaces: true }, r);
      return r.hasHit && r.body !== b ? r.distance : 9;
    };
    if (t.contacts >= 3 && free(0) > 4.5) return 0; // nothing in the way: just slow to get going, leave it be
    const L = free(1), R = free(-1); return Math.abs(L - R) < .5 ? (Math.random() < .5 ? -1 : 1) : L > R ? 1 : -1;
  }
  // a light prop pressing up on a truck from underneath (it tipped over in front and got driven onto, or rolled under):
  // it spits out the side and lets the truck pass for a moment, taking a knock as it goes. No high-centring on a barrel.
  // two trucks grinding against each other (side by side, or one nosed into the other's flank) stop being a clinch after a
  // moment: a rival leaning on you with full lock and full throttle used to pin you, both trucks stuck at a standstill or
  // welded together down a straight. A real ram still lands (the hit happens in the first instant); after ~0.45 s of
  // touching at low closing speed the pair is slid apart along the contact (level only), faster the longer it lasts.
  unglue() {
    const dt = this.W.dt || 1 / 60, now = this.time, seen = this._glueSeen ||= new Map();
    for (const c of this.W.contacts) {
      const A = c.bi.userData?.truck, B = c.bj.userData?.truck; if (!A || !B || A.dead || B.dead || c.bi !== A.body || c.bj !== B.body) continue;
      const key = A.body.id < B.body.id ? A.body.id + ':' + B.body.id : B.body.id + ':' + A.body.id;
      let r = seen.get(key); if (!r || now - r.last > .2) { r = { since: now, last: now, step: -1 }; seen.set(key, r); } r.last = now;
      if (r.step === this.W.stepnumber) continue; r.step = this.W.stepnumber; // several contact points, one shove per step
      const held = now - r.since; if (held < .45) continue;
      const nx = c.ni.x, nz = c.ni.z, nl = Math.hypot(nx, nz); if (nl < .3) continue; // one on top of the other: leave it to the chassis contact
      const ux = nx / nl, uz = nz / nl, a = A.body, b = B.body; // ni points from A into B
      const close = (b.velocity.x - a.velocity.x) * ux + (b.velocity.z - a.velocity.z) * uz; if (close > 2.5) continue; // already flying apart
      // the tyres' side grip eats a velocity shove, so the pair is slid apart directly (up to ~1.8 m/s), and whatever
      // speed they still have toward each other along the contact is taken out
      const ma = a.mass, mb = b.mass, wa = mb / (ma + mb), wb = ma / (ma + mb), sep = Math.min(1.8, .7 + (held - .45) * 1.5) * dt * 2;
      a.position.x -= ux * sep * wa; a.position.z -= uz * sep * wa; b.position.x += ux * sep * wb; b.position.z += uz * sep * wb;
      if (close < 0) { a.velocity.x += ux * close * wa; a.velocity.z += uz * close * wa; b.velocity.x -= ux * close * wb; b.velocity.z -= uz * close * wb; }
      A.touchT = A.time; B.touchT = B.time; A.touching = B; B.touching = A; a.wakeUp(); b.wakeUp();
    }
    if (seen.size > 40) for (const [k, r] of seen) if (now - r.last > 1) seen.delete(k);
  }
  squeezeProps() {
    for (const c of this.W.contacts) {
      const bi = c.bi, bj = c.bj, ti = bi.collisionFilterGroup === 4;
      const slow = (ti ? bi : bj).velocity.lengthSquared() < 4;
      const sq = b => b.collisionFilterGroup === LIGHT || b.userData?.car // light props, and a parked car a truck has ended up on
        || slow && b.type === CANNON.Body.DYNAMIC && b.mass <= 400 && !b.userData?.truck; // anything else loose once it has stopped the truck: a chess table, a bear locker, a carousel horse under the axle
      if (!(ti ? sq(bj) : sq(bi) && bj.collisionFilterGroup === 4)) continue;
      const tb = ti ? bi : bj, pb = ti ? bj : bi, t = tb.userData?.truck; if (!t || t.dead) continue;
      const upN = ti ? -c.ni.y : c.ni.y; // how much the contact pushes the truck upward
      const r = ti ? c.ri : c.rj, q = tb.quaternion, u = t.up();
      const ly = r.x * u.x + r.y * u.y + r.z * u.z; // contact height in the truck's own frame
      if (!(upN > .5 || (ly < t.bottom + .3 && upN > .15))) continue;
      if ((pb.squeezeT || 0) > this.time) continue; pb.squeezeT = this.time + .7;
      this.letPass(pb, .5);
      const rt = q.vmult(new CANNON.Vec3(1, 0, 0)), side = Math.sign((pb.position.x - tb.position.x) * rt.x + (pb.position.z - tb.position.z) * rt.z) || 1;
      pb.velocity.set(tb.velocity.x * .5 + rt.x * side * 3.5, Math.max(pb.velocity.y, 1.2), tb.velocity.z * .5 + rt.z * side * 3.5);
      pb.angularVelocity.set((Math.random() - .5) * 8, (Math.random() - .5) * 4, (Math.random() - .5) * 8); pb.wakeUp();
      const br = pb.userData?.breakable, at = new THREE.Vector3(pb.position.x, pb.position.y, pb.position.z);
      if (br && !br.broken) br.hit(at, new THREE.Vector3(0, -1, 0), 22 / (br.toughness || 1), .8, 'crash');
    }
  }
  // a truck driving over a low light prop punts it: up and ahead of the bumper, tumbling, dented or burst open.
  // The truck barely notices (a few percent of its speed), so nothing here can stop or beach it.
  puntProps() {
    const P = this.punts; if (!P?.length) return;
    const fw = this._pfw || (this._pfw = new CANNON.Vec3()), rt = this._prt || (this._prt = new CANNON.Vec3()), up = this._pup || (this._pup = new CANNON.Vec3());
    for (const t of this.trucks) {
      if (t.dead) continue; const tb = t.body, v = tb.velocity, sp = Math.hypot(v.x, v.z);
      const ext = t._foot || (t._foot = t.m.physics.boxes.reduce((e, [hx, , hz, c]) => ({ x: Math.max(e.x, Math.abs(c.x) + hx), z: Math.max(e.z, Math.abs(c.z) + hz) }), { x: 0, z: 0 }));
      tb.quaternion.vmult(new CANNON.Vec3(0, 0, 1), fw); tb.quaternion.vmult(new CANNON.Vec3(1, 0, 0), rt); tb.quaternion.vmult(new CANNON.Vec3(0, 1, 0), up);
      if (up.y < .6) continue;
      const belly = tb.position.y + t.bottom * up.y, reach = (ext.z + 3) ** 2;
      for (const b of P) {
        if (!b.world || (b.puntT || 0) > this.time || sp < 2.5 && b.collisionFilterMask & 4) continue; // a slow truck only clears what it doesn't touch
        const dx = b.position.x - tb.position.x, dz = b.position.z - tb.position.z; if (dx * dx + dz * dz > reach) continue;
        b.updateAABB(); const a = b.aabb;
        const soft = !(b.collisionFilterMask & 4) && b.userData?.breakable?.release && (a.upperBound.y - a.lowerBound.y < 2 || 1 - 2 * (b.quaternion.x ** 2 + b.quaternion.z ** 2) < .8); // a pole or a tree lying in the road, or come to rest against something: trucks don't touch it (props.js letGo), so it's kicked aside at any height
        if (!soft && a.upperBound.y > belly + .12 || a.upperBound.y < belly - 1.8) continue; // taller: the chassis hits it for real
        // nearest point of the prop's box to the truck, in the truck's frame
        const nx = Math.max(a.lowerBound.x, Math.min(tb.position.x, a.upperBound.x)) - tb.position.x, nz = Math.max(a.lowerBound.z, Math.min(tb.position.z, a.upperBound.z)) - tb.position.z;
        const lx = nx * rt.x + nz * rt.z, lz = nx * fw.x + nz * fw.z;
        if (Math.abs(lx) > ext.x + .05 || Math.abs(lz) > ext.z + .1) continue;
        if (soft && !this.crosses(b, tb, rt, fw, ext)) continue;
        b.puntT = this.time + .6; b.wakeUp();
        const side = Math.sign((dx * rt.x + dz * rt.z)) || 1, k = Math.min(1, 220 / Math.max(20, b.mass)), on = soft ? .75 + .25 * k : 1;
        if (b.collisionFilterMask & 4) this.letPass(b, .45);
        b.velocity.set(v.x * on * (.9 + Math.random() * .3) + rt.x * side * (1 + Math.random() * 2.5), Math.min(8, 2.5 + sp * .22 * k + Math.random() * 1.5), v.z * on * (.9 + Math.random() * .3) + rt.z * side * (1 + Math.random() * 2.5));
        b.angularVelocity.set(rt.x * (6 + Math.random() * 6) * (Math.random() < .5 ? 1 : -1), (Math.random() - .5) * 6, rt.z * (6 + Math.random() * 6) * (Math.random() < .5 ? 1 : -1));
        if (sp < 2.5) { b.velocity.set(rt.x * side * 3, 1.6, rt.z * side * 3); b.angularVelocity.scale(.25, b.angularVelocity); continue; } // parked on it: it rolls out from under
        const slow = 1 - Math.min(.06, b.mass / 1200); v.x *= slow; v.z *= slow;
        const br = b.userData?.breakable, at = new THREE.Vector3(b.position.x, a.upperBound.y, b.position.z);
        if (br && !br.broken) {
          if (br.fragile) { br.fragileBy = tb; br.fragileV = v.clone(); br.hp = 0; queueMicrotask(() => br.smash()); }
          else { br.hit(at, new THREE.Vector3(fw.x, -.4, fw.z), 6, Math.min(1.6, sp / 9), 'crash'); if (br.points && !br.scored) { br.scored = true; const f = this.fighters.find(f => f.truck === t && f.human); if (f) this.addScore(br.points, br.name, at, f); } }
        }
      }
    }
  }
  // does a long thing on the ground really run under the truck? (its upright box covers a lot of empty road)
  crosses(b, tb, rt, fw, ext) {
    const p = this._cp ||= new CANNON.Vec3(); for (let i = 0; i < b.shapes.length; i++) {
      const h = b.shapes[i].halfExtents, o = b.shapeOffsets[i]; if (!h) return true; const ax = h.x > h.y && h.x > h.z ? 'x' : h.y > h.z ? 'y' : 'z', n = Math.min(12, Math.ceil(h[ax] / .4));
      for (let j = -n; j <= n; j++) { p.copy(o); p[ax] += h[ax] * j / n; b.quaternion.vmult(p, p); const x = p.x + b.position.x - tb.position.x, z = p.z + b.position.z - tb.position.z; if (Math.abs(x * rt.x + z * rt.z) < ext.x + .1 && Math.abs(x * fw.x + z * fw.z) < ext.z + .1) return true; }
    } return false;
  }
  // after a step in which a truck rammed a parked car (Breakable.ram): the solver treated the car as a 520 kg wall
  // and took a big bite out of the truck's speed. Give most of it back, keep the truck pointing where it was going,
  // and send the car skidding off ahead and to the side so the truck isn't ploughing it down the road.
  settleRams() {
    if (!this.rams.length) return;
    for (const { br, tb, v, w, hs, pinned } of this.rams.splice(0)) {
      const t = tb.userData?.truck; if (!t || t.dead) continue;
      if (pinned) { this.unpin(br, tb); continue; }
      const { keep, shove } = br.ram, dx = v.x / hs, dz = v.z / hs, along = tb.velocity.x * dx + tb.velocity.z * dz, want = hs * keep;
      if (along < want) { tb.velocity.x += dx * (want - along); tb.velocity.z += dz * (want - along); }
      tb.angularVelocity.set(w.x * .7 + tb.angularVelocity.x * .3, w.y * .7 + tb.angularVelocity.y * .3, w.z * .7 + tb.angularVelocity.z * .3);
      const cb = br.body, side = Math.sign((cb.position.x - tb.position.x) * dz - (cb.position.z - tb.position.z) * dx) || (Math.random() < .5 ? -1 : 1);
      const lx = dz * side, lz = -dx * side, push = hs * shove; // lateral: off to whichever side of the bumper the car sat
      cb.wakeUp();
      cb.velocity.set(dx * push + lx * hs * .5, Math.max(cb.velocity.y, Math.min(3.2, .6 + hs * .09)), dz * push + lz * hs * .5);
      cb.angularVelocity.set(cb.angularVelocity.x + (Math.random() - .5) * 2, side * Math.min(4, hs * .18) * (Math.random() < .5 ? 1 : -1) + (Math.random() - .5), cb.angularVelocity.z + (Math.random() - .5) * 2);
    }
  }
  // posts, signs and parked cars a truck is pushing at without getting anywhere (Breakable.pressed)
  pressProps() {
    const dt = this.W.dt || 1 / 60; for (const c of this.W.contacts) {
      const br = c.bi.userData?.breakable || c.bj.userData?.breakable; if (!br || !(br.release || br.ram)) continue;
      const tb = c.bi === br.body ? c.bj : c.bi, t = tb.userData?.truck; if (t && br.release?.mass <= 60 && br.body.type === CANNON.Body.STATIC && Math.abs(c.ni.y) > .5) { br.letGo(tb); continue; } // a truck came down on top of a thin post: it folds, it doesn't hold the truck up
      if (!t || t.dead || Math.abs(t.throttle || 0) < .2 || Math.abs(t.speed()) > 3 || br.pressStep === this.W.stepnumber) continue;
      const f = tb.quaternion.vmult(new CANNON.Vec3(0, 0, Math.sign(t.throttle))), s = c.bi === tb ? 1 : -1; if ((f.x * c.ni.x + f.z * c.ni.z) * s < .2) continue; // pushing at it, not away
      br.pressStep = this.W.stepnumber; br.pressed(tb, dt);
    }
  }
  // a car a truck has been leaning on for a while rolls off sideways over whatever it's jammed against
  unpin(br, tb) {
    const cb = br.body, fw = tb.quaternion.vmult(new CANNON.Vec3(0, 0, 1)), fl = Math.hypot(fw.x, fw.z) || 1, dx = fw.x / fl, dz = fw.z / fl;
    const side = Math.sign((cb.position.x - tb.position.x) * dz - (cb.position.z - tb.position.z) * dx) || (Math.random() < .5 ? -1 : 1);
    cb.wakeUp(); this.letPass(cb, .5);
    cb.velocity.set(dz * side * 4.5 + dx * 2, 5.5, -dx * side * 4.5 + dz * 2);
    cb.angularVelocity.set(dx * side * -5, (Math.random() - .5) * 2, dz * side * -5); // roll about the truck's heading, away from it
    const along = tb.velocity.x * dx + tb.velocity.z * dz; if (along < 4) { tb.velocity.x += dx * (4 - along); tb.velocity.z += dz * (4 - along); }
    br.hit(new THREE.Vector3(cb.position.x, cb.position.y + .3, cb.position.z), new THREE.Vector3(dx, 0, dz), 14 / (br.toughness || 1), .9, 'crash');
  }
  // trucks go through b for `sec` seconds, and until none is still in it: solid again any sooner and the two are stuck inside each
  // other, or thrown apart
  letPass(b, sec) {
    b.collisionFilterMask &= ~4; const until = this.time + sec + 2.5, back = () => {
      if (!b.world) return; if (this.time < until && this.inTruck(b)) return this.after(.1, back); b.collisionFilterMask |= 4;
    }; this.after(sec, back);
  }
  // the truck a body is overlapping, if any (the truck's own box against the body's, both a little shy of their real size)
  inTruck(b, only = null) {
    b.updateAABB(); const a = b.aabb, p = this._ip ||= new CANNON.Vec3(), q = this._iq ||= new CANNON.Vec3();
    for (const t of this.trucks) {
      const tb = t.body; if (only && t !== only || Math.abs(tb.position.x - b.position.x) > 9 || Math.abs(tb.position.z - b.position.z) > 9) continue;
      for (const [hx, hy, hz, c] of t.m.physics.boxes) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k += 2) { // points through the box: corners, edges and middle
        tb.quaternion.vmult(p.set(c.x + hx * .92 * i, c.y + hy * .8 * k, c.z + hz * .95 * j), q); q.vadd(tb.position, q);
        if (q.x < a.lowerBound.x || q.x > a.upperBound.x || q.y < a.lowerBound.y || q.y > a.upperBound.y || q.z < a.lowerBound.z || q.z > a.upperBound.z) continue;
        return t;
      }
    } return null;
  }
  after(sec, fn) { const a = this.act; this.timers.push({ t: this.time + sec, fn: a ? () => { this.focus(a.by, null, a.w); fn(); this.focus(); } : fn }); } // a volley's later shots still know who fired them
  // where the ground (or a deck, or a roof) is under x,z, looking down from y; null if nothing solid is there
  groundAt(x, z, y) {
    const r = this._gr || (this._gr = new CANNON.RaycastResult()); r.reset();
    this.W.raycastClosest(new CANNON.Vec3(x, y + 1, z), new CANNON.Vec3(x, y - 6, z), { collisionFilterMask: ~4 & 0xffff, skipBackfaces: true }, r);
    if (!r.hasHit) return null; const b = r.body;
    if (b.type !== CANNON.Body.STATIC || b.userData?.water) return null;
    return r.hitPointWorld.y;
  }
  // a patch of burning fuel on the ground: hurts trucks in it, lights up anything flammable it touches, then gutters out
  addFire(pos, r = .8, life = 8) { this.fires.push({ pos, r, life, t: 0, tick: Math.random() }); }
  updateFires(dt) {
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const f = this.fires[i]; f.t += dt;
      const k = Math.min(1, f.t * 4) * Math.min(1, (f.life - f.t) / 2.5);
      if (f.t > f.life) { this.fires.splice(i, 1); continue; }
      this.fx.fireAt(f.pos, f.r * (.45 + .55 * k), dt, .07, .55);
      if ((f.tick -= dt) > 0) continue; f.tick = .25;
      for (const t of this.trucks) { if (t.dead) continue; const c = t.center(); if (Math.hypot(c.x - f.pos.x, c.z - f.pos.z) < f.r + 1.2 && Math.abs(c.y - f.pos.y) < 2.5) { t.damage(1.4, 'Fire'); if (Math.random() < .08) t.ignite(); } }
      for (const b of this.breakables) {
        if (!b.flammable || b.burning || b.burntOut || b.broken) continue;
        const c = b.center(); if (Math.hypot(c.x - f.pos.x, c.z - f.pos.z) < f.r + b.radius * .6 && Math.abs(c.y - f.pos.y) < 3) { b.heat += 1.2; if (b.heat > 5) b.ignite(); }
      }
    }
  }
  // brine puddle: anything driving through it loses most of its grip for a moment
  slick(pos, r = 7, life = 10) {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: slickTex(), transparent: true, depthWrite: false, roughness: .05, metalness: .3, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(pos.x, this.heightAt(pos.x, pos.z) + .07, pos.z); m.rotation.y = Math.random() * 7; m.scale.setScalar(.1); this.S.add(m);
    this.slicks.push({ pos: pos.clone(), r, life, t: 0, m });
  }
  updateSlicks(dt) {
    for (let i = this.slicks.length - 1; i >= 0; i--) {
      const s = this.slicks[i]; s.t += dt; s.m.scale.setScalar(Math.min(1, .1 + s.t * 3)); s.m.material.opacity = Math.min(1, (s.life - s.t) / 2);
      if (s.t > s.life) { this.S.remove(s.m); s.m.geometry.dispose(); s.m.material.dispose(); this.slicks.splice(i, 1); continue; }
      for (const t of this.trucks) { const c = t.body.position, dx = c.x - s.pos.x, dz = c.z - s.pos.z; if (dx * dx + dz * dz < s.r * s.r && c.y - this.heightAt(c.x, c.z) < 2.5) { if (!(t.slipT > 0) && Math.abs(t.speed()) > 4) sfx.splash(t.center()); t.slipT = .5; } }
    }
  }
  inPuddle(x, z) {
    for (const p of this.puddles) { const dx = x - p.x, dz = z - p.z, u = dx * p.c - dz * p.s, v = dx * p.s + dz * p.c; if ((u / p.rx) ** 2 + (v / p.rz) ** 2 < 1) return p; }
    return null;
  }
  updatePuddles(dt) {
    for (const t of this.trucks) {
      if (t.dead) continue; const v = t.body.velocity, sp = Math.hypot(v.x, v.z); if (sp < 2) continue;
      let wet = 0, drag = 1;
      for (let i = 0; i < 4; i++) {
        const wi = t.vehicle.wheelInfos[i]; if (!t.grounded?.[i] || t.wheelLost?.[i]) continue; const wp = wi.worldTransform.position, p = this.inPuddle(wp.x, wp.z); if (!p) continue;
        wet++; p.rip = 1; drag = Math.min(1, 3.6 / p.rx); // a puddle that has spread wide is a thin film: crossing it costs no more speed
        const n = Math.min(4, 1 + sp / 8) * (this.fx.budget < 2000 ? .5 : 1);
        for (let k = 0; k < n; k++) this.fx.emit('water', new THREE.Vector3(wp.x, wp.y - .25, wp.z), { vel: new THREE.Vector3(-v.x * .35 + (Math.random() - .5) * 5, 2.5 + Math.random() * sp * .22, -v.z * .35 + (Math.random() - .5) * 5), size: .3, grow: 1.4, life: .9 });
      }
      if (wet) {
        const k = Math.max(0, 1 - dt * .5 * wet * drag); t.body.velocity.x *= k; t.body.velocity.z *= k; // water drags at the tires
        if (!t.splashT || this.time - t.splashT > .35) { t.splashT = this.time; sfx.splash(t.center()); }
      }
    }
    for (const p of this.puddles) if (p.rip > 0) { p.rip = Math.max(0, p.rip - dt * 1.5); p.m.material.roughness = .04 + p.rip * .35; }
  }
  // A sheared hydrant: a hard white jet of water ten metres up, a crown where it breaks into rain, mist drifting off
  // downwind, a ring of splash at the foot and a puddle that spreads while it runs. Trucks in the column get lifted.
  // Puddles already lying under the spray fill up too; one the pipe stands in simply takes the water.
  geyser(pos, life = 25, silt = null) {
    const wind = new THREE.Vector3(Math.random() - .5, 0, Math.random() - .5).normalize().multiplyScalar(.6 + Math.random() * .8);
    const g = { pos: pos.clone(), life, t: 0, wind, acc: 0, mesh: geyserMesh(), pud: null };
    g.mesh.position.copy(pos); this.S.add(g.mesh);
    const had = this.puddles || [], fx = pos.x + wind.x, fz = pos.z + wind.z, own = !silt && had.length ? this.inPuddle(fx, fz) : null;
    if (own) g.pud = own; else { puddle(this, fx, fz, .6, .5, undefined, silt); g.pud = this.puddles[this.puddles.length - 1]; }
    g.fed = silt ? [] : this.puddles.filter(p => p !== g.pud && Math.hypot(p.x - fx, p.z - fz) < p.rx + 3.5); // the crown rains down this far out
    this.geysers.push(g); sfx.splash(pos);
  }
  updateGeysers(dt) {
    const V3 = THREE.Vector3, R = Math.random;
    for (let i = this.geysers.length - 1; i >= 0; i--) {
      const g = this.geysers[i]; g.t += dt;
      const k = Math.max(0, Math.min(1, (g.life - g.t) / 4)) * Math.min(1, g.t * 4); // ramps up as the main lets go, sputters out at the end
      if (g.t > g.life) { this.S.remove(g.mesh); this.geysers.splice(i, 1); continue; }
      const H = 3 + 8.5 * k * (.92 + .08 * Math.sin(g.t * 13) * Math.sin(g.t * 5.3)); // the pressure surges a little
      const m = g.mesh, u = m.userData; m.visible = k > .02;
      u.col.scale.set(.75 + .25 * k, H, .75 + .25 * k); u.crown.position.y = H; u.crown.scale.setScalar(.5 + k * .9);
      u.colMat.opacity = .62 * k; u.crownMat.opacity = .5 * k; u.tex.offset.y = -g.t * 3.2; u.tex2.offset.y = -g.t * 1.6;
      // particles: a dense core, droplets falling out of the crown downwind, mist, and a splash ring at the foot
      g.acc += dt * 60; const n = Math.min(12, Math.floor(g.acc)); g.acc -= n;
      const p = g.pos, w = g.wind;
      for (let j = 0; j < n; j++) {
        const up = H * 1.32 + R() * 1.5;
        this.fx.emit('water', new V3(p.x + (R() - .5) * .2, p.y + .2, p.z + (R() - .5) * .2), { vel: new V3((R() - .5) * .8 + w.x * .4, up * k + 2, (R() - .5) * .8 + w.z * .4), size: .3, grow: .8, life: .9 + R() * .5 });
        if (R() < .7) { const a = R() * 6.283, s = 1.5 + R() * 2.5; // rain out of the crown
          this.fx.emit('water', new V3(p.x + w.x * H * .15, p.y + H * .95, p.z + w.z * H * .15), { vel: new V3(Math.cos(a) * s + w.x * 2.2, R() * 2, Math.sin(a) * s + w.z * 2.2), size: .16, grow: .3, life: 1.3 + R() * .5 }); }
        if (R() < .45) { const a = R() * 6.283, s = 2 + R() * 3; // splash at the foot
          this.fx.emit('water', new V3(p.x, p.y + .15, p.z), { vel: new V3(Math.cos(a) * s, 1.5 + R() * 2, Math.sin(a) * s), size: .14, grow: .35, life: .45 }); }
      }
      if (R() < dt * 14 * k) this.fx.emit('mist', new V3(p.x + (R() - .5) * 2, p.y + H * (.5 + R() * .5), p.z + (R() - .5) * 2), { vel: new V3(w.x * 2.5, -.3, w.z * 2.5), size: 1.4, grow: 4.5, life: 2.4, opacity: .22 });
      if (R() < dt * 6 * k) this.fx.emit('mist', new V3(p.x + w.x * 2, p.y + .4, p.z + w.z * 2), { vel: new V3(w.x * 1.5, .3, w.z * 1.5), size: 1.2, grow: 3.5, life: 1.8, opacity: .18 });
      if (R() < dt * 2.5) sfx.splash(p);
      this.wetScreen?.(new V3(p.x + w.x * 2, p.y + H * .6, p.z + w.z * 2), Math.min(1, k * 1.1)); // drops on the lens if you're close (rate-limits itself)
      soakPuddle(this, g.pud, dt * k * 1.7); g.pud.rip = Math.max(g.pud.rip, .5 * k); // the puddle spreads for as long as it runs, and the falling water keeps it rippling
      for (const q of g.fed) { soakPuddle(this, q, dt * k * .9); q.rip = Math.max(q.rip, .3 * k); }
      // the column of water shoves anything standing in it upward, and puts out burning trucks
      for (const d of [...this.dyn, ...this.debris, ...this.trucks]) {
        const b = d.body; if (b.type !== CANNON.Body.DYNAMIC) continue;
        const dx = b.position.x - p.x, dz = b.position.z - p.z;
        if (dx * dx + dz * dz < 2.2 && b.position.y < p.y + 9) { b.wakeUp(); const tr = b.userData?.truck; if (tr && b.velocity.y > 3) continue; b.applyForce(new CANNON.Vec3(dx * b.mass * 3, b.mass * (tr ? 23 : 26) * k, dz * b.mass * 3)); }
      }
      for (const t of this.trucks) if (t.burnT > 0 && t.center().distanceTo(p) < 4) t.burnT = 0;
    }
  }

  // engines for every truck, tyre squeal for yours, and how hot the music should run
  updateSound(dt) {
    this.heat = Math.max(0, (this.heat || 0) - dt * .06);
    const me = this.truck;
    for (const f of this.fighters) {
      const t = f.truck; if (!t || f.away) continue;
      if (f.engine?.alive && !f.engine.rec && engineSamplesReady()) { f.engine.stop(); f.engine = null; } // the recordings finished loading: swap the synth out
      if ((!f.engine || !f.engine.alive) && audioReady() && !engineSamplesLoading()) f.engine = new Engine(f.char.voice || 'v8', { spatial: f.human !== 1, level: f.human === 1 ? 1 : .5 });
      if (f.human === 1 && !f.started && audioReady() && (this.time || 0) < 4) f.started = engineStart(f.char.voice || 'v8');
      f.engine?.update(dt, t.speed(), t.throttle || 0, t.center(), !t.dead);
      // slamming on the brakes at speed (brake held against the way you're rolling): the tyres howl, once per stop
      if (f.engine && !t.dead && (f.human || t.center().distanceTo(me?.center() || t.center()) < 25)) {
        const b = t.body, q = b.quaternion, fw = q.vmult(new CANNON.Vec3(0, 0, 1)), vf = fw.dot(b.velocity), thr = t.throttle || 0;
        const hard = Math.abs(vf) > 9 && thr * Math.sign(vf) < -.5 && t.contacts > 1;
        if (hard && !f.braking && this.time - (f.brakeT || -9) > 1.6) { f.brakeT = this.time; f.engine.brake(Math.min(1, (Math.abs(vf) - 9) / 12), t.center()); }
        f.braking = hard;
      }
      if (!f.isPlayer && me && !t.dead && !me.dead && t.center().distanceTo(me.center()) < 22) this.heat = Math.max(this.heat, .75);
    }
    if (me && !me.dead) {
      const b = me.body, q = b.quaternion, r = q.vmult(new CANNON.Vec3(1, 0, 0)), side = Math.abs(r.dot(b.velocity));
      const grounded = me.contacts > 1;
      tyres(grounded ? (side - 3.5) / 7 + (me.handbrake ? .3 : 0) * Math.min(1, Math.abs(me.speed()) / 8) : 0, this.level.surface);
    } else tyres(0);
    music.heat(this.heat);
  }
  dispose() {
    this.goo?.dispose(); this.pudWarm?.geometry.dispose(); this.pudWarm?.material.dispose();
    for (const fn of this.cleanups) try { fn(); } catch (e) { /* keep tearing down */ }
    for (const f of this.fighters) f.engine?.stop(); for (const e of this.extraEngines || []) e.stop(); tyres(0);
    // shadow maps belong to the lights, not the materials: without this every match left its sun's 4096² depth map
    // (64 MB) and any spotlight maps on the GPU, and a long session ran the tab out of graphics memory
    this.S.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.isLight && o.shadow) { o.shadow.map?.dispose(); o.shadow.map = null; o.shadow.dispose?.(); }
      const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { if (!x?.isMaterial) return; x.map?.dispose?.(); x.emissiveMap?.dispose?.(); x.alphaMap?.dispose?.(); x.bumpMap?.dispose?.(); x.aoMap?.dispose?.(); x.dispose(); }); }); // (the relief maps were never let go: ~25 MB of graphics memory left behind by every match)
      // one bad entry used to throw here and leave the old match half torn down
    // cannon keeps its last step/collide event objects in module scope with event.target = the world, so the world,
    // every body, their userData (breakables, trucks) and through them this whole match stayed alive until the next
    // match's first step: ~100 MB of JS heap held for nothing while the menus ran
    const W = this.W; for (let i = W.constraints.length - 1; i >= 0; i--) W.removeConstraint(W.constraints[i]);
    for (let i = W.bodies.length - 1; i >= 0; i--) { const b = W.bodies[i]; W.removeBody(b); b.userData = null; b._listeners = {}; } W._listeners = {};
    try { W.step(1 / 60); } catch (e) { /* an empty step clears cannon's module-level pair and contact lists */ }
    this.S.clear();
  }
}
