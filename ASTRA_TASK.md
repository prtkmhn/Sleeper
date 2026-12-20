# Job: LOOK (world visuals) for Lull
Read notes/README.md and notes/decisions.md first. Think deeply about what the owner wants: a calm app for anybody (meditation, chilling, relaxing, sleep). Calm first; the fish show the music and can be touched. Every visual choice needs a reason. Plan first, then build.

Do:
- Make the underwater world clearly more beautiful: water surface, light, sea floor, depth, colour. Each world must have its own distinct look.
- Camera much more zoomed out, so animal groups read as patterns.
- Animals swim SLOWLY on smooth, readable routes, slow enough to follow and tap on a phone.
- Cut clutter at the front (jellies, dots, labels crowding the view).
- Keep it fast on a phone (60fps target; test small screens 390x844 and desktop 1280x800).

Only edit files under web/src/world/ (and shaders/assets it owns). Do NOT edit web/src/ui/ or web/src/dsp/ - another agent owns them.
Run the build/typecheck/tests in web/ and fix errors. Commit to this branch (astra/look) with clear messages. Never push, never deploy, never touch main.
At the end write ASTRA_REPORT.md: what you changed and why, what you could not finish.
