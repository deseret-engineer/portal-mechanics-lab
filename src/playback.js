// Old links store a multiplier of the configured loop. A trailing x
// distinguishes the new absolute speeds (2x) from those legacy values (2).
export function parseSpeed(input) {
  const text = input.trim().replace(/\s*[x×]$/i, '');
  if (!/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const speed = Number(text);
  if (!(speed > 0) || !Number.isFinite(speed) || !Number.isFinite(100000 / speed)) return null;
  return speed === 1 ? 'realtime' : String(speed) + 'x';
}

export function validRate(rate) {
  if (['.1', '.25', '.5', '1', '2', '4', 'realtime'].includes(rate)) return true;
  return typeof rate === 'string' && rate.endsWith('x') && parseSpeed(rate) === rate;
}
export function fixedRate(rate) {
  return rate === 'realtime' || rate.endsWith('x');
}
export function cycleMs(p, timing, rate) {
  if (!fixedRate(rate)) return (1000 * p.loop) / Number(rate);
  const speed = rate === 'realtime' ? 1 : Number(rate.slice(0, -1));
  return timing.duration / (1 - p.hold / 100) / speed;
}
export function speedText(p, timing, rate, index) {
  if (fixedRate(rate)) return rate === 'realtime' ? '1' : rate.slice(0, -1);
  const last = timing.frames - 1;
  const interval =
    timing.split && index >= timing.split
      ? (timing.duration - timing.window) / (last - timing.split)
      : timing.interval;
  const multiplier = (interval * last) / (cycleMs(p, timing, rate) * (1 - p.hold / 100));
  return String(Number(multiplier.toPrecision(5)));
}
export function positionAt(timing, rate, index) {
  return fixedRate(rate) ? timing.timeAt(index) / timing.duration : index / (timing.frames - 1);
}
// Track actual simulation time for typed speeds even on a timeline
// with a densely sampled crossing and a sparsely sampled flight.
export function frameAt(timing, rate, position) {
  const { frames, split, window, duration } = timing;
  const last = frames - 1;
  if (position >= 1) return last;
  if (position <= 0) return 0;
  if (!fixedRate(rate) || !split) return Math.round(position * last);
  const t = position * duration;
  return Math.round(
    t <= window
      ? (t * split) / window
      : split + ((last - split) * (t - window)) / (duration - window),
  );
}
