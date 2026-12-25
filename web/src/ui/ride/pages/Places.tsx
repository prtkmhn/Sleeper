import { useEffect, useRef } from 'react';
import { getSession, useSession } from '../../../state/session';
import { settings, stats } from '../../../state/store';
import type { RealmId } from '../../../world/ride/realm';
import { grid, Page, Rings, useRide } from '../kit';
import { ask, BIG, lastIn, placeName, PLACES, roomFor } from './music';
import { painted, placePic } from './placePic';
import './music.css';

/** A place, seen through its ring. It is painted once, a little after the page has come in, one at a time. */
function View({ id, wait }: { id: RealmId; wait: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const show = () => { const el = ref.current!, pic = placePic(id); el.width = el.height = pic.width; el.getContext('2d')!.drawImage(pic, 0, 0); el.dataset.there = ''; };
    if (painted(id)) { show(); return; }
    const t = window.setTimeout(show, 60 + wait * 60);
    return () => clearTimeout(t);
  }, [id, wait]);
  return <span className="place-view" aria-hidden="true"><canvas ref={ref} /></span>;
}

/** Four places. Open one and you fly there, to the song you heard there last. */
export function Places() {
  const { kind, go, song } = useRide(), { playing } = useSession();
  const open = (id: RealmId, at: { x: number; y: number }) => {
    const { modeId } = getSession(), to = lastIn(id, modeId, settings.get(), stats.get().sessions);
    if (to !== modeId || !playing) song(to);
    ask({ place: id });
    go('songs', at);
  };
  return <Page title="Places" right={{ icon: 'music', label: 'Songs', onClick: () => { ask({ place: kind }); go('songs'); } }}>{(box) => {
    const room = roomFor(box, 44), { rings } = grid(room, 4, BIG), last = rings[3];
    return <>
      <Rings box={room} {...BIG} label="Places" items={PLACES.map(({ id }, i) => ({ id, label: placeName(id), on: id === kind, bare: true, face: <View id={id} wait={i} />, name: placeName(id) + (id === kind ? ', you are here' : ''), onOpen: (at) => open(id, at) }))} />
      <p className="page-note places-note" style={{ top: last.y + last.r + 30 * box.u }}>4 songs live in each</p>
    </>;
  }}</Page>;
}
