// Anonymous play stats, so we can see which lots and trucks people play, where they give up, and how smooth it runs.
//
// What this does NOT do: no names, no accounts, no cookies, no IP kept (we ask PostHog to skip the GeoIP lookup and
// the project is set to discard IPs; the country is only what CrazyGames' SDK tells the game), no fingerprinting (no GPU name, screen size or fonts), no third-party script.
// The only thing stored is a random install id in localStorage, deleted when the player turns stats off.
//
// Cost to the game: events go into an array; the array is posted at most every 45 s, at the end of a match and when
// the page is closed, from an idle callback. Offline or blocked requests are dropped quietly. Nothing is sent at all
// until a project key is set in metrics-config.js, or when the player has Share stats off (Do Not Track / Global
// Privacy Control start it off).
import { METRICS } from './metrics-config.js';
import { cloud } from './cloudsave.js';

const ID_KEY = 'sloppy.stats.id';
const MAX_PER_SESSION = 250, MAX_QUEUE = 60, FLUSH_MS = 45000;
const rand = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));
// PostHog groups events into sessions only when $session_id is a UUIDv7 (time first, then random)
const uuid7 = () => { const b = crypto.getRandomValues(new Uint8Array(16)); let t = Date.now(); for (let i = 5; i >= 0; i--) { b[i] = t % 256; t = Math.floor(t / 256); } b[6] = 0x70 | (b[6] & 15); b[8] = 0x80 | (b[8] & 63); const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`; };
const store = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

// where this copy is running, so test plays in the artifact or a downloaded file can be told from itch players
function buildKind() {
  const h = location.hostname;
  if (location.protocol === 'file:') return 'file';
  if (/itch\.zone$|itch\.io$|hwcdn\.net$/.test(h)) return 'itch';
  if (/claude|anthropic/.test(h)) return 'artifact';
  if (import.meta.env.MODE === 'y8') return 'y8';
  if (/crazygames|1001juegos/.test(h) || /crazygames/.test(document.referrer)) return 'crazygames';
  if (h === 'localhost' || /^(127\.|192\.168\.|10\.)/.test(h) || h === '') return 'dev';
  return 'web';
}
// coarse families only: enough to spot "Safari is slow" without telling anyone apart
function family() {
  const u = navigator.userAgent;
  const os = /Mac OS X|Macintosh/.test(u) ? (navigator.maxTouchPoints > 1 ? 'iPadOS' : 'macOS') : /Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /CrOS/.test(u) ? 'ChromeOS' : /Linux/.test(u) ? 'Linux' : 'other';
  const browser = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /OPR\//.test(u) ? 'Opera' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'other';
  return { os, browser };
}

// which languages would be worth translating to, and when each part of the world plays: sent once a visit, on app_open.
// lang: the browser's first language ('es-MX'); tz: 'America/Denver'; country: CrazyGames only, 'US'
function locale() {
  const o = {};
  try { const l = navigator.language; if (/^[a-z]{2,3}(-[a-z0-9]{1,8})*$/i.test(l)) o.lang = l; } catch (e) { /* leave it out */ }
  try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (z) o.tz = z; } catch (e) { /* ditto */ }
  if (/^[a-z]{2}$/i.test(cloud.country || '')) o.country = cloud.country.toUpperCase();
  return o;
}

const kind = buildKind();
const blocked = !METRICS.key || (METRICS.skip?.dev && kind === 'dev' && !/[?&]stats=dev/.test(location.search)) || (METRICS.skip?.webdriver && navigator.webdriver);
const privacySignal = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true;

let enabled = false, id = null, sent = 0, queue = [], timer = 0, base = null;
const session = { id: uuid7(), t0: performance.now(), screen: 'boot', seen: new Set(), matches: 0, finished: 0, wins: 0 };

/** Default for the Share stats setting: on, unless the browser asks not to be tracked. */
export const statsDefault = () => !privacySignal;

/** Turn reporting on or off (follows the Share stats setting). Turning it off forgets the install id and anything queued. */
export function setStatsEnabled(on) {
  on = !!on;
  if (on === enabled) return;
  enabled = on;
  if (blocked) return; // no key yet, dev server or a test run: don't even mint an id
  if (!on) { queue.length = 0; store.set(ID_KEY, null); id = null; return; }
  id = store.get(ID_KEY);
  const fresh = !id; if (fresh) { id = rand(); store.set(ID_KEY, id); }
  track('app_open', { first_run: fresh, returning_session: !fresh, load_ms: Math.round(performance.now()), ...locale() });
  // the last visit ended without the page closing normally: a phone killing the tab for memory leaves exactly this
  if (lastCrumb) { track('unclean_exit', lastCrumb); lastCrumb = null; }
}

// ---------- crash breadcrumbs ----------
// iOS kills a page that runs out of memory without any event or error the game could catch. So the game keeps a note
// of what it was doing (loading a level, compiling shaders, N seconds into the fight) in localStorage, and wipes it
// when the page closes normally; a note still there on the next visit is reported once as unclean_exit.
const CRUMB = 'sloppy.crumb';
let lastCrumb = null, crumbAt = 0;
try { lastCrumb = JSON.parse(localStorage.getItem(CRUMB)); localStorage.removeItem(CRUMB); } catch (e) { /* private mode */ }
/** The note the previous visit left behind (null if it closed normally): notes.js files it in the artifact's database. */
export const prevCrumb = lastCrumb;
/** Note what the game is doing now (a few small fields, or a function that returns them). Cheap: writes at most once a second unless `now`. */
const trail = []; // the last few things that happened (quality steps, clean-ups), carried in the note
export function crumbLog(what) { trail.push(Math.round(performance.now() / 100) / 10 + 's ' + what); if (trail.length > 14) trail.shift(); }
export function crumb(props, now = false) {
  const t = performance.now(); if (!now && t - crumbAt < 1000) return; crumbAt = t;
  try { localStorage.setItem(CRUMB, JSON.stringify({ ...(typeof props === 'function' ? props() : props), trail: trail.join(' | '), session_secs: Math.round(t / 1000) })); } catch (e) { /* full or blocked */ }
}
const clearCrumb = () => { try { localStorage.removeItem(CRUMB); } catch (e) { /* ignore */ } };

/** Things that ride along on every event. Called with a function so it reads current values. */
export function setBase(fn) { base = fn; }
let perfSource = null; // the app's frame-cost averages and quality ladder state, added to match_end
export function setPerfSource(fn) { perfSource = fn; }

/** Queue one event. Never throws. */
export function track(event, props) {
  if (!enabled || blocked || sent + queue.length >= MAX_PER_SESSION) return;
  try {
    queue.push({ event, timestamp: new Date().toISOString(), properties: { ...(base ? base() : null), ...props } });
    if (queue.length > MAX_QUEUE) queue.shift();
    if (!timer) timer = setTimeout(flush, FLUSH_MS);
  } catch (e) { /* stats must never break the game */ }
}

function payload(list) {
  const fam = family();
  return JSON.stringify({
    api_key: METRICS.key,
    batch: list.map(e => ({ ...e, properties: { distinct_id: id, $session_id: session.id, $process_person_profile: false, $geoip_disable: true, $lib: 'sloppy-rides', build: kind, version: typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev', ...fam, ...e.properties } })),
  });
}

/** Send what's queued. `closing`: the page is going away, so use sendBeacon (survives unload). */
export function flush(closing = false) {
  clearTimeout(timer); timer = 0;
  if (!enabled || blocked || !queue.length || !id) return;
  if (navigator.onLine === false && !closing) { timer = setTimeout(flush, FLUSH_MS); return; } // try again later; the queue is capped
  const go = () => {
    if (!queue.length || !enabled) return;
    const list = queue.splice(0); sent += list.length; // taken at send time, so a close before the idle callback still sends it
    try {
      // form-encoded `data=` is a CORS "simple" request: no preflight, so it works from itch's iframe and from file://
      const body = 'data=' + encodeURIComponent(payload(list)), url = METRICS.host.replace(/\/$/, '') + '/batch/';
      if (closing && navigator.sendBeacon) { navigator.sendBeacon(url, new Blob([body], { type: 'application/x-www-form-urlencoded' })); return; }
      fetch(url, { method: 'POST', mode: 'no-cors', keepalive: body.length < 60000, credentials: 'omit', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }).catch(() => { /* offline or blocked: drop it */ });
    } catch (e) { /* ditto */ }
  };
  if (closing || !window.requestIdleCallback) go(); else requestIdleCallback(go, { timeout: 5000 });
}

// ---------- match bookkeeping: frame timing is a few additions per frame, no allocation ----------
let match = null;
const perf = { n: 0, t: 0, slow: 0, worst: 0, hitch: 0 };

/** A match began (also restarts and the next tournament round). An unfinished previous match counts as abandoned. */
export function matchStart(props) {
  if (match) matchEnd('abandoned', { how: 'restart' });
  session.matches++;
  match = { t0: performance.now(), props };
  perf.n = perf.t = perf.slow = perf.worst = perf.hitch = 0;
  track('match_start', { ...props, match_no: session.matches });
}
/** Feed it the raw frame time while a match is being played (not paused, not in menus). */
export function frame(dt) {
  if (!match || document.hidden) return;
  if (dt > .25) { perf.hitch++; return; } // counted apart: a load hitch would wreck the average, but a machine that only manages 3 fps should still show up
  perf.n++; perf.t += dt; if (dt > 1 / 30) perf.slow++; if (dt > perf.worst) perf.worst = dt;
}
/** outcome: win, loss, quit (menu from pause), abandoned (restart / closed the page). */
export function matchEnd(outcome, extra) {
  if (!match) return;
  const m = match; match = null;
  if (outcome === 'win' || outcome === 'loss') session.finished++;
  if (outcome === 'win') session.wins++;
  track('match_end', {
    ...m.props, ...extra, ...(perfSource ? (() => { try { return perfSource(); } catch (e) { return {}; } })() : {}), outcome,
    secs: Math.round((performance.now() - m.t0) / 1000),
    fps: perf.t > 0 ? Math.round(perf.n / perf.t) : null,
    slow_pct: perf.n ? Math.round(perf.slow / perf.n * 1000) / 10 : null, // share of frames slower than 30 fps
    worst_ms: Math.round(perf.worst * 1000),
    hitches: perf.hitch, // frames over a quarter second
  });
  if (outcome !== 'abandoned' || extra?.how !== 'closed') flush(); // match end is a natural moment to send
}
export const inMatch = () => !!match;

/** Menu screens: remembers the last one, and logs the first visit to each per session (a funnel, ~6 events max). */
export function screenView(name) {
  session.screen = name;
  if (name === 'hud' || name === 'pause' || name === 'results' || session.seen.has(name)) return;
  session.seen.add(name); track('screen', { screen: name, secs_in: Math.round((performance.now() - session.t0) / 1000) });
}

// the page is closing (or being hidden on a phone, which may be the last chance we get): wrap up and send
let closed = false;
function wrapUp() {
  clearCrumb();
  if (closed || !enabled) return; closed = true;
  if (match) matchEnd('abandoned', { how: 'closed' });
  track('session_end', { last_screen: session.screen, secs: Math.round((performance.now() - session.t0) / 1000), matches: session.matches, finished: session.finished, wins: session.wins });
  flush(true);
}
addEventListener('pagehide', wrapUp);
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); else closed = false; });

// test hook
export const _metrics = { get lastCrumb() { return lastCrumb; }, perf, get queue() { return queue; }, get enabled() { return enabled; }, get blocked() { return blocked; }, get id() { return id; }, session, kind, payload: () => JSON.parse(payload(queue)) };
