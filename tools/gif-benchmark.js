// Usage: node tools/gif-benchmark.js [standalone HTML] [passes]
// Start each pass on a fresh page. Wait for the physics first, then time
// the export click through the first decoded frame, excluding downloads.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';

const file = process.argv[2] || 'index.html';
const passes = Number(process.argv[3] || 3);
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  console.log('Chromium', browser.version(), file);
  for (const [name, params] of Object.entries({
    press: 'compare=1',
    stitched: 'compare=1&stitched=1',
    moon: 'compare=1&views=AB&scene=moon&angle=90',
    single: 'rule=B',
  })) {
    const times = [];
    for (let i = 0; i < passes; i++) {
      const page = await browser.newPage({ viewport: { width: 1340, height: 1000 } });
      page.on('pageerror', console.error);
      await page.goto(pathToFileURL(file).href + '#v=1&frame=0&loop=4.8&' + params);
      await page.waitForFunction(
        () =>
          document.querySelector('#progress').hidden &&
          document.querySelector('#scene').dataset.frame === '0',
        null,
        { timeout: 120000 },
      );
      const ms = await page.evaluate(() => {
        const image = document.querySelector('#gifResult');
        const start = performance.now();
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Export timed out')), 120000);
          const observer = new MutationObserver(() => {
            if (image.hidden) return;
            observer.disconnect();
            image.decode().then(() => {
              clearTimeout(timer);
              resolve(Math.round(performance.now() - start));
            }, reject);
          });
          observer.observe(image, { attributes: true });
          document.querySelector('#exportGif').click();
        });
      });
      times.push(ms);
      console.log(name, i + 1, ms);
      await page.close();
    }
    console.log(name, 'median ms', times.sort((a, b) => a - b)[Math.floor(passes / 2)]);
  }
} finally {
  await browser.close();
}
