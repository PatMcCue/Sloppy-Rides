// Unlock reveals: anything earned on the results card (a weapon, a lot, a driver) first flashes up in front of
// everything as a big card. A sealed "?" crate flies in and rattles while a riser climbs, then a white flash,
// the card flips to show what it is over spinning rays and confetti, with a hit and a coin-shower chime that
// climbs a step for every reveal in a row. It holds a moment (any button skips), then shrinks into its spot
// in the stack beside the results card.
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
let busy = 0, skipFn = null, combo = 0, comboAt = 0;

export const revealing = () => busy > 0;
export function revealSkip() { const f = skipFn; skipFn = null; f?.(); }

function overlay() {
  let o = $('reveal'); if (o) return o;
  o = document.createElement('div'); o.id = 'reveal';
  o.innerHTML = '<div class="rv-dim"></div><div class="rv-rays"></div><div class="rv-flash"></div><div class="rv-bits"></div><div class="rv-card"><div class="rv-face rv-box"><i>?</i></div><div class="rv-face rv-open"></div></div><p class="rv-skip">Press any button</p>';
  o.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); revealSkip(); });
  ($('ui') || document.body).append(o); return o;
}

// waits ms, or less if the player skips (returns early on skip)
function hold(ms) { return new Promise(r => { const t = setTimeout(() => { skipFn = null; r(false); }, ms); skipFn = () => { clearTimeout(t); r(true); }; }); }

function confetti(box, color) {
  const cols = ['#ffc928', '#d8352a', '#fff6e6', color, '#ffc928', '#3fb9e8'];
  for (let i = 0; i < 44; i++) {
    const b = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 180 + Math.random() * 380, x = Math.cos(a) * d, y = Math.sin(a) * d * .75;
    b.style.background = cols[i % cols.length]; if (i % 3 === 0) b.className = 'star';
    box.append(b);
    b.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
      { transform: `translate(calc(-50% + ${x * .8}px), calc(-50% + ${y * .8 - 40}px)) rotate(${Math.random() * 400}deg) scale(1)`, opacity: 1, offset: .45 },
      { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y + 160}px)) rotate(${Math.random() * 900}deg) scale(.8)`, opacity: 0 }],
    { duration: 1300 + Math.random() * 600, easing: 'cubic-bezier(.15,.7,.4,1)', fill: 'forwards' }).onfinish = () => b.remove();
  }
}

// item: { kind: 'weapon' | 'driver' | 'lot', color, kicker, name, line, art (element or null) }, target: the small
// card in the stack it ends up as (kept invisible until the big one lands on it)
export async function reveal(item, target) {
  busy++;
  try {
    const o = overlay(), card = o.querySelector('.rv-card'), open = o.querySelector('.rv-open'), rays = o.querySelector('.rv-rays'), dim = o.querySelector('.rv-dim'), fl = o.querySelector('.rv-flash');
    const now = performance.now(); combo = now - comboAt < 6000 ? combo + 1 : 0; comboAt = now; const step = combo;
    o.style.setProperty('--c', item.color || '#ffc928'); o.className = 'on ' + item.kind; card.className = 'rv-card shut';
    open.innerHTML = `<div class="rv-art"></div><small>${item.kicker}</small><b>${item.name}</b><span>${item.line || ''}</span>`;
    if (item.art) open.querySelector('.rv-art').append(item.art); else open.querySelector('.rv-art').innerHTML = '<em>★</em>';
    for (const a of card.getAnimations()) a.cancel();
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' });
    // the crate flies in and lands with a bump
    sfx.whoosh?.();
    await card.animate([{ transform: 'translateY(70vh) rotate(-28deg) scale(.25)' }, { transform: 'translateY(-14px) rotate(4deg) scale(1.06)', offset: .7 }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1)' }).finished;
    // it rattles harder and harder while the riser climbs (skip jumps straight to the flash)
    sfx.unlockRise(step);
    const rattle = card.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-5deg) scale(1.02)' }, { transform: 'rotate(5deg) scale(1.04)' }, { transform: 'rotate(0) scale(1.05)' }],
      { duration: 110, iterations: Infinity });
    await hold(560); rattle.cancel();
    // the reveal
    sfx.unlockHit(item.kind, step);
    fl.animate([{ opacity: .95 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    card.className = 'rv-card shown';
    card.animate([{ transform: 'scale(1.3) rotateY(70deg)' }, { transform: 'scale(.96) rotateY(-8deg)', offset: .6 }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,1.4,.4,1)' });
    rays.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 500, fill: 'forwards', easing: 'ease-out' });
    confetti(o.querySelector('.rv-bits'), item.color || '#ffc928');
    o.classList.add('lit');
    await wait(260); await hold(item.kind === 'weapon' ? 1500 : 1900);
    // shrink into its spot in the stack
    o.classList.remove('lit');
    const tr = target?.isConnected ? target.getBoundingClientRect() : null, cr = card.getBoundingClientRect(), s = o.getBoundingClientRect().width / (o.offsetWidth || 1) || 1;
    rays.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' });
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, fill: 'forwards' });
    if (tr && tr.width) {
      const dx = (tr.left + tr.width / 2 - (cr.left + cr.width / 2)) / s, dy = (tr.top + tr.height / 2 - (cr.top + cr.height / 2)) / s, k = Math.max(.15, tr.width / cr.width);
      await card.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: .9 }], { duration: 380, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' }).finished;
    } else await card.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.6)', opacity: 0 }], { duration: 300, fill: 'forwards' }).finished;
    if (target) { target.style.visibility = ''; target.animate([{ transform: 'scale(1.12)', filter: 'brightness(1.6)' }, { transform: 'none', filter: 'none' }], { duration: 300, easing: 'ease-out' }); }
    sfx.clank();
    o.className = ''; for (const a of card.getAnimations()) a.cancel();
  } finally { busy--; skipFn = null; }
}
