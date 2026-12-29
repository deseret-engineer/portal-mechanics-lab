import { geometry, plan } from './geometry.js';
import { particles, diskForces } from './particles.js';

// Millimetres, milliseconds, unit particle masses. 1 mm/ms = 1 m/s.
// Springs across the seam are evaluated on the unfolded portal plane.
export function simulation(p) {
  const axes = geometry(p),
    timing = plan(p);
  const { dt, h, frames, iterations, interval } = timing;
  const { x, z, from, to, length, diagonal } = particles(p, h);
  const n = x.length,
    rest = length.slice();
  const u = new Float64Array(n),
    v = u.slice(),
    fx = u.slice(),
    fz = u.slice(),
    strain = u.slice();
  const transferred = new Uint8Array(n);
  const sand = p.object === 'sand',
    sensor = p.object === 'sensor',
    moon = p.scene === 'moon';
  const impact = p.scene === 'plate',
    massTravel = (p.travel * p.size) / 100;
  const omega = (Math.PI * 2 * p.spring) / 1000;
  const wave = p.stiffness / h,
    k = wave * wave,
    c = p.drag * wave;
  const collide = sand || p.object === 'can' ? diskForces(n, h, k, c, sand ? p.friction : 0) : null;
  const yieldRatio = p.yieldAt / 100,
    plastic = Math.min(1, p.flow * dt);
  const minRatio = p.minLength / 100,
    maxRatio = p.maxLength / 100;
  const sourceGravity = -axes.direction * 0.001 * p.gravity;
  const exitGravity = -0.001 * (moon ? p.moonG : p.gravity);
  const radius = sensor ? p.size * 0.5 : h * 0.5;
  const barrier = sensor ? Math.max(p.stop, radius) - radius : Math.max(0, p.stop - radius);
  const airResponse = 1 - Math.exp(-p.air * dt);
  let elapsed = 0,
    offset = 0,
    relative = 0,
    hit = false,
    clipped = false,
    total = 0,
    frame = 0;
  v.fill(moon ? 0 : p.speed);

  function internalForces() {
    fx.fill(0);
    fz.fill(0);
    if (collide) collide(x, z, u, v, fx, fz);
    for (let e = 0; e < from.length; e++) {
      const i = from[e],
        j = to[e],
        dx = x[j] - x[i],
        dz = z[j] - z[i];
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-12,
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
      const rate = ((u[j] - u[i]) * dx + (v[j] - v[i]) * dz) / d;
      const force = ((k * dl + c * rate) * (diagonal[e] ? p.shear : 1)) / d;
      fx[i] += force * dx;
      fx[j] -= force * dx;
      fz[i] += force * dz;
      fz[j] -= force * dz;
    }
  }

  function integrate(events) {
    elapsed += dt;
    internalForces();
    const floor = axes.sweep * elapsed - axes.height + radius;
    for (let i = 0; i < n; i++) {
      const outside = transferred[i];
      const gravity = outside ? exitGravity * axes.sin : sourceGravity;
      // A spring measures non-gravitational acceleration of the casing.
      let freeVelocity = v[i] + gravity * dt;
      u[i] += dt * (fx[i] - (outside ? exitGravity * axes.cos : 0));
      v[i] = freeVelocity + dt * fz[i];
      if (!outside && moon) v[i] += (p.speed - v[i]) * airResponse;
      x[i] += dt * u[i];
      z[i] += dt * v[i];
      if (!outside && (axes.sweep || moon) && z[i] < floor) {
        z[i] = floor;
        v[i] = Math.max(axes.sweep, v[i]);
        if (sand) u[i] *= Math.max(0, 1 - p.friction * c * dt);
      }
      if (!outside && z[i] >= 0) {
        const before = axes.incoming(u[i], v[i]);
        const normalIn = v[i];
        [u[i], v[i]] = axes.cross(u[i], v[i]);
        const after = axes.outgoing(u[i], v[i]);
        if (sensor && p.rule !== 'B') {
          freeVelocity = before[0] * axes.cos + before[1] * axes.sin + (freeVelocity - normalIn);
        }
        // A transfer is a single event, even for a negative outgoing normal.
        transferred[i] = 1;
        total++;
        events.push({ i, time: elapsed, before, after, normalIn, normalOut: v[i] });
      }
      if (impact && transferred[i] && z[i] >= barrier) {
        hit = true;
        z[i] = barrier;
        v[i] = Math.min(0, v[i]);
        if (sand) u[i] *= Math.max(0, 1 - p.friction * c * dt);
      }
      if (sensor) {
        relative +=
          freeVelocity - v[i] - dt * (omega * omega * offset + 2 * p.damping * omega * relative);
        offset += dt * relative;
        if (Math.abs(offset) > massTravel) {
          clipped = true;
          relative = 0;
          offset = Math.sign(offset) * massTravel;
        }
      }
    }
  }

  function sample() {
    if (frame >= frames) return null;
    const events = [];
    if (frame > 0) for (let j = 0; j < iterations; j++) integrate(events);
    const t = frame * interval;
    const data = new Float32Array(n * 4);
    let peak = 0,
      sumU = 0,
      sumV = 0,
      minX = Infinity,
      maxX = -Infinity;
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(x[i] + z[i] + u[i] + v[i]) || Math.abs(x[i]) + Math.abs(z[i]) > 1e7)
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
    const speed = total ? Math.hypot(sumU / total + p.slide, normal) : 0;
    return {
      frame: frame++,
      t,
      events,
      data,
      total,
      normal,
      speed,
      peak,
      width: maxX - minX + h,
      offset,
      reading: -offset * omega * omega * 1000,
      hit,
      clipped,
    };
  }
  return { sample, n, timing };
}
