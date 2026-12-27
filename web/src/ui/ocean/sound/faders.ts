// Every fader there is, for the pages behind Sound: the whole song, everybody who plays in it, every sound of nature, the noise and the tone.
import { player } from '../../../audio/player';
import { isSea, mixFor, mixLimit, NATURE_NAMES, natureLevel, SOFT, unfold, type MixKey, type NatureName } from '../../../core/mix';
import { modeById } from '../../../core/modes';
import { stageFor } from '../../../core/stage';
import type { Part } from '../../../core/types';
import { chooseMix, setHush, setMixLevel, setNature, setTrim, setTune, setVolume, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { cap, nameOf as animal } from '../../mixer/Mixer';
import { nameOf } from '../../ride/pages/Nature';

export interface Fader {
  id: string; name: string; /** 0..1 along its bow. */ value: number; /** Where it is as written. */ rest?: number; set(v: number): void; done?(): void;
  /** An animal's part: it can also play more or fewer notes, and have a place. */ part?: Part;
  /** It can be heard alone. */ alone?: boolean; /** What its two ends are called, when it is no question of loud and soft. */ ends?: readonly [string, string];
}
export interface Group { name: string; list: Fader[] }

/** Two families of nature, each with one fader: it moves all its sounds together, and wakes the first of them when all are still. */
const FAMILY = [{ id: 'sea', name: 'The sea', first: 'waves', of: NATURE_NAMES.filter(isSea) }, { id: 'weather', name: 'The weather', first: 'rain', of: NATURE_NAMES.filter((n) => !isSea(n)) }] as const;

export function useSounds() {
  useSession();
  const st = useSettings(), id = soundingModeId(), stage = stageFor(id), mode = modeById(id), mix = mixFor(id, st), trims = st.trims[id] ?? {}, written = mixFor(id, { ...st, mixes: {} });
  // With all of nature turned down nothing of it sounds, so nothing here is on.
  const still = mix.ambience < .01, level = (n: NatureName) => still ? 0 : Math.min(1, natureLevel(id, n, mix, trims));
  const nature = (n: NatureName, v: number) => {
    if (!still) return setNature(n, v);
    const { mix: { ambience: _, ...rest }, trims: own } = unfold(id, st.mixes[id] ?? {}, mix, trims);
    chooseMix({ mix: rest, trims: { ...own, ...Object.fromEntries(NATURE_NAMES.map((k) => [k, k === n ? v : 0])) } });
  };
  const family = ({ id: key, name, first, of }: (typeof FAMILY)[number]): Fader => {
    const now = of.map(level), top = Math.max(...now), rest = Math.max(...of.map((n) => natureLevel(id, n, written, {})));
    return { id: key, name, value: top, rest, set(v) {
      if (still) return nature(first, v);
      const { mix: m, trims: own } = unfold(id, st.mixes[id] ?? {}, mix, trims); chooseMix({ mix: m, trims: { ...own, ...Object.fromEntries(of.map((n, i) => [n, top > .01 ? now[i] * v / top : n === first ? v : 0])) } });
    } };
  };
  const whole = (key: MixKey, name: string, more: Partial<Fader> = {}): Fader => ({ id: key, name, value: mix[key] / mixLimit(key), rest: written[key] / mixLimit(key), set: (v) => setMixLevel(key, v * mixLimit(key)), ...more });
  const cast = [...new Set(stage?.cast.map((c) => c.part))].map((part): Fader => ({ id: part, part, alone: true, name: cap(animal(stage!.cast.find((c) => c.part === part)!.species)), value: (trims[part] ?? 1) / 2, rest: .5, set: (v) => setTrim(part, v * 2),
    // It sings a phrase at its new level, so nobody waits for its next turn.
    done: () => player.conduct({ kind: 'feature', part }) }));
  const sounds = [...NATURE_NAMES].sort((a, b) => +(b in (stage?.ambience ?? {})) - +(a in (stage?.ambience ?? {}))).map((n): Fader => ({ id: n, name: nameOf(n), alone: true, value: level(n), rest: natureLevel(id, n, written, {}) || undefined, set: (v) => nature(n, v) }));
  const noise: Fader = { id: 'noise', name: `${cap(st.hushColor)} noise`, alone: true, value: st.hush, set: (v) => setHush(v) };
  const groups: Group[] = [
    { name: 'All of it', list: [{ id: 'volume', name: 'Volume', value: st.volume, set: setVolume }, whole('music', 'All music'), whole('recording', 'Recording', { alone: true }), whole('animals', 'All animals'), whole('ambience', 'All nature'), whole('melody', 'Melody'), whole('bass', 'Bass'), whole('rhythm', 'Beat', { alone: true })] },
    { name: 'Who plays', list: cast },
    { name: 'Nature', list: [...FAMILY.map(family), ...sounds, noise] },
    { name: 'Tone', list: [
      whole('warmth', 'Warmth', { ends: ['Clear', 'Warm'] }), whole('complexity', 'Richness', { ends: ['Sparse', 'Layered'] }),
      ...(mode.tune ? [{ id: 'tune', name: 'Style', value: st.tune[id] ?? 0, rest: 0, set: setTune, ends: [mode.tune.low, mode.tune.high] } as Fader] : []),
      whole('adaptation', 'Your day', { ends: ['Always the same', 'Follows your day'] }),
    ] },
  ];
  return { id, st, groups, sounds, noise, turn: (n: NatureName) => nature(n, level(n) ? 0 : SOFT) };
}
