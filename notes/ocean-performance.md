# Measuring a swim

Open `/?ocean&measure` on the phone. The readout is absent unless that flag is present. The statistics stay on the device. Use a normal visit without `lv` to see automatic quality changes. An explicit level locks the resolution for comparison.

- The first number is the rate measured between actual draws. The second is the rate requested by the scheduler. Touch and idle have separate sampling windows. The displayed multiplier is the number of scene pixels per CSS pixel along one axis, capped by the screen.
- CPU p95 includes simulation, uploads, graphics submission and the callbacks that move labels. It excludes time waiting for the next display refresh. GPU timing uses asynchronous disjoint timer queries where available. The frame gap includes scheduling and stalls. Even ideal 60 Hz has a gap of 16.7 ms. Compare the requested 14 ms work budget with CPU and GPU time.
- The time percentiles describe up to 240 recent samples. Draw and triangle peaks cover the last reporting interval. They include any uploads drawn during those frames. Instancing is counted. Strip restart indices are charged conservatively. The model estimate covers geometry and coats. JavaScript heap figures are shown only where the browser offers them. Neither counts total phone memory.
- Let the model uploads finish, then swim for at least ten seconds and lift the finger. Recheck in a long session with the phone unplugged. The browser gives no reliable temperature reading. Persistent missed deadlines reduce render resolution in steps no larger than 4% per second. Recovery waits for stable delivery.

## What the first recording and frame measurements showed

1. High musical intensity kept the scene at touch cadence. Track the hand independently.
2. The night timer changed idle cadence even while the sea was visible. Keep 30 as the normal idle target.
3. Draw count jumped while dragging. Merge samples arriving within the same short stretch of the finger trail and recycle its points.
4. The first readout mixed loading stalls and touches. Reset the timing window after loading and when the cadence changes.
5. The target could be mistaken for the real rate. Show both, with the measured value first.
6. Heat-related quality changes could cost a whole detail level at once. Space out changes in pixel density.
7. A large part of the jellyfish garden was being drawn offscreen. Cull it against the camera, retaining a margin for arms and tentacles.
8. Each transparent animal had multiple submissions. Combine the fringe, arms and both surfaces with primitive restart, and keep a separate depth pass only where the lens needs it.
9. The sky drew a second copy of every bird for depth. Use the ordinary depth buffer over the clouds.
10. The seabed, forest and distant animals spent most of the work on fine detail. Use a coarser, aligned ground grid, a sorted reusable leaf buffer and shared skins for distant poses. Reuse camera and rider storage, and skip exact terrain samples where the deep floor has a known upper bound.

## Independent checks

Run the scripts in web with Python, Chromium and Playwright. The development checks use the local Vite server. The half-hour check uses a local production build.

- `python scripts/ocean-dark.py http://localhost:5173` opens Night, counts WebGL draws during five seconds of darkness, checks that the audio clock advances and wakes the sea by touch.
- `python scripts/ocean-budget.py http://localhost:5173` takes ten geometry samples per world at quality 1. It advances simulation between samples and waits for the models. It does not measure phone frame rate.
- `python scripts/ocean-soak.py http://127.0.0.1:4173` writes real-time CSV samples, requesting garbage collection before each one. Backing storage and JavaScript heap are reported separately. The test uses an isolated Chromium profile.

## Desktop measurements

In Chromium with software WebGL and a 320 × 568 viewport, the earlier standalone quality 1 route reached 107 draws and 266,974 triangles in Lullaby. Fire reached 305,853 triangles. The first pass across all worlds after culling still missed the limits in 24 of 180 pictures. Three deep worlds were responsible. The close stands cost more than the animals, and the distant colonies were as detailed as the one under the saddle. The second pass joins the ground grids into one submission, merges the lanternfish into schools with per-fish poses, reduces distant colony detail and lets deep vegetation dissolve into haze earlier.

The current Night page had zero WebGL submissions during five seconds in darkness, while the audio clock advanced 4.71 seconds. Touch woke the scene.

A 30 minute wall-clock run in a production build of Lullaby, before the last deep-water batching changes, sampled memory after garbage collection. From minute two to minute thirty, estimated resident models held at 15,857,514 bytes. Backing storage went from 8,759,486 to 8,667,029 bytes, DOM nodes from 299 to 302 and JS heap from 11,047,160 to 11,655,104 bytes. Heap equality was not achieved. A separate sampling profile including collected objects over a simulated minute of movement went from about 262 MB allocated to 115 MB. Frame work still allocates.

Software rendering shared the CPU with the tests. The soak drew only 1,211 frames. Its slow simulation clock covered much less movement than thirty minutes on a phone would. Frame gaps, battery, temperature, audible continuity and sustained 60/30 Hz still need checking on a device.

All 180 settled samples in the final continuous route were within both limits, with separate maxima of 56 draws and 133,603 triangles. That route began in Focus and followed the map, keeping the mount across water worlds. These are samples. An independent quality 3 Lullaby recording showed a peak of 145,027 triangles during loading. In the settled replay the readout correctly went from Drift 30 to Touch 60 and back to Drift 30. Actual delivery for those three samples was 1.0, 0.7 and 0.7 fps on software WebGL.

A separate start in Hibernation with its own mount kept all 30 settled pictures across Hibernation, Odyssey and Sleep within budget. Peaks were 56 draws and 133,427 triangles.
