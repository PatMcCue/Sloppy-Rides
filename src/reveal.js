// Unlock reveals: anything earned on the results card (a weapon, a lot, a driver) comes out of a takeout box in
// front of everything. A white three-compartment clamshell (Pat's photo) drops in and rattles, lid jumping and steam
// leaking, while a riser climbs; then the lid pops open, a white flash, light pours out of the compartments and the
// card rises out of the box over spinning rays and confetti, with a hit and a coin-shower chime that climbs a step for
// every reveal in a row. It holds a moment (any button skips), then shrinks into its spot in the stack.
import { sfx } from './audio.js';

const $ = id => document.getElementById(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
let busy = 0, skipFn = null, combo = 0, comboAt = 0;

let doneAt = -1e9; // just after a card, and between two, a press still belongs to it: skipping one must not start the next match
export const revealing = () => busy > 0 || performance.now() - doneAt < 600;
export function revealSkip() { const f = skipFn; skipFn = null; f?.(); }

const RIBS = (x0, x1, yTop, yBot, n, cls) => { let d = ''; for (let i = 1; i < n; i++) { const u = i / n; d += `M${(x0[0] + (x0[1] - x0[0]) * u).toFixed(1)},${yTop}L${(x1[0] + (x1[1] - x1[0]) * u).toFixed(1)},${yBot}`; } return `<path class="${cls}" d="${d}"/>`; };
// the box, drawn in three pieces: the tray (with its compartments, seen when the lid is up), the closed lid, the open lid
const CLAM = `<svg class="rv-clam-svg" viewBox="0 -40 400 320" aria-hidden="true">
<defs><linearGradient id="rvW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d6d5cf"/></linearGradient>
<linearGradient id="rvL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbf8"/><stop offset="1" stop-color="#e4e3dd"/></linearGradient>
<radialGradient id="rvG" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#fff6c0"/><stop offset=".45" stop-color="#ffc928" stop-opacity=".85"/><stop offset="1" stop-color="#ffc928" stop-opacity="0"/></radialGradient></defs>
<g class="rv-open-lid"><path d="M56,78 L344,78 L374,-30 L26,-30 Z" fill="#e9e8e2" stroke="#b9b8b0" stroke-width="3"/>
 <path d="M80,66 L320,66 L338,0 L62,0 Z" fill="#f4f3ee" stroke="#c9c8c0" stroke-width="2"/>${RIBS([56, 344], [26, 374], 74, -26, 16, 'rv-rib')}</g>
<g class="rv-tray"><path d="M22,152 L70,80 L330,80 L378,152 Z" fill="#d8d6ce" stroke="#b9b8b0" stroke-width="3"/>
 <path d="M42,144 L80,90 L320,90 L358,144 Z" fill="#c9c6bc"/><path class="rv-glow" d="M42,144 L80,90 L320,90 L358,144 Z" fill="url(#rvG)"/>
 <path d="M58,118 L342,118" stroke="#efeee8" stroke-width="9" stroke-linecap="round"/><path d="M200,118 L200,148" stroke="#efeee8" stroke-width="9" stroke-linecap="round"/>
 <path d="M26,162 L374,162 L360,262 Q358,272 346,272 L54,272 Q42,272 40,262 Z" fill="url(#rvW)" stroke="#b9b8b0" stroke-width="3"/>
 ${RIBS([26, 374], [40, 360], 170, 266, 15, 'rv-rib')}
 <path d="M12,148 L388,148 L390,166 L10,166 Z" fill="#f6f6f2" stroke="#b9b8b0" stroke-width="3"/>
 <rect x="122" y="160" width="30" height="12" rx="3" fill="#ecebe5" stroke="#b9b8b0" stroke-width="2"/><rect x="248" y="160" width="30" height="12" rx="3" fill="#ecebe5" stroke="#b9b8b0" stroke-width="2"/></g>
<g class="rv-lid"><path d="M12,150 L388,150 L356,104 L44,104 Z" fill="url(#rvL)" stroke="#b9b8b0" stroke-width="3" stroke-linejoin="round"/>
 ${RIBS([16, 384], [48, 352], 148, 106, 16, 'rv-rib')}
 <path d="M44,104 L356,104 L330,56 L70,56 Z" fill="#f6f6f2" stroke="#c4c3bb" stroke-width="3" stroke-linejoin="round"/>
 <path d="M98,97 L302,97 L288,61 L112,61 Z" fill="#ffffff" stroke="#c9c8c0" stroke-width="3" stroke-linejoin="round"/>
 <path d="M100,99 L300,99" stroke="#d4d3cb" stroke-width="3"/>
 <path d="M10,148 L390,148 L392,158 L8,158 Z" fill="#f2f1ec" stroke="#b9b8b0" stroke-width="2"/></g>
</svg><i class="rv-steam"></i><i class="rv-steam"></i><i class="rv-steam"></i>`;

function overlay() {
  let o = $('reveal'); if (o) return o;
  o = document.createElement('div'); o.id = 'reveal';
  o.innerHTML = `<div class="rv-dim"></div><div class="rv-rays"></div><div class="rv-flash"></div><div class="rv-bits"></div><div class="rv-clam">${CLAM}</div><div class="rv-card"><div class="rv-face rv-open"></div></div><p class="rv-skip">Press any button</p>`;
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
    const clam = o.querySelector('.rv-clam'), lid = o.querySelector('.rv-lid'), steam = [...o.querySelectorAll('.rv-steam')];
    for (const el of [card, clam, lid, ...steam]) for (const a of el.getAnimations()) a.cancel();
    clam.className = 'rv-clam'; card.style.opacity = 0;
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' });
    // the takeout box drops onto the counter with a bounce
    sfx.whoosh?.();
    await clam.animate([{ transform: 'translateY(-75vh) rotate(-14deg) scale(.7)' }, { transform: 'translateY(16px) rotate(2deg) scale(1.04, .94)', offset: .72 }, { transform: 'none' }],
      { duration: 460, easing: 'cubic-bezier(.4,0,.6,1)' }).finished;
    // something in there wants out: the box rattles, the lid jumps, steam leaks round the edge (skip jumps to the pop)
    sfx.unlockRise(step);
    const shake = [clam.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-3deg) translateX(-4px)' }, { transform: 'rotate(3deg) translateX(4px)' }, { transform: 'rotate(0) scale(1.02)' }], { duration: 120, iterations: Infinity }),
      lid.animate([{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-2deg)' }, { transform: 'none' }, { transform: 'translateY(-6px) rotate(2deg)' }, { transform: 'none' }], { duration: 260, iterations: Infinity })];
    steam.forEach((p, i) => shake.push(p.animate([{ opacity: 0, transform: 'translate(-50%,0) scale(.4)' }, { opacity: .85, offset: .3 }, { opacity: 0, transform: `translate(calc(-50% + ${(i - 1) * 40}px), -90px) scale(1.6)` }],
      { duration: 700, delay: i * 180, iterations: Infinity, easing: 'ease-out' })));
    await hold(620); shake.forEach(a => a.cancel());
    // POP: the lid flips up and back, light pours out, the card rises out of the box
    sfx.unlockHit(item.kind, step);
    fl.animate([{ opacity: .9 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    clam.className = 'rv-clam open';
    o.querySelector('.rv-open-lid').animate([{ transform: 'scaleY(0)' }, { transform: 'scaleY(1.15)', offset: .6 }, { transform: 'none' }], { duration: 300, easing: 'ease-out' });
    clam.animate([{ transform: 'scale(1.08, .9)' }, { transform: 'scale(.97, 1.04)', offset: .5 }, { transform: 'none' }], { duration: 320 });
    card.className = 'rv-card shown'; card.style.opacity = '';
    card.animate([{ transform: 'translateY(30%) scale(.2)', opacity: 0 }, { transform: 'translateY(-8%) scale(1.06)', opacity: 1, offset: .65 }, { transform: 'none', opacity: 1 }], { duration: 620, delay: 200, easing: 'cubic-bezier(.2,1.2,.4,1)', fill: 'backwards' });
    clam.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46vh) scale(.9)', opacity: 0 }], { duration: 520, delay: 650, easing: 'ease-in', fill: 'forwards' });
    rays.animate([{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 500, fill: 'forwards', easing: 'ease-out' });
    confetti(o.querySelector('.rv-bits'), item.color || '#ffc928');
    o.classList.add('lit');
    await wait(260); await hold(item.kind === 'weapon' ? 1500 : 1900);
    // shrink into its spot in the stack
    o.classList.remove('lit');
    if (item.land) target = item.land(); // the page redraws itself first: where the card goes now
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
  } finally { busy--; doneAt = performance.now(); skipFn = null; }
}
