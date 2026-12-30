import { sensorSpec } from './sensor.js';
// Canvas drawing helpers, all dimensions in CSS pixels.
export function brush(c) {
  const dark = document.documentElement.dataset.theme === 'dark';
  function ramp(x, y, X, Y, ...colors) {
    const g = c.createLinearGradient(x, y, X, Y);
    colors.forEach((s, i) => g.addColorStop(i / (colors.length - 1), s));
    return g;
  }
  function box(x, y, w, h, fill, r = 0, stroke = null, weight = 1) {
    if (!r && !stroke) {
      c.fillStyle = fill;
      c.fillRect(x, y, w, h);
      return;
    }
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = weight;
      c.stroke();
    }
  }
  function line(x, y, X, Y, color, width = 1) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function poly(points, fill) {
    c.beginPath();
    for (const p of points) c.lineTo(...p);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  function dot(x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function text(label, x, y, size = 12, color = '#425772', weight = 600, align = 'left', maxWidth) {
    c.textBaseline = 'middle';
    c.textAlign = align;
    c.fillStyle = color;
    c.font = weight + ' ' + size + 'px system-ui,sans-serif';
    c.fillText(label, x, y, maxWidth);
  }
  function arrow(x, y, dx, dy, color) {
    const len = Math.hypot(dx, dy);
    if (len < 5) return;
    c.save();
    c.translate(x, y);
    c.rotate(Math.atan2(dy, dx));
    line(0, 0, len - 5, 0, color, 1.7);
    poly(
      [
        [len, 0],
        [len - 8, -3.8],
        [len - 8, 3.8],
      ],
      color,
    );
    c.restore();
  }
  function clip(rect) {
    c.save();
    c.beginPath();
    // Panels are axis-aligned. Clip at whole backing pixels to avoid
    // allocating an anti-alias mask over the full canvas on every draw.
    const m = c.getTransform();
    const x = Math.round(rect.x * m.a + m.e),
      y = Math.round(rect.y * m.d + m.f);
    const w = Math.round((rect.x + rect.w) * m.a + m.e) - x;
    const h = Math.round((rect.y + rect.h) * m.d + m.f) - y;
    c.rect((x - m.e) / m.a, (y - m.f) / m.d, w / m.a, h / m.d);
    c.clip();
  }
  function bolt(x, y, r) {
    dot(x, y, r, '#1c3048');
    dot(x, y - 0.2, r * 0.76, '#c3d2df');
    line(x - 0.4 * r, y + 0.25 * r, x + 0.4 * r, y - 0.25 * r, '#36526a', 0.75);
  }
  function rail(half, thick, rim, color, face = false) {
    const y = thick;
    if (!face) {
      box(
        -half,
        0,
        2 * half,
        y,
        ramp(0, 0, 0, y, '#607792', '#2b4059', '#172b41'),
        y * 0.26,
        '#14283d',
      );
      line(-half + 2, y * 0.4, half - 2, y * 0.4, '#a1b6d1', 0.8);
      return;
    }
    for (const d of [-1, 1]) {
      const end = d * (half + rim / 2);
      box(
        end - rim / 2,
        -rim * 0.12,
        rim,
        y + rim * 0.12,
        ramp(0, 0, 0, y, '#e1eaf0', '#91a6bd', '#556b83'),
        Math.min(1.5, rim * 0.15),
        '#223950',
      );
      if (rim > 2) bolt(end, y * 0.52, Math.min(rim * 0.23, y * 0.18));
    }
    c.save();
    const t = Math.max(1.5, y * 0.32);
    const spread = t / 2 + 6;
    box(
      -half,
      -spread,
      half * 2,
      spread * 2,
      ramp(
        0,
        -spread,
        0,
        spread,
        color + '00',
        color + '18',
        color + '66',
        color + 'a8',
        color + '66',
        color + '18',
        color + '00',
      ),
      Math.min(spread, half),
    );
    box(-half, -t / 2, half * 2, t, color, Math.min(t / 2, half));
    line(-half * 0.99, -t * 0.15, half * 0.99, -t * 0.15, '#ffffffbc', Math.min(1, t * 0.28));
    c.restore();
  }
  function grid(rect, spacing, pan = 0) {
    const { x, y, w, h } = rect;
    box(x - 1, y - 1, w + 2, h + 2, dark ? '#11171e' : '#f7f9fb');
    c.fillStyle = dark ? '#708daa24' : '#809ab322';
    const first = (((w / 2 - pan) % spacing) + spacing) % spacing;
    for (let i = x + first; i < x + w; i += spacing) c.fillRect(i - 0.35, y, 0.7, h);
    for (let j = y + ((h / 2) % spacing); j < y + h; j += spacing) c.fillRect(x, j - 0.35, w, 0.7);
  }
  function scaleMark(pxPerMm, x, y, dark) {
    const mm = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000]
      .filter((k) => k * pxPerMm <= 55)
      .at(-1);
    if (!mm) return;
    const l = mm * pxPerMm,
      color = dark ? '#c3d9ed' : '#61758b';
    line(x, y, x + l, y, color, 1.2);
    line(x, y - 3, x, y + 3, color);
    line(x + l, y - 3, x + l, y + 3, color);
    text(mm >= 1000 ? mm / 1000 + ' m' : mm + ' mm', x + l + 7, y, 10, color, 550);
  }
  return { c, box, line, poly, clip, text, dot, ramp, arrow, bolt, rail, grid, scaleMark };
}

// Draw actual simulated nodes in local axial coordinates. A link straddling
// the opening is split at z=0. Only the part belonging to this view is drawn.
export function stick(b, p, f, right, project, k, hits, focus, compare) {
  const { c } = b,
    spec = sensorSpec(p),
    { rail, pitch, count } = spec;
  // The stick is drawn in (normal, tangent) order. Derive both directions
  // from the active camera, including a moving, horizontal entrance.
  const [ox, oy] = project(0, 0, f.t);
  const [nx, ny] = project(0, 1, f.t);
  const [tx, ty] = project(1, 0, f.t);
  c.save();
  c.transform(nx - ox, ny - oy, tx - ox, ty - oy, ox, oy);
  const data = f.data;
  const node = (i) => ({
    x: data[4 * i + 1],
    y: data[4 * i],
    out: right === null ? null : !!data[4 * i + 3],
  });
  function runs(indices) {
    const lines = [];
    let path = [];
    for (let j = 0; j < indices.length; j++) {
      const v = node(indices[j]);
      if (j > 0) {
        const u = node(indices[j - 1]);
        if (u.out !== v.out) {
          const w = Math.abs(u.x) + Math.abs(v.x);
          path.push({
            x: 0,
            y: w ? (u.y * Math.abs(v.x) + v.y * Math.abs(u.x)) / w : (u.y + v.y) / 2,
          });
          if (v.out !== right) {
            lines.push(path);
            path = [];
          }
        }
      }
      if (v.out === right) path.push(v);
    }
    if (path.length) lines.push(path);
    return lines;
  }
  function strip(points, lo, hi, fill) {
    c.beginPath();
    for (const v of points) c.lineTo(v.x, v.y + lo * pitch);
    for (let j = points.length - 1; j >= 0; j--) c.lineTo(points[j].x, points[j].y + hi * pitch);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  const frame = runs(Array.from({ length: rail }, (_, i) => i));
  for (const line of frame) {
    strip(line, -0.53, 0.53, '#1d2c3b');
    for (const side of [-1, 1]) {
      strip(line, side * 0.41, side * 0.5, '#96aabd');
      strip(line, side * 0.43, side * 0.465, '#e2ebf4');
    }
  }
  for (let id = 0; id < count; id++) {
    const { base, inner } = spec.cell(id),
      active = id === focus;
    const mid = node(base + 8);
    if (mid.out === right && hits) hits.push(...project(mid.y, mid.x, f.t), id);
    const housing = runs(Array.from({ length: 17 }, (_, i) => base + i));
    for (const line of housing) {
      if (active && !compare) {
        strip(line, -0.41, 0.41, '#124f58');
        for (const side of [-1, 1]) strip(line, side * 0.44, side * 0.57, '#00c9b1');
      }
      strip(line, -0.33, 0.33, active && !compare ? '#123c4b' : '#0e1b29');
    }
    for (const end of [base, base + 16]) {
      const v = node(end);
      if (v.out === right)
        b.line(v.x, v.y - pitch * 0.5, v.x, v.y + pitch * 0.5, '#8196a8', pitch * 0.066);
    }
    for (const start of [0, 6]) {
      const indices = Array.from({ length: 7 }, (_, j) =>
        start === 0 ? (j === 0 ? base + 1 : inner + j - 1) : j === 6 ? base + 15 : inner + 7 + j,
      );
      for (const line of runs(indices)) {
        c.beginPath();
        for (const v of line) c.lineTo(v.x, v.y);
        c.strokeStyle = '#d9eaf6';
        c.lineJoin = 'round';
        c.lineWidth = Math.max(0.64 / k, pitch * 0.03);
        c.stroke();
      }
    }
    for (const line of runs([inner + 5, inner + 6, inner + 7])) {
      strip(line, -0.3, 0.3, '#ffab42');
      strip(line, -0.27, -0.16, '#ffd490');
    }
    if (active && !compare && mid.out === right) {
      b.line(mid.x, mid.y - pitch * 0.46, mid.x, mid.y - pitch * 0.84, '#028d80', 1.4 / k);
      b.dot(mid.x, mid.y - pitch * 0.84, 2.6 / k, '#00bcaa');
    }
  }
  c.restore();
}
let sky;
function planet() {
  if (sky) return sky;
  sky = document.createElement('canvas');
  sky.width = sky.height = 216;
  const c = sky.getContext('2d'),
    { dot } = brush(c);
  const glow = c.createRadialGradient(108, 108, 70, 108, 108, 108);
  glow.addColorStop(0, '#aceaff');
  glow.addColorStop(0.16, '#409dff69');
  glow.addColorStop(1, '#2862ae00');
  dot(108, 108, 108, glow);
  const image = c.getImageData(0, 0, 216, 216);
  for (let row = 0; row < 216; row++)
    for (let col = 0; col < 216; col++) {
      const x = (col - 108) / 74,
        y = (row - 108) / 74;
      const d = 1 - x * x - y * y;
      if (d <= 0) continue;
      const z = Math.sqrt(d),
        u = Math.atan2(x, z),
        v = Math.asin(y);
      const light = Math.max(0, -0.77 * x - 0.48 * y + 0.28 * z);
      const land =
        Math.sin(8 * u + 2 * Math.sin(6 * v)) +
        Math.cos(v * 10 + Math.sin(5 * u)) +
        Math.cos(23 * v - 9 * u) * 0.47;
      const cloud = Math.max(
        0,
        Math.sin(v * 42 + Math.sin(u * 6) * 3 + Math.cos(u * 13 + v * 29)) +
          0.53 * Math.sin(u * 23 - v * 40) +
          Math.cos(u * 12 + v * 6) -
          0.76,
      );
      const color = land > 1 ? [87, 150, 130] : [29, 102, 193];
      const index = 4 * (row * 216 + col);
      for (let j = 0; j < 3; j++)
        image.data[index + j] =
          [5, 17, 39][j] +
          Math.min(247, color[j] + cloud * 116) * Math.pow(light, 0.58) +
          Math.pow(1 - z, 3) * [89, 163, 222][j];
      image.data[index + 3] = 255;
    }
  c.putImageData(image, 0, 0);
  return sky;
}

// Stars, sky and distant Earth stay fixed as the camera tracks material.
// Cache them at the canvas density, preserving the terrain's random seed.
let backdrop;
export function lunarScene(b, rect, surfaceY) {
  const { c } = b,
    { x, y, w, h } = rect,
    m = c.getTransform();
  const W = Math.ceil(w * m.a),
    H = Math.ceil(h * m.d);
  if (!backdrop || backdrop.W !== W || backdrop.H !== H || backdrop.w !== w || backdrop.h !== h) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
    const seed = paintSky(brush(ctx), { x: 0, y: 0, w, h });
    backdrop = {
      buffer: ctx.getImageData(0, 0, W, H),
      W,
      H,
      w,
      h,
      seed,
      ctx,
      terrainY: null,
      candidate: null,
    };
  }
  // Cache the terrain only when the camera has stopped moving. An
  // uninterrupted pan still incurs just the normal one-pass terrain draw.
  const level = surfaceY - y;
  if (surfaceY && W * H <= 3000000 && backdrop.terrainY !== level && backdrop.candidate === level) {
    const { ctx, seed } = backdrop;
    ctx.putImageData(backdrop.buffer, 0, 0);
    paintTerrain(brush(ctx), { x: 0, y: 0, w, h }, level, seed);
    backdrop.terrain = ctx.getImageData(0, 0, W, H);
    backdrop.terrainY = level;
  }
  backdrop.candidate = surfaceY ? level : null;
  const cached = surfaceY && backdrop.terrainY === level;
  // putImageData bypasses transforms and clipping. Restrict the copy
  // to the integer backing pixels of this exit, including in Compare.
  const X = Math.round(x * m.a + m.e),
    Y = Math.round(y * m.d + m.f);
  c.putImageData(
    cached ? backdrop.terrain : backdrop.buffer,
    X,
    Y,
    0,
    0,
    Math.round((x + w) * m.a + m.e) - X,
    Math.round((y + h) * m.d + m.f) - Y,
  );
  if (surfaceY && !cached) paintTerrain(b, rect, surfaceY, backdrop.seed);
}
function paintSky(b, rect) {
  const { c, box, line, dot, ramp } = b,
    { x, y, w, h } = rect;
  box(x, y, w, h, ramp(0, y, 0, y + h, '#061123', '#10233b', '#254061'));
  let seed = 381;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < (w * h) / 1050; i++) {
    const cx = x + w * rand(),
      cy = y + rand() * h,
      r = 0.24 + rand() ** 4 * 1.05;
    dot(cx, cy, r, '#d1ecffbc');
    if (r > 1.15) {
      line(cx - 3, cy, cx + 3, cy, '#afd8ff8f', 0.65);
      line(cx, cy - 3, cx, cy + 3, '#afd8ff8f', 0.65);
    }
  }
  const d = Math.min(w * 0.27, h * 0.29, 144);
  c.drawImage(planet(), x + w - d * 1.13, y + Math.min(44, h * 0.15), d, d);
  return seed;
}
function paintTerrain(b, rect, surfaceY, seed) {
  const { c, line, poly } = b,
    { x, y, w, h } = rect;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let row = 0; row < 3; row++) {
    const points = [
      [x, y + h],
      [x, surfaceY],
    ];
    for (let j = 0; j <= 48; j++) {
      const mountain =
        (0.45 + 0.38 * Math.cos(j * 0.4 + row) + 0.22 * rand()) * Math.abs(j / 24 - 1);
      points.push([x + (j * w) / 48, surfaceY + row * 5 - mountain * h * (0.16 - row * 0.048)]);
    }
    points.push([x + w, y + h]);
    poly(points, ['#405671', '#667b93', '#93a2b4'][row]);
  }
  for (let i = 0; i < w * 0.42; i++) {
    const px = x + w * rand(),
      py = surfaceY + 14 + rand() * (y + h - surfaceY),
      r = 0.55 + rand() ** 5 * w * 0.024;
    c.fillStyle = '#34475986';
    c.beginPath();
    c.ellipse(px, py, r, r * 0.23, 0, 0, Math.PI * 2);
    c.fill();
    line(px - r * 0.7, py + r * 0.25, px + r * 0.7, py + r * 0.25, '#d5e3f7ac', 0.7);
  }
}
