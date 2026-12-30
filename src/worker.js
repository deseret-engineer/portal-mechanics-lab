import { simulation } from './engine.js';
self.onmessage = ({ data: settings }) => {
  try {
    const run = simulation(settings);
    let f;
    while ((f = run.sample())) self.postMessage(f, [f.data.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
