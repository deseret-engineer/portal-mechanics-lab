// Replay every simulated frame once without pacing. The display clock
// normally sleeps between frames, which would conceal rendering cost.
// Usage: node tools/browser-benchmark.js [standalone HTML] [runs]
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const file = process.argv[2] || 'index.html';
const passes = Number(process.argv[3] || 3);
const html = readFileSync(file, 'utf8')
  .replace('<script type="module">', '<script type="module">\nconst boot=performance.now();')
  .replace(
    '</script>',
    () => `
  window.allFrames=()=>countThrough()===end();
  window.measureFrames=()=>{
    const start=performance.now();
    const main=$('scene'), other=$('stitchedScene');
    for(let i=0;i<=end();i++){
      cursor=i;
      render();
      main.getContext('2d').getImageData(0,0,1,1);
      if (settings.stitched) other.getContext('2d').getImageData(0,0,1,1);
    }
    const finish=performance.now();
    return {frames:end()+1,loaded:Math.round(start-boot),draw:Math.round(finish-start),total:Math.round(finish-boot)};
  };
  </script>`,
  );
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  console.log('Chromium', browser.version(), file);
  for (const [scene, setup] of Object.entries({
    press: '',
    moon: '&scene=moon&angle=90',
    compare: '&compare=1&stitched=1',
  })) {
    if (process.argv[4] && scene !== process.argv[4]) continue;
    const samples = [];
    for (let j = 0; j < passes; j++) {
      const page = await browser.newPage({ viewport: { width: 1340, height: 1000 } });
      page.on('pageerror', console.error);
      await page.route('https://lab.invalid/**', (route) =>
        route.fulfill({ contentType: 'text/html', body: html }),
      );
      await page.goto('https://lab.invalid/#v=1&frame=0' + setup);
      await page.waitForFunction(() => window.allFrames(), null, { timeout: 120000 });
      const m = await page.evaluate(() => window.measureFrames());
      samples.push(m);
      console.log(scene, m);
      await page.close();
    }
    const median = (k) => samples.map((s) => s[k]).sort((a, b) => a - b)[Math.floor(passes / 2)];
    console.log(scene, 'median ms', median('loaded'), median('draw'), median('total'));
  }
} finally {
  await browser.close();
}
