import { geometry, plan } from './geometry.js';

// A canvas pixel represents a CSS pixel, also on high-density displays.
export function surface(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const density = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * density) || canvas.height !== Math.round(h * density)) {
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, w, h);
  return { ctx, w, h };
}

export function layout(p, w, h, comparison = false) {
  const a = geometry(p),
    small = w < 600,
    L = p.size;
  const divider = w * 0.433,
    baseline = h * 0.816;
  const k = Math.min((divider * 0.635) / L, (h * 0.55) / (L + p.gap)) * p.zoom;
  const time = plan(p).duration;
  const mobile = small && comparison;
  const start = comparison ? 0 : divider;
  const width = comparison ? w / 3 : w - divider;
  const pad = small ? 32 : 42;
  const depth = p.scene === 'plate' ? p.stop : Math.max(L, Math.min(3 * L, time * p.speed - p.gap));
  const back = p.scene === 'floor' && p.rule === 'A';
  const tangent = L * 0.8 + Math.abs(p.slide) * time * 0.5;
  const far = back ? L * 0.5 : depth,
    near = back ? -depth : -L * 0.08;
  const span = far - near;
  const sx = 2 * tangent * a.sin + span * a.cos,
    sy = 2 * tangent * a.cos + span * a.sin;
  const q = Math.min((0.9 * width) / sx, ((h - 2 * pad) * 0.94) / sy) * p.zoom;
  const source = (x, z, t) => {
    const [right, up] = a.source(x, z, t);
    const origin = p.scene === 'floor' ? h * 0.19 : baseline;
    return [divider * 0.5 + right * k, origin - up * k];
  };
  const dest = (x, z, t) => {
    const [right, up] = a.destination(x, z, t);
    const along = p.slide * time * 0.5;
    return [
      start + width * 0.5 + q * (right - (far + near) * 0.5 * a.cos - along * a.sin),
      h * (mobile ? 0.53 : 0.512) - q * (up - (far + near) * 0.5 * a.sin + along * a.cos),
    ];
  };
  return { source, dest, k, q, divider, width, start, small };
}

function painter(ctx) {
  function box(x, y, w, h, fill, r = 0, border) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  function line(x, y, X, Y, color, width = 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function polygon(points, fill) {
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function dot(x, y, r, color) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function text(str, x, y, size = 12, color = '#4c6078', weight = 600, align = 'left') {
    ctx.font = weight + ' ' + size + 'px system-ui,sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function arrow(x, y, dx, dy, color) {
    const len = Math.hypot(dx, dy);
    if (len < 2) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(dy, dx));
    line(0, 0, len - 5, 0, color, 1.7);
    polygon(
      [
        [len, 0],
        [len - 8, -4],
        [len - 8, 4],
      ],
      color,
    );
    ctx.restore();
  }
  return { box, line, polygon, dot, text, arrow };
}

function palette(p) {
  const rgb = (hex) => [1, 3, 5].map((k) => Number.parseInt(hex.slice(k, k + 2), 16));
  const colors = [rgb(p.cool), [241, 175, 55], rgb(p.hot)];
  return Array.from({ length: 101 }, (_, i) => {
    const j = i >= 50 ? 1 : 0;
    return (
      'rgb(' +
      colors[j].map((a, k) => Math.round(a + (colors[j + 1][k] - a) * (i / 50 - j))).join(',') +
      ')'
    );
  });
}

export function renderScene(canvas, p, runs, index, compare, selection) {
  const { ctx, w, h } = surface(canvas),
    { box, line, polygon, dot, text, arrow } = painter(ctx);
  const { small, divider } = layout(p, w, h, compare);
  const rim = small ? 10 : 18,
    font = small ? 10 : 12;
  const ink = '#233955',
    cloud = '#c4d2e2',
    steel = '#495d77';
  const colors = palette(p),
    hits = [];
  box(0, 0, w, h, '#f8fafd');
  if (p.grid) {
    const spacing = small ? 17 : 24;
    for (let j = spacing / 2; j < h; j += spacing)
      for (let i = spacing / 2; i < w; i += spacing) dot(i, j, 0.75, '#d4deeb');
  }
  function badge(x, label, color, light = false) {
    dot(x + 4, 21, 4, color);
    text(label, x + 15, 21, font, light ? '#e9f2ff' : ink, 650);
  }
  function portal(half, color) {
    box(-half - 4, 0, 2 * half + 8, 10, ink, 3);
    box(-half, 1, half * 2, 4, steel, 2);
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 8;
    box(-half, -3, half * 2, 6, color, 3);
    ctx.restore();
    box(-half + 3, -1, half * 2 - 6, 1.5, '#ffffffa8', 1);
  }
  function entrance(view, t) {
    const { source, k } = view;
    const [cx, py] = source(0, 0, t),
      foot = h * 0.816;
    const L = p.size * k,
      half = Math.min(divider * 0.44, 0.744 * L);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, divider, h);
    ctx.clip();
    const floor = p.scene === 'floor',
      moon = p.scene === 'moon';
    if (!floor) {
      box(cx - L * 0.2, foot, L * 0.4, h - foot, cloud, 0, steel);
      box(cx - L * 0.15, foot, L * 0.06, h - foot, '#e5edf6');
      box(cx - half, foot, half * 2, Math.max(12, L * 0.095), steel, 3, ink);
      line(cx - half + 3, foot + 4, cx + half - 3, foot + 4, '#a5b9d0', 2);
      for (const d of [-1, 1]) dot(cx + d * (half - 9), foot + 9, 2, '#233851');
    }
    if (moon) {
      for (let i = 0; i < 44; i++) {
        const x = cx + Math.sin(23 * i) * half;
        const y = foot - ((i * 39 + p.speed * t * k) % (foot - py));
        line(x, y, x, Math.max(py, y - 13), '#90bbdf', 1.3);
      }
      if (p.arrows) arrow(cx - half - 6, foot - L * 0.21, 0, -L * 0.24, steel);
    } else if (!floor) {
      const top = small ? 34 : 40;
      const rw = L * 0.15;
      box(cx - rw * 0.5, top, rw, Math.max(0, py - top - 8), '#93a7c2', 2, ink);
      box(cx - rw * 0.31, top, rw * 0.24, Math.max(0, py - top - 9), '#e3edf7');
      const cap = Math.min(h * 0.097, py - top - 17);
      if (cap > 4) {
        box(cx - rw, top, rw * 2, cap, '#ad392f', 4, '#792d29');
        box(cx - rw * 0.72, top + 3, rw * 0.2, cap - 6, '#d46755', 1);
      }
      box(cx - half - 4, py - 17, 2 * half + 8, 10, '#bacadd', 2, ink);
      if (p.arrows && py < foot - 0.01) {
        const ax = cx + half * 0.77,
          ay = Math.max(36, py - h * 0.184);
        arrow(ax, ay, 0, h * 0.09, ink);
        if (!small) text(p.speed + ' m/s', ax - 9, ay + 9, 11, ink, 600, 'right');
      }
    } else if (p.arrows) arrow(cx - half, py - L - p.gap * k, 0, L * 0.28, steel);
    ctx.translate(cx, py);
    if (!floor) ctx.rotate(Math.PI);
    portal(half, p.orange);
    ctx.restore();
    badge(rim, moon ? 'Air stream' : floor ? 'Floor' : 'Entrance', p.orange);
  }
  function exitSide(view, config, F) {
    const { dest, q } = view,
      t = F.t;
    const [cx, cy] = dest(0, 0, t),
      angle = (config.angle * Math.PI) / 180;
    const half = p.size * q * 0.75,
      moon = p.scene === 'moon';
    if (moon) {
      box(view.start, 0, view.width, h, '#101e34');
      for (let i = 0; i < 115; i++)
        dot(
          view.start + (view.width * ((i * 67) % 127)) / 127,
          (((i * 59) % 119) / 119) * h,
          0.45 + (i % 5) * 0.16,
          '#b6d0ed',
        );
      const ex = view.start + view.width * 0.855,
        ey = h * 0.18,
        r = Math.min(view.width * 0.085, 30);
      dot(ex, ey, r, '#77c0f6');
      dot(ex + r * 0.22, ey - r * 0.13, r * 0.88, '#2560a8');
      polygon(
        [
          [ex - r * 0.87, ey - r * 0.15],
          [ex - r * 0.35, ey - r * 0.8],
          [ex + r * 0.14, ey - r * 0.46],
          [ex - r * 0.17, ey],
          [ex - r * 0.26, ey + r * 0.52],
        ],
        '#9bd8cc',
      );
      if (p.angle === 90) {
        const base = cy + 7;
        polygon(
          [
            [view.start, base - 2],
            [cx - half, base],
            [cx + half, base],
            [view.start + view.width, base - 12],
            [view.start + view.width, h],
            [view.start, h],
          ],
          '#8798af',
        );
        for (let i = 0; i < 14; i++)
          box(
            view.start + (((i * 37) % 101) / 101) * view.width,
            base + 9 + ((i * 21) % 51),
            16 + i,
            4,
            '#657991',
            3,
          );
      }
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 2 - angle);
    if (
      !moon &&
      !p.slide &&
      p.angle > 4 &&
      p.angle < 87 &&
      !(p.rule === 'A' && p.scene === 'floor')
    ) {
      const up = Math.sin(angle),
        across = Math.cos(angle);
      polygon(
        [
          [-half, 5],
          [half, 5],
          [half - 2 * half * across * across, 5 + 2 * half * across * up],
        ],
        '#d9e3ef',
      );
    }
    portal(half, p.blue);
    if (p.slide && p.arrows)
      arrow(-Math.sign(p.slide) * 17, 20, Math.sign(p.slide) * 34, 0, moon ? 'white' : ink);
    if (p.scene === 'plate') {
      const distance = Math.max(p.stop, p.object === 'sensor' ? p.size / 2 : 0) * q;
      box(-half, -distance - 12, half * 2, 12, ink, 1);
      for (let x = -half + 2; x < half - 9; x += 13)
        polygon(
          [
            [x, -distance - 11],
            [x + 5, -distance - 11],
            [x + 10, -distance - 1],
            [x + 5, -distance - 1],
          ],
          '#ffb641',
        );
    }
    if (p.arrows && F.total && Math.abs(F.normal) > 1 && !compare) {
      const length = Math.min(45, (Math.abs(F.normal) / p.speed) * 36);
      arrow(-half + 2, -12, 0, -Math.sign(F.normal) * length, moon ? 'white' : ink);
    }
    ctx.restore();
  }
  function sensor(x, y, len, rotation, disp) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    const d = (disp * len) / p.size,
      b = len * 0.165;
    box(-len / 2, -b, len, b * 2, '#adc3db', 4, ink);
    box(-len * 0.46, -b * 0.74, len * 0.92, b * 1.48, '#f6fbff', 2);
    line(0, -b, 0, b, '#139578', 2);
    for (const s of [-1, 1]) {
      const start = s * len * 0.45,
        end = d + s * 0.058 * len;
      ctx.beginPath();
      ctx.moveTo(start, 0);
      for (let j = 1; j < 17; j++)
        ctx.lineTo(start + ((end - start) * j) / 17, ((j % 2) - 0.5) * b * 0.74);
      ctx.lineTo(end, 0);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    box(d - len * 0.058, -b * 0.62, len * 0.116, b * 1.24, '#ff9234', 2, '#a55319');
    ctx.restore();
  }
  const ids = compare ? ['A', 'B', 'C'] : [p.rule];
  ids.forEach((id, j) => {
    const config = { ...p, rule: id },
      view = layout(config, w, h, compare);
    const { source, dest, width, start, k, q } = view;
    const run = runs[id],
      f = run?.frames[index] || run?.frames[0];
    if (!f) return;
    ctx.save();
    ctx.translate(j * width, 0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(start, 0, width, h);
    ctx.clip();
    exitSide(view, config, f);
    ctx.restore();
    if (!compare) entrance(view, f.t);
    const pitch = p.size / p.resolution;
    let selectedPoint;
    for (let i = 0; i < f.data.length; i += 4) {
      const right = f.data[i + 3] === 1;
      if (!right && compare) continue;
      const scale = right ? q : k;
      const [x, y] = (right ? dest : source)(f.data[i], f.data[i + 1], f.t);
      if (x < (right ? start : 0) || x > (right ? start + width : divider) || y < 0 || y > h)
        continue;
      const r = Math.max(0.4, (scale * pitch * p.radius) / 200);
      if (p.object === 'sensor') {
        sensor(
          x,
          y,
          p.size * scale,
          right ? (-p.angle * Math.PI) / 180 : p.scene === 'floor' ? Math.PI / 2 : -Math.PI / 2,
          f.offset,
        );
      } else {
        const level = p.heat ? Math.min(100, Math.round((f.data[i + 2] * 10000) / p.scale)) : 0;
        const shade =
          p.object === 'sand'
            ? ['#c1873f', '#a7672c', '#e9ab46', '#d99833'][(i / 4) % 4]
            : right && p.scene === 'moon' && level === 0
              ? '#acdbff'
              : colors[level];
        dot(x, y, r, shade);
        if (!compare) hits.push(x, y, i / 4);
        if (i / 4 === selection) selectedPoint = [x, y, r];
      }
    }
    if (selectedPoint) {
      const [x, y, r] = selectedPoint;
      ctx.beginPath();
      ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'white';
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#008269';
      ctx.stroke();
    }
    if (compare) {
      const name = small
        ? id
        : [id, '·', { A: 'Platform', B: 'Object', C: 'Blue exit' }[id]].join(' ');
      badge(rim, name, ['#148775', '#2363df', '#935aca'][j], p.scene === 'moon');
      const count = f.data.length / 4;
      if (!f.total)
        text(
          'Waiting',
          width / 2,
          h * 0.32,
          font,
          p.scene === 'moon' ? '#cbd8ed' : steel,
          500,
          'center',
        );
      box(6, h - 34, width - 12, 26, '#ffffffed', 5);
      text(
        f.total ? f.speed.toFixed(1) + ' m/s' : '0 / ' + count,
        width / 2,
        h - 21,
        font,
        ink,
        650,
        'center',
      );
    } else {
      badge(
        start + rim,
        p.scene === 'moon' ? 'Moon · ' + p.angle + '°' : 'Exit · ' + p.angle + '°',
        p.blue,
        p.scene === 'moon',
      );
      const label =
        p.object === 'sensor'
          ? 'Spring sensor'
          : (f.data.length / 4).toLocaleString('en-US') + ' particles';
      text(label, rim, h - 17, font - 1, steel);
    }
    ctx.restore();
    if (j > 0 || !compare)
      line(compare ? j * width : divider, 0, compare ? j * width : divider, h, '#d5dfea');
  });
  return hits;
}
