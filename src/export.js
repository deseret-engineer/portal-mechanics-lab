import { cycleMs, frameAt } from './playback.js';
import { gifComposer } from './gif-composer.js';
import { isNight } from './art.js';
import { envelope } from './camera.js';
import { visibleRules } from './settings.js';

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

// Keep the original GIF for clients that understand it. A self-contained
// HTML image also pastes into rich-text editors after the preview closes.
function copyGif(blob) {
  if (!navigator.clipboard?.write || !window.ClipboardItem) throw Error('No clipboard');
  const formats = {};
  if (ClipboardItem.supports?.('image/gif')) formats['image/gif'] = blob;
  else if (ClipboardItem.supports?.('web image/gif')) formats['web image/gif'] = blob;
  // Pass the promise to write during the click, before user activation expires.
  formats['text/html'] = new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve(
        new Blob(['<img src="', reader.result, '" alt="Portal simulation">'], {
          type: 'text/html',
        }),
      );
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return navigator.clipboard.write([new ClipboardItem(formats)]);
}

function exportSize(id) {
  const el = document.getElementById(id);
  return { w: el.clientWidth, h: el.clientHeight, density: 2 };
}

function rendererCount(config, length) {
  if (length < 12 || typeof OffscreenCanvas === 'undefined') return 0;
  const cores = navigator.hardwareConcurrency || 2;
  const area = config.scene.w * (config.scene.h + (config.stitched?.h || 0));
  const limit = navigator.deviceMemory <= 4 || area > 1000000 ? 2 : 4;
  return Math.min(limit, Math.max(1, cores - 2));
}

// Keep just the most recent small export for reopening the same dialog.
// The key includes the visible views, dimensions, theme, probe and timing.
let lastGif;
export function exportGif({ p, timing, runs, compare, selection, peak, rate, ready, done }) {
  const dialog = document.getElementById('gifDialog');
  const status = document.getElementById('gifStatus');
  const bar = document.getElementById('gifProgress');
  const preview = document.getElementById('gifPreview');
  const image = document.getElementById('gifResult');
  const save = document.getElementById('gifSave');
  const copy = document.getElementById('gifCopy');
  const actions = document.getElementById('gifActions');
  const close = document.getElementById('gifCancel');
  const config = {
    p,
    compare,
    selection,
    peak,
    dark: isNight(),
    side: p.object === 'sensor' && window.matchMedia('(min-width:761px)').matches,
    scene: exportSize('scene'),
    stitched: p.stitched && exportSize('stitchedScene'),
  };
  const timeline = gifTimeline(p, timing, rate);
  const key = JSON.stringify([config, timeline]);
  const samples = Math.min(9, timeline.length);
  const jobs = Array.from({ length: samples }, (_, i) => ({
    index: timeline[Math.round(((timeline.length - 1) * i) / (samples - 1))].index,
    delay: 0,
  })).concat(timeline);
  const ids = visibleRules(p, compare);
  let timer,
    closed = false;
  const workers = [],
    urls = [];
  bar.max = jobs.length;
  bar.value = 0;
  bar.hidden = false;
  close.textContent = 'Cancel';
  preview.hidden = actions.hidden = true;
  status.textContent = 'Waiting for simulation…';
  dialog.showModal();

  function releaseEncoder() {
    clearTimeout(timer);
    for (const worker of workers) worker.terminate();
    for (const url of urls) URL.revokeObjectURL(url);
    workers.length = urls.length = 0;
    preview.hidden = true;
    preview.width = preview.height = 1;
  }
  function finish(error) {
    if (closed) return;
    closed = true;
    releaseEncoder();
    dialog.oncancel = close.onclick = image.onerror = copy.onclick = null;
    dialog.close();
    dialog.classList.remove('complete');
    image.hidden = actions.hidden = true;
    if (image.hasAttribute('src')) URL.revokeObjectURL(image.src);
    image.removeAttribute('src');
    save.removeAttribute('href');
    status.removeAttribute('role');
    done(error);
  }
  function showResult(blob) {
    if (closed) return;
    releaseEncoder();
    if (blob.size <= 16 * 1024 * 1024) lastGif = { key, blob };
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
    image.hidden = actions.hidden = false;
    close.textContent = 'Close';
    const duration = timeline.reduce((sum, f) => sum + f.delay, 0) / 100;
    const fileSize =
      blob.size < 100000
        ? Math.ceil(blob.size / 1000) + ' KB'
        : (blob.size / 1e6).toFixed(2) + ' MB';
    status.setAttribute('role', 'status');
    status.textContent =
      fileSize +
      ' · ' +
      (cycleMs(p, timing, rate) < 40 ? 'Minimum GIF duration is 40 ms.' : duration + ' s');
    copy.disabled = false;
    copy.onclick = async () => {
      copy.disabled = true;
      status.textContent = 'Copying…';
      try {
        await copyGif(blob);
        if (!closed) status.textContent = 'GIF copied. If it pastes as a still, use Save GIF.';
      } catch {
        if (!closed)
          status.textContent = 'Couldn’t copy. Use Save GIF or press and hold the preview.';
      } finally {
        if (!closed) copy.disabled = false;
      }
    };
  }
  function cancel() {
    finish();
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    cancel();
  };
  close.onclick = cancel;

  function script(source) {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    urls.push(url);
    return url;
  }
  function start(count) {
    let encoder;
    function fail(error) {
      if (closed || (encoder && encoder !== workers[0])) return;
      if (count) {
        // Some browsers expose OffscreenCanvas without worker 2D support.
        releaseEncoder();
        bar.value = 0;
        start(0);
      } else finish(error.message || 'Could not export this simulation.');
    }
    try {
      encoder = new Worker(script(GIF_WORKER_SOURCE));
      workers.push(encoder);
      encoder.onerror = fail;
      const local = !count && gifComposer(config);
      const idle = [],
        queued = new Map();
      let sent = 0,
        next = 0,
        acknowledged = 0,
        lastPaint = -Infinity;
      const previewContext = preview.getContext('2d', { alpha: false });
      function submit(frame) {
        const { width, height, data: pixels } = frame;
        const { delay } = jobs[sent++];
        const now = performance.now();
        if (now - lastPaint >= 80 || sent === jobs.length) {
          if (preview.width !== width || preview.height !== height) {
            preview.width = width;
            preview.height = height;
          }
          previewContext.putImageData(frame, 0, 0);
          preview.hidden = false;
          lastPaint = now;
        }
        bar.value = sent;
        status.textContent = !delay
          ? 'Preparing colors…'
          : 'Frame ' + (sent - samples) + ' of ' + timeline.length;
        encoder.postMessage(
          { pixels, width, height, repeat: p.repeat, delay, last: sent === jobs.length },
          [pixels.buffer],
        );
      }
      // Rendering can run ahead of compression by a few frames. Hold
      // out-of-order results until all earlier frames have been submitted.
      function pump() {
        if (encoder !== workers[0]) return;
        try {
          while (queued.has(sent)) {
            const frame = queued.get(sent);
            queued.delete(sent);
            submit(frame);
          }
          const capacity = count ? count + 2 : 2;
          while (next < jobs.length && next - acknowledged < capacity && (local || idle.length)) {
            const step = next++;
            const { index } = jobs[step];
            if (local) submit(local(runs, index));
            else {
              const frames = {};
              // Crossing event records are used by the inspector only.
              for (const id of ids) frames[id] = { ...runs[id].frames[index], events: undefined };
              idle.pop().postMessage({ step, index, frames });
            }
          }
        } catch (e) {
          fail(e);
        }
      }
      encoder.onmessage = ({ data }) => {
        if (encoder !== workers[0]) return;
        if (data) showResult(data);
        else {
          acknowledged++;
          pump();
        }
      };
      if (count) {
        const centers = {};
        if (p.trails)
          for (const id of ids) centers[id] = runs[id].frames.map((f) => envelope(p, f).center);
        const url = script(GIF_RENDERER_SOURCE);
        for (let i = 0; i < count; i++) {
          const worker = new Worker(url);
          workers.push(worker);
          idle.push(worker);
          worker.onerror = fail;
          worker.onmessage = ({ data }) => {
            idle.push(worker);
            queued.set(data.step, data.image);
            pump();
          };
          worker.postMessage({ config, centers });
        }
      }
      pump();
    } catch (e) {
      fail(e);
    }
  }
  function begin() {
    if (closed) return;
    try {
      if (cycleMs(p, timing, rate) / 655350 > 65535)
        throw Error('GIF duration is too long. Increase playback speed.');
      if (lastGif?.key === key) return showResult(lastGif.blob);
      if (!ready()) {
        timer = setTimeout(begin, 60);
        return;
      }
      status.textContent = 'Preparing colors…';
      start(rendererCount(config, timeline.length));
    } catch (e) {
      finish(e.message || 'Could not export this simulation.');
    }
  }
  timer = setTimeout(begin, 0);
  return cancel;
}
