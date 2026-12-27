// Controller-first input. Xbox/PlayStation pads via the browser Gamepad API (standard mapping), keyboard as backup.
//   RT gas · LT brake/reverse · left stick steer · right stick camera · RB weapon 1 · LB weapon 2
//   Y signature · A handbrake · X flip over · B (or click the left stick) boost · Start pause · D-pad/stick + A/B in menus
//   D-pad up horn · D-pad right cab view / chase view
import { sw2 } from './switch2.js';
import { touch } from './touch.js';
// Pads, if the page is allowed them. Some embeds (the claude.ai artifact frame) block the Gamepad API by permissions
// policy and getGamepads() throws a SecurityError on every call: that threw out of each frame (over a thousand console
// errors a minute, and the rest of the frame skipped). Ask once; if it's refused, stop asking.
let padsBlocked = false;
function rawPads() {
  if (padsBlocked || !navigator.getGamepads) return [];
  try { return [...navigator.getGamepads()].filter(Boolean); } catch (e) { padsBlocked = true; console.warn('Controllers are blocked on this page:', e.message); return []; }
}
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const keys = {};
let keyAt = 0, padAt = 0, blind = false; // when a key / a pad was last used; keys that arrive although the page says it has no focus
addEventListener('keydown', e => { keys[e.code] = true; keyAt = performance.now(); if (!document.hasFocus()) blind = true; if (['Tab', 'Slash', 'Quote', 'Backslash'].includes(e.code)) e.preventDefault(); if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && e.target === document.body) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let padName = '', prevBtn = [], lastPad = null;
addEventListener('gamepadconnected', e => { padName = e.gamepad.id; padAt = performance.now(); });
addEventListener('gamepaddisconnected', () => { padName = ''; });
const dz = (v, d = .15) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
/** Steering off a stick: gentle near the middle for lining up a shot, still full lock at the rim. */
export const easeSteer = x => x * (.6 + .4 * Math.abs(x));

// Split screen (2 to 4 players): who drives with what.
//   a pad for everyone: player N gets pad N, and player 1 has the keyboard too
//   one pad short: player 1 takes the whole keyboard, everyone else a pad
//   two or more short: player 1 WASD + Space/E/F/R/LShift/Tab, player 2 arrows + , . / and RShift, the rest pads
//   (anyone still without a controller sits idle until one is plugged in)
const nin = q => /nintendo|057e|pro controller|joy-con|switch/i.test(q?.id || '');
// Once a Switch 2 Pro Controller is awake (woken by our Connect button earlier, or by Steam), Chrome on a Mac also lists it
// as a plain HID gamepad with no "standard" mapping: its buttons come in report-bit order, so ZR is button 5 and ZL
// button 13, not 7 and 6, and the sticks report up as positive. That left gas and brake dead and up/down flipped
// whenever the game read that raw view instead of switch2.js. Reorder it into standard positions (SDL's mapping,
// gamecontrollerdb "Nintendo Switch 2 Pro Controller", Mac OS X).
const SW2_RAW = [0, 1, 2, 3, 12, 4, 13, 5, 14, 6, 15, 7, 11, 8, 10, 9, 16];
const isSw2 = q => /057e.*2069|2069.*057e/i.test(q?.id || '');
const rawCache = new Map();
function standardise(q) {
  if (!isSw2(q) || q.mapping === 'standard' || q.buttons.length < 17) return q;
  let o = rawCache.get(q.index); if (!o) rawCache.set(q.index, o = { buttons: SW2_RAW.map(() => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0] });
  SW2_RAW.forEach((r, i) => { const b = q.buttons[r], d = o.buttons[i]; d.pressed = !!b?.pressed; d.touched = !!(b?.touched ?? b?.pressed); d.value = b?.value || (d.pressed ? 1 : 0); });
  const a = q.axes; o.axes[0] = a[0] || 0; o.axes[1] = -(a[1] || 0); o.axes[2] = a[2] || 0; o.axes[3] = -(a[3] || 0);
  return Object.assign(o, { id: q.id, index: q.index, mapping: 'standard', connected: q.connected, timestamp: q.timestamp, vibrationActuator: q.vibrationActuator || null, raw: true });
}
const KB_ALL = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], brake: ['ShiftLeft', 'ShiftRight'], fire1: ['Space', 'KeyJ'], fire2: ['KeyE', 'KeyK'], special: ['KeyF', 'KeyL'], flip: ['KeyR'], report: ['Tab'], boost: ['KeyQ', 'KeyI'], honk: ['KeyH'], view: ['KeyV'], note: ['KeyN'] };
const KB_P1 = { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], brake: ['ShiftLeft'], fire1: ['Space'], fire2: ['KeyE'], special: ['KeyF'], flip: ['KeyR'], report: ['Tab'], boost: ['KeyQ'], honk: ['KeyH'], view: ['KeyV'], note: ['KeyN'] };
const KB_P2 = { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], brake: ['ShiftRight'], fire1: ['Comma'], fire2: ['Period'], special: ['Slash'], flip: ['Quote'], report: ['Backslash'], boost: ['Enter'], honk: ['Numpad0'], view: ['Semicolon'] };
function drive(p, kb) {
  const btn = i => !!p?.buttons[i]?.pressed, val = i => p?.buttons[i]?.value || 0;
  const k = a => !!kb && (kb[a] || []).some(c => keys[c]);
  // Nintendo pads (Pat's layout): ZR gas, ZL brake, A boost, X weapon 1, Y weapon 2, B special, L handbrake, R flip over
  const N = nin(p);
  // a held key beats the pad instead of adding to it: some wheels, pedals and adapters rest at full brake or full lock,
  // which cancelled W out exactly and left the truck standing there
  const gas = (k('up') ? 1 : 0) - (k('down') ? 1 : 0), turn = (k('left') ? 1 : 0) - (k('right') ? 1 : 0);
  return {
    throttle: gas || Math.max(-1, Math.min(1, val(B.RT) - val(B.LT))),
    steer: turn || -easeSteer(dz(p?.axes[0] || 0)),
    camX: dz(p?.axes[2] || 0, .2), camY: dz(p?.axes[3] || 0, .2),
    brake: btn(N ? B.LB : B.A) || k('brake'),
    fire1: btn(N ? B.Y : B.RB) || k('fire1'),
    fire2: btn(N ? B.X : B.LB) || k('fire2'),
    special: btn(N ? B.A : B.Y) || k('special'),
    flip: btn(N ? B.RB : B.X) || k('flip'),
    boost: btn(B.B) || btn(B.LS) || k('boost'),
    honk: btn(B.UP) || k('honk'),
    view: btn(B.RIGHT) || k('view'), // cab view / chase view
    report: btn(B.BACK) || k('report'), // held: show the damage report
    note: btn(B.DOWN) || k('note'), // a note for Claude (notes.js)
  };
}
let prevAll = [], activePad = null, padSum = [];
// Menu directions repeat while held: one step, a pause, then a steady run
const REPEAT = { first: 380, next: 140 };
const held = { dir: '', at: 0, wait: false };
// pedals, wheels and adapters can list an axis that rests at one end, which would scroll every menu for ever: an axis only
// moves menus once it has been seen near its middle
const rested = new Map();
function menuAxis(q, i) { const v = q.axes[i] || 0, k = `${q.index}:${q.id}:${i}`; if (Math.abs(v) < .3) rested.set(k, true); return rested.has(k) ? v : 0; }

export const input = {
  // a finger on the screen after the pad was last touched: they're driving by touch. (Some phones list a fingerprint reader as a
  // game controller, and that alone used to take the on-screen controls away.)
  get padName() { return touch.at > padAt ? '' : padName || (sw2.live ? sw2.pad.id : ''); },
  /** Can this player's keys reach the game? No when the page around it (or another window) has the keyboard and no pad is in use. */
  get hears() { if (document.hasFocus()) { blind = false; return true; } return blind || touch.on || padAt > keyAt; },
  get usingPad() { return !!lastPad; },
  players: 1,   // set by the game for split-screen matches (2 to 4)
  get split() { return this.players > 1; }, set split(v) { this.players = v ? Math.max(2, this.players) : 1; },
  ps: [],       // every player's controls, read in the same poll (ps[0] is the same object poll() returns)
  get p2() { return this.ps[1] || null; },
  // the Switch 2 Pro Controller over USB-C comes from switch2.js; while it's live, hide the browser's raw view of the same pad
  get pads() { const n = rawPads(); return sw2.live ? [sw2.pad, ...n.filter(q => !isSw2(q))] : n.map(standardise); },
  /** A new screen is up: a stick or d-pad still held from the last one (steering, say) counts for nothing until it's let go. */
  settle() { held.wait = true; },
  // read once per frame
  poll() {
    const pads = this.pads;
    const n = this.players, seat = [{ pad: pads[0] || null, kb: KB_ALL }];
    if (n > 1) {
      const short = Math.max(0, n - pads.length);
      seat[0] = short === 0 ? { pad: pads[0], kb: KB_ALL } : short === 1 ? { pad: null, kb: KB_ALL } : { pad: null, kb: KB_P1 };
      let next = short === 0 ? 1 : 0;
      for (let i = 1; i < n; i++) seat[i] = i === 1 && short >= 2 ? { pad: null, kb: KB_P2 } : { pad: pads[next++] || null, kb: null };
    }
    pads.forEach((q, i) => { let s = 0; for (const b of q.buttons) s += b.value || +b.pressed; for (const a of q.axes) s += a; if (Math.abs(s - (padSum[i] ?? s)) > .2) padAt = performance.now(); if (padSum[i] == null || Math.abs(s - padSum[i]) > .2) padSum[i] = s; }); padSum.length = pads.length; // moved, not just resting off centre
    this.seats = seat; lastPad = seat.find(s => s.pad)?.pad || null;
    this.devs = seat.map(s => s.pad ? s.pad.id : s.kb === KB_P2 ? 'kb2' : s.kb ? 'kb' : 'none'); // what each player is holding, for the button labels
    this.ps = seat.map(s => drive(s.pad, s.kb));
    // one player: every pad drives, so a second listed device (a dongle, a raw duplicate) can't leave the real one dead
    if (n === 1) for (const q of pads) if (q.buttons.some(b => b.pressed) || q.axes.some(v => Math.abs(v) > .4)) { activePad = q; break; }
    if (n === 1) for (const q of pads.slice(1)) { const o = this.ps[0], e = drive(q, null); for (const k in o) o[k] = typeof o[k] === 'number' ? (Math.abs(e[k]) > Math.abs(o[k]) ? e[k] : o[k]) : o[k] || e[k]; }
    const out = this.ps[0];
    const T = touch.read(); out.tap = touch.tap; // the on-screen kit (phones) adds to player one
    if (T) { out.steer = Math.max(-1, Math.min(1, out.steer + easeSteer(T.steer))); out.throttle = Math.max(-1, Math.min(1, out.throttle + T.throttle)); for (const k of ['fire1', 'fire2', 'special', 'boost', 'brake', 'flip']) out[k] = out[k] || T[k]; }
    // menu edges: true only on the frame a button goes down, on any pad
    const p = pads[0] || null;
    const edge = i => pads.some((q, n) => q.buttons[i]?.pressed && !prevAll[n]?.[i]);
    // Nintendo pads confirm with A (the right face button, index 1) and back out with B (the bottom one, index 0)
    const edgeFor = (i, j) => pads.some((q, n) => { const k = nin(q) ? j : i; return q.buttons[k]?.pressed && !prevAll[n]?.[k]; });
    const far = i => pads.reduce((a, q) => { const v = menuAxis(q, i); return Math.abs(v) > Math.abs(a) ? v : a; }, 0), on = i => pads.some(q => q.buttons[i]?.pressed);
    const ax = far(0), ay = far(1), now = performance.now(), slack = held.dir ? .4 : .6; // a held stick may sag a little before it counts as let go
    const x = on(B.LEFT) ? -1 : on(B.RIGHT) ? 1 : 0, y = on(B.UP) ? -1 : on(B.DOWN) ? 1 : 0;
    const dir = y ? (y < 0 ? 'up' : 'down') : x ? (x < 0 ? 'left' : 'right') : Math.max(Math.abs(ax), Math.abs(ay)) < slack ? '' : Math.abs(ay) >= Math.abs(ax) ? (ay < 0 ? 'up' : 'down') : ax < 0 ? 'left' : 'right';
    let step = '';
    if (!dir) { held.dir = ''; held.wait = false; } else if (held.wait) held.dir = dir;
    else if (dir !== held.dir) { step = held.dir = dir; held.at = now + REPEAT.first; } else if (now >= held.at) { step = dir; held.at = now + REPEAT.next; }
    out.nav = { left: step === 'left', right: step === 'right', up: step === 'up', down: step === 'down', ok: edgeFor(B.A, B.B), back: edgeFor(B.B, B.A), start: edge(B.START), select: edge(B.BACK), y: edge(B.Y) };
    prevAll = pads.map(q => q.buttons.map(b => b.pressed)); prevBtn = p ? p.buttons.map(b => b.pressed) : [];
    return out;
  },
  // the pad player k is holding, for rumble (rumble.js). One player: every pad drives, so it's the one last touched
  padFor(k) { return k === 0 && this.players === 1 ? (this.pads.includes(activePad) ? activePad : this.seats?.[0]?.pad || null) : this.seats?.[k]?.pad || null; },
};
