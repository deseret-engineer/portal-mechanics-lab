import { canSection } from './can.js';

export function particles(p, h) {
  if (p.object === 'can') return canSection(p, h);
  const n = p.resolution,
    x = [],
    z = [],
    from = [],
    to = [],
    length = [],
    diagonal = [],
    row = [],
    column = [];
  const cells = new Int32Array(n * n).fill(-1),
    sand = p.object === 'sand';
  if (sand) {
    // A staggered triangular packing. Perturbations use a local seed, so
    // every comparison sees the same pile without sharing any live state.
    let state = p.seed;
    function random() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296 - 0.5;
    }
    const pitch = (h * p.packing) / 100,
      rise = pitch * Math.sqrt(0.75);
    const slope = Math.tan((p.slope * Math.PI) / 180),
      jitter = (pitch - h) * 0.55;
    for (let r = 0; r * rise < p.size; r++) {
      const half = (p.size - h) * 0.5 - (r * rise) / slope;
      const shift = r % 2 ? 0.5 : 0,
        m = Math.floor(half / pitch - shift + 1e-8);
      if (m < 0) break;
      for (let a = -m; a <= m + (r % 2); a++) {
        x.push((a - shift) * pitch + jitter * random());
        z.push(-p.size - p.gap + h * 0.5 + r * rise + (r ? jitter * random() : 0));
      }
    }
  } else
    for (let r = 0; r < n; r++)
      for (let col = 0; col < n; col++) {
        if (
          p.object === 'tube' &&
          Math.min(r, n - 1 - r, col, n - 1 - col) >= Math.min(p.wall, Math.floor((n - 1) / 2))
        )
          continue;
        const i = x.length,
          cell = r * n + col;
        x.push(h * (col + 0.5 - n / 2));
        z.push(-p.gap - h * (r + 0.5));
        row.push(r);
        column.push(col);
        cells[cell] = i;
        function add(pos, diag) {
          const j = cells[pos];
          if (j < 0) return;
          from.push(i);
          to.push(j);
          length.push(diag ? h * Math.SQRT2 : h);
          diagonal.push(+diag);
        }
        if (col) add(cell - 1, false);
        if (r) {
          add(cell - n, false);
          if (col) add(cell - n - 1, true);
          if (col < n - 1) add(cell - n + 1, true);
        }
      }
  return {
    x: Float64Array.from(x),
    z: Float64Array.from(z),
    from: Int32Array.from(from),
    to: Int32Array.from(to),
    length: Float64Array.from(length),
    diagonal: Uint8Array.from(diagonal),
    row: Uint16Array.from(row),
    column: Uint16Array.from(column),
  };
}
