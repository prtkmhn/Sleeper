# Job: FEEL (controls, music flow, app logic) for Lull
Read notes/README.md and notes/decisions.md first. Think deeply about what the owner wants: a calm app for anybody (meditation, chilling, relaxing, sleep). Every sound and control needs a clear reason. Plan first, then build.

Do:
- Phone controls built for one thumb: a side swipe must never flip the page by accident; no gestures fighting each other (drag animal, swipe, draw, map); buttons do not hide by surprise; big targets.
- EVERY single fish says what it is (not just per group): tap a fish -> "I am the beat" / "melody" / "low notes" etc., with a simple louder/quieter control for that part.
- No abrupt starts: music enters part by part like a band warming up, each part introduced (shown/named) as it enters.
- Modes clearly differ, each for a stated reason (sleep slow and dark, focus steady, chill warm...). Night mode must never be so sparse it sounds broken.
- No duplicate names like "The fish - melody" twice.
- Desktop: find why sound may not play on PC (resume AudioContext on gesture, output device, etc.) and harden it.
- Test phone 390x844 and desktop 1280x800.

Only edit web/src/ui/, web/src/dsp/ and app-level files outside web/src/world/. Do NOT edit web/src/world/ - another agent owns it (it handles animal speed and visuals). If you need a tiny hook from world, note it in the report instead.
Run build/typecheck/tests in web/ and fix errors. Commit to this branch (astra/feel). Never push, never deploy, never touch main.
At the end write ASTRA_REPORT.md: what you changed and why, what you could not finish.
