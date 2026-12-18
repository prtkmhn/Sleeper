# Lull

Adaptive soundscapes for focus, relax and sleep, made on the device. Free, no account, no tracking.

Lull composes endless music from your time of day, daylight, local weather, heart rate and step pace, in 23 modes and 17 guided sessions. You steer it in the Deep Garden, a living 3D sea drawn by Lull's own code: depth is your mood, each mode has its own realm and animals, and the Journey of Life session rises from the first cells to the surface in seven eras.

The music is played by real instruments (strings, upright piano, harp, glockenspiel, flute, marimba, bells) recorded by Versilian Studios and Ivy Audio and released for free use; see `web/public/samples/CREDITS.md`. Melodies come from several short loops of different lengths that drift against each other, so the music keeps changing without repeating, over voice-led chords that move slowly.

- `shared/` mode definitions and test fixtures used by both apps
- `web/` the browser app (Vite + React, AudioWorklet engine, installable as a PWA)
- `ios/` the iPhone app (SwiftUI, AVAudioEngine, HealthKit, Core Motion, widgets, Live Activity, Siri)

## Web

```
cd web && npm install && npm run dev
```

## iPhone

On a Mac with Xcode, with your iPhone plugged in:

```
ios/install.sh
```

That builds, signs with your Apple ID and installs. Step by step, and what to do if it stops: [INSTALL.md](INSTALL.md).
