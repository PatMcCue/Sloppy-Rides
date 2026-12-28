// What's on each page of the Loyalty Card (Pat 2026-12-26: "make them look like achievement screens too"). Every page is a list of
// groups, { title, note, n, of, cards }, and card.js draws them all alike. Things not earned yet are silhouettes with how to get them.
import { STAMPS, stampsOf, hasStamp, iconSVG, draw } from './stamps.js';
import { STORIES, storyAt, storyOpen, PRIZES } from './story.js';
import { portraitURL, silhouetteURL } from './portraits.js';
import { weaponById } from './weapons.js';
import * as PG from './progress.js';
import { lang, tr } from './i18n.js';

const { line, P, cut, C, dot, R, bar } = draw;
// ---------- weapon pictures: same rules as the stamps' (details of class d vanish in the silhouette) ----------
const WPN = {
  fry: P('M14 30h36l-5 30H19z') + bar('M20 28V10M27 28V5M34 28V8M41 28V4M46 28V14', 5) + cut('M20 38h24l-1 7H21z'),
  rocket: P('M32 3q12 12 12 26v14H20V29Q20 15 32 3z') + P('M20 30L9 46v8l11-7zM44 30l11 16v8l-11-7z') + P('M25 46h14l-7 16z') + dot(32, 25, 5) + line('M22 38h20'),
  mine: P('M8 26h40v14q0 12-12 12H20Q8 52 8 40z') + bar('M48 32h14', 6) + C(20, 16, 4) + C(31, 10, 5) + C(40, 18, 3.5) + line('M14 34q7-5 14 0t14 0', 3.5),
  mortar: P('M15 32h34l-4 29H19z') + C(20, 27, 8) + C(32, 22, 10) + C(45, 27, 8) + C(12, 9, 5) + C(48, 7, 6) + C(32, 6, 3.5) + line('M24 38l2 19M32 38v19M40 38l-2 19', 3.5),
  meatball: C(32, 36, 22) + bar('M10 14q8-8 14 0t14 0 14 0', 4) + dot(24, 30, 3) + dot(38, 27, 2.5) + dot(33, 41, 3.5) + dot(44, 40, 2.5) + dot(21, 43, 2.5),
  harpoon: bar('M6 58L26 38', 5) + `<path d="M24 40L46 18" fill="none" stroke="currentColor" stroke-width="17" stroke-linecap="round"/>` + P('M50 2l12 0 0 12z') + bar('M46 18L58 6', 4) + line('M26 30q6 2 4 8M34 22q6 2 4 8M42 14q6 2 4 8', 3),
  waffle: C(35, 32, 24) + bar('M2 22h8M1 32h7M2 42h8', 3.5) + line('M27 11v42M35 9v46M43 11v42M14 24h42M12 32h46M14 40h42', 2.5),
  popper: P('M24 16q20-6 28 12 6 18-14 32-6 2-4-4 6-14-6-20Q10 32 24 16z') + bar('M27 15Q24 6 14 6', 5) + line('M34 22q12 2 10 18', 3) + P('M10 40l4 6 7 1-5 5 1 7-7-3-6 3 1-7-5-5 7-1z'),
  shotgun: bar('M4 46L26 34', 9) + P('M26 27l11 13-6 4-9-12z') + bar('M42 27l12-9M44 33l16-3M42 39l14 6M36 20l6-12', 5) + C(57, 15, 3) + C(43, 5, 3) + line('M8 44l14-8', 2.5),
  flame: P('M32 2q18 16 18 34a18 18 0 0 1-36 0q0-9 7-16 1 8 6 9 1-15 5-27z') + bar('M12 60h40', 5) + cut('M32 30q9 8 8 15a8 8 0 0 1-16 0q0-4 3-7 1 4 3 4 0-7 2-12z'),
  freeze: bar('M32 4v56M8 18l48 28M56 18L8 46', 5) + bar('M24 8l8 7 8-7M24 56l8-7 8 7M6 28l10-3-2-11M58 28l-10-3 2-11M6 36l10 3-2 11M58 36l-10 3 2 11', 3.5),
  soda: P('M20 28h24v30a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z') + P('M26 20h12l5 9H21z') + bar('M32 18V4M27 16Q24 6 14 8M37 16Q40 6 50 8', 4) + C(10, 16, 3) + C(54, 16, 3) + cut('M20 38h24v11H20z'),
  melt: P('M2 14h20q5 0 5 6v28H7V24q-5-2-5-10z') + P('M62 14H42q-5 0-5 6v28h20V24q5-2 5-10z') + bar('M25 27h14M25 35q7 9 14 0', 4.5) + bar('M32 30v26', 3.5) + line('M12 24v18M52 24v18', 3),
  soup: P('M4 30h56q-2 26-20 28H24Q6 56 4 30z') + bar('M20 22q-6-6 0-10t0-9M32 22q-6-6 0-10t0-9M44 22q-6-6 0-10t0-9', 4) + line('M12 38q10 6 20 0t20 0', 3.5),
  press: P('M4 24Q6 8 32 8t28 16v4H4z') + R(8, 32, 48, 7, 3) + R(4, 43, 56, 13, 4) + bar('M56 14l7-6', 5) + line('M16 14v10M26 12v12M38 12v12M48 14v10M12 49h40', 3),
  saw: C(32, 32, 21) + Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i * 30} 32 32)" d="M26 13L38 13 36 2z"/>`).join('') + dot(32, 32, 6) + line('M32 17a15 15 0 0 1 15 15M32 47a15 15 0 0 1-15-15', 3),
  ram: bar('M2 32h12M50 32h7', 5) + P('M55 24l9 8-9 8z') + P('M14 22q4-10 18-8 16 2 20 18-4 16-20 18-14 2-18-8-4-10 0-20z') + bar('M36 48l10 9M28 49l4 11', 6) + line('M24 24q12-4 18 8M22 34q8 4 14 0', 3),
};
const wpnSVG = (id, done) => `<div class="ic"><svg viewBox="0 0 64 64" class="${done ? 'done' : 'todo'}" fill="currentColor" aria-hidden="true">${WPN[id] || C(32, 32, 24)}</svg></div>`;

// ---------- pictures of people and places ----------
const face = (id, open) => `<div class="face"><img alt="" src="${open ? portraitURL(id) : silhouetteURL(id)}"></div>`;
const cards = new Map(); // postcards, small, painted once
function postcard(L, sealed, paintSealed) {
  const key = L.id + (sealed ? '?' : '') + lang(); if (cards.has(key)) return cards.get(key);
  const big = document.createElement('canvas'); big.width = 600; big.height = 400; const g = big.getContext('2d'); sealed ? paintSealed(g, 600, 400, L) : L.art(g, 600, 400);
  const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(big, 0, 0, 300, 200); big.width = big.height = 0;
  const html = `<div class="post"><img alt="" src="${c.toDataURL('image/jpeg', .85)}"></div>`; cards.set(key, html); return html;
}
// the first sentence or two, enough to say something without filling the card
function opening(text, room = 125) { text = tr(text); if (lang() === 'zh') room = 60; let out = ''; for (const s of text.split(/(?<=(?<!\bNo)[.!?]["']?\s)|(?<=[。！？]”?)(?!”)/)) { if (out && out.length + s.length > room) break; out += s; } return out.trim(); }
const tally = s => s.replace(/(\d+) of (\d+)\)/, '$1\u00a0of\u00a0$2)'); // "(9 of 15)" never breaks across lines
const did = hint => '✓ ' + hint.replace(/ \(.*\)$/, '');

// ---------- the pages ----------
// d: { levels, drivers (the Inspector last), open(id), sealedArt, fresh (stamps earned this match) }
export const PAGES = {
  stamps: d => d.levels.map(L => {
    const list = stampsOf(L.id), open = PG.lotOpen(L.id);
    return { title: open ? L.name : '???', note: open ? '' : `${PG.lotShort(L.id)} to open this lot`, n: list.filter(s => hasStamp(s.id)).length, of: list.length,
      cards: list.map(s => ({ got: hasStamp(s.id), pic: `<div class="ic">${iconSVG(s.id, hasStamp(s.id))}</div>`, name: s.name, text: s.how, fresh: d.fresh.includes(s.id) })) };
  }),
  weapons: d => {
    const out = [], sealed = [];
    for (const c of d.drivers) {
      const kit = PG.kitOf(c.id).flatMap((l, s) => l.map(w => ({ w, at: PG.opensAt(c.id, w), slot: PG.SLOTS[s].name }))).filter(k => k.at > 1).sort((a, b) => a.at - b.at);
      if (!d.open(c.id)) { sealed.push({ got: false, pic: face(c.id, false), name: '? ? ?', text: `${kit.length} weapons to earn, once this driver is yours.`, foot: driverHint(c.id) }); continue; }
      const lv = PG.driverLevel(c.id);
      out.push({ title: c.truck, note: `level ${lv}, ${PG.titleFor(lv)}`, n: kit.filter(k => lv >= k.at).length, of: kit.length, cards: [
        ...kit.map(({ w, at, slot }) => { const W = weaponById(w), got = lv >= at;
          return { got, pic: wpnSVG(w, got), name: got ? W.name : '? ? ?', kicker: slot, text: got ? W.blurb : `Reach level ${at} with ${c.truck}. ${(PG.ptsForLevel(at) - PG.driverPts(c.id)).toLocaleString()} more points.`, foot: got ? did(`Reach level ${at}`) : '' }; }),
        { got: true, pic: face(c.id, true), name: c.sig.name, kicker: 'Special', text: c.sig.blurb, foot: 'Comes with the truck' }] });
    }
    if (sealed.length) out.push({ title: 'Drivers still sealed', cards: sealed });
    return out;
  },
  drivers: d => {
    const earned = c => PG.HIDDEN.some(h => h.id === c.id) || c.id === 'inspector', lv = id => { const n = PG.driverLevel(id); return `Level ${n}, ${PG.titleFor(n)}`; };
    const card = c => { const open = d.open(c.id); return open ? { got: true, pic: face(c.id, true), name: c.truck, kicker: c.driver, text: opening(c.bio), foot: `${earned(c) ? did(driverHint(c.id)) + '<br>' : ''}${lv(c.id)}` } : { got: false, pic: face(c.id, false), name: '? ? ?', text: tally(driverHint(c.id)) }; };
    const prize = d.drivers.filter(earned);
    return [{ title: 'Drivers to earn', n: prize.filter(c => d.open(c.id)).length, of: prize.length, cards: prize.map(card) }, { title: 'Here from the start', cards: d.drivers.filter(c => !earned(c)).map(card) }];
  },
  lots: d => {
    const earned = L => PG.LOCKED_LOTS.some(h => h.id === L.id), prize = d.levels.filter(earned);
    const card = L => { const open = PG.lotOpen(L.id); return { got: open, pic: postcard(L, !open, d.sealedArt), name: open ? L.name : '? ? ?', kicker: open ? L.place : '', text: open ? opening(L.blurb)  : tally(PG.lotHint(L.id)), foot: open && earned(L) ? did(PG.lotHint(L.id)) : '' }; };
    return [{ title: 'Lots to earn', n: prize.filter(L => PG.lotOpen(L.id)).length, of: prize.length, cards: prize.map(card) }, { title: 'Open from the start', cards: d.levels.filter(L => !earned(L)).map(card) }];
  },
  stories: d => {
    const out = [], sealed = [];
    STORIES.forEach((S, i) => {
      const c = d.drivers.find(x => x.id === S.id), at = storyAt(S.id);
      if (!storyOpen(S.id)) { const b = STORIES[i - 1]; sealed.push({ got: false, pic: face(S.id, false), name: '? ? ?', text: storyOpen(b.id) ? `Finish ${d.drivers.find(x => x.id === b.id).truck}'s story to open this one.` : 'Finish the story before it to open this one.' }); return; }
      out.push({ title: c.truck, note: S.name, n: at.best.filter(b => b === 'won').length, of: S.stops.length, cards: S.stops.map((o, k) => {
        const L = d.levels.find(l => l.id === o.lot), got = at.best[k] === 'won', seen = got || at.done || k <= at.stop;
        return { got, dim: !got, pic: postcard(L, false), name: L.name, kicker: `Stop ${k + 1}`, text: seen ? o.say + '.' : 'Get to this stop to see the job.', foot: got ? '✓ Won' : seen && at.best[k] ? 'Missed, so far' : '' }; }) });
    });
    if (sealed.length) out.push({ title: 'Stories still sealed', cards: sealed });
    return out;
  },
};
function driverHint(id) {
  if (id === 'inspector') return 'Win the Tournament, or finish all five stories';
  return PRIZES.includes(id) && PG.progress().gifts?.includes(id) ? 'Finish a story' : PG.unlockHint(id);
}
