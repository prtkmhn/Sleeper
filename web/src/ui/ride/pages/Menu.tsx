import { Page, Rings, useRide } from '../kit';

/** Six rings. Everything else is one ring further. */
export function Menu() {
  const { go } = useRide();
  return <Page title="Menu" right={{ icon: 'ellipsis', label: 'More', onClick: () => go('more') }}>{(box) => <Rings box={box} label="Menu" items={[
    { id: 'music', label: 'Music', icon: 'music', on: true, onOpen: (at) => go('songs', at) },
    { id: 'places', label: 'Places', icon: 'mountain', onOpen: (at) => go('places', at) },
    { id: 'mix', label: 'Mix', icon: 'sliders-horizontal', onOpen: (at) => go('mix', at) },
    { id: 'timer', label: 'Timer', icon: 'timer', onOpen: (at) => go('timer', at) },
    { id: 'breathe', label: 'Breathe', icon: 'wind', onOpen: (at) => go('breathe', at) },
    { id: 'letgo', label: 'Let go', icon: 'feather', onOpen: (at) => go('letgo', at) },
  ]} />}</Page>;
}
