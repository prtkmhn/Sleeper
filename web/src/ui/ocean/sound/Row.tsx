// One sound on one line: its name, and the bow that says how much. Touch the name for the rest: hear it alone, and for an animal how many notes it plays and where it lives.
import { useEffect, useState, useRef } from 'react';
import { player } from '../../../audio/player';
import { BUSY_MAX, BUSY_MIN, busyWord, CELL, cellOf } from '../../../core/voices';
import { freePart, hearOnly, setPart } from '../../../state/session';
import type { Settings } from '../../../state/store';
import { soloSound } from './level';
import { guess, useUnit } from '../../ride/kit';
import { LevelControl } from './LevelControl';
import { Bow } from '../kit';
import type { Fader } from './faders';

/** One sound alone, for as long as somebody listens to it. The song comes back by itself. */
export function useAlone(song: string, st: Settings, isPart: (id: string) => boolean) {
  const [alone, setAlone] = useState<string>(), part = alone && isPart(alone) ? alone : undefined;
  useEffect(() => { if (alone) soloSound(alone); }, [alone, song, st.oceanMix, st.mixes, st.trims, st.hush, st.hushColor]);
  useEffect(() => () => hearOnly(null), []);
  // Alone it keeps playing: no rests while the others would have had their turn.
  useEffect(() => { if (!part) return; player.conduct({ kind: 'solo', part: part.replace(/^player-/, '') as NonNullable<Fader['part']> }); return () => player.conduct({ kind: 'solo', part: null }); }, [part]);
  return [alone, (what?: string) => { setAlone(what); if (!what) hearOnly(null); }] as const;
}

export function Row({ f, song, st, open, onOpen, alone, onAlone }: { f: Fader; song: string; st: Settings; open?: boolean; onOpen?(): void; alone?: string; onAlone?(what?: string): void }) {
  const u = useUnit(), { x1 } = guess(), wide = Math.round(Math.min(190 * u, x1 * .42)), shape = (f.part && st.parts[song]?.[f.part]) || {}, cell = cellOf(shape), busy = shape.busy ?? 1;
  const previous = useRef(f.rest || .5);
  if (f.value > 0) previous.current = f.value;
  const bow = <LevelControl name={f.ends ? `${f.name}: ${f.ends[0]} to ${f.ends[1]}` : f.name} value={f.value} rest={f.rest} set={f.set} done={f.done} />;
  return <li className="mix-row fine-row" data-open={open || undefined} data-off={f.value < .005 && !f.ends || undefined}>
    {f.alone && onOpen ? <button type="button" className="mix-name" aria-expanded={!!open} data-on={alone === f.id || undefined} onClick={onOpen}>{f.name}{f.animal && <small>{f.animal}</small>}</button> : <span className="mix-name">{f.name}{f.ends && <small>{f.ends[0]}, {f.ends[1].toLowerCase()}</small>}</span>}
    {bow}
    {open && <div className="mix-more">
      {f.piece && <p className="mix-piece">Holds the {f.piece} part of the song</p>}
      <div className="ocean-also">
        <button type="button" aria-pressed={alone === f.id} aria-label={`Hear ${f.name} alone`} onClick={() => onAlone?.(alone === f.id ? undefined : f.id)}>Hear it alone</button>
        <button type="button" aria-label={f.value ? `Turn ${f.name} off` : `Bring ${f.name} back`} onClick={() => { if (alone === f.id) onAlone?.(); f.set(f.value ? 0 : previous.current); if (!f.value) f.done?.(); }}>{f.value ? 'Mute' : 'Unmute'}</button>
        {f.rest !== undefined && <button type="button" aria-label={`${f.name} as written`} aria-pressed={Math.abs(f.value - f.rest) < .012} onClick={() => { f.set(f.rest!); f.done?.(); }}>As written</button>}
      </div>
      {f.part && <>
        <div className="mix-row"><span className="mix-name">Notes<small>{busyWord(busy)}</small></span><Bow name={`${f.name}: how many notes`} value={(busy - BUSY_MIN) / (BUSY_MAX - BUSY_MIN)} rest={(1 - BUSY_MIN) / (BUSY_MAX - BUSY_MIN)} wide={wide} says={busyWord(busy)} onChange={(v) => setPart(f.part!, { busy: v ? Math.round((BUSY_MIN + v * (BUSY_MAX - BUSY_MIN)) * 20) / 20 : BUSY_MIN })} /></div>
        <div className="mix-where"><span className="mix-name">Place<small>{cell ? `${{ high: 'high', middle: 'in the middle', low: 'low' }[cell.row]}, ${{ left: 'left', centre: 'centre', right: 'right' }[cell.column]}` : 'swims free'}</small></span>
          <div role="group" aria-label={`Where the ${f.name.toLowerCase()} lives`} style={{ width: wide }}>{[1, 0, -1].flatMap((y) => [-1, 0, 1].map((x) => { const lit = !!cell && Math.sign(shape.pan!) === x && Math.sign(shape.pitch!) === y;
            return <button key={`${x}${y}`} type="button" aria-pressed={lit} aria-label={`${['Low', 'Middle', 'High'][y + 1]}, ${['left', 'centre', 'right'][x + 1]}`} onClick={() => lit ? freePart(f.part!) : setPart(f.part!, { pan: x * CELL, pitch: y * CELL })} />; }))}</div></div>
      </>}
    </div>}
  </li>;
}
