# Portal Debate

What happens when a moving portal sweeps over a stationary object? This browser simulator lets you compare three possible answers on the same clock, then inspect what happens to each particle.

**[Download the simulator](https://github.com/deseret-engineer/Portal-debate-sim/raw/refs/heads/main/index.html)** and open `index.html` in a modern browser. The file includes the renderer, solver and worker. It runs offline without a server or runtime dependencies.

![Moving press with a partially transferred solid square, speed graph and experiment controls](docs/preview.png)

## Try it

1. Pick **Moving press** and **Square**. Use **First crossing** to see the top row reach the orange entrance. Until contact, the square should stay on the support.
2. Click **Compare**. The three exits run at the same simulated time with the same initial conditions. Select any case to return to its full view.
3. Set **Blue portal slide** to 30 m/s. Switch between A and C. Click a particle to read its horizontal and vertical velocity before and after crossing.
4. Use **Try a setup** to crush an empty soda can, lift a sand pile toward a lunar exit, or send an instrumented stick through a floor portal.

| Rule | At the instant of crossing |
| --- | --- |
| **A · Platform** | Keep the velocity vector in the original room. A falling particle keeps falling, even if that takes it behind the exit plane. |
| **B · Object** | Carry the relative velocity field through the portal rotation. In the object's rotated frame, the velocity differences between its parts are preserved. |
| **C · Blue exit** | Start at rest relative to the exit. If the blue opening moves, the particle moves with it. |

These rules only apply at transfer. Bonds, collisions, gravity and air can change the observed velocity afterward. Each comparison panel shows the incoming and outgoing material. The three exit cameras share a scale and origin at each instant. Choose a panel to inspect that run at the same time. The plot menu switches between measurements.

![Synchronized comparison of the three portal rules](docs/comparison.png)

## Sensor stick

Select **Stick** to send eight spring accelerometers through the opening. The squares beside the scene show signed axial readings in g. Darker red in light mode and brighter red in dark mode mean greater magnitude in either direction. The logarithmic color scale runs from zero to the **Red at** setting. Choose **Peak** to see the maximum magnitude reached by each sensor up to the current time, including substeps between frames.

Select a square to highlight its cell, see the springs at higher magnification and graph the reading. Cell 1 enters first. In comparison mode each rule has a column of squares. On narrow screens they appear in rows below the scene. **More settings** lets you choose 3–12 cells, the casing wave speed, frequency, damping, maximum travel and heat scale.

![Eight accelerometers, their live readings and a detail view of a selected cell](docs/stick.png)

The default instrument has 129 housing nodes plus 13 internal nodes per cell, or 233 moving points. Each of its two six-link springs connects an anchor to a three-node proof mass. All points integrate forces and cross separately. The housing transmits disturbances along the stick. Transverse guides constrain the internal points. The estimated signed axial acceleration is −(2πf)² times mass displacement in SI units. One g is 9.80665 m/s². Travel stops bound the reading. This is an axial model with discrete spring links, not a calibrated three-axis instrument or a detailed model of coiled wire.

## Earth and Moon

The entrance is fixed to the Earth platform. The exit camera follows the lunar surface. **Earth–Moon motion** adds the relative surface velocity to any manual slide of the opening. Switch it off to isolate the air and gravity effects. The readouts distinguish the speed seen from Earth, the speed seen from the Moon, and motion relative to blue.

The default is a simplified aligned example. The lunar site moves at the Moon's mean orbital speed of 1,022 m/s minus about 4.6 m/s for near-side rotation. The Earth site moves in the same direction at 465.1 m/s, giving **552.3 m/s** of relative motion before manual slide. See [NASA's Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) for the orbit, radius and rotation period, and [The Rotating Earth](https://pwg.gsfc.nasa.gov/stargaze/Srotfram1.htm) for equatorial speed.

**Adjust velocities** changes the orbital direction, orbital speed and signed contributions from both sites. The solver combines the vectors in a common 2D frame and treats them as constant over the short run. These are configurable examples, not ephemerides for specific sites or dates.

![Lunar exit with distinct Earth and Moon readouts](docs/moon.png)

## Controls

- Switch between light and dark with the sun or moon in the top bar. Your browser remembers the choice when local storage is available.
- Click the graph or scrub the timeline to seek. Space plays or pauses when focus is outside a control. The left and right arrows step one frame.
- **Loop length** sets real seconds at 1×, including the end hold. **More settings → Timing and precision** controls simulated milliseconds, sampling and solver resolution.
- The square defaults to 80 × 80 particles. Settings support 12–160 particles per side and speeds up to 2,000 m/s. Large runs can take longer to calculate than to play. The simulator rejects combinations above its work budget.
- **Save** and **Load** use local JSON files in the Portal Debate 1 format. They contain settings, comparison mode and playback rate. No settings are uploaded.
- Switching scenarios selects a starting exit angle and preserves the active rule. The three example buttons load complete presets.

## What is modeled

The 2D solver uses millimetres and milliseconds, so one millimetre per millisecond equals one metre per second. The source and destination have separate local tangent and normal axes. The equations live in [geometry.js](src/geometry.js). The vertical axis points up until coordinates are converted to screen pixels.

The square, tube and can use a lattice of unit masses linked by damped springs. Bonds beyond yield can change rest length. The color scale estimates accumulated permanent bond change at a particle, divided by eight. The can and loose sand use disk contact. A spatial hash limits contact checks to nearby cells.

This is a teaching model for hypothetical rules. There is no experimental calibration, fracture model or fluid solver. The Moon scenario uses a prescribed air stream on the entrance side and reduced gravity at the exit. Each particle crosses an infinite plane at most once. Connected particles on opposite sides still interact in unfolded coordinates. Only the crush plate acts as an exit obstacle. For the stick its minimum distance is one stick length. Extreme combinations can cause overlap or take particles outside the camera view.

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

The tests cover the crossing equations, object and scenario combinations, particle conservation, screen positions, scrubbing, loop timing, settings round trips and phone-width layout. Browser checks cover the original square orientation, aligned floor exits, partial sensor transfer, three sets of heat squares, theme switching and the Earth–Moon controls.
