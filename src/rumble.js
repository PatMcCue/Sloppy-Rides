// Controller rumble. Everything that should shake a pad goes through here, so a crash, a rocket and a boost don't
// fight over the motors: each player has a list of short hits (each fades out over its length) plus whatever is
// "held" this frame (boost hum, axle grinding on the road, the flame grill), and once a frame the strongest of each
// motor goes to that player's pad.
//   strong = the big low motor (thuds, crashes), weak = the small fast one (buzz, grit, gunfire)
// Standard pads use the Gamepad API's vibrationActuator; the Switch 2 Pro Controller (switch2.js) gets HID rumble
// reports. Where neither is allowed (the claude.ai frame blocks pads, Safari has no rumble) it does nothing, quietly.
import { input } from './input.js';
import { sw2 } from './switch2.js';

export const SW2_RUMBLE = !/[?&]nosw2rumble\b/.test(location.search);
const P = () => ({ hits: [], hs: 0, hw: 0, sent: { s: 0, w: 0, at: -1e9 }, pad: null });
export const rumble = {
  level: 1,          // the Rumble setting: 1 on, .5 light, 0 off
  live: false,       // set by app.js while a match is running and not paused; otherwise every pad goes still
  ps: [P(), P(), P(), P()],

  // a hit: both motors jump to (s, w) and fade to nothing over ms. curve > 1 fades faster at the start (a thump),
  // < 1 holds then drops (a long shudder)
  hit(k, s, w = s * .6, ms = 150, curve = 1.6, delay = 0) {
    const p = this.ps[k < 0 ? 0 : k]; if (!p || this.level <= 0 || (s < .02 && w < .02)) return;
    if (p.hits.length > 12) p.hits.shift();
    p.hits.push({ s: Math.min(1, s), w: Math.min(1, w), t0: performance.now() + delay, ms: Math.max(30, ms), curve });
  },
  // a steady buzz for this frame only (call it every frame it should last)
  hold(k, s, w) { const p = this.ps[k]; if (!p) return; p.hs = Math.max(p.hs, s); p.hw = Math.max(p.hw, w); },

  // once a frame, after the game update
  tick() {
    const now = performance.now(), on = (this.live || now < this.testUntil) && this.level > 0;
    this.ps.forEach((p, k) => {
      let s = 0, w = 0;
      if (on) {
        s = p.hs; w = p.hw;
        p.hits = p.hits.filter(h => {
          const u = (now - h.t0) / h.ms; if (u >= 1) return false; if (u < 0) return true; // not yet
          const f = Math.pow(1 - u, h.curve); s = Math.max(s, h.s * f); w = Math.max(w, h.w * f); return true;
        });
        s = Math.min(1, s * this.level); w = Math.min(1, w * this.level);
      } else p.hits.length = 0;
      p.hs = p.hw = 0;
      const pad = on ? input.padFor(k) : p.pad;
      // the same pad can come back as a new object (Chrome hands out fresh snapshots): that's not a change of pad
      if (pad !== p.pad && !(pad && p.pad && pad.index === p.pad.index && pad.id === p.pad.id)) { send(p.pad, 0, 0, p); p.pad = pad; p.sent.s = p.sent.w = 0; }
      p.pad = pad;
      send(pad, s, w, p);
    });
  },
  // a taste of the new setting, from the settings menu (outside a match nothing else gets through)
  testUntil: 0,
  test() { this.testUntil = performance.now() + 400; this.hit(0, .6, .6, 350, 1.2); },
  // everything off now (pause, menus, leaving the page)
  stop() { this.live = false; this.ps.forEach(p => { p.hits.length = 0; send(p.pad, 0, 0, p); p.sent.s = p.sent.w = 0; }); },
};

// to one pad, only when it changes (the Gamepad API restarts the motors on each call) or to keep a long buzz going
function send(pad, s, w, p) {
  if (!pad) return;
  s = s < .03 ? 0 : s; w = w < .03 ? 0 : w;
  const o = p.sent, now = performance.now();
  // Switch 2 Pro (?nosw2rumble turns it off). Once on Pat's pad (2026-12-19) gas and brake died mid-match with rumble
  // on; earlier matches were fine. switch2.js now re-wakes a pad that goes quiet, and F9 shows what it sends.
  if (pad === sw2.pad) { if (SW2_RUMBLE) { sw2.rumble(s, w); o.s = s; o.w = w; } return; }
  const a = pad.vibrationActuator; if (!a) return;
  const off = !s && !w;
  if (off && !o.s && !o.w) return;
  if (!off && Math.abs(s - o.s) < .06 && Math.abs(w - o.w) < .06 && now - o.at < 70) return;
  o.s = s; o.w = w; o.at = now;
  try {
    const r = off ? (a.reset ? a.reset() : a.playEffect('dual-rumble', { duration: 0, strongMagnitude: 0, weakMagnitude: 0 }))
      : a.playEffect('dual-rumble', { duration: 120, strongMagnitude: s, weakMagnitude: w });
    r?.catch?.(() => {}); // 'preempted' when the next call replaces this one: expected
  } catch (e) { /* this pad has no rumble */ }
}

addEventListener('visibilitychange', () => { if (document.hidden) rumble.stop(); });
addEventListener('pagehide', () => rumble.stop());
