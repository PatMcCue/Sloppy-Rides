// SLOPPY RIDES sound. Mostly synthesised live with Web Audio, with recorded layers from src/sfx/ and songs from src/music/.
//  - a mix bus with a glue compressor and a generated "parking lot at night" reverb
//  - positional sound: things to your left are on the left, far things are quieter, duller and arrive late
//  - each truck has its own engine (V8, diesel, whiny van, flat-four) run through a fake gearbox
//  - original music per level, with a calm layer and an action layer that fades in when things kick off
import * as THREE from 'three';
import { LOWMEM, IOS } from './lowmem.js';

let AC = null, NB = null, bus = null, meter = null;
const listener = { pos: new THREE.Vector3(), right: new THREE.Vector3(1, 0, 0) };
const vol = { master: .9, sfx: 1, music: .18, engine: .2 };
export const ENGINE_MIX = vol.engine; // the engines' share of the Effects slider. It was .4; Pat 2026-12-22: "tone down the engine sounds"
let voices = 0;
const lastPlay = new Map();

function makeImpulse(sec, decay, damp = 3500) {
  const n = Math.floor(AC.sampleRate * sec), b = AC.createBuffer(2, n, AC.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch); let lp = 0;
    const a = Math.exp(-2 * Math.PI * damp / AC.sampleRate);
    for (let i = 0; i < n; i++) {
      const t = i / n, early = i < AC.sampleRate * .09 && Math.random() < .004 ? 3 : 1; // a few hard slap-backs off nearby walls
      lp = lp * a + (Math.random() * 2 - 1) * (1 - a);
      d[i] = lp * Math.pow(1 - t, decay) * early;
    }
  }
  return b;
}
function shaper(amount) {
  const n = 1024, c = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * amount) / Math.tanh(amount); }
  const w = AC.createWaveShaper(); w.curve = c; w.oversample = 'none'; return w;
}

// Everything that keeps running between sounds, so a reboot can stop it and the game can rebuild it.
const engines = new Set();
let watch = null, lastReboot = -1e9, rebootGap = 4000, clockWas = -1, clockStuck = 0;
export const audioHealth = { reboots: 0, lastReason: '', resumes: 0, stalls: 0, underruns: 0, underrunMs: 0, log: [] };
let urWas = null; // last AudioContext.playbackStats reading: underruns are moments the sound card ran dry (heard as a click or a gap)
function note(msg) { const l = audioHealth.log; l.push(new Date().toTimeString().slice(0, 8) + ' ' + msg); if (l.length > 40) l.shift(); }
function stall(msg) { audioHealth.stalls++; if (audioHealth.stalls < 200) note(msg); }
let dbgPanel = null;
export function toggleAudioPanel(on = !dbgPanel) {
  if (!on) { dbgPanel?.remove(); dbgPanel = null; return; }
  dbgPanel = document.createElement('pre'); Object.assign(dbgPanel.style, { position: 'fixed', right: '8px', top: '8px', margin: 0, padding: '6px 8px', background: 'rgba(0,0,0,.72)', color: '#9f9', font: '11px monospace', zIndex: 99999, pointerEvents: 'none', maxWidth: '46ch', whiteSpace: 'pre-wrap' });
  document.body.appendChild(dbgPanel);
  const tick = () => { if (!dbgPanel) return; const m = meterRead(), h = audioHealth;
    dbgPanel.textContent = `AUDIO  ${AC ? AC.state : 'none'}  clock ${AC ? AC.currentTime.toFixed(1) : '-'}s\nout peak ${m ? m.peak.toFixed(3) : '-'}  voices ${voices}  live ${live}  dropped ${dropped}  budget ${Math.round(room * 100)}%${dry ? ' dry' : ''}\nreboots ${h.reboots}  resumes ${h.resumes}  stalls ${h.stalls}  underruns ${h.underruns} (${h.underrunMs.toFixed(0)} ms)\n` + h.log.slice(-8).join('\n');
    setTimeout(tick, 250); }; tick();
}
if (typeof location !== 'undefined' && /[?&]audio/.test(location.search)) addEventListener('load', () => toggleAudioPanel(true));
// Slow phones can't work the full mix out in time, and what's late is a hole in the sound: PostHog 2026-12-26, up to 4,800 holes a
// match on Android phones at 8-22 fps. So Android and small machines get the light mix from the start: half the sample rate (nothing
// over 12 kHz, which a phone's speaker hardly has), no reverb, fewer sounds at once, a longer queue. iPhones keep the full rate (Safari
// has had trouble with a context that isn't at the hardware's). Anything that still runs dry steps down: `room` is the share of the
// budget in use, cut by a third for every 3 s with holes, and handed back slowly after a calm half minute. ?fullsound / ?lightsound to compare.
const urlQ = location.search;
const LIGHT = /[?&]lightsound/.test(urlQ) || (!/[?&]fullsound/.test(urlQ) && LOWMEM && !IOS);
const ROOM_MIN = .3; let room = LIGHT ? .5 : 1, strain = { n: 0, calm: 0, t: 0 }, dry = false;
export const audioRoom = () => room; const roomLeft = audioRoom; // (unlockAudio has a reverb called room)
function setDry(on) { if (!bus || on === dry) return; dry = on; if (on) { bus.verb.disconnect(); bus.room.disconnect(); } else { bus.verb.connect(bus.verbOut); bus.room.connect(bus.roomOut); } } // the reverbs are nearly half the cost of a fight
// twice a second, with the holes since last time
function easeOff(n) {
  strain.n += n; if (++strain.t < 6) return; const bad = strain.n >= 4; strain.t = strain.n = 0; const top = LIGHT ? .5 : 1; // one stray click isn't a struggle
  if (bad) { strain.calm = 0; if (room > ROOM_MIN) { room = Math.max(ROOM_MIN, room * .66); note(`sound can't keep up: budget down to ${Math.round(room * 100)}%`); } }
  else if (room < top && ++strain.calm >= 10) { strain.calm = 5; room = Math.min(top, room * 1.2); }
  setDry(LIGHT || room < .6);
}
// Has the player clicked, tapped or pressed a key yet? Browsers keep a page silent until then (a controller doesn't count everywhere).
let gestured = false;
const mayStart = () => navigator.userActivation ? navigator.userActivation.hasBeenActive : gestured;
// Sound that's ready but not allowed to play, or that the system took away: app.js asks for a click
export const audioBlocked = () => !!AC && !hushed && AC.state !== 'running' && AC.state !== 'closed';
// At boot: build the graph and load everything while the title is up, so the first click has music and effects right away.
// They used to start downloading on that click, seconds behind it.
// song = the one wanted first: it goes ahead of the 190 effects in the queue.
let firstSong = null;
export function primeAudio(song) { firstSong = song; if (!AC) unlockAudio(); }
let stuckAt = 0; // the first real click or key that failed to wake a sleeping context
// e = the click, tap or key behind this call, if there was one
export function unlockAudio(e) {
  if (e?.isTrusted) gestured = true;
  try {
    if (!AC) {
      // 20 ms of sound queued on the card, 40 on small machines: 'interactive' asks for as little as 3-10, and any hiccup of a busy machine is then a hole
      AC = new (window.AudioContext || window.webkitAudioContext)({ ...(LIGHT && { sampleRate: 24000 }), latencyHint: LIGHT ? .1 : LOWMEM || (navigator.hardwareConcurrency || 8) <= 4 ? .04 : .02 });
      AC.onstatechange = () => { if (AC?.state === 'running') stuckAt = 0; if (AC && AC.state !== 'running' && AC.state !== 'closed' && document.visibilityState === 'visible') tryResume(); };
      NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NB.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const master = AC.createGain(); master.gain.value = vol.master;
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .22;
      const limiter = AC.createDynamicsCompressor(); limiter.threshold.value = -2; limiter.ratio.value = 20; limiter.attack.value = .001; limiter.release.value = .1;
      master.connect(comp).connect(limiter).connect(AC.destination);
      meter = AC.createAnalyser(); meter.fftSize = 2048; limiter.connect(meter);
      const verb = AC.createConvolver(); verb.buffer = makeImpulse(1.9, 3.2); const verbOut = AC.createGain(); verbOut.gain.value = .55; verb.connect(verbOut).connect(master);
      const room = AC.createConvolver(); room.buffer = makeImpulse(.7, 2, 6000); const roomOut = AC.createGain(); roomOut.gain.value = .5; room.connect(roomOut).connect(master);
      const sfxB = AC.createGain(); sfxB.gain.value = vol.sfx; sfxB.connect(master);
      const world = AC.createGain(); world.connect(sfxB); // every one-shot except your own hit confirm, which dips this for a moment so it reads through a crowd
      const musB = AC.createGain(); musB.gain.value = vol.music; musB.connect(master);
      // the music's reverb is fed after the music fader: it used to be sent before it, so with music turned down (or off) its reverb kept playing
      const musVerb = AC.createGain(); musVerb.gain.value = .22; musB.connect(musVerb).connect(verb);
      const engB = AC.createGain(); engB.gain.value = vol.engine; engB.connect(master);
      // music ducks a little under big explosions so they hit harder
      // one tap per bus, so when something goes wrong we can say where it started
      const probes = {}; for (const [k, n] of Object.entries({ sfx: sfxB, music: musB, engine: engB, reverb: verbOut, room: roomOut })) { const a = AC.createAnalyser(); a.fftSize = 512; n.connect(a); probes[k] = a; }
      bus = { master, world, sfx: sfxB, music: musB, engine: engB, verb, room, verbOut, roomOut, probes }; dry = false; setDry(LIGHT || roomLeft() < .6);
      if (!watch) { watch = setInterval(watchdog, 500); addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tryResume(); }); addEventListener('focus', () => tryResume()); }
    }
    if (AC.state === 'running') stuckAt = 0;
    else if (e?.isTrusted && navigator.userActivation?.isActive !== false) { // a real click: the one moment every browser lets sound start
      // iPhones can leave a context 'interrupted' for good after a call or a trip to another app: if an earlier click didn't wake it, start afresh inside this one
      if (stuckAt && performance.now() - stuckAt > 2000) { stuckAt = 0; return reboot('would not resume'); }
      stuckAt ||= performance.now(); tryResume(true);
    } else tryResume();
    if (firstSong) { const s = firstSong; firstSong = null; music.warm(s); }
    loadSamples(); loadEngines();
  } catch (err) { console.warn('[audio] no sound', err); try { AC?.close(); } catch (x) { /* never opened */ } AC = null; bus = null; }
}
// Browsers suspend or "interrupt" audio (tab hidden, headphones unplugged, another app grabbing the device, the laptop sleeping).
// Nothing asked it to come back before, so the game went quiet for good. Now we ask whenever the page is in front.
let hushed = false; // the Y8 build goes quiet while nobody is at the wheel
export function hush(on) { hushed = on; if (!AC) return; if (on) AC.suspend().catch(() => {}); else tryResume(); }
function tryResume(sure) { if (!AC || hushed || AC.state === 'running' || AC.state === 'closed' || (sure !== true && !mayStart())) return; audioHealth.resumes++; note('context ' + AC.state + ', resuming'); try { AC.resume().catch(() => {}); } catch (e) { /* not allowed yet: the next click or key will do it */ } }
const finite = an => { const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); for (let i = 0; i < d.length; i++) if (!Number.isFinite(d[i])) return false; return true; };
function watchdog() {
  if (!AC) return;
  if (AC.state !== 'running') { clockStuck = 0; if (document.visibilityState === 'visible') tryResume(); return; }
  // One NaN or Infinity sample (a filter blowing up, say) turns the master compressor's memory into NaN and it never
  // makes a sound again: total silence until reload. Spot it on the output and rebuild the whole graph.
  if (meter && !finite(meter)) { const bad = Object.entries(bus.probes).filter(([, a]) => !finite(a)).map(([k]) => k); return reboot('non-finite audio' + (bad.length ? ' from ' + bad.join('+') : '')); }
  // The audio clock stopping while the context claims to be running: the output device went away under us.
  const ps = AC.playbackStats; if (ps && ps.underrunEvents != null) { // Chrome 2025+: count the glitches we cause by asking too much of the audio thread
    if (urWas) { const n = ps.underrunEvents - urWas.n, ms = (ps.underrunDuration - urWas.d) * 1000; if (n > 0) { audioHealth.underruns += n; audioHealth.underrunMs += ms; note(`glitch: ${n} underrun${n > 1 ? 's' : ''}, ${ms.toFixed(0)} ms (live ${live}, voices ${voices})`); } }
    if (urWas) easeOff(ps.underrunEvents - urWas.n); urWas = { n: ps.underrunEvents, d: ps.underrunDuration };
  }
  if (document.visibilityState === 'visible') { clockStuck = AC.currentTime === clockWas ? clockStuck + 1 : 0; clockWas = AC.currentTime; if (clockStuck >= 6) reboot('audio clock stalled'); }
}
// Throw the old context away and build a fresh one. Music and ambience restart from the app's frame loop, truck engines
// from the game's (they rebuild whenever theirs is not alive).
function reboot(reason) {
  const now = performance.now(); if (now - lastReboot < rebootGap) return; rebootGap = now - lastReboot < 60000 ? Math.min(60000, rebootGap * 2) : 4000; lastReboot = now; // a machine with no working sound output isn't restarted over and over
  audioHealth.reboots++; audioHealth.lastReason = reason; note('REBOOT: ' + reason); console.warn('[audio] rebooting sound:', reason);
  try { // a small note in the corner, so a player can tell us it happened
    const n = document.createElement('div'); n.textContent = 'Sound restarted (' + reason + ')';
    Object.assign(n.style, { position: 'fixed', left: '12px', bottom: '12px', padding: '4px 10px', background: 'rgba(0,0,0,.6)', color: '#fff', font: '12px sans-serif', borderRadius: '4px', zIndex: 99999, pointerEvents: 'none', transition: 'opacity 1s' });
    document.body.appendChild(n); setTimeout(() => (n.style.opacity = 0), 4000); setTimeout(() => n.remove(), 5200);
  } catch (e) { /* no page */ }
  for (const e of engines) e.alive = false; engines.clear();
  if (mus) { mus.stopped = true; clearInterval(mus.timer); mus = null; } musNext = null;
  if (amb) { clearInterval(amb.timer); amb = null; }
  wx = null;
  skid = null; legacy = null; voices = 0; live = 0; grains.clear(); lastPlay.clear(); clockStuck = 0; clockWas = -1; urWas = null;
  const old = AC; AC = null; bus = null; meter = null; try { old.onstatechange = null; old.close(); } catch (e) { /* already gone */ }
  unlockAudio();
}
const ok = () => AC && AC.state === 'running' && bus;
export const audioReady = ok;
export const _graph = () => ({ AC, bus, engines, mus, amb, wx }); // tests: poke at the live graph
// tests only: push one Infinity through a filter into the sfx bus, which is what poisons the graph
export function _poisonForTest() { if (!ok()) return; const b = AC.createBuffer(1, 128, AC.sampleRate); b.getChannelData(0)[5] = 1e38; const s = AC.createBufferSource(), f = AC.createBiquadFilter(); f.type = 'peaking'; f.gain.value = 40; f.Q.value = .0001; s.buffer = b; s.connect(f).connect(bus.sfx); s.start(); }
// loudness right now (0..1 peak, rms), for the debug overlay and tests
// rms (dBFS) of each bus, for the F8 panel and tests: which part of the mix is making a noise
export function busLevels() { if (!bus) return null; const o = {}; for (const [k, a] of Object.entries(bus.probes)) { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); let s = 0; for (const x of d) s += x * x; o[k] = +(10 * Math.log10(s / d.length + 1e-12)).toFixed(1); } return o; }
export function meterRead() { if (!meter) return null; const d = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(d); let pk = 0, s = 0; for (const x of d) { pk = Math.max(pk, Math.abs(x)); s += x * x; } return { peak: pk, rms: Math.sqrt(s / d.length), voices, live, dropped, state: AC?.state, reboots: audioHealth.reboots }; }
export function setVolume(k, v) { vol[k] = v; if (bus) (k === 'master' ? bus.master : bus[k]).gain.setTargetAtTime(v, AC.currentTime, .05); }
export function getVolume(k) { return vol[k]; }
export function listen(pos, right) { if (Number.isFinite(pos.x + pos.y + pos.z)) listener.pos.copy(pos); if (right && Number.isFinite(right.x + right.y + right.z)) listener.right.copy(right); }

// Whose fight the sounds being made right now belong to (Game.focus sets it). Yours play at full level and never get
// dropped because a rival fired the same gun a moment ago; two rivals scrapping with each other play quieter, and always
// from where they are (some weapon sounds pass no position, and used to play dead centre whoever fired).
export const heard = { k: 1, own: false, at: null };
// Where a sound is, relative to the camera: loudness, stereo, how muffled, how late.
const _d = new THREE.Vector3();
function place(at, range = 1) {
  if (!at) return { g: 1, pan: 0, cut: 20000, delay: 0, d: 0 };
  _d.copy(at).sub(listener.pos); const d = _d.length();
  if (!Number.isFinite(d)) return { g: 0, pan: 0, cut: 500, delay: 0, d: 1e9 };
  const g = 1 / (1 + Math.pow(d / (14 * range), 1.5));
  const pan = d > .5 ? THREE.MathUtils.clamp(_d.dot(listener.right) / d, -1, 1) * .75 : 0;
  return { g, pan, cut: Math.max(500, 18000 / (1 + d / 30)), delay: d > 25 ? d / 343 : 0, d };
}
// Output chain for one sound: [input] -> distance filter -> pan -> sfx bus (+ reverb send). Cleans itself up.
function out(at, { wet = .18, range = 1, dur = 1, room = 0, busName = 'sfx', minGain = .015 } = {}) {
  const far = !at && heard.at, p = place(at || heard.at, range); if (busName === 'sfx') { p.g *= heard.k; busName = 'world'; }
  if (far) p.g = Math.max(p.g, minGain); if (p.g < minGain) return null;
  const inp = AC.createGain(), lp = AC.createBiquadFilter(), pan = AC.createStereoPanner(), g = AC.createGain(); if (busName === 'hit') busName = 'sfx'; // past the dip
  lp.type = 'lowpass'; lp.frequency.value = p.cut; pan.pan.value = p.pan; g.gain.value = p.g;
  inp.connect(lp).connect(pan).connect(g).connect(bus[busName]);
  const send = AC.createGain(); send.gain.value = wet * (.6 + (1 - p.g) * .8); g.connect(send).connect(bus.verb);
  let rs = null; if (room) { rs = AC.createGain(); rs.gain.value = room; g.connect(rs).connect(bus.room); }
  voices++; const ctx = AC;
  setTimeout(() => { if (AC === ctx) voices = Math.max(0, voices - 1); }, (dur + p.delay + .2) * 1000);
  setTimeout(() => { for (const n of [inp, lp, pan, g, send, rs]) n?.disconnect(); }, (dur + p.delay + 3) * 1000);
  return { node: inp, t: AC.currentTime + p.delay + .005, g: p.g };
}
let live = 0, dropped = 0;
let offline = false; // true while a song is being built into an OfflineAudioContext: those notes aren't live sounds
function track(src) { if (offline) return; live++; const ctx = AC; src.onended = () => { if (AC === ctx) live = Math.max(0, live - 1); src.disconnect(); }; }
// When too much is playing at once something has to give: rivals' scraps first, then small change (chips, crackle, leaves),
// then everything else, your own weapons near the very end and the sounds that answer you directly last of all.
// (This ran backwards from Dec 22 to 26: your own shots and hits were the first to go, so big fights seemed to lose their sound.)
const VITAL = /^(confirm|click|honk|bell|stamp|ding)$/, SMALL = /^(hit-|crackle|rustle|snow|splash|spray|clank|thunk|fizz|scrape|squawk|treeHit)/;
//                      rivals  small  the rest  yours  vital
const MAX_VOICES = [50, 50, 70, 100, 130], MAX_LIVE = [160, 160, 220, 320, 420];
const rankOf = key => VITAL.test(key) ? 4 : heard.own ? 3 : heard.k < 1 ? 0 : SMALL.test(key) ? 1 : 2;
function busy(key, gap) {
  const rank = rankOf(key); if (heard.own) key += ':me';
  const now = AC.currentTime; if ((lastPlay.get(key) || 0) > now - gap) return true;
  if (voices > MAX_VOICES[rank] * room || live > MAX_LIVE[rank] * room) { if (dropped++ % 50 === 0) note(`dropping sounds: ${live} live, ${voices} voices`); return true; }
  lastPlay.set(key, now); return false;
}

// ---------- recorded samples (optional) ----------
// Drop audio files into src/sfx/<group>/ (e.g. src/sfx/metal-heavy/clang1.ogg) and Vite bundles them. Groups used now:
//   metal-heavy, metal-light, metal-scrape. Each hit picks a random file from its group and nudges the pitch, and the
//   synthesised layers still play underneath, so a handful of files goes a long way. With no files, it's all synth.
// src/sfx-local/<group>/ works the same but stays out of git: sounds we may ship inside the game but not hand out
// loose in a public repo (Pat's Pixabay clips: crashes, horns, braking, engine starts). Restore it from the project
// files: cp -r /mnt/project-files/audio/pixabay-clips/{car-crash,brake,horn,start} src/sfx-local/
// how loud a recording gets (rms of its loudest 50 ms). Files are peak-matched on load, but a bang that is all spike can still
// sound 10 dB quieter than its neighbours: `even` in sample() makes up for that
function loudest(buf) { const d = buf.getChannelData(0), w = Math.floor(buf.sampleRate * .05); let m = 0; for (let i = 0; i < d.length; i += w) { let s = 0; const e = Math.min(d.length, i + w); for (let j = i; j < e; j++) s += d[j] * d[j]; m = Math.max(m, s / w); } return Math.sqrt(m) || 1; }
const SAMPLE_URLS = import.meta.glob(['./sfx/**/*.{ogg,mp3,wav,m4a}', './sfx-local/**/*.{ogg,mp3,wav,m4a}'], { query: '?url', import: 'default', eager: true });
const samples = {}; let samplesFor = null;
// Decoded sound doesn't belong to a context: after a restart only what's missing is fetched, so effects are back at once.
// One retry, a moment later: a dropped download used to leave that sound missing for the whole visit.
const grab = (ctx, url) => { const go = () => fetch(url).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(b => ctx.decodeAudioData(b)); return go().catch(() => new Promise(r => setTimeout(r, 1500)).then(go)); };
function loadSamples() {
  if (samplesFor === AC) return; samplesFor = AC; const ctx = AC;
  for (const [path, url] of Object.entries(SAMPLE_URLS)) {
    const group = path.split('/').slice(-2)[0], here = () => samples[group]?.some(b => b.name === path); if (here()) continue;
    grab(ctx, url).then(buf => { if (here()) return; let pk = 0; for (let c = 0; c < buf.numberOfChannels; c++) for (const x of buf.getChannelData(c)) pk = Math.max(pk, Math.abs(x)); if (pk > 0) for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= .9 / pk; } buf.name = path; buf.loud = loudest(buf); (samples[group] ||= []).push(buf); }).catch(e => console.warn('[audio] could not load', path, e));
  }
}
// Engine loops: src/engine/<family>/<n>-<name>.ogg, four per family from idle to near redline, recorded at a steady
// rpm and looped. Kept apart from the one-shot groups because they're level-matched offline and must not be
// peak-normalised. src/engine/skid.ogg is the tyre squeal loop.
const ENGINE_URLS = import.meta.glob('./engine/**/*.ogg', { query: '?url', import: 'default', eager: true });
const engBufs = {}; let engFor = null, engPending = 0, engFailed = false;
function loadEngines() {
  if (engFor === AC) return; engFor = AC; const ctx = AC;
  engPending = 0; engFailed = false;
  for (const [path, url] of Object.entries(ENGINE_URLS)) {
    const parts = path.split('/'), file = parts[parts.length - 1].replace(/\.ogg$/, ''), fam = parts.length > 3 ? parts[2] : null;
    if (fam ? engBufs[fam]?.[parseInt(file, 10)] : engBufs[file]) continue; engPending++;
    grab(ctx, url).then(buf => { if (fam) (engBufs[fam] ||= [])[parseInt(file, 10)] = buf; else engBufs[file] = buf; }).catch(e => { engFailed = true; console.warn('[audio] could not load', path, e); }).finally(() => { if (AC === ctx) engPending--; });
  }
}
const famReady = fam => { const L = engBufs[fam]; return !!L && L.length >= 4 && L.every(Boolean); };
// your truck turning over when the level loads (a recorded diesel start, src/sfx-local/start)
export function engineStart(kind) { if (!ok() || !has('start')) return false; pick(bus.engine, AC.currentTime + .1, 'start', hash(kind) % samples.start.length, 1.1, VOICES[kind]?.pitch > 1.1 ? 1.08 : 1); return true; }
export const engineSamplesReady = () => famReady('gas') && famReady('heavy') && famReady('small');
// while the recordings are still decoding, trucks stay silent rather than starting on the synth engine (that was the drone)
export const engineSamplesLoading = () => engFor === AC && engPending > 0 && !engFailed;
const layer = (dst, t, group, v, rate, o) => sample(dst, t, group, v, rate, o);
const has = g => !!samples[g]?.length;
// the synthesised part of an effect goes through here: turned down to a sweetener when recordings are loaded
function mix(o, group, k) { const g = AC.createGain(); g.gain.value = has(group) ? k : 1; g.connect(o.node); return g; }
export const sampleGroups = () => Object.fromEntries(Object.entries(samples).map(([k, v]) => [k, v.length]));
// a particular file of a group (sorted by name), at an exact rate: for sounds that belong to one truck
function pick(dst, t, group, i, v, rate = 1) {
  const list = samples[group]; if (!list?.length) return false; const s = AC.createBufferSource(), g = AC.createGain();
  s.buffer = [...list].sort((a, b) => a.name < b.name ? -1 : 1)[i % list.length]; s.playbackRate.value = rate; g.gain.value = v; s.connect(g).connect(dst); track(s); s.start(t); return true;
}
const hash = str => { let h = 7; for (const c of String(str ?? '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
// whose horn is which: [file (0 = the long two-tone car horn, 1 = the short honk), pitch]. Big rigs low, little ones high.
const HORNS = { inspector: [0, .7], jefe: [0, .94], sprinkles: [1, 1.18], bill: [0, .78], glaze: [1, 1.08], dill: [1, .86], kernel: [1, 1],
  wurst: [0, .66], lobster: [0, .84], curry: [1, 1.3], brunch: [0, .74], greekish: [0, 1.06], habana: [0, 1], cheddar: [0, .9] };
// a random file of a group, but never one of the last few heard: plain dice repeat themselves far more than an ear forgives.
// even = play every file at about this loudness (rms) instead of as it comes; loose = how far the pitch wanders
const recent = {};
function sample(dst, t, group, v, rate = 1, { even = 0, loose = .1, fade = 0, att = 0 } = {}) {
  const list = samples[group]; if (!list?.length) return false;
  const old = recent[group] ||= [], fresh = list.filter(b => !old.includes(b.name)), from = fresh.length ? fresh : list, buf = from[Math.random() * from.length | 0];
  old.push(buf.name); while (old.length > Math.floor(list.length * .6)) old.shift();
  const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = buf;
  s.playbackRate.value = rate * (1 - loose + Math.random() * loose * 2); g.gain.value = v * (even ? Math.min(2.2, even / buf.loud) : 1); s.connect(g).connect(dst); track(s);
  // fade = cut from anywhere in a long recording: in over att seconds, gone after fade
  if (fade) { const v1 = g.gain.value; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v1, t + att); g.gain.exponentialRampToValueAtTime(.0005, t + fade); s.start(t, Math.random() * buf.duration); s.stop(t + fade + .05); return true; }
  s.start(t); return true;
}

// ---------- building blocks ----------
function osc(dst, t, type, f0, f1, dur, v, { att = .002, curve = 'exp', detune = 0 } = {}) {
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur) : o.frequency.linearRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  o.connect(g).connect(dst); track(o); o.start(t); o.stop(t + dur + .05); return o;
}
function nz(dst, t, dur, v, f0, f1, type = 'lowpass', q = 1, { att = .002, rate = 1, shape = 'exp' } = {}) {
  const s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain();
  s.buffer = NB; s.loop = true; s.playbackRate.value = rate * (.85 + Math.random() * .3); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att);
  shape === 'lin' ? g.gain.linearRampToValueAtTime(0, t + dur) : g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  s.connect(f).connect(g).connect(dst); track(s); s.start(t, Math.random() * 1.5); s.stop(t + dur + .05); return s;
}
// a cluster of tiny random ticks: crackle, gravel, glass tinkle, rattling debris
// Rendered once into a buffer and replayed (a few variants per recipe): it used to be up to 60 live noise sources,
// filters and envelopes per explosion, which is what pushed the audio thread past its budget in big fights.
const grains = new Map();
function grainBuf(dur, n, fLo, fHi, q) {
  const key = [dur.toFixed(1), n, fLo, fHi, q].join(), list = grains.get(key) || [];
  if (list.length >= 4) return list[Math.random() * 4 | 0];
  const sr = AC.sampleRate, len = Math.ceil((dur + .08) * sr), b = AC.createBuffer(1, len, sr), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const t0 = Math.pow(Math.random(), 1.6) * dur, f = fLo * Math.pow(fHi / fLo, Math.random()), td = .015 + Math.random() * .05;
    const a = (.4 + Math.random() * .6) * (1 - t0 / dur * .7), w = 2 * Math.PI * Math.min(f, sr * .45) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    const b0 = al / a0, b2 = -al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; // RBJ band-pass, same as the BiquadFilterNode
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const s0 = Math.floor(t0 * sr), m = Math.floor(td * sr), att = Math.max(1, Math.floor(.002 * sr)), k = Math.log(.0005) / m;
    for (let j = 0; j < m && s0 + j < len; j++) {
      const x = Math.random() * 2 - 1, y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y;
      d[s0 + j] += y * a * (j < att ? j / att : Math.exp(k * j));
    }
  }
  list.push(b); grains.delete(key); grains.set(key, list); if (LOWMEM && grains.size > 40) grains.delete(grains.keys().next().value); return b; // phones: the recipes not heard for longest go (it grew by megabytes a match)
}
function sprinkle(dst, t, dur, n, fLo, fHi, v, q = 8) {
  const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = grainBuf(dur, n, fLo, fHi, q); g.gain.value = v;
  s.playbackRate.value = .94 + Math.random() * .12; s.connect(g).connect(dst); track(s); s.start(t);
}
// metal: inharmonic partials ringing out (a struck panel, a bell, a hubcap)
function metal(dst, t, base, dur, v, n = 5) {
  const ratios = [1, 1.47, 2.09, 2.56, 3.39, 4.17, 5.43];
  for (let i = 0; i < n; i++) osc(dst, t, i ? 'sine' : 'triangle', base * ratios[i] * (1 + (Math.random() - .5) * .02), base * ratios[i] * .985, dur * (1 - i * .12), v / (1 + i * .7));
}

// a struck steel box: a short noise burst through a bank of narrow resonant filters at the box's (inharmonic) modes.
// No feedback loops: a resonant loop is exactly the kind of thing that can blow up and silence the whole mix.
function box(dst, t, base, v, n = 7, q = 28) {
  const ex = AC.createGain(); ex.gain.value = 1; nz(ex, t, .025, v, 5000, 1200, 'lowpass', .7, { att: .0005 });
  const g = AC.createGain(); g.gain.value = Math.sqrt(q) * .9; g.connect(dst); // narrow filters pass little level: make it back up
  for (let i = 0; i < n; i++) { const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = q * (1 - i * .06); f.frequency.value = Math.min(9000, base * Math.pow(1.53, i) * (1 + (Math.random() - .5) * .08)); ex.connect(f).connect(g); }
  setTimeout(() => { ex.disconnect(); g.disconnect(); }, (t - AC.currentTime + 1.5) * 1000);
}
// sheet steel flexing: a low inharmonic cluster whose loudness wobbles like a thunder sheet
function panel(dst, t, base, dur, v) {
  const wob = AC.createOscillator(), wg = AC.createGain(), g = AC.createGain(); wob.frequency.value = 7 + Math.random() * 6; wg.gain.value = v * .45;
  g.gain.value = v; wob.connect(wg).connect(g.gain); g.connect(dst); wob.start(t); wob.stop(t + dur + .1);
  for (const [r, a] of [[1, 1], [1.37, .8], [1.93, .55], [2.61, .4], [3.32, .3], [4.47, .2]]) osc(g, t, 'sine', base * r * (1 + (Math.random() - .5) * .03), base * r * .93, dur * (1.1 - r * .12), a * .5, { att: .003 });
}

// ---------- explosions ----------
// Every blast used to be one recipe: a short bang under the same synthesised thump, roar and crackle and one of two sub
// drops, so they all sounded like the same explosion (Pat 2026-12-22). Now each one is a different kind of blast,
// and the kinds, the recordings, the pitch and the tail are all dealt so none comes round again soon.
//   crack / body / deep / sub: levels of the bang, the recorded blast, the big low one, the sub hit
//   thump: [from Hz, to Hz, seconds, level] = the synthesised push of air
//   fire: [seconds, level, pitch, swell-in seconds] = burning fuel, cut from a recording of a real fire
//   tail: what comes down afterwards, [group, level, delay, pitch]: truck panels, pans, glass; again: a second blast this many seconds behind
// No long filtered noise in here: that's what read as radio static (Pat 2026-12-22). Noise is only the few-millisecond crack.
const BLASTS = {
  pop: { crack: .8, body: .4, thump: [170, 60, .22, .45], tail: [['metal-light', .14, .16, .9]] },                                          // small and dry
  snap: { crack: .7, body: .5, thump: [210, 80, .16, .4], tail: [['metal-light', .22, .14, .8], ['metal-light', .14, .36, 1]] },              // small, knocks a panel loose
  crack: { crack: 1, body: .65, sub: .22, thump: [150, 42, .5, .6], fire: [.8, .3, 1.15, .02], tail: [['metal-heavy', .2, .3, .8]] },          // hard and sharp
  whump: { crack: .15, body: .4, deep: .5, thump: [82, 34, 1.1, .8], fire: [2.2, .75, .8, .1], tail: [['glass', .12, .4, .9]] },               // a fuel fireball: soft front, long breath
  crunch: { crack: .5, body: .9, thump: [110, 45, .4, .45], fire: [.7, .2, 1, .03], tail: [['metal-crash', .26, .06, .85], ['metal-light', .22, .5, .75], ['metal-light', .14, .75, .9]] }, // tears a truck open
  slam: { crack: .35, deep: .9, sub: .3, thump: [100, 28, .8, .6], fire: [1.1, .3, .75, .04], tail: [['metal-heavy', .28, .4, .7], ['stone', .16, .5, .7]] }, // deep, and something heavy lands
  double: { crack: .6, body: .6, thump: [130, 40, .5, .55], fire: [1.4, .4, .95, .05], again: .13, tail: [['metal-light', .22, .5, .85], ['glass', .1, .6, 1]] }, // a gas bottle goes up behind it
  roll: { crack: .55, deep: .55, body: .4, thump: [95, 30, 1, .6], fire: [1.5, .35, .85, .05], tail: [['thunder-roll', .4, .18, .85], ['metal-heavy', .16, .8, .75]] }, // echoes off the hills
};
const BLAST_FOR = p => p < .4 ? ['pop', 'snap'] : p < .75 ? ['snap', 'crack', 'crunch', 'whump', 'double'] : p < 1.5 ? ['crack', 'whump', 'crunch', 'slam', 'double', 'roll'] : ['whump', 'slam', 'double', 'roll', 'crunch'];
const lastBlasts = [];
function dealBlast(p) {
  const all = BLAST_FOR(p), old = lastBlasts.slice(-Math.min(3, all.length - 1)), left = all.filter(k => !old.includes(k)), k = left[Math.random() * left.length | 0];
  lastBlasts.push(k); if (lastBlasts.length > 8) lastBlasts.shift(); return k;
}
// for the play stats: seconds a match ran with no sound allowed, restarts, skipped sounds, holes in the output (since the last call)
const stat = { off: 0, r: 0, d: 0, u: 0 };
export const audioOff = dt => { if (!ok()) stat.off += dt; };
export function audioStats() { const h = audioHealth, o = { snd_off: Math.round(stat.off), snd_restarts: h.reboots - stat.r, snd_skipped: dropped - stat.d, snd_gaps: h.underruns - stat.u, snd_room: Math.round(room * 100) }; Object.assign(stat, { off: 0, r: h.reboots, d: dropped, u: h.underruns }); return o; }
export const audioLoad = () => live; // sounds playing now, for the crash note
export const blastLog = () => lastBlasts.slice(); // tests

// ---------- one-shot effects. Every one takes an optional world position as its last argument. ----------
export const sfx = {
  boom(p = 1, at, kind) {
    if (!ok() || busy('boom', .03)) return;
    const big = Math.min(2.2, p), o = out(at, { wet: .32, range: 2.2 + big, dur: 3.5, room: .3, minGain: .005 }); if (!o) return; const { node, t } = o;
    const B = BLASTS[kind] || BLASTS[dealBlast(big)], rec = has('blast'), lv = 1.25 * Math.min(1, .5 + big * .4), low = 1.08 - big * .12, rnd = (a, b) => a + Math.random() * (b - a);
    duck(.5 * Math.min(1, big) * o.g);
    const hit = (t, k, r) => {
      if (B.crack) layer(node, t, 'explosion', B.crack * lv * k, low * r, { even: .28, loose: .16 });
      if (B.body) layer(node, t, 'blast', B.body * lv * k, low * r, { even: .36, loose: .18 });
    };
    hit(t, 1, 1); if (B.again) hit(t + B.again * rnd(.7, 1.6), rnd(.6, .95), rnd(.75, .9));
    if (B.deep) layer(node, t, 'blast-deep', B.deep * lv, low, { even: .36, loose: .2 });
    else if (big > 1.05) layer(node, t, 'blast-deep', .5 * Math.min(1, big - .5), low, { even: .36, loose: .2 }); // the big ones always have weight under them
    if (B.sub) layer(node, t, 'sub', B.sub * Math.min(1, big), rnd(.8, 1.25), { even: .36 });
    for (const [g, v, d, r] of B.tail || []) layer(node, t + d * rnd(.7, 1.5), g, 1.5 * v * Math.min(1, big), r);
    // the synthesised part sits under the recordings, bent a little differently each time (and stands in for them if they failed to load)
    const sy = AC.createGain(); sy.gain.value = rec ? .4 : 1; sy.connect(node); const pre = AC.createGain(), sh = shaper(2 + big); pre.connect(sh).connect(sy);
    const bend = rnd(.8, 1.25), [f0, f1, td, tv] = B.thump, len = .75 + big * .4;
    osc(pre, t, 'sine', f0 * bend, f1 * bend, td * len, tv, { att: .004 });                                        // the thump in your chest
    if (B.crack > .3) nz(pre, t, .035, .5, rnd(4000, 7000), 1500, 'lowpass', .7, { att: .001 });                   // the crack: too short to hiss
    if (B.fire) { const [fd, fv, fr, fa] = B.fire; if (has('fire-roar')) layer(node, t + .01, 'fire-roar', fv * lv, fr * bend, { even: .3, fade: fd * len, att: fa }); else nz(pre, t + .01, fd * len, fv * .6, 600, 80, 'lowpass', .9, { att: fa }); }
  },
  crunch(s = 1, at) {
    if (!ok() || busy('crunch', .045)) return; const v = Math.min(1.2, s), o = out(at, { wet: .15, range: 1.2, dur: 1.2, room: .25 }); if (!o) return; const { node, t } = o;
    const sy = mix(o, 'hit', 0.45);
    if (has('hit')) { layer(o.node, t, 'hit', .35 * v + .08, .9); layer(o.node, t + .005, 'metal-heavy', .32 * v, .95); if (v > .9) layer(o.node, t + .02, 'debris', .25 * v); }
    nz(sy, t, .09, .7 * v, 5000, 1500, 'bandpass', 1.3);
    nz(sy, t, .35 + v * .2, .5 * v, 1800, 260, 'bandpass', 2.5);
    osc(sy, t, 'square', 95 + Math.random() * 40, 42, .22, .14 * v);
    metal(sy, t + .01, 180 + Math.random() * 160, .5 + v * .4, .14 * v, 4);
    sprinkle(sy, t + .05, .5, 8 + Math.round(v * 8), 1500, 6000, .16 * v, 6);
  },
  // ---------- metal on metal ----------
  // s: how hard (0..2). against: 'truck' (two food trucks: two bodies ringing), 'metal' (a dumpster, a sign, a rail car),
  // 'ground' (landing on a roof or side), anything else (a wall: only your own panels ring). glance: 0..1, how much it was
  // a sideswipe rather than a head-on, which turns some of the bang into a grinding screech. heavy: mass of what you hit.
  metalHit(s = 1, at, { against = 'metal', glance = 0, heavy = 1, key = 'mh' } = {}) {
    if (!ok() || busy(key, .06)) return; const v = Math.min(2, Math.max(.15, s));
    const o = out(at, { wet: .2 + v * .06, range: 1.2 + v * .4, dur: 2.2, room: .3 }); if (!o) return; const t = o.t, r = () => .85 + Math.random() * .3;
    const node = AC.createGain(); node.gain.value = .78; node.connect(o.node); // sit it level with the other crashes
    const hard = Math.min(1, v), big = Math.max(0, v - 1), gl = Math.min(1, glance), head = 1 - gl * .7;
    // the hit: a hard broadband crack and the thump of a few tonnes meeting
    nz(node, t, .03 + hard * .02, .55 * hard * head + .1, 7000 * r(), 2500, 'highpass', .8, { att: .0005 });
    osc(node, t, 'sine', (against === 'ground' ? 75 : 95) * r(), 38, .2 + v * .12, (.35 + .25 * hard) * head * Math.min(1.5, heavy), { att: .002 });
    // the big panels: a hollow "bwong", lower and longer the harder it is; a truck on a truck gets two, slightly apart
    panel(node, t, (88 + Math.random() * 40) / (1 + big * .3), .35 + v * .35, .26 * hard * head);
    if (against === 'truck') panel(node, t + .012, (120 + Math.random() * 50) / (1 + big * .25), .3 + v * .3, .2 * hard * head);
    // the box ringing: a noise burst into two combs tuned to the truck body (and the thing it hit)
    box(node, t, 180 + Math.random() * 90, .3 * hard + .08);
    if (against === 'truck' || against === 'metal') box(node, t + .006, (against === 'truck' ? 240 : 300 / Math.min(2, Math.max(.5, heavy))) + Math.random() * 80, .25 * hard + .06);
    // the clang: bright inharmonic partials, hubcaps, the serving hatch, the menu board
    metal(node, t + .004, (230 + Math.random() * 200) / (against === 'truck' ? 1 : Math.min(1.6, Math.max(.7, heavy))), .35 + v * .4, .09 * hard * head + .03, 5);
    if (against === 'truck' || against === 'metal') metal(node, t + .011, 520 + Math.random() * 380, .25 + v * .3, .05 * hard + .02, 4);
    // crumple: the panel giving way, a dry crackle of bending sheet
    if (v > .45) { sprinkle(node, t + .015, .12 + big * .15, 10 + Math.round(v * 10), 700, 3200, .22 * Math.min(1, v - .3), 2.2); nz(node, t + .01, .18 + big * .1, .3 * hard, 1600, 500, 'bandpass', 2.2); }
    if (v > 1) osc(node, t + .03, 'sawtooth', 70 * r(), 46, .25 + big * .2, .05 * big, { att: .02 }); // a groan as the frame twists
    // a sideswipe: steel dragging on steel
    if (gl > .25) {
      const d = .18 + gl * .35 + v * .1; nz(node, t, d, .22 * gl * (.6 + hard * .4), 2600 * r(), 1700, 'bandpass', 7, { att: .02 });
      osc(node, t, 'sawtooth', 1150 * r(), 980, d * .8, .012 * gl, { att: .03, curve: 'lin' }); metal(node, t + .01, 1300 + Math.random() * 900, d, .025 * gl, 3);
    }
    // the bits that come loose: a bolt, a hubcap, a napkin dispenser
    if (v > .7) { sprinkle(node, t + .12, .5 + big * .4, 5 + Math.round(v * 6), 2500, 8000, .1, 10); for (let i = 0; i < 1 + Math.round(big * 2); i++) metal(node, t + .2 + Math.random() * .5, 1500 + Math.random() * 1500, .12, .03, 3); }
    // recorded layers (src/sfx/): the real crash on top, the synth underneath for weight and variety
    if (has('metal-heavy')) {
      node.gain.value *= .55; const o2 = o.node;
      if (v > .9 || against === 'truck') layer(o2, t, 'metal-heavy', .68 * Math.min(1.3, v), 1.05 - big * .15); else layer(o2, t, 'metal-light', .45 * v + .12);
      if (v > .8) layer(o2, t + .01, 'metal-crash', .58 * Math.min(1.4, v - .3), 1 - big * .12);
      if (v > 1.25 && has('car-crash') && !busy('carcrash', .7)) layer(o2, t, 'car-crash', .42 * Math.min(1.2, v - .9), 1 - big * .08);
      if (v > 1.2) { layer(o2, t, 'sub', .35 * big); layer(o2, t + .15 + Math.random() * .2, 'debris', .3 * Math.min(1, v - .8)); }
      if (gl > .35) layer(o2, t, 'metal-scrape', .4 * gl);
    }
  },
  // ---------- what things are made of: every prop crash and bullet hit sounds like its material ----------
  // mat: wood | metal | plastic | glass | stone | soft | hay | rubber | ice
  impact(mat = 'metal', s = 1, at) {
    if (!ok() || busy('imp-' + mat, .04)) return; const v = Math.min(1.3, Math.max(.2, s));
    if (mat === 'metal') return sfx.metalHit(v * .8, at, { against: 'metal', key: 'mh-prop' }); if (mat === 'glass') return sfx.glass(at);
    if (mat === 'tree') return sfx.treeHit(at, v); if (mat === 'leaves') return sfx.rustle(at, v);
    const o = out(at, { wet: .16, range: 1.1, dur: 1.4, room: .2 }); if (!o) return; const { node, t } = o, r = () => .85 + Math.random() * .3;
    if (mat === 'wood' && has('wood') && v > .45) layer(node, t, 'wood', .6 * v, .9 + Math.random() * .2);
    if (mat === 'stone' && has('stone') && v > .45) layer(node, t, 'stone', .6 * v);
    if (mat === 'wood') { // a hollow knock, the crack of a board going, splinters
      osc(node, t, 'triangle', 180 * r(), 90, .16, .35 * v); nz(node, t, .05, .5 * v, 2400 * r(), 900, 'bandpass', 3);
      if (v > .5) { nz(node, t + .02, .22, .45 * v, 3500, 1200, 'bandpass', 1.2); sprinkle(node, t + .04, .45, 10 + Math.round(v * 10), 1800, 6500, .18 * v, 7); } // splintering
      osc(node, t, 'sine', 95 * r(), 60, .25, .25 * v);
    } else if (mat === 'plastic') { // a bright hollow tock and a skittering bounce
      osc(node, t, 'square', 520 * r(), 380, .06, .12 * v); nz(node, t, .05, .35 * v, 3200 * r(), 2000, 'bandpass', 4);
      for (let i = 1; i < 4; i++) { const tt = t + i * (.11 - i * .02); osc(node, tt, 'square', 480 * r(), 360, .04, .07 * v / i); }
    } else if (mat === 'stone') { // a dead heavy thud, grit and chips
      osc(node, t, 'sine', 70 * r(), 38, .35, .55 * v); nz(node, t, .3, .4 * v, 1200, 200, 'lowpass', .8); sprinkle(node, t + .02, .6, 12, 600, 3000, .2 * v, 4);
    } else if (mat === 'soft' || mat === 'hay') { // a muffled whump and a rustle
      osc(node, t, 'sine', 90 * r(), 50, .2, .4 * v); nz(node, t, .4, .35 * v, mat === 'hay' ? 2600 : 900, 400, 'bandpass', .8, { att: .01 });
      if (mat === 'hay') sprinkle(node, t + .03, .5, 16, 2000, 7000, .07 * v, 3);
    } else if (mat === 'rubber') { osc(node, t, 'sine', 140 * r(), 70, .18, .45 * v); osc(node, t + .12, 'sine', 120, 70, .12, .18 * v); }
    else if (mat === 'ice') { nz(node, t, .08, .5 * v, 6000, 3000, 'highpass', 1); for (let i = 0; i < 8; i++) { const f = 1800 + Math.random() * 3000; osc(node, t + Math.random() * .3, 'sine', f, f * .97, .1, .05 * v); } osc(node, t, 'sine', 110, 60, .3, .3 * v); }
  },
  // a bullet / fry pellet / shrapnel striking something
  hitMat(mat = 'metal', at) {
    if (!ok() || busy('hit-' + mat, .035)) return; const o = out(at, { wet: .12, range: .9, dur: .8, minGain: .03 }); if (!o) return; const { node, t } = o;
    if (mat === 'metal' && has('metal-light') && Math.random() < .3) layer(node, t, 'metal-light', .18, 1.3 + Math.random() * .3);
    if (mat === 'metal') { const f = 1800 + Math.random() * 1600; osc(node, t, 'sine', f, f * (Math.random() < .35 ? .45 : .92), Math.random() < .35 ? .35 : .12, .08); nz(node, t, .03, .3, 7000, 4000, 'highpass', 1); } // a ping, sometimes a ricochet whine
    else if (mat === 'wood' || mat === 'tree') { nz(node, t, .04, .4, 1800, 900, 'bandpass', 4); osc(node, t, 'triangle', 240, 140, .06, .15); }
    else if (mat === 'glass') { nz(node, t, .05, .3, 8000, 5000, 'highpass', 1); for (let i = 0; i < 4; i++) { const f = 3000 + Math.random() * 4000; osc(node, t + Math.random() * .1, 'sine', f, f, .08, .04); } }
    else if (mat === 'stone') { nz(node, t, .05, .45, 2600, 900, 'bandpass', 2); sprinkle(node, t + .01, .15, 4, 1500, 5000, .1, 5); }
    else if (mat === 'plastic') { osc(node, t, 'square', 700, 500, .03, .08); nz(node, t, .03, .25, 3800, 2500, 'bandpass', 5); }
    else { nz(node, t, .06, .3, 900, 500, 'bandpass', 1.5); }
  },
  // something big made of wood or canvas giving way after burning: a groan, a crack, the crash and a flurry of sparks
  collapse(mat = 'wood', at) {
    if (!ok() || busy('collapse', .3)) return; const o = out(at, { wet: .3, range: 1.6, dur: 3, room: .3 }); if (!o) return; const { node, t } = o;
    const sy = mix(o, 'wood', 0.5);
    if (has('wood')) { layer(o.node, t + .55, 'wood', .7, .8); layer(o.node, t + .65, 'debris', .5, .85); }
    osc(sy, t, 'sawtooth', 85, 55, .8, .05, { att: .2, curve: 'lin' }); nz(sy, t + .55, .12, .6, 3000, 1200, 'bandpass', 2);
    osc(sy, t + .6, 'sine', 80, 34, .6, .55); nz(sy, t + .6, .9, .5, 1600, 200, 'lowpass', .8); sprinkle(sy, t + .7, 1.4, 30, 1200, 7000, .18, 6);
  },
  // a fire that keeps going: called every so often by anything burning near the camera
  crackle(at, big = 1) {
    if (!ok() || busy('crackle', .09)) return; const o = out(at, { wet: .12, range: .8 + big * .4, dur: 1.4, minGain: .02 }); if (!o) return; const { node, t } = o;
    nz(node, t, 1.2, .07 * big, 700, 500, 'bandpass', .6, { att: .3, shape: 'lin' }); // the roar under it
    sprinkle(node, t, 1.2, 6 + Math.round(big * 8), 1500, 8000, .12, 6);                // pops and snaps
    if (Math.random() < .25) { const tt = t + Math.random() * .8; nz(node, tt, .03, .35, 2400, 1200, 'bandpass', 3); }  // a knot popping
  },
  // ---------- quirks ----------
  moo(at, upset = false) { // a sawtooth through a vowel filter that slides from "mm" to "ooo", with a wobble
    if (!ok() || busy('moo', .4)) return; const o = out(at, { wet: .2, range: 1.4, dur: 2 }); if (!o) return; const { node, t } = o;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(upset ? 1100 : 750, t + .35); f.frequency.linearRampToValueAtTime(380, t + (upset ? .8 : 1.2)); f.connect(node);
    const p0 = upset ? 190 : 120 + Math.random() * 30, d = upset ? .8 : 1.25;
    const vib = AC.createOscillator(), vg = AC.createGain(); vib.frequency.value = 5.5; vg.gain.value = upset ? 9 : 4; vib.connect(vg);
    const s1 = AC.createOscillator(), g1 = AC.createGain(); s1.type = 'sawtooth'; s1.frequency.setValueAtTime(p0 * .85, t); s1.frequency.linearRampToValueAtTime(p0, t + .25); s1.frequency.linearRampToValueAtTime(p0 * (upset ? 1.2 : .8), t + d); vg.connect(s1.frequency);
    g1.gain.setValueAtTime(0, t); g1.gain.linearRampToValueAtTime(.28, t + .12); g1.gain.setValueAtTime(.28, t + d - .3); g1.gain.linearRampToValueAtTime(0, t + d); s1.connect(g1); g1.connect(f);
    s1.start(t); vib.start(t); s1.stop(t + d + .05); vib.stop(t + d + .05); nz(node, t, d * .8, .03, 600, 400, 'bandpass', 1, { att: .2 });
  },
  boing(at, v = 1) { // big rubbery spring: a sine that bends up then wobbles down
    if (!ok() || busy('boing', .15)) return; const o = out(at, { wet: .15, range: 1.3, dur: 1.2 }); if (!o) return; const { node, t } = o;
    const s1 = AC.createOscillator(), g1 = AC.createGain(); s1.type = 'triangle'; s1.frequency.setValueAtTime(90, t); s1.frequency.exponentialRampToValueAtTime(420, t + .12); s1.frequency.exponentialRampToValueAtTime(140, t + .7);
    const lf = AC.createOscillator(), lg = AC.createGain(); lf.frequency.value = 14; lg.gain.value = 40; lf.connect(lg); lg.connect(s1.frequency);
    g1.gain.setValueAtTime(.45 * v, t); g1.gain.exponentialRampToValueAtTime(.001, t + .8); s1.connect(g1); g1.connect(node); s1.start(t); lf.start(t); s1.stop(t + .85); lf.stop(t + .85);
    osc(node, t, 'sine', 70, 40, .25, .5 * v); nz(node, t, .15, .25 * v, 900, 300, 'lowpass', 1);
  },
  deflate(at) { // fan cuts, air rushes out, a sad little raspberry
    if (!ok() || busy('deflate', .3)) return; const o = out(at, { wet: .15, range: 1.1, dur: 1.6 }); if (!o) return; const { node, t } = o;
    nz(node, t, 1.1, .35, 2600, 500, 'bandpass', 1.2, { att: .02 }); osc(node, t + .1, 'sawtooth', 160, 70, .9, .1, { curve: 'lin' }); osc(node, t, 'square', 120, 40, .4, .05);
  },
  inflate(at) { if (!ok() || busy('inflate', .3)) return; const o = out(at, { wet: .1, range: .9, dur: 1.4 }); if (!o) return; nz(o.node, o.t, 1.2, .18, 400, 2400, 'bandpass', 1.4, { att: .5, shape: 'lin' }); },
  // your own hit landed (game.js hitFeel): a tight low punch and a crisp knock, close up and centred because it's yours.
  // A run of hits climbs a whole step each, so a long burst sounds like it's winding up. v 0..1, chain 0..8.
  // On top sits a short two-note steel "tink" up where engines, rain and explosions leave room, and everything else
  // dips under it for a tenth of a second: nothing else in the game makes that sound, so it always means "you hit them".
  confirm(v = .5, chain = 0) {
    if (!ok() || busy('confirm', .05)) return; const o = out(null, { wet: .05, dur: .7, busName: 'hit' }); if (!o) return; const t = o.t, up = Math.pow(2, chain / 6);
    const node = AC.createGain(); node.gain.value = .56; node.connect(o.node);
    const w = bus.world.gain; w.cancelScheduledValues(t); w.setTargetAtTime(1 - .3 - .3 * v, t, .008); w.setTargetAtTime(1, t + .09 + .06 * v, .09);
    osc(node, t, 'sine', 160, 52, .13 + v * .06, .75 * v + .15, { att: .001 });              // the punch
    nz(node, t, .03, .45 * v + .12, 5200, 2600, 'bandpass', 1.1, { att: .0004 });           // the knock
    if (has('metal-heavy')) layer(node, t, 'metal-heavy', .18 + .22 * v, 1.2 * Math.min(1.6, up));
    if (has('debris') && v > .8) layer(node, t + .03, 'debris', .18);
    const f = 1320 * up; osc(node, t + .002, 'triangle', f, f, .07, .1 + .1 * v); osc(node, t + .032, 'triangle', f * 1.5, f * 1.5, .11 + .1 * v, .08 + .12 * v); // the tink, rising with the run
    if (v > .7) osc(node, t + .032, 'sine', f * 2.25, f * 2.25, .3, .06 * v);                 // a big one rings on
  },
  stamp(tier = 0) { // a rubber stamp on the counter: a soft thunk, and a small bell note that sits higher the longer you flew
    if (!ok() || busy('stamp', .1)) return; const o = out(null, { wet: .06, dur: .6 }); if (!o) return; const t = o.t;
    osc(o.node, t, 'sine', 190, 75, .1, .34, { att: .001 }); nz(o.node, t, .03, .12, 1800, 700, 'bandpass', .9);
    const f = 660 * 2 ** ([0, 4, 7, 12][tier] / 12); osc(o.node, t + .05, 'triangle', f, f, .16 + tier * .05, .07 + tier * .015);
  },
  ding(at) { // the strongman bell
    if (!ok() || busy('ding', .3)) return; const o = out(at, { wet: .35, range: 1.8, dur: 3 }); if (!o) return; metal(o.node, o.t, 880, 2.4, .32, 6); osc(o.node, o.t, 'sine', 1760, 1760, 1.6, .12);
  },
  thunk(at, v = 1) { // a ball, a puck, a pad: a dull hit with a woody knock
    if (!ok() || busy('thunk', .06)) return; const o = out(at, { wet: .12, range: 1, dur: .8 }); if (!o) return; const { node, t } = o;
    osc(node, t, 'sine', 160, 70, .18, .5 * v); nz(node, t, .06, .35 * v, 1400, 600, 'bandpass', 2); osc(node, t, 'triangle', 420, 260, .05, .15 * v);
  },
  pitch(at) { // the pitching machine's wheels catching a ball: a whir and a pop
    if (!ok() || busy('pitch', .2)) return; const o = out(at, { wet: .1, range: .9, dur: .8 }); if (!o) return; const { node, t } = o;
    nz(node, t, .25, .12, 700, 1800, 'bandpass', 3, { att: .05 }); nz(node, t + .22, .05, .4, 2000, 900, 'bandpass', 2); osc(node, t + .22, 'sine', 300, 140, .08, .2);
  },
  gumballs(at) { // dozens of hard little balls hitting the ground
    if (!ok()) return; const o = out(at, { wet: .1, range: 1, dur: 2.2 }); if (!o) return; const { node, t } = o;
    for (let i = 0; i < 40; i++) { const tt = t + .15 + Math.random() * 1.6 * Math.random(), f = 1800 + Math.random() * 2400; osc(node, tt, 'sine', f, f * .8, .035, .05 + Math.random() * .05); }
  },
  clank(at) {
    if (!ok() || busy('clank', .03)) return; const o = out(at, { wet: .15, dur: 1 }); if (!o) return;
    metal(o.node, o.t, 380 + Math.random() * 520, .55, .16, 5); nz(o.node, o.t, .03, .3, 6000, 3000, 'highpass');
  },
  glass(at) {
    if (!ok() || busy('glass', .05)) return; const o = out(at, { wet: .22, dur: 1.5 }); if (!o) return; const { node, t } = o;
    const sy = mix(o, 'glass', 0.35);
    if (has('glass')) { layer(o.node, t, 'glass', .6); }
    nz(sy, t, .08, .45, 9000, 4000, 'highpass', 1);
    for (let i = 0; i < 16; i++) { const tt = t + Math.pow(Math.random(), 1.5) * .7, f = 2800 + Math.random() * 5200; osc(sy, tt, 'sine', f, f * .99, .08 + Math.random() * .2, .05 * (1 - (tt - t))); }
    sprinkle(sy, t + .1, .8, 14, 3000, 9000, .1, 10);
  },
  chainlink(at, s = 1) { // a chain-link fence taking a truck: the whole mesh jingling, the wire singing in its frame, a post clanging
    if (!ok() || busy('chainlink', .07)) return; const v = Math.min(1.3, Math.max(.15, s)), len = .5 + v * .8, o = out(at, { wet: .16, range: 1.2 + v * .3, dur: len + .6 }); if (!o) return; const { node, t } = o;
    sprinkle(node, t, len, 26 + Math.round(v * 44), 2600, 7800, .2 * v + .04, 14);                                                  // hundreds of loose links ticking on each other
    for (let i = 0, n = 3 + Math.round(v * 3); i < n; i++) nz(node, t + i * (.075 + Math.random() * .02), .1, .26 * v * Math.pow(.72, i), 5200 + Math.random() * 1400, 3600, 'bandpass', 2.4, { att: .008 }); // the mesh slapping back and forth: shing-shing-shing
    if (v > .4) { metal(node, t, 310 + Math.random() * 70, .5 + v * .4, .06 * v, 5); osc(node, t, 'triangle', 128, 118, .35, .16 * v); if (has('metal-light')) layer(node, t, 'metal-light', .34 * v, 1.25 + Math.random() * .2); } // the pipe frame
    if (v > .7) for (let i = 0; i < 3; i++) metal(node, t + .12 + Math.random() * .4, 1500 + Math.random() * 1300, .16, .025, 3); // ties pinging off
  },
  freeze(at, s = 1) { // ice racing across open water: a rising glassy crackle, then a creak as it locks
    if (!ok() || busy('freeze', .2)) return; const o = out(at, { wet: .3, range: 1.2, dur: 2.4 }); if (!o) return; const { node, t } = o;
    sprinkle(node, t, 1.9, 60, 3000, 9000, .13 * s, 11); nz(node, t, 1.7, .07 * s, 2600, 7000, 'bandpass', 3, { att: .9 });
    for (let i = 0; i < 9; i++) { const f = 1500 + i * 230 + Math.random() * 260; osc(node, t + i * .18 + Math.random() * .08, 'sine', f, f * 1.03, .22, .03 * s); }
  },
  iceLock(at, s = 1) { // the last gap closing: a dull knock through the sheet and that long falling zing lake ice makes
    if (!ok() || busy('iceLock', .2)) return; const o = out(at, { wet: .35, range: 1.3, dur: 1.4 }); if (!o) return; const { node, t } = o;
    osc(node, t, 'sine', 105, 55, .3, .4 * s); nz(node, t, .06, .35 * s, 5200, 2400, 'highpass', 1); osc(node, t + .02, 'sine', 2100, 320, .5, .06 * s); sprinkle(node, t + .03, .4, 10, 2500, 8000, .1 * s, 9);
  },
  shatter(at, big = 1) { // a lamp head or a window letting go: a sharp crack, then a cascade of glass hitting the ground
    if (!ok() || busy('shatter', .08)) return; const o = out(at, { wet: .25, range: 1.3, dur: 2 }); if (!o) return; const { t } = o;
    const sy = mix(o, 'glass', .3);
    if (has('glass')) { layer(o.node, t, 'glass', .75 * big, .95 + Math.random() * .1); layer(o.node, t + .012, 'glass', .5 * big, .8 + Math.random() * .1); if (big > .8) { layer(o.node, t + .03, 'glass', .4, 1.15); layer(o.node, t + .02, 'debris', .3, 1.1); } }
    nz(sy, t, .05, .55 * big, 10000, 5000, 'highpass', 1);
    sprinkle(sy, t + .04, .5, 18, 3500, 11000, .14 * big, 12); sprinkle(sy, t + .35, .9, 12, 2500, 8000, .08 * big, 10); // the shards landing, then the last few skittering
  },
  woodBurst(at, s = 1) { // a barrel or crate bursting: a hollow knock and the staves clattering away
    if (!ok() || busy('woodBurst', .06)) return; const o = out(at, { wet: .15, dur: 1.4 }); if (!o) return; const { t } = o;
    const sy = mix(o, 'wood', .35);
    if (has('wood')) { layer(o.node, t, 'wood', .7 * s, .9 + Math.random() * .25); layer(o.node, t + .03, 'debris', .3 * s, 1); }
    osc(sy, t, 'sine', 190, 70, .18, .35 * s); nz(sy, t, .08, .4 * s, 2600, 900, 'bandpass', 1.5);
    sprinkle(sy, t + .06, .6, 10, 600, 3200, .12 * s, 5);
  },
  cartBurst(at, s = 1) { // a vendor cart going over: a tinny steel clang, the bell, a wet splat of the stock and a flutter of napkins
    if (!ok() || busy('cartBurst', .1)) return; const o = out(at, { wet: .2, range: 1.2, dur: 1.8 }); if (!o) return; const { node, t } = o;
    if (has('metal-light')) layer(node, t, 'metal-light', .6 * s, 1.1 + Math.random() * .2);
    if (has('splat')) { layer(node, t + .02, 'splat', .8 * s, .9 + Math.random() * .2); layer(node, t + .12 + Math.random() * .1, 'splat', .5 * s, 1.1 + Math.random() * .2); }
    if (has('paper')) layer(node, t + .05, 'paper', .5 * s, 1 + Math.random() * .2);
    if (has('debris')) layer(node, t + .35 + Math.random() * .15, 'debris', .25 * s, 1.15);
    const sy = mix(o, 'splat', .35);
    osc(sy, t, 'triangle', 2350, 2300, .5, .05 * s, { att: .002 }); osc(sy, t + .003, 'sine', 3520, 3500, .35, .025 * s); // the cart bell, knocked
    nz(sy, t, .12, .3 * s, 1400, 500, 'bandpass', 1.2); sprinkle(sy, t + .08, .5, 9, 900, 3600, .08 * s, 5);
  },
  growl(at, kind = 'wolf', big = false) { // a grizzly's huff and roar, a wolf's snarl, a fox's yip
    if (!ok() || busy('growl', .8)) return; const o = out(at, { wet: .2, range: 1.4, dur: 2 }); if (!o) return; const { node, t } = o;
    if (kind === 'vulture') { nz(node, t, .5, .12, 900, 400, 'bandpass', 3, { att: .05 }); return; } // a hiss: they have no voice box
    if (kind === 'fox') { for (let i = 0; i < 3; i++) osc(node, t + i * .16, 'sawtooth', 1300, 700, .09, .07); return; }
    const f = kind === 'bear' ? 70 : 150, d = big ? 1.4 : .6;
    osc(node, t, 'sawtooth', f, f * .8, d, big ? .22 : .12, { att: .08 }); osc(node, t, 'square', f * 1.5, f * 1.1, d * .9, .05, { att: .1 });
    nz(node, t, d, big ? .28 : .14, kind === 'bear' ? 700 : 1400, kind === 'bear' ? 300 : 700, 'bandpass', 2, { att: .06 });
  },
  squawk(at) { // a gull: two or three falling cries
    if (!ok() || busy('squawk', .5)) return; const o = out(at, { wet: .25, range: 1.2, dur: 1.2 }); if (!o) return; const { node, t } = o;
    const n = 1 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) { const f = 1500 + Math.random() * 300; osc(node, t + i * .22, 'sawtooth', f, f * .55, .18, .035, { att: .02 }); osc(node, t + i * .22, 'square', f * 1.5, f * .8, .16, .012); }
  },
  rustle(at, s = 1) { // driving through a bush: the branches whip, the leaves thrash, twigs snap. Louder the faster you hit it
    if (!ok() || busy('rustle', .12)) return; const v = Math.min(1.3, Math.max(.25, s)), o = out(at, { wet: .08, dur: 1.4 }); if (!o) return; const { node, t } = o;
    if (has('foliage')) {
      layer(node, t, 'swish', .45 * v, 1.05 + Math.random() * .25);
      layer(node, t + .01, 'foliage', .75 * v, .95 + Math.random() * .2); layer(node, t + .07 + Math.random() * .05, 'foliage', .5 * v, 1.1 + Math.random() * .2);
      if (v > .7) { layer(node, t + .03, 'foliage', .4 * v, .8); layer(node, t + .05, 'wood', .12 * v, 1.6 + Math.random() * .3); } // a few twigs going
    }
    const sy = mix(o, 'foliage', .3);
    nz(sy, t, .45, .22 * v, 5200, 2200, 'bandpass', .7, { att: .04 }); sprinkle(sy, t + .02, .35, 7, 1500, 5000, .08 * v, 6);
  },
  // a truck into a tree trunk: the thunk of the trunk, the wood splitting, the whole crown thrashing overhead
  treeHit(at, s = 1, big = 1) {
    if (!ok() || busy('treeHit', .1)) return; const v = Math.min(1.3, Math.max(.2, s)), o = out(at, { wet: .2, range: 1.3, dur: 2, room: .2 }); if (!o) return; const { node, t } = o, r = () => .9 + Math.random() * .2;
    if (has('wood-heavy')) layer(node, t, 'wood-heavy', .75 * v, (.75 - big * .08) * r());
    if (has('wood') && v > .3) { layer(node, t + .008, 'wood', .7 * v, (.85 - big * .08) * r()); if (v > .8) layer(node, t + .05, 'wood', .4 * v, 1.15 * r()); }
    if (has('foliage')) { layer(node, t + .06, 'foliage', .5 * v * big, .85 * r()); layer(node, t + .14, 'foliage', .35 * v * big, 1.05 * r()); layer(node, t + .03, 'swish', .3 * v * big, .8 * r()); }
    const sy = mix(o, 'wood-heavy', .3);
    osc(sy, t, 'sine', 85 * r(), 45, .3, .45 * v); nz(sy, t, .05, .4 * v, 2000, 800, 'bandpass', 3);
    if (v > .5) sprinkle(sy, t + .03, .4, 8 + Math.round(v * 8), 1800, 6000, .12 * v, 7); // splinters
  },
  // a tree giving way: the trunk splits with a crack, the crown swishes down through the air, branches smash into the ground
  treeFall(at, s = 1) {
    if (!ok() || busy('treeFall', .25)) return; const o = out(at, { wet: .3, range: 1.7, dur: 3.2, room: .3 }); if (!o) return; const { node, t } = o, r = () => .9 + Math.random() * .2;
    const land = .75 + s * .35; // a bigger tree takes longer to come down
    if (has('wood')) { layer(node, t, 'wood', .85 * s, .7 * r()); layer(node, t + .06, 'wood', .55 * s, .95 * r()); layer(node, t + .2, 'wood', .3 * s, 1.25 * r()); } // the split, then the fibres tearing
    if (has('swish')) { layer(node, t + land * .45, 'swish', .45 * s, .6 * r()); layer(node, t + land * .7, 'swish', .35 * s, .75 * r()); }
    if (has('foliage')) { layer(node, t + land, 'foliage', .8 * s, .7 * r()); layer(node, t + land + .05, 'foliage', .6 * s, .9 * r()); layer(node, t + land + .18, 'foliage', .4 * s, 1.1 * r()); }
    if (has('wood-heavy')) layer(node, t + land, 'wood-heavy', .8 * s, .55 * r());
    if (has('debris')) layer(node, t + land + .08, 'debris', .25 * s, .8);
    if (has('sub') && s > .6) layer(node, t + land, 'sub', .25 * s);
    const sy = mix(o, 'wood', .3);
    osc(sy, t, 'sine', 70, 40, .4, .4 * s); sprinkle(sy, t + .02, .5, 14, 1500, 6000, .14 * s, 8);
    osc(sy, t + land, 'sine', 60, 32, .5, .5 * s); nz(sy, t + land, .7, .3 * s, 3000, 900, 'bandpass', .7, { att: .02 });
  },
  whoosh(at) {
    if (!ok() || busy('whoosh', .04)) return; const o = out(at, { wet: .12, dur: 1 }); if (!o) return;
    nz(o.node, o.t, .55, .32, 600, 3600, 'bandpass', 2.5, { att: .03 }); osc(o.node, o.t, 'sawtooth', 140, 520, .3, .03);
  },
  thud(s = 1, at) {
    if (!ok() || busy('thud', .04)) return; const v = Math.min(1, s), o = out(at, { wet: .1, dur: .8, room: .2 }); if (!o) return;
    const sy = mix(o, 'hit', 0.5);
    if (has('hit')) { layer(o.node, o.t, 'hit', .5 * v, .8); }
    osc(sy, o.t, 'sine', 90, 38, .25, .55 * v); nz(sy, o.t, .18, .4 * v, 600, 90); sprinkle(sy, o.t + .02, .25, 5, 300, 1500, .12 * v, 3);
  },
  scrape(at) {
    if (!ok() || busy('scrape', .07)) return; const o = out(at, { wet: .08, dur: .6 }); if (!o) return;
    nz(o.node, o.t, .22, .12, 3200 + Math.random() * 1500, 2200, 'bandpass', 6); metal(o.node, o.t, 900 + Math.random() * 700, .2, .03, 3);
  },
  horn(at) { // a truck horn (recorded when we have one; else a two-tone synth horn, slightly out of tune with itself)
    if (!ok() || busy('horn', .25)) return;
    if (has('horn')) { const o = out(at, { wet: .2, range: 3, dur: 1.4 }); if (o) pick(o.node, o.t, 'horn', 0, .5, .8); return; } const o = out(at, { wet: .25, range: 3, dur: 1 }); if (!o) return; const sh = shaper(3); sh.connect(o.node);
    for (const [f, d] of [[233, 0], [294, 7], [349, -5]]) { osc(sh, o.t, 'sawtooth', f, f, .5, .07, { att: .02, detune: d }); }
  },
  honk(at, who) { // a truck's own horn (D-pad up / H). Each truck has its own: one of the recorded horns at its own pitch
    if (!ok() || busy('honk', .18)) return;
    if (has('horn')) { const o = out(at, { wet: .18, range: 3, dur: 1.4 }); if (!o) return; const h = HORNS[who] || [hash(who) % 2, .9 + (hash(who) >> 3) % 5 * .05]; pick(o.node, o.t, 'horn', h[0], .62, h[1]); return; }
    const kind = Math.floor(Math.random() * 3); const o = out(at, { wet: .22, range: 3, dur: 1.2 }); if (!o) return; const sh = shaper(2.4); sh.connect(o.node);
    if (kind === 0) { for (const [f, d] of [[185, 0], [220, 6], [277, -4]]) osc(sh, o.t, 'sawtooth', f, f * .985, .7, .07, { att: .03, detune: d }); } // big rig: a low sour chord
    else if (kind === 1) { for (const t of [0, .16]) for (const f of [415, 523]) osc(sh, o.t + t, 'square', f, f, .12, .05, { att: .005 }); } // compact: beep-beep
    else { osc(sh, o.t, 'sawtooth', 260, 300, .16, .07, { att: .01 }); osc(sh, o.t + .15, 'sawtooth', 300, 540, .22, .08); osc(sh, o.t + .38, 'sawtooth', 540, 380, .34, .07); } // old klaxon: ah-oo-gah
  },
  trainHorn(at) { // a five-chime air horn: a big sour chord that hangs in the air
    if (!ok() || busy('thorn', .9)) return; const o = out(at, { wet: .45, range: 6, dur: 3, minGain: .004 }); if (!o) return; const sh = shaper(1.6); sh.connect(o.node);
    for (const [f, d] of [[262, 0], [311, 5], [370, -4], [440, 3], [523, -6]]) osc(sh, o.t, 'sawtooth', f, f * .99, 1.9, .045, { att: .06, detune: d });
  },
  crossingBell(at) { if (!ok() || busy('bell', .22)) return; const o = out(at, { wet: .22, range: 2.2, dur: 1 }); if (!o) return; metal(o.node, o.t, 1240, .45, .07, 4); },
  rumble(at) { // the ground shaking under a train
    if (!ok() || busy('rumble', .35)) return; const o = out(at, { wet: .3, range: 4, dur: 1.4, minGain: .006 }); if (!o) return;
    nz(o.node, o.t, 1.1, .4, 200, 90, 'lowpass', .7, { att: .12 }); for (let k = 0; k < 4; k++) { nz(o.node, o.t + k * .17 + .05, .06, .22, 900, 300, 'bandpass', 2); } // wheel clacks over the joints
  },
  paChime(at) { // the mall PA: a three-note ding-dong-dong before the announcement nobody hears
    if (!ok() || busy('pa', .8)) return; const o = out(at, { wet: .5, range: 4, dur: 2.5 }); if (!o) return;
    [[784, 0], [659, .32], [523, .64]].forEach(([f, d]) => { osc(o.node, o.t + d, 'sine', f, f, 1.2, .12, { att: .01 }); osc(o.node, o.t + d, 'triangle', f * 2, f * 2, .5, .03); });
  },
  mortar(at) { // a firework tube going off: a hollow thump and a rising fizz
    if (!ok() || busy('mortar', .08)) return; const o = out(at, { wet: .4, range: 3.5, dur: 1.4, minGain: .006 }); if (!o) return;
    const sy = mix(o, 'launch', 0.5);
    if (has('launch')) { layer(o.node, o.t, 'launch', .6, 1.1); }
    osc(sy, o.t, 'sine', 160, 55, .3, .5); nz(sy, o.t, .12, .4, 1800, 400); nz(sy, o.t + .05, .9, .12, 1500, 6000, 'bandpass', 3, { att: .05 });
  },
  firework(at) { // the burst overhead, then the crackle raining down
    if (!ok() || busy('fw', .12)) return; const o = out(at, { wet: .55, range: 5, dur: 3, minGain: .006 }); if (!o) return;
    const sy = mix(o, 'firework', 0.4);
    if (has('firework')) { layer(o.node, o.t, 'firework', .8); }
    osc(sy, o.t, 'sine', 90, 30, .7, .6); nz(sy, o.t, .2, .7, 7000, 900, 'lowpass', .7, { att: .001 }); nz(sy, o.t + .02, 1.2, .3, 1600, 150);
    sprinkle(sy, o.t + .4, 1.8, 40, 2000, 9000, .14, 6);
  },
  whistle(at) { // a dud on the way down
    if (!ok() || busy('whistle', .4)) return; const o = out(at, { wet: .3, range: 3, dur: 1.8 }); if (!o) return;
    osc(o.node, o.t, 'sine', 2400, 700, 1.5, .09, { att: .05 }); nz(o.node, o.t, 1.5, .05, 3000, 1500, 'bandpass', 6, { att: .1 });
  },
  buzz(at) { // a swarm going past: two saws beating against each other
    if (!ok() || busy('buzz', .3)) return; const o = out(at, { wet: .05, range: 1.1, dur: .8 }); if (!o) return; const { node, t } = o, f = 205 + Math.random() * 40;
    osc(node, t, 'sawtooth', f, f * 1.08, .6, .05, { att: .12 }); osc(node, t, 'sawtooth', f * 1.03, f * .97, .6, .05, { att: .12 }); nz(node, t, .5, .03, 900, 700, 'bandpass', 4, { att: .1 });
  },
  siren(at) { // a golf cart's idea of a siren: two small, hopeful notes
    if (!ok() || busy('siren', .5)) return; const o = out(at, { wet: .1, range: 1.3, dur: .9 }); if (!o) return; const { node, t } = o;
    osc(node, t, 'square', 760, 1180, .26, .06, { att: .02 }); osc(node, t + .28, 'square', 1180, 760, .26, .06, { att: .02 });
  },
  lifeguard(at) { // a pea whistle: two hard blasts with the trill in them
    if (!ok() || busy('lifeguard', 2)) return; const o = out(at, { wet: .2, range: 4, dur: 1.4 }); if (!o) return;
    for (const dt of [0, .42]) for (let k = 0; k < 9; k++) osc(o.node, o.t + dt + k * .035, 'square', 2900, 2700, .034, .02, { att: .003 });
  },
  splash(at) {
    if (!ok() || busy('splash', .1)) return; const o = out(at, { wet: .25, dur: 1.5 }); if (!o) return;
    const sy = mix(o, 'splash', 0.5);
    if (has('splash')) { layer(o.node, o.t, 'splash', .7); }
    nz(sy, o.t, 1.1, .35, 2600, 700, 'bandpass', .8, { att: .02 }); sprinkle(sy, o.t, 1.2, 26, 900, 5000, .12, 4);
  },
  snowBurst(s = 1, at) { // a truck into a snowbank: a soft heavy whumpf, the squeaky crunch of packed snow, powder sifting down
    if (!ok() || busy('snow', .09)) return; const v = Math.min(1.3, s), o = out(at, { wet: .12, dur: 1.8, room: .15 }); if (!o) return;
    osc(o.node, o.t, 'sine', 105, 36, .32, .5 * v); nz(o.node, o.t, .4, .5 * v, 480, 110, 'lowpass', .8, { att: .006 });
    sprinkle(o.node, o.t + .01, .35, 16, 900, 3400, .15 * v, 5);
    nz(o.node, o.t + .1, 1.4, .12 * v, 5200, 1600, 'bandpass', .7, { att: .08 });
  },
  fizz(at) { // a giant soda bottle being shaken: sloshing, rattling, a pressure hiss climbing toward the pop
    if (!ok() || busy('fizz', .3)) return; const o = out(at, { wet: .15, dur: 1 }); if (!o) return;
    nz(o.node, o.t, .4, .16, 400, 1400, 'bandpass', 2, { att: .05 }); sprinkle(o.node, o.t, .38, 14, 2500, 8000, .07, 6); nz(o.node, o.t + .1, .32, .1, 3000, 9000, 'highpass', 1, { att: .2 });
  },
  pop(at) { // the cap going: a fat cork pop and a gush
    if (!ok() || busy('pop', .2)) return; const o = out(at, { wet: .2, range: 1.6, dur: 1 }); if (!o) return;
    osc(o.node, o.t, 'sine', 900, 180, .08, .4); nz(o.node, o.t, .05, .5, 4000, 1200, 'bandpass', 1.5); osc(o.node, o.t + .01, 'square', 320, 90, .06, .08);
  },
  sodaJet(at) { // the jet itself: a roaring carbonated blast with crackling bubbles
    if (!ok() || busy('sodajet', .4)) return; const o = out(at, { wet: .2, range: 1.5, dur: 1.4 }); if (!o) return;
    nz(o.node, o.t, .8, .38, 2400, 900, 'bandpass', .7, { att: .03 }); sprinkle(o.node, o.t, .8, 36, 1500, 7000, .1, 5); nz(o.node, o.t, .8, .14, 6000, 4000, 'highpass', 1, { att: .05 });
  },
  hiss(at) { if (!ok() || busy('hiss', .12)) return; const o = out(at, { wet: .1, dur: .8 }); if (!o) return; nz(o.node, o.t, .6, .07, 7000, 5000, 'highpass', 1, { att: .08 }); },
  click() { if (!ok() || busy('click', .02)) return; const o = out(null, { wet: .05, dur: .2 }); osc(o.node, o.t, 'square', 1400, 900, .03, .04); osc(o.node, o.t, 'sine', 300, 200, .05, .08); },
  // ---- weapon voices ----
  gun(at) { // fry cannon: a rapid-fire pneumatic "thunk" with a pop
    if (!ok() || busy('gun', .035)) return; const o = out(at, { wet: .1, dur: .5, room: .25 }); if (!o) return;
    nz(o.node, o.t, .06, .5, 5000, 900, 'bandpass', 1.4); osc(o.node, o.t, 'square', 210, 70, .07, .16); osc(o.node, o.t, 'sine', 120, 60, .1, .3);
  },
  launch(at) { // rocket off the rail: ignition crack then a tearing hiss that trails away
    if (!ok() || busy('launch', .05)) return; const o = out(at, { wet: .2, range: 1.5, dur: 1.5, room: .3 }); if (!o) return;
    const sy = mix(o, 'launch', 0.6);
    if (has('launch')) { layer(o.node, o.t, 'launch', .5, 1.25); }
    nz(sy, o.t, .05, .7, 8000, 2000, 'highpass'); nz(sy, o.t, 1.1, .4, 1800, 500, 'bandpass', 1.2, { att: .02 }); osc(sy, o.t, 'sawtooth', 90, 50, .4, .1);
  },
  zap(at) { // freeze ball / anything icy: a glassy descending shimmer
    if (!ok() || busy('zap', .05)) return; const o = out(at, { wet: .35, dur: 1.2 }); if (!o) return;
    for (let i = 0; i < 4; i++) osc(o.node, o.t + i * .03, 'sine', 3200 - i * 500, 600, .5, .06); nz(o.node, o.t, .4, .15, 9000, 3000, 'highpass');
  },
  thunder(at) { // a lightning strike: a white crack right on top of you, then the long roll
    if (!ok() || busy('thunder', .08)) return; const o = out(at, { wet: .45, range: 1.6, dur: 3, room: .5 }); if (!o) return;
    nz(o.node, o.t, .06, .9, 9000, 2500, 'highpass'); nz(o.node, o.t + .01, .25, .7, 2400, 400, 'bandpass', .8);
    nz(o.node, o.t + .05, 2.4, .55, 320, 50, 'lowpass', .7, { att: .06 }); osc(o.node, o.t, 'sawtooth', 70, 30, .5, .5);
  },
  flame(at) { // flamethrower / smoke ring: a breathy roar
    if (!ok() || busy('flame', .12)) return; const o = out(at, { wet: .12, dur: 1 }); if (!o) return;
    nz(o.node, o.t, .45, .4, 700, 1500, 'bandpass', .6, { att: .04 }); sprinkle(o.node, o.t, .4, 8, 1500, 6000, .08, 5);
  },
  pickup(kind = 'oil') { // a cheerful arpeggio; oil gets a glug, ammo gets a ratchet
    if (!ok()) return; const o = out(null, { wet: .2, dur: 1 });
    const notes = kind === 'oil' ? [523, 659, 784, 1047] : [440, 554, 659, 880];
    notes.forEach((f, i) => osc(o.node, o.t + i * .055, 'triangle', f, f, .22, .1));
    if (kind === 'oil') for (let i = 0; i < 3; i++) osc(o.node, o.t + i * .08, 'sine', 180, 90, .07, .2);
    else for (let i = 0; i < 4; i++) nz(o.node, o.t + i * .035, .02, .2, 3000, 2000, 'bandpass', 4);
  },
  denied() { if (!ok()) return; const o = out(null, { dur: .4 }); osc(o.node, o.t, 'square', 150, 140, .14, .06); osc(o.node, o.t + .16, 'square', 120, 110, .2, .06); },
  wreck(at) { // a truck dies: big crunch, a fuel-tank whump, a hubcap rolling away
    if (!ok()) return; this.metalHit(2, at, { against: 'truck', key: 'wreck' }); this.boom(1.6, at);
    const o = out(at, { wet: .25, dur: 3.5 }); if (!o) return;
    if (has('car-crash')) layer(o.node, o.t, 'car-crash', .6, .92);
    for (let i = 0; i < 7; i++) metal(o.node, o.t + .6 + i * (.18 + i * .05), 600 + Math.random() * 150, .25, .05 * (1 - i / 8), 3);
  },
  // ---------- the Tater Dome: the crowd, the horn, the pyro, the extinguisher crew ----------
  cheer(k = .6) { // the stands go up: a recorded crowd (src/sfx/crowd) over a swelling roar and a few whistles
    if (!ok() || busy('cheer', .9)) return; const o = out(null, { wet: .5, dur: 6, room: .2 }); if (!o) return;
    const v = Math.min(1, .35 + k * .65), m = mix(o, 'crowd', .45);
    if (has('crowd')) { layer(o.node, o.t, 'crowd', .55 * v, .95 + Math.random() * .1); if (k > .75) layer(o.node, o.t + .25, 'crowd', .35 * v); }
    for (const [f, q, g] of [[480, .6, .2], [1100, .9, .1], [2600, 1.2, .035]]) nz(m, o.t, 2.2 + k * 2, g * v, f * .8, f * 1.15, 'bandpass', q, { att: .25, shape: 'lin' });
    for (let i = 0; i < 2 + k * 5; i++) { const t = o.t + .2 + Math.random() * 1.6, f = 1900 + Math.random() * 900; osc(o.node, t, 'sine', f, f * (Math.random() < .5 ? 1.25 : .8), .35 + Math.random() * .3, .012 * v, { att: .03 }); } // whistles
  },
  ooh(k = .6) { // a whole arena going "ooooh": a choir of detuned voices through an "oo" formant, rising and falling
    if (!ok() || busy('ooh', 1.6)) return; const o = out(null, { wet: .55, dur: 2.6 }); if (!o) return;
    const f1 = AC.createBiquadFilter(), f2 = AC.createBiquadFilter(), g = AC.createGain(); f1.type = f2.type = 'bandpass'; f1.frequency.value = 330; f1.Q.value = 3; f2.frequency.value = 800; f2.Q.value = 5; g.gain.value = .5 + k * .4;
    f1.connect(g); f2.connect(g); g.connect(o.node); setTimeout(() => { f1.disconnect(); f2.disconnect(); g.disconnect(); }, 4000);
    for (let i = 0; i < 9; i++) { const f = (i % 3 ? 140 : 210) * (1 + (Math.random() - .5) * .08), t = o.t + Math.random() * .12;
      const s = AC.createOscillator(), e = AC.createGain(); s.type = 'sawtooth'; s.frequency.setValueAtTime(f * .92, t); s.frequency.linearRampToValueAtTime(f * 1.12, t + .9); s.frequency.linearRampToValueAtTime(f * .86, t + 2);
      e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.05, t + .35); e.gain.linearRampToValueAtTime(.04, t + 1.3); e.gain.linearRampToValueAtTime(0, t + 2.1);
      s.connect(e); e.connect(f1); e.connect(f2); track(s); s.start(t); s.stop(t + 2.2); }
    nz(o.node, o.t, 2, .05, 380, 300, 'bandpass', 1.2, { att: .4, shape: 'lin' });
  },
  arenaHorn() { // the Dome's goal horn: a fat, sour, three-note blast from the scoreboard
    if (!ok() || busy('ahorn', 1.2)) return; const o = out(null, { wet: .6, dur: 2.4 }); if (!o) return; const sh = shaper(2.2); sh.connect(o.node);
    for (const [f, d] of [[155, 0], [196, 6], [233, -5], [311, 3]]) osc(sh, o.t, 'sawtooth', f, f * .985, 1.7, .05, { att: .05, detune: d });
  },
  pyro(at) { // a flame cannon on the wall: a gas whump and a roaring column
    if (!ok() || busy('pyro', .15)) return; const o = out(at, { wet: .3, range: 3, dur: 1.4 }); if (!o) return;
    osc(o.node, o.t, 'sine', 90, 40, .35, .35); nz(o.node, o.t, 1.1, .3, 500, 1300, 'bandpass', .5, { att: .05 }); sprinkle(o.node, o.t + .1, .9, 14, 1200, 5000, .07, 5);
  },
  pyroArm(at) { // a floor cannon arming: a solenoid clack and the pilot's gas hiss
    if (!ok() || busy('parm', .2)) return; const o = out(at, { wet: .2, range: 1.6, dur: 1.3 }); if (!o) return;
    nz(o.node, o.t, .04, .2, 2400, 1800, 'bandpass', 2); nz(o.node, o.t + .05, 1.05, .06, 3800, 5200, 'highpass', .7, { att: .3, shape: 'lin' });
  },
  spray(at, dur = .8) { // a fire extinguisher: a hard, papery hiss with a cough at the start
    if (!ok() || busy('spray' + Math.round((at?.x || 0) / 4), .5)) return; const o = out(at, { wet: .12, range: 1.3, dur: dur + .3 }); if (!o) return;
    nz(o.node, o.t, .06, .25, 1500, 900, 'bandpass', 1.5); nz(o.node, o.t + .02, dur, .16, 5200, 4200, 'highpass', .7, { att: .03, shape: 'lin' }); nz(o.node, o.t + .02, dur, .07, 1800, 1500, 'bandpass', .8, { att: .05, shape: 'lin' });
  },
  chime() { // a tiny, slightly cursed ice-cream-truck tune (original): Sprinkles' signature
    if (!ok()) return; const o = out(null, { wet: .35, dur: 3 }); const seq = [784, 659, 784, 880, 784, 659, 523, 587, 659];
    seq.forEach((f, i) => { metal(o.node, o.t + i * .14, f, .6, .07, 3); });
  },
  // a match starts like an order at the counter, not with a horn (Pat 2026-12-22: "less abrasive but satisfying"):
  // one soft tap of the bell when you press start, three soft ticks, then the service bell twice over a deep thump
  orderIn() { if (!ok()) return; const o = out(null, { wet: .2, dur: 1.4 }); if (!o) return; pick(o.node, o.t, 'bell', 0, .2, .84); },
  countdown(final) {
    if (!ok()) return; const o = out(null, { wet: .22, dur: 1.8 }); if (!o) return; const { node, t } = o;
    if (!final) { osc(node, t, 'sine', 440, 440, .2, .16, { att: .004 }); osc(node, t, 'triangle', 880, 880, .09, .04, { att: .004 }); return; }
    if (has('bell')) { pick(node, t, 'bell', 0, .26, .84); pick(node, t + .15, 'bell', 0, .36, .84); } else { osc(node, t, 'sine', 1560, 1560, .5, .1); osc(node, t + .15, 'sine', 1560, 1560, .9, .14); }
    if (has('sub')) pick(node, t, 'sub', 3, .6); osc(node, t, 'sine', 120, 48, .35, .35, { att: .004 });
  },
  // the unlock reveal (reveal.js): a riser while the crate rattles, then the hit. `step` counts reveals in a row:
  // each one lands a whole tone higher, so a pile of unlocks climbs like a jackpot
  unlockRise(step = 0) {
    if (!ok()) return; const o = out(null, { wet: .25, dur: 1.2 }); if (!o) return; const k = Math.pow(2, Math.min(step, 6) * 2 / 12), t = o.t;
    nz(o.node, t, .62, .16, 300, 6000, 'bandpass', 2.5, { att: .5 });
    osc(o.node, t, 'sawtooth', 110 * k, 440 * k, .6, .05, { att: .5 }); osc(o.node, t, 'sawtooth', 111 * k, 446 * k, .6, .04, { att: .5 });
    for (let i = 0, x = 0; i < 9; i++) { x += .1 * Math.pow(.82, i); nz(o.node, t + x, .03, .05 + i * .02, 4000, 1800, 'bandpass', 2); } // a drum roll that speeds up
  },
  unlockHit(kind = 'weapon', step = 0) {
    if (!ok()) return; const o = out(null, { wet: .4, dur: 3 }); if (!o) return; const k = Math.pow(2, Math.min(step, 6) * 2 / 12), t = o.t; duck(.55);
    if (has('sub')) layer(o.node, t, 'sub', .75);
    osc(o.node, t, 'sine', 130, 36, .8, .7); nz(o.node, t, .09, .5, 8000, 1200, 'lowpass', .8, { att: .0005 }); // the slam
    const sh = shaper(2.5); sh.connect(o.node);
    for (const f of [523, 659, 784, 1047]) { osc(sh, t, 'sawtooth', f * k, f * k, .55, .035, { att: .004 }); osc(sh, t, 'sawtooth', f * k * 1.004, f * k * 1.004, .55, .025, { att: .004 }); } // the stab
    [1047, 1319, 1568, 2093, 2637, 3136, 4186].forEach((f, i) => { osc(o.node, t + .06 + i * .045, 'triangle', f * k, f * k, .3, .075); osc(o.node, t + .06 + i * .045, 'sine', f * k * 2, f * k * 2, .18, .03); }); // the coin shower
    sprinkle(o.node, t + .1, 1.3, 55, 4000, 11000, .1, 8);
    if (kind !== 'weapon') for (const [f, d] of [[392, .28], [523, .28], [659, .28], [784, .5], [1047, .5]]) osc(sh, t + d, 'sawtooth', f * k, f * k, .9, .04, { att: .02 }); // brass for the big ones
  },
  fanfare(win) { // results sting
    if (!ok()) return; const o = out(null, { wet: .3, dur: 4 }); const sh = shaper(2); sh.connect(o.node);
    const seq = win ? [[392, 0], [523, .15], [659, .3], [784, .45], [1047, .7]] : [[392, 0], [370, .3], [349, .6], [262, 1]];
    for (const [f, d] of seq) { osc(sh, o.t + d, 'sawtooth', f, f, win ? .6 : .8, .07, { att: .02 }); osc(sh, o.t + d, 'sawtooth', f * 1.003, f * 1.003, .6, .05, { att: .02 }); }
  },
};

// Ducking: the music dips briefly under explosions
let duckUntil = 0;
function duck(amount) {
  if (!bus || amount < .05) return; const t = AC.currentTime, g = bus.music.gain;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(vol.music * (1 - Math.min(.7, amount)), t + .03); g.setTargetAtTime(vol.music, t + .4, .5); duckUntil = t + 1;
}

// ---------- engines ----------
// Each voice describes an engine: cylinder count (how fast it pulses), idle/redline, gearing, and its colour.
const VOICES = {
  v8: {fam: 'gas', pitch: 1, cyl: 8, idle: 750, red: 5800, gears: [3.2, 2.1, 1.5, 1.12, .9], wave: 'sawtooth', sub: .55, lope: .35, grit: 2.2, cut: [380, 2400], whine: 0, clatter: 0 },
  diesel: {fam: 'heavy', pitch: 1, cyl: 6, idle: 600, red: 3400, gears: [4.2, 2.6, 1.7, 1.2, .95], wave: 'square', sub: .7, lope: .1, grit: 3.2, cut: [260, 1300], whine: .05, clatter: .4 },
  whine: {fam: 'small', pitch: 1.12, cyl: 4, idle: 950, red: 7200, gears: [3.6, 2.3, 1.6, 1.2], wave: 'sawtooth', sub: .2, lope: .05, grit: 1.4, cut: [600, 3800], whine: .5, clatter: 0 },
  pumper: {fam: 'heavy', pitch: 0.86, cyl: 8, idle: 520, red: 3000, gears: [5, 3, 1.9, 1.3, 1.0], wave: 'square', sub: .8, lope: .3, grit: 3.4, cut: [220, 1200], whine: .15, clatter: .25 },
  stepvan: {fam: 'heavy', pitch: 1.04, cyl: 6, idle: 620, red: 4000, gears: [4.4, 2.6, 1.6, 1.0], wave: 'square', sub: .6, lope: .25, grit: 2.8, cut: [300, 1700], whine: .3, clatter: .1 },
  inline6: {fam: 'gas', pitch: 1.1, cyl: 6, idle: 700, red: 5200, gears: [3.0, 1.9, 1.3, 1.0], wave: 'sawtooth', sub: .4, lope: .18, grit: 1.6, cut: [480, 3000], whine: 0, clatter: .18 },
  marine: {fam: 'heavy', pitch: 0.94, cyl: 6, idle: 560, red: 3200, gears: [4.6, 2.8, 1.8, 1.25, .98], wave: 'square', sub: .75, lope: .15, grit: 3.6, cut: [240, 1200], whine: .05, clatter: .5 },
  kei: {fam: 'small', pitch: 1.22, cyl: 3, idle: 1100, red: 8800, gears: [3.8, 2.4, 1.7, 1.25, 1.0], wave: 'sawtooth', sub: .15, lope: .12, grit: 1.3, cut: [700, 4400], whine: .4, clatter: .05 },
  hearse: {fam: 'gas', pitch: 0.88, cyl: 8, idle: 580, red: 4600, gears: [2.8, 1.7, 1.15, .9], wave: 'sawtooth', sub: .72, lope: .48, grit: 1.8, cut: [300, 1800], whine: 0, clatter: 0 },
  radial: {fam: 'heavy', pitch: 1.2, cyl: 9, idle: 900, red: 2600, gears: [1], wave: 'sawtooth', sub: .65, lope: .42, grit: 2.8, cut: [320, 1700], whine: .12, clatter: .2 },
  classic: {fam: 'gas', pitch: 0.95, cyl: 6, idle: 640, red: 4300, gears: [2.9, 1.8, 1.25, 1.0], wave: 'sawtooth', sub: .6, lope: .32, grit: 1.9, cut: [340, 2000], whine: .04, clatter: .08 }, // a '52 straight six, lazy and happy
  flat4: {fam: 'small', pitch: 0.94, cyl: 4, idle: 850, red: 6500, gears: [3.4, 2.2, 1.55, 1.15, .92], wave: 'sawtooth', sub: .45, lope: .55, grit: 2, cut: [420, 2800], whine: .08, clatter: 0 },
};
// Recorded engines: four loops per family (idle, low, mid, high) play together and crossfade by rpm, each pitched
// around the rpm it was recorded at. Lifting off closes a low-pass (the exhaust note goes dull on overrun),
// downshifts blip the revs and clunk, a hard lift at high revs sometimes pops, and idle sits low in the mix
// so a lot full of parked trucks doesn't drone. Rivals are placed in the world and fade with distance.
const LAYER_AT = [0, .3, .62, .97], LAYER_GAIN = [.5, .78, .9, 1];
export class Engine {
  constructor(kind = 'v8', { spatial = false, level = 1 } = {}) {
    this.v = VOICES[kind] || VOICES.v8; this.spatial = spatial; this.level = level; this.rpm = this.v.idle; this.gear = 0; this.shiftT = 0; this.on = false; this.alive = !!ok();
    if (!this.alive) return;
    this.rec = famReady(this.v.fam); this.blip = 0; this.lastThr = 0; this.rpmK = 0;
    if (this.rec) return this.buildRec();
    const v = this.v, t = AC.currentTime;
    const sum = AC.createGain(), sh = shaper(v.grit), lp = AC.createBiquadFilter(), out = AC.createGain(), pan = AC.createStereoPanner();
    lp.type = 'lowpass'; lp.Q.value = 2.5; out.gain.value = 0;
    sum.connect(sh).connect(lp).connect(out).connect(pan).connect(bus.engine);
    const send = AC.createGain(); send.gain.value = spatial ? .12 : .04; out.connect(send).connect(bus.verb);
    const mk = (type, gain) => { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; g.gain.value = gain; o.connect(g).connect(sum); o.start(t); return { o, g }; };
    this.main = mk(v.wave, .5); this.subO = mk('square', v.sub * .5); this.harm = mk('triangle', .18);
    // lope: amplitude wobble at half the firing rate, what makes a V8 burble and a boxer thrum
    this.lfo = AC.createOscillator(); this.lfoG = AC.createGain(); this.lfoG.gain.value = v.lope * .5; this.lfo.connect(this.lfoG).connect(sum.gain); this.lfo.start(t);
    // intake / exhaust breath
    this.air = AC.createBufferSource(); this.air.buffer = NB; this.air.loop = true; const af = AC.createBiquadFilter(); af.type = 'bandpass'; af.Q.value = .8; this.airG = AC.createGain(); this.airG.gain.value = 0;
    this.air.connect(af).connect(this.airG).connect(lp); this.air.start(t); this.airF = af;
    // diesel clatter: noise gated by a pulse at the firing rate
    if (v.clatter) { const cn = AC.createBufferSource(); cn.buffer = NB; cn.loop = true; const hf = AC.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 2500; const gate = AC.createGain(); gate.gain.value = 0;
      this.clat = AC.createOscillator(); this.clat.type = 'square'; const cg = AC.createGain(); cg.gain.value = v.clatter * .25; this.clat.connect(cg).connect(gate.gain); cn.connect(hf).connect(gate).connect(out); cn.start(t); this.clat.start(t); this.clatSrc = cn; }
    // gear / supercharger whine
    if (v.whine) { this.wh = mk('sine', 0); this.wh.g.disconnect(); this.wh.g.connect(out); }
    Object.assign(this, { sum, lp, out, pan }); engines.add(this);
  }
  buildRec() {
    const t = AC.currentTime, bufs = engBufs[this.v.fam];
    const lp = AC.createBiquadFilter(), out = AC.createGain(), pan = AC.createStereoPanner();
    lp.type = 'lowpass'; lp.Q.value = .7; lp.frequency.value = 2000; out.gain.value = 0;
    out.connect(lp).connect(pan).connect(bus.engine);
    const send = AC.createGain(); send.gain.value = this.spatial ? .1 : .03; pan.connect(send).connect(bus.verb);
    this.layers = bufs.map(buf => { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g).connect(out); s.start(t, Math.random() * buf.duration); return { s, g }; });
    Object.assign(this, { lp, out, pan }); engines.add(this);
  }
  // the gearbox: shift up near redline, down when lugging. Returns -1 on a downshift, 1 on an upshift.
  gearbox(dt, sp, thr) {
    const v = this.v, ratio = v.gears[this.gear], wheelRpm = sp * 60 / (2 * Math.PI * .47);
    let target = Math.max(v.idle, wheelRpm * ratio * 3.6), shift = 0;
    if (thr > .1 && sp < 3) target = Math.max(target, v.idle + (v.red - v.idle) * .45 * thr); // revving at a standstill / wheelspin
    if (target > v.red * .92 && this.gear < v.gears.length - 1 && this.shiftT <= 0) { this.gear++; this.shiftT = .25; shift = 1; }
    else if (target < v.red * .38 && this.gear > 0 && this.shiftT <= 0) { this.gear--; this.shiftT = .2; shift = -1; }
    this.shiftT -= dt;
    if (this.shiftT > .1) target *= .78; // the rev drop of a shift
    target = Math.min(v.red, target);
    this.rpm += (target - this.rpm) * Math.min(1, dt * (thr > .1 ? 7 : 4));
    return shift;
  }
  // speed in m/s, throttle -1..1; pos for rivals
  update(dt, speed, throttle, pos, alive = true) {
    if (!this.alive) return;
    if (!Number.isFinite(speed)) speed = 0; if (!Number.isFinite(throttle)) throttle = 0; if (!Number.isFinite(this.rpm)) this.rpm = this.v.idle;
    if (this.rec) return this.updateRec(dt, speed, throttle, pos, alive);
    const v = this.v, sp = Math.abs(speed), thr = Math.abs(throttle);
    this.gearbox(dt, sp, thr);
    const fire = this.rpm / 60 * v.cyl / 2, t = AC.currentTime, load = alive ? Math.max(.15, thr) : 0, k = .03;
    this.main.o.frequency.setTargetAtTime(fire, t, k); this.subO.o.frequency.setTargetAtTime(fire / 2, t, k); this.harm.o.frequency.setTargetAtTime(fire * 2.01, t, k);
    this.lfo.frequency.setTargetAtTime(fire / 4, t, k);
    if (this.clat) this.clat.frequency.setTargetAtTime(fire, t, k);
    if (this.wh) { this.wh.o.frequency.setTargetAtTime(this.rpm / 60 * 7.3, t, k); this.wh.g.gain.setTargetAtTime(v.whine * .035 * (.3 + thr), t, .05); }
    const rn = (this.rpm - v.idle) / (v.red - v.idle);
    this.lp.frequency.setTargetAtTime(v.cut[0] + (v.cut[1] - v.cut[0]) * (rn * .6 + load * .4), t, .05);
    this.airF.frequency.setTargetAtTime(400 + rn * 1800, t, .05); this.airG.gain.setTargetAtTime(.08 + load * .25, t, .05);
    let g = alive ? (.16 + rn * .12 + load * .12) * this.level : 0, pan = 0, cut = 1;
    if (this.spatial && pos) { const p = place(pos, 1.6); g *= p.g; pan = p.pan; }
    this.out.gain.setTargetAtTime(g, t, .06); this.pan.pan.setTargetAtTime(pan, t, .06);
  }
  updateRec(dt, speed, throttle, pos, alive) {
    const v = this.v, sp = Math.abs(speed), thr = alive ? Math.abs(throttle) : 0, t = AC.currentTime;
    const shift = this.gearbox(dt, sp, thr);
    // a downshift at speed blips the throttle (rev-matching) and the box clunks; you hear your own, not every rival's
    if (shift < 0 && sp > 5) { this.blip = .28; if (!this.spatial) sample(bus.sfx, t, 'gear', .07, .9); }
    else if (shift > 0 && !this.spatial && Math.random() < .5) sample(bus.sfx, t + .05, 'gear', .045, 1.1);
    // lifting off hard at high revs: now and then the exhaust pops
    const rn = Math.max(0, Math.min(1, (this.rpm - v.idle) / (v.red - v.idle)));
    if (!this.spatial && this.lastThr > .7 && thr < .1 && rn > .55 && Math.random() < .3) sample(bus.sfx, t + .08 + Math.random() * .1, 'backfire', .1, .9);
    this.lastThr = thr; this.blip = Math.max(0, this.blip - dt);
    const blip = this.blip > 0 ? 1 : 0, load = Math.max(blip, thr);
    // the rpm the loops play at: the gearbox rpm, plus the blip
    const eff = Math.min(1, rn + blip * .12), rpm = v.idle + eff * (v.red - v.idle);
    let wsum = 0; const w = LAYER_AT.map((c, i) => { const lo = LAYER_AT[i - 1], hi = LAYER_AT[i + 1]; let k;
      if (eff <= c) k = lo === undefined ? 1 : Math.max(0, (eff - lo) / (c - lo)); else k = hi === undefined ? 1 : Math.max(0, (hi - eff) / (hi - c));
      wsum += k; return k; });
    let g = alive ? (.34 + eff * .3 + load * .36) * this.level : 0, pan = 0, cut = 20000;
    if (!alive) g = 0;
    // idle sits under everything: a dozen parked trucks shouldn't drone
    g *= .7 + .3 * Math.min(1, eff * 3 + load);
    if (this.spatial && pos) { const p = place(pos, 1.5); g *= p.g; pan = p.pan; cut = p.cut; }
    this.layers.forEach((L, i) => {
      if (i >= w.length) return; const ref = v.idle + LAYER_AT[i] * (v.red - v.idle);
      const rate = Math.max(.72, Math.min(1.45, rpm / ref)) * v.pitch;
      L.s.playbackRate.setTargetAtTime(rate, t, .04); L.g.gain.setTargetAtTime(Math.sqrt(w[i] / (wsum || 1)) * LAYER_GAIN[i], t, .05);
    });
    // on the gas the exhaust is bright; off it, dull and quieter
    this.lp.frequency.setTargetAtTime(Math.min(cut, 800 + load * 3600 + eff * 1500), t, .06);
    this.out.gain.setTargetAtTime(g, t, .06); this.pan.pan.setTargetAtTime(pan, t, .06);
  }
  // slamming on the brakes: a recorded tyre squeal, k = how hard (0..1)
  brake(k, pos) {
    if (!this.alive || !has('brake')) return; const t = AC.currentTime; let g = .22 + .3 * Math.min(1, k);
    if (this.spatial && pos) g *= place(pos, 1.2).g;
    if (g > .02) sample(bus.sfx, t, 'brake', g, .95 + Math.random() * .1);
  }
  stop() {
    engines.delete(this); if (!this.alive) return; this.alive = false; const t = AC.currentTime;
    this.out.gain.setTargetAtTime(0, t, .1);
    if (this.rec) { setTimeout(() => { for (const L of this.layers) try { L.s.stop(); } catch (e) { /* already stopped */ } this.out.disconnect(); }, 600); return; }
    setTimeout(() => { for (const n of [this.main.o, this.subO.o, this.harm.o, this.lfo, this.air, this.clat, this.clatSrc, this.wh?.o]) try { n?.stop(); } catch (e) { /* already stopped */ } this.out.disconnect(); }, 600);
  }
}

// The Tortilla Saw: one continuous voice per truck that carries one. The blade's own whine while it spins (it bogs
// down when it bites), and a grind layer whose colour follows what the teeth are in: steel screeches, wood rasps
// and chatters as each tooth takes a bite, brush swishes, concrete and rock grit, glass shrieks.
//          band-pass Hz, Q, chatter Hz, chatter depth, screech Hz (0 = none), screech level, noise level, bog (blade pitch under load), low thump level
const GRIND = {
  metal: [3300, 6, 60, .3, 2350, .09, .55, .85, .15], wood: [1250, 1.5, 24, .85, 0, 0, .85, .62, .5], tree: [1050, 1.3, 20, .9, 0, 0, .85, .58, .6],
  leaves: [3600, .7, 13, .65, 0, 0, .55, .93, .1], stone: [950, 1.1, 40, .55, 1650, .025, .9, .7, .45], plastic: [2000, 3, 30, .5, 1150, .04, .6, .78, .2],
  glass: [5200, 4, 46, .4, 3900, .05, .5, .85, .1], soft: [700, 1, 17, .7, 0, 0, .6, .7, .4], hay: [2600, .8, 15, .6, 0, 0, .6, .86, .15],
  cloth: [1800, .9, 21, .65, 0, 0, .45, .88, .1], snow: [2300, .8, 14, .5, 0, 0, .5, .9, .2],
};
export class SawVoice {
  constructor() {
    this.alive = !!ok(); if (!this.alive) return;
    const t = AC.currentTime, mk = (type, f) => { const o = AC.createOscillator(); o.type = type; o.frequency.value = f; o.start(t); return o; }, G = v => { const g = AC.createGain(); g.gain.value = v; return g; };
    const out = G(0), lp = AC.createBiquadFilter(), pan = AC.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 18000;
    out.connect(lp).connect(pan).connect(bus.sfx); const send = G(.12); pan.connect(send).connect(bus.verb);
    // the blade: a tooth-rate buzz and its ring, through a band-pass so it whines rather than honks
    this.wh = mk('sawtooth', 520); this.wh2 = mk('sine', 1560); const wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1800; wf.Q.value = 1.6;
    this.whG = G(0); this.wh.connect(wf); this.wh2.connect(wf); wf.connect(this.whG).connect(out);
    // the grind: looped noise through a band-pass, gated by a square wave at the bite rate (each tooth taking a chunk)
    this.nz = AC.createBufferSource(); this.nz.buffer = NB; this.nz.loop = true; this.nz.start(t);
    this.bp = AC.createBiquadFilter(); this.bp.type = 'bandpass'; this.gate = G(1); this.chat = mk('square', 25); this.chatG = G(0); this.chat.connect(this.chatG).connect(this.gate.gain);
    this.nzG = G(0); this.nz.connect(this.bp).connect(this.gate).connect(this.nzG).connect(out);
    this.lo = AC.createBiquadFilter(); this.lo.type = 'lowpass'; this.lo.frequency.value = 260; this.loG = G(0); this.nz.connect(this.lo).connect(this.loG).connect(this.gate);
    // the screech: steel on steel, two partials that waver against each other
    this.sc = mk('sawtooth', 2300); this.sc2 = mk('sine', 3420); const sf = AC.createBiquadFilter(); sf.type = 'bandpass'; sf.Q.value = 5; sf.frequency.value = 2800; this.scF = sf;
    this.vib = mk('sine', 9); const vg = G(70); this.vib.connect(vg); vg.connect(this.sc.frequency); vg.connect(this.sc2.frequency);
    this.scG = G(0); this.sc.connect(sf); this.sc2.connect(sf); sf.connect(this.scG).connect(out);
    Object.assign(this, { out, pan, lp }); this.load = 0; this.mat = 'metal'; engines.add(this);
  }
  // pos: the blade; spin: blade turning; mat: what it's in (null = air); k: how hard it's in it, 0..1
  update(dt, pos, spin, mat, k) {
    if (!this.alive) return; const t = AC.currentTime, P = GRIND[mat] || GRIND.stone, on = spin ? 1 : 0, bite = mat && spin ? Math.min(1, Math.max(0, k)) : 0;
    if (mat) this.mat = mat; this.load += (bite - this.load) * Math.min(1, dt * (bite > this.load ? 12 : 4));
    const L = this.load, Q = GRIND[this.mat] || P, jit = .94 + Math.random() * .12;
    const bladeF = 520 * (1 - (1 - Q[7]) * L) * (spin ? 1 : .2);
    this.wh.frequency.setTargetAtTime(bladeF, t, spin ? .08 : .4); this.wh2.frequency.setTargetAtTime(bladeF * 3.01, t, spin ? .08 : .4);
    this.whG.gain.setTargetAtTime(on * (.09 + L * .04), t, .08);
    this.bp.frequency.setTargetAtTime(Q[0] * jit, t, .03); this.bp.Q.setTargetAtTime(Q[1], t, .1);
    this.chat.frequency.setTargetAtTime(Q[2] * jit, t, .05); this.chatG.gain.setTargetAtTime(Q[3] * .5, t, .05); this.gate.gain.setTargetAtTime(1 - Q[3] * .5, t, .05);
    this.nzG.gain.setTargetAtTime(L * Q[6] * (1 + Math.min(1, Q[1] / 3)), t, .03); this.loG.gain.setTargetAtTime(L * Q[8] * 1.6, t, .04);
    if (Q[4]) { this.sc.frequency.setTargetAtTime(Q[4] * jit, t, .06); this.sc2.frequency.setTargetAtTime(Q[4] * 1.487 * jit, t, .06); this.scF.frequency.setTargetAtTime(Q[4] * 1.2, t, .1); }
    this.scG.gain.setTargetAtTime(L * Q[5] * (.7 + Math.random() * .6), t, .03);
    const p = place(pos, 1.3); this.out.gain.setTargetAtTime(p.g * 1.25, t, .05); this.pan.pan.setTargetAtTime(p.pan, t, .05); this.lp.frequency.setTargetAtTime(p.cut, t, .1);
  }
  stop() {
    engines.delete(this); if (!this.alive) return; this.alive = false; this.out.gain.setTargetAtTime(0, AC.currentTime, .08);
    setTimeout(() => { for (const n of [this.wh, this.wh2, this.nz, this.chat, this.sc, this.sc2, this.vib]) try { n.stop(); } catch (e) { /* already stopped */ } this.out.disconnect(); }, 500);
  }
}

// Tyres: one continuous squeal for the player, driven by how sideways the truck is
let skid = null;
export function tyres(amount, surface = 'asphalt') {
  if (!ok()) return;
  if (!skid) {
    const s = AC.createBufferSource(); s.buffer = NB; s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 9; f.frequency.value = 1700;
    const f2 = AC.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 3400; f2.gain.value = 12; f2.Q.value = 6;
    const g = AC.createGain(); g.gain.value = 0; s.connect(f).connect(f2).connect(g).connect(bus.sfx); s.start();
    const lfo = AC.createOscillator(); lfo.frequency.value = 7; const lg = AC.createGain(); lg.gain.value = 160; lfo.connect(lg).connect(f.frequency); lfo.start();
    // dirt: a lower, gravelly hiss instead of a squeal
    const ds = AC.createBufferSource(); ds.buffer = NB; ds.loop = true; const df = AC.createBiquadFilter(); df.type = 'lowpass'; df.frequency.value = 900; const dg = AC.createGain(); dg.gain.value = 0; ds.connect(df).connect(dg).connect(bus.sfx); ds.start();
    skid = { g, f, dg };
  }
  if (!skid.rec && engBufs.skid) { // swap the synth squeal for the recorded one
    const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = engBufs.skid; s.loop = true; g.gain.value = 0; s.connect(g).connect(bus.sfx); s.start(0, Math.random() * 3);
    skid.g.gain.cancelScheduledValues(0); skid.g.gain.value = 0; skid.rec = { s, g };
  }
  const t = AC.currentTime, a = Math.min(1, Math.max(0, amount));
  if (skid.rec) { skid.rec.g.gain.setTargetAtTime(surface === 'dirt' ? 0 : a * a * .55, t, .05); skid.rec.s.playbackRate.setTargetAtTime(.92 + a * .14, t, .1); }
  else skid.g.gain.setTargetAtTime(surface === 'dirt' ? 0 : a * a * .3, t, .05);
  skid.dg.gain.setTargetAtTime(surface === 'dirt' ? a * .35 : 0, t, .08);
  skid.f.frequency.setTargetAtTime(1400 + a * 600, t, .1);
}

// Compatibility with older callers: one player engine
let legacy = null;
export function engineSound(speed, on, kind = 'v8', throttle = 1) {
  if (!ok()) return;
  if (!on) { legacy?.stop(); legacy = null; tyres(0); return; }
  if (!legacy || legacy.kind !== kind) { legacy?.stop(); legacy = new Engine(kind); legacy.kind = kind; }
  legacy.update(1 / 60, speed, throttle);
}

// ---------- music ----------
// A tiny step sequencer. Songs are written as 16-step patterns per bar; chords come from a progression.
// Every song here is original. Two layers: "calm" (always) and "heat" (fades in during fights).
const N = s => 440 * Math.pow(2, (s - 69) / 12); // MIDI note -> Hz
let mus = null, musNext = null; // what's playing, and what takes over once it's ready
function drum(dst, kind, t, v = 1) {
  if (kind === 'k') { osc(dst, t, 'sine', 160, 42, .32, .9 * v, { att: .001 }); nz(dst, t, .02, .3 * v, 3000, 1000); }
  else if (kind === 's') { nz(dst, t, .2, .5 * v, 2400, 1200, 'bandpass', .8); osc(dst, t, 'triangle', 200, 160, .1, .3 * v); }
  else if (kind === 'h') nz(dst, t, .035, .14 * v, 9000, 8000, 'highpass');
  else if (kind === 'o') nz(dst, t, .22, .12 * v, 8500, 7000, 'highpass');
  else if (kind === 'b') nz(dst, t, .14, .1 * v, 3000, 1200, 'bandpass', .5); // brush
  else if (kind === 'c') { nz(dst, t, 1.2, .14 * v, 9000, 5000, 'highpass'); metal(dst, t, 520, 1, .03, 3); }
  else if (kind === 'r') { for (let i = 0; i < 4; i++) nz(dst, t + i * .03, .05, .2 * v * (.5 + i / 8), 2400, 1500, 'bandpass', 1); } // snare roll
  else if (kind === 'w') nz(dst, t, .06, .25 * v, 1800, 1400, 'bandpass', 6); // woodblock / rim
}
function pluck(dst, t, f, dur, v, bright = 3000, type = 'sawtooth') {
  const o = AC.createOscillator(), o2 = AC.createOscillator(), fl = AC.createBiquadFilter(), g = AC.createGain();
  o.type = type; o2.type = type; o.frequency.value = f; o2.frequency.value = f * 1.004; fl.type = 'lowpass'; fl.Q.value = 3;
  fl.frequency.setValueAtTime(bright, t); fl.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + dur * .6);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
  o.connect(fl); o2.connect(fl); fl.connect(g).connect(dst); o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
}
function pad(dst, t, freqs, dur, v, type = 'sine', trem = 0) {
  const g = AC.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .08); g.gain.setValueAtTime(v, t + dur - .1); g.gain.linearRampToValueAtTime(0, t + dur); g.connect(dst);
  let tl = null; if (trem) { tl = AC.createOscillator(); tl.frequency.value = trem; const tg = AC.createGain(); tg.gain.value = v * .4; tl.connect(tg).connect(g.gain); tl.start(t); tl.stop(t + dur + .05); }
  for (const f of freqs) for (const [m, a] of [[1, 1], [2, .35], [3, .15]]) { const o = AC.createOscillator(); o.type = type; o.frequency.value = f * m; const og = AC.createGain(); og.gain.value = a / freqs.length; o.connect(og).connect(g); o.start(t); o.stop(t + dur + .05); }
}
function lead(dst, t, f, dur, v, type = 'sawtooth', vib = 5) {
  const o = AC.createOscillator(), fl = AC.createBiquadFilter(), g = AC.createGain(), l = AC.createOscillator(), lg = AC.createGain();
  o.type = type; o.frequency.value = f; l.frequency.value = vib; lg.gain.value = f * .012; l.connect(lg).connect(o.frequency);
  fl.type = 'lowpass'; fl.frequency.value = 2200; fl.Q.value = 1.5;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.setValueAtTime(v * .8, t + dur * .7); g.gain.linearRampToValueAtTime(0, t + dur);
  o.connect(fl).connect(g).connect(dst); o.start(t); l.start(t); o.stop(t + dur + .05); l.stop(t + dur + .05);
}
// chord = [root midi, quality]; scales for melodies
const CH = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11], 6: [0, 4, 7, 9] };
const PENTA = { M: [0, 2, 4, 7, 9], m: [0, 3, 5, 7, 10] };
const at16 = (p, i) => p[i % p.length] !== '.' && p[i % p.length] !== undefined;

export const SONGS = {
  // "Parking Lot Lounge": slow, swingy organ and upright bass for the menus
  menu: { bpm: 92, swing: .18, prog: [[50, 'm7'], [55, '7'], [48, 'M7'], [45, '7']],
    calm: { k: 'x.......x.......', b: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x...x...x...x.x.', pad: 'organ', mel: 'x..x....x.x.....', melOct: 72, melType: 'triangle' },
    heat: null },
  // "Boxcar Boogie": train-beat rockabilly with a twangy lead, for the rail yard
  railyard: { bpm: 148, swing: .08, prog: [[52, '7'], [52, '7'], [57, '7'], [52, '7'], [59, '7'], [57, '7'], [52, '7'], [59, '7']],
    calm: { k: 'x.......x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', bass: 'x.x.x.x.x.x.x.x.', bassWalk: true, pad: null, gtr: '..x...x...x...x.' },
    heat: { k: 'x...x...x...x.x.', s: '....x..x....x...', c: 'x...............', mel: 'x.x.xx..x.x.x...', melOct: 76, melType: 'square' } },
  // "Fight Song For No Team": marching-band funk for the high school
  school: { bpm: 116, swing: .0, prog: [[53, 'M'], [58, 'M'], [60, '7'], [53, 'M'], [50, 'm'], [58, 'M'], [60, '7'], [60, '7']],
    calm: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', r: '...............x', bass: 'x.....x...x...x.', pad: 'brass', stab: 'x.....x.........' },
    heat: { s: '..x...xx.x..x..x', k: 'x..x..x...x..x..', mel: 'x.xx.x..x.xx.x..', melOct: 77, melType: 'sawtooth', c: 'x...............' } },
  // "Back Row Slow Dance": doo-wop 12/8 shuffle with organ, then a rock-and-roll sax-ish lead when it heats up
  drivein: { bpm: 84, swing: .33, prog: [[48, 'M'], [45, 'm'], [53, 'M'], [55, '7']],
    calm: { k: 'x.......x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', bass: 'x...x...x...x...', bassWalk: true, pad: 'organ', mel: '..x.....x.x.....', melOct: 72, melType: 'triangle' },
    heat: { k: 'x..x..x.x..x..x.', s: '....x.......x...', c: 'x...............', mel: 'x.x.xx.xx.x.x...', melOct: 74, melType: 'sawtooth' } },
  // "Low Tide Stomp": reverb-soaked surf rock, tremolo guitar and a galloping beat, for the pier
  pier: { bpm: 158, swing: 0, prog: [[52, 'm'], [52, 'm'], [57, 'm'], [52, 'm'], [60, 'M'], [59, '7'], [52, 'm'], [59, '7']],
    calm: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', bassWalk: true, pad: null, gtr: 'x.xxx.xxx.xxx.xx' },
    heat: { k: 'x...x...x...x...', s: '....x..x....x.x.', c: 'x...............', mel: 'x.xx.x.xx.x.xx..', melOct: 76, melType: 'square' } },
  // "Escalator Funk": smooth mall-muzak synth funk, electric piano and slap bass, for the mall
  mall: { bpm: 104, swing: .12, prog: [[53, 'M7'], [50, 'm7'], [58, 'M7'], [55, '7']],
    calm: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x..x..x...x.x...', pad: 'organ', mel: 'x...x.x.....x...', melOct: 76, melType: 'triangle' },
    heat: { k: 'x..x..x.x..x....', s: '....x..x....x...', c: 'x...............', mel: 'x.xx.x.xx.x.x.x.', melOct: 79, melType: 'sawtooth', stab: 'x.....x...x.....' } },
  // "Ice Shanty Polka": oom-pah accordion polka (organ pad, tuba bass) for the frozen lake
  lake: { bpm: 126, swing: 0, prog: [[55, 'M'], [55, 'M'], [50, '7'], [50, '7'], [55, 'M'], [60, 'M'], [50, '7'], [55, 'M']],
    calm: { k: 'x.......x.......', s: '....x.......x...', bass: 'x.......x.......', bassAlt: true, pad: 'organ', stab: '....x.......x...', mel: 'x.x.x...x.x.x...', melOct: 74, melType: 'square' },
    heat: { k: 'x...x...x...x...', s: '..x...x...x...x.', c: 'x...............', mel: 'xxx.xxx.x.x.xxx.', melOct: 79, melType: 'sawtooth' } },
  // "Heat Shimmer": spaghetti-western twang, slow and wide, then a gallop when it heats up, for the desert
  desert: { bpm: 96, swing: .1, prog: [[52, 'm'], [52, 'm'], [48, 'M'], [50, 'M'], [52, 'm'], [57, 'm'], [59, '7'], [52, 'm']],
    calm: { k: 'x.......x.......', s: '............x...', bass: 'x.......x...x...', pad: null, gtr: 'x.....x.....x...', mel: '..x.......x.....', melOct: 76, melType: 'triangle' },
    heat: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: 'x...............', gtr: 'x.xxx.xxx.xxx.xx', mel: 'x.x..x.xx.x..x..', melOct: 76, melType: 'sawtooth' } },
  // "Sunday Sunday Sunday": four-on-the-floor arena rock, chugging power chords, for the Tater Dome
  stadium: { bpm: 132, swing: 0, prog: [[52, 'M'], [52, 'M'], [55, 'M'], [57, 'M'], [52, 'M'], [52, 'M'], [50, 'M'], [57, 'M']],
    calm: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', gtr: 'x..x..x...x..x..', pad: null },
    heat: { k: 'x.x.x...x.x.x.x.', s: '....x..x....x...', c: 'x...............', stab: 'x.....x...x.....', mel: 'x.x.xx.x..x.xx..', melOct: 76, melType: 'sawtooth' } },
  // "Sunday In The Spork": a jaunty brass-band swing with a walking bass, then a hot trumpet when it kicks off, for the city park
  park: { bpm: 128, swing: .28, prog: [[48, 'M'], [45, 'm7'], [50, 'm7'], [55, '7'], [52, 'm7'], [57, '7'], [50, 'm7'], [55, '7']],
    calm: { k: 'x.......x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', bass: 'x.x.x.x.x.x.x.x.', bassWalk: true, pad: 'brass', mel: 'x..x..x.....x...', melOct: 74, melType: 'triangle' },
    heat: { k: 'x..x..x.x..x..x.', s: '....x..x....x..x', c: 'x...............', stab: 'x.....x...x.....', mel: 'x.xx.x.xx.x.xx..', melOct: 77, melType: 'sawtooth' } },
  // "Finals Week Jangle": college-radio indie pop, a chiming guitar over a driving beat, for the campus
  campus: { bpm: 138, swing: 0, prog: [[50, 'M'], [57, 'M'], [59, 'm'], [55, 'M'], [50, 'M'], [57, 'M'], [55, 'M'], [57, '7']],
    calm: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', bass: 'x.x.x.x.x.x.x.x.', gtr: 'x.xxx.x.x.xxx.x.', pad: null },
    heat: { k: 'x...x...x.x.x...', s: '....x..x....x..x', c: 'x...............', mel: 'x.x.x..xx.x.x...', melOct: 78, melType: 'square' } },
  // "Gravel In My Teeth": bluegrass-ish banjo roll for the dirt track
  rally: { bpm: 136, swing: .05, prog: [[55, 'M'], [55, 'M'], [60, 'M'], [55, 'M'], [62, 'M'], [60, 'M'], [55, 'M'], [62, '7']],
    calm: { k: 'x.......x.......', w: '....x.......x...', bass: 'x...x...x...x...', bassAlt: true, banjo: 'xxxxxxxxxxxxxxxx', pad: null },
    heat: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.', mel: 'x..x..x.x..x.x..', melOct: 74, melType: 'sawtooth', fiddle: true } },
};

// Each song is rendered once, off the audio thread, into two looping buffers (calm, heat) and played back as plain
// loops. It used to be sequenced live, two seconds ahead: thousands of oscillators, filters and envelopes sitting in the
// graph at once. In a busy fight that alone ran Chrome's audio thread past its budget, and the whole mix crackled and
// dropped out (measured: 79% of a core with the game paused, 20% without the music). It also counted against the
// sound-effect budget, so crashes and shots were being skipped.
// Each bar is rendered by itself and laid over the end of the one before. All 16 in one go meant every note of the song sat
// in the graph from the first sample to the last: 6 s of work on a good machine, and a silent start to every match.
const SONG_BARS = 16, songBufs = new Map();
function songBuffers(name) {
  if (!songBufs.has(name)) {
    while (songBufs.size >= (LOWMEM ? 1 : 3)) songBufs.delete(songBufs.keys().next().value); // keep a few levels' worth, not every one
    const ctx = AC, S = SONGS[name], s16 = 60 / S.bpm / 4, steps = SONG_BARS * 16, sr = ctx.sampleRate, len = Math.round(steps * s16 * sr), tail = Math.round(2.5 * sr);
    const render = async layer => {
      if (!S[layer]) return null;
      const seq = { song: S, bar: 0, seed: 1, rnd: Music.prototype.rnd }, out = new Float32Array(len);
      const bar = async b => {
        const from = Math.floor(b * 16 * s16 * sr), oc = new OfflineAudioContext(1, Math.ceil(16 * s16 * sr) + tail, sr), dst = oc.createGain(), was = AC; dst.connect(oc.destination);
        AC = oc; offline = true;
        try { seq.bar = b; if (b % 8 === 0) seq.seed = 1 + (b / 8 % 4) * 977;
          for (let i = 0; i < 16; i++) Music.prototype.play.call(seq, S[layer], dst, i, Math.max(0, (b * 16 + i) * s16 - from / sr) + (i % 2 ? S.swing * s16 : 0), s16, layer === 'heat'); }
        finally { AC = was; offline = false; }
        const d = (await oc.startRendering()).getChannelData(0); for (let k = 0; k < d.length; k++) out[(from + k) % len] += d[k]; // what rings past the end lands on the start, so it loops without a seam
      };
      for (let b = 0; b < SONG_BARS; b += 4) await Promise.all([bar(b), bar(b + 1), bar(b + 2), bar(b + 3)]); // four at a time: every wait costs a frame, and frames are long while a match starts
      const buf = ctx.createBuffer(1, len, sr); buf.copyToChannel(out, 0); return buf;
    };
    songBufs.set(name, Promise.all([render('calm'), render('heat')]).then(([calm, heat]) => ({ calm, heat })).catch(e => { console.warn('[audio] could not render song', name, e); songBufs.delete(name); return null; }));
  }
  return songBufs.get(name);
}
class Music {
  constructor(name, b) {
    this.song = SONGS[name]; this.name = name; this.heat = 0; this.heatTarget = 0; this.stopped = false; this.srcs = [];
    this.out = AC.createGain(); this.out.gain.value = 0; this.out.connect(bus.music);
    this.calmG = AC.createGain(); this.heatG = AC.createGain(); this.heatG.gain.value = 0; this.calmG.connect(this.out); this.heatG.connect(this.out);
    { const t = AC.currentTime + .05;
      for (const [buf, g] of [[b.calm, this.calmG], [b.heat, this.heatG]]) if (buf) { const s = AC.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(g); s.start(t); this.srcs.push(s); }
      this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(1, t + 1.5);
    }
    this.timer = setInterval(() => { if (this.stopped || !ok()) return; this.heat += (this.heatTarget - this.heat) * .1; this.heatG.gain.setTargetAtTime(this.heat, AC.currentTime, .3); }, 100);
  }
  rnd() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  play(L, dst, i, t, s16, heat) {
    const S = this.song, [root, q] = S.prog[this.bar % S.prog.length], chord = CH[q];
    for (const d of ['k', 's', 'h', 'o', 'b', 'c', 'r', 'w']) if (L[d] && at16(L[d], i) && !(d === 'c' && this.bar % 4)) drum(dst, d, t, d === 'k' ? 1 : .8);
    if (L.bass && at16(L.bass, i)) {
      let n = root - 12;
      if (L.bassWalk) n += [0, 4, 7, 9, 10, 9, 7, 4][(i / 2) % 8 | 0]; else if (L.bassAlt) n += i % 8 ? 7 - 12 : 0; else if (i >= 8) n += [7, 5, 10][this.bar % 3];
      pluck(dst, t, N(n), s16 * 2.2, .5, 900, 'triangle');
    }
    if (L.pad && i === 0) pad(dst, t, chord.map(c => N(root + c)), s16 * 16, L.pad === 'organ' ? .07 : .05, L.pad === 'organ' ? 'sine' : 'sawtooth', L.pad === 'organ' ? 5.5 : 0);
    if (L.stab && at16(L.stab, i)) { const g = AC.createGain(); g.connect(dst); const sh = shaper(1.5); sh.connect(g); g.gain.value = .5; for (const c of chord) lead(sh, t, N(root + c + 12), s16 * 1.6, .06, 'sawtooth', 0); }
    if (L.gtr && at16(L.gtr, i)) for (const [k, c] of chord.slice(0, 3).entries()) pluck(dst, t + k * .008, N(root + c + 12), s16 * 1.4, .08, 2600, 'square');
    if (L.banjo && at16(L.banjo, i)) { const roll = [0, 2, 1, 0, 2, 1, 0, 2][i % 8], n = root + 12 + [chord[0], chord[1], chord[2] + (i % 16 > 11 ? 12 : 0)][roll]; pluck(dst, t, N(n), s16 * 1.8, .09, 4200, 'square'); }
    if (L.mel && at16(L.mel, i)) {
      const sc = PENTA[q.startsWith('m') ? 'm' : 'M'], deg = Math.floor(this.rnd() * 7) - 1, oct = deg >= sc.length ? 12 : deg < 0 ? -12 : 0;
      const n = (L.melOct - 12 + (root % 12)) + sc[(deg + sc.length) % sc.length] + oct, dur = s16 * (at16(L.mel, i + 1) ? 1 : 2) * (L.fiddle ? 1.3 : .95);
      if (L.melType === 'triangle') pluck(dst, t, N(n), dur * 2.5, .09, 5000, 'triangle'); else lead(dst, t, N(n), dur, heat ? .055 : .07, L.melType, L.fiddle ? 6 : 4.5);
    }
  }
  setHeat(h) { this.heatTarget = Math.max(0, Math.min(1, h)); }
  stop(fade = 1.2) { this.stopped = true; clearInterval(this.timer); const t = AC.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setValueAtTime(this.out.gain.value, t); this.out.gain.linearRampToValueAtTime(0, t + fade); for (const x of this.srcs) try { x.stop(t + fade + .05); } catch (e) { /* done */ } setTimeout(() => this.out.disconnect(), fade * 1000 + 200); }
}
// ---------- ambience: each level's bed of background sound, plus little events dropped in at random ----------
// (waves and gulls at the pier, rain on the mall lot, crickets at the drive-in, the lake's ice singing)
const AMB = (() => {
  const chirp = (d, t, f = 4400, n = 3, v = .012) => { for (let i = 0; i < n; i++) osc(d, t + i * .07, 'sine', f, f * .97, .035, v, { att: .004 }); };
  const crickets = (d, t) => { const f = 4100 + Math.random() * 700; for (let k = 0; k < 1 + (Math.random() * 3 | 0); k++) chirp(d, t + k * .35, f, 3, .006 + Math.random() * .008); };
  const bird = (d, t) => { const n = 3 + (Math.random() * 4 | 0), b = 2400 + Math.random() * 1600; for (let i = 0; i < n; i++) { const f = b * (.8 + Math.random() * .5); osc(d, t + i * (.08 + Math.random() * .06), 'sine', f, f * (Math.random() < .5 ? 1.3 : .75), .07, .01, { att: .005 }); } };
  const gull = (d, t) => { const n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) { const tt = t + i * .32, f = 1500 + Math.random() * 300; osc(d, tt, 'sawtooth', f * 1.25, f * .8, .26, .006, { att: .03 }); osc(d, tt, 'sine', f * 1.25, f * .8, .26, .008, { att: .03 }); } };
  const clank = (d, t) => metal(d, t, 260 + Math.random() * 400, 1.4, .012, 5);
  const dog = (d, t) => { for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) nz(d, t + i * .28, .12, .03, 700, 450, 'bandpass', 4, { att: .01 }); };
  const thunder = (d, t) => { nz(d, t, 4.5, .07, 260, 60, 'lowpass', .7, { att: .4 }); nz(d, t + .3, 2, .03, 900, 200, 'lowpass', .7, { att: .1 }); };
  const drip = (d, t) => sprinkle(d, t, 1.2, 6, 1800, 5200, .03, 10);
  const iceSing = (d, t) => { const f = 900 + Math.random() * 900; osc(d, t, 'sine', f, f * .25, 1.1 + Math.random(), .016, { att: .01 }); osc(d, t + .02, 'sine', f * 1.5, f * .4, .8, .006, { att: .01 }); };
  const creak = (d, t) => { osc(d, t, 'triangle', 70 + Math.random() * 40, 45, 1.2, .03, { att: .2 }); nz(d, t, .9, .02, 300, 120, 'bandpass', 5, { att: .2 }); };
  const hawk = (d, t) => { osc(d, t, 'sine', 2900, 1900, 1.3, .016, { att: .05 }); osc(d, t, 'sawtooth', 2900, 1900, 1.3, .003, { att: .05 }); };
  const buoy = (d, t) => metal(d, t, 520, 3, .012, 4);
  const loon = (d, t) => { const f = 620 + Math.random() * 120; osc(d, t, 'sine', f, f * 1.7, 1.1, .014, { att: .25 }); osc(d, t + 1.05, 'sine', f * 1.7, f * 1.45, 1.6, .012, { att: .1 }); osc(d, t, 'triangle', f * 2, f * 3.4, 1.1, .002, { att: .3 }); };
  const lap = (d, t) => nz(d, t, .5 + Math.random() * .4, .02, 900, 300, 'bandpass', 1.4, { att: .12 });
  const crowdBit = (d, t) => { if (!sample(d, t, 'crowd', .06 + Math.random() * .06, .9 + Math.random() * .2)) nz(d, t, 1.6, .02, 900, 1100, 'bandpass', .8, { att: .3, shape: 'lin' }); }; // a section somewhere claps along
  const fanHorn = (d, t) => { for (let i = 0; i < 2 + (Math.random() * 2 | 0); i++) osc(d, t + i * .3, 'square', 466, 452, .22, .006, { att: .01 }); }; // somebody in row Z with an air horn
  const whistle = (d, t) => { const f = 2200 + Math.random() * 600; osc(d, t, 'sine', f, f * 1.3, .25, .008, { att: .02 }); osc(d, t + .32, 'sine', f * 1.3, f * .9, .45, .008, { att: .02 }); };
  const cowbell = (d, t) => { for (let i = 0; i < 4; i++) metal(d, t + i * .22, 560, .18, .006, 3); };
  const siren = (d, t) => { for (let i = 0; i < 4; i++) osc(d, t + i * .9, 'sine', 700, 1100, .9, .005, { att: .3 }); }; // far off, a few streets over
  const honk = (d, t) => { const f = 340 + Math.random() * 160; for (let i = 0; i < 1 + (Math.random() * 2 | 0); i++) { osc(d, t + i * .3, 'square', f, f, .18, .004, { att: .01 }); osc(d, t + i * .3, 'square', f * 1.26, f * 1.26, .18, .003, { att: .01 }); } };
  const farHorn = (d, t) => { for (const f of [262, 330, 392]) osc(d, t, 'sawtooth', f, f * .99, 2.2, .004, { att: .3 }); };
  return {
    //        noise beds: [filter, freq, Q, gain, swell rate (Hz), swell depth]   tone: [freq, gain]   events: [per second, fn]
    railyard: { beds: [['lowpass', 200, .7, .05, .05, .3]], ev: [[.14, clank], [.012, farHorn], [.04, dog]] },
    school: { beds: [['lowpass', 700, .7, .02, .03, .2]], ev: [[.9, crickets], [.03, dog]] },
    rally: { beds: [['bandpass', 520, .6, .035, .09, .6]], ev: [[.35, bird], [.25, crickets]] },
    pier: { beds: [['lowpass', 520, .8, .07, .14, .85], ['highpass', 3200, .5, .012, .14, .9]], ev: [[.09, gull], [.03, buoy]] },
    drivein: { beds: [['bandpass', 380, 2, .012, 2.3, .7]], ev: [[1.4, crickets], [.02, dog]] },
    mall: { beds: [['highpass', 2600, .5, .05, .02, .15], ['lowpass', 380, .7, .035, .03, .2]], ev: [[.6, drip], [.018, thunder]] },
    lake: { beds: [['bandpass', 650, 5, .03, .06, .8]], ev: [[.07, iceSing], [.05, creak]] },
    camp: { beds: [['lowpass', 420, .7, .04, .12, .7]], ev: [[.04, loon], [.5, lap], [.3, bird], [.35, crickets]] },
    stadium: { beds: [['bandpass', 520, .55, .06, .07, .35], ['bandpass', 1350, .9, .018, .13, .5], ['lowpass', 120, .7, .03, .05, .3]], ev: [[.18, crowdBit], [.05, fanHorn], [.08, whistle], [.03, cowbell]] },
    park: { beds: [['lowpass', 300, .7, .045, .04, .25], ['bandpass', 1400, .6, .01, .1, .5]], ev: [[.45, bird], [.03, farHorn], [.04, dog], [.02, siren], [.05, honk]] },
    campus: { beds: [['lowpass', 320, .7, .04, .05, .3], ['bandpass', 1600, .6, .008, .12, .5], ['highpass', 2400, .5, .006, .09, .7]], ev: [[.55, bird], [.02, farHorn], [.03, dog], [.03, honk], [.015, siren]] },
    desert: { beds: [['bandpass', 340, .8, .04, .08, .7], ['highpass', 6500, 3, .004, .5, .6]], ev: [[.025, hawk], [.05, bird]] },
  };
})();
let amb = null;
export const ambience = {
  get name() { return amb?.name; },
  play(name) {
    this.stop(); const R = AMB[name]; if (!ok() || !R) return;
    const t = AC.currentTime, out = AC.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(.6, t + 2.5); out.connect(bus.sfx); // under everything: you notice it when it stops
    const send = AC.createGain(); send.gain.value = .25; out.connect(send).connect(bus.verb);
    const nodes = [];
    for (const [type, f, q, g, rate, depth] of R.beds) {
      const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), gn = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
      s.buffer = NB; s.loop = true; s.playbackRate.value = .9 + Math.random() * .2; fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = g;
      lfo.frequency.value = rate; lg.gain.value = g * depth; lfo.connect(lg).connect(gn.gain); // the swell: waves, gusts
      const pan = AC.createStereoPanner(); pan.pan.value = (Math.random() - .5) * .4;
      s.connect(fl).connect(gn).connect(pan).connect(out); s.start(t, Math.random()); lfo.start(t); nodes.push(s, lfo);
    }
    if (R.tone) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = R.tone[0]; g.gain.value = R.tone[1]; o.connect(g).connect(out); o.start(t); nodes.push(o); }
    const timer = setInterval(() => {
      if (!ok()) return;
      for (const [rate, fn] of R.ev) if (Math.random() < rate * .25) {
        const pan = AC.createStereoPanner(); pan.pan.value = (Math.random() * 2 - 1) * .8; pan.connect(out);
        fn(pan, AC.currentTime + Math.random() * .2); setTimeout(() => pan.disconnect(), 8000);
      }
    }, 250);
    amb = { name, out, nodes, timer };
  },
  stop(fade = 1.5) {
    if (!amb) return; const a = amb; amb = null; clearInterval(a.timer);
    const t = AC.currentTime; a.out.gain.cancelScheduledValues(t); a.out.gain.setValueAtTime(a.out.gain.value, t); a.out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { for (const n of a.nodes) try { n.stop(); } catch (e) { /* done */ } a.out.disconnect(); }, fade * 1000 + 200);
  },
};

// ---------- weather: a storm's own bed (rain hiss, gusting wind) and thunder, on top of the level's ambience ----------
let wx = null;
// Rain as a recording would have it: thousands of separate drops (tiny clicks, some ringing "plip"s off puddles and car
// roofs, a few fat splats) over a soft low wash. It used to be white noise through a high-pass, which just sounds like
// radio static. Built once per audio context into a 7 s stereo loop, so it costs the audio thread nothing.
let rainBuf = null;
function rainBuffer() {
  if (rainBuf?.ctx === AC) return rainBuf.b;
  const sr = AC.sampleRate, len = Math.round(7 * sr), b = AC.createBuffer(2, len, sr);
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    // the wash: brown-ish noise, low-passed, very quiet (distant rain on everything)
    let br = 0, lp = 0; for (let i = 0; i < len; i++) { br = br * .985 + (r() * 2 - 1) * .15; lp += (br - lp) * .25; d[i] = lp * .2; }
    const drop = (at, dur, amp, f, ring) => { // one drop: a click through a resonator (f in Hz), decaying fast
      const n = Math.round(dur * sr), w = 2 * Math.PI * f / sr, rr = Math.exp(-1 / (ring * sr)), c = 2 * rr * Math.cos(w); let y1 = 0, y2 = 0;
      for (let k = 0; k < n; k++) { const x = k < 3 ? (r() * 2 - 1) * amp : (k < 40 ? (r() * 2 - 1) * amp * .3 * (1 - k / 40) : 0); const y = x + c * y1 - rr * rr * y2; y2 = y1; y1 = y; d[(at + k) % len] += y * (1 - rr) * 2; }
    };
    for (let i = 0; i < 7 * 1100; i++) drop(Math.floor(r() * len), .008, .05 + r() * r() * .9, 2500 + r() * 6000, .0015); // the fine patter
    for (let i = 0; i < 7 * 120; i++) drop(Math.floor(r() * len), .06, .6 + r() * .6, 900 + r() * 2600, .008 + r() * .01); // plips: drops into puddles, onto metal
    for (let i = 0; i < 7 * 12; i++) drop(Math.floor(r() * len), .05, 1.2 + r(), 300 + r() * 500, .006); // fat splats
  }
  let pk = 0; for (let ch = 0; ch < 2; ch++) for (const x of b.getChannelData(ch)) pk = Math.max(pk, Math.abs(x));
  if (pk > 0) for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= .9 / pk; }
  rainBuf = { ctx: AC, b }; return b;
}
export const weatherAudio = {
  get kind() { return wx?.kind; },
  // kind: 'rain' | 'snow' | 'dust' | 'indoor' (the Dome: just the roof drumming and far-off thunder)
  start(kind) {
    this.stop(.1); if (!ok()) return;
    const t = AC.currentTime, out = AC.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 3); out.connect(bus.sfx);
    const nodes = [], bed = (type, f, q, g) => {
      const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), gn = AC.createGain(); s.buffer = NB; s.loop = true; s.playbackRate.value = .8 + Math.random() * .4;
      fl.type = type; fl.frequency.value = f; fl.Q.value = q; gn.gain.value = g; s.connect(fl).connect(gn).connect(out); s.start(t, Math.random()); nodes.push(s); return { fl, gn };
    };
    // rain: the drop recording, filtered a little (outdoors bright, on the Dome's roof dull and drummy)
    const rain = (f, g) => { const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), gn = AC.createGain(); s.buffer = rainBuffer(); s.loop = true; fl.type = 'lowpass'; fl.frequency.value = f; gn.gain.value = g; s.connect(fl).connect(gn).connect(out); s.start(t, Math.random() * 6); nodes.push(s); return { fl, gn }; };
    const hiss = kind === 'rain' ? rain(9000, .4) : kind === 'indoor' ? rain(1400, .2) : null, patter = null;
    const wind = kind === 'indoor' ? null : bed('bandpass', kind === 'dust' ? 520 : 380, 1.6, 0);
    const sand = kind === 'dust' ? bed('highpass', 5200, .6, 0) : null;
    wx = { kind, out, nodes, hiss, patter, wind, sand };
  },
  // gust 0..1: the wind swells and whistles; rain gets louder when it blows sideways
  gust(v) {
    if (!wx || !ok()) return; const t = AC.currentTime;
    if (wx.wind) { wx.wind.gn.gain.setTargetAtTime(.012 + v * .06, t, .3); wx.wind.fl.frequency.setTargetAtTime((wx.kind === 'dust' ? 420 : 300) + v * 520, t, .4); }
    if (wx.sand) wx.sand.gn.gain.setTargetAtTime(.004 + v * .02, t, .3);
    if (wx.hiss) wx.hiss.gn.gain.setTargetAtTime((wx.kind === 'indoor' ? .25 : .34) + v * .16, t, .5);
  },
  // a lightning strike's thunder: near is a crack then a slam; far is a long low roll
  thunder(near = .5) {
    if (!ok()) return; const t = AC.currentTime, d = AC.createGain(); d.gain.value = wx?.kind === 'indoor' ? .5 : 1; d.connect(bus.sfx);
    const send = AC.createGain(); send.gain.value = .35; d.connect(send).connect(bus.verb);
    if (near > .7) { nz(d, t, .25, .5, 9000, 1800, 'lowpass', .7, { att: .001 }); osc(d, t, 'sine', 90, 30, 1.4, .5, { att: .004 }); nz(d, t + .05, 1.4, .3, 1400, 200, 'lowpass', .8, { att: .01 }); }
    const roll = 3 + Math.random() * 3 + (1 - near) * 2;
    nz(d, t + .1, roll, .09 + near * .1, 300 + near * 300, 50, 'lowpass', .7, { att: .25 + (1 - near) * .5 });
    for (let i = 0; i < 4; i++) nz(d, t + .3 + Math.random() * roll * .6, 1.2 + Math.random(), .03 + near * .04, 500, 90, 'lowpass', .8, { att: .15 });
    setTimeout(() => d.disconnect(), (roll + 2) * 1000);
  },
  stop(fade = 1.5) {
    if (!wx) return; const w = wx; wx = null; if (!AC) return;
    const t = AC.currentTime; w.out.gain.cancelScheduledValues(t); w.out.gain.setValueAtTime(w.out.gain.value, t); w.out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => { for (const n of w.nodes) try { n.stop(); } catch (e) { /* done */ } w.out.disconnect(); }, fade * 1000 + 200);
  },
};

// ---------- recorded songs ----------
// Pat's own instrumentals, in src/music/. A song listed here plays as a seamless loop in place of the synth song of
// that name (the menus' 'menu' is "Clockwork Orange"). Decoded once per audio context; until it is ready the menus are
// quiet rather than starting the synth tune and cutting it off.
const TRACK_URLS = import.meta.glob('./music/*.{ogg,mp3,m4a}', { query: '?url', import: 'default', eager: true });
const trackUrl = f => Object.entries(TRACK_URLS).find(([p]) => p.split('/').pop().startsWith(f))?.[1];
const TRACKS = { menu: { url: trackUrl('clockwork-orange'), gain: .8 } };
const trackBufs = new Map();
function trackBuffer(name) {
  if (!trackBufs.has(name)) { const ctx = AC; trackBufs.set(name, grab(ctx, TRACKS[name].url).catch(e => { console.warn('[audio] could not load song', name, e); trackBufs.delete(name); return null; })); }
  return trackBufs.get(name);
}
class Track {
  constructor(name, buf) {
    this.name = name; this.stopped = false; this.timer = 0;
    this.out = AC.createGain(); this.out.gain.value = 0; this.out.connect(bus.music);
    { const s = this.src = AC.createBufferSource(); s.buffer = buf; s.loop = true; s.connect(this.out);
      const t = AC.currentTime + .05; s.start(t); this.out.gain.setValueAtTime(0, t); this.out.gain.linearRampToValueAtTime(TRACKS[name].gain, t + 1.2);
    }
  }
  setHeat() {}
  stop(fade = 1.2) {
    this.stopped = true; const t = AC.currentTime, g = this.out.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + fade);
    try { this.src?.stop(t + fade + .05); } catch (e) { /* never started */ }
    setTimeout(() => { this.out.disconnect(); if (this.src) try { this.src.buffer = null; } catch (e) { /* older Safari */ } }, fade * 1000 + 200);
  }
}

// The song that's playing goes on until the next one is ready, then they cross over: no silence while a song is decoded or
// rendered. One that fails to load is asked for again every few seconds (it used to be silence until the next screen).
const songFailed = new Map(), loadSong = name => TRACKS[name]?.url ? trackBuffer(name) : songBuffers(name);
export const music = {
  // get a song ready ahead of time
  warm(name) { if (AC && (SONGS[name] || TRACKS[name]?.url) && performance.now() - (songFailed.get(name) ?? -1e9) > 5000) loadSong(name); },
  play(name) {
    if (!ok() || !(SONGS[name] || TRACKS[name]?.url)) return;
    if (musNext?.name === name) return; if (mus?.name === name && !mus.stopped) { musNext = null; return; }
    if (performance.now() - (songFailed.get(name) ?? -1e9) < 5000) return;
    const me = musNext = { name };
    loadSong(name).then(b => {
      if (musNext !== me) return; musNext = null; if (!b) { songFailed.set(name, performance.now()); return; }
      if (!bus) return; mus?.stop(); const rec = !!TRACKS[name]?.url; mus = rec ? new Track(name, b) : new Music(name, b);
      if (LOWMEM && !rec) trackBufs.clear(); // the menu song is 50 MB once decoded: a phone lets it go for the match and decodes it again at the menus
    });
  },
  stop(fade) { mus?.stop(fade); mus = musNext = null; },
  heat(h) { mus?.setHeat(h); },
  get name() { return musNext?.name ?? mus?.name; },
  get playing() { return mus?.name; },
};
