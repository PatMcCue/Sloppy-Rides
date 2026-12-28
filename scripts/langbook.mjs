// src/i18n/lines.txt holds every line of the game in every language; a player only needs their own. `lines.txt?book=es` is that file cut down to
// English -> one language, as [english, translation] pairs, so each language is a download of its own (i18n.js BOOKS).
import { readFileSync } from 'node:fs';

export const CODES = ['es', 'zh', 'id', 'vi', 'ja', 'pt', 'tr'];
export function parseLines(txt) { // -> [{ en, es, zh, ..., made }]
  const out = [], line = new RegExp(`^(en\\*?|${CODES.join('|')}): (.*)$`); let e = null;
  for (const l of txt.split('\n')) { const m = line.exec(l); if (!m) continue; if (m[1].startsWith('en')) out.push(e = { en: m[2], made: m[1] === 'en*' }); else e[m[1]] = m[2]; }
  return out;
}
export const langBook = () => ({
  name: 'lang-book', enforce: 'pre',
  load(id) {
    const [file, query] = id.split('?'), to = new URLSearchParams(query).get('book'); if (!to || !file.endsWith('lines.txt')) return;
    this.addWatchFile(file);
    const pairs = parseLines(readFileSync(file, 'utf8')).filter(l => l[to]).map(l => [l.en, l[to]]);
    return { code: `export default JSON.parse(${JSON.stringify(JSON.stringify(pairs))})`, map: null };
  },
});
