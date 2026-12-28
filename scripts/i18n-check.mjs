// npm run i18n: which lines of the game are missing in one of the languages, and which translations have lost their English line.
// A reworded English line shows up in both lists, side by side when they look alike: put the new English over the old in src/i18n/lines.txt
// and redo the lines under it. `npm run i18n -- --ok` files everything still listed as new under "not for translating" (src/i18n/ignore.txt:
// colours, debug readouts, painted signs), so read the list first.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { sourceStrings } from './strings.mjs';
import { norm } from '../src/i18n.js';
import { CODES, parseLines } from './langbook.mjs';

const IGNORE = 'src/i18n/ignore.txt';
const lines = parseLines(readFileSync('src/i18n/lines.txt', 'utf8')), src = sourceStrings();
const ignore = new Set(existsSync(IGNORE) ? readFileSync(IGNORE, 'utf8').split('\n') : []);
const have = new Set(lines.map(l => l.en)), low = new Set(lines.map(l => l.en.toLowerCase())), inCode = new Map(src.map(s => [s.text, s]));
let bad = 0; const say = (head, list) => { if (!list.length) return; console.log(`\n${head} (${list.length})`); list.forEach(x => console.log('  ' + x)); };

const seen = new Set(), wrong = [];
for (const l of lines) {
  if (seen.has(l.en)) wrong.push(`twice: ${l.en}`); seen.add(l.en);
  if (norm(l.en) !== l.en) wrong.push(`write numbers as #: ${l.en}`);
  for (const k of CODES) {
    if (!l[k]) { wrong.push(`no ${k}: ${l.en}`); continue; }
    for (const [what, re] of [['#', /#/], ['{}', /\{\d?\}/]]) if (!/#\d|\{\d\}/.test(l[k]) && re.test(l[k]) && l.en.split(re).length !== l[k].split(re).length) wrong.push(`${k} has a different number of ${what}: ${l.en}`);
  }
}
const fresh = [...inCode.values()].filter(s => !have.has(s.text) && !low.has(s.text.toLowerCase()) && !ignore.has(s.text));
const gone = lines.filter(l => !l.made && !inCode.has(l.en)).map(l => l.en);
const words = s => new Set(s.toLowerCase().match(/\p{L}+/gu) || []);
const near = s => { const a = words(s); let best = null, top = .4; for (const g of gone) { const b = words(g), k = [...a].filter(x => b.has(x)).length / Math.max(a.size, b.size, 1); if (k > top) { top = k; best = g; } } return best; };
if (process.argv.includes('--ok')) { writeFileSync(IGNORE, [...ignore, ...fresh.map(s => s.text)].filter((x, i, l) => x && l.indexOf(x) === i && inCode.has(x)).sort().join('\n') + '\n'); console.log(`${fresh.length} filed as not for translating`); process.exit(); }
say('Mistakes in lines.txt', wrong);
say('English with no translation yet', fresh.map(s => { const g = near(s.text); return `${s.file}:${s.line}  ${s.text}${g ? `\n      was: ${g}` : ''}`; }));
say('Translated, but this English is no longer in the game', gone);
if (!wrong.length && !fresh.length && !gone.length) console.log(`All ${lines.length} lines are there in ${CODES.join(', ')}.`); else bad = 1;
process.exit(bad);
