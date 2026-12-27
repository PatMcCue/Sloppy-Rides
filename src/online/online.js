// The online ramming test: lobby, connection, and the match around ram.js. Apart from the main game: it drives app.js from the outside.
import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { Game } from '../game.js';
import { Bot } from '../bot.js';
import { ROSTER } from '../roster.js';
import { stadium } from '../levels/stadium.js';
import { ROBOT } from './shim.js';
import { Link, RtcWire, frameWire } from './link.js';
import { Ram } from './ram.js';

const LEVEL = 9, fh = window.__fh; // the Tater Dome: indoors, flat, open
const LAGS = [['None', 0, 0, 0], ['Same state', 40, 4, 0], ['Across the country', 90, 8, .005], ['Overseas', 180, 15, .01], ['Bad Wi-Fi', 120, 60, .05]];
const N = { link: null, host: false, seed: 0, lag: 0, me: 0, them: null, ram: null, ready: false, theirsReady: false, bot: null };
fh.net = N; N.rtc = RtcWire; N.Bot = Bot;

// ---------- the same lot on both computers ----------
// Levels roll their scatter from Math.random: both sides roll from the same seed while the lot is built.
const rnd = Math.random, build = stadium.build;
const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const wrapped = function (g) { Math.random = seeded(N.seed); setTimeout(() => { Math.random = rnd; }, 0); build.call(this, g); g.pickupSpots = g.pickupSpots.filter(p => p.gift); }; // no pickups: they wouldn't match, and this is about ramming
const vet = Game.prototype.vetSpawns; Game.prototype.vetSpawns = function () { vet.call(this); Math.random = rnd; };
/** Where the solid things stand, boiled down to one number: the same on both computers, or the lots differ. */
const layout = g => { let h = 0; for (const b of g.W.bodies) if (b.type === CANNON.Body.STATIC && !b.userData?.truck) h = (Math.imul(h, 31) + Math.round(b.position.x * 20) * 7 + Math.round(b.position.z * 20)) | 0; return h; };

// ---------- the match ----------
const booted = new Promise(r => { const t = setInterval(() => { if (!document.getElementById('loading')) { clearInterval(t); r(); } }, 50); }); // the menus are built and the loader is gone
async function start() {
  await booted;
  if (N.game || fh.game) return; const B = fh.battle; Object.assign(B, { time: 20, weather: 'calm', rivals: 1, win: 'wrecks', weapons: 'ram', tod: 'native', diff: 'normal' }); fh.progress.progress().played ||= 9;
  Object.assign(fh.st, { level: LEVEL, players: 1, tour: null, story: null, free: false, driver: N.me }); fh.startMatch([{ driver: N.me, picks: [] }]);
  fh.st.config.level = Object.assign(Object.create(fh.st.config.level), { build: wrapped }); fh.st.config.rivals = [{ char: ROSTER[N.them], loadoutIds: [] }];
  document.documentElement.classList.add('on-match'); lobby.hidden = true;
}
// Starting places: facing each other down the longest clear stretch.
function lineUp(g) {
  const from = new CANNON.Vec3(), to = new CANNON.Vec3(), r = new CANNON.RaycastResult(), S = g.spawns, clear = (a, b) => { const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, l = Math.hypot(dx, dz);
    for (const o of [-1.8, 0, 1.8]) { r.reset(); if (g.W.raycastClosest(from.set(a.pos.x - dz / l * o, 1, a.pos.z + dx / l * o), to.set(b.pos.x - dz / l * o, 1, b.pos.z + dx / l * o), { collisionFilterMask: 1 | 32, skipBackfaces: true }, r)) return 0; } return l; };
  let best = [S[0], S[1]], far = 0; for (const a of S) for (const b of S) { const l = a !== b && clear(a, b); if (l > far) { far = l; best = [a, b]; } }
  N.lane = far; const [a, b] = N.host ? best : [best[1], best[0]]; g.placeTruck(g.player, [a.pos.x, 0, a.pos.z], Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z));
}
const poll = fh.input.poll;
fh.input.poll = function () { // the lobby keeps the menus behind it quiet; the robot's controls come from a rival's brain
  const o = poll.call(this);
  if (!lobby.hidden) return Object.assign(o, { throttle: 0, steer: 0, nav: {}, fire1: false, fire2: false });
  if (ROBOT) { const b = N.bot && !fh.game?.hold ? N.bot.think(1 / 60) : null; Object.assign(o, { throttle: b?.throttle || 0, steer: b?.steer || 0, brake: !!b?.brake, boost: !!b?.boost, nav: {} }); }
  return o;
};
Object.defineProperty(fh.input, 'hears', { get: () => true }); // online, one side can't stop the world because its window lost the keyboard
if (ROBOT) { const C = fh.comp, draw = C.render; let n = 0; C.render = function (...a) { if (n++ % 2 === 0) draw.apply(this, a); }; }

const update = Game.prototype.update;
Game.prototype.update = function (dt, input, inputs) {
  const now = performance.now(); if (N.ram?.g === this) { this.lastInput = input; N.ram.before(dt, now); }
  update.call(this, dt, input, inputs); if (N.ram?.g === this && now - N.ram.sent > 14) N.ram.send(performance.now());
};
function tick() {
  requestAnimationFrame(tick); const g = fh.game;
  if (N.game && g !== N.game && !g && fh.screen !== 'hud' && fh.screen !== 'pause') { location.hash = ''; location.reload(); return; } // quit from the pause menu: back to the lobby
  if (g && g !== N.game) { N.game = g; N.ram = new Ram(g, N.link); if (ROBOT) { N.bot = new Bot(g, g.player); N.bot.skill = .8; } lineUp(g); N.waiting = true; }
  if (N.waiting && fh.intro && !fh.intro.wait) { N.waiting = false; N.ready = true; N.link.send({ k: 'ready', lot: layout(g) }, true); N.lot = layout(g); fh.skipIntro(); }
}
setInterval(() => { if (N.ram && performance.now() - N.ram.sent > 200) N.ram.send(performance.now(), true); panel(); }, 100); // paused or hidden: the truck stands still for them

// ---------- wiring ----------
function connect(wire, host) {
  N.host = host; const K = N.link = new Link(wire);
  K.on.open = () => { if (host) N.seed = Math.random() * 2 ** 31 | 0; K.send({ k: 'hello', driver: N.me, seed: N.seed }, true); if (host) setLag(N.lag); say('Connected. Loading the Tater Dome.'); };
  K.on.hello = d => { if (!Number.isInteger(d.driver) || !ROSTER[d.driver] || !Number.isInteger(d.seed) || N.them != null) return; N.them = d.driver; if (!host) N.seed = d.seed; start(); };
  K.on.ready = d => { N.theirsReady = true; N.theirLot = d.lot; };
  K.on.lag = d => { if (LAGS[d.i]) { N.lag = d.i; K.pretend(...LAGS[d.i].slice(1)); } };
  K.on.state = b => N.ram?.state(b); K.on.ram = d => N.ram?.heard(d);
  K.on.close = () => { N.lost = true; };
}
function setLag(i) { if (!N.link?.up || !LAGS[i]) return; N.link.send({ k: 'lag', i }, true); N.lag = i; N.link.pretend(...LAGS[i].slice(1)); }
addEventListener('keydown', e => { const i = 'Digit12345'.indexOf(e.code.slice(-1)) - 5; if (/^Digit[1-5]$/.test(e.code) && lobby.hidden && !e.repeat) setLag(i); });

// ---------- lobby ----------
const css = document.createElement('style'); css.textContent = `
#onl{position:fixed;inset:0;z-index:60;overflow:auto;background:#140d18f2;color:var(--cream);font:17px/1.45 Rubik,sans-serif;padding:4vh 20px;box-sizing:border-box}#onl[hidden]{display:none}
#onl .in{max-width:760px;margin:0 auto}#onl h1{font:400 clamp(30px,5vw,46px)/1.05 Bungee,sans-serif;color:var(--mustard);margin:0 0 6px}#onl h2{font:400 21px Bungee,sans-serif;margin:0 0 4px}#onl p{margin:0 0 12px}
#onl .card{background:#24182a;border:2px solid #f6ecd633;border-radius:12px;padding:16px 18px;margin:14px 0}#onl .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
#onl button,#onl select{font:700 16px Rubik,sans-serif;min-height:46px;padding:8px 16px;border-radius:9px;border:2px solid #f6ecd655;background:#140d18;color:var(--cream);cursor:pointer}#onl button.main{background:var(--ketchup);border-color:var(--mustard)}
#onl button:focus-visible,#onl select:focus-visible,#onl textarea:focus-visible{outline:3px solid var(--mustard);outline-offset:2px}#onl button:disabled{opacity:.5;cursor:default}
#onl textarea{width:100%;box-sizing:border-box;height:92px;resize:vertical;font:14px/1.35 ui-monospace,Menlo,monospace;background:#0d0910;color:var(--cream);border:2px solid #f6ecd655;border-radius:9px;padding:9px;margin:4px 0 10px;word-break:break-all}
#onl small{opacity:.8;font-size:14.5px}#onl #oSay{min-height:26px;font-weight:700;color:var(--mustard)}#onl ol{margin:0;padding-left:22px}#onl li{margin-bottom:12px}
#onp{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:30;font:600 13px/1.4 Rubik,sans-serif;white-space:nowrap;color:var(--cream);background:#140d18d9;border-radius:8px;padding:5px 12px;text-align:center;pointer-events:none}#onp[hidden]{display:none}#onp b{color:var(--mustard)}
#onr{position:fixed;right:10px;bottom:10px;width:min(30vw,420px);aspect-ratio:16/9;border:3px solid var(--mustard);border-radius:8px;z-index:29;background:#000;pointer-events:none}
#onrl{position:fixed;right:18px;bottom:calc(min(30vw,420px)*.5625 + 20px);z-index:29;font:700 13px Rubik,sans-serif;color:var(--cream);background:#140d18d9;border-radius:6px;padding:3px 9px}
.on-match #hTimer,.on-match #pRestart,.on-match #pNotes{display:none!important}`;
document.head.append(css);
const lobby = document.createElement('div'); lobby.id = 'onl'; lobby.innerHTML = `<div class="in"><h1>Online ramming test</h1>
<p>Two trucks, two computers, no weapons. Does a hit feel right?</p>
<div class="row"><label for="oCar">Your truck</label><select id="oCar"></select><button id="oPad" hidden>Connect Switch 2 controller</button></div>
<div id="oPick"><div class="card"><h2>By yourself</h2><p>A robot drives the other truck from a pretend second computer. You see its screen in the corner.</p><button class="main" id="oBot">Ram a robot</button></div>
<div class="card"><h2>With another computer</h2><p>Open this same file on both computers, in Chrome. One starts, the other joins.</p><div class="row"><button id="oLan">Start, same Wi-Fi</button><button id="oNet">Start, over the internet</button><button id="oJoin">Join</button></div>
<p style="margin:12px 0 0"><small>Same Wi-Fi uses nothing outside your house. Over the internet, both computers ask a free Google service for their outside address, and the two players' computers can see each other's address.</small></p></div></div>
<div class="card" id="oHost" hidden><ol><li>Send this code to the other computer.<textarea id="oOffer" readonly aria-label="Code to send"></textarea><button id="oCopy1">Copy</button></li><li>Paste the code they send back.<textarea id="oAns" aria-label="Code from the other computer"></textarea><button class="main" id="oGo">Connect</button></li></ol></div>
<div class="card" id="oGuest" hidden><ol><li>Paste the code from the other computer.<textarea id="oIn" aria-label="Code from the other computer"></textarea><button class="main" id="oMake">Make my reply</button></li><li id="oRep" hidden>Send this code back, then wait here. Best within a minute or two.<textarea id="oOut" readonly aria-label="Reply to send"></textarea><button id="oCopy2">Copy</button></li></ol></div>
<p id="oSay" role="status"></p><button id="oBack" hidden>Start over</button></div>`;
document.body.append(lobby); const $ = id => document.getElementById(id), say = t => { $('oSay').textContent = t; };
for (const k of ['keydown', 'keyup', 'pointerdown', 'click', 'paste']) lobby.addEventListener(k, e => { if (k !== 'click' && k !== 'pointerdown') e.stopPropagation(); });
ROSTER.forEach((c, i) => { if (!c.boss) $('oCar').add(new Option(c.truck, i)); }); $('oCar').value = '0';
const mine = () => { N.me = +$('oCar').value; $('oCar').disabled = true; $('oPick').hidden = true; $('oBack').hidden = false; };
const copy = id => async e => { const t = $(id), b = e.currentTarget; t.select(); try { await navigator.clipboard.writeText(t.value); } catch (err) { document.execCommand('copy'); } b.textContent = 'Copied'; setTimeout(() => { b.textContent = 'Copy'; }, 1500); };
$('oCopy1').onclick = copy('oOffer'); $('oCopy2').onclick = copy('oOut'); $('oBack').onclick = () => location.reload();
const phase = w => { w.onphase = s => { if (s === 'failed' && !N.link.up && N.host) say(w.net ? 'Couldn\'t reach the other computer. Some routers block this. Start over and try once more, or put both on the same Wi-Fi.' : 'Couldn\'t reach the other computer. Are both on the same Wi-Fi?'); else if (s === 'connecting' && N.host) say('Connecting…'); }; };
const host = net => async () => { mine(); $('oHost').hidden = false; say('Making a code…'); const w = N.wire = new RtcWire(net); connect(w, true); phase(w); $('oOffer').value = await w.host(); say(''); };
$('oLan').onclick = host(false); $('oNet').onclick = host(true);
$('oGo').onclick = async () => { try { if (await N.wire.accept($('oAns').value)) { $('oGo').disabled = true; say('Connecting…'); } else say('That isn\'t a whole reply code. It starts with SLOPPY-JOIN and ends with END.'); } catch (e) { say('That code didn\'t work. Start over on both computers.'); } };
$('oJoin').onclick = () => { mine(); $('oGuest').hidden = false; $('oIn').focus(); };
$('oMake').onclick = async () => {
  say('Making your reply…'); let w = null; try { w = await RtcWire.join($('oIn').value); } catch (e) { console.warn(e); } if (!w) return say('That isn\'t a whole code. It starts with SLOPPY-HOST and ends with END.');
  N.wire = w; connect(w, false); phase(w); $('oMake').disabled = true; $('oOut').value = w.code; $('oRep').hidden = false; say('Waiting for the other computer…');
};
if (fh.sw2.supported && !ROBOT) { $('oPad').hidden = false; $('oPad').onclick = () => { fh.sw2.connect().finally(() => say(fh.sw2.live ? 'Controller connected.' : fh.sw2.status || '')); say('Connecting the controller…'); }; }
$('oBot').onclick = () => {
  mine(); say('Building the pretend second computer…'); const f = document.createElement('iframe'), l = document.createElement('div'); f.id = 'onr'; l.id = 'onrl'; l.textContent = 'The other computer\'s screen'; f.title = l.textContent;
  f.src = location.href.replace(/#.*/, '') + '#robot'; document.body.append(f, l); const w = frameWire(f.contentWindow); w.host = true; connect(w, true); N.frame = f;
};
const out = document.createElement('div'); out.id = 'onp'; out.hidden = true; document.body.append(out);
function panel() {
  const K = N.link, R = N.ram; out.hidden = ROBOT || !lobby.hidden || !R; if (out.hidden) return; const quiet = performance.now() - K.lastIn;
  const top = N.lost ? '<b>The other computer left.</b> Pause and quit to start over.' : !N.theirsReady ? '<b>Waiting for the other computer to load…</b>' : quiet > 1500 ? '<b>Nothing from the other computer.</b>' : R.last?.fl & 8 ? '<b>The other computer is paused or its window is hidden.</b>' : N.theirLot !== N.lot ? '<b>The two lots don\'t match.</b> Use the same file on both.' : '';
  out.innerHTML = `${top ? top + '<br>' : ''}Pretend lag: <b>${LAGS[N.lag][0]}</b> (keys 1 to 5) · delay there and back <b>${Math.round(K.rtt)} ms</b><br>Rams both screens saw: <b>${R.stats.agreed}</b> · only one saw: <b>${R.stats.missed}</b>`;
}

if (ROBOT) { lobby.hidden = true; const w = frameWire(parent); N.me = 1 + Math.floor(Math.random() * 5); connect(w, false); parent.postMessage({ sloppy: 'hi' }, '*'); }
requestAnimationFrame(tick);
