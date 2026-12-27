# Opening the sea

I tested a production build on a local HTTP server in Chromium with software WebGL. The film samples a real 20 seconds at 320 × 568, three frames a second, including startup. The slow machine and screen capture both affect timing. A draw sent by JavaScript can sit behind seconds of graphics work. The film matters more than that number.

## What I changed after looking through the frames

1. The old brown opening belonged to another sea. Read the destination before mounting the first canvas.
2. A generic loading message sat over the scene. Begin with water and motes drawn in the document, with a separate cloud treatment for sky.
3. A time suggestion could briefly dye a direct link green. An explicit world takes priority.
4. The first touch could disappear during loading. Remember a tap even before React mounts and finish a gesture that straddles the first picture.
5. On touchscreens, audio activation arrives on release. Connect and resume there. Warm the catalogue and sound processor on a suspended context.
6. A second graphics context and a long list of unused effects competed with the first picture. Select passes by lens and habitat, share shader stages and queue later ones.
7. The animal could appear without its rider. Request both rough shapes first. Draw the pair together and lift them into view.
8. Detailed skins for distant animals could block the first picture. Delay their workshop requests. Reserve the wider seam padding for their final coats.
9. The ground drew before the rider. Clear the haze from nearby sand first, then from distant scenery.
10. A second visit could stall on graphics work despite a cached model. Bound and validate the model store, poll for first-draw completion on software WebGL, and move the page blur checks out of the first draw.

## Repeating the checks

From web, build and serve dist on localhost. Run `python scripts/ocean-offline.py http://127.0.0.1:4173` using the server's port. It uses a fresh temporary browser profile, keeps one Lullaby piece, disconnects and revisits, then tries an unavailable recording. The test also checks a model cache hit. The two browser caches serve different purposes. Recordings remain in the song cache across updates. Only generated geometry goes into the bounded model store.

The initial shader tests cover sky, kelp and deep water at different quality levels. The model tests reject missing attributes and distinguish shape, fit and detail. Browser timings use a low-level signal threshold of 0.0002, without a speaker or an iPhone.

## Results and limits

On the original Lullaby capture, the visible world was offered at 3.80 s and the first rider draw was sent at 12.07 s. The initial tap did not start playback. The browser linked 91 programs over 20 seconds. In the last cold film the first water painted at 136 ms. The first rider draw was sent at 1.28 s after 14 program links, with 48 over 20 seconds. The actual rider appeared around 6.5 s. The quick reload used saved geometry and sent the first rider draw at 1.40 s, but the film still took around 4 s to show the rider. Its first paint was 1.02 s. The main bundle still triggers Vite’s size warning.

Without recording the screen, a separate processor reading the output found a signal about 217 ms and 118 ms after the delivered touches in a cold and repeat pair. On the repeat the browser held up input delivery while drawing. Under heavier load, delays of several seconds still occur, including sound startup on a repeat visit during capture. Instrumentation around graphics calls showed long page stalls outside the individual calls as well. No claim of a 300 ms guarantee, universal sub-second paint or 1.5 s repeat reveal. Neither phone timings nor speaker latency have been measured.

I checked additional openings in Ocean at quality 0, Study at 1, Ice Cave and Fire Vents at 3. I also repeated a first visit, offline playback with only one piece retained, and the missing recording check on the production server.
