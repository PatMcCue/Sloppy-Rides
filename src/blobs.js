// Irregular outlines for things that would otherwise be circles: mud pits, holes blown in the ice.
// An outline is star-shaped round its centre: one radius per direction (N samples round the circle), so a point
// test is one atan2 and a lookup, and the same numbers build the meshes, the collision test and the decals.
// Area comes out about the same as a unit circle, so a caller's radius still means roughly the same size.
//   blob(kind) -> { R: Float32Array(N), at(a), inside(u, v, k), max, min }
//   kinds: 'bog' (merged lobes, a kidney or a bean: low ground that filled up), 'wallow' (long and wandering),
//          'puddle' (soft wobbly blob), 'blast' (ice punched out by an explosion: jagged, with spikes and bites),
//          'split' (ice that broke along a crack: long and ragged).
const N = 72, TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);

function circlesUnion(circles) { // every circle holds the centre, so the union is star-shaped from it
  const R = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU, dx = Math.cos(a), dy = Math.sin(a); let best = 0;
    for (const [cx, cy, r] of circles) { const b = dx * cx + dy * cy, c = cx * cx + cy * cy - r * r, d = b * b - c; if (d >= 0) best = Math.max(best, b + Math.sqrt(d)); }
    R[i] = best;
  }
  return R;
}
function harmonics(R, terms) { // wobble: sum of a few sine waves round the outline
  for (const [k, amp] of terms) { const ph = rnd(0, TAU); for (let i = 0; i < N; i++) R[i] *= 1 + amp * Math.sin(k * i / N * TAU + ph); }
  return R;
}
function smooth(R, passes = 1) { for (let p = 0; p < passes; p++) { const o = R.slice(); for (let i = 0; i < N; i++) R[i] = (o[(i + N - 1) % N] + o[i] * 2 + o[(i + 1) % N]) / 4; } return R; }
function polygonal(pts) { // [angle, radius] corners joined by straight-ish runs: broken ice has corners, not curves
  pts.sort((p, q) => p[0] - q[0]); const R = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = i / N * TAU; let j = pts.findIndex(p => p[0] > a); if (j < 0) j = 0; const p1 = pts[j], p0 = pts[(j + pts.length - 1) % pts.length];
    let a0 = p0[0], a1 = p1[0]; if (a1 <= a0) a1 += TAU; let aa = a; if (aa < a0) aa += TAU;
    // a straight edge between the two corners, in polar form
    const x0 = Math.cos(a0) * p0[1], y0 = Math.sin(a0) * p0[1], x1 = Math.cos(a1) * p1[1], y1 = Math.sin(a1) * p1[1], ex = x1 - x0, ey = y1 - y0;
    const dx = Math.cos(aa), dy = Math.sin(aa), den = dx * ey - dy * ex;
    R[i] = Math.abs(den) < 1e-6 ? p0[1] : (x0 * ey - y0 * ex) / den;
  }
  return R;
}
const MAKE = {
  bog() { // two to four lobes that ran together
    const c = [[rnd(-.15, .15), rnd(-.1, .1), rnd(.75, .9)]], n = 2 + Math.floor(rnd(0, 2.99)), a0 = rnd(0, TAU);
    for (let k = 0; k < n; k++) { const a = a0 + k / n * TAU + rnd(-.5, .5), d = rnd(.5, .95), r = rnd(.4, .75); c.push([Math.cos(a) * d, Math.sin(a) * d, Math.max(r, d + .08)]); }
    return smooth(harmonics(circlesUnion(c), [[3, rnd(.04, .09)], [5, rnd(.03, .07)], [8, rnd(.02, .04)], [13, .02]]), 1);
  },
  wallow() { // long, a bend in it, fatter at one end
    const c = [], n = 4, bend = rnd(-.35, .35);
    for (let k = 0; k < n; k++) { const t = k / (n - 1) * 2 - 1; c.push([t * .85, bend * (1 - t * t) + rnd(-.08, .08), rnd(.45, .7) * (1 + t * rnd(-.25, .25))]); }
    for (const q of c) q[2] = Math.max(q[2], Math.hypot(q[0], q[1]) + .1);
    return smooth(harmonics(circlesUnion(c), [[4, rnd(.02, .05)], [7, rnd(.02, .04)], [12, .015]]), 1);
  },
  puddle() { return smooth(harmonics(new Float32Array(N).fill(1), [[2, rnd(.14, .24)], [3, rnd(.1, .18)], [4, rnd(.05, .1)], [6, rnd(.03, .07)], [11, .025]]), 1); },
  blast() { // a ragged ring of corners, a few spikes where cracks opened, a bite or two
    const n = Math.floor(rnd(9, 14)), pts = [];
    for (let k = 0; k < n; k++) pts.push([(k + rnd(-.3, .3)) / n * TAU, rnd(.78, 1.12)]);
    for (let s = Math.floor(rnd(1, 4)); s > 0; s--) pts.push([rnd(0, TAU), rnd(1.25, 1.5)]); // spikes along cracks
    for (let s = Math.floor(rnd(0, 3)); s > 0; s--) pts.push([rnd(0, TAU), rnd(.6, .72)]); // a slab that held on
    pts.forEach(p => { p[0] = (p[0] + TAU) % TAU; });
    return polygonal(pts);
  },
  split() { // broke along a crack: long, ragged, pointed at the ends
    const n = Math.floor(rnd(10, 15)), pts = [], e = rnd(.45, .65), off = rnd(0, TAU);
    for (let k = 0; k < n; k++) { const a = (k + rnd(-.3, .3)) / n * TAU, el = 1 / Math.hypot(Math.cos(a), Math.sin(a) / e); pts.push([(a + off) % TAU, el * rnd(.82, 1.08)]); }
    pts.push([off % TAU, rnd(1.35, 1.6)], [(off + Math.PI) % TAU, rnd(1.3, 1.55)]);
    return polygonal(pts);
  },
};

export function blob(kind = 'bog') {
  const R = MAKE[kind] ? MAKE[kind]() : MAKE.bog();
  // same area as the unit circle, the centre well inside, nothing wildly long
  let s = 0; for (let i = 0; i < N; i++) s += R[i] * R[i]; s = Math.sqrt(s / N);
  for (let i = 0; i < N; i++) R[i] = Math.min(1.7, Math.max(.55, R[i] / s));
  let max = 0, min = 9; for (const r of R) { max = Math.max(max, r); min = Math.min(min, r); }
  const at = a => { const f = ((a / TAU) % 1 + 1) % 1 * N, i = Math.floor(f) % N, u = f - Math.floor(f); return R[i] * (1 - u) + R[(i + 1) % N] * u; };
  return { R, N, kind, max, min, at, inside: (u, v, k = 1) => u * u + v * v < (at(Math.atan2(v, u)) * k) ** 2, ring: (k = 1) => Array.from({ length: N }, (_, i) => { const a = i / N * TAU; return [Math.cos(a) * R[i] * k, Math.sin(a) * R[i] * k]; }) };
}
