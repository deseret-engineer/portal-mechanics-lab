import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, visibleRules } from '../src/settings.js';
import { experimentHash, publicExperimentURL, readExperiment, settingsInSI } from '../src/share.js';

const read = readExperiment;

test('Shared comparisons keep the visible panels separate from the inspected rule', () => {
  for (const views of ['A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC']) {
    const state = read('#v=1&compare=1&rule=B&views=' + views);
    assert.deepEqual(visibleRules(state.settings, true), [...views]);
    assert.deepEqual(visibleRules(state.settings, false), ['B']);
    assert.deepEqual(read(experimentHash(state)), state);
  }
  for (const views of ['', 'BA', 'D', 'AA', 'ABCA'])
    assert.throws(() => read('#v=1&compare=1&views=' + views));
});

test('The homepage compares all three cases and legacy single-case links stay single', () => {
  const base = read('');
  assert.deepEqual(base.settings, defaults);
  assert.equal(base.frame, null);
  assert.equal(base.comparing, true);
  assert.equal(experimentHash(base), '#v=1&loop=4.8&compare=1');
  assert.deepEqual(read(experimentHash(base)), base);
  assert.deepEqual(read('#v=1'), {
    ...base,
    settings: { ...defaults, loop: 4.6 },
    comparing: false,
  });
  assert.equal(read('#v=1&rule=B').comparing, false);
  assert.equal(read('#v=1&compare=0').comparing, false);
  assert.equal(experimentHash({ ...base, comparing: false }), '#v=1&loop=4.8');
  assert.equal(
    publicExperimentURL('#v=1'),
    'https://deseret-engineer.github.io/portal-mechanics-lab/#v=1',
  );
});

test('Shared links restore a paused comparison, selected sensor and playback settings', () => {
  const state = {
    settings: {
      ...defaults,
      object: 'sensor',
      scene: 'moon',
      rule: 'C',
      angle: 90,
      orbitalMotion: false,
      earthSpin: -11.23,
      syncTime: false,
      stitched: true,
      anchor: 'portal',
      repeat: false,
      hold: 27,
      fit: false,
      duration: 75.125,
      cells: 12,
      fullScale: 2100,
      blue: '#0fF3a3',
      speed: 800,
      loop: 20.1,
    },
    comparing: true,
    rate: '.25',
    cell: 11,
    peak: true,
    metric: 'localSpeed',
    frame: 0,
  };
  const hash = experimentHash(state);
  assert.ok(hash.startsWith('#v=1&'));
  assert.ok(hash.includes('cell=12'));
  assert.ok(hash.includes('blue=%230fF3a3'));
  assert.ok(!hash.includes('resolution'));
  assert.deepEqual(read(hash), state);
  assert.deepEqual(read(new URL(publicExperimentURL(hash)).hash), state);
  assert.equal(experimentHash(read(hash)), hash);
});

test('Paused frame indices survive an extended timeline and ordinary playing links omit them', () => {
  const state = read(
    '#v=1&scene=moon&angle=90&samples=300&duration=10000&fit=0&metric=faceHits&frame=299',
  );
  assert.equal(state.metric, 'faceHits');
  assert.equal(state.frame, 299);
  assert.equal(read(experimentHash(state)).frame, 299);
  state.frame = null;
  assert.ok(!experimentHash(state).includes('frame'));
  assert.equal(read(experimentHash(state)).frame, null);
});

test('Unknown, duplicate and out-of-range settings are rejected without applying partial state', () => {
  for (const raw of [
    'speed=20',
    'v=2',
    'v=1&speed=1&speed=12',
    'v=1&__proto__=1',
    'v=1&object=constructor',
    'v=1&metric=reading',
    'v=1&compare=true',
    'v=1&rate=0',
    'v=1&anchor=invalid',
    'v=1&frame=-1',
    'v=1&samples=40&frame=40',
    'v=1&frame=0.5',
    'v=1&cells=3&cell=4',
    'v=1&fast=undefined',
    'v=1&angle=',
    'v=1&gravity=NAN',
    'v=1&gravity=1e999',
    'v=1&speed=-1',
    'v=1&blue=url%28evil%29',
    'v=1&scene=moon&other=1',
    'v=1&speed=' + '1'.repeat(4100),
  ]) {
    assert.throws(() => read('#' + raw), raw);
  }
  assert.deepEqual(read('').settings, defaults);
});

test('Sand shape and density round-trip with the same grain pattern', () => {
  const state = read('#v=1&object=sand&sandShape=ring&grainsAcross=234&seed=2209');
  assert.equal(state.settings.sandShape, 'ring');
  assert.equal(state.settings.grainsAcross, 234);
  assert.deepEqual(read(experimentHash(state)), state);
  assert.throws(() => read('#v=1&object=sand&sandShape=other'));
  assert.throws(() => read('#v=1&object=sand&grainsAcross=301'));
});

test('links keep absolute speeds distinct from legacy loop factors', () => {
  for (const rate of ['realtime', '0.00465x', '2x', '2', '.25']) {
    const base = { ...read(''), rate };
    assert.deepEqual(read(experimentHash(base)), base);
  }
  assert.throws(() => read('#v=1&rate=-1x'));
  assert.throws(() => read('#v=1&rate=1e500x'));
});

test('Portal chase links round-trip both speeds and the independent grid', () => {
  const initial = read('#v=1&scene=chase&compare=1');
  assert.equal(initial.settings.resolution, 20);
  assert.equal(initial.metric, 'speed');
  assert.equal(initial.settings.chaseSpeed, 4.91744);
  assert.equal(initial.settings.gateSpeed, 4.02336);
  assert.deepEqual(read(experimentHash(initial)), initial);
  for (const resolution of [20, 80]) {
    const state = read('#v=1&scene=chase&chaseSpeed=23.5&gateSpeed=11&resolution=' + resolution);
    assert.equal(state.settings.chaseSpeed, 10.50544);
    assert.equal(state.settings.gateSpeed, 4.91744);
    assert.match(experimentHash(state), /units=si/);
    assert.deepEqual(read(experimentHash(state)), state);
  }
  assert.throws(() => read('#v=1&scene=chase&gateSpeed=-5'));
});

test('Legacy speeds migrate once in links and files, including an omitted default', () => {
  const old = read('#v=1&scene=chase&gateSpeed=6.5&metric=mph');
  assert.equal(old.metric, 'speed');
  assert.equal(old.settings.chaseSpeed, 4.91744);
  assert.equal(old.settings.gateSpeed, 2.90576);
  assert.deepEqual(read(experimentHash(old)), old);
  const metric = read('#v=1&scene=chase&units=si&chaseSpeed=11&gateSpeed=9');
  assert.equal(metric.settings.chaseSpeed, 11);
  assert.equal(metric.settings.gateSpeed, 9);
  assert.deepEqual(read(experimentHash(metric)), metric);
  const saved = { chaseSpeed: 11, gateSpeed: 9, speed: 125 };
  assert.deepEqual(settingsInSI(saved, 'si'), saved);
  assert.deepEqual(settingsInSI(saved), { chaseSpeed: 4.91744, gateSpeed: 4.02336, speed: 125 });
  assert.deepEqual(settingsInSI({ speed: 125 }), { speed: 125 });
  assert.throws(() => settingsInSI({ gateSpeed: '11' }));
  assert.throws(() => read('#v=1&scene=chase&units=unknown'));
  assert.throws(() => read('#v=1&scene=chase&gateSpeed=501'));
  assert.throws(() => read('#v=1&scene=chase&units=si&gateSpeed=224'));
});
