import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canSection, canShell } from '../src/can.js';
import { simulation } from '../src/engine.js';
import { defaults } from '../src/settings.js';
import { experimentHash, readExperiment } from '../src/share.js';

const can = { ...defaults, object: 'can', scene: 'plate', angle: 0, rule: 'B', stop: 85 };
function setup(options = {}) {
  const p = { ...can, ...options };
  const h = p.size / p.resolution;
  const body = canSection(p, h);
  const shell = canShell(p, body, h, 10, 1);
  const make = () => new Float64Array(body.x.length);
  const u = make(),
    v = make(),
    fx = make(),
    fz = make(),
    strain = make();
  return { body, shell, u, v, fx, fz, step: () => shell.apply(u, v, fx, fz, strain, 0.01) };
}

test('Dent force travels around a ring and the drinking hole, with a hollow interior', () => {
  for (const enabled of [false, true]) {
    const { body, fx, step } = setup({ hoop: +enabled, ends: +enabled });
    const { x, rings } = body;
    const mid = 2 * Math.floor(rings.length / 4);
    const a = rings[mid],
      b = rings[mid + 1];
    assert.ok(x[a] < 0 && x[b] > 0);
    x[a] += 3;
    x[0] += 1;
    step();
    assert.equal(fx[b] > 0, enabled);
    assert.equal(fx.at(-1) > 0, enabled);
    assert.equal(body.from.length, body.x.length - 1);
  }
});
test('Can shell forces conserve momentum and torque and ignore rigid motion', () => {
  for (const dent of [0, 5]) {
    const { body, shell, u, v, fx, fz, step } = setup();
    const { x, z } = body;
    for (let i = 0; i < x.length; i++) {
      const a = x[i],
        b = z[i];
      x[i] = 0.8 * a - 0.6 * b + 70;
      z[i] = 0.6 * a + 0.8 * b - 21;
      u[i] = 5 - 0.1 * z[i];
      v[i] = 7 + 0.1 * x[i];
    }
    assert.ok(Math.abs(shell.shortening()) < 1e-8);
    x[0] += dent;
    z[body.rings[40]] += dent;
    v[body.foot[5]] += dent;
    step();
    let netX = 0,
      netZ = 0,
      torque = 0,
      peak = 0;
    for (let i = 0; i < x.length; i++) {
      netX += fx[i];
      netZ += fz[i];
      torque += x[i] * fz[i] - z[i] * fx[i];
      peak = Math.max(peak, Math.hypot(fx[i], fz[i]));
    }
    assert.ok(Math.abs(netX) + Math.abs(netZ) < 1e-8);
    assert.ok(Math.abs(torque) < 1e-7);
    assert.ok(dent ? peak > 0.01 : peak < 1e-8);
  }
});
test('The press crushes the sidewalls, preserving end shape and leaving permanent folds', () => {
  const run = simulation(can);
  const body = canSection(can, run.timing.h);
  const width = (d, group) => {
    let max = 0;
    for (const i of group)
      for (const j of group)
        max = Math.max(max, Math.hypot(d[i * 4] - d[j * 4], d[i * 4 + 1] - d[j * 4 + 1]));
    return max;
  };
  const panels = [body.lid, body.foot];
  const first = run.sample();
  let last = first,
    peak = 0;
  for (let f; (f = run.sample());) {
    if (!f.hit) assert.ok(Math.abs(f.shortening) < 0.05);
    peak = Math.max(peak, f.shortening);
    for (const panel of panels)
      assert.ok(Math.abs(width(f.data, panel) / width(first.data, panel) - 1) < 0.03);
    last = f;
  }
  assert.ok(peak > 60 && last.shortening > 40 && peak > last.shortening + 2);
  assert.equal(last.fraction, 1);
  assert.ok(last.peak > 0.05 && last.peakPairs > 0);
});
test('The rolled rim has no artificial preload under uniform translation', () => {
  for (const resolution of [18, 33, 49, 80]) {
    const sim = simulation({ ...can, resolution, gravity: 0, scene: 'press', fast: false });
    let last;
    for (let f; (f = sim.sample());) {
      assert.ok(Math.abs(f.shortening) < 0.00001);
      assert.equal(f.peakPairs, 0);
      assert.equal(f.peak, 0);
      last = f;
    }
    assert.equal(last.fraction, 1);
  }
});
test('Shared can setups preserve shell controls and support older custom wave speeds', () => {
  const read = (hash) => readExperiment(hash, ['1']);
  const old = read('#v=1&object=can&stiffness=700&stitched=1');
  assert.equal(old.settings.canWave, 700);
  assert.equal(old.settings.anchor, 'object');
  const state = {
    ...old,
    metric: 'shortening',
    settings: {
      ...old.settings,
      anchor: 'portal',
      hoop: 1.3,
      ends: 0.9,
      canWave: defaults.canWave,
    },
  };
  assert.deepEqual(read(experimentHash(state)), state);
  assert.throws(() => read('#v=1&object=sand&metric=shortening'));
});
