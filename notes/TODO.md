# TODO

- [ ] Need to make the world better. Details: [make-the-world-better.md](make-the-world-better.md)
- [ ] Feel branch (`astra/feel`): final review, check every single fish shows its label, write report. (Owner is doing this.)

## Ocean release checks · astra/ocean

The [integration review](ocean-review.md) links to the measurements and repeatable checks. These items remain open.

- [ ] Time a cold start and a return on a real iPhone, including sound from the first physical touch. The software-rendered repeat missed 1.5 seconds. Check interrupted loading, a failed connection and a long offline session. The main bundle still has a size warning.
- [ ] Use `/?ocean&measure` on an iPhone 12 or newer. Check 60 Hz while touching, 30 Hz at rest, the 14 ms frame target, a locked device, power and heat. Check memory after 2 and 30 minutes. Remove remaining frame allocations and the loading spike over the geometry budget.
- [ ] Verify real phone haptics, the Safari tick, VoiceOver, Dynamic Type, large safe areas and interruption by calls. Watch a young child and an older adult use the first minute independently.
- [ ] Identify the three owner reference clips and change times before doing a listening review. Start with nature-24, uplift-30, study-15, relax-25, rain-24 and recovery-27. Listen across all songs, alternate takes, loop joins and changes. Check full noise over quiet live passages and the distance and direction of each sound on headphones. The opening measurements cannot settle this.
- [ ] Review every family at close range in motion and in silhouette, especially bells, wings and tails. Check for edge clipping, fast avoidance, labels changing school member, transitions between detail levels and limbs crossing. The tests use approximate body volumes. Review the rider's contact with the mount in hard turns.
- [ ] Swim long routes at arbitrary headings in every sea, including the close approach in Fire, edges of arches, ice, cliffs, low sun and the end of the timer. Check the repeating terrain and occasional crowded words by eye. The ten-minute tests cover the simulation.
- [ ] Keep the release on hold until the owner has tried it on a phone and explicitly approved going live.

## Rework preview · astra/lull-rework

[Review the changes and checks](rework.md). The combined run passed 1,504 tests in 126 files. The production build passed with the existing large chunk warning. Individual worktrees had timeouts during concurrent software rendering. The device and listening checks above remain open.

- [ ] Review Studio’s Ice Cave quartet, Lullaby experiment and rain comparisons before changing the catalogue. Stereo recordings still carry their embedded parts. No claim of independent isolation across those recordings. The softened field recording is a preview only.
- [ ] Check audibility during quiet passages, including when a player rests, and check nature hiss on headphones. The opening counts are note events, not a listening test.
- [ ] Review the jellyfish near the screen edges and during overlap, feathers, tails and the rider at full device resolution. The companion distance test covers simulated paths, not every camera angle.
- [ ] Check fresh starts, interrupted navigation and returning to a manual song on an iPhone. Keep production on hold.

The ordered work and acceptance evidence are in [the rework checklist](MASTER-REWORK.md).

- [ ] Listen to the four pieces on a phone and headphones: Lullaby, Ice Cave and one live song. Items 01–06 wait for it.
- [ ] 05–06, before the pieces: The local Lullaby demonstration has a piano estimate and a remainder. Four clean parts are unproven. Keep the existing recording. Do not approve a replacement from scheduling or level tests alone. The three owner listening references are outstanding.
- [ ] Continue 07–22 in checklist order. Include time together in the picture, which regressed in one Ice Cave clip despite the earlier arrival. Preserve the device and listening gates.

## Session branch · worlds, nature, voice

- [ ] On an iPhone: the voice behind a locked screen, "Your own words" (memory, speed, storage in the app), nature recordings after a call, one hour with the screen off.
- [ ] Listen: Anna and Theo over quiet and loud songs, each nature recording alone and under music.
- [ ] Look at the new Music page in landscape, at 375 × 667 and with large text.
- [ ] Finish the leak run: open and close every page 50 times, 40 songs, 18 worlds. The first try timed out.
- [ ] Still generated, no free recording found that fits: soft hush, deep hum, reef, vinyl, whale clicks.
