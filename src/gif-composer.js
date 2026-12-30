import { publicLab } from './share.js';
import { renderScene, drawRule } from './drawing.js';
import { brush, paintSource } from './art.js';
import { renderStitched } from './stitched.js';
import { heatColor, gLabel } from './meters.js';
import { cellDetail, numberValue } from './insight.js';
import { geometry } from './geometry.js';
import { bodies, setups, visibleRules } from './settings.js';

function gifViewport(size) {
  const target = paintSource.canvas();
  target.getContext('2d', { willReadFrequently: true });
  return { target, size };
}

// Compose with frozen view dimensions, independent of the progress preview.
export function gifComposer({ p, compare, selection, peak, dark, side, scene, stitched }) {
  const canvas = paintSource.canvas();
  const main = gifViewport(scene);
  const stitch = stitched && gifViewport(stitched);
  const sensors = p.object === 'sensor';
  const detail = sensors && !compare && gifViewport();
  const moon = p.scene === 'moon' && !compare;
  const cases = visibleRules(p, compare);
  const gutter = side ? (compare ? 164 : 146) : 0;
  const w = main.size.w + gutter;
  const head = 36,
    footer = 34;
  const separateRule = !compare && w < 590;
  const top = head + (separateRule ? 32 : 0);
  const strip = sensors && !side ? 34 + 34 * cases.length : 0;
  const h =
    top +
    main.size.h +
    strip +
    (moon ? 50 : 0) +
    (stitch ? head + stitch.size.h : 0) +
    (detail ? 140 : 0) +
    footer;
  const scale = Math.min(2, Math.max(1, 860 / w), Math.sqrt(1500000 / (w * h)));
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  // At an exact 2:1 reduction each bilinear sample lands at the center
  // of four source pixels, averaging the entire supersampled footprint.
  if (scale !== 1) c.imageSmoothingQuality = 'high';
  const ink = dark ? '#e8eef7' : '#172a42',
    muted = dark ? '#acbdd0' : '#536881';
  function label(text, x, y, size, color = ink, align = 'left', maxWidth = w) {
    c.font = '600 ' + size + 'px system-ui, sans-serif';
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(text, x, y, maxWidth);
  }
  const b = brush(c);
  const title =
    setups[p.scene] + '  ·  ' + bodies[p.object] + (compare ? '  ·  ' + cases.join(' / ') : '');
  const relative = geometry(p).relativeSpeed;
  function metersAt(runs, index) {
    const x = side ? main.size.w : 0,
      y = top + (side ? 0 : main.size.h);
    const width = side ? gutter : w;
    label((peak ? 'Peak' : 'Live') + ' axial load', x + 10, y + 16, 12);
    if (!side) label('Red at ' + gLabel(9.80665 * p.fullScale), w - 10, y + 16, 11, muted, 'right');
    for (const [col, id] of cases.entries()) {
      const f = runs[id].frames[index];
      const pitch = side ? Math.min(42, (main.size.h - 84) / p.cells) : (w - 36) / p.cells;
      const r = Math.min(13, pitch * 0.43);
      const cx = side ? x + (width * (col + 0.5)) / cases.length : 16;
      if (compare) label(id, cx, y + (side ? 44 : 49 + col * 34), 12, muted, 'center');
      for (let i = 0; i < p.cells; i++) {
        const v = peak ? f.peaks[i] : f.readings[i];
        const X = side ? (compare ? cx : x + 28) : 30 + (i + 0.5) * pitch;
        const Y = y + (side ? 56 + (i + 0.5) * pitch : 49 + col * 34);
        c.fillStyle = heatColor(v, p.fullScale, dark);
        c.beginPath();
        c.roundRect(X - r, Y - r, 2 * r, 2 * r, 3);
        c.fill();
        if (i === selection) {
          c.strokeStyle = dark ? '#85bcff' : '#145ce0';
          c.lineWidth = 2;
          c.stroke();
        }
        const hot = Math.log1p(Math.abs(v) / 9.80665) > 0.72 * Math.log1p(p.fullScale);
        label(i + 1, X, Y, 11, dark || hot ? 'white' : ink, 'center');
        if (side && !compare) label(gLabel(v), x + width - 12, Y, 12, ink, 'right', width - 62);
      }
    }
    if (side)
      label('Red at ' + gLabel(9.80665 * p.fullScale), x + 10, y + main.size.h - 17, 11, muted);
  }
  return (runs, index) => {
    const f = runs[cases[0]].frames[index];
    c.fillStyle = dark ? '#1b222b' : '#ffffff';
    c.fillRect(0, 0, w, h);
    label(title, 12, head / 2, 13, ink, 'left', w - 120);
    if (!compare) {
      const x = separateRule ? 12 : 34 + Math.ceil(c.measureText(title).width);
      drawRule(b, p.rule, x, separateRule ? top - 18 : head / 2, w - x - (separateRule ? 12 : 105));
    }
    label(f.t.toFixed(f.t < 1 ? 3 : 2) + ' ms', w - 12, head / 2, 12, muted, 'right');
    renderScene(main.target, p, runs, index, compare, selection, main.size);
    c.drawImage(main.target, 0, top, main.size.w, main.size.h);
    if (sensors) metersAt(runs, index);
    let y = top + main.size.h + strip;
    if (moon) {
      c.fillStyle = '#192e48';
      c.fillRect(0, y, w, 50);
      ['Blue vs. Earth', 'From Earth', 'From Moon'].forEach((name, i) => {
        const speed = [relative, f.speed, f.localSpeed][i],
          x = (w * (i + 0.5)) / 3;
        label(name, x, y + 14, 11, '#c7d7ed', 'center');
        label(
          i && !f.total ? '—' : numberValue(speed) + ' m/s',
          x,
          y + 34,
          13,
          'white',
          'center',
          w / 3 - 6,
        );
      });
      y += 50;
    }
    if (stitch) {
      label('Stitched view', 12, y + head / 2, 13);
      label(
        p.anchor === 'portal' ? 'Portal anchor' : 'Object anchor',
        w - 12,
        y + head / 2,
        12,
        muted,
        'right',
      );
      renderStitched(stitch.target, p, runs, index, compare, selection, stitch.size);
      c.drawImage(stitch.target, 0, y + head, w, stitch.size.h);
      y += head + stitch.size.h;
    }
    if (detail) {
      const size = { w: Math.min(w, 310), h: 140, density: 2 };
      cellDetail(detail.target, p, f, selection, size);
      c.drawImage(detail.target, (w - size.w) / 2, y, size.w, size.h);
    }
    label(publicLab, w - 12, h - footer / 2, w < 440 ? 11 : 12, muted, 'right', w - 24);
    return c.getImageData(0, 0, canvas.width, canvas.height);
  };
}
