import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { layout } from '../src/drawing.js';
import { defaults } from '../src/settings.js';
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
  headless: true,
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1120 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (req) => errors.push(req.url()));
  await page.goto(new URL('../index.html', import.meta.url).href);
  const click = (id) => page.locator('#' + id).click();
  const option = (id) => page.locator('[data-id="' + id + '"]').click();
  const control = (key) => page.locator('#basic-' + key);
  const settle = async () => {
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.waitForFunction(() => document.querySelector('#progress').hidden, null, {
      timeout: 30000,
    });
  };
  const seek = async (frame) => {
    await page.locator('#timeline').evaluate((el, frame) => {
      el.value = frame;
      el.dispatchEvent(new Event('input'));
    }, frame);
    await page.waitForFunction(
      (f) => Number(document.querySelector('#scene').dataset.frame) === f,
      frame,
    );
  };
  const change = async (key, value) => {
    await control(key).fill(String(value));
    await control(key).press('Enter');
  };
  // Inspect pixels from the actual visible screen, independent of particle data.
  const squareBounds = () =>
    page.locator('#scene').evaluate((canvas) => {
      const { width: w, height: h } = canvas;
      const bytes = canvas.getContext('2d').getImageData(0, 0, w, h).data;
      const rows = [];
      for (let y = 0; y < h; y++) {
        let count = 0;
        for (let x = 0; x < w * 0.43; x++) {
          const j = (y * w + x) * 4;
          // Particle edges blend with the background. Unlike the press,
          // their green-red channel difference exceeds the blue-green one.
          const r = bytes[j],
            g = bytes[j + 1],
            b = bytes[j + 2];
          if (r >= 64 && r < 180 && g - r > b - g && b - g >= 12) count++;
        }
        if (count > w * 0.05) rows.push(y);
      }
      return { top: Math.min(...rows), bottom: Math.max(...rows), w, h };
    });
  await settle();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1040 });
    await seek(0);
    await page.waitForTimeout(100);
    const initial = await squareBounds();
    const { w, h } = initial;
    const view = layout(defaults, w, h);
    const platform = h * 0.816;
    console.log('Rendered bounds', initial);
    assert.ok(initial.top > view.source(0, 0, 0)[1], 'Square is on the wrong side of the entrance');
    assert.ok(
      Math.abs(initial.top - (platform - view.k * defaults.size)) < 4,
      JSON.stringify(initial),
    );
    assert.ok(Math.abs(initial.bottom - platform) < 4, JSON.stringify(initial));
    await seek(12);
    const before = await squareBounds();
    console.log(before);
    assert.ok(
      Math.abs(initial.top - before.top) <= 1 && Math.abs(initial.bottom - before.bottom) <= 1,
    );
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    console.log('Square upright and stationary until contact at viewport width', width, initial);
  }
  await page.setViewportSize({ width: 1440, height: 1120 });
  await click('first');
  await page.waitForFunction(() => document.querySelector('#timeline').value === '18');
  await click('track');
  await page.waitForSelector('#probe:not([hidden])');
  assert.match(await page.innerText('#probe'), /0, 0/);
  await click('last');
  await page.waitForFunction(() => +document.querySelector('#timeline').value > 60);
  await click('prev');
  await click('next');
  await click('compare');
  await settle();
  assert.equal(await page.locator('#metrics .stat').count(), 3);
  assert.ok(
    await page
      .locator('#metrics')
      .innerText()
      .then((t) => t.includes('B · Object')),
  );
  await option('C');
  await option('floor');
  await option('sensor');
  await settle();
  assert.equal(await page.locator('[data-id=C]').getAttribute('aria-pressed'), 'true');
  await change('speed', 2000);
  await change('slide', 30);
  await change('loop', 1.5);
  await click('advanced');
  await page.locator('#edit-hold').fill('20');
  await page.click('#editor button[type=submit]');
  await settle();
  const download = page.waitForEvent('download');
  await click('save');
  const file = await (await download).path();
  await click('reset');
  await page.locator('#upload').setInputFiles(file);
  await settle();
  assert.equal(await control('speed').inputValue(), '2000');
  assert.equal(await control('slide').inputValue(), '30');
  assert.equal(await control('loop').inputValue(), '1.5');
  const ms = await page.evaluate(async () => {
    const range = document.querySelector('#timeline');
    document.querySelector('#restart').click();
    const start = performance.now();
    let held;
    return new Promise((resolve, reject) => {
      function poll() {
        const t = performance.now() - start;
        if (t > 4000) return reject(Error('Loop did not restart'));
        if (range.value === range.max) held ??= t;
        if (held && +range.value < 12) return resolve([held, t]);
        requestAnimationFrame(poll);
      }
      poll();
    });
  });
  assert.ok(Math.abs(ms[0] - 1200) < 180 && Math.abs(ms[1] - 1500) < 180);
  console.log('Measured hold start and loop end in ms', ms);
  for (const obj of ['sensor', 'sand', 'can']) {
    await page.click('[data-demo=' + obj + ']');
    await settle();
    await seek(105);
    assert.equal(await page.locator('[data-id=' + obj + ']').getAttribute('aria-pressed'), 'true');
  }
  await option('tube');
  await settle();
  await click('help');
  await page.click('#guide .close');
  assert.deepEqual(errors, []);
  console.log('Playback, compare, tracker, presets, controls, saved run and layouts passed.');
} finally {
  await browser.close();
}
