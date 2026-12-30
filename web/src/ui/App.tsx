import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { player } from '../audio/player';
import { boot, getSession, openWith, resumeOcean, play, selectMode, soundingModeId, startAuto, startPrompt } from '../state/session';
import { settings, useSettings } from '../state/store';
import { EnergyCard } from './Energy';
import { GardenScreen, type GardenSheet } from './Garden';
import { Output } from './Output';
import { Sheet } from './Sheet';
import { MixerSheet, SensorsSheet, SessionSheet, SettingsSheet, TimerSheet } from './Sheets';
import { Mixer } from './mixer/Mixer';
import { Favorites } from './picker/Favorites';
import { ListeningLibrary } from './picker/ListeningLibrary';
import { SoundPicker } from './picker/SoundPicker';
import { stageFor } from '../core/stage';
import { publicStage, stageFromSearch } from './sounds';
import { useDeliberateTaps } from './taps';
import { Night } from '../night/Night';
import { Start } from './water/Start';
import { askTilt, tiltNeedsAsk, tiltSupported } from './tilt';

const FeedbackSheet = lazy(() => import('./Feedback').then((m) => ({ default: m.FeedbackSheet })));
const MusicPage = lazy(() => import('./music/MusicPage').then((m) => ({ default: m.MusicPage })));

export const OPEN_SOUND_MOOD = 'lull:open-sound-mood';

export function openSoundMood(): void {
  window.dispatchEvent(new Event(OPEN_SOUND_MOOD));
}

type ShellSheet = 'library' | 'describe' | 'timer' | 'mix' | 'sensors' | 'settings' | 'favorites' | 'energy' | 'output' | 'listen';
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

  const { onboarded, easy } = useSettings();
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-easy', easy); }, [easy]);
  const [sheet, setSheet] = useState<SheetName>(null);

  useEffect(() => {
    boot();
    const linked = stageFromSearch(window.location.search);
    const { look, whole } = settings.get();
    if (look === 'ride' && whole) {
      if (!getSession().playing && !getSession().starting && !getSession().sessionId) resumeOcean(linked?.id, new URLSearchParams(window.location.search).get('song'));
      // Consume an entry link once so reloading after a trip restores that trip.
      if (linked) {
        const url = new URL(location.href);
        url.searchParams.delete('mode'); url.searchParams.delete('song');
        history.replaceState(history.state, '', url);
      }
    } else if (linked && linked.id !== getSession().modeId) openWith(linked.id);
    if (look === 'ride' && whole) {
      window.dispatchEvent(new CustomEvent('lull-water', { detail: settings.get().oceanWorld ?? getSession().modeId }));
      player.primeOcean();
    }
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

  function close() { setSheet(null); }
  function openLibrary() { setSheet('library'); }

  function chooseSound(id: string) {
    if (!publicStage(id)) return;
    selectMode(id);
    if (!getSession().playing && !getSession().starting) void play(id);
    close();
  }

  // The sea is already there behind the first screen, so pressing Start only lets the words go.
  const asleep = onboarded ? {} : { inert: '' };
  return (
    <>
      <div {...asleep}><GardenScreen onSheet={setSheet} /></div>
      {!onboarded && <Onboarding />}
      <Night />
      {(sheet === 'library' || sheet === 'describe') && (
        <SoundPicker onClose={close} onChoose={chooseSound} onNavigate={setSheet} focusMood={sheet === 'describe'}
          onAuto={() => { startAuto(); close(); }} onAsk={(words) => { void startPrompt(words); close(); }} />
      )}
      {sheet === 'favorites' && <Favorites onClose={close} onBack={openLibrary} onChoose={chooseSound} />}
      {sheet === 'listen' && <ListeningLibrary onClose={close} onBack={openLibrary} />}
      {sheet === 'energy' && <EnergySheet onClose={close} onBack={openLibrary} onChoose={chooseSound} />}
      {sheet === 'timer' && <TimerSheet onClose={close} onSession={(session) => setSheet({ session })} />}
      {(sheet === 'mix' || sheet === 'noise') && (stageFor(soundingModeId())
        ? <Mixer noiseFirst={sheet === 'noise'} onClose={close} /> : <MixerSheet noiseFirst={sheet === 'noise'} onClose={close} />)}
      {sheet === 'music' && <Suspense fallback={null}><MusicPage onClose={close} /></Suspense>}
      {sheet === 'feel' && <Suspense fallback={null}><FeedbackSheet song={soundingModeId()} onClose={close} /></Suspense>}
      {sheet === 'sensors' && <SensorsSheet onClose={close} />}
      {sheet === 'settings' && (
        <SettingsSheet onClose={close} onOutput={() => setSheet('output')} />
      )}
      {sheet === 'output' && <Output onClose={close} onBack={() => setSheet('settings')} />}
      {sheet && typeof sheet === 'object' && <SessionSheet id={sheet.session} onClose={close} onBack={() => setSheet('timer')} onStarted={close} />}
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

function Onboarding() {
  const stage = stageFromSearch(window.location.search) ?? publicStage(getSession().modeId);
  return <Start
    onStart={() => { player.prepareWater(); void play(stage?.id ?? 'sleep'); }}
    onDone={() => settings.set({ onboarded: true, gardenHints: true })} />;
}
