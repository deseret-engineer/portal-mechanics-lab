import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aperture } from '../src/portal.js';
import { geometry, airField, jetSpeed, plan } from '../src/geometry.js';
import { simulation } from '../src/engine.js';
import { particles } from '../src/particles.js';
import { contacts } from '../src/contact.js';
import { defaults } from '../src/settings.js';

function run(config) {
  const sim = simulation({ ...defaults, rule: 'B', resolution: 24, samples: 45, ...config });
  const frames = [];
  for (let f; (f = sim.sample());) frames.push(f);
  return frames;
}
function gateTest(startX, startZ, dx, dz, passed = false) {
  const p = { ...defaults, rule: 'B', opening: 100 };
  const x = [startX],
    z = [startZ],
    u = [dx],
    v = [dz],
    events = [];
  const gate = aperture(p, geometry(p), x, z, u, v, [passed]);
  gate.move(0, 1, 1, 1, 1, events);
  return { x: x[0], z: z[0], u: u[0], v: v[0], hits: gate.contacts, events };
}

test('Only a swept crossing through the visible segment transfers a particle', () => {
  const through = gateTest(37, -10, 0, 40);
  assert.equal(through.events.length, 1);
  assert.equal(through.events[0].time, 0.25);
  assert.equal(through.events[0].at, 37);
  for (const sign of [1, -1]) {
    const miss = gateTest(sign * 120, -20, 0, 40);
    assert.equal(miss.events.length, 0);
    assert.equal(miss.hits, 0);
    assert.ok(miss.z > 0);
    assert.equal(gateTest(sign * 120, 20, -sign * 100, -5).events.length, 0);
    const post = gateTest(sign * 104, -20, 0, 2000);
    assert.equal(post.events.length, 0);
    assert.equal(post.hits, 1);
    assert.ok(post.z < 0 && post.v === 0);
    const side = gateTest(0, 0.5, sign * 2000, 0, true);
    assert.equal(side.x, sign * 99);
    assert.equal(side.u, 0);
    assert.equal(side.hits, 1);
  }
});
test('A missed press stays on the source side and a missed floor hits solid ground', () => {
  for (const object of ['solid', 'tube', 'can', 'sand', 'sensor']) {
    const missed = run({ object, offset: 160, gravity: 0 }).at(-1);
    assert.equal(missed.total, 0, object);
    assert.equal(missed.rimHits, 0);
    assert.ok(missed.data[1] > 0);
  }
  const floor = run({ scene: 'floor', offset: 160, gravity: 0 }).at(-1);
  assert.equal(floor.total, 0);
  assert.ok(floor.rimHits > 0);
  for (let i = 1; i < floor.data.length; i += 4) assert.ok(floor.data[i] < 0);
});
test('An offset sand pile splits at a narrow mouth without phantom crossings', () => {
  const frames = run({ object: 'sand', opening: 55, offset: 20 });
  const last = frames.at(-1);
  assert.ok(last.fraction > 0 && last.fraction < 1 && last.rimHits > 0);
  for (const e of frames.flatMap((f) => f.events))
    assert.ok(Math.abs(e.at) + 100 / 24 <= 55 + 1e-8);
});
test('Self-contact repels separated parts of a folded body and conserves momentum', () => {
  for (const object of ['solid', 'tube', 'sensor', 'can', 'sand']) {
    const p = { ...defaults, object };
    const x = Float64Array.of(0, 1, 2),
      z = Float64Array.of(0, 0, 0);
    const u = Float64Array.of(0, 0, -1),
      v = z.slice(),
      fx = z.slice(),
      fz = z.slice();
    const collide = contacts(p, { x, z, row: [0, 0, 0], column: [0, 1, 2] }, 1, 100, 2);
    x[2] = 0.4;
    x[1] = 3;
    assert.equal(collide(u, v, fx, fz, [0, 0, 0]), 1);
    assert.ok(fx[0] < 0 && fx[2] > 0);
    assert.ok(Math.abs(fx[0] + fx[2]) < 1e-9);
    assert.equal(fx[1], 0);
  }
});
test('The open shell has a continuous wall, stiffer rims and self-contact in a crush', () => {
  const p = { ...defaults, object: 'can', resolution: 64 };
  const body = particles(p, p.size / p.resolution);
  assert.equal(body.from.length, body.x.length - 1);
  assert.ok(body.x.at(-1) - body.x[0] > 15);
  assert.ok(Math.max(...body.gauge) > Math.min(...body.gauge));
  const crush = { ...p, rule: 'B', scene: 'plate', stop: 85, angle: 0 };
  const thin = run({ ...crush, shell: 0.6 }).at(-1);
  const thick = run({ ...crush, shell: 2 }).at(-1);
  assert.ok(thin.hit && thin.peakPairs > 0 && thin.peak > 0.05);
  assert.ok(Math.abs(thin.width - thick.width) > 1);
});
test('Grain patterns repeat, and slope, spacing, friction, rebound and cohesion affect the pile', () => {
  const options = { object: 'sand', scene: 'plate', stop: 55, angle: 0 };
  const base = run(options);
  assert.deepEqual(base[0].data, run(options)[0].data);
  for (const [name, value] of Object.entries({
    seed: 51,
    slope: 47,
    packing: 125,
    friction: 0,
    bounce: 90,
    cohesion: 30,
  })) {
    const other = run({ ...options, [name]: value });
    assert.notDeepEqual(base.at(-1).data, other.at(-1).data, name);
  }
});
test('The lunar outflow pushes particles within the plume and fades to zero', () => {
  const p = { ...defaults, scene: 'moon', angle: 90 };
  const wind = airField(p, geometry(p)),
    x = [0, 0, 0, 500],
    z = [0, 140, 401, 0],
    u = [0, 0, 0, 0],
    v = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) wind(i, x, z, u, v, true, 0.25);
  assert.ok(v[0] > v[1] && v[1] > 0);
  assert.deepEqual(v.slice(2), [0, 0]);
  assert.equal(jetSpeed(p, 0), 125);
  // Compare in the plume. Farther out, a slower jet can brake a fast grain.
  const jet = run({ ...p, object: 'sand', rule: 'C' });
  const none = run({ ...p, object: 'sand', rule: 'C', jet: 0 });
  const cleared = jet.find((f) => f.fraction === 1);
  assert.ok(cleared.normal > none[cleared.frame].normal + 1);
  assert.equal(jet[0].normal, none[0].normal);
});
test('A 10 s flight keeps the transfer visible and shares sample times across rules', () => {
  const p = {
    ...defaults,
    rule: 'B',
    fit: false,
    duration: 10000,
    speed: 125,
    gravity: 0,
    resolution: 24,
  };
  const timing = plan(p);
  const a = plan({ ...p, rule: 'A' });
  assert.ok(timing.split > 0);
  const frames = run(p);
  for (const f of frames) {
    assert.equal(f.t, a.timeAt(f.frame));
    if (f.frame) assert.ok(f.t > frames[f.frame - 1].t);
  }
  assert.ok(frames.filter((f) => f.fraction > 0 && f.fraction < 1).length > 15);
  const last = frames.at(-1);
  assert.equal(last.t, 10000);
  assert.equal(last.total, 576);
  assert.ok(last.coast);
  assert.ok(Math.abs(last.normal - 125) < 1e-5);
  assert.ok(Math.abs(last.data[1] - (125 * last.t - p.gap - p.size / 48)) < 0.1);
  const uniform = plan({ ...p, focus: false });
  assert.equal(uniform.timeAt(76), 5000);
});
test('Fast flight agrees with stepwise integration on a gravity-free launch', () => {
  const p = { scene: 'floor', gravity: 0, fit: false, duration: 25 };
  const fast = run(p),
    continuous = run({ ...p, fast: false });
  assert.ok(fast.at(-1).coast && !continuous.at(-1).coast);
  assert.equal(fast.at(-1).total, continuous.at(-1).total);
  for (let i = 0; i < fast.length; i++) {
    const f = fast[i],
      s = continuous[i];
    assert.ok(Math.abs(f.speed - s.speed) < 1e-6);
    for (let j = 0; j < f.data.length; j++) assert.ok(Math.abs(f.data[j] - s.data[j]) < 0.001);
  }
});
