import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, validate, bodies, setups, rules } from '../src/settings.js';
import { simulation } from '../src/engine.js';
import { geometry } from '../src/geometry.js';
import { layout } from '../src/drawing.js';

function close(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) <= tol, a + ' differs from ' + b);
}
function run(options) {
  const sim = simulation({ ...defaults, resolution: 24, samples: 48, ...options });
  const frames = [];
  for (let f = sim.sample(); f; f = sim.sample()) frames.push(f);
  return frames;
}

test('The press moves down. The uncontacted square rests on the platform, top row first.', () => {
  for (const [w, h] of [
    [980, 460],
    [370, 298],
  ]) {
    const view = layout(defaults, w, h),
      sim = simulation(defaults);
    const radius = (sim.timing.h * view.k) / 2;
    let firstTop,
      previousPlane = 0;
    for (let frame = 0; frame < 18; frame++) {
      const { t, data, total } = sim.sample();
      assert.equal(total, 0);
      const plane = view.source(0, 0, t)[1];
      const top = view.source(data[0], data[1], t)[1];
      const bottom = view.source(data.at(-4), data.at(-3), t)[1];
      firstTop ??= top;
      assert.ok(plane > previousPlane && plane < top && top < bottom);
      close(top, firstTop, 0.01);
      close(bottom + radius, h * 0.816, 0.01);
      previousPlane = plane;
    }
    const event = sim.sample().events[0];
    assert.ok(event.i < 80);
    close(event.time, (defaults.gap + sim.timing.h / 2) / defaults.speed, 0.002);
  }
});
test('A preserves a vector in the room even with a moving entrance and sliding exit', () => {
  for (const scene of Object.keys(setups))
    for (const angle of [0, 45, 90]) {
      const a = geometry({ ...defaults, scene, angle, slide: 40 });
      for (const v of [
        [0, a.sweep],
        [20, 60],
        [-3, 210],
      ]) {
        const out = a.outgoing(...a.cross(...v)),
          original = a.incoming(...v);
        close(out[0], original[0]);
        close(out[1], original[1]);
      }
    }
});
test('B rotates pairwise velocity differences without changing their length', () => {
  const a = geometry({ ...defaults, rule: 'B', slide: -75 });
  const [x, y] = a.outgoing(...a.cross(13, 125));
  const [x2, y2] = a.outgoing(...a.cross(8, 137));
  close(Math.hypot(x2 - x, y2 - y), 13);
  close(Math.hypot(...a.outgoing(...a.cross(0, 125))), Math.hypot(75, 125));
});
test('C matches the moving blue plane exactly', () => {
  const a = geometry({ ...defaults, rule: 'C', slide: 30 });
  assert.deepEqual(a.cross(80, 200), [0, 0]);
  close(Math.hypot(...a.outgoing(...a.cross(80, 200))), 30);
});
test('Default solid has 6400 particles. B keeps shape at high speed.', () => {
  const f = run({ resolution: 80, rule: 'B', speed: 2000, gravity: 0 }).at(-1);
  assert.equal(f.total, 6400);
  close(f.speed, 2000, 0.001);
  close(f.width, 200, 0.001);
  close(f.peak, 0);
});
test('A conserves the incoming downward speed instead of resetting it', () => {
  const f = run({ scene: 'floor', rule: 'A', gravity: 0 }).flatMap((f) => f.events);
  assert.ok(f.length > 0);
  close(f[0].after[1], -125);
  for (const e of f) {
    close(e.before[0], e.after[0]);
    close(e.before[1], e.after[1]);
  }
});
test('Can hits the plate and deforms. Sensor rings after a stop.', () => {
  const can = run({ object: 'can', scene: 'plate', rule: 'B', resolution: 64, angle: 0 });
  assert.ok(can.at(-1).hit && can.at(-1).peak > 0.01);
  const sensor = run({ object: 'sensor', scene: 'floor', rule: 'C', gravity: 0 });
  assert.ok(sensor.some((f) => f.offset > 1) && sensor.some((f) => f.offset < -1));
  const still = run({ object: 'sensor', scene: 'press', rule: 'A', gravity: 0 });
  assert.ok(still.every((f) => Math.abs(f.offset) < 1e-6));
});
test('The Moon air stream lifts grains without a press', () => {
  const settings = { object: 'sand', scene: 'moon', rule: 'B', angle: 90 };
  assert.ok(run(settings).at(-1).total > 0);
  assert.equal(run({ ...settings, speed: 1, fit: false, duration: 1 }).at(-1).total, 0);
});
test('5 objects × 4 scenarios × 3 rules: finite motion and no double crossing', () => {
  for (const object of Object.keys(bodies))
    for (const scene of Object.keys(setups))
      for (const rule of Object.keys(rules)) {
        const frames = run({ object, scene, rule, slide: 15 });
        const seen = new Set();
        for (const f of frames) {
          assert.ok(f.data.every(Number.isFinite));
          for (const e of f.events) {
            assert.ok(!seen.has(e.i));
            seen.add(e.i);
          }
          assert.equal(f.total, seen.size);
        }
        assert.ok(seen.size > 0, [object, scene, rule].join(' '));
      }
});
test('Settings validate types, numeric bounds, names and colors', () => {
  assert.deepEqual(validate(defaults), defaults);
  for (const invalid of [
    { speed: 0 },
    { object: '__proto__' },
    { cool: 'url(x)' },
    { resolution: 8.1 },
    { duration: NaN },
    { arrows: 'no' },
  ])
    assert.throws(() => validate({ ...defaults, ...invalid }));
});
