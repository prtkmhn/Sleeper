import { carryMix, savedMix } from '../../../core/mix';
import { READY, readyMix, songMix, type Mixed } from '../../../core/mix';
import { chooseMix, keepMix, resetTrims, setHush, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { Sheet, Word } from '../kit';
import './music.css';

const same = (a: Mixed, b: Mixed) => JSON.stringify([songMix(a.mix), a.trims]) === JSON.stringify([songMix(b.mix), b.trims]);
const LIKE: Record<string, string> = { 'As written': 'the song itself', 'Only music': 'no sea, no rain', 'No animals': 'just the recording', 'Animals in front': 'they lead', 'Only the sea': 'no music at all', 'Rainy night': 'rain, far thunder', 'By the fire': 'fire and crickets', 'Deep and dark': 'low and warm', 'Old record': 'a soft crackle' };
/** Mixes to start from, and the one you kept. A touch, and you hear it. */
export function ReadyMixes() {
  useSession(); const { say, go } = useRide(), st = useSettings(), id = soundingModeId(), kept = st.kept[id], now: Mixed = { mix: savedMix(id, st).mix, trims: savedMix(id, st).trims }, isKept = !!kept && same(kept, now) && kept.hush === st.hush;
  return <Sheet title="Ready mixes" door="sound" scroll more={[{ label: isKept ? 'Kept' : 'Keep this mix', on: isKept, onClick: () => { keepMix(); say('Kept. It is called My mix.'); } }, { label: 'Start over', onClick: () => { resetTrims(); setHush(0); say('As it was written.'); } }, { label: 'Every slider', onClick: () => go('mix') }]}>
    <div className="ready-mixes" role="group" aria-label="Ready mixes">
      {kept && <Word on={isKept} name="My mix" small="the one you kept" onClick={() => { chooseMix(kept); setHush(kept.hush, kept.hushColor); }}>My mix</Word>}
      {Object.keys(READY).map((name) => { const mine = readyMix(id, name); return <Word key={name} name={name} on={same(st.oceanMix ? carryMix(id, st, mine) : mine, now)} small={LIKE[name]} onClick={() => { chooseMix(mine); if (name === 'As written') setHush(0); }}>{name === 'As written' ? 'As the song was written' : name}</Word>; })}
    </div></Sheet>;
}
