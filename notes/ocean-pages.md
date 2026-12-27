# A first visit by touch or keyboard

The film used the Focus view on a 375 × 667 Chromium screen, holding the ocean frame still while the page gestures and transitions ran. The comparison also used a bright surface behind all 31 pages in both orientations. The Lullaby guide check let real browser time pass for each gesture and took separate pictures of the hand and the animal names.

## What changed after looking through the first recording

1. The greeting took most of the width and its shadow ran into the sun. Shorten the opening to the greeting and song, scale the heading with the screen, and hold a little shade over the surface.
2. The first invitation competed with the rider. Quiet its size and let the water itself remain the action.
3. The song chooser sat on the rider. Put the selection lower on an upright phone and to the right in landscape.
4. Time shortcuts extended past the right edge, with up to three touch targets competing for the same point. Keep each outside the solar arc with its own 44 point target.
5. The Loved filter ran off the small phone. Reserve space for all five filters and separate the hearts from the play targets.
6. The upper rows could spread under Back. Measure the arrow as well as the title when laying out the page. The writing area now also clears the corner and cutout.
7. A hidden or quiet control could be very small. Use one minimum size for buttons, sliders, fields and links. When map labels bunch together find a free row instead of shrinking their touch areas.
8. Long mix names crowded their descriptions. Give the two lines independent space, use relative text sizes and allow the list to scroll.
9. A second tap during a page change was discarded. Replace the pending destination and keep the current fade. Move keyboard focus into the page and return to the lamp when it closes.
10. A listener who only watched got stuck at steering. Offer one short gesture at a time and let each one disappear without a reply. Choose a clear route for the hand, aim the next gesture at a visible animal, then bring the wavy thread back beside the mount. Reduce Motion keeps the words and omits the animated hand.

## Repeatable checks

In web, run the Python scripts with the Vite origin as their first argument.

- `scripts/ocean-touch.py` sends trusted touch events through the browser and compares their actual targets with the visible buttons. It opens both song lists.
- `scripts/ocean-access.py` measures each control in five layouts. These include a 320 point screen, a 21px root font, simulated safe areas, landscape and reduced motion. It checks Chromium's accessibility tree at 375 × 667. It checks control rectangles, not every glyph of every translated or user-written string.
- `scripts/ocean-lessons.py` watches the three hints in a fresh visit, adjusts Calm to Full from the keyboard and changes destinations mid-fade. It also checks the return path through Escape.

Physical touch latency, Apple Dynamic Type and VoiceOver, and independent use by a child and an older adult require device and human checks.

## Additional review

The compact map initially placed Move under the sun's larger timer target. Hide that target while the map is open. The checker now tests the centre, edges and spacing of each of the 18 choices at four sizes. The chooser on its side now sits to the right of the rider. Its names scale to the actual space for the thumb. The check puts each of 103 names into the centre of the track at three sizes and measures the result. It found overflow in the first pass, including Skipping Stones and Nature Elements. The new height limit leaves room above the marks.

The touch check reached 369 visible buttons at 390 × 844 and 352 at 375 × 667. The separate layout check measured 707 controls per size. In a fresh Lullaby visit the hints began at about 8.6, 24.1 and 39.6 seconds. Home and End reached Calm and Full. The second page request, 60 ms into the first, reached Calm. Pressing Escape twice returned to Sound and then to the lamp.

The last 320 × 568 recording switched between a short name and Nature Elements, then picked 30 and 15 minutes with separate taps. Raising the confirmation moved the fade information clear of the lamp. The original 20-swipe test initially caught the newly focusable name picker covering the touch used to close Music. Moving it under the header restored that gesture. The unchanged test passed including the keyboard selection and tap to close.
