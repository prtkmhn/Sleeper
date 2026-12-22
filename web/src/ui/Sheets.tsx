import { useState } from 'react';
import { modeById, NOISE_COLORS } from '../core/modes';
import { LAYER_NAMES, NATURE_LAYERS, type LayerName } from '../core/types';
import { sessionById } from '../core/sessions';
import { heartRateSupported } from '../inputs/heart';
import { onPhone } from '../state/phone';
import {
  enableLocation, endSession, setOceanLevel, soundingModeId, resetTrims, setAlarm, setPart, setNatureLevel, setHush, setTimer, setTrim, setTune, setVolume, startSession,
  SLEEPY, timerFadeMs, toggleHeart, toggleSteps, useSession,
} from '../state/session';
import { minutesByMode, settings, streak, toggleFavorite, useSettings, useStats, weekInsights } from '../state/store';
import { Headphones, Heart } from './icons';
import { publicStage } from './sounds';
import { STAGES, STAGE_IDS } from '../core/stage';
import { Sheet } from './Sheet';
import { BUSY_MAX, BUSY_MIN, VOICES, type Voice, busyWord } from '../core/voices';
import { fishFor } from './fish';
import { clock, condLabel, tempLabel } from './format';

export const LAYER_LABEL: Record<LayerName, string> = {
  pad: 'Chords', bass: 'Low notes', bells: 'Melody', pulse: 'Beat', arp: 'Ripples', noise: 'Hush noise',
  rain: 'Rain', wind: 'Wind', waves: 'Waves', fire: 'Fire', vinyl: 'Vinyl',
  birds: 'Birds', stream: 'Stream', thunder: 'Thunder', crickets: 'Forest night',
};

const fmtMin = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** Pick a length, then start. */
export function SessionSheet({ id, onClose, onStarted }: { id: string; onClose: () => void; onStarted: () => void }) {
  const sp = sessionById(id);
  const st = useSettings();
  const [mins, setMins] = useState(sp?.defaultMinutes ?? 30);
  if (!sp || sp.journey || !publicStage(sp.mode) || (sp.outroMode && !publicStage(sp.outroMode))) return null;
  const mode = modeById(sp.mode);
  const key = `s:${sp.id}`;
  return (
    <Sheet title={sp.name} onClose={onClose}>
      <p className="hint">{sp.tagline}. Plays {mode.name}{sp.outroMode ? `, then ${modeById(sp.outroMode).name} to finish` : ''}.</p>
      {sp.headphones && <p className="hint"><Headphones /> Use headphones: each ear hears something different.</p>}
      {sp.intervals ? (
        <p className="hint">Work {st.focusWork} min, break {st.focusBreak} min, repeating. Change the blocks in Timer.</p>
      ) : (
        <label className="slider">
          <span>Length · {fmtMin(mins)}</span>
          <input type="range" min={sp.minMinutes} max={sp.maxMinutes} step={sp.maxMinutes > 60 ? 5 : 1} value={mins} onChange={(e) => setMins(+e.target.value)} />
        </label>
      )}
      <div className="row">
        <button className="primary" onClick={() => { void startSession(sp.id, mins); onStarted(); }}>Start</button>
        <button className="icon-btn" aria-label="Favorite" onClick={() => toggleFavorite(key)}><Heart on={st.favorites.includes(key)} /></button>
      </div>
    </Sheet>
  );
}

/** Guided sessions: a length, a soft start and a soft end around one of the sounds. */
const GUIDED: [string, string[]][] = [
  ['Focus', ['deepwork', 'quicktask', 'read', 'create', 'chores']],
  ['Rest', ['powernap', 'wakeup', 'babysleep']],
  ['Calm', ['meditate', 'anxiety', 'selfcare', 'brainmassage']],
];

export function TimerSheet({ onClose, onSession }: { onClose: () => void; onSession: (id: string) => void }) {
  const s = useSession();
  const st = useSettings();
  const opts = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
  const custom = s.timerKind === 'fixed' ? s.timerMinutes : 30;
  const a = st.alarm;
  const seconds = (s.sessionId === 'journey' ? 30_000 : timerFadeMs(s.modeId, custom)) / 1000;
  const fade = seconds % 60 ? seconds + ' seconds' : fmtMin(seconds / 60);
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  return (
    <Sheet title="Timer" onClose={onClose}>
      <div className="chips picker-timer-presets">
        <button className={`chip ${s.timerKind === 'none' ? 'on' : ''}`} onClick={() => setTimer('none')}>No timer</button>
        {opts.map((m) => (
          <button key={m} className={`chip ${s.timerKind === 'fixed' && s.timerMinutes === m ? 'on' : ''}`} aria-pressed={s.timerKind === 'fixed' && s.timerMinutes === m} onClick={() => setTimer('fixed', m)}>
            {fmtMin(m)}
          </button>
        ))}
      </div>
      <div className="divider" />
      <h3>Wake-up alarm</h3>
      <div className="row alarm-row">
        <label className="toggle grow"><span>Alarm</span>
          <input type="checkbox" checked={a.on} onChange={(e) => setAlarm({ ...a, on: e.target.checked })} />
        </label>
        <input className="time" type="time" aria-label="Alarm time" value={`${String(a.hour).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}`}
          onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) setAlarm({ ...a, hour: h, minute: m || 0 }); }} />
      </div>
      <p className="hint">{onPhone
        ? 'Lull starts wake-up music 20 minutes early while running. On iOS 26 or later, allow alarms for a backup at your set time, even if Lull closes. Stopping the music early cancels the backup for today.'
        : 'Wake-up music starts 20 minutes early. Keep the browser tab open.'}</p>
      <div className="divider" />
      <label className="slider">
        <span>Custom · {fmtMin(custom)}</span>
        <input type="range" min={5} max={240} step={5} value={custom} onChange={(e) => setTimer('fixed', +e.target.value)} />
      </label>
      <p className="hint">{s.timerKind === 'fixed'
        ? <>When the timer ends, the sound fades over {fade}.</>
        : <>Fixed timers fade for up to {SLEEPY.has(s.modeId) ? '5 minutes' : '60 seconds'}, at most a third of the timer.</>}</p>
      {sp && <button className="wide-btn" onClick={() => { endSession(); onClose(); }}>End {sp.name} session, keep playing</button>}
      <div className="divider" />
      <h3>Guided</h3>
      {GUIDED.map(([group, ids]) => (
        <div className="picker-guided" key={group}>
          <span>{group}</span>
          <div className="chips">
            {ids.map((id) => <button key={id} className={`chip ${s.sessionId === id ? 'on' : ''}`} onClick={() => onSession(id)}>{sessionById(id)?.name}</button>)}
          </div>
        </div>
      ))}
      <div className="divider" />
      <h3>Focus intervals</h3>
      <p className="hint">Work, then a short break with calmer sound. A soft chime marks each change.</p>
      <div className="row">
        <label>Work
          <select value={st.focusWork} onChange={(e) => settings.set({ focusWork: +e.target.value })}>
            {[15, 20, 25, 30, 45, 50, 60, 90].map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
        <label>Break
          <select value={st.focusBreak} onChange={(e) => settings.set({ focusBreak: +e.target.value })}>
            {[3, 5, 10, 15, 20].map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </div>
      <button className={`wide-btn ${s.timerKind === 'intervals' ? 'on' : ''}`} aria-pressed={s.timerKind === 'intervals'} onClick={() => setTimer('intervals')}>
        {s.timerKind === 'intervals' ? 'Intervals on' : 'Use intervals'}
      </button>
    </Sheet>
  );
}

export function MixerSheet({ onClose, noiseFirst }: { noiseFirst?: boolean; onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const mode = modeById(soundingModeId());
  const trims = st.trims[s.modeId] ?? {};
  const isNature = mode.id === 'nature';
  const layers = LAYER_NAMES.filter((k) => !(isNature && NATURE_LAYERS.includes(k)) && s.params.layers[k] > 0);
  const parts = VOICES.filter((v: Voice) => mode.layers[v] > 0);
  const noise = (
    <>
      <label className="slider">
        <span>Noise · covers sound around you</span>
        <input type="range" min={0} max={1} step={0.01} value={st.hush} onChange={(e) => setHush(+e.target.value)} />
      </label>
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
      <label className="slider">
        <span>Volume</span>
        <input type="range" min={0} max={1} step={0.01} value={st.volume} onChange={(e) => setVolume(+e.target.value)} />
      </label>
      <label className="slider">
        <span>Sea · animal calls and bubbles</span>
        <input type="range" min={0} max={1} step={0.01} value={st.ocean} onChange={(e) => setOceanLevel(+e.target.value)} />
      </label>
      <label className="slider">
        <span>Background · waves and weather</span>
        <input type="range" min={0} max={1} step={0.01} value={st.ambience} onChange={(e) => settings.set({ ambience: +e.target.value })} />
      </label>
      {!noiseFirst && noise}
      {mode.tune && (
        <label className="slider tune">
          <span className="tune-ends"><em>{mode.tune.low}</em><em>{mode.tune.high}</em></span>
          <input type="range" min={0} max={1} step={0.01} value={st.tune[mode.id] ?? 0} onChange={(e) => setTune(+e.target.value)} aria-label={`${mode.tune.low} to ${mode.tune.high}`} />
        </label>
      )}
      <div className="divider" />
      {isNature && (
        <>
          <h3>Nature elements</h3>
          {NATURE_LAYERS.map((k) => (
            <label className="slider" key={k}>
              <span>{LAYER_LABEL[k]}</span>
              <input type="range" min={0} max={1} step={0.01} value={Math.min(1, (st.nature[k] ?? mode.layers[k]) * (trims[k] ?? 1))} onChange={(e) => setNatureLevel(k, +e.target.value)} />
            </label>
          ))}
          <h3>Music</h3>
        </>
      )}
      {layers.map((k) => (
        <label className="slider" key={k}>
          <span>{LAYER_LABEL[k]}{fishFor(k) ? ' · ' + fishFor(k) : ''}</span>
          <input type="range" min={0} max={2} step={0.01} value={trims[k] ?? 1} onChange={(e) => setTrim(k, +e.target.value)} />
        </label>
      ))}
      {(['sea', 'tone'] as const).map(k => (k === 'sea' ? st.ocean > 0 : mode.tone) && (
        <label className="slider" key={k}>
          <span>{k === 'sea' ? 'Sea sounds' : 'Steady tones'} · {fishFor(k)}</span>
          <input type="range" min={0} max={2} step={0.01} value={trims[k] ?? 1} onChange={(e) => setTrim(k, +e.target.value)} />
        </label>
      ))}
      {parts.length > 0 && (
        <>
          <h3>How each part plays</h3>
          {parts.map((v) => {
            const ps = st.parts[s.modeId]?.[v] ?? {}, pitch = ps.pitch ?? 0, busy = ps.busy ?? 1;
            return (
              <div className="part-row" key={v}>
                <span>{LAYER_LABEL[v]}</span>
                <div className="chips">
                  {([[-1, 'Lower'], [0, 'Middle'], [1, 'Higher']] as [number, string][]).map(([p, w]) => (
                    <button key={p} className={`chip ${Math.sign(pitch) === p ? 'on' : ''}`} onClick={() => setPart(v, { pitch: p })}>{w}</button>
                  ))}
                </div>
                <label className="slider">
                  <span>{busyWord(busy)}</span>
                  <input type="range" min={BUSY_MIN} max={BUSY_MAX} step={0.05} value={busy} aria-label={`${LAYER_LABEL[v]}: calmer to busier`} onChange={(e) => setPart(v, { busy: +e.target.value })} />
                </label>
              </div>
            );
          })}
        </>
      )}
      <button className="text-btn" onClick={() => { resetTrims(); setHush(0); settings.set({ ocean: 0.5, ambience: 0.25 }); }}>Reset mix</button>
    </Sheet>
  );
}

export function SensorsSheet({ onClose }: { onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const hrOk = heartRateSupported();
  return (
    <Sheet title="What shapes the sound" onClose={onClose}>
      <div className="sensor">
        <div>
          <b>Heart rate</b>
          <span>{s.heartDevice ? `${s.heartDevice} · ${s.heartRate ?? '–'} bpm` : onPhone ? 'Read from your Apple Watch through Health.' : hrOk ? 'Connect a Bluetooth chest strap or watch that broadcasts heart rate.' : 'This browser can\u2019t use Bluetooth. The iPhone app reads it from Apple Health.'}</span>
        </div>
        <button className={`pill ${s.heartDevice ? 'on' : ''}`} disabled={!hrOk} onClick={() => void toggleHeart()}>{s.heartDevice ? 'On' : 'Connect'}</button>
      </div>
      <label className="slider">
        <span>Resting heart rate · {st.restingHeartRate}</span>
        <input type="range" min={40} max={90} step={1} value={st.restingHeartRate} onChange={(e) => settings.set({ restingHeartRate: +e.target.value })} />
      </label>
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
      <div className="picker-settings-controls">
        <label className="toggle">
          <span>Breathing guide in calm modes</span>
          <input type="checkbox" checked={st.breathGuide} onChange={(e) => settings.set({ breathGuide: e.target.checked })} />
        </label>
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
          {STAGE_IDS.map((id) => STAGES[id]).filter((m) => week[m.id]).map((m) => (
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
