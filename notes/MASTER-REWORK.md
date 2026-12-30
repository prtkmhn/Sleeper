# Lull acceptance checklist

Work in order. Check a box only for the evidence described. A software capture does not establish real phone performance. A level change does not establish listening quality. Record failed checks and remaining work alongside the evidence. Production stays on hold.

`[ ]` not started, `[~]` works in part or waits for a person or a device, `[!]` found broken, `[x]` proven as described.

- [~] 00. Honest starting point: one branch, a full audit, one plan. The audit reopened 01 to 04: names and levels were right, but what was heard did not follow. The owner still has to choose the branch name and the order of the rest.

## Mixer and ensemble
- [~] 01. Match the four named player controls to the current world across 18 worlds × 103 songs. Show the same controls for live scores and recordings. Verify levels, solo and mute without losing the saved mix.
- [~] 02. Make Sound a conventional four-slider mixer. Keep exact percentages, individual instruments, nature, noise, tone, saved mixes and reset accessible without touching a fish. Check the small and large portrait layouts and landscape with real browser taps.
- [~] 03. Prove that a change from the water, Sound or fine controls reaches only the intended source. Verify old saves, relaunch, travel, reset, restore and solo cancellation.
- [~] 04. Audit visible companions separately from slider availability. Count loaded, visible, resting, muted and off-camera players through normal swimming for each combination. A rest must not remove a companion.

### The sliders and the four pieces (01 to 03, 05, 06)

What was wrong: the first touch of a slider made no sound; muting one animal changed a recording by 0.1 dB or less; turning one up made everything softer; Animals did nothing above 60 %; an animal's level hung on where it swam; a live song was 3 dB quieter as soon as one trim was not exactly 1.

What it is now: `dsp/pieces.ts` cuts every song while it plays into deep, warm, melody and bright, one piece for each animal. The cuts follow the song and fall in the gaps between notes. Untouched, the four add up to the same song, 85 ms later. A live song keeps its real instruments where it has a proper part for them.

Measured through the whole engine, 103 songs, seconds 12 to 20 of each, on the song alone without the animals' own notes: turning an animal off changes the song by a tenth or more in 401 of 412 cases. In the other 11 that part rests in those seconds, as in Focus (strings) and Deeper Focus (flute). In the old build the same measure gives exactly nothing for the two recordings tried. Turning an animal up never makes the whole more than 0.2 dB softer; it used to cost up to 2.9 dB. Repeat with `node --import tsx scripts/pieces.ts --shares` from `web`.

Open:
- Nobody has listened to it for watery or thin sound. That is the owner's call, and the reason 05 is not checked.
- The pieces are registers, not instruments. A recording does not hold clean stems.
- In a live song the engine needs about ten seconds before it knows that a written part is nearly absent. Until then muting that animal does little.
- The cost of the splitter is not measured on a phone.
- 04 is still open: the animals are often faint or at the edge of the picture.

## Lullaby first
- [~] 05. Preserve the original recording. Prepare four independently meaningful parts and compare each mute, solo and emphasis against the same passage. Reject audible separation damage.
- [~] 06. Adjust the arrangement around a raised player. Verify headroom, return to the saved mix and steady overall loudness across Calm to Full.
- [ ] 07. Rework jellyfish anatomy, pulsing, translucency and trailing tissue. Check close-ups and edge clipping.
- [ ] 08. Refine fish, whales, rider and other companions. Check time together in frame, swimming alongside, passing, personal space, reactions, body motion, contact and silhouettes.
- [ ] 09. Refine Lullaby lighting, current, landmarks, steering and camera. Inspect filmed idle and steered routes, transitions and timer sunset.

## Navigation and sound
- [ ] 10. Make Worlds discoverable without pinch. Show the current destination and a clear way back. Check first use without instructions.
- [ ] 11. Verify intentional travel chooses matching music. A manual song leaves the scene and mix unchanged. Check ten minutes idle and steered per world and a reload.
- [ ] 12. Refine Music selection, library, favourites, thumb reach and interruptions. Check 20 swipes, late audio and haptics on device.
- [ ] 13. Unify type, spacing, contrast and movement. Verify every page, back, footer, keyboard, large text, safe areas, reduced motion and VoiceOver.
- [~] 14. Rework noise colours and compare weighted levels at every setting. Verify masking and harshness by listening.
- [ ] 15. Compare licensed field recordings with generated nature, remove hiss and loop seams, document sources and check offline use.

## Expansion and release
- [ ] 16. Apply the verified treatment to Ice Cave. Check arrival, loading, boundaries, camera clearance and an independent four-part arrangement.
- [ ] 17. Apply it to Ocean. Verify bird-only skies, species, formation, gliding and return to the chosen water mount.
- [ ] 18. Extend to the other 15 worlds and all remaining songs. Track original parts, additions, rests, effective levels and listening results per title.
- [ ] 19. Render the complete catalogue. Verify noise, nature, animal balance, distance, fades and loops. Pass the three owner reference clips before making listening claims.
- [ ] 20. Measure first water, rider, first sound, warm launch, cached models and offline recovery on physical hardware.
- [ ] 21. Measure active and idle frame times, draw calls, memory, screen lock, heat and battery over 30 minutes on iPhone.
- [ ] 22. Run web and native checks, film all 18 worlds, document gaps and observe first-time users. Only the owner can approve production.

## Evidence for 01

The 375 × 667 browser capture used Lullaby water and the live score ai-1mebrp6. Each silent film sampled the controls 80 times over 20 seconds with the ocean renderer paused. The original “Who plays” section returned zero rows. The next pass returned four. Reviewed both contact sheets and the expanded piano controls.

| Observation | Response |
| --- | --- |
| The heading ran straight into Nature with no instruments | Derive players from the current destination |
| Changed songs could substitute the wrong species | Use the same four families as the water |
| An animal name alone did not explain its sound | Show the instrument first |
| The player list came after eight unrelated levels | Move the players to the top |
| Bass could refer to a player or a tone control | Give instrument controls separate identities |
| The old solo path removed live backing even when it contained the solo | Use the same monitoring command as a hold in the water |
| The main levels are small vertical strips | Address in 02 |
| There are no persistent numerical values | Address in 02 |
| The contact sheet shows a crowded two-column list | Address in 02 |
| The place grid and controls push other players below the fold | Check expanded rows at small sizes in 02 |

- The catalogue test enumerates all 1,854 combinations and checks names, animal and control identity. It does not render all 1,854 scenes.
- The level tests use a live score and a recording. The browser test operates all four solo, mute and return controls in both and checks the commands reaching the player and saved state during solo.
- Run `python scripts/ocean-ensemble.py http://127.0.0.1:5317` against Vite from web. Presence of controls is separate from visible bodies and audible parts. Those have their own checks above.

The first full run exposed missing species in the older stage-only host. Restored its cast fallback. The fresh run passed type checking, all 1,525 tests and the build, with the large chunk warning.

## Evidence for 02

The first Sound screen now has four horizontal native sliders. Percentages represent slider position, not perceived loudness or decibels. Music controls the song bed, Animals controls the companion group, and Every slider exposes the individual instruments. Mix by animal retains the spatial controls.

| What stood out in the first two captures | Response |
| --- | --- |
| The four thin, upright controls had short travel | Horizontal sliders with 44 px touch height |
| A tap could unexpectedly mute a whole group | Tapping the track selects a position |
| No visible value | Show each percentage |
| Exact changes were hard with a thumb | Tap the value for one-point adjustments |
| Individual levels were mixed with navigation | Separate Every slider and Mix by animal |
| The detailed rows hid extra actions | Add a disclosure arrow |
| Muting a custom level lost the value | Restore the previous nonzero value in the open row |
| The original mix marker went missing with native sliders | Keep a tick at the written position |
| Reset confirmation floated over a slider | Confirm in the reset button |
| Restore was almost hidden on a short phone | Shorter rows and a compact layout |

Three 20-second captures at 375 × 667 used a paused background, four samples each second and no audio. The browser tests checked taps on the tracks, plus and minus, keyboard arrows, stored values and reset at 320 × 568, 375 × 667, 390 × 844, 667 × 375 and 844 × 390. They also checked opening the animal view, going back and returning a muted Piano to 49%. Checked the full page set with ocean-touch.py and ocean-access.py. Run `python scripts/ocean-mixer.py http://127.0.0.1:5317` from web with Vite running.

Type checking, all 1,525 tests and the production build passed. The large chunk warning remains.

## Evidence for 03

The session now keeps an editable ocean mix and a separate saved snapshot. Keeping it in the ocean preserves older song-specific saves, which are available as Song mix on their original track. Device volume and the world are independent. Placement, note density and tuning remain song preferences.

The browser film starts from Piano at 68% and brown noise at 12%. After saving, changing to a live song and resetting, the first run had no My mix choice and ended at 50%. The final run restored Piano to 68%. The three control films each have 80 samples across 20 seconds of desktop touch interaction with a paused background. Checked the frames in contact sheets.

| Observation or risk | Change or evidence |
| --- | --- |
| My mix disappeared with the original song | Keep an ocean snapshot |
| A reset made the previous balance inaccessible | Recall independently of the editable levels |
| Older song saves could be lost | Preserve them separately |
| Saved noise included a colour that the comparison ignored | Compare colour and amount |
| A preset appeared selected even with noise added | Include noise in the original mix check |
| Equivalent levels could compare differently when keys were reordered | Compare levels by channel |
| Silence could inherit a new song's defaults | Store explicit values including zero |
| The save message obscured other controls | Show confirmation in the fine-tuning instructions |
| Reset confirmation covered the bottom preset names | Use the selected preset as feedback |
| Water and Sound had separate rounding logic | Route all three control paths through the same setter |

Run `python scripts/ocean-carry.py http://127.0.0.1:5317` against Vite. A touch drag on the projected animal changed its own level only. Cancelling solo restored the previous audio commands and left settings intact. Checked the fine slider, recalled the snapshot on another song, travelled to Ice Cave and checked the stored mix after reload. The state tests also compare the working mix across all 103 titles and restore an older save. These are control and persistence checks, not an assessment of perceived loudness.

Type checking, all 1,527 tests and the build passed. The large chunk warning remains.

### 04 · Seeing companions

Three 20-second Focus to Ice Cave visits at 375 × 667, four samples per simulated second. Inspected each sequence as an 80-frame contact sheet, with counts per frame. The first frame with all four families loaded and projected inside the picture moved from 9 s to 0.5 s and then 0.75 s. The number of frames with all four together was 35, 24, then 31 out of 80. Arrival improved, continuous group visibility in this particular passage did not. Passes and exits are still allowed.

| Problem | Action or remaining limit |
| --- | --- |
| The previous destination's waiting time carried over | Restart the arrival interval |
| Only the initial visit used near entrances | Time entrances from each arrival |
| Extra schoolmates came ahead of missing families | Give each instrument its first swimmer first |
| New leaders could enter behind the camera | Start the new group ahead |
| Scenery delayed two models | Request all four before local scenery |
| A dismissed player could stay absent on a repeat visit | Clear old dismissals when the cast is emptied |
| A recent call could bias the new family | Clear old calls on arrival |
| A quiet passage looked like a missing part | Count scheduled starts separately from bodies and test all-zero notes |
| In Hibernation, eight family windows were entirely outside the frame | Ease one swimmer back after the family leaves view for three seconds |
| In Fire, eleven were outside, including all four together | Use the actual lens and camera position and check the whole family before guiding one back |

Run `python scripts/ocean-visibility.py http://127.0.0.1:5317 /tmp/visibility.csv` against Vite. The same route through 18 worlds × 103 titles gave 7,416 instrument windows of 15 seconds, sampled twice a second after loading. With arrival changes only, 192,665 of 222,480 samples were in frame. With the return current, 200,322 were in frame. No family missed an entire window on the rerun. All were loaded and present. Default controls had no mutes. A separate test checks deliberate muting. No score starts were scheduled in 3,402 instrument windows according to the separate seeded live score report. Stereo part activity is unknown.

These are camera projections in simulated swims, with audio paused. They cannot tell if an animal is hidden by rock, another animal or interface text. The initial frame can still be missing models. Resolve occlusion, passes and device loading under 08, 09 and 20.

Type checking, all 1,528 tests and the build passed. The large chunk warning remains.

### 05 · Eighteen countries, real nature, a voice

| Part | What is there now | What is not proven |
| --- | --- | --- |
| Worlds | Each world has a file in `web/src/world/ocean/vistas/` (light, floor, plants, what waits along the way). The four skies have `skies` of their own | Speed and heat on a phone |
| Animals | They steer round each other and round your path, answer a touch, jellies are redrawn | Close range at full resolution |
| Songs | 122 in one wheel, the world's own first. Extra tracks and your own files are split between the animals. Nothing ends | Listening |
| Nature | Ten real recordings (`web/public/nature/CREDITS.md`), as loud as the generated sounds they replace, which stay as a fallback | Listening |
| Voice | Calm, Voice: 416 spoken lines made with an open model (`web/scripts/voice.py`), and your own words spoken on the phone after one 68 MB download | Listening, everything on an iPhone |
| Pages | Worlds shelf, arrows beside the songs, three first lessons shown once, dark while a timer runs | Landscape and large text on the new Music page |
