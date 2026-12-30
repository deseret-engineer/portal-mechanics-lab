import { geometry, jetWidth, jetSpeed } from './geometry.js';

import { layout, envelope } from './camera.js';
import { brush, stick, lunarScene } from './art.js';
export { layout } from './camera.js';

const isNight = () => document.documentElement.dataset.theme === 'dark';
export function surface(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const density = Math.min(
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
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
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
  if (p.grid) grid(rect, compact ? 18 : 24);
  else box(rect.x, rect.y, rect.w, rect.h, isNight() ? '#11171e' : '#f7f9fb');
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
  else box(rect.x, rect.y, rect.w, rect.h, isNight() ? '#11171e' : '#f7f9fb');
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
    const end = jetWidth(half, length);
    poly(
      [
        [-half, 0],
        [half, 0],
        [end, -length],
        [-end, -length],
      ],
      ramp(0, 0, 0, -length, '#6abfff2c', '#8fcaff0e', '#9dd9ff00'),
    );
    for (let j = 0; j < 90; j++) {
      const r = 0.96 * Math.sin(j * 47.1 + 2);
      const f = (j * 0.618034 + (t * jetSpeed(p, 0)) / (2 * p.size)) % 1;
      const d = (length * f) / (2 - f),
        e = Math.min(length, d + Math.max(1, length * (0.059 - 0.04 * f)));
      const ax = r * jetWidth(half, d),
        bx = r * jetWidth(half, e);
      line(ax, -d, bx, -e, 'rgba(143,216,255,' + 0.68 * (1 - f) + ')', compact ? 0.9 : 1.5);
    }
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
  const buckets = [];
  let marker = null;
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

export function renderScene(canvas, p, runs, index, compare, selection) {
  const { ctx: c, w, h } = surface(canvas);
  const b = brush(c),
    { text, box, line, dot, scaleMark } = b;
  const ids = compare ? ['A', 'B', 'C'] : [p.rule];
  const frames = ids.map((k) => runs[k].frames[index]);
  const view = layout(p, w, h, compare, frames);
  const { panelW: W, panelH: H, sourceBox: S, exitBox: E, rows, stacked, compact } = view;
  const colors = palette(p),
    hits = [],
    moon = p.scene === 'moon';
  const labels = { A: 'Platform', B: 'Object', C: 'Blue exit' },
    ink = isNight() ? '#d9e3ee' : '#1e354f';
  const pad = compact ? 10 : 17;
  const speed = (f) => (moon ? f.localSpeed : f.speed);
  function tag(x, label, color, dark) {
    dot(x + 4, 20, 4, color);
    text(label, x + 15, 20, compact ? 10 : 12, dark ? '#eef6ff' : ink, 670);
  }
  box(0, 0, w, h, isNight() ? '#1b222b' : 'white');
  ids.forEach((id, j) => {
    const f = frames[j];
    c.save();
    c.translate(rows ? 0 : j * W, rows ? j * H : 0);
    b.clip({ x: 0, y: 0, w: W, h: H });
    const entryFront = paintEntry(b, view, p, f.t, f.fraction === 1);
    const exitFront = paintExit(b, view, p, f.t);
    pathHistory(b, view, p, runs[id], index);
    if (f.fraction < 1) material(b, view, p, f, false, colors, compare ? null : hits, selection);
    if (f.fraction > 0) material(b, view, p, f, true, colors, compare ? null : hits, selection);
    if (p.arrows && p.object !== 'sensor' && f.fraction && f.localSpeed > 1) {
      const center = envelope(p, f).center,
        [cx, cy] = view.project(...center);
      const ax = geometry(p);
      const dx = (f.tangent * ax.sin + f.normal * ax.cos) / f.localSpeed;
      const dy = (f.tangent * ax.cos - f.normal * ax.sin) / f.localSpeed;
      const len = Math.min(compact ? 28 : 43, Math.max(14, (35 * f.localSpeed) / p.speed));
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
      const color = ['#067c69', '#145ce0', '#8549bf'][j],
        y = rows ? 14 : 19;
      box(9, y - 10, 20, 20, color, 5);
      text(id, 19, y, 12, 'white', 740, 'center');
      text(labels[id], 36, y, rows ? 12 : 13, ink, 670);
      if (rows)
        text(
          status + ' through',
          W * 0.52,
          y,
          11,
          isNight() ? '#adbfce' : '#516884',
          550,
          'center',
        );
      else
        text(status + ' through', W - 12, y, 11, isNight() ? '#adbfce' : '#516884', 550, 'right');
      text(
        f.fraction > 0 ? speed(f).toFixed(1) + ' m/s' : 'Approaching',
        rows ? W - 12 : W / 2,
        rows ? y : H - 18,
        rows ? 11 : 14,
        ink,
        680,
        rows ? 'right' : 'center',
      );
      if (stacked) line(W - 0.5, 0, W - 0.5, H, isNight() ? '#344354' : '#ccd8e5');
      if (rows) line(0, H - 1, W, H - 1, isNight() ? '#344354' : '#ccd8e5');
      line(0, H - 2, W * f.fraction, H - 2, color, 2.5);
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
      if (!compact && f.fraction > 0)
        text(speed(f).toFixed(1) + ' m/s', W - 18, 20, 13, moon ? '#d2edff' : ink, 670, 'right');
      const info =
        p.object === 'sensor'
          ? p.cells + ' sensors'
          : (f.data.length / 4).toLocaleString('en-US') + ' particles';
      text(info, pad, H - 16, compact ? 10 : 11, isNight() ? '#adbfce' : '#435874');
      if (!compact)
        scaleMark(
          view.q,
          E.x + pad,
          H - 19,
          isNight() || (moon && !(p.angle === 90 && view.dest(0, 0, f.t)[1] < H - 32)),
        );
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
  return hits;
}
