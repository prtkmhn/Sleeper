# Lull preview

Open `/?studio` for the comparisons. The normal route stays a swim. The studio lets you inspect the four players of each world without changing your saved trip. Opening a swim link deliberately visits that world.

## A trip with a song of its own

The browser film starts in Focus with Rainy Outside selected, opens the map and chooses Ice Cave. I checked the 80 samples per pass on contact sheets and checked selected frames at larger sizes. These are 20 seconds of simulation at four frames per second. The browser runs much more slowly in software. The films are silent and the session checks identify the requested song, not what reached headphones.

| What got in the way | Change or remaining check |
| --- | --- |
| The name during a swim could refer to music or scenery | A separate destination heading and a quieter song subtitle |
| There was no visible way to find the map | A chevron and a tappable world name alongside pinch |
| A title during the first greeting could cover the lesson | Show the title when the controls are available |
| Opening the controls could leave the destination hidden | Bring the title back with the five words |
| After zooming out it was hard to identify the starting point | Highlight the world rather than the chosen song |
| There was no obvious way to stay where you were | Return to the current world from the map |
| The first film reached ice with rain still selected | Deliberate arrivals choose the destination song, with exclusions respected |
| Picking a song could recolour the controls | Source the view and colour from the world |
| Reloading could restore the song in a different place | Save both choices and consume the entry link once |
| The heart's fixed width also applied to the destination in the second film | Scope that width to the favourite and test title layout as well as taps |

During a deliberate change the camera still travels through the intervening scenery. The contact sheets show very little of the passage at this sample rate. Verify that movement on a phone.

## Sound evidence

No live score assigns all four instruments. During a seeded 15-second opening the sampler scheduled strings in 85 scores, piano in 54, clarinet in eight and flute in four. This counts starts, not loudness. Studio shows the measured openings alongside the roles. An animal can accompany a score that lacks its own part.

A live part now changes before the instruments are added together. A raised companion can also lower the stereo backing while it plays. A stereo recording still contains its original instruments. The Lullaby separation experiment remains in the listening room only. No catalogue recording was replaced.

The original Ice Cave quartet is a separate study. Both versions measured −20 LUFS. The piano is most active from ten to sixteen seconds during the focus interval. The rain comparison uses a public domain recording and both versions measured approximately −30 LUFS. Neither comparison is a listening verdict.

## Repeat the checks

Run the web development server. Substitute its origin for ORIGIN below. The browser scripts need Playwright and Chromium.

- `python scripts/ocean-destination.py ORIGIN` follows a manual song, two destinations and a reload.
- `python scripts/ocean-touch.py ORIGIN` checks native touch targets and focus.
- `python scripts/ocean-access.py ORIGIN` covers map, library, portrait, landscape, safe areas and larger text.
- `python scripts/ocean-music.py ORIGIN` exercises rapid swipes, closing and superseded requests.
- `python scripts/studio.py ORIGIN --models` checks the comparison players and sample portraits.
- `node --import tsx scripts/live-voices.ts 15 > src/studio/openings.csv` regenerates the instrument counts.
- `node --import tsx scripts/texture-check.ts` reports weighted level and short-step energy at three sample rates.
- `node --import tsx scripts/ice-study.ts` renders the quartet with the project bank and ffmpeg.

See [music controls](music-review.md), [companions](companion-review.md) and [remaining checks](TODO.md).
