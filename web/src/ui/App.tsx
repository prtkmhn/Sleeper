import { useEffect, useState } from 'react';
import { player } from '../audio/player';
import { boot, getSession, play, selectMode } from '../state/session';
import { settings, useSettings } from '../state/store';
import { EnergyCard } from './Energy';
import { GardenScreen, type GardenSheet } from './Garden';
import { Output } from './Output';
import { Sheet } from './Sheet';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Favorites } from './picker/Favorites';
import { SoundPicker } from './picker/SoundPicker';
import { publicStage, stageFromSearch } from './sounds';
import { useDeliberateTaps } from './taps';
import { askTilt, tiltNeedsAsk, tiltSupported } from './tilt';

export const OPEN_SOUND_MOOD = 'lull:open-sound-mood';

export function openSoundMood(): void {
  window.dispatchEvent(new Event(OPEN_SOUND_MOOD));
}

type ShellSheet = 'library' | 'describe' | 'timer' | 'mix' | 'sensors' | 'settings' | 'favorites' | 'energy' | 'output';
type SheetName = GardenSheet | ShellSheet | { session: string } | null;

export function useNow(ms: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(interval);
  }, [ms]);
  return now;
}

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

  const { onboarded } = useSettings();
  const [sheet, setSheet] = useState<SheetName>(null);
  const [showFirstHint, setShowFirstHint] = useState(false);

  useEffect(() => {
    boot();
    const linked = stageFromSearch(window.location.search);
    if (linked && linked.id !== getSession().modeId) selectMode(linked.id);
  }, []);
  useEffect(() => {
    if (!onboarded) return;
    const openMood = () => {
      const input = document.getElementById('sound-mood');
      if (input instanceof HTMLInputElement) input.focus();
      else setSheet('describe');
    };
    window.addEventListener(OPEN_SOUND_MOOD, openMood);
    return () => window.removeEventListener(OPEN_SOUND_MOOD, openMood);
  }, [onboarded]);

  useEffect(() => {
    if (!showFirstHint) return;
    const dismiss = () => setShowFirstHint(false);
    const timeout = window.setTimeout(dismiss, 8000);
    window.addEventListener('pointerdown', dismiss, { capture: true, once: true });
    window.addEventListener('keydown', dismiss, { once: true });
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', dismiss);
    };
  }, [showFirstHint]);

  function close() { setSheet(null); }
  function openLibrary() { setSheet('library'); }

  function chooseSound(id: string) {
    if (!publicStage(id)) return;
    selectMode(id);
    if (!getSession().playing && !getSession().starting) void play(id);
    close();
  }

  if (!onboarded) return <Onboarding onStarted={() => setShowFirstHint(true)} />;
  return (
    <>
      <GardenScreen onSheet={setSheet} />
      {showFirstHint && !sheet && (
        <p className="picker-stage-hint" role="status">Hold an animal and move: its whole group follows you. Drag the water to look around.</p>
      )}
      {(sheet === 'library' || sheet === 'describe') && (
        <SoundPicker onClose={close} onChoose={chooseSound} onNavigate={setSheet} focusMood={sheet === 'describe'} />
      )}
      {sheet === 'favorites' && <Favorites onClose={close} onBack={openLibrary} onChoose={chooseSound} />}
      {sheet === 'energy' && <EnergySheet onClose={close} onBack={openLibrary} onChoose={chooseSound} />}
      {sheet === 'timer' && <TimerSheet onClose={close} />}
      {sheet === 'mix' && <MixerSheet onClose={close} />}
      {sheet === 'sensors' && <SensorsSheet onClose={close} />}
      {sheet === 'settings' && (
        <SettingsSheet onClose={close} onOutput={() => setSheet('output')} />
      )}
      {sheet === 'output' && <Output onClose={close} onBack={() => setSheet('settings')} />}
      {sheet && typeof sheet === 'object' && <SessionSheet id={sheet.session} onClose={close} onStarted={close} />}
    </>
  );
}

function EnergySheet({ onClose, onBack, onChoose }: { onClose: () => void; onBack: () => void; onChoose: (id: string) => void }) {
  const date = new Date(useNow(30000));
  return (
    <Sheet title="Energy" onClose={onClose} onBack={onBack} backLabel="Back to Sounds">
      <EnergyCard hour={date.getHours() + date.getMinutes() / 60} onChoose={onChoose} />
    </Sheet>
  );
}

function Onboarding({ onStarted }: { onStarted: () => void }) {
  const stage = stageFromSearch(window.location.search) ?? publicStage(getSession().modeId);
  function start() {
    player.prepareWater();
    void play(stage?.id ?? 'sleep');
    settings.set({ onboarded: true, gardenHints: true });
    onStarted();
  }
  return (
    <main className="picker-welcome">
      <div className="welcome-water" aria-hidden="true" />
      <div className="welcome-copy">
        <h1>Lull</h1>
        <p className="welcome-line">An ocean to listen to.</p>
        <button type="button" className="welcome-start" onClick={start}>Start listening</button>
        <p className="welcome-tip">Best with headphones</p>
      </div>
    </main>
  );
}
