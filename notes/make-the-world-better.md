# Task: make the world better (LOOK job)

Branch: `astra/look` (based on `claude/lull-v2` @ 5778750). Owns only `web/src/world/`.
Do NOT edit `web/src/ui/` or `web/src/dsp/` (the `astra/feel` branch owns those). Never push to `main` (main auto-deploys).

Read first: `notes/README.md`, `notes/decisions.md`, `ASTRA_TASK.md`.

## Goal
Lull is a calm app for anybody: meditation, chilling, relaxing, sleep. Calm comes first. The fish show the music and can be touched. Every visual choice needs a reason.

## Already done on this branch (WIP commit, written by GPT Astra, not reviewed)
- Camera zoomed out properly on phones, so groups read as patterns.
- Fish stay on their loops instead of darting to random waypoints.
- Sea floor lowered (it was hiding the blue whale in Sleep).
- Routes moved out from under the center play button so taps hit animals.
- 60 fps on the six main worlds at 390x844, 2x DPR (desktop GPU; real phone not checked).
- Warning: two runs edited the same files at once. Review the diff carefully.

## Left to do
1. Make it actually prettier: water surface, light shafts, depth fog, colour. The owner says it "looks good but could look much better".
2. Each world gets its own clear look (palette, light, floor), not the same scene recoloured.
3. Less clutter at the front: jellies, dots and labels must not crowd the view.
4. Animals slow enough to follow and tap on a phone.
5. Keep phone performance (target 60 fps; idle cap is 30 fps in `Garden.tsx`).
6. Test at 390x844 and 1280x800 with screenshots; run build, typecheck and tests in `web/`.
7. Write `ASTRA_REPORT.md` (what changed, why, what is left) and commit to this branch.
