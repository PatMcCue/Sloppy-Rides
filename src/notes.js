import { prevCrumb } from './metrics.js';
// Notes for Claude: press N (or D-pad down on a pad) anywhere in a match, most usefully in Free drive. The game
// pauses, takes a screenshot of the view (HUD left out), and opens a note card with where you are. Type, press
// Enter, keep driving.
//
// Where a note goes:
//   - in the claude.ai artifact, the artifact's own database (`db`, collection `notes`) with the screenshot
//     uploaded through `assets`. Claude reads them from there with db_list / read_asset, and answers by writing
//     `status` ('seen' | 'fixed' | 'question') and `reply` back into the note: the answer shows on the note's
//     card in the game's notes list, live.
//   - anywhere else (the offline single file, CrazyGames, localhost), on this computer in IndexedDB. "Download
//     notes" saves them all, screenshots included, as one .json file to drop into the project.
// Notes kept locally while the artifact's database was unreachable are sent up the next time it answers.

const IDB = 'sloppy-notes', STORE = 'notes';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const STATUS = { new: 'Sent', seen: 'Seen', fixed: 'Fixed', question: 'Question back', wontfix: 'Left as is', local: 'On this computer' };

// ---------- local store (IndexedDB: notes + their screenshots as blobs) ----------
let idbP = null;
function idb() {
  if (idbP) return idbP;
  idbP = new Promise((ok, no) => { try { const r = indexedDB.open(IDB, 1); r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); } catch (e) { no(e); } });
  return idbP;
}
async function idbDo(mode, fn) { const d = await idb(); return new Promise((ok, no) => { const tx = d.transaction(STORE, mode), s = tx.objectStore(STORE), r = fn(s); tx.oncomplete = () => ok(r?.result); tx.onerror = () => no(tx.error); }); }
const localAll = () => idbDo('readonly', s => s.getAll()).catch(() => []);
const localPut = rec => idbDo('readwrite', s => s.put(rec));
const localDel = id => idbDo('readwrite', s => s.delete(id));

// ---------- the artifact's database and uploads, when this page runs as the claude.ai artifact ----------
const cloud = { db: null, assets: null, tried: false, state: 'looking', notes: [], unsub: null };
async function findCloud() {
  if (cloud.tried) return; cloud.tried = true;
  // window.claude turns up a little after the page starts, if it turns up at all
  for (let i = 0; i < 20 && !window.claude?.use; i++) await new Promise(r => setTimeout(r, 500));
  if (!window.claude?.use) { cloud.state = 'off'; paint(); return; }
  try {
    const [db, assets] = await Promise.all([window.claude.use('db'), window.claude.use('assets')]);
    if (!db) { cloud.state = 'off'; paint(); return; }
    cloud.db = db; cloud.assets = assets; cloud.state = 'on';
    cloud.unsub = db.collection('notes').orderBy('at', 'desc').limit(300).onSnapshot(s => { cloud.notes = s.docs.map(d => ({ id: d.id, ...d.data() })); paint(); }, e => { console.warn('notes feed', e); cloud.state = 'error'; paint(); });
    syncLocal();
    // the last visit was killed (a phone out of memory): file what it was doing, for Claude to read (collection crashes)
    if (prevCrumb) db.collection('crashes').doc('c-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6))
      .set({ ...prevCrumb, at: Date.now(), ua: navigator.userAgent, screen: `${screen.width}x${screen.height}@${devicePixelRatio}`, mem: navigator.deviceMemory || null }).catch(e => console.warn('crash note', e));
  } catch (e) { console.warn('notes cloud', e); cloud.state = 'off'; }
  paint();
}
async function upload(blob) {
  if (!cloud.assets || !blob) return null;
  try { const a = await cloud.assets.upload(blob); return { id: a.id, url: a.url }; } catch (e) { console.warn('shot upload', e); return null; }
}
async function sendUp(rec, blob) {
  const shot = await upload(blob);
  const body = { ...rec, status: 'new', reply: '' }; delete body.local;
  if (shot) { body.shot = shot.id; body.shotUrl = shot.url; }
  await cloud.db.collection('notes').doc(rec.id).set(body);
}
// anything kept on this computer goes up once there is an inbox: unsent notes, and ones written in a copy that had none
async function syncLocal() {
  if (!cloud.db) return;
  for (const r of await localAll()) { try { const { blob, ...rec } = r; delete rec.unsent; await sendUp(rec, blob); await localDel(r.id); } catch (e) { console.warn('note sync', e); return; } }
  refreshLocal();
}

// ---------- the screenshot: grabbed straight after a frame is drawn (the WebGL canvas keeps nothing after that) ----------
function grab(canvas) {
  const w = Math.min(1600, canvas.width), h = Math.round(canvas.height * w / canvas.width);
  const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(canvas, 0, 0, w, h);
  return new Promise(ok => c.toBlob(b => ok(b), 'image/jpeg', .86));
}

// ---------- the card ----------
let el = null, ui = {}, draft = false, shotP = null, shot = null, shotUrl = '', where = null, view = 'write', hooks = {}, localList = [], toastT = 0;
export const notes = {
  open: false, want: false,
  get cloud() { return cloud.state; },
  get list() { return cloud.notes; },
  setHooks(h) { hooks = h; },
  init() { findCloud(); refreshLocal(); },
  // ask for a note: the shot is taken after the next frame is drawn (app.js calls notes.frameDrawn)
  request() { if (this.open) return; this.want = true; },
  async frameDrawn(canvas) {
    if (!this.want) return; this.want = false;
    where = hooks.where?.() || {};
    this.open = true; build(); view = 'write'; shot = null; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = '';
    el.hidden = false; paint(); ui.text.value = ''; setTimeout(() => ui.text.focus(), 0);
    hooks.paused?.(true);
    draft = true; shotP = grab(canvas).catch(e => { console.warn('note shot', e); return null; });
    const b = await shotP; if (b && this.open && draft) { shot = b; shotUrl = URL.createObjectURL(b); paint(); }
  },
  showList() { if (!this.open) { where = hooks.where?.() || {}; this.open = true; build(); el.hidden = false; hooks.paused?.(true); } view = 'list'; refreshLocal(); paint(); },
  close() { if (!this.open) return; this.open = false; el.hidden = true; if (shotUrl) URL.revokeObjectURL(shotUrl); shotUrl = ''; shot = null; draft = false; ui.text?.blur(); window.dispatchEvent(new Event('blur')); hooks.paused?.(false); }, // the blur lets go of every held key
  pad(n) { if (n.back || n.start) this.close(); else if (n.ok) view === 'write' ? this.save() : this.close(); }, // from a controller: confirm saves (or leaves the list), back leaves. It used to have no way out
  async save() {
    const text = ui.text.value.trim(); if (!text) { this.close(); return; }
    const now = new Date(), id = 'n-' + now.toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
    const rec = { id, text, at: now.toISOString(), ...where };
    const blob = shot || await shotP; shot = null; this.close(); // the shot may still be encoding if Enter came quickly
    toast('Saving note…');
    if (cloud.db) {
      try { await sendUp(rec, blob); toast('Note sent ✓'); return; } catch (e) { console.warn('note send', e); }
      await localPut({ ...rec, blob, unsent: true }).catch(() => {}); toast('Couldn’t send it: kept on this computer, will send later'); refreshLocal(); return;
    }
    try { await localPut({ ...rec, blob, local: true }); toast(`Note saved on this computer (${(await localAll()).length} so far)`); } catch (e) { toast('Couldn’t save the note'); }
    refreshLocal();
  },
};

async function refreshLocal() { const all = await localAll(); for (const n of localList) if (n._url) URL.revokeObjectURL(n._url); localList = all.sort((a, b) => b.at < a.at ? -1 : 1).map(n => ({ ...n, _url: n.blob ? URL.createObjectURL(n.blob) : '' })); paint(); }

function toast(s) {
  build(); ui.toast.textContent = s; ui.toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => ui.toast.classList.remove('on'), 2600);
}

function build() {
  if (el) return;
  const css = document.createElement('style'); css.textContent = `
#notes{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;background:#0008;font:15px/1.4 Rubik,system-ui,sans-serif;color:#f6ecd6}
#notes[hidden]{display:none}
#notes .card{width:min(860px,94vw);max-height:92vh;display:flex;flex-direction:column;gap:10px;padding:16px 18px;box-sizing:border-box;background:#1b1220f2;border:3px solid #ffc928;border-radius:14px;box-shadow:0 18px 60px #000c}
#notes h2{margin:0;font:400 20px Bungee,sans-serif;color:#ffc928;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}
#notes h2 small{font:600 12px Rubik,sans-serif;color:#f6ecd6aa;letter-spacing:.02em}
#notes .shot{width:100%;aspect-ratio:16/9;max-height:42vh;object-fit:contain;background:#000;border-radius:8px;border:1px solid #fff2}
#notes textarea{width:100%;min-height:86px;box-sizing:border-box;resize:vertical;padding:10px 12px;font:16px/1.4 Rubik,sans-serif;color:#1d1410;background:#efe3c8;border:0;border-radius:8px;outline:3px solid transparent}
#notes textarea:focus{outline-color:#ffc928}
#notes .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#notes button{font:700 13px Rubik,sans-serif;padding:8px 12px;border-radius:8px;border:2px solid #f6ecd655;background:#2a1d30;color:#f6ecd6;cursor:pointer}
#notes button:hover{border-color:#ffc928}
#notes button.ngo{background:#d8352a;border-color:#ffc928}
#notes .grow{flex:1}
#notes .hint{font-size:12px;opacity:.7}
#notes .list{overflow:auto;display:flex;flex-direction:column;gap:8px;padding-right:4px}
#notes .item{display:grid;grid-template-columns:200px 1fr;gap:12px;padding:8px;border-radius:10px;background:#ffffff0d}
#notes .item img{width:200px;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:#000;cursor:zoom-in}
#notes .item .meta{font-size:12px;opacity:.7}
#notes .item .txt{white-space:pre-wrap;margin:2px 0 4px}
#notes .item .reply{white-space:pre-wrap;margin:4px 0;padding:6px 9px;border-left:3px solid #57e08a;background:#57e08a14;border-radius:4px}
#notes .nchip{display:inline-block;font:700 11px Rubik,sans-serif;padding:1px 7px;border-radius:99px;background:#ffffff1f;margin-right:6px}
#notes .nchip.fixed{background:#2e8b3a}#notes .nchip.question{background:#b8781a}#notes .nchip.seen{background:#2b6fb3}#notes .nchip.local,#notes .nchip.unsent{background:#6a4a7a}
#notes .item .row button{padding:4px 9px;font-size:12px}
#notes .big{position:fixed;inset:0;z-index:61;background:#000e;display:flex;align-items:center;justify-content:center;cursor:zoom-out}
#notes .big img{max-width:96vw;max-height:94vh}
#notesToast{position:fixed;left:50%;top:14px;transform:translate(-50%,-30px);opacity:0;z-index:62;padding:8px 14px;border-radius:10px;background:#1b1220ee;border:2px solid #ffc928;color:#f6ecd6;font:600 14px Rubik,sans-serif;transition:.25s;pointer-events:none}
#notesToast.on{opacity:1;transform:translate(-50%,0)}`;
  document.head.append(css);
  el = document.createElement('div'); el.id = 'notes'; el.hidden = true;
  el.innerHTML = `<div class="card"><h2><span id="nTitle">Note for the developer</span><small id="nWhere"></small></h2><div id="nBody"></div></div>`;
  document.body.append(el);
  ui.toast = Object.assign(document.createElement('div'), { id: 'notesToast' }); document.body.append(ui.toast);
  ui.title = el.querySelector('#nTitle'); ui.where = el.querySelector('#nWhere'); ui.body = el.querySelector('#nBody');
  // the write view keeps one textarea for good (rebuilding it would drop what's typed)
  ui.write = document.createElement('div'); ui.write.style.cssText = 'display:flex;flex-direction:column;gap:10px';
  ui.write.innerHTML = `<img class="shot" alt="screenshot of this view"><textarea placeholder="What needs fixing here? (Enter saves, Shift+Enter for a new line, Esc cancels)"></textarea>
    <div class="row"><button class="ngo" data-a="save">Save note ⏎</button><button data-a="close">Cancel</button><span class="grow"></span><span id="nFree" class="row"></span><button data-a="list">All notes</button></div><div class="hint" id="nCloud"></div>`;
  ui.text = ui.write.querySelector('textarea'); ui.img = ui.write.querySelector('.shot'); ui.free = ui.write.querySelector('#nFree'); ui.cloud = ui.write.querySelector('#nCloud');
  ui.listV = document.createElement('div'); ui.listV.style.cssText = 'display:flex;flex-direction:column;gap:10px;min-height:0';
  el.addEventListener('click', e => {
    const b = e.target.closest('button'), img = e.target.closest('.item img');
    if (img) { const big = document.createElement('div'); big.className = 'big'; big.innerHTML = `<img src="${esc(img.src)}">`; big.onclick = () => big.remove(); el.append(big); return; }
    if (e.target === el) { notes.close(); return; }
    if (!b) return; const a = b.dataset.a, id = b.dataset.id;
    if (a === 'save') notes.save(); else if (a === 'close') notes.close(); else if (a === 'list') { view = 'list'; refreshLocal(); paint(); } else if (a === 'write') { if (!draft) { notes.close(); notes.request(); return; } view = 'write'; paint(); setTimeout(() => ui.text.focus(), 0); }
    else if (a === 'goto') { const n = [...cloud.notes, ...localList].find(x => x.id === id); if (n) { notes.close(); hooks.goto?.(n); } }
    else if (a === 'del') { const n = cloud.notes.find(x => x.id === id); if (n && cloud.db) cloud.db.collection('notes').doc(id).delete().catch(err => console.warn(err)); else localDel(id).then(refreshLocal); }
    else if (a === 'download') download();
    else if (hooks.button) { hooks.button(a); setTimeout(paint, 0); }
  });
  // while the card is open it gets the keyboard: nothing reaches the truck or the menus
  addEventListener('keydown', e => {
    if (!notes.open) return;
    if (el.querySelector('.big') && e.code === 'Escape') { el.querySelector('.big').remove(); e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.code === 'Escape') { notes.close(); e.preventDefault(); }
    else if (e.code === 'Enter' && !e.shiftKey && e.target === ui.text) { notes.save(); e.preventDefault(); }
    e.stopImmediatePropagation();
  }, true);
  addEventListener('keyup', e => { if (notes.open) e.stopImmediatePropagation(); }, true);
}

function whereLine(w) {
  if (!w) return '';
  const p = w.pos ? ` · ${w.pos.map(v => Math.round(v)).join(', ')}` : '';
  return `${w.levelName || w.level || ''}${p}${w.tod ? ' · ' + w.tod : ''}${w.storm ? ' · storm' : ''}`;
}
function cloudLine() {
  return cloud.state === 'on' ? 'Notes go straight to the developer. Answers show up in All notes.'
    : cloud.state === 'looking' ? 'Connecting to the notes inbox…'
    : 'Offline copy: notes stay on this computer. Use All notes → Download notes to send them.';
}

function paint() {
  if (!el || el.hidden) return;
  ui.where.textContent = whereLine(where);
  if (view === 'write') {
    ui.title.textContent = 'Note for the developer';
    if (ui.body.firstChild !== ui.write) ui.body.replaceChildren(ui.write);
    if (shotUrl) ui.img.src = shotUrl; ui.img.style.visibility = shotUrl ? '' : 'hidden';
    ui.free.innerHTML = (hooks.freeButtons?.() || []).map(([a, label]) => `<button data-a="${esc(a)}">${esc(label)}</button>`).join('');
    ui.cloud.textContent = cloudLine();
    return;
  }
  ui.title.textContent = 'Notes for the developer';
  const mine = [...cloud.notes.map(n => ({ ...n, _url: n.shotUrl && /^(https:\/\/|\/_blob\/)/.test(n.shotUrl) ? n.shotUrl : n.shot ? '/_blob/' + n.shot : '' })),
    ...localList.map(n => ({ ...n, status: n.unsent ? 'unsent' : 'local' }))].sort((a, b) => b.at < a.at ? -1 : 1);
  const open = mine.filter(n => n.status !== 'fixed').length;
  const items = mine.map(n => {
    const st = n.status || 'new', when = new Date(n.at);
    return `<div class="item">${n._url ? `<img src="${esc(n._url)}" alt="">` : '<div></div>'}<div>
      <div class="meta"><span class="nchip ${esc(st)}">${esc(st === 'unsent' ? 'Waiting to send' : STATUS[st] || st)}</span>${esc(when.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))} · ${esc(whereLine(n))}</div>
      <div class="txt">${esc(n.text)}</div>${n.reply ? `<div class="reply"><b>Reply:</b> ${esc(n.reply)}</div>` : ''}
      <div class="row">${n.pos && hooks.goto ? `<button data-a="goto" data-id="${esc(n.id)}">Drive there</button>` : ''}<button data-a="del" data-id="${esc(n.id)}">Delete</button></div></div></div>`;
  }).join('');
  ui.listV.innerHTML = `<div class="row"><button class="ngo" data-a="write">${draft ? 'Back to my note' : 'New note'}</button><button data-a="close">Back to driving</button><span class="grow"></span>${localList.length ? '<button data-a="download">Download notes</button>' : ''}<span class="hint">${mine.length} notes · ${open} open</span></div>
    <div class="hint">${esc(cloudLine())}</div><div class="list">${items || '<p class="hint">No notes yet. Press N (D-pad down on a controller) while driving to write one.</p>'}</div>`;
  if (ui.body.firstChild !== ui.listV) ui.body.replaceChildren(ui.listV);
}

// one .json with everything, screenshots inlined, for the offline copy
async function download() {
  const all = await localAll(), out = [];
  for (const n of all) { const { blob, ...rec } = n; let shot = ''; if (blob) shot = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); out.push({ ...rec, shot }); }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ game: 'Sloppy Rides', notes: out }, null, 1)], { type: 'application/json' }));
  a.download = `sloppy-rides-notes-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove();
}
