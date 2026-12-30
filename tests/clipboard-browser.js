import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// Use a fresh headless browser and a local editable field for real paste events.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  const page = await browser.newPage({
    viewport: { width: 1340, height: 1000 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const entry = process.argv[2] || new URL('../index.html', import.meta.url).href;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let workers = 0;
  page.on('worker', () => workers++);
  const ready = () => page.waitForFunction(() => document.querySelector('#progress').hidden);
  const open = async () => {
    await ready();
    await page.click('#exportGif');
    await page.locator('#gifCopy').waitFor({ state: 'visible' });
    await page.locator('#gifResult').evaluate((img) => img.decode());
    return page.evaluate(async () => {
      const gif = await (await fetch(document.querySelector('#gifSave').href)).blob();
      const bytes = await gif.arrayBuffer();
      const decoder = new ImageDecoder({ type: 'image/gif', data: bytes });
      await decoder.tracks.ready;
      const count = decoder.tracks.selectedTrack.frameCount;
      decoder.close();
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return { hash: [...new Uint8Array(digest)], count };
    });
  };
  const close = () => page.click('#gifCancel');
  const copy = async () => {
    await page.click('#gifCopy');
    await page.waitForFunction(() => !document.querySelector('#gifCopy').disabled);
    return page.innerText('#gifStatus');
  };
  await page.goto(entry + '#v=1&compare=1&views=BC&stitched=1&samples=40&resolution=36&frame=14');
  await ready();
  const prior = workers;
  const first = await open();
  assert.ok(workers >= prior + 2, 'render workers and encoder launched');
  assert.equal(first.count, 40);
  assert.match(await copy(), /GIF copied/);
  const readback = await page.evaluate(async () => {
    const item = (await navigator.clipboard.read())[0];
    const type = item.types.find((t) => t.endsWith('image/gif'));
    const bytes = await (await item.getType(type)).arrayBuffer();
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))];
  });
  assert.deepEqual(readback, first.hash);
  await close();
  // The rich-text form needs to outlive the preview's revoked blob URL.
  await page.evaluate(() => {
    const field = document.createElement('div');
    field.contentEditable = 'true';
    field.id = 'paste';
    document.body.prepend(field);
    field.focus();
  });
  await page.keyboard.press('Control+v');
  const pasted = await page.locator('#paste img').evaluate(async (img) => {
    await img.decode();
    const bytes = await (await fetch(img.src)).arrayBuffer();
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))];
  });
  assert.deepEqual(pasted, first.hash);
  await page.locator('#paste').evaluate((el) => el.remove());
  const reused = workers;
  assert.deepEqual(await open(), first);
  assert.equal(workers, reused, 'same export reopens without new workers');
  await close();

  // Rendering without worker canvases keeps the same animation.
  await page.addInitScript(() =>
    Object.defineProperty(window, 'OffscreenCanvas', { value: undefined }),
  );
  await page.reload();
  assert.deepEqual(await open(), first);
  await close();
  await page.setViewportSize({ width: 320, height: 710 });
  await page.click('#theme');
  const changed = await open();
  assert.notDeepEqual(changed.hash, first.hash);
  assert.equal(changed.count, first.count);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  assert.match(await copy(), /Save GIF/);
  assert.ok(await page.isEnabled('#gifCopy'));
  assert.ok(await page.isVisible('#gifSave'));
  assert.ok(await page.locator('#gifDialog').evaluate((d) => d.scrollWidth <= d.clientWidth));
  await close();
  assert.equal(await page.inputValue('#timeline'), '14');
  assert.deepEqual(errors, []);
  console.log(
    'Full GIF clipboard bytes, paste after close, repeat export, fallback and mobile passed',
  );
} finally {
  await browser.close();
}
