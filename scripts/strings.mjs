// Reads every piece of English out of the source: string literals and templates, cut the way the page shows them (one piece per
// run of text between HTML tags; a value dropped into a template is {}, a number is #). Used by i18n-check.mjs.
import { readFileSync, readdirSync } from 'node:fs';
import { parseAst } from 'vite';

const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(dir + '/' + e.name) : e.name.endsWith('.js') ? [dir + '/' + e.name] : []);
export const num = s => s.replace(/\d+(?:[.,:]\d+)*/g, '#');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' };
export const tidy = s => num(s.replace(/&(\w+);/g, (m, e) => ENT[e] ?? m).replace(/[\s\u00a0]+/g, ' ').trim());
const cut = s => s.split(/<[^>]*>/).map(tidy).filter(s => /\p{L}{2}/u.test(s.replace(/\{\}/g, '')));

export function sourceStrings(root = '.') {
  const out = []; // { text, file, line, by } by = the property, call or variable it sits in
  for (const file of files(root + '/src')) {
    if (/\/(i18n|engine|sfx|fonts)\//.test(file)) continue;
    const code = readFileSync(file, 'utf8'), at = []; for (let i = -1; (i = code.indexOf('\n', i + 1)) >= 0;) at.push(i);
    const line = p => { let a = 0, b = at.length; while (a < b) { const m = (a + b) >> 1; at[m] < p ? (a = m + 1) : (b = m); } return a + 1; };
    const add = (text, n, by) => { for (const t of cut(text)) out.push({ text: t, file: file.replace(root + '/', ''), line: line(n.start), by }); };
    const walk = (n, by) => {
      if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach(x => walk(x, by));
      switch (n.type) {
        case 'ImportDeclaration': case 'ExportAllDeclaration': return;
        case 'Literal': if (typeof n.value === 'string') add(n.value, n, by); return;
        case 'TemplateLiteral': add(n.quasis.map(q => q.value.cooked).join('{}'), n, by); return n.expressions.forEach(e => walk(e, by));
        case 'TaggedTemplateExpression': return;
        case 'Property': return walk(n.value, n.key.name || n.key.value || by);
        case 'CallExpression': case 'NewExpression': { const c = n.callee, name = c.property?.name || c.name || ''; walk(c, by); return n.arguments.forEach(a => walk(a, name + '()')); }
        case 'AssignmentExpression': walk(n.left, by); return walk(n.right, n.left.property?.name || n.left.name || by);
        case 'VariableDeclarator': return walk(n.init, n.id.name || by);
        case 'BinaryExpression': if (/^[!=]==?$/.test(n.operator)) return; // comparisons
      }
      for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end') walk(n[k], by);
    };
    walk(parseAst(code), '');
  }
  const html = readFileSync(root + '/index.html', 'utf8').replace(/<(script|style)[\s\S]*?<\/\1>/g, m => m.replace(/[^\n]/g, '')).replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ''));
  let pos = html.indexOf('<body'); for (const m of html.slice(pos).matchAll(/>([^<]+)</g)) for (const t of cut(m[1])) out.push({ text: t, file: 'index.html', line: html.slice(0, pos + m.index).split('\n').length, by: 'html' });
  return out;
}
