// All the worlds side by side, each with its own look. The one you are in is ringed in gold. One touch and you are on your way.
import { useRide } from '../../ride/kit';
import { isOcean } from '../../../world/ocean/view';
import { Sheet } from '../kit';
import { goToWorld, WORLDS, worldName } from './go';
import { worldPic } from './worldPic';
import './worlds.css';

export function Atlas() {
  const { ride, close } = useRide(), at = isOcean(ride) ? ride.at : '';
  return <Sheet title="Worlds" door="music" scroll>
    <div className="atlas">{WORLDS.map((id) => <button key={id} type="button" className="world-orb" aria-current={id === at ? 'location' : undefined}
      aria-label={id === at ? `${worldName(id)}, you are here` : `Go to ${worldName(id)}`} onClick={() => { if (isOcean(ride)) goToWorld(ride, id); close(); }}>
      <img src={worldPic(id)} alt="" width="72" height="72" draggable={false} /><b>{worldName(id)}</b>{id === at && <small>You are here</small>}
    </button>)}</div>
  </Sheet>;
}
