// First-match coach (a streamer, 2026-12-20: "I'm lost. I don't understand my weapons... you need a tutorial").
// One tip at a time on a card under the clock, each about the thing you're doing right now: your two weapons and
// their buttons, the brackets on whoever you're aimed at, how ramming works, your special, where ammo comes from.
// A tip goes away when you do it (or after a few seconds); after you've done it in two matches it never comes back.
// Saved in 'sloppy.coach' (cloudsave SAVE_KEYS). Settings → Tips: Off hides them; ?notips too.
import { persist } from './cloudsave.js';

const KEY = 'sloppy.coach';
// how each weapon wants to be used, in a few words
const HOW = {
  fry: 'Hold it down and hose them.', rocket: 'They steer themselves at whoever is ahead of you.', mine: 'It drops out the back: let them chase you over it.',
  mortar: 'It lobs high: good over walls, bad up close.', meatball: 'Heavy and bouncy: aim straight at them.', harpoon: 'Hooks a truck and drags it along behind you.',
  shotgun: 'Brutal up close, useless far away.', flame: 'Hold it. Short range: get right on their bumper.', freeze: 'Hold the beam on them to freeze them in place.',
  waffle: 'Throw them flat. They bounce off walls.', popper: 'It bounces twice, then bursts into fire.',
  melt: 'It opens up as it flies: a near miss still wraps them, and cheese slows them down.', soup: 'Lob it. The puddle keeps scalding whoever sits in it.', press: 'Get right on their bumper, then snap it shut.',
  soda: 'Hoses whatever is in front of you across the lot.', saw: 'Hold it and drive into them.', ram: 'Tap to lunge forward. The spikes make your rams hurt.',
};
const how = (L, i) => HOW[L.slots[i]?.w.id] || '';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
let mem = load();
const save = () => persist(KEY, JSON.stringify(mem));
export function resetCoach() { mem = {}; save(); }

// each: when it may show (after `at` s of play, and `when`), what it says, when it counts as done
const TIPS = [
  { id: 'fire1', at: 1.5, say: (c) => `Fire your <b>${c.w(0)}</b> with ${c.G('fire1')}. ${c.how(0)}`, done: c => c.fired(0), hold: 3.5 },
  { id: 'fire2', at: 3, when: c => c.slots > 1, say: c => `Second weapon: <b>${c.w(1)}</b> on ${c.G('fire2')}. ${c.how(1)}`, done: c => c.fired(1), hold: 3.5 },
  { id: 'aim', at: 4, when: c => c.aim, say: () => `<b>Yellow brackets</b> = a rival in your sights. They turn red when you land hits.`, done: c => c.landed, min: 3 },
  { id: 'ram', at: 16, say: c => `<b>Ram nose-first, at speed.</b> Whoever brings the speed takes the least damage. ${c.G('boost')} boosts you into them.`, done: c => c.rammed, min: 4 },
  { id: 'sig', at: 24, when: c => c.sigReady, say: c => `<b>${c.sig}</b> is your special. ${c.G('sig')} fires it, then it recharges.`, done: c => c.sigUsed },
  { id: 'ammo', at: 6, when: c => c.empty >= 0, say: c => `Out of <b>${c.w(c.empty)}</b>? Drive through the glowing crates for more.`, done: () => false, min: 5 },
];

// Before any of those: how to drive. A first visit lands in a match without passing a menu, and nothing on the screen said which
// keys move the truck (a player, 2026-12-26: "I couldnt move in the first 15 seconds"). Up from the 3-2-1 until they've driven, in
// their first two matches; later on only when the truck has stood still for five seconds.
const DRIVE = {
  kb: () => '<b>Drive</b> with <span class="glyph k">W</span><span class="glyph k">A</span><span class="glyph k">S</span><span class="glyph k">D</span> or the <b>arrow keys</b>.',
  touch: () => '<b>Drive</b> with your left thumb: touch the left side and push up.',
  pad: G => `<b>Drive</b> with ${G('gas')}, brake with ${G('brake')}, steer with ${G('steer')}.`,
};

export class Coach {
  constructor(on) { this.on = on && !/[?&]notips\b/.test(location.search); this.cur = null; this.shownT = 0; this.seen = new Set(); this.done = new Set(); this.play = 0; this.gasT = this.idleT = 0; this.drove = false; }
  // ctx: { t (truck), L (loadout), char, aim, G (glyph html), time }
  tick(dt, x) {
    if (!this.on) return '';
    if (!this.drove) {
      this.gasT += Math.abs(x.gas) > .3 && !x.hold ? dt : 0; this.idleT += x.hold ? 0 : dt;
      const known = (mem.drive || 0) >= 2 || (mem.fire1 || 0) >= 2, up = !known || this.idleT > 5;
      if (this.gasT > .6 && Math.abs(x.t.speed()) > 3) { this.drove = true; if (up) { mem.drive = (mem.drive || 0) + 1; save(); this.endT = this.play; } }
      else if (up) return this.html({ say: () => (DRIVE[x.kind] || DRIVE.pad)(x.G) });
    }
    if (x.hold) return '';
    this.play += dt;
    const { t, L } = x, slots = L.slots.length;
    const c = {
      G: x.G, slots, sig: x.char.sig.name, aim: !!x.aim, landed: !!x.aim?.hit,
      w: i => L.slots[i]?.w.name || '', how: i => how(L, i), fired: i => !!L.slots[i] && (L.slots[i].on || x.time - (L.slots[i].firedT ?? -9) < .3),
      rammed: (t.ramShare ?? 0) > .6 && t.time - (t.hitAtT ?? -9) < .3, sigReady: L.sigCd <= 0 && !L.noSig, sigUsed: L.sigCd > 0,
      empty: L.slots.findIndex(s => s.ammo < (s.w.cost || 1)),
    };
    if (x.ramOnly) c.slots = 0;
    // finish the tip on screen when its thing gets done (or it has had its time)
    if (this.cur) {
      const tip = this.cur, up = this.play - this.shownT;
      if (tip.done(c)) this.did = true;
      if (this.did && up > (tip.hold || 0)) { this.finish(tip, true); return ''; } // a weapon tip stays up long enough to read its how-to
      if (up > (tip.min ? tip.min + 3 : 8)) { this.finish(tip, false); return ''; }
      return this.html(tip, c, up);
    }
    // a gap between tips so they don't read as one long lecture
    if (this.play - (this.endT ?? -9) < 2.5) return '';
    for (const tip of TIPS) {
      if (this.seen.has(tip.id) || (mem[tip.id] || 0) >= 2 || this.play < tip.at) continue;
      if (x.ramOnly && tip.id !== 'ram') continue;
      if (tip.when && !tip.when(c)) continue;
      if (tip.done(c)) { this.seen.add(tip.id); continue; } // already doing it: no need to say so
      this.cur = tip; this.did = false; this.shownT = this.play; this.seen.add(tip.id); return this.html(tip, c, 0);
    }
    return '';
  }
  html(tip, c, up) { return `<div class="coach in"><span class="tag">TIP</span><span>${tip.say(c)}</span></div>`; }
  finish(tip, did) { this.cur = null; this.endT = this.play; if (did) { mem[tip.id] = (mem[tip.id] || 0) + 1; save(); } else if (tip.id === 'ram' || tip.id === 'aim' || tip.id === 'ammo') { mem[tip.id] = (mem[tip.id] || 0) + .5; save(); } }
}
