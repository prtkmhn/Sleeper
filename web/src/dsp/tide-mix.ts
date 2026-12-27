import { DEFAULT_MIX, type SongMix } from '../core/mix';

/** One set of controls for the recorded and live players. These are complementary
 * first-order shelves, so at the centre detent the signal sums back to the
 * original waveform. The low pulse follows the transport, never the animation. */
export class TideMix {
  target: SongMix = DEFAULT_MIX;
  /** No recording plays yet: the animals are all of the music, so their half is not taken from them. */
  alone = true;
  ocean = false;
  fish = 1;
  movement = 0;
  ambience = 1;
  music = 1;
  recording = 1;
  animals = 1;
  melody = 1;
  bass = 1;
  rhythm = 1;
  private bright = 1;
  private low = 1;
  private pulse = 0;
  private phase = 0;
  private started = false;
  private readonly pole: number;
  private lowL = 0;
  private lowR = 0;
  left = 0;
  right = 0;

  constructor(sr: number) {
    this.pole = 1 - Math.exp(-2 * Math.PI * 185 / sr);
  }

  advance(dt: number, tide: number, bpm: number) {
    const k = this.started ? 1 - Math.exp(-dt * (this.ocean ? 15 : 38)) : 1;
    this.started = true;
    const m = this.target;
    // Rises fast at first, so the animals are heard as soon as the slider lets them in.
    this.fish += (Math.min(1, Math.max(0, (tide - .12) / .38)) ** .3 - this.fish) * k;
    this.movement += (Math.max(0, 2 * tide - 1) - this.movement) * k;
    this.music += (m.music - this.music) * k;
    this.recording += (m.recording - this.recording) * k;
    this.animals += ((this.alone ? Math.max(m.animals, Math.min(1, m.animals * 2)) : m.animals) - this.animals) * k;
    this.melody += (m.melody - this.melody) * k;
    this.bass += (m.bass - this.bass) * k;
    this.rhythm += (m.rhythm - this.rhythm) * k;
    // More headroom above the midpoint so nature can stand in front.
    const ambience = this.ocean && m.ambience > 1 ? m.ambience ** 2 : m.ambience;
    this.ambience += (ambience * (.55 + .45 * Math.min(1, tide * 2)) - this.ambience) * k;
    // Calm is the music and the water, a little softer and darker, never dull or dry. Open the upper register as
    // the animals enter, and let the listener independently shade its tone.
    const warmth = 2 ** ((.5 - m.warmth) * 2.6);
    this.bright += ((.5 + .5 * this.fish) * warmth * (1 - .15 * this.movement) - this.bright) * k;
    this.phase = (this.phase + dt * bpm / 60) % 1;
    this.pulse = .5 + .5 * Math.cos(2 * Math.PI * this.phase);
    const depth = this.movement * .18 + Math.max(0, this.rhythm - 1) * .26;
    const motion = 1 - Math.min(1, this.rhythm) * depth * (1 - this.pulse);
    this.low = this.bass * (1 + .95 * this.movement) * motion;
  }

  tick(l: number, r: number) {
    this.lowL += this.pole * (l - this.lowL);
    this.lowR += this.pole * (r - this.lowR);
    this.left = this.low * this.lowL + this.bright * (l - this.lowL);
    this.right = this.low * this.lowR + this.bright * (r - this.lowR);
  }
}
