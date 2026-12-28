// The game in other languages. The code is written in English and stays that way: this file swaps the text on the page as it appears,
// looking each piece up in i18n/lines.txt by its English. A line that isn't in there (new, or reworded in English) simply shows in English.
// English players never load the lines and nothing watches the page for them.
// Text drawn on a canvas (hitfx.js, the postcards) can't be swapped afterwards: it goes through tr() before it's drawn.
export const LANGS = { en: 'English', es: 'Español', zh: '中文', id: 'Bahasa Indonesia', vi: 'Tiếng Việt', ja: '日本語', pt: 'Português', tr: 'Türkçe' };
const TAG = { en: 'en', es: 'es', zh: 'zh-CN', id: 'id', vi: 'vi', ja: 'ja', pt: 'pt-BR', tr: 'tr' }, DATES = { en: 'en-US', es: 'es-MX', zh: 'zh-CN', id: 'id-ID', vi: 'vi-VN', ja: 'ja-JP', pt: 'pt-BR', tr: 'tr-TR' };
// one download per language (scripts/langbook.mjs cuts it out of lines.txt); the paths have to be written out for Vite to see them
const BOOKS = {
  es: () => import('./i18n/lines.txt?book=es'), zh: () => import('./i18n/lines.txt?book=zh'), id: () => import('./i18n/lines.txt?book=id'),
  vi: () => import('./i18n/lines.txt?book=vi'), ja: () => import('./i18n/lines.txt?book=ja'), pt: () => import('./i18n/lines.txt?book=pt'),
  tr: () => import('./i18n/lines.txt?book=tr'),
};
// lettering the game's own fonts lack
const FONTS = { vi: () => import('./i18n/fonts-vi.js'), tr: () => import('./i18n/fonts-tr.js') };

const guess = () => { // the browser's own list of languages, best first
  for (const l of navigator.languages || [navigator.language || 'en']) { const c = l.split('-')[0].toLowerCase(), k = c === 'in' ? 'id' : c; if (LANGS[k]) return k; } // 'in' = Indonesian on older Androids
  return 'en';
};
let cur = 'en', book = null, watcher = null; const onSwitch = [];
export const lang = () => cur;
export const langTag = () => DATES[cur];
const cjk = k => k === 'zh' || k === 'ja';
export const dense = () => cjk(cur); // Chinese and Japanese: no spaces between words, full-width stops, twice the meaning per letter
export const upper = s => cur === 'tr' ? s.toLocaleUpperCase('tr') : s.toUpperCase(); // capitals of a translated line: Turkish i becomes İ, not I
export const onLang = fn => onSwitch.push(fn); // after a change: repaint what's drawn rather than written

// ---------- the book ----------
const NUM = /\d+(?:[.,:]\d+)*/g, LETTERS = /\p{L}{2}/u;
export const norm = s => s.replace(NUM, '#');
class Book {
  constructor(lines, to) { // lines: [english, translation]
    this.to = to; this.wide = cjk(to); this.up = s => s.toLocaleUpperCase(TAG[to]); this.down = s => s.toLocaleLowerCase(TAG[to]); this.map = new Map(); this.low = new Map(); this.memo = new Map(); this.miss = new Set(); const pats = [];
    for (const [en, v] of lines) if (en.includes('{}')) pats.push([en, v]); else { this.map.set(en, v); const k = en.toLowerCase(); if (!this.low.has(k)) this.low.set(k, v); }
    // a line with a changing piece becomes a pattern; the most specific ones are tried first
    const lit = s => s.replace(/\{\}|#/g, '').length;
    this.pats = pats.sort((a, b) => lit(b[0]) - lit(a[0])).map(([en, v]) => ({ v, dot: en.includes(' · '), re: ['u', 'iu'].map(flags => new RegExp('^' + en.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '(.+?)').replace(/#/g, '(\\d+(?:[.,:]\\d+)*)') + '$', flags)), slots: en.match(/\{\}|#/g) }));
  }
  fill(v, nums, bits) { let n = 0, b = 0; return v.replace(/#(\d)?|\{(\d)?\}/g, (m, i, j) => m[0] === '#' ? nums[i ? i - 1 : n++] ?? '' : bits[j ? j - 1 : b++] ?? ''); }
  look(s) { // one whole piece, or undefined
    const k = norm(s), nums = s.match(NUM) || [];
    let v = this.map.get(s) ?? this.map.get(k); if (v != null) return this.fill(v, nums, []);
    v = this.low.get(k.toLowerCase()); if (v == null) return;
    v = this.fill(v, nums, []); return s === s.toUpperCase() ? this.up(v) : s === s.toLowerCase() && !this.wide ? this.down(v[0]) + v.slice(1) : v;
  }
  pattern(s, dot) {
    for (const any of [0, 1]) for (const p of this.pats) { // as written first, then whatever the capitals
      if (p.dot !== dot) continue; const m = p.re[any].exec(s); if (!m) continue;
      const nums = [], bits = []; p.slots.forEach((x, i) => x === '#' ? nums.push(m[i + 1]) : bits.push(this.say(m[i + 1])));
      const v = this.fill(p.v, nums, bits); return s === s.toUpperCase() && LETTERS.test(p.v) ? this.up(v) : v;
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
    const TAIL = /^(.+?)( ×\d+| \d+%?| [★✓]+|[.:!…]+)$/su, end = t => this.wide && t === '.' ? '。' : t; let m = TAIL.exec(s);
    if (m && (v = this.look(m[1])) !== undefined) return v + end(m[2]); // a known line with a count or a full stop after it
    v = this.pattern(s, false); if (v !== undefined) return v;
    m = /^([^\p{L}\p{N}#]+)(.+)$/su.exec(s); if (m) { const r = this.say(m[2]); if (r !== m[2]) return (this.wide && /^[.,:;!?] ?$/.test(m[1]) ? { '.': '。', ',': this.to === 'ja' ? '、' : '，', ':': '：', ';': '；', '!': '！', '?': '？' }[m[1][0]] : m[1]) + r; }
    m = TAIL.exec(s); if (m) { const r = this.say(m[1]); if (r !== m[1]) return r + end(m[2]); }
    m = /^([^:]{2,30}): (.+)$/su.exec(s); if (m) { const a = this.say(m[1]), b = this.say(m[2]); if (a !== m[1] || b !== m[2]) return a + (this.wide ? '：' : ': ') + b; } // "Label: value"
    if (s.includes(', ')) { const p = s.split(', '), q = p.map(x => this.say(x)); if (q.every((x, i) => x !== p[i] || !LETTERS.test(x))) return q.join(this.to === 'zh' ? '，' : this.to === 'ja' ? '、' : ', '); }
  }
}
// English in, the player's language out. Safe to call with anything; what isn't known comes back as it was
export const _missing = () => [...(book?.miss || [])]; // test hook: English shown so far that has no translation
export const tr = s => book && s ? book.say(s) : s;

// ---------- the page ----------
// Turkish has two letters i. Bungee draws every small i as a capital without its dot (that's the other letter), so a Turkish line set in Bungee gets
// İ written out; truck names stay English and undotted, also where the stylesheet turns a line into capitals. One style lookup per element
const NAMES = /Mister Sprinkles|Brisket Bill's|(?:The )?Big Dill|Kernel Panic|Greekish|Wurst Case Scenario|Sloppy Rides/g, look = new WeakMap();
const inBungee = s => { let o = '', at = 0; for (const m of s.matchAll(NAMES)) { o += s.slice(at, m.index).replace(/i/g, 'İ') + m[0]; at = m.index + m[0].length; } return o + s.slice(at).replace(/i/g, 'İ'); };
function caps(el, s, english) {
  if (!el || !s.includes('i')) return s; let k = look.get(el);
  if (k === undefined) { const c = getComputedStyle(el); if (!c.fontFamily) return s; look.set(el, k = c.textTransform === 'uppercase' ? 1 : /^"?Bungee/.test(c.fontFamily) ? 2 : 0); }
  return k === 1 ? s.replace(NAMES, m => m.replace(/i/g, 'I')) : k === 2 && !english ? inBungee(s) : s;
}
const was = new WeakMap(); // text node -> { src, out }
const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'], SKIP = /^(SCRIPT|STYLE|TEXTAREA)$/;
function text(n) {
  const d = n.data, old = was.get(n); if (old && old.out === d) return; // our own change coming back
  if (SKIP.test(n.parentNode?.nodeName)) return;
  const t = d.replace(/\s+/g, ' ').trim(); if (!LETTERS.test(t)) { if (old) was.delete(n); return; }
  let r = book.say(t); if (book.to === 'tr') r = caps(n.parentElement, r, r === t); if (r === t) { if (old) was.delete(n); return; }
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

let turn = 0, faces = null;
export async function setLang(want) { // a key of LANGS, or nothing = follow the browser
  const to = LANGS[want] ? want : guess(), my = ++turn; if (to === cur) return;
  let next = null, font = null;
  if (to !== 'en') {
    try { next = new Book((await BOOKS[to]()).default, to); } catch (e) { console.warn('language', e); return; }
    font = await FONTS[to]?.().catch(() => null);
    if (my !== turn) return;
  }
  faces?.remove(); faces = null;
  if (font) { // last in the page, so these win over the faces in index.html; what's painted on canvases waits for them, but not for long
    faces = document.createElement('style'); faces.textContent = font.css; document.body.append(faces);
    await Promise.race([Promise.allSettled(font.names.map(f => document.fonts.load(f, font.sample))), new Promise(r => setTimeout(r, 2500))]); if (my !== turn) return;
  }
  watcher?.disconnect(); if (book) walk(document.body, back, backAttr);
  cur = to; book = next; document.documentElement.lang = TAG[to];
  if (book) {
    walk(document.body, text, attr);
    watcher ||= new MutationObserver(list => { for (const m of list) m.type === 'childList' ? m.addedNodes.forEach(n => walk(n, text, attr)) : m.type === 'characterData' ? text(m.target) : attr(m.target, m.attributeName); });
    watcher.observe(document.body, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTRS });
  }
  for (const f of onSwitch) f(cur);
}
