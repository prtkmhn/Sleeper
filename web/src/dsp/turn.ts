/** In samples, about a tenth of a second: the angle comes a dozen times a second, and the music glides between. */
const EASE = 4800;

/** The stereo picture stays in the room while your head turns (AirPods tell the angle: night/head.ts).
 *  A turn of a constant-power picture, as in ios/Lull/Audio/HeadTurn.swift. Costs nothing while the head is straight. */
export class Turn {
  /** Where to, in radians. */
  target = 0;
  on = false; left = 0; right = 0;
  private a = 0; private step = 0;
  /** Once for every block of sound. */
  begin(frames: number): void {
    const far = this.target - this.a;
    this.on = Math.abs(this.target) > .002 || Math.abs(this.a) > .002;
    if (this.on) this.step = far * (1 - Math.exp(-frames / EASE)) / frames; else this.a = 0;
  }
  tick(l: number, r: number): void {
    // Up to a fifth of a turn these few terms are as good as sin and cos.
    const a = this.a += this.step, q = a * a, c = 1 - q / 2 * (1 - q / 12), s = a * (1 - q / 6 * (1 - q / 20));
    this.left = c * l - s * r; this.right = s * l + c * r;
  }
}
