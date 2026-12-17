import { modeById, NOISE_COLORS } from '../core/modes';
import { LAYER_NAMES, type LayerName } from '../core/types';
import { heartRateSupported } from '../inputs/heart';
import {
  enableLocation, resetTrims, setNoise, setTimer, setTrim, setVolume, toggleHeart, toggleSteps, useSession,
} from '../state/session';
import { minutesByMode, settings, streak, useSettings, useStats } from '../state/store';
import { MODES } from '../core/modes';
import { Sheet } from './Sheet';
import { clock, condLabel, tempLabel } from './format';

const LAYER_LABEL: Record<LayerName, string> = {
  pad: 'Pads', bass: 'Bass', bells: 'Bells', pulse: 'Pulse', arp: 'Arpeggio', noise: 'Noise',
  rain: 'Rain', wind: 'Wind', waves: 'Waves', fire: 'Fire', vinyl: 'Vinyl',
};

export function TimerSheet({ onClose }: { onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const opts = [15, 30, 45, 60, 90, 120];
  return (
    <Sheet title="Timer" onClose={onClose}>
      <div className="chips">
        <button className={`chip ${s.timerKind === 'none' ? 'on' : ''}`} onClick={() => setTimer('none')}>No timer</button>
        {opts.map((m) => (
          <button key={m} className={`chip ${s.timerKind === 'fixed' && s.timerMinutes === m ? 'on' : ''}`} onClick={() => setTimer('fixed', m)}>
            {m < 60 ? `${m} min` : `${m / 60} h`}
          </button>
        ))}
      </div>
      <p className="hint">The sound fades out gently over 30 seconds when the timer ends.</p>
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
      <button className={`wide-btn ${s.timerKind === 'intervals' ? 'on' : ''}`} onClick={() => setTimer('intervals')}>
        {s.timerKind === 'intervals' ? 'Intervals on' : 'Use intervals'}
      </button>
    </Sheet>
  );
}

export function MixerSheet({ onClose }: { onClose: () => void }) {
  const s = useSession();
  const st = useSettings();
  const mode = modeById(s.modeId);
  const trims = st.trims[s.modeId] ?? {};
  const layers = LAYER_NAMES.filter((k) => mode.layers[k] > 0 || (k === 'rain' && mode.weatherTexture));
  const noiseOn = mode.layers.noise > 0;
  const current = st.noise[s.modeId] ?? mode.noiseColor;
  return (
    <Sheet title="Mix" onClose={onClose}>
      <label className="slider">
        <span>Volume</span>
        <input type="range" min={0} max={1} step={0.01} value={st.volume} onChange={(e) => setVolume(+e.target.value)} />
      </label>
      <div className="divider" />
      {layers.map((k) => (
        <label className="slider" key={k}>
          <span>{LAYER_LABEL[k]}</span>
          <input type="range" min={0} max={2} step={0.01} value={trims[k] ?? 1} onChange={(e) => setTrim(k, +e.target.value)} />
        </label>
      ))}
      {noiseOn && (
        <>
          <h3>Noise color</h3>
          <div className="chips">
            {NOISE_COLORS.map((c) => (
              <button key={c} className={`chip ${current === c ? 'on' : ''}`} onClick={() => setNoise(c)}>{c[0].toUpperCase() + c.slice(1)}</button>
            ))}
          </div>
        </>
      )}
      <button className="text-btn" onClick={resetTrims}>Reset mix</button>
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
      <div className="sensor">
        <div>
          <b>Heart rate</b>
          <span>{s.heartDevice ? `${s.heartDevice} · ${s.heartRate ?? '–'} bpm` : hrOk ? 'Connect a Bluetooth chest strap or watch that broadcasts heart rate.' : 'This browser can\u2019t use Bluetooth. The iPhone app reads it from Apple Health.'}</span>
        </div>
        <button className={`pill ${s.heartDevice ? 'on' : ''}`} disabled={!hrOk} onClick={() => void toggleHeart()}>{s.heartDevice ? 'On' : 'Connect'}</button>
      </div>
      <label className="slider">
        <span>Resting heart rate · {st.restingHeartRate}</span>
        <input type="range" min={40} max={90} step={1} value={st.restingHeartRate} onChange={(e) => settings.set({ restingHeartRate: +e.target.value })} />
      </label>
    </Sheet>
  );
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const st = useSettings();
  const stats = useStats();
  const week = minutesByMode(stats.sessions, Date.now() - 7 * 86400000);
  const total = Object.values(week).reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...Object.values(week));
  return (
    <Sheet title="You" onClose={onClose}>
      <div className="stats">
        <div><b>{streak(stats.sessions)}</b><span>day streak</span></div>
        <div><b>{Math.round(total)}</b><span>minutes this week</span></div>
        <div><b>{stats.sessions.length}</b><span>sessions</span></div>
      </div>
      <div className="bars">
        {MODES.filter((m) => week[m.id]).map((m) => (
          <div className="bar" key={m.id}>
            <span>{m.name}</span>
            <i style={{ width: `${(week[m.id] / max) * 100}%`, background: `linear-gradient(90deg, ${m.palette[1]}, ${m.palette[2]})` }} />
            <em>{Math.round(week[m.id])}m</em>
          </div>
        ))}
        {total === 0 && <p className="hint">Your listening this week will show here.</p>}
      </div>
      <div className="divider" />
      <label className="toggle">
        <span>Breathing guide in calm modes</span>
        <input type="checkbox" checked={st.breathGuide} onChange={(e) => settings.set({ breathGuide: e.target.checked })} />
      </label>
      <p className="hint">Lull makes every sound live on your device. Nothing is recorded and nothing is sent anywhere, apart from asking Open-Meteo for the weather when you turn that on.</p>
    </Sheet>
  );
}
