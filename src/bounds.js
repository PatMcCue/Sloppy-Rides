// Where a lot ends. `g.bounds` = { x, z }: the arena runs from -x to x and from -z to z. A lot that isn't centred (the campus)
// adds `x1` (its east line) and `z0` (how far north), both shorter than x and z, which stay the furthest reach either way.
export const edges = B => ({ w: -B.x, e: B.x1 ?? B.x, n: -(B.z0 ?? B.z), s: B.z });
export const inside = (B, x, z, m = 0) => { const E = edges(B); return x >= E.w + m && x <= E.e - m && z >= E.n + m && z <= E.s - m; };
