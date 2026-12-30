import { cycleMs, frameAt } from './playback.js';
import { publicLab } from './share.js';
import { renderScene, drawRule } from './drawing.js';
import { brush } from './art.js';
import { renderStitched } from './stitched.js';
import { heatColor, gLabel } from './meters.js';
import { cellDetail, numberValue } from './insight.js';
import { geometry } from './geometry.js';
import { bodies, setups, visibleRules } from './settings.js';

// GIF delays are centiseconds. Many decoders substitute 100 ms for a
// 0 or 1 tick delay. Thin fast runs uniformly and keep both endpoints.
export function gifTimeline(p, timing, rate) {
  const total = Math.max(4, Math.round(cycleMs(p, timing, rate) / 10));
  const travel = Math.min(total - 2, Math.max(2, Math.round(total * (1 - p.hold / 100))));
  const last = Math.min(p.samples - 1, Math.floor(travel / 2));
  const time = (i) => Math.round((travel * i) / last);
  const frames = [];
  for (let i = 0; i <= last; i++) {
    const index = frameAt(timing, rate, i / last);
    const delay = (i === last ? total : time(i + 1)) - time(i);
    if (frames.at(-1)?.index === index) frames.at(-1).delay += delay;
    else frames.push({ index, delay });
  }
  return frames;
}

function gifViewport(canvas) {
  // Freeze the layout at click time. Render through the live drawing
  // functions on detached surfaces, without moving the player's cursor.
  const target = document.createElement('canvas');
  target.getContext('2d', { willReadFrequently: true });
  return { target, size: { w: canvas.clientWidth, h: canvas.clientHeight, density: 2 } };
}

function gifComposer(canvas, p, runs, compare, selection, peak) {
  const main = gifViewport(document.getElementById('scene'));
  const stitch = p.stitched && gifViewport(document.getElementById('stitchedScene'));
  const sensors = p.object === 'sensor';
  const detail = sensors && !compare && gifViewport(document.getElementById('cellDetail'));
  const moon = p.scene === 'moon' && !compare;
  const dark = document.documentElement.dataset.theme === 'dark';
  const side = sensors && window.matchMedia('(min-width:761px)').matches;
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
  c.imageSmoothingQuality = 'high';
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
  function metersAt(index) {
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
  return (index) => {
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
    if (sensors) metersAt(index);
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
    return c.getImageData(0, 0, canvas.width, canvas.height).data;
  };
}

// Encode one frame at a time. Worker acknowledgements bound memory even
// when a phone draws much faster than it can compress the pixel data.
export function exportGif({ p, timing, runs, compare, selection, peak, rate, ready, done }) {
  const dialog = document.getElementById('gifDialog');
  const status = document.getElementById('gifStatus');
  const bar = document.getElementById('gifProgress');
  const preview = document.getElementById('gifPreview');
  const image = document.getElementById('gifResult');
  const save = document.getElementById('gifSave');
  const close = document.getElementById('gifCancel');
  const timeline = gifTimeline(p, timing, rate);
  const samples = Math.min(9, timeline.length);
  let worker,
    url,
    timer,
    renderFrame,
    step = 0;
  bar.max = timeline.length + samples;
  bar.value = 0;
  bar.hidden = false;
  close.textContent = 'Cancel';
  preview.hidden = true;
  status.textContent = 'Waiting for simulation…';
  dialog.showModal();
  let closed = false;
  function releaseEncoder() {
    clearTimeout(timer);
    worker?.terminate();
    if (url) URL.revokeObjectURL(url);
    worker = url = renderFrame = null;
    preview.hidden = true;
    preview.width = preview.height = 1;
  }
  function finish(error) {
    if (closed) return;
    closed = true;
    releaseEncoder();
    dialog.oncancel = close.onclick = image.onerror = null;
    dialog.close();
    dialog.classList.remove('complete');
    image.hidden = save.hidden = true;
    if (image.hasAttribute('src')) URL.revokeObjectURL(image.src);
    image.removeAttribute('src');
    save.removeAttribute('href');
    done(error);
  }
  function showResult(blob) {
    if (closed) return;
    releaseEncoder();
    // Keep a real image and its backing URL alive for the entire dialog
    // lifetime, including native context menus and mobile long presses.
    save.download =
      [
        'portal',
        p.scene,
        p.object,
        compare ? (p.views === 'ABC' ? 'compare' : 'compare-' + p.views) : p.rule,
        ...(p.stitched ? ['stitched'] : []),
      ].join('-') + '.gif';
    save.href = URL.createObjectURL(blob);
    image.onerror = () => finish('The browser could not display the GIF.');
    image.src = save.href;
    dialog.classList.add('complete');
    bar.hidden = true;
    image.hidden = save.hidden = false;
    close.textContent = 'Close';
    status.textContent =
      'Right-click or press and hold to copy or save.' +
      (cycleMs(p, timing, rate) < 40 ? ' Minimum GIF duration is 40 ms.' : '');
    save.textContent =
      'Save GIF · ' +
      (blob.size < 100000
        ? Math.ceil(blob.size / 1000) + ' KB'
        : (blob.size / 1e6).toFixed(2) + ' MB');
  }
  function cancel() {
    finish();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    cancel();
  };
  close.onclick = cancel;
  function send() {
    if (closed) return;
    try {
      if (!worker) {
        // A very small custom rate can require an impractical number
        // of continuation frames, even for a single static hold.
        if (cycleMs(p, timing, rate) / 655350 > 65535)
          throw Error('GIF duration is too long. Increase playback speed.');
        if (!ready()) {
          timer = setTimeout(send, 60);
          return;
        }
        renderFrame = gifComposer(preview, p, runs, compare, selection, peak);
        url = URL.createObjectURL(new Blob([GIF_WORKER_SOURCE], { type: 'text/javascript' }));
        worker = new Worker(url);
        worker.onerror = (event) => finish(event.message || 'Could not encode the GIF.');
        worker.onmessage = ({ data }) => {
          if (data) showResult(data);
          else send();
        };
      }
      const sampling = step < samples;
      const pos = sampling
        ? Math.round(((timeline.length - 1) * step) / (samples - 1))
        : step - samples;
      const { index, delay } = timeline[pos];
      status.textContent = sampling
        ? 'Preparing colors…'
        : 'Frame ' + (pos + 1) + ' of ' + timeline.length;
      const pixels = renderFrame(index);
      preview.hidden = false;
      bar.value = ++step;
      worker.postMessage(
        {
          pixels,
          width: preview.width,
          height: preview.height,
          repeat: p.repeat,
          delay: sampling ? 0 : delay,
          last: step === bar.max,
        },
        [pixels.buffer],
      );
    } catch (e) {
      finish(e.message || 'Could not export this simulation.');
    }
  }
  timer = setTimeout(send, 0);
  return cancel;
}
