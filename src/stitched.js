import { geometry } from './geometry.js';
import { surface, material, palette, drawRule } from './drawing.js';
import { brush } from './art.js';
import { visibleRules } from './settings.js';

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

// The chosen reference stays at the panel center. Fit symmetrically
// around it so a long flight or an off-center impact never crops material.
export function stitchedCamera(p, frame, w, h, comparisonFrames = [frame]) {
  const { half } = geometry(p),
    L = p.size;
  let cx = 0,
    cz = 0,
    extentX,
    extentZ;
  if (p.anchor === 'portal') {
    // Hold one scale through a full crossing and share the widest
    // bounds across cases. The hoop stays aligned even after one case flies off.
    extentX = Math.max(half, 0.6 * L);
    extentZ = L;
    for (const f of comparisonFrames) {
      const { left, right, bottom, top } = joinedBounds(p, f);
      extentX = Math.max(extentX, -left, right);
      extentZ = Math.max(extentZ, -bottom, top);
    }
  } else {
    const { left, right, bottom, top } = joinedBounds(p, frame);
    cx = (left + right) * 0.5;
    cz = (bottom + top) * 0.5;
    // Include the hoop on approach, then let it leave the view while
    // the camera follows the material over arbitrarily long flights.
    extentX = Math.max((right - left) * 0.5, 0.6 * L, half + Math.min(Math.abs(cx), 0.35 * L));
    extentZ = Math.max((top - bottom) * 0.5, 0.5 * L + 0.4 * Math.min(Math.abs(cz), 0.85 * L));
  }
  const k = Math.min((w - 38) / (2 * extentX), (h - 84) / (2 * extentZ));
  const ox = w * 0.5 - cx * k,
    oy = h * 0.5 + cz * k;
  return {
    k,
    ox,
    oy,
    half: half * k,
    sourceBox: { x: 0, y: 0, w, h },
    source: (x, z) => [ox + x * k, oy - z * k],
  };
}

function hoop(b, view, p, front, dark, comparison) {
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
      b.text(
        'Opening  ' + dir,
        comparison ? 12 : w / 2,
        h - 13,
        11,
        dark ? '#bed2e4' : '#445975',
        550,
        comparison ? 'left' : 'center',
      );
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

export function renderStitched(canvas, p, runs, index, comparison, selection, size) {
  const { ctx: c, w, h } = surface(canvas, size);
  const b = brush(c),
    colors = palette(p),
    dark = document.documentElement.dataset.theme === 'dark';
  const ids = visibleRules(p, comparison),
    stacked = comparison && w < 570;
  const W = stacked ? w : w / ids.length,
    H = stacked ? h / ids.length : h;
  const ink = dark ? '#d0dfed' : '#30475d';
  const rect = { x: 0, y: 0, w: W, h: H };
  const frames = ids.map((id) => runs[id].frames[index]);
  const fixed = p.anchor === 'portal' && stitchedCamera(p, frames[0], W, H, frames);
  ids.forEach((id, col) => {
    const f = frames[col];
    const view = fixed || stitchedCamera(p, f, W, H);
    c.save();
    c.translate(stacked ? 0 : col * W, stacked ? col * H : 0);
    b.clip(rect);
    if (p.grid) b.grid(rect, 22);
    else b.box(0, 0, W, H, dark ? '#11171e' : '#f7f9fb');
    hoop(b, view, p, false, dark, comparison);
    material(b, view, p, f, null, colors, null, selection);
    hoop(b, view, p, true, dark, comparison);
    if (comparison) {
      drawRule(b, id, 9, 19, W - 18);
    } else {
      b.dot(18, 18, 3.6, p.orange);
      b.text('Entrance', 28, 18, 11, ink, 600);
      b.dot(98, 18, 3.6, p.blue);
      b.text('Exit', 108, 18, 11, ink, 600);
      b.scaleMark(view.k, 16, H - 16, dark);
    }
    b.text(
      Math.round(f.fraction * 100) + '% through',
      W - 14,
      comparison ? H - 13 : 18,
      11,
      ink,
      600,
      'right',
    );
    if (col) {
      if (stacked) b.line(0, 0.5, W, 0.5, dark ? '#354050' : '#dae2ec');
      else b.line(0.5, 0, 0.5, H, dark ? '#354050' : '#dae2ec');
    }
    c.restore();
    c.restore();
  });
  canvas.dataset.frame = index;
}
