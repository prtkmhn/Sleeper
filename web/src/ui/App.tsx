import { useEffect, useRef, useState } from 'react';
import { MODES, modeById } from '../core/modes';
import { player } from '../audio/player';
import { boot, play, selectMode, toggle, useSession } from '../state/session';
import { settings, streak, useSettings, useStats } from '../state/store';
import { clock, condLabel, countdown, greeting, leadingLine, suggestedMode, tempLabel } from './format';
import { Back, Gear, Pause, Play, Sensors, Sliders, Timer } from './icons';
import { MixerSheet, SensorsSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Visual } from './Visual';

type SheetName = 'timer' | 'mix' | 'sensors' | 'settings' | null;

function useNow(ms: number): number {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setN(Date.now()), ms); return () => window.clearInterval(i); }, [ms]);
  return n;
}

const getTelemetry = () => player.telemetry;

export function App() {
  const st = useSettings();
  const [screen, setScreen] = useState<'home' | 'player'>('home');
  const [sheet, setSheet] = useState<SheetName>(null);
  useEffect(() => { boot(); }, []);

  if (!st.onboarded) return <Onboarding />;
  return (
    <>
      {screen === 'home'
        ? <Home onOpen={(id) => { selectMode(id); setScreen('player'); void play(id); }} onSheet={setSheet} />
        : <Player onBack={() => setScreen('home')} onSheet={setSheet} />}
      {sheet === 'timer' && <TimerSheet onClose={() => setSheet(null)} />}
      {sheet === 'mix' && <MixerSheet onClose={() => setSheet(null)} />}
      {sheet === 'sensors' && <SensorsSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} />}
    </>
  );
}

function Onboarding() {
  const m = modeById('relax');
  return (
    <div className="onboard">
      <Visual className="bg" palette={m.palette} telemetry={getTelemetry} bright={0.5} density={0.4} orb={0.8} />
      <div className="onboard-inner">
        <h1 className="wordmark">Lull</h1>
        <p className="lede">Sound that adapts to you.</p>
        <ul className="points">
          <li>Made live, never on a loop, from the time of day, daylight and weather, and your steps and heart rate when you allow them.</li>
          <li>Focus, relax, sleep, move, and calm sounds like rain, fire and ocean.</li>
          <li>Free. Everything runs on your device.</li>
        </ul>
        <button className="primary" onClick={() => settings.set({ onboarded: true })}>Start listening</button>
        <p className="hint center">Best with headphones.</p>
      </div>
    </div>
  );
}

function Home({ onOpen, onSheet }: { onOpen: (id: string) => void; onSheet: (s: SheetName) => void }) {
  const s = useSession();
  const stats = useStats();
  const now = useNow(30000);
  const d = new Date(now);
  const hour = d.getHours() + d.getMinutes() / 60;
  const sug = modeById(suggestedMode(hour));
  const ctx = [clock(hour)];
  if (s.weather) ctx.push(`${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}`);
  if (s.sunset !== undefined && hour < s.sunset) ctx.push(`sunset ${clock(s.sunset)}`);
  const days = streak(stats.sessions);
  return (
    <main className="home">
      <header className="home-head">
        <div>
          <p className="eyebrow">{ctx.join(' · ')}</p>
          <h1>{greeting(d)}</h1>
        </div>
        <button className="icon-btn" aria-label="You and settings" onClick={() => onSheet('settings')}><Gear /></button>
      </header>

      <button className="hero" onClick={() => onOpen(sug.id)} style={{ ['--a' as string]: sug.palette[0], ['--b' as string]: sug.palette[1], ['--c' as string]: sug.palette[2] }}>
        <span className="hero-glow" />
        <span className="hero-text">
          <span className="eyebrow">Right now</span>
          <span className="hero-name">{sug.name}</span>
          <span className="hero-tag">{sug.tagline}</span>
        </span>
        <span className="hero-play"><Play /></span>
      </button>

      {s.playing && (
        <button className="now-bar" onClick={() => onOpen(s.modeId)}>
          <span className="dot" style={{ background: modeById(s.modeId).palette[2] }} />
          Playing {modeById(s.modeId).name}
          <span className="spacer" />
          <span onClick={(e) => { e.stopPropagation(); toggle(); }} className="mini"><Pause /></span>
        </button>
      )}

      <h2 className="section">Soundscapes</h2>
      <div className="grid">
        {MODES.map((m) => (
          <button key={m.id} className="tile" onClick={() => onOpen(m.id)} style={{ ['--a' as string]: m.palette[0], ['--b' as string]: m.palette[1], ['--c' as string]: m.palette[2] }}>
            <span className="tile-orb" />
            <span className="tile-name">{m.name}</span>
            <span className="tile-tag">{m.tagline}</span>
          </button>
        ))}
      </div>
      {days > 0 && <p className="hint center">{days === 1 ? 'You listened today.' : `${days} days in a row.`}</p>}
    </main>
  );
}

function Player({ onBack, onSheet }: { onBack: () => void; onSheet: (s: SheetName) => void }) {
  const s = useSession();
  const st = useSettings();
  const now = useNow(1000);
  const mode = modeById(s.onBreak ? 'relax' : s.modeId);
  const base = modeById(s.modeId);
  const breathText = useBreathText(st.breathGuide && s.playing && mode.breathRate > 0);

  let timerLabel = '';
  if (s.playing && s.timerEndsAt) timerLabel = countdown(s.timerEndsAt - now);
  else if (s.playing && s.phaseEndsAt) timerLabel = `${s.onBreak ? 'Break' : 'Focus'} ${countdown(s.phaseEndsAt - now)}`;

  return (
    <main className="player">
      <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={s.playing ? 1 : 0.55} />
      <header className="player-head">
        <button className="icon-btn" aria-label="Back" onClick={onBack}><Back /></button>
        <div className="player-title">
          <h1>{base.name}</h1>
          <p>{s.onBreak ? 'Break · breathe and look away from the screen' : base.tagline}</p>
        </div>
        <span style={{ width: 44 }} />
      </header>

      <div className="player-center">
        {breathText ? <p className="breath">{breathText}</p> : null}
      </div>

      <footer className="player-foot">
        <p className="leading">{s.playing ? leadingLine(s.params, s) : 'Paused'}</p>
        <div className="controls">
          <button className="ctl" aria-label="Timer" onClick={() => onSheet('timer')}>
            <Timer /><span>{timerLabel || (s.timerKind === 'intervals' ? 'Intervals' : s.timerKind === 'fixed' ? `${s.timerMinutes}m` : 'Timer')}</span>
          </button>
          <button className="play-btn" aria-label={s.playing ? 'Pause' : 'Play'} onClick={() => toggle()}>
            {s.playing ? <Pause /> : <Play />}
          </button>
          <button className="ctl" aria-label="Mix" onClick={() => onSheet('mix')}><Sliders /><span>Mix</span></button>
        </div>
        <button className="sense-btn" onClick={() => onSheet('sensors')}><Sensors /> What shapes the sound</button>
      </footer>
    </main>
  );
}

/** "Breathe in / out" following the engine's breathing swell. */
function useBreathText(on: boolean): string {
  const [txt, setTxt] = useState('');
  const prev = useRef(0);
  useEffect(() => {
    if (!on) { setTxt(''); return; }
    const i = window.setInterval(() => {
      const b = player.telemetry.breath;
      const d = b - prev.current;
      prev.current = b;
      if (Math.abs(d) > 0.004) setTxt(d > 0 ? 'Breathe in' : 'Breathe out');
    }, 150);
    return () => window.clearInterval(i);
  }, [on]);
  return txt;
}
