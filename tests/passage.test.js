import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defaults } from '../src/settings.js';
import { simulation } from '../src/engine.js';
import { stitchedCamera } from '../src/stitched.js';

const lunar = { scene: 'moon', angle: 90, rule: 'A' };
function execute(options, inspect) {
  const p = { ...defaults, ...options };
  const run = simulation(p);
  const ids = new Set();
  let last;
  for (let f; (f = run.sample());) {
    for (const e of f.events) {
      assert.ok(!ids.has(e.i));
      ids.add(e.i);
      assert.ok(Math.abs(e.at) <= (p.size * p.opening) / 200 + 1e-6);
      if (p.rule === 'A') {
        assert.ok(Math.abs(Math.hypot(...e.after) - Math.hypot(...e.before)) < 1e-7);
        if (p.scene === 'moon' && p.angle === 90) {
          // These openings are aligned, so even the direction in the Earth frame is unchanged.
          assert.ok(Math.abs(e.after[0] - e.before[0]) < 1e-7);
          assert.ok(Math.abs(e.after[1] - e.before[1]) < 1e-7);
        }
      }
    }
    if (inspect) inspect(f, p);
    last = f;
  }
  assert.equal(ids.size, last.total);
  return last;
}

test('Moon A releases the actual 80×80 corner and keeps Earth-frame crossing velocities', () => {
  // Previously particle 80 and eight neighbors were still pinned at the end.
  const f = execute(lunar);
  assert.equal(f.total, 6400);
  assert.ok(f.rimHits > 0, 'The test must actually exercise the rim');
  assert.ok(f.normal > 0 && f.tangent < 0);
  for (let j = 1; j < f.data.length; j += 4)
    assert.ok(f.data[j] > 20, 'tail still against the lunar ground');
});

test('Oblique motion and a hollow square clear the lunar rim at other resolutions', () => {
  for (const options of [
    { resolution: 32 },
    { resolution: 40, steps: 0.13 },
    { resolution: 32, speed: 80 },
    { object: 'tube', resolution: 48 },
  ]) {
    const f = execute({ ...lunar, ...options });
    assert.equal(f.fraction, 1);
    assert.ok(f.normal > 0);
  }
});

test('Moving press A has real exit contact without leaking grains through the backing', () => {
  for (const options of [
    {},
    { resolution: 30, fast: false },
    { resolution: 34, angle: 0 },
    { resolution: 44, angle: 90, slide: 100 },
  ]) {
    const f = execute({ object: 'sand', rule: 'A', ...options }, (f) => {
      for (let j = 0; j < f.data.length; j += 4)
        if (f.data[j + 3]) assert.ok(f.data[j + 1] >= -1e-5, 'escaped through blue');
    });
    assert.ok(f.faceHits > 0);
    assert.equal(f.fraction, 1);
  }
  const floor = execute({ object: 'sand', scene: 'floor', resolution: 24 });
  assert.equal(floor.faceHits, 0);
  assert.ok(floor.normal > 0, 'falling grains should emerge in front of the open exit');
});

test('Moon air loads the housing before transfer and the complete stick clears independently', () => {
  for (const cells of [3, 8, 12]) {
    let peakBefore = 0,
      partial = 0;
    const f = execute({ ...lunar, object: 'sensor', cells }, (f) => {
      if (!f.total) peakBefore = Math.max(peakBefore, ...f.readings.map(Math.abs));
      if (f.fraction > 0 && f.fraction < 1) partial++;
      assert.ok(f.readings.every(Number.isFinite));
      for (let j = 0; j < f.data.length; j += 4) if (f.data[j + 3]) assert.ok(f.data[j + 1] >= 0);
    });
    assert.ok(peakBefore > 1000);
    assert.ok(partial > 12);
    assert.equal(f.total, cells * 29 + 1);
    assert.ok(f.data[1] > 0);
  }
});

test('The stitched camera uses one transform for both sides, without clipping the body', () => {
  for (const object of ['solid', 'tube', 'can', 'sand', 'sensor']) {
    let partial = 0;
    execute({ object, scene: 'floor', rule: 'B', resolution: 17, samples: 40 }, (f, p) => {
      if (f.fraction > 0 && f.fraction < 1) partial++;
      const view = stitchedCamera(p, f, 290, 220);
      const [x, y] = view.source(0, 0);
      assert.equal(x, view.ox);
      assert.equal(y, view.oy);
      for (let j = 0; j < f.data.length; j += 4) {
        const [px, py] = view.source(f.data[j], f.data[j + 1]);
        assert.ok(px >= 0 && px <= 290 && py > 0 && py < 220);
        assert.ok(Math.abs((y - py) / view.k - f.data[j + 1]) < 1e-6);
      }
    });
    assert.ok(partial > 0);
  }
});

test('Uniform air approach solves drag and gravity up to the first contact', () => {
  const p = { ...defaults, ...lunar, resolution: 24, fit: false, duration: 0.8 };
  const f = execute(p);
  const terminal = p.speed - (0.001 * p.gravity) / p.air;
  const expected =
    -(p.gap + p.size / (2 * p.resolution)) + terminal * (f.t + Math.expm1(-p.air * f.t) / p.air);
  assert.equal(f.total, 0);
  assert.ok(Math.abs(f.data[1] - expected) < 1e-5);
});

test('Stitched anchors keep the selected reference centered through off-axis motion', () => {
  const w = 481,
    h = 295;
  const p = { ...defaults, stitched: true };
  const frames = [
    [-80, -195, 120, -10],
    [-40, -60, 170, 110],
    [4500, 2100, 4600, 2300],
  ].map(([x1, z1, x2, z2]) => ({
    spacing: 1,
    data: new Float32Array([x1, z1, 0, 0, x2, z2, 0, 1]),
  }));
  for (const frame of frames) {
    const { data: d } = frame;
    const body = stitchedCamera(p, frame, w, h);
    const portal = stitchedCamera({ ...p, anchor: 'portal' }, frame, w, h);
    assert.deepEqual(body.source((d[0] + d[4]) / 2, (d[1] + d[5]) / 2), [w / 2, h / 2]);
    assert.deepEqual(portal.source(0, 0), [w / 2, h / 2]);
    for (const camera of [body, portal]) {
      for (let i = 0; i < d.length; i += 4) {
        const [x, y] = camera.source(d[i], d[i + 1]);
        assert.ok(x > 0 && x < w && y > 0 && y < h);
      }
    }
  }
  const shared = stitchedCamera({ ...p, anchor: 'portal' }, frames[0], w, h, frames);
  const scales = frames.map((f) => stitchedCamera({ ...p, anchor: 'portal' }, f, w, h).k);
  assert.equal(scales[0], scales[1]);
  assert.equal(shared.k, Math.min(...scales));
});
