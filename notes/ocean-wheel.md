# Music with one thumb

Two 20-second recordings at 375 × 667 using Chromium touch input. I looked through the 68 sampled frames in each. The sea was stopped for the control recording. The comparison covers the picker and its background, not animation speed.

| First pass | Change to check in the second |
| --- | --- |
| Previous name cut through a word | Give it its own quarter of the screen |
| Next name ran out of the frame | Fit the longest word and balance lines |
| Names vanished during a run of swipes | Keep at least 76% of the incoming opacity |
| The title moved back against the swipe | Enter from the direction of the next song |
| Pale side titles disappeared on the animals | Strengthen their opacity |
| The middle name covered the rider | Move the centre of the track lower and reduce its height |
| Hard to tell a playing song from a pending one | Warm the confirmed title |
| Position marks were pinpoints | Increase their diameter and ease the change |
| Tiny unintended movement could select a song after changing filters | Restore audio below the swipe threshold |
| The first recording was always the same on returning | Choose from the listener's weighted list and keep that choice while nearby |

In the second film the resting titles fit, the centre title stays legible during repeated swipes, and the selection settles on Jelly Drift. The side titles still leave the screen during a drag. A tap on the water closes Music. The test reads the player's actual calls, not the number of input events. The original film used an unversioned development import that missed the active player, so its counters were discarded.

Run `python scripts/ocean-music.py http://localhost:5173` in web with the development server, Chromium and Playwright. The wheel tests cover deferred selection, cancellation, coasting and a slow load. The recording test checks that the old sources stop before the new one starts. These checks cannot verify phone haptics or how the tick sounds.

A third film (60 frames) checks the keyboard and screen-reader changes did not disturb swiping. The browser test also selected Study by name, retaining the same world, mount, companions and ground. An empty Loved list opens the existing page so the listener can add the first song.
