import { useCallback, useState, type ReactNode } from 'react';
import { mixFor, NATURE_NAMES, natureLevel, SOFT, unfold, type NatureName } from '../../../core/mix';
import { chooseMix, hearOnly, setNature, soundingModeId, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { NATURE_LOOK } from '../../mixer/sounds';
import { Glyph, type GlyphName } from '../glyphs';
import { Page, Rings, useRide, useStep } from '../kit';
import { clamp, onSide, Quiet, Rows, rowScene, rowsIn, useGlide, type Fader } from './time';

/** The six on the first page, in this order. All the others are one ring page further. */
export const FIRST: NatureName[] = ['rain', 'thunder', 'waves', 'fire', 'wind', 'crickets'];
export const OTHERS = NATURE_NAMES.filter((n) => !FIRST.includes(n));
/** So many lines fit on one page, also on a small phone. */
export const LINES = 5;
export const pagesOf = <T,>(list: readonly T[]): T[][] => Array.from({ length: Math.ceil(list.length / LINES) }, (_, i) => list.slice(i * LINES, (i + 1) * LINES));

const TAIL = <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21c-1-2.7-1.4-5.2-1.4-7.6C6.6 13.2 3.4 10.2 2.2 5c4 .1 7.8 1 9.8 4.4C14 6 17.8 5.1 21.8 5c-1.2 5.2-4.4 8.2-8.4 8.4 0 2.4-.4 4.9-1.4 7.6Z" /></svg>;
const SIGN: Partial<Record<NatureName, GlyphName>> = { rain: 'cloud-rain', thunder: 'cloud-lightning', waves: 'waves', fire: 'flame', wind: 'wind', crickets: 'bug', birds: 'bird', stream: 'droplets', reef: 'fish', deepHum: 'audio-waveform', whaleClicks: 'radio', softHush: 'cloud-fog', vinyl: 'disc-3' };
const sign = (n: NatureName): ReactNode => { const s = SIGN[n], own = NATURE_LOOK[n].icon; return s ? <Glyph name={s} /> : n === 'whaleSong' || typeof own === 'string' ? TAIL : own; };
/** On a ring everyone looks for the crickets; `Night` is what the old mixer calls them. */
export const nameOf = (n: NatureName) => n === 'crickets' ? 'Crickets' : NATURE_LOOK[n].name;

type View = 'first' | 'others' | 'louder';
/** Every sound of nature is a switch: gold is on. `Louder` makes a line of each one that is on. */
export function Nature({ open = 'first' }: { open?: View }) {
  const { say } = useRide(), s = useSession(), st = useSettings(), id = soundingModeId(), mix = mixFor(id, st), trims = st.trims[id] ?? {};
  // With all nature turned down in Mix, nothing here sounds, so nothing is gold.
  const still = mix.ambience < .01, level = (n: NatureName) => still ? 0 : natureLevel(id, n, mix, trims), on = NATURE_NAMES.filter((n) => level(n) > 0);
  const [view, setView] = useState<View>(open), [came, setCame] = useState<View>('first'), [lines, setLines] = useState(() => on), [part, setPart] = useState(0);
  const glide = useGlide(), [live, setLive] = useState(false), onLive = useCallback((v: boolean) => setLive(v), []);
  const back = () => setView(view === 'louder' ? came : 'first');
  useStep(view !== 'first', back);

  const turn = (n: NatureName) => {
    if (!still) return setNature(n, level(n) ? 0 : SOFT);
    const { mix: { ambience: _, ...rest }, trims: own } = unfold(id, st.mixes[id] ?? {}, mix, trims);
    chooseMix({ mix: rest, trims: { ...own, ...Object.fromEntries(NATURE_NAMES.map((k) => [k, k === n ? SOFT : 0])) } });
  };
  const alone = (n: NatureName) => {
    if (!s.playing) { say('Press Play first, then hold a ring.'); return; }
    hearOnly({ mix: { music: 0, sea: 1, weather: 1 }, trims: { ...Object.fromEntries(NATURE_NAMES.map((k) => [k, 0])), [n]: level(n) || SOFT } });
    return () => hearOnly(null);
  };
  const louder = () => { if (!on.length) { say('Turn a sound on first.'); return; } setLines([...FIRST, ...OTHERS].filter((n) => on.includes(n))); setPart(0); setCame(view); setView('louder'); };

  if (view === 'louder') {
    // The lines stay while you are here, also when you pull one all the way down.
    const parts = pagesOf(lines), shown = parts[part] ?? parts[0] ?? [];
    const list = shown.map((n): Fader => ({ id: n, name: nameOf(n), sign: SIGN[n] ? sign(n) : <span className="st-ring-face">{sign(n)}</span>, at: clamp(level(n)), says: String(Math.round(level(n) * 100)), rest: SOFT, set: (v) => setNature(n, v) }));
    return <Page key={'louder' + part} title="How loud" live={live} left={{ icon: 'chevron-left', label: 'Back', onClick: back }}
      right={parts.length > 1 ? { icon: 'chevron-right', label: `${part + 1} of ${parts.length}`, name: 'More sounds that are on', onClick: () => setPart((part + 1) % parts.length) } : null}
      scene={(t, box) => rowScene(box, rowsIn(box, list.length), glide(list.map((f) => f.at), t, live), t)}>{(box) =>
      <Rows box={box} place={rowsIn(box, list.length)} list={list} onLive={onLive} />}</Page>;
  }
  const others = view === 'others', shown = others ? OTHERS : FIRST, hidden = OTHERS.filter((n) => on.includes(n)).length;
  return <Page key={view} title={others ? 'More nature' : 'Nature'} left={others ? { icon: 'chevron-left', label: 'Back', onClick: back } : undefined} right={{ icon: 'sliders-horizontal', label: 'Louder', name: 'How loud each sound is', onClick: louder }}>{(box) => {
    const side = onSide(box), foot = side ? 30 * box.u : others ? 34 * box.u : 40 * box.u + 44;
    return <>
      <Rings key={shown.join()} box={{ ...box, y1: box.y1 - foot }} label="Sounds of nature" cols={side ? shown.length > 6 ? 5 : 3 : others ? 3 : 2} r={others ? 46 : 58} under={others ? 26 : 0} items={shown.map((n) => ({
        id: n, [others ? 'under' : 'label']: nameOf(n), face: <span className="st-ring-face" data-low={!others || undefined}>{sign(n)}</span>, on: level(n) > 0, pressed: level(n) > 0, onOpen: () => turn(n), onHold: () => alone(n),
      }))} />
      <div className="st-at-foot">
        <p className="page-note st-soft-note">Gold is on. Hold a ring to hear it alone.</p>
        {!others && !side && <Quiet onClick={() => setView('others')}>{`${OTHERS.length} more sounds${hidden ? `, ${hidden} on` : ''}`}</Quiet>}
      </div>
      {!others && side && <div className="st-beside-title"><Quiet onClick={() => setView('others')}>{`${OTHERS.length} more${hidden ? `, ${hidden} on` : ''}`}</Quiet></div>}
    </>;
  }}</Page>;
}
