import { carryMix, sameMix } from '../../../core/mix';
import { useState } from 'react';
import { keepMix, resetTrims, setHush } from '../../../state/session';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { useSounds } from './faders';
import { Row, useAlone } from './Row';
import './sound.css';

/** Every slider: all that sounds, one under the other. The small mark on a bow is where the song has it as it was written. */
export function Sliders() {
  const { go } = useRide(), { id, st, groups } = useSounds(), [open, setOpen] = useState<string>(), [alone, listen] = useAlone(id, st, (x) => groups[1].list.some((f) => f.id === x));
  const kept = st.keptOceanMix;
  const saved = !!kept && kept.hush === st.hush && kept.hushColor === st.hushColor
    && sameMix(kept, carryMix(id, st));
  const back = () => { listen(); resetTrims(); setHush(0); setOpen(undefined); };
  return <Sheet title="Every slider" door="sound" scroll more={[{ label: 'All as written', onClick: back }, { label: 'Keep it', on: saved, onClick: keepMix }, { label: 'Ready mixes', onClick: () => go('ready') }]}>
    <p className="page-note mix-says">{saved ? 'Saved in Ready mixes as My mix.' : 'Tap a name to hear it alone. Tap a number to fine-tune.'}</p>
    {[groups[1], groups[0], ...groups.slice(2)].map((g) => <section key={g.name} aria-label={g.name}><h3 className="ocean-part">{g.name}</h3><ul className="mix-list">{g.list.map((f) => { const key = `${g.name} ${f.id}`; return <Row key={key} f={f} song={id} st={st} open={open === key} onOpen={() => { setOpen(open === key ? undefined : key); if (alone && alone !== f.id) listen(); }} alone={alone} onAlone={listen} />; })}</ul></section>)}
  </Sheet>;
}
