import { sensorSpec } from './sensor.js';
import { brush } from './art.js';
import { surface } from './drawing.js';
import { MPH } from './geometry.js';

export const traces = {
  rimHits: ['Barrier contacts', 'particles', 'Unique particles that touched a rim or the floor.'],
  faceHits: [
    'Exit support',
    'particles',
    'Particles deflected by the blue face or lunar ground after crossing.',
  ],
  pairs: ['Self-contact', 'pairs', 'Nearby nonbonded pairs in contact at the last step.'],
  speed: ['Group speed in the room', 'm/s', 'Exit group speed in the platform frame.'],
  mph: [
    'Live group speed',
    'mph',
    'Speed of the material already through, seen from the platform.',
  ],
  localSpeed: [
    'Speed from Moon',
    'm/s',
    'Group speed relative to the lunar surface. The local camera follows this surface.',
  ],
  relativeSpeed: ['Speed relative to blue', 'm/s', 'Exit group speed relative to blue.'],
  normal: ['Velocity away from blue', 'm/s', 'Signed velocity perpendicular to blue.'],
  progress: ['Transferred', '%', 'Fraction through by particle count or sensor mass.'],
  shortening: [
    'Can shortening',
    '%',
    'Loss of distance between the lid and base. A drop after impact shows rebound.',
  ],
  strain: ['Peak plastic strain', '%', 'Largest permanent stretch or fold estimate.'],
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
const oneDecimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
export function numberValue(x) {
  if (Math.abs(x) < 0.05) return '0';
  if (Math.abs(x) >= 1e6) return (x / 1e6).toFixed(2) + 'M';
  if (Math.abs(x) >= 1e4) return +(x / 1e3).toFixed(1) + 'k';
  return oneDecimal.format(x);
}
export function measure(f, key, cell = 0) {
  if (key === 'mph') return f.speed / MPH;
  if (key === 'reading') return f.readings[cell] / 9.80665;
  if (key === 'offset') return f.offsets[cell];
  if (key === 'progress') return f.fraction * 100;
  if (key === 'strain') return f.peak * 100;
  return f[key];
}
export function explain(p, f, last, cell = 0) {
  const full = f.total === f.data.length / 4;
  if (p.scene === 'chase' && !f.total && p.gateSpeed >= p.chaseSpeed)
    return 'The object never catches the entrance. Increase its speed or slow the entrance.';
  if (last && !full)
    return f.rimHits
      ? 'Some particles missed the opening. Widen it or reduce the offset.'
      : 'Transfer incomplete. Check alignment or extend the run.';
  if (p.object === 'sand' && f.faceHits && p.scene === 'press')
    return 'The blue face redirects grains that would travel backward. Grains can still scatter sideways.';
  if (!full && f.rimHits)
    return f.rimHits + ' particles touched a barrier. Only the lit segment transfers material.';
  if (p.object === 'sensor') {
    if (f.limited[cell]) return 'Travel limit reached. The reading is clipped.';
    if (p.scene === 'moon' && !f.total)
      return 'Air pushes the housing. The enclosed masses lag on their springs.';
    if (!f.total) return 'Sensor 1 leads. Red shows axial load magnitude.';
    if (!full) return 'Each spring segment crosses independently. Watch the shock travel.';
    return Math.abs(f.readings[cell]) < 0.1
      ? 'Mass centered. Constant speed produces no signal.'
      : 'Mass displacement measures axial load. Positive points toward the nose.';
  }
  if (f.hit) {
    if (p.object === 'can')
      return 'The walls buckle between the reinforced ends. Warm colors show permanent deformation.';
    return p.object === 'sand'
      ? 'Contact with the plate spreads grains sideways.'
      : 'The plate stops the front while the rear compresses it.';
  }
  if (p.scene === 'moon')
    return f.total && p.jet
      ? 'The lunar jet pulls nearby particles toward the local air speed.'
      : f.total
        ? 'The exit jet is off. Lunar gravity acts after transfer.'
        : 'Air flows toward the opening on Earth.';
  if (p.scene === 'chase') {
    if (!f.total) return 'The gap closes at ' + numberValue(p.chaseSpeed - p.gateSpeed) + ' mph.';
    return (
      'First out at ' +
      numberValue(f.crossingSpeed / MPH) +
      ' mph. Gravity and contact can change the speed afterward.'
    );
  }
  if (!f.total)
    return p.scene === 'floor'
      ? 'Gravity adds to the downward launch speed.'
      : 'The entrance descends at ' + p.speed + ' m/s.';
  if (p.rule === 'A')
    return p.scene === 'floor'
      ? 'The falling object keeps its speed at crossing.'
      : 'The press adds no velocity at crossing. Contact can still accelerate the object.';
  if (p.rule === 'C')
    return 'Each particle matches blue at transfer. Forces can move it afterward.';
  return 'The exit redirects the approach speed with the object.';
}

export function chart(
  canvas,
  runs,
  keys,
  metric,
  index,
  last,
  timing,
  cell = 0,
  comparing = keys.length > 1,
) {
  const { duration: time, split, window: focusTime } = timing;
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
  if (split) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillText(+focusTime.toFixed(3) + ' ms', x(split), h - 8);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = dark ? '#93a6b8' : '#738294';
    ctx.beginPath();
    ctx.moveTo(x(split), top);
    ctx.lineTo(x(split), bottom);
    ctx.stroke();
    ctx.restore();
  }
  for (const id of keys) {
    const run = runs[id];
    if (!run?.frames.length) continue;
    if (!comparing && run.first != null) {
      ctx.fillStyle = '#ffb04726';
      ctx.fillRect(
        x(run.first),
        top,
        Math.max(2, x(run.last ?? run.frames.length - 1) - x(run.first)),
        bottom - top,
      );
    }
    const color = dark
      ? comparing
        ? { A: '#44d5ae', B: '#739dff', C: '#c696f6' }[id]
        : '#78a9ff'
      : comparing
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
export function cellDetail(canvas, p, f, index, size) {
  const { ctx, w, h } = surface(canvas, size);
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
