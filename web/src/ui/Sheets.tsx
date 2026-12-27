import { dive, knowsOcean, look } from './ride/enter';
import { useState } from 'react';
import { modeById, NOISE_COLORS } from '../core/modes';
import { LAYER_NAMES, NATURE_LAYERS, type LayerName } from '../core/types';
import { sessionById } from '../core/sessions';
import { heartRateSupported } from '../inputs/heart';
import { onPhone } from '../state/phone';
import {
  enableLocation, endSession, setMixLevel, setOceanLevel, soundingModeId, resetTrims, setAlarm, setPart, setHush, setTimer, setTrim, setTune, setVolume, startSession,
  timerFadeMs, toggleHeart, toggleSteps, useSession,
} from '../state/session';
import { minutesByMode, settings, streak, toggleFavorite, useSettings, useStats, weekInsights } from '../state/store';
import { Breath, Headphones, Heart, Play, Sun } from './icons';
import { publicStage } from './sounds';
import { STAGE_IDS, stageFor } from '../core/stage';
import { Sheet, sink } from './Sheet';
import { MoonSky } from './water/Moon';
import { Slide } from './water/Slide';
import { BUSY_MAX, BUSY_MIN, VOICES, type Voice, busyWord } from '../core/voices';
import { animalName, fishFor } from './fish';
import { mixFor, mixLimit, type MixKey } from '../core/mix';
import { clock, condLabel, tempLabel } from './format';

export const LAYER_LABEL: Record<LayerName, string> = {
  pad: 'Chords', bass: 'Low notes', bells: 'Melody', pulse: 'Beat', arp: 'Ripples', noise: 'Hush noise',
  rain: 'Rain', wind: 'Wind', waves: 'Waves', fire: 'Fire', vinyl: 'Vinyl',
  birds: 'Birds', stream: 'Stream', thunder: 'Thunder', crickets: 'Forest night',
};

const fmtMin = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** Pick a length, then start. */
export function SessionSheet({ id, onClose, onBack, onStarted }: { id: string; onClose: () => void; onBack: () => void; onStarted: () => void }) {
  const sp = sessionById(id);
  const st = useSettings();
  const [mins, setMins] = useState(sp?.defaultMinutes ?? 30);
  if (!sp || sp.journey || !publicStage(sp.mode) || (sp.outroMode && !publicStage(sp.outroMode))) return null;
  const mode = modeById(sp.mode);
  const key = `s:${sp.id}`;
  return (
    <Sheet title={sp.name} onClose={onClose} onBack={onBack} backLabel="Back to Timer"
      main={{ label: 'Start', icon: <Play />, onClick: () => sink(() => { void startSession(sp.id, mins); onStarted(); }) }}
      right={{ label: st.favorites.includes(key) ? 'Saved' : 'Save', name: 'Favorite', pressed: st.favorites.includes(key), icon: <Heart on={st.favorites.includes(key)} />, onClick: () => toggleFavorite(key) }}>
      <p className="hint">{sp.tagline}. Plays {mode.name}{sp.outroMode ? `, then ${modeById(sp.outroMode).name} to finish` : ''}.</p>
      {sp.headphones && <p className="hint"><Headphones /> Use headphones: each ear hears something different.</p>}
      {sp.intervals ? (
        <p className="hint">Work {st.focusWork} min, break {st.focusBreak} min, repeating. Change the blocks in Timer.</p>
      ) : (
        <Slide label={`Length · ${fmtMin(mins)}`} min={sp.minMinutes} max={sp.maxMinutes} step={sp.maxMinutes > 60 ? 5 : 1} value={mins} onChange={setMins} />
      )}
    </Sheet>
  );
}

/** Guided sessions: a length, a soft start and a soft end around one of the sounds. */
const GUIDED: [string, string[]][] = [
  ['Focus', ['deepwork', 'quicktask', 'read', 'create', 'chores']],
  ['Rest', ['powernap', 'wakeup', 'babysleep']],
  ['Calm', ['meditate', 'anxiety', 'selfcare', 'brainmassage']],
];

const long = (m: number) => m < 60 ? `${m} minutes` : `${Math.floor(m / 60)} hour${m >= 120 ? 's' : ''}${m % 60 ? ' ' + m % 60 : ''}`;

export function TimerSheet({ onClose, onSession }: { onClose: () => void; onSession: (id: string) => void }) {
  const s = useSession();
  const st = useSettings();
  const [page, setPage] = useState<'alarm' | 'guided' | 'intervals' | null>(null);
  const a = st.alarm, fixed = s.timerKind === 'fixed', running = fixed && s.playing && s.timerEndsAt > 0;
  const left = running ? Math.max(1, Math.ceil((s.timerEndsAt - Date.now()) / 60000)) : s.timerMinutes;
  const seconds = (s.sessionId === 'journey' ? 30_000 : timerFadeMs(s.modeId, s.timerMinutes)) / 1000;
  const fade = seconds % 60 ? seconds + ' seconds' : long(seconds / 60).replace(/^1 minutes/, '1 minute');
  const end = new Date(s.timerEndsAt);
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  const heading = page === 'alarm' ? 'Wake-up alarm' : page === 'guided' ? 'Guided' : page === 'intervals' ? 'Focus intervals'
    : fixed ? long(left).replace(/^1 minutes/, '1 minute') : s.timerKind === 'intervals' ? 'Intervals' : 'No timer';
  const about = fixed ? (running ? `Ends at ${clock(end.getHours() + end.getMinutes() / 60).toLowerCase()}. ` : 'Starts when you press Play. ') + `The last ${fade.replace(/^1 /, '')} ${fade.startsWith('1 ') ? 'fades' : 'fade'} out.`
    : s.timerKind === 'intervals' ? `${st.focusWork} minutes of work, ${st.focusBreak} of rest, again and again.`
    : 'It plays until you stop it. Lift the moon to set a time.';
  return (
    <Sheet title="Timer" heading={heading} onClose={onClose}
      onBack={page ? () => setPage(null) : undefined} backLabel="Back to Timer"
      left={{ label: a.on ? clock(a.hour + a.minute / 60).toLowerCase() : 'Alarm', name: 'Wake-up alarm', icon: <Sun />, onClick: () => setPage('alarm') }}
      right={page === 'guided' ? undefined : { label: 'Guided', icon: <Breath />, onClick: () => setPage('guided') }}
      sky={<MoonSky minutes={fixed ? left : s.timerKind === 'intervals' ? st.focusWork : 0} text={heading} page={page} onChange={(m) => { if (m) setTimer('fixed', m); else setTimer('none'); }} />}>
      {!page && <>
        {st.easy && <div className="easy-times" role="group" aria-label="Stop after">
          {([[15, '15 min'], [30, '30 min'], [60, '1 hour'], [0, 'No timer']] as const).map(([m, name]) => {
            const on = m ? fixed && s.timerMinutes === m : s.timerKind === 'none';
            return <button key={m} type="button" className="easy-time" aria-pressed={on} onClick={() => { if (m) setTimer('fixed', m); else setTimer('none'); }}>{name}</button>;
          })}
        </div>}
        <p className="hint">{about}</p>
        {/* On the ride the sun always goes down with the timer. */}
        {st.look !== 'ride' && <label className="toggle"><span>The sea falls asleep with you</span>
          <input type="checkbox" aria-label="The sea falls asleep with you" checked={st.dive} onChange={(e) => settings.set({ dive: e.target.checked })} /></label>}
        <div className="chips">
          {s.timerKind !== 'none' && !st.easy && <button className="chip" onClick={() => setTimer('none')}>No timer</button>}
          <button className={`chip ${s.timerKind === 'intervals' ? 'on' : ''}`} onClick={() => setPage('intervals')}>Focus intervals</button>
          {sp && <button className="chip" onClick={() => { endSession(); onClose(); }}>End {sp.name}, keep playing</button>}
        </div>
      </>}
      {page === 'alarm' && <>
        <div className="alarm-row">
          <input className="time" type="time" aria-label="Alarm time" value={`${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`}
            onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) setAlarm({ ...a, hour: h, minute: m || 0 }); }} />
          <label className="toggle"><span className="picker-sr-only">Alarm</span>
            <input type="checkbox" checked={a.on} onChange={(e) => setAlarm({ ...a, on: e.target.checked })} />
          </label>
        </div>
        <p className="hint">{onPhone
          ? 'Lull starts wake-up music 20 minutes early while running. On iOS 26 or later, allow alarms for a backup at your set time, even if Lull closes. Stopping the music early cancels the backup for today.'
          : 'Wake-up music starts 20 minutes early. Keep the browser tab open.'}</p>
      </>}
      {page === 'guided' && GUIDED.map(([group, ids]) => (
        <div className="picker-guided" key={group}>
          <h3>{group}</h3>
          <div className="chips">
            {ids.map((id) => <button key={id} className={`chip ${s.sessionId === id ? 'on' : ''}`} onClick={() => onSession(id)}>{sessionById(id)?.name}</button>)}
          </div>
        </div>
      ))}
      {page === 'intervals' && <>
        <p className="hint">Work, then a short break with calmer sound. Three soft notes mark each change.</p>
        {([['Work', 'focusWork', [15, 20, 25, 30, 45, 50, 60, 90]], ['Break', 'focusBreak', [3, 5, 10, 15, 20]]] as const).map(([word, key, options]) => (
          <div className="picker-guided" key={key} role="group" aria-label={word + ', minutes'}>
            <h3>{word}, minutes</h3>
            <div className="chips">{options.map((m) => <button key={m} className={`chip ${st[key] === m ? 'on' : ''}`} aria-pressed={st[key] === m} onClick={() => settings.set({ [key]: m })}>{m}</button>)}</div>
          </div>
        ))}
        <button className={`wide-btn ${s.timerKind === 'intervals' ? 'on' : ''}`} aria-pressed={s.timerKind === 'intervals'} onClick={() => setTimer(s.timerKind === 'intervals' ? 'none' : 'intervals')}>
          {s.timerKind === 'intervals' ? 'Intervals are on' : 'Use intervals'}
        </button>
      </>}
    </Sheet>
  );
}

export function MixerSheet({ onClose, noiseFirst }: { noiseFirst?: boolean; onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const mode = modeById(soundingModeId());
  const stage = stageFor(mode.id);
  const mix = mixFor(mode.id, st);
  const trims = st.trims[mode.id] ?? {};
  const fader = (key: MixKey, label: string, hint?: string) => (
    <Slide key={key} label={label + (hint ? ' · ' + hint : '')} name={label}
      value={mix[key]} max={mixLimit(key)} percent onChange={(v) => setMixLevel(key, v)} />
  );
  const isNature = mode.id === 'nature';
  const layers = LAYER_NAMES.filter(k => s.params.layers[k] > 0);
  const parts = VOICES.filter((v: Voice) => stage ? stage.cast.some(c => c.part === v) : mode.layers[v] > 0);
  const nameOf = (part: Voice) => {
    const cast = stage?.cast.filter(c => c.part === part).map(c => animalName(c.species));
    const name = cast?.join(' & ') || fishFor(part) || LAYER_LABEL[part];
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const noise = (
    <>
      <Slide label="Noise · covers sound around you" value={st.hush} onChange={(v) => setHush(v)} />
      <div className="chips" role="group" aria-label="Noise color">
        {NOISE_COLORS.map((c) => (
          <button key={c} className={`chip ${st.hush > 0 && st.hushColor === c ? 'on' : ''}`} aria-pressed={st.hush > 0 && st.hushColor === c}
            onClick={() => setHush(st.hush || 0.5, c)}>{c[0].toUpperCase() + c.slice(1)}</button>
        ))}
      </div>
    </>
  );
  return (
    <Sheet title="Mix" onClose={onClose}>
      {noiseFirst && noise}
      <Slide label="Volume" value={st.volume} onChange={setVolume} percent />
      <h3>{stage?.name ?? mode.name}</h3>
      {stage ? <>
        {fader('music', 'Music', 'all instruments and recordings')}
        {fader('animals', 'Animals', 'live notes and solos')}
        {fader('ambience', 'Ambience', 'sea and weather')}
        <details className="mix-section">
          <summary>Melody, bass and rhythm</summary>
          {fader('melody', 'Melody', 'animal phrases')}
          {fader('bass', 'Bass', 'low notes')}
          {fader('rhythm', 'Rhythm', 'beat and pulse')}
          {fader('warmth', 'Warmth', 'clear to mellow')}
          {fader('complexity', 'Complexity', 'sparse to layered')}
          {mode.tune && <Slide ends={[mode.tune.low, mode.tune.high]} name={mode.tune.low + ' to ' + mode.tune.high}
            value={st.tune[mode.id] ?? 0} onChange={setTune} />}
        </details>
        <details className="mix-section">
          <summary>Sea and weather</summary>
          {fader('sea', 'Sea', 'waves and ocean life')}
          {fader('weather', 'Weather', 'rain and background')}
          {isNature && <h3>Nature elements</h3>}
          {(isNature ? NATURE_LAYERS : Object.keys(stage.ambience)).map(k => {
            const label = LAYER_LABEL[k as LayerName] || animalName(k);
            const initial = k in stage.ambience ? 1 : 0;
            return <Slide key={k} label={label.charAt(0).toUpperCase() + label.slice(1)} max={2} percent
              value={trims[k as LayerName] ?? initial} onChange={v => setTrim(k, v)} />;
          })}
        </details>
      </> : <>
        <Slide label="Sea · animal calls and bubbles" value={st.ocean} onChange={setOceanLevel} />
        <Slide label="Background · waves and weather" value={st.ambience} onChange={(v) => settings.set({ ambience: v }, true)} />
        {layers.map((k) => (
          <Slide key={k} label={`${LAYER_LABEL[k]}${fishFor(k) ? ' · ' + fishFor(k) : ''}`} min={0} max={2} step={0.01} value={trims[k] ?? 1} onChange={(v) => setTrim(k, v)} />
        ))}
        {(['sea', 'tone'] as const).map(k => (k === 'sea' ? st.ocean > 0 : mode.tone) && (
          <Slide key={k} label={`${k === 'sea' ? 'Sea sounds' : 'Steady tones'} · ${fishFor(k)}`} min={0} max={2} step={0.01} value={trims[k] ?? 1} onChange={(v) => setTrim(k, v)} />
        ))}
      </>}
      {fader('adaptation', 'Adaptation', mix.adaptation ? 'time, weather and body' : 'off')}
      <p className="hint">At zero the song follows its own score. Your mix stays in place at every setting.</p>
      {parts.length > 0 && <details className="mix-section">
        <summary>Individual players</summary>
        {parts.map((v) => {
          const ps = st.parts[mode.id]?.[v] ?? {}, pitch = ps.pitch ?? 0, busy = ps.busy ?? 1;
          const name = nameOf(v);
          return <div className="part-row" key={v}>
            {stage && <Slide label={name + ' · ' + LAYER_LABEL[v]} name={name} max={2} percent
              value={trims[v] ?? 1} onChange={level => setTrim(v, level)} />}
            {!stage && <span>{LAYER_LABEL[v]}</span>}
            <div className="chips" role="group" aria-label={name + ' pitch'}>
              {([[-1, 'Lower'], [0, 'Middle'], [1, 'Higher']] as [number, string][]).map(([p, w]) => (
                <button key={p} aria-pressed={Math.sign(pitch) === p} className={`chip ${Math.sign(pitch) === p ? 'on' : ''}`}
                  onClick={() => setPart(v, { pitch: p })}>{w}</button>
              ))}
            </div>
            {stage && <Slide ends={['Left', 'Right']} name={name + ' pan'} min={-1} max={1}
              value={ps.pan ?? 0} onChange={pan => setPart(v, { pitch, pan })} />}
            <Slide label={'How busy · ' + busyWord(busy)} name={name + ' activity'} min={BUSY_MIN} max={BUSY_MAX} step={0.05}
              value={busy} onChange={b => setPart(v, { busy: b })} />
          </div>;
        })}
      </details>}
      {!noiseFirst && <details className="mix-section"><summary>Noise colors</summary>{noise}</details>}
      <button className="text-btn" onClick={() => { resetTrims(); setHush(0); }}>Reset mix</button>
    </Sheet>
  );
}

export function SensorsSheet({ onClose }: { onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const hrOk = heartRateSupported();
  return (
    <Sheet title="What shapes the sound" heading={st.look === 'ride' ? 'Body and weather' : undefined} onClose={onClose} about="Lull can listen to your day. Turn on only what you like; it all plays without them.">
      <div className="sensor">
        <div>
          <b>Heart rate</b>
          <span>{s.heartDevice ? `${s.heartDevice} · ${s.heartRate ?? '–'} bpm` : onPhone ? 'Read from your Apple Watch through Health.' : hrOk ? 'Connect a Bluetooth chest strap or watch that broadcasts heart rate.' : 'This browser can\u2019t use Bluetooth. The iPhone app reads it from Apple Health.'}</span>
        </div>
        <button className={`pill ${s.heartDevice ? 'on' : ''}`} disabled={!hrOk} onClick={() => void toggleHeart()}>{s.heartDevice ? 'On' : 'Connect'}</button>
      </div>
      <Slide label={`Resting heart rate · ${st.restingHeartRate}`} min={40} max={90} step={1} value={st.restingHeartRate} onChange={(v) => settings.set({ restingHeartRate: v })} />
      <div className="sensor">
        <div><b>Time of day</b><span>{clock(new Date().getHours() + new Date().getMinutes() / 60)} · always on</span></div>
        <span className="pill on">On</span>
      </div>
      <div className="sensor">
        <div>
          <b>Daylight and weather</b>
          <span>
            {s.place
              ? `${s.sunrise !== undefined ? `Sunrise ${clock(s.sunrise)} · sunset ${clock(s.sunset!)}` : ''}${s.weather ? ` · ${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}` : ''}`
              : 'Uses your rough location. It never leaves this device except to ask for the weather.'}
          </span>
        </div>
        <button className={`pill ${st.useLocation && s.place ? 'on' : ''}`} onClick={() => void enableLocation()}>{st.useLocation && s.place ? 'On' : 'Turn on'}</button>
      </div>
      <div className="sensor">
        <div><b>Steps</b><span>{s.stepsOn ? (s.cadence > 0 ? `${Math.round(s.cadence)} steps per minute` : 'Listening, start walking') : 'Move mode keeps pace with your walk or run. Uses the phone\u2019s motion sensor.'}</span></div>
        <button className={`pill ${s.stepsOn ? 'on' : ''}`} onClick={() => void toggleSteps()}>{s.stepsOn ? 'On' : 'Turn on'}</button>
      </div>
    </Sheet>
  );
}

export function SettingsSheet({ onClose, onOutput }: { onClose: () => void; onOutput?: () => void }) {
  const st = useSettings();
  const stats = useStats();
  const sessions = stats.sessions.filter((entry) => publicStage(entry.mode));
  const week = minutesByMode(sessions, Date.now() - 7 * 86400000);
  const ins = weekInsights(sessions);
  const dayMax = Math.max(1, ...ins.days);
  const delta = ins.minutes - ins.lastWeekMinutes;
  const total = Object.values(week).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...Object.values(week));
  return (
    <Sheet title="Settings" onClose={onClose}>
      <h3>Where you are</h3>
      <div className="chips" role="group" aria-label="Where you are">
        {([['sea', 'In the sea'], ['ride', 'The ride · new']] as const).map(([where, name]) => <button key={where} type="button" className={`chip ${st.look === where ? 'on' : ''}`} aria-pressed={st.look === where} onClick={() => { if (st.look !== where) sink(() => { onClose(); look(where); }); }}>{name}</button>)}
        {knowsOcean() && <button type="button" className="chip" onClick={() => sink(() => { onClose(); dive('ocean'); })}>One ocean</button>}
      </div>
      <p className="hint">{st.look === 'ride' ? 'You ride through four places: above the clouds, over a reef, through a forest of kelp, and in the quiet deep. Every song has its own. The sea is one tap away.' : 'New: ride an animal above the clouds, over a reef, through a forest of kelp and in the quiet deep. You can come back here any time.'}</p>
      <h3>How Lull looks</h3>
      <div className="chips" role="group" aria-label="How Lull looks">
        {([[true, 'Simple'], [false, 'Classic']] as const).map(([on, name]) => <button key={name} type="button" className={`chip ${st.easy === on ? 'on' : ''}`} aria-pressed={st.easy === on} onClick={() => settings.set({ easy: on })}>{name}</button>)}
      </div>
      <p className="hint">{st.easy ? 'Big words, and the easy choices first. Everything else is further down each page.' : 'The look from before, with everything in sight.'}</p>
      {st.easy && <label className="toggle">
        <span>Show me new moves, one at a time</span>
        <input type="checkbox" checked={st.tips} onChange={(e) => settings.set({ tips: e.target.checked })} />
      </label>}
      <h3>Touching the sea</h3>
      <div className="chips" role="group" aria-label="Touching the sea">
        {([1, 2] as const).map((v) => <button key={v} type="button" className={`chip ${st.touch === v ? 'on' : ''}`} aria-pressed={st.touch === v} onClick={() => settings.set({ touch: v })}>Version {v}</button>)}
      </div>
      <p className="hint" role="status">{st.touch === 2 ? 'New: spread to go closer, pinch to see more. Animals follow your finger at once.' : 'As it always was. Version 2 is new: try it and switch back any time.'}</p>
      <div className="picker-settings-controls">
        <label className="toggle">
          <span>Breathing guide in calm modes</span>
          <input type="checkbox" checked={st.breathGuide} onChange={(e) => settings.set({ breathGuide: e.target.checked })} />
        </label>
        <button type="button" className="wide-btn" onClick={() => sink(() => { onClose(); window.dispatchEvent(new Event('lull-help')); })}>How to play</button>
        {onOutput && <button type="button" className="wide-btn" onClick={onOutput}>Audio output</button>}
      </div>
      {sessions.length > 0 ? <>
        <div className="stats">
          <div><b>{streak(sessions)}</b><span>day streak</span></div>
          <div><b>{Math.round(total)}</b><span>minutes this week</span></div>
          <div><b>{sessions.length}</b><span>sessions</span></div>
        </div>
        <h3>This week</h3>
        <div className="week">
          {ins.days.map((m, i) => (
            <div key={i} className="wcol"><i style={{ height: `${Math.max(3, (m / dayMax) * 64)}px` }} /><span>{ins.dayLabels[i]}</span></div>
          ))}
        </div>
        <ul className="insights">
          {ins.minutes > 0 && <li>{ins.lastWeekMinutes > 0 ? `${Math.abs(delta)} minutes ${delta >= 0 ? 'more' : 'less'} than last week.` : `${ins.minutes} minutes over ${ins.sessions} sessions.`}</li>}
          {ins.topMode && <li>Most played · {publicStage(ins.topMode)?.name}</li>}
          {ins.usualHour !== null && <li>You usually start around {clock(ins.usualHour)}.</li>}
          {ins.longest > 0 && <li>Longest stretch: {fmtMin(ins.longest)}.</li>}
        </ul>
        <div className="bars">
          {[...STAGE_IDS, 'ice', 'fire'].map((id) => stageFor(id)!).filter((m) => week[m.id]).map((m) => (
            <div className="bar" key={m.id}>
              <span>{m.name}</span>
              <i style={{ width: `${(week[m.id] / max) * 100}%`, background: `linear-gradient(90deg, ${m.look.palette[1]}, ${m.look.palette[2]})` }} />
              <em>{Math.round(week[m.id])}m</em>
            </div>
          ))}
          {total === 0 && <p className="hint">Your listening this week will show here.</p>}
        </div>
      </> : <p className="hint">Your listening history will appear here.</p>}
      <p className="picker-settings-credit">Some music is made with AI. Some is by HoliznaCC0 (public domain).</p>
      <p className="picker-settings-credit">Water rendering inspired by Maksymilian Dendura’s <a href="https://github.com/Noniv/abyssal-garden" target="_blank" rel="noreferrer">Abyssal Garden</a>.</p>
    </Sheet>
  );
}
