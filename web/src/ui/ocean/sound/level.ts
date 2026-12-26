// How much of each thing there is, 0 to 2, with 1 as the song is written: one measure for the rain, a voice and an animal, whatever fader stands behind it.
import { DEFAULT_MIX, mixFor, NATURE, natureLevel, SOFT, type MixKey, type NatureName } from '../../../core/mix';
import { setMixLevel, setNature, setTrim, soundingModeId } from '../../../state/session';
import { settings, type Settings } from '../../../state/store';

const nature = (id: string): id is NatureName => id in NATURE, whole = (id: string): id is MixKey => id in DEFAULT_MIX;
/** Where a sound of nature stands in this song as it was written; one that is not in it starts from soft. */
export const writtenAt = (id: string, song: string, st: Settings = settings.get()): number => { const w = natureLevel(song, id as NatureName, mixFor(song, { ...st, mixes: {} }), {}); return w > .02 ? Math.min(.8, w) : SOFT; };
/** The faders of nature go from 0 to 1 and rest at a soft place. Here that place is 1, and all the way up is 2. */
const toThing = (v: number, rest: number) => v <= rest ? v / rest : 1 + (v - rest) / (1 - rest), toFader = (v: number, rest: number) => v <= 1 ? v * rest : rest + (v - 1) * (1 - rest);

export function levelOf(id: string, song = soundingModeId(), st: Settings = settings.get()): number {
  const mix = mixFor(song, st), trims = (st.trims[song] ?? {}) as Record<string, number>;
  if (nature(id)) return Math.min(2, toThing(natureLevel(song, id, mix, trims), writtenAt(id, song, st)));
  return whole(id) ? mix[id] : trims[id] ?? 1;
}
export function setLevel(id: string, level: number): void {
  const v = Math.round(level * 50) / 50;
  if (nature(id)) setNature(id, toFader(v, writtenAt(id, soundingModeId()))); else if (whole(id)) setMixLevel(id, v); else setTrim(id, v);
}
