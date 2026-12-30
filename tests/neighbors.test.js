import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contacts } from '../src/contact.js';
import { particles } from '../src/particles.js';
import { defaults } from '../src/settings.js';

for (const object of ['solid', 'tube'])
  test(
    object + ' broad phase matches exhaustive contact forces through folds and long translations',
    () => {
      const p = { ...defaults, object, resolution: 14, wall: 2 };
      const body = particles(p, 1),
        { x, z, row, column } = body,
        n = x.length;
      const zero = () => new Float64Array(n);
      const u = zero(),
        v = zero(),
        fx = zero(),
        fz = zero(),
        passed = new Uint8Array(n);
      const collide = contacts(p, body, 1, 100, 0);
      // The sheet folds back over itself. Opposing layers approach the contact
      // distance from beyond the neighbor list while the whole body translates.
      for (let frame = 0; frame < 35; frame++) {
        for (let i = 0; i < n; i++) {
          const side = column[i] >= 7 ? 1 : 0;
          x[i] =
            frame * 1031 +
            Math.min(column[i], 13 - column[i]) * 0.43 +
            Math.sin(i) * 0.04 +
            side * (2 - 0.12 * frame);
          z[i] = -frame * 1861 + row[i] * 0.44 + Math.cos(i) * 0.05;
          // Force distant groups to alias under the lattice hash.
          if (row[i] > 5) z[i] += 1.61 * 1024;
        }
        const expectedX = zero(),
          expectedZ = zero();
        let expected = 0;
        for (let i = 1; i < n; i++)
          for (let j = 0; j < i; j++) {
            if (Math.abs(row[i] - row[j]) <= 1 && Math.abs(column[i] - column[j]) <= 1) continue;
            const dx = x[i] - x[j],
              dz = z[i] - z[j],
              d = Math.hypot(dx, dz);
            if (d >= 0.91) continue;
            expected++;
            const force = (100 * (0.91 - d)) / d;
            expectedX[i] += dx * force;
            expectedZ[i] += dz * force;
            expectedX[j] -= dx * force;
            expectedZ[j] -= dz * force;
          }
        fx.fill(0);
        fz.fill(0);
        assert.equal(collide(u, v, fx, fz, passed), expected);
        for (let i = 0; i < n; i++) {
          assert.ok(Math.abs(fx[i] - expectedX[i]) < 1e-8);
          assert.ok(Math.abs(fz[i] - expectedZ[i]) < 1e-8);
        }
      }
    },
  );
