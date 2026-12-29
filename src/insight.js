import { surface } from './drawing.js';

export const traces = {
  speed: [
    'Group speed in the room',
    'm/s',
    'Speed of the center of mass of particles already through, measured in the room.',
  ],
  normal: [
    'Velocity away from blue',
    'm/s',
    'Average velocity perpendicular to the exit. Negative values mean motion toward the back of the opening.',
  ],
  progress: ['Transferred', '%', 'Fraction of particles that have reached the blue side.'],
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
    'Spring reading',
    'm/s²',
    'The spring estimates axial acceleration from its displacement. Oscillation is the proof mass bouncing.',
  ],
  offset: [
    'Mass displacement',
    'mm',
    'Distance of the orange mass from the center mark along its housing.',
  ],
};
export function numberValue(x) {
  if (Math.abs(x) < 0.05) return '0';
  if (Math.abs(x) > 99999) return x.toExponential(1);
  return x.toLocaleString('en-US', { maximumFractionDigits: 1 });
}
export function measure(f, key) {
  if (key === 'progress') return (f.total * 400) / f.data.length;
  if (key === 'strain') return f.peak * 100;
  return f[key];
}
export function explain(p, f, last) {
  const sensor = p.object === 'sensor';
  const full = f.total === f.data.length / 4;
  if (last && !full)
    return 'The run ended before everything crossed. Try increasing the simulated time in More settings.';
  if (f.clipped)
    return 'The mass reached its travel limit. The sensor cannot measure the full acceleration while the mass is against the stop.';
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
    if (sensor)
      return 'The plate stops the housing. The mass keeps moving and the spring pulls it back toward the center.';
    if (p.object === 'sand')
      return 'The first grains hit the plate and cannot continue forward. Other grains pile up and push them sideways.';
    return (
      'The first particles have hit the plate. The rest push against them, compressing the ' +
      (p.object === 'can' ? 'thin can walls.' : 'connected material.')
    );
  }
  if (sensor && Math.abs(f.offset) > 0.1)
    return 'The housing and the mass moved differently. Spring force pulls the orange mass back toward the green mark. Damping reduces each swing.';
  if (p.rule === 'A') {
    if (p.scene === 'floor')
      return 'Velocity stays downward at the crossing, even when that takes a particle behind the blue plane. The exit angle alone does not redirect it.';
    if (p.scene === 'moon')
      return 'Particles keep the upward motion they gained from the air. After crossing, the air stops pushing them and lunar gravity acts instead.';
    if (sensor)
      return 'A stationary housing receives no kick from the press under this rule. Once it is free, gravity accelerates the mass and housing together.';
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

export function chart(canvas, runs, keys, metric, index, last, time) {
  const { ctx, w, h } = surface(canvas);
  const left = 61,
    right = w - 16,
    top = 14,
    bottom = h - 26;
  let high = 0,
    low = 0;
  for (const id of keys)
    for (const f of runs[id]?.frames || []) {
      const val = measure(f, metric);
      high = Math.max(high, val);
      low = Math.min(low, val);
    }
  if (high - low < 0.1) high = low + 1;
  const x = (i) => left + ((right - left) * i) / last;
  const y = (value) => bottom - ((bottom - top) * (value - low)) / (high - low);
  ctx.font = '11px system-ui';
  ctx.fillStyle = '#586c84';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let j = 0; j <= 2; j++) {
    const val = low + ((high - low) * j) / 2,
      py = y(val);
    ctx.strokeStyle = '#dde5ef';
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
    const color = keys.length > 1 ? { A: '#148775', B: '#2363df', C: '#935aca' }[id] : '#2061ea';
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.25;
    run.frames.forEach((f, j) => ctx.lineTo(x(j), y(measure(f, metric))));
    ctx.stroke();
    const f = run.frames[index];
    if (f) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(index), y(measure(f, metric)), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#2b4059';
  ctx.beginPath();
  ctx.moveTo(x(index), top - 3);
  ctx.lineTo(x(index), bottom + 3);
  ctx.stroke();
  return (px) => Math.round(last * Math.max(0, Math.min(1, (px - left) / (right - left))));
}
