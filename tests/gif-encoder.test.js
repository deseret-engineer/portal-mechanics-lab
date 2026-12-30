import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gifEncoder } from '../src/gif.js';

test('sparse GIF updates match the pixel-by-pixel LZW stream byte for byte', async () => {
  // The reference used the original per-pixel encoder and this fixed palette.
  const w = 389,
    h = 241;
  const table = Uint8Array.from({ length: 768 }, (_, i) => Math.floor(i / 3));
  const lookup = Uint8Array.from({ length: 32768 }, (_, i) => i % 255);
  const gif = gifEncoder(w, h, true, { table, lookup });
  const rgba = new Uint8ClampedArray(4 * w * h);
  let seed = 123;
  function change(x, y) {
    const i = 4 * (w * y + x);
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    rgba[i] = seed >>> 24;
    rgba[i + 1] = (seed >>> 16) & 255;
    rgba[i + 2] = (seed >>> 8) & 255;
    rgba[i + 3] = 255;
  }
  // Force dictionary resets, then introduce long transparent runs that
  // continue across rows of a cropped rectangle with uneven margins.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) change(x, y);
  gif.add(rgba, 3);
  change(21, 7);
  change(w - 11, h - 2);
  gif.add(rgba, 70001);
  gif.add(rgba, 4);
  for (let y = 5; y < h - 7; y += 2)
    for (let x = 14; x < w - 3; x += 3) change(x, y);
  gif.add(rgba, 7);
  const bytes = new Uint8Array(await gif.finish().arrayBuffer());
  assert.equal(
    createHash('sha256').update(bytes).digest('hex'),
    '690a07cc710a99def63280808039e9e1eb90d2a54c72476d57a4b2772119b6fb',
  );
});
