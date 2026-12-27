import { useEffect, useRef, useState } from 'react';
import { mixFor } from '../../../core/mix';
import { setHush, setMixLevel, setTrim, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { isOcean, type OceanView, type Thing } from '../../../world/ocean/view';
import { everyFrame } from '../../../world/pace';
import { crewOf } from '../../ride/crew';
import { guess, usePull, useRide, useUnit, type Box } from '../../ride/kit';
import { oceanHand } from '../../ride/ocean-hand';
import { Held, TideThread, type Holds } from '../Held';
import { Sheet } from '../kit';
import { settle, type NameAt } from '../music/laying';
import { levelOf, setLevel } from './level';
import './sound.css';

/** Where the things hang while the picture does not say so itself: rain comes from above, the waves roll at the top, the voices swim in the middle, the bass lies below. */
export const STAND_IN: readonly Thing[] = [['rain', 'Rain', .30, .74], ['wind', 'Wind', -.50, .60], ['waves', 'Waves', .34, .40], ['melody', 'Melody', .40, .02], ['bass', 'Bass', -.44, -.26]].map(([id, name, x, y]) => ({ id, name, x, y, r: .14, on: true, level: 1 }) as Thing);
const PARTS = ['bass', 'pad', 'bells', 'arp'] as const;

/** You mix by touching the real thing: lift the rain and it rains. The animals are pulled here just as outside. */
export function Sound() {
  const { ride, world, go, back } = useRide(), sea = isOcean(ride) ? ride : undefined;
  return <Sheet title="Sound" bare door="sound" more={[{ label: 'Every slider', onClick: () => go('mix') }, { label: 'Nature', onClick: () => go('nature') }, { label: 'Noise', onClick: () => go('noise') }, { label: 'Ready mixes', onClick: () => go('ready') }]}>{(box) =>
    <Mixes ride={sea} zoom={(to) => world.reach?.(to) ?? 0} box={box} back={back} />}</Sheet>;
}
function Master({ name, value, set, height }: { name: string; value: number; set(v: number): void; height: number }) {
  const last = useRef(.5);
  if (value > .005) last.current = value;
  const pull = usePull({ value, set, dir: 'up', length: height, tap: () => set(value ? 0 : last.current) });
  return <span role="slider" aria-label={name} tabIndex={0} aria-valuemin={0} aria-valuemax={100}
    aria-valuetext={value ? Math.round(value * 100) + '%' : 'Off'} aria-valuenow={Math.round(value * 100)} aria-orientation="vertical" data-live={pull.live || undefined} {...pull.on}>
    <i style={{ height }}><span style={{ height: value * 100 + '%' }} /></i>{name}
  </span>;
}

function Mixes({ ride, zoom, box, back }: { ride?: OceanView; zoom(to?: number): number; box: Box; back(): void }) {
  useSession(); const st = useSettings(), song = soundingModeId(), u = useUnit(), wide = Math.round(Math.max(118, 134 * u)), pad = useRef<HTMLDivElement>(null), refs = useRef(new Map<string, HTMLDivElement>()), [held, setHeld] = useState<Holds | null>(null), [seen, setSeen] = useState('');
  const mix = mixFor(song, st);
  const top = Math.max(99, box.u * 112), height = Math.round(Math.max(48, Math.min(104, (box.y1 - top) * .195)));
  const active = useRef<{ id: string; pointer: number; y: number; value: number }>();
  const [flow, setFlow] = useState<number | null>(null);
  const all = useRef<readonly Thing[]>(STAND_IN), room = useRef(box); room.current = box; all.current = ride?.things?.length ? ride.things : STAND_IN;
  const pull = (id: string, v: number) => {
    const level = Math.max(0, Math.min(2, v));
    ride?.pullThing?.(id, level);
    setLevel(id, level);
    if (active.current) setHeld({ id, level });
  };
  // The same hand as outside. The picture answers it behind this page: animals come closer, the rain gets thick, and open water still takes you along.
  useEffect(() => {
    if (!ride) return;
    const level = (band: number) => { const s = soundingModeId(); return levelOf(PARTS[band], s); };
    return oceanHand(pad.current!, null, crewOf(ride) as OceanView, zoom, { preview: setHeld, did() {}, tap: back, flow: setFlow, dragged() {}, level,
      pull(who, band, v, to) { if (who === null) { setHeld(null); return; } setHeld({ who, band, level: v, to }); setTrim(PARTS[band], Math.round(v * 50) / 50); },
      thing(id, v) { setHeld(id === null ? null : { id, level: v }); if (id !== null) setLevel(id, v); } });
  }, [ride]);
  // Each name stands at its thing and goes along with it; two never lie on each other.
  useEffect(() => {
    const at = new Map<string, NameAt>(), shown = new Map<string, { x: number; y: number }>(); let last = 0;
    const put = (ms: number) => {
      const w = guess().x1 / 2, h = innerHeight / 2, k = 1 - Math.exp(-Math.min(.1, Math.max(0, (ms - last) / 1000)) * 9), list = all.current.filter((t) => t.on && Math.abs(t.x) < 1.15 && Math.abs(t.y) < 1.1); last = ms;
      const key = list.map((t) => t.id).join(); setSeen(key);
      const names = list.map((t) => { const n = at.get(t.id) ?? { id: t.id, x: 0, y: 0, w: 0, h: 40 }; at.set(t.id, n); n.w = wide / 2 + 6; n.h = 31; n.x = (1 + t.x) * w; n.y = (1 - t.y) * h; return n; }), b = room.current;
      settle(names, { x0: 8, x1: 2 * w - 8, y0: top + height + 58, y1: b.y1 }, [{ id: '', x: 34, y: 80 * b.u, w: 28, h: 28 }]);
      for (const n of names) { let p = shown.get(n.id); if (!p) shown.set(n.id, p = { x: n.x, y: n.y }); p.x += (n.x - p.x) * k; p.y += (n.y - p.y) * k; const el = refs.current.get(n.id); if (el) el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; }
    };
    put(performance.now()); everyFrame.add(put); return () => { everyFrame.delete(put); };
  }, [wide, seen, top, height]);
  return <><div ref={pad} className="sound-pad" aria-hidden="true" />
    <div className="sound-masters" role="group" aria-label="Balance" style={{ top }}>
      <Master name="Music" height={height} value={mix.recording / 2} set={v => setMixLevel('recording', v * 2)} />
      <Master name="Animals" height={height} value={mix.animals / 2} set={v => setMixLevel('animals', v * 2)} />
      <Master name="Nature" height={height} value={mix.ambience / 2} set={v => setMixLevel('ambience', v * 2)} />
      <Master name="Noise" height={height} value={st.hush} set={v => setHush(v)} />
    </div>
    <div className="things" data-mixing={!!held || flow !== null || undefined} role="group" aria-label="What sounds here">{all.current.filter((t) => !seen || seen.split(',').includes(t.id)).map((t) => { const v = levelOf(t.id, song, st);
      return <div key={t.id} ref={(el) => { if (el) refs.current.set(t.id, el); else refs.current.delete(t.id); }} className="thing" data-off={v < .02 || undefined}
        role="slider" tabIndex={0} aria-label={t.name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={2} aria-valuenow={v}
        aria-valuetext={v < .02 ? 'off' : Math.abs(v - 1) < .03 ? 'as written' : v < 1 ? 'softer' : 'louder'}
        onKeyDown={e => {
          const next = { ArrowUp: v + .05, ArrowDown: v - .05, Home: 0, End: 2 }[e.key];
          if (next !== undefined) { e.preventDefault(); pull(t.id, next); }
        }}
        onPointerDown={e => {
          if (active.current || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          active.current = { id: t.id, y: e.clientY, value: v, pointer: e.pointerId };
          setHeld({ id: t.id, level: v });
        }}
        onPointerMove={e => {
          const a = active.current;
          if (a?.pointer === e.pointerId) pull(a.id, a.value + (a.y - e.clientY) / (innerHeight * .20));
        }}
        onLostPointerCapture={e => {
          if (active.current?.pointer === e.pointerId) { active.current = undefined; setHeld(null); }
        }}>
        <b>{t.name}</b><i aria-hidden="true"><span style={{ height: v * 50 + '%' }} /></i></div>; })}</div>
    {ride && <TideThread ride={ride} show={flow !== null} value={flow ?? st.tide} teach={false} />}
    {held && ride && <Held ride={ride} held={held} />}</>;
}
