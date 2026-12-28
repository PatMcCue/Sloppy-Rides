// Phones and tablets: an on-screen driving kit, and a UI that shrinks to fit a small landscape screen.
//   Left thumb: a floating stick wherever it lands. Up drives, down reverses, sideways steers (and keeps you rolling).
//   Right thumb: Fire 1 (big), Fire 2, signature move, boost, drift (handbrake), flip. Pause up top.
// The kit only shows in a match, only on touch screens, and steps aside when a controller is plugged in.
// Add ?touch to the address to try it with a mouse on a desktop.

const html = document.documentElement;
const forced = /[?&]touch\b/.test(location.search);
const coarse = matchMedia('(pointer: coarse)');
const STICK_R = 58; // px of thumb travel for full lock

export const touch = {
  // touch UI on: a phone/tablet, or someone just touched the screen
  on: forced || coarse.matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches),
  state: { steer: 0, throttle: 0, fire1: false, fire2: false, special: false, boost: false, brake: false, flip: false },
  at: 0, // when a finger last landed
  tap: false, // a touch landed this frame (skips the intro)
  pauseHit: false,
  shown: false,
};
const S = touch.state;
let tapped = false;

function setMode(on) { touch.on = on; html.classList.toggle('touch', on); }
setMode(touch.on);
addEventListener('touchstart', () => { touch.at = performance.now(); if (!touch.on) setMode(true); }, { passive: true, capture: true });
// iOS plays Web Audio through the ringer switch unless told this is playback
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
// iOS only counts touchend/click as a gesture that may start audio; app.js hooks those too
document.addEventListener('gesturestart', e => e.preventDefault()); // no pinch-zoom on iOS
document.addEventListener('dblclick', e => e.preventDefault());

// ---------- the kit ----------
const kit = document.createElement('div'); kit.id = 'touchKit';
kit.innerHTML = `
  <div class="tzone" id="tzStick"><div class="tbase"><div class="tnub"></div></div><span class="thelp">Drag to drive</span></div>
  <button class="tb tpause" data-k="pause" aria-label="Pause">II</button>
  <button class="tb big" data-k="fire1"><b>Fire</b><small></small></button>
  <button class="tb" data-k="fire2"><b>Fire 2</b><small></small></button>
  <button class="tb sig" data-k="special"><b>Special</b><small></small></button>
  <button class="tb boost" data-k="boost"><b>Boost</b></button>
  <button class="tb drift" data-k="brake"><b>Drift</b></button>
  <button class="tb flip" data-k="flip"><b>Flip</b></button>`;
const css = document.createElement('style');
css.textContent = `
#touchKit{position:fixed;inset:0;z-index:20;display:none;touch-action:none;-webkit-touch-callout:none;pointer-events:none}
#touchKit.on{display:block}
#touchKit .tzone{position:absolute;left:0;top:18%;bottom:0;width:46%;pointer-events:auto;touch-action:none}
#touchKit .tbase{position:absolute;width:${STICK_R * 2 + 20}px;height:${STICK_R * 2 + 20}px;margin:-${STICK_R + 10}px 0 0 -${STICK_R + 10}px;border-radius:50%;
  background:radial-gradient(circle,#0000 52%,#f6ecd622 53%,#f6ecd622 100%);border:2px solid #f6ecd655;left:calc(env(safe-area-inset-left) + 190px);top:calc(100% - 110px);opacity:.55;transition:opacity .2s}
#touchKit .tzone.used:not(.live) .tbase{opacity:0}
#touchKit .tzone.live .tbase{opacity:1;transition:none}
#touchKit .tnub{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;background:#f6ecd6dd;box-shadow:0 3px 10px #0008,inset 0 -4px 0 #0003}
#touchKit .thelp{position:absolute;left:calc(env(safe-area-inset-left) + 190px);bottom:22px;transform:translateX(-50%);font:600 12px Rubik,sans-serif;color:#f6ecd6aa;text-shadow:0 1px 2px #000;white-space:nowrap}
#touchKit .tzone.used .thelp{display:none}
#touchKit .tb{position:absolute;pointer-events:auto;touch-action:none;border-radius:50%;width:64px;height:64px;display:grid;place-content:center;text-align:center;
  background:#140d18aa;border:3px solid #f6ecd699;color:#f6ecd6;font:400 12px/1 Bungee,sans-serif;box-shadow:0 4px 12px #0007;-webkit-tap-highlight-color:transparent}
#touchKit .tb small{display:block;margin:3px auto 0;font:700 10px/1.1 Rubik,sans-serif;opacity:.85;max-width:60px;max-height:2.3em;overflow:hidden}
#touchKit .tb.big small{max-width:76px}
#touchKit .tb.down{background:#ffc928cc;color:#1d1410;border-color:#fff6c0;transform:scale(.94)}
#touchKit .tb.empty{opacity:.45}
#touchKit .tb.big{width:92px;height:92px;font-size:15px;border-color:#d8352a;background:#5a1410bb;right:calc(env(safe-area-inset-right) + 22px);bottom:30px}
#touchKit [data-k=fire2]{right:calc(env(safe-area-inset-right) + 128px);bottom:20px;border-color:#d8352a}
#touchKit .tb.sig{right:calc(env(safe-area-inset-right) + 36px);bottom:136px;border-color:#ff7a6a}
#touchKit .tb.boost{right:calc(env(safe-area-inset-right) + 118px);bottom:100px;border-color:#2bb3a8;width:58px;height:58px}
#touchKit .tb.drift{right:calc(env(safe-area-inset-right) + 206px);bottom:22px;width:54px;height:54px;font-size:11px}
#touchKit .tb.flip{right:calc(env(safe-area-inset-right) + 196px);bottom:96px;width:44px;height:44px;font-size:10px;opacity:.8}
#touchKit .tpause{left:50%;top:max(8px,env(safe-area-inset-top));margin-left:-22px;width:44px;height:44px;font:700 15px Rubik,sans-serif;border-radius:12px;opacity:.8}
html.touch #hud .wpn{display:none}
html.touch #hud .rhint:not(.ping){display:none}
html.touch #hud .scr{left:18px;top:112px;bottom:auto;font-size:16px}html.touch #hud .rhint{top:136px}html.touch #hud .scr small{display:none} /* clear of the drive stick */
html.touch .hints{display:none}
html.lots6 #levels .cards{top:calc(50% + 34px);gap:10px 18px}
html.lots6 .postcard{width:min(calc(17*var(--vw)),calc((100*var(--vh) - 330px) * .6),250px);padding:7px 7px 9px}
html.lots6 .postcard canvas{aspect-ratio:16/9;object-fit:cover}
html.lots6 .postcard h3{font-size:15px;margin-top:5px}
html.lots6 .postcard p{display:none}html.lots6 .postcard p.need{display:block;font-size:11.5px;margin-top:2px}
html.short .postcard{padding:7px 7px 9px}
html.short .postcard h3{font-size:14px;margin-top:5px}
html.short .postcard p{display:none}
html.short #pause .board{width:min(720px,calc(92*var(--vw)));padding:16px 22px}html.short #pause .ctl{grid-template-columns:auto 1fr auto 1fr}html.short #pause h2{margin-bottom:4px}
html.short .chalk{max-height:calc(92*var(--vh));padding:12px 22px 14px}html.short .chalk h2{margin-bottom:4px}html.short .chalk .rule{min-height:36px;padding:3px 12px}html.short .chalk .note{min-height:0;margin:6px 4px 8px}
html.short .tickets{width:min(760px,calc(100*var(--vw) - 380px));grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}
html.touch .plank.tback{pointer-events:auto;cursor:pointer}
html.touch .plank.tback::before{content:'‹ ';opacity:.8}
#rotate{display:none;position:fixed;inset:0;z-index:50;background:#140d18;color:#f6ecd6;place-content:center;text-align:center;padding:24px;font:600 16px/1.4 Rubik,sans-serif}
#rotate b{display:block;font:400 26px/1.1 Bungee,sans-serif;color:#ffc928;margin:14px 0 8px}
#rotate .ph{width:56px;height:96px;margin:0 auto;border:5px solid #f6ecd6;border-radius:12px;animation:turn 2s ease-in-out infinite}
@keyframes turn{0%,20%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}
@media (orientation:portrait) and (max-width:820px){html.touch #rotate{display:grid}}
`;
document.head.appendChild(css);
const rot = document.createElement('div'); rot.id = 'rotate';
rot.innerHTML = '<div class="ph"></div><b>Turn it sideways</b>A food truck doesn\'t fit the tall way. Neither does this game.';

const btns = {};
function bindButtons() {
  for (const b of kit.querySelectorAll('.tb')) {
    const k = b.dataset.k; btns[k] = b;
    const up = e => { if (e && b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId); b.classList.remove('down'); if (k in S) S[k] = false; };
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); tapped = true; b.setPointerCapture?.(e.pointerId); b.classList.add('down');
      if (k === 'pause') touch.pauseHit = true; else S[k] = true;
      try { navigator.vibrate?.(8); } catch (err) { /* no haptics */ }
    });
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', () => up());
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
}

// the floating stick: lands under the thumb, tracks it, snaps home on release
function bindStick() {
  const zone = kit.querySelector('#tzStick'), base = zone.querySelector('.tbase'), nub = zone.querySelector('.tnub');
  let id = null, ox = 0, oy = 0;
  const home = () => { base.style.left = base.style.top = ''; nub.style.transform = ''; zone.classList.remove('live'); S.steer = S.throttle = 0; id = null; };
  zone.addEventListener('pointerdown', e => {
    if (id !== null) return; e.preventDefault(); tapped = true; id = e.pointerId; zone.setPointerCapture?.(id);
    const r = zone.getBoundingClientRect(); ox = e.clientX; oy = e.clientY;
    base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px'; zone.classList.add('live', 'used');
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy; const d = Math.hypot(dx, dy);
    if (d > STICK_R) {
      // drag past the rim and the stick follows the thumb, so a drifting thumb never runs out of travel
      const k = (d - STICK_R) / d; ox += dx * k; oy += dy * k; dx *= 1 - k; dy *= 1 - k;
      const r = zone.getBoundingClientRect(); base.style.left = (ox - r.left) + 'px'; base.style.top = (oy - r.top) + 'px';
    }
    nub.style.transform = `translate(${dx}px,${dy}px)`;
    const x = dx / STICK_R, y = -dy / STICK_R, dz = v => Math.abs(v) < .12 ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - .12) / .78);
    S.steer = -dz(x);
    let th = dz(y * 1.25);
    // pushing mostly sideways still drives forward: a thumb rarely holds a perfect "up and a bit left"
    if (Math.abs(x) > .35 && y > -.45) th = Math.max(th, .7);
    S.throttle = Math.max(-1, Math.min(1, th));
  });
  const end = e => { if (e.pointerId === id) home(); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end); zone.addEventListener('lostpointercapture', end);
}

addEventListener('DOMContentLoaded', () => { document.body.append(kit, rot); bindButtons(); bindStick(); });
if (document.readyState !== 'loading') { document.body.append(kit, rot); bindButtons(); bindStick(); }

// show the kit in a match; let go of everything when it hides (a held finger shouldn't keep firing behind the pause menu)
touch.show = on => {
  on = on && touch.on;
  if (on === touch.shown) return; touch.shown = on; kit.classList.toggle('on', on);
  // the pause button sits just right of the health panel, clear of the kill feed up the middle
  placed = false;
  if (!on) { for (const k in S) S[k] = typeof S[k] === 'number' ? 0 : false; kit.querySelectorAll('.down').forEach(b => b.classList.remove('down')); }
};
// Android: going full screen hides the address bar and pins landscape. Needs a tap, so it rides on the title buttons.
addEventListener('click', e => {
  if (!touch.on || document.fullscreenElement || !e.target.closest?.('#tPlay,#tSingle,#tMulti,#mQuick,#mTour')) return;
  const el = document.documentElement; if (!el.requestFullscreen || !document.fullscreenEnabled) return;
  el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => { /* iPhone Safari and framed pages can't */ });
}, true);
// read once per frame by input.poll
let placed = false; addEventListener('resize', () => { placed = false; });
function placePause() { const hp = document.querySelector('#hud > .hp')?.getBoundingClientRect(); if (!btns.pause || !hp?.width) return; Object.assign(btns.pause.style, { left: hp.right + 10 + 'px', top: hp.top + 'px', marginLeft: '0' }); placed = true; }
touch.read = () => { if (touch.shown && !placed) placePause(); touch.tap = tapped; tapped = false; return touch.shown ? S : null; };
// weapon names and ammo on the fire buttons (the desktop weapon panel is hidden on touch)
touch.label = (k, text, empty) => { const b = btns[k]; if (!b) return; const s = b.querySelector('small'); if (s && b._label !== text) s.textContent = b._label = text; b.classList.toggle('empty', !!empty); };

// ---------- fit the UI ----------
// The menus and HUD are laid out for a laptop screen. On a phone they're drawn at a virtual size of at least
// 1000 x 560 and scaled down, so nothing overlaps or runs off the edge. vw/vh in the stylesheet are --vw/--vh,
// which follow the virtual size. The safe area keeps the HUD clear of a notch.
const probe = document.createElement('div');
probe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
export function fitUI() {
  if (!probe.isConnected) document.body.appendChild(probe);
  const cs = getComputedStyle(probe), px = v => parseFloat(v) || 0;
  const l = px(cs.paddingLeft), r = px(cs.paddingRight), t = px(cs.paddingTop), b = px(cs.paddingBottom);
  const W = innerWidth - l - r, H = innerHeight - t - b, s = Math.min(1, W / 1000, H / 560), vw = W / s, vh = H / s;
  const ui = document.getElementById('ui'); if (!ui) return;
  html.style.setProperty('--vw', vw / 100 + 'px'); html.style.setProperty('--vh', vh / 100 + 'px');
  ui.style.cssText = `left:${l}px;top:${t}px;width:${vw}px;height:${vh}px;transform:${s < 1 ? `scale(${s})` : 'none'}`;
  html.classList.toggle('narrow', vw < vh); // portrait desktop windows stack the menus
  html.classList.toggle('short', vh < 640 && vw / vh > 1.6); // phone landscape: wider, shorter menu grids
  html.classList.toggle('lots6', vh < 1000 && vw / vh > 1.2); // three rows of four on a laptop screen: smaller, wider-cropped postcards without the blurbs
  touch.uiScale = s;
}
addEventListener('resize', fitUI); addEventListener('orientationchange', () => setTimeout(fitUI, 300));
