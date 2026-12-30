import { sensorSpec } from './sensor.js';
import { brush } from './art.js';
import { surface } from './drawing.js';

export const traces = {
  speed: [
    'Group speed in the room',
    'm/s',
    'Speed of the center of mass of particles already through, measured in the room.',
  ],
  localSpeed: [
    'Speed from Moon',
    'm/s',
    'Group speed relative to the lunar surface. The local camera follows this surface.',
  ],
  relativeSpeed: [
    'Speed relative to blue',
    'm/s',
    'Speed of the outgoing material’s center of mass relative to the blue opening, including sideways motion.',
  ],
  normal: [
    'Velocity away from blue',
    'm/s',
    'Average velocity perpendicular to the exit. Negative values mean motion toward the back of the opening.',
  ],
  progress: [
    'Transferred',
    '%',
    'Share of the object on the blue side, measured by particle count or sensor mass.',
  ],
  strain: [
    'Peak plastic strain',
    '%',
    'Largest accumulated permanent bond change on any particle. Warm colors indicate lasting deformation.',
  ],
  width: [
    'Spread along the opening',
    'mm',
    'Width of the particle group along the opening, across both sides.',
  ],
  reading: [
    'Axial acceleration',
    'g',
    'The signed acceleration estimate comes from proof mass displacement.',
  ],
  offset: [
    'Mass displacement',
    'mm',
    'Distance of the orange mass from the center mark along its housing.',
  ],
};
export function numberValue(x) {
  if (Math.abs(x) < 0.05) return '0';
  if (Math.abs(x) >= 1e6) return (x / 1e6).toFixed(2) + 'M';
  if (Math.abs(x) >= 1e4) return +(x / 1e3).toFixed(1) + 'k';
  return x.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
export function measure(f, key, cell = 0) {
  if (key === 'reading') return f.readings[cell] / 9.80665;
  if (key === 'offset') return f.offsets[cell];
  if (key === 'progress') return f.fraction * 100;
  if (key === 'strain') return f.peak * 100;
  return f[key];
}
export function explain(p, f, last, cell = 0) {
  const sensor = p.object === 'sensor';
  const full = f.total === f.data.length / 4;
  if (last && !full)
    return 'The run ended before everything crossed. Try increasing the simulated time in More settings.';
  if (sensor) {
    const value = f.readings[cell] / 9.80665;
    const info = f.limited[cell]
      ? 'This cell reached its travel stop. The reading is limited.'
      : !f.total
        ? 'Sensor 1 enters first. Select a square to follow that cell.'
        : !full
          ? 'Spring sections cross separately. A shock can travel along the casing before this cell reaches the opening.'
          : Math.abs(value) < 0.01
            ? 'The mass is centered. Constant speed alone produces no reading.'
            : 'The mass is moving against its springs. A positive reading points toward the nose.';
    return info;
  }
  if (!f.total) {
    if (p.scene === 'moon')
      return 'Air flowing toward the opening pulls the object upward. There is no air drag on the lunar side.';
    if (p.scene === 'floor')
      return 'The object is moving down toward a fixed entrance. Gravity adds to the launch speed.';
    return (
      'The orange entrance moves down at ' +
      p.speed +
      ' m/s. The object starts at rest on the platform. Watch what happens to the top first.'
    );
  }
  if (f.hit) {
    if (p.object === 'sand')
      return 'The first grains hit the plate and cannot continue forward. Other grains pile up and push them sideways.';
    return (
      'The first particles have hit the plate. The rest push against them, compressing the ' +
      (p.object === 'can' ? 'thin can walls.' : 'connected material.')
    );
  }
  if (p.scene === 'moon') {
    return {
      A: 'Earth-frame velocity stays unchanged at transfer. Subtract the lunar surface velocity to see how fast the object moves past the exit.',
      B: 'The exit carries the object with it. An observer on Earth also sees the Moon’s motion, which combines with the outgoing velocity as a vector.',
      C: 'New arrivals match the blue opening. If the opening is fixed on the Moon, Earth still sees them moving with the lunar surface.',
    }[p.rule];
  }
  if (p.rule === 'A') {
    if (p.scene === 'floor')
      return 'Velocity stays downward at the crossing, even when that takes a particle behind the blue plane. The exit angle alone does not redirect it.';

    return (
      'The moving press gives no direct boost at crossing. ' +
      (p.object === 'sand'
        ? 'Grains can still be pushed along by later collisions.'
        : 'A particle can still move afterward because its neighbors push and pull on it.')
    );
  }
  if (p.rule === 'C')
    return (
      'Each part matches the blue portal at crossing. ' +
      (p.slide
        ? 'The opening is sliding, so that still means motion in the room.'
        : 'Any later motion comes from gravity, contact or internal forces.')
    );
  return (
    'The object gains the approach speed in the exit direction. ' +
    (p.scene === 'moon'
      ? 'The air stops pushing at the opening. Lunar gravity acts on the other side.'
      : 'Parts that moved together enter the new frame together. No sudden relative motion is imposed.')
  );
}

export function chart(canvas, runs, keys, metric, index, last, time, cell = 0) {
  const { ctx, w, h } = surface(canvas);
  const dark = document.documentElement.dataset.theme === 'dark';
  const left = 61,
    right = w - 16,
    top = 14,
    bottom = h - 26;
  let high = 0,
    low = 0;
  for (const id of keys)
    for (const f of runs[id]?.frames || []) {
      const val = measure(f, metric, cell);
      high = Math.max(high, val);
      low = Math.min(low, val);
    }
  if (high - low < 0.1) high = low + 1;
  const x = (i) => left + ((right - left) * i) / last;
  const y = (value) => bottom - ((bottom - top) * (value - low)) / (high - low);
  ctx.font = '11px system-ui';
  ctx.fillStyle = dark ? '#adc1d3' : '#586c84';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let j = 0; j <= 2; j++) {
    const val = low + ((high - low) * j) / 2,
      py = y(val);
    ctx.strokeStyle = dark ? '#374350' : '#dde5ef';
    ctx.beginPath();
    ctx.moveTo(left, py);
    ctx.lineTo(right, py);
    ctx.stroke();
    ctx.fillText(numberValue(val), left - 8, py, left - 10);
  }
  ctx.fillText(time.toFixed(2) + ' ms', right, h - 8);
  ctx.fillText('0', left + 3, h - 8);
  for (const id of keys) {
    const run = runs[id];
    if (!run?.frames.length) continue;
    if (keys.length === 1 && run.first != null) {
      ctx.fillStyle = '#ffb04726';
      ctx.fillRect(
        x(run.first),
        top,
        Math.max(2, x(run.last ?? run.frames.length - 1) - x(run.first)),
        bottom - top,
      );
    }
    const color = dark
      ? keys.length > 1
        ? { A: '#44d5ae', B: '#739dff', C: '#c696f6' }[id]
        : '#78a9ff'
      : keys.length > 1
        ? { A: '#148775', B: '#2363df', C: '#935aca' }[id]
        : '#2061ea';
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.25;
    run.frames.forEach((f, j) => ctx.lineTo(x(j), y(measure(f, metric, cell))));
    ctx.stroke();
    const f = run.frames[index];
    if (f) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(index), y(measure(f, metric, cell)), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = dark ? '#cad5df' : '#2b4059';
  ctx.beginPath();
  ctx.moveTo(x(index), top - 3);
  ctx.lineTo(x(index), bottom + 3);
  ctx.stroke();
  return (px) => Math.round(last * Math.max(0, Math.min(1, (px - left) / (right - left))));
}

// Magnify the selected cell using the solver data, without drawing an
// extra, idealized spring. A centered proof mass corresponds to zero.
export function cellDetail(canvas, p, f, index) {
  const { ctx, w, h } = surface(canvas);
  const b = brush(ctx),
    { base, inner } = sensorSpec(p).cell(index);
  const dark = document.documentElement.dataset.theme === 'dark';
  const ink = dark ? '#d2dfed' : '#35495f',
    center = f.data[4 * (base + 8) + 1];
  const pitch = p.size / p.cells,
    scale = (w - 36) / pitch;
  const y = h * 0.49;
  function point(i) {
    const a = 4 * i;
    return [
      w * 0.5 + (f.data[a + 1] - center) * scale,
      y + (f.data[a] - f.data[4 * (base + 8)]) * scale,
    ];
  }
  const colored = (i) => (f.data[i * 4 + 3] ? p.blue : p.orange);
  const off = f.offsets[index],
    small = Math.abs(off) < 0.1;
  const shift = small ? (1000 * off).toFixed(1) + ' µm' : off.toFixed(2) + ' mm';
  b.text('Cell ' + (index + 1), 9, 13, 11, ink);
  b.text('Nose →', w - 9, 13, 11, ink, 500, 'right');
  b.line(w * 0.5, 26, w * 0.5, h - 27, dark ? '#748492' : '#9baaaf', 1);
  for (const i of [base + 1, base + 15]) {
    const [x0, y0] = point(i);
    b.box(x0 - 2, y0 - 19, 4, 38, ink, 1);
  }
  const chain = [base + 1, ...Array.from({ length: 13 }, (_, j) => inner + j), base + 15];
  for (let j = 1; j < chain.length; j++) {
    const i = chain[j],
      prev = chain[j - 1];
    b.line(...point(prev), ...point(i), ink, 1.5);
  }
  for (const i of chain) b.dot(...point(i), 2.7, colored(i));
  const [x0, y0] = point(inner + 6);
  b.box(x0 - (pitch * scale) / 16, y0 - 18, (pitch * scale) / 8, 36, '#ffa733', 2, ink);
  b.line(x0, y0 - 12, x0, y0 + 12, '#844a08');
  b.text(shift, w / 2, h - 13, 12, ink, 600, 'center');
}
