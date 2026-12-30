# Performance checks

[Method and reproduction commands](../README.md#performance-and-precision) · [Baseline cf30027](https://github.com/deseret-engineer/portal-mechanics-lab/tree/cf30027)

## GIF export

Each run opens a fresh page in Chromium 159.0.8154.58 at 1340 × 1000. The timer starts after simulation, at the export click, and stops when the browser decodes the preview. The 153 frames, 4.8 s duration, and viewport dimensions are the same for both builds. Repeat exports from the in-memory cache are excluded. Timings depend on the device and browser.

| Scene | [Previous build](https://github.com/deseret-engineer/portal-mechanics-lab/tree/22609ff) (ms) | Parallel export (ms) | Median speedup |
| --- | --- | --- | ---: |
| Press, A/B/C | 4044, 4071, 4140 | 1000, 1061, 998 | 4.07× |
| Press, A/B/C with Stitched view | 6775, 7054, 6849 | 1676, 1546, 1556 | 4.40× |
| Moon, A/B | 4284, 4160, 4179 | 1139, 1154, 1157 | 3.62× |
| Press, B | 2934, 3043, 2938 | 844, 849, 822 | 3.48× |

Run these commands from the repository root after installing the browser test dependency.

```sh
git show 22609ff:index.html > /tmp/portal-before-gif.html
node tools/gif-benchmark.js /tmp/portal-before-gif.html 3
node tools/gif-benchmark.js index.html 3
```

The encoder stores a list of changed pixel offsets and compresses long unchanged regions in runs. The list uses three additional bytes per pixel compared with the previous index buffer. Rendering uses up to four workers, each with its own drawing surfaces. The queue limits outstanding frames, and browsers without worker canvas support can still render sequentially.

## Complete browser runs

Chromium 159.0.8154.58 on the same machine, 1340 × 1000 viewport, 6,400 particles per case, 153 frames. Each timing includes fresh worker computation followed by rendering all frames once, including a synchronous canvas pixel readback per frame. It excludes playback delays and network transfer. The sum uses each scene's median.

| Scene | Baseline runs (ms) | Updated runs (ms) | Median before → after (ms) | Speedup |
| --- | --- | --- | --- | --- |
| Press A | 4516, 4437, 4429 | 1389, 1392, 1368 | 4437 → 1389 | 3.19× |
| Moon A, 90° | 8536, 8621, 8781 | 2829, 5132, 2853 | 8621 → 2853 | 3.02× |
| Press comparison with Stitched view | 17999, 17464, 17504 | 3021, 3036, 3050 | 17504 → 3036 | 5.77× |
| Sum of medians | | | 30562 → 7278 | 4.20× |

The slower Moon run spent 3,441 ms drawing, compared with 1,132 and 1,155 ms in the other two runs. The cause is unverified. Individual runs, browsers and devices vary. Playback still uses the chosen loop length.

## Physics alone

Node.js 26.13.1, median of three runs of each configuration in the same process using `node tools/benchmark.js`. These measurements include simulation and frame data generation. They exclude drawing and worker transfers.

| Scene | Baseline (ms) | Updated (ms) |
| --- | ---: | ---: |
| Moon A | 3603 | 1575 |
| Moon B | 1075 | 460 |
| Square A | 973 | 457 |
| Square B | 346 | 171 |
| Can crush B | 166 | 186 |
| Sand B | 81 | 18 |
| Stick B | 144 | 161 |
| Square B, 25 ms | 331 | 167 |
| Square B, 10 s | 335 | 163 |

The can and stick were slower in this mixed sequence. Running them separately in fresh Node processes, alternating builds for seven runs each, gave 126 → 126 ms for the can and 79 → 80 ms for the stick. Both retain their specialized JavaScript integrators.

## Accuracy

For the default square, the first row travels 66.25 mm to reach the mouth. Compare the saved crossing time and incoming speed with uniform gravity in Floor launch, or with uniform linear drag and gravity in the center of the lunar inlet.

| First crossing | Baseline absolute speed error (m/s) | Updated absolute speed error (m/s) |
| --- | ---: | ---: |
| Floor launch | 1.08 × 10⁻⁷ | 1.14 × 10⁻¹³ |
| Moon portal | 0.01236 | 4.26 × 10⁻¹⁴ |

[Regression tests](../tests/acceleration.test.js) check errors below 10⁻⁹ mm and 10⁻⁹ m/s at three sampling rates. Separate checks compare the accelerated and scalar paths, including particle data, event velocities and contact counts. These checks cover the stated mathematical model. Predicting a real material's behavior under impact would require experimental validation.
