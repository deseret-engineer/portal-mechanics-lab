# Portal Mechanics Lab

**[Compare A and B side by side](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&scene=press&views=AB&compare=1&loop=4.8)** · [Open the full simulator](https://deseret-engineer.github.io/portal-mechanics-lab/) · [Download the standalone HTML](https://github.com/deseret-engineer/portal-mechanics-lab/raw/refs/heads/main/index.html)

## The moving portal paradox — A or B?

In the **Portal Paradox meme**, a piston lowers an orange portal over a stationary cube. Does the cube **plop out of the blue portal (A)** or **shoot out at the speed of the piston (B)**?

This interactive 2D physics simulator models the cube as a square of particles. Run both predictions side by side, slow down the crossing and track individual particles. **Case C** adds a third rule for a moving exit. The standalone file runs offline.

![The Portal Paradox meme in motion, with cases A and B side by side and a graph of their exit speeds](docs/preview.png)

## Try it

1. The homepage opens **Moving press** and **Square** in **Compare**. Use **First crossing** to see the top row reach the orange entrance. Until contact, the square should stay on the support.
2. In **Compare**, use **Show** to select one, two or all three cases. The panels share a clock and scale. Select a panel to inspect it. Click **Compare** to return to your selection. **Sync time** holds the current time across case switches, even while another worker calculates. Different run lengths use the nearest available frame. Switch sync off to restart at zero.
3. Set **Blue portal slide** to 30 m/s. Switch between A and C. Click a particle to read its horizontal and vertical velocity before and after crossing.
4. Turn on **Stitched view** below playback. Both openings line up as one hoop, with blue above orange. The dashed diameter marks the crossing plane. Drag the timeline to follow the whole object as it bends, separates or compresses.
5. Select **Copy link** to share a run. Pause first to share an exact frame. The address updates with the settings, visible cases, graph, sensor, playback options and Stitched view. The theme stays local. If clipboard access is blocked, copy the selected URL in the dialog.
6. Use **Try a setup** to crush an empty soda can, lift a sand pile toward a lunar exit, or send an instrumented stick through a floor portal.

| Rule | At the instant of crossing |
| --- | --- |
| **A · Platform** | Keep the speed measured from the original platform. |
| **B · Object** | Carry the relative velocity field through the portal rotation. In the object's rotated frame, the velocity differences between its parts are preserved. |
| **C · Blue exit** | Start at rest relative to the exit. If the blue opening moves, the particle moves with it. |

These rules apply at transfer. Bonds, collisions, gravity and air can change velocity afterward. The press, chase and crush plate have a solid backing across the exit. The horizontal Moon exit sits flush with the ground. The floor launch has an open exit. In A, a particle falling straight in leaves perpendicular to the exit at its incoming speed. **Exit support** counts unique particles deflected by the backing. Each comparison panel shows the incoming and outgoing material. The visible exit cameras share a scale and origin at each instant. Use the plot menu to inspect transfer, contact, speed or deformation.

## Portal chase

[Run the chase test](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&scene=chase&compare=1&loop=4.8) or choose **Portal chase**. A square travels at 4.91744 m/s toward an entrance moving away at 4.02336 m/s. With a stationary 45° exit, the first particle leaves at **4.917 m/s in A**, **0.894 m/s in B** and **0 m/s in C** (rounded). A uses the platform speed of the square. B uses the closing speed. C matches the stationary exit.

**First out** records the speed at the instant the first particle crosses. **Now** shows the current speed of the group that has emerged. Gravity acts beyond the guide. Bonds and contact can speed up, slow down or stall the rest of the square. If the entrance moves as fast as the square or faster, the square cannot catch it.

The longer chase uses its own grid, initially 20 × 20. Change it under **More settings**. Shared links include both speeds and the active grid. Existing links and saved runs convert older chase speeds to m/s automatically.

![First particle speeds in m/s for the moving square and entrance](docs/comparison.png)

## Export and share

**Export GIF** shows an animated preview of the full simulation from the first frame, even when paused. **Copy GIF** puts the animation on the clipboard for compatible apps and rich-text editors. If pasting is blocked or produces a still image, select **Save GIF** and attach the file. Right-click and long press also work on the preview. Each case label includes a short explanation. The site address appears at the bottom right on a footer that matches the theme. The GIF includes only the selected cases, along with zoom, theme, tracking, Moon and sensor readouts, and Stitched view when open. The settings panel, transport controls and measurements graph stay out of the animation. The player returns to its previous position after export or cancellation.

The browser renders frames in parallel where supported, then compresses them in order. Everything runs locally, including offline. Reopening an unchanged export reuses the last GIF up to 16 MiB. Playback rate, loop length, repeat and end hold carry over. GIF uses 10 ms ticks. Very fast runs sample fewer frames to keep each delay at least 20 ms, preserving the endpoints. A two-frame GIF takes at least 40 ms. The export uses a shared palette and only rewrites changed pixels.

**Copy link** preserves the chosen setup. Links share one [social preview](docs/portal-card.png) because the settings in the URL fragment are read in the browser. The card shows the original moving press beside A and B at the same instant after crossing. Run `node tools/social-card.js` after building to regenerate it in Chromium.

## Stitched view

[Compare a square under the press](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&object=solid&rule=B&stitched=1&anchor=portal&frame=47&compare=1&resolution=42) · [Watch the lunar crossing](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&scene=moon&angle=90&stitched=1&frame=56) · [Try a ring of sand](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&object=sand&sandShape=ring&grainsAcross=105&opening=220&stitched=1&frame=41)

![Stitched view of the same square under the three transfer rules](docs/stitched.png)

**Object** centers the material’s bounding box. Each case follows its own object. **Portal** centers the hoop and shares one scale across the visible cases. The camera zooms out when needed to keep the material visible. Switching anchors preserves the current frame and playback state.

## Empty can

[Inspect the can mid-crush](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&object=can&scene=plate&angle=0&rule=B&stop=85&stitched=1&metric=shortening&frame=66). Scrub through impact and rebound. **Can shortening** shows the percentage of the original lid-to-base distance lost. Warm colors mark permanent deformation. The shaded rear wall shows the shape of the hollow can.

![Sidewalls beginning to fold between the can ends at the crush plate](docs/can.png)

**More settings → Can shell** adjusts wall gauge, hinge yield, hoop stiffness, end stiffness and wave speed. Set both stiffness multipliers to zero to see how the open profile behaves without the surrounding cylinder and reinforced ends.

## Sensor stick

Select **Stick** to send eight spring accelerometers through the opening. The squares beside the scene show signed axial readings in g. Darker red in light mode and brighter red in dark mode mean greater magnitude in either direction. The logarithmic color scale runs from zero to the **Red at** setting. Choose **Peak** to see the maximum magnitude reached by each sensor up to the current time, including substeps between frames.

Select a square to highlight its cell, see the springs at higher magnification and graph the reading. Cell 1 enters first. In comparison mode each rule has a column of squares. On narrow screens they appear in rows below the scene. **More settings** lets you choose 3–12 cells, the casing wave speed, frequency, damping, maximum travel and heat scale.

![Eight accelerometers, their live readings and a detail view of a selected cell](docs/stick.png)

The default instrument has 129 housing nodes plus 13 internal nodes per cell, or 233 moving points. Each of its two six-link springs connects an anchor to a three-node proof mass. All points integrate forces and cross separately. Air acts on the housing. The springs and guides transmit that load to the internal masses. Transverse guides constrain the internal points. The estimated signed axial acceleration is −(2πf)² times mass displacement in SI units. One g is 9.80665 m/s². Travel stops bound the reading. The model estimates axial acceleration only.

## Earth and Moon

[Compare A and B on the Moon](https://deseret-engineer.github.io/portal-mechanics-lab/#v=1&scene=moon&angle=90&views=AB&compare=1&loop=4.8&frame=55). Use **Show** to add C or hide either case.

Air moves toward the entrance on Earth. A widening jet emerges on the lunar side. It pulls nearby particles toward the local air velocity and decays over two object lengths. Set **Jet speed** to 0 m/s to isolate the entrance flow. Changing the inlet air speed scales the jet proportionally. The entrance is fixed to the Earth platform. The exit camera follows the lunar surface. **Earth–Moon motion** adds the relative surface velocity to any manual slide of the opening. Switch it off to isolate the air and gravity effects. The readouts distinguish the speed seen from Earth, the speed seen from the Moon, and motion relative to blue.

The default is a simplified aligned example. The lunar site moves at the Moon's mean orbital speed of 1,022 m/s minus about 4.6 m/s for near-side rotation. The Earth site moves in the same direction at 465.1 m/s, giving **552.3 m/s** of relative motion before manual slide. See [NASA's Moon Fact Sheet](https://nssdc.gsfc.nasa.gov/planetary/factsheet/moonfact.html) for the orbit, radius and rotation period, and [The Rotating Earth](https://pwg.gsfc.nasa.gov/stargaze/Srotfram1.htm) for equatorial speed.

**Adjust velocities** changes the orbital direction, orbital speed and signed contributions from both sites. The solver combines the vectors in a common 2D frame and treats them as constant over the short run.

![Lunar exit with distinct Earth and Moon readouts](docs/moon.png)

## Controls

- Switch between light and dark with the sun or moon in the top bar. Your browser remembers the choice when local storage is available.
- Click the graph or scrub the timeline to seek. Space plays or pauses when focus is outside a control. The left and right arrows step one frame.
- **Opening** shows the clear width in millimetres and as a percentage of object size. **More settings → Opening and alignment** also sets the offset. Try a 55% opening with a 20% offset and sand. **Barrier contacts** counts distinct particles that touched the floor or a rim.
- Type a positive speed in the playback bar and press Enter. **1** plays in real time. The default press plays at **0.001×** with a 4.8-second loop including a 5% end hold. Typed speeds follow the simulation clock once all frames are ready. Very short runs can finish between screen refreshes. Editing **Playback loop** or **Custom loop** sets a new total length in seconds, including the end hold. Under **More settings → Timing and precision**, disable **Auto duration** to simulate up to 10,000 ms. For long flights the timeline can expand the initial transfer. A dashed mark shows the scale change. With a custom loop, the speed display updates at the mark. Typed speeds stay constant across both sections. Turn off **Expand transfer** for uniform time steps between frames.
- The square defaults to 80 × 80 particles. Settings support 12–160 particles per side and speeds up to 2,000 m/s. Large runs can take longer to calculate than to play. The worker stops at 650 million particle steps per case. Long, dense or jammed runs can reach this limit.
- **Save** and **Load** use local JSON files in the Portal Mechanics Lab 1 format. Older Portal Debate 1 settings still load, with defaults for new controls and the new can gauge. They contain settings, comparison mode and playback rate. No settings are uploaded.
- Switching scenarios selects a starting exit angle and preserves the active rule. The three example buttons load complete presets.

## What is modeled

The 2D solver uses millimetres and milliseconds, so one millimetre per millisecond equals one metre per second. The source and destination have separate local tangent and normal axes. The equations live in [geometry.js](src/geometry.js). The vertical axis points up until coordinates are converted to screen pixels.

Only the illuminated segment can transfer a particle. The solver sweeps each particle against the solid end caps and checks its tangent position at crossing. Beyond the caps, material can miss the opening entirely. Floor launch has solid ground outside the mouth. Each particle transfers once. Bonds continue to act across the seam. If a taut bond would cut through a rim, its tension follows two segments around the lip.

- Square and tube particles have damped springs with adjustable plasticity. Non-neighboring regions repel on contact. A buffered spatial hash reuses nearby pairs during common translation.
- The empty can uses a reduced 2D shell. Paired wall samples approximate the circumferential response as the diameter changes. Separate elastic fits distribute load across the lid and domed base while allowing rotation. The sidewalls bend, crease and contact themselves. The cavity is vented. This approximation omits individual out-of-plane wrinkles, gas pressure and tearing.
- Sand uses frictional disk contacts. In **More settings → Sand**, choose a pile, box, disk or ring. Enable **Custom grain density** to request 12–300 grains across. The preview shows the effective count. To bound memory, the solver reduces density uniformly above 32,000 grains, or 24,000 with more than 180 frames. Spacing, seed, slope, friction, rebound and cohesion are adjustable.
- The sensor housing has self-contact between nonadjacent stations. Internal springs use axial compression resistance and travel stops.

**Approximate free flight** skips uniform approaches and advances clear trajectories under gravity. A connected body can transition to rigid motion once deformation rates are small, or after a longer transient beyond the normal run. This retains the deformed shape and bulk motion but suppresses residual vibration. The stick must first settle. Dry grains use independent trajectories and short impulse steps for possible collisions. Near the rims, plate or lunar jet, the detailed solver resumes. Turn free flight off to integrate continuously.

This teaching model uses hypothetical velocity rules, soft contacts and prescribed airflow. It does not simulate fracture, calibrated material strength or compressible gas dynamics. Extreme loads can cause overlap.

## Development

Use Node.js 20 or newer. Edit the files under `src/` and rebuild the checked-in standalone page.

```sh
npm run build
npm test
node tools/benchmark.js
```

The build and physics tests only use Node built-ins. For the browser suite, install the pinned development dependency and use an installed Chromium executable.

```sh
npm ci
CHROME_PATH=/usr/bin/chromium npm run test:browser
```

The tests cover all objects, scenarios and cases, including off-axis misses, rim impacts, folding, self-contact, lunar airflow, sand shapes, link validation and extended flight. Chromium checks the rendered scene, stitched hoop, synchronized switching, playback, restored links, long runs and phone layouts. The benchmark reports median computation time over three runs without rendering.

### Performance and precision

[Benchmark results and accuracy checks](docs/performance.md)

The standalone page embeds a double-precision WebAssembly SIMD module for square and tube forces, self-contact and particle motion. Sand uses the motion kernel and a compact contact grid. Can shells and accelerometers keep their specialized JavaScript solvers. If WebAssembly is unavailable the worker falls back to JavaScript. Completed runs can be reused in the current tab within a memory budget. Paused scenes stop requesting frames once the data and display are up to date.

With approximate free flight enabled, unobstructed floor launches and uniform air approaches now solve for the first crossing time under gravity or linear drag. The floor and Moon tests check the distance and incoming speed against the analytic solutions at 40, 153 and 300 frames. Zero-gravity, unobstructed case B translation without a plate, airflow or cohesion uses the exact trajectory of each particle. Contacts and internal deformation still use discrete time steps.

Dense particle views reuse coverage masks at eight subpixel positions per axis. Only the drawing is quantized. Picking, trajectories and readouts use the original frame data.

Run the browser benchmark from the repository root. It times a fresh page through worker completion, then draws every frame once with canvas readback and no playback delay. Each scene runs three times at 1340 × 1000 with the default 80 × 80 grid and 153 frames. The comparison includes all three rules and Stitched view. Use the same browser and hardware for both builds.

```sh
git show cf30027:index.html > /tmp/portal-baseline.html
node tools/browser-benchmark.js /tmp/portal-baseline.html 3
node tools/browser-benchmark.js index.html 3
```

The generated module is checked in. After changing `src/lattice.c`, use Zig 0.14.1 on PATH or set `ZIG` to the compiler executable, then run `node tools/build-kernel.js` and `npm run build`. The page build checks the C source hash to catch a stale module.
