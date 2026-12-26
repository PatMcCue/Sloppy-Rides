// The Loyalty Card page: the percentage, a tab for each thing that goes into it, and that tab's cards five to a row
// (cardpages.js says what's on them). Not earned yet = a dark silhouette with how to get it (Pat 2026-12-22). From the title and the pause menu.
import { STAMPS, completion } from './stamps.js';
import { PAGES } from './cardpages.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cardHTML = c => `<div class="stampc${c.got ? ' got' : ''}${c.dim ? ' dim' : ''}" data-nav tabindex="0">${c.pic}<div>${c.kicker ? `<small>${esc(c.kicker)}</small>` : ''}<b>${esc(c.name)}${c.fresh ? '<i class="new">NEW</i>' : ''}</b><p>${esc(c.text)}</p></div>${c.foot ? `<em>${c.foot}</em>` : ''}</div>`;
export function paintCard(root, data, inspector) {
  const { parts, pct } = completion(inspector), sum = root.querySelector('#cdSum');
  sum.innerHTML = `<div class="pct"><b>${pct}</b><span>%</span></div><p>of Sloppy Rides</p>` +
    parts.map(p => `<button type="button" class="cbar" data-nav data-tab="${p.id}"><span>${p.name}</span><em>${p.n} / ${p.of}</em><i><u style="width:${p.n / p.of * 100}%"></u></i></button>`).join('');
  sum.onclick = e => { const t = e.target.closest('.cbar'); if (t) showTab(root, data, t.dataset.tab); };
  showTab(root, data, 'stamps');
}
function showTab(root, data, id) {
  for (const t of root.querySelectorAll('.cbar')) { const on = t.dataset.tab === id; t.classList.toggle('on', on); t.setAttribute('aria-pressed', on); }
  const list = root.querySelector('#cdList'); list.scrollTop = 0;
  list.innerHTML = PAGES[id](data).map(s => `<h3>${esc(s.title)}${s.note ? ` <small>${esc(s.note)}</small>` : ''}${s.of ? `<em>${s.n} of ${s.of}</em>` : ''}</h3><div class="crow">${s.cards.map(cardHTML).join('')}</div>`).join('');
}
// the small card on the title screen
export const cardChip = inspector => { const { parts, pct } = completion(inspector); return `<b>${pct}%</b><span>Loyalty card<small>${parts[0].n} of ${STAMPS.length} stamps</small></span>`; };
