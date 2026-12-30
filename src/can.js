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
  const span = p.size - h,
    count = Math.ceil((arc.at(-1) * span) / h) + 1;
  const x = new Float64Array(count),
    z = x.slice(),
    gauge = x.slice();
  const from = new Int32Array(count - 1),
    to = from.slice(),
    length = new Float64Array(count - 1);
  let j = 1;
  for (let i = 0; i < count; i++) {
    const s = (arc.at(-1) * i) / (count - 1);
    while (j < arc.length - 1 && arc[j] < s) j++;
    const a = profile[j - 1],
      b = profile[j],
      f = (s - arc[j - 1]) / (arc[j] - arc[j - 1]);
    const y = a[1] + (b[1] - a[1]) * f;
    // Small wall waviness seeds buckling. The rolled seam and foot resist
    // bending more strongly than the thin drawn sidewall.
    const side = y > 0.125 && y < 0.9;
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
  return { x, z, from, to, length, diagonal: new Uint8Array(count - 1), gauge };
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
