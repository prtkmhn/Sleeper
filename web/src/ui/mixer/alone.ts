import { savedMix } from '../../core/mix';
import { mixFor, NATURE_NAMES, natureLevel, type Mixed, type NatureName } from '../../core/mix';
import { stageFor } from '../../core/stage';
import type { Settings } from '../../state/store';

const ALONE = .45;
/** The mix in which only one thing sounds: an animal's part, the recording, the beat, one sound of nature, or the noise. */
export function aloneMix(what: string, id: string, st: Settings): Mixed & { hush?: number } {
  const mix = mixFor(id, st), trims = savedMix(id, st).trims, parts = [...new Set(stageFor(id)?.cast.map((c) => c.part))], none: Record<string, number> = {}, own = (v: number) => v || 1;
  for (const n of NATURE_NAMES) none[n] = 0;
  if (what === 'noise') return { mix: { music: 0 }, trims: none, hush: own(st.hush) };
  if (what in none) return { mix: { music: 0, sea: 1, weather: 1 }, trims: { ...none, [what]: own(natureLevel(id, what as NatureName, mix, trims)) } };
  const quiet = { ...none, ...Object.fromEntries(parts.map((p) => [p, p === what ? own(trims[p] ?? 1) : 0])) };
  // An animal in front of everyone sings much louder than in the song; alone it should be as loud as the song was.
  return { mix: { ...savedMix(id, st).mix, music: own(mix.music), recording: what === 'recording' ? own(mix.recording) : 0, animals: own(mix.animals) * ALONE, rhythm: what === 'rhythm' ? own(mix.rhythm) : what === 'recording' ? 0 : 1 }, trims: quiet };
}
