import { aperture } from './portal.js';
import { contacts } from './contact.js';
import { airField } from './geometry.js';
import { flight, scheduler } from './flight.js';
// One axial accelerometer per cell. Index 0 is at the back of the stick.
// Adjacent cells share a housing joint. Each cell has two 6-link springs
// and a proof mass made of three stiffly coupled nodes between those springs.
// A node carries its own momentum and its own transfer event.
export function sensorSpec(p) {
  const count = p.cells,
    pitch = p.size / count,
    h = pitch / 16;
  const rail = 16 * count + 1,
    n = rail + count * 13;
  const cell = (index) => ({ base: 16 * (count - 1 - index), inner: rail + index * 13 });
  function describe(i) {
    if (i < rail) return { cell: Math.max(0, count - 1 - Math.floor(i / 16)), part: 'housing' };
    const j = (i - rail) % 13;
    return {
      cell: Math.floor((i - rail) / 13),
      part: j < 5 ? 'rear spring' : j > 7 ? 'front spring' : 'proof mass',
    };
  }
  return { count, pitch, h, rail, n, cell, describe };
}
export function accelerometer(p, axes, timing) {
  const spec = sensorSpec(p),
    { count, pitch, h, rail, n } = spec;
  const { frames } = timing;
  const moon = p.scene === 'moon',
    plate = p.scene === 'plate';
  const omega = (2 * Math.PI * p.spring) / 1000,
    limit = (pitch * p.travel) / 100;
  const g0 = -axes.direction * p.gravity * 0.001,
    g1 = (moon ? p.moonG : p.gravity) * 0.001;
  const wave = p.railSpeed / h;
  const x = new Float64Array(n),
    z = x.slice(),
    u = x.slice(),
    v = x.slice(),
    ax = x.slice(),
    az = x.slice();
  const home = x.slice(),
    mass = x.slice(),
    passed = new Uint8Array(n);
  const cells = Array.from({ length: count }, (_, i) => spec.cell(i));
  const peaks = new Float64Array(count),
    limited = new Uint8Array(count);
  const links = [],
    proof = 1.6;
  for (let i = 0; i < rail; i++) {
    mass[i] = 1;
    z[i] = -axes.height + i * h;
    if (i) links.push([i - 1, i, wave ** 2, 0.52 * wave]);
  }
  for (const { base, inner } of cells) {
    let prev = base + 1;
    for (let j = 0; j < 13; j++) {
      const i = inner + j,
        isMass = j >= 5 && j <= 7;
      mass[i] = isMass ? proof / 3 : proof * 0.006;
      z[i] = z[base + j + 2];
      home[i] = x[i] = isMass ? 0 : (j % 2 ? 1 : -1) * 0.135 * pitch;
      if (j === 6 || j === 7) links.push([prev, i, mass[i] * wave ** 2, 0.52 * wave * mass[i]]);
      else
        links.push([
          prev,
          i,
          3 * proof * omega ** 2,
          0.24 * Math.sqrt(3 * proof * omega ** 2 * mass[i]),
        ]);
      prev = i;
    }
    links.push([
      prev,
      base + 15,
      3 * proof * omega ** 2,
      0.24 * Math.sqrt(3 * proof * omega ** 2 * mass[prev]),
    ]);
  }
  // A flat link table keeps the substep loop allocation-free.
  const bonds = Float64Array.from(links.flat());
  v.fill(moon ? 0 : axes.approachSpeed);
  for (let i = 0; i < n; i++) x[i] += axes.offset;
  const gate = aperture(p, axes, x, z, u, v, passed);
  const wind = airField(p, axes);
  const collide = contacts(
    p,
    { x: x.subarray(0, rail), z: z.subarray(0, rail) },
    h,
    wave * wave,
    wave * 0.5,
  );
  const coast = flight(p, axes, timing, x, z, u, v, mass, 0);
  const closing = axes.height / axes.sweep;
  let pairs = 0,
    peakPairs = 0,
    frame = 0,
    total = 0,
    hit = false,
    passedMass = 0;
  const fullMass = mass.reduce((a, b) => a + b);
  function step(events, dt, elapsed) {
    const air = moon ? 1 - Math.exp(-p.air * dt) : 0;
    ax.fill(0);
    az.fill(0);
    pairs = collide(u, v, ax, az, passed);
    peakPairs = Math.max(peakPairs, pairs);
    for (let j = 0; j < bonds.length; j += 4) {
      const i = bonds[j],
        k = bonds[j + 1],
        stiff = bonds[j + 2],
        drag = bonds[j + 3];
      const delta = z[k] - z[i];
      let force = (delta - h) * stiff + (v[k] - v[i]) * drag;
      // Coil turns resist being compressed through one another.
      if (delta < h * 0.15)
        force += Math.min(mass[i], mass[k]) * wave * wave * (delta - h * 0.15) * 0.45;
      az[i] += force;
      az[k] -= force;
      if (k < rail && i < rail) {
        const shear = (x[k] - x[i]) * stiff + (u[k] - u[i]) * drag;
        ax[i] += shear;
        ax[k] -= shear;
      }
    }
    for (let index = 0; index < count; index++) {
      const { base, inner } = cells[index];
      // Transverse guides couple each part to its local section of casing.
      for (let j = 0; j < 13; j++) {
        const i = inner + j,
          k = base + 2 + j;
        const guide =
          mass[i] * (wave * wave * 0.18 * (x[k] - x[i] + home[i]) + 0.42 * wave * (u[k] - u[i]));
        ax[i] += guide;
        ax[k] -= guide;
      }
      const mid = inner + 6,
        track = base + 8;
      const off = z[mid] - z[track],
        speed = v[mid] - v[track];
      let force = 2 * proof * p.damping * omega * speed;
      if (Math.abs(off) > limit) {
        limited[index] = 1;
        force +=
          proof * (0.08 * wave * wave * (off - Math.sign(off) * limit) + 0.16 * wave * speed);
      }
      for (let j = -1; j <= 1; j++) {
        az[mid + j] -= force / 3;
        az[track + j] += force / 3;
      }
      peaks[index] = Math.max(peaks[index], Math.min(limit, Math.abs(off)) * omega * omega * 1000);
    }
    const baseZ = Math.min(0, axes.sweep * elapsed - axes.height);
    const stopped = elapsed > closing && elapsed - dt <= closing;
    for (let i = 0; i < n; i++) {
      const out = passed[i],
        startZ = z[i];
      u[i] += dt * (ax[i] / mass[i] + (out ? g1 * axes.cos : 0));
      v[i] += dt * (az[i] / mass[i] + (out ? -g1 * axes.sin : g0));

      // The case intercepts the air. Applying drag to enclosed components
      // as well would accelerate the proof mass without loading its springs.
      if (moon && i < rail) wind(i, x, z, u, v, out, air);
      const supported = !out && (axes.sweep || moon);
      if (supported && z[i] + v[i] * dt < baseZ)
        v[i] = Math.max(elapsed > closing ? 0 : axes.sweep, v[i]);
      const width = i < rail ? 0.53 * pitch : home[i] === 0 ? 0.3 * pitch : h * 0.28;
      if (
        (out || z[i] + v[i] * dt < 0) &&
        Math.abs(x[i]) + Math.abs(u[i] * dt) + width < axes.half
      ) {
        x[i] += u[i] * dt;
        z[i] += v[i] * dt;
        if (supported) z[i] = Math.max(baseZ, z[i]);
      } else if (
        gate.move(
          i,
          dt,
          elapsed,
          width,
          i < rail ? h * 0.5 : 0,
          events,
          supported ? baseZ : -Infinity,
        )
      ) {
        total++;
        passedMass += mass[i];
      }
      if (passed[i] && z[i] < 0 && (!out || startZ >= 0)) gate.supportExit(i, !out);
      if (stopped && !passed[i] && z[i] > 0) v[i] -= axes.sweep;
      if (
        plate &&
        passed[i] &&
        Math.abs(x[i]) < axes.half + width &&
        z[i] >= Math.max(p.size, p.stop)
      ) {
        z[i] = Math.max(p.size, p.stop);
        v[i] = Math.min(v[i], 0);
        hit = true;
      }
    }
  }
  // On the horizontal guide every unloaded spring and housing node has
  // identical velocity. Translate exactly until the nose can touch a rim.
  const guided = p.scene === 'chase' && p.fast;
  const clearance = p.gap - h * 0.5 - axes.rim * 0.12;
  const freeUntil =
    !guided || clearance <= 0
      ? 0
      : axes.approachSpeed <= 0
        ? Infinity
        : clearance / axes.approachSpeed;
  const advance = scheduler(timing, n, step, (t, dt) => {
    if (t < freeUntil) {
      const span = Math.min(dt, freeUntil - t);
      for (let i = 0; i < n; i++) z[i] += axes.approachSpeed * span;
      return span;
    }
    return total === n && coast(t, dt);
  });
  function sample() {
    if (frame >= frames) return null;
    const events = [];
    const t = timing.timeAt(frame),
      cruising = advance(t, events);
    const data = new Float32Array(n * 4);
    let wx = 0,
      wz = 0;
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(x[i] + z[i] + u[i] + v[i]) || Math.abs(z[i]) + Math.abs(x[i]) > 1e10)
        throw Error('The sensor exceeded its stable range. Lower speed or use fewer cells.');
      data[4 * i] = x[i];
      data[4 * i + 1] = z[i];
      data[4 * i + 3] = passed[i];
      if (passed[i]) {
        wx += mass[i] * u[i];
        wz += mass[i] * v[i];
      }
    }
    const offsets = cells.map(({ base, inner }) =>
      Math.max(-limit, Math.min(limit, z[inner + 6] - z[base + 8])),
    );
    const readings = offsets.map((d) => -omega * omega * d * 1000);
    for (let k = 0; k < count; k++) peaks[k] = Math.max(peaks[k], Math.abs(readings[k]));
    const along = total ? wx / passedMass : 0,
      normal = total ? wz / passedMass : 0;
    const tangent = total ? along + p.slide : 0;

    return {
      frame: frame++,
      t,
      data,
      total,
      events,
      normal,
      tangent,
      hit,
      rimHits: gate.contacts,
      faceHits: gate.faceHits,
      pairs,
      peakPairs,
      coast: cruising,
      peak: 0,
      fraction: total === n ? 1 : passedMass / fullMass,
      relativeSpeed: Math.hypot(along, normal),
      localSpeed: Math.hypot(tangent, normal),
      speed: total ? Math.hypot(...axes.outgoing(along, normal)) : 0,
      crossingSpeed: gate.crossingSpeed,
      width: pitch,
      clipped: limited.some(Boolean),
      limited: limited.slice(),
      offsets,
      readings,
      peaks: peaks.slice(),
      reading: readings[0],
      offset: offsets[0],
    };
  }
  return { sample, n, timing };
}
