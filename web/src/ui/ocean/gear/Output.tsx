import { useEffect, useState } from 'react';
import { player } from '../../../audio/player';
import { HeadRow } from '../../../night/rows';
import { recoverAudio, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { Sheet } from '../kit';
import { Line, Lines, Main, Note } from '../parts';

/** Is there sound, how loud, and where does it come out. */
export function Output() {
  const s = useSession(), st = useSettings(), [found, setFound] = useState<MediaDeviceInfo[]>([]), [error, setError] = useState(''), [level, setLevel] = useState(0), [sink, setSink] = useState(player.output);
  useEffect(() => {
    const look = async () => { const all = await navigator.mediaDevices?.enumerateDevices().catch(() => []); setFound(all?.filter((d) => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default') ?? []); };
    void look(); navigator.mediaDevices?.addEventListener('devicechange', look);
    const t = window.setInterval(() => { setLevel(player.state === 'running' && !player.stalled ? player.telemetry.level : 0); setSink(player.output); }, 200);
    return () => { navigator.mediaDevices?.removeEventListener('devicechange', look); clearInterval(t); };
  }, []);
  const route = async (id: string) => { setError(''); try { await player.route(id); setSink(player.output); } catch { setError('It could not change. Look at the sound settings of this device.'); } };
  const broken = s.audioError || s.playing && (player.state !== 'running' || player.stalled);
  const now = s.starting ? 'It connects' : broken ? 'The sound was interrupted' : !s.playing ? 'Paused' : !st.volume ? 'The volume is off' : level > .0001 ? 'There is sound' : 'No sound yet';
  return <Sheet title="Sound output" door="calm" scroll><div className="week-page">
    <p className="time-line" role="status">{now}</p>
    <div className="meter" role="meter" aria-label="Signal level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, level * 6) * 100)}><i style={{ width: `${(Math.min(1, level * 6) * 100).toFixed(0)}%` }} /></div>
    <Note>Volume {Math.round(st.volume * 100)}%. If the line moves and you hear nothing, look at the volume of your device and at the speaker or the headphones.</Note>
    <Main onClick={() => void recoverAudio()}>{s.playing ? 'Connect again' : 'Start the sound'}</Main></div>
    {player.canRoute && (found.length > 0 || sink) && <><h3 className="group-word">Where it comes out</h3><Lines name="Output device"><Line on={!sink} onClick={() => void route('')}>As the device likes</Line>
      {found.map((d, i) => <Line key={d.deviceId} on={d.deviceId === sink} onClick={() => void route(d.deviceId)}>{d.label || 'Output ' + (i + 1)}</Line>)}</Lines></>}
    <Lines><HeadRow /></Lines>
    {error && <p className="quiet-note" role="alert">{error}</p>}
    <Note>{player.state}{player.ready && (player.usingWorklet ? ', AudioWorklet' : ', compatibility audio')}</Note>
  </Sheet>;
}
