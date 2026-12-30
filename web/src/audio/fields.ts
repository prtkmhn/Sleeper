// Brings real recordings of nature to the engine: only those that are heard, one at a time, and it gives their memory back
// when they have been quiet for a while. Until one is here, or when there is no internet, the generated sound plays.
import type { NatureName } from '../core/mix';
import type { FieldSound } from '../dsp/field';
import { FIELD_SOUNDS } from '../core/field-sounds';

/** Enough for the brightest rain, and a third less memory than the music has. */
const RATE = 32000;
/** So many stay ready though they are not heard at the moment. */
const SPARE = 2, AGAIN = 30_000;
export interface FieldHost { load(file: string): Promise<{ rate: number; sides: Float32Array[] }>; now(): number }
const web: FieldHost = {
  async load(file) {
    const res = await fetch(`${import.meta.env.BASE_URL}nature/${file}`); if (!res.ok) throw new Error(file + ' ' + res.status);
    const sound = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await res.arrayBuffer());
    return { rate: sound.sampleRate, sides: [sound.getChannelData(0), sound.getChannelData(Math.min(1, sound.numberOfChannels - 1))] };
  },
  now: () => performance.now(),
};
const small = (x: Float32Array) => { const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-1, Math.min(1, x[i])) * 32767; return y; };

export class Fields {
  /** Given to the engine, the last one heard at the end. */
  private there: NatureName[] = [];
  private busy = false;
  private round = 0;
  private lost = new Map<NatureName, number>();
  constructor(private give: (name: NatureName, sound: FieldSound | null) => void, private host: FieldHost = web, private sounds: Partial<Record<NatureName, { file: string; gain: number }>> = FIELD_SOUNDS) {}
  /** A new engine has none of them. */
  fresh(): void { this.there = []; this.round++; }
  /** Told again and again what is heard now. */
  want(names: readonly NatureName[]): void {
    const real = names.filter((n) => this.sounds[n]), idle = this.there.filter((n) => !real.includes(n));
    this.there = [...idle, ...this.there.filter((n) => real.includes(n))];
    for (const n of idle.slice(0, -SPARE)) { this.there = this.there.filter((k) => k !== n); this.give(n, null); }
    const next = this.busy ? undefined : real.find((n) => !this.there.includes(n) && this.host.now() >= (this.lost.get(n) ?? 0));
    if (!next) return;
    const { file, gain } = this.sounds[next]!, round = this.round; this.busy = true;
    void this.host.load(file).then(({ rate, sides: [l, r] }) => {
      this.lost.delete(next); if (round !== this.round) return;
      this.there.push(next); this.give(next, { rate, gain, left: small(l), right: small(r) });
    }, () => { this.lost.set(next, this.host.now() + AGAIN); }).finally(() => { this.busy = false; });
  }
}
