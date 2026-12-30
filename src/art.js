import { sensorSpec } from './sensor.js';
// Export workers draw with the same helpers on their own offscreen surfaces.
export const paintSource = {
  canvas: () => document.createElement('canvas'),
  dark: () => document.documentElement.dataset.theme === 'dark',
};
export const isNight = () => paintSource.dark();

// Canvas drawing helpers, all dimensions in CSS pixels.
export function brush(c) {
  const dark = isNight();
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
// Draw a small orthographic Earth once. The land mask is a hand-drawn
// outline centered on Africa and the Mediterranean.
function planet() {
  if (sky) return sky;
  sky = paintSource.canvas();
  sky.width = sky.height = 256;
  const c = sky.getContext('2d');
  c.translate(128, 128);
  const halo = c.createRadialGradient(0, 0, 93, 0, 0, 128);
  halo.addColorStop(0, '#88cdffad');
  halo.addColorStop(0.24, '#409fff30');
  halo.addColorStop(1, '#2550ad00');
  c.fillStyle = halo;
  c.fillRect(-128, -128, 256, 256);
  const image = c.getImageData(0, 0, 256, 256);
  c.clearRect(-128, -128, 256, 256);
  c.fillStyle = 'white';
  c.fill(
    new Path2D(
      'M-39 -37L-15 -43 -11 -36 3 -31 6 -35 27 -35 45 -3 57 -6 52 7 41 21 39 38 34 42 31 54 19 72 9 75 2 58 0 48 3 36 -8 15 -18 14 -26 18 -42 14 -51 1 -48 -12Z ' +
        'M43 52L49 31 52 40 47 52Z M30 -36L39 -42 54 -25 71 -20 49 -5Z ' +
        'M-34 -44L-33 -54 -24 -54 -27 -60 -14 -62 -15 -70 -7 -70 -14 -76 0 -92 6 -92 -3 -74 7 -80 12 -90 56 -77 84 -43 97 -2 91 5 81 -14 71 3 66 -18 55 -24 48 -35 31 -38 22 -45 31 -47 26 -52 11 -49 13 -41 3 -49 -2 -54 0 -43 -10 -54 -21 -52 -26 -44Z ' +
        'M-32 -59L-31 -72 -26 -68 -24 -60Z M-49 -83L-68 -68 -64 -81 -57 -89 -33 -91Z ' +
        'M-97 8L-90 -4 -78 5 -66 7 -61 13 -52 16 -59 36 -74 58 -83 46Z',
    ),
  );
  const land = c.getImageData(0, 0, 256, 256).data;
  // Bilinear value noise on a longitude/latitude grid compresses the
  // cloud belts toward the limb. No frame-dependent texture sampling.
  const random = lunarRandom(9183);
  const field = Float32Array.from({ length: 4096 }, random);
  function noise(x, y) {
    const a = Math.floor(x),
      b = Math.floor(y),
      u = x - a,
      v = y - b;
    const i = a + b * 64;
    return (
      (1 - v) * ((1 - u) * field[i & 4095] + u * field[(i + 1) & 4095]) +
      v * ((1 - u) * field[(i + 64) & 4095] + u * field[(i + 65) & 4095])
    );
  }
  for (let j = -96; j < 96; j++) {
    for (let i = -96; i < 96; i++) {
      const x = i / 96,
        y = j / 96;
      const d = 1 - x * x - y * y;
      if (d <= 0) continue;
      const z = Math.sqrt(d);
      const u = Math.atan2(x, z) * 10,
        v = Math.asin(y) * 14;
      const warp = noise(u * 0.45, v * 0.35);
      const a = u + warp * 2,
        b = v + 4 * warp + 0.52 * noise(u * 2, v);
      const cloud = Math.min(
        1,
        Math.max(
          0,
          (noise(a, b) +
            0.6 * noise(a * 2, b * 3) +
            0.38 * noise(a * 5, b * 6) +
            random() * 0.18 -
            1.08) *
            1.7,
        ),
      );
      const idx = 4 * ((j + 128) * 256 + i + 128);
      const light = Math.max(0, -0.68 * x - 0.48 * y + 0.47 * z) ** 0.58;
      const atmosphere = (1 - z) ** 3 * (0.2 + light);
      const desert = Math.max(0, 1 - Math.abs(y + 0.22) * 6) * (0.65 + warp);
      const base = land[idx + 3]
        ? [75 + desert * 103, 117 + desert * 46, 92 + desert * 22]
        : [10, 65 + 35 * warp, 145 + 53 * warp];
      for (let channel = 0; channel < 3; channel++)
        image.data[idx + channel] =
          [5, 14, 29][channel] +
          light * ((1 - cloud) * base[channel] + cloud * 237) +
          atmosphere * [123, 215, 255][channel];
      image.data[idx + 3] = 255;
    }
  }
  c.putImageData(image, 0, 0);
  return sky;
}

function lunarRandom(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Cache the sky and the relief separately at backing resolution. As the
// exit moves on screen the terrain translates with it, leaving Earth still.
let backdrop;
export function lunarScene(b, rect, surfaceY) {
  const { c } = b,
    { x, y, w, h } = rect,
    m = c.getTransform();
  const W = Math.ceil(w * m.a),
    H = Math.ceil(h * m.d);
  if (!backdrop || backdrop.W !== W || backdrop.H !== H || backdrop.w !== w || backdrop.h !== h) {
    const canvas = paintSource.canvas();
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.setTransform(W / w, 0, 0, H / h, 0, 0);
    paintSky(brush(ctx), w, h);
    backdrop = { buffer: ctx.getImageData(0, 0, W, H), W, H, w, h, ctx };
  }
  const level = surfaceY - y;
  const ridge = h * 0.22;
  if (surfaceY && !backdrop.ground) {
    const ground = paintSource.canvas();
    ground.width = W;
    ground.height = Math.ceil(((h + ridge) * H) / h);
    const ctx = ground.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(W / w, 0, 0, H / h, 0, (ridge * H) / h);
    paintTerrain(brush(ctx), w, h);
    backdrop.ground = ground;
  }
  // When the ground stops moving, one precomposited copy covers both layers.
  if (surfaceY && W * H <= 3000000 && backdrop.terrainY !== level && backdrop.candidate === level) {
    const { ctx, ground } = backdrop;
    ctx.putImageData(backdrop.buffer, 0, 0);
    ctx.drawImage(ground, 0, level - ridge, w, h + ridge);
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
  if (surfaceY && !cached) {
    // Match the cached layer's pixel origin and density. A worker can
    // receive any frame first, including a fractional-width comparison.
    c.save();
    c.setTransform(W / w, 0, 0, H / h, X, Y);
    c.drawImage(backdrop.ground, 0, level - ridge, w, h + ridge);
    c.restore();
  }
}

function paintSky(b, w, h) {
  const { c, box, line, dot, ramp } = b;
  box(0, 0, w, h, ramp(0, 0, 0, h, '#030810', '#091425', '#192f4a'));
  const rand = lunarRandom(381);
  for (let i = 0; i < (w * h) / 480; i++) {
    const cx = w * rand(),
      cy = h * rand(),
      r = 0.27 + rand() ** 7 * 0.87;
    dot(cx, cy, r, rand() < 0.15 ? '#ffe7c0ab' : '#d3e5ffae');
    if (r > 1.04) {
      line(cx - 2, cy, cx + 2, cy, '#afd8ff72', 0.55);
      line(cx, cy - 2, cx, cy + 2, '#afd8ff72', 0.55);
    }
  }
  const d = Math.min(w * 0.3, h * 0.33, 160);
  c.drawImage(planet(), w - d * 1.12, h * 0.11, d, d);
}

function paintTerrain(b, w, h) {
  const { c, box, poly, ramp } = b,
    rand = lunarRandom(1979);
  const size = Math.min(w, h * 1.35);
  // Ridges face a low sun from the left. Keep the central valley low,
  // away from the material and the blue portal.
  for (let row = 0; row < 3; row++) {
    const base = h * (row * 0.027 - 0.054);
    const count = Math.ceil(w / 2.5);
    const paint = [
      ['#5f6c7d', '#2f3b4e'],
      ['#7d8998', '#485568'],
      ['#a4a9b2', '#707b8d'],
    ][row];
    const ridge = [];
    for (let j = 0; j <= count; j++) {
      const t = j / count,
        x = t * w;
      const peak =
        0.65 + 0.23 * Math.cos(18 * t + row * 4) + 0.08 * Math.sin(t * 42 - row) + rand() * 0.115;
      const y = base - (0.1 - 0.028 * row) * size * peak * (0.09 + Math.abs(2 * t - 1));
      ridge.push([x, y]);
    }
    const end = h * 0.05;
    poly([[0, end], ...ridge, [w, end]], ramp(0, base - h * 0.035, 0, end, paint[1], paint[0]));
    for (let j = 1; j <= count; j++) {
      const [x, y] = ridge[j],
        [left, top] = ridge[j - 1];
      const slope =
        (ridge[Math.max(0, j - 5)][1] - ridge[Math.min(count, j + 4)][1]) / ((9 * w) / count);
      const toe = x - (end - y) * (0.58 + 0.3 * Math.cos((j / count) * 27));
      c.globalAlpha = Math.min(0.95, Math.max(0.02, 0.28 + slope * 1.3 + rand() * 0.19));
      poly(
        [
          [left - 0.4, top],
          [x + 0.4, y],
          [toe + 1, end],
          [toe - 2.5, end],
        ],
        paint[0],
      );
    }
    c.globalAlpha = 1;
  }
  box(0, 0, w, h, ramp(0, 0, 0, h * 0.4, '#a4aab5', '#838b99', '#5f6b7e'));
  for (let j = 0; j < w * h * 0.07; j++) {
    const x = rand() * w,
      y = rand() ** 1.5 * h;
    box(x, y, 0.5 + rand() * 1.4, 0.55, rand() < 0.5 ? '#18263832' : '#ffffff3d');
  }
  function oval(x, y, r, k, color) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, r, r * k, 0, 0, 2 * Math.PI);
    c.fill();
  }
  // Each impact has a sunlit lip, a hollow and a bright far wall.
  for (let j = 0; j < w * 0.13; j++) {
    const x = j === 0 ? w * 0.82 : rand() * w,
      y = j === 0 ? h * 0.117 : h * (0.04 + rand() ** 1.6 * 0.92);
    const r =
      j === 0 ? size * 0.064 : size * (0.009 + rand() ** 3 * 0.09) * Math.min(1, (y / h) * 4);
    oval(x, y, r * 1.18, 0.24, '#d7e0ef57');
    oval(x, y - 0.06 * r, r, 0.24, ramp(x - r, y, x + r, y, '#263146', '#495568', '#aeb7c5'));
    oval(x - 0.06 * r, y + 0.16 * r, r * 0.94, 0.12, '#8993a5');
  }
  for (let j = 0; j < w * 0.45; j++) {
    const x = rand() * w,
      y = rand() ** 2 * h,
      r = size * (0.001 + 0.022 * rand() ** 6) * Math.min(1, 0.2 + (4 * y) / h);
    poly(
      [
        [x - r, y],
        [x + r * 3.4, y + r * 0.22],
        [x + r * 0.5, y - r * 0.32],
      ],
      '#202d40a6',
    );
    poly(
      [
        [x - r, y],
        [x - r * 0.58, y - r * 0.83],
        [x + r * 0.43, y - r],
        [x + r, y],
        [x + 0.15 * r, y + 0.15 * r],
      ],
      '#2f3848',
    );
    poly(
      [
        [x - r, y],
        [x - r * 0.58, y - r * 0.83],
        [x + r * 0.43, y - r],
        [x, y - 0.48 * r],
      ],
      '#c6ccd4',
    );
  }
}
