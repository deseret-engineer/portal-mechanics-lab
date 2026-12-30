// Save substeps in empty space. A rigid tail retains the center velocity,
// angular momentum and current shape. Free grains keep individual velocities.
// Return false before a possible obstacle so the regular solver takes over.
export function flight(p, axes, timing, x, z, u, v, mass, radius, relax) {
  const n = x.length,
    sand = p.object === 'sand',
    sensor = p.object === 'sensor';
  const moon = p.scene === 'moon',
    plate = p.scene === 'plate';
  const g = 0.001 * (moon ? p.moonG : p.gravity),
    gx = g * axes.cos,
    gz = -g * axes.sin;
  const wall = plate ? Math.max(p.stop, sensor ? p.size : 0) - radius : Infinity;
  const reach = axes.rim * 0.12 + radius,
    jet = moon && p.jet ? 2 * p.size : reach;
  const length = timing.h * (p.cohesion ? 1.16 : 1);
  let freeUntil = -1,
    checkAt = 0;
  // In uniform gravity the common motion cancels. Sweep the horizontal
  // bounds of each trajectory, then test time of impact only where both
  // axis projections overlap. A crowded sweep falls back to short steps.
  const order = sand ? Uint32Array.from({ length: n }, (_, i) => i) : null;
  const low = sand ? new Float64Array(n) : null,
    high = sand ? new Float64Array(n) : null;
  function safeUntil(t, horizon, bulk) {
    let best = horizon;
    for (let i = 0; i < n; i++) {
      const end = x[i] + (u[i] - bulk) * horizon;
      low[i] = Math.min(x[i], end);
      high[i] = Math.max(x[i], end) + length;
    }
    order.sort((a, b) => low[a] - low[b]);
    let budget = n * 350;
    for (let k = 0; k < n; k++) {
      const i = order[k],
        end = high[i];
      for (let m = k + 1; m < n; m++) {
        const j = order[m];
        if (low[j] > end) break;
        if (--budget === 0) return t;
        if (Math.abs(z[i] - z[j]) > length + best * Math.abs(v[i] - v[j])) continue;
        const a = x[i] - x[j],
          b = z[i] - z[j],
          du = u[i] - u[j],
          dv = v[i] - v[j];
        const dot = a * du + b * dv;
        const gap = a * a + b * b - length * length;
        if (gap < -1e-10) return t;
        if (dot >= 0) continue;
        const disc = dot * dot - (du * du + dv * dv) * gap;
        if (disc >= 0) best = Math.min(best, gap / (-dot + Math.sqrt(disc)));
        if (best < timing.dt) return t;
      }
    }
    return t + best;
  }
  return function coast(t, dt) {
    if (!p.fast || dt < timing.dt * 1.1 || (sand && (t < timing.window || p.cohesion)))
      return false;
    let X = 0,
      Z = 0,
      U = 0,
      V = 0,
      M = 0,
      lo = Infinity,
      hi = -Infinity;
    for (let i = 0; i < n; i++) {
      const m = mass ? mass[i] : 1;
      M += m;
      X += x[i] * m;
      Z += z[i] * m;
      U += u[i] * m;
      V += v[i] * m;
      lo = Math.min(lo, z[i]);
      hi = Math.max(hi, z[i]);
    }
    X /= M;
    Z /= M;
    U /= M;
    V /= M;
    let spin = 0,
      inertia = 0,
      extent = 0,
      spread = 0,
      lowV = V,
      highV = V;
    for (let i = 0; i < n; i++) {
      const a = x[i] - X,
        b = z[i] - Z,
        du = u[i] - U,
        dv = v[i] - V,
        rr = a * a + b * b,
        m = mass ? mass[i] : 1;
      extent = Math.max(extent, rr);
      spin += m * (a * dv - b * du);
      inertia += m * rr;
      spread = Math.max(spread, du * du + dv * dv);
      lowV = Math.min(lowV, v[i]);
      highV = Math.max(highV, v[i]);
    }
    // End a violent transient only in the extended tail. A sensor must
    // finish ringing first. Sand is never treated as a rigid body.
    if (
      !sand &&
      spread > (sensor ? 1e-12 : 0.0004) &&
      (sensor || t < Math.max(timing.window * 1.5, 8))
    )
      return false;
    const w = sensor || sand ? 0 : spin / (inertia || 1);
    const swing = Math.min(2, Math.abs(w * dt)) * Math.sqrt(extent);
    const min = lo - swing + Math.min(0, (sand ? lowV : V) * dt + 0.5 * gz * dt * dt);
    const max = hi + swing + Math.max(0, (sand ? highV : V) * dt);
    if ((min <= jet && max >= -reach) || max >= wall) {
      freeUntil = -1;
      return false;
    }
    let impulse = false;
    if (sand) {
      const limit = (timing.h * 0.16) / (Math.sqrt(spread) || 1e-12);
      if (dt > limit * 40 && t >= checkAt && freeUntil < t) {
        freeUntil = safeUntil(t, Math.min(timing.duration - t, dt * 3), U);
        checkAt = t + Math.max(limit * 50, 0.1);
      }
      if (freeUntil + 1e-9 < t + dt) {
        if (limit <= timing.dt) return false;
        dt = Math.min(dt, limit);
        impulse = true;
      }
    }
    const cos = Math.cos(w * dt),
      sin = Math.sin(w * dt);
    for (let i = 0; i < n; i++) {
      const a = x[i] - X,
        b = z[i] - Z;
      const dx = cos * a - sin * b,
        dz = sin * a + cos * b;
      x[i] = X + dx + ((sand ? u[i] : U) + gx * dt * 0.5) * dt;
      z[i] = Z + dz + ((sand ? v[i] : V) + gz * dt * 0.5) * dt;
      u[i] = (sand ? u[i] : U - w * dz) + gx * dt;
      v[i] = (sand ? v[i] : V + w * dx) + gz * dt;
    }
    if (impulse) {
      relax();
      freeUntil = -1;
    }
    return dt;
  };
}

// Charge actual force evaluations, never the length of a ballistic arc.
export function scheduler(timing, n, step, skip, limit = () => timing.dt) {
  let time = 0,
    work = 0;
  return (target, events) => {
    let coast = false;
    while (target - time > 1e-10) {
      const remaining = target - time;
      const interval = skip(time, remaining, events);
      if (interval) {
        if (interval === true || interval === remaining) {
          time = target;
          coast = true;
          break;
        }
        time += interval;
        work += n;
        if (work > 650000000) throw Error('Step limit reached. Reduce resolution or run time.');
        continue;
      }
      // End each block on a subdivision of the target. Avoid a tiny
      // last step on every sample, which distorts contact damping.
      const maxDt = limit();
      const subdivisions = Math.max(1, Math.ceil(remaining / maxDt - 1e-9));
      const steps = Math.min(128, subdivisions);
      const dt = remaining / subdivisions;
      work += steps * n;
      if (work > 650000000) throw Error('Step limit reached. Reduce resolution or run time.');
      for (let j = 0; j < steps; j++) {
        time += dt;
        step(events, dt, time);
      }
    }
    return coast;
  };
}
