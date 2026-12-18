import { useEffect, useRef, useState } from 'react';
import { MODES, modeById } from '../core/modes';
import { SESSIONS, sessionById } from '../core/sessions';
import { player } from '../audio/player';
import { boot, endSession, play, selectMode, setTune, startPrompt, toggle, useSession } from '../state/session';
import { settings, streak, toggleFavorite, useSettings, useStats } from '../state/store';
import { clock, condLabel, countdown, greeting, leadingLine, suggestedMode, tempLabel } from './format';
import { Back, Gear, Headphones, Heart, Pause, Play, Sensors, Sliders, Spark, Timer } from './icons';
import { EnergyCard } from './Energy';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Visual } from './Visual';

type SheetName = 'timer' | 'mix' | 'sensors' | 'settings' | { session: string } | null;

const GROUPS: { id: string; title: string }[] = [
  { id: 'music', title: 'Soundscapes' }, { id: 'nature', title: 'Nature' },
  { id: 'tones', title: 'Tones and noise' }, { id: 'artist', title: 'Original series' },
];
const SESSION_GROUPS: { id: string; title: string }[] = [
  { id: 'focus', title: 'Focus sessions' }, { id: 'rest', title: 'Rest and wake' }, { id: 'calm', title: 'Calm and care' },
];
const PROMPT_IDEAS = ['Calm rainy reading', 'Deep work for 2 hours', 'Power nap 20 min', 'Birds and a stream', 'Stormy night by the fire'];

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
        ? <Home onOpen={(id) => { selectMode(id); setScreen('player'); void play(id); }} onSheet={setSheet} onPlayer={() => setScreen('player')} />
        : <Player onBack={() => setScreen('home')} onSheet={setSheet} />}
      {sheet === 'timer' && <TimerSheet onClose={() => setSheet(null)} />}
      {sheet === 'mix' && <MixerSheet onClose={() => setSheet(null)} />}
      {sheet === 'sensors' && <SensorsSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} />}
      {sheet && typeof sheet === 'object' && (
        <SessionSheet id={sheet.session} onClose={() => setSheet(null)} onStarted={() => { setSheet(null); setScreen('player'); }} />
      )}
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
          <li>23 soundscapes and 16 timed sessions: focus, naps, sleep with a wake-up alarm, nature, binaural tones and more.</li>
          <li>Free. Everything runs on your device.</li>
        </ul>
        <button className="primary" onClick={() => settings.set({ onboarded: true })}>Start listening</button>
        <p className="hint center">Best with headphones.</p>
      </div>
    </div>
  );
}

function Home({ onOpen, onSheet, onPlayer }: { onOpen: (id: string) => void; onSheet: (s: SheetName) => void; onPlayer: () => void }) {
  const s = useSession();
  const st = useSettings();
  const stats = useStats();
  const now = useNow(30000);
  const [prompt, setPrompt] = useState('');
  const d = new Date(now);
  const hour = d.getHours() + d.getMinutes() / 60;
  const sug = modeById(suggestedMode(hour));
  const ctx = [clock(hour)];
  if (s.weather) ctx.push(`${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}`);
  if (s.sunset !== undefined && hour < s.sunset) ctx.push(`sunset ${clock(s.sunset)}`);
  const days = streak(stats.sessions);
  const go = (text: string) => { if (!text.trim()) return; void startPrompt(text); setPrompt(''); onPlayer(); };
  const openKey = (k: string) => {
    const [kind, id] = k.split(':');
    if (kind === 's') onSheet({ session: id }); else onOpen(id);
  };
  const keyName = (k: string) => { const [kind, id] = k.split(':'); return kind === 's' ? sessionById(id)?.name ?? id : modeById(id).name; };
  const keyColor = (k: string) => { const [kind, id] = k.split(':'); return modeById(kind === 's' ? sessionById(id)?.mode ?? id : id).palette; };
  const nowName = s.label ?? (s.sessionId ? sessionById(s.sessionId)?.name : null) ?? modeById(s.modeId).name;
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
        <button className="now-bar" onClick={onPlayer}>
          <span className="dot" style={{ background: modeById(s.modeId).palette[2] }} />
          <span className="now-name">Playing {nowName}</span>
          {s.sessionId && s.sessionPhase && <i className="now-prog" style={{ width: `${Math.round(s.sessionProgress * 100)}%` }} />}
          <span className="spacer" />
          <span onClick={(e) => { e.stopPropagation(); toggle(); }} className="mini"><Pause /></span>
        </button>
      )}

      <form className="prompt" onSubmit={(e) => { e.preventDefault(); go(prompt); }}>
        <Spark />
        <input value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Describe what you need" aria-label="Describe what you need" />
        <button type="submit" disabled={!prompt.trim()}>Go</button>
      </form>
      <div className="chips scroll">
        {PROMPT_IDEAS.map((t) => <button key={t} className="chip" onClick={() => go(t)}>{t}</button>)}
      </div>

      <EnergyCard hour={hour} sunrise={s.sunrise} />

      {st.favorites.length > 0 && <KeyRow title="Favorites" keys={st.favorites} name={keyName} color={keyColor} open={openKey} />}
      {st.recents.length > 0 && <KeyRow title="Recent" keys={st.recents} name={keyName} color={keyColor} open={openKey} />}

      {SESSION_GROUPS.map((g) => (
        <section key={g.id}>
          <h2 className="section">{g.title}</h2>
          <div className="srow">
            {SESSIONS.filter((x) => x.group === g.id).map((x) => {
              const m = modeById(x.mode);
              return (
                <button key={x.id} className="scard" onClick={() => onSheet({ session: x.id })} style={{ ['--a' as string]: m.palette[0], ['--b' as string]: m.palette[1], ['--c' as string]: m.palette[2] }}>
                  <span className="tile-orb" />
                  <span className="tile-name">{x.name}</span>
                  <span className="tile-tag">{x.tagline}</span>
                  <span className="scard-min">{x.intervals ? 'Intervals' : `${x.defaultMinutes} min`}{x.headphones ? ' · ' : ''}{x.headphones ? <Headphones /> : null}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {GROUPS.map((g) => (
        <section key={g.id}>
          <h2 className="section">{g.title}</h2>
          <div className="grid">
            {MODES.filter((m) => m.group === g.id).map((m) => (
              <button key={m.id} className="tile" onClick={() => onOpen(m.id)} style={{ ['--a' as string]: m.palette[0], ['--b' as string]: m.palette[1], ['--c' as string]: m.palette[2] }}>
                <span className="tile-orb" />
                {st.favorites.includes(`m:${m.id}`) && <span className="tile-fav"><Heart on /></span>}
                <span className="tile-name">{m.name}</span>
                <span className="tile-tag">{m.tagline}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {days > 0 && <p className="hint center">{days === 1 ? 'You listened today.' : `${days} days in a row.`}</p>}
    </main>
  );
}

function KeyRow({ title, keys, name, color, open }: { title: string; keys: string[]; name: (k: string) => string; color: (k: string) => string[]; open: (k: string) => void }) {
  return (
    <section>
      <h2 className="section small">{title}</h2>
      <div className="chips scroll">
        {keys.map((k) => (
          <button key={k} className="chip keychip" onClick={() => open(k)}>
            <span className="dot" style={{ background: color(k)[2] }} />{name(k)}
          </button>
        ))}
      </div>
    </section>
  );
}

function Player({ onBack, onSheet }: { onBack: () => void; onSheet: (s: SheetName) => void }) {
  const s = useSession();
  const st = useSettings();
  const now = useNow(1000);
  const mode = modeById(s.onBreak ? 'relax' : s.modeId);
  const base = modeById(s.modeId);
  const breathText = useBreathText(st.breathGuide && s.playing && mode.breathRate > 0);
  const sp = s.sessionId ? sessionById(s.sessionId) : undefined;
  const favKey = sp ? `s:${sp.id}` : `m:${base.id}`;
  const title = s.label ?? sp?.name ?? base.name;
  const sub = s.onBreak ? 'Break · breathe and look away from the screen' : sp && !s.label ? sp.tagline : s.label ? `${base.name} · ${base.tagline}` : base.tagline;
  const phaseLabel = s.sessionPhase === 'intro' ? 'Easing in' : s.sessionPhase === 'outro' ? (sp?.outroMode ? 'Bringing you back' : 'Easing out') : s.sessionPhase === 'body' ? 'In the flow' : '';
  const tune = st.tune[base.id] ?? 0;

  let timerLabel = '';
  if (s.playing && s.timerEndsAt) timerLabel = countdown(s.timerEndsAt - now);
  else if (s.playing && s.phaseEndsAt) timerLabel = `${s.onBreak ? 'Break' : 'Focus'} ${countdown(s.phaseEndsAt - now)}`;

  return (
    <main className="player">
      <Visual className="bg" palette={mode.palette} telemetry={getTelemetry} bright={s.params.brightness} density={s.params.density} orb={s.playing ? 1 : 0.55} />
      <header className="player-head">
        <button className="icon-btn" aria-label="Back" onClick={onBack}><Back /></button>
        <div className="player-title">
          <h1>{title}</h1>
          <p>{sub}</p>
        </div>
        <button className="icon-btn" aria-label={st.favorites.includes(favKey) ? 'Remove from favorites' : 'Add to favorites'} onClick={() => toggleFavorite(favKey)}>
          <Heart on={st.favorites.includes(favKey)} />
        </button>
      </header>

      <div className="player-center">
        {breathText ? <p className="breath">{breathText}</p> : null}
        {(base.headphones || sp?.headphones) && <p className="hp-note"><Headphones /> Best with headphones</p>}
      </div>

      {s.playing && sp && s.sessionPhase && !sp.intervals && (
        <div className="sess-bar">
          <div className="sess-track"><i style={{ width: `${Math.round(s.sessionProgress * 100)}%` }} /></div>
          <div className="sess-meta"><span>{phaseLabel}</span><button className="text-btn tight" onClick={endSession}>End session</button></div>
        </div>
      )}

      {base.tune && (
        <label className="slider tune">
          <span className="tune-ends"><em>{base.tune.low}</em><em>{base.tune.high}</em></span>
          <input type="range" min={0} max={1} step={0.01} value={tune} onChange={(e) => setTune(+e.target.value)} aria-label={`${base.tune.low} to ${base.tune.high}`} />
        </label>
      )}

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
