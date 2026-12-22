# Lull

A calm sea you listen to, and can gently conduct. Endless music for focus, relax and sleep, made on your device. Free, no account, no tracking.

Every animal is an instrument. Rest a finger on the water and they come to you; tap one and it swims to the middle and plays a solo while the others back it. Leave it alone and the song plays itself, never the same twice.

| World | Songs |
|---|---|
| Glowing Abyss | Sleep · Lullaby · Hibernation · 8D Odyssey |
| Kelp Forest | Study · Relax · Rainy Outside · Nature |
| Sunlit Reef | Focus · Deeper Focus · Uplift · Recovery |
| The Surface | Move · Wake Up · Ocean · Skipping Stones |

**Controls, the same in all 16, made for one thumb**

| Do | Get |
|---|---|
| Nothing | The song tells its own story: start, grow, big moment, settle |
| Rest or move a finger slowly | Animals look, come and follow; the music stays the same |
| Tap an animal | It plays a solo |
| Slide the Tide, calm to full | More animals, light and movement, and richer music, together |
| Quick swipe | Next song |
| Sounds · Play · Timer | The only three buttons |

Also in it: a pick for right now from your time of day and weather, typed wishes, 17 guided sessions, focus intervals, sleep timer, wake alarm, noise colours, a mix sheet, step pace for Move, and heart rate on iPhone. It works offline.

The sea and every animal are drawn by Lull's own code (WebGL2, no model files). The music is played by real instruments (strings, upright piano, harp, glockenspiel, flute, marimba, bells) recorded by Versilian Studios and Ivy Audio and released for free use; see `web/public/samples/CREDITS.md`. Several short loops of different lengths drift against each other over slow, voice-led chords, so the music keeps changing.

- `shared/` songs, casts and test fixtures
- `web/` the app (Vite + React, WebGL2, AudioWorklet engine, installable as a PWA)
- `ios/` the iPhone app: the same web app carried inside, plus Lock Screen controls, haptics, heart rate, system alarm, widgets and Siri
- `notes/` what the app should be, and the decisions behind it

## Web

```
cd web && npm install && npm run dev
```

`npm test` runs the tests, `npm run build` makes the site.

## iPhone

On a Mac with Xcode, with your iPhone plugged in:

```
ios/install.sh
```

That builds, signs with your Apple ID and installs. Step by step, and what to do if it stops: [INSTALL.md](INSTALL.md).
