# Lull

Adaptive soundscapes for focus, relax and sleep, made on the device. Free, no account, no tracking.

Lull composes endless music from your time of day, daylight, local weather, heart rate and step pace, in eleven modes: Focus, Relax, Sleep, Move, Study, Recovery, Uplift, Rainy Outside, Fireside, Ocean and Colored Noise.

The music is played by real instruments (strings, upright piano, harp, glockenspiel, flute, marimba, bells) recorded by Versilian Studios and Ivy Audio and released for free use; see `web/public/samples/CREDITS.md`. Melodies come from several short loops of different lengths that drift against each other, so the music keeps changing without repeating, over voice-led chords that move slowly.

- `shared/` mode definitions and test fixtures used by both apps
- `web/` the browser app (Vite + React, AudioWorklet engine, installable as a PWA)
- `ios/` the iPhone app (SwiftUI, AVAudioEngine, HealthKit, Core Motion, widgets, Live Activity, Siri)

## Web

```
cd web && npm install && npm run dev
```

## iPhone

```
brew install xcodegen
cd ios && xcodegen generate && open Lull.xcodeproj
```

Pick your team under Signing for both the Lull and LullWidgets targets, then run on your iPhone.
