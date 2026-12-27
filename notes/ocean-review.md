# One ocean · integration review

The ocean opens at `/?ocean`. For the night water use `/?ocean&mode=lullaby`. For a performance readout add `&measure`. The release branches have not been updated.

## A short way through it

1. Start in Lullaby. Wait for the light on the thread to fade. Steer with one finger, release it and watch the arch go past.
2. Pull one animal vertically. Passing over another should leave the other level alone. Hold still for a second to hear the first alone, then lead it to a second one.
3. Pull the animal carrying the lantern. Look for a change in pace and in the size of the school. Open Sound and check that the same settings followed you.
4. Open Music. Move through several titles, rest on one and touch the water. Check that the mount and the cast are still there.
5. Pinch to the map. Choose a sky, then return to water. Check the albatross, the returning mount and the song you picked.
6. Try a short timer, Night, wake and a return offline. A recording needs to have been kept before the connection is lost.

## The first film

The first 20 seconds covered Lullaby, Focus, Ocean and Study on a 320 × 568 screen. I inspected 80 frames. The first section had names and a moving hand, so I checked it separately from the scenery.

| What stood out | Action or remaining issue |
| --- | --- |
| Flute almost touched Full in the first picture | Reserve the measured height of the full thread including its ends and a margin for the name |
| Names had their own guess about which side the thread would use | Use the same position and turn thresholds as the thread |
| The old exclusion area scaled with screen height while the thread has two fixed heights | Use the compact height at 510 pixels and below and allow for the side panel in landscape |
| Two names could sit very close together at the edge of a school | Increase the space between rows and test the projected names in the browser |
| Birds near the light could take their names across it | Reserve the light and its countdown when placing names |
| Sun and moon instructions could follow the last song after leaving a place | Choose those instructions from the world |
| A lesson appeared to interrupt the first swim | The browser times hints in real seconds. Keep the hints in the interaction check and hide the HTML overlay for the scenery film |
| At four samples per second it was hard to read a wingbeat | Double the sampling rate and increase the viewport and capture quality |
| With the names hidden it was hard to identify each sea | Write chapter times and a frame log with the world, song, mount and all four players |
| One sky and three water scenes missed much of the animal and lighting range | Capture every world in one browser visit and verify all four sky casts and the returning mount |

These adjustments do not guarantee every moving word is clear at every moment. The sun, animals and hand move independently, and a name can change members within a school. The far side of the first arch still has a faceted edge. The camera can crop a wing, and a small school can cross a jelly in projection.

## Repeat the films

Run the development server in web. With Python Playwright, Chromium and ffmpeg installed, use these commands from web, substituting the server address if needed. Choose new output paths each time.

```sh
python scripts/ocean-tour.py http://localhost:5173 /tmp/ocean-sample --sample --width 320 --quality 2 --fps 4
python scripts/ocean-tour.py http://localhost:5173 /tmp/ocean-tour --clean
```

The second command makes a silent 90-second film with five seconds in each place. The world changes use the map's visit action. Cuts skip travel and waiting for models. The renderer advances in increments of at most 50 ms. The film has eight distinct samples per second in a 24 fps file. There is no interpolation. The accompanying scenes.csv identifies each frame. It checks the current song selection and the cast assigned to the place. An individual animal can be out of view, and a selected recording may still be loading. The capture cannot measure frame delivery, sound, haptics or battery use.

## Where the evidence lives

| Area | What was checked |
| --- | --- |
| [Touch](ocean-touch.md) and [pages](ocean-pages.md) | Buttons, keyboard focus, compact screens, large words, map targets and the three hints |
| [Travel](ocean-route.md) | Ten-minute idle and steered simulations in 18 worlds, map changes, speed and clearance |
| [Mixing](ocean-hand.md) and [Music](ocean-wheel.md) | Vertical pulls, one-finger lock, delayed selection and the 20-swipe check |
| [Sound](ocean-balance.md) and [cast](ocean-ensemble.md) | Opening levels for 103 songs, sound assignments, separate controls and saved mixes |
| [Swimming](ocean-motion.md) and [flight](ocean-flight.md) | Routes, body separation, silhouettes and switching between the selected animal and the albatross |
| [Habitats](ocean-light.md) | Clock, current, timer, surface and sound filter |
| [Opening](ocean-loading.md) and [performance](ocean-performance.md) | Software-rendered startup, offline replay, frame cost and the 30-minute memory check |

The [open checks](TODO.md#ocean-release-checks--astraocean) include phone performance, long listening sessions and human review. The three reference clips were unavailable. There is no listening verdict.

## What the full swim caught

The first complete recording reached all 18 places, including the return from Ocean to Study. The four sky casts, the selected songs and the mount matched on every frame. On the first pass through Odyssey the lens pressed into the humpback at frames 524–525. I found a generated arch 8.7 m from the entry and a spire only 7 m away, in addition to the four arranged around the landing. The new basin leaves 18 m to the nearest large solid edge and moves the four spires and the arch out along the banks. The entrance test measures the distance to the surface of each object.

In Ice the heading carried over from Fire aimed the animal into a wall. At frames 699–715 I could see through its back. The start now faces the mouth of the cave. The rendered ceiling and the ceiling used by the swimmer have the same wider openings. A regression test approaches with the old heading, simulates the first twelve seconds, checks the distance behind the rider and requires real progress into the hall. These are arrival checks. The tests do not cover arbitrary high-speed turns in confined spaces.

Use `--clean --entrances` with the film command to revisit Nature, Odyssey, Fire and Ice. Use `--clean --chapter odyssey --seconds 20` to stay in one sea. The final edit uses the repeated visits for the two corrected chapters. Other chapters come from the first full swim.

## Levels

A fresh run of `node --import tsx scripts/balance.ts carried songs live nature noise` measured 103 openings with the portable starting mix, 15 nature sources at full and 9 noise colors at three levels. The animals measured 6.18–7.75 dB below the music and nature 13.04–17.12 dB below it. The noise colors were within 0.01 LUFS at the sampled positions. At full they measured −19.65 LUFS. This is louder than 35 of the quieter openings. The quiet-song ceiling remains open. These readings are from separate tracks before the final output stage. They do not cover playback all the way through the recordings.

## Combined checks

The second 320 × 568 sample showed space between Flute and Full. At 342 active name positions across 80 frames, their bounding rectangles cleared one another and the thread. The check uses the target opacity of the words, so it excludes words fading out.

The two touch runs covered 31 pages each. Chromium targeted 369 visible controls at 390 × 844 and 352 at 375 × 667. The separate layout run covered 707 controls per size at 320 × 568, 375 × 667, 390 × 844, 667 × 375 and 844 × 390. It also checked the map in four layouts and all 103 song titles in three. In the first-minute test, the three hints appeared at 8.6, 24.1 and 39.6 seconds. The keyboard and interrupted navigation checks passed. Twenty touch swipes produced twenty click requests and one selection. The Lullaby scene kept its humpback, four players and ground. This counts calls to the player.

The web payload for the iPhone app also built from the same source in an isolated directory. The native binary and real hardware still need verification.

## Final results

The last complete check passed TypeScript, 1,488 tests in 125 files and the production build. The build still warns about large chunks. Restored the tracked build information afterward. The dark screen test observed zero graphics submissions during five seconds, with 4.52 seconds of audio clock progress. Touch woke the scene. The live level check changed and saved 20 independent levels, then selected Study in Lullaby.

The first replay offline could pick a different piece from the one intended for the check. A follow-up found two cached pieces despite removing all but one. A run clearing the HTTP cache after startup could not reopen the app. The final isolation procedure opens a separate same-origin storage page first, disables the player page's HTTP cache before loading and closes the downloader before trimming Cache Storage. It asserts exactly one entry remains after replay. Lullaby played the same piece online and offline, a model cache hit was recorded, and Rain explained that a connection was needed. This checks a controlled disconnect. It does not certify all browser storage and eviction policies.

The corrected shots kept the rider visible in Odyssey and Ice. I reviewed the 720 pictures in the complete tour and the 160 in the repeat. The edited movie has 720 distinct frames, 18 chapters and a successful decode. One alternate approach through Fire still took the camera very close to the humpback. Review that path and transitions between walls on the device. In Move, pale wings are sometimes hard to distinguish against the clouds. An additional high-detail comparison with the starting revision did not finish. The matching Lullaby comparisons are from the earlier route and swimming films, at the same 320 × 568 size and quality.
