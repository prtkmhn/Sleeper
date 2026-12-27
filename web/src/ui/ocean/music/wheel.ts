export const wrapIndex = (i: number, n: number) => ((i % n) + n) % n;
export const nearby = (songs: readonly string[], index: number) =>
  [...new Set([-1, 1, -2, 2].map(k => songs[wrapIndex(index + k, songs.length)]))].filter(id => id && id !== songs[index]);

/** Distances are fractions of a viewport and velocity is in widths per second.
 * One deliberate swipe always advances once. A long throw coasts up to four. */
export function steps(dx: number, speed: number) {
  if (Math.abs(dx) < .09) return 0;
  const fast = Math.sign(speed) === Math.sign(dx) && Math.abs(dx) > .42;
  return Math.sign(dx) * (fast ? Math.min(4, Math.max(1, Math.floor(Math.abs(speed) / 1.8))) : 1);
}

interface Output {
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
    this.output.waiting(false);
  }
  begin() { this.interrupt(); this.mute(true); }
  turn(n: number) {
    this.interrupt();
    if (!this.songs.length) return this.mute(false);
    this.mute(true);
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
  private settle() {
    const generation = this.generation;
    const current = () => generation === this.generation;
    this.timer = setTimeout(async () => {
      const id = this.songs[this.index];
      const late = setTimeout(() => {
        if (current()) { this.output.waiting(true); this.mute(false); }
      }, 140);
      try {
        if (!await this.output.prepare(id, current) || !current()) return;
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
        if (current()) { this.output.waiting(false); this.mute(false); }
      }
    }, 500);
  }
  close() { this.interrupt(); this.mute(false); }
}

/** The thumb track can occupy less than half the glass in landscape.
 * Leave a little air above the dots even with a two-line song name. */
export function titleSize(name: string, neighbour: boolean): string {
  const words = name.trim().split(/\s+/);
  const longest = Math.max(1, ...words.map(w => w.length));
  const width = neighbour ? Math.min(5.8, 34/longest) : Math.min(13, 77/longest);
  const cap = neighbour ? 22 : Math.max(24, 67 - name.length*2.3);
  const lines = neighbour ? Math.min(4, words.length) : Math.min(words.length, name.length > 18 ? 3 : 2);
  return `min(var(--limit, 56px), ${width}cqw, ${cap}px, ${84 / lines}cqh)`;
}
