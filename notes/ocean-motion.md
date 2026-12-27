# Movement references

Anatomy notes before animation, based on known locomotion and the existing models. No footage, recordings or outside meshes were imported.

- Aurelia has an oblate bell. Circular muscle gathers its margin on the power stroke. The elastic bell opens more slowly, reusing motion in the water during refill. The rim lags the centre. Four horseshoe-shaped gonads sit inside the bell. The folded oral arms follow the centre and the short fringe follows the edge. See Gemmell et al., *Passive energy recapture in jellyfish contributes to propulsive advantage over other metazoans*, PNAS, 2013.
- An oval comb jelly uses eight meridional rows of cilia. A travelling wave changes the angle of the plates to the light. Its body does not pump like a medusa. A pair of feeding tentacles trail from separate sheaths.
- A reef fish can scull on its pectoral fins at low speed. At speed a wave grows down the body toward the narrow peduncle. A tuna keeps most of its trunk still. A shark flexes over more of the body. Paired fins flare to brake, the inside fin shortens a turn and the head counteracts the tail. School reactions propagate after a delay.
- Whales bend in the sagittal plane. The fluke tips trail the stock and a long glide follows a few thrusts. Flippers control bank. A seal can roll while following a curve. The shell of a turtle stays rigid and the foreflippers sweep down and back, twisting into a thinner recovery stroke. A ray's leading edge starts the movement before the trailing edge. Its outer wing tip follows the shoulder.
- The rider's centre of mass shifts above the seat. Breath lifts the chest and slightly raises the head. The hips stay fixed, cloth and hair trail, and the lantern behaves like a damped pendulum.

## Twenty-second reviews

The first Lullaby pass was sampled at 3 frames per simulated second and the second at 4. The browser advanced the real world in increments of at most 50 ms between those frames. The first capture left the name overlay at its initial position while the water advanced. The new capture advances the page clock too. Neither rate measures phone performance.

| First sequence and simulation | Revision |
| --- | --- |
| A distant decorative jelly filled the camera at the arch | Fade the background animals out near the lens |
| The comb rows looked like strings of lights | Widen and soften the travelling reflections |
| The ovals had identical outlines | Vary the lobes and ciliary speed |
| Caps all pointed up the same way | Give the bells individual tilt and current response |
| The moon jelly fringe looked as long as the feeding arms | Shorten the fine fringe and vary the oral arms |
| Similar bells obscured the seal | Increase entrance spacing and reduce bloom density |
| The second beluga appeared almost on top of the first | Give ranks an entrance distance proportional to body size |
| A fish crossed the rider's view less than a metre away | Turn before entering the centre and clear the bow |
| The first fix made abrupt vertical corrections | Round off the approach and let the smaller animal yield first |
| The largest animals could be pushed away by a school after a touch | Weight the correction by relative size and steer gently while responding |

## Motion check

For each of the 18 places the minute run samples the leading member of each playing family and the available starting nature animals at 30 Hz. The rider moves at 2 metres per second over a level bed. The test follows the same animal and accounts for direction wrapping. It records the reduction in distance from maximum, the range of heading, whether bodies pass the rider in both directions, closest approach in the forward centre strip and separation of core volumes. The latter is a conservative check on centres and sizes. It cannot certify every fin edge or tentacle. The test does not model every turn, gesture or cliff. The next step supplies the sky animals.

Repeated the numerical run with seeds 7, 13, 377, 2173 and 6074. Initially two Recovery runs fell below the separation target. Extra passes through the contact set, stopping when clear, restored the minimum. Across 90 runs the lowest values, rounded, were 43% change in distance, 51 degrees in heading, 2.65 m in front, and .29 combined lengths between centres. The last is a size-based approximation. Some trajectories still show brief fast changes near entrances. The reef film also shows two animals overlapping in projection under the arch. The browser used software WebGL at the lowest quality. No phone readings.

A high-detail still showed the small silver fish still had a diamond silhouette. Two rounded cross sections, a tapered tail stock, forked tail, lateral stripe and eye replaced the first pass. The still capture advanced only the water, so its labels were out of date. The final video updated both. One preceding recording showed the audio interruption notice for the first frame. The repeat showed running audio at all 60 samples, with the last report up to 2113 ms old on software WebGL. That is a playback-state check only. Revisit initial response and possible audio starvation during the loading work.
