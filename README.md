# Portal Debate

What happens when a moving portal sweeps over a stationary object? This browser simulator lets you compare three possible answers on the same clock, then inspect what happens to each particle.

**[Download the simulator](https://github.com/deseret-engineer/Portal-debate-sim/raw/refs/heads/main/index.html)** and open `index.html` in a modern browser. The file includes the renderer, solver and worker. It runs offline without a server or runtime dependencies.

![Moving press with a partially transferred solid square, speed graph and experiment controls](docs/preview.png)

## Try it

1. Pick **Moving press** and **Square**. Use **First crossing** to see the top row reach the orange entrance. Until contact, the square should stay on the support.
2. Click **Compare**. The three exits run at the same simulated time with the same initial conditions. Select any case to return to its full view.
3. Set **Blue portal slide** to 30 m/s. Switch between A and C. Click a particle to read its horizontal and vertical velocity before and after crossing.
4. Use **Try a setup** to crush an empty soda can, entrain a sand pile in air flowing toward a lunar exit, or stop a spring accelerometer.

| Rule | At the instant of crossing |
| --- | --- |
| **A · Platform** | Keep the velocity vector in the original room. A falling particle keeps falling, even if that takes it behind the exit plane. |
| **B · Object** | Carry the relative velocity field through the portal rotation. In the object's rotated frame, the velocity differences between its parts are preserved. |
| **C · Blue exit** | Start at rest relative to the exit. If the blue opening moves, the particle moves with it. |

These rules only apply at transfer. Bonds, collisions, gravity and air can change the observed velocity afterward. The graph shows the speed of the center of mass of the particles already through by default. Use its menu to choose another measurement.

![Synchronized comparison of the three portal rules](docs/comparison.png)

## Controls

- Click the graph or scrub the timeline to seek. Space plays or pauses when focus is outside a control. The left and right arrows step one frame.
- **Loop length** sets real seconds at 1×, including the end hold. **More settings → Timing and precision** controls simulated milliseconds, sampling and solver resolution.
- The square defaults to 80 × 80 particles. Settings support 12–160 particles per side and speeds up to 2,000 m/s. Large runs can take longer to calculate than to play. The simulator rejects combinations above its work budget.
- **Save** and **Load** use local JSON files in the Portal Debate 1 format. They contain settings, comparison mode and playback rate. No settings are uploaded.
- Switching scenarios selects a starting exit angle and preserves the active rule. The three example buttons load complete presets.

## What is modeled

The 2D solver uses millimetres and milliseconds, so one millimetre per millisecond equals one metre per second. The source and destination have separate local tangent and normal axes. The equations live in [geometry.js](src/geometry.js). The vertical axis points up until coordinates are converted to screen pixels.

The square, tube and can use a lattice of unit masses linked by damped springs. Bonds beyond yield can change rest length. The color scale estimates accumulated permanent bond change at a particle, divided by eight. The can and loose sand use disk contact. A spatial hash limits contact checks to nearby cells. The sensor transfers at the center of its housing and integrates the axial displacement of a damped proof mass with travel stops. Its reading is inferred from spring displacement.

This is a teaching model for hypothetical rules. There is no experimental calibration, fracture model or fluid solver. The Moon scenario uses a prescribed air stream on the entrance side and reduced gravity at the exit. Each particle crosses an infinite plane at most once. Connected particles on opposite sides still interact in unfolded coordinates. Only the crush plate acts as an exit obstacle. Extreme combinations can cause overlap or take particles outside the camera view.

## Development

Use Node.js 20 or newer. Edit the files under `src/` and rebuild the checked-in standalone page.

```sh
npm run build
npm test
```

The build and physics tests only use Node built-ins. For the browser suite, install the pinned development dependency and use an installed Chromium executable.

```sh
npm ci
CHROME_PATH=/usr/bin/chromium npm run test:browser
```

The tests cover the crossing equations, object and scenario combinations, particle conservation, screen positions, scrubbing, loop timing, settings round trips and phone-width layout. The pixel regression checks that the square stays below the moving press and above the platform until first contact.
