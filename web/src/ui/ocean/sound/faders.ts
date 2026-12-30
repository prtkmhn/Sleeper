import { savedMix } from '../../../core/mix';
// Every fader there is, for the pages behind Sound: the whole song, everybody who plays in it, every sound of nature, the noise and the tone.
import { useRef } from 'react';
import { player } from '../../../audio/player';
import { isSea, mixFor, mixLimit, NATURE_NAMES, natureFrom, natureLevel, natureTravel, unfold, type MixKey, type NatureName } from '../../../core/mix';
import { modeById } from '../../../core/modes';
import { stageFor } from '../../../core/stage';
import type { Part } from '../../../core/types';
import { chooseMix, setHush, setMixLevel, setTrim, setTune, setVolume, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { cap, nameOf as animal } from '../../mixer/Mixer';
import { nameOf } from '../../ride/pages/Nature';
import { useRide } from '../../ride/kit';
import { isOcean } from '../../../world/ocean/view';
import { playersAt } from '../../../world/ocean/ensemble';
import { levelOf, setLevel, natureNow, putNature } from './level';

export interface Fader {
  id: string; name: string; animal?: string; /** Which part of the song it holds. */ piece?: string; /** 0..1 along its bow. */ value: number; /** Where it is as written. */ rest?: number; set(v: number): void; done?(): void;
  /** An animal's part: it can also play more or fewer notes, and have a place. */ part?: Part;
  /** It can be heard alone. */ alone?: boolean; /** What its two ends are called, when it is no question of loud and soft. */ ends?: readonly [string, string];
}
export interface Group { name: string; list: Fader[] }

/** Two families of nature, each with one fader: it moves all its sounds together, and wakes the first of them when all are still. */
const FAMILY = [{ id: 'sea', name: 'The sea', first: 'waves', of: NATURE_NAMES.filter(isSea) }, { id: 'weather', name: 'The weather', first: 'rain', of: NATURE_NAMES.filter((n) => !isSea(n)) }] as const;

export function instrumentRows(world: string, song: string, st: ReturnType<typeof useSettings>): Fader[] {
  return playersAt(world, song).map(({ id, part, name, animal, piece }) => ({
    id, name, animal, piece, part, alone: true, value: levelOf(id, song, st) / 2, rest: .5,
    set: value => setLevel(id, value * 2),
    done: () => player.conduct({ kind: 'feature', part }),
  }));
}

export function useSounds() {
  useSession();
  const st = useSettings(), id = soundingModeId(), stage = stageFor(id), mode = modeById(id), mix = mixFor(id, st), trims = savedMix(id, st).trims, written = mixFor(id, { ...st, oceanMix: undefined, mixes: {} });
  const still = mix.ambience < .01, level = (n: NatureName) => natureNow(n, id, st);
  // How they stand to each other, kept while the page is open: pulled to nothing and up again, all of them come back.
  const was = useRef<Record<string, number[]>>({});
  const family = ({ id: key, name, first, of }: (typeof FAMILY)[number]): Fader => {
    const now = of.map(level), top = Math.max(...now), own = `${id} ${key}`; if (top > .05) was.current[own] = now;
    const share = was.current[own], most = share ? Math.max(...share) : 0, rest = Math.max(...of.map((n) => natureLevel(id, n, written, {})));
    return { id: key, name, value: top, rest, set(v) {
      if (still) return putNature(first, v);
      const { mix: m, trims: all } = unfold(id, savedMix(id, st).mix, mix, trims); chooseMix({ mix: m, trims: { ...all, ...Object.fromEntries(of.map((n, i) => [n, share ? share[i] * v / most : n === first ? v : 0])) } });
    } };
  };
  const whole = (key: MixKey, name: string, more: Partial<Fader> = {}): Fader => ({ id: key, name, value: mix[key] / mixLimit(key), rest: written[key] / mixLimit(key), set: (v) => setMixLevel(key, v * mixLimit(key)), ...more });
  const ride = useRide()?.ride;
  const destination = (isOcean(ride) && ride.at) || st.oceanWorld;
  // Older ride hosts provide only a stage. Keep the original stage parts there.
  const cast = destination || !stage ? instrumentRows(destination || id, id, st)
    : [...new Set(stage.cast.map(c => c.part))].map((part): Fader => ({
        id: part, part, alone: true, name: cap(animal(stage.cast.find(c => c.part === part)!.species)),
        value: (trims[part] ?? 1) / 2, rest: .5, set: v => setTrim(part, v * 2),
        done: () => player.conduct({ kind: 'feature', part }),
      }));
  const sounds = [...NATURE_NAMES].sort((a, b) => +(b in (stage?.ambience ?? {})) - +(a in (stage?.ambience ?? {}))).map((n): Fader => ({ id: n, name: nameOf(n), alone: true, value: level(n), rest: natureLevel(id, n, written, {}) || undefined, set: (v) => putNature(n, v) }));
  const noise: Fader = { id: 'noise', name: `${cap(st.hushColor)} noise`, alone: true, value: st.hush, set: (v) => setHush(v) };
  const groups: Group[] = [
    { name: 'All of it', list: [{ id: 'volume', name: 'Volume', value: st.volume, set: setVolume }, whole('music', 'All music'), whole('recording', 'Recording', { alone: true }), whole('animals', 'All animals'), whole('ambience', 'All nature', { value: natureTravel(mix.ambience), rest: natureTravel(written.ambience), set: (v) => setMixLevel('ambience', natureFrom(v)) }), whole('melody', 'Melody'), whole('bass', 'Bass'), whole('rhythm', 'Beat', { alone: true })] },
    { name: 'Who plays', list: cast },
    { name: 'Nature', list: [...FAMILY.map(family), ...sounds, noise] },
    { name: 'Tone', list: [
      whole('warmth', 'Warmth', { ends: ['Clear', 'Warm'] }), whole('complexity', 'Richness', { ends: ['Sparse', 'Layered'] }),
      ...(mode.tune ? [{ id: 'tune', name: 'Style', value: st.tune[id] ?? 0, rest: 0, set: setTune, ends: [mode.tune.low, mode.tune.high] } as Fader] : []),
      whole('adaptation', 'Your day', { ends: ['Always the same', 'Follows your day'] }),
    ] },
  ];
  return { id, st, groups, sounds, noise };
}
