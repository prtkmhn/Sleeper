import { useState } from 'react';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { useSounds } from './faders';
import { Row, useAlone } from './Row';
import './sound.css';

/** Every sound of nature, in any song. What the song was written with stands first. */
export function Nature() {
  const { go } = useRide(), { id, st, sounds } = useSounds(), [open, setOpen] = useState<string>(), [alone, listen] = useAlone(id, st, () => false);
  return <Sheet title="Nature" door="sound" scroll more={[{ label: 'Noise', onClick: () => go('noise') }, { label: 'Every slider', onClick: () => go('mix') }]}>
    <ul className="mix-list">{sounds.map((f) => <Row key={f.id} f={f} song={id} st={st} open={open === f.id} onOpen={() => { setOpen(open === f.id ? undefined : f.id); if (alone && alone !== f.id) listen(); }} alone={alone} onAlone={listen} />)}</ul>
  </Sheet>;
}
