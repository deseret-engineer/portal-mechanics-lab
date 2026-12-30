import { latticeKernel } from './lattice.js';
import { aperture } from './portal.js';
import { contacts } from './contact.js';
import { canShell } from './can.js';
import { flight, scheduler } from './flight.js';
import { accelerometer } from './sensor.js';
import { geometry, plan, airField } from './geometry.js';
import { particles } from './particles.js';

// Millimetres, milliseconds, unit particle masses. 1 mm/ms = 1 m/s.
// Springs across the seam are evaluated on the unfolded portal plane.
export function simulation(p, accelerate = true) {
  const axes = geometry(p),
    timing = plan(p);
  if (p.object === 'sensor') return accelerometer(p, axes, timing);
  const { h, frames } = timing;
  const body = particles(p, h);
  const wave = timing.materialSpeed / h,
    k = wave * wave,
    c = p.drag * wave;
  const fast = accelerate && latticeKernel(p, body, h, k, c);
  const { x, z, from, to, length, diagonal } = body;
  for (let i = 0; i < x.length; i++) x[i] += axes.offset;
  const n = x.length;
  const { u, v, fx, fz, strain, transferred, rest, factors } = fast || {
    u: new Float64Array(n),
    v: new Float64Array(n),
    fx: new Float64Array(n),
    fz: new Float64Array(n),
    strain: new Float64Array(n),
    transferred: new Uint8Array(n),
    rest: length.slice(),
    factors: Float64Array.from(diagonal, (d) => (d ? p.shear : 1)),
  };
  const sand = p.object === 'sand',
    moon = p.scene === 'moon';
  const impact = p.scene === 'plate';
  const can = p.object === 'can';
  let collide = fast && !sand ? null : contacts(p, body, h, k, c);
  const springs = fast ? fast.kernel.springs : springForces;
  const shell = can ? canShell(p, body, h, k, c) : null;
  const gate = aperture(p, axes, x, z, u, v, transferred);
  const wind = airField(p, axes);
  const coast = flight(p, axes, timing, x, z, u, v, null, h / 2, () => {
    pairs = collide(u, v, fx, fz, transferred, true);
    peakPairs = Math.max(peakPairs, pairs);
    if (pairs) collide(u, v, fx, fz, transferred, true);
  });
  let pairs = 0,
    peakPairs = 0;
  const yieldRatio = p.yieldAt / 100;
  const minRatio = p.minLength / 100,
    maxRatio = p.maxLength / 100;
  const sourceGravity = -axes.direction * 0.001 * p.gravity;
  const exitGravity = -0.001 * (moon ? p.moonG : p.gravity);
  const radius = h * 0.5;
  const barrier = Math.max(0, p.stop - radius);
  let hit = false,
    total = 0,
    frame = 0;
  v.fill(moon ? 0 : axes.approachSpeed);

  // A bond between the two spaces must pass through the clear opening.
  // If the straight segment would pierce the post, take the shortest
  // two-leg route via the lip. The post supplies the change of direction.
  // Only tension wraps round a corner. Slack links cannot pull the tail
  // into the solid rim, and local contact still handles compression.
  function edgeTension(e, i, j) {
    const zi = Math.abs(z[i]),
      zj = Math.abs(z[j]);
    const sum = zi + zj;
    const crossing = sum ? (x[i] * zj + x[j] * zi) / sum : 0.5 * (x[i] + x[j]);
    if (Math.abs(crossing) <= clear) return false;
    const rim = Math.sign(crossing) * clear;
    const ai = rim - x[i],
      aj = rim - x[j],
      bi = -z[i],
      bj = -z[j];
    const di = Math.sqrt(ai * ai + bi * bi) || 1e-12,
      dj = Math.sqrt(aj * aj + bj * bj) || 1e-12;
    const extension = di + dj - rest[e];
    if (extension <= 0) return false;
    const rate = -(u[i] * ai + v[i] * bi) / di - (u[j] * aj + v[j] * bj) / dj;
    const force = Math.max(0, k * extension + c * rate) * factors[e];
    fx[i] += (force * ai) / di;
    fz[i] += (force * bi) / di;
    fx[j] += (force * aj) / dj;
    fz[j] += (force * bj) / dj;
    return true;
  }

  function internalForces(dt) {
    const split = total !== 0 && total !== n;
    const plastic = Math.min(1, p.flow * dt);
    fx.fill(0);
    fz.fill(0);
    if (!collide) {
      pairs = fast.kernel.contacts();
      // On extreme compaction, switch to the unbounded list on this step.
      if (pairs < 0) collide = contacts(p, body, h, k, c);
    }
    if (collide) pairs = collide(u, v, fx, fz, transferred);
    peakPairs = Math.max(peakPairs, pairs);
    if (shell) shell.apply(u, v, fx, fz, strain, plastic);
    // Keep the hot spring loop free of edge checks. Only split the
    // range for links whose path might wrap around a rim.
    let start = 0;
    if (nearRim && split && fast && !sand) {
      const count = fast.kernel.edges(from.length, clear, fast.pending.byteOffset);
      for (let j = 0; j < count; j++) {
        const e = fast.pending[j];
        if (start < e) springs(start, e, plastic);
        start = edgeTension(e, from[e], to[e]) ? e + 1 : e;
      }
    } else if (nearRim && split) {
      for (let e = 0; e < from.length; e++) {
        const i = from[e],
          j = to[e];
        if (
          transferred[i] !== transferred[j] &&
          (Math.abs(x[i]) > clear || Math.abs(x[j]) > clear)
        ) {
          if (start < e) springs(start, e, plastic);
          start = edgeTension(e, i, j) ? e + 1 : e;
        }
      }
    }
    if (start < from.length) springs(start, from.length, plastic);
  }

  function springForces(start, end, plastic) {
    for (let e = start; e < end; e++) {
      const i = from[e],
        j = to[e];
      const dx = x[j] - x[i],
        dz = z[j] - z[i];
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-12,
        inv = 1 / d,
        l = rest[e],
        dl = d - l;
      const extra = Math.abs(dl) - l * yieldRatio;
      if (extra > 0 && plastic) {
        const relaxed = l + Math.sign(dl) * extra * plastic;
        rest[e] = Math.min(maxRatio * length[e], Math.max(minRatio * length[e], relaxed));
        const deformation = Math.abs(rest[e] - l) / (8 * length[e]);
        strain[i] += deformation;
        strain[j] += deformation;
      }
      const rate = ((u[j] - u[i]) * dx + (v[j] - v[i]) * dz) * inv;
      const force = (k * dl + c * rate) * factors[e] * inv;
      fx[i] += force * dx;
      fx[j] -= force * dx;
      fz[i] += force * dz;
      fz[j] -= force * dz;
    }
  }

  const support = axes.sweep || moon;
  const closing = axes.height / axes.sweep;
  const floorLaunch = p.scene === 'floor';
  const front = Math.max(...z);
  const clear = axes.half - radius;
  const reach = radius + axes.rim * 0.12;
  let nearRim = false;
  const rebound = sand ? p.bounce / 100 : 0;
  function integrateGrid(events, dt, elapsed, sweep, floor, air, stopped) {
    const result = fast.kernel.advance(
      dt,
      exitGravity * axes.cos,
      exitGravity * axes.sin,
      sourceGravity,
      sweep,
      support ? floor : -Infinity,
      clear,
      reach,
      impact ? barrier : Infinity,
      axes.half + radius,
      air,
      p.speed,
      p.speed * p.jet * 0.01,
      axes.half,
      p.size * 2,
      stopped,
      sand ? Math.max(0, 1 - p.friction * c * dt) : 1,
      fast.pending.byteOffset,
    );
    nearRim = result < 0;
    const count = nearRim ? ~result : result;
    for (let j = 0; j < count; j++) {
      const i = fast.pending[j],
        outside = transferred[i],
        startZ = z[i];
      if (
        gate.move(i, dt, elapsed, radius, radius, events, !outside && support ? floor : -Infinity)
      )
        total++;
      if (transferred[i] && z[i] < 0 && (!outside || startZ >= 0)) gate.supportExit(i, !outside);
      if (Math.abs(x[i]) > clear) nearRim = true;
      if (stopped && !transferred[i] && z[i] > 0) v[i] -= axes.sweep;
      if (impact && transferred[i] && z[i] >= barrier && Math.abs(x[i]) <= axes.half + radius) {
        hit = true;
        z[i] = barrier;
        v[i] = Math.min(v[i], -rebound * v[i]);
        if (sand) u[i] *= Math.max(0, 1 - p.friction * c * dt);
      }
    }
  }
  function integrate(events, dt, elapsed) {
    internalForces(dt);
    nearRim = false;
    const sweep = elapsed > closing ? 0 : axes.sweep;
    const floor = Math.min(0, axes.sweep * elapsed - axes.height) + radius;
    const air = moon ? 1 - Math.exp(-p.air * dt) : 0;
    const stopped = elapsed > closing && elapsed - dt <= closing;
    if (fast) return integrateGrid(events, dt, elapsed, sweep, floor, air, stopped);
    for (let i = 0; i < n; i++) {
      const outside = transferred[i],
        startZ = z[i];
      u[i] += dt * (fx[i] - (outside ? exitGravity * axes.cos : 0));
      v[i] += dt * (fz[i] + (outside ? exitGravity * axes.sin : sourceGravity));

      if (moon) wind(i, x, z, u, v, outside, air);
      if (!outside && support && z[i] + v[i] * dt < floor) {
        // Support moves in unfolded coordinates until the press reaches it.
        v[i] = Math.max(sweep, v[i]);
        if (sand) u[i] *= Math.max(0, 1 - p.friction * c * dt);
      }
      if (
        (outside || (z[i] + v[i] * dt < 0 && (!support || floor < 0))) &&
        (Math.abs(x[i]) + Math.abs(u[i] * dt) < clear ||
          (outside && startZ > reach && startZ + dt * v[i] > reach))
      ) {
        x[i] += dt * u[i];
        z[i] += dt * v[i];
        if (!outside && support && z[i] < floor) z[i] = floor;
      } else if (
        gate.move(i, dt, elapsed, radius, radius, events, !outside && support ? floor : -Infinity)
      )
        total++;
      if (transferred[i] && z[i] < 0 && (!outside || startZ >= 0)) gate.supportExit(i, !outside);
      if (Math.abs(x[i]) > clear) nearRim = true;
      if (stopped && !transferred[i] && z[i] > 0) v[i] -= axes.sweep;
      if (impact && transferred[i] && z[i] >= barrier && Math.abs(x[i]) <= axes.half + radius) {
        hit = true;
        z[i] = barrier;
        v[i] = Math.min(v[i], -rebound * v[i]);
        if (sand) u[i] *= Math.max(0, 1 - p.friction * c * dt);
      }
    }
  }
  // Uniform approach has an analytic solution until the first contact.
  // For a lunar run it is valid only in the full-strength core of the
  // incoming flow. Partial airflow, contact and cohesion need substeps.
  const core = x.every((X) => Math.abs(X) <= axes.half * 0.75);
  const terminal = Math.max(0, p.speed + sourceGravity / p.air);
  const initialFlight = p.fast && (!sand || !p.cohesion) && (!moon || core);
  const approach = (dt, v0) =>
    moon
      ? terminal * dt + ((terminal - v0) * Math.expm1(-p.air * dt)) / p.air
      : dt * (v0 + (floorLaunch ? 0.5 * sourceGravity * dt : 0));
  // When all particles fit inside the rim, the unloaded motion remains
  // uniform right to the plane. Solve that first time of impact instead
  // of applying a whole step of acceleration before interpolating it.
  const clearApproach = x.every((X) => Math.abs(X) < clear);
  const exactEntry = (moon || floorLaunch || p.scene === 'chase') && clearApproach;
  // Uniform, unforced translation is unchanged in B, and in A when
  // both portals are stationary and the object falls through the floor.
  // Solve every crossing in closed form only if no external force, plate,
  // rim or cohesive contact can disturb it. No velocity threshold.
  const uniform =
    initialFlight &&
    clearApproach &&
    !moon &&
    !impact &&
    p.gravity === 0 &&
    axes.approachSpeed > 0 &&
    (p.rule === 'B' || (p.rule === 'A' && floorLaunch && !p.slide))
      ? z.slice()
      : null;
  const runway = exactEntry ? -front : -front - reach;
  let traveled = 0,
    unloaded = initialFlight && runway > 0;
  function skip(t, dt, events) {
    if (uniform) {
      const end = t + dt;
      for (let i = 0; i < n; i++) {
        const arrival = -uniform[i] / axes.approachSpeed;
        if (!transferred[i] && arrival <= end) {
          gate.enter(i, arrival, events);
          total++;
        }
        z[i] = uniform[i] + axes.approachSpeed * end;
      }
      if (events.length > 1) events.sort((a, b) => a.time - b.time);
      return dt;
    }
    if (total === n) {
      pairs = 0;
      return coast(t, dt);
    }
    if (!unloaded) return false;
    const v0 = v[0];
    let distance = approach(dt, v0);
    const arrival = traveled + distance >= runway;
    if (arrival) {
      // Stop short of the earliest possible rim contact. This also
      // resolves the approach when a long frame straddles first contact.
      unloaded = false;
      let lo = 0,
        hi = dt;
      for (let n = 0; n < (exactEntry ? 52 : 30); n++) {
        const mid = (lo + hi) * 0.5;
        if (traveled + approach(mid, v0) < runway) lo = mid;
        else hi = mid;
      }
      dt = lo;
      if (!exactEntry && dt <= timing.dt) return false;
      distance = exactEntry ? runway - traveled : approach(dt, v0);
    }
    traveled += distance;
    const speed = moon
      ? terminal + (v0 - terminal) * Math.exp(-p.air * dt)
      : v0 + (floorLaunch ? sourceGravity * dt : 0);
    for (let i = 0; i < n; i++) {
      z[i] += distance;
      v[i] = speed;
      if (arrival && exactEntry && z[i] >= -1e-10) {
        z[i] = 0;
        gate.enter(i, t + dt, events);
        total++;
      }
    }
    return dt;
  }
  const advance = scheduler(timing, n, integrate, skip, () =>
    total === n && !sand ? timing.freeDt : timing.dt,
  );

  function sample() {
    if (frame >= frames) return null;
    const events = [];
    const t = timing.timeAt(frame);
    const cruising = advance(t, events) && total === n;
    const data = new Float32Array(n * 4);
    let peak = 0,
      sumU = 0,
      sumV = 0,
      minX = Infinity,
      maxX = -Infinity;
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(x[i] + z[i] + u[i] + v[i]) || Math.abs(x[i]) + Math.abs(z[i]) > 1e10)
        throw Error('The simulation diverged. Reduce the speed or the solver safety factor.');
      const index = i * 4;
      data[index] = x[i];
      data[index + 1] = z[i];
      data[index + 2] = strain[i];
      data[index + 3] = transferred[i];
      peak = Math.max(peak, strain[i]);
      minX = Math.min(minX, x[i]);
      maxX = Math.max(maxX, x[i]);
      if (transferred[i]) {
        sumU += u[i];
        sumV += v[i];
      }
    }
    const normal = total ? sumV / total : 0;
    const along = total ? sumU / total : 0;
    const speed = total ? Math.hypot(...axes.outgoing(along, normal)) : 0;
    const localSpeed = total ? Math.hypot(along + p.slide, normal) : 0;
    const relativeSpeed = total ? Math.hypot(along, normal) : 0;
    return {
      frame: frame++,
      spacing: h,
      shortening: shell?.shortening(),
      rim: body.rim,
      t,
      events,
      data,
      total,
      normal,
      speed,
      crossingSpeed: gate.crossingSpeed,
      peak,
      width: maxX - minX + h,
      fraction: total / n,
      localSpeed,
      relativeSpeed,
      tangent: total ? along + p.slide : 0,
      hit,
      rimHits: gate.contacts,
      faceHits: gate.faceHits,
      pairs,
      peakPairs,
      coast: cruising,
    };
  }
  return { sample, n, timing, accelerated: !!fast };
}
