// Smoke is the dearest thing on screen in a big fight: every puff is a square, dozens deep, and a third to a half of each square is
// see-through corner that the graphics card shades and blends for nothing. So each picture in a sprite sheet gets a close-fitting
// eight-sided outline instead, worked out once from its own alpha: a puff's covers half of its square, a flame's three quarters.
const DIR = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]).map(d => d.map(v => (Math.abs(v) < 1e-9 ? 0 : v)));
/** The square itself, written as eight corners in the same order: what an outline is blended toward when the sprite is tiny. */
export const SQUARE = new Float32Array([.5, .5, .5, .5, -.5, .5, -.5, .5, -.5, -.5, -.5, -.5, .5, -.5, .5, -.5].flatMap((v, i, a) => i % 2 ? [] : [v, a[i + 1], 0]));

// alpha(x, y) in 0..1, y up; n = texels across a cell. Returns 8 corners (x, y) in -.5...5
function outline(alpha, n, wob) {
  const reach = DIR.map(() => -1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (alpha(x, y) > 0) {
    const u = (x + .5) / n - .5, v = (y + .5) / n - .5; for (let i = 0; i < 8; i++) { const [a, b] = DIR[i]; reach[i] = Math.max(reach[i], u * a + v * b + Math.abs(a) * wob); }
  }
  const lim = i => .5 * (Math.abs(DIR[i][0]) + Math.abs(DIR[i][1])), h = reach.map((r, i) => Math.min(lim(i), r + 3.5 / n)), out = [];
  for (let i = 0; i < 8; i++) { // corner i: where side i meets side i + 1
    const j = (i + 1) & 7, [a, b] = DIR[i], [c, d] = DIR[j], det = a * d - b * c; out.push((h[i] * d - h[j] * b) / det, (a * h[j] - c * h[i]) / det);
  }
  return out;
}
/** For a sheet of `cells` x `cells` pictures: a flat array, cell by cell, two corners to a vec4. `alpha(x, y)` reads the whole sheet, y up. */
export function trims(alpha, size, cells, wob = 0) {
  const n = size / cells, out = new Float32Array(4 * 16);
  for (let c = 0; c < 4; c++) { const cx = cells > 1 ? (c & 1) * n : 0, cy = cells > 1 ? (c >> 1) * n : 0; out.set(outline((x, y) => alpha(cx + x, cy + y), n, wob), c * 16); }
  return out;
}
