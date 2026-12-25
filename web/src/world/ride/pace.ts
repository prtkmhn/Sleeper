// How the music moves the animal. A slow song is a long glide, a fast one a rush; every stroke of the tail falls on the beat.
import { clamp } from './sky';

/** What is sounding now: beats a minute, beats since the piece began, and how strong it is against its own usual, 0..1. */
export interface Beat { bpm: number; beat: number; energy: number }
/** Metres a second at the slowest and the fastest song, and their beats a minute. */
const SLOW = .9, FAST = 6.6, FROM = 44, TO = 120;
export const speedOf = (bpm: number) => SLOW * (FAST / SLOW) ** clamp((bpm - FROM) / (TO - FROM));
/** How many beats one stroke takes: a whole musical count, whichever lies nearest to the animal's own way of swimming. */
export function beatsFor(bpm: number, radians: number): number {
  const wish = 2 * Math.PI / radians * bpm / 60;
  return [1, 2, 4, 8, 16].reduce((a, b) => Math.abs(Math.log(b / wish)) < Math.abs(Math.log(a / wish)) ? b : a);
}

export class Pace {
  /** Metres a second, and 0 for the slowest song to 1 for the fastest. */
  speed = 1.6;
  fast = .2;
  /** Where the tail is in its stroke, and how strongly it pushes now, -1..1. */
  stroke = 0;
  push = 0;
  /** How wide it beats: a hard swimmer works more. */
  reach = 1;
  private rate = 1;
  private cruise = 1.6;

  /** `own`: how quickly this animal beats when nobody hurries it, radians a second. `rest`: 0..1, everything settles. */
  step(dt: number, now: Beat | undefined, own: number, rest = 0): void {
    const bpm = now?.bpm || 50, energy = now ? clamp(now.energy) : .25, fast = clamp((bpm - FROM) / (TO - FROM));
    this.fast += ((now ? fast : fast * .5) - this.fast) * Math.min(1, dt * .7);
    // Strong music swims harder, a quiet passage glides. Speeding up takes a second or two, as it does for something heavy.
    const goal = speedOf(bpm) * (.55 + .85 * energy) * (1 - .55 * rest);
    this.cruise += (goal - this.cruise) * Math.min(1, dt * (goal > this.cruise ? .9 : .55));
    const wish = own * (.6 + .95 * this.fast) * (.85 + .3 * energy), beats = beatsFor(bpm, wish), rate = 2 * Math.PI * bpm / 60 / beats;
    this.rate += (rate - this.rate) * Math.min(1, dt * 1.5);
    let step = this.rate * dt;
    if (now) {
      const off = 2 * Math.PI * now.beat / beats - this.stroke, turn = off - 2 * Math.PI * Math.round(off / (2 * Math.PI));
      // Falls in with the beat little by little, and never swims backwards.
      step += Math.max(-.6 * step, Math.min(.6 * step, turn * Math.min(1, dt * .9)));
    }
    this.stroke = (this.stroke + step) % (2 * Math.PI * 64);
    this.push = Math.sin(this.stroke);
    this.reach += (.78 + .34 * this.fast + .22 * (energy - .5) - this.reach) * Math.min(1, dt);
    // Each stroke gives a push, then it glides: slow animals more than quick ones.
    this.speed = this.cruise * (1 + (.30 - .16 * this.fast) * this.push);
  }
}
