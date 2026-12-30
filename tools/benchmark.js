// Median wall time for three complete physics runs, with no DOM or rendering.
import { defaults } from '../src/settings.js';
import { simulation } from '../src/engine.js';

for (const [name, options] of Object.entries({
  'Moon A': { scene: 'moon', angle: 90 },
  'Moon B': { scene: 'moon', angle: 90, rule: 'B' },
  'Square A': {},
  'Square B': { rule: 'B' },
  'Can crush B': { object: 'can', scene: 'plate', rule: 'B' },
  'Sand B': { object: 'sand', rule: 'B' },
  'Stick B': { object: 'sensor', rule: 'B' },
  'Square B, 25 ms': { rule: 'B', fit: false, duration: 25 },
  'Square B, 10 s': { rule: 'B', fit: false, duration: 10000 },
})) {
  let count;
  const times = Array.from({ length: 3 }, () => {
    const start = performance.now();
    const run = simulation({ ...defaults, ...options });
    count = run.n;
    while (run.sample()) {
      // Consume all frames, just like the worker.
    }
    return Math.round(performance.now() - start);
  });
  const median = times.slice().sort((a, b) => a - b)[1];
  console.log(name, count, 'particles', times, 'median', median, 'ms');
}
