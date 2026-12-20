# Lull: working notes

A place to think the app through before building more. Nothing here is code.

## What Lull is
- An adaptive soundscape app. The music is made live on the device, never a loop.
- It has 23 modes and 17 guided sessions: sleep, focus, naps, move, a wake-up alarm and a journey through the history of life.
- The screen is an underwater world in WebGL. Each animal group is one part of the music: melody, low notes, chords, beat or ripples.
- Live: https://sleeper-beige.vercel.app (a push to `main` deploys).
- Repo: https://github.com/prtkmhn/Sleeper. The work branch is `claude/lull-v2`.
- Web app: `web/` (Vite, React, TS). Music engine: `web/src/dsp/engine.ts`. World: `web/src/world/`. Screen and controls: `web/src/ui/Garden.tsx`, `GardenControls.tsx` and `Sheets.tsx`.
- The iPhone app (`ios/`) is on hold until the web app is right.

## Rounds so far
| Commit | What changed |
|---|---|
| 74a068e, a0f477d | First rebuild: animals as voices, more animals, a wider biome |
| 221d40f | Rounds 2–3: animal moods shape the music, lit animals, a richer sea floor |
| be882f6 | Round 4: each world gets its own music, social animals, floors, a guide |
| 5778750 | Round 5: animals on fixed loops with a small music effect, a wide camera, a calm start, fewer gestures, mix controls, a home reef, more detail, a quieter ocean |

## What the owner said (in short)
- All the music sounds the same, and there's too much background noise. There's little control on screen, and it keeps falling back to the old buttons.
- The music needs science behind it: why this sound, for this reason.
- Round 4: the animals' randomness took control away. Volume jumped, things changed at random, and every control was a drag.
- The animals need rhyme, rhythm, pattern and route.
- The view should be much more zoomed out, so the animals read as patterns.
- The start is too much for anyone new.
- After round 5: sound works on the phone but not on the PC. The phone controls aren't thought out. "Feels AI generated, nothing has been thought out."

## Known open problems
- **PC sound:** on the PC the output level matches the old version (about 0.04–0.05), so the engine is fine. The cause is probably the browser tab or the audio output device. Not checked yet.
- **Phone controls:** never designed for a thumb. The buttons hide by themselves, and gestures still overlap: drag an animal, swipe, draw, map.
- **No single idea of what the screen is for:** a toy, a mixer, a sleep screen, or a show?
- **Animal names:** two groups can carry the same name and part (for example "The fish · melody" twice).
- **Mode choice:** the hour picks the mode (at night it's "Sleep · Asleep"), which is very sparse on purpose. That can read as "no music".
- **Too much at once:** jellies, dots and labels still crowd the front in some worlds.

## Questions to think through
1. Who opens Lull, when, and what do they want in the first 10 seconds?
2. What is the screen for: to watch, to play, or to fall asleep to? Pick one main job.
3. What are the 3 things a person must be able to control, and with what thumb motion?
4. What should the animals mean? Decoration, a visual of the music, or a controller?
5. How should modes differ, so each one has a clear reason to sound the way it does?
6. What does "done" look like on a phone, in one sentence?

## How to use this folder
Put decisions in `decisions.md` (date, decision, why). Put sketches and screenshots in this folder too.
