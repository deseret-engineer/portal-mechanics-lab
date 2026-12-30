import { sensorSpec } from '../src/sensor.js';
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
  const still = run({ object: 'sensor', scene: 'press', rule: 'B', gravity: 0 });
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

test('The Earth and lunar frames are related by a vector velocity, with independent air speed', () => {
  const p = { ...defaults, scene: 'moon', angle: 90, rule: 'B' };
  const a = geometry(p);
  close(a.relativeSpeed, 552.3);
  close(geometry({ ...p, speed: 1800 }).relativeSpeed, a.relativeSpeed);
  close(geometry({ ...p, orbitalMotion: false }).relativeSpeed, 0);
  close(geometry({ ...p, orbitalMotion: false, slide: -34 }).relativeSpeed, 34);
  const forward = a.outgoing(...a.cross(0, 125));
  close(forward[0], 552.3);
  close(forward[1], 125);
  const c = geometry({ ...p, rule: 'C' });
  close(Math.hypot(...c.outgoing(...c.cross(0, 125))), 552.3);
  const world = geometry({ ...p, rule: 'A' });
  const [u, v] = world.cross(0, 125);
  close(u, -552.3);
  close(v, 125);
  const tilted = geometry({ ...p, bearing: 90, slide: 20, angle: 0 });
  close(tilted.blueX, -465.1);
  close(tilted.blueY, 997.4);
  const [x, y] = tilted.labPosition(20, 40, 2);
  const [lx, ly] = tilted.destination(20, 40, 2);
  close(x - lx, 2 * tilted.driftX);
  close(y - ly, 2 * tilted.driftY);
});
test('Each individual sensor part exits at the lunar portal velocity in C, prior to bond forces', () => {
  const frames = run({ scene: 'moon', object: 'sensor', rule: 'C', angle: 90, moonG: 0 });
  const events = frames.flatMap((f) => f.events);
  assert.equal(events.length, 233);
  for (const e of events) {
    close(e.after[0], 552.3);
    close(e.after[1], 0);
  }
  const f = frames.at(-1);
  close(f.speed, Math.hypot(f.tangent + 552.3, f.normal));
});
test('All 233 nodes cross independently, including both springs and the proof mass of each cell', () => {
  for (const scene of Object.keys(setups))
    for (const rule of Object.keys(rules)) {
      const p = {
        ...defaults,
        object: 'sensor',
        scene,
        rule,
        samples: 153,
        angle: scene === 'moon' ? 90 : 45,
      };
      const frames = run(p),
        spec = sensorSpec(p);
      let prev = 0,
        partial = 0;
      for (const f of frames) {
        assert.ok(f.fraction >= prev && f.fraction <= 1);
        assert.ok(f.readings.every(Number.isFinite));
        if (f.fraction > 0 && f.fraction < 1) partial++;
        prev = f.fraction;
      }
      assert.ok(partial >= 15);
      assert.equal(prev, 1);
      const events = frames.flatMap((f) => f.events);
      assert.equal(events.length, spec.n);
      const times = new Map(events.map((e) => [e.i, e.time]));
      assert.equal(times.size, spec.n);
      for (let j = 0; j < p.cells; j++) {
        const { inner } = spec.cell(j);
        const passage = Array.from({ length: 13 }, (_, k) => times.get(inner + k));
        assert.ok(new Set(passage).size > 5);
        if (rule === 'B' && scene === 'press')
          assert.ok(passage.every((t, i) => i === 0 || t < passage[i - 1]));
      }
      if (scene === 'press') close(events[0].time, p.gap / p.speed, 0.0001);
    }
});
test('Axial response distinguishes supported weight, free flight and a shock traveling along the stick', () => {
  const supported = run({
    scene: 'press',
    object: 'sensor',
    speed: 1,
    fit: false,
    duration: 12,
  }).at(-1);
  for (const reading of supported.readings) close(reading / 9.80665, 1, 0.05);
  const free = run({ scene: 'floor', object: 'sensor', fit: false, duration: 0.4 });
  for (const reading of free.at(-1).readings) close(reading, 0, 0.0001);
  const impact = run({ object: 'sensor', scene: 'floor', rule: 'C', samples: 153 });
  const front = impact.find((f) => f.readings[0] > 100 || f.readings[0] < -100);
  assert.ok(front.fraction < 0.3 && Math.abs(front.readings[0]) > Math.abs(front.readings[7]));
  for (let i = 0; i < 8; i++)
    for (let j = 1; j < impact.length; j++) {
      assert.ok(impact[j].peaks[i] >= Math.abs(impact[j].readings[i]));
      assert.ok(impact[j].peaks[i] >= impact[j - 1].peaks[i]);
    }
});
test('A/B/C fit together at every frame of the floor tube comparison', () => {
  const p = { ...defaults, scene: 'floor', object: 'tube', angle: 35 };
  const runs = Object.keys(rules).map((rule) => run({ ...p, rule }));
  for (let i = 0; i < p.samples; i++) {
    const frames = runs.map((list) => list[i]);
    for (const [w, h] of [
      [765, 475],
      [372, 510],
    ]) {
      const v = layout(p, w, h, true, frames);
      for (const f of frames) {
        for (let j = 0; j < f.data.length; j += 4) {
          const right = f.data[j + 3];
          const [x, y] = (right ? v.dest : v.source)(f.data[j], f.data[j + 1], f.t);
          const b = right ? v.exitBox : v.sourceBox;
          assert.ok(
            x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
            'frame ' + i + ' at ' + [x, y],
          );
        }
      }
    }
  }
});
