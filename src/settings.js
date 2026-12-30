export const bodies = {
  solid: 'Square',
  tube: 'Tube',
  can: 'Can',
  sand: 'Sand',
  sensor: 'Stick',
};
export const sandShapes = { pile: 'Pile', box: 'Box', disk: 'Disk', ring: 'Ring' };
export const setups = {
  press: 'Moving press',
  floor: 'Floor launch',
  plate: 'Crush plate',
  moon: 'Moon portal',
  chase: 'Portal chase',
};
// The default chase takes over 100 times longer than the default press.
export const chaseGrid = 20;
// Keep the original crossing speeds at full precision in the solver.
// Short labels still need enough decimals to distinguish a slow approach.
export function chaseReading(speed) {
  return String(+speed.toFixed(3));
}
export const rules = {
  A: {
    name: 'Platform',
    summary: 'Keeps speed',
    detail: 'Each part keeps its speed in the original platform frame.',
    color: '#067c69',
  },
  B: {
    name: 'Object',
    summary: 'Parts keep their relative motion',
    detail:
      'The exit turns the motion of the object. Its parts keep moving the same way relative to each other.',
    color: '#145ce0',
  },
  C: {
    name: 'Blue exit',
    summary: 'Moves with the exit',
    detail:
      'Each part starts at rest relative to the blue portal. If the exit moves, the part moves with it.',
    color: '#8549bf',
  },
};
// Comparison membership is separate from the last case opened for inspection.
const viewSets = Object.fromEntries(
  ['A', 'B', 'C', 'AB', 'AC', 'BC', 'ABC'].map((ids) => [ids, [...ids]]),
);
export function visibleRules(p, comparing) {
  return viewSets[comparing ? p.views : p.rule];
}
// Label, unit, default, minimum, maximum, increment
export const controls = {
  speed: ['Press speed', 'm/s', 125, 1, 2000, 1],
  chaseSpeed: ['Object speed', 'm/s', 4.91744, 0, 223.52, 0.01],
  gateSpeed: ['Entrance speed', 'm/s', 4.02336, 0, 223.52, 0.01],
  angle: ['Exit angle', '°', 45, 0, 90, 1],
  slide: ['Blue portal slide', 'm/s', 0, -250, 250, 1],
  loop: ['Playback loop', 's', 4.8, 0.5, 600, 0.1],
  hold: ['Hold at end', '%', 5, 0, 90, 1],
  size: ['Side length', 'mm', 200, 50, 500, 1],
  resolution: ['Particles per side', '', 80, 12, 160, 1],
  wall: ['Wall thickness', 'rows', 4, 1, 60, 1],
  shell: ['Wall gauge', '×', 1, 0.25, 6, 0.05],
  canWave: ['Wall wave speed', 'm/s', 2000, 100, 5000, 10],
  hoop: ['Hoop stiffness', '×', 1, 0, 3, 0.05],
  ends: ['End stiffness', '×', 1, 0, 3, 0.05],
  bend: ['Hinge yield angle', '°', 7, 1, 60, 1],
  opening: ['Opening width', '%', 150, 10, 300, 1],
  offset: ['Object offset', '%', 0, -200, 200, 1],
  grainsAcross: ['Grains across', '', 0, 0, 300, 1],
  slope: ['Pile angle', '°', 34, 10, 60, 1],
  packing: ['Initial spacing', '%', 101, 100, 135, 1],
  seed: ['Pattern seed', '', 42, 1, 99999, 1],
  bounce: ['Grain rebound', '%', 18, 0, 100, 1],
  cohesion: ['Grain cohesion', '%', 0, 0, 100, 1],
  gap: ['Starting gap', 'mm', 65, 0, 400, 1],
  gravity: ['Gravity', 'm/s²', 9.81, 0, 10000, 0.01],
  orbit: ['Moon orbital speed', 'm/s', 1022, 0, 1800, 1],
  earthSpin: ['Earth site · eastward', 'm/s', 465.1, -465.1, 465.1, 0.1],
  lunarSpin: ['Moon site · along orbit', 'm/s', -4.6, -4.6, 4.6, 0.1],
  bearing: ['Orbit direction', '°', 0, -180, 180, 1],
  moonG: ['Lunar gravity', 'm/s²', 1.62, 0, 100, 0.01],
  air: ['Air response', '/ms', 0.8, 0.01, 10, 0.01],
  // The stored ratio follows the inlet. The editor shows the actual speed.
  jet: ['Jet speed', 'm/s', 100, 0, 250, 0.01],
  stop: ['Plate distance', 'mm', 100, 10, 1500, 1],
  friction: ['Grain friction', '', 0.45, 0, 2, 0.01],
  cells: ['Accelerometers', '', 8, 3, 12, 1],
  railSpeed: ['Casing wave speed', 'm/s', 2400, 800, 6000, 100],
  fullScale: ['Red at', 'g', 100000, 1, 10000000, 1],
  spring: ['Spring frequency', 'Hz', 2200, 20, 5000, 1],
  damping: ['Spring damping ratio', '', 0.14, 0, 2, 0.01],
  travel: ['Mass travel', '%', 29, 5, 35, 1],
  stiffness: ['Elastic wave speed', 'm/s', 420, 100, 2000, 10],
  drag: ['Bond damping', '', 0.32, 0, 0.6, 0.01],
  shear: ['Diagonal stiffness', '', 1, 0, 1, 0.01],
  yieldAt: ['Yield strain', '%', 2.5, 0, 100, 0.1],
  flow: ['Permanent deformation rate', '/ms', 120, 0, 600, 1],
  minLength: ['Min. rest length', '%', 55, 10, 100, 1],
  maxLength: ['Max. rest length', '%', 160, 100, 400, 1],
  duration: ['Simulated time', 'ms', 4.56, 0.01, 10000, 0.001],
  steps: ['Solver safety factor', '', 0.25, 0.08, 0.28, 0.01],
  samples: ['Frames per run', '', 153, 40, 300, 1],
  radius: ['Drawn diameter', '%', 98, 40, 175, 1],
  scale: ['Strain scale', '%', 24, 1, 100, 1],
  zoom: ['Magnification', '×', 1, 0.5, 2, 0.05],
};
export const defaults = {
  object: 'solid',
  sandShape: 'pile',
  scene: 'press',
  rule: 'A',
  views: 'ABC',
  orbitalMotion: true,
  trails: true,
  fit: true,
  fast: true,
  focus: true,
  syncTime: true,
  stitched: false,
  anchor: 'object',
  repeat: true,
  heat: true,
  arrows: true,
  cool: '#416483',
  hot: '#db392b',
  orange: '#ff801e',
  blue: '#1469fc',
  grid: true,
  ...Object.fromEntries(Object.entries(controls).map(([k, v]) => [k, v[2]])),
};
export function validate(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw Error('Select a Portal Mechanics Lab settings file.');
  const out = {};
  for (const [k, base] of Object.entries(defaults)) {
    const value = input[k],
      spec = controls[k];
    const options = {
      object: bodies,
      scene: setups,
      rule: rules,
      views: viewSets,
      sandShape: sandShapes,
      anchor: { object: true, portal: true },
    }[k];
    const invalid =
      typeof value !== typeof base ||
      (k === 'grainsAcross' && value !== 0 && value < 12) ||
      (options && !Object.hasOwn(options, value)) ||
      (spec &&
        (!Number.isFinite(value) ||
          value < spec[3] ||
          value > spec[4] ||
          (spec[5] === 1 && !Number.isInteger(value)))) ||
      (typeof base === 'string' && !options && !/^#[0-9a-f]{6}$/i.test(value));
    if (invalid) throw Error('Invalid setting: ' + k);
    out[k] = value;
  }
  return out;
}
