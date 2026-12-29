import { useEffect, useRef, useState } from 'react';
import { mixFor, natureFrom, natureTravel } from '../../../core/mix';
import { mixIsPaused, resetTrims, setHush, setMixLevel, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { isOcean, type OceanView } from '../../../world/ocean/view';
import { castList, effects, skyWorld, PLAYERS } from '../../../world/ocean/ensemble';
import { crewOf } from '../../ride/crew';
import { usePull, useRide, useStep, type Box } from '../../ride/kit';
import { oceanHand } from '../../ride/ocean-hand';
import { Held, TideThread, type Holds } from '../Held';
import { Sheet } from '../kit';
import { levelOf, setLevel, soloSound } from './level';
import { LevelControl } from './LevelControl';
import './sound.css';

/** You mix by touching the real thing: lift the rain and it rains. The animals are pulled here just as outside. */
export function Sound() {
  const { ride, world, go, back } = useRide(), sea = isOcean(ride) ? ride : undefined;
  const [animals, showAnimals] = useState(false);
  const [restored, confirmReset] = useState(false);
  useEffect(() => {
    if (!restored) return;
    const timer = window.setTimeout(() => confirmReset(false), 1800);
    return () => window.clearTimeout(timer);
  }, [restored]);
  useStep(animals, () => showAnimals(false));
  useSession();
  const st = useSettings(), mix = mixFor(soundingModeId(), st);
  const links = [
    { label: 'Nature', onClick: () => go('nature') },
    { label: 'Noise', onClick: () => go('noise') },
    { label: 'Ready mixes', onClick: () => go('ready') },
  ];
  if (animals) return <Sheet title="Animals" door="sound" bare onBack={() => showAnimals(false)}
    more={[{ label: 'Sliders', onClick: () => showAnimals(false) }, ...links]}>
    {box => <Mixes ride={sea} zoom={to => world.reach?.(to) ?? 0} box={box} back={back} />}
  </Sheet>;
  const levels = [
    { name: 'Music', value: mix.recording / 2, set: (v: number) => setMixLevel('recording', v * 2) },
    { name: 'Animals', value: mix.animals / 2, set: (v: number) => setMixLevel('animals', v * 2) },
    { name: 'Nature', value: natureTravel(mix.ambience), set: (v: number) => setMixLevel('ambience', natureFrom(v)) },
    { name: 'Noise', value: st.hush, set: (v: number) => setHush(v) },
  ];
  return <Sheet title="Sound" door="sound" scroll more={links}>
    <div className="mix-balance" onChange={() => confirmReset(false)} onClick={() => confirmReset(false)} role="group" aria-label="Balance">
      {levels.map(level => <div className="mix-channel" key={level.name}>
        <span>{level.name}</span><LevelControl {...level} />
      </div>)}
    </div>
    {mixIsPaused() && <p className="page-note" role="status">Paused. Press Play to hear your changes.</p>}
    <div className="mix-actions">
      <button type="button" onClick={() => go('mix')}>Every slider</button>
      <button type="button" onClick={() => showAnimals(true)}>Mix by animal</button>
      <button type="button" aria-label="Restore original mix" onClick={() => { resetTrims(); setHush(0); confirmReset(true); }}>
        <span aria-live="polite">{restored ? 'Original mix restored' : 'Restore original mix'}</span>
      </button>
    </div>
  </Sheet>;
}
function Master({ name, value, set, height }: { name: string; value: number; set(v: number): void; height: number }) {
  const last = useRef(.5);
  if (value > .005) last.current = value;
  const pull = usePull({ value, set, dir: 'up', length: height, tap: () => set(value ? 0 : last.current) });
  return <span role="slider" aria-label={name} tabIndex={0} aria-valuemin={0} aria-valuemax={100}
    aria-valuetext={value ? Math.round(value * 100) + '%' : 'Off'} aria-valuenow={Math.round(value * 100)} aria-orientation="vertical" data-live={pull.live || undefined} {...pull.on}>
    <i style={{ height }}><span style={{ height: value * 100 + '%' }} /></i>{height > 38 && name}
  </span>;
}

function Mixes({ ride, zoom, box, back }: { ride?: OceanView; zoom(to?: number): number; box: Box; back(): void }) {
  useSession();
  const st = useSettings(), song = soundingModeId(), pad = useRef<HTMLDivElement>(null);
  const [held, setHeld] = useState<Holds | null>(null);
  const cast = castList(ride?.at ?? song, st.hushColor);
  if (skyWorld(ride?.at ?? song)) {
    for (const { id, name } of effects(false, st.hushColor)) {
      if (!cast.some(row => row.id === id)) cast.push({ id, name, animal: '' });
    }
  }
  const mix = mixFor(song, st);
  const top = Math.max(99, box.u * 112), height = Math.round(Math.max(48, Math.min(104, (box.y1 - top) * .195)));
  const [flow, setFlow] = useState<number | null>(null);
  // The same hand as outside. The picture answers it behind this page: animals come closer, the rain gets thick, and open water still takes you along.
  useEffect(() => {
    if (!ride) return;
    const level = (band: number) => { const s = soundingModeId(); return levelOf('player-' + PLAYERS[band], s); };
    return oceanHand(pad.current!, null, crewOf(ride) as OceanView, zoom, { only: soloSound, preview: setHeld, did() {}, tap: back, flow: setFlow, dragged() {}, level,
      pull(who, band, v, to) { if (who === null) { setHeld(null); return; } setHeld({ who, band, level: v, to }); setLevel('player-' + PLAYERS[band], v); },
      thing(id, v) { setHeld(id === null ? null : { id, level: v }); if (id !== null) setLevel(id, v); } });
  }, [ride]);
  return <><div ref={pad} className="sound-pad" aria-hidden="true" />
    <div className="sound-masters" role="group" aria-label="Balance" style={{ top }}>
      <Master name="Music" height={height} value={mix.recording / 2} set={v => setMixLevel('recording', v * 2)} />
      <Master name="Animals" height={height} value={mix.animals / 2} set={v => setMixLevel('animals', v * 2)} />
      <Master name="Nature" height={height} value={natureTravel(mix.ambience)} set={v => setMixLevel('ambience', natureFrom(v))} />
      <Master name="Noise" height={height} value={st.hush} set={v => setHush(v)} />
    </div>
    <div className="sound-cast" style={{ top: top + height + 56 }} role="group" aria-label="What sounds here">
      {cast.map(({ id, name, animal }) => {
        const value = levelOf(id, song, st);
        const call = () => {
          if (id.startsWith('player-') && !mix.animals) setMixLevel('animals', .5);
          if (!value) setLevel(id, 1);
          if (animal) back();
          ride?.summon?.(id);
        };
        return <div key={id} className="sound-pair" data-on={value > .01 && (!id.startsWith('player-') || mix.animals > 0) || undefined}>
          <button type="button" onClick={call}>{name}{animal && <small>{animal}</small>}</button>
          <Master name={name} height={38} value={value / 2} set={v => setLevel(id, v * 2)} />
        </div>;
      })}
    </div>
    {ride && <TideThread ride={ride} show={flow !== null} value={flow ?? st.tide} teach={false} />}
    {held && ride && <Held ride={ride} held={held} />}</>;
}
