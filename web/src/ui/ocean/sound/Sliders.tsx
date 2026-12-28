import { useState } from 'react';
import { keepMix, resetTrims, setHush } from '../../../state/session';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { useSounds } from './faders';
import { Row, useAlone } from './Row';
import './sound.css';

/** Every slider: all that sounds, one under the other. The small mark on a bow is where the song has it as it was written. */
export function Sliders() {
  const { go, say } = useRide(), { id, st, groups } = useSounds(), [open, setOpen] = useState<string>(), [alone, listen] = useAlone(id, st, (x) => groups[1].list.some((f) => f.id === x));
  const back = () => { listen(); resetTrims(); setHush(0); say('All as it was written.'); };
  return <Sheet title="Every slider" door="sound" scroll more={[{ label: 'All as written', onClick: back }, { label: 'Keep it', onClick: () => { keepMix(); say('Kept. It stands under Ready mixes as My mix.'); } }, { label: 'Ready mixes', onClick: () => go('ready') }]}>
    <p className="page-note mix-says">The small mark: as the song was written.</p>
    {[groups[1], groups[0], ...groups.slice(2)].map((g) => <section key={g.name} aria-label={g.name}><h3 className="ocean-part">{g.name}</h3><ul className="mix-list">{g.list.map((f) => { const key = `${g.name} ${f.id}`; return <Row key={key} f={f} song={id} st={st} open={open === key} onOpen={() => { setOpen(open === key ? undefined : key); if (alone && alone !== f.id) listen(); }} alone={alone} onAlone={listen} />; })}</ul></section>)}
  </Sheet>;
}
