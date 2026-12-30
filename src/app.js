import {
  cycleMs,
  speedText,
  parseSpeed,
  validRate,
  fixedRate,
  frameAt,
  positionAt,
} from './playback.js';
import { exportGif } from './export.js';
import { renderStitched } from './stitched.js';
import {
  experimentHash,
  metricOptions,
  publicExperimentURL,
  readExperiment,
  settingsInSI,
} from './share.js';
import { meterPanel } from './meters.js';
import { sandLayout } from './sand.js';
import {
  bodies,
  setups,
  rules,
  visibleRules,
  defaults,
  validate,
  controls,
  sandShapes,
  chaseGrid,
  chaseReading,
} from './settings.js';
import { geometry, plan } from './geometry.js';
import { renderScene } from './drawing.js';
import { comparisonRows } from './camera.js';
import { traces, numberValue, measure, explain, chart, cellDetail } from './insight.js';

const $ = (id) => document.getElementById(id);
const icons = {
  copy: 'M8 8h13v13H8zM16 5V3H3v13h2',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  link: 'M9 15l6-6m-3-3 2.5-2.5a4.25 4.25 0 0 1 6 6L17 13M7 11l-3.5 3.5a4.25 4.25 0 0 0 6 6L12 18',
  film: 'M3 4h18v16H3zM7 4v16M17 4v16M3 9h4m-4 6h4M17 9h4m-4 6h4M10 9l4 3-4 3z',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  load: 'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 3v.2',
  compare: 'M3 4h7v16H3zM14 4h7v16h-7z',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  restart: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  reset: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  play: 'M6 4l13 8-13 8z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  next: 'M6 5l10 7-10 7zM19 5v14',
  prev: 'M18 5 8 12l10 7zM5 5v14',
  loop: 'M3 10V8a2 2 0 0 1 2-2h15m-4-4 4 4-4 4M21 14v2a2 2 0 0 1-2 2H4m4 4-4-4 4-4',
  sliders: 'M4 7h5m4 0h7M9 4v6M4 17h10m4 0h2m-6-3v6',
  close: 'M6 6l12 12M6 18 18 6',
  target: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 2v5m0 10v5M2 12h5m10 0h5',
  solid: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16m5 0V4',
  tube: 'M3 3h18v18H3zM6 6h12v12H6z',
  can: 'M7 3h10L19 7v12l-2 2H7l-2-2V7zM5 7h14M5 17h14M8 14l8-4',
  sand: 'M2 19h20L12 6zM9 15h.3m4-3h.3m2 4h.3M7 7h.3M16 4h.3',
  sensor: 'M2 5h20v14H2zM2 12h2l1-2 2 4 1-2h1m6 0h1l1-2 2 4 1-2h2M9 9h6v6H9z',
  press: 'M9 2h6v6H9zM4 9h16M8 13h8v6H8zM3 21h18',
  floor: 'M3 20h18M5 3v12m-3-3 3 3 3-3M12 8l4 4 5-5-4-4z',
  plate: 'M3 4v16M20 4v16M6 12h10m-4-4 4 4-4 4',
  chase: 'M2 9h6v6H2zM10 12h6m-3-3 3 3-3 3M19 4v16m2-12v8',
  moon: 'M20.7 14A9 9 0 0 1 10 3a9 9 0 1 0 10.7 11zM17 3v6m-3-3h6',
};
function icon(id, size = 17) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[id] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((b) => {
  const name = b.textContent;
  if (name) b.setAttribute('aria-label', name);
  b.insertAdjacentHTML('afterbegin', icon(b.dataset.icon));
});
let settings = { ...defaults },
  timing = plan(settings),
  comparing = false;
let runs = {},
  selected = null,
  hits = [],
  graphFrame = () => 0,
  cursor = 0;
let playbackRate = '1';
// Keep the longer chase experiment's grid independent of the faster scenarios.
let regularGrid = defaults.resolution,
  pursuitGrid = chaseGrid;
const homeHash = experimentHash({ settings: defaults, comparing: true });
let playing = true,
  phase = 0,
  previous = 0,
  requested = null,
  notice,
  redraw = true,
  queued = false;
let cell = 0;
const meters = meterPanel($('meters'), (index) => {
  if (index !== null) {
    cell = index;
    $('metric').value = 'reading';
  }
  updateLink();
  invalidate();
});
const themeButton = $('theme');
const themeKey = 'portal-mechanics-lab-appearance';
let darkMode = matchMedia('(prefers-color-scheme: dark)').matches;
try {
  const stored = localStorage.getItem(themeKey) ?? localStorage.getItem('portal-debate-appearance');
  if (stored) darkMode = stored === 'dark';
} catch {}
function theme() {
  document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
  $('key').querySelector('i').style.background =
    'linear-gradient(90deg,' +
    (darkMode && settings.cool === '#416483' ? '#91b4d2' : settings.cool) +
    ',#f1af37,' +
    settings.hot +
    ')';
  themeButton.innerHTML = icon(darkMode ? 'sun' : 'moon', 18);
  themeButton.title = darkMode ? 'Switch to light mode' : 'Switch to dark mode';
  themeButton.setAttribute('aria-pressed', String(darkMode));
  invalidate();
}
themeButton.onclick = () => {
  darkMode = !darkMode;
  theme();
  try {
    localStorage.setItem(themeKey, darkMode ? 'dark' : 'light');
  } catch {}
};
theme();
const workerURL = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
const allRules = Object.keys(rules);
const graphLabels = { A: 'Green A', B: 'Blue B', C: 'Purple C' };
const activeIds = () => visibleRules(settings, comparing);
const viewInputs = Array.from($('compareViews').querySelectorAll('input'));
for (const input of viewInputs) input.style.setProperty('--case', rules[input.value].color);
const end = () => timing.frames - 1;
const countThrough = () => Math.min(...activeIds().map((id) => (runs[id]?.frames.length || 0) - 1));
const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
function message(str) {
  clearTimeout(notice);
  $('message').hidden = false;
  $('message').textContent = str;
  notice = setTimeout(() => ($('message').hidden = true), 5500);
}
// Persist deliberate changes, never the running animation clock. Debouncing
// lets a scrub or repeated key press settle before replacing the same entry.
let linkTimer;
function updateLink() {
  clearTimeout(linkTimer);
  linkTimer = setTimeout(writeLink, 100);
}
function writeLink() {
  clearTimeout(linkTimer);
  const hash = experimentHash({
    settings,
    comparing,
    cell,
    peak: meters.peak,
    rate: playbackRate,
    metric: $('metric').value,
    frame: playing ? null : cursor,
  });
  if (hash !== location.hash && !(hash === homeHash && !location.hash)) {
    try {
      history.replaceState(history.state, '', hash);
    } catch {
      // Sandboxed and local-file views can disallow URL replacement.
      // Copy link still uses the current controls.
    }
  }
  return hash;
}
let cancelExport;
function openLink() {
  cancelExport?.();
  clearTimeout(linkTimer);
  let view;
  try {
    view = readExperiment(location.hash);
  } catch {
    view = readExperiment('');
    message('Invalid experiment link. Showing defaults.');
  }
  settings = view.settings;
  regularGrid = defaults.resolution;
  pursuitGrid = chaseGrid;
  comparing = view.comparing;
  cell = view.cell;
  meters.peak = view.peak;
  playbackRate = view.rate;
  recalculate(view.frame === null);
  if (view.frame !== null) seek(view.frame);
  $('metric').value = view.metric;
}
window.addEventListener('hashchange', openLink);
$('copyLink').onclick = async () => {
  const url = publicExperimentURL(writeLink());
  const paused = !playing;
  try {
    await navigator.clipboard.writeText(url);
    message(paused ? 'Copied the setup and paused frame.' : 'Copied the experiment link.');
  } catch {
    $('linkText').value = url;
    $('linkFallback').showModal();
    $('linkText').focus();
    $('linkText').select();
  }
};
function rangeFill(el) {
  el.style.setProperty('--fill', (100 * (el.value - el.min)) / (el.max - el.min) + '%');
}

// Retain only completed, inactive runs. Include all physics settings in
// the key by default. Theme, camera and playback changes can reuse the data.
const viewOnly = new Set([
  'rule',
  'views',
  'zoom',
  'loop',
  'hold',
  'repeat',
  'syncTime',
  'stitched',
  'anchor',
  'grid',
  'arrows',
  'trails',
  'cool',
  'hot',
  'orange',
  'blue',
  'fullScale',
  'scale',
  'heat',
  'radius',
]);
const physicsKeys = Object.keys(defaults).filter((k) => !viewOnly.has(k));
const recent = new Map();
let retained = 0;
const memoryBudget = (navigator.deviceMemory <= 4 ? 20 : 48) * 1024 * 1024;
function takeRun(key) {
  const r = recent.get(key);
  if (r) {
    retained -= r.bytes;
    recent.delete(key);
  }
  return r;
}
function trimRuns(limit) {
  while (recent.size && (retained > limit || recent.size > 12)) takeRun(recent.keys().next().value);
}
function stopJobs() {
  for (const r of Object.values(runs)) {
    if (r.worker) {
      r.worker.terminate();
      continue;
    }
    if (r.error || !r.frames.length) continue;
    const n = r.frames[0].data.length / 4;
    // Budget space for the event records and non-particle frame metadata.
    r.bytes = (16 * n + 2048) * r.frames.length + 256 * n;
    if (r.bytes > memoryBudget) continue;
    takeRun(r.key);
    recent.set(r.key, r);
    retained += r.bytes;
    trimRuns(memoryBudget);
  }
  runs = {};
}
function calculate(id) {
  if (runs[id]) return;
  const key = JSON.stringify([id, ...physicsKeys.map((k) => settings[k])]);
  const cached = takeRun(key);
  if (cached) {
    runs[id] = cached;
    invalidate();
    return;
  }
  const job = new Worker(workerURL);
  const run = { key, worker: job, frames: [], events: [], first: null, last: null };
  runs[id] = run;
  function fail(reason) {
    job.terminate();
    if (runs[id] !== run) return;
    run.error = reason;
    setPlaying(false);
    invalidate();
    message(reason);
  }
  job.onerror = (event) => fail(event.message || 'Could not run the simulator in this browser.');
  job.onmessage = ({ data: f }) => {
    if (runs[id] !== run) return;
    if (f.error) {
      fail(f.error);
      return;
    }
    run.frames.push(f);
    for (const item of f.events) run.events[item.i] = item;
    if (f.fraction > 0 && run.first === null) run.first = f.frame;
    if (f.fraction === 1 && run.last === null) run.last = f.frame;
    if (f.frame === end()) {
      job.terminate();
      run.worker = null;
    }
    invalidate();
  };
  job.postMessage({ ...settings, rule: id });
}
function ensureRuns() {
  // Retain a small number of computed timelines, evict other large runs.
  const count = settings.object === 'sand' ? sandLayout(settings).count : settings.resolution ** 2;
  const estimate = timing.frames * count * 16;
  const ids = activeIds();
  for (const id of allRules) {
    if (ids.includes(id) || !runs[id]) continue;
    if (runs[id].worker || runs[id].error || estimate > 48e6) {
      runs[id].worker?.terminate();
      delete runs[id];
    }
  }
  ids.forEach(calculate);
  if (estimate * ids.length > memoryBudget * 2) trimRuns(0);
}
function setPlaying(value) {
  playing = value;
  invalidate();
  updateLink();
  previous = 0;
  $('play').innerHTML = icon(playing ? 'pause' : 'play', 19);
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
let showingTail;
function updateRates() {
  const field = $('rate');
  showingTail = !!timing.split && cursor >= timing.split;
  // Never replace a partial edit when the player moves past the split.
  if (document.activeElement !== field)
    field.defaultValue = field.value = speedText(settings, timing, playbackRate, cursor);
  const label = document.querySelector('[for=basic-loop]');
  if (label) {
    label.textContent = playbackRate === '1' ? 'Playback loop' : 'Custom loop';
    label.title = 'Editing sets the playback length, including the end hold.';
  }
}
function seek(frame) {
  requested = null;
  cursor = Math.min(end(), Math.max(0, frame));
  updateLink();
  phase = (1 - settings.hold / 100) * positionAt(timing, playbackRate, cursor);
  if (showingTail !== (!!timing.split && cursor >= timing.split)) updateRates();
  previous = 0;
  invalidate();
}
function pauseAt(i) {
  setPlaying(false);
  seek(i);
}
function toggle() {
  if (!playing && cursor === end()) seek(0);
  requested = null;
  setPlaying(!playing);
}
function recalculate(keepPlaying = playing, at = 0) {
  stopJobs();
  timing = plan(settings);
  selected = null;
  cell = Math.min(cell, settings.cells - 1);
  $('timeline').max = end();
  let index = 0;
  while (index < end() && timing.timeAt(index) + timing.timeAt(index + 1) < 2 * at) index++;
  seek(index);
  sync();
  ensureRuns();
  setPlaying(keepPlaying);
}
function choose(key, value) {
  if (key === 'rule') {
    settings.rule = value;
    comparing = false;
    if (!settings.syncTime) selected = null;
    seek(settings.syncTime ? cursor : 0);
    ensureRuns();
    sync();
    previous = 0;
    invalidate();
    return;
  }
  if (settings[key] === value) return;
  if (key === 'scene') {
    if (value === 'chase') {
      regularGrid = settings.resolution;
      settings.resolution = pursuitGrid;
    } else if (settings.scene === 'chase') {
      pursuitGrid = settings.resolution;
      settings.resolution = regularGrid;
    }
    settings.angle = { press: 45, floor: 35, plate: 0, moon: 90, chase: 45 }[value];
  }
  settings[key] = value;
  recalculate(playing, settings.syncTime ? timing.timeAt(cursor) : 0);
}
function choices(parent, key, options) {
  for (const [id, option] of Object.entries(options)) {
    const button = document.createElement('button');
    button.dataset.key = key;
    button.dataset.id = id;
    button.innerHTML =
      key === 'rule'
        ? '<b>' + id + '</b>' + option.name
        : icon(id, key === 'object' ? 24 : 17) + option;
    button.title =
      key === 'rule'
        ? option.detail
        : {
            sensor: 'Stick of spring accelerometers',
            tube: 'Hollow square tube',
            can: 'Empty soda can',
            solid: 'Solid square',
            sand: 'Loose sand pile',
          }[id] || option;
    button.onclick = () => choose(key, id);
    parent.append(button);
  }
}
choices(document.querySelector('.rules'), 'rule', rules);
choices($('objects'), 'object', bodies);
choices($('scenarios'), 'scene', setups);
function numericField(key, target, quick) {
  const [name, unit, , lo, limit, step] = controls[key];
  const jet = key === 'jet';
  const hi = jet ? (settings.speed * limit) / 100 : limit;
  const initial = jet ? +((settings.speed * settings.jet) / 100).toFixed(8) : settings[key];
  // Allow exact speeds in the box independently of the slider's step.
  const precise = jet || key === 'chaseSpeed' || key === 'gateSpeed';
  const row = document.createElement('div');
  row.className = quick ? 'knob' : 'option';
  const id = (quick ? 'basic-' : 'edit-') + key;
  row.innerHTML =
    '<label for="' +
    id +
    '">' +
    name +
    '</label><div class="value"><input required type="number" id="' +
    id +
    '" min="' +
    lo +
    '" max="' +
    hi +
    '" step="' +
    (precise ? 'any' : step) +
    '" value="' +
    initial +
    '">' +
    unit +
    '</div>';
  const box = row.querySelector('input');
  if (quick) {
    const slider = document.createElement('input');
    Object.assign(slider, { type: 'range', min: lo, max: hi, step, value: settings[key] });
    slider.setAttribute('aria-label', name + ' slider');
    const commit = (value) => {
      if (!box.validity.valid) {
        box.value = settings[key];
        message('Choose a value between ' + lo + ' and ' + hi + '.');
        return;
      }
      if (settings[key] === +value && (key !== 'loop' || playbackRate === '1')) return;
      settings[key] = +value;
      slider.value = value;
      rangeFill(slider);
      if (key !== 'loop') recalculate();
      else {
        playbackRate = '1';
        updateRates();
        seek(cursor);
      }
    };
    slider.oninput = () => {
      box.value = slider.value;
      if (key === 'opening')
        row.querySelector('label').textContent =
          'Opening · ' + +((settings.size * slider.value) / 100).toFixed(1) + ' mm';
      rangeFill(slider);
    };
    slider.onchange = () => commit(slider.value);
    box.onchange = () => commit(box.value);
    box.onkeydown = (e) => {
      if (e.key === 'Enter') box.blur();
    };
    row.append(slider);
    rangeFill(slider);
  }
  target.append(row);
}
function sync() {
  for (const b of document.querySelectorAll('button[data-key]'))
    pressed(
      b,
      settings[b.dataset.key] === b.dataset.id && !(b.dataset.key === 'rule' && comparing),
    );
  pressed($('compare'), comparing);
  $('compareViews').hidden = !comparing;
  for (const input of viewInputs) {
    input.checked = settings.views.includes(input.value);
    input.disabled = input.checked && settings.views.length === 1;
    input.parentElement.title = input.disabled
      ? 'Keep at least one case visible'
      : rules[input.value].name;
  }
  $('viewport').dataset.panels = activeIds().length;
  $('syncTime').checked = settings.syncTime;
  syncStitch();
  pressed($('repeat'), settings.repeat);
  $('viewport').classList.toggle('comparing', comparing);
  $('window').classList.toggle('instrumented', settings.object === 'sensor');
  $('window').classList.toggle('parallel', comparing);
  meters.setup(settings, comparing);
  const moon = settings.scene === 'moon',
    axes = geometry(settings);
  $('orbits').hidden = !moon;
  $('moonBar').hidden = !moon || comparing;
  $('orbitEnabled').checked = settings.orbitalMotion;
  $('relative').textContent = numberValue(axes.relativeSpeed) + ' m/s';
  $('vector').textContent =
    'Blue vs. Earth  ·  (' +
    numberValue(axes.blueX) +
    ', ' +
    numberValue(axes.blueY) +
    ') m/s (right, up)';
  $('blueVelocity').textContent = numberValue(axes.relativeSpeed) + ' m/s';
  const chase = settings.scene === 'chase';
  if (comparing) {
    $('ruleNote').textContent = chase
      ? settings.chaseSpeed > settings.gateSpeed
        ? 'Closing speed ' +
          chaseReading(axes.approachSpeed) +
          ' m/s. Gravity acts after crossing.'
        : 'No crossing. The object must be faster than the entrance.'
      : 'Select a panel for details.';
  } else {
    const rule = rules[settings.rule];
    const label = document.createElement('strong');
    label.textContent = settings.rule + ' · ' + rule.name;
    $('ruleNote').replaceChildren(label, '  ' + rule.summary);
  }
  $('scene').setAttribute(
    'aria-label',
    activeIds()
      .map((id) => id + ' ' + rules[id].name + '. ' + rules[id].summary + '.')
      .join(' ') + (comparing ? ' Select a case for details.' : ' Select a particle to follow it.'),
  );
  $('track').hidden = comparing || settings.object === 'sensor';
  $('basic').replaceChildren();
  const speeds = chase ? ['chaseSpeed', 'gateSpeed'] : ['speed'];
  for (const key of [...speeds, 'angle', 'slide', 'opening', 'loop'])
    numericField(key, $('basic'), true);
  updateRates();
  const speedName =
    { moon: 'Air speed', floor: 'Launch speed', chase: 'Object speed' }[settings.scene] ||
    'Press speed';
  $('basic').querySelector('label').textContent = speedName;
  document.querySelector('[for=basic-opening]').textContent =
    'Opening · ' + +(axes.half * 2).toFixed(1) + ' mm';
  $('basic')
    .querySelector('input[type=range]')
    .setAttribute('aria-label', speedName + ' slider');
  const sensor = settings.object === 'sensor',
    current = $('metric').value;
  const available = metricOptions(settings);
  $('metric').replaceChildren(
    ...available.map(
      (k) =>
        new Option(
          (moon && k === 'speed' ? 'Speed from Earth' : traces[k][0]) + ' · ' + traces[k][1],
          k,
        ),
    ),
  );
  if (
    available.includes(current) &&
    $('metric').dataset.object === settings.object &&
    $('metric').dataset.scene === settings.scene
  )
    $('metric').value = current;
  $('metric').dataset.object = settings.object;
  $('metric').dataset.scene = settings.scene;
  $('key').hidden = sensor || settings.object === 'sand' || !settings.heat;
  $('key').querySelector('i').style.background =
    'linear-gradient(90deg,' +
    (darkMode && settings.cool === '#416483' ? '#91b4d2' : settings.cool) +
    ',#f1af37,' +
    settings.hot +
    ')';
  $('hotEnd').textContent = settings.scale + '%+ permanent strain';
  $('analysisTitle').textContent = comparing ? 'Comparison' : 'Measurements';
  $('jumps').hidden = comparing;
  $('first').textContent = sensor ? 'Nose enters' : 'First crossing';
  $('last').textContent = sensor ? 'Tail clears' : 'Last crossing';
  invalidate();
}

function syncStitch() {
  $('stitched').checked = settings.stitched;
  $('stitchHint').hidden = settings.stitched;
  $('stitchAnchors').hidden = !settings.stitched;
  $('anchorObject').checked = settings.anchor === 'object';
  $('anchorPortal').checked = settings.anchor === 'portal';
  $('stitchedScene').hidden = !settings.stitched;
  $('stitchedScene').classList.toggle('parallel', comparing);
  $('stitchedScene').style.setProperty('--panels', activeIds().length);
  $('stitchedScene').setAttribute(
    'aria-label',
    'Stitched view of ' + activeIds().join(', ') + '. The hoop marks the opening.',
  );
}
$('stitchAnchors').onchange = (event) => {
  settings.anchor = event.target.value;
  invalidate();
  updateLink();
};
$('stitched').onchange = () => {
  settings.stitched = $('stitched').checked;
  syncStitch();
  invalidate();
  updateLink();
};
let lastPaint = [];
function render() {
  const ids = activeIds();
  const run = runs[ids[0]],
    i = cursor <= countThrough() ? cursor : -1;
  const err = ids.map((k) => runs[k]?.error).find(Boolean);
  const progress = $('progress');
  progress.classList.toggle('error', !!err);
  progress.hidden = !err && countThrough() >= end();
  if (!progress.hidden)
    progress.textContent =
      err || 'Calculating ' + Math.floor((100 * (countThrough() + 1)) / timing.frames) + '%';
  $('timeline').value = cursor;
  rangeFill($('timeline'));
  $('clock').value = timing.timeAt(cursor).toFixed(timing.duration < 1 ? 3 : 2) + ' ms';
  if (i < 0) {
    if (!err && $('scene').dataset.frame === '-1') {
      $('why').textContent = cursor
        ? 'Calculating the selected time…'
        : 'Preparing the experiment…';
      return;
    }
    hits = [];
    lastPaint = [];
    $('scene').dataset.frame = '-1';
    $('stitchedScene').dataset.frame = '-1';
    $('stitchedScene').getContext('2d').clearRect(0, 0, 10000, 10000);
    $('scene').getContext('2d').clearRect(0, 0, 10000, 10000);
    $('metrics').replaceChildren();
    $('why').textContent =
      err || (cursor ? 'Calculating the selected time…' : 'Preparing the experiment…');
    $('graphNote').textContent = '';
    $('cellDetail').hidden = true;
    graphFrame = () => cursor;
    $('probe').hidden = true;
    $('graph').getContext('2d').clearRect(0, 0, 10000, 10000);
    return;
  }
  const canvas = $('scene');
  const paintKey = [
    run.frames[i],
    settings,
    comparing,
    settings.views,
    cell,
    selected,
    darkMode,
    settings.zoom,
    settings.stitched,
    settings.anchor,
    $('stitchedScene').clientWidth,
    $('stitchedScene').clientHeight,
    canvas.clientWidth,
    canvas.clientHeight,
    window.devicePixelRatio,
  ];
  if (paintKey.some((v, j) => v !== lastPaint[j])) {
    lastPaint = paintKey;
    hits = renderScene(
      $('scene'),
      settings,
      runs,
      i,
      comparing,
      settings.object === 'sensor' ? cell : comparing ? null : selected,
    );
    if (settings.stitched)
      renderStitched(
        $('stitchedScene'),
        settings,
        runs,
        i,
        comparing,
        settings.object === 'sensor' ? cell : comparing ? null : selected,
      );
  }
  meters.paint(settings, runs, i, cell, darkMode);
  $('scene').dataset.frame = i;
  const f = run.frames[i],
    sensor = settings.object === 'sensor',
    total = f.data.length / 4;
  const metric = $('metric').value;
  graphFrame = chart($('graph'), runs, ids, metric, i, end(), timing, cell, comparing);
  const moon = settings.scene === 'moon',
    chase = settings.scene === 'chase';
  if (moon && !comparing) {
    $('earthView').textContent = f.fraction ? numberValue(f.speed) + ' m/s' : '—';
    $('moonView').textContent = f.fraction ? numberValue(f.localSpeed) + ' m/s' : '—';
  }
  // Reuse the visible metric cells. Most frames only change the digits.
  const metrics = $('metrics');
  let index = 0;
  function stat(name, num, unit) {
    let node = metrics.children[index++];
    if (!node) {
      node = document.createElement('div');
      node.className = 'stat';
      const value = document.createElement('strong');
      value.append(document.createTextNode(''), document.createElement('em'));
      node.append(document.createTextNode(''), value);
      metrics.append(node);
    }
    const strong = node.lastChild;
    const text = (chase && unit === 'm/s' ? chaseReading(num) : numberValue(num)) + ' ';
    if (node.firstChild.data !== name) node.firstChild.data = name;
    if (strong.firstChild.data !== text) strong.firstChild.data = text;
    if (strong.lastChild.textContent !== unit) strong.lastChild.textContent = unit;
  }
  if (sensor)
    $('analysisTitle').textContent =
      (comparing ? 'Comparison' : 'Measurements') + ' / Sensor ' + (cell + 1);
  if (comparing) {
    let why = sensor
      ? 'Select a sensor to compare axial loads.'
      : 'Each rule applies at crossing. Forces can change motion afterward.';
    if (chase) {
      const results = ids.map((id) => {
        const v = runs[id].frames[i].crossingSpeed;
        return id + ' ' + (v == null ? '—' : chaseReading(v) + ' m/s');
      });
      why = 'First particle out  ·  ' + results.join('  ·  ');
    }
    if ($('why').textContent !== why) $('why').textContent = why;
    for (const id of ids)
      stat(
        id + ' · ' + rules[id].name,
        measure(runs[id].frames[i], metric, cell),
        traces[metric][1],
      );
  } else {
    const why = explain(settings, f, i === end(), cell);
    if ($('why').textContent !== why) $('why').textContent = why;
    if (sensor) {
      stat('Mass through', f.fraction * 100, '%');
      stat('Peak load', f.peaks[cell] / 9.80665, 'g');
      stat('Axial load', f.readings[cell] / 9.80665, 'g');
    } else {
      stat('Transferred', f.total, '/ ' + total.toLocaleString('en-US'));
      stat(moon ? 'Speed vs. blue' : 'Group speed', moon ? f.relativeSpeed : f.speed, 'm/s');
      if (settings.object === 'sand') stat('Spread', f.width, 'mm');
      else if (settings.object === 'can') stat('Shortening', f.shortening, '%');
      else stat('Peak strain', f.peak * 100, '%');
    }
  }
  while (metrics.children.length > index) metrics.lastElementChild.remove();
  $('first').disabled = run.first == null && run.frames.length === timing.frames;
  $('last').disabled = run.last == null && run.frames.length === timing.frames;
  $('probe').hidden = selected === null || comparing;
  pressed($('track'), selected !== null);
  if (!$('probe').hidden) {
    const event = run.events[selected];
    const vec = (pair) => '(' + pair.map(chase ? chaseReading : numberValue).join(', ') + ')';
    const summary =
      event && f.t + 1e-7 >= event.time
        ? 'At ' +
          event.time.toFixed(3) +
          (moon ? ' ms in the Earth frame, ' : ' ms in the original room, ') +
          vec(event.before) +
          ' → ' +
          vec(event.after) +
          ' m/s (right, up).'
        : 'Awaiting crossing.';
    const a = geometry(settings);
    const local =
      moon && event && f.t + 1e-7 >= event.time
        ? ' From the Moon, ' + vec([event.after[0] - a.driftX, event.after[1] - a.driftY]) + ' m/s.'
        : '';
    $('probe').innerHTML =
      '<b>Particle ' + (selected + 1) + '</b> · ' + summary + local + ' Click outside to clear.';
  }
  $('cellDetail').hidden = !sensor || comparing;
  if (sensor && !comparing) cellDetail($('cellDetail'), settings, f, cell);
  const note =
    (moon && metric === 'speed' ? 'Speed in the Earth frame.' : traces[metric][2]) +
    (comparing
      ? ' ' + ids.map((id) => graphLabels[id]).join(' · ') + '.'
      : ' Amber marks transfer.') +
    (timing.split ? ' Time scale changes at the dashed line.' : '') +
    (ids.some((id) => runs[id].frames[i].coast) ? ' Free flight.' : '');
  if ($('graphNote').textContent !== note) $('graphNote').textContent = note;
}

function queueTick() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(tick);
}
function invalidate() {
  redraw = true;
  queueTick();
}
function tick(now) {
  queued = false;
  if (cancelExport) return;
  const ready = countThrough();
  if (requested) {
    const key = runs[settings.rule]?.[requested];
    if (key != null) pauseAt(key);
    else if (ready === end()) {
      requested = null;
      message('This crossing did not occur during the run.');
    }
  }
  const rate = playbackRate;
  // Fixed speeds need every snapshot ready before the clock starts.
  const canPlay = playing && ready >= cursor && (!fixedRate(rate) || ready === end());
  if (canPlay) {
    const step = previous ? Math.max(0, now - previous) : 0;
    const fraction = 1 - settings.hold / 100;
    const period = cycleMs(settings, timing, rate);
    const elapsed = fixedRate(rate) ? step : Math.min(120, step);
    // Reduce elapsed time before division for extremely fast repeating runs.
    phase += (settings.repeat && elapsed > period ? elapsed % period : elapsed) / period;
    if (phase >= 1 && ready === end()) {
      if (settings.repeat) phase %= 1;
      else {
        phase = 1;
        setPlaying(false);
      }
    }
    if (ready < end()) phase = Math.min(phase, (fraction * ready) / end());
    const next = Math.min(ready, frameAt(timing, rate, phase / fraction));
    if (next !== cursor) {
      cursor = next;
      if (showingTail !== (!!timing.split && cursor >= timing.split)) updateRates();
      redraw = true;
    }
  }
  previous = canPlay ? now : 0;
  if (redraw) {
    redraw = false;
    render();
  }
  if (canPlay && playing) queueTick();
}
$('play').onclick = toggle;
$('restart').onclick = () => {
  seek(0);
  setPlaying(true);
};
$('prev').onclick = () => pauseAt(cursor - 1);
$('next').onclick = () => pauseAt(cursor + 1);
$('timeline').oninput = (e) => pauseAt(+e.target.value);
$('repeat').onclick = () => {
  settings.repeat = !settings.repeat;
  updateLink();
  pressed($('repeat'), settings.repeat);
};
$('syncTime').onchange = () => {
  settings.syncTime = $('syncTime').checked;
  updateLink();
};
const rateField = $('rate');
rateField.onfocus = () => rateField.select();
rateField.onkeydown = (event) => {
  if (event.key === 'Enter') rateField.blur();
  else if (event.key === 'Escape') {
    rateField.value = rateField.defaultValue;
    rateField.blur();
  }
};
rateField.onblur = () => {
  if (rateField.value !== rateField.defaultValue) {
    const next = parseSpeed(rateField.value);
    if (next === null) message('Enter a speed greater than 0. Use 1 for real time.');
    else if (next !== playbackRate) {
      playbackRate = next;
      seek(cursor);
      if (next === 'realtime' && timing.duration < 17)
        message(
          'This run lasts ' +
            timing.duration.toFixed(2) +
            ' ms. Some frames may pass between screen refreshes.',
        );
    }
  }
  updateRates();
};
$('compareViews').onchange = () => {
  const views = viewInputs
    .filter((input) => input.checked)
    .map((input) => input.value)
    .join('');
  if (!views) return sync();
  settings.views = views;
  // Adding or hiding a panel is a layout change. Keep the shared clock.
  ensureRuns();
  sync();
  updateLink();
  previous = 0;
};
$('compare').onclick = () => {
  if (comparing && !settings.views.includes(settings.rule)) settings.rule = settings.views[0];
  comparing = !comparing;
  if (!settings.syncTime) selected = null;
  seek(settings.syncTime ? cursor : 0);
  ensureRuns();
  sync();
  previous = 0;
};
$('metric').onchange = () => {
  invalidate();
  updateLink();
};
for (const id of ['first', 'last'])
  $(id).onclick = () => {
    setPlaying(false);
    requested = id;
  };
$('graph').onclick = (e) => pauseAt(graphFrame(e.offsetX));
$('track').onclick = () => {
  if (selected !== null) selected = null;
  else {
    const run = runs[settings.rule];
    if (!run?.frames.length) return;
    selected = run.frames[run.first || 0].events[0]?.i ?? 0;
    if (run.first != null) pauseAt(run.first);
  }
  invalidate();
};
$('scene').onclick = (e) => {
  if (comparing) {
    const el = $('scene'),
      ids = activeIds(),
      part = comparisonRows(el.clientWidth, ids.length)
        ? e.offsetY / el.clientHeight
        : e.offsetX / el.clientWidth;
    choose('rule', ids[Math.min(ids.length - 1, Math.floor(part * ids.length))]);
    return;
  }
  let nearest = 20;
  selected = null;
  for (let j = 0; j < hits.length; j += 3) {
    const d = Math.hypot(hits[j] - e.offsetX, hits[j + 1] - e.offsetY);
    if (d < nearest) {
      nearest = d;
      selected = hits[j + 2];
    }
  }
  if (settings.object === 'sensor') {
    if (selected !== null) {
      cell = selected;
      $('metric').value = 'reading';
      updateLink();
    }
    selected = null;
    invalidate();
    return;
  }
  if (selected !== null) {
    setPlaying(false);
    message('Tracking particle ' + (selected + 1) + ' · See its velocity below.');
  }
  invalidate();
};
for (const [id, step] of Object.entries({ zoomOut: -0.15, zoomIn: 0.15, zoomHome: 0 })) {
  $(id).onclick = () => {
    updateLink();
    settings.zoom = step ? Math.max(0.5, Math.min(2, +(settings.zoom + step).toFixed(2))) : 1;
    invalidate();
  };
}
window.addEventListener('keydown', (event) => {
  if (
    document.querySelector('dialog[open]') ||
    event.target.matches('input,select,textarea') ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return;
  if (event.key === ' ' && !event.target.matches('button')) toggle();
  else if (event.key === 'ArrowLeft') pauseAt(cursor - 1);
  else if (event.key === 'ArrowRight') pauseAt(cursor + 1);
  else return;
  event.preventDefault();
});
$('reset').onclick = () => {
  settings = { ...defaults };
  pursuitGrid = chaseGrid;
  meters.peak = false;
  cell = 0;
  comparing = true;
  playbackRate = '1';
  recalculate(true);
};
const labels = {
  fit: 'Auto duration',
  focus: 'Expand transfer on long runs',
  fast: 'Approximate free flight',
  heat: 'Show plastic strain',
  arrows: 'Show motion arrows',
  grid: 'Show reference grid',
  trails: 'Show group trail',
  orbitalMotion: 'Include Earth and Moon motion',
  cool: 'Resting particles',
  hot: 'High strain',
  orange: 'Entrance color',
  blue: 'Exit color',
};
for (const b of document.querySelectorAll('[data-demo]')) {
  const object = b.dataset.demo;
  b.insertAdjacentHTML('afterbegin', icon(object, 22));
  b.insertAdjacentHTML('beforeend', '<span aria-hidden="true">→</span>');
  b.onclick = () => {
    const preset = {
      can: { scene: 'plate', angle: 0, rule: 'B', stop: 85 },
      sand: { scene: 'moon', angle: 90, rule: 'B' },
      sensor: { scene: 'floor', angle: 35, rule: 'C', spring: 2200, damping: 0.14 },
    }[object];
    cell = 0;
    settings = {
      ...defaults,
      object,
      stitched: settings.stitched,
      anchor: settings.anchor,
      ...preset,
    };
    comparing = false;
    playbackRate = '1';
    recalculate(true);
    if (document.querySelector('.stage').getBoundingClientRect().top < 0)
      document.querySelector('.stage').scrollIntoView({ block: 'start' });
  };
}
function sandControls() {
  const shape = $('edit-sandShape');
  const custom = $('edit-customDensity');
  const grains = $('edit-grainsAcross');
  const resolution = $('edit-resolution');
  const count = document.createElement('output');
  count.id = 'sandCount';
  count.className = 'hint';
  grains.min = 12;
  grains.value = settings.grainsAcross || settings.resolution;
  grains.closest('.option').after(count);
  function update() {
    const pile = shape.value === 'pile';
    $('edit-slope').disabled = !pile;
    $('edit-slope').closest('.option').hidden = !pile;
    resolution.disabled = custom.checked;
    resolution.closest('.option').hidden = custom.checked;
    grains.disabled = !custom.checked;
    grains.closest('.option').hidden = !custom.checked;
    const values = { ...settings, sandShape: shape.value, grainsAcross: 0 };
    for (const key of [
      'resolution',
      'grainsAcross',
      'packing',
      'slope',
      'seed',
      'size',
      'samples',
    ]) {
      const input = $('edit-' + key);
      if (input.disabled) continue;
      if (!input.validity.valid) {
        count.textContent = '';
        return;
      }
      values[key] = +input.value;
    }
    const { count: total, across } = sandLayout(values);
    const capped = across < (values.grainsAcross || values.resolution);
    count.textContent =
      total.toLocaleString('en-US') +
      ' grains · ' +
      across +
      ' across' +
      (capped ? ' (limit reached)' : '');
  }
  for (const key of [
    'resolution',
    'grainsAcross',
    'customDensity',
    'sandShape',
    'packing',
    'slope',
    'seed',
    'size',
    'samples',
  ])
    $('edit-' + key).oninput = update;
  update();
}

function openSettings() {
  const target = $('fields');
  target.replaceChildren();
  const obj = settings.object,
    sensor = obj === 'sensor',
    sand = obj === 'sand',
    moon = settings.scene === 'moon';
  function group(name, list, open, note) {
    const part = document.createElement('details');
    part.open = !!open;
    const title = document.createElement('summary');
    title.textContent = name;
    part.append(title);
    if (note) {
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent = note;
      part.append(hint);
    }
    for (const key of list.filter(Boolean)) {
      if (key === 'sandShape' || key === 'customDensity') {
        const label = document.createElement('label');
        label.className = 'option';
        label.textContent = key === 'sandShape' ? 'Shape' : 'Custom grain density';
        const input = document.createElement(key === 'sandShape' ? 'select' : 'input');
        input.id = 'edit-' + key;
        if (key === 'sandShape') {
          for (const [value, name] of Object.entries(sandShapes))
            input.add(new Option(name, value));
          input.value = settings.sandShape;
        } else {
          input.type = 'checkbox';
          input.checked = !!settings.grainsAcross;
        }
        label.append(input);
        part.append(label);
      } else if (controls[key]) numericField(key, part, false);
      else {
        const label = document.createElement('label');
        label.className = 'option';
        label.textContent = labels[key];
        const input = document.createElement('input');
        input.id = 'edit-' + key;
        if (typeof settings[key] === 'boolean') {
          input.type = 'checkbox';
          input.checked = settings[key];
        } else {
          input.type = 'color';
          input.value = settings[key];
        }
        label.append(input);
        part.append(label);
      }
    }
    target.append(part);
  }
  if (moon)
    group(
      'Earth–Moon velocities',
      ['orbitalMotion', 'orbit', 'earthSpin', 'lunarSpin', 'bearing', 'air', 'jet', 'moonG'],
      true,
      'Jet speed scales with air speed, up to ' + settings.speed * 2.5 + ' m/s at this setting.',
    );
  group(
    'Opening and alignment',
    ['opening', 'offset'],
    true,
    'Percent of object size. Positive offsets move ' +
      (settings.scene === 'chase' ? 'up.' : 'right.'),
  );
  if (sand)
    group(
      'Sand',
      [
        'sandShape',
        'customDensity',
        'resolution',
        'grainsAcross',
        'slope',
        'packing',
        'seed',
        'friction',
        'bounce',
        'cohesion',
      ],
      true,
      'Custom density sets 12–300 grains across, independent of other objects.',
    );
  if (obj === 'can')
    group(
      'Can shell',
      ['shell', 'bend', 'hoop', 'ends', 'canWave'],
      true,
      'Hoops resist changes in diameter. The lid and base distribute the load.',
    );
  group(
    'Object and surroundings',
    [
      'size',
      !sensor && !sand && 'resolution',
      obj === 'tube' && 'wall',

      sensor && 'cells',
      sensor && 'fullScale',
      sensor && 'railSpeed',
      sensor && 'spring',
      sensor && 'damping',
      sensor && 'travel',
      'gap',
      'gravity',

      settings.scene === 'plate' && 'stop',
    ],
    true,
  );
  if (sensor && settings.scene === 'plate')
    $('edit-stop').value = Math.max(settings.size, settings.stop);
  const sizeTitle = { can: 'Can height', sand: 'Sand width', sensor: 'Stick length' }[obj];
  if (sizeTitle) document.querySelector('[for=edit-size]').textContent = sizeTitle;
  if (sand) document.querySelector('[for=edit-resolution]').textContent = 'Grains per width';
  if (obj === 'can')
    document.querySelector('[for=edit-resolution]').textContent = 'Segments per height';
  if (!sensor)
    group(
      'Material',
      sand
        ? ['stiffness', 'drag']
        : [
            obj !== 'can' && 'stiffness',
            'drag',
            obj !== 'can' && 'shear',
            'yieldAt',
            'flow',
            'minLength',
            'maxLength',
          ],
    );
  group(
    'Timing and precision',
    ['fit', 'duration', 'focus', 'fast', 'hold', 'samples', !sensor && 'steps'],
    true,
    'Turn off Auto for up to 10,000 ms. Free flight can hold a deformed shape after impact.',
  );
  group('Display', [
    'grid',
    'arrows',
    'trails',
    'zoom',
    !sensor && 'radius',
    !sensor && !sand && 'heat',
    !sensor && !sand && 'scale',
    !sensor && !sand && 'cool',
    !sensor && !sand && 'hot',
    'orange',
    'blue',
  ]);
  if (sand) sandControls();
  $('edit-fit').onchange = () => {
    $('edit-duration').disabled = $('edit-fit').checked;
    if ($('edit-fit').checked) $('edit-duration').value = timing.window.toFixed(3);
  };
  $('edit-fit').onchange();
  $('settings').showModal();
  $('settings').scrollTop = 0;
}
$('advanced').onclick = openSettings;
$('editOrbit').onclick = openSettings;
$('orbitEnabled').onchange = (e) => {
  settings.orbitalMotion = e.target.checked;
  recalculate();
};
$('editor').onsubmit = (e) => {
  e.preventDefault();
  const data = { ...settings };
  if (data.object === 'sand') data.grainsAcross = 0;
  for (const input of $('fields').querySelectorAll('input,select')) {
    if (input.disabled || input.id === 'edit-customDensity') continue;
    const key = input.id.slice(5);
    if (key === 'jet') {
      // Changing another field must leave the original ratio untouched.
      if (input.value !== input.defaultValue) data.jet = (+input.value * 100) / data.speed;
      continue;
    }
    data[key] =
      input.type === 'checkbox'
        ? input.checked
        : input.type === 'number'
          ? +input.value
          : input.value;
  }
  if (data.object === 'sensor' && data.scene === 'plate' && data.stop < data.size)
    data.stop = data.size;
  const next = validate(data);
  const visual = [
    'heat',
    'grid',
    'arrows',
    'trails',
    'fullScale',
    'zoom',
    'radius',
    'scale',
    'cool',
    'hot',
    'blue',
    'orange',
    'hold',
  ];
  const restart = Object.keys(data).some((k) => !visual.includes(k) && next[k] !== settings[k]);
  settings = next;
  $('settings').close();
  if (restart) recalculate();
  else {
    seek(cursor);
    sync();
  }
};
$('help').onclick = $('notes').onclick = () => $('guide').showModal();
for (const button of document.querySelectorAll('.close'))
  button.onclick = () => button.closest('dialog').close();
$('exportGif').onclick = () => {
  if (cancelExport) return;
  cancelExport = exportGif({
    p: { ...settings },
    timing,
    runs,
    compare: comparing,
    rate: playbackRate,
    selection: settings.object === 'sensor' ? cell : comparing ? null : selected,
    peak: meters.peak,
    ready() {
      const failed = activeIds()
        .map((id) => runs[id].error)
        .find(Boolean);
      if (failed) throw Error(failed);
      return countThrough() === end();
    },
    done(error) {
      cancelExport = null;
      previous = 0;
      lastPaint = [];
      invalidate();
      if (error) message(error);
    },
  });
};
$('save').onclick = () => {
  const file = {
    format: 'Portal Mechanics Lab 1',
    units: 'si',
    settings,
    playback: playbackRate,
    comparing,
    cell,
  };
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  );
  anchor.download = 'portal-' + settings.scene + '-' + settings.object + '.json';
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 3000);
};
$('load').onclick = () => $('upload').click();
$('upload').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 50000) throw Error('Select a smaller settings file.');
    const saved = JSON.parse(await file.text());
    if (
      !['Portal Mechanics Lab 1', 'Portal Debate 1'].includes(saved.format) ||
      typeof saved.comparing !== 'boolean' ||
      !validRate(saved.playback)
    )
      throw Error('Choose a simulator settings file.');
    settings = validate({
      views: defaults.views,
      chaseSpeed: defaults.chaseSpeed,
      gateSpeed: defaults.gateSpeed,
      syncTime: true,
      stitched: false,
      anchor: defaults.anchor,
      opening: defaults.opening,
      offset: defaults.offset,
      fast: defaults.fast,
      focus: defaults.focus,
      jet: defaults.jet,
      sandShape: defaults.sandShape,
      grainsAcross: defaults.grainsAcross,
      slope: defaults.slope,
      packing: defaults.packing,
      seed: defaults.seed,
      bounce: defaults.bounce,
      cohesion: defaults.cohesion,
      bend: defaults.bend,
      canWave:
        saved.settings.object === 'can' && saved.settings.stiffness !== defaults.stiffness
          ? saved.settings.stiffness
          : defaults.canWave,
      hoop: defaults.hoop,
      ends: defaults.ends,
      cells: defaults.cells,
      railSpeed: defaults.railSpeed,
      fullScale: defaults.fullScale,
      orbitalMotion: true,
      trails: true,
      orbit: defaults.orbit,
      earthSpin: defaults.earthSpin,
      lunarSpin: defaults.lunarSpin,
      bearing: defaults.bearing,
      ...settingsInSI(saved.settings, saved.units),
      ...(saved.settings.bend === undefined ? { shell: defaults.shell } : {}),
    });
    comparing = saved.comparing;
    cell =
      Number.isInteger(saved.cell) && saved.cell >= 0 && saved.cell < settings.cells
        ? saved.cell
        : 0;
    playbackRate = saved.playback;
    recalculate(true);
  } catch (error) {
    message(error.message);
  }
  e.target.value = '';
};
const resize = new ResizeObserver(invalidate);
resize.observe($('scene'));
resize.observe($('stitchedScene'));
openLink();
