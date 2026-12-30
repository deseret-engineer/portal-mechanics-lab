// Legacy rate values scale a user-defined loop. Labels give the physical
// speed while moving, excluding the time spent on the final frame.
export function cycleMs(p, timing, rate) {
  return rate === 'realtime'
    ? timing.duration / (1 - p.hold / 100)
    : (1000 * p.loop) / Number(rate);
}

export function speedLabel(p, timing, rate, index) {
  if (rate === 'realtime') return '1× Real time';
  const last = timing.frames - 1;
  const interval =
    timing.split && index >= timing.split
      ? (timing.duration - timing.window) / (last - timing.split)
      : timing.interval;
  const multiplier = (interval * last) / (cycleMs(p, timing, rate) * (1 - p.hold / 100));
  const label =
    multiplier < 1e-5
      ? Number(multiplier.toPrecision(3)).toExponential()
      : String(Number(multiplier.toPrecision(4)));
  return label + '×';
}

export function positionAt(timing, rate, index) {
  return rate === 'realtime' ? timing.timeAt(index) / timing.duration : index / (timing.frames - 1);
}

// Focus mode samples the crossing much more densely than the flight.
// Real time follows the simulated timestamps, regardless of frame spacing.
export function frameAt(timing, rate, position) {
  const { frames, split, window, duration } = timing;
  const last = frames - 1;
  if (position >= 1) return last;
  if (position <= 0) return 0;
  if (rate !== 'realtime' || !split) return Math.round(position * last);
  const t = position * duration;
  return Math.round(
    t <= window
      ? (t * split) / window
      : split + ((last - split) * (t - window)) / (duration - window),
  );
}
