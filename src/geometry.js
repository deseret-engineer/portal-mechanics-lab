// The lab is the Earth entrance platform frame. Velocities are constant over
// the few milliseconds of a run. All angles are measured from horizontal.
export function geometry(p) {
  const sweep = ['press', 'plate'].includes(p.scene) ? p.speed : 0;
  const direction = p.scene === 'floor' ? -1 : 1;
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
  const relativeSpeed = Math.hypot(blueX, blueY + sweep);
  const height = p.size + p.gap;
  const entry = (t) => direction * Math.max(0, height - sweep * t);
  const source = (x, z, t) => [x, entry(t) + direction * z];
  // Local camera follows the destination surface, not a sliding portal.
  const destination = (x, z, t) => [
    (x + p.slide * t) * sin + z * cos,
    -(x + p.slide * t) * cos + z * sin,
  ];
  const labPosition = (x, z, t) => {
    const [X, Y] = destination(x, z, t);
    return [X + driftX * t, Y + driftY * t];
  };
  const incoming = (u, v) => [u, direction * (v - sweep)];
  const outgoing = (u, v) => [blueX + u * sin + v * cos, blueY - u * cos + v * sin];
  function cross(u, v) {
    if (p.rule === 'B') return [u, v];
    if (p.rule === 'C') return [0, 0];
    const [vx, vy] = incoming(u, v);
    // First subtract the full blue velocity in the same lab frame, then
    // project onto the exit axes. Never add orbital speed to air speed.
    return [(vx - blueX) * sin - (vy - blueY) * cos, (vx - blueX) * cos + (vy - blueY) * sin];
  }
  return {
    sweep,
    direction,
    sin,
    cos,
    height,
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
    h = L / p.resolution;
  const extra = p.scene === 'plate' ? L * 0.7 + Math.max(p.stop, sensor ? L : 0) : L * 1.525;
  const flight = (L + p.gap + extra) / p.speed;
  const air = p.scene === 'moon' ? 1 / p.air : 0;
  const response = sensor ? Math.min(3, 900 / p.spring) : 0;
  const duration = p.fit ? Math.min(100, flight + air + response) : p.duration;
  const frames = p.samples,
    interval = duration / (frames - 1);
  const axes = geometry(p);
  const slip = p.rule === 'A' ? Math.hypot(axes.blueX, axes.blueY) : 0;
  const rate = sensor
    ? Math.max(p.spring * 1.4, (((p.railSpeed + p.speed + slip) * 16 * p.cells) / L) * 3.5, 30)
    : (p.stiffness + p.speed + slip + p.gravity * duration * 0.001) / (h * p.steps);
  const iterations = Math.max(1, Math.ceil(rate * interval));
  return { h, frames, interval, duration, iterations, dt: interval / iterations };
}
