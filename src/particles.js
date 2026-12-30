import { canSection } from './can.js';
import { fillSand } from './sand.js';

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
  if (p.object === 'sand') fillSand(p, x, z);
  else {
    const cells = new Int32Array(n * n).fill(-1);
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
