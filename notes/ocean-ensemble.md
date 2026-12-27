# Taking the mix with you

The ocean saves a single set of faders, including explicit zeroes. The first visit imports the selected song's previous settings if present. Old per-song saves remain available outside the ocean. A new listener starts with up to two nature sounds. The written mix and presets expand into the same form. Noise level and colour stay in their existing global settings.

Each instrument has one family per world. The other voices keep their own animals, independent of the song. A school shares a sound, a fader and a name. The name seeks space under a visible member. When there is no clear position it can disappear. Sound keeps the four main controls and has individual levels beside the names below. Touching an animal's name calls it and returns to the water. During a hold the monitoring levels change temporarily and the saved levels stay put.

## Review

Captured 20 seconds at 375 by 667 in Chromium with software WebGL. The water was held in place and the interface clock kept running to isolate layout and gestures. Reviewed the sampled frames side by side, including the slow start, opening Sound, scrolling, calling Rain, and changing to Study.

| First pass | Change |
| --- | --- |
| The hand hides Clarinet | Reserve space for the teaching hand |
| A label behind the rider can disappear | Try another member of the same family first |
| Nearby names stack over each other | Search for a free line beside or below |
| The clock starts while the scene is still loading | Wait for the first visible animals and the start of the visit |
| Closing a page brings all names back | Keep the clock running across pages |
| Hammerhead Shark takes two lines | Shorten to Hammerhead |
| Long whale name crowds its fader | Use Humpback |
| A half row is hard to read after scrolling | Settle close to a row boundary |
| White names disappear over the light | Darken the soft shadow |
| The list obscures the animal you just called | Return to the water on a call |

## Checks and boundaries

Run the two Python scripts ocean-touch.py and ocean-levels.py in web/scripts against the development server. The first checks real touch targets on both screen sizes. The second invokes the live fader handlers one at a time and checks storage and the separation between music and world. The ensemble tests cover all 18 casts, old saves, and 103 song transitions. The sky species in the list are the assignments for the bird work in step 8. Above-water gulls and songbirds still need individual targets there. Projected names can move between members when they swim across each other. No physical phone or listening test.

The carried opening can be metered using `node --import tsx scripts/balance.ts carried songs live` from web. On the first run the Nature background measured 18.88 dB below the recording after limiting it to two sources. The initial faders now distribute the written power between the two retained sources. This changes three recorded songs and the two live groups using their arrangements. Measured the 18 recorded openings and the 18 affected live scores again. Nature measured 17.12 dB below the recording. The remaining 67 live scores still use their original opening levels. These are opening measurements, not listening judgements or measurements of every position of a user mix.
