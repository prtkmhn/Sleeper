import { midiToHz } from '../core/music';

export const MAX_MIDI = 76;
export const MAX_HZ = midiToHz(MAX_MIDI);
export const MIN_ATTACK = 0.06;

/** Bring high notes down by whole octaves so even a harmony stays in key. */
export function songMidi(midi: number) {
  return midi <= MAX_MIDI ? midi : midi - 12 * Math.ceil((midi - MAX_MIDI) / 12);
}

/** Keep a continuous rise (gesture or motif) in range without folding individual steps. */
export function phraseRoot(root: number, span = 24) {
  return songMidi(root + span) - span;
}
