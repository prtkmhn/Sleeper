import { settings, useSettings } from '../../../state/store';
import { askTilt, tiltNeedsAsk, tiltSupported } from '../../tilt';
import { dive, knowsOcean, look } from '../enter';
import { Door, Page, Rings, Switch, useRide, type Box, type Scene } from '../kit';
import { List } from './List';
import { OldSea, Riding } from './views';

/** On a phone on its side the list stands beside the rings: the line ends before it, so it never runs through words. */
const ends = (_: number, { h, w, x0, x1 }: Box): Scene => h >= 480 ? {} : { over(g) {
  const to = x0 + (x1 - x0) * .46, fade = g.createLinearGradient(to - 30, 0, to + 6, 0); fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000');
  g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(to - 30, 0, w, h); g.restore();
} };

/** Where you are, in two rings. Below them what most people look for; the last line leads to all the rest. */
export function Settings() {
  const { go, tool, sheet, close, say } = useRide(), st = useSettings();
  // First the pages go, then the world changes behind them.
  const move = (where: 'sea' | 'ride') => { close(); if (where !== st.look) window.setTimeout(() => look(where), 200); };
  // The phone asks its own question, and only inside this tap.
  const tilt = async (on: boolean) => {
    if (on && tiltNeedsAsk() && await askTilt() !== 'granted') { say('Motion access is off for this site'); return; }
    settings.set({ tilt: on });
  };
  return <Page title="Settings" scene={ends}>{(box) => {
    const side = box.h < 480, { u } = box, rings = side ? { ...box, x1: box.x0 + (box.x1 - box.x0) * .46 } : { ...box, y1: box.y0 + Math.min(176 * u, (box.y1 - box.y0) * .4) };
    return <>
      <Rings box={rings} r={80} label="Where you are" lift={side ? .4 : .5} items={[
        { id: 'sea', label: 'Old sea', face: <OldSea />, at: 2.45, onOpen: () => move('sea') },
        { id: 'ride', label: 'Ride', face: <Riding />, at: .7, on: true, onOpen: () => move('ride') },
      ]} />
      <List box={box} x0={side ? rings.x1 : box.x0} top={side ? box.y0 : rings.y1 + 8 * u}>
        <Switch icon="hand" on={st.tips} onChange={(tips) => settings.set({ tips })} small="A hint now and then">Show new moves</Switch>
        <Switch icon="wind" on={st.breathGuide} onChange={(breathGuide) => settings.set({ breathGuide })} small="Shows In, Hold, Out, Rest">Breathing guide</Switch>
        {tiltSupported() && <Switch icon="smartphone" on={st.tilt} onChange={(on) => void tilt(on)} small="Move the phone to look">Tilt to look</Switch>}
        <Door icon="headphones" onClick={() => tool('output')}>Audio output</Door>
        <Door icon="circle-question-mark" onClick={() => go('help')}>How to play</Door>
        {knowsOcean() && <Door icon="waves" onClick={() => { close(); window.setTimeout(() => dive('ocean'), 200); }} small="You swim anywhere">One ocean</Door>}
        <Door icon="calendar" onClick={() => sheet('settings')} small="How long you listened">Your week and more</Door>
      </List>
    </>;
  }}</Page>;
}
