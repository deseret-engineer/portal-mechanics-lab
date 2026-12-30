import { geometry } from './geometry.js';
import { sensorSpec } from './sensor.js';

// Bound actual material in the destination site's frame. Partial sensor
// sections contribute only the corners already through the opening.
const measured = new WeakMap();
export function envelope(p, f) {
  if (measured.has(f)) return measured.get(f);
  const a = geometry(p);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    X = 0,
    Y = 0,
    count = 0;
  const include = (x, z, margin) => {
    const s = x + p.slide * f.t;
    const px = s * a.sin + z * a.cos,
      py = -s * a.cos + z * a.sin;
    minX = Math.min(minX, px - margin);
    minY = Math.min(minY, py - margin);
    maxX = Math.max(maxX, px + margin);
    maxY = Math.max(maxY, py + margin);
    X += px;
    Y += py;
    count++;
  };
  if (p.object === 'sensor') {
    const { pitch, rail } = sensorSpec(p);
    for (let i = 0; i < f.data.length; i += 4)
      if (f.data[i + 3]) include(f.data[i], f.data[i + 1], i / 4 < rail ? pitch * 0.54 : 0);
  } else {
    for (let i = 0; i < f.data.length; i += 4)
      if (f.data[i + 3]) include(f.data[i], f.data[i + 1], f.spacing ?? p.size / p.resolution);
  }
  const result = { minX, minY, maxX, maxY, center: count ? [X / count, Y / count] : null };
  measured.set(f, result);
  return result;
}

export function comparisonRows(width, count) {
  return count === 1 || width < 630;
}

// Visible rules share one orthographic exit camera, even if the material
// goes behind the exit or the operation is viewed before the first crossing.
export function layout(p, w, h, comparison = false, frames = []) {
  const a = geometry(p),
    L = p.size;
  const count = comparison ? frames.length || p.views.length : 1;
  const rows = comparison && comparisonRows(w, count);
  const panelW = comparison && !rows ? w / count : w,
    panelH = rows ? h / count : h;
  const stacked = comparison && !rows;
  const divider = stacked ? panelW : panelW * (rows ? 0.39 : 0.433);
  const head = comparison ? (rows ? 31 : 39) : 0;
  const cut = stacked ? panelH * 0.389 : panelH;
  const bottom = comparison ? (rows ? 25 : 36) : 0;
  const sourceBox = { x: 0, y: head, w: divider, h: cut - head - (rows ? bottom : 0) };
  const exitBox = {
    x: stacked ? 0 : divider,
    y: stacked ? cut : head,
    w: stacked ? panelW : panelW - divider,
    h: panelH - bottom - (stacked ? cut : head),
  };
  const compact = comparison || w < 600;
  const baseline = comparison ? sourceBox.y + sourceBox.h * 0.86 : h * 0.816;
  const chase = p.scene === 'chase';
  const chaseTop = comparison ? 29 : 62;
  const chaseBottom = comparison ? 7 : 33;
  let k = Math.min((divider * 0.624) / L, (sourceBox.h * (comparison ? 0.63 : 0.55)) / a.height);
  // Falling material can spread on the entrance side; keep the whole
  // source in view, even if another case is already through.
  {
    let span = Math.max(a.half + a.rim, L * 0.5 + Math.abs(a.offset));
    let behind = a.height,
      ahead = 0;
    for (const f of frames)
      if (f.fraction < 1) {
        const radius =
          p.object === 'sensor' ? (L / p.cells) * 0.53 : (f.spacing ?? L / p.resolution);
        for (let j = 0; j < f.data.length; j += 4)
          if (!f.data[j + 3]) {
            span = Math.max(span, Math.abs(f.data[j]) + radius);
            if (chase) {
              behind = Math.max(behind, radius - f.data[j + 1]);
              ahead = Math.max(ahead, radius + f.data[j + 1]);
            }
          }
      }
    k = chase
      ? Math.min(
          (divider * 0.49) / behind,
          (divider * 0.19) / ahead,
          Math.max(8, sourceBox.h - chaseTop - chaseBottom) / (2 * span),
        )
      : Math.min(k, (divider * 0.46) / span);
  }
  const t = frames[0]?.t || 0;
  const at = a.destination(0, 0, t);
  // Fit the full gate, its mount and one emerging body before considering
  // the actual extents. Keep the bounds stable during the initial approach.
  const plate = p.scene === 'plate';
  const length = plate ? Math.max(p.stop, p.object === 'sensor' ? L : 0) : L * 1.3;
  const half = a.half + a.rim;
  let minX = at[0] - half * a.sin - 0.13 * L,
    maxX = at[0] + half * a.sin + 0.13 * L;
  let minY = at[1] - half * a.cos - 0.14 * L,
    maxY = at[1] + half * a.cos + 0.13 * L;
  for (const edge of [-1, 1]) {
    const [x, y] = a.destination(edge * (plate ? half : 0.53 * L), length, t);
    maxX = Math.max(maxX, x + 0.065 * L);
    maxY = Math.max(maxY, y + 0.065 * L);
  }
  if (p.slide) {
    // Retain a fixed landmark so motion along the opening remains visible.
    minX = Math.min(minX, -L * 0.81 * a.sin);
    maxX = Math.max(maxX, L * 0.81 * a.sin);
    minY = Math.min(minY, -L * 0.81 * a.cos);
    maxY = Math.max(maxY, L * 0.81 * a.cos);
  }
  for (const f of frames) {
    const bounds = envelope(p, f);
    minX = Math.min(minX, bounds.minX - L * 0.06);
    minY = Math.min(minY, bounds.minY - L * 0.06);
    maxX = Math.max(maxX, bounds.maxX + L * 0.06);
    maxY = Math.max(maxY, bounds.maxY + L * 0.06);
  }
  // A long flight can put the portal kilometres away. Follow the object
  // in single view, retaining shared bounds throughout comparisons.
  let distance = 0;
  if (!comparison && frames[0]?.fraction === 1) {
    const bounds = envelope(p, frames[0]);
    const [cx, cy] = bounds.center;
    const range = Math.hypot(cx - at[0], cy - at[1]);
    if (range > L * 4) {
      distance = range;
      const pad = Math.max(
        0.24 * L,
        0.12 * Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY),
      );
      minX = Math.min(cx - 1.2 * L, bounds.minX - pad);
      maxX = Math.max(cx + 1.2 * L, bounds.maxX + pad);
      minY = Math.min(cy - 0.9 * L, bounds.minY - pad);
      maxY = Math.max(cy + 0.9 * L, bounds.maxY + pad);
    }
  }
  const padX = compact ? 8 : 24;
  const top = chase ? (comparison ? 25 : compact ? 62 : 50) : comparison ? 8 : compact ? 36 : 44;
  const low = comparison ? 10 : compact ? 33 : 46;
  const avail = exitBox.h - top - low;
  const fit = Math.min((exitBox.w - 2 * padX) / (maxX - minX), avail / (maxY - minY));
  let q = Math.min(fit, k * (comparison ? 1.42 : 1.08));
  if (p.object === 'sensor') q = Math.min(k, q);
  q *= comparison ? 1 : p.zoom;
  k *= comparison ? 1 : p.zoom;
  // The chase can travel many box widths. Pan the entire scene as a unit,
  // leaving room for both the object and the moving entrance on screen.
  const advance = chase ? a.source(0, 0, t)[0] - a.height : 0;
  const travel = a.approachSpeed > 0 ? a.approachSpeed * t : advance;
  const pan = chase
    ? Math.max(0, advance * k - 0.22 * divider * Math.min(1, travel / a.height))
    : 0;
  const chaseY = sourceBox.y + (sourceBox.h + chaseTop - chaseBottom) / 2;
  const source = (x, z, time) => {
    const [right, up] = a.source(x, z, time);
    if (chase) return [divider * 0.54 + (right - a.height) * k - pan, chaseY - up * k];
    const origin = p.scene === 'floor' ? sourceBox.y + sourceBox.h * 0.19 : baseline;
    return [divider / 2 + right * k, origin - up * k];
  };
  const project = (X, Y) => [
    exitBox.x + exitBox.w / 2 + (X - (minX + maxX) / 2) * q,
    exitBox.y + top + avail / 2 - (Y - (minY + maxY) / 2) * q,
  ];
  const dest = (x, z, time) => project(...a.destination(x, z, time));
  return {
    source,
    dest,
    project,
    distance,
    k,
    q,
    divider,
    pan,
    baseline,
    sourceBox,
    exitBox,
    stacked,
    rows,
    panelW,
    panelH,
    compact,
  };
}
