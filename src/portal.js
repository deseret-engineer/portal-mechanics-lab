// Unfold the two portals into the same (tangent, normal) plane. Only the
// central segment joins the spaces. Each end has a finite collision post.
// The moving press and lunar mouth leave empty space beyond those posts.
// Floor launch has solid ground there. Contact uses the swept particle path.
export function aperture(p, axes, x, z, u, v, passed) {
  const { half, rim } = axes,
    outer = half + rim,
    floor = p.scene === 'floor';
  const touched = new Uint8Array(x.length);
  let contacts = 0,
    faceHits = 0;
  let firstTime = Infinity,
    crossingSpeed = null;
  const restitution = p.object === 'sand' ? p.bounce / 100 : 0;
  // Apply support after the crossing event. Only the incoming normal
  // component changes. The tangent and the saved velocity rule stay intact.
  function supportExit(i, fresh) {
    if (!axes.backing || z[i] >= 0 || v[i] >= 0) return;
    const at = x[i] - u[i] * (z[i] / v[i]);
    if (!fresh && Math.abs(at) > axes.backing) return;
    if (!(touched[i] & 2)) {
      touched[i] |= 2;
      faceHits++;
    }
    v[i] *= -restitution;
    z[i] *= -restitution;
  }
  function touch(i) {
    if (!(touched[i] & 1)) {
      touched[i] |= 1;
      contacts++;
    }
  }
  function move(i, dt, elapsed, rx, rz, events, support = -Infinity) {
    const x0 = x[i],
      z0 = z[i];
    let x1 = x0 + u[i] * dt,
      z1 = Math.max(support, z0 + v[i] * dt);
    const out = passed[i],
      inner = half - rx,
      end = outer + rx;
    const reach = rz + rim * 0.12;
    if (
      Math.min(z0, z1) <= reach &&
      Math.max(z0, z1) >= -reach &&
      (Math.abs(x0) >= inner || Math.abs(x1) >= inner)
    ) {
      // Swept AABB, expanded by this node's footprint. Resolve the first
      // face hit, so even a fast tangential trajectory cannot skip a cap.
      for (let sign = -1; sign <= 1; sign += 2) {
        const a = sign * x0,
          b = sign * x1;
        const far = floor && !out ? Infinity : end;
        if (Math.max(a, b) <= inner || Math.min(a, b) >= far) continue;
        const dx = b - a,
          dz = z1 - z0;
        const enterX = dx > 0 ? (inner - a) / dx : dx < 0 ? (far - a) / dx : -Infinity;
        const exitX = dx > 0 ? (far - a) / dx : dx < 0 ? (inner - a) / dx : Infinity;
        const enterZ = dz > 0 ? (-reach - z0) / dz : dz < 0 ? (reach - z0) / dz : -Infinity;
        const exitZ = dz > 0 ? (reach - z0) / dz : dz < 0 ? (-reach - z0) / dz : Infinity;
        if (Math.max(enterX, enterZ, 0) > Math.min(exitX, exitZ, 1)) continue;
        if (enterX > enterZ && enterX >= 0) {
          x1 = sign * (dx > 0 ? inner : far);
          u[i] = 0;
        } else {
          const front = z0 < 0 || (z0 === 0 && !out);
          z1 = front ? -reach : reach;
          v[i] = front ? Math.min(0, v[i]) : Math.max(0, v[i]);
        }
        touch(i);
      }
    }
    x[i] = x1;
    z[i] = z1;
    if (out || z0 > 0 || z1 < 0 || z1 <= z0) return false;
    const remainder = (dt * z1) / (z1 - z0);
    const at = x1 - ((x1 - x0) * remainder) / dt;
    if (Math.abs(at) > inner + 1e-9) return false;
    return enter(i, elapsed, events, at, remainder, inner, reach);
  }
  function enter(i, elapsed, events, at = x[i], remainder = 0, inner = Infinity, reach = 0) {
    const normalIn = v[i],
      tangentIn = u[i];
    const before = axes.incoming(tangentIn, normalIn, elapsed - remainder);
    [u[i], v[i]] = axes.cross(tangentIn, normalIn, elapsed - remainder);
    const after = axes.outgoing(u[i], v[i]);
    if (elapsed - remainder < firstTime) {
      firstTime = elapsed - remainder;
      crossingSpeed = Math.hypot(...after);
    }
    passed[i] = 1;
    events.push({ i, time: elapsed - remainder, at, before, after, normalIn, normalOut: v[i] });
    x[i] = at + u[i] * remainder;
    z[i] = v[i] * remainder;
    if (Math.abs(x[i]) > inner && Math.abs(z[i]) <= reach) {
      x[i] = Math.sign(x[i]) * inner;
      u[i] = 0;
      touch(i);
    }
    return true;
  }
  return {
    move,
    enter,
    supportExit,
    get crossingSpeed() {
      return crossingSpeed;
    },
    get faceHits() {
      return faceHits;
    },
    get contacts() {
      return contacts;
    },
  };
}
