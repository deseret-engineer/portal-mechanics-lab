import { gifPalette, gifEncoder } from './gif.js';

let colors = gifPalette(),
  encoder;
self.onmessage = ({ data: { pixels, width, height, delay, repeat, last } }) => {
  if (!delay) colors.sample(pixels);
  else {
    if (!encoder) {
      encoder = gifEncoder(width, height, repeat, colors.finish());
      colors = null;
    }
    encoder.add(pixels, delay);
  }
  self.postMessage(last ? encoder.finish() : null);
};
