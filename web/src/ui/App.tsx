import { askTilt, tiltNeedsAsk, tiltSupported } from './tilt';
import { useEffect, useState } from 'react';
import { SoundPicker } from './picker/SoundPicker';
import { publicStage, stageFromSearch } from './sounds';
import { modeById } from '../core/modes';
import { player } from '../audio/player';
import { boot, getSession, play, selectMode } from '../state/session';
import { settings, useSettings } from '../state/store';
import { Spark } from './icons';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Visual } from './Visual';
import { GardenScreen, type GardenSheet } from './Garden';
import { useDeliberateTaps } from './taps';
import { Sheet } from './Sheet';

export const OPEN_SOUND_MOOD = 'lull:open-sound-mood';

export function openSoundMood(): void {
  window.dispatchEvent(new Event(OPEN_SOUND_MOOD));
}

type SheetName = GardenSheet | { session: string } | null;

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

  useEffect(() => {
    if (!st.onboarded) return;
    const openMood = () => setSheet('describe');
    window.addEventListener(OPEN_SOUND_MOOD, openMood);
    return () => window.removeEventListener(OPEN_SOUND_MOOD, openMood);
  }, [st.onboarded]);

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

function Onboarding() {
  const stage = stageFromSearch(window.location.search) ?? publicStage(getSession().modeId);
  function start() {
    player.prepareWater();
    void play(stage?.id ?? 'sleep');
    settings.set({ onboarded: true });
  }
  return (
    <main className="picker-welcome">
      <div className="welcome-water" aria-hidden="true" />
      <div className="welcome-copy">
        <h1>Lull</h1>
        <p className="welcome-line">An ocean to listen to.</p>
        <p className="welcome-gesture">Tap a player to hear its part. Sweep across the water to change sounds.</p>
        <button type="button" className="welcome-start" onClick={start}>Start listening</button>
        <p className="welcome-tip">Best with headphones</p>
      </div>
    </main>
  );
}