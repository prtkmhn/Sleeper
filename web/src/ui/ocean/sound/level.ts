// How much of each thing there is, 0 to 2, with 1 as the song is written: one measure for the rain, a voice and an animal, whatever fader stands behind it.
import { DEFAULT_MIX, mixFor, NATURE, NATURE_NAMES, natureLevel, SOFT, unfold, type MixKey, type NatureName } from '../../../core/mix';
import { chooseMix, setMixLevel, setNature, setTrim, soundingModeId } from '../../../state/session';
import { settings, type Settings } from '../../../state/store';

const nature = (id: string): id is NatureName => id in NATURE, whole = (id: string): id is MixKey => id in DEFAULT_MIX;
/** Where a sound of nature stands in this song as it was written; one that is not in it starts from soft. */
export const writtenAt = (id: string, song: string, st: Settings = settings.get()): number => { const w = natureLevel(song, id as NatureName, mixFor(song, { ...st, mixes: {} }), {}); return w > .02 ? Math.min(.8, w) : SOFT; };
/** The faders of nature go from 0 to 1 and rest at a soft place. Here that place is 1, and all the way up is 2. */
const toThing = (v: number, rest: number) => v <= rest ? v / rest : 1 + (v - rest) / (1 - rest), toFader = (v: number, rest: number) => v <= 1 ? v * rest : rest + (v - 1) * (1 - rest);

/** A fader of nature, 0..1. With all of nature turned down nothing of it sounds, so nothing says that it is on. */
export function natureNow(n: NatureName, song = soundingModeId(), st: Settings = settings.get()): number { const mix = mixFor(song, st); return mix.ambience < .01 ? 0 : Math.min(1, natureLevel(song, n, mix, st.trims[song] ?? {})); }
/** Sets one of them. When all of nature was down, only this one comes back, and the others stay still. */
export function putNature(n: NatureName, v: number): void {
  const song = soundingModeId(), st = settings.get(), mix = mixFor(song, st); if (mix.ambience >= .01) return setNature(n, v);
  const { mix: { ambience: _, ...rest }, trims } = unfold(song, st.mixes[song] ?? {}, mix, st.trims[song] ?? {});
  chooseMix({ mix: rest, trims: { ...trims, ...Object.fromEntries(NATURE_NAMES.map((k) => [k, k === n ? v : 0])) } });
}

export function levelOf(id: string, song = soundingModeId(), st: Settings = settings.get()): number {
  const mix = mixFor(song, st), trims = (st.trims[song] ?? {}) as Record<string, number>;
  if (nature(id)) return Math.min(2, toThing(natureNow(id, song, st), writtenAt(id, song, st)));
  return whole(id) ? mix[id] : trims[id] ?? 1;
}
export function setLevel(id: string, level: number): void {
  const v = Math.round(level * 50) / 50;
  if (nature(id)) putNature(id, toFader(v, writtenAt(id, soundingModeId()))); else if (whole(id)) setMixLevel(id, v); else setTrim(id, v);
}
