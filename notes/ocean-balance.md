# The Sound page and the four levels

The player exposes eight optional offline channels for analysis. The meter reads music, animals, nature and noise as stereo pairs before the common tone control, head turn and output limiter. It uses the shipped sample bank and local recordings. It renders the opening of each of the 18 recorded songs and all 85 live scores at midday with a repeatable seed. Each measurement uses 36 seconds, discarding the first four seconds and gating the rest in 400 ms windows with a 100 ms hop. The noise runs use eight seconds. The four instruments sit at the normal reference distance with the untouched levels and a middle tide.

Run `node --import tsx scripts/balance.ts` in web with ffmpeg available. The output includes absolute stereo LUFS and signed differences in dB. A measurement outside the checked range exits with status 1. The argument groups are noise, nature, songs and live. Set RATE=48000 for a second rate. The meter uses the first recording in each song, not every variation. Different openings, weather, seeds, arrangements and positions change the readings. The adjustment uses a moving estimate of relative power with a reference level for the instruments to avoid fighting a touch.

## What changed after the first 20 seconds

| Observation | Revision |
| --- | --- |
| Top left slider too close to Back | Move the whole row down |
| The vertical lines consumed too much of the water | Reduce their height |
| Touching a thumb was hard to see | Enlarge the active thumb |
| Noise looked on at zero | Use a cool neutral thumb at zero |
| The value was not clear without sight | Announce off or a percentage |
| Labels below competed with the names of the controls | Reduce the secondary type |
| Inactive labels were almost as bright | Dim only inactive names |
| Wide collision space kept two names away from their subjects | Match the spacing to the smaller type |
| The top labels approached the slider row | Reserve space below the row |
| Pulling Music pulled the instruments too | Give the first slider the recording or live score, keeping the combined control in Every slider |

The films hold the world still to examine the controls. They are silent. A reload interrupted one take, which was discarded. The checks cannot tell whether a transition is audible, whether a join sounds like a loop or whether a recording has objectionable hiss. No listening judgement was made. The three owner calibration clips were unavailable.

## Reference results

At 24 kHz, all 103 openings had the players between 6.18 and 7.75 dB below the music and nature between 13.04 and 17.31 dB below. All 15 sources at the top measured between −24.22 and −23.08 LUFS at 24 kHz and between −24.23 and −23.48 at 48 kHz. The independently measured noise reference is −19.65 LUFS at the top. It is below the reference level of every recorded opening. Some live scores have a quieter opening than the reference. The noise control stays independent of the song, so it can cover those quieter passages or continue to play alone when Music is off. The full-range comparisons use default master levels.

The browser passed four independent vertical pulls in the dark and on the bright reef at 375 × 667. The reference meter and browser do not measure phone speaker output or guarantee the same numbers over the entire library of alternate takes.
