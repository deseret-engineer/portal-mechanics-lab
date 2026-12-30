// An open meridian, traced from the left edge of the drinking hole around
// both shoulders and the concave base to the other edge of the hole.
// Coordinates are fractions of height, measured down from the leading lid.
export function canSection(p, h) {
  const profile = [
    [0.025, 0.024],
    [-0.183, 0.024],
    [-0.203, 0.029],
    [-0.216, 0],
    [-0.231, 0],
    [-0.229, 0.035],
    [-0.233, 0.057],
    [-0.248, 0.08],
    [-0.266, 0.103],
    [-0.271, 0.13],
    [-0.271, 0.895],
    [-0.267, 0.918],
    [-0.237, 0.96],
    [-0.226, 0.992],
    [-0.216, 1],
    [-0.195, 1],
    [-0.183, 0.977],
    [-0.157, 0.959],
    [-0.115, 0.946],
    [-0.055, 0.937],
    [0, 0.935],
  ];
  for (let i = 19; i > 0; i--) profile.push([-profile[i][0], profile[i][1]]);
  profile.push([0.132, 0.024]);
  const arc = [0];
  for (let i = 1; i < profile.length; i++)
    arc.push(
      arc[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]),
    );
  // Match both walls at equal heights. The opening is off-center,
  // so the two pieces of the lid need different numbers of segments.
  const span = p.size - h;
  const steps = (a, b) => Math.max(1, Math.round(((arc[b] - arc[a]) * span) / h));
  const start = steps(0, 1),
    sideCount = steps(1, 20);
  const end = start + 2 * sideCount,
    count = end + steps(39, 40) + 1;
  const rings = [],
    lid = [],
    foot = [];
  let lip = start;
  const x = new Float64Array(count),
    z = x.slice(),
    gauge = x.slice();
  const from = new Int32Array(count - 1),
    to = from.slice(),
    length = new Float64Array(count - 1);
  let j = 1;
  for (let i = 0; i < count; i++) {
    const s =
      i < start
        ? (arc[1] * i) / start
        : i > end
          ? arc[39] + ((arc[40] - arc[39]) * (i - end)) / (count - end - 1)
          : arc[1] + ((arc[39] - arc[1]) * (i - start)) / (2 * sideCount);
    while (j < arc.length - 1 && arc[j] < s) j++;
    const a = profile[j - 1],
      b = profile[j],
      f = (s - arc[j - 1]) / (arc[j] - arc[j - 1]);
    const y = a[1] + (b[1] - a[1]) * f;
    // Small wall waviness seeds buckling. The rolled seam and foot resist
    // bending more strongly than the thin drawn sidewall.
    const side = y > 0.125 && y < 0.9;
    if (i >= start && i < start + sideCount && y < 0.04 && z[lip] < -p.gap - h / 2 - y * span)
      lip = i;
    if (y < 0.067) lid.push(i);
    if (y > 0.932) foot.push(i);
    if (i >= start && i < start + sideCount && y > 0.054 && y < 0.955)
      rings.push(i, end - (i - start));
    x[i] =
      (a[0] +
        (b[0] - a[0]) * f +
        (side ? 0.0013 * Math.sin(36 * s) + 0.00065 * Math.cos(59 * s) : 0)) *
      span;
    z[i] = -p.gap - h / 2 - y * span;
    gauge[i] = side ? 1 : y < 0.04 || y > 0.945 ? 3 : 1.85;
    if (i) {
      from[i - 1] = i - 1;
      to[i - 1] = i;
      length[i - 1] = Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]);
    }
  }
  // The lowest sampled point sits exactly on the support.
  const dz = -p.size - p.gap + h / 2 - Math.min(...z);
  for (let i = 0; i < count; i++) z[i] += dz;
  return {
    x,
    z,
    from,
    to,
    length,
    diagonal: new Uint8Array(count - 1),
    gauge,
    rings: Uint16Array.from(rings),
    lid,
    foot,
    rim: [lip, end - (lip - start)],
  };
}

// Discrete bending energy at each hinge. The lever arms are the gradients
// of the signed turning angle, so these three forces sum to zero and their
// net torque vanishes. Plastic rotation changes the hinge's preferred angle.
export function hinges(p, body, h, k, c) {
  const { x, z, gauge } = body,
    target = new Float64Array(x.length);
  const turn = (a, b, d, e) => Math.atan2(a * e - b * d, a * d + b * e);
  for (let i = 1; i < x.length - 1; i++)
    target[i] = turn(x[i] - x[i - 1], z[i] - z[i - 1], x[i + 1] - x[i], z[i + 1] - z[i]);
  const yieldAngle = (p.bend * Math.PI) / 180,
    floor = h * h * 0.12;
  return (u, v, fx, fz, strain, plastic) => {
    for (let i = 1; i < x.length - 1; i++) {
      const j = i - 1,
        l = i + 1,
        a = x[i] - x[j],
        b = z[i] - z[j],
        d = x[l] - x[i],
        e = z[l] - z[i];
      const left = 1 / Math.max(floor, a * a + b * b),
        right = 1 / Math.max(floor, d * d + e * e);
      const ax = -b * left,
        az = a * left,
        bx = -e * right,
        bz = d * right;
      let angle = turn(a, b, d, e) - target[i];
      if (angle > Math.PI) angle -= 2 * Math.PI;
      if (angle < -Math.PI) angle += 2 * Math.PI;
      const rate =
        ax * (u[j] - u[i]) + az * (v[j] - v[i]) + bx * (u[l] - u[i]) + bz * (v[l] - v[i]);
      const g = gauge[i],
        yieldAt = yieldAngle * Math.sqrt(g);
      if (Math.abs(angle) > yieldAt) {
        const delta = (angle - Math.sign(angle) * yieldAt) * plastic;
        target[i] += delta;
        strain[i] += Math.abs(delta) * 0.09;
      }
      const moment =
        -h * h * (Math.min(0.112, 0.018 * p.shell * p.shell * g) * k * angle + 0.055 * c * rate);
      fx[j] += moment * ax;
      fz[j] += moment * az;
      fx[l] += moment * bx;
      fz[l] += moment * bz;
      fx[i] -= moment * (ax + bx);
      fz[i] -= moment * (az + bz);
    }
  };
}

// A section through the drinking hole looks split, but the surrounding
// panel and the rolled seam still share load. Fit an independent elastic
// frame to each end. Remove translation and best-fit rotation before
// computing strain. Damping acts only on non-rigid motion, so neither
// term adds net force or torque, even when the can is tumbling.
function endPanel(indices, x, z, k, c) {
  const n = indices.length;
  const X = Float64Array.from(indices, (i) => x[i]);
  const Z = Float64Array.from(indices, (i) => z[i]);
  const mx = X.reduce((a, b) => a + b) / n,
    mz = Z.reduce((a, b) => a + b) / n;
  for (let j = 0; j < n; j++) {
    X[j] -= mx;
    Z[j] -= mz;
  }
  return (u, v, fx, fz) => {
    let cx = 0,
      cz = 0,
      U = 0,
      V = 0;
    for (let j = 0; j < n; j++) {
      const i = indices[j];
      cx += x[i];
      cz += z[i];
      U += u[i];
      V += v[i];
    }
    cx /= n;
    cz /= n;
    U /= n;
    V /= n;
    let dot = 0,
      cross = 0,
      spin = 0,
      inertia = 0;
    for (let j = 0; j < n; j++) {
      const i = indices[j],
        a = x[i] - cx,
        b = z[i] - cz;
      dot += X[j] * a + Z[j] * b;
      cross += X[j] * b - Z[j] * a;
      inertia += a * a + b * b;
      spin += a * (v[i] - V) - b * (u[i] - U);
    }
    const mag = Math.sqrt(dot * dot + cross * cross);
    const cs = mag ? dot / mag : 1,
      sn = mag ? cross / mag : 0,
      omega = spin / (inertia || 1);
    for (let j = 0; j < n; j++) {
      const i = indices[j],
        a = x[i] - cx,
        b = z[i] - cz;
      fx[i] += k * (cs * X[j] - sn * Z[j] - a) - c * (u[i] - U + omega * b);
      fz[i] += k * (sn * X[j] + cs * Z[j] - b) - c * (v[i] - V - omega * a);
    }
  };
}

// A reduced cylindrical shell. Each pair of opposite wall samples stands
// for a circumference in the uncut can. Its fractional change in diameter
// approximates hoop strain. These are internal forces, never solid rods
// or collision surfaces inside the open, unpressurized cavity.
export function canShell(p, body, h, k, c) {
  const { x, z, rings, lid, foot, gauge } = body;
  const bend = hinges(p, body, h, k, c);
  const endK = 0.22 * p.ends,
    endC = 0.9 * Math.sqrt(p.ends);
  const top = endPanel(lid, x, z, endK * k, endC * c);
  const base = endPanel(foot, x, z, endK * k, endC * c);
  const initial = new Float64Array(rings.length / 2),
    stiffness = initial.slice(),
    damping = initial.slice();
  for (let j = 0; j < initial.length; j++) {
    const a = rings[2 * j],
      b = rings[2 * j + 1];
    const D = (initial[j] = Math.hypot(x[a] - x[b], z[a] - z[b]));
    // The radial frequency scales with wave speed over radius, independent
    // of axial discretization. Limit it at very coarse resolutions.
    const ratio = Math.min(0.35, 2 * p.hoop * gauge[a] * (h / D) ** 2);
    stiffness[j] = k * ratio;
    damping[j] = c * Math.sqrt(ratio);
  }
  const rest = initial.slice();
  const hoopYield = p.yieldAt * 0.01;
  function apply(u, v, fx, fz, strain, plastic) {
    bend(u, v, fx, fz, strain, plastic);
    if (p.ends) {
      top(u, v, fx, fz);
      base(u, v, fx, fz);
    }
    if (!p.hoop) return;
    for (let j = 0; j < initial.length; j++) {
      const a = rings[2 * j],
        b = rings[2 * j + 1],
        dx = x[b] - x[a],
        dz = z[b] - z[a];
      const d = Math.sqrt(dx * dx + dz * dz) || 1e-12;
      const growth = d - rest[j],
        rate = ((u[b] - u[a]) * dx + (v[b] - v[a]) * dz) / d;
      // Flattening can ovalize a ring, while expansion must stretch it.
      // Yield retains a local dent. A residual elastic term keeps folded
      // walls from completely losing their circumferential stiffness.
      const excess = Math.abs(growth) - initial[j] * hoopYield;
      if (excess > 0 && plastic) {
        const delta = Math.sign(growth) * excess * plastic * 0.15;
        rest[j] += delta;
        const eps = Math.abs(delta) / initial[j];
        strain[a] += eps;
        strain[b] += eps;
      }
      const extension = 0.65 * growth + 0.35 * (d - initial[j]);
      const force = (stiffness[j] * extension * (extension < 0 ? 0.55 : 1) + damping[j] * rate) / d;
      const px = force * dx,
        pz = force * dz;
      fx[a] += px;
      fz[a] += pz;
      fx[b] -= px;
      fz[b] -= pz;
    }
  }
  function separation() {
    let X = 0,
      Z = 0;
    for (const i of lid) {
      X += x[i] / lid.length;
      Z += z[i] / lid.length;
    }
    for (const i of foot) {
      X -= x[i] / foot.length;
      Z -= z[i] / foot.length;
    }
    return Math.hypot(X, Z);
  }
  const length = separation();
  return { apply, shortening: () => 100 * (1 - separation() / length) };
}
