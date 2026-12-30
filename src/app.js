import { meterPanel } from './meters.js';
import { bodies, setups, rules, defaults, validate, controls } from './settings.js';
import { geometry, plan } from './geometry.js';
import { renderScene } from './drawing.js';
import { traces, numberValue, measure, explain, chart, cellDetail } from './insight.js';

const $ = (id) => document.getElementById(id);
const icons = {
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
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
let playing = true,
  phase = 0,
  previous = 0,
  requested = null,
  notice,
  redraw = true;
let cell = 0;
const meters = meterPanel($('meters'), (index) => {
  if (index !== null) {
    cell = index;
    $('metric').value = 'reading';
  }
  redraw = true;
});
const themeButton = $('theme');
const themeKey = 'portal-debate-appearance';
let darkMode = matchMedia('(prefers-color-scheme: dark)').matches;
try {
  const stored = localStorage.getItem(themeKey);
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
  redraw = true;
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
const activeIds = () => (comparing ? allRules : [settings.rule]);
const end = () => timing.frames - 1;
const countThrough = () => Math.min(...activeIds().map((id) => (runs[id]?.frames.length || 0) - 1));
const pressed = (button, value) => button.setAttribute('aria-pressed', String(value));
function message(str) {
  clearTimeout(notice);
  $('message').hidden = false;
  $('message').textContent = str;
  notice = setTimeout(() => ($('message').hidden = true), 5500);
}
function rangeFill(el) {
  el.style.setProperty('--fill', (100 * (el.value - el.min)) / (el.max - el.min) + '%');
}

function stopJobs() {
  Object.values(runs).forEach((r) => r.worker?.terminate());
  runs = {};
}
function calculate(id) {
  if (runs[id]) return;
  const job = new Worker(workerURL);
  const run = { worker: job, frames: [], events: [], first: null, last: null };
  runs[id] = run;
  function fail(reason) {
    job.terminate();
    if (runs[id] !== run) return;
    run.error = reason;
    setPlaying(false);
    redraw = true;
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
    redraw = true;
  };
  job.postMessage({ ...settings, rule: id });
}
function ensureRuns() {
  // Retain a small number of computed timelines, evict other large runs.
  const estimate = timing.frames * settings.resolution ** 2 * 16;
  if (!comparing && estimate > 48e6) {
    for (const id of allRules)
      if (id !== settings.rule) {
        runs[id]?.worker?.terminate();
        delete runs[id];
      }
  }
  activeIds().forEach(calculate);
}
function setPlaying(value) {
  playing = value;
  previous = 0;
  $('play').innerHTML = icon(playing ? 'pause' : 'play', 19);
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
function seek(frame) {
  requested = null;
  cursor = Math.min(end(), Math.max(0, frame));
  phase = ((1 - settings.hold / 100) * cursor) / end();
  previous = 0;
  redraw = true;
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
function recalculate(keepPlaying = playing) {
  stopJobs();
  timing = plan(settings);
  selected = null;
  cell = Math.min(cell, settings.cells - 1);
  $('timeline').max = end();
  seek(0);
  sync();
  ensureRuns();
  setPlaying(keepPlaying);
}
function choose(key, value) {
  if (key === 'rule') {
    settings.rule = value;
    comparing = false;
    requested = null;
    ensureRuns();
    sync();
    previous = 0;
    redraw = true;
    return;
  }
  if (settings[key] === value) return;
  settings[key] = value;
  if (key === 'scene') settings.angle = { press: 45, floor: 35, plate: 0, moon: 90 }[value];
  recalculate();
}
function choices(parent, key, options) {
  for (const [id, name] of Object.entries(options)) {
    const button = document.createElement('button');
    button.dataset.key = key;
    button.dataset.id = id;
    button.innerHTML =
      key === 'rule' ? '<b>' + id + '</b>' + name[0] : icon(id, key === 'object' ? 24 : 17) + name;
    button.title =
      key === 'rule'
        ? name[1]
        : {
            sensor: 'Stick of spring accelerometers',
            tube: 'Hollow square tube',
            can: 'Empty soda can',
            solid: 'Solid square',
            sand: 'Loose sand pile',
          }[id] || name;
    button.onclick = () => choose(key, id);
    parent.append(button);
  }
}
choices(document.querySelector('.rules'), 'rule', rules);
choices($('objects'), 'object', bodies);
choices($('scenarios'), 'scene', setups);
function numericField(key, target, quick) {
  const [name, unit, , lo, hi, step] = controls[key];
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
    step +
    '" value="' +
    settings[key] +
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
      settings[key] = +value;
      slider.value = value;
      rangeFill(slider);
      if (key !== 'loop') recalculate();
    };
    slider.oninput = () => {
      box.value = slider.value;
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
  $('ruleNote').textContent = comparing
    ? 'One clock and one exit scale. Speeds are measured from ' +
      (moon ? 'the Moon.' : 'the platform.') +
      ' Select a panel to inspect that case.'
    : moon
      ? {
          A: 'Keep the incoming velocity in Earth’s frame. From the Moon, the material can appear to shoot sideways.',
          B: 'Preserve the object’s internal motion. The moving lunar exit carries the whole group with it.',
          C: 'Match the blue opening. A particle can stop relative to the Moon and still move quickly relative to Earth.',
        }[settings.rule]
      : settings.object === 'sensor'
        ? {
            A: 'Each part keeps its platform velocity at crossing. Red squares show stronger axial loads.',
            B: 'Carry the relative motion of every spring section through the portal. Red squares show stronger axial loads.',
            C: 'Each part stops relative to blue as it crosses. Watch for shocks traveling from cell to cell.',
          }[settings.rule]
        : rules[settings.rule][1];
  $('track').hidden = comparing || settings.object === 'sensor';
  $('basic').replaceChildren();
  for (const key of ['speed', 'angle', 'slide', 'loop']) numericField(key, $('basic'), true);
  const speedName = { moon: 'Air speed', floor: 'Launch speed' }[settings.scene] || 'Press speed';
  $('basic').querySelector('label').textContent = speedName;
  $('basic')
    .querySelector('input[type=range]')
    .setAttribute('aria-label', speedName + ' slider');
  const sensor = settings.object === 'sensor',
    current = $('metric').value;
  const available = sensor
    ? ['reading', 'offset', 'speed', 'normal', 'progress']
    : ['speed', 'normal', 'progress', 'width'];
  if (!sensor && settings.object !== 'sand') available.push('strain');
  available.push('relativeSpeed');
  if (moon) available.splice(sensor ? 2 : 0, 0, 'localSpeed');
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
  redraw = true;
}

function render() {
  const run = runs[settings.rule],
    i = Math.min(cursor, countThrough());
  const err = activeIds()
    .map((k) => runs[k]?.error)
    .find(Boolean);
  const progress = $('progress');
  progress.classList.toggle('error', !!err);
  progress.hidden = !err && countThrough() >= end();
  progress.textContent =
    err || 'Calculating ' + Math.floor((100 * (countThrough() + 1)) / timing.frames) + '%';
  $('timeline').value = cursor;
  rangeFill($('timeline'));
  $('clock').value =
    (Math.max(0, i) * timing.interval).toFixed(timing.duration < 1 ? 3 : 2) + ' ms';
  if (i < 0) {
    hits = [];
    $('scene').dataset.frame = '-1';
    $('scene').getContext('2d').clearRect(0, 0, 10000, 10000);
    $('metrics').replaceChildren();
    $('why').textContent = err || 'Preparing the experiment…';
    $('probe').hidden = true;
    $('graph').getContext('2d').clearRect(0, 0, 10000, 10000);
    return;
  }
  hits = renderScene(
    $('scene'),
    settings,
    runs,
    i,
    comparing,
    settings.object === 'sensor' ? cell : comparing ? null : selected,
  );
  meters.paint(settings, runs, i, cell, darkMode);
  $('scene').dataset.frame = i;
  const f = run.frames[i],
    sensor = settings.object === 'sensor',
    total = f.data.length / 4;
  const metric = $('metric').value;
  const moon = settings.scene === 'moon';
  if (moon && !comparing) {
    $('earthView').textContent = f.fraction ? numberValue(f.speed) + ' m/s' : '—';
    $('moonView').textContent = f.fraction ? numberValue(f.localSpeed) + ' m/s' : '—';
  }
  function stat(name, num, unit) {
    return (
      '<div class="stat">' +
      name +
      '<strong>' +
      numberValue(num) +
      ' <em>' +
      unit +
      '</em></strong></div>'
    );
  }
  if (sensor)
    $('analysisTitle').textContent =
      (comparing ? 'Comparison' : 'Measurements') + ' / Sensor ' + (cell + 1);
  if (comparing) {
    $('why').textContent = sensor
      ? 'Each column follows a different rule. Select a cell to compare its axial load across all three cases.'
      : 'A keeps the original room velocity. B carries the approach motion through the opening. C matches the blue exit. Choose a case above to inspect individual particles.';
    $('metrics').innerHTML = allRules
      .map((id) =>
        stat(
          id + ' · ' + rules[id][0],
          measure(runs[id].frames[i], metric, cell),
          traces[metric][1],
        ),
      )
      .join('');
  } else {
    $('why').textContent = explain(settings, f, i === end(), cell);
    $('metrics').innerHTML =
      (sensor
        ? stat('Mass through', f.fraction * 100, '%')
        : stat('Transferred', f.total, '/ ' + total.toLocaleString('en-US'))) +
      (sensor
        ? stat('Peak load', f.peaks[cell] / 9.80665, 'g')
        : stat(moon ? 'Speed vs. blue' : 'Group speed', moon ? f.relativeSpeed : f.speed, 'm/s')) +
      (sensor
        ? stat('Axial load', f.readings[cell] / 9.80665, 'g')
        : settings.object === 'sand'
          ? stat('Spread', f.width, 'mm')
          : stat('Peak strain', f.peak * 100, '%'));
  }
  $('first').disabled = run.first == null && run.frames.length === timing.frames;
  $('last').disabled = run.last == null && run.frames.length === timing.frames;
  $('probe').hidden = selected === null || comparing;
  pressed($('track'), selected !== null);
  if (!$('probe').hidden) {
    const event = run.events[selected];
    const vec = (pair) => '(' + pair.map(numberValue).join(', ') + ')';
    const summary =
      event && f.t + 1e-7 >= event.time
        ? 'At ' +
          event.time.toFixed(3) +
          (moon ? ' ms in the Earth frame, ' : ' ms in the original room, ') +
          vec(event.before) +
          ' → ' +
          vec(event.after) +
          ' m/s (right, up).'
        : 'Still on the entrance side. Advance to the crossing to see the velocity change.';
    const a = geometry(settings);
    const local =
      moon && event && f.t + 1e-7 >= event.time
        ? ' From the Moon, ' + vec([event.after[0] - a.driftX, event.after[1] - a.driftY]) + ' m/s.'
        : '';
    $('probe').innerHTML =
      '<b>Particle ' +
      (selected + 1) +
      '</b> · ' +
      summary +
      local +
      ' Click empty space to clear.';
  }
  $('cellDetail').hidden = !sensor || comparing;
  if (sensor && !comparing) cellDetail($('cellDetail'), settings, f, cell);
  graphFrame = chart($('graph'), runs, activeIds(), metric, i, end(), timing.duration, cell);
  $('graphNote').textContent =
    (moon && metric === 'speed'
      ? 'Group speed measured in the Earth entrance frame.'
      : traces[metric][2]) +
    ' ' +
    (comparing
      ? 'Green A · Blue B · Purple C.'
      : sensor
        ? 'Dots mark spring nodes on the entrance and exit sides.'
        : 'Amber marks the crossing interval.') +
    ' Click to seek.';
}

function tick(now) {
  const ready = countThrough();
  if (requested) {
    const key = runs[settings.rule]?.[requested];
    if (key != null) pauseAt(key);
    else if (ready === end()) {
      requested = null;
      message('This crossing did not occur during the run.');
    }
  }
  if (playing && ready >= cursor) {
    const step = previous ? Math.min(120, now - previous) : 0;
    const fraction = 1 - settings.hold / 100;
    phase += (step * Number($('rate').value)) / (1000 * settings.loop);
    if (phase >= 1 && ready === end()) {
      if (settings.repeat) phase %= 1;
      else {
        phase = 1;
        setPlaying(false);
      }
    }
    if (ready < end()) phase = Math.min(phase, (fraction * ready) / end());
    const next = Math.min(ready, Math.round((end() * phase) / fraction));
    if (next !== cursor) {
      cursor = next;
      redraw = true;
    }
  }
  previous = now;
  if (redraw) {
    redraw = false;
    render();
  }
  requestAnimationFrame(tick);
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
  pressed($('repeat'), settings.repeat);
};
$('compare').onclick = () => {
  comparing = !comparing;
  requested = null;
  ensureRuns();
  sync();
  previous = 0;
};
$('metric').onchange = () => (redraw = true);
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
  redraw = true;
};
$('scene').onclick = (e) => {
  if (comparing) {
    const el = $('scene'),
      part = el.clientWidth < 630 ? e.offsetY / el.clientHeight : e.offsetX / el.clientWidth;
    choose('rule', allRules[Math.min(2, Math.floor(part * 3))]);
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
    }
    selected = null;
    redraw = true;
    return;
  }
  if (selected !== null) {
    setPlaying(false);
    message('Tracking particle ' + (selected + 1) + ' · See its velocity below.');
  }
  redraw = true;
};
for (const [id, step] of Object.entries({ zoomOut: -0.15, zoomIn: 0.15, zoomHome: 0 })) {
  $(id).onclick = () => {
    settings.zoom = step ? Math.max(0.5, Math.min(2, +(settings.zoom + step).toFixed(2))) : 1;
    redraw = true;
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
  cell = 0;
  comparing = false;
  $('rate').value = 1;
  recalculate(true);
};
const labels = {
  fit: 'Fit duration to speed',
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
    settings = { ...defaults, object, ...preset };
    comparing = false;
    $('rate').value = '1';
    recalculate(true);
    if (document.querySelector('.stage').getBoundingClientRect().top < 0)
      document.querySelector('.stage').scrollIntoView({ block: 'start' });
  };
}
function openSettings() {
  const target = $('fields');
  target.replaceChildren();
  const obj = settings.object,
    sensor = obj === 'sensor',
    sand = obj === 'sand',
    moon = settings.scene === 'moon';
  function group(name, list, open) {
    const part = document.createElement('details');
    part.open = !!open;
    const title = document.createElement('summary');
    title.textContent = name;
    part.append(title);
    for (const key of list.filter(Boolean)) {
      if (controls[key]) numericField(key, part, false);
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
      ['orbitalMotion', 'orbit', 'earthSpin', 'lunarSpin', 'bearing'],
      true,
    );
  group(
    'Object and surroundings',
    [
      'size',
      !sensor && 'resolution',
      obj === 'tube' && 'wall',
      obj === 'can' && 'shell',
      sand && 'friction',
      sensor && 'cells',
      sensor && 'fullScale',
      sensor && 'railSpeed',
      sensor && 'spring',
      sensor && 'damping',
      sensor && 'travel',
      'gap',
      'gravity',
      moon && 'air',
      moon && 'moonG',
      settings.scene === 'plate' && 'stop',
    ],
    true,
  );
  if (sensor && settings.scene === 'plate')
    $('edit-stop').value = Math.max(settings.size, settings.stop);
  const sizeTitle = { can: 'Can height', sand: 'Pile width', sensor: 'Stick length' }[obj];
  if (sizeTitle) document.querySelector('[for=edit-size]').textContent = sizeTitle;
  if (!sensor)
    group(
      'Material',
      sand
        ? ['stiffness', 'drag']
        : ['stiffness', 'drag', 'shear', 'yieldAt', 'flow', 'minLength', 'maxLength'],
    );
  group('Timing and precision', ['fit', 'duration', 'hold', 'samples', !sensor && 'steps'], true);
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
  $('edit-fit').onchange = () => {
    $('edit-duration').disabled = $('edit-fit').checked;
    if ($('edit-fit').checked) $('edit-duration').value = timing.duration.toFixed(3);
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
  for (const input of $('fields').querySelectorAll('input')) {
    if (input.disabled) continue;
    const key = input.id.slice(5);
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
$('save').onclick = () => {
  const file = { format: 'Portal Debate 1', settings, playback: $('rate').value, comparing, cell };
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
    if (file.size > 50000) throw Error('Select a small settings file saved by Portal Debate.');
    const saved = JSON.parse(await file.text());
    if (
      saved.format !== 'Portal Debate 1' ||
      typeof saved.comparing !== 'boolean' ||
      ![...$('rate').options].some((o) => o.value === saved.playback)
    )
      throw Error('Choose a JSON file saved by this version of Portal Debate.');
    settings = validate({
      cells: defaults.cells,
      railSpeed: defaults.railSpeed,
      fullScale: defaults.fullScale,
      orbitalMotion: true,
      trails: true,
      orbit: defaults.orbit,
      earthSpin: defaults.earthSpin,
      lunarSpin: defaults.lunarSpin,
      bearing: defaults.bearing,
      ...saved.settings,
    });
    comparing = saved.comparing;
    cell =
      Number.isInteger(saved.cell) && saved.cell >= 0 && saved.cell < settings.cells
        ? saved.cell
        : 0;
    $('rate').value = saved.playback;
    recalculate(true);
  } catch (error) {
    message(error.message);
  }
  e.target.value = '';
};
new ResizeObserver(() => (redraw = true)).observe($('scene'));
recalculate(true);
requestAnimationFrame(tick);
