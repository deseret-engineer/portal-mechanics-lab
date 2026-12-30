import test from 'node:test';
import assert from 'node:assert/strict';
import { simulation } from '../src/engine.js';
import { defaults } from '../src/settings.js';

test('accelerated and scalar integration agree through crossings, contact and deformation', () => {
  for (const options of [
    {},
    { scene: 'moon', angle: 90 },
    { scene: 'moon', rule: 'B', slide: 22, opening: 95 },
    { object: 'tube', scene: 'floor', angle: 35 },
    { scene: 'chase', chaseSpeed: 180, gateSpeed: 90, angle: 45, rule: 'A', slide: 3 },
    { object: 'tube', scene: 'press', rule: 'A', offset: 38, opening: 75 },
    { scene: 'plate', angle: 0, rule: 'C', stop: 70 },
    { object: 'sand', scene: 'plate', rule: 'B', sandShape: 'ring', grainsAcross: 33 },
    { object: 'sand', scene: 'moon', cohesion: 12, angle: 90 },
    { object: 'sand', scene: 'floor', rule: 'A', opening: 55 },
  ]) {
    const p = { ...defaults, resolution: 20, samples: 45, ...options };
    const a = simulation(p),
      b = simulation(p, false);
    assert.ok(a.accelerated);
    assert.equal(b.accelerated, false);
    for (let i = 0; i < p.samples; i++) {
      const f = a.sample(),
        g = b.sample();
      const where = JSON.stringify(options) + ' frame ' + i;
      assert.ok(Buffer.from(f.data.buffer).equals(Buffer.from(g.data.buffer)), where);
      delete f.data;
      delete g.data;
      assert.deepEqual(f, g, where);
    }
  }
});

for (const scene of ['floor', 'moon']) {
  test(scene + ' first crossing satisfies the unloaded motion at every sample rate', () => {
    for (const samples of [40, 153, 300]) {
      const p = { ...defaults, scene, samples, angle: scene === 'moon' ? 90 : 35 };
      const run = simulation(p);
      let f;
      while ((f = run.sample()) && !f.events.length) {}
      assert.ok(f);
      const { time: t, normalIn } = f.events[0];
      const a = p.gravity * 0.001,
        terminal = p.speed - a / p.air;
      const d =
        scene === 'floor'
          ? t * (p.speed + 0.5 * a * t)
          : terminal * (t + Math.expm1(-p.air * t) / p.air);
      const v = scene === 'floor' ? p.speed + a * t : -terminal * Math.expm1(-p.air * t);
      assert.ok(Math.abs(d - p.gap - p.size / (2 * p.resolution)) < 1e-9);
      assert.ok(Math.abs(v - normalIn) < 1e-9);
    }
  });
}
test('unforced Object passage is exact for every site, including the last row', () => {
  const p = {
    ...defaults,
    scene: 'floor',
    rule: 'B',
    samples: 45,
    resolution: 19,
    gravity: 0,
    speed: 173,
  };
  const run = simulation(p);
  let count = 0;
  for (let f; (f = run.sample());) {
    for (const e of f.events) {
      const depth = p.gap + ((Math.floor(e.i / p.resolution) + 0.5) * p.size) / p.resolution;
      assert.ok(Math.abs(e.time - depth / p.speed) < 1e-12);
      assert.equal(e.normalIn, p.speed);
      assert.equal(e.normalOut, p.speed);
      count++;
    }
    assert.equal(f.peak, 0);
  }
  assert.equal(count, run.n);
});

test('when WebAssembly is unavailable the scalar path still completes a run', () => {
  const original = globalThis.WebAssembly;
  try {
    globalThis.WebAssembly = undefined;
    const p = { ...defaults, resolution: 16, samples: 40, rule: 'B' };
    const run = simulation(p);
    assert.equal(run.accelerated, false);
    let last;
    for (let f; (f = run.sample());) last = f;
    assert.equal(last.frame, p.samples - 1);
    assert.equal(last.total, run.n);
  } finally {
    globalThis.WebAssembly = original;
  }
});
