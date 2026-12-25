// The Loyalty Card on the results screen (Pat 2026-12-25: its own thing, to the right of the results card, stamped in a
// cool animation; it never adds points). Only there when the match earned a stamp. The card waits with this lot's three
// spots, new ones blank; after the points have counted in, a rubber stamp swings over, slams each one down, and the hole
// punches and the percentage catch up. Level and driver unlocks stay on the left.
import { STAMPS, stampsOf, hasStamp, iconSVG } from './stamps.js';
import { sfx } from './audio.js';

const wait = ms => new Promise(r => setTimeout(r, ms));
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let busy = false;
export const stamping = () => busy; // the next-match countdown stands still meanwhile

const TOOL = `<svg viewBox="0 0 120 150" aria-hidden="true"><defs><linearGradient id="csW" x1="0" x2="1"><stop offset="0" stop-color="#6a3a18"/><stop offset=".35" stop-color="#d08a4a"/><stop offset="1" stop-color="#5a2e12"/></linearGradient></defs>
<circle cx="60" cy="26" r="24" fill="url(#csW)" stroke="#2a1408" stroke-width="4"/><path d="M48 46h24q-4 26 10 48H38q14-22 10-48z" fill="url(#csW)" stroke="#2a1408" stroke-width="4"/>
<rect x="14" y="92" width="92" height="30" rx="7" fill="url(#csW)" stroke="#2a1408" stroke-width="4"/><rect x="20" y="122" width="80" height="12" rx="2" fill="#b8211a" stroke="#2a1408" stroke-width="4"/><path d="M46 14q8-8 18-5" stroke="#ffd9a8" stroke-width="5" fill="none" stroke-linecap="round" opacity=".7"/></svg>`;

const holes = have => STAMPS.map(s => `<i class="${have(s) ? 'on' : ''}" data-s="${s.id}"></i>`).join('');
const total = n => `<b>${n}</b> of ${STAMPS.length} stamps`;

// got: the stamps this match earned. settled: they're on the card already (the screen came back)
export function layCard(el, { lot, lotName, got, from, to, settled }) {
  const fresh = s => !settled && got.includes(s), have = s => hasStamp(s.id) && !fresh(s);
  el.innerHTML = `<div class="cs-card"><div class="cs-hd"><b>Loyalty Card</b><small>${lotName}</small></div>
    <div class="cs-row">${stampsOf(lot).map(s => `<div class="cs-spot ${have(s) ? 'got' : fresh(s) ? 'next' : ''}" data-s="${s.id}"><div class="ic">${iconSVG(s.id, hasStamp(s.id) && !fresh(s))}</div></div>`).join('')}</div>
    <p class="cs-name">${settled ? got.map(s => s.name).join(', ') : '&nbsp;'}</p>
    <div class="cs-holes">${holes(have)}</div>
    <div class="cs-ft"><span>${total(STAMPS.filter(have).length)}</span><em>${settled ? to : from}%</em></div><div class="cs-tool">${TOOL}</div></div>`;
}

// the rest of the percentage: what the match unlocked besides stamps, once those boxes have opened
export async function countCard(el, a, b) { const pct = el.querySelector('.cs-ft em'); for (let n = a; pct && n < b;) { n = Math.min(b, n + Math.ceil((b - a) / 6)); pct.textContent = n + '%'; await wait(70); } }

export async function stampCard(el, { got, from, to }, live) {
  const card = el.querySelector('.cs-card'), tool = el.querySelector('.cs-tool'), name = el.querySelector('.cs-name'), pct = el.querySelector('.cs-ft em'), still = calm();
  busy = true;
  try {
    for (let i = 0; i < got.length; i++) {
      const s = got[i], spot = card.querySelector(`.cs-spot[data-s="${s.id}"]`); if (!spot || !live()) return;
      const x = spot.offsetLeft + spot.offsetWidth / 2, y = spot.offsetTop + spot.offsetHeight / 2, at = (dx, dy, r, k) => `translate(${x + dx - 60}px, ${y + dy - 134}px) rotate(${r}deg) scale(${k})`;
      if (!still) { // swings in from the right, hangs a beat over the spot, slams
        sfx.whoosh();
        tool.animate([{ transform: at(230, -190, 38, 1.5), opacity: 0 }, { transform: at(8, -72, 9, 1.3), opacity: 1, offset: .62, easing: 'ease-in-out' }, { transform: at(8, -86, 12, 1.34), opacity: 1, offset: .82, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: at(0, 18, -3, .96), opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.2,.8,.4,1)', fill: 'forwards' });
        await wait(550); if (!live()) return;
      }
      sfx.stamp(Math.min(3, i + 1)); sfx.thunk(null, .9);
      if (!still) {
        card.animate([{ transform: 'none' }, { transform: `translateY(9px) rotate(${i % 2 ? -1.6 : 1.8}deg) scale(.97)`, offset: .18 }, { transform: `translateY(-4px) rotate(${i % 2 ? .7 : -.8}deg) scale(1.01)`, offset: .5 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' });
        splat(card, x, y);
        await wait(130); if (!live()) return;
        tool.animate([{ transform: at(0, 18, -3, .96), opacity: 1 }, { transform: at(120, -170, 26, 1.4), opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' });
      }
      spot.className = 'cs-spot got hit'; spot.querySelector('.ic').innerHTML = iconSVG(s.id, true);
      name.textContent = s.name; if (!still) name.animate([{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,1.5,.4,1)' });
      const hole = card.querySelector(`.cs-holes i[data-s="${s.id}"]`); hole.className = 'on new';
      card.querySelector('.cs-ft span').innerHTML = total(card.querySelectorAll('.cs-holes i.on').length);
      const a = Math.round(from + (to - from) * i / got.length), b = Math.round(from + (to - from) * (i + 1) / got.length);
      await countCard(el, a, b);
      if (b > a && !still) pct.animate([{ transform: 'scale(1.45)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
      await wait(420); if (!live()) return;
    }
    if (card.querySelectorAll('.cs-spot.got').length === 3) { card.classList.add('full'); sfx.ding(); }
    await wait(1100); // a moment to look at it before the unlock boxes or the next match
  } finally { busy = false; }
}

function splat(card, x, y) { // ink flicked out from under the rubber
  for (let i = 0; i < 12; i++) {
    const b = document.createElement('u'), a = i / 12 * 6.283 + Math.random() * .4, d = 46 + Math.random() * 34, z = 3 + Math.random() * 6; b.className = 'cs-ink'; b.style.cssText = `left:${x}px;top:${y}px;width:${z}px;height:${z}px`; card.append(b);
    b.animate([{ transform: `translate(${Math.cos(a) * 24}px,${Math.sin(a) * 24}px)`, opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 10}px) scale(.5)`, opacity: 0 }], { duration: 320 + Math.random() * 180, easing: 'cubic-bezier(.1,.8,.4,1)', fill: 'forwards' }).onfinish = () => b.remove();
  }
}
