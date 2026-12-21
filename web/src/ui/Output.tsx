import { useEffect, useState } from 'react';
import { player } from '../audio/player';
import { recoverAudio, useSession } from '../state/session';
import { useSettings } from '../state/store';
import { Sheet } from './Sheet';

export function Output({ onClose, onBack }: { onClose: () => void; onBack?: () => void }) {
  const s = useSession();
  const st = useSettings();
  const [outputs, setOutputs] = useState<MediaDeviceInfo[]>([]);
  const [error, setError] = useState('');
  const [level, setLevel] = useState(0);
  const [sink, setSink] = useState(player.output);
  useEffect(() => {
    const update = async () => {
      const devices = await navigator.mediaDevices?.enumerateDevices().catch(() => []);
      setOutputs(devices?.filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default') ?? []);
    };
    void update();
    navigator.mediaDevices?.addEventListener('devicechange', update);
    const timer = window.setInterval(() => {
      setLevel(player.state === 'running' && !player.stalled ? player.telemetry.level : 0);
      setSink(player.output);
    }, 200);
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', update);
      window.clearInterval(timer);
    };
  }, []);
  async function route(id: string) {
    setError('');
    try { await player.route(id); setSink(player.output); }
    catch { setError('Could not switch output. Check your system sound settings.'); }
  }
  const issue = s.audioError || (s.playing && (player.state !== 'running' || player.stalled));
  return (
    <Sheet title="Audio output" onClose={onClose} onBack={onBack} backLabel="Back to Settings">
      <p role="status" className="output-status">{s.starting ? 'Connecting…' : issue ? 'Audio interrupted' : !s.playing ? 'Paused' :
        !st.volume ? 'Volume is off' : level > 0.0001 ? 'Music is reaching the browser' : 'No signal yet'}</p>
      <meter aria-label="Signal level" min={0} max={1} value={Math.min(1, level * 6)} />
      <p className="hint">Volume {Math.round(st.volume * 100)}%</p>
      {player.canRoute && (outputs.length > 0 || sink) && (
        <select aria-label="Output device" value={sink} onChange={(e) => void route(e.target.value)}>
          <option value="">System default</option>
          {outputs.map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || 'Output ' + (i + 1)}</option>)}
        </select>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="wide-btn" disabled={s.starting} onClick={() => void recoverAudio()}>
        {s.playing ? 'Reconnect audio' : 'Start audio'}
      </button>
      <details className="output-diagnostics">
        <summary>Audio diagnostics</summary>
        <p className="hint">{player.state}{player.ready && (player.usingWorklet ? ' · AudioWorklet' : ' · Compatibility audio')}</p>
        <p className="hint">If the meter moves, check your tab volume and the speaker or headphones selected on your device.</p>
      </details>
    </Sheet>
  );
}
