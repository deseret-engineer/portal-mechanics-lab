import { geometry } from './geometry.js';
import { surface, material, palette } from './drawing.js';
import { brush } from './art.js';
import { rules } from './settings.js';

// In the solver, x is tangent to the opening and positive z points out of
// blue. These are the coordinates before either camera rotates the body.
export function joinedBounds(p, frame) {
  let left = Infinity,
    right = -Infinity,
    bottom = Infinity,
    top = -Infinity;
  const data = frame.data;
  for (let j = 0; j < data.length; j += 4) {
    left = Math.min(left, data[j]);
    right = Math.max(right, data[j]);
    bottom = Math.min(bottom, data[j + 1]);
    top = Math.max(top, data[j + 1]);
  }
  const margin = p.object === 'sensor' ? (p.size * 0.55) / p.cells : frame.spacing * 0.5;
  return { left: left - margin, right: right + margin, bottom: bottom - margin, top: top + margin };
}

export function stitchedCamera(p, frame, w, h) {
  const { left, right, bottom, top } = joinedBounds(p, frame),
    { half } = geometry(p),
    L = p.size;
  const cx = (left + right) * 0.5,
    cz = (bottom + top) * 0.5;
  // Follow the material and leave room for the hoop on approach. Once
  // it has passed, keep the object large instead of zooming out forever.
  const cover = Math.max(L * 0.6, half);
  const xMin = Math.min(left, cx - Math.max(0.6 * L, Math.min(cover + cx, cover + 0.35 * L)));
  const xMax = Math.max(right, cx + Math.max(0.6 * L, Math.min(cover - cx, cover + 0.35 * L)));
  const span = Math.max(L, top - bottom);
  const zMin = Math.min(bottom, cz - span * 0.5, Math.max(0, cz - span * 0.85));
  const zMax = Math.max(top, cz + span * 0.5, Math.min(0, cz + span * 0.85));
  const k = Math.min((w - 38) / (xMax - xMin), (h - 84) / (zMax - zMin));
  const ox = w * 0.5 - 0.5 * (xMin + xMax) * k,
    oy = h * 0.5 + 0.5 * (zMin + zMax) * k;
  return {
    k,
    ox,
    oy,
    half: half * k,
    sourceBox: { x: 0, y: 0, w, h },
    source: (x, z) => [ox + x * k, oy - z * k],
  };
}

function hoop(b, view, p, front, dark) {
  const { c, line, dot } = b,
    {
      ox,
      oy,
      half,
      sourceBox: { w, h },
    } = view;
  const depth = Math.min(17, half * 0.115);
  if (oy + depth < 25 || oy - depth > h - 19 || ox + half < 0 || ox - half > w) {
    if (front) {
      const dir = oy < 25 ? '↑' : oy > h - 19 ? '↓' : ox < 0 ? '←' : '→';
      b.text('Opening  ' + dir, w / 2, h - 13, 11, dark ? '#bed2e4' : '#445975', 550, 'center');
    }
    return;
  }
  c.save();
  c.lineCap = 'round';
  if (!front) {
    c.setLineDash([3, 4]);
    line(ox - half, oy, ox + half, oy, dark ? '#c1d3ee99' : '#31536b88', 1.1);
    c.setLineDash([]);
  }
  const start = front ? 0 : Math.PI;
  for (const [color, width] of [
    [dark ? '#091526cc' : '#ffffffeb', 7],
    [front ? p.orange : p.blue, 4.3],
    ['#ffffff91', 1],
  ]) {
    c.beginPath();
    c.ellipse(ox, oy, half, depth, 0, start, start + Math.PI);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  if (front) {
    for (const x of [ox - half, ox + half]) {
      dot(x, oy, 4.5, dark ? '#bdcfdf' : '#354961');
      dot(x, oy, 2.3, dark ? '#283849' : '#f2f6fa');
    }
    // The front ellipse suggests depth. The actual crossing is the
    // straight diameter, shown on top of the particles for precise timing.
    c.setLineDash([3, 4]);
    line(ox - half + 6, oy, ox + half - 6, oy, dark ? '#f5f9ffae' : '#222e4188', 0.95);
  }
  c.restore();
}

export function renderStitched(canvas, p, runs, index, comparison, selection) {
  const { ctx: c, w, h } = surface(canvas);
  const b = brush(c),
    colors = palette(p),
    dark = document.documentElement.dataset.theme === 'dark';
  const ids = comparison ? ['A', 'B', 'C'] : [p.rule],
    stacked = comparison && h > w;
  const W = stacked ? w : w / ids.length,
    H = stacked ? h / ids.length : h;
  const ink = dark ? '#d0dfed' : '#30475d';
  const rect = { x: 0, y: 0, w: W, h: H };
  ids.forEach((id, col) => {
    const f = runs[id].frames[index];
    const view = stitchedCamera(p, f, W, H);
    c.save();
    c.translate(stacked ? 0 : col * W, stacked ? col * H : 0);
    b.clip(rect);
    if (p.grid) b.grid(rect, 22);
    else b.box(0, 0, W, H, dark ? '#11171e' : '#f7f9fb');
    hoop(b, view, p, false, dark);
    material(b, view, p, f, null, colors, null, selection);
    hoop(b, view, p, true, dark);
    if (comparison) {
      b.text(id + ' · ' + rules[id][0], 14, 17, 12, ink, 650);
    } else {
      b.dot(18, 18, 3.6, p.orange);
      b.text('Entrance', 28, 18, 11, ink, 600);
      b.dot(98, 18, 3.6, p.blue);
      b.text('Exit', 108, 18, 11, ink, 600);
      b.scaleMark(view.k, 16, H - 16, dark);
    }
    b.text(Math.round(f.fraction * 100) + '% through', W - 14, 18, 11, ink, 600, 'right');
    if (col) {
      if (stacked) b.line(0, 0.5, W, 0.5, dark ? '#354050' : '#dae2ec');
      else b.line(0.5, 0, 0.5, H, dark ? '#354050' : '#dae2ec');
    }
    c.restore();
    c.restore();
  });
  canvas.dataset.frame = index;
}
