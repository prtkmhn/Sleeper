import { useCallback, useState } from 'react';
import { DEFAULT_MIX, mixFor, mixLimit, type MixKey } from '../../../core/mix';
import { setHush, setMixLevel, setVolume, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { Glyph } from '../glyphs';
import { Page, useRide } from '../kit';
import { onSide, Quiet, Rows, rowScene, rowsIn, useGlide, type Fader } from './time';

const FOOT = 52;
const said = (v: number) => String(Math.round(v * 100));
/** Five sounds on one line. In the middle of music and sea stands 100: as the song was written. The animals start at half of that. */
export function useFaders(): Fader[] {
  useSession();
  const st = useSettings(), mix = mixFor(soundingModeId(), st);
  const level = (key: MixKey, name: string, long: string, sign: Fader['sign']): Fader => ({ id: key, name, long, sign, at: mix[key] / mixLimit(key), says: said(mix[key]), rest: DEFAULT_MIX[key] / mixLimit(key), set: (at) => setMixLevel(key, at * mixLimit(key)) });
  return [
    { id: 'volume', name: 'Volume', sign: <Glyph name="volume-2" />, at: st.volume, says: said(st.volume), set: setVolume },
    level('music', 'Music', 'All music', <Glyph name="music" />),
    level('animals', 'Animals', 'All animals', <Glyph name="fish" />),
    level('ambience', 'Sea', 'Sea and weather', <Glyph name="waves" />),
    { id: 'noise', name: 'Noise', long: 'Noise that covers the sounds around you', sign: <Glyph name="wind" />, at: st.hush, says: said(st.hush), set: (at) => setHush(at) },
  ];
}

/** How loud everything is: the line makes waves up to the light. */
export function Mix() {
  const { go, sheet } = useRide(), list = useFaders(), glide = useGlide(), [live, setLive] = useState(false), onLive = useCallback((on: boolean) => setLive(on), []);
  return <Page title="Mix" live={live} right={{ icon: 'sparkles', label: 'Ready mixes', onClick: () => go('ready') }}
    scene={(t, box) => rowScene(box, rowsIn(box, list.length, onSide(box) ? 0 : FOOT), glide(list.map((f) => f.at), t, live), t)}>{(box) => <>
      <Rows box={box} place={rowsIn(box, list.length, onSide(box) ? 0 : FOOT)} list={list} onLive={onLive} />
      <div className={onSide(box) ? 'st-beside-title' : 'st-at-foot'}><Quiet onClick={() => sheet('mix')}>Every sound</Quiet></div>
    </>}</Page>;
}
