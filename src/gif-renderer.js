import { paintSource } from './art.js';
import { gifComposer } from './gif-composer.js';

// Each worker owns its canvases. Only the current frame of each visible
// case is copied here. The much smaller trail coordinates arrive once.
let compose, paths;
self.onmessage = ({ data: { config, centers, step, index, frames } }) => {
  if (config) {
    paintSource.canvas = () => new OffscreenCanvas(1, 1);
    paintSource.dark = () => config.dark;
    paths = centers;
    compose = gifComposer(config);
    return;
  }
  const runs = {};
  for (const id in frames) runs[id] = { frames: { [index]: frames[id] }, centers: paths[id] };
  const image = compose(runs, index);
  self.postMessage({ step, image }, [image.data.buffer]);
};
