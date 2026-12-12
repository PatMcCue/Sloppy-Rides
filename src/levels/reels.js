// The Twin Spud's film library: cheap, cheerful features from studios nobody has heard of, drawn on a canvas at
// eight frames a second like a bargain-bin cartoon. Every one is an original riff on a drive-in genre cliché (the
// thing in the water, the monster in the city, the bridge jump, the saucer over the farm), with made-up titles and
// no real characters, logos or shots lifted from any actual film.
// reel() returns a projector: call it with (ctx, w, h, t) and it plays the features in a shuffled order, each with
// its title card, then a leader countdown between reels. Film grain, gate weave and scratches go on top.
import { words } from './lkit.js';

const TAU = Math.PI * 2;
const sky = (c, w, h, a, b) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, w, h); };
const disc = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
const line = (c, pts, col, lw = 3) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); };
const caption = (c, w, h, s) => { c.font = 'italic 700 15px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#000a'; c.fillText(s, w / 2 + 1, h - 9); c.fillStyle = '#fff'; c.fillText(s, w / 2, h - 10); };
const skyline = (c, w, h, col, seed = 1, lit = '#ffd86a') => {
  for (let i = 0; i < 16; i++) { const bh = 26 + ((i * 37 * seed) % 64), bx = i * w / 16; c.fillStyle = col; c.fillRect(bx, h - bh - 18, w / 16 - 3, bh + 18);
    c.fillStyle = lit; for (let k = 0; k < 6; k++) if ((i * 3 + k * seed) % 4) c.fillRect(bx + 5 + (k % 2) * 13, h - bh - 10 + Math.floor(k / 2) * 13, 5, 6); }
};

// ---------------- the features ----------------
// Each: { title, tag, studio, len (s), draw(c, w, h, u = 0..1 through the scene, f = frame time) }
const FEATURES = [
  { title: 'THE DEEP END', tag: 'This summer, check under the inner tube.', studio: 'BRINE BROTHERS PICTURES', len: 11,
    draw(c, w, h, u, f) { // a swimmer in an inner tube, a fin circling closer and closer
      sky(c, w, h, '#ffb35a', '#ff7a5a'); disc(c, w * .82, h * .3, 26, '#fff2b0');
      const sea = h * .48; c.fillStyle = '#1d5a8a'; c.fillRect(0, sea, w, h - sea);
      for (let r = 0; r < 6; r++) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, sea + 10 + r * 20 + Math.sin(x * .05 + f * 3 + r) * 3); c.stroke(); }
      const sx = w * .5, sy = h * .7 + Math.sin(f * 2) * 3; // the swimmer: inner tube, head, waving arms
      c.fillStyle = '#ff5a8a'; c.beginPath(); c.ellipse(sx, sy, 30, 10, 0, 0, TAU); c.fill(); c.fillStyle = '#1d5a8a'; c.beginPath(); c.ellipse(sx, sy - 1, 15, 4, 0, 0, TAU); c.fill();
      disc(c, sx, sy - 16, 9, '#f2c49a'); c.fillStyle = '#ffd84a'; c.fillRect(sx - 9, sy - 26, 18, 5); // swim cap
      line(c, [[sx - 8, sy - 10], [sx - 22, sy - 26 - Math.sin(f * 9) * 6]], '#f2c49a', 4); line(c, [[sx + 8, sy - 10], [sx + 20, sy - 22]], '#f2c49a', 4);
      const R = 190 * (1 - u * .8), a = f * 1.4, fx = sx + Math.cos(a) * R, fy = sy + Math.sin(a) * R * .22 + 4; // closer every lap
      c.fillStyle = '#3a4a5a'; c.beginPath(); const dir = Math.sin(a) > 0 ? 1 : -1; c.moveTo(fx - 16 * dir, fy); c.quadraticCurveTo(fx - 4 * dir, fy - 34, fx + 12 * dir, fy - 30); c.lineTo(fx + 6 * dir, fy); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.ellipse(fx, fy + 1, 22, 4, 0, 0, TAU); c.stroke();
      if (u > .82) { c.fillStyle = `rgba(255,255,255,${(u - .82) * 4})`; c.fillRect(0, 0, w, h); words(c, 'SPLASH!', w / 2, h * .45, 56, '#1d5a8a', '#fff'); }
      caption(c, w, h, u < .5 ? '"The water\'s FINE, Marjorie!"' : '"...Marjorie?"');
    } },
  { title: 'ATTACK OF THE 50 FT FRY', tag: 'He came from the deep fryer. He wants ketchup.', studio: 'GOLDEN CRISP FILMS', len: 11,
    draw(c, w, h, u, f) { // the original: a giant crinkle-cut menace stomps downtown
      sky(c, w, h, '#1a1030', '#6a3060'); skyline(c, w, h, '#20182a', 1);
      const x = -60 + u * (w + 120), bob = Math.abs(Math.sin(f * 4)) * 10;
      c.save(); c.translate(x, h - 150 - bob); c.rotate(Math.sin(f * 4) * .08);
      c.fillStyle = '#ffd24a'; c.strokeStyle = '#7a4a10'; c.lineWidth = 4; c.fillRect(-22, -40, 44, 160); c.strokeRect(-22, -40, 44, 160);
      for (let k = 0; k < 7; k++) line(c, [[-22, -30 + k * 22], [22, -30 + k * 22]], '#d9a830', 2); // crinkle cut
      disc(c, -9, 0, 9, '#fff'); disc(c, 11, 0, 9, '#fff'); disc(c, -7, 2, 4, '#c4161c'); disc(c, 13, 2, 4, '#c4161c');
      line(c, [[-12, 26], [14, 22]], '#7a1a10', 4);
      c.save(); c.rotate(Math.sin(f * 8) * .6); c.fillStyle = '#ffd24a'; c.fillRect(20, 10, 50, 12); c.restore();
      c.restore();
      for (let i = 0; i < 5; i++) { const px = (i * 113 + f * 60) % w, py = h - 30 - ((f * 80 + i * 40) % 80); c.fillStyle = '#c4161c'; c.fillRect(px, py, 6, 4); } // fleeing tiny cars? ketchup packets.
      if (u > .5) for (let i = 0; i < 6; i++) disc(c, (i * 97 + f * 40) % w, h - 40 - (i * 23) % 40, 12 + (f * 10 + i * 5) % 16, 'rgba(255,90,40,.5)');
      caption(c, w, h, u < .5 ? '"SOMEBODY GET THE SALT!"' : '"He\'s headed for the diner!"');
    } },
  { title: 'THE LAST LEFT TURN', tag: 'The bridge is going up. So is the speedometer.', studio: 'OVERDRIVE ARTISTS', len: 10,
    draw(c, w, h, u, f) { // a car chase onto a drawbridge that's opening: the hero car jumps the gap, the cop car doesn't
      sky(c, w, h, '#7ab8e8', '#cfe8f8'); skyline(c, w, h * .72, '#8aa0b8', 3, '#cfe0f0');
      const river = h * .72; c.fillStyle = '#2a5a7a'; c.fillRect(0, river, w, h - river);
      const open = Math.min(1, u * 1.8) * .38, mid = w * .55, deckY = river - 14;
      for (const s of [-1, 1]) { c.save(); c.translate(mid + s * 120, deckY); c.rotate(s * open); c.fillStyle = '#5a5a62'; c.fillRect(s < 0 ? 0 : -120, -8, 120, 12); c.fillStyle = '#ffd84a'; for (let k = 0; k < 6; k++) c.fillRect((s < 0 ? 10 : -110) + k * 20, -3, 10, 2); c.restore(); }
      c.fillStyle = '#5a5a62'; c.fillRect(0, deckY - 8, mid - 120, 12); c.fillRect(mid + 120, deckY - 8, w, 12);
      const car = (x, y, rot, col) => { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col; c.fillRect(-26, -16, 52, 12); c.fillRect(-14, -26, 28, 12); c.fillStyle = '#9cd0f0'; c.fillRect(-10, -23, 20, 7); disc(c, -15, -3, 6, '#111'); disc(c, 15, -3, 6, '#111'); c.restore(); };
      const hx = -40 + u * (w + 120), air = hx > mid - 120 && hx < mid + 140, hy = deckY - 8 - (air ? Math.sin((hx - mid + 120) / 260 * Math.PI) * 60 : 0);
      car(hx, hy, air ? -.15 + (hx - mid + 120) / 260 * .3 : 0, '#c4161c');
      const cx = hx - 110, cy = cx > mid - 120 ? deckY - 8 + Math.max(0, cx - mid + 120) * 1.2 : deckY - 8; // the cop car follows... down
      car(cx, cy, cx > mid - 120 ? .5 : 0, '#f2f2f2'); if (cx < mid - 120 && Math.floor(f * 6) % 2) disc(c, cx, deckY - 36, 4, '#3a7aff'); else disc(c, cx, deckY - 36, 4, '#ff3a3a');
      if (cy > river - 4) { c.fillStyle = '#fff'; for (let i = 0; i < 7; i++) { c.beginPath(); c.ellipse(mid - 100 + i * 10, river - 10 - (i % 3) * 8, 6, 12, 0, 0, TAU); c.fill(); } }
      caption(c, w, h, u < .45 ? '"Hold on to your milkshake!"' : u < .8 ? '"We\'re not gonna make it!"' : '"...We made it."');
    } },
  { title: 'STAR DINER', tag: 'In space, nobody can hear you order.', studio: 'ORBITAL PLATE PRODUCTIONS', len: 10,
    draw(c, w, h, u, f) { // a little round-nosed ship chased by an arrowhead fighter, lasers, a ringed planet, a big flash
      c.fillStyle = '#05050f'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) { const sx = (i * 97.3 - f * (20 + (i % 5) * 18)) % w, sy = (i * 53.7) % h; c.fillStyle = i % 7 ? '#cfd8ff' : '#ffe08a'; c.fillRect(sx < 0 ? sx + w : sx, sy, i % 9 ? 1 : 2, i % 9 ? 1 : 2); }
      disc(c, w * .78, h * .32, 34, '#c86a3a'); c.strokeStyle = '#e8b880'; c.lineWidth = 4; c.beginPath(); c.ellipse(w * .78, h * .32, 58, 12, -.3, 0, TAU); c.stroke();
      const hx = w * .3 + Math.sin(f * 1.3) * 60, hy = h * .5 + Math.sin(f * 2.1) * 40;
      c.save(); c.translate(hx, hy); c.fillStyle = '#d8dce8'; c.beginPath(); c.ellipse(0, 0, 30, 12, 0, 0, TAU); c.fill(); disc(c, 8, -4, 7, '#7ad0ff'); c.fillStyle = '#ff8a3a'; c.fillRect(-40, -4, 10 + Math.random() * 8, 8); c.restore();
      const ex = Math.max(40, hx - 85 + Math.sin(f * 1.7) * 25), ey = hy + Math.sin(f * 1.1 + 1) * 30;
      c.save(); c.translate(ex, ey); c.fillStyle = '#4a4a5a'; c.beginPath(); c.moveTo(24, 0); c.lineTo(-18, -16); c.lineTo(-10, 0); c.lineTo(-18, 16); c.fill(); disc(c, 2, 0, 4, '#ff3a3a'); c.restore();
      if (Math.floor(f * 4) % 2) line(c, [[ex + 24, ey], [ex + 90, ey + (hy - ey) * .5]], '#ff4a4a', 3);
      if (Math.floor(f * 3 + 1) % 3 === 0) line(c, [[hx - 30, hy], [hx - 90, hy + (ey - hy) * .3]], '#4aff8a', 3);
      if (u > .78) { const k = (u - .78) / .22; disc(c, ex, ey, 10 + k * 70, `rgba(255,${200 - k * 120},80,${1 - k})`); }
      caption(c, w, h, u < .5 ? '"Table for one, Captain?"' : u < .78 ? '"They\'re on our tail!"' : '"Check, please!"');
    } },
  { title: 'THE HOUSE ON CASSEROLE HILL', tag: 'Some leftovers should stay in the fridge.', studio: 'CREAKY GATE PICTURES', len: 11,
    draw(c, w, h, u, f) { // a crooked house on a hill, lightning, a lit window, something peeking out
      const flash = Math.sin(f * 1.7) > .97 || Math.sin(f * 2.9 + 1) > .985;
      sky(c, w, h, flash ? '#c8c8ff' : '#14102a', flash ? '#6a6a9a' : '#2a2448'); disc(c, w * .2, h * .25, 22, '#f0ecd0'); disc(c, w * .2 + 9, h * .25 - 5, 20, flash ? '#c8c8ff' : '#14102a');
      c.fillStyle = '#0c0a14'; c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(w * .5, h * .35, w, h); c.fill();
      c.save(); c.translate(w * .55, h * .5); c.rotate(-.04);
      c.fillStyle = '#1e1a28'; c.fillRect(-60, -40, 120, 70); c.beginPath(); c.moveTo(-70, -40); c.lineTo(0, -95); c.lineTo(70, -40); c.fill(); c.fillRect(30, -110, 18, 50); // tower
      const lit = Math.floor(f * 2) % 5 !== 0; c.fillStyle = lit ? '#ffd86a' : '#2a2438'; c.fillRect(-42, -20, 18, 22); c.fillRect(24, -20, 18, 22);
      c.fillStyle = '#ffd86a'; c.fillRect(-6, -70, 12, 14);
      if (u > .45) { const peek = Math.min(1, (u - .45) * 4); c.fillStyle = '#f4f4f8'; c.beginPath(); c.arc(33, -4, 7 * peek, Math.PI, 0); c.fill(); disc(c, 30, -5, 1.6, '#000'); disc(c, 36, -5, 1.6, '#000'); }
      c.restore();
      for (let i = 0; i < 3; i++) { const bx = (f * 50 + i * 170) % (w + 60) - 30, by = h * .3 + Math.sin(f * 6 + i) * 10; c.fillStyle = '#000'; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx - 8, by - 8 - Math.sin(f * 20 + i) * 5, bx - 16, by); c.quadraticCurveTo(bx - 8, by - 3, bx, by); c.moveTo(bx, by); c.quadraticCurveTo(bx + 8, by - 8 - Math.sin(f * 20 + i) * 5, bx + 16, by); c.quadraticCurveTo(bx + 8, by - 3, bx, by); c.fill(); } // bats
      if (flash) { c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * .85, 0); c.lineTo(w * .8, h * .2); c.lineTo(w * .86, h * .25); c.lineTo(w * .78, h * .5); c.stroke(); }
      caption(c, w, h, u < .45 ? '"Let\'s split up and look around."' : '"Is that... tuna noodle?"');
    } },
  { title: 'HIGH NOON BUFFET', tag: 'This town ain\'t big enough for two all-you-can-eats.', studio: 'DUSTY SPUR STUDIOS', len: 11,
    draw(c, w, h, u, f) { // two figures at either end of a dusty street; a tumbleweed; one draws... a ketchup bottle
      sky(c, w, h, '#ffd27a', '#ff9a4a'); disc(c, w / 2, h * .42, 40, '#fff0b0');
      c.fillStyle = '#c8823a'; c.fillRect(0, h * .62, w, h * .38);
      c.fillStyle = '#8a5a2a'; c.fillRect(0, h * .4, 70, h * .25); c.fillRect(w - 80, h * .36, 80, h * .29); words(c, 'SALOON', 35, h * .45, 11, '#ffd84a'); words(c, 'BUFFET', w - 40, h * .41, 11, '#ffd84a');
      const fig = (x, s, draw) => { c.save(); c.translate(x, h * .78); c.scale(s, 1); c.fillStyle = '#2a1a10';
        c.fillRect(-6, -48, 12, 30); c.fillRect(-6, -18, 4, 18); c.fillRect(2, -18, 4, 18); disc(c, 0, -56, 7, '#2a1a10'); c.fillRect(-14, -64, 28, 4); c.fillRect(-7, -72, 14, 9); // hat
        c.fillRect(6, -40, draw ? 22 : 4, 4); if (draw) { c.fillStyle = '#c4161c'; c.fillRect(26, -46, 10, 14); } c.restore(); };
      const drawn = u > .7; fig(w * .25, 1, drawn); fig(w * .75, -1, false);
      const tx = w * .1 + u * w * .9, ty = h * .8 - Math.abs(Math.sin(f * 5)) * 14; c.strokeStyle = '#7a5a2a'; c.lineWidth = 2; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(tx, ty, 8 + k * 2, f * 4 + k, f * 4 + k + 3); c.stroke(); } // tumbleweed
      if (drawn) for (let i = 0; i < 6; i++) disc(c, w * .25 + 40 + i * 30 * (u - .7) * 6, h * .78 - 44 + i * 2, 4, '#c4161c'); // a squirt of ketchup across the street
      caption(c, w, h, u < .4 ? '"Draw, partner."' : u < .7 ? '"I said DRAW."' : '"...That\'s not what I meant."');
    } },
  { title: 'THEY CAME FOR THE COWS', tag: 'Lock the barn. Lock the other barn.', studio: 'CROP CIRCLE CINEMA', len: 10,
    draw(c, w, h, u, f) { // a saucer over a moonlit farm, a tractor beam lifting a very calm cow
      sky(c, w, h, '#0e1a3a', '#2a3a6a'); for (let i = 0; i < 40; i++) c.fillRect((i * 71) % w, (i * 37) % (h * .5), 1, 1);
      c.fillStyle = '#1a2a1a'; c.fillRect(0, h * .72, w, h * .28);
      c.fillStyle = '#6a1a1a'; c.fillRect(w * .1, h * .5, 70, h * .22); c.beginPath(); c.moveTo(w * .1 - 6, h * .5); c.lineTo(w * .1 + 35, h * .36); c.lineTo(w * .1 + 76, h * .5); c.fill(); c.fillStyle = '#ffd86a'; c.fillRect(w * .1 + 28, h * .58, 14, 18);
      const ux = w * .6 + Math.sin(f * .9) * 20, uy = h * .22 + Math.sin(f * 2) * 5;
      c.fillStyle = 'rgba(160,255,200,.22)'; c.beginPath(); c.moveTo(ux - 14, uy + 8); c.lineTo(ux + 14, uy + 8); c.lineTo(ux + 50, h * .8); c.lineTo(ux - 50, h * .8); c.fill();
      c.fillStyle = '#b8c0cc'; c.beginPath(); c.ellipse(ux, uy, 52, 12, 0, 0, TAU); c.fill(); c.fillStyle = '#8ad0ff'; c.beginPath(); c.ellipse(ux, uy - 8, 20, 12, 0, Math.PI, 0); c.fill();
      for (let k = 0; k < 6; k++) disc(c, ux - 40 + k * 16, uy + 2, 3, Math.floor(f * 8 + k) % 2 ? '#ffd84a' : '#ff5a5a');
      const cy = h * .76 - Math.min(1, u * 1.25) * (h * .76 - uy - 24), spin = u * 3; // up goes the cow
      c.save(); c.translate(ux, cy); c.rotate(Math.sin(spin) * .4); c.fillStyle = '#fff'; c.fillRect(-18, -10, 36, 18); c.fillStyle = '#111'; c.fillRect(-10, -10, 9, 7); c.fillRect(5, -4, 8, 9);
      c.fillStyle = '#fff'; c.fillRect(16, -14, 10, 10); c.fillStyle = '#f4a0a0'; c.fillRect(22, -8, 6, 5); for (const lx of [-14, -6, 6, 14]) { c.fillStyle = '#fff'; c.fillRect(lx, 8, 4, 8); } c.restore();
      caption(c, w, h, u < .5 ? '"Moo."' : u < .85 ? '"MOO."' : '"...moo?"');
    } },
  { title: 'SWEET & SOUR', tag: 'Two hearts. One booth. No refills.', studio: 'VELVET NAPKIN FILMS', len: 10,
    draw(c, w, h, u, f) { // two silhouettes on a hill at dusk, fireworks, they lean in, a heart pops
      sky(c, w, h, '#2a1848', '#d86a8a');
      for (let i = 0; i < 4; i++) { const t0 = (f * .7 + i * .37) % 1.6; if (t0 > 1) continue; const fx = w * (.2 + i * .2), fy = h * .25 + (i % 2) * 20, r = t0 * 40; for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; disc(c, fx + Math.cos(a) * r, fy + Math.sin(a) * r, 2, ['#ffd84a', '#ff7ab8', '#8af0ff', '#fff'][i]); } }
      c.fillStyle = '#140a20'; c.beginPath(); c.moveTo(0, h); c.quadraticCurveTo(w * .5, h * .5, w, h); c.fill();
      const lean = Math.min(1, u * 1.6) * 10;
      const who = (x, s) => { c.save(); c.translate(x, h * .66); c.fillStyle = '#140a20'; disc(c, s * lean * .4, -36, 10, '#140a20'); c.beginPath(); c.moveTo(-12, 0); c.lineTo(-8 + s * lean * .3, -28); c.lineTo(8 + s * lean * .3, -28); c.lineTo(12, 0); c.fill(); c.restore(); };
      who(w / 2 - 18, 1); who(w / 2 + 18, -1);
      if (u > .62) { const k = Math.min(1, (u - .62) * 4), hx = w / 2, hy = h * .44 - k * 30, s = 10 * k; c.fillStyle = '#ff3a6a'; c.beginPath(); c.moveTo(hx, hy + s); c.bezierCurveTo(hx - s * 2, hy - s * .5, hx - s, hy - s * 1.6, hx, hy - s * .6); c.bezierCurveTo(hx + s, hy - s * 1.6, hx + s * 2, hy - s * .5, hx, hy + s); c.fill(); }
      caption(c, w, h, u < .6 ? '"You got a little sauce... right there."' : '"Wanna split a fry?"');
    } },
];

// a projectionist's leader between reels: the cross-hair circle sweeping round 3, 2, 1
function leader(c, w, h, u) {
  const n = 3 - Math.floor(u * 3), k = (u * 3) % 1;
  c.fillStyle = '#d8d4c8'; c.fillRect(0, 0, w, h);
  c.fillStyle = '#9a968a'; c.beginPath(); c.moveTo(w / 2, h / 2); c.arc(w / 2, h / 2, w, -Math.PI / 2, -Math.PI / 2 + k * TAU); c.fill();
  c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.arc(w / 2, h / 2, h * .38, 0, TAU); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, h * .3, 0, TAU); c.stroke();
  c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
  words(c, String(Math.max(1, n)), w / 2, h / 2 + 4, 86, '#111', null, '"Courier New", monospace', 700);
}
function titleCard(c, w, h, ft, u) {
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.font = '700 12px Rubik, Arial'; c.fillStyle = `rgba(255,255,255,${Math.min(1, u * 4) * .7})`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${ft.studio} PRESENTS`, w / 2, h * .2);
  const size = Math.min(46, w * .9 / (.8 * ft.title.length)); // fit the width words(c, ft.title, w / 2, h * .5, size * (1 + Math.max(0, .15 - u * .3)), '#ffd84a', '#c4161c');
  c.font = 'italic 700 15px Georgia, serif'; c.fillStyle = '#eee'; c.fillText(ft.tag, w / 2, h * .78);
}
const shuffle = a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

// A projector. `skip` lets two screens start on different features.
export function reel({ skip = 0, intermission = null, every = 4 } = {}) {
  let order = shuffle(FEATURES), i = skip % order.length, start = 0, phase = 'leader', shown = 0;
  const TITLE = 2.6, LEAD = 1.5, INTER = 12;
  return (c, w, h, t) => {
    const f = Math.floor(t * 8) / 8, el = t - start, ft = order[i];
    if (phase === 'leader') { leader(c, w, h, Math.min(1, el / LEAD)); if (el > LEAD) { phase = 'title'; start = t; } }
    else if (phase === 'title') { titleCard(c, w, h, ft, el / TITLE); if (el > TITLE) { phase = 'feature'; start = t; } }
    else if (phase === 'feature') { c.save(); ft.draw(c, w, h, Math.min(1, el / ft.len), f); c.restore(); if (el > ft.len) { shown++; i = (i + 1) % order.length; if (i === 0) order = shuffle(FEATURES); start = t; phase = intermission && shown % every === 0 ? 'inter' : 'leader'; } }
    else { intermission(c, w, h, t); if (el > INTER) { phase = 'leader'; start = t; } }
    // the film itself: a little gate weave, grain, a scratch now and then, darker corners
    if (Math.random() < .3) { c.drawImage(c.canvas, 0, Math.random() < .5 ? 1 : -1); }
    for (let k = 0; k < 70; k++) { c.fillStyle = `rgba(255,255,255,${Math.random() * .08})`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    if (Math.random() < .35) { c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(Math.random() * w, 0, 1, h); }
    if (Math.random() < .05) disc(c, Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 'rgba(20,10,0,.6)'); // a hair, a speck
    const v = c.createRadialGradient(w / 2, h / 2, h * .4, w / 2, h / 2, w * .62); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  };
}
export const FEATURE_TITLES = FEATURES.map(f => f.title);
