import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  const page = await browser.newPage({ viewport: { width: 1340, height: 1000 } });
  const entry = process.argv[2] || new URL('../index.html', import.meta.url).href;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ready = () =>
    page.waitForFunction(
      () =>
        document.getElementById('progress').hidden &&
        +document.getElementById('scene').dataset.frame >= 0,
    );
  const visit = async (hash) => {
    await page.goto(entry + hash);
    await page.waitForFunction(
      (h) =>
        document.querySelector('#timeline').value ===
        (new URLSearchParams(h.slice(1)).get('frame') || '0'),
      hash,
    );
    await ready();
  };
  let downloads = 0;
  page.on('download', () => downloads++);
  async function downloadGif() {
    const before = await page.inputValue('#timeline');
    const count = downloads;
    await page.click('#exportGif');
    const resultImage = page.locator('#gifResult');
    await resultImage.waitFor({ state: 'visible', timeout: 60000 });
    const details = await resultImage.evaluate(async (image) => {
      await image.decode();
      const response = await fetch(image.src);
      return [
        image.tagName,
        response.headers.get('content-type'),
        image.src === document.querySelector('#gifSave').href,
        image.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })),
      ];
    });
    assert.deepEqual(details, ['IMG', 'image/gif', true, true]);
    assert.equal(downloads, count, 'preview must not trigger a download');
    const promise = page.waitForEvent('download');
    await page.click('#gifSave');
    const file = await promise;
    await page.keyboard.press('Escape');
    await page.locator('#gifDialog').waitFor({ state: 'hidden' });
    assert.equal(await resultImage.getAttribute('src'), null);
    const bytes = await readFile(await file.path());
    assert.equal(bytes.toString('ascii', 0, 6), 'GIF89a');
    assert.equal(bytes.at(-1), 59);
    assert.equal(await page.inputValue('#timeline'), before);
    assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
    const animation = await page.evaluate(async (encoded) => {
      const decoder = new ImageDecoder({
        type: 'image/gif',
        data: Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
      });
      await decoder.tracks.ready;
      const { frameCount } = decoder.tracks.selectedTrack;
      const canvas = document.createElement('canvas');
      const c = canvas.getContext('2d', { willReadFrequently: true });
      let duration = 0,
        hold = 0;
      const bands = [];
      for (let frameIndex = 0; frameIndex < frameCount; frameIndex++) {
        const { image } = await decoder.decode({ frameIndex });
        hold = image.duration / 1000;
        duration += hold;
        if (frameIndex === Math.floor(frameCount / 2)) {
          canvas.width = image.displayWidth;
          canvas.height = image.displayHeight;
          c.drawImage(image, 0, 0);
          const d = c.getImageData(0, 0, canvas.width, canvas.height).data;
          // At desktop width the footer should match the title bar, with ink only on the right.
          const { width, height } = canvas;
          let rightmost = 0;
          for (let y = height - 30; y < height - 4; y++) {
            for (let x = 0; x < width; x++) {
              const i = 4 * (y * width + x);
              if (Math.abs(d[i] - d[0]) < 30) continue;
              if (x < width / 2) throw Error('Unexpected color or text in the left footer');
              rightmost = Math.max(rightmost, x);
            }
          }
          if (rightmost < width - 20) throw Error('Missing right-aligned GIF footer');
          // Count orange and blue pixels above and below the stitched title.
          for (const [lo, hi] of [
            [0, 0.61],
            [0.68, 1],
          ]) {
            let orange = 0,
              blue = 0;
            for (
              let i = Math.ceil(lo * canvas.height) * canvas.width * 4;
              i < hi * d.length;
              i += 4
            ) {
              const r = d[i],
                g = d[i + 1],
                b = d[i + 2];
              if (r > 220 && g > 80 && g < 180 && b < 100) orange++;
              if (r < 105 && b > 195 && g < 155) blue++;
            }
            bands.push([orange, blue]);
          }
        }
        image.close();
      }
      decoder.close();
      return { duration, hold, frameCount, bands, w: canvas.width, h: canvas.height };
    }, bytes.toString('base64'));
    const result = {
      ...animation,
      repeat: bytes.includes('NETSCAPE2.0'),
      name: file.suggestedFilename(),
    };
    console.log(result);
    return result;
  }
  await page.goto(entry);
  await ready();
  assert.equal(await page.getAttribute('#compare', 'aria-pressed'), 'true');
  assert.equal(await page.getAttribute('#rate', 'type'), 'text');
  assert.equal(await page.inputValue('#rate'), '0.001');
  assert.equal(await page.inputValue('#basic-loop'), '4.8');
  assert.equal(
    await page.getAttribute('meta[name="twitter:card"]', 'content'),
    'summary_large_image',
  );
  assert.equal(
    await page.getAttribute('meta[property="og:image"]', 'content'),
    await page.getAttribute('meta[name="twitter:image"]', 'content'),
  );
  assert.equal(
    await page.getAttribute('meta[property="og:image"]', 'content'),
    'https://deseret-engineer.github.io/portal-mechanics-lab/docs/portal-card.png?v=press-ab',
  );
  const alt = await page.getAttribute('meta[property="og:image:alt"]', 'content');
  assert.equal(alt, await page.getAttribute('meta[name="twitter:image:alt"]', 'content'));
  assert.match(alt, /orange portal.*A is compressed.*blue exit.*B has traveled farther/);
  await page.click('#exportGif');
  await page.waitForSelector('#gifPreview:visible');
  await page.click('#gifCancel');
  await page.waitForSelector('#gifDialog', { state: 'hidden' });
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause');

  await visit(
    '#v=1&compare=1&stitched=1&anchor=portal&resolution=38&samples=40&loop=4&rate=2&hold=20&frame=14',
  );
  const stacked = await downloadGif();
  assert.equal(stacked.frameCount, 40);
  assert.equal(stacked.duration, 2000);
  assert.equal(stacked.hold, 400);
  assert.equal(stacked.repeat, true);
  assert.match(stacked.name, /compare-stitched\.gif$/);
  assert.ok(stacked.bands.flat().every((n) => n > 75));
  assert.ok(stacked.h > stacked.w * 0.8);

  // A is the last inspected case, but only B and C should be computed and drawn.
  await visit('#v=1&compare=1&views=BC&stitched=1&resolution=20&samples=40&frame=12');
  const pair = await downloadGif();
  assert.match(pair.name, /compare-BC-stitched\.gif$/);
  assert.ok(pair.bands.flat().every((n) => n > 75));
  assert.equal(pair.w, stacked.w);
  assert.equal(pair.h, stacked.h);

  await visit('#v=1&rule=B&fit=0&duration=1200&repeat=0&hold=0&resolution=20&frame=0');
  await page.fill('#rate', '0.625x');
  await page.press('#rate', 'Enter');
  await page.waitForFunction(() => location.hash.includes('rate=0.625x'));
  await page.reload();
  await ready();
  assert.equal(await page.inputValue('#rate'), '0.625');
  await page.fill('#rate', '-2');
  await page.press('#rate', 'Enter');
  assert.equal(await page.inputValue('#rate'), '0.625');
  await page.fill('#rate', '0.4');
  await page.press('#rate', 'Escape');
  assert.equal(await page.inputValue('#rate'), '0.625');
  const custom = await downloadGif();
  assert.equal(custom.duration, 1920);
  const saving = page.waitForEvent('download');
  await page.click('#save');
  const saved = await (await saving).path();
  await page.click('#reset');
  assert.equal(await page.inputValue('#rate'), '0.001');
  await page.locator('#upload').setInputFiles(saved);
  await page.waitForFunction(() => document.querySelector('#rate').value === '0.625');
  await ready();
  await page.fill('#rate', '1');
  await page.press('#rate', 'Enter');
  await page.locator('#timeline').evaluate((el) => {
    el.value = 0;
    el.dispatchEvent(new Event('input'));
  });
  await page.waitForFunction(
    () => location.hash.includes('rate=realtime') && location.hash.includes('frame=0'),
  );
  await page.reload();
  await ready();
  assert.equal(await page.inputValue('#rate'), '1');
  const timing = await page.evaluate(async () => {
    const play = document.querySelector('#play'),
      clock = document.querySelector('#clock');
    const start = performance.now();
    play.click();
    let middle;
    while (play.getAttribute('aria-label') === 'Pause') {
      await new Promise(requestAnimationFrame);
      const dt = performance.now() - start;
      if (!middle && dt >= 525) middle = [dt, parseFloat(clock.value)];
      if (dt > 3000) throw Error('Playback did not end');
    }
    return { middle, end: performance.now() - start };
  });
  console.log('Real-time clock', timing);
  assert.ok(Math.abs(timing.middle[0] - timing.middle[1]) < 90);
  assert.ok(Math.abs(timing.end - 1200) < 120);
  const single = await downloadGif();
  assert.equal(single.repeat, false);
  assert.equal(single.duration, 1200);
  assert.ok(single.h < single.w * 0.65);
  assert.match(single.name, /solid-B\.gif$/);
  for (const width of [320, 350, 375, 404, 445, 665, 741, 760, 841, 980, 1120]) {
    await page.setViewportSize({ width, height: 930 });
    assert.ok(
      await page.evaluate(() => {
        const player = document.querySelector('.player').getBoundingClientRect();
        const rate = document.querySelector('#rate').getBoundingClientRect();
        return (
          document.body.scrollWidth <= innerWidth &&
          document.querySelector('h1').clientHeight < 35 &&
          player.right <= rate.left
        );
      }),
      String(width),
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    'GIF downloads, cancellation, social preview tags, playback clock and layouts passed',
  );
} finally {
  await browser.close();
}
