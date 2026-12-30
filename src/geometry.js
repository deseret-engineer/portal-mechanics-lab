import { sandLayout } from './sand.js';
export const MPH = 0.44704; // metres per second per mile per hour
// The lab is the Earth entrance platform frame. Velocities are constant over
// each run. All angles are measured from horizontal.
export function geometry(p) {
  const sweep = ['press', 'plate'].includes(p.scene) ? p.speed : 0;
  const chase = p.scene === 'chase';
  // A horizontal guide supports the incoming object against gravity.
  const direction = chase ? 0 : p.scene === 'floor' ? -1 : 1;
  const gateSpeed = chase ? p.gateSpeed * MPH : 0;
  const approachSpeed = chase ? (p.chaseSpeed - p.gateSpeed) * MPH : p.speed;
  const sin = Math.sin((p.angle * Math.PI) / 180),
    cos = Math.cos((p.angle * Math.PI) / 180);
  const lunar = p.scene === 'moon' && p.orbitalMotion;
  const bearing = (p.bearing * Math.PI) / 180;
  // Speeds of the two sites projected into the simulated plane. The signed
  // spin at the sub-Earth point opposes the Moon's orbital direction.
  const driftX = lunar ? (p.orbit + p.lunarSpin) * Math.cos(bearing) - p.earthSpin : 0;
  const driftY = lunar ? (p.orbit + p.lunarSpin) * Math.sin(bearing) : 0;
  const blueX = driftX + p.slide * sin,
    blueY = driftY - p.slide * cos;
  const relativeSpeed = Math.hypot(blueX - gateSpeed, blueY + sweep);
  const blueTangent = blueX * sin - blueY * cos;
  const blueNormal = blueX * cos + blueY * sin;
  const height = p.size + p.gap;
  const half = (p.size * p.opening) / 200;
  const rim = p.size * 0.065;
  const offset = (p.size * p.offset) / 100;
  // A mounted exit supports returning material only across its face.
  // A horizontal lunar exit is flush with the surrounding ground.
  const backing = p.scene === 'floor' ? 0 : p.scene === 'moon' && p.angle === 90 ? Infinity : half;
  const entry = (t) =>
    chase ? height + gateSpeed * t : direction * Math.max(0, height - sweep * t);
  const source = (x, z, t) => (chase ? [entry(t) + z, x] : [x, entry(t) + direction * z]);
  // Local camera follows the destination surface, not a sliding portal.
  const destination = (x, z, t) => [
    (x + p.slide * t) * sin + z * cos,
    -(x + p.slide * t) * cos + z * sin,
  ];
  const labPosition = (x, z, t) => {
    const [X, Y] = destination(x, z, t);
    return [X + driftX * t, Y + driftY * t];
  };
  const platformNormal = (v, time) => v + gateSpeed - (time * sweep <= height + 1e-8 ? sweep : 0);
  const incoming = (u, v, time = 0) =>
    chase ? [platformNormal(v, time), u] : [u, direction * platformNormal(v, time)];
  const outgoing = (u, v) => [blueX + u * sin + v * cos, blueY - u * cos + v * sin];
  function cross(u, v, time = 0) {
    if (p.rule === 'B') return [u, v];
    if (p.rule === 'C') return [0, 0];
    // A rotates the platform-frame components into the exit basis. Subtract
    // blue's motion in that basis so outgoing() adds it back exactly once.
    return [u - blueTangent, platformNormal(v, time) - blueNormal];
  }
  return {
    sweep,
    approachSpeed,
    direction,
    sin,
    cos,
    height,
    half,
    rim,
    offset,
    backing,
    entry,
    source,
    destination,
    labPosition,
    incoming,
    outgoing,
    cross,
    driftX,
    driftY,
    blueX,
    blueY,
    relativeSpeed,
  };
}

export function plan(p) {
  const sensor = p.object === 'sensor';
  const L = p.size,
    h = L / (p.object === 'sand' ? sandLayout(p).across : p.resolution);
  const extra = p.scene === 'plate' ? L * 0.7 + Math.max(p.stop, sensor ? L : 0) : L * 1.525;
  const axes = geometry(p);
  const chase = p.scene === 'chase';
  const flight = chase
    ? (2.2 * L + p.gap) /
      (axes.approachSpeed > 0 ? axes.approachSpeed : Math.max(1, -axes.approachSpeed))
    : (L + p.gap + extra) / p.speed;
  const air = p.scene === 'moon' ? 1 / p.air : 0;
  const response = sensor ? Math.min(3, 900 / p.spring) : 0;
  const window = Math.min(10000, flight + air + response);
  const duration = p.fit ? window : p.duration;
  // Keep the transfer visible even when the flight lasts several seconds.
  // All cases share these timestamps. The two portions are individually linear.
  const frames = p.samples,
    last = frames - 1;
  const split = p.focus && duration > 3 * window ? Math.round(last * 0.55) : 0;
  const interval = split ? window / split : duration / last;
  const timeAt = (i) =>
    i === last
      ? duration
      : split && i > split
        ? window + ((i - split) * (duration - window)) / (last - split)
        : i * interval;
  const slip = p.rule === 'A' ? Math.hypot(axes.blueX, axes.blueY) : 0;
  // Bound motion per step and spring stability independently. Translation
  // through an empty gate does not increase a spring's natural frequency.
  const travel =
    (chase
      ? Math.max(Math.abs(axes.approachSpeed), p.chaseSpeed * MPH)
      : p.speed * Math.max(1, p.scene === 'moon' ? p.jet * 0.01 : 1)) +
    slip +
    p.gravity * window * 0.001;
  const materialSpeed = p.object === 'can' ? p.canWave : p.stiffness;
  const springLimit = Math.min(p.steps, 0.28 / (1 + Math.max(0, p.drag - 0.32) * 1.6));
  const rate = sensor
    ? Math.max(p.spring * 1.4, (Math.max(p.railSpeed * 2.6, travel * 3.5) * 16 * p.cells) / L, 30)
    : Math.max(materialSpeed / springLimit, travel / p.steps) / h;
  const iterations = Math.max(1, Math.ceil(rate * interval));
  return {
    h,
    frames,
    interval,
    duration,
    iterations,
    materialSpeed,
    dt: Math.min(1 / rate, interval),
    // Once every particle has crossed, orbital speed is a common drift.
    // Internal forces still need the full material stability bound.
    freeDt: sensor
      ? 1 / rate
      : Math.min((h * springLimit) / materialSpeed, (h * p.steps) / (travel - slip), interval),
    window,
    split,
    timeAt,
  };
}

// Jet envelope is shared by the force field and its streamlines.
export function jetWidth(half, z) {
  return half + 0.22 * z;
}
export function jetSpeed(p, z) {
  return p.speed * p.jet * 0.01 * Math.max(0, 1 - z / (p.size * 2)) ** 2;
}
export function airField(p, axes) {
  const extent = 2 * p.size,
    half = axes.half;
  return (i, x, z, u, v, out, alpha) => {
    const d = out ? z[i] : -z[i];
    if (d < 0 || (out && (!p.jet || d >= extent))) return;
    const width = jetWidth(half, d),
      r = x[i] / width;
    if (Math.abs(r) >= 1) return;
    const speed = out ? jetSpeed(p, d) : p.speed;
    const weight = alpha * Math.min(1, 4 * (1 - Math.abs(r))) * (out ? 1 - d / extent : 1);
    v[i] += (speed - v[i]) * weight;
    if (out) u[i] += (0.22 * r * speed - u[i]) * weight;
  };
}
