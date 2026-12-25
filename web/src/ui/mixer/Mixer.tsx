import { useEffect, useState, type ReactNode } from 'react';
import { modeById, NOISE_COLORS } from '../../core/modes';
import { mixFor, mixLimit, NATURE_NAMES, natureLevel, READY, readyMix, SOFT, songMix, type Mixed, type MixKey } from '../../core/mix';
import { stageFor } from '../../core/stage';
import { player } from '../../audio/player';
import type { Part } from '../../core/types';
import { BUSY_MAX, BUSY_MIN, busyWord, CELL, cellOf } from '../../core/voices';
import {
  chooseMix, freePart, hearOnly, keepMix, resetTrims, setHush, setMixLevel, setNature, setPart, setTrim, setTune, setVolume, soundingModeId, useSession,
} from '../../state/session';
import { useSettings } from '../../state/store';
import { animalName } from '../fish';
import { Heart, Undo } from '../icons';
import { More, Sheet } from '../Sheet';
import { Swimmer } from '../water/Swimmer';
import { Slide } from '../water/Slide';
import { BEAT_ICON, KELP_ICON, NATURE_LOOK, NOISE_ICON, PIECE_ICON, REEF_ICON, STONES_ICON } from './sounds';
import { Swells, type Fader } from './Swells';
import { goodbye, PLAYS, useCrew } from '../ride/crew';
import './mixer.css';

const ROLE: Partial<Record<Part, string>> = { bells: 'sings the melody', arp: 'plays the light, quick notes', pad: 'holds the long chords', bass: 'carries the low notes', pulse: 'keeps the beat' };
const SCENERY: Record<string, { name: string; icon: ReactNode }> = { kelpStalks: { name: 'kelp', icon: KELP_ICON }, reefPulse: { name: 'reef', icon: REEF_ICON }, stones: { name: 'stones', icon: STONES_ICON } };
const nameOf = (species: string) => SCENERY[species]?.name ?? animalName(species);
const GROUPS = ['Players', 'Nature', 'Whole song'] as const;
type Group = (typeof GROUPS)[number];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const same = (a: Mixed, b: Mixed) => JSON.stringify([songMix(a.mix), a.trims]) === JSON.stringify([songMix(b.mix), b.trims]);

/** The mixing station of a song: everything that sounds in it, and every sound of nature that could. */
export function Mixer({ onClose, noiseFirst }: { onClose(): void; noiseFirst?: boolean }) {
  useSession();
  const st = useSettings(), id = soundingModeId(), stage = stageFor(id)!, mode = modeById(id);
  const mix = mixFor(id, st), trims = st.trims[id] ?? {}, kept = st.kept[id];
  const written = mixFor(id, { ...st, mixes: {} });
  const [group, setGroup] = useState<Group>(noiseFirst ? 'Nature' : 'Players');
  const [chosen, choose] = useState<Partial<Record<Group, string>>>(noiseFirst ? { Nature: 'noise' } : {});
  const [alone, setAlone] = useState<string>(), mates = useCrew();

  const parts = [...new Set(stage.cast.map((c) => c.part))];
  const players = parts.map((part) => stage.cast.filter((c) => c.part === part));
  const whole: [MixKey, string][] = [['music', 'All music'], ['animals', 'All animals'], ['ambience', 'All nature'], ['bass', 'Bass'], ['melody', 'Melody']];
  const lists: Record<Group, Fader[]> = {
    Players: [
      { id: 'recording', name: 'Recording', icon: PIECE_ICON, value: mix.recording, max: 2, rest: 1, hears: 'all', set: (v) => setMixLevel('recording', v) },
      ...parts.map((part, i): Fader => ({
        id: part, name: cap(nameOf(players[i][0].species)), icon: SCENERY[players[i][0].species]?.icon ?? players[i][0].species, value: trims[part] ?? 1, max: 2, rest: 1, hears: part, set: (v) => setTrim(part, v),
        // It sings a phrase at its new level, so nobody waits for its next turn.
        done: () => { if (!alone) player.conduct({ kind: 'feature', part }); },
      })),
      { id: 'rhythm', name: 'Beat', icon: BEAT_ICON, value: mix.rhythm, max: 2, rest: 1, set: (v) => setMixLevel('rhythm', v) },
    ],
    Nature: [
      ...[...NATURE_NAMES].sort((a, b) => +(b in stage.ambience) - +(a in stage.ambience)).map((n): Fader => ({
        id: n, name: NATURE_LOOK[n].name, icon: NATURE_LOOK[n].icon, value: natureLevel(id, n, mix, trims), max: 1, rest: SOFT, set: (v) => setNature(n, v),
      })),
      { id: 'noise', name: cap(st.hushColor) + ' noise', icon: NOISE_ICON, value: st.hush, max: 1, rest: 0, set: (v) => setHush(v) },
    ],
    'Whole song': [
      { id: 'volume', name: 'Volume', icon: PIECE_ICON, value: st.volume, max: 1, rest: 0, hears: 'all', set: setVolume },
      ...whole.map(([k, name]): Fader => ({ id: k, name, icon: k === 'music' ? PIECE_ICON : k === 'animals' ? stage.cast[0].species : k === 'ambience' ? NATURE_LOOK.waves.icon : k === 'bass' ? NATURE_LOOK.deepHum.icon : NATURE_LOOK.birds.icon,
        value: mix[k], max: 2, rest: written[k], set: (v) => setMixLevel(k, v) })),
    ],
  };
  const faders = lists[group], on = faders.find((f) => f.id === chosen[group]) ?? faders[group === 'Players' ? 1 : 0];

  // One sound alone, for as long as it is being listened to.
  const aloneMix = (what: string): Mixed & { hush?: number } => {
    const none: Record<string, number> = {}, own = (v: number) => v || 1;
    for (const n of NATURE_NAMES) none[n] = 0;
    if (what === 'noise') return { mix: { music: 0 }, trims: none, hush: own(st.hush) };
    if (what in NATURE_LOOK) return { mix: { music: 0, sea: 1, weather: 1 }, trims: { ...none, [what]: own(natureLevel(id, what as never, mix, trims)) } };
    const quiet = { ...none, ...Object.fromEntries(parts.map((p) => [p, p === what ? own(trims[p] ?? 1) : 0])) };
    // An animal in front of everyone sings much louder than in the song; alone it should be as loud as the song was.
    return { mix: { ...st.mixes[id], music: own(mix.music), recording: what === 'recording' ? own(mix.recording) : 0, animals: own(mix.animals) * ALONE, rhythm: what === 'rhythm' ? own(mix.rhythm) : what === 'recording' ? 0 : 1 }, trims: quiet };
  };
  useEffect(() => { if (alone) hearOnly(aloneMix(alone)); }, [alone, id, st.mixes, st.trims, st.hush, st.hushColor]);
  useEffect(() => () => hearOnly(null), []);
  const lead = parts.find((p) => p === alone);
  // Alone it keeps playing: no rests while the others would have had their turn.
  useEffect(() => {
    if (!lead) return;
    player.conduct({ kind: 'solo', part: lead });
    return () => player.conduct({ kind: 'solo', part: null });
  }, [lead]);
  const listen = (what?: string) => { setAlone(what); if (!what) hearOnly(null); };
  const select = (what: string) => { choose({ ...chosen, [group]: what }); if (alone && alone !== what) listen(); };

  const current: Mixed = { mix: st.mixes[id] ?? {}, trims };
  const isKept = !!kept && same(kept, current) && kept.hush === st.hush;
  const part = parts.find((p) => p === on.id), cast = part && players[parts.indexOf(part)];
  const shape = (part && st.parts[id]?.[part]) || {}, cell = cellOf(shape);
  return (
    <Sheet title="Mix" heading={stage.name + ' mix'} onClose={onClose}
      about={st.easy && !noiseFirst ? 'Slide right for louder, left for softer.' : 'Each light is one sound. Slide it up for louder, down for softer. You hear it right away.'}
      left={{ label: 'Start over', name: 'Reset mix', icon: <Undo />, onClick: () => { listen(); resetTrims(); setHush(0); } }}
      right={{ label: isKept ? 'Kept' : 'Keep', name: 'Keep this mix', pressed: isKept, icon: <Heart on={isKept} />, onClick: keepMix }}>
      {st.easy && !noiseFirst && <div className="easy-first">
        {([['music', 'Music', PIECE_ICON], ['animals', 'Animals', <Swimmer id={id} size={44} moving={false} />], ['ambience', 'Nature', NATURE_LOOK.waves.icon]] as [MixKey, string, ReactNode][]).map(([key, name, sign]) =>
          <Slide key={key} big={sign} label={name} name={name + ' loudness'} max={mixLimit(key)} value={mix[key]} onChange={(v) => { listen(); setMixLevel(key, v); }} />)}
        {st.look === 'ride' && <Crew mates={mates} />}
        <More>Every sound</More>
      </div>}
      {!(st.easy && !noiseFirst) && st.look === 'ride' && <Crew mates={mates} />}
      <div className="mix-groups" role="tablist">
        {GROUPS.map((g) => <button key={g} role="tab" aria-selected={g === group} className={g === group ? 'word on' : 'word'} onClick={() => { listen(); setGroup(g); }}>{g}</button>)}
      </div>
      <Swells key={id + group} faders={faders} selected={on.id} onSelect={select} light={stage.look.palette[3]} />
      <section className="mix-one" aria-label={on.name}>
        <p className="hint">{group === 'Nature'
          ? on.id === 'noise' ? 'Steady noise that covers the sounds around you.' : NATURE_LOOK[on.id as keyof typeof NATURE_LOOK].line
          : cast ? `${cap(cast.map((c) => nameOf(c.species)).join(' and '))} ${ROLE[part!] ?? 'plays along'}.` : ABOUT[on.id]}</p>
        {group !== 'Whole song' && <div className="mix-does">
          <button className="word" onClick={() => on.set(on.value ? 0 : on.rest || .5)}>{on.value ? 'Quiet' : 'Bring back'}</button>
          <button className={alone === on.id ? 'word on' : 'word'} aria-pressed={alone === on.id} onClick={() => listen(alone === on.id ? undefined : on.id)}>Hear it alone</button>
        </div>}
        {on.id === 'noise' && <div className="chips" role="group" aria-label="Noise color">
          {NOISE_COLORS.map((c) => <button key={c} className={`chip ${st.hush > 0 && st.hushColor === c ? 'on' : ''}`} aria-pressed={st.hush > 0 && st.hushColor === c} onClick={() => setHush(st.hush || .5, c)}>{cap(c)}</button>)}
        </div>}
        {part && <div className="mix-place">
          <div className="places" role="group" aria-label={on.name + ' place'}>
            {[1, 0, -1].flatMap((y) => [-1, 0, 1].map((x) => {
              const lit = !!cell && Math.sign(shape.pan!) === x && Math.sign(shape.pitch!) === y;
              return <button key={`${x}${y}`} aria-pressed={lit} aria-label={`${['Low', 'Middle', 'High'][y + 1]}, ${['left', 'centre', 'right'][x + 1]}`}
                onClick={() => (lit ? freePart(part) : setPart(part, { pan: x * CELL, pitch: y * CELL }))} />;
            }))}
          </div>
          <div>
            <span className="place-says">{cell ? `${{ high: 'High and light', middle: 'The main tune', low: 'Low and long' }[cell.row]}, ${{ left: 'it leads', centre: 'with the song', right: 'it answers' }[cell.column]}` : 'Swims free. Tap a light to give it a place.'}</span>
            <Slide label={'Notes · ' + busyWord(shape.busy ?? 1)} name={on.name + ' activity'} min={BUSY_MIN} max={BUSY_MAX} step={.05} value={shape.busy ?? 1} onChange={(busy) => setPart(part, { busy })} />
          </div>
        </div>}
        {group === 'Whole song' && <div className="mix-tone">
          <Slide ends={['Clear', 'Warm']} name="Warmth" value={mix.warmth} onChange={(v) => setMixLevel('warmth', v)} />
          <Slide ends={['Sparse', 'Layered']} name="Complexity" value={mix.complexity} onChange={(v) => setMixLevel('complexity', v)} />
          {mode.tune && <Slide ends={[mode.tune.low, mode.tune.high]} name={mode.tune.low + ' to ' + mode.tune.high} value={st.tune[id] ?? 0} onChange={setTune} />}
          <Slide ends={['Always the same', 'Follows your day']} name="Adaptation" value={mix.adaptation} onChange={(v) => setMixLevel('adaptation', v)} />
        </div>}
      </section>
      <h3>Ready mixes</h3>
      <div className="mix-ready">
        {kept && <button className={isKept ? 'word on' : 'word'} onClick={() => { listen(); chooseMix(kept); setHush(kept.hush, kept.hushColor); }}>My mix</button>}
        {Object.keys(READY).map((name) => {
          const mine = readyMix(id, name), is = same(mine, current);
          return <button key={name} className={is ? 'word on' : 'word'} aria-pressed={is} onClick={() => { listen(); chooseMix(mine); }}>{name}</button>;
        })}
      </div>
    </Sheet>
  );
}

/** The animals that swim with you, and how to let one go. */
function Crew({ mates }: { mates: ReturnType<typeof useCrew> }) {
  return <section className="crew" aria-label="With you">
    <h3>With you</h3>
    {mates.length ? <ul>{mates.map((m) => <li key={m.slot}><b>{cap(m.name ?? 'A friend')}</b><i>{PLAYS[m.voice]}</i>
      {m.who !== undefined && <button type="button" className="word" aria-label={`Goodbye, ${m.name ?? 'friend'}, who ${PLAYS[m.voice]}`} onClick={() => goodbye(m)}>Goodbye</button>}</li>)}</ul>
      : <p className="hint">Touch an animal that swims by. It joins you and plays along.</p>}
  </section>;
}

const ALONE = .45;
const ABOUT: Record<string, string> = {
  recording: 'The recorded piece underneath everything.', rhythm: 'The low pulse and the beat.', volume: 'How loud Lull is.',
  music: 'The recording and the animals together.', animals: 'Every animal at once.', ambience: 'All the sea and weather.',
  bass: 'The low end of the whole song.', melody: 'The tunes the animals play.',
};
