import { geometry, jetWidth, jetSpeed, MPH } from './geometry.js';
import { rules, visibleRules } from './settings.js';

import { layout, envelope } from './camera.js';
import { brush, stick, lunarScene } from './art.js';
export { layout } from './camera.js';

const isNight = () => document.documentElement.dataset.theme === 'dark';
export function surface(canvas, size) {
  const w = size?.w ?? canvas.clientWidth,
    h = size?.h ?? canvas.clientHeight;
  const density =
    size?.density ??
    Math.min(
      2.5,
      Math.max(
        canvas.id === 'scene' || canvas.id === 'stitchedScene' ? 2 : 1,
        window.devicePixelRatio || 1,
      ),
    );
  if (canvas.width !== Math.round(w * density) || canvas.height !== Math.round(h * density)) {
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
  }
  const ctx = canvas.getContext('2d');
  // PaintEntry and paintExit cover an entire single-view canvas.
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  if (canvas.id !== 'scene') ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

function chaseEntry(b, view, p, x, y, half, rim, thick) {
  const { c, box, ramp, rail, line, arrow, text } = b;
  const { sourceBox: rect, stacked, rows } = view;
  const shaft = Math.max(3, Math.min(17, half * 0.14));
  const cap = 0.87 * rect.w;
  box(
    x,
    y - shaft,
    rect.w - x,
    shaft * 2,
    ramp(0, y - shaft, 0, y + shaft, '#56697e', '#c0cfde', '#fcfeff', '#8299b2', '#536577'),
    0,
    '#24394d',
  );
  box(
    cap,
    y - shaft * 2,
    rect.w - cap + 3,
    shaft * 4,
    ramp(0, y - shaft * 2, 0, y + shaft * 2, '#8f2f24', '#db533f', '#c53b28', '#8a2923'),
    3,
    '#74281a',
  );
  line(cap + 2, y - shaft * 1.15, rect.w, y - shaft * 1.15, '#ffab81a6', 1.4);
  box(cap - 2, y - shaft * 1.4, 4, shaft * 2.8, '#394b60', 1);
  c.translate(x, y);
  c.rotate(-Math.PI / 2);
  rail(half, thick, rim, p.orange);
  c.restore();
  return () => {
    b.clip(rect);
    c.save();
    c.translate(x, y);
    c.rotate(-Math.PI / 2);
    rail(half, thick, rim, p.orange, true);
    c.restore();
    const top = rect.y + (rows || stacked ? 0 : 32);
    const ink = isNight() ? '#d9e3ee' : '#344e69';
    const wide = rect.w >= 206;
    const maxSpeed = Math.max(0.01, p.chaseSpeed, p.gateSpeed);
    const length = Math.min(64, rect.w * 0.28);
    for (const gate of [false, true]) {
      const cx = rect.w * (gate ? 0.75 : 0.25);
      const speed = gate ? p.gateSpeed : p.chaseSpeed;
      const label = (wide ? (gate ? 'Gate ' : 'Start ') : '') + speed + ' mph';
      text(
        label,
        cx,
        top + (p.arrows ? 10 : 15),
        wide ? 11 : 10,
        ink,
        620,
        'center',
        rect.w * 0.46,
      );
      if (p.arrows && speed) {
        const dx = (length * speed) / maxSpeed;
        arrow(cx - dx / 2, top + 22, dx, 0, gate ? p.orange : ink);
      }
    }
    c.restore();
  };
}

function paintEntry(b, view, p, t, finished) {
  const { c, box, ramp, rail, poly, bolt, line, grid, arrow, text } = b;
  const { sourceBox: rect, source, k, baseline, compact, rows, stacked } = view;
  const [x, y] = source(0, 0, t),
    L = k * p.size,
    half = geometry(p).half * k,
    rim = geometry(p).rim * k;
  const thick = Math.min(18, Math.max(6, L * 0.087));
  const floor = p.scene === 'floor',
    moon = p.scene === 'moon';
  b.clip(rect);
  if (p.grid) grid(rect, compact ? 18 : 24, view.pan);
  else box(rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2, isNight() ? '#11171e' : '#f7f9fb');
  if (p.scene === 'chase') return chaseEntry(b, view, p, x, y, half, rim, thick);
  const plinth = (py, half = Math.max(geometry(p).half * k, L * 0.58)) => {
    const H = rect.y + rect.h - py;
    if (H <= 0) return;
    box(
      x - half * 0.28,
      py,
      half * 0.56,
      H,
      ramp(
        x - half * 0.28,
        0,
        x + half * 0.28,
        0,
        '#5d7083',
        '#c2cbd5',
        '#ebf1f6',
        '#a8b7c8',
        '#536579',
      ),
      0,
      '#27394f',
    );
    box(
      x - half * 0.28,
      py,
      half * 0.56,
      thick * 1.75,
      ramp(0, py, 0, py + thick * 1.75, '#031c37a8', '#001c3100'),
    );
    box(
      x - half,
      py,
      2 * half,
      thick * 1.18,
      ramp(0, py, 0, py + thick, '#63768d', '#364860', '#1c2e44'),
      thick * 0.18,
      '#17273a',
    );
    line(x - half + 1, py + 2, x + half - 1, py + 2, '#acbed4', 1.3);
    for (const d of [-1, 1]) {
      bolt(x + d * half * 0.9, py + 0.6 * thick, thick * 0.21);
      for (let i = 0; i < 4; i++)
        line(
          x + d * half * (0.55 + i * 0.065),
          py + thick * 0.9,
          x + d * half * (0.59 + i * 0.065),
          py + thick * 0.36,
          '#98aec24a',
          1.5,
        );
    }
  };
  if (!floor) plinth(baseline);
  else {
    const bottom = rect.y + rect.h;
    box(
      0,
      y,
      rect.w,
      Math.max(0, bottom - y),
      isNight() ? '#24303d' : ramp(0, y, 0, bottom, '#c6d2df', '#e6edf5'),
    );
    line(0, y, rect.w, y, '#7e93aa', 1.5);
    for (let i = -8; i < rect.w; i += 11) line(i, y + 8, i + 8, y, '#8097b15c', 1.2);
  }
  if (!moon && !floor) {
    const top = rect.y + (rows || stacked ? 0 : compact ? 31 : 36);
    const width = half * 0.26,
      cap = Math.max(0, Math.min(L * 0.29, y - top - thick * 1.28));
    box(
      x - width * 0.5,
      rect.y,
      width,
      y - rect.y,
      ramp(
        x - width * 0.5,
        0,
        x + width * 0.5,
        0,
        '#536577',
        '#bdc8d6',
        '#fbfdff',
        '#97a7bc',
        '#56697e',
      ),
      0,
      '#22364a',
    );
    if (cap > 1) {
      box(
        x - width,
        top,
        width * 2,
        cap,
        ramp(x - width, 0, x + width, 0, '#8f2f24', '#da513a', '#c53b28', '#8a2923'),
        3,
        '#74281a',
      );
      line(x - width * 0.6, top + 1, x - width * 0.6, top + cap - 1, '#ffab815b', 2.2);
      box(x - width * 0.74, top + cap - 2, width * 1.48, 4, '#394b60', 1);
    }
    box(
      x - half + 3,
      y - thick * 1.35,
      2 * half - 6,
      thick * 0.67,
      ramp(0, y - thick * 1.35, 0, y - thick * 0.68, '#fafcff', '#95a8bc'),
      2,
      '#445770',
    );
  }
  if (moon) {
    const dist = baseline - y;
    for (let j = 0; j < 38; j++) {
      const f = (j * 0.618 + (t * p.speed * k) / dist) % 1;
      const sx = x + Math.sin(j * 59) * jetWidth(half, dist * (1 - f)) * 0.96;
      const sy = baseline - dist * f;
      line(
        sx,
        sy,
        sx + (x - sx) * 0.03,
        Math.max(y, sy - dist * 0.11),
        '#59a4ce7a',
        compact ? 0.7 : 1.2,
      );
    }
  }
  if (p.arrows && !finished && (moon || floor || y < baseline - 0.001)) {
    const ax = x + (floor || moon ? -1 : 1) * half * 0.77;
    const ay = floor ? y - L - p.gap * k : moon ? baseline - L * 0.34 : y - thick * 2.25 - L * 0.26;
    const dy = (moon ? -1 : 1) * L * 0.24;
    if (ay > rect.y + 5) arrow(ax, ay, 0, dy, isNight() ? '#93b2cb' : '#344e69');
    if (!compact && ay > rect.y + 28)
      text(
        p.speed + ' m/s',
        ax + (floor || moon ? -9 : 10),
        ay + dy * 0.4,
        11,
        isNight() ? '#bcd1e3' : '#374e68',
        600,
        floor || moon ? 'right' : 'left',
      );
  }
  c.translate(x, y);
  if (!floor) c.rotate(Math.PI);
  rail(half, thick, rim, p.orange);
  c.restore();
  return () => {
    b.clip(rect);
    c.translate(x, y);
    if (!floor) c.rotate(Math.PI);
    rail(half, thick, rim, p.orange, true);
    c.restore();
  };
}

// The camera scale changes as the object travels. Store the air envelope
// at a fixed resolution and stretch it once per panel, independent of zoom.
let plume;
function airGlow(c, half, length) {
  const end = jetWidth(half, length);
  const ratio = half / end;
  if (!plume || Math.abs(plume.ratio - ratio) > 1e-6) {
    const canvas = document.createElement('canvas');
    const n = 192;
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const image = ctx.createImageData(n, n);
    for (let y = 0; y < n; y++) {
      const t = (y + 0.5) / n;
      const width = 1 - t * (1 - ratio);
      for (let x = 0; x < n; x++) {
        const edge = Math.abs((2 * x + 1) / n - 1) / width;
        const fade = Math.max(0, Math.min(1, (1 - edge) * 3));
        const i = 4 * (x + n * y);
        image.data[i] = 144 - 38 * t;
        image.data[i + 1] = 202 - 11 * t;
        image.data[i + 2] = 255;
        image.data[i + 3] = 38 * t * fade * fade * (3 - 2 * fade);
      }
    }
    ctx.putImageData(image, 0, 0);
    plume = { canvas, ratio };
  }
  c.drawImage(plume.canvas, -end, -length, end * 2, length);
}

function paintExit(b, view, p, t) {
  const { c, box, ramp, poly, rail, grid, bolt, line, arrow } = b;
  const { dest, exitBox: rect, q, compact } = view;
  const [x, y] = dest(0, 0, t),
    rot = Math.PI / 2 - (p.angle * Math.PI) / 180;
  const half = geometry(p).half * q,
    rim = geometry(p).rim * q,
    thick = Math.min(17, Math.max(5, half * 0.12));
  const moon = p.scene === 'moon';
  b.clip(rect);
  if (moon) lunarScene(b, rect, p.angle === 90 && !view.distance ? y + 2 : 0);
  else if (p.grid) grid(rect, compact ? 18 : 24);
  else box(rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2, isNight() ? '#11171e' : '#f7f9fb');
  if (!moon && !p.slide && p.scene !== 'floor' && p.angle > 8 && p.angle < 85) {
    const left = x - half * Math.cos(rot),
      right = x + half * Math.cos(rot);
    const top = y - half * Math.sin(rot),
      bottom = y + half * Math.sin(rot);
    const inset = Math.min(half * 0.23, 10);
    poly(
      [
        [left - inset, top + inset],
        [left, top],
        [right, bottom],
        [right, bottom + inset],
        [left - inset, bottom + inset],
      ],
      isNight()
        ? ramp(left, top, left, bottom, '#344354', '#233140', '#1d2733')
        : ramp(left, top, left, bottom, '#c2cfdd', '#e3eaf2', '#aabccf'),
    );
    box(left - inset, bottom + inset - 2, right - left + inset, 3, '#697f97', 1);
    if (half > 36) {
      line(left, top + inset * 1.7, left, bottom, '#f6f9fd', 1.4);
      bolt(left - inset * 0.15, bottom, 2.1);
      for (let j = 0; j < 4; j++)
        line(
          left + half * 0.2 + 5 * j,
          bottom - 4,
          left + half * 0.2 + 5 * j,
          bottom - 10,
          '#8b9eb2',
          2,
        );
    }
  }
  c.translate(x, y);
  c.rotate(rot);
  if (moon && p.jet) {
    // Tracer lines sample the same expanding envelope as the air force.
    const length = 2 * q * p.size;
    airGlow(c, half, length);
    const count = Math.min(110, Math.max(12, Math.ceil(half * 0.84)));
    const phase = (t * jetSpeed(p, 0)) / (2 * p.size);
    for (let j = 0; j < count; j++) {
      const r = 1.92 * (((j * 0.41421356 + 0.23) % 1) - 0.5);
      const f = (j * 0.618034 + 0.085 * (1 + Math.sin(j * 19.137)) + phase) % 1;
      const d = (length * f) / (2 - f),
        e = Math.min(length, d + Math.max(1, length * (0.062 - 0.046 * f)));
      const ax = r * jetWidth(half, d),
        bx = r * jetWidth(half, e);
      c.globalAlpha = (1 - f) * 0.83;
      line(ax, -d, bx, -e, '#7dcdffbd', compact ? 0.85 : 1.4);
      b.dot(bx, -e, compact ? 0.8 : 1.1, '#d9f8ff');
    }
    c.globalAlpha = 1;
  }
  rail(half, thick, rim, p.blue);
  if (p.slide && p.arrows)
    arrow(
      -Math.sign(p.slide) * 15,
      thick + 8,
      Math.sign(p.slide) * 30,
      0,
      moon ? 'white' : '#283f55',
    );
  if (p.scene === 'plate') {
    const d = Math.max(p.stop, p.object === 'sensor' ? p.size : 0) * q;
    box(-half, -d - thick, 2 * half, thick, ramp(0, -d, 0, -d - thick, '#101d30', '#475774'), 2);
    for (let j = -half + 2; j < half - thick; j += thick)
      poly(
        [
          [j, -d - thick + 1],
          [j + thick * 0.45, -d - thick + 1],
          [j + thick, -d - 1],
          [j + thick * 0.55, -d - 1],
        ],
        '#ffc534',
      );
  }
  c.restore();
  return () => {
    b.clip(rect);
    c.translate(x, y);
    c.rotate(rot);
    rail(half, thick, rim, p.blue, true);
    c.restore();
  };
}

export function palette(p) {
  const rgb = (hex) => [1, 3, 5].map((k) => Number.parseInt(hex.slice(k, k + 2), 16));
  const colors = [
    rgb(isNight() && p.cool === '#416483' ? '#91b4d2' : p.cool),
    [247, 175, 49],
    rgb(p.hot),
  ];
  return Array.from({ length: 81 }, (_, i) => {
    const j = i >= 40 ? 1 : 0;
    return (
      'rgb(' +
      colors[j].map((a, k) => Math.round(a + (colors[j + 1][k] - a) * (i / 40 - j))).join(',') +
      ')'
    );
  });
}

// Look into the cut cylinder. Its far wall lies behind the section and
// follows the actual rolled rim, folds and domed foot. Clip this surface
// against the same transfer flags and interpolated seam as the cut edges.
function canInterior(b, f, right, project, dark) {
  const { c, ramp } = b;
  const d = f.data,
    [left, rightLip] = f.rim;
  const a = left * 4,
    end = rightLip * 4;
  const [x, y] = project(d[a], d[a + 1], f.t);
  const [X, Y] = project(d[end], d[end + 1], f.t);
  const paint = dark
    ? ['#accff97a', '#cfeaff39', '#a6c8ed20', '#dfefff35', '#b3d1ff61']
    : ['#4b6b8bac', '#a2b9d675', '#e6effaaa', '#b0c1d37d', '#607f9fb5'];
  c.beginPath();
  for (let j = end, i = a; i <= end; j = i, i += 4) {
    const prev = right === null || !!d[j + 3] === right;
    const next = right === null || !!d[i + 3] === right;
    if (prev !== next) {
      const t = Math.abs(d[j + 1]) / (Math.abs(d[j + 1]) + Math.abs(d[i + 1]) || 1);
      c.lineTo(...project(d[j] + (d[i] - d[j]) * t, 0, f.t));
    }
    if (next) c.lineTo(...project(d[i], d[i + 1], f.t));
  }
  c.closePath();
  c.fillStyle = ramp(x, y, X, Y, ...paint);
  c.fill();
}

// Reuse subpixel coverage masks at the canvas backing resolution. Small
// particles otherwise spend most of the frame tessellating overlapping arcs.
const stamps = new Map();
const phases = 8;
const littleEndian = new Uint8Array(Uint32Array.of(1).buffer)[0] === 1;
function stampFor(radius, halo, shine, square) {
  const r = Math.round(radius * 32) / 32;
  const key = r * 256 + halo * 4 + shine * 2 + Number(square);
  let entry = stamps.get(key);
  if (entry) return entry;
  // A mask stores offsets, particle opacity, optional underlayer and
  // highlight for each touched pixel at one of 8 × 8 center offsets.
  const masks = [];
  const pad = Math.ceil(r * (halo ? 1.32 : 1) + 1);
  for (let j = 0; j < phases; j++)
    for (let i = 0; i < phases; i++) {
      const points = [];
      for (let y = -pad; y <= pad; y++)
        for (let x = -pad; x <= pad; x++) {
          const dx = x + 0.5 - i / phases,
            dy = y + 0.5 - j / phases;
          const d = Math.sqrt(dx * dx + dy * dy);
          let alpha = Math.max(0, Math.min(1, r + 0.5 - d));
          if (square) {
            const l = (r * Math.sqrt(Math.PI)) / 2;
            alpha =
              Math.max(0, Math.min(1, 2 * l, l + 0.5 - Math.abs(dx))) *
              Math.max(0, Math.min(1, 2 * l, l + 0.5 - Math.abs(dy)));
          } else if (r < 1) {
            let count = 0;
            for (let u = -0.4375; u < 0.5; u += 0.125)
              for (let v = -0.4375; v < 0.5; v += 0.125)
                if ((dx + u) ** 2 + (dy + v) ** 2 < r * r) count++;
            alpha = count / 64;
          }
          const rim = halo ? Math.max(0, Math.min(1, r * 1.32 + 0.5 - d)) : 0;
          if (!alpha && !rim) continue;
          const light = shine
            ? Math.max(0, Math.min(1, r * 0.38 + 0.5 - Math.sqrt(dx * dx + (dy + r * 0.37) ** 2)))
            : 0;
          points.push(x, y, Math.round(alpha * 255), Math.round(rim * 255), Math.round(light * 80));
        }
      masks.push(Int16Array.from(points));
    }
  entry = { masks, pad };
  if (stamps.size >= 24) stamps.delete(stamps.keys().next().value);
  stamps.set(key, entry);
  return entry;
}
// Grow the scratch layer as needed and only upload the occupied crop.
let pixels;
function rasterLayer(w, h) {
  if (!pixels) {
    const canvas = document.createElement('canvas');
    pixels = { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) };
  }
  const { canvas, ctx } = pixels;
  if (!pixels.image || w > canvas.width || h > canvas.height) {
    canvas.width = Math.max(canvas.width, Math.ceil(w / 64) * 64);
    canvas.height = Math.max(canvas.height, Math.ceil(h / 64) * 64);
    pixels.image = ctx.createImageData(canvas.width, canvas.height);
    pixels.halo = new Uint8ClampedArray(canvas.width * canvas.height);
    pixels.clear = new Uint32Array(pixels.image.data.buffer);
  }

  return pixels;
}
const rgbCache = new Map();
function components(css) {
  if (rgbCache.has(css)) return rgbCache.get(css);
  const triple = css.startsWith('#')
    ? [1, 3, 5].map((i) => parseInt(css.slice(i, i + 2), 16))
    : css.match(/\d+/g).map(Number);
  if (rgbCache.size >= 512) rgbCache.clear();
  rgbCache.set(css, triple);
  return triple;
}
// Flatten each stamp into offsets for this image's row stride. The
// halo and highlight share the high bytes of each opacity word.
function indexedMasks(stamp, stride) {
  if (stamp.stride === stride) return stamp.indexed;
  stamp.stride = stride;
  stamp.indexed = stamp.masks.map((mask) => {
    const entries = new Int32Array(2 * (mask.length / 5));
    for (let a = 0, i = 0; a < mask.length; a += 5) {
      entries[i++] = mask[a] + mask[a + 1] * stride;
      entries[i++] = mask[a + 2] | (mask[a + 3] << 8) | (mask[a + 4] << 16);
    }
    return entries;
  });
  return stamp.indexed;
}
let points = new Int32Array(0);
function rasterParticles(
  c,
  p,
  f,
  project,
  rect,
  right,
  r,
  dark,
  colors,
  grain,
  hits,
  selection,
  matrix,
) {
  // All three cameras project affinely. Include the real canvas transform
  // (pixel density and the origin of this comparison panel) in the crop.
  const { a: sx, d: sy, e: tx, f: ty } = matrix;
  const sand = p.object === 'sand',
    halo = !sand && p.radius > 77;
  const stamp = stampFor(r * sx, halo, r > 1.85, sand && r < 0.52);
  const { pad } = stamp;
  const { data: d, t } = f;
  const [ox, oy] = project(0, 0, t),
    [ex, ey] = project(p.size, 0, t),
    [nx, ny] = project(0, p.size, t);
  const ax = (ex - ox) / p.size,
    ay = (ey - oy) / p.size,
    bx = (nx - ox) / p.size,
    by = (ny - oy) / p.size;
  if (points.length < d.length * 0.75) points = new Int32Array(d.length * 0.75);
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity,
    size = 0,
    marker = null;
  for (let i = 0; i < d.length; i += 4) {
    if (right !== null && !!d[i + 3] !== right) continue;
    const x = ox + d[i] * ax + d[i + 1] * bx,
      y = oy + d[i] * ay + d[i + 1] * by;
    if (x < rect.x - r || x > rect.x + rect.w + r || y < rect.y - r || y > rect.y + rect.h + r)
      continue;
    if (hits) hits.push(x, y, i / 4);
    if (i / 4 === selection) marker = [x, y];
    const px = Math.round((x * sx + tx) * phases),
      py = Math.round((y * sy + ty) * phases);
    x0 = Math.min(x0, px);
    x1 = Math.max(x1, px);
    y0 = Math.min(y0, py);
    y1 = Math.max(y1, py);
    points[size++] = px;
    points[size++] = py;
    points[size++] = i;
  }
  if (!size) return marker;
  x0 = Math.floor(x0 / phases) - pad;
  y0 = Math.floor(y0 / phases) - pad;
  const w = Math.floor(x1 / phases) + pad + 1 - x0,
    h = Math.floor(y1 / phases) + pad + 1 - y0;
  const layer = rasterLayer(w, h);
  const { image, halo: rim, clear, canvas, ctx } = layer;
  const stride = image.width,
    rgba = image.data;
  const masks = indexedMasks(stamp, stride);
  clear.fill(0, 0, h * stride);
  if (halo) rim.fill(0, 0, h * stride);
  const palette = (sand ? grain : colors).map(components);
  if (!sand && dark && !isNight()) palette[0] = palette[1] = components('#c7e2ff');
  for (let j = 0; j < size; j += 3) {
    const px = points[j],
      py = points[j + 1],
      i = points[j + 2];
    const base = (Math.floor(py / phases) - y0) * stride + Math.floor(px / phases) - x0;
    const mask = masks[(py & (phases - 1)) * phases + (px & (phases - 1))];
    const level = sand
      ? ((i * 7919) ^ (i >> 4)) % grain.length
      : p.heat
        ? Math.min(80, Math.round((d[i + 2] * 8000) / p.scale))
        : 0;
    const tint = palette[level];
    // Pack flat colors directly. Preserve the channel-wise fallback for
    // highlights, overlapping tints, and big-endian systems.
    const packed = tint[0] | (tint[1] << 8) | (tint[2] << 16);
    for (let a = 0; a < mask.length; a += 2) {
      const index = base + mask[a],
        coverage = mask[a + 1];
      if (halo) rim[index] += (coverage >> 8) & 255;
      const alpha = coverage & 255;
      if (!alpha) continue;
      const q = index * 4;
      const light = coverage >> 16;
      if (!light && littleEndian) {
        if (alpha === 255 || !clear[index]) {
          clear[index] = packed | (alpha << 24);
          continue;
        }
        if (!sand && (clear[index] & 0xffffff) === packed) {
          rgba[q + 3] += alpha;
          continue;
        }
      }
      let R = tint[0],
        G = tint[1],
        B = tint[2];
      if (light) {
        R += light * (1 - R / 255);
        G += light * (1 - G / 255);
        B += light * (1 - B / 255);
      }
      if (alpha === 255 || !rgba[q + 3]) {
        rgba[q] = R;
        rgba[q + 1] = G;
        rgba[q + 2] = B;
        rgba[q + 3] = alpha;
      } else {
        // The footprints of touching neighbours fill complementary
        // subpixel areas. Add their coverage, stopping at full opacity.
        const A = sand
            ? alpha + rgba[q + 3] * (1 - alpha / 255)
            : Math.min(255, alpha + rgba[q + 3]),
          weight = alpha / A;
        rgba[q] += weight * (R - rgba[q]);
        rgba[q + 1] += weight * (G - rgba[q + 1]);
        rgba[q + 2] += weight * (B - rgba[q + 2]);
        rgba[q + 3] = A;
      }
    }
  }
  if (halo) {
    const R = dark ? 166 : 36,
      G = dark ? 204 : 56,
      B = dark ? 235 : 78;
    const opacity = (dark ? 175 : 114) / 255;
    for (let y = 0; y < h; y++)
      for (let j = y * stride, limit = j + w; j < limit; j++) {
        const q = j * 4;
        if (!rim[j] || rgba[q + 3] === 255) continue;
        const alpha = opacity * rim[j] * (1 - rgba[q + 3] / 255),
          A = alpha + rgba[q + 3],
          weight = alpha / A;
        rgba[q] += weight * (R - rgba[q]);
        rgba[q + 1] += weight * (G - rgba[q + 1]);
        rgba[q + 2] += weight * (B - rgba[q + 2]);
        rgba[q + 3] = A;
      }
  }
  ctx.putImageData(image, 0, 0, 0, 0, w, h);
  c.save();
  c.resetTransform();
  c.drawImage(canvas, 0, 0, w, h, x0, y0, w, h);
  c.restore();
  return marker;
}

// A null side draws every node in the shared, unfolded coordinate system.
export function material(b, view, p, f, right, colors, hits, selection) {
  const { c, line } = b;
  const rect = right ? view.exitBox : view.sourceBox;
  const scale = right ? view.q : view.k,
    project = right ? view.dest : view.source;
  const pitch = (f.spacing ?? p.size / p.resolution) * scale;
  b.clip(rect);
  if (p.object === 'sensor') {
    stick(b, p, f, right, project, scale, hits, selection, !hits);
    c.restore();
    return;
  }
  const sand = p.object === 'sand',
    dark = (p.scene === 'moon' && right) || isNight();
  const grain = ['#d99432', '#b8741a', '#e3ae58', '#ae6c24', '#f3be67', '#c88934', '#e5ad61'];
  const r = Math.max(0.19, (pitch * p.radius) / 200);
  // Bucket by tint and fill a single path per shade. Overlapping particles
  // retain their coverage even at fractional pixel spacing.
  if (p.object === 'can') {
    canInterior(b, f, right, project, dark);
    // Preserve the open lid. Join only consecutive stations of the same
    // shell, clipping a link at the seam when its ends are in different views.
    const w = Math.max(2.2, 2 * r),
      d = f.data;
    c.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++)
      for (let i = 4; i < d.length; i += 4) {
        const a = right === null || !!d[i - 1] === right,
          b = right === null || !!d[i + 3] === right;
        if (!a && !b) continue;
        let x = d[i - 4],
          z = d[i - 3],
          X = d[i],
          Z = d[i + 1];
        if (a !== b) {
          const f = Math.abs(z) / (Math.abs(z) + Math.abs(Z) || 1),
            edge = x + f * (X - x);
          if (!a) {
            x = edge;
            z = 0;
          } else {
            X = edge;
            Z = 0;
          }
        }
        const xy = project(x, z, f.t),
          XY = project(X, Z, f.t);
        const level = p.heat
          ? Math.min(80, Math.round((4000 * (d[i - 2] + d[i + 2])) / p.scale))
          : 0;
        line(
          ...xy,
          ...XY,
          pass === 0 ? (dark ? '#8ba7bf' : '#233b50') : pass === 1 ? colors[level] : '#ffffff75',
          pass === 0 ? w + 1.6 : pass === 1 ? w : Math.min(1, w * 0.22),
        );
      }
  }
  let marker = null;
  const matrix = c.getTransform();
  if (
    p.object !== 'can' &&
    f.data.length >= 4096 &&
    r * matrix.a <= 9 &&
    rect.w * matrix.a < 4096 &&
    rect.h * matrix.d < 2048
  ) {
    marker = rasterParticles(
      c,
      p,
      f,
      project,
      rect,
      right,
      r,
      dark,
      colors,
      grain,
      hits,
      selection,
      matrix,
    );
  } else {
    const buckets = [];
    for (let i = 0; i < f.data.length; i += 4) {
      if (right !== null && !!f.data[i + 3] !== right) continue;
      const [x, y] = project(f.data[i], f.data[i + 1], f.t);
      if (x < rect.x - r || x > rect.x + rect.w + r || y < rect.y - r || y > rect.y + rect.h + r)
        continue;
      const level = sand
        ? ((i * 7919) ^ (i >> 4)) % grain.length
        : p.heat
          ? Math.min(80, Math.round((f.data[i + 2] * 8000) / p.scale))
          : 0;
      (buckets[level] ??= []).push(x, y);
      if (hits) hits.push(x, y, i / 4);
      if (i / 4 === selection) marker = [x, y];
    }
    function disks(list, size, offset = 0) {
      // For grains smaller than a pixel, a coverage-matched square avoids
      // tessellating tens of thousands of almost invisible circles.
      if (sand && size < 0.52) {
        const side = size * 1.772454;
        for (let j = 0; j < list.length; j += 2)
          c.fillRect(list[j] - side / 2, list[j + 1] - side / 2, side, side);
        return;
      }
      c.beginPath();
      for (let j = 0; j < list.length; j += 2) {
        c.moveTo(list[j] + size, list[j + 1] + offset);
        c.arc(list[j], list[j + 1] + offset, size, 0, Math.PI * 2);
      }
      c.fill();
    }
    // A low-opacity underlayer keeps the silhouette continuous when zoomed out.
    if (p.object !== 'can' && !sand && p.radius > 77) {
      c.fillStyle = dark ? '#a6ccebaf' : '#24384e72';
      for (const list of buckets) if (list) disks(list, r * 1.32);
    }
    if (p.object !== 'can')
      buckets.forEach((list, level) => {
        c.fillStyle = sand
          ? grain[level]
          : !isNight() && dark && level < 2
            ? '#c7e2ff'
            : colors[level];
        disks(list, r);
        if (r > 1.85) {
          c.fillStyle = '#ffffff50';
          disks(list, r * 0.38, -r * 0.37);
        }
      });
  }
  if (marker) {
    c.beginPath();
    c.arc(...marker, r + 5, 0, Math.PI * 2);
    c.lineWidth = 4;
    c.strokeStyle = 'white';
    c.stroke();
    c.lineWidth = 2.4;
    c.strokeStyle = '#008269';
    c.stroke();
  }
  c.restore();
}

function pathHistory(b, view, p, run, i) {
  if (!p.trails || i < 1) return;
  const { c } = b;
  b.clip(view.exitBox);
  c.beginPath();
  for (let j = 0; j <= i; j++) {
    const v = envelope(p, run.frames[j]).center;
    if (v) c.lineTo(...view.project(...v));
  }
  c.strokeStyle = p.scene === 'moon' ? '#b3e4ffbd' : '#3a76cd97';
  c.lineWidth = 1.6;
  c.setLineDash([3, 4]);
  c.stroke();
  c.restore();
}

// The active scene is the only hit-test target. Keep the coordinates
// at full precision for selection, independent of raster mask quantization.
let hitBuffer = new Float64Array(0);
function hitList(count) {
  if (hitBuffer.length < count * 3) hitBuffer = new Float64Array(count * 3);
  let length = 0;
  return {
    push(x, y, i) {
      hitBuffer[length++] = x;
      hitBuffer[length++] = y;
      hitBuffer[length++] = i;
    },
    result: () => hitBuffer.subarray(0, length),
  };
}
// Use the same badge and short rule for the live panels and exported frames.
export function drawRule(b, id, x, y, width) {
  const { name, summary, color } = rules[id];
  const ink = isNight() ? '#d9e3ee' : '#1e354f';
  const muted = isNight() ? '#adbfce' : '#516884';
  const wrap = width < 240;
  const left = x + 27;
  b.box(x, y - 10, 20, 20, color, 5);
  b.text(id, x + 10, y, 12, 'white', 740, 'center');
  b.text(name, left, wrap ? y - 8 : y, wrap ? 12 : 13, ink, 670);
  const start = wrap ? left : left + Math.ceil(b.c.measureText(name).width) + 9;
  b.text(
    summary,
    start,
    wrap ? y + 8 : y,
    width < 270 ? 11 : 12,
    muted,
    500,
    'left',
    x + width - start,
  );
}

export function renderScene(canvas, p, runs, index, compare, selection, size) {
  const { ctx: c, w, h } = surface(canvas, size);
  const b = brush(c),
    { text, box, line, dot, scaleMark } = b;
  const ids = visibleRules(p, compare);
  const frames = ids.map((k) => runs[k].frames[index]);
  const view = layout(p, w, h, compare, frames);
  const { panelW: W, panelH: H, sourceBox: S, exitBox: E, rows, stacked, compact } = view;
  const colors = palette(p),
    hits = compare ? null : hitList(frames[0].data.length / 4),
    chase = p.scene === 'chase',
    moon = p.scene === 'moon';
  const ink = isNight() ? '#d9e3ee' : '#1e354f';
  const pad = compact ? 10 : 17;
  const mph = (v) => +(v / MPH).toFixed(1) + ' mph';
  const speed = (f) => (chase ? mph(f.speed) : (moon ? f.localSpeed : f.speed).toFixed(1) + ' m/s');
  const firstOut = (f) => {
    if (f.crossingSpeed != null) return 'First out ' + mph(f.crossingSpeed);
    if (p.chaseSpeed === p.gateSpeed) return 'Same speed';
    return p.chaseSpeed < p.gateSpeed ? 'Moving apart' : 'Approaching';
  };
  function tag(x, label, color, dark) {
    dot(x + 4, 20, 4, color);
    text(label, x + 15, 20, compact ? 10 : 12, dark ? '#eef6ff' : ink, 670);
  }
  if (compare) box(0, 0, w, h, isNight() ? '#1b222b' : 'white');
  ids.forEach((id, j) => {
    const f = frames[j];
    c.save();
    c.translate(rows ? 0 : j * W, rows ? j * H : 0);
    b.clip({ x: 0, y: 0, w: W, h: H });
    const entryFront = paintEntry(b, view, p, f.t, f.fraction === 1);
    const exitFront = paintExit(b, view, p, f.t);
    pathHistory(b, view, p, runs[id], index);
    if (f.fraction < 1) material(b, view, p, f, false, colors, hits, selection);
    if (f.fraction > 0) material(b, view, p, f, true, colors, hits, selection);
    if (p.arrows && p.object !== 'sensor' && f.fraction && f.localSpeed > (chase ? 0.025 : 1)) {
      const center = envelope(p, f).center,
        [cx, cy] = view.project(...center);
      const ax = geometry(p);
      const dx = (f.tangent * ax.sin + f.normal * ax.cos) / f.localSpeed;
      const dy = (f.tangent * ax.cos - f.normal * ax.sin) / f.localSpeed;
      const reference = chase ? Math.max(0.01, p.chaseSpeed * MPH) : p.speed;
      const len = Math.min(compact ? 28 : 43, Math.max(14, (35 * f.localSpeed) / reference));
      b.clip(view.exitBox);
      c.save();
      c.translate(cx, cy);
      c.rotate(Math.atan2(dy, dx));
      c.shadowColor = '#1f3446';
      c.shadowBlur = 2;
      line(0, 0, len - 4, 0, 'white', 4);
      b.poly(
        [
          [len + 2, 0],
          [len - 9, -5],
          [len - 9, 5],
        ],
        'white',
      );
      c.shadowBlur = 0;
      b.arrow(0, 0, len, 0, '#0c263e');
      dot(0, 0, 3.5, 'white');
      dot(0, 0, 2, '#0c263e');
      c.restore();
      c.restore();
    }
    entryFront();
    exitFront();
    if (stacked) line(0, E.y, W, E.y, isNight() ? '#344354' : '#cbd7e3');
    else line(E.x, E.y, E.x, E.y + E.h, isNight() ? '#344354' : '#cad8e7');
    const status =
      f.fraction === 1
        ? '100%'
        : f.fraction === 0
          ? '0%'
          : Math.max(1, Math.min(99, Math.round(f.fraction * 100))) + '%';
    if (compare) {
      drawRule(b, id, 9, S.y / 2, W - 18);
      if (chase && f.fraction) text('Now ' + speed(f), E.x + 10, E.y + 13, 11, ink, 620);
      const y = H - (rows ? 13 : 18);
      text(status + ' through', 12, y, 11, isNight() ? '#adbfce' : '#516884', 550);
      text(
        chase ? firstOut(f) : f.fraction > 0 ? speed(f) : 'Approaching',
        W - 12,
        y,
        rows || (chase && W < 260) ? 12 : 14,
        ink,
        680,
        'right',
        W - 103,
      );
      if (stacked) line(W - 0.5, 0, W - 0.5, H, isNight() ? '#344354' : '#ccd8e5');
      if (rows) line(0, H - 1, W, H - 1, isNight() ? '#344354' : '#ccd8e5');
      line(0, H - 2, W * f.fraction, H - 2, rules[id].color, 2.5);
    } else {
      tag(pad, moon ? 'Earth' : p.scene === 'floor' ? 'Floor launch' : 'Entrance', p.orange);
      tag(
        E.x + pad,
        view.distance
          ? (view.distance / 1000).toFixed(view.distance < 10000 ? 2 : 1) + ' m from blue'
          : (moon ? 'Moon' : 'Exit') + ' · ' + p.angle + '°',
        p.blue,
        moon,
      );
      if (chase) {
        const x = compact ? E.x + pad : W - pad;
        const align = compact ? 'left' : 'right';
        text(firstOut(f), x, compact ? 36 : 20, compact ? 11 : 13, ink, 650, align);
        if (f.fraction) text('Now ' + speed(f), x, compact ? 51 : 38, 11, ink, 550, align);
      } else if (!compact && f.fraction > 0)
        text(speed(f), W - 18, 20, 13, moon ? '#d2edff' : ink, 670, 'right');
      const info =
        p.object === 'sensor'
          ? p.cells + ' sensors'
          : (f.data.length / 4).toLocaleString('en-US') + ' particles';
      text(info, pad, H - 16, compact ? 10 : 11, isNight() ? '#adbfce' : '#435874');
      if (!compact) {
        if (moon) box(E.x + pad - 7, H - 30, 120, 22, '#061120b5', 4);
        scaleMark(view.q, E.x + pad, H - 19, isNight() || moon);
      }
      text(
        compact ? status : status + ' through',
        S.w - pad,
        20,
        compact ? 10 : 11,
        isNight() ? '#adbfce' : '#536881',
        580,
        'right',
      );
    }
    c.restore();
    c.restore();
  });
  return hits ? hits.result() : [];
}
