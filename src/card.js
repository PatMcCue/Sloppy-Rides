// The Loyalty Card page: the percentage and what goes into it, then every lot's three stamps. Ones you haven't earned are
// a dark silhouette with how to get them (Pat 2026-12-22). Opens from the title and from the pause menu.
import { STAMPS, stampsOf, hasStamp, iconSVG, completion } from './stamps.js';
import * as PG from './progress.js';

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function paintCard(root, levels, inspector, fresh = []) {
  const { parts, pct } = completion(inspector);
  root.querySelector('#cdSum').innerHTML = `<div class="pct"><b>${pct}</b><span>%</span></div><p>of Sloppy Rides</p>` +
    parts.map(p => `<div class="cbar"><span>${p.name}</span><em>${p.n} / ${p.of}</em><i><u style="width:${p.n / p.of * 100}%"></u></i></div>`).join('');
  root.querySelector('#cdList').innerHTML = levels.map(L => {
    const list = stampsOf(L.id), n = list.filter(s => hasStamp(s.id)).length, open = PG.lotOpen(L.id);
    return `<h3>${open ? esc(L.name) : `??? <small>${esc(PG.lotShort(L.id))} to open this lot</small>`}<em>${n} of ${list.length}</em></h3><div class="crow">` + list.map(s => {
      const got = hasStamp(s.id);
      return `<div class="stampc ${got ? 'got' : ''}" data-nav tabindex="0"><div class="ic">${iconSVG(s.id, got)}</div><div><b>${esc(s.name)}${fresh.includes(s.id) ? '<i class="new">NEW</i>' : ''}</b><p>${esc(s.how)}</p></div></div>`;
    }).join('') + '</div>';
  }).join('');
}
// the small card on the title screen
export const cardChip = inspector => { const { parts, pct } = completion(inspector); return `<b>${pct}%</b><span>Loyalty card<small>${parts[0].n} of ${STAMPS.length} stamps</small></span>`; };
