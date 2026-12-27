# Ocean touch review

The two 20-second recordings use the same 375 × 667 browser viewport.
The ocean renderer was paused after entry so the controls could run independently
of the software graphics driver. The first recording contains 127 captured frames.
Both runs tap All music and More songs. To compare the contents even when the
old buttons miss, the script also opens the two destinations directly at 6 and 14 seconds.

## Ten findings from the first pass

1. Back draws a square on entry. Show its outline for keyboard navigation and suppress it for pointer input.
2. All music closes the page instead of opening the library. Separate ocean controls from the old sheet styles.
3. More songs drops back into the water too. Keep the footer above the water touch surface.
4. The five main controls inherit the same lost taps. Give that navigation its own name, including on the ride.
5. Fire Vents crowds Next. Lay out the map before paint and repeat when its available height changes.
6. 8D Odyssey crowds Ready mixes. Measure the actual wrapped controls when the letters load.
7. The map names trail the rest of the page on entry. Remove the extra delay.
8. The library takes several frames to become legible. Shorten the fade to 260 ms.
9. The words above the five give no immediate sign of contact. Tint the pressed word gold.
10. Back has no deliberate pressed state. Use the same gold and remove the browser tap flash.

## Repeat the checks

Start the web development server, install Python Playwright and Chromium, and run
`python scripts/ocean-touch.py` from web with the server URL as its argument.
The test activates both library links and Back, then intercepts trusted touches
before their actions run to check every initially visible button on every registered
page. It checks both the touch recipient and the top element at the visible centre.
This verifies targeting on a fresh visit, not every possible saved state or a physical iPhone.

## Second pass

Across the 75 frames of the second recording, the arrow has no square, the last
two map names have space above the actions, and the two taps reach the expected
lists before the scripted direct opens. The recordings have uneven capture rates,
so they cannot establish frame pacing.
