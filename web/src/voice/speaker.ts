// One calm voice over the music. It goes through the same sound as the music does (audio/player.ts), so it also sounds behind a
// locked screen, and everything is written ahead on the clock of the sound: a sleeping page cannot cut a word or forget the music.
import type { Next } from './plan';
import { hushFor } from './plan';

/** What the voice needs from the player: the context, a place to sound, and a hand on the music. */
export interface Room { ctx: BaseAudioContext; out: AudioNode; /** The music steps back, or comes back. `at`: when; `over`: seconds it takes, about. */ yield(share: number, at: number, over: number): void }
export interface Talk {
  next(): Next | null; /** The sound of a line, still packed. */ sound(i: number): Promise<ArrayBuffer>;
  /** 0 no end in sight .. 1 the timer is over. */ near(): number;
}
/** The music gives way by 3.5 dB: enough to follow the words, too little to notice it. */
export const GIVE = 10 ** (-3.5 / 20);
/** It steps back a moment before the word, and comes back slowly. These are time constants: about three of them until it is there. */
const BEFORE = .9, DOWN = .3, AFTER = .5, UP = 1.6;
/** So many seconds ahead a line is written down, and so early the next is unpacked. */
const AHEAD = 24;
/** Quiet between the touch and the first word. */
export const FIRST = 2.5;
/** So many lines in a row that cannot be had, and it gives up. */
const LOST = 3;

interface Said { node: AudioBufferSourceNode; from: number; to: number; it: Next }

export class Speaker {
  private bus?: GainNode; private room?: Room; private said: Said[] = []; private again: Next[] = [];
  private free = 0; private busy = false; private run = 0; private lost = 0; private over = false;
  constructor(private talk: Talk, private on: { end(): void; trouble(): void }) {}

  /** Begins, or goes on after a pause: the line that was cut off comes once more from its start. */
  begin(room: Room, level: number, after = FIRST): void {
    this.halt(0); this.room = room; this.run++; const { ctx } = room;
    const bus = this.bus = ctx.createGain(); bus.gain.value = level; bus.connect(room.out); warmth(ctx, bus, room.out);
    this.free = ctx.currentTime + after; this.tick();
  }
  loud(level: number): void { if (this.bus && this.room) this.bus.gain.setTargetAtTime(level, this.room.ctx.currentTime, .12); }
  /** Whether a word is in the air at this moment. */
  get speaking(): boolean { const t = this.room?.ctx.currentTime ?? 0; return this.said.some((s) => t >= s.from && t < s.to); }
  /** The line that is heard, or was heard last. */
  get line(): number { const t = this.room?.ctx.currentTime ?? 0; let i = -1; for (const s of this.said) if (t >= s.from) i = s.it.i; return i; }

  /** Called often. Writes down what comes next, one line at a time. */
  tick(): void {
    const { room } = this; if (!room || !this.bus || this.busy) return; const now = room.ctx.currentTime;
    // The last one stays until the next begins, to know which line it was.
    while (this.said.length > 1 && this.said[1].from <= now) this.said.shift();
    if (this.over) { if (now >= this.free) { this.halt(0); this.on.end(); } return; }
    if (this.free - now > AHEAD) return;
    const it = this.again.shift() ?? this.talk.next(); if (!it) { this.over = true; return; }
    const run = this.run; this.busy = true;
    this.talk.sound(it.i).then((bytes) => room.ctx.decodeAudioData(bytes.slice(0))).then((sound) => { if (run === this.run) { this.lost = 0; this.busy = false; this.write(it, sound); } }, () => {
      if (run !== this.run) return; this.busy = false;
      // One bad line is left out. When nothing comes at all, say so.
      if (++this.lost >= LOST) { this.halt(.3); this.on.trouble(); }
    });
  }
  private write(it: Next, sound: AudioBuffer): void {
    const room = this.room!, { ctx } = room, near = this.talk.near(), from = Math.max(this.free, ctx.currentTime + .15), to = from + sound.duration;
    const node = ctx.createBufferSource(), soft = ctx.createGain(); node.buffer = sound; soft.gain.value = hushFor(near); node.connect(soft); soft.connect(this.bus!);
    node.onended = () => { node.disconnect(); soft.disconnect(); }; node.start(from);
    this.free = to + it.rest(near); this.said.push({ node, from, to, it });
    // With a short quiet between two lines the music waits below until both are said.
    room.yield(GIVE, Math.max(ctx.currentTime, from - BEFORE), DOWN); room.yield(1, to + AFTER, UP);
  }
  /** Quiet, now. What was not said to its end is said again when it goes on. */
  halt(fade = .35): void {
    this.run++; this.busy = false; const { room, bus } = this; if (!room || !bus) return;
    const { ctx } = room, now = ctx.currentTime, open = this.said.filter((s) => s.to > now + .05);
    this.again = [...open.map((s) => s.it), ...this.again];
    bus.gain.cancelScheduledValues(now); bus.gain.setTargetAtTime(0, now, Math.max(.01, fade / 3));
    for (const s of open) try { s.node.stop(s.from > now ? now : now + fade + .1); } catch { /* it never began */ }
    setTimeout(() => bus.disconnect(), 2500 + fade * 1000);
    this.said = []; this.bus = this.room = undefined; this.over = false; room.yield(1, now, .8);
  }
}

/** A little warm air around the voice, as in a room with curtains: 14 % of a short, dark echo. Made once for each context. */
const airs = new WeakMap<BaseAudioContext, AudioBuffer>();
function warmth(ctx: BaseAudioContext, from: AudioNode, to: AudioNode): void {
  if (!ctx.createConvolver) return;
  let air = airs.get(ctx);
  if (!air) {
    const n = Math.floor(ctx.sampleRate * 1.3); air = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = air.getChannelData(c); let low = 0, sum = 0;
      for (let i = 0; i < n; i++) { const t = i / ctx.sampleRate; low += (Math.random() * 2 - 1 - low) * .13; d[i] = low * Math.min(1, t / .018) * Math.exp(-t * 4.6); sum += d[i] * d[i]; }
      const k = 1 / Math.sqrt(sum); for (let i = 0; i < n; i++) d[i] *= k;
    }
    airs.set(ctx, air);
  }
  const room = ctx.createConvolver(), wet = ctx.createGain(); room.normalize = false; room.buffer = air; wet.gain.value = .14;
  from.connect(room); room.connect(wet); wet.connect(to);
}
