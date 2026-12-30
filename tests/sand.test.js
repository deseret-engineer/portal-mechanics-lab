import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults, sandShapes, validate } from '../src/settings.js';
import { sandLayout } from '../src/sand.js';
import { particles } from '../src/particles.js';
import { plan } from '../src/geometry.js';

const sand = { ...defaults, object: 'sand' };

function grains(p) {
  const { across, count } = sandLayout(p);
  const body = particles(p, p.size / across);
  assert.equal(body.x.length, count);
  assert.equal(body.z.length, count);
  assert.equal(body.from.length, 0);
  return body;
}

test('The original pile follows the grid until a separate density is chosen', () => {
  assert.deepEqual(sandLayout(sand), { across: 80, count: 1230 });
  const coarse = { ...sand, resolution: 24 };
  assert.deepEqual(sandLayout(coarse), { across: 24, count: 113 });
  assert.deepEqual(grains({ ...sand, grainsAcross: 24 }), grains(coarse));
  const dense = { ...coarse, grainsAcross: 300 };
  assert.deepEqual(sandLayout(dense), { across: 300, count: 17214 });
  assert.equal(plan(dense).h, dense.size / 300);
  assert.equal(plan({ ...dense, object: 'solid' }).h, dense.size / 24);
});

test('Sand validation accepts known shapes and either a grid fallback or custom density', () => {
  for (const sandShape of Object.keys(sandShapes))
    for (const grainsAcross of [0, 12, 80, 300]) {
      const p = { ...sand, sandShape, grainsAcross };
      assert.deepEqual(validate(p), p);
    }
  for (const grainsAcross of [1, 11, 15.5, 301, -1, NaN, '30'])
    assert.throws(() => validate({ ...sand, grainsAcross }), /grainsAcross/);
  for (const sandShape of ['cone', 'constructor', '__proto__', null])
    assert.throws(() => validate({ ...sand, sandShape }), /sandShape/);
});

test('Each seed produces reproducible nonoverlapping shapes resting on the support', () => {
  for (const sandShape of Object.keys(sandShapes))
    for (const packing of [100, 101, 135]) {
      const p = { ...sand, sandShape, packing, grainsAcross: 28 };
      const { x, z } = grains(p),
        h = p.size / p.grainsAcross;
      const copy = grains({ ...p, rule: 'B' });
      assert.deepEqual(x, copy.x);
      assert.deepEqual(z, copy.z);
      if (packing > 100) assert.notDeepEqual(x, grains({ ...p, seed: p.seed + 1 }).x);
      const base = -p.gap - p.size;
      assert.ok(Math.abs(Math.min(...z) - base - h * 0.5) < 1e-8);
      let center = Infinity,
        maxR = 0;
      for (let i = 0; i < x.length; i++) {
        assert.ok(Math.abs(x[i]) + h * 0.5 <= p.size * 0.5 + 1e-8);
        assert.ok(z[i] + h * 0.5 <= -p.gap + 1e-8);
        const r = Math.hypot(x[i], z[i] - base - p.size * 0.5);
        center = Math.min(center, r);
        maxR = Math.max(maxR, r);
        for (let j = 0; j < i; j++)
          assert.ok(
            (x[i] - x[j]) ** 2 + (z[i] - z[j]) ** 2 >= h * h - 1e-8,
            sandShape + ' grains overlap',
          );
      }
      if (sandShape === 'disk' || sandShape === 'ring')
        assert.ok(maxR + h * 0.5 <= p.size * 0.5 + 1e-8);
      if (sandShape === 'disk') assert.ok(center < h);
      if (sandShape === 'ring') assert.ok(center - h * 0.5 >= p.size * 0.275 - 1e-8);
      if (sandShape === 'pile') assert.ok(Math.max(...z) < base + p.size * 0.5);
      if (sandShape === 'box') assert.ok(maxR > p.size * 0.55);
    }
});

test('Dense sand layouts retain the full shape while respecting the frame cache limit', () => {
  for (const sandShape of Object.keys(sandShapes))
    for (const samples of [180, 181, 300]) {
      const p = { ...sand, sandShape, samples, grainsAcross: 300, slope: 60, packing: 100 };
      const { count, across } = sandLayout(p);
      assert.ok(count <= (samples > 180 ? 24000 : 32000));
      assert.ok(count > 22000 && across < 300);
      assert.equal(plan(p).h, p.size / across);
      const { x, z } = grains(p);
      assert.ok(Math.max(...x) - Math.min(...x) > p.size * 0.96);
      assert.ok(Math.max(...z) - Math.min(...z) > p.size * 0.84);
    }
});
