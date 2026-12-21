import { useId } from 'react';
import { useSession } from '../state/session';
import { smartPick } from '../core/smartpick';
import { publicStage } from './sounds';
import { energyAt, energyTrend } from '../core/sessions';
import { clock } from './format';

/** The day's energy curve with a dot for now, and whether it's rising or falling. */
export function EnergyCard({ hour, sunrise, onChoose }: { hour: number; sunrise?: number; onChoose?: (id: string) => void }) {
  const gradientId = useId();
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
        <span className="eyebrow">Typical daily rhythm</span>
        <span className={`trend ${trend}`}>{trend === 'rising' ? '↗' : trend === 'falling' ? '↘' : '→'} {trend}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="energy-svg" preserveAspectRatio="none" aria-hidden>
        <defs>
          <linearGradient id={gradientId} x1="0" x2="1">
            <stop offset="0" stopColor="#6E7FD9" /><stop offset="0.45" stopColor="#FFD27A" /><stop offset="1" stopColor="#6E7FD9" />
          </linearGradient>
        </defs>
        <polyline points={pts.join(' ')} fill="none" stroke={`url(#${gradientId})`} strokeWidth="2.2" strokeLinecap="round" />
        <line x1={x} x2={x} y1={4} y2={H} stroke="rgba(255,255,255,.18)" strokeDasharray="2 3" />
        <circle cx={x} cy={y} r="5" fill="#fff" />
      </svg>
      <p className="energy-line">{line}</p>
      {stage && onChoose && (
        <button type="button" className="wide-btn" onClick={() => onChoose(stage.id)}>Play {stage.name}</button>
      )}
    </div>
  );
}
