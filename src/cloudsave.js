// Cloud save on CrazyGames: their SDK's data module keeps our saves in the player's CrazyGames account (synced across
// devices; guests get the SDK's own browser save, and signing in carries a guest's data over). Only the CrazyGames
// build (npm run build:crazygames) loads the SDK; itch, the Claude page and the offline file keep plain localStorage.
// The game still reads every save synchronously from localStorage: at boot the cloud copy is pulled into
// localStorage before app.js runs, and every write goes to both (persist).
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
export const SAVE_KEYS = ['sloppy.progress', 'fryhard.settings', 'fryhard.battle', 'fryhard.champs', 'sloppy.coach', 'sloppy.visited', 'sloppy.story', 'sloppy.stamps', 'sloppy.flown'];
const MIGRATED = 'sloppy.cgMigrated'; // set in the cloud once this player's older browser saves were copied up
export const cloud = { on: false, sdk: false, env: 'none', error: '', playing: false, country: null };
let data = null, game = null;
const changed = [];
export const onCloudChange = fn => changed.push(fn);

const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };

// every save in the game goes through here: the browser always, the CrazyGames account when it's live
export function persist(key, value) {
  ls.set(key, value);
  if (!cloud.on) return;
  try { value == null ? data.removeItem(key) : data.setItem(key, value); } catch (e) { cloud.error = e?.code || String(e); }
}

// First run with the SDK: copy whatever this browser already saved (the pre-SDK build) into the cloud save, once.
// After that the cloud copy is the truth and overwrites the browser's, so signing in or out shows that account's saves.
function sync() {
  if (!data.getItem(MIGRATED)) {
    for (const k of SAVE_KEYS) { const v = ls.get(k); if (v != null && data.getItem(k) == null) data.setItem(k, v); }
    data.setItem(MIGRATED, '1');
  }
  for (const k of SAVE_KEYS) ls.set(k, data.getItem(k));
}

const loadScript = () => new Promise((ok, no) => {
  if (window.CrazyGames?.SDK) return ok();
  const s = document.createElement('script'); s.src = SDK_URL; s.onload = ok; s.onerror = () => no(new Error('sdk script'));
  document.head.appendChild(s);
});
const timeout = ms => new Promise((_, no) => setTimeout(() => no(new Error('sdk init timeout')), ms));

export async function initCloud() {
  if (import.meta.env.MODE !== 'crazygames') return cloud;
  try {
    await Promise.race([loadScript(), timeout(6000)]);
    const SDK = window.CrazyGames.SDK;
    await Promise.race([SDK.init(), timeout(9000)]); // off CrazyGames the SDK gives up after ~7 s and turns 'disabled'
    cloud.env = SDK.environment;
    if (cloud.env !== 'crazygames' && cloud.env !== 'local') return cloud;
    game = SDK.game; cloud.sdk = true;
    if (cloud.env === 'crazygames') try { cloud.country = SDK.user.systemInfo?.countryCode || null; } catch (e) { /* no user module */ } // 'local' makes one up
    sdkCall('loadingStart'); // the menus' boot (fonts, showroom) is still to come: app.js calls cgLoaded() at the title
    data = SDK.data;
    sync(); // throws dataModuleDisabled if "Progress Save" isn't ticked on the CrazyGames submission
    cloud.on = true;
    // signing in or out mid-visit swaps the save under us: pull it again and let the game reload its progress
    try { SDK.user.addAuthListener(() => { try { sync(); } catch (e) { cloud.error = e?.code || String(e); } for (const f of changed) f(); }); } catch (e) { /* no user module */ }
  } catch (e) { cloud.on = false; cloud.error = e?.code || e?.message || String(e); }
  return cloud;
}

// CrazyGames' game events (no ads involved): loading done at the title screen, gameplay start/stop around live play
// (menus, pause, results count as breaks), happy time when a player wins. Every call is a no-op off the CrazyGames build.
function sdkCall(f) { if (!cloud.sdk) return; try { game[f](); } catch (e) { cloud.error = e?.code || String(e); } }
export const cgLoaded = () => sdkCall('loadingStop');
export function cgPlaying(on) { if (on === cloud.playing || !cloud.sdk) return; cloud.playing = on; sdkCall(on ? 'gameplayStart' : 'gameplayStop'); }
export const cgHappy = () => sdkCall('happytime');
