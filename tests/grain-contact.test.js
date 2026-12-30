import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contacts } from '../src/contact.js';
import { defaults } from '../src/settings.js';

function row(positions, cohesion = 0) {
  const x = Float64Array.from(positions),
    n = x.length;
  const blank = () => new Float64Array(n);
  const z = blank(),
    u = blank(),
    v = blank(),
    fx = blank(),
    fz = blank(),
    side = new Uint8Array(n);
  const apply = contacts({ ...defaults, object: 'sand', cohesion }, { x, z }, 1, 100, 2);
  return {
    x,
    fx,
    step(impulse = false) {
      fx.fill(0);
      fz.fill(0);
      return apply(u, v, fx, fz, side, impulse);
    },
  };
}

test('Grains translating together still detect new contacts after a small displacement', () => {
  const g = row([0, 1.008, 3, 4.02]);
  for (let i = 0; i < 32; i++) {
    for (let j = 0; j < g.x.length; j++) g.x[j] += 37;
    assert.equal(g.step(), 0);
  }
  g.x[1] -= 0.009;
  assert.equal(g.step(), 1);
  g.x[3] -= 0.025;
  assert.equal(g.step(), 2);
  assert.ok(g.fx[0] < 0 && g.fx[2] < 0);
  assert.equal(g.fx[0], -g.fx[1]);
  assert.equal(g.fx[2], -g.fx[3]);
  const sticky = row([0, 1.14], 30);
  for (let i = 0; i < 32; i++) assert.equal(sticky.step(), 1);
  assert.ok(sticky.fx[0] > 0);
});

test('Sequential impulses can close a second gap during the same pass', () => {
  const g = row([0, 0.75, 1.8]);
  for (let i = 0; i < 24; i++) assert.equal(g.step(), 1);
  assert.equal(g.step(true), 2);
  assert.ok(g.x[2] > 1.8);
});

test('Dense bins retain every pair once and packed indices cover the full grain limit', () => {
  const dense = row(Array.from({ length: 80 }, (_, i) => i / 100));
  assert.equal(dense.step(), (80 * 79) / 2);
  const sparse = row(Array.from({ length: 32000 }, (_, i) => 2 * i));
  sparse.x[31999] = sparse.x[31998] + 0.5;
  assert.equal(sparse.step(), 1);
  assert.equal(sparse.fx[31999], 50);
  assert.equal(sparse.fx[31998], -50);
});
