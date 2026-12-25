import { READY, readyMix, songMix, type Mixed } from '../../../core/mix';
import { chooseMix, keepMix, resetTrims, setHush, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { Page, Pill, useRide, type Box } from '../kit';
import { flat, wave } from '../strand';
import { onSide, Quiet } from './time';

const same = (a: Mixed, b: Mixed) => JSON.stringify([songMix(a.mix), a.trims]) === JSON.stringify([songMix(b.mix), b.trims]);

/** Mixes to start from, and the one you kept. */
export function Ready() {
  useSession();
  const { say } = useRide(), st = useSettings(), id = soundingModeId(), kept = st.kept[id], now: Mixed = { mix: st.mixes[id] ?? {}, trims: st.trims[id] ?? {} };
  const isKept = !!kept && same(kept, now) && kept.hush === st.hush;
  const many = Object.keys(READY).length + +!!kept;
  // On a tall screen it all stands a little lower.
  const down = (b: Box) => onSide(b) ? 0 : Math.max(0, b.y1 - b.y0 - (108 + Math.ceil(many / 2) * 75) * b.u) * .24;
  return <Page title="Ready mixes" right={{ icon: 'heart', label: isKept ? 'Kept' : 'Keep', name: 'Keep this mix', on: isKept, solid: isKept, onClick: () => { keepMix(); say('Kept. It is called My mix.'); } }}
    scene={(t, box) => ({ lines: [{ p: flat(box.w, box.y0 + 14 * box.u + down(box) * .6, wave(4 * box.u, 9, t)), look: { size: box.u, few: true } }] })}>{(box) => <>
      <div className="st-ready" role="group" aria-label="Ready mixes" style={{ top: box.y0 + (onSide(box) ? 40 : 54) * box.u + down(box) }}>
        {kept && <Pill on={isKept} onClick={() => { chooseMix(kept); setHush(kept.hush, kept.hushColor); }}>My mix</Pill>}
        {Object.keys(READY).map((name) => { const mine = readyMix(id, name); return <Pill key={name} on={same(mine, now)} onClick={() => chooseMix(mine)}>{name}</Pill>; })}
      </div>
      <div className="st-at-foot"><Quiet end name="Start over: the song as it was written" onClick={() => { resetTrims(); setHush(0); say('As it was written.'); }}>Start over</Quiet></div>
    </>}</Page>;
}
