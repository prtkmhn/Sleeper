import { carryMix, savedMix } from '../../../core/mix';
import { READY, readyMix, sameMix } from '../../../core/mix';
import { chooseMix, keepMix, recallMix, resetTrims, setHush, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { Sheet, Word } from '../kit';
import './music.css';

const LIKE: Record<string, string> = { 'As written': 'the song itself', 'Only music': 'no sea, no rain', 'No animals': 'just the recording', 'Animals in front': 'they lead', 'Only the sea': 'no music at all', 'Rainy night': 'rain, far thunder', 'By the fire': 'fire and crickets', 'Deep and dark': 'low and warm', 'Old record': 'a soft crackle' };
/** Mixes to start from, and the one you kept. A touch, and you hear it. */
export function ReadyMixes() {
  useSession();
  const { go } = useRide(), st = useSettings(), id = soundingModeId();
  const legacy = st.kept[id], kept = st.keptOceanMix ?? legacy;
  const now = carryMix(id, st, savedMix(id, st));
  const active = (item: typeof legacy) => sameMix(carryMix(id, st, item), now)
    && item.hush === st.hush && item.hushColor === st.hushColor;
  const isKept = !!kept && active(kept);
  return <Sheet title="Ready mixes" door="sound" scroll more={[{ label: isKept ? 'Kept' : 'Keep this mix', on: isKept, onClick: keepMix }, { label: 'Start over', onClick: () => { resetTrims(); setHush(0); } }, { label: 'Every slider', onClick: () => go('mix') }]}>
    <div className="ready-mixes" role="group" aria-label="Ready mixes">
      {kept && <Word on={isKept} name="My mix" small={st.keptOceanMix ? 'across all worlds' : 'saved for this song'} onClick={() => recallMix(kept)}>My mix</Word>}
      {legacy && st.keptOceanMix && <Word on={active(legacy)} name="Song mix" small="saved for this song" onClick={() => recallMix(legacy)}>Song mix</Word>}
      {Object.keys(READY).map((name) => { const mine = readyMix(id, name); return <Word key={name} name={name} on={sameMix(carryMix(id, st, mine), now) && (name !== 'As written' || !st.hush)} small={LIKE[name]} onClick={() => { chooseMix(mine); if (name === 'As written') setHush(0); }}>{name === 'As written' ? 'As the song was written' : name}</Word>; })}
    </div></Sheet>;
}
