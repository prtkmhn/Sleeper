import { askTilt, tiltNeedsAsk, tiltSupported } from './tilt';
import { useEffect, useState } from 'react';
import { SoundPicker } from './picker/SoundPicker';
import { publicStage, stageFromSearch } from './sounds';
import { modeById } from '../core/modes';
import { player } from '../audio/player';
import { boot, getSession, play, selectMode, startPrompt } from '../state/session';
import { settings, useSettings } from '../state/store';
import { Spark } from './icons';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Visual } from './Visual';
import { GardenScreen, type GardenSheet } from './Garden';
import { useDeliberateTaps } from './taps';
import { Sheet } from './Sheet';

type SheetName = GardenSheet | { session: string } | null;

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
  useEffect(() => {
    boot();
    const linked = stageFromSearch(window.location.search);
    if (linked && linked.id !== getSession().modeId) selectMode(linked.id);
  }, []);

  function chooseSound(id: string) {
    if (!publicStage(id)) return;
    selectMode(id);
    if (!getSession().playing && !getSession().starting) void play(id);
    setSheet(null);
  }

  if (!st.onboarded) return <Onboarding />;
  return (
    <>
      <GardenScreen onSheet={setSheet} />
      {sheet === 'library' && <SoundPicker onClose={() => setSheet(null)} onChoose={chooseSound} />}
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
          player.prepareWater();
          void play((stageFromSearch(window.location.search) ?? publicStage(getSession().modeId))?.id ?? 'sleep');
          settings.set({ onboarded: true });
        }}>Start listening</button>
        <p className="hint center">Best with headphones.</p>
      </div>
    </div>
  );
}
