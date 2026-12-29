// World axes: +x right, +y up. Only the last viewport conversion flips y.
// Both sides use local coordinates [along the opening, through the opening].
export function geometry(p) {
  const sweep = ['press', 'plate'].includes(p.scene) ? p.speed : 0;
  const direction = p.scene === 'floor' ? -1 : 1;
  const sin = Math.sin((p.angle * Math.PI) / 180),
    cos = Math.cos((p.angle * Math.PI) / 180);
  const height = p.size + p.gap;
  const entry = (time) => direction * Math.max(0, height - sweep * time);
  const source = (x, z, t) => [x, entry(t) + direction * z];
  const destination = (x, z, t) => [
    (x + p.slide * t) * sin + z * cos,
    -(x + p.slide * t) * cos + z * sin,
  ];
  const incoming = (u, v) => [u, direction * (v - sweep)];
  const outgoing = (u, v) => [(u + p.slide) * sin + v * cos, -(u + p.slide) * cos + v * sin];
  function cross(u, v) {
    if (p.rule === 'B') return [u, v];
    if (p.rule === 'C') return [0, 0];
    const [vx, vy] = incoming(u, v);
    return [vx * sin - vy * cos - p.slide, vx * cos + vy * sin];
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
    incoming,
    outgoing,
    cross,
  };
}

export function plan(p) {
  const sensor = p.object === 'sensor';
  const L = p.size,
    h = L / p.resolution;
  const extra = p.scene === 'plate' ? L * 0.7 + p.stop : L * 1.525;
  const flight = (L + p.gap + extra) / p.speed;
  const air = p.scene === 'moon' ? 1 / p.air : 0;
  const response = sensor ? Math.min(3, 900 / p.spring) : 0;
  const duration = p.fit ? Math.min(100, flight + air + response) : p.duration;
  const frames = p.samples;
  const interval = duration / (frames - 1);
  const rate = sensor
    ? Math.max(p.spring * 0.13, (p.speed / L) * 100, 10)
    : (p.stiffness + p.speed + Math.abs(p.slide) + p.gravity * duration * 0.001) / (h * p.steps);
  const iterations = Math.max(1, Math.ceil(rate * interval));
  return { h, frames, interval, duration, iterations, dt: interval / iterations };
}
