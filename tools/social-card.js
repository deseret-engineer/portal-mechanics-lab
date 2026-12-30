// Draw the setup once and both outcomes at the same time and scale.
// Run after npm run build so the card uses the published simulation.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

function makeCard() {
  const p = settings;
  const axes = geometry(p);
  const a = runs.A.frames[cursor],
    b = runs.B.frames[cursor];
  if (
    p.scene !== 'press' ||
    p.object !== 'solid' ||
    p.angle !== 45 ||
    a.t !== b.t ||
    a.fraction !== 1 ||
    b.fraction !== 1
  ) {
    throw Error('Expected the original moving press with both squares through the exit.');
  }
  const canvas = document.createElement('canvas');
  canvas.width = 2400;
  canvas.height = 1260;
  const c = canvas.getContext('2d');
  c.scale(2, 2);
  const pen = brush(c);
  const { box, dot, line, text, ramp } = pen;
  const ink = '#f4f8ff';
  const colors = palette(p);
  const head = 116,
    top = 192;
  const rect = { x: 0, y: top, w: 400, h: 630 - top };
  const scale = 0.91;
  const still = { ...p, arrows: false };

  box(0, 0, 1200, 630, '#11171e');
  box(0, 0, 1200, head, ramp(0, 0, 1200, 0, '#111e30', '#081426'));
  for (const [x, color] of [
    [67, '#ff801e'],
    [94, '#327fff'],
  ]) {
    c.strokeStyle = color;
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(x, head / 2, 15, 34, 0.42, 0, Math.PI * 2);
    c.stroke();
  }
  c.letterSpacing = '-1.5px';
  text('Portal Mechanics Lab', 143, 61, 52, ink, 720);
  c.letterSpacing = '0px';
  text('Plop or launch?', 1155, 61, 34, '#b8d8fc', 600, 'right');

  // Scale the simulator's direction arrows for a small social thumbnail.
  function vector(x, y, dx, dy, color) {
    c.save();
    c.translate(x, y);
    c.scale(2.3, 2.3);
    pen.arrow(0, 0, dx / 2.3, dy / 2.3, color);
    c.restore();
  }
  const initial = runs.A.frames[0];
  const baseline = 566;
  const source = (x, z, t) => {
    const [u, v] = axes.source(x, z, t);
    return [200 + u * scale, baseline - v * scale];
  };
  const input = { source, k: scale, baseline, sourceBox: rect, stacked: true };
  const face = paintEntry(pen, input, still, initial.t, false);
  material(pen, input, p, initial, false, colors, null, null);
  face();
  for (const x of [110, 290]) vector(x, 216, 0, 70, '#ff993e');

  const project = (x, y) => [139 + x * scale, 471 - y * scale];
  const dest = (x, z, t) => project(...axes.destination(x, z, t));
  const output = { q: scale, dest, project, exitBox: rect };
  for (const [x, frame] of [
    [400, a],
    [800, b],
  ]) {
    c.save();
    c.translate(x, 0);
    const front = paintExit(pen, output, p, frame.t);
    material(pen, output, p, frame, true, colors, null, null);
    front();
    const [cx, cy] = project(...envelope(p, frame).center);
    const length = frame.speed * 0.56;
    const dx = (length * (frame.tangent * axes.sin + frame.normal * axes.cos)) / frame.localSpeed;
    const dy = (length * (frame.tangent * axes.cos - frame.normal * axes.sin)) / frame.localSpeed;
    dot(cx, cy, 8, ink);
    dot(cx, cy, 6, '#12263e');
    vector(cx, cy, dx, dy, '#12263e');
    c.restore();
  }
  box(0, head, 1200, top - head, '#1b2532');
  text('Moving press', 200, 155, 29, ink, 650, 'center');
  for (const [id, x] of [
    ['A', 600],
    ['B', 1000],
  ]) {
    const { name, color } = rules[id];
    const left = x - (c.measureText(name).width + 60) / 2;
    box(left, 131, 46, 46, color, 9);
    text(id, left + 23, 156, 30, 'white', 760, 'center');
    text(name, left + 60, 155, 29, ink, 650);
  }
  for (const y of [head, top]) line(0, y, 1200, y, '#34475e', 1.5);
  for (const x of [400, 800]) line(x, head, x, 630, '#34475e', 2);

  const stage = document.createElement('canvas');
  stage.width = 1200;
  stage.height = 630;
  stage.getContext('2d').drawImage(canvas, 0, 0, 1200, 630);
  document.body.replaceChildren(stage);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'dark',
  });
  const html = readFileSync('index.html', 'utf8').replace(
    '</script>',
    () => 'window.makeCard = ' + makeCard.toString() + ';</script>',
  );
  await page.route('https://lab.invalid/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: html }),
  );
  await page.goto('https://lab.invalid/#v=1&scene=press&object=solid&views=AB&compare=1&frame=83');
  await page.waitForFunction(
    () =>
      document.querySelector('#progress').hidden &&
      document.querySelector('#scene').dataset.frame === '83',
  );
  await page.evaluate(() => window.makeCard());
  await page.screenshot({ path: 'docs/portal-card.png' });
} finally {
  await browser.close();
}
