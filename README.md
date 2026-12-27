# Lull

One calm ocean you swim through on the back of an animal. Every place in it has a song, every animal plays a part, and what you touch changes both the picture and the music. For sleep, rest and focus. Free, no account, no tracking.

## The songs

| Where | Songs |
|---|---|
| Clouds | Move · Wake Up · Ocean · Skipping Stones |
| Reef | Focus · Deeper Focus · Uplift · Recovery |
| Kelp forest | Study · Relax · Rainy Outside · Nature Elements |
| The deep | Sleep · Lullaby · Hibernation · 8D Odyssey |

Far out in the ocean lie an ice cave and fire vents.

## What your hand can do

One thumb is enough, and nothing has to be done: left alone, the song plays itself. A swipe to the side never changes the song or the page.

| Do | Get |
|---|---|
| Drag anywhere | You swim there, from song to song |
| Pull an animal to you | Its part gets louder and more of its kind come. Pushed away, it gets softer |
| Touch an animal | It plays and answers in its own way |
| Hold an animal | Its part plays alone until you let go |
| Lead one animal to another | They circle each other and play together |
| Push your own animal up or down | The stream, the animals and the music get fuller, or calmer |
| Pull the rain, the wind or the waves | More or less of it, to see and to hear |
| Pull the sun or the moon down | The timer: when it sets, the music ends |
| Two fingers together | Out, until you see the whole ocean. Touch a place and you swim there |
| Touch the light | Five words: pause, music, sound, time, calm. Everything else is behind them |

## The night

- When the timer ends, the screen goes dark and nothing more is drawn. One touch brings a dim light.
- The alarm comes with a sunrise. In the morning Lull can ask how you slept. Your answer stays on your device.
- If you want, soft noise covers snoring beside you. Lull asks for the microphone first. It counts, it records nothing and sends nothing. It works in the iPhone app and on a computer, not in a phone's browser.
- All songs can be kept on your device to play without internet. You see the size first, and nothing is downloaded before you say so. In the iPhone app they are already inside.

There are also guided sessions, focus intervals, breathing, noise colours and a mix of your own.

## Three looks

You choose in Settings, or in the address: the one ocean (`?ocean`), the ride with its four places (`?ride`) and the first sea (`?sea`).

## How it is made

Everything you see is drawn by Lull's own code in WebGL2: no pictures, no 3D files. The instruments that play live are recordings of real strings, flute, clarinet and an upright piano ([credits](web/public/samples/CREDITS.md)). They play over recorded music, some of it made with AI, some in the public domain ([credits](web/public/beds/CREDITS.md)).

- `web/` the app: React, WebGL2 and a music engine in an AudioWorklet
- `ios/` the iPhone app: the same pages carried inside, plus what only a phone can do: Lock Screen buttons, widgets, Siri, the system alarm, heart rate and sleep from Health, and music that stays in the room when you turn your head with AirPods
- `shared/` the songs and the numbers both sides test against
- `notes/` what Lull should be, and why

## Run it

Needs Node 20 or newer.

```
cd web
npm install
npm run dev
```

`npm test` runs the tests, `npm run build` makes the site. In a browser on a phone, "Add to Home Screen" installs it.

## Put it on an iPhone

On a Mac with Xcode, with your iPhone plugged in:

```
ios/install.sh
```

It builds, signs with your Apple ID and installs. Step by step, and what to do if it stops: [INSTALL.md](INSTALL.md).
