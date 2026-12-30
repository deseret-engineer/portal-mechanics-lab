import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { layout } from '../src/drawing.js';
import { defaults, rules } from '../src/settings.js';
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
      const ratio = h / canvas.clientHeight;
      return {
        top: Math.min(...rows) / ratio,
        bottom: Math.max(...rows) / ratio,
        w: canvas.clientWidth,
        h: canvas.clientHeight,
      };
    });
  await settle();
  assert.equal(await page.getAttribute('#compare', 'aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => location.hash), '');
  assert.match(await page.innerText('#metrics'), /C · Blue exit/);
  const descriptions = await page.getAttribute('#scene', 'aria-label');
  for (const rule of Object.values(rules)) assert.ok(descriptions.includes(rule.summary));
  await option('A');
  assert.ok((await page.innerText('#ruleNote')).includes(rules.A.summary));
  await page.waitForFunction(() => location.hash === '#v=1&loop=4.8');
  await page.reload();
  await settle();
  assert.equal(await page.getAttribute('#compare', 'aria-pressed'), 'false');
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
  await option('tube');
  await option('floor');
  await settle();
  const panelPixels = () =>
    page.locator('#scene').evaluate((canvas) => {
      const ctx = canvas.getContext('2d'),
        w = canvas.width,
        h = canvas.height;
      const pixels = ctx.getImageData(0, 0, w, h).data,
        centers = [];
      for (let id = 0; id < 3; id++) {
        let gate = 0,
          sum = 0,
          body = 0;
        for (let y = Math.floor(0.11 * h); y < h * 0.9; y++)
          for (let x = Math.ceil((w * id) / 3); x < Math.floor((w * (id + 1)) / 3); x++) {
            const j = (y * w + x) * 4,
              r = pixels[j],
              g = pixels[j + 1],
              b = pixels[j + 2];
            if (y > 0.411 * h && b > 225 && r < 60 && g < 155) {
              gate++;
              sum += y;
            }
            if (y < 0.266 * h && b > 105 && b < 190 && g - r >= 20 && b - g > 18) body++;
          }
        centers.push({ mid: sum / gate, body });
      }
      return centers;
    });
  for (const j of [0, 44, 145]) {
    await seek(j);
    const centers = await panelPixels();
    for (const { mid, body } of centers) {
      assert.ok(Math.abs(mid - centers[0].mid) < 2, 'Blue openings must align within two pixels');
      if (!j) assert.ok(body > 50, 'Tube is visible in all three panels at startup');
    }
  }
  console.log('Floor launch has three initial bodies and aligned blue exits in all sampled frames');
  await page.locator('#scene').click({ position: { x: 35, y: 45 } });
  assert.equal(await page.locator('#compare').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.locator('#timeline').inputValue(), '145');
  const clock = await page.locator('#clock').textContent();
  await option('B');
  await settle();
  assert.ok((await page.innerText('#ruleNote')).includes(rules.B.summary));
  assert.equal(await page.locator('#clock').textContent(), clock);
  await click('syncTime');
  await option('C');
  await settle();
  assert.ok((await page.innerText('#ruleNote')).includes(rules.C.summary));
  assert.equal(await page.locator('#timeline').inputValue(), '0');
  await click('syncTime');
  await option('B');
  await option('sensor');
  await option('press');
  await settle();
  await seek(31);
  const mass = await page.locator('#scene').evaluate((canvas) => {
    const { width: w, height: h } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const sides = [0, 0];
    for (let i = 0; i < w * h; i++) {
      const r = data[i * 4],
        g = data[i * 4 + 1],
        b = data[i * 4 + 2];
      if (r > 240 && g > 155 && g < 180 && b > 42 && b < 80) sides[Number(i % w > w * 0.433)]++;
    }
    return sides;
  });
  assert.ok(
    mass.every((n) => n > 45),
    'Cell proof masses occur on both sides of the openings',
  );
  assert.match(await page.innerText('#metrics'), /Mass through/);
  await click('first');
  await page.waitForFunction(() => +document.querySelector('#timeline').value < 20);
  await click('last');
  await page.waitForFunction(() => +document.querySelector('#timeline').value > 45);
  await option('A');
  await settle();
  await seek(44);
  const squares = page.locator('#meters .heatSquare');
  assert.equal(await squares.count(), 8);
  const colors = await squares.evaluateAll(
    (els) => new Set(els.map((el) => el.style.background)).size,
  );
  assert.ok(colors > 1);
  await squares.nth(3).click();
  await page.waitForFunction(() =>
    document.querySelector('#analysisTitle').textContent.includes('Sensor 4'),
  );
  assert.ok(await page.locator('#cellDetail').isVisible());
  await page.click('.meterHead button');
  assert.equal(await page.innerText('.meterHead button'), 'Peak');
  await click('theme');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  await click('compare');
  await settle();
  assert.equal(await squares.count(), 24);
  await page.setViewportSize({ width: 375, height: 900 });
  await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1440, height: 1120 });
  await option('B');
  await click('theme');
  console.log('Live per-cell heat, peak hold, selection, theme and 24 squares passed');
  await option('moon');
  await settle();
  await seek(133);
  assert.equal(await page.innerText('#blueVelocity'), '552.3 m/s');
  assert.notEqual(await page.innerText('#earthView'), await page.innerText('#moonView'));
  await click('orbitEnabled');
  await settle();
  await seek(133);
  assert.equal(await page.innerText('#blueVelocity'), '0 m/s');
  assert.equal(await page.innerText('#earthView'), await page.innerText('#moonView'));
  await click('editOrbit');
  const jet = page.locator('#edit-jet');
  const airSpeed = Number(await control('speed').inputValue());
  assert.equal(await jet.inputValue(), String(airSpeed));
  assert.equal(await jet.getAttribute('max'), String(2.5 * airSpeed));
  assert.match(await jet.locator('..').innerText(), /m\/s/);
  await jet.fill(String(airSpeed / 2));
  await page.locator('#edit-orbitalMotion').check();
  await page.locator('#edit-earthSpin').fill('0');
  await page.click('#editor button[type=submit]');
  await settle();
  assert.equal(await page.innerText('#blueVelocity'), '1,017.4 m/s');
  await change('speed', 200);
  await settle();
  await click('editOrbit');
  assert.equal(await jet.inputValue(), '100');
  assert.equal(await jet.getAttribute('max'), '500');
  await page.keyboard.press('Escape');
  console.log('Sensor split, nose/tail navigation, and Moon velocity controls passed');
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
  assert.equal(await page.getAttribute('#compare', 'aria-pressed'), 'true');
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
  assert.match(await page.innerText('#metrics'), /Shortening/);
  await page.selectOption('#metric', 'shortening');
  await page.waitForFunction(() =>
    document.querySelector('#graphNote').textContent.includes('rebound'),
  );
  await click('advanced');
  await page.fill('#edit-hoop', '1.2');
  await page.fill('#edit-ends', '0.8');
  await page.fill('#edit-canWave', '1850');
  await page.click('#editor button[type=submit]');
  await settle();
  await page.waitForFunction(
    () =>
      location.hash.includes('hoop=1.2') &&
      location.hash.includes('ends=0.8') &&
      location.hash.includes('canWave=1850'),
  );
  console.log('Can shell controls, shortening metric and link passed');
  // Revisit a completed setup. Its worker should be reused only when
  // every physics parameter is restored.
  let workers = 0;
  page.on('worker', () => workers++);
  const previousSpeed = await control('speed').inputValue();
  await change('speed', previousSpeed === '171' ? 172 : 171);
  await settle();
  assert.ok(workers > 0);
  const starts = workers;
  await change('speed', previousSpeed);
  await settle();
  assert.equal(workers, starts);
  console.log('Completed run reused on return to previous settings');
  await option('sand');
  await option('press');
  await option('B');
  await click('advanced');
  await page.locator('#edit-opening').fill('55');
  await page.locator('#edit-offset').fill('20');
  await page.locator('#edit-packing').fill('103');
  await page.locator('#edit-slope').fill('35');
  await page.locator('#edit-seed').fill('83');
  await page.locator('#edit-bounce').fill('20');
  await page.locator('#edit-cohesion').fill('2');
  await page.click('#editor button[type=submit]');
  await settle();
  await seek(152);
  await page.selectOption('#metric', 'rimHits');
  await page.waitForFunction(() =>
    document.querySelector('#graphNote').textContent.includes('rim'),
  );
  assert.match(await page.innerText('#why'), /opening/);
  await click('reset');
  await option('B');
  await click('advanced');
  await page.locator('#edit-fit').uncheck();
  await page.locator('#edit-duration').fill('10000');
  await page.click('#editor button[type=submit]');
  await settle();
  await seek(152);
  assert.match(await page.innerText('#clock'), /10000/);
  assert.match(await page.innerText('#graphNote'), /Time scale/);
  await seek(115);
  const late = await page.innerText('#clock');
  await option('A');
  await page.waitForFunction(() => +document.querySelector('#scene').dataset.frame === 115);
  assert.equal(await page.innerText('#clock'), late);
  await settle();
  console.log('Sand setup, barrier chart, 10 s flight and synchronized switch passed');
  await click('reset');
  await option('tube');
  await settle();
  await click('help');
  await page.click('#guide .close');
  // A paused experiment should open directly at the same frame, including
  // its full-object rendering. Block clipboard writes to test the fallback.
  await option('sand');
  await option('B');
  await click('advanced');
  await page.selectOption('#edit-sandShape', 'ring');
  await page.check('#edit-customDensity');
  await page.fill('#edit-grainsAcross', '66');
  assert.match(await page.innerText('#sandCount'), /66 across/);
  await page.click('#editor button[type=submit]');
  await settle();
  await seek(41);
  await click('stitched');
  await page.waitForFunction(() => document.querySelector('#stitchedScene').dataset.frame === '41');
  assert.ok(await page.isChecked('#anchorObject'));
  const hoopPosition = () =>
    page.locator('#stitchedScene').evaluate((canvas) => {
      const { width, height } = canvas;
      const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      let min = height,
        max = 0;
      for (let y = Math.ceil(height * 0.14); y < height * 0.86; y++) {
        for (let x = 0; x < width; x++) {
          const j = (y * width + x) * 4;
          const r = data[j],
            g = data[j + 1],
            b = data[j + 2];
          if ((b > 230 && g < 157 && r < 80) || (r > 246 && g < 162 && g > 96 && b < 74)) {
            min = Math.min(min, y);
            max = Math.max(max, y);
          }
        }
      }
      return (min + max) / 2 / height;
    });
  const follow = await hoopPosition();
  assert.ok(Math.abs(follow - 0.5) > 0.03);
  await click('anchorPortal');
  await page.waitForFunction(() => location.hash.includes('anchor=portal'));
  assert.ok(Math.abs((await hoopPosition()) - 0.5) < 0.01);
  assert.equal(await page.inputValue('#timeline'), '41');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  const shared = new URL(page.url()).hash;
  assert.match(shared, /sandShape=ring/);
  assert.match(shared, /stitched=1/);
  assert.match(shared, /frame=41/);
  assert.match(shared, /grainsAcross=66/);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
  );
  await click('copyLink');
  assert.equal(
    await page.inputValue('#linkText'),
    'https://deseret-engineer.github.io/portal-mechanics-lab/' + shared,
  );
  await page.click('#linkFallback .close');
  await page.reload();
  await page.waitForFunction(() => document.querySelector('#stitchedScene').dataset.frame === '41');
  assert.equal(await page.isChecked('#stitched'), true);
  assert.ok(await page.isChecked('#anchorPortal'));
  assert.ok(Math.abs((await hoopPosition()) - 0.5) < 0.01);
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Play');
  assert.equal(await page.inputValue('#timeline'), '41');
  const pixels = await page.locator('#stitchedScene').evaluate((c) => {
    const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let blue = 0,
      orange = 0,
      grains = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2];
      if (b > 230 && g < 157 && r < 80) blue++;
      if (r > 246 && g < 162 && g > 96 && b < 74) orange++;
      if (r > 160 && r < 246 && g > 100 && g < 196 && b < 112) grains++;
    }
    return [blue, orange, grains];
  });
  assert.ok(
    pixels.every((count) => count > 100),
    pixels,
  );
  await click('compare');
  await settle();
  await page.setViewportSize({ width: 375, height: 920 });
  await page.waitForFunction(() => document.querySelector('#stitchedScene').clientHeight > 600);
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await seek(88);
  assert.equal(await page.getAttribute('#stitchedScene', 'data-frame'), '88');
  assert.ok(await page.isChecked('#anchorPortal'));
  await click('anchorObject');
  await page.waitForFunction(() => !location.hash.includes('anchor='));
  assert.ok(await page.isChecked('#anchorObject'));
  await click('stitched');
  assert.equal(await page.isVisible('#stitchAnchors'), false);
  assert.equal(await page.isVisible('#stitchedScene'), false);
  assert.equal(await page.inputValue('#timeline'), '88');
  console.log(
    'Stitched anchors, sand shapes, deep links, paused reload and clipboard fallback passed',
  );
  await click('reset');
  await option('chase');
  await settle();
  await seek(55);
  assert.equal(await control('chaseSpeed').inputValue(), '4.91744');
  assert.equal(await control('gateSpeed').inputValue(), '4.02336');
  assert.equal(await page.inputValue('#metric'), 'speed');
  assert.match(await page.innerText('#why'), /A 4\.917 m\/s.*B 0\.894 m\/s.*C 0 m\/s/);
  assert.doesNotMatch(await page.innerText('body'), /\bmph\b/i);
  await page.waitForFunction(() => location.hash.includes('frame=55'));
  await page.reload();
  await settle();
  assert.equal(await page.inputValue('#timeline'), '55');
  assert.match(await page.innerText('#why'), /A 4\.917 m\/s.*B 0\.894 m\/s.*C 0 m\/s/);
  await change('chaseSpeed', 11);
  await change('gateSpeed', 9);
  await settle();
  await seek(55);
  await page.waitForFunction(() => location.hash.includes('units=si'));
  assert.match(await page.innerText('#why'), /A 11 m\/s.*B 2 m\/s.*C 0 m\/s/);
  const chaseDownload = page.waitForEvent('download');
  await click('save');
  const chaseFile = await (await chaseDownload).path();
  await page.locator('#upload').setInputFiles({
    name: 'legacy.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        format: 'Portal Mechanics Lab 1',
        settings: { ...defaults, scene: 'chase', resolution: 20, chaseSpeed: 11, gateSpeed: 9 },
        comparing: true,
        playback: '1',
      }),
    ),
  });
  await page.waitForFunction(() => document.querySelector('#basic-gateSpeed').value === '4.02336');
  assert.equal(await control('chaseSpeed').inputValue(), '4.91744');
  await page.locator('#upload').setInputFiles(chaseFile);
  await page.waitForFunction(() => document.querySelector('#basic-gateSpeed').value === '9');
  assert.equal(await control('chaseSpeed').inputValue(), '11');
  await change('gateSpeed', 11);
  await settle();
  assert.match(await page.innerText('#ruleNote'), /No crossing/);
  assert.ok(await page.isDisabled('#first'));
  await option('floor');
  await settle();
  await click('advanced');
  assert.equal(await page.inputValue('#edit-resolution'), String(defaults.resolution));
  await page.keyboard.press('Escape');
  console.log(
    'Portal chase speeds, first crossing, share link, no catch and grid restoration passed',
  );
  const view = (id) => page.locator('#compareViews input[value="' + id + '"]');
  await seek(51);
  await click('stitched');
  await view('B').uncheck();
  await settle();
  assert.equal(await page.inputValue('#timeline'), '51');
  assert.equal(await page.locator('#metrics .stat').count(), 2);
  assert.doesNotMatch(await page.innerText('#graphNote'), /Blue B/);
  assert.match(await page.getAttribute('#stitchedScene', 'aria-label'), /A, C/);
  await page.waitForFunction(() => location.hash.includes('views=AC'));
  await page.reload();
  await settle();
  assert.equal(await view('B').isChecked(), false);
  assert.equal(await page.inputValue('#timeline'), '51');
  // The second row is C even though B is second in the full set.
  await page.locator('#scene').click({ position: { x: 40, y: 340 } });
  assert.equal(await page.getAttribute('[data-id=C]', 'aria-pressed'), 'true');
  await click('compare');
  await view('A').uncheck();
  await settle();
  assert.equal(await view('C').isDisabled(), true);
  assert.equal(await page.locator('#metrics .stat').count(), 1);
  await view('B').check();
  await option('sensor');
  await settle();
  assert.deepEqual(await page.locator('.meterColumn strong').allTextContents(), ['B', 'C']);
  const saveViews = page.waitForEvent('download');
  await click('save');
  const savedViews = await (await saveViews).path();
  await click('reset');
  assert.equal(await page.locator('#compareViews :checked').count(), 3);
  await page.locator('#upload').setInputFiles(savedViews);
  await settle();
  assert.deepEqual(await page.locator('.meterColumn strong').allTextContents(), ['B', 'C']);
  await page.setViewportSize({ width: 1440, height: 950 });
  await settle();
  await page.locator('#scene').click({ position: { x: 35, y: 50 } });
  assert.equal(await page.getAttribute('[data-id=B]', 'aria-pressed'), 'true');
  await click('compare');
  await view('A').check();
  await settle();
  assert.equal(await page.locator('#metrics .stat').count(), 3);
  console.log('Case selection, panel clicks, graph, sensors, links and saved views passed');
  assert.deepEqual(errors, []);
  console.log('Playback, compare, tracker, presets, controls, saved run and layouts passed.');
} finally {
  await browser.close();
}
