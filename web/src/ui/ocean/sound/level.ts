import { stageFor } from '../../../core/stage';
// How much of each thing there is, 0 to 2, with 1 as the song is written: one measure for the rain, a voice and an animal, whatever fader stands behind it.
import { DEFAULT_MIX, savedMix, mixFor, NATURE, NATURE_NAMES, natureLevel, SOFT, unfold, type MixKey, type NatureName } from '../../../core/mix';
import { aloneMix } from '../../mixer/alone';
import { PLAYERS } from '../../../world/ocean/ensemble';
import { hearOnly, setHush, chooseMix, setMixLevel, setNature, setTrim, soundingModeId } from '../../../state/session';
import { settings, type Settings } from '../../../state/store';
import { toFader, toThing } from '../../../world/ocean/heard';

const nature = (id: string): id is NatureName => id in NATURE, whole = (id: string): id is MixKey => id in DEFAULT_MIX;
/** Where a sound of nature stands in this song as it was written; one that is not in it starts from soft. */
export const writtenAt = (id: string, song: string, st: Settings = settings.get()): number => { const w = natureLevel(song, id as NatureName, mixFor(song, { ...st, oceanMix: undefined, mixes: {} }), {}); return w > .02 ? Math.min(.8, w) : SOFT; };

/** A fader of nature, 0..1. With all of nature turned down nothing of it sounds, so nothing says that it is on. */
export function natureNow(n: NatureName, song = soundingModeId(), st: Settings = settings.get()): number { const mix = mixFor(song, st); return mix.ambience < .01 ? 0 : Math.min(1, natureLevel(song, n, mix, savedMix(song, st).trims)); }
/** Sets one of them. When all of nature was down, only this one comes back, and the others stay still. */
export function putNature(n: NatureName, v: number): void {
  const song = soundingModeId(), st = settings.get(), mix = mixFor(song, st); if (mix.ambience >= .01) return setNature(n, v);
  const { mix: { ambience: _, ...rest }, trims } = unfold(song, savedMix(song, st).mix, mix, savedMix(song, st).trims);
  chooseMix({ mix: rest, trims: { ...trims, ...Object.fromEntries(NATURE_NAMES.map((k) => [k, k === n ? v : 0])) } });
}

export function levelOf(id: string, song = soundingModeId(), st: Settings = settings.get()): number {
  const mix = mixFor(song, st), trims = (savedMix(song, st).trims) as Record<string, number>;
  if (id === 'noise') return st.hush * 2;
  if (id.startsWith('player-')) return trims[id.slice(7)] ?? 1;
  if (nature(id)) return Math.min(2, toThing(natureNow(id, song, st), writtenAt(id, song, st)));
  return whole(id) ? mix[id] : trims[id] ?? 1;
}
export function setLevel(id: string, level: number): void {
  const v = Math.round(level * 50) / 50;
  if (id === 'noise') return setHush(v / 2);
  if (id.startsWith('player-')) return setTrim(id.slice(7), v);
  if (nature(id)) putNature(id, toFader(v, writtenAt(id, soundingModeId()))); else if (whole(id)) setMixLevel(id, v); else setTrim(id, v);
}

/** A hold changes monitoring only. No saved fader moves. */
export function soloSound(id: number | string | null): void {
  if (id === null) return hearOnly(null);
  const st = settings.get(), song = soundingModeId();
  const band = typeof id === 'number' ? id : PLAYERS.findIndex(part => id === 'player-' + part);
  if (typeof id === 'string' && band < 0) return hearOnly(aloneMix(id, song, st));
  // Live voices originate inside the song. For a recording the extra
  // voices are separate and the full recording must fall silent.
  const live = !stageFor(song);
  const trims = Object.fromEntries([
    ...[...NATURE_NAMES, ...PLAYERS].map(key => [key, key === PLAYERS[band] ? 1 : 0]),
    ...(live ? [['monitorPlayer', band]] : []),
  ]);
  hearOnly({ mix: { recording: live ? 1 : 0, animals: mixFor(song, st).animals, ambience: 0 }, trims });
}
