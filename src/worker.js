import { simulation } from './engine.js';

self.onmessage = ({ data: settings }) => {
  try {
    const run = simulation(settings);
    const cost = run.n * run.timing.iterations * run.timing.frames;
    if (cost > 400000000)
      throw Error(
        'This combination requires too many steps. Shorten simulated time, increase speed with automatic timing, or use fewer particles.',
      );
    let f;
    while ((f = run.sample())) {
      self.postMessage(f, [f.data.buffer]);
    }
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
