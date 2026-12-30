import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaults } from '../src/settings.js';
import { plan } from '../src/geometry.js';
import { gifTimeline } from '../src/export.js';
import { gifEncoder, gifPalette } from '../src/gif.js';
import { cycleMs, frameAt, positionAt, speedText, parseSpeed, validRate } from '../src/playback.js';

test('displayed speed excludes the end hold and follows the selected loop', () => {
  const p = { ...defaults, fit: false, duration: 1000, loop: 5, hold: 20, focus: false };
  const time = plan(p);
  assert.equal(speedText(p, time, '1', 0), '0.25');
  assert.equal(speedText(p, time, '.5', 0), '0.125');
  assert.equal(speedText(p, time, 'realtime', 0), '1');
  assert.equal(cycleMs(p, time, 'realtime'), 1250);
});
test('real-time seeking inverts the focused clock before and after the transition', () => {
  const p = { ...defaults, fit: false, duration: 7500, focus: true };
  const time = plan(p);
  assert.ok(time.split > 0);
  assert.notEqual(speedText(p, time, '1', 0), speedText(p, time, '1', time.split));
  for (let i = 0; i < time.frames; i++)
    for (const rate of ['1', '.25', 'realtime']) {
      assert.equal(frameAt(time, rate, positionAt(time, rate, i)), i);
    }
  const mid = frameAt(time, 'realtime', 0.5);
  assert.ok(Math.abs(time.timeAt(mid) - 3750) < 60);
  assert.equal(frameAt(time, '1', 0.5), 76);
});
test('GIF playback preserves endpoints, tick totals and minimum delays', () => {
  for (const loop of [0.5, 4.6, 600])
    for (const hold of [0, 5, 90])
      for (const rate of ['.1', '1', '4', 'realtime']) {
        const p = { ...defaults, loop, hold };
        const time = plan(p);
        const frames = gifTimeline(p, time, rate);
        assert.equal(frames[0].index, 0);
        assert.equal(frames.at(-1).index, p.samples - 1);
        assert.ok(
          frames.every(({ delay, index }, i) => delay >= 2 && (!i || index > frames[i - 1].index)),
        );
        assert.equal(
          frames.reduce((n, f) => n + f.delay, 0),
          Math.max(4, Math.round(cycleMs(p, time, rate) / 10)),
        );
      }
});
test('GIF splits long delays across transparent continuation images without overflow', async () => {
  const rgba = Uint8ClampedArray.of(255, 0, 0, 255);
  const colors = gifPalette();
  colors.sample(rgba);
  const gif = gifEncoder(1, 1, false, colors.finish());
  gif.add(rgba, 65536);
  const file = Buffer.from(await gif.finish().arrayBuffer());
  assert.equal(file.toString('ascii', 0, 6), 'GIF89a');
  assert.equal(file.at(-1), 59);
  assert.equal(file.includes('NETSCAPE2.0'), false);
  const delays = [];
  for (let i = 781; i < file.length - 1;) {
    assert.equal(file[i + 1], 249);
    delays.push(file.readUInt16LE(i + 4));
    i += 19;
    while (file[i]) i += 1 + file[i];
    i++;
  }
  assert.deepEqual(delays, [32768, 32768]);
});

test('the default press plays at a true 0.001× and typed speeds use physical time', () => {
  const time = plan(defaults);
  assert.equal(speedText(defaults, time, '1', 0), '0.001');
  assert.equal(cycleMs(defaults, time, '1'), 4800);
  assert.equal(
    gifTimeline(defaults, time, '1').reduce((n, f) => n + f.delay, 0),
    480,
  );
  for (const input of ['.0025', '0.00250x', '0.0025 ×', '2.5e-3']) {
    const rate = parseSpeed(input);
    assert.equal(rate, '0.0025x');
    assert.equal(cycleMs(defaults, time, rate), 1920);
    assert.equal(speedText(defaults, time, rate, 0), '0.0025');
  }
  assert.equal(parseSpeed('1'), 'realtime');
  assert.equal(parseSpeed('2'), '2x');
  assert.notEqual(cycleMs(defaults, time, '2x'), cycleMs(defaults, time, '2'));
  for (const bad of ['', '-1', '0', '1.2.3', 'NaN', '0x20', '1e999', '2x×'])
    assert.equal(parseSpeed(bad), null);
  for (const bad of [NaN, null, 0, {}, [], '0x', '-1x', '00.25x', '1e999x'])
    assert.equal(validRate(bad), false);
});
