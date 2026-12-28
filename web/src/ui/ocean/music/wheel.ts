export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;
export const nearby = (songs: readonly string[], index: number) =>
  [...new Set([-1, 1, -2, 2].map(k => songs[wrapIndex(index + k, songs.length)]))].filter(id => id && id !== songs[index]);

/** Distances are fractions of a viewport and velocity is in widths per second.
 * One deliberate swipe always advances once. A long throw coasts up to four. */
export function steps(dx: number, speed: number) {
  if (Math.abs(dx) < .06) return 0;
  const fast = Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > .42;
  return Math.sign(dx) * (fast ? Math.min(4, Math.max(1, Math.floor(Math.abs(speed) / 1.8))) : 1);
}

// Lock to the first clear direction. Diagonal thumb travel should never
// dismiss the library and change a song on the same gesture.
export function axis(dx: number, dy: number): 'x' | 'y' | undefined {
  const x = Math.abs(dx), y = Math.abs(dy);
  if (Math.max(x, y) < 7) return;
  if (x >= y * 1.15) return 'x';
  if (y >= x * 1.15) return 'y';
  if (Math.max(x, y) >= 16) return x >= y ? 'x' : 'y';
}

interface Output {
  /** Returning from a delayed decode is valid only within the same visit. */
  valid?(): boolean;
  done?(): void;
  quiet(yes: boolean): void;
  click(): void;
  show(index: number): void;
  waiting(yes: boolean): void;
  prepare(id: string, current: () => boolean): Promise<boolean>;
  choose(id: string): void;
  failed(): void;
}

/** Only the most recent, stationary choice can start music. */
export class Wheel {
  private generation = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private coast?: ReturnType<typeof setTimeout>;
  private quiet = false;
  pending = false;
  constructor(readonly songs: string[], public index: number, private output: Output) {}
  private mute(yes: boolean) {
    if (this.quiet === yes) return;
    this.quiet = yes;
    this.output.quiet(yes);
  }
  interrupt() {
    clearTimeout(this.timer);
    clearTimeout(this.coast);
    this.generation++;
    this.pending = false;
    this.output.waiting(false);
  }
  begin() {
    const resume = this.pending;
    this.interrupt();
    this.pending = resume;
    this.mute(true);
  }
  /** A short second drag can stop the coast without abandoning the last
   * name that actually clicked. A drift from rest remains a no-op. */
  release(by: number) {
    if (by || this.pending) this.turn(by);
    else this.close();
  }
  turn(n: number) {
    this.interrupt();
    if (!this.songs.length) return this.mute(false);
    this.mute(true);
    this.pending = true;
    const dir = Math.sign(n);
    const advance = (left: number) => {
      if (left) {
        this.index = wrapIndex(this.index + dir, this.songs.length);
        this.output.click();
        this.output.show(this.index);
      }
      if (left > 1) this.coast = setTimeout(() => advance(left - 1), 225 - 34 * left);
      else this.settle();
    };
    advance(Math.abs(n));
  }
  pick(id: string, click = true) {
    const to = this.songs.indexOf(id);
    if (to < 0) return;
    this.index = to;
    this.output.show(to);
    if (click) this.output.click();
    this.turn(0);
  }
  private settle() {
    const generation = this.generation;
    const current = () => generation === this.generation && (this.output.valid?.() ?? true);
    this.timer = setTimeout(async () => {
      if (!current()) { this.finish(); return; }
      const id = this.songs[this.index];
      const late = setTimeout(() => {
        if (generation !== this.generation) return;
        if (current()) this.output.waiting(true);
        this.mute(false);
      }, 140);
      try {
        if (!await this.output.prepare(id, () => generation === this.generation) || !current()) return;
        clearTimeout(late);
        if (!this.quiet) {
          this.mute(true);
          await new Promise(resolve => setTimeout(resolve, 180));
        }
        if (!current()) return;
        this.output.choose(id);
      } catch {
        if (current()) this.output.failed();
      } finally {
        clearTimeout(late);
        if (generation === this.generation) this.finish();
      }
    }, 500);
  }
  private finish() {
    this.pending = false;
    this.output.waiting(false);
    this.mute(false);
    this.output.done?.();
  }
  close() { this.interrupt(); this.mute(false); }
}

/** The thumb track can occupy less than half the glass in landscape.
 * Reserve room for the lift cue below the middle name. */
export function titleSize(name: string, neighbour: boolean): string {
  const words = name.trim().split(/\s+/);
  const longest = Math.max(1, ...words.map(w => w.length));
  const width = neighbour ? Math.min(5.8, 34/longest) : Math.min(13, 77/longest);
  const cap = neighbour ? 22 : Math.max(24, 67 - name.length*2.3);
  const lines = neighbour ? Math.min(4, words.length) : Math.min(words.length, name.length > 18 ? 3 : 2);
  return `min(var(--limit, 56px), ${width}cqw, ${cap}px, ${(neighbour ? 84 : 64) / lines}cqh)`;
}
