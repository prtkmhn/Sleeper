const examples = [
 {
 name:'Parrotfish Morning', duration:32, files:['live-original','live-solo','live-mute','live-focus'],
 tips:['Listen for piano, then switch to Solo to hear its part in isolation.','Only the piano voices from the live arrangement. Some phrases have gaps.','The same passage with its piano voices turned off.','From 6 to 26 seconds, piano rises 6.7 dB and the other parts fall 1.3 dB over 350 ms. Compare with Original.'],
 notes:'The live piano and the rest add back to the original within rounding error before the limiter. From 7 to 25 seconds, Original and Focus both measured −21.07 LUFS. This tests one song with a timed move. Animal gestures are still separate.'
 },
 {
 name:'Lullaby · 21', duration:21, files:['rec-original','rec-piano','rec-muted','rec-focus'],
 tips:['The unaltered recording from 17 to 38 seconds. Compare it with Focus at the same volume.','Estimated piano only. Listen for traces of other instruments or a watery sound.','The estimated part is subtracted. Listen for remaining piano or gaps in other parts.','The estimated piano is 6 dB stronger relative to the rest throughout this excerpt.'],
 notes:'Original and Focus both measured −19.6 LUFS. Demucs estimated the piano from stereo. We have no separate original tracks to check it against. Combining all six estimates left a measurable difference, so Original uses the recording itself. This test does not isolate flute, clarinet or strings.'
 }
]
