import { useEffect, useState } from 'react';
import type { Home } from '../../../world/ocean/layers';
import { PLACES } from '../../../world/ocean/layers';
import type { Mount } from '../../../world/ocean/view';
import { fetchRealm } from '../../../world/ride/realms';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { Line, Lines, Note, useSea } from '../parts';

/** What each part of the ocean is called here. */
export const WHERE: Record<Home, string> = { sky: 'Above the clouds', reef: 'On the reef', kelp: 'In the kelp forest', ice: 'Under the ice', deep: 'In the deep', fire: 'By the warm vents' };
const REALMS = [['sky', 'clouds'], ['reef', 'reef'], ['kelp', 'kelp'], ['deep', 'deep']] as const;
/** Everybody who carries you somewhere, each once, where it is met first. */
export async function carriers(): Promise<Mount[]> {
  const all = await Promise.all(REALMS.map(async ([home, id]) => Object.values((await fetchRealm(id)).places).map((p) => ({ id: p.carrier.id, name: p.carrier.name, home: home as Home }))));
  return all.flat().filter((m, i, a) => a.findIndex((x) => x.id === m.id) === i);
}
/** By place, the one you are in first. */
export function byPlace(mounts: readonly Mount[], here: Home): [Home, Mount[]][] {
  const homes = [...new Set([here, ...(Object.keys(WHERE) as Home[])])];
  return homes.map((h) => [h, mounts.filter((m) => m.home === h)] as [Home, Mount[]]).filter(([, m]) => m.length);
}
export const titled = (name: string) => name.charAt(0).toUpperCase() + name.slice(1);

/** Who carries you. You touch a name, the page goes, and it comes up under you. */
export function Mounts() {
  const { say, close } = useRide(), ride = useSea(), own = ride.mounts, [met, setMet] = useState<readonly Mount[]>(own ?? []), here = PLACES[ride.at]?.home ?? 'reef';
  useEffect(() => { let on = true; if (own) setMet(own); else void carriers().then((m) => { if (on) setMet(m); }); return () => { on = false; }; }, [own]);
  const pick = (m: Mount) => { if (m.id !== ride.mine) ride.mount?.(m.id); say(m.id === ride.mine ? `The ${m.name} carries you` : here === 'sky' ? `The ${m.name} will carry you underwater` : `The ${m.name} comes`); close(); };
  return <Sheet title="Your animal" door="calm" scroll>
    {!ride.mount && <Note>Each place has its own. Swim there, and it carries you.</Note>}
    {byPlace(met, here).map(([home, list]) => <section key={home}><h3 className="group-word">{WHERE[home]}{home === here ? ', where you are' : ''}</h3><Lines name={WHERE[home]}>
      {list.map((m) => <Line key={m.id} on={m.id === ride.mine} value={m.id === ride.mine ? 'carries you' : undefined} onClick={() => pick(m)}>{titled(m.name)}</Line>)}
    </Lines></section>)}
  </Sheet>;
}
