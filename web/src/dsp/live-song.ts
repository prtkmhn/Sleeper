// A song of the worlds, or one made from your words, in the one ocean. Nobody recorded it: it is composed while it plays.
// It goes the way a recording goes: into the same input, at the same loudness, under the same hand. So the animals play in
// its harmony, the water of a place stands behind it, and it comes and goes as softly as every other song.
import type { LayerTrims, ModeSpec, SoundParams } from '../core/types';
import type { BedCue } from './bed';
import type { LullEngine } from './engine';
import type { SampleBank } from './sampler';

/** Seconds: the old one goes, the new one comes. And so long the old one waits for a recording that is still on its way. */
const OUT = 3.5, IN = 2.5, WAIT = 8;
/** The recordings stand at -20 LUFS. Measured the plain way below, this is as loud. */
const LOUD = 10 ** ((-20.2 + .691) / 10);
/** Before it has been heard for a while a song counts as this loud, for so many seconds: about what they all are. */
const GUESS = LOUD * .2, TRUST = 3, RAISE = Math.sqrt(LOUD / GUESS);

const NOBODY = [false, false, false, false], FULL = [0, 0, 0, 0];
/** A written part with less of the song's power than the first is no part to hold; from the second on it stands by itself. */
const FAINT = .008, PLENTY = .025;
/** Seconds of a song before that can be told: many a piano has 2 % after six seconds and 10 % after eighteen. */
const JUDGE = 10;

class Seat {
  id = '';
  goal = 0;
  now = 0;
  heard = 0;
  /** Power so far, and what it is raised by. */
  power = GUESS;
  /** The same, as it sounds and as it is written: a listener's own balance never teaches the song another loudness. */
  sounds = GUESS;
  asked = 1e-9;
  written = 1e-9;
  gain = RAISE;
  hp = [0, 0];
  /** The power of each player, and how thin its part is: 0 plenty, 1 hardly there. */
  by = [0, 0, 0, 0];
  thin = [0, 0, 0, 0];
  constructor(readonly engine: LullEngine) {}
}

export class LiveSongs {
  readonly left = new Float32Array(2048);
  readonly right = new Float32Array(2048);
  private readonly l = new Float32Array(2048);
  private readonly r = new Float32Array(2048);
  private seats: Seat[] = [];
  private front?: Seat;
  private bank: SampleBank = {};
  private leaving = 0;
  /** `make`: another engine that only composes. Two are enough, one that comes and one that goes. */
  constructor(private sr: number, private make: () => LullEngine) {}

  get on(): boolean { return !!this.front; }
  /** Which of strings, clarinet, piano and flute this song has a part for. The others play a piece of the whole. */
  get own(): readonly boolean[] { return this.front?.engine.ownPlayers ?? NOBODY; }
  /** How little each of them has to play in it, 0..1. */
  get thin(): readonly number[] { return this.front?.thin ?? FULL; }

  /** Alone, a part that plays little comes forward, up to the top of its slider. */
  lift(player: number): number {
    const by = this.front?.by ?? FULL, all = by[0] + by[1] + by[2] + by[3];
    return all > 1e-12 ? Math.min(2, Math.max(1, Math.sqrt(.3 * all / Math.max(1e-12, by[player])))) : 1;
  }

  /** Made while nothing sounds yet, so choosing a song later costs no time. */
  ready(): void { while (this.seats.length < 2) { const e = this.make(); e.setBank(this.bank); this.seats.push(new Seat(e)); } }
  setBank(bank: SampleBank): void { this.bank = { ...this.bank, ...bank }; for (const s of this.seats) s.engine.setBank(bank); }

  start(mode: ModeSpec, params: SoundParams): void {
    if (this.front?.id === mode.id) { this.leaving = 0; return this.front.engine.setParams(params); }
    this.ready();
    this.stop();
    // The same song again while it still goes: it turns round.
    let s = this.seats.find((x) => x.id === mode.id && x.now > .02);
    if (!s) {
      s = this.seats.reduce((a, b) => b.now < a.now ? b : a);
      Object.assign(s, { id: mode.id, now: 0, heard: 0, power: GUESS, sounds: GUESS, asked: 1e-9, written: 1e-9, gain: RAISE, hp: [0, 0], by: [0, 0, 0, 0], thin: [0, 0, 0, 0] });
      s.engine.begin(mode, params);
    } else s.engine.setParams(params);
    s.goal = 1; this.front = s;
  }
  private stop(): void { if (this.front) this.front.goal = 0; this.front = undefined; this.leaving = 0; }
  /** A recorded song comes after it. This one stays until that is heard, so there is no hole between them. */
  leave(): void { if (this.front && !this.leaving) this.leaving = WAIT; }
  /** Nothing is heard anyway: no farewell. */
  cut(): void { this.stop(); for (const s of this.seats) { s.now = s.goal = 0; s.id = ''; } }
  setParams(params: SoundParams): void { this.front?.engine.setParams(params); }

  /** The next `n` samples of all that sounds, or nothing when all is quiet. `heard`: a recording sounds. */
  render(n: number, heard: boolean, trims?: LayerTrims): boolean {
    let any = false;
    if (this.leaving && (heard || (this.leaving -= n / this.sr) <= 0)) this.stop();
    for (const s of this.seats) {
      if (!s.goal && s.now <= 0) continue;
      if (!any) { this.left.fill(0, 0, n); this.right.fill(0, 0, n); any = true; }
      const { l, r } = this, step = (s.goal ? 1 / IN : -1 / OUT) / this.sr;
      s.engine.followPlayers(trims);
      s.engine.process(l, r, n);
      let sum = 0;
      const k = 1 - Math.exp(-2 * Math.PI * 90 / this.sr), want = Math.max(.6, Math.min(4, Math.sqrt(LOUD / s.power))), glide = 1 / ((want < s.gain ? 1 : 5) * this.sr);
      for (let i = 0; i < n; i++) {
        // The ear hears little of the deepest part, so it does not count.
        s.hp[0] += (l[i] - s.hp[0]) * k; s.hp[1] += (r[i] - s.hp[1]) * k;
        sum += (l[i] - s.hp[0]) ** 2 + (r[i] - s.hp[1]) ** 2;
        s.now = Math.max(0, Math.min(1, s.now + step));
        s.gain += (want - s.gain) * glide;
        const g = s.gain * Math.sin(s.now * Math.PI / 2);
        this.left[i] += l[i] * g; this.right[i] += r[i] * g;
      }
      // The mean of the whole song up to now, later of the last minute and a half: quiet passages stay quiet, and so does the night.
      const dt = n / this.sr;
      // Never compensate for a listener's deliberate change in balance, and never stop learning because of one: a kept
      // mix comes along to every new song. The players tell how much louder or softer they were asked to be.
      const [asked, written] = s.engine.takePlayed();
      const { playedBy } = s.engine; let all = 0;
      for (let p = 0; p < 4; p++) { s.by[p] += (playedBy[p] / n - s.by[p]) * dt / Math.min(30, 4 + s.heard); playedBy[p] = 0; all += s.by[p]; }
      // Strings carry the chords of every one of these songs, so they always have enough.
      if (all > 1e-12 && s.heard > JUDGE) for (let p = 1; p < 4; p++) s.thin[p] += (Math.max(0, Math.min(1, (PLENTY - s.by[p] / all) / (PLENTY - FAINT))) - s.thin[p]) * dt / 1.5;
      if (asked > written * .004 || !written) {
        s.heard += dt;
        const k = dt / Math.min(90, TRUST + s.heard);
        s.sounds += (sum / n / Math.max(.05, s.engine.strength ** 2) - s.sounds) * k;
        s.asked += (asked / n - s.asked) * k; s.written += (written / n - s.written) * k;
        s.power = s.sounds * (s.asked > 1e-12 ? s.written / s.asked : 1);
      }
      if (!s.goal && s.now <= 0) { s.id = ''; s.engine.pause(); }
    }
    return any;
  }
  /** What it plays now, as the animals and the hand see it. */
  cue(time: number): BedCue | undefined { return this.front?.engine.asCue(time); }
}
