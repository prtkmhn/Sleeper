# Music review

I captured 200 frames of the Music screen in touch-enabled Chromium at 375 × 667. I paused the ocean renderer after it loaded to isolate the controls on the software-rendered desktop. The clips play at ten frames per second. They cannot establish how the scene performs on a phone or how the mix sounds.

| In the first pass | Change |
| --- | --- |
| 1. The 83 px strip was easy to miss. | Extended the active area to 153 px on the small portrait screen. |
| 2. The names sat high over the rider. | Lowered the title and moved secondary links away. |
| 3. Three rows of controls crowded the thumb area. | Kept the title, indicators and one filter row there. |
| 4. “For this sea” was confusing after moving to sky. | Renamed it “This World”. |
| 5. The big title looked touchable but did nothing. | A tap opens the combined library. |
| 6. There was no visible way to pull up a library. | Added a small chevron above the song, and an upward gesture. |
| 7. A diagonal lift could move the song instead. | Choose one direction early and keep it for the gesture. |
| 8. Reaching new songs required going past other options. | Put song titles first in the combined list with hearts alongside. |
| 9. Recorded and live songs were in different places. | Included both sets under All, keeping both older pages available. |
| 10. The list lost its place after picking a song. | Remember a position for each filter until Music closes. |

During the review, a touch could also pass through from a title to a list item. The title now receives a native click only when the gesture stays still. A recent song choice is allowed to settle after a tap on the water unless a newer song or world has taken over.

In the second pass I examined all 200 captured frames in sequence. Frames 16–21 show the drag tracking the thumb. The title now opens the library on frame 105, with the current song visible immediately, and the list can scroll without moving the song. A back tap at frame 165 returns to the carousel. The lift arrow landed on the rider in the small portrait view. I moved it below the title and reserved space for it even on two-line titles.

The first and second captures took roughly 26 and 39 seconds of wall time on the loaded desktop. These 20-second excerpts use fixed frame intervals for comparison. In a separate real-touch browser test, the player registered 20 clicks and exactly one change after 20 rapid swipes. There were 103 library rows. Both directions of the vertical gesture, keyboard selection, closing before a song settles and a newer choice superseding it all passed. The same world, animal cast and ground remained selected.

I reviewed a third pass of 200 frames after moving the chevron. It is now clear of the rider and the indicator dots. This final 20-second clip, iris-final.mp4, was recorded over 22 seconds. The earlier ocean animals in the background reflect the controls branch before integration.
