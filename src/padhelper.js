// pad.html: the controller helper window. Game frames on portals may not use USB or Bluetooth, but a top-level window on
// the same site may. This page connects the Switch 2 Pro Controller with switch2.js and posts its state to the game
// window that opened it (every input report: event-driven, so it keeps flowing while this window sits behind the game,
// where Chrome slows timers to once a second). Rumble comes back the other way.
import { sw2 } from './switch2.js';
sw2.helperPage = true; window.__pad = sw2; // test hook
const $ = id => document.getElementById(id), status = $('status');
const game = window.opener;
const post = m => { try { game?.postMessage({ sloppyPad: m }, '*'); } catch (e) { /* the game went away */ } };
let shown = '';
const say = (t, warn) => { if (t === shown) return; shown = t; status.textContent = t; status.className = warn ? 'warn' : ''; post({ status: t }); };
if (!game) say('Open this from the game (Controls, or the controller note on the title screen).', true);

// each decoded report goes straight to the game, packed: 17 buttons as bits, 4 axes
const decode = sw2._decode.bind(sw2);
let lastRumble = 0;
sw2._decode = (pad, b) => {
  decode(pad, b);
  let bits = 0; pad.buttons.forEach((x, i) => { if (x.pressed) bits |= 1 << i; });
  post({ b: bits, a: pad.axes.slice() });
  // rumble rides on input reports too (the 12 ms timer is throttled while this window is hidden)
  const r = sw2._rum, now = performance.now();
  if ((r.lo || r.hi) && now - lastRumble > 10) { lastRumble = now; sw2._rumbleSend(); }
};
addEventListener('message', e => { if (e.source === game && e.data?.sloppyRumble) sw2.rumble(...e.data.sloppyRumble); });

$('usb').onclick = () => { say('Connecting…'); sw2.connect().finally(() => say(sw2.status, !/Connected|Woken|Linked/.test(sw2.status))); };
$('bt').onclick = () => { say('Looking for the controller…'); sw2.connectBle().finally(() => say(sw2.status, !/Connected|Linked/.test(sw2.status))); };
if (new URLSearchParams(location.search).get('via') === 'bt') { $('bt').className = ''; $('usb').className = 'alt'; }
// status lines that change on their own (plugged in, woken, lost)
setInterval(() => { if (sw2.status) say(sw2.live ? (sw2.status.replace(/ Press a button\.?/, '') + ' You can go back to the game.') : sw2.status, !sw2.live && /lost|fail|Could not|blocked/i.test(sw2.status)); if (game?.closed) say('The game window closed. You can close this one.', true); }, 300);
