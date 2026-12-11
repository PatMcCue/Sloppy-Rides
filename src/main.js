import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { FX, sfx, unlockAudio, engineSound } from './fx.js';
import { Truck } from './truck.js';
import { buildElJefe } from './vehicles/eljefe.js';
import { toon, chrome, paint, addOutline } from './kit.js';

const $ = id => document.getElementById(id);
// ---------- renderer, scene, post ----------
const R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(innerWidth, innerHeight);
R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = .85;
$('stage').appendChild(R.domElement);
const S = new THREE.Scene(); S.background = new THREE.Color('#150f19'); S.fog = new THREE.Fog('#150f19', 45, 130);
const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), .04).texture; S.environmentIntensity = .35;
const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 400); cam.position.set(9, 5.5, 11);
const comp = new EffectComposer(R); comp.addPass(new RenderPass(S, cam));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), .6, .45, 1.05); comp.addPass(bloom); comp.addPass(new OutputPass());
const ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true; ctl.maxPolarAngle = 1.45; ctl.minDistance = 5; ctl.maxDistance = 40; ctl.target.set(0, 1, 0);
addEventListener('resize', () => { R.setSize(innerWidth, innerHeight); comp.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); });

// ---------- lights: moonlight, carnival glow, two floodlight towers ----------
S.add(new THREE.HemisphereLight('#7a6cd8', '#2a1a10', .55));
const moon = new THREE.DirectionalLight('#c8c0ff', .9); moon.position.set(18, 30, 12); moon.castShadow = true;
Object.assign(moon.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, far: 80 }); moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -.0004; moon.shadow.normalBias = .02;
S.add(moon, moon.target);

// ---------- physics world ----------
const W = new CANNON.World({ gravity: new CANNON.Vec3(0, -20, 0) });
W.broadphase = new CANNON.SAPBroadphase(W); W.allowSleep = true; W.solver.iterations = 12;
const mats = { ground: new CANNON.Material('ground'), chassis: new CANNON.Material('chassis'), debris: new CANNON.Material('debris'), prop: new CANNON.Material('prop') };
W.defaultContactMaterial.friction = .4;
W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.chassis, { friction: .25, restitution: .05 }));
W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.debris, { friction: .55, restitution: .3 }));
W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, mats.prop, { friction: .5, restitution: .15 }));
const slide = new CANNON.Material('slide'); W.addContactMaterial(new CANNON.ContactMaterial(mats.ground, slide, { friction: .01, restitution: 0 }));
const floorB = new CANNON.Body({ mass: 0, material: mats.ground }); floorB.addShape(new CANNON.Plane()); floorB.quaternion.setFromEuler(-Math.PI / 2, 0, 0); floorB.collisionFilterGroup = 2; W.addBody(floorB);

// ---------- the lot ----------
const asphalt = paint(512, 512, (g, w, h) => {
  g.fillStyle = '#2b2830'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const c = 30 + Math.random() * 40; g.fillStyle = `rgba(${c},${c - 2},${c + 4},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  g.strokeStyle = 'rgba(10,8,10,.6)'; g.lineWidth = 2;
  for (let i = 0; i < 5; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { x += (Math.random() - .5) * 60; y += (Math.random() - .5) * 60; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 3; i++) { const gr = g.createRadialGradient(0, 0, 0, 0, 0, 40); gr.addColorStop(0, 'rgba(5,5,8,.5)'); gr.addColorStop(1, 'rgba(5,5,8,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h); g.scale(1.6, 1); g.fillStyle = gr; g.fillRect(-60, -40, 120, 80); g.restore(); }
});
asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping; asphalt.repeat.set(24, 24);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: asphalt, roughness: .92, envMapIntensity: .2 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; S.add(floor);
const paintLines = new THREE.MeshStandardMaterial({ color: '#e9dfc4', roughness: .8 });
for (let i = -3; i <= 3; i++) for (const z of [-11, 11]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.18, 6), paintLines); l.rotation.x = -Math.PI / 2; l.position.set(i * 4.5, .005, z); l.receiveShadow = true; S.add(l); }
const lotSign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshStandardMaterial({ transparent: true, roughness: .8, map: paint(1024, 256, (g, w, h) => {
  g.font = '900 170px Bungee, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,201,40,.85)'; g.fillText('TEST LOT', w / 2, h / 2 + 10);
}) }));
lotSign.rotation.x = -Math.PI / 2; lotSign.position.set(0, .006, -14); S.add(lotSign);

const dyn = []; // physics props kept in sync: {obj, body, life?, float?}
function addProp(obj, body) { S.add(obj); W.addBody(body); obj.castShadow = true; dyn.push({ obj, body }); return { obj, body }; }
function staticBox(mesh, hx, hy, hz) { S.add(mesh); const b = new CANNON.Body({ mass: 0, material: mats.ground }); b.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz))); b.position.copy(mesh.position); b.quaternion.copy(mesh.quaternion); W.addBody(b); }

// jump ramp
const rampTex = paint(256, 512, (g, w, h) => { g.fillStyle = '#c98a3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(90,50,20,.35)'; g.fillRect(0, i * 13 + Math.random() * 4, w, 2); }
  g.fillStyle = '#ffc928'; g.fillRect(0, 0, 18, h); g.fillRect(w - 18, 0, 18, h); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#111' : '#ffc928'; g.fillRect(0, i * 14, w, 14); } });
const ramp = new THREE.Mesh(new THREE.BoxGeometry(5, .4, 9), [toon('#8a5a24'), toon('#8a5a24'), toon('#fff', { map: rampTex }), toon('#5a3a14'), toon('#8a5a24'), toon('#8a5a24')]);
ramp.rotation.x = -.3; ramp.position.set(0, 1.15, 24); ramp.castShadow = ramp.receiveShadow = true; addOutline(ramp, .03); staticBox(ramp, 2.5, .2, 4.5);
// concrete barriers
const jersey = paint(256, 64, (g, w, h) => { g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8352a' : '#f4efe4'; g.save(); g.translate(i * 32, 0); g.transform(1, 0, -.5, 1, 0, 0); g.fillRect(0, 20, 32, 22); g.restore(); } });
for (const [x, z, r] of [[-13, 6, .3], [-14, -4, -.2], [14, -10, .9]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(5, 1.1, .8), toon('#fff', { map: jersey })); m.position.set(x, .55, z); m.rotation.y = r; m.castShadow = m.receiveShadow = true; addOutline(m); staticBox(m, 2.5, .55, .4);
}
// knock-over-able stuff: hay bales, cones, oil drums
const hayTex = paint(128, 64, (g, w, h) => { g.fillStyle = '#d9ae55'; g.fillRect(0, 0, w, h); for (let i = 0; i < 300; i++) { g.strokeStyle = `rgba(${140 + Math.random() * 80},${100 + Math.random() * 50},30,.6)`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 20, y + (Math.random() - .5) * 6); g.stroke(); } g.fillStyle = '#7a4a1a'; g.fillRect(w * .3, 0, 3, h); g.fillRect(w * .7, 0, 3, h); });
const hayMat = toon('#fff', { map: hayTex });
for (let k = 0; k < 9; k++) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, .7, .8), hayMat); m.receiveShadow = true; addOutline(m, .02);
  const b = new CANNON.Body({ mass: 25, material: mats.prop }); b.addShape(new CANNON.Box(new CANNON.Vec3(.65, .35, .4)));
  b.position.set(11 + (k % 3) * 1.32, .36 + Math.floor(k / 3) * .71, 5); b.allowSleep = true; b.sleepSpeedLimit = .3; addProp(m, b); b.sleep();
}
const coneMat = toon('#ff6a1a'), stripeMat = toon('#f4efe4');
for (let k = 0; k < 7; k++) {
  const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(.22, .7, 16), coneMat); c.position.y = .05; const band = new THREE.Mesh(new THREE.CylinderGeometry(.12, .15, .12, 16), stripeMat); band.position.y = .05; const base = new THREE.Mesh(new THREE.BoxGeometry(.5, .06, .5), toon('#222')); base.position.y = -.3;
  g.add(c, band, base); addOutline(c, .015);
  const b = new CANNON.Body({ mass: 3, material: mats.prop }); b.addShape(new CANNON.Cylinder(.1, .24, .66, 8)); b.position.set(-6 + k * 2.2, .34, 16); addProp(g, b);
}
const drumTex = paint(64, 128, (g, w, h) => { g.fillStyle = '#b4261d'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a1510'; g.fillRect(0, h * .3, w, 4); g.fillRect(0, h * .7, w, 4); for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(60,30,10,.4)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); } });
for (const [x, z] of [[-9, -12], [-8.3, -12.6], [-8.6, -11.4]]) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.2, 18), toon('#fff', { map: drumTex })); addOutline(m, .02);
  const b = new CANNON.Body({ mass: 40, material: mats.prop }); b.addShape(new CANNON.Cylinder(.42, .42, 1.2, 12)); b.position.set(x, .6, z); addProp(m, b);
}

// ---------- backdrop: fence of carnival lights, floodlight towers, ferris wheel ----------
const bulbs = ['#ff3b3b', '#ffc928', '#7fd6ff', '#57e08a'].map(c => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.2) }));
const bulbGeo = new THREE.SphereGeometry(.12, 8, 8);
for (let i = 0; i < 140; i++) { const a = i / 140 * Math.PI * 2, b = new THREE.Mesh(bulbGeo, bulbs[i % 4]); b.position.set(Math.cos(a) * 38, 3.4 + Math.sin(i * .9) * .25, Math.sin(a) * 38); S.add(b); }
const fenceMat = toon('#3a3540');
for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 3.6), fenceMat); p.position.set(Math.cos(a) * 38, 1.8, Math.sin(a) * 38); S.add(p); }
for (const [x, z] of [[-20, -20], [20, 20]]) {
  const t = new THREE.Group(); t.position.set(x, 0, z); S.add(t);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(.18, .25, 14), toon('#4a4550')); mast.position.y = 7; mast.castShadow = true; t.add(mast);
  const head = new THREE.Mesh(new THREE.BoxGeometry(2.4, .6, .5), toon('#333')); head.position.y = 14; head.lookAt(0, 0, 0); t.add(head);
  for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.CircleGeometry(.22, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff2d0').multiplyScalar(4) })); l.position.set(-.8 + k * .53, 14, 0); l.lookAt(-x, 0, -z); l.position.addScaledVector(new THREE.Vector3(-x, -14, -z).normalize(), .3); t.add(l); }
  const L = new THREE.SpotLight('#ffd9a0', 140, 70, .5, .6, 1.2); L.position.set(x, 14, z); L.target.position.set(0, 0, 0); L.castShadow = x < 0; L.shadow.mapSize.set(1024, 1024); S.add(L, L.target);
}
const wheel = new THREE.Group(); wheel.position.set(-10, 30, -88); S.add(wheel);
wheel.add(new THREE.Mesh(new THREE.TorusGeometry(25, .5, 8, 64), new THREE.MeshBasicMaterial({ color: '#d8c8ff' })));
for (let i = 0; i < 18; i++) {
  const s = new THREE.Mesh(new THREE.BoxGeometry(.3, 50, .3), new THREE.MeshBasicMaterial({ color: '#6a5a80' })); s.rotation.z = i / 18 * Math.PI; wheel.add(s);
  const a = i / 18 * Math.PI * 2, c = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 12), bulbs[i % 4]); c.position.set(Math.cos(a) * 25, Math.sin(a) * 25, 0); wheel.add(c);
}
const stand = new THREE.Mesh(new THREE.CylinderGeometry(.6, 1.4, 30), new THREE.MeshBasicMaterial({ color: '#3a2f48' })); stand.position.set(-10, 15, -88.5); S.add(stand);

// ---------- effects, truck, debris ----------
const fx = new FX(S, 0);
let debris = [];
function onDebris(obj, body) {
  W.addBody(body); obj.traverse(o => { if (o.isMesh && !o.userData.outline) o.castShadow = true; });
  debris.push({ obj, body });
  if (debris.length > 90) { const d = debris.shift(); S.remove(d.obj); W.removeBody(d.body); }
}
let truck;
function newTruck() {
  if (truck) truck.dispose();
  for (const d of debris) { S.remove(d.obj); W.removeBody(d.body); } debris = [];
  truck = new Truck({ scene: S, world: W, fx, build: buildElJefe, mats, onDebris, spawn: new THREE.Vector3(0, 1.4, 0) });
  truck.onPropane = p => blastAt(p, .9);
  truck.camPos = cam.position;
}
newTruck();

function blastAt(p, power) {
  fx.explode(p, power, cam.position);
  truck.blast(p, power);
  for (const d of [...dyn, ...debris]) {
    const b = d.body, dist = b.position.distanceTo(new CANNON.Vec3(p.x, p.y, p.z)); if (dist > 9 * power) continue;
    const dir = b.position.vsub(new CANNON.Vec3(p.x, p.y, p.z)); dir.normalize(); dir.y = Math.max(dir.y, .5);
    b.wakeUp(); b.applyImpulse(dir.scale(b.mass * 14 * power * (1 - dist / (9 * power))));
    b.angularVelocity.set((Math.random() - .5) * 8, (Math.random() - .5) * 8, (Math.random() - .5) * 8);
  }
}

// ---------- crash tests ----------
const force = () => +$('force').value;
const truckPos = () => new THREE.Vector3().copy(truck.body.position);
const truckDir = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyQuaternion(truck.m.root.quaternion).setY(0).normalize();
const dumpTex = paint(256, 128, (g, w, h) => { g.fillStyle = '#2f6b3a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(20,30,20,${Math.random() * .4})`; g.fillRect(Math.random() * w, Math.random() * h, 4, 2); } g.font = '900 30px Bungee, Impact, sans-serif'; g.fillStyle = '#ffc928'; g.textAlign = 'center'; g.fillText('NO DUMPING', w / 2, h / 2 + 10); g.fillStyle = '#d8352a'; g.fillRect(0, h - 18, w, 8); });
const tests = {
  ram(side) {
    const off = { front: [0, 1], rear: [0, -1], left: [1, 0], right: [-1, 0] }[side];
    const from = truckDir(...off), start = truckPos().addScaledVector(from, 17).setY(1.1);
    const g = new THREE.Group(); const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 1.8), toon('#fff', { map: dumpTex })); addOutline(box, .03);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.7, .12, 1.9), toon('#1f4a27')); lid.position.y = .85; lid.rotation.x = -.08; g.add(box, lid);
    for (const [x, z] of [[-1.1, -.7], [1.1, -.7], [-1.1, .7], [1.1, .7]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .1).rotateX(Math.PI / 2), toon('#111')); w.position.set(x, -.85, z); g.add(w); }
    const b = new CANNON.Body({ mass: 1600, material: slide, linearDamping: .02, angularDamping: .5 }); b.addShape(new CANNON.Box(new CANNON.Vec3(1.3, .8, .9)));
    b.position.copy(start); const yaw = Math.atan2(from.x, from.z); b.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), yaw);
    const aim = truckPos().add(new THREE.Vector3((Math.random() - .5) * 1.5, 0, (Math.random() - .5) * 1.5)).sub(start).setY(0).normalize();
    b.velocity.set(aim.x * 20 * force(), 0, aim.z * 20 * force());
    // glides just above the ground until it hits something, then gravity takes over
    // slides in on rails (kinematic) until it touches something, then becomes a normal heavy object
    b.type = CANNON.Body.KINEMATIC; b.updateMassProperties(); b.userData = { mass: 1600 };
    const p = addProp(g, b); p.life = 7; sfx.horn();
    b.addEventListener('collide', () => { if (b.type !== CANNON.Body.KINEMATIC) return;
      queueMicrotask(() => { b.type = CANNON.Body.DYNAMIC; b.mass = 1600; b.updateMassProperties(); b.wakeUp(); b.velocity.scale(.35, b.velocity); }); });
  },
  rocket() {
    const a = Math.random() * Math.PI * 2, start = truckPos().add(new THREE.Vector3(Math.cos(a) * 18, 2.5 + Math.random() * 3, Math.sin(a) * 18));
    const tgt = truckPos().add(new THREE.Vector3((Math.random() - .5) * 2, .2 + Math.random() * 1.4, (Math.random() - .5) * 4));
    const g = new THREE.Group(); const bd = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 1.1, 12).rotateX(Math.PI / 2), toon('#d8352a')); const nose = new THREE.Mesh(new THREE.ConeGeometry(.12, .35, 12).rotateX(Math.PI / 2), toon('#f4efe4')); nose.position.z = .72;
    for (let k = 0; k < 4; k++) { const f = new THREE.Mesh(new THREE.BoxGeometry(.02, .28, .25), toon('#222')); f.rotation.z = k * Math.PI / 2; f.position.z = -.45; g.add(f); }
    const glow = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 10), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb040').multiplyScalar(5) })); glow.position.z = -.6; g.add(bd, nose, glow);
    g.position.copy(start); g.lookAt(tgt); S.add(g); sfx.whoosh();
    rockets.push({ g, v: tgt.clone().sub(start).normalize().multiplyScalar(36), age: 0, power: force() });
  },
  mine() {
    const p = truck.m.root.localToWorld(new THREE.Vector3((Math.random() - .5) * 1.4, 0, (Math.random() - .5) * 4.5)).setY(.06);
    const m = new THREE.Group(); m.add(new THREE.Mesh(new THREE.CylinderGeometry(.35, .4, .12, 18), toon('#3a3a2a')));
    const led = new THREE.Mesh(new THREE.SphereGeometry(.06), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff2020').multiplyScalar(6) })); led.position.y = .08; m.add(led);
    m.position.copy(p); S.add(m); mines.push({ m, led, t: 1.1, p, power: 1.5 * force() });
  },
  drop() {
    const b = truck.body; b.velocity.setZero(); b.angularVelocity.setZero();
    b.position.y = 9 + 3 * force();
    const flip = Math.random() < .35;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.random() - .5) * .8 + (flip ? Math.PI : 0), Math.random() * 6, (Math.random() - .5) * .8));
    b.quaternion.set(q.x, q.y, q.z, q.w); b.angularVelocity.set((Math.random() - .5) * 2, 0, (Math.random() - .5) * 2); truck.prevV.set(0, 0, 0);
  },
  repair() { newTruck(); },
};
const rockets = [], mines = [];
document.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => { unlockAudio(); tests[b.dataset.t](b.dataset.side); sfx.click(); }));
$('force').addEventListener('input', () => $('fv').textContent = (+$('force').value).toFixed(1) + '×');

// ---------- input & camera ----------
const keys = {};
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return; keys[e.code] = true; unlockAudio();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR') truck.flip();
  if (e.code === 'KeyC') { chase = !chase; $('camBtn').textContent = chase ? 'Orbit camera' : 'Chase camera'; }
  if (e.code === 'Digit1') tests.ram('front'); if (e.code === 'Digit2') tests.ram('left'); if (e.code === 'Digit3') tests.rocket(); if (e.code === 'Digit4') tests.mine(); if (e.code === 'Digit5') tests.drop();
});
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
let chase = false; $('camBtn').onclick = () => { chase = !chase; $('camBtn').textContent = chase ? 'Orbit camera' : 'Chase camera'; };
$('arenaBtn').onclick = () => { $('arena').hidden = false; $('arenaFrame').src = 'arena.html'; $('arenaFrame').focus(); };
$('arenaClose').onclick = () => { $('arena').hidden = true; $('arenaFrame').src = 'about:blank'; };
const lastTarget = new THREE.Vector3(0, 1, 0);

// ---------- UI readout ----------
let uiT = 0;
const stateWord = { ok: 'Intact', loose: 'Loose', cracked: 'Cracked', gone: 'Gone' };
function ui() {
  const I = Math.round(truck.integrity); $('hp').style.width = I + '%'; $('hpn').textContent = truck.dead ? 'Totaled' : I + '%';
  $('hp').style.background = I > 60 ? 'var(--ok)' : I > 30 ? 'var(--mus)' : 'var(--red)';
  const rows = truck.parts.map(p => [p.label, p.state]).concat(truck.wheelLost.map((l, i) => [`Wheel ${['FL', 'FR', 'RL', 'RR'][i]}`, l ? 'gone' : truck.wheelHp[i] < 80 ? 'loose' : 'ok']));
  const gone = rows.filter(r => r[1] === 'gone').length;
  $('pc').textContent = `${gone} of ${rows.length} parts gone`;
  $('parts').innerHTML = rows.map(([l, s]) => `<li class="${s}"><span>${l}</span><b>${stateWord[s]}</b></li>`).join('');
  $('log').innerHTML = truck.log.map(e => `<li>${e.s}</li>`).join('');
}

// ---------- main loop ----------
const clock = new THREE.Timer(); clock.connect(document); const sim = { dtMax: 1 / 30, sub: 4 };
function frame() {
  clock.update(); const dt = Math.min(clock.getDelta(), sim.dtMax);
  const thr = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const st = (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0);
  truck.drive(thr, st, !!keys.Space, dt);
  W.step(1 / 60, dt, sim.sub);
  truck.update(dt);
  for (let i = dyn.length - 1; i >= 0; i--) { const d = dyn[i]; d.obj.position.copy(d.body.position); d.obj.quaternion.copy(d.body.quaternion); if (d.life != null && (d.life -= dt) <= 0) { S.remove(d.obj); W.removeBody(d.body); dyn.splice(i, 1); } }
  for (const d of debris) { d.obj.position.copy(d.body.position); d.obj.quaternion.copy(d.body.quaternion); }
  // rockets: raycast each step so fast ones can't tunnel through the truck
  const targets = [...truck.panels]; truck.parts.forEach(p => p.state !== 'gone' && p.root.traverse(o => o.isMesh && !o.userData.outline && targets.push(o)));
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i], from = r.g.position.clone(), step = r.v.clone().multiplyScalar(dt); r.age += dt;
    const hit = new THREE.Raycaster(from, r.v.clone().normalize(), 0, step.length() + .3).intersectObjects(targets, false)[0];
    if (Math.random() < .9) fx.emit('smoke', from.clone().addScaledVector(r.v, -.03), { vel: new THREE.Vector3((Math.random() - .5) * .5, .4, (Math.random() - .5) * .5), size: .3, grow: 1.6, life: 1.4, shade: .55, opacity: .6 });
    fx.emit('fire', from.clone().addScaledVector(r.v.clone().normalize(), -.6), { size: .45, grow: .1, life: .08 });
    if (hit || from.y + step.y < .05 || r.age > 3) {
      const at = hit ? hit.point.clone().addScaledVector(r.v.clone().normalize(), -.15) : from.setY(.1);
      S.remove(r.g); rockets.splice(i, 1); blastAt(at, r.power);
    } else r.g.position.add(step);
  }
  for (let i = mines.length - 1; i >= 0; i--) {
    const m = mines[i]; m.t -= dt; m.led.visible = Math.sin(m.t * (40 - m.t * 25)) > 0;
    if (Math.floor((m.t + dt) * 5) !== Math.floor(m.t * 5)) sfx.click();
    if (m.t <= 0) { S.remove(m.m); mines.splice(i, 1); blastAt(m.p.clone().setY(.4), m.power); }
  }
  fx.update(dt);
  // camera follows the truck; orbit freely or chase from behind
  const tp = truckPos().add(new THREE.Vector3(0, .8, 0));
  if (chase) {
    const back = truckDir(0, -1), want = tp.clone().addScaledVector(back, 11).add(new THREE.Vector3(0, 4.5, 0));
    cam.position.lerp(want, Math.min(1, dt * 4)); ctl.target.lerp(tp, Math.min(1, dt * 6));
  } else { const d = tp.clone().sub(lastTarget); cam.position.add(d); ctl.target.add(d); }
  lastTarget.copy(tp);
  ctl.update();
  const sh = fx.shake, off = new THREE.Vector3((Math.random() - .5) * sh, (Math.random() - .5) * sh, (Math.random() - .5) * sh);
  cam.position.add(off);
  wheel.rotation.z += dt * .06;
  engineSound(Math.abs(truck.speed()), !truck.dead);
  comp.render();
  cam.position.sub(off);
  if ((uiT -= dt) <= 0) { uiT = .15; ui(); }
  requestAnimationFrame(frame);
}
$('loading').remove();
frame();
window.__dbg = { get truck() { return truck; }, tests, fx, W, cam, sim, ctl };
