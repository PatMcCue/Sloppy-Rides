// Sloppy Rides: menus (title → lot → driver → weapons), the showroom turntable, the match, the HUD.
// Everything is drivable with a controller; mouse and keyboard work too.
import { KINDS as TREE_KINDS, plantTree } from './trees.js';
import { PLANTS, planting } from './plants.js';
import { parkedCar, CAR_TYPES } from './cars.js'; // test hook: __fh.parkedCar(game, x, z, yaw, color, { type })
import { portraitURL, silhouetteURL } from './portraits.js';
import { buildCourt } from './court.js';
import { weld } from './weld.js';
import { surf } from './levels/mats.js';
import * as THREE from 'three';
import { Box, Cyl, Ball, setShapeQuality, memo } from './shape.js';
import { lighten, enableShadowLayer, lodStats, tickLod, ShadowBatch, forgetShapes } from './lod.js';
import { sortByProgram, updateScene, walk, singlePass, ownDepth } from './fastloop.js';
import { bareStats, leafOff, leafOn } from './bare.js';
import { addCull, tickCull, cullStats } from './cull.js';
import { rich } from './rich.js';
import { setupWetLights } from './wetlights.js';
import { softShadows, softenSun } from './softsun.js';
import { dressTruck, capturePaintEnv, tickPaintEnv, garageEnv } from './paint.js';
// trucks are never culled piece by piece: their pieces are drawn in batches (truckbatch.js), which own their layers
const noCull = t => { t.m.root.traverse(o => { o.userData.noCull = true; }); for (const w of t.m.wheels) w.group.traverse(o => { o.userData.noCull = true; }); };
import { collapseGroups } from './bake.js';
import { persist, onCloudChange, cloud, cgLoaded, cgPlaying, cgHappy } from './cloudsave.js';
import { TruckBatch, batchStats } from './truckbatch.js';
import './fastray.js';
import { mudT } from './mud.js';
import { pops } from './hitfx.js';
import { Coach, resetCoach } from './coach.js';
import { STORIES, PRIZES, BONUS, storyOf, storyAt, storyOpen, storiesDone, heatOf, clearStop } from './story.js';
import * as CANNON from 'cannon-es';
import { Chain, ScenePass, FinishPass, GlowPass } from './finish.js';
import { slimShadow } from './slimshadow.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { captureWaterEnv, tickWaterEnv, waterFallback } from './waterkit.js';
import { input } from './input.js';
import { touch, fitUI } from './touch.js';
import { LOWMEM } from './lowmem.js';
import { light, LIGHT_RIVALS } from './lighter.js';
import { sw2 } from './switch2.js';
import { rumble } from './rumble.js';
import { ROSTER, BOSS, INSPECTOR } from './roster.js';
import { BURNT } from './truck.js';
import { WEAPONS, weaponById, mountWeapons, warmupGroup } from './weapons.js';
import { Game } from './game.js';
import { notes } from './notes.js';
import { school } from './levels/school.js';
import { rally } from './levels/rally.js';
import { railyard } from './levels/railyard.js';
import { pier } from './levels/pier.js';
import { drivein } from './levels/drivein.js';
import { mall } from './levels/mall.js';
import { lake } from './levels/lake.js';
import { desert } from './levels/desert.js';
import { camp } from './levels/camp.js';
import { stadium } from './levels/stadium.js';
import { park } from './levels/park.js';
import { campus } from './levels/campus.js';
import { sfx, unlockAudio } from './fx.js';
import { Y8, away, startY8, watchAway } from './y8.js';
import { hush, audioLoad, audioBlocked, audioOff, audioStats, primeAudio, ENGINE_MIX, toggleAudioPanel, weatherAudio, music, ambience, listen, audioReady, meterRead, setVolume, audioHealth, _graph, _poisonForTest, sampleGroups, busLevels } from './audio.js';
import { ENDINGS } from './endings.js';
import { _missing, LANGS, dense, lang, langTag, onLang, setLang, tr, upper } from './i18n.js';
import * as PG from './progress.js';
import { StampWatch, STAMPS, iconImage, loadStamps, resetStamps, completion, hasStamp } from './stamps.js';
import { paintCard, cardChip } from './card.js';
import { reveal, revealing, revealSkip } from './reveal.js';
import { layCard, stampCard } from './cardstamp.js';
import { applyAtmosphere, NATIVE_TOD } from './weather.js';
import { BATTLE_ROWS, POWER_WEAPONS, loadBattle, saveBattle, cycleBattle, battleOpt, matchRules, fairRules } from './battle.js';
import { toon, paint, paintCached, paintRest, addOutline, chrome, outlinePx } from './kit.js';
import { wear, surfaceK, dirtK } from './surface.js';
import { TENT4, skipDarkLights } from './shaderdiet.js';
import { Goo } from './goo.js';
import { grain, groundDetail } from './detail.js';
import { markTexture } from './tyremarks.js';
import { initModels } from './models.js';
import { RUSH, Wind, rushFrame, rushOf, tickRush, widen } from './rush.js';
import { cabCam, cabOn, cabLayers, cabShadowLayers, cabReset, cabRig, cabGlassQuad, cabWipers, cabGoo, cabFrame, cabWarm } from './cab.js';
import './foliage.js';
import { camGuard, camInside, buildSolidMap } from './camguard.js';
import { buildSiteMap, bakeGlow } from './sitemap.js';
import { relief, slimGlow } from './relief.js'; // leaves and needles for every plant (hooks into shape.js pineTier)
import { track, setBase, setPerfSource, setStatsEnabled, statsDefault, screenView, matchStart, matchEnd, inMatch, frame as statFrame, crumb, crumbLog, _metrics } from './metrics.js';

const $ = id => document.getElementById(id);
// players 3 and 4 get copies of player 2's HUD box (ids end in 3 and 4)
for (const k of [4, 3]) $('hud2').insertAdjacentHTML('afterend', $('hud2').outerHTML.replace(/id="(\w+?)2"/g, `id="$1${k}"`).replace('class="p2"', `class="p2 p${k}"`));
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LEVELS = [
  { ...railyard, art: paintRailyard, ready: true },
  { ...school, art: paintSchool, ready: true },
  { ...rally, art: paintRally, ready: true },
  { ...pier, art: paintPier, ready: true },
  { ...drivein, art: paintDriveIn, ready: true },
  { ...mall, art: paintMall, ready: true },
  { ...lake, art: paintLake, ready: true },
  { ...desert, art: paintDesert, ready: true },
  { ...camp, art: paintCamp, ready: true },
  { ...stadium, art: paintStadium, ready: true },
  { ...park, art: paintPark, ready: true },
  { ...campus, art: paintCampus, ready: true },
];

// ---------- renderer and post ----------
// Shadow edges: three's PCF rotates its 5 taps by per-pixel noise, which only looks right with temporal AA behind it.
// Without TAA that noise is a speckled, dotted rim on every shadow. A fixed 3x3 grid of hardware-filtered taps
// (a 4x4-texel tent) gives a clean soft edge instead: TENT4 is that grid in four lookups (shaderdiet.js).
skipDarkLights();
{
  const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k];
  const a = src.indexOf('float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;'), b = src.indexOf(') * 0.2;', a); // three's build strips comments, so anchor on code
  if (a > 0 && b > a) THREE.ShaderChunk[k] = src.slice(0, a) + TENT4 + src.slice(b + ') * 0.2;'.length);
  else console.warn('shadow filter patch did not apply: three changed its PCF code');
}
// no MSAA on the canvas: everything goes through the post chain, so it would only cost memory and a resolve per frame
const R = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
initModels(R);
if (LOWMEM) R.capabilities.maxTextureSize = Math.min(R.capabilities.maxTextureSize, 1024); // phones: three scales bigger images down on upload (lowmem.js)
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(innerWidth, innerHeight);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .85;
$('stage').appendChild(R.domElement); R.info.autoReset = false; pops.mount($('stage')); // damage pops, WRECKED stamps, speech bubbles (hitfx.js)
const envTex = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), .04).texture;
const menuCam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .1, 500);
const gameCam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .1, 2200); // far: the land past the fence runs on to the horizon (levels/backdrop.js)
// ---------- water on the lens ----------
// Spray, splashes and sinking throw water onto the camera. The water lives in a small height map per player (a 2D
// canvas): every splash paints a fat irregular blob with spatter flung out round it and a mist of specks, and the big
// blobs turn into runners that crawl down the glass, wobbling, stalling and speeding up, merging when they meet,
// thinning as they go and leaving a wet streak that breaks into beads as it dries. The shader thresholds the map,
// so overlapping blobs merge like real water, and bends the picture through its slope with a dark meniscus and a
// glint. Everything evaporates in a few seconds and the pass switches itself off when the lens is dry.
// Trigger it with game.wetScreen(worldPos, strength 0..1).  DROPS = how much clean water sticks.
// In the cab view (cab.js) the water is cut to the windshield's outline on screen (q0..q3, counter-clockwise), so it
// reads as rain, mud and snow on the glass in front of you, and the wipers clear it.
const LENS = { uniforms: { wet: { value: null }, texel: { value: new THREE.Vector2(1 / 256, 1 / 144) }, fog: { value: 0 }, useQ: { value: 0 }, q: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) } },
  glsl: `uniform sampler2D wet; uniform vec2 texel; uniform float fog; uniform float useQ; uniform vec2 q[4];
    float H(vec2 p){ return texture2D(wet, p).r; }
    float side(vec2 a, vec2 b){ vec2 d = b - a; return (d.x * (vUv.y - a.y) - d.y * (vUv.x - a.x)) / max(length(d), 1e-4); }
    vec4 lens(){
      vec3 hm = texture2D(wet, vUv).rgb; float h = hm.r, mud = clamp(hm.g / max(h, .02), 0., 1.), snow = clamp(hm.b / max(h, .02), 0., 1.); // G/R: how much of it is mud, B/R: snow
      vec4 base = pic(vUv);
      float glassM = 1.;
      if (useQ > .5) { glassM = smoothstep(0., .005, min(min(side(q[0], q[1]), side(q[1], q[2])), min(side(q[2], q[3]), side(q[3], q[0])))); if (glassM <= 0.) { return base; } }
      if (fog * glassM > .005) { // fogged up after a snowbank: a cold, milky blur, thickest round the edges, clearing from the middle out
        vec2 cc = vUv - .5; float edge = smoothstep(.15, .75, length(cc * vec2(1.6, 1.)));
        float f = clamp(fog * (.55 + .6 * edge), 0., .92) * glassM; vec2 o = vec2(.004, .007) * (1. + 2. * f);
        vec3 bl = (pic(vUv + o).rgb + pic(vUv - o).rgb + pic(vUv + vec2(o.y, -o.x)).rgb + pic(vUv - vec2(o.y, -o.x)).rgb) * .25;
        base.rgb = mix(base.rgb, mix(bl, vec3(.78, .84, .9), .55), f);
      }
      if (h < .03) { return base; }
      vec2 e = texel * 1.5;
      vec2 g = vec2(H(vUv + vec2(e.x, 0.)) - H(vUv - vec2(e.x, 0.)), H(vUv + vec2(0., e.y)) - H(vUv - vec2(0., e.y)));
      vec2 E = texel * 6.; // the wide slope: still curved in the middle of a fat drop, where the map tops out
      vec2 G = vec2(H(vUv + vec2(E.x, 0.)) - H(vUv - vec2(E.x, 0.)), H(vUv + vec2(0., E.y)) - H(vUv - vec2(0., E.y))) * .45;
      float water = smoothstep(.27, .34, h);             // inside a drop or a rivulet
      float film = smoothstep(.03, .27, h) * (1. - water); // the thin wet smear round them and along drying streaks
      float body = clamp((h - .3) * 1.6, 0., 1.);        // how thick: flat on top of a big blob, steep at the edge
      vec2 bend = -g * 2.2 - G * (2. + 4. * body);                 // a drop is a lens: the picture slides against its slope (flips it)
      vec3 refr = pic(vUv + bend * .07).rgb * .6 + pic(vUv + bend * .11).rgb * .4;
      float slope = length(g) * 12.;
      vec3 n = normalize(vec3(-g * 7., 1.));
      float spec = pow(max(0., dot(n, normalize(vec3(-.3, .5, .81)))), 160.) * 1.1;
      float lip = smoothstep(.0, .8, slope) * (1. - smoothstep(.5, .9, body));  // dark meniscus where it's steep
      float catchL = smoothstep(.2, .7, slope) * smoothstep(0., .02, g.y) * .1; // light gathers in the lower edge
      vec3 wc = refr * (1.05 - .38 * lip) + .02 + spec + catchL;
      vec3 col = mix(base.rgb, wc, water * .92);
      col = mix(col, pic(vUv - g * .05).rgb * 1.03 + .01, film * .55);
      if (mud > .02) { // mud: opaque and lumpy, dark and glossy where it's thick, drying to a pale crust where it's thin (it doesn't bead away)
        float thick = smoothstep(.16, .6, h), mv = smoothstep(.07, .14, h);
        float grit = fract(sin(dot(floor(vUv / texel * .5), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 mc = mix(vec3(.3, .2, .1), vec3(.09, .048, .02), thick) * (.9 + .2 * grit); // linear colour: pale crust to dark wet brown
        mc *= clamp(1. + dot(g * 9. + G * 3., vec2(-.45, .8)), .55, 1.45); // lit from above-left: lumps and ridges
        mc += spec * thick * .5;
        col = mix(col, mc, mud * mv * mix(.8, .97, thick));
      }
      if (snow > .02) { // powder snow: white, opaque and crystalline where it's packed, a blue translucent slush where it's thin and melting
        float thick = smoothstep(.1, .45, h), sv = smoothstep(.05, .11, h);
        float grit = fract(sin(dot(floor(vUv / texel * .7), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 sc = mix(vec3(.5, .62, .78), vec3(.9, .94, 1.), thick) * (.9 + .14 * grit);
        sc *= clamp(1. + dot(g * 7. + G * 3., vec2(-.45, .8)), .7, 1.25);
        sc += step(.985, grit) * thick * .7; // glints off the crystals
        col = mix(col, sc, snow * sv * mix(.5, .94, thick));
      }
      return vec4(mix(base.rgb, col, glassM), base.a);
    }` };
// render targets with 4x MSAA: the composer otherwise renders without any anti-aliasing and every edge stair-steps
const palOn = !/[?&]nopalette/.test(location.search); // the painting palette (palette.js); ?nopalette turns it off for comparison
const mkChain = cam => { const c = new Chain(R, innerWidth, innerHeight), r = new ScenePass(new THREE.Scene(), cam), l = { enabled: false, uniforms: THREE.UniformsUtils.clone(LENS.uniforms), glsl: LENS.glsl }, b = new GlowPass(new THREE.Vector2(innerWidth, innerHeight), .6, .45, 1.05);
  c.lens = l; for (const p of [r, c.glow = b, c.finish = new FinishPass(palOn, b, l)]) c.addPass(p); return { cam, comp: c, rp: r, bloom: b }; };
const { comp, rp, bloom } = mkChain(menuCam);
// split screen: players 2 to 4 each get their own camera and post chain, drawn into their part of the canvas
// (the targets are only sized up when a split-screen match needs them; until then they sit at 2x2 and cost nothing)
const mkView = () => mkChain(new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .1, 2200));
const extraViews = [mkView(), mkView(), mkView()];
const gameCam2 = extraViews[0].cam, comp2 = extraViews[0].comp;
const cams = [gameCam, ...extraViews.map(v => v.cam)], comps = [comp, ...extraViews.map(v => v.comp)], rps = [rp, ...extraViews.map(v => v.rp)], blooms = [bloom, ...extraViews.map(v => v.bloom)];
const lensPass = comps.map(c => c.lens); // water on each player's lens: finish.js draws it
cabLayers(cams); // each camera also draws its own cab layer (cab.js)
// the painting palette (palette.js): the last colour grade (in FinishPass), plus warmer sun, violet shadow fill and thinner haze in
// paletteScene(). Lighter at sunset and night, which are already warm / blue. ?nopalette turns it off for comparison.
function paletteScene() { const S = game?.S; if (!S || !palOn) return;
  const tod = game.atmo?.tod || 'day'; comps.forEach(c => { c.finish.uniforms.k.value = { sunset: .4, night: .6 }[tod] ?? 1; });
  for (const o of S.children) {
    if (o.isHemisphereLight) { o.groundColor.lerp(new THREE.Color('#5a4c86'), .55); o.color.lerp(new THREE.Color('#bcd2ff'), .3); }
    else if (o.isDirectionalLight && tod === 'day') o.color.lerp(new THREE.Color('#ffe2b8'), .45);
  }
  if (S.fog && S.fog.far) { S.fog.near *= 1.5; S.fog.far *= 1.6; } }
function wetGlass() {
  const W = { H: 270, w: 0, runners: [], dry: 0, acc: 0, live: false, fog: 0, air: 0 }; // air: 0..1, how hard driving forward blows the water back
  W.store = document.createElement('canvas'); W.sx = W.store.getContext('2d'); // what's settled on the glass
  W.view = document.createElement('canvas'); W.vx = W.view.getContext('2d');   // that plus the moving runners, this frame
  W.tex = new THREE.CanvasTexture(W.view); W.tex.colorSpace = THREE.NoColorSpace; W.tex.minFilter = W.tex.magFilter = THREE.LinearFilter; W.tex.generateMipmaps = false;
  W.size = aspect => { const w = Math.max(64, Math.round(W.H * aspect)); if (w === W.w) return; W.w = w; for (const c of [W.store, W.view]) { c.width = w; c.height = W.H; } W.reset(); };
  W.reset = () => { W.runners.length = 0; W.live = false; W.dry = 0; W.fog = 0; for (const x of [W.sx, W.vx]) { x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, W.w || 1, W.H); } };
  return W;
}
const lens = [wetGlass(), wetGlass(), wetGlass(), wetGlass()];
function dab(x, cx, cy, r, a, mud = 0) { // mud: 0 water, 1 mud, 2 snow // one soft mound of water; overlapping mounds add up, and the shader cuts them at a level, so they merge
  if (r < .4) return; const c = mud === 2 ? '255,0,255' : mud ? '255,255,0' : '255,0,0', g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(.55, `rgba(${c},${a * .55})`); g.addColorStop(1, `rgba(${c},0)`);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
}
const DROPS = .8; // how much of each splash of clean water ends up on the glass (Pat 2026-12-23: "at times a tad too much"); mud and snow are untouched
function splat(W, cx, cy, R, w, mud, snow) { // one hit: lumpy middle, spatter thrown outward in streaks, fine mist. Mud: thicker, chunkier, fewer runs
  const x = W.sx, M = mud || snow ? 1 : 0, C = snow ? 2 : M, D = M ? 1 : DROPS; x.globalCompositeOperation = 'lighter';
  for (let i = 0, n = 3 + Math.floor(Math.random() * 4) + M * 3; i < n; i++) { const a = Math.random() * 6.28, d = R * Math.random() * (.55 + M * .3); dab(x, cx + Math.cos(a) * d, cy + Math.sin(a) * d, R * (.45 + Math.random() * .5), .75, C); }
  for (let i = 0, n = Math.round((6 + 16 * w * Math.random() + R * .6) * (mud ? .7 : D)); i < n; i++) { // spatter: little teardrops, stretched along the way they flew
    const a = Math.random() * 6.28, d = R * (1 + Math.random() * 2.2), r = Math.max(.8, R * (.06 + Math.random() * .18) * (1.4 - d / R / 3.2)) * (1 + M * .4), px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    dab(x, px, py, r, .9, C); dab(x, px - Math.cos(a) * r * 1.1, py - Math.sin(a) * r * 1.1, r * .65, .7, C); if (Math.random() < .3) dab(x, px - Math.cos(a) * r * 2.1, py - Math.sin(a) * r * 2.1, r * .4, .6, C);
  }
  for (let i = 0, n = Math.round(20 * w * (mud ? .5 : D)); i < n; i++) { const a = Math.random() * 6.28, d = R * (.8 + Math.random() * 4.5); dab(x, cx + Math.cos(a) * d, cy + Math.sin(a) * d, .8 + Math.random() * 1.6, .55 + Math.random() * .5, C); }
  if (!snow && R > 7 - 4.5 * W.air && (!mud || Math.random() < .6)) W.runners.push({ x: cx, y: cy, m: R * .62, vx: 0, wait: .25 + Math.random() * .6 + M, stall: 0, mud: M }); // heavy enough to run (mud takes a moment to let go)
  // a few more of the thicker spatter drops are heavy enough to crawl, too
  for (let i = 0, n = snow ? 0 : Math.random() < Math.max(w, W.air) * (mud ? .4 : D) ? 1 + Math.floor(Math.random() * (2 + W.air * 3)) : 0; i < n; i++) { /* the wind tears more of them loose */ const a = Math.random() * 6.28, d = R * (1.2 + Math.random()); W.runners.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, m: R * (.28 + Math.random() * .15), vx: 0, wait: .5 + Math.random() + M, stall: 0, mud: M }); }
  W.live = true; W.dry = 0;
}
function wetScreen(pos, strength = 1, kind = 'water') {
  if (!game) return;
  cams.forEach((cam, k) => {
    if (k >= splitN) return;
    const d = cam.position.distanceTo(pos), fw = new THREE.Vector3(); cam.getWorldDirection(fw);
    const facing = d < .5 ? 1 : .45 + .55 * Math.max(0, fw.dot(pos.clone().sub(cam.position).normalize()));
    const w = Math.min(1, strength * Math.max(0, 1 - d / 8) * facing); if (w <= .02) return;
    const W = lens[k], now = game.time; if (W.at === now) return; W.at = now; // at most one burst a frame
    W.size(cam.aspect); const wet = kind === 'water', most = wet ? 18 : 26; if (W.runners.length > most) W.runners.splice(0, W.runners.length - most);
    if (kind === 'snow') W.fog = Math.min(1, W.fog + w * .9); // the cold powder fogs the glass
    const Q = glassQ[k]; let x0 = 0, x1 = 1, y0 = .05, y1 = .85; // in the cab: aim at the windshield's box on screen
    if (Q) { x0 = Math.max(0, Math.min(...Q.map(p => p[0]))); x1 = Math.min(1, Math.max(...Q.map(p => p[0]))); y0 = Math.max(0, 1 - Math.max(...Q.map(p => p[1]))); y1 = Math.min(1, 1 - Math.min(...Q.map(p => p[1]))); }
    for (let i = Math.max(1, Math.round((w * 2.4 + Math.random() * w * 1.5) * (wet ? DROPS : 1))); i > 0; i--)
      splat(W, W.w * (x0 + Math.random() * (x1 - x0)), W.H * (y0 + Math.random() * (y1 - y0)), W.H * (.025 + Math.random() * .05) * (.5 + w * .7) * (wet ? .92 : 1), w, kind === 'mud', kind === 'snow');
  });
}
const glassQ = [null, null, null, null]; // per player: the windshield on screen in the cab view, else null
function tickLens(dt) {
  lens.forEach((W, k) => {
    const P = lensPass[k];
    if (game?.underwater?.() && W.live) W.reset();
    // cab view: cut the water to the glass, and let the wipers drag it off
    const Q = glassQ[k] = game && cabRig(k) ? cabGlassQuad(k, cams[k]) : null; P.uniforms.useQ.value = Q ? 1 : 0; if (Q) Q.forEach((p, i) => P.uniforms.q.value[i].set(p[0], p[1]));
    const sweeps = game && cabRig(k) ? cabWipers(k, dt, cabGoo(k, game, dt) || W.live || game.storm?.kind === 'rain') : null;
    if (sweeps && W.live && W.w) wipe(W, sweeps, cams[k]);
    if (!W.live || !dt) { P.enabled = W.live; return; }
    dt = Math.min(dt, .05); // a long frame shouldn't fling runners across the glass
    const x = W.sx, H = W.H;
    // the wind of driving forward: the air hits the glass low in the middle and streams up and out over it, so the
    // faster you go the more the water is shoved up the screen and out toward the edges (reversing: it just drips)
    const me = game.players?.[k]?.truck, fs = me && !me.dead ? me.speed() : 0;
    W.air += (Math.min(1, Math.max(0, (fs - 3) / 24)) - W.air) * Math.min(1, dt * 4);
    let cx = W.w * .5, cy = H * .78; // where the air meets the glass: low centre of the view, or of the windshield in the cab
    if (Q) { cx = W.w * (Q[0][0] + Q[1][0] + Q[2][0] + Q[3][0]) / 4; cy = H * (1 - Math.min(...Q.map(p => p[1]))) * .85 + H * (1 - Math.max(...Q.map(p => p[1]))) * .15; }
    // drying: take a little off everywhere, evenly, so thin streaks bead up and vanish first and fat blobs last
    W.acc += dt * 62; const off = Math.floor(W.acc); W.acc -= off;
    if (off > 0) { x.globalCompositeOperation = 'difference'; x.fillStyle = `rgb(${off},${off},${off})`; x.fillRect(0, 0, W.w, H); }
    x.globalCompositeOperation = 'lighter';
    const R = W.runners;
    for (let i = R.length - 1; i >= 0; i--) {
      const q = R[i];
      if (q.wait > 0) { q.wait -= dt; continue; }
      if (q.stall > 0) q.stall -= dt; else if (Math.random() < dt * (q.mud ? 1.6 : .9) * (1 - W.air * .85)) q.stall = .08 + Math.random() * (q.mud ? .9 : .5); // catches on the glass, then lets go
      const sp = q.stall > 0 ? 0 : Math.max(0, q.m - 2.2) * H * .045 * (1 + Math.random() * .4) * (q.mud ? .35 : 1); // heavier runs faster
      q.vx += (Math.random() - .5) * dt * 90 * (1 - W.air * .75) - q.vx * dt * (3 + W.air * 6); // wanders side to side (the wind straightens it)
      let dy = sp * dt, dx = q.vx * dt * (sp > 0 ? 1 : 0);
      if (W.air > .02 && !(q.mud && W.air < .5)) { // blown back: up the glass and out, harder on big drops, gusty; even a stalled one creeps
        const ox = (q.x - cx) / (W.w * .5), oy = Math.max(0, cy - q.y) / H; // across from the middle; how far up it's got
        let ux = ox * (.9 + oy * 2.2) + Math.sign(ox) * .12, uy = -1; const l = Math.hypot(ux, uy); ux /= l; uy /= l;
        const ws = W.air * W.air * H * (.55 + .45 * Math.min(1, q.m / 7)) * (.75 + Math.random() * .5) * (q.stall > 0 ? .35 : 1) * (q.mud ? .4 : 1);
        dx += ux * ws * dt; dy = dy * (1 - W.air * .9) + uy * ws * dt; // the wind beats gravity at speed
      }
      const dist = Math.hypot(dx, dy); if (dist > .01) { q.ux = dx / dist; q.uy = dy / dist; }
      for (let s = 0, n = Math.ceil(dist / Math.max(.6, q.m * .3)); s < n; s++) { // leave a wet streak behind (thinner than the drop)
        const t = (s + 1) / n; dab(x, q.x + dx * t, q.y + dy * t, q.m * (.34 + Math.random() * .1 + q.mud * .12), .6, q.mud);
        if (Math.random() < .04) dab(x, q.x + dx * t, q.y + dy * t, q.m * .6, .8, q.mud); // the odd bead left behind
      }
      q.x += dx; q.y += dy; q.m -= dist * (q.mud ? .045 : .022) * (1 - W.air * .45); // loses water as it goes
      for (let j = i - 1; j >= 0; j--) { const o = R[j]; if (Math.abs(o.x - q.x) < (o.m + q.m) * .6 && Math.abs(o.y - q.y) < (o.m + q.m) * .6) { q.m = Math.hypot(q.m, o.m) * 1.05; q.mud = Math.max(q.mud || 0, o.mud || 0); R.splice(j, 1); i--; } } // two meet: one bigger drop
      if (q.y > H + q.m || q.y < -q.m || q.x < -q.m || q.x > W.w + q.m) { R.splice(i, 1); continue; } // off the glass
      if (q.m < 2.4) { dab(x, q.x, q.y, q.m * 1.1, .8, q.mud); R.splice(i, 1); } // too little left to move: it stays as a bead
    }
    const v = W.vx; v.globalCompositeOperation = 'source-over'; v.drawImage(W.store, 0, 0); v.globalCompositeOperation = 'lighter';
    for (const q of R) { const ux = q.ux || 0, uy = q.uy ?? 1; dab(v, q.x + ux * q.m * .12, q.y + uy * q.m * .12, q.m, .85, q.mud); dab(v, q.x - ux * q.m * .5, q.y - uy * q.m * .5, q.m * .6, .45, q.mud); } // the runner itself: round, heavy front, tapering tail behind the way it's going
    W.tex.needsUpdate = true; P.uniforms.wet.value = W.tex; P.uniforms.texel.value.set(1 / W.w, 1 / H);
    W.fog = Math.max(0, W.fog - dt * (.22 + W.fog * .3)); P.uniforms.fog.value = W.fog; // demists in a few seconds
    W.dry += dt; if (!R.length && W.dry > 5 && W.fog <= 0) W.reset(); // dry: switch off
    else if (R.length) W.dry = Math.min(W.dry, 1);
    P.enabled = W.live;
  });
}
// the wiper blades' sweep this frame, projected onto the lens map: wipe the water there, take the runners with it (mud smears)
function wipe(W, sweeps, cam) {
  const x = W.sx, px = p => { const v = p.clone().project(cam); return [(v.x * .5 + .5) * W.w, (.5 - v.y * .5) * W.H]; };
  x.globalCompositeOperation = 'source-over'; x.fillStyle = 'rgba(0,0,0,.85)';
  for (const [, a, b, root] of sweeps) {
    const P = [root, a, b].map(px); x.beginPath(); x.moveTo(...P[0]); x.lineTo(...P[1]); x.lineTo(...P[2]); x.closePath(); x.fill();
    for (let i = W.runners.length - 1; i >= 0; i--) if (x.isPointInPath(W.runners[i].x, W.runners[i].y)) W.runners.splice(i, 1);
  }
}
let splitN = 1; // how many views share the screen: 1, 2 (side by side) or 3-4 (quarters)
// Graphics memory: each composer holds a 4x-MSAA half-float target and a plain one (finish.js). With two, on a retina Mac at full pixel ratio that was
// ~600 MB per composer, and player 2's composer was kept full-size even in single player. Chrome kills a tab that runs
// the GPU out of memory and the page reloads onto the title screen. So: MSAA samples step down as pixel counts climb
// (hi-dpi pixels are small, 2x is plenty), and player 2's chain is only full size in split screen.
function fitMSAA(c, w, h) {
  const px = w * h * c._pixelRatio * c._pixelRatio, n = Math.min(res.msaa, px > 9e6 ? 0 : px > 1.5e6 ? 2 : 4);
  c.samples = n; c.setSize(w, h);
}
// each view's rectangle in CSS pixels, measured from the top left: [x, y, w, h]
function viewRect(k, n = splitN) {
  const W = innerWidth, H = innerHeight, hw = Math.floor(W / 2), hh = Math.floor(H / 2);
  if (n <= 1) return [0, 0, W, H];
  if (n === 2) return k ? [hw, 0, W - hw, H] : [0, 0, hw, H];
  const col = k % 2, row = k >> 1; return [col ? hw : 0, row ? hh : 0, col ? W - hw : hw, row ? H - hh : hh];
}
function layout(n) {
  n = n === true ? 2 : n || 1; splitN = n;
  comps.forEach((c, k) => {
    if (k < n) { const [, , w, h] = viewRect(k, n); if (k) c._pixelRatio = res.pr; fitMSAA(c, w, h); cams[k].aspect = w / h; cams[k].updateProjectionMatrix(); }
    else if (c._width > 2) { c._pixelRatio = 1; c.setSize(2, 2); }
  });
  R.setViewport(0, 0, innerWidth, innerHeight); R.setScissorTest(false);
  $('hud').classList.toggle('split', n > 1); $('hud').classList.toggle('quad', n > 2); $('hud').classList.toggle('trio', n === 3); fitOutlines();
}
// Adaptive quality, aimed at a steady 60. The graphics setting is the top rung of a ladder; when frames keep coming in
// slower than ~55 fps the game steps down a rung (fewer pixels first, then a smaller shadow map, then less MSAA and
// no glow, then fewer pixels again) and climbs back once it has had a few calm seconds. A rung that was too slow is
// not retried straight away: the wait doubles each time it fails, so the picture doesn't pump up and down.
// If the frame is slow because of the CPU (game logic + draw submission), fewer pixels wouldn't help: it stays put.
const res = { overlap: 0, loose: false, tryUntil: 0, tryFails: 0, of: undefined, age: 0, at30: 0, held: false, max: Math.min(devicePixelRatio, 2), pr: Math.min(devicePixelRatio, 2), msaa: 4, rungs: [], rung: 0, low: 0, acc: 0, n: 0, calm: 0, slow: 0, capRung: -1, capUntil: 0, wait: 20000, cpuGate: 14 };
function applyRes(pr) { res.pr = pr; R.setPixelRatio(pr); R.setSize(innerWidth, innerHeight); comp._pixelRatio = pr; layout(splitN); }
fitUI(); layout(false); // size both post chains properly from the start (player 2's stays tiny until split screen)
// one screen pixel, in metres per metre of distance, for the ink outlines' minimum width
function fitOutlines(fov = 60) { outlinePx.value = 2 * Math.tan(fov * Math.PI / 360) / Math.max(200, innerHeight * res.pr); }
fitOutlines();
// the ladder for a graphics preset: [pixel ratio, shadow map size, bloom, MSAA cap]
function buildRungs(q) {
  const top = Math.min(devicePixelRatio, q.pr), one = Math.min(top, 1), L = [];
  for (let pr = top; pr > 1.01; pr = +(pr - .25).toFixed(2)) L.push({ pr, shadow: q.shadow, bloom: q.bloom, msaa: 4, extras: true });
  L.push({ pr: one, shadow: q.shadow, bloom: q.bloom, msaa: 4, extras: true });
  // extras = the grass carpet and the ground's close-up detail: the first thing to go once the screen is at native size,
  // before shadows, anti-aliasing or resolution
  L.push({ pr: one, shadow: q.shadow, bloom: q.bloom, msaa: 4, extras: false });
  if (q.shadow > 2048) L.push({ pr: one, shadow: 2048, bloom: q.bloom, msaa: 4, extras: false });
  L.push({ pr: Math.min(one, .85), shadow: Math.min(q.shadow, 2048), bloom: q.bloom, msaa: 2, extras: false });
  L.push({ pr: Math.min(one, .75), shadow: Math.min(q.shadow, 1024), bloom: false, msaa: 2, extras: false });
  L.push({ pr: Math.min(one, .65), shadow: Math.min(q.shadow, 1024), bloom: false, msaa: 0, extras: false });
  // the rescue rungs, for laptops that still crawl at the bottom of the ladder (players on Intel/AMD built-in graphics ran
  // whole matches at 5-15 fps and quit): the shadow map redrawn every third frame only (switching shadows off would
  // rebuild every shader, a freeze of seconds on exactly these machines), small pieces dropped from further in, fewer pixels
  if (q.shadow) L.push({ pr: Math.min(one, .65), shadow: Math.min(q.shadow, 1024), shadowEvery: 3, bloom: false, msaa: 0, extras: false, cull: 2 });
  L.push({ pr: Math.min(one, .5), shadow: Math.min(q.shadow, 512), shadowEvery: 4, bloom: false, msaa: 0, extras: false, cull: 3 });
  // the High-only extras (rich.js) sit on a rung of their own above everything: same pixels and same buffers as the plain
  // top rung below it, so a computer that can't spare the time drops the extras first and nothing else
  L.forEach((r, i) => r.step = i); // how far down it is, for the play stats: the same numbers whether or not there are extras above
  // On a retina screen the light is worth more than the last pixels: it costs about a tenth of a frame, the step from 1.5 to 2 dots per
  // pixel three quarters. So there the extras stay on down to 1.5 and only then make way; coarser screens have the one rung on top.
  if (q.rich && !LOWMEM) { const fine = L.filter(r => r.pr >= 1.5); if (top > 1.5) L.splice(0, fine.length, ...fine.map(r => ({ ...r, rich: true })), fine[fine.length - 1]); else L.unshift({ ...L[0], rich: true }); }
  // phones: never under 3/4 of a CSS pixel. A 3x iPhone screen at .5 drew the fight at a sixth of its real width and
  // Pat called Low "pretty bad"; the bottom rungs still save their time by culling and lighter shadows
  if (LOWMEM) for (const r of L) r.pr = Math.max(r.pr, Math.min(.75, top));
  return L;
}
// wind streaks on a boost: thick on High, some on Medium, a few on Low and on a machine that's struggling
const windN = () => { const n = { high: 420, medium: 170 }[SET.gfx] || 60; return res.rung >= res.rungs.length - 3 ? Math.min(n, 60) : n; };
// The menus have a ladder of their own, and the match and the menus never see each other's rung. They stand almost still, so sharpness
// is worth more than the last frames: they start at the full pixels the preset has any use for, step down only under ~38 fps, a small step at a
// time, and stop at the screen's native size (then 3/4 for a machine that can't even do that). They used to share the match's rungs: a
// hard fight, or the title's own loading stutter, left the first screen anyone sees blurred for minutes (Pat 2026-12-26).
function buildMenuRungs(q) {
  const top = Math.min(devicePixelRatio, LOWMEM ? 1.5 : { high: 2, medium: 1.5 }[SET.gfx] || 1.25), one = Math.min(top, 1), L = [], r = { shadow: q.shadow, bloom: q.bloom, msaa: 4, rich: !!q.rich && !LOWMEM };
  for (let pr = top; pr > 1.01; pr = +(pr - .25).toFixed(2)) L.push({ ...r, pr });
  L.push({ ...r, pr: one }, { ...r, pr: one * .75, bloom: false, msaa: 2, rich: false }); L.forEach((x, i) => { x.step = i; }); return L;
}
const LADDER = ['rungs', 'rung', 'low', 'capRung', 'capUntil', 'wait'], ladders = {};
function ladder(kind) { // 'menu' | 'play': put this one's rungs in charge
  if (res.kind === kind || !ladders[kind]) return;
  const from = res.kind && (ladders[res.kind] = Object.fromEntries(LADDER.map(k => [k, res[k]])));
  res.kind = kind; Object.assign(res, ladders[kind]); res.calm = res.slow = res.acc = res.n = res.at30 = res.tryUntil = 0; if (court) court.fresh = 3;
  if (kind === 'play' && from.rung === from.rungs.length - 1 && from.rungs.length > 1) res.rung = Math.max(res.rung, res.rungs.findIndex(r => r.pr < 1)); // even the menu crawled: don't open the match at the top
  applyRung(res.rung);
}
function setShadow(size) {
  const L = game?.sun; if (!L) return;
  L.castShadow = !!size;
  if (!size) { L.shadow.map?.dispose(); L.shadow.map = null; return; } // off: give its memory back (Low built the sun's 2048 map, ~34 MB, and kept it)
  if (L.shadow.mapSize.x !== size) { L.shadow.mapSize.set(size, size); L.shadow.map?.dispose(); L.shadow.map = null; }
}
function setExtras(on) { res.extras = on; if (!game) return; if (game.grass) game.grass.mesh.visible = on; if (game.detailOn) game.detailOn.value = on ? 1 : 0; }
function setRich(on) { rich.value = on ? 1 : 0; softenSun(game?.sun, on); }
const baseRung = () => Math.max(0, res.rungs.findIndex(r => !r.rich || r.pr < 1 && res.kind === 'menu')); // where the plain picture starts, under the rungs with the extras
const startRung = () => Math.min(1, baseRung()); // one below the very top: retina 1.75 with the extras (fewer pixels to fill than the plain 2 it used to open on), else plain
function applyRung(i) {
  i = Math.max(0, Math.min(res.rungs.length - 1, i)); if (i !== res.rung) crumbLog('rung ' + i); res.rung = i; res.low = Math.max(res.low, i); const r = res.rungs[i];
  blooms.forEach(b => { b.enabled = r.bloom; }); setShadow(r.shadow); res.shadowEvery = r.shadowEvery || 1; cullStats.scale = r.cull || 1; setExtras(r.extras !== false); setRich(!!r.rich);
  if (res.msaa !== r.msaa || res.pr !== r.pr) { res.msaa = r.msaa; applyRes(r.pr); }
}
// the extras are only for a graphics chip with time to spare: at least a third of a 60 Hz frame, when it can be measured.
// Two tries that ended in slow frames and they stay off for the rest of the visit (until the graphics setting changes)
const richRoom = () => !(res.richFails >= 2) && (!GPUQ || !GPUQ.ms || GPUQ.ms < 10);
function adaptRes(rawDt) {
  if (document.hidden || rawDt > .5 || intro?.wait) return; // tab switches, loading hitches and the shader warm-up don't count (a 5 fps laptop's 200-300 ms frames do)
  // a match's opening seconds: the first second and a half of drawing (first use of every shader and texture) says nothing about
  // the machine, and a step down made this early is taken back sooner. One start-up stutter used to leave a fast computer on
  // a blurry picture for twenty seconds or more: all of a first visit's opening, which goes straight into a match (Pat 2026-12-22)
  if (res.of !== game) { res.of = game; res.age = 0; } res.age += rawDt; if (res.age < 1.5) return; // (the menus' first moments too: a step down there carried on into the match)
  const early = res.age < 15;
  res.acc += rawDt; res.n++; if (rawDt > .03 && rawDt < .037) res.at30++; if (res.acc < .5) return;
  let ms = res.acc / res.n * 1000; const even = res.at30 >= res.n * .8; res.acc = 0; res.n = 0; res.at30 = 0;
  // A browser saving power hands out 30 frames a second, evenly, whatever the picture costs. That used to read as a slow machine and
  // walk a Mac down to the blurriest rung with its graphics chip 5 ms busy (Pat's screenshot, 2026-12-22). Proof of such a cap: even 33 ms
  // frames while the game, the drawing and the chip together need little. From then on only a chip busy past 20 ms counts as slow.
  const gpu = GPUQ?.ms || 0, cpu = perf.upd + perf.ren;
  if (!even) res.held = false; else if (!res.held && gpu > 0 && gpu < 13 && cpu < 13) { res.held = true; res.capRung = -1; res.capUntil = 0; }
  if (res.held && gpu < 20 && cpu < 20) ms = 16.7;
  // Some chips (Apple's) work on two frames at once, and then the time they report is longer than the frame it's from: Pat's Mac ran the desert
  // at a steady 60 with "19.8 ms" on the clock, a blurry rung and no extras. A reading as long as the frame, while every frame is on time, proves it. From then
  // on the reading alone doesn't bar the way up: after twelve calm seconds the next rung gets a try, and is dropped again quickly if it's too much.
  if (gpu > 0 && ms < 17.4 && !res.held && gpu > ms * .95) { if (++res.overlap >= 6) res.loose = true; } else if (!res.loose) res.overlap = 0;
  const now = performance.now(), gpuRoom = !gpu || gpu < (res.held ? 16 : 11), tryUp = !gpuRoom && res.loose && gpu < 24 && res.tryFails < 2;
  // Held only when the game's own logic fills the frame and the graphics chip says it has time to spare. Draw time
  // (perf.ren) doesn't count as CPU: on a slow chip the browser makes the draw calls wait for it, so a GPU-bound laptop
  // used to look CPU-bound and never stepped down (Windows laptops sat on the top rung at 7 fps for whole matches).
  const cpuBound = perf.upd > res.cpuGate && perf.upd > ms * .6 && GPUQ?.ms > 0 && GPUQ.ms < ms * .5;
  // drop after a second and a half of slow frames (one explosion shouldn't blur the screen), climb after 4 calm seconds
  if (ms > (res.kind === 'menu' ? 26 : 18.5) && res.rung < res.rungs.length - 1 && !cpuBound) {
    res.calm = 0;
    const trying = now < res.tryUntil;
    if (++res.slow >= (trying ? 2 : 3)) {
      res.slow = 0; if (trying) { res.tryFails++; res.tryUntil = 0; }
      const n = res.kind === 'menu' ? (ms > 60 ? 2 : 1) : ms > 60 ? 4 : ms > 30 ? 2 : 1, B = baseRung(), to = res.rung < B && n > 1 ? Math.max(res.rung + n + (B === 1 ? 1 : 0), B) : res.rung + n; // under ~16 fps: four rungs at once (a lone extras rung doesn't count as one)
      if (res.rung < B && to >= B) res.richFails = (res.richFails || 0) + 1;
      if (res.rung === res.capRung - 1 || res.rung < res.capRung) res.wait = Math.min(res.wait * 2, 160000); // just climbed back and failed again: wait longer next time
      res.capRung = res.rung; res.capUntil = now + (early && res.wait <= 20000 ? 5000 : res.wait); applyRung(to);
    }
  } else if (ms < 17.4 && res.rung > 0 && (gpuRoom || tryUp) && (res.rung - 1 > res.capRung || now > res.capUntil) && (res.rung !== baseRung() || (tryUp ? !(res.richFails >= 2) : richRoom()))) { // 17.4 ms: a 60 Hz screen at full speed counts as calm
    res.slow = 0; if (++res.calm >= (tryUp ? 24 : early ? 4 : 8)) { if (tryUp) res.tryUntil = now + 8000; applyRung(res.rung - 1); res.calm = 0; }
  } else { res.calm = 0; res.slow = Math.max(0, res.slow - 1); }
}
addEventListener('resize', () => { R.setSize(innerWidth, innerHeight); menuCam.aspect = innerWidth / innerHeight; menuCam.updateProjectionMatrix(); layout(splitN); });

// ---------- button labels that match the controller in your hands ----------
function padKind(name = input.padName) { const id = (name || '').toLowerCase(); if (!name) return touch.on ? 'touch' : 'kb'; if (/nintendo|057e|pro controller|joy-con|switch/.test(id)) return 'nin'; if (/playstation|054c|dualsense|dualshock|wireless controller/.test(id)) return 'ps'; return 'xb'; }
const GLYPH = {
  ok: { xb: 'A', ps: '✕', nin: 'A', kb: 'Enter' }, back: { xb: 'B', ps: '○', nin: 'B', kb: 'Esc' }, y: { xb: 'Y', ps: '△', nin: 'X', kb: 'R' }, start: { xb: 'Menu', ps: 'Options', nin: '+', kb: 'Enter' },
  lr: { xb: '◀ ▶', ps: '◀ ▶', nin: '◀ ▶', kb: '← →' }, gas: { xb: 'RT', ps: 'R2', nin: 'ZR', kb: 'W' }, brake: { xb: 'LT', ps: 'L2', nin: 'ZL', kb: 'S' }, steer: { xb: 'Left stick', ps: 'Left stick', nin: 'Left stick', kb: 'A / D' },
  look: { xb: 'Right stick', ps: 'Right stick', nin: 'Right stick', kb: '—' }, fire1: { xb: 'RB', ps: 'R1', nin: 'X', kb: 'Space' }, fire2: { xb: 'LB', ps: 'L1', nin: 'Y', kb: 'E' },
  sig: { xb: 'Y', ps: '△', nin: 'B', kb: 'F' }, hand: { xb: 'A', ps: '✕', nin: 'L', kb: 'Shift' }, flip: { xb: 'X', ps: '□', nin: 'R', kb: 'R' }, honk: { xb: 'D-pad ↑', ps: 'D-pad ↑', nin: 'D-pad ↑', kb: 'H' }, view: { xb: 'D-pad →', ps: 'D-pad →', nin: 'D-pad →', kb: 'V' }, boost: { xb: 'B', ps: '○', nin: 'A', kb: 'Q' }, pause: { xb: 'Menu', ps: 'Options', nin: '+', kb: 'Esc' }, report: { xb: 'View', ps: 'Share', nin: '−', kb: 'Tab' },
  note: { xb: 'D-pad ↓', ps: 'D-pad ↓', nin: 'D-pad ↓', kb: 'N' },
};
// phones: what the on-screen kit calls each thing
for (const [a, t] of Object.entries({ ok: 'Tap', back: '‹', y: '?', start: 'Tap', lr: 'Tap', gas: 'Stick ↑', brake: 'Stick ↓', steer: 'Stick ← →', look: '—', fire1: 'Fire', fire2: 'Fire 2', sig: 'Special', hand: 'Drift', flip: 'Flip', honk: '—', view: '—', boost: 'Boost', pause: 'II', report: '—', note: '—' })) GLYPH[a].touch = t;
const G = a => `<span class="glyph${padKind() === 'kb' ? ' k' : ''}">${GLYPH[a][padKind()]}</span>`;
// in split screen each player's labels follow their own controller (player 2 on the keyboard uses the right-hand keys)
const KB2 = { honk: 'Num 0', view: ';', fire1: ',', fire2: '.', sig: '/', report: '\\', hand: 'R-Shift', flip: "'", boost: 'Enter' };
const glyphFor = (a, k) => { if (!game?.player2) return GLYPH[a][padKind()]; const d = input.devs?.[k]; return d === 'kb2' ? KB2[a] ?? GLYPH[a].kb : d === 'kb' ? GLYPH[a].kb : d === 'none' ? '?' : GLYPH[a][padKind(d)]; };
const Gk = (a, k) => `<span class="glyph${/^kb/.test(game?.player2 ? input.devs?.[k] || 'kb' : padKind()) ? ' k' : ''}">${glyphFor(a, k)}</span>`;
let lastKind = '';
function refreshGlyphs() {
  const k = padKind(); if (k === lastKind) return; lastKind = k;
  for (const a of ['ok', 'back', 'y', 'start', 'lr']) document.querySelectorAll('.g-' + a).forEach(e => e.innerHTML = G(a));
  const name = input.padName ? `<b>Controller connected</b><br>${input.padName.replace(/\(.*?\)/g, '').slice(0, 60)}` : touch.on ? 'Touch controls on. Tap to pick,<br>tap the sign up top to go back.' : 'Drive with W A S D, fire with Space.<br>Controllers work too: plug one in, press any button.';
  $('padName').innerHTML = name; renderControls();
}
const CONTROL_ROWS = [['gas', 'Gas'], ['brake', 'Brake / reverse'], ['steer', 'Steer'], ['look', 'Look around'], ['fire1', 'Weapon 1'], ['fire2', 'Weapon 2'], ['sig', 'Signature move'], ['boost', 'Boost (hold)'], ['hand', 'Handbrake'], ['flip', 'Flip back over'], ['honk', 'Horn'], ['view', 'Cab view / chase view'], ['report', 'Damage report (hold)'], ['pause', 'Pause']];
function renderControls() {
  const rows = CONTROL_ROWS.filter(([a]) => GLYPH[a][padKind()] !== '—' || padKind() !== 'touch').map(([a, l]) => `<dt data-a="${a}">${GLYPH[a][padKind()]}</dt><dd>${l}</dd>`).join('');
  $('ctlList').innerHTML = rows; $('ctlLive').innerHTML = rows;
  $('ctlPad').textContent = input.padName ? `Connected: ${input.padName.replace(/\(.*?\)/g, '')}` : 'No controller detected yet. Plug in or pair one, then press any button on it.';
}

// ---------- showroom: the garage the menus sit in ----------
const show = new THREE.Scene(); show.background = new THREE.Color('#120b16'); show.fog = new THREE.Fog('#120b16', 22, 60); show.environment = envTex; show.environmentIntensity = .35;
let showTrucks = [], turntable, showLights = {}, court = null, trucksIn = '';
// the title screens play out in the food truck court (its own welded copy of the trucks, court.js); picking a driver and weapons
// happens in the garage. Coming back to the court: nothing rides on a truck's roof mounts, and its shadows are drawn afresh, once.
function placeTrucks(where) {
  if (trucksIn === where) return; trucksIn = where; if (where === 'court') ensureCourt();
  if (where === 'court') { showTrucks.forEach(clearMounts); court.fresh = 3; } else showTrucks.forEach(s => { s.m.root.visible = s === showTrucks[st.driver]; });
}
// The court and the lots' postcards. Made while the game starts, except on a first visit: that goes straight into a match, so they wait
// until somebody comes out to the menus (PostHog 2026-12-28: more new players were leaving on the loading screen)
function ensureCourt() {
  if (court) return; showTrucks.forEach(clearMounts);
  court = buildCourt(envTex, Object.fromEntries(showTrucks.map(s => [s.c.id, s.m.root])), { rich: closeUps(), low: LOWMEM }); paintPostcards(); sharpen(court.scene);
}
function buildShowroom() {
  show.add(new THREE.HemisphereLight('#9c94cc', '#4a3022', .8)); show.environmentIntensity = .36;
  const key = new THREE.SpotLight('#fff2dc', 66, 40, .55, .5, 1.4); key.position.set(4, 11, 7); key.castShadow = true; key.shadow.mapSize.setScalar(LOWMEM ? 1024 : 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02; show.add(key, key.target);
  const rim = (showLights.rim = new THREE.SpotLight('#ffc928', 80, 40, .7, .6, 1.4)); rim.position.set(-6, 6, -8); show.add(rim, rim.target);
  const fill = new THREE.PointLight('#ff7a4a', 20, 20); fill.position.set(-5, 2, 5); show.add(fill);
  const front = new THREE.DirectionalLight('#ffe2c4', .72); front.position.set(2, 6, 14); show.add(front);
  const back = new THREE.PointLight('#ffb978', 26, 17, 1.5); back.position.set(4.5, 5.6, -7.5); show.add(back); // the workshop's own lamps: the far wall used to vanish into the dark
  const R1 = (a, b) => a + Math.random() * (b - a), set = new THREE.Group(), at = (geo, mat, x, y, z, ink = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; if (ink) addOutline(m, ink); set.add(m); return m; };
  // poured floor in 4 m bays: sawn joints, hairline cracks, oil, tyre marks. Shiny where it's been sealed
  const conc = paint(1024, 1024, (g, w, h) => {
    g.fillStyle = '#625a63'; g.fillRect(0, 0, w, h); for (let i = 0; i < 22000; i++) { g.fillStyle = Math.random() < .5 ? `rgba(20,16,22,${R1(.05, .24)})` : `rgba(230,220,226,${R1(.03, .12)})`; const q = R1(1, 3); g.fillRect(R1(0, w), R1(0, h), q, q); }
    for (let i = 0; i < 26; i++) { const x = R1(0, w), y = R1(0, h), r = R1(30, 130), dk = Math.random() < .6, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, dk ? `rgba(14,10,14,${R1(.08, .26)})` : 'rgba(214,200,206,.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.save(); g.translate(ox, oy); g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); } }
    g.strokeStyle = 'rgba(12,8,12,.55)'; g.lineWidth = 1.6; for (let i = 0; i < 9; i++) { let x = R1(0, w), y = R1(0, h), a = R1(0, 6); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 14; k++) { a += R1(-.6, .6); g.lineTo(x += Math.cos(a) * 18, y += Math.sin(a) * 18); } g.stroke(); }
    for (let k = 0; k <= 2; k++) for (const v of [0, 1]) { const q = k * w / 2; g.fillStyle = 'rgba(8,5,8,.8)'; v ? g.fillRect(q - 3, 0, 6, h) : g.fillRect(0, q - 3, w, 6); g.fillStyle = 'rgba(255,240,240,.14)'; v ? g.fillRect(q + 3, 0, 2, h) : g.fillRect(0, q + 3, w, 2); }
  });
  conc.wrapS = conc.wrapT = THREE.RepeatWrapping; conc.repeat.set(10, 10); conc.anisotropy = 16;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ map: conc, bumpMap: conc, bumpScale: 1.5, roughness: .52, metalness: .05 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; show.add(floor);
  floor.renderOrder = 3; floor.material.userData.noWear = true; // last, so what stands on it is never shaded twice
  // the turntable: checker plate, worn bright where the tyres sit, in a painted ring with a hazard edge
  const plate = paint(2048, 2048, (g, w, h) => {
    const c = w / 2, ring = c - 74; g.fillStyle = '#6b7078'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(20,22,28,.14)' : 'rgba(240,244,250,.09)'; g.fillRect(R1(0, w), R1(0, h), R1(2, 9), R1(1, 3)); }
    for (let y = 0, r = 0; y < h; y += 26, r++) for (let x = 0, q = 0; x < w; x += 26, q++) { g.save(); g.translate(x + 13, y + 13); g.rotate((r + q) % 2 ? .785 : -.785); g.fillStyle = 'rgba(16,18,24,.55)'; g.beginPath(); g.ellipse(1.5, 2.5, 11, 3.6, 0, 0, 7); g.fill(); g.fillStyle = '#a9aeb7'; g.beginPath(); g.ellipse(0, 0, 11, 3.2, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-7, -1.8, 14, 1.2); g.restore(); }
    for (const x of [-1, 1]) { const gr = g.createLinearGradient(c + x * 215 - 80, 0, c + x * 215 + 80, 0); gr.addColorStop(0, 'rgba(22,18,20,0)'); gr.addColorStop(.5, 'rgba(22,18,20,.42)'); gr.addColorStop(1, 'rgba(22,18,20,0)'); g.fillStyle = gr; g.fillRect(c + x * 215 - 80, 0, 160, h); } // rubber
    g.strokeStyle = '#ffc928'; g.lineWidth = 118; g.beginPath(); g.arc(c, c, ring, 0, 7); g.stroke(); g.strokeStyle = '#1b1518'; g.lineWidth = 6; for (const q of [ring - 59, ring + 59]) { g.beginPath(); g.arc(c, c, q, 0, 7); g.stroke(); }
    g.fillStyle = '#1b1518'; for (let k = 0; k < 36; k++) { const a = k / 36 * Math.PI * 2, b = a + .087, s = .06; g.beginPath(); g.arc(c, c, ring + 57, a + s, b + s); g.arc(c, c, ring - 57, b, a, true); g.closePath(); g.fill(); }
    for (let i = 0; i < 260; i++) { const a = R1(0, 6.283), q = ring + R1(-58, 58); g.strokeStyle = `rgba(96,92,96,${R1(.2, .7)})`; g.lineWidth = R1(1, 4); g.beginPath(); g.arc(c, c, q, a, a + R1(.01, .06)); g.stroke(); } // the paint's scuffed
  });
  plate.anisotropy = 16;
  turntable = new THREE.Group(); show.add(turntable);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.7, .2, 128), [new THREE.MeshStandardMaterial({ color: '#4a4a52', metalness: .7, roughness: .35 }), new THREE.MeshStandardMaterial({ map: plate, bumpMap: plate, bumpScale: 1.2, metalness: .55, roughness: .42 }), new THREE.MeshStandardMaterial({ color: '#222' })]);
  disc.position.y = .1; disc.receiveShadow = true; disc.renderOrder = 1; for (const m of disc.material) m.userData.noWear = true; turntable.add(disc);
  { // shade right under the truck, turning with it
    const sh = paint(64, 128, (g, w, h) => { const d = g.createImageData(w, h), f = (v, n) => { const e = Math.min(1, (.5 - Math.abs(v / (n - 1) - .5)) / .16); return e * e * (3 - 2 * e); }; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.data[(y * w + x) * 4 + 3] = 200 * f(x, w) * f(y, h); g.putImageData(d, 0, 0); });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 7.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, color: '#000' })); m.position.y = .215; turntable.add(m);
    const rimT = paint(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, w * .35, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(.3, 'rgba(0,0,0,.36)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const sh2 = new THREE.Mesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: rimT, transparent: true, depthWrite: false })); sh2.position.y = .012; show.add(sh2);
  }
  // back wall: corrugated tin over a block footing
  const tin = paint(512, 512, (g, w, h) => { for (let x = 0; x < w; x += 32) { const gr = g.createLinearGradient(x, 0, x + 32, 0); for (const [o, c] of [[0, '#4b4658'], [.3, '#928ca6'], [.5, '#7c7690'], [.8, '#3a3546'], [1, '#4b4658']]) gr.addColorStop(o, c); g.fillStyle = gr; g.fillRect(x, 0, 32, h); }
    for (let i = 0; i < 60; i++) { const x = R1(0, w), y = R1(0, h), l = R1(30, 160), gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(150,78,36,${R1(.15, .5)})`); gr.addColorStop(1, 'rgba(150,78,36,0)'); g.fillStyle = gr; g.fillRect(x, y, R1(3, 14), l); }
    for (const y of [6, h / 2 + 6]) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y, w, 5); for (let x = 10; x < w; x += 64) { g.fillStyle = '#c8c4d0'; g.beginPath(); g.arc(x, y + 16, 4, 0, 7); g.fill(); g.fillStyle = '#26222e'; g.fillRect(x - 3, y + 16, 6, 2); } } });
  tin.wrapS = tin.wrapT = THREE.RepeatWrapping; tin.repeat.set(16, 4);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 16), new THREE.MeshStandardMaterial({ map: tin, bumpMap: tin, bumpScale: 2, roughness: .55, metalness: .35 })); wall.position.set(0, 8, -12); wall.receiveShadow = true; wall.renderOrder = 2; wall.material.userData.noWear = true; show.add(wall);
  const neon = paint(1536, 384, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.shadowColor = '#ff3a3a'; g.shadowBlur = 30; g.font = '400 176px Bungee, Impact'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.strokeStyle = '#ff6a5a'; g.lineWidth = 11; g.strokeText('SLOPPY RIDES', w * .5, h * .46, w - 60); g.shadowBlur = 0; g.strokeStyle = '#ffd8c8'; g.lineWidth = 3; g.strokeText('SLOPPY RIDES', w * .5, h * .46, w - 60); g.shadowColor = '#ffc928'; g.shadowBlur = 14; g.font = '700 66px Rubik, Arial'; g.fillStyle = '#ffd86a'; g.fillText('GARAGE · BODY WORK · NO QUESTIONS', w / 2, h * .9, w - 60); });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10.4, 2.6), new THREE.MeshBasicMaterial({ map: neon, color: new THREE.Color(1.7, 1.7, 1.7), blending: THREE.AdditiveBlending, transparent: true })); sign.position.set(1.4, 6.6, -11.6); show.add(sign);
  showLights.neon = sign;
  // the workshop: block footing, a roller door, shelves of paint, a pegboard over the bench, tyres, drums, a jack, lamps on chains
  const steel = toon('#6d7078'), dark = toon('#2c2a33'), wood = surf('boards', 2, 1, '#b98a5c');
  at(new THREE.BoxGeometry(60, 1.1, .3), surf('concrete', 14, 1, '#8a8296'), 0, .55, -11.9);
  at(new Box(11, 2.9, .14), toon('#1d1722'), 1.4, 6.6, -11.74, .02); // the neon's dark backing board
  { const slats = paint(256, 512, (g, w, h) => { for (let y = 0; y < h; y += 32) { const gr = g.createLinearGradient(0, y, 0, y + 32); gr.addColorStop(0, '#f0a94c'); gr.addColorStop(.5, '#d2852c'); gr.addColorStop(1, '#7a4212'); g.fillStyle = gr; g.fillRect(0, y, w, 32); } for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(40,16,4,${R1(.05, .3)})`; g.fillRect(R1(0, w), R1(0, h), R1(2, 22), R1(1, 4)); } });
    at(new THREE.BoxGeometry(5.4, 4.4, .12), toon('#ffffff', { map: slats }), 11, 2.2, -11.7); for (const x of [8.2, 13.8]) at(new Box(.22, 4.7, .3), dark, x, 2.35, -11.66); at(new Box(6, .5, .5), dark, 11, 4.65, -11.6); }
  const tyre = new THREE.TorusGeometry(.42, .2, 12, 32).rotateX(Math.PI / 2), rub = toon('#38363c');
  for (let i = 0; i < 5; i++) at(tyre, rub, 6.6 + R1(-.05, .05), .2 + i * .39, -8.6); for (let i = 0; i < 3; i++) at(tyre, rub, 7.8 + R1(-.05, .05), .2 + i * .39, -9.3);
  const drum = (x, z, c) => { const m = toon(c), rim = toon('#d8d4dc'); at(new Cyl(.45, .45, 1.3, 32), m, x, .65, z, .012); for (const y of [.03, .45, .87, 1.28]) at(new Cyl(.47, .47, .05, 32), y === 1.28 || y === .03 ? rim : m, x, y, z); };
  drum(-1.6, -10.2, '#d8342c'); drum(-.5, -10.5, '#3b82c4'); drum(9.4, -8.2, '#f0b430'); drum(-6.6, -7, '#d8342c');
  { const S = (x, y, w) => at(new Box(w, .08, .7), wood, x, y, -11.3, .01), can = new Cyl(.16, .16, .34, 18), tints = ['#e8463a', '#2f8f83', '#f2b632', '#4a7ac8', '#f4efe6', '#d86aa0', '#6a9a3a'].map(c => toon(c)), lid = toon('#c9ccd2'); // two shelves of paint
    for (const y of [1.5, 2.5, 3.5]) { S(3.2, y, 3.6); for (let i = 0; i < 9; i++) if (Math.random() < .86) { const x = 1.65 + i * .39; at(can, tints[(i * 3 + y * 2 | 0) % 7], x, y + .21, -11.25); at(new Cyl(.165, .165, .03, 18), lid, x, y + .39, -11.25); } } for (const x of [1.4, 5]) at(new Box(.1, 3.7, .1), steel, x, 1.85, -11.3); }
  { const bx = -3.9; at(new Box(4, .14, 1.2), wood, bx, 1.02, -10.9, .012); for (const x of [-1.85, 1.85]) for (const z of [-.45, .45]) at(new Box(.12, 1, .12), steel, bx + x, .5, -10.9 + z); at(new Box(3.7, .08, 1), wood, bx, .35, -10.9); // the bench and what's on it
    at(new Box(.9, .45, .45), toon('#c8342c'), bx - 1.1, 1.32, -10.8, .012); at(new Box(.92, .05, .47), steel, bx - 1.1, 1.38, -10.8); at(new Box(.3, .3, .5), toon('#3f7ab0'), bx + 1.2, 1.24, -10.7, .01);
    const peg = paint(512, 256, (g, w, h) => { g.fillStyle = '#c79b66'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,34,14,.55)'; for (let y = 10; y < h; y += 16) for (let x = 10; x < w; x += 16) g.fillRect(x, y, 3, 3);
      const tool = (x, d, c) => { g.save(); g.translate(x, 34); g.fillStyle = 'rgba(40,20,8,.4)'; g.translate(5, 5); d(); g.translate(-5, -5); g.fillStyle = c; d(); g.restore(); }, steelC = '#d4d8de';
      const spanner = n => () => { g.fillRect(-n / 6, 14, n / 3, n * 5); for (const y of [8, n * 5 + 18]) { g.beginPath(); g.arc(0, y, n * .62, 0, 7); g.arc(0, y, n * .26, 0, 7, true); g.fill(); } };
      [30, 26, 22, 18, 15].forEach((n, i) => tool(44 + i * 46, spanner(n), steelC)); tool(300, () => { g.fillRect(-6, 0, 12, 150); g.fillRect(-32, 0, 64, 26); }, '#b8763a'); tool(372, () => { g.fillRect(-8, 0, 16, 60); g.fillRect(-3, 60, 6, 90); }, '#e8463a'); tool(420, () => { g.fillRect(-8, 0, 16, 50); g.fillRect(-3, 50, 6, 76); }, '#f2b632'); tool(468, () => { g.beginPath(); g.moveTo(-8, 0); g.lineTo(-2, 90); g.lineTo(-16, 170); g.lineTo(0, 100); g.lineTo(16, 170); g.lineTo(2, 90); g.lineTo(8, 0); g.fill(); }, '#4a7ac8'); });
    at(new Box(3.8, 1.9, .08), toon('#ffffff', { map: peg }), bx, 2.75, -11.75, .012); }
  { const shade = new THREE.CylinderGeometry(.12, .55, .42, 32, 1, true), sm = toon('#2f8f83', { side: THREE.DoubleSide }), hot = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd08a').multiplyScalar(2.6) }); for (const x of [-5.6, 8.4, 12]) { at(shade, sm, x, 5.35, -9.2); at(new Cyl(.015, .015, 5, 6), dark, x, 8, -9.2); at(new Ball(.15, 16, 12), hot, x, 5.2, -9.2).castShadow = false; } }
  { const red = toon('#d8342c'); at(new Box(1.7, .16, .5), red, 8.6, .22, -5.6, .012).rotation.y = .5; at(new Cyl(.03, .03, 1.3, 8), steel, 9.4, .8, -6.1).rotation.z = -.5; at(new Cyl(.14, .14, .1, 16), steel, 8, .36, -5.3); }
  show.add(weld([set])); // nothing on the set moves: one mesh per look
  // every truck, parked for the title lineup
  showTrucks = ROSTER.map(c => { const m = paintCached(c.build, () => c.build({ spots: false })); parkModel(m); show.add(m.root); return { c, m, mounts: [] }; });
}
// wheels live in world space in the game; in the showroom we hang them on the body
function parkModel(m) {
  for (const w of m.wheels) { m.root.add(w.group); w.group.position.copy(w.pos).add(V(0, -.3, 0)); }
  m.lift = .55 + Math.max(...m.wheels.map(w => w.r || .47));
  m.root.userData.lift = m.lift; m.root.position.y = m.lift + .2;
}

// ---------- postcards for the level select ----------
function sky(g, w, h, stops) { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
function postcardTitle(g, w, h, big, small, fill, stroke) {
  big = upper(tr(big)); small = tr(small); let size = Math.min(96, w / big.length * (dense() ? .85 : 1.5));
  if (lang() !== 'en') { g.font = `400 ${size}px Bungee, Impact, sans-serif`; size *= Math.min(1, w * .92 / g.measureText(big).width); } // wide letters like M and A run longer than the count says
  g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 italic 26px Georgia, serif'; g.fillStyle = '#fff6e6'; g.strokeStyle = '#000a'; g.lineWidth = 5; g.strokeText(small, w / 2, h * .16); g.fillText(small, w / 2, h * .16);
  g.font = `400 ${size}px Bungee, Impact, sans-serif`; g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = stroke; g.strokeText(big, w / 2, h * .34); g.fillStyle = fill; g.fillText(big, w / 2, h * .34);
  g.restore();
}
function paintRailyard(g, w, h) {
  sky(g, w, h, [[0, '#2a1a48'], [.45, '#a84a6a'], [.72, '#f09a5a'], [1, '#f0b070']]);
  g.fillStyle = '#ffd890'; g.beginPath(); g.arc(w * .72, h * .66, 46, 0, 7); g.fill();
  g.fillStyle = '#3a2440'; for (let i = 0; i < 14; i++) { const x = i * w / 13, hh = 30 + (i * 37 % 50); g.fillRect(x, h * .72 - hh, w / 13 - 6, hh); }
  g.fillStyle = '#24162c'; g.fillRect(w * .1, h * .44, 10, h * .3); g.beginPath(); g.ellipse(w * .1 + 5, h * .44, 46, 26, 0, 0, 7); g.fill(); g.fillRect(w * .1 - 40, h * .44, 90, 26); for (const dx of [-30, 34]) g.fillRect(w * .1 + dx, h * .44, 6, h * .3);
  g.fillStyle = '#1a1020'; g.fillRect(0, h * .72, w, h * .28);
  const car = (x, y, cw, ch, c) => { g.fillStyle = c; g.fillRect(x, y, cw, ch); g.fillStyle = '#0a060c'; g.beginPath(); g.arc(x + 22, y + ch + 6, 11, 0, 7); g.arc(x + cw - 22, y + ch + 6, 11, 0, 7); g.fill(); };
  car(-20, h * .6, 230, 70, '#8a2a20'); car(220, h * .62, 200, 62, '#2f5a8a'); car(430, h * .6, 200, 70, '#c9a030');
  g.font = '400 22px Bungee, Impact'; g.fillStyle = '#ffeacc99'; g.fillText('SLOPPY LINES', 30, h * .6 + 40);
  g.strokeStyle = '#8a8580'; g.lineWidth = 4; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + s * 30, h * .78); g.lineTo(w / 2 + s * 260, h); g.stroke(); }
  for (let i = 0; i < 8; i++) { const y = h * .8 + i * i * 3.5, s = 1 + i * .5; g.fillStyle = '#4a3a2c'; g.fillRect(w / 2 - 40 * s, y, 80 * s, 4 + i); }
  postcardTitle(g, w, h, 'SLOPPY JUNCTION', 'Greetings from', '#ffc928', '#5a1a20');
}
function paintSchool(g, w, h) {
  sky(g, w, h, [[0, '#4a8ad8'], [.7, '#a8d4f0'], [1, '#d8eef8']]);
  for (const [x, y, r] of [[120, 120, 40], [170, 110, 50], [520, 90, 36], [560, 96, 44]]) { g.fillStyle = '#ffffffd0'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = '#5aa04a'; g.fillRect(0, h * .74, w, h * .26);
  g.strokeStyle = '#fff'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(i * w / 5 - 60, h); g.lineTo(i * w / 5 + 20, h * .74); g.stroke(); }
  g.fillStyle = '#a84a3a'; g.fillRect(w * .18, h * .44, w * .64, h * .3); g.fillStyle = '#8a3a2c'; g.fillRect(w * .42, h * .32, w * .16, h * .42);
  g.fillStyle = '#e8e0d0'; g.beginPath(); g.arc(w * .5, h * .4, 18, 0, 7); g.fill(); g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * .5, h * .4); g.lineTo(w * .5, h * .4 - 12); g.moveTo(w * .5, h * .4); g.lineTo(w * .5 + 9, h * .4); g.stroke();
  g.fillStyle = '#ffe9a0'; for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) if (i < 5 || i > 6) g.fillRect(w * .2 + i * w * .05, h * .47 + r * h * .08, w * .03, h * .05);
  g.strokeStyle = '#ffc928'; g.lineWidth = 7; g.beginPath(); g.moveTo(w * .9, h * .95); g.lineTo(w * .9, h * .72); g.moveTo(w * .84, h * .72); g.lineTo(w * .96, h * .72); g.moveTo(w * .84, h * .72); g.lineTo(w * .84, h * .55); g.moveTo(w * .96, h * .72); g.lineTo(w * .96, h * .55); g.stroke();
  for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? '#c8c8c8' : '#a8a8a8'; g.fillRect(w * .02, h * .9 - i * 12, w * .2 - i * 10, 10); }
  postcardTitle(g, w, h, "FRYCOOKS HIGH", "Go Fightin'", '#fff6e6', '#8a1d12');
}
function paintDriveIn(g, w, h) {
  sky(g, w, h, [[0, '#02030c'], [.6, '#1a1f44'], [1, '#2a2448']]);
  g.fillStyle = '#fff'; for (let i = 0; i < 120; i++) g.fillRect((i * 97) % w, (i * 53) % (h * .5), 1.5, 1.5);
  g.fillStyle = 'rgba(200,220,255,.12)'; g.beginPath(); g.moveTo(w * .5, h * .78); g.lineTo(w * .12, h * .2); g.lineTo(w * .78, h * .2); g.fill();
  g.fillStyle = '#d8d2c4'; g.fillRect(w * .14, h * .14, w * .62, h * .36); g.fillStyle = '#000'; g.fillRect(w * .16, h * .16, w * .58, h * .32);
  g.fillStyle = '#ffd24a'; g.fillRect(w * .42, h * .2, w * .05, h * .26); g.fillStyle = '#fff'; g.fillRect(w * .43, h * .23, 6, 6); g.fillRect(w * .455, h * .23, 6, 6);
  g.fillStyle = '#3a3a40'; for (let k = 0; k < 6; k++) g.fillRect(w * (.16 + k * .11), h * .5, 6, h * .2);
  for (let r = 0; r < 3; r++) { g.fillStyle = '#4a443c'; g.beginPath(); g.ellipse(w / 2, h * (.78 + r * .08), w * .7, h * .04, 0, Math.PI, 0); g.fill(); for (let k = 0; k < 5; k++) { g.fillStyle = ['#c4161c', '#2f6fb0', '#e8e0cc', '#6a8a4a', '#c9b05a'][(k + r) % 5]; g.fillRect(w * (.1 + k * .18), h * (.73 + r * .08), 34, 12); } }
  postcardTitle(g, w, h, 'TWIN SPUD', 'Double feature at the', '#ffd84a', '#c4161c');
}
function paintMall(g, w, h) {
  sky(g, w, h, [[0, '#0a0c16'], [.5, '#2a2a3a'], [.62, '#5a4a48'], [1, '#26262c']]);
  g.strokeStyle = 'rgba(160,180,210,.35)'; g.lineWidth = 1.5; for (let i = 0; i < 90; i++) { const x = (i * 71) % w, y = (i * 37) % h; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 14); g.stroke(); }
  g.fillStyle = '#c8bca6'; g.fillRect(0, h * .34, w, h * .26); g.fillStyle = '#3a3238'; g.fillRect(0, h * .34, w, h * .06);
  ['#1f6fb0', '#e8a020', '#ff4fa3', '#2a9a6a', '#c4161c', '#7a3a8a'].forEach((c, i) => { g.fillStyle = '#ffe8b0'; g.fillRect(i * w / 6 + 8, h * .43, w / 6 - 16, h * .15); g.fillStyle = c; g.fillRect(i * w / 6 + 12, h * .355, w / 6 - 24, h * .03); });
  g.fillStyle = 'rgba(110,140,170,.8)'; g.fillRect(w * .4, h * .24, w * .2, h * .36); 
  g.fillStyle = '#26262c'; g.fillRect(0, h * .6, w, h * .4); g.fillStyle = 'rgba(240,240,230,.6)'; for (let x = 0; x < w; x += 40) { g.fillRect(x, h * .72, 3, h * .1); }
  for (const [x, y] of [[.15, .86], [.55, .9], [.8, .8]]) { g.fillStyle = 'rgba(255,200,140,.35)'; g.beginPath(); g.ellipse(w * x, h * y, 50, 10, 0, 0, 7); g.fill(); }
  g.fillStyle = '#3d3a40'; for (const x of [.2, .5, .8]) { g.fillRect(w * x, h * .45, 5, h * .35); g.fillStyle = '#ffd9a0'; g.fillRect(w * x - 12, h * .44, 28, 5); g.fillStyle = '#3d3a40'; }
  g.fillStyle = '#c8ccd2'; g.strokeStyle = '#c8ccd2'; g.lineWidth = 2; g.strokeRect(w * .64, h * .8, 34, 22); g.beginPath(); g.moveTo(w * .64 + 34, h * .8); g.lineTo(w * .64 + 44, h * .76); g.stroke();
  postcardTitle(g, w, h, 'CRINKLE CUT', 'Last-minute shopping at', '#ffd0ec', '#7a1a4a');
}
function paintLake(g, w, h) {
  sky(g, w, h, [[0, '#7a90b0'], [.55, '#c8d4e4'], [.56, '#b8d6e8'], [1, '#e8f0f8']]);
  g.fillStyle = '#1e4a32'; for (let i = 0; i < 30; i++) { const x = (i * 41) % w, s = 18 + (i * 7) % 16, y = h * .56; g.beginPath(); g.moveTo(x, y - s * 2.2); g.lineTo(x - s * .7, y); g.lineTo(x + s * .7, y); g.fill(); }
  g.fillStyle = '#f4f8ff'; for (let i = 0; i < 30; i++) { const x = (i * 41) % w, s = 18 + (i * 7) % 16, y = h * .56; g.beginPath(); g.moveTo(x, y - s * 2.2); g.lineTo(x - s * .3, y - s * 1.3); g.lineTo(x + s * .3, y - s * 1.3); g.fill(); }
  [['#c4161c', .18], ['#2f6fb0', .42], ['#e8a020', .66], ['#2a8a4a', .86]].forEach(([c, x], i) => { const y = h * (.7 + (i % 2) * .08); g.fillStyle = c; g.fillRect(w * x - 22, y - 30, 44, 30); g.fillStyle = '#3a3a40'; g.beginPath(); g.moveTo(w * x - 26, y - 30); g.lineTo(w * x, y - 48); g.lineTo(w * x + 26, y - 30); g.fill(); g.fillStyle = '#9aa0a8'; g.fillRect(w * x + 10, y - 56, 4, 14); });
  g.fillStyle = '#fff'; for (let i = 0; i < 160; i++) g.fillRect((i * 83) % w, (i * 47) % h, 2.5, 2.5);
  postcardTitle(g, w, h, 'LAKE SCHMALTZ', 'Bundle up at', '#fff6e6', '#1c2f55');
}
function paintCamp(g, w, h) {
  sky(g, w, h, [[0, '#3a78c8'], [.42, '#a8cce8'], [.6, '#f2e2c4'], [.6, '#3a6a7a'], [1, '#2a5060']]);
  // the mountain behind camp, the Big One (a giant white trout) on its summit
  g.fillStyle = '#3e6a44'; g.beginPath(); g.moveTo(0, h * .6); g.lineTo(w * .2, h * .44); g.lineTo(w * .42, h * .2); g.lineTo(w * .62, h * .38); g.lineTo(w * .82, h * .32); g.lineTo(w, h * .5); g.lineTo(w, h * .6); g.fill();
  g.fillStyle = '#2a4a2e'; for (let i = 0; i < 70; i++) { const x = (i * 37) % w, y = h * (.42 + (i * 13 % 18) / 100), s = 7 + (i % 4) * 2; if (y < h * .2 + Math.abs(x - w * .42) * .6) continue; g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x - s * .5, y); g.lineTo(x + s * .5, y); g.fill(); }
  g.fillStyle = '#8a6a48'; g.fillRect(w * .42 - 2, h * .2 - 18, 4, 18); g.fillStyle = '#f8f4ea'; g.beginPath(); g.ellipse(w * .42, h * .2 - 21, 13, 5, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w * .42 + 11, h * .2 - 21); g.lineTo(w * .42 + 19, h * .2 - 27); g.lineTo(w * .42 + 19, h * .2 - 15); g.fill();
  // the lake: lily pads in the cove, the dock and the pontoon, a canoe
  g.fillStyle = 'rgba(255,255,255,.25)'; for (let i = 0; i < 40; i++) g.fillRect((i * 71) % w, h * (.64 + (i * 7 % 30) / 100), 18, 2);
  g.fillStyle = '#4a8a30'; for (let i = 0; i < 26; i++) { g.beginPath(); g.ellipse(w * .05 + (i * 23) % 120, h * (.68 + (i * 11 % 20) / 100), 9, 4, 0, .3, Math.PI * 2 - .3); g.lineTo(w * .05 + (i * 23) % 120, h * (.68 + (i * 11 % 20) / 100)); g.fill(); }
  g.fillStyle = '#f4a8c8'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(w * .07 + i * 19, h * (.72 + (i % 3) * .05), 3, 0, 7); g.fill(); }
  g.fillStyle = '#a88a62'; g.fillRect(w * .52, h * .66, 16, h * .34); g.fillRect(w * .46, h * .66, 90, 10);
  g.fillStyle = '#d8d0b8'; g.fillRect(w * .58, h * .76, 80, 12); g.fillStyle = '#2a6ab0'; g.fillRect(w * .585, h * .7, 72, 5); g.fillStyle = '#c8ccd0'; g.fillRect(w * .58, h * .78, 80, 6);
  g.fillStyle = '#c8ccd0'; g.beginPath(); g.ellipse(w * .82, h * .88, 46, 6, 0, 0, Math.PI); g.fill();
  // a log cabin on the shore
  g.fillStyle = '#7a4a2a'; g.fillRect(w * .78, h * .5, 80, 34); g.fillStyle = '#3e5a3a'; g.beginPath(); g.moveTo(w * .78 - 8, h * .5); g.lineTo(w * .78 + 40, h * .5 - 24); g.lineTo(w * .78 + 88, h * .5); g.fill();
  g.fillStyle = '#ffe2a0'; g.fillRect(w * .78 + 10, h * .5 + 10, 14, 10); g.fillRect(w * .78 + 56, h * .5 + 10, 14, 10);
  postcardTitle(g, w, h, 'TALL TALE LODGE', 'Greetings from camp at', '#fff6e6', '#1e4a32');
}
function paintDesert(g, w, h) {
  sky(g, w, h, [[0, '#2a6ad0'], [.5, '#9ac8f0'], [.62, '#f0dcb8'], [.62, '#d8b07a'], [1, '#c89a64']]);
  g.fillStyle = '#b86a40'; for (const [x, wd, ht] of [[.1, 90, 50], [.35, 140, 34], [.8, 110, 60]]) { g.fillRect(w * x - wd / 2, h * .62 - ht, wd, ht); }
  g.fillStyle = '#fff8e0'; g.beginPath(); g.arc(w * .82, h * .16, 26, 0, 7); g.fill();
  g.fillStyle = '#3a3634'; g.fillRect(0, h * .78, w, h * .08); g.fillStyle = '#e8b020'; for (let x = 0; x < w; x += 40) g.fillRect(x, h * .815, 24, 4);
  g.fillStyle = '#d89030'; g.beginPath(); g.ellipse(w * .66, h * .38, 18, 70, 0, 0, 7); g.fill(); g.fillStyle = '#e8d0a0'; g.fillRect(w * .66 - 4, h * .5, 8, h * .2); g.fillStyle = '#c4161c'; g.fillRect(w * .66 - 30, h * .66, 60, 26);
  g.fillStyle = '#4a8a4a'; for (const x of [.2, .48, .9]) { g.fillRect(w * x - 7, h * .5, 14, h * .26); g.fillRect(w * x + 7, h * .58, 14, 7); g.fillRect(w * x + 16, h * .5, 7, 15); g.fillRect(w * x - 20, h * .6, 14, 7); g.fillRect(w * x - 20, h * .54, 7, 12); }
  postcardTitle(g, w, h, 'FRY GULCH', 'Greetings from', '#ffd84a', '#c4161c');
}
function paintStadium(g, w, h) {
  sky(g, w, h, [[0, '#05040a'], [.5, '#1a1424'], [1, '#2a2030']]);
  // the bowl: rows of fans in the dark, camera flashes
  for (let r = 0; r < 9; r++) { const y = h * (.2 + r * .045); g.fillStyle = r % 2 ? '#2a1e2a' : '#241a26'; g.fillRect(0, y, w, h * .045); for (let i = 0; i < 70; i++) { g.fillStyle = ['#c84a3a', '#3a6aa8', '#e8c84a', '#ddd', '#4a9a3a'][(i * 7 + r * 3) % 5]; g.fillRect((i * 37 + r * 13) % w, y + 3, 5, 7); } }
  g.fillStyle = '#fff'; for (let i = 0; i < 18; i++) { g.beginPath(); g.arc((i * 131) % w, h * (.22 + (i * 17 % 40) / 100), 2.5, 0, 7); g.fill(); }
  // beams from the roof
  for (const [x, c] of [[.18, 'rgba(255,79,163,.22)'], [.5, 'rgba(74,216,255,.2)'], [.82, 'rgba(255,216,74,.2)']]) { g.fillStyle = c; g.beginPath(); g.moveTo(w * x - 6, 0); g.lineTo(w * x + 6, 0); g.lineTo(w * (x + .1), h); g.lineTo(w * (x - .1), h); g.fill(); }
  g.fillStyle = '#5a3e28'; g.fillRect(0, h * .64, w, h * .36); g.fillStyle = '#d8d0c0'; g.fillRect(0, h * .6, w, h * .05);
  // the bus row and a monster truck in the air over it
  ['#f2b81a', '#e8ac18', '#f2b81a', '#e8ac18'].forEach((c, i) => { g.fillStyle = c; g.fillRect(w * .3 + i * 52, h * .7, 48, 34); g.fillStyle = '#1a1e22'; g.fillRect(w * .3 + i * 52 + 6, h * .71, 36, 10); });
  g.fillStyle = '#7a7c80'; g.beginPath(); g.moveTo(w * .14, h * .86); g.lineTo(w * .3, h * .7); g.lineTo(w * .3, h * .86); g.fill();
  g.save(); g.translate(w * .62, h * .5); g.rotate(-.18); g.fillStyle = '#4a8a2a'; g.beginPath(); g.ellipse(0, 0, 70, 26, 0, 0, 7); g.fill(); g.fillStyle = '#111'; for (const x of [-46, 46]) { g.beginPath(); g.arc(x, 34, 24, 0, 7); g.fill(); } g.fillStyle = '#ccc'; for (const x of [-46, 46]) { g.beginPath(); g.arc(x, 34, 9, 0, 7); g.fill(); } g.restore();
  // the scoreboard hanging over it all
  g.fillStyle = '#111'; g.fillRect(w * .42, h * .02, w * .16, h * .1); g.fillStyle = '#ffd84a'; g.font = '900 13px Bungee, Impact'; g.textAlign = 'center'; g.fillText('TATER DOME', w / 2, h * .08);
  postcardTitle(g, w, h, 'TATER DOME', 'Monster Mash Sunday at the', '#ffd84a', '#7a1a10');
}
function paintPark(g, w, h) {
  sky(g, w, h, [[0, '#3a6ab8'], [.45, '#e8c098'], [.58, '#f6d8b0'], [.58, '#5f8a34'], [1, '#4a7428']]);
  g.fillStyle = 'rgba(255,230,180,.9)'; g.beginPath(); g.arc(w * .14, h * .3, 26, 0, 7); g.fill();
  for (let i = 0; i < 16; i++) { const x = i * w / 15 - 10, tw = 26 + (i * 37) % 22, th = 60 + (i * 53) % 110; g.fillStyle = ['#7a8aa0', '#a88a7a', '#8a96a8', '#9a8a8a'][i % 4]; g.fillRect(x, h * .58 - th, tw, th); g.fillStyle = 'rgba(255,220,150,.55)'; for (let r = 0; r < th / 10 - 1; r++) for (let k = 0; k < 3; k++) if ((r + k + i) % 3) g.fillRect(x + 4 + k * (tw - 8) / 3, h * .58 - th + 6 + r * 10, 4, 5); }
  g.fillStyle = '#1c1e1c'; g.fillRect(0, h * .6, w, 3); for (let x = 0; x < w; x += 8) g.fillRect(x, h * .57, 2, h * .04);
  for (const [x, y, r, c] of [[.08, .66, 34, '#d0702a'], [.92, .68, 38, '#c8a030'], [.22, .7, 28, '#5d8a34'], [.8, .72, 30, '#b8442a']]) { g.fillStyle = '#5a4232'; g.fillRect(w * x - 4, h * y, 8, 40); g.fillStyle = c; g.beginPath(); g.arc(w * x, h * y - 6, r, 0, 7); g.arc(w * x - r * .6, h * y + 4, r * .7, 0, 7); g.arc(w * x + r * .6, h * y + 4, r * .7, 0, 7); g.fill(); }
  const cx = w * .52, cy = h * .64; g.fillStyle = '#e8c45a'; g.fillRect(cx - 3, cy - 46, 6, 56);
  for (let k = 0; k < 10; k++) { g.fillStyle = k % 2 ? '#f4ecd8' : '#c4161c'; g.beginPath(); g.moveTo(cx, cy - 78); g.lineTo(cx - 70 + k * 14, cy - 44); g.lineTo(cx - 56 + k * 14, cy - 44); g.fill(); }
  g.fillStyle = '#c4161c'; g.fillRect(cx - 70, cy - 46, 140, 10); g.fillStyle = '#9a6a3a'; g.fillRect(cx - 74, cy + 8, 148, 8);
  for (const k of [-2, -1, 0, 1, 2]) { g.fillStyle = '#e8c45a'; g.fillRect(cx + k * 26 - 1, cy - 36, 2, 44); g.fillStyle = ['#f4f0e8', '#3a2a22', '#c8a070', '#8a5a3a', '#f4f0e8'][k + 2]; g.fillRect(cx + k * 26 - 10, cy - 14 + (k % 2) * 6, 20, 9); g.fillRect(cx + k * 26 + 6, cy - 22 + (k % 2) * 6, 5, 9); }
  g.strokeStyle = '#878079'; g.lineWidth = 14; g.beginPath(); g.moveTo(0, h * .95); g.bezierCurveTo(w * .3, h * .8, w * .5, h, w, h * .84); g.stroke();
  postcardTitle(g, w, h, 'CENTRAL SPORK', 'A stroll through', '#fff6e6', '#1e4a2e');
}
function paintCampus(g, w, h) {
  sky(g, w, h, [[0, '#3a72c0'], [.5, '#b4d0e8'], [.6, '#eef0e8'], [.6, '#5f8a3a'], [1, '#4a7a2e']]);
  // the Capitol's drum and the gold Pioneer, far off over the trees
  g.fillStyle = '#e4e2da'; g.fillRect(w * .62, h * .3, w * .14, h * .3); g.fillRect(w * .5, h * .46, w * .38, h * .14); g.fillStyle = '#d4d2ca'; for (let k = 0; k < 8; k++) g.fillRect(w * .625 + k * w * .017, h * .31, 3, h * .29);
  g.fillStyle = '#d8b048'; g.fillRect(w * .685, h * .2, 8, h * .1); g.beginPath(); g.arc(w * .69, h * .19, 6, 0, 7); g.fill();
  // a brick hall with a tower
  g.fillStyle = '#8a4232'; g.fillRect(w * .04, h * .42, w * .44, h * .24); g.fillRect(w * .22, h * .24, w * .08, h * .2); g.fillStyle = '#4a4e56'; g.beginPath(); g.moveTo(w * .21, h * .24); g.lineTo(w * .26, h * .13); g.lineTo(w * .31, h * .24); g.fill();
  g.fillStyle = '#f4efe0'; g.beginPath(); g.arc(w * .26, h * .3, 9, 0, 7); g.fill();
  for (let r = 0; r < 2; r++) for (let k = 0; k < 9; k++) { g.fillStyle = (k + r) % 4 ? '#2a3a4c' : '#ffd890'; g.fillRect(w * .06 + k * w * .046, h * (.46 + r * .09), 10, 16); g.fillStyle = '#e4d8be'; g.fillRect(w * .06 + k * w * .046 - 2, h * (.46 + r * .09) + 16, 14, 3); }
  // cherry trees in bloom
  for (const [x, y, r] of [[.86, .62, 40], [.55, .66, 30], [.02, .68, 34]]) { g.fillStyle = '#4a3428'; g.fillRect(w * x - 4, h * y, 8, 36); g.fillStyle = '#f0b0c8'; g.beginPath(); g.arc(w * x, h * y - 6, r, 0, 7); g.arc(w * x - r * .6, h * y + 4, r * .7, 0, 7); g.arc(w * x + r * .6, h * y + 4, r * .7, 0, 7); g.fill(); }
  // the Mill Stream and a footbridge
  g.strokeStyle = '#3e6458'; g.lineWidth = 26; g.lineCap = 'round'; g.beginPath(); g.moveTo(-10, h * .86); g.bezierCurveTo(w * .25, h * .7, w * .5, h * 1.02, w + 10, h * .8); g.stroke();
  g.strokeStyle = '#8a6a48'; g.lineWidth = 10; g.beginPath(); g.moveTo(w * .4, h * .74); g.quadraticCurveTo(w * .45, h * .8, w * .5, h * .95); g.stroke();
  postcardTitle(g, w, h, 'WILLAMETTE U', 'Greetings from', '#f4ecd2', '#8a1a20');
}
function paintPier(g, w, h) {
  sky(g, w, h, [[0, '#3a2a6a'], [.45, '#e86a6a'], [.62, '#ffc080'], [.62, '#2a7a92'], [1, '#1c4a62']]);
  g.fillStyle = '#ffd890'; g.beginPath(); g.arc(w * .3, h * .6, 40, Math.PI, 0); g.fill();
  g.strokeStyle = 'rgba(255,220,170,.5)'; g.lineWidth = 3; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(w * .3 - 40 + i * 4, h * (.64 + i * .03)); g.lineTo(w * .3 + 40 - i * 4, h * (.64 + i * .03)); g.stroke(); }
  g.fillStyle = '#5a4028'; g.fillRect(w * .45, h * .7, w * .55, 14); for (let x = w * .47; x < w; x += 36) g.fillRect(x, h * .7, 6, h * .3);
  g.fillStyle = '#e8dcc0'; for (let x = w * .45; x < w; x += 12) g.fillRect(x, h * .66, 3, 16); g.fillRect(w * .45, h * .66, w * .55, 4);
  g.strokeStyle = '#d8ccb0'; g.lineWidth = 4; g.beginPath(); g.moveTo(w * .62, h * .66); g.bezierCurveTo(w * .7, h * .3, w * .8, h * .5, w * .88, h * .38); g.lineTo(w, h * .5); g.stroke();
  for (let x = w * .64; x < w; x += 22) { g.beginPath(); g.moveTo(x, h * .66); g.lineTo(x, h * .45 + Math.sin(x) * 10); g.stroke(); }
  g.strokeStyle = '#222'; g.lineWidth = 2; for (const [x, y] of [[.15, .3], [.22, .25], [.6, .2]]) { g.beginPath(); g.moveTo(w * x - 10, h * y); g.quadraticCurveTo(w * x - 5, h * y - 6, w * x, h * y); g.quadraticCurveTo(w * x + 5, h * y - 6, w * x + 10, h * y); g.stroke(); }
  postcardTitle(g, w, h, 'VINEGAR PIER', 'Salt, vinegar and', '#fff6e6', '#1c2f55');
}
function paintRally(g, w, h) {
  sky(g, w, h, [[0, '#ffb070'], [.5, '#ffd8a0'], [1, '#f0e8c0']]);
  g.fillStyle = '#7a9a6a'; g.beginPath(); g.moveTo(0, h * .62); g.quadraticCurveTo(w * .3, h * .42, w * .6, h * .6); g.quadraticCurveTo(w * .8, h * .5, w, h * .58); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#4a7a4a'; g.beginPath(); g.moveTo(0, h * .75); g.quadraticCurveTo(w * .5, h * .6, w, h * .72); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  for (let i = 0; i < 26; i++) { const x = (i * 53) % w, y = h * (.62 + (i % 4) * .03), s = 26 + (i * 13 % 20); g.fillStyle = i % 3 ? '#2a5a3a' : '#1e4a30'; g.beginPath(); g.moveTo(x, y - s * 2); g.lineTo(x - s * .6, y); g.lineTo(x + s * .6, y); g.fill(); g.fillStyle = '#4a3020'; g.fillRect(x - 3, y, 6, 8); }
  g.strokeStyle = '#a8764a'; g.lineWidth = 44; g.lineCap = 'round'; g.beginPath(); g.moveTo(-20, h * .95); g.bezierCurveTo(w * .3, h * .7, w * .6, h * 1.1, w + 20, h * .8); g.stroke();
  g.strokeStyle = '#c89a6a'; g.lineWidth = 3; g.setLineDash([12, 10]); g.beginPath(); g.moveTo(-20, h * .95); g.bezierCurveTo(w * .3, h * .7, w * .6, h * 1.1, w + 20, h * .8); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#8a5a3a'; g.fillRect(w * .72, h * .7, 70, 8); for (const dx of [6, 58]) g.fillRect(w * .72 + dx, h * .7, 6, 22); g.fillStyle = '#d8352a'; for (let i = 0; i < 4; i++) g.fillRect(w * .72 + i * 18, h * .695, 9, 4);
  postcardTitle(g, w, h, 'MUDLICK HOLLOW', 'Wish you were muddy at', '#fff6e6', '#3a5a2a');
}

// ---------- screens and controller navigation ----------
let screen = 'title', game = null, paused = false;
const STORY_TEST = !!window.SLOPPY_STORY_TEST; // Pat's test copy: opens on the title and lets you play any stop
const st = { level: 0, driver: 0, picks: [], players: 1, chosen: [], mode: 'quick' };
function show_(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === id || (id === 'pause' && s.id === 'hud')));
  if (id === 'title') $('tCard').innerHTML = cardChip(inspectorUnlocked());
  screen = id; input.settle(); setFocus(null); screenView(id); if (id !== 'hud') try { crumb({ ...crumbOf('menu'), screen: id }, true); } catch (e) { /* before settings load */ }
  const first = $(id)?.querySelector('[data-nav]:not([disabled])'); if (first && id !== 'hud') setFocus(focusDefault[id]?.() || first);
}
const focusDefault = { pause: () => $('pResume'), /* it was the first setting: confirm on the pause menu changed the graphics */ results: () => $(nextGo ? 'rNext' : 'rAgain'), story: () => $('sCards').querySelector('.scard:not(.slim) .play'), title: () => $('tPlay'), levels: () => $('levelCards').children[st.level], loadout: () => $('tickets').querySelector('.ticket.picked') || $('tickets').querySelector('.ticket'), drivers: () => $('rosterBar').children[st.driver] || $('dGo') };
let focused = null;
function setFocus(el) { focused?.classList.remove('focus'); focused = el; el?.classList.add('focus'); if (el) { el.scrollIntoView?.({ block: 'nearest' }); onFocus[screen]?.(el); } }
const onFocus = { battle: () => paintBattle(), loadout: el => { if (el.classList.contains('mystery')) { const c = ROSTER[st.driver], need = PG.ptsForLevel(+el.dataset.at) - PG.driverPts(c.id); $('blurb').innerHTML = `<b>? ? ?</b> · opens at level ${el.dataset.at} with ${c.truck}<br>${need.toLocaleString()} more points. Every match with ${c.truck} counts, win or lose.`; return; } const w = weaponById(el.dataset.w); if (w) $('blurb').innerHTML = `<b>${w.name}</b> · ${w.kind === 'ammo' ? `ammo, starts with ${w.start}, max ${w.max}` : 'runs on a meter you refill with restock crates'} · bolts on the ${w.where}<br>${w.blurb}`; } };
function move(dx, dy) { // spatial navigation: the nearest focusable thing in that direction
  const items = [...$(screen).querySelectorAll('[data-nav]')].filter(e => !e.disabled && e.offsetParent);
  if (!focused || !items.includes(focused)) return setFocus(items[0]);
  const a = focused.getBoundingClientRect(), ax = a.x + a.width / 2, ay = a.y + a.height / 2; let best = null, bs = Infinity;
  for (const e of items) { if (e === focused) continue; const b = e.getBoundingClientRect(), bx = b.x + b.width / 2, by = b.y + b.height / 2, ddx = bx - ax, ddy = by - ay;
    const along = dx ? ddx * dx : ddy * dy, across = dx ? Math.abs(ddy) : Math.abs(ddx); if (along <= 4) continue; const s = along + across * 2.2; if (s < bs) { bs = s; best = e; } }
  if (best) { setFocus(best); sfx.click(); }
}
const usable = e => !!e && !e.disabled && !!e.offsetParent && $(screen)?.contains(e); // still there to be pressed
function nav(n) {
  if (loadCover.pending) return; // the lot is on its way: a second press would change the menus behind the cover
  if (screen === 'results' && (n.ok || n.back || n.start) && performance.now() - results.at < 600) return; // still mashing fire or boost when the card came up
  // a screen that redrew itself can leave the selection on a button that's gone, and confirm then did nothing
  if (screen !== 'hud' && !usable(focused)) { const d = focusDefault[screen]?.(); setFocus(usable(d) ? d : [...$(screen).querySelectorAll('[data-nav]')].find(usable) || null); }
  if (n.start && screen === 'hud') return pause(true);
  if (n.start && screen === 'pause') return pause(false);
  if (screen === 'hud') return;
  if (n.start && /^(title|mode|story|levels|drivers|results)$/.test(screen)) n.ok = true; // Start is a yes here too
  // driver select: the roster is a grid, and every direction moves through it, picking as it goes; confirm goes to weapons
  if (screen === 'drivers') {
    if (n.left) return stepDriver(-1); if (n.right) return stepDriver(1);
    if (n.up || n.down) return rosterRow(n.down ? 1 : -1);
    if (n.ok && (!focused || focused.closest('#rosterBar') || focused.id === 'dPrev' || focused.id === 'dNext')) return $('dGo').onclick();
  }
  if (screen === 'loadout') { if (n.y) return surprise(); if (n.start && st.picks.length === 2) return startMatch(); if (n.ok && focused?.classList.contains('picked') && !$('lGo').disabled) { setFocus($('lGo')); return sfx.click(); } } // already bolted on: confirm moves along to the start button
  if (n.y && cardReady()) return openCard();
  // battle settings: left/right change the highlighted rule, confirm steps it on, Start goes
  if (screen === 'battle') {
    if (n.start) return $('bGo').onclick();
    const key = focused?.dataset?.key; if (key && (n.left || n.right)) return cycleRow(key, n.left ? -1 : 1);
  }
  if (focused?.step && (n.left || n.right)) return focused.step(n.left ? -1 : 1); // a volume slider
  const wasTab = screen === 'card' && !!focused?.dataset.tab;
  if (n.left) move(-1, 0); if (n.right) move(1, 0); if (n.up) move(0, -1); if (n.down) move(0, 1);
  if (screen === 'card' && focused?.dataset.tab && (n.left || n.right || n.up || n.down)) { if (wasTab) focused.click(); else setFocus($('cdSum').querySelector('.on')); } // the Loyalty Card's tabs turn the page as you step through them; coming back from a card lands on the open one
  if (n.ok && focused) { focused.click(); }
  if (n.back) back();
}
function back() {
  if (screen === 'results') { sfx.click(); if (!$('rMore').hidden || !$('rList').hidden) return moreList($('rList').hidden); return setFocus($('rMenu')); } // the other choices, or the way out (one more press leaves)
  sfx.click(); ({ mode: () => go('title'), story: () => go(STORY_TEST ? 'title' : 'mode'), battle: () => go('mode'), levels: () => { if (endFree()) return go('title'); go('battle'); }, drivers: () => { if (st.chosen.length) { st.driver = st.chosen.pop().driver; return go('drivers'); } if (st.tour) { st.tour = null; return go('battle'); } go('levels'); }, loadout: () => go('drivers'), controls: () => go('title'), card: closeCard, pause: () => $('pList').hidden ? pause(false) : pauseMore(false) })[screen]?.();
}
// W A S D move through the menus like the arrows do
const MENU_KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down' };
let heldKey = '', heldOn = ''; // the last key that went down, and on which screen
addEventListener('keydown', e => {
  if (e.code === 'F8') { toggleAudioPanel(); e.preventDefault(); return; } // sound diagnostics
  unlockAudio(e);
  if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's own shortcuts
  if (!e.repeat) { heldKey = e.code; heldOn = screen; }
  // a key still held from before (steering, firing) doesn't press anything on the screen that just came up
  if (e.repeat && screen !== 'hud' && (heldKey !== e.code || heldOn !== screen || !MENU_KEYS[e.code])) { e.preventDefault(); return; }
  if (revealing()) { revealSkip(); e.preventDefault(); return; } // an unlock card is up: any key skips it
  const k = e.code, d = MENU_KEYS[k], n = { left: d === 'left', right: d === 'right', up: d === 'up', down: d === 'down', ok: k === 'Enter' || k === 'NumpadEnter' || (k === 'Space' && screen !== 'hud'), back: k === 'Escape' || k === 'Backspace', start: k === 'Escape' && (screen === 'hud' || (screen === 'pause' && $('pList').hidden)), y: k === 'KeyR' && (screen === 'loadout' || screen === 'results'), select: k === 'Tab' };
  if (k === 'Tab') e.preventDefault();
  if (screen === 'hud' && intro?.phase === 'fly' && (k === 'Enter' || k === 'Space')) { if (!e.repeat) skipIntro(); e.preventDefault(); return; }
  if (screen === 'hud' && !n.start && !n.select) return;
  if (n.start) n.back = false;
  if (screen === 'loadout' && k === 'Enter' && st.picks.length === 2 && focused?.id === 'lGo') { startMatch(); return; }
  if (Object.values(n).some(Boolean)) { e.preventDefault(); nav(n); }
});
addEventListener('pointerdown', unlockAudio); addEventListener('touchend', unlockAudio); addEventListener('click', unlockAudio);
// phones: a tap skips the fly-over; the sign at the top of a menu is the back button
addEventListener('pointerdown', () => { if (screen === 'hud' && intro?.phase === 'fly') skipIntro(); });
// a click in the game always brings the keyboard back to it
addEventListener('pointerdown', () => { try { if (!document.hasFocus()) window.focus(); } catch (e) { /* framed */ } });
for (const id of ['mode', 'story', 'battle', 'levels', 'drivers', 'loadout', 'card']) { const p = $(id).querySelector('.plank'); p.classList.add('tback'); p.addEventListener('click', () => { if (touch.on && screen === id) back(); }); }
// every menu says where its back button goes ("Back to Level Select"), in a corner button you can click and in the hint line
const BACK_TO = { mode: () => 'Title', story: () => STORY_TEST ? 'Title' : 'Game Mode', battle: () => 'Game Mode', levels: () => st.free ? 'Title' : 'Battle Settings', loadout: () => 'Driver Select', controls: () => 'Title', card: () => cardFrom === 'results' ? 'Results' : game ? 'Paused' : 'Title',
  drivers: () => st.chosen.length ? `Player ${st.chosen.length}'s Driver` : st.tour ? 'Battle Settings' : 'Level Select' };
for (const id of ['story', 'battle', 'levels', 'drivers', 'loadout', 'card', 'controls']) { const b = document.createElement('button'); b.className = 'backbtn hit'; b.id = id + 'Back'; b.type = 'button'; b.addEventListener('click', () => { if (screen === id) back(); }); $(id).append(b); }
function paintBack(id) {
  const to = BACK_TO[id]?.(); if (!to) return; const label = 'Back to ' + to;
  const b = $(id + 'Back') || $('mBack'); b.innerHTML = id === 'mode' ? label : `<span class="ar">‹</span>${label}`; if (id === 'controls') $('cBack').textContent = label; // Controls has both: its own Back sits below the fold on small windows
  const h = [...$(id).querySelectorAll('.hints > span')].find(x => x.querySelector('.g-back')); if (h) h.lastChild.textContent = ' ' + label.toLowerCase();
}
// the mouse picks what it points at, but only when it has really moved: the browser also reports a "mouseover" when a new screen
// opens under a pointer that's just lying there, which took the selection away from a controller (and stopped the results countdown)
let mouseX = -1, mouseY = -1, hovered = null;
document.addEventListener('mousemove', e => {
  const first = mouseX < 0, still = e.clientX === mouseX && e.clientY === mouseY; mouseX = e.clientX; mouseY = e.clientY; if (first || still) return;
  const t = e.target.closest?.('[data-nav]') || null; if (t === hovered) return; hovered = t; // on arriving at a button, not for every twitch on it
  if (t && $(screen)?.contains(t) && !t.disabled) setFocus(t);
}, { passive: true });
document.addEventListener('click', e => { if (e.detail > 0 && e.target.closest?.('.screen')) document.activeElement?.blur?.(); }); // a clicked button keeps the browser's focus, and Space or Enter would press it again

// ---------- title ----------
// title: one player or several, then quick match or tournament, then the battle settings, then Start
// what people press on the title, and whether a phone or tablet got the turn-sideways screen (metrics.js)
$('title').addEventListener('click', e => { const b = e.target.closest?.('button'); if (b?.id) track('title_press', { button: b.id }); });
const sideways = matchMedia('(orientation:portrait) and (max-width:820px)'), sidewaysUp = () => touch.on && sideways.matches; // same test as touch.js #rotate
$('tPlay').onclick = () => playNow();
$('tSingle').onclick = () => { st.tour = null; st.players = 1; st.chosen = []; go('mode'); };
$('tMulti').onclick = () => { st.tour = null; st.players = BATTLE.players; st.chosen = []; go('mode'); };
// Free drive (Pat, 2026-12-20): every lot with no fight on, to look things over and leave notes. The rivals come
// along but stay parked, your truck can't be wrecked, there's no clock. Borrows the Battle Settings like Play now;
// they come back when you leave for the title.
const NOTES_ON = import.meta.env.MODE !== 'crazygames' && !Y8;
if (!NOTES_ON) $('tFree').remove();
$('tFree') && ($('tFree').onclick = () => startFree());
function startFree() {
  if (!st.freeSaved) st.freeSaved = { ...BATTLE };
  Object.assign(BATTLE, { time: 20, weather: 'calm', rivals: 5, win: 'wrecks', weapons: 'ram', tod: 'native' });
  st.free = true; st.tour = null; st.players = 1; st.chosen = []; st.mode = 'quick'; go('levels');
}
// the note card (notes.js): where you are, pausing under it, driving to a note, Free drive's own buttons
const TODS = ['native', 'day', 'sunset', 'night'], TOD_NAME = { native: "Lot's own", day: 'Day', sunset: 'Sunset', night: 'Night' };
function freeReload(place) { const f = game?.player, t = f?.truck; st.place = place || (t && !t.dead ? { pos: t.center().toArray(), yaw: truckYaw(t) } : null); newGame(); }
const truckYaw = t => { const q = t.body.quaternion, f = q.vmult(new CANNON.Vec3(0, 0, 1)); return Math.atan2(f.x, f.z); };
if (NOTES_ON) { notes.init(); notes.setHooks({
  where: () => { if (!game) return {}; const t = game.player.truck, c = gameCam.position, d = new THREE.Vector3(); gameCam.getWorldDirection(d); const r = v => Math.round(v * 10) / 10, L = st.config.level;
    return { level: L.id, levelName: L.name, pos: t.center().toArray().map(r), yaw: r(truckYaw(t)), cam: c.toArray().map(r), look: c.clone().addScaledVector(d, 10).toArray().map(r), tod: game.atmo?.tod || BATTLE.tod, storm: !!game.storm, driver: game.player.char.id, cab: !!cabOn[0], mode: st.free ? 'free' : 'match', build: __BUILD__ }; },
  paused: on => { if (on) { notes.prevPaused = paused; paused = true; } else paused = screen === 'pause' ? true : !!notes.prevPaused && screen === 'pause'; },
  goto: n => { if (!game) return; const i = LEVELS.findIndex(L => L.id === n.level); if (i < 0) return;
    if (i === st.level) { game.placeTruck(game.player, n.pos, n.yaw || 0); camStates = []; if (screen === 'pause') pause(false); return; }
    if (!st.free) return; st.level = i; if (n.tod && TODS.includes(n.tod)) BATTLE.tod = n.tod; st.config.level = LEVELS[i]; freeReload({ pos: n.pos, yaw: n.yaw || 0 }); },
  freeButtons: () => st.free && game ? [['tod', `Time: ${TOD_NAME[BATTLE.tod] || BATTLE.tod} ▸`], ['storm', `Storm: ${BATTLE.weather === 'storm' ? 'on' : 'off'}`], ['fix', 'Fix truck']] : [],
  button: a => { if (!game) return;
    if (a === 'fix') { game.player.truck.repair(100); return; }
    if (a === 'tod') BATTLE.tod = TODS[(TODS.indexOf(BATTLE.tod) + 1) % TODS.length];
    if (a === 'storm') BATTLE.weather = BATTLE.weather === 'storm' ? 'calm' : 'storm';
    if (a === 'tod' || a === 'storm') { notes.close(); freeReload(); } },
}); }
function endFree() { if (!st.freeSaved) return false; Object.assign(BATTLE, st.freeSaved); st.freeSaved = null; st.free = false; return true; }
$('mQuick').onclick = () => { st.mode = 'quick'; go('battle'); };
$('mTour').onclick = () => { st.mode = 'tour'; go('battle'); };
$('mBack').onclick = () => go('title');
$('mStory').onclick = () => go('story');
if (STORY_TEST) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.nav = ''; b.id = 'tStory'; b.innerHTML = 'Story mode<small>five drivers, each a bit harder than the last</small>'; b.onclick = () => go('story'); $('tPlay').before(b); }
// ---------- story mode (story.js): one driver, five short matches, a goal each ----------
const lotIx = id => LEVELS.findIndex(L => L.id === id), driverIx = id => ROSTER.findIndex(c => c.id === id);
const first = s => tr(s).split(dense() ? '。' : '. ')[0].replace(/\.$/, '') + (dense() ? '。' : '.'); // a blurb's first sentence, cut after translating it
const shortLot = name => name.replace(/^The /, '').split(' ').slice(0, 2).join(' '); // two words: lines.txt has these short forms too
const stopLot = o => LEVELS[lotIx(o.lot)].name.replace(/^The /, '');
let storyAll = false; // the test copy's shortcut past the silhouettes
const storyIn = id => storyAll || storyOpen(id), storyNext = () => STORIES.find(S => storyIn(S.id) && !storyAt(S.id).done);
// A story just finished opens the next one here on the menu: its silhouette waits a beat, the takeout box brings the driver's card, and Start is under your thumb
let opening = null, storyCard = null; // storyCard: the one laid open; the others are slim, five full cards don't fit
async function openStory(S, shut) {
  const c = ROSTER[driverIx(S.id)], art = document.createElement('img'); art.alt = ''; art.src = portraitURL(c.id);
  await wait(500); if (screen !== 'story' || !shut.isConnected) return;
  await reveal({ kind: 'driver', color: c.color, kicker: 'New story', name: S.name, line: `${c.truck}. ${S.about}`, art, land: () => { storyCard = S.id; renderStory(); setFocus(focusDefault.story()); return $('sCards').children[STORIES.indexOf(S)]; } }, shut);
}
function renderStory() {
  const fresh = opening; opening = null; const wide = fresh ? STORIES[STORIES.findIndex(S => S.id === fresh) - 1].id : storyCard || (storyNext() || STORIES[0]).id;
  $('sCards').innerHTML = ''; $('sTest')?.remove();
  if (STORY_TEST && STORIES.some(S => !storyOpen(S.id)) && !storyAll) { const b = document.createElement('button'); b.className = 'backbtn hit'; b.id = 'sTest'; b.type = 'button'; b.textContent = 'Open every story (test copy only)'; b.onclick = () => { storyAll = true; renderStory(); setFocus(focusDefault.story()); }; $('story').append(b); }
  for (const S of STORIES) {
    if (!storyIn(S.id) || S.id === fresh) { // not yet: who it is stays a secret
      const before = STORIES[STORIES.indexOf(S) - 1], el = document.createElement('article'); el.className = 'scard sealed';
      el.innerHTML = `<img alt="" src="${silhouetteURL(S.id)}"><h3>? ? ?</h3><p>${storyIn(before.id) ? `Finish ${ROSTER[driverIx(before.id)].truck}'s story to open this one.` : 'Finish the story before it to open this one.'}</p>`;
      $('sCards').append(el); if (S.id === fresh) openStory(S, el); continue;
    }
    const c = ROSTER[driverIx(S.id)], at = storyAt(S.id), el = document.createElement('article'); el.className = 'scard'; el.style.setProperty('--c', c.color);
    const going = at.stop > 0;
    if (S.id !== wide) {
      el.classList.add('slim'); el.innerHTML = `<img alt="" src="${portraitURL(c.id)}"><small>${c.truck}</small><h3>${S.name}</h3><p>${at.done ? 'Finished' : `${at.stop} of ${S.stops.length} stops`}</p><button class="play" data-nav data-id="${S.id}">Open</button>`;
      el.querySelector('.play').onclick = () => { sfx.click(); storyCard = S.id; renderStory(); setFocus(focusDefault.story()); };
      $('sCards').append(el); continue;
    }
    el.innerHTML = `<img alt="" src="${portraitURL(c.id)}"><div class="sh"><small>${c.truck}</small><h3>${S.name}</h3><p>${S.about}</p></div>
      <ol>${S.stops.map((o, k) => `<li><button class="${at.best[k] || ''}${k === at.stop ? ' now' : ''}" data-k="${k}"${STORY_TEST || k <= at.stop || at.done ? ' data-nav' : ' disabled'}><i>${at.best[k] === 'won' ? '✓' : k + 1}</i><b>${stopLot(o)}</b><span>${STORY_TEST || k <= at.stop || at.done ? o.say : '? ? ?'}</span></button></li>`).join('')}</ol>
      <button class="play" data-nav data-id="${S.id}">${going ? `Continue: stop ${at.stop + 1} of ${S.stops.length}` : at.done ? 'Play it again' : 'Start the story'}</button>`;
    el.querySelector('.play').onclick = () => startStory(S.id); el.querySelectorAll('li button').forEach(b => { b.onclick = () => startStory(S.id, +b.dataset.k); });
    $('sCards').append(el);
  }
}
// Straight into the stop: the driver is the story's, with the weapons you last took in it (their starters at first)
function startStory(id, stop = storyAt(id).stop) {
  endPlayNow(); endFree(); if (!st.storySaved) st.storySaved = { ...BATTLE };
  Object.assign(BATTLE, { time: 3, weather: 'calm', win: 'wrecks', tod: 'native', weapons: 'all', diff: st.storySaved.diff });
  storyCard = null; st.tour = null; st.players = 1; st.chosen = []; st.mode = 'story'; st.story = { id, stop, tries: st.story?.id === id && st.story.stop === stop ? st.story.tries : 0 };
  st.level = lotIx(storyOf(id).stops[stop].lot); st.driver = driverIx(id); st.picks = PG.starterPicks(id);
  startMatch();
}
function endStory() { if (!st.storySaved) return false; Object.assign(BATTLE, st.storySaved); st.storySaved = null; st.story = null; return true; }
const storyStop = () => st.story && storyOf(st.story.id).stops[st.story.stop];
// the stop's challenge as a ticket: on the loading card, then in the middle of the fly-over and over the 3-2-1 (Pat 2026-12-27: "not clear enough")
const storyJob = o => { const s = o.secs + heatOf(st.story.id, st.story.tries).secs; return `<small>Your challenge</small><b>${o.say}</b><i>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} on the clock</i>`; };
// who's in the lot: the stop's own cast first (guards before the ones the Hotline calls), then whoever's around
function storyRivals(o, me) {
  const cast = (o.cast || []).map(id => ROSTER.find(c => c.id === id)), n = o.rivals + (o.callers || 0) - cast.length;
  const rest = ROSTER.filter(c => c !== me && c.id !== 'inspector' && !cast.includes(c)).sort(() => Math.random() - .5).slice(0, n);
  return [...cast, ...(o.boss ? [{ ...BOSS, armor: heatOf(me.id, st.story.tries).boss }] : []), ...rest]; // softer than the Tournament's final Grimsby: there are fewer of you to wear him down
}
function storyRules(rules, o, level) {
  if (o.starter) starterRules(rules, level);
  return Object.assign(rules, { story: o, heat: heatOf(st.story.id, st.story.tries), timeLimit: o.secs + heatOf(st.story.id, st.story.tries).secs, fragLimit: Infinity, lives: 0, storm: false, win: 'wrecks' });
}
function renderMode() {
  $('mHead').firstChild.textContent = st.players > 1 ? 'Multiplayer' : 'Single player';
  $('mSub').textContent = st.players > 1 ? 'split screen on one couch · 2 to 4 players' : 'you against the county';
  $('mTour').innerHTML = `Tournament<small>${TOUR.length} lots in a row${st.players > 1 ? ', together: any of you wins, you all go on' : ', one driver, no take-backs'}</small>`;
  $('mStory').hidden = st.players > 1; $('mStory').innerHTML = 'Story<small>one driver, five short stops, something to settle</small>';
  $('mQuick').innerHTML = 'Quick match<small>pick a lot, pick a truck, wreck</small>';
}
// ---------- battle settings: the chalkboard of house rules ----------
const BATTLE = loadBattle(JSON.parse(localStorage.getItem('fryhard.settings') || '{}')?.diff);
if (![2, 3, 4].includes(BATTLE.players)) BATTLE.players = 2;
const PLAYERS_ROW = ['players', 'Players', [[2, '2 players', 'Side by side. Two controllers, or one controller and the keyboard, or both on the keyboard.'], [3, '3 players', 'Three views and a scoreboard in the corner. Plug in enough controllers.'], [4, '4 players', 'Four-way split. Every truck on the couch is out for blood.']]];
function battleRows() { return st.players > 1 ? [PLAYERS_ROW, ...BATTLE_ROWS] : BATTLE_ROWS; }
function shown(key) { const row = battleRows().find(r => r[0] === key); return row[2].find(o => o[0] === BATTLE[key]) || row[2][0]; }
function cycleRow(key, dir = 1) {
  if (key === 'players') { const o = PLAYERS_ROW[2], i = o.findIndex(x => x[0] === BATTLE.players); BATTLE.players = o[(i + dir + o.length) % o.length][0]; st.players = BATTLE.players; saveBattle(BATTLE); }
  else cycleBattle(BATTLE, key, dir);
  sfx.click(); paintBattle(); const b = $('bRows').querySelector(`[data-key="${key}"]`); b?.querySelector('.v')?.animate([{ transform: `translateX(${dir * 10}px)`, opacity: .3 }, { transform: '', opacity: 1 }], { duration: 160, easing: 'ease-out' });
}
function renderBattle() {
  const rows = battleRows(), box = $('bRows');
  // rows are built once per visit and relabelled after that, so the highlight stays on the row you're changing
  if (box.dataset.n !== String(rows.length)) {
    box.innerHTML = ''; box.dataset.n = rows.length;
    for (const [key, label] of rows) {
      const b = document.createElement('button'); b.className = 'rule'; b.dataset.nav = ''; b.dataset.key = key;
      b.innerHTML = `<span class="k">${label}</span><span class="dots"></span><span class="v"><i class="l">‹</i><b></b><i class="r">›</i></span>`;
      b.onclick = () => cycleRow(key, 1);
      b.querySelector('.l').onclick = e => { e.stopPropagation(); cycleRow(key, -1); }; b.querySelector('.r').onclick = e => { e.stopPropagation(); cycleRow(key, 1); };
      box.append(b);
    }
  }
  $('bHead').firstChild.textContent = 'Battle settings';
  $('bStep').textContent = `${st.players > 1 ? 'Multiplayer' : 'Single player'} · ${st.mode === 'tour' ? `Tournament, ${TOUR.length} lots` : 'Quick match'}`;
  $('bGo').textContent = 'Start';
  paintBattle(); setFocus(box.children[0]);
}
function paintBattle() {
  for (const b of $('bRows').children) b.querySelector('b').textContent = shown(b.dataset.key)[1];
  const key = focused?.dataset?.key, row = key && battleRows().find(r => r[0] === key);
  $('bNote').innerHTML = row ? `<b>${row[1]}: ${shown(key)[1]}.</b> ${shown(key)[2]}` : st.mode === 'tour' ? 'The tournament picks the lots. These rules hold for every round; the rivals get meaner as you go.' : 'Next: pick a lot, then your truck.';
}
$('bGo').onclick = () => { if (st.mode === 'tour') startTour(); else go('levels'); };
// ---------- tournament: one driver, every lot in a row, the newspaper ending at the end ----------
const TOUR = [0, 1, 2, 4, 5, 3, 10, 11, 8, 6, 9, 7]; // rail yard, high school, rally, drive-in, mall, pier, the city park, the college campus, summer camp, frozen lake, the Tater Dome, then the desert for the final
const champs = (() => { try { return new Set(JSON.parse(localStorage.getItem('fryhard.champs') || '[]')); } catch (e) { return new Set(); } })();
const saveChamp = id => { champs.add(id); persist('fryhard.champs', JSON.stringify([...champs])); };
// win any Tournament, or finish every story, and the Health Inspector joins the roster
if (champs.size || storiesDone()) ROSTER.push(INSPECTOR);
const inspectorUnlocked = () => ROSTER.includes(INSPECTOR);
PG.loadProgress(champs.size ? { played: 10, wins: 3 } : null); // a Tournament champion from before the save existed skips the early drivers
onCloudChange(() => { PG.loadProgress(); loadStamps(); }); // signed in or out of CrazyGames mid-visit: that account's progress
// Play now: one press into a fight. A random lot, truck, two weapons and house rules, one player. The rules are
// borrowed for this match only (rematches keep them); the saved Battle Settings come back on the way out.
function playNow() {
  const pick = a => a[Math.floor(Math.random() * a.length)], opts = key => BATTLE_ROWS.find(r => r[0] === key)[2].map(o => o[0]);
  if (!st.quick) st.quick = { ...BATTLE };
  Object.assign(BATTLE, {
    time: pick([3, 5]), // the long shifts are for people who chose them
    weather: pick(opts('weather')), rivals: 2 + Math.floor(Math.random() * 3), /* two to four (Pat 2026-12-27: easier); it went to six, and players won 2 of 26 against four or more */ win: pick(opts('win')), tod: pick(opts('tod')),
    weapons: pick(['all', 'all', 'all', 'power', 'power']), // always guns: ramming only stays a Battle Settings choice (Pat got it on Play now and had nothing to shoot)
    diff: st.quick.diff, // difficulty stays yours
  });
  st.tour = null; st.players = 1; st.chosen = []; st.mode = 'quick';
  st.level = pick(LEVELS.map((L, i) => lotOpen(i) ? i : -1).filter(i => i >= 0)); st.driver = pick(ROSTER.map((c, i) => PG.driverOpen(c.id) ? i : -1).filter(i => i >= 0));
  st.picks = BATTLE.weapons === 'ram' ? [] : slotChoices(ROSTER[st.driver].id).map(l => pick(l.filter(o => o.ok)).id);
  startMatch();
}
// Starter match: a one-player visitor's first finished match (STARTER, Pat 2026-12-21: just one) is a short, soft warm-up whatever the
// settings say (2 minutes, first to 3 wrecks, at most 3 rivals on easy, calm and never at night; game.js adds a weak
// "bait" rival that comes for you). PostHog Dec 2026: 85% of first matches were closed a minute in, mostly on 3-5
// minute matches with up to 6 rivals, storms and night, and 14 of 16 finished first matches were losses.
// Finishing one is what kept people: those players stayed 4-8 minutes. `?nostarter` turns it off for testing.
const STARTER = 1, starterOff = new URLSearchParams(location.search).has('nostarter');
const starterOn = () => !starterOff && !st.story && !st.tour && !st.free && st.players === 1 && PG.progress().played < STARTER;
function starterRules(rules, level) {
  Object.assign(rules, { starter: true, timeLimit: 120, fragLimit: 3, lives: 0, win: 'wrecks', storm: false });
  if ((rules.tod === 'native' ? NATIVE_TOD[level.id] : rules.tod) === 'night') rules.tod = 'day';
  return rules;
}
// A first visit goes straight from the boot loader into the warm-up match: no title to get stuck on (PostHog Dec 2026:
// 37 of 222 visits saw the title and pressed nothing). Once per browser; quitting it lands on the title as usual.
// Off with ?title, and for scripted browsers (tests expect the title) unless ?first.
const FIRST = 'sloppy.visited', firstQ = new URLSearchParams(location.search);
function firstVisit() {
  if (firstQ.has('first')) return true;
  if (STORY_TEST) return false;
  if (firstQ.has('title') || navigator.webdriver || !starterOn()) return false;
  try { return !localStorage.getItem(FIRST); } catch (e) { return false; } // no storage: it would happen on every visit
}
function straightIn() {
  const start = () => { if (screen !== 'title') return; persist(FIRST, '1'); track('straight_in'); st.straight = true; try { window.focus(); } catch (e) { /* framed */ } playNow(); }; // focus: inside a site's frame nobody has clicked the game yet
  if (!sidewaysUp()) return start();
  sideways.addEventListener('change', start, { once: true }); // held upright: the match waits for the turn
}
function endPlayNow() { if (!st.quick) return false; Object.assign(BATTLE, st.quick); st.quick = null; return true; }
function startTour() { st.chosen = []; st.tour = { round: 0 }; st.level = TOUR[0]; go('drivers'); }
$('tControls').onclick = () => go('controls');
// the Loyalty Card (card.js): what's stamped, what isn't and how to get it. From the title, or a paused match
const statMode = () => st.story ? 'story' : st.tour ? 'tournament' : st.config.players.length > 1 ? 'multiplayer' : st.quick ? 'play_now' : st.free ? 'free' : 'solo'; // the kind of match, for the play stats
const cardStats = () => ({ stamps: STAMPS.filter(s => hasStamp(s.id)).length, card_pct: completion(inspectorUnlocked()).pct }); // rides along on both Loyalty Card events
const cardData = () => ({ levels: LEVELS, drivers: [...ROSTER.filter(c => c.id !== 'inspector'), INSPECTOR], open: id => id === 'inspector' ? inspectorUnlocked() : PG.driverOpen(id), sealedArt, fresh: game?.stamps?.got.map(s => s.id) || [] });
let cardFrom = 'title', cardBack = null; // which screen it was opened from, and what was picked there
const ended = () => screen === 'results' || (screen === 'card' && cardFrom === 'results'); // the match is over and the world stands still
const openCard = () => {
  cardFrom = screen === 'results' ? 'results' : game ? 'pause' : 'title'; cardBack = focused;
  track('card_open', { from: cardFrom, ...cardStats() }); paintCard($('card'), cardData(), inspectorUnlocked()); go('card');
  if (game) { const row = $('cdList').querySelectorAll('.crow')[LEVELS.indexOf(game.level)]; if (row) { $('cdList').scrollTop = row.previousElementSibling.offsetTop - $('cdList').firstElementChild.offsetTop; setFocus(row.querySelector('.stampc:has(.new)') || row.firstElementChild); } } // this lot's row at the top, on the stamp you just got
};
function closeCard() {
  if (cardFrom !== 'results') { if (game) { show_('pause'); pauseMore($('pList').contains($('pCard'))); } else go('title'); return setFocus($(game ? 'pCard' : 'tCard')); }
  const b = cardBack; $('results').classList.add('kept'); show_('results'); if (b?.offsetParent) setFocus(b); // back on the button they left, so the countdown carries on
}
// the results screen's card and its "New stamp" line open the whole Loyalty Card once the stamping is done (Pat 2026-12-26)
const cardReady = () => screen === 'results' && $('results').classList.contains('ready');
for (const id of ['rCard', 'rStamps']) $(id).addEventListener('click', () => { if (cardReady()) openCard(); });
const cardHint = () => padKind() === 'touch' ? 'Tap to see the whole card' : `<span class="g-y">${G('y')}</span> See the whole card`;
$('tCard').onclick = openCard; $('pCard').onclick = openCard;
$('cBack').onclick = () => go('title');
// Switch 2 Pro Controller: one click the first time (browsers only open USB/Bluetooth from a click), from the title or Controls
const sw2Go = how => { (how === 'bt' ? sw2.connectBle() : sw2.connect()).finally(() => { lastKind = ''; refreshGlyphs(); }); sw2.status ||= 'Connecting…'; };
$('cSw2').onclick = () => sw2Go('usb'); $('cSw2Bt').onclick = () => sw2Go('bt');
$('pRumble').onclick = () => sw2Go('usb');
// playing on Chrome's own view of a Switch 2 pad: buttons work, rumble can't. True while that's costing the player rumble
const noRumble = () => SET.rumble > 0 && !sw2.live && !!input.seats?.some(s => s.pad?.raw);
$('tSw2Usb').onclick = () => sw2Go('usb'); $('tSw2Bt').onclick = () => sw2Go('bt');
// the title's connect line: only where it can work (Chrome/Edge on a computer) and until a Switch 2 pad is live
const SW2_HOW = { usb: 'USB link', bt: 'Bluetooth link', helper: 'helper window' };
function paintSw2Title() {
  const show = !touch.on && (sw2.supported || sw2.btSupported) && !sw2.live && !(input.padName && !/057e|nintendo|switch|pro controller/i.test(input.padName));
  $('sw2Title').style.display = show ? '' : 'none';
  // a Switch 2 pad that was woken earlier (by this game or Steam) shows up in Chrome's own gamepad list: its buttons work
  // with no click, but Chrome can't rumble it. Only the game's own link (one click) can, so say that rather than nothing.
  const raw = !sw2.live && input.pads.some(p => p.raw);
  const ask = raw ? 'Switch 2 buttons work. For rumble, connect it:' : 'Switch 2 Pro Controller?';
  if (paintSw2Title.ask !== ask) $('sw2Ask').textContent = paintSw2Title.ask = ask; // compared with what was put there: the page may show it in another language
  $('tSw2Usb').style.display = sw2.supported ? '' : 'none'; $('tSw2Bt').style.display = sw2.btSupported && !raw ? '' : 'none';
  if (paintSw2Title.status !== sw2.status) $('sw2TStatus').textContent = paintSw2Title.status = sw2.status;
}

// ---------- settings: graphics preset and volumes, kept between visits ----------
// a rough class of graphics chip, for the default preset and the anonymous stats (never the exact model)
const GPU = (() => {
  let s = ''; try { const gl = R.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); s = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || ''); } catch (e) { /* unknown */ }
  return /swiftshader|llvmpipe|software|basic render/i.test(s) ? 'software' : /apple/i.test(s) ? 'apple' : /nvidia|geforce|quadro|rtx|gtx/i.test(s) ? 'nvidia'
    : /intel/i.test(s) ? (/\barc\b/i.test(s) ? 'intel-arc' : 'intel') : /radeon|amd/i.test(s) ? (/radeon\(tm\) graphics|radeon graphics|vega \d+ graphics|radeon \d{3}m\b/i.test(s) ? 'amd-igpu' : 'amd')
    : /adreno/i.test(s) ? 'adreno' : /mali/i.test(s) ? 'mali' : /powervr|img /i.test(s) ? 'powervr' : s ? 'other' : 'unknown';
})();
// laptops with built-in graphics start on Medium (fewer shapes, a 1024 shadow map): on High most of them ran at 20-30 fps
const gfxDefault = touch.on || GPU === 'software' ? 'low' : /^(intel|amd-igpu)$/.test(GPU) ? 'medium' : 'high';
const SET = Object.assign({ gfx: gfxDefault, music: .18, sfx: 1, rumble: 1, tips: true, diff: 'normal', stats: statsDefault() }, (() => { try { return JSON.parse(localStorage.getItem('fryhard.settings')) || {}; } catch (e) { return {}; } })());
// Music starts at 30% of its slider (Pat 2026-12-22; it was 50%). Every visit saves all the settings, so a browser that still has the
// old starting level moves down with it, once; anyone who picked another level keeps theirs
if (!SET.mus30) { if (SET.music === .3) SET.music = .18; SET.mus30 = 1; }
if (SET.gfx === 'high' && !LOWMEM) softShadows(); // before the first shader is built. Phones, Medium and Low never carry the code (picking High later in a visit gets it on the next one)
const GFX = { high: { pr: 2, bloom: true, shadow: 4096, fx: 5200, rich: true }, medium: { pr: 1.25, bloom: true, shadow: 1024, fx: 4000 }, low: { pr: 1, bloom: false, shadow: 0, fx: 2200 } };
setBase(() => ({ gfx: SET.gfx, diff: BATTLE.diff, ui_lang: lang(), input: padKind(), pads: input.pads.filter(Boolean).length }));
function applySettings() {
  const q = GFX[SET.gfx] || GFX.high; setShapeQuality(SET.gfx);
  if (res.preset !== SET.gfx) { res.preset = SET.gfx; res.richFails = 0; }
  const kind = game ? 'play' : 'menu', steps = res.kind === 'play' ? res.rung - startRung() : 0; // how far from where the ladder starts
  res.max = Math.min(devicePixelRatio, q.pr); res.fx = q.fx; res.kind = kind; res.rungs = game ? buildRungs(q) : buildMenuRungs(q); if (!game) { const L = buildRungs(q), b = Math.max(0, L.findIndex(r => !r.rich)); ladders.play = { rungs: L, rung: Math.min(1, b), low: 0, capRung: -1, capUntil: 0, wait: 20000 }; } else ladders.menu = { rungs: buildMenuRungs(q), rung: 0, low: 0, capRung: -1, capUntil: 0, wait: 20000 };
  res.low = Math.min(res.low || 0, res.rungs.length - 1); /* a shorter ladder: a lowest rung that's gone made match_end lose all its numbers */ res.capRung = -1; res.wait = 20000;
  rich.build = !!q.rich && !LOWMEM; // whether the next match's shaders carry the extras at all
  surfaceK.value = SET.gfx === 'low' ? 0 : .42;
  applyRung(game ? startRung() + steps : 0); // a new preset starts one below its top rung; mid-match the ladder keeps its place
  setVolume('music', SET.music); setVolume('sfx', SET.sfx); setVolume('engine', ENGINE_MIX * SET.sfx);
  persist('fryhard.settings', JSON.stringify(SET));
  setStatsEnabled(SET.stats); // anonymous play stats (metrics.js): off means nothing is sent and the install id is forgotten
  // the setting buttons are made once and relabelled after that: rebuilding them used to throw the selection back to
  // the first one (the new button under a resting mouse pointer grabbed focus), so confirm can now cycle one setting
  const pct = v => Math.round(v * 100) + '%', cap = v => v[0].toUpperCase() + v.slice(1);
  const SETS = [['Graphics', 'gfx', ['high', 'medium', 'low'], cap], ['Music', 'music', VOL.music], ['Effects', 'sfx', VOL.sfx], ['Rumble', 'rumble', [1, .5, 0], v => v >= 1 ? 'On' : v > 0 ? 'Light' : 'Off'], ['Tips', 'tips', [true, false], v => v ? 'On' : 'Off'], ['Share stats', 'stats', [true, false], v => v ? 'On' : 'Off'], ['Language', 'lang', Object.keys(LANGS), v => LANGS[v]]];
  document.querySelectorAll('.sets').forEach(row => {
    if (!row.children.length) for (const [label, key, opts] of SETS) {
      if (key === 'lang' && row.closest('#pause')) continue; // the pause menu is full: Language is on the Controls page
      if (!Array.isArray(opts)) { row.appendChild(volSlider(label, key, opts)); continue; } // volumes: a slider (a streamer asked: 50% or 100% was no choice)
      const b = document.createElement('button'); b.dataset.nav = ''; b.dataset.set = key;
      b.onclick = () => { const i = opts.indexOf(key === 'lang' ? lang() : SET[key]); SET[key] = opts[(i + 1) % opts.length]; if (key === 'lang') setLang(SET.lang); applySettings(); if (key === 'rumble') { rumble.level = SET.rumble; rumble.test(); } };
      row.appendChild(b);
    }
    for (const b of [...row.children]) { const def = SETS.find(x => x[1] === b.dataset.set); if (!def) { b.remove(); continue; } const [label, key, opts, show] = def; if (!Array.isArray(opts)) paintVol(b); else b.textContent = `${label}: ${show(key === 'lang' ? SET.lang || lang() : SET[key])}`; }
  });
}
// Volume sliders: drag or click the track, or left/right on a pad or the arrow keys (5% a step). Stored as the gain
// itself (music tops out at .6, effects at 1) so older saves keep their level; shown as 0-100% of the slider.
const VOL = { music: { max: .6 }, sfx: { max: 1 } };
function volSet(key, v) {
  SET[key] = Math.round(Math.max(0, Math.min(1, v)) * 20) / 20 * VOL[key].max;
  if (key === 'music') setVolume('music', SET.music); else { setVolume('sfx', SET.sfx); setVolume('engine', ENGINE_MIX * SET.sfx); }
  persist('fryhard.settings', JSON.stringify(SET));
  document.querySelectorAll(`.vslider[data-set="${key}"]`).forEach(paintVol);
}
function paintVol(el) { const k = el.dataset.set, f = Math.min(1, (SET[k] || 0) / VOL[k].max); el.querySelector('i').style.width = (f * 100).toFixed(1) + '%'; el.querySelector('b').textContent = Math.round(f * 100) + '%'; el.setAttribute('aria-valuenow', Math.round(f * 100)); }
function volSlider(label, key) {
  const el = document.createElement('div'); el.className = 'vslider'; el.dataset.nav = ''; el.dataset.set = key; el.tabIndex = 0;
  el.setAttribute('role', 'slider'); el.setAttribute('aria-label', label); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100);
  el.innerHTML = `<span>${label}</span><div class="track"><i></i></div><b></b>`;
  const tr = el.querySelector('.track'), at = e => { const r = tr.getBoundingClientRect(); volSet(key, (e.clientX - r.left) / r.width); };
  el.addEventListener('pointerdown', e => { e.preventDefault(); setFocus(el); const r = tr.getBoundingClientRect(); if (e.clientX < r.left - 12 || e.clientX > r.right + 12) return; try { el.setPointerCapture(e.pointerId); } catch (x) { /* synthetic */ } at(e); }); // the label only focuses it // the whole bar is the grab area
  el.addEventListener('pointermove', e => { if (el.hasPointerCapture?.(e.pointerId)) at(e); });
  el.addEventListener('pointerup', () => { if (key === 'sfx') sfx.click(); });
  el.step = d => { volSet(key, (SET[key] || 0) / VOL[key].max + d * .05); if (key === 'sfx') sfx.click(); };
  el.onclick = e => { if (e.detail === 0) el.step(2); }; // Enter / pad confirm (a mouse click already set it) // confirm on a pad / Enter: +10% (wraps nothing: hold right to go up)
  paintVol(el); return el;
}
function go(id) {
  if (id === 'loadout' && st.free) { st.picks = []; startMatch(); return; } // Free drive: no weapons to pick
  sfx.click(); show_(id);
  const who = st.players > 1 ? `Player ${st.chosen.length + 1} of ${st.players} · ` : '';
  $('dStep').textContent = who + (st.tour ? `Tournament · ${TOUR.length} lots, one driver, no take-backs` : 'Step 2 of 3 · every driver brings their own truck');
  $('loStep').textContent = who + (st.tour ? 'Tournament' : 'Step 3 of 3'); if (id === 'drivers') { paintRoster(); if (!PG.driverOpen(ROSTER[st.driver].id)) st.driver = 0; pickDriver(st.driver, true); } if (id === 'loadout') { buildLoadoutScreen(); setFocus(focusDefault.loadout()); } if (id === 'levels') paintLots(); if (id === 'battle') renderBattle(); if (id === 'mode') renderMode(); if (id === 'story') { renderStory(); setFocus(focusDefault.story()); } paintBack(id); }

// ---------- level select ----------
// Three rows of four. The bottom row starts sealed (PG.LOCKED_LOTS): a blacked-out postcard with a question mark
// and what opens it, like the sealed drivers. lotOpen() is false for a lot under construction too.
const lotOpen = i => LEVELS[i].ready && PG.lotOpen(LEVELS[i].id);
LEVELS.forEach((L, i) => {
  const b = document.createElement('button'); b.className = 'postcard'; b.dataset.nav = '';
  const c = document.createElement('canvas'); c.width = 600; c.height = 400; b.append(c);
  b.insertAdjacentHTML('beforeend', `<h3></h3><p></p>`);
  b.onclick = () => { if (!lotOpen(i)) { sfx.horn(); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: '' }], { duration: 220 }); return; } PG.seeLot(L.id); st.level = i; go('drivers'); };
  $('levelCards').append(b); L.canvas = c; L.card = b;
});
// a sealed postcard: the real picture under a near-black wash (a hint of what's there) and one big question mark
function sealedArt(g, w, h, L) {
  L.art(g, w, h); g.save();
  g.fillStyle = 'rgba(14,9,16,.95)'; g.fillRect(0, 0, w, h);
  const r = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * .6); r.addColorStop(0, 'rgba(255,201,40,.16)'); r.addColorStop(1, 'rgba(255,201,40,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h);
  g.font = `400 ${h * .62}px Bungee, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 16; g.strokeStyle = '#3a1a10'; g.strokeText('?', w / 2, h * .54); g.fillStyle = '#ffc928'; g.fillText('?', w / 2, h * .54);
  g.restore();
}
function paintLots() {
  LEVELS.forEach((L, i) => {
    const open = lotOpen(i), b = L.card, soon = !L.ready, key = open ? 'open' : 'sealed';
    b.classList.toggle('sealed', !open && !soon); b.classList.toggle('locked', soon);
    b.setAttribute('aria-label', open ? `${L.name}, ${L.place}` : soon ? `${L.name}, coming soon` : `Sealed lot: ${PG.lotHint(L.id)}`);
    b.querySelector('h3').textContent = open || soon ? L.place : '? ? ?';
    const p = b.querySelector('p'); p.className = open || soon ? '' : 'need'; p.textContent = open || soon ? L.blurb : PG.lotHint(L.id);
    b.querySelector('.new')?.remove(); if (open && PG.lotIsNew(L.id)) b.insertAdjacentHTML('beforeend', '<i class="new">NEW</i>');
    if (L.painted !== key && L.canvas) { const g = L.canvas.getContext('2d'); open || soon ? L.art(g, 600, 400) : sealedArt(g, 600, 400, L); L.painted = key; }
  });
}
const paintPostcards = () => { LEVELS.forEach(L => (L.painted = null)); paintLots(); };
onLang(() => { applySettings(); if (court) paintPostcards(); }); // court = past the boot's own painting

// ---------- driver select ----------
const CHILI = on => `<svg class="chili${on ? '' : ' off'}" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7c3-1 9 0 12 6 2 5-1 9-4 8-4-1-4-6-6-8S3 9 7 7z" fill="#d8352a"/><path d="M7 7c-1-2 0-4 2-5" stroke="#2e8b3a" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>`;
const rosterButton = (c, i) => { const b = document.createElement('button'); b.style.setProperty('--c', c.color); b.dataset.nav = ''; b.onclick = () => pickDriver(i); paintRosterButton(b, c); return b; };
// sealed drivers show as ??? with what opens them; freshly opened ones wear a NEW tag until you look at them
function paintRosterButton(b, c) { const open = PG.driverOpen(c.id); b.classList.toggle('sealed', !open); b.innerHTML = open ? c.truck + (PG.driverIsNew(c.id) ? '<i class="new">NEW</i>' : '') + (c.id in PG.KITS ? `<small class="lv">Lv ${PG.driverLevel(c.id)}</small>` : '') : `???<small>${PG.unlockShort(c.id)}</small>`; }
// the regulars first, then the unlockables (sealed or earned) in unlock order, the Inspector last; buttons keep their
// DOM index = roster index, CSS order puts them in place
const UNLOCKABLE = [...PG.HIDDEN.map(h => h.id), 'inspector'];
const rosterOrder = () => ROSTER.map((c, i) => i).sort((a, b) => UNLOCKABLE.indexOf(ROSTER[a].id) - UNLOCKABLE.indexOf(ROSTER[b].id) || a - b);
const stepDriver = d => { const o = rosterOrder(), k = o.indexOf(st.driver); pickDriver(o[(k + d + o.length) % o.length]); };
const paintRoster = () => { const o = rosterOrder(); [...$('rosterBar').children].forEach((b, k) => { if (b.id === 'rosterLocked') { b.style.order = 999; return; } if (!ROSTER[k]) return; paintRosterButton(b, ROSTER[k]); b.style.order = o.indexOf(k); }); };
ROSTER.forEach((c, i) => $('rosterBar').append(rosterButton(c, i)));
// still locked: a sealed envelope where he'll be
if (!inspectorUnlocked()) { const b = document.createElement('button'); b.className = 'locked'; b.id = 'rosterLocked'; b.dataset.nav = ''; b.innerHTML = '???<small>win a Tournament or finish every story</small>'; b.onclick = () => { sfx.horn(); b.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: '' }], { duration: 220 }); }; $('rosterBar').append(b); }
function unlockInspector() {
  if (inspectorUnlocked()) return false;
  ROSTER.push(INSPECTOR); const m = paintCached(INSPECTOR.build, () => INSPECTOR.build({ spots: false })); parkModel(m); show.add(m.root); showTrucks.push({ c: INSPECTOR, m, mounts: [] });
  $('rosterLocked')?.remove(); $('rosterBar').append(rosterButton(INSPECTOR, ROSTER.length - 1)); return true;
}
$('dPrev').onclick = () => stepDriver(-1); $('dNext').onclick = () => stepDriver(1);
$('dGo').onclick = () => {
  if (!PG.driverOpen(ROSTER[st.driver].id) || st.chosen.some(c => c.driver === st.driver)) { sfx.horn(); $('permit').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: '' }], { duration: 220 }); return; } // somebody already called that truck
  if (BATTLE.weapons === 'ram') { st.picks = []; return startMatch(); } // ramming only: nothing to bolt on
  st.picks = defaultPicks(ROSTER[st.driver].id); go('loadout');
};
const allowedWeapon = id => BATTLE.weapons !== 'power' || POWER_WEAPONS.includes(id);
// up/down in the roster: the button in the next row whose centre is nearest, by where they actually sit on screen
function rosterRow(dir) {
  const btns = [...$('rosterBar').children].slice(0, ROSTER.length), cur = btns[st.driver]?.getBoundingClientRect(); if (!cur) return;
  const cx = cur.left + cur.width / 2, rows = [...new Set(btns.map(b => Math.round(b.getBoundingClientRect().top)))].sort((a, b) => a - b);
  const ri = rows.indexOf(Math.round(cur.top)), want = rows[ri + dir]; if (want === undefined) return;
  let best = -1, bd = 1e9; btns.forEach((b, i) => { const r = b.getBoundingClientRect(); if (Math.round(r.top) !== want) return; const d = Math.abs(r.left + r.width / 2 - cx); if (d < bd) { bd = d; best = i; } });
  if (best >= 0) pickDriver(best);
}
function pickDriver(i, quiet) {
  st.driver = (i + ROSTER.length) % ROSTER.length; const c = ROSTER[st.driver];
  if (!quiet) sfx.click();
  [...$('rosterBar').children].forEach((b, k) => { b.classList.toggle('sel', k === st.driver); if (k === st.driver && screen === 'drivers') setFocus(b); b.classList.toggle('champ', !!ROSTER[k] && champs.has(ROSTER[k].id)); });
  const permitNo = String(4170 + st.driver * 313).padStart(5, '0');
  if (!PG.driverOpen(c.id)) { // sealed: blacked-out photo, no truck on the turntable
    $('permit').innerHTML = `<div class="hd"><span>COUNTY MOBILE FOOD VENDOR PERMIT</span><span>No. ${permitNo}</span></div>
      <img class="photo sealed" alt="" src="${portraitURL(c.id)}"><span class="approved sealed">Sealed</span>
      <h2>???</h2><p class="who">Operator: [redacted]</p>
      <p class="bio">This permit is under review by the County. The application came in a greasy envelope with no return address and a coupon for a free side.</p>
      <div class="sig">To open this file: <b>${PG.unlockHint(c.id)}</b></div>`;
    for (const s of showTrucks) s.m.root.visible = false; const s = showTrucks[st.driver]; s.m.root.visible = true; silhouette(s.m.root, true); clearMounts(s); $('dGo').disabled = true; return;
  }
  $('dGo').disabled = false; silhouette(showTrucks[st.driver].m.root, false); PG.seeDriver(c.id); const rb = $('rosterBar').children[st.driver]; if (rb) paintRosterButton(rb, c);
  const lv = c.id in PG.KITS ? PG.driverLevel(c.id) : 0;
  $('permit').innerHTML = `<div class="hd"><span>COUNTY MOBILE FOOD VENDOR PERMIT</span><span>No. ${permitNo}</span></div>
    <img class="photo" alt="" src="${portraitURL(c.id)}"><span class="approved">Approved-ish</span>
    <h2 style="color:${c.color === '#f7a8c4' ? '#c43a6c' : c.color === '#2bb3a8' ? '#1a8078' : c.color}">${c.truck}</h2><p class="who">Operator: ${c.driver}</p>${lv ? `<p class="rank">Lv ${lv} · ${PG.titleFor(lv)}</p>` : ''}
    <p class="bio">${c.bio}</p>
    <dl><dt>Speed</dt><dd>${[1, 2, 3, 4, 5].map(n => CHILI(n <= c.stats.speed)).join('')}</dd><dt>Armor</dt><dd>${[1, 2, 3, 4, 5].map(n => CHILI(n <= c.stats.armor)).join('')}</dd><dt>Handling</dt><dd>${[1, 2, 3, 4, 5].map(n => CHILI(n <= c.stats.handling)).join('')}</dd></dl>
    <div class="sig">Special: <b>${c.sig.name}</b><br>${c.sig.blurb}</div>
    <ul class="menu">${c.menu.map(([n, p]) => `<li>${n}<span></span>${p}</li>`).join('')}</ul>`;
  for (const s of showTrucks) s.m.root.visible = s.c === c;
  showLights.rim.color.set(c.color);
  const s = showTrucks[st.driver]; s.m.root.position.set(0, s.m.lift + .2, 0); s.m.root.rotation.set(0, turntable.rotation.y, 0);
  clearMounts(s);
}

// a sealed driver's truck sits on the turntable as a black shape under the lights
const SIL = new THREE.MeshBasicMaterial({ color: 0x050407 });
function silhouette(root, on) { root.traverse(o => { if (!o.isMesh) return; if (on && !o.userData.silMat) { o.userData.silMat = o.material; o.material = SIL; } else if (!on && o.userData.silMat) { o.material = o.userData.silMat; delete o.userData.silMat; } }); }
// ---------- loadout: one To Go and one Dine In from the driver's own kit; the rest wait in mystery boxes ----------
// slotChoices(id): per slot, each kit weapon with open (unlocked), ok (pickable now) and loan (Big guns only lends a locked
// one when the driver has nothing allowed unlocked in that slot yet)
function slotChoices(id) {
  return PG.kitOf(id).map(list => {
    const opts = list.map(w => ({ id: w, w: weaponById(w), open: PG.weaponOpen(id, w), at: PG.opensAt(id, w), allowed: allowedWeapon(w) }));
    const any = opts.some(o => o.open && o.allowed);
    opts.forEach(o => { o.loan = !any && !o.open && o.allowed; o.ok = o.allowed && (o.open || o.loan); });
    return opts;
  });
}
function defaultPicks(id) { const saved = st.picksFor?.[id] || []; return slotChoices(id).map((l, s) => (l.find(o => o.ok && o.id === saved[s]) || l.find(o => o.ok))?.id).filter(Boolean); }
const shake = el => el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: '' }], { duration: 220 });
$('lGo').onclick = () => startMatch();
function buildLoadoutScreen() {
  const c = ROSTER[st.driver], id = c.id, lv = PG.driverLevel(id), T = $('tickets'), keys = [GLYPH.fire1[padKind()], GLYPH.fire2[padKind()]];
  T.innerHTML = ''; st.picks = st.picks.length === 2 ? st.picks : defaultPicks(id);
  slotChoices(id).forEach((list, s) => {
    T.insertAdjacentHTML('beforeend', `<div class="cat"><b>${PG.SLOTS[s].name}</b>${s ? 'bolted on, or left behind for them' : 'anything that leaves the truck'} · ${keys[s]}</div>`);
    list.forEach(o => {
      const b = document.createElement('button'); b.dataset.nav = ''; b.dataset.w = o.id; b.dataset.at = o.at;
      if (!o.open && !o.loan) {
        b.className = 'ticket mystery'; b.innerHTML = `<span class="box"><i>?</i></span><b>? ? ?</b>Lv ${o.at}`;
        b.onclick = () => { sfx.horn(); shake(b); };
      } else {
        const w = o.w; b.className = 'ticket' + (o.ok ? '' : ' off'); b.disabled = !o.ok;
        b.innerHTML = `<span class="kind">${w.kind === 'ammo' ? `AMMO ×${w.start}` : 'METER'} · ${w.where.toUpperCase()}</span><b>${w.name}</b>${first(w.blurb)}${o.loan ? '<i class="new loan">ON LOAN</i>' : PG.weaponIsNew(id, o.id) ? '<i class="new">NEW</i>' : ''}`;
        b.onclick = () => togglePick(o.id);
      }
      T.append(b);
    });
  });
  const next = PG.ptsForLevel(lv + 1) - PG.driverPts(id);
  $('loWho').textContent = `${c.truck} · Lv ${lv} ${PG.titleFor(lv)} · ${next.toLocaleString()} points to level ${lv + 1}`;
  renderPicks(); remount(null);
}
function togglePick(id) {
  const s = PG.CATEGORY[id] === 'dinein' ? 1 : 0, cid = ROSTER[st.driver].id, o = slotChoices(cid)[s].find(x => x.id === id);
  if (!o?.ok) return;
  if (st.picks[s] !== id) { st.picks[s] = id; sfx.clank(); remount(id); } else sfx.click(); // a slot is never left empty
  if (PG.weaponIsNew(cid, id)) { PG.seeWeapon(cid, id); $('tickets').querySelector(`[data-w="${id}"] .new`)?.remove(); }
  (st.picksFor ??= {})[cid] = [...st.picks]; renderPicks();
}
function surprise() { const pick = a => a[Math.floor(Math.random() * a.length)]; st.picks = slotChoices(ROSTER[st.driver].id).map(l => pick(l.filter(o => o.ok)).id); sfx.clank(); remount(st.picks[1], st.picks[0]); renderPicks(); }
function renderPicks() {
  const keys = [GLYPH.fire1[padKind()], GLYPH.fire2[padKind()]];
  [0, 1].forEach(k => { const w = weaponById(st.picks[k]); const el = $('slot' + k); el.classList.toggle('full', !!w); el.innerHTML = `<small>${PG.SLOTS[k].name.toUpperCase()} · FIRE WITH ${keys[k]}</small>${w ? `<b>${w.name}</b>` : '<span style="opacity:.6">empty: pick a ticket</span>'}`; });
  $('tickets').querySelectorAll('.ticket').forEach(b => { const k = st.picks.indexOf(b.dataset.w); b.classList.toggle('picked', k >= 0); b.querySelector('.pin')?.remove(); if (k >= 0) b.insertAdjacentHTML('beforeend', `<span class="pin">SLOT ${k + 1}</span>`); });
  $('lGo').disabled = st.picks.length < 2;
}
function clearMounts(s) { for (const g of s.mounts) g?.parent?.remove(g); s.mounts = []; }
let drops = [];
function remount(...fresh) {
  const s = showTrucks[st.driver]; clearMounts(s);
  s.mounts = mountWeapons(s.m, st.picks, s.m.mounts);
  s.mounts.forEach((g, i) => { if (!g) return; g.traverse(o => { if (o.isMesh) o.castShadow = true; }); if (fresh.includes(st.picks[i])) { const y = g.position.y; g.position.y += 3.2; drops.push({ g, y, v: 0, bounced: 0 }); } });
}
function tickDrops(dt) { // weapons drop onto the roof, bounce, and clank
  for (let i = drops.length - 1; i >= 0; i--) { const d = drops[i]; d.v -= 30 * dt; d.g.position.y += d.v * dt;
    if (d.g.position.y <= d.y) { d.g.position.y = d.y; if (d.bounced++ < 2 && d.v < -2) { d.v = -d.v * .3; sfx.clank(); } else drops.splice(i, 1); } }
}

// ---------- the match ----------
function startMatch(seats) {
  if (loadCover.pending) return; // a second press while the cover is going up
  if (!seats) {
    if (BATTLE.weapons !== 'ram' && st.picks.length < 2) return;
    // split screen: each player goes through the driver and weapon screens in turn
    if (st.chosen.length < st.players - 1) {
      st.chosen.push({ driver: st.driver, picks: [...st.picks] });
      let d = st.driver; do d = (d + 1) % ROSTER.length; while (st.chosen.some(c => c.driver === d) || !PG.driverOpen(ROSTER[d].id)); st.driver = d; go('drivers'); return;
    }
    seats = [...st.chosen, { driver: st.driver, picks: [...st.picks] }].slice(0, st.players); st.chosen = [];
  }
  st.seats = seats; // a tournament's next round and rematches reuse them
  unlockAudio(); sfx.orderIn();
  const humans = seats.map(x => ROSTER[x.driver]), bossRound = st.tour && st.tour.round === TOUR.length - 1;
  const starter = !st.tour && starterOn(); // checked before st.players can change: rematches rebuild from st.config
  const nRivals = Math.min(starter ? 3 : 99, Math.max(1, BATTLE.rivals - (bossRound ? 1 : 0)));
  const stop = storyStop(), others = stop ? storyRivals(stop, humans[0]) : ROSTER.filter(c => !humans.includes(c) && !(bossRound && c.id === 'inspector')).sort(() => Math.random() - .5).slice(0, nRivals);
  if (bossRound) others.push(BOSS); // the final: the Health Inspector shows up
  const pool = WEAPONS.filter(w => allowedWeapon(w.id));
  const randomLoadout = () => { const roof = pool.filter(w => w.where === 'roof' && (w.kind === 'ammo' || BATTLE.weapons === 'power')), other = pool.filter(w => w.where !== 'roof'); return [roof[Math.floor(Math.random() * roof.length)].id, other[Math.floor(Math.random() * other.length)].id]; };
  st.config = { level: LEVELS[st.level], players: seats.map((x, i) => ({ char: humans[i], loadoutIds: x.picks.filter(allowedWeapon) })), rivals: others.map(c => ({ char: c, loadoutIds: randomLoadout() })),
    skillBoost: stop ? heatOf(st.story.id, st.story.tries).skill + st.story.stop * .015 + ({ easy: -.08, normal: 0, hard: .15 }[BATTLE.diff] || 0) : starter ? -.18 : (st.tour ? -.08 + st.tour.round * .045 : 0) + ({ easy: -.18, normal: 0, hard: .15 }[BATTLE.diff] || 0) }; // the tournament starts gentle and ends mean
  newGame();
}
// what player k's guns are lined up on, and where a lobbed weapon (meatball, popper) would come down
const sights = k => { const f = game.players[k], aim = game.aimOf(f); return { aim, land: f?.loadout?.landing(aim) }; };
// textures seen at a glancing angle (road lines, signs, ground) stay crisp instead of breaking into dots
const MAXANI = R.capabilities.getMaxAnisotropy();
// a truck's own materials can carry stuck-on food (goo.js): marked before surface.js builds their shader. Not the wheels: they turn, the stains wouldn't
function gooReady(t) { if (game.goo) t.m.root.traverse(o => { if (o.isMesh && !o.userData.outline) for (const m of [].concat(o.material)) if (!m.userData.wear) m.userData.goo = true; }); }
const tearable = roots => { if (closeUps()) dressTruck(roots, game.paintEnv); else if (SET.gfx !== 'low' && !LOWMEM) dressTruck(roots, null, true); }; // sheet metal that shows its folds and tears: everything on High, the plain part on Medium
const closeUps = () => GFX[SET.gfx]?.rich && !LOWMEM; // reflections in truck paint, bare metal (paint.js): High only
const truckRoots = t => [t.m.root, ...t.m.wheels.map(w => w.group)];
function sharpen(scene) {
  const seen = new Set();
  scene.traverse(o => { if (o.userData.backdrop) return; // the far scenery (levels/backdrop.js) is priced for the distance: no wear, no anisotropy
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    // every solid lit surface takes shadows (props, walls and trucks used to ignore them, so shade only ever
    // landed on the ground) and gets a bit of surface wear
    if (o.isMesh && !o.userData.outline && ms.length && ms.every(m => m.type !== 'MeshBasicMaterial' && !m.transparent && m.type !== 'ShaderMaterial')) o.receiveShadow = true;
    for (const m of ms) {
      if (surfaceK.value > 0) wear(m);
      for (const k of ['map', 'emissiveMap', 'alphaMap']) { const t = m[k]; if (t && !seen.has(t)) { seen.add(t); if (t.anisotropy < MAXANI) { t.anisotropy = Math.min(16, MAXANI); t.needsUpdate = true; } } }
    } });
}
// Everything the renderer drew for a match is freed with it. Plenty of things leave the scene before the match ends
// (wrecks towed away, parts knocked off, broken props, debris, decals), and game.dispose() only reaches what is still
// in it: each match left ~250 geometries and ~50 textures on the GPU, and a long fight piled up ~2,000 more (every
// respawn's old truck: doors, flaps, licence plates, each with its own canvas texture). Each draw stamps its geometry
// and material; sweepDrawn() frees what has left the scene and not been drawn for a while, freeDrawn() the rest.
sortByProgram(R);
const drawn = { scene: null, geo: new Map(), mat: new Map(), now: 0, next: 0 };
{ const rbd = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (cam, scene, geo, mat, obj, grp) => {
    if (drawn.scene && (scene === drawn.scene || (scene === null && obj.parent))) { drawn.geo.set(geo, drawn.now); if (scene) drawn.mat.set(mat, drawn.now); }
    if (obj._multiDrawCount === 0 && obj.isBatchedMesh) return; // a batch with nothing in view: three would still set everything up to draw nothing
    return rbd(cam, scene, geo, mat, obj, grp);
  }; }
function texturesOf(m, out) {
  for (const k in m) { const v = m[k]; if (v?.isTexture) out.add(v); }
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v?.isTexture) out.add(v); else if (Array.isArray(v)) for (const x of v) if (x?.isTexture) out.add(x); }
  return out;
}
function freeMaterials(mats, liveTex) {
  const tex = new Set(); for (const m of mats) texturesOf(m, tex);
  for (const t of tex) if (t !== envTex && !t.isRenderTargetTexture && !liveTex?.has(t)) t.dispose();
  for (const m of mats) m.dispose();
}
function sweepDrawn() {
  const S = drawn.scene; if (!S) return; const old = drawn.now - 10000; // unseen for 10 s
  const geo = new Set(), mat = new Set(), tex = new Set(), keep = x => { if (x?.isBufferGeometry) geo.add(x); else if (x?.isMaterial) mat.add(x); };
  S.traverse(o => { keep(o.geometry); const m = o.material; if (Array.isArray(m)) m.forEach(keep); else keep(m); for (const k in o.userData) keep(o.userData[k]); });
  for (const e of S.userData.lodList || []) { keep(e.near); keep(e.far); } // LOD swaps geometry in place: the idle copy isn't in the tree
  const deadG = [], deadM = [];
  for (const [g, f] of drawn.geo) if (f < old && !geo.has(g)) deadG.push(g);
  for (const [m, f] of drawn.mat) if (f < old && !mat.has(m)) deadM.push(m);
  if (!deadG.length && !deadM.length) return;
  for (const m of mat) texturesOf(m, tex);
  freeMaterials(deadM, tex); for (const m of deadM) drawn.mat.delete(m);
  for (const g of deadG) { g.dispose(); drawn.geo.delete(g); }
  sweepDrawn.freed = (sweepDrawn.freed || 0) + deadG.length + deadM.length; crumbLog(`swept ${deadG.length}g ${deadM.length}m`);
}
function freeDrawn() {
  freeMaterials([...drawn.mat.keys()]); for (const g of drawn.geo.keys()) g.dispose();
  drawn.geo.clear(); drawn.mat.clear(); drawn.scene = null;
}
// The garage and the court (every driver's truck, the menus' own textures, their shadow maps) used to stay on the graphics card
// through a match, ~200 MB for something nobody can see. Their copies there are let go once the match is built; three
// uploads them again the next time the menus draw. Only what the match itself doesn't use. (First done for phones, then
// everywhere: running out of graphics memory is what throws a computer back to the title.)
function releaseMenus() {
  if (!game) return; trucksIn = ''; // (whichever comes back next sets itself up again)
  const used = new Set(); game.S.traverse(o => { if (o.geometry) used.add(o.geometry); for (const m of [].concat(o.material || [])) { used.add(m); texturesOf(m, used); } });
  const geo = new Set(), tex = new Set();
  for (const S of [show, court?.scene]) S?.traverse(o => { if (o.geometry && !used.has(o.geometry)) geo.add(o.geometry); for (const m of [].concat(o.material || [])) if (!used.has(m)) texturesOf(m, tex); });
  for (const t of tex) if (t !== envTex && !t.isRenderTargetTexture && !used.has(t)) t.dispose();
  for (const g of geo) g.dispose();
  for (const S of [show, court?.scene]) S?.traverse(o => { if (o.isLight && o.shadow?.map) { o.shadow.map.dispose(); o.shadow.map = null; } });
}
// pictures that are drawn from a sheet (sheets.js) by every piece that wears them: no need to have them on the graphics card twice
function onSheets(g) {
  const laid = new Set(), alone = new Set();
  g.S.traverse(o => { if (!o.isMesh || o.isBatchedMesh || o.userData.lodProxy) return; /* shadow stand-ins never look at the picture */ const h = g.truckBatch?.hosts.get(o) || g.propBatch?.hosts.get(o);
    [].concat(o.material || []).forEach(m => { const e = h && h.ents.find(x => x.w.m === m), to = e?.B?.mat.map?.isDataArrayTexture ? laid : alone; for (const k of ['map', 'bumpMap', 'emissiveMap']) if (m[k]) to.add(m[k]); }); });
  for (const t of alone) laid.delete(t); return laid;
}
function batchTick(dt) { const T = game.truckBatch, P = game.propBatch; T?.tick(dt); P?.tick(dt); batchStats.hosts = (T?.hosts.size || 0) + (P?.hosts.size || 0); batchStats.batches = (T?.batches.size || 0) + (P?.batches.size || 0); }
// (rAction and the story button's handler were made inside results(), so they hold on to the match that card was for: left
// alone, every match stayed in memory while the next one was built, and phones ran out right there)
function endGame() { if (!game) return; cabReset(); try { game.truckBatch?.dispose(); game.propBatch?.dispose(); game.shadowBatch?.dispose(); } catch (e) { console.warn('batch', e); } try { game.dispose(); } catch (e) { console.warn('dispose', e); } try { freeDrawn(); } catch (e) { console.warn('free', e); } rps.forEach(r => { r.scene = show; }); forgetShapes(); memo.clear(); rAction = { again: () => newGame(), menu: () => quit() }; $('rStory').onclick = null; nextGo = null; game = null; window.__fh.game = null; } // the split-screen passes held the old scene
// what the game was doing, for the crash note (metrics.js crumb): which lot, how far in, on what settings
const crumbOf = (stage, c = st.config) => ({ stage, level: c?.level?.id, gfx: SET.gfx, storm: !!game?.storm, rung: res.rung, lowmem: LOWMEM, dpr: Math.round(devicePixelRatio * 100) / 100, secs: game ? Math.round(game.time) : 0, rivals: c?.rivals?.length,
  tex: R.info.memory.textures, geo: R.info.memory.geometries, prog: R.info.programs?.length, ms: Math.round(perf.upd + perf.ren), pr: res.pr, draws: perf.calls,
  parts: game?.fx?.parts?.length, loose: game?.debris?.length, live: audioLoad(), slow: Math.round(perf.gap || 0) }); // puffs in the air, scrap, sounds playing, the longest frame (ms) lately
// The match load: building a level holds the page for seconds and its shaders take up to 10 s more, which used to be a
// frozen menu and then a black screen with only the lot's name on it. Now a card with a bar goes up first, one painted
// frame before the build starts. The bar moves by CSS transform, which the browser keeps animating while the build
// holds the page; during the shader wait it follows how many programs are ready. frame() takes it down after the first
// frame of the match has been drawn.
const loadCover = { on: false, pending: false,
  to(p, ms) { for (const [q, f] of [['.fill', p - 100], ['.rig', p]]) { const e = $('mload').querySelector(q); e.style.transitionDuration = ms + 'ms'; e.style.transform = `translateX(${f}%)`; } },
  text(place, name, blurb, html) { $('mlPlace').textContent = place; $('mlName').textContent = name; if (html) $('mlBlurb').innerHTML = html; else $('mlBlurb').textContent = blurb; },
  show() {
    const el = $('mload'), L = st.config.level; clearTimeout(this.timer); this.at = performance.now(); this.on = this.pending = true; this.ready = 0;
    const o = storyStop(); this.text(o ? `${storyOf(st.story.id).name} · Stop ${st.story.stop + 1} of ${storyOf(st.story.id).stops.length}` : L.place || '', L.name, L.blurb || '', o && `<q>${o.line}</q><span class="job">${storyJob(o)}</span>`); el.classList.toggle('story', !!o); el.classList.remove('out'); el.hidden = false;
    this.to(0, 0); void el.offsetWidth; this.to(55, 5000);
  },
  tick() { // every frame, after the draw
    if (!this.on || this.pending) return;
    if (game && intro?.wait) { const ps = R.info.programs || [], k = Math.max(ps.length ? ps.filter(p => p.isReady()).length / ps.length : 1, Math.min(.9, (performance.now() - this.built) / 11000)); /* never parked: the wait gives up at 10 s */ if (k > this.ready + .02) { this.ready = k; this.to(55 + 40 * k, 500); } return; }
    this.hide();
  },
  hide() { this.on = false; this.to(100, 200); $('mload').classList.add('out'); this.timer = setTimeout(() => { $('mload').hidden = true; }, 400); } };
const songOf = () => LEVELS[st.level]?.song || LEVELS[st.level]?.id || 'railyard';
// Browsers keep a page silent until a click, tap or key (a controller doesn't always count), and phones take the sound away
// after a call or a trip to another app. The game asks for one, instead of just being quiet.
function soundAsk() {
  const now = performance.now(), off = audioBlocked() && (SET.music > 0 || SET.sfx > 0); if (!off) soundAsk.t = now;
  const on = off && now - (soundAsk.t ??= now) > 1500; if (on === !!soundAsk.on) return; soundAsk.on = on;
  const el = $('soundAsk'); el.textContent = touch.on ? 'Tap for sound' : 'Click or press a key for sound'; el.hidden = !on;
}
function newGame() {
  if (loadCover.pending) return; loadCover.show(); music.warm(songOf()); let ran = false;
  // a phone can't hold two matches: the old one goes first, then a moment with nothing drawn, so the browser really gives
  // the memory back before the next one asks for it
  const build = () => { if (ran) return; ran = true; if (LOWMEM && game) { clearMatch(); loadCover.clearing = true; setTimeout(raise, 400); } else raise(); };
  const raise = () => { loadCover.pending = loadCover.clearing = false; try { buildMatch(); loadCover.built = performance.now(); } catch (e) { loadCover.hide(); throw e; } };
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(build, 0))); setTimeout(build, 250); // a hidden tab has no frames
}
function clearMatch() {
  crumb(crumbOf('end_last'), true);
  st.prevStats = inMatch() ? fightStats(game) : null; // a restart mid-match: matchStart below reports the old one as abandoned
  endGame();
}
const ownRivals = () => !!(st.quick || st.story); // the game picked how many rivals, not the player
function buildMatch() {
  if (game || !LOWMEM) clearMatch();
  ladder('play');
  const c = st.config; crumb(crumbOf('build', c), true);
  const rules = matchRules(BATTLE); // rolled fresh each match, so a randomized forecast changes on a rematch
  if (st.free) { rules.free = true; rules.storm = BATTLE.weather === 'storm'; }
  else if (st.story) storyRules(rules, storyStop(), c.level);
  else if (starterOn()) starterRules(rules, c.level);
  else if (!st.tour && c.players.length === 1 && BATTLE.diff !== 'hard') fairRules(rules);
  // a phone known to struggle: three rivals and fewer extras (lighter.js). The named ones come first in a story's list; a Hotline stop has few enough and needs its callers
  if (light.begin(c.players.length === 1 && !st.free) && ownRivals() && !rules.story?.dish) c.rivals = c.rivals.slice(0, LIGHT_RIVALS);
  game = new Game({ level: c.level, players: c.players, rivals: c.rivals, camera: gameCam, skillBoost: c.skillBoost || 0, rules }); game.light = light.on; drawn.scene = game.S; pops.reset();
  { const me = game; game.stamps = new StampWatch(game, (s, f) => { track('stamp', { stamp: s.id, level: s.lot, mode: statMode(), ...cardStats() }); pops.earned(s.name, iconImage(s.id, '#ffd23a', '#140d18'), f.human - 1); me.after(.05, () => { sfx.stamp(2); sfx.pickup('foil'); }); rumble.hit(f.human - 1, .4, .6, 160, 1); }); } coach = new Coach(SET.tips !== false && !st.free && !(st.story && !rules.starter)); coachHtml = ''; coachT = game.time; $('hCoach') && ($('hCoach').innerHTML = '');
  if (st.place) { game.placeTruck(game.player, st.place.pos, st.place.yaw); st.place = null; } // Free drive: back where you were (a reload) or at a note's spot
  $('hud').classList.toggle('free', !!st.free); game.wetScreen = wetScreen; lens.forEach(W => W.reset());
  // a respawned truck gets the wear/shadow pass too: without it every respawn drew with plain materials (no grime,
  // no shadows on it) and had to compile those shader variants on the spot, a 100+ ms freeze on Macs
  { const g = game; g.kitPass = m => { if (game !== g) return; collapseGroups(m.root); tearable([m.root]); gooReady({ m }); sharpen(m.root); }; } // done while the truck is still in the workshop (truck.js truckKit)
  game.onTruckBuilt = t => { const all = truckRoots(t); collapseGroups(all, game.S); tearable(all); gooReady(t); for (const r of all) sharpen(r); noCull(t); if (game.truckBatch) { game.truckBatch.adopt(t); game.truckBatch.tick(0); } addCull(game.S, t.m.root); for (const w of t.m.wheels) addCull(game.S, w.group); };
  input.players = c.players.length;
  game.rumble = (s, ms, k = -1) => { rumble.hit(k, s, s * .7, ms); if (touch.shown && s > .5 && k <= 0) try { navigator.vibrate?.(Math.min(ms, 300)); } catch (e) { /* no haptics */ } };
  game.S.environment = envTex; game.S.environmentIntensity = .3; game.cams = cams.slice(0, c.players.length);
  const atmo = applyAtmosphere(game, { tod: rules.tod, storm: rules.storm }); if (SET.gfx === 'low' || res.rung >= res.rungs.length - 2) game.liteLights(atmo.tod); // a slow machine: fewer lights (game.js)
  if (game.envK != null) game.S.environmentIntensity = game.envK;
  try { if (closeUps()) capturePaintEnv(game, R); for (const t of game.trucks) tearable(truckRoots(t)); } catch (e) { console.warn('paint', e); }
  if (SET.gfx !== 'low' && !/[?&]nogoo/.test(location.search)) { game.goo = new Goo(game, { drip: SET.gfx === 'high' }); R.initTexture(game.goo.tex); for (const t of game.trucks) gooReady(t); } // food that sticks to trucks (?nogoo = off, for comparison)
  dirtK.value = game.terrainBody ? 0 : 1; game.groupsSaved = collapseGroups(game.S); slimGlow(game.S); sharpen(game.S); relief(game.S, { strength: SET.gfx === 'low' ? 0 : 1 });
  lighten(game.S, { far: true, bounds: game.bounds }); enableShadowLayer(game.S); cabShadowLayers(game.S); cabOn.fill(false); cabOn[0] = !!SET.cab; game.shadowBatch = new ShadowBatch(game.S); game.fighters.forEach(f => noCull(f.truck)); addCull(game.S, game.S); try { releaseMenus(); } catch (e) { console.warn('release menus', e); } /* first what only the menus use: the sheets need the room */ game.truckBatch = new TruckBatch(game.S, { wear: m => { if (game.goo) m.userData.goo = true; return surfaceK.value > 0 && wear(m); }, goo: game.goo && (t => game.goo.slotOf(t)), mud: game.mud?.length ? mudT : null, renderer: R }); game.truckBatch.layOut(game.fighters.flatMap(f => truckRoots(f.truck))); game.fighters.forEach(f => game.truckBatch.adopt(f.truck)); game.truckBatch.tick(0); // every stand-in in one multi-draw // simplified stand-ins for the shadow and outline passes (lod.js)
  try { buildSolidMap(game, R); } catch (e) { console.warn('solid map', e); game.solidMap = null; } // where the cameras mustn't go (camguard.js)
  if (SET.gfx !== 'low') try { buildSiteMap(game); bakeGlow(game); } catch (e) { console.warn('site map', e); } // shade at the foot of buildings, ruts and stains (sitemap.js)
  try { setupWetLights(game); } catch (e) { console.warn('wet lights', e); } // signs and headlights on wet ground, High only (wetlights.js; needs the solid map)
  try { captureWaterEnv(game, R); } catch (e) { console.warn('water env', e); } // the level, once, for the water to reflect (waterkit.js)
  // the level's loose pieces, batched like the trucks (after the two captures above, which look at the pieces themselves)
  try { const skip = new Set(); for (const t of game.trucks) { skip.add(t.m.root); for (const w of t.m.wheels) skip.add(w.group); } game.S.updateMatrixWorld(); game.propBatch = new TruckBatch(game.S, { wear: m => surfaceK.value > 0 && wear(m), props: true, renderer: R }); game.propBatch.adoptLevel(skip, game.S.userData.lodList); } catch (e) { console.warn('prop batch', e); game.propBatch?.dispose(); game.propBatch = null; }
  paintRest(new Set(game.fighters.map(f => f.char.build)));
  applySettings();
  paletteScene(); rps.forEach(r => { r.scene = game.S; }); rp.camera = gameCam; paused = false; camStates = []; blooms.forEach(b => { b.threshold = (c.level.bloom || 1.05) * atmo.bloom; }); layout(false); // snow and sand sit near white: they get a higher bar
  crumb(crumbOf('compile'), true);
  // compile every shader now, including ones for things that only appear mid-fight
  game.wind = new Wind(game.S, game, cams);
  const warm = warmupGroup(); warm.add(cabWarm()); { const b = BURNT(); if (surfaceK.value > 0) wear(b); const m = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, .1), b); m.castShadow = m.receiveShadow = true; warm.add(m); } if (game.warmups) warm.add(...game.warmups); warm.position.set(0, -40, 0); game.S.add(warm);
  singlePass(game.S); ownDepth(game.S);
  game.update(0, { throttle: 0, steer: 0, brake: false, nav: {} }); game.players.forEach((_, k) => chaseCam(0, {}, k));
  // Shaders compile in the background (KHR_parallel_shader_compile) while the intro card shows: compiling them
  // synchronously froze the first seconds of the fly-over on Macs, where each program link is slow
  // (with the scene's own target set: three bakes the tone mapping and colour space of whatever it draws to into the shader, so
  // compiled for the bare screen, half of them had to be built again, one after another, in the first frame of the match)
  R.setRenderTarget(comp.sceneTarget);
  const me = game, warmed = R.compileAsync ? R.compileAsync(game.S, gameCam) : (R.compile(game.S, gameCam), Promise.resolve());
  R.setRenderTarget(null); comps.slice(0, c.players.length).forEach(x => x.finish.warm(R));
  game.S.remove(warm); if (game.warmups) { warm.remove(...game.warmups); game.warmups = null; }
  show_('hud'); HS.forEach(h => { h.seen = 0; h.ping = 0; }); hudStatic(); beginIntro(); if (!st.story) loadCover.text($('iPlace').textContent, $('iName').textContent, '', $('iBlurb').innerHTML);
  intro.wait = true; const go_ = () => { if (game === me && intro?.wait) { intro.wait = false; intro.t = 0; if (intro.skip) skipIntro(); } };
  warmed.then(() => { if (game === me) try { waterFallback(me, R); } catch (e) { /* keep going */ } }, () => {});
  try { releaseMenus(); } catch (e) { console.warn('release menus', e); }
  for (const k of ['blastAt', 'wrecked']) { const f = game[k].bind(game); game[k] = (...a) => { crumbLog(k); return f(...a); }; } // for the crash note
  // and every texture goes up to the graphics card now too, behind the same card: otherwise each one uploads the first
  // time it comes into view, a hitch every time you turn toward a new sign or storefront
  const upload = () => { if (game !== me) return; const seen = new Set(), laid = onSheets(me); try { me.S.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) for (const k in m) { const t = m[k]; if (t?.isTexture && !seen.has(t) && !t.isRenderTargetTexture) { seen.add(t); if (laid.has(t)) t.dispose(); else R.initTexture(t); } } }); } catch (e) { console.warn('texture upload', e); } me.texUploaded = seen.size; };
  warmed.then(upload, upload);
  warmed.then(go_, go_); setTimeout(go_, 10000);
  window.__fh.game = game;
  matchStart({ level: c.level.id, driver: c.players[0].char.id, weapons: c.players[0].loadoutIds.join(','), p2_driver: c.players[1]?.char.id, players: c.players.length, mode: statMode(), round: st.story ? st.story.stop + 1 : st.tour ? st.tour.round + 1 : undefined, rivals: c.rivals.length,
    time: rules.starter ? 2 : BATTLE.time, weather: game.storm ? 'storm' : 'calm', tod: game.atmo?.tod, win: rules.win, weapon_rule: BATTLE.weapons, diff: BATTLE.diff, starter: rules.starter ? 1 : undefined, straight: st.straight ? 1 : undefined });
}
// found out mid-match that this phone can't keep up: the extras go now, the extra rivals before the 3-2-1 or the next time they're wrecked
function lighten_() { game.light = true; crumbLog('light'); if (ownRivals()) game.keepRivals = LIGHT_RIVALS; }
// the everyday three stay out front, the rest sits behind More, in the same row (Pat 2026-12-26: too crowded)
function pauseMore(open) { $('pMain').hidden = open; $('pList').hidden = !open; setFocus($(open ? 'pCard' : 'pMore')); }
$('pMore').onclick = () => { sfx.click(); pauseMore(true); }; $('pLess').onclick = () => { sfx.click(); pauseMore(false); };
function pause(on) { paused = on; if (on) { pauseMore(false); $('pQuit').textContent = quitLabel(); show_('pause'); } else { show_('hud'); } }
$('pNotes').onclick = () => notes.showList(); if (!NOTES_ON) { $('pNotes').remove(); $('pMore').replaceWith($('pCard')); } // CrazyGames: one thing left behind More, so it takes that spot
$('pResume').onclick = () => pause(false); $('pRestart').onclick = () => newGame(); $('pQuit').onclick = () => quit();
$('rAgain').onclick = () => { stopAuto(); rAction.again(); }; $('rMenu').onclick = () => { stopAuto(); rAction.menu(); };
// one-off matches: everything that isn't the next match sits behind one button (Pat 2026-12-25). Pressing it stops the clock
function moreList(open) { $('rList').hidden = !open; $('rMore').hidden = open; if (open) stopAuto(); setFocus($(open ? 'rSame' : 'rMore')); }
$('rMore').onclick = () => { sfx.click(); moreList(true); }; $('rSame').onclick = () => newGame(); $('rPick').onclick = () => quit('levels'); $('rHome').onclick = () => quit('title');
$('rNext').onclick = e => { const go = nextGo; stopAuto(); nextGo = null; go?.(!e); }; // no event = the clock pressed it
let rAction = { again: () => newGame(), menu: () => quit() };
// Straight into the next match (Pat 2026-12-21; PostHog: players who finished a match and played again stayed 4-8 min).
// The results card counts AUTO_SECS down on its big button once the points, the unlock boxes and the Loyalty
// Card have all been shown; until then the clock stands at the start (Pat 2026-12-25: it ran out before the rewards did). Moving to another button, or Rematch / Back, stops it.
const AUTO_SECS = 8;
let auto = null; // { left, label, tallied }: the clock on the button
let nextGo = null; // what the button does. It outlives the clock: with the clock stopped (they moved off it) Next match has to work all the same
function startAuto(label, go, secs = AUTO_SECS, note = '') {
  nextGo = go; auto = { left: secs, secs, label: label + note, tallied: false, tick: Math.ceil(secs) };
  const b = $('rNext'); b.hidden = false; b.innerHTML = `${label} <b>${secs}</b>${note}<i style="width:100%"></i>`;
}
function stopAuto() { if (!auto) return; const b = $('rNext'); b.innerHTML = auto.label; auto = null; }
function tickAuto(dt) {
  if (!auto || screen !== 'results') return;
  if (focused !== $('rNext')) return stopAuto(); // they moved off it: they want something else
  if (auto.tallied) auto.left = Math.max(0, auto.left - dt);
  const b = $('rNext'), s = Math.ceil(auto.left), bar = b.querySelector('i'), num = b.querySelector('b');
  if (num && +num.textContent !== s) { num.textContent = s; if (s <= 3 && s > 0) sfx.click(); }
  if (bar) bar.style.width = (auto.left / auto.secs * 100).toFixed(1) + '%';
  if (auto.left <= 0 && auto.tallied) $('rNext').onclick();
}
// what "next match" means: Play now rolls a fresh one, a tournament goes on to the next round, a quick match moves on
// to the next open lot with the same drivers and weapons (Rematch keeps the lot)
function nextLot() { for (let k = 1; k <= LEVELS.length; k++) { const i = (st.level + k) % LEVELS.length; if (lotOpen(i)) return i; } return st.level; }
function quitLabel() { return `Quit to ${st.story ? 'the Story' : st.quick || st.tour ? 'Title' : 'Level Select'}`; }
function quit(to) { if (inMatch()) matchEnd('quit', { kills: game?.player?.kills, deaths: game?.player?.deaths }); endGame(); input.players = 1; layout(1); st.chosen = []; rp.scene = show; rp.camera = menuCam; bloom.threshold = 1.35; notes.close(); const t = endStory() ? to || 'story' : endPlayNow() ? to || 'title' : to || (st.tour ? 'title' : 'levels'); if (t === 'title') { st.tour = null; endFree(); } go(t); }

// ---------- intro: a flyover of the level, a cut to the driver's seat, then 3-2-1 ----------
let intro = null;
const FLY = 8.5, FLY_AGAIN = 4, FADE = .55, BEAT = .85;
// The whole fly-over is for the first time on a lot; after that only its last stretch runs, at the same pace (Pat 2026-12-26).
// A lot counts as seen once they've watched a bit of it: a skip straight away, Free drive or a first visit's drop-in don't.
const FLOWN = 'sloppy.flown', FLOWN_SECS = 1.5;
function flownLots() { try { const a = JSON.parse(localStorage.getItem(FLOWN)); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
function lotFlown(id) { const a = flownLots(); if (!a.includes(id)) persist(FLOWN, JSON.stringify([...a, id])); }
function beginIntro() {
  const L = st.config.level, B = game.bounds || { x: 90, z: 80 }, sp = game.player.truck.center();
  game.hold = true;
  const stop = storyStop();
  $('iPlace').textContent = (stop ? `${storyOf(st.story.id).name} · Stop ${st.story.stop + 1} of ${storyOf(st.story.id).stops.length} · ` : st.tour ? `Tournament · Round ${st.tour.round + 1} of ${TOUR.length} · ` : '') + (L.place || '') + forecast(); $('iName').textContent = L.name; $('iBlurb').textContent = ''; $('hGoal').innerHTML = stop ? storyJob(stop) : ''; $('hGoal').hidden = !stop; $('hIntro').classList.toggle('story', !!stop); if (!stop) $('iBlurb').textContent = game.fighters.some(f => f.char.boss) ? 'FINAL ROUND. The County Health Inspector is in town, he has a clipboard, and he has come for you. Wreck him before he closes you down.' : (L.blurb || '');
  $('hCount').innerHTML = ''; $('hFade').style.opacity = 1; $('hud').classList.add('flying');
  // the sweep starts on the far side from the player and comes around to end looking toward them
  const a1 = Math.atan2(sp.x, sp.z), a0 = a1 + (Math.random() < .5 ? 1 : -1) * 2.1;
  const again = flownLots().includes(L.id);
  intro = { t: 0, phase: 'fly', len: again ? FLY_AGAIN : FLY, from: again ? 1 - FLY_AGAIN / FLY : 0, saw: 0, a0, a1, R: Math.max(B.x, B.z), sp, beat: -1 };
}
// the intro card's weather report, in a line
function forecast() {
  const A = game.atmo || {}, W = game.storm;
  const when = { day: 'midday', sunset: 'sundown', night: 'after dark' }[A.tod];
  const sky = !W ? '' : W.kind === 'snow' ? 'blizzard warning' : W.kind === 'dust' ? 'dust storm, visibility: no' : W.kind === 'indoor' ? 'storm on the roof' : 'thunderstorms, scattered lightning';
  return [when && game.atmo.tod !== 'indoor' ? when : '', sky].filter(Boolean).map(x => ' · ' + x).join('');
}
function skipIntro() { if (intro?.phase === 'fly') { intro.skip = true; intro.t = Math.max(intro.t, intro.len - FADE); } } // pressed while the lot is still loading: remembered (go_ in buildMatch)
function introCam(dt) {
  const I = intro; if (I.wait) dt = 0; // still compiling: hold on the title card
  // a first visit: no fly-over, on to 3-2-1. If the page around the game still has the keyboard (nobody clicked in here
  // yet) keys would do nothing, so the fly-over runs until they click.
  if (st.straight && !I.wait) {
    if (input.hears) { st.straight = false; skipIntro(); }
    else { I.t = Math.min(I.t, I.len - FADE - .1 - dt); }
  }
  if (st.free && !I.wait) { if (I.phase === 'fly') I.t = Math.max(I.t, I.len - FADE); else { game.hold = false; $('hCount').innerHTML = ''; $('hFade').style.opacity = 0; intro = null; return false; } } // Free drive: straight in, no countdown
  if (I.phase === 'count' && keysLost.on) { I.t = Math.max(I.t, Math.min(I.t + dt, FADE * .6 - .001)); $('hFade').style.opacity = 0; return false; } // nobody's at the wheel yet: the count waits for the click
  I.t += dt;
  if (I.phase === 'fly') {
    I.saw += dt;
    const u = Math.min(1, I.t / I.len), e = I.from + (1 - I.from) * u * u * (3 - 2 * u);
    const a = I.a0 + (I.a1 - I.a0) * e, r = I.R * (1.05 - .5 * e), h = 46 - 24 * e;
    gameCam.position.set(Math.sin(a) * r, h, Math.cos(a) * r);
    gameCam.position.y = Math.max(gameCam.position.y, game.heightAt(gameCam.position.x, gameCam.position.z) + 8);
    gameCam.lookAt(V(0, 0, 0).lerp(I.sp, e * .7));
    $('hFade').style.opacity = Math.max(0, 1 - I.t / .6, (I.t - (I.len - FADE)) / FADE);
    if (I.t >= I.len) { if (I.saw >= FLOWN_SECS) lotFlown(st.config.level.id); if (game.keepRivals) game.sendHome(); I.phase = 'count'; I.t = 0; $('hud').classList.remove('flying'); camStates = []; }
    return true;
  }
  // behind the driver: fade up, then the count
  $('hFade').style.opacity = Math.max(0, 1 - I.t / FADE);
  const beat = Math.floor((I.t - FADE * .6) / BEAT);
  if (beat !== I.beat && beat >= 0 && beat <= 3) {
    I.beat = beat; const go = beat === 3;
    $('hCount').className = 'count' + (go ? ' bang' : ''); $('hCount').innerHTML = `<i>${go ? 'BATTLE!' : 3 - beat}</i>`;
    sfx.countdown(go); if (go) { if (noRumble()) game.say('No rumble yet. Pause and click "Turn on rumble".', 7, '#ffc23a'); if (st.story) game.say(`${storyStop().say}.`, 6, '#ffc23a', 3); game.hold = false; game.goAt = Math.round((performance.now() - loadCover.at) / 100) / 10; game.players.forEach((_, k) => rumble.hit(k, .5, .7, 280, .8)); }
  }
  if (beat >= 3) $('hGoal').hidden = true; // the feed and the clock have it from here
  if (beat > 3) { $('hCount').innerHTML = ''; intro = null; }
  return false;
}

// the finishing blow: time drops to a crawl and the camera circles the wreck, letterboxed, until the results card
function fitSun() {
  const L = game?.sun; if (!L?.castShadow || splitN > 1) return;
  const ud = L.userData; if (!ud.off) ud.off = L.position.clone().sub(L.target.position);
  const c = L.shadow.camera, z = ud.off.clone().normalize(), x = V(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x);
  const fw = V(); gameCam.getWorldDirection(fw); fw.y = 0; if (fw.lengthSq() > 1e-6) fw.normalize();
  const f = game.player.truck.m.root.position.clone().addScaledVector(fw, (c.right - c.left) * .22); f.y = 0; // a little ahead: that's where you're looking
  const tx = (c.right - c.left) / L.shadow.mapSize.x, ty = (c.top - c.bottom) / L.shadow.mapSize.y, sx = Math.round(f.dot(x) / tx) * tx, sy = Math.round(f.dot(y) / ty) * ty;
  L.target.position.copy(x.multiplyScalar(sx)).addScaledVector(y, sy).addScaledVector(z, f.dot(z)); L.position.copy(L.target.position).add(ud.off);
  L.target.updateMatrixWorld();
}
function finaleCam(dt) {
  const O = game.over; if (!O.cam) { const c = gameCam.position.clone().sub(O.pos); O.cam = { a: Math.atan2(c.x, c.z), t: 0 }; sfx.horn?.(); game.players.forEach((_, k) => rumble.hit(k, .8, .5, 700, 1.2)); }
  O.cam.t += dt; O.cam.a += dt * .45;
  const r = 21 - Math.min(6, O.cam.t * 1.5), h = 8 - Math.min(3, O.cam.t), p = O.pos, at = V(p.x, p.y + .8, p.z);
  const want = V(p.x + Math.sin(O.cam.a) * r, p.y + h, p.z + Math.cos(O.cam.a) * r);
  gameCam.position.copy(pullIn(O.cam, at, camGuard(game, at, want), dt)); // circles round walls and hills instead of through them
  gameCam.lookAt(at);
}
// a guarded camera snaps in at once when something comes between it and the target, and eases back out after
function pullIn(s, from, safe, dt) {
  const d = safe.clone().sub(from), L = d.length(); if (L < 1e-3) return safe;
  s.pull = s.pull == null || dt <= 0 ? L : Math.min(L, s.pull + (L - s.pull) * Math.min(1, dt * 2.5));
  return from.clone().addScaledVector(d, s.pull / L);
}
// chase camera: sits behind and above, swings with the right stick, eases back when you let go
let camStates = [];
function chaseCam(dt, inp, k = 0) {
  const t = game.players[k].truck, cam = cams[k], p = t.m.root.position.clone(), f = V(0, 0, 1).applyQuaternion(t.m.root.quaternion); f.y = 0; if (f.lengthSq() < .01) f.set(0, 0, 1); f.normalize();
  const yaw = Math.atan2(f.x, f.z);
  if (!game.player2 && game.camOverride?.(cam, t, dt)) return; // a level's own shot (e.g. following your truck down through the ice)
  tickRush(k, t, dt); const rush = rushOf(k);
  if (cabCam(game, k, cam, dt, inp, game.fx.shake)) { camStates[k] = null; return; } // in the cab (cab.js); the chase camera starts fresh behind you when you leave
  if (!camStates[k]) camStates[k] = { yaw, look: 0, pitch: 0, pos: p.clone().add(V(-f.x * 10, 5, -f.z * 10)) };
  const s = camStates[k];
  if (s.lastP && s.lastP.distanceToSquared(p) > 15 * 15) { s.pos.copy(p).add(V(-f.x * 10, 5, -f.z * 10)); s.yaw = yaw; s.pull = null; } // respawned across the map: cut, don't sweep through town
  (s.lastP ||= p.clone()).copy(p);
  let dy = yaw - s.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  if (!t.dead) s.yaw += dy * Math.min(1, dt * (t.up().y < .5 ? .8 : 3.2)); // lag behind spins and flips
  s.look += ((inp.camX || 0) * 2.6 - s.look) * Math.min(1, dt * 6); s.pitch += ((inp.camY || 0) - s.pitch) * Math.min(1, dt * 6);
  // combat framing: with a rival in your sights or a gun going, the camera rises and looks further ahead, so your own
  // roof sign (taco bowl, ice-cream cone, popcorn machine) stops hiding the truck you're shooting at
  const L = game.players[k].loadout, busyNow = !t.dead && (!!game.aimOf(game.players[k]) || L?.slots.some(q => q.on || game.time - (q.firedT ?? -9) < 1.2));
  if (busyNow) s.busyT = game.time; const busy = !t.dead && game.time - (s.busyT ?? -9) < 2; // held 2 s, so a rival flicking in and out of the sights doesn't bob the camera
  s.aimK = (s.aimK || 0) + ((busy ? 1 : 0) - (s.aimK || 0)) * Math.min(1, dt * (busy ? 1.6 : .9));
  s.inK = (s.inK || 0) + ((!t.dead && game.indoors?.(p) ? 1 : 0) - (s.inK || 0)) * Math.min(1, dt * 2.5); const inK = s.inK; // under a low roof (the mall's garage): in close and lower
  const a = s.yaw + s.look + Math.PI, dist = t.dead ? 13 : 9.5 - inK * 2.4 + Math.min(4, Math.abs(t.speed()) * .08) + s.aimK * .8 - rush * RUSH.closer, hgt = (t.dead ? 7 : 3.9 - inK * 1 + s.aimK * (2.2 - inK * 1.5) - rush * RUSH.lower * (1 - s.aimK)) - s.pitch * 2.5;
  const want = p.clone().add(V(Math.sin(a) * dist, hgt, Math.cos(a) * dist));
  s.pos.lerp(want, 1 - Math.exp(-dt * 6));
  // keep the camera out of hills, walls, shop interiors and scenery: walk the line from the truck to the camera (camguard.js)
  const from = V(p.x, p.y + 1.3, p.z), safe = camGuard(game, from, s.pos);
  if (safe.y > s.pos.y) s.pos.y += (safe.y - s.pos.y) * Math.min(1, dt * 8); // lifted over a hill: the chase point rises too, so it doesn't drag along under it
  cam.position.copy(pullIn(s, from, safe, dt));
  // shake: a smooth wobble (a few out-of-step sines, ~8-13 Hz), not a new random spot every frame, which read as glitching
  // and buzzed harder the higher the frame rate. Capped so a pile-up can't throw the camera around.
  const sh = dt > 0 ? Math.min(.45, game.fx.shake * .75) : 0, tt = game.time + k * 7.3; // game time: slow-mo and hit-stop slow the wobble with the decay, instead of buzzing on at full speed
  if (sh > .002) cam.position.add(V(Math.sin(tt * 53) + Math.sin(tt * 81 + 1.7) * .5, Math.sin(tt * 67 + .6) + Math.sin(tt * 47 + 2.9) * .5, Math.sin(tt * 59 + 4.1) + Math.sin(tt * 73 + .3) * .5).multiplyScalar(sh * .42));
  const pk = game.punch(k); if (pk) cam.position.lerp(from, Math.min(.12, pk * .09)).add(V(0, -pk * .12, 0)); // your hit landed: the camera leans in on it
  // look at a point that follows the truck closely but not rigidly: suspension chatter and bumps no longer judder the whole view
  const aim = p.clone().add(V(0, 1.3 - s.aimK * .3, 0)).addScaledVector(f, t.dead ? 0 : 3 + s.aimK * 5);
  if (!s.aim || s.aim.distanceToSquared(aim) > 100) s.aim = aim; else s.aim.lerp(aim, 1 - Math.exp(-dt * 16));
  cam.lookAt(s.aim);
  widen(cam, 60, RUSH.chase * rush * (1 - RUSH.aim * s.aimK)); // boost: the world stretches past you (rush.js)
}

// ---------- HUD ----------
function hudStatic() {
  game.players.forEach((me, k) => { const x = sfxOf(k); $('hName' + x).textContent = (game.player2 ? `P${me.human} · ` : '') + me.char.truck; $('hName' + x).style.color = me.char.color; $('hDriver' + x).textContent = me.char.driver; $('hFace' + x).src = portraitURL(me.char.id, 96, 120); $('hHint' + x).innerHTML = `Hold ${Gk('report', k)} damage report`; $('hReport' + x).hidden = true; });
}
const PART_STATE = { ok: 'OK', loose: 'LOOSE', cracked: 'CRACKED', gone: 'GONE' };
const sfxOf = k => k ? String(k + 1) : ''; // element id suffix for player k's HUD
const HS = [0, 1, 2, 3].map(() => ({ held: false, seen: 0, ping: 0 })); // per player: holding the report button, last thing that broke, when the hint stops shouting
// ---------- radar: rivals, pickups and anything with a red ring on it, turned to match the camera ----------
const RADAR_R = 95, RV = new THREE.Vector3();
function radar(who = game.player, x = '', cam = gameCam) {
  const cv = $('hRadar' + x), c = cv.getContext('2d'), W = cv.width, H = W / 2, g = game, me = who.truck, k = (H - 10) / RADAR_R;
  const p = me.center(), fw = new THREE.Vector3(); cam.getWorldDirection(fw); const yaw = Math.atan2(fw.x, fw.z);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  const map = (x, z) => { const dx = x - p.x, dz = z - p.z; return [H - (dx * cs - dz * sn) * k, H - (dx * sn + dz * cs) * k]; };
  c.clearRect(0, 0, W, W); c.save(); c.beginPath(); c.arc(H, H, H - 4, 0, 7); c.fillStyle = '#140d18b8'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#f6ecd6aa'; c.stroke(); c.clip();
  c.strokeStyle = '#f6ecd626'; c.lineWidth = 2; for (const r of [30, 60]) { c.beginPath(); c.arc(H, H, r * k, 0, 7); c.stroke(); }
  c.beginPath(); c.moveTo(H, 6); c.lineTo(H, W - 6); c.moveTo(6, H); c.lineTo(W - 6, H); c.stroke();
  for (const pool of g.radarRings || []) for (const q of pool) if (q.on) { const [x, y] = map(q.p.x, q.p.z); c.beginPath(); c.arc(x, y, Math.max(6, q.r * k), 0, 7); c.fillStyle = (g.time * 6 | 0) % 2 ? '#ff2a1477' : '#ff2a1433'; c.fill(); c.strokeStyle = '#ff4a2a'; c.lineWidth = 3; c.stroke(); }
  for (const q of g.pickups.list) if (q.active) { const [x, y] = map(q.pos.x, q.pos.z); c.fillStyle = { oil: '#ffcf40', ammo: '#9ad8ff', java: '#e8883a', foil: '#f4f8ff', spare: '#7aff8a', special: '#ff6ad0' }[q.kind]; if (q.kind === 'ammo') c.fillRect(x - 5, y - 5, 10, 10); else if (q.kind === 'oil') { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } else { c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 7, y); c.lineTo(x, y + 8); c.lineTo(x - 7, y); c.fill(); } }
  c.restore();
  if (g.story && who === g.player) for (const m of g.story.marks) { const at = m.at(); let [x, y] = map(at.x, at.z); const dx = x - H, dy = y - H, d = Math.hypot(dx, dy), lim = H - 14; if (d > lim) { x = H + dx / d * lim; y = H + dy / d * lim; } c.beginPath(); c.arc(x, y, 9 + 3 * Math.sin(g.time * 6), 0, 7); c.lineWidth = 4; c.strokeStyle = '#ff7a2a'; c.stroke(); } // the story's targets
  const tri = (x, y, a, col, s) => { c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(0, -s); c.lineTo(s * .75, s * .8); c.lineTo(0, s * .4); c.lineTo(-s * .75, s * .8); c.closePath(); c.fillStyle = col; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#000'; c.stroke(); c.restore(); };
  for (const f of g.fighters) {
    if (f === who || f.away || f.truck.dead) continue; const t = f.truck, q = t.center(); let [x, y] = map(q.x, q.z);
    const dx = x - H, dy = y - H, d = Math.hypot(dx, dy), lim = H - 12, off = d > lim; if (off) { x = H + dx / d * lim; y = H + dy / d * lim; } // off the scope: pinned to the rim
    const v = RV.set(0, 0, 1).applyQuaternion(t.body.quaternion), h = Math.atan2(-(v.x * cs - v.z * sn), v.x * sn + v.z * cs);
    if (off) { c.globalAlpha = .75; tri(x, y, Math.atan2(dy, dx) + Math.PI / 2, f.char.color, 9); c.globalAlpha = 1; } else tri(x, y, h, f.char.color, 13);
  }
  tri(H, H, 0, '#ffffff', 13);
}
let coach = null, coachHtml = '', coachT = 0;
function coachHud() { // first-match tips for player 1 (coach.js)
  const g = game, me = g.player, t = me.truck; let h = '';
  if (coach && !g.over && !t.dead && !paused && !keysLost.on && !(intro && intro.phase === 'fly')) {
    const dt = Math.max(0, Math.min(.5, g.time - coachT));
    h = coach.tick(dt, { t, L: me.loadout, char: me.char, aim: g.aimOf(me), G: a => Gk(a, 0), time: g.time, ramOnly: g.rules.weapons === 'ram', hold: g.hold, gas: input.ps[0]?.throttle || 0, kind: g.player2 ? (/^kb/.test(input.devs?.[0] || 'kb') ? 'kb' : 'pad') : padKind() });
  }
  coachT = g.time;
  if (h !== coachHtml) { coachHtml = h; $('hCoach').innerHTML = h; }
}
// The message list keeps to two lines (one while a tip card is up): what happened to you first, then who wrecked whom,
// and jokes about the scenery only when nothing else is going on. The same line twice counts up instead.
function feedLines(g) {
  const list = []; for (const x of g.feed) { const same = list.find(y => y.s === x.s && y.who === x.who); if (same) same.n++; else list.push({ ...x, n: 1 }); }
  const top = Math.max(0, ...list.map(x => x.rank || 1)), room = coachHtml ? 1 : 2;
  return (top > 1 ? list.filter(x => (x.rank || 1) > 1) : list.slice(0, 1)).sort((a, b) => (b.rank || 1) - (a.rank || 1)).slice(0, room);
}
function hud() {
  game.players.forEach((me, k) => hudFor(me, sfxOf(k), HS[k]));
  coachHud();
  const g = game, me = g.player;
  const lives = g.rules.lives, pts = g.rules.win === 'points';
  // the board is the top three and the players: everyone else is on the radar (three-player games have a whole corner for it)
  $('hRivals').innerHTML = g.fighters.filter(f => !f.away).sort((a, b) => pts ? b.score - a.score : lives ? (a.out - b.out) || g.livesLeft(b) - g.livesLeft(a) || b.kills - a.kills : b.kills - a.kills || b.score - a.score).filter((f, i) => i < 3 || f.isPlayer || g.players.length === 3).map(f => `<div class="rv${f.truck.dead || f.out ? ' dead' : ''}${f.isPlayer ? ' me' : ''}" style="border-color:${f.char.color}"><span></span><span class="n">${f.isPlayer ? (g.player2 ? `P${f.human} · ` : 'You · ') : ''}${f.char.truck}</span><span class="k">${pts ? (f.score >= 1e4 ? Math.round(f.score / 1000) + 'k' : f.score.toLocaleString()) : lives ? (f.out ? 'OUT' : '♥'.repeat(g.livesLeft(f))) : f.kills}</span><span class="b"><i style="width:${f.truck.dead ? 0 : f.truck.integrity}%"></i></span></div>`).join('');
  $('hFeed').innerHTML = feedLines(g).map(x => `<div class="r${x.rank || 1}" style="opacity:${Math.min(1, x.t * 1.5)}">${x.who ? `<b style="color:${x.color}">${x.who}:</b> “${x.s}”` : x.color ? `<span style="color:${x.color}">■</span> ${x.s}` : x.s}${x.n > 1 ? ` ×${x.n}` : ''}</div>`).join('');
  const left = Math.max(0, g.timeLimit - g.time); $('hTimer').textContent = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')} · ${pts ? 'most points wins' : lives ? 'last truck standing' : g.story?.text || `first to ${g.fragLimit}`}`; $('hTimer').classList.toggle('goal', !!g.story);
  if (st.free) { const t = me.truck.center(); $('hFree').innerHTML = `<b>Free drive</b>${Gk('note', 0)} leave a note for the developer · ${Math.round(t.x)}, ${Math.round(t.z)}`; }
  $('hFlash').style.opacity = g.flash > 0 ? .8 : (me.truck.hurtT && me.truck.time - me.truck.hurtT < .15 ? .35 : 0);
}
// the boost tank under the health bar: drains while you hold it, refills after a breath; dry means wait for a quarter
function nitroHud(t, x, k) {
  const el = $('hNitro' + x), n = Math.round(t.nitro), java = t.boost > 0;
  $('hNitroBar' + x).style.width = n + '%';
  const st = t.dead ? '' : java ? 'java' : t.boosting ? 'on' : t.dry ? 'dry' : n >= 100 ? 'full' : '';
  const lbl = st === 'java' ? `BOOST · BOTTOMLESS ${Math.ceil(t.boost)}s` : st === 'on' ? 'BOOST!' : st === 'dry' ? 'REFILLING…' : `BOOST ${Gk('boost', k)}`;
  if (el.dataset.s !== st + lbl) { el.dataset.s = st + lbl; el.className = 'nitro ' + st; $('hNitroLbl' + x).innerHTML = lbl; }
}
function hudFor(me, x, hs) {
  const $$ = id => $(id + x), g = game, t = me.truck, L = me.loadout, I = Math.round(t.integrity);
  $$('hReport').hidden = !hs.held;
  $$('hBuff').innerHTML = (t.shieldT > 0 ? `<span class="foil">FOIL ${Math.ceil(t.shieldT)}s</span>` : '') + (t.cheesed > .1 ? `<span class="cheesed">STUCK IN CHEESE</span>` : '') + ((t.jammed || 0) > g.time ? `<span class="cited">CITED ${Math.ceil(t.jammed - g.time)}s</span>` : '');
  // something just broke: the hint lights up for a moment, with what it was, so you know it's worth a look
  const top = t.log[0]; if (top && top !== hs.seen) { hs.seen = top; hs.ping = g.time + 2.6; }
  const ping = !!top && g.time < hs.ping && !hs.held; $$('hHint').classList.toggle('ping', ping); $$('hHint').classList.toggle('quiet', !ping && g.time > 15); // the reminder is for the start of a match
 
  const k = x ? +x - 1 : 0; $$('hHint').innerHTML = ping ? `${Gk('report', k)} ${top.s}` : `Hold ${Gk('report', k)} damage report`;
  $$('hBar').style.width = I + '%'; $$('hPct').textContent = I + '%';
  nitroHud(t, x, k);
  $$('hMeter').className = 'meter' + (I < 25 ? ' low' : I < 55 ? ' mid' : '');
  const keys = [glyphFor('fire1', k), glyphFor('fire2', k)];
  $$('hWpn').innerHTML = L.slots.map((s, i) => {
    const frac = s.ammo / s.w.max, amt = s.w.kind === 'ammo' ? Math.floor(s.ammo) : Math.round(frac * 100) + '%';
    const cited = (t.jammed || 0) > g.time;
    return `<div class="wslot${s.ammo < (s.w.cost || 1) || cited ? ' empty' : ''}${s.on || g.time - (s.firedT ?? -9) < .18 ? ' fire' : ''}"><span class="glyph">${keys[i]}</span><span class="nm">${s.w.name}</span><span class="amt">${cited ? 'CLOSED' : amt}</span><span class="bar"><i style="width:${frac * 100}%"></i></span></div>`;
  }).join('') + `<div class="wslot sig"><span class="glyph">${glyphFor('sig', k)}</span><span class="nm">${me.char.sig.name}</span><span class="amt">${L.sigCd > 0 ? Math.ceil(L.sigCd) + 's' : 'READY'}</span><span class="bar"><i style="width:${(1 - Math.max(0, L.sigCd) / L.sigMax) * 100}%;background:#ff7a6a"></i></span></div>`;
  if (me === game.players[0] && touch.shown) { L.slots.forEach((s, i) => touch.label(i ? 'fire2' : 'fire1', `${s.w.name} ${s.w.kind === 'ammo' ? Math.floor(s.ammo) : Math.round(s.ammo / s.w.max * 100) + '%'}`, s.ammo < (s.w.cost || 1))); touch.label('special', L.sigCd > 0 ? Math.ceil(L.sigCd) + 's' : me.char.sig.name, L.sigCd > 0); }
  if (g.rules.weapons === 'ram' && me === game.players[0] && touch.shown) { touch.label('fire1', 'Ram only', true); touch.label('fire2', '', true); }
  if (g.rules.weapons === 'ram') $$('hWpn').innerHTML = `<div class="wslot sig"><span class="glyph">${glyphFor('boost', k)}</span><span class="nm">Ramming only</span><span class="amt">${t.truckHitScale}×</span><span class="bar"><i style="width:100%;background:#ff7a6a"></i></span></div>`;
  if (me.score - (hs.score ?? me.score) >= 40) $$('hScore').animate([{ transform: 'scale(1.22)', color: '#ffd23a' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' }); hs.score = me.score; // it counts up when you land one
  $$('hScore').innerHTML = `${me.score.toLocaleString()}<small>score · ${me.kills} wrecked · ${me.deaths} lost</small>`;
  let big = '';
  if (g.over && g.story) big = g.over.winner === me ? 'GOT IT<small>On to the next one</small>' : `OUT OF TIME<small>${st.story ? storyStop().say : ''}</small>`;
  else if (g.over) big = g.over.winner === me ? 'YOU WIN<small>Last truck frying</small>' : g.over.winner.human ? `P${g.over.winner.human} WINS<small>Settle it in the parking lot</small>` : `${g.over.winner.char.truck.toUpperCase()} WINS<small>Better luck next service</small>`;
  else if (me.out) big = 'OUT<small>No lives left. Cheer from the curb.</small>';
  else if (t.dead) { const k = t.lastHit?.by; big = `WRECKED<small>${k && k !== t ? `by ${k.name} · ` : ''}back on the road in ${Math.max(0, Math.ceil(me.respawnAt - g.time))}${g.rules.lives ? ` · ${g.livesLeft(me)} ${g.livesLeft(me) === 1 ? 'life' : 'lives'} left` : ''}</small>`; }
  else if (t.ghost > 0 && g.time > 2) big = '<small>Back in it. Debris can\'t touch you for a moment.</small>';
  else if (t.frozen > 0) big = 'FROZEN<small>Wiggle the stick!</small>';
  else if ((me.stuckT || 0) > 1.3) big = `<small>Stuck? Tap ${Gk('flip', k)} to get towed free</small>`;
  if (!big && g.player2 && input.devs?.[k] === 'none') big = `<small>Player ${k + 1}: plug in a controller</small>`;
  $$('hBig').innerHTML = big; $$('hBig').classList.toggle('low', !g.over && !t.dead && !me.out); // only a wreck or the end takes the middle of the screen
  if (!$$('hReport').hidden) {
    const hurt = t.parts.filter(p => p.state !== 'ok').sort((a, b) => (a.state === 'gone') - (b.state === 'gone'));
    $$('hReport').innerHTML = `<h4>Damage report</h4><ul>${hurt.slice(0, 12).map(p => `<li class="${p.state}"><span>${p.label}</span><b>${PART_STATE[p.state]}</b></li>`).join('') || '<li>Not a scratch. Yet.</li>'}</ul><ul class="log">${t.log.slice(0, 3).map(l => `<li>${l.s}</li>`).join('')}</ul>`;
  }
}
function results() {
  const g = game, rows = g.standings();
  light.finish(); sfx.fanfare(g.over.winner.isPlayer); music.stop(2); results.at = performance.now(); if (g.over.winner.isPlayer) cgHappy();
  matchEnd(g.over.winner.isPlayer ? 'win' : 'loss', { kills: g.player.kills, deaths: g.player.deaths, score: g.player.score, place: rows.indexOf(g.player) + 1, winner: g.over.winner.char.id });
  const settled = !!g.awarded; // been here before with this match: nothing plays again
  if (!g.awarded) { // points for each human's driver; the card below plays them back
    g.awarded = true;
    const list = g.players.filter(f => f.char.id in PG.KITS).map(f => ({ charId: f.char.id, kills: f.kills, score: f.score, place: rows.indexOf(f) + 1, won: g.over.winner === f, round: !!st.tour && g.over.winner === f }));
    const S = st.story, last = S && S.stop === storyOf(S.id).stops.length - 1 && g.over.winner.isPlayer && !storyAt(S.id).done;
    tally(storyPrize(PG.award(list, last ? PRIZES.find(id => !PG.driverOpen(id)) : null, last ? BONUS : 0), last));
  } else setTimeout(() => { if (auto) auto.tallied = true; }, 0); // nothing to count (already awarded): the countdown just runs
  $('rTitle').textContent = g.player2 && g.over.winner.human ? `Player ${g.over.winner.human} wins!` : g.over.winner.isPlayer ? 'You win!' : `${g.over.winner.char.truck} wins`;
  $('rLine').textContent = g.over.winner.isPlayer ? 'The lot is yours. Somebody call a tow truck.' : `${g.over.winner.char.driver}: “${g.over.winner.char.taunts[0]}”`;
  const won = g.over.winner.isPlayer, T = st.tour, final = T && T.round === TOUR.length - 1, S = st.story, SS = S && storyOf(S.id), sLast = S && S.stop === SS.stops.length - 1, end = won && (final || sLast) && ENDINGS[g.over.winner.char.id];
  // the buttons and the progress strip depend on whether this is a one-off or a round of the tournament
  $('rTour').innerHTML = T ? TOUR.map((li, k) => `<span class="${k < T.round || (k === T.round && won) ? 'done' : k === T.round ? 'lost' : ''}">${shortLot(LEVELS[li].name)}</span>`).join('') : '';
  if (!T) {
    rAction = { again: () => newGame(), menu: () => quit() }; // (a story stop puts its own words on them, below)
    if (won && !g.player2) $('rLine').textContent += ` Win a Tournament with ${g.over.winner.char.driver.split(' ')[0]} to read how their story ends.`;
  } else if (!won) {
    $('rTitle').textContent = `Knocked out in round ${T.round + 1}`;
    $('rAgain').textContent = 'Try this lot again'; $('rMenu').textContent = 'Quit the tournament'; rAction = { again: () => newGame(), menu: () => quit('title') };
  } else if (!final) {
    $('rTitle').textContent = `Round ${T.round + 1} of ${TOUR.length}: cleared`; $('rLine').textContent = `Next stop: ${LEVELS[TOUR[T.round + 1]].name}. Your truck gets hosed off and the dents knocked out on the way.`;
    $('rAgain').textContent = 'On to the next lot'; $('rMenu').textContent = 'Quit the tournament';
    rAction = { again: () => { T.round++; st.level = TOUR[T.round]; startMatch(st.seats); }, menu: () => quit('title') };
  } else {
    saveChamp(g.over.winner.char.id); $('rTitle').textContent = 'Tournament champion!'; $('rLine').textContent = `${TOUR.length} lots. Nobody left to fight. Read all about it.` + (unlockInspector() ? ' New driver unlocked: the Health Inspector has retired, and he wants a word with the lot of you.' : '');
    $('rAgain').textContent = 'New tournament'; $('rMenu').textContent = 'Back to the title'; rAction = { again: () => { quit('title'); startTour(); }, menu: () => quit('title') };
  }
  $('rStamps').innerHTML = ''; card = null; $('results').classList.remove('kept', 'ready'); $('rCard').className = ''; $('results').classList.toggle('loy', settled && !!g.stamps?.got.length);
  $('rNext').hidden = true; auto = nextGo = null; $('rStory').hidden = true; $('rList').hidden = true;
  { const one = !T && !S; $('rAgain').hidden = $('rMenu').hidden = one; $('rMore').hidden = !one; }
  if (S) storyResults(S, SS, won, sLast);
  else if (!T) {
    const i = nextLot(), label = st.quick ? 'Next match' : `Next match: ${LEVELS[i].name}`, go_ = st.quick ? () => playNow() : () => { st.level = i; startMatch(st.seats); };
    if (g.player2 || !offerStory(g, won, label, go_)) startAuto(label, go_);
  } else if (won && !final) { $('rAgain').hidden = true; startAuto(`Next lot: ${LEVELS[TOUR[T.round + 1]].name}`, rAction.again); }
  $('results').classList.toggle('won', !!end);
  if (end) {
    let photo = ''; try { comp.render(); photo = R.domElement.toDataURL('image/jpeg', .82); } catch (e) { /* no photo, then */ }
    const me = g.over.winner, esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const day = new Date().toLocaleDateString(langTag(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    $('rPaper').innerHTML = `<div class="mast">The County Fryer</div>
      <div class="dl"><span>Vol. LXII · No. ${me.kills * 7 + 3}</span><span>${day}</span><span>25¢ · Extra Crispy</span></div>
      <h3>${esc(end.head)}</h3><p class="deck">${esc(end.deck)}</p>
      ${photo ? `<figure><img alt="" src="${photo}"><figcaption>${esc(me.char.truck)} at ${esc(g.level.name)}, moments after the final horn. (Staff photo; photographer's car is a total loss.)</figcaption></figure>` : ''}
      <div class="cols">${end.body.map(p => `<p>${esc(p)}</p>`).join('')}<p><i>${esc(g.level.place.toUpperCase())}: ${me.kills} wrecked, ${me.deaths} times towed. Story continues on A6.</i></p></div>`;
  }
  const top = rows.filter((f, i) => i < 3 || f.isPlayer); // the top three and whoever is playing, like the board in the match (Pat 2026-12-25)
  $('results').classList.toggle('crowd', top.length > 5 || g.players.length > 1);
  $('rBody').innerHTML = top.map(f => `<tr><td style="font-weight:700;color:${f.char.color === '#f7a8c4' ? '#c43a6c' : f.char.color}">${f.isPlayer ? (g.player2 ? `P${f.human} ` : '▶ ') : ''}${f.char.truck}</td><td class="n">${f.kills}</td><td class="n">${f.score.toLocaleString()}</td></tr>`).join('');
  if (g.stamps?.got.length) { const to = completion(inspectorUnlocked()).pct, n = g.stamps.got.length; card = { lot: g.level.id, lotName: g.level.name, got: [...g.stamps.got], from: Math.max(0, to - Math.max(1, Math.round(n * 1.25))), to, settled, /* a stamp is worth 1.25 of the 100 */ paper: !!end }; layCard($('rCard'), card); if (settled) openable(); } else $('rCard').innerHTML = '';
  show_('results');
}
let card = null; // this match's new Loyalty Card stamps, for the tally below to play
// after the points and the unlock boxes (Pat 2026-12-25): the card whooshes in from the right and gets its stamps. A newspaper ending has no room for it, so there it goes
// over the paper, gets stamped and leaves, and a line on the results card says what it was
function openable() { $('results').classList.add('ready'); $('rCard').insertAdjacentHTML('beforeend', `<p class="cs-open">${cardHint()}</p>`); }
async function playCard(live) {
  const c = card; if (!c || c.settled) return; await wait(250); if (!live()) return;
  $('results').classList.add('loy'); sfx.whoosh(); await wait(850); // everything else steps left, the card flies in
  if (!live()) return; await stampCard($('rCard'), c, live); if (!live()) return;
  if (!c.paper) openable(); await wait(1100); if (!live() || !c.paper) return; // a moment to look at it before the countdown starts
  $('rCard').className = 'away'; $('rStamps').innerHTML = `<b>New stamp${c.got.length > 1 ? 's' : ''}:</b> ${c.got.map(s => s.name).join(', ')} · Loyalty Card ${c.to}%<br><span class="cs-open">${cardHint()}</span>`; $('results').classList.add('ready');
}

// the last stop of the last unfinished story brings the Inspector in as well
function storyPrize(res, last) { if (last && STORIES.every(S => S.id === st.story.id || storyAt(S.id).done) && unlockInspector()) res.drivers.push('inspector'); return res; }
// a stop's results: won, or missed twice, moves on; the first miss gives you another go at it
function storyResults(S, SS, won, last) {
  S.tries = won ? 0 : (S.tries || 0) + 1; const sealed = STORIES.filter(x => x.id !== S.id && !storyOpen(x.id)), on = won || (S.tries >= 2 && !last), stop = SS.stops[S.stop], next = SS.stops[S.stop + 1];
  const at = on ? clearStop(S.id, S.stop, won) : storyAt(S.id), again = () => startStory(S.id, S.stop), go_ = () => startStory(S.id, S.stop + 1);
  $('rTour').innerHTML = SS.stops.map((o, k) => `<span class="${k === S.stop ? (won ? 'done' : 'lost') : at.best[k] === 'won' ? 'done' : at.best[k] ? 'lost' : ''}">${shortLot(stopLot(o))}</span>`).join('');
  const opens = sealed.find(x => storyOpen(x.id)) || (STORY_TEST && won && last ? STORIES[STORIES.indexOf(SS) + 1] : null); // the test copy shows the opening every time
  $('rMenu').textContent = 'Back to the Story'; $('rAgain').textContent = won ? 'Play this stop again' : 'Try it again'; rAction = { again, menu: () => quit() };
  if (won && last) { $('rTitle').textContent = 'The end!'; $('rLine').textContent = `${SS.name}: all ${SS.stops.length} stops. Read all about it.${opens ? ` ${ROSTER[driverIx(opens.id)].truck}'s story is open.` : ''}`; $('rAgain').textContent = 'Back to the stories'; rAction.again = () => quit(); if (opens) { opening = opens.id; $('rAgain').hidden = true; startAuto('Open the next story', () => quit(), 15); } return; } // long enough to read the paper
  $('rTitle').textContent = won ? `Stop ${S.stop + 1} of ${SS.stops.length}: done` : 'Not this time';
  $('rLine').textContent = won ? `Next: ${next.line}` : on ? `The road goes on without it. Next: ${next.line}` : `${stop.say}. ${last ? 'He is still out there.' : 'One more go, then the road moves on.'}`;
  if (on) startAuto(`Next stop: ${stopLot(next)}`, go_); else { $('rAgain').hidden = true; startAuto('Try it again', again); }
}
// After a one-off match. The match you just won with a driver who has a story counts as their first stop; anybody else is pointed at the
// first story they haven't finished. Straight after the warm-up the story is the big button with the clock on it, and the next regular match
// (label, go) the second one (Pat 2026-12-27: people finish 83% of story matches and 49% of regular ones). Later on it's the other way round:
// whoever chose regular matches isn't pushed again. Returns true when it took the big button
function offerStory(g, won, label, go) {
  const mine = storyOf(g.player.char.id), S = mine && storyOpen(mine.id) && !storyAt(mine.id).done ? mine : STORIES.find(x => storyOpen(x.id) && !storyAt(x.id).done); if (!S) return false;
  if (S === mine && won && !storyAt(S.id).stop) clearStop(S.id, 0, true);
  const at = storyAt(S.id), c = ROSTER[driverIx(S.id)], b = $('rStory'); b.hidden = false;
  const main = !!g.rules.starter, name = `Play ${c.truck}'s story`, note = `<small>${at.stop ? `${at.stop} of ${S.stops.length} done` : `${S.stops.length} short stops`}</small>`;
  const play = clock => { track('story_press', { driver: S.id, stop: at.stop + 1, main: main ? 1 : undefined, auto: clock === true ? 1 : undefined }); stopAuto(); endPlayNow(); startStory(S.id); };
  b.classList.toggle('alt', main);
  if (main) { b.textContent = label; b.onclick = () => { stopAuto(); nextGo = null; go(); }; startAuto(name, play, AUTO_SECS, note); }
  else { b.innerHTML = name + note; b.onclick = play; }
  return main;
}

// ---------- the points tally on the results card ----------
// Lines count in one by one, the bar fills, a level up stamps the badge, and anything it opens arrives as a
// mystery box that shakes and bursts. New drivers come last.
let tallyRun = 0;
const wait = ms => new Promise(r => setTimeout(r, ms));
const lvFrac = p => { const lv = PG.levelOf(p), a = PG.ptsForLevel(lv), b = PG.ptsForLevel(lv + 1); return { lv, f: (p - a) / (b - a), into: p - a, span: b - a }; };
async function tally(res) {
  const run = ++tallyRun, live = () => run === tallyRun && ended(), box = $('rProg'), un = $('rUnlocks');
  box.innerHTML = ''; un.innerHTML = ''; box.classList.toggle('many', res.players.length > 1);
  $('results').classList.toggle('unl', res.drivers.length > 0 || res.lots?.length > 0 || res.players.some(r => r.weapons.length)); // make room beside the card before the boxes arrive
  const cards = res.players.map(r => {
    const c = ROSTER.find(x => x.id === r.charId) || INSPECTOR, el = document.createElement('div'); el.className = 'pcard'; el.style.setProperty('--c', c.color);
    el.innerHTML = `<img class="face" alt="" src="${portraitURL(c.id)}"><div class="pin"><div class="pname"><b>${c.truck}</b><span class="plv">Lv <i>${r.lvA}</i></span><span class="ptitle">${PG.titleFor(r.lvA)}</span></div>
      <div class="pbar"><i></i><span class="pnum"></span></div><ul class="plines"></ul></div><b class="ptotal">+0</b>`;
    box.append(el); return { r, c, el };
  });
  const paint = (k, p) => { const { el } = cards[k], L = lvFrac(p); el.querySelector('.pbar i').style.width = (L.f * 100).toFixed(1) + '%'; el.querySelector('.pnum').textContent = `${Math.round(L.into).toLocaleString()} / ${L.span.toLocaleString()}`; return L.lv; };
  cards.forEach((x, k) => paint(k, x.r.before));
  await wait(700);
  await Promise.all(cards.map(async (x, k) => {
    let p = x.r.before, lv = x.r.lvA, total = 0;
    for (const [label, n] of x.r.lines) {
      if (!live()) return;
      x.el.querySelector('.plines').insertAdjacentHTML('beforeend', `<li><span>${label}</span><b>+${n}</b></li>`); if (!k) sfx.click();
      const from = p, to = p + n, t0 = performance.now(), dur = 260 + Math.min(500, n * 2);
      while (live()) {
        const u = Math.min(1, (performance.now() - t0) / dur); p = from + (to - from) * (1 - (1 - u) ** 2);
        x.el.querySelector('.ptotal').textContent = '+' + Math.round(total + (p - from)).toLocaleString();
        const now = paint(k, p);
        if (now > lv) { lv = now; levelUp(x, lv); }
        if (u >= 1) break; await new Promise(r => requestAnimationFrame(r));
      }
      total += n; await wait(220);
    }
  }));
  if (!live()) return;
  cards.forEach(x => { const n = PG.nextBox(x.r.charId); x.el.querySelector('.pin').insertAdjacentHTML('beforeend', `<p class="pnext">${n ? `Next ? at Lv ${n.level}: <b>${n.pts.toLocaleString()}</b> points to go` : 'Whole kit unlocked. The titles keep coming.'}</p>`); });
  const nd = PG.nextDriver(); if (nd) box.insertAdjacentHTML('beforeend', `<p class="pnext drv">Next sealed driver: <b>${nd.replace(/ \(/, '</b> (')}</p>`);
  // the unlocks: each flashes up in front as a big card, then drops into the stack beside the results card
  const show = [...cards.flatMap(x => x.r.weapons.map(w => () => weaponCard(x.c, w))), ...(res.lots || []).map(id => () => lotCard(id)), ...res.drivers.map(id => () => driverCard(id))];
  for (const f of show) { if (!live()) break; await wait(350); const it = f(); if (!it) continue; if (live()) await reveal(it.item, it.el); it.el.style.visibility = ''; }
  if (live()) await playCard(live); // last of all
  if (auto && live()) auto.tallied = true; // the countdown may go now
  paintRoster();
  function levelUp(x, lv) {
    x.el.querySelector('.plv i').textContent = lv; x.el.querySelector('.ptitle').textContent = PG.titleFor(lv);
    x.el.classList.remove('up'); void x.el.offsetWidth; x.el.classList.add('up'); sfx.ding();
  }
  // each builds its small card in the stack (hidden until the big one lands on it) and what the big one shows
  function stackCard(cls, color, mbox, kicker, name, line) {
    const el = document.createElement('div'); el.className = 'ucard open ' + cls; el.style.setProperty('--c', color); el.style.visibility = 'hidden';
    el.innerHTML = `<div class="mbox">${mbox}</div><div class="reveal"><small>${kicker}</small><b>${name}</b><span>${line}</span></div>`; un.append(el); return el;
  }
  function weaponCard(c, w) {
    const W = weaponById(w.id), kicker = `New ${PG.SLOTS[w.slot].name} weapon · ${c.truck}`, line = first(W.blurb);
    const art = document.createElement('div'); art.className = 'rv-wpn'; art.innerHTML = `<img alt="" src="${portraitURL(c.id)}"><em>${PG.SLOTS[w.slot].name}</em>`;
    return { el: stackCard('', c.color, '<i>?</i>', kicker, W.name, line), item: { kind: 'weapon', color: c.color, kicker: `New ${PG.SLOTS[w.slot].name} weapon`, name: W.name, line: `${line} Lv ${w.level} with ${c.truck}.`, art } };
  }
  function lotCard(id) {
    const L = LEVELS.find(l => l.id === id); if (!L) return null;
    const art = document.createElement('canvas'); art.width = 600; art.height = 400; L.art(art.getContext('2d'), 600, 400);
    const thumb = `<canvas width="120" height="80"></canvas>`, el = stackCard('lot', '#ffc928', thumb, 'New lot unsealed', L.place, L.name);
    el.querySelector('canvas').getContext('2d').drawImage(art, 0, 0, 120, 80);
    return { el, item: { kind: 'lot', color: '#ffc928', kicker: 'New lot unsealed', name: L.place, line: `${tr(L.name)}${dense() ? '。' : '. '}${first(L.blurb)}`, art } };
  }
  function driverCard(id) {
    const c = ROSTER.find(x => x.id === id); if (!c) return null;
    const art = document.createElement('img'); art.alt = ''; art.src = portraitURL(c.id);
    return { el: stackCard('driver', c.color, `<img alt="" src="${portraitURL(c.id)}">`, 'New driver unsealed', c.truck, `${c.driver} is in the lot.`), item: { kind: 'driver', color: c.color, kicker: 'New driver unsealed', name: c.truck, line: `${c.driver} is in the lot.`, art } };
  }
}

// two to four views, one canvas: each gets its own camera and glow. The sun's shadow box slides over to each player for their view.
function renderSplit() {
  const H = innerHeight, sun = game.sun, base = game.player.truck.center(); R.setScissorTest(true);
  game.players.forEach((f, k) => {
    const [x, y, w, h] = viewRect(k), gy = H - y - h;
    let d = null; if (k && sun?.castShadow) { d = f.truck.center().sub(base); d.y = 0; sun.position.add(d); sun.target.position.add(d); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); }
    R.setViewport(x, gy, w, h); R.setScissor(x, gy, w, h); comps[k].render();
    if (d) { sun.position.sub(d); sun.target.position.sub(d); sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); }
  });
  if (splitN === 3) { const [x, y, w, h] = viewRect(3); R.setViewport(x, H - y - h, w, h); R.setScissor(x, H - y - h, w, h); R.setClearColor('#120b16'); R.clear(); } // the spare quarter: the scoreboard sits on it
  R.setViewport(0, 0, innerWidth, innerHeight); R.setScissorTest(false);
}

// ---------- main loop ----------
const clock = new THREE.Timer(); clock.connect(document);
const sim = { dtMax: 1 / 20, sub: 4 }; // a frame never moves the game more than 50 ms (3 physics steps): below 20 fps it slows down rather than tunnelling
const perf = { upd: 0, ren: 0, maxUpd: 0, maxRen: 0, calls: 0, tris: 0, programs: 0 };
let hudT = 0, menuT = 0;
const photo = { pos: null, look: null, freeze: false }; // __fh.photo: park the camera somewhere (and optionally stop the clock) for screenshots
frame.n = 0;
// The page around the game (a site's chat box, a cookie notice, a click beside the frame) or another window has the keyboard: every
// key was silently lost and the truck sat there being shot at. Now the match waits, like a pause, and says to click.
const keysLost = { on: false, since: 0,
  tick() {
    const live = !!game && screen === 'hud' && !paused && !notes.open && !game.over && !intro?.wait && (intro?.phase !== 'fly' || st.straight), now = performance.now();
    if (!live || game.players.length > 1 || input.hears) this.since = 0; else this.since ||= now;
    const on = !!this.since && now - this.since > 200; if (on === this.on) return; // a blink doesn't count
    this.on = on; $('hClick').hidden = !on; if (on) game.lostKeys = (game.lostKeys || 0) + 1;
  } };
function frame(ts) {
  requestAnimationFrame(frame); if (away.on) { clock.update(ts); clock.getDelta(); return; } // Y8 only
  if (!court && !game && (loadCover.on || sidewaysUp())) return; // a first visit: nothing to see behind the loading card (or the turn-your-phone card) yet
  if (loadCover.clearing) return; // between two matches on a phone: drawing now would bring the garage back
  drawn.now = performance.now(); if (drawn.now > drawn.next) { drawn.next = drawn.now + 5000; try { sweepDrawn(); } catch (e) { console.warn('sweep', e); } }
  // the results card has its sting first, then music again (it used to stay silent for the whole tally and countdown). A phone gets the
  // lot's own song back there: decoding the menu song takes 50 MB, at the very moment iPhones run out
  if (audioReady() && !loadCover.pending && !(ended() && performance.now() - results.at < 3500)) { const want = game && (!ended() || LOWMEM) ? songOf() : 'menu'; if (music.name !== want || music.playing !== want) music.play(want); } // while a match loads, whatever is playing plays on
  if (!game && (screen === 'drivers' || screen === 'loadout')) music.warm(songOf()); // the lot is picked: its song is ready by the time it's needed
  soundAsk();
  if (audioReady()) { const amb = game && !ended() ? LEVELS[st.level]?.id : undefined; if (ambience.name !== amb) amb ? ambience.play(amb) : ambience.stop(); }
  if (audioReady()) { const wx = game?.storm && !ended() ? game.storm.kind : undefined; if (weatherAudio.kind !== wx) wx ? weatherAudio.start(wx) : weatherAudio.stop(); }
  keysLost.tick(); const still = paused || keysLost.on;
  cgPlaying(!!game && screen === 'hud' && !still && !game.over); // CrazyGames gameplay start/stop (no-op elsewhere)
  document.documentElement.classList.toggle('driving', !!game && screen === 'hud' && !still && !notes.open && !touch.shown); // no mouse pointer while you drive; menus, pause and the note card bring it back
  clock.update(ts); const rawDt = Math.max(0, clock.getDelta()), dt = Math.min(rawDt, sim.dtMax); adaptRes(rawDt);
  perf.gap = Math.max((perf.gap || 0) * .97, rawDt * 1000); tickAuto(Math.min(rawDt, .1));
  if (sw2Diag.on) sw2Diag(rawDt); else sw2Diag.el?.remove();
  rumble.live = !!game && screen === 'hud' && !still && !photo.freeze && !(intro && intro.phase === 'fly'); rumble.level = SET.rumble ?? 1; rumble.tick(); // last frame's shakes go out to the pads
  if (game) game.fx.budget = Math.min(res.fx || 5200, game.light ? 800 : res.rung >= res.rungs.length - 2 ? 1600 : res.pr < 1.2 && res.rung > baseRung() ? 3000 : 5200); // a struggling GPU gets fewer, not slower, particles
  touch.show(!!game && screen === 'hud' && !paused && intro?.phase !== 'fly' && !input.padName && game.players.length === 1);
  const inp = input.poll(); refreshGlyphs();
  if (touch.pauseHit) { touch.pauseHit = false; if (screen === 'hud' && !paused) pause(true); } if (screen === 'controls') { const t = sw2.status || (!sw2.live && input.pads.some(p => p.raw) ? 'Your Switch 2 controller is working through Chrome, which can\'t make it rumble. Click Switch 2: USB-C once for rumble.' : ''); if ($('sw2Status').textContent !== t) $('sw2Status').textContent = t; } if (screen === 'title') paintSw2Title(); if (screen === 'pause') $('pRumble').hidden = !(noRumble() && sw2.supported);
  if (game) game.players.forEach((f, k) => { const q = input.ps[k]; if (q && !!q.report !== HS[k].held) { HS[k].held = !!q.report; if (screen === 'hud') $('hReport' + sfxOf(k)).hidden = !HS[k].held; hudT = 0; } });
  if (game && screen === 'hud' && !paused) game.players.forEach((f, k) => { const q = input.ps[k], on = !!q?.honk; if (on && !HS[k].honk && f?.truck) sfx.honk(f.truck.center(), f.char?.id); HS[k].honk = on;
    const v = !!q?.view; if (v && !HS[k].view && !intro) { cabOn[k] = !cabOn[k]; if (k === 0) { SET.cab = cabOn[0]; persist('fryhard.settings', JSON.stringify(SET)); } } HS[k].view = v; }); // cab view / chase view
  if (NOTES_ON) { const on = !!inp.note; if (on && !frame.notePrev) { if (notes.open) notes.save(); else if (game && screen === 'hud' && !intro && !game.over) notes.request(); } frame.notePrev = on; }
  const n = { ...inp.nav };
  if (revealing()) { if (n.ok || n.back || n.start || n.select || inp.fire1) revealSkip(); for (const k in n) n[k] = false; } // an unlock card is up: buttons skip it, nothing reaches the results card behind
  if (notes.open) notes.pad(n); /* the note card has the controls */ else if (screen !== 'hud' || n.start || n.select) { if (Object.values(n).some(Boolean)) { unlockAudio(); nav(n); } }
  if (screen === 'controls') { const p = input.pads[0], y = p?.axes[1] || 0, x = p?.axes[0] || 0; $('stickRead').textContent = `${p ? `Left stick: ${Math.abs(y) < .3 && Math.abs(x) < .3 ? 'centred' : Math.abs(y) > Math.abs(x) ? (y < 0 ? 'up' : 'down') : (x < 0 ? 'left' : 'right')} (${x.toFixed(2)}, ${y.toFixed(2)}) · gas ${(p.buttons[7]?.value || 0).toFixed(1)} brake ${(p.buttons[6]?.value || 0).toFixed(1)} · ${p === sw2.pad ? SW2_HOW[sw2.how] || 'Switch 2 link' : p.raw ? 'raw view' : 'pad'}${p === sw2.pad ? ` · rumble ${sw2.rumbleErr ? 'refused' : sw2.rumbleOk ? 'ok' : 'idle'}` : ''} · ` : ''}build ${new Date(__BUILD__).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`; }
  if (screen === 'controls') document.querySelectorAll('#ctlLive dt').forEach(e => { const a = e.dataset.a; e.classList.toggle('lit', !!({ gas: inp.throttle > .1, brake: inp.throttle < -.1, steer: Math.abs(inp.steer) > .1, look: Math.abs(inp.camX) + Math.abs(inp.camY) > .1, fire1: inp.fire1, fire2: inp.fire2, sig: inp.special, hand: inp.brake, flip: inp.flip, honk: inp.honk, view: inp.view, boost: inp.boost, report: inp.nav.select, pause: inp.nav.start })[a]); });
  if (game && rp.scene === game.S) {
    if (game._envJob && !intro?.wait) tickWaterEnv(game, R); else if (game._paintJob && !intro?.wait) tickPaintEnv(game, R); // the water's reflection snapshot, a face at a time, once shaders are built
    if (intro?.phase === 'fly' && (inp.nav.ok || inp.nav.start || inp.fire1 || inp.fire2 || inp.special || inp.boost || Math.abs(inp.throttle) > .5 || Math.abs(inp.steer) > .5)) { skipIntro(); /* W counts: someone trying to drive isn't watching the fly-over */ inp.nav = {}; }
    if (!still && !ended() && !photo.freeze) {
      if (!game.hold && game.moveAt == null && Math.abs(inp.throttle) > .3) game.moveAt = Math.round(game.live * 10) / 10;
      if (!intro?.wait && !game.over && light.tick(rawDt, intro?.phase || 'play', res.rung >= res.rungs.length - 2 || perf.upd > rawDt * 600)) lighten_();
      statFrame(rawDt); audioOff(rawDt); crumb(() => crumbOf(intro?.wait ? 'warmup' : intro?.phase === 'fly' ? 'flyover' : 'play')); inp.substeps = sim.sub; const t0 = performance.now(); game.update(game.over?.pos && game.time - game.over.at < 1.2 ? dt * .3 : dt * game.timeK(rawDt), inp, input.ps); perf.upd = perf.upd * .9 + (performance.now() - t0) * .1; perf.maxUpd = Math.max(perf.maxUpd * .995, performance.now() - t0);
      if (game.flash > 0) game.flash -= dt;
      if (game.over && game.time - game.over.at > 3.5) results();
    }
    const fin = !!game.over?.pos && !ended(); $('hud').classList.toggle('finale', fin);
    if (fin) finaleCam(Math.min(rawDt, .1));
    else if (ended()) { /* the world is frozen behind the results card: hold the camera where the finale left it */ }
    else if (photo.pos) { gameCam.position.copy(photo.pos); gameCam.lookAt(photo.look); } // test hook: a fixed camera for screenshots
    else if (!(intro && !paused && introCam(Math.min(rawDt, .1)))) { chaseCam(still ? 0 : dt, inp, 0); for (let k = 1; k < game.players.length; k++) chaseCam(still ? 0 : dt, input.ps[k] || {}, k); }
    rushFrame(cams, dt, still || ended()); game.wind.tick(windN());
    cabFrame(); // a cab nobody looked out of this frame (finale, intro, death) is packed away
    const fc = window.__fh?.freeCam; if (fc) { gameCam.position.set(...fc.pos); gameCam.lookAt(...fc.look); } // test hook: park the camera anywhere
    const views = intro?.phase !== 'fly' && !fin ? game.players.length : 1; if (views !== splitN) layout(views);
    { const c = rp.camera; listen(c.position, new THREE.Vector3().setFromMatrixColumn(c.matrixWorld, 0)); }
    if ((hudT -= dt) <= 0 && !ended()) { hudT = .1; hud(); }
    if (screen === 'hud' && !intro) game.players.forEach((f, k) => radar(f, sfxOf(k), cams[k]));
  } else {
    if (!loadCover.on) ladder('menu'); perf.upd = 0;
    menuT += dt; turntable.rotation.y += dt * .35; tickDrops(dt);
    const sel = showTrucks[st.driver];
    if (screen === 'title' || screen === 'mode' || screen === 'battle' || screen === 'levels' || screen === 'controls' || screen === 'card') {
      placeTrucks('court'); rp.scene = court.scene; court.update(Math.min(dt, .05)); court.camera(menuCam, menuT);
    } else {
      placeTrucks('show'); rp.scene = show;
      sel.m.root.position.set(0, sel.m.lift + .2, 0); sel.m.root.rotation.y = turntable.rotation.y;
      menuCam.position.set(-6.2, 4, 11.5); menuCam.lookAt(-2.9, 1.3, 0);
    }
    showLights.neon.material.color.setScalar(1.7 + (Math.sin(menuT * 23) > .97 ? -1.25 : 0)); // the neon flickers
  }
  if (game && rp.scene === game.S) fitSun();
  tickLens(game && rp.scene === game.S && !still ? rawDt : 0); if (!(game && rp.scene === game.S)) lensPass.forEach(p => p.enabled = false);
  const live = game && rp.scene === game.S; if (live) updateScene(game.S, game.cams || [gameCam]); // once for the whole frame: the culling, the batches and every view drawn below all read it
  if (live) { tickLod(game.S, game.cams || [gameCam]); tickCull(game.S, splitN > 1 ? game.cams : [gameCam]); game.goo?.flush(R); batchTick(rawDt); }
  if (!live && rp.scene === court?.scene) { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = court.fresh-- > 0; } // nothing in the court moves
  else if (res.shadowEvery > 1) { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = ++frame.n % res.shadowEvery === 0; } else R.shadowMap.autoUpdate = true;
  if (live) game.S.matrixWorldAutoUpdate = false;
  gpuBegin(); R.info.reset(); const r0 = performance.now(); if (game && intro?.wait && rp.scene === game.S) { /* shaders still compiling behind the title card: drawing now would block on them */ } else { if (live) leafOff(game.S); try { if (splitN > 1 && game) renderSplit(); else comp.render(); } finally { leafOn(); } } if (notes.want) notes.frameDrawn(R.domElement); perf.ren = perf.ren * .9 + (performance.now() - r0) * .1; perf.maxRen = Math.max(perf.maxRen * .995, performance.now() - r0);
  if (live) { game.S.matrixWorldAutoUpdate = true; slimShadow(R, game.sun); }
  loadCover.tick();
  if (game && screen === 'hud' && rp.scene === game.S && !intro?.wait) pops.draw(Array.from({ length: splitN }, (_, k) => { const [x, y, w, h] = viewRect(k); return { cam: cams[k], rect: [x, y, w, h], k, ...sights(k) }; }), Math.min(2, devicePixelRatio || 1)); else pops.clear();
  perf.calls = R.info.render.calls; perf.tris = R.info.render.triangles; perf.programs = R.info.programs?.length;
  gpuEnd(); perfHud(rawDt);
  if (game && screen === 'hud' && !paused && !intro?.wait) { const A = perfAcc; A.n++; A.cpu += perf.upd + perf.ren; A.upd += perf.upd; A.calls += perf.calls; if (GPUQ?.ms) { A.gpu += GPUQ.ms; A.gn++; } }
}
// F9: a corner readout of what the Switch 2 Pro sends back (and the rumble going out), for "the triggers stopped" reports
function sw2Diag(dt) {
  const S = sw2Diag; S.acc = (S.acc || 0) + dt; if (S.acc < .25) return;
  const D = sw2.diag, el = S.el || (S.el = Object.assign(document.createElement('pre'), { id: 'sw2Diag' }));
  if (!el.isConnected) { Object.assign(el.style, { position: 'fixed', right: '8px', bottom: '8px', zIndex: 99, margin: 0, padding: '6px 9px', font: '12px/1.35 ui-monospace, Menlo, monospace', color: '#eaffea', background: 'rgba(0,0,0,.7)', pointerEvents: 'none' }); document.body.append(el); }
  const per = k => Math.round((D[k] - (S['p' + k] || 0)) / S.acc); const ids = Object.entries(D.ids).map(([k, v]) => `0x${(+k).toString(16)}:${v}`).join(' ');
  const p = input.pads[0], q = input.ps[0];
  el.textContent = `SW2 ${sw2.live ? 'live' : 'NOT live'} · in ${per('n')}/s (${ids}) len ${D.len}\nbytes b3 ${D.b3.toString(2).padStart(8, '0')} b4 ${D.b4.toString(2).padStart(8, '0')} (ZR=b3 0x20, ZL=b4 0x20)\n` +
    `rumble out ${per('sent')}/s ${sw2.rumbleErr ? 'ERR ' + sw2.rumbleErr : sw2.rumbleOk ? 'ok' : ''} · pad0 ${p === sw2.pad ? SW2_HOW[sw2.how] || 'Switch 2 link' : p?.raw ? 'raw' : p ? 'other' : 'none'} of ${input.pads.length} · throttle ${(q?.throttle || 0).toFixed(2)}`;
  el.textContent += ` · re-woken ${D.rewakes}`;
  S.pn = D.n; S.psent = D.sent; S.acc = 0;
}
addEventListener('keydown', e => { if (e.code === 'F9') { sw2Diag.on = !sw2Diag.on; e.preventDefault(); } });
// match averages for the anonymous stats: is a slow machine short of CPU or of GPU, and how far down the ladder did it go?
const perfAcc = { n: 0, cpu: 0, upd: 0, calls: 0, gpu: 0, gn: 0 };
// what player one had done in the match so far, on every match_end (a closed tab included: before Dec 2026 those
// carried no wrecks or deaths, so nobody could tell why players left a minute in). st.prevStats = the match a
// restart just replaced, which newGame() has already torn down when matchStart reports it.
const fightStats = g => { if (!g?.stat) return {}; const s = g.stat, p = g.player;
  return { kills: p.kills, deaths: p.deaths, live_secs: Math.round(g.live), dealt: Math.round(s.dealt), taken: Math.round(s.taken), first_hit: s.hit1 ?? undefined, first_wreck: s.wreck1 ?? undefined, first_death: s.died1 ?? undefined, go_secs: g.goAt, first_gas: g.moveAt, /* pressing play to BATTLE!, and BATTLE! to the first gas */ keys_lost: g.lostKeys || undefined, starter: g.rules.starter ? 1 : undefined, light: light.from || undefined, rivals_end: light.from ? g.fighters.filter(f => !f.isPlayer).length : undefined }; };
setPerfSource(() => {
  const fight = st.prevStats || fightStats(game); st.prevStats = null;
  const A = perfAcc, out = { gpu: GPU, dpr: Math.round(devicePixelRatio * 100) / 100, cores: navigator.hardwareConcurrency || undefined, rung_end: res.rungs[res.rung].step, rung_low: res.rungs[res.low].step, rungs: res.rungs[res.rungs.length - 1].step + 1, rich: baseRung() ? +!!res.rungs[res.rung].rich : undefined, scale_end: res.pr, // rungs are numbered from the plain top one, as before the extras
    cpu_ms: A.n ? Math.round(A.cpu / A.n * 10) / 10 : undefined, upd_ms: A.n ? Math.round(A.upd / A.n * 10) / 10 : undefined, gpu_ms: A.gn ? Math.round(A.gpu / A.gn * 10) / 10 : undefined, draws: A.n ? Math.round(A.calls / A.n) : undefined };
  A.n = A.cpu = A.upd = A.calls = A.gpu = A.gn = 0; res.low = res.rung; return { ...fight, ...out, ...audioStats() };
});

// ---------- F3: performance readout ----------
// Frame rate, where the time goes (game logic, draw submission, and the graphics card itself where Chrome exposes
// EXT_disjoint_timer_query), draw calls, triangles and render scale. For "it feels choppy" reports from real machines.
const GPUQ = (() => { const gl = R.getContext(), ext = gl.getExtension?.('EXT_disjoint_timer_query_webgl2'); return ext ? { gl, ext, live: [], cur: null, ms: 0 } : null; })();
function gpuBegin() { if (!GPUQ || GPUQ.cur) return; const { gl, ext } = GPUQ; const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); GPUQ.cur = q; }
function gpuEnd() {
  if (!GPUQ) return; const { gl, ext } = GPUQ;
  if (GPUQ.cur) { gl.endQuery(ext.TIME_ELAPSED_EXT); GPUQ.live.push(GPUQ.cur); GPUQ.cur = null; }
  const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
  while (GPUQ.live.length && gl.getQueryParameter(GPUQ.live[0], gl.QUERY_RESULT_AVAILABLE)) {
    const q = GPUQ.live.shift(); if (!disjoint) GPUQ.ms = GPUQ.ms * .9 + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 * .1; gl.deleteQuery(q);
  }
  if (GPUQ.live.length > 8) GPUQ.live.splice(0, GPUQ.live.length - 8).forEach(q => gl.deleteQuery(q));
}
function perfHud(rawDt) {
  if (!perfHud.on) return; const P = perfHud; P.acc = (P.acc || 0) + rawDt; P.n = (P.n || 0) + 1; P.worst = Math.max(P.worst || 0, rawDt);
  if (P.acc < .5) return;
  const el = P.el || (P.el = Object.assign(document.createElement('pre'), { id: 'perfHud' }));
  if (!el.isConnected) { Object.assign(el.style, { position: 'fixed', left: '8px', top: '8px', zIndex: 99, margin: 0, padding: '6px 9px', font: '12px/1.35 ui-monospace, Menlo, monospace', color: '#eaffd8', background: 'rgba(0,0,0,.62)', borderRadius: '6px', pointerEvents: 'none', whiteSpace: 'pre' }); document.body.appendChild(el); }
  const ms = P.acc / P.n * 1000, px = R.domElement.width * R.domElement.height;
  el.textContent = `${Math.round(1000 / ms)} fps  ${ms.toFixed(1)} ms  (worst ${Math.round(P.worst * 1000)} ms)\n` +
    `game ${perf.upd.toFixed(1)} ms  draw ${perf.ren.toFixed(1)} ms  gpu ${GPUQ ? GPUQ.ms.toFixed(1) + ' ms' : 'n/a'}${res.held ? '  (browser holds 30 fps)' : ''}\n` +
    `${perf.calls} draws (trucks ${batchStats.hosts} in ${batchStats.batches})  ${(perf.tris / 1e6).toFixed(2)} M tris  ${perf.programs} shaders  ${cullStats.culled}/${cullStats.list} specks off\n` +
    `scale ${res.pr.toFixed(2)}  ${(px / 1e6).toFixed(1)} M px  ${SET.gfx} rung ${res.rung + 1}/${res.rungs.length}  gpu ${GPU}  lod ${lodStats.swaps ? 'on' : 'off'}`;
  P.acc = 0; P.n = 0; P.worst = 0;
}
perfHud.on = /[?&]perf\b/.test(location.search);
addEventListener('keydown', e => { if (e.code === 'F3' || e.code === 'Backquote') { perfHud.on = !perfHud.on; if (!perfHud.on) perfHud.el?.remove(); e.preventDefault(); } });

// ---------- boot ----------
const langReady = Promise.race([setLang(SET.lang), new Promise(r => setTimeout(r, 4000))]); // a slow line never holds the game up: the words follow when they're here
{ const s = document.querySelector('#ldTruck svg'); if (s) $('mload').querySelector('.rig').append(s.cloneNode(true)); } // the boot loader's truck drives the match loader too
(async () => {
  // the boot runs in steps with a bar under "Heating the fryer": each step gets a frame to show its progress
  const total = 9; let done = 0;
  const step = async (w, fn) => { try { await fn(); } catch (e) { console.warn('boot step', e); } done += w; window.__load?.(done / total); await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };
  await step(2, () => Promise.race([Promise.all(['400 40px Bungee', '400 40px "Bungee Shade"', '700 20px Rubik', '700 20px "Courier Prime"', '400 20px "Permanent Marker"'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {})); // fonts are a nice-to-have
  await langReady; // the postcards are painted with their lettering on
  await step(2, () => { grain(); groundDetail(); markTexture(); }); // the ground's close-up detail and the tyre-mark prints, made once for every match
  await step(3, () => buildShowroom());
  const first = firstVisit(); await step(1, () => { if (!first) ensureCourt(); });
  await step(1, () => { if (closeUps()) { garageEnv(R); dressTruck(showTrucks.map(s => s.m.root)); } sharpen(show); });
  rp.scene = show; rp.camera = menuCam; bloom.threshold = 1.35;
  primeAudio(first ? null : 'menu');
  show_('title'); refreshGlyphs(); renderControls(); cgLoaded(); if (sidewaysUp()) track('rotate_prompt');
  if (first) { straightIn(); $('loading')?.remove(); } // the match loader takes over from the boot loader
  else (window.__loadDone?.() || Promise.resolve()).then(() => $('loading')?.remove()); // the truck finishes its run over the title
  requestAnimationFrame(frame);
})();
applySettings();
startY8(l => { if (!SET.lang && LANGS[l]) setLang(l); }); // picking a language on the Controls page still wins
watchAway(on => { if (on && game && screen === 'hud' && !paused && !game.over && !intro) pause(true); hush(on); });
window.__fh = { i18n: { missing: _missing, set: setLang }, trees: { KINDS: TREE_KINDS, plantTree, PLANTS, planting }, stamps: { STAMPS, hasStamp, resetStamps, completion }, openCard, pops, rushOf, RUSH, resetCoach, get coach() { return coach; }, cloud, parkedCar, CAR_TYPES, progress: PG, batchStats, bareStats, cullStats, applyRung, GPU, cabOn, cabRig, rich, walk, drawn, sweepDrawn, camGuard, camInside, lodStats, metrics: _metrics, photo, gameCam, lens, gameCam2, cams, comp, comp2, get splitOn() { return splitN > 1; }, get splitN() { return splitN; }, get battle() { return BATTLE; }, get intro() { return intro; }, skipIntro, bloom, st, sim, perf, res, R, get screen() { return screen; }, go, startMatch, togglePick, pickDriver, input, rumble, sw2, game: null, meterRead, ambience, music, sfx, audio: { health: audioHealth, poison: _poisonForTest, samples: sampleGroups, buses: busLevels, graph: _graph } };
