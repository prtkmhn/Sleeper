import { useSession } from '../state/session';
import { smartPick } from '../core/smartpick';
import { publicStage } from './sounds';
import { energyAt, energyTrend } from '../core/sessions';
import { clock } from './format';

/** The day's energy curve with a dot for now, and whether it's rising or falling. */
export function EnergyCard({ hour, sunrise, onChoose }: { hour: number; sunrise?: number; onChoose?: (id: string) => void }) {
  const session = useSession();
  const sr = sunrise ?? session.sunrise ?? 6.5;
  const pick = smartPick({
    hour, daylight: session.params.daylight, weather: session.weather?.condition,
    cadence: session.cadence, heartRate: session.heartRate,
  });
  const stage = publicStage(pick.mode);
  const W = 320;
  const H = 74;
  const pts: string[] = [];
  for (let i = 0; i <= 96; i++) {
    const h = i / 4;
    pts.push(`${((h / 24) * W).toFixed(1)},${(H - 6 - energyAt(h, sr) * (H - 14)).toFixed(1)}`);
  }
  const e = energyAt(hour, sr);
  const x = (hour / 24) * W;
  const y = H - 6 - e * (H - 14);
  const trend = energyTrend(hour, sr);
  // next turning point: where the trend flips
  let turn = hour;
  for (let k = 1; k < 48; k++) {
    const h = (hour + k / 4) % 24;
    if (energyTrend(h, sr) !== trend && energyTrend(h, sr) !== 'steady') { turn = h; break; }
  }
  const line = trend === 'rising'
    ? `Energy tends to rise until about ${clock(turn)}`
    : trend === 'falling' ? `Energy tends to ease until about ${clock(turn)}` : 'Energy is typically steady around now';
  return (
    <div className="energy">
      <div className="energy-head">
        A usual day, now {trend}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="energy-svg" preserveAspectRatio="none" aria-hidden>
        <polyline points={pts.join(' ')} fill="none" />
        <line x1={x} x2={x} y1={4} y2={H} className="energy-hour" />
        <path d={`M${x} ${y}h0`} className="energy-now" />
      </svg>
      <p className="energy-line">{line}</p>
      {stage && onChoose && (
        <button type="button" className="wide-btn" onClick={() => onChoose(stage.id)}>Play {stage.name}</button>
      )}
    </div>
  );
}
