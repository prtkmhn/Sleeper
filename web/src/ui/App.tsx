import { askTilt, tiltNeedsAsk, tiltSupported } from './tilt';
import { useEffect, useState } from 'react';
import { modeById } from '../core/modes';
import { REALM_NAMES, WORLDS, modesInRealm } from '../core/garden';
import { SESSIONS, sessionById } from '../core/sessions';
import { player } from '../audio/player';
import { boot, play, rateNight, startPrompt, toggle, useSession } from '../state/session';
import { describeTaste } from '../core/taste';
import { settings, streak, useSettings, useStats } from '../state/store';
import { clock, condLabel, greeting, suggestedMode, tempLabel } from './format';
import { Headphones, Heart, Pause, Play, Spark } from './icons';
import { EnergyCard } from './Energy';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Visual } from './Visual';
import { GardenScreen, type GardenSheet } from './Garden';
import { smartPick } from '../core/smartpick';
import { daylightAt } from '../core/context';
import { reasonFor } from './sounds';
import { useDeliberateTaps } from './taps';
import { Sheet } from './Sheet';

type SheetName = GardenSheet | { session: string } | null;

const SESSION_GROUPS: { id: string; title: string }[] = [
  { id: 'focus', title: 'Focus sessions' }, { id: 'rest', title: 'Rest and wake' }, { id: 'calm', title: 'Calm and care' },
];
const PROMPT_IDEAS = ['Rain on a tin roof in Kyoto, 2am', 'Floating through a nebula', 'Cozy cabin, snow outside', 'Sunny café, a record playing', 'Deep work for 2 hours', 'Power nap 20 min'];

export function useNow(ms: number): number {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const i = window.setInterval(() => setN(Date.now()), ms); return () => window.clearInterval(i); }, [ms]);
  return n;
}

const getTelemetry = () => player.telemetry;

export function App() {
  useEffect(() => {
    if (!tiltSupported() || !tiltNeedsAsk() || !settings.get().tilt) return;
    const request = () => {
      void askTilt().then(result => {
        if (result !== 'error') window.removeEventListener('click', request, true);
        if (result === 'denied') settings.set({ tilt: false });
      });
    };
    window.addEventListener('click', request, true);
    return () => window.removeEventListener('click', request, true);
  }, []);
  useDeliberateTaps();
  const st = useSettings();
  const [sheet, setSheet] = useState<SheetName>(null);
  useEffect(() => { boot(); }, []);

  if (!st.onboarded) return <Onboarding />;
  return (
    <>
      <GardenScreen onSheet={setSheet} />
      {sheet === 'library' && <LibrarySheet onClose={() => setSheet(null)} onSheet={setSheet} />}
      {sheet === 'describe' && <DescribeSheet onClose={() => setSheet(null)} />}
      {sheet === 'timer' && <TimerSheet onClose={() => setSheet(null)} />}
      {sheet === 'mix' && <MixerSheet onClose={() => setSheet(null)} />}
      {sheet === 'sensors' && <SensorsSheet onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <SettingsSheet onClose={() => setSheet(null)} />}
      {sheet && typeof sheet === 'object' && (
        <SessionSheet id={sheet.session} onClose={() => setSheet(null)} onStarted={() => setSheet(null)} />
      )}
    </>
  );
}

function DescribeSheet({ onClose }: { onClose: () => void }) {
  const [prompt, setPrompt] = useState('');
  const go = (text: string) => { if (!text.trim()) return; void startPrompt(text); onClose(); };
  return (
    <Sheet title="Describe a mood" onClose={onClose}>
      <form className="prompt" onSubmit={(e) => { e.preventDefault(); go(prompt); }}>
        <Spark />
        <input autoFocus value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A place, a feeling, a moment" aria-label="Describe a place, a feeling or a moment" />
        <button type="submit" disabled={!prompt.trim()}>Go</button>
      </form>
      <div className="chips">
        {PROMPT_IDEAS.map((t) => <button key={t} className="chip" onClick={() => go(t)}>{t}</button>)}
      </div>
    </Sheet>
  );
}

function LibrarySheet({ onClose, onSheet }: { onClose: () => void; onSheet: (s: SheetName) => void }) {
  return (
    <Sheet title="Sounds" onClose={onClose}>
      <Home onOpen={(id) => { void play(id); onClose(); }} onSheet={onSheet} onPlayer={onClose} />
    </Sheet>
  );
}

function Onboarding() {
  const m = modeById('relax');
  return (
    <div className="onboard">
      <Visual className="bg" palette={m.palette} telemetry={getTelemetry} bright={0.5} density={0.4} orb={0.8} />
      <div className="onboard-inner">
        <h1 className="wordmark">Lull</h1>
        <p className="lede">A little room to listen.</p>
        <ul className="points">
          <li>Start with music made for this time of day. Choose another sound anytime.</li>
          <li>Tap an animal to hear its part. Drag to shape the sound.</li>
        </ul>
        <button className="primary" onClick={() => {
          const date = new Date(), hour = date.getHours() + date.getMinutes() / 60;
          player.prepareWater();
          void play(smartPick({ hour, daylight: daylightAt(hour) }).mode);
          settings.set({ onboarded: true });
        }}>Start listening</button>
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
  const d = new Date(now);
  const hour = d.getHours() + d.getMinutes() / 60;
  const sug = modeById(suggestedMode(hour));
  const ctx = [clock(hour)];
  if (s.weather) ctx.push(`${tempLabel(s.weather.temperatureC)} ${condLabel(s.weather.condition)}`);
  if (s.sunset !== undefined && hour < s.sunset) ctx.push(`sunset ${clock(s.sunset)}`);
  const days = streak(stats.sessions);
  const openKey = (k: string) => {
    const [kind, id] = k.split(':');
    if (kind === 's') onSheet({ session: id }); else onOpen(id);
  };
  const keyName = (k: string) => { const [kind, id] = k.split(':'); return kind === 's' ? sessionById(id)?.name ?? id : modeById(id).name; };
  const keyColor = (k: string) => { const [kind, id] = k.split(':'); return modeById(kind === 's' ? sessionById(id)?.mode ?? id : id).palette; };
  const nowName = s.label ?? (s.sessionId ? sessionById(s.sessionId)?.name : null) ?? modeById(s.modeId).name;
  return (
    <div className="home in-sheet">
      <p className="eyebrow">{greeting(d)} · {ctx.join(' · ')}</p>

      <button className="hero" onClick={() => onOpen(sug.id)} style={{ ['--a' as string]: sug.palette[0], ['--b' as string]: sug.palette[1], ['--c' as string]: sug.palette[2] }}>
        <span className="hero-glow" />
        <span className="hero-text">
          <span className="eyebrow">Right now</span>
          <span className="hero-name">{sug.name}</span>
          <span className="hero-tag">{reasonFor(sug.id)}</span>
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

      {st.lastSleep && now - st.lastSleep.at < 18 * 3600000 && hour >= 4 && hour < 14 && <MorningCard />}

      <EnergyCard hour={hour} sunrise={s.sunrise} />

      {st.favorites.length > 0 && <KeyRow title="Favorites" keys={st.favorites} name={keyName} color={keyColor} open={openKey} />}
      {st.recents.length > 0 && <KeyRow title="Recent" keys={st.recents} name={keyName} color={keyColor} open={openKey} />}

      {WORLDS.map((w) => (
        <section key={w} className="world-group">
          <h2 className="section world-label">{REALM_NAMES[w]}</h2>
          <div className="grid">
            {modesInRealm(w).map((id) => {
              const m = modeById(id);
              return (
                <button key={id} className={`tile ${s.modeId === id && !s.sessionId ? 'on' : ''}`} onClick={() => onOpen(id)} style={{ ['--a' as string]: m.palette[0], ['--b' as string]: m.palette[1], ['--c' as string]: m.palette[2] }}>
                  <span className="tile-orb" />
                  {st.favorites.includes(`m:${id}`) && <span className="tile-fav"><Heart on /></span>}
                  <span className="tile-name">{m.name}</span>
                  <span className="tile-tag">{reasonFor(id)}</span>
                </button>
              );
            })}
            {w === 'coral' && (
              <button className="tile" onClick={() => onSheet({ session: 'journey' })}>
                <span className="tile-orb" />
                <span className="tile-name">Journey of Life</span>
                <span className="tile-tag">Rise through seven eras of the sea</span>
              </button>
            )}
          </div>
        </section>
      ))}

      <h2 className="section">Timed sessions</h2>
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

      {days > 0 && <p className="hint center">{days === 1 ? 'You listened today.' : `${days} days in a row.`}</p>}
    </div>
  );
}

/** The morning: one tap teaches tonight's music. */
function MorningCard() {
  const st = useSettings();
  const words = st.taste ? describeTaste(st.taste) : [];
  return (
    <div className="energy morning">
      <span className="eyebrow">Good morning</span>
      <p className="morning-q">How did you sleep?</p>
      <div className="morning-row">
        <button onClick={() => rateNight(-1)}>Rough</button>
        <button onClick={() => rateNight(0)}>Okay</button>
        <button onClick={() => rateNight(1)}>Rested</button>
      </div>
      <p className="energy-line">{words.length ? `Your nights are leaning ${words.join(', ')}.` : 'Each answer shapes tonight\'s music for you.'}</p>
    </div>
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
