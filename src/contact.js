// The neighbor list includes a buffer beyond the contact distance. Reuse it
// during common translation until a pair could have closed that buffer.
export function contacts(p, body, h, k, c) {
  const { x, z, row, column } = body,
    n = x.length;
  const sand = p.object === 'sand',
    can = p.object === 'can',
    lattice = p.object === 'solid' || p.object === 'tube';
  const diameter = h * (sand ? 1 : can ? 0.94 : 0.91);
  // At coarse resolutions two samples around the rolled seam can be
  // closer than a nominal wall element even before a load is applied.
  // Limit that pair's clearance to its own undeformed separation.
  const foldGap = can && body.gauge ? new Float64Array(n) : null;
  if (foldGap)
    for (let i = 2; i < n; i++) {
      const rest = Math.hypot(x[i] - x[i - 2], z[i] - z[i - 2]);
      foldGap[i] = Math.min(diameter, rest * (1 - 1e-9));
    }
  const sticky = sand && p.cohesion > 0,
    range = diameter * (sticky ? 1.16 : 1);
  const pad = (lattice ? 0.7 : sand ? 0.59 : 0.42) * h,
    cell = range + pad,
    inv = 1 / cell;
  const size = 2 ** Math.ceil(Math.log2(Math.max(lattice ? 1024 : 256, n * 4))),
    mask = size - 1;
  const head = new Int32Array(size),
    stamp = lattice ? null : head.slice(),
    occupied = lattice ? new Int32Array(n) : null,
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
  function add(i, j) {
    if (used === pairs.length) {
      const more = new Uint32Array(used * 2);
      more.set(pairs);
      pairs = more;
    }
    pairs[used++] = i;
    pairs[used++] = j;
  }
  // The dense lattice packs several sites per bucket. Visit each occupied
  // cell once, checking the same cell plus one half of the adjacent stencil.
  // With at least 1024 buckets, these four offsets and their negatives are
  // all distinct modulo size. Hash aliases add distance checks, never pairs.
  const stride = 257;
  const offsets = [0, 1, stride - 1, stride, stride + 1];
  function buildLattice() {
    head.fill(-1);
    let filled = 0;
    for (let i = 0; i < n; i++) {
      const X = x[i],
        Z = z[i];
      refX[i] = X;
      refZ[i] = Z;
      const key = (Math.floor(X * inv) * stride + Math.floor(Z * inv)) & mask;
      if (head[key] === -1) occupied[filled++] = key;
      next[i] = head[key];
      head[key] = i;
    }
    for (let r = 0; r < filled; r++) {
      const key = occupied[r];
      for (let a = 0; a < offsets.length; a++) {
        const start = head[(key + offsets[a]) & mask];
        if (start === -1) continue;
        for (let i = head[key]; i !== -1; i = next[i]) {
          const X = x[i],
            Z = z[i];
          for (let j = a === 0 ? next[i] : start; j !== -1; j = next[j]) {
            const dx = x[j] - X,
              dz = z[j] - Z;
            if (dx * dx + dz * dz >= cell * cell) continue;
            if (Math.abs(row[i] - row[j]) <= 1 && Math.abs(column[i] - column[j]) <= 1) continue;
            add(Math.max(i, j), Math.min(i, j));
          }
        }
      }
    }
  }
  function build() {
    used = 0;
    epoch++;
    if (lattice) return buildLattice();
    // Retain insertion order for the sequential sand impulse solver.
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
            if (!sand && i - j <= 1) continue;
            const dx = x[j] - X,
              dz = z[j] - Z;
            if (dx * dx + dz * dz >= cell * cell) continue;
            add(i, j);
          }
        }
      next[i] = stamp[key] === epoch ? head[key] : -1;
      head[key] = i;
      stamp[key] = epoch;
    }
  }
  // Every relative displacement lies within the diagonal of this bounding
  // box. Its size does not depend on a single fast-moving reference particle.
  function changed() {
    let minX = Infinity,
      maxX = -Infinity,
      minZ = Infinity,
      maxZ = -Infinity;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - refX[i],
        dz = z[i] - refZ[i];
      minX = Math.min(minX, dx);
      maxX = Math.max(maxX, dx);
      minZ = Math.min(minZ, dz);
      maxZ = Math.max(maxZ, dz);
      const w = maxX - minX,
        depth = maxZ - minZ;
      if (w * w + depth * depth >= pad * pad) return true;
    }
    return false;
  }
  function apply(u, v, fx, fz, passed, impulse = false) {
    if (!epoch || changed()) build();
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
      const gap = foldGap && i - j === 2 ? foldGap[i] : diameter;
      if (can && squared >= gap * gap) continue;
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
        const shift = (gap - d) * 0.5;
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
      const compression = Math.max(0, k * (gap - d) - damping * rate);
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
