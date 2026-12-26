// A lighter match for phones that can't keep up (Pat 2026-12-26). On Android phones under 15 frames a second 9 in 10 matches ended in
// a quit; above 30 it was 13%. Their processor is the limit, not the graphics chip: every rival is a truck to simulate, a mind to run and
// a gun making smoke and scrap, so three rivals instead of five is about a quarter off every frame.
// Judged by what the phone really does, never by its name: two slow stretches in a row (SPAN seconds each), with the picture already as
// cheap as it gets. Seen during the fly-over, the extra rivals are gone before the 3-2-1; seen later, an extra one stays wrecked the next time
// it's wrecked. The phone is remembered (localStorage, on this device only), so its next matches are built light, until one runs well.
// Only where the game chose the number of rivals (Play now, stories): a number picked in Battle Settings stays.
// ?light = always, on any device; ?nolight = never.
import { PHONE } from './lowmem.js';

export const LIGHT_RIVALS = 3;
const KEY = 'sloppy.slow', SPAN = 2.5, FLY_FPS = 16, PLAY_FPS = 20, WELL_FPS = 45; // the fly-over looks at the whole lot at once, so it's always slower than the driving
const q = location.search, force = /[?&]light\b/.test(q), able = force || (PHONE && !/[?&]nolight\b/.test(q));
const remember = on => { try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) { /* private mode */ } };
const known = () => { try { return !!localStorage.getItem(KEY); } catch (e) { return false; } };

export const light = {
  on: false, from: null, // from: 'start' (built light), 'fly' or 'play' (found out during the match), for the play stats
  age: 0, t: 0, n: 0, slow: 0, playT: 0, playN: 0,
  /** A match is about to be built. True = build it light. */
  begin(solo) {
    this.on = able && solo && (force || known()); this.from = this.on ? 'start' : null; this.solo = solo;
    this.age = this.t = this.n = this.slow = this.playT = this.playN = 0; return this.on;
  },
  /** Every drawn frame of a match. phase: 'fly', 'count' or 'play'; spent: the picture can't get any cheaper. True once, on the frame it turns light. */
  tick(dt, phase, spent) {
    if (!able || !this.solo || document.hidden || dt > 1) return false; // over a second: a tab switch or a load, not a frame
    if ((this.age += dt) < 1.5) return false; // first use of every shader and texture
    if (phase === 'play') { this.playT += dt; this.playN++; }
    if (this.on) return false;
    this.t += dt; this.n++; if (this.t < SPAN) return false;
    const fps = this.n / this.t; this.t = this.n = 0;
    this.slow = fps < (phase === 'fly' ? FLY_FPS : PLAY_FPS) && spent ? this.slow + 1 : 0; if (this.slow < 2) return false;
    this.on = true; this.from = phase === 'fly' ? 'fly' : 'play'; remember(true); return true;
  },
  /** The match is over: a light one that ran well gives the phone its full matches back. */
  finish() { if (this.on && this.from === 'start' && !force && this.playT > 20 && this.playN / this.playT >= WELL_FPS) remember(false); this.playT = this.playN = 0; },
};
