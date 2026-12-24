// Version 2 of the close view: one animal that is really there. It swims to your finger, turns round to follow it,
// looks at you when you let it be, and has a trick of its own. Places are on the glass, -1..1 with y up.
const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export type Trick = 'loop' | 'roll' | 'dash' | 'pulse';
export type Body = 'vertical' | 'lateral' | 'wing' | 'paddle' | 'drift';
/** What each kind of body does best, and how long it takes over it. */
const TRICKS: Record<Body, [Trick, number]> = { vertical: ['loop', 2.1], wing: ['loop', 2.6], paddle: ['roll', 2.8], lateral: ['dash', 1.7], drift: ['pulse', 2.6] };
export const trickOf = (body: Body): Trick => TRICKS[body][0];

export interface Around {
  /** Where the finger is, if there is one. */
  hand?: readonly [number, number];
  /** Width over height of the glass, so a slope on it is a slope in the water. */
  aspect: number;
  /** The highest it may swim: under the waves by the shore. */
  top: number;
  /** 0 left alone .. 1 called right up to you. */
  near?: number;
  /** Reduced motion: no wandering and no tricks. */
  still?: boolean;
}

const NEVER = -99;
export class Pet {
  x = 0; y = 0; vx = 0; vy = 0;
  /** Which way it faces: 0 to the right, half a turn to the left, a quarter turn straight at you. */
  yaw: number;
  /** Nose up or down, lean, and a turn head over tail, all in radians. */
  pitch = 0; bank = 0; loop = 0; bend = 0;
  /** How much of its usual size on the glass. */
  grow = 1;
  /** How hard it swims, 0 resting .. 1.5 darting. */
  effort = 0;
  /** 0..1 while the little ones burst apart. */
  burst = 0;
  private time = 0; private sense: number;
  private led = 0; private near = 0; private rest = 0; private free = 0;
  private lookAt = NEVER; private trickAt = NEVER; private poke = 0;

  constructor(private readonly body: Body, facing: number, private readonly seed = 0) {
    this.sense = facing < 0 ? -1 : 1;
    this.yaw = this.side();
  }
  private side(): number { return this.sense > 0 ? .2 : Math.PI - .2; }
  /** It turns to you with a little nod. */
  greet(): void { this.lookAt = this.time; this.poke = 1; }
  trick(): void { this.trickAt = this.time; }

  step(dt: number, around: Around): void {
    dt = Math.min(dt, .1);
    this.time += dt;
    const { hand, aspect, top, still } = around;
    const [kind, long] = TRICKS[this.body];
    const u = still ? 1 : clamp((this.time - this.trickAt) / long), act = Math.sin(Math.PI * u) ** 2;
    this.free = hand ? 0 : this.free + dt;
    this.led += (+!!hand - this.led) * (1 - Math.exp(-dt * (hand ? 5 : 1.6)));
    this.near += ((around.near ?? 0) - this.near) * (1 - Math.exp(-dt * 5));
    this.poke *= Math.exp(-dt * 3.2);

    // Where to: under the finger, or on a slow stroll of its own.
    const t = this.time + this.seed * 7, stroll = still ? 0 : smooth(.4, 2.4, this.free);
    let tx = hand ? clamp(hand[0], -.64, .64) : stroll * .34 * Math.sin(t * .42);
    let ty = hand ? clamp(hand[1], -.56, .7) : stroll * .15 * Math.sin(t * .63 + 1);
    tx *= 1 - .55 * this.near; ty *= 1 - .55 * this.near;
    if (kind === 'dash') tx += this.sense * .62 * Math.sin(Math.PI * 2 * u) * act;
    else ty += (kind === 'pulse' ? .34 : .2) * act;
    ty = Math.min(ty, top);
    // A spring without a bounce. It leaps after a finger and ambles on its own.
    const w = u < 1 ? 8 : hand ? (this.body === 'drift' ? 6.5 : 9.5) : 2.4;
    // Solved exactly, so a slow phone lands in the same place as a fast one.
    const e = Math.exp(-w * dt);
    const spring = (p: number, v: number, to: number): [number, number] => { const d = p - to, c = v + w * d; return [to + (d + c * dt) * e, (v - w * c * dt) * e]; };
    [this.x, this.vx] = spring(this.x, this.vx, tx);
    [this.y, this.vy] = spring(this.y, this.vy, ty);
    const across = this.vx * aspect, speed = Math.hypot(across, this.vy);
    this.rest = speed < .12 ? this.rest + dt : 0;

    // It turns through facing you, never by flipping over.
    if (Math.abs(this.vx) > (hand || u < 1 ? .16 : .045)) this.sense = this.vx < 0 ? -1 : 1;
    const round = (this.time + 6.4) % 12, since = this.time - this.lookAt;
    const look = Math.max(
      smooth(0, .25, since) * (1 - smooth(1.5, 2.4, since)), .9 * this.near,
      hand ? .75 * smooth(.5, 1.1, this.rest) : still ? 0 : smooth(6.6, 7.6, round) * (1 - smooth(10, 11.4, round)));
    const to = mix(this.side(), Math.PI / 2 - this.sense * .36, look);
    const before = this.yaw;
    this.yaw += (to - this.yaw) * (1 - Math.exp(-dt * (hand ? 8 : u < 1 ? 7 : 3.6)));
    const turn = (this.yaw - before) / Math.max(dt, 1e-3);
    const ease = 1 - Math.exp(-dt * 8), flat = this.body === 'drift';
    this.pitch += ((flat ? .1 : .85) * Math.atan2(this.vy, Math.abs(across) + .4) - this.pitch) * ease;
    this.bend += (clamp(turn * .09, -.3, .3) - this.bend) * ease;
    this.bank = flat ? -clamp(this.vx * .3, -.5, .5) : -1.4 * this.bend;
    this.loop = 0;
    if (u < 1 && u > 0) {
      const go = u * u * (3 - 2 * u) * Math.PI * 2;
      if (kind === 'loop') this.loop = go;
      else if (kind === 'roll') this.bank += go * this.sense;
      else if (kind === 'dash') this.bank += go * this.sense;
    }
    this.burst = act;
    const pulse = kind === 'pulse' ? .16 * act * Math.sin(this.time * 9) : 0;
    this.grow = mix(1 - .26 * this.led, 1.4, this.near) * (1 + .1 * look * (1 - this.near) + .12 * this.poke + pulse);
    this.effort = clamp(speed * .9 + act * .9 + this.poke * .5, 0, 1.5);
  }
}
