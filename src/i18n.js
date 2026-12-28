// The game in other languages. The code is written in English and stays that way: this file swaps the text on the page as it appears,
// looking each piece up in i18n/lines.txt by its English. A line that isn't in there (new, or reworded in English) simply shows in English.
// English players never load the lines and nothing watches the page for them.
// Text drawn on a canvas (hitfx.js, the postcards) can't be swapped afterwards: it goes through tr() before it's drawn.
export const LANGS = { en: 'English', es: 'Español', zh: '中文' };
const TAG = { en: 'en', es: 'es', zh: 'zh-CN' };

const guess = () => { // the browser's own list of languages, best first
  for (const l of navigator.languages || [navigator.language || 'en']) { const k = l.slice(0, 2).toLowerCase(); if (LANGS[k]) return k; }
  return 'en';
};
let cur = 'en', book = null, watcher = null; const onSwitch = [];
export const lang = () => cur;
export const langTag = () => cur === 'en' ? 'en-US' : cur === 'es' ? 'es-MX' : 'zh-CN';
export const onLang = fn => onSwitch.push(fn); // after a change: repaint what's drawn rather than written

// ---------- the book ----------
const NUM = /\d+(?:[.,:]\d+)*/g, LETTERS = /\p{L}{2}/u;
export const norm = s => s.replace(NUM, '#');
export function parseLines(txt) { // -> [{ en, es, zh, made }]
  const out = []; let e = null;
  for (const l of txt.split('\n')) { const m = /^(en\*?|es|zh): (.*)$/.exec(l); if (!m) continue; if (m[1][1] === 'n') out.push(e = { en: m[2], made: m[1] === 'en*' }); else e[m[1]] = m[2]; }
  return out;
}
class Book {
  constructor(lines, to) {
    this.to = to; this.map = new Map(); this.low = new Map(); this.memo = new Map(); this.miss = new Set(); const pats = [];
    for (const l of lines) {
      const v = l[to]; if (v == null) continue;
      if (l.en.includes('{}')) pats.push([l.en, v]); else { this.map.set(l.en, v); const k = l.en.toLowerCase(); if (!this.low.has(k)) this.low.set(k, v); }
    }
    // a line with a changing piece becomes a pattern; the most specific ones are tried first
    const lit = s => s.replace(/\{\}|#/g, '').length;
    this.pats = pats.sort((a, b) => lit(b[0]) - lit(a[0])).map(([en, v]) => ({ v, dot: en.includes(' · '), re: ['u', 'iu'].map(flags => new RegExp('^' + en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '(.+?)').replace(/#/g, '(\\d+(?:[.,:]\\d+)*)') + '$', flags)), slots: en.match(/\{\}|#/g) }));
  }
  fill(v, nums, bits) { let n = 0, b = 0; return v.replace(/#(\d)?|\{(\d)?\}/g, (m, i, j) => m[0] === '#' ? nums[i ? i - 1 : n++] ?? '' : bits[j ? j - 1 : b++] ?? ''); }
  look(s) { // one whole piece, or undefined
    const k = norm(s), nums = s.match(NUM) || [];
    let v = this.map.get(s) ?? this.map.get(k); if (v != null) return this.fill(v, nums, []);
    v = this.low.get(k.toLowerCase()); if (v == null) return;
    v = this.fill(v, nums, []); return s === s.toUpperCase() ? v.toUpperCase() : s === s.toLowerCase() && this.to === 'es' ? v[0].toLowerCase() + v.slice(1) : v;
  }
  pattern(s, dot) {
    for (const any of [0, 1]) for (const p of this.pats) { // as written first, then whatever the capitals
      if (p.dot !== dot) continue; const m = p.re[any].exec(s); if (!m) continue;
      const nums = [], bits = []; p.slots.forEach((x, i) => x === '#' ? nums.push(m[i + 1]) : bits.push(this.say(m[i + 1])));
      const v = this.fill(p.v, nums, bits); return s === s.toUpperCase() && LETTERS.test(p.v) ? v.toUpperCase() : v;
    }
  }
  say(s) { // any text, with whatever part of it is known put into the other language
    if (!LETTERS.test(s)) return s;
    const hit = this.memo.get(s); if (hit !== undefined) return hit;
    const k = norm(s); if (this.miss.has(k)) return s;
    const v = this.work(s);
    if (v === undefined || v === s) { if (this.miss.size > 3000) this.miss.clear(); this.miss.add(k); return s; }
    if (this.memo.size > 3000) this.memo.clear(); this.memo.set(s, v); return v;
  }
  work(s) {
    let v = this.look(s) ?? (s.includes(' · ') ? this.pattern(s, true) : undefined); if (v !== undefined) return v;
    if (s.includes(' · ')) return s.split(' · ').map(p => this.say(p)).join(' · ');
    const TAIL = /^(.+?)( ×\d+| \d+%?| [★✓]+|[.:!…]+)$/su, end = t => this.to === 'zh' && t === '.' ? '。' : t; let m = TAIL.exec(s);
    if (m && (v = this.look(m[1])) !== undefined) return v + end(m[2]); // a known line with a count or a full stop after it
    v = this.pattern(s, false); if (v !== undefined) return v;
    m = /^([^\p{L}\p{N}#]+)(.+)$/su.exec(s); if (m) { const r = this.say(m[2]); if (r !== m[2]) return (this.to === 'zh' && /^[.,:;!?] ?$/.test(m[1]) ? { '.': '。', ',': '，', ':': '：', ';': '；', '!': '！', '?': '？' }[m[1][0]] : m[1]) + r; }
    m = TAIL.exec(s); if (m) { const r = this.say(m[1]); if (r !== m[1]) return r + end(m[2]); }
    m = /^([^:]{2,30}): (.+)$/su.exec(s); if (m) { const a = this.say(m[1]), b = this.say(m[2]); if (a !== m[1] || b !== m[2]) return a + (this.to === 'zh' ? '：' : ': ') + b; } // "Label: value"
    if (s.includes(', ')) { const p = s.split(', '), q = p.map(x => this.say(x)); if (q.every((x, i) => x !== p[i] || !LETTERS.test(x))) return q.join(this.to === 'zh' ? '，' : ', '); }
  }
}
// English in, the player's language out. Safe to call with anything; what isn't known comes back as it was
export const _missing = () => [...(book?.miss || [])]; // test hook: English shown so far that has no translation
export const tr = s => book && s ? book.say(s) : s;

// ---------- the page ----------
const was = new WeakMap(); // text node -> { src, out }
const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'], SKIP = /^(SCRIPT|STYLE|TEXTAREA)$/;
function text(n) {
  const d = n.data, old = was.get(n); if (old && old.out === d) return; // our own change coming back
  if (SKIP.test(n.parentNode?.nodeName)) return;
  const t = d.replace(/\s+/g, ' ').trim(); if (!LETTERS.test(t)) { if (old) was.delete(n); return; }
  const r = book.say(t); if (r === t) { if (old) was.delete(n); return; }
  const out = (/^\s/.test(d) ? ' ' : '') + r + (/\s$/.test(d) ? ' ' : ''); was.set(n, { src: d, out }); n.data = out;
}
function attr(el, a) { const d = el.getAttribute(a); if (!d) return; const m = el._en ||= {}; if (m[a]?.out === d) return; const r = book.say(d); if (r !== d) { m[a] = { src: d, out: r }; el.setAttribute(a, r); } else delete m[a]; }
function walk(root, fn, fa) {
  if (root.nodeType === 3) return fn(root); if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n = root;
  do n.nodeType === 3 ? fn(n) : ATTRS.forEach(a => n.hasAttribute(a) && fa(n, a)); while ((n = w.nextNode()));
}
const back = n => { const o = was.get(n); if (o && o.out === n.data) n.data = o.src; was.delete(n); };
const backAttr = (el, a) => { const o = el._en?.[a]; if (o && o.out === el.getAttribute(a)) el.setAttribute(a, o.src); if (o) delete el._en[a]; };

let turn = 0;
export async function setLang(want) { // 'en' | 'es' | 'zh', or nothing = follow the browser
  const to = LANGS[want] ? want : guess(), my = ++turn; if (to === cur) return;
  let next = null;
  if (to !== 'en') { try { next = new Book(parseLines((await import('./i18n/lines.txt?raw')).default), to); } catch (e) { console.warn('language', e); return; } if (my !== turn) return; }
  watcher?.disconnect(); if (book) walk(document.body, back, backAttr);
  cur = to; book = next; document.documentElement.lang = TAG[to];
  if (book) {
    walk(document.body, text, attr);
    watcher ||= new MutationObserver(list => { for (const m of list) m.type === 'childList' ? m.addedNodes.forEach(n => walk(n, text, attr)) : m.type === 'characterData' ? text(m.target) : attr(m.target, m.attributeName); });
    watcher.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS });
  }
  for (const f of onSwitch) f(cur);
}
