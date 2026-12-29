// Build compact arrays. The row index increases away from the entrance.
// The can narrows near the rim and has a small opening in its lid.
export function particles(p, h) {
  const n = p.resolution;
  const x = [],
    z = [],
    from = [],
    to = [],
    length = [],
    diagonal = [];
  const cells = new Int32Array(n * n).fill(-1);
  const sand = p.object === 'sand',
    can = p.object === 'can',
    sensor = p.object === 'sensor';
  if (sensor) {
    x.push(0);
    z.push(-p.gap - p.size / 2);
  }
  for (let r = 0; !sensor && r < n; r++) {
    const y = r / (n - 1);
    const width = 0.27 - 0.048 * Math.max(0, 1 - y * 10) - 0.035 * Math.max(0, y * 12 - 11);
    const edge = Math.round(n * width);
    for (let col = 0; col < n; col++) {
      const a = col + 0.5 - n / 2;
      const rim = Math.max(1, Math.min(p.shell, Math.floor(n / 7)));
      if (
        p.object === 'tube' &&
        Math.min(r, n - 1 - r, col, n - 1 - col) >= Math.min(p.wall, Math.floor((n - 1) / 2))
      )
        continue;
      if (can) {
        const lip = r < rim && (a <= 0 || a > n * 0.13);
        if (Math.abs(a) >= edge || (Math.abs(a) < edge - rim && !lip && n - 1 - r >= rim)) continue;
      }
      if (sand && Math.abs(a) > n / 2 - (n - r - 1) * 1.28) continue;
      const i = x.length;
      const shift = sand
        ? (r % 2) * 0.5 - 0.25 + 0.018 * Math.sin(i * 41)
        : can
          ? 0.15 * Math.sin(y * 12)
          : 0;
      x.push(h * (a + shift));
      z.push(-p.size - p.gap + h * (0.5 + (n - 1 - r) * (sand ? 0.87 : 1)));
      if (sand) continue;
      const cell = r * n + col;
      cells[cell] = i;
      function add(pos, diag) {
        const j = cells[pos];
        if (j < 0 || j === undefined) return;
        from.push(i);
        to.push(j);
        length.push(Math.hypot(x[i] - x[j], z[i] - z[j]));
        diagonal.push(+diag);
      }
      if (col > 0) add(cell - 1, false);
      if (r > 0) {
        add(cell - n, false);
        if (col > 0) add(cell - n - 1, true);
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
  };
}

// Each disk is inserted after collisions with earlier disks in adjacent cells.
// Equal and opposite forces give frictional, non-bonded grain and shell contact.
export function diskForces(count, h, k, c, mu) {
  const head = new Int32Array(65536),
    next = new Int32Array(count);
  return function collide(x, z, u, v, fx, fz) {
    head.fill(-1);
    for (let i = 0; i < count; i++) {
      const cx = Math.floor(x[i] / h),
        cy = Math.floor(z[i] / h);
      for (let a = cx - 1; a <= cx + 1; a++)
        for (let b = cy - 1; b <= cy + 1; b++) {
          for (let j = head[(a * 331 + b) & 65535]; j !== -1; j = next[j]) {
            const dx = x[j] - x[i],
              dz = z[j] - z[i],
              squared = dx * dx + dz * dz;
            if (squared >= h * h) continue;
            const d = Math.sqrt(squared) || 1e-9,
              nx = dx / d,
              nz = dz / d;
            const du = u[j] - u[i],
              dv = v[j] - v[i];
            const pressure = Math.max(0, k * (h - d) - c * (du * nx + dv * nz));
            const shear = Math.max(
              -mu * pressure,
              Math.min(mu * pressure, c * (dv * nx - du * nz)),
            );
            const px = pressure * nx + shear * nz,
              pz = pressure * nz - shear * nx;
            fx[i] -= px;
            fz[i] -= pz;
            fx[j] += px;
            fz[j] += pz;
          }
        }
      const key = (cx * 331 + cy) & 65535;
      next[i] = head[key];
      head[key] = i;
    }
  };
}
