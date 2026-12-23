// Cloud pictures, worked out pixel by pixel: a heap of balls with smaller balls budding off their tops, melted together into
// one solid shape and lit from the upper left, so the light rolls over every bulge, the base is flat and sits in its own
// shade, and the ends tear off into wisps. Four shapes: a tall heap, a long low bank, a broken pair, thin streaks.
// The shapes are worked out once a visit (light, crest, cover per pixel) and tinted for each lot's hour.
const shapes = new Map();
// lit, shade, rim: [r, g, b] 0..255 (rim may be null). Returns RGBA bytes, w x h, colour bled past the edge so nothing fringes.
export function cloudPixels(w, h, kind, lit, shade, rim) {
  const key = kind + '/' + w; let s = shapes.get(key); if (!s) shapes.set(key, (s = shapeOf(w, h, kind, Math.random)));
  const out = new Uint8ClampedArray(w * h * 4), hi = rim || lit;
  for (let k = 0; k < w * h; k++) { const v = s[k * 3] / 255, r = s[k * 3 + 1] / 255 * .8; for (let c = 0; c < 3; c++) { const m = shade[c] + (lit[c] - shade[c]) * v; out[k * 4 + c] = m + (hi[c] - m) * r; } out[k * 4 + 3] = s[k * 3 + 2]; }
  return out;
}
function shapeOf(w, h, kind, rand) {
  if (kind === 3) return streaks(w, h, rand);
  const rnd = (a, b) => a + rand() * (b - a), S = w / 512, base = h * .8, n = w * h, balls = [];
  const bud = (x, y, z, r, d) => { // d = how many more generations sprout from it
    balls.push([x, y, z, r]); if (!d) return;
    for (let i = 0, m = d > 1 ? 6 : 5; i < m; i++) { const a = -Math.PI * rnd(.02, .98), t = rnd(.05, .75), q = r * rnd(.34, .56); bud(x + Math.cos(a) * r * .82, y + Math.sin(a) * r * .8, z + r * t * .7, q, d - 1); }
  };
  // fill the outline of the heap with balls, big ones low down
  const heap = (cx, hw, hh, m) => { for (let i = 0; i < m; i++) { const u = (i + .5) / m * 2 - 1, top = hh * Math.pow(1 - u * u, .6) * rnd(.8, 1.1), r = Math.max(.052 * w, top * h * .44); for (let y = 0; y <= Math.max(0, top * h - r * 1.3); y += r * .75) bud((cx + u * hw * (1 - .25 * y / h)) * w, base - r * .5 - y, 0, r * rnd(.85, 1.05), 2); } };
  if (kind === 0) { heap(.5, .4, .3, 9); heap(.46, .2, .56, 5); heap(.72, .13, .38, 3); }
  else if (kind === 1) { heap(.5, .44, .22, 12); heap(.36, .16, .36, 4); heap(.68, .14, .3, 4); }
  else if (kind === 2) { heap(.26, .2, .3, 5); heap(.24, .11, .44, 3); heap(.74, .18, .24, 5); }
  // melted together: a soft maximum of all the balls' fronts
  const Z = new Float32Array(n), K = .16 / S;
  for (const [x, y, z, r] of balls) for (let j = Math.max(0, Math.floor(y - r)); j < Math.min(h, y + r); j++) for (let i = Math.max(0, Math.floor(x - r * 1.2)); i < Math.min(w, x + r * 1.2); i++) {
    const dx = (i - x) * .86, dy = j - y, q = r * r - dx * dx - dy * dy; if (q > 0) Z[j * w + i] += Math.exp(K * (z + Math.sqrt(q)));
  }
  for (let k = 0; k < n; k++) Z[k] = Z[k] > 0 ? Math.log(Z[k] + 1) / K : 0;
  const G = 32, lat = new Float32Array(G * G); for (let i = 0; i < G * G; i++) lat[i] = rand();
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (m, l) => lat[(l & 31) * G + (m & 31)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  // two blurred copies: a little for the bulges, a lot for the heap as a whole
  const box = (src, r) => { let a = src; for (let p = 0; p < 2; p++) { const b = new Float32Array(n), c = new Float32Array(n); for (let j = 0; j < h; j++) { let s = 0; for (let i = -r; i < w; i++) { if (i + r < w) s += a[j * w + i + r]; if (i - r - 1 >= 0) s -= a[j * w + i - r - 1]; if (i >= 0) b[j * w + i] = s / (2 * r + 1); } } for (let i = 0; i < w; i++) { let s = 0; for (let j = -r; j < h; j++) { if (j + r < h) s += b[(j + r) * w + i]; if (j - r - 1 >= 0) s -= b[(j - r - 1) * w + i]; if (j >= 0) c[j * w + i] = s / (2 * r + 1); } } a = c; } return a; };
  const A = box(Z, Math.max(1, Math.round(1.5 * S))), B = box(Z, Math.round(11 * S)), C = box(Float32Array.from(Z, z => (z > 0 ? 1 : 0)), Math.max(1, Math.round(1.6 * S)));
  const out = new Uint8Array(n * 3), sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const slope = (F, i, j, s) => { const x0 = Math.max(0, i - s), x1 = Math.min(w - 1, i + s), y0 = Math.max(0, j - s), y1 = Math.min(h - 1, j + s); return [(F[j * w + x0] - F[j * w + x1]) / (2 * s), (F[y0 * w + i] - F[y1 * w + i]) / (2 * s)]; };
  let top = h; for (let k = 0; k < n; k++) if (Z[k] > 0) { top = Math.floor(k / w); break; }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = j * w + i, [ax, ay] = slope(A, i, j, 1), [bx, by] = slope(B, i, j, 2), nx = Math.max(-2, Math.min(2, ax)) * .75 + bx * .8, ny = Math.max(-2, Math.min(2, ay)) * .75 + by * .8, q = 1 / Math.sqrt(nx * nx + ny * ny + 1);
    const l = (nx * -.42 + ny * -.7 + .52) * q, up = (base - j) / Math.max(1, base - top);
    const v = Math.max(0, Math.min(1, sm(-.2, .9, l) * .74 + sm(-.05, .7, up) * .36)), crest = sm(.78, 1, l) * sm(.15, .7, up);
    out[k * 3] = 255 * v; out[k * 3 + 1] = 255 * crest;
    const wisp = noise(i / (15 * S), j / (9 * S)) * .6 + noise(i / (6 * S), j / (5 * S)) * .4; // a torn belly
    const floor = 1 - sm(base - 7 * S, base + 9 * S * (wisp + .2), j);
    out[k * 3 + 2] = 255 * sm(.25, .75, C[k]) * floor;
  }
  return out;
}
// high thin cloud: combed sideways by the wind
function streaks(w, h, rand) {
  const out = new Uint8Array(w * h * 3), G = 64, lat = new Float32Array(G * G); for (let i = 0; i < G * G; i++) lat[i] = rand();
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (m, l) => lat[(l & 63) * G + (m & 63)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = i / w, y = j / h + .05 * Math.sin(x * 5) - .06 * x, k = (j * w + i) * 3; let f = 0, a = .5; for (let o = 0; o < 5; o++) { f += a * noise(x * (3 << o) + y * 4 + o * 9, y * (9 << o) + o * 5); a *= .5; }
    const u = (x - .5) / .5, v = (y - .55) / .3, body = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v), d = Math.max(0, Math.min(1, (f - .62 + body * .42) * 2.4)) * Math.min(1, body * 3);
    out[k] = 255 * (.55 + .45 * Math.min(1, f * 1.5)); out[k + 2] = 200 * d;
  }
  return out;
}
