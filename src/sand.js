// Count and generate from the same centered, staggered rows. A count-only
// pass takes one calculation per row and allocates no per-grain data.
function sandRows(p, across, x, z) {
  const shape = p.sandShape || 'pile';
  const h = p.size / across,
    radius = (p.size - h) / 2,
    pitch = (h * p.packing) / 100;
  const rise = pitch * Math.sqrt(0.75),
    slope = Math.tan((p.slope * Math.PI) / 180);
  const inner = shape === 'ring' ? p.size * 0.275 + h / 2 : 0;
  // Invalid partial settings can occur while the grain editor is open.
  if (!(rise > 0 && Number.isFinite(rise))) return 0;
  // The bounded jitter moves each grain less than half the extra clearance.
  // Seed each run locally so all comparisons see identical positions.
  let state = p.seed;
  function random() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296 - 0.5;
  }
  const jitter = (pitch - h) * 0.55;
  const round = shape === 'disk' || shape === 'ring';
  const base = -p.size - p.gap + h * 0.5;
  let count = 0;
  for (let r = 0; r * rise <= 2 * radius + 1e-8; r++) {
    const y = r * rise,
      dy = y - radius;
    const half =
      shape === 'pile'
        ? radius - y / slope
        : shape === 'box'
          ? radius
          : Math.sqrt(Math.max(0, radius * radius - dy * dy));
    const odd = r & 1,
      shift = odd * 0.5;
    const last = Math.floor(half / pitch - shift + 1e-8);
    if (last < 0) break;
    // Each ring row is a chord with its middle interval removed.
    const hole = inner > Math.abs(dy) ? Math.sqrt(inner * inner - dy * dy) : 0;
    const skip = hole ? Math.ceil(hole / pitch - shift - 1e-8) - 1 : -1;
    if (skip >= last) continue;
    count += 2 * last + 1 + odd - (skip >= 0 ? 2 * skip + 1 + odd : 0);
    if (!x) continue;
    for (let a = -last; a <= last + odd; a++) {
      if (skip >= 0 && a >= -skip && a <= skip + odd) continue;
      const col = (a - shift) * pitch;
      let right = col + jitter * random(),
        dz = r ? jitter * random() : 0;
      if (round) {
        const rr = right * right + (dy + dz) ** 2;
        if (rr > radius * radius || rr < inner * inner) {
          right = col;
          dz = 0;
        }
      }
      x.push(Math.max(-radius, Math.min(radius, right)));
      z.push(Math.min(base + y + dz, base + 2 * radius));
    }
  }
  return count;
}

export function sandLayout(p) {
  // A missing override (older saved experiments) follows the shared grid.
  // Bound the frame cache without cropping the top or one side of the shape.
  const requested = p.grainsAcross || p.resolution,
    limit = p.samples > 180 ? 24000 : 32000;
  const count = sandRows(p, requested);
  if (count <= limit) return { across: requested, count };
  let low = 12,
    high = requested;
  while (high - low > 1) {
    const mid = (high + low) >>> 1;
    if (sandRows(p, mid) <= limit) low = mid;
    else high = mid;
  }
  return { across: low, count: sandRows(p, low) };
}

export function fillSand(p, x, z) {
  sandRows(p, sandLayout(p).across, x, z);
}
