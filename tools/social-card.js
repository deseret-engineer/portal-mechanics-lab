// Regenerate the static preview from an actual time step of the standalone lab.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const html = readFileSync('index.html', 'utf8').replace(
    '</script>',
    `
    window.makeCard = () => {
      const stage = document.createElement('canvas');
      stage.width = 1200;
      stage.height = 630;
      const ctx = stage.getContext('2d');
      const scene=document.createElement('canvas');
      renderScene(scene, settings, runs, cursor,false,null,{w:960,h:400,density:2});
      ctx.fillStyle='#11171e';
      ctx.fillRect(0,0,1200,630);
      ctx.drawImage(scene,0,130,1200,500);
      const sky=ctx.createLinearGradient(0,0,1200,0);
      sky.addColorStop(0,'#111e30');
      sky.addColorStop(1,'#081426');
      ctx.fillStyle=sky;
      ctx.fillRect(0,0,1200,130);
      ctx.lineWidth=8;
      for (const [x,color] of [[73,'#ff801e'],[104,'#327fff']]) {
        ctx.strokeStyle=color;
        ctx.beginPath();
        ctx.ellipse(x,65,17,38,0.42,0,Math.PI*2);
        ctx.stroke();
      }
      ctx.fillStyle='#f4f8ff';
      ctx.font='bold 52px system-ui';
      ctx.letterSpacing='-1.5px';
      ctx.fillText('Portal Mechanics Lab',155,84);
      ctx.fillStyle='#9fc5ed';
      ctx.font='600 22px system-ui';
      ctx.textAlign='right';
      ctx.letterSpacing='0px';
      ctx.fillText('Interactive particle simulation',1152,74);
      ctx.fillStyle='#314459';
      ctx.fillRect(0,129,1200,1);
      document.body.replaceChildren(stage);
    };
    </script>`,
  );
  await page.route('https://lab.invalid/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto('https://lab.invalid/#v=1&scene=moon&angle=90&frame=56');
  await page.click('#theme');
  await page.waitForFunction(
    () =>
      document.querySelector('#progress').hidden &&
      document.querySelector('#scene').dataset.frame === '56',
  );
  await page.evaluate(() => window.makeCard());
  await page.screenshot({ path: 'docs/portal-card.png' });
} finally {
  await browser.close();
}
