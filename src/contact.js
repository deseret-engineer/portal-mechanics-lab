// A buffered list of nearby pairs. Subtract common translation before
// checking displacement, so even fast free flight can reuse its neighbors.
// Each hash bucket is initialized on first use in a new generation.
export function contacts(p, body, h, k, c) {
  const { x, z, row, column } = body,
    n = x.length;
  const sand = p.object === 'sand',
    can = p.object === 'can',
    stick = p.object === 'sensor';
  const diameter = h * (sand ? 1 : can ? 0.94 : 0.91);
  const sticky = sand && p.cohesion > 0,
    range = diameter * (sticky ? 1.16 : 1);
  const pad = 0.42 * h,
    cell = range + pad,
    inv = 1 / cell;
  const size = 2 ** Math.ceil(Math.log2(Math.max(256, n * 4))),
    mask = size - 1;
  const head = new Int32Array(size),
    stamp = head.slice(),
    next = new Int32Array(n);
  const refX = x.slice(),
    refZ = z.slice();
  let pairs = new Uint32Array(12 * n),
    used = 0,
    epoch = 0;
  const mu = sand ? p.friction : 0.26,
    eps = 1e-8 * h;
  const log = Math.log(Math.max(0.001, p.bounce / 100));
  const damping = sand ? -log * Math.sqrt((2 * k) / (Math.PI ** 2 + log * log)) : c;
  const strength = sticky ? (k * h * 0.055 * p.cohesion) / 100 : 0;
  let count = 0;
  function build() {
    used = 0;
    epoch++;
    for (let i = 0; i < n; i++) {
      const X = x[i],
        Z = z[i],
        cx = Math.floor(X * inv),
        cy = Math.floor(Z * inv);
      refX[i] = X;
      refZ[i] = Z;
      const key = (cx * 6971 + cy) & mask;
      for (let a = -6971; a <= 6971; a += 6971)
        for (let b = -1; b <= 1; b++) {
          const bin = (key + a + b) & mask;
          if (stamp[bin] !== epoch) continue;
          for (let j = head[bin]; j !== -1; j = next[j]) {
            if (
              !sand &&
              (can || stick
                ? i - j <= 1
                : Math.abs(row[i] - row[j]) <= 1 && Math.abs(column[i] - column[j]) <= 1)
            )
              continue;
            const dx = x[j] - X,
              dz = z[j] - Z;
            if (dx * dx + dz * dz >= cell * cell) continue;
            if (used === pairs.length) {
              const more = new Uint32Array(used * 2);
              more.set(pairs);
              pairs = more;
            }
            pairs[used++] = i;
            pairs[used++] = j;
          }
        }
      next[i] = stamp[key] === epoch ? head[key] : -1;
      head[key] = i;
      stamp[key] = epoch;
    }
  }
  // At rest all unbonded lattice sites are separated by at least 2h.
  // This is a valid empty list until enough relative motion accumulates.
  if (!sand && !can) epoch = 1;
  function apply(u, v, fx, fz, passed, impulse = false) {
    const dx0 = x[0] - refX[0],
      dz0 = z[0] - refZ[0];
    const threshold = epoch !== 1 || sand || can ? pad * 0.5 : (2 * h - range) * 0.5;
    if (!epoch) build();
    else
      for (let i = 1; i < n; i++) {
        const dx = x[i] - refX[i] - dx0,
          dz = z[i] - refZ[i] - dz0;
        if (dx * dx + dz * dz >= threshold * threshold) {
          build();
          break;
        }
      }
    count = 0;
    for (let a = 0; a < used; a += 2) {
      const i = pairs[a],
        j = pairs[a + 1];
      let dx = x[j] - x[i],
        dz = z[j] - z[i];
      const squared = dx * dx + dz * dz;
      if (squared >= range * range) continue;
      // An emerged particle moving behind the exit is not back inside
      // the entrance. Only couple different sides through the open seam.
      if (passed[i] !== passed[j] && (passed[i] ? z[i] < 0 || z[j] > 0 : z[j] < 0 || z[i] > 0))
        continue;
      const d = Math.sqrt(squared);
      if (d > eps) {
        dx /= d;
        dz /= d;
      } else {
        dx = 1;
        dz = 0;
      }
      const du = u[j] - u[i],
        dv = v[j] - v[i],
        rate = du * dx + dv * dz;
      if (impulse) {
        // In unconfined, dry flight, separate overlapping grains and
        // exchange normal and friction impulses with equal unit masses.
        const shift = (diameter - d) * 0.5;
        const kick = Math.max(0, -0.5 * (1 + p.bounce * 0.01) * rate);
        const slip = Math.max(-mu * kick, Math.min(mu * kick, 0.5 * (dv * dx - du * dz)));
        x[i] -= dx * shift;
        x[j] += dx * shift;
        z[i] -= dz * shift;
        z[j] += dz * shift;
        const px = dx * kick + dz * slip,
          pz = dz * kick - dx * slip;
        u[i] -= px;
        u[j] += px;
        v[i] -= pz;
        v[j] += pz;
        count++;
        continue;
      }
      const compression = Math.max(0, k * (diameter - d) - damping * rate);
      const attraction = strength * Math.min(1, (range - d) / (0.16 * h));
      const pressure = compression - attraction;
      const limit = mu * (compression + attraction);
      const shear = Math.max(-limit, Math.min(limit, c * (dv * dx - du * dz)));
      const px = pressure * dx + shear * dz,
        pz = pressure * dz - shear * dx;
      fx[i] -= px;
      fz[i] -= pz;
      fx[j] += px;
      fz[j] += pz;
      count++;
    }
    return count;
  }
  return apply;
}
