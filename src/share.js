import { defaults, validate, chaseGrid } from './settings.js';
import { validRate } from './playback.js';

// Existing v1 links with no loop parameter always meant 4.6 seconds.
const linkDefaults = { ...defaults, loop: 4.6 };
export const publicLab = 'https://deseret-engineer.github.io/portal-mechanics-lab/';

// These names appear in shared links. Keep the first metric the default
// for each object, including the Moon's surface reference frame.
export function metricOptions(settings) {
  const sensor = settings.object === 'sensor';
  const available = sensor
    ? ['reading', 'offset', 'speed', 'normal', 'progress']
    : ['speed', 'normal', 'progress', 'width'];
  if (settings.object === 'can') available.push('shortening');
  if (!sensor && settings.object !== 'sand') available.push('strain');
  available.push('relativeSpeed', 'rimHits', 'faceHits', 'pairs');
  if (settings.scene === 'moon') available.splice(sensor ? 2 : 0, 0, 'localSpeed');
  if (settings.scene === 'chase') available.splice(sensor ? 2 : 0, 0, 'mph');
  return available;
}

// Fragments are local to the browser. Store only changes from the v1
// defaults and never include a filename, an origin or any simulation data.
export function experimentHash({ settings, comparing, rate, cell, peak, metric, frame }) {
  const params = new URLSearchParams({ v: '1' });
  for (const [key, base] of Object.entries(linkDefaults)) {
    const value = settings[key];
    if (
      value !== base ||
      (key === 'resolution' && settings.scene === 'chase') ||
      (key === 'canWave' && settings.object === 'can' && settings.stiffness !== defaults.stiffness)
    )
      params.set(key, typeof base === 'boolean' ? +value : value);
  }
  if (comparing) params.set('compare', 1);
  if (rate && rate !== '1') params.set('rate', rate);
  if (cell) params.set('cell', cell + 1);
  if (peak) params.set('peak', 1);
  if (metric && metric !== metricOptions(settings)[0]) params.set('metric', metric);
  if (frame != null) params.set('frame', frame);
  return '#' + params;
}

export function publicExperimentURL(hash) {
  return publicLab + hash;
}

function readLinkValue(base, value) {
  if (typeof base === 'boolean') {
    if (value === '0' || value === '1') return value === '1';
    throw Error('Invalid switch.');
  }
  if (typeof base === 'number') {
    if (!/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) throw Error('Invalid number.');
    return Number(value);
  }
  return value;
}

export function readExperiment(hash) {
  if (hash.length > 4096) throw Error('Experiment link too long.');
  const params = new URLSearchParams(hash.slice(1));
  if (hash && params.get('v') !== '1') throw Error('Unsupported link version.');
  const changes = { ...(hash ? linkDefaults : defaults) };
  const viewKeys = ['v', 'compare', 'rate', 'cell', 'peak', 'metric', 'frame'];
  const seen = new Set();
  for (const [key, value] of params) {
    if (seen.has(key)) throw Error('Duplicate setting.');
    seen.add(key);
    if (Object.hasOwn(defaults, key)) changes[key] = readLinkValue(defaults[key], value);
    else if (!viewKeys.includes(key)) throw Error('Unknown setting.');
  }
  // Links from the original shell shared wave speed with solid objects.
  if (changes.object === 'can' && !seen.has('canWave') && seen.has('stiffness'))
    changes.canWave = changes.stiffness;
  if (changes.scene === 'chase' && !seen.has('resolution')) changes.resolution = chaseGrid;
  const settings = validate(changes);
  const rate = params.get('rate') ?? '1';
  const available = metricOptions(settings);
  const metric = params.get('metric') ?? available[0];
  const cell = readLinkValue(1, params.get('cell') ?? '1') - 1;
  const frame = params.has('frame') ? readLinkValue(0, params.get('frame')) : null;
  if (
    !validRate(rate) ||
    !available.includes(metric) ||
    !Number.isInteger(cell) ||
    cell < 0 ||
    cell >= settings.cells ||
    (frame !== null && (!Number.isInteger(frame) || frame < 0 || frame >= settings.samples))
  ) {
    throw Error('Invalid experiment view.');
  }
  return {
    settings,
    // Existing v1 links omit compare for a single case. Only a fresh
    // visit with no settings fragment defaults to all three cases.
    comparing: !hash || readLinkValue(false, params.get('compare') ?? '0'),
    rate,
    cell,
    peak: readLinkValue(false, params.get('peak') ?? '0'),
    metric,
    frame,
  };
}
